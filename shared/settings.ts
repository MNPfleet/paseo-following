import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const PICKER_SETTINGS_ID = "to-router-picker";

export const PickerSettingsSchema = z.object({
  /** workspaceId -> the agentId last picked from the target picker there. */
  lastPickedByWorkspace: z.record(z.string(), z.string()).default({}),
  /** Agents the chat footer keeps following regardless of the selected room. */
  pinnedAgentIds: z.array(z.string()).default([]),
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
