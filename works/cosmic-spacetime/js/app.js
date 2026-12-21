import { controls, caption } from './locales.js?v=4';
import { createAudioEngine } from './audio.js';
import { createCosmicEngine, supportsMerger } from './engine.js?v=18';

const ACT_META = {
  bigbang: {
    title: '01 · 奇点与宇宙暴胀',
    sub: 'PLANCK SINGULARITY & INFLATION',
    line: '最初只有一点炽热的微光，尚未有时间与空间',
    cue: '按住星空汇聚星尘，松开引爆 · 也可轻触或滚动',
  },
  curvature: {
    title: '02 · 广义相对论 · 时空曲率',
    sub: 'FLAMM PARABOLOID & GRAVITATIONAL WAVES',
    line: '星系物质汇聚成阱，质量在此告诉时空如何弯曲',
    cue: '轻触时空织物投放星体，或点击双星激起引力波涟漪',
  },
  lensing: {
    title: '03 · 引力透镜 · 弯曲星海',
    sub: 'GRAVITATIONAL LENSING & EINSTEIN RINGS',
    line: '透明的引力质量悬浮于星海之间，悄然折弯远方星系的星光',
    cue: '移动指针滑过旋涡星系观测爱因斯坦环，轻触透镜核心坍缩入黑洞',
  },
  blackhole: {
    title: '04 · 黑洞视界 · 史瓦西深渊',
    sub: 'SCHWARZSCHILD EVENT HORIZON',
    line: '当质量突破史瓦西半径，时空彻底塌缩为吞噬光线的深渊',
    cue: '长按激发双极喷流 · 拖动环绕 · 轻触黑洞中央穿越视界',
  },
  lightcone: {
    title: '05 · 因果光锥 · 回归奇点',
    sub: 'MINKOWSKI LIGHT CONE & CAUSALITY',
    line: '越过视界，过去与未来被对称的 45° 光锥清晰划界',
    cue: '轻触双光锥发射因果光脉冲，或轻触底端原点重返宇宙初生',
  },
};

