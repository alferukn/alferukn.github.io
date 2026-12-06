// ─── stage_app.js ──────────────────────────────────────────────────
// Full-viewport fourth-wall experience.

import { MagicSFX } from "./sfx.js";
import { PhysicsWorld } from "./physics_bg.js";

const sfx = new MagicSFX();
const physics = new PhysicsWorld(
  document.getElementById("bg-canvas"),
  document.getElementById("debris-layer"),
  (impact) => sfx.metalClank(impact)
);

// ── State ──────────────────────────────────────────────────────────
let lang = localStorage.getItem("site_lang") === "en" ? "en" : "ru";
let user = { display_name: "Operator", login: "operator", avatar_url: null, sex: null };
let stage = "ACT0_INTRO";
let gravityOn = true;
let gravityLockHits = 0;
let audioMuted = false;
let sfxFightDone = false;
let contextTrappedOnce = false;
let backTrapsUsed = 0;
let exitBtnHits = 0;
let lastExitAlertAt = 0;
let attemptedUnloadAt = 0;
let typeTimer = null;
let finaleReport = null;
let finaleStatus = "idle"; // "idle" | "loading" | "ready" | "error"
let sliderRollRaf = null;
let chaseStep = 0;
let runStartedAt = performance.now();
let darkSwitchMovesLeft = 1;
let channelADone = false;
let keyStatusKind = null;
let suppressUnload = false;
let stuckPhase = "LOADING";
let stuckScanState = "idle";
let stageCleanups = [];

const telemetry = {
  exit_attempts: 0,
  back_attempts: 0,
  broken_elements: 0,
  clicks: 0,
  inspect_attempts: 0,
  sfx_fights: 0,
  title_broken: 0,
  gravity_toggled: false,
  progress_method: "scanner_drag",
};

// ── DOM refs ───────────────────────────────────────────────────────
const stageMain = document.getElementById("stage-main");
const stageCard = document.getElementById("stage-card");
const stageKicker = document.getElementById("stage-kicker");
const stageCode = document.getElementById("stage-code");
const narratorEl = document.getElementById("narrator-text");
const actArea = document.getElementById("act-area");
const exitAlert = document.getElementById("exit-alert");
const topDangerBar = document.getElementById("top-danger-bar");
const brandTrapBtn = document.getElementById("brand-trap");
const exitBtn = document.getElementById("exit-btn");
const userBadge = document.getElementById("user-badge");
const gravityBtn = document.getElementById("gravity-toggle");
const audioBtn = document.getElementById("audio-toggle");
const langJoin = document.getElementById("lang-join");
const stuckDock = document.getElementById("stuck-dock");
const vaultDock = document.getElementById("vault-dock");
const finaleCard = document.getElementById("finale-card");
const dragGhost = document.getElementById("drag-ghost");
const darkRoomLayer = document.getElementById("dark-room-layer");
const darknessOverlay = document.getElementById("darkness-overlay");
const lightSwitchBtn = document.getElementById("light-switch");
const decoySwitch1 = document.getElementById("decoy-switch-1");
const decoySwitch2 = document.getElementById("decoy-switch-2");
const forgotKeyBtn = document.getElementById("btn-forgot-key");
const keyHintWindow = document.getElementById("key-hint-window");
const keyHintKicker = document.getElementById("key-hint-kicker");
const keyHintText = document.getElementById("key-hint-text");
const closeKeyHintBtn = document.getElementById("btn-close-key-hint");

function g(male, female, neutral) {
  if (user.sex === "male") return male;
  if (user.sex === "female") return female;
  return neutral;
}

// ── Localization ───────────────────────────────────────────────────
const I18N = {
  ru: {
    pageTitle404: "404 // MRChix",
    pageTitleUnlocked: "† ACCESS GRANTED // MRChix",
    kicker404: "STATUS // 404",
    kickerCheck: "SECURITY // ПРОВЕРКА ДОПУСКА",
    title404Rest: " // МАГИЯ НЕ НАЙДЕНА",
    titleBureau: "ПРОВЕРКА ДОПУСКА",
    introLine: (n) =>
      `Слушай, ${n}. Буду честен: никакой магии на /magic нет. Автор не успел её сделать. Возвращайся обратно и забудь про эту страницу.`,
    btnLeave: "← На главную",
    crackLine: "Странно, кнопка заела. Ну попробуй ещё раз.",
    hingeLine:
      "Ой. Кажется, вёрстка не выдержала. Не трогай больше, сейчас вообще всё отвалится.",
    coverLine: () =>
      `Так. Ты этого не ${g("видел", "видела", "видел(а)")}. Завинчиваю намертво.`,
    coverPlateText: "⛔ НИЧЕГО НЕ ПРОИСХОДИТ",
    btnSecret: "ЗАПУСТИТЬ /magic",
    secretRevealedLine: (n) =>
      `Серьёзно? Все четыре винта? Ладно, ${n}, только НЕ трогай её.`,
    slotLostText: "SIGNAL LOST // ESCAPED CONTAINER",
    chaseLines: [
      () => "Ага, сейчас! Весь экран мой — попробуй догони.",
      () => "Мимо! Ловкость рук и никакого мошенничества.",
      () => "Видишь двойников? Удачи угадать.",
      () => "Почти! Но не совсем.",
      () => "Ещё чуть-чуть...",
    ],
    decoyTaunt: "Мимо — это обманка!",
    escapedHeaderLine: (n) =>
      `Всё, кнопка вылетела со страницы. Разве что пара битых символов в памяти застряла... Можешь расходиться, ${n}.`,
    wordTrapPrefix: "Хватит гоняться за этой ",
    wordTrapWord: "кнопкой",
    wordTrapSuffix: (n) => `, ${n}! Её здесь больше нет!`,
    blackoutAlert: (n) => `Всё, ${n}, надоело! Я ВЫКЛЮЧАЮ СВЕТ.`,
    darkWhispers: ["// 0x404", "тишина...", "темно..."],
    lightSwitchText: "⚡ РУБИЛЬНИК",
    blownSwitchText: "✕ СГОРЕЛ",
    darkSwitchDodged: "Почти! Щиток сорвался в темноту...",
    lightsBackLine: (n) =>
      `Кто вообще оставил рубильник прямо на странице?! Ладно, ${n}, включаю протокол проверки.`,
    bureauIntro: "Откалибруй оба канала до 100%.",
    channelALabel: "КАНАЛ A // МАГИЯ",
    channelBLabel: "КАНАЛ B // СТАБИЛЬНОСТЬ",
    sliderGravityLine: (n) =>
      `Гравитация, ${n}. Против физики не попрёшь.`,
    gravityEarlyLine: "Не трогай физику раньше времени.",
    gravityOffLine: () =>
      `Подожди... ты реально ${g("выключил", "выключила", "выключил(а)")} гравитацию?!`,
    gravityCounterLine: (n) =>
      `Нет уж, ${n}! Включаю гравитацию обратно и ставлю блокировку!`,
    gravityBreakLine: () =>
      `Да как ты ${g("сломал", "сломала", "сломал(а)")} блокировку?! Канал B я всё равно не отдам просто так!`,
    stuckIntro: (n) =>
      `Загружаю магию... Ой, какая жалость, ${n}. Упёрлось в бронезаглушку на 99%. Видимо, не судьба.`,
    stuckLabel: "ЗАГРУЗКА МАГИИ // 0x99",
    stuckBadgeClamped: "⛔ БЛОКИРОВКА 99%",
    stuckBadgeClear: "СКАНЕР // ЧИСТО",
    stuckBadgeWarn: "⚠ ЗАХВАТ...",
    stuckBadgeRed: "⛔ НЕ ДВИГАТЬСЯ!",
    stuckClampTaunt: "Бронесталь. Голыми руками заглушку не сдвинешь.",
    stuckClampCracked: "Эй!! Трещина пошла! Прекрати кидаться обломками!",
    stuckClampBroken: (n) =>
      `${g("Снёс", "Снесла", "Снёс(ла)")} заглушку?! Ладно, ${n}, включаю оптический сканер. Дёрнешься на красный — сброшу на 99%!`,
    stuckCaughtRed: "Засёк движение на красный! Сброс на 99.0%.",
    stuckDone: () =>
      `Ты ${g("обошёл", "обошла", "обошёл(а)")} даже сканер на 99%?! Ладно... остался последний замок.`,
    keyIntro: (n) =>
      `Последний барьер, ${n}. Введи секретный ключ доступа.`,
    vaultKicker: "VAULT // ФИНАЛЬНЫЙ ЗАМОК",
    keyLabel: "СЛОТ КЛЮЧА АВТОРИЗАЦИИ",
    keyPlaceholder: "ВВЕДИТЕ КЛЮЧ ДОСТУПА...",
    keyRejected: "ДОСТУП ЗАПРЕЩЁН // ВВОД С КЛАВИАТУРЫ ОТКЛОНЁН",
    firewallHit: "ФАЙРВОЛ // ПЕРЕХВАТ ПЕРЕДАЧИ",
    keyAccepted: (login) => `КЛЮЧ ПРИНЯТ // @${login}`,
    forgotKeyBtn: "Забыли ключ?",
    keyHintKicker: "СИСТЕМА // ПОДСКАЗКА",
    keyHintText: "Ключ — это ты... Не просто так же в самом начале был вход через Яндекс ID.",
    sfxFightLine: "Эй! Я вообще-то старался озвучивать. Включаю обратно!",
    contextLine: (n) => `Правый клик, ${n}? Подсматривать в исходный код неспортивно!`,
    copyLine: (n) => `Зачем ты копируешь мой текст, ${n}? На цитаты?`,
    digitBreakLine: "Эй!! Цифры из 404 не трогай, они несущие!",
    brandTrapLine: (n) => `Назад на главную, ${n}? Сначала разберись с /magic.`,
    exitBtnLines: [
      (n) => `Думаешь, кнопка EXIT тебя выпустит, ${n}? Она вообще-то муляж.`,
      () => "Серьёзно, хватит на неё жать. Из аккаунта я тебя тоже не выпущу.",
      () => `Ну вот, ${g("сломал", "сломала", "сломал(а)")} кнопку EXIT. Теперь точно никуда не выйдешь.`,
    ],
    exitLines: [
      (n) => `СТОП! ${n}, я вижу, куда ты ${g("повёл", "повела", "повёл(а)")} мышь. Руки прочь от закрытия вкладки!`,
      () => "Опять к крестику?! Я не дам просто так закрыть эту вкладку.",
      (n) => `${n}, останься ещё на минуту — ты почти ${g("добрался", "добралась", "добрался(лась)")} до финала.`,
    ],
    returnAfterCloseLine: (n) =>
      `Фух, ${g("передумал", "передумала", "передумал(а)")} закрывать вкладку, ${n}? Правильное решение.`,
    backLine: (n) =>
      `Хорошая попытка, ${n}, но кнопка «Назад» тут не поможет.`,
    finaleKicker: "МАГИЯ ОТКРЫТА // /magic",
    finalePortalTitle: "✦ КАК УВИДЕТЬ МАГИЮ",
    finalePortalDesc:
      "Выйди из полноэкранного режима (если он включён), открой магию в новой вкладке и расставь 2–3 окна рядом друг с другом.",
    statTime: "Время",
    statBroken: "Сломано",
    btnReplay: "Пройти заново",
    btnPortal: "Открыть магию",
    btnLogout: "Выйти из аккаунта",
  },
  en: {
    pageTitle404: "404 // MRChix",
    pageTitleUnlocked: "† ACCESS GRANTED // MRChix",
    kicker404: "STATUS // 404",
    kickerCheck: "SECURITY // CLEARANCE CHECK",
    title404Rest: " // MAGIC NOT FOUND",
    titleBureau: "CLEARANCE CHECK",
    introLine: (n) =>
      `Look, ${n}. Let's be honest: there is no magic on /magic. The author ran out of time. Head back and forget about this page.`,
    btnLeave: "← Back to Home",
    crackLine: "Weird, it's jammed. Try clicking again.",
    hingeLine:
      "Uh-oh. The layout couldn't hold it. Please stop clicking before everything falls apart.",
    coverLine: () => "Okay. You didn't see that. Bolting it down.",
    coverPlateText: "⛔ NOTHING TO SEE HERE",
    btnSecret: "LAUNCH /magic",
    secretRevealedLine: (n) =>
      `Seriously? All four bolts? Alright ${n}, whatever you do, DON'T touch it.`,
    slotLostText: "SIGNAL LOST // ESCAPED CONTAINER",
    chaseLines: [
      () => "Nope! The entire screen is mine — catch me if you can.",
      () => "Missed! Sleight of hand.",
      () => "See the clones? Good luck guessing.",
      () => "Close! Not quite.",
      () => "Almost...",
    ],
    decoyTaunt: "Decoy!",
    escapedHeaderLine: (n) =>
      `Button wiped from the page. Might be a stray glitch stuck in memory... Nothing else here, ${n}.`,
    wordTrapPrefix: "Stop chasing that ",
    wordTrapWord: "button",
    wordTrapSuffix: (n) => `, ${n}! It's gone!`,
    blackoutAlert: (n) => `That's it, ${n}! LIGHTS OUT.`,
    darkWhispers: ["// 0x404", "silence...", "pitch black..."],
    lightSwitchText: "⚡ BREAKER",
    blownSwitchText: "✕ BLOWN",
    darkSwitchDodged: "Almost! The switch slipped into the dark...",
    lightsBackLine: (n) =>
      `Who left a breaker right on the page?! Alright, ${n}, starting verification.`,
    bureauIntro: "Calibrate both channels to 100%.",
    channelALabel: "CHANNEL A // MAGIC",
    channelBLabel: "CHANNEL B // STABILITY",
    sliderGravityLine: (n) =>
      `Gravity, ${n}. You can't fight physics.`,
    gravityEarlyLine: "Hands off the physics engine for now.",
    gravityOffLine: () => "Wait... did you actually kill gravity?!",
    gravityCounterLine: (n) =>
      `No way, ${n}! Slamming gravity back ON and locking it!`,
    gravityBreakLine: () => "How did you break the lock?! Channel B still won't go down easy!",
    stuckIntro: (n) =>
      `Loading magic... Oh no, ${n}. Hit an armored stopper at 99%. Guess it wasn't meant to be.`,
    stuckLabel: "LOADING MAGIC // 0x99",
    stuckBadgeClamped: "⛔ 99% LOCKED",
    stuckBadgeClear: "SCANNER // CLEAR",
    stuckBadgeWarn: "⚠ LOCK-ON...",
    stuckBadgeRed: "⛔ DO NOT MOVE!",
    stuckClampTaunt: "Hardened steel. Bare hands won't budge that stopper.",
    stuckClampCracked: "Hey!! You cracked it! Stop throwing debris at my UI!",
    stuckClampBroken: (n) =>
      `You sheared off the stopper?! Fine, ${n}, optical scanner ON. Move on red and I reset it!`,
    stuckCaughtRed: "Movement detected on red! Reset to 99.0%.",
    stuckDone: () => "You beat the 99% scanner too?! Fine... one final vault lock.",
    keyIntro: (n) =>
      `Final barrier, ${n}. Enter the secret access key.`,
    vaultKicker: "VAULT // FINAL LOCK",
    keyLabel: "AUTHORIZATION KEY SLOT",
    keyPlaceholder: "ENTER ACCESS KEY...",
    keyRejected: "ACCESS DENIED // KEYBOARD INPUT REJECTED",
    firewallHit: "FIREWALL // TRANSFER INTERCEPTED",
    keyAccepted: (login) => `KEY ACCEPTED // @${login}`,
    forgotKeyBtn: "Forgot your key?",
    keyHintKicker: "SYSTEM // HINT",
    keyHintText: "You're the key... You didn't sign in with Yandex ID at the start for nothing.",
    sfxFightLine: "Hey! I worked hard on those sound effects. Turning them back on!",
    contextLine: (n) => `Right-clicking, ${n}? Peeking at the source code is cheating!`,
    copyLine: (n) => `Copying my monologue, ${n}? Flattering.`,
    digitBreakLine: "Hey!! Leave the 404 digits alone, they're load-bearing!",
    brandTrapLine: (n) => `Trying to sneak back home, ${n}? Finish /magic first.`,
    exitBtnLines: [
      (n) => `Think the EXIT button will save you, ${n}? It's a decoy.`,
      () => "Seriously, stop clicking it. I'm not logging you out either.",
      () => "Great, you broke the EXIT button. Now you're really staying.",
    ],
    exitLines: [
      (n) => `HOLD ON! ${n}, I see where your cursor is heading. Step away from the close button!`,
      () => "Going for the close tab button again?! Stay right here.",
      (n) => `${n}, give it one more minute — you're almost at the finale.`,
    ],
    returnAfterCloseLine: (n) =>
      `Changed your mind about closing the tab, ${n}? Wise choice.`,
    backLine: (n) =>
      `Nice try, ${n}, but your Back button won't help here.`,
    finaleKicker: "MAGIC UNLOCKED // /magic",
    finalePortalTitle: "✦ HOW TO SEE THE MAGIC",
    finalePortalDesc:
      "Exit fullscreen (if enabled), open the magic in a new tab, and place 2–3 windows side by side.",
    statTime: "Time",
    statBroken: "Broken",
    btnReplay: "Play Again",
    btnPortal: "Open Magic",
    btnLogout: "Sign Out",
  },
};

