import {
  agentDisplayName,
  agentWorkspaceLabel,
  isUnreachable,
  normalizeAlias,
  type AliasAgent,
} from "../shared/resolve";
import type { AgentStatus } from "../shared/agent-status";

export interface MultiPickerAgent {
  id: string;
  name: string;
  status: AgentStatus;
  workspaceId: string | null;
  workspaceName: string;
  unreachable: boolean;
}

export interface MultiPickerSection {
  workspaceId: string | null;
  workspaceName: string;
  isCurrent: boolean;
  agents: MultiPickerAgent[];
}

export type QuickSelect = "idle-here" | "idle" | "clear";

export function multiPickerSections(
  agents: readonly AliasAgent[],
  currentWorkspaceId: string,
  currentAgentId?: string,
  includeClosed = false,
): MultiPickerSection[] {
  // One row per name, keeping the most recently active seat; closed agents stay
  // visible so the row can explain that they are unreachable.
  const byName = new Map<string, AliasAgent>();
  for (const agent of agents) {
    if (agent.id === currentAgentId || agent.archivedAt) continue;
    if (!includeClosed && agent.status === "closed") continue;
    const key = normalizeAlias(agentDisplayName(agent)) || agent.id;
    const existing = byName.get(key);
    if (
      !existing ||
      Date.parse(agent.lastUserMessageAt ?? "") > Date.parse(existing.lastUserMessageAt ?? "")
    ) {
      byName.set(key, agent);
    }
  }
  const sections = new Map<string, MultiPickerSection>();
  for (const agent of byName.values()) {
    const workspaceId = agent.workspaceId ?? null;
    const key = workspaceId ?? "__unknown__";
    let section = sections.get(key);
    if (!section) {
      section = {
        workspaceId,
        workspaceName: agentWorkspaceLabel(agent),
        isCurrent: workspaceId === currentWorkspaceId,
        agents: [],
      };
      sections.set(key, section);
    }
    section.agents.push({
      id: agent.id,
      name: agentDisplayName(agent),
      status: agent.status,
      workspaceId,
      workspaceName: agentWorkspaceLabel(agent),
      unreachable: isUnreachable(agent),
    });
  }
  return [...sections.values()]
    .map((section) => ({
      ...section,
      agents: section.agents.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) || a.workspaceName.localeCompare(b.workspaceName),
    );
}

export function flattenSections(sections: readonly MultiPickerSection[]): MultiPickerAgent[] {
  return sections.flatMap((section) => section.agents);
}

export function toggleSelection(selected: readonly string[], agentId: string): string[] {
  return selected.includes(agentId)
    ? selected.filter((id) => id !== agentId)
    : [...selected, agentId];
}

export function quickSelection(
  sections: readonly MultiPickerSection[],
  mode: QuickSelect,
): string[] {
  if (mode === "clear") return [];
  const idle = flattenSections(sections).filter(
    (agent) => !agent.unreachable && agent.status === "idle",
  );
  if (mode === "idle-here") {
    return idle.filter((agent) => sections.find((section) => section.agents.includes(agent))?.isCurrent).map((agent) => agent.id);
  }
  return idle.map((agent) => agent.id);
}

export function pickerButtonLabel(count: number, hasMessage: boolean): string {
  if (count === 0) return "Select agents";
  return hasMessage ? `Send to ${count} agent${count === 1 ? "" : "s"}` : `Add ${count} agent${count === 1 ? "" : "s"}`;
}

export function agentStatusLabel(agent: MultiPickerAgent): {
  label: string;
  tone: "muted" | "active" | "danger";
} {
  if (agent.unreachable) return { label: "Unreachable", tone: "danger" };
  if (agent.status === "running" || agent.status === "initializing") {
    return { label: "Busy · queues", tone: "active" };
  }
  if (agent.status === "error") return { label: "Error", tone: "danger" };
  return { label: "Idle", tone: "muted" };
}

export interface BroadcastResultRow {
  agentId: string;
  label: "Queued" | "Failed";
  error: string | null;
}

export function broadcastResults(
  selected: readonly string[],
  results: Readonly<Record<string, { ok: boolean; error: string | null }>>,
): BroadcastResultRow[] {
  return selected.map((agentId) => {
    const result = results[agentId];
    return result?.ok
      ? { agentId, label: "Queued", error: null }
      : { agentId, label: "Failed", error: result?.error ?? "No result." };
  });
}

/** Workspace headers with no rows are noise in the sheet. */
export function dropEmptySections(
  sections: readonly MultiPickerSection[],
): MultiPickerSection[] {
  return sections.filter((section) => section.agents.length > 0);
}
