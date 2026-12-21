import * as T from 'three';

const light = [
    // Sun vector, tint, direct and diffuse intensities, exposure, haze, zenith, optional time of day.
    [[-.70,.65,-.4],0xffead1,2.65,1.32,1.02,0xe0dce0,0x8199ba],
    [[.38,.95,-.24],0xfff7eb,3.18,1.36,.96,0xcad8e4,0x508ac4],
    [[-.85,.36,.32],0xffb477,3.1,1.03,.93,0xedc6a8,0x737797]
];
// A scene may put sunset or blue hour first. Keep the colour of the
// skylight, depth of haze and practical lights tied to the time, not the key.
const times = ['dawn','noon','dusk'];
// Baked floodlighting (wash) is fully on at blue hour, while the sky still
// has colour. Paper lanterns and window lights come on earlier than the wash.
const ambience = {
    dawn:  { tint:0xf1f5ff, haze:1,    lamps:0,   wash:0,   night:0,   ibl:.25 },
    noon:  { tint:0xedf5ff, haze:.86,  lamps:0,   wash:0,   night:0,   ibl:.31 },
    dusk:  { tint:0xeee3e0, haze:1.1,  lamps:.65, wash:.16, night:.2,  ibl:.19 },
    blue:  { tint:0xc3d6ff, haze:1.16, lamps:1,   wash:1,   night:.65, ibl:.11, bounce:0xaca4c4, minFill:.84 },
    night: { tint:0xd2dfff, haze:1.24, lamps:1,   wash:1,   night:1,   ibl:.09, bounce:0xa59ab9, minFill:.78 }
};
const duration = 1.8;

// Match older palettes by phase until their own tuples use the published
// order. Never mutate an authored array or swap a second time on re-entry.
const phase = { dawn:'day', noon:'day', dusk:'dusk', blue:'dark', night:'dark' };
function lightAt(spec,index) {
    const presets=spec.light || light;
    const time=spec.moods?.[index];
    if (!time || presets[index][7]===time) return presets[index];
    const source=presets.find((row,i)=>phase[row[7] ?? times[i]]===phase[time]);
    return [...(source || presets[index]).slice(0,7),time];
}

