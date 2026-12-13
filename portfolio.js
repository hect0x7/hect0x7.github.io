/* 作品集通用入口。作品按需启用语言与外观，阅读器保留独立的设置。 */
window.Portfolio = (() => {
  const root = document.documentElement;
  const script = document.currentScript;
  const options = (script.dataset.preferences || "").split(" ");
  const defaultTheme = root.dataset.theme || "auto";
  const multilingual = options.includes("language");
  const themed = options.includes("theme");
  const system = matchMedia("(prefers-color-scheme: dark)");
  const languages = {
    zh: { name: "简体中文", code: "中", tag: "zh-CN", label: "语言", theme: "外观", auto: "自动", dark: "夜间", light: "浅色", home: "返回作品集主页" },
    ja: { name: "日本語", code: "日", tag: "ja", label: "言語", theme: "外観", auto: "自動", dark: "ダーク", light: "ライト", home: "ポートフォリオに戻る" },
    en: { name: "English", code: "EN", tag: "en", label: "Language", theme: "Appearance", auto: "Auto", dark: "Dark", light: "Light", home: "Back to the portfolio" },
  };
  const listeners = { lang: new Set(), theme: new Set() };
  const choices = { lang: Object.keys(languages), theme: ["auto", "dark", "light"] };
  function preference(key) {
    let saved;
    try {
      saved = localStorage.getItem(key);
      if (!saved && key === "lang") saved = localStorage.getItem("hanami-language");
    } catch (err) {
      if (err.name !== "SecurityError") throw err;
    }
    if (choices[key].includes(saved)) return saved;
    if (key === "theme") return defaultTheme;
    const browser = navigator.language.split("-")[0].toLowerCase();
    return choices.lang.includes(browser) ? browser : "zh";
  }
  const selection = {
    lang: multilingual ? preference("lang") : "zh",
    theme: themed ? preference("theme") : "auto",
  };
  function resolvedTheme() {
    return selection.theme === "auto" ? (system.matches ? "dark" : "light") : selection.theme;
  }
  if (themed) root.dataset.theme = selection.theme;
  if (multilingual) root.lang = languages[selection.lang].tag;

  const eclipse = `
    <rect width="32" height="32" rx="7.4" fill="var(--space)"/>
    <circle fill="var(--coral)" cx="15.6" cy="16.4" r="12.7"/>
    <circle fill="var(--gold)" cx="17" cy="15" r="11.6"/>
    <circle fill="var(--space)" cx="18.1" cy="13.8" r="10.65"/>
    <g transform="translate(24.2 8.2) scale(0.64)">
      <path fill="var(--star)" d="M0-10C1.5-3 3-1.5 10 0 3 1.5 1.5 3 0 10-1.5 3-3 1.5-10 0-3-1.5-1.5-3 0-10Z"/>
    </g>`;
  if (script.hasAttribute("data-portfolio-icon")) {
    const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <style>:root{--space:#100e18;--coral:#ff624b;--gold:#ffce89;--star:#fff2d7}</style>${eclipse}</svg>`;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.href = "data:image/svg+xml," + encodeURIComponent(favicon);
    document.head.append(icon);
  }
  const mark = `<svg aria-hidden="true" class="portfolio-mark" viewBox="0 0 32 32">${eclipse}</svg>`;

  const symbols = {
    globe: '<circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4.15" ry="9.2"/><path d="M3 12h18"/>',
    auto: '<circle cx="12" cy="12" r="8.8"/><path d="M12 3.2a8.8 8.8 0 0 0 0 17.6Z" fill="currentColor" stroke="none"/>',
    dark: '<path d="M20.9 14.4A9 9 0 0 1 9.6 3.1a9.1 9.1 0 1 0 11.3 11.3Z"/>',
    light: '<circle cx="12" cy="12" r="4.6"/><path d="M12 1.7v2.6m0 15.4v2.6M1.7 12h2.6m15.4 0h2.6M4.7 4.7l1.8 1.8m11 11 1.8 1.8m0-14.6-1.8 1.8m-11 11-1.8 1.8"/>',
  };
  const glyph = (name, cls = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cls}">${symbols[name]}</svg>`;
  function chooser(key) {
    const lang = key === "lang";
    const summary = lang
      ? glyph("globe") + '<span id="languageCode"></span>'
      : choices.theme.map(id => glyph(id, "pref-" + id)).join("");
    const buttons = choices[key].map(id => lang
      ? `<button type="button" data-lang="${id}" lang="${languages[id].tag}">${languages[id].name}</button>`
      : `<button type="button" data-theme-choice="${id}">${glyph(id)}<span></span></button>`);
    return `<details class="${lang ? "languages" : "theme-options"}" name="preferences" data-pref="${key}">
      <summary>${summary}</summary>
      <div class="pref-list" role="group">${buttons.join("")}</div>
    </details>`;
  }

  let controls;
  function sync() {
    const copy = languages[selection.lang];
    for (const link of document.querySelectorAll("[data-portfolio-home]")) {
      link.title = copy.home;
      link.setAttribute("aria-label", copy.home);
    }
    if (!controls) return;
    if (multilingual) controls.querySelector("#languageCode").textContent = copy.code;
    for (const group of controls.querySelectorAll("details")) {
      const lang = group.dataset.pref === "lang";
      const label = lang ? copy.label : copy.theme;
      const summary = group.querySelector("summary");
      const current = lang ? copy.name : copy[selection.theme];
      summary.title = `${label} · ${current}`;
      summary.setAttribute("aria-label", summary.title);
      group.querySelector(".pref-list").setAttribute("aria-label", label);
      for (const button of group.querySelectorAll("button")) {
        const value = lang ? button.dataset.lang : button.dataset.themeChoice;
        button.setAttribute("aria-pressed", String(value === selection[group.dataset.pref]));
        if (!lang) button.querySelector("span").textContent = copy[value];
      }
    }
  }
  function notify(key) {
    for (const callback of listeners[key]) callback(key === "lang" ? selection.lang : resolvedTheme());
  }
  function set(key, value, save) {
    if (!choices[key].includes(value)) return;
    if (save) {
      try { localStorage.setItem(key, value); }
      catch (err) {
        if (err.name !== "SecurityError" && err.name !== "QuotaExceededError") throw err;
      }
    }
    if (selection[key] === value) return;
    selection[key] = value;
    if (key === "lang") root.lang = languages[value].tag;
    else root.dataset.theme = value;
    sync();
    notify(key);
  }
  function close(restore = false) {
    const open = controls.querySelector("details[open]");
    if (!open) return;
    open.open = false;
    if (restore) open.querySelector("summary").focus({ preventScroll: true });
  }
  function restorePreferences() {
    if (multilingual) set("lang", preference("lang"), false);
    if (themed) set("theme", preference("theme"), false);
  }
  function mount() {
    for (const link of document.querySelectorAll("[data-portfolio-brand], [data-portfolio-home]")) {
      if (link.querySelector(".portfolio-mark")) continue;
      const previous = link.querySelector("svg");
      if (previous) previous.outerHTML = mark;
      else link.insertAdjacentHTML("afterbegin", mark);
    }
    controls = document.querySelector(".portfolio-controls");
    if (!controls) return;
    controls.innerHTML = (multilingual ? chooser("lang") : "") + (themed ? chooser("theme") : "");
    sync();
    controls.addEventListener("click", e => {
      const button = e.target.closest("button");
      if (!button) return;
      close(true);
      if (button.dataset.lang) set("lang", button.dataset.lang, true);
      else set("theme", button.dataset.themeChoice, true);
    });
    controls.addEventListener("keydown", e => {
      const group = e.target.closest("details");
      if (!group || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Escape" && group.open) {
        close(true);
        e.stopPropagation();
        return;
      }
      if (["Enter", " ", "ArrowLeft", "ArrowRight"].includes(e.key)) e.stopPropagation();
      if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      group.open = true;
      const buttons = [...group.querySelectorAll("button")];
      const i = buttons.indexOf(e.target);
      const next = e.key === "ArrowDown" ? i + 1 : (i < 0 ? -1 : i - 1);
      buttons[(next + buttons.length) % buttons.length].focus({ preventScroll: true });
    });
    controls.addEventListener("focusout", e => {
      const group = e.target.closest("details");
      if (group && e.relatedTarget && !group.contains(e.relatedTarget)) group.open = false;
    });
    document.addEventListener("pointerdown", e => {
      if (!controls.contains(e.target)) close();
    });
    document.addEventListener("keydown", e => { if (e.key === "?") close(); });
    window.addEventListener("pageshow", e => {
      if (e.persisted) {
        close();
        restorePreferences();
      }
    });
    window.addEventListener("storage", e => {
      if (e.key === "theme" || e.key === "lang" || e.key === null) restorePreferences();
    });
    if (themed) system.addEventListener("change", () => {
      if (selection.theme === "auto") notify("theme");
    });
  }
  document.addEventListener("DOMContentLoaded", mount, { once: true });
  return {
    get lang() { return selection.lang; },
    get theme() { return resolvedTheme(); },
    get mark() { return mark; },
    onLanguage(fn) { listeners.lang.add(fn); fn(selection.lang); },
    onTheme(fn) { listeners.theme.add(fn); fn(resolvedTheme()); },
  };
})();
