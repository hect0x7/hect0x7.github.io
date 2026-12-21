import * as T from 'three';

const {sin,cos,PI,abs,atan2}=Math, tau=2*PI;
const {smoothstep}=T.MathUtils;

// Geometry, materials and instance buffers belong to the visit. No module
// caches, independent RAF, timers or extra image requests. Keep the planting
// RNG untouched, including when a scene builds its forest after the animals.
function batch(w,name,geo,mat,count) {
    const mesh=new T.InstancedMesh(w.trackGeometry(geo),mat,count);
    mesh.name=name;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    w.scene.add(mesh);
    return mesh;
}

// Indexed lofts: each station is a ring, proceeding towards the nose (+Z).
function sculpt() {
    const position=[],color=[],faces=[],tint=new T.Color();
    function point(x,y,z,c,shade=1) {
        tint.setHex(c).multiplyScalar(shade);
        color.push(tint.r,tint.g,tint.b);
        position.push(x,y,z);
        return position.length/3-1;
    }
    function loft(stations,paint,n=12) {
        const base=position.length/3;
        stations.forEach(([x,y,z,rx,ry],j)=>{
            for(let i=0;i<n;i++) {
                const u=sin(i*tau/n),v=cos(i*tau/n);
                point(x+u*rx,y+v*ry,z,typeof paint==='function'?paint(u,v,j):paint);
                if(!j) continue;
                const a=base+(j-1)*n+i,b=base+(j-1)*n+(i+1)%n;
                faces.push(a,a+n,b,b,a+n,b+n);
            }
        });
    }
    function finish() {
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(position,3));
        g.setAttribute('color',new T.Float32BufferAttribute(color,3));
        g.setIndex(faces);
        g.computeVertexNormals();
        return g;
    }
    return {point,loft,faces,finish,position};
}

export function soaringFlock(w,{x,y,z,rx,rz,count=5,scale=1}) {
    // Black kites over the valley. Long, fingered primaries, a shallow
    // fork in the tail and a warmer band across the secondary feathers.
    const {loft,point,faces,finish}=sculpt();
    loft([[0,0,-.225,0,0],[0,0,-.14,.042,.037],[0,0,.052,.072,.064],
        [0,.017,.14,.054,.061],[0,.044,.209,.042,.045],
        [0,.038,.244,.021,.014],[0,.026,.268,0,0]],0x43332b);
    const span=[[.045,.116,-.126,.005],[.22,.083,-.13,.032],
        [.394,.124,-.097,.022],[.515,.098,-.112,.006],[.584,.06,-.106,-.009]];
    for(const s of [-1,1]) {
        let prev;
        for(const [u,front,back,h] of span) {
            const a=point(s*u,h,front,0x493429);
            point(s*u,h+.018,.48*front+.52*back,0x70523d);
            point(s*u,h-.009,back,0x2f2727);
            if(prev!=null) for(const i of [0,1])
                faces.push(prev+i,a+i,a+i+1,prev+i,a+i+1,prev+i+1);
            prev=a;
        }
        for(let j=0;j<6;j++) {
            const v=.062-.027*j, tip=.759-.012*(j-1)**2;
            const a=point(.566*s,-.009,v,0x3c302b);
            point(.567*s,-.013,v-.041,0x3c302b);
            point(tip*s,.016,v-.014*j,0x2a2323);
            faces.push(a,a+1,a+2);
        }
        const a=point(0,0,-.142,0x463630);
        point(s*.097,.014,-.356,0x372c29);
        point(0,.008,-.304,0x372c29);
        faces.push(a,a+1,a+2);
    }
    const feathers=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    feathers.onBeforeCompile=shader=>{
        shader.uniforms.flightTime=w.clock;
        shader.vertexShader='uniform float flightTime;\n'+shader.vertexShader
            .replace('#include <begin_vertex>',`
                #include <begin_vertex>
                float id=float(gl_InstanceID), t=flightTime+2.19*id;
                float beat=10.4*t+.47*sin(1.1*t);
                float activeBeat=smoothstep(.34,.91,cos(.81*t));
                float arm=.115+activeBeat*(.56*sin(beat)-.09);
                float wrist=.05+.74*activeBeat*sin(beat-.92);
                float r=max(0.,abs(position.x)-.069);
                float a=min(r,.333), b=r-a;
                transformed.x+=sign(position.x)*(a*cos(arm)+b*cos(wrist)-r);
                transformed.y+=a*sin(arm)+b*sin(wrist);
            `);
    };
    const birds=batch(w,'Kites on the thermal',finish(),feathers,count);
    birds.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),Math.max(rx,rz)*1.28+10*scale);
    const pose=new T.Object3D();
    return t=>{
        for(let i=0;i<count;i++) {
            const a=t*(4.6+.44*sin(4*i))/Math.max(rx,rz)+.42*i+.1*sin(7*i);
            const r=.9+.16*cos(4.3*i);
            pose.position.set(x+r*rx*cos(a),y+scale*(2.4*sin(.34*t+i)+3.1*cos(5*i)),z+r*rz*sin(a));
            pose.rotation.set(.045*sin(.6*t+i),atan2(-rx*sin(a),rz*cos(a)),.21+.13*cos(2*a),'YXZ');
            pose.scale.setScalar(scale*(.94+.12*cos(19*i)));
            pose.updateMatrix();
            birds.setMatrixAt(i,pose.matrix);
        }
        birds.instanceMatrix.needsUpdate=true;
    };
}

