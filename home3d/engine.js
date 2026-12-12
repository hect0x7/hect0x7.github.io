// 赤日奇点 / Crimson Singularity —— 首页 WebGL2 引擎
// 纯 WebGL2 + GLSL + 原生 ES module，无任何第三方依赖。
import * as S from './shaders.js?v=22';
import { LAYER, LAYER_COUNT, slugToLayer, buildStaticLayers, buildTextLayer, buildNoiseData } from './motifs.js?v=15';

const TEX_W = 256;
const TEX_H = 256;
const MAX_N = TEX_W * TEX_H;
const NOISE_SIZE = 256;
const IGNITION_START = 0.22;
const IGNITION_END = 1.22;

// 自适应画质档位：粒子数 + 渲染像素预算（兼顾集成显卡能效与星钻锐度）
const QUALITY = [
  { n: 65536, px: 1.55e6 },
  { n: 49152, px: 1.15e6 },
  { n: 32768, px: 0.85e6 },
  { n: 20480, px: 0.60e6 },
];

// 长按时从相机中心到各造型最远横向轮廓的距离，含旋转余量。
const INSPECT_WIDTH = {
  [LAYER.FLAG]: 1.48, [LAYER.SAKURA]: 2.93, [LAYER.MOMIJI]: 2.94,
  [LAYER.COMIC]: 3.08, [LAYER.RING]: 2.55,
};

// ---------------- 向量 / 矩阵 ----------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function viewMatrix(eye, r, u, f) {
  return new Float32Array([
    r[0], u[0], -f[0], 0,
    r[1], u[1], -f[1], 0,
    r[2], u[2], -f[2], 0,
    -dot(r, eye), -dot(u, eye), dot(f, eye), 1,
  ]);
}
function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
function xform(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15],
  ];
}
function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }
function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; }
function mul3(a, b) {
  const o = new Array(9);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return o;
}

// ---------------- 镜头叙事关键帧（u: 0 hero → 1 works → 2.38 about 入口 → 3.0 页脚） ----------------
const CAM_KEYS = [
  { u: 0.0, pos: [0, 1.38, 8.75], look: [0, -0.48, 0] },
  { u: 0.3, pos: [0.16, 0.92, 7.55], look: [0, -0.20, 0] },
  { u: 0.62, pos: [0.42, 0.08, 5.15], look: [0, 0.02, 0] },
  { u: 0.82, pos: [0.22, -0.24, 5.95], look: [0, 0.14, 0] },
  { u: 1.0, pos: [0, -0.04, 7.15], look: [0, 0.18, 0] },
  { u: 2.0, pos: [0, 0.02, 7.35], look: [0, 0.18, 0] },
  { u: 2.38, pos: [0, 0.32, 7.1], look: [0, 1.08, -10] },
  { u: 3.0, pos: [0, 0.26, 7.6], look: [0, 1.18, -10] },
];
const SUN_KEYS = [
  { u: 0.0, pos: [0, 0, 0], r: 1.51 },
  { u: 0.55, pos: [0, 0, 0], r: 1.38 },
  { u: 1.0, pos: [9.8, 5.8, -18.5], r: 1.02 },
  { u: 2.0, pos: [9.0, 5.4, -18.5], r: 1.02 },
  { u: 2.38, pos: [0.28, 1.38, -22], r: 2.65 },
  { u: 3.0, pos: [0, 0.06, -22], r: 2.65 },
];

function hermiteKeys(keys, u, get) {
  if (u <= keys[0].u) return get(keys[0]);
  const last = keys.length - 1;
  if (u >= keys[last].u) return get(keys[last]);
  let i = 0;
  while (i < last - 1 && u > keys[i + 1].u) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const p1 = get(k1), p2 = get(k2);
  const dt = k2.u - k1.u;
  const t = (u - k1.u) / dt;
  const tan = (j) => {
    if (j <= 0 || j >= last) return p1.map(() => 0);
    const a = get(keys[j - 1]), b = get(keys[j + 1]);
    const du = keys[j + 1].u - keys[j - 1].u;
    return a.map((v, n) => (b[n] - v) / du);
  };
  const m1 = tan(i), m2 = tan(i + 1);
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  return p1.map((v, n) => h00 * v + h10 * dt * m1[n] + h01 * p2[n] + h11 * dt * m2[n]);
}

// ---------------- GL 工具 ----------------
// 先把所有链接交给驱动。在编译完成前读取状态或 uniform 会让浏览器同步等待。
function program(gl, vs, fs, label, outputs) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  if (outputs) gl.transformFeedbackVaryings(p, outputs, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  return { p, label };
}
function uniforms(gl, { p, label }) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('[home3d] ' + label + ' 链接失败: ' + gl.getProgramInfoLog(p));
  }
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, info.name);
  }
  return u;
}
function tex2D(gl, w, h, internal, format, type, filter, data = null) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  return t;
}
function fbo(gl, colors, depthRb = null) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (depthRb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  if (colors.length > 1) gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { f, ok };
}

function noop() {}

