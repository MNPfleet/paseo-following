export const AGENT_STATUSES = ["initializing", "idle", "running", "error", "closed"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export function isAgentStatus(value: string): value is AgentStatus {
  return (AGENT_STATUSES as readonly string[]).includes(value);
}

export function isClosedStatus(value: string): boolean {
  return value === "closed";
}

export type AgentStatusTone = "active" | "success" | "warning" | "danger" | "muted";

export interface AgentStatusView {
  label: string;
  tone: AgentStatusTone;
  closed: boolean;
  unreachable: boolean;
}

/** The one place raw agent status strings become a label and tone. */
export function agentStatusView(status: string, requiresAttention = false): AgentStatusView {
  if (requiresAttention) {
    return { label: "Needs attention", tone: "danger", closed: false, unreachable: false };
  }
  switch (status) {
    case "running":
      return { label: "Running", tone: "active", closed: false, unreachable: false };
    case "idle":
      return { label: "Idle", tone: "success", closed: false, unreachable: false };
    case "initializing":
      return { label: "Starting", tone: "muted", closed: false, unreachable: false };
    case "error":
      return { label: "Error", tone: "danger", closed: false, unreachable: false };
    case "closed":
      return { label: "Unreachable", tone: "danger", closed: true, unreachable: true };
    default:
      return { label: "Idle", tone: "muted", closed: false, unreachable: false };
  }
}
