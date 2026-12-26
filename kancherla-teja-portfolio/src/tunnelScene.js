import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uTravel;
  uniform float uWarp;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform vec2 uShake;
  uniform float uRoll;

  // Smooth 2D Simplex Noise (seam-free when fed periodic cos/sin tunnel coords!)
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m; m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.56;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * snoise(p);
      p = rot * p * 1.82 + vec2(9.7, 21.3);
      a *= 0.46;
    }
    return v;
  }

  // Silky continuous neon liquid palette
  vec3 gradientPalette(float t) {
    vec3 cViolet  = vec3(0.396, 0.000, 1.000); // #6500FF
    vec3 cPurple  = vec3(0.584, 0.000, 1.000); // #9500FF
    vec3 cMagenta = vec3(1.000, 0.000, 0.722); // #FF00B8
    vec3 cPink    = vec3(1.000, 0.149, 0.490); // #FF267D
    vec3 cCrimson = vec3(0.878, 0.039, 0.157); // #E00A28
    vec3 cCoral   = vec3(1.000, 0.396, 0.302); // #FF654D
    vec3 cAmber   = vec3(1.000, 0.608, 0.384); // #FF9B62
    vec3 cCyan    = vec3(0.000, 0.780, 1.000); // #00C7FF

    float p = fract(t) * 7.0;
    if (p < 1.0) return mix(cViolet, cPurple,  smoothstep(0.0, 1.0, p));
    if (p < 2.0) return mix(cPurple, cMagenta, smoothstep(0.0, 1.0, p - 1.0));
    if (p < 3.0) return mix(cMagenta, cPink,   smoothstep(0.0, 1.0, p - 2.0));
    if (p < 4.0) return mix(cPink, cCrimson,   smoothstep(0.0, 1.0, p - 3.0));
    if (p < 5.0) return mix(cCrimson, cCoral,  smoothstep(0.0, 1.0, p - 4.0));
    if (p < 6.0) return mix(cCoral, cAmber,    smoothstep(0.0, 1.0, p - 5.0));
    return mix(cAmber, mix(cCyan, cViolet, 0.55), smoothstep(0.0, 1.0, p - 6.0));
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.0;

    // Cinematic handheld camera shake + smooth banking roll
    p += uShake;
    float cs = cos(uRoll);
    float sn = sin(uRoll);
    p = mat2(cs, -sn, sn, cs) * p;

    // Subtle organic swooping tunnel curve + mouse steering look-ahead
    vec2 drift = vec2(
      sin(uTime * 0.36) * 0.14 + uPointer.x * 0.32,
      cos(uTime * 0.29) * 0.10 + uPointer.y * 0.22
    );
    vec2 tp = p - drift;

    // Dynamic zoom punch during peak scroll dive
    float zoom = 1.0 - uWarp * 0.14;
    tp *= zoom;

    float r = length(tp);
    // Unit circle coordinates (cos, sin) make the tunnel 100.000% SEAM-FREE around all 360°!
    vec2 dir = tp / max(r, 0.0001);

    // Smooth infinite tunnel depth (softened near r=0 so center glows instead of pinching!)
    float depth = 1.35 / (r + 0.14);
    float travel = uTravel * 0.55;
    float zFlow = depth - travel;

    // Multi-layer seam-free domain warping flowing endlessly past the viewer
    vec2 nCoordA = dir * 1.15 + vec2(zFlow * 0.24, -uTime * 0.12);
    vec2 nCoordB = vec2(dir.x * 1.45 - dir.y * 0.7, dir.y * 1.45 + dir.x * 0.7) + vec2(-zFlow * 0.18, uTime * 0.16);

    float q1 = fbm3(nCoordA);
    float q2 = fbm3(nCoordB + 0.75 * q1);
    float swirl = fbm3(dir * 0.95 + vec2(zFlow * 0.32, q2 * 0.85));

    // Smoothly traveling layered color gradients (ZERO hard rings!)
    float colorPhaseA = zFlow * 0.12 + swirl * 0.38 + uTime * 0.06 + uWarp * 0.12;
    float colorPhaseB = zFlow * 0.08 - q1 * 0.42 + 0.36 - uTime * 0.04;

    vec3 colA = gradientPalette(colorPhaseA);
    vec3 colB = gradientPalette(colorPhaseB);

    // Soft velvety molten gradient ribbons sweeping organically from center -> outer edges
    float ribbonA = smoothstep(-0.75, 0.85, q1 + 0.3 * sin(zFlow * 0.85 + dir.x * 1.6));
    float ribbonB = smoothstep(-0.68, 0.82, q2 - 0.25 * cos(zFlow * 0.65 - dir.y * 1.4));
    float radialWaves = 0.5 + 0.5 * sin(zFlow * 1.65 + q1 * 2.4 + swirl * 1.8);
    radialWaves = smoothstep(0.12, 0.96, radialWaves);

    vec3 deepObsidian = vec3(0.024, 0.010, 0.036);
    vec3 col = mix(deepObsidian, colA, 0.34 + ribbonA * 0.56);
    col = mix(col, colB, ribbonB * 0.48);

    // Silky luminous gradient swells flying past peripheral vision
    col += mix(colA, colB, 0.5) * radialWaves * (0.18 + uWarp * 0.16);

    // Soft satin sheen crest gliding smoothly down the curved walls
    float satin = pow(max(0.0, ribbonA * ribbonB), 1.65);
    col += mix(colA, vec3(1.0, 0.92, 0.98), 0.35) * satin * (0.28 + uWarp * 0.18);

    // Blazing dreamy liquid-light vanishing core (NO dark hole, pure luminous glow!)
    float coreHalo = exp(-r * (2.6 - uWarp * 0.45));
    float innerWhite = exp(-r * 6.8);
    vec3 coreColor = gradientPalette(uTime * 0.09 + uTravel * 0.035 + 0.15);
    col = mix(col, coreColor * 1.15, clamp(coreHalo * 0.78, 0.0, 0.88));
    col += vec3(1.0, 0.96, 1.0) * innerWhite * (0.85 + uWarp * 0.25);

    // Soft atmospheric corner vignette anchoring richness & depth
    float vig = 1.0 - smoothstep(0.68, 1.82, length(p * vec2(0.88, 1.02)));
    col *= mix(0.32, 1.05, vig);

    // Soft filmic tone curve preserves saturated neon silk without clipping harshly
    col = col / (col + vec3(0.82)) * 1.54;
    col = pow(max(col, 0.0), vec3(0.95));

    // Fine dither eliminates any 8-bit gradient banding completely
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * (1.25 / 255.0);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

/**
 * Pure seamless liquid-gradient infinite tunnel shader with cinematic camera shake,
 * banking roll, smooth mouse steering, and scroll-driven warp acceleration.
 * Zero rings, zero polygon seams, zero dark center hole.
 */
export class TunnelScene {
  constructor(canvas, hudDepthEl, hudWarpEl) {
    this.canvas = canvas;
    this.hudDepthEl = hudDepthEl;
    this.hudWarpEl = hudWarpEl;
    this.isDisposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 10.0;

    this.targetProgress = 0;
    this.smoothProgress = 0;
    this.lastProgress = 0;
    this.travelZ = 0;
    this.warpEnergy = 0;

    this.targetPointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.shakeVec = new THREE.Vector2(0, 0);
    this.resolution = new THREE.Vector2(1, 1);

    this._initRenderer();
    this._initScene();
    this._bindEvents();
    this.resize();

    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.geometry = new THREE.PlaneGeometry(2, 2);
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: this.elapsed },
        uTravel: { value: 0 },
        uWarp: { value: 0 },
        uResolution: { value: this.resolution },
        uPointer: { value: this.smoothPointer },
        uShake: { value: this.shakeVec },
        uRoll: { value: 0 },
      },
    });
    this.quad = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.quad);
  }

  setProgress(p) {
    this.targetProgress = Math.max(0, Math.min(1, p));
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      this.targetPointer.set(
        (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1,
        -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1)
      );
    };
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  resize() {
    if (this.isDisposed) return;
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
    this.resolution.set(w, h);
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    // Skip GPU render when tunnel section is offscreen
    const rect = this.canvas.getBoundingClientRect();
    if (rect.bottom < -60 || rect.top > window.innerHeight + 60) return;

    this.elapsed += dt;

    // Smooth scroll dive progress + velocity-coupled warp boost
    const progLerp = 1 - Math.exp(-dt * 4.8);
    this.smoothProgress += (this.targetProgress - this.smoothProgress) * progLerp;
    const scrollVel = Math.abs(this.smoothProgress - this.lastProgress) / Math.max(dt, 0.001);
    this.lastProgress = this.smoothProgress;

    const targetWarp = Math.min(2.2, scrollVel * 2.55 + Math.sin(this.smoothProgress * Math.PI) * 0.72);
    this.warpEnergy += (targetWarp - this.warpEnergy) * (1 - Math.exp(-dt * 5.6));

    // Fast exhilarating dive speed launching straight into Tom's new world!
    this.travelZ += dt * (2.35 + this.warpEnergy * 7.8);

    this.smoothPointer.lerp(this.targetPointer, 1 - Math.exp(-dt * 3.5));

    // Multi-frequency organic handheld camera shake & banking roll
    const shakeAmp = 0.012 + this.warpEnergy * 0.048;
    this.shakeVec.set(
      (Math.sin(this.elapsed * 6.7) * 0.52 +
        Math.sin(this.elapsed * 15.3) * 0.30 +
        Math.cos(this.elapsed * 27.1) * 0.18) *
        shakeAmp,
      (Math.cos(this.elapsed * 7.5) * 0.52 +
        Math.sin(this.elapsed * 18.1) * 0.28 +
        Math.sin(this.elapsed * 30.2) * 0.20) *
        shakeAmp
    );

    const roll =
      this.smoothPointer.x * 0.11 +
      Math.sin(this.elapsed * 0.55) * 0.12 +
      Math.sin(this.elapsed * 4.8) * (0.018 + this.warpEnergy * 0.036);

    this.material.uniforms.uTime.value = this.elapsed;
    this.material.uniforms.uTravel.value = this.travelZ;
    this.material.uniforms.uWarp.value = this.warpEnergy;
    this.material.uniforms.uRoll.value = roll;

    if (this.hudDepthEl) {
      const pct = Math.round(this.smoothProgress * 100);
      this.hudDepthEl.textContent = `DEPTH · ${String(pct).padStart(3, '0')}%`;
    }
    if (this.hudWarpEl) {
      const warpX = (1.0 + this.warpEnergy * 2.4).toFixed(1);
      this.hudWarpEl.textContent = `WARP ${warpX}×`;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);

    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}
