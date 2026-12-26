import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  MAX_IMPULSES,
  faceParticleVertexShader,
  faceParticleFragmentShader,
  mistParticleVertexShader,
  mistParticleFragmentShader,
  glowBackdropVertexShader,
  glowBackdropFragmentShader,
} from './shaders/faceParticleShader.js';

const canvas = document.getElementById('scene');
const statsPill = document.getElementById('stats-pill');
const countPill = document.getElementById('count-pill');
const stateLabel = document.getElementById('state-label');
const hintEl = document.getElementById('hud-hint');

const isLikelyMobile =
  /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
  (window.innerWidth < 768 && (navigator.hardwareConcurrency || 4) <= 4);

// ============================================================
// Renderer & HDR ACES Filmic Tone Mapping
// ============================================================
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
let maxDpr = isLikelyMobile ? 1.5 : 2.0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

// Perspective camera framed dead-center on the sculpted face
const camera = new THREE.PerspectiveCamera(
  38,
  window.innerWidth / window.innerHeight,
  0.1,
  65
);
const DEFAULT_CAM_POS = new THREE.Vector3(0, 0.04, 6.25);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.02, 0);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.rotateSpeed = 0.58;
controls.zoomSpeed = 0.85;
controls.minDistance = 2.6;
controls.maxDistance = 13.5;
controls.minPolarAngle = Math.PI * 0.14;
controls.maxPolarAngle = Math.PI * 0.86;
controls.target.copy(DEFAULT_TARGET);

// Hierarchical spatial groups for true multi-layer parallax & smooth breathing
const backdropGroup = new THREE.Group();
const sculptureGroup = new THREE.Group();
const foregroundGroup = new THREE.Group();
scene.add(backdropGroup, sculptureGroup, foregroundGroup);

// ============================================================
// Post-Processing: Selective HDR Bloom (graceful fallback!)
// ============================================================
const canUsePostFX = (() => {
  try {
    return renderer.capabilities.isWebGL2;
  } catch {
    return false;
  }
})();

let composer = null;
let bloomPass = null;
let postFXActive = false;

function initPostProcessing() {
  if (!canUsePostFX) return;
  try {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    composer.setSize(w, h);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // High threshold keeps deep obsidian blacks crisp while glowing crests shimmer softly
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)),
      0.24, // strength
      0.38, // radius
      1.08  // threshold
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    postFXActive = true;
  } catch (err) {
    console.warn('HDR Bloom fallback engaged:', err);
    composer = null;
    bloomPass = null;
    postFXActive = false;
  }
}
initPostProcessing();

// ============================================================
// Volumetric Backdrop with Subtle Animated God-Rays
// ============================================================
const glowUniforms = {
  uTime: { value: 0 },
  uLightAngle: { value: -0.35 },
  uPulseGlow: { value: 0 },
  uExplode: { value: 0 },
};
const glowMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(11.5, 9.8),
  new THREE.ShaderMaterial({
    vertexShader: glowBackdropVertexShader,
    fragmentShader: glowBackdropFragmentShader,
    uniforms: glowUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
glowMesh.position.set(0, 0.14, -2.15);
backdropGroup.add(glowMesh);

// ============================================================
// Simulation State & Uniforms
// ============================================================
const FORMATIONS = ['FACE', 'CORE', 'HELIX', 'VORTEX'];
const MODE_MAP = { repel: 0, attract: 1, swirl: 2 };

const impulseArray = Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4(0, 0, 99, 0));
const impulseVelArray = Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4(0, 0, 0.36, 0));
let impulseWriteIdx = 0;

const keyLightDir = new THREE.Vector3(-0.35, 0.72, 1.05).normalize();
const fillLightDir = new THREE.Vector3(0.86, -0.34, 0.58).normalize();
const rimLightDir = new THREE.Vector3(0.18, 0.85, -0.72).normalize();

const state = {
  jiggleForce: 1.15,
  springBounce: 1.05,
  swarmDrift: 1.0,
  bloomStrength: 0.24,
  lightAngle: -0.35,
  depthScale: 1.0,
  mode: 'repel', // 'repel' | 'attract' | 'swirl'
  quality: 'auto', // 'auto' | 'high' | 'eco'
  effectiveQuality: isLikelyMobile ? 'eco' : 'high',

  // Cinematic state machine
  activeState: 'idle', // 'idle' | 'pulse' | 'explode' | 'reconstruct' | 'morph'
  introProgress: 0,
  explodeValue: 0,
  explodeTarget: 0,
  morphFrom: 0,
  morphTo: 0,
  morphMix: 1.0,

  // Camera & interaction
  userInteracting: false,
  isPointerDown: false,
  isDraggingOrbit: false,
  pointerDownPos: new THREE.Vector2(),
  resetTween: 0,
  resetStartPos: new THREE.Vector3(),
  resetStartTarget: new THREE.Vector3(),
};

