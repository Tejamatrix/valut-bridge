import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Smooth 1D Gaussian filter to eliminate jagged raycast steps and create
 * Bugatti Residences Dubai–inspired aerodynamic flowing contours.
 */
function smoothArray(arr, passes = 3) {
  const len = arr.length;
  const tmp = new Float32Array(len);
  const out = Float32Array.from(arr);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < len; i++) {
      const i0 = Math.max(0, i - 2);
      const i1 = Math.max(0, i - 1);
      const i3 = Math.min(len - 1, i + 1);
      const i4 = Math.min(len - 1, i + 2);
      tmp[i] =
        out[i0] * 0.08 +
        out[i1] * 0.22 +
        out[i] * 0.40 +
        out[i3] * 0.22 +
        out[i4] * 0.08;
    }
    out.set(tmp);
  }
  return out;
}

/**
 * Resample a profile curve smoothly onto `outCount` evenly spaced samples
 * using cubic Catmull-Rom interpolation for liquid, continuous curvature.
 */
function resampleSmooth(values, outCount) {
  const n = values.length;
  const out = new Float32Array(outCount);
  for (let i = 0; i < outCount; i++) {
    const t = (i / (outCount - 1)) * (n - 1);
    const idx = Math.floor(t);
    const f = t - idx;

    const p0 = values[Math.max(0, idx - 1)];
    const p1 = values[Math.max(0, idx)];
    const p2 = values[Math.min(n - 1, idx + 1)];
    const p3 = values[Math.min(n - 1, idx + 2)];

    const f2 = f * f;
    const f3 = f2 * f;
    out[i] =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * f +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
  }
  return out;
}

/**
 * Museum-quality parametric 3D human face sculpture refined from `facecap.glb`:
 * - 39 odd flowing vertical pearl-white ceramic fins (solid centerline nose/chin slab).
 * - Smooth Gaussian + Catmull-Rom contour interpolation & swept airfoil back edges.
 * - Beveled rounded front rims catching silky porcelain specular highlights.
 * - Subtle Bugatti-inspired aerodynamic lateral wave flow wrapping facial anatomy.
 * - Scroll-based smooth layer separation & reconnection + mouse-follow + floating idle.
 * - Preserves live ARKit hover expressions: Head -> Smile, Face -> Anger.
 */
