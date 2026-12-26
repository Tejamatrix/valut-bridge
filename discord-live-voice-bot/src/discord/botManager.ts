import { Client, Options } from 'discord.js-selfbot-v13';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { DiscordVoiceManager, VoiceStateInfo } from './voiceManager.js';
import {
  LiveAudioStreamer,
  TestBeepOptions,
  TestBeepState,
  StreamStats,
  createStudioOpusEncoder,
  encodePcmFrameToOpus,
  FRAME_SIZE_BYTES,
} from '../audio/audioStreamer.js';

export interface BotProfile {
  id: string;
  username: string;
  discriminator: string;
  tag: string;
  avatarUrl: string | null;
  status: 'online' | 'offline' | 'connecting' | 'error';
  ping: number;
  guildCount: number;
  isUserAccount: boolean;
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

export type BroadcastMode = 'group' | 'individual';

export interface AccountSession {
  id: string;
  slot: number;
  token: string;
  client: Client;
  streamer: LiveAudioStreamer;
  voiceManager: DiscordVoiceManager;
  profile: BotProfile;
  isVoiceMerged: boolean;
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

export class DiscordBotManager extends EventEmitter {
  public static readonly MAX_SLOTS = 5;

  private sessions: Map<string, AccountSession> = new Map();
  private activeAccountId: string | null = null;
  private broadcastMode: BroadcastMode = 'group';
  private currentOutputVolume: number = 3.0; // Default 3x overdrive (max 8x)
  private isSpeaking: boolean = false;
  private sharedOpusEncoder: any;
  private sharedScratchBuf: Buffer = Buffer.alloc(FRAME_SIZE_BYTES);
  private readonly sessionStorePath: string = path.resolve(process.cwd(), '.runtime_sessions.json');

  constructor() {
    super();
    this.sharedOpusEncoder = createStudioOpusEncoder();
  }

  private saveSessionsToDisk() {
    try {
      const list = Array.from(this.sessions.values())
        .filter((s) => s.profile.status === 'online' && Boolean(s.token))
        .sort((a, b) => a.slot - b.slot)
        .map((s) => ({ slot: s.slot, token: s.token }));
      fs.writeFileSync(this.sessionStorePath, JSON.stringify(list, null, 2), 'utf8');
    } catch (err: any) {
      console.warn('[AccountManager] Failed to persist sessions:', err?.message || err);
    }
  }

  public async restoreSavedSessions(): Promise<void> {
    try {
      if (!fs.existsSync(this.sessionStorePath)) return;
      const raw = fs.readFileSync(this.sessionStorePath, 'utf8');
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries) || entries.length === 0) return;

      console.log(`[AccountManager] Restoring ${entries.length} persisted account slot(s) from disk...`);
      for (const entry of entries) {
        if (!entry || typeof entry.token !== 'string' || !entry.token.trim()) continue;
        const slotNum = Number(entry.slot);
        try {
          await this.addAccount(entry.token, Number.isFinite(slotNum) ? slotNum : undefined);
        } catch (err: any) {
          console.warn(`[AccountManager] Could not restore Slot #${slotNum}:`, err?.message || err);
        }
      }
    } catch (err: any) {
      console.warn('[AccountManager] Failed reading persisted sessions:', err?.message || err);
    }
  }

  public getBroadcastMode(): BroadcastMode {
    return this.broadcastMode;
  }

  public setBroadcastMode(mode: BroadcastMode, targetAccountId?: string): MultiAccountState {
    const prevMode = this.broadcastMode;
    this.broadcastMode = mode;
    if (targetAccountId && this.sessions.has(targetAccountId)) {
      this.activeAccountId = targetAccountId;
    }
    if (mode === 'group') {
      for (const session of this.sessions.values()) {
        session.isVoiceMerged = true;
        if (this.isSpeaking && session.voiceManager?.isConnected()) {
          session.voiceManager.ensurePlaying();
          session.streamer.setSpeakingState(true);
        }
      }
    } else if (prevMode === 'group' && this.isSpeaking) {
      // Leaving group -> individual: silence non-active accounts cleanly without interrupting active
      const active = this.getActiveSession();
      for (const session of this.sessions.values()) {
        if (active && session.id === active.id) {
          session.voiceManager?.ensurePlaying();
          session.streamer.setSpeakingState(true);
        } else {
          session.streamer.setSpeakingState(false);
        }
      }
    }
    console.log(`[AccountManager] Broadcast mode switched to: ${mode.toUpperCase()} (Active target: ${this.activeAccountId || 'None'})`);
    this.emitAccountsChanged();
    return this.getMultiAccountState();
  }