const uniforms = {
  uTime: { value: 0 },
  uIntro: { value: 0 },
  uJiggleForce: { value: state.jiggleForce },
  uSpringBounce: { value: state.springBounce },
  uSwarmDrift: { value: state.swarmDrift },
  uDepthScale: { value: state.depthScale },
  uMouseParallax: { value: new THREE.Vector2(0, 0) },
  uExplode: { value: 0 },
  uMorphMix: { value: 1.0 },
  uMorphFrom: { value: 0 },
  uMorphTo: { value: 0 },
  uInteractionMode: { value: 0 },
  uImpulses: { value: impulseArray },
  uImpulseVel: { value: impulseVelArray },
  uShockwave: { value: new THREE.Vector4(0, 0, 99, 0) },
  uKeyLightDir: { value: keyLightDir.clone() },
  uFillLightDir: { value: fillLightDir.clone() },
  uRimLightDir: { value: rimLightDir.clone() },
  uCameraPos: { value: camera.position.clone() },
  uBloomGain: { value: state.bloomStrength },
  uUseHDR: { value: postFXActive ? 1.0 : 0.0 },
};

const mistUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, maxDpr) },
  uSwarmDrift: { value: state.swarmDrift },
  uExplode: { value: 0 },
  uPulseWave: { value: 0 },
};

function updateLights(elapsed = 0) {
  const ang = state.lightAngle;
  keyLightDir
    .set(Math.sin(ang) * 1.18, 0.68 - Math.abs(ang) * 0.07, Math.cos(ang) * 0.95 + 0.36)
    .normalize();
  uniforms.uKeyLightDir.value.copy(keyLightDir);

  // Subtle living rim-light orbit around crown & cheekbones
  const rimSwirl = Math.sin(elapsed * 0.28) * 0.42;
  rimLightDir
    .set(Math.sin(rimSwirl) * 0.85, 0.84, -0.68 + Math.cos(rimSwirl) * 0.14)
    .normalize();
  uniforms.uRimLightDir.value.copy(rimLightDir);

  glowUniforms.uLightAngle.value = ang;
}
updateLights(0);

// Keep references for dynamic quality scaling
let heroMesh = null;
let heroFullCount = 0;
let heroEcoCount = 0;
let activeMeta = null;

function applyQuality(mode) {
  state.effectiveQuality = mode;
  const isEco = mode === 'eco';

  maxDpr = isEco ? 1.25 : (isLikelyMobile ? 1.5 : 2.0);
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  mistUniforms.uPixelRatio.value = dpr;

  const useBloom = !isEco && postFXActive && state.bloomStrength > 0.005;
  uniforms.uUseHDR.value = useBloom ? 1.0 : 0.0;
  if (bloomPass) {
    bloomPass.strength = state.bloomStrength;
    composer.setPixelRatio(dpr);
  }

  if (heroMesh && heroFullCount > 0) {
    // Keep 100% of sculpted face core untouched; eco mode trims only distant hair/halo overflow
    heroMesh.geometry.instanceCount = isEco ? heroEcoCount : heroFullCount;
    if (countPill) {
      const shown = isEco ? heroEcoCount : heroFullCount;
      countPill.textContent = `${(shown / 1000).toFixed(1)}K`;
    }
  }
}

// ============================================================
// Build Foreground Floating Bokeh Depth Layer
// ============================================================
function createForegroundBokehLayer() {
  const count = 95;
  const pos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const alphas = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = 1.4 + rand() * 3.1;
    pos[i * 3] = Math.cos(angle) * rad * 1.15;
    pos[i * 3 + 1] = Math.sin(angle) * rad * 0.85;
    pos[i * 3 + 2] = 1.6 + rand() * 2.6; // closer to camera than hero sculpture!

    sizes[i] = 0.045 + rand() * 0.085;
    seeds[i] = rand();
    alphas[i] = 0.06 + rand() * 0.14;
    speeds[i] = 0.35 + rand() * 0.65;

    const cMix = rand();
    colors[i * 3] = 0.52 + cMix * 0.35;
    colors[i * 3 + 1] = 0.78 + cMix * 0.18;
    colors[i * 3 + 2] = 0.96 + cMix * 0.04;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: mistParticleVertexShader,
    fragmentShader: mistParticleFragmentShader,
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  foregroundGroup.add(new THREE.Points(geo, mat));
}
createForegroundBokehLayer();