// Apply the same optical layer to every authored palette, including scenes
// which supply their own complete sky (coastal water, moon, city glow).
function skyShader(palette,probe=false) {
    const base=palette.replace('void main()', 'void paletteColor()')
        .replace('#include <tonemapping_fragment>','').replace('#include <colorspace_fragment>','');
    // Declare these before paletteColor so scene skies can use the shared
    // factors directly, without redeclaring them in their own fragment code.
    return `
        uniform float solarEnergy, lampMix, duskMix, nightMix, washMix;
        ${base}
        ${probe ? 'uniform vec3 groundBounce;' : ''}
        void main(){
            paletteColor();
            vec3 d=normalize(ray);
            float h=max(0.,d.y);
            float mu=clamp(dot(d,sunDir),-1.,1.);
            float path=inversesqrt(h*h+.022);
            vec3 beta=vec3(.057,.121,.262);
            vec3 transmission=exp(-path*beta);
            vec3 molecular=(1.-transmission)*(.75+.75*mu*mu);
            float g=.82;
            float mie=(1.-g*g)*pow(1.+g*g-2.*g*mu,-1.5);
            vec3 light=gl_FragColor.rgb;
            float forwardGlow=pow(max(mu,0.),4.);
            // The long incident path strips blue out of the low sun. Keep
            // the upper sky cool and put the warmest band on the sunward side.
            float grazing=duskMix*exp(-h*3.8);
            vec3 amber=sunColor*exp(-beta*path*.72)*vec3(1.7,1.43,1.);
            vec3 rose=vec3(.94,.22,.21)*(.38+.62*forwardGlow);
            vec3 scatter=mix(molecular,rose+amber*(.22+forwardGlow),grazing);
            vec3 air=zenith*.56+scatter*.84+mix(sunColor,amber,grazing)*(.026*mie+.11*pow(max(mu,0.),14.));
            // Two spherical shells. The finite path at grazing incidence
            // keeps the footprint bounded and joins across all azimuths.
            vec2 high=d.xz*(.42/(h+sqrt(h*h+.055)))+time*vec2(.00046,.00016);
            vec2 low=d.xz*(.32/(h+sqrt(h*h+.017)))+time*vec2(-.00024,.00037);
            vec2 flow=texture2D(noiseMap,high*.53).rg-.5;
            float veil=texture2D(noiseMap,high*vec2(.43,1.67)+.21*flow).g;
            float mass=.61*texture2D(noiseMap,low+.14*flow).g
                +.27*texture2D(noiseMap,low*2.13).r+.12*texture2D(noiseMap,low*5.9).g;
            float cloudCover=.14*smoothstep(.40,.73,veil)+.42*smoothstep(.51,.76,mass);
            vec3 cloudLight=mix(horizon,sunColor*1.48,.32+.47*smoothstep(.48,.72,mass));
            float underside=smoothstep(.37,.61,mass)*(1.-smoothstep(.61,.86,mass));
            vec3 sunsetCloud=zenith*.68+rose*.38+amber*(.23+underside*(.46+1.14*forwardGlow));
            cloudLight=mix(cloudLight,sunsetCloud,duskMix);
            air=mix(air,cloudLight,cloudCover);
            float daylight=min(1.,solarEnergy);
            light=mix(light,air,daylight*smoothstep(.0,.18,h)*(.23+.45*cloudCover+.22*duskMix));
            // Attenuate the white component of the underlying palette along
            // the same path, tapering to the scene fog at the terrain seam.
            float band=smoothstep(.0,.075,h);
            light*=exp(-beta*path*.46*duskMix*band);
            light+=grazing*(rose*.24+amber*.39*forwardGlow)*band;
            light+=sunColor*solarEnergy*(.012*mie+4.*pow(max(mu,0.),1100.))
                *smoothstep(.0,.09,h)*(1.-cloudCover);
            // Bound the daylight contribution even for custom palettes that
            // draw their own sun and white clouds. Leave the sea below the
            // horizon untouched. Both the visible sky and the probe see this.
            float twilight=smoothstep(.16,1.,washMix);
            float deep=smoothstep(.65,1.,nightMix);
            vec3 indigo=mix(zenith,vec3(.017,.046,.16),.55-.42*deep);
            vec3 twilightSky=mix(horizon,indigo,1.-exp(-h*6.));
            twilightSky+=vec3(.092,.036,.018)*exp(-h*13.)*(1.-.62*deep);
            vec3 silver=vec3(.59,.74,1.);
            vec3 moonCloud=indigo*.66+silver*(.018+.051*forwardGlow);
            twilightSky=mix(twilightSky,moonCloud,cloudCover*smoothstep(.0,.16,h));
            twilightSky+=silver*(.00062*mie+.32*pow(max(mu,0.),900.))*(1.-cloudCover);
            twilightSky=mix(twilightSky,min(light,twilightSky*1.5),.22);
            light=mix(light,twilightSky,twilight*smoothstep(-.004,0.,d.y));
            // Low-contrast ridges behind the real terrain fade into its fog.
            vec2 ridge=texture2D(noiseMap,d.xz*.39).rg-.5;
            float rim=.013+.036*ridge.x+.014*ridge.y;
            float belt=(1.-smoothstep(rim-.008,rim+.004,d.y))*smoothstep(-.07,0.,d.y);
            light=mix(light,horizon*(.91+.09*ridge.y),(.65*daylight+.48*twilight)*belt);
            ${probe ? `
                vec3 bounce=groundBounce*(.42*horizon+.25*zenith+.18*sunColor*solarEnergy);
                light=mix(bounce,light,smoothstep(-.23,.04,d.y));
            ` : ''}
            gl_FragColor=vec4(light,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`;
}

