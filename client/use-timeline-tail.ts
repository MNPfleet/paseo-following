import { useCallback } from "react";
import { usePaseo } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import {
  useTimelineStore,
  type PaseoTimelineApi,
} from "./timeline-store";

/**
 * One shared, ref-counted timeline read and subscription per agent. Warm
 * entries paint synchronously; a skeleton appears only when nothing is cached.
 * `extend` widens the read window on demand (Full view), never by polling.
 */
export function useTimelineTail(agentId: string) {
  const paseo = usePaseo();
  const { store, snapshot } = useTimelineStore(agentId, paseo as unknown as PaseoTimelineApi);
  const extend = useCallback(
    (limit: number) => store.extend(agentId, limit),
    [store, agentId],
  );
  return {
    entries: snapshot.entries,
    error: snapshot.error,
    loading: snapshot.loading,
    loaded: snapshot.loaded,
    extend,
  };
}
