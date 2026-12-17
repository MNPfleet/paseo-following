import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeResolutionError,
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
