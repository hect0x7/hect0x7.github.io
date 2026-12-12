// home.js —— 首页滚动编排、指针交互，以及与 home3d/ WebGL 引擎的对接。
// 数据来自 works.js 的全局 WORKS；works.js 在语言/主题变化时派发 home:render / home:theme 事件。

const root = document.documentElement;
const reduced = root.classList.contains("reduced-motion");

const $ = (sel) => document.querySelector(sel);
const hero = $(".hero");
const heroPin = $(".hero-pin");
const heroTitle = $("#heroTitle");
const guide = $("#guide");
const heroIndexList = $("#heroIndexList");
const heroPreviewLink = $("#heroPreviewLink");
const heroPreviewImg = $("#heroPreviewImg");
const heroPreviewNum = $("#heroPreviewNum");
const heroPreviewTitle = $("#heroPreviewTitle");
const works = $("#works");
const worksPin = $(".works-pin");
const track = $("#workGrid");
const rail = $("#orbitRail");
const snaps = $("#orbitSnaps");
const about = $("#about");
const aboutInner = $(".about-inner");
const nowEl = $("#orbitNow");

const N = WORKS.length;
const ringIndex = WORKS.findIndex(work => work.slug === "cosmic-spacetime");
// 轨道停靠点以屏为单位。滚动、吸附、目录跳转和自动播放共享位置。
const stride = 0.7;
const stopAt = (i) => 0.2 + i * stride;
works.style.setProperty("--track-height", (stopAt(N - 1) + 1.3) * 100 + "svh");

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function smoothStep(from, to, x) {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}
const pad2 = (n) => String(n).padStart(2, "0");
const isStatic = () => root.classList.contains("layout-static");

// 100svh 的像素值：区段高度与吸附点都按 svh 计算，避免移动端地址栏伸缩造成抖动
const svhProbe = document.createElement("div");
svhProbe.style.cssText = "position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none";
document.body.appendChild(svhProbe);

const st = {
  vw: innerWidth,
  svh: innerHeight,
  max: 1,
  heroH: 0,
  worksTop: 0,
  worksH: 0,
  aboutTop: 0,
  cardW: 360,
  pos: 0,
  posTarget: 0,
  enter: 0,
  leave: 0,
  e: 0,
  center: -1,
  hovered: -1,
  focused: -1,
  staticNearest: -1,
  active: -2,
  navTarget: -1,
  lastY: -1,
  dirty: true,
  raf: 0,
  lastT: 0,
};

let items = [];
let cards = [];
let engine = null;
let failed = false;
let startupTimer = 0;
let attempt = 0;
let scrollAnim = null;
let suppressFocusScroll = false;
let entry = null;

/* ---------------- 结构与度量 ---------------- */

function collect() {
  items = Array.from(track.querySelectorAll(".orbit-item"));
  cards = items.map((li) => li.querySelector(".work-card"));
  if (!isStatic()) cards.forEach(card => card.setAttribute("aria-keyshortcuts", "Space"));
  snaps.innerHTML = Array.from({ length: N }, (_, i) => `<i style="top:${stopAt(i) * 100}svh"></i>`).join("");
  st.hovered = -1;
  st.focused = -1;
  if (isStatic()) clearOrbitStyles();
  st.active = -2;
  st.center = -1;
  st.dirty = true;
}

function clearOrbitStyles() {
  items.forEach((li) => {
    li.style.transform = "";
    li.style.opacity = "";
    li.style.zIndex = "";
    li.style.pointerEvents = "";
    li.style.removeProperty("--dim");
    li.style.removeProperty("--card-op");
    li.classList.remove("is-center");
  });
}

function heroFrame() {
  // 目录折到标题下方时，把星系放在标题右侧，避开操作按钮。
  const stacked = st.vw <= 960 && (st.vw <= 520 || st.svh > 550);
  if (stacked && st.vw <= 520) return [0.79, 0.225, 0.53];
  if (stacked) return [0.755, 0.31, 0.72];
  return [0.514, 0.49, clamp(st.vw / st.svh * 0.535, 0.65, 0.93)];
}

function measureChars() {
  if (reduced || !heroTitle) return;
  heroPin.style.setProperty("--e", "0");
  const pin = heroPin.getBoundingClientRect();
  const [x, y] = heroFrame();
  const cx = pin.left + pin.width * x;
  const cy = pin.top + pin.height * y;
  const letters = [...heroTitle.querySelectorAll(".ch")];
  const boxes = letters.map(ch => ch.getBoundingClientRect());
  letters.forEach((ch, i) => {
    const r = boxes[i];
    ch.style.setProperty("--dx", clamp((r.left + r.width / 2 - cx) / pin.width, -0.6, 0.6).toFixed(3));
    ch.style.setProperty("--dy", clamp((r.top + r.height / 2 - cy) / pin.height, -0.6, 0.6).toFixed(3));
  });
  heroPin.style.setProperty("--e", st.e.toFixed(4));
}

function measure() {
  const sy = scrollY;
  st.vw = innerWidth;
  st.svh = svhProbe.offsetHeight || innerHeight;
  st.heroH = hero.offsetHeight;
  st.worksTop = works.getBoundingClientRect().top + sy;
  st.worksH = works.offsetHeight;
  st.aboutTop = about.getBoundingClientRect().top + sy;
  st.max = Math.max(1, root.scrollHeight - innerHeight);
  st.cardW = items[0] ? items[0].offsetWidth : 360;
  measureChars();
  sendSections();
  st.lastY = -1; // 强制下一帧刷新滚动派生值
  st.dirty = true;
}

function sendSections() {
  if (!engine) return;
  engine.setHeroAim(...heroFrame());
  const P = (y) => clamp(y / st.max);
  const heroSpan = isStatic() ? st.svh * 0.35 : Math.max(0, st.heroH - st.svh);
  const heroEnd = P(heroSpan);
  const worksA = Math.max(heroEnd, P(st.worksTop - (isStatic() ? st.svh * 0.25 : 0)));
  const worksB = Math.max(worksA, P(st.worksTop + st.worksH - st.svh));
  const aboutA = Math.max(worksB, P(st.aboutTop - (isStatic() ? st.svh * 0.2 : 0)));
  const textBottom = (aboutInner.offsetTop + aboutInner.offsetHeight) / st.svh;
  engine.setSections({ hero: [0, heroEnd], works: [worksA, worksB], about: [aboutA, 1], textBottom });
}

