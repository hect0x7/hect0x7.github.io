const journey = document.querySelector('.journey');
const sticky = document.querySelector('.journey-sticky');
const track = document.querySelector('.track');
const panels = [...document.querySelectorAll('.panel')];
const introVisual = document.querySelector('.intro-visual');
const introOverlay = introVisual.querySelector('figcaption');
const introCopy = document.querySelector('.intro-copy');
const progressRoot = document.querySelector('.progress-items');
const heroMedia = document.querySelector('.hero-media');
const header = document.querySelector('.site-header');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 901px)');
const compactLandscape = matchMedia('(max-width: 900px) and (max-height: 500px) and (orientation: landscape)');
const heroParticleCanvas = document.querySelector('.season-particles--hero');
const journeyParticleCanvas = document.querySelector('.season-particles--journey');
const continuationParticleCanvas = document.querySelector('.season-particles--continuation');
const particleToggle = document.querySelector('.season-dot');
const seasonLedger = document.querySelector('.season-ledger');
const afterglow = document.querySelector('.afterglow');
const flagImage = document.querySelector('.flag-image');
const ledgerHead = document.querySelector('.ledger-head');
const flagFinale = document.querySelector('.flag-finale');
const finaleCoda = document.querySelector('.finale-coda');
const redBand = document.querySelector('.ledger-red');
const autoplayStart = document.querySelector('.autoplay-start');
const headerAutoplay = document.querySelector('.header-autoplay');
const autoplayDock = document.querySelector('.autoplay-dock');
const autoplayToggle = document.querySelector('.autoplay-toggle');
const autoplayStateLabel = document.querySelector('.autoplay-state-label');
const autoplayPosition = document.querySelector('.autoplay-position');
const autoplaySpeedButtons = [...document.querySelectorAll('[data-autoplay-speed]')];
const navLinks = [...document.querySelectorAll('.site-header nav a')];

const transitionVariant = 'frame';
const introLayouts = {
    frame: { width: .56, left: .055, copyLeft: .68, copyWidth: .27 }
};
const introLayout = introLayouts[transitionVariant];
document.body.dataset.transitionVariant = transitionVariant;

let metrics = null;
let ticking = false;
let activeIndex = -1;
let headerScrollY = scrollY;
let currentLanguage = 'zh';
let layoutRefreshTimer = 0;
let layoutRefreshWaypoint = null;
let layoutRefreshGeneration = 0;
let layoutRefreshUserTakeover = false;
let pointerGesture = null;
let suppressAutoplayClick = false;
let manualCodaReveal = false;
let autoplayControlsHidden = false;

const INTRO_PHASE = .09;
const stableViewportUnit = CSS.supports('height', '100svh') ? 'svh' : 'vh';
const autoplay = {
    state: 'idle',
    timeline: [],
    waypointIndex: 0,
    phase: 'move',
    elapsed: 0,
    duration: 0,
    startY: 0,
    targetY: 0,
    holdAfterMove: null,
    lastTimestamp: 0,
    frame: 0,
    pauseY: 0,
    semanticWaypointIndex: 0,
    runGeneration: 0,
    playbackRate: localStorage.getItem('season-autoplay-speed') === '2' ? 2 : 1
};

const clamp = (value, min = 0, max = 1) => Math.min(Math.max(value, min), max);
const easeOut = value => 1 - Math.pow(1 - value, 3);
const easeInOut = value => value < .5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

function createParticleScene(canvas, { count, mode, observe = true, maxDpr = 1.75, targetElement = null, avoidRegions = [], clipStartElement = null, clipEndElement = null }) {
    const context = canvas?.getContext('2d');
    if (!context) return null;

    let width = 0;
    let height = 0;
    let visible = false;
    let frame = 0;
    let lastTime = performance.now();
    let season = mode === 'hero' ? 'hero' : 'concept';
    let seasonProgress = 0;
    let enabled = true;
    let currentAttraction = 0;
    let continuationMix = 0;
    let finaleProgress = 0;
    let finaleActive = false;
    let finaleComplete = false;
    const particles = [];

    function randomParticle(index) {
        const depth = .45 + Math.random() * .85;
        const finaleLeaf = index % 3 === 0;
        let targetX;
        let targetY;
        if (finaleLeaf) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.sqrt(Math.random()) * .155;
            targetX = .5 + Math.cos(angle) * radius;
            targetY = .5 + Math.sin(angle) * radius * 1.58;
        } else {
            do {
                targetX = .04 + Math.random() * .92;
                targetY = .07 + Math.random() * .86;
            } while (Math.pow((targetX - .5) / .19, 2) + Math.pow((targetY - .5) / .3, 2) < 1);
        }
        return {
            index,
            x: Math.random(),
            y: Math.random(),
            size: (8 + Math.random() * 14) * depth,
            speed: (.012 + Math.random() * .018) * depth,
            fall: (.028 + Math.random() * .035) * depth,
            sway: 20 + Math.random() * 46,
            phase: Math.random() * Math.PI * 2,
            spin: (Math.random() - .5) * 1.5,
            angle: Math.random() * Math.PI * 2,
            orbit: 48 + Math.random() * Math.min(innerWidth, innerHeight) * .24,
            tone: Math.random(),
            typeBias: Math.random(),
            finaleLeaf,
            targetX,
            targetY
        };
    }

    function rebuild() {
        const targetCount = typeof count === 'function' ? count() : count;
        particles.length = 0;
        for (let index = 0; index < targetCount; index += 1) particles.push(randomParticle(index));
    }

    function adoptParticles(sourceParticles) {
        const targetCount = typeof count === 'function' ? count() : count;
        particles.length = 0;
        for (let index = 0; index < targetCount; index += 1) {
            const source = sourceParticles[index];
            particles.push(source ? { ...source, index } : randomParticle(index));
        }
    }

    function resize() {
        const bounds = canvas.getBoundingClientRect();
        const dpr = Math.min(devicePixelRatio || 1, maxDpr);
        width = Math.max(1, bounds.width);
        height = Math.max(1, bounds.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        rebuild();
    }

    function drawPetal(particle, x, y, rotation, alpha) {
        const size = particle.size;
        context.save();
        context.translate(x, y);
        context.rotate(rotation);
        context.scale(1, .62 + Math.sin(rotation) * .14);
        context.beginPath();
        context.moveTo(0, -size);
        context.bezierCurveTo(size * .92, -size * .5, size * .72, size * .68, 0, size);
        context.bezierCurveTo(-size * .72, size * .68, -size * .92, -size * .5, 0, -size);
        const lightness = particle.tone > .55 ? '255, 236, 241' : '248, 205, 218';
        context.fillStyle = `rgba(${lightness}, ${alpha})`;
        context.fill();
        context.restore();
    }

    function drawLeaf(particle, x, y, rotation, alpha) {
        const size = particle.size * 1.08;
        context.save();
        context.translate(x, y);
        context.rotate(rotation);
        context.beginPath();
        context.moveTo(0, -size);
        context.lineTo(size * .22, -size * .4);
        context.lineTo(size * .68, -size * .62);
        context.lineTo(size * .52, -size * .12);
        context.lineTo(size, 0);
        context.lineTo(size * .42, size * .22);
        context.lineTo(size * .48, size * .72);
        context.lineTo(0, size * .42);
        context.lineTo(-size * .48, size * .72);
        context.lineTo(-size * .42, size * .22);
        context.lineTo(-size, 0);
        context.lineTo(-size * .52, -size * .12);
        context.lineTo(-size * .68, -size * .62);
        context.lineTo(-size * .22, -size * .4);
        context.closePath();
        const color = particle.tone > .62 ? '224, 82, 55' : particle.tone > .28 ? '181, 40, 44' : '238, 129, 51';
        context.fillStyle = `rgba(${color}, ${alpha})`;
        context.fill();
        context.beginPath();
        context.moveTo(0, size * .2);
        context.lineTo(0, size * .92);
        context.strokeStyle = `rgba(116, 38, 31, ${alpha * .7})`;
        context.lineWidth = 1;
        context.stroke();
        context.restore();
    }

    function leafWeight(particle) {
        if (mode === 'continuation') {
            return particle.finaleLeaf ? 1 : 1 - clamp((continuationMix - particle.typeBias * .42) / .58);
        }
        if (season === 'spring') return 0;
        if (season === 'autumn') return 1;
        // 每颗粒子的换季区间都在转场卡以内，首尾分别是纯樱花和纯红叶。
        if (season === 'turn') return clamp((seasonProgress - particle.typeBias * .84) / .16);
        return particle.typeBias < .5 ? 1 : 0;
    }

    function render(time) {
        frame = 0;
        if (!visible || document.hidden || !enabled) return;
        // 滚动与粒子各有一条 RAF。轮播还没定位时，等 setSeason 在本帧用新位置绘制。
        if (mode === 'journey' && ticking) return;
        const animated = !reducedMotion.matches;
        const delta = animated ? clamp(time - lastTime, 0, 32) / 1000 : 0;
        lastTime = time;
        context.clearRect(0, 0, width, height);

        // 换季跟随画面进度，只有轨迹保留惯性，倒滚时不会拖着上一季的颜色。
        const targetAttraction = season === 'turn' ? easeOut(seasonProgress) * .82
            : season === 'autumn' ? .12 : 0;
        const response = animated ? Math.min(1, delta * 3.6) : 1;
        currentAttraction += (targetAttraction - currentAttraction) * response;
        const targetRect = finaleActive && targetElement ? targetElement.getBoundingClientRect() : null;
        const clipTop = clipStartElement ? clamp(clipStartElement.getBoundingClientRect().top, 0, height) : 0;
        const clipBottom = clipEndElement ? clamp(clipEndElement.getBoundingClientRect().bottom, 0, height) : height;
        if (finaleActive) finaleProgress = Math.min(1, finaleProgress + delta * .68);
        const finaleEase = easeOut(finaleProgress);
        const mergeAlpha = 1 - clamp((finaleProgress - .82) / .18);
        context.save();
        context.beginPath();
        context.rect(0, clipTop, width, Math.max(0, clipBottom - clipTop));
        context.clip();
        particles.forEach(particle => {
            particle.x += particle.speed * delta;
            particle.y += particle.fall * delta;
            particle.angle += particle.spin * delta;
            if (particle.x > 1.08) particle.x = -.08;
            if (particle.y > 1.1) particle.y = -.1;

            const leafAmount = leafWeight(particle);
            const sway = Math.sin(time * .00055 + particle.phase) * particle.sway;
            let x = particle.x * width + sway;
            let y = particle.y * height;

            if (targetRect) {
                const targetX = targetRect.left + particle.targetX * targetRect.width;
                const targetY = targetRect.top + particle.targetY * targetRect.height;
                x += (targetX - x) * finaleEase;
                y += (targetY - y) * finaleEase;
            }

            if (leafAmount > 0 && currentAttraction > 0) {
                const orbitAngle = particle.phase + time * .00008;
                const attraction = currentAttraction * leafAmount;
                const radius = particle.orbit * (1 - attraction * .72);
                const targetX = width * .54 + Math.cos(orbitAngle) * radius;
                const targetY = height * .48 + Math.sin(orbitAngle) * radius * .72;
                x += (targetX - x) * attraction;
                y += (targetY - y) * attraction;
            }

            const edgeFade = clamp(Math.min(y / 70, (height - y) / 70));
            const overlapsIntroSubject = season === 'concept' && avoidRegions.some(rect =>
                x > rect.left * width - particle.size && x < rect.right * width + particle.size &&
                y > rect.top * height - particle.size && y < rect.bottom * height + particle.size);
            const alpha = overlapsIntroSubject ? 0 : clamp(.34 + particle.size / 42, .38, .82) * edgeFade * mergeAlpha;
            // 每颗粒子先淡出再换形，任意时刻只有一种轮廓。
            const phase = 2 * leafAmount - 1;
            if (alpha <= 0 || phase === 0) return;
            if (phase > 0) drawLeaf(particle, x, y, particle.angle, alpha * easeOut(phase));
            else drawPetal(particle, x, y, particle.angle, alpha * easeOut(-phase) * .96);
        });
        context.restore();

        if (finaleActive && finaleProgress >= 1) {
            finaleComplete = true;
            context.clearRect(0, 0, width, height);
            return;
        }
        if (animated) frame = requestAnimationFrame(render);
    }

    function setVisible(nextVisible) {
        visible = nextVisible;
        if (visible && enabled && !frame && !finaleComplete) {
            lastTime = performance.now();
            frame = requestAnimationFrame(render);
        } else if (!visible && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
            context.clearRect(0, 0, width, height);
        }
    }

    function syncAnimationPreference() {
        if ((document.hidden || !enabled) && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
            context.clearRect(0, 0, width, height);
        } else if (!document.hidden && enabled && visible) {
            if (frame) cancelAnimationFrame(frame);
            lastTime = performance.now();
            frame = requestAnimationFrame(render);
        }
    }

    resize();
    if (observe) {
        const observer = new IntersectionObserver(entries => setVisible(entries[0]?.isIntersecting), { threshold: .02 });
        observer.observe(canvas);
    }
    document.addEventListener('visibilitychange', syncAnimationPreference);
    reducedMotion.addEventListener('change', syncAnimationPreference);
    return {
        resize,
        setVisible,
        snapshotParticles() {
            return particles.map(particle => ({ ...particle }));
        },
        adoptParticles,
        setContinuationMix(progress) {
            continuationMix = clamp(progress);
        },
        setFinale(nextActive) {
            if (nextActive && !finaleActive && !finaleComplete) {
                finaleActive = true;
                finaleProgress = 0;
                syncAnimationPreference();
            } else if (!nextActive && (finaleActive || finaleComplete)) {
                finaleActive = false;
                finaleComplete = false;
                finaleProgress = 0;
                if (visible && enabled) syncAnimationPreference();
            }
        },
        setEnabled(nextEnabled, keepFrame=false) {
            enabled = nextEnabled;
            if (!enabled) {
                if (frame) cancelAnimationFrame(frame);
                frame = 0;
                if (!keepFrame) context.clearRect(0, 0, width, height);
            } else syncAnimationPreference();
        },
        setSeason(nextSeason, progress = 0) {
            const changed = season !== nextSeason;
            season = nextSeason;
            seasonProgress = clamp(progress);
            // 快速跳转要在本帧清除旧轮廓。减少动态效果时没有常驻动画循环。
            if (visible && enabled && !document.hidden && (!frame || changed || reducedMotion.matches)) {
                if (frame) cancelAnimationFrame(frame);
                render(performance.now());
            }
        }
    };
}

