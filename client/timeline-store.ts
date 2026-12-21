import { useCallback, useSyncExternalStore } from "react";
import type { ChatTimelineEntry } from "./footer-model";

export interface TimelineSubscription {
  ready: Promise<void>;
  release(): void | Promise<void>;
}

export interface TimelineEvent {
  agentId?: string;
  event?: {
    type?: string;
    epoch?: string;
    seq?: number;
    retireFromSeq?: number;
    item?: unknown;
  };
}

export interface TimelineSource {
  refetch(agentId: string, limit: number): Promise<readonly ChatTimelineEntry[]>;
  subscribe(agentId: string, onEvent: (event: TimelineEvent) => void): TimelineSubscription;
}

export interface TimelineSnapshot {
  entries: ChatTimelineEntry[];
  loading: boolean;
  /** A read has completed at least once, so an empty list is genuinely empty. */
  loaded: boolean;
  error: string | null;
  epoch: string | null;
}

const EMPTY_SNAPSHOT: TimelineSnapshot = {
  entries: [],
  loading: false,
  loaded: false,
  error: null,
  epoch: null,
};

/**
 * What the card paints on its first frame. Cached entries paint at once; an
 * empty cache paints the skeleton immediately, before any read has started.
 */
export type FirstPaint = "content" | "skeleton" | "empty" | "error";

export function firstPaintView(
  snapshot: Pick<TimelineSnapshot, "entries" | "loaded" | "error">,
): FirstPaint {
  if (snapshot.entries.length > 0) return "content";
  if (snapshot.error) return "error";
  return snapshot.loaded ? "empty" : "skeleton";
}

interface RecordState {
  snapshot: TimelineSnapshot;
  listeners: Set<() => void>;
  refs: number;
  subscription: TimelineSubscription | null;
  inflight: Promise<void> | null;
  /** Events that arrived before the subscription was ready or during a read. */
  pending: TimelineEvent[];
  ready: boolean;
  limit: number;
  readLimit: number;
  metrics: TimelineReadMetrics;
}

export interface TimelineReadMetrics {
  refetchCount: number;
  lastEntryCount: number;
  lastReadDurationMs: number;
}

const EMPTY_METRICS: TimelineReadMetrics = {
  refetchCount: 0,
  lastEntryCount: 0,
  lastReadDurationMs: 0,
};

export function nextReadMetrics(
  previous: TimelineReadMetrics,
  durationMs: number,
  entryCount: number,
): TimelineReadMetrics {
  return {
    refetchCount: previous.refetchCount + 1,
    lastEntryCount: entryCount,
    lastReadDurationMs: Math.max(0, Math.round(durationMs)),
  };
}

export interface TimelineStoreOptions {
  limit?: number;
  maxAgents?: number;
}

/** The first read is a short tail; Full extends it lazily. */
export const INITIAL_TAIL_LIMIT = 10;
export const FULL_TAIL_LIMIT = 100;

export function tailLimitForMode(mode: "skim" | "full"): number | null {
  return mode === "full" ? FULL_TAIL_LIMIT : null;
}

function entryKey(entry: ChatTimelineEntry): string {
  const item = entry.item;
  const messageId = entry.messageId ?? item?.messageId;
  if (messageId) return `m:${messageId}:${item?.type ?? ""}`;
  if (entry.seqStart !== undefined) return `s:${entry.seqStart}:${entry.seqEnd ?? ""}:${item?.type ?? ""}`;
  return `t:${entry.timestamp ?? ""}:${item?.type ?? ""}:${(item?.text ?? item?.message ?? "").slice(0, 24)}`;
}

function dedupe(entries: readonly ChatTimelineEntry[]): ChatTimelineEntry[] {
  const seen = new Set<string>();
  const result: ChatTimelineEntry[] = [];
  for (const entry of entries) {
    const key = entryKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
  }
  return result;
}

function appendLive(
  entries: readonly ChatTimelineEntry[],
  entry: ChatTimelineEntry,
): ChatTimelineEntry[] {
  const key = entryKey(entry);
  const index = entries.findIndex((candidate) => entryKey(candidate) === key);
  if (index === -1) return [...entries, entry];
  const existing = entries[index];
  const next = [...entries];
  const oldText = existing.item?.text ?? "";
  const newText = entry.item?.text ?? "";
  next[index] = {
    ...existing,
    item: {
      ...existing.item,
      ...entry.item,
      text: newText.startsWith(oldText) ? newText : `${oldText}${newText}`,
    },
  };
  return next;
}