// =====================================================================
export function createHome3D(canvas, opts = {}) {
  const works = Array.isArray(opts.works) ? opts.works : [];
  const layers = works.map(w => slugToLayer(w.slug));
  const onReady = typeof opts.onReady === 'function' ? opts.onReady : noop;
  const onFail = typeof opts.onFail === 'function' ? opts.onFail : noop;
  const reduced = !!opts.reducedMotion;

  const st = {
    destroyed: false,
    failed: false,
    paused: false,
    hidden: typeof document !== 'undefined' && document.visibilityState === 'hidden',
    raf: 0,
    ready: false,
    last: 0,
    time: reduced ? 24.0 : 0,
    introStart: null,
    introT: reduced ? 99 : 0,
    scrollTarget: 0,
    scroll: 0,
    sections: { hero: [0, 0.25], works: [0.25, 0.75], about: [0.75, 1], textBottom: 0 },
    heroAim: null,
    pointerT: [0, 0],
    pointer: [0, 0],
    pointerAct: 0,
    pointerLast: -1e9,
    pulses: [],
    dragging: false,
    pull: 0,
    theme: opts.theme === 'light' ? 1 : 0,
    heroMode: opts.heroMode === '1a' ? 0 : 1,
    workPosition: 0,
    workTarget: 0,
    hoverPreview: false,
    inspectAim: null,
    inspect: 0,
    yaw: 0,
    pitch: 0,
    easingPreview: false,
    motifA: LAYER.RING,
    motifB: LAYER.RING,
    morph: 1,
    morphPrev: 1,
    flare: 0,
    caKick: 0,
    level: 0,
    frameTimes: [],
    lastLevelChange: 0,
    goodSince: 0,
    width: 0,
    height: 0,
    ping: 0,
    igniteBurstDone: reduced,
    ignite: reduced ? 1 : 0.82,
    restoreTimer: 0,
    nextDue: 0,
    wakeUntil: 0,
    wasActive: true,
  };

  let gl = null;
  let ro = null;
  let staticLayers = null;
  const textLayer = opts.textLayer ?? buildTextLayer(MAX_N);
  let viewport = opts.viewport;
  let generation = 0;
  let noiseData = null;
  let R = null;

  const coarse = viewport?.coarse ?? matchMedia('(pointer: coarse)').matches;
  st.level = coarse ? 1 : 0;
  const startLevel = st.level;

  const diskRot = mul3(rotZ(-0.235), rotX(0.13));
  const diskAxis = [diskRot[3], diskRot[4], diskRot[5]];

  const api = {
    setScroll, setSections, setHeroAim, setHeroMode, setPointer, pulse, holdGravity, releaseGravity, setInspection, setWorkPosition, setTheme, setPaused, drawInfall, resize, destroy,
  };

  function fail(err) {
    if (st.failed || st.destroyed) return;
    st.failed = true;
    stopLoop();
    setTimeout(() => onFail(err), 0);
  }

  try {
    gl = canvas && canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false,
    });
  } catch (e) { gl = null; }
  if (!gl) {
    fail(new Error('WebGL2 不可用'));
    return api;
  }

  async function initGL() {
    const current = ++generation;
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const floatExt = gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    const res = { floatRT: !!floatExt, direct: reduced };
    res.vao = gl.createVertexArray();

    // 初始粒子置于镜头前方的深空星云壳层，首帧即可见向中心汇聚的星尘轨迹
    if (!res.direct) {
      const init = new Float32Array(MAX_N * 8);
      let seed = 12345;
      const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < MAX_N; i++) {
        const u = rng() * 2 - 1, ph = rng() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 4.2 + rng() * 4.4;
        init[i * 8] = s * Math.cos(ph) * r;
        init[i * 8 + 1] = 0.15 + u * 0.62 * r;
        init[i * 8 + 2] = -0.4 + s * Math.sin(ph) * r;
        init[i * 8 + 3] = 0.18;
      }
      // 位置、色值、速度、亮度交错存放。模拟和绘制直接共用两组顶点缓冲。
      res.state = [0, 1].map(() => {
        const buffer = gl.createBuffer();
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY);
        for (let i = 0; i < 2; ++i) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
        }
        return { buffer, vao };
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(res.vao);
      res.sim = program(gl, S.SIM_VS, S.SIM_FS, 'sim', ['oPos', 'oVel']);
    }
    res.part = program(gl, S.particleVertex(res.direct), S.PARTICLE_FS, 'particles');
    res.bg = program(gl, S.FULLSCREEN_VS, S.BG_FS, 'background');
    res.sun = program(gl, S.SUN_VS, S.SUN_FS, 'sun');
    res.down = program(gl, S.FULLSCREEN_VS, S.BLOOM_DOWN_FS, 'bloomDown');
    res.up = program(gl, S.FULLSCREEN_VS, S.BLOOM_UP_FS, 'bloomUp');
    res.comp = program(gl, S.FULLSCREEN_VS, S.COMPOSITE_FS, 'composite');

    const programs = [res.sim, res.part, res.bg, res.sun, res.down, res.up, res.comp].filter(Boolean);
    gl.flush();

    // 构造点云与 GPU 编译同时进行。上下文恢复时可复用这些确定性数据。
    noiseData ??= buildNoiseData(NOISE_SIZE);
    staticLayers ??= buildStaticLayers(MAX_N);
    if (parallel) {
      while (programs.some(item => !gl.getProgramParameter(item.p, parallel.COMPLETION_STATUS_KHR))) {
        await new Promise(requestAnimationFrame);
        if (st.destroyed || generation !== current || gl.isContextLost()) return;
      }
    }
    for (const item of programs) item.u = uniforms(gl, item);

    // 256x256 无缝平铺多通道预烘焙噪声纹理
    res.noise = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, res.noise);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseData);

    res.motifs = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, res.motifs);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA32F, TEX_W, TEX_H, LAYER_COUNT);
    for (const k of Object.keys(staticLayers)) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, +k, TEX_W, TEX_H, 1, gl.RGBA, gl.FLOAT, staticLayers[k]);
    }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LAYER.TEXT, TEX_W, TEX_H, 1, gl.RGBA, gl.FLOAT, textLayer);

    // 优先采用 R11F_G11F_B10F 砍半 HDR 带宽，若 FBO 不完整再回退 RGBA16F → RGBA8
    res.fmtCandidates = res.floatRT
      ? [
          { internal: gl.R11F_G11F_B10F, format: gl.RGB, type: gl.HALF_FLOAT },
          { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT },
          { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE },
        ]
      : [{ internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE }];
    res.fmtIdx = 0;
    res.size = [0, 0];
    R = res;
    resize();
    startLoop();
  }

  function freeTargets() {
    if (!R || !R.scene) return;
    gl.deleteTexture(R.scene.tex); gl.deleteRenderbuffer(R.scene.depth); gl.deleteFramebuffer(R.scene.fb.f);
    for (const m of R.mips) { gl.deleteTexture(m.tex); gl.deleteFramebuffer(m.fb.f); }
    R.scene = null; R.mips = [];
  }

  function allocTargets(w, h) {
    freeTargets();
    const F = R.fmtCandidates[R.fmtIdx];
    const tex = tex2D(gl, w, h, F.internal, F.format, F.type, gl.LINEAR);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const fb = fbo(gl, [tex], depth);
    if (!fb.ok && R.fmtIdx < R.fmtCandidates.length - 1) {
      gl.deleteTexture(tex); gl.deleteRenderbuffer(depth); gl.deleteFramebuffer(fb.f);
      R.fmtIdx++;
      return allocTargets(w, h);
    }
    R.scene = { tex, depth, fb, w, h };
    R.mips = [];
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < 4 && mw >= 4 && mh >= 4; i++) {
      const t = tex2D(gl, mw, mh, F.internal, F.format, F.type, gl.LINEAR);
      const mfb = fbo(gl, [t]);
      if (!mfb.ok && R.fmtIdx < R.fmtCandidates.length - 1) {
        gl.deleteTexture(t); gl.deleteFramebuffer(mfb.f);
        freeTargets();
        R.fmtIdx++;
        return allocTargets(w, h);
      }
      R.mips.push({ tex: t, fb: mfb, w: mw, h: mh });
      mw >>= 1; mh >>= 1;
    }
    R.size = [w, h];
  }

  function freeAll() {
    if (!R) return;
    freeTargets();
    for (const k of ['sim', 'part', 'bg', 'sun', 'down', 'up', 'comp']) if (R[k]) gl.deleteProgram(R[k].p);
    if (R.state) for (const s of R.state) { gl.deleteBuffer(s.buffer); gl.deleteVertexArray(s.vao); }
    if (R.motifs) gl.deleteTexture(R.motifs);
    if (R.noise) gl.deleteTexture(R.noise);
    if (R.vao) gl.deleteVertexArray(R.vao);
    R = null;
  }

  // ---------------- 尺寸与自适应画质 ----------------
  function computeSize() {
    const dpr = Math.min(viewport?.dpr ?? window.devicePixelRatio, 2);
    const cw = Math.max(1, viewport ? viewport.width : canvas.clientWidth || window.innerWidth);
    const ch = Math.max(1, viewport ? viewport.height : canvas.clientHeight || window.innerHeight);
    const full = cw * ch * dpr * dpr;
    const budget = QUALITY[st.level].px;
    const s = Math.min(1, Math.sqrt(budget / full));
    return [Math.max(2, Math.round(cw * dpr * s)), Math.max(2, Math.round(ch * dpr * s))];
  }
  function resize(size) {
    if (viewport && size) viewport = size;
    if (st.destroyed || st.failed || !R) return;
    const [w, h] = computeSize();
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w; canvas.height = h;
    }
    if (R.size[0] !== w || R.size[1] !== h) allocTargets(w, h);
    st.width = w; st.height = h;
    requestRender();
  }

  function setLevel(l) {
    l = clamp(l, 0, QUALITY.length - 1);
    if (l === st.level) return;
    st.level = l;
    st.lastLevelChange = performance.now();
    st.frameTimes.length = 0;
    resize();
  }

  function adaptQuality(dtMs, now, active) {
    // 仅在 60fps 活跃渲染期采样真实帧耗时，避免 30fps 稳态主动节流被误判为掉帧降画质
    if (reduced || !active) return;
    const ft = st.frameTimes;
    ft.push(dtMs);
    if (ft.length > 90) ft.shift();
    if (ft.length < 50 || now - st.lastLevelChange < 2500) return;
    const sorted = ft.slice().sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length * 0.5)];
    if (med > 24.5 && st.level < QUALITY.length - 1) {
      setLevel(st.level + 1);
      st.goodSince = 0;
    } else if (med < 18.0 && st.level > startLevel) {
      if (!st.goodSince) st.goodSince = now;
      if (now - st.goodSince > 6000) { setLevel(st.level - 1); st.goodSince = 0; }
    } else {
      st.goodSince = 0;
    }
  }

  // ---------------- 叙事状态 ----------------
  function scrollToU(p) {
    const s = st.sections;
    const knots = [
      [s.hero[0], 0], [s.hero[1], 0.3],
      [s.works[0], 1.0], [s.works[1], 2.0],
      [s.about[0], 2.38], [s.about[1], 3.0],
    ];
    if (p <= knots[0][0]) return 0;
    for (let i = 0; i < knots.length - 1; i++) {
      const [p0, u0] = knots[i], [p1, u1] = knots[i + 1];
      if (p <= p1) return p1 > p0 ? u0 + (u1 - u0) * (p - p0) / (p1 - p0) : u1;
    }
    return 3;
  }

  function frameState() {
    const u = scrollToU(st.scroll);
    const t = st.time;
    const cw = st.width || 1, ch = st.height || 1;
    const aspect = cw / ch;
    const hf = 20 * Math.PI / 180;
    let fovy = Math.max(45 * Math.PI / 180, 2 * Math.atan(Math.tan(hf) / aspect));
    fovy = Math.min(fovy, 72 * Math.PI / 180);
    fovy += smooth(0.45, 0.65, u) * (1 - smooth(0.7, 0.95, u)) * 0.08;

    const horizon = smooth(1.99, 2.38, u);
    const worksW = smooth(0.23, 0.84, u) * (1 - smooth(2.12, 2.38, u));
    const starW = smooth(1.98, 2.38, u);

    let pos = hermiteKeys(CAM_KEYS, u, (k) => k.pos).slice();
    const look = hermiteKeys(CAM_KEYS, u, (k) => k.look).slice();
    const sun = hermiteKeys(SUN_KEYS, u, (k) => [...k.pos, k.r]);
    // 窄屏竖屏下按视口宽高比收敛远景赤日横向偏移并抬高高度，避开竖屏卡片直达右上净空
    const sunXMax = Math.max(3.2, 25.6 * Math.tan(fovy / 2) * aspect * 0.66);
    const sunYLift = worksW * clamp((0.88 - aspect) / 0.42, 0, 1) * 5.2;
    let sunPos = [Math.min(sun[0], sunXMax), sun[1] + sunYLift, sun[2]];

    // 开场落稳后再渐入镜头漂浮，让日冕从首帧起保持清晰。
    const camBreath = reduced ? 0 : smooth(0.55, 1.75, st.introT);
    if (camBreath > 0) {
      pos = add(pos, [
        Math.sin(t * 0.11) * 0.065 * camBreath,
        Math.sin(t * 0.137 + 1.3) * 0.04 * camBreath,
        Math.sin(t * 0.09 + 2.0) * 0.045 * camBreath,
      ]);
    }
    // 以轨道中相邻两站的相位为镜头位置。转场退半步，两端原位落稳。
    const phase = st.morph;
    const drift = Math.sin(phase * Math.PI) * worksW;
    pos[0] += 0.48 * drift * Math.cos(phase * Math.PI);
    pos[2] += 0.64 * drift * drift;
    // 长按只移动相机，作品依然沿用轮播里的同一组粒子。
    const inspect = st.inspect * worksW;
    const layer = st.morph < 0.5 ? st.motifA : st.motifB;
    if (inspect > 0) {
      // 转到侧面时后撤，避免近侧的旗边和分格被镜头裁掉。
      const distance = len(sub(pos, look)) * (1 + Math.hypot(st.yaw * 0.38, st.pitch * 0.49));
      if (layer === LAYER.COMIC) look[2] -= inspect * 0.55;
      const yaw = st.yaw + 0.065 * Math.sin(t * 0.65);
      const xz = distance * Math.cos(st.pitch);
      const eye = add(look, [xz * Math.sin(yaw), distance * Math.sin(st.pitch), xz * Math.cos(yaw)]);
      pos = add(pos, scl(sub(eye, pos), inspect));
    }
    let f = norm(sub(look, pos));
    let r = norm(cross(f, [0, 1, 0]));
    let up = cross(r, f);

    const pp = st.pointer;
    const parScale = 0.35 + 0.65 * camBreath;
    pos = add(pos, add(scl(r, pp[0] * 0.2 * st.pointerAct * parScale), scl(up, pp[1] * 0.12 * st.pointerAct * parScale)));
    f = norm(sub(look, pos)); r = norm(cross(f, [0, 1, 0])); up = cross(r, f);

    const proj = perspective(fovy, aspect, 0.05, 200);
    const view = viewMatrix(pos, r, up, f);
    const vp = mul4(proj, view);

    const tanY = Math.tan(fovy / 2);
    const lookDist = len(sub(look, pos));

    // 在相机平面上为左侧标题让出空间，穿越期再逐渐回到世界坐标中的赤日轨迹。
    const desktop = smooth(0.8, 1.36, aspect);
    const heroFraming = 1 - smooth(0.18, 0.75, u);
    const [aimX, aimY, scale = 1] = st.heroAim ?? [0.5 + 0.19 * desktop, 0.43];
    const sunR = sun[3] * lerp(1, scale, heroFraming);
    const aimScale = tanY * lookDist;
    const heroSun = add(add(look, scl(r, (2 * aimX - 1) * aspect * aimScale)), scl(up, (1 - 2 * aimY) * aimScale));
    sunPos = add(sunPos, scl(sub(heroSun, sunPos), heroFraming));

    // 粒子字形短暂浮在暗面，随后融入日食的轨道。
    const tDist = 6.35;
    const toSun = sub(sunPos, pos);
    const sunDepth = dot(toSun, f);
    const textCenter = add(add(pos, scl(toSun, tDist / sunDepth)), scl(up, -0.16));
    const textScale = Math.min(1.5, tDist * tanY * aspect * 0.63);

    const textFocusW = (!reduced && u < 0.45) ? (1 - smooth(0.50, 1.36, st.introT)) : 0;
    let focusDist = lerp(lerp(lookDist, sunDepth, 0.35 * heroFraming), tDist, textFocusW * 0.55);

    // 作品母题尺度与冠冕高度：高密度凝聚于卡片上方与左右净空舞台
    const wDist = 7.15;
    const hh = wDist * tanY, hw = hh * aspect;
    const stageScale = Math.min(hw / 1.55, hh / 1.62) * 0.96;
    // 旗帜先在中央聚拢，待卡片进入再让出下半幅。
    const flag = lerp(Number(st.motifA === LAYER.FLAG), Number(st.motifB === LAYER.FLAG), st.morph);
    const portraitLift = 1 - smooth(0.46, 0.95, aspect);
    // 按造型半宽约束近景，窄屏也能看全旗边、漫画分格和外星环。
    const halfWidth = INSPECT_WIDTH[layer];
    const closeScale = Math.min(hw / halfWidth, hh * (layer === LAYER.FLAG ? 0.68 : 0.49));
    const motifScale = lerp(stageScale * (1 - flag * (0.125 - 0.08 * portraitLift)), closeScale, inspect);
    const restingY = lerp(aspect < 0.85 ? 1.06 : 0.84, 0.82 + 0.94 * portraitLift, flag);
    const motifY = lerp(restingY * smooth(0.57, 1.0, u), 0.22, inspect);

    const sc = xform(vp, sunPos);
    let sunScr = [0.5, 0.5, 0];
    if (sc[3] > 0.1) {
      sunScr = [sc[0] / sc[3] * 0.5 + 0.5, sc[1] / sc[3] * 0.5 + 0.5, sunR * st.ignite * proj[5] / sc[3] * 0.5];
    }

    // 海面、日轮和星环共用相机平面上的锚点。横屏的署名在左侧，竖屏留出标题高度。
    const portrait = 1 - smooth(0.76, 1.55, aspect);
    const ceiling = lerp(0.78, 1 - st.sections.textBottom - 0.035, portrait);
    const seaY = clamp(lerp(0.285, 0.33, portrait), 0.22, Math.max(0.22, ceiling - 0.23));
    const sky = ceiling - seaY;
    const altitude = sky * 0.54;
    const radius = Math.max(0.061, Math.min(0.168, aspect * 0.208, sky * 0.39));
    const sunX = lerp(0.54, 0.5, portrait) + pp[0] * 0.012 * st.pointerAct;
    const dusk = [sunX, seaY, radius, altitude];
    const depth = 7.2, span = 2 * depth * tanY;
    const center = add(add(pos, scl(f, depth)), add(scl(r, (sunX - .5) * span * aspect), scl(up, (seaY + altitude - .5) * span)));
    const orbit = [...center, span * Math.min(0.36, aspect * 0.194, sky * 0.75)];
    const orbitTilt = [
      lerp(0.205, 0.34, portrait) + 0.024 * st.pointerAct * pp[1],
      0.19 + 0.027 * st.pointerAct * pp[0] + 0.012 * Math.sin(t * 0.16),
    ];
    focusDist = lerp(focusDist, depth, horizon);

    const ndcRay = norm(add(f, add(scl(r, pp[0] * tanY * aspect), scl(up, pp[1] * tanY))));
    const gp = add(pos, scl(ndcRay, focusDist / Math.max(0.2, dot(ndcRay, f))));

    return {
      u, pos, look, f, r, up, fovy, aspect, proj, view, vp, tanY, focusDist,
      sunPos, sunR, horizon, dusk, orbit, orbitTilt, worksW, starW, textCenter, textRight: r, textUp: up, textScale,
      motifScale, motifY, sunScr, gp,
      ambientScale: Math.max(0.55, Math.min(1.25, aspect / 1.6)),
      aperture: lerp(0.013, 0.0085, smooth(0.6, 1.0, u)) * (1 - 0.6 * horizon) * (1 - 0.45 * textFocusW),
    };
  }

  function rayToWorld(nx, ny) {
    const F = frameState();
    const ray = norm(add(F.f, add(scl(F.r, nx * F.tanY * F.aspect), scl(F.up, ny * F.tanY))));
    return add(F.pos, scl(ray, F.focusDist / Math.max(0.2, dot(ray, F.f))));
  }

  // ---------------- 每帧更新 ----------------
  function update(dt, now) {
    if (!reduced) {
      st.time += dt;
      const focus = st.inspectAim ? 1 : 0;
      st.inspect = lerp(st.inspect, focus, 1 - Math.exp(-dt * 7.8));
      if (Math.abs(st.inspect - focus) < 0.001) st.inspect = focus;
      const orbitEase = 1 - Math.exp(-dt * 10);
      st.yaw = lerp(st.yaw, (st.inspectAim?.[0] ?? 0) * 0.88, orbitEase);
      st.pitch = lerp(st.pitch, (st.inspectAim?.[1] ?? 0) * 0.56, orbitEase);
      st.scroll += (st.scrollTarget - st.scroll) * (1 - Math.exp(-dt * 5.8));
      if (Math.abs(st.scrollTarget - st.scroll) < 1e-5) st.scroll = st.scrollTarget;
      const k = 1 - Math.exp(-dt * 6.5);
      st.pointer[0] += (st.pointerT[0] - st.pointer[0]) * k;
      st.pointer[1] += (st.pointerT[1] - st.pointer[1]) * k;
      const idle = (now - st.pointerLast) / 1000;
      const targetAct = st.dragging || idle < 1.8 ? 1 : 0;
      st.pull += (Number(st.dragging) - st.pull) * (1 - Math.exp(-dt * 8));
      st.pointerAct += (targetAct - st.pointerAct) * (1 - Math.exp(-dt * (targetAct ? 8.0 : 2.6)));
      st.flare *= Math.exp(-dt * 2.2);
      st.caKick *= Math.exp(-dt * 3.0);
      st.introT = (now - st.introStart) / 1000;
      if (!st.igniteBurstDone && st.introT > 0.68) {
        st.igniteBurstDone = true;
        st.flare = 0.48;
      }
    } else {
      st.scroll = st.scrollTarget;
      st.pointer = [0, 0]; st.pointerAct = 0;
    }
    // 滚动直接使用页面已平滑的卡片坐标。侧翼悬停单独缓动，离开后回到轨道。
    const previous = st.workPosition;
    const gap = st.workTarget - previous;
    if (reduced || !st.easingPreview || Math.abs(gap) < 0.002) {
      st.workPosition = st.workTarget;
      st.easingPreview = false;
    } else {
      st.workPosition += gap * (1 - Math.exp(-dt * 8));
    }
    const left = Math.floor(st.workPosition);
    const right = Math.ceil(st.workPosition);
    st.motifA = layers[left] ?? LAYER.RING;
    st.motifB = layers[right] ?? LAYER.RING;
    st.morph = left === right ? 1 : st.workPosition - left;
    st.morphPrev = left === right ? 1 : clamp(previous - left, 0, 1);
    // 用户一旦开始滚出 Hero，赤日立即完全显现，不阻塞后续叙事
    const scrollIgnite = smooth(0.05, 0.25, scrollToU(st.scroll));
    st.ignite = reduced ? 1 : lerp(0.82, 1, Math.max(smooth(IGNITION_START, IGNITION_END, st.introT), scrollIgnite));
    // 清理已消散的过期冲击波脉冲（生命周期 2.2s）
    for (let i = st.pulses.length - 1; i >= 0; i--) {
      if (st.time - st.pulses[i].t >= 2.2) st.pulses.splice(i, 1);
    }
    if (st.pulses.length > 4) st.pulses.splice(0, st.pulses.length - 4);
  }

  function setTargetUniforms(P, F) {
    const u = P.u;
    gl.uniform1f(u.uIntroT, st.introT);
    gl.uniform3fv(u.uSunPos, F.sunPos);
    gl.uniform1f(u.uSunR, F.sunR);
    if (u.uHeroMode != null) gl.uniform1f(u.uHeroMode, st.heroMode);
    gl.uniformMatrix3fv(u.uDiskRot, false, diskRot);
    gl.uniform1f(u.uWorksW, F.worksW);
    gl.uniform1f(u.uStarW, F.starW);
    gl.uniform4fv(u.uOrbit, F.orbit);
    gl.uniform2fv(u.uOrbitTilt, F.orbitTilt);
    gl.uniform1f(u.uInspect, st.inspect);
    gl.uniform1f(u.uMorph, st.morph);
    if (u.uMorph0 != null) gl.uniform1f(u.uMorph0, st.morphPrev);
    gl.uniform1i(u.uMotifA, st.motifA);
    gl.uniform1i(u.uMotifB, st.motifB);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, R.motifs);
    gl.uniform1i(u.uMotifs, 2);
    gl.uniform3fv(u.uMotifCenter, [0, F.motifY, 0]);
    gl.uniform1f(u.uMotifScale, F.motifScale);
    gl.uniform3fv(u.uTextCenter, F.textCenter);
    gl.uniform3fv(u.uTextRight, F.textRight);
    gl.uniform3fv(u.uTextUp, F.textUp);
    gl.uniform1f(u.uTextScale, F.textScale);
    gl.uniform1f(u.uAmbientScale, F.ambientScale);
  }

  function drawFullscreen() { gl.drawArrays(gl.TRIANGLES, 0, 3); }

  function render(dt, infall = null) {
    if (!R || !R.scene) return;
    const F = frameState();
    const n = QUALITY[st.level].n;

    gl.bindVertexArray(R.vao);
    gl.disable(gl.CULL_FACE);
    // 预烘焙噪声纹理常驻绑定于 TEXTURE3，供 SIM / BG / SUN 共享采样
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, R.noise);

    const grav = st.pointerAct > 0.01 && !st.inspectAim && !reduced
      ? [...F.gp, (1.85 + 5.4 * st.pull) * st.pointerAct] : [0, 0, 0, 0];

    // 1) GPU 粒子流体/引力模拟
    if (!R.direct && !infall) {
      const src = R.state[st.ping], dst = R.state[1 - st.ping];
      gl.bindVertexArray(src.vao);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, dst.buffer);
      const P = R.sim; gl.useProgram(P.p);
      setTargetUniforms(P, F);
      gl.uniform1i(P.u.uNoise, 3);
      gl.uniform1f(P.u.uTime, st.time);
      gl.uniform1f(P.u.uDt, Math.max(dt, 1 / 240));
      gl.uniform1i(P.u.uTexW, TEX_W);
      const needVelDiff = (st.morph !== st.morphPrev || st.introT < 2.25 || Math.abs(st.scrollTarget - st.scroll) > 1.5e-3) ? 1 : 0;
      gl.uniform1i(P.u.uNeedVelDiff, needVelDiff);
      gl.uniform4fv(P.u.uGrav, grav);
      gl.uniform3fv(P.u.uCamFwd, F.f);
      gl.uniform3fv(P.u.uCamPos, F.pos);
      // 屏幕上的拖动向量投到相机平面，力随纵深和距离衰减。
      const dx = (st.pointerT[0] - st.pointer[0]) * F.aspect;
      const dy = st.pointerT[1] - st.pointer[1];
      gl.uniform3fv(P.u.uDrift, scl(add(scl(F.r, dx), scl(F.up, dy)), st.pull * 42));
      const pu = new Float32Array(16);
      for (let i = 0; i < 4; i++) {
        const q = st.pulses[i];
        if (q) { pu[i * 4] = q.p[0]; pu[i * 4 + 1] = q.p[1]; pu[i * 4 + 2] = q.p[2]; pu[i * 4 + 3] = q.t; }
        else pu[i * 4 + 3] = -100;
      }
      gl.uniform4fv(P.u.uPulse, pu);
      const tearing = smooth(0.55, 1.0, st.introT) * (1 - smooth(1.35, 2.25, st.introT));
      gl.uniform1f(P.u.uSwirl, 0.36 + tearing * 3.3);
      gl.uniform3fv(P.u.uDiskAxis, diskAxis);
      gl.uniform1f(P.u.uK, 4.4);
      gl.uniform1f(P.u.uDamp, 3.6);
      gl.uniform1f(P.u.uTurb, 0.50);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.endTransformFeedback();
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindVertexArray(R.vao);
      st.ping = 1 - st.ping;
    }

    const S0 = R.scene;
    const light = st.theme;

    // 2) 场景绘制：深空/和纸背景 → 赤日/朱砂印 → 粒子
    gl.bindFramebuffer(gl.FRAMEBUFFER, S0.fb.f);
    gl.viewport(0, 0, S0.w, S0.h);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);

    const sunVis = st.ignite;
    {
      const P = R.bg; gl.useProgram(P.p);
      gl.uniform1i(P.u.uNoise, 3);
      gl.uniform3fv(P.u.uCamPos, F.pos); gl.uniform3fv(P.u.uCamR, F.r); gl.uniform3fv(P.u.uCamU, F.up); gl.uniform3fv(P.u.uCamF, F.f);
      gl.uniform2f(P.u.uTanHalf, F.tanY * F.aspect, F.tanY);
      gl.uniform4fv(P.u.uDusk, F.dusk);
      gl.uniform1f(P.u.uTheme, light); gl.uniform1f(P.u.uTime, st.time); gl.uniform1f(P.u.uHorizon, F.horizon);
      gl.uniform3fv(P.u.uSunPos, F.sunPos); gl.uniform1f(P.u.uSunR, F.sunR); gl.uniform1f(P.u.uSunVis, sunVis);
      gl.uniform1f(P.u.uHeroMode, st.heroMode);
      gl.uniform2f(P.u.uRes, S0.w, S0.h);
      drawFullscreen();
    }

    // 赤日（写入球体深度供后盘遮挡）
    // 日冕位于远平面，允许等于已清空的深度；只有日食暗面会写入更近的深度。
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (st.heroMode === 0) {
      const P = R.sun; gl.useProgram(P.p);
      const rw = F.sunR * st.ignite;
      const extent = 2.05;
      gl.uniform1i(P.u.uNoise, 3);
      gl.uniform3fv(P.u.uSunPos, F.sunPos); gl.uniform3fv(P.u.uCamR, F.r); gl.uniform3fv(P.u.uCamU, F.up); gl.uniform3fv(P.u.uCamF, F.f);
      gl.uniform3fv(P.u.uCamPos, F.pos);
      gl.uniform1f(P.u.uSunRw, rw); gl.uniform1f(P.u.uExtent, extent);
      gl.uniformMatrix4fv(P.u.uVP, false, F.vp);
      gl.uniform1f(P.u.uTime, st.time); gl.uniform1f(P.u.uTheme, light);
      gl.uniform1f(P.u.uFlare, st.flare);
      gl.uniform1f(P.u.uHorizon, F.horizon);
      gl.uniform2f(P.u.uCorona, st.pointer[0] * 0.11 * st.pointerAct, st.pointer[1] * 0.11 * st.pointerAct);
      if (rw > 0.001) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // 粒子（统一 ONE, ONE_MINUS_SRC_ALPHA：暗色 alpha=0 纯加法发光，亮色预乘水墨叠印）
    gl.depthFunc(gl.LESS); gl.depthMask(false);
    {
      const P = R.part; gl.useProgram(P.p);
      setTargetUniforms(P, F);
      if (!R.direct) gl.bindVertexArray(R.state[st.ping].vao);
      gl.uniform1i(P.u.uTexW, TEX_W);
      gl.uniformMatrix4fv(P.u.uVP, false, F.vp);
      gl.uniform1f(P.u.uViewH, S0.h);
      gl.uniform4fv(P.u.uDusk, F.dusk);
      gl.uniform3fv(P.u.uInfall, infall || [0, 0, 0]);
      gl.uniform1f(P.u.uProjY, F.proj[5]);
      gl.uniform1f(P.u.uAspect, F.aspect);
      gl.uniform3fv(P.u.uSunScr, F.sunScr);
      gl.uniform1f(P.u.uSize, 0.0138);
      gl.uniform1f(P.u.uFocus, F.focusDist);
      gl.uniform1f(P.u.uAperture, F.aperture);
      const countGain = Math.pow(MAX_N / n, 0.78);
      const crossing = smooth(0.06, 0.24, F.u) * (1 - smooth(0.32, 0.60, F.u));
      const closeGain = 1 - st.inspect * 0.43 * (1 - smooth(0.5, 1.15, F.aspect));
      const particleGain = (0.29 + 0.27 * F.worksW + 0.23 * F.starW + 0.57 * crossing) * closeGain;
      gl.uniform1f(P.u.uIntensity, particleGain * countGain * (R.direct ? 1.15 : 1.0));
      gl.uniform1f(P.u.uTheme, light);
      gl.uniform1f(P.u.uHorizon, F.horizon);
      gl.uniform1f(P.u.uTime, st.time);
      gl.uniform3fv(P.u.uCamPos, F.pos);
      gl.uniform4fv(P.u.uGrav, grav);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.bindVertexArray(R.vao);
    }
    gl.disable(gl.DEPTH_TEST);

    // 3) 4 级 Dual-Kawase / 13-tap 电影感 Bloom（纯亮色稳态跳过全部 Bloom pass）
    const useBloom = light < 0.98 && light <= 0.999 && R.mips.length > 0;
    gl.disable(gl.BLEND);
    if (useBloom) {
      let src = S0.tex, sw = S0.w, sh = S0.h;
      const P = R.down; gl.useProgram(P.p);
      gl.uniform1f(P.u.uThreshold, 0.82); gl.uniform1f(P.u.uKnee, 0.44);
      for (let i = 0; i < R.mips.length; i++) {
        const m = R.mips[i];
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb.f);
        gl.viewport(0, 0, m.w, m.h);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(P.u.uSrc, 0);
        gl.uniform2f(P.u.uTexel, 1 / sw, 1 / sh);
        gl.uniform1f(P.u.uPrefilter, i === 0 ? 1 : 0);
        drawFullscreen();
        src = m.tex; sw = m.w; sh = m.h;
      }
      const U = R.up; gl.useProgram(U.p);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = R.mips.length - 1; i > 0; i--) {
        const from = R.mips[i], to = R.mips[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb.f);
        gl.viewport(0, 0, to.w, to.h);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(U.u.uSrc, 0);
        gl.uniform2f(U.u.uTexel, 1 / from.w, 1 / from.h);
        gl.uniform1f(U.u.uRadius, 1.22);
        drawFullscreen();
      }
      gl.disable(gl.BLEND);
    }

    // 4) 后处理合成：引力透镜折射、镜头色差、Filmic 色调映射、胶片颗粒与暗角
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    {
      const P = R.comp; gl.useProgram(P.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S0.tex); gl.uniform1i(P.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, useBloom ? R.mips[0].tex : S0.tex); gl.uniform1i(P.u.uBloom, 1);
      gl.uniform2f(P.u.uRes, canvas.width, canvas.height);
      gl.uniform3fv(P.u.uSunScr, F.sunScr);
      gl.uniform1f(P.u.uLens, 0.15 * (1 - 0.75 * light) * (1 - F.horizon));
      gl.uniform1f(P.u.uCA, (0.003 + st.caKick * 0.012) * (1 - 0.65 * light));
      gl.uniform1f(P.u.uBloomI, 0.58);
      gl.uniform1f(P.u.uGrain, reduced ? 0.025 : 0.034);
      gl.uniform1f(P.u.uVig, 0.82);
      gl.uniform1f(P.u.uTheme, light);
      gl.uniform1f(P.u.uTime, reduced ? 0.37 : st.time);
      gl.uniform1f(P.u.uExposure, 1.0);
      gl.uniform1f(P.u.uUseBloom, useBloom ? 1 : 0);
      drawFullscreen();
    }
    gl.bindVertexArray(null);

    if (!st.ready) {
      st.ready = true;
      // 等首帧实际完成后再切换背景。这样预热作品入口时不会在主线程等 GPU。
      const submitted = generation;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const painted = () => {
        if (st.destroyed || st.failed || submitted !== generation || gl.isContextLost()) return;
        if (sync && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          requestAnimationFrame(painted);
          return;
        }
        if (sync) gl.deleteSync(sync);
        onReady();
      };
      requestAnimationFrame(painted);
    }
  }

  // ---------------- 循环控制与动态帧率节流（活跃 60fps / 静止 30fps） ----------------
  function running() { return !st.destroyed && !st.failed && !st.paused && !st.hidden && !!R && !gl.isContextLost(); }

  function isActiveMode(now) {
    return (
      st.introT < 2.25 ||
      Math.abs(st.scrollTarget - st.scroll) > 4e-4 ||
      st.workPosition !== st.workTarget ||
      (now - st.pointerLast) < 2000 ||
      st.pulses.length > 0 ||
      st.dragging || st.pull > 0.01 || !!st.inspectAim || st.inspect > 0.005 ||
      now < st.wakeUntil
    );
  }

  function wake60(ms = 1200) {
    if (reduced) return;
    const now = performance.now();
    st.wakeUntil = Math.max(st.wakeUntil, now + ms);
    if (st.nextDue > now + 1000 / 60) st.nextDue = now;
  }

  function frame(now) {
    st.raf = 0;
    if (!running()) return;
    const active = isActiveMode(now);
    const interval = active ? (1000 / 60) : (1000 / 30);
    if (!reduced && st.last && now < st.nextDue - 1.2) {
      st.raf = requestAnimationFrame(frame);
      return;
    }
    const dtMs = st.last ? (now - st.last) : interval;
    const sampleOk = active && st.wasActive && st.last > 0;
    st.last = now;
    if (st.introStart === null) st.introStart = now;
    st.wasActive = active;
    if (!st.nextDue || now - st.nextDue > interval) st.nextDue = now + interval;
    else st.nextDue += interval;

    const dt = Math.min(dtMs / 1000, 1 / 20);
    try {
      update(dt, now);
      render(dt);
    } catch (e) {
      fail(e);
      return;
    }
    if (sampleOk) adaptQuality(dtMs, now, active);
    if (!reduced) st.raf = requestAnimationFrame(frame);
  }
  function startLoop() {
    if (st.raf || !running()) return;
    st.last = 0;
    st.nextDue = 0;
    st.raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (st.raf) cancelAnimationFrame(st.raf);
    st.raf = 0;
  }
  function requestRender() {
    if (reduced) startLoop();
  }

  // ---------------- 事件与上下文恢复 ----------------
  function onVis() {
    st.hidden = document.visibilityState === 'hidden';
    if (st.hidden) stopLoop();
    else { st.frameTimes.length = 0; startLoop(); if (reduced) requestRender(); }
  }
  function onLost(e) {
    e.preventDefault();
    generation++;
    st.ready = false;
    R = null;
    stopLoop();
    st.restoreTimer = setTimeout(() => {
      if (gl.isContextLost()) fail(new Error('WebGL 上下文丢失且未恢复'));
    }, 4000);
  }
  function onRestored() {
    clearTimeout(st.restoreTimer);
    st.ping = 0;
    st.introT = 99; st.introStart = -1e9; st.igniteBurstDone = true; st.ignite = 1;
    initGL().catch(fail);
  }
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);
  if (!viewport) {
    document.addEventListener('visibilitychange', onVis);
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }
  }

  // ---------------- 对外接口 ----------------
  function setScroll(p) {
    st.scrollTarget = clamp(+p || 0, 0, 1);
    if (!st.ready) st.scroll = st.scrollTarget;
    wake60(1200);
    requestRender();
  }
  function setSections(map) {
    if (!map) return;
    const s = st.sections;
    if (Number.isFinite(map.textBottom)) s.textBottom = map.textBottom;
    for (const k of ['hero', 'works', 'about']) {
      const v = map[k];
      if (Array.isArray(v) && v.length === 2 && isFinite(v[0]) && isFinite(v[1])) s[k] = [+v[0], +v[1]];
    }
    requestRender();
  }
  function setHeroAim(x, y, scale = 1) {
    if (![x, y, scale].every(Number.isFinite)) return;
    st.heroAim = [clamp(x, 0, 1), clamp(y, 0, 1), clamp(scale, 0.1, 1)];
    requestRender();
  }
  function setPointer(nx, ny) {
    st.pointerT = [clamp(+nx || 0, -1, 1), clamp(+ny || 0, -1, 1)];
    st.pointerLast = performance.now();
    wake60(2000);
  }
  function holdGravity(x, y) {
    if (reduced || !R) return;
    st.dragging = true;
    setPointer(x, y);
  }
  function releaseGravity(cancelled = false) {
    if (!st.dragging) return;
    st.dragging = false;
    if (!cancelled) pulse(...st.pointerT);
  }
  function pulse(nx, ny) {
    if (reduced || !R) return;
    st.pulses.push({ p: rayToWorld(clamp(+nx || 0, -1, 1), clamp(+ny || 0, -1, 1)), t: st.time });
    st.flare = Math.max(st.flare, 0.55);
    st.caKick = Math.max(st.caKick, 0.72);
    wake60(2000);
  }
  function setInspection(x, y) {
    if (reduced) return;
    st.inspectAim = x === null ? null : [clamp(x, -1, 1), clamp(y, -1, 1)];
    wake60(1000);
  }
  function setWorkPosition(position, preview = false) {
    const next = clamp(position, -1, layers.length - 1);
    if (st.workTarget === next && st.hoverPreview === preview) return;
    st.easingPreview = preview || st.hoverPreview;
    st.hoverPreview = preview;
    st.workTarget = next;
    if (reduced) requestRender();
    else wake60(650);
  }
  function setHeroMode(mode) {
    st.heroMode = mode === '1b' ? 1 : 0;
    wake60(1400);
    requestRender();
  }
  function setTheme(theme) {
    st.theme = theme === 'light' ? 1 : 0;
    wake60(1000);
    requestRender();
  }
  // 只改变投影，不写回模拟缓冲。Esc 可立即恢复点击时的星环。
  function drawInfall(x, y, t) {
    if (!st.ready || st.failed || st.destroyed || !R?.scene || gl.isContextLost()) return;
    render(0, [2 * x - 1, 1 - 2 * y, t]);
  }
  function setPaused(b) {
    st.paused = !!b;
    if (st.paused) stopLoop(); else startLoop();
  }
  function destroy() {
    if (st.destroyed) return;
    st.destroyed = true;
    stopLoop();
    clearTimeout(st.restoreTimer);
    if (canvas) {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    if (ro) ro.disconnect();
    else if (typeof window !== 'undefined') window.removeEventListener('resize', resize);
    try { if (gl && !gl.isContextLost()) freeAll(); } catch (e) { /* 销毁阶段 GL 已不可用时无需处理 */ }
  }

  initGL().catch(fail);
  return api;
}

