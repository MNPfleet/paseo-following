import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatTimelineEntry } from "./footer-model";
import {
  firstPaintView,
  nextReadMetrics,
  tailLimitForMode,
  TimelineStore,
  type TimelineEvent,
  type TimelineSource,
} from "./timeline-store";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function entry(seq: number, text: string, messageId?: string): ChatTimelineEntry {
  return {
    timestamp: `2026-01-01T00:00:0${seq}.000Z`,
    seqStart: seq,
    item: { type: "assistant_message", text, messageId },
  };
}

function fakeSource(initial: ChatTimelineEntry[] = []) {
  const server = [...initial];
  const handlers = new Map<string, Array<(event: TimelineEvent) => void>>();
  const reads: string[] = [];
  const readLimits: number[] = [];
  let subscriptions = 0;
  const source: TimelineSource = {
    refetch: async (agentId, limit) => {
      reads.push(agentId);
      readLimits.push(limit);
      return server.slice(-limit);
    },
    subscribe: (agentId, onEvent) => {
      subscriptions += 1;
      const list = handlers.get(agentId) ?? [];
      list.push(onEvent);
      handlers.set(agentId, list);
      return {
        ready: Promise.resolve(),
        release: () => {
          subscriptions -= 1;
          handlers.set(agentId, (handlers.get(agentId) ?? []).filter((handler) => handler !== onEvent));
        },
      };
    },
  };
  return {
    source,
    server,
    reads,
    readLimits,
    get subscriptions() {
      return subscriptions;
    },
    emit(agentId: string, event: TimelineEvent) {
      for (const handler of handlers.get(agentId) ?? []) handler(event);
    },
  };
}

test("one read and one subscription per agent regardless of subscribers", async () => {  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source);
  const un1 = store.subscribe("a1", () => {});
  const un2 = store.subscribe("a1", () => {});
  const un3 = store.subscribe("a2", () => {});
  await flush();
  assert.deepEqual(fake.reads, ["a1", "a2"]);
  assert.equal(fake.subscriptions, 2);
  un1();
  un2();
  assert.equal(fake.subscriptions, 1);
  un3();
  assert.equal(fake.subscriptions, 0);
});

test("a warm agent paints its last entries without a skeleton", async () => {
  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source);
  const un = store.subscribe("a1", () => {});
  await flush();
  assert.equal(store.getSnapshot("a1").entries.length, 1);
  un();

  const un2 = store.subscribe("a1", () => {});
  const warm = store.getSnapshot("a1");
  assert.equal(warm.entries[0].item?.text, "hello");
  assert.equal(warm.loading, false);
  un2();
});

test("refetch does not reorder or duplicate entries", async () => {
  const fake = fakeSource([entry(1, "one"), entry(2, "two")]);
  const store = new TimelineStore(fake.source);
  const un = store.subscribe("a1", () => {});
  await flush();

  fake.emit("a1", { event: { type: "timeline", item: { type: "assistant_message", text: "three", messageId: "m3" } } });
  assert.deepEqual(
    store.getSnapshot("a1").entries.map((item) => item.item?.text),
    ["one", "two", "three"],
  );

  fake.server.push(entry(3, "three", "m3"));
  fake.emit("a1", { event: { type: "subscription_restored" } });
  await flush();
  assert.deepEqual(
    store.getSnapshot("a1").entries.map((item) => item.item?.text),
    ["one", "two", "three"],
  );
  un();
});

test("rewind removes locally while replacement refetches", async () => {
  const fake = fakeSource([entry(1, "one"), entry(2, "two"), entry(3, "three")]);
  const store = new TimelineStore(fake.source);
  const un = store.subscribe("a1", () => {});
  await flush();

  fake.emit("a1", { event: { type: "rewind", retireFromSeq: 2, seq: 3 } });
  assert.deepEqual(
    store.getSnapshot("a1").entries.map((item) => item.item?.text),
    ["one", "three"],
  );

  fake.emit("a1", { event: { type: "replacement", epoch: "e2" } });
  await flush();
  assert.equal(store.getSnapshot("a1").epoch, "e2");
  assert.equal(store.getSnapshot("a1").entries.length, 3);
  un();
});

