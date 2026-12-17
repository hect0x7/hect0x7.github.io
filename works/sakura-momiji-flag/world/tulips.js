import * as T from 'three';

const { sin, cos, PI, abs, min, max, floor } = Math;

// Keep the same reflected rose in the shadows of both cutout and sculpted
// flowers. Yellow petals retain more green than the red tulips at twilight.
export const petalLight=`
    uniform float duskMix,nightMix;
    vec3 petalLight(vec3 radiance,vec3 dye,float edge){
        vec3 gold=vec3(1.,.59,.19)*dye.r;
        vec3 rose=vec3(.19*dye.r,.137*dye.g,.074*dye.r+.15*dye.b);
        radiance+=gold*(.032+.19*edge)*duskMix;
        return mix(radiance,radiance*vec3(.69,.58,.76)+rose*(.38+.86*edge),
            smoothstep(.2,.65,nightMix));
    }`;

// Seed heads, four-petal florets and lanceolate leaves. Encode blossom
// intensity in red, leaf intensity in green and glints in blue. The same
// flower pigments are used by the small sprays and by the open 3D cups.
function nursery(r) {
    const canvas=document.createElement('canvas');
    canvas.width=1024;
    canvas.height=512;
    const ctx=canvas.getContext('2d');
    function ellipse(x,y,a,b,angle,color) {
        ctx.fillStyle=color;
        ctx.beginPath();
        ctx.ellipse(x,y,a,b,angle,0,2*PI);
        ctx.fill();
    }
    for(let i=0;i<4;i++) {
        const rape=i<2;
        ctx.save();
        ctx.translate(128+i*256,512);
        ctx.scale(1,-1);
        ctx.strokeStyle='#009100';
        ctx.lineWidth=rape?4:8;
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.lineTo(0,rape?475:418);
        ctx.stroke();
        for(let j=0;j<(rape?13:6);j++) {
            const a=(j%2?1:-1)*(47+66*r()),up=rape?46+r()*96:114+r()*195,y=j*(rape?19:20);
            ctx.fillStyle='rgb(0,'+floor(86+r()*139)+',0)';
            ctx.beginPath();
            ctx.moveTo(0,y);
            ctx.bezierCurveTo(a*.43,y+65,a*.46,y+up,a,y+up);
            ctx.bezierCurveTo(a*.66,y+up*.75,a,y+up*.41,0,y);
            ctx.fill();
        }
        if(rape) {
            for(let branch=0;branch<10;branch++) {
                const x=branch===9?0:(branch%2?1:-1)*(29+r()*70);
                const y=branch===9?482:238+r()*217;
                ctx.lineWidth=2.6;
                ctx.beginPath();
                ctx.moveTo(0,y-168);
                ctx.quadraticCurveTo(x,y-117,x,y);
                ctx.stroke();
                for(let f=0;f<30;f++) {
                    const d=r()*80,dx=x+(r()-.5)*(19+d*.49),dy=y-d;
                    const a=r()*6,s=2+r()*3.5,tone=floor(70+177*r());
                    const color='rgb('+tone+',0,0)';
                    for(let p=0;p<4;p++) {
                        const b=a+p*PI*.5;
                        ellipse(dx+s*cos(b),dy+s*sin(b),s,s*.77,b,color);
                    }
                    ellipse(dx,dy,s*.52,s*.55,0,'#780000');
                }
            }
        } else {
            ellipse(0,439,40,62,0,'#940000');
            for(const side of [-1,1]) {
                ellipse(17*side,457,24,49,side*.12,side===1?'#b50000':'#ea0005');
                ellipse(31*side,449,4,32,-side*.16,'#f80008');
            }
            ellipse(0,434,30,51,0,'#d00002');
            ellipse(-9,460,16,26,0,'#ea0003');
        }
        ctx.restore();
    }
    const map=new T.CanvasTexture(canvas);
    map.premultiplyAlpha=true;
    return map;
}