function skyProbe(w, renderer, ground, palette) {
    const {scene,sky}=w;
    const probe=new T.Scene();
    const material=new T.ShaderMaterial({
        side:T.BackSide, depthWrite:false, toneMapped:false,
        uniforms:{...sky,groundBounce:{value:ground}},
        vertexShader:w.dome.vertexShader,
        fragmentShader:skyShader(palette,true)
    });
    const box=new T.BoxGeometry(2,2,2);
    probe.add(new T.Mesh(box,material));
    const generator=new T.PMREMGenerator(renderer);
    let target, heading=0, last=0, ready=false;
    return {
        update(t,theta,refresh) {
            // Azimuth and intensity follow every frame. Only re-filter the
            // sky when elevation and tint have changed appreciably.
            if (t===0) last=0;
            // Texture decoding overlaps compilation. Re-bake once all sky
            // inputs exist, even if the initial time preset never changes.
            const loaded=!!sky.noiseMap.value.image && (!sky.clouds || !!sky.clouds.value.image);
            if (!target || refresh || (!ready && loaded) || t-last>=.085 || (t===1 && last!==1)) {
                // During precompile Three binds a black fallback for null
                // samplers. Never upload an image still being decoded.
                for (const key of ['noiseMap','clouds']) if (sky[key])
                    material.uniforms[key]=sky[key].value.image ? sky[key] : {value:null};
                const dirty=renderer.shadowMap.needsUpdate;
                try {
                    renderer.shadowMap.needsUpdate=false;
                    const next=generator.fromScene(probe,0,.1,4,{size:w.ultra ? 256 : 128});
                    scene.environment=next.texture;
                    target?.dispose();
                    target=next;
                    ready=loaded;
                    heading=theta;
                    last=t;
                } finally {
                    renderer.shadowMap.needsUpdate=dirty;
                }
            }
            scene.environmentRotation.y=theta-heading;
        },
        dispose() {
            scene.environment=null;
            target?.dispose();
            target=null;
            generator.dispose();
            material.dispose();
            box.dispose();
        }
    };
}

