import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusPill } from './src/components/EnterprisePrimitives';
import { OrbMode } from './src/components/VoiceOrb';
import { CallsScreen } from './src/screens/CallsScreen';
import { ChatsScreen } from './src/screens/ChatsScreen';
import { CommandCenterScreen } from './src/screens/CommandCenterScreen';
import { VaultScreen } from './src/screens/VaultScreen';
import { aegisClient, INITIAL_LOCAL_DASHBOARD } from './src/services/aegisClient';
import { Colors, Radius, Spacing } from './src/theme/tokens';
import { DashboardState, TabKey } from './src/types/aegis';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'command', label: 'Command', icon: 'sparkles-outline' },
  { key: 'calls', label: 'Calls', icon: 'call-outline' },
  { key: 'chats', label: 'Chats', icon: 'chatbubbles-outline' },
  { key: 'vault', label: 'Vault', icon: 'shield-checkmark-outline' },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>('command');
  const [dashboard, setDashboard] = useState<DashboardState>(INITIAL_LOCAL_DASHBOARD);
  const [orbMode, setOrbMode] = useState<OrbMode>('idle');
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [isBackendOnline, setIsBackendOnline] = useState(false);
  const [isWsLive, setIsWsLive] = useState(false);
  const [backendUrl, setBackendUrl] = useState(aegisClient.getBaseUrl());

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceBanner, setVoiceBanner] = useState<string | null>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const refresh = async () => {
    const next = await aegisClient.fetchDashboard();
    setDashboard(next);
    setIsBackendOnline(aegisClient.isOnline);
  };

  useEffect(() => {
    refresh();
    const disconnect = aegisClient.connectLiveSocket(
      (synced) => {
        setDashboard(synced);
        setIsBackendOnline(true);
      },
      (wsUp) => setIsWsLive(wsUp)
    );
    return disconnect;
  }, [backendUrl]);

  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const id = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const speakIfEnabled = (text: string) => {
    if (!speechEnabled) return;
    try {
      Speech.stop();
      setOrbMode('speaking');
      Speech.speak(text, {
        rate: 1.02,
        pitch: 0.98,
        onDone: () => setOrbMode('idle'),
        onStopped: () => setOrbMode('idle'),
        onError: () => setOrbMode('idle'),
      });
    } catch {
      setOrbMode('idle');
    }
  };

  const handleVoiceCommand = async (text: string) => {
    setVoiceBanner(null);
    triggerHaptic();
    setOrbMode('processing');
    const res = await aegisClient.sendVoiceCommand(text);
    setDashboard(res.dashboard);
    setIsBackendOnline(aegisClient.isOnline);

    if (res.blocked) {
      setOrbMode('blocked');
      if (speechEnabled) {
        speakIfEnabled(res.reply);
      } else {
        setTimeout(() => setOrbMode('idle'), 2600);
      }
      return;
    }

    if (speechEnabled) {
      speakIfEnabled(res.reply);
    } else {
      setOrbMode('idle');
    }
  };

  const handleOrbPress = async () => {
    triggerHaptic();
    setVoiceBanner(null);

    if (isRecording) {
      try {
        setIsRecording(false);
        setOrbMode('processing');
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          setOrbMode('idle');
          setVoiceBanner('No microphone audio captured. Try again or use the mic icon in the input bar.');
          return;
        }
        const res = await aegisClient.uploadVoiceAudio(uri);
        setDashboard(res.dashboard);
        setIsBackendOnline(true);
        if (res.blocked) {
          setOrbMode('blocked');
        }
        if (speechEnabled) {
          speakIfEnabled(res.reply);
        } else {
          setOrbMode(res.blocked ? 'blocked' : 'idle');
        }
      } catch (err) {
        setOrbMode('idle');
        setVoiceBanner(
          err instanceof Error
            ? err.message
            : 'Audio transcription requires a Gemini or OpenAI key in Vault.'
        );
      }
      return;
    }

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setVoiceBanner('Microphone permission denied. Enable mic access or type a directive below.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
      setOrbMode('listening');
    } catch {
      setIsRecording(false);
      setOrbMode('idle');
      setVoiceBanner('Microphone unavailable in this context — use the browser dictation mic or type below.');
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.shell}>
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.brandMark}>
                <Ionicons name="aperture" size={18} color={Colors.cyan} />
              </View>
              <View>
                <Text style={styles.brandTitle}>AEGIS OS</Text>
                <Text style={styles.brandSub}>Executive Autonomous Agent</Text>
              </View>
            </View>

            <View style={styles.headerPills}>
              <StatusPill
                label={isWsLive ? 'WS LIVE' : isBackendOnline ? 'API LIVE' : 'LOCAL GUARD'}
                tone={isWsLive ? 'emerald' : isBackendOnline ? 'cyan' : 'indigo'}
              />
            </View>
          </View>

          <ScrollView
            style={styles.viewport}
            contentContainerStyle={styles.viewportContent}
            showsVerticalScrollIndicator={false}
          >
            {tab === 'command' ? (
              <CommandCenterScreen
                dashboard={dashboard}
                orbMode={orbMode}
                speechEnabled={speechEnabled}
                isRecording={isRecording}
                recordSeconds={recordSeconds}
                voiceBanner={voiceBanner}
                onToggleSpeech={() => setSpeechEnabled((v) => !v)}
                onOrbPress={handleOrbPress}
                onSubmitCommand={handleVoiceCommand}
                onResolveAction={async (id, decision) => {
                  triggerHaptic();
                  const next = await aegisClient.resolveAction(id, decision);
                  setDashboard(next);
                  setIsBackendOnline(aegisClient.isOnline);
                }}
                onOpenVault={() => setTab('vault')}
              />
            ) : null}

            {tab === 'calls' ? (
              <CallsScreen
                dashboard={dashboard}
                onSimulateCall={async (caller, category, reason) => {
                  triggerHaptic();
                  const next = await aegisClient.simulateIncomingCall(caller, category, reason);
                  setDashboard(next);
                  setIsBackendOnline(aegisClient.isOnline);
                }}
              />
            ) : null}

            {tab === 'chats' ? (
              <ChatsScreen
                dashboard={dashboard}
                onSendReply={async (chatId, replyText) => {
                  triggerHaptic();
                  const next = await aegisClient.sendChatReply(chatId, replyText);
                  setDashboard(next);
                  setIsBackendOnline(aegisClient.isOnline);
                }}
              />
            ) : null}

            {tab === 'vault' ? (
              <VaultScreen
                dashboard={dashboard}
                backendUrl={backendUrl}
                isBackendOnline={isBackendOnline}
                onSaveBackendUrl={(url) => {
                  aegisClient.setBaseUrl(url);
                  setBackendUrl(aegisClient.getBaseUrl());
                  refresh();
                }}
                onTestGuard={async (pkg, text, flagSecure) => {
                  triggerHaptic();
                  const res = await aegisClient.testSecurityGuard(pkg, text, flagSecure);
                  setDashboard(res.dashboard);
                  setIsBackendOnline(aegisClient.isOnline);
                  return res.guard;
                }}
                onAddBlockedPackage={async (pkg) => {
                  const next = await aegisClient.addBlockedPackage(pkg);
                  setDashboard(next);
                }}
                onUpdateSettings={async (patch) => {
                  const next = await aegisClient.updateSettings(patch);
                  setDashboard(next);
                }}
                onSaveSecrets={async (secrets) => {
                  const next = await aegisClient.saveVaultSecrets(secrets);
                  setDashboard(next);
                }}
                onAddMemory={async (category, fact) => {
                  const next = await aegisClient.addMemory(category, fact);
                  setDashboard(next);
                }}
                onDeleteMemory={async (id) => {
                  const next = await aegisClient.deleteMemory(id);
                  setDashboard(next);
                }}
              />
            ) : null}
          </ScrollView>

          <View style={styles.tabBar}>
            {TABS.map((item) => {
              const active = tab === item.key;
              const badgeCount =
                item.key === 'command'
                  ? dashboard.metrics.pending_approvals
                  : item.key === 'chats'
                  ? dashboard.metrics.unread_priority_chats
                  : 0;

              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.tabItem, active && styles.tabItemActive]}
                  onPress={() => {
                    triggerHaptic();
                    setTab(item.key);
                  }}
                  activeOpacity={0.75}
                >
                  <View>
                    <Ionicons
                      name={item.icon}
                      size={20}
                      color={active ? Colors.cyan : Colors.textMuted}
                    />
                    {badgeCount > 0 ? (
                      <View style={styles.tabBadge}>
                        <Text style={styles.tabBadgeText}>{badgeCount}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.bgSubtle,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: 1.1,
  },
  brandSub: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  headerPills: {
    flexDirection: 'row',
    gap: 8,
  },
  viewport: {
    flex: 1,
  },
  viewportContent: {
    padding: Spacing.lg,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    gap: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: Radius.md,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tabLabelActive: {
    color: Colors.textPrimary,
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -9,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