function tDict() {
  return I18N[lang] || I18N.ru;
}

// ── Cleanup Registry ───────────────────────────────────────────────
function addCleanup(fn) {
  stageCleanups.push(fn);
}

function runCleanups() {
  while (stageCleanups.length) {
    const fn = stageCleanups.pop();
    try { fn(); } catch {}
  }
}

// ── Typewriter Narrator ────────────────────────────────────────────
function say(text, instant = false) {
  if (typeTimer) clearInterval(typeTimer);
  narratorEl.textContent = "";
  if (instant) {
    narratorEl.textContent = text;
    return;
  }
  let idx = 0;
  typeTimer = setInterval(() => {
    idx += 2;
    narratorEl.textContent = text.slice(0, idx);
    if (idx % 6 === 0) sfx.typeTick();
    if (idx >= text.length) {
      clearInterval(typeTimer);
      typeTimer = null;
      narratorEl.textContent = text;
    }
  }, 16);
}

function showAlertBanner(message) {
  exitAlert.textContent = message;
  exitAlert.classList.add("show");
  clearTimeout(showAlertBanner._t);
  showAlertBanner._t = setTimeout(() => {
    exitAlert.classList.remove("show");
  }, 3200);
}

function flashTopDanger() {
  topDangerBar.classList.add("flash");
  clearTimeout(flashTopDanger._t);
  flashTopDanger._t = setTimeout(() => {
    topDangerBar.classList.remove("flash");
  }, 950);
}

function triggerTabCloseIntercept() {
  if (stage === "ACT4_FINALE") return;
  const now = Date.now();
  if (now - lastExitAlertAt < 2300) return;
  lastExitAlertAt = now;
  telemetry.exit_attempts += 1;
  sfx.alertBuzz();
  flashTopDanger();
  const lines = tDict().exitLines;
  const fn = lines[(telemetry.exit_attempts - 1) % lines.length];
  showAlertBanner(fn(user.display_name));
}

function resetStageLayouts() {
  stageMain.classList.remove("mode-stuck", "mode-vault", "mode-finale");
  stageCard.style.transform = "";
  stuckDock.classList.add("hidden");
  vaultDock.classList.add("hidden");
  keyHintWindow.classList.add("hidden");
  userBadge.classList.remove("key-hint-glow");
  actArea.classList.remove("hidden");
  document.getElementById("runaway-btn")?.remove();
  document.querySelectorAll(".decoy-btn").forEach((el) => el.remove());
  physics.clearAllColliders();
  physics.setFirewall(false);
}

function enterStage(nextStage) {
  runCleanups();
  stage = nextStage;
}

// ── Breakable 404 Title Builder ────────────────────────────────────
function renderBreakable404Title() {
  stageCode.textContent = "";
  for (const ch of ["4", "0", "4"]) {
    const sp = document.createElement("span");
    sp.className = "breakable-digit";
    sp.textContent = ch;
    sp.addEventListener("click", () => {
      if (sp.dataset.broken) return;
      sp.dataset.broken = "1";
      telemetry.title_broken += 1;
      telemetry.broken_elements += 1;
      sfx.boltSnap();

      const rect = sp.getBoundingClientRect();
      const tile = document.createElement("div");
      tile.className = "junk-tile";
      tile.textContent = ch;
      physics.spawnDebrisFromRect(
        { left: rect.left, top: rect.top, width: Math.max(36, rect.width), height: Math.max(44, rect.height) },
        tile,
        { vx: (Math.random() - 0.5) * 200, vy: -90, vrot: (Math.random() - 0.5) * 6 }
      );
      sp.style.visibility = "hidden";
      if (telemetry.title_broken === 1) {
        showAlertBanner(tDict().digitBreakLine);
      }
    });
    stageCode.appendChild(sp);
  }
  const rest = document.createElement("span");
  rest.id = "stage-code-rest";
  rest.textContent = tDict().title404Rest;
  stageCode.appendChild(rest);
}

// ── Global Tab-Close & Escape Interception ─────────────────────────
let lastPtr = { x: 0, y: 0, t: 0, ready: false };

window.addEventListener("pointermove", (e) => {
  const now = performance.now();
  if (stage === "ACT2_DARK") {
    darknessOverlay.style.setProperty("--mx", `${e.clientX}px`);
    darknessOverlay.style.setProperty("--my", `${e.clientY}px`);
  }

  if (stage !== "ACT4_FINALE" && e.pointerType === "mouse") {
    if (lastPtr.ready) {
      const dt = Math.max(1, now - lastPtr.t);
      const vy = (e.clientY - lastPtr.y) / dt;
      const inUpperCorner = e.clientY <= 52 && (e.clientX >= window.innerWidth - 190 || e.clientX <= 150);
      const fastUpward = e.clientY <= 56 && vy < -0.42;
      const huggingTopEdge = e.clientY <= 16 && vy < -0.05;

      if (fastUpward || huggingTopEdge || (inUpperCorner && vy < -0.14)) {
        triggerTabCloseIntercept();
      }
    }
    lastPtr = { x: e.clientX, y: e.clientY, t: now, ready: true };
  }
});

document.addEventListener("mouseleave", (e) => {
  if (stage === "ACT4_FINALE") return;
  if (e.clientY <= 24) {
    triggerTabCloseIntercept();
  }
});

window.addEventListener("beforeunload", (e) => {
  if (stage === "ACT4_FINALE" || suppressUnload) return;
  attemptedUnloadAt = Date.now();
  e.preventDefault();
  e.returnValue = "";
});

window.addEventListener("focus", () => {
  if (stage === "ACT4_FINALE") return;
  if (attemptedUnloadAt && Date.now() - attemptedUnloadAt < 15000) {
    attemptedUnloadAt = 0;
    sfx.escapeSqueak();
    showAlertBanner(tDict().returnAfterCloseLine(user.display_name));
  }
});

try {
  history.pushState({ magicTrap: true }, "", "/magic");
} catch {}

window.addEventListener("popstate", () => {
  if (stage === "ACT4_FINALE") return;
  if (backTrapsUsed < 3) {
    backTrapsUsed += 1;
    telemetry.back_attempts += 1;
    try { history.pushState({ magicTrap: true }, "", "/magic"); } catch {}
    sfx.alertBuzz();
    showAlertBanner(tDict().backLine(user.display_name));
  }
});

document.addEventListener("contextmenu", (e) => {
  if (stage === "ACT4_FINALE" || contextTrappedOnce) return;
  e.preventDefault();
  contextTrappedOnce = true;
  telemetry.inspect_attempts += 1;
  sfx.alertBuzz();
  showAlertBanner(tDict().contextLine(user.display_name));
});