async function boot() {
  const isStatic = document.documentElement.classList.contains('layout-static');

  const els = {
    canvas: document.getElementById('stageCanvas'),
    chapters: document.querySelectorAll('.act-links a'),
    bootCurtain: document.getElementById('bootCurtain'),
    chapterTitle: document.getElementById('chapterTitle'),
    chapterSub: document.getElementById('chapterSub'),
    hoverPartPill: document.getElementById('hoverPartPill'),
    narrativeLine: document.getElementById('narrativeLine'),
    narrativeCue: document.getElementById('narrativeCue'),
    btnAudio: document.getElementById('btnAudio'),
    btnAutoStory: document.getElementById('btnAutoStory'),
    autoStoryLabel: document.getElementById('autoStoryLabel'),
    lab: document.getElementById('sandbox'),
    merger: document.getElementById('btnMerger'),
    mass: document.getElementById('massControl'),
    dial: document.getElementById('massDial'),
    value: document.getElementById('massValue'),
  };
  if (!els.canvas) return;

  const selectedAct = location.hash.slice(1);
  let ready = false;
  let currentLine = '';
  let currentCue = '';
  let lineSwapTimer = null;
  let cueRevealTimer = null;
  let isAutoStory = false;
  let hoverText = '';
  let transitioning = false;
  let mergerPhase = null;

  function syncCue() {
    let cue = mergerPhase ? controls[Portfolio.lang][mergerPhase] : caption(currentCue);
    if (isAutoStory || transitioning) cue = '';
    els.narrativeCue.textContent = cue;
    els.narrativeCue.classList.toggle('is-hidden', !cue);
  }

  function syncLab() {
    const act = document.body.dataset.act;
    const copy = controls[Portfolio.lang];
    els.lab.hidden = isAutoStory || transitioning || !supportsMerger(act);
    els.lab.setAttribute('aria-label', copy.lab);
    els.mass.hidden = act !== 'blackhole';
    els.mass.querySelector('span').textContent = copy.mass;
    els.merger.disabled = !!mergerPhase;
    els.merger.querySelector('span').textContent = mergerPhase ? copy.merging : copy.merge;
    syncCue();
  }

  function applyNarrative(line, cue, { instant = false } = {}) {
    const nextLine = typeof line === 'string' ? line.trim() : '';
    const nextCue = typeof cue === 'string' ? cue.trim() : '';

    const lineChanged = nextLine && nextLine !== currentLine;
    const cueChanged = nextCue !== currentCue;

    if (!lineChanged && !cueChanged) return;

    if (lineChanged && els.narrativeLine) {
      currentLine = nextLine;
      if (lineSwapTimer) window.clearTimeout(lineSwapTimer);
      if (instant) {
        els.narrativeLine.textContent = caption(nextLine);
        els.narrativeLine.classList.remove('is-fading');
      } else {
        els.narrativeLine.classList.add('is-fading');
        lineSwapTimer = window.setTimeout(() => {
          els.narrativeLine.textContent = caption(nextLine);
          els.narrativeLine.classList.remove('is-fading');
        }, 260);
      }
    }

    if (els.narrativeCue && (cueChanged || lineChanged)) {
      currentCue = nextCue;
      if (cueRevealTimer) window.clearTimeout(cueRevealTimer);
      if (!nextCue || instant || mergerPhase) {
        syncCue();
      } else {
        els.narrativeCue.classList.add('is-hidden');
        cueRevealTimer = window.setTimeout(syncCue, lineChanged ? 1200 : 320);
      }
    }
  }

  function syncChapterHeader(actId, worldInfo = null) {
    document.body.dataset.act = actId;
    syncLab();
    if (ready && location.hash !== '#' + actId) history.replaceState(null, '', '#' + actId);
    els.chapters.forEach(link => {
      if (link.hash === '#' + actId) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    const meta = ACT_META[actId] || ACT_META.bigbang;
    if (els.chapterTitle) {
      els.chapterTitle.textContent = caption(worldInfo?.title || meta.title);
    }
    if (els.chapterSub) {
      els.chapterSub.textContent = meta.sub;
    }
  }

  function syncHoverLabel(label) {
    if (!els.hoverPartPill || label === hoverText) return;
    hoverText = label;
    if (label) {
      els.hoverPartPill.textContent = caption(label);
      els.hoverPartPill.classList.add('is-visible');
    } else {
      els.hoverPartPill.classList.remove('is-visible');
    }
  }

  function syncMuteUI(muted) {
    if (!els.btnAudio) return;
    els.btnAudio.classList.toggle('is-muted', !!muted);
    els.btnAudio.setAttribute('aria-pressed', muted ? 'false' : 'true');
  }

  function syncAutoStoryUI(enabled) {
    isAutoStory = !!enabled;
    syncLab();
    if (els.btnAutoStory) {
      els.btnAutoStory.classList.toggle('is-active', isAutoStory);
      els.btnAutoStory.setAttribute('aria-pressed', String(isAutoStory));
    }
    if (els.autoStoryLabel) {
      els.autoStoryLabel.textContent = caption(isAutoStory ? '暂停叙事' : '自动叙事');
      const copy = controls[Portfolio.lang];
      els.btnAutoStory.title = isAutoStory ? copy.pause : copy.play;
    }
  }

  Portfolio.onLanguage(lang => {
    const copy = controls[lang];
    document.title = copy.name + ' — hect0x7';
    document.querySelector('meta[name="description"]').content = copy.description;
    document.querySelector('.boot-label').textContent = copy.boot;
    document.querySelector('.static-fallback').setAttribute('aria-label', copy.fallback);
    document.querySelector('.static-title').textContent = copy.name;
    document.querySelector('.static-desc').textContent = copy.unavailable + ' ' + copy.description;
    document.querySelector('.static-back').textContent = copy.back;
    if (isStatic) return;
    els.canvas.setAttribute('aria-label', copy.canvas);
    document.querySelector('.act-links').setAttribute('aria-label', copy.chapters);
    els.chapters.forEach((el, index) => { el.textContent = copy.links[index]; });
    els.btnAudio.setAttribute('aria-label', copy.sound);
    els.btnAudio.title = copy.sound + ' (M)';
    syncAutoStoryUI(isAutoStory);
    const meta = ACT_META[document.body.dataset.act];
    els.chapterTitle.textContent = caption(meta.title);
    els.narrativeLine.textContent = caption(currentLine || meta.line);
    if (!currentLine) currentCue = meta.cue;
    syncCue();
    els.hoverPartPill.textContent = caption(hoverText);
  });
  if (isStatic) return;

  const audio = createAudioEngine();

  const engine = await createCosmicEngine({
    canvas: els.canvas,
    audio,
    callbacks: {
      onWorldChange(info) {
        syncChapterHeader(info.id, info);
        const meta = ACT_META[info.id];
        if (!info.hasCustomNarrative && meta) {
          applyNarrative(meta.line, meta.cue, { instant: !!info.instant });
        }
      },
      onNarrativeChange(line, cue, opts) {
        applyNarrative(line, cue, opts);
      },
      onHoverLabel(label) {
        syncHoverLabel(label);
      },
      onMuteChange(muted) {
        syncMuteUI(muted);
      },
      onAutoStoryChange(on) {
        syncAutoStoryUI(on);
      },
      onTransitionState(active) {
        transitioning = active;
        syncLab();
      },
      onMerger(phase) {
        mergerPhase = phase;
        syncLab();
      },
    },
  });

  ready = true;
  els.merger.addEventListener('click', engine.triggerMerger);
  els.dial.addEventListener('input', () => {
    const mass = els.dial.valueAsNumber;
    engine.setMass(mass);
    els.value.value = mass.toFixed(2) + '×';
    els.dial.setAttribute('aria-valuetext', els.value.value);
  });
  if (Object.hasOwn(ACT_META, selectedAct) && selectedAct !== 'bigbang') engine.goTo(selectedAct, true);
  els.chapters.forEach(link => {
    link.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (engine.getState().isTransitioning) return;
      audio.unlock();
      const act = link.hash.slice(1);
      if (isAutoStory) engine.setAutoStory(false);
      if (act !== engine.getState().activeId) engine.goTo(act);

    });
  });

  if (els.btnAudio) {
    els.btnAudio.addEventListener('click', () => {
      const muted = audio.toggleMute();
      syncMuteUI(muted);
    });
  }

  if (els.btnAutoStory) {
    els.btnAutoStory.addEventListener('click', () => {
      audio.unlock();
      audio.playClickTone();
      engine.setAutoStory(!isAutoStory);
    });
  }

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (els.bootCurtain) els.bootCurtain.classList.add('is-done');
    });
  });

  window.addEventListener('beforeunload', () => {
    if (lineSwapTimer) window.clearTimeout(lineSwapTimer);
    if (cueRevealTimer) window.clearTimeout(cueRevealTimer);
    engine.dispose();
    audio.dispose();
  });
}

boot().catch((err) => {
  console.error('[cosmic-spacetime] Boot failed:', err);
  document.documentElement.classList.add('layout-static');
  const curtain = document.getElementById('bootCurtain');
  if (curtain) curtain.classList.add('is-done');
});
