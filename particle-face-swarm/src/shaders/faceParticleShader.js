export const MAX_IMPULSES = 18;

export const faceParticleVertexShader = /* glsl */ `
  precision highp float;

  // Per-instance attributes (compatible with both 101k face/hair/dust & 44k core/halo datasets)
  attribute vec3 aHomePos;
  attribute vec3 aFaceNormal;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAo;
  attribute float aDrift;
  attribute float aSeed;
  attribute float aLayer;
  attribute float aIndexNorm; // 0..1 normalized particle index for even morph distribution

  // Core simulation uniforms
  uniform float uTime;
  uniform float uIntro;
  uniform float uJiggleForce;
  uniform float uSpringBounce;
  uniform float uSwarmDrift;
  uniform float uDepthScale;
  uniform vec2 uMouseParallax;
  uniform vec3 uCameraPos;

  // Cinematic state uniforms
  uniform float uExplode;      // 0 = cohesive, 1 = scattered 3D galaxy cloud
  uniform float uMorphMix;     // 0..1 blend toward active morph target
  uniform float uMorphFrom;    // 0=Face, 1=Sphere, 2=Helix, 3=Vortex
  uniform float uMorphTo;      // 0=Face, 1=Sphere, 2=Helix, 3=Vortex
  uniform float uInteractionMode; // 0=Repel, 1=Attract, 2=Swirl

  // Damped spring impulse ring buffer
  // uImpulses[i]    = (worldX, worldY, age, strength)
  // uImpulseVel[i]  = (velX, velY, radius, modeFlag)
  uniform vec4 uImpulses[${MAX_IMPULSES}];
  uniform vec4 uImpulseVel[${MAX_IMPULSES}];

  // Active energy pulse wave: (x, y, age, strength)
  uniform vec4 uShockwave;

  // Outputs to fragment shader
  varying vec3 vCubeNormal;
  varying vec3 vFaceNormal;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAo;
  varying float vEnergy;
  varying float vLayer;
  varying float vSeed;
  varying float vDepthNorm;
  varying float vPulseWave;
  varying float vExplode;
  varying float vMorphGlow;
  varying vec3 vLocalCubePos;
  varying vec3 vLocalCubeNormal;

  const float PI = 3.14159265;
  const float TAU = 6.28318530;
  const float GOLDEN_ANGLE = 2.39996323;

  mat3 axisAngleMatrix(vec3 axis, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    float oc = 1.0 - c;
    return mat3(
      oc * axis.x * axis.x + c,           oc * axis.x * axis.y - axis.z * s,  oc * axis.z * axis.x + axis.y * s,
      oc * axis.x * axis.y + axis.z * s,  oc * axis.y * axis.y + c,           oc * axis.y * axis.z - axis.x * s,
      oc * axis.z * axis.x - axis.y * s,  oc * axis.y * axis.z + axis.x * s,  oc * axis.z * axis.z + c
    );
  }

  vec3 hashDir(float s) {
    float a = fract(s * 3.1719) * TAU;
    float z = fract(s * 17.317) * 2.0 - 1.0;
    float r = sqrt(max(1.0 - z * z, 0.0));
    return vec3(r * cos(a), r * sin(a), z);
  }

  // Smooth organic multi-octave turbulence field (zero robotic sync!)
  vec3 turbulenceField(vec3 p, float t, float seed) {
    float ph = seed * TAU;
    vec3 w1 = vec3(
      sin(p.y * 1.45 + t * 0.62 + ph) + cos(p.z * 1.25 - t * 0.41 + ph * 1.3) * 0.55,
      cos(p.x * 1.35 + t * 0.54 + ph * 0.7) + sin(p.z * 1.65 + t * 0.37) * 0.55,
      sin(p.x * 1.55 - p.y * 1.15 + t * 0.48 + ph * 1.9)
    );
    vec3 w2 = vec3(
      cos(p.z * 2.9 + t * 1.15 + ph * 2.1),
      sin(p.x * 2.7 - t * 0.98 + ph * 1.4),
      cos(p.y * 3.1 + t * 1.08 + ph * 0.5)
    ) * 0.32;
    return w1 + w2;
  }

  // Compute deterministic target position + outward normal for any morph formation
  void getFormation(float formId, vec3 faceHome, vec3 faceNorm, float t, out vec3 outPos, out vec3 outNorm) {
    float u = aIndexNorm;
    float s = aSeed;

    if (formId < 0.5) {
      // 0: Sculpted Human Face
      outPos = faceHome;
      outNorm = faceNorm;
      return;
    }

    if (formId < 1.5) {
      // 1: Neural Core Sphere (crisp Fibonacci lattice + delicate tilted AI orbital ring)
      float y = 1.0 - 2.0 * u;
      float rXZ = sqrt(max(1.0 - y * y, 0.0));
      float theta = mod(u * 40000.0, 20000.0) * GOLDEN_ANGLE + s * 0.25 + t * 0.16;
      float isHalo = step(0.5, aLayer);
      float bandWave = sin(y * 16.0 - t * 2.0 + theta * 2.0) * 0.028;
      float shellR = mix(1.22 + bandWave, 1.65 + s * 0.36 + sin(t * 0.7 + s * TAU) * 0.05, isHalo);
      if (isHalo > 0.5 && s > 0.62) {
        float ringA = fract(u * 31.7 + s) * TAU + t * 0.28;
        float ringR = 1.68 + fract(s * 9.1) * 0.42;
        outPos = vec3(cos(ringA) * ringR, (fract(s * 13.7) - 0.5) * 0.055, sin(ringA) * ringR);
        outPos = axisAngleMatrix(normalize(vec3(1.0, 0.0, 0.32)), 0.42) * outPos;
        outNorm = normalize(outPos + vec3(0.0, 0.001, 0.0));
        return;
      }
      vec3 dir = vec3(cos(theta) * rXZ, y, sin(theta) * rXZ);
      outPos = dir * shellR;
      outNorm = dir;
      return;
    }

    if (formId < 2.5) {
      // 2: Bio-Matrix Double Helix (framed cleanly inside viewport!)
      float h = (u - 0.5) * 3.35;
      float strand = step(0.5, fract(s * 17.3));
      float twist = h * 1.95 + t * 0.45;
      float angle = twist + strand * PI;
      float rad = mix(0.76, 1.02, step(0.5, aLayer));
      float thickness = (fract(s * 7.7) - 0.5) * mix(0.18, 0.36, aLayer * 0.6);

      if (aLayer < 0.5 && s > 0.84) {
        float rungStep = floor(u * 16.0) / 16.0;
        float rh = (rungStep - 0.5) * 3.1;
        float ra = rh * 1.95 + t * 0.45;
        float bridgeT = (fract(s * 41.3) - 0.5) * 2.0;
        outPos = vec3(cos(ra) * 0.76 * bridgeT, rh + (fract(s * 19.1) - 0.5) * 0.03, sin(ra) * 0.76 * bridgeT);
        outNorm = normalize(vec3(cos(ra), 0.25, sin(ra)));
        return;
      }

      vec3 ringP = vec3(cos(angle) * (rad + thickness), h + (s - 0.5) * 0.08, sin(angle) * (rad + thickness));
      outPos = axisAngleMatrix(vec3(0.0, 0.0, 1.0), 0.22) * ringP;
      outNorm = normalize(vec3(cos(angle), 0.15, sin(angle)));
      return;
    }

    // 3: Singularity Vortex / Spiral Accretion Galaxy (framed dead-center!)
    float arms = 3.0;
    float armIdx = floor(fract(s * 11.7) * arms);
    float radial = 0.20 + pow(fract(u * 1.9 + s * 0.31), 0.78) * 1.92;
    float swirl = radial * 2.35 + armIdx * (TAU / arms) + t * (0.28 + 0.16 / (0.35 + radial));
    float armSpread = (fract(s * 19.7) - 0.5) * (0.14 + 0.16 * radial);
    float diskHeight = (fract(s * 29.3) - 0.5) * (0.08 + 0.36 * exp(-radial * 1.1));
    diskHeight += sin(swirl * 2.0 - t * 1.1) * 0.05 * min(radial, 1.2);
    vec3 galPos = vec3(cos(swirl + armSpread * 0.4) * (radial + armSpread), diskHeight, sin(swirl + armSpread * 0.4) * (radial + armSpread));
    mat3 tilt = axisAngleMatrix(normalize(vec3(1.0, 0.0, -0.20)), 0.88);
    outPos = tilt * galPos;
    outNorm = normalize(tilt * vec3(cos(swirl) * 0.45, 0.88, sin(swirl) * 0.45));
  }

  void main() {
    float phase = aSeed * TAU;
    float layer = aLayer;
    float t = uTime;

    // 1. Base sculpted face home position with adjustable 3D relief depth
    vec3 faceHome = aHomePos;
    faceHome.z *= uDepthScale;
    vec3 faceNorm = normalize(vec3(aFaceNormal.xy, aFaceNormal.z / max(uDepthScale, 0.35)));

    // 2. Smooth GPU morph between formations (Face / Sphere / Helix / Vortex)
    vec3 posA, normA, posB, normB;
    getFormation(uMorphFrom, faceHome, faceNorm, t, posA, normA);
    getFormation(uMorphTo, faceHome, faceNorm, t, posB, normB);

    // Staggered organic morph arrival per particle so transitions cascade like liquid light
    float morphStagger = (aDrift * 0.22 + aSeed * 0.28);
    float mLocal = clamp((uMorphMix - morphStagger * 0.48) / (1.0 - 0.42 * 0.48), 0.0, 1.0);
    float mEase = mLocal * mLocal * (3.0 - 2.0 * mLocal);
    float morphArc = sin(mEase * PI); // mid-flight curl flourish

    vec3 home = mix(posA, posB, mEase);
    // Mid-transition orbital swirl arc so morphing feels alive and volumetric
    if (morphArc > 0.002) {
      vec3 swirlAxis = normalize(vec3(0.15, 1.0, 0.1));
      home = axisAngleMatrix(swirlAxis, morphArc * (0.45 + aSeed * 0.55)) * home;
      home += hashDir(aSeed * 5.71) * (morphArc * 0.28 * (0.5 + aDrift * 0.6));
    }
    vec3 activeNormal = normalize(mix(normA, normB, mEase));

    // 3. Idle breathing + natural multi-octave turbulence (zero robotic sync!)
    float breathe = sin(t * 0.78) * 0.022 + sin(t * 0.34 + 0.9) * 0.010;
    vec3 breathDir = normalize(home + vec3(0.0, 0.0, 0.55));
    vec3 swarmOffset = breathDir * breathe * (0.30 + aDrift * 0.75);

    float layerAmp = layer > 1.5 ? 0.15 : (layer > 0.5 ? 0.072 : 0.011);
    float driftScale = uSwarmDrift * layerAmp * (0.35 + aDrift * 0.85);
    swarmOffset += turbulenceField(home, t, aSeed) * driftScale;

    // Gentle upward float & flowing curl on hair/halo filaments
    if (layer > 0.5) {
      float filamentFlow = sin(t * (0.44 + aSeed * 0.38) + phase + home.x * 0.9);
      swarmOffset.y += filamentFlow * 0.028 * uSwarmDrift;
      swarmOffset += activeNormal * (0.026 * cos(t * 0.76 + phase * 1.8) * uSwarmDrift);
    }

    // 4. Explode / Reconstruct physics (dramatic framed 3D galaxy burst, stays cleanly in view!)
    vec3 explodeOffset = vec3(0.0);
    float expEase = uExplode * uExplode * (3.0 - 2.0 * uExplode);
    if (expEase > 0.001) {
      vec3 randDir = hashDir(aSeed * 7.91 + 0.37);
      vec3 radialOut = normalize(home + randDir * 0.55 + vec3(0.0, 0.05, 0.0));
      float burstDist = mix(0.55, 1.95, pow(fract(aSeed * 11.31), 0.85)) * (0.62 + 0.42 * min(aDrift, 1.2));
      vec3 expTarget = radialOut * burstDist + randDir * 0.36;
      // Gently flatten Z expansion so shards frame beautifully instead of hitting camera lens
      expTarget.z *= 0.62;
      float swirlA = expEase * (0.48 + aSeed * 0.75) * (0.6 + 0.25 * sin(t * 0.32 + phase));
      expTarget = axisAngleMatrix(normalize(vec3(0.18, 1.0, -0.15)), swirlA) * expTarget;
      expTarget += turbulenceField(expTarget * 0.8, t * 0.65, aSeed) * (0.28 * expEase);
      float eStagger = clamp((uExplode - aSeed * 0.14) / 0.86, 0.0, 1.0);
      float eSmooth = eStagger * eStagger * (3.0 - 2.0 * eStagger);
      explodeOffset = mix(vec3(0.0), expTarget, eSmooth);
    }

    // 5. Advanced spring-based mouse interaction (Repel / Attract / Swirl)
    vec3 jiggleOffset = vec3(0.0);
    float jiggleEnergy = 0.0;
    vec3 spinAccum = vec3(0.0);

    float bounceFreq = mix(8.5, 16.0, fract(aSeed * 7.31)) * (0.68 + 0.52 * uSpringBounce);
    float dampingBase = mix(2.15, 3.55, fract(aSeed * 13.17)) / (0.62 + 0.48 * uSpringBounce);

    vec3 evalPos = home + explodeOffset * 0.55;

    for (int i = 0; i < ${MAX_IMPULSES}; i++) {
      vec4 imp = uImpulses[i];
      float strength = imp.w;
      if (abs(strength) < 0.001) continue;

      float age = imp.z;
      if (age < 0.0 || age > 2.65) continue;

      vec4 vel = uImpulseVel[i];
      float radius = vel.z;
      vec2 toParticle = evalPos.xy - imp.xy;
      float distSq = dot(toParticle, toParticle);

      float cutoff = radius * 3.15;
      if (distSq > cutoff * cutoff) continue;

      float dist = sqrt(distSq + 1e-4);
      vec2 radialDir = toParticle / dist;
      vec2 tangentDir = vec2(-radialDir.y, radialDir.x);

      float falloff = exp(-distSq / (2.0 * radius * radius));
      float env = exp(-dampingBase * age);
      float onset = 1.0 - exp(-24.0 * age);
      float osc = cos(bounceFreq * age + aSeed * 1.2) * 0.58 + sin(bounceFreq * 0.54 * age + phase) * 0.42;
      float spring = onset * env * (0.48 + 0.88 * osc);

      float mobility = (0.55 + 0.68 * fract(aSeed * 5.19)) * (0.68 + 0.55 * aDrift);
      float weight = falloff * abs(strength) * uJiggleForce * mobility;
      float modeSign = sign(strength);

      // Multi-directional force blend based on mode stored in vel.w (0=repel, 1=attract, 2=swirl)
      vec3 forceVec;
      if (vel.w > 1.5) {
        // Vortex swirl mode: tangential spiral + subtle inward/outward breathe
        forceVec = vec3(
          tangentDir * 1.15 + radialDir * 0.22 * sin(age * 4.5 + aSeed * 3.0),
          0.42 * cos(age * 3.2 + phase)
        );
      } else {
        // Repel or Attract mode with cursor velocity wake & surface normal lift
        forceVec = vec3(
          (radialDir * 0.72 * modeSign) + vel.xy * 0.46,
          0.54 * modeSign * (0.35 + activeNormal.z * 0.65)
        );
      }

      vec3 scatter = hashDir(aSeed + float(i) * 0.13) * 0.24;
      jiggleOffset += (forceVec + scatter) * (weight * spring * 0.19);

      float e = abs(weight * env * onset);
      jiggleEnergy += e * 0.68;
      spinAccum += cross(vec3(forceVec.xy, 0.22), vec3(0.0, 0.0, 1.0)) * (weight * spring * 2.2);
    }

    // 6. Cinematic Energy Pulse wave traveling crisply across the face & swarm
    float pulseAmt = 0.0;
    if (uShockwave.w > 0.001 && uShockwave.z >= 0.0 && uShockwave.z < 3.6) {
      float age = uShockwave.z;
      vec2 dVec = home.xy - uShockwave.xy;
      float dist = length(dVec) + 1e-4;
      float waveRadius = age * 2.05;
      float ringDist = dist - waveRadius;
      float ringMask = exp(-(ringDist * ringDist) / 0.048);
      float env = exp(-0.98 * age);
      float osc = sin(age * 13.0 - dist * 5.0 + aSeed * 1.4);
      float waveStrength = ringMask * env * uShockwave.w;

      vec2 rDir = dVec / dist;
      jiggleOffset += vec3(rDir * (0.16 + 0.12 * osc), 0.28 * (0.48 + 0.52 * osc)) * (waveStrength * uJiggleForce * (0.65 + 0.45 * aDrift));
      pulseAmt = clamp(waveStrength * 1.15, 0.0, 1.2);
      jiggleEnergy += waveStrength * 0.85;
      spinAccum += hashDir(aSeed * 2.17) * (waveStrength * 3.2);
    }

    // Smooth rational soft-saturation (GLSL ES 1.00 safe, never clips awkwardly!)
    float dispLen = length(jiggleOffset);
    if (dispLen > 0.0001) {
      float maxDisp = 0.48;
      float softLen = maxDisp * (dispLen / (maxDisp + dispLen));
      jiggleOffset *= softLen / dispLen;
    }

    // 7. Smooth intro materialize animation (swirling magnetic assembly into face)
    float introDelay = (1.0 - min(aDrift, 1.0) * 0.45) * 0.36 + aSeed * 0.24;
    float pIntro = clamp((uIntro - introDelay * 0.52) / (1.0 - introDelay * 0.28), 0.0, 1.0);
    float introEase = 1.0 - pow(1.0 - pIntro, 3.6);
    float swirlAmt = (1.0 - introEase);
    vec3 introDir = hashDir(aSeed * 3.71);
    vec3 swirledHome = axisAngleMatrix(vec3(0.0, 1.0, 0.0), swirlAmt * (1.7 + aSeed * 2.1) * 0.55)
      * (home + introDir * (swirlAmt * (1.45 + min(aDrift, 1.5) * 1.75)));

    vec3 centerPos = mix(swirledHome, home, introEase) + swarmOffset + explodeOffset + jiggleOffset;

    // 8. Intelligent particle size variance (tames any oversized raw dust blocks in face mesh)
    float safeSize = min(aSize, layer > 0.5 ? 0.024 : 0.0195);
    float pulseBoost = 1.0 + clamp(jiggleEnergy * 0.20 + pulseAmt * 0.26, 0.0, 0.48);
    float explodeBoost = 1.0 + expEase * 0.22;
    float introScale = mix(0.22, 1.0, introEase);
    float cubeScale = safeSize * pulseBoost * explodeBoost * introScale;

    // Crisp individual 3D micro-crystal rotation
    vec3 rotAxis = normalize(hashDir(aSeed * 9.13) + vec3(0.001, 0.002, 0.003));
    float baseSpin = layer > 0.5
      ? (t * (0.26 + aSeed * 0.52) * uSwarmDrift + phase)
      : (aSeed * 0.55 - 0.275 + sin(t * 0.35 + phase) * 0.04 * uSwarmDrift);
    float dynamicSpin = clamp(length(spinAccum) * 1.15 + jiggleEnergy * 1.45 + expEase * 2.6 + morphArc * 2.2, 0.0, 6.2)
      * (aSeed > 0.5 ? 1.0 : -1.0);
    mat3 cubeRot = axisAngleMatrix(rotAxis, baseSpin + dynamicSpin + swirlAmt * 3.2);

    // Subtle crystalline micro-voxel elongation along face surface (avoids dot-matrix flatness!)
    vec3 localPos = position;
    if (layer < 0.5) {
      localPos.y *= 1.16;
      localPos.x *= 0.94;
      localPos.z *= 1.08;
    } else {
      // Hair/halo shards are slightly sleek crystalline facets
      localPos.x *= 0.85;
      localPos.y *= 1.25;
      localPos.z *= 0.85;
    }

    vec3 finalPos = centerPos + cubeRot * (localPos * cubeScale);
    vec4 worldPos = modelMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;

    // Depth-based brightness/focus factor (camera distance + Z depth relative to focal plane)
    float viewDist = length(uCameraPos - worldPos.xyz);
    float depthFocus = clamp(1.0 - (worldPos.z < -0.5 ? (-0.5 - worldPos.z) * 0.26 : 0.0), 0.18, 1.0);
    depthFocus *= clamp(1.0 - max(viewDist - 7.5, 0.0) * 0.085, 0.25, 1.0);

    mat3 normalMat = mat3(modelMatrix);
    vCubeNormal = normalize(normalMat * normalize(cubeRot * normal));
    vFaceNormal = normalize(normalMat * activeNormal);
    vWorldPos = worldPos.xyz;
    vColor = aColor;
    vAo = aAo;
    vEnergy = clamp(jiggleEnergy, 0.0, 2.2);
    vLayer = layer;
    vSeed = aSeed;
    vDepthNorm = depthFocus;
    vPulseWave = pulseAmt;
    vExplode = expEase;
    vMorphGlow = morphArc;
    vLocalCubePos = position;
    vLocalCubeNormal = normal;
  }
`;

