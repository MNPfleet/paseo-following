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

export interface FollowingHeaderState {
  activityAgentId: string | null;
}

export const INITIAL_FOLLOWING_HEADER: FollowingHeaderState = { activityAgentId: null };

export function tapAgentHeader(state: FollowingHeaderState, agentId: string): FollowingHeaderState {
  return { ...state, activityAgentId: agentId };
}

export function tapHeaderLine(): FollowingHeaderState {
  return INITIAL_FOLLOWING_HEADER;
}

export function activityPhrase(agent: {
  status?: string;
  requiresAttention?: boolean;
}): string {
  if (agent.requiresAttention) return "Needs attention";
  if (agent.status === "running" || agent.status === "initializing") return "Busy";
  if (agent.status === "idle") return "Idle";
  if (agent.status === "closed") return "Unreachable";
  return "Error";
}

export interface FollowingHeaderView {
  icon: "ArrowRight" | "Clock";
  text: string;
  muted: boolean;
  agentId: string | null;
}

export function followingHeaderView(input: {
  state: FollowingHeaderState;
  targets: readonly { name: string }[];
  agents: readonly AliasAgent[];
  now: Date;
}): FollowingHeaderView {
  const active = input.state.activityAgentId
    ? input.agents.find((agent) => agent.id === input.state.activityAgentId)
    : null;
  if (active) {
    const relative = formatRelativeTime(active.lastUserMessageAt, input.now).replace(/ ago$/, "");
    return {
      icon: "Clock",
      text: `${activityPhrase(active)} · ${relative}`,
      muted: false,
      agentId: active.id,
    };
  }
  const target = input.targets[0];
  return {
    icon: "ArrowRight",
    text: target?.name ?? "No target",
    muted: !target,
    agentId: target ? null : null,
  };
}