// ============================================================
// Load Particle Face Dataset (compatible with all meta schemas)
// ============================================================
async function loadFaceParticles() {
  const [metaRes, binRes] = await Promise.all([
    fetch('./data/meta.json'),
    fetch('./data/face_particles.bin'),
  ]);
  if (!metaRes.ok || !binRes.ok) {
    throw new Error('Failed to load face particle dataset.');
  }

  const meta = await metaRes.json();
  activeMeta = meta;
  const floats = new Float32Array(await binRes.arrayBuffer());
  const totalCount = meta.count;
  const stride = meta.stride || 14;

  // Partition hero 3D micro-cubes (layer 0 = face, layer 1 = halo/hair)
  // vs gossamer volumetric mist points (layer 2 = dust/smoke)
  const heroIndices = [];
  const mistIndices = [];
  for (let i = 0; i < totalCount; i++) {
    const layer = floats[i * stride + 13];
    if (layer > 1.5) {
      mistIndices.push(i);
    } else {
      heroIndices.push(i);
    }
  }

  // Sort so ALL face particles (layer 0) sit first, ensuring Eco mode preserves 100% face detail!
  heroIndices.sort((a, b) => floats[a * stride + 13] - floats[b * stride + 13]);

  const faceCount = meta.faceCount ?? meta.coreCount ?? heroIndices.length;
  heroFullCount = heroIndices.length;
  // In Eco mode keep 100% of face + ~30% of surrounding hair/halo shards
  heroEcoCount = Math.min(heroFullCount, Math.round(faceCount + Math.max(heroFullCount - faceCount, 0) * 0.30));

  // Pack hero instanced attributes
  const hPos = new Float32Array(heroFullCount * 3);
  const hNorm = new Float32Array(heroFullCount * 3);
  const hCol = new Float32Array(heroFullCount * 3);
  const hSize = new Float32Array(heroFullCount);
  const hAo = new Float32Array(heroFullCount);
  const hDrift = new Float32Array(heroFullCount);
  const hSeed = new Float32Array(heroFullCount);
  const hLayer = new Float32Array(heroFullCount);
  const hIdxNorm = new Float32Array(heroFullCount);

  for (let j = 0; j < heroFullCount; j++) {
    const o = heroIndices[j] * stride;
    const j3 = j * 3;
    hPos[j3] = floats[o];
    hPos[j3 + 1] = floats[o + 1];
    hPos[j3 + 2] = floats[o + 2];

    hNorm[j3] = floats[o + 3];
    hNorm[j3 + 1] = floats[o + 4];
    hNorm[j3 + 2] = floats[o + 5];

    hCol[j3] = floats[o + 6];
    hCol[j3 + 1] = floats[o + 7];
    hCol[j3 + 2] = floats[o + 8];

    hSize[j] = floats[o + 9];
    hAo[j] = floats[o + 10];
    hDrift[j] = floats[o + 11];
    hSeed[j] = floats[o + 12];
    hLayer[j] = floats[o + 13];
    hIdxNorm[j] = j / Math.max(heroFullCount - 1, 1);
  }

  const baseCube = new THREE.BoxGeometry(1, 1, 1);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseCube.index;
  instGeo.attributes.position = baseCube.attributes.position;
  instGeo.attributes.normal = baseCube.attributes.normal;

  instGeo.setAttribute('aHomePos', new THREE.InstancedBufferAttribute(hPos, 3));
  instGeo.setAttribute('aFaceNormal', new THREE.InstancedBufferAttribute(hNorm, 3));
  instGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(hCol, 3));
  instGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(hSize, 1));
  instGeo.setAttribute('aAo', new THREE.InstancedBufferAttribute(hAo, 1));
  instGeo.setAttribute('aDrift', new THREE.InstancedBufferAttribute(hDrift, 1));
  instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(hSeed, 1));
  instGeo.setAttribute('aLayer', new THREE.InstancedBufferAttribute(hLayer, 1));
  instGeo.setAttribute('aIndexNorm', new THREE.InstancedBufferAttribute(hIdxNorm, 1));

  const heroMat = new THREE.ShaderMaterial({
    vertexShader: faceParticleVertexShader,
    fragmentShader: faceParticleFragmentShader,
    uniforms,
    side: THREE.FrontSide,
    transparent: false,
    depthTest: true,
    depthWrite: true,
  });

  heroMesh = new THREE.Mesh(instGeo, heroMat);
  heroMesh.frustumCulled = false;
  sculptureGroup.add(heroMesh);
  baseCube.dispose();

  // Build volumetric mist/smoke layer from layer 2 particles!
  if (mistIndices.length > 0) {
    const mc = mistIndices.length;
    const mPos = new Float32Array(mc * 3);
    const mSize = new Float32Array(mc);
    const mSeed = new Float32Array(mc);
    const mAlpha = new Float32Array(mc);
    const mCol = new Float32Array(mc * 3);
    const mSpeed = new Float32Array(mc);

    for (let k = 0; k < mc; k++) {
      const o = mistIndices[k] * stride;
      const k3 = k * 3;
      mPos[k3] = floats[o];
      mPos[k3 + 1] = floats[o + 1];
      mPos[k3 + 2] = floats[o + 2] - 0.35;

      // Soften raw oversized smoke blocks into whisper-soft atmospheric puffs
      const rawSz = floats[o + 9];
      mSize[k] = Math.min(Math.max(rawSz * 1.25, 0.026), 0.18);
      mSeed[k] = floats[o + 12];
      mAlpha[k] = rawSz > 0.04 ? 0.038 : 0.14;
      mSpeed[k] = 0.25 + floats[o + 12] * 0.75;

      mCol[k3] = Math.min(floats[o + 6] * 0.72 + 0.06, 0.9);
      mCol[k3 + 1] = Math.min(floats[o + 7] * 0.90 + 0.10, 0.98);
      mCol[k3 + 2] = Math.min(floats[o + 8] * 1.12 + 0.16, 1.0);
    }

    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    mistGeo.setAttribute('aSize', new THREE.BufferAttribute(mSize, 1));
    mistGeo.setAttribute('aSeed', new THREE.BufferAttribute(mSeed, 1));
    mistGeo.setAttribute('aAlpha', new THREE.BufferAttribute(mAlpha, 1));
    mistGeo.setAttribute('aColor', new THREE.BufferAttribute(mCol, 3));
    mistGeo.setAttribute('aSpeed', new THREE.BufferAttribute(mSpeed, 1));

    const mistMat = new THREE.ShaderMaterial({
      vertexShader: mistParticleVertexShader,
      fragmentShader: mistParticleFragmentShader,
      uniforms: mistUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    sculptureGroup.add(new THREE.Points(mistGeo, mistMat));
  }

  applyQuality(state.effectiveQuality);
  return { meta, heroFullCount, mistCount: mistIndices.length };
}

// ============================================================
// Cinematic State Triggers & HUD Synchronization
// ============================================================
const dockBtns = Array.from(document.querySelectorAll('.dock-btn'));
const morphBtns = Array.from(document.querySelectorAll('#morph-group .seg-btn'));
const modeBtns = Array.from(document.querySelectorAll('#mode-group .seg-btn'));
const qualityBtns = Array.from(document.querySelectorAll('#quality-group .seg-btn'));

function updateHUDLabels() {
  const formName = FORMATIONS[state.morphTo] || 'FACE';
  stateLabel.textContent = `${state.activeState.toUpperCase()} · ${formName}`;

  dockBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.state === state.activeState);
  });
  morphBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.morph) === state.morphTo);
  });
}

