import * as T from 'three';
import { houses, backstreets } from './spring-houses.js?v=110';
import { boats, willows } from './jikkokubune.js?v=110';
import { avenue, gardens } from './cherry-avenue.js?v=110';
import { banks, petals } from './spring-water.js?v=110';

const {sin,cos,abs,PI,floor,hypot}=Math;
const sides=[-1,1];

// Record the occupied lots before planting the outer groves. A tree near a
// gable is kept small enough to clear its eaves, including wind deflection.
function neighborhood(w) {
    const lots=[],groves=[],build=houses(w);
    return {
        house(style,side,front,z,length,base,variant) {
            lots.push([side*(front+4),z,length/2]);
            build(style,side,front,z,length,base,variant);
        },
        tree(...args) { groves.push(args); },
        finish() {
            for(const [species,x,y,z,height,color] of groves) {
                const spread=species==='cedar'?.57:.96;
                let h=height;
                for(const [u,v,half] of lots) {
                    const dx=Math.max(0,abs(x-u)-4.92);
                    const dz=Math.max(0,abs(z-v)-half-.5);
                    if(dx>h || dz>h) continue;
                    h=Math.min(h,hypot(dx,dz)/spread);
                }
                if(h>3.4) w.tree(species,x,y,z,h,color,0);
            }
        }
    };
}

// Keep the detailed street furniture instanced, including parts which do not
// use the shared unit cube (rolled edges, shaped legs and turned hardware).
export function streetParts(w) {
    const batches=new Map();
    function put(geometry,material,x,y,z,rx=0,ry=0,rz=0) {
        const key=geometry.id+'/'+material.id;
        if(!batches.has(key)) batches.set(key,{geometry,material,poses:[]});
        const pose=new T.Object3D();
        pose.position.set(x,y,z);
        pose.rotation.set(rx,ry,rz,'YXZ');
        batches.get(key).poses.push(pose);
        return pose;
    }
    function finish() {
        for(const {geometry,material,poses} of batches.values()) {
            const mesh=new T.InstancedMesh(geometry,material,poses.length);
            poses.forEach((pose,i)=>{
                pose.updateMatrix();
                mesh.setMatrixAt(i,pose.matrix);
            });
            mesh.receiveShadow=mesh.castShadow=true;
            w.scene.add(mesh);
            if(w.streetBatches && poses.length>=96) w.streetBatches.push(cellsFor(mesh,false));
        }
        batches.clear();
    }
    return {put,finish};
}

