import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const PICKER_SETTINGS_ID = "to-router-picker";

export const PickerSettingsSchema = z.object({
  /** workspaceId -> the agentId last picked from the target picker there. */
  lastPickedByWorkspace: z.record(z.string(), z.string()).default({}),
  /** Agents the chat footer keeps following regardless of the active chat. */
  pinnedAgentIds: z.array(z.string()).default([]),
  /** workspaceId -> whether the footer is compact there; missing means compact. */
  footerCompactByWorkspace: z.record(z.string(), z.boolean()).default({}),
  /** agentId -> timestamp of the latest reply the captain has seen. */
  lastSeenReplyByAgent: z.record(z.string(), z.string()).default({}),
  /** Preferred piper voice id; null uses a sensible English default. */
  speechVoice: z.string().nullable().default(null),
  /** workspaceId -> ids of inline footer cards left open. */
  footerOpenAgentIdsByWorkspace: z.record(z.string(), z.array(z.string())).default({}),
  /** workspaceId -> Here (this workspace) or Everywhere (all followed agents). */
  followingTierByWorkspace: z.record(z.string(), z.enum(["here", "everywhere"])).default({}),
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

export function footerCompactFor(values: PickerSettingsValues, workspaceId: string): boolean {
  return values.footerCompactByWorkspace[workspaceId] ?? true;
}

export function withFooterCompact(
  values: PickerSettingsValues,
  workspaceId: string,
  compact: boolean,
): PickerSettingsValues {
  return {
    ...values,
    footerCompactByWorkspace: {
      ...values.footerCompactByWorkspace,
      [workspaceId]: compact,
    },
  };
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

export type FollowingTier = "here" | "everywhere";

export function followingTierFor(values: PickerSettingsValues, workspaceId: string): FollowingTier {
  return values.followingTierByWorkspace[workspaceId] ?? "here";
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
