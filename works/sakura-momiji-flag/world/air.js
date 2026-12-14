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
const ambience = {
    dawn:  { tint:0xfff7f4, haze:1,    lamps:.25 },
    noon:  { tint:0xedf5ff, haze:.86,  lamps:0 },
    dusk:  { tint:0xffe2cd, haze:1.1,  lamps:.7, wash:.12 },
    blue:  { tint:0xb9ceff, haze:1.18, lamps:1 },
    night: { tint:0xe0e9ff, haze:1,    lamps:1, wash:1 }
};
const duration = 1.8;

export function atmosphere(w, renderer) {
    const { scene, spring } = w;
    const sun = w.sun = new T.DirectionalLight();
    const fill = new T.HemisphereLight(0xfff7f4, spring ? 0x929bb1 : 0x867164);
    sun.castShadow = true;
    scene.add(sun,sun.target,fill);
    const shadow = sun.shadow;
    shadow.mapSize.set(2048,2048);
    shadow.normalBias = spring ? .068 : .025;
    shadow.bias = spring ? -.00028 : -.00014;
    shadow.radius = 2.15;
    scene.fog = new T.FogExp2(0xdedce0, .0016);
    const sunDir = w.sunDir = { value: new T.Vector3() };
    const sunColor = w.sunColor = { value: sun.color };
    const zenith = { value: new T.Color() };
    const noise = { value: w.texture('haze') };
    const horizon = { value: scene.fog.color };
    const dawn = { value:0 };
    const atmosphereUniforms = { sunDir, sunColor, zenith, noiseMap: noise, horizon, time: w.clock, dawn };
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
                vec3 zen = zenith * .95 + .04;
                vec3 haze = horizon * 1.24;
                vec3 sky = mix(haze,zen,1.-exp(-h*3.4));
                sky += vec3(.68,.48,.26)*pow(max(0.,dot(d,normalize(vec3(sunDir.x,.09,sunDir.z)))),3.);
                vec2 domain = d.xz/(h+.12)*.18 + time*vec2(.0005,.0007);
                float wisps = texture2D(noiseMap,domain*vec2(.33,1.)).g;
                sky += vec3(.23,.23,.21)*smoothstep(.42,.78,wisps)*smoothstep(.0,.15,h);
                sky += sunColor*(pow(mu,6.)*.55+pow(mu,68.)*.85+pow(mu,1100.)*4.+smoothstep(.9999,.99996,mu)*12.);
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
                uniform float time, strength, phase;
                void main(){
                    vec2 u = st*2.-1.;
                    float radial = max(0.,1.-dot(u,u));
                    vec2 coord = st*vec2(1.45,.57)+phase;
                    float n = texture2D(noiseMap,coord-vec2(.0028*time,0.)).g;
                    float s = texture2D(noiseMap,coord*2.3-vec2(.005*time,.002*time)).g;
                    float vapor = smoothstep(.12,.86,n*.66+s*.34);
                    float alpha = smoothstep(0.,1.,radial)*strength*(.15+.68*vapor)*smoothstep(1.,32.,distanceToEye);
                    gl_FragColor = vec4(horizon*.63+sunColor*.35,alpha*.78);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`
        });
        const fog = w.mesh(new T.PlaneGeometry(width,height),m,false,false);
        fog.position.set(x,y,z);
        fog.renderOrder = 6;
    };
    const fixtures = new Map();
    w.glow = (fixture, day, evening) => {
        fixtures.set(fixture,{ key:fixture.isLight ? 'intensity' : 'emissiveIntensity', day, evening });
    };
    const { lerp, smoothstep } = T.MathUtils;
    const orbit = new T.Spherical();
    let preset = -1, elapsed = 0, shadowAge = 0, lamps = 0, from, to;
    function retarget(spec,index) {
        const [dir,color,strength,ambient,exposure,mist,sky,time=times[index]] = (spec.light || light)[index];
        const mood = ambience[time];
        // Snapshot the displayed frame, including any unfinished time lapse.
        // The colour objects themselves must stay shared by all water and sky shaders.
        from = { phi:orbit.phi, theta:orbit.theta, color:sun.color.clone(), strength:sun.intensity,
            tint:fill.color.clone(), ambient:fill.intensity, exposure:renderer.toneMappingExposure,
            mist:horizon.value.clone(), sky:zenith.value.clone(), density:scene.fog.density,
            dawn:dawn.value, lamps, night:w.night?.value ?? 0 };
        orbit.setFromCartesianCoords(...(!spec.light && !spring && !index ? [-.45,.8,-.58] : dir));
        const angle = orbit.theta-from.theta;
        to = { phi:orbit.phi, theta:from.theta+Math.atan2(Math.sin(angle),Math.cos(angle)),
            color:new T.Color(color), strength, tint:new T.Color(mood.tint), ambient, exposure,
            mist:new T.Color(mist), sky:new T.Color(sky), density:spec.fog*(spring ? .56 : .54)*mood.haze,
            dawn:time==='dawn' ? 1 : 0, lamps:mood.lamps, night:mood.wash ?? 0 };
        elapsed = preset===-1 ? duration : 0;
        preset = index;
    }
    function update(spec,index,dt) {
        const [x,y,z,size] = spec.shadow;
        if (preset===-1) {
            sun.target.position.set(x,y,z);
            const s = size*.5;
            Object.assign(shadow.camera,{left:-s,right:s,bottom:-s,top:s,near:.05,far:size*3});
            shadow.camera.updateProjectionMatrix();
        }
        if (index!==preset) retarget(spec,index);
        else if (elapsed>=duration) return false;
        else elapsed=Math.min(duration,elapsed+dt);
        const t=smoothstep(elapsed,0,duration);
        // Separate elevation from azimuth. A vector lerp between opposite
        // horizons would swing up through noon, flashing the spring haze.
        orbit.set(1,lerp(from.phi,to.phi,t),lerp(from.theta,to.theta,t));
        sunDir.value.setFromSpherical(orbit);
        sun.position.copy(sun.target.position).addScaledVector(sunDir.value,size*1.35);
        sun.color.lerpColors(from.color,to.color,t);
        sun.intensity = lerp(from.strength,to.strength,t);
        fill.color.lerpColors(from.tint,to.tint,t);
        fill.intensity = lerp(from.ambient,to.ambient,t);
        renderer.toneMappingExposure = lerp(from.exposure,to.exposure,t);
        horizon.value.lerpColors(from.mist,to.mist,t);
        zenith.value.lerpColors(from.sky,to.sky,t);
        scene.fog.density = lerp(from.density,to.density,t);
        dawn.value = lerp(from.dawn,to.dawn,t);
        lamps = lerp(from.lamps,to.lamps,t);
        for (const [fixture,{key,day,evening}] of fixtures) fixture[key]=lerp(day,evening,lamps);
        spec.onLight?.(lerp(from.night,to.night,t));
        // Keep colours, direction and reflections live at display rate. Only
        // the expensive shadow depth pass is shared between nearby frames.
        shadowAge+=dt;
        if (elapsed>=duration || shadowAge>=.039) {
            renderer.shadowMap.needsUpdate = true;
            shadowAge=0;
        }
        return true;
    }
    update.read = () => ({
        preset, progress:elapsed/duration, sun:sun.intensity, ambient:fill.intensity,
        exposure:renderer.toneMappingExposure, density:scene.fog.density,
        direction:sunDir.value.toArray(), sunColor:sun.color.toArray(), ambientColor:fill.color.toArray(),
        fog:horizon.value.toArray(), zenith:zenith.value.toArray(), night:w.night?.value ?? 0, lamps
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
        const petal = new Path2D('M0 60 Q-65 -8 -16 -57 L0 -44 L13 -58 Q65 -23 0 60');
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
    const particles = Array.from({length: spring ? 650 : 380}, () => ({
        seed: rng()*20, x:0, z:0, y:0, age:-1, v:.35+rng()*.42,
        size: (spring ? .026 : .085)*(.75+.65*rng())
    }));
    const sheet = new T.MeshLambertMaterial({map:leaf(spring), side:T.DoubleSide, alphaTest:.48});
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