const heroParticles = createParticleScene(heroParticleCanvas, {
    count: () => desktop.matches ? 40 : 18,
    mode: 'hero'
});
const journeyParticles = createParticleScene(journeyParticleCanvas, {
    count: () => desktop.matches ? 72 : 24,
    mode: 'journey',
    avoidRegions: [
        { left: .08, right: .39, top: .43, bottom: 1 },
        { left: .63, right: .94, top: .43, bottom: 1 }
    ]
});
const continuationParticles = createParticleScene(continuationParticleCanvas, {
    count: () => desktop.matches ? 72 : 24,
    mode: 'continuation',
    observe: false,
    maxDpr: 1.25,
    targetElement: flagImage,
    clipStartElement: seasonLedger,
    clipEndElement: afterglow
});

function setParticlesEnabled(enabled) {
    particleToggle?.setAttribute('aria-pressed', String(enabled));
    heroParticles?.setEnabled(enabled);
    journeyParticles?.setEnabled(enabled);
    continuationParticles?.setEnabled(enabled);
    localStorage.setItem('season-particles-enabled', String(enabled));
}

// A world change is already covered by the previous frame in the dialog.
// Settle the underlying card now so Escape can use its real image rect.
document.addEventListener('world-select', event => {
    const index = panels.indexOf(event.detail.panel);
    if (index < 0) return;
    measure();
    window.scrollTo({top:scrollYForPanel(index), behavior:'instant'});
    update();
});

document.addEventListener('world-visibility', event => {
    const { open } = event.detail;
    // Stop momentum without centering a partially visible card under the transition.
    if (open) {
        pauseAutoplay();
        cancelPendingLayoutRebase();
        window.scrollTo({top:scrollY, behavior:'instant'});
    } else measure();
    const animate = !open && particleToggle.getAttribute('aria-pressed') === 'true';
    for (const layer of [heroParticles, journeyParticles, continuationParticles]) layer?.setEnabled(animate,open);
});

let continuationAdopted = false;

particleToggle?.addEventListener('click', () => {
    setParticlesEnabled(particleToggle.getAttribute('aria-pressed') !== 'true');
});
setParticlesEnabled(localStorage.getItem('season-particles-enabled') !== 'false');

function buildProgress() {
    progressRoot.innerHTML = panels.map((_, index) => `
        <button type="button" class="progress-item" aria-label="第 ${index + 1} 幕" data-index="${index}">
            <span class="progress-number">${index + 1}</span>
            <span class="progress-line"><i class="progress-fill"></i></span>
        </button>`).join('');
    progressRoot.querySelectorAll('.progress-item').forEach(item => {
        item.addEventListener('click', () => {
            pauseAutoplay();
            scrollToPanel(Number(item.dataset.index));
        });
    });
}

function scrollYForRaw(raw) {
    if (!metrics) return journey.offsetTop;
    return metrics.start + clamp(raw) * metrics.distance;
}

function introTargetMetrics() {
    const w = metrics.viewportWidth;
    const h = metrics.viewportHeight;
    const portrait = !desktop.matches && !compactLandscape.matches;
    const below = portrait;
    const settledVisual = document.querySelector('.panel:not(.panel-intro) .panel-visual');
    const settledWidth = settledVisual?.offsetWidth || 0;
    const settledHeight = settledVisual?.offsetHeight || 0;
    const settledRect = settledVisual?.getBoundingClientRect();
    const settledCenter = settledRect ? settledRect.top + settledRect.height / 2 : 0;
    const settledCopy = document.querySelector('.panel:not(.panel-intro) .panel-copy');
    const settledCopyRect = settledCopy?.getBoundingClientRect();
    const settledCopyHeight = settledCopyRect?.height || settledCopy?.offsetHeight || 0;
    const settledVisualWidth = settledWidth
        ? settledWidth + (desktop.matches ? 40 : 0)
        : 0;
    const widthBase = settledVisualWidth || w * (portrait ? .9 : compactLandscape.matches ? .51 : introLayout.width);
    const baseLeft = w * (portrait ? .05 : compactLandscape.matches ? .04 : introLayout.left);
    const copyWidth = portrait
        ? w * .9
        : compactLandscape.matches
            ? w * .34
            : w * introLayout.copyWidth;
    const gridGap = Math.min(76, Math.max(38, w * .04));
    // Center the actual intro group. Using the fallback 620px text width here
    // leaves an artificial empty rail on the right when the copy is narrower.
    const centeredLeft = (w - widthBase - gridGap - copyWidth) / 2;
    const left = portrait || compactLandscape.matches || !settledWidth
        ? baseLeft
        : Math.max(baseLeft, centeredLeft);
    const copyLeft = portrait
        ? w * .05
        : compactLandscape.matches
            ? w * .61
            : settledWidth
                ? left + widthBase + gridGap
                : w * introLayout.copyLeft;
    introCopy.style.width = `${copyWidth}px`;
    introCopy.style.maxWidth = `${copyWidth}px`;
    // The settled cards include a place-meta row below the body copy. Keep the
    // intro copy column at that same visual height so its heading does not sit
    // lower simply because the first card has no metadata row.
    introCopy.style.minHeight = !below && settledCopyHeight
        ? `${settledCopyHeight}px`
        : '';
    const introBody = introCopy.querySelector(':scope > p:not(.panel-kicker)');
    if (introBody) introBody.style.maxWidth = `${Math.min(560, copyWidth)}px`;
    introCopy.style.left = `${copyLeft}px`;
    const copyHeight = introCopy.offsetHeight;
    const gap = portrait ? 26 : 32;
    const safeTop = portrait ? 76 : 70;
    const safeBottom = portrait ? 98 : 120;
    const available = Math.max(140, h - safeTop - safeBottom);
    // Keep the settled card height for a stable handoff, with a small desktop
    // width bias that lets the first composition breathe into the left rail.
    const maxHeight = below ? Math.max(90, available - copyHeight - gap) : h * .72;
    const width = settledVisualWidth || Math.min(widthBase, maxHeight * 16 / 9);
    const height = settledHeight ? settledHeight : width * 9 / 16;
    const contentHeight = below ? height + gap + copyHeight : Math.max(height, copyHeight);
    const top = safeTop + Math.max(0, (available - contentHeight) / 2);
    const center = below
        ? top + height / 2
        : settledCenter || (h - safeBottom + safeTop) / 2;
    return { width, height, left, center, below, copyLeft, copyHeight,
        copyTop: below
            ? top + height + gap
            : center - copyHeight / 2,
        copyRight: copyLeft + introCopy.offsetWidth };
}

