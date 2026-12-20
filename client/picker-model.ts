import { agentReference, type AgentReference } from "../shared/agent-reference";
import { isClosedStatus } from "../shared/agent-status";
import {
  agentDisplayName,
  agentWorkspaceLabel,
  normalizeAlias,
  type AliasAgent,
} from "../shared/resolve";

export interface PickerAgentSeat extends AgentReference {
  status: string;
  lastUserMessageAt: string | null;
}

export interface PickerTargetGroup {
  /** Normalized name, so the same agent name collapses to one row. */
  key: string;
  name: string;
  /** Seats sharing the name, most recently active first. */
  seats: PickerAgentSeat[];
  primary: PickerAgentSeat;
  count: number;
  workspaceName: string | null;
  lastUserMessageAt: string | null;
}

export type PickerRow =
  | { kind: "reply"; seat: PickerAgentSeat }
  | { kind: "group"; group: PickerTargetGroup }
  | { kind: "seat"; group: PickerTargetGroup; seat: PickerAgentSeat };

export interface PickerSection {
  workspaceId: string | null;
  workspaceName: string | null;
  isCurrent: boolean;
  groups: PickerTargetGroup[];
}

export interface PickerEmptyState {
  message: string;
  actionLabel: string | null;
}

export interface PickerFilterOptions {
  currentWorkspaceId: string;
  includeAllWorkspaces: boolean;
  currentAgentId?: string;
  includeClosed?: boolean;
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function toPickerSeat(agent: AliasAgent): PickerAgentSeat {
  return {
    ...agentReference({
      id: agent.id,
      name: agentDisplayName(agent),
      workspaceId: agent.workspaceId,
      workspaceName: agentWorkspaceLabel(agent),
    }),
    status: agent.status,
    lastUserMessageAt: agent.lastUserMessageAt ?? null,
  };
}

/** Default scope: open agents in this workspace; archived and closed agents never appear. */
export function filterPickerAgents(
  agents: readonly AliasAgent[],
  options: PickerFilterOptions,
): AliasAgent[] {
  return agents.filter((agent) => {
    if (options.currentAgentId && agent.id === options.currentAgentId) return false;
    if (agent.archivedAt) return false;
    if (isClosedStatus(agent.status) && !options.includeClosed) return false;
    if (!options.includeAllWorkspaces && agent.workspaceId !== options.currentWorkspaceId) return false;
    return true;
  });
}

/** One row per name, with the most recently active seat standing for the group. */
export function groupPickerAgents(agents: readonly AliasAgent[]): PickerTargetGroup[] {
  const byName = new Map<string, PickerTargetGroup>();
  for (const agent of agents) {
    const seat = toPickerSeat(agent);
    const key = normalizeAlias(seat.name) || seat.id;
    const existing = byName.get(key);
    if (existing) {
      existing.seats.push(seat);
      existing.count += 1;
    } else {
      byName.set(key, {
        key,
        name: seat.name,
        seats: [seat],
        primary: seat,
        count: 1,
        workspaceName: seat.workspaceName,
        lastUserMessageAt: seat.lastUserMessageAt,
      });
    }
  }
  const groups = [...byName.values()];
  for (const group of groups) {
    group.seats.sort(
      (a, b) =>
        timestamp(b.lastUserMessageAt) - timestamp(a.lastUserMessageAt) ||
        a.id.localeCompare(b.id),
    );
    group.primary = group.seats[0];
    group.count = group.seats.length;
    group.workspaceName = group.primary.workspaceName;
    group.lastUserMessageAt = group.primary.lastUserMessageAt;
  }
  groups.sort(
    (a, b) =>
      timestamp(b.lastUserMessageAt) - timestamp(a.lastUserMessageAt) ||
      a.name.localeCompare(b.name),
  );
  return groups;
}

function groupMatches(group: PickerTargetGroup, query: string): boolean {
  const needle = normalizeAlias(query);
  if (!needle) return true;
  return (
    normalizeAlias(group.name).includes(needle) ||
    normalizeAlias(group.workspaceName ?? "").includes(needle) ||
    group.seats.some(
      (seat) =>
        normalizeAlias(seat.workspaceName ?? "").includes(needle) ||
        normalizeAlias(seat.status).includes(needle),
    )
  );
}

export function buildPickerGroups(
  agents: readonly AliasAgent[],
  options: PickerFilterOptions,
  query = "",
): PickerTargetGroup[] {
  return groupPickerAgents(filterPickerAgents(agents, options)).filter((group) =>
    groupMatches(group, query),
  );
}

/** Groups name-deduped rows by workspace, current workspace first. */
export function groupPickerSections(
  groups: readonly PickerTargetGroup[],
  currentWorkspaceId: string,
): PickerSection[] {
  const sections = new Map<string, PickerSection>();
  for (const group of groups) {
    const workspaceId = group.primary.workspaceId;
    const key = workspaceId ?? "__unknown__";
    let section = sections.get(key);
    if (!section) {
      section = {
        workspaceId,
        workspaceName: group.primary.workspaceName,
        isCurrent: workspaceId === currentWorkspaceId,
        groups: [],
      };
      sections.set(key, section);
    }
    section.groups.push(group);
  }
  return [...sections.values()].sort(
    (a, b) =>
      Number(b.isCurrent) - Number(a.isCurrent) ||
      (a.workspaceName ?? "").localeCompare(b.workspaceName ?? ""),
  );
}

/** Flattens sections (and expanded seats) into at most `limit` keyboard-navigable rows. */
export function flattenPickerRows(
  sections: readonly PickerSection[],
  expandedKeys: ReadonlySet<string>,
  limit = 20,
  quickReply: PickerAgentSeat | null = null,
): PickerRow[] {
  const rows: PickerRow[] = [];
  if (quickReply) rows.push({ kind: "reply", seat: quickReply });
  for (const section of sections) {
    for (const group of section.groups) {
      rows.push({ kind: "group", group });
      if (expandedKeys.has(group.key)) {
        for (const seat of group.seats) rows.push({ kind: "seat", group, seat });
      }
      if (rows.length >= limit) return rows.slice(0, limit);
    }
  }
  return rows.slice(0, limit);
}

/** What the empty list says, with a one-tap escape from the workspace-only scope. */
export function pickerEmptyState(includeAll: boolean, query = ""): PickerEmptyState {
  if (!includeAll && query.trim().length === 0) {
    return {
      message: "No other open agents in this workspace.",
      actionLabel: "Show agents from all workspaces",
    };
  }
  return { message: "No agents match.", actionLabel: null };
}

export function rowSeat(row: PickerRow): PickerAgentSeat {
  return row.kind === "group" ? row.group.primary : row.seat;
}

export function topPickerPick(rows: readonly PickerRow[]): PickerAgentSeat | null {
  const [first] = rows;
  return first ? rowSeat(first) : null;
}

export function formatRelativeTime(iso: string | null | undefined, now: Date): string {
  const at = timestamp(iso);
  if (at === 0) return "no activity";
  const delta = Math.max(0, now.getTime() - at);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (delta < minute) return "just now";
  if (delta < hour) return `${Math.floor(delta / minute)}m ago`;
  if (delta < day) return `${Math.floor(delta / hour)}h ago`;
  if (delta < 7 * day) return `${Math.floor(delta / day)}d ago`;
  return new Date(at).toISOString().slice(0, 10);
}

/** The quick reply row only exists for an active parent that is still reachable. */
export function replyTargetFor(
  currentAgent: { parentAgentId?: string | null } | null | undefined,
  parentSeat: PickerAgentSeat | null | undefined,
): PickerAgentSeat | null {
  const parentId = currentAgent?.parentAgentId;
  if (!parentId || !parentSeat) return null;
  if (parentSeat.id !== parentId) return null;
  if (isClosedStatus(parentSeat.status)) return null;
  return parentSeat;
}

/** Searchable follow choices, excluding agents already followed. */
export function buildParticipantOptions(
  agents: readonly AliasAgent[],
  query: string,
  existingIds: readonly string[],
  currentWorkspaceId: string,
  limit = 20,
  includeClosed = false,
): PickerTargetGroup[] {
  return buildPickerGroups(
    agents,
    { currentWorkspaceId, includeAllWorkspaces: true, includeClosed },
    query,
  )
    .filter((group) => !existingIds.includes(group.primary.id))
    .slice(0, limit);
}