/* ---------------- 滚动派生 ---------------- */

function onScrollChange(y) {
  const p = clamp(y / st.max);
  root.style.setProperty("--p", p.toFixed(4));
  // hero 段内保持页头透明，镜头穿出后再加底色
  const headerAt = isStatic() ? st.svh * 0.6 : Math.max(8, st.heroH - st.svh * 1.1);
  root.classList.toggle("is-scrolled", y > headerAt);
  if (engine) engine.setScroll(p);

  // 作品退场之后，署名在天空处浮现，反向滚动时沿原路收起。
  if (!isStatic() && y > st.aboutTop - 2 * st.svh) {
    const remaining = Math.max(0, st.aboutTop - y);
    const show = 1 - smoothStep(0.06, 0.43, remaining / st.svh);
    aboutInner.style.setProperty("--reveal", show.toFixed(3));
    // 隐形署名留在原位，避免覆盖作品区的操作提示和卡片。
    const lift = show > 0 ? -remaining + 18 * (1 - show) : 0;
    aboutInner.style.setProperty("--lift", lift.toFixed(1) + "px");
  }

  if (!reduced) {
    const range = isStatic() ? st.svh * 0.9 : Math.max(1, st.heroH - st.svh);
    // 首屏保留阅读时间，在粒子铺开时再让标题隐去。
    const e = smoothStep(0.04, 1, y / range);
    if (Math.abs(e - st.e) > 0.0001 || e === 0 || e === 1) {
      st.e = e;
      heroPin.style.setProperty("--e", e.toFixed(4));
      heroPin.classList.toggle("hero-departing", e > 0.35);
    }
  }
  if (isStatic()) {
    st.staticNearest = nearestStaticCard();
    return;
  }
  const rel = y - st.worksTop;
  st.enter = clamp((rel + st.svh) / st.svh);
  st.leave = clamp((rel - (st.worksH - st.svh)) / (0.6 * st.svh));
  const at = clamp((rel / st.svh - stopAt(0)) / stride, 0, N - 1);
  const i = Math.floor(at);
  st.posTarget = i + smoothStep(0.06, 0.94, at - i);
  worksPin.style.setProperty("--enter", st.enter.toFixed(4));
  worksPin.style.setProperty("--leave", st.leave.toFixed(4));
  // 浏览器未保留整页缓存时，直接在恢复的滚动位置排好卡片。
  if (reduced || root.classList.contains("restoring-orbit")) st.pos = st.posTarget;
  st.dirty = true;
}

