import type { AutotuneScale, VoiceFxConfig } from '../types';

const BUF_SIZE = 4096;
const BUF_MASK = BUF_SIZE - 1;
const GRAIN_SIZE = 1024; // ~21.3ms window for smooth overlap-add pitch shifting
const ANALYSIS_SIZE = 1024;
const ANALYSIS_HOP = 384; // Detect pitch every 8ms (ultra-low CPU)

// C Minor pitch classes (0=C, 2=D, 3=Eb, 5=F, 7=G, 8=Ab, 10=Bb)
const SCALE_NOTES: Record<AutotuneScale, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

function snapMidiToScale(midiFloat: number, scale: AutotuneScale): number {
  if (scale === 'chromatic') return Math.round(midiFloat);
  const allowed = SCALE_NOTES[scale];
  const baseOctave = Math.floor(midiFloat / 12);
  let bestMidi = Math.round(midiFloat);
  let bestDist = 999;

  for (let oct = baseOctave - 1; oct <= baseOctave + 1; oct++) {
    for (let i = 0; i < allowed.length; i++) {
      const candidate = oct * 12 + allowed[i];
      const dist = Math.abs(midiFloat - candidate);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = candidate;
      }
    }
  }
  return bestMidi;
}

/**
 * Zero-allocation 48 kHz Real-Time Pitch Shifter & Autotune Processor.
 * - `chipmunk`: Dual-head Hann overlap-add shifter up to 2.40x + sharp Beep-Chipmunk high-band highlight.
 * - `autotune`: Fast 2x-decimated autocorrelation tracker -> scale quantizer -> hard vocal lock + loud harmonic punch.
 */
export class VoicePitchFxEngine {
  private readonly sampleRate: number;
  private readonly ring = new Float32Array(BUF_SIZE);
  private readonly hann = new Float32Array(GRAIN_SIZE);
  private readonly analysisBuf = new Float32Array(ANALYSIS_SIZE);

  private writePtr = 0;
  private grainPhase = 0;
  private analysisPtr = 0;
  private hopCounter = 0;

  private currentRatio = 1.0;
  private targetAutotuneRatio = 1.0;
  private lastDetectedHz = 0;

  // High-shelf crisp highlight filter for Chipmunk Beep & Loud Autotune
  private crispLp = 0;
  private bodyLp = 0;

