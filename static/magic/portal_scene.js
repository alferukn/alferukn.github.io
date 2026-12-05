// ─── portal_scene.js ───────────────────────────────────────────────
// Three.js multi-window 3D spatial illusion in MRChix noir-metal palette.

import * as THREE from "three";
import { MagicSFX } from "./sfx.js";
import { WindowSync } from "./window_sync.js";

const PALETTE = [
  { main: 0x9be6c3, wire: 0x3b5c4d }, // sage-mint
  { main: 0x8fa399, wire: 0x4b6b63 }, // cold steel
  { main: 0xb7e4cf, wire: 0x527a68 }, // pale jade
  { main: 0xd4dcd7, wire: 0x62736b }, // silver mist
  { main: 0xc96868, wire: 0x6b2c2c }, // resonance crimson
];

const I18N = {
  ru: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ Новое окно",
    spawnShardBtn: "+ Добавить узел",
    modeCore: "Сфера",
    modePrism: "Кристалл",
    modeSwarm: "Рой",
    homeBtn: "В архив",
    questBtn: "Назад к /magic",
    nodesPrefix: "УЗЛОВ:",
    hintSingle: "Открой ещё 1–2 окна кнопкой «+ Новое окно» и подвигай их рядом",
    hintSingleMobile: "Нажми «+ Добавить узел» и перетаскивай окно пальцем",
    hintStacked: "Вкладки в одном окне — вытяни вкладку в отдельное окно или нажми «+ Новое окно»",
    hintBlocked: "Браузер заблокировал всплывающее окно — разреши pop-up или открой эту ссылку в новом окне",
  },
  en: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ New Window",
    spawnShardBtn: "+ Add Node",
    modeCore: "Sphere",
    modePrism: "Prism",
    modeSwarm: "Swarm",
    homeBtn: "Archive",
    questBtn: "Back to /magic",
    nodesPrefix: "NODES:",
    hintSingle: "Open 1–2 more windows via '+ New Window' and move them side by side",
    hintSingleMobile: "Tap '+ Add Node' and drag the floating shard around",
    hintStacked: "Tabs are stacked in one window — drag a tab out or click '+ New Window'",
    hintBlocked: "Popup was blocked by browser — allow popups or open this URL in a new window",
  },
};

const isChildWindow = new URLSearchParams(window.location.search).get("child") === "1";
if (isChildWindow) {
  document.body.classList.add("is-child-window");
}

let lang = localStorage.getItem("site_lang") === "en" ? "en" : "ru";
let audioMuted = false;
let spawnIndex = 0;
let warnUntil = 0;

const isMobileTouch = () =>
  window.innerWidth < 760 && window.matchMedia("(pointer: coarse)").matches;

const sfx = new MagicSFX();
window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });

// ── DOM Refs ───────────────────────────────────────────────────────
const canvas = document.getElementById("portal-canvas");
const hintEl = document.getElementById("portal-hint");
const nodesCountEl = document.getElementById("portal-nodes-count");
const spawnBtn = document.getElementById("btn-spawn-window");
const spawnLabel = document.getElementById("btn-spawn-label");
const audioBtn = document.getElementById("portal-audio-toggle");
const homeBtn = document.getElementById("btn-portal-home");
const questBtn = document.getElementById("btn-portal-quest");
const shardsLayer = document.getElementById("virtual-shards-layer");

// ── Soft Radial Sprite Texture for Glowing Particles ───────────────
function createGlowSprite() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1)");
  g.addColorStop(0.28, "rgba(220, 255, 240, 0.8)");
  g.addColorStop(0.62, "rgba(143, 163, 153, 0.25)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// ── Three.js Setup ─────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(
  0,
  window.innerWidth,
  0,
  window.innerHeight,
  -5000,
  5000
);
camera.position.set(0, 0, 0);

const world = new THREE.Object3D();
scene.add(world);

const glowTex = createGlowSprite();
const nodeVisuals = new Map(); // id -> { group, ... }
const virtualShards = []; // mobile virtual draggable nodes
const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };

window.addEventListener("pointermove", (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.active = true;
});

