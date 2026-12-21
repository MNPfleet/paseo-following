# Data model

## Settings document

Defined in `shared/settings.ts` with `defineSettings` and validated by `PickerSettingsSchema` (zod).

- Settings id: `to-router-picker` (internal id, intentionally unchanged by the plugin rename)
- Scope: `host`
- Version: `1`
- Storage: Paseo's host-scoped settings document, read on the client with `useSettings` and written through `settingsRpc(...).write`

| Field | Type / values | Default | Purpose |
| --- | --- | --- | --- |
| `lastPickedByWorkspace` | `Record<workspaceId, agentId>` | `{}` | Last target picked in each workspace. |
| `pinnedAgentIds` | `string[]` | `[]` | Agents followed in Main. |
| `lastSeenReplyByAgent` | `Record<agentId, timestamp>` | `{}` | Clears unread chip lighting. |
| `speechVoice` | `string \| null` | `null` | Piper voice; null means the resolver's English default. |
| `footerOpenAgentIdsByWorkspace` | `Record<workspaceId, agentId[]>` | `{}` | Restores open cards. |
| `followingTierByWorkspace` | `Record<workspaceId, "here" \| "main" \| "everywhere">` | `{}` | Per-workspace tier override. |
| `prefillOnCardOpen` | `boolean` | `false` | Pre-fill `/to ` when a card opens and the composer is empty. |
| `fullViewMode` | `"reply-to-last" \| "latest"` | `"reply-to-last"` | What Full shows. |
| `followingRowStyle` | `"compact" \| "detailed" \| "ultra" \| "live"` | `"compact"` | Following row presentation. |
| `openAgentChipStyle` | `"hidden" \| "filled"` | `"hidden"` | Whether an open agent's chip is removed or kept filled. |
| `cardIdleTimeout` | `"off" \| "30s" \| "1m" \| "2m" \| "5m"` | `"2m"` | Card inactivity timeout. |
| `defaultFollowingTier` | `"here" \| "main" \| "everywhere"` | `"here"` | Tier for workspaces without an override. |
| `includeClosedInPickers` | `boolean` | `false` | Shows closed agents in pickers. |
| `suggestedAgentCount` | integer 1-5 | `3` | Suggested agents in the To pill. |
| `includeBackgroundAgents` | `boolean` | `true` | Includes helper/background agents in lists. |
| `timelineDebugMetrics` | `boolean` | `false` | Logs timeline read counters. |
| `speechLengthScale` | number 0.5-2 | `1` | Piper speed (higher is slower). |
| `quickReplyPresets` | `string[]` | `["Continue", "Status?"]` | Chips in the reply editor. |

Missing fields are filled by the schema defaults. The settings screen's data actions can clear recents, last-seen markers, pins, or reset the whole document.

## Routing records

`server/store.ts` writes newline-delimited JSON to:

```text
$PASEO_HOME/plugin-data/paseo-following/routing-records.jsonl
```

(`PASEO_HOME` defaults to `~/.paseo`.)

Each `RoutingRecord` has:

```text
id, createdAt, currentAgentId, workspaceId, hostId, alias,
targetAgentId, targetName, targetWorkspaceId, targetWorkspaceName,
message, messageLength, deliveryState, error
```

`deliveryState` is `pending`, `queued` or `failed`. An attempt is written as `pending` before the send, then its outcome is appended under the same id. `readRoutingRecords` keeps the latest record per id. A corrupt line is skipped rather than losing the rest of the file.

## Annotation cache

`client/annotation-cache.ts` is in memory and LRU-bounded to 200 Skim entries.

- Key: `<messageId>:<contentHash(text)>`
- Hash: 32-bit FNV-1a rendered in base 36
- Value: the whole `SkimMessage` (normalized text, structure spans, attention spans and render segments)
- A cache hit is moved to the end of the LRU; a new entry evicts the oldest when over the bound.

## Pin and last-seen state

- Pins: `pinnedAgentIds` in the settings document. The current agent is still excluded from its own footer row, but a pinned agent appears in Main in other agents' chats.
- Last seen: `lastSeenReplyByAgent[agentId]` stores the timestamp of the latest reply the captain has seen. A chip lights when the newest agent reply is newer.
- Open cards and tier choices are also settings, keyed by workspace.

## Data locations

- Routing log: `$PASEO_HOME/plugin-data/paseo-following/routing-records.jsonl`
- Settings: Paseo host settings document (`to-router-picker`)
- Legacy room data: `rooms.json` in the plugin data directory may remain from the retired room feature; nothing reads it.
- Piper voices: read from `PIPER_VOICES_DIR`, `~/.piper-voices` or `~/.local/share/piper/voices`. Speech audio is rendered in a temporary directory and removed.
