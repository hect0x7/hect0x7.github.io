import { foreground } from './loading.js?v=110';
import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js?v=110';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js?v=110';

export const ASSET_VERSION = '100';

export function assetBase() {
    const base = globalThis.__SAKURA_3D_ASSETS_BASE__ || '/sakura-momiji-3d-assets/';
    return base.endsWith('/') ? base : base + '/';
}

export function sceneAssetUrl(sceneDir, file) {
    const base = new URL(assetBase(), location.href);
    if (base.origin !== location.origin || base.search || base.hash)
        throw new Error('Expected a same-origin asset directory');
    const parts = [sceneDir, ...file.split('/')];
    if (parts.some(p => !p || p === '.' || p === '..' || /[\\/]/.test(p)))
        throw new Error('Invalid scene asset path');
    const url = new URL('scenes/' + parts.map(encodeURIComponent).join('/'), base);
    url.searchParams.set('v', ASSET_VERSION);
    return url.href;
}

// v100: count only the manifest files requested by the current builders.
const budgets = {
    chidorigafuchi: [0,0], daigoji: [0,0],
    fushimi: [7309822,3],
    funakawa: [7746594,3], sumaura: [5998312,3], yoshino: [4887004,3],
    kawaguchi: [6055014,2], kiyomizu: [7688172,1], rurikoin: [6427654,3],
    arashiyama: [6761852,3], toji: [9558314,10], miyajima: [7737180,2]
};

export function sceneProgress(name, report) {
    const [estimate, count] = budgets[name];
    const files = new Map();
    let percent = 0;
    return (url, loaded, total, done) => {
        // Shared tree and surface maps are extra to the manifest. Count a
        // restarted transfer once, but report even replayed bytes as activity.
        const key = String(url);
        files.set(key, {
            scene:key.includes('/scenes/'), done, total,
            loaded:Math.max(loaded, files.get(key)?.loaded || 0)
        });
        let received=0, known=0, shared=0, headers=0, complete=0;
        for (const file of files.values()) {
            received+=file.loaded;
            if (file.done) complete++;
            if (!file.scene) shared+=file.total || file.loaded;
            else if (file.total) {
                known+=file.total;
                headers++;
            }
        }
        const size = Math.max(received, shared + (headers >= count ? known : estimate));
        const ready = headers >= count && complete === files.size;
        const ratio = size > 0 ? Math.floor(84 * received / size) : 0;
        percent = Math.max(percent, ready ? 84 : Math.min(83, ratio));
        if (size > 0) report(percent, received, size);
        else report(percent);
    };
}

const delays = [400, 1000, 2000];
function backoff(ms, signal) {
    return new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', cancel);
            resolve();
        }, ms);
        function cancel() {
            clearTimeout(timer);
            reject(signal.reason);
        }
        signal.addEventListener('abort', cancel, {once:true});
    });
}

async function readBytes(response, signal, onBytes) {
    // Content-Length can describe compressed bytes. The stream is decoded.
    const length = response.headers.has('Content-Encoding') ? null : response.headers.get('Content-Length');
    const total = Number(length);
    function finish(size) {
        signal.throwIfAborted();
        if (!size || (length !== null && size !== total)) throw new TypeError('Incomplete asset stream');
        onBytes?.(size, size, true);
    }
    if (!response.body?.getReader) {
        const bytes = await response.arrayBuffer();
        finish(bytes.byteLength);
        return bytes;
    }
    // Keep just one copy of a large GLB when its length is known. For
    // chunked responses or mismatched headers grow the buffer as needed.
    let bytes = new Uint8Array(total > 0 && total <= 16*1024*1024 ? total : 0);
    let loaded = 0;
    const reader = response.body.getReader();
    try {
        while (true) {
            let chunk;
            try {
                chunk = await reader.read();
            } catch (cause) {
                // A disturbed stream cannot be read again. Restart with a
                // fresh response, even if the platform used a generic Error.
                throw new TypeError('Interrupted asset stream', {cause});
            }
            signal.throwIfAborted();
            if (chunk.done) break;
            const end = loaded + chunk.value.byteLength;
            if (end > bytes.length) {
                const expanded = new Uint8Array(Math.max(end, bytes.length * 2));
                expanded.set(bytes);
                bytes = expanded;
            }
            bytes.set(chunk.value, loaded);
            loaded = end;
            if (chunk.value.byteLength) onBytes?.(loaded, total, false);
        }
    } finally {
        reader.releaseLock();
    }
    finish(loaded);
    return loaded === bytes.length ? bytes.buffer : bytes.buffer.slice(0, loaded);
}

