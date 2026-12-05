// ─── portal_scene.js ───────────────────────────────────────────────
// Zero-dependency 2D Canvas 3D-Projection Multi-Window Illusion in MRChix noir-metal palette.
// Guaranteed rendering on Safari / Chrome / Mobile with zero external 3D CDN dependencies.

import { MagicSFX } from "./sfx.js";
import { WindowSync } from "./window_sync.js";

const PALETTE = [
  { main: "#9be6c3", wire: "#3b5c4d", rgb: [155, 230, 195] },
  { main: "#8fa399", wire: "#4b6b63", rgb: [143, 163, 153] },
  { main: "#b7e4cf", wire: "#527a68", rgb: [183, 228, 207] },
  { main: "#d4dcd7", wire: "#62736b", rgb: [212, 220, 215] },
  { main: "#c96868", wire: "#6b2c2c", rgb: [201, 104, 104] },
];

const I18N = {
  ru: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ Новая вкладка",
    spawnShardBtn: "+ Осколок",
    modeCore: "Сфера",
    modePrism: "Кристалл",
    modeSwarm: "Рой",
    homeBtn: "На главную",
    questBtn: "К началу /magic",
    logoutBtn: "Выйти",
    nodesPrefix: "УЗЛОВ:",
    hintSingle: "Нажми «+ Новая вкладка» и перетяни вкладку в отдельное окно рядом",
    hintSingleMobile: "Нажми «+ Осколок» и перетаскивай окно пальцем",
    hintFullscreen: "Выйди из полноэкранного режима (Esc / Cmd+Ctrl+F), чтобы разместить окна рядом",
    hintStacked: "Вкладки сложены в одном окне — вытяни вкладку мышкой в отдельное окно рядом",
  },
  en: {
    pageTitle: "✦ PORTAL // MRChix",
    spawnBtn: "+ New Tab",
    spawnShardBtn: "+ Add Shard",
    modeCore: "Sphere",
    modePrism: "Prism",
    modeSwarm: "Swarm",
    homeBtn: "Home",
    questBtn: "Replay /magic",
    logoutBtn: "Sign Out",
    nodesPrefix: "NODES:",
    hintSingle: "Click '+ New Tab' and drag that tab out into its own window side by side",
    hintSingleMobile: "Tap '+ Add Shard' and drag the floating frame around",
    hintFullscreen: "Exit browser fullscreen (Esc / Cmd+Ctrl+F) to place windows side by side",
    hintStacked: "Tabs are stacked in one window — drag the tab out into a separate window",
  },
};

let lang = localStorage.getItem("site_lang") === "en" ? "en" : "ru";
let audioMuted = false;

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
const ctx = canvas.getContext("2d");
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

// ── Window Sync ────────────────────────────────────────────────────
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

