import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useAgent, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { AgentPillTone } from "../shared/agent-status";
import { agentReplyRpc, renderSpeechRpc } from "../shared/contracts";
import { receiptDeepLink } from "../shared/receipt";
import type { AliasAgent } from "../shared/resolve";
import { cardHeightFor, middleMaxHeight } from "./card-layout";
import {
  pressReply,
  replyFailed,
  replyRowVisible,
  replySucceeded,
  submitReply,
  validateReplyText,
  type CardReplyState,
} from "./card-reply";
import {
  cardContentFor,
  cardMenuItems,
  cardViewReducer,
  INITIAL_CARD_VIEW,
  type CardMenuActionId,
} from "./card-view";
import { cardTimerEvent, cardTimerRemainingMs, openCardTimer } from "./card-timer";
import { skimMessageCached } from "./annotation-cache";
import { fullViewMessage, mapAgentStatusPill, timelineMessages, type FullViewMode } from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import {
  pressReadAloud,
  readAloudLabel,
  readAloudLoaded,
  type ReadAloudState,
} from "./read-aloud";
import { useTimelineTail } from "./use-timeline-tail";
import { firstPaintView } from "./timeline-store";
import { textStyles } from "./text-styles";

export type PlayAudio = (source: { base64: string; mimeType: string }) => Promise<void>;

/** Full extends the short first read so the captain's boundary is in view. */
const FULL_VIEW_LIMIT = 100;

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

