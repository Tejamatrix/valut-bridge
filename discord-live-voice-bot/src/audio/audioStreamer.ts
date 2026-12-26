import { PassThrough } from 'node:stream';
import { createAudioResource, StreamType, AudioResource } from '@discordjs/voice';
import { EventEmitter } from 'node:events';
import opus from '@discordjs/opus';

const { OpusEncoder } = opus as any;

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

export interface TestBeepOptions {
  freq?: number;
  wave?: 'square' | 'sine' | 'dual' | 'sawtooth';
  durationMs?: number;
  gain?: number;
}

export interface TestBeepState {
  active: boolean;
  freq: number;
  wave: 'square' | 'sine' | 'dual' | 'sawtooth';
  durationMs: number;
  gain: number;
}

export const OPUS_SILENCE_FRAME = Buffer.from([0xf8, 0xff, 0xfe]);
export const FRAME_SIZE_BYTES = 3840; // 48kHz, 16-bit stereo PCM (960 samples * 4 bytes)
export const MONO_FRAME_SIZE_BYTES = 1920; // 48kHz, 16-bit mono PCM (960 samples * 2 bytes)

export function createStudioOpusEncoder(): any {
  const enc = new OpusEncoder(48000, 2);
  try {
    enc.applyEncoderCTL(4000, 2049);   // OPUS_APPLICATION_AUDIO
    enc.applyEncoderCTL(4002, 128000); // OPUS_SET_BITRATE(128000) - crisp voice/EQ while reducing server CPU & UDP jitter
    enc.applyEncoderCTL(4010, 6);      // OPUS_SET_COMPLEXITY(6) - ~40% faster encoding on shared server CPU
    enc.applyEncoderCTL(4024, 3002);   // OPUS_SIGNAL_MUSIC
    enc.applyEncoderCTL(4006, 0);      // OPUS_SET_VBR(0) - Strict CBR
    enc.applyEncoderCTL(4012, 1);      // OPUS_SET_INBAND_FEC(1)
  } catch (err: any) {
    console.warn('[OpusEncoder] Tuning notice:', err?.message || err);
  }
  return enc;
}

function fastSoftClip(x: number): number {
  if (x > 2.95) return 0.995;
  if (x < -2.95) return -0.995;
  const x2 = x * x;
  return (x * (27.0 + x2)) / (27.0 + 9.0 * x2);
}

export interface MultiBotFilterState {
  apX: number;
  apY: number;
  hpLow: number;
  hpBand: number;
}

/**
 * Encodes a 20ms mono (1920B) or stereo (3840B) Int16 PCM frame for a specific bot slot.
 * - Single bot (totalBots <= 1): untouched dual-channel encode for 100% single-account loudness.
 * - 2+ bots in Joint Sync: assigns disjoint stereo + 90-deg allpass decorrelation per bot slot
 *   so Discord's listener mixer doesn't sum +6 dBFS over ceiling or comb-cancel across UDP jitter.
 */
export function encodePcmFrameForSlot(
  encoder: any,
  pcmBuf: Buffer,
  outputVolume: number,
  slotIndex: number,
  totalBots: number,
  filterState: MultiBotFilterState,
  scratchBuf?: Buffer
): Buffer {
  if (totalBots <= 1) {
    return encodePcmFrameToOpus(encoder, pcmBuf, outputVolume, scratchBuf);
  }

  const stereo = scratchBuf || Buffer.allocUnsafe(FRAME_SIZE_BYTES);
  const scale = outputVolume < 0.99 ? Math.max(0.1, outputVolume) : 1.0;
  const isMonoInput = pcmBuf.length === MONO_FRAME_SIZE_BYTES;
  const lane = slotIndex % 4; // 0: Hard Left, 1: Hard Right + Allpass, 2: Center Core, 3: Wide Anti-Phase Highs

  for (let i = 0; i < 960; i++) {
    let sL = 0;
    let sR = 0;
    if (isMonoInput) {
      sL = pcmBuf.readInt16LE(i * 2) / 32768.0;
      sR = sL;
    } else {
      const off = i * 4;
      sL = off + 1 < pcmBuf.length ? pcmBuf.readInt16LE(off) / 32768.0 : 0;
      sR = off + 3 < pcmBuf.length ? pcmBuf.readInt16LE(off + 2) / 32768.0 : sL;
    }
    const mono = 0.5 * (sL + sR) * scale;

    let outL = 0;
    let outR = 0;
    if (lane === 0) {
      // Slot 1: 100% Left Channel full-range — zero overlap with Slot 2
      outL = mono;
      outR = 0;
    } else if (lane === 1) {
      // Slot 2: 100% Right Channel + 90-deg 1st-order Allpass decorrelation normalized to match Slot 1 RMS
      const ap = -0.68 * mono + filterState.apX + 0.68 * filterState.apY;
      filterState.apX = mono;
      filterState.apY = ap;
      outL = 0;
      outR = fastSoftClip(ap * 1.95) * 0.99;
    } else if (lane === 2) {
      // Slot 3: Complementary mid-energy balanced center
      const ap = -0.45 * mono + filterState.apX + 0.45 * filterState.apY;
      filterState.apX = mono;
      filterState.apY = ap;
      const v = fastSoftClip(ap * 1.45) * 0.68;
      outL = v;
      outR = v;
    } else {
      // Slot 4+: High-presence wide anti-phase edge
      const h = mono - filterState.hpLow - 0.8 * filterState.hpBand;
      filterState.hpBand += 0.24 * h;
      filterState.hpLow += 0.24 * filterState.hpBand;
      const v = fastSoftClip((mono - filterState.hpLow) * 1.65) * 0.68;
      outL = v;
      outR = -v;
    }

    const intL = Math.max(-32767, Math.min(32767, Math.round(outL * 32760)));
    const intR = Math.max(-32767, Math.min(32767, Math.round(outR * 32760)));
    const dst = i * 4;
    stereo.writeInt16LE(intL, dst);
    stereo.writeInt16LE(intR, dst + 2);
  }

  return encoder.encode(stereo);
}

