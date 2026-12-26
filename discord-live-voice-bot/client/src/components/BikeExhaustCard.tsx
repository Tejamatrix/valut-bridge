import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Flame, Gauge, Power, Volume2, Headphones, Mic } from 'lucide-react';
import type { BikeExhaustConfig, BikeExhaustStyle, VoiceStateInfo } from '../types';
import { BikeExhaustSynth, BIKE_STYLE_SPECS } from '../utils/bikeExhaustSynth';

interface Props {
  config: BikeExhaustConfig;
  onChange: React.Dispatch<React.SetStateAction<BikeExhaustConfig>>;
  onAudioChunk: (chunk: ArrayBuffer) => void;
  onPttStateChange: (speaking: boolean) => void;
  micActive: boolean;
  isSpeaking: boolean;
  voiceState: VoiceStateInfo | null;
}

const SAMPLE_RATE = 48000;
const SAMPLES_PER_FRAME = 960; // 20ms @ 48kHz

export const BikeExhaustCard: React.FC<Props> = ({
  config,
  onChange,
  onAudioChunk,
  onPttStateChange,
  micActive,
  isSpeaking,
  voiceState,
}) => {
  const [browserPreview, setBrowserPreview] = useState<boolean>(false);
  const [liveRpmDisplay, setLiveRpmDisplay] = useState<number>(config.targetRpm);

  const configRef = useRef(config);
  configRef.current = config;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;

  const synthRef = useRef<BikeExhaustSynth>(new BikeExhaustSynth(SAMPLE_RATE));
  const previewSynthRef = useRef<BikeExhaustSynth>(new BikeExhaustSynth(SAMPLE_RATE));
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewNodeRef = useRef<ScriptProcessorNode | null>(null);
  const isPointerDownRef = useRef(false);
  const transmittingRef = useRef(false);

  const spec = BIKE_STYLE_SPECS[config.style];
  // Stream standalone ONLY in SOLO mode (!config.mixWithMic); when mixWithMic = true, ONLY play while mic is active & speaking!
  const shouldStreamStandalone = config.active && !config.mixWithMic;
  const shouldPreview = browserPreview && config.active && (!config.mixWithMic || (micActive && isSpeaking));

  // Sync standalone 20ms PCM exhaust transmission to Discord VC
  useEffect(() => {
    if (!shouldStreamStandalone) {
      if (transmittingRef.current) {
        transmittingRef.current = false;
        if (!isSpeakingRef.current) {
          onPttStateChange(false);
        }
      }
      return;
    }

    transmittingRef.current = true;
    onPttStateChange(true);

    const synth = synthRef.current;
    const pcmBuffer = new ArrayBuffer(SAMPLES_PER_FRAME * 4);
    const pcmView = new DataView(pcmBuffer);
    let tickCount = 0;

    const timer = setInterval(() => {
      const cfg = configRef.current;
      const revBoost = cfg.revving ? 1.35 : 1.0;
      const vol = Math.max(0.05, Math.min(2.0, cfg.volume)) * revBoost;
      for (let i = 0; i < SAMPLES_PER_FRAME; i++) {
        const s = Math.tanh(synth.nextSample(cfg.style, cfg.targetRpm, cfg.revving, cfg.shotsEnabled) * vol);
        const int16 = Math.max(-32767, Math.min(32767, Math.floor(s * 32700)));
        const offset = i * 4;
        pcmView.setInt16(offset, int16, true);
        pcmView.setInt16(offset + 2, int16, true);
      }
      onAudioChunk(pcmBuffer.slice(0));

      tickCount++;
      if (tickCount % 4 === 0) {
        setLiveRpmDisplay(Math.round(synth.getCurrentRpm()));
      }
    }, 20);

    return () => {
      clearInterval(timer);
      if (transmittingRef.current) {
        transmittingRef.current = false;
        if (!isSpeakingRef.current) {
          onPttStateChange(false);
        }
      }
    };
  }, [shouldStreamStandalone, onAudioChunk, onPttStateChange]);

  // Update RPM tachometer smoothly even when mic is mixing
  useEffect(() => {
    if (!config.active) {
      setLiveRpmDisplay(config.targetRpm);
      return;
    }
    const id = setInterval(() => {
      const cfg = configRef.current;
      const target = cfg.revving ? BIKE_STYLE_SPECS[cfg.style].maxRpm * 0.96 : cfg.targetRpm;
      setLiveRpmDisplay((prev) => Math.round(prev + (target - prev) * 0.25));
    }, 80);
    return () => clearInterval(id);
  }, [config.active, config.targetRpm]);

  // Trigger explosive shot in standalone/preview synths when shotNonce increments
  const lastShotNonceRef = useRef<number>(config.shotNonce);
  useEffect(() => {
    if (config.shotNonce !== lastShotNonceRef.current) {
      lastShotNonceRef.current = config.shotNonce;
      synthRef.current.triggerShot(2);
      previewSynthRef.current.triggerShot(2);
    }
  }, [config.shotNonce]);

  // Optional local headphone monitor
  const stopPreview = useCallback(() => {
    if (previewNodeRef.current) {
      try {
        previewNodeRef.current.disconnect();
      } catch {}
      previewNodeRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!shouldPreview) {
      stopPreview();
      return;
    }

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: SAMPLE_RATE });
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    audioCtxRef.current = ctx;

    const proc = ctx.createScriptProcessor(2048, 0, 2);
    const monitorSynth = previewSynthRef.current;
    proc.onaudioprocess = (ev) => {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      const cfg = configRef.current;
      const safeVol = Math.min(0.26, cfg.volume * 0.24);
      for (let i = 0; i < outL.length; i++) {
        const s = monitorSynth.nextSample(cfg.style, cfg.targetRpm, cfg.revving, cfg.shotsEnabled) * safeVol;
        outL[i] = s;
        outR[i] = s;
      }
    };
    proc.connect(ctx.destination);
    previewNodeRef.current = proc;

    return () => {
      stopPreview();
    };
  }, [shouldPreview, stopPreview]);

  const handleStyleSelect = (styleId: BikeExhaustStyle) => {
    const nextSpec = BIKE_STYLE_SPECS[styleId];
    onChange((prev) => ({
      ...prev,
      style: styleId,
      targetRpm: Math.max(nextSpec.minRpm, Math.min(nextSpec.maxRpm, prev.targetRpm)),
    }));
  };

  const handleRevDown = (e: React.PointerEvent) => {
    isPointerDownRef.current = true;
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    onChange((prev) => ({ ...prev, active: true, revving: true }));
  };

  const handleRevUp = (e: React.PointerEvent) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    onChange((prev) => ({ ...prev, revving: false }));
  };

  const rpmPct = Math.max(
    0,
    Math.min(100, ((liveRpmDisplay - spec.minRpm) / Math.max(1, spec.maxRpm - spec.minRpm)) * 100)
  );
  const isConnectedToVoice = voiceState?.isConnected ?? false;

  return (
    <div className="bg-[#1e1f22] border border-[#2b2d31] rounded-3xl p-6 shadow-2xl relative overflow-hidden transition-all duration-300">
      <div
        className={`absolute inset-0 transition-opacity duration-300 pointer-events-none ${
          config.revving
            ? 'opacity-30 bg-[radial-gradient(circle_at_center,#ef4444_0%,transparent_75%)]'
            : config.active
            ? 'opacity-15 bg-[radial-gradient(circle_at_center,#f97316_0%,transparent_75%)]'
            : 'opacity-5 bg-[radial-gradient(circle_at_center,#f97316_0%,transparent_75%)]'
        }`}
      />

      {/* Header */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2b2d31]">
        <div className="flex items-center space-x-3">
          <div
            className={`p-3 rounded-2xl border transition-colors ${
              config.active
                ? 'bg-orange-500/20 border-orange-500/50 text-orange-400 animate-pulse'
                : 'bg-[#2b2d31] border-[#35373c] text-orange-400'
            }`}
          >
            <Gauge className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="font-black text-white text-base tracking-wide flex items-center gap-1.5">
                BIKE EXHAUST SOUND ADD-ON
                <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                  {spec.badge}
                </span>
              </h3>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Procedural 48kHz motorcycle exhaust engine — rev standalone or rumble behind your mic.
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, shotsEnabled: !prev.shotsEnabled }))}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              config.shotsEnabled
                ? 'bg-red-500/20 text-red-300 border-red-500/40'
                : 'bg-[#141518] text-gray-400 border-[#2b2d31]'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Auto Shots: {config.shotsEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, mixWithMic: !prev.mixWithMic }))}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              config.mixWithMic
                ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                : 'bg-[#141518] text-gray-400 border-[#2b2d31]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Mix w/ Mic: {config.mixWithMic ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setBrowserPreview((p) => !p)}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              browserPreview
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-[#141518] text-gray-400 border-[#2b2d31]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Monitor: {browserPreview ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Style Presets */}
      <div className="relative mt-4">
        <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">
          Exhaust Pipe & Engine Style
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.keys(BIKE_STYLE_SPECS) as BikeExhaustStyle[]).map((styleId) => {
            const item = BIKE_STYLE_SPECS[styleId];
            const selected = config.style === styleId;
            return (
              <button
                key={styleId}
                type="button"
                onClick={() => handleStyleSelect(styleId)}
                className={`p-2.5 rounded-xl text-xs font-black border transition-all cursor-pointer text-center ${
                  selected
                    ? 'bg-gradient-to-r from-orange-500/25 to-red-600/25 border-orange-400 text-white shadow-[0_0_15px_rgba(249,115,22,0.35)]'
                    : 'bg-[#141518] hover:bg-[#24262b] border-[#2b2d31] text-gray-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live RPM Tachometer + Sliders */}
      <div className="relative mt-4 p-4 rounded-2xl bg-[#141518] border border-[#2b2d31] space-y-4">
        <div>
          <div className="flex items-center justify-between text-xs font-mono font-black mb-1.5">
            <span className="text-gray-300">LIVE TACHOMETER</span>
            <span className={rpmPct > 80 ? 'text-red-400 animate-pulse' : 'text-orange-400'}>
              {liveRpmDisplay.toLocaleString()} RPM
            </span>
          </div>
          <div className="w-full h-2.5 bg-[#0b0c0e] rounded-full overflow-hidden border border-[#2b2d31]">
            <div
              style={{ width: `${rpmPct}%` }}
              className={`h-full transition-all duration-75 ${
                rpmPct > 82
                  ? 'bg-gradient-to-r from-orange-500 via-red-500 to-rose-500'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500'
              }`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 font-mono mb-1">
              <span>IDLE / CRUISE RPM</span>
              <b className="text-orange-400">{config.targetRpm.toLocaleString()} RPM</b>
            </div>
            <input
              type="range"
              min={spec.minRpm}
              max={spec.maxRpm}
              step={100}
              value={config.targetRpm}
              onChange={(e) => onChange((prev) => ({ ...prev, targetRpm: parseInt(e.target.value, 10) }))}
              className="w-full h-1.5 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 font-mono mb-1">
              <span className="flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5 text-orange-400" />
                <span>EXHAUST LOUDNESS</span>
              </span>
              <b className="text-red-400">{Math.round(config.volume * 100)}%</b>
            </div>
            <input
              type="range"
              min={0.1}
              max={2.0}
              step={0.05}
              value={config.volume}
              onChange={(e) => onChange((prev) => ({ ...prev, volume: parseFloat(e.target.value) }))}
              className="w-full h-1.5 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-red-500"
            />
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="relative mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onPointerDown={handleRevDown}
          onPointerUp={handleRevUp}
          onPointerCancel={handleRevUp}
          className={`py-3.5 px-4 rounded-2xl font-black text-sm tracking-wide flex items-center justify-center space-x-2 border transition-all cursor-pointer select-none ${
            config.revving
              ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white border-red-400 shadow-[0_0_25px_rgba(239,68,68,0.55)] scale-[0.99]'
              : 'bg-gradient-to-r from-orange-500/20 to-red-500/20 hover:from-orange-500/35 hover:to-red-500/35 text-orange-300 border-orange-500/40'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>{config.revving ? 'REVVING REDLINE!' : 'HOLD TO REV THROTTLE'}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChange((prev) => ({
              ...prev,
              active: true,
              shotNonce: prev.shotNonce + 1,
            }))
          }
          className="py-3.5 px-4 rounded-2xl font-black text-sm tracking-wide flex items-center justify-center space-x-2 border transition-all cursor-pointer bg-gradient-to-r from-rose-600/30 to-amber-500/30 hover:from-rose-600 hover:to-amber-500 text-amber-200 hover:text-white border-rose-500/50 shadow-[0_0_18px_rgba(244,63,94,0.3)] active:scale-95"
        >
          <span>💥 FIRE EXHAUST SHOT</span>
        </button>

        <button
          type="button"
          onClick={() => onChange((prev) => ({ ...prev, active: !prev.active, revving: false }))}
          className={`py-3.5 px-4 rounded-2xl font-black text-sm tracking-wide flex items-center justify-center space-x-2 border transition-all cursor-pointer ${
            config.active
              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-400/50 shadow-[0_0_18px_rgba(16,185,129,0.3)]'
              : 'bg-[#141518] hover:bg-[#24262b] text-gray-300 border-[#2b2d31]'
          }`}
        >
          <Power className="w-4 h-4" />
          <span>{config.active ? 'ENGINE RUNNING (STOP)' : 'START CONTINUOUS IDLE'}</span>
        </button>
      </div>

      {!isConnectedToVoice && (
        <p className="relative mt-3 text-[11px] text-amber-400/80 font-mono">
          Tip: Connect at least one bot to a voice channel to broadcast the bike exhaust live into VC.
        </p>
      )}
    </div>
  );
};
