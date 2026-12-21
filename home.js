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
const cosmicIndex = WORKS.findIndex(work => work.slug === "cosmic-spacetime");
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
  fitIndexTitles();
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
  const cosmic = items[cosmicIndex];
  const workCard = cosmic && [st.cardW / st.vw, (track.offsetTop - cosmic.offsetHeight * 0.53) / st.svh];
  engine.setSections({ hero: [0, heroEnd], works: [worksA, worksB], about: [aboutA, 1], textBottom, workCard });
}

/* ---------------- 滚动派生 ---------------- */

function onScrollChange(y) {
  const p = clamp(y / st.max);
  root.style.setProperty("--p", p.toFixed(4));
  // hero 段内保持页头透明，镜头穿出后再加底色
  const headerAt = isStatic() ? st.svh * 0.6 : Math.max(8, st.heroH - st.svh * 1.1);
  root.classList.toggle("is-scrolled", y > headerAt);
  if (engine) {
    if (typeof gravityPointer === "number" && about.hasPointerCapture(gravityPointer) &&
        y < st.aboutTop - st.svh * .12) stopGravity(true);
    engine.setScroll(p);
  }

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
  // 太阳系下沿收拢侧卡，让轨道从卡片上方经过。
  const tuck = cosmicIndex < 0 ? 0 : 50 * (1 - smoothStep(0, 1, Math.abs(st.pos - cosmicIndex)));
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
  else press.timer = setTimeout(holdCard, HOLD_MS);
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
  // 关闭指南时只恢复焦点，保留当前的浏览位置。
  if (guide.contains(e.relatedTarget)) return;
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
  const pointer = gravityPointer;
  gravityPointer = null;
  if (typeof pointer === "number" && about.hasPointerCapture(pointer)) about.releasePointerCapture(pointer);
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
  if (about.contains(e.target)) about.setPointerCapture(e.pointerId);
  root.classList.add("holding-gravity");
  engine.holdGravity(...(fromCue ? gravityAim() : norm(e)));
}, { passive: true });

window.addEventListener("pointerup", (e) => {
  if (gravityPointer === e.pointerId) stopGravity(false);
});
window.addEventListener("pointercancel", (e) => {
  if (gravityPointer === e.pointerId) stopGravity(true);
});
about.addEventListener("lostpointercapture", e => {
  if (gravityPointer === e.pointerId) stopGravity(true);
});
window.addEventListener("keydown", e => { if (e.key === "Escape") stopGravity(true); });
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

