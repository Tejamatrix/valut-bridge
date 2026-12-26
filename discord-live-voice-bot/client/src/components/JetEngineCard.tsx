import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Plane, Flame, Power, Volume2, Headphones, Mic, Zap } from 'lucide-react';
import type { JetEngineConfig, JetEngineStyle, VoiceStateInfo } from '../types';
import { JetEngineSynth, JET_STYLE_SPECS } from '../utils/jetEngineSynth';

interface Props {
  config: JetEngineConfig;
  onChange: React.Dispatch<React.SetStateAction<JetEngineConfig>>;
  onAudioChunk: (chunk: ArrayBuffer) => void;
  onPttStateChange: (speaking: boolean) => void;
  micActive: boolean;
  isSpeaking: boolean;
  voiceState: VoiceStateInfo | null;
}

const SAMPLE_RATE = 48000;
const SAMPLES_PER_FRAME = 960; // 20ms @ 48kHz

export const JetEngineCard: React.FC<Props> = ({
  config,
  onChange,
  onAudioChunk,
  onPttStateChange,
  micActive,
  isSpeaking,
  voiceState,
}) => {
  const [browserPreview, setBrowserPreview] = useState<boolean>(false);
  const [liveThrustPct, setLiveThrustPct] = useState<number>(Math.round(config.throttle * 100));

  const configRef = useRef(config);
  configRef.current = config;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;

  const synthRef = useRef<JetEngineSynth>(new JetEngineSynth(SAMPLE_RATE));
  const previewSynthRef = useRef<JetEngineSynth>(new JetEngineSynth(SAMPLE_RATE));
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewNodeRef = useRef<ScriptProcessorNode | null>(null);
  const isPointerDownRef = useRef(false);
  const transmittingRef = useRef(false);

  // Stream standalone 24/7 ONLY when user selects SOLO (mixWithMic = false); when mixWithMic = true, ONLY play while mic is active & speaking!
  const shouldStreamStandalone = config.active && !config.mixWithMic;
  const shouldPreview = browserPreview && config.active && (!config.mixWithMic || (micActive && isSpeaking));

  // Sync standalone 20ms mono PCM jet stream to Discord VC whenever mic is not mixing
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
    const pcmBuffer = new ArrayBuffer(SAMPLES_PER_FRAME * 2);
    const pcmView = new DataView(pcmBuffer);
    let tickCount = 0;

    const timer = setInterval(() => {
      const cfg = configRef.current;
      const burnerBoost = cfg.afterburner ? 1.4 : 1.05;
      const vol = Math.max(0.05, Math.min(2.0, cfg.volume)) * burnerBoost;
      for (let i = 0; i < SAMPLES_PER_FRAME; i++) {
        const s = Math.tanh(synth.nextSample(cfg.style, cfg.throttle, cfg.afterburner, cfg.screechEnabled) * vol);
        const int16 = Math.max(-32767, Math.min(32767, Math.floor(s * 32700)));
        pcmView.setInt16(i * 2, int16, true);
      }
      onAudioChunk(pcmBuffer.slice(0));

      tickCount++;
      if (tickCount % 4 === 0) {
        setLiveThrustPct(Math.round(synth.getCurrentThrottle() * 100));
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

  // Smooth thrust gauge telemetry while mic mixes
  useEffect(() => {
    if (!config.active) {
      setLiveThrustPct(Math.round(config.throttle * 100));
      return;
    }
    const id = setInterval(() => {
      const cfg = configRef.current;
      const target = cfg.afterburner ? 100 : Math.round(cfg.throttle * 100);
      setLiveThrustPct((prev) => Math.round(prev + (target - prev) * 0.25));
    }, 80);
    return () => clearInterval(id);
  }, [config.active, config.throttle]);

  // Trigger Sonic Boom across standalone + preview synths when boomNonce increments
  const lastBoomNonceRef = useRef<number>(config.boomNonce);
  useEffect(() => {
    if (config.boomNonce !== lastBoomNonceRef.current) {
      lastBoomNonceRef.current = config.boomNonce;
      synthRef.current.triggerSonicBoom();
      previewSynthRef.current.triggerSonicBoom();
    }
  }, [config.boomNonce]);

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

    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: SAMPLE_RATE });
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    audioCtxRef.current = ctx;
    const node = ctx.createScriptProcessor(1024, 0, 2);
    previewNodeRef.current = node;

    node.onaudioprocess = (ev) => {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      const cfg = configRef.current;
      const vol = Math.min(0.65, cfg.volume * 0.32) * (cfg.afterburner ? 1.25 : 1.0);
      for (let i = 0; i < outL.length; i++) {
        const s = Math.tanh(previewSynthRef.current.nextSample(cfg.style, cfg.throttle, cfg.afterburner, cfg.screechEnabled) * vol);
        outL[i] = s;
        outR[i] = s;
      }
    };
    node.connect(ctx.destination);

    return () => {
      stopPreview();
    };
  }, [shouldPreview, stopPreview]);

  const startAfterburnerHold = () => {
    isPointerDownRef.current = true;
    onChange((prev) => ({ ...prev, active: true, afterburner: true }));
  };

  const stopAfterburnerHold = () => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    onChange((prev) => ({ ...prev, afterburner: false }));
  };

  const isConnected = Boolean(voiceState?.isConnected);
  const spec = JET_STYLE_SPECS[config.style];

  return (
    <div className="bg-[#1e1f22] border border-cyan-500/35 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-400 via-sky-500 to-rose-500" />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-cyan-500/15 text-cyan-400 rounded-xl border border-cyan-500/30 shadow-[0_0_15px_rgba(34,211,238,0.25)]">
            <Plane className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-black text-white tracking-wider">AIRWAYS &amp; JET ENGINE BLAST</h2>
              <span className="text-[9px] px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 font-mono font-bold tracking-widest">
                {spec.badge}
              </span>
            </div>
            <p className="text-xs text-gray-400">
              Select Airways for ear-blasting army-grade cockpit plane roar (zero vacuum hiss) while your voice stays clear
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setBrowserPreview((p) => !p)}
            disabled={!config.active}
            title="Monitor jet engine locally on your speakers/headphones"
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              browserPreview && config.active
                ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                : 'bg-[#141518] text-gray-300 border-[#2b2d31] hover:bg-[#23252a] disabled:opacity-40'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>{browserPreview && config.active ? 'Monitor: ON' : 'Monitor'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, active: !prev.active, afterburner: false }))}
            className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
              config.active
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50 shadow-[0_0_15px_rgba(16,185,129,0.25)]'
                : 'bg-gradient-to-r from-cyan-600 to-sky-600 hover:opacity-90 text-white border-cyan-400/40'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{config.active ? (config.style === 'airways' ? 'AIRWAYS: ARMED' : 'JET: ARMED') : 'ARM AIRWAYS / JET'}</span>
          </button>
        </div>
      </div>

      {/* Airways / Jet Styles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-4">
        {(Object.keys(JET_STYLE_SPECS) as JetEngineStyle[]).map((styleKey) => {
          const item = JET_STYLE_SPECS[styleKey];
          const selected = config.style === styleKey;
          return (
            <button
              key={styleKey}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, style: styleKey }))}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                selected
                  ? 'bg-gradient-to-br from-cyan-500/25 to-sky-600/20 border-cyan-400 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                  : 'bg-[#141518] hover:bg-[#22242a] border-[#2b2d31] text-gray-300'
              }`}
            >
              <div className="text-xs font-black truncate">{item.label}</div>
              <div className="text-[10px] font-mono text-gray-400 mt-0.5">{item.badge}</div>
            </button>
          );
        })}
      </div>

      {/* Live Thrust Gauge & Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center bg-[#141518] border border-[#2b2d31] rounded-xl p-4 mb-4">
        <div>
          <div className="flex items-center justify-between text-xs font-mono mb-1.5">
            <span className="text-gray-400">TURBINE THRUST</span>
            <span className="font-black text-cyan-300 text-base">
              {liveThrustPct}% {config.afterburner ? '🔥 AFTERBURNER' : ''}
            </span>
          </div>
          <div className="w-full h-2.5 bg-[#0b0c0e] rounded-full overflow-hidden border border-[#2b2d31] mb-3">
            <div
              style={{ width: `${liveThrustPct}%` }}
              className={`h-full transition-all duration-75 ${
                config.afterburner
                  ? 'bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500'
                  : 'bg-gradient-to-r from-cyan-500 to-sky-400'
              }`}
            />
          </div>

          <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
            <span>IDLE / CRUISE THROTTLE</span>
            <b className="text-cyan-400">{Math.round(config.throttle * 100)}%</b>
          </div>
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.02"
            value={config.throttle}
            onChange={(e) => onChange((prev) => ({ ...prev, throttle: parseFloat(e.target.value) }))}
            className="w-full h-1.5 bg-[#1f2126] rounded-lg appearance-none cursor-pointer accent-cyan-400 mb-3"
          />

          <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
            <span className="flex items-center space-x-1">
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>JET SPEAKER BLAST GAIN</span>
            </span>
            <b className="text-cyan-400">{Math.round(config.volume * 100)}%</b>
          </div>
          <input
            type="range"
            min="0.1"
            max="2.0"
            step="0.05"
            value={config.volume}
            onChange={(e) => onChange((prev) => ({ ...prev, volume: parseFloat(e.target.value) }))}
            className="w-full h-1.5 bg-[#1f2126] rounded-lg appearance-none cursor-pointer accent-cyan-400"
          />
        </div>

        {/* Hold-to-Afterburn + Sonic Boom + Mic Mix Toggle */}
        <div className="flex flex-col space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onMouseDown={startAfterburnerHold}
              onMouseUp={stopAfterburnerHold}
              onMouseLeave={stopAfterburnerHold}
              onTouchStart={(e) => {
                e.preventDefault();
                startAfterburnerHold();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                stopAfterburnerHold();
              }}
              className={`col-span-2 py-4 rounded-xl font-black text-sm tracking-wider transition-all select-none cursor-pointer flex items-center justify-center space-x-2 border ${
                config.afterburner
                  ? 'bg-gradient-to-r from-rose-600 via-amber-500 to-cyan-500 text-white border-amber-300 shadow-[0_0_25px_rgba(245,158,11,0.6)] scale-[0.98]'
                  : 'bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white border-cyan-400/50 shadow-lg'
              }`}
            >
              <Flame className={`w-5 h-5 ${config.afterburner ? 'animate-bounce' : ''}`} />
              <span>{config.afterburner ? '🔥 FULL AFTERBURNER!!' : 'HOLD FOR AFTERBURNER'}</span>
            </button>

            <button
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, active: true, boomNonce: prev.boomNonce + 1 }))}
              title="Trigger supersonic sonic-boom shockwave + high-pitch screech cluster"
              className="py-4 rounded-xl font-black text-xs tracking-wider transition-all cursor-pointer flex flex-col items-center justify-center border bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white border-amber-400/50 shadow-lg active:scale-95"
            >
              <Zap className="w-4 h-4 mb-0.5" />
              <span>BOOM / PITCH</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, mixWithMic: !prev.mixWithMic }))}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-between ${
              config.mixWithMic
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-[#1e1f22] text-gray-300 border-[#2b2d31]'
            }`}
          >
            <span className="flex items-center space-x-1.5">
              <Mic className="w-3.5 h-3.5" />
              <span>Play Behind Voice While Speaking</span>
            </span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/40">
              {config.mixWithMic ? 'ON (SPEAK ONLY)' : 'SOLO (ALWAYS ON)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, screechEnabled: !prev.screechEnabled }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-between ${
              config.screechEnabled
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-[#1e1f22] text-gray-300 border-[#2b2d31]'
            }`}
          >
            <span>⚡ Frequent High-Pitch Screeches (4.3–6.8kHz)</span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/40">
              {config.screechEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange((prev) => ({ ...prev, active: true, afterburner: !prev.afterburner }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-between ${
              config.afterburner
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                : 'bg-[#1e1f22] text-gray-300 border-[#2b2d31]'
            }`}
          >
            <span>Lock Afterburner Max (Continuous)</span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/40">
              {config.afterburner ? 'LOCKED ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      <div className="text-[11px] font-mono flex items-center justify-between text-gray-400">
        <span>
          Status:{' '}
          <b className={config.active ? 'text-emerald-400' : 'text-gray-500'}>
            {config.active
              ? micActive && isSpeaking && config.mixWithMic
                ? 'BLENDED UNDER STUDIO EQ VOICE (BOTH AT PEAK LOUDNESS)'
                : shouldStreamStandalone
                ? 'BLASTING 24/7 IN SOLO MODE'
                : 'PAUSED — ONLY PLAYS WHILE MIC IS SPEAKING'
              : 'STANDBY'}
          </b>
        </span>
        {!isConnected && <span className="text-amber-400">Join a VC to transmit live</span>}
      </div>
    </div>
  );
};