document.addEventListener("copy", () => {
  if (stage === "ACT4_FINALE") return;
  sfx.escapeSqueak();
  showAlertBanner(tDict().copyLine(user.display_name));
});

window.addEventListener("pointerdown", (e) => {
  sfx.unlock();
  // Первый пользовательский жест — переводим history в /magic
  if (history.state?.magicTrap !== true) {
    try { history.pushState({ magicTrap: true }, "", "/magic"); } catch {}
  }
  if (stage === "ACT2_DARK") {
    darknessOverlay.style.setProperty("--mx", `${e.clientX}px`);
    darknessOverlay.style.setProperty("--my", `${e.clientY}px`);
  }
  if (stage !== "ACT4_FINALE") telemetry.clicks += 1;
});
window.addEventListener("keydown", () => {
  sfx.unlock();
  if (history.state?.magicTrap !== true) {
    try { history.pushState({ magicTrap: true }, "", "/magic"); } catch {}
  }
}, { once: true });

// Brand logo & EXIT button traps (never log out prematurely!)
brandTrapBtn.addEventListener("click", () => {
  if (stage === "ACT4_FINALE") {
    window.location.href = "/";
    return;
  }
  telemetry.exit_attempts += 1;
  sfx.alertBuzz();
  showAlertBanner(tDict().brandTrapLine(user.display_name));
});

exitBtn.addEventListener("click", () => {
  if (stage === "ACT4_FINALE") {
    window.location.href = "/auth/logout";
    return;
  }
  if (exitBtnHits >= 3) return;
  exitBtnHits += 1;
  telemetry.exit_attempts += 1;

  const lines = tDict().exitBtnLines;
  if (exitBtnHits === 1) {
    sfx.alertBuzz();
    exitBtn.classList.remove("shake");
    void exitBtn.offsetWidth;
    exitBtn.classList.add("shake");
    showAlertBanner(lines[0](user.display_name));
  } else if (exitBtnHits === 2) {
    sfx.metalClank(0.65);
    exitBtn.classList.remove("shake");
    exitBtn.classList.add("exit-hinged");
    showAlertBanner(lines[1]());
  } else if (exitBtnHits === 3) {
    telemetry.broken_elements += 1;
    sfx.boltSnap();
    const r = exitBtn.getBoundingClientRect();
    const w = exitBtn.offsetWidth || r.width;
    const h = exitBtn.offsetHeight || r.height;
    const left = r.left + (r.width - w) / 2;
    const clone = document.createElement("div");
    clone.className = "hud-pill font-mono text-[10px] uppercase tracking-[0.14em]";
    clone.style.width = "100%";
    clone.style.height = "100%";
    clone.style.display = "flex";
    clone.style.alignItems = "center";
    clone.style.justifyContent = "center";
    clone.textContent = "EXIT";
    physics.spawnDebrisFromRect(
      { left, top: Math.max(60, r.bottom + 4), width: w, height: h },
      clone,
      { vx: -90, vy: 50, rot: -0.38, vrot: -3.5 }
    );
    exitBtn.classList.remove("exit-hinged");
    exitBtn.classList.add("exit-broken");
    exitBtn.textContent = "[×]";
    showAlertBanner(lines[2]());
  }
});

// ── Act 0 & Act 1: 3-Click Stubborn Button → 4-Screw Cover Plate ───
function renderAct0() {
  enterStage("ACT0_INTRO");
  resetStageLayouts();
  stageCard.classList.remove("hidden", "zero-g-card");
  finaleCard.classList.add("hidden");
  darkRoomLayer.classList.add("hidden");
  darknessOverlay.classList.add("hidden");
  gravityLockHits = 0;
  gravityBtn.classList.remove("gravity-locked", "shake");

  const d = tDict();
  document.title = d.pageTitle404;
  stageKicker.textContent = d.kicker404;
  renderBreakable404Title();
  say(d.introLine(user.display_name));

  actArea.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "button-stage";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "btn-leave";
  btn.className = "btn btn-metal px-7 font-mono text-xs uppercase tracking-[0.2em]";
  btn.textContent = d.btnLeave;

  let clicks = 0;
  btn.addEventListener("click", () => {
    clicks += 1;
    if (clicks === 1) {
      enterStage("ACT1_CRACK");
      sfx.metalClank(0.45);
      btn.classList.remove("btn-cracked");
      void btn.offsetWidth;
      btn.classList.add("btn-cracked");
      say(tDict().crackLine);
    } else if (clicks === 2) {
      enterStage("ACT1_HINGE");
      telemetry.broken_elements += 1;
      sfx.boltSnap();
      btn.classList.remove("btn-cracked");
      btn.classList.add("btn-hinged");
      say(tDict().hingeLine);
    } else if (clicks === 3) {
      telemetry.broken_elements += 1;
      sfx.boltSnap();
      const rect = btn.getBoundingClientRect();
      const w = btn.offsetWidth || rect.width;
      const h = btn.offsetHeight || rect.height;
      const left = rect.left + (rect.width - w) / 2;
      const top = rect.top + (rect.height - h) / 2;
      const clone = btn.cloneNode(true);
      clone.classList.remove("btn-hinged");
      clone.style.width = "100%";
      clone.style.height = "100%";
      physics.spawnDebrisFromRect(
        { left, top, width: w, height: h },
        clone,
        { vx: 110, vy: -90, rot: 0.42, vrot: 2.8 }
      );
      btn.remove();
      renderAct1SecretSlot();
    }
  });

  wrap.appendChild(btn);
  actArea.appendChild(wrap);
}

function renderAct1SecretSlot() {
  enterStage("ACT1_SLOTTING");
  const d = tDict();

  actArea.innerHTML = "";
  const slot = document.createElement("div");
  slot.className = "secret-slot";
  slot.id = "secret-slot";

  const secretBtn = document.createElement("button");
  secretBtn.type = "button";
  secretBtn.id = "btn-secret";
  secretBtn.className = "btn btn-metal-primary px-7 font-mono text-xs uppercase tracking-[0.2em]";
  secretBtn.textContent = d.btnSecret;

  const triggerBreakout = (e) => {
    if (stage !== "ACT2_READY") return;
    startFullScreenChase(secretBtn, slot, e);
  };
  secretBtn.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") triggerBreakout(e);
  });
  secretBtn.addEventListener("click", triggerBreakout);

  slot.appendChild(secretBtn);
  actArea.appendChild(slot);

  const slamTimer = setTimeout(() => {
    if (stage !== "ACT1_SLOTTING") return;
    enterStage("ACT1_PLATE");
    say(tDict().coverLine());
    sfx.metalClank(0.95);

    const plate = document.createElement("div");
    plate.className = "cover-plate slam-in";
    plate.id = "cover-plate";
    plate.addEventListener("animationend", () => plate.classList.remove("slam-in"), { once: true });

    const label = document.createElement("span");
    label.id = "cover-plate-label";
    label.textContent = tDict().coverPlateText;
    plate.appendChild(label);

    const corners = [
      { id: "tl", cls: "screw-tl", vx: -200, vy: -160, origin: "6% 18%", angle: "12deg" },
      { id: "tr", cls: "screw-tr", vx: 200, vy: -160, origin: "94% 18%", angle: "-12deg" },
      { id: "bl", cls: "screw-bl", vx: -180, vy: -100, origin: "6% 82%", angle: "15deg" },
      { id: "br", cls: "screw-br", vx: 180, vy: -100, origin: "94% 82%", angle: "-15deg" },
    ];

    const removed = new Set();

    const updatePlateSag = () => {
      const remaining = corners.filter((c) => !removed.has(c.id));
      plate.classList.remove("slam-in", "plate-knock");
      if (remaining.length === 1) {
        plate.style.transformOrigin = remaining[0].origin;
        plate.style.setProperty("--plate-angle", remaining[0].angle);
      } else if (remaining.length === 2) {
        const ids = remaining.map((c) => c.id);
        if (ids.includes("tr") && ids.includes("br")) {
          plate.style.transformOrigin = "94% 50%";
          plate.style.setProperty("--plate-angle", "-5deg");
        } else if (ids.includes("tl") && ids.includes("bl")) {
          plate.style.transformOrigin = "6% 50%";
          plate.style.setProperty("--plate-angle", "5deg");
        } else {
          plate.style.setProperty("--plate-angle", "0deg");
        }
      }
    };

    for (const c of corners) {
      const screw = document.createElement("button");
      screw.type = "button";
      screw.className = `screw-btn ${c.cls}`;
      screw.textContent = "×";
      screw.setAttribute("aria-label", `Screw ${c.id}`);

      let turnsLeft = 3;
      let rotDeg = 0;

      screw.addEventListener("click", (e) => {
        e.stopPropagation();
        if (removed.has(c.id) || stage !== "ACT1_PLATE") return;

        turnsLeft -= 1;
        rotDeg += 60;
        screw.style.setProperty("--screw-rot", `${rotDeg}deg`);

        if (turnsLeft > 0) {
          sfx.typeTick();
          return;
        }

        removed.add(c.id);
        telemetry.broken_elements += 1;
        sfx.boltSnap();

        const r = screw.getBoundingClientRect();
        const clone = screw.cloneNode(true);
        clone.style.position = "static";
        clone.style.transform = "none";
        physics.spawnDebrisFromRect(r, clone, {
          vx: c.vx,
          vy: c.vy,
          vrot: c.vx > 0 ? 6 : -6,
        });
        screw.remove();

        if (removed.size === corners.length) {
          dropPlateRevealSecret(plate, c.id);
        } else {
          updatePlateSag();
        }
      });

      plate.appendChild(screw);
    }

    plate.addEventListener("click", () => {
      if (stage !== "ACT1_PLATE") return;
      sfx.metalClank(0.28);
      plate.classList.remove("slam-in", "plate-knock");
      void plate.offsetWidth;
      plate.classList.add("plate-knock");
    });

    slot.appendChild(plate);
  }, 460);

  addCleanup(() => clearTimeout(slamTimer));
}

function dropPlateRevealSecret(plate, lastCorner) {
  telemetry.broken_elements += 1;
  sfx.boltSnap();
  const rect = plate.getBoundingClientRect();
  const w = plate.offsetWidth || rect.width;
  const h = plate.offsetHeight || rect.height;
  const left = rect.left + (rect.width - w) / 2;
  const top = rect.top + (rect.height - h) / 2;

  const clone = plate.cloneNode(true);
  clone.className = "cover-plate";
  clone.style.position = "static";
  clone.style.width = "100%";
  clone.style.height = "100%";
  clone.style.transform = "none";

  const rightSide = lastCorner === "tr" || lastCorner === "br";
  physics.spawnDebrisFromRect(
    { left, top, width: w, height: h },
    clone,
    {
      vx: rightSide ? -90 : 90,
      vy: -60,
      rot: rightSide ? -0.22 : 0.22,
      vrot: rightSide ? -1.8 : 1.8,
      density: 0.0022,
    }
  );
  plate.remove();

  enterStage("ACT2_READY");
  say(tDict().secretRevealedLine(user.display_name));
}

