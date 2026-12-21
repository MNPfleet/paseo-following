# Troubleshooting

## Every tap in Paseo is blocked

**Cause:** the shared timeline store hook passed new inline `subscribe` and `getSnapshot` functions to `useSyncExternalStore` on every render. React resubscribed, the old unsubscribe released the upstream subscription, the new subscribe recreated and refetched it, and the resulting event re-rendered the hook again.

**Fix:** `client/timeline-store.ts` memoizes both functions on `[store, agentId]`. The store's `getSnapshot` returns a stable reference until a record changes. A `react-test-renderer` test (`client/timeline-store-hook.test.ts`) forces re-renders and asserts one subscription and no release while mounted.

If a build still blocks taps, disable the plugin first, then update and re-enable it.

## The footer sheet captures touches while closed

**Cause:** a Modal layer mounted even when the sheet was closed could intercept touches on a host that did not fully unmount it.

**Fix:** the sheet is mounted only when `shouldMountSheet(open)` is true (`client/sheet-state.ts`). A static guard test (`client/modal-guard.test.ts`) checks that the footer has exactly one Modal and that it is behind the open condition. The sheet model test also asserts a closed sheet renders nothing.

## The card message cannot be scrolled

**Cause:** the inner timeline list competed with the chat's outer scroll, and body taps toggled the mode while the captain was trying to scroll.

**Fix:** the card's middle is a nested vertical ScrollView (`nestedScrollEnabled` on Android) with a visible indicator, while the header, action row and reply editor stay fixed. The first body tap opens Full; later body taps do nothing so scrolling wins. Skim and Full use the same cached tail, so switching does not refetch.

## The plugin fails to load with “Device settings belong to the client”

**Cause:** plugin settings were registered on the server with `scope: "device"`.

**Fix:** the settings document is host-scoped (`scope: "host"` in `shared/settings.ts`). The daemon owns it, and clients read/write it through the settings RPC.

## Reinstall says the plugin id is already configured

**Cause:** an old plugin configuration still exists, especially after the id rename from `to-router` to `paseo-following`.

**Fix:** remove or migrate the old configuration before installing again. Do not install a second copy under a different id unless you intend to run both.

## Read-aloud does nothing or fails

Check:

- piper is on `PATH`, or `PIPER_BIN` points at it.
- At least one `.onnx` voice exists in `PIPER_VOICES_DIR`, `~/.piper-voices`, or `~/.local/share/piper/voices`.
- The client can play audio in the current context. Playback happens on the device running the plugin client, and browsers may require a user gesture.
- The selected voice in settings is installed. Choosing “Default voice” lets the resolver pick an English voice.

The plugin does not request microphone access. Errors from rendering or playback appear inline on the card.

## The To pill is missing

By design, it hides when there is no target and the Following row already shows other agent chips. Pick a target from those chips, or clear the Following agents. With a target selected, the pill is shown again.

## A card shows “Could not render card”

The card's render threw. The footer catches it with `CardErrorBoundary` and shows the agent name plus the fallback instead of relying on the host error boundary. The dot closes the card. Check the client console for the underlying error; the plugin API has no logger, so the boundary uses `console.error` with a `[paseo-following]` prefix.
