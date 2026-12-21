import * as T from 'three';
import { loadSurfaceTexture, sceneAssetUrl } from './glb-assets.js?v=110';
import { trees, templates, lamps, sprouts, iris, azalea, limbs, blades } from './toji-grove.js?v=110';

const {sin,cos,PI,abs,max,min,floor,sqrt} = Math;
const V=T.Vector3;
const {smoothstep}=T.MathUtils;
const tau=PI*2;
const Y=new V(0,1,0);

// Project the frozen spot rig onto tree splines and leaf clusters once, before
// drawing. The three broader fills replace diffuse bounce lost without GI.
// Store irradiance separately from the daylight and pigment terms.
const rig=[...lamps,
    [-1.46,3.34,84.12,-.54,.35,-.76,214,.57],
    [-3.4,3.78,80.62,-.16,.87,-.46,190,.48],
    [11.4,1.67,59.3,.62,.61,.5,293,.35],
];
function projector(x,z,radius) {
    const spots=rig.filter(l=>(l[0]-x)**2+(l[2]-z)**2<(radius+10)**2);
    return p=>{
        let value=0;
        for(let i=0;i<spots.length;i++) {
            const l=spots[i], x=p.x-l[0], y=p.y-l[1], z=p.z-l[2];
            const d2=x*x+y*y+z*z;
            if(d2>=100) continue;
            const mu=(l[3]*x+l[4]*y+l[5]*z)/sqrt(d2+.001);
            if(mu<=l[7]) continue;
            const falloff=smoothstep(mu,l[7],.12*l[7]+.88);
            value+=falloff*l[6]*(1/(d2+.73)-.0099);
        }
        return .021*value/(1+.004*value);
    };
}

function materials(w) {
    const map=loadSurfaceTexture(sceneAssetUrl('11_toji','toji-acer.webp'),w);
    map.premultiplyAlpha=true;
    const leaf=new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.329});
    const bark=w.mat('bark',0xffffff,1,1,'toji');
    bark.normalScale.setScalar(1.08);
    bark.roughness=.91;
    for(const m of [leaf,bark]) {
        const foliage=m===leaf;
        m.name=foliage?'Acer and waterside planting':'Sapwood';
        m.customProgramCacheKey=()=>m.name;
        m.onBeforeCompile=shader=>{
            Object.assign(shader.uniforms,{sunDir:w.sunDir,sunTint:w.sunColor,
                duskMix:w.duskMix,washMix:w.washMix,time:w.clock});
            shader.vertexShader=`
                attribute vec4 tone;
                attribute vec3 incident;
                uniform vec3 sunDir, sunTint;
                uniform float duskMix,washMix,time;
                varying vec3 radiance; varying float viewCover;
            `+shader.vertexShader.replace('#include <begin_vertex>',`
                vec3 transformed=position;
                float mu=dot(normal,sunDir);
                viewCover=abs(dot(normalize(cameraPosition-position),normal));
                float lux=incident.y;
                vec3 dayLight=vec3(.34,.37,.46)+sunTint*max(0.,mu);
                vec3 blueHour=vec3(.038,.042,.064);
                vec3 flood=vec3(1.,.56,.22);
                ${foliage ? `
                    float phase=dot(position,vec3(.82,.51,-.49))+time*1.27;
                    float gust=sin(phase)+.45*sin(2.31*phase+time*.21);
                    transformed.xz+=incident.z*vec2(gust,.46*cos(phase*1.6));
                    float forward=max(0.,dot(normalize(position-cameraPosition),sunDir));
                    dayLight=vec3(.20,.25,.35)+sunTint*(.08+.49*abs(mu)+.53*forward*forward);
                    // Amber transmission is strongest through the exposed
                    // tips of the canopy, facing into the low western sun.
                    float tips=smoothstep(.24,1.1,incident.x);
                    dayLight+=vec3(1.,.47,.082)*duskMix*forward*forward*(.12+.77*tips);
                    flood=vec3(1.,.72,.28);
                ` : '' }
                radiance=tone.rgb*mix(dayLight*incident.x,blueHour*incident.x+flood*lux,washMix);
                radiance.g+=tone.a*washMix*lux*lux*.028;
            `);
            shader.fragmentShader='varying vec3 radiance; varying float viewCover;\n'+shader.fragmentShader.replace(
                '#include <map_fragment>',foliage?`
                    vec4 texel=texture2D(map,vMapUv,-.26);
                    if(texel.a*smoothstep(.14,.48,viewCover)<alphaTest) discard;
                    // Recover colour in premultiplied mip levels. Softly thin
                    // the nearest oversize leaves while crossing the canopy.
                    float depth=1./gl_FragCoord.w;
                    if(depth<.45 && smoothstep(.13,.45,depth)<fract(52.982*
                        fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;
                    vec3 tissue=texel.rgb/texel.a;
                    tissue*=.36+1.23*tissue.r;
                    diffuseColor.rgb=radiance*tissue*vec3(1.88,2.08,2.34);
                `:`
                    vec3 grain=texture2D(map,vMapUv).rgb;
                    diffuseColor.rgb=radiance*(grain*3.4+.12);
                `);
            if(!foliage) shader.fragmentShader=shader.fragmentShader.replace(
                '#include <opaque_fragment>',`
                    // The baked spotlight rig is the dominant light here.
                    // Modulate its irradiance with the split bark ridges.
                    vec3 slope=(normal-nonPerturbedNormal)*mat3(viewMatrix);
                    float relief=clamp(1.+dot(slope,vec3(-.57,-.68,.34)),.54,1.46);
                    outgoingLight=diffuseColor.rgb*relief+outgoingLight*.17;
                    #include <opaque_fragment>`);
        };
    }
    w.enhanceMicroDetail(bark,{tile:.38,normal:.16,roughness:.73,contrast:.38,range:20});
    return {leaf,bark};
}