function renderIntro(progress) {
    const target = introTargetMetrics();
    // Finish the image first, then let the last part of the scroll breathe for reading.
    const p = clamp(progress);
    const morphValue = reducedMotion.matches ? (progress > .03 ? 1 : 0) : easeOut(clamp(p / .84));
    const morph = morphValue > .98 ? 1 : morphValue;
    // Cover during the handoff, then switch to contain once the card frame has settled.
    introVisual.classList.toggle('is-settled', morph > .72);
    const h = metrics.viewportHeight;
    const width = innerWidth + (target.width - innerWidth) * morph;
    const height = h + (target.height - h) * morph;
    const left = target.left * morph;
    const center = h / 2 + (target.center - h / 2) * morph;
    introVisual.style.width = `${width}px`;
    introVisual.style.height = `${height}px`;
    introVisual.style.left = `${left}px`;
    introVisual.style.top = `${center}px`;
    introCopy.style.top = `${target.copyTop}px`;

    let clearance;
    if (target.below) clearance = target.copyTop - center - height / 2;
    else clearance = target.copyLeft - left - width;
    // Let the copy appear only after a real breathing gap opens beside the image.
    // This prevents the moving frame from ever painting over the headline.
    // Reveal once the frame has a real reading gap, then finish the copy fade
    // before the image reaches its settled card geometry.
    const reveal = clamp((clearance + 24) / 60) * clamp((morph - .22) / .22);
    sticky.style.setProperty('--intro-morph', morph.toFixed(4));
    introVisual.style.setProperty('--intro-title-opacity', String(1 - clamp(morph * 2.6)));
    introOverlay.style.transform = `translateY(${-morph * 22}px)`;
    introCopy.style.setProperty('--intro-copy-reveal', reveal.toFixed(4));
    introCopy.style.setProperty('--intro-copy-clip', `${(1 - reveal) * 100}%`);
    introCopy.style.opacity = String(reveal);
    introCopy.style.transform = `translate3d(0, ${(1 - reveal) * 20}px, 0)`;
}

function scrollYForPanel(index) {
    if (!metrics || index === 0) return scrollYForRaw(0);
    const centeredTranslate = metrics.panelCenters[index] - innerWidth / 2;
    const translateProgress = clamp(centeredTranslate / Math.max(metrics.maxTranslate, 1));
    return scrollYForRaw(INTRO_PHASE + translateProgress * (1 - INTRO_PHASE));
}

function scrollToPanel(index) {
    if (!metrics) {
        panels[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    const top = scrollYForPanel(index);
    scrollTo({ top, behavior: 'smooth' });
}

// Use the same coordinates as update(): one viewport for the opening morph,
// then one CSS pixel of track travel per pixel of horizontal input.
function journeyPosition() {
    const raw = clamp((scrollY - metrics.start) / metrics.distance);
    return raw < INTRO_PHASE
        ? innerWidth * (raw / INTRO_PHASE - 1)
        : metrics.maxTranslate * (raw - INTRO_PHASE) / (1 - INTRO_PHASE);
}

function dragJourney(position) {
    const raw = position < 0
        ? INTRO_PHASE * (1 + position / innerWidth)
        : INTRO_PHASE + (1 - INTRO_PHASE) * position / Math.max(metrics.maxTranslate, 1);
    window.scrollTo({ top: scrollYForRaw(raw), behavior: 'instant' });
}

function inJourney() {
    return metrics && !document.documentElement.classList.contains('roaming') &&
        scrollY >= metrics.start - innerHeight * .15 && scrollY <= metrics.start + metrics.distance + 1;
}

let swipe;
sticky.addEventListener('touchstart', event => {
    swipe = null;
    if (!inJourney() || event.touches.length !== 1) return;
    const { clientX:x, clientY:y } = event.touches[0];
    if (x < 18 || x > innerWidth - 18) return;
    swipe = { x, y, index: activeIndex, start: journeyPosition(), time: event.timeStamp, dx: 0 };
}, { passive: true });
sticky.addEventListener('touchmove', event => {
    if (!swipe) return;
    if (!inJourney() || event.touches.length !== 1) {
        swipe = null;
        return;
    }
    const dx = event.touches[0].clientX - swipe.x;
    const dy = event.touches[0].clientY - swipe.y;
    if (!swipe.horizontal) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
            swipe = null;
            return;
        }
        swipe.horizontal = true;
        pauseAutoplay();
    }
    if (event.cancelable) event.preventDefault();
    swipe.dx = dx;
    dragJourney(swipe.start - dx);
}, { passive: false });
sticky.addEventListener('touchcancel', () => { swipe = null; });
sticky.addEventListener('touchend', event => {
    const gesture = swipe;
    swipe = null;
    if (!gesture?.horizontal || !inJourney()) return;
    const { dx, time, index } = gesture;
    const speed = Math.abs(dx) / Math.max(1, event.timeStamp - time);
    const advance = Math.abs(dx) >= Math.min(88, innerWidth * .2) || (Math.abs(dx) >= 24 && speed > .35);
    scrollToPanel(clamp(index - (advance ? Math.sign(dx) : 0), 0, panels.length - 1));
}, { passive: true });
sticky.addEventListener('wheel', event => {
    if (event.ctrlKey || !inJourney() || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    if (event.cancelable) event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerWidth : 1;
    dragJourney(journeyPosition() + event.deltaX * unit);
}, { passive: false });

function panelStateForTranslate(translateProgress) {
    const centers = metrics.panelCenters;
    const viewportCenter = metrics.maxTranslate * translateProgress + innerWidth / 2;
    let index = centers.length - 1;

    for (let panelIndex = 0; panelIndex < centers.length - 1; panelIndex += 1) {
        const boundary = (centers[panelIndex] + centers[panelIndex + 1]) / 2;
        if (viewportCenter < boundary) {
            index = panelIndex;
            break;
        }
    }

    const previousBoundary = index === 0
        ? centers[0] - (centers[1] - centers[0]) / 2
        : (centers[index - 1] + centers[index]) / 2;
    const nextBoundary = index === centers.length - 1
        ? centers.at(-1) + (centers.at(-1) - centers.at(-2)) / 2
        : (centers[index] + centers[index + 1]) / 2;

    return {
        index,
        localProgress: clamp((viewportCenter - previousBoundary) / Math.max(nextBoundary - previousBoundary, 1))
    };
}

function measure() {
    // Keep the same point in a landscape when resizing or rotating a device.
    // The old scroll offset alone is meaningless once svh and panel gaps change.
    const resizing = metrics && (metrics.viewportWidth !== innerWidth || metrics.viewportHeight !== sticky.offsetHeight);
    const anchor = resizing && metrics.landscapeAnchor;
    journey.style.height = `${panels.length * 100 + 80}${stableViewportUnit}`;
    const firstPanel = panels[0];
    const lastPanel = panels.at(-1);
    const lastInner = lastPanel.querySelector('.panel-inner');
    const finalLeft = Math.max(desktop.matches ? 32 : 18, (innerWidth - lastInner.offsetWidth) / 2);
    const maxTranslate = lastPanel.offsetLeft - finalLeft;
    const layoutHeight = sticky.offsetHeight || innerHeight;

    metrics = {
        start: journey.offsetTop,
        distance: journey.offsetHeight - layoutHeight,
        maxTranslate: Math.max(0, maxTranslate - firstPanel.offsetLeft),
        viewportWidth: innerWidth,
        viewportHeight: layoutHeight,
        trackWidth: track.scrollWidth,
        panelCenters: panels.map(panel => panel.offsetLeft + panel.offsetWidth / 2)
    };
    if (anchor && layoutRefreshWaypoint === null && autoplay.state !== 'playing') {
        const center = metrics.panelCenters[anchor.index] - innerWidth / 2;
        const progress = (center + anchor.offset * innerWidth) / metrics.maxTranslate;
        const top = scrollYForRaw(INTRO_PHASE + progress * (1 - INTRO_PHASE));
        window.scrollTo({ top, behavior: 'instant' });
    }
    update();
}

function setActive(index, localProgress) {
    const season = index === 0 ? 'concept' : index <= 6 ? 'spring' : index === 7 ? 'turn' : 'autumn';
    if (activeIndex !== index) {
        activeIndex = index;
        panels.forEach((panel, panelIndex) => panel.classList.toggle('is-active', panelIndex === index));
        [...progressRoot.children].forEach((item, itemIndex) => item.classList.toggle('active', itemIndex === index));
        sticky.dataset.season = season;
    }
    journeyParticles?.setSeason(season, localProgress);
    document.querySelectorAll('.progress-fill').forEach((item, itemIndex) => {
        const progress = itemIndex === index ? clamp(localProgress) : 0;
        item.style.clipPath = `inset(0 ${(1 - progress) * 100}% 0 0)`;
    });
}

function update() {
    ticking = false;
    const currentScrollY = scrollY;
    const navTargets = [0, journey.offsetTop, seasonLedger.offsetTop, afterglow.offsetTop];
    let navIndex = navTargets.length - 1;
    for (let index = 0; index < navTargets.length - 1; index += 1) {
        if (currentScrollY < navTargets[index + 1] - innerHeight * .28) {
            navIndex = index;
            break;
        }
    }
    navLinks.forEach((link, index) => {
        const active = index === navIndex;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    });
    autoplayDock?.classList.toggle('is-continuation', navIndex >= 2);
    updateHeaderAutoplayVisibility();
    const heroProgress = clamp(currentScrollY / Math.max(innerHeight, 1), 0, 1.15);
    if (heroMedia && !reducedMotion.matches) {
        heroMedia.style.transform = `translate3d(0, ${heroProgress * 72}px, 0) scale(${1.04 + heroProgress * .04})`;
    }

    const continuationStart = seasonLedger.offsetTop;
    const continuationEnd = afterglow.offsetTop + afterglow.offsetHeight;
    const ledgerRect = seasonLedger.getBoundingClientRect();
    const continuationVisible = currentScrollY + innerHeight > continuationStart && currentScrollY < continuationEnd;
    if (currentScrollY + innerHeight <= continuationStart) continuationAdopted = false;
    if (continuationVisible && !continuationAdopted) {
        continuationParticles?.adoptParticles(journeyParticles?.snapshotParticles() || []);
        continuationAdopted = true;
    }
    const continuationMix = clamp((innerHeight - ledgerRect.top) / Math.max(innerHeight * .7, 1));
    continuationParticles?.setContinuationMix(continuationMix);
    continuationParticles?.setVisible(continuationVisible);
    const flagRect = flagImage.getBoundingClientRect();
    const flagVisibleHeight = Math.max(0, Math.min(flagRect.bottom, innerHeight) - Math.max(flagRect.top, 0));
    const flagVisibleRatio = flagVisibleHeight / Math.max(1, Math.min(flagRect.height, innerHeight));
    const flagFullyVisible = continuationVisible && flagVisibleRatio >= .82;
    if (flagFullyVisible) continuationParticles?.setFinale(true);
    if (flagRect.top >= innerHeight) continuationParticles?.setFinale(false);
    const codaBounds = finaleCoda.getBoundingClientRect();
    if (canRevealFinaleCodaManually() && codaBounds.bottom > header.offsetHeight && codaBounds.top < innerHeight) {
        finaleCoda.classList.add('visible');
    }

    if (!metrics) {
        header.classList.remove('header-hidden');
        return;
    }

    const raw = clamp((currentScrollY - metrics.start) / metrics.distance);
    let translateProgress = 0;

    if (raw < INTRO_PHASE) {
        renderIntro(raw / INTRO_PHASE);
    } else {
        const target = introTargetMetrics();
        introVisual.style.width = `${target.width}px`;
        introVisual.style.height = `${target.height}px`;
        introVisual.style.left = `${target.left}px`;
        introVisual.style.top = `${target.center}px`;
        introCopy.style.top = `${target.copyTop}px`;
        introVisual.classList.add('is-settled');
        introVisual.style.setProperty('--intro-morph', '1');
        sticky.style.setProperty('--intro-morph', '1');
        introVisual.style.setProperty('--intro-title-opacity', '0');
        introOverlay.style.transform = 'none';
        introCopy.style.opacity = '1';
        introCopy.style.setProperty('--intro-copy-reveal', '1');
        introCopy.style.setProperty('--intro-copy-clip', '0%');
        translateProgress = clamp((raw - INTRO_PHASE) / (1 - INTRO_PHASE));
        // Once the horizontal story advances, let the intro copy leave with
        // its frame instead of leaving a sliver of text at the viewport edge.
        const introTrackFade = clamp((translateProgress - .005) / .035);
        introCopy.style.opacity = String(1 - introTrackFade);
        introCopy.style.transform = 'none';
    }

    track.style.transform = `translate3d(${-metrics.maxTranslate * translateProgress}px, 0, 0)`;
    metrics.landscapeAnchor = null;
    if (raw < INTRO_PHASE) {
        setActive(0, raw / INTRO_PHASE * .5);
    } else {
        const panelState = panelStateForTranslate(translateProgress);
        setActive(panelState.index, panelState.localProgress);
        if (panels[panelState.index].querySelector('[data-landscape]')) {
            const center = metrics.panelCenters[panelState.index] - innerWidth / 2;
            metrics.landscapeAnchor = {
                index: panelState.index,
                offset: (translateProgress * metrics.maxTranslate - center) / innerWidth
            };
        }
    }
}

function requestUpdate() {
    if (metrics && (
        metrics.viewportWidth !== innerWidth ||
        metrics.viewportHeight !== sticky.offsetHeight ||
        metrics.trackWidth !== track.scrollWidth
    )) measure();

    const currentScrollY = scrollY;
    if (metrics) {
        const journeyExit = journey.offsetTop + journey.offsetHeight - header.offsetHeight;
        const insideJourney = currentScrollY > 24 && currentScrollY < journeyExit;
        const delta = currentScrollY - headerScrollY;
        if (!insideJourney) header.classList.remove('header-hidden');
        else if (delta > 2) header.classList.add('header-hidden');
        else if (delta < -2) header.classList.remove('header-hidden');
    } else header.classList.remove('header-hidden');
    headerScrollY = currentScrollY;
    updateHeaderAutoplayVisibility();

    if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
    }
}