// ── Ambient Background Dust ────────────────────────────────────────
const DUST_COUNT = 120;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(DUST_COUNT * 3);
for (let i = 0; i < DUST_COUNT; i++) {
  dustPos[i * 3] = Math.random() * window.screen.availWidth;
  dustPos[i * 3 + 1] = Math.random() * window.screen.availHeight;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 300;
}
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({
  size: 4,
  map: glowTex,
  color: 0x3b5c4d,
  transparent: true,
  opacity: 0.48,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const dustPoints = new THREE.Points(dustGeo, dustMat);
world.add(dustPoints);

// ── Cross-Window Energy Bridges & Flowing Stream Pool ──────────────
const MAX_PAIRS = 28;
const CURVE_SEGS = 28;
const BRIDGE_VERTS = MAX_PAIRS * 2 * CURVE_SEGS * 2;
const bridgePositions = new Float32Array(BRIDGE_VERTS * 3);
const bridgeColors = new Float32Array(BRIDGE_VERTS * 3);
const bridgeGeo = new THREE.BufferGeometry();
bridgeGeo.setAttribute("position", new THREE.BufferAttribute(bridgePositions, 3));
bridgeGeo.setAttribute("color", new THREE.BufferAttribute(bridgeColors, 3));
bridgeGeo.setDrawRange(0, 0);

const bridgeMat = new THREE.LineBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const bridgeLines = new THREE.LineSegments(bridgeGeo, bridgeMat);
bridgeLines.frustumCulled = false;
world.add(bridgeLines);

const STREAM_COUNT = 220;
const streamPos = new Float32Array(STREAM_COUNT * 3);
const streamCol = new Float32Array(STREAM_COUNT * 3);
const streamSeeds = Array.from({ length: STREAM_COUNT }, (_, i) => ({
  t: Math.random(),
  speed: 0.22 + Math.random() * 0.35,
  spread: (Math.random() - 0.5) * 26,
  phase: i * 0.73,
}));
const streamGeo = new THREE.BufferGeometry();
streamGeo.setAttribute("position", new THREE.BufferAttribute(streamPos, 3));
streamGeo.setAttribute("color", new THREE.BufferAttribute(streamCol, 3));
streamGeo.setDrawRange(0, 0);

const streamMat = new THREE.PointsMaterial({
  size: 8,
  map: glowTex,
  vertexColors: true,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const streamPoints = new THREE.Points(streamGeo, streamMat);
streamPoints.frustumCulled = false;
world.add(streamPoints);

// ── Window Sync Manager ────────────────────────────────────────────
const sync = new WindowSync({
  onChange: (nodes) => {
    updateHudCounts(nodes);
    if (nodes.length > 1 && document.hasFocus()) {
      sfx.portalSpawn(nodes.length);
    }
  },
  onModeChange: (nextMode) => {
    syncModeButtons(nextMode);
    if (document.hasFocus()) sfx.portalMorph();
  },
});

const initRect = sync.getViewportRect();
world.position.set(-initRect.x, -initRect.y, 0);

// ── Node Visual Factory (Core / Prism / Swarm) ─────────────────────
function createNodeVisual(node, idx) {
  const pal = PALETTE[idx % PALETTE.length];
  const group = new THREE.Group();
  group.position.set(node.cx, node.cy, 0);

  // 1) Spherical / Swarm particle shell
  const PCOUNT = 340;
  const pGeo = new THREE.BufferGeometry();
  const baseSphere = new Float32Array(PCOUNT * 3);
  const pPos = new Float32Array(PCOUNT * 3);
  const pCol = new Float32Array(PCOUNT * 3);
  const cMain = new THREE.Color(pal.main);
  const cWire = new THREE.Color(pal.wire);

  for (let i = 0; i < PCOUNT; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / PCOUNT);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 1.0 - (i % 5) * 0.07;
    const bx = r * Math.sin(phi) * Math.cos(theta);
    const by = r * Math.sin(phi) * Math.sin(theta);
    const bz = r * Math.cos(phi);
    baseSphere[i * 3] = bx;
    baseSphere[i * 3 + 1] = by;
    baseSphere[i * 3 + 2] = bz;
    pPos[i * 3] = bx;
    pPos[i * 3 + 1] = by;
    pPos[i * 3 + 2] = bz;

    const mix = i % 3 === 0 ? cMain : cWire.clone().lerp(cMain, 0.55);
    pCol[i * 3] = mix.r;
    pCol[i * 3 + 1] = mix.g;
    pCol[i * 3 + 2] = mix.b;
  }

  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({
    size: 6.5,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particleShell = new THREE.Points(pGeo, pMat);
  group.add(particleShell);

  // 2) Core wireframe octahedron + outer icosahedron cage
  const innerGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.46, 0));
  const innerMat = new THREE.LineBasicMaterial({
    color: pal.main,
    transparent: true,
    opacity: 0.85,
  });
  const innerMesh = new THREE.LineSegments(innerGeo, innerMat);
  group.add(innerMesh);

  const outerGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.84, 0));
  const outerMat = new THREE.LineBasicMaterial({
    color: pal.wire,
    transparent: true,
    opacity: 0.65,
  });
  const outerMesh = new THREE.LineSegments(outerGeo, outerMat);
  group.add(outerMesh);

  // 3) Tilted orbital ring
  const ringPts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringMat = new THREE.LineBasicMaterial({
    color: pal.main,
    transparent: true,
    opacity: 0.28,
  });
  const ring = new THREE.Line(ringGeo, ringMat);
  ring.rotation.set(0.9, 0.4, 0);
  group.add(ring);

  world.add(group);
  return {
    id: node.id,
    idx,
    pal,
    group,
    particleShell,
    pGeo,
    pMat,
    baseSphere,
    pPos,
    innerMesh,
    innerMat,
    outerMesh,
    outerMat,
    ring,
    ringMat,
    curX: node.cx,
    curY: node.cy,
    curScale: Math.max(70, Math.min(node.w, node.h) * 0.26),
    seed: (idx + 1) * 1.73,
  };
}

function disposeNodeVisual(vis) {
  world.remove(vis.group);
  vis.pGeo.dispose();
  vis.pMat.dispose();
  vis.innerMesh.geometry.dispose();
  vis.innerMat.dispose();
  vis.outerMesh.geometry.dispose();
  vis.outerMat.dispose();
  vis.ring.geometry.dispose();
  vis.ringMat.dispose();
}

// ── Combined Real Windows + Mobile Virtual Shards ──────────────────
function getCombinedNodes() {
  const real = sync.getNodes();
  const virt = virtualShards.map((vs, idx) => ({
    id: vs.id,
    createdAt: vs.createdAt,
    x: vs.x,
    y: vs.y,
    w: vs.w,
    h: vs.h,
    cx: vs.x + vs.w / 2,
    cy: vs.y + vs.h / 2,
    isVirtual: true,
    idxOffset: idx + 1,
  }));
  return [...real, ...virt];
}

// ── UI Helpers & Localization ──────────────────────────────────────
function tDict() {
  return I18N[lang] || I18N.ru;
}

function syncModeButtons(mode = sync.mode) {
  document.querySelectorAll("[data-portal-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-portal-mode") === mode);
  });
}

