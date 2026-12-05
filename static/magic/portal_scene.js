// ─── portal_scene.js ───────────────────────────────────────────────
// Multi-window 3D spatial illusion (Three.js UMD with unpkg + 2D Canvas fallback,
// fullscreen/stacked-tab detection, popup-blocker recovery, virtual shards).

import { MagicSFX } from "./sfx.js";
import { WindowSync } from "./window_sync.js";

const PALETTE = [
  { main: 0x9be6c3, wire: 0x3b5c4d, css: "#9be6c3", cssWire: "#3b5c4d" },
  { main: 0x8fa399, wire: 0x4b6b63, css: "#8fa399", cssWire: "#4b6b63" },
  { main: 0xb7e4cf, wire: 0x527a68, css: "#b7e4cf", cssWire: "#527a68" },
  { main: 0xd4dcd7, wire: 0x62736b, css: "#d4dcd7", cssWire: "#62736b" },
  { main: 0xc96868, wire: 0x6b2c2c, css: "#c96868", cssWire: "#6b2c2c" },
];

const I18N = {
  ru: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ Новое окно",
    spawnShardBtn: "+ Осколок",
    modeCore: "Сфера",
    modePrism: "Кристалл",
    modeSwarm: "Рой",
    homeBtn: "На главную",
    questBtn: "К началу /magic",
    logoutBtn: "Выйти",
    nodesPrefix: "УЗЛОВ:",
    hintSingle: "Открой ещё 1–2 окна кнопкой «+ Новое окно» (или Cmd+N с тем же URL) и подвигай их рядом",
    hintSingleMobile: "Нажми «+ Осколок» и перетаскивай окно пальцем",
    hintFullscreen: "Ты в полноэкранном режиме — выйди из него (Esc / Cmd+Ctrl+F), чтобы открывать окна рядом друг с другом",
    hintStacked: "Вкладки сложены в одном окне — вытяни вкладку в отдельное окно или выйди из полноэкранного режима",
    hintBlocked: "Браузер заблокировал pop-up — разреши всплывающие окна, открой ссылку через Cmd+N или нажми «+ Осколок»",
  },
  en: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ New Window",
    spawnShardBtn: "+ Add Shard",
    modeCore: "Sphere",
    modePrism: "Prism",
    modeSwarm: "Swarm",
    homeBtn: "Home",
    questBtn: "Replay /magic",
    logoutBtn: "Sign Out",
    nodesPrefix: "NODES:",
    hintSingle: "Open 1–2 more windows via '+ New Window' (or Cmd+N with this URL) and move them side by side",
    hintSingleMobile: "Tap '+ Add Shard' and drag the floating frame around",
    hintFullscreen: "Exit browser fullscreen (Esc / Cmd+Ctrl+F) so new windows can open side by side",
    hintStacked: "Tabs are stacked in one window — drag a tab out or exit fullscreen",
    hintBlocked: "Popup was blocked — allow popups, open this URL in a new window, or use '+ Add Shard'",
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

const isBrowserFullscreen = () =>
  Boolean(document.fullscreenElement) ||
  (window.outerWidth >= window.screen.width - 2 &&
    window.outerHeight >= window.screen.height - 2);

const sfx = new MagicSFX();
window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });

// ── DOM Refs ───────────────────────────────────────────────────────
const canvas = document.getElementById("portal-canvas");
const hintEl = document.getElementById("portal-hint");
const nodesCountEl = document.getElementById("portal-nodes-count");
const spawnBtn = document.getElementById("btn-spawn-window");
const spawnLabel = document.getElementById("btn-spawn-label");
const spawnVirtualBtn = document.getElementById("btn-spawn-virtual");
const spawnVirtualLabel = document.getElementById("btn-spawn-virtual-label");
const audioBtn = document.getElementById("portal-audio-toggle");
const homeBtn = document.getElementById("btn-portal-home");
const questBtn = document.getElementById("btn-portal-quest");
const logoutBtn = document.getElementById("btn-portal-logout");
const shardsLayer = document.getElementById("virtual-shards-layer");

const virtualShards = [];
const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };
window.addEventListener("pointermove", (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.active = true;
});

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

function tDict() {
  return I18N[lang] || I18N.ru;
}

function syncModeButtons(mode = sync.mode) {
  document.querySelectorAll("[data-portal-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-portal-mode") === mode);
  });
}

function showTemporaryWarning(text) {
  warnUntil = performance.now() + 5000;
  hintEl.textContent = text;
  hintEl.classList.add("warn");
  hintEl.classList.remove("hidden");
}

