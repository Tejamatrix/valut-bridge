import { useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  BotProfile,
  VoiceStateInfo,
  StreamStats,
  GuildData,
  TestBeepState,
  TestBeepOptions,
  MultiAccountState,
  BroadcastMode,
} from '../types';

const rawServerUrl = (import.meta.env.VITE_SERVER_URL as string) || 'http://localhost:4000';
export const SERVER_URL = rawServerUrl.replace(/\/+$/, '');
const SAVED_SLOTS_KEY = 'discord_live_voice_slots_v1';

function readSavedSlots(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SAVED_SLOTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSlotToken(slot: number, token: string) {
  try {
    const current = readSavedSlots();
    current[String(slot)] = token;
    localStorage.setItem(SAVED_SLOTS_KEY, JSON.stringify(current));
  } catch {}
}

function removeSavedSlot(slot: number) {
  try {
    const current = readSavedSlots();
    delete current[String(slot)];
    localStorage.setItem(SAVED_SLOTS_KEY, JSON.stringify(current));
  } catch {}
}

function clearAllSavedSlots() {
  try {
    localStorage.removeItem(SAVED_SLOTS_KEY);
  } catch {}
}

export function useSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const [latencyMs, setLatencyMs] = useState(0);
  const [multiAccountState, setMultiAccountState] = useState<MultiAccountState>({
    broadcastMode: 'group',
    activeAccountId: null,
    accounts: [],
    maxSlots: 7,
  });
  const [botProfile, setBotProfile] = useState<BotProfile | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceStateInfo | null>(null);
  const [streamStats, setStreamStats] = useState<StreamStats | null>(null);
  const [beepState, setBeepState] = useState<TestBeepState>({
    active: false,
    freq: 2800,
    wave: 'square',
    durationMs: 1500,
    gain: 1.0,
  });
  const [guilds, setGuilds] = useState<GuildData[]>([]);
  const [isLoadingGuilds, setIsLoadingGuilds] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const lastGuildKeyRef = useRef<string>('');
  const guildsInFlightRef = useRef<Promise<void> | null>(null);
  const accountsRef = useRef(multiAccountState.accounts);
  accountsRef.current = multiAccountState.accounts;
  const restoredSlotsRef = useRef<Set<string>>(new Set());
  const isRestoringRef = useRef<boolean>(false);
  const prevServerCountRef = useRef<number>(0);

  const refreshGuilds = useCallback(async (accountId?: string, forceKey?: string) => {
    if (forceKey && lastGuildKeyRef.current === forceKey) {
      return;
    }
    if (guildsInFlightRef.current) {
      return guildsInFlightRef.current;
    }
    if (forceKey) {
      lastGuildKeyRef.current = forceKey;
    }

    const req = (async () => {
      setIsLoadingGuilds(true);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const url = accountId
          ? `${SERVER_URL}/api/guilds?accountId=${encodeURIComponent(accountId)}`
          : `${SERVER_URL}/api/guilds`;
        const res = await fetch(url, { signal: controller.signal });
        const data = await res.json();
        if (data.success && data.guilds) {
          setGuilds(data.guilds);
        }
      } catch (e) {
        // Account might not be logged in yet or timed out
      } finally {
        clearTimeout(timer);
        setIsLoadingGuilds(false);
        guildsInFlightRef.current = null;
      }
    })();

    guildsInFlightRef.current = req;
    return req;
  }, []);

  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      setErrorMessage(null);
      console.log('[Socket] Connected to backend');
      restoredSlotsRef.current.clear();
      lastGuildKeyRef.current = '';
      refreshGuilds();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      console.log('[Socket] Disconnected from backend');
    });

    socket.on('multi_account_state', (state: MultiAccountState) => {
      // If backend restarted/woke empty while tab stayed open, reset restore marker so saved slots auto-rejoin
      if (prevServerCountRef.current > 0 && state.accounts.length === 0) {
        restoredSlotsRef.current.clear();
      }
      prevServerCountRef.current = state.accounts.length;
      setMultiAccountState(state);

      // Auto-restore saved browser tokens for any slot missing on the backend
      const saved = readSavedSlots();
      const missingEntries = Object.entries(saved)
        .filter(([slotStr, tok]) => {
          const sNum = Number(slotStr);
          return (
            Boolean(tok) &&
            !state.accounts.some((a) => a.slot === sNum) &&
            !restoredSlotsRef.current.has(slotStr)
          );
        })
        .sort((a, b) => Number(a[0]) - Number(b[0]));

      if (missingEntries.length > 0 && !isRestoringRef.current) {
        isRestoringRef.current = true;
        (async () => {
          for (const [slotStr, tok] of missingEntries) {
            restoredSlotsRef.current.add(slotStr);
            try {
              await new Promise<void>((res, rej) => {
                if (!socket.connected) return rej(new Error('Socket disconnected'));
                socket.emit('add_account', { token: tok, slot: Number(slotStr) }, (ack: any) => {
                  if (ack?.success) res();
                  else rej(new Error(ack?.error || 'Restore failed'));
                });
              });
            } catch (err: any) {
              const msg = String(err?.message || '');
              if (msg.includes('4004') || msg.includes('Invalid token') || msg.includes('Invalid/Expired')) {
                removeSavedSlot(Number(slotStr));
              }
              console.warn(`[AutoRestore] Slot #${slotStr} failed:`, msg);
            }
          }
          isRestoringRef.current = false;
        })();
      }

      // Only refresh guilds when active online account or its guild count actually changes
      const activeAcc = state.accounts.find((a) => a.id === state.activeAccountId) || state.accounts.find((a) => a.profile.status === 'online');
      if (activeAcc && activeAcc.profile.status === 'online') {
        const key = `${activeAcc.id}:${activeAcc.profile.guildCount}`;
        refreshGuilds(activeAcc.id, key);
      }
    });

    socket.on('bot_profile', (profile: BotProfile | null) => {
      setBotProfile(profile);
    });

    socket.on('voice_state', (state: VoiceStateInfo) => {
      setVoiceState(state);
    });

    socket.on('stream_stats', (stats: StreamStats) => {
      setStreamStats(stats);
    });

    socket.on('beep_state', (state: TestBeepState) => {
      setBeepState(state);
    });

    socket.on('bot_error', (msg: string) => {
      setErrorMessage(msg);
    });

    // Ping / Latency measure interval
    const pingInterval = setInterval(() => {
      if (socket.connected) {
        const start = performance.now();
        socket.emit('ping_measure', Date.now(), () => {
          const delta = Math.round(performance.now() - start);
          setLatencyMs(delta);
        });
      }
    }, 2000);

    // Keep Render free tier awake while dashboard tab is open (every 4 minutes)
    const healthInterval = setInterval(() => {
      fetch(`${SERVER_URL}/api/health`).catch(() => {});
    }, 4 * 60 * 1000);

    return () => {
      clearInterval(pingInterval);
      clearInterval(healthInterval);
      socket.disconnect();
    };
  }, [refreshGuilds]);

  const fetchGuildChannels = useCallback(async (guildId: string, accountId?: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const url = accountId
        ? `${SERVER_URL}/api/guilds/${guildId}/channels?accountId=${encodeURIComponent(accountId)}`
        : `${SERVER_URL}/api/guilds/${guildId}/channels`;
      const res = await fetch(url, { signal: controller.signal });
      const data = await res.json();
      if (data.success && data.channels) {
        setGuilds((prev) =>
          prev.map((g) => (g.id === guildId ? { ...g, channels: data.channels } : g))
        );
        return data.channels;
      }
    } catch (e) {} finally {
      clearTimeout(timer);
    }
    return [];
  }, []);

  // Multi-Account Operations
  const addAccount = useCallback(async (token: string, slot?: number) => {
    setErrorMessage(null);

    // Prefer fast, persistent WebSocket when connected (with safety timeout so UI never hangs)
    if (socketRef.current && socketRef.current.connected) {
      return new Promise((resolve, reject) => {
        let done = false;
        const sock = socketRef.current!;
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          const err = new Error('Account login timed out waiting for server response (28s). Please retry.');
          setErrorMessage(err.message);
          reject(err);
        }, 28_000);

        sock.emit('add_account', { token, slot }, (res: any) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (res && res.success) {
            const acc = res.account;
            if (acc?.slot) saveSlotToken(acc.slot, token.trim());
            const key = acc ? `${acc.id}:${acc.profile?.guildCount ?? 0}` : undefined;
            refreshGuilds(acc?.id, key);
            resolve(acc);
          } else {
            const err = new Error(res?.error || 'Failed to add account token.');
            setErrorMessage(err.message);
            reject(err);
          }
        });
      });
    }

    // Fallback to HTTP REST endpoint
    try {
      const res = await fetch(`${SERVER_URL}/api/accounts/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, slot }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Backend returned an HTML response instead of JSON. Ensure your Render backend is running/awake and that VITE_SERVER_URL in Vercel is set to your Render URL (not your Vercel URL).'
        );
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to add account token.');
      }
      if (data.multiAccount) {
        setMultiAccountState(data.multiAccount);
      }
      const acc = data.account;
      if (acc?.slot) saveSlotToken(acc.slot, token.trim());
      const key = acc ? `${acc.id}:${acc.profile?.guildCount ?? 0}` : undefined;
      refreshGuilds(acc?.id, key);
      return acc;
    } catch (err: any) {
      setErrorMessage(err.message);
      throw err;
    }
  }, [refreshGuilds]);

  const removeAccount = useCallback(async (accountId: string) => {
    setErrorMessage(null);
    const matching = accountsRef.current.find((a) => a.id === accountId);
    if (matching?.slot) {
      removeSavedSlot(matching.slot);
    }
    try {
      const res = await fetch(`${SERVER_URL}/api/accounts/${encodeURIComponent(accountId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to remove account.');
      }
      if (data.multiAccount) {
        setMultiAccountState(data.multiAccount);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  }, []);

  const setActiveAccount = useCallback((accountId: string) => {
    if (!socketRef.current) return;
    setErrorMessage(null);
    socketRef.current.emit('set_active_account', { accountId }, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      } else if (res && res.state) {
        setMultiAccountState(res.state);
        const acc = res.state.accounts?.find((a: any) => a.id === accountId);
        const key = acc ? `${acc.id}:${acc.profile?.guildCount ?? 0}` : undefined;
        refreshGuilds(accountId, key);
      }
    });
  }, [refreshGuilds]);

  const setBroadcastMode = useCallback((mode: BroadcastMode, targetAccountId?: string) => {
    if (!socketRef.current) return;
    setErrorMessage(null);
    socketRef.current.emit('set_broadcast_mode', { mode, targetAccountId }, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      } else if (res && res.state) {
        setMultiAccountState(res.state);
      }
    });
  }, []);

  const setAccountVoiceMerged = useCallback((accountId: string, merged: boolean) => {
    if (!socketRef.current) return;
    setErrorMessage(null);
    socketRef.current.emit('set_voice_merge', { accountId, merged }, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      } else if (res && res.state) {
        setMultiAccountState(res.state);
      }
    });
  }, []);

  const setAllVoiceMerged = useCallback((merged: boolean) => {
    if (!socketRef.current) return;
    setErrorMessage(null);
    socketRef.current.emit('set_all_voice_merge', { merged }, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      } else if (res && res.state) {
        setMultiAccountState(res.state);
      }
    });
  }, []);

  // Backward compatibility: loginWithToken maps to addAccount
  const loginWithToken = useCallback(async (token: string) => {
    return addAccount(token);
  }, [addAccount]);

  const disconnectBot = useCallback(async () => {
    clearAllSavedSlots();
    try {
      await fetch(`${SERVER_URL}/api/auth/disconnect`, { method: 'POST' });
      setBotProfile(null);
      setVoiceState(null);
      setGuilds([]);
      setMultiAccountState({
        broadcastMode: 'group',
        activeAccountId: null,
        accounts: [],
        maxSlots: 7,
      });
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  }, []);

  const joinChannel = useCallback((guildId: string, channelId: string, accountId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) {
      const err = new Error('Not connected to backend server.');
      setErrorMessage(err.message);
      return Promise.reject(err);
    }
    setErrorMessage(null);
    return new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        const err = new Error('Timed out waiting for voice channel join (28s).');
        setErrorMessage(err.message);
        reject(err);
      }, 28_000);
      socketRef.current!.emit('join_channel', { guildId, channelId, accountId }, (res: any) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (res && res.success) {
          resolve(res.state);
        } else {
          const err = new Error(res?.error || 'Failed to join voice channel.');
          setErrorMessage(err.message);
          reject(err);
        }
      });
    });
  }, []);

  const joinAllChannels = useCallback((guildId: string, channelId: string) => {
    if (!socketRef.current || !socketRef.current.connected) {
      const err = new Error('Not connected to backend server.');
      setErrorMessage(err.message);
      return Promise.reject(err);
    }
    setErrorMessage(null);
    return new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        const err = new Error('Timed out waiting for bots to join voice channel (28s).');
        setErrorMessage(err.message);
        reject(err);
      }, 28_000);
      socketRef.current!.emit('join_all_channel', { guildId, channelId }, (res: any) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (res && res.success) {
          resolve(res.states);
        } else {
          const err = new Error(res?.error || 'Failed to deploy bots to voice channel.');
          setErrorMessage(err.message);
          reject(err);
        }
      });
    });
  }, []);

  const leaveChannel = useCallback((accountId?: string) => {
    if (!socketRef.current) return;
    socketRef.current.emit('leave_channel', { accountId }, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      }
    });
  }, []);

  const leaveAllChannels = useCallback(() => {
    if (!socketRef.current) return;
    socketRef.current.emit('leave_channel', {}, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error);
      }
    });
  }, []);

  const setMute = useCallback((mute: boolean, accountId?: string) => {
    if (!socketRef.current) return;
    socketRef.current.emit('set_mute', { mute, accountId });
  }, []);

  const setDeaf = useCallback((deaf: boolean, accountId?: string) => {
    if (!socketRef.current) return;
    socketRef.current.emit('set_deaf', { deaf, accountId });
  }, []);

  const setVolume = useCallback((volume: number, accountId?: string) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    socketRef.current.emit('set_volume', { volume, accountId });
  }, []);

  const sendAudioChunk = useCallback((chunk: ArrayBuffer) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('audio_chunk', chunk);
    }
  }, []);

  const sendPttState = useCallback((speaking: boolean) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('ptt_state', speaking);
    }
  }, []);

  const startTestBeep = useCallback((options?: TestBeepOptions) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    socketRef.current.emit('start_test_beep', options, (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error || 'Failed to start test beep');
      }
    });
  }, []);

  const stopTestBeep = useCallback(() => {
    if (!socketRef.current || !socketRef.current.connected) return;
    socketRef.current.emit('stop_test_beep', (res: any) => {
      if (res && !res.success) {
        setErrorMessage(res.error || 'Failed to stop test beep');
      }
    });
  }, []);

  return {
    isConnected,
    latencyMs,
    multiAccountState,
    accounts: multiAccountState.accounts,
    broadcastMode: multiAccountState.broadcastMode,
    activeAccountId: multiAccountState.activeAccountId,
    botProfile,
    voiceState,
    streamStats,
    beepState,
    guilds,
    isLoadingGuilds,
    errorMessage,
    setErrorMessage,
    addAccount,
    removeAccount,
    setActiveAccount,
    setBroadcastMode,
    setAccountVoiceMerged,
    setAllVoiceMerged,
    loginWithToken,
    disconnectBot,
    joinChannel,
    joinAllChannels,
    leaveChannel,
    leaveAllChannels,
    setMute,
    setDeaf,
    setVolume,
    sendAudioChunk,
    sendPttState,
    startTestBeep,
    stopTestBeep,
    refreshGuilds,
    fetchGuildChannels,
  };
}