export function encodePcmFrameToOpus(
  encoder: any,
  pcmBuf: Buffer,
  outputVolume: number,
  scratchBuf?: Buffer
): Buffer {
  let frame = pcmBuf;
  if (frame.length === MONO_FRAME_SIZE_BYTES) {
    // Fast mono-to-stereo Int16 upmix (50% upload bandwidth savings from client)
    const stereo = scratchBuf || Buffer.allocUnsafe(FRAME_SIZE_BYTES);
    const scale = outputVolume < 0.99 ? Math.max(0.1, outputVolume) : 1.0;
    for (let i = 0, dst = 0; i < MONO_FRAME_SIZE_BYTES; i += 2, dst += 4) {
      let sample = frame.readInt16LE(i);
      if (scale < 0.99) {
        sample = Math.max(-32767, Math.min(32767, Math.round(sample * scale)));
      }
      stereo.writeInt16LE(sample, dst);
      stereo.writeInt16LE(sample, dst + 2);
    }
    return encoder.encode(stereo);
  }

  if (frame.length !== FRAME_SIZE_BYTES) {
    const fixed = scratchBuf || Buffer.alloc(FRAME_SIZE_BYTES);
    fixed.fill(0);
    frame.copy(fixed, 0, 0, Math.min(frame.length, FRAME_SIZE_BYTES));
    frame = fixed;
  }

  if (outputVolume < 0.99) {
    const scale = Math.max(0.1, outputVolume);
    const scaled = scratchBuf || Buffer.allocUnsafe(FRAME_SIZE_BYTES);
    for (let i = 0; i < FRAME_SIZE_BYTES; i += 2) {
      const sample = frame.readInt16LE(i);
      const val = Math.max(-32767, Math.min(32767, Math.round(sample * scale)));
      scaled.writeInt16LE(val, i);
    }
    frame = scaled;
  }

  return encoder.encode(frame);
}

export class LiveAudioStreamer extends EventEmitter {
  private passThrough: PassThrough;
  private currentResource: AudioResource | null = null;
  private encoder: any;
  private scratchBuf: Buffer = Buffer.alloc(FRAME_SIZE_BYTES);
  private multiBotState: MultiBotFilterState = { apX: 0, apY: 0, hpLow: 0, hpBand: 0 };

  // Test Beep Engine
  private beepInterval: NodeJS.Timeout | null = null;
  private beepAutoStopTimeout: NodeJS.Timeout | null = null;
  private isBeeping: boolean = false;
  private beepPhase: number = 0;
  private beepPhase2: number = 0;
  private currentBeepState: TestBeepState = {
    active: false,
    freq: 2800,
    wave: 'square',
    durationMs: 1500,
    gain: 1.0,
  };

  private outputVolume: number = 3.0; // Default 3x overdrive target (max 8x)

  public static readonly FRAME_SIZE_BYTES = FRAME_SIZE_BYTES;
  public static readonly FRAME_INTERVAL_MS = 20;

  private isSpeaking: boolean = false;
  private isPriming: boolean = false;
  private primeBuffer: Buffer[] = [];
  private primeFlushTimeout: NodeJS.Timeout | null = null;

