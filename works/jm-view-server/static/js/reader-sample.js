// 仅在内置跨页示例上展示引导，优先保留指定跳页和自定义排版。
(() => {
  'use strict';
  if (readerConfig.cut || readerConfig.favorites || readerEntry.has('image') || readerEntry.has('from') ||
      rawPages.length !== 4 || readerConfig.albumPath !== window.JMV_VFS_SEED?.sampleFolder) return;

  const sources = rawPages.map(page => JmvMock.previewUrl(page.querySelector('.page-img')));
  if (!sources.every((src, i) => new URL(src, document.baseURI).href ===
      new URL('static/sample/0' + (i + 1) + '.webp', document.baseURI).href)) return;

  const guide = document.getElementById('readerSampleTemplate').content.firstElementChild;
  const read = guide.querySelector('#readerSampleRead');
  const halves = Array.from(guide.querySelectorAll('img'));
  const proof = document.getElementById('readerGridProof');

  // 支持原始四页和校对后在第 3 页前留空的排版。
  function isSampleOrder() {
    const pages = pageSequence.length === 5 && pageSequence[2].type === 'blank'
      ? pageSequence.filter(item => item.type === 'page') : pageSequence;
    return pages.length === 4 && pages.every((item, i) => item.pageIndex === i);
  }

  function dismiss() {
    guide.remove();
    proof.removeAttribute('aria-describedby');
    window.removeEventListener('jmv:reader-grid-update', update);
  }

  function update() {
    if (!isGridDoublePreview || readingDirection !== 'ltr' || !isSampleOrder()) return dismiss();
    const joined = buildDoubleGroups().some(group => group.slots[0] === 2 && group.slots[1] === 3);
    // 从提示动画的当前姿态合拢，动画中途点击也不会跳帧。
    if (joined && !guide.classList.contains('is-joined') && guide.classList.contains('is-ready')) {
      halves.forEach(img => img.style.setProperty('--sample-start', getComputedStyle(img).transform));
    }
    guide.classList.toggle('is-joined', joined);
    if (joined) proof.removeAttribute('aria-describedby');
    else proof.setAttribute('aria-describedby', 'readerSampleHint');
  }

  document.addEventListener('DOMContentLoaded', async () => {
    // 等待已保存的顺序恢复。示例排版不写入其他书共用的阅读偏好。
    if (window.JmvSync) await JmvSync.ready;
    if (!readerInitialized || readerHasInteracted || !isSampleOrder()) return;
    applyReadingDirection('ltr', false);
    setReaderMode('double', { persist: false, initial: true });
    isGridDoublePreview = true;
    // 刷新时沿用缩略图已有的历史记录，让返回键只关闭一次画板。
    if (history.state?.jmvReaderGrid) readerGridHistoryActive = true;
    openReaderGrid();

    readerGrid.before(guide);
    update();
    window.addEventListener('jmv:reader-grid-update', update);
    window.addEventListener('jmv:reader-grid-close', dismiss, { once: true });
    read.onclick = () => {
      closeReaderGrid({ afterClose: () => gotoPage(2) });
    };
    halves.forEach((img, i) => { img.src = sources[i + 2]; });
    Promise.all(halves.map(img => img.decode())).then(() => guide.classList.add('is-ready'), dismiss);

    requestAnimationFrame(() => {
      if (readerHasInteracted || !guide.isConnected) return;
      const focus = guide.classList.contains('is-joined') ? read : proof;
      focus.focus({ preventScroll: true });
      readerGrid.scrollTop = readerGrid.scrollHeight;
    });
  }, { once: true });
})();
