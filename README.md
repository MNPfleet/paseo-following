# Paseo Agent Room

Routing and room surfaces for Paseo agents.

## Milestone 1: `/to [<alias>] <message>`

An explicit one-shot slash command that hands a message to another agent:

- **Explicit routing** — nothing listens to `@mentions` or rewrites normal chat.
  Only `/to` runs plugin code; Paseo never sends the command text to the current agent.
- **Target picker** — a composer pill (`To: <target>`) opens a keyboard-first
  picker. By default it lists only non-closed agents in this workspace (archived
  excluded). An explicit **Include all workspaces** toggle adds agents from other
  workspaces, grouped under workspace headings with the current workspace first.
  When the workspace list is empty, a one-tap **Show agents from all workspaces**
  action switches scope. Rows are deduplicated by
  agent name: the most recently active seat (`lastUserMessageAt`) represents the
  group, showing the seat count, a relative recency such as `2h ago`, and the
  workspace; expanding a row lets you pick a specific seat. Typing filters the
  list client-side, at most 20 rows are shown, arrow keys move, and Enter takes
  the top row. The last agent picked per workspace is remembered in plugin
  settings and pre-selected the next time the picker opens. When the current
  agent has an active parent, a **Reply to last agent that messaged me** quick
  action sits at the top. Selecting sets the target, so `/to <message>` routes
  without an alias; the pill shows the target and can clear it.
- **Smart alias resolution** — matches another agent's title or `alias` / `name`
  label case-insensitively: exact match first, then a unique prefix, then a
  unique substring. The current workspace is searched first, then other
  workspaces on the same host. The calling agent is never a target. Equal
  candidates fail as ambiguous and list the top candidates with their
  workspaces; nothing is guessed between them. Archived agents in other
  workspaces are excluded, and unreachable agents are reported explicitly.
- **Cross-workspace fallback** — when the current workspace has no match, other
  workspaces are searched. The receipt names the target's workspace whenever it
  differs from the current one, so routing across projects is never silent.
- **Queued delivery** — the server sends with
  `paseo.agents.ref(agentId).send(message, { activeTurnBehavior: "queue" })`, so an
  active turn on the target is never interrupted.
- **Durable routing record** — JSONL records under
  `$PASEO_HOME/plugin-data/to-router/routing-records.jsonl` (default `~/.paseo`).
  Each attempt is written as `pending` *before* the send, then its outcome
  (`queued` or `failed`) is appended under the same record id; readers keep the
  latest record per id. Records store the record id, timestamps, current agent,
  workspace, host, alias, resolved target id/name/workspace, the full message
  body, delivery state (`pending` / `queued` / `failed`), and error. A delivery
  can never happen without a record of it.
- **One message limit** — a message is at most 4000 characters. Longer messages
  are refused with an error naming the limit; they are never truncated, so what
  the recipient receives is exactly what the routing log stores.