function triggerShockwave(x = 0, y = 0.05, strength = 1.15) {
  uniforms.uShockwave.value.set(x, y, 0.0, strength);
}

function setMorphFormation(targetIndex) {
  const next = Math.max(0, Math.min(3, targetIndex));
  if (next === state.morphTo && state.morphMix >= 0.99) {
    // Still offer a subtle energy pulse on re-click
    triggerShockwave(0, 0.04, 0.85);
    return;
  }
  state.morphFrom = state.morphMix < 0.5 ? state.morphFrom : state.morphTo;
  state.morphTo = next;
  state.morphMix = 0.0;
  uniforms.uMorphFrom.value = state.morphFrom;
  uniforms.uMorphTo.value = state.morphTo;
  uniforms.uMorphMix.value = 0.0;
  // Pull particles gently together if exploded so morph reads dramatically
  state.explodeTarget = 0;
  state.activeState = 'morph';
  updateHUDLabels();
}

function triggerState(nextState) {
  if (nextState === 'idle') {
    state.explodeTarget = 0;
    state.activeState = 'idle';
  } else if (nextState === 'pulse') {
    state.explodeTarget = 0;
    state.activeState = 'pulse';
    triggerShockwave(0, 0.05, 1.32);
    // Return highlight smoothly to idle after pulse travels
    clearTimeout(triggerState._pulseTimer);
    triggerState._pulseTimer = setTimeout(() => {
      if (state.activeState === 'pulse') {
        state.activeState = 'idle';
        updateHUDLabels();
      }
    }, 2400);
  } else if (nextState === 'explode') {
    state.explodeTarget = 1.0;
    state.activeState = 'explode';
    triggerShockwave(0, 0.02, 1.25);
  } else if (nextState === 'reconstruct') {
    // If already mostly assembled, kick off a brief poetic burst before magnetic assembly!
    if (state.explodeValue < 0.25) {
      state.explodeValue = 0.88;
      uniforms.uExplode.value = 0.88;
    }
    state.explodeTarget = 0.0;
    state.activeState = 'reconstruct';
    clearTimeout(triggerState._reconTimer);
    triggerState._reconTimer = setTimeout(() => {
      if (state.activeState === 'reconstruct' && state.explodeTarget === 0) {
        state.activeState = 'idle';
        updateHUDLabels();
      }
    }, 2200);
  } else if (nextState === 'morph') {
    const nextForm = (state.morphTo + 1) % FORMATIONS.length;
    setMorphFormation(nextForm);
    return;
  }
  updateHUDLabels();
}

