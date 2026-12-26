import './styles.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { FluidBackground } from './fluidBackground.js';
import { PortraitDepthView } from './portraitDepth.js';
import { MonochromeFluidBackground } from './bwFluid.js';
import { TunnelScene } from './tunnelScene.js';
import { TomWorldScene } from './tomScene.js';

gsap.registerPlugin(ScrollTrigger);

// 1. Procedural Three.js fluid silk shader (morphs purple -> black & crimson red)
const canvas = document.getElementById('fluid-canvas');
const fluidBg = new FluidBackground(canvas);

// 1b. WebGL 2.5D depth-map head turn + pixel-locked eye tracking + natural blinking
const portraitFrame = document.getElementById('portrait-frame');
const portraitView = new PortraitDepthView(portraitFrame);

// 1c. Mostly-black + subtle white blurred WebGL shader scoped to Section 5 (#projects)
const bwCanvas = document.getElementById('bw-fluid-canvas');
const bwFluidBg = bwCanvas ? new MonochromeFluidBackground(bwCanvas) : null;

// 1d. Fast pure spiral-gradient warp tunnel portal (Section 6) -> Tom's World (Section 7)
const tunnelCanvas = document.getElementById('tunnel-canvas');
const tunnelScene = tunnelCanvas ? new TunnelScene(tunnelCanvas, null, null) : null;

const tomCanvas = document.getElementById('tom-canvas');
const tomHintEl = document.getElementById('tom-hint');
const tomChargedCueEl = document.getElementById('tom-charged-cue');
const tomHudEl = document.getElementById('tom-hud');
const tomDotEl = document.getElementById('tom-dot');
const tomHiBubbleEl = document.getElementById('tom-hi-bubble');
const tomScene = tomCanvas
  ? new TomWorldScene(tomCanvas, tomHintEl, tomChargedCueEl, tomHudEl, tomDotEl, tomHiBubbleEl)
  : null;

// 2. Ultra-smooth inertia scrolling with Lenis synced to GSAP ScrollTrigger
const lenis = new Lenis({
  duration: 1.25,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smoothWheel: true,
  touchMultiplier: 1.5,
});

lenis.on('scroll', ScrollTrigger.update);

const onTick = (time) => {
  lenis.raf(time * 1000);
};
gsap.ticker.add(onTick);
gsap.ticker.lagSmoothing(0);

// 3. Initial Hero Entrance Animation (silky lift)
const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
intro
  .from('.hero-title', {
    y: 28,
    opacity: 0,
    duration: 1.1,
    delay: 0.1,
  })
  .from(
    '.hero-subtitle',
    {
      y: 16,
      opacity: 0,
      duration: 0.85,
    },
    '-=0.72'
  );

// 3a. Glass distortion & cursor-tracking prism highlight on Hero name hover
const heroTitleWrap = document.getElementById('hero-title-wrap');
const heroTitle = document.getElementById('hero-title');
const glassTurb = document.getElementById('glass-turb');
const glassDisp = document.getElementById('glass-disp');

let glassRaf = null;
let glassTarget = 0;
let glassCurrent = 0;
let gxTarget = 50;
let gyTarget = 50;
let gxCurrent = 50;
let gyCurrent = 50;
let glassLastTime = performance.now();
let glassFilterActive = false;

const onHeroGlassEnter = (e) => {
  if (!heroTitleWrap || !heroTitle) return;
  const rect = heroTitle.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    gxTarget = ((e.clientX - rect.left) / rect.width) * 100;
    gyTarget = ((e.clientY - rect.top) / rect.height) * 100;
    gxCurrent = gxTarget;
    gyCurrent = gyTarget;
    heroTitle.style.setProperty('--gx', `${gxCurrent.toFixed(2)}%`);
    heroTitle.style.setProperty('--gy', `${gyCurrent.toFixed(2)}%`);
  }
  heroTitleWrap.classList.add('is-glass');
  glassTarget = 1;
};

const onHeroGlassMove = (e) => {
  if (!heroTitle) return;
  const rect = heroTitle.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    gxTarget = ((e.clientX - rect.left) / rect.width) * 100;
    gyTarget = ((e.clientY - rect.top) / rect.height) * 100;
  }
};