// 只在目录放不下全名时使用短名。重新排版或字体就绪后再按实际宽度判断。
function fitIndexTitles() {
  if (!heroIndexList) return;
  const titles = Array.from(heroIndexList.querySelectorAll("[data-short]"));
  for (const title of titles) title.textContent = title.dataset.full;
  const clipped = titles.filter(title => title.scrollWidth > title.clientWidth);
  for (const title of clipped) title.textContent = title.dataset.short;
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
      workDateMarkup(w.updatedOn, lang, "hero-index-date");
    const title = btn.querySelector(".hero-index-title");
    title.textContent = workTitle(w, lang);
    if (w.shortTitle?.[lang]) {
      title.dataset.full = title.textContent;
      title.dataset.short = w.shortTitle[lang];
      btn.setAttribute("aria-label", `${String(i + 1).padStart(2, "0")} ${title.textContent} · ${btn.querySelector("time").title}`);
    }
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

/* ---------------- 操作指南 ---------------- */
// 只列出当前设备与画面支持的操作。触屏目录不依赖封面悬停。
function guideActions(zone, { hasCover, canHover }) {
  if (zone === 0) {
    if (canHover) return ["hover", "jump", "cover", "dust"];
    if (hasCover) return ["jump", "cover", "dust", "play"];
    return ["jump", "dust", "play"];
  }
  if (zone === 1) return ["open", "hold", "spin", "move", "number"];
  return ["sky", "water", "shutter", "arc"];
}

function guideContext() {
  const text = I18N[currentLangKey()].guide;
  const touch = matchMedia("(pointer: coarse)").matches;
  const hasCover = heroPreviewLink.getClientRects().length > 0;
  const canHover = hasCover && !touch && matchMedia("(hover: hover)").matches;
  return { text, touch, hasCover, canHover };
}

function guideKeys({ text, touch }) {
  if (touch) return "";
  return `<div class="guide-note">
    <span><kbd>Tab</kbd>${text.focus}</span>
    <span><kbd>Esc</kbd>${text.dismiss}</span>
  </div>`;
}

function guideSceneSwitch(zone, { text }) {
  return `<div class="guide-areas" role="group" aria-label="${text.topic}">` +
    text.sections.map((label, i) => `<button type="button" data-zone="${i}" aria-pressed="${zone === i}">${label}</button>`).join("") +
    `</div>`;
}

function guideZone(trigger) {
  if (trigger) return about.contains(trigger) ? 2 : works.contains(trigger) ? 1 : 0;
  if (scrollY >= st.aboutTop - st.svh * .5) return 2;
  return st.enter > .5 ? 1 : 0;
}

// 鼠标按键和触摸手势各自使用一组通用符号。
function gestureIcon(name, touch) {
  const hold = name === "hold" || name === "shutter";
  const drag = ["spin", "dust", "arc"].includes(name);
  const scroll = name === "move";
  const clock = `<g class="accent"><circle cx="18.3" cy="17.6" r="4.4" class="badge"/><path d="M18.3 15v2.7l1.8 1"/></g>`;
  const across = `<path class="accent" d="M3 5h18M6 2 3 5l3 3m12-6 3 3-3 3"/>`;
  const vertical = `<path class="accent" d="M19.7 4v16M17 6.7 19.7 4l2.7 2.7M17 17.3l2.7 2.7 2.7-2.7"/>`;
  let glyph;
  if (name === "hover") {
    glyph = `<rect x="2" y="3.5" width="19" height="13.5" rx="2.5" stroke-dasharray="2 3"/>
      <path class="accent badge" d="M9 9.5 21 14l-5 2-2.2 5.6Z"/>`;
  } else if (touch) {
    const finger = `<path d="M8.2 14V6.5a1.6 1.6 0 1 1 3.2 0v4l3.9.6c2.8.4 3.9 1.7 3.6 4.8l-.5 4.1q-.2 2-2.4 2h-5q-1.7 0-3.2-1.8l-4.4-5.4c-1.2-1.6.5-3.5 2.1-2.4l2.7 2.3Z"/>`;
    if (drag) glyph = `<g transform="translate(2.4 5.4) scale(.77)">${finger}</g>${across}`;
    else if (scroll) glyph = `<g transform="translate(-1 2.8) scale(.81)">${finger}</g>${vertical}`;
    else glyph = `<path class="accent" d="M4.6 8a5.5 5.5 0 1 1 10.6 0"/>${finger}${hold ? clock : ""}`;
  } else {
    const mouse = `<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 10h14M12 2v8"/>`;
    const left = `<path class="accent solid" d="M6 9a6 6 0 0 1 5.2-6v6Z"/>`;
    if (drag) glyph = `<g transform="translate(3.6 6.5) scale(.7)">${mouse}${left}</g>${across}`;
    else if (scroll) glyph = `<rect x="1.7" y="2.3" width="12.7" height="19.4" rx="6.35"/>
      <path class="accent" stroke-width="2.6" d="M8 6v4"/>${vertical}`;
    else if (hold) glyph = mouse + left + clock;
    else glyph = `<path d="M8 8l13 4.6-5.3 1.8 4.8 5-2.2 2.1-4.9-5-1.8 5Z"/>
      <path class="accent" d="M7 1.5V4M1.5 7H4M3 3l1.6 1.6m7.1-.3L13.4 2.6M2.6 13.4l1.7-1.7"/>`;
  }
  return `<svg class="gesture" aria-hidden="true" viewBox="0 0 24 24">${glyph}</svg>`;
}

// 预览直接复用当前作品的图形语义，所有线条与粒子都由内联 SVG 绘制。
function demoMotif(slug) {
  switch (slug) {
    case "sakura-momiji-flag":
      return `<path d="M-43-26q21 4 43 0t43 0v52q-21-4-43 0t-43 0Z"/>
        <g class="accent"><circle r="14"/><circle r="10"/><circle r="6"/><circle r="2"/></g>`;
    case "sakura-outfit-guide":
      return Array.from({ length: 5 }, (_, i) =>
        `<path class="accent" transform="rotate(${72 * i})" d="M0-2C-22-20-7-35-3-33L0-28l3-5C7-35 22-20 0-2Z"/>`).join("");
    case "momiji-style-guide":
      return `<path class="accent" d="M0-35 7-12 19-24 16-7 32-13 25-2 34-1 18 11 19 17 3 15 0 34-2 15-19 17-18 11-34-1-25-2-32-13-16-7-19-24-7-12Z"/>
        <path d="M-19-6 0 12 19-6M0-21v33"/>`;
    case "jm-view-server":
      return `<path d="M-41-24Q-18-29 0-18 18-29 41-24v48Q18 19 0 29q-18-10-41-5Z M0-18v47"/>
        <path class="accent" d="M-33-14q14-2 26 4m-26 6q14-2 26 4m-26 6q14-2 26 4M8-9q14-7 26-5V7q-12-2-26 5Z"/>`;
    default:
      return `<g transform="rotate(12)">
        <ellipse rx="56" ry="23"/><ellipse rx="39" ry="16"/><ellipse rx="24" ry="10"/>
        <circle class="dot" r="7"/><circle class="dot" cx="-31" cy="-10" r="4"/>
        <circle class="dot" cx="44" cy="14" r="5"/><ellipse class="accent" cx="44" cy="14" rx="10" ry="2.3"/>
      </g>`;
  }
}

function demoIllustration(name, touch) {
  const pointer = (x, y, motion = "tap") => `
    <g transform="translate(${x} ${y})"><g class="demo-pointer ${motion}">
      <circle class="demo-pulse accent" r="10" pathLength="1"/>
      ${touch
        ? '<circle class="demo-pad" r="6"/><circle class="dot" r="2.2"/>'
        : '<path class="demo-arrow" d="M0 0 5 19 9 11 15 18 18 15 11 9 19 5Z"/>'}
    </g></g>`;
  const stars = () => Array.from({ length: 65 }, (_, i) => {
    const x = 8 + (i * 113) % 304;
    const y = 9 + (i * i * 13 + i * 5) % 75;
    return `<circle cx="${x}" cy="${y}" r="${i % 4 === 0 ? 1 : .62}"/>`;
  }).join("");
  const index = ["hover", "jump", "cover"].includes(name) ? heroPreviewIdx : Math.max(0, st.center);
  const motif = demoMotif(WORKS[index].slug);
  const cover = `<rect x="-27" y="-26" width="54" height="31" rx="2"/>
    <g transform="translate(0 -11) scale(.36)" stroke-width="3.2">${motif}</g>
    <path class="faint" d="M-26 15h38m-38 8h25"/>`;
  const picture = `<rect x="-27" y="-26" width="54" height="31" rx="2"/>
    <path class="accent" d="M-27 2l14-14L2 2l9-7L26 5"/><circle cx="13" cy="-16" r="4"/>
    <path class="faint" d="M-26 15h38m-38 8h25"/>`;
  const card = (x, cls) => `<g transform="translate(${x} 46)">
    <g class="${cls}"><rect class="paper" x="-33" y="-32" width="66" height="65" rx="6"/>${cls === "front" || cls === "arriving" ? cover : picture}</g></g>`;
  const rail = `<g class="demo-numbers">
    <text x="132" y="97">01</text><text x="154" y="97">02</text><text x="176" y="97">03</text>
    <path class="demo-index accent" d="M154 101h12"/></g>`;
  const shift = ["move", "number", "play"].includes(name);
  const cards = `<g class="demo-cards${shift ? " shifting" : ""}">
    ${shift ? card(-10, "leaving") : ""}${card(75, "side prev")}${card(160, "front")}${card(245, "side next")}
  </g>`;
  if (name === "hold" || name === "spin") {
    const turn = name === "spin";
    return cards + `<g transform="translate(160 50)"><g class="demo-reveal">
        <g class="demo-motif">${motif}</g>
        ${turn ? '<path class="accent" d="M-40 42h80m-6-5 6 5-6 5m-68-10-6 5 6 5"/>' : ""}
      </g></g>` + pointer(turn ? 223 : 194, 54, turn ? "drag" : "press");
  }
  if (name === "move" || name === "number") {
    const scroll = touch ? pointer(182, 26, "swipe")
      : `<g class="wheel" transform="translate(10)"><rect x="278" y="36" width="19" height="31" rx="9.5"/><path class="accent" d="M287.5 43v6"/></g>`;
    return cards + rail + (name === "move" ? scroll : pointer(160, 89));
  }
  if (name === "open") return cards + pointer(170, 48);
  if (["hover", "jump", "cover"].includes(name)) {
    const titles = Array.from({ length: 4 }, (_, i) =>
      `<path class="${i === 1 ? "accent" : "faint"}" d="M161 ${25 + i * 18}h3m8 0h${[63, 85, 51, 70][i]}"/>`).join("");
    const album = `<g transform="translate(102 53) scale(1.3)"><g class="demo-cover">${cover}</g></g>`;
    const directory = `<g class="demo-directory">${album}${titles}</g>`;
    return directory + (name === "jump" ? card(160, "arriving") : "") +
      (name === "cover" ? pointer(103, 44) : pointer(194, 43, name === "hover" ? "hover" : "tap"));
  }
  if (name === "dust") {
    return `<g class="demo-dust">${stars()}</g>
      <path class="demo-path accent" d="M58 75Q119 83 136 54T229 31" stroke-dasharray="2 5"/>` +
      pointer(229, 31, "sweep");
  }
  if (name === "play") return cards + rail +
    `<g transform="translate(160 47)"><circle class="paper" r="18"/><path class="accent" d="M-5-8 8 0-5 8Z"/></g>` + pointer(166, 49);
  const tracing = name === "shutter" || name === "arc";
  const trails = Array.from({length:8}, (_,i) =>
    `<path class="${i===1||i===5?"accent":"faint"}" d="M${58+i*8} 72Q160 ${-42+i*11} ${262-i*8} 72" stroke-dasharray="${i%3?1:3} ${i%2?4:5}"/>`).join("");
  return `<g class="demo-sky">${stars()}</g><g class="trails">${trails}</g>
    <path class="faint" d="M7 73h306M80 82h150M104 89h101M138 95h59"/>
    <path class="dot spark" d="M177 21l1.5 7.5L186 30l-7.5 1.5L177 39l-1.5-7.5L168 30l7.5-1.5Z"/>
    <g class="wave accent"><ellipse cx="177" cy="82" rx="17" ry="3"/><path d="M166 90h17m-12 4h9"/></g>` +
    pointer(tracing?219:178,name==="water"?81:35,tracing?name==="arc"?"drag":"press":"tap");
}

function guideTheater(names, { text, touch }) {
  const keys = { open: ["Enter"], hold: [text.space], move: ["←", "→"] };
  const rows = names.map(name => {
    const [verb, effect] = touch && text.touch[name] ? text.touch[name] : text[name];
    const labels = !touch && keys[name];
    const title = name === "move" ? "" : ` title="${text.when}"`;
    const hint = labels
      ? `<span class="guide-keys"${title}>${labels.map(k => `<kbd>${k}</kbd>`).join("")}</span>` : "";
    return `<button type="button" class="demo-row" data-example="${name}">
      ${gestureIcon(name, touch)}<strong>${verb}</strong><span class="demo-effect">${effect}</span>${hint}
    </button>`;
  }).join("");
  return `<div class="demo-stage">
    <div class="demo-art" aria-hidden="true"></div>
    <button type="button" class="demo-toggle">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path class="pause" d="M4 2h3v12H4zm5 0h3v12H9z"/><path class="play" d="M3 2l11 6-11 6z"/>
      </svg>
    </button>
  </div><div class="demo-list">${rows}</div>`;
}

function syncDemoToggle(panel) {
  const text = I18N[currentLangKey()].guide;
  const button = panel.querySelector(".demo-toggle");
  button.title = panel.hasAttribute("data-demo-paused") ? text.resume : text.pause;
  button.setAttribute("aria-label", button.title);
}

function playDiagram(panel, name) {
  const art = panel.querySelector(".demo-art");
  const current = panel.querySelector(`[data-example="${name}"]`);
  for (const row of panel.querySelectorAll(".demo-row")) {
    row.setAttribute("aria-pressed", String(row === current));
  }
  art.dataset.motion = name;
  art.classList.remove("is-frozen");
  art.innerHTML = `<svg class="demo-picture" viewBox="0 0 320 104">
    ${demoIllustration(name, guideContext().touch)}
  </svg><span class="demo-clock"></span>`;

  // 计时条和演示同生共灭。切换操作、关闭面板或减少动态效果时不留定时器。
  art.querySelector(".demo-clock").addEventListener("animationend", e => {
    if (!e.currentTarget.isConnected || !panel.getClientRects().length) return;
    const next = current.nextElementSibling || current.parentElement.firstElementChild;
    playDiagram(panel, next.dataset.example);
  }, { once: true });
}

function useDemoButton(panel, button) {
  if (button.hasAttribute("data-example")) {
    playDiagram(panel, button.dataset.example);
    return true;
  }
  if (!button.matches(".demo-toggle")) return false;
  const art = panel.querySelector(".demo-art");
  const paused = panel.toggleAttribute("data-demo-paused");
  if (!paused && !art.classList.contains("is-frozen")) playDiagram(panel, art.dataset.motion);
  art.classList.toggle("is-frozen", paused);
  syncDemoToggle(panel);
  return true;
}

function renderGuide(panel, zone, selection) {
  const context = guideContext();
  const items = guideActions(zone, context);
  const note = zone === 1 ? guideKeys(context) : "";
  panel.dataset.zone = zone;
  panel.scrollTop = 0;
  panel.querySelector(".guide-body").innerHTML =
    guideSceneSwitch(zone, context) + guideTheater(items, context) + note;
  syncDemoToggle(panel);
  playDiagram(panel, items.includes(selection) ? selection : items[0]);
}

function useGuideControl(panel, target) {
  const button = target.closest("button");
  if (!button) return false;
  if (useDemoButton(panel, button)) return true;
  if (!button.hasAttribute("data-zone")) return false;
  const zone = Number(button.dataset.zone);
  const focus = document.activeElement === button;
  renderGuide(panel, zone);
  if (focus) panel.querySelector(`button[data-zone="${zone}"]`).focus({ preventScroll: true });
  return true;
}

guide.style.setProperty("--hold-time", HOLD_MS + "ms");
let guideAnchor = null;
let pinnedAnchor = null;
let dismissGuideTimer = 0;

function keepHint() {
  clearTimeout(dismissGuideTimer);
  document.removeEventListener("pointermove", followHint);
}

function hideHint() {
  keepHint();
  if (!guideAnchor) return;
  guideAnchor.removeAttribute("aria-expanded");
  guideAnchor = null;
  guide.hidePopover();
  guide.removeAttribute("popover");
}

// 允许从问号斜向移到最远的页签，途中不收起指南。
let hintDistance = Infinity;
function followHint(e) {
  const { left, right, top, bottom } = guide.getBoundingClientRect();
  const dx = Math.max(left - e.clientX, e.clientX - right, 0);
  const dy = Math.max(top - e.clientY, e.clientY - bottom, 0);
  const distance = Math.hypot(dx, dy);
  if (distance < hintDistance) {
    hintDistance = distance;
    clearTimeout(dismissGuideTimer);
    dismissGuideTimer = setTimeout(hideHint, 300);
  }
}

function leaveHint(e) {
  if (!guideAnchor) return;
  keepHint();
  dismissGuideTimer = setTimeout(hideHint, 300);
  if (e.currentTarget === guideAnchor) {
    hintDistance = Infinity;
    document.addEventListener("pointermove", followHint, { passive: true });
  }
}

function placeGuide(stable = false) {
  const anchor = guideAnchor || pinnedAnchor;
  if (!anchor) return;
  const previousTop = stable ? guide.getBoundingClientRect().top : null;
  const rect = anchor.getBoundingClientRect();
  const edge = 10;
  const gap = 6;
  if (about.contains(anchor)) {
    if (guide.open) {
      const fit = matchMedia("(hover: hover) and (min-width: 960px)").matches &&
        rect.top >= 0 && rect.bottom <= innerHeight;
      guide.classList.toggle("is-anchored", fit);
      if (!fit) return;
    }
    guide.style.setProperty("--hint-width", "100%");
    guide.style.removeProperty("--hint-height");
    const title = document.createRange();
    title.selectNodeContents($("#aboutTitle"));
    const heading = title.getBoundingClientRect();
    const bottom = innerHeight - guide.offsetHeight - edge;
    const right = root.clientWidth - guide.offsetWidth - edge;
    const below = heading.bottom + gap <= bottom;
    // 署名下方空间不足时，沿着文字右缘打开，避免遮住问号。
    const beside = !below && heading.right + edge <= right;
    const x = beside ? heading.right + edge : heading.left;
    let y = beside ? rect.top : heading.bottom + gap;
    if (!beside && !below) {
      y = rect.bottom + gap;
      guide.style.setProperty("--hint-height", Math.max(120, innerHeight - y - edge) + "px");
    }
    guide.style.setProperty("--hint-x", clamp(x, edge, right) + "px");
    guide.style.setProperty("--hint-y", Math.max(edge, beside ? Math.min(y, bottom) : y) + "px");
    return;
  }
  const inWorks = works.contains(anchor);
  const indexLeft = inWorks ? 0 : $("#heroIndex").getBoundingClientRect().left;
  const cardEdge = (root.clientWidth - st.cardW) * .5 - 2 * edge;
  const room = inWorks
    ? cardEdge - edge
    : indexLeft - rect.right - gap - edge;
  const hasRoom = room >= 248;
  // 桌面上点击固定时保留悬停位置，窄屏继续使用底部面板。
  if (guide.open) {
    const fit = matchMedia("(hover: hover) and (min-width: 960px)").matches &&
      rect.top >= 0 && rect.bottom <= innerHeight && (!inWorks || hasRoom);
    guide.classList.toggle("is-anchored", fit);
    if (!fit) return;
  }
  guide.style.setProperty("--hint-width", hasRoom ? Math.floor(room) + "px" : "100%");
  guide.style.removeProperty("--hint-height");
  const width = guide.offsetWidth;
  const height = guide.offsetHeight;
  const right = root.clientWidth - edge - width;
  const beside = !inWorks && rect.right + gap <= right;
  const below = innerHeight - rect.bottom - edge - gap;
  if (guide.open && (inWorks ? below < height : !beside)) {
    guide.classList.remove("is-anchored");
    return;
  }
  let x = inWorks && hasRoom ? Math.min(rect.left, cardEdge - width) : rect.left;
  let y;
  if (beside) {
    // 优先使用主标题与目录之间的空隙。
    const title = document.createRange();
    title.selectNodeContents(heroTitle);
    const heading = title.getBoundingClientRect();
    const latest = indexLeft - width - edge;
    x = Math.max(rect.right + gap, Math.min(heading.right + edge, latest));
    const ideal = rect.top - height * .48;
    const top = x < heading.right ? Math.max(ideal, heading.bottom + edge) : ideal;
    y = clamp(previousTop ?? top, edge, innerHeight - edge - height);
  } else {
    const above = rect.top - edge - gap;
    const down = below >= height || below >= above;
    const limit = Math.floor(down ? below : above);
    guide.style.setProperty("--hint-height", limit + "px");
    y = down ? rect.bottom + gap : rect.top - gap - Math.min(limit, height);
  }
  guide.style.setProperty("--hint-x", clamp(x, edge, right) + "px");
  guide.style.setProperty("--hint-y", Math.max(edge, y) + "px");
}

// 悬停时使用非模态浮层，保留页面焦点和播放状态。
function previewGuide(e) {
  if (e.pointerType !== "mouse" || e.buttons || !guide.showPopover ||
      guide.open || entry || isStatic() || press) return;
  if (guideAnchor === e.currentTarget) return keepHint();
  hideHint();
  guideAnchor = e.currentTarget;
  guideAnchor.setAttribute("aria-expanded", "true");
  renderGuide(guide, guideZone(guideAnchor));
  guide.popover = "manual";
  guide.inert = true;
  try { guide.showPopover(); } finally { guide.inert = false; }
  guide.scrollTop = 0;
  placeGuide();
}

function openGuide(e) {
  if (guide.open || isStatic() || entry) return;
  const zone = guideZone(e?.currentTarget);
  pinnedAnchor = e?.currentTarget || (zone === 2 ? $(".about .guide-toggle") : zone === 1 ? $(".works-head .guide-toggle") : null);
  hideHint();
  if (ap.state === "playing") pauseAutoplay();
  endJump();
  stopGravity(true);
  cancelInspection();
  renderGuide(guide, zone);
  guide.showModal();
  guide.scrollTop = 0;
  placeGuide();
  syncEnginePause();
}

document.querySelectorAll(".guide-toggle").forEach(button => {
  button.addEventListener("pointerenter", previewGuide);
  button.addEventListener("pointermove", previewGuide);
  button.addEventListener("pointerleave", leaveHint);
  button.addEventListener("click", openGuide);
});
guide.addEventListener("pointerenter", keepHint);
guide.addEventListener("pointerleave", leaveHint);
guide.addEventListener("click", e => {
  if (e.target === guide || e.target.closest(".guide-close")) {
    if (guideAnchor) hideHint();
    else guide.close();
  } else if (useGuideControl(guide, e.target)) {
    placeGuide(true);
  }
});
guide.addEventListener("close", () => {
  if (!guide.open) {
    guide.classList.remove("is-anchored");
    pinnedAnchor = null;
  }
  syncEnginePause();
});
window.addEventListener("scroll", hideHint, { passive: true });
window.addEventListener("resize", () => {
  hideHint();
  if (!guide.open) return;
  const zone = Number(guide.dataset.zone);
  const selected = guide.querySelector("button[data-zone]:focus");
  const action = guide.querySelector(".demo-art")?.dataset.motion;
  const focused = guide.querySelector(".demo-row:focus")?.dataset.example;
  const toggle = guide.querySelector(".demo-toggle:focus");
  renderGuide(guide, zone, action);
  placeGuide();
  if (selected) guide.querySelector(`button[data-zone="${zone}"]`).focus({ preventScroll: true });
  if (focused) guide.querySelector(`[data-example="${focused}"]`)?.focus({ preventScroll: true });
  if (toggle) guide.querySelector(".demo-toggle")?.focus({ preventScroll: true });
});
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
    const { mountHome3D } = await import("./home3d/mount.js?v=4");
    if (!current()) return;
    instance = await mountHome3D($("#cosmos"), {
      works: WORKS.map(({ slug }) => ({ slug })),
      theme: Portfolio.theme,
      heroMode: "1b",
      startAtSea: scrollY >= st.aboutTop - 1,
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
  engine.setTheme(Portfolio.theme);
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