export async function fetchResilient(url, signal, {onBytes, retries=3}={}) {
    for (let attempt=0; ; attempt++) {
        await foreground(signal);
        signal.throwIfAborted();
        try {
            const response = await fetch(url, {signal});
            if (response.status === 200 && !response.headers.has('Content-Range'))
                return await readBytes(response, signal, onBytes);
            response.body?.cancel().catch(()=>{});
            const error = new Error(url + ' HTTP ' + response.status);
            if ([408,429].includes(response.status) || response.status >= 500) error.name='NetworkError';
            throw error;
        } catch (error) {
            signal.throwIfAborted();
            if (attempt >= retries || !['TypeError','NetworkError','AbortError','TimeoutError'].includes(error.name))
                throw error;
            await foreground(signal);
            await backoff(delays[Math.min(attempt, delays.length-1)], signal);
        }
    }
}

const prefix = 'sakura-momiji-3d-v', bucket = prefix + ASSET_VERSION;
let disk;
async function openStorage() {
    try {
        const storage = globalThis.caches;
        if (!storage) return;
        const cache = await storage.open(bucket);
        storage.keys().then(names => Promise.all(names
            .filter(name => name.startsWith(prefix) && name !== bucket)
            .map(name => storage.delete(name)))).catch(()=>{});
        return cache;
    } catch { /* Storage can be disabled even on secure origins. */ }
}

const shared = new URL('../assets/', import.meta.url);
function assetKey(url) {
    const key = new URL(url, document.baseURI);
    if (key.origin !== location.origin || !key.searchParams.get('v')) return;
    const base = new URL(assetBase(), location.href);
    const model = base.origin === key.origin && key.pathname.startsWith(base.pathname)
        && /\.(glb|bin|webp|png|jpe?g)$/i.test(key.pathname);
    const local = key.pathname.startsWith(shared.pathname)
        && /^(fuji\.dem|(?:trees|surfaces)\/.+\.(?:webp|png|jpe?g))$/i.test(key.pathname.slice(shared.pathname.length));
    if (!model && !local) return;
    key.hash = '';
    return key.href;
}

async function readAsset(key, signal, onBytes) {
    const cache = await (disk ??= openStorage());
    signal.throwIfAborted();
    let bytes;
    if (cache) {
        try {
            const hit = await cache.match(key);
            if (hit) {
                const data = await hit.arrayBuffer();
                if (hit.status === 200 && !hit.headers.has('Content-Range') &&
                    data.byteLength && data.byteLength === Number(hit.headers.get('Content-Length')))
                    bytes = data;
                else await cache.delete(key);
            }
        } catch { /* A failed disk read is a miss. */ }
    }
    signal.throwIfAborted();
    if (bytes) {
        onBytes?.(bytes.byteLength, bytes.byteLength, true);
        return {bytes};
    }
    bytes = await fetchResilient(key, signal, {onBytes});
    if (new URL(key).pathname.endsWith('.glb') &&
        (bytes.byteLength < 12 || new DataView(bytes).getUint32(8,true) !== bytes.byteLength))
        throw new Error(key + ' invalid GLB length');
    return {bytes, cache};
}

// A visit has one cancellation signal, even for subgroups with their own w.
// Share only raw reads. A retry has a fresh signal and cannot inherit failures.
const visits = new WeakMap();
export async function loadBin(url, w) {
    const {signal} = w;
    signal.throwIfAborted();
    const key = assetKey(url);
    const onBytes = w.progress?.bind(null,key || url);
    onBytes?.(0,0,false);
    if (!key) return fetchResilient(url, signal, {onBytes});
    let files = visits.get(signal);
    if (!files) {
        files = new Map();
        visits.set(signal, files);
        signal.addEventListener('abort', () => visits.delete(signal), {once:true});
    }
    const pending = files.get(key);
    if (!pending) files.set(key, readAsset(key, signal, onBytes));
    const {bytes} = await files.get(key);
    signal.throwIfAborted();
    if (pending) onBytes?.(bytes.byteLength, bytes.byteLength, true);
    return bytes;
}