// Cut ends expose annual rings. Work in the timber's local cross section so
// the grain stays put when a slat tilts or a handrail follows the bridge.
export function cutTimber(w,color,axis) {
    const m=w.mat('wood',color).clone();
    m.customProgramCacheKey=()=> 'sugi-end-'+axis;
    m.onBeforeCompile=shader=>{
        const varying='varying vec3 cutFace;\n';
        const plane={x:'yz',y:'xz',z:'xy'}[axis];
        shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            cutFace=vec3(position.${plane},abs(normal.${axis}));
            #ifdef USE_INSTANCING
                vec3 o=instanceMatrix[3].xyz;
                vec2 shift=fract(vec2(dot(o,vec3(.71,.42,.54)),dot(o,vec3(.38,.67,.94))));
                cutFace.xy+=.046*(shift-.5);
                vMapUv+=shift;
                vNormalMapUv+=shift;
                vRoughnessMapUv+=shift;
            #endif`);
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 section=cutFace.xy+vec2(.014,-.009);
            float radial=length(section*vec2(.92,1.08));
            float phase=radial*196.+.26*sin(section.y*91.)+.14*sin(radial*247.)+.25*sampledDiffuseColor.g;
            float rings=pow(.5+.5*cos(6.283185*phase),3.)*(1.-smoothstep(.16,.63,fwidth(phase)));
            float latewood=1.16-.42*rings+.07*sin(radial*277.);
            diffuseColor.rgb*=mix(vec3(1.),vec3(1.09,1.,.92)*latewood,smoothstep(.59,.97,cutFace.z));
        `);
    };
    return w.enhanceMicroDetail(m,{tile:.39,normal:.155,roughness:.68,contrast:.31,range:13});
}

// The extension walks share just a few instanced materials. Interpolate
// irradiance across each stone, keeping the joints, grain and bevel shading.
function lightPaving(w,materials,lamps) {
    if(!lamps.length) return;
    for(const mat of materials) {
        const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>key+' street lights '+lamps.length;
        mat.onBeforeCompile=function(shader,renderer) {
            previous.call(this,shader,renderer);
            Object.assign(shader.uniforms,{streetLights:{value:lamps},lampMix:w.lampMix});
            shader.vertexShader=`
                uniform vec3 streetLights[${lamps.length}];
                varying float spill;
            `+shader.vertexShader.replace('#include <project_vertex>',`
                #include <project_vertex>
                vec3 slab=(instanceMatrix*vec4(transformed,1.)).xyz;
                spill=0.;
                for(int i=0;i<${lamps.length};i++) {
                    vec3 lamp=streetLights[i]-slab;
                    float falloff=max(0.,1.-dot(lamp,lamp)*.013);
                    spill+=falloff*falloff*lamp.y*.29;
                }
            `);
            shader.fragmentShader='uniform float lampMix; varying float spill;\n'+shader.fragmentShader.replace(
                '#include <opaque_fragment>',`
                outgoingLight+=diffuseColor.rgb*vec3(.96,.48,.2)*lampMix*spill;
                #include <opaque_fragment>
            `);
        };
    }
}

function paving(w,base,parts,materials) {
    const r=w.rng;
    const flags=[0xc3bcb1,0xd5cbb9,0xcac6bd,0xb1b0a6].map(c=>w.paver(c,.47,.42));
    const kerb=w.paver(0x999589,.19,.86);
    for(const mat of [...flags,kerb]) materials?.add(mat);
    return (x,width,rows,step,start=-120,end=120)=>{
        const breadth=width/rows;
        // The visible canal walks have real recessed joints. Distant runs
        // keep the existing low-poly pavers with filtered mortar lines.
        const close=parts && abs(x)<11 && start<34 && end>-32;
        function slab(width,height,length) {
            const g=w.chamferBoxGeo(width,height,length,{bevel:.005,segments:3});
            return w.reprojectMetricUV(g,{scaleU:1.36,scaleV:1.36});
        }
        const flag=close && slab(breadth-.007,.146,step);
        const curb=close && slab(.128,.106,1.591);
        const stone=close && [...flags,kerb].map(m=>{
            const mat=w.mat('stone',m.color.getHex()).clone();
            mat.normalScale.setScalar(.78);
            mat.roughness=.84;
            mat.onBeforeCompile=shader=>{
                shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
                    #include <uv_vertex>
                    vec2 offset=fract(instanceMatrix[3].xz*vec2(.89,.64)+instanceMatrix[3].zx*.33);
                    vMapUv+=offset;
                    vNormalMapUv+=offset;
                    vRoughnessMapUv+=offset;
                `);
            };
            materials?.add(mat);
            return w.enhanceMicroDetail(mat,{tile:.34,normal:.22,range:15});
        });
        for(let row=0;row<rows;row++) {
            const dx=(row+.5)*breadth-width/2;
            for(let z=start;z<end;) {
                const span=step*(.82+r()*.37);
                const i=floor(r()*4),y=base-.039+r()*.007,u=z+span/2;
                if(close && abs(u)<32) parts.put(flag,stone[i],x+dx,y,u).scale.z=(span-.007)/step;
                else w.box(flags[i],x+dx,y,u,breadth,.146,span);
                z+=span;
            }
        }
        for(const s of sides) for(let z=start;z<end;z+=1.6) {
            const a=x+s*(width/2+.064);
            if(close && abs(z+.8)<32) parts.put(curb,stone[4],a,base+.006,z+.8);
            else w.box(kerb,a,base+.006,z+.8,.128,.106,1.6);
        }
    };
}

