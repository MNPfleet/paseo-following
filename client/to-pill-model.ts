import type { AliasAgent } from "../shared/resolve";
import { agentDisplayName, agentWorkspaceLabel } from "../shared/resolve";
import { formatRelativeTime } from "./picker-model";

export interface PillTarget {
  name: string;
}

export function shouldShowToPill(hasTarget: boolean, followingChipCount: number): boolean {
  return hasTarget || followingChipCount === 0;
}

export function pillLabel(targets: readonly PillTarget[]): string {
  if (targets.length === 0) return "To: pick target";
  if (targets.length === 1) return `To: ${targets[0].name}`;
  return `To: ${targets.length} agents`;
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function statusRank(status: string): number {
  if (status === "idle") return 0;
  if (status === "initializing") return 1;
  if (status === "running") return 2;
  if (status === "error") return 3;
  return 4;
}

/** Up to three suggested agents: this workspace, then idle, then most recent. */
export function suggestedAgents(
  agents: readonly AliasAgent[],
  currentWorkspaceId: string,
  currentAgentId?: string,
  cap = 3,
  includeClosed = false,
): AliasAgent[] {
  return agents
    .filter(
      (agent) =>
        agent.id !== currentAgentId &&
        !agent.archivedAt &&
        (includeClosed || agent.status !== "closed"),
    )
    .sort(
      (a, b) =>
        Number(b.workspaceId === currentWorkspaceId) - Number(a.workspaceId === currentWorkspaceId) ||
        statusRank(a.status) - statusRank(b.status) ||
        timestamp(b.lastUserMessageAt) - timestamp(a.lastUserMessageAt) ||
        agentDisplayName(a).localeCompare(agentDisplayName(b)),
    )
    .slice(0, cap);
}

export function idleAgentsInWorkspace(
  agents: readonly AliasAgent[],
  currentWorkspaceId: string,
  currentAgentId?: string,
): AliasAgent[] {
  return agents.filter(
    (agent) =>
      agent.id !== currentAgentId &&
      !agent.archivedAt &&
      agent.status === "idle" &&
      agent.workspaceId === currentWorkspaceId,
  );
}

/** The swap control moves to the next suggestion, wrapping around. */
export function cycleSelection(
  selectedIds: readonly string[],
  suggestedIds: readonly string[],
): string[] {
  if (suggestedIds.length === 0) return [...selectedIds];
  const current = selectedIds[0];
  const index = suggestedIds.indexOf(current);
  return [suggestedIds[(index + 1) % suggestedIds.length]];
}

export function prefillDecision(prefillOnCardOpen: boolean, composerPrompt: string): boolean {
  return prefillOnCardOpen && composerPrompt.trim().length === 0;
}

export function suggestedSubtitle(agent: AliasAgent, now: Date): string {
  const kind = agent.labels.role ?? agent.labels.kind ?? "agent";
  const status = agent.status === "running" ? "busy" : agent.status;
  const relative = formatRelativeTime(agent.lastUserMessageAt, now).replace(/ ago$/, "");
  return `${kind} · ${agentWorkspaceLabel(agent)} · ${status} ${relative}`;
}

export interface ToPopoverModel {
  suggested: AliasAgent[];
  idleHere: AliasAgent[];
  allAgentsCount: number;
  selectionLabel: string;
  swapNextIds: string[];
}

/** Everything the quick To popover renders, in one testable model. */
export function toPopoverModel(input: {
  agents: readonly AliasAgent[];
  currentWorkspaceId: string;
  currentAgentId?: string;
  selectedIds: readonly string[];
  cap?: number;
  includeClosed?: boolean;
}): ToPopoverModel {
  const suggested = suggestedAgents(
    input.agents,
    input.currentWorkspaceId,
    input.currentAgentId,
    input.cap ?? 3,
    input.includeClosed ?? false,
  );
  const names = input.selectedIds.map((id) => ({
    name: input.agents.find((agent) => agent.id === id)?.title?.trim() || id,
  }));
  return {
    suggested,
    idleHere: idleAgentsInWorkspace(
      input.agents,
      input.currentWorkspaceId,
      input.currentAgentId,
    ),
    allAgentsCount: input.agents.filter(
      (agent) =>
        agent.id !== input.currentAgentId &&
        !agent.archivedAt &&
        (input.includeClosed || agent.status !== "closed"),
    ).length,
    selectionLabel: pillLabel(names),
    swapNextIds: cycleSelection(
      input.selectedIds,
      suggested.map((agent) => agent.id),
    ),
  };
}
