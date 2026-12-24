// 作品清单 —— 加新作品只需在这里加一项。
// title / desc / tags 支持三语言，shortTitle 按需提供目录短名。
// updatedOn 为作品最近更新日期（YYYY-MM-DD）。
// cover 是相对路径；每个作品的 index.html 放在 works/<slug>/ 下。
const WORKS = [
  {
    slug: "sakura-momiji-flag",
    shortTitle: { ja: "花と葉の物語", en: "Blossoms & Leaves" },
    updatedOn: "2026-12-21",
    featured: true,
    cover: "works/sakura-momiji-flag/assets/hero-two-seasons.webp",
    title: {
      zh: "花落为素，叶燃成日",
      ja: "花は白となり、葉は日を燃やす",
      en: "Blossoms Fall to White, Leaves Burn into Sun",
    },
    desc: {
      zh: "樱花落白，红叶燃日——关于两个季节与一面旗帜的视觉叙事。",
      ja: "桜は白に、紅葉は太陽に——二つの季節と一面の旗の物語。",
      en: "Blossoms fade to white, leaves burn into sun — two seasons, one flag.",
    },
    tags: {
      zh: ["视觉", "交互", "多语言"],
      ja: ["ビジュアル", "インタラクション", "多言語"],
      en: ["Visual", "Interactive", "Multilingual"],
    },
  },
  {
    slug: "sakura-outfit-guide",
    shortTitle: { ja: "春桜の装い", en: "Spring Style" },
    updatedOn: "2026-10-31",
    cover: "works/sakura-outfit-guide/assets/hero_dual.webp",
    title: {
      zh: "春樱穿搭指南",
      ja: "春桜のスタイルガイド",
      en: "Spring Sakura Style Guide",
    },
    desc: {
      zh: "男士与女士双版本，用视觉化 Lookbook 整理日本春日穿搭。",
      ja: "メンズ・レディース両視点で春の装いをまとめた花見ガイド。",
      en: "Men's and women's spring lookbook for cherry-blossom trips in Japan.",
    },
    tags: {
      zh: ["双版本", "穿搭", "旅行"],
      ja: ["二つのスタイル", "ファッション", "旅行"],
      en: ["Dual Edition", "Style", "Travel"],
    },
  },
  {
    slug: "momiji-style-guide",
    shortTitle: { en: "Autumn Style" },
    updatedOn: "2026-11-25",
    cover: "works/momiji-style-guide/assets/hero-v5.webp",
    title: {
      zh: "紅葉季の穿搭手帖",
      ja: "紅葉のスタイル手帖",
      en: "Autumn Leaves Style Guide",
    },
    desc: {
      zh: "从京都到北海道，按地区、色彩与温度整理的日本红叶穿搭手帖。",
      ja: "京都から北海道まで、地域・色・気温でたどる紅葉スタイル手帖。",
      en: "Autumn travel wardrobe across Japan by region, palette, and climate.",
    },
    tags: {
      zh: ["穿搭", "旅行", "多语言"],
      ja: ["ファッション", "旅行", "多言語"],
      en: ["Style", "Travel", "Multilingual"],
    },
  },
  {
    slug: "jm-view-server",
    shortTitle: { zh: "JM View Server", ja: "JM View Server", en: "JM View Server" },
    updatedOn: "2026-12-24",
    cover: "works/jm-view-server/cover.webp",
    title: {
      zh: "JM View Server 在线预览",
      ja: "JM View Server オンラインプレビュー",
      en: "JM View Server Live Preview",
    },
    desc: {
      zh: "本地漫画书架与双页阅读器在线预览，支持元数据筛选、扫码直连与自动更新面板。",
      ja: "ローカル漫画本棚・見開きビューアーのオンラインプレビュー（メタデータ・QR・更新パネル対応）。",
      en: "Live preview of a local comic server & double-page reader with metadata, LAN QR, and auto-update UI.",
    },
    tags: {
      zh: ["文件管理", "阅读器", "交互原型"],
      ja: ["ファイル管理", "ビューアー", "プロトタイプ"],
      en: ["File Manager", "Reader", "Prototype"],
    },
  },
  {
    slug: "cosmic-spacetime",
    shortTitle: { zh: "时空织物", ja: "時空の織物", en: "Spacetime" },
    updatedOn: "2026-12-21",
    cover: "works/cosmic-spacetime/cover.webp",
    title: {
      zh: "时空织物 · 从大爆炸到光锥",
      ja: "時空の織物 · ビッグバンから光円錐へ",
      en: "Fabric of Spacetime",
    },
    desc: {
      zh: "从大爆炸出发，穿过弯曲时空、引力透镜与黑洞，抵达光锥。",
      ja: "ビッグバンから時空の歪み、重力レンズ、ブラックホールを経て光円錐へ。",
      en: "From the Big Bang through curved space, lensing and black holes to light cones.",
    },
    tags: {
      zh: ["Three.js", "宇宙学", "交互实验"],
      ja: ["Three.js", "宇宙論", "インタラクティブ"],
      en: ["Three.js", "Cosmology", "Interactive"],
    },
  },
  // 下一个作品照这个格式往下加即可。
];

