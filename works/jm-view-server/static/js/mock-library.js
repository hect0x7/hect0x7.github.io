/* 在线演示只读取示例文件系统。选集保存页序和路径，导出时再按顺序装入原图。 */
(function (mock) {
  'use strict';

  class LibraryError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  }

  function available(fs, path) {
    const node = fs.nodes[path];
    return node && node.type === 'file' && mock.isImageName(node.name);
  }

  function album(fs, path) {
    const images = mock.getDirectImageEntries(fs, path).map(entry => entry.path);
    const title = mock.baseName(path) || path;
    const rawMeta = mock.readDirMetadata ? mock.readDirMetadata(fs, path) : null;
    const summary = (rawMeta && mock.summarizeMetadata) ? mock.summarizeMetadata(rawMeta, title, images.length) : null;
    return {path, title, images, meta: summary};
  }

  function sourceBook(fs, source) {
    if (!available(fs, source)) throw new LibraryError('原图已移动或删除', 404);
    const book = album(fs, mock.parentPath(source));
    book.index = book.images.indexOf(source);
    if (book.index < 0) throw new LibraryError('无法读取原本目录', 404);
    return book;
  }

  function shuffle(values) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }

  function preview(book, previous) {
    const {images, path, title} = book;
    const candidates = images.map((_, i) => i + 1);
    const pages = previous
      ? shuffle(candidates.filter(n => !previous.has(n))).concat(shuffle(candidates.filter(n => previous.has(n))))
      : [1, ...shuffle(candidates.slice(1))];
    const previews = pages.slice(0, 4).sort((a, b) => a - b).map(page => ({page, path: images[page - 1]}));
    const result = {title, path, count: images.length, cover: images[0], previews};
    if (book.meta) {
      result.display_title = book.meta.display_title || title;
      if (book.meta.album_id) result.album_id = book.meta.album_id;
      if (book.meta.authors && book.meta.authors.length) result.authors = book.meta.authors;
      if (book.meta.tags && book.meta.tags.length) result.tags = book.meta.tags;
      result.meta = book.meta;
    }
    return result;
  }

  function blindbox(fs, query) {
    const root = mock.resolveLegacyPath(query.get('path') || fs.defaultPath);
    if (fs.nodes[root]?.type !== 'dir') throw new LibraryError('找不到该目录，请重新选择', 404);
    if (query.get('refresh') === '1') {
      const book = album(fs, root);
      if (!book.images.length) throw new LibraryError('本书没有可试读的图片，请换一本', 404);
      const excluded = (query.get('exclude') || '').split(',').map(Number);
      if (excluded.length > 4 || excluded.some(n => !Number.isInteger(n) || n < 1)) {
        throw new LibraryError('请提供最多四个有效页码');
      }
      return preview(book, new Set(excluded));
    }
    // 只枚举真实目录，首页快捷方式不重复抽取同一本书。
    const prefix = root === '/' ? '/' : root + '/';
    const folders = Object.keys(fs.nodes).filter(path => fs.nodes[path].type === 'dir' &&
      (path === root || path.startsWith(prefix) && path.slice(prefix.length).split('/').length <= 5));
    const candidates = shuffle(folders).slice(0, 128).map(path => album(fs, path)).filter(book => book.images.length);
    const books = candidates.filter(book => book.images.length > 1);
    const pool = books.length ? books : candidates;
    return {albums: pool.slice(0, 48).map(book => preview(book)), limited: folders.length > 128 || pool.length > 48};
  }

  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  }

  function loadCuts() {
    const raw = localStorage.getItem(mock.CUTS_KEY);
    if (raw === null) return [];
    let cuts;
    try { cuts = JSON.parse(raw); } catch (error) {
      throw new LibraryError('浏览器中的选集无法读取，已保留原记录', 500);
    }
    if (!Array.isArray(cuts) || cuts.some(cut => !cut?.id || !Array.isArray(cut.items))) {
      throw new LibraryError('选集格式异常，已保留原记录', 500);
    }
    return cuts;
  }

  function findCut(cuts, key) {
    const cut = cuts.find(entry => entry.id === key);
    if (!cut) throw new LibraryError('找不到选集，可能已被删除', 404);
    return cut;
  }

  function visiblePages(cut) {
    return cut.items.flatMap(item => item.type === 'clip' ? item.paths : []);
  }

  function describe(fs, cut, detail = false) {
    const pages = visiblePages(cut);
    const cover = cut.cover || pages[0];
    const summary = {
      id: cut.id, title: cut.title, revision: cut.revision, updated_at: cut.updated_at,
      clips: cut.items.filter(item => item.type === 'clip').length, pages: pages.length,
      cover: available(fs, cover) ? mock.buildThumbUrl(cover, fs.nodes[cover]) : ''
    };
    if (detail) {
      summary.cover_path = cover;
      summary.missing = 0;
      summary.items = cut.items.map(item => {
        if (item.type === 'blank') return item;
        const folder = mock.parentPath(item.paths[0]);
        const missing = [];
        item.paths.forEach((path, i) => { if (!available(fs, path)) missing.push(i); });
        summary.missing += missing.length;
        return {...item, title: mock.baseName(folder) || folder, missing};
      });
    }
    return summary;
  }

  function sourceAlbum(fs, source) {
    const {title, images, index} = sourceBook(fs, source);
    return {title, paths: images, current: index + 1, version: JSON.stringify(images)};
  }

  function makeClip(fs, clip, key = id()) {
    if (!clip) throw new LibraryError('请先选择原图');
    const book = sourceAlbum(fs, clip.source);
    if (clip.version !== book.version) throw new LibraryError('原本页序已改变，请重新选择片段', 409);
    const {start, end} = clip;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start > end || end > book.paths.length) {
      throw new LibraryError('请检查片段的起止页码');
    }
    return {type: 'clip', id: key, start, paths: book.paths.slice(start - 1, end)};
  }

  function titleFor(cuts, value, current) {
    const title = typeof value === 'string' && value.trim();
    if (!title || Array.from(title).length > 64 || /[\u0000-\u001f\u007f]/.test(title)) {
      throw new LibraryError('选集名称须为 1 至 64 个可见字符');
    }
    if (cuts.some(cut => cut !== current && cut.title === title)) throw new LibraryError('已有同名选集，请换个名称');
    return title;
  }

  function edit(fs, cuts, cut, data) {
    const items = cut.items;
    const i = items.findIndex(item => item.id === data.item);
    if (['move', 'remove', 'replace'].includes(data.action) && i < 0) throw new LibraryError('找不到该片段');
    switch (data.action) {
      case 'rename':
        cut.title = titleFor(cuts, data.title, cut);
        break;
      case 'cover':
        if (data.path !== null && (!visiblePages(cut).includes(data.path) || !available(fs, data.path))) {
          throw new LibraryError('请从选集中选择可用的图片');
        }
        cut.cover = data.path;
        break;
      case 'append':
        items.push(makeClip(fs, data.clip));
        break;
      case 'blank': {
        const pos = data.index === undefined ? items.length : data.index;
        if (!Number.isInteger(pos) || pos < 0 || pos > items.length) throw new LibraryError('插页位置无效');
        items.splice(pos, 0, {id: id(), type: 'blank'});
        break;
      }
      case 'move':
        if (!Number.isInteger(data.index) || data.index < 0 || data.index >= items.length) throw new LibraryError('位置无效');
        items.splice(data.index, 0, items.splice(i, 1)[0]);
        break;
      case 'replace':
        if (items[i].type !== 'clip') throw new LibraryError('请选择要修改的片段');
        items[i] = makeClip(fs, data.clip, items[i].id);
        break;
      case 'remove':
        items.splice(i, 1);
        break;
      default:
        throw new LibraryError('未知的选集操作');
    }
    if (cut.cover && !visiblePages(cut).includes(cut.cover)) cut.cover = null;
  }

  function reader(key) {
    const fs = mock.loadVfs();
    const cut = describe(fs, findCut(loadCuts(), key), true);
    const images = [], blanks = [];
    for (const item of cut.items) {
      if (item.type === 'blank') {
        blanks.push({at: images.length + blanks.length, id: item.id});
      } else {
        for (const path of item.paths) {
          if (!available(fs, path)) continue;
          images.push({path, data_original: mock.buildOriginalUrl(path, fs.nodes[path])});
        }
      }
    }
    if (!images.length) throw new LibraryError('选集中暂无可阅读的图片');
    return {title: cut.title, cut: cut.id, full_path: 'cut:' + cut.id + ':' + cut.revision,
      images, cutBlanks: blanks, cutMissing: cut.missing};
  }

  async function blankPage() {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d', {alpha: false});
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function exportPages(fs, cut) {
    if (!visiblePages(cut).length) throw new LibraryError('选集中还没有原图');
    const entries = [];
    let blank;
    function add(data, suffix) {
      const name = String(entries.length + 1).padStart(6, '0') + '.' + suffix;
      entries.push({name, data});
    }
    for (const item of cut.items) {
      if (item.type === 'blank') {
        blank = blank || await blankPage();
        add(blank, 'png');
        continue;
      }
      for (const path of item.paths) {
        if (!available(fs, path)) throw new LibraryError('选集中有失效的原图，请先移除或修复', 409);
        const bytes = await mock.readImage(fs.nodes[path]);
        if (!bytes.length) throw new LibraryError('原图读取失败，未导出选集', 409);
        add(bytes, path.split('.').pop().toLowerCase());
      }
    }
    if (cut.revision !== findCut(loadCuts(), cut.id).revision) throw new LibraryError('选集已修改，请重新导出', 409);
    return new Response(mock.encodeZip(entries), {headers: {'Content-Type': 'application/vnd.comicbook+zip'}});
  }

  async function request(path, method, query, data) {
    const fs = mock.loadVfs();
    try {
      if (path === '/api/blindbox') return mock.jsonResponse(blindbox(fs, query));
      if (path === '/api/radio/context') return mock.jsonResponse(sourceBook(fs, query.get('path')));
      const cuts = loadCuts();
      const [, , , key, format] = path.split('/');
      if (!key && method === 'GET') {
        const result = {cuts: cuts.map(cut => describe(fs, cut))};
        if (query.has('source')) result.album = sourceAlbum(fs, query.get('source'));
        return mock.jsonResponse(result);
      }
      let cut;
      if (!key && method === 'POST') {
        cut = {id: id(), revision: 0, title: titleFor(cuts, data.title), cover: null,
          items: data.clip ? [makeClip(fs, data.clip)] : []};
      } else {
        cut = findCut(cuts, key);
        if (method === 'GET' && !format) return mock.jsonResponse({cut: describe(fs, cut, true)});
        const exporting = method === 'GET' && format === 'cbz';
        const revision = exporting ? Number(query.get('revision')) : data.revision;
        if (revision !== cut.revision) throw new LibraryError('选集已在别处修改，请刷新后再试', 409);
        if (exporting) return await exportPages(fs, cut);
        if (method === 'PUT') edit(fs, cuts, cut, data);
        else if (method !== 'DELETE') throw new LibraryError('操作不受支持', 405);
        cuts.splice(cuts.indexOf(cut), 1);
      }
      if (method !== 'DELETE') {
        cut.updated_at = Date.now() / 1000;
        cut.revision++;
        cuts.unshift(cut);
      }
      localStorage.setItem(mock.CUTS_KEY, JSON.stringify(cuts));
      return mock.jsonResponse(method === 'DELETE' ? {status: 'ok'} : {cut: describe(fs, cut, true)});
    } catch (error) {
      if (error.name === 'QuotaExceededError') return mock.jsonResponse({error: '浏览器存储空间不足，未保存更改'}, 507);
      if (error instanceof LibraryError) return mock.jsonResponse({error: error.message}, error.status);
      throw error;
    }
  }

  mock.library = {request, reader};
})(window.JmvMock);
