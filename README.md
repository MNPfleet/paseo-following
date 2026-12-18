# Paseo Agent Room

Routing and room surfaces for Paseo agents.

## Milestone 1: `/to <alias> <message>`

An explicit one-shot slash command that hands a message to another agent in the
current workspace:

- **Explicit routing** — nothing listens to `@mentions` or rewrites normal chat.
  Only `/to` runs plugin code; Paseo never sends the command text to the current agent.
- **Alias resolution** — matches another agent's title or `alias` / `name` label
  case-insensitively and exactly. The calling agent is never a target. An
  ambiguous alias fails and lists candidates. Unknown, archived, and unreachable
  agents fail with an error naming the alias.
- **Queued delivery** — the server sends with
  `paseo.agents.ref(agentId).send(message, { activeTurnBehavior: "queue" })`, so an
  active turn on the target is never interrupted.
- **Durable routing record** — JSONL records under
  `$PASEO_HOME/plugin-data/to-router/routing-records.jsonl` (default `~/.paseo`).
  Each attempt is written as `pending` *before* the send, then its outcome
  (`queued` or `failed`) is appended under the same record id; readers keep the
  latest record per id. Records store the record id, timestamps, current agent,
  workspace, host, alias, resolved target id/name, the full message body,
  delivery state (`pending` / `queued` / `failed`), and error. A delivery can
  never happen without a record of it.
- **One message limit** — a message is at most 4000 characters. Longer messages
  are refused with an error naming the limit; they are never truncated, so what
  the recipient receives is exactly what the routing log stores.
- **Timeline receipt** — appended to the *current* agent's timeline via
  `timeline.append({ type: "plugin", kind: "to-route-receipt", version: 1, ... })`.
  Shows the recipient, state (`Queued` / `Failed` — never "done"), message
  preview, and an action that opens the target conversation through
  `paseo://h/<serverId>/agent/<agentId>`. On failure the receipt says failed and,
  only when a routing record really exists, notes that the body was kept for
  retry.
- **Usage errors** — `/to` with a missing alias or message shows
  `Usage: /to <alias> <message>`.

Out of scope for this milestone: `@agent` interception, reply mirroring, room UI,
cross-host delivery, LLM calls.

## Layout

```
paseo-plugin.json       plugin manifest (id: to-router)
index.client.tsx        registers the /to slash command and receipt renderer
index.server.ts         registers the route RPC handler
shared/parse.ts         pure /to argument parser
shared/resolve.ts       pure case-insensitive alias resolver
shared/receipt.ts       receipt schema, formatter, deep-link helper
shared/contracts.ts     defineRpc contract shared by client and server
server/store.ts         JSONL routing log + body cap
server/route.ts         pure routing orchestration (testable with fake deps)
server/entry.ts         wires paseo.agents.list/ref/timeline to server/route
client/command.ts       slash command contribution
client/route-receipt.tsx timeline renderer
```

## Development

```bash
npm install
npm run typecheck
npm test
```

Tests use Node's test runner via `tsx` and cover the parser, alias resolution,
receipt formatting, routing handler states, the client command's error
surfacing, the real SDK wiring in `server/entry.ts`, and the routing log.

## Trying it locally

Install this checkout into your Paseo daemon (the install source must be an
absolute path):

```bash
paseo plugin install /absolute/path/to/this/checkout
```

Open an agent composer in a workspace that has at least one other agent, then
type:

```
/to <alias> <message>
```

The alias is a single token, matched case-insensitively and exactly against the
target agent's title or its `alias` / `name` label. An agent with a multi-word
title (for example `Code Reviewer`) is only reachable if it also has a one-token
label such as `alias=reviewer`; give it a short alias label first.

The current agent's timeline shows a routing receipt. Inspect the durable log at:

```bash
tail -n 20 "$PASEO_HOME/plugin-data/to-router/routing-records.jsonl"
```

(`PASEO_HOME` defaults to `~/.paseo`.)

To stop using it, disable it (keeps the configuration) or remove it entirely:

```bash
paseo plugin disable to-router
paseo plugin remove to-router
```

Re-enable a disabled plugin with `paseo plugin enable to-router`. After changing
this checkout, reload the installed plugin with `paseo plugin reload to-router`.

## Troubleshooting

- **"queue unsupported by host" / update-host error** — older Paseo hosts reject
  `{ activeTurnBehavior: "queue" }`. Update Paseo; the plugin intentionally does
  not fall back to interrupting sends.
- **Alias not found** — the alias is one token and must match the target agent's
  title (or its `alias` / `name` label) exactly, ignoring case. A multi-word title
  needs a one-token alias label to be reachable. Subagents are included in the
  lookup; archived agents are detected and reported separately.
- **Receipt doesn't open the target** — the link uses
  `paseo://h/<serverId>/agent/<agentId>`; the target agent is on the same host
  because routing is workspace-scoped.
