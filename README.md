# Paseo Agent Router

Mobile-first following and routing for Paseo agents. Paseo Following is designed
for the Paseo app on phones: a compact chat-footer UI with touch-first chips,
cards and pickers. It also runs on desktop and web wherever the same plugin API
exists.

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

## To pill

The `To:` pill shows when there is no target and the Following row has no other
agent chips; once a target is selected it reads `To: <name>` or `To: N agents`.
Tapping it opens a plain searchable target list grouped by workspace (status,
workspace name, and relative time per row) with a clear action when a target is
set. Choosing a row sets the target and closes the list. It does not send
messages or broadcast.

Opening a card selects that agent as the target. With the
`prefillOnCardOpen` setting (default off, configurable), an empty composer is pre-filled with
`/to ` so only the message remains; existing text is never overwritten, and
closing the card or clearing the target leaves typed text alone.

## Per-agent footer cards

Interactive agent chats get one compact, read-only footer item:

- **Followed agents** are resolved explicitly: agents pinned in plugin settings
  (`pinnedAgentIds`) plus child agents of the current agent (whose
  `paseo.parent-agent-id` label points at it), deduplicated. At most five cards
  render; the rest collapse into a summary row. The current agent is always
  excluded, even if it is pinned or matches its own child list; there is no
  auto-follow of every agent.
- **Each card** has a header status pill (live `useAgent` state: Working / Idle /
  Needs attention / Error / Unreachable) that toggles the card, a right-aligned
  relative time, the agent name, and in **Skim** the latest reply itself with
  structure-first local Skim over normalized plain text: headings, bullet leads,
  bold and code stay full strength, plain prose is lightly dimmed, and
  clause-level attention spans add red-underlined issues, accent decisions, and
  amber questions. A trailing question mark stays a question even when the
  sentence contains decision language. Spans never cross a line, cap at three,
  and are cached by message id + content, or in **Full** exactly one
  complete message: the last agent reply after your most recent message
  ("reply to my last message", the default) or the newest agent reply
  ("latest"), scrollable with no other entries. The timeline does not label who
  sent a user message, so the boundary is the last user-role message. The first
  tap anywhere on the middle body
  opens Full and reveals the Skim/Full control; after that, body taps do nothing
  so the inner list can scroll freely (nested scrolling is enabled on Android),
  and the control is the way back to Skim. The tail is read short first, so
  opening paints at once, and Full extends the window lazily. The header and
  bottom row (wide Reply plus chat and `...`
  buttons) stay fixed; `...` toggles an inline row with Pin/Unpin, Read aloud, and
  Open chat. Only the middle scrolls: Skim keeps the compact card height, while
  Full clamps itself to the available footer budget (two Full cards share it),
  so the whole message stays scrollable to its last line without pushing the
  composer away. The reply
  editor opens in the fixed region directly
  above the bottom row, focuses its input, and shrinks the middle so no row is cut
  off.
- **Live reads** go through one shared, ref-counted per-agent timeline store
  with a stable `useSyncExternalStore` handle (covered by a render test that
  forces re-renders and asserts one subscription and no release):
  cards and chips read the same tail refetch and subscription, warm entries seed
  the first paint (an empty cache paints a skeleton immediately), and the first
  read starts without waiting for the subscription to be ready; live events that
  race it are replayed in sequence afterwards. Stable message ids merge streaming
  fragments, and an LRU
  drops idle agents. `subscription_restored` and `replacement` refetch a small
  recent page; `rewind` is applied locally. Subscriptions are released when the
  last subscriber unmounts. The first read is a short projected tail (10
  entries); Full extends it through the same store, and mounting the footer
  prefetches each followed agent once (a no-op when warm). The optional timeline
  debug setting logs per-agent read counts, entry counts, and durations. There is
  no polling and no server hook.
- **Following row style:** Compact (default) is a 52px row of avatar rings with
  initials and status dots, a dashed `+` chip, and an eye/tier pill on the right
  that expands the whole row into the Detailed layout (labelled chips plus the
  Here/Main/Everywhere segmented control); a chevron-up control at the right end
  collapses it again. This expansion is view-only and leaves the saved row-style
  setting untouched. Detailed shows the labelled chips with the segmented tier
  control always visible. The **Open agent chip** setting keeps an open agent's chip
  Hidden (default) or shows it Filled. Here shows followed agents in this
  workspace, Main shows only pinned agents, and Everywhere shows all of them;
  pinned agents are not
  excluded from Here or Everywhere. Agents from another workspace get a dashed
  avatar ring. A chip lights when
  that agent has a reply newer than the stored last-seen marker; tapping the
  chip (or opening the agent) clears it. Tapping opens exactly one card
  (replacing any other); long-pressing a second adds it alongside, up to two,
  and a third long-press is ignored. The `+` chip adds an agent. The status pill
  in each card header closes that card. The tier, the open cards, and the
  last-seen markers are remembered in plugin settings. An open card (including
  one restored from settings) closes itself after the configured inactivity
  (off, 30s, 1m, 2m default, or 5m); any interaction resets the clock, and
  opening that agent's full chat or sending a reply closes it at once.
- **Instant reply:** each card has a Reply affordance that expands to a short
  input, quick chips, and Send. It queues the message to that one agent
  (`activeTurnBehavior: "queue"`, never interrupting), shows sending/sent/failed
  inline, clears on success, collapses after sending, and never appends to the
  main agent's timeline. Empty or over-4000-character replies are refused inline.
