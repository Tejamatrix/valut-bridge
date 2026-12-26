import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HairlineCard, SectionHeader, StatusPill } from '../components/EnterprisePrimitives';
import { Colors, Radius, Spacing } from '../theme/tokens';
import { AiProvider, AutonomyMode, DashboardState, GuardResult, SecretKeyName } from '../types/aegis';

export function VaultScreen({
  dashboard,
  backendUrl,
  isBackendOnline,
  onSaveBackendUrl,
  onTestGuard,
  onAddBlockedPackage,
  onUpdateSettings,
  onSaveSecrets,
  onAddMemory,
  onDeleteMemory,
}: {
  dashboard: DashboardState;
  backendUrl: string;
  isBackendOnline: boolean;
  onSaveBackendUrl: (url: string) => void;
  onTestGuard: (pkg: string, text: string, flagSecure?: boolean) => Promise<GuardResult>;
  onAddBlockedPackage: (pkg: string) => void;
  onUpdateSettings: (patch: {
    provider?: AiProvider;
    autonomy_mode?: AutonomyMode;
    wake_word_enabled?: boolean;
    call_screening_enabled?: boolean;
  }) => void;
  onSaveSecrets: (secrets: Partial<Record<SecretKeyName, string>>) => Promise<void>;
  onAddMemory: (category: string, fact: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}) {
  const [lastGuard, setLastGuard] = useState<GuardResult | null>(null);
  const [newPkg, setNewPkg] = useState('');
  const [urlDraft, setUrlDraft] = useState(backendUrl);

  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [twilioSid, setTwilioSid] = useState('');
  const [twilioToken, setTwilioToken] = useState('');
  const [twilioPhone, setTwilioPhone] = useState('');
  const [vaultBanner, setVaultBanner] = useState<string | null>(null);

  const [memCat, setMemCat] = useState('Preference');
  const [memFact, setMemFact] = useState('');

  const secretsStatus = dashboard.secrets_status;
  const memories = dashboard.memories || [];

  const runTest = async (pkg: string, text: string, flagSecure = false) => {
    const res = await onTestGuard(pkg, text, flagSecure);
    setLastGuard(res);
  };

  const handleSaveVault = async () => {
    const payload: Partial<Record<SecretKeyName, string>> = {};
    if (geminiKey.trim()) payload.GEMINI_API_KEY = geminiKey.trim();
    if (openaiKey.trim()) payload.OPENAI_API_KEY = openaiKey.trim();
    if (twilioSid.trim()) payload.TWILIO_ACCOUNT_SID = twilioSid.trim();
    if (twilioToken.trim()) payload.TWILIO_AUTH_TOKEN = twilioToken.trim();
    if (twilioPhone.trim()) payload.TWILIO_PHONE_NUMBER = twilioPhone.trim();

    if (Object.keys(payload).length === 0) {
      setVaultBanner('Enter at least one API key or Twilio credential to encrypt & store.');
      return;
    }
    try {
      await onSaveSecrets(payload);
      setGeminiKey('');
      setOpenaiKey('');
      setTwilioSid('');
      setTwilioToken('');
      setTwilioPhone('');
      setVaultBanner('Credentials encrypted with Fernet AES-128-CBC + HMAC-SHA256 in SQLite vault.');
    } catch (err) {
      setVaultBanner(err instanceof Error ? err.message : 'Failed to save credentials.');
    }
  };

  return (
    <View style={styles.root}>
      <HairlineCard accentColor={`${Colors.emerald}55`} style={styles.shieldHero}>
        <View style={styles.shieldHeader}>
          <View style={styles.shieldIcon}>
            <Ionicons name="shield-checkmark" size={22} color={Colors.emerald} />
          </View>
          <View style={styles.shieldInfo}>
            <Text style={styles.shieldTitle}>Zero-Trust Financial Enclave</Text>
            <Text style={styles.shieldSub}>
              PhonePe, Google Pay, Paytm, banking apps, FLAG_SECURE screens, and OTP tokens are permanently isolated from the AI agent.
            </Text>
          </View>
        </View>

        <Text style={styles.subHeader}>INTERACTIVE GUARD VERIFICATION</Text>
        <View style={styles.testGrid}>
          <TouchableOpacity style={styles.testBtn} onPress={() => runTest('com.phonepe.app', 'Read balance')}>
            <Text style={styles.testBtnText}>Test PhonePe Lock</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.testBtn}
            onPress={() => runTest('com.google.android.apps.nbu.paisa.user', 'Send money via GPay')}
          >
            <Text style={styles.testBtnText}>Test GPay Lock</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.testBtn}
            onPress={() => runTest('', 'Your OTP is 847291 for transfer to arjun@okaxis')}
          >
            <Text style={styles.testBtnText}>Test OTP Scrub</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.testBtn}
            onPress={() => runTest('com.whatsapp', 'Open password prompt', true)}
          >
            <Text style={styles.testBtnText}>Test FLAG_SECURE</Text>
          </TouchableOpacity>
        </View>

        {lastGuard ? (
          <View
            style={[
              styles.guardResultBox,
              {
                borderColor: lastGuard.allowed ? `${Colors.cyan}55` : `${Colors.rose}66`,
                backgroundColor: lastGuard.allowed ? Colors.cyanSoft : Colors.roseSoft,
              },
            ]}
          >
            <StatusPill label={lastGuard.risk_level.toUpperCase()} tone={lastGuard.allowed ? 'cyan' : 'rose'} />
            <Text style={styles.guardReason}>{lastGuard.reason}</Text>
            {lastGuard.sanitized_text ? (
              <Text style={styles.sanitizedPreview}>Output: {lastGuard.sanitized_text}</Text>
            ) : null}
          </View>
        ) : null}
      </HairlineCard>

      <SectionHeader title="Encrypted API Key Vault" badge="AES / FERNET" />
      <HairlineCard accentColor={`${Colors.indigo}44`} style={styles.policyCard}>
        <Text style={styles.shieldSub}>
          Paste live keys below to unlock real Gemini / OpenAI Whisper voice intelligence and Twilio VoIP call handling. Keys are encrypted at rest in SQLite and never returned in plaintext.
        </Text>

        {(
          [
            {
              key: 'GEMINI_API_KEY' as const,
              label: 'Gemini API Key',
              value: geminiKey,
              setter: setGeminiKey,
              placeholder: 'AIza...',
            },
            {
              key: 'OPENAI_API_KEY' as const,
              label: 'OpenAI API Key (GPT + Whisper)',
              value: openaiKey,
              setter: setOpenaiKey,
              placeholder: 'sk-...',
            },
            {
              key: 'TWILIO_ACCOUNT_SID' as const,
              label: 'Twilio Account SID',
              value: twilioSid,
              setter: setTwilioSid,
              placeholder: 'AC...',
            },
            {
              key: 'TWILIO_AUTH_TOKEN' as const,
              label: 'Twilio Auth Token',
              value: twilioToken,
              setter: setTwilioToken,
              placeholder: 'Auth token...',
            },
            {
              key: 'TWILIO_PHONE_NUMBER' as const,
              label: 'Twilio Virtual Number',
              value: twilioPhone,
              setter: setTwilioPhone,
              placeholder: '+1...',
            },
          ] as const
        ).map((field) => {
          const status = secretsStatus?.[field.key];
          return (
            <View key={field.key} style={styles.secretField}>
              <View style={styles.secretLabelRow}>
                <Text style={styles.fieldLabel}>{field.label}</Text>
                <StatusPill
                  label={status?.configured ? `LOCKED (${status.masked})` : 'NOT SET'}
                  tone={status?.configured ? 'emerald' : 'neutral'}
                  dot={false}
                />
              </View>
              <TextInput
                value={field.value}
                onChangeText={field.setter}
                placeholder={status?.configured ? 'Enter new key to rotate...' : field.placeholder}
                placeholderTextColor={Colors.textMuted}
                secureTextEntry={field.key !== 'TWILIO_PHONE_NUMBER'}
                autoCapitalize="none"
                style={styles.input}
              />
            </View>
          );
        })}

        {vaultBanner ? <Text style={styles.vaultBanner}>{vaultBanner}</Text> : null}

        <TouchableOpacity style={styles.primaryVaultBtn} onPress={handleSaveVault} activeOpacity={0.85}>
          <Ionicons name="key-outline" size={16} color="#FFFFFF" />
          <Text style={styles.primaryVaultBtnText}>Encrypt & Save Keys to Vault</Text>
        </TouchableOpacity>
      </HairlineCard>

      <SectionHeader title="Encrypted Personal Memory" badge={String(memories.length)} />
      <HairlineCard style={styles.policyCard}>
        <View style={styles.inlineForm}>
          <TextInput
            value={memCat}
            onChangeText={setMemCat}
            placeholder="Tag"
            placeholderTextColor={Colors.textMuted}
            style={[styles.input, { maxWidth: 96 }]}
          />
          <TextInput
            value={memFact}
            onChangeText={setMemFact}
            placeholder="Add rule (e.g. Never schedule calls before 11 AM)"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={async () => {
              if (!memFact.trim()) return;
              await onAddMemory(memCat.trim() || 'Preference', memFact.trim());
              setMemFact('');
            }}
          >
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.pkgList}>
          {memories.map((mem) => (
            <View key={mem.id} style={styles.memRow}>
              <View style={styles.memTextWrap}>
                <StatusPill label={mem.category} tone="cyan" dot={false} />
                <Text style={styles.memFact}>{mem.fact}</Text>
              </View>
              <TouchableOpacity onPress={() => onDeleteMemory(mem.id)} activeOpacity={0.7}>
                <Ionicons name="trash-outline" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </HairlineCard>

      <SectionHeader title="AI Engine & Autonomy Policy" />
      <HairlineCard style={styles.policyCard}>
        <Text style={styles.fieldLabel}>MODEL PROVIDER</Text>
        <View style={styles.segmentRow}>
          {(['demo', 'gemini', 'openai'] as AiProvider[]).map((p) => {
            const active = dashboard.agent.provider === p;
            return (
              <TouchableOpacity
                key={p}
                onPress={() => onUpdateSettings({ provider: p })}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {p.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>EXECUTION AUTONOMY</Text>
        <View style={styles.segmentRow}>
          {(
            [
              { key: 'brief_only', label: 'Brief Only' },
              { key: 'confirm_outbound', label: 'Confirm Outbound' },
              { key: 'auto_low_risk', label: 'Auto Low-Risk' },
            ] as const
          ).map((item) => {
            const active = dashboard.agent.autonomy_mode === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => onUpdateSettings({ autonomy_mode: item.key })}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.switchRow}>
          <View>
            <Text style={styles.switchTitle}>Hands-Free Wake Word ("Hey Aegis")</Text>
            <Text style={styles.switchSub}>Low-power on-device acoustic trigger</Text>
          </View>
          <Switch
            value={dashboard.agent.wake_word_enabled}
            onValueChange={(v) => onUpdateSettings({ wake_word_enabled: v })}
            trackColor={{ false: Colors.borderStrong, true: Colors.indigo }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.switchRow}>
          <View>
            <Text style={styles.switchTitle}>VoIP Call Screening Shield</Text>
            <Text style={styles.switchSub}>Auto-answer & transcribe unknown callers</Text>
          </View>
          <Switch
            value={dashboard.agent.call_screening_enabled}
            onValueChange={(v) => onUpdateSettings({ call_screening_enabled: v })}
            trackColor={{ false: Colors.borderStrong, true: Colors.emerald }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
          BACKEND ORCHESTRATOR URL ({isBackendOnline ? 'CONNECTED' : 'LOCAL FALLBACK'})
        </Text>
        <View style={styles.inlineForm}>
          <TextInput
            value={urlDraft}
            onChangeText={setUrlDraft}
            placeholder="http://192.168.1.10:8000"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
            autoCapitalize="none"
          />
          <TouchableOpacity style={styles.saveBtn} onPress={() => onSaveBackendUrl(urlDraft)}>
            <Text style={styles.saveBtnText}>Sync</Text>
          </TouchableOpacity>
        </View>
      </HairlineCard>

      <SectionHeader title="Locked App Packages" badge={String(dashboard.blocked_packages.length)} />
      <HairlineCard style={styles.policyCard}>
        <View style={styles.inlineForm}>
          <TextInput
            value={newPkg}
            onChangeText={setNewPkg}
            placeholder="Add Android package (e.g. com.groww.app)"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => {
              if (!newPkg.trim()) return;
              onAddBlockedPackage(newPkg.trim());
              setNewPkg('');
            }}
          >
            <Text style={styles.saveBtnText}>Lock</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.pkgList}>
          {dashboard.blocked_packages.slice(0, 8).map((pkg) => (
            <View key={pkg.package_name} style={styles.pkgRow}>
              <View style={styles.pkgLeft}>
                <Ionicons
                  name={pkg.immutable ? 'lock-closed' : 'shield-outline'}
                  size={14}
                  color={pkg.immutable ? Colors.rose : Colors.amber}
                />
                <View>
                  <Text style={styles.pkgName}>{pkg.name}</Text>
                  <Text style={styles.pkgId}>{pkg.package_name}</Text>
                </View>
              </View>
              <StatusPill
                label={pkg.immutable ? 'Immutable' : 'Custom'}
                tone={pkg.immutable ? 'rose' : 'amber'}
                dot={false}
              />
            </View>
          ))}
        </View>
      </HairlineCard>

      <SectionHeader title="Security Audit Trail" badge={String(dashboard.audit_logs.length)} />
      <View style={styles.stack}>
        {dashboard.audit_logs.slice(0, 8).map((log) => (
          <HairlineCard key={log.id} style={styles.logCard}>
            <View style={styles.logTop}>
              <Text style={styles.logEvent}>{log.event}</Text>
              <StatusPill
                label={log.outcome}
                tone={log.outcome === 'BLOCKED' ? 'rose' : log.outcome === 'SANITIZED' ? 'cyan' : 'emerald'}
                dot={false}
              />
            </View>
            <Text style={styles.logTarget}>
              {log.target} · {log.timestamp}
            </Text>
            <Text style={styles.logDetail}>{log.detail}</Text>
          </HairlineCard>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.sm,
    paddingBottom: 28,
  },
  shieldHero: {
    gap: 12,
  },
  shieldHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  shieldIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldInfo: {
    flex: 1,
  },
  shieldTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  shieldSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 3,
  },
  subHeader: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.textMuted,
  },
  testGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  testBtn: {
    width: '48%',
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  testBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  guardResultBox: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    gap: 6,
    alignItems: 'flex-start',
  },
  guardReason: {
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  sanitizedPreview: {
    fontSize: 12,
    color: Colors.cyan,
    fontWeight: '600',
  },
  policyCard: {
    gap: 10,
  },
  secretField: {
    gap: 6,
  },
  secretLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vaultBanner: {
    fontSize: 12,
    color: Colors.cyan,
    lineHeight: 17,
  },
  primaryVaultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.indigo,
    borderRadius: Radius.md,
    paddingVertical: 11,
    marginTop: 4,
  },
  primaryVaultBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: Colors.textMuted,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Colors.indigoSoft,
    borderColor: Colors.indigo,
  },
  segmentText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    color: Colors.textPrimary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  switchSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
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
  saveBtn: {
    backgroundColor: Colors.indigo,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
  },
  saveBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pkgList: {
    gap: 8,
    marginTop: 4,
  },
  memRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  memTextWrap: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 5,
  },
  memFact: {
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  pkgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  pkgLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pkgName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  pkgId: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  stack: {
    gap: Spacing.sm,
  },
  logCard: {
    gap: 4,
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logEvent: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  logTarget: {
    fontSize: 11,
    color: Colors.cyan,
  },
  logDetail: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
});
