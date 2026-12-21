import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Component, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { cardFallbackState } from "./footer-model";
import { StatusDot } from "./status-avatar";
import { textStyles } from "./text-styles";

interface Props {
  agentId: string;
  agentName: string;
  theme: PluginChatFooterItemProps["theme"];
  onClose(): void;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

export class CardErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("[to-router] card render failed", error);
  }

  componentDidUpdate(previous: Props): void {
    if (previous.agentId !== this.props.agentId && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const fallback = cardFallbackState(this.props.agentName);
    const type = textStyles(this.props.theme);
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          padding: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: this.props.theme.colors.border,
          backgroundColor: this.props.theme.colors.surface1,
        }}
      >
        <Pressable accessibilityLabel="Close card" onPress={this.props.onClose} hitSlop={8}>
          <StatusDot tone="muted" theme={this.props.theme} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={type.bodyStrong} numberOfLines={1}>
            {fallback.agentName}
          </Text>
          <Text style={type.mutedSmall}>{fallback.message}</Text>
        </View>
      </View>
    );
  }
}