// Each cell batches a handful of complete trees. The oblique pond frustum
// rejects the southern specimens separately from the far bank and tower.
function patch() {
    const points=[],normals=[],uv=[],tone=[],incident=[],indices=[];
    function vertex(p,n,u,v,colour,day,light,wind=0) {
        const i=points.length/3;
        points.push(p.x,p.y,p.z); normals.push(n.x,n.y,n.z);
        uv.push(u,v);
        tone.push(colour[0],colour[1],colour[2],colour[3]||0);
        incident.push(day,light,wind);
        return i;
    }
    function publish(w,material) {
        if(!indices.length) return;
        const g=new T.BufferGeometry();
        for(const [name,data,size] of [['position',points,3],['normal',normals,3],['uv',uv,2],
            ['tone',tone,4],['incident',incident,3]]) {
            g.setAttribute(name,new T.Float32BufferAttribute(data,size));
        }
        g.setIndex(indices);
        const obj=w.mesh(g,material,true,false);
        obj.name=material.name;
    }
    return {vertex,indices,publish};
}

const cinnamon=[.14,.079,.048], oak=[.079,.039,.017];
const waterside=p=>abs(p.x)<10 && p.z>74 || (p.x-3)**2+(p.z-66)**2<16**2;
function wood(target,path,count,lux,day=.8,shade=cinnamon) {
    if(waterside(path[0])) {
        count=max(count,path[0].r>.1?20:path[0].r>.033?14:8);
        // Keep the surveyed forks fixed. Smooth the bend between them,
        // with a short swelling where the new limb leaves its parent.
        if(path.length>=3 && path[0].r>.012) {
            const curve=new T.CatmullRomCurve3(path);
            const smooth=[];
            for(let j=0;j<path.length-1;j++) {
                smooth.push(path[j]);
                const v=curve.getPoint((j+.5)/(path.length-1));
                v.r=.5*(path[j].r+path[j+1].r);
                smooth.push(v);
            }
            path=[...smooth,path.at(-1)];
        }
    }
    const wrap=max(.083,tau*path[0].r*1.26);
    let arc=0;
    const t=new V(),a=new V(),b=new V(),n=new V(),v=new V(),arm=new V();
    for(let j=0;j<path.length;j++) {
        const p=path[j];
        if(j) arc+=p.distanceTo(path[j-1]);
        // Bisect the two directions rather than their unequal lengths. A
        // short, tightly bent water twig must never turn a ring inside-out.
        t.subVectors(path[min(j+1,path.length-1)],p).normalize();
        t.add(arm.subVectors(p,path[max(0,j-1)]).normalize()).normalize();
        if(!j) a.set(abs(t.x)<.9?1:0,abs(t.x)<.9?0:1,0);
        b.crossVectors(t,a).normalize(); a.crossVectors(b,t).normalize();
        const power=lux(p);
        if(count===3 && j===path.length-1) {
            const i=target.vertex(p,t,.5*wrap,arc*1.36,shade,day,power*.42+.094);
            for(let k=0;k<3;k++) target.indices.push(i-4+k,i-3+k,i);
            continue;
        }
        for(let k=0;k<=count;k++) {
            const phi=k*tau/count;
            n.copy(a).multiplyScalar(cos(phi)).addScaledVector(b,sin(phi));
            const flare=p.r>.012?.16*Math.exp(-arc/(p.r*2.3)):0;
            v.copy(p).addScaledVector(n,p.r*(1+flare+.035*sin(3*phi+.62*arc)));
            const i=target.vertex(v,n,k/count*wrap,arc*1.36,shade,day,
                power*(.36-.24*n.y+.078*n.z)+.127);
            if(j&&k) target.indices.push(i-count-2,i-count-1,i,i-count-2,i,i-1);
        }
    }
}

