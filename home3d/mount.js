import { buildTextLayer, MAX_N } from './motifs.js?v=16';

// 只在主页面取一次已加载字体的字形，传给离屏画布，避免工作线程回退到系统字体。
async function prepareText() {
  if (document.fonts?.load && !document.fonts.check('700 248px "Space Grotesk"')) {
    const font = document.fonts.load('700 248px "Space Grotesk"');
    try {
      await Promise.race([font, new Promise(resolve => setTimeout(resolve, 500))]);
    } catch (err) {
      console.warn('[home3d] 字形使用系统字体', err);
    }
  }
  return buildTextLayer(MAX_N);
}

// 主线程准备字体时，工作线程并行加载引擎和着色器。只有不支持离屏渲染时才在这里加载引擎。
export async function mountHome3D(canvas, opts, forceMain = false) {
  const { onReady, onFail, onDrawing, ...options } = opts;
  const text = prepareText();
  async function renderOnPage() {
    const [{ createHome3D }, textLayer] = await Promise.all([import('./engine.js?v=23'), text]);
    onDrawing();
    return createHome3D(canvas, { ...options, onReady, onFail, textLayer });
  }
  if (forceMain || !canvas.transferControlToOffscreen || !window.Worker) return renderOnPage();

  let worker, surface, textLayer;
  try {
    worker = new Worker(new URL('./renderer.js?v=4', import.meta.url), { type: 'module' });
    const ready = new Promise((resolve, reject) => {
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
    [textLayer] = await Promise.all([text, ready]);
    surface = canvas.transferControlToOffscreen();
  } catch (err) {
    worker?.terminate();
    console.warn('[home3d] 使用主线程渲染', err);
    return renderOnPage();
  }

  onDrawing();
  const viewport = () => ({
    width: canvas.clientWidth, height: canvas.clientHeight, dpr: devicePixelRatio,
    coarse: matchMedia('(pointer: coarse)').matches,
  });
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
  const api = { offscreen: true, resize, destroy() { observer?.disconnect(); worker.terminate(); } };
  for (const method of ['setScroll', 'setSections', 'setHeroAim', 'setHeroMode', 'setPointer', 'pulse',
    'holdGravity', 'releaseGravity', 'setInspection', 'setWorkPosition', 'setTheme', 'setPaused', 'drawInfall']) {
    api[method] = (...args) => send(method, ...args);
  }
  return api;
}
