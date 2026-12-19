export const AGENT_STATUSES = ["initializing", "idle", "running", "error", "closed"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export function isAgentStatus(value: string): value is AgentStatus {
  return (AGENT_STATUSES as readonly string[]).includes(value);
}

export function isClosedStatus(value: string): boolean {
  return value === "closed";
}

export type AgentStatusTone = "active" | "success" | "warning" | "danger" | "muted";

export type AgentPillTone = "accent" | "success" | "warning" | "danger" | "muted";

export interface AgentStatusView {
  label: string;
  tone: AgentStatusTone;
  closed: boolean;
  unreachable: boolean;
  pillLabel: string;
  pillTone: AgentPillTone;
  icon: string;
}

/** The one place raw agent status strings become a label and tone. */
export function agentStatusView(status: string, requiresAttention = false): AgentStatusView {
  if (requiresAttention) {
    return {
      label: "Needs attention",
      tone: "danger",
      closed: false,
      unreachable: false,
      pillLabel: "Needs attention",
      pillTone: "warning",
      icon: "AlertTriangle",
    };
  }
  switch (status) {
    case "running":
      return {
        label: "Running",
        tone: "active",
        closed: false,
        unreachable: false,
        pillLabel: "Working",
        pillTone: "accent",
        icon: "LoaderCircle",
      };
    case "idle":
      return {
        label: "Idle",
        tone: "success",
        closed: false,
        unreachable: false,
        pillLabel: "Idle",
        pillTone: "success",
        icon: "Check",
      };
    case "initializing":
      return {
        label: "Starting",
        tone: "muted",
        closed: false,
        unreachable: false,
        pillLabel: "Starting",
        pillTone: "muted",
        icon: "LoaderCircle",
      };
    case "error":
      return {
        label: "Error",
        tone: "danger",
        closed: false,
        unreachable: false,
        pillLabel: "Error",
        pillTone: "danger",
        icon: "AlertCircle",
      };
    case "closed":
      return {
        label: "Unreachable",
        tone: "danger",
        closed: true,
        unreachable: true,
        pillLabel: "Unreachable",
        pillTone: "danger",
        icon: "XCircle",
      };
    default:
      return {
        label: "Idle",
        tone: "muted",
        closed: false,
        unreachable: false,
        pillLabel: "Idle",
        pillTone: "muted",
        icon: "Check",
      };
  }
}