function elementScrollTarget(element, alignment = .5) {
    const bounds = element.getBoundingClientRect();
    const documentTop = scrollY + bounds.top;
    const visibleHeight = Math.min(bounds.height, innerHeight * .82);
    return clamp(documentTop - (innerHeight - visibleHeight) * alignment, 0, document.documentElement.scrollHeight - innerHeight);
}

function autoplaySafeViewport() {
    const headerSpace = header.offsetHeight + (desktop.matches ? 22 : 14);
    const dockSpace = (autoplayDock?.offsetHeight || 56) + (desktop.matches ? 48 : 34);
    return {
        top: Math.min(headerSpace, innerHeight * .32),
        bottom: Math.max(innerHeight * .58, innerHeight - dockSpace)
    };
}

function elementDocumentBounds(element) {
    const bounds = element.getBoundingClientRect();
    const top = scrollY + bounds.top;
    return { top, bottom: top + bounds.height, height: bounds.height };
}

function verticalFlowTargets(element) {
    const bounds = elementDocumentBounds(element);
    const safe = autoplaySafeViewport();
    const maxScroll = document.documentElement.scrollHeight - innerHeight;
    let start = clamp(bounds.top - safe.top, 0, maxScroll);
    let end = clamp(bounds.bottom - safe.bottom, 0, maxScroll);

    if (end - start < 90) {
        const center = elementScrollTarget(element, .5);
        const drift = Math.min(150, Math.max(90, bounds.height * .22));
        start = clamp(center - drift / 2, 0, maxScroll);
        end = clamp(center + drift / 2, start, maxScroll);
    }
    return { start, end };
}

function flowDuration(distance) {
    const durationAtReadingSpeed = distance / Math.max(innerHeight * .18, 1) * 1000;
    return Math.max(durationAtReadingSpeed, 4200);
}

function finaleLandingTarget() {
    return elementScrollTarget(desktop.matches ? flagFinale : flagImage, desktop.matches ? .5 : .42);
}

function finaleCodaTarget() {
    const safe = autoplaySafeViewport();
    const bounds = elementDocumentBounds(finaleCoda);
    const safeHeight = safe.bottom - safe.top;
    const visibleTop = safe.top + Math.max(0, (safeHeight - bounds.height) / 2);
    return clamp(bounds.top - visibleTop, 0, document.documentElement.scrollHeight - innerHeight);
}

function resetFinaleCoda() {
    finaleCoda.classList.remove('visible');
}

function revealFinaleCoda() {
    finaleCoda.classList.add('visible');
}

function canRevealFinaleCodaManually() {
    return manualCodaReveal || autoplay.state === 'idle' || autoplay.state === 'disabled' || autoplay.state === 'ended';
}

function buildAutoplayTimeline() {
    const heroWaypoint = {
        kind: 'panel',
        panelIndex: 0,
        getY: () => 0,
        move: 1,
        hold: 2400
    };
    const panelWaypoints = panels.map((_, index) => ({
        kind: 'panel',
        panelIndex: index,
        getY: () => scrollYForPanel(index),
        move: index === 0 ? 1300 : 1200,
        hold: index === 0 ? 1700 : index === 7 ? 4600 : 3400
    }));

    panelWaypoints.splice(1, 0, {
        kind: 'panel',
        panelIndex: 0,
        getY: () => scrollYForRaw(INTRO_PHASE),
        move: 1500,
        hold: 3500
    });

    return [
        heroWaypoint,
        ...panelWaypoints,
        { kind: 'ledger', labelKey: 'autoplayLedger', getY: () => elementScrollTarget(ledgerHead, .45), move: 1500, hold: 3800 },
        { kind: 'flow', labelKey: 'autoplayLedger', getY: () => verticalFlowTargets(redBand).end, move: flowDuration, hold: 0, easing: value => value },
        { kind: 'finale', labelKey: 'autoplayFinale', getY: finaleLandingTarget, move: distance => clamp(1700 + distance * .65, 1800, 4200), hold: 700 },
        { kind: 'finale', labelKey: 'autoplayFinale', getY: finaleCodaTarget, move: 1100, hold: 4200, onEnter: revealFinaleCoda }
    ];
}

function autoplayDictionary() {
    return { ...zh, ...(translations[currentLanguage] || {}) };
}

function updateHeaderAutoplayVisibility() {
    if (!headerAutoplay || !autoplayStart) return;
    const bounds = autoplayStart.getBoundingClientRect();
    const heroButtonVisible = !autoplayStart.hidden &&
        bounds.bottom > header.offsetHeight &&
        bounds.top < innerHeight;
    const restoreInHeader = autoplayControlsHidden && !header.classList.contains('header-hidden');
    const hidden = !restoreInHeader && (autoplay.state !== 'idle' || heroButtonVisible);
    headerAutoplay.classList.toggle('is-hidden', hidden);
    headerAutoplay.toggleAttribute('inert', hidden);
    headerAutoplay.setAttribute('aria-hidden', String(hidden));
}