export const faceParticleFragmentShader = /* glsl */ `
  precision highp float;

  uniform vec3 uKeyLightDir;
  uniform vec3 uFillLightDir;
  uniform vec3 uRimLightDir;
  uniform vec3 uCameraPos;
  uniform float uTime;
  uniform float uBloomGain;   // Subtle boost for HDR highlights when postprocessing is active
  uniform float uUseHDR;      // 1.0 = output linear HDR (OutputPass tone-maps), 0.0 = ACES fallback

  varying vec3 vCubeNormal;
  varying vec3 vFaceNormal;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAo;
  varying float vEnergy;
  varying float vLayer;
  varying float vSeed;
  varying float vDepthNorm;
  varying float vPulseWave;
  varying float vExplode;
  varying float vMorphGlow;
  varying vec3 vLocalCubePos;
  varying vec3 vLocalCubeNormal;

  vec3 acesFallback(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec3 V = normalize(uCameraPos - vWorldPos);
    vec3 Nf = normalize(vFaceNormal);
    vec3 Nc = normalize(vCubeNormal);

    // Dual-normal blend: photographic sculpted shading at rest, crisp tumbling crystal facets when disturbed
    float facetMix = vLayer > 0.5
      ? mix(0.45, 0.78, clamp(vEnergy * 0.5 + vExplode * 0.4, 0.0, 1.0))
      : mix(0.24, 0.68, clamp(vEnergy * 0.6 + vExplode * 0.5, 0.0, 1.0));
    vec3 N = normalize(mix(Nf, Nc, facetMix));

    // Three-point studio lighting + rotating subtle cyan rim highlight
    vec3 Lkey = normalize(uKeyLightDir);
    vec3 Lfill = normalize(uFillLightDir);
    vec3 Lrim = normalize(uRimLightDir);

    // Subtle distance-based light falloff from the sculpted center (adds dramatic 3D focus)
    float radialDist = length(vWorldPos.xy * vec2(0.85, 0.92));
    float lightFalloff = mix(0.98, 0.48, smoothstep(0.48, 2.55, radialDist));
    lightFalloff = mix(lightFalloff, 0.88, vExplode * 0.65);

    // Key diffuse with delicate subsurface porcelain wrap
    float ndlKeyRaw = dot(N, Lkey);
    float ndlKeyFace = max(dot(Nf, Lkey), 0.0);
    float diffKey = clamp((ndlKeyRaw + 0.12) / 1.12, 0.0, 1.0);
    diffKey = pow(diffKey, 1.24);
    float macroShadow = mix(0.18, 1.0, pow(ndlKeyFace, 0.96));
    diffKey *= mix(macroShadow, 1.0, vLayer > 0.5 ? 0.62 : 0.42);

    // Cool atmospheric fill bounce
    float diffFill = clamp((dot(N, Lfill) + 0.22) / 1.22, 0.0, 1.0);

    // Dual-lobe icy specular highlights (only crisp true crests exceed bloom threshold!)
    vec3 Hkey = normalize(Lkey + V);
    float specBroad = pow(max(dot(N, Hkey), 0.0), 22.0) * 0.22;
    float specSharp = pow(max(dot(Nc, Hkey), 0.0), 82.0) * (0.42 + vEnergy * 0.82 + vPulseWave * 0.72);

    // Blue-white Fresnel rim illumination around face contours & halo filaments
    float fresnel = pow(1.0 - max(dot(V, Nf), 0.0), 3.1);
    float rimDir = pow(max(dot(N, Lrim), 0.0), 1.9);
    float rimGlow = (fresnel * 0.56 + rimDir * 0.34) * (vLayer > 0.5 ? 1.12 : 0.82);

    // Luminous soft edge bevel on each micro-cube: subtle crystalline perimeter
    vec3 absP = abs(vLocalCubePos);
    vec3 absN = abs(vLocalCubeNormal);
    float edgeX = mix(absP.x, 0.0, step(0.5, absN.x));
    float edgeY = mix(absP.y, 0.0, step(0.5, absN.y));
    float edgeZ = mix(absP.z, 0.0, step(0.5, absN.z));
    float maxEdge = max(max(edgeX, edgeY), edgeZ);
    float innerCore = 1.0 - smoothstep(0.32, 0.49, maxEdge);
    float edgeAura = smoothstep(0.36, 0.495, maxEdge) * (0.08 + 0.22 * vEnergy + 0.36 * vPulseWave);
    float bevelShade = mix(0.80, 1.0, innerCore);

    // Alive crystalline micro-twinkle (completely desynchronized by seed)
    float twinkle = 0.90 + 0.16 * sin(uTime * (1.7 + vSeed * 2.9) + vSeed * 43.1);

    // Elegant silver-ice color grading (preserves deep obsidian shadows!)
    vec3 baseCol = vColor;
    float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
    vec3 coolTint = mix(vec3(0.48, 0.74, 0.98), vec3(0.94, 0.98, 1.0), smoothstep(0.32, 0.88, luma));
    vec3 albedo = mix(baseCol, baseCol * coolTint, vLayer > 0.5 ? 0.84 : 0.62);

    // Balanced studio lighting rig — deeply carved shadows + crisp controlled HDR glints
    float aoFactor = mix(0.14, 1.0, pow(vAo, 1.12));
    vec3 ambient = vec3(0.020, 0.036, 0.068) * (0.25 + 0.75 * vAo);
    vec3 keyCol = vec3(0.95, 0.985, 1.0) * (0.94 * lightFalloff);
    vec3 fillCol = vec3(0.28, 0.52, 0.84) * (0.26 * lightFalloff);
    vec3 rimCol = vec3(0.48, 0.80, 1.0) * (0.64 + 0.12 * sin(uTime * 0.65));

    vec3 lit = albedo * (ambient + keyCol * diffKey * aoFactor + fillCol * diffFill * aoFactor);

    // Controlled HDR specular glints
    float hdrScale = 1.0 + uBloomGain * 0.25;
    lit += keyCol * (specBroad * aoFactor + specSharp * (0.38 + 0.62 * vAo) * hdrScale) * twinkle;

    // Rim lighting
    lit += rimCol * rimGlow * (0.24 + 0.76 * luma);

    // Crisp luminous traveling Pulse energy ring (electric cyan, never washes out face!)
    vec3 energyCol = vec3(0.38, 0.78, 1.0);
    lit += energyCol * edgeAura * (0.45 + 0.55 * luma);
    lit += vec3(0.30, 0.72, 1.0) * smoothstep(0.12, 0.95, vEnergy) * (0.16 * hdrScale);
    lit += vec3(0.42, 0.82, 1.0) * vPulseWave * (0.58 * hdrScale) * (0.32 + 0.68 * luma);

    // Subtle shimmer during Morph & Explode
    lit += vec3(0.36, 0.70, 1.0) * (vMorphGlow * 0.18 + vExplode * 0.08 * (0.4 + 0.6 * vSeed));

    // Apply bevel shading & depth-based atmospheric attenuation
    lit *= bevelShade;
    lit *= mix(0.32, 1.0, vDepthNorm);

    // Slightly soften outer hair filaments behind the skull so the sculpted face commands absolute focus
    if (vLayer > 0.5) {
      float hairDepthDim = mix(0.52, 1.02, vDepthNorm);
      lit *= hairDepthDim;
    }

    if (uUseHDR > 0.5) {
      // Linear HDR output fed straight into UnrealBloomPass + ACES OutputPass!
      gl_FragColor = vec4(max(lit, vec3(0.0)), 1.0);
    } else {
      vec3 mapped = acesFallback(lit * 1.05);
      gl_FragColor = vec4(pow(mapped, vec3(0.95)), 1.0);
    }
  }
`;

