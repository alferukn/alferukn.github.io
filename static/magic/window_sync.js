// Exact WindowManager from multipleWindow3dScene (+ Safari pagehide & index guards)
class WindowManager {
  #windows;
  #count;
  #id;
  #winData;
  #winShapeChangeCallback;
  #winChangeCallback;
  #removed = false;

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
      if (!Array.isArray(that.#windows)) return;
      const index = that.getWindowIndexFromId(that.#id);
      if (index !== -1) {
        that.#windows.splice(index, 1);
        that.updateWindowsLocalStorage();
      }
    };

    window.addEventListener("beforeunload", cleanup);
    window.addEventListener("pagehide", cleanup);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && that.#removed) {
        that.#removed = false;
        // Перечитываем актуальные данные из localStorage
        try {
          that.#windows = JSON.parse(localStorage.getItem("windows")) || [];
        } catch {
          that.#windows = [];
        }
        const idx = that.getWindowIndexFromId(that.#id);
        if (idx === -1 && that.#winData) {
          that.#winData.shape = that.getWinShape();
          that.#windows.push(that.#winData);
          that.updateWindowsLocalStorage();
        }
        that.#winChangeCallback?.();
      }
    });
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

  init(metaData) {
    try {
      this.#windows = JSON.parse(localStorage.getItem("windows")) || [];
    } catch {
      this.#windows = [];
    }
    this.#count = Number(localStorage.getItem("count")) || 0;
    this.#count++;

    this.#id = this.#count;
    const shape = this.getWinShape();
    this.#winData = { id: this.#id, shape, metaData };
    this.#windows.push(this.#winData);

    localStorage.setItem("count", String(this.#count));
    this.updateWindowsLocalStorage();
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
    const winShape = this.getWinShape();

    if (
      winShape.x !== this.#winData.shape.x ||
      winShape.y !== this.#winData.shape.y ||
      winShape.w !== this.#winData.shape.w ||
      winShape.h !== this.#winData.shape.h
    ) {
      this.#winData.shape = winShape;
      const index = this.getWindowIndexFromId(this.#id);
      if (index !== -1) {
        this.#windows[index].shape = winShape;
      }
      if (this.#winShapeChangeCallback) this.#winShapeChangeCallback();
      this.updateWindowsLocalStorage();
    }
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
