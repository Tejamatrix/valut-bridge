import * as THREE from 'three';
import {
  fullscreenVertexShader,
  fluidFragmentShader,
  gaussianBlurFragmentShader,
  waterClearFragmentShader,
  waterSimFragmentShader,
  compositeFragmentShader,
} from './shaders/fluidShaders.js';

/**
 * Multi-pass procedural diffused fluid gradient renderer using Three.js.
 * Zero per-frame allocations, separable Gaussian diffusion + controlled bloom,
 * capped DPR for smooth 60 FPS on high-DPI displays.
 */
export class FluidBackground {
  constructor(canvas) {
    this.canvas = canvas;
    this.rafId = null;
    this.isDisposed = false;
    this.lastTime = performance.now();
    this.elapsedTime = 14.0; // Start mid-flow so frame 1 is already richly composed

    // Pre-allocated state vectors (zero GC churn in animation loop)
    this.targetPointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.pointerUv = new THREE.Vector2(0.5, 0.5);
    this.prevPointerUv = new THREE.Vector2(0.5, 0.5);
    this.hasPointerMoved = false;
    this.pointerMovedThisFrame = false;
    this.clickSplash = 0;
    this.diveSplashAmp = 0;
    this.autoDropTimer = 1.6;
    this.autoDropUv = new THREE.Vector2(0.5, 0.5);
    this.targetScroll = 0;
    this.smoothScroll = 0;
    this.targetThemeMix = 0;
    this.smoothThemeMix = 0;
    this.targetDiveSwirl = 0;
    this.smoothDiveSwirl = 0;
    this.resolution = new THREE.Vector2(1, 1);

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this._initRenderer();
    this._initRenderTargets();
    this._initScene();
    this._bindEvents();
    this.resize();
    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    // Use HalfFloatType for silky banding-free bloom only when renderable as FBO
    const gl = this.renderer.getContext();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const canRenderHalfFloat = isWebGL2
      ? !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
      : !!(
          gl.getExtension('OES_texture_half_float') &&
          gl.getExtension('OES_texture_half_float_linear') &&
          gl.getExtension('EXT_color_buffer_half_float')
        );
    this.rtType = canRenderHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  }

