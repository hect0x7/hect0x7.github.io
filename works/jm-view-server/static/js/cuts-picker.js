/* Range selection for a favorite or an existing clip in the edition editor. */
(function () {
  'use strict';
  const mark = icon('clapper');

  async function request(url, method, data, signal) {
    const options = {method: method || 'GET', cache: 'no-store', signal};
    if (data) {
      options.headers = {'Content-Type': 'application/json'};
      options.body = JSON.stringify(data);
    }
    let response;
    try {
      response = await fetch(url, options);
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new Error('连接中断，请检查服务器后重试');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const error = new Error(result && result.error || '无法读取选集，请刷新后重试');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function thumbnail(path) {
    return JmvMock.imageUrl(path);
  }

  function open(source, edit, preferredId) {
    if (document.getElementById('cutPicker')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'cutPicker';
    dialog.className = 'cut-picker';
    dialog.setAttribute('aria-labelledby', 'cutPickerTitle');
    dialog.innerHTML = `
      <form>
        <header>
          <span class="cut-picker-symbol">${mark}</span>
          <h2 id="cutPickerTitle">${edit ? '调整片段' : '选择页码'}</h2>
          <button class="btn btn-ghost btn-icon" type="button" data-dismiss aria-label="关闭">${icon('x')}</button>
        </header>
        <fieldset hidden>
          <div>
            <div class="cut-picker-source"><b></b><span></span></div>
            <div class="cut-picker-strip">
              <button type="button" data-scroll="-1" aria-label="查看前面的页">${icon('chevronRight')}</button>
              <div class="cut-picker-frames"></div>
              <button type="button" data-scroll="1" aria-label="查看后面的页">${icon('chevronRight')}</button>
            </div>
            <div class="cut-picker-presets">
              <button type="button" data-range="single">仅此页</button>
              <button type="button" data-range="nearby">前后各 2 页</button>
              <button type="button" data-range="all">整本</button>
            </div>
          </div>
          <div>
            <div class="cut-picker-range">
              <label>起始页<input class="input" id="cutStart" required type="number" min="1" inputmode="numeric"></label>
              <span aria-hidden="true">—</span>
              <label>结束页<input class="input" id="cutEnd" required type="number" min="1" inputmode="numeric"></label>
              <output aria-live="polite"></output>
            </div>
            <div class="cut-picker-destination" ${edit ? 'hidden' : ''}>
              <label>保存到<select class="input" id="cutDestination"></select></label>
              <label hidden>选集名称<input class="input" id="cutNewTitle" placeholder="给这本选集起个名字" maxlength="64" autocomplete="off"></label>
            </div>
          </div>
        </fieldset>
        <p class="cut-picker-status" role="status">正在读取原本…</p>
        <footer>
          <button type="button" class="btn btn-outline" data-dismiss>取消</button>
          <button type="button" class="btn btn-outline" id="cutReload" hidden>重新读取</button>
          <button type="submit" class="btn btn-primary" id="cutSubmit" disabled>保存片段</button>
        </footer>
      </form>`;
    document.body.appendChild(dialog);
    const $ = selector => dialog.querySelector(selector);
    const fields = $('fieldset');
    const first = $('#cutStart');
    const last = $('#cutEnd');
    const destination = $('#cutDestination');
    const name = $('#cutNewTitle');
    const status = $('.cut-picker-status');
    const submit = $('#cutSubmit');
    const reload = $('#cutReload');
    const frames = $('.cut-picker-frames');
    const controller = new AbortController();
    const small = window.matchMedia('(max-width: 460px), (min-width: 580px) and (max-width: 760px) and (max-height: 660px)');
    let album, cuts, startFrame, saving = false, rangeIssue = '';

    function note(text, error) {
      status.textContent = text;
      status.classList.toggle('is-error', !!error);
    }
    function handleError(error) {
      if (!dialog.open || error.name === 'AbortError') return;
      note(error.message, true);
      if (!album || error.status === 409 || error.status === 404) {
        reload.hidden = false;
        submit.disabled = true;
      }
    }
    function paintFrames(center) {
      const count = small.matches ? 3 : 5;
      startFrame = Math.max(1, Math.min(album.paths.length - count + 1, center - Math.floor(count / 2)));
      frames.replaceChildren();
      for (let page = startFrame; page <= Math.min(album.paths.length, startFrame + count - 1); page++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.page = String(page);
        button.setAttribute('aria-label', '选取当前页至原本第 ' + page + ' 页');
        const image = new Image();
        image.alt = '';
        image.src = thumbnail(album.paths[page - 1]);
        const number = document.createElement('span');
        number.textContent = page;
        button.append(image, number);
        frames.appendChild(button);
      }
      $('[data-scroll="-1"]').disabled = startFrame === 1;
      $('[data-scroll="1"]').disabled = startFrame + count > album.paths.length;
    }
    function update() {
      const start = first.valueAsNumber, end = last.valueAsNumber;
      const valid = first.validity.valid && last.validity.valid && start <= end;
      $('output').textContent = valid ? '共 ' + (end - start + 1) + ' 页' : '页码无效';
      submit.disabled = !valid || !reload.hidden || fields.disabled || saving ||
        !!rangeIssue || destination.value === 'missing';
      submit.textContent = edit ? '保存修改' : !destination.value ? '创建并加入' : '添加片段';
      frames.querySelectorAll('button').forEach(button => {
        const page = Number(button.dataset.page);
        button.setAttribute('aria-pressed', String(valid && page >= start && page <= end));
      });
      dialog.querySelectorAll('[data-range]').forEach(button => {
        const range = preset(button.dataset.range);
        button.setAttribute('aria-pressed', String(!button.hidden && start === range[0] && end === range[1]));
      });
    }
    function preset(kind) {
      if (kind === 'all') return [1, album.paths.length];
      const radius = kind === 'nearby' ? 2 : 0;
      return [Math.max(1, album.current - radius), Math.min(album.paths.length, album.current + radius)];
    }
    function selectionNote() {
      if (!reload.hidden) return;
      const targetIssue = destination.value === 'missing' ? '原选集已失效，请重新选择保存位置。' : '';
      if (targetIssue || rangeIssue) note(targetIssue + rangeIssue, true);
      else if (edit) note('按原本顺序选页，保存后替换此片段。');
      else {
        const target = cuts.find(cut => cut.id === destination.value);
        note(target ? '将添加到「' + target.title + '」末尾。' : '确认后创建选集，之后可以继续添加其他作品的片段。');
      }
    }
    function restoreRange(paths) {
      // The stored clip is a snapshot. Reusing its old page numbers could silently
      // include newly inserted pages or drop surviving pages after a deletion.
      const wanted = new Set(paths);
      let start = -1, end = -1;
      album.paths.forEach((path, index) => {
        if (!wanted.has(path)) return;
        if (start === -1) start = index;
        end = index;
      });
      first.value = start < 0 ? album.current : start + 1;
      last.value = end < 0 ? album.current : end + 1;
      const intact = start >= 0 && end - start + 1 === paths.length &&
        paths.every((path, index) => path === album.paths[start + index]);
      rangeIssue = intact ? '' : '原图缺失或页序有变，请点选缩略图或重新设置范围。';
    }
    function confirmRange() {
      if (rangeIssue) {
        rangeIssue = '';
        selectionNote();
      }
      update();
    }
    function select(start, end) {
      first.value = start;
      last.value = end;
      confirmRange();
    }
    function onResize() {
      if (!album) return;
      paintFrames(album.current);
      update();
    }
    function chooseTarget() {
      const isNew = !edit && !destination.value;
      name.parentElement.hidden = !isNew;
      name.required = isNew;
      selectionNote();
      update();
    }
    async function load() {
      reload.hidden = true;
      submit.disabled = fields.disabled = true;
      note('正在读取原本…');
      try {
        const data = await request('/api/cuts?source=' + encodeURIComponent(source), 'GET', null, controller.signal);
        if (!dialog.open) return;
        // The editor owns the target. Never silently redirect a clip to another edition.
        const previous = album ? destination.value : preferredId || '';
        const firstLoad = !album;
        const previousPages = album && album.version !== data.album.version
          ? album.paths.slice(first.valueAsNumber - 1, last.valueAsNumber) : null;
        if (!album) first.value = last.value = data.album.current;
        album = data.album;
        cuts = data.cuts;
        if (edit) restoreRange(edit.item.paths);
        else if (previousPages) restoreRange(previousPages);
        destination.replaceChildren();
        const missingTarget = previous && !cuts.some(cut => cut.id === previous);
        if (missingTarget) {
          const prompt = new Option('请选择保存位置', 'missing');
          prompt.disabled = true;
          destination.add(prompt);
        }
        cuts.forEach(cut => destination.add(new Option(cut.title + ' · ' + cut.pages + ' 页', cut.id)));
        destination.add(new Option('＋ 新建选集', ''));
        destination.parentElement.hidden = !missingTarget;
        destination.value = missingTarget ? 'missing' : previous;
        if (firstLoad && !edit) {
          const titles = new Set(cuts.map(cut => cut.title));
          name.value = '我的选集';
          for (let n = 2; titles.has(name.value); n++) name.value = '我的选集 ' + n;
        }
        $('.cut-picker-source b').textContent = album.title;
        $('.cut-picker-source span').textContent = '原本第 ' + album.current + ' / ' + album.paths.length + ' 页';
        first.max = last.max = album.paths.length;
        fields.hidden = fields.disabled = false;
        const nearby = preset('nearby');
        $('[data-range="nearby"]').hidden = nearby[0] === 1 && nearby[1] === album.paths.length;
        $('[data-range="all"]').hidden = album.paths.length === 1;
        paintFrames(album.current);
        chooseTarget();
      } catch (error) {
        handleError(error);
        reload.hidden = false;
      }
    }
    $('form').addEventListener('submit', async event => {
      event.preventDefault();
      if (saving || submit.disabled || !album) return;
      const clip = {source, start: first.valueAsNumber, end: last.valueAsNumber, version: album.version};
      const target = edit ? edit.cut : cuts.find(cut => cut.id === destination.value);
      if (!target && !name.value.trim()) {
        note('请填写选集名称', true);
        name.focus();
        return;
      }
      const data = target ? {revision: target.revision, action: edit ? 'replace' : 'append', clip}
                          : {title: name.value.trim(), clip};
      if (edit) data.item = edit.item.id;
      saving = true;
      fields.disabled = submit.disabled = true;
      dialog.querySelectorAll('[data-dismiss]').forEach(button => { button.disabled = true; });
      note('正在保存…');
      try {
        const result = await request('/api/cuts' + (target ? '/' + target.id : ''), target ? 'PUT' : 'POST', data);
        dialog.close();
        window.dispatchEvent(new CustomEvent('jmv:cut-saved', {detail: result.cut}));
        toast(edit ? '片段已更新' : '已加入「' + result.cut.title + '」', 'success');
      } catch (error) {
        saving = false;
        fields.disabled = submit.disabled = false;
        dialog.querySelectorAll('[data-dismiss]').forEach(button => { button.disabled = false; });
        handleError(error);
      }
    });
    [first, last].forEach(input => {
      input.addEventListener('input', () => {
        const page = input.valueAsNumber;
        if (input.validity.valid) {
          if (!frames.querySelector('[data-page="' + page + '"]')) paintFrames(page);
        }
        confirmRange();
      });
    });
    name.addEventListener('focus', () => name.select(), {once: true});
    destination.addEventListener('change', () => {
      chooseTarget();
      if (!destination.value) name.focus();
    });
    reload.addEventListener('click', () => {
      if (edit) location.reload();
      else load();
    });
    dialog.addEventListener('click', event => {
      if (saving) return;
      if (event.target === dialog || event.target.closest('[data-dismiss]')) return dialog.close();
      const button = event.target.closest('button');
      if (!button || !album) return;
      const {page, range, scroll} = button.dataset;
      if (page) select(Math.min(+page, album.current), Math.max(+page, album.current));
      if (range) { paintFrames(album.current); select(...preset(range)); }
      if (scroll) {
        const count = frames.childElementCount;
        paintFrames(startFrame + Math.floor(count / 2) + count * Number(scroll));
        update();
      }
    });
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      controller.abort();
      small.removeEventListener('change', onResize);
      dialog.remove();
    });
    small.addEventListener('change', onResize);
    dialog.showModal();
    load();
  }

  window.JmvCuts = {open, request, thumbnail};
})();
