import { usePaseo } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  timelineEntryFromEvent,
  timelineEventAction,
  type ChatTimelineEntry,
} from "./footer-model";

/**
 * One tail refetch per limit change, then live appends from the timeline
 * subscription. Reconnect and history rewrites refetch; nothing polls.
 */
export function useTimelineTail(agentId: string, limit: number) {
  const paseo = usePaseo();
  const [entries, setEntries] = useState<ChatTimelineEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const limitRef = useRef(limit);
  limitRef.current = limit;

  const loadTail = useCallback(
    async (nextLimit: number) => {
      setLoading(true);
      try {
        const payload = await paseo.agents.ref(agentId).timeline.refetch({
          direction: "tail",
          limit: nextLimit,
        });
        setEntries(payload.entries as unknown as ChatTimelineEntry[]);
        setError(null);
      } catch (readError) {
        setError(readError instanceof Error ? readError.message : "Could not read the timeline.");
      } finally {
        setLoading(false);
      }
    },
    [paseo, agentId],
  );

  useEffect(() => {
    void loadTail(limit);
  }, [loadTail, limit]);

  useEffect(() => {
    const subscription = paseo.agents.ref(agentId).timeline.subscribe((event) => {
      const action = timelineEventAction(event);
      if (action === "refetch") {
        void loadTail(limitRef.current);
      } else if (action === "append") {
        const entry = timelineEntryFromEvent(event, new Date().toISOString());
        if (entry) setEntries((current) => [...current, entry]);
      }
    });
    void subscription.ready.catch((readyError: unknown) => {
      setError(readyError instanceof Error ? readyError.message : "Timeline subscription failed.");
    });
    return () => {
      void subscription.release();
    };
  }, [paseo, agentId, loadTail]);

  return { entries, error, loading };
}
