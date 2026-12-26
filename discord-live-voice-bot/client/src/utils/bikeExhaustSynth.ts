import type { BikeExhaustStyle } from '../types';

export interface BikeStyleSpec {
  id: BikeExhaustStyle;
  label: string;
  badge: string;
  minRpm: number;
  maxRpm: number;
  cylindersPerRev: number;
  irregularOffset: number; // V-twin uneven firing offset (0 = even)
  pulseSharpness: number;
  pipeFreqHz: number;
  subMix: number;
  raspMix: number;
  popChanceOnDecel: number;
}

export const BIKE_STYLE_SPECS: Record<BikeExhaustStyle, BikeStyleSpec> = {
  superbike: {
    id: 'superbike',
    label: '🏍️ 1000cc Superbike',
    badge: 'INLINE-4',
    minRpm: 1600,
    maxRpm: 14000,
    cylindersPerRev: 2.0,
    irregularOffset: 0.0,
    pulseSharpness: 4.5,
    pipeFreqHz: 240,
    subMix: 0.65,
    raspMix: 0.42,
    popChanceOnDecel: 0.35,
  },
  vtwin: {
    id: 'vtwin',
    label: '🔥 Harley V-Twin',
    badge: 'DEEP LUMP',
    minRpm: 1000,
    maxRpm: 6800,
    cylindersPerRev: 0.9,
    irregularOffset: 0.31,
    pulseSharpness: 6.2,
    pipeFreqHz: 115,
    subMix: 1.05,
    raspMix: 0.28,
    popChanceOnDecel: 0.45,
  },
  dirtbike: {
    id: 'dirtbike',
    label: '🏁 2-Stroke Dirtbike',
    badge: 'BRAAAP',
    minRpm: 1800,
    maxRpm: 11500,
    cylindersPerRev: 1.0,
    irregularOffset: 0.0,
    pulseSharpness: 7.5,
    pipeFreqHz: 330,
    subMix: 0.45,
    raspMix: 0.65,
    popChanceOnDecel: 0.25,
  },
  racepipe: {
    id: 'racepipe',
    label: '💥 Akrapovic Straight Pipe',
    badge: 'DE-CAT POPS',
    minRpm: 1700,
    maxRpm: 13500,
    cylindersPerRev: 1.5,
    irregularOffset: 0.14,
    pulseSharpness: 5.8,
    pipeFreqHz: 205,
    subMix: 0.85,
    raspMix: 0.58,
    popChanceOnDecel: 0.85,
  },
};

/**
 * Procedural 48 kHz Motorcycle Exhaust Synthesizer.
 * Combines cylinder combustion pulses, uneven V-twin timing, exhaust pipe resonance,
 * grit turbulence, and decel exhaust backfire pops.
 */
export class BikeExhaustSynth {
  private readonly sampleRate: number;
  private phase1 = 0;
  private phase2 = 0;
  private subPhase = 0;
  private currentRpm = 1800;
  private lpState = 0;
  private pipeLow = 0;
  private pipeBand = 0;
  private gritLp = 0;
  private popEnv = 0;
  private popCooldown = 0;
  private lfoPhase = 0;

  // Explosive exhaust gunshot / anti-lag bang state
  private shotCrackEnv = 0;
  private shotBoomEnv = 0;
  private shotBoomPhase = 0;
  private shotBoomFreq = 140;
  private shotBurstLeft = 0;
  private shotBurstTimer = 0;
  private autoShotCooldown = 0;

  constructor(sampleRate: number = 48000) {
    this.sampleRate = sampleRate;
  }

  public reset(): void {
    this.phase1 = 0;
    this.phase2 = 0;
    this.subPhase = 0;
    this.lpState = 0;
    this.pipeLow = 0;
    this.pipeBand = 0;
    this.gritLp = 0;
    this.popEnv = 0;
    this.popCooldown = 0;
    this.shotCrackEnv = 0;
    this.shotBoomEnv = 0;
    this.shotBurstLeft = 0;
    this.shotBurstTimer = 0;
    this.autoShotCooldown = 0;
  }