const onHeroGlassLeave = () => {
  if (!heroTitleWrap) return;
  heroTitleWrap.classList.remove('is-glass');
  glassTarget = 0;
};

if (heroTitleWrap && heroTitle && glassTurb && glassDisp) {
  heroTitleWrap.addEventListener('pointerenter', onHeroGlassEnter, { passive: true });
  heroTitleWrap.addEventListener('pointermove', onHeroGlassMove, { passive: true });
  heroTitleWrap.addEventListener('pointerleave', onHeroGlassLeave, { passive: true });

  const tickGlass = (now) => {
    glassRaf = requestAnimationFrame(tickGlass);
    const dt = Math.min((now - glassLastTime) * 0.001, 0.05);
    glassLastTime = now;

    if (window.scrollY > window.innerHeight * 1.15 && glassTarget === 0 && glassCurrent < 0.005) {
      return;
    }

    const strengthLerp = 1 - Math.exp(-dt * 8.5);
    const posLerp = 1 - Math.exp(-dt * 12.0);
    glassCurrent += (glassTarget - glassCurrent) * strengthLerp;
    gxCurrent += (gxTarget - gxCurrent) * posLerp;
    gyCurrent += (gyTarget - gyCurrent) * posLerp;

    if (glassCurrent > 0.008) {
      const t = now * 0.001;
      const fx = 0.0075 + Math.sin(t * 1.4) * 0.002;
      const fy = 0.0135 + Math.cos(t * 1.1) * 0.0035;
      glassTurb.setAttribute('baseFrequency', `${fx.toFixed(4)} ${fy.toFixed(4)}`);
      glassDisp.setAttribute('scale', (glassCurrent * 9.5).toFixed(2));
      heroTitle.style.setProperty('--gx', `${gxCurrent.toFixed(2)}%`);
      heroTitle.style.setProperty('--gy', `${gyCurrent.toFixed(2)}%`);
      heroTitle.style.scale = (1 + glassCurrent * 0.022).toFixed(4);
      if (!glassFilterActive) {
        heroTitle.style.filter = 'url(#hero-glass-filter)';
        glassFilterActive = true;
      }
    } else if (glassFilterActive) {
      glassCurrent = 0;
      glassDisp.setAttribute('scale', '0');
      heroTitle.style.filter = 'none';
      heroTitle.style.scale = '1';
      glassFilterActive = false;
    }
  };
  glassRaf = requestAnimationFrame(tickGlass);
}

// 3b. Smooth Figma-style wandering multiplayer fake cursors on the Hero page
const cursorPaths = [
  [
    { x: 42, y: -26, rotation: 5, duration: 4.4 },
    { x: 18, y: 24, rotation: -4, duration: 4.8 },
    { x: -24, y: 8, rotation: 3, duration: 4.2 },
    { x: 0, y: 0, rotation: 0, duration: 4.0 },
  ],
  [
    { x: -38, y: 28, rotation: -5, duration: 4.9 },
    { x: -12, y: -22, rotation: 4, duration: 4.3 },
    { x: 26, y: -6, rotation: -3, duration: 4.6 },
    { x: 0, y: 0, rotation: 0, duration: 4.1 },
  ],
  [
    { x: 34, y: 22, rotation: 4, duration: 4.6 },
    { x: 54, y: -18, rotation: -5, duration: 5.1 },
    { x: 10, y: -30, rotation: 2, duration: 4.2 },
    { x: 0, y: 0, rotation: 0, duration: 4.4 },
  ],
  [
    { x: -28, y: -20, rotation: -4, duration: 4.2 },
    { x: 18, y: 14, rotation: 3, duration: 4.0 },
    { x: -10, y: 26, rotation: -2, duration: 3.8 },
    { x: 0, y: 0, rotation: 0, duration: 3.6 },
  ],
  [
    { x: -32, y: 16, rotation: -3, duration: 5.2 },
    { x: 22, y: 24, rotation: 5, duration: 4.8 },
    { x: 38, y: -10, rotation: -4, duration: 4.5 },
    { x: 0, y: 0, rotation: 0, duration: 4.3 },
  ],
];

