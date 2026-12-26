(function() {
    'use strict';
    console.log('%c⚡ [GOD-X TOOLS] Initializing Apex Engine...', 'color:#ff0055;font-weight:900;font-size:16px;text-shadow:0 0 8px #ff0055;');

    if (window.GodXToolsActive) {
        console.log('[GOD-X TOOLS] Already active in this tab.');
        return;
    }
    window.GodXToolsActive = true;

    const MAX_GAIN = 300;
    const DEFAULTS = { 
        gain: 64, 
        echo: 0, 
        reverb: 0.28,
        talkset: 0, 
        dominance: 0.35, 
        boost: 0.45, 
        punch: 0.25, 
        wide: 0.20, 
        gate: 0 
    };
    let PARAMS = { ...DEFAULTS };

    const WORKLET_CODE = `
        class GodXProcessor extends AudioWorkletProcessor {
            static get parameterDescriptors() {
                return [
                    { name: 'gain', defaultValue: ${DEFAULTS.gain}, minValue: 1, maxValue: ${MAX_GAIN} },
                    { name: 'echo', defaultValue: ${DEFAULTS.echo} },
                    { name: 'reverb', defaultValue: ${DEFAULTS.reverb} },
                    { name: 'talkset', defaultValue: ${DEFAULTS.talkset} },
                    { name: 'dominance', defaultValue: ${DEFAULTS.dominance} },
                    { name: 'boost', defaultValue: ${DEFAULTS.boost} },
                    { name: 'punch', defaultValue: ${DEFAULTS.punch} },
                    { name: 'wide', defaultValue: ${DEFAULTS.wide} },
                    { name: 'gate', defaultValue: ${DEFAULTS.gate} }
                ];
            }
            constructor() { 
                super(); 
                this.voiceEnvelope = 0;
                this.envelopeAttack = Math.exp(-1 / (sampleRate * 0.0015));
                this.envelopeRelease = Math.exp(-1 / (sampleRate * 0.075));
                this.echoDelay = Math.round(sampleRate * 0.09);
                
                this.echoBufSize = this.echoDelay + 1;
                this.echoBuf = new Float32Array(this.echoBufSize); 
                this.echoPtr = 0; 

                this.haasSize = 1440;
                this.haasBuf = new Float32Array(this.haasSize);
                this.haasPtr = 0;

                // Stereo Freeverb-style Algorithmic Reverb (pre-delay + HPF + 6 combs/ch + 3 allpasses/ch)
                const srScale = sampleRate / 44100;
                const stereoSpread = Math.round(23 * srScale);
                this.revPreDelaySize = Math.max(1, Math.round(sampleRate * 0.022));
                this.revPreDelayBuf = new Float32Array(this.revPreDelaySize);
                this.revPreDelayPtr = 0;
                this.revHpCoef = Math.exp(-2 * Math.PI * 200 / sampleRate);
                this.revHpIn = 0;
                this.revHpOut = 0;

                const combBase = [1116, 1188, 1277, 1356, 1422, 1557];
                this.combsL = combBase.map(n => {
                    const size = Math.max(16, Math.round(n * srScale));
                    return { buf: new Float32Array(size), size, ptr: 0, damp: 0 };
                });
                this.combsR = combBase.map(n => {
                    const size = Math.max(16, Math.round(n * srScale) + stereoSpread);
                    return { buf: new Float32Array(size), size, ptr: 0, damp: 0 };
                });

                const apBase = [556, 441, 341];
                this.allpassL = apBase.map(n => {
                    const size = Math.max(8, Math.round(n * srScale));
                    return { buf: new Float32Array(size), size, ptr: 0 };
                });
                this.allpassR = apBase.map(n => {
                    const size = Math.max(8, Math.round(n * srScale) + stereoSpread);
                    return { buf: new Float32Array(size), size, ptr: 0 };
                });

                this.dcIn = 0;
                this.dcOut = 0;

                this.presLow = 0;
                this.presBand = 0;
                this.bassLow = 0;
                this.bassBand = 0;

                this.gateEnv = 0.0;
                this.meterCounter = 0;
                this.peakVal = 0;
            }

            process(inputs, outputs, parameters) {
                const input = inputs[0]; 
                const output = outputs[0];
                if (!input || !input[0]) return true;

                const g = parameters.gain[0];
                const e = parameters.echo[0];
                const rev = parameters.reverb[0];
                const t = parameters.talkset[0];
                const dom = parameters.dominance[0];
                const b = parameters.boost[0];
                const punch = parameters.punch[0];
                const wide = parameters.wide[0];
                const gateThresh = parameters.gate[0];

                const numSamples = input[0].length;
                const outL = output[0];
                const outR = output[1] || output[0];

                const fPres = 0.44; 
                const qPres = 1.1;
                const fBass = 0.0235;
                const qBass = 0.9;

                const masterGain = g * (1 + b * 3.0);
                const compressionThreshold = 0.28;
                const makeupGain = 1.7 + b * 1.6;
                const outputCeiling = 0.992;
                const revFeedback = 0.70 + rev * 0.20;
                const revDamp = 0.35;
                const revWetGain = rev * 0.65;

                const softLimit = (val, knee, ceiling) => {
                    const mag = Math.abs(val);
                    if (mag > knee) {
                        const headroom = ceiling - knee;
                        return Math.sign(val) * (knee + headroom * Math.tanh((mag - knee) / headroom));
                    }
                    return val;
                };

                for (let i = 0; i < numSamples; i++) {
                    let s = input[0][i];

                    // 1. DC-BLOCKER (Strips DC drift for 100% full-scale peak symmetry)
                    const dc = s - this.dcIn + 0.996 * this.dcOut;
                    this.dcIn = s;
                    this.dcOut = isNaN(dc) ? 0 : dc;
                    s = this.dcOut;

                    // 2. INTELLIGENT NOISE GATE (Clean silence, zero background hiss)
                    if (gateThresh > 0.01) {
                        const absIn = Math.abs(s);
                        this.gateEnv = absIn > this.gateEnv ? this.gateEnv * 0.8 + absIn * 0.2 : this.gateEnv * 0.9995;
                        const targetThresh = gateThresh * 0.04;
                        if (this.gateEnv < targetThresh) {
                            const gateGain = Math.max(0, this.gateEnv / (targetThresh + 1e-6));
                            s *= gateGain;
                        }
                    }

                    // 3. PSYCHOACOUSTIC PRESENCE PEAK (3.4kHz ear canal resonance cut)
                    if (dom > 0) {
                        const highP = s - this.presLow - qPres * this.presBand;
                        const bandP = this.presBand + fPres * highP;
                        const lowP = this.presLow + fPres * bandP;
                        this.presLow = isNaN(lowP) ? 0 : lowP;
                        this.presBand = isNaN(bandP) ? 0 : bandP;
                        s += this.presBand * (dom * 7.5);
                    }

                    // 4. SUB-BASS & CHEST PUNCH (180Hz body expansion)
                    if (punch > 0) {
                        const highB = s - this.bassLow - qBass * this.bassBand;
                        const bandB = this.bassBand + fBass * highB;
                        const lowB = this.bassLow + fBass * bandB;
                        this.bassLow = isNaN(lowB) ? 0 : lowB;
                        this.bassBand = isNaN(bandB) ? 0 : bandB;
                        s += (lowB * 1.5 + this.bassBand) * (punch * 5.5);
                    }

                    // 5. DOMINATOR LEVELER + MAKEUP GAIN (Maximizes RMS density)
                    s *= masterGain;
                    const level = Math.abs(s);
                    const smoothing = level > this.voiceEnvelope ? this.envelopeAttack : this.envelopeRelease;
                    this.voiceEnvelope = smoothing * this.voiceEnvelope + (1 - smoothing) * level;
                    if (this.voiceEnvelope > compressionThreshold) {
                        s *= Math.pow(compressionThreshold / this.voiceEnvelope, 0.85);
                    }
                    s *= makeupGain;

                    // 6. MULTI-STAGE GOD-X SATURATION & ASYMMETRICAL WAVEFOLDING
                    if (t > 0.01) {
                        const drive = 1.0 + t * 6.5;
                        let x = s * drive;

                        // Asymmetrical overdrive
                        x = x >= 0 ? Math.tanh(x) : Math.tanh(x * 1.25) / 1.25;

                        // Harmonic wavefolding
                        if (t > 0.45) {
                            const foldAmt = (t - 0.45) * 2.0;
                            const folded = Math.sin(x * (1.0 + foldAmt * 3.5));
                            x = (1.0 - foldAmt * 0.45) * x + (foldAmt * 0.45) * folded;
                        }

                        // Brickwall RMS Maximizer
                        if (t > 0.8) {
                            const wallAmt = (t - 0.8) * 5.0;
                            x = Math.max(-1.0, Math.min(1.0, x * (1.0 + wallAmt * 8.0)));
                            x = Math.sign(x) * Math.pow(Math.abs(x), 0.2);
                        }

                        s = x;
                    }

                    // 7. LIGHT ECHO TAP
                    const readPtr = (this.echoPtr + this.echoBufSize - this.echoDelay) % this.echoBufSize;
                    const tap = this.echoBuf[readPtr];
                    this.echoBuf[this.echoPtr] = e > 0 ? Math.tanh(s) + tap * 0.16 : 0;
                    this.echoPtr = (this.echoPtr + 1) % this.echoBufSize;
                    s += tap * (e * 0.08);

                    // Soft-clip dry vocal up toward full scale before spatial/reverb stage
                    s = softLimit(s, 0.78, outputCeiling);
                    if (!Number.isFinite(s)) s = 0;

                    // 8. STEREO ALGORITHMIC REVERB (Pre-delayed, high-passed, dry-dominant)
                    let revWetL = 0;
                    let revWetR = 0;
                    if (rev > 0.001) {
                        const revHp = this.revHpCoef * (this.revHpOut + s - this.revHpIn);
                        this.revHpIn = s;
                        this.revHpOut = Number.isFinite(revHp) ? revHp : 0;

                        const preOut = this.revPreDelayBuf[this.revPreDelayPtr];
                        this.revPreDelayBuf[this.revPreDelayPtr] = this.revHpOut;
                        this.revPreDelayPtr = (this.revPreDelayPtr + 1) % this.revPreDelaySize;

                        let sumL = 0;
                        let sumR = 0;
                        for (let c = 0; c < 6; c++) {
                            const cL = this.combsL[c];
                            const outCL = cL.buf[cL.ptr];
                            cL.damp = outCL * (1 - revDamp) + cL.damp * revDamp;
                            cL.buf[cL.ptr] = preOut + cL.damp * revFeedback;
                            cL.ptr = (cL.ptr + 1) % cL.size;
                            sumL += outCL;

                            const cR = this.combsR[c];
                            const outCR = cR.buf[cR.ptr];
                            cR.damp = outCR * (1 - revDamp) + cR.damp * revDamp;
                            cR.buf[cR.ptr] = preOut + cR.damp * revFeedback;
                            cR.ptr = (cR.ptr + 1) % cR.size;
                            sumR += outCR;
                        }

                        revWetL = sumL * 0.11;
                        revWetR = sumR * 0.11;
                        for (let a = 0; a < 3; a++) {
                            const aL = this.allpassL[a];
                            const bufOutL = aL.buf[aL.ptr];
                            aL.buf[aL.ptr] = revWetL + bufOutL * 0.5;
                            revWetL = bufOutL - revWetL * 0.5;
                            aL.ptr = (aL.ptr + 1) % aL.size;

                            const aR = this.allpassR[a];
                            const bufOutR = aR.buf[aR.ptr];
                            aR.buf[aR.ptr] = revWetR + bufOutR * 0.5;
                            revWetR = bufOutR - revWetR * 0.5;
                            aR.ptr = (aR.ptr + 1) % aR.size;
                        }
                    }

                    // 9. HAAS DUAL-EAR WIDENER + REVERB BLEND + FINAL CEILING LIMITER
                    let leftSample = s;
                    let rightSample = s;

                    if (wide > 0.01) {
                        this.haasBuf[this.haasPtr] = s;
                        const haasDelay = Math.floor(wide * 900) + 120;
                        const haasRead = (this.haasPtr - haasDelay + this.haasSize) % this.haasSize;
                        const delayedS = this.haasBuf[haasRead];
                        
                        leftSample = s + delayedS * (wide * 0.5);
                        rightSample = s - delayedS * (wide * 0.5);

                        this.haasPtr = (this.haasPtr + 1) % this.haasSize;
                    }

                    if (rev > 0.001) {
                        leftSample += revWetL * revWetGain;
                        rightSample += revWetR * revWetGain;
                    }

                    leftSample = softLimit(leftSample, 0.85, outputCeiling);
                    rightSample = softLimit(rightSample, 0.85, outputCeiling);
                    if (!Number.isFinite(leftSample)) leftSample = 0;
                    if (!Number.isFinite(rightSample)) rightSample = 0;

                    outL[i] = leftSample;
                    if (outR !== outL) outR[i] = rightSample;

                    const absPeak = Math.max(Math.abs(leftSample), Math.abs(rightSample));
                    if (absPeak > this.peakVal) this.peakVal = absPeak;
                }

                this.meterCounter += numSamples;
                if (this.meterCounter >= 2048) {
                    this.port.postMessage({ type: 'meter', peak: this.peakVal });
                    this.peakVal = 0;
                    this.meterCounter = 0;
                }

                return true;
            }
        }
        registerProcessor('godx-engine', GodXProcessor);
    `;

    let workletBlobUrl = null;
    function getWorkletBlobUrl() {
        if (!workletBlobUrl) {
            workletBlobUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));
        }
        return workletBlobUrl;
    }

    const UI = {
        init() {
            this.injectStyle();
            this.mount();

            // Watchdog: If Discord SPA navigation wipes DOM, resurrect immediately
            setInterval(() => {
                if (!document.getElementById('godx-root') && (document.body || document.documentElement)) {
                    this.mount();
                }
            }, 800);
        },
        injectStyle() {
            if (document.getElementById('godx-style')) return;
            const s = document.createElement('style');
            s.id = 'godx-style';
            s.textContent = `
                @keyframes godxGlow {
                    0% { box-shadow: 0 0 25px rgba(255, 0, 85, 0.4), 0 0 50px rgba(140, 0, 255, 0.2); }
                    50% { box-shadow: 0 0 40px rgba(255, 0, 85, 0.7), 0 0 70px rgba(140, 0, 255, 0.45); }
                    100% { box-shadow: 0 0 25px rgba(255, 0, 85, 0.4), 0 0 50px rgba(140, 0, 255, 0.2); }
                }
                @keyframes pulseDot {
                    0%, 100% { opacity: 1; transform: scale(1); }
                    50% { opacity: 0.4; transform: scale(0.85); }
                }
                #godx-root { 
                    position: fixed !important; 
                    top: 25px !important; 
                    right: 25px !important; 
                    width: 325px !important; 
                    background: linear-gradient(170deg, rgba(16, 4, 18, 0.97) 0%, rgba(6, 1, 8, 0.99) 100%) !important; 
                    border: 1px solid rgba(255, 0, 85, 0.65) !important; 
                    color: #fff !important; 
                    z-index: 2147483647 !important; 
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important; 
                    border-radius: 14px !important; 
                    animation: godxGlow 4s infinite ease-in-out !important;
                    backdrop-filter: blur(25px) !important; 
                    transition: width 0.25s, opacity 0.25s, transform 0.2s !important; 
                    display: block !important;
                    visibility: visible !important;
                    opacity: 1 !important;
                    box-sizing: border-box !important;
                    pointer-events: auto !important;
                    user-select: none !important;
                }
                #godx-drag { 
                    background: linear-gradient(90deg, #ff0055 0%, #a600ff 100%) !important; 
                    padding: 10px 14px !important; 
                    color: #fff !important; 
                    display: flex !important; 
                    justify-content: space-between !important; 
                    align-items: center !important; 
                    font-size: 11px !important; 
                    cursor: move !important; 
                    border-radius: 13px 13px 0 0 !important; 
                    font-weight: 900 !important;
                    letter-spacing: 0.5px !important;
                    text-shadow: 0 0 10px rgba(0,0,0,0.8) !important;
                }
                .godx-brand { display: flex; align-items: center; gap: 6px; }
                .godx-logo-icon { font-size: 14px; filter: drop-shadow(0 0 5px #fff); }
                .godx-tag { background: rgba(0,0,0,0.4); padding: 1px 6px; border-radius: 4px; font-size: 9px; border: 1px solid rgba(255,255,255,0.25); color: #00ffea; }
                .godx-btns { display: flex !important; align-items: center !important; gap: 6px !important; }
                #godx-min, #godx-close { 
                    background: rgba(0,0,0,0.6) !important; 
                    color: #ff0055 !important; 
                    border: 1px solid #ff0055 !important; 
                    border-radius: 5px !important; 
                    padding: 2px 8px !important; 
                    cursor: pointer !important; 
                    font-weight: bold !important; 
                    font-size: 11px !important; 
                    transition: 0.2s !important;
                }
                #godx-min:hover, #godx-close:hover { background: #ff0055 !important; color: #fff !important; box-shadow: 0 0 10px #ff0055 !important; }
                
                .godx-wrap { padding: 14px 16px !important; transition: 0.25s !important; overflow: hidden !important; max-height: 950px !important; }
                .godx-minimized .godx-wrap { max-height: 0 !important; padding: 0 !important; opacity: 0 !important; pointer-events: none !important; }
                .godx-minimized { width: 180px !important; }

                /* TOP HUD STATUS BAR */
                .godx-hud { display: flex; justify-content: space-between; background: rgba(0,0,0,0.5); padding: 6px 10px; border-radius: 6px; border: 1px solid rgba(255,0,85,0.2); margin-bottom: 12px; font-size: 9px; font-weight: 800; letter-spacing: 0.5px; }
                .godx-status-item { display: flex; align-items: center; gap: 5px; color: #aaa; }
                .godx-dot { width: 6px; height: 6px; border-radius: 50%; background: #666; }
                .godx-dot.active { background: #00ff66; box-shadow: 0 0 8px #00ff66; animation: pulseDot 1.5s infinite; }
                .godx-val { color: #00ffea; }

                /* PEAK METER DISPLAY */
                .godx-meter-card { background: rgba(0,0,0,0.6); border: 1px solid rgba(255,0,85,0.3); border-radius: 8px; padding: 8px 10px; margin-bottom: 12px; }
                .godx-meter-header { display: flex; justify-content: space-between; font-size: 9px; font-weight: 900; color: #ff0055; margin-bottom: 5px; letter-spacing: 0.5px; }
                .godx-led-bar { display: flex; gap: 2px; height: 12px; width: 100%; background: #0a0105; padding: 2px; border-radius: 4px; box-sizing: border-box; }
                .godx-led-seg { flex: 1; background: #1f0510; border-radius: 1px; transition: background 0.05s ease; }
                .godx-led-seg.on-green { background: #00ff66; box-shadow: 0 0 6px #00ff66; }
                .godx-led-seg.on-yellow { background: #ffcc00; box-shadow: 0 0 6px #ffcc00; }
                .godx-led-seg.on-orange { background: #ff6600; box-shadow: 0 0 6px #ff6600; }
                .godx-led-seg.on-red { background: #ff0055; box-shadow: 0 0 8px #ff0055; }

                /* CENTRAL CORE DISPLAY CARD */
                .godx-core-card { 
                    background: radial-gradient(circle at center, rgba(35, 5, 45, 0.7) 0%, rgba(10, 0, 15, 0.9) 100%); 
                    border: 1px solid rgba(166, 0, 255, 0.4); 
                    border-radius: 8px; 
                    padding: 10px; 
                    text-align: center; 
                    margin-bottom: 10px; 
                    box-shadow: inset 0 0 20px rgba(166,0,255,0.15);
                }
                #godx-icon { font-size: 26px; margin-bottom: 2px; filter: drop-shadow(0 0 8px rgba(255,0,85,0.8)); }
                #godx-mode { font-size: 9px; color: #00ffea; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; }
                .godx-big-val { font-size: 22px; font-weight: 900; color: #ff0055; text-shadow: 0 0 12px rgba(255,0,85,0.8); }

                /* SLIDERS & CONTROLS */
                .godx-row { display: flex !important; justify-content: space-between !important; font-size: 9.5px !important; font-weight: 800 !important; margin-bottom: 2px !important; text-transform: uppercase !important; letter-spacing: 0.5px !important; color: #ddd !important; }
                .godx-row b { color: #ff0055 !important; }
                .godx-grid { display: grid !important; grid-template-columns: 1fr 1fr !important; gap: 10px !important; }
                .godx-bar { width: 100% !important; height: 3px !important; background: #20000a !important; border-radius: 2px !important; margin-bottom: 8px !important; overflow: hidden !important; border: 1px solid #350012 !important; }
                .godx-prog { height: 100% !important; background: linear-gradient(90deg, #ff0055, #a600ff) !important; width: 0% !important; box-shadow: 0 0 8px #ff0055 !important; }
                #godx-root input[type=range] { width: 100% !important; accent-color: #ff0055 !important; cursor: pointer !important; background: transparent !important; height: 14px !important; margin-bottom: 4px !important; }

                /* PRESET FAST-PICK BUTTONS */
                .godx-presets { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-top: 10px; }
                .godx-btn { 
                    background: linear-gradient(135deg, rgba(25, 3, 30, 0.9), rgba(12, 1, 15, 0.9)) !important; 
                    border: 1px solid rgba(255, 0, 85, 0.4) !important; 
                    color: #fff !important; 
                    padding: 8px 6px !important; 
                    border-radius: 6px !important; 
                    font-size: 9.5px !important; 
                    font-weight: 900 !important; 
                    cursor: pointer !important; 
                    transition: 0.2s !important; 
                    display: flex !important; 
                    align-items: center !important; 
                    justify-content: center !important; 
                    gap: 4px !important; 
                    letter-spacing: 0.5px !important;
                }
                .godx-btn:hover { 
                    border-color: #ff0055 !important; 
                    background: linear-gradient(135deg, #ff0055, #a600ff) !important; 
                    box-shadow: 0 0 15px rgba(255,0,85,0.6) !important; 
                    transform: translateY(-1px) !important;
                }
                .godx-btn.nuke { 
                    border-color: #ff0055 !important; 
                    color: #ffcc00 !important; 
                    background: linear-gradient(135deg, rgba(50, 0, 20, 0.9), rgba(20, 0, 30, 0.9)) !important; 
                    box-shadow: 0 0 10px rgba(255,0,85,0.3) !important;
                }
                .godx-btn.nuke:hover { 
                    background: linear-gradient(90deg, #ff0055, #ff6600) !important; 
                    color: #fff !important;
                }

                .godx-footer { text-align: center !important; font-size: 8px !important; margin-top: 10px !important; color: #666 !important; letter-spacing: 1.5px !important; }
                
                /* FLOATING REOPEN BADGE */
                #godx-pill { 
                    position: fixed !important; 
                    top: 15px !important; 
                    right: 15px !important; 
                    background: linear-gradient(135deg, rgba(20, 2, 25, 0.95), rgba(8, 0, 10, 0.98)) !important; 
                    border: 1.5px solid #ff0055 !important; 
                    color: #fff !important; 
                    padding: 7px 14px !important; 
                    font-size: 11px !important; 
                    font-weight: 900 !important; 
                    border-radius: 20px !important; 
                    cursor: pointer !important; 
                    z-index: 2147483647 !important; 
                    box-shadow: 0 0 20px rgba(255, 0, 85, 0.6) !important; 
                    display: none; 
                    user-select: none !important; 
                    transition: 0.2s !important;
                }
                #godx-pill:hover { background: #ff0055 !important; transform: scale(1.05) !important; }
            `;
            (document.head || document.documentElement).appendChild(s);
        },
        mount() {
            const parent = document.body || document.documentElement;
            if (!parent) return;
            if (document.getElementById('godx-root')) return;

            // Generate 20 LED segment blocks for the meter
            let ledHtml = '';
            for (let i = 0; i < 20; i++) {
                ledHtml += `<div class="godx-led-seg" id="godx-seg-${i}"></div>`;
            }

            const div = document.createElement('div');
            div.id = 'godx-root';
            div.innerHTML = `
                <div id="godx-drag">
                    <div class="godx-brand">
                        <span class="godx-logo-icon">⚡</span>
                        <span>GOD-X TOOLS</span>
                        <span class="godx-tag">V10 APEX</span>
                    </div>
                    <div class="godx-btns">
                        <button id="godx-min" title="Minimize">_</button>
                        <button id="godx-close" title="Hide (or press F8)">✕</button>
                    </div>
                </div>
                <div id="godx-content" class="godx-wrap">
                    <!-- HUD STATS -->
                    <div class="godx-hud">
                        <div class="godx-status-item">
                            <div id="godx-live-dot" class="godx-dot"></div>
                            <span id="godx-live-txt">OFFLINE</span>
                        </div>
                        <div class="godx-status-item">PEAK: <span class="godx-val" id="godx-hud-peak">-∞ dB</span></div>
                        <div class="godx-status-item">RATE: <span class="godx-val">48 kHz</span></div>
                    </div>

                    <!-- LED PEAK METER -->
                    <div class="godx-meter-card">
                        <div class="godx-meter-header">
                            <span>DIGITAL POWER SPECTRUM</span>
                            <span id="godx-peak-db">0.0 dBFS MAX</span>
                        </div>
                        <div class="godx-led-bar">
                            ${ledHtml}
                        </div>
                    </div>

                    <!-- MAIN GAIN -->
                    <div class="godx-row">VOCAL GAIN <b id="v-gx-g">${PARAMS.gain}x</b></div>
                    <div class="godx-bar"><div id="bar-gx-g" class="godx-prog" style="width:${(PARAMS.gain/MAX_GAIN)*100}%"></div></div>
                    <input type="range" id="gx-g" min="1" max="${MAX_GAIN}" value="${PARAMS.gain}">

                    <!-- CENTRAL CORE SATURATION CARD -->
                    <div class="godx-core-card">
                        <div id="godx-icon">⚡</div>
                        <div id="godx-mode">CLEAN DRIVE</div>
                        <div id="v-gx-t" class="godx-big-val">${Math.round(PARAMS.talkset*100)}%</div>
                    </div>
                    <div class="godx-bar"><div id="bar-gx-t" class="godx-prog" style="width:${PARAMS.talkset*100}%"></div></div>
                    <input type="range" id="gx-t" min="0" max="100" value="${Math.round(PARAMS.talkset*100)}">

                    <!-- FREQUENCY POWER GRID -->
                    <div class="godx-grid">
                        <div>
                            <div class="godx-row">PRESENCE CUT <b id="v-gx-dom">${Math.round(PARAMS.dominance*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-dom" class="godx-prog" style="width:${PARAMS.dominance*100}%"></div></div>
                            <input type="range" id="gx-dom" min="0" max="100" value="${Math.round(PARAMS.dominance*100)}">
                        </div>
                        <div>
                            <div class="godx-row">CHEST PUNCH <b id="v-gx-punch">${Math.round(PARAMS.punch*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-punch" class="godx-prog" style="width:${PARAMS.punch*100}%"></div></div>
                            <input type="range" id="gx-punch" min="0" max="100" value="${Math.round(PARAMS.punch*100)}">
                        </div>
                    </div>

                    <!-- SPATIAL & REVERB GRID -->
                    <div class="godx-grid">
                        <div>
                            <div class="godx-row">REVERB <b id="v-gx-rev">${Math.round(PARAMS.reverb*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-rev" class="godx-prog" style="width:${PARAMS.reverb*100}%"></div></div>
                            <input type="range" id="gx-rev" min="0" max="100" value="${Math.round(PARAMS.reverb*100)}">
                        </div>
                        <div>
                            <div class="godx-row">LIGHT ECHO <b id="v-gx-e">${Math.round(PARAMS.echo*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-e" class="godx-prog" style="width:${PARAMS.echo*100}%"></div></div>
                            <input type="range" id="gx-e" min="0" max="100" value="${Math.round(PARAMS.echo*100)}">
                        </div>
                    </div>

                    <!-- STEREO WIDTH & BATTLE BOOST -->
                    <div class="godx-grid">
                        <div>
                            <div class="godx-row">DUAL-EAR WIDE <b id="v-gx-wide">${Math.round(PARAMS.wide*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-wide" class="godx-prog" style="width:${PARAMS.wide*100}%"></div></div>
                            <input type="range" id="gx-wide" min="0" max="100" value="${Math.round(PARAMS.wide*100)}">
                        </div>
                        <div>
                            <div class="godx-row">BATTLE BOOST <b id="v-gx-b">${Math.round(PARAMS.boost*100)}%</b></div>
                            <div class="godx-bar"><div id="bar-gx-b" class="godx-prog" style="width:${PARAMS.boost*100}%"></div></div>
                            <input type="range" id="gx-b" min="0" max="100" value="${Math.round(PARAMS.boost*100)}">
                        </div>
                    </div>

                    <!-- NOISE GATE -->
                    <div class="godx-row">NOISE GATE (ANTI-HISS) <b id="v-gx-gate">${PARAMS.gate === 0 ? 'OFF' : Math.round(PARAMS.gate*100) + '%'}</b></div>
                    <div class="godx-bar"><div id="bar-gx-gate" class="godx-prog" style="width:${PARAMS.gate*100}%"></div></div>
                    <input type="range" id="gx-gate" min="0" max="100" value="${Math.round(PARAMS.gate*100)}">

                    <!-- 1-CLICK GOD PRESET MATRIX -->
                    <div class="godx-presets">
                        <button id="godx-nuke" class="godx-btn nuke">⚡ GOD-X NUKE</button>
                        <button id="godx-demon" class="godx-btn">👺 DEMON VOID</button>
                        <button id="godx-scream" class="godx-btn">💀 SCREAM-WAR</button>
                        <button id="godx-reset" class="godx-btn">🛡️ CLEAN RESET</button>
                    </div>

                    <div class="godx-footer">GOD-X TOOLS // PRESS [F8] TO TOGGLE</div>
                </div>
            `;
            parent.appendChild(div);

            if (!document.getElementById('godx-pill')) {
                const pill = document.createElement('div');
                pill.id = 'godx-pill';
                pill.innerHTML = '⚡ GOD-X TOOLS [F8]';
                parent.appendChild(pill);
            }

            this.injectStyle();
            this.events();
            console.log('%c⚡ [GOD-X TOOLS] UI Mounted Successfully!', 'color:#00ffea;font-weight:bold;');
        },
        events() {
            const minBtn = document.getElementById('godx-min');
            const closeBtn = document.getElementById('godx-close');
            const pill = document.getElementById('godx-pill');
            const root = document.getElementById('godx-root');

            if (minBtn && root) {
                minBtn.onclick = () => {
                    root.classList.toggle('godx-minimized');
                    minBtn.innerText = root.classList.contains('godx-minimized') ? "+" : "_";
                };
            }

            const togglePanel = () => {
                if (!root) return;
                const isHidden = root.style.display === 'none';
                root.style.display = isHidden ? 'block' : 'none';
                if (pill) pill.style.display = isHidden ? 'none' : 'block';
            };

            if (closeBtn) closeBtn.onclick = togglePanel;
            if (pill) pill.onclick = togglePanel;

            // F8 Global Hotkey Toggle
            if (!window._godxHotkeyAttached) {
                window._godxHotkeyAttached = true;
                window.addEventListener('keydown', (e) => {
                    if (e.key === 'F8') {
                        e.preventDefault();
                        togglePanel();
                    }
                });
            }

            // Draggable Window Handler
            const dragHeader = document.getElementById('godx-drag');
            if (dragHeader && root) {
                let isDragging = false, startX, startY, origLeft, origTop;
                dragHeader.onmousedown = (e) => {
                    if (e.target.tagName === 'BUTTON') return;
                    isDragging = true;
                    startX = e.clientX;
                    startY = e.clientY;
                    const rect = root.getBoundingClientRect();
                    origLeft = rect.left;
                    origTop = rect.top;
                    root.style.right = 'auto';
                    root.style.left = origLeft + 'px';
                    root.style.top = origTop + 'px';
                    const onMouseMove = (ev) => {
                        if (!isDragging) return;
                        root.style.left = (origLeft + ev.clientX - startX) + 'px';
                        root.style.top = (origTop + ev.clientY - startY) + 'px';
                    };
                    const onMouseUp = () => {
                        isDragging = false;
                        window.removeEventListener('mousemove', onMouseMove);
                        window.removeEventListener('mouseup', onMouseUp);
                    };
                    window.addEventListener('mousemove', onMouseMove);
                    window.addEventListener('mouseup', onMouseUp);
                };
            }

            const ids = ['gx-g', 'gx-e', 'gx-rev', 'gx-t', 'gx-dom', 'gx-b', 'gx-punch', 'gx-wide', 'gx-gate'];
            ids.forEach(id => {
                const el = document.getElementById(id);
                if (!el) return;
                el.oninput = () => {
                    const v = Number(el.value);
                    const bar = document.getElementById('bar-' + id);
                    if (bar) bar.style.width = ((v / el.max) * 100) + '%';
                    
                    const label = document.getElementById('v-' + id);
                    if (id === 'gx-g') {
                        PARAMS.gain = v;
                        if (label) label.innerText = v + 'x';
                    } else if (id === 'gx-e') {
                        PARAMS.echo = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-rev') {
                        PARAMS.reverb = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-dom') {
                        PARAMS.dominance = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-b') {
                        PARAMS.boost = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-punch') {
                        PARAMS.punch = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-wide') {
                        PARAMS.wide = v / 100;
                        if (label) label.innerText = v + '%';
                    } else if (id === 'gx-gate') {
                        PARAMS.gate = v / 100;
                        if (label) label.innerText = v === 0 ? 'OFF' : v + '%';
                    } else if (id === 'gx-t') {
                        PARAMS.talkset = v / 100;
                        let icon = "⚡", mode = "CLEAN DRIVE";
                        if (v > 20) { icon = "🌑"; mode = "TUBE OVERDRIVE"; }
                        if (v > 45) { icon = "👺"; mode = "DEMON WAVE"; }
                        if (v > 70) { icon = "💀"; mode = "SCREAM SQUARER"; }
                        if (v >= 90) { icon = "☣️"; mode = "GOD-MODE MAX"; }
                        const iconEl = document.getElementById('godx-icon');
                        const modeEl = document.getElementById('godx-mode');
                        const bigValEl = document.getElementById('v-gx-t');
                        if (iconEl) iconEl.innerText = icon;
                        if (modeEl) modeEl.innerText = mode;
                        if (bigValEl) bigValEl.innerText = v + '%';
                        if (label) label.innerText = v + '%';
                    }
                    Core.update();
                };
            });

            const applyPreset = (cfg) => {
                for (const key in cfg) {
                    const el = document.getElementById(key);
                    if (el) {
                        el.value = cfg[key];
                        el.dispatchEvent(new Event('input'));
                    }
                }
            };

            // Preset: GOD-X NUKE (Absolute Peak Loudness)
            const nukeBtn = document.getElementById('godx-nuke');
            if (nukeBtn) {
                nukeBtn.onclick = () => applyPreset({
                    'gx-g': 300, 'gx-t': 95, 'gx-dom': 95, 'gx-punch': 85,
                    'gx-wide': 70, 'gx-e': 15, 'gx-rev': 35, 'gx-b': 100, 'gx-gate': 20
                });
            }

            // Preset: DEMON VOID (Low-end Bass & Roar)
            const demonBtn = document.getElementById('godx-demon');
            if (demonBtn) {
                demonBtn.onclick = () => applyPreset({
                    'gx-g': 220, 'gx-t': 65, 'gx-dom': 50, 'gx-punch': 100,
                    'gx-wide': 60, 'gx-e': 25, 'gx-rev': 65, 'gx-b': 85, 'gx-gate': 25
                });
            }

            // Preset: SCREAM-WAR (Ear-Piercing Presence Cut)
            const screamBtn = document.getElementById('godx-scream');
            if (screamBtn) {
                screamBtn.onclick = () => applyPreset({
                    'gx-g': 260, 'gx-t': 80, 'gx-dom': 100, 'gx-punch': 55,
                    'gx-wide': 75, 'gx-e': 10, 'gx-rev': 30, 'gx-b': 95, 'gx-gate': 20
                });
            }

            // Preset: CLEAN RESET
            const resetBtn = document.getElementById('godx-reset');
            if (resetBtn) {
                resetBtn.onclick = () => applyPreset({
                    'gx-g': 1, 'gx-t': 0, 'gx-dom': 0, 'gx-punch': 0,
                    'gx-wide': 0, 'gx-e': 0, 'gx-rev': 0, 'gx-b': 0, 'gx-gate': 0
                });
            }

            // Status checker
            setInterval(() => {
                const dot = document.getElementById('godx-live-dot');
                const txt = document.getElementById('godx-live-txt');
                if (!dot || !txt) return;
                if (window.DiscordCtx && window.DiscordCtx.state === 'running') {
                    dot.className = "godx-dot active";
                    txt.innerText = "ONLINE";
                    txt.style.color = "#00ff66";
                } else {
                    dot.className = "godx-dot";
                    txt.innerText = "STANDBY";
                    txt.style.color = "#888";
                }
            }, 1000);
        },
        updatePeak(peak) {
            const numSegs = 20;
            const activeCount = Math.round(Math.min(1, peak) * numSegs);
            
            for (let i = 0; i < numSegs; i++) {
                const seg = document.getElementById('godx-seg-' + i);
                if (!seg) continue;
                if (i < activeCount) {
                    if (i < 10) seg.className = 'godx-led-seg on-green';
                    else if (i < 14) seg.className = 'godx-led-seg on-yellow';
                    else if (i < 17) seg.className = 'godx-led-seg on-orange';
                    else seg.className = 'godx-led-seg on-red';
                } else {
                    seg.className = 'godx-led-seg';
                }
            }

            const dbHeader = document.getElementById('godx-peak-db');
            const hudPeak = document.getElementById('godx-hud-peak');
            if (peak <= 0.0001) {
                if (dbHeader) dbHeader.innerText = "-∞ dBFS";
                if (hudPeak) hudPeak.innerText = "-∞ dB";
            } else {
                const db = (20 * Math.log10(peak)).toFixed(1);
                const str = db >= -0.1 ? "0.0 dB (MAX)" : db + " dB";
                if (dbHeader) dbHeader.innerText = str;
                if (hudPeak) hudPeak.innerText = str;
            }
        }
    };

    const Core = {
        node: null,
        async init(stream) {
            try {
                const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
                window.DiscordCtx = ctx;
                await ctx.audioWorklet.addModule(getWorkletBlobUrl());
                const source = ctx.createMediaStreamSource(stream);
                const dest = ctx.createMediaStreamDestination();
                
                this.node = new AudioWorkletNode(ctx, 'godx-engine', {
                    numberOfInputs: 1,
                    numberOfOutputs: 1,
                    outputChannelCount: [2]
                });

                this.node.port.onmessage = (e) => {
                    if (e.data && e.data.type === 'meter') {
                        UI.updatePeak(e.data.peak);
                    }
                };

                source.connect(this.node).connect(dest);
                this.update();
                console.log('%c⚡ [GOD-X TOOLS] Audio Core Online & Hijacking Stream!', 'color:#00ffea;font-weight:bold;');
                return dest.stream;
            } catch (err) {
                console.error('[GOD-X TOOLS] Audio init error:', err);
                return stream;
            }
        },
        update() {
            if (!this.node || !window.DiscordCtx) return;
            const now = window.DiscordCtx.currentTime;
            for (let p in PARAMS) {
                const param = this.node.parameters.get(p);
                if (param) {
                    param.setTargetAtTime(PARAMS[p], now, 0.005);
                }
            }
        }
    };

    // Keep browser echo cancellation for speaker bleed.
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (c) => {
            if (c && c.audio) {
                c.audio = { 
                    echoCancellation: true, 
                    noiseSuppression: false, 
                    autoGainControl: false,
                    googEchoCancellation: true,
                    googNoiseSuppression: false,
                    googAutoGainControl: false,
                    googHighpassFilter: false,
                    googTypingNoiseDetection: false,
                    channelCount: 2
                };
            }
            const s = await origGetUserMedia(c);
            if (c && c.audio) return await Core.init(s);
            return s;
        };
    }

    // Start UI
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => UI.init());
    } else {
        UI.init();
    }
})();