export const FollowedAgentCard = memo(function FollowedAgentCard({
  agentId,
  fromAgentId,
  hostId,
  theme,
  footerBudget,
  openCardCount,
  pinned,
  onTogglePin,
  onCollapse,
  onReplySeen,
  playAudio,
  quickReplies,
  fullViewMode,
  idleTimeoutMs,
}: {
  agentId: string;
  fromAgentId: string;
  hostId: string;
  theme: PluginChatFooterItemProps["theme"];
  footerBudget: number;
  openCardCount: number;
  pinned: boolean;
  onTogglePin(agentId: string, pinned: boolean): void;
  onCollapse?: (agentId: string) => void;
  onReplySeen?: (agentId: string, timestamp: string) => void;
  playAudio: PlayAudio;
  quickReplies: readonly string[];
  fullViewMode: FullViewMode;
  /** Inactivity before the card closes itself; null turns the timer off. */
  idleTimeoutMs: number | null;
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
  const replyInput = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const { entries, error, loaded, extend } = useTimelineTail(agentId);
  const liveStatus = useAgent(agentId, (snapshot) => snapshot.status);
  const liveAttention = useAgent(agentId, (snapshot) => snapshot.requiresAttention);
  const liveTitle = useAgent(agentId, (snapshot) => snapshot.title);
  const liveWorkspaceId = useAgent(agentId, (snapshot) => snapshot.workspaceId);
  const liveWorkspaceName = useWorkspace(liveWorkspaceId ?? "", (workspace) => workspace.name);
  const lastActivityAt = useAgent(agentId, (snapshot) => snapshot.lastActivityAt);
  const agent: AliasAgent = {
    id: agentId,
    title: liveTitle ?? null,
    labels: {},
    status: liveStatus ?? "idle",
    archivedAt: null,
    workspaceId: liveWorkspaceId ?? null,
    workspaceName: liveWorkspaceName ?? null,
    requiresAttention: liveAttention === true,
  };

  const pill = mapAgentStatusPill(agent);
  const pillTint = pillColor(pill.tone, theme.colors);
  const cardMessages = useMemo(
    () => timelineMessages(entries, agent.title ?? agent.id),
    [entries, agent.title, agent.id],
  );
  const effectiveMaxHeight = cardHeightFor(openCardCount, view.mode, footerBudget);
  const middleHeight = middleMaxHeight(
    effectiveMaxHeight,
    replyRowVisible(replyState),
    view.menuOpen,
  );
  const content = useMemo(() => {
    if (view.mode !== "full") return cardContentFor("skim", cardMessages);
    const single = fullViewMessage(cardMessages, fullViewMode);
    return cardContentFor("full", cardMessages, single ? [single] : []);
  }, [view.mode, cardMessages, fullViewMode]);
  const reply = useMemo(
    () => [...cardMessages].reverse().find((message) => message.role === "agent") ?? null,
    [cardMessages],
  );
  const streaming = liveStatus === "running";
  const skim = useMemo(
    () => (reply && !streaming ? skimMessageCached(reply.id, reply.text) : null),
    [reply?.id, reply?.text, streaming],
  );
  const lastTimestamp = entries[entries.length - 1]?.timestamp ?? lastActivityAt ?? null;
  const relative = formatRelativeTime(lastTimestamp, new Date());
  const name = agent.title?.trim() || agent.id;
  const paint = firstPaintView({ entries, loaded, error });
  const [timer, setTimer] = useState(() => openCardTimer(Date.now()));

  const closeCard = useCallback(
    (reason: "idle" | "opened-chat" | "replied") => {
      const at = Date.now();
      setTimer((current) =>
        cardTimerEvent(
          current,
          reason === "idle"
            ? { type: "tick", at }
            : reason === "opened-chat"
              ? { type: "open-chat", at }
              : { type: "reply-sent", at },
          idleTimeoutMs,
        ),
      );
      if (onCollapse) onCollapse(agentId);
      else setClosed(true);
    },
    [agentId, idleTimeoutMs, onCollapse],
  );

  const touchCard = useCallback(() => {
    setTimer((current) => cardTimerEvent(current, { type: "interact", at: Date.now() }));
  }, []);

  useEffect(() => {
    if (idleTimeoutMs === null || timer.closed) return;
    const remaining = cardTimerRemainingMs(timer, Date.now(), idleTimeoutMs);
    if (remaining <= 0) {
      closeCard("idle");
      return;
    }
    const handle = setTimeout(() => closeCard("idle"), remaining);
    return () => clearTimeout(handle);
  }, [timer, idleTimeoutMs, closeCard]);

  useEffect(() => {
    if (view.mode === "full") extend(FULL_VIEW_LIMIT);
  }, [view.mode, extend]);

  useEffect(() => {
    if (replyRowVisible(replyState)) replyInput.current?.focus();
  }, [replyState]);

  const openChat = useCallback(() => {
    if (reply?.timestamp) onReplySeen?.(agentId, reply.timestamp);
    closeCard("opened-chat");
    void openExternalUrl(receiptDeepLink(hostId, agent.id));
  }, [reply?.timestamp, onReplySeen, hostId, agent.id, closeCard]);

  const readAloud = useCallback(async () => {
    if (!reply?.text || readState !== "idle") return;
    setReadError(null);
    setReadState((current) => pressReadAloud(current));
    try {
      const audio = await renderSpeech({ text: reply.text });
      setReadState((current) => readAloudLoaded(current));
      await playAudio(audio);
    } catch (speechError) {
      setReadError(
        speechError instanceof Error && speechError.message
          ? speechError.message
          : "Could not read this message aloud.",
      );
    } finally {
      setReadState("idle");
    }
  }, [reply?.text, readState, renderSpeech, playAudio]);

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
      closeCard("replied");
    } else {
      setReplyState((current) => replyFailed(current));
      setReplyError(result.error ?? "Reply failed.");
    }
  }, [replyText, sendReplyRpc, fromAgentId, agent.id, closeCard]);

  const runMenuAction = useCallback(
    (action: CardMenuActionId) => {
      dispatch({ type: "menu-action", action });
      if (action === "pin") onTogglePin(agent.id, !pinned);
      else if (action === "read") void readAloud();
      else if (action === "open") openChat();
    },
    [agent.id, pinned, onTogglePin, readAloud, openChat],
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
        maxHeight: effectiveMaxHeight,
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
            touchCard();
            if (onCollapse) onCollapse(agentId);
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
          <Text style={{ color: pillTint, fontSize: textStyles(theme).sizes.caption, fontWeight: "600" }}>
            {pill.label}
          </Text>
        </Pressable>
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: textStyles(theme).sizes.caption,
            flex: 1,
            textAlign: "right",
          }}
        >
          {relative}
        </Text>
      </View>

      <Text
        style={{ color: theme.colors.foreground, fontWeight: "700", fontSize: textStyles(theme).sizes.subtitle }}
        numberOfLines={1}
      >
        {name}
      </Text>

      {closed ? null : (
        <>
          {view.touched ? (
          <View
            style={{
              flexDirection: "row",
              alignSelf: "flex-start",
              padding: 2,
              borderRadius: 999,
              backgroundColor: theme.colors.surface2,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            {(["skim", "full"] as const).map((mode) => {
              const active = view.mode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    touchCard();
                    dispatch({ type: "set-mode", mode });
                  }}
                  style={{
                    paddingVertical: 3,
                    paddingHorizontal: 9,
                    borderRadius: 999,
                    backgroundColor: active ? theme.colors.foreground : "transparent",
                  }}
                >
                  <Text
                    style={{
                      color: active ? theme.colors.surface0 : theme.colors.foregroundMuted,
                      fontSize: textStyles(theme).sizes.small,
                      fontWeight: active ? "700" : "500",
                    }}
                  >
                    {mode === "skim" ? "Skim" : "Full"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          ) : null}

          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={touchCard}
            style={{ maxHeight: middleHeight }}
            contentContainerStyle={{ flexGrow: 1, gap: 6, paddingBottom: 6 }}
          >
            <Pressable
              onPress={() => {
                touchCard();
                dispatch({ type: "toggle-details" });
              }}
              style={{ gap: 6, flexGrow: 1 }}
            >
              {paint === "error" ? (
                <Text style={{ color: theme.colors.statusDanger, fontSize: textStyles(theme).sizes.caption }}>{error}</Text>
              ) : paint === "skeleton" ? (
                <View
                  style={{
                    height: 48,
                    borderRadius: 6,
                    backgroundColor: theme.colors.surface2,
                    opacity: 0.6,
                  }}
                />
              ) : paint === "empty" ? null : content.showSummary ? (
                reply ? (
                  <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body }}>
                    {streaming
                      ? reply.text
                      : skim?.segments.map((segment) => (
                          <Text
                            key={`${segment.start}:${segment.end}`}
                            style={
                              segment.attention === "key_point"
                                ? {
                                    color: theme.colors.foreground,
                                    fontWeight: "700",
                                    textDecorationLine: "underline",
                                    textDecorationColor: theme.colors.statusDanger,
                                  }
                                : segment.attention === "decision"
                                  ? {
                                      backgroundColor: theme.colors.accent,
                                      color: theme.colors.accentForeground,
                                      fontWeight: "600",
                                    }
                                  : segment.attention === "question"
                                    ? {
                                        backgroundColor: theme.colors.statusWarning,
                                        color: theme.colors.surface0,
                                        fontWeight: "600",
                                      }
                                    : {
                                        color: segment.dimmed
                                          ? theme.colors.foregroundMuted
                                          : theme.colors.foreground,
                                        opacity: segment.dimmed ? 0.8 : 1,
                                        fontWeight:
                                          segment.structure === "heading"
                                            ? "700"
                                            : segment.structure === "bullet" || segment.bold
                                              ? "600"
                                              : "400",
                                        fontFamily:
                                          segment.structure === "code" ? "monospace" : undefined,
                                      }
                            }
                          >
                            {segment.text}
                          </Text>
                        ))}
                  </Text>
                ) : null
              ) : (
                content.messages.map((message) => (
                  <Text key={message.id} style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body }}>
                    <Text style={{ color: theme.colors.foregroundMuted }}>{message.speaker}: </Text>
                    {message.text}
                  </Text>
                ))
              )}

              {readError ? (
                <Text style={{ color: theme.colors.statusDanger, fontSize: textStyles(theme).sizes.caption }}>{readError}</Text>
              ) : null}
            </Pressable>
          </ScrollView>
        </>
      )}
          {replyRowVisible(replyState) ? (
            <View style={{ gap: 4 }}>
              <TextInput
                ref={replyInput}
                value={replyText}
                onChangeText={(text) => {
                  touchCard();
                  setReplyText(text);
                }}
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
                {quickReplies.map((quick) => (
                  <Pressable
                    key={quick}
                    onPress={() => {
                      touchCard();
                      setReplyText(quick);
                    }}
                  >
                    <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption }}>{quick}</Text>
                  </Pressable>
                ))}
                <Pressable
                  disabled={replyState === "sending"}
                  onPress={() => {
                    touchCard();
                    void sendReply();
                  }}
                >
                  <Text style={{ color: theme.colors.accent, fontSize: textStyles(theme).sizes.caption, fontWeight: "600" }}>
                    {replyState === "sending" ? "Sending…" : "Send"}
                  </Text>
                </Pressable>
              </View>
              {replyError ? (
                <Text style={{ color: theme.colors.statusDanger, fontSize: textStyles(theme).sizes.caption }}>{replyError}</Text>
              ) : null}
            </View>
          ) : null}
      {view.menuOpen ? (
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {cardMenuItems({ pinned, readLabel: readAloudLabel(readState) }).map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                touchCard();
                runMenuAction(item.id);
              }}
              style={{
                paddingVertical: 4,
                paddingHorizontal: 9,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption }}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {closed ? null : (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Pressable
            onPress={() => {
              touchCard();
              setReplyState((current) => pressReply(current));
            }}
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
            <Text style={{ color: theme.colors.accentForeground, fontWeight: "600", fontSize: textStyles(theme).sizes.body }}>
              Reply
            </Text>
          </Pressable>
          <SquareButton icon="MessageSquare" color={theme.colors.foregroundMuted} onPress={openChat} />
          <SquareButton
            icon="MoreHorizontal"
            color={theme.colors.foregroundMuted}
            onPress={() => {
              touchCard();
              dispatch({ type: "toggle-menu" });
            }}
          />
        </View>
      )}
    </View>
  );
});
