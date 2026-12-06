// Exact main.js from multipleWindow3dScene adapted for /magic/portal
import WindowManager from "./window_sync.js";

let camera, scene, renderer, world;
let near, far;
const pixR = window.devicePixelRatio ? window.devicePixelRatio : 1;
let cubes = [];
let sceneOffsetTarget = { x: 0, y: 0 };
let sceneOffset = { x: 0, y: 0 };

const todayDate = new Date();
todayDate.setHours(0);
todayDate.setMinutes(0);
todayDate.setSeconds(0);
todayDate.setMilliseconds(0);
const today = todayDate.getTime();

let windowManager;
let initialized = false;

function getTime() {
  return (new Date().getTime() - today) / 1000.0;
}

const lang = localStorage.getItem("site_lang") === "en" ? "en" : "ru";
const nodesCountEl = document.getElementById("portal-nodes-count");
const spawnLabel = document.getElementById("btn-spawn-label");
const clearBtn = document.getElementById("btn-clear-windows");

if (spawnLabel) {
  spawnLabel.textContent = lang === "en" ? "+ New Tab" : "+ Новая вкладка";
}
if (clearBtn) {
  clearBtn.textContent = lang === "en" ? "Reset" : "Сбросить";
  clearBtn.addEventListener("click", () => {
    localStorage.removeItem("windows");
    localStorage.removeItem("count");
    window.location.reload();
  });
}

if (new URLSearchParams(window.location.search).get("clear")) {
  localStorage.removeItem("windows");
  localStorage.removeItem("count");
}

let retryCount = 0;
const MAX_RETRIES = 50;

function tryStart() {
  if (typeof THREE === "undefined") {
    retryCount++;
    if (retryCount >= MAX_RETRIES) {
      const canvas = document.getElementById("portal-canvas");
      if (canvas) {
        canvas.insertAdjacentHTML("afterend",
          '<p class="portal-error" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#c96868;font-family:monospace;font-size:12px;text-align:center;z-index:99">WebGL is not available in your browser.</p>'
        );
      }
      return;
    }
    setTimeout(tryStart, 60);
    return;
  }
  if (document.visibilityState !== "hidden" && !initialized) {
    init();
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden" && !initialized) {
    tryStart();
  }
});

if (document.readyState === "complete") {
  tryStart();
} else {
  window.addEventListener("load", tryStart);
}

function init() {
  if (initialized) return;
  initialized = true;

  setTimeout(() => {
    if (!setupScene()) return;
    setupWindowManager();
    resize();
    updateWindowShape(false);
    render();
    window.addEventListener("resize", resize);
  }, 500);
}

function setupScene() {
  const t = THREE;
  camera = new t.OrthographicCamera(0, window.innerWidth, 0, window.innerHeight, -10000, 10000);
  camera.position.z = 2.5;
  near = camera.position.z - 0.5;
  far = camera.position.z + 0.5;

  scene = new t.Scene();
  scene.background = new t.Color(0.0);
  scene.add(camera);

  const canvas = document.getElementById("portal-canvas");
  try {
    renderer = new t.WebGLRenderer({ canvas, antialias: true, depthBuffer: true });
  } catch (e) {
    canvas.insertAdjacentHTML("afterend",
      '<p class="portal-error" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#c96868;font-family:monospace;font-size:12px;text-align:center;z-index:99">WebGL initialization failed.</p>'
    );
    return false;
  }
  renderer.setPixelRatio(pixR);

  world = new t.Object3D();
  scene.add(world);
  return true;
}

function setupWindowManager() {
  windowManager = new WindowManager();
  windowManager.setWinShapeChangeCallback(updateWindowShape);
  windowManager.setWinChangeCallback(windowsUpdated);

  const metaData = { foo: "bar" };
  windowManager.init(metaData);
  windowsUpdated();
}

function windowsUpdated() {
  updateNumberOfCubes();
}

function updateNumberOfCubes() {
  const t = THREE;
  const wins = windowManager.getWindows();

  if (nodesCountEl) {
    nodesCountEl.textContent = `${lang === "en" ? "NODES:" : "УЗЛОВ:"} ${wins.length}`;
  }

  cubes.forEach((c) => {
    c.geometry.dispose();
    c.material.dispose();
    world.remove(c);
  });
  cubes = [];

  for (let i = 0; i < wins.length; i++) {
    const win = wins[i];

    const c = new t.Color();
    c.setHSL(i * 0.1, 1.0, 0.5);

    const s = 100 + i * 50;
    const cube = new t.Mesh(
      new t.BoxGeometry(s, s, s),
      new t.MeshBasicMaterial({ color: c, wireframe: true })
    );
    cube.position.x = win.shape.x + win.shape.w * 0.5;
    cube.position.y = win.shape.y + win.shape.h * 0.5;

    world.add(cube);
    cubes.push(cube);
  }
}

function updateWindowShape(easing = true) {
  sceneOffsetTarget = { x: -window.screenX, y: -window.screenY };
  if (!easing) sceneOffset = sceneOffsetTarget;
}

function render() {
  const t = getTime();
  windowManager.update();

  const falloff = 0.05;
  sceneOffset.x = sceneOffset.x + (sceneOffsetTarget.x - sceneOffset.x) * falloff;
  sceneOffset.y = sceneOffset.y + (sceneOffsetTarget.y - sceneOffset.y) * falloff;

  world.position.x = sceneOffset.x;
  world.position.y = sceneOffset.y;

  const wins = windowManager.getWindows();

  for (let i = 0; i < cubes.length; i++) {
    const cube = cubes[i];
    const win = wins[i];
    if (!win) continue;

    const posTarget = {
      x: win.shape.x + win.shape.w * 0.5,
      y: win.shape.y + win.shape.h * 0.5,
    };

    cube.position.x = cube.position.x + (posTarget.x - cube.position.x) * falloff;
    cube.position.y = cube.position.y + (posTarget.y - cube.position.y) * falloff;
    cube.rotation.x = t * 0.5;
    cube.rotation.y = t * 0.3;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(render);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  camera.right = width;
  camera.bottom = height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}