// ============================================================
// Smooth Pointer Interaction & Raycasted Face Plane
// ============================================================
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2(99, 99);
const hitPoint = new THREE.Vector3();
const localPlane = new THREE.Plane();
const planeNormal = new THREE.Vector3();
const planePoint = new THREE.Vector3();
const invSculptureMatrix = new THREE.Matrix4();

const curLocalPos = new THREE.Vector2();
const smoothLocalPos = new THREE.Vector2();
const prevSmoothPos = new THREE.Vector2();
const targetParallax = new THREE.Vector2();
const smoothedParallax = new THREE.Vector2();
let hasLastHit = false;
let lastSpawnTime = 0;

function projectPointerToFacePlane(clientX, clientY) {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  targetParallax.set(ndc.x, ndc.y);

  raycaster.setFromCamera(ndc, camera);
  sculptureGroup.updateMatrixWorld();

  planeNormal.set(0, 0, 1).transformDirection(sculptureGroup.matrixWorld);
  planePoint.set(0, 0, 0.25).applyMatrix4(sculptureGroup.matrixWorld);
  localPlane.setFromNormalAndCoplanarPoint(planeNormal, planePoint);

  if (!raycaster.ray.intersectPlane(localPlane, hitPoint)) return false;
  invSculptureMatrix.copy(sculptureGroup.matrixWorld).invert();
  hitPoint.applyMatrix4(invSculptureMatrix);
  curLocalPos.set(hitPoint.x, hitPoint.y);
  return true;
}

function spawnImpulse(x, y, vx, vy, strength, radius) {
  const imp = impulseArray[impulseWriteIdx];
  const vel = impulseVelArray[impulseWriteIdx];
  const modeVal = MODE_MAP[state.mode] ?? 0;
  const sign = modeVal === 1 ? -1.0 : 1.0;

  imp.set(x, y, 0.0, strength * sign);
  vel.set(vx, vy, radius, modeVal);
  impulseWriteIdx = (impulseWriteIdx + 1) % MAX_IMPULSES;
}

window.addEventListener('pointermove', (e) => {
  if (e.target.closest('.hud-controls') || e.target.closest('.state-dock')) return;

  const hit = projectPointerToFacePlane(e.clientX, e.clientY);
  if (!hit) return;

  if (state.isPointerDown) {
    if (state.pointerDownPos.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) > 6) {
      state.isDraggingOrbit = true;
    }
  }

  if (!hasLastHit) {
    smoothLocalPos.copy(curLocalPos);
    prevSmoothPos.copy(curLocalPos);
    hasLastHit = true;
  }
});