export class TimelineStore {
  private readonly records = new Map<string, RecordState>();
  private readonly source: TimelineSource;
  private readonly limit: number;
  private readonly maxAgents: number;
  private debug = false;

  constructor(source: TimelineSource, options: TimelineStoreOptions = {}) {
    this.source = source;
    this.limit = options.limit ?? INITIAL_TAIL_LIMIT;
    this.maxAgents = options.maxAgents ?? 20;
  }

  setDebug(enabled: boolean): void {
    this.debug = enabled;
  }

  /** Counters are visible only while debug metrics are enabled. */
  metrics(agentId: string): TimelineReadMetrics | null {
    if (!this.debug) return null;
    return this.records.get(agentId)?.metrics ?? EMPTY_METRICS;
  }

  private record(agentId: string): RecordState {
    let record = this.records.get(agentId);
    if (!record) {
      record = {
        snapshot: EMPTY_SNAPSHOT,
        listeners: new Set(),
        refs: 0,
        subscription: null,
        inflight: null,
        pending: [],
        ready: false,
        limit: this.limit,
        readLimit: 0,
        metrics: EMPTY_METRICS,
      };
      this.records.set(agentId, record);
    }
    return record;
  }

  private touch(agentId: string, record: RecordState): void {
    this.records.delete(agentId);
    this.records.set(agentId, record);
    while (this.records.size > this.maxAgents) {
      const oldest = this.records.keys().next().value as string | undefined;
      if (!oldest || oldest === agentId) break;
      const dropped = this.records.get(oldest);
      if (dropped?.refs === 0) this.records.delete(oldest);
      else break;
    }
  }

  private emit(record: RecordState, patch: Partial<TimelineSnapshot>): void {
    record.snapshot = { ...record.snapshot, ...patch };
    for (const listener of record.listeners) listener();
  }

  private start(agentId: string, record: RecordState): void {
    if (record.subscription) return;
    record.ready = false;
    record.pending = [];
    const subscription = this.source.subscribe(agentId, (event) => {
      // Replay live events after the snapshot they raced with, in sequence order.
      if (!record.ready || record.inflight) {
        record.pending.push(event);
        return;
      }
      this.handleEvent(agentId, record, event);
    });
    record.subscription = subscription;
    // Start the first read at once: first paint must not wait for the subscription.
    void this.refetch(agentId, record);
    void subscription.ready
      .then(() => {
        record.ready = true;
        this.flushPending(agentId, record);
      })
      .catch((error: unknown) => {
        this.emit(record, {
          error: error instanceof Error ? error.message : "Timeline subscription failed.",
        });
      });
  }

  private flushPending(agentId: string, record: RecordState): void {
    if (!record.ready || record.inflight) return;
    const pending = record.pending;
    record.pending = [];
    for (const event of pending) this.handleEvent(agentId, record, event);
  }

  /** Widen this agent's read window once (Full view), never polling. */
  extend(agentId: string, limit: number): void {
    const record = this.record(agentId);
    if (limit <= record.limit) return;
    record.limit = limit;
    // If a short read is in flight, its finally block starts the wider one.
    if (record.subscription && !record.inflight) void this.refetch(agentId, record);
  }

  /** Warm an agent without a visible card; a no-op when its store is warm. */
  prefetch(agentId: string): () => void {
    const existing = this.records.get(agentId);
    if (existing?.snapshot.loaded) return () => {};
    return this.subscribe(agentId, () => {});
  }

