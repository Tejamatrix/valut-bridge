export interface BotProfile {
  id: string;
  username: string;
  discriminator: string;
  tag: string;
  avatarUrl: string | null;
  status: 'online' | 'offline' | 'connecting' | 'error';
  ping: number;
  guildCount: number;
  isUserAccount?: boolean;
}

export interface VoiceChannelData {
  id: string;
  name: string;
  type: 'voice' | 'stage';
  userLimit: number;
  currentUsers: number;
}

export interface GuildData {
  id: string;
  name: string;
  iconUrl: string | null;
  channels: VoiceChannelData[];
  memberCount?: number;
}

export interface VoiceStateInfo {
  isConnected: boolean;
  status: string;
  guildId: string | null;
  guildName: string | null;
  channelId: string | null;
  channelName: string | null;
  selfMute: boolean;
  selfDeaf: boolean;
  ping: number;
  daveEnabled: boolean;
  daveProtocolVersion: number;
  playerStatus: string;
  errorMessage: string | null;
}

export interface StreamStats {
  bytesReceived: number;
  packetsReceived: number;
  packetsDispatched: number;
  silencePacketsDispatched: number;
  bufferQueueSize: number;
  isTransmitting: boolean;
  sampleRate: number;
  channels: number;
  bitrateKbps: number;
}

export type SpeakMode = 'ptt' | 'toggle';

export type VoiceFxMode = 'off' | 'chipmunk' | 'autotune';
export type AutotuneScale = 'minor' | 'major' | 'chromatic';

export interface VoiceFxConfig {
  mode: VoiceFxMode;
  chipmunkPitch: number;     // 1.35 to 2.40 (default 1.85x beep-chipmunk)
  autotuneScale: AutotuneScale;
  autotuneSnap: number;      // 0.3 to 1.0 (default 0.95 hard snap)
  autotuneLoudBoost: number; // 1.0 to 2.0 (default 1.45 extra vocal drive)
}

export interface GodXParams {
  gain: number;      // 1 to 500
  echo: number;      // 0 to 1 (0% to 100%)
  reverb: number;    // 0 to 1 (0% to 100%)
  talkset: number;   // 0 to 1 (0% to 100%)
  dominance: number; // 0 to 1 (0% to 100%)
  boost: number;     // 0 to 1 (0% to 100%)
  punch: number;     // 0 to 1 (0% to 100%)
  wide: number;      // 0 to 1 (0% to 100%)
  gate: number;      // 0 to 1 (0% to 100%)
}

export interface TestBeepState {
  active: boolean;
  freq: number;
  wave: 'square' | 'sine' | 'dual' | 'sawtooth';
  durationMs: number;
  gain: number;
}

export interface TestBeepOptions {
  freq?: number;
  wave?: 'square' | 'sine' | 'dual' | 'sawtooth';
  durationMs?: number;
  gain?: number;
}

export type BroadcastMode = 'group' | 'individual';

export type BikeExhaustStyle = 'superbike' | 'vtwin' | 'dirtbike' | 'racepipe';

export interface BikeExhaustConfig {
  active: boolean;
  mixWithMic: boolean;
  style: BikeExhaustStyle;
  targetRpm: number;   // 1200 to 14000
  volume: number;      // 0.1 to 2.0
  revving: boolean;
  shotsEnabled: boolean;
  shotNonce: number;
}

export type JetEngineStyle = 'airways' | 'afterburner' | 'fighter' | 'boeing' | 'scrape_screech';

export interface JetEngineConfig {
  active: boolean;
  mixWithMic: boolean;
  style: JetEngineStyle;
  throttle: number;    // 0.1 to 1.0 (10% to 100%)
  volume: number;      // 0.1 to 2.0 (up to 200%)
  afterburner: boolean;
  screechEnabled: boolean;
  boomNonce: number;
}

export interface AccountSummary {
  id: string;
  slot: number;
  profile: BotProfile;
  voiceState: VoiceStateInfo | null;
  isActive: boolean;
  isVoiceMerged: boolean;
}

export interface MultiAccountState {
  broadcastMode: BroadcastMode;
  activeAccountId: string | null;
  accounts: AccountSummary[];
  maxSlots: number;
}