- **Bounded cards:** card height is capped, the message tail scrolls inside it,
  long text wraps, and the last known content or a skeleton stays in place while
  a tail loads so the composer is not pushed off screen with two cards open.
- **Add agent** (the `+` chip): a single tap opens one **Send to** sheet after
  the double-tap window; a double tap instead pins/unpins the current agent in
  Main and shows a brief themed confirmation. The sheet has: a search field, live
  **All idle · N** and **Unreachable · N** filters, a Suggested section, and
  collapsible workspace groups. Workspace headers have a select-all checkbox,
  folder icon, name, Here badge, busy count, and chevron; agent rows have a
  checkbox, title, This chat badge for the current agent, and a status dot with
  Busy/Idle/Unreachable text. Unreachable and current-agent rows are disabled.
  A Message field and the primary action sit at the bottom: **Select agents**
  with nothing selected, otherwise **Send to N agents** with a message or
  **Add N agents** without one. Selected agents are added to Main; sends go to
  each selected agent separately through the queued path with per-agent results. The sheet closes from its `×`,
  a tap outside, Escape, or the `+` chip again.
- **Strictly read-only:** the cards never send to or append into any agent's
  timeline. Pin/unpin only changes plugin settings.
- **Read aloud:** a card's speaker control renders its summary with local piper
  through the `to.render-speech` RPC (voices are listed by `to.speech-voices`
  and chosen in the `speechVoice` setting) and plays the WAV through Paseo's
  `client.playAudio`. It shows preparing/speaking states and errors inline;
  there is no fake stop button. Piper is found on `PATH` (or `PIPER_BIN`), and
  voices come from `PIPER_VOICES_DIR`, `~/.piper-voices`, or
  `~/.local/share/piper/voices`; missing directories are skipped.

Out of scope: reply mirroring into native tabs, LLM calls.

## Settings

The plugin settings screen groups real options: Following (default Here/Main/Everywhere
tier, row style Compact or Detailed, include closed agents), Targets (suggested-agent count 1-5, include
background agents), Composer (Full view mode, pre-fill `/to ` on card open, off
by default, card auto-close timeout defaulting to 2 minutes),
Speech (piper voice from the installed list, speech speed), Reply (editable
quick-reply presets), and Data actions with confirmation (clear picker recents,
last-seen markers, pinned agents, or reset everything). Values live in the
host-scoped plugin settings document, validated by zod with defaults for missing
fields. The screen uses Paseo's settings components and the shared
`client/text-styles.ts` tokens; a guard test rejects hardcoded colors and raw
numeric font sizes in client components.

## Layout

```
paseo-plugin.json       plugin manifest (id: to-router)
index.client.tsx        registers /to, the picker pill, receipt renderer, and footer cards
index.server.ts         registers the route RPC handler
shared/parse.ts         pure /to argument parser
shared/resolve.ts       pure alias resolver (exact/prefix/substring, workspaces)
shared/receipt.ts       receipt schema, formatter, deep-link helper
shared/contracts.ts     defineRpc contract shared by client and server
shared/settings.ts      plugin settings schema/helpers (picker recents, pins, open cards, last-seen replies, speech voice)
shared/text.ts          shared markdown, whitespace, and truncation helpers
shared/agent-status.ts  AgentStatus union and the one status-to-label/tone mapping
shared/agent-reference.ts one id/name/workspace shape used across client and server
server/store.ts         JSONL routing log (latest record per id)
server/route.ts         pure routing orchestration (testable with fake deps)
server/entry.ts         wires paseo.agents/workspaces/timeline to server/route
client/command.ts       slash command contribution
client/route-target-pill.tsx  target picker pill and searchable popover
client/picker-model.ts  pure picker filtering, dedup grouping, and row ordering
client/target-selection.ts    per-agent selected target state
client/to-pill-model.ts       pure To pill visibility, suggestions, swap, and prefill decisions
client/following-presence.ts  Following chip count shared with the To pill
client/multi-picker-request.ts opens the full multi-select sheet from the To popover
client/route-receipt.tsx timeline renderer
client/chat-footer-followed.tsx  footer shell, inline follow picker, and settings writes
client/followed-agent-card.tsx  read-only agent card with summary and read-aloud
client/card-timer.ts           pure inactivity/auto-close state machine
client/followed-agent-chip.tsx  compact avatar chip with unread lighting
client/status-avatar.tsx  status dot/avatar shared by card and chip
client/use-timeline-tail.ts  tail refetch plus timeline subscription lifecycle
client/settings-screen.tsx  grouped plugin settings and data actions
client/footer-model.ts  pure followed-set, status, tail, and refetch decisions
client/text-styles.ts   theme-derived typography tokens used by every component
client/reply-summary.ts  pure deterministic reply headline/bullet summarizer
client/read-aloud.ts    pure read-aloud button state machine
shared/speech.ts        pure speech text/voice/piper-argument helpers
server/speech.ts        piper voice discovery and WAV rendering (spawn, no shell)
```

## Development

```bash
npm install
npm run typecheck
npm test
```

Tests use Node's test runner via `tsx`. Alongside the per-module tests, a named
regression suite (`client/regression.test.ts` and
`server/routing-regression.test.ts`) asserts each shipped feature still works:
parsing and limits, alias resolution, receipt wording, pending-before-send,
picker/footer models, Skim annotation, reply/read-aloud states, settings,
prefill default, and To pill sections.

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
