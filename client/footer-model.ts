import {
  agentStatusView,
  type AgentPillTone,
  type AgentStatusTone,
} from "../shared/agent-status";
import type { AliasAgent } from "../shared/resolve";
import type { FollowingTier } from "../shared/settings";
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
  currentWorkspaceId: string,
  limit = 20,
  includeClosed = false,
) {
  return buildParticipantOptions(
    agents,
    query,
    followedIds,
    currentWorkspaceId,
    limit,
    includeClosed,
  );
}

export type CardStatusTone = AgentStatusTone;

export interface CardStatus {
  label: string;
  tone: CardStatusTone;
}

/** What the card says about an agent, never more than the live snapshot knows. */
export function mapAgentStatus(
  agent: { status?: string; requiresAttention?: boolean } | null | undefined,
): CardStatus {
  if (!agent) return { label: "Unknown", tone: "muted" };
  const view = agentStatusView(agent.status ?? "", agent.requiresAttention === true);
  return { label: view.label, tone: view.tone };
}

export interface ChatTimelineItemLike {
  type?: string;
  text?: string;
  message?: string;
  messageId?: string;
}

export interface ChatTimelineEntry {
  timestamp?: string;
  seqStart?: number;
  seqEnd?: number;
  messageId?: string;
  item?: ChatTimelineItemLike;
}

export interface ChatMessage {
  id: string;
  role: "agent" | "captain" | "system";
  speaker: string;
  text: string;
  timestamp: string;
}

export function timelineMessages(
  entries: readonly ChatTimelineEntry[],
  agentName: string,
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const entry of entries) {
    const item = entry.item;
    if (!item?.type) continue;
    const role: ChatMessage["role"] | null =
      item.type === "assistant_message"
        ? "agent"
        : item.type === "user_message"
          ? "captain"
          : item.type === "error" || item.type === "notification"
            ? "system"
            : null;
    if (!role) continue;
    const speaker =
      role === "captain" ? "Captain" : role === "system" ? "System" : agentName;
    const text = item.text ?? item.message ?? "";
    if (!text.trim()) continue;
    const timestamp = entry.timestamp ?? "";
    const id =
      item.messageId ??
      entry.messageId ??
      (entry.seqStart !== undefined ? `seq:${entry.seqStart}:${item.type}` : `${timestamp}:${item.type}`);
    const existing = messages.find((message) => message.id === id);
    if (existing) {
      existing.text = text.startsWith(existing.text) ? text : `${existing.text}${text}`;
      continue;
    }
    messages.push({ id, role, speaker, text, timestamp });
  }
  return messages;
}

export const MAX_INLINE_CARDS = 2;

export interface FooterToggleState {
  /** Open inline cards, oldest first. */
  expandedAgentIds: string[];
}

/** A normal tap is single-card: it replaces whatever was open. */
export function pressChip(state: FooterToggleState, agentId: string): FooterToggleState {
  if (state.expandedAgentIds.includes(agentId)) return state;
  return { ...state, expandedAgentIds: [agentId] };
}