function nearestStaticCard() {
  const vh = innerHeight;
  const wr = works.getBoundingClientRect();
  if (wr.bottom < vh * 0.3 || wr.top > vh * 0.7) return -1;
  let best = -1;
  let bestD = Infinity;
  cards.forEach((card, i) => {
    const r = card.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const d = Math.abs(r.top + r.height / 2 - vh / 2);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/* ---------------- 轨道排布 ---------------- */

function syncRail(center) {
  if (center === st.center) return;
  st.center = center;
  if (nowEl) nowEl.textContent = pad2(center + 1);
  if (autoplayPosEl) autoplayPosEl.textContent = `${pad2(center + 1)} / ${pad2(N)}`;
  rail.querySelectorAll(".rail-dot").forEach((b, i) => {
    if (i === center) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  });
}

function layoutOrbit() {
  const narrow = st.vw <= 720;
  const mid = !narrow && st.vw <= 1120;
  const W = st.cardW;
  const R = W * (narrow ? 1.58 : mid ? 2.18 : 2.65);
  const step = narrow ? 34 : mid ? 32 : 30; // 相邻卡片的轨道夹角（度）
  const rise = narrow ? 16 : mid ? 20 : 26; // 螺旋抬升（px / 卡）
  const enterZ = (1 - st.enter) * -900;
  const enterPitch = 4 + (1 - st.enter) * 18;
  const leaveY = st.leave * -18 * (st.svh / 100);
  const stageOp = clamp(1 - st.leave * 1.2);
  // 星环下沿收拢侧卡。将居中位移平滑移到透视变换之前，恢复原来的环内构图。
  const tuck = ringIndex < 0 ? 0 : 50 * (1 - smoothStep(0, 1, Math.abs(st.pos - ringIndex)));
  const outer = (tuck - 50).toFixed(3);
  const inner = (-tuck).toFixed(3);
  const opSpan = narrow ? 1.38 : mid ? 1.52 : 1.67;
  items.forEach((li, i) => {
    const d = i - st.pos;
    const ad = Math.abs(d);
    const deg = d * step;
    const a = (deg * Math.PI) / 180;
    const x = Math.sin(a) * R;
    const z = (Math.cos(a) - 1) * R - ad * (narrow ? 95 : mid ? 130 : 155) + enterZ;
    const yv = d * rise + leaveY;
    const s = 0.87 + Math.max(0, 1 - ad * 0.9) * 0.19;
    const op = clamp((opSpan - ad) / 0.92) * stageOp;
    li.style.transform =
      `translate(${outer}%, ${outer}%) perspective(1500px) translate3d(${x.toFixed(1)}px, ${yv.toFixed(1)}px, ${z.toFixed(1)}px) ` +
      `rotateX(${enterPitch.toFixed(2)}deg) rotateY(${deg.toFixed(2)}deg) scale(${s.toFixed(4)}) ` +
      `translate(${inner}%, ${inner}%)`;
    li.style.zIndex = String(100 - Math.round(ad * 10));
    li.style.pointerEvents = op < 0.3 ? "none" : "";
    li.style.setProperty("--dim", Math.min(1, ad).toFixed(3));
    li.style.setProperty("--card-op", op.toFixed(3));
    li.classList.toggle("is-center", ad < 0.18);
  });
  syncRail(Math.round(st.pos));
}

/* ---------------- 激活作品 ---------------- */

function updateActive() {
  // 滑动时以实际卡片位置驱动粒子，鼠标停在侧翼时才预览邻作。
  const settled = Math.abs(st.pos - st.posTarget) < 0.005 && Math.abs(st.pos - st.center) < 0.025;
  const preview = st.hovered >= 0 && !scrollAnim && ap.state !== "playing" && (isStatic() || settled);
  let pos = st.pos;
  if (press?.active) pos = press.index;
  else if (preview) pos = st.hovered;
  else if (isStatic()) pos = st.focused >= 0 ? st.focused : st.staticNearest;
  const index = Math.round(pos);
  if (index !== st.active) {
    st.active = index;
    cards.forEach((c, i) => c.classList.toggle("is-active", i === index));
  }
  if (engine) engine.setWorkPosition(pos, preview || !!press?.active);
}

/* ---------------- 主循环（按需 rAF，静止零空转） ---------------- */

function frame(t) {
  st.raf = 0;
  if (document.hidden) return;
  const dt = st.lastT ? Math.min(0.25, (t - st.lastT) / 1000) : 1 / 60;
  st.lastT = t;

  const y = scrollY;
  if (y !== st.lastY) {
    st.lastY = y;
    onScrollChange(y);
  }

  if (!isStatic()) {
    const diff = st.posTarget - st.pos;
    if (diff !== 0) {
      st.pos = Math.abs(diff) < 0.002 ? st.posTarget : st.pos + diff * (1 - Math.exp(-dt * 13));
      st.dirty = true;
    }
    if (st.dirty) layoutOrbit();
  }
  updateActive();
  st.dirty = false;

  if (scrollY !== st.lastY || (!isStatic() && st.pos !== st.posTarget) || st.dirty) {
    st.raf = requestAnimationFrame(frame);
  } else {
    st.lastT = 0;
  }
}

function start() {
  if (!st.raf && !document.hidden) {
    st.lastT = 0;
    st.raf = requestAnimationFrame(frame);
  }
}

function stop() {
  if (st.raf) {
    cancelAnimationFrame(st.raf);
    st.raf = 0;
  }
  st.lastT = 0;
}

/* ---------------- 交互 ---------------- */

function endJump() {
  if (scrollAnim) {
    cancelAnimationFrame(scrollAnim.raf);
    scrollAnim = null;
  }
  st.navTarget = -1;
  start();
  root.classList.remove("is-jumping");
}

function animateScrollTo(targetY, smooth = true) {
  const to = clamp(Math.round(targetY), 0, st.max);
  if (scrollAnim) {
    cancelAnimationFrame(scrollAnim.raf);
    scrollAnim = null;
  }
  const from = scrollY;
  if (!smooth || reduced || Math.abs(to - from) < 2) {
    root.classList.add("is-jumping");
    window.scrollTo({ top: to, behavior: "instant" });
    requestAnimationFrame(() => {
      if (!scrollAnim) endJump();
    });
    start();
    return;
  }
  const dist = Math.abs(to - from);
  const dur = clamp(280 + dist * 0.12, 340, 560);
  const t0 = performance.now();
  const anim = { raf: 0 };
  scrollAnim = anim;
  root.classList.add("is-jumping");
  const step = (now) => {
    if (scrollAnim !== anim) return;
    const p = clamp((now - t0) / dur, 0, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    window.scrollTo({ top: from + (to - from) * ease, behavior: "instant" });
    start();
    if (p < 1) {
      anim.raf = requestAnimationFrame(step);
    } else {
      window.scrollTo({ top: to, behavior: "instant" });
      scrollAnim = null;
      requestAnimationFrame(() => {
        if (!scrollAnim) endJump();
      });
    }
  };
  anim.raf = requestAnimationFrame(step);
}

function scrollToWork(i, smooth = true) {
  const idx = clamp(Math.round(i), 0, N - 1);
  if (isStatic()) {
    const behavior = smooth && !reduced ? "smooth" : "auto";
    if (cards[idx]) cards[idx].scrollIntoView({ block: "center", behavior });
    return;
  }
  st.navTarget = idx;
  const targetY = st.worksTop + st.svh * stopAt(idx);
  animateScrollTo(targetY, smooth);
}

const indexOf = (el) => {
  const card = el && el.closest ? el.closest(".work-card") : null;
  return card ? Number(card.dataset.index) : -1;
};

/* 单击沿原链接进入作品。长按时暂时让开卡片，拖动改变视角。 */
const inspectTitle = $("#inspectTitle");
const HOLD_MS = 380;
track.style.setProperty("--hold-time", HOLD_MS + "ms");
let press = null;
let skipClick = false;

// 手势从按下开始计时，首帧就绪前保留卡片，松手也不会误入作品。
function holdCard() {
  const { card, id } = press;
  press.active = true;
  if (id !== null && card.isConnected) card.setPointerCapture(id);
  if (ap.state === "playing") pauseAutoplay();
  showInspection();
}

function showInspection() {
  if (!press?.active || !engine || !root.classList.contains("gl-ready")) return;
  const { card, index } = press;
  resetTilt(card);
  inspectTitle.textContent = workTitle(WORKS[index], currentLangKey());
  worksPin.classList.add("inspecting");
  engine.setInspection(0, 0);
  start();
}

function finishInspection(cancelled = false) {
  if (!press) return;
  const { id, card, active, timer } = press;
  clearTimeout(timer);
  card.classList.remove("is-pressing");
  press = null;
  if (id !== null) {
    skipClick = active || cancelled;
    if (card.hasPointerCapture(id)) card.releasePointerCapture(id);
  }
  if (!active) return;
  worksPin.classList.remove("inspecting");
  engine?.setInspection(null);
  st.hovered = -1;
  start();
}

function beginInspection(e, keyboard) {
  const card = e.target.closest(".work-card");
  if (!card || press || entry || isStatic()) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (keyboard) e.preventDefault();
  endJump();
  press = {
    card, index: Number(card.dataset.index), id: keyboard ? null : e.pointerId,
    x: e.clientX, y: e.clientY, active: false, timer: 0,
  };
  if (keyboard) holdCard();
  else {
    card.classList.add("is-pressing");
    press.timer = setTimeout(holdCard, HOLD_MS);
  }
}

function cancelInspection() { finishInspection(true); }

track.addEventListener("pointerdown", (e) => {
  if (e.isPrimary && e.button === 0) beginInspection(e, false);
});
track.addEventListener("dragstart", (e) => { if (press) e.preventDefault(); });
track.addEventListener("contextmenu", (e) => { if (press && e.pointerType === "touch") e.preventDefault(); });
track.addEventListener("lostpointercapture", (e) => {
  if (press?.id === e.pointerId) cancelInspection();
});
window.addEventListener("pointerup", (e) => {
  if (press?.id === e.pointerId) finishInspection();
});
window.addEventListener("pointercancel", (e) => {
  if (press?.id === e.pointerId) cancelInspection();
});
// 松开时浏览器可能再派发一次 click，下一次按下或键盘激活仍保留原生行为。
window.addEventListener("pointerdown", () => { skipClick = false; }, true);
track.addEventListener("click", (e) => {
  if (!skipClick || !e.detail) return;
  skipClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);
track.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    if (!e.repeat) beginInspection(e, true);
    if (press) e.preventDefault();
  } else if (press) cancelInspection();
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space" && press?.id === null) finishInspection();
});
window.addEventListener("keydown", (e) => { if (e.key === "Escape") cancelInspection(); });
window.addEventListener("blur", cancelInspection);
window.addEventListener("scroll", cancelInspection, { passive: true });
window.addEventListener("pagehide", cancelInspection);

function resetTilt(card) {
  const body = card.querySelector(".card-body");
  card.classList.remove("is-tilting");
  body.style.removeProperty("--rx");
  body.style.removeProperty("--ry");
}

track.addEventListener("pointerover", (e) => {
  if (press?.active || e.pointerType !== "mouse") return;
  const i = indexOf(e.target);
  if (i >= 0 && st.hovered !== i) {
    st.hovered = i;
    start();
  }
});

track.addEventListener("pointerout", (e) => {
  if (e.pointerType !== "mouse") return;
  const from = e.target.closest(".work-card");
  if (!from || (e.relatedTarget && from.contains(e.relatedTarget))) return;
  resetTilt(from);
  if (st.hovered === Number(from.dataset.index)) {
    st.hovered = -1;
    start();
  }
});

track.addEventListener("pointermove", (e) => {
  if (press?.active || e.pointerType !== "mouse") return;
  const card = e.target.closest(".work-card");
  if (!card) return;
  const r = card.getBoundingClientRect();
  const px = clamp((e.clientX - r.left) / r.width);
  const py = clamp((e.clientY - r.top) / r.height);
  const body = card.querySelector(".card-body");
  body.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
  body.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  if (reduced || isStatic()) return;
  card.classList.add("is-tilting");
  body.style.setProperty("--rx", `${((0.5 - py) * 12).toFixed(2)}deg`);
  body.style.setProperty("--ry", `${((px - 0.5) * 16).toFixed(2)}deg`);
});

track.addEventListener("focusin", (e) => {
  const i = indexOf(e.target);
  if (i < 0) return;
  if (st.focused !== i) {
    st.focused = i;
    start();
  }
  // 键盘聚焦时把该卡片转到轨道中央
  if (!isStatic() && !suppressFocusScroll && e.target.matches(":focus-visible")) scrollToWork(i);
});

track.addEventListener("focusout", (e) => {
  if (press?.id === null) cancelInspection();
  if (!e.relatedTarget || !track.contains(e.relatedTarget)) {
    if (st.focused !== -1) {
      st.focused = -1;
      start();
    }
  }
});

rail.addEventListener("click", (e) => {
  const btn = e.target.closest(".rail-dot");
  if (btn) scrollToWork(Number(btn.dataset.index));
});

document.addEventListener("keydown", (e) => {
  if (guide.open || isStatic() || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.target.closest("input, select, textarea, [contenteditable]")) return;
  const worksVisible = st.enter > 0.5 && st.leave < 0.55;
  if (!works.contains(e.target) && !worksVisible) return;
  const current = st.navTarget >= 0 ? st.navTarget : Math.round(st.posTarget);
  const next = clamp(current + (e.key === "ArrowRight" ? 1 : -1), 0, N - 1);
  e.preventDefault();
  if (next === current) return;
  suppressFocusScroll = true;
  if (track.contains(e.target)) cards[next].focus({ preventScroll: true });
  else if (rail.contains(e.target)) rail.querySelectorAll(".rail-dot")[next].focus({ preventScroll: true });
  suppressFocusScroll = false;
  scrollToWork(next);
});

document.querySelectorAll('a[href="#works"]').forEach((link) => {
  link.addEventListener("click", (e) => {
    if (isStatic()) return;
    e.preventDefault();
    scrollToWork(0);
    if (location.hash !== "#works") history.replaceState(null, "", "#works");
  });
});

window.addEventListener("wheel", () => { if (scrollAnim || st.navTarget >= 0) endJump(); }, { passive: true });
window.addEventListener("touchstart", () => { if (scrollAnim || st.navTarget >= 0) endJump(); }, { passive: true });
window.addEventListener("scroll", start, { passive: true });

// 指针 → 引擎（GL 约定：右、上为正）
const norm = (e) => [(e.clientX / root.clientWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];

// 拖动时只牵引沿途的粒子。触屏滚动由浏览器接管。
const gravityCue = $("#gravityCue");
let gravityPointer = null;
let fromCue = false;
function gravityAim() {
  const [x, y] = heroFrame();
  return [2 * x - 1, 1 - 2 * y];
}

function stopGravity(cancelled) {
  if (gravityPointer === null) return;
  gravityPointer = null;
  root.classList.remove("holding-gravity");
  engine?.releaseGravity(cancelled);
}

window.addEventListener("pointermove", (e) => {
  if (press?.id === e.pointerId) {
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (e.pointerType === "mouse" && !e.buttons) return cancelInspection();
    if (press.active) {
      const reach = Math.min(innerWidth, innerHeight) * 0.46;
      engine?.setInspection(-dx / reach, dy / reach);
    } else if (Math.hypot(dx, dy) > 10) cancelInspection();
    return;
  }
  // 切换目录预览时不向星系施力，主动拖动仍可以经过目录。
  if (!engine || (gravityPointer === null && e.target.closest?.(".hero-index"))) return;
  const [nx, ny] = norm(e);
  engine.setPointer(nx, ny);
  if (e.pointerId === gravityPointer) {
    if (e.pointerType === "mouse" && !e.buttons) return stopGravity(true);
    if (fromCue && e.clientY < innerHeight * 0.84) fromCue = false;
    if (!fromCue) engine.holdGravity(nx, ny);
  }
}, { passive: true });

window.addEventListener("pointerdown", (e) => {
  if (guide.open || entry || !engine || !root.classList.contains("gl-ready") || isStatic() || !e.isPrimary || e.button !== 0 || gravityPointer !== null) return;
  fromCue = gravityCue.contains(e.target);
  if (!fromCue && e.target.closest("a,button,input,select,textarea,label,.site-header,.guide")) return;
  gravityPointer = e.pointerId;
  root.classList.add("holding-gravity");
  engine.holdGravity(...(fromCue ? gravityAim() : norm(e)));
}, { passive: true });

window.addEventListener("pointerup", (e) => {
  if (gravityPointer === e.pointerId) stopGravity(false);
});
window.addEventListener("pointercancel", (e) => {
  if (gravityPointer === e.pointerId) stopGravity(true);
});
window.addEventListener("blur", () => stopGravity(true));
gravityCue.addEventListener("keydown", (e) => {
  if (e.key !== " " && e.key !== "Enter") return;
  e.preventDefault();
  if (e.repeat || !engine || !root.classList.contains("gl-ready") || isStatic() || gravityPointer !== null) return;
  gravityPointer = "keyboard";
  root.classList.add("holding-gravity");
  engine.holdGravity(...gravityAim());
});
gravityCue.addEventListener("keyup", () => { if (gravityPointer === "keyboard") stopGravity(false); });
gravityCue.addEventListener("blur", () => { if (gravityPointer === "keyboard") stopGravity(true); });

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    measure();
    if (engine) engine.resize();
    start();
  }, 120);
});