function updateHudCounts(nodes = getCombinedNodes()) {
  const d = tDict();
  nodesCountEl.textContent = `${d.nodesPrefix} ${nodes.length}`;

  if (performance.now() < warnUntil) return;
  hintEl.classList.remove("warn");

  if (sync.hasStackedTabs()) {
    hintEl.textContent = d.hintStacked;
    hintEl.classList.add("warn");
    hintEl.classList.remove("hidden");
  } else if (isBrowserFullscreen() && nodes.length <= 1 && !isMobileTouch()) {
    hintEl.textContent = d.hintFullscreen;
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
  spawnVirtualLabel.textContent = d.spawnShardBtn;
  homeBtn.textContent = d.homeBtn;
  questBtn.textContent = d.questBtn;
  logoutBtn.textContent = d.logoutBtn;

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

// ── Virtual Shards (mobile + popup-blocker fallback) ───────────────
function spawnVirtualShard() {
  if (virtualShards.length >= 4) return;
  const w = 178;
  const h = 178;
  const idx = virtualShards.length + 1;
  const angle = idx * 1.9;
  const x = Math.round(
    Math.max(16, Math.min(window.innerWidth - w - 16, window.innerWidth / 2 - w / 2 + Math.cos(angle) * 95))
  );
  const y = Math.round(
    Math.max(66, Math.min(window.innerHeight - h - 90, window.innerHeight / 2 - h / 2 + Math.sin(angle) * 95))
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

  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dragging = true;
    ox = e.clientX - shard.x;
    oy = e.clientY - shard.y;
    el.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    shard.x = Math.round(Math.max(8, Math.min(window.innerWidth - shard.w - 8, e.clientX - ox)));
    shard.y = Math.round(Math.max(54, Math.min(window.innerHeight - shard.h - 76, e.clientY - oy)));
    el.style.left = `${shard.x}px`;
    el.style.top = `${shard.y}px`;
  });
  const endDrag = () => { dragging = false; };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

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

  const features = `popup=yes,width=${popW},height=${popH},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;
  const win = window.open(`/magic/portal?child=1&n=${spawnIndex}`, `mrchix_portal_${Date.now()}_${spawnIndex}`, features);

  if (!win || win.closed) {
    sfx.alertBuzz();
    spawnVirtualBtn.classList.remove("hidden");
    showTemporaryWarning(tDict().hintBlocked);
  }
}

spawnBtn.addEventListener("click", () => {
  sfx.unlock();
  if (isMobileTouch()) {
    spawnVirtualShard();
  } else {
    spawnRealPopupWindow();
  }
});

spawnVirtualBtn.addEventListener("click", () => {
  sfx.unlock();
  spawnVirtualShard();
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

// ── Three.js Loader (jsdelivr primary -> unpkg fallback) ───────────
function ensureThreeLoaded() {
  if (window.THREE) return Promise.resolve(window.THREE);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://unpkg.com/three@0.158.0/build/three.min.js";
    const timer = setTimeout(() => resolve(window.THREE || null), 3500);
    script.onload = () => {
      clearTimeout(timer);
      resolve(window.THREE || null);
    };
    script.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    document.head.appendChild(script);
  });
}

// ── Engine 1: Hardware Three.js WebGL Renderer ─────────────────────
function startThreeEngine(THREE, targetCanvas) {
  function createGlowSprite() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.28, "rgba(220, 255, 240, 0.85)");
    g.addColorStop(0.62, "rgba(143, 163, 153, 0.25)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  const renderer = new THREE.WebGLRenderer({
    canvas: targetCanvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, window.innerWidth, 0, window.innerHeight, -5000, 5000);
  camera.position.set(0, 0, 0);

  const world = new THREE.Object3D();
  scene.add(world);

  const initRect = sync.getViewportRect();
  world.position.set(-initRect.x, -initRect.y, 0);

  const glowTex = createGlowSprite();
  const nodeVisuals = new Map();

  const DUST_COUNT = 120;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const maxW = Math.max(1280, window.screen.availWidth || 1920);
  const maxH = Math.max(800, window.screen.availHeight || 1080);
  for (let i = 0; i < DUST_COUNT; i++) {
    dustPos[i * 3] = Math.random() * maxW;
    dustPos[i * 3 + 1] = Math.random() * maxH;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 300;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 5,
    sizeAttenuation: false,
    map: glowTex,
    color: 0x3b5c4d,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  world.add(new THREE.Points(dustGeo, dustMat));

  const MAX_PAIRS = 28;
  const CURVE_SEGS = 28;
  const BRIDGE_VERTS = MAX_PAIRS * 2 * CURVE_SEGS * 2;
  const bridgePositions = new Float32Array(BRIDGE_VERTS * 3);
  const bridgeColors = new Float32Array(BRIDGE_VERTS * 3);
  const bridgeGeo = new THREE.BufferGeometry();
  bridgeGeo.setAttribute("position", new THREE.BufferAttribute(bridgePositions, 3));
  bridgeGeo.setAttribute("color", new THREE.BufferAttribute(bridgeColors, 3));
  bridgeGeo.setDrawRange(0, 0);
  const bridgeLines = new THREE.LineSegments(
    bridgeGeo,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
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
  const streamPoints = new THREE.Points(
    streamGeo,
    new THREE.PointsMaterial({
      size: 11,
      sizeAttenuation: false,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  streamPoints.frustumCulled = false;
  world.add(streamPoints);

  function createNodeVisual(node, idx) {
    const pal = PALETTE[idx % PALETTE.length];
    const group = new THREE.Group();
    group.position.set(node.cx, node.cy, 0);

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
      size: 9.5,
      sizeAttenuation: false,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particleShell = new THREE.Points(pGeo, pMat);
    group.add(particleShell);

    const innerMat = new THREE.LineBasicMaterial({ color: pal.main, transparent: true, opacity: 0.85 });
    const innerMesh = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.46, 0)), innerMat);
    group.add(innerMesh);

    const outerMat = new THREE.LineBasicMaterial({ color: pal.wire, transparent: true, opacity: 0.68 });
    const outerMesh = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.84, 0)), outerMat);
    group.add(outerMesh);

    const ringPts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0));
    }
    const ringMat = new THREE.LineBasicMaterial({ color: pal.main, transparent: true, opacity: 0.3 });
    const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), ringMat);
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

  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.right = w;
    camera.bottom = h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    syncLanguage();
  });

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

      let pullX = 0;
      let pullY = 0;
      if (pointer.active && n.id === sync.id) {
        pullX = ((pointer.x - n.w / 2) / Math.max(1, n.w)) * 18;
        pullY = ((pointer.y - n.h / 2) / Math.max(1, n.h)) * 18;
      }

      vis.group.position.set(vis.curX + pullX, vis.curY + pullY, 0);
      vis.group.scale.setScalar(vis.curScale);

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
        vis.pMat.opacity = 0.48;
      } else if (mode === "swarm") {
        vis.pMat.opacity = 0.98;
        vis.ringMat.opacity = 0.16;
        vis.ring.rotation.z = t * 0.85 * spinBoost;
      } else {
        vis.innerMesh.rotation.set(t * 0.55 * spinBoost, t * 0.9 * spinBoost + vis.seed, 0);
        vis.ring.rotation.x = 0.9 + Math.sin(t * 0.6 + vis.seed) * 0.25;
        vis.ring.rotation.y = 0.4 + Math.cos(t * 0.5 + vis.seed) * 0.25;
        vis.ring.rotation.z = t * 0.6 * spinBoost;
        vis.pMat.opacity = 0.94;
        vis.ringMat.opacity = 0.32 + proximity * 0.35;
      }

      tmpColorA.setHex(vis.pal.main);
      if (proximity > 0.65) tmpColorA.lerp(dangerColor, (proximity - 0.65) * 2.2);
      else if (proximity > 0.05) tmpColorA.lerp(resColor, proximity * 0.9);
      vis.innerMat.color.copy(tmpColorA);
      vis.ringMat.color.copy(tmpColorA);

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

    if (pairs.length > 0) {
      for (let i = 0; i < STREAM_COUNT; i++) {
        const seed = streamSeeds[i];
        seed.t = (seed.t + dt * seed.speed) % 1;
        const [a, b] = pairs[i % pairs.length];
        const u = i % 2 === 0 ? seed.t : 1 - seed.t;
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

  requestAnimationFrame(animate);
}

// ── Engine 2: Built-in Zero-Dependency 2D Canvas 3D Fallback ───────
function startCanvas2DEngine(targetCanvas) {
  const ctx = targetCanvas.getContext("2d");
  const resize2D = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    targetCanvas.width = Math.floor(window.innerWidth * dpr);
    targetCanvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    syncLanguage();
  };
  resize2D();
  window.addEventListener("resize", resize2D);

  const PCOUNT = 200;
  const pts = Array.from({ length: PCOUNT }, (_, i) => {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / PCOUNT);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    return {
      x: Math.sin(phi) * Math.cos(theta),
      y: Math.sin(phi) * Math.sin(theta),
      z: Math.cos(phi),
    };
  });
  const octVerts = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const octEdges = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];

  const smoothed = new Map();
  let worldOX = -sync.getViewportRect().x;
  let worldOY = -sync.getViewportRect().y;
  let lastT = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;
    const t = now * 0.001;

    sync.tick();
    const rect = sync.getViewportRect();
    const a = 1 - Math.exp(-16 * dt);
    worldOX += (-rect.x - worldOX) * a;
    worldOY += (-rect.y - worldOY) * a;

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const nodes = getCombinedNodes();
    const drawn = [];
    nodes.forEach((n, idx) => {
      let s = smoothed.get(n.id);
      if (!s) {
        s = { cx: n.cx, cy: n.cy, r: Math.max(66, Math.min(n.w, n.h) * 0.25) };
        smoothed.set(n.id, s);
      }
      s.cx += (n.cx - s.cx) * a;
      s.cy += (n.cy - s.cy) * a;
      const tr = Math.max(66, Math.min(n.w, n.h) * (n.isVirtual ? 0.31 : 0.25));
      s.r += (tr - s.r) * a;
      const pal = PALETTE[idx % PALETTE.length];
      drawn.push({ n, pal, sx: s.cx + worldOX, sy: s.cy + worldOY, r: s.r, seed: (idx + 1) * 1.7 });
    });

    // Bridges
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < drawn.length; i++) {
      for (let j = i + 1; j < drawn.length; j++) {
        const A = drawn[i];
        const B = drawn[j];
        const dx = B.sx - A.sx;
        const dy = B.sy - A.sy;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        ctx.strokeStyle = dist < 260 ? "rgba(201,104,104,0.65)" : "rgba(155,230,195,0.55)";
        ctx.lineWidth = 1.4;
        for (const lane of [-1, 1]) {
          const arch = Math.min(130, dist * 0.22) * lane * (0.75 + 0.25 * Math.sin(t * 1.8 + lane * A.seed));
          const mx = (A.sx + B.sx) * 0.5 + nx * arch;
          const my = (A.sy + B.sy) * 0.5 + ny * arch;
          ctx.beginPath();
          ctx.moveTo(A.sx, A.sy);
          ctx.quadraticCurveTo(mx, my, B.sx, B.sy);
          ctx.stroke();

          for (let k = 0; k < 14; k++) {
            const u = ((t * 0.32 + k / 14 + i * 0.13) % 1);
            const inv = 1 - u;
            const px = inv * inv * A.sx + 2 * inv * u * mx + u * u * B.sx;
            const py = inv * inv * A.sy + 2 * inv * u * my + u * u * B.sy;
            ctx.fillStyle = "#9be6c3";
            ctx.beginPath();
            ctx.arc(px, py, 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Nodes
    const mode = sync.mode;
    for (const dNode of drawn) {
      const { sx, sy, r, pal, seed } = dNode;
      const ry = t * 0.45 + seed;
      const rx = Math.sin(t * 0.35 + seed) * 0.35;
      const cy = Math.cos(ry), syA = Math.sin(ry);
      const cx = Math.cos(rx), sxA = Math.sin(rx);

      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.1);
      g.addColorStop(0, "rgba(155, 230, 195, 0.18)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.css;
      for (let i = 0; i < pts.length; i++) {
        let px = pts[i].x;
        let py = pts[i].y;
        let pz = pts[i].z;
        if (mode === "swarm") {
          const ang = t * (1.1 + (i % 6) * 0.14) + i * 0.37;
          const rad = 0.45 + 0.72 * ((i % 13) / 12);
          px = Math.cos(ang) * rad;
          py = Math.sin(ang * 1.15) * rad * 0.72;
        }
        const x1 = px * cy - pz * syA;
        const z1 = px * syA + pz * cy;
        const y2 = py * cx - z1 * sxA;
        ctx.globalAlpha = 0.45 + (z1 + 1) * 0.25;
        ctx.fillRect(sx + x1 * r, sy + y2 * r, 2.4, 2.4);
      }

      if (mode !== "swarm") {
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = pal.css;
        ctx.lineWidth = 1.2;
        const proj = octVerts.map(([vx, vy, vz]) => {
          const x1 = vx * cy - vz * syA;
          const z1 = vx * syA + vz * cy;
          const y2 = vy * cx - z1 * sxA;
          return [sx + x1 * r * 0.56, sy + y2 * r * 0.56];
        });
        ctx.beginPath();
        for (const [u, v] of octEdges) {
          ctx.moveTo(proj[u][0], proj[u][1]);
          ctx.lineTo(proj[v][0], proj[v][1]);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  requestAnimationFrame(frame);
}

// ── Boot Portal ────────────────────────────────────────────────────
syncModeButtons(sync.mode);
syncLanguage();

(async function bootPortal() {
  const THREE = await ensureThreeLoaded();
  if (THREE) {
    try {
      startThreeEngine(THREE, canvas);
      return;
    } catch (err) {
      console.warn("WebGL fallback to 2D:", err);
    }
  }
  const fallbackCanvas = document.createElement("canvas");
  fallbackCanvas.id = "portal-canvas";
  canvas.replaceWith(fallbackCanvas);
  startCanvas2DEngine(fallbackCanvas);
})();
