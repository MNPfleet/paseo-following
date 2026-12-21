import { agentDisplayName, type AliasAgent } from "../shared/resolve";
import { truncateWithEllipsis } from "../shared/text";
import { ringToneForAgent, type RingTone } from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import type { FollowingTier } from "../shared/settings";

export interface FollowingSegment {
  agentId: string;
  tone: RingTone;
}

export interface FollowingSegmentModel {
  segments: FollowingSegment[];
  showAdd: true;
}

/** Ultra compression: one ordered segment per followed agent, plus the add control. */
export function followingSegmentModel(
  agents: readonly AliasAgent[],
): FollowingSegmentModel {
  return {
    segments: agents.map((agent) => ({
      agentId: agent.id,
      tone: ringToneForAgent(agent),
    })),
    showAdd: true,
  };
}

export interface LiveAvatarWindow {
  visible: AliasAgent[];
  overflow: number;
  showAdd: true;
}

export function liveAvatarWindow(
  agents: readonly AliasAgent[],
  cap = 3,
): LiveAvatarWindow {
  return {
    visible: agents.slice(0, cap),
    overflow: Math.max(0, agents.length - cap),
    showAdd: true,
  };
}

export interface LiveActivityLine {
  agentId: string | null;
  text: string;
}

function liveActivityPhrase(agent: AliasAgent): string {
  if (agent.requiresAttention) return "needs attention";
  if (agent.status === "running" || agent.status === "initializing") return "is working";
  if (agent.status === "idle") return "went idle";
  if (agent.status === "closed") return "is unreachable";
  return "had an error";
}

/** One non-cycling line for the most recently active followed agent. */
export function liveActivityLine(
  agents: readonly AliasAgent[],
  now: Date,
  maxName = 20,
): LiveActivityLine {
  const latest = [...agents].sort(
    (a, b) =>
      (Date.parse(b.lastUserMessageAt ?? "") || 0) -
        (Date.parse(a.lastUserMessageAt ?? "") || 0) ||
      a.id.localeCompare(b.id),
  )[0];
  if (!latest) return { agentId: null, text: "No followed agents" };
  const name = truncateWithEllipsis(agentDisplayName(latest), maxName);
  const relative = formatRelativeTime(latest.lastUserMessageAt, now).replace(/ ago$/, "");
  return {
    agentId: latest.id,
    text: `${name} ${liveActivityPhrase(latest)} · ${relative}`,
  };
}

export type FollowingTap =
  | { kind: "card"; agentId: string }
  | { kind: "sheet" }
  | { kind: "expand" }
  | { kind: "collapse" };

export function tapFollowingAgent(agentId: string): FollowingTap {
  return { kind: "card", agentId };
}

export function tapFollowingAdd(): FollowingTap {
  return { kind: "sheet" };
}

export function tapLiveLine(expanded: boolean): FollowingTap {
  return { kind: expanded ? "collapse" : "expand" };
}

export interface HealthCounts {
  idle: number;
  busy: number;
  issues: number;
}

/** Counts for the agents the selected tier is showing. */
export function healthCountsFor(agents: readonly AliasAgent[]): HealthCounts {
  return agents.reduce<HealthCounts>(
    (counts, agent) => {
      if (agent.requiresAttention || agent.status === "error" || agent.status === "closed") {
        counts.issues += 1;
      } else if (agent.status === "running" || agent.status === "initializing") {
        counts.busy += 1;
      } else {
        counts.idle += 1;
      }
      return counts;
    },
    { idle: 0, busy: 0, issues: 0 },
  );
}

export type HealthKind = "idle" | "busy" | "issues";

export interface HealthSegment {
  kind: HealthKind;
  count: number;
  label: string;
}

/** Zero categories disappear; issues only appear when there is at least one. */
export function healthSegments(counts: HealthCounts): HealthSegment[] {
  const segments: HealthSegment[] = [];
  if (counts.idle > 0) segments.push({ kind: "idle", count: counts.idle, label: `${counts.idle} idle` });
  if (counts.busy > 0) segments.push({ kind: "busy", count: counts.busy, label: `${counts.busy} busy` });
  if (counts.issues > 0) segments.push({ kind: "issues", count: counts.issues, label: `${counts.issues}` });
  return segments;
}

/** Tapping the already-active tier toggles the Detailed expansion in Compact. */
export function tierPressState(input: {
  setting: "compact" | "detailed" | "ultra" | "live";
  currentTier: FollowingTier;
  pressedTier: FollowingTier;
  expanded: boolean;
}): { tier: FollowingTier; expanded: boolean } {
  if (input.setting === "compact" && input.pressedTier === input.currentTier) {
    return { tier: input.currentTier, expanded: !input.expanded };
  }
  return { tier: input.pressedTier, expanded: input.expanded };
}

/** Only the Detailed style owns the health line; an expanded Compact row does not. */
export function shouldShowHealthLine(setting: "compact" | "detailed" | "ultra" | "live"): boolean {
  return setting === "detailed";
}