export function atmosphere(w, renderer) {
    const { scene, spring } = w;
    const sun = w.sun = new T.DirectionalLight();
    const ground = spring ? 0x929bb1 : 0x827572;
    const fill = new T.HemisphereLight(0xfff7f4,ground);
    sun.castShadow = true;
    scene.add(sun,sun.target,fill);
    const shadow = sun.shadow;
    const resolution=Math.min(w.ultra ? 4096 : 2048,renderer.capabilities?.maxTextureSize ?? 4096);
    shadow.mapSize.set(resolution,resolution);
    shadow.radius=w.ultra ? 1.85 : 1.45;
    scene.fog = new T.FogExp2(0xdedce0, .0016);
    const sunDir = w.sunDir = { value: new T.Vector3() };
    const sunColor = w.sunColor = { value: sun.color };
    const power = w.sunPower = { value:0 };
    // Keep uniform objects stable, including for materials compiled before
    // assets finish loading. w.night remains an opt-in, scene-owned binding.
    const lampMix = w.lampMix = { value:0 };
    const nightMix = w.nightMix = { value:0 };
    const duskMix = w.duskMix = { value:0 };
    const washMix = w.washMix = { value:0 };
    const zenith = { value: new T.Color() };
    const noise = { value: w.texture('haze') };
    const horizon = { value: scene.fog.color };
    const dawn = { value:0 };
    const atmosphereUniforms = { solarEnergy:power, sunDir, sunColor, zenith, noiseMap:noise,
        horizon, time:w.clock, dawn, lampMix, nightMix, duskMix, washMix };
    w.sky = atmosphereUniforms;
    const sky = new T.ShaderMaterial({
        depthWrite: false, side: T.BackSide, uniforms: atmosphereUniforms,
        vertexShader: `
            varying vec3 ray;
            void main(){
                ray = position;
                gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
                gl_Position.z = gl_Position.w;
            }`,
        fragmentShader: `
            uniform vec3 zenith, sunDir, sunColor, horizon;
            uniform sampler2D noiseMap;
            uniform float time, dawn;
            varying vec3 ray;
            void main(){
                vec3 d = normalize(ray);
                float mu = clamp(dot(d,sunDir),0.,1.);
                float h = max(0.,d.y);
                float sunlit = 1.-smoothstep(.16,1.,washMix);
                vec3 zen = zenith * .95 + .04*sunlit;
                vec3 haze = horizon * 1.24;
                vec3 sky = mix(haze,zen,1.-exp(-h*3.4));
                sky += sunlit*vec3(.68,.48,.26)*pow(max(0.,dot(d,normalize(vec3(sunDir.x,.09,sunDir.z)))),3.);
                vec2 domain = d.xz/(h+.12)*.18 + time*vec2(.0005,.0007);
                float wisps = texture2D(noiseMap,domain*vec2(.33,1.)).g;
                sky += sunlit*vec3(.23,.23,.21)*smoothstep(.42,.78,wisps)*smoothstep(.0,.15,h);
                sky += sunlit*sunColor*(pow(mu,6.)*.55+pow(mu,68.)*.85+pow(mu,1100.)*4.+smoothstep(.9999,.99996,mu)*12.);
                ${spring ? `
                    sky += dawn * vec3(1.69, .69, .27)*exp(-h*5.6);
                ` : ''}
                gl_FragColor = vec4(sky,1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    const dome = w.mesh(new T.SphereGeometry(2,28,16),sky,false,false);
    w.dome = sky;
    dome.frustumCulled = false;
    dome.renderOrder = 5;
    w.mist = (x,y,z,width,height,opacity) => {
        const m = new T.ShaderMaterial({
            transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
            uniforms:{ ...atmosphereUniforms, strength:{value:opacity}, phase:{value:w.rng()} },
            vertexShader:`
                varying vec2 st;
                varying float distanceToEye;
                void main(){
                    st = uv;
                    vec4 center = modelViewMatrix[3];
                    distanceToEye = -center.z;
                    gl_Position = projectionMatrix * (center+vec4(position.xy,0.,0.));
                }`,
            fragmentShader:`
                varying vec2 st;
                varying float distanceToEye;
                uniform vec3 sunColor, horizon;
                uniform sampler2D noiseMap;
                uniform float time, strength, phase, nightMix, duskMix;
                void main(){
                    vec2 u = st*2.-1.;
                    float radial = max(0.,1.-dot(u,u));
                    vec2 coord = st*vec2(1.45,.57)+phase;
                    float n = texture2D(noiseMap,coord-vec2(.0028*time,0.)).g;
                    float s = texture2D(noiseMap,coord*2.3-vec2(.005*time,.002*time)).g;
                    float vapor = smoothstep(.12,.86,n*.66+s*.34);
                    float alpha = smoothstep(0.,1.,radial)*strength*(.15+.68*vapor)*smoothstep(1.,32.,distanceToEye);
                    vec3 glow=mix(sunColor,horizon,nightMix);
                    vec3 mist=horizon*.63+glow*(.35+.09*duskMix);
                    gl_FragColor = vec4(mist,alpha*(.78-.21*nightMix));
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`
        });
        const fog = w.mesh(new T.PlaneGeometry(width,height),m,false,false);
        fog.position.set(x,y,z);
        fog.renderOrder = 6;
    };
    const fixtures = new Map();
    const { lerp, smoothstep } = T.MathUtils;
    // Register lights or emissive materials even after the initial bake.
    w.glow = (fixture, day, evening) => {
        const key=fixture.isLight ? 'intensity' : 'emissiveIntensity';
        fixtures.set(fixture,{key,day,evening});
        fixture[key]=lerp(day,evening,lampMix.value);
    };
    const orbit = new T.Spherical();
    let preset = -1, elapsed = 0, shadowAge = 0, from, to, probe, firstFrame=false;
    function retarget(spec,index) {
        const [dir,color,strength,ambient,exposure,mist,sky,time=times[index]] = lightAt(spec,index);
        const mood = ambience[time];
        // Snapshot the displayed frame, including any unfinished time lapse.
        // The colour objects themselves must stay shared by all water and sky shaders.
        from = { phi:orbit.phi, theta:orbit.theta, color:sun.color.clone(), strength:sun.intensity,
            tint:fill.color.clone(), bounce:fill.groundColor.clone(), ambient:fill.intensity, exposure:renderer.toneMappingExposure,
            mist:horizon.value.clone(), sky:zenith.value.clone(), density:scene.fog.density,
            dawn:dawn.value, lamps:lampMix.value, night:nightMix.value, dusk:duskMix.value,
            wash:washMix.value, ibl:scene.environmentIntensity };
        orbit.setFromCartesianCoords(...(!spec.light && !spring && !index ? [-.45,.8,-.58] : dir));
        const angle = orbit.theta-from.theta;
        to = { time, phi:orbit.phi, theta:from.theta+Math.atan2(Math.sin(angle),Math.cos(angle)),
            color:new T.Color(color), strength, tint:new T.Color(mood.tint), bounce:new T.Color(mood.bounce ?? ground),
            ambient:Math.max(ambient,mood.minFill ?? 0), exposure,
            mist:new T.Color(mist), sky:new T.Color(sky), density:spec.fog*(spring ? .46 : .51)*mood.haze,
            dawn:time==='dawn' ? 1 : 0, dusk:time==='dusk' ? 1 : 0,
            lamps:mood.lamps, wash:mood.wash, night:mood.night, ibl:mood.ibl };
        elapsed = preset===-1 ? duration : 0;
        preset = index;
    }
    function update(spec,index,dt,preparing=false) {
        const [x,y,z,size] = spec.shadow;
        if (preset===-1) {
            sun.target.position.set(x,y,z);
            const s = size*.5;
            // Bias in world texels and in normalized light-space depth,
            // respectively. Preserve authored overrides for close-up canals.
            if (shadow.normalBias===0) shadow.normalBias=(w.ultra ? .69 : .82)*size/resolution;
            if (shadow.bias===0) shadow.bias=-(w.ultra ? .6 : .72)/(3*resolution);
            Object.assign(shadow.camera,{left:-s,right:s,bottom:-s,top:s,near:.05,far:size*3});
            shadow.camera.updateProjectionMatrix();
        }
        if (index!==preset) retarget(spec,index);
        else if (elapsed>=duration && !firstFrame) return false;
        else elapsed=Math.min(duration,elapsed+dt);
        const t=smoothstep(elapsed,0,duration);
        // Separate elevation from azimuth. A vector lerp between opposite
        // horizons would swing up through noon, flashing the spring haze.
        orbit.set(1,lerp(from.phi,to.phi,t),lerp(from.theta,to.theta,t));
        sunDir.value.setFromSpherical(orbit);
        sun.position.copy(sun.target.position).addScaledVector(sunDir.value,size*1.35);
        sun.color.lerpColors(from.color,to.color,t);
        sun.intensity = lerp(from.strength,to.strength,t);
        lampMix.value=lerp(from.lamps,to.lamps,t);
        nightMix.value=lerp(from.night,to.night,t);
        duskMix.value=lerp(from.dusk,to.dusk,t);
        washMix.value=lerp(from.wash,to.wash,t);
        // Custom leaf shaders bypass hemisphere and probe lighting. Retain
        // a weak directional rim for them under the much dimmer moon key.
        power.value=Math.min(1.35,sun.intensity/3.2)*(1-.82*washMix.value);
        fill.color.lerpColors(from.tint,to.tint,t);
        fill.groundColor.lerpColors(from.bounce,to.bounce,t);
        fill.intensity = lerp(from.ambient,to.ambient,t);
        renderer.toneMappingExposure = lerp(from.exposure,to.exposure,t);
        horizon.value.lerpColors(from.mist,to.mist,t);
        zenith.value.lerpColors(from.sky,to.sky,t);
        scene.fog.density = lerp(from.density,to.density,t);
        dawn.value = lerp(from.dawn,to.dawn,t);
        for (const [fixture,{key,day,evening}] of fixtures) fixture[key]=lerp(day,evening,lampMix.value);
        scene.environmentIntensity=probe ? lerp(from.ibl,to.ibl,t) : 0;
        // Scene-specific moon and practical-light uniforms must be current
        // before filtering the final frame of a time transition.
        if (!preparing) spec.onLight?.(washMix.value);
        probe?.update(t,orbit.theta,firstFrame && !!spec.onLight);
        // A cached terrain layer can render as a separate scene at rest.
        // Keep its lighting identical to the main pass while moving.
        for (const layer of scene.children) if (layer.isScene) {
            layer.environment=scene.environment;
            layer.environmentIntensity=scene.environmentIntensity;
            layer.environmentRotation.copy(scene.environmentRotation);
        }
        firstFrame=preparing;
        // Keep colours, direction and reflections live at display rate. Only
        // the expensive shadow depth pass is shared between nearby frames.
        shadowAge+=dt;
        if (elapsed>=duration || shadowAge>=.039) {
            renderer.shadowMap.needsUpdate = true;
            shadowAge=0;
        }
        return true;
    }
    // Install the environment before compileAsync chooses material variants.
    // Scene callbacks wait for their asynchronously loaded assets as before.
    update.prepare = spec => {
        for (const [fixture,day,evening] of spec.lamps ?? []) w.glow(fixture,day,evening);
        const palette=sky.fragmentShader;
        sky.fragmentShader=skyShader(palette);
        if (renderer.extensions.has('EXT_color_buffer_float'))
            probe=skyProbe(w,renderer,fill.groundColor,palette);
        update(spec,spec.initialPreset ?? 0,0,true);
    };
    update.dispose = () => {
        fixtures.clear();
        for (const layer of scene.children) if (layer.isScene) layer.environment=null;
        probe?.dispose();
    };
    update.read = () => ({
        environment:scene.environmentIntensity, shadowSize:shadow.mapSize.x,
        preset, progress:elapsed/duration, sun:sun.intensity, ambient:fill.intensity,
        exposure:renderer.toneMappingExposure, density:scene.fog.density,
        direction:sunDir.value.toArray(), sunColor:sun.color.toArray(), ambientColor:fill.color.toArray(),
        fog:horizon.value.toArray(), zenith:zenith.value.toArray(), time:to?.time,
        night:w.night?.value ?? nightMix.value, lamps:lampMix.value,
        lampMix:lampMix.value, nightMix:nightMix.value, duskMix:duskMix.value, washMix:washMix.value
    });
    return update;
}

export function leaf(spring) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.translate(64,64);
    ctx.fillStyle = 'white';
    if (spring) {
        const petal = new Path2D('M0 56 C-16 44 -34 12 -32 -22 C-30 -44 -16 -56 -5 -55 L0 -49 L5 -55 C16 -56 30 -44 32 -22 C34 12 16 44 0 56 Z');
        ctx.fill(petal);
    } else {
        ctx.strokeStyle = '#cca782';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0,62);
        ctx.lineTo(0,10);
        ctx.stroke();
        for (let i=-3;i<=3;i++) {
            ctx.save();
            ctx.translate(0,9);
            ctx.rotate(i*.61);
            const s = 1-Math.abs(i)*.125;
            ctx.scale(s,s);
            ctx.fill(new Path2D('M0 8 L-15 -18 L-9 -17 L-13 -33 L-8 -31 L0 -72 L8 -31 L13 -33 L9 -17 L15 -18 Z'));
            ctx.beginPath(); ctx.moveTo(0,3); ctx.lineTo(0,-56); ctx.stroke();
            ctx.restore();
        }
    }
    return new T.CanvasTexture(canvas);
}

export function drift(w, spec) {
    const { spring, rng } = w;
    const colors = spring ? [0xffdadc,0xffc7cd,0xffeef1] : [0xf56428,0xd82b2b,0xffbf35,0xaf2419];
    const particles = Array.from({length: spec.driftCount ?? (spring ? 650 : 380)}, () => ({
        seed: rng()*20, x:0, z:0, y:0, age:-1, v:.35+rng()*.42,
        size: (spring ? .026 : .085)*(.75+.65*rng())
    }));
    const sheet = new T.MeshLambertMaterial({map:leaf(spring), side:T.DoubleSide, alphaTest:.48});
    if (spec.warmLeaves) {
        sheet.onBeforeCompile = shader=>{
            shader.uniforms.night=w.night ?? w.washMix;
            shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace(
                '#include <opaque_fragment>',`
                outgoingLight+=night*diffuseColor.rgb*vec3(.64,.37,.09);
                #include <opaque_fragment>`);
        };
    }
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(),sheet,particles.length);
    if (!spring) {
        const litter = new T.InstancedMesh(mesh.geometry,sheet,3600);
        const pivot = new T.Object3D();
        const pigment = new T.Color();
        let count=0;
        for (let patch=0;patch<165;patch++) {
            const azimuth=rng()*Math.PI*2, r=7+rng()*16;
            const cx=r*Math.cos(azimuth),cz=r*Math.sin(azimuth);
            for (let i=0;i<21;i++) {
                const x=cx+(rng()+rng()-1)*3.3, z=cz+(rng()+rng()-1)*3.3;
                const h=spec.ground(x,z);
                if (w.indoor(x,h,z) || h<.01 || (Math.abs(x+7.1)<1.1 && z>-11.6)) continue;
                const dx=spec.ground(x+.04,z)-h, dz=spec.ground(x,z+.04)-h;
                if (Math.abs(dx)+Math.abs(dz)>.05) continue;
                pivot.position.set(x,h+.013,z);
                pivot.rotation.set(-Math.PI*.5-Math.atan(dz/.04),0,Math.atan(dx/.04),'ZXY');
                pivot.rotateZ(rng()*Math.PI*2);
                pivot.scale.setScalar(.059+rng()*.085);
                pivot.updateMatrix();
                litter.setMatrixAt(count,pivot.matrix);
                litter.setColorAt(count++,pigment.setHex(colors[Math.floor(rng()*colors.length)]).multiplyScalar(.46+.65*rng()));
            }
        }
        litter.count=count;
        litter.receiveShadow=true;
        w.scene.add(litter);
    }
    particles.forEach((p,i)=>mesh.setColorAt(i,new T.Color(colors[Math.floor(rng()*colors.length)])));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    w.scene.add(mesh);
    const obj = new T.Object3D();
    const radius = spring ? 17 : 13;
    return (camera,dt) => {
        const {x,z} = camera.position;
        const t = w.clock.value;
        particles.forEach((p,i) => {
            if (p.age<0 || p.age>27 || Math.abs(p.x-x)>radius+2 || Math.abs(p.z-z)>radius+2) {
                p.x = x+(rng()*2-1)*radius;
                p.z = z+(rng()*2-1)*radius;
                p.floor = Math.max(spring ? -100 : .01, spec.ground(p.x,p.z));
                p.y = p.floor+.025+(p.age===-1 ? rng()*9 : 6+rng()*4);
                p.age = rng()*3;
            }
            p.age += dt;
            const phase = t*1.4+p.seed;
            if (p.y > p.floor+.018) {
                p.x += dt*(.36+.54*Math.sin(phase+p.z*.16));
                p.z += dt*(.21+.46*Math.sin(t*.67+p.x*.24));
                p.y -= dt*p.v*(1+.31*Math.cos(phase));
                if (p.y - p.floor < .5) p.floor = Math.max(spring ? -100 : .01,spec.ground(p.x,p.z));
            }
            const rest = p.y<=p.floor+.018;
            obj.rotation.set(rest ? -Math.PI/2 : phase, rest ? 0 : p.seed+.93*t, p.seed+(rest ? 0 : 2*t));
            obj.position.set(p.x, Math.max(p.floor+.018,p.y), p.z);
            const visible = !w.indoor?.(p.x,p.y,p.z);
            obj.scale.setScalar(visible ? p.size*Math.max(0,Math.min(1,27-p.age)) : 0);
            obj.updateMatrix();
            mesh.setMatrixAt(i,obj.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
    };
}
