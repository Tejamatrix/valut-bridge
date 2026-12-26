import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Cinematic pitch-black studio scene starring "Tom" (ultra-realistic ceramic +
 * dark-titanium + OLED glass robot) and an interactive 3D Charging Station Dock.
 *
 * Interactions:
 * - Move cursor: Tom turns, looks, and waddles smoothly toward your pointer.
 * - Drag the glowing charging plug onto Tom (or click the charging dock/plug):
 *   The live curved 3D cable snaps into Tom's chest power port! A shockwave ring
 *   and rising emerald sparks burst out, Tom's visor turns into ecstatic ^ ^ happy
 *   eyes with a wide grin & battery 100% readout, Tom jumps joyfully in place,
 *   and the cinematic "Scroll down" cue reveals!
 * - Click Tom directly (while disconnected): Tom cries with sad watery eyes,
 *   pouring visor tear streams, quivering frown, and bouncing 3D teardrops.
 */
export class TomWorldScene {
  constructor(canvas, hintEl, chargedCueEl, hudEl, dotEl, hiBubbleEl) {
    this.canvas = canvas;
    this.hintEl = hintEl;
    this.chargedCueEl = chargedCueEl;
    this.hudEl = hudEl;
    this.dotEl = dotEl;
    this.hiBubbleEl = hiBubbleEl;

    this.isDisposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 0;

    // Visibility / sky-drop entrance choreography
    this.activeFromPortal = false;
    this.hasEntered = false;
    this.enterTime = 0;
    this.hiShown = false;
    this.hiHidden = false;
    this.landShockPlayed = false;
    this.visibleOnScreen = false;

    // Pointer & walk physics
    this.pointerNdc = new THREE.Vector2(0, 0);
    this.pointerActive = false;
    this.targetPos = new THREE.Vector2(-0.35, 0); // Starts slightly left-center beside charger
    this.robotPos = new THREE.Vector2(-0.35, 0);
    this.robotVel = new THREE.Vector2(0, 0);
    this.facingYaw = 0;
    this.walkPhase = 0;
    this.walkBlend = 0;

    // Charging dock & drag-cable state
    this.dockPos = new THREE.Vector3(2.45, 0, 0.05);
    this.plugRestPos = new THREE.Vector3(1.88, 0.62, 0.32);
    this.plugPos = this.plugRestPos.clone();
    this.plugVel = new THREE.Vector3();
    this.isDraggingPlug = false;
    this.isCharging = false;
    this.chargeBlend = 0;
    this.chargeFlash = 0;
    this.chargeBurstTime = 0;
    this.sparkAccum = 0;
    this.jumpPhase = 0;
    this.plugSnapOffset = new THREE.Vector3(0.42, 0.85, 0.16);
    this.dockHovered = false;
    this.plugHovered = false;

    // Emotional states
    this.isHovered = false;
    this.cryTimer = 0;
    this.cryDuration = 5.0;
    this.cryIntensity = 0;
    this.blinkTimer = 2.4;
    this.blinkAmt = 0;
    this.eyeLook = new THREE.Vector2(0, 0);
    this.tearSpawnAccum = 0;
    this.teardrops = [];
    this.sparks = [];

    // Reused math helpers (zero per-frame GC allocations)
    this.raycaster = new THREE.Raycaster();
    this.hitTargets = [];
    this.plugHitTargets = [];
    this.dockHitTargets = [];
    this.worldMouse = new THREE.Vector3();
    this.zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.32);
    this.tmpA = new THREE.Vector3();
    this.tmpB = new THREE.Vector3();
    this.tmpC = new THREE.Vector3();
    this.tmpD = new THREE.Vector3();
    this.cablePts = [];