  public getCurrentRpm(): number {
    return this.currentRpm;
  }

  /**
   * Fire an explosive unburnt-fuel exhaust gunshot bang + optional flame follow-up pops.
   */
  public triggerShot(burstCount: number = 2): void {
    this.shotCrackEnv = 1.85;
    this.shotBoomEnv = 1.65;
    this.shotBoomFreq = 195;
    this.shotBoomPhase = 0;
    if (burstCount > 1) {
      this.shotBurstLeft = burstCount - 1;
      this.shotBurstTimer = Math.floor(this.sampleRate * (0.045 + Math.random() * 0.055));
    }
  }

  /**
   * Generate one mono float sample in [-1, 1] and advance engine physics toward targetRpm.
   */
  public nextSample(
    style: BikeExhaustStyle,
    targetRpm: number,
    isRevving: boolean,
    shotsEnabled: boolean = true
  ): number {
    const spec = BIKE_STYLE_SPECS[style];
    const desiredRpm = isRevving
      ? spec.maxRpm * 0.96
      : Math.max(spec.minRpm, Math.min(spec.maxRpm, targetRpm));

    const prevRpm = this.currentRpm;
    // Fast throttle snap up, heavier flywheel deceleration down
    const rate = desiredRpm > this.currentRpm ? 0.00018 : 0.000065;
    this.currentRpm += (desiredRpm - this.currentRpm) * rate;
    const isDecel = this.currentRpm < prevRpm - 0.03;
    const rpmRatio = Math.max(0, Math.min(1, (this.currentRpm - spec.minRpm) / (spec.maxRpm - spec.minRpm)));

    // Slight natural engine idle jitter / flutter
    this.lfoPhase = (this.lfoPhase + (2 * Math.PI * 7.5) / this.sampleRate) % (2 * Math.PI);
    const rpmJitter = this.currentRpm * (1.0 + 0.014 * Math.sin(this.lfoPhase));

    const firingHz = Math.max(8, (rpmJitter / 60.0) * spec.cylindersPerRev);
    const step = firingHz / this.sampleRate;

    this.phase1 += step;
    if (this.phase1 >= 1.0) this.phase1 -= 1.0;

    this.phase2 = (this.phase1 + (spec.irregularOffset > 0 ? spec.irregularOffset : 0.5)) % 1.0;

    this.subPhase += (firingHz * 0.5) / this.sampleRate;
    if (this.subPhase >= 1.0) this.subPhase -= 1.0;

    // Combustion stroke pulses (sharp attack, exponential tail)
    const p1 = Math.exp(-this.phase1 * spec.pulseSharpness) * Math.sin(this.phase1 * Math.PI * 2.0 + 0.35);
    const p2 = spec.irregularOffset > 0
      ? Math.exp(-this.phase2 * spec.pulseSharpness) * Math.sin(this.phase2 * Math.PI * 2.0 + 0.25)
      : Math.exp(-this.phase2 * (spec.pulseSharpness * 1.1)) * Math.sin(this.phase2 * Math.PI * 2.0) * 0.65;

    // Crankcase sub-bass thump
    const subThump = Math.sin(this.subPhase * Math.PI * 2.0) * spec.subMix;

    // Exhaust turbulence / mechanical rasp synced to combustion stroke
    const pulseEnv = Math.exp(-this.phase1 * 3.5);
    const white = Math.random() * 2.0 - 1.0;
    this.gritLp += 0.28 * (white - this.gritLp);
    const exhaustRasp = this.gritLp * (0.25 + 0.95 * pulseEnv) * spec.raspMix;

    // Decel exhaust pops / backfire crackles
    if (this.popCooldown > 0) this.popCooldown--;
    if (isDecel && this.currentRpm > spec.minRpm * 1.35 && this.popCooldown === 0) {
      if (Math.random() < (spec.popChanceOnDecel * 0.00045)) {
        this.popEnv = 1.25 + Math.random() * 0.65;
        this.popCooldown = Math.floor(this.sampleRate * (0.04 + Math.random() * 0.09));
      }
    }
    const backfire = this.popEnv > 0.001 ? this.popEnv * (white * 0.9 + Math.sin(this.phase1 * 18.0) * 0.55) : 0;
    this.popEnv *= 0.9965;

    // Mid-exhaust automatic gunshot bangs (fires cleanly mid-rev / decel / high throttle)
    if (this.autoShotCooldown > 0) this.autoShotCooldown--;
    if (shotsEnabled && this.autoShotCooldown === 0 && (isRevving || isDecel || rpmRatio > 0.32)) {
      const fireProb = (isRevving ? 0.000085 : isDecel ? 0.00011 : 0.00004) * (0.65 + spec.popChanceOnDecel);
      if (Math.random() < fireProb) {
        this.triggerShot(Math.random() < 0.55 ? 2 : 3);
        this.autoShotCooldown = Math.floor(this.sampleRate * (0.38 + Math.random() * 0.75));
      }
    }

    // Secondary rapid follow-up flame pops after initial shot
    if (this.shotBurstLeft > 0) {
      this.shotBurstTimer--;
      if (this.shotBurstTimer <= 0) {
        this.shotBurstLeft--;
        this.shotCrackEnv = 1.35 + Math.random() * 0.4;
        this.shotBoomEnv = 1.15 + Math.random() * 0.35;
        this.shotBoomFreq = 165;
        this.shotBoomPhase = 0;
        this.shotBurstTimer = Math.floor(this.sampleRate * (0.04 + Math.random() * 0.065));
      }
    }

    // Render explosive shot wave (supersonic noise crack + pitch-drop sub cannon boom)
    let shotSample = 0;
    if (this.shotCrackEnv > 0.002 || this.shotBoomEnv > 0.002) {
      this.shotBoomPhase += (2.0 * Math.PI * this.shotBoomFreq) / this.sampleRate;
      this.shotBoomFreq = Math.max(48, this.shotBoomFreq * 0.9988);
      const crack = this.shotCrackEnv * (white * 0.95 + Math.sin(this.shotBoomPhase * 3.1) * 0.4);
      const boom = this.shotBoomEnv * Math.sin(this.shotBoomPhase);
      shotSample = crack + boom;
      this.shotCrackEnv *= 0.992;  // ~10ms ultra-punchy transient snap
      this.shotBoomEnv *= 0.9982;  // ~65ms deep pipe cannon decay
    }

    // Combine raw cylinder combustion + sub + rasp + decel pops
    const raw = (p1 + p2) * 1.1 + subThump * 0.68 + exhaustRasp * 1.15 + backfire;

    // Exhaust pipe formant resonance (SVF bandpass)
    const fPipe = Math.min(0.45, (2.0 * Math.sin(Math.PI * (spec.pipeFreqHz / this.sampleRate))));
    const qPipe = 0.72;
    const hp = raw - this.pipeLow - qPipe * this.pipeBand;
    this.pipeBand += fPipe * hp;
    this.pipeLow += fPipe * this.pipeBand;

    // Warm muffler low-pass + dual-stage overdrive saturation (surge louder on rev)
    const shaped = raw * 0.62 + this.pipeBand * 1.45 + this.pipeLow * 0.65;
    this.lpState += 0.44 * (shaped - this.lpState);

    const rpmDrive = (2.15 + rpmRatio * 2.85) * (isRevving ? 1.55 : 1.0);
    const engineBed = Math.tanh(Math.tanh(this.lpState * rpmDrive) * 1.45) * 0.88;
    const shotSnap = Math.tanh(shotSample * 1.9) * 0.65;
    return Math.max(-0.995, Math.min(0.995, engineBed + shotSnap));
  }
}