// Cross-fading wisps in view space. The same haze texture as the sky gives
// the edges structure even when seen edge-on from the far side of the deck.
export function incenseSmoke(w,{sources,mist=false}) {
    const pos=[],uv=[],seed=[],faces=[],n=mist?12:36;
    for(const p of sources) for(let i=0;i<n;i++) {
        const k=pos.length/3;
        for(let j=0;j<4;j++) {
            pos.push(...p);
            uv.push(j===1||j===2?1:0,j>1?1:0);
            seed.push(i/n,k*.61803);
        }
        faces.push(k,k+1,k+2,k,k+2,k+3);
    }
    const g=w.trackGeometry(new T.BufferGeometry());
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('seed',new T.Float32BufferAttribute(seed,2));
    g.setIndex(faces);
    g.computeBoundingSphere();
    g.boundingSphere.radius+=mist?1:3;
    const vapor=new T.ShaderMaterial({
        uniforms:{time:w.clock,night:w.nightMix,noiseMap:w.sky.noiseMap},
        // The Otowa group mirrors X. These offsets are added in view space,
        // so their winding stays positive even under that mirrored parent.
        defines:mist?{MIST:1}:{},transparent:true,depthWrite:false,side:T.DoubleSide,
        vertexShader:`
            uniform float time;
            attribute vec2 seed;
            varying vec3 puff;
            varying vec2 drift;
            void main() {
                float id=seed.y;
                vec3 p=position;
                #ifdef MIST
                    float u=fract(seed.x+time*.69);
                    float size=.22+.61*u;
                    p+=vec3(.16*u,.33*u,0.)+vec3(cos(id),.08,sin(id))*(.06+.26*u);
                #else
                    float u=fract(seed.x+time*.186);
                    float size=.095+u*(.37+.35*u);
                    p.y+=u*2.18;
                    p.x+=.51*u*u+(.025+.105*u)*sin(12.*u-time*1.46);
                    p.z+=.15*u*sin(9.*u-time*.72);
                #endif
                vec4 mv=modelViewMatrix*vec4(p,1.);
                mv.xy+=(uv-.5)*size;
                puff=vec3(uv*2.-1.,smoothstep(0.,.046,u)*(1.-smoothstep(.24,1.,u)));
                drift=uv*.35+vec2(id+.054*time,id-.08*time);
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            uniform float night;
            uniform sampler2D noiseMap;
            varying vec3 puff;
            varying vec2 drift;
            void main() {
                vec2 noise=texture2D(noiseMap,drift).rg;
                vec2 p=puff.xy+.29*(noise-.5);
                float a=puff.z*pow(max(0.,1.-dot(p,p)),2.)*(.034+.145*noise.r);
                gl_FragColor=vec4(mix(vec3(.89,.87,.82),vec3(.29,.35,.46),night),a);
            }`
    });
    vapor.forceSinglePass=true;
    const mesh=w.mesh(g,vapor,false,false);
    mesh.name=mist?'Otowa spray mist':'Jokoro incense';
    mesh.renderOrder=3;
}

// Lay out shoals and lanterns by arc length. An open lane fades at its
// ends, a closed loop carries its tangent continuously through the seam.
function routes(paths,y,closed) {
    const list=[],bounds=new T.Box3();
    for(const {points,speed,count} of paths) {
        const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,y,z)),closed);
        const rate=speed/curve.getLength();
        for(const p of curve.points) bounds.expandByPoint(p);
        for(let i=0;i<count;i++) list.push({curve,rate,start:(i+.31)/count});
    }
    const sphere=bounds.expandByScalar(2).getBoundingSphere(new T.Sphere());
    return {list,sphere};
}

