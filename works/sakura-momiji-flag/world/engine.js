import * as T from 'three';
import { film } from './film.js?v=89';
import { surfaces, reflections } from './surfaces.js?v=89';
import { atmosphere, drift } from './air.js?v=89';
import { obstacles, navigation } from './movement.js?v=89';
import { createTour } from './choreography.js?v=89';
import { forest } from './flora.js?v=89';

const springWalk = seed => ({ load:()=>import('./spring-walks.js?v=89'), near:.085, far:960, seed, spring:true });
export const scenes = {
    osakaMint: springWalk(2487),
    philosophy:springWalk(3883),
    fushimi:   springWalk(4611),
    funakawa:  { load:()=>import('./funakawa.js?v=89'), near:.08, far:5000, seed:5141, spring:true },
    sumaura:   { load:()=>import('./sumaura.js?v=89'), near:.09, far:5600, seed:6056, spring:true },
    yoshino:   { load:()=>import('./yoshino.js?v=89'), near:.08, far:2600, seed:33671, spring:true },
    kawaguchi: { load:()=>import('./kawaguchi.js?v=89'), near:.09,  far:5600, seed:9262 },
    kiyomizu:  { load:()=>import('./kiyomizu.js?v=89'),near:.065,far:4500,seed:1013, scaleStep:8 },
    rurikoin:  { load:()=>import('./rurikoin.js?v=89'),near:.035,far:620, seed:298 },
    arashiyama:{ load:()=>import('./arashiyama.js?v=89'),near:.075, far:3600, seed:1217 },
    toji:      { load:()=>import('./toji.js?v=89'),  near:.065, far:1800, seed:1315, scaleStep:8 },
    miyajima:  { load:()=>import('./miyajima.js?v=89'),  near:.063, far:3900, seed:1414 }
};

let renderer;
export function context(canvas, gl) {
    if (renderer) return renderer;
    renderer = new T.WebGLRenderer({canvas, context:gl, antialias:false, alpha:false});
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    // r187 uses a radius-controlled PCF kernel and no longer supports PCFSoftShadowMap.
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    return renderer;
}

// Keep the geometry audit and renderer on the same seed and construction path.
export function setup(config,gpu,signal) {
    const camera = new T.PerspectiveCamera(56,1,config.near,config.far);
    const scene = new T.Scene();
    let seed = config.seed;
    const rng = () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const loading=[];
    const w = { spring:!!config.spring, scene, rng, clock:{value:0}, signal,
        load(promise) {
            // A cancelled build may never reach the await below.
            promise.catch(()=>{});
            loading.push(promise);
        }
    };
    const flush = surfaces(w);
    const lighting = atmosphere(w,gpu);
    const mirror = reflections(w,gpu,camera);
    const blocked = obstacles(w);
    const plant = forest(w);
    const resolve = film(w,gpu,camera);
    return { camera, scene, w, loading, flush, lighting, mirror, blocked, plant, resolve };
}