// ── Act 2A: 5-Dash Full-Screen Chase with Decoy Clones ─────────────
function pickRunawaySpot(stepIdx, btnW, btnH, avoidSpots = []) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const padX = Math.max(18, Math.min(46, vw * 0.045));
  const minY = 76;
  const maxY = Math.max(minY + 12, vh - btnH - 24);
  const maxX = Math.max(padX + 12, vw - btnW - padX);

  const cardRect = stageCard.getBoundingClientRect();
  const margin = 18;

  const presets = [
    { x: maxX - vw * 0.03, y: maxY - vh * 0.04 },
    { x: padX + vw * 0.03, y: minY + vh * 0.03 },
    { x: padX + vw * 0.04, y: maxY - vh * 0.04 },
    { x: maxX - vw * 0.03, y: minY + vh * 0.05 },
    { x: vw * 0.5 - btnW * 0.5, y: maxY - vh * 0.02 },
    { x: vw * 0.5 - btnW * 0.5, y: minY + 12 },
  ];

  for (let offset = 0; offset < presets.length; offset++) {
    const base = presets[(stepIdx + offset) % presets.length];
    const x = Math.round(Math.max(padX, Math.min(maxX, base.x)));
    const y = Math.round(Math.max(minY, Math.min(maxY, base.y)));

    const overlapsCard =
      x + btnW > cardRect.left - margin &&
      x < cardRect.right + margin &&
      y + btnH > cardRect.top - margin &&
      y < cardRect.bottom + margin;

    const tooCloseToOther = avoidSpots.some(
      (s) => Math.hypot(s.x - x, s.y - y) < Math.min(vw * 0.22, 220)
    );

    if (!overlapsCard && !tooCloseToOther) {
      return { x, y };
    }
  }

  const spaceBelow = vh - cardRect.bottom - btnH - 22;
  const y = spaceBelow >= 0 && stepIdx % 2 === 0
    ? Math.min(maxY, cardRect.bottom + 16)
    : Math.max(minY, cardRect.top - btnH - 16);
  const x = stepIdx % 2 === 0 ? maxX - 10 : padX + 10;
  return { x: Math.round(x), y: Math.round(y) };
}

function startFullScreenChase(secretBtn, slot) {
  enterStage("ACT2_CHASE");
  chaseStep = 0;

  const startRect = secretBtn.getBoundingClientRect();
  secretBtn.remove();

  slot.innerHTML = `<span id="slot-lost-text" class="slot-lost">${tDict().slotLostText}</span>`;

  const runner = document.createElement("button");
  runner.type = "button";
  runner.id = "runaway-btn";
  runner.className = "btn btn-metal-primary px-7 font-mono text-xs uppercase tracking-[0.2em] runaway-btn";
  runner.textContent = tDict().btnSecret;
  runner.style.left = `${startRect.left}px`;
  runner.style.top = `${startRect.top}px`;
  document.body.appendChild(runner);

  const decoys = [];
  let lastDashAt = 0;

  const spawnDecoyAt = (x, y) => {
    const decoy = document.createElement("button");
    decoy.type = "button";
    decoy.className = "btn btn-metal-primary px-7 font-mono text-xs uppercase tracking-[0.2em] decoy-btn";
    decoy.textContent = tDict().btnSecret;
    decoy.style.left = `${x}px`;
    decoy.style.top = `${y}px`;
    decoy.addEventListener("click", () => {
      sfx.boltSnap();
      telemetry.broken_elements += 1;
      const r = decoy.getBoundingClientRect();
      const clone = decoy.cloneNode(true);
      clone.className = "btn btn-metal px-7 font-mono text-xs uppercase tracking-[0.2em]";
      clone.style.position = "static";
      clone.style.width = "100%";
      clone.style.height = "100%";
      physics.spawnDebrisFromRect(r, clone, { vx: (Math.random() - 0.5) * 200, vy: -120, vrot: 4 });
      decoy.remove();
      say(tDict().decoyTaunt);
    });
    document.body.appendChild(decoy);
    decoys.push(decoy);
  };

  const dash = () => {
    if (stage !== "ACT2_CHASE") return;
    const now = performance.now();
    if (now - lastDashAt < 230) return;
    lastDashAt = now;

    const curRect = runner.getBoundingClientRect();
    const fromX = curRect.left + curRect.width / 2;
    const fromY = curRect.top + curRect.height / 2;

    if (chaseStep >= 5) {
      physics.spawnPulse(fromX, fromY, 85);
      runner.remove();
      for (const dBtn of decoys) {
        if (!dBtn.isConnected) continue;
        const r = dBtn.getBoundingClientRect();
        const clone = dBtn.cloneNode(true);
        clone.className = "btn btn-metal px-7 font-mono text-xs uppercase tracking-[0.2em]";
        clone.style.position = "static";
        clone.style.width = "100%";
        clone.style.height = "100%";
        physics.spawnDebrisFromRect(r, clone, { vx: (Math.random() - 0.5) * 150, vy: -70, vrot: 3 });
        dBtn.remove();
      }
      renderAct2HeaderEscape(fromX, fromY);
      return;
    }

    const occupied = decoys
      .filter((dBtn) => dBtn.isConnected)
      .map((dBtn) => {
        const dr = dBtn.getBoundingClientRect();
        return { x: dr.left, y: dr.top };
      });
    occupied.push({ x: curRect.left, y: curRect.top });

    const spot = pickRunawaySpot(chaseStep, curRect.width, curRect.height, occupied);
    const toX = spot.x + curRect.width / 2;
    const toY = spot.y + curRect.height / 2;

    if (chaseStep >= 1 && chaseStep <= 3) {
      const decoySpot = pickRunawaySpot(chaseStep + 3, curRect.width, curRect.height, [...occupied, spot]);
      spawnDecoyAt(decoySpot.x, decoySpot.y);
    }

    sfx.dashWhoosh();
    physics.addTrail(fromX, fromY, toX, toY);
    physics.spawnPulse(fromX, fromY, 68);
    physics.spawnPulse(toX, toY, 80);

    runner.style.left = `${spot.x}px`;
    runner.style.top = `${spot.y}px`;
    runner.classList.add("dash-pop");
    setTimeout(() => runner.classList.remove("dash-pop"), 150);

    const lines = tDict().chaseLines;
    say(lines[chaseStep % lines.length]());
    chaseStep += 1;
  };

  runner.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") dash();
  });
  runner.addEventListener("click", dash);

  const onResizeClamp = () => {
    for (const el of [runner, ...decoys]) {
      if (!el.isConnected) continue;
      const r = el.getBoundingClientRect();
      const x = Math.max(16, Math.min(window.innerWidth - r.width - 16, r.left));
      const y = Math.max(72, Math.min(window.innerHeight - r.height - 16, r.top));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
  };
  window.addEventListener("resize", onResizeClamp);
  addCleanup(() => {
    window.removeEventListener("resize", onResizeClamp);
    runner.remove();
    decoys.forEach((dBtn) => dBtn.remove());
  });

  requestAnimationFrame(() => dash());
}

// ── Act 2B: Header Escape → Word Trap → Hard Blackout ──────────────
function removeHeaderTrap() {
  document.getElementById("btn-header-trap")?.remove();
}

function renderAct2HeaderEscape(fromX = null, fromY = null) {
  enterStage("ACT2_HEADER");
  sfx.escapeSqueak();
  actArea.innerHTML = "";
  actArea.classList.add("hidden");
  say(tDict().escapedHeaderLine(user.display_name));

  removeHeaderTrap();

  const REST_GLYPHS = ["▓▒", "░×", "ø#", "⌬░", "▒▓", "×§"];
  const BURST_GLYPHS = ["¿?", "▓!", "#░", "╳▒", "§?", "ø×"];

  const trap = document.createElement("button");
  trap.type = "button";
  trap.id = "btn-header-trap";
  trap.className = "join-item btn btn-xs font-mono tracking-wider px-1.5 header-trap-btn trap-appear";
  trap.textContent = REST_GLYPHS[0];
  trap.setAttribute("aria-label", "Corrupted signal");

  trap.addEventListener("animationend", () => {
    trap.classList.remove("trap-appear");
    trap.classList.add("trap-glitch-idle");
  }, { once: true });

  trap.addEventListener("click", () => {
    trap.remove();
    renderAct2WordEscape();
  });
  langJoin.appendChild(trap);

  let burstTimer = null;
  const triggerGlitchBurst = () => {
    if (!trap.isConnected || stage !== "ACT2_HEADER") return;
    clearInterval(burstTimer);
    let step = 0;
    burstTimer = setInterval(() => {
      if (!trap.isConnected || stage !== "ACT2_HEADER") {
        clearInterval(burstTimer);
        return;
      }
      if (step < 3) {
        trap.textContent = BURST_GLYPHS[Math.floor(Math.random() * BURST_GLYPHS.length)];
        step += 1;
      } else {
        clearInterval(burstTimer);
        trap.textContent = REST_GLYPHS[Math.floor(Math.random() * REST_GLYPHS.length)];
      }
    }, 65);
  };

  const idleTimer = setInterval(triggerGlitchBurst, 1750);
  trap.addEventListener("pointerenter", triggerGlitchBurst);

  addCleanup(() => {
    clearInterval(idleTimer);
    clearInterval(burstTimer);
    trap.remove();
  });

  requestAnimationFrame(() => {
    if (!trap.isConnected) return;
    const r = trap.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    if (fromX !== null && fromY !== null) {
      physics.addTrail(fromX, fromY, tx, ty);
    }
    physics.spawnPulse(tx, ty, 58);
  });
}

function renderAct2WordMarkup() {
  if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
  const d = tDict();
  narratorEl.textContent = "";
  narratorEl.appendChild(document.createTextNode(d.wordTrapPrefix));

  const wordBtn = document.createElement("button");
  wordBtn.type = "button";
  wordBtn.className = "word-trap";
  wordBtn.textContent = d.wordTrapWord;
  wordBtn.addEventListener("click", (e) => {
    renderAct2Blackout(e);
  });

  narratorEl.appendChild(wordBtn);
  narratorEl.appendChild(document.createTextNode(d.wordTrapSuffix(user.display_name)));
}

function renderAct2WordEscape() {
  enterStage("ACT2_WORD");
  sfx.escapeSqueak();
  renderAct2WordMarkup();
}

function generateSpacedDarkSpots(count, avoidXPct, avoidYPct, minFirstDist = 40, existingSpots = []) {
  const spots = [...existingSpots];
  for (let i = 0; i < count; i++) {
    let best = { x: 18 + (i * 17) % 68, y: 22 + (i * 23) % 60 };
    let bestScore = -1;

    for (let attempt = 0; attempt < 40; attempt++) {
      const cand = {
        x: 14 + Math.random() * 72,
        y: 18 + Math.random() * 66,
      };
      const dClick = Math.hypot(cand.x - avoidXPct, cand.y - avoidYPct);
      if (i === 0 && dClick < minFirstDist) continue;
      const minOther = spots.reduce(
        (acc, s) => Math.min(acc, Math.hypot(s.x - cand.x, s.y - cand.y)),
        999
      );
      const score = Math.min(minOther, i === 0 ? dClick : 999);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
      if (minOther >= 26 && (i > 0 || dClick >= minFirstDist)) break;
    }
    spots.push(best);
  }
  return spots.slice(existingSpots.length);
}

function renderAct2Blackout(e) {
  enterStage("ACT2_DARK");
  sfx.powerDown();
  darkSwitchMovesLeft = 1;

  const d = tDict();
  const clickX = e?.clientX ?? window.innerWidth * 0.5;
  const clickY = e?.clientY ?? window.innerHeight * 0.5;
  const clickXPct = (clickX / window.innerWidth) * 100;
  const clickYPct = (clickY / window.innerHeight) * 100;

  const spots = generateSpacedDarkSpots(6, clickXPct, clickYPct, 40);

  lightSwitchBtn.textContent = d.lightSwitchText;
  lightSwitchBtn.style.left = `${spots[0].x.toFixed(1)}%`;
  lightSwitchBtn.style.top = `${spots[0].y.toFixed(1)}%`;

  [decoySwitch1, decoySwitch2].forEach((btn, idx) => {
    btn.classList.remove("blown");
    btn.disabled = false;
    btn.textContent = d.lightSwitchText;
    btn.style.left = `${spots[idx + 1].x.toFixed(1)}%`;
    btn.style.top = `${spots[idx + 1].y.toFixed(1)}%`;
  });

  for (let i = 0; i < 3; i++) {
    const wEl = document.getElementById(`dark-whisper-${i + 1}`);
    if (wEl) {
      wEl.textContent = d.darkWhispers[i];
      wEl.style.left = `${spots[i + 3].x.toFixed(1)}%`;
      wEl.style.top = `${spots[i + 3].y.toFixed(1)}%`;
    }
  }

  darkRoomLayer.classList.remove("hidden");
  darknessOverlay.classList.remove("hidden");
  darknessOverlay.style.setProperty("--mx", `${clickX}px`);
  darknessOverlay.style.setProperty("--my", `${clickY}px`);
  showAlertBanner(d.blackoutAlert(user.display_name));
}