function showTemporaryWarning(text) {
  warnUntil = performance.now() + 4200;
  hintEl.textContent = text;
  hintEl.classList.add("warn");
  hintEl.classList.remove("hidden");
}

function updateHudCounts(nodes = getCombinedNodes()) {
  const d = tDict();
  nodesCountEl.textContent = `${d.nodesPrefix} ${nodes.length}`;

  if (performance.now() < warnUntil) return;
  hintEl.classList.remove("warn");

  if (!isChildWindow && sync.hasStackedTabs()) {
    hintEl.textContent = d.hintStacked;
    hintEl.classList.remove("hidden");
  } else if (nodes.length <= 1 && !isChildWindow) {
    hintEl.textContent = isMobileTouch() ? d.hintSingleMobile : d.hintSingle;
    hintEl.classList.remove("hidden");
  } else {
    hintEl.classList.add("hidden");
  }
}

function syncLanguage() {
  const d = tDict();
  document.documentElement.setAttribute("lang", lang);
  document.title = d.pageTitle;
  spawnLabel.textContent = isMobileTouch() ? d.spawnShardBtn : d.spawnBtn;
  homeBtn.textContent = d.homeBtn;
  questBtn.textContent = d.questBtn;

  const modeCore = document.querySelector('[data-portal-mode="core"]');
  const modePrism = document.querySelector('[data-portal-mode="prism"]');
  const modeSwarm = document.querySelector('[data-portal-mode="swarm"]');
  if (modeCore) modeCore.textContent = d.modeCore;
  if (modePrism) modePrism.textContent = d.modePrism;
  if (modeSwarm) modeSwarm.textContent = d.modeSwarm;

  document.querySelectorAll("[data-lang-btn]").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-lang-btn") === lang);
  });
  updateHudCounts();
}