/** A long-press adds a second card, but never evicts or exceeds the cap. */
export function longPressChip(state: FooterToggleState, agentId: string): FooterToggleState {
  if (state.expandedAgentIds.includes(agentId)) return state;
  if (state.expandedAgentIds.length >= MAX_INLINE_CARDS) return state;
  return { ...state, expandedAgentIds: [...state.expandedAgentIds, agentId] };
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

export type RingTone = "success" | "active" | "warning" | "danger" | "muted";

/** The compact chip's ring: idle green, working blue, attention amber, error red, closed muted. */
export function ringToneForAgent(agent: {
  status?: string;
  requiresAttention?: boolean;
}): RingTone {
  if (agent.status === "closed") return "muted";
  if (agent.requiresAttention) return "warning";
  if (agent.status === "running" || agent.status === "initializing") return "active";
  if (agent.status === "error") return "danger";
  if (agent.status === "idle") return "success";
  return "muted";
}

export function cardToneForRing(tone: RingTone): CardStatusTone {
  return tone === "active" ? "active" : tone;
}

export type OpenAgentChipStyle = "hidden" | "filled";

/** Hidden removes every open agent's chip; Filled keeps it (the chip renders filled). */
export function visibleFollowingAgents(
  agents: readonly AliasAgent[],
  expandedAgentIds: readonly string[],
  style: OpenAgentChipStyle,
): AliasAgent[] {
  return style === "hidden"
    ? agents.filter((agent) => !expandedAgentIds.includes(agent.id))
    : [...agents];
}

export interface CompactChipWindow {
  visible: AliasAgent[];
  overflow: number;
}

/** The compact row keeps a bounded number of avatars and summarises the rest. */
export function compactChipWindow(
  agents: readonly AliasAgent[],
  cap = 6,
): CompactChipWindow {
  return {
    visible: agents.slice(0, cap),
    overflow: Math.max(0, agents.length - cap),
  };
}

export const FOLLOWING_TIER_LABELS: Record<FollowingTier, string> = {
  here: "Here",
  main: "Main",
  everywhere: "Everywhere",
};

export function tierControlOptions(
  current: FollowingTier,
): Array<{ tier: FollowingTier; label: string; selected: boolean }> {
  return (["here", "main", "everywhere"] as const).map((tier) => ({
    tier,
    label: FOLLOWING_TIER_LABELS[tier],
    selected: tier === current,
  }));
}

export type ChipDotTone = "attention" | "working" | "idle" | "error";

/** The chip's tiny dot: attention amber, running blue, idle/closed grey, error red. */
export function chipDotTone(agent: {
  status?: string;
  requiresAttention?: boolean;
}): ChipDotTone {
  if (agent.requiresAttention) return "attention";
  if (agent.status === "error") return "error";
  if (agent.status === "running" || agent.status === "initializing") return "working";
  return "idle";
}

export function agentInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const letters = [...(words[0] ?? "")].filter((character) => /[\p{L}\p{N}]/u.test(character));
  return (letters.slice(0, 2).join("") || "?").toUpperCase();
}

export function avatarRingFor(
  agent: Pick<AliasAgent, "workspaceId">,
  currentWorkspaceId: string,
  tier: FollowingTier,
): "solid" | "dashed" {
  return tier !== "here" && agent.workspaceId !== currentWorkspaceId
    ? "dashed"
    : "solid";
}

export function filterFollowedByTier(
  followed: readonly AliasAgent[],
  currentWorkspaceId: string,
  tier: FollowingTier,
  pinnedAgentIds: readonly string[] = [],
): AliasAgent[] {
  if (tier === "here") {
    return followed.filter((agent) => agent.workspaceId === currentWorkspaceId);
  }
  if (tier === "main") {
    return followed.filter((agent) => pinnedAgentIds.includes(agent.id));
  }
  return [...followed];
}

export interface AgentStatusPill {
  label: string;
  tone: AgentPillTone;
  icon: string;
}

/** Header pill: the live status in the card's own honest words. */
export function mapAgentStatusPill(
  agent: { status?: string; requiresAttention?: boolean } | null | undefined,
): AgentStatusPill {
  if (!agent) return { label: "Unknown", tone: "muted", icon: "HelpCircle" };
  const view = agentStatusView(agent.status ?? "", agent.requiresAttention === true);
  return { label: view.pillLabel, tone: view.pillTone, icon: view.icon };
}

/** The last messages of one agent's timeline, oldest first. */
export function tailMessages(
  entries: readonly ChatTimelineEntry[],
  limit = 2,
  agentName = "Agent",
): ChatMessage[] {
  if (limit <= 0) return [];
  return timelineMessages(entries, agentName).slice(-limit);
}

/** The most recent message the agent itself wrote, for the card summary. */
export function latestAgentReply(
  entries: readonly ChatTimelineEntry[],
  agentName = "Agent",
): ChatMessage | null {
  return [...timelineMessages(entries, agentName)].reverse().find((message) => message.role === "agent") ?? null;
}

export type FullViewMode = "reply-to-last" | "latest";

/**
 * The one message Full shows. "reply-to-last" finds the captain's most recent
 * message and returns the last agent message after it; "latest" returns the
 * newest agent message whatever it answers. With no captain message (or none
 * after the last one), it falls back to the newest agent message.
 */
export function fullViewMessage(
  messages: readonly ChatMessage[],
  mode: FullViewMode = "reply-to-last",
): ChatMessage | null {
  const agentMessages = messages.filter((message) => message.role === "agent");
  const latest = agentMessages[agentMessages.length - 1] ?? null;
  if (mode === "latest") return latest;
  let boundary = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === "captain") {
      boundary = index;
      break;
    }
  }
  if (boundary === -1) return latest;
  for (let index = messages.length - 1; index > boundary; index -= 1) {
    if (messages[index].role === "agent") return messages[index];
  }
  return null;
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
