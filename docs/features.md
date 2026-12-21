# Features

## Following row

The chat footer's Following row lists agents you follow: agents pinned in settings plus child agents of the current agent (`paseo.parent-agent-id`). The current agent is always excluded from its own row. Up to five are followed; the rest collapse into an overflow line.

Four row styles are selectable in settings:

- **Compact** (default): 44dp initial avatars with status dots and two-line labels, a dashed `+` chip, and an eye/tier pill that expands the row to Detailed.
- **Detailed**: labelled avatar chips plus the tier control and, above them, the Detailed-only needs-attention line.
- **Ultra compression**: a thin segmented bar, one status-colored segment per followed agent plus the add control.
- **Live activity**: overlapping avatars, a `+` chip, and one ellipsized most-recent-activity line that expands to the full chips when tapped.

### Here / Main / Everywhere

- **Here** shows followed agents in the current workspace.
- **Main** shows only pinned agents.
- **Everywhere** shows all followed agents.

Pinned agents remain in Here and Everywhere. Agents in another workspace get a dashed avatar ring. The selected tier is remembered per workspace.

### Chips and gestures

- Tap a chip or avatar: open its card.
- Double tap: open that agent's session.
- Long press a second chip: add a second card (maximum two).
- Double tap the `+` chip: pin or unpin the current session in Main. A single tap opens Send to.

See [Gestures](gestures.md) for timing details.

## Per-agent cards

Each card has a status pill, relative time, title, a bounded scrolling middle, a reply editor, and a fixed action row. The status pill is also the card open/close toggle. Up to two cards can be open.

Cards auto-close after an inactivity timeout (default 2 minutes, configurable). Opening the agent's chat or sending a reply closes the card immediately. Open-card ids are persisted per workspace. A card that throws while rendering is replaced by a named "Could not render card" fallback with a close dot.

## Skim

Skim renders the original message as normalized plain text, not raw markdown.

- Structure comes from markdown: headings, bullet leads, bold and fenced code stay full strength.
- Plain prose is dimmed to 80% opacity. A line containing a highlight stays fully opaque.
- Attention spans are added on top: risk/failure language (red underline), decisions/commitments (accent background), and questions (amber background).
- Spans are clause-level, never cross a line, are capped at 60 characters, merge when adjacent, and stop at three per message.
- Nothing is inferred by a model; the annotator is deterministic and local.

## Full

Full shows exactly one complete message, not the whole tail:

- **Reply to my last message** (default): the last agent reply after the most recent user-role message.
- **Latest message**: the newest agent reply.

The timeline does not distinguish the captain's user messages from user messages sent by other agents, so the boundary is the last user-role message. If there is no user message, the latest agent reply is used. Full is scrollable and has no truncation.

## Inline reply

A card's Reply control opens a short editor with quick-reply chips. Sending queues the text to that card's agent with `activeTurnBehavior: "queue"`, so an active turn is not interrupted. The editor shows sending/sent/failed state, clears on success and collapses. Empty or over-4000-character replies are refused inline. The reply path does not write into the main agent's timeline.

## Read aloud

A card's read-aloud action renders its text with local piper and plays the WAV through Paseo's audio playback. It shows preparing/speaking state and errors inline, and there is no fake stop button. Piper is required on the host; voices come from the configured directories. No microphone permission is involved.

## `/to` router

`/to <alias> <message>` routes to another agent:

- Alias matching is case-insensitive: exact, then unique prefix, then unique substring.
- The current workspace is searched first, then other workspaces on the host.
- The caller is never a target. Ambiguous names list candidates rather than guessing.
- Archived and unreachable agents are reported explicitly.
- Messages over 4000 characters are refused, never truncated.
- A pending routing record is written before the send, then the queued/failed outcome is appended under the same id.
- A receipt is appended to the sender's timeline with target, workspace, state and deep link.

## Send to sheet

The `+` chip opens a sheet with search, live idle/unreachable filters, suggested agents, and collapsible workspace groups. Workspace headers have select-all checkboxes, Here badges and busy counts; agent rows show status and disable unreachable or current-agent rows. Selected agents are pinned/followed. An optional message sends the same text to each selected agent separately through the queued path, with per-agent results.

## Settings

The settings screen exposes Following, Targets, Composer, Speech, Reply and Data options. See [Data model](data-model.md) for the exact schema and defaults.