const colours=[
    [.57,.022,.0025,.66],[.84,.141,.005,.53],[.784,.387,.009,.11],
    [.072,.145,.013],[.076,.129,.013],[.104,.17,.014]
];
// The nearby amber canopy intercepts the same spots as the red maple,
// but passes less uplight through the dense overlapping sprays. Attenuate
// only the night contribution, including reflected views of the branches.
const amberFill=.52;
function blade(target,p,axis,cross,index,tint,day,lux,amplitude) {
    const base=(index%4)*.25, row=index<4?.5:0;
    const n=new V().crossVectors(cross,axis).normalize();
    // Bend the nearest leaves along the midrib, curling just the tips.
    // Keep their petioles anchored when the wind moves the outer lobes.
    if(index===5 || index<5 && waterside(p)) {
        const side=cross.clone().normalize(), forward=axis.clone().normalize();
        const fold=index===5?.092:.053;
        const width=cross.length(), length=axis.length();
        for(let j=0;j<=2;j++) for(let k=-1;k<=1;k++) {
            const t=j*.5;
            const q=p.clone().addScaledVector(axis,t-.022).addScaledVector(cross,k*.5);
            q.addScaledVector(n,fold*width*abs(k)*t-length*.063*t*t);
            const normal=n.clone().addScaledVector(side,-fold*2*k*t).addScaledVector(forward,.126*t).normalize();
            const i=target.vertex(q,normal,base+(k+1)*.125,row+t*.5,tint,
                day*(.79+.37*t+.053*k),lux*(.78+.37*t+.078*k),amplitude*t);
            if(j && k>-1)target.indices.push(i-4,i-3,i,i-4,i,i-1);
        }
        return;
    }
    const v=p.clone().addScaledVector(cross,-.5).addScaledVector(axis,-.022);
    const i=target.vertex(v,n,base,row,tint,day*.76,lux*.73,0);
    target.vertex(v.add(cross),n,base+.25,row,tint,day*.82,lux*.83,0);
    target.vertex(v.add(axis),n,base+.25,row+.5,tint,day*1.19,lux*1.21,amplitude);
    target.vertex(v.sub(cross),n,base,row+.5,tint,day*1.13,lux*1.1,amplitude);
    target.indices.push(i,i+1,i+3,i+1,i+2,i+3);
}