const cursorTweens = [];
document.querySelectorAll('.fake-cursor').forEach((el, idx) => {
  // Subtle staggered pop-in
  gsap.from(el, {
    scale: 0.7,
    opacity: 0,
    duration: 0.75,
    delay: 0.55 + idx * 0.14,
    ease: 'back.out(1.6)',
  });

  // Continuous smooth wandering loop (runs forever on inner cursor element)
  const loop = gsap.timeline({ repeat: -1, defaults: { ease: 'sine.inOut' } });
  const waypoints = cursorPaths[idx % cursorPaths.length];
  waypoints.forEach((wp) => {
    loop.to(el, wp);
  });
  cursorTweens.push(loop);
});

// Clicking "scroll to explore ↓" smoothly glides straight to Section 2
const ctaCursor = document.querySelector('.fake-cursor--cta');
if (ctaCursor) {
  ctaCursor.addEventListener('click', () => {
    lenis.scrollTo('#about', { duration: 1.4 });
  });
}

// Parallax fade-out of the outer cursors layer on scroll (never collides with wander tweens)
gsap.fromTo(
  '.fake-cursors-layer',
  { y: 0, opacity: 1 },
  {
    y: -90,
    opacity: 0,
    ease: 'none',
    immediateRender: false,
    scrollTrigger: {
      trigger: '#hero',
      start: 'top top',
      end: 'bottom 40%',
      scrub: 0.9,
    },
  }
);

// 4. Deterministic real-time scroll sync:
//    Hero -> About completes the purple-to-black/red shader morph cleanly by scrollY = 100vh!
const aboutScrim = document.querySelector('.about-scrim');
let diveSplashed = false;

function syncScrollTheme() {
  const vh = Math.max(1, window.innerHeight);
  const sy = window.scrollY;
  // Hero -> About transition stays strictly [0..1] across the first viewport height
  const aboutProgress = Math.max(0, Math.min(1, sy / vh));
  const totalMax = Math.max(1, document.documentElement.scrollHeight - vh);
  const totalProgress = Math.max(0, Math.min(1, sy / totalMax));

  const diveSwirl = Math.sin(aboutProgress * Math.PI);
  fluidBg.setThemeMix(aboutProgress);
  fluidBg.setDiveSwirl(diveSwirl);
  fluidBg.setScrollProgress(totalProgress);
  portraitView.setScrollProgress(aboutProgress);

  if (!diveSplashed && aboutProgress > 0.03 && aboutProgress < 0.45) {
    diveSplashed = true;
    fluidBg.triggerDiveSplash();
  } else if (diveSplashed && aboutProgress < 0.02) {
    diveSplashed = false;
  }

  if (aboutScrim) {
    // Keep dark left scrim active in About & Skills, fade out as Finale floods full red
    const enter = Math.max(0, Math.min(1, (aboutProgress - 0.1) / 0.78));
    const exit = sy > vh * 3.1 ? Math.max(0, 1 - (sy - vh * 3.1) / (vh * 0.7)) : 1;
    aboutScrim.style.opacity = String(enter * exit);
  }
}

window.addEventListener('scroll', syncScrollTheme, { passive: true });
lenis.on('scroll', syncScrollTheme);
syncScrollTheme();

// 5. Cinematic Dive Parallax Scroll — target OUTER wrappers so entrance & glass hover never conflict!
gsap.fromTo(
  '.hero-title-wrap',
  { y: 0, scale: 1, opacity: 1, filter: 'blur(0px)' },
  {
    y: 165,
    scale: 2.35,
    opacity: 0,
    filter: 'blur(12px)',
    ease: 'none',
    immediateRender: false,
    scrollTrigger: {
      trigger: '#hero',
      start: 'top top',
      end: 'bottom 18%',
      scrub: 0.9,
    },
  }
);

gsap.fromTo(
  '.hero-subtitle-wrap',
  { y: 0, scale: 1, opacity: 1 },
  {
    y: 65,
    scale: 1.42,
    opacity: 0,
    ease: 'none',
    immediateRender: false,
    scrollTrigger: {
      trigger: '#hero',
      start: 'top top',
      end: 'bottom 48%',
      scrub: 0.85,
    },
  }
);

