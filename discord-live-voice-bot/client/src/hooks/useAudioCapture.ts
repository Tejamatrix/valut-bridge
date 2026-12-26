import { useState, useEffect, useRef, useCallback } from 'react';
import { Rnnoise, DenoiseState } from '@shiguredo/rnnoise-wasm';
import type { SpeakMode, GodXParams, BikeExhaustConfig, JetEngineConfig, VoiceFxConfig } from '../types';
import { BikeExhaustSynth } from '../utils/bikeExhaustSynth';
import { JetEngineSynth } from '../utils/jetEngineSynth';
import { VoicePitchFxEngine } from '../utils/voicePitchFx';

interface AudioCaptureProps {
  onAudioChunk: (chunk: ArrayBuffer) => void;
  onPttStateChange: (speaking: boolean) => void;
  bikeExhaustConfig?: BikeExhaustConfig;
  jetEngineConfig?: JetEngineConfig;
}

const WAV_RECORD_SECONDS = 10;
const SAMPLE_RATE = 48000;
const WAV_TOTAL_SAMPLES = SAMPLE_RATE * WAV_RECORD_SECONDS;

// Fast rational Pade soft-clipper (~4.6x faster than Math.tanh, identical smooth curve)
function fastTanh(x: number): number {
  if (x > 2.95) return 0.995;
  if (x < -2.95) return -0.995;
  const x2 = x * x;
  return (x * (27.0 + x2)) / (27.0 + 9.0 * x2);
}

function buildWavBlob(interleavedPcm: Int16Array, totalSamplesPerChannel: number, sampleRate: number, channels: number): Blob {
  const dataByteLength = totalSamplesPerChannel * channels * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // AudioFormat = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const dst = new Int16Array(buffer, 44, totalSamplesPerChannel * channels);
  dst.set(interleavedPcm.subarray(0, totalSamplesPerChannel * channels));
  return new Blob([buffer], { type: 'audio/wav' });
}

export const GODX_PRESETS = {
  nuke: {
    gain: 350,
    talkset: 0.45,   // Sculpted 5-band Studio EQ Max (-0.2 dBFS brickwall loud, zero muddy buzz)
    dominance: 1.00, // Maximum 2.0kHz + 3.5kHz + 7.5kHz ear-canal piercing EQ
    punch: 1.00,     // Maximum 150Hz sub-chest punch (split-band limited)
    wide: 0.0,       // Dual-mono phase-locked for max lobby SPL
    echo: 0.78,      // Booming dual-tap stadium background echo
    reverb: 0.92,    // Lush full arena reverb
    boost: 1.00,
    gate: 0.0,       // Base -45 dBFS 4:1 gate always active before AGC/EQ
  },
  demon: {
    gain: 300,
    talkset: 0.55,
    dominance: 0.95,
    punch: 1.00,
    wide: 0.25,
    echo: 0.85,
    reverb: 1.00,
    boost: 1.00,
    gate: 0.0,
  },
  scream: {
    gain: 380,
    talkset: 0.95,
    dominance: 1.00,
    punch: 0.90,
    wide: 0.0,
    echo: 0.72,
    reverb: 0.88,
    boost: 1.00,
    gate: 0.0,
  },
  clean: {
    gain: 140,
    talkset: 0.15,
    dominance: 0.65,
    punch: 0.50,
    wide: 0.25,
    echo: 0.32,
    reverb: 0.75,
    boost: 0.35,
    gate: 0.0,
  },
};

