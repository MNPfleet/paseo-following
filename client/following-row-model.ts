import { agentDisplayName, type AliasAgent } from "../shared/resolve";
import { truncateWithEllipsis } from "../shared/text";
import { ringToneForAgent, type RingTone } from "./footer-model";
import { formatRelativeTime } from "./picker-model";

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

function activityPhrase(agent: AliasAgent): string {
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
    text: `${name} ${activityPhrase(latest)} · ${relative}`,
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
