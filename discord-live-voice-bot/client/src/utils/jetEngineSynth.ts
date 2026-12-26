import type { JetEngineStyle } from '../types';

export interface JetStyleSpec {
  id: JetEngineStyle;
  label: string;
  badge: string;
  minWhineHz: number;
  maxWhineHz: number;
  subWeight: number;
  roarWeight: number;
  whineWeight: number;
  crackleWeight: number;
}

export const JET_STYLE_SPECS: Record<JetEngineStyle, JetStyleSpec> = {
  airways: {
    id: 'airways',
    label: '🪖 Airways (Army Plane)',
    badge: 'ARMY COCKPIT BLAST',
    minWhineHz: 240,
    maxWhineHz: 680,
    subWeight: 1.85,
    roarWeight: 1.65,
    whineWeight: 0.28,
    crackleWeight: 0.55,
  },
  afterburner: {
    id: 'afterburner',
    label: '✈️ F-22 Raptor Afterburner',
    badge: 'FULL BLAST',
    minWhineHz: 320,
    maxWhineHz: 1150,
    subWeight: 1.55,
    roarWeight: 1.35,
    whineWeight: 0.25,
    crackleWeight: 0.72,
  },
  fighter: {
    id: 'fighter',
    label: '🚀 F-16 Jet Exhaust',
    badge: 'TURBINE ROAR',
    minWhineHz: 420,
    maxWhineHz: 1450,
    subWeight: 1.35,
    roarWeight: 1.25,
    whineWeight: 0.34,
    crackleWeight: 0.58,
  },
  boeing: {
    id: 'boeing',
    label: '🛫 747 Heavy Takeoff',
    badge: 'BASS THUNDER',
    minWhineHz: 190,
    maxWhineHz: 780,
    subWeight: 1.75,
    roarWeight: 1.50,
    whineWeight: 0.22,
    crackleWeight: 0.32,
  },
  scrape_screech: {
    id: 'scrape_screech',
    label: '🔊 Heavy Drag & Pitch Screech',
    badge: 'DRAG + HIGH PITCH',
    minWhineHz: 4200,
    maxWhineHz: 6800,
    subWeight: 1.65,
    roarWeight: 1.20,
    whineWeight: 0.40,
    crackleWeight: 0.90,
  },
};

function fastSoftClip(x: number): number {
  if (x > 2.95) return 0.995;
  if (x < -2.95) return -0.995;
  const x2 = x * x;
  return (x * (27.0 + x2)) / (27.0 + 9.0 * x2);
}

/**
 * Procedural 48 kHz Military Airways / Army-Grade Aircraft & Jet Synthesizer.
 * Generates thick enclosed army cockpit thunder, twin-engine pressure beating,
 * deep dark exhaust turbulence (no thin vacuum-cleaner hiss), and optional screech/boom bursts.
 */
export class JetEngineSynth {
  private readonly sampleRate: number;
  private currentThrottle = 0.85;
  private whinePhase = 0;
  private whinePhase2 = 0;
  private subPhase = 0;
  private subPhase2 = 0;
  private lfoPhase = 0;

  // Deep brown/pink cockpit & exhaust turbulence filters
  private subLp = 0;
  private subLp2 = 0;
  private roarLp = 0;
  private roarHp = 0;
  private prevWhite = 0;
  private crackleLp = 0;

  // Heavy furniture-drag / floor-scrape slip-stick friction physics
  private dragPhase = 0;
  private scrapeLp = 0;
  private thudEnv = 0;
  private thudPhase = 0;
  private thudCooldown = 0;

  // Optional high-pitch screech / chirp ("pitch-pitch!") state
  private screechEnv = 0;
  private screechPhase = 0;
  private screechFreq = 4800;
  private screechTargetFreq = 5900;
  private screechCooldown = 0;
  private screechBurstLeft = 0;
  private screechBurstTimer = 0;

  // Supersonic sonic-boom shockwave state
  private boomEnv = 0;
  private boomPhase = 0;
  private boomFreq = 160;

  constructor(sampleRate: number = 48000) {
    this.sampleRate = sampleRate;
  }