function persist(signal) {
    const files = visits.get(signal);
    if (!files) return;
    visits.delete(signal);
    for (const [key, request] of files) {
        request.then(({bytes, cache}) => {
            if (!cache || signal.aborted) return;
            const headers = {'Content-Length':String(bytes.byteLength)};
            return cache.put(key, new Response(bytes, {status:200, headers}));
        }).catch(()=>{}); // Quota or storage failures never fail a visit.
    }
}

// Kawaguchi starts its gzip DEM directly with fetch during synchronous build.
// Adapt only that call, restoring fetch before any asynchronous work resumes.
function buildTerrain(build, w, name) {
    const original = globalThis.fetch;
    try {
        globalThis.fetch = (url, options) => {
            if (options?.signal === w.signal && url instanceof URL &&
                url.origin === location.origin && url.pathname === shared.pathname + 'fuji.dem')
                return loadBin(url, w).then(bytes => new Response(bytes));
            return original(url, options);
        };
        return build(w,name);
    } finally {
        globalThis.fetch = original;
    }
}

export function buildWithAssets(build, w, name) {
    const spec = name === 'kawaguchi' ? buildTerrain(build,w,name) : build(w,name);
    // The engine renders only after *all* w.load promises have passed image,
    // model/material, layout and DEM validation. Never publish one sibling
    // while another can still fail. Preserve the scene's own reflection pass.
    const {scene, signal} = w;
    const after = scene.onAfterRender;
    scene.onAfterRender = function(...args) {
        scene.onAfterRender = after;
        after.apply(this,args);
        persist(signal);
    };
    return spec;
}

// Return the texture immediately for material construction. The engine awaits
// w.load before revealing the scene. readImage revokes its URL even on abort.
export function loadSurfaceTexture(url, w, {srgb=false, repeat=[1,1], anisotropy=w.anisotropy}={}) {
    w.signal.throwIfAborted();
    const texture = new T.Texture();
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(...repeat);
    // Keep explicitly unfiltered noise/cloud lookups inexpensive.
    texture.anisotropy = anisotropy===1 ? 1 : w.anisotropy;
    texture.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    w.externalMaps.push(texture);
    w.load(w.readImage(url).then(image => {
        w.signal.throwIfAborted();
        texture.image = image;
        texture.needsUpdate = true;
    }));
    return texture;
}

// One manager per file. The local GLTFLoader revokes embedded blob URLs on
// manager abort and on decode settlement. Track all cache entries too: a
// texture may be cloned for UV transforms or unused by the selected scene.
export async function loadGlb(url, w, {atlasCount, requiredMaps=[], prepare}={}) {
    const bytes = await loadBin(url, w);
    const manager = new T.LoadingManager();
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    const resources = new Set(), images = new WeakSet();
    let failed = false, cancelled = false;
    manager.onError = () => { failed = true; };
    function own(resource) {
        if (!resource || resources.has(resource)) return;
        const image = resource.isTexture && resource.image;
        if (image?.close && !images.has(image)) {
            images.add(image);
            function close() {
                resource.removeEventListener('dispose', close);
                image.close();
            }
            resource.addEventListener('dispose', close);
        }
        if (cancelled) resource.dispose();
        else resources.add(resource);
    }
    function release() {
        if (cancelled) return;
        cancelled = true;
        manager.abort();
        for (const resource of resources) resource.dispose();
        resources.clear();
    }
    loader.register(parser => ({
        name:'EmbeddedSceneAssets',
        async beforeRoot() {
            w.signal.throwIfAborted();
            const {textures=[], images=[], buffers=[]} = parser.json;
            if (buffers.some(b => b.uri != null) || images.some(i => i.uri != null || i.bufferView == null))
                throw new Error(url + ' requires embedded assets');
            if (atlasCount != null && (textures.length !== atlasCount || images.length !== atlasCount))
                throw new Error(url + ' invalid atlas layout');
            // r187 can resolve a failed texture to null. Decode through the
            // parser cache before constructing geometry, including shared ORM.
            await Promise.all(textures.map(async (_, i) => {
                const texture = await parser.getDependency('texture', i);
                own(texture);
                if (!texture?.image?.width || !texture.image.height)
                    throw new Error(url + ' invalid texture ' + i);
            }));
            w.signal.throwIfAborted();
        }
    }));
    w.signal.throwIfAborted();
    w.signal.addEventListener('abort', release, {once:true});
    try {
        const file = await loader.parseAsync(bytes, '');
        const materials = new Set();
        for (const scene of file.scenes) scene.traverse(node => {
            own(node.geometry);
            own(node.skeleton);
            if (node.isInstancedMesh) own(node);
            if (!node.material) return;
            for (const mat of [].concat(node.material)) {
                if (materials.has(mat)) continue;
                materials.add(mat);
                own(mat);
                for (const map of Object.values(mat)) if (map?.isTexture) own(map);
            }
        });
        w.signal.throwIfAborted();
        if (failed || !materials.size) throw new Error(url + ' incomplete scene');
        for (const mat of materials) {
            const missing = requiredMaps.filter(k => !mat[k]?.isTexture || !mat[k].image?.width || !mat[k].image.height);
            if (missing.length) throw new Error(url + ' missing ' + missing.join(', '));
        }
        // Synchronous preparation keeps validation, batching and adoption atomic.
        // Register newly constructed resources with own before they can fail.
        const roots = prepare ? prepare(file.scene, own) : [file.scene];
        w.signal.throwIfAborted();
        // Includes embedded ORM, transformed texture clones and cache entries
        // that were detached by prepare(). Do this before the first upload.
        for (const resource of resources) if (resource.isTexture) resource.anisotropy=w.anisotropy;
        w.scene.add(...roots);
        for (const resource of resources) w.glbResources.add(resource);
        return file;
    } catch (error) {
        release();
        throw error;
    } finally {
        w.signal.removeEventListener('abort', release);
    }
}

