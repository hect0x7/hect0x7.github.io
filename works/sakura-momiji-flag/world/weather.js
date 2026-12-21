import * as T from 'three';
import { leaf } from './air.js?v=110';

// The field is periodic in world metres. Only its wrapping boundary follows
// the real eye, so a mirrored view sees the same particles and a pan has
// parallax. Fade out before crossing a seam in any of the three directions.
const field = `
    attribute vec4 seed;
    uniform vec3 eye,sunDir,sunColor;
    uniform float time,opacity,solarEnergy,lampMix;
    varying vec2 st;
    varying vec4 tint;
    const vec3 span=vec3(36.,22.,36.);
    vec3 wrap(vec3 p){
        return mod(p-eye+.5*span,span)-.5*span;
    }
    #ifdef SHELTER
        uniform sampler2D shelter;
        uniform vec2 origin;
    #endif
    float visibility(vec3 offset){
        float fade=1.-smoothstep(14.,18.,length(offset.xz));
        fade*=1.-smoothstep(8.,11.,abs(offset.y));
        #ifdef SHELTER
            vec3 p=eye+offset;
            float roof=texture2D(shelter,.5+(p.xz-origin)/40.).r*63.75;
            if(roof>0.) fade*=smoothstep(roof-.16,roof+.16,p.y);
        #endif
        return opacity*fade;
    }
    float backlight(vec3 offset){
        return solarEnergy*pow(max(0.,dot(normalize(offset),sunDir)),5.);
    }`;

// Two counter-rotating eddies ride a slower prevailing gust. The same
// vorticity that lifts a leaf also rolls its cupped blade about the midrib.
const flurry = `
    uniform vec3 wake;
    mat2 turn(float a){
        float s=sin(a),c=cos(a);
        return mat2(c,s,-s,c);
    }
    void main(){
        st=uv;
        float phase=seed.w*6.283185;
        float t=time, beat=.63*t+phase;
        // Speed must be independent of spawn height or every particle
        // eventually converges into the same horizontal sheet.
        vec3 p=seed.xyz*span+vec3(1.8,-.61-.34*fract(seed.w*17.),.77)*t;
        float swell=sin(.349066*p.z-.87*t)+.55*sin(.571199*p.y+1.36*t);
        float curl=sin(.349066*p.x+.571199*p.y-.57*t);
        p+=vec3(1.36*swell,1.12*curl,-1.43*curl);
        p+=vec3(.57*sin(beat*2.7),.39*cos(beat*3.1),.66*sin(beat*2.1));
        vec3 offset=wrap(p);
        float nearEye=1.-smoothstep(.8,6.5,length(offset));
        offset+=nearEye*(wake+vec3(-wake.z,0.,wake.x)*curl);
        float roll=phase+2.7*t+1.73*swell+nearEye*length(wake);
        mat2 twist=turn(roll),bank=turn(1.7*t+phase*3.+curl);
        vec3 blade=vec3(position.xy,.56*position.x*position.x+.22*position.y*position.y);
        vec3 n=normalize(vec3(-1.12*position.x,-.44*position.y,1.));
        blade.yz=twist*blade.yz;
        n.yz=twist*n.yz;
        blade.xz=bank*blade.xz;
        n.xz=bank*n.xz;
        blade.xy=turn(phase+curl)*blade.xy;
        n.xy=turn(phase+curl)*n.xy;
        #ifdef SPRING
            vec3 dye=mix(vec3(1.,.24,.39),vec3(1.,.89,.94),fract(19.*seed.w));
            float size=.054;
        #else
            float hue=fract(19.*seed.w);
            vec3 dye=mix(vec3(.85,.009,.004),vec3(1.,.50,.018),hue*hue);
            float size=.113;
        #endif
        float d=length(offset);
        size=min(size*(.72+.84*fract(31.*seed.w)),.087*d/projectionMatrix[1][1]);
        vec3 light=vec3(.31,.27,.31)+lampMix*vec3(.25,.12,.025)
            +sunColor*(solarEnergy*(.22+.86*abs(dot(n,sunDir)))+1.75*backlight(offset));
        tint=vec4(dye*light*(.82+.36*uv.y),visibility(offset)*smoothstep(.75,2.55,d));
        gl_Position=projectionMatrix*viewMatrix*vec4(eye+offset+blade*size,1.);
    }`;