// 页面静态文案的三语言字典。
const I18N = {
  zh: {
    pageTitle: "hect0x7 · 作品集",
    updatedOn: "更新于",
    skip: "跳到作品",
    navWorks: "作品",
    navAbout: "关于",
    eyebrow: "PORTFOLIO / 作品集",
    sunLabel: "赤日奇点",
    heroTitle: "我 Vibe 了<br>一些<em>小作品</em>。",
    heroLead: "从视觉实验到实用工具，这里收集我在闲暇时写下的作品。",
    scroll: "探索作品",
    autoplayStart: "自动播放",
    gravityCue: "拖动星尘",
    sceneLoading: "正在加载星系",
    scenePainting: "正在绘制星尘",
    sceneFallback: "已切换为静态浏览",
    sceneUnavailable: "首页加载失败",
    sceneRetry: "重新加载",
    autoplayPause: "暂停播放",
    autoplayResume: "继续播放",
    autoplayReplay: "重新播放",
    autoplayClose: "关闭自动播放",
    autoplayPaused: "已暂停",
    autoplayEnded: "播放完毕",
    heroIndexTitle: "精选目录 · INDEX",
    worksTitle: "作品",
    worksHint: "滚动或用方向键切换",
    guideTitle: "操作指南",
    guideClose: "关闭操作指南",
    guide: {
      sections: ["首屏", "作品", "关于"],
      topic: "所在区域",
      dismiss: "取消进入作品",
      when: "先用 Tab 选中卡片",
      focus: "选中卡片",
      space: "空格",
      pause: "暂停演示",
      resume: "继续演示",
      hover: ["悬停目录", "预览作品封面"],
      jump: ["点击目录", "定位作品卡片"],
      cover: ["点击封面", "直接进入作品"],
      dust: ["拖动背景", "牵引星尘"],
      play: ["点击播放", "自动浏览作品"],
      open: ["点击卡片", "进入作品"],
      hold: ["长按卡片", "查看完整场景"],
      spin: ["长按后拖动", "旋转视角，松开返回"],
      move: ["滚动", "切换作品"],
      number: ["点击编号", "跳到指定作品"],
      sky: ["点击星空", "点亮星星和倒影"],
      water: ["点击海面", "荡起波纹，点亮星空"],
      shutter: ["长按夜空", "拍出星轨"],
      arc: ["左右拖动", "改变星轨方向和长度"],
      touch: {
        jump: ["轻点目录", "定位作品卡片"],
        cover: ["轻点封面", "直接进入作品"],
        dust: ["横拖背景", "牵引星尘"],
        play: ["轻点播放", "自动浏览作品"],
        open: ["轻点卡片", "进入作品"],
        spin: ["长按后横拖", "旋转视角，松开返回"],
        move: ["上下滑动", "切换作品"],
        number: ["轻点编号", "跳到指定作品"],
        sky: ["轻点星空", "点亮星星和倒影"],
        water: ["轻点海面", "荡起波纹，点亮星空"],
      },
    },
    inspectHint: "拖动旋转 · 松开返回",
    railLabel: "作品导航",
    enterWork: "进入作品",
    featuredWork: "推荐作品",
    featuredBadge: "推荐",
    aboutTitle: "关于",
    metaWorks: "收录作品",
    siteSource: "本站源码",
    toTop: "回到顶部 ↑",
  },
  ja: {
    pageTitle: "hect0x7 · 作品集",
    updatedOn: "更新日",
    skip: "作品へスキップ",
    navWorks: "作品",
    navAbout: "について",
    eyebrow: "PORTFOLIO / 作品集",
    sunLabel: "赤日特異点",
    heroTitle: "Vibeして、<br><em>小さな作品</em>を<br>いくつか作っています。",
    heroLead: "ビジュアル実験から実用ツールまで、暇なときに書いた作品を集めています。",
    scroll: "作品を見る",
    autoplayStart: "自動再生",
    gravityCue: "星屑をドラッグ",
    sceneLoading: "銀河を読み込み中",
    scenePainting: "星屑を描画中",
    sceneFallback: "静止画で表示しています",
    sceneUnavailable: "読み込めませんでした",
    sceneRetry: "再読み込み",
    autoplayPause: "一時停止",
    autoplayResume: "再生を続ける",
    autoplayReplay: "もう一度再生",
    autoplayClose: "自動再生を閉じる",
    autoplayPaused: "一時停止",
    autoplayEnded: "再生完了",
    heroIndexTitle: "収録一覧 · INDEX",
    worksTitle: "作品",
    worksHint: "スクロールか矢印キーで切り替え",
    guideTitle: "操作ガイド",
    guideClose: "操作ガイドを閉じる",
    guide: {
      sections: ["トップ", "作品", "概要"],
      topic: "セクション",
      dismiss: "入場をキャンセル",
      when: "Tab でカードを選択",
      focus: "カードを選択",
      space: "Space",
      pause: "デモを一時停止",
      resume: "デモを再生",
      hover: ["目次にホバー", "表紙をプレビュー"],
      jump: ["目次をクリック", "作品カードへ移動"],
      cover: ["表紙をクリック", "作品を開く"],
      dust: ["背景をドラッグ", "星屑を集める"],
      play: ["再生をクリック", "作品を順に見る"],
      open: ["カードをクリック", "作品を開く"],
      hold: ["カードを長押し", "全景を見る"],
      spin: ["長押しでドラッグ", "視点を変える。離して戻る"],
      move: ["スクロール", "作品を切り替える"],
      number: ["番号をクリック", "指定の作品へ移動"],
      sky: ["星空をクリック", "星と反射を灯す"],
      water: ["海をクリック", "波紋と星の光を見る"],
      shutter: ["星空を長押し", "星の軌跡を描く"],
      arc: ["横にドラッグ", "軌跡の向きと長さを変える"],
      touch: {
        jump: ["目次をタップ", "作品カードへ移動"],
        cover: ["表紙をタップ", "作品を開く"],
        dust: ["背景を横になぞる", "星屑を集める"],
        play: ["再生をタップ", "作品を順に見る"],
        open: ["カードをタップ", "作品を開く"],
        spin: ["長押しで横移動", "視点を変える。離して戻る"],
        move: ["上下スワイプ", "作品を切り替える"],
        number: ["番号をタップ", "指定の作品へ移動"],
        sky: ["星空をタップ", "星と反射を灯す"],
        water: ["海をタップ", "波紋と星の光を見る"],
      },
    },
    inspectHint: "ドラッグで回転 · 離すと戻る",
    railLabel: "作品ナビゲーション",
    enterWork: "作品を開く",
    featuredWork: "おすすめ作品",
    featuredBadge: "おすすめ",
    aboutTitle: "このサイトについて",
    metaWorks: "収録作品",
    siteSource: "ソースコード",
    toTop: "トップへ ↑",
  },
  en: {
    pageTitle: "hect0x7 · Portfolio",
    updatedOn: "Updated on",
    skip: "Skip to works",
    navWorks: "Works",
    navAbout: "About",
    eyebrow: "PORTFOLIO",
    sunLabel: "Crimson Singularity",
    heroTitle: "I vibe-coded <br>a few <em>small works</em>.",
    heroLead: "From visual experiments to handy tools, a collection of things I make in my spare time.",
    scroll: "Explore works",
    autoplayStart: "Autoplay",
    gravityCue: "Drag the stardust",
    sceneLoading: "Loading the galaxy",
    scenePainting: "Rendering stardust",
    sceneFallback: "Showing the static version",
    sceneUnavailable: "Couldn’t load the page",
    sceneRetry: "Reload",
    autoplayPause: "Pause",
    autoplayResume: "Resume",
    autoplayReplay: "Replay",
    autoplayClose: "Close autoplay",
    autoplayPaused: "Paused",
    autoplayEnded: "Finished",
    heroIndexTitle: "SELECTED INDEX",
    worksTitle: "Works",
    worksHint: "Scroll or use the arrow keys",
    guideTitle: "Controls",
    guideClose: "Close controls",
    guide: {
      sections: ["Intro", "Works", "About"],
      topic: "Page section",
      dismiss: "Cancel entry",
      when: "Focus a card with Tab first",
      focus: "Focus a card",
      space: "Space",
      pause: "Pause demo",
      resume: "Play demo",
      hover: ["Hover over a title", "Preview its cover"],
      jump: ["Click a title", "Find its card"],
      cover: ["Click the cover", "Open the work"],
      dust: ["Drag the sky", "Gather stardust"],
      play: ["Click autoplay", "Tour the works"],
      open: ["Click a card", "Open the work"],
      hold: ["Hold a card", "See the full scene"],
      spin: ["Hold and drag", "Rotate. Release to return."],
      move: ["Scroll", "Switch works"],
      number: ["Click a number", "Jump to a work"],
      sky: ["Click the sky", "Light a star and its reflection"],
      water: ["Click the water", "Make ripples and light a star"],
      shutter: ["Hold the sky", "Trace the stars"],
      arc: ["Drag sideways", "Shape the trails"],
      touch: {
        jump: ["Tap a title", "Find its card"],
        cover: ["Tap the cover", "Open the work"],
        dust: ["Drag sideways", "Gather stardust"],
        play: ["Tap autoplay", "Tour the works"],
        open: ["Tap a card", "Open the work"],
        spin: ["Hold and drag", "Rotate. Release to return."],
        move: ["Swipe vertically", "Switch works"],
        number: ["Tap a number", "Jump to a work"],
        sky: ["Tap the sky", "Light a star and its reflection"],
        water: ["Tap the water", "Make ripples and light a star"],
      },
    },
    inspectHint: "Drag to rotate · Release to return",
    railLabel: "Works navigation",
    enterWork: "Open work",
    featuredWork: "Featured work",
    featuredBadge: "Featured",
    aboutTitle: "About",
    metaWorks: "Works",
    siteSource: "Source code",
    toTop: "Back to top ↑",
  },
};

