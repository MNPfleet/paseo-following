import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const PICKER_SETTINGS_ID = "to-router-picker";

export const PickerSettingsSchema = z.object({
  /** workspaceId -> the agentId last picked from the target picker there. */
  lastPickedByWorkspace: z.record(z.string(), z.string()).default({}),
});
export type PickerSettingsValues = z.infer<typeof PickerSettingsSchema>;

export const pickerSettings = defineSettings({
  id: PICKER_SETTINGS_ID,
  scope: "device",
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
