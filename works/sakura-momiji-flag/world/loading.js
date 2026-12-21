// A rejected dynamic import can stay in the browser's module map. Only
// change the URL of a failed module, never duplicate a working renderer.
const failures = new Map();
export async function loadModule(url) {
    const count = failures.get(url) || 0;
    try {
        const module = await import(count ? url + '&retry=' + count : url);
        if (!module.build) return module;
        // Keep Three and the asset loader out of the initial 2D entry path.
        const { buildWithAssets } = await import('./glb-assets.js?v=110');
        return {...module, build:(w,name)=>buildWithAssets(module.build,w,name)};
    } catch (error) {
        failures.set(url, count + 1);
        throw error;
    }
}

export function foreground(signal) {
    signal.throwIfAborted();
    if (!document.hidden) return Promise.resolve();
    return new Promise((resolve, reject) => {
        function check() {
            if (document.hidden && !signal.aborted) return;
            document.removeEventListener('visibilitychange', check);
            signal.removeEventListener('abort', check);
            if (signal.aborted) reject(signal.reason);
            else resolve();
        }
        document.addEventListener('visibilitychange', check);
        signal.addEventListener('abort', check);
    });
}