// 只在主页面取一次已加载字体的字形，传给离屏画布，避免工作线程回退到系统字体。
export async function mountHome3D(canvas, opts) {
  if (document.fonts?.load && !document.fonts.check('700 248px "Space Grotesk"')) {
    const font = document.fonts.load('700 248px "Space Grotesk"');
    try {
      await Promise.race([font, new Promise(resolve => setTimeout(resolve, 500))]);
    } catch (err) {
      console.warn('[home3d] 字形使用系统字体', err);
    }
  }
  const textLayer = buildTextLayer(MAX_N);
  if (!canvas.transferControlToOffscreen || !window.Worker) {
    return createHome3D(canvas, { ...opts, textLayer });
  }

  // 先等模块可用再交出画布。模块被拦截时仍可在原画布上渲染。
  let worker;
  let surface;
  try {
    worker = new Worker(new URL('./renderer.js?v=3', import.meta.url), { type: 'module' });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('离屏渲染线程未响应')), 4500);
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data === 'ready') resolve();
        else reject(new Error('离屏画布不可用'));
      };
      worker.onerror = event => {
        clearTimeout(timeout);
        reject(event);
      };
    });
    surface = canvas.transferControlToOffscreen();
  } catch (err) {
    worker?.terminate();
    console.warn('[home3d] 使用主线程渲染', err);
    return createHome3D(canvas, { ...opts, textLayer });
  }

  const viewport = () => ({
    width: canvas.clientWidth, height: canvas.clientHeight, dpr: devicePixelRatio,
    coarse: matchMedia('(pointer: coarse)').matches,
  });
  const { onReady, onFail, ...options } = opts;
  worker.onerror = (event) => onFail(new Error(event.message));
  worker.onmessage = ({ data }) => {
    if (data === 'painted') onReady();
    else if (data.error) onFail(new Error(data.error));
  };
  worker.postMessage(['init', surface, { ...options, viewport: viewport(), textLayer }], [surface, textLayer.buffer]);
  const send = (method, ...args) => worker.postMessage([method, ...args]);
  const resize = () => send('resize', viewport());
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  const api = { resize, destroy() { observer?.disconnect(); worker.terminate(); } };
  for (const method of ['setScroll', 'setSections', 'setHeroAim', 'setHeroMode', 'setPointer', 'pulse',
    'holdGravity', 'releaseGravity', 'setInspection', 'setWorkPosition', 'setTheme', 'setPaused', 'drawInfall']) {
    api[method] = (...args) => send(method, ...args);
  }
  return api;
}

export default createHome3D;
