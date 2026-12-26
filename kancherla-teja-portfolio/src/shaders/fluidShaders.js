export const fullscreenVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const fluidFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uScroll;
  uniform float uThemeMix;        // 0.0 = Hero purple/pink silk -> 0.5 = dark swirling purple -> 1.0 = Section 2 black/red
  uniform float uDiveSwirl;       // Bell curve peaking mid-scroll as camera dives into water
  uniform vec2 uResolution;
  uniform vec2 uPointer;

  // Theme A: Hero Silk Palette
  uniform vec3 uColorBlack;       // #08060D
  uniform vec3 uColorMidnight;    // #18002F
  uniform vec3 uColorViolet;      // #6500FF
  uniform vec3 uColorNeonPurple;  // #9500FF
  uniform vec3 uColorMagenta;     // #FF00B8
  uniform vec3 uColorPink;        // #FF267D
  uniform vec3 uColorCoral;       // #FF654D
  uniform vec3 uColorOrange;      // #FF9B62

  // Theme B: First-Scroll Black & Crimson Red Palette
  uniform vec3 uRedBlack;         // #050203
  uniform vec3 uRedMidnight;      // #1E0207
  uniform vec3 uRedDeep;          // #5C0311
  uniform vec3 uRedVelvet;        // #9E001A
  uniform vec3 uRedCrimson;       // #D90429
  uniform vec3 uRedScarlet;       // #FF1E42
  uniform vec3 uRedRose;          // #FF4D5A
  uniform vec3 uRedEmber;         // #FF785A

  // -------------------------------------------------------
  // Smooth 2D Simplex Noise (Ashima Arts)
  // -------------------------------------------------------
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
     -0.577350269189626,
      0.024390243902439
    );

    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);

    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;

    i = mod289(i);
    vec3 p = permute(
      permute(i.y + vec3(0.0, i1.y, 1.0)) +
      i.x + vec3(0.0, i1.x, 1.0)
    );

    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;

    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;

    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

    vec3 g;
    g.x  = a0.x  * x0.x   + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  const mat2 OCT_ROT = mat2(0.80, -0.60, 0.60, 0.80);

  // Broad, flowing FBM for sleek liquid-silk contours
  float fbm3(vec2 p) {
    float value = 0.0;
    float amp = 0.58;
    for (int i = 0; i < 3; i++) {
      value += amp * snoise(p);
      p = OCT_ROT * p * 1.82 + vec2(11.3, 27.9);
      amp *= 0.44;
    }
    return value;
  }

  float fbm4(vec2 p) {
    float value = 0.0;
    float amp = 0.54;
    for (int i = 0; i < 4; i++) {
      value += amp * snoise(p);
      p = OCT_ROT * p * 1.76 + vec2(17.1, 31.7);
      amp *= 0.42;
    }
    return value;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);

    vec2 frame = (uv - 0.5) * 2.0;
    vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);

    // Cinematic dive vortex swirl + zoom-in as user scrolls from Hero -> About
    float diveR = length(centered);
    float swirlAngle = uDiveSwirl * 1.48 * exp(-diveR * 1.05);
    float sc = cos(swirlAngle);
    float ss = sin(swirlAngle);
    vec2 swirled = mat2(sc, -ss, ss, sc) * centered;
    float diveZoom = 1.0 - uDiveSwirl * 0.24 - uThemeMix * 0.08;
    vec2 p = swirled * 0.78 * diveZoom + uPointer * 0.06;

    // Slow, continuous non-periodic cinematic motion (accelerates gently inside swirl dive)
    float t = uTime * 0.13 + uDiveSwirl * 0.26;
    vec2 driftA = vec2(t * 0.31 + sin(t * 0.19) * 0.55,  t * 0.23 + cos(t * 0.13) * 0.42 - uScroll * 0.22);
    vec2 driftB = vec2(-t * 0.27 + cos(t * 0.17) * 0.48, t * 0.19 + sin(t * 0.23) * 0.38);
    vec2 driftC = vec2(t * 0.17 + sin(t * 0.11) * 0.62, -t * 0.21 + cos(t * 0.15) * 0.45);

    // -------------------------------------------------------
    // Liquid-silk domain warping (flowing satin ribbon folds)
    // -------------------------------------------------------
    vec2 q = vec2(
      fbm3(p * 0.88 + driftA),
      fbm3(p * 0.84 + vec2(3.8, 1.9) + driftB)
    );

    vec2 r = vec2(
      fbm4(p * 0.76 + 1.05 * q + vec2(1.6, 5.4) + driftC),
      fbm4(p * 0.78 + 0.98 * q + vec2(6.2, 2.7) - driftA * 0.65)
    );

    vec2 flowP = p + 0.78 * r + 0.30 * q;

    float fieldViolet = fbm3(flowP * 0.82 + vec2(-1.4, 2.2) + driftA * 0.5);
    float fieldWarm   = fbm3(flowP * 0.76 + vec2(4.2, -3.1) + driftB * 0.55);
    float fieldSilkA  = fbm4(flowP * vec2(0.58, 1.04) + vec2(2.1, -1.7) + driftC * 0.6);
    float fieldSilkB  = fbm3(flowP * vec2(0.95, 0.56) + vec2(-3.2, 1.8) - driftB * 0.45);

    float wViolet = smoothstep(-0.72, 0.78, fieldViolet);
    float wWarm   = smoothstep(-0.66, 0.80, fieldWarm);

    // Sleek satin silk folds & luminous ribbons
    float silkFoldA = 1.0 - smoothstep(0.0, 0.76, abs(fieldSilkA + 0.22 * q.x));
    float silkFoldB = 1.0 - smoothstep(0.0, 0.72, abs(fieldSilkB - 0.18 * r.y));
    float ribbonSweep = clamp(silkFoldA * 0.75 + silkFoldB * 0.55, 0.0, 1.0);
    ribbonSweep = smoothstep(0.08, 0.96, ribbonSweep);

    // Subtle specular silk sheen crest along flowing folds
    float sheenA = pow(max(0.0, 1.0 - abs(fieldSilkA + 0.22 * q.x) * 1.45), 3.0);
    float sheenB = pow(max(0.0, 1.0 - abs(fieldSilkB - 0.18 * r.y) * 1.55), 3.2);
    float silkSheen = clamp(sheenA * 0.75 + sheenB * 0.65, 0.0, 1.0);

    // -------------------------------------------------------
    // Rich dark velvet center framed by bright silky glowing edges
    // -------------------------------------------------------
    float radial = length(frame * vec2(0.94, 1.06));
    float voidWarp = fbm3(p * 0.58 + driftC * 0.45) * 0.26;
    float edgeEnergy = smoothstep(0.26, 1.24, radial + voidWarp);

    // Soft sweeping current occasionally gliding smoothly near center
    float crossCurrent = sin(t * 0.36 + dot(centered, vec2(0.75, -0.6)) * 1.2 + r.x * 1.05);
    float gentleSweep = smoothstep(0.38, 1.0, crossCurrent) * ribbonSweep * 0.28;

    float energy = clamp(edgeEnergy * 0.96 + gentleSweep, 0.0, 1.0);

    // -------------------------------------------------------
    // Luminous 8-color silk palette flowing & merging
    // -------------------------------------------------------
    float ang = atan(frame.y, frame.x) + r.x * 0.95 + q.y * 0.45 + t * 0.14;

    float zoneViolet  = smoothstep(-0.32, 0.88, cos(ang + 2.35));
    float zonePurple  = smoothstep(-0.22, 0.88, cos(ang + 0.95));
    float zoneMagenta = smoothstep(-0.18, 0.88, cos(ang - 0.15));
    float zonePink    = smoothstep(-0.18, 0.88, cos(ang - 1.25));
    float zoneCoral   = smoothstep(-0.12, 0.90, cos(ang - 2.25));
    float zoneOrange  = smoothstep(0.12, 0.96, cos(ang - 2.65));

    // Two-stage cinematic color arc:
    //   0.0 -> 0.5: Hero silk deepens into swirling DARK MIDNIGHT PURPLE
    //   0.5 -> 1.0: Dark purple transitions smoothly into Section 2 OBSIDIAN BLACK & CRIMSON RED
    float m = smoothstep(0.0, 1.0, clamp(uThemeMix, 0.0, 1.0));
    float purpleStage = sin(m * 3.14159265); // Peaks right at mid-dive!
    float redStage = smoothstep(0.42, 1.0, m);

    vec3 cBlack    = mix(uColorBlack,      uRedBlack,    redStage);
    vec3 cMidnight = mix(uColorMidnight,   uRedMidnight, redStage);
    vec3 cViolet   = mix(uColorViolet,     uRedDeep,     redStage);
    vec3 cNeon     = mix(uColorNeonPurple, uRedVelvet,   redStage);
    vec3 cMagenta  = mix(uColorMagenta,    uRedCrimson,  redStage);
    vec3 cPink     = mix(uColorPink,       uRedScarlet,  redStage);
    vec3 cCoral    = mix(uColorCoral,      uRedRose,     redStage);
    vec3 cOrange   = mix(uColorOrange,     uRedEmber,    redStage);

    // Mid-dive dark swirling purple immersion
    vec3 dpDeep    = vec3(0.028, 0.008, 0.068);
    vec3 dpMid     = vec3(0.115, 0.018, 0.255);
    vec3 dpViolet  = vec3(0.275, 0.015, 0.580);
    cBlack    = mix(cBlack,    dpDeep,   purpleStage * 0.85);
    cMidnight = mix(cMidnight, dpMid,    purpleStage * 0.82);
    cViolet   = mix(cViolet,   dpViolet, purpleStage * 0.65);
    cNeon     = mix(cNeon,     dpViolet, purpleStage * 0.62);
    cMagenta  = mix(cMagenta,  dpMid,    purpleStage * 0.58);
    cPink     = mix(cPink,     dpMid,    purpleStage * 0.65);
    cCoral    = mix(cCoral,    dpDeep,   purpleStage * 0.72);
    cOrange   = mix(cOrange,   dpDeep,   purpleStage * 0.78);

    vec3 col = cBlack;

    // Deep midnight under-layer
    float midnightAmt = smoothstep(0.04, 0.90, energy * 0.94 + wViolet * 0.28);
    col = mix(col, cMidnight, midnightAmt * 0.96);

    // Electric violet -> Deep blood crimson
    float violetAmt = (0.40 + 0.60 * wViolet) * (0.42 + 0.58 * zoneViolet) * energy;
    col = mix(col, cViolet, clamp(violetAmt * 0.92, 0.0, 0.92));

    // Neon purple -> Rich velvet red
    float neonAmt = (0.35 + 0.65 * ribbonSweep) * zonePurple * energy;
    col = mix(col, cNeon, clamp(neonAmt * 0.85, 0.0, 0.88));

    // Hot magenta -> Electric crimson
    float magentaAmt = (0.32 + 0.68 * ribbonSweep) * zoneMagenta * smoothstep(0.14, 1.0, energy);
    col = mix(col, cMagenta, clamp(magentaAmt * 0.80, 0.0, 0.86));

    // Vibrant pink -> Scarlet
    float pinkAmt = (0.30 + 0.70 * wWarm) * zonePink * smoothstep(0.16, 1.0, energy);
    col = mix(col, cPink, clamp(pinkAmt * 0.84, 0.0, 0.88));

    // Warm coral -> Luminous rose-red
    float coralAmt = (0.30 + 0.70 * wWarm) * zoneCoral * smoothstep(0.22, 1.0, energy);
    col = mix(col, cCoral, clamp(coralAmt * 0.80, 0.0, 0.86));

    // Subtle orange -> Warm ember sheen
    float orangeAmt = pow(max(0.0, wWarm * ribbonSweep), 1.05) * zoneOrange * smoothstep(0.30, 1.0, energy);
    col = mix(col, cOrange, clamp(orangeAmt * 0.76, 0.0, 0.82));

    // Iridescent satin-silk specular sheen along ribbon crests (subtle pure red sheen in Section 2)
    vec3 sheenTint = mix(
      mix(cNeon, cMagenta, 0.45),
      mix(cPink, cOrange, 0.55),
      clamp(zoneCoral + zoneOrange * 0.5, 0.0, 1.0)
    );
    sheenTint = mix(sheenTint, mix(vec3(1.0, 0.90, 0.96), vec3(0.95, 0.14, 0.18), m), 0.28);
    col += sheenTint * silkSheen * energy * mix(0.34, 0.20, m);

    // Shift dark velvet anchor slightly leftward in Section 2 so left text pops cleanly over deep black
    float darkAnchor = length((frame - vec2(-0.34 * m, 0.0)) * vec2(0.92, 1.04));
    float darkCore = 1.0 - smoothstep(0.02, mix(0.72, 0.98, m), darkAnchor + voidWarp * 0.42);
    col = mix(col, mix(cBlack, cMidnight, 0.22 * wViolet), clamp(darkCore * mix(0.82, 0.94, m) - gentleSweep * 0.28, 0.0, 0.95));

    // Reinforce rich obsidian black & deep crimson tone in Section 2 (zero pastel/peach bleed)
    if (redStage > 0.001) {
      vec3 redGraded = col * vec3(1.06, 0.62, 0.64);
      col = mix(col, redGraded, redStage * 0.72);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const gaussianBlurFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexture;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  uniform float uRadius;

  void main() {
    vec2 stepVec = uDirection * uTexelSize * uRadius;

    // 13-tap silky Gaussian blur kernel
    vec3 sum = texture2D(uTexture, vUv).rgb * 0.13298;

    sum += (
      texture2D(uTexture, vUv + stepVec * 1.0).rgb +
      texture2D(uTexture, vUv - stepVec * 1.0).rgb
    ) * 0.12585;

    sum += (
      texture2D(uTexture, vUv + stepVec * 2.0).rgb +
      texture2D(uTexture, vUv - stepVec * 2.0).rgb
    ) * 0.10668;

    sum += (
      texture2D(uTexture, vUv + stepVec * 3.0).rgb +
      texture2D(uTexture, vUv - stepVec * 3.0).rgb
    ) * 0.08099;

    sum += (
      texture2D(uTexture, vUv + stepVec * 4.0).rgb +
      texture2D(uTexture, vUv - stepVec * 4.0).rgb
    ) * 0.05509;

    sum += (
      texture2D(uTexture, vUv + stepVec * 5.0).rgb +
      texture2D(uTexture, vUv - stepVec * 5.0).rgb
    ) * 0.03356;

    sum += (
      texture2D(uTexture, vUv + stepVec * 6.0).rgb +
      texture2D(uTexture, vUv - stepVec * 6.0).rgb
    ) * 0.01831;

    gl_FragColor = vec4(sum * 1.01, 1.0);
  }
`;

export const waterClearFragmentShader = /* glsl */ `
  precision highp float;
  void main() {
    gl_FragColor = vec4(0.5, 0.5, 0.0, 1.0);
  }
`;

export const waterSimFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uWaterPrev;
  uniform vec2 uTexelSize;
  uniform float uAspect;
  uniform vec2 uPointerUv;
  uniform vec2 uPrevPointerUv;
  uniform float uPointerSpeed;
  uniform float uClickSplash;
  uniform float uDamping;
  uniform vec2 uAutoDropUv;
  uniform float uAutoDropAmp;

  float decodeH(float v) {
    return (v - 0.5) * 2.0;
  }

  // Distance from point p to line segment a-b in aspect-corrected space
  float segDist(vec2 p, vec2 a, vec2 b, float aspect) {
    vec2 pa = (p - a) * vec2(aspect, 1.0);
    vec2 ba = (b - a) * vec2(aspect, 1.0);
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    vec4 state = texture2D(uWaterPrev, vUv);
    float currH = decodeH(state.r);
    float prevH = decodeH(state.g);

    // 9-tap isotropic wave stencil eliminates diagonal grid ringing & stipple!
    float hL  = decodeH(texture2D(uWaterPrev, vUv + vec2(-uTexelSize.x,  0.0)).r);
    float hR  = decodeH(texture2D(uWaterPrev, vUv + vec2( uTexelSize.x,  0.0)).r);
    float hD  = decodeH(texture2D(uWaterPrev, vUv + vec2( 0.0, -uTexelSize.y)).r);
    float hU  = decodeH(texture2D(uWaterPrev, vUv + vec2( 0.0,  uTexelSize.y)).r);
    float hLD = decodeH(texture2D(uWaterPrev, vUv + vec2(-uTexelSize.x, -uTexelSize.y)).r);
    float hRD = decodeH(texture2D(uWaterPrev, vUv + vec2( uTexelSize.x, -uTexelSize.y)).r);
    float hLU = decodeH(texture2D(uWaterPrev, vUv + vec2(-uTexelSize.x,  uTexelSize.y)).r);
    float hRU = decodeH(texture2D(uWaterPrev, vUv + vec2( uTexelSize.x,  uTexelSize.y)).r);

    // Weighted isotropic average (20% corners, 80% cardinals -> buttery circular ripples!)
    float avg = ((hL + hR + hU + hD) * 0.20 + (hLD + hRD + hLU + hRU) * 0.05) * 2.0;
    float nextH = avg - prevH;
    nextH *= uDamping;

    // Gentle screen-edge reflection softness (absorbs runaway standing waves)
    float edgeFade =
      smoothstep(0.0, 0.035, vUv.x) * smoothstep(1.0, 0.965, vUv.x) *
      smoothstep(0.0, 0.035, vUv.y) * smoothstep(1.0, 0.965, vUv.y);
    nextH *= mix(0.88, 1.0, edgeFade);

    // Continuous pointer splash wake along segment from previous -> current cursor
    if (uPointerSpeed > 0.0004) {
      float d = segDist(vUv, uPrevPointerUv, uPointerUv, uAspect);
      float radius = 0.030 + min(uPointerSpeed * 0.28, 0.022);
      float drop = exp(-(d * d) / (radius * radius));
      float rim = exp(-pow((d - radius * 1.48) / (radius * 0.78), 2.0));
      float strength = clamp(uPointerSpeed * 12.0, 0.06, 0.34);
      nextH += (-drop * 0.65 + rim * 0.36) * strength;
    }

    // Soft circular plunge splash ring on click/tap
    if (uClickSplash > 0.001) {
      float cd = length((vUv - uPointerUv) * vec2(uAspect, 1.0));
      float cDrop = exp(-(cd * cd) / (0.048 * 0.048));
      float cRing = exp(-pow((cd - 0.078) / 0.026, 2.0));
      nextH += (-cDrop * 0.62 + cRing * 0.38) * uClickSplash;
    }

    // Subtle ambient raindrop so the water feels quietly alive even idle
    if (uAutoDropAmp > 0.001) {
      float ad = length((vUv - uAutoDropUv) * vec2(uAspect, 1.0));
      float aDrop = exp(-(ad * ad) / (0.028 * 0.028));
      nextH -= aDrop * uAutoDropAmp;
    }

    nextH = clamp(nextH, -1.0, 1.0);
    gl_FragColor = vec4(0.5 + 0.5 * nextH, 0.5 + 0.5 * currH, 0.0, 1.0);
  }
`;

export const compositeFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexBase;
  uniform sampler2D uTexBlurMid;
  uniform sampler2D uTexBlurWide;
  uniform sampler2D uTexWater;
  uniform vec2 uWaterTexel;
  uniform vec3 uColorBlack;
  uniform vec3 uColorMidnight;
  uniform float uThemeMix;
  uniform float uDiveSwirl;
  uniform float uTime;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float readWater(vec2 uv) {
    return (texture2D(uTexWater, clamp(uv, 0.0, 1.0)).r - 0.5) * 2.0;
  }

  vec3 sampleSilk(vec2 uv, float m) {
    vec3 baseCol  = texture2D(uTexBase, clamp(uv, 0.0, 1.0)).rgb;
    vec3 midBlur  = texture2D(uTexBlurMid, clamp(uv, 0.0, 1.0)).rgb;
    vec3 wideBlur = texture2D(uTexBlurWide, clamp(uv, 0.0, 1.0)).rgb;

    vec3 diffused = mix(baseCol, midBlur, mix(0.50, 0.72, m));
    diffused = mix(diffused, wideBlur, mix(0.26, 0.44, m));

    float lumWide = dot(wideBlur, vec3(0.2126, 0.7152, 0.0722));
    float lumMid  = dot(midBlur,  vec3(0.2126, 0.7152, 0.0722));
    vec3 bloomWide = wideBlur * smoothstep(0.02, 0.52, lumWide) * mix(0.44, 0.36, m);
    vec3 bloomMid  = midBlur  * smoothstep(0.04, 0.62, lumMid)  * mix(0.22, 0.16, m);
    return diffused + bloomWide + bloomMid;
  }

  void main() {
    float m = smoothstep(0.0, 1.0, clamp(uThemeMix, 0.0, 1.0));

    // Optical water effect scoped to Hero + gentle dive surge on transition into About
    float waterMask = 1.0 - smoothstep(0.08, 0.78, m);

    // Camera underwater dive lensing & concentric break-through ripple
    vec2 diveCentered = vUv - 0.5;
    float diveDist = length(diveCentered);
    vec2 diveDir = diveCentered / max(diveDist, 0.0001);
    float diveRing = sin(diveDist * 20.0 - uThemeMix * 16.0) * exp(-diveDist * 1.45);
    vec2 diveWarp = diveDir * (diveRing * 0.024 + diveDist * 0.045) * uDiveSwirl;

    vec3 col;
    if (waterMask > 0.001 || uDiveSwirl > 0.001) {
      float hC = readWater(vUv);
      float hL = readWater(vUv - vec2(uWaterTexel.x, 0.0));
      float hR = readWater(vUv + vec2(uWaterTexel.x, 0.0));
      float hD = readWater(vUv - vec2(0.0, uWaterTexel.y));
      float hU = readWater(vUv + vec2(0.0, uWaterTexel.y));

      // Physical surface normal from heightfield gradient (delicate thin crystal water)
      float dx = (hR - hL) * 2.9;
      float dy = (hU - hD) * 2.9;
      vec3 N = normalize(vec3(-dx, -dy, 1.0));
      float slopeMag = length(vec2(dx, dy));

      // Delicate Snell-like refraction + dive lensing + subtle crystal RGB chromatic dispersion
      vec2 refractOffset = N.xy * 0.036 * waterMask + diveWarp;
      float chromaSpread = 0.14 + uDiveSwirl * 0.24;
      vec3 colR = sampleSilk(vUv + refractOffset * (1.0 + chromaSpread), m);
      vec3 colG = sampleSilk(vUv + refractOffset, m);
      vec3 colB = sampleSilk(vUv + refractOffset * (1.0 - chromaSpread), m);
      col = vec3(colR.r, colG.g, colB.b);

      // Soft underwater caustic convergence beneath curved crests
      float laplacian = (hL + hR + hU + hD) - 4.0 * hC;
      float caustic = pow(clamp(-laplacian * 3.4, 0.0, 1.0), 1.6);
      col += mix(vec3(0.95, 0.86, 1.0), vec3(0.80, 0.94, 1.0), 0.5) * caustic * (0.28 * waterMask + uDiveSwirl * 0.14);

      // Crisp yet delicate overhead studio specular highlights (crystal water, not chrome/gel)
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 L1 = normalize(vec3(-0.34, 0.56, 0.75));
      vec3 H1 = normalize(L1 + V);
      float specTight1 = pow(max(dot(N, H1), 0.0), 120.0);
      float specSoft1  = pow(max(dot(N, H1), 0.0), 26.0);

      vec3 L2 = normalize(vec3(0.55, -0.28, 0.78));
      vec3 H2 = normalize(L2 + V);
      float specTight2 = pow(max(dot(N, H2), 0.0), 92.0);

      float wetMask = smoothstep(0.012, 0.24, slopeMag) * waterMask;
      vec3 specColor =
        vec3(1.0, 0.98, 1.0) * (specTight1 * 0.72 + specSoft1 * 0.13) +
        vec3(0.90, 0.84, 1.0) * (specTight2 * 0.36);
      col += specColor * wetMask;

      // Subtle translucent meniscus rim shading enhancing depth illusion inside the screen
      float troughShade = clamp(hC * 0.09, -0.06, 0.07) * waterMask;
      col += col * troughShade;

      // Soft underwater depth darkening right as camera plunges beneath the surface
      col *= 1.0 - uDiveSwirl * 0.22 * smoothstep(0.1, 1.0, diveDist);
    } else {
      col = sampleSilk(vUv, m);
    }

    // Brighter, shinier filmic curve preserving deep rich blacks & vibrant hues
    col = col / (col + vec3(mix(0.76, 0.88, m))) * mix(1.56, 1.44, m);

    // Gentle vibrancy lift so silk colors shimmer crisply
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, mix(1.08, 1.12, m));

    // Accurate linear -> sRGB encoding
    col = max(col, vec3(0.0));
    vec3 srgbLow  = col * 12.92;
    vec3 srgbHigh = 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055;
    col = mix(srgbLow, srgbHigh, step(vec3(0.0031308), col));

    // Anchor deep floor softly to hero obsidian / section 2 deep black-red
    col = max(col, mix(vec3(0.031, 0.023, 0.051), vec3(0.020, 0.008, 0.012), m));

    // Fine dithering prevents gradient banding
    float dither = (hash12(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * (1.2 / 255.0);
    col += dither;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;