  public setActiveAccount(accountId: string): MultiAccountState {
    if (this.sessions.has(accountId)) {
      const prevId = this.activeAccountId;
      this.activeAccountId = accountId;
      console.log(`[AccountManager] Active target account set to: ${this.sessions.get(accountId)?.profile.username} (${accountId})`);
      if (this.isSpeaking && this.broadcastMode === 'individual' && prevId !== accountId) {
        if (prevId && this.sessions.has(prevId)) {
          this.sessions.get(prevId)!.streamer.setSpeakingState(false);
        }
        const next = this.sessions.get(accountId)!;
        next.voiceManager?.ensurePlaying();
        next.streamer.setSpeakingState(true);
      }
      this.emitAccountsChanged();
    }
    return this.getMultiAccountState();
  }

  public getActiveSession(): AccountSession | null {
    if (this.activeAccountId && this.sessions.has(this.activeAccountId)) {
      return this.sessions.get(this.activeAccountId)!;
    }
    const first = this.sessions.values().next().value;
    return first || null;
  }

  public getSession(accountId: string): AccountSession | null {
    return this.sessions.get(accountId) || null;
  }

  public getSessions(): AccountSession[] {
    return Array.from(this.sessions.values()).sort((a, b) => a.slot - b.slot);
  }

  private findNextAvailableSlot(): number {
    const usedSlots = new Set(Array.from(this.sessions.values()).map((s) => s.slot));
    for (let slot = 1; slot <= DiscordBotManager.MAX_SLOTS; slot++) {
      if (!usedSlots.has(slot)) return slot;
    }
    return 1;
  }

