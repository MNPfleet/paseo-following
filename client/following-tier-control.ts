export type FollowingRowStyle = "compact" | "detailed" | "ultra" | "live";

/** The persisted setting is the default; expansion only overrides it for this view. */
export function followingRowLayout(
  setting: FollowingRowStyle,
  expanded: boolean,
): FollowingRowStyle {
  return expanded ? "detailed" : setting;
}