// 6. Multi-plane Parallax Scroll — Section 2 Spanning Headline, Narrow Bio & Right Curved Portrait
gsap.fromTo(
  '.about-headline',
  { y: 36, opacity: 0 },
  {
    y: 0,
    opacity: 1,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#about',
      start: 'top 90%',
      end: 'top 22%',
      scrub: 1.0,
    },
  }
);

gsap.fromTo(
  '.about-left',
  { y: 52, opacity: 0 },
  {
    y: 0,
    opacity: 1,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#about',
      start: 'top 86%',
      end: 'top 22%',
      scrub: 1.05,
    },
  }
);

gsap.fromTo(
  '.portrait-frame',
  { y: 92, x: 40 },
  {
    y: 0,
    x: 0,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#about',
      start: 'top 95%',
      end: 'top top',
      scrub: 1.15,
    },
  }
);

// 7. Section 3 — Bold Sweeping Red Looping Line drawing + Skill-by-Skill Row Reveals
const spiralActive = document.getElementById('spiral-active');
const skillRows = gsap.utils.toArray('.skill-row');

if (spiralActive) {
  const pathLength = spiralActive.getTotalLength();
  spiralActive.style.strokeDasharray = `${pathLength}`;
  spiralActive.style.strokeDashoffset = `${pathLength}`;

  const spiralProxy = { progress: 0 };
  gsap.to(spiralProxy, {
    progress: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: '#skills',
      start: 'top 78%',
      end: 'bottom 45%',
      scrub: 1.0,
      onUpdate: () => {
        const p = spiralProxy.progress;
        spiralActive.style.strokeDashoffset = `${(pathLength * (1 - p)).toFixed(2)}`;
        // Light up each skill row cleanly as the bold red ribbon sweeps past it
        skillRows.forEach((row, i) => {
          const threshold = i / Math.max(1, skillRows.length);
          row.classList.toggle('is-lit', p >= threshold - 0.06);
        });
      },
    },
  });
}

// Gentle independent vertical parallax on the spiral helix wrapper
gsap.fromTo(
  '#spiral-layer',
  { yPercent: -8 },
  {
    yPercent: 10,
    ease: 'none',
    scrollTrigger: {
      trigger: '#skills',
      start: 'top bottom',
      end: 'bottom top',
      scrub: 1.15,
    },
  }
);

// Reveal heading & skill rows smoothly with alternating subtle parallax drift
gsap.fromTo(
  '.skills-header',
  { y: 50, opacity: 0 },
  {
    y: 0,
    opacity: 1,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#skills',
      start: 'top 84%',
      end: 'top 38%',
      scrub: 1.0,
    },
  }
);

skillRows.forEach((row, i) => {
  const fromX = i % 2 === 0 ? -36 : 36;
  gsap.fromTo(
    row,
    { x: fromX, y: 24, opacity: 0.14 },
    {
      x: 0,
      y: 0,
      opacity: 1,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: row,
        start: 'top 88%',
        end: 'top 52%',
        scrub: 0.9,
      },
    }
  );
});

// 8. Section 4 — Full Page Flooded with Rich Crimson Red on Final Scroll
gsap.fromTo(
  '#red-flood',
  { clipPath: 'circle(0% at 50% 0%)' },
  {
    clipPath: 'circle(165% at 50% 35%)',
    ease: 'power1.inOut',
    scrollTrigger: {
      trigger: '#finale',
      start: 'top 92%',
      end: 'top top',
      scrub: 1.0,
    },
  }
);

gsap.fromTo(
  '#finale-content',
  { y: 56, scale: 0.94, opacity: 0 },
  {
    y: 0,
    scale: 1,
    opacity: 1,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#finale',
      start: 'top 62%',
      end: 'top 12%',
      scrub: 1.0,
    },
  }
);

// 9. Section 5 — Staggered Irregular Project Cards + Hover Spotlight + Mini Particle Swarm Demo
const projectCards = gsap.utils.toArray('.project-card');
projectCards.forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    card.style.setProperty('--my', `${e.clientY - rect.top}px`);
  });
});

gsap.fromTo(
  '.projects-header',
  { y: 46, opacity: 0 },
  {
    y: 0,
    opacity: 1,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: '#projects',
      start: 'top 84%',
      end: 'top 42%',
      scrub: 0.9,
    },
  }
);

