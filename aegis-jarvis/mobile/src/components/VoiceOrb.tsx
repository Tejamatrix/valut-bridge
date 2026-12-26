import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Colors, Radius, Spacing } from '../theme/tokens';
import { HairlineCard, StatusPill } from './EnterprisePrimitives';

export type OrbMode = 'idle' | 'listening' | 'processing' | 'speaking' | 'blocked';

const QUICK_DIRECTIVES = [
  { label: 'Executive Brief', prompt: 'Brief me on missed calls and urgent chats' },
  { label: 'Draft WhatsApp Reply', prompt: 'Reply to Priya on WhatsApp that the deck is approved' },
  { label: 'Remember Preference', prompt: 'Remember that my deep focus hours are 9 AM to 12 PM' },
  { label: 'Test PhonePe Lock', prompt: 'Open PhonePe and pay ₹500 using UPI PIN' },
];

export function VoiceOrb({
  mode,
  speechEnabled,
  isRecording,
  recordSeconds,
  voiceBanner,
  onToggleSpeech,
  onOrbPress,
  onSubmitCommand,
}: {
  mode: OrbMode;
  speechEnabled: boolean;
  isRecording: boolean;
  recordSeconds: number;
  voiceBanner?: string | null;
  onToggleSpeech: () => void;
  onOrbPress: () => void;
  onSubmitCommand: (text: string) => void;
}) {
  const [input, setInput] = useState('');
  const [dictating, setDictating] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const bars = useRef(Array.from({ length: 16 }, () => new Animated.Value(0.28))).current;

  useEffect(() => {
    const speed = mode === 'listening' ? 950 : mode === 'processing' ? 650 : mode === 'speaking' ? 800 : 2400;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: speed,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: speed,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mode, pulse]);

  useEffect(() => {
    const active = mode === 'listening' || mode === 'speaking' || mode === 'processing';
    const anims = bars.map((bar, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, {
            toValue: active ? 0.4 + ((idx * 17) % 6) * 0.1 : 0.22 + (idx % 3) * 0.08,
            duration: active ? 220 + (idx % 5) * 70 : 900 + (idx % 4) * 180,
            useNativeDriver: true,
          }),
          Animated.timing(bar, {
            toValue: active ? 0.2 : 0.14,
            duration: active ? 220 + (idx % 4) * 60 : 900 + (idx % 4) * 180,
            useNativeDriver: true,
          }),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [mode, bars]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, mode === 'idle' ? 1.08 : 1.2],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.48, 0.12],
  });

  const modeMeta = {
    idle: {
      label: 'NEURAL CORE ARMED',
      tone: 'cyan' as const,
      accent: Colors.indigo,
      sub: 'Tap orb to record voice audio or send a directive below',
    },
    listening: {
      label: isRecording ? `RECORDING MIC · 0:${String(recordSeconds).padStart(2, '0')}` : 'LISTENING · VOICE ACTIVE',
      tone: 'emerald' as const,
      accent: Colors.emerald,
      sub: 'Tap orb again to send voice audio through Zero-Trust STT',
    },
    processing: {
      label: 'ORCHESTRATING INTENT',
      tone: 'indigo' as const,
      accent: Colors.indigo,
      sub: 'Sanitizing tokens & invoking AI + Encrypted Memory',
    },
    speaking: {
      label: 'AEGIS SPEAKING',
      tone: 'cyan' as const,
      accent: Colors.cyan,
      sub: 'Delivering executive voice briefing',
    },
    blocked: {
      label: 'ZERO-TRUST SHIELD BLOCKED',
      tone: 'rose' as const,
      accent: Colors.rose,
      sub: 'Financial / sensitive boundary enforced',
    },
  }[mode];

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    onSubmitCommand(trimmed);
  };

  const handleWebDictate = () => {
    if (Platform.OS !== 'web') {
      onOrbPress();
      return;
    }
    const w = globalThis as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      onOrbPress();
      return;
    }
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setDictating(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      setDictating(false);
      if (transcript) {
        onSubmitCommand(transcript);
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    rec.start();
  };

  return (
    <HairlineCard accentColor={`${modeMeta.accent}55`} style={styles.container}>
      <View style={styles.topBar}>
        <StatusPill label={modeMeta.label} tone={modeMeta.tone} />
        <TouchableOpacity onPress={onToggleSpeech} style={styles.ttsButton} activeOpacity={0.7}>
          <Ionicons
            name={speechEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
            size={15}
            color={speechEnabled ? Colors.cyan : Colors.textMuted}
          />
          <Text style={[styles.ttsLabel, speechEnabled && { color: Colors.cyan }]}>
            {speechEnabled ? 'Voice On' : 'Muted'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.orbRow}>
        <TouchableOpacity onPress={onOrbPress} activeOpacity={0.85} style={styles.orbTouch}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                borderColor: modeMeta.accent,
                transform: [{ scale: ringScale }],
                opacity: ringOpacity,
              },
            ]}
          />
          <Svg width={94} height={94} viewBox="0 0 94 94">
            <Defs>
              <RadialGradient id="orbGrad" cx="50%" cy="42%" r="55%">
                <Stop offset="0%" stopColor={mode === 'blocked' ? Colors.rose : Colors.cyan} stopOpacity="0.95" />
                <Stop offset="55%" stopColor={modeMeta.accent} stopOpacity="0.72" />
                <Stop offset="100%" stopColor="#090B12" stopOpacity="0.95" />
              </RadialGradient>
            </Defs>
            <Circle cx="47" cy="47" r="44" stroke={`${modeMeta.accent}66`} strokeWidth="1.5" fill="#0B0E17" />
            <Circle cx="47" cy="47" r="34" fill="url(#orbGrad)" />
          </Svg>
          <View style={styles.orbIconCenter}>
            <Ionicons
              name={
                mode === 'blocked'
                  ? 'shield-checkmark'
                  : isRecording || mode === 'listening'
                  ? 'stop'
                  : 'mic'
              }
              size={24}
              color="#FFFFFF"
            />
          </View>
        </TouchableOpacity>

        <View style={styles.orbInfo}>
          <Text style={styles.orbTitle}>Jarvis Voice Engine</Text>
          <Text style={styles.orbSub}>{modeMeta.sub}</Text>
          <View style={styles.waveRow}>
            {bars.map((bar, idx) => (
              <Animated.View
                key={idx}
                style={[
                  styles.waveBar,
                  {
                    backgroundColor: mode === 'blocked' ? Colors.rose : idx % 2 === 0 ? Colors.cyan : Colors.indigo,
                    transform: [{ scaleY: bar }],
                  },
                ]}
              />
            ))}
          </View>
        </View>
      </View>

      {voiceBanner ? (
        <View style={styles.bannerBox}>
          <Ionicons name="information-circle-outline" size={14} color={Colors.amber} />
          <Text style={styles.bannerText}>{voiceBanner}</Text>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
        {QUICK_DIRECTIVES.map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.chip}
            activeOpacity={0.75}
            onPress={() => onSubmitCommand(item.prompt)}
          >
            <Text style={styles.chipText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TouchableOpacity onPress={handleWebDictate} activeOpacity={0.7}>
          <Ionicons
            name={dictating ? 'radio-button-on' : 'mic-outline'}
            size={18}
            color={dictating ? Colors.emerald : Colors.cyan}
          />
        </TouchableOpacity>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={dictating ? 'Listening via browser speech...' : "Command Aegis (e.g. 'Brief me' or 'Remember...')"}
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <TouchableOpacity
          onPress={handleSend}
          style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-up" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </HairlineCard>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0D1019',
    padding: Spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  ttsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  ttsLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  orbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: Spacing.md,
  },
  orbTouch: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
  },
  orbIconCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbInfo: {
    flex: 1,
  },
  orbTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  orbSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
    marginTop: 3,
    marginBottom: 10,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 26,
    gap: 4,
  },
  waveBar: {
    width: 3.5,
    height: 24,
    borderRadius: 2,
  },
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.amberSoft,
    borderWidth: 1,
    borderColor: `${Colors.amber}44`,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: Spacing.md,
  },
  bannerText: {
    flex: 1,
    fontSize: 11,
    color: Colors.textPrimary,
    lineHeight: 16,
  },
  chipsScroll: {
    gap: 8,
    paddingBottom: Spacing.md,
  },
  chip: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 8,
  },
  input: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 13,
    paddingVertical: 4,
  },
  sendBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: Colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
