# Architecture

Paseo Following (`paseo-following`, package `paseo-following`) is a Paseo plugin split into a client bundle, a server bundle, and shared modules.

## Entry points

| File | Role |
| --- | --- |
| `paseo-plugin.json` | Manifest: id `paseo-following`, display name, description, Paseo requirement `>=0.21.4`, and media. |
| `index.client.tsx` | Registers the `/to` command, composer To pill, chat footer, settings screen and receipt timeline renderer. It also closes over `client.playAudio` for the footer because footer item props do not carry that method. |
| `index.server.ts` | Calls `contribute(server)` from `server/entry.ts`. |
| `server/entry.ts` | Registers plugin settings and handles the route, reply, speech and voice-list RPCs. |

## Layers

- **Shared** (`shared/`): contracts, settings schema, alias resolution, receipt schema/formatting and plain-text helpers. Shared code is bundled into both client and server, so it must not import Node built-ins.
- **Client** (`client/`): React Native views and pure client models. The footer, cards, chips, To pill, Send to sheet and settings screen live here. Pure modules such as `footer-model.ts`, `picker-model.ts`, `skim-message.ts` and `send-sheet-model.ts` are separated from view code so they can be tested under Node.
- **Server** (`server/`): routing orchestration, JSONL routing log, piper speech rendering and RPC handlers. It runs on the Paseo daemon host.

## Contribution entry points

The client registers:

- `/to` in `client/command.ts`.
- The To pill through `client.addComposerPillItem` (`client/route-target-pill.tsx`).
- The chat footer through `client.addChatFooterItem` (`client/chat-footer-followed.tsx`).
- The settings screen through `client.addSettingsScreen` (`client/settings-screen.tsx`).
- The receipt renderer through `client.addTimelineRenderer` (`client/route-receipt.tsx`).

The server registers the settings document and RPC handlers in `server/entry.ts`.

## Shared timeline store

`client/timeline-store.ts` owns one `TimelineStore` per Paseo API object (a `WeakMap`). Each agent has one ref-counted record:

- One upstream timeline subscription and one in-flight refetch are shared by every card and chip for that agent.
- The first read is a short projected tail (`INITIAL_TAIL_LIMIT`, 10 entries). Opening Full calls `extend` to the larger tail (`FULL_TAIL_LIMIT`, 100) through the same store.
- The subscription starts immediately and the read starts in parallel; events are buffered until `subscription.ready` resolves. Buffered events are replayed in order.
- `replacement` and `subscription_restored` refetch. `rewind` removes retired rows locally. Ordinary timeline events merge into the local entry list.
- Snapshots are immutable objects, so `getSnapshot` returns the same reference until something changes.
- Records are LRU-bounded (`maxAgents`, default 20). The upstream subscription is released when the last subscriber unmounts; warm entries can seed a later first paint.
- `useTimelineStore` memoizes its `subscribe` and `getSnapshot` functions on `[store, agentId]`. This is what prevents the resubscribe/release/refetch render loop described in [Troubleshooting](troubleshooting.md).
- Optional debug metrics count refetches, record the last entry count and read duration, and log them only when the debug setting is enabled.

`client/use-timeline-tail.ts` is the React hook over the store. `client/agent-tap.ts` and `client/double-tap-add.ts` hold gesture timing separate from the store.

## Annotation pipeline

Skim is built by `client/skim-message.ts`:

1. `normalizeWithStructure(raw)` parses the agent's own markdown into displayed plain text and structure spans for headings, bullets, bold, code and prose.
2. `annotatePlainText(text)` (in `client/annotate-message.ts`) scans that plain text for attention triggers, extracts the smallest trigger clause, resolves overlaps by priority, merges adjacent spans and caps at three.
3. `buildSkimMessage` combines structure and attention into render segments. Structure keeps headings, bullets, bold and code full strength. Plain prose is lightly dimmed unless its line contains an attention span.
4. `client/annotation-cache.ts` caches the whole `SkimMessage` by `messageId:contentHash` in an LRU of 200 entries.

No model or network call is involved.

## Settings storage

`shared/settings.ts` defines `pickerSettings` with `defineSettings`:

- Settings id: `to-router-picker` (an internal id that was intentionally kept when the plugin id was renamed).
- Scope: `host`.
- Version: 1.
- Schema: `PickerSettingsSchema`, a zod object whose defaults fill missing values.

The server registers the document in `server/entry.ts`. The client reads it with `useSettings(pickerSettings)` and writes it through `settingsRpc(PICKER_SETTINGS_ID).write` and `useRpc`.

## Data flow: agent timeline to footer card

1. The footer resolves followed agents from pins and child agents, applies the Here/Main/Everywhere tier, and renders chips.
2. A chip press opens a card. The card calls `useTimelineTail(agentId)`, which uses the shared store.
3. The store reads `paseo.agents.ref(agentId).timeline.refetch({ direction: "tail", limit, projection: "projected" })` and subscribes to the same timeline.
4. Entries are reduced to messages by `timelineMessages`, merging streaming fragments by stable message id.
5. Skim normalizes structure, annotates attention, and renders cached segments. Full renders the selected single message unchanged.
6. The card's fixed rows stay in place; only the middle scrolls inside the footer budget.