export function koiPond(w,{loops,y,scale=1}) {
    const {list,sphere}=routes(loops,y,true);
    // Cross sections in metres, from the caudal peduncle to the snout (+Z).
    const body = new T.BufferGeometry();
    const spine = [
        [-.236, .001, .002, .004], [-.222, .012, .018, .003],
        [-.193, .016, .021, .003], [-.158, .022, .028, .002],
        [-.112, .034, .043, .002], [-.063, .046, .057, .004],
        [-.022, .054, .065, .006], [ .035, .061, .071, .006],
        [ .078, .063, .070, .004], [ .115, .061, .064, .002],
        [ .150, .056, .056, .000], [ .182, .049, .046,-.002],
        [ .214, .038, .032,-.005], [ .239, .024, .018,-.007],
        [ .253, .012, .009,-.009], [ .254, .001, .001,-.009],
    ];
    const skin=[], faces=[], sides=18;
    spine.forEach(([z,rx,ry,cy],j)=>{
        for (let i=0; i<sides; i++) {
            const a=tau*i/sides;
            skin.push(rx*sin(a),cy+ry*cos(a),z);
            if (!j) continue;
            const v=(j-1)*sides+i, u=(j-1)*sides+(i+1)%sides;
            faces.push(v,v+sides,u,u,v+sides,u+sides);
        }
    });
    const nose=skin.length/3;
    skin.push(0,-.009,.2545,0,.004,-.2365);
    for (let k=0;k<sides;k++) {
        const next=(k+1)%sides;
        faces.push(k,next,nose+1,nose-sides+k,nose,nose-sides+next);
    }
    body.setAttribute('position',new T.Float32BufferAttribute(skin,3));
    body.setIndex(faces);
    body.computeVertexNormals();

    // A fan of translucent, ribbed rays. Each ring shares its root with the
    // skin's travelling wave, so the forked tail flexes with the spine.
    const fins=new T.BufferGeometry(), rays=[], tint=[], membrane=[];
    function fan(point) {
        const base=rays.length/3;
        for (let j=0;j<=4;j++) for (let k=0;k<=16;k++) {
            const r=j/4, u=k/8-1;
            rays.push(...point(r,u));
            tint.push(1,.58+.24*r,.31+.31*r,.81-.42*r+(k%2?0:.16));
            if (j && k) {
                const v=base+j*17+k;
                membrane.push(v-18,v-17,v,v-18,v,v-1);
            }
        }
    }
    fan((r,u)=>[
        .009*r*r*sin(4*u), .004+u*(.014+.053*r),
        -.212-r*(.105+.067*sin(abs(u)*2.09)),
    ]);
    fan((r,u)=>[0,.045+.022*u+.041*r*(1-.68*u*u),-.009+.089*u-.036*r]);
    for (const s of [-1,1]) {
        fan((r,u)=>[
            s*(.046+r*(.084-.029*u*u)), -.018-.014*r+.006*u*r,
            .093+.011*u-r*(.081-.042*u),
        ]);
        fan((r,u)=>[s*(.026+.037*r*(1-.31*u*u)),-.036-.009*r,-.043+.009*u-r*(.064-.022*u)]);
    }
    fins.setAttribute('position',new T.Float32BufferAttribute(rays,3));
    fins.setAttribute('color',new T.Float32BufferAttribute(tint,4));
    fins.setIndex(membrane);
    fins.computeVertexNormals();

    const scales=new T.MeshStandardMaterial({roughness:.39});
    const silk=new T.MeshLambertMaterial({
        vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide
    });
    silk.forceSinglePass=true;
    for (const material of [scales,silk]) {
        material.onBeforeCompile=shader=>{
            shader.uniforms.koiTime=w.clock;
            shader.vertexShader=`
                uniform float koiTime;
                varying vec4 vKoi;
            `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
                #include <beginnormal_vertex>
                float fishId=float(gl_InstanceID);
                vKoi=vec4(position,fishId);
                float bend=max(0.,(.12-position.z)*2.);
                float phase=koiTime*(5.+.13*fishId)+7.*fishId-3.1*bend;
                float slope=-.146*bend*(2.*sin(phase)-3.1*bend*cos(phase));
                objectNormal.z-=objectNormal.x*slope;
            `).replace('#include <begin_vertex>',`
                #include <begin_vertex>
                transformed.x+=.073*bend*bend*sin(phase);
                // Let the tail trail behind vertical turns, clear of the surface.
                transformed.y-=.58*smoothstep(.14,.37,-position.z)*position.z*
                    instanceMatrix[2].y/instanceMatrix[1].y;
                transformed.y+=.016*smoothstep(.056,.125,abs(position.x))*sin(phase+.7);
            `);
            if (material===silk) {
                shader.fragmentShader='varying vec4 vKoi;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
                    #include <color_fragment>
                    if(mod(vKoi.w,3.)>1.5) diffuseColor.rgb*=vec3(1.,.88,.28);
                `);
                return;
            }
            shader.fragmentShader='varying vec4 vKoi;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
                vec3 p=vKoi.xyz;
                float seed=vKoi.w*2.19;
                float s=p.z*42.+seed;
                float patchField=sin(s+.66*sin(p.x*56.+seed))+.52*sin(84.*p.x+1.47*s)
                    +.27*sin(115.*p.y+2.3*s)+.14*cos(199.*p.x-4.*s);
                float beni=smoothstep(-.17,.18,patchField+.27*mod(vKoi.w,2.));
                vec3 red=mix(vec3(.85,.042,.009),vec3(1.,.26,.026),.5+.5*cos(seed));
                vec3 skinTone=mix(vec3(.98,.90,.73),red,beni);
                float ink=smoothstep(.78,1.08,cos(s*1.78+seed)+.34*sin(p.x*95.))*
                    step(.5,mod(vKoi.w,3.))*smoothstep(.03,.06,.195-p.z);
                skinTone=mix(skinTone,vec3(.034,.028,.025),ink);
                // Yamabuki Ogon have an unbroken metallic gold mantle.
                float gold=step(1.5,mod(vKoi.w,3.));
                skinTone=mix(skinTone,vec3(1.,.535,.032)+.18*smoothstep(.01,.07,p.y),gold);
                float scaleSheen=cos(356.*p.z+1.5*sin(238.*p.x));
                skinTone*=.86+.13*smoothstep(-.06,.06,p.y)+.045*scaleSheen;
                float eye=length(vec2(p.z-.182,p.y-.021));
                skinTone=mix(skinTone,vec3(.87,.54,.12),1.-smoothstep(.009,.012,eye));
                skinTone=mix(skinTone,vec3(.008),1.-smoothstep(.006,.008,eye));
                diffuseColor.rgb=skinTone;
            `);
        };
    }
    const carp=batch(w,'Kohaku, Sanke and Yamabuki',body,scales,list.length);
    const fans=batch(w,'Carp fins',fins,silk,list.length);
    fans.renderOrder=-2; // Under both the profiled and garden water.
    const ripple=new T.ShaderMaterial({
        uniforms:{night:w.nightMix},transparent:true,depthWrite:false,
        vertexShader:`
            varying vec2 st;
            varying float radius;
            void main() {
                st=uv*2.-1.;
                radius=length(instanceMatrix[0].xyz);
                gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            uniform float night;
            varying vec2 st;
            varying float radius;
            void main() {
                float d=length(st), w=max(.024,fwidth(d));
                float crest=1.-smoothstep(.0,w,abs(d-.82));
                crest+=.4*(1.-smoothstep(.0,w,abs(d-.63)));
                gl_FragColor=vec4(mix(vec3(.73,.85,.8),vec3(.26,.38,.52),night),
                    crest*.34*(1.-smoothstep(.12,.56,radius))*min(1.,.043/w));
            }`
    });
    const rings=batch(w,'Carp ripples',new T.PlaneGeometry(2,2).rotateX(-PI/2),ripple,list.length);
    rings.renderOrder=2;
    carp.boundingSphere=fans.boundingSphere=rings.boundingSphere=sphere;
    const pose=new T.Object3D(),next=new T.Vector3();
    return t=>{
        let active=0;
        for(let i=0;i<list.length;i++) {
            const {curve,rate,start}=list[i];
            const phase=t*.78+i*2.4,cycle=8.3+.5*sin(i*4);
            const age=(t+cycle*i*.618034)%cycle;
            const u=(t*rate+start+.12*rate*sin(phase))%1;
            const size=scale*(.95+.14*cos(3.7*i));
            curve.getPointAt(u,pose.position);
            curve.getPointAt((u+.002)%1,next).sub(pose.position);
            const surfacing=1-smoothstep(Math.min(age,cycle-age),.06,1.54);
            pose.position.y-=size*(.217+.037*cos(phase)-.083*surfacing);
            pose.rotation.set(-.076*sin(phase)-.08*surfacing,atan2(next.x,next.z),.052*sin(phase*2),'YXZ');
            pose.scale.setScalar(size);
            pose.updateMatrix();
            carp.setMatrixAt(i,pose.matrix);
            fans.setMatrixAt(i,pose.matrix);
            if(age<2.1) {
                // Anchor the ring at the snout at contact, not the moving fish.
                const contact=t-age;
                const origin=contact*rate+start+.12*rate*sin(contact*.78+i*2.4);
                curve.getPointAt((1+origin+.23*size/curve.getLength())%1,pose.position);
                pose.position.y=y+.009;
                pose.rotation.set(0,0,0);
                pose.scale.setScalar(.048+.25*age);
                pose.updateMatrix();
                rings.setMatrixAt(active++,pose.matrix);
            }
        }
        rings.count=active;
        rings.instanceMatrix.needsUpdate=carp.instanceMatrix.needsUpdate=fans.instanceMatrix.needsUpdate=true;
    };
}

// Each boat is a single mesh. Four paper panels sit just inside the cedar
// stiles. Their candle falloff and fibres need neither point lights nor maps.
export function toroNagashi(w,{lanes,y,scale=1}) {
    const {list,sphere}=routes(lanes,y,false);
    const pos=[],faces=[],paper=[];
    function box(x,h,z,a,b,c,lit=0) {
        const k=pos.length/3;
        for(let i=0;i<8;i++) {
            pos.push(x+((i&1)-.5)*a,h+((i>>1&1)-.5)*b,z+((i>>2)-.5)*c);
            paper.push(lit);
        }
        for(const i of [0,2,1,1,2,3,4,5,6,5,7,6,0,4,2,2,4,6,1,3,5,3,7,5,
                0,1,4,1,5,4,2,6,3,3,6,7]) faces.push(i+k);
    }
    box(0,.026,0,.48,.068,.48);
    box(0,.249,0,.325,.382,.325,1);
    for(const s of [-1,1]) {
        for(const f of [-1,1]) box(.163*s,.255,.163*f,.018,.39,.018);
        for(const h of [.083,.432]) {
            box(.168*s,h,0,.016,.019,.369);
            box(0,h,.168*s,.369,.019,.016);
        }
    }
    const frame=new T.BufferGeometry();
    frame.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    frame.setAttribute('paper',new T.Float32BufferAttribute(paper,1));
    frame.setIndex(faces);
    const fade=new T.InstancedBufferAttribute(new Float32Array(list.length),1);
    fade.setUsage(T.DynamicDrawUsage);
    frame.setAttribute('fade',fade);
    const uniforms={lamps:w.lampMix,time:w.clock,noiseMap:w.sky.noiseMap};
    const shade=new T.ShaderMaterial({
        uniforms,transparent:true,
        vertexShader:`
            uniform float time,lamps;
            attribute float fade,paper;
            varying vec4 local;
            varying vec2 light;
            void main(){
                float phase=float(gl_InstanceID)*41.;
                local=vec4(position,paper);
                light=vec2(fade*lamps,lamps*(.98+.043*sin(time*6.+phase)+.026*cos(time*11.+phase)));
                gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec4 local;
            varying vec2 light;
            uniform sampler2D noiseMap;
            void main(){
                vec3 p=local.xyz;
                float u=p.x+p.z;
                vec2 grain=texture2D(noiseMap,vec2(u,p.y)*vec2(1.6,3.8)).rg;
                vec3 cedar=vec3(.114,.036,.009)*(.62+.81*grain.r);
                vec3 q=p-vec3(0.,.19,0.);
                float heart=exp(-38.*max(0.,dot(q,q)-.0264));
                vec3 washi=(vec3(1.64,.34,.038)+vec3(3.72,1.82,.45)*heart)
                    *(.83+.34*grain.y)*light.y;
                // An inked plum blossom on alternate panels. Fade the print
                // before its individual petals become subpixel flecks.
                vec2 seal=vec2(p.x,p.y-.256);
                float pixel=max(.0001,fwidth(seal.y));
                if(local.w>.5 && abs(p.z)>.162 && pixel<.018) {
                    float a=atan(seal.x,seal.y+.00001);
                    float d=length(seal);
                    float petal=d*(1.16-.21*cos(5.*a));
                    float dye=(1.-smoothstep(.063-pixel,.063+pixel,petal))*smoothstep(.009,.018,d);
                    washi*=1.-dye*vec3(.71,.87,.86)*(1.-smoothstep(.006,.018,pixel));
                }
                gl_FragColor=vec4(mix(cedar,washi,local.w),light.x);
            }`
    });
    const boats=batch(w,'Toro nagashi • washi and cedar',frame,shade,list.length);
    const pool=new T.PlaneGeometry(2.5,2.5).rotateX(-PI/2);
    pool.setAttribute('fade',fade);
    const radiance=new T.ShaderMaterial({
        uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
        vertexShader:`
            uniform float lamps;
            attribute float fade;
            varying vec3 glow;
            varying vec2 surface;
            void main(){
                vec4 p=instanceMatrix*vec4(position,1.);
                glow=vec3(uv*2.-1.,fade*lamps);
                surface=p.xz;
                gl_Position=projectionMatrix*modelViewMatrix*p;
            }`,
        fragmentShader:`
            uniform sampler2D noiseMap;
            uniform float time;
            varying vec3 glow;
            varying vec2 surface;
            void main(){
                vec2 wave=texture2D(noiseMap,surface*vec2(.46,2.6)+time*vec2(.032,-.18)).rg;
                vec2 p=glow.xy+.18*(wave-.5);
                float r=dot(p,p);
                float wash=(exp(-7.*r)+.37*exp(-36.*r))*(.12+.87*wave.r*wave.g);
                gl_FragColor=vec4(1.,.306,.044,wash*glow.z);
            }`
    });
    const glints=batch(w,'Torchlight on water',pool,radiance,list.length);
    boats.boundingSphere=glints.boundingSphere=sphere;
    boats.renderOrder=3;
    glints.renderOrder=2;
    const pose=new T.Object3D();
    return t=>{
        boats.visible=glints.visible=w.lampMix.value>.001;
        if(!boats.visible) return;
        pose.scale.setScalar(scale);
        for(let i=0;i<list.length;i++) {
            const {curve,rate,start}=list[i];
            const u=(start+rate*t+.017*sin(3.8*i))%1;
            const phase=t*1.83+i*5.3;
            curve.getPointAt(u,pose.position);
            fade.setX(i,smoothstep(Math.min(u,1-u),0,.043));
            pose.position.y=y+.012;
            pose.rotation.set(0,0,0);
            pose.updateMatrix();
            glints.setMatrixAt(i,pose.matrix);
            pose.position.y=y+.009*sin(phase);
            pose.rotation.set(.035*sin(phase),i*2.4+.32*sin(.34*t+i),.027*cos(phase*1.31));
            pose.updateMatrix();
            boats.setMatrixAt(i,pose.matrix);
        }
        fade.needsUpdate=boats.instanceMatrix.needsUpdate=glints.instanceMatrix.needsUpdate=true;
    };
}

// Sections through the leg, neck or antler, perpendicular to its centre
// line. Preserve the frame along the length so the hocks can turn sharply.
function sweep(model,path,paint,n=10) {
    const a=new T.Vector3(),b=new T.Vector3(),u=new T.Vector3(1,0,0),v=new T.Vector3();
    const base=model.position.length/3;
    for(let j=0;j<path.length;j++) {
        const [x,y,z,rx,ry=rx]=path[j];
        const axis=a.fromArray(path[Math.min(path.length-1,j+1)])
            .sub(b.fromArray(path[Math.max(j-1,0)])).normalize();
        v.crossVectors(axis,u).normalize();
        u.crossVectors(v,axis);
        for(let i=0;i<n;i++) {
            const c=cos(i*tau/n),s=sin(i*tau/n);
            b.set(x,y,z).addScaledVector(u,s*rx).addScaledVector(v,c*ry);
            model.point(b.x,b.y,b.z,typeof paint==='function'?paint(j,c,s):paint);
            if(!j) continue;
            const k=base+(j-1)*n+i,l=base+(j-1)*n+(i+1)%n;
            model.faces.push(k,k+n,l,l,k+n,l+n);
        }
    }
}

function sikaBody() {
    const m=sculpt();
    m.loft([
        [0,.749,-.569,0,0],[0,.746,-.54,.088,.104],[0,.748,-.466,.15,.169],
        [0,.757,-.363,.177,.19],[0,.739,-.21,.168,.18],[0,.715,-.076,.163,.189],
        [0,.699,.075,.178,.206],[0,.704,.215,.175,.214],[0,.717,.329,.142,.19],
        [0,.722,.406,.086,.142],[0,.74,.448,0,0]
    ],(u,v,j)=>{
        if(j<=1 || (j===2 && v>-.48 && v<.46)) return 0xf3ddbc;
        if(v>.95) return 0x693921;
        if(v<-.66) return 0xedd1aa;
        return v<-.4?0xb77b49:0xab5b2a;
    },22);
    const mantle=m.position.length/3;
    sweep(m,[[0,.88,-.464,.048],[0,.861,-.548,.053],[0,.78,-.601,.038],[0,.73,-.59,0]],
        (j,c)=>c>0?0x64331e:0xf7e2cc);
    for(const s of [-1,1]) {
        const x=s*.105,f=.269+s*.048,h=-.345-s*.065;
        const leg=(j,c)=>j<3?0xad5e2c:c>.47?0xc59563:j>6?0x674431:0xa96b41;
        // Slim cannons, a forward knee and the rearward set of the hock.
        sweep(m,[[x*.7,.82,f-.03,0],[x,.695,f,.065,.092],[x,.56,f-.015,.058,.069],
            [x,.407,f,.039,.042],[x,.33,f+.015,.034,.039],[x,.275,f+.008,.028,.027],
            [x,.13,f-.011,.019,.025],[x,.094,f-.014,.027],[x,.044,f+.009,.021]],leg);
        sweep(m,[[x*.7,.843,h,0],[x,.739,h,.073,.115],[x,.598,h+.037,.083,.125],
            [x,.471,h+.08,.05,.07],[x,.367,h-.022,.039,.052],[x,.305,h-.067,.03,.042],
            [x,.129,h-.064,.019,.024],[x,.089,h-.066,.026],[x,.043,h-.047,.02]],leg);
        for(const z of [f+.009,h-.047]) {
            // The pastern slopes forward but the sole rests flat on the sand.
            const start=m.position.length;
            sweep(m,[[x,.066,z,.023],[x,.035,z,.031,.041],[x,0,z,.034,.055],
                [x,-.001,z,0]],0x362923);
            for(let k=start;k<m.position.length;k+=3) {
                const h=m.position[k+1]=Math.max(0,m.position[k+1]);
                m.position[k+2]+=.016-.36*h;
            }
        }
    }
    const g=m.finish();
    const mask=new Float32Array(m.position.length/3);
    mask.fill(1,0,mantle);
    g.setAttribute('mantle',new T.Float32BufferAttribute(mask,1));
    return g;
}

function sikaHead(stag) {
    const m=sculpt();
    m.loft([[0,0,-.092,0,0],[0,.003,-.045,.083,.102],[0,0,.036,.091,.112],
        [0,-.018,.097,.078,.096],[0,-.042,.139,.06,.066],
        [0,-.071,.206,.047,.052],[0,-.082,.235,.041,.039],[0,-.083,.251,0,0]],
        (u,v,j)=>v<-.56?0xeed4af:j>4?0x946241:v>.6?0x89411e:0xbc7c4b,18);
    m.loft([[0,-.07,.209,0,0],[0,-.069,.23,.041,.033],
        [0,-.071,.25,.038,.027],[0,-.073,.259,0,0]],0x271e19);
    for(const s of [-1,1]) {
        const eye=s*.077;
        m.loft([[eye,.015,.055,0,0],[eye,.016,.070,.013,.014],[eye,.017,.082,.016,.017],[eye,.018,.095,.012,.013],[eye,.018,.108,0,0]],0x251810);
        m.loft([[s*.091,.022,.081,0,0],[s*.091,.023,.088,.003,.004],[s*.091,.024,.091,0,0]],0xffefc7,6);
        if(!stag) continue;
        const horn=path=>sweep(m,path.map(([x,y,z,r])=>[x*s,y,z,r]),
            j=>j===path.length-1?0xe6cda1:0x815334,8);
        horn([[.053,.063,-.007,.028],[.061,.142,.008,.024],[.106,.246,-.054,.021],
            [.157,.331,-.147,.018],[.191,.42,-.191,.013],[.177,.536,-.219,0]]);
        horn([[.064,.14,.002,.019],[.091,.196,.057,.013],[.082,.28,.102,0]]);
        horn([[.118,.274,-.082,.017],[.139,.329,-.035,.012],[.132,.425,.017,0]]);
        horn([[.175,.381,-.171,.014],[.219,.459,-.131,.01],[.235,.493,-.083,0]]);
    }
    return m.finish();
}

export function sacredDeer(w,{herd}) {
    const neck=sculpt(),ear=sculpt();
    sweep(neck,[[0,-.045,-.049,.063,.068],[0,.024,.019,.121,.133],
        [0,.157,.091,.119,.143],[0,.303,.192,.092,.112],[0,.453,.258,.074,.092],
        [0,.509,.273,.05,.059]],(j,c)=>c<-.5?(j>2?0xeac79f:0xad744d):c>.7?0x743e23:0xad602f,16);
    sweep(ear,[[0,0,0,.019],[0,.062,0,.046,.022],[0,.112,.006,.038,.019],
        [0,.157,.012,.018,.01],[0,.177,.014,0]],(j,c)=>c<-.38?0xf2d2b1:0x70371d);
    // Soft sidelight from the stone lanterns and a little broken sheen on
    // the guard hairs. Sample in animal space so the grain follows the hide.
    function hair(shader) {
        shader.uniforms.quayLight=w.lampMix;
        shader.uniforms.hairGrain=w.sky.noiseMap;
        shader.vertexShader='varying vec3 hideLocal;\n'+shader.vertexShader
            .replace('#include <project_vertex>','hideLocal=position;\n#include <project_vertex>');
        shader.fragmentShader='varying vec3 hideLocal; uniform float quayLight; uniform sampler2D hairGrain;\n'
            +shader.fragmentShader.replace('#include <opaque_fragment>',`
                vec2 fibre=vec2(hideLocal.z+.58*hideLocal.x,hideLocal.y+.19*hideLocal.z);
                float hair=texture2D(hairGrain,fibre*vec2(1.45,.39)).r;
                float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
                vec3 n=normal*mat3(viewMatrix);
                float side=max(0.,dot(n,vec3(.53,.45,-.72)));
                outgoingLight+=quayLight*(.18+.32*side)*diffuseColor.rgb*vec3(1.,.624,.331);
                outgoingLight*=.855+.29*hair;
                outgoingLight+=rim*(.34+.66*side)*vec3(.081,.048,.026)*(.45+quayLight);
                #include <opaque_fragment>
            `);
    }
    const coat=new T.MeshLambertMaterial({vertexColors:true});
    coat.onBeforeCompile=shader=>{
        hair(shader);
        shader.vertexShader='attribute float mantle; varying vec4 hidePoint;\n'+shader.vertexShader
            .replace('#include <begin_vertex>',`
                #include <begin_vertex>
                hidePoint=vec4(position,mantle);
            `);
        shader.fragmentShader='varying vec4 hidePoint;\n'+shader.fragmentShader
            .replace('#include <color_fragment>',`
                #include <color_fragment>
                vec3 p=hidePoint.xyz;
                float flank=hidePoint.w*smoothstep(.086,.141,abs(p.x))
                    *smoothstep(.65,.78,p.y)*(1.-smoothstep(.19,.32,p.z));
                vec2 st=vec2(p.z*10.8,p.y*14.1+.49*sin(8.*p.z));
                st.x+=.5*floor(st.y);
                vec2 id=floor(st);
                vec2 center=.5+.21*sin(mat2(34.,73.,17.,9.)*id);
                float d=length((fract(st)-center)*vec2(1.,.87));
                float ivory=1.-smoothstep(.095,.192,d);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.84,.65),flank*ivory*.88);
            `);
    };
    const fur=new T.MeshLambertMaterial({vertexColors:true});
    fur.onBeforeCompile=hair;
    const body=sikaBody(),ears=ear.finish(),throat=neck.finish();
    const heads=new Map();
    const shadow=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        vertexShader:`
            varying vec2 st;
            void main(){
                st=uv*2.-1.;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            void main(){
                vec2 feet=(abs(st)-vec2(.24,.39))*vec2(6.,9.);
                gl_FragColor=vec4(.012,.006,.003,.48*exp(-dot(st,st)*3.8)+.38*exp(-dot(feet,feet)));
            }`
    });
    const plane=new T.PlaneGeometry(.96,1.77).rotateX(-PI/2);
    function part(parent,g,mat=fur) {
        const mesh=w.mesh(g,mat,false,mat!==shadow);
        parent.add(mesh);
        return mesh;
    }
    const deer=herd.map(({x,y,z,yaw,scale,stag,grazing})=>{
        const root=w.mesh(body,coat,false,true);
        root.name=stag?'Sika stag':'Sika doe';
        root.position.set(x,y,z);
        root.rotation.y=yaw;
        root.scale.setScalar(scale);
        part(root,plane,shadow).position.y=.009;
        const base=part(root,throat);
        base.position.set(0,.762,.307);
        if(!heads.has(stag)) heads.set(stag,sikaHead(stag));
        const head=part(base,heads.get(stag));
        head.position.set(0,.471,.272);
        const pair=[-1,1].map(s=>{
            const ear=part(head,ears);
            ear.position.set(s*.061,.052,-.029);
            ear.rotation.z=-s*.89;
            return ear;
        });
        return {grazing,base,head,pair};
    });
    return time=>{
        for(let i=0;i<deer.length;i++) {
            const {grazing,base,head,pair}=deer[i], t=time+i*6.17;
            const dip=grazing?smoothstep(cos(.35*time),-.79,.12):0;
            base.rotation.x=(1-dip)*(.058+.063*sin(.68*t))+dip*(2.156+.016*sin(3.69*t));
            head.rotation.x=-.019+.069*sin(.79*t)-dip*1.47;
            head.rotation.y=.26*sin(.63*t)+.11*cos(.31*t);
            for(let j=0;j<2;j++) {
                const a=t+4.36*j;
                pair[j].rotation.x=-.25+.12*sin(a)+.47*Math.pow(Math.max(0,cos(1.72*a)),12);
            }
        }
    };
}