  public reset(): void {
    this.whinePhase = 0;
    this.whinePhase2 = 0;
    this.subPhase = 0;
    this.subPhase2 = 0;
    this.lfoPhase = 0;
    this.subLp = 0;
    this.subLp2 = 0;
    this.roarLp = 0;
    this.roarHp = 0;
    this.prevWhite = 0;
    this.crackleLp = 0;
    this.dragPhase = 0;
    this.scrapeLp = 0;
    this.thudEnv = 0;
    this.thudPhase = 0;
    this.thudCooldown = 0;
    this.screechEnv = 0;
    this.screechPhase = 0;
    this.screechCooldown = 0;
    this.screechBurstLeft = 0;
    this.screechBurstTimer = 0;
    this.boomEnv = 0;
  }

  public getCurrentThrottle(): number {
    return this.currentThrottle;
  }

  public triggerSonicBoom(): void {
    this.boomEnv = 2.0;
    this.boomPhase = 0;
    this.boomFreq = 175;
  }

  public triggerScreechBurst(count: number = 2): void {
    this.screechEnv = 1.45;
    this.screechFreq = 4350 + Math.random() * 1100;
    this.screechTargetFreq = 5600 + Math.random() * 1400;
    if (count > 1) {
      this.screechBurstLeft = count - 1;
      this.screechBurstTimer = Math.floor(this.sampleRate * (0.065 + Math.random() * 0.085));
    }
  }