  // Stats
  private stats: StreamStats = {
    bytesReceived: 0,
    packetsReceived: 0,
    packetsDispatched: 0,
    silencePacketsDispatched: 0,
    bufferQueueSize: 0,
    isTransmitting: false,
    sampleRate: 48000,
    channels: 2,
    bitrateKbps: 1536,
  };

  constructor() {
    super();
    this.encoder = createStudioOpusEncoder();
    // Object-mode zero-transform Opus queue: eliminates VolumeTransformer (85ms buffer) & duplicate encoder drift
    this.passThrough = new PassThrough({
      objectMode: true,
      highWaterMark: 8,
    });
  }

  public getResource(): AudioResource {
    if (!this.currentResource || this.currentResource.ended || this.passThrough.destroyed || this.passThrough.writableEnded) {
      return this.recreateResource();
    }
    return this.currentResource;
  }

  public recreateResource(): AudioResource {
    try {
      this.passThrough.end();
      this.passThrough.destroy();
    } catch {}

    this.passThrough = new PassThrough({
      objectMode: true,
      highWaterMark: 8,
    });
    this.currentResource = createAudioResource(this.passThrough, {
      inputType: StreamType.Opus,
      inlineVolume: false,
    });
    // Prime stream started=true immediately; @discordjs/voice handles empty-queue silence natively
    // without injecting silence frames mid-speech during network jitter.
    try {
      this.passThrough.write(OPUS_SILENCE_FRAME);
      this.stats.silencePacketsDispatched++;
    } catch {}

    return this.currentResource;
  }

  public setVolume(vol: number): void {
    // Dynamic output gain range [0.1, 8.0] (3x default, 8x max overdrive)
    this.outputVolume = Math.max(0.1, Math.min(8.0, vol));
  }

  public getVolume(): number {
    return this.outputVolume;
  }

  public flushQueue(): void {
    if (this.primeFlushTimeout) {
      clearTimeout(this.primeFlushTimeout);
      this.primeFlushTimeout = null;
    }
    this.primeBuffer = [];
    this.isPriming = false;
    try {
      while (this.passThrough.readableLength > 0) {
        this.passThrough.read();
      }
    } catch {}
  }

  private releasePrimeBuffer(): void {
    if (this.primeFlushTimeout) {
      clearTimeout(this.primeFlushTimeout);
      this.primeFlushTimeout = null;
    }
    this.isPriming = false;
    if (!this.passThrough.destroyed && !this.passThrough.writableEnded) {
      for (const pkt of this.primeBuffer) {
        try {
          this.passThrough.write(pkt);
          this.stats.packetsDispatched++;
        } catch {}
      }
    }
    this.primeBuffer = [];
  }

  public setSpeakingState(speaking: boolean) {
    this.isSpeaking = speaking;
    this.stats.isTransmitting = speaking;

    if (speaking) {
      // Flush stale frames then arm 3-packet (60ms) adaptive jitter cushion to eliminate Render network lag stutters
      this.flushQueue();
      this.isPriming = true;
      this.primeFlushTimeout = setTimeout(() => {
        if (this.isPriming) this.releasePrimeBuffer();
      }, 90);
    } else if (!this.passThrough.destroyed && !this.passThrough.writableEnded) {
      this.releasePrimeBuffer();
      // Send 3 clean Opus silence packets on release so Discord ends speaking indicator cleanly
      for (let i = 0; i < 3; i++) {
        try {
          this.passThrough.write(OPUS_SILENCE_FRAME);
          this.stats.silencePacketsDispatched++;
        } catch {}
      }
    }

    this.emit('stats', this.getStats());
  }

  public pushOpusPacket(opusPacket: Buffer, rawByteLength: number = FRAME_SIZE_BYTES): void {
    if (this.isBeeping) return;

    this.stats.bytesReceived += rawByteLength;
    this.stats.packetsReceived++;

    if (this.passThrough.destroyed || this.passThrough.writableEnded) return;

    if (this.isPriming) {
      this.primeBuffer.push(opusPacket);
      if (this.primeBuffer.length >= 3) {
        this.releasePrimeBuffer();
      }
      this.stats.isTransmitting = true;
      return;
    }

    // Smooth 240ms burst ceiling: trim excess only above 12 queued packets
    while (this.passThrough.readableLength >= 12) {
      this.passThrough.read();
    }

    try {
      this.passThrough.write(opusPacket);
      this.stats.packetsDispatched++;
      this.stats.isTransmitting = true;
    } catch {}
  }

