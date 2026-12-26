import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HairlineCard, SectionHeader, StatusPill } from '../components/EnterprisePrimitives';
import { Colors, Radius, Spacing } from '../theme/tokens';
import { DashboardState } from '../types/aegis';

export function CallsScreen({
  dashboard,
  onSimulateCall,
}: {
  dashboard: DashboardState;
  onSimulateCall: (
    caller: string,
    category: 'VIP Client' | 'Delivery' | 'Unknown' | 'Spam',
    reason: string
  ) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(dashboard.calls[0]?.id ?? null);

  return (
    <View style={styles.root}>
      <HairlineCard accentColor={`${Colors.cyan}55`} style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleWrap}>
            <Text style={styles.heroTitle}>VoIP Call Screening Bridge</Text>
            <Text style={styles.heroSub}>
              Conditional forwarding routes missed & unknown calls to Aegis AI for live voice triage and instant transcription.
            </Text>
          </View>
          <StatusPill
            label={dashboard.agent.call_screening_enabled ? 'SHIELD ON' : 'PAUSED'}
            tone={dashboard.agent.call_screening_enabled ? 'emerald' : 'amber'}
          />
        </View>

        <Text style={styles.simLabel}>SIMULATE INCOMING CALL</Text>
        <View style={styles.simRow}>
          <TouchableOpacity
            style={styles.simBtn}
            onPress={() =>
              onSimulateCall(
                'Neha Kapoor',
                'VIP Client',
                'Asking if we can finalize the enterprise SLA terms before 5 PM.'
              )
            }
          >
            <Ionicons name="briefcase-outline" size={14} color={Colors.cyan} />
            <Text style={styles.simBtnText}>VIP Client</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.simBtn}
            onPress={() =>
              onSimulateCall(
                'Delhivery Courier',
                'Delivery',
                'Package at front lobby, requesting drop-off confirmation.'
              )
            }
          >
            <Ionicons name="cube-outline" size={14} color={Colors.indigo} />
            <Text style={styles.simBtnText}>Delivery</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.simBtn}
            onPress={() =>
              onSimulateCall(
                'Auto-Dialer +91 140',
                'Spam',
                'Congratulations! Claim your pre-approved credit card limit now.'
              )
            }
          >
            <Ionicons name="ban-outline" size={14} color={Colors.rose} />
            <Text style={styles.simBtnText}>Spam Bot</Text>
          </TouchableOpacity>
        </View>
      </HairlineCard>

      <SectionHeader title="Screened Call Log" badge={String(dashboard.calls.length)} />

      <View style={styles.stack}>
        {dashboard.calls.map((call) => {
          const expanded = expandedId === call.id;
          const tone =
            call.status === 'blocked'
              ? 'rose'
              : call.category === 'VIP Client'
              ? 'cyan'
              : 'emerald';

          return (
            <HairlineCard key={call.id} style={styles.callCard}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setExpandedId(expanded ? null : call.id)}
              >
                <View style={styles.callHeader}>
                  <View>
                    <Text style={styles.callerName}>{call.caller_name}</Text>
                    <Text style={styles.callerNumber}>
                      {call.caller_number} · {call.timestamp} · {call.duration_sec}s
                    </Text>
                  </View>
                  <StatusPill label={call.category} tone={tone} />
                </View>

                <Text style={styles.summaryText}>{call.summary}</Text>

                <View style={styles.aiActionBox}>
                  <Ionicons name="hardware-chip-outline" size={14} color={Colors.indigo} />
                  <Text style={styles.aiActionText}>{call.ai_action_taken}</Text>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={Colors.textMuted}
                  />
                </View>
              </TouchableOpacity>

              {expanded ? (
                <View style={styles.transcriptBox}>
                  <Text style={styles.transcriptHeading}>LIVE CALL TRANSCRIPT</Text>
                  {call.transcript.map((line, idx) => (
                    <View key={idx} style={styles.transcriptLine}>
                      <Text
                        style={[
                          styles.speaker,
                          line.speaker === 'Aegis AI' && { color: Colors.cyan },
                        ]}
                      >
                        {line.speaker}:
                      </Text>
                      <Text style={styles.lineText}>{line.text}</Text>
                    </View>
                  ))}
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
  heroCard: {
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  heroTitleWrap: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  heroSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  simLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.textMuted,
  },
  simRow: {
    flexDirection: 'row',
    gap: 8,
  },
  simBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingVertical: 9,
  },
  simBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  stack: {
    gap: Spacing.sm,
  },
  callCard: {
    gap: 10,
  },
  callHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  callerName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  callerNumber: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  summaryText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 10,
  },
  aiActionBox: {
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
  aiActionText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  transcriptBox: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 8,
  },
  transcriptHeading: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.textMuted,
  },
  transcriptLine: {
    gap: 2,
  },
  speaker: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  lineText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 18,
  },
});