const petals = `
    uniform sampler2D blade;
    void main(){
        vec4 cutout=texture2D(blade,st,-.48);
        gl_FragColor=tint*cutout;
    }`;

const rain = `
    void main(){
        st=2.*uv-1.;
        vec3 velocity=vec3(.158+.053*fract(7.*seed.w),-1.,-.11-.057*fract(13.*seed.w));
        vec3 offset=wrap(span*seed.xyz+time*(8.5+4.*seed.w)*velocity);
        vec4 view=viewMatrix*vec4(eye+offset,1.);
        float d=length(offset);
        float pitch=d/projectionMatrix[1][1];
        vec3 along=mat3(viewMatrix)*velocity;
        vec2 side=vec2(-along.y,along.x)/max(.01,length(along.xy));
        float width=clamp(.0045,.0038*pitch,.0054*pitch);
        float streak=min(.12+.18*fract(23.*seed.w),.119*pitch);
        view.xyz+=along*position.y*streak;
        view.xy+=side*position.x*width;
        float glint=backlight(offset)+.74*lampMix*pow(fract(71.*seed.x),4.);
        vec3 rim=mix(sunColor,vec3(1.,.55,.18),lampMix);
        vec3 light=vec3(.47,.67,.97)*(.84-.42*lampMix)+rim*(.5*solarEnergy+1.63*glint);
        tint=vec4(light,visibility(offset)*smoothstep(.56,2.3,d)*(.15+.18*fract(19.*seed.w)));
        gl_Position=projectionMatrix*view;
    }`;

const streaks = `
    void main(){
        float coverage=max(0.,1.-abs(st.x))*max(0.,1.-st.y*st.y);
        gl_FragColor=vec4(tint.rgb,tint.a*coverage*(.84-.36*st.y));
    }`;

// The seed for this batch stores an actual impact point sampled from the
// scene. A pair of concentric rings spreads out after the initial glint.
const ripple = `
    varying float age;
    void main(){
        st=2.*uv-1.;
        age=fract(seed.w+time*(1.13+.88*seed.w));
        vec3 p=seed.xyz;
        p.xz+=st*(.084+.095*seed.w);
        vec3 offset=seed.xyz-eye;
        float glow=.75*lampMix*seed.w+.94*backlight(offset);
        vec3 light=vec3(.54,.73,.93)+glow*vec3(1.,.59,.23);
        tint=vec4(light,visibility(offset)*smoothstep(.44,1.2,length(offset)));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`;

const rings = `
    varying float age;
    void main(){
        float r=length(st), blur=max(.026,fwidth(r)*.64);
        float band=.88*sqrt(age)-r;
        float wave=1.-smoothstep(0.,blur,min(abs(band),abs(band-.16)+.025));
        float splash=exp(-46.*r*r)*(1.-smoothstep(.0,.15,age));
        float a=(.42*wave*min(1.,.086/blur)+splash)*(1.-age);
        gl_FragColor=vec4(tint.rgb,tint.a*a);
    }`;