  public pushAudioChunk(chunk: Buffer | ArrayBuffer, slotIndex: number = 0, totalBots: number = 1) {
    if (this.isBeeping) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const opusPacket = totalBots > 1
      ? encodePcmFrameForSlot(this.encoder, buf, this.outputVolume, slotIndex, totalBots, this.multiBotState, this.scratchBuf)
      : encodePcmFrameToOpus(this.encoder, buf, this.outputVolume, this.scratchBuf);
    this.pushOpusPacket(opusPacket, buf.length);
  }

  public getBeepState(): TestBeepState {
    return { ...this.currentBeepState };
  }

  public startBeep(options?: TestBeepOptions): TestBeepState {
    this.stopBeep(false);

    const freq = options?.freq ?? 2800;
    const wave = options?.wave ?? 'square';
    const durationMs = options?.durationMs ?? 1500;
    const gain = options?.gain ?? 1.0;

    this.isBeeping = true;
    this.currentBeepState = {
      active: true,
      freq,
      wave,
      durationMs,
      gain,
    };

    console.log(`[AudioStreamer] Starting high-pitch test beep: ${freq}Hz, wave=${wave}, gain=${gain}, duration=${durationMs}ms`);

    const SAMPLES_PER_FRAME = 960;
    const phaseStep = (2 * Math.PI * freq) / 48000;
    const phaseStep2 = (2 * Math.PI * (freq * 1.25)) / 48000;
    const frameBuf = Buffer.alloc(FRAME_SIZE_BYTES);

    this.beepInterval = setInterval(() => {
      if (!this.isBeeping || this.passThrough.destroyed || this.passThrough.writableEnded) {
        return;
      }

      for (let i = 0; i < SAMPLES_PER_FRAME; i++) {
        let s = 0;
        if (wave === 'sine') {
          s = Math.sin(this.beepPhase);
        } else if (wave === 'square') {
          s = Math.sin(this.beepPhase) >= 0 ? 0.96 : -0.96;
        } else if (wave === 'sawtooth') {
          s = (this.beepPhase / Math.PI) - 1.0;
        } else if (wave === 'dual') {
          const s1 = Math.sin(this.beepPhase) >= 0 ? 0.55 : -0.55;
          const s2 = Math.sin(this.beepPhase2) >= 0 ? 0.40 : -0.40;
          s = s1 + s2;
        }

        this.beepPhase = (this.beepPhase + phaseStep) % (2 * Math.PI);
        this.beepPhase2 = (this.beepPhase2 + phaseStep2) % (2 * Math.PI);

        const sampleVal = Math.max(-0.9999, Math.min(0.9999, s * gain));
        const int16 = Math.floor(sampleVal * 32760);

        const offset = i * 4;
        frameBuf.writeInt16LE(int16, offset);
        frameBuf.writeInt16LE(int16, offset + 2);
      }

      try {
        const packet = encodePcmFrameToOpus(this.encoder, frameBuf, 1.0);
        while (this.passThrough.readableLength >= 5) {
          this.passThrough.read();
        }
        this.passThrough.write(packet);
        this.stats.bytesReceived += FRAME_SIZE_BYTES;
        this.stats.packetsDispatched++;
        this.stats.isTransmitting = true;
      } catch (err) {
        console.error('[AudioStreamer] Error writing beep frame:', err);
      }
    }, LiveAudioStreamer.FRAME_INTERVAL_MS);

    if (durationMs > 0) {
      this.beepAutoStopTimeout = setTimeout(() => {
        this.stopBeep(true);
      }, durationMs);
    }

    this.emit('beep_state', this.getBeepState());
    return this.getBeepState();
  }

  public stopBeep(notify: boolean = true): TestBeepState {
    if (this.beepInterval) {
      clearInterval(this.beepInterval);
      this.beepInterval = null;
    }
    if (this.beepAutoStopTimeout) {
      clearTimeout(this.beepAutoStopTimeout);
      this.beepAutoStopTimeout = null;
    }

    if (this.isBeeping) {
      this.isBeeping = false;
      this.currentBeepState.active = false;
      console.log('[AudioStreamer] Stopped high-pitch test beep.');

      if (!this.passThrough.destroyed && !this.passThrough.writableEnded) {
        for (let i = 0; i < 3; i++) {
          try {
            this.passThrough.write(OPUS_SILENCE_FRAME);
            this.stats.silencePacketsDispatched++;
          } catch {}
        }
      }

      if (notify) {
        this.emit('beep_state', this.getBeepState());
      }
    }

    return this.getBeepState();
  }

  public getStats(): StreamStats {
    return {
      ...this.stats,
      bufferQueueSize: this.passThrough.readableLength,
    };
  }

  public destroy() {
    this.stopBeep(false);
    this.flushQueue();
    try {
      this.passThrough.destroy();
    } catch {}
  }
}
