export interface AliasAgent {
  id: string;
  title: string | null;
  labels: Readonly<Record<string, string>>;
  status: string;
  archivedAt?: string | null;
  providerUnavailable?: boolean;
}

export interface AliasCandidate {
  id: string;
  name: string;
}

export type AliasResolution =
  | { kind: "matched"; alias: string; agent: AliasAgent; name: string }
  | { kind: "ambiguous"; alias: string; candidates: AliasCandidate[] }
  | { kind: "archived"; alias: string; candidates: AliasCandidate[] }
  | { kind: "unreachable"; alias: string; agent: AliasAgent; name: string }
  | { kind: "not_found"; alias: string };

/** The alias names an agent answers to: its title and an explicit `alias` label. */
export function aliasesFor(agent: AliasAgent): string[] {
  const names: string[] = [];
  if (agent.title) names.push(agent.title);
  const labelAlias = agent.labels.alias ?? agent.labels.name;
  if (labelAlias) names.push(labelAlias);
  return names;
}

export function agentDisplayName(agent: AliasAgent): string {
  const title = agent.title?.trim();
  return title && title.length > 0 ? title : agent.id;
}

export function isArchived(agent: AliasAgent): boolean {
  return agent.archivedAt !== null && agent.archivedAt !== undefined;
}

export function isUnreachable(agent: AliasAgent): boolean {
  return agent.providerUnavailable === true || agent.status === "closed";
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function matchesAlias(agent: AliasAgent, alias: string): boolean {
  return aliasesFor(agent).some((name) => normalize(name) === alias);
}

/**
 * Resolves an alias (case-insensitive, exact match) against agents in one workspace.
 * Active matches win; ambiguous active matches list candidates; archived/unreachable
 * targets are reported explicitly instead of being silently treated as unknown.
 */
export function resolveAlias(agents: readonly AliasAgent[], rawAlias: string): AliasResolution {
  const alias = rawAlias.trim();
  const needle = normalize(alias);
  const matches = needle.length === 0 ? [] : agents.filter((agent) => matchesAlias(agent, needle));
  const active = matches.filter((agent) => !isArchived(agent));
  const archived = matches.filter((agent) => isArchived(agent));
  const toCandidate = (agent: AliasAgent): AliasCandidate => ({
    id: agent.id,
    name: agentDisplayName(agent),
  });

  if (active.length === 0) {
    if (archived.length > 0) {
      return { kind: "archived", alias, candidates: archived.map(toCandidate) };
    }
    return { kind: "not_found", alias };
  }
  if (active.length > 1) {
    return { kind: "ambiguous", alias, candidates: active.map(toCandidate) };
  }
  const agent = active[0];
  if (isUnreachable(agent)) {
    return { kind: "unreachable", alias, agent, name: agentDisplayName(agent) };
  }
  return { kind: "matched", alias, agent, name: agentDisplayName(agent) };
}

function candidateList(candidates: readonly AliasCandidate[]): string {
  return candidates.map((candidate) => `${candidate.name} (${candidate.id})`).join(", ");
}

/** Human-readable error for a non-matched alias resolution; names the alias. */
export function describeResolutionError(resolution: Exclude<AliasResolution, { kind: "matched" }>): string {
  switch (resolution.kind) {
    case "not_found":
      return `No active agent matches alias "${resolution.alias}" in this workspace.`;
    case "ambiguous":
      return `Alias "${resolution.alias}" is ambiguous; matches: ${candidateList(resolution.candidates)}.`;
    case "archived":
      return `Agent "${resolution.alias}" is archived (${candidateList(resolution.candidates)}).`;
    case "unreachable":
      return `Agent "${resolution.alias}" (${resolution.name}) is unreachable right now.`;
  }
}