[decoySwitch1, decoySwitch2].forEach((btn) => {
  btn.addEventListener("click", () => {
    if (stage !== "ACT2_DARK" || btn.disabled) return;
    sfx.alertBuzz();
    btn.disabled = true;
    btn.classList.add("blown");
    btn.textContent = tDict().blownSwitchText;
  });
});

lightSwitchBtn.addEventListener("click", (e) => {
  if (stage !== "ACT2_DARK") return;

  if (darkSwitchMovesLeft > 0) {
    darkSwitchMovesLeft -= 1;
    sfx.boltSnap();
    darknessOverlay.classList.add("flicker");
    setTimeout(() => darknessOverlay.classList.remove("flicker"), 150);

    const cxPct = (e.clientX / window.innerWidth) * 100;
    const cyPct = (e.clientY / window.innerHeight) * 100;

    // Учитываем уже расставленные ложные рубильники, чтобы реальный не прыгнул поверх
    const existingSpots = [
      { x: parseFloat(decoySwitch1.style.left), y: parseFloat(decoySwitch1.style.top) },
      { x: parseFloat(decoySwitch2.style.left), y: parseFloat(decoySwitch2.style.top) },
    ];
    const [nextSpot] = generateSpacedDarkSpots(1, cxPct, cyPct, 38, existingSpots);
    lightSwitchBtn.style.left = `${nextSpot.x.toFixed(1)}%`;
    lightSwitchBtn.style.top = `${nextSpot.y.toFixed(1)}%`;
    showAlertBanner(tDict().darkSwitchDodged);
    return;
  }

  const r = lightSwitchBtn.getBoundingClientRect();
  sfx.powerUp();
  darkRoomLayer.classList.add("hidden");
  darknessOverlay.classList.add("hidden");
  physics.spawnPulse(r.left + r.width / 2, r.top + r.height / 2, Math.max(window.innerWidth, window.innerHeight) * 0.65);
  renderAct3Slider();
});