function syncEnginePause() {
  const paused = document.hidden || !!entry || guide.open;
  engine?.setPaused(paused);
  clearTimeout(startupTimer);
  // 只计可见、允许渲染的时间，切到后台或打开提示不会误报失败。
  if (!paused && !failed && !root.classList.contains("gl-ready") && !root.classList.contains("no-gl")) {
    startupTimer = setTimeout(() => handleEngineFailure(new Error("等待星系首帧超时")), 15000);
  }
}

document.addEventListener("visibilitychange", () => {
  syncEnginePause();
  if (document.hidden) {
    cancelInspection();
    stopGravity(true);
    if (typeof ap !== "undefined" && ap.state === "playing") pauseAutoplay("paused");
    stop();
  } else {
    st.dirty = true;
    start();
  }
});

document.addEventListener("home:theme", (e) => {
  if (engine) engine.setTheme(e.detail.theme);
});

/* ---------------- 首屏右侧交互作品索引与封面预览 ---------------- */
let heroPreviewIdx = Math.max(0, WORKS.length - 1);

function currentLangKey() {
  const l = (document.documentElement.lang || "zh").toLowerCase();
  if (l.startsWith("ja")) return "ja";
  if (l.startsWith("en")) return "en";
  return "zh";
}

function workTitle(w, lang) {
  return (w.title && (w.title[lang] || w.title.zh)) || w.slug;
}