const grid = document.getElementById("workGrid");
const rail = document.getElementById("orbitRail");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function workDateMarkup(date, lang, className) {
  const label = `${I18N[lang].updatedOn} ${date}`;
  const shortDate = date.slice(5).replace("-", ".");
  return `<time class="${className}" datetime="${date}" title="${label}" aria-label="${label}">${shortDate}</time>`;
}

function renderWorks(lang) {
  const dict = I18N[lang];
  grid.innerHTML = WORKS.map((w, i) => `
    <li class="orbit-item" style="--i:${i}">
      <a class="work-card" href="works/${w.slug}/" data-index="${i}">
        <div class="card-body">
          <div class="work-cover">
            <img src="${w.cover}" alt="${w.title[lang]}" loading="lazy" decoding="async">
            ${w.featured ? `
              <span class="work-featured" role="img" aria-label="${dict.featuredWork}" title="${dict.featuredWork}">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M12 2.75l2.77 5.61 6.19.9-4.48 4.36 1.06 6.16L12 16.87l-5.54 2.91 1.06-6.16-4.48-4.36 6.19-.9L12 2.75z"/>
                </svg>
                <span>${dict.featuredBadge}</span>
              </span>` : ""}
          </div>
          <div class="work-meta">
            <div class="work-line"><span class="work-no">${pad2(i + 1)}</span>${workDateMarkup(w.updatedOn, lang, "work-date")}</div>
            <h3>${w.title[lang]}</h3>
            <p>${w.desc[lang]}</p>
            <div class="work-tags">${w.tags[lang].map((t) => `<span>${t}</span>`).join("")}</div>
            <span class="work-enter" aria-hidden="true">
              ${dict.enterWork}<i></i>
            </span>
          </div>
          <span class="card-gloss" aria-hidden="true"></span>
        </div>
      </a>
    </li>
  `).join("");

  if (rail) {
    rail.setAttribute("aria-label", dict.railLabel);
    rail.innerHTML = WORKS.map((w, i) => `
      <button type="button" class="rail-dot" data-index="${i}" aria-label="${pad2(i + 1)} ${w.title[lang]}">
        <span class="rail-no">${pad2(i + 1)}</span><span class="rail-title">${w.title[lang]}</span>
      </button>
    `).join("");
  }

  document.querySelectorAll("[data-works-count]").forEach((el) => {
    el.textContent = pad2(WORKS.length);
  });
}