export class InteractiveHeadScene {
  constructor(container, statusEl) {
    this.container = container;
    this.statusEl = statusEl;
    this.isDisposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.elapsed = 0;

    // Subtle pointer tracking centered around an elegant three-quarter perspective
    this.targetLook = new THREE.Vector2(0, 0);
    this.smoothLook = new THREE.Vector2(0, 0);
    this.pointerClient = new THREE.Vector2(-9999, -9999);
    this.pointerActive = false;

    // Smooth scroll-driven layer separation (0 = tightly joined, >0 = breathing apart)
    this.targetSeparation = 0;
    this.smoothSeparation = 0;

    // Subtle facial expressions (Head hover -> Smile, Face hover -> Anger)
    this.targetAnger = 0;
    this.targetSmile = 0;
    this.anger = 0;
    this.smile = 0;
    this.prevAnger = -1;
    this.prevSmile = -1;
    this.lastMood = 'neutral';

    this.headGroup = new THREE.Group();
    this.slices = [];
    this.modelReady = false;

    this._projTop = new THREE.Vector3();
    this._projCenter = new THREE.Vector3();
    this._projBottom = new THREE.Vector3();

    this._initRenderer();
    this._initEnvironment();
    this._initLights();
    this.scene.add(this.headGroup);
    this._loadAndSliceModel();
    this._bindEvents();
    this.resize();

    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  _initRenderer() {
    this.scene = new THREE.Scene();

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(27, w / h, 0.1, 40);
    this.camera.position.set(0.08, 0.04, 4.72);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvas = this.renderer.domElement;
    this.canvas.className = 'head-canvas';
    this.container.prepend(this.canvas);
  }

  _initEnvironment() {
    // Refined softbox environment gives ceramic porcelain subtle, silky studio reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.06);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();
  }

  _initLights() {
    // Soft atmospheric ambient illumination with dark burgundy floor bounce
    this.ambient = new THREE.HemisphereLight('#f6f1ee', '#24070f', 0.52);
    this.scene.add(this.ambient);

    // Large soft key light from the upper left (casts gentle shadows between slices)
    this.keyLight = new THREE.DirectionalLight('#fff8f2', 2.45);
    this.keyLight.position.set(-2.9, 3.6, 3.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.3;
    this.keyLight.shadow.camera.right = 2.3;
    this.keyLight.shadow.camera.top = 2.3;
    this.keyLight.shadow.camera.bottom = -2.3;
    this.keyLight.shadow.bias = -0.0007;
    this.keyLight.shadow.radius = 3.2;
    this.scene.add(this.keyLight);

    // Warm pink sculptural accent light from the side
    this.pinkAccent = new THREE.PointLight('#ff6e9c', 5.8, 12, 1.5);
    this.pinkAccent.position.set(2.4, 0.35, 1.9);
    this.scene.add(this.pinkAccent);

    // Subtle deep crimson rim on left edge tying into Section 2's burgundy-black gradient
    this.crimsonGlow = new THREE.PointLight('#e61c3d', 3.4, 11, 1.7);
    this.crimsonGlow.position.set(-2.8, -0.35, 1.1);
    this.scene.add(this.crimsonGlow);

    // Cool white rim lighting from behind for clean museum separation
    this.coolRim = new THREE.DirectionalLight('#e8f1ff', 2.05);
    this.coolRim.position.set(2.2, 1.5, -3.2);
    this.scene.add(this.coolRim);
  }

  _buildMorphLookup(dict) {
    const map = {};
    for (const [key, idx] of Object.entries(dict)) {
      map[key.toLowerCase().replace(/[_-]/g, '')] = idx;
    }
    return map;
  }

  _applyPose(mesh, morphMap, weights) {
    mesh.morphTargetInfluences.fill(0);
    for (const [names, val] of weights) {
      for (const raw of names) {
        const idx = morphMap[raw.toLowerCase().replace(/[_-]/g, '')];
        if (idx !== undefined) {
          mesh.morphTargetInfluences[idx] = val;
          break;
        }
      }
    }
  }

  /**
   * Builds one smooth, beveled, organically curved Bugatti-inspired parametric ceramic fin.
   * Uses a 4-point rounded front bevel cross-section and a swept aerodynamic back profile
   * (zero harsh rectangular corners, zero jagged steps!).
   */
  _createBeveledFin(
    xBase,
    xNorm,
    thickness,
    yVals,
    zBackVals,
    zNeutral,
    zSmile,
    zAnger,
    ceramicMat
  ) {
    const M = yVals.length;
    const halfT = thickness * 0.5;
    const innerT = thickness * 0.31; // Rounded chamfer shoulder width
    const bevelDepth = thickness * 0.24; // Subtle rounded porcelain front crown

    // Lateral aerodynamic wave flow inspired by Bugatti Residences Dubai wind-tunnel curves
    const xWave = new Float32Array(M);
    for (let j = 0; j < M; j++) {
      const yn = (j / (M - 1)) * 2 - 1;
      const sideFactor = 0.22 + Math.abs(xNorm) * 0.78;
      xWave[j] = Math.sin(yn * 1.65 + xNorm * 0.85) * 0.022 * sideFactor;
    }

    // Separate flat side wall geometry (crisp directional reflections on broad faces)
    // and rounded smooth beveled front edge strip (silky porcelain highlight tracing anatomy!)
    const pos = [];
    const dyn = []; // [vertexIndex, sampleJ, zOffset]

    const addTri = (ax, ay, az, aj, ao, bx, by, bz, bj, bo, cx, cy, cz, cj, co) => {
      const base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      if (aj >= 0) dyn.push(base, aj, ao);
      if (bj >= 0) dyn.push(base + 1, bj, bo);
      if (cj >= 0) dyn.push(base + 2, cj, co);
    };

    // Build smooth solid left wall, right wall, swept curved back edge, and rounded front bevel
    for (let j = 0; j < M - 1; j++) {
      const y0 = yVals[j];
      const y1 = yVals[j + 1];
      const wx0 = xWave[j];
      const wx1 = xWave[j + 1];

      const zb0 = zBackVals[j];
      const zb1 = zBackVals[j + 1];
      const zf0 = zNeutral[j];
      const zf1 = zNeutral[j + 1];

      // Subtle rounded bevel taper at very top & bottom tips of each slice
      const end0 = Math.sin((j / (M - 1)) * Math.PI);
      const end1 = Math.sin(((j + 1) / (M - 1)) * Math.PI);
      const b0 = bevelDepth * (0.25 + 0.75 * Math.pow(end0, 0.35));
      const b1 = bevelDepth * (0.25 + 0.75 * Math.pow(end1, 0.35));

      const xL0 = wx0 - halfT;
      const xL1 = wx1 - halfT;
      const xR0 = wx0 + halfT;
      const xR1 = wx1 + halfT;

      const xIL0 = wx0 - innerT;
      const xIL1 = wx1 - innerT;
      const xIR0 = wx0 + innerT;
      const xIR1 = wx1 + innerT;

      // Left flat aerodynamic side wall (-X normal)
      addTri(xL0, y0, zb0, -1, 0, xL0, y0, zf0 - b0, j, -b0, xL1, y1, zf1 - b1, j + 1, -b1);
      addTri(xL0, y0, zb0, -1, 0, xL1, y1, zf1 - b1, j + 1, -b1, xL1, y1, zb1, -1, 0);

      // Right flat aerodynamic side wall (+X normal)
      addTri(xR0, y0, zb0, -1, 0, xR1, y1, zf1 - b1, j + 1, -b1, xR0, y0, zf0 - b0, j, -b0);
      addTri(xR0, y0, zb0, -1, 0, xR1, y1, zb1, -1, 0, xR1, y1, zf1 - b1, j + 1, -b1);

      // Swept curved back edge (-Z normal)
      addTri(xL0, y0, zb0, -1, 0, xL1, y1, zb1, -1, 0, xR1, y1, zb1, -1, 0);
      addTri(xL0, y0, zb0, -1, 0, xR1, y1, zb1, -1, 0, xR0, y0, zb0, -1, 0);
    }

    // Build continuous SMOOTH-NORMAL rounded front bevel strip (3-quad arc: L -> IL -> IR -> R)
    const rimVerts = [];
    const rimIndices = [];
    const rimDyn = []; // [vertIdx, sampleJ, zOffset]

    for (let j = 0; j < M; j++) {
      const y = yVals[j];
      const wx = xWave[j];
      const zf = zNeutral[j];
      const endT = Math.sin((j / (M - 1)) * Math.PI);
      const b = bevelDepth * (0.25 + 0.75 * Math.pow(endT, 0.35));

      const base = rimVerts.length / 3;
      rimVerts.push(
        wx - halfT, y, zf - b,    // 0: left outer shoulder
        wx - innerT, y, zf,       // 1: left rounded crown
        wx + innerT, y, zf,       // 2: right rounded crown
        wx + halfT, y, zf - b     // 3: right outer shoulder
      );
      rimDyn.push(base, j, -b, base + 1, j, 0, base + 2, j, 0, base + 3, j, -b);

      if (j < M - 1) {
        const next = base + 4;
        // 3 smooth bevel quads forming a rounded porcelain lip
        for (let c = 0; c < 3; c++) {
          const a0 = base + c;
          const a1 = base + c + 1;
          const b0 = next + c;
          const b1 = next + c + 1;
          rimIndices.push(a0, a1, b1, a0, b1, b0);
        }
      }
    }

    // Cap bottom & top tips cleanly so every fin is completely watertight & solid
    {
      const y0 = yVals[0];
      const zb0 = zBackVals[0];
      const zf0 = zNeutral[0];
      const wx0 = xWave[0];
      addTri(wx0 - halfT, y0, zb0, -1, 0, wx0 + halfT, y0, zb0, -1, 0, wx0 + halfT, y0, zf0, 0, 0);
      addTri(wx0 - halfT, y0, zb0, -1, 0, wx0 + halfT, y0, zf0, 0, 0, wx0 - halfT, y0, zf0, 0, 0);

      const yt = yVals[M - 1];
      const zbt = zBackVals[M - 1];
      const zft = zNeutral[M - 1];
      const wxt = xWave[M - 1];
      addTri(wxt - halfT, yt, zbt, -1, 0, wxt + halfT, yt, zft, M - 1, 0, wxt + halfT, yt, zbt, -1, 0);
      addTri(wxt - halfT, yt, zbt, -1, 0, wxt - halfT, yt, zft, M - 1, 0, wxt + halfT, yt, zft, M - 1, 0);
    }

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wallGeo.computeVertexNormals();
    const wallMesh = new THREE.Mesh(wallGeo, ceramicMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;

    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimVerts, 3));
    rimGeo.setIndex(rimIndices);
    rimGeo.computeVertexNormals();
    const rimMesh = new THREE.Mesh(rimGeo, ceramicMat);
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;

    const group = new THREE.Group();
    group.position.x = xBase;
    group.add(wallMesh, rimMesh);

    return {
      group,
      xBase,
      xNorm,
      wallGeo,
      wallDyn: new Int32Array(dyn),
      rimGeo,
      rimDyn: new Int32Array(rimDyn),
      zNeutral,
      zSmileDelta: zSmile.map((z, i) => z - zNeutral[i]),
      zAngerDelta: zAnger.map((z, i) => z - zNeutral[i]),
    };
  }

  _buildParametricSculpture(faceMesh, morphMap) {
    const origMat = faceMesh.material;
    const sampleMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    faceMesh.material = sampleMat;
    faceMesh.updateMatrixWorld(true);

    this._applyPose(faceMesh, morphMap, []);
    const box = new THREE.Box3().setFromObject(faceMesh);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetH = 2.18;
    const scale = targetH / Math.max(size.y, 0.001);

    const raycaster = new THREE.Raycaster();
    const rayOrigin = new THREE.Vector3();
    const rayDir = new THREE.Vector3(0, 0, -1);

    // 39 odd flowing vertical fins -> solid center slab right along the nose bridge & lips!
    const SLICE_COUNT = 39;
    const RAW_SAMPLES_Y = 64;
    const SMOOTH_SAMPLES_Y = 82;

    const xMin = box.min.x + size.x * 0.04;
    const xMax = box.max.x - size.x * 0.04;
    const yMin = box.min.y + size.y * 0.015;
    const yMax = box.max.y - size.y * 0.015;
    const zRayStart = box.max.z + size.z * 0.5;
    const zBackPlaneRaw = box.min.z + size.z * 0.30;

    const samplePoseGrid = (weights) => {
      this._applyPose(faceMesh, morphMap, weights);
      faceMesh.updateMatrixWorld(true);
      const grid = [];
      for (let k = 0; k < SLICE_COUNT; k++) {
        const t = SLICE_COUNT > 1 ? k / (SLICE_COUNT - 1) : 0.5;
        const x = xMin + (xMax - xMin) * t;
        const col = new Float32Array(RAW_SAMPLES_Y);
        col.fill(NaN);
        for (let j = 0; j < RAW_SAMPLES_Y; j++) {
          const yt = j / (RAW_SAMPLES_Y - 1);
          const y = yMin + (yMax - yMin) * yt;
          rayOrigin.set(x, y, zRayStart);
          raycaster.set(rayOrigin, rayDir);
          const hits = raycaster.intersectObject(faceMesh, false);
          if (hits.length > 0) col[j] = hits[0].point.z;
        }
        grid.push(col);
      }
      return grid;
    };

    const neutralGrid = samplePoseGrid([]);
    const smileGrid = samplePoseGrid([
      [['mouthSmile_L', 'mouthSmileLeft'], 1.0],
      [['mouthSmile_R', 'mouthSmileRight'], 1.0],
      [['cheekSquint_L', 'cheekSquintLeft'], 0.85],
      [['cheekSquint_R', 'cheekSquintRight'], 0.85],
      [['mouthDimple_L', 'mouthDimpleLeft'], 0.55],
      [['mouthDimple_R', 'mouthDimpleRight'], 0.55],
      [['browInnerUp'], 0.55],
      [['browOuterUp_L', 'browOuterUpLeft'], 0.45],
      [['browOuterUp_R', 'browOuterUpRight'], 0.45],
      [['jawOpen'], 0.14],
    ]);
    const angerGrid = samplePoseGrid([
      [['browDown_L', 'browDownLeft'], 1.0],
      [['browDown_R', 'browDownRight'], 1.0],
      [['eyeSquint_L', 'eyeSquintLeft'], 0.88],
      [['eyeSquint_R', 'eyeSquintRight'], 0.88],
      [['noseSneer_L', 'noseSneerLeft'], 0.90],
      [['noseSneer_R', 'noseSneerRight'], 0.90],
      [['mouthFrown_L', 'mouthFrownLeft'], 1.0],
      [['mouthFrown_R', 'mouthFrownRight'], 1.0],
      [['mouthPress_L', 'mouthPressLeft'], 0.72],
      [['mouthPress_R', 'mouthPressRight'], 0.72],
    ]);

    faceMesh.material = origMat;
    sampleMat.dispose();

    // Extract & smooth the outer silhouette Y bounds across all slices (removes stair-step blocks!)
    const rawYStart = new Float32Array(SLICE_COUNT);
    const rawYEnd = new Float32Array(SLICE_COUNT);
    const valid = new Uint8Array(SLICE_COUNT);
    for (let k = 0; k < SLICE_COUNT; k++) {
      const col = neutralGrid[k];
      let j0 = -1;
      let j1 = -1;
      for (let j = 0; j < RAW_SAMPLES_Y; j++) {
        if (!Number.isNaN(col[j])) {
          if (j0 === -1) j0 = j;
          j1 = j;
        }
      }
      if (j0 !== -1 && j1 - j0 >= 4) {
        valid[k] = 1;
        rawYStart[k] = j0;
        rawYEnd[k] = j1;
      }
    }

    // Single shared premium pearl-white ceramic material (zero duplication, max perf!)
    this.ceramicMat = new THREE.MeshPhysicalMaterial({
      color: '#f2ede8',
      metalness: 0.15,
      roughness: 0.25,
      clearcoat: 0.30,
      clearcoatRoughness: 0.30,
      reflectivity: 0.65,
      envMapIntensity: 0.78,
    });

    const stepX = ((xMax - xMin) / (SLICE_COUNT - 1)) * scale;
    const thickness = stepX * 0.64; // Consistent architectural slice thickness & pleasing gaps
    const zBackBase = (zBackPlaneRaw - center.z) * scale;

    for (let k = 0; k < SLICE_COUNT; k++) {
      if (!valid[k]) continue;

      const xNorm = (k / (SLICE_COUNT - 1)) * 2 - 1;
      const xCenter = (xMin + (xMax - xMin) * (k / (SLICE_COUNT - 1)) - center.x) * scale;

      const j0 = Math.round(rawYStart[k]);
      const j1 = Math.round(rawYEnd[k]);
      const rawLen = j1 - j0 + 1;

      const rawY = new Float32Array(rawLen);
      const rawN = new Float32Array(rawLen);
      const rawS = new Float32Array(rawLen);
      const rawA = new Float32Array(rawLen);

      let lastN = neutralGrid[k][j0];
      for (let i = 0; i < rawLen; i++) {
        const j = j0 + i;
        rawY[i] = (yMin + (yMax - yMin) * (j / (RAW_SAMPLES_Y - 1)) - center.y) * scale - 0.02;
        const vn = neutralGrid[k][j];
        const vs = smileGrid[k][j];
        const va = angerGrid[k][j];
        rawN[i] = (Number.isNaN(vn) ? lastN : vn);
        lastN = rawN[i];
        rawS[i] = (Number.isNaN(vs) ? rawN[i] : vs);
        rawA[i] = (Number.isNaN(va) ? rawN[i] : va);
      }

      // Smooth & resample with Catmull-Rom cubic interpolation for flowing aerodynamic curves!
      const yVals = resampleSmooth(rawY, SMOOTH_SAMPLES_Y);
      const nSmooth = smoothArray(resampleSmooth(rawN, SMOOTH_SAMPLES_Y), 2);
      const sSmooth = smoothArray(resampleSmooth(rawS, SMOOTH_SAMPLES_Y), 2);
      const aSmooth = smoothArray(resampleSmooth(rawA, SMOOTH_SAMPLES_Y), 2);

      // Swept aerodynamic back profile curving softly inward at crown & chin (Bugatti inspired!)
      const zBackVals = new Float32Array(SMOOTH_SAMPLES_Y);
      const zN = new Float32Array(SMOOTH_SAMPLES_Y);
      const zS = new Float32Array(SMOOTH_SAMPLES_Y);
      const zA = new Float32Array(SMOOTH_SAMPLES_Y);

      const sideTuck = Math.pow(Math.abs(xNorm), 1.65) * 0.16;
      for (let j = 0; j < SMOOTH_SAMPLES_Y; j++) {
        const vt = j / (SMOOTH_SAMPLES_Y - 1);
        const endArc = Math.sin(vt * Math.PI); // 0 at bottom/top, 1 at mid-face
        const zb = zBackBase + sideTuck + (1 - Math.pow(endArc, 0.55)) * 0.24;
        zBackVals[j] = zb;

        // Keep minimum solid thickness cleanly ahead of the swept back contour
        zN[j] = Math.max(zb + 0.045, (nSmooth[j] - center.z) * scale);
        zS[j] = Math.max(zb + 0.045, (sSmooth[j] - center.z) * scale);
        zA[j] = Math.max(zb + 0.045, (aSmooth[j] - center.z) * scale);
      }

      const fin = this._createBeveledFin(
        xCenter,
        xNorm,
        thickness,
        yVals,
        zBackVals,
        zN,
        zS,
        zA,
        this.ceramicMat
      );
      this.headGroup.add(fin.group);
      this.slices.push(fin);
    }

    this.modelReady = true;
  }

  _updateSlabMorphs() {
    const a = this.anger;
    const s = this.smile;

    for (let k = 0; k < this.slices.length; k++) {
      const fin = this.slices[k];
      const zN = fin.zNeutral;
      const dS = fin.zSmileDelta;
      const dA = fin.zAngerDelta;

      const wArr = fin.wallGeo.attributes.position.array;
      const wDyn = fin.wallDyn;
      for (let i = 0; i < wDyn.length; i += 3) {
        const vi = wDyn[i] * 3 + 2;
        const j = wDyn[i + 1];
        const zOff = wDyn[i + 2];
        wArr[vi] = zN[j] + dS[j] * s + dA[j] * a + zOff;
      }
      fin.wallGeo.attributes.position.needsUpdate = true;

      const rArr = fin.rimGeo.attributes.position.array;
      const rDyn = fin.rimDyn;
      for (let i = 0; i < rDyn.length; i += 3) {
        const vi = rDyn[i] * 3 + 2;
        const j = rDyn[i + 1];
        const zOff = rDyn[i + 2];
        rArr[vi] = zN[j] + dS[j] * s + dA[j] * a + zOff;
      }
      fin.rimGeo.attributes.position.needsUpdate = true;
      fin.rimGeo.computeVertexNormals();
    }
  }

  /**
   * Smooth scroll-based layer separation (0 = tightly joined, 1 = breathing gently apart).
   */
  setScrollProgress(progress) {
    // Layers gently separate mid-scroll and reconnect cleanly as Section 2 settles at 1.0!
    const bell = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
    this.targetSeparation = bell * 0.65;
  }

  _loadAndSliceModel() {
    this.ktx2Loader = new KTX2Loader()
      .setTranscoderPath('/basis/')
      .detectSupport(this.renderer);

    const loader = new GLTFLoader();
    loader.setKTX2Loader(this.ktx2Loader);
    loader.setMeshoptDecoder(MeshoptDecoder);

    loader.load(
      '/facecap.glb',
      (gltf) => {
        if (this.isDisposed) return;

        let faceMesh = null;
        gltf.scene.traverse((obj) => {
          if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
            faceMesh = obj;
          }
        });

        if (!faceMesh) {
          console.error('No morphable face mesh found in /facecap.glb');
          return;
        }

        const morphMap = this._buildMorphLookup(faceMesh.morphTargetDictionary);
        this._buildParametricSculpture(faceMesh, morphMap);

        gltf.scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      },
      undefined,
      (err) => {
        console.error('Failed to load /facecap.glb:', err);
      }
    );
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    this._onPointerMove = (e) => {
      this.pointerClient.set(e.clientX, e.clientY);
      this.pointerActive = true;

      const rect = this.container.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.48;
      const nx = Math.max(-1.0, Math.min(1.0, (e.clientX - cx) / (window.innerWidth * 0.48)));
      const ny = Math.max(-0.85, Math.min(0.85, (e.clientY - cy) / (window.innerHeight * 0.48)));
      this.targetLook.set(nx, ny);
    };

    this._onPointerLeave = () => {
      this.pointerActive = false;
      this.targetLook.set(0, 0);
      this.targetAnger = 0;
      this.targetSmile = 0;
    };

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
  }