const magic = `
    uniform float fireflies;
    varying float spark;
    void main(){
        st=2.*uv-1.;
        float phase=seed.w*6.283185;
        float t=time*(.55+.65*fract(seed.w*23.));
        vec3 p=seed.xyz*span;
        vec3 snow=vec3(.52*t+.37*sin(t+phase),-.74*t+.12*cos(phase+t),.17*t+.41*sin(phase-1.4*t));
        vec3 flight=vec3(1.42*sin(.79*t+phase),.52*sin(1.22*t+phase)+.22*sin(t*2.9),
            1.07*cos(t*.97+phase)+.37*sin(t*1.84));
        // Switch trajectories while dimmed. Mixing the paths directly
        // would sweep old snowfall back up the sky after a long visit.
        vec3 offset=wrap(p+(fireflies>.5?flight:snow));
        float a=visibility(offset)*smoothstep(.0,.48,abs(fireflies-.5));
        a*=1.-fireflies*smoothstep(.26,.31,fract(seed.w*81.));
        a*=1.-fireflies*.94*smoothstep(.65,4.3,offset.y);
        float pulse=.5+.5*sin(t*3.12+phase+.87*sin(1.3*t));
        spark=pow(pulse,6.);
        float d=length(offset), pitch=d/projectionMatrix[1][1];
        float size=mix(.018+.042*fract(seed.w*31.),.145+.165*fract(seed.w*17.),fireflies);
        size=clamp(size,(.005+.017*fireflies)*pitch,(.032+.090*fireflies)*pitch);
        vec4 view=viewMatrix*vec4(eye+offset,1.);
        view.xy+=position.xy*size;
        vec3 cold=vec3(.75,.88,1.)*(1.6+2.*backlight(offset));
        vec3 warm=mix(vec3(1.,.49,.053),vec3(.68,1.,.094),fract(seed.w*29.))*(.18+2.9*pulse*pulse);
        tint=vec4(mix(cold,warm,fireflies),a*smoothstep(.53,2.3,d));
        gl_Position=projectionMatrix*view;
    }`;

const lights = `
    uniform float fireflies;
    varying float spark;
    void main(){
        float r2=dot(st,st);
        float star=exp(-32.*min(abs(st.x),abs(st.y)))*(1.-smoothstep(.0,1.,r2));
        float ice=.78*exp(-6.*r2)+.84*spark*star;
        float glow=1.86*exp(-185.*r2)+.33*exp(-21.*r2)+.057*exp(-4.6*r2);
        gl_FragColor=vec4(tint.rgb,tint.a*mix(ice,glow,fireflies));
    }`;

// Some indoor predicates are intentionally leaf-only (e.g. the lakeside
// grove stops shedding at the shore). For covered galleries, locate the
// ceiling of each sheltered column to the nearest 25 cm. Start just above
// the waterline so that Miyajima's submerged area stays open to rain.
function shelterMask(w,name,uniforms){
    if(!w.indoor || name==='kawaguchi' || name==='sumaura') return;
    const n=80, cover=new Uint8Array(n*n);
    const map=new T.DataTexture(cover,n,n,T.RedFormat);
    const origin=new T.Vector2(Infinity,Infinity);
    uniforms.shelter={value:map};
    uniforms.origin={value:origin};
    return eye=>{
        if(Math.abs(origin.x-eye.x)<2 && Math.abs(origin.y-eye.z)<2) return;
        origin.set(Math.round(eye.x*2)/2,Math.round(eye.z*2)/2);
        for(let z=0;z<n;z++) for(let x=0;x<n;x++){
            const px=origin.x+(x+.5)*40/n-20, pz=origin.y+(z+.5)*40/n-20;
            let h=0;
            if(w.indoor(px,.25,pz)){
                for(let step=128;step;step>>=1)
                    if(w.indoor(px,(h+step)*.25,pz)) h+=step;
            }
            cover[z*n+x]=h;
        }
        map.needsUpdate=true;
    };
}

// Recycle only points crossing the edge of the rain patch. Stationary
// cameras never upload a buffer or query the terrain after the first frame.
function impacts(spec,name,seed){
    const wrap=(x,eye)=>x-36*Math.round((x-eye)/36);
    const center=new T.Vector3(Infinity,Infinity,Infinity);
    const pond=name==='rurikoin' ? -.043 : -Infinity;
    seed.setUsage(T.DynamicDrawUsage);
    for(let i=0;i<seed.count;i++) seed.setXYZ(i,36*seed.getX(i),0,36*seed.getZ(i));
    return eye=>{
        if(center.distanceToSquared(eye)<1) return;
        for(let i=0;i<seed.count;i++){
            const x=wrap(seed.getX(i),eye.x),z=wrap(seed.getZ(i),eye.z);
            if(x===seed.getX(i) && z===seed.getZ(i) && Math.abs(eye.y-center.y)<1) continue;
            const floor=Math.max(pond,spec.ground(x,z,eye.y));
            seed.setXYZ(i,x,floor+.018,z);
        }
        seed.needsUpdate=true;
        center.copy(eye);
    };
}