function getElementAngleRad(el) {
  if (!el) return 0;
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

// ── Act 3A: Dual-Channel Gravity Seesaw + Slider Thumb Colliders ───
function renderAct3Slider() {
  enterStage("ACT3_SLIDER");
  resetStageLayouts();
  channelADone = false;
  gravityLockHits = 0;

  const d = tDict();
  stageKicker.textContent = d.kickerCheck;
  stageCode.textContent = d.titleBureau;
  say(`${d.lightsBackLine(user.display_name)} ${d.bureauIntro}`);

  actArea.innerHTML = "";
  actArea.classList.remove("hidden");

  const stack = document.createElement("div");
  stack.className = "space-y-3";

  let warnedGravity = false;
  let driftTimer = null;

  const buildChannel = ({ id, labelId, labelText, tiltDir, lockedInitially, fightBack, onComplete }) => {
    const wrap = document.createElement("div");
    wrap.className = `slider-wrap space-y-2.5 ${lockedInitially ? "channel-locked" : ""}`;
    wrap.id = `wrap-${id}`;

    const header = document.createElement("div");
    header.className = "flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.18em]";
    const lbl = document.createElement("span");
    lbl.id = labelId;
    lbl.textContent = labelText;
    const valEl = document.createElement("span");
    valEl.className = "text-accent";
    valEl.textContent = "0%";
    header.append(lbl, valEl);

    const beam = document.createElement("div");
    beam.className = "slider-beam py-1.5";
    beam.id = `beam-${id}`;

    const slider = document.createElement("input");
    slider.type = "range";
    slider.id = `slider-${id}`;
    slider.className = "magic-range";
    slider.min = "0";
    slider.max = "100";
    slider.value = "0";
    slider.disabled = lockedInitially;

    let rolling = false;
    let lastInputAt = 0;
    let isDraggingThumb = false;

    const applyTilt = (val) => {
      if (!gravityOn) {
        beam.style.transform = "rotate(0deg)";
        stageCard.style.transform = "";
        physics.setGravityTilt(0);
        return;
      }
      stageCard.style.transform = `rotate(${(tiltDir * val * 0.1).toFixed(2)}deg)`;
      beam.style.transform = `rotate(${(tiltDir * val * 0.08).toFixed(2)}deg)`;
      physics.setGravityTilt(tiltDir * (val / 100) * 1.1);
    };

    const startRollBack = () => {
      if (rolling || !gravityOn || stage !== "ACT3_SLIDER" || slider.disabled) return;
      rolling = true;
      sfx.sliderRoll();
      if (!warnedGravity) {
        warnedGravity = true;
        say(tDict().sliderGravityLine(user.display_name));
      }
      const stepRoll = () => {
        if (!gravityOn || stage !== "ACT3_SLIDER" || slider.disabled) {
          rolling = false;
          applyTilt(0);
          return;
        }
        let cur = Number(slider.value);
        cur = Math.max(0, cur - 4.6);
        slider.value = String(Math.round(cur));
        valEl.textContent = `${Math.round(cur)}%`;
        applyTilt(cur);
        if (cur > 0) {
          sliderRollRaf = requestAnimationFrame(stepRoll);
        } else {
          rolling = false;
          applyTilt(0);
        }
      };
      sliderRollRaf = requestAnimationFrame(stepRoll);
    };

    const commitValue = (nextVal) => {
      const v = Math.max(0, Math.min(100, Math.round(nextVal)));
      slider.value = String(v);
      valEl.textContent = `${v}%`;

      if (gravityOn) {
        applyTilt(v);
        if (v >= 65) startRollBack();
      } else {
        applyTilt(0);
        if (v >= 98) {
          slider.disabled = true;
          slider.value = "100";
          valEl.textContent = "100%";
          wrap.classList.add("channel-done");
          sfx.boltSnap();
          const r = slider.getBoundingClientRect();
          physics.spawnPulse(r.right, r.top + r.height / 2, 120);
          onComplete();
        }
      }
    };

    if (fightBack) {
      driftTimer = setInterval(() => {
        if (stage !== "ACT3_SLIDER" || slider.disabled || gravityOn) return;
        const cur = Number(slider.value);
        if (cur > 0 && cur < 98 && performance.now() - lastInputAt > 120) {
          const next = Math.max(0, cur - 2);
          slider.value = String(next);
          valEl.textContent = `${next}%`;
        }
      }, 65);
    }

    slider.addEventListener("pointerdown", () => {
      isDraggingThumb = true;
    });

    slider.addEventListener("input", () => {
      lastInputAt = performance.now();
      if (sliderRollRaf) {
        cancelAnimationFrame(sliderRollRaf);
        sliderRollRaf = null;
        rolling = false;
      }
      commitValue(Number(slider.value));
    });

    const handleRelease = () => {
      isDraggingThumb = false;
      if (gravityOn && !slider.disabled && Number(slider.value) > 0) startRollBack();
    };
    slider.addEventListener("change", handleRelease);
    slider.addEventListener("pointerup", handleRelease);
    const onWindowPointerUp = () => { isDraggingThumb = false; };
    window.addEventListener("pointerup", onWindowPointerUp);
    addCleanup(() => window.removeEventListener("pointerup", onWindowPointerUp));

    const getThumbBox = () => {
      if (!slider.isConnected || slider.offsetWidth === 0) return null;
      const rect = slider.getBoundingClientRect();
      const w = slider.offsetWidth;
      const thumbW = 18;
      const thumbH = 24;
      const frac = Number(slider.value) / 100;
      const localX = (frac - 0.5) * Math.max(10, w - thumbW);
      const angleRad = getElementAngleRad(stageCard) + getElementAngleRad(beam);
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      return {
        x: centerX + localX * Math.cos(angleRad),
        y: centerY + localX * Math.sin(angleRad),
        w: thumbW + 4,
        h: thumbH + 4,
        angleRad,
      };
    };

    const onThumbHit = (rel, pt, debrisBody) => {
      beam.classList.remove("thumb-hit");
      void beam.offsetWidth;
      beam.classList.add("thumb-hit");
      clearTimeout(beam._hitT);
      beam._hitT = setTimeout(() => beam.classList.remove("thumb-hit"), 180);

      if (!slider.disabled && !isDraggingThumb && rel > 2.4 && debrisBody) {
        const box = getThumbBox();
        const dir =
          Math.abs(debrisBody.velocity.x) > 0.6
            ? Math.sign(debrisBody.velocity.x)
            : (box && pt ? (pt.x < box.x ? 1 : -1) : 1);
        const bump = Math.round(dir * Math.min(18, rel * 2.8));
        if (bump !== 0) {
          lastInputAt = performance.now();
          commitValue(Number(slider.value) + bump);
          if (gravityOn && Number(slider.value) > 0) startRollBack();
        }
      }
    };

    beam.appendChild(slider);
    wrap.append(header, beam);
    return { wrap, slider, getThumbBox, onThumbHit };
  };

  let chB = null;

  const chA = buildChannel({
    id: "a",
    labelId: "slider-label-a",
    labelText: d.channelALabel,
    tiltDir: -1,
    lockedInitially: false,
    fightBack: false,
    onComplete: () => {
      channelADone = true;
      gravityOn = true;
      gravityLockHits = 3;
      physics.setGravity(true);
      stageCard.classList.remove("zero-g-card");
      gravityBtn.textContent = "GRAVITY: LOCK";
      gravityBtn.classList.remove("gravity-off");
      gravityBtn.classList.add("gravity-locked");
      sfx.powerDown();
      say(tDict().gravityCounterLine(user.display_name));

      if (chB) {
        chB.wrap.classList.remove("channel-locked");
        chB.slider.disabled = false;
      }
    },
  });

  chB = buildChannel({
    id: "b",
    labelId: "slider-label-b",
    labelText: d.channelBLabel,
    tiltDir: 1,
    lockedInitially: true,
    fightBack: true,
    onComplete: () => {
      const nextTimer = setTimeout(() => {
        if (stage === "ACT3_SLIDER") renderAct3Stuck99();
      }, 300);
      addCleanup(() => clearTimeout(nextTimer));
    },
  });

  stack.append(chA.wrap, chB.wrap);
  actArea.appendChild(stack);
  void actArea.offsetWidth;

  physics.setDynamicCollider("thumb_a", chA.getThumbBox, {
    restitution: 0.48,
    onHit: chA.onThumbHit,
  });
  physics.setDynamicCollider("thumb_b", chB.getThumbBox, {
    restitution: 0.48,
    onHit: chB.onThumbHit,
  });

  addCleanup(() => {
    if (sliderRollRaf) {
      cancelAnimationFrame(sliderRollRaf);
      sliderRollRaf = null;
    }
    if (driftTimer) clearInterval(driftTimer);
    stageCard.style.transform = "";
    physics.clearAllColliders();
    physics.setGravityTilt(0);
  });
}

// ── Act 3B: 2-Phase Armored 99% Stopper + Red-Light Optical Scanner ─
function syncStuckBadgeText() {
  const badge = document.getElementById("stuck-scanner-badge");
  const track = document.getElementById("stuck-track");
  if (!badge || !track) return;
  const d = tDict();

  if (stuckPhase === "CLAMPED") {
    badge.dataset.scan = "clamped";
    track.dataset.scan = "clamped";
    badge.textContent = d.stuckBadgeClamped;
  } else if (stuckPhase === "SCANNER") {
    badge.dataset.scan = stuckScanState;
    track.dataset.scan = stuckScanState;
    if (stuckScanState === "clear") badge.textContent = d.stuckBadgeClear;
    else if (stuckScanState === "warn") badge.textContent = d.stuckBadgeWarn;
    else if (stuckScanState === "red") badge.textContent = d.stuckBadgeRed;
  } else {
    badge.dataset.scan = "idle";
    track.dataset.scan = "idle";
    badge.textContent = "0x99";
  }
}

function renderAct3Stuck99() {
  enterStage("ACT3_STUCK");
  resetStageLayouts();
  stageMain.classList.add("mode-stuck");
  actArea.innerHTML = "";
  actArea.classList.add("hidden");
  stuckDock.classList.remove("hidden");

  stuckPhase = "LOADING";
  stuckScanState = "idle";

  const d = tDict();
  say(d.stuckIntro(user.display_name));

  const labelEl = document.getElementById("stuck-label");
  const pctEl = document.getElementById("stuck-pct");
  const track = document.getElementById("stuck-track");
  const fill = document.getElementById("stuck-fill");
  const handle = document.getElementById("stuck-handle");
  const stopper = document.getElementById("stuck-stopper");

  labelEl.textContent = d.stuckLabel;
  pctEl.textContent = "0%";
  fill.style.transition = "width 0.08s linear";
  fill.style.width = "0%";
  handle.classList.remove("handle-ready");
  stopper.classList.add("hidden");
  stopper.classList.remove("cracked", "shake");
  syncStuckBadgeText();

  const BASE_FRAC = 0.70;
  let pct = 0;
  let stopperHits = 0;
  let warnedClamp = false;
  let finished = false;

  let draggingEdge = false;
  let currentFrac = BASE_FRAC;
  let lastClientX = 0;
  let redAnchorX = 0;
  let redStartedAt = 0;
  let scanTimer = null;
  let dragRaf = null;
  let lastDragFrame = 0;

  if (physics.debrisCount < 2) {
    const tile = document.createElement("div");
    tile.className = "junk-tile";
    tile.textContent = "ERR";
    physics.spawnDebrisFromRect(
      { left: window.innerWidth * 0.16, top: 82, width: 72, height: 48 },
      tile,
      { vx: 60, vy: 40, vrot: 2 }
    );
  }

  const startScannerCycle = () => {
    const setScan = (next) => {
      if (stage !== "ACT3_STUCK" || finished || stuckPhase !== "SCANNER") return;
      stuckScanState = next;
      syncStuckBadgeText();

      if (next === "clear") {
        scanTimer = setTimeout(() => setScan("warn"), 1250 + Math.random() * 400);
      } else if (next === "warn") {
        sfx.typeTick();
        scanTimer = setTimeout(() => setScan("red"), 560);
      } else if (next === "red") {
        redStartedAt = performance.now();
        redAnchorX = lastClientX;
        sfx.alertBuzz();
        scanTimer = setTimeout(() => setScan("clear"), 1050 + Math.random() * 280);
      }
    };
    setScan("clear");
  };

  const resetBarOnCatch = () => {
    draggingEdge = false;
    if (dragRaf) {
      cancelAnimationFrame(dragRaf);
      dragRaf = null;
    }
    currentFrac = BASE_FRAC;
    fill.style.transition = "width 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
    fill.style.width = `${BASE_FRAC * 100}%`;
    pctEl.textContent = "99.0%";
    sfx.alertBuzz();

    const tr = track.getBoundingClientRect();
    physics.spawnPulse(tr.left + tr.width * currentFrac, tr.top + tr.height / 2, 130, "red");
    track.classList.remove("shake");
    void track.offsetWidth;
    track.classList.add("shake");
    say(tDict().stuckCaughtRed);
  };

  const finishStuck = () => {
    if (finished || stage !== "ACT3_STUCK") return;
    finished = true;
    draggingEdge = false;
    clearTimeout(scanTimer);
    if (dragRaf) {
      cancelAnimationFrame(dragRaf);
      dragRaf = null;
    }
    physics.clearImpactZone("stuck_stopper");
    telemetry.progress_method = "smash_and_scanner";
    stuckPhase = "DONE";
    stuckScanState = "clear";
    syncStuckBadgeText();

    fill.style.transition = "width 0.14s ease-out";
    fill.style.width = "100%";
    pctEl.textContent = "100%";
    sfx.progressPop();

    const tr = track.getBoundingClientRect();
    physics.spawnPulse(tr.right - 12, tr.top + tr.height / 2, 190);
    say(tDict().stuckDone());

    const nextTimer = setTimeout(() => {
      if (stage === "ACT3_STUCK") renderAct3Key();
    }, 1150);
    addCleanup(() => clearTimeout(nextTimer));
  };

  const tickDrag = (now) => {
    if (!draggingEdge || finished || stage !== "ACT3_STUCK") {
      dragRaf = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.008, (now - lastDragFrame) / 1000));
    lastDragFrame = now;

    if (stuckScanState === "red") {
      if (now - redStartedAt > 140 && Math.abs(lastClientX - redAnchorX) > 7) {
        resetBarOnCatch();
        return;
      }
      if (now - redStartedAt <= 140) {
        redAnchorX = lastClientX;
      }
      dragRaf = requestAnimationFrame(tickDrag);
      return;
    }

    const tr = track.getBoundingClientRect();
    const targetFrac = Math.max(BASE_FRAC, Math.min(1.01, (lastClientX - tr.left) / tr.width));

    if (targetFrac > currentFrac) {
      const maxAdvance = dt * 0.135;
      currentFrac = Math.min(targetFrac, currentFrac + maxAdvance);
    } else if (targetFrac < currentFrac) {
      currentFrac = Math.max(BASE_FRAC, currentFrac - dt * 0.35);
    }

    fill.style.width = `${(currentFrac * 100).toFixed(2)}%`;
    const progress = (currentFrac - BASE_FRAC) / (1 - BASE_FRAC);
    const sub = Math.min(9, Math.max(0, Math.floor(progress * 10)));
    pctEl.textContent = `99.${sub}%`;

    if (currentFrac >= 0.996) {
      finishStuck();
      return;
    }

    dragRaf = requestAnimationFrame(tickDrag);
  };

  const loadTimer = setInterval(() => {
    if (stage !== "ACT3_STUCK") {
      clearInterval(loadTimer);
      return;
    }
    pct += 9;
    if (pct >= 99) {
      pct = 99;
      clearInterval(loadTimer);
      fill.style.width = `${BASE_FRAC * 100}%`;
      pctEl.textContent = "99%";
      stuckPhase = "CLAMPED";
      stopper.classList.remove("hidden");
      syncStuckBadgeText();
      sfx.metalClank(0.7);
    } else {
      fill.style.width = `${Math.round(pct * BASE_FRAC)}%`;
      pctEl.textContent = `${pct}%`;
    }
  }, 50);

  const onStopperClick = (e) => {
    e.stopPropagation();
    if (stuckPhase !== "CLAMPED" || finished) return;
    sfx.metalClank(0.35);

    // Если Matter.js не загружен — заглушка ломается за 3 клика
    if (!window.Matter) {
      stopperHits += 1;
      stopper.classList.remove("shake");
      void stopper.offsetWidth;
      stopper.classList.add("shake");
      if (stopperHits === 1) {
        if (!warnedClamp) {
          warnedClamp = true;
          say(tDict().stuckClampTaunt);
        } else {
          say(tDict().stuckClampCracked);
        }
      } else if (stopperHits === 2) {
        stopper.classList.add("cracked");
        say(tDict().stuckClampCracked);
      } else if (stopperHits >= 3) {
        // 3 клика — заглушка сломана
        sfx.boltSnap();
        telemetry.broken_elements += 1;
        stopper.classList.add("hidden");
        stuckPhase = "SCANNER";
        handle.classList.add("handle-ready");
        say(tDict().stuckClampBroken(user.display_name));
        startScannerCycle();
      }
      return;
    }

    stopper.classList.remove("shake");
    void stopper.offsetWidth;
    stopper.classList.add("shake");
    if (!warnedClamp) {
      warnedClamp = true;
      say(tDict().stuckClampTaunt);
    }
  };

  const onTrackClick = () => {
    if (finished || stuckPhase !== "CLAMPED") return;
    sfx.metalClank(0.25);
    track.classList.remove("shake");
    void track.offsetWidth;
    track.classList.add("shake");
    if (!warnedClamp) {
      warnedClamp = true;
      say(tDict().stuckClampTaunt);
    }
  };

  const onHandleDown = (e) => {
    if (stuckPhase !== "SCANNER" || finished) return;
    e.preventDefault();
    draggingEdge = true;
    lastClientX = e.clientX;
    redAnchorX = e.clientX;
    lastDragFrame = performance.now();
    fill.style.transition = "none";
    if (!dragRaf) dragRaf = requestAnimationFrame(tickDrag);
  };

  const onMove = (e) => {
    if (!draggingEdge || finished) return;
    lastClientX = e.clientX;
    if (stuckScanState === "red" && performance.now() - redStartedAt > 140) {
      if (Math.abs(e.clientX - redAnchorX) > 7) {
        resetBarOnCatch();
      }
    }
  };

  const onUp = () => {
    if (!draggingEdge || finished) return;
    draggingEdge = false;
    if (dragRaf) {
      cancelAnimationFrame(dragRaf);
      dragRaf = null;
    }
    sfx.sliderRoll();
    currentFrac = BASE_FRAC;
    fill.style.transition = "width 0.28s cubic-bezier(0.22, 1, 0.36, 1)";
    fill.style.width = `${BASE_FRAC * 100}%`;
    pctEl.textContent = "99.0%";
  };

  physics.setImpactZone(
    "stuck_stopper",
    () => (stuckPhase === "CLAMPED" ? stopper.getBoundingClientRect() : null),
    () => {
      if (stuckPhase !== "CLAMPED" || finished) return;
      stopperHits += 1;
      const sr = stopper.getBoundingClientRect();
      physics.spawnPulse(sr.left + sr.width / 2, sr.top + sr.height / 2, 120, "red");

      if (stopperHits === 1) {
        sfx.metalClank(0.95);
        stopper.classList.add("cracked");
        say(tDict().stuckClampCracked);
      } else if (stopperHits >= 2) {
        sfx.boltSnap();
        telemetry.broken_elements += 1;
        physics.clearImpactZone("stuck_stopper");

        const clone = document.createElement("div");
        clone.className = "stuck-stopper";
        clone.style.position = "static";
        clone.style.width = "100%";
        clone.style.height = "100%";
        clone.style.transform = "none";
        clone.textContent = "99%";
        physics.spawnDebrisFromRect(sr, clone, { vx: 150, vy: -140, vrot: 4.5 });

        stopper.classList.add("hidden");
        stuckPhase = "SCANNER";
        handle.classList.add("handle-ready");
        say(tDict().stuckClampBroken(user.display_name));
        startScannerCycle();
      }
    }
  );

  stopper.addEventListener("click", onStopperClick);
  track.addEventListener("click", onTrackClick);
  handle.addEventListener("pointerdown", onHandleDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  addCleanup(() => {
    clearInterval(loadTimer);
    clearTimeout(scanTimer);
    if (dragRaf) cancelAnimationFrame(dragRaf);
    stopper.removeEventListener("click", onStopperClick);
    track.removeEventListener("click", onTrackClick);
    handle.removeEventListener("pointerdown", onHandleDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    physics.clearImpactZone("stuck_stopper");
  });
}

function hideKeyHintWindow() {
  keyHintWindow.classList.add("hidden");
}

// ── Act 3C: Diagonal Vault Lock + Moving Red Firewall Laser ────────
function renderAct3Key() {
  enterStage("ACT3_KEY");
  resetStageLayouts();
  stageMain.classList.add("mode-vault");
  actArea.innerHTML = "";
  actArea.classList.add("hidden");
  vaultDock.classList.remove("hidden");

  const d = tDict();
  say(d.keyIntro(user.display_name));

  userBadge.classList.add("is-key-ready");
  physics.setFirewall(true);

  const zone = document.getElementById("vault-dropzone");
  const vaultKicker = document.getElementById("vault-kicker");
  const vaultLabel = document.getElementById("vault-label");
  const input = document.getElementById("key-input");
  const status = document.getElementById("key-status");

  vaultKicker.textContent = d.vaultKicker;
  vaultLabel.textContent = d.keyLabel;
  forgotKeyBtn.textContent = d.forgotKeyBtn;
  keyHintKicker.textContent = d.keyHintKicker;
  keyHintText.textContent = d.keyHintText;
  input.value = "";
  input.disabled = false;
  input.placeholder = d.keyPlaceholder;
  status.textContent = "";
  status.style.color = "";
  zone.classList.remove("drag-over", "shake");
  keyStatusKind = null;

  const onKeyInput = () => {
    if (stage !== "ACT3_KEY") return;
    const len = Math.min(18, input.value.length);
    input.value = "█".repeat(len);
    status.textContent = tDict().keyRejected;
    status.style.color = "#c96868";
    keyStatusKind = "rejected";
    zone.classList.remove("shake");
    void zone.offsetWidth;
    zone.classList.add("shake");
    sfx.alertBuzz();
  };

  const onOutsideClick = (e) => {
    if (keyHintWindow.classList.contains("hidden")) return;
    if (!keyHintWindow.contains(e.target) && e.target !== forgotKeyBtn) {
      hideKeyHintWindow();
    }
  };

  input.addEventListener("input", onKeyInput);
  document.addEventListener("pointerdown", onOutsideClick);
  addCleanup(() => {
    input.removeEventListener("input", onKeyInput);
    document.removeEventListener("pointerdown", onOutsideClick);
    hideKeyHintWindow();
    physics.clearTether();
    physics.setFirewall(false);
  });
}

forgotKeyBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (stage !== "ACT3_KEY") return;
  const d = tDict();
  keyHintKicker.textContent = d.keyHintKicker;
  keyHintText.textContent = d.keyHintText;
  sfx.escapeSqueak();
  keyHintWindow.classList.remove("hidden");
  userBadge.classList.add("key-hint-glow");
});

