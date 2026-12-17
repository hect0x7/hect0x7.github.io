import { foreground } from './loading.js?v=109';
import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js?v=109';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js?v=109';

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

// manifest.json v100: runtime bytes and file counts (exclude source notes).
const budgets = {
    osakaMint: [7154190,4], philosophy: [7341942,3], fushimi: [7494754,4],
    funakawa: [7746594,3], sumaura: [6269186,5], yoshino: [5157602,4],
    kawaguchi: [6377910,3], kiyomizu: [8364976,4], rurikoin: [6427654,3],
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
        percent = Math.max(percent, ready ? 84 : Math.min(83, Math.floor(84 * received / size)));
        report(percent, received, size);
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
    if (!response.body?.getReader) {
        const bytes = await response.arrayBuffer();
        signal.throwIfAborted();
        onBytes?.(bytes.byteLength, bytes.byteLength, true);
        return bytes;
    }
    // Content-Length can describe compressed bytes. The stream is decoded.
    const total = response.headers.has('Content-Encoding') ? 0 : Number(response.headers.get('Content-Length'));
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
    onBytes?.(loaded, loaded, true);
    return loaded === bytes.length ? bytes.buffer : bytes.buffer.slice(0, loaded);
}

export async function fetchResilient(url, signal, {onBytes, retries=3}={}) {
    for (let attempt=0; ; attempt++) {
        await foreground(signal);
        signal.throwIfAborted();
        try {
            const response = await fetch(url, {signal});
            if (response.ok) return await readBytes(response, signal, onBytes);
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

export function loadBin(url, w) {
    const onBytes = w.progress?.bind(null,url);
    onBytes?.(0,0,false);
    return fetchResilient(url, w.signal, {onBytes});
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
