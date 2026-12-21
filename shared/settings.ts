import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const PICKER_SETTINGS_ID = "to-router-picker";

export const FOLLOWING_TIERS = ["here", "main", "everywhere"] as const;
export type FollowingTier = (typeof FOLLOWING_TIERS)[number];

export const CARD_IDLE_TIMEOUTS = ["off", "30s", "1m", "2m", "5m"] as const;
export type CardIdleTimeout = (typeof CARD_IDLE_TIMEOUTS)[number];
export const CARD_IDLE_TIMEOUT_MS: Record<CardIdleTimeout, number | null> = {
  off: null,
  "30s": 30_000,
  "1m": 60_000,
  "2m": 120_000,
  "5m": 300_000,
};

export const PickerSettingsSchema = z.object({
  /** workspaceId -> the agentId last picked from the target picker there. */
  lastPickedByWorkspace: z.record(z.string(), z.string()).default({}),
  /** Agents the chat footer keeps following regardless of the active chat. */
  pinnedAgentIds: z.array(z.string()).default([]),
  /** agentId -> timestamp of the latest reply the captain has seen. */
  lastSeenReplyByAgent: z.record(z.string(), z.string()).default({}),
  /** Preferred piper voice id; null uses a sensible English default. */
  speechVoice: z.string().nullable().default(null),
  /** workspaceId -> ids of inline footer cards left open. */
  footerOpenAgentIdsByWorkspace: z.record(z.string(), z.array(z.string())).default({}),
  /** workspaceId -> Here (this workspace), Main (pins), or Everywhere (all followed). */
  followingTierByWorkspace: z.record(z.string(), z.enum(FOLLOWING_TIERS)).default({}),
  /** Pre-fill "/to " when a card opens and the composer is empty. */
  prefillOnCardOpen: z.boolean().default(false),
  /** What Full shows: the reply to my last message, or the newest agent reply. */
  fullViewMode: z.enum(["reply-to-last", "latest"]).default("reply-to-last"),
  /** Compact = avatar-only row with a tier menu; Detailed = labelled chips + segmented tiers. */
  followingRowStyle: z.enum(["compact", "detailed", "ultra", "live"]).default("compact"),
  /** Hide an open agent's chip, or keep it shown filled. */
  openAgentChipStyle: z.enum(["hidden", "filled"]).default("hidden"),
  /** Close an open card after this much inactivity. */
  cardIdleTimeout: z.enum(CARD_IDLE_TIMEOUTS).default("2m"),
  /** Tier used for workspaces without their own Here/Everywhere choice. */
  defaultFollowingTier: z.enum(FOLLOWING_TIERS).default("here"),
  /** Show closed agents in the pickers instead of hiding them. */
  includeClosedInPickers: z.boolean().default(false),
  /** Suggested agents in the To pill (1-5). */
  suggestedAgentCount: z.number().int().min(1).max(5).default(3),
  /** Include background/helper agents when listing agents. */
  includeBackgroundAgents: z.boolean().default(true),
  /** Log per-agent timeline read counters to the console. */
  timelineDebugMetrics: z.boolean().default(false),
  /** Piper phoneme length: >1 is slower, <1 is faster. */
  speechLengthScale: z.number().min(0.5).max(2).default(1),
  /** Chips shown above the instant-reply input. */
  quickReplyPresets: z.array(z.string()).default(["Continue", "Status?"]),
});
export type PickerSettingsValues = z.infer<typeof PickerSettingsSchema>;

export const pickerSettings = defineSettings({
  id: PICKER_SETTINGS_ID,
  // Recents live with the daemon that owns the routing log, not on one client device.
  scope: "host",
  version: 1,
  schema: PickerSettingsSchema,
});

export function lastPickedFor(
  values: PickerSettingsValues,
  workspaceId: string,
): string | null {
  return values.lastPickedByWorkspace[workspaceId] ?? null;
}

export function withLastPicked(
  values: PickerSettingsValues,
  workspaceId: string,
  agentId: string,
): PickerSettingsValues {
  return {
    ...values,
    lastPickedByWorkspace: {
      ...values.lastPickedByWorkspace,
      [workspaceId]: agentId,
    },
  };
}

export function isPinned(values: PickerSettingsValues, agentId: string): boolean {
  return values.pinnedAgentIds.includes(agentId);
}

export function withPinned(
  values: PickerSettingsValues,
  agentId: string,
  pinned: boolean,
): PickerSettingsValues {
  const current = new Set(values.pinnedAgentIds);
  if (pinned) current.add(agentId);
  else current.delete(agentId);
  return { ...values, pinnedAgentIds: [...current] };
}

export function lastSeenReplyFor(values: PickerSettingsValues, agentId: string): string | null {
  return values.lastSeenReplyByAgent[agentId] ?? null;
}

export function withLastSeenReply(
  values: PickerSettingsValues,
  agentId: string,
  timestamp: string,
): PickerSettingsValues {
  return {
    ...values,
    lastSeenReplyByAgent: {
      ...values.lastSeenReplyByAgent,
      [agentId]: timestamp,
    },
  };
}

export function openAgentIdsFor(values: PickerSettingsValues, workspaceId: string): string[] {
  return values.footerOpenAgentIdsByWorkspace[workspaceId] ?? [];
}

export function withOpenAgentIds(
  values: PickerSettingsValues,
  workspaceId: string,
  agentIds: readonly string[],
): PickerSettingsValues {
  return {
    ...values,
    footerOpenAgentIdsByWorkspace: {
      ...values.footerOpenAgentIdsByWorkspace,
      [workspaceId]: [...agentIds],
    },
  };
}

export function followingTierFor(values: PickerSettingsValues, workspaceId: string): FollowingTier {
  return values.followingTierByWorkspace[workspaceId] ?? values.defaultFollowingTier;
}

export function withFollowingTier(
  values: PickerSettingsValues,
  workspaceId: string,
  tier: FollowingTier,
): PickerSettingsValues {
  return {
    ...values,
    followingTierByWorkspace: {
      ...values.followingTierByWorkspace,
      [workspaceId]: tier,
    },
  };
}

export function withPinnedIds(
  values: PickerSettingsValues,
  agentIds: readonly string[],
): PickerSettingsValues {
  const current = new Set(values.pinnedAgentIds);
  for (const id of agentIds) current.add(id);
  return { ...values, pinnedAgentIds: [...current] };
}

export function parseQuickReplies(text: string): string[] {
  const seen = new Set<string>();
  const replies: string[] = [];
  for (const part of text.split(/[,\n]/)) {
    const value = part.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    replies.push(value);
    if (replies.length >= 6) break;
  }
  return replies;
}

export function quickRepliesFor(values: PickerSettingsValues): string[] {
  return values.quickReplyPresets;
}

export type SettingsDataAction =
  | "clear-picker-recents"
  | "clear-last-seen"
  | "clear-pins"
  | "reset-all";

export function applySettingsDataAction(
  values: PickerSettingsValues,
  action: SettingsDataAction,
): PickerSettingsValues {
  switch (action) {
    case "clear-picker-recents":
      return { ...values, lastPickedByWorkspace: {} };
    case "clear-last-seen":
      return { ...values, lastSeenReplyByAgent: {} };
    case "clear-pins":
      return { ...values, pinnedAgentIds: [] };
    case "reset-all":
      return PickerSettingsSchema.parse({});
  }
}
