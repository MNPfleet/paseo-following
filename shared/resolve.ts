import { agentReference, type AgentReference } from "./agent-reference";
import { isAgentStatus, isClosedStatus, type AgentStatus } from "./agent-status";

export interface AliasAgent {
  id: string;
  title: string | null;
  labels: Readonly<Record<string, string>>;
  status: AgentStatus;
  archivedAt?: string | null;
  providerUnavailable?: boolean;
  workspaceId?: string | null;
  workspaceName?: string | null;
  lastUserMessageAt?: string | null;
  requiresAttention?: boolean;
  /** Resolved from the `paseo.parent-agent-id` label. */
  parentAgentId?: string | null;
}

export interface AliasCandidate extends AgentReference {}

export type MatchKind = "exact" | "prefix" | "substring";

export type AliasResolution =
  | { kind: "matched"; alias: string; agent: AliasAgent; name: string; match: MatchKind }
  | { kind: "ambiguous"; alias: string; candidates: AliasCandidate[]; match: MatchKind }
  | { kind: "archived"; alias: string; candidates: AliasCandidate[] }
  | { kind: "unreachable"; alias: string; agent: AliasAgent; name: string; match: MatchKind }
  | { kind: "not_found"; alias: string; suggestions: AliasCandidate[] };

export interface ResolveOptions {
  /** The caller, which is never a routing target. */
  currentAgentId?: string;
  /** Matches here win before agents in other workspaces are considered. */
  currentWorkspaceId?: string;
  /** Weakest match tier allowed; defaults to substring. */
  maxMatch?: MatchKind;
}

const MATCH_TIERS: readonly MatchKind[] = ["exact", "prefix", "substring"];

export function toAliasAgents(
  entries: ReadonlyArray<{
    agent: {
      id: string;
      title: string | null;
      labels?: Readonly<Record<string, string>>;
      status: string;
      archivedAt?: string | null;
      providerUnavailable?: boolean;
      workspaceId?: string | null;
      lastUserMessageAt?: string | null;
      requiresAttention?: boolean;
    };
  }>,
  workspaceNames: ReadonlyMap<string, string> = new Map(),
): AliasAgent[] {
  return entries.map(({ agent }) => ({
    id: agent.id,
    title: agent.title,
    labels: agent.labels ?? {},
    status: isAgentStatus(agent.status) ? agent.status : "idle",
    archivedAt: agent.archivedAt ?? null,
    providerUnavailable: agent.providerUnavailable === true,
    workspaceId: agent.workspaceId ?? null,
    workspaceName: agent.workspaceId ? (workspaceNames.get(agent.workspaceId) ?? null) : null,
    lastUserMessageAt: agent.lastUserMessageAt ?? null,
    requiresAttention: agent.requiresAttention === true,
    parentAgentId: agent.labels?.["paseo.parent-agent-id"] ?? null,
  }));
}

/** The alias names an agent answers to: its title and an explicit `alias`/`name` label. */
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

export function agentWorkspaceLabel(agent: AliasAgent): string | null {
  return agent.workspaceName?.trim() || agent.workspaceId?.trim() || null;
}

export function isArchived(agent: AliasAgent): boolean {
  return agent.archivedAt !== null && agent.archivedAt !== undefined;
}

export function isUnreachable(agent: AliasAgent): boolean {
  return agent.providerUnavailable === true || isClosedStatus(agent.status);
}

export function normalizeAlias(value: string): string {
  return value.trim().toLowerCase();
}

function matchesTier(agent: AliasAgent, needle: string, tier: MatchKind): boolean {
  return aliasesFor(agent).some((name) => {
    const normalized = normalizeAlias(name);
    if (tier === "exact") return normalized === needle;
    if (tier === "prefix") return normalized.startsWith(needle);
    return normalized.includes(needle);
  });
}

/** The strongest tier this agent matches, or null. Keeps ranking and resolution aligned. */
export function matchAgentTier(agent: AliasAgent, needle: string): MatchKind | null {
  if (needle.length === 0) return null;
  for (const tier of MATCH_TIERS) {
    if (matchesTier(agent, needle, tier)) return tier;
  }
  return null;
}

function toCandidate(agent: AliasAgent): AliasCandidate {
  return agentReference({
    id: agent.id,
    name: agentDisplayName(agent),
    workspaceId: agent.workspaceId,
    workspaceName: agent.workspaceName,
  });
}

function matchPool(
  pool: readonly AliasAgent[],
  needle: string,
  maxMatch: MatchKind,
): { match: MatchKind; agents: AliasAgent[] } | null {
  for (const tier of MATCH_TIERS) {
    const matches = pool.filter((agent) => matchesTier(agent, needle, tier));
    if (matches.length > 0) return { match: tier, agents: matches };
    if (tier === maxMatch) break;
  }
  return null;
}