// ── Spawning Real Browser Windows or Mobile Virtual Shards ─────────
function spawnVirtualShard() {
  const w = 178;
  const h = 178;
  const idx = virtualShards.length + 1;
  const angle = idx * 1.9;
  const x = Math.round(
    Math.max(16, Math.min(window.innerWidth - w - 16, window.innerWidth / 2 - w / 2 + Math.cos(angle) * 75))
  );
  const y = Math.round(
    Math.max(66, Math.min(window.innerHeight - h - 90, window.innerHeight / 2 - h / 2 + Math.sin(angle) * 85))
  );

  const shard = {
    id: `virt-${Date.now()}-${idx}`,
    createdAt: Date.now() + idx,
    x,
    y,
    w,
    h,
  };

  const el = document.createElement("div");
  el.className = "virtual-shard";
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;

  const bar = document.createElement("div");
  bar.className = "virtual-shard-bar";
  const lbl = document.createElement("span");
  lbl.textContent = `NODE // 0${idx + 1}`;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "virtual-shard-close";
  closeBtn.textContent = "×";

  closeBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  closeBtn.addEventListener("click", () => {
    const pos = virtualShards.indexOf(shard);
    if (pos !== -1) virtualShards.splice(pos, 1);
    el.remove();
    updateHudCounts();
  });

  bar.append(lbl, closeBtn);
  el.appendChild(bar);
  shardsLayer.appendChild(el);

  let dragging = false;
  let ox = 0;
  let oy = 0;

  const onDown = (e) => {
    e.preventDefault();
    dragging = true;
    ox = e.clientX - shard.x;
    oy = e.clientY - shard.y;
    el.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!dragging) return;
    shard.x = Math.round(Math.max(8, Math.min(window.innerWidth - shard.w - 8, e.clientX - ox)));
    shard.y = Math.round(Math.max(54, Math.min(window.innerHeight - shard.h - 76, e.clientY - oy)));
    el.style.left = `${shard.x}px`;
    el.style.top = `${shard.y}px`;
  };
  const onUp = () => {
    dragging = false;
  };

  el.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  virtualShards.push(shard);
  sfx.portalSpawn(getCombinedNodes().length);
  updateHudCounts();
}

function spawnRealPopupWindow() {
  const availLeft = window.screen.availLeft ?? 0;
  const availTop = window.screen.availTop ?? 0;
  const availW = window.screen.availWidth || window.screen.width || 1280;
  const availH = window.screen.availHeight || window.screen.height || 800;

  const popW = Math.min(440, Math.max(320, Math.round(availW * 0.28)));
  const popH = Math.min(440, Math.max(320, Math.round(availH * 0.44)));

  const selfRect = sync.getViewportRect();
  const candidates = [
    { x: selfRect.x + selfRect.w + 24, y: selfRect.y + 20 },
    { x: selfRect.x - popW - 24, y: selfRect.y + 20 },
    { x: availLeft + availW - popW - 40, y: availTop + 60 },
    { x: availLeft + 40, y: availTop + availH - popH - 50 },
    { x: availLeft + Math.round(availW * 0.55), y: availTop + Math.round(availH * 0.22) },
  ];

  const pick = candidates[spawnIndex % candidates.length];
  spawnIndex += 1;

  const left = Math.round(Math.max(availLeft + 12, Math.min(availLeft + availW - popW - 12, pick.x)));
  const top = Math.round(Math.max(availTop + 28, Math.min(availTop + availH - popH - 16, pick.y)));

  const features = `popup=yes,width=${popW},height=${popH},left=${left},top=${top},resizable=yes`;
  const win = window.open(`/magic/portal?child=1&n=${spawnIndex}`, `mrchix_portal_${Date.now()}_${spawnIndex}`, features);

  if (!win || win.closed) {
    sfx.alertBuzz();
    showTemporaryWarning(tDict().hintBlocked);
  }
}

