import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { listSpeechVoicesRpc } from "../shared/contracts";
import {
  applySettingsDataAction,
  parseQuickReplies,
  PICKER_SETTINGS_ID,
  pickerSettings,
  PickerSettingsSchema,
  type FollowingTier,
  type PickerSettingsValues,
  type SettingsDataAction,
} from "../shared/settings";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ fontWeight: "700" }}>{title}</Text>
      <View style={{ gap: 5 }}>{children}</View>
    </View>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onChange,
  theme,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange(next: boolean): void;
  theme: PluginSurfaceProps["theme"];
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ color: theme.colors.foreground }}>{label}</Text>
        {description ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{description}</Text>
        ) : null}
      </View>
      <View
        style={{
          width: 36,
          height: 20,
          borderRadius: 10,
          padding: 2,
          justifyContent: "center",
          alignItems: value ? "flex-end" : "flex-start",
          backgroundColor: value ? theme.colors.accent : theme.colors.surface2,
          borderWidth: 1,
          borderColor: value ? theme.colors.accent : theme.colors.border,
        }}
      >
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: value ? theme.colors.accentForeground : theme.colors.foregroundMuted,
          }}
        />
      </View>
    </Pressable>
  );
}

function SegmentedRow<Value extends string>({
  label,
  value,
  options,
  onChange,
  theme,
}: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange(next: Value): void;
  theme: PluginSurfaceProps["theme"];
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Text style={{ color: theme.colors.foreground, flex: 1 }}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 2 }}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              style={{
                paddingVertical: 3,
                paddingHorizontal: 8,
                borderRadius: 999,
                backgroundColor: active ? theme.colors.foreground : theme.colors.surface2,
              }}
            >
              <Text
                style={{
                  color: active ? theme.colors.surface0 : theme.colors.foregroundMuted,
                  fontSize: 11,
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DataActionRow({
  label,
  action,
  onRun,
  theme,
}: {
  label: string;
  action: SettingsDataAction;
  onRun(action: SettingsDataAction): void;
  theme: PluginSurfaceProps["theme"];
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: confirming ? theme.colors.statusDanger : theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Text style={{ color: theme.colors.foreground, flex: 1 }}>{label}</Text>
      {confirming ? (
        <>
          <Pressable onPress={() => setConfirming(false)}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setConfirming(false);
              onRun(action);
            }}
          >
            <Text style={{ color: theme.colors.statusDanger, fontSize: 11, fontWeight: "600" }}>
              Confirm
            </Text>
          </Pressable>
        </>
      ) : (
        <Pressable onPress={() => setConfirming(true)}>
          <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>Clear</Text>
        </Pressable>
      )}
    </View>
  );
}