    this._initRenderer();
    this._initScene();
    this._initEnvironment();
    this._initLights();
    this._initStage();
    this._initFaceCanvas();
    this._buildTom();
    this._buildChargingDock();
    this._initParticlesAndFX();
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
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x010103);
    this.scene.fog = new THREE.FogExp2(0x010103, 0.048);

    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 60);
    this.camera.position.set(0.35, 1.98, 10.65);
    this.camera.lookAt(0.28, 1.88, 0);
  }

  /**
   * Procedural dark-studio softbox environment map via PMREMGenerator.
   * Gives Tom's ceramic shell, glass visor, and anodized titanium joints true
   * high-contrast studio strip reflections against pitch black!
   */
  _initEnvironment() {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x030306);

    const addPanel = (w, h, x, y, z, rx, ry, color, intensity) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      envScene.add(m);
    };

    // Main soft overhead key strip
    addPanel(10, 4.5, -2.5, 7.5, 2.0, Math.PI * 0.44, 0, 0xffffff, 2.4);
    // Crisp left rim strip
    addPanel(1.6, 8, -7.2, 2.0, 1.2, 0, Math.PI * 0.45, 0xdcf4ff, 2.6);
    // Soft warm-white right accent strip
    addPanel(2.0, 7, 7.0, 2.4, 2.2, 0, -Math.PI * 0.45, 0xffeef8, 1.9);
    // Subtle rear halo strip
    addPanel(12, 1.4, 0, 4.6, -6.5, 0, 0, 0x9ceaff, 1.8);
    // Faint dark floor bounce
    addPanel(16, 16, 0, -4.5, 0, -Math.PI * 0.5, 0, 0x101822, 0.9);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
  }

  _initLights() {
    // Low moody ambient so pitch black shadows stay rich and cinematic
    const hemi = new THREE.HemisphereLight(0xc2e4ff, 0x0a0912, 0.45);
    this.scene.add(hemi);

    // Sculptural overhead-left studio key light
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(-4.2, 7.2, 5.2);
    this.scene.add(keyLight);

    // Subtle cool rim separating glossy white robot from pure pitch black
    const rimLeft = new THREE.DirectionalLight(0x88dcff, 1.35);
    rimLeft.position.set(-5.8, 3.6, -4.5);
    this.scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0xf6dcff, 0.85);
    rimRight.position.set(5.6, 3.2, -3.5);
    this.scene.add(rimRight);

    // Dynamic accent glow from Tom's neck/belly/charge aura
    this.tomGlowLight = new THREE.PointLight(0x4bf4ff, 0.72, 5.2, 1.8);
    this.tomGlowLight.position.set(0, 1.15, 0.85);
    this.scene.add(this.tomGlowLight);

    // Warm emerald-cyan light pool radiating from the charging dock
    this.dockGlowLight = new THREE.PointLight(0x52ffbc, 1.25, 6.2, 1.7);
    this.dockGlowLight.position.set(this.dockPos.x - 0.15, 1.25, 0.45);
    this.scene.add(this.dockGlowLight);
  }

  _initStage() {
    // Subtle obsidian studio backdrop glow directly behind Tom (99% pure pitch black!)
    const bgGeo = new THREE.PlaneGeometry(42, 24);
    this.bgMat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uCharge: { value: 0 },
        uCry: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uCharge;
        uniform float uCry;

        void main() {
          vec2 c = vUv - vec2(0.49, 0.48);
          float d = length(c * vec2(1.1, 1.55));
          // Pure black studio with whisper-soft cinematic charcoal rim pool
          vec3 base = vec3(0.004, 0.004, 0.008);
          float pool = exp(-d * d * 8.2);
          vec3 idleTint = vec3(0.022, 0.030, 0.044);
          vec3 chargeTint = vec3(0.015, 0.095, 0.072);
          vec3 cryTint = vec3(0.014, 0.036, 0.075);

          vec3 tint = mix(idleTint, chargeTint, uCharge);
          tint = mix(tint, cryTint, uCry * 0.7);
          vec3 col = base + tint * pool;

          // Subtle volumetric light cone descending from top-center overhead studio spot
          float beam = exp(-abs(vUv.x - 0.49) * (9.5 - vUv.y * 4.5)) * smoothstep(0.18, 1.0, vUv.y);
          col += mix(vec3(0.035, 0.042, 0.056), vec3(0.03, 0.14, 0.10), uCharge) * beam * 0.52;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const bgMesh = new THREE.Mesh(bgGeo, this.bgMat);
    bgMesh.position.set(0.2, 2.2, -9.5);
    this.scene.add(bgMesh);

    // Sleek dark obsidian reflective studio floor fading seamlessly into pitch black
    const floorAlpha = document.createElement('canvas');
    floorAlpha.width = 256;
    floorAlpha.height = 256;
    const fctx = floorAlpha.getContext('2d');
    const fg = fctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    fg.addColorStop(0, 'rgba(255,255,255,0.95)');
    fg.addColorStop(0.5, 'rgba(255,255,255,0.38)');
    fg.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 256, 256);
    this.floorAlphaTex = new THREE.CanvasTexture(floorAlpha);

    const floorGeo = new THREE.PlaneGeometry(28, 20);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050608,
      roughness: 0.24,
      metalness: 0.58,
      transparent: true,
      alphaMap: this.floorAlphaTex,
      opacity: 0.92,
      depthWrite: false,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0.3, 0, 0);
    this.scene.add(floor);

    // Grounded contact shadow disc tracking directly under Tom
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 128;
    shCanvas.height = 128;
    const sctx = shCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 4, 64, 64, 58);
    sg.addColorStop(0, 'rgba(0,0,0,0.95)');
    sg.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    this.shadowTex = new THREE.CanvasTexture(shCanvas);

    const shadowGeo = new THREE.PlaneGeometry(2.3, 1.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.008;
    this.scene.add(this.shadowDisc);

    // Soft glowing floor pool under Tom that intensifies in emerald-cyan when charged!
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 128;
    poolCanvas.height = 128;
    const pctx = poolCanvas.getContext('2d');
    const pg = pctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    pg.addColorStop(0, 'rgba(90, 255, 195, 0.72)');
    pg.addColorStop(0.45, 'rgba(65, 225, 255, 0.24)');
    pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 128, 128);
    this.poolTex = new THREE.CanvasTexture(poolCanvas);

    const poolGeo = new THREE.PlaneGeometry(3.8, 2.5);
    this.poolMat = new THREE.MeshBasicMaterial({
      map: this.poolTex,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tomPool = new THREE.Mesh(poolGeo, this.poolMat);
    this.tomPool.rotation.x = -Math.PI / 2;
    this.tomPool.position.y = 0.01;
    this.scene.add(this.tomPool);

    // Expanding shockwave energy ring on charge connect!
    const shockGeo = new THREE.RingGeometry(0.48, 0.62, 64);
    this.shockMat = new THREE.MeshBasicMaterial({
      color: 0x6dffbe,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shockRing = new THREE.Mesh(shockGeo, this.shockMat);
    this.shockRing.rotation.x = -Math.PI / 2;
    this.shockRing.position.y = 0.025;
    this.scene.add(this.shockRing);
  }

  _initFaceCanvas() {
    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 512;
    this.faceCanvas.height = 384;
    this.faceCtx = this.faceCanvas.getContext('2d');

    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.faceTex.anisotropy = 4;
    this._drawFace(0);
  }

  _roundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _drawFace(t) {
    const ctx = this.faceCtx;
    const W = 512;
    const H = 384;

    ctx.clearRect(0, 0, W, H);
    this._roundedRectPath(ctx, 10, 10, W - 20, H - 20, 88);
    ctx.save();
    ctx.clip();

    // Deep pitch-OLED visor background
    const screenGrad = ctx.createRadialGradient(W * 0.5, H * 0.34, 14, W * 0.5, H * 0.52, W * 0.62);
    if (this.chargeBlend > 0.2) {
      screenGrad.addColorStop(0, '#10292a');
      screenGrad.addColorStop(0.55, '#050f14');
      screenGrad.addColorStop(1, '#020406');
    } else {
      screenGrad.addColorStop(0, '#141226');
      screenGrad.addColorStop(0.55, '#070612');
      screenGrad.addColorStop(1, '#020206');
    }
    ctx.fillStyle = screenGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle OLED pixel-grid realism texture sheen
    ctx.fillStyle = 'rgba(255,255,255,0.015)';
    for (let y = 12; y < H - 12; y += 8) {
      ctx.fillRect(10, y, W - 20, 1);
    }

    const sobX = this.cryIntensity > 0.01 ? Math.sin(t * 28.0) * 3.2 * this.cryIntensity : 0;
    const sobY = this.cryIntensity > 0.01 ? Math.abs(Math.sin(t * 14.0)) * 4.5 * this.cryIntensity : 0;
    const ox = this.eyeLook.x * 26 + sobX;
    const oy = this.eyeLook.y * 16 + sobY;

    const leftEyeX = 162 + ox;
    const rightEyeX = 350 + ox;
    const eyeY = 202 + oy;

    const cry = this.cryIntensity;
    const happy = this.chargeBlend;
    const blinkScale = Math.max(0.08, 1 - this.blinkAmt);

    // Glowing pink blush cheeks (brighter & rosier when happily charged!)
    const drawBlush = (bx, by) => {
      const r = 15 + happy * 4;
      const grad = ctx.createRadialGradient(bx, by, 2, bx, by, 38);
      grad.addColorStop(0, happy > 0.3 ? 'rgba(255, 130, 212, 0.98)' : 'rgba(246, 138, 255, 0.95)');
      grad.addColorStop(0.55, 'rgba(220, 92, 255, 0.42)');
      grad.addColorStop(1, 'rgba(220, 92, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, 26 + happy * 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = happy > 0.3 ? 'rgba(255, 175, 228, 0.98)' : 'rgba(248, 165, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawBlush(leftEyeX - 78, eyeY + 26);
    drawBlush(rightEyeX + 78, eyeY + 26);

    if (happy > 0.35) {
      // ECSTATIC HAPPY ^ ^ EYES + BIG GRIN + 100% BATTERY ICON!
      const drawHappyEye = (ex) => {
        ctx.save();
        ctx.translate(ex, eyeY + 10);
        ctx.strokeStyle = '#68ffbf';
        ctx.lineWidth = 17;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#46ffaa';
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.arc(0, 12, 38, Math.PI * 1.12, Math.PI * 1.88, false);
        ctx.stroke();

        // Tiny twinkling star sparkle beside eye
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#e8fff6';
        const sp = 1 + Math.sin(t * 9 + ex) * 0.25;
        ctx.translate(32, -32);
        ctx.scale(sp, sp);
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(3, -3);
        ctx.lineTo(10, 0);
        ctx.lineTo(3, 3);
        ctx.lineTo(0, 10);
        ctx.lineTo(-3, 3);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-3, -3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawHappyEye(leftEyeX);
      drawHappyEye(rightEyeX);

      // Big beaming happy open D-smile!
      ctx.save();
      ctx.translate(W * 0.5 + ox * 0.75, eyeY + 16);
      ctx.shadowColor = '#46ffaa';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#7dffcb';
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Tiny sleek glowing "⚡ 100%" battery icon at top-right of visor
      ctx.save();
      ctx.translate(W - 92, 52);
      ctx.strokeStyle = 'rgba(110, 255, 198, 0.9)';
      ctx.lineWidth = 3;
      this._roundedRectPath(ctx, 0, 0, 42, 20, 5);
      ctx.stroke();
      ctx.fillStyle = '#6dffbe';
      ctx.fillRect(4, 4, 34, 12);
      ctx.fillRect(43, 6, 4, 8);
      ctx.restore();
    } else if (cry > 0.22) {
      // Crying tear streams pouring down both sides of visor
      const drawTearStream = (ex, side) => {
        const sg = ctx.createLinearGradient(ex, eyeY + 12, ex + side * 8, H - 10);
        sg.addColorStop(0, 'rgba(130, 232, 255, 0.94)');
        sg.addColorStop(0.55, 'rgba(72, 188, 255, 0.75)');
        sg.addColorStop(1, 'rgba(72, 188, 255, 0.08)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        const w = 18 + Math.sin(t * 16 + side) * 3;
        ctx.moveTo(ex - w * 0.55, eyeY + 18);
        ctx.quadraticCurveTo(ex + side * (10 + Math.sin(t * 12) * 5), eyeY + 86, ex + side * 14 - w * 0.7, H);
        ctx.lineTo(ex + side * 14 + w * 0.7, H);
        ctx.quadraticCurveTo(ex + side * (14 + Math.cos(t * 12) * 5), eyeY + 82, ex + w * 0.55, eyeY + 18);
        ctx.closePath();
        ctx.fill();

        for (let k = 0; k < 2; k++) {
          const dropPhase = (t * 2.1 + k * 0.5 + (side > 0 ? 0.25 : 0)) % 1;
          ctx.fillStyle = `rgba(215, 250, 255, ${(1 - dropPhase) * 0.95})`;
          ctx.beginPath();
          ctx.ellipse(ex + side * (4 + dropPhase * 10), eyeY + 26 + dropPhase * 150, 6.5, 11, side * 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawTearStream(leftEyeX, -1);
      drawTearStream(rightEyeX, 1);

      const drawSadEye = (ex, side) => {
        ctx.save();
        ctx.translate(ex, eyeY + 4);
        ctx.strokeStyle = '#5ce4ff';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#4de2ff';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(0, 12, 34, Math.PI * 1.12, Math.PI * 1.88, false);
        ctx.stroke();

        ctx.fillStyle = 'rgba(130, 236, 255, 0.92)';
        ctx.beginPath();
        ctx.ellipse(0, 10 + Math.sin(t * 22 + side) * 1.8, 28, 12, side * 0.08, 0, Math.PI);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.arc(-side * 8, 6, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawSadEye(leftEyeX, -1);
      drawSadEye(rightEyeX, 1);

      ctx.save();
      ctx.translate(W * 0.5 + ox * 0.72, eyeY + 46);
      ctx.strokeStyle = '#6ce8ff';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#4de2ff';
      ctx.shadowBlur = 18;
      const wobble = Math.sin(t * 24) * 3.5;
      ctx.beginPath();
      ctx.moveTo(-26, 14 + wobble * 0.4);
      ctx.quadraticCurveTo(0, -14 - wobble, 26, 14 - wobble * 0.4);
      ctx.stroke();
      ctx.restore();
    } else {
      // Exact glowing ring eyes from uploaded reference image
      const makeEyeGrad = () => {
        const g = ctx.createLinearGradient(0, -42, 0, 42);
        g.addColorStop(0, '#72ffb6');
        g.addColorStop(0.48, '#4be4ff');
        g.addColorStop(1, '#3fa2ff');
        return g;
      };
      const drawRingEye = (ex) => {
        ctx.save();
        ctx.translate(ex, eyeY);
        ctx.scale(1, blinkScale);
        ctx.shadowColor = '#4be4ff';
        ctx.shadowBlur = 26;
        ctx.strokeStyle = makeEyeGrad();
        ctx.lineWidth = 14.5;
        ctx.beginPath();
        ctx.arc(0, 0, 39, 0, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(220, 255, 250, 0.28)';
        ctx.beginPath();
        ctx.arc(-14, -14, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawRingEye(leftEyeX);
      drawRingEye(rightEyeX);

      // Cute tiny glowing U-smile
      ctx.save();
      ctx.translate(W * 0.5 + ox * 0.85, eyeY + 12);
      ctx.strokeStyle = '#5ee8ff';
      ctx.lineWidth = 10.5;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#4be4ff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, 21, Math.PI * 0.08, Math.PI * 0.92, false);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle glass curved specular streak across upper-left visor corner
    ctx.shadowBlur = 0;
    const gSpec = ctx.createLinearGradient(16, 12, W * 0.55, H * 0.45);
    gSpec.addColorStop(0, 'rgba(255,255,255,0.16)');
    gSpec.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    gSpec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gSpec;
    ctx.fillRect(10, 10, W - 20, H * 0.45);

    this._roundedRectPath(ctx, 10, 10, W - 20, H - 20, 88);
    ctx.strokeStyle = happy > 0.3 ? 'rgba(110,255,198,0.34)' : 'rgba(160,200,255,0.22)';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.restore();
    this.faceTex.needsUpdate = true;
  }

  _buildTom() {
    // High-realism ceramic clearcoat white + dark anodized titanium inner hardware
    this.whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f5f8,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.25,
    });

    this.whiteSoftMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6e8ee,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.15,
    });

    this.titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e26,
      roughness: 0.32,
      metalness: 0.85,
      envMapIntensity: 1.4,
    });

    this.cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x92fcff,
      emissive: 0x46f0ff,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.0,
    });

    this.tomRoot = new THREE.Group();
    this.scene.add(this.tomRoot);

    this.tomRig = new THREE.Group();
    this.tomRoot.add(this.tomRig);

    // ---------------------------------------------------------
    // LEGS (ceramic capsules + titanium hip sockets + glowing rings)
    // ---------------------------------------------------------
    const legGeo = new THREE.CapsuleGeometry(0.145, 0.22, 16, 28);
    const jointGeo = new THREE.SphereGeometry(0.115, 20, 16);
    const legRingGeo = new THREE.TorusGeometry(0.144, 0.012, 12, 32);

    const makeLeg = (x) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.48, 0);

      const socket = new THREE.Mesh(jointGeo, this.titaniumMat);
      socket.position.set(0, -0.02, 0);
      pivot.add(socket);

      const mesh = new THREE.Mesh(legGeo, this.whiteMat);
      mesh.position.set(0, -0.22, 0);
      mesh.scale.set(1.0, 1.0, 1.08);
      pivot.add(mesh);

      const hipRing = new THREE.Mesh(legRingGeo, this.cyanGlowMat);
      hipRing.rotation.x = Math.PI / 2 + 0.16;
      hipRing.position.set(0, -0.1, 0);
      pivot.add(hipRing);

      const ankleRing = new THREE.Mesh(legRingGeo, this.cyanGlowMat);
      ankleRing.rotation.x = Math.PI / 2;
      ankleRing.scale.setScalar(0.95);
      ankleRing.position.set(0, -0.32, 0);
      pivot.add(ankleRing);

      this.hitTargets.push(mesh);
      return pivot;
    };
    this.leftLegPivot = makeLeg(-0.185);
    this.rightLegPivot = makeLeg(0.185);
    this.tomRig.add(this.leftLegPivot, this.rightLegPivot);

    // ---------------------------------------------------------
    // TORSO (ceramic pear body + titanium charging port + wavy seam)
    // ---------------------------------------------------------
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.45, 0);
    this.tomRig.add(this.torsoGroup);

    const torsoPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.28, 0.02),
      new THREE.Vector2(0.39, 0.14),
      new THREE.Vector2(0.425, 0.34),
      new THREE.Vector2(0.405, 0.54),
      new THREE.Vector2(0.335, 0.69),
      new THREE.Vector2(0.26, 0.76),
      new THREE.Vector2(0.0, 0.78),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 48), this.whiteMat);
    torsoMesh.scale.set(1.06, 1.0, 0.92);
    this.torsoGroup.add(torsoMesh);
    this.hitTargets.push(torsoMesh);

    // Cute wavy glowing cyan belly seam
    const wavePts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const frontCenter = Math.cos(a);
      const yOff = 0.36 + Math.pow(Math.max(0, frontCenter), 2.2) * 0.065 - Math.sin(a * 2.0) * 0.012;
      wavePts.push(new THREE.Vector3(Math.sin(a) * (0.428 * 1.06 + 0.005), yOff, Math.cos(a) * (0.428 * 0.92 + 0.005)));
    }
    const waveGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wavePts, true), 84, 0.012, 8, true);
    this.torsoGroup.add(new THREE.Mesh(waveGeo, this.cyanGlowMat));

    // Metallic titanium charging socket port on Tom's right side facing the dock!
    const portGroup = new THREE.Group();
    portGroup.position.set(0.435, 0.40, 0.15);
    portGroup.rotation.y = Math.PI * 0.42;
    const portCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.06, 24), this.titaniumMat);
    portCollar.rotation.x = Math.PI / 2;
    portGroup.add(portCollar);
    this.portRingMesh = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 10, 24), this.cyanGlowMat);
    this.portRingMesh.position.z = 0.032;
    portGroup.add(this.portRingMesh);
    const portInner = new THREE.Mesh(new THREE.CircleGeometry(0.056, 20), new THREE.MeshBasicMaterial({ color: 0x05080f }));
    portInner.position.z = 0.033;
    portGroup.add(portInner);
    this.torsoGroup.add(portGroup);
    this.portGroup = portGroup;

    // Dark titanium neck collar gasket + glowing cyan core ring
    const neckGasket = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.315, 0.055, 36), this.titaniumMat);
    neckGasket.position.set(0, 0.74, 0);
    this.torsoGroup.add(neckGasket);
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.285, 0.115, 36), this.cyanGlowMat);
    neckMesh.position.set(0, 0.80, 0);
    this.torsoGroup.add(neckMesh);

    // ---------------------------------------------------------
    // ARMS (ceramic capsules + titanium shoulder ball joints)
    // ---------------------------------------------------------
    const armGeo = new THREE.CapsuleGeometry(0.125, 0.38, 14, 24);
    const armRingGeo = new THREE.TorusGeometry(0.124, 0.011, 10, 28);
    const shoulderBallGeo = new THREE.SphereGeometry(0.105, 20, 16);

    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.43, 0.62, 0.02);

      const ball = new THREE.Mesh(shoulderBallGeo, this.titaniumMat);
      pivot.add(ball);

      const mesh = new THREE.Mesh(armGeo, this.whiteMat);
      mesh.rotation.z = side * (Math.PI * 0.5);
      mesh.position.set(side * 0.24, 0, 0);
      pivot.add(mesh);

      const shoulderRing = new THREE.Mesh(armRingGeo, this.cyanGlowMat);
      shoulderRing.rotation.y = Math.PI / 2;
      shoulderRing.position.set(side * 0.09, 0, 0);
      pivot.add(shoulderRing);

      const wristRing = new THREE.Mesh(armRingGeo, this.cyanGlowMat);
      wristRing.rotation.y = Math.PI / 2;
      wristRing.scale.setScalar(0.92);
      wristRing.position.set(side * 0.31, 0, 0);
      pivot.add(wristRing);

      this.hitTargets.push(mesh);
      return pivot;
    };
    this.waveArmPivot = makeArm(-1);
    this.otherArmPivot = makeArm(1);
    this.torsoGroup.add(this.waveArmPivot, this.otherArmPivot);

    // ---------------------------------------------------------
    // HEAD (oversized glossy ceramic rounded-squircle + OLED glass visor)
    // ---------------------------------------------------------
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.66, 0.04);
    this.torsoGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(new RoundedBoxGeometry(2.18, 1.66, 1.38, 12, 0.52), this.whiteMat);
    this.headGroup.add(headMesh);
    this.hitTargets.push(headMesh);

    // Dark anodized bezel ring recessed around visor
    const bezelMesh = new THREE.Mesh(
      new RoundedBoxGeometry(1.46, 1.06, 0.14, 8, 0.27),
      this.titaniumMat
    );
    bezelMesh.position.set(0, -0.02, 0.625);
    this.headGroup.add(bezelMesh);

    // Live OLED display face
    const faceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.99),
      new THREE.MeshBasicMaterial({ map: this.faceTex, transparent: true })
    );
    faceMesh.position.set(0, -0.02, 0.699);
    this.headGroup.add(faceMesh);
    this.hitTargets.push(faceMesh);

    // Real subtle outer glass lens sheen over the OLED visor
    const glassCover = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.99),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.04,
        metalness: 0.0,
        transparent: true,
        opacity: 0.09,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        depthWrite: false,
      })
    );
    glassCover.position.set(0, -0.02, 0.706);
    this.headGroup.add(glassCover);

    // Ear cups + titanium inner seam rings + twin sleek antennas
    const earGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.22, 40);
    const earRingGeo = new THREE.TorusGeometry(0.415, 0.018, 12, 40);
    const earCapGeo = new THREE.SphereGeometry(0.41, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const antPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.075, 0.02),
      new THREE.Vector2(0.055, 0.36),
      new THREE.Vector2(0.024, 0.72),
      new THREE.Vector2(0.0, 0.76),
    ];
    const antGeo = new THREE.LatheGeometry(antPts, 24);
    const antGlowGeo = new THREE.BoxGeometry(0.032, 0.25, 0.078);

    const makeEar = (side) => {
      const ear = new THREE.Group();
      ear.position.set(side * 1.06, -0.02, -0.02);

      const trim = new THREE.Mesh(earRingGeo, this.titaniumMat);
      trim.rotation.y = Math.PI / 2;
      trim.position.set(-side * 0.06, 0, 0);
      ear.add(trim);

      const cup = new THREE.Mesh(earGeo, this.whiteSoftMat);
      cup.rotation.z = side * Math.PI * 0.5;
      ear.add(cup);

      const cap = new THREE.Mesh(earCapGeo, this.whiteMat);
      cap.rotation.z = -side * Math.PI * 0.5;
      cap.scale.set(1, 0.38, 1);
      cap.position.set(side * 0.1, 0, 0);
      ear.add(cap);

      const ant = new THREE.Group();
      ant.position.set(side * 0.02, 0.26, -0.02);
      ant.rotation.z = -side * 0.10;
      const fin = new THREE.Mesh(antGeo, this.whiteMat);
      fin.scale.set(0.68, 1.0, 1.35);
      ant.add(fin);

      const glowStrip = new THREE.Mesh(antGlowGeo, this.cyanGlowMat);
      glowStrip.position.set(-side * 0.026, 0.2, 0);
      ant.add(glowStrip);

      ear.add(ant);
      this.hitTargets.push(cup);
      return ear;
    };
    this.headGroup.add(makeEar(-1), makeEar(1));

    // Generous invisible click sphere
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.position.set(0, 1.48, 0.1);
    this.tomRig.add(hitSphere);
    this.hitTargets.push(hitSphere);

    this.tomRoot.scale.setScalar(0.01);
  }

  /**
   * Sculptural matte-titanium 3D Charging Dock + interactive draggable magnetic plug + dynamic cable!
   */
  _buildChargingDock() {
    this.dockGroup = new THREE.Group();
    this.dockGroup.position.copy(this.dockPos);
    this.scene.add(this.dockGroup);

    // Anodized base pad
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(1.08, 0.12, 0.92, 6, 0.05),
      this.titaniumMat
    );
    baseMesh.position.y = 0.06;
    this.dockGroup.add(baseMesh);
    this.dockHitTargets.push(baseMesh);

    // Pulsing floor charge halo ring around the station
    this.dockLedMat = new THREE.MeshStandardMaterial({
      color: 0x8effcb,
      emissive: 0x42ffaa,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const baseHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.016, 10, 48), this.dockLedMat);
    baseHalo.rotation.x = Math.PI / 2;
    baseHalo.position.y = 0.125;
    this.dockGroup.add(baseHalo);

    // Sculptural brushed-titanium vertical charging monolith pillar
    const pillar = new THREE.Mesh(
      new RoundedBoxGeometry(0.46, 1.56, 0.36, 8, 0.12),
      this.titaniumMat
    );
    pillar.position.set(0.08, 0.86, -0.06);
    this.dockGroup.add(pillar);
    this.dockHitTargets.push(pillar);

    // Ceramic white accent cap trim on top
    const cap = new THREE.Mesh(
      new RoundedBoxGeometry(0.48, 0.09, 0.38, 6, 0.04),
      this.whiteSoftMat
    );
    cap.position.set(0.08, 1.66, -0.06);
    this.dockGroup.add(cap);

    // 4-segment glowing battery bar strip on front of charging station
    this.batteryBars = [];
    for (let i = 0; i < 4; i++) {
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x92ffd0,
        emissive: 0x3effa8,
        emissiveIntensity: i < 2 ? 1.7 : 0.28,
        roughness: 0.2,
      });
      const bar = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.075, 0.03, 3, 0.012), barMat);
      bar.position.set(0.08, 0.92 + i * 0.16, 0.12);
      this.dockGroup.add(bar);
      this.batteryBars.push(barMat);
    }

    // Subtle lightning bolt crest above bars
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x7effc6 });
    const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), boltMat);
    bolt.scale.set(0.72, 1.35, 0.35);
    bolt.position.set(0.08, 1.56, 0.125);
    this.dockGroup.add(bolt);

    // Magnetic cradle notch on left side of pillar
    const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 24), this.titaniumMat);
    cradle.rotation.z = Math.PI / 2;
    cradle.position.set(-0.20, 0.62, 0.06);
    this.dockGroup.add(cradle);

    // Dynamic cable origin in world space
    this.cableAnchor = new THREE.Vector3(this.dockPos.x - 0.18, 0.62, this.dockPos.z + 0.06);

    // Interactive draggable glowing magnetic plug head!
    this.plugGroup = new THREE.Group();
    this.plugGroup.position.copy(this.plugPos);
    this.scene.add(this.plugGroup);

    const plugBody = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.19, 0.19, 6, 0.05), this.titaniumMat);
    this.plugGroup.add(plugBody);
    const plugBand = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.048, 24), this.dockLedMat);
    plugBand.rotation.z = Math.PI / 2;
    plugBand.position.x = -0.02;
    this.plugGroup.add(plugBand);
    const plugTip = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 20), this.whiteSoftMat);
    plugTip.rotation.z = Math.PI / 2;
    plugTip.position.x = -0.17;
    this.plugGroup.add(plugTip);

    // Generous invisible grab sphere around plug for super easy grabbing!
    const plugHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.plugGroup.add(plugHit);
    this.plugHitTargets.push(plugHit, plugBody);

    // Dynamic glowing power cable (updated smoothly every frame)
    this.cableMat = new THREE.MeshStandardMaterial({
      color: 0x161a22,
      emissive: 0x1d8a64,
      emissiveIntensity: 0.4,
      roughness: 0.35,
      metalness: 0.65,
    });
    const initCurve = new THREE.CatmullRomCurve3([
      this.cableAnchor.clone(),
      new THREE.Vector3(2.05, 0.32, 0.28),
      this.plugPos.clone(),
    ]);
    this.cableMesh = new THREE.Mesh(new THREE.TubeGeometry(initCurve, 28, 0.026, 8, false), this.cableMat);
    this.scene.add(this.cableMesh);
  }

  _updateCableGeometry() {
    const start = this.cableAnchor;
    const end = this.plugPos;
    const midX = (start.x + end.x) * 0.5;
    const midZ = (start.z + end.z) * 0.5 + 0.18;
    const dist = start.distanceTo(end);
    const sag = Math.max(0.06, Math.min(0.75, 0.62 - dist * 0.08));
    const midY = Math.max(0.05, Math.min(start.y, end.y) - sag);

    this.tmpA.copy(start);
    this.tmpB.set(THREE.MathUtils.lerp(start.x, midX, 0.6), Math.max(0.06, start.y - sag * 0.6), THREE.MathUtils.lerp(start.z, midZ, 0.5));
    this.tmpC.set(midX, midY, midZ);
    this.tmpD.copy(end);
    this.cablePts[0] = this.tmpA;
    this.cablePts[1] = this.tmpB;
    this.cablePts[2] = this.tmpC;
    this.cablePts[3] = this.tmpD;

    const curve = new THREE.CatmullRomCurve3(this.cablePts);
    const oldGeo = this.cableMesh.geometry;
    this.cableMesh.geometry = new THREE.TubeGeometry(curve, 24, 0.025, 8, false);
    oldGeo.dispose();
  }

  _initParticlesAndFX() {
    // Subtle dark-stage drifting silver/cyan stardust
    const count = 48;
    const positions = new Float32Array(count * 3);
    this.particleBase = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 13;
      const y = 0.5 + Math.random() * 5.0;
      const z = -5.5 + Math.random() * 6.0;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.particleBase.push({ x, y, z, phase: Math.random() * Math.PI * 2, speed: 0.28 + Math.random() * 0.45 });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xbceeff,
        size: 0.044,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.particles);

    // Reusable 3D teardrop + emerald charge spark geometries
    this.tearGeo = new THREE.SphereGeometry(0.052, 12, 12);
    this.tearGeo.scale(0.85, 1.38, 0.85);
    this.tearMat = new THREE.MeshPhysicalMaterial({
      color: 0x99eeff,
      emissive: 0x3ec8ff,
      emissiveIntensity: 0.9,
      roughness: 0.08,
      transparent: true,
      opacity: 0.94,
    });

    this.sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0x7effc6,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
  }

  _spawnTeardrop(side) {
    if (this.teardrops.length > 26) return;
    const mesh = new THREE.Mesh(this.tearGeo, this.tearMat);
    const localPos = new THREE.Vector3(side * 0.42, -0.06, 0.80);
    this.tomRoot.updateMatrixWorld(true);
    mesh.position.copy(localPos.applyMatrix4(this.headGroup.matrixWorld));
    this.scene.add(mesh);
    this.teardrops.push({
      mesh,
      vx: side * (0.9 + Math.random() * 0.85) + this.robotVel.x * 0.25,
      vy: 0.65 + Math.random() * 0.65,
      vz: 0.35 + Math.random() * 0.45,
      life: 0,
      maxLife: 1.5 + Math.random() * 0.45,
      bounced: false,
    });
  }

  _spawnChargeSparks(count, origin) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 42) break;
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.9;
      this.sparks.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 2.4,
        vz: Math.sin(a) * spd * 0.7,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
      });
    }
  }

  _updateFX(dt) {
    for (let i = this.teardrops.length - 1; i >= 0; i--) {
      const td = this.teardrops[i];
      td.life += dt;
      td.vy -= 5.8 * dt;
      td.mesh.position.x += td.vx * dt;
      td.mesh.position.y += td.vy * dt;
      td.mesh.position.z += td.vz * dt;
      if (td.mesh.position.y <= 0.055) {
        td.mesh.position.y = 0.055;
        if (!td.bounced) {
          td.vy = Math.abs(td.vy) * 0.36;
          td.vx *= 0.65;
          td.vz *= 0.65;
          td.bounced = true;
        } else {
          td.vy = 0;
        }
      }
      const fade = Math.max(0, 1 - td.life / td.maxLife);
      td.mesh.scale.setScalar(0.75 + fade * 0.35);
      if (td.life >= td.maxLife) {
        this.scene.remove(td.mesh);
        this.teardrops.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      sp.vy -= 2.4 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 7;
      sp.mesh.rotation.y += dt * 5;
      const fade = Math.max(0, 1 - sp.life / sp.maxLife);
      sp.mesh.scale.setScalar(fade * 1.1);
      if (sp.life >= sp.maxLife) {
        this.scene.remove(sp.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // Shockwave burst animation
    if (this.chargeBurstTime > 0) {
      this.chargeBurstTime = Math.max(0, this.chargeBurstTime - dt);
      const prog = 1 - this.chargeBurstTime / 0.85;
      this.shockRing.position.set(this.robotPos.x, 0.025, this.robotPos.y);
      this.shockRing.scale.setScalar(1 + prog * 4.8);
      this.shockMat.opacity = (1 - prog) * 0.92;
    } else {
      this.shockMat.opacity = 0;
    }
  }

  _setHudState(state) {
    if (this.dotEl) {
      this.dotEl.classList.toggle('is-charged', state === 'charged');
      this.dotEl.classList.toggle('is-crying', state === 'crying');
    }
    if (this.hudEl) {
      this.hudEl.classList.toggle('is-charged', state === 'charged');
    }
    if (this.chargedCueEl) {
      this.chargedCueEl.classList.toggle('is-visible', state === 'charged');
    }
    if (this.hintEl) {
      if (state === 'charged') {
        this.hintEl.textContent = 'charged! click dock to unplug';
      } else if (state === 'crying') {
        this.hintEl.textContent = 'aw no! Tom is crying…';
      } else {
        this.hintEl.textContent = 'drag cable to Tom · click Tom to cry';
      }
    }
  }

  connectCharger() {
    if (this.isCharging) return;
    this.isCharging = true;
    this.isDraggingPlug = false;
    this.cryTimer = 0;
    if (this.hiBubbleEl) this.hiBubbleEl.classList.remove('is-visible');
    this.chargeBurstTime = 0.85;
    this.jumpPhase = 0;
    this._spawnChargeSparks(22, new THREE.Vector3(this.robotPos.x + 0.35, 0.9, this.robotPos.y + 0.18));
    this._setHudState('charged');
  }

  disconnectCharger() {
    if (!this.isCharging) return;
    this.isCharging = false;
    this.isDraggingPlug = false;
    this._setHudState('idle');
  }

  triggerCry() {
    if (this.isCharging) {
      // If happy & charged, gently unplug if user playfully pokes? Keep joyful unless unplugged, or blink happy!
      this._spawnChargeSparks(8, new THREE.Vector3(this.robotPos.x, 1.4, this.robotPos.y + 0.4));
      return;
    }
    this.cryTimer = this.cryDuration;
    if (this.hiBubbleEl) this.hiBubbleEl.classList.remove('is-visible');
    this._spawnTeardrop(-1);
    this._spawnTeardrop(1);
    this._setHudState('crying');
  }

  _updatePointer(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.pointerActive = true;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.isDraggingPlug) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.worldMouse)) {
        this.plugPos.set(
          Math.max(-3.6, Math.min(2.35, this.worldMouse.x)),
          Math.max(0.28, Math.min(2.6, this.worldMouse.y)),
          0.32
        );
        // Magnetic auto-snap when dragged close to Tom!
        const portWorld = new THREE.Vector3(this.robotPos.x + 0.42, 0.92, this.robotPos.y + 0.18);
        if (this.plugPos.distanceTo(portWorld) < 1.15) {
          this.connectCharger();
        }
      }
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    // Walk target stays left of the charging dock so Tom doesn't clip through it
    if (this.raycaster.ray.intersectPlane(this.zPlane, this.worldMouse) && !this.isCharging) {
      const tx = Math.max(-2.9, Math.min(1.42, this.worldMouse.x));
      const tz = Math.max(-0.7, Math.min(0.95, (1.35 - this.worldMouse.y) * 0.32));
      this.targetPos.set(tx, tz);
    }

    const plugHits = this.raycaster.intersectObjects(this.plugHitTargets, false);
    const dockHits = this.raycaster.intersectObjects(this.dockHitTargets, false);
    const tomHits = this.raycaster.intersectObjects(this.hitTargets, false);

    this.plugHovered = plugHits.length > 0;
    this.dockHovered = dockHits.length > 0;
    this.isHovered = tomHits.length > 0;

    if (this.plugHovered) this.canvas.style.cursor = 'grab';
    else if (this.dockHovered || this.isHovered) this.canvas.style.cursor = 'pointer';
    else this.canvas.style.cursor = 'default';
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      if (!this.visibleOnScreen) return;
      this._updatePointer(e.clientX, e.clientY);
    };
    this._onPointerDown = (e) => {
      if (!this.visibleOnScreen) return;
      this._updatePointer(e.clientX, e.clientY);

      if (this.plugHovered && !this.isCharging) {
        this.isDraggingPlug = true;
        this.canvas.style.cursor = 'grabbing';
        return;
      }
      if (this.dockHovered || (this.plugHovered && this.isCharging)) {
        if (this.isCharging) this.disconnectCharger();
        else this.connectCharger();
        return;
      }
      if (this.isHovered) {
        this.triggerCry();
      }
    };
    this._onPointerUp = () => {
      if (this.isDraggingPlug) {
        this.isDraggingPlug = false;
        const portWorld = new THREE.Vector3(this.robotPos.x + 0.42, 0.92, this.robotPos.y + 0.18);
        if (this.plugPos.distanceTo(portWorld) < 1.35) {
          this.connectCharger();
        }
        this.canvas.style.cursor = 'default';
      }
    };
    this._onPointerLeave = () => {
      this.isHovered = false;
      this.plugHovered = false;
      this.dockHovered = false;
      this.isDraggingPlug = false;
      this.canvas.style.cursor = 'default';
    };

    window.addEventListener('resize', this._onResize, { passive: true });
    this.canvas.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp, { passive: true });
    this.canvas.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
  }

  resize() {
    if (this.isDisposed) return;
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  startSkyDrop() {
    this.activeFromPortal = true;
    if (!this.hasEntered) {
      this.hasEntered = true;
      this.enterTime = 0;
      this.hiShown = false;
      this.hiHidden = false;
      this.landShockPlayed = false;
      this.robotPos.set(-0.35, 0);
      this.targetPos.set(-0.35, 0);
      this.robotVel.set(0, 0);
      this.tomRoot.scale.setScalar(1);
    }
  }

  resetEntrance() {
    this.activeFromPortal = false;
    this.hasEntered = false;
    this.enterTime = 0;
    this.hiShown = false;
    this.hiHidden = false;
    this.landShockPlayed = false;
    this.isCharging = false;
    this.cryTimer = 0;
    this._setHudState('idle');
    if (this.hiBubbleEl) this.hiBubbleEl.classList.remove('is-visible');
    this.tomRoot.scale.setScalar(0.001);
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    if (!this.activeFromPortal) {
      this.visibleOnScreen = false;
      return;
    }

    this.visibleOnScreen = true;
    this.elapsed += dt;
    if (this.hasEntered) this.enterTime += dt;

    // Sky-drop entrance choreography:
    //   0.00 -> 0.58s: Falls rapidly from sky straight down onto studio floor
    //   0.58 -> 0.92s: Impact squash + bounce + floor shock ring
    //   0.92 -> 2.85s: Waves enthusiastically & says "Hi!" with floating speech bubble
    //   2.85s+:        Bubble fades, normal interactive mode takes over seamlessly!
    let dropY = 0;
    let dropSquash = 1;
    let isFalling = false;
    let isSayingHi = false;

    if (this.hasEntered) {
      const et = this.enterTime;
      if (et < 0.58) {
        const u = et / 0.58;
        dropY = (1 - u * u) * 7.8;
        dropSquash = 1.14;
        isFalling = true;
      } else if (et < 0.96) {
        if (!this.landShockPlayed) {
          this.landShockPlayed = true;
          this.chargeBurstTime = 0.72;
          this._spawnChargeSparks(10, new THREE.Vector3(this.robotPos.x, 0.25, this.robotPos.y));
        }
        const b = (et - 0.58) / 0.38;
        dropY = Math.sin(b * Math.PI) * 0.42 * (1 - b * 0.25);
        dropSquash = 1 - Math.sin(b * Math.PI * 2) * 0.16 * (1 - b);
      } else if (et < 2.95) {
        isSayingHi = true;
        if (!this.hiShown) {
          this.hiShown = true;
          if (this.hiBubbleEl) this.hiBubbleEl.classList.add('is-visible');
        }
      } else if (!this.hiHidden) {
        this.hiHidden = true;
        if (this.hiBubbleEl) this.hiBubbleEl.classList.remove('is-visible');
      }
    }

    // ---------------------------------------------------------
    // EMOTIONAL & CHARGING TRANSITIONS
    // ---------------------------------------------------------
    if (this.cryTimer > 0) {
      this.cryTimer = Math.max(0, this.cryTimer - dt);
      if (this.cryTimer === 0 && !this.isCharging) this._setHudState('idle');
      this.tearSpawnAccum += dt;
      if (this.tearSpawnAccum > 0.24) {
        this.tearSpawnAccum = 0;
        this._spawnTeardrop(Math.random() > 0.5 ? -1 : 1);
      }
    }
    const targetCry = this.cryTimer > 0 && !this.isCharging ? 1 : 0;
    this.cryIntensity += (targetCry - this.cryIntensity) * (1 - Math.exp(-dt * 8.5));

    const targetCharge = this.isCharging ? 1 : 0;
    this.chargeBlend += (targetCharge - this.chargeBlend) * (1 - Math.exp(-dt * 6.5));

    if (this.isCharging) {
      this.jumpPhase += dt * 6.8;
      this.sparkAccum += dt;
      if (this.sparkAccum > 0.36) {
        this.sparkAccum = 0;
        this._spawnChargeSparks(3, new THREE.Vector3(this.robotPos.x + (Math.random() - 0.5) * 0.8, 0.85, this.robotPos.y + 0.35));
      }
    }

    // Natural blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) this.blinkTimer = 2.6 + Math.random() * 2.8;
    const targetBlink = this.blinkTimer < 0.14 ? 1 : 0;
    this.blinkAmt += (targetBlink - this.blinkAmt) * (1 - Math.exp(-dt * 22.0));

    // ---------------------------------------------------------
    // WALKING TOWARD CURSOR (steps near center-right when charging)
    // ---------------------------------------------------------
    if (this.isCharging) {
      this.targetPos.set(0.35, 0.08);
    }

    const dx = this.targetPos.x - this.robotPos.x;
    const dz = this.targetPos.y - this.robotPos.y;
    const dist = Math.hypot(dx, dz);
    const maxSpeed = this.cryIntensity > 0.2 ? 0.9 : 2.6;

    if (this.hasEntered && !isFalling && (this.pointerActive || this.isCharging) && dist > 0.18) {
      const desiredVx = (dx / dist) * Math.min(maxSpeed, dist * 2.3);
      const desiredVz = (dz / dist) * Math.min(maxSpeed * 0.6, dist * 1.4);
      const accel = 1 - Math.exp(-dt * 5.2);
      this.robotVel.x += (desiredVx - this.robotVel.x) * accel;
      this.robotVel.y += (desiredVz - this.robotVel.y) * accel;
    } else {
      const drag = 1 - Math.exp(-dt * 7.5);
      this.robotVel.multiplyScalar(1 - drag);
    }

    this.robotPos.x += this.robotVel.x * dt;
    this.robotPos.y += this.robotVel.y * dt;

    const speed = Math.hypot(this.robotVel.x, this.robotVel.y);
    this.walkBlend += (Math.min(1, speed / 0.85) - this.walkBlend) * (1 - Math.exp(-dt * 7.5));
    this.walkPhase += dt * (4.2 + speed * 4.4);

    const targetYaw = this.isCharging
      ? Math.sin(this.elapsed * 2.4) * 0.14
      : speed > 0.25
        ? Math.max(-0.52, Math.min(0.52, Math.atan2(this.robotVel.x, 2.2)))
        : Math.max(-0.26, Math.min(0.26, this.pointerNdc.x * 0.22));
    this.facingYaw += (targetYaw - this.facingYaw) * (1 - Math.exp(-dt * 5.0));

    this.tomRoot.position.set(this.robotPos.x, 0, this.robotPos.y);
    this.tomRoot.rotation.y = this.facingYaw;
    this.tomRoot.scale.setScalar(this.hasEntered ? 1 : 0.001);

    // ---------------------------------------------------------
    // SKY-DROP / JOYFUL JUMPING WHEN CHARGED / WADDLE / WAVE / SOB
    // ---------------------------------------------------------
    const idleBob = Math.sin(this.elapsed * 2.4) * 0.028;
    const walkHop = this.walkBlend * Math.abs(Math.sin(this.walkPhase)) * 0.11;
    const happyJump = this.chargeBlend * Math.abs(Math.sin(this.jumpPhase)) * 0.56;
    const cryDrop = this.cryIntensity * 0.085;
    const cryShake = this.cryIntensity * Math.sin(this.elapsed * 26.0) * 0.03;

    const totalY = Math.max(0, dropY + idleBob + walkHop + happyJump - cryDrop);
    this.tomRig.position.y = totalY;
    this.tomRig.position.x = cryShake;
    this.tomRig.rotation.z =
      Math.sin(this.walkPhase) * 0.095 * this.walkBlend -
      this.robotVel.x * 0.055 +
      this.chargeBlend * Math.sin(this.jumpPhase * 0.5) * 0.08;

    const squash =
      dropSquash *
      (1 +
        Math.cos(this.walkPhase * 2) * 0.035 * this.walkBlend +
        this.chargeBlend * Math.cos(this.jumpPhase * 2) * 0.095 -
        this.cryIntensity * 0.025);
    this.tomRig.scale.set(1 / Math.sqrt(Math.max(0.6, squash)), squash, 1 / Math.sqrt(Math.max(0.6, squash)));

    // Contact shadow & glow pool track under Tom
    this.shadowDisc.position.set(this.robotPos.x, 0.008, this.robotPos.y);
    this.shadowDisc.scale.setScalar((this.hasEntered ? 1 : 0) * Math.max(0.32, 1 - totalY * 0.18));
    this.tomPool.position.set(this.robotPos.x, 0.01, this.robotPos.y);
    this.poolMat.opacity = 0.14 + this.chargeBlend * 0.58 + (isSayingHi ? 0.14 : 0) + Math.sin(this.elapsed * 3.5) * 0.05;

    // Legs
    if (this.chargeBlend > 0.35) {
      const kick = Math.sin(this.jumpPhase) * 0.38;
      this.leftLegPivot.rotation.x = kick;
      this.rightLegPivot.rotation.x = -kick;
    } else {
      const legSwing = Math.sin(this.walkPhase) * 0.58 * this.walkBlend;
      this.leftLegPivot.rotation.x = legSwing;
      this.rightLegPivot.rotation.x = -legSwing;
    }

    // Arms
    if (isFalling) {
      // Arms raised excitedly while falling from the sky!
      this.waveArmPivot.rotation.z = THREE.MathUtils.lerp(this.waveArmPivot.rotation.z, -1.15, dt * 12);
      this.otherArmPivot.rotation.z = THREE.MathUtils.lerp(this.otherArmPivot.rotation.z, 1.15, dt * 12);
    } else if (this.chargeBlend > 0.35) {
      // BOTH arms thrown high cheering happily while jumping!
      const cheer = Math.sin(this.jumpPhase * 2) * 0.22;
      this.waveArmPivot.rotation.z = THREE.MathUtils.lerp(this.waveArmPivot.rotation.z, -1.18 + cheer, dt * 10);
      this.waveArmPivot.rotation.x = THREE.MathUtils.lerp(this.waveArmPivot.rotation.x, -0.25, dt * 10);
      this.otherArmPivot.rotation.z = THREE.MathUtils.lerp(this.otherArmPivot.rotation.z, 1.18 - cheer, dt * 10);
      this.otherArmPivot.rotation.x = THREE.MathUtils.lerp(this.otherArmPivot.rotation.x, -0.25, dt * 10);
    } else if (this.cryIntensity > 0.25) {
      const sobWave = Math.sin(this.elapsed * 14.0) * 0.16;
      this.waveArmPivot.rotation.z = THREE.MathUtils.lerp(this.waveArmPivot.rotation.z, -0.95 + sobWave, dt * 8);
      this.waveArmPivot.rotation.x = THREE.MathUtils.lerp(this.waveArmPivot.rotation.x, -0.45, dt * 8);
      this.otherArmPivot.rotation.z = THREE.MathUtils.lerp(this.otherArmPivot.rotation.z, 0.95 - sobWave, dt * 8);
      this.otherArmPivot.rotation.x = THREE.MathUtils.lerp(this.otherArmPivot.rotation.x, -0.45, dt * 8);
    } else if (this.walkBlend > 0.35) {
      const legSwing = Math.sin(this.walkPhase) * 0.58 * this.walkBlend;
      this.waveArmPivot.rotation.z = THREE.MathUtils.lerp(this.waveArmPivot.rotation.z, 0.32, dt * 6);
      this.waveArmPivot.rotation.x = THREE.MathUtils.lerp(this.waveArmPivot.rotation.x, -legSwing * 0.72, dt * 10);
      this.otherArmPivot.rotation.z = THREE.MathUtils.lerp(this.otherArmPivot.rotation.z, -0.32, dt * 6);
      this.otherArmPivot.rotation.x = THREE.MathUtils.lerp(this.otherArmPivot.rotation.x, legSwing * 0.72, dt * 10);
    } else {
      // Friendly idle wave greeting
      const waveSwing = Math.sin(this.elapsed * 5.8) * 0.34;
      this.waveArmPivot.rotation.z = THREE.MathUtils.lerp(this.waveArmPivot.rotation.z, -0.48 + waveSwing, dt * 8);
      this.waveArmPivot.rotation.x = THREE.MathUtils.lerp(this.waveArmPivot.rotation.x, -0.18, dt * 8);
      this.otherArmPivot.rotation.z = THREE.MathUtils.lerp(this.otherArmPivot.rotation.z, -0.42 + Math.sin(this.elapsed * 2.2) * 0.05, dt * 6);
      this.otherArmPivot.rotation.x = THREE.MathUtils.lerp(this.otherArmPivot.rotation.x, 0, dt * 6);
    }

    // Head look tracking
    const headYawTarget = Math.max(-0.34, Math.min(0.34, this.pointerNdc.x * 0.30));
    const headPitchTarget =
      this.cryIntensity > 0.25
        ? 0.16 + Math.sin(this.elapsed * 13) * 0.04
        : this.chargeBlend > 0.35
          ? -0.08 + Math.sin(this.jumpPhase) * 0.06
          : Math.max(-0.20, Math.min(0.22, -this.pointerNdc.y * 0.18));
    this.headGroup.rotation.y += (headYawTarget - this.headGroup.rotation.y) * (1 - Math.exp(-dt * 6.5));
    this.headGroup.rotation.x += (headPitchTarget - this.headGroup.rotation.x) * (1 - Math.exp(-dt * 6.5));
    this.headGroup.rotation.z = Math.sin(this.elapsed * 1.9) * 0.03 + this.chargeBlend * Math.sin(this.jumpPhase) * 0.06;

    const targetEyeX = Math.max(-1, Math.min(1, this.pointerNdc.x * 0.85 - this.robotPos.x * 0.1));
    const targetEyeY = Math.max(-1, Math.min(1, -this.pointerNdc.y * 0.75));
    this.eyeLook.x += (targetEyeX - this.eyeLook.x) * (1 - Math.exp(-dt * 8.0));
    this.eyeLook.y += (targetEyeY - this.eyeLook.y) * (1 - Math.exp(-dt * 8.0));

    // Update dynamic plug position & cable curve!
    if (this.isCharging) {
      this.tomRoot.updateMatrixWorld(true);
      const portPos = new THREE.Vector3(0.08, 0.0, 0.05).applyMatrix4(this.portGroup.matrixWorld);
      this.plugPos.lerp(portPos, 1 - Math.exp(-dt * 14));
      this.plugGroup.rotation.set(0, this.facingYaw * 0.6, 0);
    } else if (!this.isDraggingPlug) {
      const hoverFloat = this.plugHovered ? 0.08 : 0;
      const idleRest = this.tmpA.set(this.plugRestPos.x, this.plugRestPos.y + Math.sin(this.elapsed * 2.5) * 0.04 + hoverFloat, this.plugRestPos.z);
      this.plugPos.lerp(idleRest, 1 - Math.exp(-dt * 8));
      this.plugGroup.rotation.set(0, 0.25, Math.sin(this.elapsed * 2.0) * 0.05);
    }
    this.plugGroup.position.copy(this.plugPos);
    this._updateCableGeometry();

    // Update glowing accent colors: calm cyan idle -> radiant emerald-mint when charging!
    const idleCol = new THREE.Color(0x46f0ff);
    const chargeCol = new THREE.Color(0x4effa6);
    this.cyanGlowMat.emissive.copy(idleCol).lerp(chargeCol, this.chargeBlend);
    this.cyanGlowMat.emissiveIntensity =
      1.45 + (this.isHovered ? 0.3 : 0) + this.chargeBlend * 1.15 + Math.sin(this.elapsed * (this.isCharging ? 10 : 3)) * 0.18;
    this.tomGlowLight.color.copy(this.cyanGlowMat.emissive);
    this.tomGlowLight.intensity = 0.65 + this.chargeBlend * 1.45;
    this.tomGlowLight.position.set(this.robotPos.x, 1.1 + totalY, this.robotPos.y + 0.9);

    // Charging station battery bar pulse animation
    this.batteryBars.forEach((mat, i) => {
      if (this.isCharging) {
        const wave = 0.55 + 0.45 * Math.sin(this.elapsed * 8.0 - i * 0.9);
        mat.emissiveIntensity = 1.6 + wave * 1.2;
      } else {
        const chase = Math.floor(this.elapsed * 2.2) % 4;
        mat.emissiveIntensity = i === chase ? 1.8 : 0.24;
      }
    });
    this.dockLedMat.emissiveIntensity = this.isCharging ? 2.6 : 1.4 + Math.sin(this.elapsed * 3.0) * 0.35 + (this.dockHovered || this.plugHovered ? 0.6 : 0);
    this.cableMat.emissiveIntensity = this.isCharging ? 1.65 : 0.28;

    // Gentle camera parallax keeping generous cinema headroom above Tom's jumping head
    this.camera.position.x += (0.35 + this.pointerNdc.x * 0.28 - this.camera.position.x) * (1 - Math.exp(-dt * 2.5));
    this.camera.position.y += (1.98 + this.pointerNdc.y * 0.14 - this.camera.position.y) * (1 - Math.exp(-dt * 2.5));
    this.camera.lookAt(0.28 + this.robotPos.x * 0.14, 1.88 + totalY * 0.08, 0);

    // Backdrop shader & ambient stardust
    this.bgMat.uniforms.uTime.value = this.elapsed;
    this.bgMat.uniforms.uCharge.value = this.chargeBlend;
    this.bgMat.uniforms.uCry.value = this.cryIntensity;

    const posAttr = this.particles.geometry.getAttribute('position');
    for (let i = 0; i < this.particleBase.length; i++) {
      const b = this.particleBase[i];
      posAttr.setXYZ(i, b.x + Math.sin(this.elapsed * b.speed + b.phase) * 0.18, b.y + Math.cos(this.elapsed * b.speed * 0.8 + b.phase) * 0.22, b.z);
    }
    posAttr.needsUpdate = true;

    this._updateFX(dt);
    this._drawFace(this.elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);

    this.teardrops.forEach((td) => this.scene.remove(td.mesh));
    this.sparks.forEach((sp) => this.scene.remove(sp.mesh));
    this.teardrops = [];
    this.sparks = [];

    if (this.envRT) this.envRT.dispose();
    if (this.pmrem) this.pmrem.dispose();
    this.faceTex.dispose();
    this.floorAlphaTex.dispose();
    this.shadowTex.dispose();
    this.poolTex.dispose();
    this.tearGeo.dispose();
    this.tearMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.whiteMat.dispose();
    this.whiteSoftMat.dispose();
    this.titaniumMat.dispose();
    this.cyanGlowMat.dispose();
    this.bgMat.dispose();
    this.renderer.dispose();
  }
}
