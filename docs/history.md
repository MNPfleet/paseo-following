# Release history

Tags in this repository: `v0.1.0`, `v0.2.0`, `v0.3.0`, `v0.3.1`, `v0.3.2`.

## v0.1.0

The first tagged baseline. It already included the `/to` router with receipts and the routing log, the Following footer, per-agent cards, inline reply, local read-aloud and the multi-select agent picker work. The Rooms surface had been built and retired before this baseline (see below).

## v0.2.0

36 commits after v0.1.0. This release grew the Following row and footer:

- Compact Following row style and an expandable tier pill.
- Configurable open-agent chip behaviour.
- A shared broadcast helper between the two agent pickers.
- A fix that prevented duplicate replies when the routing record failed.
- Card auto-close on inactivity.
- Several rounds of card layout, reply editor and footer action restructuring.

## v0.3.0

15 commits after v0.2.0:

- The quick picker and full list were unified into the Send to sheet.
- Ultra compression and Live activity Following row styles.
- A needs-attention line for the Detailed row.
- Timeline read metrics, shorter first reads, and footer prefetch.
- A double-tap pin gesture on the `+` chip.
- A cleanup round for dead helpers and release bookkeeping.

The render-loop incident was fixed in this period: the shared timeline store's inline `subscribe`/`getSnapshot` identities caused release/re-subscribe/refetch loops. See [Troubleshooting](troubleshooting.md).

## v0.3.1

6 commits after v0.3.0:

- Skim rebuilt as clause-level highlights over plain text, then made structure-first with attention overlays.
- Double-tap session gesture on Following avatars.
- Optimistic agent taps and a card render fallback.
- Deduplicated text-range helpers, fixed “Should I…?” being treated as a decision, and removed an unused layout helper.

## v0.3.2

7 commits after v0.3.1:

- README rewritten as a landing page and then given a hero banner.
- Plugin id renamed from `to-router` to `paseo-following`.
- Screenshot handling changed several times: the real screenshot was removed, replaced by an invented HTML preview, and then restored beside the preview.

The rename commit `0c4cd61` originally bumped the package to 0.4.0. The captain did not want a minor version spent on the rename, so `02a97f4` reset the release to 0.3.2.

## The room that came and went

Rooms were built on top of the router: a room model and store, room RPCs, a room panel, a standalone Rooms screen with a sidebar entry, and a `/room` command. The surface was later retired because the captain did not want a standard session chat around the room. Retirement removed the room UI, RPCs, settings and tests and made the footer cards independent. A legacy `rooms.json` may remain on disk, but nothing reads it.

Key commits: `780872b` (model/store), `abe2d4e` (RPCs), `b02827b` (panel), `c5c78a8` (standalone screen), `eee4bdc` (retired).

## The render-loop incident

After the shared timeline store landed, the plugin could block every tap in the Paseo UI. The hook passed new inline `subscribe` and `getSnapshot` functions to `useSyncExternalStore` on every render. React resubscribed; the old unsubscribe released the last upstream subscription; the new subscribe recreated and refetched it; the resulting event re-rendered the hook. The fix (`3837e72`) memoized both functions on `[store, agentId]`. The Modal gate in `180155d` was a separate hardening change, not the cause.