  public async addAccount(token: string, targetSlot?: number): Promise<AccountSummary> {
    const slot = targetSlot && targetSlot >= 1 && targetSlot <= DiscordBotManager.MAX_SLOTS
      ? targetSlot
      : this.findNextAvailableSlot();

    // If an account is already occupying this specific slot, remove it first cleanly
    const existingInSlot = Array.from(this.sessions.values()).find((s) => s.slot === slot);
    if (existingInSlot) {
      await this.removeAccount(existingInSlot.id);
    }

    if (this.sessions.size >= DiscordBotManager.MAX_SLOTS) {
      throw new Error(`Maximum limit of ${DiscordBotManager.MAX_SLOTS} accounts reached. Please disconnect an account first.`);
    }

    let trimmed = token
      .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '') // Strip zero-width & non-breaking spaces from mobile copy-paste
      .trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('`') && trimmed.endsWith('`'))
    ) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    trimmed = trimmed.replace(/^(DISCORD_TOKEN=|TOKEN=|Authorization:\s*)/i, '').trim();

    if (!trimmed) {
      throw new Error('Discord token cannot be empty.');
    }

    const isBotToken = /^Bot\s+/i.test(trimmed);
    // Remove prefix & any accidental newlines/spaces inside pasted token
    let rawToken = trimmed.replace(/^(Bot|Bearer)\s+/i, '').replace(/\s+/g, '');
    const mfaMatch = rawToken.match(/(?:mfa\.[A-Za-z0-9_-]{20,}|[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{15,})/);
    if (mfaMatch) {
      rawToken = mfaMatch[0];
    }
    const tokenParts = rawToken.split('.');

    if (!rawToken.startsWith('mfa.') && tokenParts.length !== 3) {
      throw new Error(
        'Invalid token format (expected 3 dot-separated segments). Re-copy the full user token cleanly.'
      );
    }

    // Extract Discord user ID directly from token's base64 segment (bypasses Discord REST API 429 rate-limits on Render shared IPs!)
    let preliminaryUserId = '';
    if (tokenParts.length >= 2 && tokenParts[0]) {
      try {
        const decoded = Buffer.from(tokenParts[0], 'base64').toString('utf8').trim();
        if (/^\d{15,22}$/.test(decoded)) {
          preliminaryUserId = decoded;
        }
      } catch {}
    }

    if (preliminaryUserId && this.sessions.has(preliminaryUserId)) {
      const existing = this.sessions.get(preliminaryUserId)!;
      throw new Error(`Account "${existing.profile.username}" is already connected in Slot #${existing.slot}.`);
    }

    const sessionId = preliminaryUserId || `pending_${Date.now()}_${slot}`;
    console.log(`[AccountManager] Connecting Slot #${slot} directly via Discord Gateway (ID: ${preliminaryUserId || 'pending'})...`);

    // Create dedicated audio streamer and client for this account
    const streamer = new LiveAudioStreamer();
    streamer.setVolume(this.currentOutputVolume);
    const client = new (Client as any)({
      checkUpdate: false,
      autoRedeemNitro: false,
      // Never sleep silently for minutes on Render shared-IP 429 rate limits
      rejectOnRateLimit: (info: { timeout: number }) => info.timeout > 1500,
      restRequestTimeout: 8_000,
      retryLimit: 0,
      // Ready almost immediately after Discord Gateway handshake without stalling 3-15s on unavailable guilds
      waitGuildTimeout: 250,
      // Keep only caches needed for voice/channels/users; drop heavy message/presence/thread bloat on Render CPU
      makeCache: (Options as any).cacheWithLimits({
        MessageManager: 0,
        PresenceManager: 0,
        ReactionManager: 0,
        ReactionUserManager: 0,
        GuildBanManager: 0,
        GuildInviteManager: 0,
        GuildEmojiManager: 0,
        GuildStickerManager: 0,
        ThreadManager: 0,
        ThreadMemberManager: 0,
        GuildScheduledEventManager: 0,
        StageInstanceManager: 0,
      }),
    }) as Client;

    // WebSocketManager.connect() calls `GET /gateway` via REST before opening WSS.
    // On Render's shared IP Discord REST returns 429, stalling login inside RequestHandler.
    // Short-circuit `GET /gateway` to Discord's canonical gateway URL so WSS connects directly.
    const rest = (client as any).rest;
    if (rest && typeof rest.request === 'function') {
      const origRestRequest = rest.request.bind(rest);
      rest.request = (method: string, url: string, options: any) => {
        if (method === 'get' && url === '/gateway') {
          return Promise.resolve({ url: 'wss://gateway.discord.gg' });
        }
        return origRestRequest(method, url, options);
      };
    }

    let voiceManager: DiscordVoiceManager | null = null;

    const initialProfile: BotProfile = {
      id: sessionId,
      username: `Slot #${slot}`,
      discriminator: '0',
      tag: `Slot #${slot}`,
      avatarUrl: null,
      status: 'connecting',
      ping: 0,
      guildCount: 0,
      isUserAccount: !isBotToken,
    };

    const session: AccountSession = {
      id: sessionId,
      slot,
      token: rawToken,
      client,
      streamer,
      voiceManager: null as any,
      profile: initialProfile,
      isVoiceMerged: true,
    };

    let settled = false;
    let lastStage = 'init';
    let settleReady: (() => void) | null = null;
    let rejectReady: ((err: any) => void) | null = null;
    const readyPromise = new Promise<void>((resolve, reject) => {
      settleReady = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      rejectReady = (err: any) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
    });

    const onLoginDebug = (info: string) => {
      const firstLine = String(info || '').trim().split('\n')[0]?.slice(0, 120) || '';
      if (!firstLine) return;
      if (
        firstLine.includes('[CONNECT]') ||
        firstLine.includes('[CONNECTED]') ||
        firstLine.includes('Preparing') ||
        firstLine.includes('Spawning') ||
        firstLine.includes('Hit a 429') ||
        firstLine.includes('Shard') ||
        firstLine.includes('Identifying') ||
        firstLine.includes('Session')
      ) {
        lastStage = firstLine;
        console.log(`[AccountManager][Slot #${slot}] ${firstLine}`);
      }
    };
    const onShardError = (err: any, shardId: number) => {
      const msg = err?.message || String(err);
      lastStage = `shardError(${shardId}): ${msg}`;
      console.error(`[AccountManager][Slot #${slot}] Shard #${shardId} error:`, msg);
    };
    const onShardDisconnect = (event: any, shardId: number) => {
      const code = event?.code ?? 'unknown';
      const reason = event?.reason || '';
      lastStage = `shardDisconnect(${shardId}): code=${code} ${reason}`.trim();
      console.warn(`[AccountManager][Slot #${slot}] ${lastStage}`);
      if (!settled && rejectReady) {
        if (code === 4004) {
          rejectReady(new Error('TOKEN_INVALID (Gateway close code 4004)'));
        } else {
          rejectReady(new Error(`Discord Gateway closed connection (code ${code}${reason ? `: ${reason}` : ''})`));
        }
      }
    };
    const cleanupLoginListeners = () => {
      client.off('debug', onLoginDebug);
      client.off('shardError', onShardError);
      client.off('shardDisconnect', onShardDisconnect);
    };

    client.on('debug', onLoginDebug);
    client.on('shardError', onShardError);
    client.on('shardDisconnect', onShardDisconnect);

    const loginTimeout = setTimeout(() => {
      cleanupLoginListeners();
      if (rejectReady) {
        rejectReady(
          new Error(
            `Timed out waiting for Discord Gateway Ready (25s, stage: ${lastStage}). Please check your token or server network.`
          )
        );
      }
    }, 25_000);

    // Setup client events BEFORE readyPromise resolves
    client.on('ready', () => {
      clearTimeout(loginTimeout);
      cleanupLoginListeners();
      const actualId = client.user!.id;
      console.log(`[AccountManager][Slot #${slot}] Connected to Gateway as ${client.user?.tag} (ID: ${actualId})`);

      // Re-key session if ID changed from pending temp ID
      if (session.id !== actualId) {
        this.sessions.delete(session.id);
        session.id = actualId;
        this.sessions.set(actualId, session);
        if (this.activeAccountId === sessionId || !this.activeAccountId) {
          this.activeAccountId = actualId;
        }
      }

      voiceManager = new DiscordVoiceManager(client, streamer);
      session.voiceManager = voiceManager;

      voiceManager.on('voiceStateChange', (state) => {
        this.emit('voiceStateChange', { accountId: actualId, slot, state });
        this.emitAccountsChanged();
      });

      session.profile = {
        id: actualId,
        username: client.user!.username,
        discriminator: client.user!.discriminator || '0',
        tag: client.user!.tag || client.user!.username,
        avatarUrl: client.user!.displayAvatarURL({ dynamic: true, size: 128 }),
        status: 'online',
        ping: Math.round(client.ws?.ping || 0),
        guildCount: client.guilds.cache.size,
        isUserAccount: !client.user!.bot,
      };

      this.emitAccountsChanged();
      this.emit('accountReady', this.getAccountSummary(session));
      if (settleReady) settleReady();
    });

    client.on('error', (err: any) => {
      clearTimeout(loginTimeout);
      cleanupLoginListeners();
      console.error(`[AccountManager][Slot #${slot}] Gateway Error:`, err.message);
      session.profile.status = 'error';
      this.emitAccountsChanged();
      this.emit('accountError', { accountId: session.id, slot, error: err.message });
      if (rejectReady) rejectReady(err);
    });

    client.on('invalidated', () => {
      clearTimeout(loginTimeout);
      cleanupLoginListeners();
      console.warn(`[AccountManager][Slot #${slot}] Session invalidated.`);
      session.profile.status = 'offline';
      this.emitAccountsChanged();
      if (rejectReady) rejectReady(new Error('Discord session invalidated (invalid or expired token).'));
    });

    // streamer beep forwarder
    streamer.on('beep_state', (beepState) => {
      this.emit('beep_state', beepState);
    });

    this.sessions.set(sessionId, session);

    // If no active account is selected, make this one active
    if (!this.activeAccountId) {
      this.activeAccountId = sessionId;
    }

    try {
      await Promise.all([client.login(rawToken), readyPromise]);
      clearTimeout(loginTimeout);
      // Ensure voiceManager is initialized
      if (!session.voiceManager) {
        session.voiceManager = new DiscordVoiceManager(client, streamer);
      }
      this.saveSessionsToDisk();
      this.emitAccountsChanged();
      return this.getAccountSummary(session);
    } catch (err: any) {
      settled = true;
      clearTimeout(loginTimeout);
      cleanupLoginListeners();
      this.sessions.delete(session.id);
      if (this.activeAccountId === session.id) {
        const remaining = this.sessions.values().next().value;
        this.activeAccountId = remaining ? remaining.id : null;
      }
      try {
        client.destroy();
        streamer.destroy();
      } catch {}
      const msg = err?.message || String(err);
      if (msg.includes('TOKEN_INVALID') || msg.includes('4004') || msg.toLowerCase().includes('invalid token')) {
        throw new Error(
          'Discord Gateway rejected this token (4004 Invalid/Expired Token). If you used this token earlier, Discord likely rotated or expired it—please copy a fresh user token from Bluecord/Discord.'
        );
      }
      throw new Error(`Gateway login failed for Slot #${slot}: ${msg}`);
    }
  }

  public async removeAccount(accountId: string): Promise<void> {
    const session = this.sessions.get(accountId);
    if (!session) return;

    console.log(`[AccountManager] Disconnecting Account in Slot #${session.slot}: ${session.profile.username} (${accountId})`);

    try {
      if (session.voiceManager) {
        session.voiceManager.leaveChannel();
      }
      session.streamer.destroy();
      session.client.destroy();
    } catch (err) {
      console.warn(`[AccountManager] Error destroying session for ${accountId}:`, err);
    }

    this.sessions.delete(accountId);

    if (this.activeAccountId === accountId) {
      const remaining = this.sessions.values().next().value;
      this.activeAccountId = remaining ? remaining.id : null;
    }

    this.saveSessionsToDisk();
    this.emitAccountsChanged();
  }

  public async disconnectAll(): Promise<void> {
    const promises = Array.from(this.sessions.keys()).map((id) => this.removeAccount(id));
    await Promise.allSettled(promises);
    this.activeAccountId = null;
    this.saveSessionsToDisk();
    this.emitAccountsChanged();
  }

  public getAccountSummary(session: AccountSession): AccountSummary {
    return {
      id: session.id,
      slot: session.slot,
      profile: {
        ...session.profile,
        ping: Math.round(session.client.ws?.ping || session.profile.ping || 0),
        guildCount: session.client.guilds?.cache?.size ?? session.profile.guildCount,
      },
      voiceState: session.voiceManager ? session.voiceManager.getState() : null,
      isActive: this.activeAccountId === session.id,
      isVoiceMerged: session.isVoiceMerged,
    };
  }

  public setAccountVoiceMerged(accountId: string, merged: boolean): MultiAccountState {
    const session = this.sessions.get(accountId);
    if (session) {
      session.isVoiceMerged = merged;
      console.log(`[AccountManager] Voice Merge for Slot #${session.slot} (${session.profile.username}): ${merged ? 'ENABLED' : 'DISABLED'}`);
      this.emitAccountsChanged();
    }
    return this.getMultiAccountState();
  }

  public setAllVoiceMerged(merged: boolean): MultiAccountState {
    console.log(`[AccountManager] Voice Merge for ALL ${this.sessions.size} accounts set to: ${merged ? 'ENABLED' : 'DISABLED'}`);
    for (const session of this.sessions.values()) {
      session.isVoiceMerged = merged;
    }
    this.emitAccountsChanged();
    return this.getMultiAccountState();
  }

  public getMultiAccountState(): MultiAccountState {
    const accounts = Array.from(this.sessions.values())
      .sort((a, b) => a.slot - b.slot)
      .map((s) => this.getAccountSummary(s));

    return {
      broadcastMode: this.broadcastMode,
      activeAccountId: this.activeAccountId,
      accounts,
      maxSlots: DiscordBotManager.MAX_SLOTS,
    };
  }

  private emitAccountsChanged() {
    this.emit('accounts_changed', this.getMultiAccountState());
  }

  public setOutputVolume(volume: number, accountId?: string) {
    const vol = Math.max(0.1, Math.min(8.0, volume));
    this.currentOutputVolume = vol;
    if (accountId && this.sessions.has(accountId)) {
      this.sessions.get(accountId)!.streamer.setVolume(vol);
    } else {
      for (const session of this.sessions.values()) {
        session.streamer.setVolume(vol);
      }
    }
    console.log(`[AccountManager] Set output volume to ${(vol * 100).toFixed(0)}% (Active sessions: ${this.sessions.size})`);
  }

  // --- AUDIO DISTRIBUTION ENGINE ---

  public pushAudioChunk(chunk: Buffer | ArrayBuffer) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);

    if (this.broadcastMode === 'group') {
      const activeSessions = Array.from(this.sessions.values())
        .filter((s) => s.isVoiceMerged && s.voiceManager && s.voiceManager.isConnected())
        .sort((a, b) => a.slot - b.slot);
      if (activeSessions.length === 0) return;

      if (activeSessions.length === 1) {
        // Single active bot: encode once at full 0 dBFS stereo/mono power
        const opusPacket = encodePcmFrameToOpus(
          this.sharedOpusEncoder,
          buf,
          this.currentOutputVolume,
          this.sharedScratchBuf
        );
        activeSessions[0].voiceManager.ensurePlaying();
        activeSessions[0].streamer.pushOpusPacket(opusPacket, buf.length);
      } else {
        // Multi-bot Joint Sync (2+ accounts): each bot encodes via its own stateful OpusEncoder
        // using disjoint L/R + 90-deg allpass decorrelation so Discord never comb-cancels or +6 dB ducks them!
        const total = activeSessions.length;
        for (let idx = 0; idx < total; idx++) {
          const session = activeSessions[idx];
          session.voiceManager.ensurePlaying();
          session.streamer.pushAudioChunk(buf, idx, total);
        }
      }
    } else {
      // Individual Voice: Broadcast audio chunk ONLY to active target account at exact same loudness
      const active = this.getActiveSession();
      if (active && active.voiceManager && active.voiceManager.isConnected()) {
        const opusPacket = encodePcmFrameToOpus(
          this.sharedOpusEncoder,
          buf,
          active.streamer.getVolume(),
          this.sharedScratchBuf
        );
        active.voiceManager.ensurePlaying();
        active.streamer.pushOpusPacket(opusPacket, buf.length);
      }
    }
  }

  public setSpeakingState(speaking: boolean) {
    this.isSpeaking = speaking;
    if (this.broadcastMode === 'group') {
      for (const session of this.sessions.values()) {
        if (session.isVoiceMerged) {
          if (speaking && session.voiceManager) {
            session.voiceManager.ensurePlaying();
          }
          session.streamer.setSpeakingState(speaking);
        }
      }
    } else {
      const active = this.getActiveSession();
      if (active) {
        if (speaking && active.voiceManager) {
          active.voiceManager.ensurePlaying();
        }
        active.streamer.setSpeakingState(speaking);
      }
    }
  }

  public startBeep(options?: TestBeepOptions): TestBeepState {
    let resultState: TestBeepState = {
      active: true,
      freq: options?.freq || 2800,
      wave: options?.wave || 'square',
      durationMs: options?.durationMs ?? 1500,
      gain: options?.gain ?? 1.0,
    };

    if (this.broadcastMode === 'group') {
      console.log(`[AccountManager] Group Beep: Starting test beep across ALL voice-merged accounts!`);
      for (const session of this.sessions.values()) {
        if (session.isVoiceMerged && session.voiceManager && session.voiceManager.isConnected()) {
          resultState = session.streamer.startBeep(options);
        }
      }
    } else {
      const active = this.getActiveSession();
      if (active) {
        console.log(`[AccountManager] Individual Beep: Starting test beep on Account ${active.profile.username}!`);
        resultState = active.streamer.startBeep(options);
      }
    }

    this.emit('beep_state', resultState);
    return resultState;
  }

  public stopBeep(): TestBeepState {
    let resultState: TestBeepState = {
      active: false,
      freq: 2800,
      wave: 'square',
      durationMs: 1500,
      gain: 1.0,
    };

    for (const session of this.sessions.values()) {
      resultState = session.streamer.stopBeep(false);
    }

    this.emit('beep_state', resultState);
    return resultState;
  }

  public getBeepState(): TestBeepState {
    const active = this.getActiveSession();
    return active ? active.streamer.getBeepState() : {
      active: false,
      freq: 2800,
      wave: 'square',
      durationMs: 1500,
      gain: 1.0,
    };
  }

  // --- VOICE CHANNEL ACTIONS ---

  public async joinChannel(accountId: string, guildId: string, channelId: string): Promise<VoiceStateInfo> {
    const session = this.sessions.get(accountId);
    if (!session) throw new Error(`Account ${accountId} not found.`);
    if (!session.voiceManager) throw new Error(`Voice manager for account ${session.profile.username} is not ready.`);

    const state = await session.voiceManager.joinChannel(guildId, channelId);
    this.emitAccountsChanged();
    return state;
  }

  public async joinAllToChannel(guildId: string, channelId: string): Promise<VoiceStateInfo[]> {
    console.log(`[AccountManager] Joining ALL ${this.sessions.size} accounts in parallel into Guild ${guildId}, Channel ${channelId}...`);
    const errors: string[] = [];
    const tasks = Array.from(this.sessions.values())
      .filter((s) => Boolean(s.voiceManager))
      .map(async (session) => {
        try {
          return await session.voiceManager.joinChannel(guildId, channelId);
        } catch (err: any) {
          console.warn(`[AccountManager] Slot #${session.slot} failed to join channel:`, err.message);
          errors.push(`Slot #${session.slot}: ${err.message}`);
          return null;
        }
      });

    const settled = await Promise.all(tasks);
    const results = settled.filter((r): r is VoiceStateInfo => r !== null);

    this.emitAccountsChanged();
    if (results.length === 0 && errors.length > 0) {
      throw new Error(errors[0]);
    }
    return results;
  }

  public async leaveChannel(accountId: string): Promise<VoiceStateInfo | null> {
    const session = this.sessions.get(accountId);
    if (!session || !session.voiceManager) return null;

    const state = session.voiceManager.leaveChannel();
    this.emitAccountsChanged();
    return state;
  }

  public async leaveAllChannels(): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.voiceManager) {
        session.voiceManager.leaveChannel();
      }
    }
    this.emitAccountsChanged();
  }

  public setSelfMute(accountId: string, muted: boolean): VoiceStateInfo | null {
    const session = this.sessions.get(accountId);
    if (!session || !session.voiceManager) return null;
    const state = session.voiceManager.setSelfMute(muted);
    this.emitAccountsChanged();
    return state;
  }

  public setAllSelfMute(muted: boolean): VoiceStateInfo[] {
    const states: VoiceStateInfo[] = [];
    for (const session of this.sessions.values()) {
      if (session.voiceManager) {
        states.push(session.voiceManager.setSelfMute(muted));
      }
    }
    this.emitAccountsChanged();
    return states;
  }

  public setSelfDeaf(accountId: string, deafened: boolean): VoiceStateInfo | null {
    const session = this.sessions.get(accountId);
    if (!session || !session.voiceManager) return null;
    const state = session.voiceManager.setSelfDeaf(deafened);
    this.emitAccountsChanged();
    return state;
  }

  public setAllSelfDeaf(deafened: boolean): VoiceStateInfo[] {
    const states: VoiceStateInfo[] = [];
    for (const session of this.sessions.values()) {
      if (session.voiceManager) {
        states.push(session.voiceManager.setSelfDeaf(deafened));
      }
    }
    this.emitAccountsChanged();
    return states;
  }

  public async joinGuildViaInvite(accountId: string, inviteCodeOrUrl: string): Promise<any> {
    const session = this.sessions.get(accountId);
    if (!session || !session.client || !session.client.isReady()) {
      throw new Error(`Account ${accountId} is not ready or not connected.`);
    }

    let code = inviteCodeOrUrl.trim();
    // Support formats like discord.gg/code, https://discord.gg/code, discord.com/invite/code
    const match = code.match(/(?:discord\.gg\/|discord\.com\/invite\/)?([a-zA-Z0-9-]+)/);
    if (match && match[1]) {
      code = match[1];
    }

    try {
      const invite = await (session.client as any).acceptInvite(code);
      console.log(`[AccountManager] Account ${session.profile.username} joined guild via invite "${code}"`);
      this.emitAccountsChanged();
      return invite;
    } catch (err: any) {
      console.error(`[AccountManager] Failed to accept invite "${code}":`, err.message);
      throw new Error(`Failed to join server: ${err.message}`);
    }
  }

  public async leaveGuild(accountId: string, guildId: string): Promise<void> {
    const session = this.sessions.get(accountId);
    if (!session || !session.client || !session.client.isReady()) {
      throw new Error(`Account ${accountId} is not ready.`);
    }

    const guild = session.client.guilds.cache.get(guildId) || (await session.client.guilds.fetch(guildId).catch(() => null));
    if (!guild) {
      throw new Error(`Guild ${guildId} not found.`);
    }

    await guild.leave();
    console.log(`[AccountManager] Account ${session.profile.username} left guild ${guild.name} (${guildId})`);
    this.emitAccountsChanged();
  }

  // --- GUILD & CHANNEL QUERIES ---

  private extractVoiceChannels(channelsCollection: any): VoiceChannelData[] {
    const voiceChannels: VoiceChannelData[] = [];
    if (!channelsCollection) return voiceChannels;

    for (const [chId, channel] of channelsCollection) {
      if (!channel) continue;
      const type = (channel as any).type;
      const isVoice =
        (typeof (channel as any).isVoice === 'function' && (channel as any).isVoice()) ||
        type === 'GUILD_VOICE' ||
        type === 'GUILD_STAGE_VOICE' ||
        type === 2 ||
        type === 13;

      if (isVoice) {
        voiceChannels.push({
          id: channel.id,
          name: channel.name,
          type: type === 'GUILD_STAGE_VOICE' || type === 13 ? 'stage' : 'voice',
          userLimit: (channel as any).userLimit || 0,
          currentUsers: (channel as any).members?.size || 0,
        });
      }
    }

    return voiceChannels.sort((a, b) => a.name.localeCompare(b.name));
  }

  public async getGuildsWithVoiceChannels(accountId?: string): Promise<GuildData[]> {
    const targetSession = accountId ? this.sessions.get(accountId) : this.getActiveSession();
    if (!targetSession || !targetSession.client || !targetSession.client.isReady()) {
      return [];
    }

    const result: GuildData[] = [];
    for (const [id, guild] of targetSession.client.guilds.cache) {
      const voiceChannels = this.extractVoiceChannels(guild.channels.cache);
      result.push({
        id: guild.id,
        name: guild.name,
        iconUrl: guild.iconURL({ dynamic: true, size: 64 }),
        channels: voiceChannels,
        memberCount: (guild as any).memberCount || 0,
      });
    }

    result.sort((a, b) => a.name.localeCompare(b.name));
    return result;
  }

  public async getGuildChannels(guildId: string, accountId?: string): Promise<VoiceChannelData[]> {
    const targetSession = accountId ? this.sessions.get(accountId) : this.getActiveSession();
    if (!targetSession || !targetSession.client || !targetSession.client.isReady()) {
      return [];
    }

    const guild = targetSession.client.guilds.cache.get(guildId) || (await targetSession.client.guilds.fetch(guildId).catch(() => null));
    if (!guild) return [];

    let channels: any = guild.channels.cache;
    if (!channels || channels.size === 0) {
      try {
        channels = (await guild.channels.fetch()) as any;
      } catch {
        channels = guild.channels.cache;
      }
    }

    return this.extractVoiceChannels(channels);
  }

  public getAggregatedStreamStats(): StreamStats {
    let bytesReceived = 0;
    let packetsReceived = 0;
    let packetsDispatched = 0;
    let silencePacketsDispatched = 0;
    let bufferQueueSize = 0;
    let isTransmitting = false;

    for (const session of this.sessions.values()) {
      const st = session.streamer.getStats();
      bytesReceived += st.bytesReceived;
      packetsReceived += st.packetsReceived;
      packetsDispatched += st.packetsDispatched;
      silencePacketsDispatched += st.silencePacketsDispatched;
      bufferQueueSize = Math.max(bufferQueueSize, st.bufferQueueSize);
      if (st.isTransmitting) isTransmitting = true;
    }

    return {
      bytesReceived,
      packetsReceived,
      packetsDispatched,
      silencePacketsDispatched,
      bufferQueueSize,
      isTransmitting,
      sampleRate: 48000,
      channels: 2,
      bitrateKbps: 1536,
    };
  }

  // --- BACKWARD COMPATIBILITY HELPERS ---

  public getBotProfile(): BotProfile | null {
    const active = this.getActiveSession();
    return active ? active.profile : null;
  }

  public getVoiceManager(): DiscordVoiceManager | null {
    const active = this.getActiveSession();
    return active ? active.voiceManager : null;
  }

  public isReady(): boolean {
    const active = this.getActiveSession();
    return Boolean(active && active.client && active.client.isReady());
  }

  public async loginWithToken(token: string): Promise<BotProfile> {
    const summary = await this.addAccount(token);
    return summary.profile;
  }

  public async disconnect(): Promise<void> {
    await this.disconnectAll();
  }
}