function workHref(w) {
  return w.href || `works/${w.slug}/`;
}

function selectHeroPreview(idx) {
  const w = WORKS[idx];
  if (!w) return;
  heroPreviewIdx = idx;
  const lang = currentLangKey();
  const num = String(idx + 1).padStart(2, "0");
  const title = workTitle(w, lang);
  if (heroPreviewLink) heroPreviewLink.href = workHref(w);
  if (heroPreviewImg) {
    if (heroPreviewImg.getAttribute("src") !== w.cover) heroPreviewImg.src = w.cover;
    heroPreviewImg.alt = title;
  }
  if (heroPreviewNum) heroPreviewNum.textContent = num;
  if (heroPreviewTitle) heroPreviewTitle.textContent = title;
  if (heroIndexList) {
    heroIndexList.querySelectorAll(".hero-index-item").forEach((li, i) => {
      li.classList.toggle("is-active", i === idx);
    });
  }
}

function renderHeroIndex() {
  if (!heroIndexList || !Array.isArray(WORKS)) return;
  const lang = currentLangKey();
  heroIndexList.innerHTML = "";
  WORKS.forEach((w, i) => {
    const li = document.createElement("li");
    li.className = "hero-index-item" + (i === heroPreviewIdx ? " is-active" : "");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hero-index-btn";
    btn.innerHTML =
      `<span class="hero-index-num">${String(i + 1).padStart(2, "0")}</span>` +
      `<span class="hero-index-title"></span>` +
      `<span class="hero-index-year">${w.year || ""}</span>`;
    btn.querySelector(".hero-index-title").textContent = workTitle(w, lang);
    const preview = () => selectHeroPreview(i);
    btn.addEventListener("mouseenter", preview);
    btn.addEventListener("focus", preview);
    btn.addEventListener("click", () => scrollToWork(i, true));
    li.appendChild(btn);
    heroIndexList.appendChild(li);
  });
  selectHeroPreview(clamp(heroPreviewIdx, 0, WORKS.length - 1));
}