export function plant(w) {
    let state=2137;
    const rand=(a,b)=>a+(b-a)*((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    const mat=materials(w);
    const cells=new Map();
    function cell(x,z) {
        const k=(x<0?0:1)+2*(z<15?0:z<36?1:z<61?2:z<78?3:4);
        if(!cells.has(k)) cells.set(k,{branches:patch(),crown:patch()});
        return cells.get(k);
    }
    function shoot(target,p,a,b,r,width,roll,index,tint,day,lux) {
        const axis=new V(sin(a)*cos(b),sin(b),cos(a)*cos(b));
        const cross=new V(cos(a),0,-sin(a)).applyAxisAngle(axis,roll);
        if(w.ultra && index<4 && abs(p.x)<7 && p.z>78) {
            // Three smaller forks preserve the silhouette of a large spray
            // without leaving a single conspicuous plane over the pond.
            for(const k of [-1,0,1]) {
                const stem=axis.clone().addScaledVector(cross,.53*k).normalize();
                const root=p.clone().addScaledVector(axis,r*(k?.035:.29));
                const tangent=cross.clone().applyAxisAngle(stem,.49*k);
                blade(target,root,stem.clone().multiplyScalar(r*.68),tangent.multiplyScalar(width*.59),
                    (index+k+4)%4,tint,day,lux,r*.012);
                for(let j=0;j<5;j++) {
                    const bud=root.clone().addScaledVector(stem,r*(.19+j*.11));
                    const tip=stem.clone().addScaledVector(cross,j%2?1.2:-1.2).normalize();
                    blade(target,bud,tip.multiplyScalar(.073+.009*sin(j+p.z)),
                        cross.clone().applyAxisAngle(stem,j*.78).multiplyScalar(.081),5,tint,day,lux*.78,.002);
                }
            }
            return;
        }
        blade(target,p,axis.multiplyScalar(r),cross.multiplyScalar(width),index,tint,day,lux,min(.021,r*.018));
    }
    function spray(target,p,angle,lift,colour,day,lux,near,scale) {
        const basis=colours[colour];
        const close=near||p.z>81&&abs(p.x)<9;
        const count=near?10:close?9:3;
        if(close) {
            const q=p.clone().addScaledVector(new V(sin(angle),lift,cos(angle)),.34);
            p.r=.004; q.r=.001;
            wood(cell(p.x,p.z).branches,[p,q],3,lux,.73,oak);
        }
        for(let i=0;i<count;i++) {
            const small=close && i>=3;
            const a=angle+rand(-1,1), b=lift+rand(-.43,.54);
            const root=small?p.clone().addScaledVector(new V(sin(angle),lift,cos(angle)),rand(.06,.31)):p;
            const span=rand(.78,1.25)*(small?.57:close?.90:scale);
            const t=rand(.45,1.53);
            const ochre=close && colour===0?.083*smoothstep(sin(2.13*p.x+3.64*p.y-1.41*p.z),.52,1):0;
            const tint=[basis[0]*t,(basis[1]+ochre)*t*rand(.61,1.46),basis[2]*t,basis[3]];
            const center=new V(sin(a)*cos(b),sin(b),cos(a)*cos(b)).multiplyScalar(span*.58).add(root);
            const energy=lux(center);
            // Widen the near kick for horizontal sprays below the spot axes.
            const rim=.5+.5*sin(1.26*center.y+.48*center.z-.55*center.x);
            const wrap=close?.18+.22*smoothstep(5.9-center.y,0,2.7):
                .076+.18*rim*rim+.25*smoothstep(7.1-center.y,0,4.3);
            const flux=(energy+wrap)*rand(.22,1.25)*(close?.68:.81);
            shoot(target,root,a,b,span,span*rand(.82,1.2),rand(-1.15,1.15),
                small?4:floor(rand(0,4)),tint,day,flux*(near && colour===2 ? amberFill : 1));
        }
    }
    for(const [x,y,z,yaw,scale,c,id] of trees) {
        const {branches,crown}=cell(x,z);
        const hero=id<2, far=abs(x)>19 || z<0;
        const power=projector(x,z,scale*4.1);
        const origin=new V(x,y,z);
        const local=(s,i)=>{
            const p=new V().fromArray(s,i).multiplyScalar(.001*scale).applyAxisAngle(Y,yaw).add(origin);
            p.r=.001*scale*s[i+3];
            return p;
        };
        const form=templates[id];
        for(let j=0;j<form.length;j++) {
            const s=form[j], root=j<9, main=j===9;
            const tip=j>=form.length-7;
            const arm=j>=10&&!tip&&(j-10)%(hero?7:6)===0;
            if(far&&root) continue;
            const path=[];
            for(let i=0;i<s.length;i+=4) {
                if(far&&!arm&&!main&&i===4) continue;
                path.push(local(s,i));
            }
            wood(branches,path,main?(hero?10:far?4:7):arm?(hero?6:4):hero?4:3,power,far?.6:.84);
            if(main) {
                for(let k=1;k<path.length;k++) {
                    const p=path[k],q=path[k-1];
                    if(p.y>3.3) break;
                    w.block((p.x+q.x)/2,(p.z+q.z)/2,abs(p.x-q.x)+p.r*2,
                        abs(p.z-q.z)+p.r*2,q.y,p.y);
                }
            }
            if(hero||root||main||arm) continue;
            const p=path.at(-1),d=new V().subVectors(p,path[0]).normalize();
            const level=smoothstep(p.y/scale,2,7);
            const light=(.35+level*.69)*rand(.69,1.19);
            spray(crown,p,Math.atan2(d.x,d.z),rand(-.18,.34),c,light,power,false,.93+.32*scale);
        }
    }
    for(const [x,y,z,dx,dy,dz,side] of sprouts) {
        const p=new V(x,y,z);
        spray(cell(x,z).crown,p,Math.atan2(dx,dz),Math.asin(dy),side?2:0,
            .47+.57*smoothstep(y,2,7),projector(x,z,1.7),true,1);
    }

    // Closest waterside branch retains the 1,207 individually oriented
    // petioles of the master. Read the two lateral lobe tips as a fold axis.
    const low=cell(-4,83), spot=projector(-3,83,2.3);
    for(const path of limbs) {
        const points=[];
        for(let i=0;i<path.length;i+=4) {
            const p=new V().fromArray(path,i).multiplyScalar(.001);
            p.r=max(.00052,path[i+3]*.001);
            points.push(p);
        }
        wood(low.branches,points,points.length>10?6:3,spot,.57,oak);
    }
    for(const row of blades) {
        const coord=i=>new V().fromArray(row,i).multiplyScalar(.001);
        const p=coord(0), power=spot(p)*rand(.13,.78)+.22;
        const tint=[rand(.39,.86),rand(.008,.074),.0023,.84];
        blade(low.crown,p,coord(3),coord(6),5,tint,rand(.44,.85),power,.002);
    }
    for(const group of [iris,azalea]) {
        const tuft=group===iris;
        for(const [x,y,z,r,h] of group) {
            const cluster=cell(x,z).crown;
            const light=projector(x,z,r);
            const stem=new V(x,y,z);
            const count=tuft?3:14;
            for(let i=0;i<count;i++) {
                const a=i*2.4;
                const root=stem.clone().addScaledVector(new V(sin(a),0,cos(a)),r*(tuft?.06:.48));
                const pitch=tuft?rand(1.04,1.4):rand(.58,1.61);
                const power=light(root.clone().addScaledVector(Y,h*.49));
                shoot(cluster,root,a,pitch,h*rand(.78,1.19)*(tuft?.38:.9),r*(tuft?1.12:1.34),rand(-.24,.24),
                    tuft?7:6,colours[tuft?5:4],rand(.34,.84),.37+power*.67);
            }
        }
    }

    // Two irregular rows of trees outside the enclosure. Static sprays have
    // depth and perspective from every viewpoint, including the reflected sky.
    for(let row=0;row<2;row++) for(const side of [-1,1]) {
        for(let k=-36;k<116;k+=5.4) {
            for(const alongX of [false,true]) {
                if(alongX && k>38) continue;
                const d=rand(3.4,8.7)+row*9;
                const x=alongX?k:side*(36+d);
                const z=alongX?(side<0?-23-d:101+d):k;
                const {crown}=cell(x,z);
                const h=rand(5,12)+3*row;
                for(let i=0;i<19;i++) {
                    const a=i*2.4, y=rand(1,h*.89);
                    const p=new V(x+sin(a)*2.3,y,z+cos(a)*2.3);
                    shoot(crown,p,a,rand(.11,1.39),rand(3.5,6.6),rand(5.3,8.4),rand(-1.5,1.5),
                        floor(rand(0,4)),colours[3],rand(.25,.56),rand(.018,.172));
                }
            }
        }
    }
    // A second set of small forks breaks up the broad silhouette of
    // the two nearest maples. Each petiole follows its own stem in space.
    for(const [x,y,z,dx,dy,dz,side] of sprouts) {
        if(abs(x)>6.4 || y>7.8) continue;
        const {crown,branches}=cell(x,z);
        const light=projector(x,z,1.6);
        const p=new V(x,y,z);
        const a=Math.atan2(dx,dz);
        for(let k=0;k<3;k++) {
            const theta=a+(k-1)*.74+rand(-.42,.42);
            const axis=new V(sin(theta),dy+rand(-.57,.38),cos(theta)).multiplyScalar(rand(.37,.82));
            const q=p.clone().add(axis);
            p.r=.005; q.r=.0015;
            wood(branches,[p,q],3,light,.53,oak);
            const flux=(light(q)+.35)*(side ? amberFill : 1);
            const tone=side?2:rand(0,1)<.19?1:0;
            for(let j=0;j<6;j++) {
                const root=p.clone().lerp(q,.19+.16*j);
                const branch=theta+(j%2===0?1:-1)*rand(.55,1.32);
                if(j%2===0) {
                    shoot(crown,root,branch,rand(-.76,.61),rand(.37,.58),rand(.39,.62),rand(-1.14,1.14),
                        4,colours[tone],rand(.42,.83),flux*rand(.21,.91));
                } else {
                    shoot(crown,root,branch,rand(-.94,.19),rand(.06,.083),rand(.061,.083),rand(-1,1),
                        5,colours[tone],rand(.52,.84),flux*rand(.43,1.12));
                }
            }
        }
    }
    // Extend the amber frame from the nearest real bud. The arch remains
    // behind the upper silhouette, attached to the same tree from overhead.
    function arch(base,delta) {
        const near=new V(...base);
        const anchor=sprouts.reduce((a,b)=>near.distanceToSquared(new V(...a))<
            near.distanceToSquared(new V(...b))?a:b);
        const start=new V(...anchor), reach=new V(...delta);
        const {branches,crown}=cell(start.x,start.z);
        const lux=projector(start.x,start.z,4);
        const axis=[];
        for(let i=0;i<=7;i++) {
            const t=i/7;
            const p=start.clone().addScaledVector(reach,t);
            p.y+=sin(PI*t)*(.16+.05*sin(9*t));
            p.z+=sin(PI*t)*(.14+.06*sin(12*t));
            p.r=.009-.007*t;
            axis.push(p);
            for(let j=-1;j<2;j+=2) {
                const q=p.clone().add(new V(rand(-.26,.22),rand(-.22,.22),rand(.14,.51)*j));
                q.r=.0018;
                wood(branches,[p,q],3,lux,.56,oak);
                for(let k=0;k<5;k++) {
                    const root=p.clone().lerp(q,.2+k*.2);
                    const theta=rand(-PI,PI);
                    const light=(.68+.39*lux(q))*rand(.29,1.23)*amberFill;
                    shoot(crown,root,theta,rand(-.72,.54),rand(.47,.71),rand(.32,.59),rand(-1,1),
                        4,colours[2],rand(.44,.99),light);
                }
            }
        }
        wood(branches,axis,5,lux,.61,oak);
    }
    arch([3.8,6.44,78.52],[-2.16,1.24,.72]);
    arch([2.61,6.44,76.68],[.92,-.86,1.13]);
    arch([3.28,5.34,76.63],[-1.18,-.24,.66]);
    arch([3.57,4.08,80.24],[.96,-.36,.18]);
    arch([4.41,3.91,81.05],[-.6,-.42,-.11]);
    for(const {branches,crown} of cells.values()) {
        branches.publish(w,mat.bark);
        crown.publish(w,mat.leaf);
    }
}