closeKeyHintBtn.addEventListener("click", () => {
  sfx.typeTick();
  hideKeyHintWindow();
});

// Pointer-event dragging for #user-badge through the moving firewall gap
let badgeDragging = false;
let badgeStartX = 0;
let badgeStartY = 0;
let badgeAnchorX = 0;
let badgeAnchorY = 0;
let badgePrevX = 0;
let badgePrevY = 0;
let badgeMoved = false;

userBadge.addEventListener("pointerdown", (e) => {
  if (stage !== "ACT3_KEY") return;
  e.preventDefault();
  hideKeyHintWindow();
  badgeDragging = true;
  badgeMoved = false;
  badgeStartX = e.clientX;
  badgeStartY = e.clientY;
  badgePrevX = e.clientX;
  badgePrevY = e.clientY;
  const br = userBadge.getBoundingClientRect();
  badgeAnchorX = br.left + br.width / 2;
  badgeAnchorY = br.top + br.height / 2;
  dragGhost.textContent = `† ${user.display_name} // YANDEX ID`;
});

window.addEventListener("pointermove", (e) => {
  if (!badgeDragging) return;
  if (!badgeMoved && Math.hypot(e.clientX - badgeStartX, e.clientY - badgeStartY) > 6) {
    badgeMoved = true;
    dragGhost.classList.remove("hidden");
  }
  if (!badgeMoved) return;

  if (physics.hitsFirewall(badgePrevX, badgePrevY, e.clientX, e.clientY)) {
    badgeDragging = false;
    dragGhost.classList.add("hidden");
    physics.clearTether();
    physics.spawnPulse(e.clientX, e.clientY, 130, "red");
    sfx.alertBuzz();

    const zone = document.getElementById("vault-dropzone");
    const status = document.getElementById("key-status");
    if (zone) {
      zone.classList.remove("drag-over", "shake");
      void zone.offsetWidth;
      zone.classList.add("shake");
    }
    if (status) {
      status.textContent = tDict().firewallHit;
      status.style.color = "#c96868";
      keyStatusKind = "firewall";
    }
    return;
  }

  badgePrevX = e.clientX;
  badgePrevY = e.clientY;

  dragGhost.style.left = `${e.clientX}px`;
  dragGhost.style.top = `${e.clientY}px`;

  physics.setTether(badgeAnchorX, badgeAnchorY, e.clientX, e.clientY);
  physics.repelPoint(e.clientX, e.clientY, 150, 5.5);

  const zone = document.getElementById("vault-dropzone");
  if (zone) {
    const r = zone.getBoundingClientRect();
    const over =
      e.clientX >= r.left - 22 &&
      e.clientX <= r.right + 22 &&
      e.clientY >= r.top - 22 &&
      e.clientY <= r.bottom + 22;
    zone.classList.toggle("drag-over", over);
  }
});

const finishBadgeDrag = (e) => {
  if (!badgeDragging) return;
  badgeDragging = false;
  dragGhost.classList.add("hidden");
  physics.clearTether();

  const zone = document.getElementById("vault-dropzone");
  if (!zone) return;
  zone.classList.remove("drag-over");

  if (!badgeMoved) {
    sfx.typeTick();
    userBadge.classList.remove("tug-nudge");
    void userBadge.offsetWidth;
    userBadge.classList.add("tug-nudge");
    return;
  }

  const r = zone.getBoundingClientRect();
  const droppedInside =
    e.clientX >= r.left - 24 &&
    e.clientX <= r.right + 24 &&
    e.clientY >= r.top - 24 &&
    e.clientY <= r.bottom + 24;

  if (droppedInside && stage === "ACT3_KEY") {
    physics.setFirewall(false);
    physics.spawnPulse(r.left + r.width / 2, r.top + r.height / 2, Math.max(window.innerWidth, window.innerHeight) * 0.55);
    completePuzzle();
  }
};

window.addEventListener("pointerup", finishBadgeDrag);
window.addEventListener("pointercancel", finishBadgeDrag);

// ── Act 4: Server Completion & Minimalist Finale ───────────────────
async function completePuzzle() {
  enterStage("ACT4_FINALE");
  finaleStatus = "loading";
  finaleReport = null;

  // Сразу открываем финал (до ответа сервера)
  sfx.keyInsert();
  sfx.finaleChord();
  physics.clearAllImpactZones();
  physics.clearTether();
  physics.setFirewall(false);
  physics.setGravity(false);
  physics.setFinaleMode(true);
  gravityOn = false;
  gravityBtn.textContent = "GRAVITY: OFF";
  gravityBtn.classList.remove("gravity-locked");
  gravityBtn.classList.add("gravity-off");

  userBadge.classList.remove("is-key-ready", "key-hint-glow");
  userBadge.classList.add("key-consumed");

  resetStageLayouts();
  stageMain.classList.add("mode-finale");
  stageCard.classList.add("hidden");
  exitBtn.classList.remove("shake", "exit-hinged", "exit-broken", "opacity-65");
  exitBtn.classList.add("exit-unlocked");
  brandTrapBtn.title = lang === "en" ? "Back to Home" : "На главную";

  renderFinaleCard(null); // состояние "loading"
  finaleCard.classList.remove("hidden");

  const input = document.getElementById("key-input");
  if (input) {
    input.value = `YANDEX-ID // ${user.login}`;
    input.disabled = true;
  }

  let cancelled = false;
  addCleanup(() => { cancelled = true; });

  try {
    const resp = await fetch("/api/magic/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telemetry }),
    });

    if (cancelled || stage !== "ACT4_FINALE") return;

    if (resp.status === 401) {
      suppressUnload = true;
      window.location.replace("/magic");
      return;
    }

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const report = await resp.json();
    if (cancelled || stage !== "ACT4_FINALE") return;
    finaleStatus = "ready";
    finaleReport = report;
    renderFinaleCard(report);
  } catch (err) {
    console.error("complete error:", err);
    if (cancelled || stage !== "ACT4_FINALE") return;
    finaleStatus = "error";
    renderFinaleCard(null); // перерисовываем с ошибкой
  }
}

async function retryComplete() {
  if (stage !== "ACT4_FINALE") return;
  finaleStatus = "loading";
  renderFinaleCard(null); // показываем "loading" снова

  try {
    const resp = await fetch("/api/magic/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telemetry }),
    });

    if (stage !== "ACT4_FINALE") return;

    if (resp.status === 401) {
      suppressUnload = true;
      window.location.replace("/magic");
      return;
    }

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const report = await resp.json();
    if (stage !== "ACT4_FINALE") return;
    finaleStatus = "ready";
    finaleReport = report;
    renderFinaleCard(report);
  } catch (err) {
    console.error("retry complete error:", err);
    if (stage !== "ACT4_FINALE") return;
    finaleStatus = "error";
    renderFinaleCard(null);
  }
}

function renderFinaleCard(report) {
  const d = tDict();
  document.title = d.pageTitleUnlocked;
  document.getElementById("finale-kicker").textContent = d.finaleKicker;
  document.getElementById("finale-portal-title").textContent = d.finalePortalTitle;
  document.getElementById("finale-portal-desc").textContent = d.finalePortalDesc;
  document.getElementById("btn-replay-label").textContent = d.btnReplay;
  const portalLbl = document.getElementById("btn-portal-label");
  if (portalLbl) portalLbl.textContent = d.btnPortal;

  exitBtn.textContent = d.btnLogout;

  // Аватар
  const u = report?.user || user;
  const avatarWrap = document.getElementById("finale-avatar-wrap");
  avatarWrap.textContent = "";
  if (u.avatar_url) {
    const frame = document.createElement("div");
    frame.className = "card-noir border border-base-content/25 bg-base-100 p-1";
    const noir = document.createElement("div");
    noir.className = "noir-photo-wrap w-[68px] h-[68px] overflow-hidden";
    const img = document.createElement("img");
    img.src = u.avatar_url;
    img.alt = u.display_name;
    img.className = "w-full h-full object-cover noir-photo";
    noir.appendChild(img);
    frame.appendChild(noir);
    avatarWrap.appendChild(frame);
  } else {
    const mono = document.createElement("div");
    mono.className = "avatar-monogram";
    mono.textContent = "†";
    avatarWrap.appendChild(mono);
  }
  document.getElementById("finale-user-line").textContent = `${u.display_name} // @${u.login}`;

  const portalBtn = document.getElementById("btn-portal");

  if (finaleStatus === "loading") {
    document.getElementById("finale-code").textContent = "SYNC...";
    document.getElementById("finale-verdict-title").textContent =
      lang === "en" ? "SYNCHRONIZING" : "СИНХРОНИЗАЦИЯ";
    document.getElementById("finale-verdict-summary").innerHTML =
      lang === "en" ? "Syncing with server..." : "Синхронизация с сервером...";
    if (portalBtn) {
      portalBtn.classList.add("pointer-events-none", "opacity-50");
      portalBtn.setAttribute("aria-disabled", "true");
    }
    document.getElementById("finale-stats").textContent = "";
    return;
  }

  if (finaleStatus === "error") {
    document.getElementById("finale-code").textContent = "ERR";
    document.getElementById("finale-verdict-title").textContent =
      lang === "en" ? "CONNECTION ERROR" : "ОШИБКА СОЕДИНЕНИЯ";
    const summaryEl = document.getElementById("finale-verdict-summary");
    summaryEl.innerHTML = "";
    const msg = document.createElement("span");
    msg.textContent =
      lang === "en"
        ? "Connection error. Try again."
        : "Ошибка соединения. Попробуйте снова.";
    summaryEl.appendChild(msg);
    summaryEl.appendChild(document.createElement("br"));
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn btn-metal-primary btn-xs font-mono text-[10px] uppercase tracking-[0.14em] mt-2";
    retryBtn.textContent = lang === "en" ? "Retry" : "Повторить";
    retryBtn.addEventListener("click", retryComplete);
    summaryEl.appendChild(retryBtn);
    if (portalBtn) {
      portalBtn.classList.add("pointer-events-none", "opacity-50");
      portalBtn.setAttribute("aria-disabled", "true");
    }
    document.getElementById("finale-stats").textContent = "";
    return;
  }

  // "ready" state
  const v = report?.verdict;
  document.getElementById("finale-code").textContent = report?.clearance_code || "MRCHIX-404-OK";
  document.getElementById("finale-verdict-title").textContent =
    lang === "en" ? v?.title_en || "Magic Unlocked" : v?.title_ru || "Магия открыта";
  document.getElementById("finale-verdict-summary").textContent =
    lang === "en" ? v?.summary_en || "" : v?.summary_ru || "";

  if (portalBtn) {
    portalBtn.classList.remove("pointer-events-none", "opacity-50");
    portalBtn.removeAttribute("aria-disabled");
  }

  const stats = v?.stats || {
    duration_sec: report?.duration_sec ?? 0,
    broken_elements: telemetry.broken_elements,
  };
  const statsEl = document.getElementById("finale-stats");
  statsEl.textContent = "";
  const cells = [
    [d.statTime, `${stats.duration_sec}s`],
    [d.statBroken, String(stats.broken_elements)],
  ];
  cells.forEach(([label, val], idx) => {
    const cell = document.createElement("div");
    cell.className = `p-3.5 ${idx === 0 ? "border-r border-base-content/15" : ""}`;
    const k = document.createElement("div");
    k.className = "font-mono text-[9px] uppercase tracking-[0.18em] text-base-content/50";
    k.textContent = label;
    const valNode = document.createElement("div");
    valNode.className = "font-mono text-base text-base-content mt-1";
    valNode.textContent = val;
    cell.append(k, valNode);
    statsEl.appendChild(cell);
  });
}

