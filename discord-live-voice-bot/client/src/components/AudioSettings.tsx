import React from 'react';
import { Mic, Power, Zap, Sparkles, Shield } from 'lucide-react';
import type { SpeakMode, GodXParams, VoiceFxConfig, VoiceFxMode, AutotuneScale } from '../types';

interface Props {
  audioDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onDeviceChange: (deviceId: string) => void;
  params: GodXParams;
  onUpdateParam: <K extends keyof GodXParams>(key: K, val: GodXParams[K]) => void;
  onApplyPreset: (name: 'nuke' | 'demon' | 'scream' | 'clean') => void;
  speakMode: SpeakMode;
  onModeChange: (mode: SpeakMode) => void;
  micActive: boolean;
  onStartMic: () => void;
  onStopMic: () => void;
  micError: string | null;
  cutThroughMode?: boolean;
  onToggleCutThrough?: (enabled: boolean) => void;
  voiceFx?: VoiceFxConfig;
  onChangeVoiceFx?: React.Dispatch<React.SetStateAction<VoiceFxConfig>>;
}

export const AudioSettings: React.FC<Props> = ({
  audioDevices,
  selectedDeviceId,
  onDeviceChange,
  params,
  onUpdateParam,
  onApplyPreset,
  speakMode,
  onModeChange,
  micActive,
  onStartMic,
  onStopMic,
  micError,
  cutThroughMode = false,
  onToggleCutThrough,
  voiceFx,
  onChangeVoiceFx,
}) => {
  // Mode label helper
  const getTalksetMode = (t: number) => {
    const v = Math.round(t * 100);
    if (v >= 90) return { icon: '☣️', mode: 'GOD-MODE MAX', color: 'text-red-500' };
    if (v >= 70) return { icon: '💀', mode: 'SCREAM SQUARER', color: 'text-fuchsia-400' };
    if (v >= 45) return { icon: '👺', mode: 'DEMON WAVE', color: 'text-rose-400' };
    if (v >= 20) return { icon: '🌑', mode: 'TUBE OVERDRIVE', color: 'text-amber-400' };
    return { icon: '⚡', mode: 'CLEAN DRIVE', color: 'text-cyan-400' };
  };

  const modeInfo = getTalksetMode(params.talkset);

  return (
    <div className="bg-[#1e1f22] border border-[#ff0055]/30 rounded-2xl p-5 shadow-2xl relative overflow-hidden backdrop-blur-md">
      {/* Top Cyber Glow Line */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-purple-600 to-[#00ffea]" />

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-[#ff0055]/10 text-[#ff0055] rounded-xl border border-[#ff0055]/30 shadow-[0_0_15px_rgba(255,0,85,0.3)]">
            <Zap className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-black text-white tracking-wider">GOD-X STUDIO EQ MAX ENGINE</h2>
              <span className="text-[9px] px-2 py-0.5 rounded bg-[#ff0055]/20 text-[#ff0055] border border-[#ff0055]/40 font-mono font-bold tracking-widest">
                5-BAND EQ + STADIUM ECHO
              </span>
            </div>
            <p className="text-xs text-gray-400">RNNoise WASM, -45 dBFS Gate, 5-Band EQ Split Limiter &amp; Dual-Tap Arena Echo</p>
          </div>
        </div>

        {/* Anti-Overlap Cut-Through & Mic Activation */}
        <div className="flex items-center space-x-2">
          {onToggleCutThrough && (
            <button
              type="button"
              onClick={() => onToggleCutThrough(!cutThroughMode)}
              title="Trims sub-150Hz mud & wet smear and boosts 2.2-4.5kHz speech bite to pierce over loud opponents"
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer border ${
                cutThroughMode
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                  : 'bg-[#141518] hover:bg-[#24262b] text-gray-300 border-[#2b2d31]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Cut-Through: {cutThroughMode ? 'ON' : 'OFF'}</span>
            </button>
          )}
          <button
            onClick={micActive ? onStopMic : onStartMic}
            className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer ${
              micActive
                ? 'bg-[#00ff66]/10 hover:bg-[#00ff66]/20 text-[#00ff66] border border-[#00ff66]/40 shadow-[0_0_12px_rgba(0,255,102,0.2)]'
                : 'bg-gradient-to-r from-[#ff0055] to-purple-600 hover:opacity-90 text-white'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{micActive ? 'Engine Online' : 'Start Engine'}</span>
          </button>
        </div>
      </div>

      {micError && (
        <div className="mb-4 text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-2.5 rounded-xl">
          {micError}
        </div>
      )}

      {/* HIGH-PITCH CHIPMUNK BEEP & LOUD AUTOTUNE PITCH FX */}
      {voiceFx && onChangeVoiceFx && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#141518] border border-fuchsia-500/35">
          <div className="flex items-center justify-between text-[10px] font-mono font-black text-fuchsia-300 uppercase tracking-widest mb-2">
            <span>🎤 Voice Pitch Highlight: Beep Chipmunk &amp; Loud Autotune</span>
            <span className="text-gray-400">
              {voiceFx.mode === 'chipmunk'
                ? `${voiceFx.chipmunkPitch.toFixed(2)}x HIGH PITCH`
                : voiceFx.mode === 'autotune'
                ? `${voiceFx.autotuneScale.toUpperCase()} + ${Math.round(voiceFx.autotuneLoudBoost * 100)}% BOOST`
                : 'NATURAL TONE'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3">
            {[
              { id: 'off' as VoiceFxMode, label: '🎙️ NORMAL', sub: 'Raw Voice Pitch' },
              { id: 'chipmunk' as VoiceFxMode, label: '🐿️ BEEP CHIPMUNK', sub: 'Ultra-High Pitch' },
              { id: 'autotune' as VoiceFxMode, label: '🤖 LOUD AUTOTUNE', sub: 'Hard Snap + Boost' },
            ].map((opt) => {
              const active = voiceFx.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeVoiceFx((prev) => ({ ...prev, mode: opt.id }))}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-fuchsia-600/30 via-pink-500/25 to-purple-600/25 border-fuchsia-400 text-white shadow-[0_0_14px_rgba(217,70,239,0.35)]'
                      : 'bg-[#1b1d22] hover:bg-[#24262c] border-[#2b2d31] text-gray-300'
                  }`}
                >
                  <div className="text-xs font-black">{opt.label}</div>
                  <div className="text-[10px] font-mono text-gray-400">{opt.sub}</div>
                </button>
              );
            })}
          </div>

          {voiceFx.mode === 'chipmunk' && (
            <div className="space-y-2 pt-2 border-t border-[#2b2d31]">
              <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider font-mono">
                <span>HIGH-PITCH SHIFT (BEEP CHIPMUNK)</span>
                <b className="text-fuchsia-400">{voiceFx.chipmunkPitch.toFixed(2)}x</b>
              </div>
              <input
                type="range"
                min="1.35"
                max="2.40"
                step="0.05"
                value={voiceFx.chipmunkPitch}
                onChange={(e) => onChangeVoiceFx((prev) => ({ ...prev, chipmunkPitch: parseFloat(e.target.value) }))}
                className="w-full h-1.5 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-fuchsia-400"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '1.60x Chipmunk', val: 1.60 },
                  { label: '1.85x Beep-Chipmunk', val: 1.85 },
                  { label: '2.15x Ultra-High Beep', val: 2.15 },
                  { label: '2.40x Extreme Peak', val: 2.40 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => onChangeVoiceFx((prev) => ({ ...prev, chipmunkPitch: preset.val }))}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border cursor-pointer ${
                      Math.abs(voiceFx.chipmunkPitch - preset.val) < 0.03
                        ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                        : 'bg-[#1b1d22] text-gray-300 border-[#2b2d31] hover:bg-[#24262c]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {voiceFx.mode === 'autotune' && (
            <div className="space-y-2.5 pt-2 border-t border-[#2b2d31]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-gray-300 uppercase">AUTOTUNE SCALE:</span>
                <div className="flex gap-1.5">
                  {(['minor', 'major', 'chromatic'] as AutotuneScale[]).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => onChangeVoiceFx((prev) => ({ ...prev, autotuneScale: sc }))}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                        voiceFx.autotuneScale === sc
                          ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                          : 'bg-[#1b1d22] text-gray-300 border-[#2b2d31]'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase font-mono mb-1">
                    <span>AUTOTUNE SNAP</span>
                    <b className="text-fuchsia-400">{Math.round(voiceFx.autotuneSnap * 100)}%</b>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="1"
                    step="0.05"
                    value={voiceFx.autotuneSnap}
                    onChange={(e) => onChangeVoiceFx((prev) => ({ ...prev, autotuneSnap: parseFloat(e.target.value) }))}
                    className="w-full h-1.5 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-fuchsia-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase font-mono mb-1">
                    <span>AUTOTUNE LOUD BOOST</span>
                    <b className="text-amber-400">{Math.round(voiceFx.autotuneLoudBoost * 100)}%</b>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="2.0"
                    step="0.05"
                    value={voiceFx.autotuneLoudBoost}
                    onChange={(e) => onChangeVoiceFx((prev) => ({ ...prev, autotuneLoudBoost: parseFloat(e.target.value) }))}
                    className="w-full h-1.5 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1-CLICK PRESET MATRIX */}
      <div className="mb-5">
        <div className="text-[10px] font-mono font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center space-x-1">
          <Sparkles className="w-3 h-3 text-[#ff0055]" />
          <span>Instant Sound Presets</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => onApplyPreset('nuke')}
            className="p-2.5 rounded-xl bg-gradient-to-r from-[#ff0055]/20 to-orange-500/20 hover:from-[#ff0055] hover:to-orange-500 border border-[#ff0055]/50 text-white font-black text-xs tracking-wider transition-all shadow-md hover:shadow-[0_0_15px_rgba(255,0,85,0.6)] cursor-pointer text-center"
          >
            ⚡ GOD-X NUKE
          </button>
          <button
            type="button"
            onClick={() => onApplyPreset('demon')}
            className="p-2.5 rounded-xl bg-gradient-to-r from-purple-900/40 to-rose-900/40 hover:from-purple-600 hover:to-rose-600 border border-purple-500/40 text-white font-black text-xs tracking-wider transition-all shadow-md hover:shadow-[0_0_15px_rgba(168,85,247,0.6)] cursor-pointer text-center"
          >
            👺 DEMON VOID
          </button>
          <button
            type="button"
            onClick={() => onApplyPreset('scream')}
            className="p-2.5 rounded-xl bg-gradient-to-r from-red-900/40 to-fuchsia-900/40 hover:from-red-600 hover:to-fuchsia-600 border border-red-500/40 text-white font-black text-xs tracking-wider transition-all shadow-md hover:shadow-[0_0_15px_rgba(239,68,68,0.6)] cursor-pointer text-center"
          >
            💀 SCREAM-WAR
          </button>
          <button
            type="button"
            onClick={() => onApplyPreset('clean')}
            className="p-2.5 rounded-xl bg-[#141518] hover:bg-[#2b2d31] border border-gray-700 text-gray-300 hover:text-white font-bold text-xs tracking-wider transition-all cursor-pointer text-center"
          >
            🛡️ CLEAN RESET
          </button>
        </div>
      </div>

      {/* CENTRAL CORE SATURATION CARD */}
      <div className="p-3.5 mb-4 bg-gradient-to-b from-[#23052d]/80 to-[#0a000f]/90 rounded-xl border border-purple-500/40 text-center shadow-[inset_0_0_20px_rgba(166,0,255,0.2)]">
        <div className="text-2xl mb-1 filter drop-shadow-[0_0_8px_rgba(255,0,85,0.8)]">{modeInfo.icon}</div>
        <div className={`text-[10px] font-mono font-black tracking-widest uppercase ${modeInfo.color}`}>
          {modeInfo.mode}
        </div>
        <div className="text-2xl font-black text-[#ff0055] drop-shadow-[0_0_12px_rgba(255,0,85,0.8)] font-mono">
          {Math.round(params.talkset * 100)}%
        </div>
        <div className="w-full h-1 bg-[#20000a] rounded-full my-2 overflow-hidden border border-[#350012]">
          <div
            style={{ width: `${params.talkset * 100}%` }}
            className="h-full bg-gradient-to-r from-[#ff0055] to-purple-500 shadow-[0_0_8px_#ff0055]"
          />
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={params.talkset}
          onChange={(e) => onUpdateParam('talkset', parseFloat(e.target.value))}
          className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#ff0055]"
        />
        <div className="text-[10px] font-mono text-gray-400 mt-1">
          {params.talkset > 0.6 ? 'Wavefolder ACTIVE (> 60%)' : 'Wavefolder DISABLED (clean <= 60%)'}
        </div>
      </div>

      <div className="space-y-3.5">
        {/* MASTER GAIN (1x to 500x) */}
        <div>
          <div className="flex justify-between text-xs font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
            <span>MASTER GAIN</span>
            <b className="text-[#ff0055]">{params.gain}x</b>
          </div>
          <div className="w-full h-1 bg-[#20000a] rounded-full mb-1.5 overflow-hidden border border-[#350012]">
            <div
              style={{ width: `${(params.gain / 500) * 100}%` }}
              className="h-full bg-gradient-to-r from-[#ff0055] to-purple-500"
            />
          </div>
          <input
            type="range"
            min="1"
            max="500"
            step="1"
            value={params.gain}
            onChange={(e) => onUpdateParam('gain', parseInt(e.target.value, 10))}
            className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#ff0055]"
          />
        </div>

        {/* FREQUENCY POWER GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* PRESENCE CUT */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
              <span>PRESENCE CUT (3.4kHz)</span>
              <b className="text-[#ff0055]">{Math.round(params.dominance * 100)}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={params.dominance}
              onChange={(e) => onUpdateParam('dominance', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#ff0055]"
            />
          </div>

          {/* CHEST PUNCH */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
              <span>CHEST PUNCH (180Hz)</span>
              <b className="text-[#ff0055]">{Math.round(params.punch * 100)}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={params.punch}
              onChange={(e) => onUpdateParam('punch', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#ff0055]"
            />
          </div>
        </div>

        {/* SPATIAL & REVERB GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* ARENA ECHO */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
              <span>BACKGROUND ECHO</span>
              <b className="text-[#ff0055]">{Math.round(params.echo * 100)}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={params.echo}
              onChange={(e) => onUpdateParam('echo', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#ff0055]"
            />
          </div>

          {/* STEREO REVERB */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
              <span>ARENA REVERB</span>
              <b className="text-purple-400">{Math.round((params.reverb ?? 0) * 100)}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={params.reverb ?? 0}
              onChange={(e) => onUpdateParam('reverb', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-purple-500"
            />
          </div>

          {/* DUAL-EAR WIDE */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
              <span>HAAS WIDENER</span>
              <b className="text-[#00ffea]">{Math.round(params.wide * 100)}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={params.wide}
              onChange={(e) => onUpdateParam('wide', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-[#00ffea]"
            />
          </div>
        </div>

        {/* BATTLE BOOST */}
        <div>
          <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
            <span>BATTLE BOOST MULTIPLIER</span>
            <b className="text-yellow-400">{Math.round(params.boost * 100)}%</b>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={params.boost}
            onChange={(e) => onUpdateParam('boost', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-yellow-400"
          />
        </div>

        {/* NOISE GATE (ANTI-HISS) */}
        <div>
          <div className="flex justify-between text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1 font-mono">
            <span>INTELLIGENT NOISE GATE</span>
            <b className="text-emerald-400">{params.gate === 0 ? 'OFF' : `${Math.round(params.gate * 100)}%`}</b>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={params.gate}
            onChange={(e) => onUpdateParam('gate', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-[#141518] rounded-lg appearance-none cursor-pointer accent-emerald-400"
          />
        </div>

        {/* Device Selection & Mode */}
        <div className="pt-2 border-t border-[#2b2d31] grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-medium text-gray-400 mb-1 flex items-center justify-between">
              <span className="flex items-center space-x-1">
                <Mic className="w-3.5 h-3.5 text-gray-400" />
                <span>Microphone</span>
              </span>
            </label>
            <select
              value={selectedDeviceId}
              onChange={(e) => onDeviceChange(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#141518] border border-[#2b2d31] rounded-lg text-xs text-white focus:outline-none focus:border-[#ff0055]"
            >
              {audioDevices.length === 0 ? (
                <option value="default">Default System Microphone</option>
              ) : (
                audioDevices.map((device, idx) => (
                  <option key={device.deviceId || idx} value={device.deviceId}>
                    {device.label || `Microphone ${idx + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-gray-400 mb-1 block">PTT Mode</label>
            <div className="grid grid-cols-2 gap-1.5 bg-[#141518] p-1 rounded-lg border border-[#2b2d31]">
              <button
                type="button"
                onClick={() => onModeChange('ptt')}
                className={`py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                  speakMode === 'ptt' ? 'bg-[#ff0055] text-white shadow-sm' : 'text-gray-400 hover:text-white'
                }`}
              >
                Push-to-Talk
              </button>
              <button
                type="button"
                onClick={() => onModeChange('toggle')}
                className={`py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                  speakMode === 'toggle' ? 'bg-[#ff0055] text-white shadow-sm' : 'text-gray-400 hover:text-white'
                }`}
              >
                Toggle
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
