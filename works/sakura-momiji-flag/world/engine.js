import { loadModule } from './loading.js?v=110';
import { sceneProgress } from './glb-assets.js?v=110';
import * as T from 'three';
import { film } from './film.js?v=110';
import { surfaces, reflections } from './surfaces.js?v=110';
import { atmosphere, drift } from './air.js?v=110';
import { obstacles, navigation } from './movement.js?v=110';
import { createTour } from './choreography.js?v=110';
import { forest } from './flora.js?v=110';

export const scenes = {
    fushimi:        { load:()=>loadModule('./fushimi.js?v=110'), near:.085, far:960, seed:4611, spring:true },
    funakawa:       { load:()=>loadModule('./funakawa.js?v=110'), near:.08, far:5000, seed:5141, spring:true },
    sumaura:        { load:()=>loadModule('./sumaura.js?v=110'), near:.09, far:5600, seed:6056, spring:true },
    yoshino:        { load:()=>loadModule('./yoshino.js?v=110'), near:.08, far:2600, seed:33671, spring:true },
    chidorigafuchi: { load:()=>loadModule('./chidorigafuchi.js?v=111'), near:.085, far:2800, seed:2487, spring:true },
    daigoji:        { load:()=>loadModule('./daigoji.js?v=110'), near:.065, far:1800, seed:3883, spring:true },
    kawaguchi: { load:()=>loadModule('./kawaguchi.js?v=110'), near:.09,  far:5600, seed:9262 },
    kiyomizu:  { load:()=>loadModule('./kiyomizu.js?v=110'),near:.065,far:4500,seed:1013, scaleStep:8 },
    rurikoin:  { load:()=>loadModule('./rurikoin.js?v=110'),near:.035,far:620, seed:298 },
    arashiyama:{ load:()=>loadModule('./arashiyama.js?v=110'),near:.075, far:3600, seed:1217 },
    toji:      { load:()=>loadModule('./toji.js?v=110'),  near:.065, far:1800, seed:1315, scaleStep:8, ownForest:true },
    miyajima:  { load:()=>loadModule('./miyajima.js?v=110'),  near:.063, far:3900, seed:1414 }
};

