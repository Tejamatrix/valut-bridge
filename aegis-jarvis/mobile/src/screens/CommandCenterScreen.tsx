import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HairlineCard, KpiTile, SectionHeader, StatusPill } from '../components/EnterprisePrimitives';
import { OrbMode, VoiceOrb } from '../components/VoiceOrb';
import { Colors, Radius, Spacing } from '../theme/tokens';
import { DashboardState } from '../types/aegis';

export function CommandCenterScreen({
  dashboard,
  orbMode,
  speechEnabled,
  isRecording,
  recordSeconds,
  voiceBanner,
  onToggleSpeech,
  onOrbPress,
  onSubmitCommand,
  onResolveAction,
  onOpenVault,
}: {
  dashboard: DashboardState;
  orbMode: OrbMode;
  speechEnabled: boolean;
  isRecording: boolean;
  recordSeconds: number;
  voiceBanner?: string | null;
  onToggleSpeech: () => void;
  onOrbPress: () => void;
  onSubmitCommand: (text: string) => void;
  onResolveAction: (id: string, decision: 'approved' | 'rejected') => void;
  onOpenVault: () => void;
}) {
  const pendingOnly = dashboard.pending_actions.filter((a) => a.status === 'pending');

  return (
    <View style={styles.root}>
      <VoiceOrb
        mode={orbMode}
        speechEnabled={speechEnabled}
        isRecording={isRecording}
        recordSeconds={recordSeconds}
        voiceBanner={voiceBanner}
        onToggleSpeech={onToggleSpeech}
        onOrbPress={onOrbPress}
        onSubmitCommand={onSubmitCommand}
      />

      <SectionHeader title="Live Telemetry" badge={dashboard.agent.provider.toUpperCase()} />
      <View style={styles.kpiGrid}>
        <KpiTile
          label="Calls Screened"
          value={dashboard.metrics.calls_screened}
          sublabel="VoIP Bridge Ready"
          icon="call-outline"
          tone="cyan"
        />
        <KpiTile
          label="Priority Chats"
          value={dashboard.metrics.unread_priority_chats}
          sublabel="Triaged across apps"
          icon="chatbubbles-outline"
          tone="indigo"
        />
      </View>
      <View style={[styles.kpiGrid, { marginTop: Spacing.sm }]}>
        <KpiTile
          label="Pending Sign-Offs"
          value={dashboard.metrics.pending_approvals}
          sublabel="Human-in-the-loop"
          icon="checkmark-done-outline"
          tone="amber"
        />
        <KpiTile
          label="Shield Blocks"
          value={dashboard.metrics.blocked_financial_attempts}
          sublabel={`${dashboard.metrics.redacted_tokens_today} OTPs scrubbed`}
          icon="shield-checkmark-outline"
          tone="emerald"
        />
      </View>

      <SectionHeader
        title="Approval Queue"
        badge={String(pendingOnly.length)}
        actionLabel="Security Policy"
        onAction={onOpenVault}
      />
      {pendingOnly.length === 0 ? (
        <HairlineCard style={styles.emptyCard}>
          <Ionicons name="checkmark-circle-outline" size={20} color={Colors.emerald} />
          <Text style={styles.emptyText}>All outbound actions verified and cleared.</Text>
        </HairlineCard>
      ) : (
        <View style={styles.stack}>
          {pendingOnly.map((action) => (
            <HairlineCard key={action.id} style={styles.actionCard}>
              <View style={styles.actionTop}>
                <StatusPill
                  label={`${action.channel} · ${action.risk} risk`}
                  tone={action.risk === 'medium' ? 'amber' : 'indigo'}
                />
                <Text style={styles.timeText}>{action.created_at}</Text>
              </View>
              <Text style={styles.actionTitle}>{action.title}</Text>
              <Text style={styles.actionDetail}>{action.detail}</Text>
              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={styles.rejectBtn}
                  onPress={() => onResolveAction(action.id, 'rejected')}
                  activeOpacity={0.75}
                >
                  <Ionicons name="close" size={15} color={Colors.textSecondary} />
                  <Text style={styles.rejectText}>Dismiss</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.approveBtn}
                  onPress={() => onResolveAction(action.id, 'approved')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                  <Text style={styles.approveText}>Approve & Execute</Text>
                </TouchableOpacity>
              </View>
            </HairlineCard>
          ))}
        </View>
      )}

      <SectionHeader title="Neural Transcript" badge={String(dashboard.voice_history.length)} />
      <View style={styles.stack}>
        {[...dashboard.voice_history].reverse().slice(0, 6).map((msg) => {
          const isUser = msg.role === 'user';
          const isBlocked = msg.badge?.includes('Blocked');
          return (
            <HairlineCard
              key={msg.id}
              accentColor={isBlocked ? `${Colors.rose}66` : undefined}
              style={isUser ? styles.userMsgCard : styles.aiMsgCard}
            >
              <View style={styles.msgHeader}>
                <View style={styles.msgRoleRow}>
                  <Ionicons
                    name={isUser ? 'person-circle-outline' : 'sparkles'}
                    size={14}
                    color={isBlocked ? Colors.rose : isUser ? Colors.textSecondary : Colors.cyan}
                  />
                  <Text style={styles.msgSender}>{isUser ? 'You (Voice)' : 'AEGIS Agent'}</Text>
                </View>
                {msg.badge ? (
                  <StatusPill label={msg.badge} tone={isBlocked ? 'rose' : 'emerald'} dot={false} />
                ) : (
                  <Text style={styles.timeText}>{msg.timestamp}</Text>
                )}
              </View>
              <Text style={styles.msgBody}>{msg.text}</Text>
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
  kpiGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stack: {
    gap: Spacing.sm,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  actionCard: {
    gap: 8,
  },
  actionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  actionDetail: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingVertical: 10,
  },
  rejectText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  approveBtn: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.indigo,
    borderRadius: Radius.md,
    paddingVertical: 10,
  },
  approveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  userMsgCard: {
    backgroundColor: Colors.bgSubtle,
  },
  aiMsgCard: {
    backgroundColor: Colors.surface,
  },
  msgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  msgRoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  msgSender: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  msgBody: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
});