export async function create(name, canvas, gl, input, signal) {
    const config = scenes[name];
    const { build } = await config.load();
    if (signal.aborted) return;
    const gpu = context(canvas,gl);
    const { camera, scene, w, loading, flush, lighting, mirror, blocked, plant, resolve } = setup(config,gpu,signal);
    let disposed=false;
    const dispose = () => {
        if (disposed) return;
        disposed=true;
        mirror.dispose();
        resolve.dispose();
        const resources = new Set(w.externalMaps);
        // Includes textures bound inside onBeforeCompile, such as the moss
        // mask on old bark. These do not appear on the material's own fields.
        for (const texture of w.surfaceMaps.values()) resources.add(texture);
        scene.traverse(obj => {
            if (obj.geometry) resources.add(obj.geometry);
            if (obj.isInstancedMesh) resources.add(obj);
            if (obj.shadow) resources.add(obj.shadow);
            if (obj.material) for (const material of [].concat(obj.material)) {
                if (resources.has(material)) continue;
                resources.add(material);
                for (const tex of Object.values(material)) if (tex?.isTexture) resources.add(tex);
                for (const uniform of Object.values(material.uniforms || {}))
                    if (uniform.value?.isTexture && !uniform.value.isRenderTargetTexture) resources.add(uniform.value);
            }
        });
        for (const resource of resources) resource.dispose();
        scene.clear();
        if (Object.getOwnPropertyDescriptor(canvas,'worldState')?.get===readout) {
            gpu.renderLists.dispose();
            gpu.info.reset();
            delete canvas.worldState;
        }
    };
    let readout;
    try {
        // Let input and the compositor run between the CPU-heavy phases.
        // Map downloads start during the flight and overlap shader compilation.
        const yieldFrame=()=>new Promise(requestAnimationFrame);
        await yieldFrame();
        if (signal.aborted) return;
        const spec = build(w,name);
        await yieldFrame();
        if (signal.aborted) return;
        plant();
        const firstBatch=w.scene.children.length;
        flush();
        const cull=spec.partition?.(w.scene.children.slice(firstBatch));
        const control = navigation(camera,spec,blocked,input,w.spring,createTour(name,spec.views));
        const clearance = (x,y,z,pad=0) => ({
            blocked:blocked(x,y,z,true,pad), gap:y-spec.ground(x,z,y), ceiling:spec.ceiling
        });
        const petals = drift(w,spec);
        // compileAsync polls the program handles. Even after Escape they
        // must stay alive until both passes have stopped polling.
        await resolve.compile();
        if (signal.aborted) return;
        signal.addEventListener('abort',dispose,{once:true});
        await Promise.all(loading);
        if (signal.aborted) return;
        let scale=1, frames=0, elapsed=0, fps=0, frameCount=0, slow=0;
        let pendingWidth=canvas.width, pendingHeight=canvas.height;
        const resize = () => {
            const width=canvas.clientWidth, height=canvas.clientHeight;
            if (!width || !height) return;
            const dpr=Math.min(devicePixelRatio,1.65,Math.sqrt(2073600/(width*height)))*scale;
            // Avoid partial 8px tiles during adaptive resizing on Intel ANGLE.
            // Keep the original pixel size at full resolution.
            const step=scale<1 ? (config.scaleStep || 1) : 1;
            pendingWidth=Math.max(step,Math.round(width*dpr/step)*step);
            pendingHeight=Math.max(step,Math.round(height*dpr/step)*step);
            const previousAspect=camera.aspect;
            camera.aspect=width/height;
            control.resize(previousAspect);
            camera.updateProjectionMatrix();
        };
        resize();
        readout = () => {
            const mirrors = {};
            scene.traverse(o=>{if(o.userData.surface) mirrors[o.userData.surface]=o.userData.passes||0;});
            return { name, position:camera.getWorldPosition(new T.Vector3()).toArray(),
                yaw:camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov,fly:control.fly,
                frame:frameCount,fps,mirrors,calls:gpu.info.render.calls,triangles:gpu.info.render.triangles,
                motion:control.motion,tour:control.tour,act:control.act,duration:control.duration,light:lighting.read(),clearance,views:spec.views,
                resolution:[canvas.width,canvas.height],...gpu.info.memory };
        };
        Object.defineProperty(canvas,'worldState',{get:readout,configurable:true});
        const render = (delta, preset) => {
            // setSize clears the drawing buffer. Resize only when we can
            // immediately replace its contents, including after a DPR change.
            if (canvas.width!==pendingWidth || canvas.height!==pendingHeight)
                gpu.setSize(pendingWidth,pendingHeight,false);
            const dt = T.MathUtils.clamp(delta,.001,.085);
            w.clock.value+=dt;
            control.update(dt);
            const lightChanged=lighting(spec,preset,delta);
            w.updateForest?.(camera);
            cull?.(camera,gpu.shadowMap.needsUpdate);
            spec.update?.(w.clock.value,camera);
            petals(camera,dt);
            gpu.info.reset();
            mirror.draw(lightChanged);
            resolve.draw();
            frameCount++;
            if (frameCount<10) return;
            elapsed+=delta;
            frames++;
            if (elapsed>=1.2) {
                fps=frames/elapsed;
                elapsed=frames=0;
                // Avoid resizing the entire drawing buffer for an isolated
                // shader upload or a momentary pass through dense foliage.
                slow=fps<43 ? slow+1 : 0;
                const next = T.MathUtils.clamp(scale+(slow>=2 || fps<30 ? -.12 : fps>57 ? .06 : 0),.56,1);
                if (next!==scale) { scale=next; resize(); }
            }
        };
        // Reuse the current camera, lighting and reflection textures. Rendering
        // a print must not advance the tour, particles or the adaptive scaler.
        function capture(copy) {
            // Comparison pauses the render loop. A rotation can leave the
            // drawing buffer and mirrors at the old aspect until the next frame.
            resize();
            if (canvas.width!==pendingWidth || canvas.height!==pendingHeight) {
                gpu.setSize(pendingWidth,pendingHeight,false);
                w.updateForest?.(camera);
                cull?.(camera,false);
                mirror.draw(true);
            }
            const {clientWidth:width,clientHeight:height}=canvas;
            const ratio=Math.min(1920/Math.max(width,height),Math.sqrt(2073600/(width*height)));
            const printWidth=Math.round(width*ratio), printHeight=Math.round(height*ratio);
            const enlarge=printWidth>pendingWidth || printHeight>pendingHeight;
            try {
                if (enlarge) gpu.setSize(printWidth,printHeight,false);
                resolve.draw();
                if (gl.isContextLost()) throw new Error('WebGL context lost');
                copy(canvas);
            } finally {
                if (enlarge) {
                    gpu.setSize(pendingWidth,pendingHeight,false);
                    resolve.draw();
                }
            }
        }
        return {control,render,resize,redraw:resolve.draw,capture,spring:w.spring};
    } catch (error) {
        dispose();
        throw error;
    } finally {
        if (signal.aborted) dispose();
    }
}