function updateHudCounts(nodes = getCombinedNodes()) {
  const d = tDict();
  nodesCountEl.textContent = `${d.nodesPrefix} ${nodes.length}`;
  hintEl.classList.remove("warn");

  if (sync.hasStackedTabs()) {
    hintEl.textContent = d.hintStacked;
    hintEl.classList.add("warn");
    hintEl.classList.remove("hidden");
  } else if (isBrowserFullscreen() && nodes.length <= 1 && !isMobileTouch()) {
    hintEl.textContent = d.hintFullscreen;
    hintEl.classList.remove("hidden");
  } else if (nodes.length <= 1) {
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

  if (isMobileTouch()) {
    spawnBtn.classList.add("hidden");
    spawnVirtualBtn.classList.remove("hidden");
  } else {
    spawnBtn.classList.remove("hidden");
    spawnVirtualBtn.classList.add("hidden");
  }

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

// ── Mobile Virtual Draggable Shards ────────────────────────────────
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
    Math.max(76, Math.min(window.innerHeight - h - 90, window.innerHeight / 2 - h / 2 + Math.sin(angle) * 95))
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
    shard.y = Math.round(Math.max(62, Math.min(window.innerHeight - shard.h - 76, e.clientY - oy)));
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

spawnBtn.addEventListener("click", () => {
  sfx.unlock();
  // <a target="_blank"> naturally opens a new tab without popup blocking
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

// ── Pre-rendered Radial Glow Sprites (fast hardware Canvas 2D) ─────
const glowSprites = PALETTE.map(({ rgb }) => {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 48;
  const gctx = c.getContext("2d");
  const g = gctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1)");
  g.addColorStop(0.24, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.9)`);
  g.addColorStop(0.55, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.28)`);
  g.addColorStop(1.0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
  gctx.fillStyle = g;
  gctx.fillRect(0, 0, 48, 48);
  return c;
});

// ── 3D Geometry Tables (Fibonacci Sphere, Octahedron, Icosahedron) ─
const SPHERE_COUNT = 260;
const spherePts = Array.from({ length: SPHERE_COUNT }, (_, i) => {
  const phi = Math.acos(1 - (2 * (i + 0.5)) / SPHERE_COUNT);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  const r = 1.0 - (i % 5) * 0.06;
  return {
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.sin(phi) * Math.sin(theta),
    z: r * Math.cos(phi),
  };
});

const OCT_VERTS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const OCT_EDGES = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];

const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_LEN = Math.hypot(1, PHI);
const ICO_VERTS = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
].map(([x, y, z]) => [x / ICO_LEN, y / ICO_LEN, z / ICO_LEN]);
const ICO_EDGES = [];
for (let i = 0; i < ICO_VERTS.length; i++) {
  for (let j = i + 1; j < ICO_VERTS.length; j++) {
    const d = Math.hypot(
      ICO_VERTS[i][0] - ICO_VERTS[j][0],
      ICO_VERTS[i][1] - ICO_VERTS[j][1],
      ICO_VERTS[i][2] - ICO_VERTS[j][2]
    );
    if (d < 1.35) ICO_EDGES.push([i, j]);
  }
}

// World-anchored ambient dust across monitor
const DUST_W = Math.max(1920, window.screen.availWidth || 1920);
const DUST_H = Math.max(1080, window.screen.availHeight || 1080);
const dust = Array.from({ length: 130 }, () => ({
  x: Math.random() * DUST_W,
  y: Math.random() * DUST_H,
  vx: (Math.random() - 0.5) * 14,
  vy: (Math.random() - 0.5) * 14,
  r: 1.0 + Math.random() * 1.8,
  a: 0.2 + Math.random() * 0.45,
}));

const streamSeeds = Array.from({ length: 48 }, (_, i) => ({
  offset: i / 48,
  speed: 0.24 + (i % 5) * 0.05,
  spread: ((i % 7) - 3) * 4.5,
}));

// ── Canvas Resize & Smoothing State ────────────────────────────────
let viewW = window.innerWidth;
let viewH = window.innerHeight;
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  syncLanguage();
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

const smoothed = new Map();
let worldOX = -sync.getViewportRect().x;
let worldOY = -sync.getViewportRect().y;
let lastT = performance.now();

function rot3D(x, y, z, cx, sx, cy, sy) {
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y2, z2];
}

function mixRgb(a, b, u) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

function drawWorldGrid(ox, oy) {
  const step = 64;
  const startX = ((ox % step) + step) % step;
  const startY = ((oy % step) + step) % step;
  ctx.strokeStyle = "rgba(212, 220, 215, 0.036)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = startX; x < viewW; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, viewH);
  }
  for (let y = startY; y < viewH; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(viewW, y + 0.5);
  }
  ctx.stroke();
}

