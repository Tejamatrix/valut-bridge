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

  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uFrameSize;      // Container pixel size
  uniform vec2 uImageSize;      // (682.0, 1024.0)
  uniform vec2 uPointer;        // Smooth head-turn vector [-1, 1]
  uniform vec2 uEyeOffset;      // Smooth eye-gaze shift in image px
  uniform float uBlink;         // [0..1] eyelid closure
  uniform float uScrollY;       // Subtle inner parallax shift

  // Exact smooth almond eye-opening test in 682x1024 image pixel space (y grows DOWN)
  float eyeAlmondMask(vec2 px, vec2 innerP, vec2 outerP, float topArch, float botArch) {
    vec2 axis = outerP - innerP;
    float halfLen = length(axis) * 0.5;
    vec2 mid = (innerP + outerP) * 0.5;
    vec2 dir = axis / max(halfLen * 2.0, 0.001);
    vec2 perp = vec2(-dir.y, dir.x); // roughly vertical
    // Ensure perp points DOWN (+Y in image coords)
    if (perp.y < 0.0) perp = -perp;

    vec2 rel = px - mid;
    float u = dot(rel, dir) / halfLen; // [-1, 1]
    float v = dot(rel, perp);          // px downward from centerline

    if (abs(u) >= 1.02) return 0.0;
    float arch = max(0.0, 1.0 - u * u);
    float topY = -topArch * pow(arch, 0.72);
    float botY =  botArch * pow(arch, 0.78);

    float mTop = smoothstep(topY - 0.8, topY + 0.9, v);
    float mBot = smoothstep(botY + 0.9, botY - 0.8, v);
    float mEnds = smoothstep(1.02, 0.90, abs(u));
    return mTop * mBot * mEnds;
  }

  vec3 drawEye(vec3 baseCol, vec2 px, vec2 irisCenter, vec2 innerP, vec2 outerP, float topArch, float botArch) {
    float mask = eyeAlmondMask(px, innerP, outerP, topArch, botArch);
    if (mask <= 0.001) return baseCol;

    // Blink height relative to mid eye line
    vec2 mid = (innerP + outerP) * 0.5;
    float localY = px.y - mid.y;
    float topBound = -topArch;
    float botBound =  botArch;
    float blinkLine = mix(topBound - 1.5, botBound + 2.5, uBlink);

    // Rich espresso-brown iris shifted by uEyeOffset
    vec2 rel = px - (irisCenter + uEyeOffset);
    float r = length(rel);

    float irisOuter = 15.8;
    float irisAlpha = smoothstep(irisOuter + 0.8, irisOuter - 0.8, r);

    // Radial espresso-brown iris -> obsidian pupil
    float tR = clamp(r / irisOuter, 0.0, 1.0);
    vec3 irisCol = mix(
      vec3(0.018, 0.010, 0.010),           // Jet-black pupil
      mix(vec3(0.18, 0.11, 0.08), vec3(0.06, 0.035, 0.03), smoothstep(0.65, 1.0, tR)),
      smoothstep(0.38, 0.56, tR)
    );

    // Crisp specular studio catchlight (soft rectangular highlight matching original portrait)
    vec2 g1 = rel - vec2(5.2, -6.2);
    float glint1 = (1.0 - smoothstep(1.8, 2.7, abs(g1.x))) * (1.0 - smoothstep(1.3, 2.0, abs(g1.y)));
    float glint2 = 1.0 - smoothstep(1.0, 1.9, length(rel - vec2(-3.6, 4.0)));
    irisCol = mix(irisCol, vec3(1.0, 0.99, 0.98), clamp(glint1 * 0.95 + glint2 * 0.35, 0.0, 1.0));

    // Blend iris over the seamless sclera base
    vec3 eyeCol = mix(baseCol, irisCol, irisAlpha);

    // Natural soft upper-eyelid shadow over eyeball
    float lidShadow = smoothstep(topBound + 11.5, topBound, localY);
    eyeCol = mix(eyeCol, eyeCol * vec3(0.46, 0.36, 0.34), lidShadow * 0.62);

    // Organic skin-toned blink eyelid dropping cleanly over the almond opening
    if (uBlink > 0.005) {
      float lidCover = smoothstep(blinkLine + 0.8, blinkLine - 1.2, localY);
      float lashEdge = smoothstep(2.2, 0.0, abs(localY - blinkLine));
      vec3 skinTone = mix(vec3(0.64, 0.42, 0.31), vec3(0.76, 0.52, 0.40), smoothstep(topBound, botBound, localY));
      skinTone = mix(skinTone, vec3(0.11, 0.05, 0.04), lashEdge * 0.85);
      eyeCol = mix(eyeCol, skinTone, lidCover);
    }

    return mix(baseCol, eyeCol, mask);
  }

  void main() {
    // Full-height fit (contain) on wide desktop monitors so curls, chin, neck & shoulders NEVER crop!
    // Extra horizontal sides blend seamlessly into the portrait's pure #000000 backdrop.
    float frameAspect = uFrameSize.x / max(uFrameSize.y, 1.0);
    float imgAspect = uImageSize.x / max(uImageSize.y, 1.0);

    vec2 uv = vUv;
    if (frameAspect > imgAspect) {
      // Wide frame: show FULL vertical portrait (head -> shoulders), pad sides seamlessly with black
      float invS = frameAspect / imgAspect;
      uv.x = (uv.x - 0.5) * invS + 0.5;
      uv.y = uv.y * 0.96 + 0.02 + uScrollY * 0.015;
    } else {
      // Tall/narrow frame: cover width cleanly with full headroom
      float s = frameAspect / imgAspect;
      uv.x = uv.x * s + (1.0 - s) * 0.5;
      uv.y = uv.y * 0.96 + 0.02 + uScrollY * 0.02;
    }

    // Gentle zoom margin for 2.5D parallax without border artifacts
    uv = (uv - vec2(0.5, 0.50)) * 0.95 + vec2(0.5, 0.50);

    // Pure seamless black outside portrait image bounds
    float insideBounds =
      step(0.0, uv.x) * step(uv.x, 1.0) *
      step(0.0, uv.y) * step(uv.y, 1.0);

    vec2 safeUv = clamp(uv, 0.0, 1.0);

    // Two-step iterative depth-map parallax occlusion -> smooth natural 2.5D head turn!
    float d0 = texture2D(uDepthMap, safeUv).r * insideBounds;
    vec2 shift = vec2(-uPointer.x * 0.030, uPointer.y * 0.018);
    vec2 uv1 = clamp(uv + shift * (d0 - 0.34), 0.0, 1.0);
    float d1 = texture2D(uDepthMap, uv1).r * insideBounds;
    vec2 warpedRaw = uv + shift * (0.5 * (d0 + d1) - 0.34);
    float insideWarped =
      smoothstep(0.0, 0.14, warpedRaw.x) * smoothstep(1.0, 0.86, warpedRaw.x) *
      smoothstep(0.0, 0.04, warpedRaw.y) * smoothstep(1.0, 0.96, warpedRaw.y);
    vec2 warpedUv = clamp(warpedRaw, 0.0, 1.0);

    // Base portrait with seamless shaded sclera (feathers shoulders invisibly into #000000 on wide screens!)
    vec3 col = texture2D(uColorMap, warpedUv).rgb * insideWarped;

    // Convert warpedUv (WebGL Y-up) -> 682x1024 image pixel coords (Y-down) for pixel-locked eyes!
    vec2 px = vec2(warpedUv.x * uImageSize.x, (1.0 - warpedUv.y) * uImageSize.y);

    // Left eye (viewer's left) & Right eye (viewer's right) locked in the SAME warped space!
    col = drawEye(col, px, vec2(255.0, 455.5), vec2(287.0, 461.0), vec2(220.0, 456.0), 13.5, 11.2);
    col = drawEye(col, px, vec2(394.5, 456.0), vec2(361.0, 462.0), vec2(430.0, 457.0), 13.5, 11.5);

    // Subtle dynamic directional lighting reacting to head turn (derived from depth gradient)
    float dx = texture2D(uDepthMap, clamp(warpedUv + vec2(0.006, 0.0), 0.0, 1.0)).r
             - texture2D(uDepthMap, clamp(warpedUv - vec2(0.006, 0.0), 0.0, 1.0)).r;
    float dy = texture2D(uDepthMap, clamp(warpedUv + vec2(0.0, 0.006), 0.0, 1.0)).r
             - texture2D(uDepthMap, clamp(warpedUv - vec2(0.0, 0.006), 0.0, 1.0)).r;
    vec3 fakeNorm = normalize(vec3(-dx * 16.0, -dy * 16.0, 1.0));
    float fg = smoothstep(0.08, 0.42, d1);

    // Gentle key-light shift as head turns left/right + subtle crimson left rim glow
    vec3 keyDir = normalize(vec3(-uPointer.x * 0.65 + 0.15, 0.35 + uPointer.y * 0.25, 1.0));
    float keyShade = dot(fakeNorm, keyDir) - dot(fakeNorm, normalize(vec3(0.15, 0.35, 1.0)));
    col += col * keyShade * 0.16 * fg;

    float leftRim = smoothstep(0.15, -0.55, fakeNorm.x) * fg;
    col += vec3(0.85, 0.08, 0.18) * leftRim * (0.06 + max(0.0, -uPointer.x) * 0.08);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

/**
 * Interactive 2.5D depth-map head-turn + pixel-locked eye-tracking + organic blinking
 * rendered smoothly inside the portrait frame via Three.js.
 */
export class PortraitDepthView {
  constructor(container) {
    this.container = container;
    this.isDisposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.blinkStart = performance.now() + 2600;

    this.targetPointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.targetEye = new THREE.Vector2(0, 0);
    this.smoothEye = new THREE.Vector2(0, 0);
    this.targetScroll = 0;
    this.smoothScroll = 0;

    this._initRenderer();
    this._initScene();
    this._bindEvents();
    this.resize();

    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.canvas = this.renderer.domElement;
    this.canvas.className = 'portrait-depth-canvas';
    this.container.prepend(this.canvas);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const texLoader = new THREE.TextureLoader();
    this.colorTex = texLoader.load('/teja-sclera.jpg');
    // Keep raw sRGB values since ShaderMaterial outputs directly to the drawing buffer
    this.colorTex.colorSpace = THREE.NoColorSpace;
    this.colorTex.minFilter = THREE.LinearFilter;
    this.colorTex.magFilter = THREE.LinearFilter;

    this.depthTex = texLoader.load('/teja-depth.png');
    this.depthTex.minFilter = THREE.LinearFilter;
    this.depthTex.magFilter = THREE.LinearFilter;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uColorMap: { value: this.colorTex },
        uDepthMap: { value: this.depthTex },
        uFrameSize: { value: new THREE.Vector2(1, 1) },
        uImageSize: { value: new THREE.Vector2(682, 1024) },
        uPointer: { value: this.smoothPointer },
        uEyeOffset: { value: this.smoothEye },
        uBlink: { value: 0 },
        uScrollY: { value: 0 },
      },
    });

    this.geometry = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.quad);
  }

  setScrollProgress(p) {
    this.targetScroll = p;
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      const rect = this.container.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.44;
      const maxX = Math.max(260, window.innerWidth * 0.52);
      const maxY = Math.max(220, window.innerHeight * 0.48);
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / maxX));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / maxY));

      this.targetPointer.set(nx, ny);
      this.targetEye.set(nx * 10.5, ny * 3.6);
    };

    this._onPointerLeave = () => {
      this.targetPointer.set(0, 0);
      this.targetEye.set(0, 0);
    };

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
  }

  resize() {
    if (this.isDisposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.material.uniforms.uFrameSize.value.set(w, h);
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    // Skip rendering when scrolled completely offscreen
    const rect = this.container.getBoundingClientRect();
    if (rect.bottom < -40 || rect.top > window.innerHeight + 40) return;

    // Smooth silky damping (head trails slightly slower than darting eyes — super lifelike!)
    const headLerp = 1 - Math.exp(-dt * 4.8);
    const eyeLerp = 1 - Math.exp(-dt * 11.5);
    const scrollLerp = 1 - Math.exp(-dt * 6.0);

    this.smoothPointer.lerp(this.targetPointer, headLerp);
    this.smoothEye.lerp(this.targetEye, eyeLerp);
    this.smoothScroll += (this.targetScroll - this.smoothScroll) * scrollLerp;

    // Natural organic blink
    let blink = 0;
    const elapsedBlink = now - this.blinkStart;
    if (elapsedBlink >= 0 && elapsedBlink <= 185) {
      blink = Math.sin((elapsedBlink / 185) * Math.PI);
    } else if (elapsedBlink > 185) {
      this.blinkStart = now + 3800 + Math.random() * 2400;
    }

    this.material.uniforms.uBlink.value = blink;
    this.material.uniforms.uScrollY.value = this.smoothScroll;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerleave', this._onPointerLeave);

    this.colorTex.dispose();
    this.depthTex.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    if (this.canvas.parentElement) this.canvas.parentElement.removeChild(this.canvas);
  }
}
