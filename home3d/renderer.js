// 页面负责交互与布局，离屏画布负责粒子模拟和绘制。
import { createHome3D } from './engine.js?v=25';

let renderer;
self.onmessage = ({ data: [method, ...args] }) => {
  if (method === 'init') {
    const [canvas, options] = args;
    renderer = createHome3D(canvas, {
      ...options,
      onReady: () => self.postMessage('painted'),
      onFail: err => self.postMessage({ error: err.message }),
    });
  } else {
    renderer[method](...args);
  }
};
self.postMessage(typeof requestAnimationFrame === 'function' && typeof OffscreenCanvas === 'function' ? 'ready' : 'unavailable');
