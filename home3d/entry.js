// 作品入口只在首页短暂存在。新页面仍由浏览器接管，原作不需要配合转场。
import { enterBlackHole, prepareBlackHole } from "./infall.js?v=1";
export { prepareBlackHole };

const duration = 780;
const glide = "cubic-bezier(.53,.035,.2,1)";

function layer(parent, name) {
  const div = document.createElement("div");
  div.className = "entry-" + name;
  parent.append(div);
  return div;
}

function play(el, frames, length = 1, delay = 0, easing = "linear") {
  return el.animate(frames, {
    duration: duration * length, delay: duration * delay, easing, fill: "both",
  });
}

// 在轨道和卡片各自的透视坐标中展开画框，侧面的作品也从原来的角度起飞。
function sourceFrame(link, shot, frame, w, h) {
  const cover = link.querySelector(".work-cover") || link;
  const item = link.closest(".orbit-item");
  if (item && !document.documentElement.classList.contains("layout-static")) {
    const track = item.parentElement.getBoundingClientRect();
    const offset = new DOMMatrix().translate(
      track.x + (item.offsetWidth - w) / 2, track.y + (item.offsetHeight - h) / 2,
    );
    const pose = offset.multiply(new DOMMatrix(getComputedStyle(item).transform));
    play(shot, { transform: [pose.toString(), "none"] }, .68, 0, glide);
    play(frame, { transform: [getComputedStyle(cover.parentElement).transform, "none"] }, .48, 0, glide);
    return {
      x: (w - cover.clientWidth) / 2, y: (h - item.offsetHeight) / 2 + 1,
      width: cover.clientWidth, height: cover.clientHeight,
    };
  }
  const r = cover.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

// 图像等比移动，取景框独立展开。横向海报在竖屏上也不会被拉伸。
function frameCover(link, scene, img, slug, w, h) {
  const shot = layer(scene, "shot");
  const frame = layer(shot, "frame");
  const { x, y, width, height } = sourceFrame(link, shot, frame, w, h);
  const inset = `inset(${y}px ${w - x - width}px ${h - y - height}px ${x}px round 8px)`;
  play(frame, { clipPath: [inset, "inset(0px 0px 0px 0px round 0px)"] }, .83, 0, glide);
  play(shot, { opacity: [0, 1] }, .045);

  const iw = img.naturalWidth, ih = img.naturalHeight;
  const hover = getComputedStyle(img).transform;
  const scale = Math.max(width / iw, height / ih) * (hover === "none" ? 1 : new DOMMatrix(hover).a);
  const from = [x + (width - iw * scale) / 2, y + (height - ih * scale) / 2, scale];
  const fit = Math.max(w / iw, h / ih);
  let to = [(w - iw * fit) / 2, (h - ih * fit) / 2, fit];

  if (slug === "sakura-momiji-flag") {
    // 与原作的页眉、首图裁切和初始推镜对齐。
    const top = innerWidth > 900 ? 86 : h <= 500 && innerWidth > h ? 70 : 114;
    const s = Math.max(w / iw, (h - top) / ih) * 1.04;
    to = [(w - iw * s) * (innerWidth > 900 ? .5 : .58), (top + h - ih * s) / 2, s];
    scene.style.setProperty("--entry-header", top + "px");
  } else if (slug === "momiji-style-guide") {
    // 红叶手帖的首图是 80% top / cover，首屏最小高度 700px。
    const s = Math.max(fit, 700 / ih);
    to = [(w - iw * s) * .8, 0, s];
  } else if (slug === "jm-view-server") {
    const s = Math.max(w * 2.04 / iw, h * 1.9 / ih);
    to = [w / 2 - iw * s * .527, h / 2 - ih * s * .495, s];
  }

  const film = layer(frame, "film");
  film.style.width = iw + "px";
  film.style.height = ih + "px";
  // 直接取已解码的封面像素。转场不复制带 src 的节点，也不再请求媒体。
  const copyCover = () => {
    const page = document.createElement("canvas");
    page.width = iw;
    page.height = ih;
    page.getContext("2d").drawImage(img, 0, 0);
    film.append(page);
  };
  copyCover();
  const move = ([left, top, s]) => `translate3d(${left}px,${top}px,0) scale(${s})`;
  play(film, { transform: [move(from), move(to)] }, .83, 0, glide);

  if (slug === "sakura-outfit-guide") {
    // 用逆光掠过合照，落到下一页由原作自己选择的服装版本。
    const sun = layer(frame, "sun");
    play(sun, { opacity: [0, .18, .92, .66] }, .46, .54, "ease-in-out");
    play(sun, { transform: ["scale(.5)", "scale(2.5)"] }, .46, .54);
  }
  if (slug === "jm-view-server") {
    // 封面中的双页以书脊为界，沿左右两侧翻开。
    copyCover();
    for (const [i, page] of Array.from(film.children).entries()) {
      const side = i ? 1 : -1;
      page.style.clipPath = i ? "inset(0 0 0 52.7%)" : "inset(0 47.3% 0 0)";
      page.style.transformOrigin = i ? "79% 50%" : "26% 50%";
      play(page, { transform: ["none", `perspective(1140px) rotateY(${side * 86}deg)`] }, .43, .49, "cubic-bezier(.42,0,.76,.56)");
    }
    const seam = layer(frame, "spine");
    play(seam, { opacity: [0, .9, 0] }, .29, .35);
    play(seam, { transform: ["scaleY(.4)", "scaleY(1.4)"] }, .29, .35);
  }
}

// 镜头掠过几层近景。深度、翻滚和离开画面的时刻错开，正中留给封面主体。
function scatter(scene, slug, rect, w, h) {
  const air = layer(scene, "flight");
  const count = w < 640 ? 14 : 24;
  const dx = rect.left + rect.width / 2 - w / 2;
  const dy = rect.top + rect.height / 2 - h / 2;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, u = Math.cos(a), v = Math.sin(a);
    const depth = (i * .37) % 1;
    const delay = .08 + ((i * .59) % 1) * .24;
    const length = .62 + .12 * (1 - depth);
    const leaf = slug === "momiji-style-guide" || (slug === "sakura-momiji-flag" && i % 2);
    const bit = layer(air, leaf ? "leaf" : "petal");
    const transform = [
      `translate3d(${dx * .72 + u * rect.width * .53}px,${dy * .72 + v * rect.height * .65}px,-120px) rotateZ(${a}rad) rotateY(${i * 31}deg) scale(.38)`,
      `translate3d(${u * w * .44}px,${v * h * .48}px,365px) rotateZ(${a + 3.4}rad) rotateY(${i * 31 + 155 + 110 * depth}deg) scale(${1 + depth * 1.6})`,
    ];
    play(bit, { transform }, length, delay, "ease-in");
    play(bit, { opacity: [0, .62 + depth * .35, 1, 0] }, length, delay);
  }
}

