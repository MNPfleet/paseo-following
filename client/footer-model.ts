import type { AliasAgent } from "../shared/resolve";
import { buildParticipantOptions } from "./picker-model";

export const FOLLOWED_AGENT_CAP = 5;

export interface FollowedResolution {
  followed: AliasAgent[];
  overflow: number;
}

/** Explicit follow list: pinned agents first, then the current agent's children. */
export function resolveFollowedAgents(input: {
  currentAgentId: string;
  pinnedAgentIds: readonly string[];
  agents: readonly AliasAgent[];
  cap?: number;
}): FollowedResolution {
  const cap = input.cap ?? FOLLOWED_AGENT_CAP;
  const byId = new Map(input.agents.map((agent) => [agent.id, agent]));
  const children = input.agents
    .filter((agent) => agent.parentAgentId === input.currentAgentId)
    .sort(
      (a, b) =>
        Date.parse(b.lastUserMessageAt ?? "") - Date.parse(a.lastUserMessageAt ?? "") ||
        a.id.localeCompare(b.id),
    );
  const seen = new Set<string>();
  const resolved: AliasAgent[] = [];
  for (const id of [
    ...input.pinnedAgentIds,
    ...children.map((agent) => agent.id),
  ]) {
    if (id === input.currentAgentId || seen.has(id)) continue;
    seen.add(id);
    const agent = byId.get(id);
    if (agent) resolved.push(agent);
  }
  return {
    followed: resolved.slice(0, cap),
    overflow: Math.max(0, resolved.length - cap),
  };
}

/** The footer's inline picker excludes everything already followed. */
export function footerPickerOptions(
  agents: readonly AliasAgent[],
  query: string,
  followedIds: readonly string[],
  limit = 8,
) {
  return buildParticipantOptions(agents, query, followedIds, limit);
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
  if (agent.requiresAttention) return { label: "Needs attention", tone: "danger" };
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

export interface ChatTimelineItemLike {
  type?: string;
  text?: string;
  message?: string;
}

export interface ChatTimelineEntry {
  timestamp?: string;
  seqStart?: number;
  item?: ChatTimelineItemLike;
}

export interface ChatMessage {
  id: string;
  role: "agent" | "captain" | "system";
  speaker: string;
  text: string;
  timestamp: string;
}

function allMessages(
  entries: readonly ChatTimelineEntry[],
  agentName: string,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  entries.forEach((entry, index) => {
    const item = entry.item;
    if (!item?.type) return;
    const role: ChatMessage["role"] | null =
      item.type === "assistant_message"
        ? "agent"
        : item.type === "user_message"
          ? "captain"
          : item.type === "error" || item.type === "notification"
            ? "system"
            : null;
    if (!role) return;
    const speaker =
      role === "captain" ? "Captain" : agentName;
    const text = (item.text ?? item.message ?? "").trim();
    if (!text) return;
    const timestamp = entry.timestamp ?? "";
    messages.push({
      id: `${entry.seqStart ?? timestamp}:${index}:${item.type}`,
      role,
      speaker,
      text,
      timestamp,
    });
  });
  return messages.sort(
    (a, b) =>
      (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0) ||
      a.id.localeCompare(b.id),
  );
}

export type FooterMode = "compact" | "full";

export const MAX_INLINE_CARDS = 2;

export interface FooterToggleState {
  mode: FooterMode;
  /** Open inline cards, oldest first. */
  expandedAgentIds: string[];
}

/** A chip opens its card, closes it, or evicts the oldest card when a third opens. */
export function pressChip(state: FooterToggleState, agentId: string): FooterToggleState {
  if (state.mode !== "compact") return state;
  if (state.expandedAgentIds.includes(agentId)) {
    return {
      ...state,
      expandedAgentIds: state.expandedAgentIds.filter((id) => id !== agentId),
    };
  }
  return {
    ...state,
    expandedAgentIds: [...state.expandedAgentIds, agentId].slice(-MAX_INLINE_CARDS),
  };
}

/** The footer chevron switches the whole list and clears every inline card. */
export function pressFooterToggle(state: FooterToggleState): FooterToggleState {
  return {
    mode: state.mode === "compact" ? "full" : "compact",
    expandedAgentIds: [],
  };
}

/** Closes one inline card; the others, and the compact chip row, stay. */
export function closeExpandedCard(
  state: FooterToggleState,
  agentId: string,
): FooterToggleState {
  return {
    ...state,
    expandedAgentIds: state.expandedAgentIds.filter((id) => id !== agentId),
  };
}

export interface FooterChip {
  agentId: string;
  name: string;
  initial: string;
  statusLabel: string;
  tone: CardStatusTone;
  attention: boolean;
  unread: boolean;
}

export interface FooterChipSet {
  chips: FooterChip[];
  overflow: number;
}

/** The open agent's chip is represented by its card, not the icon row. */
export function visibleFooterChips(
  chips: readonly FooterChip[],
  expandedAgentIds: readonly string[],
): FooterChip[] {
  return chips.filter((chip) => !expandedAgentIds.includes(chip.agentId));
}

/** Timestamp of the newest message the agent itself wrote, or null. */
export function latestAgentReplyTimestamp(
  entries: readonly ChatTimelineEntry[],
  agentName = "Agent",
): string | null {
  const reply = latestAgentReply(entries, agentName);
  return reply?.timestamp || null;
}

/** A reply is unread when it is newer than the stored last-seen marker. */
export function hasUnreadReply(
  entries: readonly ChatTimelineEntry[],
  lastSeen: string | null | undefined,
  agentName = "Agent",
): boolean {
  const latest = latestAgentReplyTimestamp(entries, agentName);
  if (!latest) return false;
  if (!lastSeen) return true;
  return (Date.parse(latest) || 0) > (Date.parse(lastSeen) || 0);
}

/** Tapping the card body, away from its controls, flips the tail open or shut. */
export function pressCardBody(expanded: boolean): boolean {
  return !expanded;
}

/** One chip per followed agent, in followed order, capped with an overflow count. */
export function buildFooterChips(
  followed: readonly AliasAgent[],
  cap = 6,
  unreadByAgentId: Readonly<Record<string, boolean>> = {},
): FooterChipSet {
  const chips = followed.map((agent) => {
    const status = mapAgentStatus(agent);
    const name = agent.title?.trim() || agent.id;
    return {
      agentId: agent.id,
      name,
      initial: (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase(),
      statusLabel: status.label,
      tone: status.tone,
      attention: status.label === "Needs attention",
      unread: unreadByAgentId[agent.id] === true,
    };
  });
  return {
    chips: chips.slice(0, cap),
    overflow: Math.max(0, chips.length - cap),
  };
}

/** The last messages of one agent's timeline, oldest first. */
export function tailMessages(
  entries: readonly ChatTimelineEntry[],
  limit = 2,
  agentName = "Agent",
): ChatMessage[] {
  if (limit <= 0) return [];
  return allMessages(entries, agentName).slice(-limit);
}

/** The most recent message the agent itself wrote, for the card summary. */
export function latestAgentReply(
  entries: readonly ChatTimelineEntry[],
  agentName = "Agent",
): ChatMessage | null {
  return [...allMessages(entries, agentName)].reverse().find((message) => message.role === "agent") ?? null;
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
): ChatTimelineEntry | null {
  if (timelineEventAction(event) !== "append") return null;
  const item = event?.event?.item;
  if (!item || typeof item !== "object") return null;
  return { timestamp: now, item: item as ChatTimelineItemLike };
}
