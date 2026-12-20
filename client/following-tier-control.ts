import type { FollowingTier } from "../shared/settings";

export interface CompactTierState {
  /** View-only expansion into the Detailed row; it never changes the setting. */
  expanded: boolean;
  tier: FollowingTier;
}

/** The right-side pill expands or collapses the Detailed row for this view. */
export function pressTierPill(state: CompactTierState): CompactTierState {
  return { ...state, expanded: !state.expanded };
}

/** Choosing a tier applies it and leaves the row expanded. */
export function selectTier(state: CompactTierState, tier: FollowingTier): CompactTierState {
  return { ...state, tier };
}

/** The persisted setting is the default; expansion only overrides it for this view. */
export function followingRowLayout(
  setting: "compact" | "detailed",
  expanded: boolean,
): "compact" | "detailed" {
  return expanded ? "detailed" : setting;
}