function grounds(w,bank,base,mint) {
    const {half}=bank, center=bank.center ?? (mint?-32.5:0);
    const turf=new T.MeshLambertMaterial({map:w.texture('moss',1,1,true),color:0x889154});
    // Register the full terrain palette before the engine awaits w.loading.
    const soil=w.texture('soil',1,1,true);
    turf.onBeforeCompile=shader=>{
        shader.uniforms.dirt={value:soil};
        shader.uniforms.haze=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D dirt, haze;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv*vec2(440.,800.);
            vec2 wind=texture2D(haze,p*.031).rg;
            vec3 a=texture2D(map,p*.49+wind*.39).rgb;
            vec3 b=texture2D(map,p.yx*.207-wind*.23).rgb;
            vec3 c=texture2D(dirt,p*.22).rgb;
            float path=smoothstep(.39,.72,wind.x+.32*wind.y);
            diffuseColor.rgb*=mix(a*b*1.38,c*vec3(1.05,.82,.87),path)*(.47+.75*wind.x);
            float verge=smoothstep(.0,.23,min(p.x,440.-p.x));
            diffuseColor.rgb=mix(vec3(.065,.071,.033),diffuseColor.rgb,verge);
        `);
    };
    // Start at the exact last vertex of the coping, with no turf underneath.
    for(const s of sides) {
        const edge=half+bank.verge;
        function strip(left,right,z=0,length=800) {
            const land=new T.PlaneGeometry(right-left,length,1,bank.sections).rotateX(-PI/2);
            const uv=land.attributes.uv;
            for(let j=0;j<uv.count;j++)
                uv.setXY(j,(left-edge+uv.getX(j)*(right-left))/440,(uv.getY(j)*length+400-z-length/2)/800);
            land.translate(center+s*(left+right)/2,bank.level?.(s) ?? base,z);
            w.mesh(land,turf,false);
        }
        if(bank.shipping && s>0) {
            strip(edge,52.5);
            strip(57.5,edge+440);
            for(const k of sides) strip(52.5,57.5,k*280,240);
        } else strip(edge,edge+440);
    }
    if(bank.level) return;
    const lay=paving(w,base);
    if(mint) {
        lay(0,5.72,6,1.26);
        lay(-11.45,2.82,3,1.13);
        lay(6.5,1.87,2,1.08);
    } else if(half<4) {
        lay(-4.04,1.62,2,.74);
        lay(5.35,1.9,2,.86);
    } else {
        lay(-8.64,1.95,2,1.03);
        lay(8.64,2.01,2,1.08);
    }
}

function benchKit(w) {
    const cast=new T.MeshStandardMaterial({color:0x283d39,metalness:.55,roughness:.47});
    const nickel=new T.MeshStandardMaterial({color:0xac976f,metalness:.67,roughness:.39});
    const seat=cutTimber(w,0xae7c51,'z'), back=cutTimber(w,0x875937,'z');
    const board=(x,y)=>w.chamferBoxGeo(x,y,2.06,{bevel:.004,segments:3,tile:.58});
    const slat=board(.106,.078),rest=board(.081,.129);
    const foot=w.chamferBoxGeo(.152,.026,.119,{bevel:.006});
    const brace=w.chamferBoxGeo(.614,.057,.083,{bevel:.01});
    const upright=w.chamferBoxGeo(.055,.62,.077,{bevel:.009});
    // A tapered web below each end of the seat and a proud rolled rib along
    // its outside face. Rounded shoulders meet the underside of the stretcher.
    const leg=new T.Shape();
    leg.moveTo(.19,.021);
    leg.bezierCurveTo(.23,.18,.13,.325,.036,.397);
    leg.lineTo(.262,.397);
    leg.bezierCurveTo(.189,.29,.284,.15,.265,.021);
    leg.closePath();
    const casting=new T.ExtrudeGeometry(leg,{depth:.057,bevelThickness:.006,
        bevelSize:.006,bevelSegments:3,curveSegments:12}).translate(0,0,-.0285);
    const rib=new T.TubeGeometry(new T.CubicBezierCurve3(...[[.231,.025],[.25,.15],[.184,.326],[.121,.4]]
        .map(([x,y])=>new T.Vector3(x,y,0))),18,.009,12);
    const socket=new T.CylinderGeometry(.013,.01,.004,24);
    const head=new T.CylinderGeometry(.008,.011,.004,24);
    const anchor=new T.CylinderGeometry(.012,.012,.011,6);
    return (put,x,base,z)=>{
        function bolt(dx,dy,u,a=0) {
            for(const [g,m,d] of [[socket,cast,0],[head,nickel,.002]]) {
                put(g,m,x+dx-d*sin(a),base+dy+d*cos(a),u,0,0,a);
            }
        }
        for(const b of sides) {
            const u=z+b*.79;
            for(const s of sides) {
                put(casting,cast,x,base,u,0,s>0?0:PI);
                put(rib,cast,x,base,u+b*.034,0,s>0?0:PI);
                put(foot,cast,x+s*.228,base+.013,u);
                for(const k of sides) put(anchor,nickel,x+s*.228+k*.056,base+.03,u);
            }
            put(brace,cast,x,base+.424,u);
            put(upright,cast,x-.323,base+.709,u,0,0,.13);
        }
        for(let i=-2;i<=2;i++) {
            const dx=i*.117;
            put(slat,seat,x+dx,base+.491,z);
            for(const b of sides) bolt(dx,.53,z+b*.79);
        }
        for(let i=0;i<3;i++) {
            const dx=-.248-i*.019,dy=.656+i*.148;
            put(rest,back,x+dx,base+dy,z,0,0,.13);
            for(const b of sides) bolt(dx+.04,dy+.005,z+b*.79,.13-PI/2);
        }
    };
}

function fixtures(w,base,parts,lamps) {
    const iron=new T.MeshLambertMaterial({color:0x263332});
    const brass=new T.MeshLambertMaterial({color:0x9a8352});
    const oak=w.mat('wood',0x784f30);
    const light=new T.MeshStandardMaterial({color:0xaaa9a2,emissive:0xffa451});
    w.glow(light,0,3.25);
    function lamp(x,z,scale=1) {
        lamps?.push(new T.Vector3(x,base+2.905*scale,z));
        for(const [a,b,r,t,m] of [[0,.19,.19,.19,iron],[.19,.53,.144,.078,iron],
            [.52,2.43,.074,.048,iron],[2.4,2.53,.083,.09,brass],[2.51,2.67,.094,.226,iron],
            [2.67,3.14,.179,.254,light],[3.13,3.24,.345,.34,iron],[3.24,3.46,.33,.066,iron],
            [3.45,3.62,.064,.008,brass]]) w.beam(m,[x,base+a*scale,z],[x,base+b*scale,z],r*scale,t*scale,6);
        for(let i=0;i<6;i++) {
            const a=i*PI/3;
            w.beam(iron,[x+.17*scale*sin(a),base+2.65*scale,z+.17*scale*cos(a)],
                [x+.25*scale*sin(a),base+3.18*scale,z+.25*scale*cos(a)],.017,.017,5);
        }
        w.block(x,z,.34,.34,base,base+3.61*scale);
    }
    let bench;
    function seat(x,z) {
        bench ??= benchKit(w);
        const batch=parts || streetParts(w);
        bench(batch.put,x,base,z);
        if(!parts) batch.finish();
        w.block(x,z,.66,2.06,base,base+1.04);
    }
    function rail(x,z,len,metal=false) {
        const m=metal?iron:oak;
        for(let i=-1;i<=1;i+=2) w.box(m,x,base+(metal?.685:.52),z+i*.18,.086,.073,len-.36);
        const n=Math.ceil(len/1.56);
        for(let i=0;i<=n;i++) {
            const u=z-len/2+len*i/n;
            w.box(m,x,base+.396,u,.13,.843,.136);
            if(metal) w.box(brass,x,base+.802,u,.144,.043,.15);
        }
        w.block(x,z,.125,len,base,base+.844);
    }
    return {lamp,seat,rail,iron,oak};
}

function mintGarden(w,base,plants,cherries,town) {
    const {lamp,seat,rail,iron,oak}=fixtures(w,base),r=w.rng;
    for(let k=-4;k<=4;k++) town.house('mint',1,8.45+.46*sin(k),k*26,22.4,base,k+4);
    // Alternate sides in the open intervals between low branches.
    const lampOffsets=[-3,0,-4,-2,-4,-1,-1,-4,-4,-3,-1,-2,-1];
    for (let k=-6;k<=6;k++) {
        const z=k*16+3;
        for (const s of sides) {
            const x=s*3.41;
            for(let i=0;i<19;i++) plants.shrub(x+(r()-.5)*.29,base,z+(i-9)*.68,.59+r()*.36);
            for(let i=-4;i<=4;i++) {
                const v=z+1.48*i;
                w.beam(iron,[2.82*s,base,v],[2.82*s,base+.66,v],.063,.057);
                w.box(iron,2.82*s,base+.648,v,.134,.049,.134);
            }
            w.block(s*3.09,z,.68,12.43,base,base+.63);
            if (s<0) for(const h of [.28,.54]) w.box(oak,-2.82,base+h,z,.058,.046,11.9);
        }
        lamp(k%2?-3.07:3.07,z+.74*lampOffsets[k+6],.755);
        seat(-7.62,z+4.7);
        w.lantern(-7.69,base,z-.68,.76);
        rail(-13.13,z,16,true);
        for(let i=0;i<6;i++) plants.patch(-7.74+r()*.69,base,z-r()*4,.68);
        for(let i=0;i<3;i++) town.tree('sakura',-8.87+.54*r(),base,z-5.46+i*5.3,5.82+r()*2.21,0xffe9e3);
    }
    for(const s of sides) for(let j=-19;j<=19;j++) {
        const z=j*5.64+(s<0?2.6:0)+r()*1.61;
        cherries.plant(s,s*(4.14+.41*r()),base,z,4.93,3.06,6.57+r()*1.41);
    }
    petals(w,sides.map(s=>[4600,s*2.52,base+.04,1.02,.25]));
}

function canalGarden(w,bank,base,plants,cherries,town) {
    const {rail,oak}=fixtures(w,base),r=w.rng;
    const cane=w.mat('wood',0xc7af7c,.62,1.3);
    for(const s of sides) {
        for(let k=-5;k<=5;k++) {
            const z=21*k+(s>0?3:-2);
            town.house('machiya',s,s>0?7.56+.53*r():9.1+.68*r(),z,15+r()*3.5,base,k+5);
            if(s===1) continue;
            const u=z+3.89;
            for(let j=0;j<55;j++)
                w.box(cane,-7.05,base+.69,u+j*.082,.068,1.38+.047*r(),.077);
            for(const h of [.21,.68,1.21]) w.box(oak,-6.985,base+h,u+2.21,.067,.048,4.56);
            w.block(-7.05,u+2.21,.12,4.54,base,base+1.42);
            w.lantern(-6.32,base,z-4.06,.69);
        }
        for(let j=-18;j<=18;j++) {
            const z=j*5.58+(s<0?-1.58:1.5)+r()*.93;
            if(bank.spans.some(u=>abs(u-z)<4.62)) continue;
            const x=s<0?-5.67-r()*.47:3.1+r()*.37;
            cherries.plant(s,x,base,z,s<0?4.59:3.54,s<0?2.1:2.91,6.22+r()*1.85);
        }
        for(let z=-104;z<105;z+=.78) {
            if(bank.spans.some(u=>abs(u-z)<1.75)) continue;
            const x=s<0?-5.45:3.03;
            plants.shrub(x+s*r()*.64,base,z,.54+r()*.69);
            if(r()<.55) plants.patch(s*(2.43+r()*.24),base,z,.37+r()*.45);
        }
    }
    const ends=[-112,...bank.spans,112];
    for(let i=1;i<ends.length;i++) {
        const mid=(ends[i-1]+ends[i])/2;
        rail(-2.63,mid,ends[i]-ends[i-1]-3);
    }
    petals(w,[[3200,-4.83,base+.041,.55,.05],[2600,-3.23,base+.04,.51,.08]]);
}

function horiGarden(w,bank,base,plants,cherries,town) {
    const {lamp,seat}=fixtures(w,base),r=w.rng,willow=[];
    for(const side of sides) {
        for(let k=-5;k<=5;k++) {
            const z=k*21.4+5;
            if(side===-1 && k%3!==1) continue;
            town.house('kura',side,10.85+r()*.45,z,18.9+r(),base,k+5);
        }
        for(let i=-17;i<=17;i++) {
            const z=6.24*i+(side===1?2.56:-.6)+r()*.6;
            if(bank.spans.some(u=>abs(u-z)<5.01) || bank.docks.some(([s,u])=>s===side && abs(u-z)<7.83)) continue;
            if(side===1 && z<22 && z>-12) {
                if(i===0) willow.push({x:6.88,y:base,z:-6.35,side});
                continue;
            }
            if((i+20)%4===(side===1?0:3)) {
                willow.push({x:side*6.94,y:base,z,side});
            } else cherries.plant(side,side*6.92,base,z,side<0?7.23:4.78,2.83,5.58+r()*1.76);
        }
        for(let z=-100;z<100;z+=.81) {
            if(bank.spans.some(u=>abs(u-z)<2.24) || bank.docks.some(([s,u])=>s===side && abs(u-z)<5.02)) continue;
            if(side===-1 || z<-12 || z>30) plants.shrub(side*(6.6+r()*.51),base,z,.4+r()*.8);
            if(r()<.52) plants.patch(side*(6.13+r()*.27),base,z,.29+r()*.39);
        }
    }
    for(let k=-5;k<=5;k++) {
        if(k%3===1) continue;
        for(let i=0;i<8;i++) {
            const z=k*21.4+5+(r()-.5)*11.4;
            town.tree(i%3?'sakura':'cedar',-13.55-r()*6.13,base,z,5.8+r()*4.1,i%3?0xffdede:0x4b663f);
        }
    }
    willows(w,willow);
    for(const [s,z] of bank.docks) {
        lamp(s*6.59,z+4.95);
        seat(s*6.81,z-5.77);
    }
}

// Extend both banks past the walk. The roofscape, groves and ridges overlap
// through the full flight ceiling so that no outer street ends on the horizon.
function outskirts(w,base,mint,town,shipping,level=()=>base) {
    backstreets(w,town,mint,shipping,level);
    const r=w.rng;
    for(const s of sides) {
        const river=mint&&s<0;
        const start=river?55:shipping?27:23;
        for(let x=start;x<221;x+=16.5+r()*2.6) {
            for(let z=-203+r()*15;z<213;z+=19+r()*4.1) {
                const u=z+r()*2.5;
                const limit=mint?(river?172:178):shipping?143:100;
                const spacing=hypot(x,z)>120 ? 7:4.9;
                for(let j=0;j<16;j+=spacing) for(let dz=-7;dz<=7;dz+=spacing) {
                    const a=x+j+(r()-.5)*2.3,b=u+dz+(r()-.5)*3.5;
                    if(a<limit && abs(b)<157) continue;
                    if(r()<.19+.17*sin(b*.08+.17*a)) continue;
                    const pink=r()<((mint?.74:.39)+.21*cos(.09*b-.11*a));
                    const h=(pink?6:8)+r()*(a>112?8.4:4.8);
                    town.tree(pink?'sakura':'cedar',s*a,base,b,h,pink?0xffe2e4:0x43553e);
                }
            }
        }
        for(let j=0;j<83;j++) {
            const z=(j%2?1:-1)*(111+r()*119);
            const x=s*(4.28+r()*14);
            if (mint && x<-12 || !mint && abs(x)<(shipping?10:6)) continue;
            town.tree('sakura',x,base,z,6.8+r()*3.4,0xffe0da);
        }
    }
    // Low wooded islands soften the long views upriver. Leave a channel
    // between them, turning away behind the bank before the distant hills.
    for(const side of sides) for(let i=0;i<3;i++) {
        const z=side*(154+i*32), x=(mint?-32.5:shipping?0:1.19)+(i===1?1:-1)*(mint?13:shipping?10:5);
        const width=mint?17:shipping?3.9:5;
        const mound=new T.SphereGeometry(1,29,12).scale(width,2.2,24);
        w.mesh(mound,w.mat('moss',0x686945,8,5),false).position.set(x,-.42,z);
        for(let j=0;j<(mint?22:6);j++) {
            const dx=(r()-.5)*1.29, dz=(r()-.5)*1.41;
            const pink=r()<.6;
            town.tree(pink?'sakura':'cedar',x+width*dx,1.78-1.5*(dx*dx+dz*dz),z+24*dz,6+7*r(),pink?0xffdfde:0x62704c);
        }
    }
    const ridge=new T.PlaneGeometry(880,880,122,122).rotateX(-PI/2);
    const a=ridge.attributes.position;
    for(let i=0;i<a.count;i++) {
        const x=a.getX(i),z=a.getZ(i);
        const h=43+17*sin(.04*x+.02*z)+13*cos(.032*z)+7*sin(.11*x+.13*z)+r()*5;
        const dist=hypot(x,z);
        const gap=.32+.68*T.MathUtils.smoothstep(abs(x-(mint?-32.5:0)),mint?21:8,59);
        const bank=-5+h*T.MathUtils.smoothstep(dist,174,274)*(mint?.36:.89)*gap;
        // The low saddle turns across the valley beyond the navigable reach.
        // Its foot intersects the water on a curved, wooded shoreline.
        const shoulder=abs(z)+13*sin(.067*x+.018*z)+5*sin(.107*x-.035*z);
        const hill=25+5*cos(.07*x+.024*z)+4*sin(.08*z-.067*x)+3*cos(.11*x+.18*z);
        const rise=T.MathUtils.smoothstep(shoulder,184,244);
        a.setY(i,Math.max(bank,-4+rise*hill*(mint?.82:1.12)));
    }
    // Plant on the actual slope triangles so the edge of the wood follows
    // the gullies in both directions, even from the maximum flight height.
    const sample=new T.Vector3(),corner=new T.Vector3();
    for(let i=0;i<ridge.index.count;i+=3) {
        const k=ridge.index.getX(i);
        if(a.getY(k)<base-.87 || hypot(a.getX(k),a.getZ(k))>325) continue;
        if(r()>.42-.19*sin(.048*a.getX(k)+.019*a.getZ(k))) continue;
        const u=r(),v=(1-u)*r();
        sample.fromBufferAttribute(a,k).multiplyScalar(1-u-v);
        sample.addScaledVector(corner.fromBufferAttribute(a,ridge.index.getX(i+1)),u);
        sample.addScaledVector(corner.fromBufferAttribute(a,ridge.index.getX(i+2)),v);
        if(sample.y<base-.21) continue;
        const pink=r()<.27;
        w.tree(pink?'sakura':'cedar',sample.x,sample.y,sample.z,7+r()*8.5,pink?0xffddd7:0x425d4a,0);
    }
    ridge.computeVertexNormals();
    w.mesh(ridge,new T.MeshLambertMaterial({map:w.texture('moss',58,58,true),color:0x657d61}),false,false);
}

// Compact static instances by cell before each pass. Keep the two packed
// lists separate: reflecting a bank can expose the opposite side of a lane.
function cellsFor(mesh,sprays) {
    const grid=new Map(), m=new T.Matrix4(), box=new T.Box3();
    const geometry=mesh.geometry;
    if(!geometry.boundingBox) geometry.computeBoundingBox();
    const step=sprays?8:15;
    for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,m);
        const e=m.elements;
        const slim=!sprays && Math.max(e[0]**2+e[2]**2,e[8]**2+e[10]**2)<.047;
        const key=[floor(e[12]/step),floor(e[14]/step),slim].join('/');
        if(!grid.has(key)) grid.set(key,{bounds:new T.Box3(),slim,ids:[]});
        const cell=grid.get(key);
        cell.ids.push(i);
        cell.bounds.union(box.copy(geometry.boundingBox).applyMatrix4(m));
    }
    const cells=[...grid.values()],matrix=mesh.instanceMatrix,color=mesh.instanceColor;
    const poses=matrix.array.slice(),tints=color?.array.slice();
    let cursor=0;
    for(const cell of cells) {
        cell.bounds.expandByScalar(sprays?.44:.03);
        cell.start=cursor;
        for(const id of cell.ids) {
            mesh.getMatrixAt(id,m);
            m.toArray(poses,cursor*16);
            if(color) tints.set(color.array.subarray(id*3,id*3+3),cursor*3);
            cursor++;
        }
        cell.size=cell.ids.length;
        delete cell.ids;
    }
    mesh.frustumCulled=false;
    return (frustum,eye,mirror,shadow,zoom)=>{
        let dirty=false,total=0;
        for(const cell of cells) {
            const d=cell.bounds.distanceToPoint(eye);
            const limit=cell.slim?(mirror?25:49*zoom):mirror?94:278;
            let n=shadow || (d<limit && frustum.intersectsBox(cell.bounds))?cell.size:0;
            if(n && sprays && !shadow) {
                // Sprays are interleaved before packing so thinning doesn't lop
                // off the end of a branch or strip a whole side of a tree.
                const fade=T.MathUtils.smoothstep(d,mirror?10:23*zoom,mirror?52:69*zoom);
                n=Math.ceil(n*(1-fade*(mirror?.73:.39)));
            }
            dirty ||= cell.used!==n;
            cell.used=n;
            total+=n;
        }
        if(!dirty) return;
        mesh.count=total;
        mesh.visible=total>0;
        let k=0;
        for(const {start,used} of cells) if(used) {
            matrix.array.set(poses.subarray(start*16,(start+used)*16),k*16);
            if(color) color.array.set(tints.subarray(start*3,(start+used)*3),k*3);
            k+=used;
        }
        for(const attr of [matrix,color]) if(attr && k) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0,k*attr.itemSize);
            attr.needsUpdate=true;
        }
    };
}

export function flowerBatch(w,mesh) {
    // A deterministic shuffle distributes the reduced reflection set over
    // the full crown without disturbing the random stream used by the garden.
    let state=43;
    for(let i=mesh.count-1;i>0;i--) {
        state=Math.imul(state,1664525)+1013904223>>>0;
        const j=state%(i+1);
        for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
            const data=attr.array,n=attr.itemSize;
            for(let k=0;k<n;k++) {
                const a=i*n+k,b=j*n+k,tmp=data[a];
                data[a]=data[b]; data[b]=tmp;
            }
        }
    }
    w.scene.add(mesh);
    w.streetBatches.push(cellsFor(mesh,true));
}

function streetLod(w,shipping) {
    const frustum=new T.Frustum(),vp=new T.Matrix4(),groves=[], extras=[];
    w.streetBatches=[];
    w.streetPartition=groups=>{
        for(const mesh of groups) if(mesh.isInstancedMesh && mesh.count>=96)
            w.streetBatches.push(cellsFor(mesh,false));
        for(const mesh of w.scene.children) {
            if(mesh.userData.avenue) {
                const full=mesh.geometry, bounds=new T.Box3().setFromObject(mesh).expandByScalar(.3);
                let lite;
                if(mesh.material.alphaTest) {
                    // A distant bowed nine-vertex spray becomes a single quad.
                    lite=new T.BufferGeometry();
                    for(const [key,attr] of Object.entries(full.attributes)) lite.setAttribute(key,attr);
                    const indices=[];
                    for(let j=0;j<full.attributes.position.count;j+=9) indices.push(j,j+2,j+6,j+6,j+2,j+8);
                    lite.setIndex(indices);
                    w.glbResources.add(full);
                    w.glbResources.add(lite);
                }
                groves.push({mesh,bounds,full,lite});
            } else if(mesh.isInstancedMesh && !mesh.frustumCulled &&
                mesh.instanceMatrix.usage===T.DynamicDrawUsage && mesh.renderOrder===2) {
                extras.push(mesh);
            }
        }
    };
    w.scene.onBeforeRender=(renderer,scene,camera)=>{
        const eye=camera.position,mirror=eye.y<w.reflectionHeights[0];
        const shadow=renderer.shadowMap.needsUpdate;
        const zoom=T.MathUtils.clamp(camera.projectionMatrix.elements[5]*.55,1,2.8);
        frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        for(const compact of w.streetBatches) compact(frustum,eye,mirror,shadow,zoom);
        for(const {mesh,bounds,full,lite} of groves) {
            const d=bounds.distanceToPoint(eye);
            mesh.visible=shadow || (frustum.intersectsBox(bounds) && (!mirror || d<(lite?89:47)));
            if(lite) mesh.geometry=!shadow && (mirror || d>34*zoom)?lite:full;
        }
        // Beyond the canal the secondary crowns contribute less than a ripple.
        for(const mesh of extras) mesh.visible=shadow || !mirror || (mesh.instanceMatrix.count>271 && eye.y>-23);
        if(shipping && w.canalSurface)
            w.canalSurface.userData.surface=Math.abs(eye.y)>21?'pond':'hyotan';
    };
}

// The Blender streets have unequal bank heights and different waterlines.
// Keep the old valley, plot clearance, planted ridges and footpath furniture
// around them, leaving the surveyed frontage to each scene.
export function district(w,{center=0,half,level,mint=false,shipping=false}) {
    streetLod(w,shipping);
    const parts=streetParts(w), lamps=[], stones=new Set();
    const base=level(1), town=neighborhood(w);
    grounds(w,{center,half,verge:.36,sections:100,level,shipping},base,mint);
    const plants=gardens(w), cherries=avenue(w,mint);
    return {
        town,plants,cherries,fixtures:y=>fixtures(w,y,parts,lamps),paving:y=>paving(w,y,parts,stones),
        finish() {
            lightPaving(w,stones,lamps);
            parts.finish();
            plants.finish();
            const start=w.scene.children.length;
            cherries.finish();
            for(const mesh of w.scene.children.slice(start)) mesh.userData.avenue=true;
            outskirts(w,base,mint,town,shipping,level);
            town.finish();
        }
    };
}

const views={
    osakaMint:[
        {eye:[.52,2.75,24],at:[1.68,4.91,4],fov:24.8},
        {eye:[-.82,2.75,-26],at:[.48,5.7,-38],fov:60},
        {eye:[4.57,2.75,14.7],at:[8.67,4.86,7.4],fov:58},
        {eye:[-29,31,38],at:[.4,3,-9],fov:51,fly:true}
    ],
    philosophy:[
        {eye:[-3.91,2.79,21],at:[-1.67,2.91,1],fov:29.7,portraitYaw:-.068},
        {eye:[-.47,2.94,-9.68],at:[.06,.19,-14.03],fov:61},
        {eye:[5.04,2.82,12.26],at:[7.26,3.57,6.43],fov:59},
        {eye:[-4,22,13],at:[0,2,-9],fov:57,fly:true}
    ],
    fushimi:[
        {eye:[.09,.91,17.47],at:[1.47,2.19,-3.4],fov:31.2,fly:true,portraitYaw:.19,portraitLift:17},
        {eye:[-.18,5.49,-15.03],at:[-1.08,.9,-5.27],fov:61},
        {eye:[8.15,2.73,30.98],at:[10.63,3.65,23.9],fov:61},
        {eye:[27,31,39],at:[0,1,-12],fov:53,fly:true}
    ]
};

export function build(w,name) {
    const mint=name==='osakaMint', path=name==='philosophy';
    const base=path?1.2:1.12;
    const traffic=mint||path?null:boats(w);
    const bank=banks(w,mint?'okawa':path?'canal':'hori',base,traffic);
    grounds(w,bank,base,mint);
    const plants=gardens(w,mint ? [-2.25,2.25] : path ? [-4.86,-3.22] : null),cherries=avenue(w,mint),town=neighborhood(w);
    if(mint) mintGarden(w,base,plants,cherries,town);
    else if(path) canalGarden(w,bank,base,plants,cherries,town);
    else horiGarden(w,bank,base,plants,cherries,town);
    plants.finish();
    cherries.finish();
    outskirts(w,base,mint,town,!!traffic);
    town.finish();
    w.scatterScale.value=.48;
    // The spring sky defaults to mountain dawn. Here the bright zenith is
    // visible much lower between the eaves and shares the river's horizon.
    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        sky=mix(horizon,zenith+.04,1.-exp(-h*5.7))
            +sunColor*(.17*pow(mu,6.)+.68*pow(mu,68.)+4.*pow(mu,1100.))
            +.18*smoothstep(.48,.76,wisps)*smoothstep(.02,.18,h);
        gl_FragColor=vec4(sky,1.);`);
    const dawn=[[-.34,.91,-.64],0xfff3e5,3.63,1.51,1.07,0xc9d7e4,0x539cda,'dawn'];
    const dusk=[[-.89,.41,.43],0xffac68,3.92,1.28,1.01,0xeeb196,0x806988,'dusk'];
    const night=[[.32,.86,-.54],0xa4c0ff,.98,.84,.94,0x29365c,0x101a3b,'night'];
    let epoch=0;
    return {
        ...bank, occupied:traffic?.occupied, views:views[name], radius:98, ceiling:73, flightMargin:12,
        landingRadius:30, walkFov:55, fog:.0074, shadow:[0,2,4,92],
        light:mint?[dawn,dusk,night]:[dusk,dawn,night],
        onView(index) { if(index===0) epoch=w.clock.value; },
        update(t,camera) { traffic?.(t-epoch,camera); }
    };
}