function updateAutoplayUI(dictionary = null) {
    if (!autoplayDock || !autoplayToggle) return;
    dictionary = dictionary || autoplayDictionary();
    const dockUnavailable = autoplay.state === 'idle' || autoplay.state === 'disabled';
    updateHeaderAutoplayVisibility();
    autoplayDock.hidden = dockUnavailable;
    autoplayDock.toggleAttribute('inert', dockUnavailable || autoplayControlsHidden);
    autoplayDock.dataset.state = autoplay.state;
    autoplayDock.setAttribute('aria-hidden', String(dockUnavailable || autoplayControlsHidden));
    const playing = autoplay.state === 'playing';
    autoplayToggle.dataset.mode = playing ? 'pause' : 'play';
    autoplayToggle.setAttribute('aria-pressed', String(playing));
    const actionLabel = autoplay.state === 'ended' ? dictionary.autoplayReplayAria : playing ? dictionary.autoplayPauseAria : dictionary.autoplayResumeAria;
    autoplayToggle.setAttribute('aria-label', actionLabel);
    autoplayToggle.setAttribute('title', actionLabel);
    const stateLabel = autoplay.state === 'ended'
        ? dictionary.autoplayEnded
        : autoplay.state === 'stopped' ? dictionary.autoplayStopped
        : autoplay.state === 'paused' ? dictionary.autoplayPaused : dictionary.autoplayPlaying;
    if (autoplayStateLabel.textContent !== stateLabel) autoplayStateLabel.textContent = stateLabel;

    const waypoint = autoplay.timeline[autoplay.waypointIndex];
    if (waypoint?.kind === 'panel') {
        const displayIndex = Math.min(panels.length, waypoint.panelIndex + 1);
        autoplayPosition.textContent = `${String(displayIndex).padStart(2, '0')} / ${panels.length}`;
    } else if (waypoint) {
        autoplayPosition.textContent = dictionary[waypoint.labelKey] || dictionary.autoplayFinale;
    }
}

function setAutoplaySpeed(rate) {
    autoplay.playbackRate = rate === 2 ? 2 : 1;
    autoplaySpeedButtons.forEach(button => {
        button.setAttribute('aria-pressed', String(Number(button.dataset.autoplaySpeed) === autoplay.playbackRate));
    });
    localStorage.setItem('season-autoplay-speed', String(autoplay.playbackRate));
}

function setAutoplayControlsHidden(hidden) {
    autoplayControlsHidden = Boolean(hidden);
    document.documentElement.classList.toggle('autoplay-controls-hidden', autoplayControlsHidden);
    updateAutoplayUI();
}

function toggleAutoplayControls() {
    if (!['playing', 'paused', 'stopped', 'ended'].includes(autoplay.state)) return;
    setAutoplayControlsHidden(!autoplayControlsHidden);
}

function cycleAutoplaySpeed() {
    if (autoplay.state === 'disabled') return;
    if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.autoplay-speed')) {
        document.activeElement.blur();
    }
    if (autoplay.state === 'idle' || autoplay.state === 'stopped' || autoplay.state === 'ended') {
        setAutoplaySpeed(1);
        startAutoplay({ replay: autoplay.state === 'ended' });
    } else if (autoplay.playbackRate === 1) {
        setAutoplaySpeed(2);
        if (autoplay.state === 'paused') startAutoplay();
    } else {
        stopAutoplay();
    }
}

function enterAutoplayWaypoint(index, fromCurrentPosition = true) {
    const waypoint = autoplay.timeline[index];
    if (!waypoint) {
        finishAutoplay();
        return;
    }
    autoplay.waypointIndex = index;
    autoplay.semanticWaypointIndex = index;
    autoplay.phase = 'move';
    autoplay.elapsed = 0;
    autoplay.startY = fromCurrentPosition ? scrollY : autoplay.timeline[Math.max(0, index - 1)]?.getY() || scrollY;
    waypoint.onEnter?.();
    autoplay.targetY = waypoint.getY();
    const distance = Math.abs(autoplay.targetY - autoplay.startY);
    autoplay.duration = typeof waypoint.move === 'function' ? waypoint.move(distance) : waypoint.move;
    autoplay.holdAfterMove = waypoint.hold;
    updateAutoplayUI();
}

function autoplayFrame(timestamp, generation) {
    if (autoplay.state !== 'playing' || generation !== autoplay.runGeneration) return;
    if (!autoplay.lastTimestamp) autoplay.lastTimestamp = timestamp;
    const delta = Math.min(48, timestamp - autoplay.lastTimestamp);
    autoplay.lastTimestamp = timestamp;
    autoplay.elapsed += delta * autoplay.playbackRate;
    const waypoint = autoplay.timeline[autoplay.waypointIndex];
    if (!waypoint) {
        finishAutoplay();
        return;
    }

    if (autoplay.phase === 'move') {
        const progress = clamp(autoplay.elapsed / Math.max(1, autoplay.duration));
        const easing = waypoint.easing || easeInOut;
        window.scrollTo(0, autoplay.startY + (autoplay.targetY - autoplay.startY) * easing(progress));
        if (progress >= 1) {
            autoplay.phase = 'hold';
            autoplay.elapsed = 0;
            autoplay.duration = autoplay.holdAfterMove;
        }
    } else if (autoplay.elapsed >= autoplay.duration) {
        enterAutoplayWaypoint(autoplay.waypointIndex + 1);
    }

    if (autoplay.state === 'playing' && generation === autoplay.runGeneration) {
        autoplay.frame = requestAnimationFrame(nextTimestamp => autoplayFrame(nextTimestamp, generation));
    }
}

function findForwardAutoplayWaypoint() {
    if (!autoplay.timeline.length) return 0;
    const forwardIndex = autoplay.timeline.findIndex(waypoint => waypoint.getY() >= scrollY - 8);
    return forwardIndex < 0 ? autoplay.timeline.length - 1 : forwardIndex;
}

function startAutoplay({ replay = false } = {}) {
    if (reducedMotion.matches) return;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    const generation = ++autoplay.runGeneration;
    const previousState = autoplay.state;
    setAutoplayControlsHidden(false);
    manualCodaReveal = false;
    if (!autoplay.timeline.length || replay || previousState === 'ended') autoplay.timeline = buildAutoplayTimeline();
    autoplay.state = 'playing';
    autoplay.lastTimestamp = 0;
    document.documentElement.classList.add('autoplay-driving');
    autoplayStart.hidden = true;
    if (replay || previousState === 'ended') {
        resetFinaleCoda();
        const previousScrollBehavior = document.documentElement.style.scrollBehavior;
        const previousBodyScrollBehavior = document.body.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = 'auto';
        document.body.style.scrollBehavior = 'auto';
        document.documentElement.getBoundingClientRect();
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        document.documentElement.style.scrollBehavior = previousScrollBehavior;
        document.body.style.scrollBehavior = previousBodyScrollBehavior;
        update();
        enterAutoplayWaypoint(0);
    } else if (['paused', 'stopped'].includes(previousState) && Math.abs(scrollY - autoplay.pauseY) <= 8) {
        updateAutoplayUI();
    } else {
        enterAutoplayWaypoint(findForwardAutoplayWaypoint());
    }
    autoplay.frame = requestAnimationFrame(timestamp => autoplayFrame(timestamp, generation));
}

function pauseAutoplay() {
    if (autoplay.state !== 'playing') return;
    autoplay.runGeneration += 1;
    autoplay.state = 'paused';
    autoplay.pauseY = scrollY;
    autoplay.lastTimestamp = 0;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    autoplay.frame = 0;
    document.documentElement.classList.remove('autoplay-driving');
    updateAutoplayUI();
}

function stopAutoplay() {
    if (!['playing', 'paused'].includes(autoplay.state)) return;
    autoplay.runGeneration += 1;
    autoplay.state = 'stopped';
    autoplay.pauseY = scrollY;
    autoplay.lastTimestamp = 0;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    autoplay.frame = 0;
    document.documentElement.classList.remove('autoplay-driving');
    updateAutoplayUI();
}

function finishAutoplay() {
    autoplay.runGeneration += 1;
    autoplay.state = 'ended';
    autoplay.lastTimestamp = 0;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    autoplay.frame = 0;
    document.documentElement.classList.remove('autoplay-driving');
    header.classList.remove('header-hidden');
    updateAutoplayUI();
}

function closeAutoplay() {
    autoplay.runGeneration += 1;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    autoplay.frame = 0;
    autoplay.state = 'idle';
    autoplay.lastTimestamp = 0;
    autoplay.pauseY = scrollY;
    manualCodaReveal = true;
    autoplayStart.hidden = false;
    setAutoplayControlsHidden(false);
    cancelPendingLayoutRebase();
    document.documentElement.classList.remove('autoplay-driving');
    header.classList.remove('header-hidden');
    updateAutoplayUI();
}

function disableAutoplay() {
    autoplay.runGeneration += 1;
    if (autoplay.frame) cancelAnimationFrame(autoplay.frame);
    autoplay.frame = 0;
    autoplay.state = 'disabled';
    setAutoplayControlsHidden(false);
    document.documentElement.classList.remove('autoplay-driving');
    autoplayStart.hidden = true;
    updateAutoplayUI();
}

function toggleAutoplay() {
    if (autoplay.state === 'playing') pauseAutoplay();
    else startAutoplay({ replay: autoplay.state === 'ended' });
}

function isAutoplayControl(target) {
    return target instanceof Element && Boolean(target.closest('[data-autoplay-control]'));
}

function handleUserInterruption(event) {
    if (isAutoplayControl(event.target)) return;
    manualCodaReveal = true;
    cancelPendingLayoutRebase();
    pauseAutoplay();
}

function cancelPendingLayoutRebase() {
    if (!layoutRefreshTimer && layoutRefreshWaypoint === null) return;
    layoutRefreshUserTakeover = true;
    layoutRefreshWaypoint = null;
}

