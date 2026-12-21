# Paseo Following

Mobile-first following and routing for Paseo agents.

The internal plugin id is `to-router`.

![Following row](assets/interface-following.png)

## What it does

Paseo Following gives an agent chat one compact footer for working across several agents at once:

- **Following row** with four styles: **Detailed**, **Compact**, **Ultra compression**, and **Live activity**. The **Here / Main / Everywhere** tiers switch between this workspace, pinned agents only, or every followed agent.
- **Per-agent cards** with **Skim** and **Full**. Skim keeps the message's markdown structure, lightly dims plain prose, and overlays clause-level attention highlights for risks, decisions, and questions. Full shows exactly one complete message, either the reply to your last message or the newest agent reply.
- **Inline reply** to the card's agent through Paseo's queued send path.
- **Local read-aloud** using piper on the host and Paseo's audio playback.
- **`/to <alias> <message>`** routing with a durable routing log and a receipt in the sender's timeline.
- **Send to sheet** for selecting several agents, with an optional message sent separately to each selected agent.
- **Settings** for the Following row, targets, composer, speech, quick replies, and data cleanup.

## Gestures

- Tap an agent chip or avatar: open that agent's card.
- Double tap an agent chip or avatar: open that agent's session.
- Long press a second chip: add a second open card (at most two).
- Double tap the `+` chip: pin or unpin the current session in Main. A single tap opens Send to.

## Requirements

- Paseo 0.21.4 or newer.
- Mobile-first, for the Paseo app on phones. It also runs on Paseo desktop and web where the same plugin API exists.
- Optional: piper on the host plus at least one installed voice, for read-aloud. Piper is found on `PATH` or `PIPER_BIN`; voices come from `PIPER_VOICES_DIR`, `~/.piper-voices`, or `~/.local/share/piper/voices`.

## Install

From a checkout:

```bash
paseo plugin install /absolute/path/to/this/checkout
```

The registry submission is tracked at https://github.com/getpaseo/plugins/issues/6542.

## Usage

Route explicitly with an alias:

```text
/to <alias> <message>
```

The alias matches another agent's title or its `alias` / `name` label, case-insensitively: exact first, then a unique prefix, then a unique substring. The current workspace is searched first, then other workspaces on the same host. The caller is never a target. Ambiguous names list candidates instead of guessing.

The **To:** pill is the quick target entry. It appears when there is no target and the Following row has no other agent chips; once a target is selected it shows `To: <name>` or `To: N agents`. Selecting a target makes `/to <message>` route to it without an alias.

Messages are limited to 4000 characters. Longer messages are refused, never truncated.

## Settings

| Setting | Options |
| --- | --- |
| Following row style | Detailed, Compact, Ultra compression, Live activity |
| Open agent chip | Hidden, Filled |
| Default tier | Here, Main, Everywhere |
| Include closed agents in pickers | On / off |
| Suggested agents | 1–5 |
| Include background agents | On / off |
| Pre-fill `/to ` on card open | On / off, default off |
| Full view | Reply to my last message, Latest message |
| Card idle timeout | Off, 30s, 1m, 2m, 5m; default 2m |
| Piper voice | Default or an installed voice |
| Speech speed | Fast, Normal, Slow, Slower |
| Quick-reply presets | Editable comma/newline list |
| Timeline debug metrics | On / off; logs read counts, sizes, durations |
| Data | Clear picker recents, last-seen markers, pinned agents, or reset all |

## Data and privacy

Everything runs locally in the Paseo client and daemon. The plugin makes no external network calls and collects no telemetry. It is read-only toward other agents' timelines: it reads timelines through Paseo subscriptions, and only the messages you explicitly submit are sent, through Paseo, to the addressed agents.

Routing records are stored under the Paseo plugin data directory at `$PASEO_HOME/plugin-data/to-router` (default `~/.paseo`). Plugin settings live in Paseo's host-scoped settings document. Timeline and annotation caches are in memory and bounded. Read-aloud runs piper locally on the host and plays the resulting WAV through Paseo.

## Development

```bash
npm install
npm run typecheck
npm test
```

Tests use Node's test runner through `tsx`. CI runs typecheck and the full suite on GitHub Actions.

### Layout

```text
paseo-plugin.json        plugin manifest (id: to-router)
index.client.tsx         client contributions
index.server.ts          server contributions
shared/                  contracts, settings, resolution, receipts, text helpers
server/                  routing handler, room-free JSONL log, piper speech
client/                  Following rows, cards, To pill, Send to sheet, settings
assets/                  registry interface image
OVERVIEW.md              registry listing overview
```