projectCards.forEach((card, i) => {
  gsap.fromTo(
    card,
    { y: 54, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: 0.8,
      delay: (i % 2) * 0.08,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: card,
        start: 'top 90%',
        toggleActions: 'play none none reverse',
      },
    }
  );
});

// Live monochrome particle swarm demo inside Project 03 card
const swarmCanvas = document.getElementById('mini-swarm-canvas');
let swarmRaf = null;
if (swarmCanvas) {
  const ctx = swarmCanvas.getContext('2d');
  const count = 110;
  const pts = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const r = 0.25 + (i % 7) * 0.09;
    return { angle: a, radius: r, speed: 0.25 + (i % 5) * 0.08, phase: i * 0.7 };
  });

  const resizeSwarm = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    swarmCanvas.width = Math.max(1, Math.floor(swarmCanvas.clientWidth * dpr));
    swarmCanvas.height = Math.max(1, Math.floor(swarmCanvas.clientHeight * dpr));
  };
  resizeSwarm();
  window.addEventListener('resize', resizeSwarm, { passive: true });

  const renderSwarm = (now) => {
    swarmRaf = requestAnimationFrame(renderSwarm);
    const rect = swarmCanvas.getBoundingClientRect();
    if (rect.bottom < -40 || rect.top > window.innerHeight + 40) return;

    const w = swarmCanvas.width;
    const h = swarmCanvas.height;
    const t = now * 0.001;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const ang = pt.angle + t * pt.speed;
      const rx = w * 0.34 * pt.radius;
      const ry = h * 0.42 * pt.radius;
      const x = w * 0.5 + Math.cos(ang) * rx + Math.sin(t * 1.1 + pt.phase) * w * 0.03;
      const y = h * 0.52 + Math.sin(ang * 1.2) * ry + Math.cos(t * 0.9 + pt.phase) * h * 0.03;
      const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.6 + pt.phase));
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  swarmRaf = requestAnimationFrame(renderSwarm);
}

// 10. Unified Seamless Portal -> Blank Pitch-Black Void -> Tom Falls From Sky & Says "Hi!"
const tunnelSection = document.getElementById('tunnel');
const portalBlackout = document.getElementById('portal-blackout');
const tomLayer = document.getElementById('tom-layer');
let tomSkyDropped = false;

if (tunnelSection && tunnelScene) {
  ScrollTrigger.create({
    trigger: '#tunnel',
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      tunnelScene.setProgress(p);

      // Smooth fade into pure blank pitch-black screen (ZERO horizontal seam!)
      if (portalBlackout) {
        const blackIn = Math.max(0, Math.min(1, (p - 0.48) / 0.24));
        portalBlackout.style.opacity = String(blackIn * blackIn);
      }

      // Activate Tom's pitch-black stage directly on top of the blank void & drop him from the sky!
      const showTom = p >= 0.78;
      if (tomLayer) {
        tomLayer.classList.toggle('is-active', showTom);
      }
      if (tomScene) {
        if (showTom && !tomSkyDropped) {
          tomSkyDropped = true;
          tomScene.startSkyDrop();
        } else if (p < 0.44 && tomSkyDropped) {
          tomSkyDropped = false;
          tomScene.resetEntrance();
        }
      }
    },
  });
}

// Clean up on unload
window.addEventListener('beforeunload', () => {
  if (glassRaf !== null) cancelAnimationFrame(glassRaf);
  if (heroTitleWrap) {
    heroTitleWrap.removeEventListener('pointerenter', onHeroGlassEnter);
    heroTitleWrap.removeEventListener('pointermove', onHeroGlassMove);
    heroTitleWrap.removeEventListener('pointerleave', onHeroGlassLeave);
  }
  if (swarmRaf !== null) cancelAnimationFrame(swarmRaf);
  window.removeEventListener('scroll', syncScrollTheme);
  intro.kill();
  cursorTweens.forEach((tw) => tw.kill());
  gsap.ticker.remove(onTick);
  lenis.destroy();
  ScrollTrigger.getAll().forEach((st) => st.kill());
  if (tomScene) tomScene.dispose();
  if (tunnelScene) tunnelScene.dispose();
  if (bwFluidBg) bwFluidBg.dispose();
  portraitView.dispose();
  fluidBg.dispose();
});
