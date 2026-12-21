# Gestures

## Agent chip or avatar

| Gesture | Result |
| --- | --- |
| Single tap | Opens that agent's card immediately. The card is never toggled closed by a chip tap. |
| Double tap (within 280ms) | Opens that agent's session. The card opened by the first tap stays open. |
| Long press | Adds a second open card for that agent, up to the two-card maximum. A third is ignored. |

The timing state machine is `client/agent-tap.ts`. `DOUBLE_TAP_WINDOW_MS` is 280ms and is defined in `client/double-tap-add.ts`. After a long press, taps on that same target are suppressed for 250ms (`LONG_PRESS_SUPPRESSION_MS`) so the release cannot be mistaken for a new tap. Suppression is per target, not global.

Open-card state is idempotent: opening the same agent twice leaves one card open.

## `+` chip

| Gesture | Result |
| --- | --- |
| Single tap | Opens the Send to sheet after the 280ms double-tap window. |
| Double tap | Cancels the pending sheet and pins/unpins the current agent in Main. A brief themed confirmation appears. |

The state machine is `client/double-tap-add.ts`.

## Card controls

- **Status pill**: toggles that card open/closed. In the inline footer card it closes the card; its appearance does not change with state.
- **Middle body tap**: the first tap opens Full and reveals the Skim/Full control. Later body taps do nothing so the inner list can be scrolled; use the control to return to Skim.
- **Reply**: opens the inline reply editor and focuses its input. The editor sits in the fixed region above the bottom row.
- **`...`**: toggles the inline action row (Pin/Unpin, Read aloud, Open chat).
- **Long press on the needs-attention line** (Detailed style): opens the most recently active agent that needs attention. A single tap does nothing.

## To pill

- Tapping the pill opens the searchable target list.
- Choosing a row sets the single target used by `/to`.
- With a target selected, `/to <message>` routes to it without an alias.

## Timing summary

| Constant | Value | File |
| --- | --- | --- |
| Double-tap window | 280ms | `client/double-tap-add.ts` |
| Long-press suppression | 250ms | `client/agent-tap.ts` |
| Chip long-press delay | 450ms | `client/followed-agent-chip.tsx` |