window.addEventListener('pointerleave', () => {
  hasLastHit = false;
  targetParallax.set(0, 0);
});

canvas.addEventListener('pointerdown', (e) => {
  state.isPointerDown = true;
  state.isDraggingOrbit = false;
  state.resetTween = 0; // cancel any reset tween on user drag
  state.pointerDownPos.set(e.clientX, e.clientY);
  projectPointerToFacePlane(e.clientX, e.clientY);
  if (hintEl) hintEl.style.opacity = '0.16';
});

window.addEventListener('pointerup', (e) => {
  if (state.isPointerDown && !state.isDraggingOrbit && e.target === canvas) {
    if (projectPointerToFacePlane(e.clientX, e.clientY)) {
      triggerShockwave(curLocalPos.x, curLocalPos.y, 1.25);
      spawnImpulse(curLocalPos.x, curLocalPos.y, 0, 0, 1.35, 0.52);
    } else {
      triggerShockwave(0, 0.05, 1.05);
    }
  }
  state.isPointerDown = false;
  state.isDraggingOrbit = false;
});

controls.addEventListener('start', () => {
  state.userInteracting = true;
  state.resetTween = 0;
});
controls.addEventListener('end', () => {
  state.userInteracting = false;
});

// ============================================================
// HUD Controls & Keyboard Shortcuts Wiring
// ============================================================
dockBtns.forEach((btn) => {
  btn.addEventListener('click', () => triggerState(btn.dataset.state));
});

morphBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMorphFormation(Number(btn.dataset.morph)));
});

modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.mode = btn.dataset.mode;
    uniforms.uInteractionMode.value = MODE_MAP[state.mode] ?? 0;
    modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

qualityBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.quality = btn.dataset.quality;
    qualityBtns.forEach((b) => b.classList.toggle('active', b === btn));
    if (state.quality === 'auto') {
      applyQuality(isLikelyMobile ? 'eco' : 'high');
    } else {
      applyQuality(state.quality);
    }
  });
});

const panel = document.getElementById('controls-panel');
const toggleBtn = document.getElementById('controls-toggle');
toggleBtn.addEventListener('click', () => {
  const collapsed = panel.dataset.collapsed === 'true';
  panel.dataset.collapsed = collapsed ? 'false' : 'true';
  toggleBtn.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
  if (hintEl) hintEl.style.opacity = collapsed ? '0' : '0.34';
});

function bindSlider(inputId, outputId, onChange) {
  const el = document.getElementById(inputId);
  const out = document.getElementById(outputId);
  el.addEventListener('input', () => {
    const v = parseFloat(el.value);
    if (out) out.textContent = v.toFixed(2);
    onChange(v);
  });
}

bindSlider('ctrl-force', 'val-force', (v) => {
  state.jiggleForce = v;
  uniforms.uJiggleForce.value = v;
});
bindSlider('ctrl-bounce', 'val-bounce', (v) => {
  state.springBounce = v;
  uniforms.uSpringBounce.value = v;
});
bindSlider('ctrl-swarm', 'val-swarm', (v) => {
  state.swarmDrift = v;
  uniforms.uSwarmDrift.value = v;
  mistUniforms.uSwarmDrift.value = v;
});
bindSlider('ctrl-bloom', 'val-bloom', (v) => {
  state.bloomStrength = v;
  uniforms.uBloomGain.value = v;
  if (bloomPass) {
    bloomPass.strength = v;
    const useBloom = state.effectiveQuality !== 'eco' && postFXActive && v > 0.005;
    uniforms.uUseHDR.value = useBloom ? 1.0 : 0.0;
  }
});
bindSlider('ctrl-light', 'val-light', (v) => {
  state.lightAngle = v;
  updateLights(uniforms.uTime.value);
});
bindSlider('ctrl-depth', 'val-depth', (v) => {
  state.depthScale = v;
  uniforms.uDepthScale.value = v;
});

function resetExperience() {
  state.resetStartPos.copy(camera.position);
  state.resetStartTarget.copy(controls.target);
  state.resetTween = 0.001;
  targetParallax.set(0, 0);
  state.explodeTarget = 0;
  if (state.morphTo !== 0) {
    setMorphFormation(0);
  }
  triggerShockwave(0, 0.05, 0.9);
  state.activeState = 'idle';
  updateHUDLabels();
}