export function useAudioCapture({ onAudioChunk, onPttStateChange, bikeExhaustConfig, jetEngineConfig }: AudioCaptureProps) {
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [speakMode, setSpeakMode] = useState<SpeakMode>('ptt');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [micActive, setMicActive] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [decibels, setDecibels] = useState<number>(-100);
  const [micError, setMicError] = useState<string | null>(null);
  const [volumeMultiplier, setVolumeMultiplierState] = useState<number>(3.0); // Default 3x overdrive (max 8x)
  const volumeMultiplierRef = useRef<number>(3.0);

  // RNNoise WASM + DSP Bypass + Anti-Overlap Cut-Through + War Crusher toggles
  const [rnnoiseEnabled, setRnnoiseEnabled] = useState<boolean>(true);
  const [rnnoiseReady, setRnnoiseReady] = useState<boolean>(false);
  const [dspBypass, setDspBypass] = useState<boolean>(false);
  const [cutThroughMode, setCutThroughMode] = useState<boolean>(false);
  const [warMode, setWarMode] = useState<boolean>(true);
  const [voiceFx, setVoiceFx] = useState<VoiceFxConfig>({
    mode: 'off',
    chipmunkPitch: 1.85,
    autotuneScale: 'minor',
    autotuneSnap: 0.95,
    autotuneLoudBoost: 1.50,
  });
  const rnnoiseEnabledRef = useRef<boolean>(true);
  const dspBypassRef = useRef<boolean>(false);
  const cutThroughRef = useRef<boolean>(false);
  const warModeRef = useRef<boolean>(true);
  const voiceFxRef = useRef<VoiceFxConfig>(voiceFx);

  // SNR & Noise Floor Readouts (Target: >= 35 dB difference)
  const [noiseFloorDb, setNoiseFloorDb] = useState<number>(-100);
  const [speechRmsDb, setSpeechRmsDb] = useState<number>(-100);
  const [snrDeltaDb, setSnrDeltaDb] = useState<number>(0);
  const [rnnoiseVad, setRnnoiseVad] = useState<number>(0);
  const snrResetFlagRef = useRef<boolean>(false);

  // 10-second WAV Recorder for A/B testing (Processed vs Bypass)
  const [isRecordingWav, setIsRecordingWav] = useState<boolean>(false);
  const [wavProgressSec, setWavProgressSec] = useState<number>(0);
  const [recordedWavUrl, setRecordedWavUrl] = useState<string | null>(null);
  const [recordedModeLabel, setRecordedModeLabel] = useState<string>('');
  const wavRecRef = useRef<{
    active: boolean;
    buffer: Int16Array | null;
    framesWritten: number;
    label: string;
  }>({ active: false, buffer: null, framesWritten: 0, label: '' });

  const setVolumeMultiplier = useCallback((val: number) => {
    const clamped = Math.max(0.1, Math.min(8.0, val));
    setVolumeMultiplierState(clamped);
    volumeMultiplierRef.current = clamped;
  }, []);

  useEffect(() => {
    rnnoiseEnabledRef.current = rnnoiseEnabled;
  }, [rnnoiseEnabled]);

  useEffect(() => {
    dspBypassRef.current = dspBypass;
  }, [dspBypass]);

  useEffect(() => {
    cutThroughRef.current = cutThroughMode;
  }, [cutThroughMode]);

  useEffect(() => {
    warModeRef.current = warMode;
  }, [warMode]);

  useEffect(() => {
    voiceFxRef.current = voiceFx;
  }, [voiceFx]);

  // Studio EQ Max + Stadium Echo defaults: sculpted 5-band EQ brickwall loudness + massive background echo & reverb
  const [params, setParams] = useState<GodXParams>({
    gain: 350,
    echo: 0.78,
    reverb: 0.92,
    talkset: 0.45,
    dominance: 1.00,
    boost: 1.00,
    punch: 1.00,
    wide: 0.0,
    gate: 0.0,
  });

  const paramsRef = useRef<GodXParams>(params);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const isSpeakingRef = useRef<boolean>(false);
  const rnnoiseRef = useRef<Rnnoise | null>(null);
  const denoiseStateRef = useRef<DenoiseState | null>(null);
  const bikeConfigRef = useRef<BikeExhaustConfig | undefined>(bikeExhaustConfig);
  const bikeSynthRef = useRef<BikeExhaustSynth>(new BikeExhaustSynth(SAMPLE_RATE));
  const lastShotNonceRef = useRef<number>(bikeExhaustConfig?.shotNonce ?? 0);
  const jetConfigRef = useRef<JetEngineConfig | undefined>(jetEngineConfig);
  const jetSynthRef = useRef<JetEngineSynth>(new JetEngineSynth(SAMPLE_RATE));
  const lastBoomNonceRef = useRef<number>(jetEngineConfig?.boomNonce ?? 0);
  const voiceFxEngineRef = useRef<VoicePitchFxEngine>(new VoicePitchFxEngine(SAMPLE_RATE));

  useEffect(() => {
    bikeConfigRef.current = bikeExhaustConfig;
    if (bikeExhaustConfig && bikeExhaustConfig.shotNonce !== lastShotNonceRef.current) {
      lastShotNonceRef.current = bikeExhaustConfig.shotNonce;
      bikeSynthRef.current.triggerShot(2);
    }
  }, [bikeExhaustConfig]);

  useEffect(() => {
    jetConfigRef.current = jetEngineConfig;
    if (jetEngineConfig && jetEngineConfig.boomNonce !== lastBoomNonceRef.current) {
      lastBoomNonceRef.current = jetEngineConfig.boomNonce;
      jetSynthRef.current.triggerSonicBoom();
    }
  }, [jetEngineConfig]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const updateParam = useCallback(<K extends keyof GodXParams>(key: K, val: GodXParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: val }));
  }, []);

  const applyPreset = useCallback((presetName: keyof typeof GODX_PRESETS) => {
    const preset = GODX_PRESETS[presetName];
    if (preset) {
      setParams({ ...preset });
      setWarMode(presetName !== 'clean');
    }
  }, []);

  // Enumerate input devices
  const refreshDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === 'audioinput');
      setAudioDevices(audioInputs);
      if (audioInputs.length > 0 && !audioInputs.some((d) => d.deviceId === selectedDeviceId)) {
        setSelectedDeviceId(audioInputs[0].deviceId);
      }
    } catch (err: any) {
      console.warn('Could not enumerate audio devices:', err.message);
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices.ondevicechange = refreshDevices;
    return () => {
      navigator.mediaDevices.ondevicechange = null;
    };
  }, [refreshDevices]);

  // Start microphone with GOD-X APEX DSP Pipeline
  const startMic = useCallback(async (deviceId?: string) => {
    setMicError(null);
    try {
      stopMic();

      const targetDeviceId = deviceId || selectedDeviceId;

      // Strip ALL WebRTC filters for pure unfiltered digital power
      const constraints: any = {
        audio: {
          deviceId: targetDeviceId && targetDeviceId !== 'default' ? { exact: targetDeviceId } : undefined,
          sampleRate: 48000,
          channelCount: 2,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          googEchoCancellation: false,
          googNoiseSuppression: false,
          googAutoGainControl: false,
          googHighpassFilter: false,
          googTypingNoiseDetection: false,
        },
        video: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      mediaStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 48000,
        latencyHint: 'interactive',
      });
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      audioContextRef.current = audioCtx;

      const sourceNode = audioCtx.createMediaStreamSource(stream);

      // Analyser Node for live visualizer
      const analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 256;
      analyserNode.smoothingTimeConstant = 0.35;
      analyserNodeRef.current = analyserNode;

      // ScriptProcessor(1024) gives smooth 21.3ms steady 1-frame cadence (halves burst jitter vs 2048)
      const processor = audioCtx.createScriptProcessor(1024, 1, 2);
      processorNodeRef.current = processor;

      // DSP STATE BUFFERS (Power-of-2 bitmask echo buffer eliminates % ops; 65536 samples = 1.365s)
      const echoBufSize = 65536;
      const echoBufMask = echoBufSize - 1;
      const echoBufL = new Float32Array(echoBufSize);
      const echoBufR = new Float32Array(echoBufSize);
      let echoPtr = 0;

      // 48kHz Stereo Schroeder/Freeverb Comb & Allpass Tanks (4 combs + 2 allpasses per channel)
      const combLengthsL = [1214, 1475, 1622, 1759];
      const combLengthsR = [1237, 1498, 1645, 1782];
      const combBufsL = combLengthsL.map((len) => new Float32Array(len));
      const combBufsR = combLengthsR.map((len) => new Float32Array(len));
      const combPtrsL = new Int32Array(4);
      const combPtrsR = new Int32Array(4);
      const combDampL = new Float32Array(4);
      const combDampR = new Float32Array(4);

      const apLengthsL = [245, 606];
      const apLengthsR = [268, 629];
      const apBufsL = apLengthsL.map((len) => new Float32Array(len));
      const apBufsR = apLengthsR.map((len) => new Float32Array(len));
      const apPtrsL = new Int32Array(2);
      const apPtrsR = new Int32Array(2);

      let wetLp = 0;
      let wetEchoLp = 0;
      let dryDuckEnv = 0;
      const duckAtt = Math.exp(-1 / (SAMPLE_RATE * 0.003));
      const duckRel = Math.exp(-1 / (SAMPLE_RATE * 0.065));

      const haasSize = 1440;
      const haasBuf = new Float32Array(haasSize);
      let haasPtr = 0;

      let dcIn = 0;
      let dcOut = 0;
      let hpLow = 0;
      let hpBand = 0;
      let cutHpLow = 0;
      let cutHpBand = 0;
      let crispLow = 0;
      let crispBand = 0;
      let coreLow = 0;
      let coreBand = 0;
      let postCoreLow = 0;
      let postCoreBand = 0;
      let postCrispLow = 0;
      let postCrispBand = 0;
      let presLow = 0;
      let presBand = 0;
      let bassLow = 0;
      let bassBand = 0;
      let mudLow = 0;
      let mudBand = 0;
      let airLp = 0;
      let splitLp = 0;
      let exhaustLp = 0;
      let jetLow = 0;
      let jetBand = 0;

      // Noise Gate BEFORE AGC: -45 dBFS, 4:1, 5ms attack, 240ms hold (prevents inter-syllable chopping), 260ms release
      const gateRmsCoef = Math.exp(-1 / (SAMPLE_RATE * 0.010));
      const gateGainAtt = Math.exp(-1 / (SAMPLE_RATE * 0.005));
      const gateGainRel = Math.exp(-1 / (SAMPLE_RATE * 0.260));
      const gateHoldMax = Math.round(SAMPLE_RATE * 0.240);
      let gateRmsSq = 0.0;
      let gateGain = 0.001;
      let gateHoldSamples = 0;

      // AGC: max lift 8x, 5ms attack, 200ms release
      const agcAtt = Math.exp(-1 / (SAMPLE_RATE * 0.005));
      const agcRel = Math.exp(-1 / (SAMPLE_RATE * 0.200));
      let agcEnv = 0.01;
      let agcGain = 1.0;

      // Normal Compressor (replaces pow 0.16/0.20): -18 dBFS threshold, 3:1 ratio, 5ms attack, 200ms release
      const compThreshDb = -18.0;
      const compSlope = 1.0 - 1.0 / 3.0; // 2/3 above threshold
      const compAtt = Math.exp(-1 / (SAMPLE_RATE * 0.005));
      const compRel = Math.exp(-1 / (SAMPLE_RATE * 0.200));
      let compEnv = 0.0;

      const fCrisp = 0.575;
      const qCrisp = 1.2;
      const fCore = 0.286;
      const qCore = 1.0;
      const fBass = 0.0235;
      const qBass = 0.9;

      // RNNoise 480-sample (10ms) frame staging + 960-sample (20ms) Discord frame accumulator
      const RNNOISE_FRAME = 480;
      const rnInBuf = new Float32Array(RNNOISE_FRAME);
      const rnWorkBuf = new Float32Array(RNNOISE_FRAME);
      let rnInCount = 0;

      const SAMPLES_PER_FRAME = 960;
      const frameBufferL = new Float32Array(SAMPLES_PER_FRAME);
      const frameBufferR = new Float32Array(SAMPLES_PER_FRAME);
      const monoOutInt16 = new Int16Array(SAMPLES_PER_FRAME);
      const stereoOutInt16 = new Int16Array(SAMPLES_PER_FRAME * 2);
      let frameIndex = 0;
      let lastLevelUpdate = 0;
      let lastVadVal = 0;

      // Noise-floor vs Speech RMS EMA trackers (linear squared)
      let noiseFloorSq = 0;
      let speechRmsSq = 0;
      let hasNoiseSample = false;
      let hasSpeechSample = false;

      // Initialize RNNoise WASM asynchronously as first stage
      (async () => {
        try {
          if (!rnnoiseRef.current) {
            rnnoiseRef.current = await Rnnoise.load();
          }
          if (audioContextRef.current === audioCtx && !denoiseStateRef.current) {
            denoiseStateRef.current = rnnoiseRef.current.createDenoiseState();
            setRnnoiseReady(true);
          }
        } catch (rnErr: any) {
          console.warn('[RNNoise] WASM init notice:', rnErr?.message || rnErr);
          setRnnoiseReady(false);
        }
      })();

      processor.onaudioprocess = (e) => {
        if (snrResetFlagRef.current) {
          snrResetFlagRef.current = false;
          noiseFloorSq = 0;
          speechRmsSq = 0;
          hasNoiseSample = false;
          hasSpeechSample = false;
          setNoiseFloorDb(-100);
          setSpeechRmsDb(-100);
          setSnrDeltaDb(0);
        }

        const inputData = e.inputBuffer.getChannelData(0);
        const inputLen = inputData.length;

        const p = paramsRef.current;
        const g = p.gain;
        const echoParam = p.echo;
        const reverbParam = p.reverb ?? 0;
        const t = p.talkset;
        const dom = p.dominance;
        const b = p.boost;
        const punch = p.punch;
        const wide = p.wide;
        const extraGateOffsetDb = p.gate * 20.0; // -45 dBFS base, slider can tighten up to -25 dBFS
        const gateThresh = Math.pow(10, (-45.0 + extraGateOffsetDb) / 20.0);
        const gateThreshSq = gateThresh * gateThresh;
        const overdrive = Math.max(0.1, Math.min(8.0, volumeMultiplierRef.current || 3.0));
        const isBypassed = dspBypassRef.current;
        const isCutThrough = cutThroughRef.current;
        const isWarMode = warModeRef.current;
        const vfxCfg = voiceFxRef.current;
        const isStereoOutput = wide > 0.01;
        const useRnnoise = !isBypassed && rnnoiseEnabledRef.current && Boolean(denoiseStateRef.current);

        // Dominating preamp trim from gain/boost (only operates on post-gate vocal)
        const trimDrive = (0.85 + (g / 250.0) * 0.85) * (1.0 + b * 0.45);

        let maxSamplePeak = 0;

        const process480Frame = () => {
          // Measure raw pre-RNNoise block RMS for speech vs silence classification
          let rawSq = 0;
          for (let j = 0; j < RNNOISE_FRAME; j++) {
            const rv = rnInBuf[j];
            rawSq += rv * rv;
          }
          const rawBlockRms = Math.sqrt(rawSq / RNNOISE_FRAME);

          // Stage 1: RNNoise (WASM) — Consistent denoising without abrupt threshold-jump pumping
          if (useRnnoise && denoiseStateRef.current) {
            for (let j = 0; j < RNNOISE_FRAME; j++) {
              rnWorkBuf[j] = rnInBuf[j] * 32768.0;
            }
            lastVadVal = denoiseStateRef.current.processFrame(rnWorkBuf);
            for (let j = 0; j < RNNOISE_FRAME; j++) {
              rnWorkBuf[j] = rnWorkBuf[j] / 32768.0;
            }
          } else {
            rnWorkBuf.set(rnInBuf);
            lastVadVal = 0;
          }

          let outBlockSq = 0;

          for (let j = 0; j < RNNOISE_FRAME; j++) {
            let leftSample: number;
            let rightSample: number;

            if (isBypassed) {
              // Raw A/B Bypass path
              const rawS = Math.max(-0.9999, Math.min(0.9999, rnWorkBuf[j]));
              leftSample = rawS;
              rightSample = rawS;
            } else {
              let s = rnWorkBuf[j];

              // DC Blocker + 60Hz sub-rumble high-pass
              const dc = s - dcIn + 0.996 * dcOut;
              dcIn = s;
              dcOut = isNaN(dc) ? 0 : dc;
              s = dcOut;

              const hpHigh = s - hpLow - 0.707 * hpBand;
              hpBand += 0.0078 * hpHigh;
              hpLow += 0.0078 * hpBand;
              s = isNaN(hpHigh) ? s : hpHigh;

              // Stage 2: Noise Gate BEFORE AGC (-45 dBFS, 4:1, 5ms attack, 240ms hold, 260ms release)
              gateRmsSq = gateRmsCoef * gateRmsSq + (1.0 - gateRmsCoef) * (s * s);
              let targetGateGain = 1.0;
              if (gateRmsSq >= gateThreshSq) {
                gateHoldSamples = gateHoldMax;
                targetGateGain = 1.0;
              } else if (gateHoldSamples > 0) {
                gateHoldSamples--;
                targetGateGain = 1.0;
              } else {
                const ratioNorm = Math.max(1e-4, Math.sqrt(gateRmsSq) / gateThresh);
                targetGateGain = ratioNorm * ratioNorm * ratioNorm; // 4:1 downward expansion
              }
              gateGain = targetGateGain > gateGain
                ? gateGainAtt * gateGain + (1.0 - gateGainAtt) * targetGateGain
                : gateGainRel * gateGain + (1.0 - gateGainRel) * targetGateGain;
              s *= gateGain;

              // Stage 3: AGC (max lift 8x, 200ms release)
              const absA = Math.abs(s);
              agcEnv = absA > agcEnv
                ? agcAtt * agcEnv + (1.0 - agcAtt) * absA
                : agcRel * agcEnv + (1.0 - agcRel) * absA;
              const targetAgc = agcEnv > 0.003 ? Math.min(8.0, 0.44 / (agcEnv + 0.01)) : 1.0;
              agcGain = targetAgc > agcGain
                ? agcAtt * agcGain + (1.0 - agcAtt) * targetAgc
                : agcRel * agcGain + (1.0 - agcRel) * targetAgc;
              s *= agcGain;

              // Stage 3.5: High-Pitch Beep-Chipmunk / Loud Autotune Pitch Processor
              if (vfxCfg.mode !== 'off') {
                s = voiceFxEngineRef.current.processSample(s, vfxCfg);
              }

              // Stage 4: Commanding Vocal Presence EQ (Chest Punch, 2.2kHz Authority, 4.5kHz Cut)
              const highCore = s - coreLow - qCore * coreBand;
              const bandCore = coreBand + fCore * highCore;
              const lowCore = coreLow + fCore * bandCore;
              coreLow = isNaN(lowCore) ? 0 : lowCore;
              coreBand = isNaN(bandCore) ? 0 : bandCore;

              const highCrisp = s - crispLow - qCrisp * crispBand;
              const bandCrisp = crispBand + fCrisp * highCrisp;
              const lowCrisp = crispLow + fCrisp * bandCrisp;
              crispLow = isNaN(lowCrisp) ? 0 : lowCrisp;
              crispBand = isNaN(bandCrisp) ? 0 : bandCrisp;

              const highB = s - bassLow - qBass * bassBand;
              const bandB = bassBand + fBass * highB;
              const lowB = bassLow + fBass * bandB;
              bassLow = isNaN(lowB) ? 0 : lowB;
              bassBand = isNaN(bandB) ? 0 : bandB;

              const highP = s - presLow - 1.15 * presBand;
              const bandP = presBand + 0.44 * highP;
              const lowP = presLow + 0.44 * bandP;
              presLow = isNaN(lowP) ? 0 : lowP;
              presBand = isNaN(bandP) ? 0 : bandP;

              let dryS = 0;
              // Smooth continuous presence when speaking (>= 0.05), zero-hiss squared drop when gate closes
              const speechPresence = gateGain > 0.05
                ? Math.min(1.0, (gateGain - 0.05) / 0.85)
                : gateGain * gateGain;

              if (isWarMode) {
                // 5-BAND SCULPTED STUDIO EQUALIZER + 2-BAND SPLIT MASTERING LIMITER:
                // Replaces random square-wave fuzz with surgical EQ loudness (-0.6 dBFS vocal clarity, -2.1 dBFS chest bass, -7.4 dBFS 400Hz mud scoop)
                const mudHigh = s - mudLow - 1.1 * mudBand;
                mudBand = isNaN(mudHigh) ? 0 : mudBand + 0.052 * mudHigh;
                mudLow = isNaN(mudBand) ? 0 : mudLow + 0.052 * mudBand;

                // Crisp 7.5 kHz air high-shelf (1-pole unconditionally stable)
                airLp += 0.625 * (s - airLp);
                const airBand = isNaN(airLp) ? 0 : (s - airLp);

                const bassWeight = isCutThrough ? 1.5 : 4.6;
                let eqS = s
                  - 0.54 * mudBand
                  + coreBand * (2.8 * dom)
                  + presBand * (3.2 * dom)
                  + airBand * (1.8 * dom)
                  + (bassLow * 1.5 + bassBand) * (bassWeight * punch);

                if (isCutThrough) {
                  const cHp = eqS - cutHpLow - 0.707 * cutHpBand;
                  cutHpBand += 0.019 * cHp;
                  cutHpLow += 0.019 * cutHpBand;
                  eqS = isNaN(cHp) ? eqS : cHp;
                }

                // Steady gated EQ drive: lifts every syllable straight into the 2-band mastering brickwall (boosted even louder in Autotune mode)
                const autoLoudMul = vfxCfg.mode === 'autotune' ? (vfxCfg.autotuneLoudBoost || 1.5) : 1.0;
                const eqMaster = (150.0 + (g / 300.0) * 320.0) * (1.0 + b * 0.65) * (overdrive / 3.0) * autoLoudMul;
                eqS *= (1.0 + speechPresence * eqMaster);

                // Optional wavefolder texture ONLY when user pushes talkset > 0.60 (e.g. Scream-War)
                if (t > 0.60) {
                  const foldAmt = Math.min(1.0, (t - 0.60) * 2.5);
                  const driven = fastTanh(eqS * (1.0 + foldAmt * 2.5));
                  const folded = Math.sin(driven * (1.0 + foldAmt * 2.8));
                  eqS = (1.0 - foldAmt * 0.35) * eqS + (foldAmt * 0.35) * folded * 3.0;
                }

                // 2-Band Split (~320 Hz): low chest bass never squashes mid/high vocal intelligibility
                splitLp += 0.041 * (eqS - splitLp);
                const lowBand = isNaN(splitLp) ? 0 : splitLp;
                const highBand = eqS - lowBand;

                const lowSat = fastTanh(lowBand * 1.25) * 0.56;
                const highSat = fastTanh(highBand * 1.95) * 0.92;
                let eqMix = lowSat + highSat;

                // Post-limiter presence & crisp air edge for razor-sharp vocal articulation
                const pCoreH = eqMix - postCoreLow - 0.95 * postCoreBand;
                postCoreBand = isNaN(pCoreH) ? 0 : postCoreBand + 0.26 * pCoreH;
                postCoreLow = isNaN(postCoreBand) ? 0 : postCoreLow + 0.26 * postCoreBand;

                const pCrispH = eqMix - postCrispLow - 0.90 * postCrispBand;
                postCrispBand = isNaN(pCrispH) ? 0 : postCrispBand + 0.48 * pCrispH;
                postCrispLow = isNaN(postCrispBand) ? 0 : postCrispLow + 0.48 * postCrispBand;

                eqMix += postCoreBand * (0.42 * dom) + postCrispBand * (0.34 * dom);

                // Cascaded dual-stage clean mastering soft-limiter (fast algebraic Pade): ~ -0.3 dBFS max EQ RMS
                const eqDensity = fastTanh(eqMix * 2.45);
                const mastered = fastTanh(eqDensity * 2.25) * 0.996;
                dryS = isNaN(mastered) ? 0 : speechPresence * mastered + (1.0 - speechPresence) * Math.max(-0.99, Math.min(0.99, eqS * 0.04));
              } else {
                s += (bassLow * 0.45 + bassBand * 0.65) * (punch * (isCutThrough ? 0.35 : 0.72))
                  + coreBand * (1.45 * dom)
                  + crispBand * (1.15 * dom);

                // Optional 150Hz battle mud tighten in Cut-Through mode so sub-bass never competes with vocal cut
                if (isCutThrough) {
                  const cHp = s - cutHpLow - 0.707 * cutHpBand;
                  cutHpBand += 0.019 * cHp;
                  cutHpLow += 0.019 * cutHpBand;
                  s = isNaN(cHp) ? s : cHp;
                }

                // Stage 5: Overdrive (3x default, max 8x) + Talkset (wavefolder disabled unless talkset > 0.6)
                let x = s * trimDrive * overdrive * (1.0 + t * 1.25);
                x = x >= 0 ? Math.tanh(x) : Math.tanh(x * 1.15) / 1.15;
                if (t > 0.6) {
                  const foldAmt = Math.min(1.0, (t - 0.6) * 2.5);
                  const folded = Math.sin(x * (1.0 + foldAmt * 3.5));
                  const blend = foldAmt * 0.4;
                  x = (1.0 - blend) * x + blend * folded;
                }
                s = isNaN(x) ? 0 : x;

                // Stage 6: Normal Compressor (-18 dBFS threshold, 3:1 ratio, 5ms attack, 200ms release)
                const absC = Math.abs(s);
                compEnv = absC > compEnv
                  ? compAtt * compEnv + (1.0 - compAtt) * absC
                  : compRel * compEnv + (1.0 - compRel) * absC;
                const compEnvDb = 20.0 * Math.log10(Math.max(1e-6, compEnv));
                if (compEnvDb > compThreshDb) {
                  const gainReductionDb = (compEnvDb - compThreshDb) * compSlope;
                  s *= Math.pow(10, -gainReductionDb / 20.0);
                }

                // Post-compressor speech articulation shelf (immune to bass-pumping)
                const pHighCore = s - postCoreLow - qCore * postCoreBand;
                const pBandCore = postCoreBand + fCore * pHighCore;
                const pLowCore = postCoreLow + fCore * pBandCore;
                postCoreLow = isNaN(pLowCore) ? 0 : pLowCore;
                postCoreBand = isNaN(pBandCore) ? 0 : pBandCore;

                const pHighCrisp = s - postCrispLow - qCrisp * postCrispBand;
                const pBandCrisp = postCrispBand + fCrisp * pHighCrisp;
                const pLowCrisp = postCrispLow + fCrisp * pBandCrisp;
                postCrispLow = isNaN(pLowCrisp) ? 0 : pLowCrisp;
                postCrispBand = isNaN(pBandCrisp) ? 0 : pBandCrisp;

                const cutBoost = isCutThrough ? 0.65 : 0.25;
                s += postCoreBand * (dom * cutBoost) + postCrispBand * (dom * cutBoost * 0.85);

                // Gate-coupled dual-stage soft density maximizer
                const makeupDrive = 1.0 + speechPresence * (4.2 + b * 3.4 + (g / 160.0) * 2.0);
                const densityStage = Math.tanh(s * makeupDrive);
                dryS = Math.max(-0.995, Math.min(0.995, Math.tanh(densityStage * 1.75)));
              }

              // Bright vocal send + true sidechain ducking so dry EQ stays at -0.3 dBFS while words boom into a full stadium echo tail
              const wetScale = isCutThrough ? 0.32 : 1.0;
              wetLp += 0.45 * (dryS * 0.98 * wetScale - wetLp);
              wetEchoLp += 0.75 * (dryS * 0.98 * wetScale - wetEchoLp);
              const absDry = Math.abs(dryS);
              dryDuckEnv = absDry > dryDuckEnv
                ? duckAtt * dryDuckEnv + (1.0 - duckAtt) * absDry
                : duckRel * dryDuckEnv + (1.0 - duckRel) * absDry;
              const duckGain = Math.max(0.08, 1.0 - Math.min(0.92, dryDuckEnv * (isCutThrough ? 1.8 : 0.94)));

              // Stage 7A: Booming Dual-Tap Stadium Background Echo (~185ms slap + ~360ms deep bounce, bitmasked power-of-2 ring buffer)
              let echoOutL = 0;
              let echoOutR = 0;
              if (echoParam > 0.01) {
                const delayL = Math.floor(echoParam * 7600) + 6400;   // ~133ms - 291ms
                const delayR = Math.floor(echoParam * 11200) + 9200;  // ~191ms - 425ms
                const deepL = Math.floor(echoParam * 15000) + 14400;  // ~300ms - 612ms stadium tail
                const deepR = Math.floor(echoParam * 18500) + 17200;  // ~358ms - 743ms stadium tail
                const tapL = echoBufL[(echoPtr - delayL) & echoBufMask];
                const tapR = echoBufR[(echoPtr - delayR) & echoBufMask];
                const deepTapL = echoBufL[(echoPtr - deepL) & echoBufMask];
                const deepTapR = echoBufR[(echoPtr - deepR) & echoBufMask];

                const fb = Math.min(0.62, 0.36 + echoParam * 0.26);
                echoBufL[echoPtr] = fastTanh(wetEchoLp * 0.95 + tapR * fb);
                echoBufR[echoPtr] = fastTanh(wetEchoLp * 0.95 + tapL * fb);

                const echoMix = echoParam * 1.35 * duckGain;
                echoOutL = (tapL * 0.72 + deepTapL * 0.52) * echoMix;
                echoOutR = (tapR * 0.72 + deepTapR * 0.52) * echoMix;
              } else {
                echoBufL[echoPtr] = 0;
                echoBufR[echoPtr] = 0;
              }
              echoPtr = (echoPtr + 1) & echoBufMask;

              // Stage 7B: Arena Reverb (4 damped combs + 2 allpass diffusers; computes L only unless Stereo Haas Widener is active = 50% CPU save!)
              let revOutL = 0;
              let revOutR = 0;
              if (reverbParam > 0.01) {
                const revSend = wetLp * 0.50 + (echoOutL + echoOutR) * 0.30;
                const roomFb = 0.80 + reverbParam * 0.14;
                const damp1 = 0.22;
                const damp2 = 1.0 - damp1;

                let sumL = 0;
                let sumR = 0;
                for (let c = 0; c < 4; c++) {
                  const bufL = combBufsL[c];
                  let pL = combPtrsL[c];
                  const outL = bufL[pL];
                  combDampL[c] = outL * damp2 + combDampL[c] * damp1;
                  bufL[pL] = revSend + combDampL[c] * roomFb;
                  if (++pL >= combLengthsL[c]) pL = 0;
                  combPtrsL[c] = pL;
                  sumL += outL;

                  if (isStereoOutput) {
                    const bufR = combBufsR[c];
                    let pR = combPtrsR[c];
                    const outR = bufR[pR];
                    combDampR[c] = outR * damp2 + combDampR[c] * damp1;
                    bufR[pR] = revSend + combDampR[c] * roomFb;
                    if (++pR >= combLengthsR[c]) pR = 0;
                    combPtrsR[c] = pR;
                    sumR += outR;
                  }
                }

                let apL = sumL;
                let apR = sumR;
                for (let a = 0; a < 2; a++) {
                  const abL = apBufsL[a];
                  let idxL = apPtrsL[a];
                  const bOutL = abL[idxL];
                  const newL = -apL + bOutL;
                  abL[idxL] = apL + bOutL * 0.5;
                  if (++idxL >= apLengthsL[a]) idxL = 0;
                  apPtrsL[a] = idxL;
                  apL = newL;

                  if (isStereoOutput) {
                    const abR = apBufsR[a];
                    let idxR = apPtrsR[a];
                    const bOutR = abR[idxR];
                    const newR = -apR + bOutR;
                    abR[idxR] = apR + bOutR * 0.5;
                    if (++idxR >= apLengthsR[a]) idxR = 0;
                    apPtrsR[a] = idxR;
                    apR = newR;
                  }
                }

                const revMix = reverbParam * 1.18 * duckGain;
                revOutL = apL * revMix;
                revOutR = isStereoOutput ? apR * revMix : revOutL;
              }

              // Soft-limit wet echo/reverb bed, then merge into full-scale foreground EQ voice (-0.3 dBFS dry / -3 dBFS echo tail)
              if (isStereoOutput) {
                const wetLimL = fastTanh(echoOutL * 1.35 + revOutL * 1.15);
                const wetLimR = fastTanh(echoOutR * 1.35 + revOutR * 1.15);
                leftSample = fastTanh(dryS * 2.35 + wetLimL * 1.35) * 0.996;
                rightSample = fastTanh(dryS * 2.35 + wetLimR * 1.35) * 0.996;
              } else {
                // Mono fast path: combines both stereo echo taps into 1 crisp full-density channel (halves network payload!)
                const echoCombo = (echoOutL + echoOutR) * 0.58;
                const wetLim = fastTanh(echoCombo * 1.35 + revOutL * 1.15);
                leftSample = fastTanh(dryS * 2.35 + wetLim * 1.35) * 0.996;
                rightSample = leftSample;
              }

              // Optional Mono-Compatible Stereo Widener
              if (wide > 0.01) {
                const midS = 0.5 * (leftSample + rightSample);
                haasBuf[haasPtr] = midS;
                const haasDelay = Math.floor(wide * 420) + 70;
                const haasRead = (haasPtr - haasDelay + haasSize) % haasSize;
                const sideSignal = haasBuf[haasRead] * (wide * 0.28);
                leftSample += sideSignal;
                rightSample -= sideSignal;
                haasPtr = (haasPtr + 1) % haasSize;
              }

              // Keep full-scale (-0.3 dBFS) ceiling without re-squashing through redundant tanh
              leftSample = Math.max(-0.995, Math.min(0.995, leftSample));
              rightSample = Math.max(-0.995, Math.min(0.995, rightSample));

              // Voice-Priority Bike Exhaust Mix: ducks engine & scoops vocal 1.2-4kHz pocket whenever speaking
              const bCfg = bikeConfigRef.current;
              if (bCfg && bCfg.active && bCfg.mixWithMic && isSpeakingRef.current) {
                const exhaustRaw = bikeSynthRef.current.nextSample(bCfg.style, bCfg.targetRpm, bCfg.revving, bCfg.shotsEnabled);
                exhaustLp += 0.14 * (exhaustRaw - exhaustLp);
                const speechActiveBlend = Math.min(1.0, dryDuckEnv * 2.4);
                const carvedExhaust = (1.0 - speechActiveBlend * 0.78) * exhaustRaw + (speechActiveBlend * 0.78) * exhaustLp;
                const exhaustDuck = Math.max(0.16, 1.0 - dryDuckEnv * 1.15);
                const exhaustScale = bCfg.volume * (bCfg.revving ? 0.85 : 0.55) * exhaustDuck;
                const mixedExhaust = carvedExhaust * exhaustScale;
                const voiceGain = 1.0 - (1.0 - exhaustDuck) * 0.05;
                leftSample = leftSample * voiceGain + mixedExhaust;
                rightSample = isStereoOutput ? rightSample * voiceGain + mixedExhaust : leftSample;
              }

              // Airways / Jet Engine Blast Mix: carves 1.2-3.8kHz vocal window during speech so army-plane thunder & voice both slam near 0 dBFS
              const jCfg = jetConfigRef.current;
              if (jCfg && jCfg.active && jCfg.mixWithMic && isSpeakingRef.current) {
                const jetRaw = jetSynthRef.current.nextSample(jCfg.style, jCfg.throttle, jCfg.afterburner, jCfg.screechEnabled);
                const jHigh = jetRaw - jetLow - 0.9 * jetBand;
                jetBand = isNaN(jHigh) ? 0 : jetBand + 0.286 * jHigh;
                jetLow = isNaN(jetBand) ? 0 : jetLow + 0.286 * jetBand;
                const speechActiveBlend = Math.min(1.0, dryDuckEnv * 2.5);
                const isAirways = jCfg.style === 'airways';
                const carvedJet = jetRaw - jetBand * ((isAirways ? 0.96 : 0.92) * speechActiveBlend);
                const jetScale = jCfg.volume * (jCfg.afterburner ? 0.98 : 0.75) * (1.0 - speechActiveBlend * (isAirways ? 0.22 : 0.28));
                const mixedJet = carvedJet * jetScale;
                const vMul = isAirways ? 1.92 : 1.85;
                const jMul = isAirways ? 1.42 : 1.30;
                leftSample = fastTanh(leftSample * vMul + mixedJet * jMul) * 0.996;
                rightSample = isStereoOutput ? fastTanh(rightSample * vMul + mixedJet * jMul) * 0.996 : leftSample;
              }

              leftSample = Math.max(-0.995, Math.min(0.995, leftSample));
              rightSample = Math.max(-0.995, Math.min(0.995, rightSample));
            }

            const monoOut = 0.5 * (leftSample + rightSample);
            outBlockSq += monoOut * monoOut;

            const peak = Math.max(Math.abs(leftSample), Math.abs(rightSample));
            if (peak > maxSamplePeak) maxSamplePeak = peak;

            // Capture into 10s WAV Recorder when active
            const rec = wavRecRef.current;
            if (rec.active && rec.buffer && rec.framesWritten < WAV_TOTAL_SAMPLES) {
              const pIdx = rec.framesWritten * 2;
              rec.buffer[pIdx] = Math.max(-32767, Math.min(32767, Math.floor(leftSample * 32700)));
              rec.buffer[pIdx + 1] = Math.max(-32767, Math.min(32767, Math.floor(rightSample * 32700)));
              rec.framesWritten++;

              if (rec.framesWritten >= WAV_TOTAL_SAMPLES) {
                rec.active = false;
                const wavBlob = buildWavBlob(rec.buffer, WAV_TOTAL_SAMPLES, SAMPLE_RATE, 2);
                const nextUrl = URL.createObjectURL(wavBlob);
                setRecordedWavUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return nextUrl;
                });
                setRecordedModeLabel(rec.label);
                setIsRecordingWav(false);
                setWavProgressSec(WAV_RECORD_SECONDS);
              }
            }

            // Accumulate into exact 960-sample (20ms) Discord frame
            if (isSpeakingRef.current) {
              frameBufferL[frameIndex] = leftSample;
              frameBufferR[frameIndex] = rightSample;
              frameIndex++;

              if (frameIndex === SAMPLES_PER_FRAME) {
                // Use 1,920-byte mono PCM fast-path unless Stereo Haas Widener is active (halves Socket.io upload bandwidth!)
                const sendMono = !isStereoOutput;

                if (sendMono) {
                  for (let sf = 0; sf < SAMPLES_PER_FRAME; sf++) {
                    monoOutInt16[sf] = Math.max(-32767, Math.min(32767, Math.floor(frameBufferL[sf] * 32700)));
                  }
                  onAudioChunk(monoOutInt16.buffer.slice(0));
                } else {
                  for (let sf = 0; sf < SAMPLES_PER_FRAME; sf++) {
                    const outIdx = sf * 2;
                    stereoOutInt16[outIdx] = Math.max(-32767, Math.min(32767, Math.floor(frameBufferL[sf] * 32700)));
                    stereoOutInt16[outIdx + 1] = Math.max(-32767, Math.min(32767, Math.floor(frameBufferR[sf] * 32700)));
                  }
                  onAudioChunk(stereoOutInt16.buffer.slice(0));
                }
                frameIndex = 0;
              }
            } else {
              frameIndex = 0;
            }
          }

          // Update Noise-Floor RMS (silent) vs Speech RMS readouts
          const outBlockSqMean = outBlockSq / RNNOISE_FRAME;
          const isSilentBlock = rawBlockRms < 0.0056 && (!useRnnoise || lastVadVal < 0.35);
          const isSpeechBlock = rawBlockRms >= 0.012 || (useRnnoise && lastVadVal >= 0.65 && rawBlockRms >= 0.005);

          if (isSilentBlock) {
            noiseFloorSq = hasNoiseSample ? noiseFloorSq * 0.90 + outBlockSqMean * 0.10 : outBlockSqMean;
            hasNoiseSample = true;
          } else if (isSpeechBlock) {
            speechRmsSq = hasSpeechSample ? speechRmsSq * 0.85 + outBlockSqMean * 0.15 : outBlockSqMean;
            hasSpeechSample = true;
          }
        };

        for (let i = 0; i < inputLen; i++) {
          rnInBuf[rnInCount++] = inputData[i];
          if (rnInCount === RNNOISE_FRAME) {
            process480Frame();
            rnInCount = 0;
          }
        }

        // Throttled UI telemetry & WAV progress update (250ms + equality guards prevent full-App re-render lag spikes while speaking)
        const now = performance.now();
        if (now - lastLevelUpdate > 250) {
          lastLevelUpdate = now;
          const nextDb = Math.round(maxSamplePeak > 0 ? 20 * Math.log10(maxSamplePeak) : -100);
          const nextLvl = Math.min(100, Math.round(maxSamplePeak * 100));
          setDecibels((prev) => (prev === nextDb ? prev : nextDb));
          setAudioLevel((prev) => (prev === nextLvl ? prev : nextLvl));
          setRnnoiseVad((prev) => (Math.abs(prev - lastVadVal) < 0.05 ? prev : lastVadVal));

          const nDb = hasNoiseSample ? Math.round(20 * Math.log10(Math.max(1e-6, Math.sqrt(noiseFloorSq))) * 10) / 10 : -100;
          const sDb = hasSpeechSample ? Math.round(20 * Math.log10(Math.max(1e-6, Math.sqrt(speechRmsSq))) * 10) / 10 : -100;
          const nextDelta = hasNoiseSample && hasSpeechSample ? Math.round(Math.max(0, sDb - nDb) * 10) / 10 : 0;
          setNoiseFloorDb((prev) => (prev === nDb ? prev : nDb));
          setSpeechRmsDb((prev) => (prev === sDb ? prev : sDb));
          setSnrDeltaDb((prev) => (prev === nextDelta ? prev : nextDelta));

          if (wavRecRef.current.active) {
            setWavProgressSec(Math.min(WAV_RECORD_SECONDS, Math.round((wavRecRef.current.framesWritten / SAMPLE_RATE) * 10) / 10));
          }
        }
      };

      // Connect: Source -> Analyser -> Processor -> Destination (muted)
      sourceNode.connect(analyserNode);
      analyserNode.connect(processor);

      const muteGain = audioCtx.createGain();
      muteGain.gain.setValueAtTime(0, audioCtx.currentTime);
      processor.connect(muteGain);
      muteGain.connect(audioCtx.destination);

      setMicActive(true);
      await refreshDevices();
    } catch (err: any) {
      console.error('[AudioCapture] Mic capture failed:', err);
      setMicError(`Microphone access error: ${err.message}`);
      setMicActive(false);
    }
  }, [onAudioChunk, refreshDevices, selectedDeviceId]);

  const stopMic = useCallback(() => {
    if (wavRecRef.current.active) {
      wavRecRef.current.active = false;
      setIsRecordingWav(false);
    }
    if (denoiseStateRef.current) {
      try {
        denoiseStateRef.current.destroy();
      } catch {}
      denoiseStateRef.current = null;
      setRnnoiseReady(false);
    }
    if (processorNodeRef.current) {
      processorNodeRef.current.disconnect();
      processorNodeRef.current = null;
    }
    if (analyserNodeRef.current) {
      analyserNodeRef.current.disconnect();
      analyserNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setMicActive(false);
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    onPttStateChange(false);
  }, [onPttStateChange]);

  const startWavRecording = useCallback(() => {
    if (!micActive) return;
    const modeLabel = dspBypassRef.current
      ? 'Bypass (Raw Mic)'
      : `Processed (RNNoise ${rnnoiseEnabledRef.current ? 'ON' : 'OFF'}, ${(volumeMultiplierRef.current || 3).toFixed(1)}x)`;
    wavRecRef.current = {
      active: true,
      buffer: new Int16Array(WAV_TOTAL_SAMPLES * 2),
      framesWritten: 0,
      label: modeLabel,
    };
    setWavProgressSec(0);
    setIsRecordingWav(true);
  }, [micActive]);

  const stopWavRecording = useCallback(() => {
    const rec = wavRecRef.current;
    if (!rec.active || !rec.buffer) return;
    rec.active = false;
    setIsRecordingWav(false);
    if (rec.framesWritten > 0) {
      const wavBlob = buildWavBlob(rec.buffer, rec.framesWritten, SAMPLE_RATE, 2);
      const nextUrl = URL.createObjectURL(wavBlob);
      setRecordedWavUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setRecordedModeLabel(rec.label);
    }
  }, []);

  const clearRecordedWav = useCallback(() => {
    setRecordedWavUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRecordedModeLabel('');
    setWavProgressSec(0);
  }, []);

  const resetSnrMetrics = useCallback(() => {
    snrResetFlagRef.current = true;
    setNoiseFloorDb(-100);
    setSpeechRmsDb(-100);
    setSnrDeltaDb(0);
  }, []);

  const setSpeaking = useCallback((speaking: boolean) => {
    if (isSpeakingRef.current === speaking) return;
    setIsSpeaking(speaking);
    isSpeakingRef.current = speaking;
    onPttStateChange(speaking);
  }, [onPttStateChange]);

  const toggleSpeaking = useCallback(() => {
    const next = !isSpeakingRef.current;
    setSpeaking(next);
  }, [setSpeaking]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (speakMode === 'ptt') {
          if (!isSpeakingRef.current) {
            setSpeaking(true);
          }
        } else if (speakMode === 'toggle' && !e.repeat) {
          toggleSpeaking();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && speakMode === 'ptt') {
        e.preventDefault();
        setSpeaking(false);
      }
    };

    const handleBlur = () => {
      if (speakMode === 'ptt' && isSpeakingRef.current) {
        setSpeaking(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [speakMode, setSpeaking, toggleSpeaking]);

  return {
    audioDevices,
    selectedDeviceId,
    setSelectedDeviceId,
    params,
    updateParam,
    applyPreset,
    speakMode,
    setSpeakMode,
    isSpeaking,
    setSpeaking,
    toggleSpeaking,
    micActive,
    audioLevel,
    decibels,
    micError,
    startMic,
    stopMic,
    analyserNode: analyserNodeRef.current,
    volumeMultiplier,
    setVolumeMultiplier,
    rnnoiseEnabled,
    setRnnoiseEnabled,
    rnnoiseReady,
    dspBypass,
    setDspBypass,
    cutThroughMode,
    setCutThroughMode,
    warMode,
    setWarMode,
    voiceFx,
    setVoiceFx,
    noiseFloorDb,
    speechRmsDb,
    snrDeltaDb,
    rnnoiseVad,
    resetSnrMetrics,
    isRecordingWav,
    wavProgressSec,
    recordedWavUrl,
    recordedModeLabel,
    startWavRecording,
    stopWavRecording,
    clearRecordedWav,
  };
}