let renderer, weatherFactory;
export function context(canvas, gl) {
    if (!renderer) {
        renderer = new T.WebGLRenderer({canvas, context:gl, antialias:false, alpha:false});
    }
    // Three recreates shadowMap and info on webglcontextrestored.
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
export function setup(config,gpu,signal,progress) {
    const camera = new T.PerspectiveCamera(56,1,config.near,config.far);
    const scene = new T.Scene();
    let seed = config.seed;
    const rng = () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const loading=[];
    const ultra = globalThis.__SAKURA_ULTRA__ ??
        (!globalThis.matchMedia?.('(pointer: coarse)').matches &&
            Math.max(globalThis.screen?.width || 0,globalThis.screen?.height || 0)>=900);
    const anisotropy=Math.min(16,gpu.capabilities?.getMaxAnisotropy() ?? 1);
    const w = { ultra, anisotropy, dof:{maxNearBlur:0}, progress, spring:!!config.spring, scene, rng, externalMaps:[], glbResources:new Set(), clock:{value:0}, signal,
        invalidateShadow() { gpu.shadowMap.needsUpdate=true; },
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
    // Bespoke groves have their own trees, bark and lighting. Don't start
    // downloads or allocate materials for an empty second forest.
    const plant = config.ownForest ? null : forest(w);
    const resolve = film(w,gpu,camera);
    return { camera, scene, w, loading, flush, lighting, mirror, blocked, plant, resolve };
}

export async function create(name, canvas, gl, input, visitSignal, report=()=>{}, module) {
    const config = scenes[name];
    const { build } = module ?? await config.load();
    if (visitSignal.aborted) return;
    report(0); // Scene module ready.
    // Fail-fast cancellation also reaches assets still decoding after an
    // unrelated request failed. Keep the caller's retry state independent.
    const batch = new AbortController();
    const signal = AbortSignal.any([visitSignal,batch.signal]);
    const progress = sceneProgress(name, report);
    const gpu = context(canvas,gl);
    const { camera, scene, w, loading, flush, lighting, mirror, blocked, plant, resolve } = setup(config,gpu,signal,progress);
    let disposed=false;
    let pendingFrame;
    let weather, mode=0, rain=0, grade=0;
    const dispose = () => {
        if (disposed) return;
        disposed=true;
        if (pendingFrame && !gl.isContextLost()) gl.deleteSync(pendingFrame);
        gpu.setRenderTarget(null);
        weather?.forEach(layer=>layer.effect.dispose());
        weather=null;
        lighting.dispose();
        mirror.dispose();
        resolve.dispose();
        const resources = w.glbResources;
        for (const texture of w.externalMaps) resources.add(texture);
        if (w.foliageAtlas) resources.add(w.foliageAtlas);
        // Includes textures bound inside onBeforeCompile, such as the moss
        // mask on old bark. These do not appear on the material's own fields.
        for (const texture of w.surfaceMaps.values()) resources.add(texture);
        scene.traverse(obj => {
            if (obj.geometry) resources.add(obj.geometry);
            if (obj.isInstancedMesh) resources.add(obj);
            if (obj.shadow) resources.add(obj.shadow);
            if (obj.customDepthMaterial) resources.add(obj.customDepthMaterial);
            if (obj.material) for (const material of [].concat(obj.material)) {
                if (resources.has(material)) continue;
                resources.add(material);
                for (const tex of Object.values(material)) if (tex?.isTexture) resources.add(tex);
                for (const uniform of Object.values(material.uniforms || {}))
                    if (uniform.value?.isTexture && !uniform.value.isRenderTargetTexture) resources.add(uniform.value);
            }
        });
        for (const resource of resources) {
            resource.dispose();
            // Drop decoded backing stores even if a cached material or
            // completed loader still references the disposed texture.
            if (resource.isCanvasTexture && resource.image instanceof HTMLCanvasElement)
                resource.image.width=resource.image.height=0;
            if (resource.isTexture && !resource.isRenderTargetTexture) resource.image=null;
        }
        w.externalMaps.length=loading.length=0;
        w.surfaceMaps.clear();
        gpu.renderLists.dispose();
        gpu.info.reset();
        resources.clear();
        scene.clear();
        if (debug && globalThis.__worldDebug===debug) delete globalThis.__worldDebug;
        if (readout && Object.getOwnPropertyDescriptor(canvas,'worldState')?.get===readout) {
            delete canvas.worldState;
        }
    };
    let readout, debug;
    try {
        // Let input and the compositor run between the CPU-heavy phases.
        // Map downloads start during the flight and overlap shader compilation.
        const yieldFrame=()=>new Promise(requestAnimationFrame);
        await yieldFrame();
        if (signal.aborted) return;
        const spec = build(w,name);
        // Some existing scenes replace w.dof during build.
        w.dof.maxNearBlur=spec.maxNearBlur ?? w.dof.maxNearBlur ?? 0;
        if (spec.maxFarBlur!=null) w.dof.maxFarBlur=spec.maxFarBlur;
        await yieldFrame();
        if (signal.aborted) return;
        plant?.();
        const firstBatch=w.scene.children.length;
        flush();
        const cull=spec.partition?.(w.scene.children.slice(firstBatch));
        const control = navigation(camera,spec,blocked,input,w.spring,createTour(name,spec.views));
        // A 24 mm high film gate. Authored moves retain their own lenses.
        // Only a manual pull takes ownership of the projection.
        let manualFov;
        function setLens(mm) {
            control.interrupt();
            input.moved();
            manualFov=T.MathUtils.radToDeg(2*Math.atan(12/mm));
        }
        const focalLength=()=>12/Math.tan(T.MathUtils.degToRad(manualFov ?? camera.fov)/2);
        function zoom(delta) {
            if (manualFov==null || control.motion) return control.zoom(delta);
            setLens(T.MathUtils.clamp(focalLength()*Math.exp(-.0011*T.MathUtils.clamp(delta,-500,500)),24,120));
        }
        function setGrade(index) {
            grade=index;
            resolve.look(grade,rain);
        }
        // No module fetch, draw, or particle allocation on the default route.
        // Each fading layer has a single owner, even if a key reverses the fade.
        async function setWeather(index,immediate=false) {
            mode=index;
            if (!mode) return;
            weatherFactory ??= (await loadModule('./weather.js?v=110')).createWeather;
            if (signal.aborted || mode!==index || weather?.has(index)) return;
            const effect=weatherFactory(w,spec,name,camera,index);
            weather ??= new Map();
            weather.set(index,{effect,amount:immediate ? 1 : 0});
        }
        function updateWeather(dt,preset) {
            const step=input.reduced ? 1 : dt/.46;
            for (const [id,layer] of weather) {
                layer.amount=T.MathUtils.clamp(layer.amount+(id===mode ? step : -step),0,1);
                const opacity=T.MathUtils.smoothstep(layer.amount,0,1);
                if (id===2 && rain!==opacity) {
                    rain=opacity;
                    resolve.look(grade,rain);
                }
                if (opacity) layer.effect.update(dt,preset,opacity);
                else {
                    layer.effect.dispose();
                    weather.delete(id);
                }
            }
            if (!weather.size) weather=null;
        }
        // Lock to an authored subject while framed. A free look hands focus
        // back to the depth meter, even if the eye hasn't moved.
        const forward=new T.Vector3(), aim=new T.Vector3();
        w.subjectDistance=()=>{
            const override=w.focusDistance?.value ?? w.focusDistance;
            if (Number.isFinite(override) && override>0) return override;
            camera.getWorldDirection(forward);
            for (const {eye,at} of spec.views) {
                if (aim.fromArray(eye).distanceToSquared(camera.position)>.0001) continue;
                aim.fromArray(at).sub(camera.position);
                if (aim.dot(forward)>.995*aim.length()) return aim.length();
            }
            return 0;
        };
        const clearance = (x,y,z,pad=0) => ({
            blocked:blocked(x,y,z,true,pad), gap:y-spec.ground(x,z,y), ceiling:spec.ceiling
        });
        const petals = drift(w,spec);
        const assets = Promise.all(loading).then(() => {
            if (!signal.aborted) report(92);
        }, error => {
            // HTTP failures have already exhausted their own retry policy.
            // Never replay a malformed model or a failed texture validation.
            throw Object.assign(new Error('Scene asset failed', {cause:error}), {assetFailure:true});
        });
        // compileAsync polls program handles. Even after Escape they must
        // stay alive until both passes have stopped polling.
        assets.catch(()=>{});
        lighting.prepare(spec);
        await resolve.compile();
        if (signal.aborted) return;
        report(0); // Shader compilation overlaps the downloads.
        signal.addEventListener('abort',dispose,{once:true});
        await assets;
        if (signal.aborted) return;
        // r187 reuses a mutable depth material across renders. A mapless
        // caster can otherwise resurrect the previous scene's disposed map.
        // Keep opaque variants local and leave alpha cutouts to Three.
        const solid=new T.MeshDepthMaterial(), mapped=new T.MeshDepthMaterial();
        w.glbResources.add(solid);
        w.glbResources.add(mapped);
        // Some scene adapters replace materials or override atlas filters
        // in a .then() after GLB preparation. Resolve the final bindings once.
        const finalized=new Set();
        scene.traverse(o=>{
            if (o.material) for (const mat of [].concat(o.material)) {
                if (finalized.has(mat)) continue;
                finalized.add(mat);
                w.finishSurface(mat);
            }
            if (!o.isMesh || !o.castShadow || o.customDepthMaterial) return;
            const m=o.material;
            if (Array.isArray(m) || m.alphaTest || m.alphaToCoverage || m.displacementMap) return;
            o.customDepthMaterial=m.map ? mapped : solid;
        });
        report(94);
        let scale=1, frames=0, elapsed=0, fps=0, frameCount=0, slow=0, stable=0;
        let pendingWidth=canvas.width, pendingHeight=canvas.height;
        const resize = () => {
            const width=canvas.clientWidth, height=canvas.clientHeight;
            if (!width || !height) return;
            // RGBA16F + depth24 at 4x plus the resolved pair cost ~60 B/px
            // before bloom, mirrors, shadows and the browser compositor.
            const budget=w.ultra ? 1920*1080 : 1280*720;
            const dpr=Math.min(devicePixelRatio,w.ultra ? 2 : 1.5,Math.sqrt(budget/(width*height)))*scale;
            // Avoid partial 8px tiles during adaptive resizing on Intel ANGLE.
            // Keep the original pixel size at full resolution.
            const step=!w.ultra && scale<1 ? (config.scaleStep || 1) : 1;
            const round=w.ultra ? Math.floor : Math.ceil;
            pendingWidth=Math.max(step,round(width*dpr/step)*step);
            pendingHeight=Math.max(step,round(height*dpr/step)*step);
            const previousAspect=camera.aspect;
            camera.aspect=width/height;
            control.resize(previousAspect);
            camera.updateProjectionMatrix();
        };
        resize();
        // Sample completed WebGL frames, not CSS dimensions or the scale
        // scheduled for the next frame. Keep one real width/height pair.
        let renderedScale=1, width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
        let minScale=1, minResolution;
        let baseline, firstChange;
        const quality=()=>({
            ultra:w.ultra, scale:renderedScale, resolution:[width,height],
            shadowSize:w.sun.shadow.map?.width, frame:frameCount
        });
        const stats=()=>({
            ...quality(), minScale, minResolution:minResolution?.slice(), firstChange
        });
        debug={
            stats,
            reset() {
                baseline=quality();
                firstChange=null;
                minScale=renderedScale;
                minResolution=frameCount ? [width,height] : undefined;
                return stats();
            }
        };
        globalThis.__worldDebug=debug;
        readout = () => {
            const mirrors = {};
            scene.traverse(o=>{if(o.userData.surface) mirrors[o.userData.surface]=o.userData.passes||0;});
            return { name, ...stats(), samples:resolve.samples, ceiling:spec.ceiling,
                weather:mode, weatherLayers:weather?.size ?? 0, rain, grade, focalLength:focalLength(),
                position:camera.getWorldPosition(new T.Vector3()).toArray(),
                yaw:camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov,fly:control.fly,
                fps,mirrors,calls:gpu.info.render.calls,triangles:gpu.info.render.triangles,
                motion:control.motion,tour:control.tour,act:control.act,duration:control.duration,light:lighting.read(),clearance,views:spec.views,
                ...gpu.info.memory };
        };
        Object.defineProperty(canvas,'worldState',{get:readout,configurable:true});
        // Poll without stalling the UI. Never queue another expensive
        // shadow / reflection / HDR sequence behind an unfinished frame.
        function ready() {
            if (gl.isContextLost()) return false;
            if (!pendingFrame) return true;
            const status=gl.clientWaitSync(pendingFrame,0,0);
            if (status===gl.TIMEOUT_EXPIRED) return false;
            gl.deleteSync(pendingFrame);
            pendingFrame=null;
            if (status===gl.WAIT_FAILED) throw new Error('GPU sync failed');
            return true;
        }
        const render = (delta, preset) => {
            // setSize clears the drawing buffer. Resize only when we can
            // immediately replace its contents, including after a DPR change.
            if (canvas.width!==pendingWidth || canvas.height!==pendingHeight)
                gpu.setSize(pendingWidth,pendingHeight,false);
            const dt = T.MathUtils.clamp(delta,.001,.085);
            w.clock.value+=dt;
            if (control.motion) manualFov=undefined;
            const previousFov=camera.fov;
            control.update(dt);
            if (manualFov!=null) {
                camera.fov=input.reduced ? manualFov : T.MathUtils.damp(previousFov,manualFov,13,dt);
                camera.updateProjectionMatrix();
            }
            const lightChanged=lighting(spec,preset,delta);
            w.updateForest?.(camera);
            cull?.(camera,gpu.shadowMap.needsUpdate);
            spec.update?.(w.clock.value,camera);
            petals(camera,dt);
            if (weather) updateWeather(dt,preset);
            gpu.info.reset();
            mirror.draw(lightChanged || gpu.shadowMap.needsUpdate);
            resolve.draw();
            if (pendingFrame) gl.deleteSync(pendingFrame);
            pendingFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
            frameCount++;
            renderedScale=scale;
            width=gl.drawingBufferWidth;
            height=gl.drawingBufferHeight;
            minScale=Math.min(minScale,renderedScale);
            if (!minResolution || width*height<minResolution[0]*minResolution[1])
                minResolution=[width,height];
            // Latch even a single mismatched frame between browser polls.
            if (baseline && !firstChange && (width!==baseline.resolution[0] ||
                height!==baseline.resolution[1] || renderedScale!==baseline.scale ||
                w.ultra!==baseline.ultra || w.sun.shadow.map?.width!==baseline.shadowSize))
                firstChange=quality();
            if (frameCount<10 || delta>1) {
                // A background tab or a suspended device is not a GPU sample.
                elapsed=frames=slow=stable=0;
                return;
            }
            elapsed+=delta;
            frames++;
            if (elapsed>=1) {
                fps=frames/elapsed;
                elapsed=frames=0;
                // Ultra reports FPS but never enters the adaptive scaler.
                if (w.ultra) return;
                // Each 5% step needs another three consecutive slow windows.
                slow=fps<20 ? slow+1 : 0;
                stable=fps>28 ? stable+1 : 0;
                if (slow>=3 || stable>=3) {
                    const next=T.MathUtils.clamp(Math.round(scale*20)+(slow>=3 ? -1 : 1),17,20)/20;
                    slow=stable=0;
                    if (scale!==next) { scale=next; resize(); }
                }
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
                if (!input.scope) copy(canvas);
                else {
                    // Match the visible gate, without printing the black bars
                    // or allocating another WebGL target.
                    const crop=document.createElement('canvas');
                    crop.width=Math.min(canvas.width,Math.round(canvas.height*2.39));
                    crop.height=Math.min(canvas.height,Math.round(canvas.width/2.39));
                    try {
                        crop.getContext('2d').drawImage(canvas,
                            Math.round((crop.width-canvas.width)/2),Math.round((crop.height-canvas.height)/2));
                        copy(crop);
                    } finally { crop.width=crop.height=0; }
                }
            } finally {
                if (enlarge) {
                    gpu.setSize(pendingWidth,pendingHeight,false);
                    resolve.draw();
                }
            }
        }
        return {control,ready,render,resize,redraw:resolve.present,capture,spring:w.spring,
            setWeather,setGrade,setLens,focalLength,zoom,
            goto(index) { manualFov=undefined; control.goto(index); }};
    } catch (error) {
        batch.abort();
        dispose();
        throw error;
    } finally {
        if (signal.aborted) dispose();
    }
}