- **Timeline receipt** — appended to the *current* agent's timeline via
  `timeline.append({ type: "plugin", kind: "to-route-receipt", version: 1, ... })`.
  Shows the recipient (and the target's workspace when it differs), the target's
  live state (`Queued` / `Starting` / `Working` / `Idle` / `Error` /
  `Unreachable` / `Failed` — never "done" or "answered"), message preview, and
  an action that opens the target conversation through
  `paseo://h/<serverId>/agent/<agentId>`. On failure the receipt says failed and,
  only when a routing record really exists, notes that the body was kept for
  retry. When nothing matches, it lists the closest candidate names and points
  at the target picker.
- **Usage errors** — `/to` with a missing alias or message shows
  `Usage: /to <alias> <message>`.

Out of scope for this milestone: `@agent` interception, reply mirroring,
cross-host delivery, LLM calls.

## Milestone 2: Room view

Rooms are a standalone plugin screen, not a session chat. Open **Rooms** from
the sidebar (Users icon) or run `/room`; no agent tab or agent id is required.

- **Rooms** are global (not workspace-scoped) and stored in plugin storage at
  `$PASEO_HOME/plugin-data/to-router/rooms.json` (default `~/.paseo`). Each room
  has an id, name, participant agent ids, one default recipient (the room
  master), and created/updated timestamps. Create, rename, delete, add/remove
  participants, and change the master inline.
- **Roster strip** lists participants with the master marked `★` and the current
  composer target marked. Tap a participant to target it; the master is the
  default when nothing else is selected.
- **Participants** are added and removed through a searchable agent picker
  reusing the `/to` picker model (workspace-grouped, name-deduped, filtered) —
  there is no raw alias text box.
- **Composer** sends only to the selected recipient (the room master by
  default). The daemon queues the message to that one agent, writes the same
  routing record format to the routing log, enforces the 4000-character limit,
  and appends a best-effort receipt to the room master's timeline. Nothing is
  broadcast and no shared transcript is sent to agents. `/to` keeps its own
  alias, receipt, and cross-workspace behavior unchanged.
- **Merged transcript** reads each participant's timeline through
  `paseo.agents.ref(agentId).timeline.refetch(...)` and merges messages by
  timestamp with speaker labels. Assistant messages are labelled with the
  participant, user messages as `Captain`, and errors/notifications as system
  rows.
- **Fallback** if a participant timeline cannot be read: the screen says which
  reads failed and shows the messages routed from this room in the current
  session instead of pretending the transcript is complete. The timeline read
  API is available on this Paseo version, so the fallback is an error path, not
  the normal path.

### Per-agent footer cards

Interactive agent chats get one compact, read-only footer item:

- **Followed agents** are resolved explicitly: participants of the selected room
  (or the first room when none is selected) plus agents pinned in plugin
  settings (`pinnedAgentIds`). At most five cards render; the rest collapse into
  a summary row. There is no auto-follow of every agent.
- **Each card** starts collapsed: agent name, live status from `useAgent`
  (`Running` / `Finished` / `Needs attention`, plus error/unreachable states), the
  last one or two timeline messages, a relative time, and Open (via the
  `paseo://` deep link). Expanding loads more messages.
- **Live reads** use a tail `timeline.refetch` and `timeline.subscribe`.
  `subscription_restored`, `replacement`, and `rewind` trigger a refetch; ordinary
  timeline events append locally. Subscriptions are released on unmount or agent
  change. There is no polling and no server hook.
- **Strictly read-only:** the cards never send to or append into any agent's
  timeline. Pin/unpin only changes plugin settings.

Out of scope: auto-summaries between agents, cross-host rooms, reply mirroring
into native tabs, LLM calls.

## Layout

```
paseo-plugin.json       plugin manifest (id: to-router)
index.client.tsx        registers /to, the picker pill, receipt renderer, Rooms screen, and /room
index.server.ts         registers the route and room RPC handlers
shared/parse.ts         pure /to argument parser
shared/resolve.ts       pure alias resolver (exact/prefix/substring, workspaces)
shared/receipt.ts       receipt schema, formatter, deep-link helper
shared/contracts.ts     defineRpc contract shared by client and server
shared/settings.ts      picker recents schema and helpers (plugin settings)
shared/room.ts          room schema, room store operations, transcript merge
server/store.ts         JSONL routing log (latest record per id)
server/room-store.ts    JSON room persistence under plugin-data
server/route.ts         pure routing orchestration (testable with fake deps)
server/entry.ts         wires paseo.agents/workspaces/timeline to server/route
client/command.ts       slash command contribution
client/route-target-pill.tsx  target picker pill and searchable popover
client/picker-model.ts  pure picker filtering, dedup grouping, and row ordering
client/target-selection.ts    per-agent selected target state
client/route-receipt.tsx timeline renderer
client/room-screen.tsx  standalone Rooms screen, roster, transcript, and composer
client/room-selection.ts  currently selected room, shared with footer cards
client/chat-footer-followed.tsx  read-only followed-agent cards in agent chats
client/footer-model.ts  pure followed-set, status, tail, and refetch decisions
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

Open an agent composer in a workspace that has at least one other agent. Use the
`To:` pill above the composer to search for and select a target, then type:

```
/to <message>
```

Explicit routing still works without the pill, or with an alias when the pill has
no selection:

```
/to <alias> <message>
```

The alias is a single token, matched case-insensitively against the target
agent's title or its `alias` / `name` label: exact first, then a unique prefix,
then a unique substring. An agent with a multi-word title (for example
`Code Reviewer`) is easiest to reach with a one-token label such as
`alias=reviewer`. Agents in other workspaces are searched when this workspace has
no match; the receipt names the other workspace.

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
- **Alias not found** — the alias is one token matched against the target
  agent's title (or its `alias` / `name` label), ignoring case: exact first, then
  a unique prefix, then a unique substring. A multi-word title is easiest to
  reach with a one-token alias label. Subagents are included; archived agents in
  the current workspace are reported separately, and archived agents elsewhere
  are excluded. Use the `To:` pill to pick by name and workspace.
- **Receipt doesn't open the target** — the link uses
  `paseo://h/<serverId>/agent/<agentId>`; the target agent is on the same host,
  though it may live in another workspace.