  _createRT(w, h) {
    return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: this.rtType,
      depthBuffer: false,
      stencilBuffer: false,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    });
  }

  _initRenderTargets() {
    const rw = Math.floor(this.width * this.dpr);
    const rh = Math.floor(this.height * this.dpr);

    // Base procedural field at 0.7x resolution (already super smooth & soft-focus)
    this.rtBase = this._createRT(rw * 0.7, rh * 0.7);
    // Mid Gaussian blur at 0.4x resolution
    this.rtBlurMidA = this._createRT(rw * 0.4, rh * 0.4);
    this.rtBlurMidB = this._createRT(rw * 0.4, rh * 0.4);
    // Wide atmospheric scatter / bloom at 0.2x resolution
    this.rtBlurWideA = this._createRT(rw * 0.2, rh * 0.2);
    this.rtBlurWideB = this._createRT(rw * 0.2, rh * 0.2);

    // Ping-pong shallow-water heightfield simulation targets (crisp, fast, stable)
    const aspect = this.width / Math.max(this.height, 1);
    this.waterW = Math.min(360, Math.max(160, Math.round(220 * aspect)));
    this.waterH = 220;
    this.rtWaterA = this._createRT(this.waterW, this.waterH);
    this.rtWaterB = this._createRT(this.waterW, this.waterH);
  }

  _initScene() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.geometry = new THREE.PlaneGeometry(2, 2);

    // Pass 1: Procedural domain-warped fluid shader
    this.fluidMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: fluidFragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: this.elapsedTime },
        uScroll: { value: 0 },
        uThemeMix: { value: 0 },
        uDiveSwirl: { value: 0 },
        uResolution: { value: this.resolution },
        uPointer: { value: this.smoothPointer },
        uColorBlack: { value: new THREE.Color('#08060D') },
        uColorMidnight: { value: new THREE.Color('#18002F') },
        uColorViolet: { value: new THREE.Color('#6500FF') },
        uColorNeonPurple: { value: new THREE.Color('#9500FF') },
        uColorMagenta: { value: new THREE.Color('#FF00B8') },
        uColorPink: { value: new THREE.Color('#FF267D') },
        uColorCoral: { value: new THREE.Color('#FF654D') },
        uColorOrange: { value: new THREE.Color('#FF9B62') },
        uRedBlack: { value: new THREE.Color('#020101') },
        uRedMidnight: { value: new THREE.Color('#120103') },
        uRedDeep: { value: new THREE.Color('#3D0208') },
        uRedVelvet: { value: new THREE.Color('#730010') },
        uRedCrimson: { value: new THREE.Color('#B5031E') },
        uRedScarlet: { value: new THREE.Color('#DC0B26') },
        uRedRose: { value: new THREE.Color('#A80A1F') },
        uRedEmber: { value: new THREE.Color('#E8192C') },
      },
    });

    // Pass 2 & 3: Half-res mid Gaussian diffusion (reduced slightly for silky sheen definition)
    this.blurMidHMat = this._createBlurMaterial(new THREE.Vector2(1, 0), 2.1);
    this.blurMidVMat = this._createBlurMaterial(new THREE.Vector2(0, 1), 2.1);

    // Pass 4 & 5: Quarter-res wide atmospheric bloom & light scattering
    this.blurWideHMat = this._createBlurMaterial(new THREE.Vector2(1, 0), 2.95);
    this.blurWideVMat = this._createBlurMaterial(new THREE.Vector2(0, 1), 2.95);

    // Pass 5b: Shallow-water ping-pong wave simulation (Hero page only)
    this.waterClearMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: waterClearFragmentShader,
      depthTest: false,
      depthWrite: false,
    });

    this.waterSimMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: waterSimFragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uWaterPrev: { value: this.rtWaterA.texture },
        uTexelSize: { value: new THREE.Vector2(1 / this.waterW, 1 / this.waterH) },
        uAspect: { value: this.width / Math.max(this.height, 1) },
        uPointerUv: { value: this.pointerUv },
        uPrevPointerUv: { value: this.prevPointerUv },
        uPointerSpeed: { value: 0 },
        uClickSplash: { value: 0 },
        uDamping: { value: 0.978 },
        uAutoDropUv: { value: this.autoDropUv },
        uAutoDropAmp: { value: 0 },
      },
    });

    // Pass 6: Soft-focus composite + optical water refraction/caustics/specular + micro-dither
    this.compositeMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: compositeFragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexBase: { value: this.rtBase.texture },
        uTexBlurMid: { value: this.rtBlurMidB.texture },
        uTexBlurWide: { value: this.rtBlurWideB.texture },
        uTexWater: { value: this.rtWaterB.texture },
        uWaterTexel: { value: new THREE.Vector2(1 / this.waterW, 1 / this.waterH) },
        uColorBlack: { value: new THREE.Color('#08060D') },
        uColorMidnight: { value: new THREE.Color('#18002F') },
        uThemeMix: { value: 0 },
        uDiveSwirl: { value: 0 },
        uTime: { value: this.elapsedTime },
      },
    });

    this.quad = new THREE.Mesh(this.geometry, this.fluidMaterial);
    this.quad.frustumCulled = false;

    this.scene = new THREE.Scene();
    this.scene.add(this.quad);

    this._clearWaterTargets();
  }

  _clearWaterTargets() {
    this.quad.material = this.waterClearMat;
    this.renderer.setRenderTarget(this.rtWaterA);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(this.rtWaterB);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
  }

  _createBlurMaterial(direction, radius) {
    return new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: gaussianBlurFragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexture: { value: null },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uDirection: { value: direction },
        uRadius: { value: radius },
      },
    });
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      const nx = (e.clientX / w) * 2 - 1;
      const ny = -((e.clientY / h) * 2 - 1);
      this.targetPointer.set(nx, ny);

      const u = e.clientX / w;
      const v = 1 - e.clientY / h;
      if (!this.hasPointerMoved) {
        this.prevPointerUv.set(u, v);
        this.hasPointerMoved = true;
      }
      this.pointerUv.set(u, v);
      this.pointerMovedThisFrame = true;
    };
    this._onPointerDown = (e) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      this.pointerUv.set(e.clientX / w, 1 - e.clientY / h);
      this.prevPointerUv.copy(this.pointerUv);
      this.hasPointerMoved = true;
      // Trigger dramatic plunge splash only while on the Hero page
      if (this.smoothThemeMix < 0.55) {
        this.clickSplash = 1.0;
      }
    };
    this._onPointerLeave = () => {
      this.targetPointer.set(0, 0);
      this.hasPointerMoved = false;
    };

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
  }

  setScrollProgress(progress) {
    this.targetScroll = progress;
  }

  setThemeMix(mix) {
    this.targetThemeMix = Math.max(0, Math.min(1, mix));
  }

  setDiveSwirl(val) {
    this.targetDiveSwirl = Math.max(0, Math.min(1, val));
  }

  triggerDiveSplash() {
    if (this.smoothThemeMix < 0.55) {
      this.diveSplashAmp = 0.85;
    }
  }

  resize() {
    if (this.isDisposed) return;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.resolution.set(this.width, this.height);

    const rw = Math.max(1, Math.floor(this.width * this.dpr));
    const rh = Math.max(1, Math.floor(this.height * this.dpr));

    const bw = Math.max(1, Math.floor(rw * 0.7));
    const bh = Math.max(1, Math.floor(rh * 0.7));
    const mw = Math.max(1, Math.floor(rw * 0.4));
    const mh = Math.max(1, Math.floor(rh * 0.4));
    const ww = Math.max(1, Math.floor(rw * 0.2));
    const wh = Math.max(1, Math.floor(rh * 0.2));

    this.rtBase.setSize(bw, bh);
    this.rtBlurMidA.setSize(mw, mh);
    this.rtBlurMidB.setSize(mw, mh);
    this.rtBlurWideA.setSize(ww, wh);
    this.rtBlurWideB.setSize(ww, wh);

    this.blurMidHMat.uniforms.uTexelSize.value.set(1 / mw, 1 / mh);
    this.blurMidVMat.uniforms.uTexelSize.value.set(1 / mw, 1 / mh);
    this.blurWideHMat.uniforms.uTexelSize.value.set(1 / ww, 1 / wh);
    this.blurWideVMat.uniforms.uTexelSize.value.set(1 / ww, 1 / wh);

    const aspect = this.width / Math.max(this.height, 1);
    this.waterW = Math.min(360, Math.max(160, Math.round(220 * aspect)));
    this.waterH = 220;
    this.rtWaterA.setSize(this.waterW, this.waterH);
    this.rtWaterB.setSize(this.waterW, this.waterH);
    this.waterSimMat.uniforms.uTexelSize.value.set(1 / this.waterW, 1 / this.waterH);
    this.waterSimMat.uniforms.uAspect.value = aspect;
    this.compositeMaterial.uniforms.uWaterTexel.value.set(1 / this.waterW, 1 / this.waterH);
    this._clearWaterTargets();
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    // Clamped delta time for stable cinematic pacing
    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    // Very subtle breathing speed modulation
    this.elapsedTime += dt * (0.95 + Math.sin(this.elapsedTime * 0.07) * 0.12);

    // Frame-rate independent smooth damping (zero allocations)
    const pointerLerp = 1 - Math.exp(-dt * 2.2);
    this.smoothPointer.lerp(this.targetPointer, pointerLerp);

    const scrollLerp = 1 - Math.exp(-dt * 3.5);
    this.smoothScroll += (this.targetScroll - this.smoothScroll) * scrollLerp;
    this.smoothThemeMix += (this.targetThemeMix - this.smoothThemeMix) * scrollLerp;
    this.smoothDiveSwirl += (this.targetDiveSwirl - this.smoothDiveSwirl) * scrollLerp;

    // Pass 1: Fluid field -> rtBase
    this.fluidMaterial.uniforms.uTime.value = this.elapsedTime;
    this.fluidMaterial.uniforms.uScroll.value = this.smoothScroll;
    this.fluidMaterial.uniforms.uThemeMix.value = this.smoothThemeMix;
    this.fluidMaterial.uniforms.uDiveSwirl.value = this.smoothDiveSwirl;
    this.quad.material = this.fluidMaterial;
    this.renderer.setRenderTarget(this.rtBase);
    this.renderer.render(this.scene, this.camera);

    // Pass 2: Mid Gaussian H -> rtBlurMidA
    this.blurMidHMat.uniforms.uTexture.value = this.rtBase.texture;
    this.quad.material = this.blurMidHMat;
    this.renderer.setRenderTarget(this.rtBlurMidA);
    this.renderer.render(this.scene, this.camera);

    // Pass 3: Mid Gaussian V -> rtBlurMidB
    this.blurMidVMat.uniforms.uTexture.value = this.rtBlurMidA.texture;
    this.quad.material = this.blurMidVMat;
    this.renderer.setRenderTarget(this.rtBlurMidB);
    this.renderer.render(this.scene, this.camera);

    // Pass 4: Wide Atmospheric Bloom H -> rtBlurWideA
    this.blurWideHMat.uniforms.uTexture.value = this.rtBlurMidB.texture;
    this.quad.material = this.blurWideHMat;
    this.renderer.setRenderTarget(this.rtBlurWideA);
    this.renderer.render(this.scene, this.camera);

    // Pass 5: Wide Atmospheric Bloom V -> rtBlurWideB
    this.blurWideVMat.uniforms.uTexture.value = this.rtBlurWideA.texture;
    this.quad.material = this.blurWideVMat;
    this.renderer.setRenderTarget(this.rtBlurWideB);
    this.renderer.render(this.scene, this.camera);

    // Step shallow-water ping-pong wave simulation while on the Hero page
    if (this.smoothThemeMix < 0.72) {
      const dx = this.pointerUv.x - this.prevPointerUv.x;
      const dy = this.pointerUv.y - this.prevPointerUv.y;
      let speed = this.pointerMovedThisFrame ? Math.hypot(dx, dy) : 0;
      // If pointer jumped abruptly (e.g. click teleport / window refocus), spawn a clean droplet instead of a line
      if (speed > 0.24) {
        this.prevPointerUv.copy(this.pointerUv);
        speed = 0.02;
      }

      // Subtle ambient droplet ripple every ~2.6–4.8s (or one-shot center splash when diving into water)
      let autoDropAmp = 0;
      if (this.diveSplashAmp > 0.001) {
        this.autoDropUv.set(0.5, 0.5);
        autoDropAmp = this.diveSplashAmp;
        this.diveSplashAmp = 0;
      } else {
        this.autoDropTimer -= dt;
        if (this.autoDropTimer <= 0) {
          this.autoDropUv.set(0.18 + Math.random() * 0.64, 0.18 + Math.random() * 0.64);
          autoDropAmp = 0.28 + Math.random() * 0.18;
          this.autoDropTimer = 2.6 + Math.random() * 2.2;
        }
      }

      this.waterSimMat.uniforms.uWaterPrev.value = this.rtWaterA.texture;
      this.waterSimMat.uniforms.uPointerSpeed.value = speed;
      this.waterSimMat.uniforms.uClickSplash.value = this.clickSplash;
      this.waterSimMat.uniforms.uAutoDropAmp.value = autoDropAmp;
      this.quad.material = this.waterSimMat;
      this.renderer.setRenderTarget(this.rtWaterB);
      this.renderer.render(this.scene, this.camera);

      // Ping-pong swap (zero allocations!)
      const tmp = this.rtWaterA;
      this.rtWaterA = this.rtWaterB;
      this.rtWaterB = tmp;

      // Advance previous pointer UV & decay one-shot click splash
      this.prevPointerUv.copy(this.pointerUv);
      this.pointerMovedThisFrame = false;
      this.clickSplash = 0;
    }

    // Pass 6: Final diffused composite + water refraction/caustics/specular -> screen
    this.compositeMaterial.uniforms.uTexWater.value = this.rtWaterA.texture;
    this.compositeMaterial.uniforms.uTime.value = this.elapsedTime;
    this.compositeMaterial.uniforms.uThemeMix.value = this.smoothThemeMix;
    this.compositeMaterial.uniforms.uDiveSwirl.value = this.smoothDiveSwirl;
    this.quad.material = this.compositeMaterial;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerleave', this._onPointerLeave);

    this.geometry.dispose();
    this.fluidMaterial.dispose();
    this.blurMidHMat.dispose();
    this.blurMidVMat.dispose();
    this.blurWideHMat.dispose();
    this.blurWideVMat.dispose();
    this.waterClearMat.dispose();
    this.waterSimMat.dispose();
    this.compositeMaterial.dispose();

    this.rtBase.dispose();
    this.rtBlurMidA.dispose();
    this.rtBlurMidB.dispose();
    this.rtBlurWideA.dispose();
    this.rtBlurWideB.dispose();
    this.rtWaterA.dispose();
    this.rtWaterB.dispose();

    this.renderer.dispose();
  }
}
