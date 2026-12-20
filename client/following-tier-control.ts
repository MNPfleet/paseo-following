import type { FollowingTier } from "../shared/settings";

export interface CompactTierState {
  open: boolean;
  tier: FollowingTier;
}

/** The eye/tier pill toggles the inline segmented control. */
export function pressTierPill(state: CompactTierState): CompactTierState {
  return { ...state, open: !state.open };
}

/** Choosing a tier applies it and collapses the control. */
export function selectTier(state: CompactTierState, tier: FollowingTier): CompactTierState {
  return { open: false, tier };
}
