import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useAgent, useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useReducer, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { AgentPillTone } from "../shared/agent-status";
import { agentReplyRpc, renderSpeechRpc } from "../shared/contracts";
import { receiptDeepLink } from "../shared/receipt";
import type { AliasAgent } from "../shared/resolve";
import { middleMaxHeight, tailRowLimit } from "./card-layout";
import {
  pressReply,
  QUICK_REPLIES,
  replyButtonLabel,
  replyFailed,
  replyRowVisible,
  replySucceeded,
  submitReply,
  validateReplyText,
  type CardReplyState,
} from "./card-reply";
import {
  cardMenuItems,
  cardViewReducer,
  INITIAL_CARD_VIEW,
  type CardMenuActionId,
} from "./card-view";
import { mapAgentStatusPill, timelineMessages } from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import {
  pressReadAloud,
  readAloudLabel,
  readAloudLoaded,
  type ReadAloudState,
} from "./read-aloud";
import { summarizeReply } from "./reply-summary";
import { useTimelineTail } from "./use-timeline-tail";

export type PlayAudio = (source: { base64: string; mimeType: string }) => Promise<void>;

function pillColor(
  tone: AgentPillTone,
  colors: PluginChatFooterItemProps["theme"]["colors"],
): string {
  switch (tone) {
    case "accent":
      return colors.accent;
    case "success":
      return colors.statusSuccess;
    case "warning":
      return colors.statusWarning;
    case "danger":
      return colors.statusDanger;
    default:
      return colors.foregroundMuted;
  }
}

function PillButton({
  label,
  icon,
  color,
  disabled,
  onPress,
}: {
  label: string;
  icon: string;
  color: string;
  disabled?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: color,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Icon name={icon} size={12} color={color} />
      <Text style={{ color, fontSize: 11 }}>{label}</Text>
    </Pressable>
  );
}

function SquareButton({
  icon,
  color,
  onPress,
}: {
  icon: string;
  color: string;
  onPress(): void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        width: 36,
        height: 36,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={icon} size={14} color={color} />
    </Pressable>
  );
}