autoplayStart?.addEventListener('click', () => startAutoplay({ replay: true }));
headerAutoplay?.addEventListener('click', () => {
    if (autoplayControlsHidden) setAutoplayControlsHidden(false);
    else startAutoplay();
});
autoplayToggle?.addEventListener('click', event => {
    if (suppressAutoplayClick) {
        suppressAutoplayClick = false;
        event.preventDefault();
        return;
    }
    toggleAutoplay();
});
autoplaySpeedButtons.forEach(button => button.addEventListener('click', event => {
    if (suppressAutoplayClick) {
        suppressAutoplayClick = false;
        event.preventDefault();
        return;
    }
    setAutoplaySpeed(Number(button.dataset.autoplaySpeed));
}));
addEventListener('wheel', () => {
    manualCodaReveal = true;
    cancelPendingLayoutRebase();
    pauseAutoplay();
}, { passive: true });
addEventListener('touchstart', handleUserInterruption, { passive: true });
addEventListener('touchmove', () => {
    manualCodaReveal = true;
    cancelPendingLayoutRebase();
    pauseAutoplay();
}, { passive: true });
addEventListener('pointerdown', event => {
    pointerGesture = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startedOnControl: isAutoplayControl(event.target)
    };
    if (event.pointerType === 'touch' || pointerGesture.startedOnControl) return;
    handleUserInterruption(event);
}, { passive: true });
addEventListener('pointermove', event => {
    if (!pointerGesture || pointerGesture.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - pointerGesture.x, event.clientY - pointerGesture.y) < 10) return;
    const shouldInterrupt = autoplay.state === 'playing' || layoutRefreshTimer || layoutRefreshWaypoint !== null;
    if (!shouldInterrupt) return;
    suppressAutoplayClick = pointerGesture.startedOnControl;
    cancelPendingLayoutRebase();
    pauseAutoplay();
}, { passive: true });
const endPointerGesture = event => {
    if (pointerGesture?.id !== event.pointerId) return;
    pointerGesture = null;
    if (suppressAutoplayClick) {
        setTimeout(() => {
            suppressAutoplayClick = false;
        }, 0);
    }
};
addEventListener('pointerup', endPointerGesture, { passive: true });
addEventListener('pointercancel', endPointerGesture, { passive: true });
addEventListener('keydown', event => {
    if (document.querySelector('.world[open]')) return;
    const target = event.target;
    const isTyping = target instanceof HTMLElement && (
        target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    );
    if (!isTyping && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const shortcut = event.key.toLowerCase();
        if (shortcut === 'h') {
            event.preventDefault();
            toggleAutoplayControls();
            return;
        }
        if (shortcut === 'g') {
            event.preventDefault();
            cycleAutoplaySpeed();
            return;
        }
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return;
    if (event.key === ' ' && isAutoplayControl(event.target)) return;
    manualCodaReveal = true;
    cancelPendingLayoutRebase();
    pauseAutoplay();
});
document.addEventListener('click', event => {
    if (!isAutoplayControl(event.target)) {
        manualCodaReveal = true;
        pauseAutoplay();
    }
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAutoplay();
});

buildProgress();
setAutoplaySpeed(autoplay.playbackRate);
addEventListener('scroll', requestUpdate, { passive: true });
function refreshLayout() {
    layoutRefreshTimer = 0;
    const waypointIndex = layoutRefreshWaypoint;
    layoutRefreshWaypoint = null;
    layoutRefreshUserTakeover = false;

    heroParticles?.resize();
    journeyParticles?.resize();
    continuationParticles?.resize();
    measure();

    if (waypointIndex === null || !autoplay.timeline.length) return;
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, autoplay.timeline[waypointIndex].getY());
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    update();
    enterAutoplayWaypoint(waypointIndex);
    autoplay.pauseY = scrollY;
}

function scheduleLayoutRefresh() {
    const widthChanged = !metrics || metrics.viewportWidth !== innerWidth;
    const stableHeightChanged = !metrics || metrics.viewportHeight !== sticky.offsetHeight;
    const trackChanged = !metrics || metrics.trackWidth !== track.scrollWidth;
    if (!widthChanged && !stableHeightChanged && !trackChanged && !layoutRefreshTimer) return;

    if (!document.documentElement.classList.contains('roaming') &&
        !layoutRefreshUserTakeover && layoutRefreshWaypoint === null && autoplay.timeline.length && (
        autoplay.state === 'playing' ||
        (autoplay.state === 'paused' && Math.abs(scrollY - autoplay.pauseY) <= 8)
    )) {
        layoutRefreshWaypoint = autoplay.semanticWaypointIndex;
    }
    pauseAutoplay();
    clearTimeout(layoutRefreshTimer);
    if (metrics?.landscapeAnchor && layoutRefreshWaypoint === null) measure();
    const generation = ++layoutRefreshGeneration;
    layoutRefreshTimer = setTimeout(() => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            if (generation === layoutRefreshGeneration) refreshLayout();
        }));
    }, 120);
}

addEventListener('resize', scheduleLayoutRefresh);
desktop.addEventListener('change', scheduleLayoutRefresh);
compactLandscape.addEventListener('change', scheduleLayoutRefresh);
addEventListener('load', measure);
reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) disableAutoplay();
    else {
        autoplay.state = 'idle';
        autoplayStart.hidden = false;
        updateAutoplayUI();
    }
});

const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        if (entry.target === finaleCoda && !canRevealFinaleCodaManually() && !finaleCoda.classList.contains('visible')) return;
        entry.target.classList.add('visible');
    });
}, { threshold: .08 });
document.querySelectorAll('.reveal').forEach(element => revealObserver.observe(element));

const zh = {
    explore: '进入 3D 开放世界',
    exploreHint: '直达 3D 漫游',
    siteTitle: '一面旗，两个季节',
    siteTagline: '樱花的白，红叶的红',
    particleToggle: '切换季节粒子效果',
    autoplayStart: '自动播放', autoplayStartAria: '自动播放完整叙事', autoplayHeader: '自动播放', autoplayHeaderAria: '从当前位置自动播放', sceneAria: '第 {n} 幕',
    autoplayPlaying: '正在自动播放', autoplayPaused: '自动播放已暂停', autoplayStopped: '自动播放已停止', autoplayEnded: '播放完成',
    autoplayPauseAria: '暂停自动播放', autoplayResumeAria: '继续自动播放', autoplayReplayAria: '重新播放完整叙事',
    autoplaySpeedAria: '播放速度', autoplaySpeed1Aria: '1倍速', autoplaySpeed2Aria: '2倍速',
    autoplayShortcutsAria: '播放快捷键：H隐藏控制条，G切换1倍速、2倍速和停止', autoplayHideHint: '隐藏', autoplayCycleHint: '变速 / 停止',
    autoplayLedger: '白与红', autoplayWhite: '樱花铺开', autoplayEquation: '花叶相逢', autoplayRed: '红叶聚拢', autoplayFinale: '旗成',
    navTop: '一念', navJourney: '花与叶', navLedger: '白与红', navStory: '旗成', scroll: '向下观赏',
    heroTitle: '春日成花<br><em>秋日成叶</em>',
    heroLead: '樱花把春天铺成一片白，红叶把秋天聚成一轮红。<br>两个季节，共同完成一面日本的旗。',
    introOverlay: '一面旗，两个季节', introKicker: '01 · 构想 / 从花与叶出发',
    introTitle: '循着花与叶，<br>走进两种季节',
    fushimiKicker: '02 · 白色 / 伏见', funakawaKicker: '03 · 白色 / 舟川', sumauraKicker: '04 · 白色 / 须磨浦', yoshinoKicker: '05 · 白色 / 吉野', chidorigafuchiKicker: '06 · 夜樱 / 东京千鸟之渊', daigojiKicker: '07 · 夜樱 / 京都醍醐寺', turnKicker: '08 · 白到红 / 转场', fujiAutumnKicker: '09 · 红色 / 富士河口湖', kiyomizuKicker: '10 · 红色 / 清水寺', rurikoinKicker: '11 · 红色 / 琉璃光院', arashiyamaKicker: '12 · 红色 / 保津川', tojiKicker: '13 · 红色 / 东寺', miyajimaKicker: '14 · 红色 / 宫岛',
    introBody: '樱花穿过水岸与山野，红叶漫过庭园与海边。十二处风景，<br>让春与秋共同走向一面旗。',
    chidorigafuchiTitle: '夜幕落濠，<br>雪白与暖粉隔舟相对', chidorigafuchiBody: '千鸟之渊两岸亮起夜灯，右岸雪白花瀑与左岸暖粉樱冠夹住群舟水影。春日的白在夜色里第一次生出温度。',
    yoshinoTitle: '一整座山盛开，<br>白昼之白抵达完整', yoshinoBody: '吉野山从山脚延至云雾，樱花一层层铺开。一路累积的白，至此成为一整片可以远望的春天。',
    daigojiTitle: '垂樱映朱，<br>夜色里伏下秋红的呼吸', daigojiBody: '醍醐寺的枝垂樱垂落弁天池畔，紫樱与朱红弁天堂、拱桥倒映水面。姹紫嫣红的春夜，悄然接向秋天的红。',
    funakawaTitle: '雪山立于花后，<br>白色穿过整片田野', funakawaBody: '残雪的朝日岳、舟川樱列、郁金香与油菜花在同一刻铺开。白色离开古寺，进入北陆开阔的春日地平线。',
    sumauraTitle: '山海之间，<br>白色被风吹得辽阔', sumauraBody: '须磨浦的樱花越过山坡，面向濑户内海。海蓝让花的白更清晰，也让春天拥有远景。',
    fushimiTitle: '舟划过水纹，<br>花把白色送向远方', fushimiBody: '十石舟从酒藏与花岸之间缓缓驶过，水面带走花瓣。白色第一次离开步道，开始顺着水流前行。',
    turnTitle: '白走到尽头，<br>第一枚红叶落下', turnBody: '春风留下完整的白。时间继续向前，叶片从画面边缘出现，开始寻找旗帜的中心。',
    fujiAutumnTitle: '雪峰仍冷，<br>山脚的红已经燃起', fujiAutumnBody: '河口湖的蓝与富士山的白托住第一层红叶。红从远景开始，向旗面中央靠近。',
    kiyomizuTitle: '木构伸向山谷，<br>红色拥有了体量', kiyomizuBody: '清水舞台悬在层层红叶之上，人与建筑给秋色以尺度。中央的红展开为一片可以俯瞰的季节。',
    rurikoinTitle: '窗框收住庭园，<br>红色在漆面重现', rurikoinBody: '书院把绯红、洋红、橙金与余绿切成几幅景，黑漆桌面接住交叠倒影。多种秋色由实入虚，向旗心汇成更深的红。',
    arashiyamaTitle: '河流切开山谷，<br>红色沿两岸深入', arashiyamaBody: '保津川在岚山群峰之间转弯，近处深红枫枝与远坡秋色夹住翡翠水面。小舟标出峡谷尺度，红由岸边一路进入远山。',
    tojiTitle: '五重塔收住暮色，<br>红叶聚成最后一笔', tojiBody: '塔影把散开的秋色收束成清晰轮廓。五种红叶风景向中央汇合，季节的太阳终于完整。', miyajimaTitle: '鸟居临海，<br>红色越过潮水', miyajimaBody: '宫岛的枫叶从岸边向海上延展，潮水托起朱红的鸟居。季节的太阳至此越过山寺与庭园，抵达开阔的海。',
    arrive: '查看季节采样', scrollHint: '继续滚动 · 看春樱与秋叶沿途展开',
    ledgerTitle: '白与红，<br>共同完成一面旗。', ledgerLead: '花与叶穿过这些地点，留下白与红的证据。', ledgerVerse: '<p class="verse-white"><span class="verse-mark">花</span>樱花经过水路、雪山田野、山海、群山、夜濠与古刹，<em>铺开白</em>。</p><p class="verse-red"><span class="verse-mark">葉</span>红叶借雪峰、木构、漆影、河谷、塔影与海潮，<em>向中心聚拢</em>。</p>', ledgerWhite: '樱花之白', ledgerRed: '红叶之红',
    flagLabel: '樱花之白 · 红叶之红', equationSakura: '樱花之白', equationMomiji: '红叶之红', equationFlag: '日本之旗',
    afterTitle: '一面旗<br><em>两种季节的美。</em>', afterVerse: '<p class="verse-white"><span class="verse-mark">白</span>白，是六处樱花风景<em>共同铺开的底色</em>。</p><p class="verse-red"><span class="verse-mark">紅</span>红，是六处红叶风景<em>向中央汇成的太阳</em>。</p>', afterCoda: '熟悉的日本国旗，因此拥有了地点、时间与生命。', finaleCoda: '一念初生，花叶入景，<br><span>凝为白红，聚作日章。</span>', finaleCodaInline: '一念初生，花叶入景，凝为<span class="footer-white">白</span><span class="footer-red">红</span>，聚作日章。', backTop: '回到顶部 ↑'
};

