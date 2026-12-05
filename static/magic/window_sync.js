// ─── window_sync.js ────────────────────────────────────────────────
// Multi-window state sync via BroadcastChannel + per-window localStorage keys + backup poll,
// viewport-chrome offset compensation, shared portal mode sync & ghost TTL pruning.

const CHANNEL_NAME = "mrchix_portal_sync_v1";
const KEY_PREFIX = "mrchix_pw:";
const MODE_KEY = "mrchix_portal_mode";
const STALE_TTL_MS = 1600;
const HEARTBEAT_MS = 320;
const POLL_MS = 250;

export class WindowSync {
  #id;
  #createdAt;
  #channel = null;
  #nodes = new Map();
  #lastGeom = { x: 0, y: 0, w: 0, h: 0 };
  #lastSentAt = 0;
  #lastPollAt = 0;
  #heartbeatTimer = null;
  #mode = "core";
  #onChange;
  #onModeChange;
  #destroyed = false;

  constructor({ onChange = null, onModeChange = null } = {}) {
    this.#id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.#createdAt = Date.now();
    this.#onChange = onChange;
    this.#onModeChange = onModeChange;

    const savedMode = this.#readStorage(MODE_KEY);
    if (savedMode === "core" || savedMode === "prism" || savedMode === "swarm") {
      this.#mode = savedMode;
    }

    try {
      if ("BroadcastChannel" in window) {
        this.#channel = new BroadcastChannel(CHANNEL_NAME);
        this.#channel.addEventListener("message", (e) => this.#onMessage(e.data));
      }
    } catch {
      this.#channel = null;
    }

    window.addEventListener("storage", this.#handleStorage);
    window.addEventListener("pagehide", this.#handleUnload);
    window.addEventListener("beforeunload", this.#handleUnload);

    this.#syncFromStorage();
    this.broadcastSelf(true);

    this.#heartbeatTimer = setInterval(() => {
      if (!this.#destroyed) {
        this.broadcastSelf(true);
        this.#syncFromStorage();
        this.#pruneStale();
      }
    }, HEARTBEAT_MS);
  }

  get id() {
    return this.#id;
  }

  get mode() {
    return this.#mode;
  }

  getViewportRect() {
    const iw = window.innerWidth;
    const ih = window.innerHeight;
    if (iw <= 0 || ih <= 0) {
      return { x: this.#lastGeom.x, y: this.#lastGeom.y, w: 0, h: 0 };
    }
    const ow = window.outerWidth || iw;
    const oh = window.outerHeight || ih;
    const sx = window.screenX ?? window.screenLeft ?? 0;
    const sy = window.screenY ?? window.screenTop ?? 0;
    const sideFrame = Math.max(0, Math.round((ow - iw) / 2));
    const topChrome = Math.max(0, oh - ih - sideFrame);
    return {
      x: Math.round(sx + sideFrame),
      y: Math.round(sy + topChrome),
      w: iw,
      h: ih,
    };
  }

  setMode(nextMode, emitLocal = true) {
    if (nextMode !== "core" && nextMode !== "prism" && nextMode !== "swarm") return;
    if (this.#mode === nextMode) return;
    this.#mode = nextMode;
    this.#writeStorage(MODE_KEY, nextMode);
    this.#post({ type: "mode", mode: nextMode, from: this.#id });
    if (emitLocal && typeof this.#onModeChange === "function") {
      this.#onModeChange(nextMode);
    }
  }

  tick() {
    if (this.#destroyed) return;
    const rect = this.getViewportRect();
    const now = performance.now();
    const moved =
      rect.x !== this.#lastGeom.x ||
      rect.y !== this.#lastGeom.y ||
      rect.w !== this.#lastGeom.w ||
      rect.h !== this.#lastGeom.h;

    if (moved || now - this.#lastSentAt >= HEARTBEAT_MS) {
      this.broadcastSelf(true, rect);
    }
    if (now - this.#lastPollAt >= POLL_MS) {
      this.#lastPollAt = now;
      this.#syncFromStorage();
    }
    this.#pruneStale();
  }

  broadcastSelf(persistStorage = false, rect = this.getViewportRect()) {
    if (this.#destroyed) return;
    this.#lastGeom = rect;
    this.#lastSentAt = performance.now();

    if (rect.w <= 0 || rect.h <= 0) {
      this.#nodes.delete(this.#id);
      this.#removeStorage(`${KEY_PREFIX}${this.#id}`);
      this.#post({ type: "remove", id: this.#id });
      return;
    }

    const node = {
      id: this.#id,
      createdAt: this.#createdAt,
      updatedAt: Date.now(),
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      cx: rect.x + rect.w / 2,
      cy: rect.y + rect.h / 2,
    };

    const hadNode = this.#nodes.has(this.#id);
    this.#nodes.set(this.#id, node);
    this.#post({ type: "upsert", node });

    if (persistStorage) {
      this.#writeStorage(`${KEY_PREFIX}${this.#id}`, JSON.stringify(node));
    }

    if (!hadNode && typeof this.#onChange === "function") {
      this.#onChange(this.getNodes());
    }
  }

  getNodes() {
    return Array.from(this.#nodes.values()).sort(
      (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)
    );
  }

  hasStackedTabs() {
    const nodes = this.getNodes();
    if (nodes.length < 2) return false;
    const self = this.#nodes.get(this.#id);
    if (!self) return false;
    return nodes.some(
      (other) =>
        other.id !== self.id &&
        Math.abs(other.x - self.x) <= 18 &&
        Math.abs(other.y - self.y) <= 18 &&
        Math.abs(other.w - self.w) <= 20 &&
        Math.abs(other.h - self.h) <= 20
    );
  }

  destroy() {
    if (this.#destroyed) return;
    this.#destroyed = true;
    clearInterval(this.#heartbeatTimer);
    window.removeEventListener("storage", this.#handleStorage);
    window.removeEventListener("pagehide", this.#handleUnload);
    window.removeEventListener("beforeunload", this.#handleUnload);
    this.#removeStorage(`${KEY_PREFIX}${this.#id}`);
    this.#post({ type: "remove", id: this.#id });
    try {
      this.#channel?.close();
    } catch {}
  }

  #post(payload) {
    try {
      this.#channel?.postMessage(payload);
    } catch {}
  }

  #onMessage(msg) {
    if (!msg || typeof msg !== "object" || this.#destroyed) return;
    if (msg.type === "upsert" && msg.node && msg.node.id !== this.#id) {
      const existed = this.#nodes.has(msg.node.id);
      this.#nodes.set(msg.node.id, msg.node);
      if (!existed && typeof this.#onChange === "function") {
        this.#onChange(this.getNodes());
      }
    } else if (msg.type === "remove" && msg.id && msg.id !== this.#id) {
      if (this.#nodes.delete(msg.id) && typeof this.#onChange === "function") {
        this.#onChange(this.getNodes());
      }
    } else if (msg.type === "mode" && msg.from !== this.#id) {
      if (msg.mode === "core" || msg.mode === "prism" || msg.mode === "swarm") {
        this.#mode = msg.mode;
        if (typeof this.#onModeChange === "function") {
          this.#onModeChange(msg.mode);
        }
      }
    }
  }

  #handleStorage = (e) => {
    if (!e.key || this.#destroyed) return;
    if (e.key === MODE_KEY && e.newValue && e.newValue !== this.#mode) {
      if (e.newValue === "core" || e.newValue === "prism" || e.newValue === "swarm") {
        this.#mode = e.newValue;
        if (typeof this.#onModeChange === "function") {
          this.#onModeChange(this.#mode);
        }
      }
      return;
    }

    if (!e.key.startsWith(KEY_PREFIX)) return;
    const id = e.key.slice(KEY_PREFIX.length);
    if (id === this.#id) return;

    if (!e.newValue) {
      if (this.#nodes.delete(id) && typeof this.#onChange === "function") {
        this.#onChange(this.getNodes());
      }
      return;
    }

    try {
      const parsed = JSON.parse(e.newValue);
      if (parsed && parsed.id) {
        const existed = this.#nodes.has(parsed.id);
        this.#nodes.set(parsed.id, parsed);
        if (!existed && typeof this.#onChange === "function") {
          this.#onChange(this.getNodes());
        }
      }
    } catch {}
  };

  #handleUnload = () => {
    this.destroy();
  };

  #syncFromStorage() {
    const now = Date.now();
    let changed = false;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(KEY_PREFIX)) continue;
        const id = key.slice(KEY_PREFIX.length);
        if (id === this.#id) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.id && now - parsed.updatedAt < STALE_TTL_MS) {
            const prev = this.#nodes.get(parsed.id);
            if (!prev) changed = true;
            if (!prev || parsed.updatedAt >= prev.updatedAt) {
              this.#nodes.set(parsed.id, parsed);
            }
          } else {
            localStorage.removeItem(key);
          }
        } catch {
          localStorage.removeItem(key);
        }
      }

      const modeVal = localStorage.getItem(MODE_KEY);
      if (
        (modeVal === "core" || modeVal === "prism" || modeVal === "swarm") &&
        modeVal !== this.#mode
      ) {
        this.#mode = modeVal;
        if (typeof this.#onModeChange === "function") {
          this.#onModeChange(this.#mode);
        }
      }
    } catch {}
    if (changed && typeof this.#onChange === "function") {
      this.#onChange(this.getNodes());
    }
  }

  #pruneStale() {
    const now = Date.now();
    let changed = false;
    for (const [id, node] of this.#nodes.entries()) {
      if (id === this.#id) continue;
      if (now - node.updatedAt > STALE_TTL_MS) {
        this.#nodes.delete(id);
        this.#removeStorage(`${KEY_PREFIX}${id}`);
        changed = true;
      }
    }
    if (changed && typeof this.#onChange === "function") {
      this.#onChange(this.getNodes());
    }
  }

  #readStorage(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  }

  #writeStorage(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  }

  #removeStorage(k) {
    try {
      localStorage.removeItem(k);
    } catch {}
  }
}

export default WindowSync;