export function FollowedAgentCard({
  agent,
  fromAgentId,
  hostId,
  theme,
  maxHeight,
  pinned,
  onTogglePin,
  onCollapse,
  onReplySeen,
  playAudio,
}: {
  agent: AliasAgent;
  fromAgentId: string;
  hostId: string;
  theme: PluginChatFooterItemProps["theme"];
  maxHeight: number;
  pinned: boolean;
  onTogglePin(agentId: string, pinned: boolean): void;
  onCollapse?: () => void;
  onReplySeen?: (timestamp: string) => void;
  playAudio: PlayAudio;
}) {
  const renderSpeech = useRpc(renderSpeechRpc);
  const sendReplyRpc = useRpc(agentReplyRpc);
  const [view, dispatch] = useReducer(cardViewReducer, INITIAL_CARD_VIEW);
  const [readState, setReadState] = useState<ReadAloudState>("idle");
  const [readError, setReadError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [replyState, setReplyState] = useState<CardReplyState>("idle");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const { entries, error, loading } = useTimelineTail(agent.id, view.detailsExpanded ? 40 : 6);
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));

  const pill = mapAgentStatusPill(live ?? agent);
  const pillTint = pillColor(pill.tone, theme.colors);
  const cardMessages = useMemo(
    () => timelineMessages(entries, agent.title ?? agent.id),
    [entries, agent.title, agent.id],
  );
  const middleHeight = middleMaxHeight(maxHeight, replyRowVisible(replyState));
  const maxTailRows = tailRowLimit(middleHeight, replyRowVisible(replyState));
  const messages = useMemo(() => {
    if (!view.detailsExpanded) return cardMessages.slice(-2);
    if (maxTailRows === 0) return [];
    return cardMessages.slice(-maxTailRows);
  }, [cardMessages, view.detailsExpanded, maxTailRows]);
  const reply = useMemo(
    () => [...cardMessages].reverse().find((message) => message.role === "agent") ?? null,
    [cardMessages],
  );
  const summary = reply ? summarizeReply(reply.text) : null;
  const lastTimestamp = entries[entries.length - 1]?.timestamp ?? live?.lastActivityAt ?? null;
  const relative = formatRelativeTime(lastTimestamp, new Date());
  const name = agent.title?.trim() || agent.id;

  const openChat = useCallback(() => {
    if (reply?.timestamp) onReplySeen?.(reply.timestamp);
    void openExternalUrl(receiptDeepLink(hostId, agent.id));
  }, [reply?.timestamp, onReplySeen, hostId, agent.id]);

  const readAloud = useCallback(async () => {
    if (!summary?.headline || readState !== "idle") return;
    setReadError(null);
    setReadState((current) => pressReadAloud(current));
    try {
      const text = [summary.headline, ...summary.bullets].join(". ");
      const audio = await renderSpeech({ text });
      setReadState((current) => readAloudLoaded(current));
      await playAudio(audio);
    } catch (speechError) {
      setReadError(
        speechError instanceof Error && speechError.message
          ? speechError.message
          : "Could not read this summary aloud.",
      );
    } finally {
      setReadState("idle");
    }
  }, [summary, readState, renderSpeech, playAudio]);

  const sendReply = useCallback(async () => {
    const validation = validateReplyText(replyText);
    if (!validation.ok) {
      setReplyError(validation.error);
      return;
    }
    setReplyError(null);
    setReplyState((current) => submitReply(current));
    const result = await sendReplyRpc({
      fromAgentId,
      recipientId: agent.id,
      message: validation.text,
    });
    if (result.ok) {
      setReplyText("");
      setReplyState((current) => replySucceeded(current));
    } else {
      setReplyState((current) => replyFailed(current));
      setReplyError(result.error ?? "Reply failed.");
    }
  }, [replyText, sendReplyRpc, fromAgentId, agent.id]);

  const runMenuAction = useCallback(
    (action: CardMenuActionId) => {
      dispatch({ type: "menu-action", action });
      if (action === "pin") onTogglePin(agent.id, !pinned);
      else if (action === "mark-seen") {
        if (reply?.timestamp) onReplySeen?.(reply.timestamp);
      } else if (action === "close") {
        if (onCollapse) onCollapse();
        else setClosed(true);
      }
    },
    [agent.id, pinned, onTogglePin, reply?.timestamp, onReplySeen, onCollapse],
  );

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 12,
        padding: 10,
        gap: 6,
        backgroundColor: theme.colors.surface1,
        maxHeight,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            onCollapse || closed ? `Close ${name} card` : `Open ${name} card`
          }
          hitSlop={8}
          onPress={() => {
            if (onCollapse) onCollapse();
            else setClosed((current) => !current);
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingVertical: 6,
            paddingHorizontal: 9,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: pillTint,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Icon name={pill.icon} size={12} color={pillTint} />
          <Text style={{ color: pillTint, fontSize: 11, fontWeight: "600" }}>
            {pill.label}
          </Text>
        </Pressable>
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: 11,
            flex: 1,
            textAlign: "right",
          }}
        >
          {relative}
        </Text>
      </View>

      <Text
        style={{ color: theme.colors.foreground, fontWeight: "700", fontSize: 14 }}
        numberOfLines={1}
      >
        {name}
      </Text>

      {closed ? null : (
        <ScrollView
          style={{ maxHeight: middleHeight }}
          contentContainerStyle={{ gap: 6 }}
        >
          <Pressable onPress={() => dispatch({ type: "toggle-details" })} style={{ gap: 3 }}>
            {error ? (
              <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{error}</Text>
            ) : loading && entries.length === 0 ? (
              <View
                style={{
                  height: 48,
                  borderRadius: 6,
                  backgroundColor: theme.colors.surface2,
                  opacity: 0.6,
                }}
              />
            ) : summary?.headline ? (
              <View style={{ gap: 2 }}>
                <Text
                  style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}
                  numberOfLines={2}
                >
                  {summary.headline}
                </Text>
                {summary.bullets.map((bullet, index) => (
                  <Text
                    key={`${index}:${bullet}`}
                    style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
                    numberOfLines={2}
                  >
                    • {bullet}
                  </Text>
                ))}
              </View>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => dispatch({ type: "toggle-details" })}
            style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
          >
            <Text style={{ color: theme.colors.accent, fontSize: 11, fontWeight: "600" }}>
              Details
            </Text>
            <Icon
              name={view.detailsExpanded ? "ChevronUp" : "ChevronDown"}
              size={12}
              color={theme.colors.accent}
            />
          </Pressable>

          {view.detailsExpanded ? (
            <View>
              {messages.map((message) => (
                <Text key={message.id} style={{ color: theme.colors.foreground, fontSize: 12 }}>
                  <Text style={{ color: theme.colors.foregroundMuted }}>{message.speaker}: </Text>
                  {message.text}
                </Text>
              ))}
            </View>
          ) : null}

          {readError ? (
            <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{readError}</Text>
          ) : null}

          {view.menuOpen ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                backgroundColor: theme.colors.surface2,
                paddingVertical: 2,
              }}
            >
              {cardMenuItems({ pinned, canMarkSeen: Boolean(reply?.timestamp) }).map((item) => (
                <Pressable
                  key={item.id}
                  disabled={item.disabled}
                  onPress={() => runMenuAction(item.id)}
                  style={{ paddingVertical: 7, paddingHorizontal: 10, opacity: item.disabled ? 0.5 : 1 }}
                >
                  <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {replyRowVisible(replyState) ? (
            <View style={{ gap: 4 }}>
              <TextInput
                value={replyText}
                onChangeText={setReplyText}
                onSubmitEditing={() => void sendReply()}
                editable={replyState !== "sending"}
                placeholder={`Reply to ${name}`}
                placeholderTextColor={theme.colors.foregroundMuted}
                multiline
                style={{
                  color: theme.colors.foreground,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  maxHeight: 72,
                }}
              />
              <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                {QUICK_REPLIES.map((quick) => (
                  <Pressable key={quick} onPress={() => setReplyText(quick)}>
                    <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{quick}</Text>
                  </Pressable>
                ))}
                <Pressable disabled={replyState === "sending"} onPress={() => void sendReply()}>
                  <Text style={{ color: theme.colors.accent, fontSize: 11, fontWeight: "600" }}>
                    {replyState === "sending" ? "Sending…" : "Send"}
                  </Text>
                </Pressable>
              </View>
              {replyError ? (
                <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{replyError}</Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <PillButton
              label={pinned ? "Unpin" : "Pin"}
              icon={pinned ? "PinOff" : "Pin"}
              color={theme.colors.foregroundMuted}
              onPress={() => onTogglePin(agent.id, !pinned)}
            />
            <PillButton
              label={readAloudLabel(readState)}
              icon={readState === "speaking" ? "Volume2" : "Volume1"}
              color={theme.colors.foregroundMuted}
              disabled={readState !== "idle"}
              onPress={() => void readAloud()}
            />
            <PillButton
              label="Open chat"
              icon="ExternalLink"
              color={theme.colors.foregroundMuted}
              onPress={openChat}
            />
          </View>

      {closed ? null : (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Pressable
            onPress={() => setReplyState((current) => pressReply(current))}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: theme.colors.accent,
            }}
          >
            <Icon name="MessageCircle" size={14} color={theme.colors.accentForeground} />
            <Text style={{ color: theme.colors.accentForeground, fontWeight: "600", fontSize: 12 }}>
              Reply
            </Text>
          </Pressable>
          <SquareButton icon="MessageSquare" color={theme.colors.foregroundMuted} onPress={openChat} />
          <SquareButton
            icon="MoreHorizontal"
            color={theme.colors.foregroundMuted}
            onPress={() => dispatch({ type: "toggle-menu" })}
          />
        </View>
      )}
    </View>
  );
}