document.addEventListener("home:render", () => {
  cancelInspection();
  renderHeroIndex();
  if (typeof syncAutoplayUi === "function") syncAutoplayUi();
  collect();
  measure();
  start();
  setTimeout(measureChars, 1600); // 入场动画结束后重测字符位置
});

/* ---------------- 自动播放 ---------------- */
const autoplayStartBtn = $("#autoplayStart");
const autoplayDock = $("#autoplayDock");
const autoplayToggleBtn = $("#autoplayToggle");
const autoplayStateLabel = $("#autoplayStateLabel");
const autoplayPosEl = $("#autoplayPosition");
const autoplayCloseBtn = $("#autoplayClose");

const ap = {
  state: "idle", // idle | playing | paused | ended
  speed: 1,
  stepIdx: 0,
  raf: 0,
  elapsed: 0,
  fromY: 0,
  pausedY: 0,
  pausedHeight: 0,
};

function apText(key) {
  const lang = currentLangKey();
  return (typeof I18N !== "undefined" && I18N[lang] && I18N[lang][key]) || "";
}

function getAutoplayWaypoints() {
  const list = [];
  WORKS.forEach((_, i) => {
    list.push({
      label: `${pad2(i + 1)} / ${pad2(N)}`,
      moveMs: i === 0 ? 2350 : 1950,
      holdMs: 3300,
      getY: () => {
        if (!isStatic()) return st.worksTop + st.svh * stopAt(i);
        const r = cards[i].getBoundingClientRect();
        return clamp(scrollY + r.top + r.height / 2 - innerHeight / 2, 0, st.max);
      },
    });
  });
  list.push({ label: "ABOUT", moveMs: 1850, holdMs: 0, getY: () => clamp(st.aboutTop, 0, st.max) });
  return list;
}

function syncAutoplayUi() {
  const playing = ap.state === "playing";
  root.classList.toggle("is-autoplaying", playing);
  const action = playing ? "autoplayPause" : ap.state === "ended" ? "autoplayReplay" :
    ap.state === "paused" ? "autoplayResume" : "autoplayStart";
  if (autoplayStartBtn) {
    autoplayStartBtn.setAttribute("aria-pressed", String(playing));
    autoplayStartBtn.setAttribute("aria-label", apText(action));
  }
  if (autoplayCloseBtn) autoplayCloseBtn.setAttribute("aria-label", apText("autoplayClose"));
  if (autoplayToggleBtn) {
    autoplayToggleBtn.setAttribute("aria-pressed", String(playing));
    autoplayToggleBtn.setAttribute("aria-label", apText(action));
  }
  if (autoplayDock) {
    autoplayDock.dataset.state = ap.state;
    autoplayDock.setAttribute("aria-hidden", ap.state === "idle" ? "true" : "false");
  }
  if (autoplayStateLabel) {
    const key =
      ap.state === "paused" ? "autoplayPaused" :
      ap.state === "ended" ? "autoplayEnded" : "autoplayStart";
    autoplayStateLabel.textContent = apText(key);
  }
}

function pauseAutoplay(nextState = "paused") {
  if (ap.state === "idle" && nextState === "paused") return;
  cancelAnimationFrame(ap.raf);
  ap.pausedY = scrollY;
  ap.pausedHeight = st.svh;
  ap.state = nextState;
  syncAutoplayUi();
}

// 移动和停留共用播放时钟，暂停保留镜头进度，切换倍速立即生效。
function startOrResumeAutoplay() {
  endJump();
  measure();
  const steps = getAutoplayWaypoints();
  const resume = ap.state === "paused" && Math.abs(scrollY - ap.pausedY) < 3 &&
    ap.stepIdx < steps.length && ap.pausedHeight === st.svh;
  if (!resume) {
    ap.stepIdx = Math.max(0, steps.findIndex((s) => s.getY() > scrollY + 6));
    if (scrollY >= st.aboutTop - 6) {
      window.scrollTo({ top: 0, behavior: "instant" });
      ap.stepIdx = 0;
    }
    ap.fromY = scrollY;
    ap.elapsed = 0;
  }
  ap.state = "playing";
  syncAutoplayUi();
  let lastT = performance.now();
  let previous = -1;
  const tick = (now) => {
    if (ap.state !== "playing") return;
    const step = steps[ap.stepIdx];
    if (previous !== ap.stepIdx && autoplayPosEl && (isStatic() || ap.stepIdx === steps.length - 1 || ap.stepIdx === 0)) {
      autoplayPosEl.textContent = step.label;
    }
    previous = ap.stepIdx;
    const move = reduced ? 0 : step.moveMs;
    // 首次编译着色器或低帧率长任务结束后，保留停留时间，避免跳过整件作品。
    ap.elapsed += clamp(now - lastT, 0, 250) * ap.speed;
    lastT = now;
    // 冷启动时卡片照常入场，粒子出画后再计停留时间。驱动异常也不让播放一直等。
    if (ap.elapsed > move && step.holdMs && now < 6000 && !isStatic() && !root.classList.contains("gl-ready")) {
      ap.elapsed = move;
    }
    const p = move ? smoothStep(0, move, ap.elapsed) : 1;
    const to = step.getY();
    const y = Math.round(ap.fromY + (to - ap.fromY) * p);
    if (Math.abs(y - scrollY) > 0.5) window.scrollTo({ top: y, behavior: "instant" });
    if (ap.elapsed >= move + step.holdMs) {
      if (ap.stepIdx === steps.length - 1) {
        pauseAutoplay("ended");
        return;
      }
      ap.stepIdx++;
      ap.fromY = to;
      ap.elapsed -= move + step.holdMs;
    }
    ap.raf = requestAnimationFrame(tick);
  };
  ap.raf = requestAnimationFrame(tick);
}

function toggleAutoplay() {
  if (ap.state === "playing") pauseAutoplay("paused");
  else startOrResumeAutoplay();
}

