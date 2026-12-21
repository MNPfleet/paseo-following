# Paseo Following

![Paseo Following](assets/banner.svg)

Mobile-first following and routing for Paseo agents. Internal plugin id: `paseo-following`.

## Why

Several ideas can run in parallel. Each agent keeps its own workspace and context, and one footer lets you follow, read, reply to, and route between them without broadcasting a shared transcript.

## Features

| Area | What it does |
| --- | --- |
| Following row | Four styles: Detailed, Compact, Ultra compression, Live activity. |
| Tiers | Here (this workspace), Main (pinned agents), Everywhere (all followed). |
| Cards | Per-agent cards with status, time, title, bounded scrolling middle, and a fixed action row. |
| Skim | Structure-first plain text: headings, bullets, bold, and code stay strong; prose dims; attention overlays mark issues, decisions, and questions. |
| Full | Exactly one complete message: the reply to your last message, or the latest agent reply. |
| Reply | Inline editor that queues a message to that one agent without interrupting it. |
| Read aloud | Local piper speech played through Paseo. |
| `/to` | Alias routing with receipts and a durable routing log. |
| Send to | Multi-select agents, optional message, one queued send per agent, per-agent results. |
| Settings | Following row, targets, composer, speech, quick replies, and data cleanup. |

## Screenshots

![Following row and agent card in Paseo](assets/interface-card.png)

Illustrative preview with invented data:

![Recreated Following row and agent card](assets/ui-preview.png)

Regenerate the preview with the installed Chromium/Chrome binary:

```bash
chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=540,350 \
  --screenshot=assets/ui-preview.png "file://$PWD/assets/ui-preview.html"
```

## Quick start

Requires Paseo 0.21.4 or newer.

```bash
paseo plugin install /absolute/path/to/this/checkout
```

Then route from an agent composer:

```text
/to <alias> <message>
```

Or tap the **To:** pill and pick a target, then:

```text
/to <message>
```

## Gestures

| Gesture | Result |
| --- | --- |
| Tap an agent chip or avatar | Open that agent's card. |
| Double tap an agent chip or avatar | Open that agent's session. |
| Long press a second chip | Add a second open card (maximum two). |
| Double tap the `+` chip | Pin or unpin the current session in Main. |
| Tap the `+` chip | Open Send to after the double-tap window. |

## Settings

<details>
<summary>Configurable options</summary>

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

</details>

## Data and privacy

Everything runs locally in the Paseo client and daemon. The plugin makes no external network calls and collects no telemetry.

It is read-only toward other agents' timelines: it reads timelines through Paseo subscriptions, and only messages you explicitly submit are sent, through Paseo, to the addressed agents.

Routing records live under the Paseo plugin data directory at `$PASEO_HOME/plugin-data/paseo-following` (default `~/.paseo`). Settings live in Paseo's host-scoped settings document. Timeline and annotation caches are in memory and bounded. Read-aloud runs piper locally on the host and plays the WAV through Paseo.

Piper is optional. It is found on `PATH` or `PIPER_BIN`; voices come from `PIPER_VOICES_DIR`, `~/.piper-voices`, or `~/.local/share/piper/voices`.

## Docs

Detailed documentation lives in [docs/](docs/README.md): architecture, features, data model, gestures, development, history, and troubleshooting.

## Development

```bash
npm install
npm run typecheck
npm test
```

CI runs typecheck and the full test suite on GitHub Actions.

<details>
<summary>Layout</summary>

```text
paseo-plugin.json        plugin manifest (id: paseo-following)
index.client.tsx         client contributions
index.server.ts          server contributions
shared/                  contracts, settings, resolution, receipts, text helpers
server/                  routing handler, JSONL log, piper speech
client/                  Following rows, cards, To pill, Send to sheet, settings
assets/                  banner and registry interface image
OVERVIEW.md              registry listing overview
```

</details>

---

[Repository](https://github.com/MNPfleet/paseo-following) · [Registry submission](https://github.com/getpaseo/plugins/issues/6542)
