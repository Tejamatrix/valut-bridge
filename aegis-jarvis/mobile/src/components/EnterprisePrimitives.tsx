import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '../theme/tokens';

export function HairlineCard({
  children,
  style,
  accentColor,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  accentColor?: string;
}) {
  return (
    <View
      style={[
        styles.card,
        accentColor ? { borderColor: accentColor } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function StatusPill({
  label,
  tone = 'indigo',
  dot = true,
}: {
  label: string;
  tone?: 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'neutral';
  dot?: boolean;
}) {
  const palette = {
    indigo: { bg: Colors.indigoSoft, fg: Colors.indigo },
    cyan: { bg: Colors.cyanSoft, fg: Colors.cyan },
    emerald: { bg: Colors.emeraldSoft, fg: Colors.emerald },
    amber: { bg: Colors.amberSoft, fg: Colors.amber },
    rose: { bg: Colors.roseSoft, fg: Colors.rose },
    neutral: { bg: Colors.surfaceElevated, fg: Colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: `${palette.fg}33` }]}>
      {dot ? <View style={[styles.pillDot, { backgroundColor: palette.fg }]} /> : null}
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function KpiTile({
  label,
  value,
  sublabel,
  icon,
  tone = 'indigo',
}: {
  label: string;
  value: string | number;
  sublabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose';
}) {
  const color = {
    indigo: Colors.indigo,
    cyan: Colors.cyan,
    emerald: Colors.emerald,
    amber: Colors.amber,
    rose: Colors.rose,
  }[tone];

  const soft = {
    indigo: Colors.indigoSoft,
    cyan: Colors.cyanSoft,
    emerald: Colors.emeraldSoft,
    amber: Colors.amberSoft,
    rose: Colors.roseSoft,
  }[tone];

  return (
    <HairlineCard style={styles.kpiTile}>
      <View style={styles.kpiTop}>
        <Text style={styles.kpiLabel}>{label}</Text>
        <View style={[styles.kpiIconWrap, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={14} color={color} />
        </View>
      </View>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiSub}>{sublabel}</Text>
    </HairlineCard>
  );
}

export function SectionHeader({
  title,
  badge,
  actionLabel,
  onAction,
}: {
  title: string;
  badge?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <View style={styles.sectionLeft}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {badge ? (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} activeOpacity={0.7}>
          <Text style={styles.actionLink}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    gap: 6,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  kpiTile: {
    flex: 1,
    minWidth: '47%',
    padding: Spacing.md,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    letterSpacing: 0.3,
  },
  kpiIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  kpiSub: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  sectionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  countBadge: {
    backgroundColor: Colors.surfaceElevated,
    borderColor: Colors.borderStrong,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: Radius.pill,
  },
  countBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  actionLink: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.cyan,
  },
});
