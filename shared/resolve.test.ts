import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeResolutionError,
  rankAgentsForPicker,
  resolveAlias,
  type AliasAgent,
} from "./resolve";

function agent(overrides: Partial<AliasAgent> & { id: string }): AliasAgent {
  return {
    title: overrides.id,
    labels: {},
    status: "idle",
    archivedAt: null,
    providerUnavailable: false,
    ...overrides,
  };
}

test("matches title case-insensitively and uniquely", () => {
  const agents = [agent({ id: "a1", title: "Reviewer" }), agent({ id: "a2", title: "Builder" })];
  const result = resolveAlias(agents, "rEvIeWeR");
  assert.equal(result.kind, "matched");
  if (result.kind === "matched") {
    assert.equal(result.agent.id, "a1");
    assert.equal(result.name, "Reviewer");
  }
});

test("matches an explicit alias label", () => {
  const agents = [agent({ id: "a1", title: "Agent One", labels: { alias: "rev" } })];
  const result = resolveAlias(agents, "rev");
  assert.equal(result.kind, "matched");
  if (result.kind === "matched") assert.equal(result.agent.id, "a1");
});

test("ambiguous alias lists candidates and names the alias", () => {
  const agents = [
    agent({ id: "a1", title: "Reviewer" }),
    agent({ id: "a2", title: "reviewer" }),
  ];
  const result = resolveAlias(agents, "Reviewer");
  assert.equal(result.kind, "ambiguous");
  if (result.kind === "ambiguous") {
    assert.deepEqual(result.candidates.map((c) => c.id), ["a1", "a2"]);
  }
  const message = describeResolutionError(result as Extract<typeof result, { kind: "ambiguous" }>);
  assert.match(message, /Reviewer/);
  assert.match(message, /a1/);
  assert.match(message, /a2/);
});

test("archived match is reported as archived, not unknown", () => {
  const agents = [agent({ id: "a1", title: "Old", archivedAt: "2026-01-01T00:00:00Z" })];
  const result = resolveAlias(agents, "old");
  assert.equal(result.kind, "archived");
  if (result.kind === "archived") {
    assert.match(describeResolutionError(result), /archived/);
    assert.match(describeResolutionError(result), /old/);
  }
});

test("archived agent does not shadow an active agent with the same alias", () => {
  const agents = [
    agent({ id: "old", title: "Reviewer", archivedAt: "2026-01-01T00:00:00Z" }),
    agent({ id: "new", title: "Reviewer" }),
  ];
  const result = resolveAlias(agents, "reviewer");
  assert.equal(result.kind, "matched");
  if (result.kind === "matched") assert.equal(result.agent.id, "new");
});

test("unreachable and unknown agents name the alias", () => {
  const agents = [
    agent({ id: "closed", title: "Closed" , status: "closed" }),
    agent({ id: "down", title: "Down", providerUnavailable: true }),
  ];
  const closed = resolveAlias(agents, "closed");
  assert.equal(closed.kind, "unreachable");
  if (closed.kind === "unreachable") assert.match(describeResolutionError(closed), /closed/);
  const down = resolveAlias(agents, "down");
  assert.equal(down.kind, "unreachable");
  const missing = resolveAlias(agents, "ghost");
  assert.equal(missing.kind, "not_found");
  if (missing.kind === "not_found") {
    assert.match(describeResolutionError(missing), /ghost/);
  }
});

test("ranking prefers exact, then unique prefix, then unique substring", () => {
  const agents = [
    agent({ id: "sub", title: "Senior Reviewer" }),
    agent({ id: "prefix", title: "Review Bot" }),
    agent({ id: "exact", title: "Review" }),
  ];
  const exact = resolveAlias(agents, "review");
  assert.equal(exact.kind, "matched");
  if (exact.kind === "matched") {
    assert.equal(exact.agent.id, "exact");
    assert.equal(exact.match, "exact");
  }

  const prefix = resolveAlias(agents.filter((a) => a.id !== "exact"), "review");
  assert.equal(prefix.kind, "matched");
  if (prefix.kind === "matched") {
    assert.equal(prefix.agent.id, "prefix");
    assert.equal(prefix.match, "prefix");
  }

  const substring = resolveAlias(agents.filter((a) => a.id !== "exact" && a.id !== "prefix"), "review");
  assert.equal(substring.kind, "matched");
  if (substring.kind === "matched") {
    assert.equal(substring.agent.id, "sub");
    assert.equal(substring.match, "substring");
  }
});