if (autoplayStartBtn) autoplayStartBtn.addEventListener("click", toggleAutoplay);
if (autoplayToggleBtn) autoplayToggleBtn.addEventListener("click", toggleAutoplay);
if (autoplayCloseBtn) autoplayCloseBtn.addEventListener("click", () => pauseAutoplay("idle"));
document.querySelectorAll("[data-autoplay-speed]").forEach((btn) => {
  btn.addEventListener("click", () => {
    ap.speed = Number(btn.dataset.autoplaySpeed) === 2 ? 2 : 1;
    document.querySelectorAll("[data-autoplay-speed]").forEach((b) => {
      const on = Number(b.dataset.autoplaySpeed) === ap.speed;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  });
});

// 手动滚轮、触摸、键盘导航或点击页面立即温柔让权给用户
const interruptIfPlaying = (e, allowOverDock = false) => {
  if (ap.state !== "playing") return;
  if (!allowOverDock && e && e.target && e.target.closest && e.target.closest("#autoplayStart, #autoplayDock")) return;
  pauseAutoplay("paused");
};
window.addEventListener("wheel", (e) => interruptIfPlaying(e, true), { passive: true });
window.addEventListener("touchstart", (e) => interruptIfPlaying(e, false), { passive: true });
window.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") interruptIfPlaying(e, false); }, { passive: true });
window.addEventListener("keydown", (e) => {
  if (e.key === " " && e.target.closest("button, a")) return;
  if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End", "Space", " "].includes(e.key)) {
    interruptIfPlaying(e, true);
  }
});

/* ---------------- 操作提示 ---------------- */
// 悬停用非模态浮层，不改变焦点、滚动或播放状态。点按和键盘仍可打开对话框。
let guideAnchor = null;
let dismissGuideTimer = 0;
function hideHint() {
  clearTimeout(dismissGuideTimer);
  if (!guideAnchor) return;
  guideAnchor.removeAttribute("aria-expanded");
  guideAnchor = null;
  guide.hidePopover();
  guide.removeAttribute("popover");
}

function leaveHint() {
  if (!guideAnchor) return;
  clearTimeout(dismissGuideTimer);
  dismissGuideTimer = setTimeout(hideHint, 195);
}

function previewGuide(e) {
  if (e.pointerType !== "mouse" || e.buttons || !guide.showPopover ||
      guide.open || entry || isStatic() || press) return;
  clearTimeout(dismissGuideTimer);
  if (guideAnchor === e.currentTarget) return;
  hideHint();
  guideAnchor = e.currentTarget;
  guideAnchor.setAttribute("aria-expanded", "true");
  guide.popover = "manual";
  // 原生 dialog 弹出时会自动聚焦关闭按钮，悬停预览要保留当前焦点。
  guide.inert = true;
  try { guide.showPopover(); } finally { guide.inert = false; }
  // 优先放在首屏按钮旁、作品标题下。空间不够时只在面板内滚动。
  const rect = guideAnchor.getBoundingClientRect();
  const edge = 10;
  const inWorks = works.contains(guideAnchor);
  const room = (root.clientWidth - st.cardW) * 0.5 - rect.left - edge;
  guide.style.setProperty("--hint-width", inWorks && room >= 280 ? Math.floor(room) + "px" : "100%");
  guide.style.removeProperty("--hint-height");
  guide.scrollTop = 0;
  const width = guide.offsetWidth;
  const right = root.clientWidth - edge - width;
  const height = guide.offsetHeight;
  const below = innerHeight - rect.bottom - edge;
  const above = rect.top - edge;
  let x = rect.left;
  let y;
  if (inWorks || (rect.right > right && rect.left < width + edge)) {
    const down = below >= height || below >= above;
    const limit = Math.floor(down ? below : above);
    guide.style.setProperty("--hint-height", limit + "px");
    y = down ? rect.bottom : rect.top - Math.min(limit, height);
  } else {
    x = rect.right <= right ? rect.right : rect.left - width;
    y = clamp(rect.top - height * 0.28, edge, innerHeight - edge - height);
  }
  guide.style.setProperty("--hint-x", clamp(x, edge, right) + "px");
  guide.style.setProperty("--hint-y", y + "px");
}

function openGuide() {
  if (guide.open || isStatic() || entry) return;
  hideHint();
  if (ap.state === "playing") pauseAutoplay();
  endJump();
  stopGravity(true);
  cancelInspection();
  guide.showModal();
  syncEnginePause();
}

document.querySelectorAll(".guide-toggle").forEach(button => {
  button.addEventListener("pointermove", previewGuide);
  button.addEventListener("pointerleave", leaveHint);
  button.addEventListener("click", openGuide);
});
guide.addEventListener("pointerenter", () => clearTimeout(dismissGuideTimer));
guide.addEventListener("pointerleave", leaveHint);
guide.addEventListener("click", e => {
  if (guideAnchor) {
    if (e.target.closest("button")) hideHint();
  } else if (e.target === guide || e.target.closest("button")) guide.close();
});
guide.addEventListener("close", syncEnginePause);
window.addEventListener("scroll", hideHint, { passive: true });
window.addEventListener("resize", hideHint);
window.addEventListener("blur", hideHint);
document.addEventListener("home:render", hideHint);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" || e.key === "Tab") hideHint();
  if (e.key !== "?" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  if (guide.open) guide.close();
  else openGuide();
});

/* ---------------- 从封面进入原作 ---------------- */

function disarmEntry(shot) {
  clearTimeout(shot.timer);
  shot.end.onfinish = null;
}

function clearEntry() {
  if (!entry) return;
  disarmEntry(entry);
  entry.dispose?.();
  entry.scene.remove();
  entry = null;
  syncEnginePause();
}

