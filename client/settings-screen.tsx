import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import {
  ScrollView,
  SettingsAction,
  SettingsInput,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { listSpeechVoicesRpc } from "../shared/contracts";
import {
  applySettingsDataAction,
  parseQuickReplies,
  PICKER_SETTINGS_ID,
  pickerSettings,
  type FollowingTier,
  type PickerSettingsValues,
  type SettingsDataAction,
} from "../shared/settings";
import { textStyles } from "./text-styles";

export function SettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const listVoices = useRpc(listSpeechVoicesRpc);
  const [voices, setVoices] = useState<string[]>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [quickText, setQuickText] = useState("");
  const [pendingAction, setPendingAction] = useState<SettingsDataAction | null>(null);
  const type = textStyles(theme);

  useEffect(() => {
    void listVoices({})
      .then((result) => setVoices(result.voices))
      .catch((error: unknown) =>
        setVoiceError(error instanceof Error ? error.message : "Could not list voices."),
      );
  }, [listVoices]);

  const values: PickerSettingsValues | null =
    settings.status === "ready" ? settings.values : null;

  useEffect(() => {
    if (values) setQuickText(values.quickReplyPresets.join(", "));
  }, [values?.quickReplyPresets.join(",")]);

  const write = (next: PickerSettingsValues) => {
    if (settings.status !== "ready") return;
    void writeSettings({ revision: settings.revision, values: next }).catch(() => {});
  };
  const patch = (part: Partial<PickerSettingsValues>) => {
    if (!values) return;
    write({ ...values, ...part });
  };
  const runDataAction = (action: SettingsDataAction) => {
    if (!values) return;
    if (pendingAction !== action) {
      setPendingAction(action);
      return;
    }
    setPendingAction(null);
    write(applySettingsDataAction(values, action));
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: layout.compact ? 12 : 20, gap: 12, paddingBottom: 40 }}
    >
      <Text style={type.screenTitle}>To Router</Text>
      {!values ? (
        <Text style={type.muted}>Loading settings…</Text>
      ) : (
        <>
          <SettingsSection title="Following">
            <SettingsSelect<FollowingTier>
              label="Default tier"
              hint="Used for workspaces without their own Here/Everywhere choice."
              value={values.defaultFollowingTier}
              options={[
                { value: "here", label: "Here" },
                { value: "main", label: "Main" },
                { value: "everywhere", label: "Everywhere" },
              ]}
              onValueChange={(defaultFollowingTier) => patch({ defaultFollowingTier })}
            />
            <SettingsSelect
              label="Open agent chip"
              hint="Hidden removes the chip while its card is open; Filled keeps it highlighted."
              value={values.openAgentChipStyle}
              options={[
                { value: "hidden", label: "Hidden" },
                { value: "filled", label: "Filled" },
              ]}
              onValueChange={(openAgentChipStyle) => patch({ openAgentChipStyle })}
            />
            <SettingsSelect
              label="Following row style"
              hint="Compact shows avatar rings and a tier menu; Detailed shows labels and segmented tiers."
              value={values.followingRowStyle}
              options={[
                { value: "compact", label: "Compact" },
                { value: "detailed", label: "Detailed" },
                { value: "ultra", label: "Ultra compression" },
                { value: "live", label: "Live activity" },
              ]}
              onValueChange={(followingRowStyle) => patch({ followingRowStyle })}
            />
            <SettingsSwitch
              label="Include closed agents in pickers"
              hint="Closed agents otherwise stay out of every picker."
              value={values.includeClosedInPickers}
              onValueChange={(includeClosedInPickers) => patch({ includeClosedInPickers })}
            />
          </SettingsSection>

          <SettingsSection title="Targets">
            <SettingsSelect
              label="Suggested agents"
              hint="How many quick suggestions the To pill shows."
              value={String(values.suggestedAgentCount)}
              options={["1", "2", "3", "4", "5"].map((count) => ({
                value: count,
                label: count,
              }))}
              onValueChange={(count) => patch({ suggestedAgentCount: Number(count) })}
            />
            <SettingsSwitch
              label="Include background agents"
              hint="Helper and background agents appear in lists and routing."
              value={values.includeBackgroundAgents}
              onValueChange={(includeBackgroundAgents) => patch({ includeBackgroundAgents })}
            />
          </SettingsSection>

          <SettingsSection title="Composer">
            <SettingsSelect
              label="Full view"
              hint="One message: the reply to your last message, or the latest agent reply."
              value={values.fullViewMode}
              options={[
                { value: "reply-to-last", label: "Reply to my last message" },
                { value: "latest", label: "Latest message" },
              ]}
              onValueChange={(fullViewMode) => patch({ fullViewMode })}
            />
            <SettingsSwitch
              label="Pre-fill /to when a card opens"
              hint="Only when the composer is empty."
              value={values.prefillOnCardOpen}
              onValueChange={(prefillOnCardOpen) => patch({ prefillOnCardOpen })}
            />
            <SettingsSelect
              label="Card auto-close"
              hint="Closes an open card after this much inactivity; any tap resets it."
              value={values.cardIdleTimeout}
              options={[
                { value: "off", label: "Off" },
                { value: "30s", label: "30 seconds" },
                { value: "1m", label: "1 minute" },
                { value: "2m", label: "2 minutes" },
                { value: "5m", label: "5 minutes" },
              ]}
              onValueChange={(cardIdleTimeout) =>
                patch({ cardIdleTimeout: cardIdleTimeout as PickerSettingsValues["cardIdleTimeout"] })
              }
            />
          </SettingsSection>

          <SettingsSection title="Speech">
            <SettingsSelect
              label="Speed"
              value={String(values.speechLengthScale)}
              options={[
                { value: "0.8", label: "Fast" },
                { value: "1", label: "Normal" },
                { value: "1.2", label: "Slow" },
                { value: "1.5", label: "Slower" },
              ]}
              onValueChange={(scale) => patch({ speechLengthScale: Number(scale) })}
            />
            {voiceError ? (
              <Text style={type.danger}>{voiceError}</Text>
            ) : (
              <SettingsSelect
                label="Piper voice"
                value={values.speechVoice ?? "default"}
                options={[
                  { value: "default", label: "Default voice" },
                  ...voices.map((voice) => ({ value: voice, label: voice })),
                ]}
                onValueChange={(voice) =>
                  patch({ speechVoice: voice === "default" ? null : voice })
                }
              />
            )}
          </SettingsSection>

          <SettingsSection title="Reply">
            <SettingsInput
              key={values.quickReplyPresets.join("|")}
              label="Quick-reply chips"
              hint="Separate with commas or new lines."
              initialValue={values.quickReplyPresets.join(", ")}
              placeholder="Continue, Status?"
              onChangeText={setQuickText}
            />
            <SettingsAction
              label="Save quick replies"
              actionLabel="Save"
              onPress={() => patch({ quickReplyPresets: parseQuickReplies(quickText) })}
            />
            <Text style={type.mutedSmall}>
              Preview: {parseQuickReplies(quickText).join(" · ") || "none"}
            </Text>
          </SettingsSection>

          <SettingsSection title="Data">
            {(
              [
                ["Clear picker recents", "clear-picker-recents"],
                ["Clear last-seen reply markers", "clear-last-seen"],
                ["Clear pinned agents", "clear-pins"],
                ["Reset all settings", "reset-all"],
              ] as Array<[string, SettingsDataAction]>
            ).map(([label, action]) => (
              <SettingsAction
                key={action}
                label={label}
                hint={pendingAction === action ? "Tap confirm to apply." : undefined}
                actionLabel={pendingAction === action ? "Confirm" : "Clear"}
                onPress={() => runDataAction(action)}
              />
            ))}
          </SettingsSection>
          <View style={{ height: 12 }} />
        </>
      )}
    </ScrollView>
  );
}