test("equal prefix candidates are ambiguous, never guessed between", () => {
  const agents = [
    agent({ id: "a1", title: "Reviewer One", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "a2", title: "Reviewer Two", workspaceId: "w2", workspaceName: "Beta" }),
  ];
  const result = resolveAlias(agents, "review");
  assert.equal(result.kind, "ambiguous");
  if (result.kind === "ambiguous") {
    assert.equal(result.match, "prefix");
    assert.deepEqual(result.candidates.map((c) => c.id), ["a1", "a2"]);
    assert.match(describeResolutionError(result), /Alpha/);
    assert.match(describeResolutionError(result), /Beta/);
  }
});

test("the current workspace wins before another workspace with a stronger tier", () => {
  const agents = [
    agent({ id: "here", title: "Ellis Assistant", workspaceId: "w1", workspaceName: "Here" }),
    agent({ id: "there", title: "Ellis", workspaceId: "w2", workspaceName: "There" }),
  ];
  const result = resolveAlias(agents, "ellis", { currentWorkspaceId: "w1" });
  assert.equal(result.kind, "matched");
  if (result.kind === "matched") assert.equal(result.agent.id, "here");
});

test("falls back to other workspaces when the current workspace has no match", () => {
  const agents = [
    agent({ id: "here", title: "Builder", workspaceId: "w1", workspaceName: "Here" }),
    agent({ id: "there", title: "Ellis", workspaceId: "w2", workspaceName: "There" }),
  ];
  const result = resolveAlias(agents, "ellis", { currentWorkspaceId: "w1" });
  assert.equal(result.kind, "matched");
  if (result.kind === "matched") {
    assert.equal(result.agent.id, "there");
    assert.equal(result.agent.workspaceName, "There");
  }
});

test("the caller is excluded from every match tier", () => {
  const agents = [
    agent({ id: "me", title: "Reviewer", workspaceId: "w1" }),
    agent({ id: "other", title: "Builder", workspaceId: "w1" }),
  ];
  const result = resolveAlias(agents, "reviewer", { currentAgentId: "me", currentWorkspaceId: "w1" });
  assert.equal(result.kind, "not_found");
});

test("archived agents in other workspaces are excluded instead of reported", () => {
  const agents = [
    agent({ id: "here", title: "Builder", workspaceId: "w1" }),
    agent({ id: "old", title: "Ellis", workspaceId: "w2", archivedAt: "2026-01-01T00:00:00Z" }),
  ];
  const result = resolveAlias(agents, "ellis", { currentWorkspaceId: "w1" });
  assert.equal(result.kind, "not_found");
  if (result.kind === "not_found") {
    assert.equal(result.suggestions.some((s) => s.id === "old"), false);
  }
});

test("not-found carries did-you-mean candidates and a picker hint", () => {
  const agents = [
    agent({ id: "a1", title: "Ellis the Reviewer", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "a2", title: "Builder", workspaceId: "w1", workspaceName: "Alpha" }),
  ];
  const result = resolveAlias(agents, "ellsi", { currentWorkspaceId: "w1" });
  assert.equal(result.kind, "not_found");
  if (result.kind === "not_found") {
    assert.equal(result.suggestions[0].id, "a1");
    const message = describeResolutionError(result);
    assert.match(message, /Ellis the Reviewer/);
    assert.match(message, /Beta/);
    assert.match(message, /picker/);
  }
});

test("picker ranking groups the current workspace first, then match quality", () => {
  const agents = [
    agent({ id: "other-exact", title: "Ellis", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "here-prefix", title: "Ellis Helper", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "here-none", title: "Builder", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "other-sub", title: "Senior Ellis", workspaceId: "w2", workspaceName: "Beta" }),
  ];
  const ranked = rankAgentsForPicker(agents, "ellis", "w1");
  assert.deepEqual(ranked.map((a) => a.id), [
    "here-prefix",
    "here-none",
    "other-exact",
    "other-sub",
  ]);
});