function enterWork(e, createWorkEntry) {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest("a.work-card, #heroPreviewLink");
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.origin !== location.origin) return;
  if (entry) return e.preventDefault();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const work = WORKS[link === heroPreviewLink ? heroPreviewIdx : Number(link.dataset.index)];
  if (!work) return;
  const href = link.href;
  let shot;
  try {
    shot = createWorkEntry(link, work.slug, engine?.drawInfall);
  } catch (err) {
    console.warn("[home] 跳过作品转场", err);
  }
  if (!shot) return;
  e.preventDefault();
  endJump();
  stopGravity(true);
  if (ap.state === "playing") pauseAutoplay();

  // 跳转前不预取原作。计时器保证动画意外挂起时，原链接仍可使用。
  const navigate = () => {
    if (entry !== shot || shot.navigating) return;
    disarmEntry(shot);
    shot.navigating = true;
    // 即使由超时保护发起跳转，也让最后一帧盖住首页，直到新文档接手。
    if (shot.end.playState !== "finished") shot.end.finish();
    location.assign(href);
  };
  hideHint();
  entry = shot;
  shot.end.onfinish = navigate;
  shot.timer = setTimeout(navigate, shot.end.effect.getComputedTiming().endTime + 620);
  syncEnginePause();
}

// 动效是可选增强，模块尚未到达或加载失败时保留原生链接。
const entryModule = !reduced && Element.prototype.animate
  ? import("./home3d/entry.js?v=3").then(mod => {
      document.addEventListener("click", e => enterWork(e, mod.createWorkEntry));
      return mod;
    }).catch(err => console.warn("[home] 跳过作品转场", err))
  : null;

function warmEntry() {
  // 首页首帧就绪后再准备黑洞，避免在文档解析阶段启动第二个 WebGL 上下文。
  entryModule?.then(mod => {
    if (!mod || failed) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2;
    const gl = canvas.getContext("webgl2", { alpha: true, depth: false, antialias: false });
    if (gl) mod.prepareBlackHole(gl);
  }).catch(err => console.warn("[home] 入口使用简化引力效果", err));
}

document.addEventListener("keydown", (e) => {
  if (!entry || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") {
    if (entry.navigating) window.stop();
    clearEntry();
  }
  if (["Enter", " ", "Tab", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);
// 离页时浏览器仍可能展示旧文档的合成帧，等从往返缓存恢复后再撤下转场。
window.addEventListener("pagehide", () => {
  if (entry) disarmEntry(entry);
});
window.addEventListener("pageshow", e => {
  if (e.persisted) clearEntry();
});
window.navigation?.addEventListener("navigateerror", () => {
  if (entry?.navigating) clearEntry();
});
if (root.classList.contains("restoring-orbit")) {
  window.addEventListener("pageshow", () => {
    requestAnimationFrame(() => {
      onScrollChange(scrollY);
      root.classList.remove("restoring-orbit");
      start();
    });
  }, { once: true });
}

/* ---------------- 引擎 ---------------- */

function readingAnchor() {
  const y = scrollY;
  if (y < 8) return null;
  if (y < st.worksTop - st.svh * 0.5) return { sec: "hero" };
  if (y < st.aboutTop - st.svh * 0.5) return { sec: "works", i: isStatic() ? Math.max(0, st.staticNearest) : Math.round(st.pos) };
  return { sec: "about" };
}
function handleEngineFailure(err) {
  if (failed) return;
  clearTimeout(startupTimer);
  if (engine?.offscreen && !root.classList.contains("gl-ready")) {
    // 画布已交给工作线程。首帧失败时换回普通画布，保留当前位置与用户选择。
    console.warn("[home] 切换到主线程绘制首帧", err);
    engine.destroy();
    engine = null;
    const canvas = $("#cosmos");
    canvas.replaceWith(canvas.cloneNode(false));
    bootEngine(true);
    return;
  }
  failed = true;
  root.dataset.scene = "static";
  console.warn("[home] WebGL 引擎不可用，已切换为静态版式：", err);
  if (ap.state === "playing") pauseAutoplay();
  stopGravity(true);
  cancelInspection();
  const old = engine;
  engine = null;
  const anchor = readingAnchor();
  root.classList.remove("gl-ready");
  root.classList.add("no-gl", "layout-static");
  hideHint();
  if (guide.open) guide.close();
  cards.forEach(card => card.removeAttribute("aria-keyshortcuts"));
  clearOrbitStyles();
  measure();
  start();
  if (anchor) {
    if (anchor.sec === "hero") window.scrollTo({ top: 0, behavior: "auto" });
    else if (anchor.sec === "works") scrollToWork(anchor.i, false);
    else about.scrollIntoView({ block: "start", behavior: "auto" });
  }
  if (old) {
    try { old.destroy(); } catch (destroyErr) { console.warn("[home] destroy 异常：", destroyErr); }
  }
}

async function bootEngine(forceMain = false) {
  if (root.classList.contains("no-gl")) return;
  const id = ++attempt;
  const current = () => !failed && id === attempt;
  syncEnginePause();
  let instance;
  try {
    const { mountHome3D } = await import("./home3d/mount.js?v=1");
    if (!current()) return;
    instance = await mountHome3D($("#cosmos"), {
      works: WORKS.map(({ slug }) => ({ slug })),
      theme: resolveTheme(root.dataset.theme),
      heroMode: "1b",
      reducedMotion: reduced,
      onDrawing() {
        if (current()) root.dataset.scene = "painting";
      },
      onReady() {
        if (!current() || root.classList.contains("gl-ready")) return;
        clearTimeout(startupTimer);
        root.classList.add("gl-ready");
        delete root.dataset.scene;
        showInspection();
        warmEntry();
      },
      onFail(err) {
        if (current()) handleEngineFailure(err);
      },
    }, forceMain);
  } catch (err) {
    if (current()) handleEngineFailure(err);
    return;
  }
  if (!current()) {
    instance.destroy();
    return;
  }
  engine = instance;
  showInspection();
  engine.setTheme(resolveTheme(root.dataset.theme));
  sendSections();
  engine.setScroll(clamp(scrollY / st.max));
  st.active = -2;
  start();
  syncEnginePause();
}

/* ---------------- 启动 ---------------- */

renderHeroIndex();
syncAutoplayUi();
collect();
measure();
start();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    measure();
    start();
  });
}
window.addEventListener("load", () => {
  measure();
  start();
});
setTimeout(measureChars, 1600);
bootEngine();
