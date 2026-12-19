import { mergeRoomMessages, type RoomMessage, type RoomTimelineEntryLike } from "../shared/room";
import type { AliasAgent } from "../shared/resolve";

export const FOLLOWED_AGENT_CAP = 5;

export interface FollowedResolution {
  followed: AliasAgent[];
  overflow: number;
}

/** Explicit follow list: selected-room participants first, then pinned agents. */
export function resolveFollowedAgents(input: {
  roomParticipantIds: readonly string[];
  pinnedAgentIds: readonly string[];
  agents: readonly AliasAgent[];
  cap?: number;
}): FollowedResolution {
  const cap = input.cap ?? FOLLOWED_AGENT_CAP;
  const byId = new Map(input.agents.map((agent) => [agent.id, agent]));
  const seen = new Set<string>();
  const resolved: AliasAgent[] = [];
  for (const id of [...input.roomParticipantIds, ...input.pinnedAgentIds]) {
    if (seen.has(id)) continue;
    seen.add(id);
    const agent = byId.get(id);
    if (agent) resolved.push(agent);
  }
  return {
    followed: resolved.slice(0, cap),
    overflow: Math.max(0, resolved.length - cap),
  };
}

export type CardStatusTone = "active" | "success" | "warning" | "danger" | "muted";

export interface CardStatus {
  label: string;
  tone: CardStatusTone;
}

/** What the card says about an agent, never more than the live snapshot knows. */
export function mapAgentStatus(
  agent: { status?: string; requiresAttention?: boolean } | null | undefined,
): CardStatus {
  if (!agent) return { label: "Unknown", tone: "muted" };
  if (agent.requiresAttention) return { label: "Needs attention", tone: "warning" };
  switch (agent.status) {
    case "running":
      return { label: "Running", tone: "active" };
    case "idle":
      return { label: "Finished", tone: "success" };
    case "initializing":
      return { label: "Starting", tone: "muted" };
    case "error":
      return { label: "Error", tone: "danger" };
    case "closed":
      return { label: "Unreachable", tone: "danger" };
    default:
      return { label: "Idle", tone: "muted" };
  }
}

/** The last messages of one agent's timeline, oldest first. */
export function tailMessages(
  entries: readonly RoomTimelineEntryLike[],
  limit = 2,
  agentName = "Agent",
): RoomMessage[] {
  if (limit <= 0) return [];
  return mergeRoomMessages([{ agentId: "card", agentName, entries }]).slice(-limit);
}

export type TimelineEventAction = "refetch" | "append" | "ignore";

/**
 * Reconnect and history rewrites must refetch; ordinary timeline events can be
 * appended locally. Nothing here polls.
 */
export function timelineEventAction(
  event: { event?: { type?: string } } | null | undefined,
): TimelineEventAction {
  const type = event?.event?.type;
  if (type === "subscription_restored" || type === "replacement" || type === "rewind") {
    return "refetch";
  }
  if (type === "timeline") return "append";
  return "ignore";
}

export function timelineEntryFromEvent(
  event: { event?: { type?: string; item?: unknown } } | null | undefined,
  now: string,
): RoomTimelineEntryLike | null {
  if (timelineEventAction(event) !== "append") return null;
  const item = event?.event?.item;
  if (!item || typeof item !== "object") return null;
  return { timestamp: now, item: item as RoomTimelineEntryLike["item"] };
}