// One indexed plant per species. Near tulips carry six overlapping petals,
// a hollow, a pistil, two whorls of leaves and a tapering, rooted stem.
function specimen(rape) {
    const pos=[],pigment=[],index=[];
    function strip(n,m,point) {
        const base=pos.length/3;
        for(let j=0;j<=n;j++) for(let i=0;i<=m;i++) {
            const [x,y,z,p,l,g=0]=point(j/n,i/m);
            pos.push(x,y,z);
            pigment.push(p,l,g);
            const k=base+j*(m+1)+i;
            if(i&&j) index.push(k-m-2,k-1,k,k-m-2,k,k-m-1);
        }
    }
    strip(1,5,(t,f)=>{
        const a=f*2*PI,d=.006-t*.002;
        return [cos(a)*d,t*(rape?.91:.81),sin(a)*d,0,.31+t*.4+.1*cos(a)];
    });
    for(let i=0;i<5;i++) {
        const a=i*2.4,len=.61-.058*i;
        strip(4,2,(t,f)=>{
            const u=(f-.5)*.09*sin(PI*t),d=.003+t*(.26-i*.023);
            return [d*cos(a)-u*sin(a),.044*i+len*sin(t*1.78)-abs(u)*.52,d*sin(a)+u*cos(a),
                0,.21+.43*t+.15*f+.09*sin(i)];
        });
    }
    if(rape) {
        for(let i=0;i<7;i++) {
            const a=i*2.4, h=.99-.052*i, reach=.028+i*.026;
            strip(1,3,(t,f)=>{
                const d=t*reach,b=f*2*PI;
                return [d*cos(a)+.003*cos(b),h-.32+t*.32,d*sin(a)+.003*sin(b),0,.74];
            });
            for(let j=0;j<13;j++) {
                const angle=j*2.4, dist=reach*(1-j*.009/.32);
                const x=dist*cos(a),z=dist*sin(a),y=h-.009*j;
                const dx=.016*sin(angle),dz=.016*cos(angle);
                strip(1,1,(t,f)=>[x+t*dx+.002*f,y+.013*t,z+t*dz+.002*f,0,.91]);
                strip(1,8,(t,f)=>{
                    const b=f*2*PI, radius=t*(.014+.007*cos(4*b));
                    return [x+dx+radius*cos(b),y+.013+t*(.006+.009*sin(b+angle)),z+dz+radius*sin(b),
                        .43+.41*t+.16*cos(b),0];
                });
            }
        }
    } else {
        for(let i=0;i<6;i++) {
            const a=i*PI/3;
            strip(4,4,(t,f)=>{
                const b=a+(f-.5)*(1.58-.31*t);
                const d=.004+.071*sin(2.24*t)+.021*t*t*(i%2)-.064*(f-.5)**2*t;
                const y=.774+.207*t-.12*(f-.5)**2*t+.013*sin(7*i)*t;
                const glow=.28+.48*t+.23*sin(PI*f)+.18*cos(b);
                return [cos(b)*d,y,sin(b)*d,glow,0,.016*t*t];
            });
        }
        strip(1,5,(t,f)=>[.008*cos(f*2*PI),.78+t*.132,.008*sin(f*2*PI),0,.24+t*.64]);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('pigment',new T.Float32BufferAttribute(pigment,3));
    g.setIndex(index);
    return g;
}

function flowers(w,map,near) {
    return new T.ShaderMaterial({
        side:T.DoubleSide,
        defines:near?{SCULPTED:1}:{},
        uniforms:{atlas:{value:map},time:w.clock,sunColor:w.sunColor,sunDir:w.sunDir,
            duskMix:w.duskMix,nightMix:w.nightMix},
        vertexShader:`
            ${petalLight}
            attribute vec4 root;
            attribute vec4 dye;
            uniform float time;
            uniform vec3 sunColor,sunDir;
            varying vec3 tint,leaf;
            #ifdef SCULPTED
                attribute vec3 pigment;
                varying vec3 ink;
            #else
                varying vec2 st;
            #endif
            void main(){
                vec3 delta=cameraPosition-root.xyz;
                float range=length(delta);
                float phase=dye.w;
                bool rape=root.w>.78;
                float threshold=(rape?3.4:6.5)+2.*fract(phase*7.9);
                #ifdef SCULPTED
                    if(range>threshold) { gl_Position=vec4(2.,2.,2.,1.);return; }
                    float h=position.y;
                    vec3 plant=position;
                    plant.xz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*position.xz;
                    ink=pigment;
                #else
                    if(range<=threshold) { gl_Position=vec4(2.,2.,2.,1.);return; }
                    float h=uv.y;
                    vec3 axis=normalize(vec3(delta.z+.0001,0.,-delta.x));
                    float farBed=smoothstep(42.,146.,range)*smoothstep(.05,.26,abs(delta.y/range));
                    vec3 plant=axis*(uv.x-.5)*(rape?.53:.48+.18*farBed)+vec3(0.,h,0.);
                    // Preserve the crown footprint even directly overhead.
                    vec3 back=vec3(-axis.z,0.,axis.x);
                    plant-=back*(h-.81)*.74*smoothstep(.28,.97,abs(delta.y/range));
                    st=vec2((uv.x+(rape?0.:2.)+mod(floor(phase*4.),2.))*.25,h);
                    if(!rape) st.y+=.13*farBed*(1.-h);
                #endif
                float wind=sin(dot(root.xz,vec2(.76,.43))+time*1.62+phase*.31);
                plant.xz+=h*h*vec2(.091*sin(phase)+wind*.045,.061*cos(phase)+wind*.029);
                vec3 p=root.xyz+plant*root.w;
                float key=(.86+.19*sin(phase*7.))*(.28+.87*sunDir.y);
                vec3 light=(.76*sunColor+vec3(.24,.24,.25))*key;
                tint=petalLight(dye.rgb*light,dye.rgb,h*h);
                leaf=(rape?vec3(.293,.403,.008):vec3(.076,.215,.039))*light*(.43+.77*h);
                leaf*=1.-.66*nightMix;
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            varying vec3 tint,leaf;
            #ifdef SCULPTED
                varying vec3 ink;
            #else
                varying vec2 st;
            #endif
            void main(){
                #ifndef SCULPTED
                    vec4 texel=texture2D(atlas,st,-.52);
                    if(texel.a<.222) discard;
                    vec3 ink=texel.rgb/texel.a;
                #endif
                gl_FragColor=vec4(tint*ink.r+leaf*ink.g+ink.b,1.);
            }`
    });
}

export function flowerBeds(w,y) {
    const atlas=nursery(w.rng),r=w.rng;
    const flat=flowers(w,atlas,false),solid=flowers(w,atlas,true);
    const models=[specimen(false),specimen(true)];
    const quad=new T.PlaneGeometry(1,1);
    const colors=[[.97,.026,.016],[1.4,.74,.04],[1.18,.182,.25],[1.24,1.1,.93],[1.1,.88,.029]];
    const tiles=new Map();
    for(let j=0;j<143;j++) {
        const z=10.72+j*.218;
        if(abs(z-20.6)<.88) continue;
        for(let i=0;i<1140;i++) {
            const x=-121+i*.198;
            if(abs(x+56)<1.29 || abs(x-6)<.92 || abs(x-58)<.92) continue;
            const edge=min(35,max(24,30+.86*(x+49)))+.14*sin(x);
            const rape=z>edge;
            const block=x<-56?1:x<6?0:x<58?2:3;
            const band=floor((z-10.7)/3.14);
            const color=rape?4:([0,1,0,0,0,2,3,0,1][band+block]??block)%4;
            const key=[floor(x/12),floor(z/8),+rape].join('/');
            if(!tiles.has(key)) tiles.set(key,{roots:[],dyes:[],rape});
            const {roots,dyes}=tiles.get(key);
            const size=rape?.815+.43*r():.47+.211*r();
            roots.push(x+(r()-.5)*.14,y-.027,z+(r()-.5)*.143,size);
            // The same cultivar opens unevenly along a drill. Bake patches
            // of newer and spent flowers into both near and far instances.
            const bloom=sin(.37*x+.22*z)+.56*cos(.86*x-.39*z)+.39*sin(1.8*z+.13*x);
            const [red,g,b]=colors[color],lum=(.5+r()*.58)*(.91+.126*bloom);
            dyes.push(red*lum,g*lum*(1+.088*bloom),b*lum,2*PI*r());
        }
    }
    // Compact the detailed pass to the actual circle of visible roots.
    // Even inside the field the GPU sees only a few thousand solid plants.
    const close=models.map(source=>{
        const g=new T.InstancedBufferGeometry();
        g.index=source.index;
        for(const [name,attr] of Object.entries(source.attributes)) g.setAttribute(name,attr);
        for(const key of ['root','dye']) {
            const attr=new T.InstancedBufferAttribute(new Float32Array(8192*4),4);
            g.setAttribute(key,attr.setUsage(T.DynamicDrawUsage));
        }
        const mesh=w.mesh(g,solid,false,false);
        mesh.frustumCulled=false;
        mesh.layers.set(1);
        return g;
    });
    const batches=[];
    for(const {roots,dyes,rape} of tiles.values()) {
        const root=new T.InstancedBufferAttribute(new Float32Array(roots),4);
        const dye=new T.InstancedBufferAttribute(new Float32Array(dyes),4);
        const bounds=new T.Box3();
        const p=new T.Vector3();
        for(let i=0;i<roots.length;i+=4) bounds.expandByPoint(p.fromArray(roots,i));
        bounds.expandByScalar(1.35);
        const g=new T.InstancedBufferGeometry();
        g.index=quad.index;
        g.setAttribute('position',quad.attributes.position);
        g.setAttribute('uv',quad.attributes.uv);
        g.setAttribute('root',root);
        g.setAttribute('dye',dye);
        g.instanceCount=root.count;
        g.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
        const mesh=w.mesh(g,flat,false,false);
        mesh.renderOrder=2;
        // The banks screen these low stems from the river mirror.
        mesh.layers.set(1);
        batches.push({mesh,root,dye,bounds,model:close[+rape]});
    }
    const prev=new T.Matrix4().makeScale(0,0,0),vp=new T.Matrix4(),frustum=new T.Frustum();
    const point=new T.Vector3(),plant=new T.Box3();
    return camera=>{
        camera.layers.enable(1);
        const eye=camera.position;
        vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        if(prev.equals(vp)) return;
        prev.copy(vp);
        frustum.setFromProjectionMatrix(vp);
        for(const g of close) g.instanceCount=0;
        for(const {mesh,root,dye,bounds,model} of batches) {
            mesh.visible=frustum.intersectsBox(bounds);
            if(!mesh.visible || bounds.distanceToPoint(eye)>10.2) continue;
            for(let i=0;i<root.count;i++) {
                point.fromBufferAttribute(root,i);
                const phase=dye.getW(i)*7.9;
                const limit=(root.getW(i)>.78?3.6:6.7)+2*(phase-floor(phase));
                if(eye.distanceToSquared(point)>limit*limit) continue;
                // Enclose the full stem, flowers and wind displacement.
                // From the bank, the closest rows are below the frame.
                const size=root.getW(i),reach=.47*size;
                plant.min.set(point.x-reach,point.y-.02,point.z-reach);
                plant.max.set(point.x+reach,point.y+1.06*size,point.z+reach);
                if(!frustum.intersectsBox(plant)) continue;
                const n=model.instanceCount++;
                model.attributes.root.copyAt(n,root,i);
                model.attributes.dye.copyAt(n,dye,i);
            }
        }
        for(const g of close) {
            if(!g.instanceCount) continue;
            g.attributes.root.needsUpdate=true;
            g.attributes.dye.needsUpdate=true;
        }
    };
}
