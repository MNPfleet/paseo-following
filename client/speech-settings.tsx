import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { listSpeechVoicesRpc } from "../shared/contracts";
import { PICKER_SETTINGS_ID, pickerSettings } from "../shared/settings";

export function SpeechSettings({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const listVoices = useRpc(listSpeechVoicesRpc);
  const [voices, setVoices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listVoices({})
      .then((result) => setVoices(result.voices))
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : "Could not list voices."),
      );
  }, [listVoices]);

  const current = settings.status === "ready" ? settings.values.speechVoice : null;
  const choose = (voice: string | null) => {
    if (settings.status !== "ready") return;
    void writeSettings({
      revision: settings.revision,
      values: { ...settings.values, speechVoice: voice },
    }).catch(() => {});
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding: layout.compact ? 12 : 20, gap: 6 }}
    >
      <Text style={{ color: theme.colors.foreground, fontWeight: "700", marginBottom: 4 }}>
        Read-aloud voice
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, marginBottom: 6 }}>
        Used by the footer card speaker. The default picks a sensible English voice.
      </Text>
      {error ? <Text style={{ color: theme.colors.statusDanger }}>{error}</Text> : null}
      {[{ id: null, label: "Default voice" }, ...voices.map((voice) => ({ id: voice, label: voice }))].map(
        (option) => {
          const active = (option.id ?? null) === current;
          return (
            <Pressable
              key={option.id ?? "default"}
              onPress={() => choose(option.id)}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: active ? theme.colors.accent : theme.colors.border,
                backgroundColor: active ? theme.colors.surface2 : theme.colors.surface1,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Text style={{ color: theme.colors.foreground, flex: 1 }}>{option.label}</Text>
              {active ? <Text style={{ color: theme.colors.accent }}>✓</Text> : null}
            </Pressable>
          );
        },
      )}
      <View style={{ height: 8 }} />
    </ScrollView>
  );
}