export function SettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const listVoices = useRpc(listSpeechVoicesRpc);
  const [voices, setVoices] = useState<string[]>([]);
  const [quickText, setQuickText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);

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

  const muteds = { color: theme.colors.foregroundMuted };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: layout.compact ? 12 : 20, gap: 14, paddingBottom: 40 }}
    >
      <Text style={{ fontWeight: "700", fontSize: 18 }}>To Router settings</Text>
      {!values ? (
        <Text style={muteds}>Loading settings…</Text>
      ) : (
        <>
          <Section title="Following">
            <SegmentedRow<FollowingTier>
              label="Default tier"
              value={values.defaultFollowingTier}
              options={[
                { value: "here", label: "Here" },
                { value: "everywhere", label: "Everywhere" },
              ]}
              onChange={(defaultFollowingTier) => patch({ defaultFollowingTier })}
              theme={theme}
            />
            <ToggleRow
              label="Include closed agents in pickers"
              description="Closed agents otherwise stay out of every picker."
              value={values.includeClosedInPickers}
              onChange={(includeClosedInPickers) => patch({ includeClosedInPickers })}
              theme={theme}
            />
          </Section>

          <Section title="Targets">
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface1,
              }}
            >
              <Text style={{ color: theme.colors.foreground, flex: 1 }}>
                Suggested agents ({values.suggestedAgentCount})
              </Text>
              {(["-", "+"] as const).map((sign) => (
                <Pressable
                  key={sign}
                  onPress={() =>
                    patch({
                      suggestedAgentCount: Math.min(
                        5,
                        Math.max(1, values.suggestedAgentCount + (sign === "+" ? 1 : -1)),
                      ),
                    })
                  }
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: theme.colors.foreground }}>{sign}</Text>
                </Pressable>
              ))}
            </View>
            <ToggleRow
              label="Include background agents"
              description="Helper and background agents appear in lists and routing."
              value={values.includeBackgroundAgents}
              onChange={(includeBackgroundAgents) => patch({ includeBackgroundAgents })}
              theme={theme}
            />
          </Section>

          <Section title="Composer">
            <ToggleRow
              label="Pre-fill /to when a card opens"
              description="Only when the composer is empty."
              value={values.prefillOnCardOpen}
              onChange={(prefillOnCardOpen) => patch({ prefillOnCardOpen })}
              theme={theme}
            />
          </Section>

          <Section title="Speech">
            <SegmentedRow<string>
              label="Speed"
              value={String(values.speechLengthScale)}
              options={[
                { value: "0.8", label: "Fast" },
                { value: "1", label: "Normal" },
                { value: "1.2", label: "Slow" },
                { value: "1.5", label: "Slower" },
              ]}
              onChange={(speechLengthScale) => patch({ speechLengthScale: Number(speechLengthScale) })}
              theme={theme}
            />
            {voiceError ? (
              <Text style={{ color: theme.colors.statusDanger }}>{voiceError}</Text>
            ) : null}
            {[{ id: null, label: "Default voice" }, ...voices.map((voice) => ({ id: voice, label: voice }))].map(
              (option) => {
                const active = values.speechVoice === option.id;
                return (
                  <Pressable
                    key={option.id ?? "default"}
                    onPress={() => patch({ speechVoice: option.id })}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingVertical: 7,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: active ? theme.colors.accent : theme.colors.border,
                      backgroundColor: theme.colors.surface1,
                    }}
                  >
                    <Text style={{ color: theme.colors.foreground, flex: 1 }}>{option.label}</Text>
                    {active ? <Icon name="Check" size={12} color={theme.colors.accent} /> : null}
                  </Pressable>
                );
              },
            )}
          </Section>

          <Section title="Reply">
            <Text style={muteds}>Quick-reply chips, separated by commas or new lines.</Text>
            <TextInput
              value={quickText}
              onChangeText={setQuickText}
              onBlur={() => patch({ quickReplyPresets: parseQuickReplies(quickText) })}
              onSubmitEditing={() => patch({ quickReplyPresets: parseQuickReplies(quickText) })}
              placeholder="Continue, Status?"
              placeholderTextColor={theme.colors.foregroundMuted}
              style={{
                color: theme.colors.foreground,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 7,
              }}
            />
            <Text style={muteds}>Preview: {parseQuickReplies(quickText).join(" · ") || "none"}</Text>
          </Section>

          <Section title="Data">
            <DataActionRow label="Clear picker recents" action="clear-picker-recents" onRun={(action) => write(applySettingsDataAction(values, action))} theme={theme} />
            <DataActionRow label="Clear last-seen reply markers" action="clear-last-seen" onRun={(action) => write(applySettingsDataAction(values, action))} theme={theme} />
            <DataActionRow label="Clear pinned agents" action="clear-pins" onRun={(action) => write(applySettingsDataAction(values, action))} theme={theme} />
            <DataActionRow label="Reset all settings" action="reset-all" onRun={(action) => write(applySettingsDataAction(values, action))} theme={theme} />
            <Text style={muteds}>
              Defaults: {JSON.stringify(PickerSettingsSchema.parse({}))}
            </Text>
          </Section>
        </>
      )}
    </ScrollView>
  );
}