export function createWeather(w,spec,name,camera,mode){
    const alpine=['funakawa','kawaguchi','yoshino'].includes(name);
    const uniforms={
        time:w.clock,sunColor:w.sunColor,sunDir:w.sunDir,solarEnergy:w.sunPower,lampMix:w.lampMix,
        eye:{value:camera.position},opacity:{value:1},wake:{value:new T.Vector3()},fireflies:{value:0}
    };
    const cover=shelterMask(w,name,uniforms);
    const batches=[];
    // Weather must not advance a world's procedural seed.
    let state=47361;
    function batch(count,vertex,fragment,fold=1){
        const geometry=new T.InstancedBufferGeometry();
        const quad=new T.PlaneGeometry(1,1,fold,fold);
        geometry.index=quad.index;
        geometry.setAttribute('position',quad.attributes.position);
        geometry.setAttribute('uv',quad.attributes.uv);
        geometry.instanceCount=Math.round(count*(w.ultra?1:.56));
        const seed=new T.InstancedBufferAttribute(new Float32Array(4*geometry.instanceCount),4);
        for(let i=0;i<seed.array.length;i++)
            seed.array[i]=(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
        geometry.setAttribute('seed',seed);
        const material=new T.ShaderMaterial({
            uniforms,defines:{...(w.spring && {SPRING:1}),...(cover && {SHELTER:1})},
            transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
            blending:mode===3?T.AdditiveBlending:T.NormalBlending,
            vertexShader:field+vertex,fragmentShader:'varying vec2 st; varying vec4 tint;\n'+fragment
        });
        const mesh=new T.Mesh(geometry,material);
        mesh.frustumCulled=false;
        mesh.renderOrder=18;
        w.scene.add(mesh);
        batches.push(mesh);
        return seed;
    }
    let splash,twilight;
    if(mode===1){
        uniforms.blade={value:leaf(w.spring)};
        batch(w.spring?6150:4150,flurry,petals,2);
    }else if(mode===2){
        batch(19800,rain,streaks);
        splash=impacts(spec,name,batch(1420,ripple,rings));
    }else batch(5900,magic,lights);
    const last=camera.position.clone(),speed=new T.Vector3();
    return {
        update(dt,preset,opacity=1){
            const eye=camera.position;
            uniforms.opacity.value=opacity;
            cover?.(eye);
            splash?.(eye);
            if(mode===1){
                speed.subVectors(eye,last).multiplyScalar(.065/Math.max(dt,.001)).clampLength(0,.63);
                uniforms.wake.value.lerp(speed,1-Math.exp(-4.8*dt));
                last.copy(eye);
            }
            if(mode===3){
                const mood=spec.moods?.[preset] ?? spec.light?.[preset]?.[7];
                const target=!alpine && ['dusk','night','blue'].includes(mood)?1:0;
                const step=dt/.7;
                twilight=twilight==null?target:twilight+T.MathUtils.clamp(target-twilight,-step,step);
                uniforms.fireflies.value=twilight;
            }
        },
        dispose(){
            for(const mesh of batches){
                mesh.removeFromParent();
                mesh.geometry.dispose();
                mesh.material.dispose();
            }
            batches.length=0;
            uniforms.shelter?.value.dispose();
            if(uniforms.blade){
                const texture=uniforms.blade.value;
                texture.dispose();
                texture.image.width=texture.image.height=0;
            }
        }
    };
}
