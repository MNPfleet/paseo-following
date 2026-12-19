import type { AliasAgent } from "../shared/resolve";

export function agent(overrides: Partial<AliasAgent> & { id: string }): AliasAgent;
export function agent(id: string, overrides?: Partial<AliasAgent>): AliasAgent;
export function agent(
  input: string | (Partial<AliasAgent> & { id: string }),
  overrides: Partial<AliasAgent> = {},
): AliasAgent {
  const base = typeof input === "string" ? { id: input, ...overrides } : input;
  return {
    title: base.id,
    labels: {},
    status: "idle",
    archivedAt: null,
    providerUnavailable: false,
    workspaceId: "w1",
    workspaceName: "Alpha",
    lastUserMessageAt: null,
    ...base,
  };
}