// Static colliders use the engine's existing walk/flight spatial index.
// The optional grid keeps separate height intervals for overlapping layers.
export function registerGlbColliders(root, w, {
    filter=()=>true, cellSize=0, layer=()=>0, footprint=1, minSpan=0
}={}) {
    if (!Number.isFinite(cellSize) || cellSize < 0) throw new Error('Invalid collider cell size');
    const layers = new Map(), matrix = new T.Matrix4(), box = new T.Box3();
    const center = new T.Vector3(), size = new T.Vector3();
    root.updateWorldMatrix(true, true);
    root.traverse(node => {
        if (!node.isMesh || !filter(node)) return;
        const geometry = node.geometry;
        for (let i=0; i<(node.isInstancedMesh ? node.count : 1); i++) {
            if (node.isInstancedMesh) {
                node.getMatrixAt(i, matrix);
                matrix.premultiply(node.matrixWorld);
            } else matrix.copy(node.matrixWorld);
            if (cellSize) {
                const key = layer(node, i);
                if (!layers.has(key)) layers.set(key, new Map());
                cover(geometry, matrix, layers.get(key), cellSize);
            } else {
                if (!geometry.boundingBox) geometry.computeBoundingBox();
                box.copy(geometry.boundingBox).applyMatrix4(matrix);
                box.getCenter(center);
                box.getSize(size);
                if (Math.max(size.x,size.z) > minSpan)
                    w.block(center.x,center.z,size.x*footprint,size.z*footprint,box.min.y,box.max.y);
            }
        }
    });
    for (const columns of layers.values()) for (const {x,z,low,high} of columns.values())
        w.block((x+.5)*cellSize,(z+.5)*cellSize,cellSize,cellSize,low,high);
}

function cover(geometry, matrix, columns, step) {
    const {index,attributes:{position}} = geometry;
    const xyz = new Float64Array(position.count*3), v = new T.Vector3();
    for (let i=0; i<position.count; i++)
        v.fromBufferAttribute(position,i).applyMatrix4(matrix).toArray(xyz,i*3);
    const ids = index?.array, count = index?.count ?? position.count;
    for (let i=0; i+2<count; i+=3) {
        const a=3*(ids?.[i]??i), b=3*(ids?.[i+1]??i+1), c=3*(ids?.[i+2]??i+2);
        const x0=Math.floor(Math.min(xyz[a],xyz[b],xyz[c])/step);
        const x1=Math.floor(Math.max(xyz[a],xyz[b],xyz[c])/step);
        const z0=Math.floor(Math.min(xyz[a+2],xyz[b+2],xyz[c+2])/step);
        const z1=Math.floor(Math.max(xyz[a+2],xyz[b+2],xyz[c+2])/step);
        const low=Math.min(xyz[a+1],xyz[b+1],xyz[c+1]);
        const high=Math.max(xyz[a+1],xyz[b+1],xyz[c+1]);
        for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
            const key=x+','+z, span=columns.get(key);
            if (!span) columns.set(key,{x,z,low,high});
            else {
                span.low=Math.min(span.low,low);
                span.high=Math.max(span.high,high);
            }
        }
    }
}