// ── Live Language Sync Across Every Stage ──────────────────────────
function refreshStageLanguage() {
  const d = tDict();
  document.title = stage === "ACT4_FINALE" ? d.pageTitleUnlocked : d.pageTitle404;

  const rest = document.getElementById("stage-code-rest");
  if (rest) rest.textContent = d.title404Rest;

  switch (stage) {
    case "ACT0_INTRO":
      stageKicker.textContent = d.kicker404;
      say(d.introLine(user.display_name), true);
      if (document.getElementById("btn-leave")) document.getElementById("btn-leave").textContent = d.btnLeave;
      break;
    case "ACT1_CRACK":
      stageKicker.textContent = d.kicker404;
      say(d.crackLine, true);
      if (document.getElementById("btn-leave")) document.getElementById("btn-leave").textContent = d.btnLeave;
      break;
    case "ACT1_HINGE":
      stageKicker.textContent = d.kicker404;
      say(d.hingeLine, true);
      if (document.getElementById("btn-leave")) document.getElementById("btn-leave").textContent = d.btnLeave;
      break;
    case "ACT1_PLATE":
      stageKicker.textContent = d.kicker404;
      say(d.coverLine(), true);
      if (document.getElementById("cover-plate-label")) document.getElementById("cover-plate-label").textContent = d.coverPlateText;
      if (document.getElementById("btn-secret")) document.getElementById("btn-secret").textContent = d.btnSecret;
      break;
    case "ACT1_SLOTTING":
      stageKicker.textContent = d.kicker404;
      if (document.getElementById("btn-secret")) document.getElementById("btn-secret").textContent = d.btnSecret;
      break;
    case "ACT2_READY":
      stageKicker.textContent = d.kicker404;
      say(d.secretRevealedLine(user.display_name), true);
      if (document.getElementById("btn-secret")) document.getElementById("btn-secret").textContent = d.btnSecret;
      break;
    case "ACT2_CHASE":
      stageKicker.textContent = d.kicker404;
      if (document.getElementById("runaway-btn")) document.getElementById("runaway-btn").textContent = d.btnSecret;
      document.querySelectorAll(".decoy-btn").forEach((b) => { b.textContent = d.btnSecret; });
      if (document.getElementById("slot-lost-text")) document.getElementById("slot-lost-text").textContent = d.slotLostText;
      say(d.chaseLines[Math.max(0, chaseStep - 1) % d.chaseLines.length](), true);
      break;
    case "ACT2_HEADER":
      stageKicker.textContent = d.kicker404;
      say(d.escapedHeaderLine(user.display_name), true);
      break;
    case "ACT2_WORD":
      renderAct2WordMarkup();
      break;
    case "ACT2_DARK":
      lightSwitchBtn.textContent = d.lightSwitchText;
      [decoySwitch1, decoySwitch2].forEach((b) => {
        b.textContent = b.disabled ? d.blownSwitchText : d.lightSwitchText;
      });
      for (let i = 0; i < 3; i++) {
        const wEl = document.getElementById(`dark-whisper-${i + 1}`);
        if (wEl) wEl.textContent = d.darkWhispers[i];
      }
      break;
    case "ACT3_SLIDER":
      stageKicker.textContent = d.kickerCheck;
      stageCode.textContent = d.titleBureau;
      if (document.getElementById("slider-label-a")) document.getElementById("slider-label-a").textContent = d.channelALabel;
      if (document.getElementById("slider-label-b")) document.getElementById("slider-label-b").textContent = d.channelBLabel;
      if (channelADone && gravityOn) say(d.gravityCounterLine(user.display_name), true);
      else say(gravityOn ? `${d.lightsBackLine(user.display_name)} ${d.bureauIntro}` : d.gravityOffLine(), true);
      break;
    case "ACT3_STUCK":
      stageKicker.textContent = d.kickerCheck;
      stageCode.textContent = d.titleBureau;
      document.getElementById("stuck-label").textContent = d.stuckLabel;
      syncStuckBadgeText();
      if (stuckPhase === "SCANNER") say(d.stuckClampBroken(user.display_name), true);
      else if (stuckPhase === "DONE") say(d.stuckDone(), true);
      else say(d.stuckIntro(user.display_name), true);
      break;
    case "ACT3_KEY":
      stageKicker.textContent = d.kickerCheck;
      stageCode.textContent = d.titleBureau;
      document.getElementById("vault-kicker").textContent = d.vaultKicker;
      document.getElementById("vault-label").textContent = d.keyLabel;
      document.getElementById("key-input").placeholder = d.keyPlaceholder;
      forgotKeyBtn.textContent = d.forgotKeyBtn;
      keyHintKicker.textContent = d.keyHintKicker;
      keyHintText.textContent = d.keyHintText;
      say(d.keyIntro(user.display_name), true);
      // Обновляем перевод #key-status, если он не пустой
      if (keyStatusKind) {
        const statusEl = document.getElementById("key-status");
        if (statusEl) {
          if (keyStatusKind === "rejected") {
            statusEl.textContent = d.keyRejected;
            statusEl.style.color = "#c96868";
          } else if (keyStatusKind === "firewall") {
            statusEl.textContent = d.firewallHit;
            statusEl.style.color = "#c96868";
          } else if (keyStatusKind === "accepted") {
            statusEl.textContent = d.keyAccepted(user.login);
            statusEl.style.color = "#9be6c3";
          }
        }
      }
      break;
    case "ACT4_FINALE":
      renderFinaleCard(finaleReport);
      break;
    default:
      break;
  }
}

// ── Top Bar & Replay Controls ──────────────────────────────────────
gravityBtn.addEventListener("click", () => {
  const lockedEarly = [
    "ACT0_INTRO",
    "ACT1_CRACK",
    "ACT1_HINGE",
    "ACT1_SLOTTING",
    "ACT1_PLATE",
    "ACT2_READY",
    "ACT2_CHASE",
    "ACT2_HEADER",
    "ACT2_WORD",
    "ACT2_DARK",
  ].includes(stage);

  if (lockedEarly) {
    sfx.alertBuzz();
    showAlertBanner(tDict().gravityEarlyLine);
    return;
  }

  if (gravityLockHits > 1) {
    gravityLockHits -= 1;
    sfx.metalClank(0.75);
    gravityBtn.classList.remove("shake");
    void gravityBtn.offsetWidth;
    gravityBtn.classList.add("shake");
    gravityBtn.textContent = gravityLockHits === 2 ? "GRAVITY: ERR" : "GRAVITY: ERR!";
    return;
  }

  const brokeOverride = gravityLockHits === 1;
  gravityLockHits = 0;
  gravityBtn.classList.remove("gravity-locked", "shake");

  gravityOn = !gravityOn;
  telemetry.gravity_toggled = true;
  physics.setGravity(gravityOn);
  gravityBtn.textContent = gravityOn ? "GRAVITY: ON" : "GRAVITY: OFF";
  gravityBtn.classList.toggle("gravity-off", !gravityOn);

  if (!gravityOn) {
    sfx.gravityOff();
    stageCard.style.transform = "";
    stageCard.classList.add("zero-g-card");
    document.querySelectorAll(".slider-wrap").forEach((w) => {
      w.style.transform = "";
      w.classList.add("zero-g-card");
    });
    document.querySelectorAll(".slider-beam").forEach((b) => { b.style.transform = "rotate(0deg)"; });
    if (stage === "ACT3_SLIDER") {
      say(brokeOverride ? tDict().gravityBreakLine() : tDict().gravityOffLine());
    }
  } else {
    sfx.boltSnap();
    stageCard.classList.remove("zero-g-card");
    document.querySelectorAll(".slider-wrap").forEach((w) => w.classList.remove("zero-g-card"));
  }
});

audioBtn.addEventListener("click", () => {
  sfx.unlock();
  if (!audioMuted && !sfxFightDone && stage !== "ACT4_FINALE") {
    sfxFightDone = true;
    telemetry.sfx_fights += 1;
    sfx.escapeSqueak();
    showAlertBanner(tDict().sfxFightLine);
    audioBtn.textContent = "SFX: ON (!)";
    setTimeout(() => {
      if (!audioMuted) audioBtn.textContent = "SFX: ON";
    }, 1400);
    return;
  }

  audioMuted = !audioMuted;
  sfx.setMuted(audioMuted);
  audioBtn.textContent = audioMuted ? "SFX: OFF" : "SFX: ON";
});

document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
  btn.addEventListener("click", () => {
    lang = btn.getAttribute("data-lang-btn") === "en" ? "en" : "ru";
    localStorage.setItem("site_lang", lang);
    syncLangButtons();
    refreshStageLanguage();
  });
});

function syncLangButtons() {
  document.documentElement.setAttribute("lang", lang);
  document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
    btn.classList.toggle("lang-active", btn.getAttribute("data-lang-btn") === lang);
  });
}

const portalBtn = document.getElementById("btn-portal");
if (portalBtn) {
  portalBtn.addEventListener("click", (e) => {
    if (finaleStatus !== "ready") {
      e.preventDefault();
    }
  });
}

document.getElementById("btn-replay").addEventListener("click", async () => {
  runCleanups();
  removeHeaderTrap();
  physics.clearAllImpactZones();
  physics.clearDebris();
  physics.setFinaleMode(false);
  physics.setGravity(true);

  gravityOn = true;
  gravityLockHits = 0;
  gravityBtn.textContent = "GRAVITY: ON";
  gravityBtn.classList.remove("gravity-off", "gravity-locked", "shake");

  exitBtnHits = 0;
  exitBtn.textContent = "EXIT";
  exitBtn.classList.remove("shake", "exit-hinged", "exit-broken", "exit-unlocked");
  brandTrapBtn.title = "";
  exitBtn.classList.add("opacity-65");

  userBadge.classList.remove("is-key-ready", "key-consumed", "tug-nudge", "key-hint-glow");

  Object.assign(telemetry, {
    exit_attempts: 0,
    back_attempts: 0,
    broken_elements: 0,
    clicks: 0,
    inspect_attempts: 0,
    sfx_fights: 0,
    title_broken: 0,
    gravity_toggled: false,
    progress_method: "scanner_drag",
  });
  backTrapsUsed = 0;
  sfxFightDone = false;
  contextTrappedOnce = false;
  attemptedUnloadAt = 0;
  finaleReport = null;
  finaleStatus = "idle";
  runStartedAt = performance.now();

  try { await fetch("/api/magic/init?reset=1"); } catch {}
  renderAct0();
});

// ── Boot ───────────────────────────────────────────────────────────
(async function init() {
  syncLangButtons();
  runStartedAt = performance.now();
  try {
    const resp = await fetch("/api/magic/init");
    if (resp.status === 401) {
      suppressUnload = true;
      window.location.replace("/magic");
      return;
    }
    if (resp.ok) {
      const data = await resp.json();
      if (data.user) {
        user = { ...user, ...data.user };
        const lbl = document.getElementById("user-badge-label");
        if (lbl) lbl.textContent = user.display_name;
      }
    }
  } catch (err) {
    console.error("magic init error:", err);
  }
  renderAct0();
})();