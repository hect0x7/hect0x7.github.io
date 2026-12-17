// A rejected dynamic import can stay in the browser's module map. Only
// change the URL of a failed module, never duplicate a working renderer.
const failures = new Map();
export async function loadModule(url) {
    const count = failures.get(url) || 0;
    try {
        return await import(count ? url + '&retry=' + count : url);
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