// 把标题拆成逐字 span（拉丁单词整体不断行），用于遮罩入场与纵深退场动画。
const CJK_CHAR = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff01-\uff60\u3000-\u303f]/;
const CJK_CLOSING = /[、。，．！？：；）」』】〉》ー々]/;

function splitTitle(el) {
  const plain = el.textContent.replace(/\s+/g, " ").trim();
  if (plain) el.setAttribute("aria-label", plain);
  let index = 0;
  const makeChar = (text) => {
    const ch = document.createElement("span");
    ch.className = "ch";
    ch.style.setProperty("--d", index);
    // 伪随机纵深系数，保证每次渲染一致
    ch.style.setProperty("--z", (((index * 7919) % 97) / 97).toFixed(3));
    index += 1;
    ch.textContent = text;
    return ch;
  };
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        child.setAttribute("aria-hidden", "true");
        if (child.tagName !== "BR") walk(child);
        return;
      }
      if (child.nodeType !== Node.TEXT_NODE) return;
      const frag = document.createDocumentFragment();
      const tokens = child.textContent.match(/\s+|[^\s]/gu) || [];
      let word = null;
      tokens.forEach((tok) => {
        if (/^\s+$/.test(tok)) {
          word = null;
          frag.appendChild(document.createTextNode(" "));
          return;
        }
        const isCjk = CJK_CHAR.test(tok);
        // CJK 每个字自成一组（句读并入前一组，避免行首标点）；拉丁字符连续成词
        const attach = word && (CJK_CLOSING.test(tok) || (!isCjk && word.dataset.cjk === "0"));
        if (!attach) {
          word = document.createElement("span");
          word.className = "w";
          word.setAttribute("aria-hidden", "true");
          word.dataset.cjk = isCjk ? "1" : "0";
          frag.appendChild(word);
        }
        word.appendChild(makeChar(tok));
      });
      child.replaceWith(frag);
    });
  };
  walk(el);
  el.style.setProperty("--chars", index);
  el.classList.remove("revealed");
  clearTimeout(splitTitle.timer);
  // 入场遮罩结束后放开 overflow，方便退场时字符飞出
  splitTitle.timer = setTimeout(() => el.classList.add("revealed"), 1300 + index * 38);
}

function applyLang(lang) {
  const dict = I18N[lang] || I18N.zh;
  if (dict.pageTitle) document.title = dict.pageTitle;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] != null) el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    if (dict[key] != null) el.innerHTML = dict[key];
  });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => {
    el.setAttribute("aria-label", dict[el.dataset.i18nLabel]);
  });
  document.querySelectorAll("[data-split]").forEach(splitTitle);

  renderWorks(I18N[lang] ? lang : "zh");
  document.dispatchEvent(new CustomEvent("home:render", { detail: { lang } }));
}

function applyTheme(theme) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#110c0a" : "#faf8f3");
  document.dispatchEvent(new CustomEvent("home:theme", { detail: { theme } }));
}

const toTopButton = document.querySelector(".to-top");
if (toTopButton) {
  toTopButton.addEventListener("click", () => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    const brand = document.querySelector(".brand");
    if (brand) brand.focus({ preventScroll: true });
  });
}

Portfolio.onLanguage(applyLang);
Portfolio.onTheme(applyTheme);
document.getElementById("year").textContent = new Date().getFullYear();
