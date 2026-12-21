import type { FollowingTier } from "../shared/settings";

/** The right-side pill expands or collapses the Detailed row for this view. */
export function pressTierPill(expanded: boolean): boolean {
  return !expanded;
}

/** The persisted setting is the default; expansion only overrides it for this view. */
export type FollowingRowStyle = "compact" | "detailed" | "ultra" | "live";

export function followingRowLayout(
  setting: FollowingRowStyle,
  expanded: boolean,
): FollowingRowStyle {
  return expanded ? "detailed" : setting;
}