spawnBtn.addEventListener("click", () => {
  sfx.unlock();
  if (isMobileTouch()) {
    if (virtualShards.length < 4) spawnVirtualShard();
  } else {
    spawnRealPopupWindow();
  }
});

document.querySelectorAll("[data-portal-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sfx.unlock();
    const mode = btn.getAttribute("data-portal-mode");
    sync.setMode(mode, true);
    syncModeButtons(mode);
    sfx.portalMorph();
  });
});

audioBtn.addEventListener("click", () => {
  sfx.unlock();
  audioMuted = !audioMuted;
  sfx.setMuted(audioMuted);
  audioBtn.textContent = audioMuted ? "SFX: OFF" : "SFX: ON";
});

document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
  btn.addEventListener("click", () => {
    lang = btn.getAttribute("data-lang-btn") === "en" ? "en" : "ru";
    localStorage.setItem("site_lang", lang);
    syncLanguage();
  });
});

window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.right = w;
  camera.bottom = h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  syncLanguage();
});

// ── Main 60 FPS Animation Loop ─────────────────────────────────────
const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();
const resColor = new THREE.Color(0x9be6c3);
const dangerColor = new THREE.Color(0xc96868);
let lastT = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.004, (now - lastT) / 1000));
  lastT = now;
  const t = now * 0.001;

  sync.tick();

  const rect = sync.getViewportRect();
  const lerpAlpha = 1 - Math.exp(-16 * dt);
  world.position.x += (-rect.x - world.position.x) * lerpAlpha;
  world.position.y += (-rect.y - world.position.y) * lerpAlpha;

  const nodes = getCombinedNodes();
  const activeIds = new Set(nodes.map((n) => n.id));

  for (const [id, vis] of nodeVisuals.entries()) {
    if (!activeIds.has(id)) {
      disposeNodeVisual(vis);
      nodeVisuals.delete(id);
    }
  }

  nodes.forEach((n, idx) => {
    let vis = nodeVisuals.get(n.id);
    if (!vis) {
      vis = createNodeVisual(n, idx);
      nodeVisuals.set(n.id, vis);
    }

    vis.curX += (n.cx - vis.curX) * lerpAlpha;
    vis.curY += (n.cy - vis.curY) * lerpAlpha;
    const targetScale = Math.max(66, Math.min(n.w, n.h) * (n.isVirtual ? 0.31 : 0.25));
    vis.curScale += (targetScale - vis.curScale) * lerpAlpha;

    // Gentle cursor attraction in local window
    let pullX = 0;
    let pullY = 0;
    if (pointer.active && n.id === sync.id) {
      pullX = ((pointer.x - n.w / 2) / Math.max(1, n.w)) * 18;
      pullY = ((pointer.y - n.h / 2) / Math.max(1, n.h)) * 18;
    }

    vis.group.position.set(vis.curX + pullX, vis.curY + pullY, 0);
    vis.group.scale.setScalar(vis.curScale);

    // Closest neighbor distance -> resonance color shift & rotation boost
    let minDist = Infinity;
    for (const other of nodes) {
      if (other.id === n.id) continue;
      const d = Math.hypot(other.cx - n.cx, other.cy - n.cy);
      if (d < minDist) minDist = d;
    }
    const proximity = minDist < 650 ? Math.max(0, 1 - minDist / 650) : 0;
    const spinBoost = 1 + proximity * 1.9;

    const mode = sync.mode;
    vis.innerMesh.visible = mode !== "swarm";
    vis.outerMesh.visible = mode === "prism";
    vis.ring.visible = mode !== "prism";

    if (mode === "prism") {
      vis.innerMesh.rotation.set(t * 0.7 * spinBoost + vis.seed, t * 1.05 * spinBoost, t * 0.35);
      vis.outerMesh.rotation.set(-t * 0.42 * spinBoost, t * 0.58 * spinBoost, vis.seed);
      vis.pMat.opacity = 0.45;
      vis.innerMat.opacity = 0.95;
      vis.outerMat.opacity = 0.75;
    } else if (mode === "swarm") {
      vis.pMat.opacity = 0.98;
      vis.ringMat.opacity = 0.16;
      vis.ring.rotation.z = t * 0.85 * spinBoost;
    } else {
      // CORE mode
      vis.innerMesh.rotation.set(t * 0.55 * spinBoost, t * 0.9 * spinBoost + vis.seed, 0);
      vis.ring.rotation.x = 0.9 + Math.sin(t * 0.6 + vis.seed) * 0.25;
      vis.ring.rotation.y = 0.4 + Math.cos(t * 0.5 + vis.seed) * 0.25;
      vis.ring.rotation.z = t * 0.6 * spinBoost;
      vis.pMat.opacity = 0.92;
      vis.innerMat.opacity = 0.75;
      vis.ringMat.opacity = 0.32 + proximity * 0.35;
    }

    // Dynamic resonance tint on proximity
    tmpColorA.setHex(vis.pal.main);
    if (proximity > 0.65) {
      tmpColorA.lerp(dangerColor, (proximity - 0.65) * 2.2);
    } else if (proximity > 0.05) {
      tmpColorA.lerp(resColor, proximity * 0.9);
    }
    vis.innerMat.color.copy(tmpColorA);
    vis.ringMat.color.copy(tmpColorA);

    // Morph particle positions smoothly per mode
    const arr = vis.pPos;
    const base = vis.baseSphere;
    const count = base.length / 3;
    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1];
      const bz = base[ix + 2];
      if (mode === "swarm") {
        const a = t * (1.2 + (i % 7) * 0.14) + i * 0.37;
        const rad = 0.45 + 0.72 * ((i % 13) / 12);
        arr[ix] = Math.cos(a) * rad + Math.sin(t * 1.9 + i) * 0.12;
        arr[ix + 1] = Math.sin(a * 1.15) * rad * 0.72 + Math.cos(t * 1.6 + i) * 0.12;
        arr[ix + 2] = bz * 0.8;
      } else if (mode === "prism") {
        const snap = 1.0 + Math.sin(t * 2.0 + i * 0.2) * 0.03;
        arr[ix] = bx * 1.15 * snap;
        arr[ix + 1] = by * 1.15 * snap;
        arr[ix + 2] = bz * 1.15 * snap;
      } else {
        const pulse = 1.0 + Math.sin(t * 2.1 + bx * 3.0 + vis.seed) * 0.065;
        arr[ix] = bx * pulse;
        arr[ix + 1] = by * pulse;
        arr[ix + 2] = bz * pulse;
      }
    }
    vis.pGeo.attributes.position.needsUpdate = true;
    vis.particleShell.rotation.y = t * (mode === "swarm" ? 0.55 : 0.28) * spinBoost + vis.seed;
    vis.particleShell.rotation.x = Math.sin(t * 0.35 + vis.seed) * 0.28;
  });

  // ── Cross-Window Energy Bridges & Flowing Particles ──────────────
  const visList = Array.from(nodeVisuals.values());
  const pairs = [];
  for (let i = 0; i < visList.length; i++) {
    for (let j = i + 1; j < visList.length; j++) {
      if (pairs.length < MAX_PAIRS) pairs.push([visList[i], visList[j]]);
    }
  }

  let vIdx = 0;
  for (const [a, b] of pairs) {
    const ax = a.group.position.x;
    const ay = a.group.position.y;
    const bx = b.group.position.x;
    const by = b.group.position.y;
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;

    tmpColorA.setHex(a.pal.main);
    tmpColorB.setHex(b.pal.main);
    if (dist < 260) {
      tmpColorA.lerp(dangerColor, (1 - dist / 260) * 0.65);
      tmpColorB.lerp(dangerColor, (1 - dist / 260) * 0.65);
    }

    for (const lane of [-1, 1]) {
      const arch = Math.min(130, dist * 0.22) * lane * (0.75 + 0.25 * Math.sin(t * 1.8 + lane * a.seed));
      const mx = (ax + bx) * 0.5 + nx * arch;
      const my = (ay + by) * 0.5 + ny * arch;

      let prevX = ax;
      let prevY = ay;
      for (let s = 1; s <= CURVE_SEGS; s++) {
        const u = s / CURVE_SEGS;
        const inv = 1 - u;
        const px = inv * inv * ax + 2 * inv * u * mx + u * u * bx;
        const py = inv * inv * ay + 2 * inv * u * my + u * u * by;

        bridgePositions[vIdx * 3] = prevX;
        bridgePositions[vIdx * 3 + 1] = prevY;
        bridgePositions[vIdx * 3 + 2] = 0;
        bridgeColors[vIdx * 3] = tmpColorA.r * inv + tmpColorB.r * u;
        bridgeColors[vIdx * 3 + 1] = tmpColorA.g * inv + tmpColorB.g * u;
        bridgeColors[vIdx * 3 + 2] = tmpColorA.b * inv + tmpColorB.b * u;
        vIdx++;

        bridgePositions[vIdx * 3] = px;
        bridgePositions[vIdx * 3 + 1] = py;
        bridgePositions[vIdx * 3 + 2] = 0;
        bridgeColors[vIdx * 3] = tmpColorA.r * inv + tmpColorB.r * u;
        bridgeColors[vIdx * 3 + 1] = tmpColorA.g * inv + tmpColorB.g * u;
        bridgeColors[vIdx * 3 + 2] = tmpColorA.b * inv + tmpColorB.b * u;
        vIdx++;

        prevX = px;
        prevY = py;
      }
    }
  }
  bridgeGeo.setDrawRange(0, vIdx);
  bridgeGeo.attributes.position.needsUpdate = true;
  bridgeGeo.attributes.color.needsUpdate = true;

  // Flowing particle stream along active bridges
  if (pairs.length > 0) {
    for (let i = 0; i < STREAM_COUNT; i++) {
      const seed = streamSeeds[i];
      seed.t = (seed.t + dt * seed.speed) % 1;
      const [a, b] = pairs[i % pairs.length];
      const forward = i % 2 === 0;
      const u = forward ? seed.t : 1 - seed.t;
      const ax = a.group.position.x;
      const ay = a.group.position.y;
      const bx = b.group.position.x;
      const by = b.group.position.y;
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const lane = i % 4 < 2 ? -1 : 1;
      const arch = Math.min(130, dist * 0.22) * lane * (0.75 + 0.25 * Math.sin(t * 1.8 + lane * a.seed));
      const mx = (ax + bx) * 0.5 + nx * arch;
      const my = (ay + by) * 0.5 + ny * arch;
      const inv = 1 - u;

      const wave = Math.sin(u * Math.PI) * seed.spread * Math.sin(t * 2.4 + seed.phase);
      streamPos[i * 3] = inv * inv * ax + 2 * inv * u * mx + u * u * bx + nx * wave;
      streamPos[i * 3 + 1] = inv * inv * ay + 2 * inv * u * my + u * u * by + ny * wave;
      streamPos[i * 3 + 2] = Math.cos(u * Math.PI * 2 + seed.phase) * 30;

      tmpColorA.setHex(a.pal.main);
      tmpColorB.setHex(b.pal.main);
      streamCol[i * 3] = tmpColorA.r * inv + tmpColorB.r * u;
      streamCol[i * 3 + 1] = tmpColorA.g * inv + tmpColorB.g * u;
      streamCol[i * 3 + 2] = tmpColorA.b * inv + tmpColorB.b * u;
    }
    streamGeo.setDrawRange(0, STREAM_COUNT);
    streamGeo.attributes.position.needsUpdate = true;
    streamGeo.attributes.color.needsUpdate = true;
  } else {
    streamGeo.setDrawRange(0, 0);
  }

  renderer.render(scene, camera);
}

syncModeButtons(sync.mode);
syncLanguage();
requestAnimationFrame(animate);