// Gossamer additive volumetric dust, smoke wisps & foreground bokeh depth layer
export const mistParticleVertexShader = /* glsl */ `
  precision highp float;

  attribute float aSize;
  attribute float aSeed;
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSwarmDrift;
  uniform float uExplode;
  uniform float uPulseWave;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    float ph = aSeed * 6.2831853;
    float t = uTime * (0.35 + aSpeed * 0.45);

    vec3 p = position;
    // Slow organic volumetric drift in 3D space
    p.x += sin(t * 0.62 + ph) * (0.18 + aSeed * 0.22) * uSwarmDrift;
    p.y += cos(t * 0.48 + ph * 1.3) * (0.16 + aSeed * 0.20) * uSwarmDrift;
    p.z += sin(t * 0.40 + ph * 0.7) * 0.14 * uSwarmDrift;

    // Gently push mist outward when Explode triggers
    if (uExplode > 0.001) {
      p *= 1.0 + uExplode * (0.35 + aSeed * 0.45);
    }

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mvPos.z, 0.8);
    gl_Position = projectionMatrix * mvPos;

    // Crisp perspective attenuation with soft size ceiling for foreground bokeh feel
    float sizePx = aSize * uPixelRatio * (320.0 / dist);
    gl_PointSize = clamp(sizePx, 1.5, 46.0);

    // Subtle twinkle & soft near-camera fade so particles never pop abruptly
    float nearFade = smoothstep(0.9, 2.2, dist);
    float farFade = 1.0 - smoothstep(10.0, 18.0, dist);
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.85 + aSeed * 1.8) + ph);
    vAlpha = aAlpha * nearFade * farFade * twinkle * (1.0 + uPulseWave * 0.65);
    vColor = aColor * (1.0 + uPulseWave * 0.45);
    vSeed = aSeed;
  }
`;

