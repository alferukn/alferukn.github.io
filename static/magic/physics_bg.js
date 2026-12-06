// ─── physics_bg.js ─────────────────────────────────────────────────
// Matter.js rigid-body collisions (fixed-timestep, sleeping, anti-jitter, DOM colliders)
// + full-viewport 60 FPS Canvas FX (shockwaves, trails, firewall laser, tether & particles).

const FIXED_DT = 1000 / 60;
const BASE_GRAVITY_Y = 1.15;

export class PhysicsWorld {
  #canvas;
  #ctx;
  #debrisLayer;
  #onCollision;

  #w = 0;
  #h = 0;
  #gravityOn = true;
  #finaleMode = false;

  #engine = null;
  #walls = [];
  #debris = [];
  #impactZones = new Map();
  #colliders = new Map();
  #particles = [];
  #pulses = [];
  #trails = [];
  #tether = null;
  #firewall = { active: false, phase: 0 };

  #mouse = { x: -9999, y: -9999, active: false };
  #grab = null;
  #lastSoundAt = 0;
  #lastFrame = performance.now();
  #accumulator = 0;

  #getHeaderHeight() {
    const el = document.querySelector(".magic-header");
    return el ? el.offsetHeight : 56;
  }

  constructor(canvas, debrisLayer, onCollision = null) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext("2d");
    this.#debrisLayer = debrisLayer;
    this.#onCollision = onCollision;

    this.#initMatter();
    this.#resize();
    this.#initParticles();

    window.addEventListener("resize", () => this.#resize());
    window.addEventListener("pointermove", (e) => {
      this.#mouse.x = e.clientX;
      this.#mouse.y = e.clientY;
      this.#mouse.active = true;
      if (this.#grab) {
        const headerH = this.#getHeaderHeight();
        const { item, ox, oy } = this.#grab;
        const halfW = item.w / 2 + 6;
        const halfH = item.h / 2 + 6;
        this.#grab.targetX = Math.max(halfW, Math.min(this.#w - halfW, e.clientX - ox));
        this.#grab.targetY = Math.max(headerH + halfH, Math.min(this.#h - halfH, e.clientY - oy));
        this.#wakeBody(item.body);
      }
    });

    const releaseGrab = () => {
      this.#grab = null;
    };
    window.addEventListener("pointerup", releaseGrab);
    window.addEventListener("pointercancel", releaseGrab);

    requestAnimationFrame((t) => this.#tick(t));
  }

  #wakeBody(body) {
    const M = window.Matter;
    if (M && M.Sleeping && body) {
      M.Sleeping.set(body, false);
    }
  }

  #wakeAll() {
    for (const item of this.#debris) {
      this.#wakeBody(item.body);
    }
  }

  #getElementAngleRad(el) {
    const tr = window.getComputedStyle(el).transform;
    if (!tr || tr === "none") return 0;
    if (tr.startsWith("matrix3d(")) {
      const vals = tr.slice(9, -1).split(",");
      return Math.atan2(parseFloat(vals[1]) || 0, parseFloat(vals[0]) || 1);
    }
    if (tr.startsWith("matrix(")) {
      const vals = tr.slice(7, -1).split(",");
      return Math.atan2(parseFloat(vals[1]) || 0, parseFloat(vals[0]) || 1);
    }
    return 0;
  }

  #initMatter() {
    const M = window.Matter;
    if (!M) {
      console.warn("Matter.js not loaded");
      return;
    }
    this.#engine = M.Engine.create({
      gravity: { x: 0, y: BASE_GRAVITY_Y, scale: 0.001 },
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 4,
      enableSleeping: true,
    });

    M.Events.on(this.#engine, "collisionStart", (event) => {
      const now = performance.now();
      let maxSpeed = 0;
      let hitPos = null;

      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (a.isSleeping && b.isSleeping) continue;
        const rel = Math.hypot(
          a.velocity.x - b.velocity.x,
          a.velocity.y - b.velocity.y
        );
        if (rel > maxSpeed) {
          maxSpeed = rel;
          const pt = pair.collision?.supports?.[0];
          hitPos = pt ? { x: pt.x, y: pt.y } : (a.isStatic ? b.position : a.position);
        }

        const colId = a.__colliderId || b.__colliderId;
        if (colId && rel > 2.0) {
          const col = this.#colliders.get(colId);
          if (col && typeof col.onHit === "function" && now - col.lastHitAt >= 200) {
            col.lastHitAt = now;
            const debrisBody = a.__colliderId ? b : a;
            const pt = pair.collision?.supports?.[0] || debrisBody.position;
            col.onHit(rel, pt, debrisBody);
          }
        }
      }

      if (maxSpeed > 3.2 && hitPos) {
        this.spawnPulse(hitPos.x, hitPos.y, Math.min(100, 26 + maxSpeed * 5.5));
      }

      if (now - this.#lastSoundAt >= 75 && maxSpeed > 2.5 && typeof this.#onCollision === "function") {
        this.#lastSoundAt = now;
        this.#onCollision(Math.min(1, maxSpeed / 14));
      }
    });
  }

  #rebuildWalls() {
    const M = window.Matter;
    if (!M || !this.#engine) return;
    if (this.#walls.length) {
      M.Composite.remove(this.#engine.world, this.#walls);
    }

    const t = 100;
    const headerH = this.#getHeaderHeight();
    const opts = {
      isStatic: true,
      restitution: 0.12,
      friction: 0.85,
      frictionStatic: 1.0,
      slop: 0.02,
    };

    this.#walls = [
      M.Bodies.rectangle(this.#w / 2, this.#h + t / 2 - 4, this.#w + t * 2, t, opts),
      M.Bodies.rectangle(this.#w / 2, headerH - t / 2, this.#w + t * 2, t, opts),
      M.Bodies.rectangle(-t / 2 + 4, this.#h / 2, t, this.#h + t * 2, opts),
      M.Bodies.rectangle(this.#w + t / 2 - 4, this.#h / 2, t, this.#h + t * 2, opts),
    ];

    M.Composite.add(this.#engine.world, this.#walls);

    for (const item of this.#debris) {
      const bx = Math.max(item.w / 2 + 8, Math.min(this.#w - item.w / 2 - 8, item.body.position.x));
      const by = Math.max(headerH + item.h / 2 + 6, Math.min(this.#h - item.h / 2 - 8, item.body.position.y));
      M.Body.setPosition(item.body, { x: bx, y: by });
      M.Body.setVelocity(item.body, { x: 0, y: 0 });
      this.#wakeBody(item.body);
    }
  }

  #resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.#w = window.innerWidth;
    this.#h = window.innerHeight;
    this.#canvas.width = Math.floor(this.#w * dpr);
    this.#canvas.height = Math.floor(this.#h * dpr);
    this.#ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.#rebuildWalls();
  }

  #initParticles() {
    this.#particles = [];
    for (let i = 0; i < 140; i++) {
      this.#particles.push({
        x: Math.random() * this.#w,
        y: Math.random() * this.#h,
        vx: (Math.random() - 0.5) * 26,
        vy: (Math.random() - 0.5) * 26,
        r: 1.1 + Math.random() * 2.1,
        alpha: 0.22 + Math.random() * 0.55,
      });
    }
  }

  setGravity(enabled) {
    const wasOn = this.#gravityOn;
    this.#gravityOn = Boolean(enabled);
    const M = window.Matter;
    if (!M || !this.#engine) return;

    this.#engine.gravity.x = 0;
    this.#engine.gravity.y = this.#gravityOn ? BASE_GRAVITY_Y : 0;
    this.#wakeAll();

    if (wasOn && !this.#gravityOn) {
      this.spawnPulse(this.#w * 0.5, this.#h * 0.5, Math.max(this.#w, this.#h) * 0.45);
      for (const item of this.#debris) {
        M.Body.setVelocity(item.body, {
          x: (Math.random() - 0.5) * 4.2,
          y: -2.4 - Math.random() * 3.0,
        });
        M.Body.setAngularVelocity(item.body, (Math.random() - 0.5) * 0.06);
      }
    }
  }

  setGravityVector(x, y) {
    if (!this.#engine) return;
    const prevX = this.#engine.gravity.x;
    const prevY = this.#engine.gravity.y;
    this.#engine.gravity.x = x;
    this.#engine.gravity.y = y;
    if (Math.abs(prevX - x) > 0.02 || Math.abs(prevY - y) > 0.02) {
      this.#wakeAll();
    }
  }

  setGravityTilt(tiltX) {
    this.setGravityVector(
      this.#gravityOn ? tiltX : 0,
      this.#gravityOn ? BASE_GRAVITY_Y : 0
    );
  }

  setFinaleMode(enabled) {
    this.#finaleMode = Boolean(enabled);
    if (this.#finaleMode) {
      this.spawnPulse(this.#w * 0.5, this.#h * 0.5, Math.max(this.#w, this.#h) * 0.65);
      for (const p of this.#particles) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 75 + Math.random() * 170;
        p.x = this.#w * 0.5;
        p.y = this.#h * 0.5;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
      }
    }
  }

  setFirewall(active) {
    this.#firewall.active = Boolean(active);
    if (active) this.#firewall.phase = 0;
  }

  #getFirewallGeometry() {
    const headerH = this.#getHeaderHeight();
    const isDesktop = this.#w >= 860;
    const wave = (Math.sin(this.#firewall.phase) + 1) * 0.5;
    if (isDesktop) {
      const gapSize = Math.min(155, Math.max(118, this.#h * 0.19));
      const minC = headerH + gapSize * 0.65 + 24;
      const maxC = this.#h - gapSize * 0.65 - 24;
      const center = minC + (maxC - minC) * wave;
      return {
        orientation: "vertical",
        linePos: this.#w * 0.5,
        gapStart: center - gapSize / 2,
        gapEnd: center + gapSize / 2,
        minEdge: headerH,
        maxEdge: this.#h,
      };
    }
    const gapSize = Math.min(165, Math.max(110, this.#w * 0.34));
    const minC = gapSize * 0.6 + 20;
    const maxC = this.#w - gapSize * 0.6 - 20;
    const center = minC + (maxC - minC) * wave;
    return {
      orientation: "horizontal",
      linePos: Math.max(headerH + 90, this.#h * 0.52),
      gapStart: center - gapSize / 2,
      gapEnd: center + gapSize / 2,
      minEdge: 0,
      maxEdge: this.#w,
    };
  }

  hitsFirewall(x1, y1, x2, y2) {
    if (!this.#firewall.active) return false;
    const fw = this.#getFirewallGeometry();
    const pad = 9;

    if (fw.orientation === "vertical") {
      const lx = fw.linePos;
      const nearEnd = Math.abs(x2 - lx) <= pad && (y2 < fw.gapStart || y2 > fw.gapEnd);
      if (nearEnd) return true;
      if ((x1 - lx) * (x2 - lx) <= 0 && x1 !== x2) {
        const t = (lx - x1) / (x2 - x1);
        const cy = y1 + (y2 - y1) * t;
        if (cy < fw.gapStart || cy > fw.gapEnd) return true;
      }
      return false;
    }

    const ly = fw.linePos;
    const nearEnd = Math.abs(y2 - ly) <= pad && (x2 < fw.gapStart || x2 > fw.gapEnd);
    if (nearEnd) return true;
    if ((y1 - ly) * (y2 - ly) <= 0 && y1 !== y2) {
      const t = (ly - y1) / (y2 - y1);
      const cx = x1 + (x2 - x1) * t;
      if (cx < fw.gapStart || cx > fw.gapEnd) return true;
    }
    return false;
  }

  spawnPulse(x, y, maxRadius = 110, tone = "sage") {
    if (this.#pulses.length > 18) this.#pulses.shift();
    this.#pulses.push({ x, y, r: 8, maxR: maxRadius, alpha: 0.78, tone });
  }

  addTrail(x1, y1, x2, y2) {
    if (this.#trails.length > 8) this.#trails.shift();
    this.#trails.push({ x1, y1, x2, y2, alpha: 0.85 });
  }

  setTether(x1, y1, x2, y2) {
    this.#tether = { x1, y1, x2, y2 };
  }

  clearTether() {
    this.#tether = null;
  }

  repelPoint(x, y, radius = 145, strength = 5.5) {
    const M = window.Matter;
    if (!M || !this.#engine) return;
    for (const item of this.#debris) {
      const b = item.body;
      const dx = b.position.x - x;
      const dy = b.position.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < radius) {
        this.#wakeBody(b);
        const impulse = (1 - dist / radius) * strength * 0.22;
        M.Body.setVelocity(b, {
          x: b.velocity.x + (dx / dist) * impulse,
          y: b.velocity.y + (dy / dist) * impulse,
        });
      }
    }
  }

  setImpactZone(id, getRect, onHit) {
    this.#impactZones.set(id, { getRect, onHit, lastHitAt: 0 });
  }

  clearImpactZone(id) {
    this.#impactZones.delete(id);
  }

  clearAllImpactZones() {
    this.#impactZones.clear();
  }

  setElementCollider(id, el, opts = {}) {
    const M = window.Matter;
    if (!M || !this.#engine || !el) return;
    this.clearCollider(id);

    const rect = el.getBoundingClientRect();
    const w = Math.max(20, el.offsetWidth || rect.width);
    const h = Math.max(20, el.offsetHeight || rect.height);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angleRad = this.#getElementAngleRad(el);

    const body = M.Bodies.rectangle(cx, cy, w, h, {
      isStatic: true,
      restitution: opts.restitution ?? 0.26,
      friction: opts.friction ?? 0.62,
      frictionStatic: 0.9,
      slop: 0.02,
      chamfer: { radius: 4 },
      angle: angleRad,
    });
    body.__colliderId = id;
    M.Composite.add(this.#engine.world, body);

    // Push any pre-existing overlapping debris clear so nothing gets trapped inside
    const headerH = this.#getHeaderHeight();
    for (const item of this.#debris) {
      const b = item.body;
      const overlaps =
        b.bounds.max.x > body.bounds.min.x &&
        b.bounds.min.x < body.bounds.max.x &&
        b.bounds.max.y > body.bounds.min.y &&
        b.bounds.min.y < body.bounds.max.y;
      if (overlaps) {
        this.#wakeBody(b);
        const aboveY = cy - h / 2 - item.h / 2 - 10;
        const belowY = cy + h / 2 + item.h / 2 + 10;
        const targetY =
          b.position.y <= cy && aboveY >= headerH + item.h / 2 + 4
            ? aboveY
            : Math.min(this.#h - item.h / 2 - 8, belowY);
        M.Body.setPosition(b, { x: b.position.x, y: targetY });
        M.Body.setVelocity(b, { x: (Math.random() - 0.5) * 2.4, y: targetY < cy ? -1.8 : 1.8 });
      }
    }

    this.#colliders.set(id, {
      id,
      el,
      body,
      w,
      h,
      cx,
      cy,
      angleRad,
      opts,
      onHit: opts.onHit || null,
      lastHitAt: 0,
    });
  }

  clearCollider(id) {
    const M = window.Matter;
    const col = this.#colliders.get(id);
    if (col && M && this.#engine) {
      M.Composite.remove(this.#engine.world, col.body);
    }
    this.#colliders.delete(id);
  }

  setDynamicCollider(id, getBox, opts = {}) {
    const M = window.Matter;
    if (!M || !this.#engine || typeof getBox !== "function") return;
    this.clearCollider(id);

    const box = getBox();
    if (!box || box.w <= 0 || box.h <= 0) return;

    const body = M.Bodies.rectangle(box.x, box.y, box.w, box.h, {
      isStatic: true,
      restitution: opts.restitution ?? 0.45,
      friction: opts.friction ?? 0.4,
      frictionStatic: 0.6,
      slop: 0.02,
      chamfer: { radius: 3 },
      angle: box.angleRad ?? 0,
    });
    body.__colliderId = id;
    M.Composite.add(this.#engine.world, body);

    this.#colliders.set(id, {
      id,
      getBox,
      body,
      w: box.w,
      h: box.h,
      cx: box.x,
      cy: box.y,
      angleRad: box.angleRad ?? 0,
      opts,
      onHit: opts.onHit || null,
      lastHitAt: 0,
    });
  }

  clearAllColliders() {
    const M = window.Matter;
    if (M && this.#engine) {
      for (const col of this.#colliders.values()) {
        M.Composite.remove(this.#engine.world, col.body);
      }
    }
    this.#colliders.clear();
  }

  spawnDebrisFromRect(rect, htmlClone, opts = {}) {
    const M = window.Matter;
    if (!M || !this.#engine) return null;

    // Удаляем id у клона и всех его потомков, чтобы в DOM не было дубликатов
    htmlClone.removeAttribute("id");
    htmlClone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));

    const headerH = this.#getHeaderHeight();
    const w = Math.max(22, rect.width);
    const h = Math.max(22, rect.height);
    let cx = Math.max(w / 2 + 8, Math.min(this.#w - w / 2 - 8, rect.left + w / 2));
    let cy = Math.max(headerH + h / 2 + 6, Math.min(this.#h - h / 2 - 8, rect.top + h / 2));

    for (const existing of this.#debris) {
      if (Math.hypot(existing.body.position.x - cx, existing.body.position.y - cy) < 12) {
        cy = Math.max(headerH + h / 2 + 6, cy - 16);
      }
    }

    const wrapper = document.createElement("div");
    wrapper.className = "debris-piece";
    wrapper.style.width = `${w}px`;
    wrapper.style.height = `${h}px`;
    wrapper.appendChild(htmlClone);
    this.#debrisLayer.appendChild(wrapper);

    const body = M.Bodies.rectangle(cx, cy, w, h, {
      restitution: opts.restitution ?? 0.14,
      friction: opts.friction ?? 0.72,
      frictionStatic: opts.frictionStatic ?? 0.95,
      frictionAir: opts.frictionAir ?? 0.014,
      density: opts.density ?? 0.002,
      slop: 0.02,
      sleepThreshold: 35,
      chamfer: { radius: Math.min(4, w * 0.12, h * 0.12) },
      angle: opts.rot ?? 0,
    });

    M.Body.setVelocity(body, {
      x: Math.max(-14, Math.min(14, (opts.vx ?? (Math.random() - 0.5) * 140) / 55)),
      y: Math.max(-14, Math.min(14, (opts.vy ?? -80) / 55)),
    });
    M.Body.setAngularVelocity(
      body,
      Math.max(-0.22, Math.min(0.22, (opts.vrot ?? (Math.random() - 0.5) * 3) * 0.02))
    );
    M.Composite.add(this.#engine.world, body);

    const item = {
      el: wrapper,
      body,
      w,
      h,
      tag: opts.tag ?? "debris",
      lastTouchedAt: performance.now(),
    };

    wrapper.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      item.lastTouchedAt = performance.now();
      this.#wakeAll();
      this.#grab = {
        item,
        ox: e.clientX - body.position.x,
        oy: e.clientY - body.position.y,
        targetX: body.position.x,
        targetY: body.position.y,
      };
    });

    this.#debris.push(item);
    return item;
  }

  clearDebris() {
    const M = window.Matter;
    this.#grab = null;
    this.#tether = null;
    this.#trails = [];
    this.#pulses = [];
    this.#firewall.active = false;
    for (const item of this.#debris) {
      item.el.remove();
      if (M && this.#engine) {
        M.Composite.remove(this.#engine.world, item.body);
      }
    }
    this.#debris = [];
  }

  get debrisCount() {
    return this.#debris.length;
  }

  #syncColliders() {
    const M = window.Matter;
    if (!M || !this.#engine || !this.#colliders.size) return;

    for (const col of this.#colliders.values()) {
      const box = typeof col.getBox === "function" ? col.getBox() : null;
      if (!box || box.w <= 0 || box.h <= 0) continue;

      const angleRad = box.angleRad ?? 0;

      if (Math.abs(box.w - col.w) > 3 || Math.abs(box.h - col.h) > 3) {
        M.Composite.remove(this.#engine.world, col.body);
        const rebuilt = M.Bodies.rectangle(box.x, box.y, box.w, box.h, {
          isStatic: true,
          restitution: col.opts.restitution ?? 0.45,
          friction: col.opts.friction ?? 0.4,
          frictionStatic: 0.6,
          slop: 0.02,
          chamfer: { radius: 3 },
          angle: angleRad,
        });
        rebuilt.__colliderId = col.id;
        M.Composite.add(this.#engine.world, rebuilt);
        col.body = rebuilt;
        col.w = box.w;
        col.h = box.h;
      }

      const dx = box.x - col.cx;
      const dy = box.y - col.cy;
      const dAngle = angleRad - col.angleRad;
      const moved = Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3 || Math.abs(dAngle) > 0.004;

      if (moved) {
        M.Body.setPosition(col.body, { x: box.x, y: box.y });
        M.Body.setAngle(col.body, angleRad);

        // Будим и толкаем обломки, если движущийся бегунок задел их
        for (const item of this.#debris) {
          const b = item.body;
          const near =
            b.bounds.max.x >= col.body.bounds.min.x - 8 &&
            b.bounds.min.x <= col.body.bounds.max.x + 8 &&
            b.bounds.max.y >= col.body.bounds.min.y - 8 &&
            b.bounds.min.y <= col.body.bounds.max.y + 8;
          if (near) {
            this.#wakeBody(b);
            if (Math.hypot(dx, dy) > 0.6) {
              const pushX = Math.max(-10, Math.min(10, dx * 0.7));
              const pushY = Math.max(-10, Math.min(10, dy * 0.7)) - 0.85;
              M.Body.setVelocity(b, {
                x: Math.max(-16, Math.min(16, b.velocity.x * 0.5 + pushX)),
                y: Math.max(-16, Math.min(16, b.velocity.y * 0.5 + pushY)),
              });
            }
          }
        }

        col.cx = box.x;
        col.cy = box.y;
        col.angleRad = angleRad;
      }
    }
  }

  #tick(now) {
    const frameMs = Math.min(50, Math.max(0, now - this.#lastFrame));
    const dt = Math.min(0.05, frameMs / 1000);
    this.#lastFrame = now;

    if (this.#firewall.active) {
      this.#firewall.phase += dt * 1.9;
    }

    this.#accumulator = Math.min(this.#accumulator + frameMs, FIXED_DT * 3);
    while (this.#accumulator >= FIXED_DT) {
      this.#stepMatter(FIXED_DT, now);
      this.#accumulator -= FIXED_DT;
    }

    this.#syncDebrisDOM();
    this.#drawCanvas(dt);

    requestAnimationFrame((t) => this.#tick(t));
  }

  #stepMatter(dtMs, now) {
    const M = window.Matter;
    if (!M || !this.#engine) return;

    this.#syncColliders();

    if (this.#grab) {
      const { item, targetX, targetY } = this.#grab;
      const body = item.body;
      this.#wakeBody(body);
      const dx = targetX - body.position.x;
      const dy = targetY - body.position.y;
      const maxSpd = 22;
      const vx = Math.max(-maxSpd, Math.min(maxSpd, dx * 0.3));
      const vy = Math.max(-maxSpd, Math.min(maxSpd, dy * 0.3));
      M.Body.setVelocity(body, { x: vx, y: vy });
      M.Body.setAngularVelocity(body, body.angularVelocity * 0.78);
      item.lastTouchedAt = now;
    }

    const air = this.#gravityOn ? 0.016 : 0.006;
    for (const item of this.#debris) {
      const b = item.body;
      b.frictionAir = air;

      const maxLinear = 24;
      if (b.speed > maxLinear) {
        const scale = maxLinear / b.speed;
        M.Body.setVelocity(b, { x: b.velocity.x * scale, y: b.velocity.y * scale });
      }
      if (Math.abs(b.angularVelocity) > 0.3) {
        M.Body.setAngularVelocity(b, Math.sign(b.angularVelocity) * 0.3);
      }

      if (
        this.#gravityOn &&
        !b.isSleeping &&
        this.#grab?.item !== item &&
        now - item.lastTouchedAt > 400 &&
        b.speed < 0.22 &&
        Math.abs(b.angularVelocity) < 0.02
      ) {
        M.Body.setVelocity(b, { x: b.velocity.x * 0.82, y: b.velocity.y * 0.82 });
        M.Body.setAngularVelocity(b, b.angularVelocity * 0.75);
      }
    }

    M.Engine.update(this.#engine, dtMs);

    for (const item of this.#debris) {
      const b = item.body;

      for (const zone of this.#impactZones.values()) {
        if (now - zone.lastHitAt < 420) continue;
        const r = zone.getRect();
        if (!r || r.width === 0) continue;
        const pad = 6;
        const overlaps =
          b.bounds.max.x >= r.left - pad &&
          b.bounds.min.x <= r.right + pad &&
          b.bounds.max.y >= r.top - pad &&
          b.bounds.min.y <= r.bottom + pad;
        const isGrabbed = this.#grab?.item === item;
        const recentlyThrown = now - item.lastTouchedAt < 1600;
        if (overlaps && ((isGrabbed && b.speed > 2.4) || (recentlyThrown && b.speed > 2.8))) {
          zone.lastHitAt = now;
          if (isGrabbed) this.#grab = null;
          this.#wakeBody(b);
          M.Body.setVelocity(b, {
            x: -b.velocity.x * 0.45 + (Math.random() - 0.5) * 3.2,
            y: -Math.abs(b.velocity.y) * 0.45 - 3.6,
          });
          zone.onHit(item, b.speed);
        }
      }
    }
  }

  #syncDebrisDOM() {
    for (const item of this.#debris) {
      const b = item.body;
      const x = b.position.x - item.w / 2;
      const y = b.position.y - item.h / 2;
      item.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${b.angle.toFixed(3)}rad)`;
    }
  }

  #drawCanvas(dt) {
    const ctx = this.#ctx;
    ctx.clearRect(0, 0, this.#w, this.#h);

    ctx.strokeStyle = this.#finaleMode ? "rgba(59, 92, 77, 0.14)" : "rgba(212, 220, 215, 0.035)";
    ctx.lineWidth = 1;
    const step = 64;
    ctx.beginPath();
    for (let x = 0; x < this.#w; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, this.#h);
    }
    for (let y = 0; y < this.#h; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(this.#w, y + 0.5);
    }
    ctx.stroke();

    this.#drawViewportTelemetry(ctx);

    if (this.#firewall.active) {
      this.#drawFirewall(ctx);
    }

    for (let i = this.#trails.length - 1; i >= 0; i--) {
      const tr = this.#trails[i];
      tr.alpha -= dt * 1.25;
      if (tr.alpha <= 0) {
        this.#trails.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = `rgba(143, 163, 153, ${(tr.alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.#tether) {
      const { x1, y1, x2, y2 } = this.#tether;
      ctx.save();
      ctx.strokeStyle = "rgba(155, 230, 195, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = "rgba(155, 230, 195, 0.8)";
      ctx.beginPath();
      ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = this.#pulses.length - 1; i >= 0; i--) {
      const p = this.#pulses[i];
      p.r += (p.maxR - p.r) * Math.min(1, dt * 6.5) + dt * 45;
      p.alpha -= dt * 1.4;
      if (p.alpha <= 0 || p.r >= p.maxR) {
        this.#pulses.splice(i, 1);
        continue;
      }
      ctx.strokeStyle =
        p.tone === "red"
          ? `rgba(201, 104, 104, ${(p.alpha * 0.85).toFixed(3)})`
          : `rgba(143, 163, 153, ${(p.alpha * 0.65).toFixed(3)})`;
      ctx.lineWidth = p.tone === "red" ? 2 : 1.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const count = this.#finaleMode ? this.#particles.length : !this.#gravityOn ? 85 : 42;
    const mouseR = this.#finaleMode ? 175 : 120;

    for (let i = 0; i < count; i++) {
      const p = this.#particles[i];
      if (this.#mouse.active) {
        const dx = p.x - this.#mouse.x;
        const dy = p.y - this.#mouse.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < mouseR) {
          const force = ((mouseR - d) / mouseR) * (this.#finaleMode ? 240 : 95);
          p.vx += (dx / d) * force * dt;
          p.vy += (dy / d) * force * dt;
        }
      }

      p.vx *= Math.pow(0.985, dt * 60);
      p.vy *= Math.pow(0.985, dt * 60);
      if (!this.#gravityOn && !this.#finaleMode) p.vy -= 8 * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 0) p.x += this.#w;
      if (p.x > this.#w) p.x -= this.#w;
      if (p.y < 0) p.y += this.#h;
      if (p.y > this.#h) p.y -= this.#h;

      ctx.fillStyle = this.#finaleMode
        ? `rgba(143, 163, 153, ${p.alpha})`
        : `rgba(59, 92, 77, ${p.alpha * 0.78})`;
      ctx.fillRect(p.x, p.y, p.r, p.r);
    }

    if (this.#finaleMode) {
      const limit = Math.min(56, this.#particles.length);
      const maxDistSq = 120 * 120;
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(143, 163, 153, 0.14)";
      ctx.beginPath();
      for (let i = 0; i < limit; i++) {
        const a = this.#particles[i];
        for (let j = i + 1; j < limit; j++) {
          const b = this.#particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (dx * dx + dy * dy < maxDistSq) {
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        }
      }
      ctx.stroke();
    }
  }

  #drawFirewall(ctx) {
    const fw = this.#getFirewallGeometry();
    ctx.save();
    ctx.shadowColor = "rgba(185, 58, 58, 0.85)";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(205, 74, 74, 0.85)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    if (fw.orientation === "vertical") {
      ctx.moveTo(fw.linePos, fw.minEdge);
      ctx.lineTo(fw.linePos, fw.gapStart);
      ctx.moveTo(fw.linePos, fw.gapEnd);
      ctx.lineTo(fw.linePos, fw.maxEdge);
    } else {
      ctx.moveTo(fw.minEdge, fw.linePos);
      ctx.lineTo(fw.gapStart, fw.linePos);
      ctx.moveTo(fw.gapEnd, fw.linePos);
      ctx.lineTo(fw.maxEdge, fw.linePos);
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#e28a8a";
    if (fw.orientation === "vertical") {
      ctx.fillRect(fw.linePos - 5, fw.gapStart - 2, 10, 4);
      ctx.fillRect(fw.linePos - 5, fw.gapEnd - 2, 10, 4);
    } else {
      ctx.fillRect(fw.gapStart - 2, fw.linePos - 5, 4, 10);
      ctx.fillRect(fw.gapEnd - 2, fw.linePos - 5, 4, 10);
    }
    ctx.restore();
  }

  #drawViewportTelemetry(ctx) {
    const pad = 18;
    const topY = 74;
    const len = 14;
    ctx.strokeStyle = "rgba(143, 163, 153, 0.22)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(pad, topY + len);
    ctx.lineTo(pad, topY);
    ctx.lineTo(pad + len, topY);
    ctx.moveTo(this.#w - pad - len, topY);
    ctx.lineTo(this.#w - pad, topY);
    ctx.lineTo(this.#w - pad, topY + len);
    ctx.moveTo(pad, this.#h - pad - len);
    ctx.lineTo(pad, this.#h - pad);
    ctx.lineTo(pad + len, this.#h - pad);
    ctx.moveTo(this.#w - pad - len, this.#h - pad);
    ctx.lineTo(this.#w - pad, this.#h - pad);
    ctx.lineTo(this.#w - pad, this.#h - pad - len);
    ctx.stroke();

    if (this.#w >= 640 && this.#mouse.active) {
      ctx.fillStyle = "rgba(143, 163, 153, 0.28)";
      ctx.font = "10px 'IBM Plex Mono', monospace";
      const mx = Math.round(this.#mouse.x).toString().padStart(4, "0");
      const my = Math.round(this.#mouse.y).toString().padStart(4, "0");
      ctx.fillText(`PTR // ${mx} : ${my}`, pad + 8, this.#h - pad - 6);

      const grav = this.#gravityOn ? "1.00G" : "0.00G";
      const statusText = `FIELD // ${grav} // OBJ:${this.#debris.length}`;
      const tw = ctx.measureText(statusText).width;
      ctx.fillText(statusText, this.#w - pad - tw - 8, this.#h - pad - 6);
    }
  }
}

export default PhysicsWorld;