  public nextSample(
    style: JetEngineStyle,
    targetThrottle: number,
    isAfterburner: boolean,
    screechEnabled: boolean = false
  ): number {
    const spec = JET_STYLE_SPECS[style];
    const desired = isAfterburner
      ? 1.0
      : Math.max(0.1, Math.min(1.0, targetThrottle));

    const rate = desired > this.currentThrottle ? 0.00016 : 0.00006;
    this.currentThrottle += (desired - this.currentThrottle) * rate;
    const thr = this.currentThrottle;

    const white = Math.random() * 2.0 - 1.0;

    // Optional high-pitch chirp/screech synthesizer (disabled on 'airways' so airways never sounds like a vacuum cleaner)
    let screechSample = 0;
    if (screechEnabled && style !== 'airways') {
      if (this.screechCooldown > 0) this.screechCooldown--;
      if (this.screechCooldown === 0) {
        const triggerProb = style === 'scrape_screech'
          ? (0.000095 + thr * 0.00014)
          : (0.000045 + thr * 0.00008);
        if (Math.random() < triggerProb) {
          this.triggerScreechBurst(Math.random() < 0.65 ? 3 : 2);
          this.screechCooldown = Math.floor(
            this.sampleRate * (style === 'scrape_screech' ? (0.18 + Math.random() * 0.42) : (0.35 + Math.random() * 0.65))
          );
        }
      }

      if (this.screechBurstLeft > 0) {
        this.screechBurstTimer--;
        if (this.screechBurstTimer <= 0) {
          this.screechBurstLeft--;
          this.screechEnv = 1.25 + Math.random() * 0.35;
          this.screechFreq = 4450 + Math.random() * 950;
          this.screechTargetFreq = 5800 + Math.random() * 1100;
          this.screechBurstTimer = Math.floor(this.sampleRate * (0.055 + Math.random() * 0.075));
        }
      }

      if (this.screechEnv > 0.002) {
        this.screechFreq += (this.screechTargetFreq - this.screechFreq) * 0.0012;
        const vib = 1.0 + 0.045 * Math.sin(this.screechPhase * 0.037);
        this.screechPhase += (this.screechFreq * vib) / this.sampleRate;
        if (this.screechPhase >= 1.0) this.screechPhase -= 1.0;
        const mainTone = Math.sin(this.screechPhase * 6.2831853);
        const harmonic = Math.sin(this.screechPhase * 12.5663706) * 0.45;
        screechSample = this.screechEnv * (mainTone + harmonic + white * 0.14);
        this.screechEnv *= 0.9993;
      }
    }

    // Optional Sonic Boom blast
    let boom = 0;
    if (this.boomEnv > 0.002) {
      this.boomPhase += (2.0 * Math.PI * this.boomFreq) / this.sampleRate;
      this.boomFreq = Math.max(38, this.boomFreq * 0.9985);
      boom = this.boomEnv * (Math.sin(this.boomPhase) * 0.85 + white * 0.75);
      this.boomEnv *= 0.9978;
    }

    if (style === 'airways') {
      // ARMY-GRADE COCKPIT / C-130 + FIGHTER JET WALL OF SOUND (Zero thin 4-8kHz vacuum-cleaner hiss!)
      // 1. Twin-turbine low-frequency prop/jet beat (48Hz & 74Hz beating at ~6.8Hz pressure wave)
      this.lfoPhase += (2.0 * Math.PI * 6.8) / this.sampleRate;
      if (this.lfoPhase > 6.2831853) this.lfoPhase -= 6.2831853;
      const cabinBeat = 1.0 + 0.22 * Math.sin(this.lfoPhase);

      this.subPhase += ((46.0 + thr * 42.0) / this.sampleRate);
      if (this.subPhase >= 1.0) this.subPhase -= 1.0;
      this.subPhase2 += ((72.0 + thr * 64.0) / this.sampleRate);
      if (this.subPhase2 >= 1.0) this.subPhase2 -= 1.0;

      // Cascaded 2-pole brown noise (~350Hz cutoff) for thick, chest-rattling fuselage thunder
      this.subLp += 0.022 * (white - this.subLp);
      this.subLp2 += 0.028 * (this.subLp - this.subLp2);
      const turbinePulse =
        Math.sin(this.subPhase * 6.2831853) * 0.65 +
        Math.sin(this.subPhase2 * 6.2831853) * 0.45 +
        Math.sin(this.subPhase * 12.5663706) * 0.25;
      const subThunder = (this.subLp2 * 8.5 + turbinePulse * 0.85) * cabinBeat * spec.subWeight;

      // 2. Dark heavy cockpit jet-exhaust wash (strongly low-passed ~750Hz, never vacuum white-hiss)
      this.roarLp += (0.045 + thr * 0.055) * (white - this.roarLp);
      this.roarHp += 0.0025 * (this.roarLp - this.roarHp);
      const darkJetWash = (this.roarLp - this.roarHp) * (2.6 + thr * 1.8) * cabinBeat * spec.roarWeight;

      // 3. Warm army turbine spool hum (240-680Hz saw-clipped partials, mechanical military power)
      const spoolHz = spec.minWhineHz + (spec.maxWhineHz - spec.minWhineHz) * thr;
      this.whinePhase += spoolHz / this.sampleRate;
      if (this.whinePhase >= 1.0) this.whinePhase -= 1.0;
      const spoolSaw = fastSoftClip(Math.sin(this.whinePhase * 6.2831853) * 1.4 + Math.sin(this.whinePhase * 12.5663706) * 0.45);
      const turbineHum = spoolSaw * spec.whineWeight * (0.5 + thr * 0.6);

      // 4. Heavy afterburner exhaust rumble bursts (kept warm below ~1.2kHz)
      const burnerDrive = isAfterburner ? 1.0 : Math.max(0, (thr - 0.5) * 2.0);
      const burst = Math.abs(white) > 0.80 ? white * 2.4 : white * 0.6;
      this.crackleLp += 0.14 * (burst - this.crackleLp);
      const exhaustFlutter = this.crackleLp * spec.crackleWeight * burnerDrive;

      const rawArmy = subThunder + darkJetWash + turbineHum + exhaustFlutter + boom;
      const abDrive = isAfterburner ? 1.95 : 1.35 + thr * 0.55;
      return fastSoftClip(fastSoftClip(rawArmy * abDrive) * 1.75);
    }

    if (style === 'scrape_screech') {
      this.dragPhase += ((5.5 + thr * 9.5) / this.sampleRate);
      if (this.dragPhase >= 1.0) this.dragPhase -= 1.0;
      const slipStick = Math.pow(0.5 + 0.5 * Math.sin(this.dragPhase * 6.2831853), 1.6);

      this.subPhase += ((55.0 + thr * 48.0) / this.sampleRate);
      if (this.subPhase >= 1.0) this.subPhase -= 1.0;
      this.subLp += 0.022 * (white - this.subLp);
      const dragSub = (this.subLp * 5.8 + Math.sin(this.subPhase * 6.2831853) * 0.55) * (0.45 + 0.85 * slipStick);

      const hpRaw = white - this.prevWhite * 0.55;
      this.prevWhite = white;
      this.scrapeLp += (0.07 + thr * 0.14) * (hpRaw - this.scrapeLp);
      const scrapeFriction = this.scrapeLp * (1.4 + 1.8 * slipStick);

      if (this.thudCooldown > 0) this.thudCooldown--;
      if (this.thudCooldown === 0 && Math.random() < (0.00012 + thr * 0.00018)) {
        this.thudEnv = 1.65;
        this.thudPhase = 0;
        this.thudCooldown = Math.floor(this.sampleRate * (0.11 + Math.random() * 0.24));
      }
      let thud = 0;
      if (this.thudEnv > 0.003) {
        this.thudPhase += (2.0 * Math.PI * 82.0) / this.sampleRate;
        thud = this.thudEnv * (Math.sin(this.thudPhase) * 0.9 + this.subLp * 2.2);
        this.thudEnv *= 0.9985;
      }

      const rawDrag =
        dragSub * spec.subWeight +
        scrapeFriction * spec.roarWeight +
        thud +
        screechSample * 1.15 +
        boom;

      const drive = isAfterburner ? 1.85 : 1.15 + thr * 0.55;
      return fastSoftClip(fastSoftClip(rawDrag * drive) * 1.65);
    }

    // Standard Jet Modes (warmer low-passed exhaust wash — no vacuum cleaner hiss)
    this.lfoPhase += (2.0 * Math.PI * 9.5) / this.sampleRate;
    if (this.lfoPhase > 6.2831853) this.lfoPhase -= 6.2831853;
    const flutter = 1.0 + 0.16 * Math.sin(this.lfoPhase);

    this.subPhase += ((48.0 + thr * 62.0) / this.sampleRate);
    if (this.subPhase >= 1.0) this.subPhase -= 1.0;
    this.subLp += 0.018 * (white - this.subLp);
    const subNoise = this.subLp * 5.8 + Math.sin(this.subPhase * 6.2831853) * 0.45;

    const hpRaw = white - this.prevWhite * 0.40;
    this.prevWhite = white;
    this.roarLp += (0.055 + thr * 0.095) * (hpRaw - this.roarLp);
    this.roarHp += 0.003 * (this.roarLp - this.roarHp);
    const roarWash = (this.roarLp - this.roarHp) * (2.1 + thr * 1.5) * flutter;

    const whineHz = spec.minWhineHz + (spec.maxWhineHz - spec.minWhineHz) * thr;
    this.whinePhase += whineHz / this.sampleRate;
    if (this.whinePhase >= 1.0) this.whinePhase -= 1.0;
    this.whinePhase2 += (whineHz * 1.51) / this.sampleRate;
    if (this.whinePhase2 >= 1.0) this.whinePhase2 -= 1.0;
    const whine =
      (Math.sin(this.whinePhase * 6.2831853) * 0.65 +
        Math.sin(this.whinePhase2 * 6.2831853) * 0.35) *
      spec.whineWeight *
      (0.45 + thr * 0.65);

    let crackle = 0;
    const burnerDrive = isAfterburner ? 1.0 : Math.max(0, (thr - 0.72) * 3.5);
    if (burnerDrive > 0.01) {
      const burst = Math.abs(white) > 0.86 ? white * 2.2 : white * 0.45;
      this.crackleLp += 0.22 * (burst - this.crackleLp);
      crackle = this.crackleLp * spec.crackleWeight * burnerDrive;
    }

    const total =
      subNoise * spec.subWeight * (0.65 + thr * 0.75) +
      roarWash * spec.roarWeight +
      whine +
      crackle +
      screechSample * 0.85 +
      boom;

    const abScale = isAfterburner ? 1.75 : 1.05 + thr * 0.45;
    return fastSoftClip(fastSoftClip(total * abScale) * 1.55);
  }
}
