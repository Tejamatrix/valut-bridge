import React, { useEffect, useRef } from 'react';
import { Activity, Shield, Power, Circle, Square, Download, RotateCcw, Trash2 } from 'lucide-react';

interface Props {
  analyserNode: AnalyserNode | null;
  audioLevel: number; // 0 - 100
  decibels: number; // -100 to 0
  isSpeaking: boolean;
  micActive: boolean;
  rnnoiseEnabled: boolean;
  onToggleRnnoise: (enabled: boolean) => void;
  rnnoiseReady: boolean;
  dspBypass: boolean;
  onToggleDspBypass: (bypass: boolean) => void;
  noiseFloorDb: number;
  speechRmsDb: number;
  snrDeltaDb: number;
  rnnoiseVad: number;
  onResetSnr: () => void;
  isRecordingWav: boolean;
  wavProgressSec: number;
  recordedWavUrl: string | null;
  recordedModeLabel: string;
  onStartWavRecording: () => void;
  onStopWavRecording: () => void;
  onClearRecordedWav: () => void;
}

export const AudioVisualizer: React.FC<Props> = ({
  analyserNode,
  audioLevel,
  decibels,
  isSpeaking,
  micActive,
  rnnoiseEnabled,
  onToggleRnnoise,
  rnnoiseReady,
  dspBypass,
  onToggleDspBypass,
  noiseFloorDb,
  speechRmsDb,
  snrDeltaDb,
  rnnoiseVad,
  onResetSnr,
  isRecordingWav,
  wavProgressSec,
  recordedWavUrl,
  recordedModeLabel,
  onStartWavRecording,
  onStopWavRecording,
  onClearRecordedWav,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!analyserNode || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let animationId: number;

    const speakingGradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
    speakingGradient.addColorStop(0, '#ff0055');
    speakingGradient.addColorStop(0.5, '#a600ff');
    speakingGradient.addColorStop(1, '#00ffea');

    const idleGradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
    idleGradient.addColorStop(0, '#5865F2');
    idleGradient.addColorStop(1, '#a855f7');

    const render = () => {
      animationId = requestAnimationFrame(render);
      analyserNode.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.2;
      let x = 0;
      ctx.fillStyle = isSpeaking ? speakingGradient : idleGradient;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height;
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight);

        x += barWidth;
        if (x > canvas.width) break;
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [analyserNode, isSpeaking]);

  const numSegs = 20;
  const activeCount = Math.round((Math.max(0, decibels + 60) / 60) * numSegs);

  return (
    <div className="bg-[#1e1f22] border border-[#2b2d31] rounded-2xl p-4 shadow-lg">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-[#ff0055]" />
          <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">Digital Power Spectrum & Peak Meter</span>
        </div>
        <div className="flex items-center space-x-3 text-xs font-mono">
          <span className="text-gray-400">
            Peak: <strong className="text-white">{audioLevel}%</strong>
          </span>
          <span className="text-gray-400">
            dBFS: <strong className={decibels >= -0.5 ? 'text-[#ff0055] font-black' : decibels > -6 ? 'text-yellow-400' : 'text-emerald-400'}>
              {decibels <= -90 ? '-∞ dBFS' : decibels >= -0.5 ? '0.0 dB (MAX)' : `${decibels} dBFS`}
            </strong>
          </span>
        </div>
      </div>

      {/* Real-time Frequency Spectrum Waveform */}
      <div className="bg-[#141518] rounded-xl p-2 border border-[#2b2d31] mb-3 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          width={400}
          height={65}
          className="w-full h-16 rounded block"
        />
        {!micActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#141518]/90 text-xs text-gray-500 font-medium">
            Microphone offline • Start Engine to activate
          </div>
        )}
      </div>

      {/* 20-Segment LED Meter Bar */}
      <div>
        <div className="flex items-center justify-between text-[9px] text-gray-500 mb-1 font-mono">
          <span>-60 dB</span>
          <span>-36 dB</span>
          <span>-18 dB</span>
          <span>-6 dB</span>
          <span className="text-[#ff0055] font-bold">0 dBFS (TRUE PEAK LIMITER)</span>
        </div>
        <div className="flex gap-1 h-3 w-full bg-[#0a0105] p-1 rounded-md border border-[#350012]">
          {Array.from({ length: numSegs }).map((_, i) => {
            const isActive = micActive && i < activeCount;
            let activeClass = 'bg-[#1f0510]';
            if (isActive) {
              if (i < 10) activeClass = 'bg-[#00ff66] shadow-[0_0_6px_#00ff66]';
              else if (i < 14) activeClass = 'bg-[#ffcc00] shadow-[0_0_6px_#ffcc00]';
              else if (i < 17) activeClass = 'bg-[#ff6600] shadow-[0_0_6px_#ff6600]';
              else activeClass = 'bg-[#ff0055] shadow-[0_0_8px_#ff0055]';
            }
            return (
              <div
                key={i}
                className={`flex-1 rounded-sm transition-colors duration-75 ${activeClass}`}
              />
            );
          })}
        </div>
      </div>

      {/* Noise-Floor vs Speech RMS Readout + RNNoise & A/B Bypass + 10s WAV Recorder */}
      <div className="mt-4 pt-3 border-t border-[#2b2d31] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            {/* RNNoise Toggle */}
            <button
              type="button"
              onClick={() => onToggleRnnoise(!rnnoiseEnabled)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all flex items-center space-x-1.5 cursor-pointer ${
                rnnoiseEnabled && !dspBypass
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#141518] text-gray-400 border-[#2b2d31] hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>
                RNNoise WASM: {rnnoiseEnabled ? (rnnoiseReady ? 'ON' : 'LOADING') : 'OFF'}
              </span>
            </button>

            {/* Bypass A/B Toggle */}
            <button
              type="button"
              onClick={() => onToggleDspBypass(!dspBypass)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all flex items-center space-x-1.5 cursor-pointer ${
                dspBypass
                  ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-400/20'
                  : 'bg-[#141518] text-gray-300 border-[#2b2d31] hover:text-white'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{dspBypass ? 'BYPASS ACTIVE (RAW MIC)' : 'DSP ACTIVE (A/B)'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onResetSnr}
            className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-[#141518] hover:bg-[#222429] text-gray-400 hover:text-white border border-[#2b2d31] flex items-center space-x-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset SNR</span>
          </button>
        </div>

        {/* Live Noise-Floor RMS vs Speech RMS Readout */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[#141518] border border-[#2b2d31] rounded-xl p-2.5">
            <div className="text-[10px] font-mono text-gray-400 uppercase">Noise-Floor RMS</div>
            <div className="text-sm font-black font-mono text-cyan-300 mt-0.5">
              {noiseFloorDb <= -95 ? 'Silent' : `${noiseFloorDb.toFixed(1)} dBFS`}
            </div>
          </div>
          <div className="bg-[#141518] border border-[#2b2d31] rounded-xl p-2.5">
            <div className="text-[10px] font-mono text-gray-400 uppercase">Speech RMS</div>
            <div className="text-sm font-black font-mono text-amber-300 mt-0.5">
              {speechRmsDb <= -95 ? 'Speak...' : `${speechRmsDb.toFixed(1)} dBFS`}
            </div>
          </div>
          <div className={`border rounded-xl p-2.5 ${
            snrDeltaDb >= 35
              ? 'bg-emerald-500/10 border-emerald-500/40'
              : 'bg-[#141518] border-[#2b2d31]'
          }`}>
            <div className="text-[10px] font-mono text-gray-400 uppercase flex items-center justify-between">
              <span>SNR Diff</span>
              <span className="text-[9px] text-gray-500">VAD {Math.round(rnnoiseVad * 100)}%</span>
            </div>
            <div className={`text-sm font-black font-mono mt-0.5 ${
              snrDeltaDb >= 35 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {snrDeltaDb > 0 ? `+${snrDeltaDb.toFixed(1)} dB` : '-- dB'} {snrDeltaDb >= 35 ? '✓' : '(Target 35+)'}
            </div>
          </div>
        </div>

        {/* 10s WAV A/B Recorder */}
        <div className="bg-[#141518] border border-[#2b2d31] rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-black text-white uppercase tracking-wide">
                10s Output WAV Recorder (A/B Test)
              </div>
              <div className="text-[10px] text-gray-400">
                Records processed output (or raw mic when Bypass is ON) at 48kHz stereo
              </div>
            </div>

            {!isRecordingWav ? (
              <button
                type="button"
                disabled={!micActive}
                onClick={onStartWavRecording}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center space-x-1.5 cursor-pointer"
              >
                <Circle className="w-3.5 h-3.5 fill-current" />
                <span>Record 10s WAV</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopWavRecording}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-amber-400 text-black flex items-center space-x-1.5 animate-pulse cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop ({wavProgressSec.toFixed(1)}s / 10.0s)</span>
              </button>
            )}
          </div>

          {isRecordingWav && (
            <div className="w-full h-1.5 bg-[#222429] rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, (wavProgressSec / 10) * 100)}%` }}
                className="h-full bg-red-500 transition-all duration-100"
              />
            </div>
          )}

          {recordedWavUrl && (
            <div className="pt-2 border-t border-[#24262b] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex-1 space-y-1">
                <div className="text-[10px] font-mono text-emerald-400 font-bold">
                  Captured: {recordedModeLabel}
                </div>
                <audio controls src={recordedWavUrl} className="w-full h-8" />
              </div>
              <div className="flex items-center space-x-1.5">
                <a
                  href={recordedWavUrl}
                  download={`voice-test-${Date.now()}.wav`}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>WAV</span>
                </a>
                <button
                  type="button"
                  onClick={onClearRecordedWav}
                  className="p-1.5 rounded-lg bg-[#222429] hover:bg-[#2b2d34] text-gray-400 hover:text-white cursor-pointer"
                  title="Clear recording"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