  constructor(sampleRate: number = 48000) {
    this.sampleRate = sampleRate;
    for (let i = 0; i < GRAIN_SIZE; i++) {
      // Complementary Hann window: hann(p) + hann(p + 0.5) === 1.0 across overlap
      this.hann[i] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / GRAIN_SIZE));
    }
  }

  public reset(): void {
    this.ring.fill(0);
    this.analysisBuf.fill(0);
    this.writePtr = 0;
    this.grainPhase = 0;
    this.analysisPtr = 0;
    this.hopCounter = 0;
    this.currentRatio = 1.0;
    this.targetAutotuneRatio = 1.0;
    this.lastDetectedHz = 0;
    this.crispLp = 0;
    this.bodyLp = 0;
  }

  public getLastDetectedHz(): number {
    return this.lastDetectedHz;
  }

  private readFrac(offsetFromWrite: number): number {
    const pos = this.writePtr - offsetFromWrite;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const s0 = this.ring[i0 & BUF_MASK];
    const s1 = this.ring[(i0 + 1) & BUF_MASK];
    return s0 + (s1 - s0) * frac;
  }

  /**
   * 2x-decimated First-Peak Autocorrelation pitch tracker (75 Hz - 440 Hz vocal range).
   * Picks the first strong fundamental peak so clean vowels never octave-drop to lag*2.
   */
  private detectPitchHz(): number {
    const step = 2; // 24 kHz effective rate cuts CPU cost by 4x cleanly
    const effSr = this.sampleRate / step;
    const minLag = Math.floor(effSr / 440);
    const maxLag = Math.min(240, Math.floor(effSr / 75));
    const winLen = 128;

    let rmsSq = 0;
    for (let i = 0; i < winLen; i++) {
      const idx = (this.analysisPtr - ANALYSIS_SIZE + i * step) & (ANALYSIS_SIZE - 1);
      const v = this.analysisBuf[idx];
      rmsSq += v * v;
    }
    if (rmsSq < 0.006) return 0; // Unvoiced / too quiet

    let bestLag = 0;
    let bestCorr = 0.42;
    let inPeak = false;
    let localPeakLag = 0;
    let localPeakCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0;
      let denA = 0;
      let denB = 0;
      for (let i = 0; i < winLen; i++) {
        const idxA = (this.analysisPtr - ANALYSIS_SIZE + i * step) & (ANALYSIS_SIZE - 1);
        const idxB = (this.analysisPtr - ANALYSIS_SIZE + (i + lag) * step) & (ANALYSIS_SIZE - 1);
        const a = this.analysisBuf[idxA];
        const b = this.analysisBuf[idxB];
        num += a * b;
        denA += a * a;
        denB += b * b;
      }
      const corr = num / (Math.sqrt(denA * denB) + 1e-8);
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
      // Lock onto first strong fundamental peak (prevents 2x-period octave-halving errors)
      if (corr > 0.72) {
        inPeak = true;
        if (corr > localPeakCorr) {
          localPeakCorr = corr;
          localPeakLag = lag;
        }
      } else if (inPeak) {
        return effSr / localPeakLag;
      }
    }

    if (localPeakLag > 0) return effSr / localPeakLag;
    return bestLag > 0 ? effSr / bestLag : 0;
  }

  public processSample(s: number, cfg: VoiceFxConfig): number {
    if (cfg.mode === 'off') return s;

    this.ring[this.writePtr & BUF_MASK] = s;
    this.analysisBuf[this.analysisPtr & (ANALYSIS_SIZE - 1)] = s;
    this.writePtr = (this.writePtr + 1) & BUF_MASK;
    this.analysisPtr = (this.analysisPtr + 1) & (ANALYSIS_SIZE - 1);

    let desiredRatio = 1.0;

    if (cfg.mode === 'chipmunk') {
      desiredRatio = Math.max(1.2, Math.min(2.45, cfg.chipmunkPitch || 1.85));
      this.currentRatio += (desiredRatio - this.currentRatio) * 0.02;
    } else if (cfg.mode === 'autotune') {
      if (++this.hopCounter >= ANALYSIS_HOP) {
        this.hopCounter = 0;
        const hz = this.detectPitchHz();
        if (hz > 70 && hz < 460) {
          this.lastDetectedHz = hz;
          const midiFloat = 69.0 + 12.0 * Math.log2(hz / 440.0);
          const targetMidi = snapMidiToScale(midiFloat, cfg.autotuneScale);
          const semitoneDiff = (targetMidi - midiFloat) * Math.max(0.25, Math.min(1.0, cfg.autotuneSnap));
          const ratio = Math.pow(2.0, semitoneDiff / 12.0);
          this.targetAutotuneRatio = Math.max(0.72, Math.min(1.45, ratio));
        }
      }
      // Ultra-snappy hard T-Pain glide (~8ms at 1.0 snap, looser at lower snap)
      const glideCoef = 0.004 + cfg.autotuneSnap * 0.032;
      this.currentRatio += (this.targetAutotuneRatio - this.currentRatio) * glideCoef;
    }

    // Advance dual-head overlap-add grain phase
    const phaseStep = (1.0 - this.currentRatio) / GRAIN_SIZE;
    this.grainPhase += phaseStep;
    if (this.grainPhase >= 1.0) this.grainPhase -= 1.0;
    if (this.grainPhase < 0.0) this.grainPhase += 1.0;

    const p0 = this.grainPhase;
    const p1 = p0 >= 0.5 ? p0 - 0.5 : p0 + 0.5;

    const delay0 = 24.0 + p0 * GRAIN_SIZE;
    const delay1 = 24.0 + p1 * GRAIN_SIZE;

    const w0 = this.hann[Math.floor(p0 * GRAIN_SIZE) & (GRAIN_SIZE - 1)];
    const w1 = this.hann[Math.floor(p1 * GRAIN_SIZE) & (GRAIN_SIZE - 1)];

    let pitched = this.readFrac(delay0) * w0 + this.readFrac(delay1) * w1;

    if (cfg.mode === 'chipmunk') {
      // High-pitch Beep-Chipmunk highlight: removes mud below ~380Hz and brightens 3.5-6kHz chime
      this.bodyLp += 0.05 * (pitched - this.bodyLp);
      const tightened = pitched - this.bodyLp * 0.65;
      this.crispLp += 0.35 * (tightened - this.crispLp);
      const brightEdge = tightened - this.crispLp;
      pitched = (tightened + brightEdge * 0.85) * 1.38;
    } else if (cfg.mode === 'autotune') {
      // Louder Autotune harmonic punch + mid-forward clarity
      this.crispLp += 0.30 * (pitched - this.crispLp);
      const autotuneEdge = pitched - this.crispLp;
      const boost = Math.max(1.0, Math.min(2.2, cfg.autotuneLoudBoost || 1.45));
      pitched = (pitched + autotuneEdge * 0.55) * boost;
    }

    return pitched;
  }
}