export function createWorkEntry(link, slug, drawInfall) {
  const img = link.querySelector("img");
  if (!img?.complete || !img.naturalWidth) return null;
  const rect = img.parentElement.getBoundingClientRect();
  const space = slug === "cosmic-spacetime";
  const w = space ? innerWidth : document.documentElement.clientWidth, h = innerHeight;
  if (!rect.width || rect.bottom <= 0 || rect.top >= h || rect.left >= w || rect.right <= 0) return null;

  const scene = document.createElement("div");
  scene.className = "work-entry";
  scene.dataset.work = slug;
  scene.setAttribute("aria-hidden", "true");
  scene.addEventListener("wheel", e => e.preventDefault(), { passive: false });
  if (space) {
    scene.style.width = w + "px";
    return enterBlackHole(scene, link, rect, drawInfall);
  }
  if (slug === "jm-view-server") {
    let saved;
    try { saved = localStorage.getItem("jmv-theme"); } catch {}
    const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    scene.style.setProperty("--entry-bg", dark ? "#0e0f16" : "#f6f7f9");
  }
  const shade = layer(scene, "shade");
  play(shade, { opacity: [0, 1] }, .44, 0, "ease-in-out");
  frameCover(link, scene, img, slug, w, h);

  const curtain = layer(scene, "curtain");
  const pages = slug === "jm-view-server";
  if (!pages) scatter(scene, slug, rect, w, h);
  const fade = pages ? .22 : .4;
  const end = play(curtain, { opacity: [0, 1] }, fade, 1 - fade, "ease-in-out");
  document.body.append(scene);
  return { scene, end };
}
