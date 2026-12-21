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

export interface NeedsAttentionSummary {
  count: number;
  label: string;
  tone: "warning" | "muted";
  icon: "AlertTriangle" | "Check";
  targetAgentId: string | null;
}

/** Counts only the tier's requiresAttention agents; the target is the most recent. */
export function needsAttentionSummary(
  agents: readonly AliasAgent[],
): NeedsAttentionSummary {
  const needing = agents
    .filter((agent) => agent.requiresAttention === true)
    .sort(
      (a, b) =>
        (Date.parse(b.lastUserMessageAt ?? "") || 0) -
          (Date.parse(a.lastUserMessageAt ?? "") || 0) ||
        a.id.localeCompare(b.id),
    );
  if (needing.length === 0) {
    return { count: 0, label: "All clear", tone: "muted", icon: "Check", targetAgentId: null };
  }
  return {
    count: needing.length,
    label: `${needing.length} need you`,
    tone: "warning",
    icon: "AlertTriangle",
    targetAgentId: needing[0].id,
  };
}

export type NeedsAttentionTap =
  | { kind: "none" }
  | { kind: "open-card"; agentId: string };

/** A single tap is deliberately inert; only a long press opens a card. */
export function tapNeedsAttentionLine(): NeedsAttentionTap {
  return { kind: "none" };
}

export function longPressNeedsAttentionLine(
  summary: NeedsAttentionSummary,
): NeedsAttentionTap {
  return summary.targetAgentId
    ? { kind: "open-card", agentId: summary.targetAgentId }
    : { kind: "none" };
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
