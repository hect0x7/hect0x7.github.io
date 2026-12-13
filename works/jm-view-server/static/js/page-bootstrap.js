/* Synchronous DOM hydration for jm-view-server static preview pages */
(function () {
  'use strict';

  var mock = window.JmvMock;
  if (!mock) return;

  var FOLDER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  var LINK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  var FILE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';
  var EYE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.1 12.35a1 1 0 0 1 0-.7C3.5 8.1 6.9 5.5 12 5.5s8.5 2.6 9.9 6.15a1 1 0 0 1 0 .7C20.5 15.9 17.1 18.5 12 18.5s-8.5-2.6-9.9-6.15Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var MORE_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
  var FOLDER_BADGE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/></svg>';
  var LINK_BADGE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

  function escHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escAttr(value) {
    return escHtml(value);
  }

  function escJsArg(value) {
    var jsEscaped = String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n');
    return escHtml(jsEscaped);
  }

  function encodeQuoted(raw) {
    return encodeURIComponent(String(raw == null ? '' : raw)).replace(/'/g, '%27');
  }

  function currentPageName() {
    var path = window.location.pathname || '';
    if (path.endsWith('/')) return 'index.html';
    var parts = path.split('/');
    return (parts[parts.length - 1] || 'index.html').toLowerCase();
  }

  function fileMenu(file, grid) {
    const path = escAttr(encodeQuoted(file.path));
    const manage = escAttr(file.manage_quoted_path || encodeQuoted(file.path));
    const name = escAttr(file.name);
    const metadata = ' data-manage-path="' + manage + '" data-name="' + name + '"';
    const download = file.jm_view && file.type === 'dir';
    return '<div class="more-menu' + (grid ? ' card-more-menu' : '') + '">' +
      '<button type="button" class="more-btn' + (grid ? ' card-more-btn' : '') + '" title="更多操作" aria-label="' + name + ' 的更多操作" aria-expanded="false" onclick="toggleMoreMenu(event, this)"><span class="more-ico">' + MORE_SVG + '</span></button>' +
      '<div class="more-dropdown">' +
        (download ? '<a href="#" class="more-item" data-more-action="download" data-path="' + path + '">打包下载</a>' : '') +
        '<a href="#" class="more-item" data-more-action="rename"' + metadata + '>重命名</a>' +
        '<a href="#" class="more-item" data-more-action="move"' + metadata + '>移动到…</a>' +
        (file.link_broken ? '' : '<a href="#" class="more-item" data-more-action="reveal" data-path="' + path + '">在文件管理器中显示</a>') +
        '<a href="#" class="more-item more-item-danger" data-more-action="delete"' + metadata + '>移除</a>' +
      '</div></div>';
  }

  function bootstrapIndex() {
    var vfs = mock.loadVfs();
    var defaultPath = vfs.defaultPath || '/';
    var params = new URLSearchParams(window.location.search);
    var requestedPath = params.get('path') || defaultPath;
    var listing;
    // 静态演示在虚拟书库中查找目录。带参数的链接、首页按钮和历史导航优先。
    if (!window.location.search && !window.location.hash &&
        performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
      try {
        var enabled = localStorage.getItem('jmv-restore-directory');
        var recent = JSON.parse(localStorage.getItem('jmv-recent'));
        var saved = JSON.parse(localStorage.getItem('jmv-recent-position'));
        if (enabled !== '0' && enabled !== 'false' && Array.isArray(recent) &&
            typeof recent[0] === 'string' && recent[0] && recent[0] !== defaultPath &&
            (!saved || saved.root === defaultPath)) {
          listing = mock.listDirectory(recent[0], true);
          if (listing) history.replaceState(history.state, '', location.pathname + '?' + new URLSearchParams({path: listing.path}));
        }
      } catch (error) { listing = null; }
    }
    if (!listing) listing = mock.listDirectory(requestedPath, false);
    var curPath = listing.path;

    var curText = document.getElementById('currentPathText');
    if (curText) {
      curText.setAttribute('data-path', curPath);
      curText.textContent = curPath.replace(/^[\\/]+|[\\/]+$/g, '');
    }

    var crumbsHome = document.getElementById('crumbs-home');
    if (crumbsHome) {
      crumbsHome.setAttribute('onclick', "changeDir('" + escJsArg(defaultPath) + "'); event.stopPropagation();");
    }

    var addrText = document.getElementById('addrText');
    if (addrText) addrText.textContent = '在线演示';

    var homeBtn = document.querySelector('button[aria-label="回到共享目录"]');
    if (homeBtn) homeBtn.setAttribute('onclick', "changeDir('" + escJsArg(defaultPath) + "')");

    var uploadLink = document.getElementById('uploadLink');
    if (uploadLink) uploadLink.setAttribute('href', './upload.html?path=' + encodeURIComponent(curPath));

    var columnView = document.getElementById('columnView');
    if (columnView) {
      columnView.setAttribute('data-initial-path', curPath);
      columnView.setAttribute('data-root-path', defaultPath);
    }

    var cfgEl = document.getElementById('browserConfig');
    if (cfgEl) cfgEl.textContent = JSON.stringify({ defaultPath: defaultPath, revealLabel: '在文件管理器中显示' });

    var driversRow = document.querySelector('.drivers-row');
    if (driversRow) {
      driversRow.innerHTML = listing.drivers.map(function (drv) {
        return '<a href="javascript:" class="driver-pill" location="' + escAttr(drv) + '">' + escHtml(drv) + '</a>';
      }).join('');
    }

    var listBody = document.querySelector('.file-list-body');
    if (listBody) {
      listBody.innerHTML = listing.files.map(function (file, idx) {
        var isDir = file.type === 'dir';
        var isLink = Boolean(file.is_link);
        var isBrokenLink = Boolean(isLink && file.link_broken);
        var canRead = Boolean(file.jm_view && (isDir || mock.isImageName(file.name)));
        var hasPreview = Boolean(file.first_img_url && (file.first_img_url.data_thumb || file.first_img_url.data_original));
        var qPath = encodeQuoted(file.path);
        var mqPath = encodeQuoted(isLink && file.link_path ? file.link_path : file.path);
        var thumbUrl = hasPreview ? (file.first_img_url.data_thumb || file.first_img_url.data_original) : '';
        var previewAttr = idx < 4 ? 'src' : 'data-thumb-src';
        var iconMode = isLink ? 'link' : (isDir ? 'folder' : 'auto');
        var iconSvg = isLink ? LINK_SVG : (isDir ? FOLDER_SVG : FILE_SVG);
        var linkTargetHtml = '';
        if (isLink) {
          if (isBrokenLink) {
            linkTargetHtml = '<span class="link-target is-broken" title="目标路径不存在: ' + escAttr(file.target_path || '') + '"><b>失效快捷方式</b> → ' + escHtml(file.target_path || '未知目标') + '</span>';
          } else if (isDir) {
            linkTargetHtml = '<a href="./index.html?path=' + qPath + '" class="link-target" title="进入目标目录: ' + escAttr(file.target_path || '') + '" onclick="event.stopPropagation();event.preventDefault();changeDir(decodeURIComponent(\'' + escJsArg(qPath) + '\'))"><b>快捷方式</b> → ' + escHtml(file.target_path || '') + '</a>';
          } else {
            linkTargetHtml = '<span class="link-target" title="目标路径: ' + escAttr(file.target_path || '') + '"><b>快捷方式</b> → ' + escHtml(file.target_path || '') + '</span>';
          }
        }

        return '' +
          '<div class="file-item' + (hasPreview ? ' has-preview' : '') + (isLink ? ' is-link' : '') + (isBrokenLink ? ' is-broken-link' : '') + '"' +
          ' data-name="' + escAttr(file.name) + '" data-type="' + (isDir ? 'dir' : (isLink ? 'link' : 'file')) + '"' +
          ' type="' + (file.jm_view ? 'True' : 'False') + '"' +
          (isBrokenLink ? '' : ' onclick="handleFileItemClick(event, this)"') + '>' +
            '<div class="file-name-col ' + escAttr(file.type) + '">' +
              '<input type="checkbox" class="row-select" style="display:none" data-path="' + escAttr(mqPath) + '" data-download-path="' + escAttr(qPath) + '" data-name="' + escAttr(file.name) + '">' +
              '<div class="file-icon" id="fileIcon' + (idx + 1) + '" data-browser-icon="' + iconMode + '" data-file-name="' + escAttr(file.name) + '">' +
                iconSvg +
              '</div>' +
              '<div class="file-entry-text">' +
                '<a href="' + escAttr(file.href) + '" class="file-link" dirname="' + escAttr(file.name) + '" path="' + escAttr(qPath) + '"' + (isBrokenLink ? ' onclick="event.preventDefault()"' : '') + '>' + escHtml(file.name) + '</a>' +
                linkTargetHtml +
              '</div>' +
            '</div>' +
            '<div class="text-sm size-col"><span class="size-text">' + escHtml(file.size) + '</span></div>' +
            '<div class="text-sm date-col">' + escHtml(file.ctime) + '</div>' +
            '<div class="file-action-col">' +
              (canRead ? '<a href="javascript:" class="action-btn" onclick="openJmView(\'' + escJsArg(qPath) + '\', \'' + escJsArg(file.type) + '\')"><span class="eye-ico">' + EYE_SVG + '</span> 看本</a>' : '') +
              fileMenu(file, false) +
            '</div>' +
            '<div class="preview-col">' +
              (hasPreview ? '<img ' + previewAttr + '="' + escAttr(thumbUrl) + '" class="preview-img" loading="lazy" alt="" decoding="async">' : '') +
            '</div>' +
          '</div>';
      }).join('');
    }

    var gridView = document.querySelector('.grid-view');
    if (gridView) {
      var cardsHtml = listing.files.map(function (file, idx) {
        var isDir = file.type === 'dir';
        var isLink = Boolean(file.is_link);
        var isBrokenLink = Boolean(isLink && file.link_broken);
        var canRead = Boolean(file.jm_view && (isDir || mock.isImageName(file.name)));
        var hasPreview = Boolean(file.first_img_url && (file.first_img_url.data_thumb || file.first_img_url.data_original));
        var qPath = encodeQuoted(file.path);
        var mqPath = encodeQuoted(isLink && file.link_path ? file.link_path : file.path);
        var thumbUrl = hasPreview ? (file.first_img_url.data_thumb || file.first_img_url.data_original) : '';
        var iconMode = isLink ? 'link' : (isDir ? 'folder' : 'auto');
        var badgeHtml = '';
        if (isLink) {
          badgeHtml = '<div class="card-type-badge link-badge" id="cardLinkBadge' + (idx + 1) + '" data-browser-icon="link" title="快捷方式">' + LINK_BADGE_SVG + '</div>';
        } else if (isDir) {
          badgeHtml = '<div class="card-type-badge folder-badge" title="文件夹">' + FOLDER_BADGE_SVG + '</div>';
        }

        return '' +
          '<div class="card-item file-item' + (isLink ? ' is-link' : '') + (isBrokenLink ? ' is-broken-link' : '') + '" data-name="' + escAttr(file.name) + '" data-type="' + (isDir ? 'dir' : (isLink ? 'link' : 'file')) + '" type="' + (file.jm_view ? 'True' : 'False') + '" style="animation-delay:' + (Math.min(idx, 12) * 0.024).toFixed(3) + 's; cursor:' + (isBrokenLink ? 'default' : 'pointer') + ';"' + (isBrokenLink ? '' : ' onclick="handleFileItemClick(event, this)"') + '>' +
            '<div class="card-cover">' +
              '<input type="checkbox" class="row-select" style="display:none; position:absolute; top:8px; left:8px; z-index:10; width:18px; height:18px; cursor:pointer; accent-color:var(--brand);" data-path="' + escAttr(mqPath) + '" data-download-path="' + escAttr(qPath) + '" data-name="' + escAttr(file.name) + '" onclick="event.stopPropagation()">' +
              (hasPreview
                ? '<img data-thumb-src="' + escAttr(thumbUrl) + '" alt="" loading="lazy" decoding="async">' + badgeHtml
                : '<span class="folder-ico" id="cardFolderIco' + (idx + 1) + '" data-browser-icon="' + iconMode + '" data-file-name="' + escAttr(file.name) + '"></span>') +
              fileMenu(file, true) +
            '</div>' +
            '<div class="card-meta">' +
              '<div class="name" title="' + escAttr(file.name) + '">' +
                '<div class="file-name-col ' + escAttr(file.type) + '" style="display:none">' +
                  '<a href="' + escAttr(file.href) + '" class="file-link" dirname="' + escAttr(file.name) + '" path="' + escAttr(qPath) + '">' + escHtml(file.name) + '</a>' +
                '</div>' +
                '<a href="' + escAttr(file.href) + '" class="card-name-link" title="' + escAttr(file.name) + '" ' +
                  (isBrokenLink
                    ? 'onclick="event.preventDefault()"'
                    : (isDir ? 'onclick="event.preventDefault();changeDir(decodeURIComponent(\'' + escJsArg(qPath) + '\'))"' : '')) +
                  ' path="' + escAttr(qPath) + '" dirname="' + escAttr(file.name) + '">' +
                  '<span class="grid-icon" id="gridIcon' + (idx + 1) + '" data-browser-icon="' + iconMode + '" data-file-name="' + escAttr(file.name) + '" style="display: inline-flex; align-items: center; vertical-align: middle; margin-right: 4px; color: var(--text-secondary); opacity: 0.85;"></span>' +
                  '<span style="vertical-align: middle;">' + escHtml(file.name) + '</span>' +
                '</a>' +
              '</div>' +
              (isLink
                ? '<div class="grid-link-target" title="' + escAttr(file.target_path || '') + '">' + (isBrokenLink ? '目标失效' : '→ ' + escHtml(file.target_path || '')) + '</div>'
                : '') +
              '<div class="info">' +
                '<span class="size-col" style="display:none">' + escHtml(file.size) + '</span>' +
                '<span class="date-col" style="display:none">' + escHtml(file.ctime) + '</span>' +
                '<span>' + escHtml(file.size) + '</span>' +
                '<span>' + escHtml(file.ctime) + '</span>' +
              '</div>' +
            '</div>' +
            (canRead
              ? '<div class="card-jmview-btn"><a href="javascript:" class="action-btn" onclick="event.stopPropagation();openJmView(\'' + escJsArg(qPath) + '\', \'' + escJsArg(file.type) + '\')">看本</a></div>'
              : '') +
          '</div>';
      }).join('');
      gridView.innerHTML = cardsHtml + '<div class="filter-empty" id="filterEmptyGrid">没有匹配的文件或文件夹</div>';
    }

    if (!listing.files.length) {
      ['filterEmptyList', 'filterEmptyGrid'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
          el.textContent = '当前目录没有文件或文件夹';
          el.style.display = 'block';
        }
      });
    }

    document.addEventListener('DOMContentLoaded', function () {
      document.querySelectorAll('[data-jmv-upload-link]').forEach(function (a) {
        a.href = './upload.html?path=' + encodeURIComponent(curPath);
      });
    });

    mock.hydrateBlobMedia(document);
  }

  function bootstrapReader() {
    var defaultPath = mock.loadVfs().defaultPath || '/';
    var params = new URLSearchParams(window.location.search);
    const cutId = params.get('cut');
    const isFav = !cutId && params.get('favorites') === '1';
    const reqPath = params.get('path') || mock.loadVfs().sampleFolder || defaultPath;
    let album;
    try {
      album = cutId ? mock.library.reader(cutId) : mock.getAlbumPayload(reqPath, {favorites: isFav});
    } catch (error) {
      if (!cutId) throw error;
      sessionStorage.setItem('jmv-cut-error', error.message);
      window.location.replace('./cuts.html');
      return;
    }
    const rawOpenFrom = params.get('openFromDir');
    const openFrom = rawOpenFrom ? mock.resolveLegacyPath(rawOpenFrom)
      : (isFav || cutId ? defaultPath : mock.parentPath(album.full_path) || defaultPath);
    const backHref = cutId ? './cuts.html?cut=' + encodeURIComponent(cutId)
      : isFav ? './favorites.html' : './index.html?path=' + encodeURIComponent(openFrom);
    document.querySelectorAll('[data-reader-back]').forEach(link => { link.href = backHref; });
    if (cutId || isFav) {
      document.querySelectorAll('#readerGridProof, #readerProofNotice, [data-tip="搜原本"]').forEach(el => el.remove());
      if (cutId) document.getElementById('readerGridReset').title = '恢复选集原有的顺序和插页';
    }

    document.title = '看本 · ' + album.title;

    var titleEl = document.querySelector('.reader-title b');
    if (titleEl) {
      titleEl.setAttribute('title', album.full_path);
      titleEl.textContent = album.title || album.full_path;
    }

    var searchLink = document.querySelector('.reader-tools-main a[data-tip="搜原本"]');
    if (searchLink) {
      searchLink.setAttribute('href', 'https://18comic.vip/search/photos?main_tag=0&search_query=' + encodeURIComponent(album.title));
    }

    var total = album.images.length;
    var stats = document.getElementById('readerGridStats');
    if (stats) stats.textContent = '共 ' + total + ' 页';

    var stream = document.getElementById('stream');
    if (stream) {
      stream.innerHTML = album.images.map(function (img, idx) {
        return '<div class="center scramble-page" id="page_' + idx + '" data-page="' + idx + '">' +
          '<img class="lazyload page-img"' +
          ' src="' + mock.PLACEHOLDER_GIF + '"' +
          ' data-src="' + escAttr(img.data_original) + '"' +
          ' data-original="' + escAttr(img.data_original) + '"' +
          ' alt="第 ' + (idx + 1) + ' 页">' +
          '</div>';
      }).join('');
    }

    var jumpSelect = document.getElementById('jumpSelect');
    if (jumpSelect) {
      jumpSelect.innerHTML = album.images.map(function (_, idx) {
        return '<option value="' + idx + '">第 ' + (idx + 1) + ' / ' + total + ' 页</option>';
      }).join('');
    }

    var pageSelect = document.getElementById('pageselect');
    if (pageSelect) {
      pageSelect.innerHTML = album.images.map(function (_, idx) {
        return '<option value="' + idx + '">' + (idx + 1) + '/' + total + '</option>';
      }).join('');
    }

    var cfg = document.getElementById('readerConfig');
    if (cfg) {
      cfg.textContent = JSON.stringify({
        albumId: cutId ? album.full_path : album.title,
        cut: cutId || '',
        cutBlanks: album.cutBlanks || [],
        cutMissing: album.cutMissing || 0,
        albumPath: album.full_path,
        nextDirPath: album.next_dir_path || '',
        openFromDir: openFrom,
        favorites: Boolean(isFav)
      });
    }

    // 点单张图片的「看本」与从盲盒、收藏指定页进入共用同一跳页逻辑。
    if (!cutId && !isFav && !params.has('image') && album.images.some(page => page.path === reqPath)) {
      params.set('image', reqPath);
      history.replaceState(history.state, '', location.pathname + '?' + params);
    }
  }

  function toEpochSeconds(val) {
    if (val == null || val === '') return '';
    var num = Number(val);
    if (!isNaN(num) && isFinite(num) && num > 0) return String(Math.floor(num));
    var parsed = Date.parse(String(val).trim().replace(' ', 'T'));
    if (!isNaN(parsed) && parsed > 0) return String(Math.floor(parsed / 1000));
    return '';
  }

  function bootstrapFavorites() {
    var favs = mock.loadFavorites().images || [];
    var vfs = mock.loadVfs();
    var availableCount = 0;

    var grid = document.querySelector('.favorites-grid');
    if (grid) {
      grid.innerHTML = favs.map(function (item) {
        var fPath = mock.resolveLegacyPath ? mock.resolveLegacyPath(item.path) : mock.normalizePath(item.path);
        var node = vfs.nodes[fPath];
        var available = Boolean(node && node.type === 'file');
        if (available) availableCount++;
        var name = node ? node.name : mock.baseName(fPath);
        var parentDir = mock.parentPath(fPath);
        var sizeLabel = node ? mock.formatBytes(node.size) : '不可用';
        var thumbUrl = available ? mock.buildThumbUrl(fPath, node) : '';
        var mtime = node && node.mtime ? node.mtime : '';
        var createdSec = toEpochSeconds(item.created_at);
        var mtimeSec = toEpochSeconds(mtime);

        return '<article class="favorite-card" data-path="' + escAttr(fPath) + '" data-available="' + (available ? '1' : '0') + '">' +
          (available
            ? '<a class="favorite-preview" href="' + escAttr(thumbUrl) + '" target="_blank" rel="noopener" aria-label="查看 ' + escAttr(name) + '">' +
                '<img src="' + escAttr(thumbUrl) + '" loading="lazy" alt="' + escAttr(name) + '">' +
              '</a>'
            : '<div class="favorite-preview favorite-missing"><span data-favorite-icon="alert" aria-hidden="true"></span>原图已移动或删除</div>') +
          '<div class="favorite-details">' +
            '<div class="favorite-caption"><span data-favorite-icon="images" aria-hidden="true"></span><h3 title="' + escAttr(name) + '">' + escHtml(name) + '</h3><span class="favorite-size">' + escHtml(sizeLabel) + '</span></div>' +
            '<div class="favorite-source"><span data-favorite-icon="folder" aria-hidden="true"></span><span title="' + escAttr(fPath) + '">' + escHtml(fPath) + '</span></div>' +
            '<dl class="favorite-metadata"><div><dt>收藏时间</dt><dd><time data-favorite-time="' + escAttr(createdSec) + '"></time></dd></div><div><dt>文件修改</dt><dd>' +
              (mtimeSec ? '<time data-favorite-time="' + escAttr(mtimeSec) + '"></time>' : '不可用') +
            '</dd></div></dl>' +
            '<div class="favorite-actions" role="group" aria-label="图片操作">' +
              (available ? '<a class="btn favorite-read" href="./jm_view.html?path=' + encodeURIComponent(parentDir) +
                '&amp;image=' + encodeURIComponent(fPath) + '&amp;from=favorites" title="从收藏的这一页开始阅读原本"><span data-favorite-icon="book"></span>从这页读</a>' : '') +
              '<a class="btn btn-ghost favorite-icon-button" href="./index.html?path=' + encodeURIComponent(parentDir) + '" aria-label="打开来源目录" title="打开来源目录"><span data-favorite-icon="folder" aria-hidden="true"></span></a>' +
              '<button class="btn btn-ghost favorite-icon-button" type="button" data-favorite-action="copy-path" aria-label="复制原图路径" title="复制原图路径"><span data-favorite-icon="copy" aria-hidden="true"></span></button>' +
              '<button class="btn btn-ghost favorite-icon-button favorite-remove" type="button" aria-label="取消收藏" title="取消收藏"><span data-favorite-icon="favoriteImages" aria-hidden="true"></span></button>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('');
    }

    var totalEl = document.getElementById('favoriteTotalCount');
    if (totalEl) totalEl.textContent = String(favs.length);
    var availEl = document.getElementById('favoriteAvailableCount');
    if (availEl) availEl.textContent = String(availableCount);
    document.querySelectorAll('.favorites-library-actions .btn').forEach(button => {
      button.hidden = availableCount === 0;
    });
    var emptyEl = document.getElementById('favoritesEmpty');
    if (emptyEl) emptyEl.hidden = favs.length > 0;

    mock.hydrateBlobMedia(document);
  }

  function bootstrapUpload() {
    var vfs = mock.loadVfs();
    var defaultPath = vfs.defaultPath || '/';
    var params = new URLSearchParams(window.location.search);
    var rawTarget = params.get('path') || defaultPath;
    var target = mock.resolveLegacyPath ? mock.resolveLegacyPath(rawTarget) : mock.normalizePath(rawTarget);
    if (!vfs.nodes[target] || vfs.nodes[target].type !== 'dir') {
      target = defaultPath;
    }
    var targetEl = document.getElementById('uploadTarget');
    if (targetEl) targetEl.textContent = target;
    document.getElementById('openTargetDirBtn').href = './index.html?path=' + encodeURIComponent(target);
    var backBtn = document.getElementById('uploadBackBtn');
    if (backBtn) {
      backBtn.setAttribute('href', './index.html?path=' + encodeURIComponent(target));
    }
  }

  function bootstrapMessage() {
    var addrText = document.getElementById('addrText');
    if (addrText) addrText.textContent = '在线演示';
    var nickInput = document.getElementById('nicknameInput');
    if (nickInput && !nickInput.value) nickInput.value = '访客';
    var cfg = document.getElementById('messageConfig');
    if (cfg) cfg.textContent = JSON.stringify({ isLocalHost: true });
  }

  function bootstrapLogin() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('logout') === '1') {
      try { localStorage.removeItem(mock.AUTH_KEY); } catch (e) {}
    }
    var form = document.querySelector('form[action="/login"], form');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        try { localStorage.setItem(mock.AUTH_KEY, '1'); } catch (e) {}
        window.location.href = './index.html';
      });
    }
  }

  function appearance(container) {
    const select = document.createElement('select');
    select.className = 'demo-theme';
    select.setAttribute('aria-label', '外观');
    select.title = '自动跟随系统，或指定夜间、浅色';
    select.add(new Option('自动', ''));
    select.add(new Option('夜间', 'dark'));
    select.add(new Option('浅色', 'light'));
    select.value = localStorage.getItem('jmv-theme') || '';
    select.addEventListener('change', () => {
      if (select.value) JmvPrefs.set('theme', select.value);
      else JmvPrefs.remove('theme');
      const theme = select.value || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      document.documentElement.dataset.theme = theme;
      syncThemeToggleControls(theme);
    });
    container.replaceWith(select);
  }

  document.querySelectorAll('[data-demo-theme]').forEach(appearance);
  var page = currentPageName();
  if (page === 'index.html' || page === '') bootstrapIndex();
  else if (page === 'jm_view.html') bootstrapReader();
  else if (page === 'favorites.html') bootstrapFavorites();
  else if (page === 'upload.html') bootstrapUpload();
  else if (page === 'message.html') bootstrapMessage();
  else if (page === 'login.html') bootstrapLogin();
  else if (page === 'cuts.html') {
    const note = sessionStorage.getItem('jmv-cut-error');
    if (note) {
      sessionStorage.removeItem('jmv-cut-error');
      document.addEventListener('DOMContentLoaded', () => toast(note, 'error'));
    }
  }
})();
