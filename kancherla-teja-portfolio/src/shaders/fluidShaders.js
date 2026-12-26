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
  uniform float uThemeMix;        // 0.0 = Hero purple/pink silk, 1.0 = Section 2 black/red silk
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
    vec2 p = centered * 0.78 + uPointer * 0.06;

    // Slow, continuous non-periodic cinematic motion
    float t = uTime * 0.13;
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

    // Smoothly morph every palette tone from Hero Purple/Pink Silk -> Black & Crimson Red
    float m = smoothstep(0.0, 1.0, clamp(uThemeMix, 0.0, 1.0));
    vec3 cBlack    = mix(uColorBlack,      uRedBlack,    m);
    vec3 cMidnight = mix(uColorMidnight,   uRedMidnight, m);
    vec3 cViolet   = mix(uColorViolet,     uRedDeep,     m);
    vec3 cNeon     = mix(uColorNeonPurple, uRedVelvet,   m);
    vec3 cMagenta  = mix(uColorMagenta,    uRedCrimson,  m);
    vec3 cPink     = mix(uColorPink,       uRedScarlet,  m);
    vec3 cCoral    = mix(uColorCoral,      uRedRose,     m);
    vec3 cOrange   = mix(uColorOrange,     uRedEmber,    m);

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
    if (m > 0.001) {
      vec3 redGraded = col * vec3(1.06, 0.62, 0.64);
      col = mix(col, redGraded, m * 0.72);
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

export const compositeFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexBase;
  uniform sampler2D uTexBlurMid;
  uniform sampler2D uTexBlurWide;
  uniform vec3 uColorBlack;
  uniform vec3 uColorMidnight;
  uniform float uThemeMix;
  uniform float uTime;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 baseCol  = texture2D(uTexBase, vUv).rgb;
    vec3 midBlur  = texture2D(uTexBlurMid, vUv).rgb;
    vec3 wideBlur = texture2D(uTexBlurWide, vUv).rgb;

    float m = smoothstep(0.0, 1.0, clamp(uThemeMix, 0.0, 1.0));

    // Hero stays crisper satin silk; Section 2 gently softens into a lush blurred black/red gradient
    vec3 diffused = mix(baseCol, midBlur, mix(0.50, 0.72, m));
    diffused = mix(diffused, wideBlur, mix(0.26, 0.44, m));

    // Lush satin neon bloom in linear HDR
    float lumWide = dot(wideBlur, vec3(0.2126, 0.7152, 0.0722));
    float lumMid  = dot(midBlur,  vec3(0.2126, 0.7152, 0.0722));
    vec3 bloomWide = wideBlur * smoothstep(0.02, 0.52, lumWide) * mix(0.44, 0.36, m);
    vec3 bloomMid  = midBlur  * smoothstep(0.04, 0.62, lumMid)  * mix(0.22, 0.16, m);

    vec3 col = diffused + bloomWide + bloomMid;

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