export const mistParticleFragmentShader = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    // Soft glowing Gaussian core + whisper-soft atmospheric halo
    float core = exp(-d * d * 5.2);
    float halo = exp(-d * d * 1.9) * 0.35;
    float shape = core + halo;

    gl_FragColor = vec4(vColor * shape, shape * vAlpha);
  }
`;

// Volumetric backdrop with subtle god-rays, deep obsidian vignette & zero-banding dither
export const glowBackdropVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const glowBackdropFragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uLightAngle;
  uniform float uPulseGlow;
  uniform float uExplode;

  // Ultra-subtle film dither eliminates 8-bit dark gradient banding
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float t = uTime;

    // 1. Deep midnight obsidian radial atmospheric glow strictly behind the face
    float d = length(p * vec2(0.95, 1.05));
    float breathe = 0.92 + 0.08 * sin(t * 0.58);
    float core = exp(-d * d * 4.4) * breathe;

    // 2. Whisper-soft upper crown glacier backlight echoing the reference aura
    vec2 crownCenter = vec2(sin(uLightAngle) * 0.14, 0.34);
    float crownDist = length((p - crownCenter) * vec2(1.08, 1.25));
    float crown = exp(-crownDist * crownDist * 5.2) * breathe;

    // 3. Delicate volumetric god-ray light shafts strictly near the crown (keeps frame edges pure black!)
    float rayAngle = atan(p.y - 0.40, p.x - sin(uLightAngle) * 0.22);
    float rays = pow(max(0.0, sin(rayAngle * 5.0 + t * 0.18 + uLightAngle)), 6.0) * 0.42
               + pow(max(0.0, cos(rayAngle * 3.0 - t * 0.12)), 5.0) * 0.32;
    float rayMask = exp(-d * d * 3.0) * smoothstep(-0.35, 0.55, p.y);
    float volumetric = rays * rayMask * (0.24 + 0.16 * uPulseGlow + 0.14 * uExplode);

    // Deep obsidian blacks everywhere around the frame
    vec3 col = vec3(0.008, 0.022, 0.048) * core * (1.0 + uPulseGlow * 0.45)
             + vec3(0.012, 0.036, 0.072) * crown * (1.0 + uPulseGlow * 0.55)
             + vec3(0.028, 0.068, 0.120) * volumetric;

    // Subtle dither
    col += (hash12(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) * 0.003;

    float alpha = clamp(core * 0.52 + crown * 0.42 + volumetric * 0.48, 0.0, 0.78);
    gl_FragColor = vec4(col, alpha);
  }
`;
