# Paseo Following

Paseo Following helps you pursue several ideas in parallel. Each agent keeps its own workspace and context, while one footer in an agent chat lets you follow, read, reply and route between them. It is mobile-first: designed for the Paseo app on phones with a compact chat-footer UI and touch-first chips, cards and pickers, while still running on desktop and web where the same plugin API exists.

## What it does

- The Following row lists agents you follow. It has Here, Main and Everywhere tiers, compact and detailed row styles, and a configurable way to keep or hide a chip for an agent whose card is open.
- Per-agent cards show a status pill, a relative time, and a Skim view of the latest reply with local semantic highlights. Full shows one complete message: either the reply to your last message or the newest agent reply, depending on the setting.
- A card can be opened from its chip, with up to two cards open at once. A normal tap opens one card; a long-press adds a second.
- Each card has an inline reply editor. Replies go only to that agent through Paseo's queued send path.
- The To pill and `/to` command route a message to a chosen agent. The plugin records the attempt in a durable routing log and appends a receipt to the sender's timeline.
- A card's read-aloud control renders speech locally with piper and plays it through Paseo's audio playback.

## How it works

This is a client-side Paseo plugin. It reads agent timelines through Paseo timeline subscriptions and merges streaming fragments by message id. It never writes into another agent's timeline: the only agent-facing writes are the messages you explicitly submit and the receipts the routing path appends to the sender's own timeline.

Each agent receives only what is addressed to it. Following an agent is read-only and does not send it a shared transcript.

## Setup

Requires Paseo 0.21.4 or newer. It is designed for the Paseo app on phones and also runs in Paseo's desktop and web clients where the same plugin API exists.

No account or token is needed. Read-aloud is optional and needs piper on the host, plus at least one installed piper voice. The plugin looks for piper on `PATH` or `PIPER_BIN`, and for voices in `PIPER_VOICES_DIR`, `~/.piper-voices`, or `~/.local/share/piper/voices`.

Settings cover:

- Following: default tier, row style, open-agent chip behaviour, and whether to include closed agents.
- Targets: suggested-agent count and whether background agents are included.
- Composer: pre-fill behaviour when a card opens.
- Full view: reply-to-my-last-message or latest-message content.
- Speech: piper voice and speed.
- Reply: quick-reply presets.
- Data: clearing picker recents, last-seen markers, pinned agents, or resetting settings.

## Capabilities, settings, data access and limitations

The plugin makes no external network calls and collects no telemetry. It reads agent and workspace state from Paseo, reads timeline entries for followed agents, and stores settings through Paseo's host-scoped plugin settings. Routing records live under the Paseo plugin data directory (`$PASEO_HOME/plugin-data/paseo-following`).

When you submit a message, Paseo delivers it to the addressed agent; that agent's provider may then handle the prompt according to your Paseo provider configuration. Nothing is broadcast, and no shared transcript is sent to agents.

Read-aloud runs locally: the plugin starts piper with an argument array, feeds the prepared text on standard input, and plays the resulting WAV through Paseo. It does not request microphone access.

Limitations: it does not call an LLM to annotate or summarise messages, does not mirror replies into native tabs, and does not support cross-host rooms. Read-aloud requires piper and a voice on the host. The footer cards stay read-only toward agents except for explicit replies.