const ja = {
    explore: '3D の世界へ',
    exploreHint: '3D 散策を始める',
    siteTitle: '二つの季節の旗',
    siteTagline: '桜の白、紅葉の赤',
    particleToggle: '季節の粒子効果を切り替える',
    autoplayStart: '自動再生', autoplayStartAria: '物語を最初から自動再生', autoplayHeader: '自動再生', autoplayHeaderAria: '現在位置から自動再生', sceneAria: '第 {n} 幕',
    autoplayPlaying: '自動再生中', autoplayPaused: '一時停止中', autoplayStopped: '自動再生を停止', autoplayEnded: '再生完了',
    autoplayPauseAria: '自動再生を一時停止', autoplayResumeAria: '自動再生を続ける', autoplayReplayAria: '物語をもう一度再生',
    autoplaySpeedAria: '再生速度', autoplaySpeed1Aria: '1倍速', autoplaySpeed2Aria: '2倍速',
    autoplayShortcutsAria: '再生ショートカット：Hで非表示、Gで1倍速、2倍速、停止を切り替え', autoplayHideHint: '非表示', autoplayCycleHint: '速度 / 停止',
    autoplayLedger: '白と赤', autoplayWhite: '桜が広がる', autoplayEquation: '花と葉の出会い', autoplayRed: '紅葉が集う', autoplayFinale: '旗となる',
    navTop: '一念', navJourney: '花と葉', navLedger: '白と赤', navStory: '旗となる', scroll: '下へ',
    heroTitle: '春は花となり<br><em>秋は葉となる</em>', heroLead: '桜が春を白く広げ、紅葉が秋を一輪の赤へ集める。<br>二つの季節が、一つの旗を完成させる。',
    introOverlay: '二つの季節の旗', introKicker: '01 · 構想 / 花と葉から始まる',
    introTitle: '花と葉をたどり、<br>二つの季節へ',
    fushimiKicker: '02 · 白 / 伏見', funakawaKicker: '03 · 白 / 舟川', sumauraKicker: '04 · 白 / 須磨浦', yoshinoKicker: '05 · 白 / 吉野', chidorigafuchiKicker: '06 · 夜桜 / 東京・千鳥ヶ淵', daigojiKicker: '07 · 夜桜 / 京都・醍醐寺', turnKicker: '08 · 白から赤 / 転換', fujiAutumnKicker: '09 · 赤 / 富士河口湖', kiyomizuKicker: '10 · 赤 / 清水寺', rurikoinKicker: '11 · 赤 / 瑠璃光院', arashiyamaKicker: '12 · 赤 / 保津川', tojiKicker: '13 · 赤 / 東寺', miyajimaKicker: '14 · 赤 / 宮島',
    introBody: '桜は水辺と山野をめぐり、紅葉は庭と海辺を彩る。十二の風景から、春と秋が一つの旗へ向かう。',
    chidorigafuchiTitle: '夜がお濠へ降り、<br>白と桃が舟を挟む', chidorigafuchiBody: '千鳥ヶ淵の両岸に灯がともり、右岸の純白と左岸の柔らかな桃色が舟影を映す。春の白は夜の光の中でほのかな温度を帯びる。',
    yoshinoTitle: '山ひとつが咲き、<br>昼の白は満ちていく', yoshinoBody: '吉野山は麓から霧の先まで、桜を幾重にも重ねる。積み重なった白は、遠くから望める春になる。',
    daigojiTitle: 'しだれ桜が朱を映し、<br>夜に秋の赤が息づく', daigojiBody: '醍醐寺のしだれ桜が弁天池へ垂れ、紫の灯りと朱塗りの弁天堂が水面に重なる。春の夜桜はここから静かに秋の赤へ連なる。',
    funakawaTitle: '雪山が花の向こうに立ち、<br>白は田野を横切る', funakawaBody: '残雪の朝日岳、舟川の桜並木、チューリップ、菜の花が同時に広がる。白は古寺を離れ、北陸の大きな春の地平へ出る。',
    sumauraTitle: '山と海のあいだで、<br>白は風に広がる', sumauraBody: '須磨浦の桜は斜面を越え、瀬戸内海へひらく。海の青が花の白を際立たせ、春に遠景を与える。',
    fushimiTitle: '舟が水紋をひらき、<br>花が白を遠くへ運ぶ', fushimiBody: '十石舟は酒蔵と桜の岸のあいだを進み、水面が花びらを連れていく。白は初めて小径を離れ、水の流れに乗る。',
    turnTitle: '白の終わりに、<br>最初の紅葉が落ちる', turnBody: '春風は一面の白を残す。時間が進むと葉が画面の縁に現れ、旗の中心を探しはじめる。',
    fujiAutumnTitle: '雪峰は冷たいまま、<br>麓の赤が燃えはじめる', fujiAutumnBody: '河口湖の青と富士の白が、最初の紅葉を支える。赤は遠景から旗の中心へ近づいていく。',
    kiyomizuTitle: '木の舞台が谷へ伸び、<br>赤に量感が生まれる', kiyomizuBody: '清水の舞台が幾層もの紅葉の上に浮かび、人と建築が秋色の大きさを示す。中央の赤は、見渡せる季節として広がる。',
    rurikoinTitle: '窓枠が庭を切り取り、<br>赤は漆面にもう一度現れる', rurikoinBody: '書院は緋、紅紫、橙金、残る緑を幾つもの景へ分け、黒い漆の机が重なる反射を受け止める。多彩な秋色が実像から虚像へ移り、旗の赤を深める。',
    arashiyamaTitle: '川が谷をひらき、<br>赤は両岸を奥へ進む', arashiyamaBody: '保津川は嵐山の峰の間で曲がり、近くの深紅と遠い斜面の秋色が翡翠の水面を挟む。小舟が峡谷の尺度を示し、赤は岸から遠山へ続く。',
    tojiTitle: '五重塔が夕景を留め、<br>紅葉が最後の一筆になる', tojiBody: '塔の影が広がる秋色を明快な輪郭へ収束させる。五つの紅葉風景が中心に集まり、季節の太陽が完成する。', miyajimaTitle: '鳥居が海に立ち、<br>赤は潮を越えていく', miyajimaBody: '宮島の紅葉は岸から海へと伸び、潮が朱の鳥居を支える。季節の太陽は山寺と庭を越え、ひらけた海へ至る。',
    arrive: '季節の標本を見る', scrollHint: 'スクロール · 春の桜から秋の葉へ',
    ledgerTitle: '白と赤。<br>一つの旗へ。', ledgerLead: '花と葉は各地をめぐり、白と赤の証しを残す。', ledgerVerse: '<p class="verse-white"><span class="verse-mark">花</span>桜は水路、雪山の田野、山海、群山、夜のお濠、古寺へ、<em>白を広げ</em>。</p><p class="verse-red"><span class="verse-mark">葉</span>紅葉は雪峰、木組み、漆の影、川谷、塔影、潮を借りて、<em>中心へ集う</em>。</p>', ledgerWhite: '桜の白', ledgerRed: '紅葉の赤',
    flagLabel: '桜の白 · 紅葉の赤', equationSakura: '桜の白', equationMomiji: '紅葉の赤', equationFlag: '日本の旗',
    afterTitle: '一つの旗<br><em>二つの季節。</em>', afterVerse: '<p class="verse-white"><span class="verse-mark">白</span>白は、六つの桜風景が<em>ともに広げた地色</em>。</p><p class="verse-red"><span class="verse-mark">紅</span>赤は、六つの紅葉風景が<em>中央へ集めた太陽</em>。</p>', afterCoda: '見慣れた日本の旗が、こうして地・時・生命を宿す。', finaleCoda: '一念より生まれ、花と葉は景となり、<br><span>白と赤に凝り、日章を結ぶ。</span>', finaleCodaInline: '一念より生まれ、花と葉は景となり、<span class="footer-white">白</span>と<span class="footer-red">赤</span>に凝り、日章を結ぶ。', backTop: 'トップへ ↑'
};