// ── Main 60 FPS Loop ───────────────────────────────────────────────
function frame(now) {
  requestAnimationFrame(frame);

  const dt = Math.min(0.05, Math.max(0.004, (now - lastT) / 1000));
  lastT = now;
  const t = now * 0.001;

  sync.tick();
  const rect = sync.getViewportRect();
  const lerpAlpha = 1 - Math.exp(-16 * dt);
  worldOX += (-rect.x - worldOX) * lerpAlpha;
  worldOY += (-rect.y - worldOY) * lerpAlpha;

  ctx.clearRect(0, 0, viewW, viewH);
  drawWorldGrid(worldOX, worldOY);

  // World-locked ambient dust
  for (let i = 0; i < dust.length; i++) {
    const p = dust[i];
    p.x = (p.x + p.vx * dt + DUST_W) % DUST_W;
    p.y = (p.y + p.vy * dt + DUST_H) % DUST_H;
    const sx = p.x + worldOX;
    const sy = p.y + worldOY;
    if (sx >= -4 && sx <= viewW + 4 && sy >= -4 && sy <= viewH + 4) {
      ctx.fillStyle = `rgba(59, 92, 77, ${p.a})`;
      ctx.fillRect(sx, sy, p.r, p.r);
    }
  }

  const nodes = getCombinedNodes();
  const activeIds = new Set(nodes.map((n) => n.id));
  for (const id of smoothed.keys()) {
    if (!activeIds.has(id)) smoothed.delete(id);
  }

  const drawn = [];
  nodes.forEach((n, idx) => {
    let s = smoothed.get(n.id);
    if (!s) {
      s = { cx: n.cx, cy: n.cy, r: Math.max(68, Math.min(n.w, n.h) * 0.25) };
      smoothed.set(n.id, s);
    }
    s.cx += (n.cx - s.cx) * lerpAlpha;
    s.cy += (n.cy - s.cy) * lerpAlpha;
    const targetR = Math.max(68, Math.min(n.w, n.h) * (n.isVirtual ? 0.31 : 0.25));
    s.r += (targetR - s.r) * lerpAlpha;

    let pullX = 0;
    let pullY = 0;
    if (pointer.active && n.id === sync.id) {
      pullX = ((pointer.x - n.w / 2) / Math.max(1, n.w)) * 18;
      pullY = ((pointer.y - n.h / 2) / Math.max(1, n.h)) * 18;
    }

    const palIdx = idx % PALETTE.length;
    drawn.push({
      n,
      palIdx,
      pal: PALETTE[palIdx],
      sx: s.cx + pullX + worldOX,
      sy: s.cy + pullY + worldOY,
      r: s.r,
      seed: (idx + 1) * 1.73,
    });
  });

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // ── 1) Cross-Window Energy Bridges & Flowing Particles ──────────
  for (let i = 0; i < drawn.length; i++) {
    for (let j = i + 1; j < drawn.length; j++) {
      const A = drawn[i];
      const B = drawn[j];
      const dx = B.sx - A.sx;
      const dy = B.sy - A.sy;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      const close = dist < 260 ? (1 - dist / 260) * 0.75 : 0;
      const colA = mixRgb(A.pal.rgb, PALETTE[4].rgb, close);
      const colB = mixRgb(B.pal.rgb, PALETTE[4].rgb, close);

      const grad = ctx.createLinearGradient(A.sx, A.sy, B.sx, B.sy);
      grad.addColorStop(0, `rgba(${colA[0]}, ${colA[1]}, ${colA[2]}, 0.72)`);
      grad.addColorStop(1, `rgba(${colB[0]}, ${colB[1]}, ${colB[2]}, 0.72)`);

      for (const lane of [-1, 1]) {
        const arch = Math.min(130, dist * 0.22) * lane * (0.75 + 0.25 * Math.sin(t * 1.8 + lane * A.seed));
        const mx = (A.sx + B.sx) * 0.5 + nx * arch;
        const my = (A.sy + B.sy) * 0.5 + ny * arch;

        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(A.sx, A.sy);
        ctx.quadraticCurveTo(mx, my, B.sx, B.sy);
        ctx.stroke();

        for (let k = 0; k < streamSeeds.length; k++) {
          if (k % 2 !== (lane === -1 ? 0 : 1)) continue;
          const sd = streamSeeds[k];
          const rawU = (t * sd.speed + sd.offset) % 1;
          const u = k % 4 < 2 ? rawU : 1 - rawU;
          const inv = 1 - u;
          const wave = Math.sin(u * Math.PI) * sd.spread * Math.sin(t * 2.3 + k);
          const px = inv * inv * A.sx + 2 * inv * u * mx + u * u * B.sx + nx * wave;
          const py = inv * inv * A.sy + 2 * inv * u * my + u * u * B.sy + ny * wave;
          if (px >= -20 && px <= viewW + 20 && py >= -20 && py <= viewH + 20) {
            const spr = glowSprites[u < 0.5 ? A.palIdx : B.palIdx];
            ctx.globalAlpha = 0.85;
            ctx.drawImage(spr, px - 6, py - 6, 12, 12);
          }
        }
      }
    }
  }

  // ── 2) 3D Node Geometries & Particle Shells ──────────────────────
  const mode = sync.mode;
  for (let idx = 0; idx < drawn.length; idx++) {
    const D = drawn[idx];
    const { sx, sy, r, pal, palIdx, seed, n } = D;

    // Proximity boost
    let minDist = Infinity;
    for (let j = 0; j < drawn.length; j++) {
      if (j === idx) continue;
      const d = Math.hypot(drawn[j].n.cx - n.cx, drawn[j].n.cy - n.cy);
      if (d < minDist) minDist = d;
    }
    const proximity = minDist < 650 ? Math.max(0, 1 - minDist / 650) : 0;
    const spin = 1 + proximity * 1.9;

    const rgb = proximity > 0.65
      ? mixRgb(pal.rgb, PALETTE[4].rgb, (proximity - 0.65) * 2.2)
      : mixRgb(pal.rgb, PALETTE[0].rgb, proximity * 0.7);

    // Core aura glow
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.25);
    halo.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.24 + proximity * 0.16})`);
    halo.addColorStop(0.55, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.06)`);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    const ry = t * (mode === "swarm" ? 0.62 : 0.34) * spin + seed;
    const rx = Math.sin(t * 0.4 + seed) * 0.34;
    const cy = Math.cos(ry), syA = Math.sin(ry);
    const cx = Math.cos(rx), sxA = Math.sin(rx);

    // 3D Particle Shell (Sphere / Prism Shell / Swarm)
    const spr = glowSprites[proximity > 0.65 ? 4 : palIdx];
    const pOpacity = mode === "prism" ? 0.45 : 0.92;
    for (let i = 0; i < spherePts.length; i++) {
      let px = spherePts[i].x;
      let py = spherePts[i].y;
      let pz = spherePts[i].z;

      if (mode === "swarm") {
        const ang = t * (1.15 + (i % 7) * 0.14) * spin + i * 0.37;
        const rad = 0.42 + 0.76 * ((i % 13) / 12);
        px = Math.cos(ang) * rad + Math.sin(t * 1.9 + i) * 0.11;
        py = Math.sin(ang * 1.15) * rad * 0.72 + Math.cos(t * 1.6 + i) * 0.11;
        pz *= 0.8;
      } else if (mode === "prism") {
        const snap = 1.12 + Math.sin(t * 2.0 + i * 0.2) * 0.03;
        px *= snap;
        py *= snap;
        pz *= snap;
      } else {
        const pulse = 1.0 + Math.sin(t * 2.1 + px * 3.0 + seed) * 0.065;
        px *= pulse;
        py *= pulse;
        pz *= pulse;
      }

      const [x3, y3, z3] = rot3D(px, py, pz, cx, sxA, cy, syA);
      const depth = (z3 + 1.2) / 2.4; // 0..1
      const pSize = (5.5 + depth * 6.0) * (mode === "swarm" ? 1.1 : 1.0);
      ctx.globalAlpha = Math.max(0.12, Math.min(1, pOpacity * (0.28 + depth * 0.72)));
      ctx.drawImage(spr, sx + x3 * r - pSize * 0.5, sy + y3 * r - pSize * 0.5, pSize, pSize);
    }

    // 3D Rotating Polyhedron Frames (Octahedron + Icosahedron)
    if (mode !== "swarm") {
      const iRy = t * 0.65 * spin + seed;
      const iRx = t * 0.45 * spin;
      const icy = Math.cos(iRy), isy = Math.sin(iRy);
      const icx = Math.cos(iRx), isx = Math.sin(iRx);

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      ctx.lineWidth = 1.3;
      const octProj = OCT_VERTS.map(([vx, vy, vz]) => {
        const [x3, y3] = rot3D(vx, vy, vz, icx, isx, icy, isy);
        return [sx + x3 * r * 0.46, sy + y3 * r * 0.46];
      });
      ctx.beginPath();
      for (const [u, v] of OCT_EDGES) {
        ctx.moveTo(octProj[u][0], octProj[u][1]);
        ctx.lineTo(octProj[v][0], octProj[v][1]);
      }
      ctx.stroke();

      if (mode === "prism") {
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = pal.wire;
        ctx.lineWidth = 1.25;
        const icoProj = ICO_VERTS.map(([vx, vy, vz]) => {
          const [x3, y3] = rot3D(vx, vy, vz, cx, sxA, cy, syA);
          return [sx + x3 * r * 0.9, sy + y3 * r * 0.9];
        });
        ctx.beginPath();
        for (const [u, v] of ICO_EDGES) {
          ctx.moveTo(icoProj[u][0], icoProj[u][1]);
          ctx.lineTo(icoProj[v][0], icoProj[v][1]);
        }
        ctx.stroke();
      }
    }

    // 3D Orbital Ring
    if (mode !== "prism") {
      const rCx = Math.cos(0.95 + Math.sin(t * 0.6 + seed) * 0.22);
      const rSx = Math.sin(0.95 + Math.sin(t * 0.6 + seed) * 0.22);
      const rCy = Math.cos(t * 0.55 * spin + seed);
      const rSy = Math.sin(t * 0.55 * spin + seed);

      ctx.globalAlpha = 0.34 + proximity * 0.36;
      ctx.strokeStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let s = 0; s <= 48; s++) {
        const a = (s / 48) * Math.PI * 2;
        const [rx3, ry3] = rot3D(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0, rCx, rSx, rCy, rSy);
        const px = sx + rx3 * r;
        const py = sy + ry3 * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

syncModeButtons(sync.mode);
syncLanguage();
requestAnimationFrame(frame);