function levenshtein(a: string, b: string): number {
  const rows = b.length + 1;
  let previous = Array.from({ length: rows }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

function closestCandidates(agents: readonly AliasAgent[], needle: string, limit = 5): AliasCandidate[] {
  return agents
    .map((agent) => {
      const distances = aliasesFor(agent).flatMap((name) => {
        const normalized = normalizeAlias(name);
        return [
          levenshtein(needle, normalized),
          ...normalized.split(/\s+/).map((word) => levenshtein(needle, word)),
        ];
      });
      return { agent, distance: Math.min(...distances, needle.length + 1) };
    })
    .sort((a, b) => a.distance - b.distance || agentDisplayName(a.agent).localeCompare(agentDisplayName(b.agent)))
    .slice(0, limit)
    .map(({ agent }) => toCandidate(agent));
}

/**
 * Resolves an alias case-insensitively: exact match first, then a unique prefix,
 * then a unique substring. The current workspace is searched before any other
 * workspace, and the caller is never a candidate. Equal candidates are reported
 * as ambiguous instead of being guessed between.
 */
export function resolveAlias(
  agents: readonly AliasAgent[],
  rawAlias: string,
  options: ResolveOptions = {},
): AliasResolution {
  const alias = rawAlias.trim();
  const needle = normalizeAlias(alias);
  const maxMatch = options.maxMatch ?? "substring";
  const usable = agents.filter((agent) => agent.id !== options.currentAgentId);
  const active = usable.filter((agent) => !isArchived(agent));

  if (needle.length === 0) {
    return { kind: "not_found", alias, suggestions: [] };
  }

  const currentPool =
    options.currentWorkspaceId === undefined
      ? active
      : active.filter((agent) => agent.workspaceId === options.currentWorkspaceId);
  const otherPool =
    options.currentWorkspaceId === undefined
      ? []
      : active.filter((agent) => agent.workspaceId !== options.currentWorkspaceId);

  for (const pool of [currentPool, otherPool]) {
    const matched = matchPool(pool, needle, maxMatch);
    if (!matched) continue;
    if (matched.agents.length > 1) {
      return {
        kind: "ambiguous",
        alias,
        candidates: matched.agents.map(toCandidate),
        match: matched.match,
      };
    }
    const agent = matched.agents[0];
    const name = agentDisplayName(agent);
    if (isUnreachable(agent)) {
      return { kind: "unreachable", alias, agent, name, match: matched.match };
    }
    return { kind: "matched", alias, agent, name, match: matched.match };
  }

  const archivedCurrent = usable.filter(
    (agent) =>
      isArchived(agent) &&
      (options.currentWorkspaceId === undefined || agent.workspaceId === options.currentWorkspaceId) &&
      matchesTier(agent, needle, "exact"),
  );
  if (archivedCurrent.length > 0) {
    return { kind: "archived", alias, candidates: archivedCurrent.map(toCandidate) };
  }

  return { kind: "not_found", alias, suggestions: closestCandidates(active, needle) };
}

function candidateList(candidates: readonly AliasCandidate[]): string {
  const shown = candidates.slice(0, 5).map((candidate) => {
    const workspace = candidate.workspaceName ?? candidate.workspaceId;
    return `${candidate.name} (${candidate.id}${workspace ? `, ${workspace}` : ""})`;
  });
  const suffix = candidates.length > shown.length ? ", …" : "";
  return `${shown.join(", ")}${suffix}`;
}

/** Human-readable error for a non-matched alias resolution; names the alias. */
export function describeResolutionError(resolution: Exclude<AliasResolution, { kind: "matched" }>): string {
  switch (resolution.kind) {
    case "not_found": {
      const suggestions =
        resolution.suggestions.length > 0
          ? ` Closest matches: ${candidateList(resolution.suggestions)}.`
          : "";
      return `No agent matches alias "${resolution.alias}".${suggestions} Pick an agent from the /to target picker.`;
    }
    case "ambiguous":
      return `Alias "${resolution.alias}" is ambiguous (${resolution.match} match); top matches: ${candidateList(resolution.candidates)}.`;
    case "archived":
      return `Agent "${resolution.alias}" is archived (${candidateList(resolution.candidates)}).`;
    case "unreachable":
      return `Agent "${resolution.alias}" (${resolution.name}) is unreachable right now.`;
  }
}

/**
 * Orders agents for the target picker: the current workspace first, then other
 * workspaces, and within each group by exact/prefix/substring match quality.
 */
export function rankAgentsForPicker(
  agents: readonly AliasAgent[],
  query: string,
  currentWorkspaceId?: string,
): AliasAgent[] {
  const needle = normalizeAlias(query);
  const scored = agents.map((agent, index) => {
    const tier = matchAgentTier(agent, needle);
    const score = tier === null ? 3 : MATCH_TIERS.indexOf(tier);
    const workspaceRank =
      currentWorkspaceId !== undefined && agent.workspaceId === currentWorkspaceId ? 0 : 1;
    return { agent, score, workspaceRank, index };
  });
  scored.sort(
    (a, b) =>
      a.workspaceRank - b.workspaceRank ||
      a.score - b.score ||
      agentDisplayName(a.agent).localeCompare(agentDisplayName(b.agent)) ||
      a.index - b.index,
  );
  return scored.map(({ agent }) => agent);
}