test("the LRU drops idle agent state after the bound", async () => {
  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source, { maxAgents: 1 });
  const un1 = store.subscribe("a1", () => {});
  await flush();
  un1();
  const un2 = store.subscribe("a2", () => {});
  await flush();
  assert.deepEqual(store.getSnapshot("a1").entries, []);
  un2();
});

test("getSnapshot keeps the same reference until something changes", async () => {
  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source);
  const missing1 = store.getSnapshot("missing");
  const missing2 = store.getSnapshot("missing");
  assert.equal(missing1, missing2);

  const un = store.subscribe("a1", () => {});
  const before = store.getSnapshot("a1");
  assert.equal(store.getSnapshot("a1"), before);
  await flush();
  const after = store.getSnapshot("a1");
  assert.notEqual(after, before);
  assert.equal(store.getSnapshot("a1"), after);
  un();
});

test("first paint: cached content wins, an empty cache is a skeleton at once", () => {
  assert.equal(firstPaintView({ entries: [entry(1, "hi")], loaded: false, error: null }), "content");
  assert.equal(firstPaintView({ entries: [], loaded: false, error: null }), "skeleton");
  assert.equal(firstPaintView({ entries: [], loaded: true, error: null }), "empty");
  assert.equal(firstPaintView({ entries: [], loaded: false, error: "offline" }), "error");
});

test("the first read starts without awaiting the subscription", async () => {
  let resolveReady!: () => void;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const reads: string[] = [];
  const source: TimelineSource = {
    refetch: async (agentId) => {
      reads.push(agentId);
      return [entry(1, "hello")];
    },
    subscribe: () => ({ ready, release: () => {} }),
  };
  const store = new TimelineStore(source);
  const un = store.subscribe("a1", () => {});
  await flush();
  assert.deepEqual(reads, ["a1"]);
  assert.equal(store.getSnapshot("a1").entries[0].item?.text, "hello");
  resolveReady();
  await flush();
  un();
});

test("extend widens the short first read once", async () => {
  const server = Array.from({ length: 30 }, (_value, index) => entry(index + 1, `m${index + 1}`));
  const fake = fakeSource(server);
  const store = new TimelineStore(fake.source);
  const un = store.subscribe("a1", () => {});
  await flush();
  assert.equal(store.getSnapshot("a1").entries.length, 10);
  store.extend("a1", 100);
  await flush();
  assert.equal(store.getSnapshot("a1").entries.length, 30);
  assert.deepEqual(fake.readLimits, [10, 100]);
  store.extend("a1", 50);
  await flush();
  assert.deepEqual(fake.readLimits, [10, 100]);
  un();
});

test("read metrics count reads and keep the last size and duration", () => {
  const first = nextReadMetrics({ refetchCount: 0, lastEntryCount: 0, lastReadDurationMs: 0 }, 12.6, 5);
  assert.deepEqual(first, { refetchCount: 1, lastEntryCount: 5, lastReadDurationMs: 13 });
  assert.deepEqual(nextReadMetrics(first, 4, 3), {
    refetchCount: 2,
    lastEntryCount: 3,
    lastReadDurationMs: 4,
  });
});

test("Skim reads the short tail; Full asks for the larger tail", () => {
  assert.equal(tailLimitForMode("skim"), null);
  assert.equal(tailLimitForMode("full"), 100);
});

test("prefetch is one read per agent and a no-op once warm", async () => {
  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source);
  const first = store.prefetch("a1");
  const second = store.prefetch("a1");
  await flush();
  assert.equal(fake.reads.filter((id) => id === "a1").length, 1);
  assert.equal(fake.subscriptions, 1);
  first();
  second();

  const readsBefore = fake.reads.length;
  const third = store.prefetch("a1");
  await flush();
  assert.equal(fake.reads.length, readsBefore);
  third();
});

test("metrics are hidden until debug is enabled", async () => {
  const fake = fakeSource([entry(1, "hello")]);
  const store = new TimelineStore(fake.source);
  const un = store.subscribe("a1", () => {});
  await flush();
  assert.equal(store.metrics("a1"), null);
  store.setDebug(true);
  assert.equal(store.metrics("a1")?.refetchCount, 1);
  assert.equal(store.metrics("a1")?.lastEntryCount, 1);
  un();
});