  _updateHoverZones() {
    if (!this.pointerActive || !this.modelReady) {
      this.targetAnger = 0;
      this.targetSmile = 0;
      return;
    }

    const rect = this.container.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      this.targetAnger = 0;
      this.targetSmile = 0;
      return;
    }

    const px = this.pointerClient.x;
    const py = this.pointerClient.y;
    if (px < rect.left || px > rect.right || py < rect.top || py > rect.bottom) {
      this.targetAnger = 0;
      this.targetSmile = 0;
      return;
    }

    this._projTop.set(0, 0.96, 0.1).applyMatrix4(this.headGroup.matrixWorld).project(this.camera);
    this._projCenter.set(0, 0.28, 0.4).applyMatrix4(this.headGroup.matrixWorld).project(this.camera);
    this._projBottom.set(0, -0.95, 0.3).applyMatrix4(this.headGroup.matrixWorld).project(this.camera);

    const topY = rect.top + (-this._projTop.y * 0.5 + 0.5) * rect.height;
    const browY = rect.top + (-this._projCenter.y * 0.5 + 0.5) * rect.height;
    const chinY = rect.top + (-this._projBottom.y * 0.5 + 0.5) * rect.height + 24;
    const centerX = rect.left + (this._projCenter.x * 0.5 + 0.5) * rect.width;
    const halfW = rect.width * 0.36;