document.getElementById('btn-reset').addEventListener('click', resetExperience);

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === '1') triggerState('idle');
  else if (e.key === '2' || e.code === 'Space') {
    e.preventDefault();
    triggerState('pulse');
  } else if (e.key === '3') triggerState('explode');
  else if (e.key === '4') triggerState('reconstruct');
  else if (e.key === '5') triggerState('morph');
  else if (e.key.toLowerCase() === 'r') resetExperience();
  else if (e.key.toLowerCase() === 'm') {
    const modes = ['repel', 'attract', 'swirl'];
    const next = modes[(modes.indexOf(state.mode) + 1) % modes.length];
    state.mode = next;
    uniforms.uInteractionMode.value = MODE_MAP[next];
    modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === next));
  }
});

// Intelligent resize handler updating renderer, camera, bloom composer & DPR
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  mistUniforms.uPixelRatio.value = dpr;

  if (composer) {
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
  }
}
window.addEventListener('resize', handleResize);

// ============================================================
// Main Animation Loop (Silky Frame Interpolation + Adaptive Quality)
// ============================================================
let lastTime = performance.now() * 0.001;
let fpsFrames = 0;
let fpsAccum = 0;
let lowFpsStreak = 0;
let loaded = false;

function animate() {
  requestAnimationFrame(animate);

  const now = performance.now() * 0.001;
  const dt = Math.min(Math.max(now - lastTime, 0.001), 0.05);
  lastTime = now;

  // Advance master clocks
  uniforms.uTime.value += dt;
  const t = uniforms.uTime.value;
  glowUniforms.uTime.value = t;
  mistUniforms.uTime.value = t;

  updateLights(t);

  // Intro magnetic materialize animation
  if (loaded && state.introProgress < 1.0) {
    state.introProgress = Math.min(state.introProgress + dt * 0.58, 1.0);
    uniforms.uIntro.value = state.introProgress;
  }

  // Smooth Explode / Reconstruct physics interpolation
  const expSpeed = state.explodeTarget > state.explodeValue ? 2.4 : 1.75;
  state.explodeValue += (state.explodeTarget - state.explodeValue) * Math.min(dt * expSpeed, 1.0);
  if (Math.abs(state.explodeTarget - state.explodeValue) < 0.0015) {
    state.explodeValue = state.explodeTarget;
  }
  uniforms.uExplode.value = state.explodeValue;
  mistUniforms.uExplode.value = state.explodeValue;
  glowUniforms.uExplode.value = state.explodeValue;

  // Smooth staggered Morph progression (snappy, fluid liquid-light transition!)
  if (state.morphMix < 1.0) {
    state.morphMix = Math.min(state.morphMix + dt * 0.95, 1.0);
    uniforms.uMorphMix.value = state.morphMix;
    if (state.morphMix >= 1.0 && state.activeState === 'morph') {
      state.activeState = 'idle';
      updateHUDLabels();
    }
  }

  // Smooth interpolated cursor wake (silky ripples even on choppy trackpads!)
  if (hasLastHit && !state.isDraggingOrbit) {
    smoothLocalPos.lerp(curLocalPos, Math.min(dt * 18.0, 1.0));
    const dx = smoothLocalPos.x - prevSmoothPos.x;
    const dy = smoothLocalPos.y - prevSmoothPos.y;
    const speed = Math.hypot(dx, dy);

    if (speed > 0.008 && now - lastSpawnTime > 0.020) {
      const clamped = Math.min(speed, 0.42);
      const vx = speed > 1e-4 ? (dx / speed) * Math.min(clamped * 4.5, 1.3) : 0;
      const vy = speed > 1e-4 ? (dy / speed) * Math.min(clamped * 4.5, 1.3) : 0;
      const strength = Math.min(0.38 + clamped * 3.1, 1.02);
      const radius = 0.27 + Math.min(clamped * 0.44, 0.18);
      spawnImpulse(smoothLocalPos.x, smoothLocalPos.y, vx, vy, strength, radius);
      lastSpawnTime = now;
    }
    prevSmoothPos.copy(smoothLocalPos);
  }

  // Advance damped-spring impulse ages
  for (let i = 0; i < MAX_IMPULSES; i++) {
    const imp = impulseArray[i];
    if (imp.w !== 0 && imp.z < 3.0) {
      imp.z += dt;
      if (imp.z >= 2.65) imp.w = 0;
    }
  }

  // Advance energy pulse shockwave & sync backdrop / mist flare
  let pulseGlow = 0;
  if (uniforms.uShockwave.value.w > 0) {
    uniforms.uShockwave.value.z += dt;
    const pAge = uniforms.uShockwave.value.z;
    pulseGlow = Math.exp(-pAge * 1.35) * uniforms.uShockwave.value.w;
    if (pAge > 3.6) uniforms.uShockwave.value.w = 0;
  }
  glowUniforms.uPulseGlow.value = pulseGlow;
  mistUniforms.uPulseWave.value = pulseGlow;

  // Smooth camera reset tween
  if (state.resetTween > 0) {
    state.resetTween = Math.min(state.resetTween + dt * 1.55, 1.0);
    const e = 1 - Math.pow(1 - state.resetTween, 3);
    camera.position.lerpVectors(state.resetStartPos, DEFAULT_CAM_POS, e);
    controls.target.lerpVectors(state.resetStartTarget, DEFAULT_TARGET, e);
    if (state.resetTween >= 1.0) state.resetTween = 0;
  }

  // Subtle cinematic breathing & multi-depth pointer parallax (never fights OrbitControls!)
  const pScale = state.userInteracting ? 0.0 : 1.0;
  smoothedParallax.lerp(
    new THREE.Vector2(targetParallax.x * pScale, targetParallax.y * pScale),
    Math.min(dt * 3.8, 1.0)
  );
  uniforms.uMouseParallax.value.copy(smoothedParallax);

  const idleYaw = Math.sin(t * 0.34) * 0.055 + Math.sin(t * 0.17 + 0.8) * 0.025;
  const idlePitch = Math.sin(t * 0.25 + 1.2) * 0.028;

  // Hero layer: graceful tracking tilt + floating breathe
  const targetRotY = smoothedParallax.x * 0.22 + idleYaw;
  const targetRotX = -smoothedParallax.y * 0.14 + idlePitch;
  sculptureGroup.rotation.y += (targetRotY - sculptureGroup.rotation.y) * Math.min(dt * 4.5, 1.0);
  sculptureGroup.rotation.x += (targetRotX - sculptureGroup.rotation.x) * Math.min(dt * 4.5, 1.0);
  sculptureGroup.position.y = Math.sin(t * 0.68) * 0.036;

  // Deep backdrop drifts opposite subtly for astonishing 3D depth separation
  backdropGroup.position.x = -smoothedParallax.x * 0.22;
  backdropGroup.position.y = -smoothedParallax.y * 0.14;

  // Foreground bokeh drifts slightly faster with cursor
  foregroundGroup.position.x = smoothedParallax.x * 0.28;
  foregroundGroup.position.y = smoothedParallax.y * 0.18 + Math.sin(t * 0.42) * 0.04;
  foregroundGroup.rotation.z = Math.sin(t * 0.14) * 0.04;

  controls.update();
  uniforms.uCameraPos.value.copy(camera.position);

  // Render via HDR selective bloom composer or blazing-fast direct fallback
  const useBloom = state.effectiveQuality !== 'eco' && postFXActive && state.bloomStrength > 0.005;
  if (useBloom && composer) {
    uniforms.uUseHDR.value = 1.0;
    composer.render();
  } else {
    uniforms.uUseHDR.value = 0.0;
    renderer.render(scene, camera);
  }

  // Telemetry & gentle Auto adaptive fallback (never triggers artificially on headless 30fps cap for Eco override)
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    statsPill.textContent = `${fps} FPS`;

    if (state.quality === 'auto' && loaded && state.introProgress >= 1.0) {
      if (fps < 22) {
        lowFpsStreak++;
        if (lowFpsStreak >= 4 && state.effectiveQuality !== 'eco') {
          applyQuality('eco');
          lowFpsStreak = 0;
        }
      } else {
        lowFpsStreak = 0;
      }
    }

    fpsFrames = 0;
    fpsAccum = 0;
  }
}

loadFaceParticles()
  .then(({ meta, heroFullCount: hc, mistCount }) => {
    loaded = true;
    console.info(
      `AETHER · 02 loaded ${meta.count.toLocaleString()} total particles (${hc.toLocaleString()} 3D micro-crystals, ${mistCount.toLocaleString()} volumetric mist puffs).`
    );
  })
  .catch((err) => {
    console.error(err);
    statsPill.textContent = 'LOAD ERR';
  });

animate();