  private refetch(agentId: string, record: RecordState): Promise<void> {
    if (record.inflight) return record.inflight;
    this.emit(record, { loading: record.snapshot.entries.length === 0 });
    const epoch = record.snapshot.epoch;
    const readLimit = record.limit;
    const startedAt = Date.now();
    const promise = this.source
      .refetch(agentId, readLimit)
      .then((entries) => {
        record.readLimit = readLimit;
        record.metrics = nextReadMetrics(
          record.metrics,
          Date.now() - startedAt,
          entries.length,
        );
        if (this.debug) {
          console.debug(
            `[paseo-following] timeline ${agentId} read #${record.metrics.refetchCount}: ${entries.length} entries in ${record.metrics.lastReadDurationMs}ms`,
          );
        }
        if (record.snapshot.epoch !== epoch) return;
        this.emit(record, {
          entries: dedupe(entries),
          loading: false,
          loaded: true,
          error: null,
        });
      })
      .catch((error: unknown) => {
        record.readLimit = readLimit;
        record.metrics = nextReadMetrics(
          record.metrics,
          Date.now() - startedAt,
          record.snapshot.entries.length,
        );
        this.emit(record, {
          loading: false,
          error: error instanceof Error ? error.message : "Could not read the timeline.",
        });
      })
      .finally(() => {
        if (record.inflight === promise) record.inflight = null;
        this.flushPending(agentId, record);
        if (record.subscription && record.limit > record.readLimit) {
          void this.refetch(agentId, record);
        }
      });
    record.inflight = promise;
    return promise;
  }

  private handleEvent(agentId: string, record: RecordState, event: TimelineEvent): void {
    const type = event.event?.type;
    if (type === "replacement") {
      this.emit(record, { entries: [], epoch: event.event?.epoch ?? record.snapshot.epoch });
      void this.refetch(agentId, record);
      return;
    }
    if (type === "subscription_restored") {
      void this.refetch(agentId, record);
      return;
    }
    if (type === "rewind") {
      const retireFrom = event.event?.retireFromSeq ?? 0;
      const seq = event.event?.seq ?? Number.MAX_SAFE_INTEGER;
      this.emit(record, {
        entries: record.snapshot.entries.filter(
          (entry) =>
            entry.seqStart === undefined || entry.seqStart < retireFrom || entry.seqStart >= seq,
        ),
      });
      return;
    }
    if (type === "timeline") {
      const item = event.event?.item;
      if (!item || typeof item !== "object") return;
      this.emit(record, {
        entries: appendLive(record.snapshot.entries, {
          timestamp: new Date().toISOString(),
          item: item as ChatTimelineEntry["item"],
        }),
      });
      return;
    }
    if (type === "error") {
      this.emit(record, { error: "Timeline subscription error." });
    }
  }

  subscribe(agentId: string, listener: () => void): () => void {
    const record = this.record(agentId);
    record.refs += 1;
    record.listeners.add(listener);
    this.touch(agentId, record);
    this.start(agentId, record);
    return () => {
      record.listeners.delete(listener);
      record.refs = Math.max(0, record.refs - 1);
      if (record.refs === 0 && record.subscription) {
        void record.subscription.release();
        record.subscription = null;
        record.ready = false;
      }
    };
  }

  getSnapshot(agentId: string): TimelineSnapshot {
    return this.records.get(agentId)?.snapshot ?? EMPTY_SNAPSHOT;
  }

  /** Test/observability hook: the number of live subscriptions. */
  subscriptionCount(): number {
    return [...this.records.values()].filter((record) => record.subscription !== null).length;
  }
}

const stores = new WeakMap<object, TimelineStore>();

export interface PaseoTimelineApi {
  agents: {
    ref(agentId: string): {
      timeline: {
        refetch(options: {
          direction: "tail";
          limit: number;
          projection?: "projected";
        }): Promise<{ entries: readonly unknown[] }>;
        subscribe(handler: (event: TimelineEvent) => void): TimelineSubscription;
      };
    };
  };
}

/** One store per Paseo API, so every card and chip for an agent shares it. */
export function getTimelineStore(paseo: PaseoTimelineApi): TimelineStore {
  const key = paseo as unknown as object;
  let store = stores.get(key);
  if (!store) {
    store = new TimelineStore({
      refetch: async (agentId, limit) => {
        const payload = await paseo.agents.ref(agentId).timeline.refetch({
          direction: "tail",
          limit,
          projection: "projected",
        });
        return payload.entries as unknown as ChatTimelineEntry[];
      },
      subscribe: (agentId, onEvent) =>
        paseo.agents.ref(agentId).timeline.subscribe(onEvent),
    });
    stores.set(key, store);
  }
  return store;
}

export function useTimelineStore(agentId: string, paseo: PaseoTimelineApi) {
  const store = getTimelineStore(paseo);
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(agentId, listener),
    [store, agentId],
  );
  const getSnapshot = useCallback(
    () => store.getSnapshot(agentId),
    [store, agentId],
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { store, snapshot };
}
