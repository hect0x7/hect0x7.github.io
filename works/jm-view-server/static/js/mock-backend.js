/* In-browser Virtual File System & Flask API mock for jm-view-server static preview */
(function () {
  'use strict';

  var VFS_KEY = 'jmv-mock-vfs-v1';
  var CUTS_KEY = 'jmv-mock-cuts-v1';
  var FAV_KEY = 'jmv-mock-favorites-v1';
  var MSG_KEY = 'jmv-mock-messages-v1';
  var SYNC_KEY = 'jmv-mock-sync-v1';
  var SYNC_CLIENT_KEY = 'jmv-sync:jmv-mock-preview';
  var AUTH_KEY = 'jmv-mock-auth-v1';
  var BG_ID_KEY = 'jmv-mock-bg-blob-v1';
  var BOOKMARKS_KEY = 'plugin_jm_bookmarks';
  var RECENT_DIRS_KEY = 'jmv-recent';
  var RECENT_PATHS_KEY = 'jmv_recent_paths';
  var IDB_NAME = 'jmv_mock_db';
  var IDB_STORE = 'blobs';

  var LEGACY_PATH_MAP = [
    ['/works/sakura-outfit-guide/assets/men-youth', '/works/春樱穿搭指南/男士特辑'],
    ['/works/sakura-outfit-guide/assets/women', '/works/春樱穿搭指南/女士特辑'],
    ['/works/sakura-outfit-guide/assets', '/works/春樱穿搭指南'],
    ['/works/sakura-outfit-guide', '/works/春樱穿搭指南'],
    ['/works/樱花季穿搭指南/少年篇', '/works/春樱穿搭指南/男士特辑'],
    ['/works/樱花季穿搭指南/女子篇', '/works/春樱穿搭指南/女士特辑'],
    ['/works/樱花季穿搭指南', '/works/春樱穿搭指南'],
    ['/樱花季穿搭 · 少年篇', '/春樱穿搭 · 男士特辑'],
    ['/樱花季穿搭 · 女子篇', '/春樱穿搭 · 女士特辑'],
    ['/works/momiji-style-guide/assets', '/works/红叶季穿搭指南'],
    ['/works/momiji-style-guide', '/works/红叶季穿搭指南'],
    ['/works/sakura-momiji-flag/assets', '/works/花落为素，叶燃成日'],
    ['/works/sakura-momiji-flag', '/works/花落为素，叶燃成日'],
    ['/works/jm-view-server', '/']
  ];

  var IMAGE_EXT_RE = /\.(avif|bmp|gif|jpe?g|png|webp)$/i;
  var MIME_MAP = {
    avif: 'image/avif',
    bmp: 'image/bmp',
    css: 'text/css; charset=utf-8',
    gif: 'image/gif',
    html: 'text/html; charset=utf-8',
    ico: 'image/x-icon',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    js: 'application/javascript; charset=utf-8',
    json: 'application/json; charset=utf-8',
    md: 'text/markdown; charset=utf-8',
    png: 'image/png',
    svg: 'image/svg+xml',
    txt: 'text/plain; charset=utf-8',
    webp: 'image/webp',
    woff2: 'font/woff2'
  };
  var DEFAULT_SCOPES = {
    bookmarks: true,
    progress: true,
    sequence: true,
    readerMode: true,
    readingDirection: true,
    doubleWidthScale: true,
    eyeCare: true,
    headerHidden: true,
    progressHidden: true,
    autoNext: true
  };
  var PLACEHOLDER_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  var dbPromise = null;
  var blobUrlCache = new Map();
  var syncBlobUrlMap = new Map();

  function getSeed() {
    return window.JMV_VFS_SEED || {
      version: 3,
      defaultPath: '/',
      drivers: ['/', '/works'],
      defaultBookmarks: [],
      nodes: {
        '/': { type: 'dir', name: '', ctime: '2026-01-01 00:00:00', mtime: '2026-01-01 00:00:00' },
        '/works': { type: 'dir', name: 'works', ctime: '2026-01-01 00:00:00', mtime: '2026-01-01 00:00:00' }
      }
    };
  }

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function safeDecode(raw) {
    var text = String(raw == null ? '' : raw);
    try {
      return decodeURIComponent(text);
    } catch (e) {
      return text;
    }
  }

  function normalizePath(raw) {
    var text = String(raw == null ? '' : raw).trim().replace(/\\/g, '/');
    if (!text) return '/';
    var parts = text.split('/');
    var stack = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part || part === '.') continue;
      if (part === '..') {
        if (stack.length) stack.pop();
        continue;
      }
      stack.push(part);
    }
    return '/' + stack.join('/');
  }

  function resolveLegacyPath(raw) {
    var norm = normalizePath(raw);
    for (var i = 0; i < LEGACY_PATH_MAP.length; i++) {
      var oldPrefix = LEGACY_PATH_MAP[i][0];
      var newPrefix = LEGACY_PATH_MAP[i][1];
      if (norm === oldPrefix) return newPrefix;
      if (norm.indexOf(oldPrefix + '/') === 0) {
        var rest = norm.slice(oldPrefix.length);
        return newPrefix === '/' ? normalizePath(rest) : newPrefix + rest;
      }
    }
    return norm;
  }

  function parentPath(vpath) {
    var norm = normalizePath(vpath);
    if (norm === '/') return '/';
    var idx = norm.lastIndexOf('/');
    return idx <= 0 ? '/' : norm.slice(0, idx);
  }

  function baseName(vpath) {
    var norm = normalizePath(vpath);
    if (norm === '/') return '';
    var idx = norm.lastIndexOf('/');
    return norm.slice(idx + 1);
  }

  function joinPath(dirPath, name) {
    var cleanDir = normalizePath(dirPath);
    var cleanName = String(name || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanName) return cleanDir;
    return cleanDir === '/' ? '/' + cleanName : cleanDir + '/' + cleanName;
  }

  function isInvalidSegment(name) {
    return !name || name === '.' || name === '..' || /[\\/]/.test(name);
  }

  function isImageName(name) {
    return IMAGE_EXT_RE.test(String(name || ''));
  }

  function guessMime(name, fallback) {
    var lower = String(name || '').toLowerCase();
    var dot = lower.lastIndexOf('.');
    var ext = dot >= 0 ? lower.slice(dot + 1) : '';
    return MIME_MAP[ext] || fallback || 'application/octet-stream';
  }

  function naturalCompare(a, b) {
    return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
  }

  function formatBytes(bytes) {
    var num = Number(bytes) || 0;
    if (num < 1024) return num + ' B';
    if (num < 1024 * 1024) return (num / 1024).toFixed(2) + ' KB';
    if (num < 1024 * 1024 * 1024) return (num / (1024 * 1024)).toFixed(2) + ' MB';
    return (num / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function nowTimestamp() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
      pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function migrateUserStateToV2(vfs, seed) {
    try {
      var rawFav = localStorage.getItem(FAV_KEY);
      if (rawFav) {
        var favData = JSON.parse(rawFav);
        if (favData && Array.isArray(favData.images)) {
          var seenFav = {};
          var mappedFavs = [];
          favData.images.forEach(function (item) {
            if (!item || !item.path) return;
            var mapped = resolveLegacyPath(item.path);
            if (!vfs.nodes[mapped] || seenFav[mapped]) return;
            seenFav[mapped] = true;
            mappedFavs.push({ path: mapped, created_at: item.created_at || Math.floor(Date.now() / 1000) });
          });
          localStorage.setItem(FAV_KEY, JSON.stringify({ images: mappedFavs }));
        }
      }
    } catch (e) {}

    [RECENT_DIRS_KEY, RECENT_PATHS_KEY].forEach(function (key) {
      try {
        var raw = localStorage.getItem(key);
        if (!raw) return;
        var list = JSON.parse(raw);
        if (!Array.isArray(list)) return;
        var seenRecent = {};
        var mapped = [];
        list.forEach(function (entry) {
          var p = typeof entry === 'string' ? entry : (entry && entry.path);
          if (!p) return;
          var nextP = resolveLegacyPath(p);
          var node = vfs.nodes[nextP];
          if (!node || (node.type !== 'dir' && node.type !== 'link') || seenRecent[nextP]) return;
          seenRecent[nextP] = true;
          mapped.push(typeof entry === 'string' ? nextP : Object.assign({}, entry, { path: nextP }));
        });
        localStorage.setItem(key, JSON.stringify(mapped));
      } catch (e) {}
    });

    ensureBookmarksInitialized(vfs, seed, true);

    try { localStorage.removeItem(SYNC_CLIENT_KEY); } catch (e) {}
    try {
      var rawSync = localStorage.getItem(SYNC_KEY);
      if (rawSync) {
        var syncStore = JSON.parse(rawSync);
        if (syncStore && typeof syncStore === 'object' && syncStore.scopes) {
          var nextEntries = {};
          var nextRev = (Number(syncStore.revision) || 1) + 1;
          var oldEntries = syncStore.entries || {};
          Object.keys(oldEntries).forEach(function (k) {
            if (k.indexOf('bookmark:') === 0) return;
            var rec = oldEntries[k];
            if (k.indexOf('progress:') === 0 || k.indexOf('sequence:') === 0) {
              var colonIdx = k.indexOf(':');
              var prefix = k.slice(0, colonIdx + 1);
              var mappedKeyPath = resolveLegacyPath(k.slice(colonIdx + 1));
              var nextRec = cloneJson(rec);
              if (nextRec && nextRec.value && typeof nextRec.value === 'object') {
                if (nextRec.value.path) nextRec.value.path = resolveLegacyPath(nextRec.value.path);
                if (nextRec.value.image) nextRec.value.image = resolveLegacyPath(nextRec.value.image);
              }
              nextEntries[prefix + mappedKeyPath] = nextRec;
              return;
            }
            nextEntries[k] = rec;
          });
          readCurrentOrDefaultBookmarks().forEach(function (bm) {
            nextEntries['bookmark:' + bm.path] = { value: bm, revision: nextRev };
          });
          syncStore.entries = nextEntries;
          syncStore.revision = nextRev;
          localStorage.setItem(SYNC_KEY, JSON.stringify(syncStore));
        }
      }
    } catch (e) {}
  }

  function readCurrentOrDefaultBookmarks() {
    var list = [];
    try {
      var raw = localStorage.getItem(BOOKMARKS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (e) {}
    if (!list.length) {
      var defList = getSeed().defaultBookmarks;
      list = Array.isArray(defList) ? defList : [];
    }
    var seen = {};
    var out = [];
    list.forEach(function (item) {
      var p = typeof item === 'string' ? item : (item && item.path);
      if (!p) return;
      var mapped = resolveLegacyPath(p);
      if (seen[mapped]) return;
      seen[mapped] = true;
      out.push({
        path: mapped,
        timestamp: (item && item.timestamp) ? item.timestamp : '2026-11-14T20:00:00.000Z'
      });
    });
    return out;
  }

  function ensureBookmarksInitialized(vfs, seed, forceMigrate) {
    var defaults = Array.isArray(seed.defaultBookmarks) ? seed.defaultBookmarks : [];
    try {
      var raw = localStorage.getItem(BOOKMARKS_KEY);
      if (!raw) {
        if (defaults.length) {
          localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(cloneJson(defaults)));
        }
        return;
      }
      if (!forceMigrate) return;
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) {
        if (defaults.length) {
          localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(cloneJson(defaults)));
        }
        return;
      }
      var seen = {};
      var nextList = [];
      list.forEach(function (item) {
        var p = typeof item === 'string' ? item : (item && item.path);
        if (!p) return;
        var mapped = resolveLegacyPath(p);
        var node = vfs.nodes[mapped];
        if (!node || (node.type !== 'dir' && node.type !== 'link') || seen[mapped]) return;
        seen[mapped] = true;
        nextList.push({
          path: mapped,
          timestamp: (item && item.timestamp) ? item.timestamp : '2026-11-14T20:00:00.000Z'
        });
      });
      if (!nextList.length && defaults.length) {
        nextList = cloneJson(defaults);
      }
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(nextList));
    } catch (e) {
      if (defaults.length) {
        try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(cloneJson(defaults))); } catch (err) {}
      }
    }
  }

  function loadVfs() {
    var seed = getSeed();
    var targetVersion = Number(seed.version) || 3;
    var targetDefaultPath = seed.defaultPath || '/';
    var targetDrivers = Array.isArray(seed.drivers) ? seed.drivers.slice() : ['/', '/works'];
    try {
      var raw = localStorage.getItem(VFS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.nodes && parsed.nodes['/']) {
          if (Number(parsed.version) !== targetVersion) {
            var upgraded = {
              version: targetVersion,
              sampleFolder: seed.sampleFolder,
              defaultPath: targetDefaultPath,
              drivers: targetDrivers,
              nodes: cloneJson(seed.nodes || {})
            };
            Object.keys(parsed.nodes).forEach(function (oldKey) {
              var oldNode = parsed.nodes[oldKey];
              if (!oldNode || !oldNode.blobId) return;
              var mappedPath = resolveLegacyPath(oldKey);
              var parentDir = parentPath(mappedPath);
              if (ensureDirPath(upgraded, parentDir) && !upgraded.nodes[mappedPath]) {
                upgraded.nodes[mappedPath] = cloneJson(oldNode);
              }
            });
            saveVfs(upgraded);
            migrateUserStateToV2(upgraded, seed);
            return upgraded;
          }
          var dirty = false;
          // 对已使用的书库只补充一次示例，保留改名、移动和删除操作。
          const folder = seed.sampleFolder;
          if (folder && parsed.sampleFolder !== folder) {
            if (!parsed.nodes[folder]) {
              Object.keys(seed.nodes).forEach(function (path) {
                if (path === folder || path.startsWith(folder + '/')) parsed.nodes[path] = cloneJson(seed.nodes[path]);
              });
            }
            parsed.sampleFolder = folder;
            dirty = true;
          }
          if (JSON.stringify(parsed.drivers) !== JSON.stringify(targetDrivers)) {
            parsed.drivers = targetDrivers;
            dirty = true;
          }
          if (parsed.defaultPath !== targetDefaultPath) {
            parsed.defaultPath = targetDefaultPath;
            dirty = true;
          }
          if (dirty) saveVfs(parsed);
          ensureBookmarksInitialized(parsed, seed, false);
          return parsed;
        }
      }
    } catch (e) {
      // 写入新示例时遇到容量限制不能用初始书库覆盖旧书库。
      if (parsed && parsed.nodes && parsed.nodes['/']) {
        if (e.name === 'QuotaExceededError') return parsed;
        throw e;
      }
      if (!(e instanceof SyntaxError)) throw e;
    }
    var fresh = {
      version: targetVersion,
      sampleFolder: seed.sampleFolder,
      defaultPath: targetDefaultPath,
      drivers: targetDrivers,
      nodes: cloneJson(seed.nodes || {})
    };
    saveVfs(fresh);
    ensureBookmarksInitialized(fresh, seed, false);
    return fresh;
  }

  function saveVfs(vfs) {
    localStorage.setItem(VFS_KEY, JSON.stringify(vfs));
  }

  function getDirectChildren(vfs, dirPath) {
    var normDir = normalizePath(dirPath);
    var prefix = normDir === '/' ? '/' : normDir + '/';
    var items = [];
    Object.keys(vfs.nodes).forEach(function (vpath) {
      if (vpath === normDir || vpath.indexOf(prefix) !== 0) return;
      var rest = vpath.slice(prefix.length);
      if (!rest || rest.indexOf('/') !== -1) return;
      items.push({ path: vpath, node: vfs.nodes[vpath] });
    });
    return items;
  }

  function getDirectImageEntries(vfs, dirPath) {
    return getDirectChildren(vfs, dirPath)
      .filter(function (entry) { return entry.node.type === 'file' && isImageName(entry.node.name); })
      .sort(function (a, b) { return naturalCompare(a.node.name, b.node.name); });
  }

  function buildThumbUrl(vpath, node) {
    if (node && node.blobId) {
      if (syncBlobUrlMap.has(node.blobId)) return syncBlobUrlMap.get(node.blobId);
      return PLACEHOLDER_GIF + '#jmv-blob=' + encodeURIComponent(node.blobId);
    }
    if (node && node.sitePath) {
      return '../../' + String(node.sitePath).replace(/^\/+/, '');
    }
    return PLACEHOLDER_GIF;
  }

  // 原图 URL 的 path 只用于识别页码和收藏。展示缩略图时用干净的站内 URL 或 Blob。
  function imageUrl(path) {
    const key = resolveLegacyPath(path);
    const node = loadVfs().nodes[key];
    return node && node.type === 'file' ? buildThumbUrl(key, node) : '';
  }

  function previewUrl(image) {
    const original = image.dataset.original || image.dataset.src;
    if (!original) return image.src;
    const asset = new URL(original, document.baseURI);
    const path = asset.searchParams.get('path');
    return path ? imageUrl(path) : asset.href;
  }

  function buildOriginalUrl(vpath, node) {
    if (node && node.blobId) {
      return './__jmv_blob__?id=' + encodeURIComponent(node.blobId) + '&path=' + encodeURIComponent(vpath);
    }
    if (node && node.sitePath) {
      return '../../' + String(node.sitePath).replace(/^\/+/, '') + '?path=' + encodeURIComponent(vpath);
    }
    return './__jmv_missing__?path=' + encodeURIComponent(vpath);
  }

  function resolveLinkNode(vfs, vpath) {
    var visited = {};
    var curPath = normalizePath(vpath);
    var curNode = vfs.nodes[curPath];
    visited[curPath] = true;
    var depth = 0;
    while (curNode && curNode.type === 'link' && depth < 16) {
      depth++;
      var nextPath = curNode.targetPath ? resolveLegacyPath(curNode.targetPath) : '';
      if (!nextPath || visited[nextPath]) {
        return { broken: true, linkPath: vpath, targetPath: nextPath, targetNode: null };
      }
      visited[nextPath] = true;
      var nextNode = vfs.nodes[nextPath];
      if (!nextNode) {
        return { broken: true, linkPath: vpath, targetPath: nextPath, targetNode: null };
      }
      if (nextNode.type !== 'link') {
        return { broken: false, linkPath: vpath, targetPath: nextPath, targetNode: nextNode };
      }
      curPath = nextPath;
      curNode = nextNode;
    }
    return { broken: true, linkPath: vpath, targetPath: '', targetNode: null };
  }

  function buildFirstImageInfo(vfs, vpath, node, isDir, isImgFile) {
    var directImages = isDir ? getDirectImageEntries(vfs, vpath) : [];
    if (directImages.length > 0) {
      var firstEntry = directImages[0];
      return {
        hasImages: true,
        firstImg: {
          filename: firstEntry.node.name,
          data_original: buildOriginalUrl(firstEntry.path, firstEntry.node),
          data_thumb: buildThumbUrl(firstEntry.path, firstEntry.node)
        }
      };
    }
    if (isImgFile) {
      return {
        hasImages: false,
        firstImg: {
          filename: node.name,
          data_original: buildOriginalUrl(vpath, node),
          data_thumb: buildThumbUrl(vpath, node)
        }
      };
    }
    return { hasImages: false, firstImg: '' };
  }

  /* ---- Comic Metadata Parsing, Summarization & Mock Backfill ---- */
  var METADATA_PRIORITY = ['meta_jm.yml', 'meta_jm.yaml', 'meta_jm.json', 'comicinfo.xml', 'metadata.opf'];
  var METADATA_FILENAME_TO_FMT = {
    'meta_jm.yml': 'yaml',
    'meta_jm.yaml': 'yaml',
    'meta_jm.json': 'json',
    'comicinfo.xml': 'comicinfo',
    'metadata.opf': 'opf'
  };

  function isMetadataFilename(name) {
    var clean = String(name || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(METADATA_FILENAME_TO_FMT, clean);
  }

  function inferJmIdFromDirname(name) {
    var text = String(name || '').trim();
    if (!text) return '';
    var m = /(?:^|[\s_\-\[\(【])jm[\s_\-]?(\d{4,10})(?:$|[\s_\-\]\)】\D])/i.exec(text);
    if (m) return m[1];
    m = /[\[\(【]\s*(\d{5,9})\s*[\]\)】]/.exec(text);
    if (m) return m[1];
    m = /^(\d{5,9})(?:$|[\s_\-\.\]])/.exec(text);
    if (m) return m[1];
    return '';
  }

  function cleanYamlScalar(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s || s === 'null' || s === '~') return '';
    if ((s.charAt(0) === "'" && s.charAt(s.length - 1) === "'") ||
        (s.charAt(0) === '"' && s.charAt(s.length - 1) === '"')) {
      return s.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'");
    }
    return s;
  }

  function parseYamlMeta(text) {
    var result = { stats: {}, photo: {}, episodes: [] };
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var section = '';
    var currentEp = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim() || line.trim().charAt(0) === '#') continue;
      var indent = line.match(/^(\s*)/)[1].length;
      var trimmed = line.trim();
      if (indent === 0) {
        currentEp = null;
        var sep = trimmed.indexOf(':');
        if (sep === -1) continue;
        var key = trimmed.slice(0, sep).trim();
        var val = trimmed.slice(sep + 1).trim();
        if (!val) {
          section = key;
          if (key === 'authors' || key === 'tags' || key === 'works' || key === 'actors') {
            result[key] = [];
          } else if (key === 'episodes') {
            result.episodes = [];
          } else if (key === 'stats' || key === 'photo') {
            result[key] = {};
          }
        } else {
          section = '';
          result[key] = cleanYamlScalar(val);
        }
        continue;
      }
      if (section === 'authors' || section === 'tags' || section === 'works' || section === 'actors') {
        if (trimmed.indexOf('- ') === 0) {
          var item = cleanYamlScalar(trimmed.slice(2));
          if (item) result[section].push(item);
        }
      } else if (section === 'stats' || section === 'photo') {
        var subSep = trimmed.indexOf(':');
        if (subSep !== -1) {
          var subKey = trimmed.slice(0, subSep).trim();
          var subVal = cleanYamlScalar(trimmed.slice(subSep + 1));
          result[section][subKey] = subVal;
        }
      } else if (section === 'episodes') {
        if (trimmed.indexOf('- ') === 0) {
          currentEp = {};
          result.episodes.push(currentEp);
          var rest = trimmed.slice(2).trim();
          var epSep = rest.indexOf(':');
          if (epSep !== -1) {
            currentEp[rest.slice(0, epSep).trim()] = cleanYamlScalar(rest.slice(epSep + 1));
          }
        } else if (currentEp) {
          var epSep2 = trimmed.indexOf(':');
          if (epSep2 !== -1) {
            currentEp[trimmed.slice(0, epSep2).trim()] = cleanYamlScalar(trimmed.slice(epSep2 + 1));
          }
        }
      }
    }
    return result;
  }

  function splitCsvList(str) {
    return String(str || '').split(/[,，;；]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function uniqueStrings(arr) {
    var seen = {};
    var out = [];
    (arr || []).forEach(function (v) {
      var s = String(v == null ? '' : v).trim();
      if (!s || seen[s]) return;
      seen[s] = true;
      out.push(s);
    });
    return out;
  }

  function parseXmlTagTexts(xmlText, localTag) {
    var out = [];
    if (typeof DOMParser !== 'undefined') {
      try {
        var doc = new DOMParser().parseFromString(xmlText, 'application/xml');
        if (doc && !doc.querySelector('parsererror')) {
          var all = doc.getElementsByTagName('*');
          var target = localTag.toLowerCase();
          for (var i = 0; i < all.length; i++) {
            var ln = (all[i].localName || all[i].nodeName || '').toLowerCase();
            if (ln === target || ln.endsWith(':' + target)) {
              var txt = (all[i].textContent || '').trim();
              if (txt) out.push(txt);
            }
          }
          return out;
        }
      } catch (e) {}
    }
    var re = new RegExp('<(?:[a-z0-9_-]+:)?' + localTag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?' + localTag + '>', 'gi');
    var m;
    while ((m = re.exec(xmlText)) !== null) {
      var v = String(m[1] || '').replace(/<[^>]+>/g, '').trim();
      if (v) out.push(v);
    }
    return out;
  }

  function normalizeParsedMeta(raw, fmt, filename) {
    var obj = raw && typeof raw === 'object' ? raw : {};
    var albumId = String(obj.album_id || '').trim().replace(/^jm/i, '');
    var rawStats = obj.stats && typeof obj.stats === 'object' ? obj.stats : {};
    var commentCount = parseInt(rawStats.comment_count, 10);
    var rawPhoto = obj.photo && typeof obj.photo === 'object' ? obj.photo : {};
    var photo = {
      photo_id: String(rawPhoto.photo_id || '').trim().replace(/^jm/i, ''),
      index: parseInt(rawPhoto.index, 10) || 0,
      title: String(rawPhoto.title || '').trim(),
      page_count: parseInt(rawPhoto.page_count, 10) || 0
    };
    var episodes = Array.isArray(obj.episodes) ? obj.episodes.map(function (ep, idx) {
      return {
        photo_id: String((ep && ep.photo_id) || '').trim().replace(/^jm/i, ''),
        index: parseInt(ep && ep.index, 10) || (idx + 1),
        title: String((ep && ep.title) || '').trim(),
        downloaded: Boolean(ep && ep.downloaded),
        local_path: String((ep && ep.local_path) || '')
      };
    }) : [];
    var pageCount = parseInt(obj.page_count, 10) || 0;
    var episodeCount = Math.max(episodes.length, parseInt(obj.episode_count, 10) || 0);
    var source = String(obj.source || (fmt === 'comicinfo' ? 'comicinfo' : (fmt === 'opf' ? 'calibre' : (albumId ? 'jmcomic' : fmt)))).trim();
    var sourceUrl = String(obj.source_url || (albumId ? ('https://18comic.vip/album/' + albumId + '/') : '')).trim();
    return {
      album_id: albumId,
      name: String(obj.name || obj.title || '').trim(),
      authors: uniqueStrings(Array.isArray(obj.authors) ? obj.authors : splitCsvList(obj.authors)),
      tags: uniqueStrings(Array.isArray(obj.tags) ? obj.tags : splitCsvList(obj.tags)),
      works: uniqueStrings(Array.isArray(obj.works) ? obj.works : splitCsvList(obj.works)),
      actors: uniqueStrings(Array.isArray(obj.actors) ? obj.actors : splitCsvList(obj.actors)),
      description: String(obj.description || '').trim(),
      page_count: pageCount,
      episode_count: episodeCount,
      pub_date: String(obj.pub_date || '').trim(),
      update_date: String(obj.update_date || '').trim(),
      stats: {
        likes: String(rawStats.likes || '').trim(),
        views: String(rawStats.views || '').trim(),
        comment_count: isNaN(commentCount) ? 0 : commentCount
      },
      source: source,
      source_url: sourceUrl,
      format: fmt,
      filename: filename,
      photo: photo,
      episodes: episodes
    };
  }

  function parseMetadataContent(content, fmt, filename) {
    if (typeof content !== 'string' || !content.trim()) return null;
    if (fmt === 'yaml') {
      return normalizeParsedMeta(parseYamlMeta(content), 'yaml', filename);
    }
    if (fmt === 'json') {
      try {
        return normalizeParsedMeta(JSON.parse(content), 'json', filename);
      } catch (e) {
        return null;
      }
    }
    if (fmt === 'comicinfo') {
      var title = (parseXmlTagTexts(content, 'Title')[0] || parseXmlTagTexts(content, 'Series')[0] || '').trim();
      var series = parseXmlTagTexts(content, 'Series');
      var authors = uniqueStrings(
        splitCsvList(parseXmlTagTexts(content, 'Writer').join(','))
          .concat(splitCsvList(parseXmlTagTexts(content, 'Penciller').join(',')))
      );
      var tags = uniqueStrings(
        splitCsvList(parseXmlTagTexts(content, 'Tags').join(','))
          .concat(splitCsvList(parseXmlTagTexts(content, 'Genre').join(',')))
      );
      var summary = (parseXmlTagTexts(content, 'Summary')[0] || '').trim();
      var pageCount = parseInt(parseXmlTagTexts(content, 'PageCount')[0] || '0', 10) || 0;
      var year = parseXmlTagTexts(content, 'Year')[0] || '';
      var month = parseXmlTagTexts(content, 'Month')[0] || '';
      var day = parseXmlTagTexts(content, 'Day')[0] || '';
      var pubDate = year ? (year + (month ? '-' + pad2(parseInt(month, 10) || 1) : '') + (day ? '-' + pad2(parseInt(day, 10) || 1) : '')) : '';
      return normalizeParsedMeta({
        name: title,
        authors: authors,
        tags: tags,
        works: series.filter(function (s) { return s && s !== title; }),
        description: summary,
        page_count: pageCount,
        pub_date: pubDate,
        source: 'comicinfo'
      }, 'comicinfo', filename);
    }
    if (fmt === 'opf') {
      var opfTitle = (parseXmlTagTexts(content, 'title')[0] || '').trim();
      var creators = uniqueStrings(parseXmlTagTexts(content, 'creator'));
      var subjects = uniqueStrings(parseXmlTagTexts(content, 'subject'));
      var desc = (parseXmlTagTexts(content, 'description')[0] || '').trim();
      var opfDate = (parseXmlTagTexts(content, 'date')[0] || '').slice(0, 10);
      return normalizeParsedMeta({
        name: opfTitle,
        authors: creators,
        tags: subjects,
        description: desc,
        pub_date: opfDate,
        source: 'calibre'
      }, 'opf', filename);
    }
    return null;
  }

  function findDirMetadataNode(vfs, dirPath) {
    var children = getDirectChildren(vfs, dirPath);
    var byLower = {};
    children.forEach(function (entry) {
      if (entry.node && entry.node.type === 'file') {
        byLower[String(entry.node.name || '').toLowerCase()] = entry;
      }
    });
    for (var i = 0; i < METADATA_PRIORITY.length; i++) {
      var hit = byLower[METADATA_PRIORITY[i]];
      if (hit) return hit;
    }
    return null;
  }

  function readDirMetadata(vfs, dirPath) {
    var norm = normalizePath(dirPath);
    var entry = findDirMetadataNode(vfs, norm);
    if (!entry || !entry.node) return null;
    var fname = entry.node.name;
    var fmt = METADATA_FILENAME_TO_FMT[fname.toLowerCase()] || '';
    if (!fmt) return null;
    var meta = parseMetadataContent(entry.node.content || '', fmt, fname);
    if (!meta) return null;
    if (meta.episodes && meta.episodes.length) {
      var curPhotoId = meta.photo && meta.photo.photo_id ? String(meta.photo.photo_id) : '';
      var curIndex = (meta.photo && meta.photo.index) ? Number(meta.photo.index) : 1;
      meta.episodes = meta.episodes.map(function (ep) {
        var isCur = (curPhotoId && String(ep.photo_id) === curPhotoId) || (!curPhotoId && Number(ep.index) === curIndex);
        if (isCur) {
          return Object.assign({}, ep, { downloaded: true, local_path: norm });
        }
        return ep;
      });
    }
    return meta;
  }

  function formatMetaStatsLabel(meta, localImageCount) {
    if (!meta) return '';
    var parts = [];
    var episodes = meta.episodes || [];
    var photo = meta.photo && typeof meta.photo === 'object' ? meta.photo : {};
    var albumPageCount = Number(meta.page_count) || 0;
    var photoPageCount = Number(photo.page_count) || 0;
    var episodeCount = Math.max(episodes.length, Number(meta.episode_count) || 0);
    var photoIndex = Number(photo.index) || 0;
    var localCount = Number(localImageCount) || 0;
    var displayPages = (episodeCount > 1 && photoPageCount > 0) ? photoPageCount : albumPageCount;
    if (episodeCount > 1 && photoIndex >= 1) parts.push('第' + photoIndex + '话');
    if (displayPages > 0) {
      if (localCount > 0 && localCount !== displayPages) parts.push(localCount + '张 / ' + displayPages + 'P');
      else parts.push(displayPages + 'P');
    } else if (localCount > 0) {
      parts.push(localCount + '张');
    }
    if (episodeCount > 1 && photoIndex < 1) parts.push(episodeCount + '话');
    return parts.join(' · ');
  }

  function summarizeMetadata(meta, dirname, localImageCount) {
    if (!meta) return null;
    var photo = meta.photo && typeof meta.photo === 'object' ? meta.photo : {};
    var episodes = meta.episodes || [];
    var episodeCount = Math.max(episodes.length, Number(meta.episode_count) || 0);
    var albumPageCount = Number(meta.page_count) || 0;
    var photoPageCount = Number(photo.page_count) || 0;
    var displayPages = (episodeCount > 1 && photoPageCount > 0) ? photoPageCount : albumPageCount;
    var localCount = Number(localImageCount) || 0;
    var fmt = meta.format || '';
    var albumId = meta.album_id || '';
    var source = meta.source || '';
    var isJmSource = Boolean(albumId) || fmt === 'yaml' || fmt === 'json' || source === 'jmcomic';
    var fmtShortMap = { yaml: 'YAML', json: 'JSON', comicinfo: 'XML', opf: 'OPF' };
    var fmtShort = fmtShortMap[fmt] || 'META';
    var stampLabel = isJmSource ? 'JM' : fmtShort;
    var formatBadge = (isJmSource && fmt && fmt !== 'yaml') ? fmtShort : '';
    var displayTitle = meta.name || dirname || '';
    return {
      album_id: albumId,
      photo_id: photo.photo_id || '',
      photo_index: Number(photo.index) || 0,
      photo_title: photo.title || '',
      episode_count: episodeCount,
      name: meta.name || '',
      display_title: displayTitle,
      stats_label: formatMetaStatsLabel(meta, localCount),
      authors: Array.isArray(meta.authors) ? meta.authors.slice() : [],
      tags: Array.isArray(meta.tags) ? meta.tags.slice() : [],
      works: Array.isArray(meta.works) ? meta.works.slice() : [],
      page_count: albumPageCount,
      display_page_count: displayPages,
      local_image_count: localCount,
      format: fmt,
      filename: meta.filename || '',
      is_jm_source: isJmSource,
      stamp_label: stampLabel,
      format_badge: formatBadge,
      source_url: meta.source_url || ''
    };
  }

  function getDirChapterInfo(vfs, dirPath, hasDirectImages) {
    if (hasDirectImages) return { chapterCount: 0, firstReadablePath: '', coverThumb: '' };
    var childDirs = getDirectChildren(vfs, dirPath)
      .filter(function (entry) { return entry.node && entry.node.type === 'dir'; })
      .sort(function (a, b) { return naturalCompare(a.node.name, b.node.name); });
    var readableDirs = [];
    var coverThumb = '';
    childDirs.forEach(function (entry) {
      var imgs = getDirectImageEntries(vfs, entry.path);
      if (imgs.length > 0) {
        readableDirs.push(entry.path);
        if (!coverThumb) coverThumb = buildThumbUrl(imgs[0].path, imgs[0].node);
      }
    });
    return {
      chapterCount: readableDirs.length,
      firstReadablePath: readableDirs[0] || '',
      coverThumb: coverThumb
    };
  }

  function buildMockBackfillYaml(jmId, dirName, pageCount) {
    var cleanId = String(jmId || '').trim().replace(/^jm/i, '');
    var presets = {
      '422866': {
        name: '海风信笺 · 演示补全典藏版',
        authors: ['蓝鲸工房'],
        works: ['海岸巡礼'],
        tags: ['全彩', '治愈', '日常', '在线补全示例'],
        description: '由在线演示 Mock 补全接口实时生成的 meta_jm.yml 示例，刷新后即可在书架筛选作者、标签与 JM 编号。',
        likes: '2.6K',
        views: '34.8K',
        comment_count: 68
      }
    };
    var preset = presets[cleanId] || {
      name: String(dirName || '').replace(/^\[?jm\d+\]?\s*/i, '').trim() || ('JM' + cleanId + ' 演示作品'),
      authors: ['示例画师'],
      works: ['在线演示库'],
      tags: ['全彩', '单行本', '演示补全'],
      description: '通过在线演示补全接口为 JM' + cleanId + ' 生成的模拟漫画元数据文件。',
      likes: '860',
      views: '12.3K',
      comment_count: 19
    };
    var pages = Math.max(1, Number(pageCount) || 4);
    var today = nowTimestamp().slice(0, 10);
    var lines = [
      'schema_version: 1',
      'source: jmcomic',
      "album_id: '" + cleanId + "'",
      'name: ' + preset.name,
      'authors:'
    ];
    preset.authors.forEach(function (a) { lines.push('  - ' + a); });
    lines.push('works:');
    preset.works.forEach(function (w) { lines.push('  - ' + w); });
    lines.push('tags:');
    preset.tags.forEach(function (t) { lines.push('  - ' + t); });
    lines.push('page_count: ' + pages);
    lines.push("pub_date: '" + today + "'");
    lines.push("update_date: '" + today + "'");
    lines.push('stats:');
    lines.push("  likes: '" + preset.likes + "'");
    lines.push("  views: '" + preset.views + "'");
    lines.push('  comment_count: ' + preset.comment_count);
    lines.push('description: ' + preset.description);
    lines.push('photo:');
    lines.push("  photo_id: '" + cleanId + "'");
    lines.push('  index: 1');
    lines.push('  title: 全一话');
    lines.push('  page_count: ' + pages);
    lines.push('episodes:');
    lines.push("  - photo_id: '" + cleanId + "'");
    lines.push('    index: 1');
    lines.push('    title: 全一话');
    return lines.join('\n') + '\n';
  }

  function discoverComicDirsInVfs(vfs, rootDir, recursive) {
    var absRoot = normalizePath(rootDir);
    var prefix = absRoot === '/' ? '/' : absRoot + '/';
    var dirs = [];
    Object.keys(vfs.nodes).sort().forEach(function (p) {
      var n = vfs.nodes[p];
      if (!n || n.type !== 'dir') return;
      if (p !== absRoot) {
        if (!p.startsWith(prefix)) return;
        if (!recursive && p.slice(prefix.length).indexOf('/') !== -1) return;
      }
      if (getDirectImageEntries(vfs, p).length > 0) dirs.push(p);
    });
    return dirs;
  }

  function backfillSingleDirInVfs(vfs, dirPath, jmIdInput, overwrite) {
    var absDir = normalizePath(dirPath);
    var dirNode = vfs.nodes[absDir];
    if (!dirNode || dirNode.type !== 'dir') return { error: '目录不存在', status: 404 };
    var resolvedId = String(jmIdInput || '').trim().replace(/^jm/i, '') || inferJmIdFromDirname(baseName(absDir));
    if (!resolvedId || !/^\d+$/.test(resolvedId)) {
      return { error: '无法从目录名识别 JM 编号，请手动输入纯数字 JM ID', status: 400 };
    }
    var existingMetaNode = findDirMetadataNode(vfs, absDir);
    if (existingMetaNode && !overwrite) {
      return { error: '该目录已存在漫画信息文件', status: 400 };
    }
    var imgCount = getDirectImageEntries(vfs, absDir).length;
    var yamlText = buildMockBackfillYaml(resolvedId, baseName(absDir), imgCount);
    var filePath = joinPath(absDir, 'meta_jm.yml');
    var ts = nowTimestamp();
    vfs.nodes[filePath] = {
      type: 'file',
      name: 'meta_jm.yml',
      size: yamlText.length,
      ctime: ts,
      mtime: ts,
      content: yamlText
    };
    saveVfs(vfs);
    var meta = readDirMetadata(vfs, absDir);
    return {
      status: 200,
      body: {
        status: 'ok',
        path: absDir,
        jm_id: resolvedId,
        written: [filePath],
        metadata: meta,
        summary: summarizeMetadata(meta, baseName(absDir), imgCount)
      }
    };
  }

  function buildFileItem(vfs, vpath, node) {
    var manageQuoted = encodeURIComponent(vpath);
    if (node.type === 'link') {
      var linkInfo = resolveLinkNode(vfs, vpath);
      if (linkInfo.broken) {
        return {
          name: node.name,
          path: vpath,
          quoted_path: manageQuoted,
          manage_quoted_path: manageQuoted,
          href: '#',
          size: 'Link',
          ctime: node.ctime || nowTimestamp(),
          mtime: node.mtime || nowTimestamp(),
          type: 'link',
          target_type: 'broken',
          is_link: true,
          link_broken: true,
          link_path: vpath,
          target_path: linkInfo.targetPath,
          jm_view: false,
          first_img_url: '',
          meta: null,
          inferred_jm_id: '',
          local_image_count: 0,
          chapter_count: 0,
          first_readable_path: '',
          cover_thumb: ''
        };
      }
      var tPath = linkInfo.targetPath;
      var tNode = linkInfo.targetNode;
      var tQuoted = encodeURIComponent(tPath);
      var tIsDir = tNode.type === 'dir';
      var tIsImg = !tIsDir && isImageName(tNode.name);
      var tImgInfo = buildFirstImageInfo(vfs, tPath, tNode, tIsDir, tIsImg);
      var tLocalImgCount = tIsDir ? getDirectImageEntries(vfs, tPath).length : 0;
      var tChapterInfo = tIsDir ? getDirChapterInfo(vfs, tPath, tImgInfo.hasImages) : { chapterCount: 0, firstReadablePath: '', coverThumb: '' };
      var tFullMeta = tIsDir ? readDirMetadata(vfs, tPath) : null;
      var tSummary = tFullMeta ? summarizeMetadata(tFullMeta, node.name, tLocalImgCount) : null;
      var tInferredId = tIsDir ? (inferJmIdFromDirname(node.name) || inferJmIdFromDirname(baseName(tPath))) : '';
      return {
        name: node.name,
        path: tPath,
        quoted_path: tQuoted,
        manage_quoted_path: manageQuoted,
        href: tIsDir ? './index.html?path=' + tQuoted : buildThumbUrl(tPath, tNode),
        size: 'Link',
        ctime: node.ctime || nowTimestamp(),
        mtime: node.mtime || nowTimestamp(),
        type: tIsDir ? 'dir' : tNode.type,
        target_type: tNode.type,
        is_link: true,
        link_broken: false,
        link_path: vpath,
        target_path: tPath,
        jm_view: tImgInfo.hasImages || tIsImg,
        first_img_url: tImgInfo.firstImg,
        meta: tSummary,
        inferred_jm_id: tInferredId,
        local_image_count: tLocalImgCount,
        chapter_count: tChapterInfo.chapterCount,
        first_readable_path: tChapterInfo.firstReadablePath,
        cover_thumb: tChapterInfo.coverThumb
      };
    }

    var isDir = node.type === 'dir';
    var isImgFile = !isDir && isImageName(node.name);
    var imgInfo = buildFirstImageInfo(vfs, vpath, node, isDir, isImgFile);
    var localImgCount = isDir ? getDirectImageEntries(vfs, vpath).length : 0;
    var chapterInfo = isDir ? getDirChapterInfo(vfs, vpath, imgInfo.hasImages) : { chapterCount: 0, firstReadablePath: '', coverThumb: '' };
    var fullMeta = isDir ? readDirMetadata(vfs, vpath) : null;
    var summary = fullMeta ? summarizeMetadata(fullMeta, node.name, localImgCount) : null;
    var inferredId = isDir ? inferJmIdFromDirname(node.name) : '';
    var href = isDir
      ? './index.html?path=' + manageQuoted
      : (isMetadataFilename(node.name) ? '#' : buildThumbUrl(vpath, node));
    return {
      name: node.name,
      path: vpath,
      quoted_path: manageQuoted,
      manage_quoted_path: manageQuoted,
      href: href,
      size: isDir ? '<DIR>' : formatBytes(node.size),
      ctime: node.ctime || nowTimestamp(),
      mtime: node.mtime || nowTimestamp(),
      type: node.type,
      target_type: node.type,
      is_link: false,
      link_broken: false,
      link_path: '',
      target_path: '',
      jm_view: imgInfo.hasImages || isImgFile,
      first_img_url: imgInfo.firstImg,
      meta: summary,
      inferred_jm_id: inferredId,
      local_image_count: localImgCount,
      chapter_count: chapterInfo.chapterCount,
      first_readable_path: chapterInfo.firstReadablePath,
      cover_thumb: chapterInfo.coverThumb
    };
  }

  function resolveExistingDir(vfs, requestedPath) {
    var defaultDir = vfs.defaultPath || '/';
    var target = resolveLegacyPath(requestedPath || defaultDir);
    var node = vfs.nodes[target];
    if (node && node.type === 'link') {
      var linkInfo = resolveLinkNode(vfs, target);
      if (!linkInfo.broken && linkInfo.targetNode && linkInfo.targetNode.type === 'dir') {
        return linkInfo.targetPath;
      }
      target = parentPath(target);
    }
    while (target !== '/' && (!vfs.nodes[target] || vfs.nodes[target].type !== 'dir')) {
      target = parentPath(target);
    }
    return target;
  }

  function listDirectory(rawPath, strict) {
    var vfs = loadVfs();
    var defaultDir = vfs.defaultPath || '/';
    var target = resolveLegacyPath(rawPath || defaultDir);
    var node = vfs.nodes[target];
    if (node && node.type === 'link') {
      var linkInfo = resolveLinkNode(vfs, target);
      if (!linkInfo.broken && linkInfo.targetNode && linkInfo.targetNode.type === 'dir') {
        target = linkInfo.targetPath;
        node = linkInfo.targetNode;
      }
    }
    if (!node || node.type !== 'dir') {
      if (strict) return null;
      target = resolveExistingDir(vfs, target);
    }
    var entries = getDirectChildren(vfs, target);
    var files = entries.map(function (entry) {
      return buildFileItem(vfs, entry.path, entry.node);
    });
    files.sort(function (a, b) {
      var aDir = a.type === 'dir';
      var bDir = b.type === 'dir';
      if (aDir !== bDir) return aDir ? -1 : 1;
      var mtimeCmp = String(b.mtime || '').localeCompare(String(a.mtime || ''));
      if (mtimeCmp !== 0) return mtimeCmp;
      return naturalCompare(a.name, b.name);
    });
    var activeDrivers = (vfs.drivers || ['/', '/works']).filter(function (d) {
      var dNode = vfs.nodes[d];
      return dNode && dNode.type === 'dir';
    });
    var curDirImgCount = getDirectImageEntries(vfs, target).length;
    var curMeta = readDirMetadata(vfs, target);
    return {
      path: target,
      quoted_path: encodeURIComponent(target),
      parent_path: parentPath(target),
      files: files,
      drivers: activeDrivers.length ? activeDrivers : ['/'],
      currentMeta: curMeta,
      currentCanJmView: curDirImgCount > 0,
      currentDirImageCount: curDirImgCount
    };
  }

  function getNextAlbumDir(vfs, curDir) {
    var normDir = normalizePath(curDir);
    if (normDir === '/') return '';
    var parent = parentPath(normDir);
    var siblingDirs = getDirectChildren(vfs, parent)
      .filter(function (entry) { return entry.node.type === 'dir'; })
      .sort(function (a, b) { return naturalCompare(a.node.name, b.node.name); });
    var idx = siblingDirs.findIndex(function (entry) { return entry.path === normDir; });
    if (idx === -1) return '';
    for (var i = idx + 1; i < siblingDirs.length; i++) {
      if (getDirectImageEntries(vfs, siblingDirs[i].path).length > 0) {
        return siblingDirs[i].path;
      }
    }
    return '';
  }

  function getAlbumPayload(rawPath, options) {
    var vfs = loadVfs();
    if (options && options.favorites) {
      var favImages = [];
      loadFavorites().images.forEach(function (item) {
        var fPath = resolveLegacyPath(item.path);
        var fNode = vfs.nodes[fPath];
        if (!fNode || fNode.type !== 'file') return;
        favImages.push({
          filename: fNode.name,
          path: fPath,
          data_original: buildOriginalUrl(fPath, fNode),
          data_thumb: buildThumbUrl(fPath, fNode)
        });
      });
      return {
        status: 'ok',
        title: '收藏图片',
        full_path: '收藏图片',
        images: favImages,
        next_dir_path: '',
        favorites: true,
        initialPage: 0
      };
    }

    var norm = resolveLegacyPath(rawPath || vfs.defaultPath || '/');
    var pickedNode = vfs.nodes[norm];
    if (pickedNode && pickedNode.type === 'link') {
      var linkInfo = resolveLinkNode(vfs, norm);
      if (!linkInfo.broken && linkInfo.targetNode) {
        norm = linkInfo.targetPath;
        pickedNode = linkInfo.targetNode;
      }
    }
    var targetFile = (pickedNode && pickedNode.type === 'file') ? norm : '';
    var dirPath = targetFile ? parentPath(targetFile) : resolveExistingDir(vfs, norm);
    var imgEntries = getDirectImageEntries(vfs, dirPath);
    var initialPage = 0;
    if (targetFile) {
      var foundIdx = imgEntries.findIndex(function (entry) { return entry.path === targetFile; });
      if (foundIdx >= 0) initialPage = foundIdx;
    }
    var images = imgEntries.map(function (entry) {
      var mediaUrl = buildOriginalUrl(entry.path, entry.node);
      return {
        filename: entry.node.name,
        path: entry.path,
        data_original: mediaUrl,
        data_thumb: buildThumbUrl(entry.path, entry.node)
      };
    });
    var nextDir = getNextAlbumDir(vfs, dirPath);
    var dirMeta = readDirMetadata(vfs, dirPath);
    return {
      status: 'ok',
      title: baseName(dirPath) || '根目录',
      full_path: dirPath,
      images: images,
      next_dir_path: nextDir ? encodeURIComponent(nextDir) : '',
      favorites: false,
      initialPage: initialPage,
      metadata: dirMeta,
      inferred_jm_id: inferJmIdFromDirname(baseName(dirPath)),
      dir_image_count: images.length
    };
  }

  /* ---- IndexedDB Blob Store ---- */
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      var req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
    });
    return dbPromise;
  }

  function putBlobRecord(id, blob, meta) {
    var objectUrl = URL.createObjectURL(blob);
    blobUrlCache.set(id, Promise.resolve(objectUrl));
    syncBlobUrlMap.set(id, objectUrl);
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var store = tx.objectStore(IDB_STORE);
        store.put({
          id: id,
          blob: blob,
          mime: (meta && meta.mime) || blob.type || 'application/octet-stream',
          name: (meta && meta.name) || id
        });
        tx.oncomplete = function () { resolve(objectUrl); };
        tx.onerror = function () { reject(tx.error || new Error('IndexedDB write failed')); };
      });
    });
  }

  function getBlobRecord(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error('IndexedDB read failed')); };
      });
    });
  }

  function getBlobObjectUrl(id) {
    if (syncBlobUrlMap.has(id)) return Promise.resolve(syncBlobUrlMap.get(id));
    if (blobUrlCache.has(id)) return blobUrlCache.get(id);
    var p = getBlobRecord(id).then(function (rec) {
      if (!rec || !rec.blob) return '';
      var url = URL.createObjectURL(rec.blob);
      syncBlobUrlMap.set(id, url);
      return url;
    }).catch(function () { return ''; });
    blobUrlCache.set(id, p);
    return p;
  }

  function deleteBlobRecord(id) {
    syncBlobUrlMap.delete(id);
    blobUrlCache.delete(id);
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  function preloadAllBlobs() {
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = function () {
          var records = Array.isArray(req.result) ? req.result : [];
          records.forEach(function (rec) {
            if (rec && rec.id && rec.blob && !syncBlobUrlMap.has(rec.id)) {
              var url = URL.createObjectURL(rec.blob);
              syncBlobUrlMap.set(rec.id, url);
              blobUrlCache.set(rec.id, Promise.resolve(url));
            }
          });
          resolve();
        };
        req.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  function extractBlobFragment(raw) {
    var str = String(raw || '');
    var match = str.match(/#jmv-blob=([^&]+)/);
    return match ? safeDecode(match[1]) : '';
  }

  function resolveBlobIdFromValue(val) {
    var blobId = extractBlobFragment(val);
    if (!blobId && val.indexOf('__jmv_blob__?') !== -1) {
      try {
        blobId = new URL(val, window.location.origin).searchParams.get('id') || '';
      } catch (e) {
        blobId = '';
      }
    }
    return blobId;
  }

  function hydrateElement(el) {
    if (!el || el.nodeType !== 1) return;
    var attrs = el.tagName === 'IMG' ? ['src', 'data-thumb-src'] : el.tagName === 'A' ? ['href'] : [];
    attrs.forEach(function (attr) {
      var val = el.getAttribute(attr) || '';
      if (!val) return;
      var blobId = resolveBlobIdFromValue(val);
      if (!blobId) return;
      getBlobObjectUrl(blobId).then(function (url) {
        if (!url) return;
        if (el.getAttribute(attr) === val) el.setAttribute(attr, url);
      });
    });
  }

  function hydrateBlobMedia(root) {
    var scope = root || document;
    if (!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll(
      'img[src*="#jmv-blob="], img[src*="__jmv_blob__"], img[data-thumb-src*="#jmv-blob="], img[data-thumb-src*="__jmv_blob__"], a[href*="#jmv-blob="], a[href*="__jmv_blob__"]'
    ).forEach(hydrateElement);
  }

  function startBlobObserver() {
    if (!window.MutationObserver) return;
    var target = document.documentElement;
    if (!target) return;
    var obs = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type === 'attributes') {
          hydrateElement(m.target);
        } else if (m.addedNodes) {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType !== 1) continue;
            hydrateElement(n);
            hydrateBlobMedia(n);
          }
        }
      }
    });
    obs.observe(target, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'data-thumb-src'] });
  }

  /* ---- Favorites Helpers ---- */
  function loadFavorites() {
    try {
      var raw = localStorage.getItem(FAV_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.images)) return parsed;
      }
    } catch (e) {
      /* reset corrupt favorites */
    }
    return { images: [] };
  }

  function saveFavorites(data) {
    localStorage.setItem(FAV_KEY, JSON.stringify({ images: data.images || [] }));
  }

  function remapFavoritesPrefix(oldPrefix, newPrefix) {
    var favs = loadFavorites();
    var changed = false;
    favs.images = favs.images.map(function (item) {
      var p = normalizePath(item.path);
      if (p === oldPrefix || p.indexOf(oldPrefix + '/') === 0) {
        changed = true;
        return {
          path: newPrefix === '' ? '' : newPrefix + p.slice(oldPrefix.length),
          created_at: item.created_at
        };
      }
      return item;
    }).filter(function (item) { return Boolean(item.path); });
    if (changed) saveFavorites(favs);
  }

  function collectUnreferencedBlobs(vfs, candidateBlobIds) {
    if (!candidateBlobIds.length) return;
    var used = {};
    Object.keys(vfs.nodes).forEach(function (k) {
      var b = vfs.nodes[k].blobId;
      if (b) used[b] = true;
    });
    var bgId = localStorage.getItem(BG_ID_KEY);
    if (bgId) used[bgId] = true;
    candidateBlobIds.forEach(function (id) {
      if (!used[id]) deleteBlobRecord(id);
    });
  }

  /* ---- VFS Mutations ---- */
  function splitCollisionName(fileName) {
    var dot = fileName.lastIndexOf('.');
    if (dot <= 0) return { stem: fileName, ext: '' };
    return { stem: fileName.slice(0, dot), ext: fileName.slice(dot) };
  }

  function uniqueNameInDir(vfs, dirPath, desiredName) {
    if (!vfs.nodes[joinPath(dirPath, desiredName)]) return desiredName;
    var parts = splitCollisionName(desiredName);
    var n = 1;
    while (vfs.nodes[joinPath(dirPath, parts.stem + ' (' + n + ')' + parts.ext)]) {
      n++;
    }
    return parts.stem + ' (' + n + ')' + parts.ext;
  }

  function ensureDirPath(vfs, rawDir) {
    var target = normalizePath(rawDir);
    if (target === '/') return true;
    var parts = target.slice(1).split('/');
    var cur = '';
    var ts = nowTimestamp();
    for (var i = 0; i < parts.length; i++) {
      cur += '/' + parts[i];
      if (!vfs.nodes[cur]) {
        vfs.nodes[cur] = { type: 'dir', name: parts[i], ctime: ts, mtime: ts };
      } else if (vfs.nodes[cur].type !== 'dir') {
        return false;
      }
    }
    return true;
  }

  function mutateMkdir(rawParent, rawName) {
    var vfs = loadVfs();
    var pDir = resolveLegacyPath(rawParent || vfs.defaultPath || '/');
    var name = String(rawName || '').trim();
    if (!vfs.nodes[pDir] || vfs.nodes[pDir].type !== 'dir') {
      return { code: 404, body: { status: 'error', error: '目标父目录不存在' } };
    }
    if (isInvalidSegment(name)) {
      return { code: 400, body: { status: 'error', error: '文件夹名称不合法' } };
    }
    var nextPath = joinPath(pDir, name);
    if (vfs.nodes[nextPath]) {
      return { code: 409, body: { status: 'error', error: '同名文件或文件夹已存在' } };
    }
    var ts = nowTimestamp();
    vfs.nodes[nextPath] = { type: 'dir', name: name, ctime: ts, mtime: ts };
    saveVfs(vfs);
    return { code: 200, body: { status: 'ok', path: nextPath, name: name } };
  }

  function relocateSubtree(vfs, srcPath, destPath, newBaseName) {
    var prefix = srcPath + '/';
    var toMove = Object.keys(vfs.nodes).filter(function (k) {
      return k === srcPath || k.indexOf(prefix) === 0;
    });
    var ts = nowTimestamp();
    toMove.sort(function (a, b) { return a.length - b.length; });
    toMove.forEach(function (oldKey) {
      var node = vfs.nodes[oldKey];
      delete vfs.nodes[oldKey];
      var mapped = destPath + oldKey.slice(srcPath.length);
      if (oldKey === srcPath && newBaseName) node.name = newBaseName;
      node.mtime = ts;
      vfs.nodes[mapped] = node;
    });
    remapFavoritesPrefix(srcPath, destPath);
  }

  function mutateRename(rawPath, rawNewName) {
    var vfs = loadVfs();
    var src = normalizePath(safeDecode(rawPath));
    var newName = String(rawNewName || '').trim();
    if (src === '/' || !vfs.nodes[src]) {
      return { code: 404, body: { status: 'error', error: '原路径不存在' } };
    }
    if (isInvalidSegment(newName)) {
      return { code: 400, body: { status: 'error', error: '新名称不合法' } };
    }
    var dest = joinPath(parentPath(src), newName);
    if (dest === src) {
      return { code: 200, body: { status: 'ok', path: dest } };
    }
    if (vfs.nodes[dest]) {
      return { code: 409, body: { status: 'error', error: '目标名称已存在' } };
    }
    relocateSubtree(vfs, src, dest, newName);
    saveVfs(vfs);
    return { code: 200, body: { status: 'ok', path: dest } };
  }

  function mutateMove(rawSrc, rawTargetDir) {
    var vfs = loadVfs();
    var src = normalizePath(safeDecode(rawSrc));
    var targetDir = normalizePath(safeDecode(rawTargetDir));
    if (src === '/' || !vfs.nodes[src]) {
      return { code: 404, body: { status: 'error', error: '源文件或文件夹不存在' } };
    }
    if (!vfs.nodes[targetDir] || vfs.nodes[targetDir].type !== 'dir') {
      return { code: 404, body: { status: 'error', error: '目标目录不存在' } };
    }
    if (targetDir === src || targetDir.indexOf(src + '/') === 0) {
      return { code: 400, body: { status: 'error', error: '不能移动到自身或子目录中' } };
    }
    var dest = joinPath(targetDir, baseName(src));
    if (dest === src) {
      return { code: 200, body: { status: 'ok', path: dest } };
    }
    if (vfs.nodes[dest]) {
      return { code: 409, body: { status: 'error', error: '目标目录已存在同名项目' } };
    }
    relocateSubtree(vfs, src, dest, baseName(src));
    saveVfs(vfs);
    return { code: 200, body: { status: 'ok', path: dest } };
  }

  function removeOnePath(vfs, rawTarget) {
    var target = normalizePath(safeDecode(rawTarget));
    if (target === '/' || !vfs.nodes[target]) {
      return { ok: false, path: target, error: target === '/' ? '根目录不可删除' : '项目不存在' };
    }
    var prefix = target + '/';
    var keys = Object.keys(vfs.nodes).filter(function (k) {
      return k === target || k.indexOf(prefix) === 0;
    });
    var deletedBlobs = [];
    keys.forEach(function (k) {
      if (vfs.nodes[k] && vfs.nodes[k].blobId) deletedBlobs.push(vfs.nodes[k].blobId);
      delete vfs.nodes[k];
    });
    remapFavoritesPrefix(target, '');
    return { ok: true, path: target, blobs: deletedBlobs };
  }

  function mutateDelete(rawTarget) {
    var vfs = loadVfs();
    var res = removeOnePath(vfs, rawTarget);
    if (!res.ok) return { code: 404, body: { status: 'error', error: res.error } };
    saveVfs(vfs);
    collectUnreferencedBlobs(vfs, res.blobs);
    return { code: 200, body: { status: 'ok', deleted: res.path } };
  }

  function mutateBatchDelete(rawPaths) {
    var vfs = loadVfs();
    var list = Array.isArray(rawPaths) ? rawPaths : [];
    var succeeded = [];
    var failed = [];
    var candidateBlobs = [];
    list.forEach(function (item) {
      var res = removeOnePath(vfs, item);
      if (res.ok) {
        succeeded.push(res.path);
        candidateBlobs = candidateBlobs.concat(res.blobs);
      } else {
        failed.push({ path: res.path, error: res.error });
      }
    });
    saveVfs(vfs);
    collectUnreferencedBlobs(vfs, candidateBlobs);
    return { code: 200, body: { status: 'ok', succeeded: succeeded, failed: failed } };
  }

  /* ---- Pure JS STORE ZIP Builder (Zero Dependencies) ---- */
  var CRC_TABLE = (function () {
    var tbl = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function encodeZip(entries) {
    var encoder = new TextEncoder();
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    entries.forEach(function (entry) {
      var nameBytes = encoder.encode(entry.name);
      var data = entry.data || new Uint8Array(0);
      var sum = crc32(data);
      var len = data.byteLength;

      var localHdr = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(localHdr.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); /* UTF-8 filenames */
      lv.setUint16(8, 0, true);      /* STORE */
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, sum, true);
      lv.setUint32(18, len, true);
      lv.setUint32(22, len, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHdr.set(nameBytes, 30);
      localParts.push(localHdr, data);

      var centralHdr = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(centralHdr.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, sum, true);
      cv.setUint32(20, len, true);
      cv.setUint32(24, len, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHdr.set(nameBytes, 46);
      centralParts.push(centralHdr);

      offset += localHdr.byteLength + len;
    });

    var centralSize = centralParts.reduce(function (acc, p) { return acc + p.byteLength; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(localParts.concat(centralParts, [eocd]), { type: 'application/zip' });
  }

  function readNodeBytes(node, originalFetch) {
    if (typeof node.content === 'string') {
      return Promise.resolve(new TextEncoder().encode(node.content));
    }
    if (node.blobId) {
      return getBlobRecord(node.blobId).then(function (rec) {
        return rec && rec.blob ? rec.blob.arrayBuffer().then(function (buf) { return new Uint8Array(buf); }) : new Uint8Array(0);
      });
    }
    if (node.sitePath) {
      return originalFetch('../../' + String(node.sitePath).replace(/^\/+/, ''))
        .then(function (resp) { return resp.ok ? resp.arrayBuffer() : new ArrayBuffer(0); })
        .then(function (buf) { return new Uint8Array(buf); });
    }
    return Promise.resolve(new Uint8Array(0));
  }

  function buildZipResponse(rawPath, originalFetch) {
    var vfs = loadVfs();
    var target = resolveLegacyPath(rawPath);
    var node = vfs.nodes[target];
    if (node && node.type === 'link') {
      var linkInfo = resolveLinkNode(vfs, target);
      if (!linkInfo.broken && linkInfo.targetNode) {
        target = linkInfo.targetPath;
        node = linkInfo.targetNode;
      } else {
        node = null;
      }
    }
    if (!node) {
      return Promise.resolve(jsonResponse({ status: 'error', error: '目标不存在' }, 404));
    }
    var baseLabel = baseName(target) || 'workspace';
    var targets = [];
    if (node.type === 'file') {
      targets.push({ archiveName: node.name, node: node });
    } else {
      var prefix = target === '/' ? '/' : target + '/';
      Object.keys(vfs.nodes).sort().forEach(function (k) {
        var child = vfs.nodes[k];
        if (child && child.type === 'file' && k.indexOf(prefix) === 0) {
          var rel = k.slice(prefix.length);
          targets.push({ archiveName: baseLabel + '/' + rel, node: child });
        }
      });
    }
    return Promise.all(targets.map(function (item) {
      return readNodeBytes(item.node, originalFetch).then(function (bytes) {
        return { name: item.archiveName, data: bytes };
      });
    })).then(function (entries) {
      var blob = encodeZip(entries);
      var fname = baseLabel + '.zip';
      return new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Length': String(blob.size),
          'Content-Disposition': 'attachment; filename="' + encodeURIComponent(fname) + '"; filename*=UTF-8\'\'' + encodeURIComponent(fname)
        }
      });
    });
  }

  /* ---- Messages Helpers ---- */
  function loadMessages() {
    var defaultMsgs = [
      { id: 1, sender: '系统通知', content: '欢迎使用 jm-view-server，支持列表、网格与分栏浏览，含图片的文件夹可直接进入看本模式。' },
      { id: 2, sender: '使用提示', content: '可在设置页调整默认阅读模式与自定义背景，也可通过侧栏「恢复初始内容」还原默认状态。' }
    ];
    try {
      var raw = localStorage.getItem(MSG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.messages)) {
          var migrated = false;
          parsed.messages = parsed.messages.map(function (m) {
            if (!m || typeof m !== 'object') return m;
            if (!m.time_str) m.time_str = m.created_at || nowTimestamp();
            m.is_server = Boolean(m.is_server);
            if (m.is_server && typeof m.content === 'string') {
              if (m.content.indexOf('纯前端静态预览模式') !== -1) {
                m.sender = defaultMsgs[0].sender;
                m.content = defaultMsgs[0].content;
                migrated = true;
              } else if (m.content.indexOf('虚拟目录') !== -1) {
                m.sender = defaultMsgs[1].sender;
                m.content = defaultMsgs[1].content;
                migrated = true;
              }
            }
            return m;
          });
          if (migrated) saveMessages(parsed);
          return parsed;
        }
      }
    } catch (e) {
      /* seed below */
    }
    var ts = nowTimestamp();
    var seeded = {
      nextId: 3,
      messages: [
        { id: 1, sender: defaultMsgs[0].sender, content: defaultMsgs[0].content, time_str: ts, is_server: true },
        { id: 2, sender: defaultMsgs[1].sender, content: defaultMsgs[1].content, time_str: ts, is_server: true }
      ]
    };
    localStorage.setItem(MSG_KEY, JSON.stringify(seeded));
    return seeded;
  }

  function saveMessages(data) {
    localStorage.setItem(MSG_KEY, JSON.stringify(data));
  }

  /* ---- Sync Helpers ---- */
  function loadSyncStore() {
    try {
      var raw = localStorage.getItem(SYNC_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.scopes) return parsed;
      }
    } catch (e) {
      /* seed below */
    }
    var initialEntries = {};
    var bmList = readCurrentOrDefaultBookmarks();
    bmList.forEach(function (bm, idx) {
      var normKey = String(bm.path || '').replace(/\\/g, '/').replace(/\/+$/, '');
      initialEntries['bookmark:' + normKey] = { value: bm, revision: idx + 1 };
    });
    var seeded = {
      version: 1,
      server_id: 'jmv-mock-preview',
      revision: Math.max(1, bmList.length),
      config_revision: 1,
      enabled: true,
      scopes: cloneJson(DEFAULT_SCOPES),
      entries: initialEntries
    };
    localStorage.setItem(SYNC_KEY, JSON.stringify(seeded));
    return seeded;
  }

  function saveSyncStore(store) {
    localStorage.setItem(SYNC_KEY, JSON.stringify(store));
  }

  /* ---- HTTP Request Routing ---- */
  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function parseRequestBody(body, headers) {
    if (!body) return Promise.resolve({ type: 'empty', data: {} });
    if (body instanceof FormData) return Promise.resolve({ type: 'formdata', data: body });
    if (body instanceof URLSearchParams) {
      var obj = {};
      body.forEach(function (v, k) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          obj[k] = Array.isArray(obj[k]) ? obj[k].concat(v) : [obj[k], v];
        } else {
          obj[k] = v;
        }
      });
      return Promise.resolve({ type: 'form', data: obj });
    }
    var textPromise = typeof body === 'string'
      ? Promise.resolve(body)
      : body instanceof Blob
        ? body.text()
        : Promise.resolve(String(body));
    return textPromise.then(function (raw) {
      var ctype = '';
      if (headers && typeof headers.get === 'function') ctype = headers.get('Content-Type') || '';
      else if (headers && typeof headers === 'object') ctype = headers['Content-Type'] || headers['content-type'] || '';
      var trimmed = raw.trim();
      if (ctype.indexOf('json') !== -1 || trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          return { type: 'json', data: trimmed ? JSON.parse(trimmed) : {} };
        } catch (e) {
          /* fall through to form parse */
        }
      }
      var params = new URLSearchParams(raw);
      var map = {};
      params.forEach(function (v, k) {
        if (Object.prototype.hasOwnProperty.call(map, k)) {
          map[k] = Array.isArray(map[k]) ? map[k].concat(v) : [map[k], v];
        } else {
          map[k] = v;
        }
      });
      return { type: 'form', data: map };
    });
  }

  function isMockPathname(pathname) {
    return pathname === '/upload_file' ||
      pathname === '/__jmv_blob__' ||
      pathname.endsWith('/__jmv_blob__') ||
      pathname === '/__jmv_missing__' ||
      pathname.endsWith('/__jmv_missing__') ||
      pathname.indexOf('/api/') === 0 ||
      pathname.indexOf('/works/jm-view-server/api/') !== -1 ||
      pathname.indexOf('/open/') === 0 ||
      pathname === '/view_file' ||
      pathname === '/login' ||
      pathname === '/logout';
  }

  function canonicalApiPath(pathname) {
    var marker = '/works/jm-view-server/';
    var idx = pathname.indexOf(marker);
    if (idx >= 0) return '/' + pathname.slice(idx + marker.length);
    if (pathname.endsWith('/__jmv_blob__')) return '/__jmv_blob__';
    if (pathname.endsWith('/__jmv_missing__')) return '/__jmv_missing__';
    return pathname;
  }

  function handleBlobFetch(url) {
    var id = url.searchParams.get('id') || '';
    if (!id) return Promise.resolve(new Response('', { status: 404 }));
    return getBlobRecord(id).then(function (rec) {
      if (!rec || !rec.blob) return new Response('', { status: 404 });
      var blob = rec.blob;
      var mime = rec.mime || blob.type || 'image/webp';
      var stream = typeof blob.stream === 'function'
        ? blob.stream()
        : new ReadableStream({
            start: function (controller) {
              blob.arrayBuffer().then(function (buf) {
                controller.enqueue(new Uint8Array(buf));
                controller.close();
              }, function (err) {
                controller.error(err);
              });
            }
          });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(blob.size)
        }
      });
    }).catch(function () {
      return new Response('', { status: 404 });
    });
  }

  function handleFavoritesCopy(bodyData) {
    var vfs = loadVfs();
    var destination = resolveLegacyPath(bodyData.destination || vfs.defaultPath || '/');
    var mode = bodyData.mode || (bodyData.clear === true ? 'copy_clear' : 'copy');
    if (!ensureDirPath(vfs, destination)) {
      return jsonResponse({ status: 'error', error: '目标路径是已存在的文件，无法作为导出目录' }, 400);
    }
    var favs = loadFavorites();
    var total = favs.images.length;
    var copied = 0;
    var moved = 0;
    var renamed = 0;
    var skipped = 0;
    var failed = 0;
    var issues = [];
    var remaining = [];
    var clearedPaths = [];
    var ts = nowTimestamp();

    favs.images.forEach(function (item) {
      var srcPath = resolveLegacyPath(item.path);
      var srcNode = vfs.nodes[srcPath];
      if (!srcNode || srcNode.type !== 'file') {
        skipped++;
        issues.push({ path: srcPath, error: '源文件不存在' });
        remaining.push(item);
        return;
      }
      var desiredName = srcNode.name;
      var directDest = joinPath(destination, desiredName);
      if (directDest === srcPath) {
        skipped++;
        if (mode === 'copy_clear') clearedPaths.push(srcPath);
        else remaining.push(item);
        return;
      }
      var finalName = uniqueNameInDir(vfs, destination, desiredName);
      if (finalName !== desiredName) renamed++;
      var finalPath = joinPath(destination, finalName);

      if (mode === 'move') {
        delete vfs.nodes[srcPath];
        srcNode.name = finalName;
        srcNode.mtime = ts;
        vfs.nodes[finalPath] = srcNode;
        moved++;
        clearedPaths.push(srcPath);
      } else {
        vfs.nodes[finalPath] = {
          type: 'file',
          name: finalName,
          size: srcNode.size,
          ctime: ts,
          mtime: ts,
          sitePath: srcNode.sitePath || '',
          blobId: srcNode.blobId || '',
          mime: srcNode.mime || ''
        };
        copied++;
        if (mode === 'copy_clear') clearedPaths.push(srcPath);
        else remaining.push(item);
      }
    });

    saveVfs(vfs);
    var cleared = 0;
    if (mode === 'copy_clear' || mode === 'move') {
      cleared = clearedPaths.length;
      saveFavorites({ images: remaining });
    }
    return jsonResponse({
      status: 'ok',
      destination: destination,
      mode: mode,
      total: total,
      copied: copied,
      moved: moved,
      renamed: renamed,
      skipped: skipped,
      failed: failed,
      issues: issues,
      cleared: cleared,
      cleared_paths: clearedPaths,
      clear_error: null
    }, 200);
  }

  function handleSyncConfig(method, parsedBody) {
    var store = loadSyncStore();
    if (method === 'GET') {
      return jsonResponse({
        version: store.version,
        server_id: store.server_id,
        revision: store.config_revision,
        enabled: Boolean(store.enabled),
        scopes: cloneJson(store.scopes),
        editable: true
      }, 200);
    }
    if (method === 'PUT') {
      var data = parsedBody.data || {};
      if (typeof data.enabled === 'boolean') store.enabled = data.enabled;
      if (data.scopes && typeof data.scopes === 'object') {
        Object.keys(DEFAULT_SCOPES).forEach(function (key) {
          if (typeof data.scopes[key] === 'boolean') store.scopes[key] = data.scopes[key];
        });
      }
      store.config_revision = (Number(store.config_revision) || 0) + 1;
      saveSyncStore(store);
      return jsonResponse({
        version: store.version,
        server_id: store.server_id,
        revision: store.config_revision,
        enabled: Boolean(store.enabled),
        scopes: cloneJson(store.scopes),
        editable: true
      }, 200);
    }
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  function handleSyncState(method, parsedBody) {
    var store = loadSyncStore();
    if (method === 'GET') {
      return jsonResponse({
        version: store.version,
        revision: store.revision,
        enabled: Boolean(store.enabled),
        scopes: cloneJson(store.scopes),
        entries: cloneJson(store.entries || {})
      }, 200);
    }
    if (method === 'POST') {
      var payload = parsedBody.data || {};
      var changes = Array.isArray(payload.changes) ? payload.changes : [];
      var conflicts = [];
      changes.forEach(function (chg) {
        if (!chg || !chg.key) return;
        var existing = store.entries[chg.key];
        var existingRev = existing ? Number(existing.revision) || 0 : 0;
        var baseRev = chg.base_revision == null ? existingRev : Number(chg.base_revision) || 0;
        if (existing && baseRev < existingRev) {
          conflicts.push({ key: chg.key, current: existing });
          return;
        }
        var nextRev = (Number(store.revision) || 0) + 1;
        store.revision = nextRev;
        if (chg.value === null) {
          store.entries[chg.key] = { value: null, revision: nextRev };
        } else {
          store.entries[chg.key] = { value: chg.value, revision: nextRev };
        }
      });
      saveSyncStore(store);
      if (conflicts.length) {
        return jsonResponse({
          error: 'Sync conflict',
          conflicts: conflicts,
          revision: store.revision,
          entries: cloneJson(store.entries)
        }, 409);
      }
      return jsonResponse({
        version: store.version,
        revision: store.revision,
        enabled: Boolean(store.enabled),
        scopes: cloneJson(store.scopes),
        entries: cloneJson(store.entries)
      }, 200);
    }
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  function handleUploadFiles(formData) {
    var vfs = loadVfs();
    var rawDir = formData.get('path') || vfs.defaultPath || '/';
    var targetDir = resolveExistingDir(vfs, rawDir);
    var files = formData.getAll('file').filter(function (item) {
      return item && typeof item.arrayBuffer === 'function' && item.name;
    });
    if (!files.length) {
      return Promise.resolve(jsonResponse({ status: 'error', error: '未选择上传文件' }, 400));
    }
    var ts = nowTimestamp();
    var targetPaths = [];
    var filenames = [];
    var tasks = files.map(function (file) {
      var finalName = uniqueNameInDir(vfs, targetDir, baseName('/' + file.name) || file.name);
      var targetPath = joinPath(targetDir, finalName);
      var blobId = 'up-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      var mime = file.type || guessMime(finalName);
      // 先在本次快照里占用文件名，同一批的同名图片也能依次编号。
      vfs.nodes[targetPath] = {
        type: 'file', name: finalName, size: file.size, ctime: ts, mtime: ts, blobId: blobId, mime: mime
      };
      targetPaths.push(targetPath);
      filenames.push(finalName);
      return putBlobRecord(blobId, file, { mime: mime, name: finalName });
    });
    return Promise.all(tasks).then(function () {
      saveVfs(vfs);
      return jsonResponse({
        status: 'ok',
        target_path: targetPaths[0] || '',
        target_paths: targetPaths,
        target_dir: targetDir,
        filenames: filenames,
        uploaded_count: targetPaths.length
      }, 200);
    });
  }

  function handleUploadBg(formData) {
    var picked = null;
    formData.forEach(function (val) {
      if (!picked && val && typeof val.arrayBuffer === 'function') picked = val;
    });
    if (!picked) {
      return Promise.resolve(jsonResponse({ status: 'error', error: '未选择背景图片' }, 400));
    }
    var mime = picked.type || guessMime(picked.name, 'image/webp');
    return putBlobRecord('custom-bg', picked, { mime: mime, name: picked.name || 'bg' }).then(function () {
      localStorage.setItem(BG_ID_KEY, 'custom-bg');
      return jsonResponse({ status: 'ok', url: '/api/background?t=' + Date.now() }, 200);
    });
  }

  var DEMO_UPDATE_DEFAULT_FEED = 'https://api.github.com/repos/hect0x7/jm-view-server/releases/latest';
  var demoAboutState = {
    auto_check: true,
    custom_feed_url: '',
    checked_at: Math.floor(Date.now() / 1000) - 180,
    started_at: Math.floor(Date.now() / 1000) - 420,
    root: '/works/comics',
    port: 8080,
    open_browser: true,
    autostart: false
  };
  var DEMO_V040_CHANGELOG = [
    '### 新增功能',
    '- 新增免装 Python 的独立安装包与便携版：Windows 安装包（免 UAC、桌面快捷方式、文件夹右键「用 jm-view-server 打开」）、macOS arm64 与 Linux x64，随 Release 附带 `SHA256SUMS.txt`。',
    '- 新增 Windows 原生系统托盘、单实例保护与持久化桌面配置，双击 `jm-view-server.exe` 无黑窗后台运行。',
    '- 新增应用内与命令行自动更新：支持可选「启动时自动检查」、自定义 HTTPS 镜像源、结构化 Changelog 与 `SHA256SUMS.txt` 校验。',
    '- 新增离线局域网扫码连接（`/api/lan_qr.svg`）：点击顶栏地址胶囊即可手机扫码直达。',
    '### 体验优化',
    '- 冻结桌面模式默认监听 `8080`（冲突自动顺延 `8081-8099`），并适配冻结模式下的视频缩略图与 HTTPS 证书加载。',
    '- 在设置页新增「关于与更新」中心，统一管理版本更新、扫码连接与本机服务状态。'
  ].join('\n');

  function handleAboutAndDesktopDemo(path, method, parsed) {
    var body = (parsed && parsed.data && typeof parsed.data === 'object') ? parsed.data : {};
    var activeFeed = demoAboutState.custom_feed_url || DEMO_UPDATE_DEFAULT_FEED;

    if (path === '/api/update/check' && method === 'GET') {
      demoAboutState.checked_at = Math.floor(Date.now() / 1000);
      return jsonResponse({
        current: '0.4.0',
        latest: '0.4.0',
        available: false,
        kind: 'setup',
        can_apply: false,
        notes: DEMO_V040_CHANGELOG,
        html_url: 'https://github.com/hect0x7/jm-view-server/releases/tag/v0.4.0',
        download_url: 'https://github.com/hect0x7/jm-view-server/releases/download/v0.4.0/jm-view-server-0.4.0-windows-x64-setup.exe',
        feed_url: activeFeed,
        default_feed_url: DEMO_UPDATE_DEFAULT_FEED,
        custom_feed_url: demoAboutState.custom_feed_url,
        auto_check: demoAboutState.auto_check,
        published_at: '2026-12-24T06:35:00Z',
        asset: {
          name: 'jm-view-server-0.4.0-windows-x64-setup.exe',
          size: 22500000,
          download_url: 'https://github.com/hect0x7/jm-view-server/releases/download/v0.4.0/jm-view-server-0.4.0-windows-x64-setup.exe'
        },
        sha256_verified_required: true,
        checked_at: demoAboutState.checked_at,
        error: null,
        pip_command: 'python -m pip install -U jm-view-server'
      }, 200);
    }

    if (path === '/api/update/settings') {
      if (method === 'PUT') {
        if (typeof body.auto_check === 'boolean') {
          demoAboutState.auto_check = body.auto_check;
        }
        if (typeof body.custom_feed_url === 'string') {
          var trimmed = body.custom_feed_url.trim();
          if (trimmed && !/^https:\/\//i.test(trimmed)) {
            return jsonResponse({ error: '自定义更新地址必须使用 https:// 协议' }, 400);
          }
          demoAboutState.custom_feed_url = trimmed;
        }
      }
      var currentFeed = demoAboutState.custom_feed_url || DEMO_UPDATE_DEFAULT_FEED;
      return jsonResponse({
        auto_check: demoAboutState.auto_check,
        custom_feed_url: demoAboutState.custom_feed_url,
        active_feed_url: currentFeed,
        default_feed_url: DEMO_UPDATE_DEFAULT_FEED,
        env_override: false,
        editable: true
      }, 200);
    }

    if (path === '/api/update/status' && method === 'GET') {
      return jsonResponse({ state: 'idle', progress: 0, downloaded: 0, total: 0, version: null, error: null }, 200);
    }

    if (path === '/api/update/apply' && method === 'POST') {
      return jsonResponse({ error: '在线演示模式不执行安装包下载，请点击下方安装包链接前往 GitHub Releases 获取。' }, 409);
    }

    if (path === '/api/desktop/status' && method === 'GET') {
      return jsonResponse({
        desktop: true,
        version: '0.4.0',
        mode: 'setup',
        root: demoAboutState.root,
        port: demoAboutState.port,
        preferred_port: demoAboutState.port,
        lan_url: 'https://hect0x7.github.io/works/jm-view-server/',
        log_dir: '~/.jm_view_server/logs',
        data_dir: '~/.jm_view_server',
        autostart: demoAboutState.autostart,
        autostart_supported: true,
        pick_folder_supported: false,
        open_browser: demoAboutState.open_browser,
        check_update: demoAboutState.auto_check,
        password_set: false,
        started_at: demoAboutState.started_at
      }, 200);
    }

    if (path === '/api/desktop/config' && method === 'PUT') {
      if (typeof body.root === 'string' && body.root.trim()) {
        demoAboutState.root = body.root.trim();
      }
      if (body.port !== undefined) {
        var nextPort = parseInt(body.port, 10);
        if (!Number.isFinite(nextPort) || nextPort < 1 || nextPort > 65535) {
          return jsonResponse({ ok: false, error: '端口号需在 1–65535 之间' }, 400);
        }
        demoAboutState.port = nextPort;
      }
      if (typeof body.open_browser === 'boolean') demoAboutState.open_browser = body.open_browser;
      if (typeof body.autostart === 'boolean') demoAboutState.autostart = body.autostart;
      if (typeof body.check_update === 'boolean') demoAboutState.auto_check = body.check_update;
      return jsonResponse({ ok: true, restart: false, port: demoAboutState.port }, 200);
    }

    if (path === '/api/desktop/pick-folder' && method === 'POST') {
      return jsonResponse({ path: null }, 200);
    }

    if (path === '/api/desktop/open-path' && method === 'POST') {
      return jsonResponse({ ok: true, demo: true }, 200);
    }

    if (path === '/api/desktop/shutdown' && method === 'POST') {
      return jsonResponse({ ok: true, demo: true }, 200);
    }

    return jsonResponse({ error: 'Unhandled demo endpoint: ' + path }, 404);
  }

  function dispatchMockRequest(urlStr, init, originalFetch) {
    var url = new URL(urlStr, window.location.href);
    var path = canonicalApiPath(url.pathname);
    var method = String((init && init.method) || 'GET').toUpperCase();

    if (path === '/__jmv_blob__') return handleBlobFetch(url);
    if (path === '/__jmv_missing__') return Promise.resolve(new Response('', { status: 404 }));

    if (path === '/api/info' && method === 'GET') {
      return Promise.resolve(jsonResponse({
        status: 'ok',
        name: 'jm-view-server',
        version: '0.4.0',
        auth_enabled: false,
        preview: true,
        mode: 'setup',
        desktop: true,
        update: { available: false, latest: '0.4.0' }
      }, 200));
    }

    if (path === '/api/lan_qr.svg' && method === 'GET') {
      var demoQrSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" width="37" height="37" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="currentColor" d="M2,2h7v1h-7zM11,2h2v1h-2zM14,2h1v1h-1zM18,2h1v1h-1zM20,2h6v1h-6zM28,2h7v1h-7zM2,3h1v1h-1zM8,3h1v1h-1zM14,3h1v1h-1zM17,3h1v1h-1zM20,3h1v1h-1zM22,3h3v1h-3zM26,3h1v1h-1zM28,3h1v1h-1zM34,3h1v1h-1zM2,4h1v1h-1zM4,4h3v1h-3zM8,4h1v1h-1zM10,4h1v1h-1zM12,4h1v1h-1zM16,4h1v1h-1zM22,4h3v1h-3zM26,4h1v1h-1zM28,4h1v1h-1zM30,4h3v1h-3zM34,4h1v1h-1zM2,5h1v1h-1zM4,5h3v1h-3zM8,5h1v1h-1zM10,5h3v1h-3zM17,5h1v1h-1zM20,5h1v1h-1zM24,5h1v1h-1zM26,5h1v1h-1zM28,5h1v1h-1zM30,5h3v1h-3zM34,5h1v1h-1zM2,6h1v1h-1zM4,6h3v1h-3zM8,6h1v1h-1zM10,6h2v1h-2zM15,6h4v1h-4zM22,6h1v1h-1zM24,6h2v1h-2zM28,6h1v1h-1zM30,6h3v1h-3zM34,6h1v1h-1zM2,7h1v1h-1zM8,7h1v1h-1zM10,7h1v1h-1zM12,7h1v1h-1zM14,7h2v1h-2zM19,7h3v1h-3zM23,7h1v1h-1zM26,7h1v1h-1zM28,7h1v1h-1zM34,7h1v1h-1zM2,8h7v1h-7zM10,8h1v1h-1zM12,8h1v1h-1zM14,8h1v1h-1zM16,8h1v1h-1zM18,8h1v1h-1zM20,8h1v1h-1zM22,8h1v1h-1zM24,8h1v1h-1zM26,8h1v1h-1zM28,8h7v1h-7zM10,9h1v1h-1zM13,9h2v1h-2zM16,9h1v1h-1zM18,9h1v1h-1zM20,9h4v1h-4zM25,9h1v1h-1zM2,10h1v1h-1zM4,10h5v1h-5zM12,10h1v1h-1zM15,10h2v1h-2zM18,10h5v1h-5zM28,10h5v1h-5zM3,11h1v1h-1zM5,11h1v1h-1zM9,11h1v1h-1zM11,11h2v1h-2zM15,11h2v1h-2zM18,11h9v1h-9zM28,11h2v1h-2zM31,11h2v1h-2zM34,11h1v1h-1zM2,12h1v1h-1zM4,12h1v1h-1zM7,12h6v1h-6zM15,12h5v1h-5zM26,12h2v1h-2zM30,12h1v1h-1zM32,12h2v1h-2zM3,13h2v1h-2zM11,13h1v1h-1zM14,13h2v1h-2zM18,13h3v1h-3zM23,13h1v1h-1zM27,13h2v1h-2zM30,13h3v1h-3zM34,13h1v1h-1zM3,14h4v1h-4zM8,14h1v1h-1zM10,14h1v1h-1zM12,14h1v1h-1zM16,14h1v1h-1zM18,14h1v1h-1zM21,14h2v1h-2zM30,14h2v1h-2zM34,14h1v1h-1zM2,15h3v1h-3zM11,15h4v1h-4zM17,15h1v1h-1zM19,15h2v1h-2zM23,15h1v1h-1zM25,15h1v1h-1zM28,15h1v1h-1zM31,15h1v1h-1zM33,15h2v1h-2zM4,16h1v1h-1zM7,16h2v1h-2zM11,16h1v1h-1zM13,16h1v1h-1zM16,16h4v1h-4zM22,16h1v1h-1zM24,16h1v1h-1zM26,16h3v1h-3zM31,16h3v1h-3zM2,17h2v1h-2zM5,17h2v1h-2zM9,17h1v1h-1zM13,17h3v1h-3zM17,17h1v1h-1zM20,17h1v1h-1zM23,17h6v1h-6zM32,17h1v1h-1zM2,18h1v1h-1zM8,18h1v1h-1zM10,18h3v1h-3zM17,18h1v1h-1zM19,18h1v1h-1zM27,18h1v1h-1zM29,18h2v1h-2zM34,18h1v1h-1zM3,19h1v1h-1zM5,19h1v1h-1zM12,19h1v1h-1zM14,19h1v1h-1zM18,19h1v1h-1zM20,19h3v1h-3zM25,19h1v1h-1zM28,19h2v1h-2zM31,19h2v1h-2zM34,19h1v1h-1zM2,20h1v1h-1zM4,20h1v1h-1zM7,20h2v1h-2zM10,20h3v1h-3zM14,20h1v1h-1zM16,20h3v1h-3zM20,20h1v1h-1zM24,20h1v1h-1zM27,20h4v1h-4zM32,20h2v1h-2zM3,21h1v1h-1zM7,21h1v1h-1zM10,21h3v1h-3zM14,21h2v1h-2zM18,21h1v1h-1zM22,21h6v1h-6zM29,21h6v1h-6zM3,22h2v1h-2zM8,22h1v1h-1zM10,22h2v1h-2zM13,22h2v1h-2zM17,22h1v1h-1zM20,22h1v1h-1zM23,22h1v1h-1zM27,22h1v1h-1zM29,22h3v1h-3zM33,22h2v1h-2zM2,23h4v1h-4zM7,23h1v1h-1zM9,23h1v1h-1zM11,23h1v1h-1zM13,23h1v1h-1zM15,23h1v1h-1zM17,23h3v1h-3zM22,23h1v1h-1zM25,23h1v1h-1zM27,23h2v1h-2zM31,23h1v1h-1zM34,23h1v1h-1zM2,24h1v1h-1zM5,24h1v1h-1zM7,24h2v1h-2zM10,24h6v1h-6zM20,24h2v1h-2zM24,24h1v1h-1zM28,24h1v1h-1zM31,24h3v1h-3zM2,25h1v1h-1zM4,25h1v1h-1zM6,25h1v1h-1zM9,25h1v1h-1zM11,25h1v1h-1zM13,25h2v1h-2zM18,25h1v1h-1zM21,25h3v1h-3zM29,25h6v1h-6zM2,26h1v1h-1zM5,26h9v1h-9zM15,26h2v1h-2zM18,26h2v1h-2zM21,26h2v1h-2zM24,26h1v1h-1zM26,26h6v1h-6zM33,26h2v1h-2zM10,27h4v1h-4zM15,27h1v1h-1zM18,27h5v1h-5zM26,27h1v1h-1zM30,27h1v1h-1zM32,27h1v1h-1zM34,27h1v1h-1zM2,28h7v1h-7zM11,28h1v1h-1zM16,28h4v1h-4zM22,28h1v1h-1zM24,28h3v1h-3zM28,28h1v1h-1zM30,28h1v1h-1zM32,28h1v1h-1zM2,29h1v1h-1zM8,29h1v1h-1zM10,29h2v1h-2zM14,29h2v1h-2zM18,29h3v1h-3zM25,29h2v1h-2zM30,29h5v1h-5zM2,30h1v1h-1zM4,30h3v1h-3zM8,30h1v1h-1zM10,30h2v1h-2zM15,30h1v1h-1zM18,30h1v1h-1zM21,30h4v1h-4zM26,30h6v1h-6zM2,31h1v1h-1zM4,31h3v1h-3zM8,31h1v1h-1zM10,31h1v1h-1zM12,31h1v1h-1zM15,31h1v1h-1zM17,31h1v1h-1zM19,31h2v1h-2zM23,31h1v1h-1zM25,31h3v1h-3zM30,31h3v1h-3zM34,31h1v1h-1zM2,32h1v1h-1zM4,32h3v1h-3zM8,32h1v1h-1zM10,32h2v1h-2zM15,32h5v1h-5zM22,32h1v1h-1zM24,32h3v1h-3zM28,32h2v1h-2zM2,33h1v1h-1zM8,33h1v1h-1zM13,33h5v1h-5zM23,33h2v1h-2zM30,33h3v1h-3zM2,34h7v1h-7zM10,34h1v1h-1zM12,34h3v1h-3zM16,34h2v1h-2zM19,34h2v1h-2zM24,34h6v1h-6zM33,34h1v1h-1z"/></svg>';
      return Promise.resolve(new Response(demoQrSvg, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-JMV-LAN-URL': 'https://hect0x7.github.io/works/jm-view-server/',
          'X-JMV-LAN-Reachable': '1'
        }
      }));
    }

    if (path === '/api/metadata' && method === 'GET') {
      var metaVfs = loadVfs();
      var reqMetaPath = resolveLegacyPath(url.searchParams.get('path') || '');
      var metaNode = metaVfs.nodes[reqMetaPath];
      if (metaNode && metaNode.type === 'link') {
        var metaLink = resolveLinkNode(metaVfs, reqMetaPath);
        if (!metaLink.broken && metaLink.targetNode) {
          reqMetaPath = metaLink.targetPath;
          metaNode = metaLink.targetNode;
        }
      }
      if (metaNode && metaNode.type === 'file') {
        reqMetaPath = parentPath(reqMetaPath);
        metaNode = metaVfs.nodes[reqMetaPath];
      }
      if (!metaNode || metaNode.type !== 'dir') {
        return Promise.resolve(jsonResponse({ error: '目录不存在' }, 404));
      }
      var dirMetaObj = readDirMetadata(metaVfs, reqMetaPath);
      var dirImgCnt = getDirectImageEntries(metaVfs, reqMetaPath).length;
      return Promise.resolve(jsonResponse({
        status: 'ok',
        path: reqMetaPath,
        metadata: dirMetaObj,
        summary: summarizeMetadata(dirMetaObj, baseName(reqMetaPath), dirImgCnt),
        inferred_jm_id: inferJmIdFromDirname(baseName(reqMetaPath)),
        dir_image_count: dirImgCnt
      }, 200));
    }

    if (path === '/api/metadata/raw' && method === 'GET') {
      var rawVfs = loadVfs();
      var rawFilePath = resolveLegacyPath(url.searchParams.get('path') || '');
      var rawNode = rawVfs.nodes[rawFilePath];
      if (!rawNode || rawNode.type !== 'file') {
        return Promise.resolve(jsonResponse({ error: '元数据文件不存在' }, 404));
      }
      if (!isMetadataFilename(rawNode.name)) {
        return Promise.resolve(jsonResponse({ error: '仅支持预览已知漫画元数据文件' }, 400));
      }
      var rawFmt = METADATA_FILENAME_TO_FMT[rawNode.name.toLowerCase()] || '';
      var rawText = typeof rawNode.content === 'string' ? rawNode.content : '';
      return Promise.resolve(jsonResponse({
        status: 'ok',
        filename: rawNode.name,
        format: rawFmt,
        content: rawText,
        download_url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(rawText)
      }, 200));
    }

    if (path === '/api/background' && method === 'GET') {
      var bgId = localStorage.getItem(BG_ID_KEY) || '';
      if (!bgId) return Promise.resolve(new Response('', { status: 404 }));
      return getBlobRecord(bgId).then(function (rec) {
        if (!rec || !rec.blob) return new Response('', { status: 404 });
        return new Response(rec.blob, {
          status: 200,
          headers: { 'Content-Type': rec.mime || rec.blob.type || 'image/webp' }
        });
      });
    }

    if (path === '/api/list_files' && method === 'GET') {
      var listing = listDirectory(url.searchParams.get('path'), false);
      return Promise.resolve(jsonResponse(listing, 200));
    }

    if (path === '/api/jm_images' && method === 'GET') {
      return Promise.resolve(jsonResponse(getAlbumPayload(url.searchParams.get('path'), { favorites: url.searchParams.get('favorites') === '1' }), 200));
    }

    if (path === '/api/download_zip' && method === 'GET') {
      return buildZipResponse(url.searchParams.get('path'), originalFetch);
    }

    if (path.indexOf('/open/') === 0) {
      return Promise.resolve(jsonResponse({
        status: 'error',
        error: '在线演示使用虚拟书库，在安装版的服务器电脑上可打开文件管理器'
      }, 400));
    }

    if (path === '/view_file' || path === '/api/thumb') {
      var reqPath = resolveLegacyPath(url.searchParams.get('path') || '');
      var vfs = loadVfs();
      var node = vfs.nodes[reqPath];
      if (node && node.type === 'link') {
        var linkInfo = resolveLinkNode(vfs, reqPath);
        if (!linkInfo.broken && linkInfo.targetNode) {
          node = linkInfo.targetNode;
        }
      }
      if (!node || node.type !== 'file') return Promise.resolve(new Response('', { status: 404 }));
      if (node.blobId) {
        return handleBlobFetch(new URL('/__jmv_blob__?id=' + encodeURIComponent(node.blobId), window.location.origin));
      }
      return originalFetch(buildThumbUrl(reqPath, node), {signal: init && init.signal});
    }

    return parseRequestBody(init && init.body, init && init.headers).then(function (parsed) {
      if (window.JmvMock.library && (path === '/api/blindbox' || path === '/api/radio/context' ||
          path === '/api/cuts' || path.startsWith('/api/cuts/'))) {
        return window.JmvMock.library.request(path, method, url.searchParams, parsed.data);
      }
      if (path === '/upload_file' && method === 'POST') {
        if (parsed.type !== 'formdata') return jsonResponse({ status: 'error', error: 'Invalid upload body' }, 400);
        return handleUploadFiles(parsed.data);
      }
      if (path === '/api/upload_bg' && method === 'POST') {
        if (parsed.type !== 'formdata') return jsonResponse({ status: 'error', error: 'Invalid upload body' }, 400);
        return handleUploadBg(parsed.data);
      }
      if (path === '/api/background/clear' && (method === 'POST' || method === 'DELETE')) {
        localStorage.removeItem(BG_ID_KEY);
        return deleteBlobRecord('custom-bg').then(function () {
          return jsonResponse({ status: 'ok' }, 200);
        });
      }
      if (path === '/api/mkdir' && method === 'POST') {
        var rMkdir = mutateMkdir(parsed.data.path || parsed.data.parent, parsed.data.name);
        return jsonResponse(rMkdir.body, rMkdir.code);
      }
      if (path === '/api/rename' && method === 'POST') {
        var rRen = mutateRename(parsed.data.path || parsed.data.old_path, parsed.data.new_name || parsed.data.name);
        return jsonResponse(rRen.body, rRen.code);
      }
      if (path === '/api/move' && method === 'POST') {
        var rMove = mutateMove(
          parsed.data.src || parsed.data.path || parsed.data.src_path,
          parsed.data.dst_dir || parsed.data.target_dir || parsed.data.target || parsed.data.dest
        );
        return jsonResponse(rMove.body, rMove.code);
      }
      if (path === '/api/delete' && method === 'POST') {
        var rDel = mutateDelete(parsed.data.path);
        return jsonResponse(rDel.body, rDel.code);
      }
      if (path === '/api/batch_delete' && method === 'POST') {
        var rawPaths = parsed.data.paths || parsed.data['paths[]'] || [];
        var paths = typeof rawPaths === 'string'
          ? rawPaths.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean)
          : Array.isArray(rawPaths) ? rawPaths : [rawPaths];
        var rBatch = mutateBatchDelete(paths);
        return jsonResponse(rBatch.body, rBatch.code);
      }
      if (path === '/api/favorites') {
        var favs = loadFavorites();
        if (method === 'GET') {
          return jsonResponse({ status: 'ok', images: favs.images }, 200);
        }
        if (method === 'PUT') {
          var addPath = resolveLegacyPath(parsed.data.path || '');
          if (addPath && addPath !== '/' && !favs.images.some(function (i) { return resolveLegacyPath(i.path) === addPath; })) {
            favs.images.unshift({ path: addPath, created_at: Math.floor(Date.now() / 1000) });
            saveFavorites(favs);
          }
          return jsonResponse({ status: 'ok', favorite: true }, 200);
        }
        if (method === 'DELETE') {
          if (parsed.data && parsed.data.path) {
            var rmPath = resolveLegacyPath(parsed.data.path);
            favs.images = favs.images.filter(function (i) { return resolveLegacyPath(i.path) !== rmPath; });
            saveFavorites(favs);
            return jsonResponse({ status: 'ok', favorite: false }, 200);
          }
          var clearedCount = favs.images.length;
          saveFavorites({ images: [] });
          return jsonResponse({ status: 'ok', cleared: clearedCount }, 200);
        }
      }
      if (path === '/api/favorites/copy' && method === 'POST') {
        return handleFavoritesCopy(parsed.data || {});
      }
      if (path === '/api/messages') {
        var msgStore = loadMessages();
        if (method === 'GET') {
          var sinceId = Number(url.searchParams.get('since_id')) || 0;
          var limit = Number(url.searchParams.get('limit')) || 0;
          var activeIds = msgStore.messages.map(function (m) { return Number(m.id); });
          var filtered = msgStore.messages.filter(function (m) { return Number(m.id) > sinceId; });
          if (limit > 0 && filtered.length > limit) filtered = filtered.slice(-limit);
          return jsonResponse({ status: 'ok', messages: filtered, active_ids: activeIds }, 200);
        }
        if (method === 'POST') {
          var content = String(parsed.data.content || '').trim();
          var sender = String(parsed.data.sender || '访客').trim() || '访客';
          if (!content) return jsonResponse({ status: 'error', error: '消息内容不能为空' }, 400);
          var entry = {
            id: msgStore.nextId++,
            sender: sender,
            content: content,
            time_str: nowTimestamp(),
            is_server: false
          };
          msgStore.messages.push(entry);
          saveMessages(msgStore);
          return jsonResponse({ status: 'ok', message: entry }, 200);
        }
        if (method === 'DELETE') {
          var idParam = url.searchParams.get('id') || (parsed.data && parsed.data.id);
          if (idParam) {
            msgStore.messages = msgStore.messages.filter(function (m) { return String(m.id) !== String(idParam); });
          } else {
            msgStore.messages = [];
          }
          saveMessages(msgStore);
          return jsonResponse({ status: 'ok' }, 200);
        }
      }
      if (path === '/api/metadata/backfill' && method === 'POST') {
        var bfData = parsed.data || {};
        var bfVfs = loadVfs();
        var bfPath = resolveLegacyPath(bfData.path || '');
        var bfNode = bfVfs.nodes[bfPath];
        if (bfNode && bfNode.type === 'link') {
          var bfLink = resolveLinkNode(bfVfs, bfPath);
          if (!bfLink.broken && bfLink.targetNode) {
            bfPath = bfLink.targetPath;
            bfNode = bfLink.targetNode;
          }
        }
        var isBatch = Boolean(bfData.batch) || ('recursive' in bfData) || ('dry_run' in bfData);
        if (bfNode && bfNode.type === 'file') {
          if (isBatch) return jsonResponse({ error: '批量补全需要目录路径，不能传入单个文件' }, 400);
          bfPath = parentPath(bfPath);
          bfNode = bfVfs.nodes[bfPath];
        }
        if (!bfNode || bfNode.type !== 'dir') {
          return jsonResponse({ error: '目录不存在' }, 404);
        }
        if (isBatch) {
          var recursive = bfData.recursive !== false;
          var dryRun = Boolean(bfData.dry_run);
          var overwriteBatch = Boolean(bfData.overwrite);
          var comicDirs = discoverComicDirsInVfs(bfVfs, bfPath, recursive);
          var report = {
            status: 'ok',
            root: bfPath,
            total_dirs: comicDirs.length,
            dry_run: dryRun,
            planned: [],
            succeeded: [],
            skipped_exists: [],
            skipped_no_id: [],
            no_id_dirs: [],
            failed: []
          };
          var rootPrefix = bfPath === '/' ? '/' : bfPath + '/';
          comicDirs.forEach(function (cDir) {
            if (!overwriteBatch && findDirMetadataNode(bfVfs, cDir)) {
              report.skipped_exists.push({ path: cDir, status: 'skipped_exists' });
              return;
            }
            var jid = inferJmIdFromDirname(baseName(cDir));
            if (!jid) {
              var rel = cDir === bfPath ? baseName(cDir) : (cDir.startsWith(rootPrefix) ? cDir.slice(rootPrefix.length) : cDir);
              report.skipped_no_id.push({ path: cDir, status: 'skipped_no_id' });
              report.no_id_dirs.push(rel || cDir);
              return;
            }
            if (dryRun) {
              report.planned.push({ path: cDir, jm_id: jid, status: 'planned' });
              return;
            }
            var one = backfillSingleDirInVfs(bfVfs, cDir, jid, overwriteBatch);
            if (one.status === 200) {
              report.succeeded.push({ path: cDir, jm_id: jid, status: 'ok', written: one.body.written });
            } else {
              report.failed.push({ path: cDir, jm_id: jid, status: 'failed', error: one.error || '补全失败' });
            }
          });
          return jsonResponse(report, 200);
        }
        var overwriteSingle = bfData.overwrite === undefined ? true : Boolean(bfData.overwrite);
        var singleRes = backfillSingleDirInVfs(bfVfs, bfPath, bfData.jm_id, overwriteSingle);
        if (singleRes.error) return jsonResponse({ error: singleRes.error }, singleRes.status || 400);
        return jsonResponse(singleRes.body, 200);
      }
      if (path === '/api/sync/config') return handleSyncConfig(method, parsed);
      if (path === '/api/sync/state') return handleSyncState(method, parsed);
      if (path.indexOf('/api/update/') === 0 || path.indexOf('/api/desktop/') === 0) {
        return handleAboutAndDesktopDemo(path, method, parsed);
      }

      return jsonResponse({ status: 'error', error: 'Unhandled mock endpoint: ' + path }, 404);
    });
  }

  /* ---- Wrap window.fetch & XMLHttpRequest ---- */
  var originalFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
    var mergedInit = init || {};
    if (input instanceof Request) {
      mergedInit = {
        method: mergedInit.method || input.method,
        headers: mergedInit.headers || input.headers,
        body: mergedInit.body !== undefined ? mergedInit.body : input.body,
        signal: mergedInit.signal || input.signal
      };
    }
    try {
      var resolved = new URL(reqUrl, window.location.href);
      if (resolved.origin === window.location.origin && isMockPathname(resolved.pathname)) {
        return Promise.resolve().then(() => dispatchMockRequest(resolved.href, mergedInit, originalFetch));
      }
      if (resolved.origin === window.location.origin && !isMockPathname(resolved.pathname) && isImageName(resolved.pathname)) {
        var cleanAssetUrl = resolved.origin + resolved.pathname;
        return originalFetch(cleanAssetUrl, mergedInit).then(function (resp) {
          var ct = (resp.headers.get('Content-Type') || '').toLowerCase();
          if (resp.ok && (!ct || ct.indexOf('application/octet-stream') !== -1)) {
            var fixedHeaders = new Headers(resp.headers);
            fixedHeaders.set('Content-Type', guessMime(resolved.pathname, 'image/webp'));
            return new Response(resp.body, {
              status: resp.status,
              statusText: resp.statusText,
              headers: fixedHeaders
            });
          }
          return resp;
        });
      }
    } catch (e) {
      /* ignore non-URL strings and fall back to originalFetch */
    }
    return originalFetch(input, init);
  };

  var OriginalXHR = window.XMLHttpRequest;
  function createUploadEmitter() {
    var listeners = {};
    return {
      onprogress: null,
      addEventListener: function (type, fn) {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(fn);
      },
      removeEventListener: function (type, fn) {
        if (!listeners[type]) return;
        listeners[type] = listeners[type].filter(function (f) { return f !== fn; });
      },
      emitLoad: function () {
        (listeners.load || []).forEach(function (fn) { fn(); });
      },
      emitProgress: function (loaded, total) {
        var evt = { lengthComputable: true, loaded: loaded, total: total };
        if (typeof this.onprogress === 'function') this.onprogress(evt);
        (listeners.progress || []).forEach(function (fn) { fn(evt); });
      }
    };
  }

  window.XMLHttpRequest = function MockAwareXHR() {
    var self = this;
    var real = null;
    var listeners = {};
    var headers = {};
    var reqMethod = 'GET';
    var reqUrl = '';
    var mocked = false;

    self.readyState = 0;
    self.status = 0;
    self.statusText = '';
    self.responseText = '';
    self.response = '';
    self.responseType = '';
    self.onreadystatechange = null;
    self.onload = null;
    self.onerror = null;
    self.upload = createUploadEmitter();

    function fire(type, arg) {
      var evt = Object.assign(
        { type: type, target: self, currentTarget: self },
        arg && typeof arg === 'object' ? arg : {}
      );
      var prop = self['on' + type];
      if (typeof prop === 'function') prop.call(self, evt);
      (listeners[type] || []).forEach(function (fn) { fn.call(self, evt); });
    }

    self.addEventListener = function (type, fn) {
      if (real) { real.addEventListener(type, fn); return; }
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    };
    self.removeEventListener = function (type, fn) {
      if (real) { real.removeEventListener(type, fn); return; }
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter(function (f) { return f !== fn; });
    };
    self.open = function (method, url, asyncFlag) {
      reqMethod = String(method || 'GET').toUpperCase();
      reqUrl = String(url || '');
      try {
        var parsed = new URL(reqUrl, window.location.href);
        mocked = parsed.origin === window.location.origin && isMockPathname(parsed.pathname);
      } catch (e) {
        mocked = false;
      }
      if (!mocked) {
        real = new OriginalXHR();
        real.open(method, url, asyncFlag !== false);
        return;
      }
      self.readyState = 1;
    };
    self.setRequestHeader = function (k, v) {
      if (real) { real.setRequestHeader(k, v); return; }
      headers[k] = v;
    };
    self.getResponseHeader = function (k) {
      if (real) return real.getResponseHeader(k);
      return String(k || '').toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null;
    };
    self.getAllResponseHeaders = function () {
      return real ? real.getAllResponseHeaders() : 'content-type: application/json; charset=utf-8\r\n';
    };
    self.abort = function () {
      if (real) real.abort();
    };
    self.send = function (body) {
      if (real) {
        real.responseType = self.responseType;
        real.onreadystatechange = self.onreadystatechange;
        real.onload = self.onload;
        real.onerror = self.onerror;
        real.send(body);
        return;
      }
      // 文件直接交给本地数据库，写入期间与安装版共用「保存中」状态。
      if (body instanceof FormData) self.upload.emitLoad();
      dispatchMockRequest(reqUrl, { method: reqMethod, headers: headers, body: body }, originalFetch)
        .then(function (resp) {
          return resp.text().then(function (text) {
            if (body instanceof FormData) self.upload.emitProgress(100, 100);
            self.readyState = 4;
            self.status = resp.status;
            self.statusText = resp.statusText || (resp.ok ? 'OK' : 'Error');
            self.responseText = text;
            if (self.responseType === 'json') {
              try { self.response = JSON.parse(text); } catch (e) { self.response = null; }
            } else {
              self.response = text;
            }
            fire('readystatechange');
            fire('load');
          });
        })
        .catch(function (err) {
          self.readyState = 4;
          self.status = 500;
          self.responseText = JSON.stringify({ status: 'error', error: String(err && err.message || err) });
          fire('readystatechange');
          fire('error', err);
        });
    };
  };

  /* ---- Public Mock Helper API ---- */
  function resolveBackgroundUrl(rawUrl) {
    var text = String(rawUrl || '');
    if (!text) return Promise.resolve('');
    if (text.indexOf('/api/background') === -1) return Promise.resolve(text);
    var bgId = localStorage.getItem(BG_ID_KEY) || '';
    if (!bgId) return Promise.resolve('');
    return getBlobObjectUrl(bgId);
  }

  function clearAllBlobs() {
    syncBlobUrlMap.clear();
    blobUrlCache.clear();
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  async function resetDemo() {
    const confirmed = await JmvModal.confirm({
      title: '恢复演示书库？',
      description: '将清除这个浏览器中添加的文件、收藏、选集、待读和演示消息。电脑上的原件不受影响。',
      confirmText: '恢复初始内容',
      danger: true
    });
    if (!confirmed) return;
    [
      VFS_KEY, FAV_KEY, CUTS_KEY, 'jmv-blindbox-later', 'jmv-blindbox-recent', 'jmv-radio-recent',
      MSG_KEY, SYNC_KEY, SYNC_CLIENT_KEY, AUTH_KEY, BG_ID_KEY,
      BOOKMARKS_KEY, 'jmv_folder_sort_prefs', RECENT_DIRS_KEY, RECENT_PATHS_KEY, 'jmv-recent-position'
    ].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    try {
      var prefsRaw = localStorage.getItem('jmv_prefs');
      if (prefsRaw) {
        var prefs = JSON.parse(prefsRaw);
        if (prefs && typeof prefs === 'object') {
          delete prefs.bgUrl;
          delete prefs.bg_url;
          localStorage.setItem('jmv_prefs', JSON.stringify(prefs));
        }
      }
    } catch (e) {}
    ['jmv-blindbox-session', 'jmv-blindbox-origin', 'jmv-blindbox-return', 'jmv-radio-session', 'jmv-cut-error'].forEach(function (key) {
      sessionStorage.removeItem(key);
    });
    clearAllBlobs().then(function () {
      window.location.href = './index.html';
    });
  }

  var readyPromise = preloadAllBlobs().then(function () {
    hydrateBlobMedia(document);
  });
  startBlobObserver();

  window.JmvMock = {
    AUTH_KEY: AUTH_KEY,
    CUTS_KEY: CUTS_KEY,
    jsonResponse: jsonResponse,
    getDirectImageEntries: getDirectImageEntries,
    imageUrl: imageUrl,
    previewUrl: previewUrl,
    encodeZip: encodeZip,
    readImage: function (node) { return readNodeBytes(node, originalFetch); },
    PLACEHOLDER_GIF: PLACEHOLDER_GIF,
    ready: readyPromise,
    normalizePath: normalizePath,
    resolveLegacyPath: resolveLegacyPath,
    parentPath: parentPath,
    baseName: baseName,
    joinPath: joinPath,
    formatBytes: formatBytes,
    isImageName: isImageName,
    isMetadataFilename: isMetadataFilename,
    inferJmIdFromDirname: inferJmIdFromDirname,
    readDirMetadata: readDirMetadata,
    summarizeMetadata: summarizeMetadata,
    loadVfs: loadVfs,
    listDirectory: listDirectory,
    getAlbumPayload: getAlbumPayload,
    loadFavorites: loadFavorites,
    buildThumbUrl: buildThumbUrl,
    buildOriginalUrl: buildOriginalUrl,
    resolveBackgroundUrl: resolveBackgroundUrl,
    hydrateBlobMedia: hydrateBlobMedia,
    resetDemo: resetDemo
  };
})();