const en = {
    explore: 'Explore in 3D',
    exploreHint: 'Explore in 3D',
    siteTitle: 'A Flag of Two Seasons',
    siteTagline: 'White of Blossom, Red of Leaf',
    particleToggle: 'Toggle seasonal particle effects',
    autoplayStart: 'Play story', autoplayStartAria: 'Play the full story automatically', autoplayHeader: 'Play story', autoplayHeaderAria: 'Play automatically from here', sceneAria: 'Scene {n}',
    autoplayPlaying: 'Story playing', autoplayPaused: 'Story paused', autoplayStopped: 'Story stopped', autoplayEnded: 'Story complete',
    autoplayPauseAria: 'Pause automatic playback', autoplayResumeAria: 'Resume automatic playback', autoplayReplayAria: 'Replay the full story',
    autoplaySpeedAria: 'Playback speed', autoplaySpeed1Aria: 'Normal speed', autoplaySpeed2Aria: 'Double speed',
    autoplayShortcutsAria: 'Playback shortcuts: H hides controls; G cycles normal speed, double speed and stop', autoplayHideHint: 'Hide', autoplayCycleHint: 'Speed / stop',
    autoplayLedger: 'White & Red', autoplayWhite: 'Blossom Spreads', autoplayEquation: 'Flower Meets Leaf', autoplayRed: 'Maple Gathers', autoplayFinale: 'The Flag',
    navTop: 'A Thought', navJourney: 'Flower & Leaf', navLedger: 'White & Red', navStory: 'The Flag', scroll: 'Begin',
    heroTitle: 'Spring becomes blossom<br><em>Autumn becomes leaf</em>', heroLead: 'Sakura spreads spring into white. Maple leaves gather autumn into red.<br>Two seasons complete one flag.',
    introOverlay: 'A FLAG OF TWO SEASONS', introKicker: '01 · CONCEPT / BEGIN WITH BLOSSOM AND LEAF',
    introTitle: 'Follow blossom and leaf<br>Enter two seasons',
    fushimiKicker: '02 · WHITE / FUSHIMI', funakawaKicker: '03 · WHITE / FUNAKAWA', sumauraKicker: '04 · WHITE / SUMAURA', yoshinoKicker: '05 · WHITE / YOSHINO', chidorigafuchiKicker: '06 · YOZAKURA / CHIDORIGAFUCHI', daigojiKicker: '07 · YOZAKURA / DAIGO-JI', turnKicker: '08 · WHITE TO RED / TRANSITION', fujiAutumnKicker: '09 · RED / MOUNT FUJI', kiyomizuKicker: '10 · RED / KIYOMIZU-DERA', rurikoinKicker: '11 · RED / RURIKOIN', arashiyamaKicker: '12 · RED / HOZUGAWA', tojiKicker: '13 · RED / TO-JI', miyajimaKicker: '14 · RED / MIYAJIMA',
    introBody: 'Sakura crosses watersides and mountain landscapes; maple leaves color gardens and shores. Across twelve scenes, spring and autumn move toward one flag.',
    chidorigafuchiTitle: 'Night falls over the moat<br>Snow-white meets warm blush', chidorigafuchiBody: 'Illuminated canopies along Chidorigafuchi cast pure white on one bank and warm pink on the other across dozens of drifting boats. Spring white gains evening warmth here.',
    yoshinoTitle: 'A whole mountain blooms<br>Daylight white becomes complete', yoshinoBody: 'From the foothills into the mist, Yoshino layers blossom upon blossom. The accumulated white becomes a spring that can be seen from afar.',
    daigojiTitle: 'Weeping sakura meets vermilion<br>Autumn crimson stirs in spring night', daigojiBody: 'At Daigo-ji, violet-lit shidarezakura cascades over Benten Pond beside the scarlet pavilion and bridge, bridging spring\'s final night directly into autumn\'s red.',
    funakawaTitle: 'Snow peaks rise beyond blossom<br>White crosses the fields', funakawaBody: 'Snowbound Asahidake, Funakawa\'s cherry row, tulips and nanohana unfold at once. White leaves the temple and enters Hokuriku\'s open spring horizon.',
    sumauraTitle: 'Between mountain and sea<br>wind makes white expansive', sumauraBody: 'Sumaura\'s blossom crosses the hillside and opens toward the Seto Inland Sea. Marine blue makes the spring white unmistakable.',
    fushimiTitle: 'A boat opens the water<br>Blossom carries white onward', fushimiBody: 'The Jikkokubune passes between sake warehouses and flowering banks as the canal carries petals away. White leaves the path for the first time and follows the current.',
    turnTitle: 'At the end of white<br>the first red leaf falls', turnBody: 'Spring leaves a completed white field. Time moves on; leaves enter from the edges and begin searching for the flag\'s center.',
    fujiAutumnTitle: 'The snowy peak stays cool<br>Red ignites below', fujiAutumnBody: 'Lake blue and Fuji white hold the first layer of maple red. It begins in the distance and moves toward the center.',
    kiyomizuTitle: 'Timber reaches into the valley<br>Red gains volume', kiyomizuBody: 'Kiyomizu\'s stage floats above layered foliage. People and architecture reveal that the central red is a season with measurable scale.',
    rurikoinTitle: 'The window holds the garden<br>Red returns in lacquer', rurikoinBody: 'The shoin frames crimson, magenta, orange-gold and lingering green while black lacquer receives their layered reflections. Many autumn colors converge into a deeper red.',
    arashiyamaTitle: 'The river opens the valley<br>Red follows both banks', arashiyamaBody: 'The Hozu River bends between Arashiyama\'s peaks as near crimson and distant autumn slopes hold its jade surface. A small boat gives the gorge scale.',
    tojiTitle: 'The pagoda holds dusk<br>Maple makes the final mark', tojiBody: 'The tower gathers scattered autumn color into a clear silhouette. Five red landscapes converge and the seasonal sun becomes complete.', miyajimaTitle: 'The torii meets the sea<br>Red crosses the tide', miyajimaBody: 'Miyajima maple reaches from the shore toward the water, while the tide holds the vermilion torii. The seasonal sun moves beyond mountain temples and gardens into the open sea.',
    arrive: 'Explore seasons', scrollHint: 'Scroll to explore',
    ledgerTitle: 'White and red,<br>one completed flag.', ledgerLead: 'Blossom and leaf travel through these places, leaving evidence of white and red.', ledgerVerse: '<p class="verse-white"><span class="verse-mark">F</span>Through waterway, snowfield, mountain sea, ranges, Tokyo night moat and Kyoto temple, blossom <em>spreads the white</em>.</p><p class="verse-red"><span class="verse-mark">L</span>Through snow peak, timber, lacquer, river valley, pagoda and tide, maple <em>gathers toward the center</em>.</p>', ledgerWhite: 'Sakura White', ledgerRed: 'Momiji Red',
    flagLabel: 'SAKURA WHITE · MOMIJI RED', equationSakura: 'Sakura white', equationMomiji: 'Momiji red', equationFlag: 'Japan\'s flag',
    afterTitle: 'One flag.<br><em>Two living seasons.</em>', afterVerse: '<p class="verse-white"><span class="verse-mark">W</span>White is the field <em>six sakura landscapes spread together</em>.</p><p class="verse-red"><span class="verse-mark">R</span>Red is the sun <em>six maple landscapes gather at the center</em>.</p>', afterCoda: 'The familiar flag of Japan thus gains place, time and life.', finaleCoda: 'From one thought, flower and leaf enter the scene;<br><span>distilled into white and red, they gather into the sun-disc.</span>', finaleCodaInline: 'One thought. Flower and leaf; <span class="footer-white">white</span> and <span class="footer-red">red</span>; gathered into the sun-disc.', backTop: 'Back to top ↑'
};

const translations = { zh, ja, en };

function setLanguage(language) {
    const dictionary = { ...zh, ...(translations[language] || {}) };
    currentLanguage = language;
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : language;
    document.title = dictionary.siteTitle;
    document.querySelectorAll('[data-copy]').forEach(element => {
        if (dictionary[element.dataset.copy]) element.textContent = dictionary[element.dataset.copy];
    });
    document.querySelectorAll('[data-copy-html]').forEach(element => {
        if (dictionary[element.dataset.copyHtml]) element.innerHTML = dictionary[element.dataset.copyHtml];
    });
    document.querySelectorAll('[data-copy-aria]').forEach(element => {
        if (!dictionary[element.dataset.copyAria]) return;
        element.setAttribute('aria-label', dictionary[element.dataset.copyAria]);
        element.setAttribute('title', dictionary[element.dataset.copyAria]);
    });
    progressRoot.querySelectorAll('.progress-item').forEach((item, index) => {
        item.setAttribute('aria-label', dictionary.sceneAria.replace('{n}', String(index + 1)));
    });
    updateAutoplayUI(dictionary);
}

Portfolio.onLanguage(setLanguage);
// A shared link can request a language without overwriting the visitor's preference.
const linkedLanguage = new URLSearchParams(location.search).get('lang');
if (Object.hasOwn(translations, linkedLanguage)) {
    setLanguage(linkedLanguage);
    document.addEventListener('DOMContentLoaded', () => {
        const picker = document.querySelector('[data-pref="lang"]');
        if (!picker) return;
        const code = {zh:'中',ja:'日',en:'EN'};
        function reflect(language) {
            picker.querySelector('#languageCode').textContent = code[language];
            for (const button of picker.querySelectorAll('[data-lang]'))
                button.setAttribute('aria-pressed', String(button.dataset.lang === language));
        }
        reflect(linkedLanguage);
        picker.addEventListener('click', event => {
            const language = event.target.closest('[data-lang]')?.dataset.lang;
            if (!language) return;
            if (currentLanguage !== language) setLanguage(language);
            reflect(language);
            const url = new URL(location.href);
            url.searchParams.set('lang', language);
            history.replaceState(history.state, '', url);
        });
    }, {once:true});
}
if (reducedMotion.matches) disableAutoplay();
measure();
