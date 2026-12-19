import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useAgent, useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { agentReplyRpc, renderSpeechRpc } from "../shared/contracts";
import { receiptDeepLink } from "../shared/receipt";
import type { AliasAgent } from "../shared/resolve";
import { messageListMaxHeight } from "./card-layout";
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
import { mapAgentStatus, timelineMessages } from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import {
  pressReadAloud,
  readAloudLabel,
  readAloudLoaded,
  type ReadAloudState,
} from "./read-aloud";
import { summarizeReply } from "./reply-summary";
import { StatusDot } from "./status-avatar";
import { useTimelineTail } from "./use-timeline-tail";

export type PlayAudio = (source: { base64: string; mimeType: string }) => Promise<void>;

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
  const [readState, setReadState] = useState<ReadAloudState>("idle");
  const [readError, setReadError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [replyState, setReplyState] = useState<CardReplyState>("idle");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const { entries, error, loading } = useTimelineTail(agent.id, expanded ? 40 : 6);
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));

  const status = mapAgentStatus(live ?? agent);
  const cardMessages = useMemo(
    () => timelineMessages(entries, agent.title ?? agent.id),
    [entries, agent.title, agent.id],
  );
  const messages = useMemo(
    () => cardMessages.slice(-(expanded ? 20 : 2)),
    [cardMessages, expanded],
  );
  const reply = useMemo(
    () => [...cardMessages].reverse().find((message) => message.role === "agent") ?? null,
    [cardMessages],
  );
  const summary = reply ? summarizeReply(reply.text) : null;
  const lastTimestamp = entries[entries.length - 1]?.timestamp ?? live?.lastActivityAt ?? null;
  const relative = formatRelativeTime(lastTimestamp, new Date());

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

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        padding: 8,
        gap: 4,
        backgroundColor: theme.colors.surface1,
        maxHeight,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            onCollapse
              ? `Close ${agent.title?.trim() || agent.id} card`
              : closed
                ? `Open ${agent.title?.trim() || agent.id} card`
                : `Close ${agent.title?.trim() || agent.id} card`
          }
          onPress={() => {
            if (onCollapse) onCollapse();
            else setClosed((current) => !current);
          }}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -10 }}
        >
          <View style={{ width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center" }}>
            <StatusDot tone={status.tone} theme={theme} />
          </View>
        </Pressable>
        <Text style={{ color: theme.colors.foreground, fontWeight: "600", flex: 1 }} numberOfLines={1}>
          {agent.title?.trim() || agent.id}
        </Text>
      </View>

      {closed ? null : (
        <>
          <Pressable
            accessibilityLabel={expanded ? "Collapse message tail" : "Expand message tail"}
            onPress={() => setExpanded((current) => !current)}
            style={{ gap: 4 }}
          >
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
                <Text style={{ color: theme.colors.foreground, fontWeight: "700", fontSize: 12 }} numberOfLines={2}>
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

          {expanded ? (
            <ScrollView style={{ maxHeight: messageListMaxHeight(maxHeight) }}>
              {messages.map((message) => (
                <Text key={message.id} style={{ color: theme.colors.foreground, fontSize: 12 }}>
                  <Text style={{ color: theme.colors.foregroundMuted }}>{message.speaker}: </Text>
                  {message.text}
                </Text>
              ))}
            </ScrollView>
          ) : null}

          {summary?.headline ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={readAloudLabel(readState)}
              disabled={readState !== "idle"}
              onPress={() => void readAloud()}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <Icon
                name={readState === "speaking" ? "Volume2" : readState === "loading" ? "LoaderCircle" : "Volume1"}
                size={13}
                color={readState === "idle" ? theme.colors.foregroundMuted : theme.colors.accent}
              />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {readAloudLabel(readState)}
              </Text>
            </Pressable>
          ) : null}

          {readError ? (
            <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{readError}</Text>
          ) : null}

          <View style={{ gap: 4 }}>
            <Pressable onPress={() => setReplyState((current) => pressReply(current))}>
              <Text style={{ color: theme.colors.accent, fontSize: 11 }}>
                {replyButtonLabel(replyState)}
              </Text>
            </Pressable>
            {replyRowVisible(replyState) ? (
              <View style={{ gap: 4 }}>
                <TextInput
                  value={replyText}
                  onChangeText={setReplyText}
                  onSubmitEditing={() => void sendReply()}
                  editable={replyState !== "sending"}
                  placeholder={`Reply to ${agent.title?.trim() || agent.id}`}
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
                  <Pressable
                    disabled={replyState === "sending"}
                    onPress={() => void sendReply()}
                  >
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
          </View>

          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, flex: 1 }}>
              {status.label} · {relative}
            </Text>
            <Pressable
              onPress={() => {
                if (reply?.timestamp) onReplySeen?.(reply.timestamp);
                void openExternalUrl(receiptDeepLink(hostId, agent.id));
              }}
            >
              <Text style={{ color: theme.colors.accent, fontSize: 11 }}>Open</Text>
            </Pressable>
            <Pressable onPress={() => onTogglePin(agent.id, !pinned)}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {pinned ? "Unpin" : "Pin"}
              </Text>
            </Pressable>
            <Pressable onPress={() => setExpanded((current) => !current)}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {expanded ? "Less" : "More"}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
