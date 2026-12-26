import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Mostly deep obsidian black with slow, strongly blurred wispy silver-white liquid light
const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;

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

  const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.56;
    for (int i = 0; i < 4; i++) {
      v += a * snoise(p);
      p = ROT * p * 1.78 + vec2(13.1, 29.7);
      a *= 0.45;
    }
    return v;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 0.72 + uPointer * 0.05;
    float t = uTime * 0.095;

    // Soft broad domain-warped monochrome mist
    vec2 q = vec2(
      fbm(p * 0.8 + vec2(t * 0.35, -t * 0.22)),
      fbm(p * 0.8 + vec2(4.2 - t * 0.28, 1.9 + t * 0.19))
    );
    float w = fbm(p * 0.75 + 1.05 * q + vec2(t * 0.14, t * 0.18));

    // Mostly deep black (#040406) with sparse strongly blurred luminous silver-white wisps
    float frameDist = length((vUv - 0.5) * vec2(1.0, 1.15));
    float mist = smoothstep(0.18, 0.88, w * 0.85 + 0.32);
    float edgeLight = smoothstep(0.12, 1.18, frameDist);

    // Subtle soft white glowing pockets drifting gracefully around edges & inner mist
    float wisp = pow(mist, 1.9) * (0.28 + 0.72 * edgeLight);
    float topGlow = smoothstep(0.55, 1.0, vUv.y) * pow(smoothstep(-0.2, 0.8, q.x), 1.6) * 0.16;
    float rightGlow = smoothstep(0.45, 1.0, vUv.x) * pow(smoothstep(-0.15, 0.75, q.y), 1.8) * 0.14;

    float intensity = clamp(wisp * 0.34 + topGlow + rightGlow, 0.0, 0.42);

    vec3 deepBlack = vec3(0.016, 0.016, 0.020);
    vec3 silverWhite = vec3(0.92, 0.93, 0.97);
    vec3 col = mix(deepBlack, silverWhite, intensity);

    // Whisper-fine film grain eliminates any dark 8-bit banding
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 41.0) - 0.5) * (1.2 / 255.0);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

/**
 * Lightweight monochrome blurred WebGL shader canvas scoped strictly to Section 5 (#projects).
 * Automatically skips GPU rendering when offscreen for silky 60 FPS everywhere.
 */
export class MonochromeFluidBackground {
  constructor(canvas) {
    this.canvas = canvas;
    this.isDisposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 8.0;

    this.targetPointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.resolution = new THREE.Vector2(1, 1);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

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
        uResolution: { value: this.resolution },
        uPointer: { value: this.smoothPointer },
      },
    });
    this.quad = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.quad);

    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      this.targetPointer.set(
        (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1,
        -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1)
      );
    };
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    this.resize();
    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  resize() {
    if (this.isDisposed) return;
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.resolution.set(w, h);
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    // Skip rendering when #projects section is offscreen
    const rect = this.canvas.getBoundingClientRect();
    if (rect.bottom < -60 || rect.top > window.innerHeight + 60) return;

    this.elapsed += dt;
    const lerp = 1 - Math.exp(-dt * 2.5);
    this.smoothPointer.lerp(this.targetPointer, lerp);
    this.material.uniforms.uTime.value = this.elapsed;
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
