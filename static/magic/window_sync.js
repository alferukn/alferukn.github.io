// WindowManager с авто-очисткой зависших окон (heartbeat + TTL)
const HEARTBEAT_MS = 1000;
const STALE_TTL_MS = 4500;

class WindowManager {
  #windows = [];
  #count = 0;
  #id;
  #winData;
  #winShapeChangeCallback;
  #winChangeCallback;
  #removed = false;
  #lastHeartbeat = 0;
  #heartbeatTimer = null;

  constructor() {
    const that = this;

    addEventListener("storage", (event) => {
      if (event.key === "windows") {
        let newWindows = [];
        try {
          newWindows = JSON.parse(event.newValue) || [];
        } catch {
          newWindows = [];
        }
        const winChange = that.#didWindowsChange(that.#windows || [], newWindows);
        that.#windows = newWindows;

        if (winChange && that.#winChangeCallback) {
          that.#winChangeCallback();
        }
      }
    });

    const cleanup = () => {
      if (that.#removed) return;
      that.#removed = true;
      that.#stopHeartbeat();

      const now = Date.now();
      const fresh = that.#pruneStale(that.#readWindowsFromStorage(), now).filter(
        (w) => w.id != that.#id
      );
      that.#windows = fresh;
      localStorage.setItem("windows", JSON.stringify(fresh));
      if (fresh.length === 0) {
        localStorage.setItem("count", "0");
      }
    };

    window.addEventListener("beforeunload", cleanup);
    window.addEventListener("pagehide", cleanup);

    window.addEventListener("pageshow", (event) => {
      if (event.persisted && that.#removed) {
        that.#removed = false;
        that.#syncToStorage(true);
        that.#startHeartbeat();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !that.#removed && that.#winData) {
        that.#syncToStorage(true);
      }
    });
  }

  #readWindowsFromStorage() {
    try {
      const parsed = JSON.parse(localStorage.getItem("windows"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  #pruneStale(list, now) {
    return list.filter(
      (w) =>
        w &&
        w.id != null &&
        typeof w.lastSeen === "number" &&
        now - w.lastSeen <= STALE_TTL_MS
    );
  }

  #startHeartbeat() {
    this.#stopHeartbeat();
    this.#heartbeatTimer = setInterval(() => {
      if (!this.#removed && this.#winData) {
        this.#syncToStorage(false);
      }
    }, HEARTBEAT_MS);
  }

  #stopHeartbeat() {
    if (this.#heartbeatTimer !== null) {
      clearInterval(this.#heartbeatTimer);
      this.#heartbeatTimer = null;
    }
  }

  #didWindowsChange(pWins, nWins) {
    if (pWins.length !== nWins.length) {
      return true;
    }
    for (let i = 0; i < pWins.length; i++) {
      if (pWins[i].id !== nWins[i].id) return true;
    }
    return false;
  }

  #syncToStorage(forceShapeUpdate = false) {
    if (!this.#winData || this.#removed) return;

    const now = Date.now();
    const winShape = this.getWinShape();
    const shapeChanged =
      winShape.x !== this.#winData.shape.x ||
      winShape.y !== this.#winData.shape.y ||
      winShape.w !== this.#winData.shape.w ||
      winShape.h !== this.#winData.shape.h;

    if (shapeChanged) {
      this.#winData.shape = winShape;
      if (this.#winShapeChangeCallback) this.#winShapeChangeCallback();
    }

    const raw = this.#readWindowsFromStorage();
    const pruned = this.#pruneStale(raw, now);
    const hadStale = pruned.length !== raw.length;
    const idx = pruned.findIndex((w) => w.id == this.#id);

    const needsWrite =
      forceShapeUpdate ||
      shapeChanged ||
      hadStale ||
      idx === -1 ||
      now - this.#lastHeartbeat >= HEARTBEAT_MS;

    if (!needsWrite) return;

    this.#lastHeartbeat = now;
    this.#winData.lastSeen = now;

    if (idx !== -1) {
      pruned[idx] = { ...this.#winData };
    } else {
      pruned.push({ ...this.#winData });
    }

    const listChanged = this.#didWindowsChange(this.#windows || [], pruned);
    this.#windows = pruned;
    this.updateWindowsLocalStorage();

    if (listChanged && this.#winChangeCallback) {
      this.#winChangeCallback();
    }
  }

  init(metaData) {
    const now = Date.now();
    const active = this.#pruneStale(this.#readWindowsFromStorage(), now);

    this.#count = active.length === 0 ? 0 : Number(localStorage.getItem("count")) || 0;
    this.#count++;

    this.#id = this.#count;
    this.#lastHeartbeat = now;
    const shape = this.getWinShape();
    this.#winData = { id: this.#id, shape, metaData, lastSeen: now };
    active.push({ ...this.#winData });

    this.#windows = active;
    localStorage.setItem("count", String(this.#count));
    this.updateWindowsLocalStorage();
    this.#startHeartbeat();
  }

  getWinShape() {
    return {
      x: window.screenLeft,
      y: window.screenTop,
      w: window.innerWidth,
      h: window.innerHeight,
    };
  }

  getWindowIndexFromId(id) {
    if (!Array.isArray(this.#windows)) return -1;
    for (let i = 0; i < this.#windows.length; i++) {
      if (this.#windows[i].id == id) return i;
    }
    return -1;
  }

  updateWindowsLocalStorage() {
    localStorage.setItem("windows", JSON.stringify(this.#windows || []));
  }

  update() {
    this.#syncToStorage(false);
  }

  setWinShapeChangeCallback(callback) {
    this.#winShapeChangeCallback = callback;
  }

  setWinChangeCallback(callback) {
    this.#winChangeCallback = callback;
  }

  getWindows() {
    return this.#windows || [];
  }

  getThisWindowData() {
    return this.#winData;
  }

  getThisWindowID() {
    return this.#id;
  }
}

export default WindowManager;