    if (Math.abs(px - centerX) <= halfW) {
      if (py >= topY - 40 && py < browY) {
        this.targetSmile = 1;
        this.targetAnger = 0;
        return;
      }
      if (py >= browY && py <= chinY) {
        this.targetAnger = 1;
        this.targetSmile = 0;
        return;
      }
    }

    this.targetAnger = 0;
    this.targetSmile = 0;
  }

  resize() {
    if (this.isDisposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.position.z = w < 380 ? 5.8 : 4.72;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
  }

  _animate(now) {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    const rect = this.container.getBoundingClientRect();
    if (rect.bottom < -40 || rect.top > window.innerHeight + 40) return;

    this._updateHoverZones();

    // Silky damped easing for pointer rotation, expressions & scroll layer breathing
    const lookLerp = 1 - Math.exp(-dt * 4.5);
    this.smoothLook.lerp(this.targetLook, lookLerp);

    const sepLerp = 1 - Math.exp(-dt * 4.0);
    this.smoothSeparation += (this.targetSeparation - this.smoothSeparation) * sepLerp;

    const exprLerp = 1 - Math.exp(-dt * 7.2);
    this.anger += (this.targetAnger - this.anger) * exprLerp;
    this.smile += (this.targetSmile - this.smile) * exprLerp;

    // Gentle museum idle floating animation
    const floatY = Math.sin(this.elapsed * 1.1) * 0.032;
    const idleYaw = Math.sin(this.elapsed * 0.55) * 0.035;
    const angerShake = this.anger > 0.05 ? Math.sin(this.elapsed * 34) * 0.004 * this.anger : 0;

    this.headGroup.position.y = -0.02 + floatY + this.smile * 0.02 - this.anger * 0.015;
    this.headGroup.position.x = angerShake;
    // Refined three-quarter gallery perspective showcasing flowing layered curvature
    this.headGroup.rotation.y = -0.34 + idleYaw + this.smoothLook.x * 0.42;
    this.headGroup.rotation.x = this.smoothLook.y * 0.16 + this.anger * 0.05 - this.smile * 0.025;
    this.headGroup.rotation.z = -this.smoothLook.x * 0.03 + Math.sin(this.elapsed * 1.8) * 0.015 * this.smile;

    // Smooth scroll-based lateral layer separation & graceful reconnection
    const sep = this.smoothSeparation;
    if (this.modelReady) {
      for (let k = 0; k < this.slices.length; k++) {
        const fin = this.slices[k];
        const waveZ = Math.sin(this.elapsed * 0.9 + fin.xNorm * 2.4) * sep * 0.055;
        fin.group.position.x = fin.xBase * (1 + sep * 0.52);
        fin.group.position.z = waveZ;
      }
    }

    // Cinematic lighting mood response
    this.pinkAccent.intensity = 5.8 + this.smile * 2.0 + this.anger * 1.2;
    this.crimsonGlow.intensity = 3.4 + this.anger * 9.5;
    this.keyLight.intensity = 2.45 + this.smile * 0.35 - this.anger * 0.2;

    if (
      this.modelReady &&
      (Math.abs(this.anger - this.prevAnger) > 0.001 ||
        Math.abs(this.smile - this.prevSmile) > 0.001)
    ) {
      this._updateSlabMorphs();
      this.prevAnger = this.anger;
      this.prevSmile = this.smile;
    }

    if (this.statusEl) {
      const mood = this.anger > 0.35 ? 'angry' : this.smile > 0.35 ? 'smiling' : 'neutral';
      if (mood !== this.lastMood) {
        this.lastMood = mood;
        if (mood === 'angry') {
          this.statusEl.textContent = 'HEY · BACK OFF';
          this.statusEl.dataset.mood = 'angry';
        } else if (mood === 'smiling') {
          this.statusEl.textContent = 'OKAY NICE · HELLO';
          this.statusEl.dataset.mood = 'smile';
        } else {
          this.statusEl.textContent = 'HOVER HEAD TO SMILE · FACE TO ANGER';
          this.statusEl.dataset.mood = 'neutral';
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerleave', this._onPointerLeave);

    if (this.ktx2Loader) this.ktx2Loader.dispose();
    if (this.envRT) this.envRT.dispose();
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    if (this.canvas.parentElement) this.canvas.parentElement.removeChild(this.canvas);
  }
}
