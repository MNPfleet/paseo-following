import { usePaseo } from "@getpaseo/plugin/client";
import {
  useTimelineStore,
  type PaseoTimelineApi,
} from "./timeline-store";

/**
 * One shared, ref-counted timeline read and subscription per agent. Warm
 * entries paint synchronously; a skeleton appears only when nothing is cached.
 */
export function useTimelineTail(agentId: string, _limit?: number) {
  const paseo = usePaseo();
  const { snapshot } = useTimelineStore(agentId, paseo as unknown as PaseoTimelineApi);
  return {
    entries: snapshot.entries,
    error: snapshot.error,
    loading: snapshot.loading,
  };
}
