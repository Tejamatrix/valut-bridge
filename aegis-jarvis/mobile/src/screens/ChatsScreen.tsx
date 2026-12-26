import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HairlineCard, SectionHeader, StatusPill } from '../components/EnterprisePrimitives';
import { Colors, Radius, Spacing } from '../theme/tokens';
import { ChatThread, DashboardState } from '../types/aegis';

const CHANNELS = ['All', 'WhatsApp', 'Slack', 'Telegram', 'SMS'] as const;

export function ChatsScreen({
  dashboard,
  onSendReply,
}: {
  dashboard: DashboardState;
  onSendReply: (chatId: string, text: string) => void;
}) {
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>('All');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const visibleChats =
    channel === 'All'
      ? dashboard.chats
      : dashboard.chats.filter((c) => c.channel === channel);

  const priorityTone = (p: ChatThread['priority']) => {
    if (p === 'high') return 'amber';
    if (p === 'blocked') return 'rose';
    if (p === 'medium') return 'cyan';
    return 'neutral';
  };

  return (
    <View style={styles.root}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {CHANNELS.map((item) => {
          const active = channel === item;
          return (
            <TouchableOpacity
              key={item}
              onPress={() => setChannel(item)}
              style={[styles.filterChip, active && styles.filterChipActive]}
              activeOpacity={0.75}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <SectionHeader title="Unified Triage Inbox" badge={String(visibleChats.length)} />

      <View style={styles.stack}>
        {visibleChats.map((chat) => {
          const isLocked = chat.priority === 'blocked';
          const draftValue = drafts[chat.id] ?? chat.suggested_reply ?? '';

          return (
            <HairlineCard
              key={chat.id}
              accentColor={isLocked ? `${Colors.rose}55` : chat.unread ? `${Colors.indigo}55` : undefined}
              style={styles.chatCard}
            >
              <View style={styles.chatHeader}>
                <View style={styles.senderRow}>
                  <View style={[styles.avatar, isLocked && { backgroundColor: Colors.roseSoft }]}>
                    <Text style={[styles.avatarText, isLocked && { color: Colors.rose }]}>
                      {chat.avatar_initials}
                    </Text>
                  </View>
                  <View>
                    <View style={styles.nameRow}>
                      <Text style={styles.senderName}>{chat.sender}</Text>
                      {chat.unread ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.channelMeta}>
                      {chat.channel} · {chat.timestamp}
                    </Text>
                  </View>
                </View>

                <StatusPill
                  label={isLocked ? 'ENCLAVE LOCKED' : `${chat.priority} priority`}
                  tone={priorityTone(chat.priority)}
                />
              </View>

              <Text style={styles.messageText}>{chat.last_message}</Text>

              <View style={styles.aiSummaryBox}>
                <Ionicons
                  name={isLocked ? 'lock-closed-outline' : 'sparkles-outline'}
                  size={14}
                  color={isLocked ? Colors.rose : Colors.cyan}
                />
                <Text style={styles.aiSummaryText}>{chat.ai_summary}</Text>
              </View>

              {!isLocked ? (
                <View style={styles.replyBox}>
                  <TextInput
                    value={draftValue}
                    onChangeText={(txt) => setDrafts((prev) => ({ ...prev, [chat.id]: txt }))}
                    placeholder="Edit or speak reply..."
                    placeholderTextColor={Colors.textMuted}
                    style={styles.replyInput}
                  />
                  <TouchableOpacity
                    style={[styles.replyBtn, !draftValue.trim() && { opacity: 0.45 }]}
                    onPress={() => {
                      if (!draftValue.trim()) return;
                      onSendReply(chat.id, draftValue.trim());
                      setDrafts((prev) => ({ ...prev, [chat.id]: '' }));
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="paper-plane" size={14} color="#FFFFFF" />
                    <Text style={styles.replyBtnText}>Send</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </HairlineCard>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
    paddingBottom: 28,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 4,
  },
  filterChip: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  filterChipActive: {
    backgroundColor: Colors.indigoSoft,
    borderColor: Colors.indigo,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: Colors.textPrimary,
  },
  stack: {
    gap: Spacing.sm,
  },
  chatCard: {
    gap: 10,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.indigoSoft,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.indigo,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  senderName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.cyan,
  },
  channelMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  messageText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  aiSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.bgSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  aiSummaryText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  replyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  replyInput: {
    flex: 1,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  replyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.indigo,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
  },
  replyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
