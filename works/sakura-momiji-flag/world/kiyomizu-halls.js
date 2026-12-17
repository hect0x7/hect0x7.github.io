import * as T from 'three';
import { loadGlb, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=109';
import { otowa } from './kiyomizu-otowa.js?v=109';

const {abs, min, max, ceil, round, hypot} = Math;
const {lerp,smoothstep} = T.MathUtils;

// Site metres (westing, elevation, southing), converted by templeFrame.
export const stageHalf=10.65;
export const koyasu={x:8.6,z:213.6,y:31.2};
export const taisan={x:33.3,z:234.4,y:34.8};
const gateX=148, gateZ=2, court=9.88, threshold=court+13*.162;

// OSM offsets from Hondo, in local westings and southings. The two
// flights start from the stone apron shared by Shaka-do and Amida-do.
const jishu={x:-14.1,top:-25.2,base:-16,width:3.6,n:23,y:20.14};
const jizo={x:-38.6,top:-16,base:-14,width:3,n:5,y:16.9};
const courts=[
    [-18,16,-53,jishu.top,jishu.y],
    [-25,-11,jishu.base,-14.2,16],
    [-25,-18.6,-14.2,-6,16],
    [-61,-36,-22,jizo.top,jizo.y],
    [-66,-63,-7,4,16]
];
const ascents=[jishu,jizo];
export function shrineGround(x,z,y) {
    if(x>23 || x< -73 || z>10 || z< -61) return y;
    for(const [l,r,f,b,h] of courts) {
        const edge=max(l-x,x-r,f-z,z-b);
        if(edge<6) y=lerp(h-.21,y,smoothstep(edge,0,6));
    }
    for(const a of ascents) {
        const edge=max(abs(x-a.x)-a.width/2,z-a.base,a.top-z);
        const t=T.MathUtils.clamp((a.base-z)/(a.base-a.top),0,1);
        if(edge<3) y=lerp(lerp(16,a.y,t)-.28,y,smoothstep(edge,0,3));
    }
    // Preserve the existing gallery and apron datum under the lower risers.
    if(z>=-14 && x>=-64 && x<=-25) y=min(y,15.78);
    return y;
}

export function shrineClear(x,z) {
    return (x>=-21 && x<=19 && z>=-56 && z<=-14) ||
        (x>=-64 && x<=-34 && z>=-25 && z<=-14) ||
        (x>=-68 && x<=-55 && z>=-7 && z<=4);
}

// Each roof is a closed shell. At the break of the hip the ends turn vertical,
// leaving two timber gables over the veranda. Keep the sweep on the soffit,
// bargeboards, ridge trim, rafter tails and the collision envelope in sync.
function roofShop(w, wood, dark, copper, gold) {
    const cypress = w.mat('soil',0x715750);
    cypress.roughnessMap = null;
    cypress.normalScale.setScalar(1.18);
    cypress.onBeforeCompile = shader => {
        templeLight(w,shader);
        shader.uniforms.stain = {value:w.texture('haze')};
        shader.fragmentShader = 'uniform sampler2D stain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv;
            float weather=texture2D(stain,p*.082).g;
            float fibre=texture2D(stain,p*vec2(.64,1.8)).r;
            float fleck=fract(sin(dot(floor(p*vec2(15.,36.)),vec2(13.273,48.173)))*2841.53);
            vec3 chips=texture2D(map,p*.46+weather*.33).rgb;
            vec3 bark=texture2D(map,p*vec2(1.08,3.3)).rgb;
            float y=p.y*11.5+.36*weather;
            float layer=smoothstep(.24,.46,fract(y))*(1.-smoothstep(.1,.58,fwidth(y)));
            diffuseColor.rgb*= (.134+.66*chips+1.20*bark)*(.42+weather)*(.77+.22*layer+.4*fibre+.41*(fleck-.5)*(1.-smoothstep(.04,.19,fwidth(p.y))));
        `);
    };
    const tile=w.mat('tile',0x48525a,1.3,1);
    tile.onBeforeCompile=shader=>templeLight(w,shader);
    const sheets=new Map();
    function surface(material,n,m,point,flip,solid=false) {
        if (!sheets.has(material)) sheets.set(material,{pos:[],uv:[],idx:[]});
        const {pos,uv,idx}=sheets.get(material);
        for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
            const [x,y,z,u,v]=point(i/n,j/m);
            const k=pos.length/3;
            pos.push(x,y,z);
            uv.push(u,v);
            if (!i || !j) continue;
            const a=k-n-2,b=a+1,c=k-1;
            if (flip) idx.push(a,b,c, c,b,k);
            else idx.push(a,c,b, c,k,b);
            if (solid) {
                const p=[a*3,b*3,c*3,k*3];
                const [l,lo,f]=[0,1,2].map(d=>min(...p.map(t=>pos[t+d])));
                const [r,hi,g]=[0,1,2].map(d=>max(...p.map(t=>pos[t+d])));
                w.block((l+r)/2,(f+g)/2,r-l,g-f,lo-solid,hi+.05);
            }
        }
    }
    function roof(x,y,z,a,b,h,{cross=false,slate=false,hip=.48,peak=.59,gableEnd=false}={}) {
        const k=min(1,b*.16), edge=.36*k;
        const pos=(u,v,d)=>cross?[x-d,v,z+u]:[x+u,v,z+d];
        if(gableEnd) peak=hip=1;
        const width=t=>gableEnd?a:a*(peak+(1-peak)*max(0,(t-hip)/(1-hip)));
        const height=(t,f)=>y+h*(1-t)**1.33+k*(.18+.995*t)*abs(f)**5;
        const line=(mat,p,q,r)=>w.beam(mat,p,q,r*k,r*k,7);
        function strip(sample,count,reverse) {
            const top=(u,t)=>sample(2*u-1,t);
            const under=(u,t)=>{
                const p=top(u,t);
                p[1]-=edge;
                return p;
            };
            const steps=2*ceil(b*.92);
            surface(slate?tile:cypress,count,steps,top,reverse,edge+.27);
            surface(dark,count,steps,under,!reverse);
            // Rounded tile ends and short ribs follow the upturned eaves.
            if(slate) for(let j=1;j<count*3;j++) {
                const u=j/(count*3);
                const p=top(u,.87),q=top(u,1);
                line(tile,p,q,.063);
                const end=q.slice();
                end[1]-=.14*k;
                line(tile,q,end,.089);
            }
            surface(wood,count,1,(u,v)=>{
                const p=top(u,1);
                p[1]-=v*edge;
                p[4]=v;
                return p;
            },reverse);
            for(let i=0;i<count;i++) {
                const p=top(i/count,1),q=top((i+1)/count,1);
                line(copper,p,q,.074);
                p[1]-=edge; q[1]-=edge;
                line(dark,p,q,.128);
                if (!slate) {
                    p[1]+=.095*k; q[1]+=.095*k;
                    line(wood,p,q,.045);
                }
            }
            for(let j=0;j<count*2;j++) {
                const t=(j+.5)/(count*2);
                const p=under(t,.76),q=under(t,.99);
                p[1]-=.073*k; q[1]-=.113*k;
                line(wood,p,q,.10);
            }
        }
        const run=2*ceil(a*1.24), end=2*ceil(b*1.24);
        for (const s of [-1,1]) {
            const face=(f,t)=>{
                const u=(!hip||gableEnd)?t:t<.5?hip*t*2:hip+(t*2-1)*(1-hip);
                const dx=width(u)*f;
                return [...pos(dx,height(u,dx/a),s*b*u),dx,u*b];
            };
            const side=(f,t)=>{
                const u=hip+t*(1-hip),dx=width(u);
                return [...pos(s*dx,peak?height(u,dx/a)-.63*k*t*(1-f*f):height(u,f*u),f*b*u),f*b*u,dx];
            };
            strip(face,run,s<0);
            if(!gableEnd) strip(side,end,s>0);
            if (hip>0) {
                // The open gates expose the inner face of both bargeboards.
                // Give the gable a separate inward normal without making
                // every timber and roof pitch in the batch double-sided.
                const gable=(u,t)=>{
                    const f=2*u-1;
                    return [...pos(s*a*peak,lerp(height(hip,peak)-edge,height(abs(f)*hip,peak),t),f*b*hip),u*b,t*h];
                };
                surface(dark,end,1,gable,s<0);
                surface(dark,end,1,gable,s>0);
                const sill=height(hip,peak);
                const out=s*(a*peak+.18*k);
                const e=sill+(height(0,peak)-sill)*.37;
                line(gold,pos(out,e+.31*k,0),pos(out,e-.34*k,0),.18);
                for(const d of [-1,1]) {
                    line(gold,pos(out,e+.13*k,0),pos(out,e,d*.46*k),.09);
                    line(gold,pos(out,e,d*.46*k),pos(out,e-.22*k,0),.068);
                }
                for(const [dy,r] of [[-.14,.18],[.14,.10]])
                    line(wood,pos(s*a*peak,sill+dy,-b*hip),pos(s*a*peak,sill+dy,b*hip),r);
                line(wood,pos(s*a*peak,sill,0),pos(s*a*peak,height(0,peak),0),.15);
                for (const d of [-1,1]) {
                    line(wood,pos(s*(a*peak+.04),sill,d*b*hip*.68),pos(s*(a*peak+.04),sill+(y+h-sill)*.63,0),.11);
                    for (let j=0;j<12;j++) {
                        const n=gableEnd?12:24;
                        const p=face(d,j/n),q=face(d,(j+1)/n);
                        // Both pitches carry a narrow gilt fillet just below the ridge.
                        line(dark,p,q,.235);
                        p[1]-=.235*k; q[1]-=.235*k;
                        line(wood,p,q,.145);
                        p[1]-=.102*k; q[1]-=.102*k;
                        line(gold,p,q,.045);
                    }
                }
            }
            if(!gableEnd) for(const d of [-1,1]) for(let j=0;j<12;j++) {
                const p=side(d,j/12),q=side(d,(j+1)/12);
                line(slate?copper:wood,p,q,.108);
            }
            if(!peak) continue;
            const tip=a*peak+.09*k;
            line(copper,pos(s*tip,y+h-.08*k,0),pos(s*(tip+.12*k),y+h+.73*k,0),.197);
            line(gold,pos(s*tip,y+h+.36*k,0),pos(s*(tip+.26*k),y+h+.36*k,0),.136);
        }
        if (hip>0) {
            const span=(s)=>s*(cross?b*hip:a*peak);
            const deep=(s)=>s*(cross?a*peak:b*hip);
            w.block(x,z,span(2),deep(2),height(hip,peak)-edge,y+h+.18*k);
        }
        if (peak) {
            for(const [dy,r,mat] of [[.03,.32,dark],[.29,.24,copper],[.50,.09,gold]])
                line(mat,pos(-a*peak,y+h+dy*k,0),pos(a*peak,y+h+dy*k,0),r);
        }
    }
    function finish() {
        for(const [mat,{pos,uv,idx}] of sheets) {
            const geo=new T.BufferGeometry();
            geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
            geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
            geo.setIndex(idx);
            geo.computeVertexNormals();
            w.mesh(geo,mat);
        }
    }
    return {roof,finish};
}

// Reconstruct world metres from the view vector for the mirrored GLB, the
// instance batches and the handmade joinery alike. The wash stays fixed to
// the architecture as the observer moves and doesn't add scene-wide lights.
function templeLight(w,shader) {
    Object.assign(shader.uniforms,{duskMix:w.duskMix,nightMix:w.nightMix,lampMix:w.lampMix,
        washMix:w.washMix,sunDir:w.sunDir,sunColor:w.sunColor});
    shader.fragmentShader=`
        uniform float duskMix,nightMix,lampMix,washMix;
        uniform vec3 sunDir,sunColor;
        float templePool(vec3 delta,vec3 radius) {
            vec3 d=delta/radius;
            return exp(-dot(d,d));
        }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        {
            vec3 n=inverseTransformDirection(normal,viewMatrix);
            vec3 eye=vViewPosition*mat3(viewMatrix);
            vec3 p=cameraPosition-eye;
            float wrap=1.-smoothstep(-.45,.75,n.y);
            float shade=1.-smoothstep(.05,.38,dot(outgoingLight,vec3(.21,.72,.07)));
            outgoingLight+=diffuseColor.rgb*vec3(.54,.32,.18)*wrap*shade*(1.-nightMix);

            // Light reflected off the valley reaches the rafter tails. The
            // curved rail, turned bronze and worn board tops catch the low sun.
            if(duskMix>0.) {
                float grazing=max(0.,dot(n,sunDir)*.66+.34);
                float sheen=pow(max(0.,dot(n,normalize(normalize(eye)+sunDir))),26.);
                float openSky=smoothstep(3.,14.,p.z);
                vec3 gold=vec3(1.,.47,.16)*diffuseColor.rgb*(.29+.72*grazing);
                outgoingLight+=duskMix*(gold*shade+sunColor*sheen*openSky*(.07+.52*metalnessFactor));
            }
            if(lampMix>0. || washMix>0.) {
                // Each lantern hangs in front of a column, one per 3.3 m bay.
                vec3 delta=p-vec3(0.,19.62,8.77);
                delta.x-=3.3*clamp(floor(p.x/3.3+.5),-4.,4.);
                float spill=templePool(delta,vec3(1.32,2.3,2.1));
                spill+=templePool(vec3(p.xy-vec2(57.24,22.33),abs(p.z-36.)-5.84),vec3(2.8,2.,2.));
                spill+=templePool(vec3(abs(p.x+5.8)-2.76,p.y-22.69,abs(p.z+28.7)-2.39),vec3(2.1,1.8,1.9));

                // Raking light up the front and eastern return of the Hondo
                // stage. Keep the three rows of kakezukuri posts distinct.
                float front=templePool(p-vec3(0.,10.,18.4),vec3(20.,8.,6.4));
                float side=templePool(vec3(abs(p.x)-17.,p.y-13.,p.z-5.),vec3(4.5,9.,13.));
                float hall=templePool(p-vec3(0.,20.,9.),vec3(25.,4.7,6.7));
                float wash=front*(1.83+.69*cos(1.61*p.x+3.14))+side*(1.23+.47*cos(1.9*p.z))
                    +hall*(2.19+.61*cos(1.90*p.x));
                wash+=templePool(p-vec3(52.,17.,36.),vec3(8.5,9.,13.))*(1.98+.5*cos(1.36*p.z));
                wash+=templePool(p-vec3(0.,23.,-33.),vec3(20.,4.6,13.))*.83;

                // Stepped eaves cast a cooler shadow over each storey of
                // Sanju-no-to and Koyasu-to. Both use the same scaled plan.
                if(p.x< -100. || p.z>190.) {
                    bool south=p.z>190.;
                    vec3 base=south ? vec3(-${koyasu.x},${koyasu.y},${koyasu.z}) : vec3(-121.,${court},-13.);
                    vec3 tower=(p-base)*(25.74/(south?15.:31.));
                    float tier=.73+.27*cos((tower.y-3.5)*1.118);
                    wash+=templePool(tower-vec3(0.,9.,0.),vec3(8.8,13.,8.8))*tier*1.95;
                    wash+=templePool(p-vec3(-148.,16.,2.),vec3(12.,6.,11.))*.96;
                }
                vec3 uplight=normalize(vec3(p.x>35.?-.6:.46,-1.,.7));
                float relief=.35+.85*max(0.,dot(n,uplight));
                outgoingLight+=diffuseColor.rgb*(vec3(1.,.59,.2)*wash*relief*washMix
                    +vec3(1.,.43,.115)*spill*lampMix*1.53);
            }
        }
        #include <opaque_fragment>`);
}

function templeFinishes(w) {
    const weather=w.texture('stone',1,1,true);
    function timber(color,kind) {
        const m=w.mat('wood',color,1,1,'otowa-'+kind);
        m.envMapIntensity=1.46;
        m.roughness=.91;
        m.customProgramCacheKey=()=>'otowa-'+kind;
        m.onBeforeCompile=shader=>{
            templeLight(w,shader);
            // Keep all three maps in register. Cuts of the same length use
            // different starts without disturbing the landscape random stream.
            shader.uniforms.weather={value:weather};
            const vary='varying vec3 cut;\n';
            shader.vertexShader=vary+shader.vertexShader.replace('#include <uv_vertex>',`
                #include <uv_vertex>
                vec3 origin=instanceMatrix[3].xyz;
                vec2 offset=fract(vec2(dot(origin,vec3(1.31,2.92,.451)),dot(origin,vec3(.73,.23,7.28))));
                vMapUv+=offset;
                vNormalMapUv+=offset;
                vRoughnessMapUv+=offset;
                cut=position;
            `);
            shader.fragmentShader='uniform sampler2D weather;\n'+vary+shader.fragmentShader.replace('#include <map_fragment>',`
                // A knot deflects both the growth rings and their normal map.
                // Give adjacent pieces different knot spacing without tiling a
                // photograph of multiple planks across one continuous board.
                vec2 grain=vMapUv;
                vec2 cell=grain*vec2(1.7,.51);
                vec2 seed=fract(sin(mat2(31.7,6.2,73.1,41.6)*floor(cell))*958.19);
                vec2 delta=(fract(cell)-(.25+.5*seed))*vec2(12.,22.);
                float radius=length(delta)*(.79+seed.y);
                float bend=.052*delta.x*exp(-.65*radius*radius);
                vec2 warped=grain+vec2(bend,0.);
                vec3 base=texture2D(map,warped).rgb;
                float stain=texture2D(weather,grain*vec2(.81,.56)).g-.63;
                float latewood=texture2D(map,warped*vec2(.33,.12)).g-.59;
                float knot=(1.-smoothstep(.18,.79,radius))*(.48+.23*cos(23.*radius));
                vec3 wash=vec3(.38,.46,.56)*max(0.,stain);
                diffuseColor.rgb*=(base+wash)*(1.+latewood*.42+stain*.83)*(1.-knot);
                vec2 fibreUV=vNormalMapUv+vec2(bend,0.);
                float polish=0.;
                #ifdef BUTAI
                    float edge=.5*boardWidth-abs(cut.z);
                    float px=max(.001,fwidth(edge));
                    float dust=(1.-smoothstep(.001,.014+.52*px,edge))*min(1.,.026/px);
                    float lane=1.-smoothstep(.5,1.95,abs(cut.x+2.15+.37*sin(grain.x*.83)));
                    polish=(.46+.54*lane)*(1.-dust)*smoothstep(.06,.066,cut.y);
                    float rail=1.-smoothstep(.09,.48,abs(cut.x+4.595));
                    diffuseColor.rgb*=1.-dust*.61-.19*rail;
                    diffuseColor.rgb*=mix(.53,1.,smoothstep(-.064,.03,cut.y));
                #endif
                #ifdef HANDRAIL
                    polish=smoothstep(.015,.064,cut.y);
                    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.18,1.21,1.24),polish);
                #endif
                #ifdef KEYAKI
                    float wet=1.-smoothstep(.02,.58,cut.y+.13*latewood);
                    float fissure=1.-smoothstep(.001,.008,abs(fract(grain.x+.012*latewood)-.51));
                    diffuseColor.rgb*=(1.-.45*wet)*(1.-.49*fissure*smoothstep(.0,.21,stain));
                #endif
            `).replace('#include <roughnessmap_fragment>',`
                #include <roughnessmap_fragment>
                roughnessFactor=clamp(roughnessFactor-.23*polish+.13*latewood-.32*stain+.26*knot,.34,.99);
            `).replace('#include <normal_fragment_maps>',
                T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','fibreUV'));
        };
        if(kind==='deck') {
            m.defines={BUTAI:1};
            const prior=m.onBeforeCompile;
            m.onBeforeCompile=shader=>{
                prior(shader);
                // Beyond the close-up the 6 mm void falls below one sample.
                // Close it gradually there, retaining the filtered contact line.
                shader.vertexShader='attribute float widthM; varying float boardWidth;\n'+
                    shader.vertexShader.replace('#include <begin_vertex>',`
                        #include <begin_vertex>
                        boardWidth=widthM;
                        vec3 center=(modelMatrix*instanceMatrix[3]).xyz;
                        transformed.z*=1.+.006/widthM*smoothstep(5.,10.,length(center-cameraPosition));
                    `);
                shader.fragmentShader='varying float boardWidth;\n'+shader.fragmentShader;
            };
        }
        if(kind==='rail') m.defines={HANDRAIL:1};
        if(kind==='pillar') m.defines={KEYAKI:1};
        return w.enhanceMicroDetail(m,{tile:.39,normal:.18,roughness:.72,contrast:.29,range:15});
    }
    const bronze=w.mat('stone',0xffffff,2.8,2.8,'otowa-bronze');
    bronze.normalScale.setScalar(.37);
    bronze.metalness=.84;
    bronze.envMapIntensity=1.63;
    bronze.roughness=.56;
    bronze.onBeforeCompile=shader=>{
        templeLight(w,shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float oxide=smoothstep(.43,.74,diffuseColor.g);
            vec3 brass=vec3(.36,.193,.064), patina=vec3(.046,.151,.126);
            diffuseColor.rgb*=mix(brass,patina,oxide);
        `).replace('#include <metalnessmap_fragment>',`
            #include <metalnessmap_fragment>
            metalnessFactor-=.52*oxide;
            roughnessFactor+=.17*oxide;
        `);
    };
    w.enhanceMicroDetail(bronze,{tile:.24,normal:.11,range:16});
    const stone=w.mat('stone',0x857e72,1,1,'soseki');
    stone.onBeforeCompile=shader=>{
        templeLight(w,shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float stain=texture2D(map,vMapUv*.57).r;
            float moss=1.-smoothstep(.51,.77,stain);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.29,.43,.17),moss);
        `);
    };
    w.enhanceMicroDetail(stone,{tile:.47,normal:.24,roughness:.78,range:16});
    return {deck:timber(0xc7a58d,'deck'),rail:timber(0xc6a990,'rail'),
        join:timber(0xb49680,'join'),pillar:timber(0x634335,'pillar'),
        tie:timber(0x805a44,'tie'),key:timber(0xaf8864,'key'),bronze,stone};
}

// Build in site metres, never stretch a turned piece when widening the stage.
// One batch per section and cut length, with positive, unit-scale transforms.
function carpentry(w) {
    const m=templeFinishes(w), batches=new Map(), pivot=new T.Object3D();
    function place(label,material,dims,make,x,y,z,yaw=0,pitch=0) {
        const id=[label,material.id,...dims.map(v=>v.toFixed(5))].join('/');
        if(!batches.has(id)) batches.set(id,{label,material,geometry:make(),matrices:[]});
        pivot.position.set(x,y,z);
        pivot.rotation.set(0,yaw,pitch,'YXZ');
        pivot.updateMatrix();
        batches.get(id).matrices.push(pivot.matrix.clone());
    }
    function finish() {
        const tint=new T.Color();
        for(const {label,material,geometry,matrices} of batches.values()) {
            const group=new T.InstancedMesh(geometry,material,matrices.length);
            group.name=label;
            group.castShadow=group.receiveShadow=true;
            matrices.forEach((matrix,i)=>{
                group.setMatrixAt(i,matrix);
                const [x,y,z]=matrix.elements.slice(12);
                const age=Math.sin(71.29*x+39.13*z+8.15*y);
                group.setColorAt(i,tint.setRGB(1+.09*age,1+.127*age,1+.15*age));
            });
            w.scene.add(group);
        }
    }
    function cut(mat,x,y,z,a,b,c,bevel=.005,yaw=0,pitch=0) {
        place('Otowa joinery',mat,[a,b,c,bevel],()=>w.chamferBoxGeo(a,b,c,{
            tile:.625,bevel,segments:bevel<.004?2:3
        }),x,y,z,yaw,pitch);
    }
    function board(x,y,z,length,pitch,i,alongX=false) {
        const seed=i%6, width=pitch-.006;
        place('Hinoki deck',m.deck,[length,width,seed],()=>{
            const geo=w.plankGeo(length,width,.134,{tile:.625,seed,bevel:.0025,segments:3});
            const size=new Float32Array(geo.attributes.position.count).fill(width);
            geo.setAttribute('widthM',new T.BufferAttribute(size,1));
            return geo;
        },x,y-.067+.001*Math.sin(i*47.341),z,alongX?0:Math.PI/2);
        // A narrow dark fillet set well down in the joint keeps the crack
        // readable at grazing angles without laying a decal on the surface.
        if(i) cut(m.tie,x-(alongX?0:pitch/2),y-.091,z-(alongX?pitch/2:0),
            length-.024,.028,.017,.002,alongX?0:Math.PI/2);
    }
    function shaft(mat,x,y,z,h,r,top=r) {
        place('Turned post',mat,[r,top,h],()=>{
            const g=new T.CylinderGeometry(top,r,h,48,1);
            g.translate(0,h*.5,0);
            const {uv,position:p}=g.attributes;
            for(let i=0;i<uv.count;i++) {
                if(i<98) uv.setXY(i,uv.getX(i)*2*Math.PI*r/.625,p.getY(i)/.625);
                else uv.setXY(i,p.getX(i)/.625,p.getZ(i)/.625);
            }
            return w.trackGeometry(g);
        },x,y,z);
    }
    function wedge(x,y,z,yaw) {
        place('Kakezukuri wedges',m.key,[],()=>{
            const geo=w.chamferBoxGeo(.088,.402,.293,{bevel:.005,tile:.72});
            const {position:p,normal:n}=geo.attributes, v=new T.Vector3();
            // The outside cheek tapers towards the driven end.
            for(let i=0;i<p.count;i++) {
                const k=1+1.35*p.getY(i), a=p.getX(i)+.044;
                p.setX(i,a*k-.044);
                v.fromBufferAttribute(n,i);
                v.x/=k;
                v.y-=1.35*a*v.x;
                v.normalize();
                n.setXYZ(i,v.x,v.y,v.z);
            }
            return geo;
        },x,y,z,yaw);
    }
    const posts=new Set();
    function post(x,y,z,main,large,alongZ) {
        const key=[x,y,z].map(v=>v.toFixed(3)).join('/');
        const size=main?(large?.29:.225):(large?.15:.137);
        if(!posts.has(key)) {
            posts.add(key);
            const top=main?(large?1.1:1.065):(large?.922:.988);
            cut(m.join,x,y+top*.5,z,size,top,size,.006);
            cut(m.tie,x,y+.055,z,size+.056,.11,size+.056,.006);
            cut(m.bronze,x,y+.034,z,size+.062,.043,size+.062,.003);
            cut(m.join,x,y+.112,z,size+.031,.022,size+.031,.003);
            // The two exposed peg ends lock the mortises across the grain.
            for(const level of [large?.194:.19,large?.535:.54]) {
                place('Koran pegs',m.tie,[size],()=>{
                    const pin=new T.CylinderGeometry(.013,.013,size+.003,20);
                    pin.rotateX(Math.PI/2);
                    return w.reprojectMetricUV(pin,{scaleU:1.6,scaleV:1.6});
                },x,y+level,z,alongZ?Math.PI/2:0);
            }
            if(main) {
                cut(m.bronze,x,y+top-.018,z,size+.022,.081,size+.022,.005);
                const scale=large?1.53:1.16;
                place('Koran giboshi',m.bronze,[scale],()=>w.giboshiGeo(scale,48),x,y+top+.021,z);
            } else {
                // Saddle between successive arched handrails.
                const width=large?.185:.155;
                place('Koran saddle',m.rail,[size],()=>w.profileRailGeo(size+.016,width,.077,
                    {tile:.625,crown:.016}),x,top+y-.011,z,alongZ?Math.PI/2:0);
            }
        }
        return {x,y,z,r:size/2};
    }
    function bay(a,b,large) {
        const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz),slope=(b.y-a.y)/d;
        const yaw=-Math.atan2(dz,dx), pitch=Math.atan(slope);
        const x=t=>a.x+t*dx/d, z=t=>a.z+t*dz/d, y=t=>a.y+slope*t;
        const mid=(d+a.r-b.r)/2, span=(d-a.r-b.r)/Math.cos(pitch);
        const levels=large?[[.194,.169,.128],[.535,.092,.105],[.877,.174,.133]]:
            [[.19,.15,.125],[.54,.092,.099],[.94,.15,.135]];
        for(const [h,width,height] of levels) {
            if(h>.8) {
                place('Koran handrail',m.rail,[span,width],()=>w.profileRailGeo(span+.008,width,height,
                    {tile:.625,crown:.017,bevel:.007}),x(mid),y(mid)+h,z(mid),yaw,pitch);
            } else {
                cut(m.join,x(mid),y(mid)+h,z(mid),span-.026,height,width,.0035,yaw,pitch);
                for(const side of [-1,1]) {
                    const face=side<0?a.r:d-b.r;
                    if(!(side<0?a.r:b.r)) continue;
                    // Through tenon inside the post, with a dark recessed
                    // shoulder and wider bevelled mouth on the visible face.
                    cut(m.tie,x(face),y(face)+h,z(face),.084,height*.74,width*.78,.003,yaw,pitch);
                    const t=face-side*.008;
                    cut(m.join,x(t),y(t)+h,z(t),.014,height+.014,width+.012,.003,yaw,pitch);
                }
            }
        }
    }
    return {m,finish,cut,board,shaft,wedge,post,bay};
}

// Match the three authored rows, six levels of nuki and the two different
// access openings in the Blender plan. The GLB remains the collision proxy.
function butai({m,cut,board,shaft,wedge,post,bay}) {
    const expand=stageHalf/9.2;
    for(let i=0;i<45;i++) board((i-22)*.409*expand,16,14.145,9.71,.409*expand,i);
    for(let i=-12;i<=12;i++) cut(m.tie,i*.7425*expand,15.713,14.15,.223*expand,.306,9.78,.006);

    const xs=Array.from({length:6},(_,i)=>(i-2.5)*3.36*expand);
    const rows=[[18.4,3],[15.2,6.588],[12,9.924]];
    const seat=15.17, width=xs[5]-xs[0]+1.26;
    for(const [z,base] of rows) {
        cut(m.tie,0,seat+.195,z,18.77*expand,.39,.46,.007);
        for(const x of xs) {
            cut(m.stone,x,base-.42,z,1.109,.79,.967,.019);
            cut(m.stone,x,base-.026,z,1.034,.083,.928,.014);
            shaft(m.pillar,x,base,z,seat-base,.3455,.3144);
            cut(m.tie,x,seat-.108,z,1.18,.216,.54,.008);
        }
    }
    for(let level=0;level<6;level++) {
        const y=14.26-2.08*level;
        const transverse=rows.filter(([,base])=>base<=y-.172);
        const longitudinal=rows.filter(([,base])=>base<y+.178);
        for(const [z] of transverse) cut(m.tie,0,y,z,width,.31,.238,.006);
        for(const x of xs) {
            const end=longitudinal.at(-1)[0];
            cut(m.tie,x,y+.383,(18.4+end)/2,.25,.304,18.4-end+1.15,.006);
            for(const [z,base] of longitudinal) {
                const radius=h=>lerp(.3455,.3144,(h-base)/(seat-base));
                for(const s of [-1,1]) {
                    wedge(x,y+.383,z+s*(radius(y+.383)+.036),-s*Math.PI/2);
                    if(base<=y-.172) wedge(x+s*(radius(y)+.036),y,z,s>0?0:Math.PI);
                }
            }
        }
    }

    const front=8.97*expand;
    function run(x,z,X,Z,n,passage=0) {
        let prev;
        for(let i=0;i<=n;i++) {
            if(passage===1 && i===3) continue;
            const depth=passage===-1 && i===5 ? 6.57 : passage===-1 && i===6 ? 4.2 : lerp(z,Z,i/n);
            const p=post(lerp(x,X,i/n),16,depth,!i || i===n || (!passage && n===10 && i===5),true,x===X);
            if(prev && !(passage===1 && i===4)) {
                if(passage===-1 && i===6) bay(prev,{x:-19.295,y:16.044125,z:6.57,r:0},true);
                else bay(prev,p,true);
            }
            prev=p;
        }
    }
    run(-front,18.74,front,18.74,10);
    for(const s of [-1,1]) {
        run(s*front,18.74,s*front,14.36,3);
        run(s*front,14.36,s*18.37,14.36,6);
        run(s*18.37,14.36,s*18.37,-12.2,16,s);
    }
}

export function halls(w,soil) {
    const shop=carpentry(w);
    butai(shop);
    const {box,beam,block}=w;
    const wood=w.mat('wood',0x8c6248,1.2,2), dark=w.mat('wood',0x412d29,1,2);
    const plank=w.mat('wood',0xbc9575,3.6,.46), cap=w.mat('wood',0xae896d,2.7,.69);
    const post=w.mat('wood',0x694b3f,1,5), rail=w.mat('wood',0xdec7af,3,.64);
    const stone=w.mat('stone',0x918f84), ash=w.mat('stone',0xb1a794,2,1);
    const copper=new T.MeshStandardMaterial({color:0x384443,roughness:.65,metalness:.25});
    const gold=new T.MeshStandardMaterial({color:0xcb9952,roughness:.43,metalness:.24});
    const paper=w.mat('paper',0xffeac7),red=w.mat('wood',0xd23b19);
    // Separate light transmission through latticed screens from exposed
    // washi lanterns. Solid plaster bays should never glow like lanterns.
    const lantern=w.mat('paper',0xf9dbac,1,1,'hanging');
    const screen=w.mat('paper',0x705447,1,1,'shoji');
    lantern.emissive.setHex(0xffa347);
    screen.emissive.setHex(0xff9643);
    lantern.emissiveMap=lantern.map;
    screen.emissiveMap=screen.map;
    w.glow(lantern,0,4.35);
    w.glow(screen,0,.84);
    const {roof,finish}=roofShop(w,wood,dark,copper,gold);
    const lacquer=w.mat('wood',0xf0551f,.91,1.84);
    const green=w.mat('wood',0x175654);
    for(const mat of [wood,dark,copper,gold,paper,red,lacquer,green])
        mat.onBeforeCompile=shader=>templeLight(w,shader);
    // A separate origin for every board keeps knots from lining up.
    plank.customProgramCacheKey=cap.customProgramCacheKey=()=>'kiyomizu-boards';
    for (const mat of [plank,cap,rail,post,stone,ash]) mat.onBeforeCompile=shader=>{
        templeLight(w,shader);
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            #ifdef USE_INSTANCING
                vec3 center=instanceMatrix[3].xyz;
                vec2 grain=fract(vec2(dot(center,vec3(2.35,8.31,.92)),dot(center,vec3(.73,.23,7.28))));
                vMapUv+=grain;
                vNormalMapUv+=grain;
                vRoughnessMapUv+=grain;
            #endif
        `);
        // At railing height the gaps between planks project to fractions of
        // a pixel. Filter the join instead of exposing a dotted line of voids.
        if(mat===plank || mat===cap) {
            shader.vertexShader='varying float across;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                across=uv.y;
            `);
            shader.fragmentShader='varying float across;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
                #include <map_fragment>
                float d=min(across,1.-across);
                float px=max(.001,fwidth(across));
                float joint=1.-smoothstep(.006,.021+.69*px,d);
                diffuseColor.rgb*=1.-.76*joint*min(1.,.048/px);
            `);
        }
    };
    const decks=[];
    function deck(x0,x1,z0,z1,y,alongX=true) {
        const a=x1-x0,b=z1-z0,x=x0+a/2,z=z0+b/2;
        decks.push([x0,x1,z0,z1,y]);
        box(dark,x,y-.265,z,a,.32,b);
        const n=ceil((alongX?b:a)/.33),width=(alongX?b:a)/n;
        for(let j=0;j<n;j++) {
            const s=(j+.5)*width;
            if(y===19.42) shop.board(x0+s,y,z,b,width,j);
            else box(j%7===3?cap:plank,alongX?x:x0+s,y-.069,alongX?z0+s:z,
                alongX?a:b,.138,width,0,alongX?0:Math.PI/2);
        }
        block(x,z,a,b,y-.45,y-.01);
        for(const s of [-1,1]) {
            box(wood,x,y-.39,z+s*(b*.5-.14),a+.12,.265,.32);
            box(wood,x+s*(a*.5-.14),y-.39,z,.32,.265,b+.12);
        }
    }
    const joints=new Set();
    function fence(x,z,X,Z,y,Y=y) {
        const d=hypot(X-x,Z-z),n=round(d/1.86)||1;
        const okuno=y===19.42 && Y===y;
        let prev;
        for (let i=0;i<=n;i++) {
            const u=i/n,a=lerp(x,X,u),b=lerp(z,Z,u),h=lerp(y,Y,u);
            const end=!i||i===n, r=end?.225:.137;
            const key=[a,h,b].map(t=>t.toFixed(3)).join('/');
            if(i) block(lerp(x,X,u-.5/n),lerp(z,Z,u-.5/n),abs(X-x)/n+.12,
                abs(Z-z)/n+.12,min(h,h+(y-Y)/n)-.24,h+1.08+max(0,(y-Y)/n));
            if(okuno) {
                const p=shop.post(a,h,b,end,false,x===X);
                if(prev) shop.bay(prev,p,false);
                prev=p;
            }
            if(joints.has(key)) continue;
            joints.add(key);
            if(okuno) continue;
            box(end?rail:cap,a,h+.485,b,r,1.14,r);
            box(copper,a,h+.088,b,r+.02,.13,r+.02);
            if(end) {
                const profile=[[1.03,.15],[1.09,.15],[1.13,.102],[1.16,.102],
                    [1.19,.13],[1.22,.096],[1.27,.118],[1.33,.103],[1.41,.011]];
                for(let j=1;j<profile.length;j++) {
                    const [lo,r0]=profile[j-1],[hi,r1]=profile[j];
                    beam(j===3?gold:copper,[a,h+lo,b],[a,h+hi,b],r0,r1,16);
                }
            }
        }
        if(okuno) return;
        for (const [h,size] of [[.16,.16],[.54,.094],[.94,.135]]) {
            box(rail,(x+X)/2,(y+Y)/2+h,(z+Z)/2,hypot(d,Y-y)+.09,size,size,
                0,x===X?-Math.PI/2:0,Math.atan2(Y-y,d));
        }
    }
    function foot(x,z,top,r=.32,base=soil(x,z)+.21) {
        if (base>=top) return;
        shop.cut(shop.m.stone,x,base-.63,z,r*2.84,1.26,r*2.84,.017);
        shop.cut(shop.m.stone,x,base-.013,z,r*2.58,.137,r*2.58,.011);
        shop.shaft(shop.m.pillar,x,base,z,top-base,r,r*.96);
        shop.cut(shop.m.tie,x,top-.14,z,r*2.34,.27,r*2.34,.006);
        block(x,z,2*r,2*r,base,top);
        block(x,z,2.84*r,2.84*r,base-1.26,base+.06);
    }
    // Stacked bearing blocks, cantilevered arms and through beams.
    function column(x,y,z,h,s,m=wood) {
        const okuno=y===19.42;
        if(okuno) shop.shaft(shop.m.pillar,x,y,z,h,s*.266,s*.245);
        else beam(m,[x,y,z],[x,y+h,z],s*.266,s*.245,12);
        block(x,z,s*.535,s*.535,y,y+h);
        block(x,z,1.96*s,.46*s,y+h-1.18*s,y+h);
        block(x,z,.47*s,2.1*s,y+h-1.18*s,y+h);
        for(const dy of [.075,h-1.25*s]) {
            if(okuno) shop.shaft(shop.m.bronze,x,y+dy,z,.114*s,s*.279);
            else beam(copper,[x,y+dy,z],[x,y+dy+.114*s,z],s*.279,s*.279,12);
        }
        for(let j=0;j<3;j++) {
            const v=y+h-(1.07-.368*j)*s;
            if(okuno) {
                shop.cut(shop.m.pillar,x,v,z,.647*s,.223*s,.647*s);
                shop.cut(shop.m.tie,x,v+.156*s,z,(1.03+.43*j)*s,.15*s,.29*s);
                shop.cut(shop.m.tie,x,v+.17*s,z,.31*s,.21*s,(1.17+.45*j)*s);
                continue;
            }
            box(dark,x,v,z,.647*s,.223*s,.647*s);
            box(m,x,v+.156*s,z,(1.03+.43*j)*s,.15*s,.29*s);
            box(m,x,v+.17*s,z,.31*s,.21*s,(1.17+.45*j)*s);
        }
    }
    landmarks(w);
    // Recess the lit screens behind the existing wooden slats of the GLB.
    for(const s of [-1,1]) box(screen,s*8.25,18.56,4.99,2.51,2.91,.009);
    for(let i=0;i<4;i++) box(screen,-16.69,18.45,.04-3.4*i,.018,3.71,3.16);
    // Open returns from the two hafu. The eastern apron follows the bend
    // to Amida-do, then climbs eighteen steps to the smaller viewing deck.
    deck(-26,-18.6,3.07,12,16);
    deck(18.6,26,8,12,16);
    deck(-52,-48,26,28,19.42,false);
    deck(-60,-48,28,46,19.42,false);
    deck(-68.36,-60,43.51,46,19.42,false);
    fence(-48,26,-48,45.89,19.42);
    // The mountain walk leaves through the south return of Okuno-in.
    fence(-68.24,45.89,-59.5,45.89,19.42);
    fence(-56.5,45.89,-48,45.89,19.42);
    fence(-68.24,43.51,-68.24,45.89,19.42);
    fence(-60,28,-52,28,19.42);
    fence(-52,12,-52,17,16);
    fence(-48,12,-48,17,16);
    fence(-52,26,-52,28,19.42);
    for(const x of [-52,-48]) fence(x,17,x,26,16,19.42);
    for(const [a,b] of [[-48,-32],[-28,-18.6],[18.6,22]]) fence(a,12,b,12,16);
    fence(18.6,8,26,8,16);
    for(const x of [-25.71,-22.4,-19.05]) foot(x,3.31,15.74,.195);
    for(const [a,b] of [[-26,-18.6],[18.6,26]]) {
        const n=ceil((b-a)/3.5);
        for(let j=0;j<=n;j++) {
            const x=lerp(a+.26,b-.26,j/n);
            for(const z of [8.31,11.69]) foot(x,z,15.74,.195);
            box(post,x,15.49,10,.26,.32,4.18);
        }
    }
    // Through ties pick up the outermost stage posts and both side grids.
    for(const sign of [-1,1]) {
        for(const y of [8.02,10.10,12.18,14.26]) {
            const x=sign*13.6;
            box(post,x,y,14.17,8.95,.31,.238);
            block(x,14.17,8.95,.238,y-.155,y+.155);
            box(post,sign*9.72,y+.383,16.28,.25,.30,4.77);
            block(sign*9.72,16.28,.25,4.77,y+.23,y+.54);
        }
    }
    for(let i=0;i<18;i++) {
        const y=16+.19*(i+1);
        box(wood,-50,y-.23,17.25+i*.5,4,.46,.502);
        box(plank,-50,y-.04,17.25+i*.5,4.06,.08,.56);
        block(-50,17.25+i*.5,4,.5,y-.46,y-.001);
    }
    for(const x of [-51.77,-48.23]) {
        for(const z of [13,16,19,22,25,27.5]) foot(x,z,15.73+.38*max(0,min(9,z-17)),.19);
        box(wood,x,17.21,21.5,.19,.25,9.86,-Math.atan(.38));
    }
    // The outer two bays span the spring. Their tie beams bridge the gap
    // above the little stone gable rather than running through its troughs.
    for(const x of [-57.7,-55.28,-52.3,-48.5]) {
        box(post,x,18.91,37,.43,.6,18);
        block(x,37,.43,18,18.6,19.26);
        for(const z of [28.57,32.4,43.37,45.48]) {
            // Two posts bear on the spring's retaining wall, clear of its facing.
            const sill=x===-48.5 && z>31 && z<45 ? 8.49 : undefined;
            foot(x,z,18.86,.26,sill);
        }
        for(const h of [10.87,14.71,17.93]) {
            box(post,x,h,37,.244,.36,17.7);
            block(x,37,.244,17.7,h-.18,h+.18);
        }
    }
    for(const z of [28.57,32.4,43.37,45.48]) for(const y of [11.24,15.08,18.3]) {
        box(post,-53.1,y,z,9.91,.32,.22);
        block(-53.1,z,9.91,.22,y-.16,y+.16);
    }
    // Recessed front, lattice doors and painted bracket complexes of Okuno-in.
    // The gallery level and its cantilever share the very same plank deck.
    function sanctuary(x,y,z,a,b,{cross=false,paint=wood,slate=false,porch=0,bays=5,hipped=false}={}) {
        const u=cross?b:a,v=cross?a:b,front=v+porch,centre=porch/2;
        const local=(m,i,h,j,A,H,B)=>cross?box(m,x+j,y+h,z+i,B,H,A):box(m,x+i,y+h,z+j,A,H,B);
        const solid=(i,j,A,B,lo,hi)=>cross?block(x+j,z+i,B,A,y+lo,y+hi):block(x+i,z+j,A,B,y+lo,y+hi);
        box(stone,x,y-.57,z,2*a,1.14,2*b);
        box(paper,x,y+2.15,z,2*a-.33,4.3,2*b-.33);
        block(x,z,2*a+.32,2*b+.32,y-1.17,y+4.46);
        local(dark,0,4.41,centre,2*u+.94,.55,2*v+porch+.81);
        solid(0,centre,2*u+1.3,2*v+porch+1,4,4.87);
        for(const s of [-1,1]) {
            const face=s<0?-v:front;
            for(let i=-bays/2;i<=bays/2;i++) {
                const t=i*u*2/bays;
                column(x+(cross?face:t),y,z+(cross?t:face),4.44,.85,porch?post:paint);
                for(let k=0;k<3;k++) {
                    local(k===1?green:paint,t,3.91+k*.236,face+s*(.19+.21*k),.33,.22,.88);
                    local(k===1?paint:green,t,4.05+k*.236,face+s*(.53+.21*k),.72+k*.16,.137,.19);
                }
            }
            for(let i=-(bays-1)/2;i<=(bays-1)/2;i++) {
                const t=i*u*2/bays,width=2*u/bays-.16;
                local(porch?post:dark,t,1.55,v*s,width,3.1,.24);
                if(!porch || abs(i)<2) {
                    local(s>0 ? screen : dark,t,1.48,v*s+s*.13,width-.21,2.76,.14);
                    for(let j=-5;j<=5;j++) local(green,t+j*(width-.26)/11,1.48,v*s+s*.23,.065,2.72,.07);
                    for(let j=-4;j<=4;j++) local(porch?green:post,t,1.48+j*.293,v*s+s*.26,width-.16,.054,.065);
                    for(const d of [-1,1]) local(gold,t+d*width*.432,1.51,v*s+s*.27,.091,.23,.11);
                }
                if(i<(bays-1)/2) local(paint,t+u/bays,1.51,v*s,.27,3.12,.28);
                local(paint,u*s,2.1,i*v*2/bays,.26,4.21,.26);
            }
            for(const h of [.23,2.95,3.96,4.37]) {
                local(paint,0,h,s*v,2*u+.3,.189,.29);
                local(paint,s*u,h,centre,.23,.189,2*v+porch);
            }
            // Shutters and a white transom on the exposed side bay.
            if(cross) {
                for(let j=-1;j<=1;j++) {
                    const t=j*v*.66;
                    local(porch ? screen : dark,s*u,1.63,t,.21,2.72,v*.59);
                    for(let k=-5;k<=5;k++)
                        local(post,s*(u+.12),1.63,t+k*v*.051,.052,2.69,.073);
                    for(const h of [.35,1.58,2.89])
                        local(paint,s*(u+.15),h,t,.092,.102,v*.61);
                }
            }
            if(porch && s>0) {
                local(paper,0,3.57,front,2*u,.87,.18);
                local(paint,0,3.1,front,2*u+.48,.24,.33);
                local(paint,0,3.95,front,2*u+.48,.19,.34);
                solid(0,front+.42,2*u+.58,1.36,2.97,4.91);
            }
        }
        roof(x+(cross?centre:0),y+4.69,z+(cross?0:centre),u+2.28,v+centre+2.18,
            porch?4.81:3.91,{cross,slate,peak:porch?.29:hipped?.18:.56,hip:porch||hipped?0:.5});
    }
    // Small roofed lanterns and open shutters on the recessed front.
    for(const z of [30.16,41.84]) {
        box(dark,-57.24,23.12,z,.16,1.94,.11);
        beam(lantern,[-57.24,21.92,z],[-57.24,22.74,z],.304,.304,12);
        for(let i=0;i<=7;i++) {
            const h=21.91+i*.116;
            beam(copper,[-57.24,h,z],[-57.24,h+(i%7?.019:.074),z],i%7?.311:.357);
        }
        block(-57.24,z,.71,.71,21.91,23.91);
    }
    // Front column line -63.66 + 4.70 + 3.68 = -55.28, rail centre -48.
    sanctuary(-63.66,19.42,36,4.7,7.51,{cross:true,porch:3.68,paint:post});
    // Shaka-do and Amida-do face west across a shared stone apron.
    sanctuary(-48.4,16.65,-8.4,4.32,4.85,{cross:true,hipped:true,bays:3});
    sanctuary(-57.5,16,10.4,4.32,5.05,{cross:true,slate:true,bays:3,paint:lacquer});
    // Asakura-do, Tamura-do and Kyo-do step back behind the parapet.
    sanctuary(33,16,-6.7,5.59,4.83,{bays:3,slate:true});
    sanctuary(66,16,-9,7.58,5.91,{paint:red,slate:true});
    sanctuary(85,16,-10.3,5.8,5.7,{paint:lacquer,slate:true});
    function pagoda(x,y,z,scale,slate) {
        const part=(m,u,h,v,a,b,d)=>box(m,x+u*scale,y+h*scale,z+v*scale,a*scale,b*scale,d*scale);
        const solid=(r,lo,hi)=>block(x,z,2*r*scale,2*r*scale,y+lo*scale,y+hi*scale);
        part(ash,0,-.32,0,10.2,1.52,10.2);
        part(wood,0,.47,0,9.3,.31,9.3);
        solid(5.1,-1,.67);
        for(let i=0;i<3;i++) {
            const s=3.91-.48*i,h=.58+i*5.62;
            part(slate?paper:lacquer,0,h+1.97,0,2*s-.16,4.1,2*s-.16);
            solid(s+.25,h,h+5.5);
            if(i) {
                part(wood,0,h+.14,0,2*s+1.31,.34,2*s+1.31);
                solid(s+.73,h-.14,h+1.32);
            }
            for(const d of [-1,1]) {
                for(let j=0;j<4;j++) {
                    const u=(2*j/3-1)*s;
                    column(x+d*s*scale,y+h*scale,z+u*scale,4.12*scale,.83*scale,lacquer);
                    if(j>0 && j<3) column(x+u*scale,y+h*scale,z+d*s*scale,4.12*scale,.83*scale,lacquer);
                    for(let k=0;k<3;k++) {
                        const v=d*(s+.34+.33*k),dy=h+3.64+.295*k;
                        part(k===1?green:red,u,dy,v,.31,.25,1.04);
                        part(k===1?green:red,v,dy,u,1.04,.25,.31);
                        part(k===1?gold:lacquer,u,dy+.14,v+d*.31,.92,.156,.231);
                        part(k===1?gold:lacquer,v+d*.31,dy+.14,u,.231,.156,.92);
                    }
                }
                for (const t of [.15,1.09,3.1,4.13]) {
                    part(red,0,h+t,d*s,2*s+.38,.172,.224);
                    part(red,d*s,h+t,0,.224,.172,2*s+.38);
                }
                for(const t of [.51,1.07]) {
                    if(!i) continue;
                    part(lacquer,0,h+t,d*(s+.56),2*s+1.31,.125,.14);
                    part(lacquer,d*(s+.56),h+t,0,.14,.125,2*s+1.31);
                }
                if(i) for(let j=-5;j<=5;j++) {
                    const u=j*(s+.56)/5;
                    part(red,u,h+.77,d*(s+.56),.099,.94,.099);
                    part(red,d*(s+.56),h+.77,u,.099,.94,.099);
                }
                for(const along of [true,false]) {
                    const panel=(m,u,v,t,a,b,c)=>along?part(m,u,h+t,d*v,a,b,c):part(m,d*v,h+t,u,c,b,a);
                    for(const j of [-1,0,1]) {
                        const mid=j*2*s/3, width=2*s/3-.35;
                        panel(j?(slate?paper:lacquer):dark,mid,s,1.69,width,2.83,.12);
                        if(j && !slate) {
                            panel(screen,mid,s+.09,2.3,width-.19,1.22,.08);
                            for(const k of [-1,0,1]) panel(red,mid+k*width*.24,s+.15,2.3,.105,1.23,.09);
                            panel(red,mid,s+.15,2.33,width,.13,.09);
                        }
                        if(!j) {
                            for(let k=-3;k<=3;k++) panel(lacquer,mid+k*width/7,s+.1,1.69,.096,2.84,.11);
                            for(const t of [.71,1.74,2.67]) panel(red,mid,s+.17,t,width,.111,.093);
                        }
                    }
                }
            }
            part(red,0,h+4.26,0,2*s+2,.47,2*s+2);
            solid(s+1.55,h+3.49,h+4.71);
            roof(x,y+(h+4.48)*scale,z,(s+2.91)*scale,(s+2.91)*scale,2.98*scale,{slate,peak:0,hip:0});
        }
        const mast=(m,h,H,r,R)=>beam(m,[x,y+h*scale,z],[x,y+H*scale,z],r*scale,R*scale,12);
        mast(copper,18.48,25.4,.195,.068);
        mast(copper,18.62,19.1,.91,.46);
        mast(gold,19.08,19.29,.51,.37);
        for (let j=0;j<9;j++) {
            const h=19.4+j*.53,r=.73-j*.048;
            mast(copper,h,h+.12,r,r*.83);
            mast(gold,h+.12,h+.16,r*.8,r*.75);
        }
        mast(gold,25,25.74,.197,.002);
        solid(.74,18,23.84);
        solid(.22,23.84,25.74);
    }

    pagoda(koyasu.x,koyasu.y,koyasu.z,15/25.74,false);
    pagoda(121,court,-13,31/25.74,true);

    // Paving, squared stone revetments and recessed gutter between parapet
    // and walk. The top of each terrace is also its navigation plane.
    const granite=w.mat('stone',0x85847d,1.75,.82),joint=w.mat('stone',0x464841);
    function paving(l,r,f,b,h,spacing=1.85) {
        const nx=ceil((r-l)/spacing),nz=ceil((b-f)/spacing),a=(r-l)/nx,d=(b-f)/nz;
        box(granite,(l+r)/2,h-.38,(f+b)/2,r-l,.69,b-f);
        for(let i=0;i<nx;i++) for(let j=0;j<nz;j++)
            box(Math.sin(i*76.21+j*18.19)>.94?stone:ash,l+(i+.5)*a,h-.074,f+(j+.5)*d,a-.018,.148,d-.016);
        decks.push([l,r,f,b,h]);
    }
    const facing=[w.mat('stone',0xb6b7ad,1.18,.93),ash,stone,granite,
        w.mat('stone',0x9fa69d,1.24,.88)];
    function wall(x,z,X,Z,top,rows,guard=true) {
        const dx=X-x,dz=Z-z,len=hypot(dx,dz),nx=-dz/len,nz=dx/len;
        function course(m,t,h,offset,a,b,c) {
            box(m,x+t*dx+nx*offset,h,z+t*dz+nz*offset,dx?a:c,b,dx?c:a);
        }
        course(joint,.5,top-rows*.25,-.36,len,rows*.5,.72);
        for(let i=0;i<rows;i++) {
            const n=ceil(len/1.18)+i%2;
            let left=0;
            for(let j=0;j<n;j++) {
                // Broken joints and individually projecting stone faces.
                const u=Math.sin(13.12*i+41.83*j);
                const right=len*(j+1+(j===n-1?0:.26*u))/n;
                const shade=Math.floor(5*(.5+.499*Math.sin(8.51*i+31.95*j+u*7)));
                course(facing[shade],(left+right)/(2*len),top-.25-i*.5,i*.077-.23+.067*u,
                    right-left-.038,.466,.84+i*.155);
                left=right;
            }
        }
        course(ash,.5,top+.06,0,len,.19,.61);
        course(joint,.5,top+.012,-.48,len,.035,.28);
        course(granite,.5,top+.06,-.69,len,.135,.14);
        if(guard) {
            const n=ceil(len/2.34);
            for(let i=0;i<=n;i++) {
                course(stone,i/n,top+.53,0,.24,1,.24);
                course(ash,i/n,top+1.04,0,.31,.12,.31);
            }
            for(const y of [.39,.88]) course(ash,.5,top+y,0,len,.14,.18);
            if(rows>20) for(let j=0;j<n*5;j++)
                course(ash,(j+.5)/(n*5),top+.47,0,.105,.82,.14);
        }
        block((x+X)/2,(z+Z)/2,abs(dx)+.46,abs(dz)+.46,top-rows*.5,top+(guard?1:.13));
        // Follow the batter below the parapet so a low flight stops at
        // the exposed stones rather than at the vertical plane behind them.
        for(let i=0;i<rows;i++) {
            const offset=.19+i*.155;
            block((x+X)/2+nx*offset,(z+Z)/2+nz*offset,
                abs(dx)+.27,abs(dz)+.27,top-(i+1)*.5,top-i*.5);
        }
    }
    // The northern stair (OSM path 49) straightens under the existing
    // Hondo eaves. Its gate is set back onto the upper landing.
    // Register the raised haiden deck before the paving beneath it.
    const hx=5.8,hz=-28.7;
    deck(hx-4.63,hx+4.63,hz-2.85,hz+2.85,jishu.y+.29);
    for(const [l,r,f,b,h] of courts) paving(l,r,f,b,h);
    for(const a of ascents) {
        const pitch=(a.base-a.top)/a.n;
        for(let i=0;i<a.n;i++) {
            const front=a.base-i*pitch, h=lerp(16,a.y,(i+1)/a.n);
            box(i%3?ash:stone,a.x,h-.29,front-pitch/2,a.width,.58,pitch-.008);
            box(granite,a.x,h-.08,front-.03,a.width,.14,.07);
            decks.push([a.x-a.width/2,a.x+a.width/2,front-pitch,front,h]);
        }
        for(const s of [-1,1]) {
            const x=a.x+s*(a.width/2-.08);
            fence(x,a.base,x,a.top,16,a.y);
            w.lantern(x+s*.9,16,a.base+.16,1.1);
        }
    }
    wall(-18,jishu.top,-15.9,jishu.top,jishu.y,8,false);
    wall(-12.3,jishu.top,16,jishu.top,jishu.y,8,false);
    wall(-61,jizo.top,-40.1,jizo.top,jizo.y,2,false);
    wall(-37.1,jizo.top,-36,jizo.top,jizo.y,2,false);

    // Jishu's red myojin torii. Inclined posts carry a projecting nuki
    // and the curved double lintel with a dark weather cap.
    const tx=jishu.x,ty=jishu.y,tz=-26.3;
    for(const s of [-1,1]) {
        const x=tx+2.26*s;
        beam(lacquer,[x,ty,tz],[x-.21*s,ty+5.6,tz],.34,.31,12);
        box(stone,x,ty+.16,tz,.9,.32,.9);
        box(dark,x,ty+.44,tz,.72,.31,.72);
        box(lacquer,x-.21*s,ty+5.46,tz,.77,.29,.79);
        block(x-.1*s,tz,1,.9,ty,ty+5.6);
    }
    box(lacquer,tx,ty+4.31,tz,6.15,.33,.26);
    box(dark,tx,ty+4.93,tz,.69,1.31,.37);
    for(const s of [-1,1]) box(gold,tx+s*.29,ty+4.94,tz,.04,1.26,.4);
    for(let i=-5;i<=5;i++) {
        const u=i*.76,h=ty+5.68+.49*(i/5)**4,ang=Math.atan(.516*(i/5)**3);
        box(lacquer,tx+u,h,tz,.83/Math.cos(ang),.4,.7,0,0,ang);
        box(copper,tx+u,h+.27,tz,.86/Math.cos(ang),.18,.91,0,0,ang);
    }
    block(tx,tz,8.4,.94,ty+4.1,ty+6.54);

    // Honden and shamusho flank a lower open-sided worship pavilion.
    sanctuary(6.1,ty,-39.5,4.21,4.03,{paint:lacquer,bays:3});
    sanctuary(-10.2,ty,-45.1,3.56,5.69,{cross:true,slate:true,bays:3,paint:red});
    for(const s of [-1,1]) {
        const z=hz+s*2.39;
        for(const i of [-3,-1,1,3]) column(hx+1.39*i,ty+.29,z,3.04,.61,lacquer);
        box(red,hx,ty+3.25,z,9.11,.29,.3);
        box(lacquer,hx+s*4.17,ty+3.26,hz,.29,.33,5.22);
        for(const d of [-1,1]) {
            const x=hx+d*2.76;
            beam(lantern,[x,ty+2.16,z],[x,ty+2.94,z],.264,.264,12);
            for(const h of [2.16,2.94]) box(dark,x,ty+h,z,.5,.09,.5);
            block(x,z,.54,.54,ty+2.11,ty+3.01);
        }
        fence(hx+s*4.51,hz-2.69,hx+s*4.51,hz+2.69,ty+.29);
    }
    block(hx,hz,9.14,5.3,ty+3.07,ty+3.5);
    roof(hx,ty+3.55,hz,5.47,3.73,2.45,{peak:.63});
    for(const [x,z] of [[-.9,-37],[13.1,-37],[-3.4,-31.5],[-3.4,-46]]) w.lantern(x,ty,z,1.14);
    // The smaller Inari sanctuary closes the northern end of path 45.
    const ix=.4,iz=-50.5;
    box(stone,ix,ty+.29,iz,3.39,.58,3.22);
    box(wood,ix,ty+.62,iz,3.5,.21,3.36);
    box(red,ix,ty+1.91,iz,2.64,2.45,2.3);
    block(ix,iz,3.5,3.36,ty,ty+3.25);
    for(const s of [-1,1]) {
        box(dark,ix+s*.49,ty+1.86,iz+1.16,.93,2.12,.09);
        box(gold,ix+s*.16,ty+1.86,iz+1.23,.11,.23,.06);
        for(const d of [-1,1]) column(ix+s*1.39,ty+.69,iz+d*1.21,2.47,.45,lacquer);
    }
    roof(ix,ty+3.25,iz,2.35,2.16,1.68,{gableEnd:true,cross:true});
    // The love stone and the paired posts of the votive tablet rack.
    box(stone,1,ty+.26,-31.2,.86,.61,.65,0,.21,.09);
    block(1,-31.2,.97,.85,ty,ty+.66);
    for(const x of [-11,-7]) box(post,x,ty+1.1,-34,.18,2.2,.18);
    box(dark,-9,ty+2.2,-34,4.8,.18,.95);
    block(-9,-34,4.81,.96,ty,ty+2.31);
    for(let row=0;row<3;row++) {
        box(wood,-9,ty+1.92-.48*row,-34,4,.1,.14);
        for(let i=0;i<12;i++) box(cap,-10.74+.315*i,ty+1.74-.48*row,-33.87,
            .27,.27,.06,0,0,.14*Math.sin(i*7+row));
    }

    // West-facing Jizo shelters. The long altar holds one hundred small
    // stone effigies on four offset shelves, the upper one a single Jizo.
    function jizoHall(x,y,z,a,b,rows,cols) {
        box(stone,x,y+.21,z,2*a,.42,2*b);
        box(wood,x,y+.48,z,2*a+.1,.15,2*b+.12);
        box(post,x-a,y+1.65,z,.14,2.77,2*b);
        for(const s of [-1,1]) {
            box(wood,x,y+1.62,z+s*b,2*a,2.83,.16);
            for(const d of [-1,1]) column(x+d*a,y,z+s*b,2.99,.57,post);
        }
        box(dark,x,y+2.99,z,2*a+.45,.22,2*b+.47);
        block(x,z,2*a+.38,2*b+.38,y-.13,y+3.12);
        roof(x,y+3.12,z,b+.87,a+.89,1.57,{cross:true,slate:true});
        for(let r=0;r<rows;r++) {
            const dx=x+a*.57-r*.47,h=y+.72+r*.49,k=rows>1?1:3.8;
            box(granite,dx,h-.08,z,rows>1?.52:1.04,.16,2*b-.22);
            for(let i=0;i<cols;i++) {
                const dz=z+(i-(cols-1)/2)*(2*b-.48)/cols;
                beam(stone,[dx,h,dz],[dx,h+.28*k,dz],.112*k,.091*k,8);
                beam(ash,[dx,h+.27*k,dz],[dx,h+.43*k,dz],.09*k,.07*k,8);
                box(red,dx+.096*k,h+.216*k,dz,.026*k,.14*k,.142*k);
            }
        }
    }
    jizoHall(-62.4,16,-1.2,1.85,3.13,4,25);
    jizoHall(-55.8,jizo.y,-18.8,1.52,1.59,1,1);
    paving(-63,-52,-2,17,16);
    paving(-52,-44,5,12,16);
    paving(-44,-40,8,12,16);
    paving(-40,-26,5,12,16);
    paving(-52,-48,12,17,16);
    wall(-48,12,-32,12,16,9,false);
    wall(-28,12,-26,12,16,9,false);
    // Raised stone plinth of Shaka-do, with three broad approach treads.
    paving(-54,-43,-14,-3,16.65);
    for(let i=0;i<3;i++) paving(-43+i*.45,-42.55+i*.45,-11,-6,16.65-(i+1)*.1625);
    paving(-63,-25,-14,-2,16);
    wall(-25,-14,-36,-14,16,6,false);
    wall(-61,-14,-63,-14,16,6,false);
    wall(-63,17,-52,17,16,7,false);
    wall(-25,-6,-25,-2,16,6,false);
    // Upper approach, then the lower tower court. Leave the existing
    // 34-step descent at x=96..110 unobstructed between them.
    paving(34,95,-23,4,16);
    paving(34,39,4,12,16);
    wall(26,12,39,12,16,23);
    // Quoins fill the stepped outside corner of the two battered faces.
    for(let i=0;i<23;i++) {
        const size=.27+i*.155;
        box(facing[i%5],39+size/2,15.75-.5*i,12+size/2,size,.475,size);
        block(39+size/2,12+size/2,size,size,15.5-.5*i,16-.5*i);
    }
    wall(39,12,39,4,16,26);
    wall(39,4,95,4,16,28);
    wall(95,4,95,-21,16,22);
    for(const x of [39,55,73,91]) w.lantern(x,16,2.72,1.14);
    for(const [x,z] of [[43,-30],[63,-30],[82,-30]]) {
        w.lantern(x,soil(x,z),z,1.3);
    }
    wall(95,-21,95,-37,16,12);
    wall(95,-43,95,-52,16,12);
    // Trim the high paving at the bottom risers. Leaving a full slab
    // under the threshold causes the foot of the stairs to flicker.
    const front=gateX+7.2+13*.32, rear=gateX-4.24-13*.32;
    paving(109,160,-34,gateZ-2.77,court);
    paving(109,160,gateZ+2.77,10,court);
    paving(109,rear,gateZ-2.77,gateZ+2.77,court);
    paving(front,160,gateZ-2.77,gateZ+2.77,court);
    paving(110,120,-37,-34,court);
    wall(109,10,160,10,court,12);
    // Lower planted bench and return walls flank the valley face.
    wall(108,14,160,14,4.12,8,false);
    wall(108,10,108,14,4.12,8,false);
    wall(160,14,160,10,4.12,8,false);
    wall(160,-34,120,-34,court,9,false);
    wall(109,-34,109,10,court,10);
    wall(160,10,160,6,court,11);
    wall(160,-2,160,-16,court,11);
    wall(160,-26,160,-34,court,11);
    paving(171.4,183,-34,10,4.48);
    for(const [lo,hi] of [[-34,-26],[-16,-2],[6,10]]) paving(160,171.4,lo,hi,4.48);
    wall(160,10,183,10,4.48,10);
    wall(183,10,183,-16,4.48,10);
    wall(183,-26,183,-34,4.48,10);
    for(const z of [2,-21]) {
        const width=z===2?8:10;
        for(let i=0;i<30;i++) {
            const x=160+i*.38,h=court-(i+1)*.18;
            const depth=h-4.18;
            box(i%4?stone:ash,x+.19,h-depth/2,z,.38,depth,width);
            for(const d of [-1,1]) {
                const v=z+d*(width/2-.02);
                for(let j=0;j<ceil(depth/.54);j++) {
                    const pitch=depth/ceil(depth/.54);
                    box(j%3?granite:stone,x+.19,h-(j+.5)*pitch,v,.374,pitch-.012,.31);
                }
            }
            decks.push([x,x+.38,z-width/2,z+width/2,h]);
        }
        for(const d of [-1,1]) fence(160,z+d*(width/2-.19),171.4,z+d*(width/2-.19),court,4.48);
    }
    // Sai-mon has thirteen .162 m risers on BOTH sides, with different
    // porch projections. Match the authored GLB, including the top landing.
    // A single raster cell can cover three treads of the imported base.
    // Use exact boxes here so a walker never hits the third riser early.
    block(gateX,gateZ,8.48,15.36,court-.4,threshold);
    block(gateX+5.72,gateZ,2.96,6.22,court-.4,threshold);
    for(const d of [-1,1]) {
        const edge=gateX+(d>0?7.2:-4.24);
        for(let i=0;i<13;i++) block(edge+d*(i+.5)*.32,gateZ, .32,5.54,court-.4,threshold-(i+1)*.162);
        for(const s of [-1,1]) {
            const z=gateZ+s*2.71;
            const end=edge+d*4.16;
            if(d>0) fence(edge,z,end,z,threshold,court);
            else fence(end,z,edge,z,court,threshold);
        }
    }
    // Low stone edging around the planting beds interrupts the paved court.
    for(const [x,z] of [[132,-13],[114,-24],[152,-28],[126,-26],[157,-9],[137,-8]]) {
        for(const d of [-1,1]) {
            box(ash,x+d*1.38,court+.14,z,.22,.28,2.98);
            box(ash,x,court+.14,z+d*1.38,2.56,.28,.22);
        }
        box(joint,x,court+.082,z,2.56,.16,2.56);
    }
    for(const [x,z,h] of [[95,-40,16],[110,-40,court],[132,2,court],[175,-21,4.48]]) {
        for(const d of [-1,1]) w.lantern(x,h,z+d*3.52,1.21);
    }
    // A granite water table wraps the stepped podium of Sai-mon.
    for(const d of [-1,1]) {
        for(let j=0;j<10;j++) {
            const z=gateZ-7.68+(j+.5)*1.536;
            if(abs(z-gateZ)>3.8) box(stone,gateX+d*4.24,threshold-.13,z,.24,.25,1.526);
        }
        for(let j=0;j<6;j++) box(ash,gateX-4.24+(j+.5)*8.48/6,
            threshold-.13,gateZ+d*7.68,8.48/6-.014,.26,.27);
    }
    // Three-bay Nio-mon. Open centre beneath a railed upper storey.
    for(const x of [172,175,178]) for(const z of [-26,-23,-19,-16])
        column(x,4.48,z,5.95,1.39,lacquer);
    for(const d of [-1,1]) {
        const z=-21+d*3.5;
        box(red,175,7.08,z,5.81,5.2,2.97);
        block(175,z,6.1,3.02,4.48,10.45);
        for(const x of [171.96,178.04]) {
            box(dark,x,6.91,z,.18,4.02,2.62);
            for(let i=-5;i<=5;i++) box(lacquer,x,6.91,z+i*.241,.29,4.11,.087);
        }
    }
    box(red,175,10.38,-21,8.75,.51,12.02);
    box(paper,175,11.98,-21,5.94,3.16,9.94);
    block(175,-21,8.75,12.02,10.11,13.68);
    for(const d of [-1,1]) {
        for(const z of [-26,-23,-19,-16]) column(175+d*3,10.54,z,3.41,.87,lacquer);
        for(const h of [10.91,11.53]) {
            box(red,175+d*4.22,h,-21,.16,.15,11.91);
            box(red,175,h,-21+d*5.88,8.6,.15,.16);
        }
        for(let i=-6;i<=6;i++) box(lacquer,175+d*4.22,11.14,-21+i*.97,.12,1.18,.12);
        for(const z of [-24.5,-21,-17.5]) {
            box(dark,175+d*3,11.98,z,.21,2.41,2.66);
            for(let j=-4;j<=4;j++) box(red,175+d*3.13,11.98,z+j*.27,.12,2.41,.096);
        }
    }
    for(const d of [-1,1]) {
        for(let j=-4;j<=4;j++) box(lacquer,175+j,11.14,-21+d*5.88,.12,1.18,.12);
        for(const h of [5.21,8.77,9.72,13.39]) {
            box(red,175,h,-21+d*5,6.68,.22,.26);
            if(h>8) box(red,175+d*3,h,-21,.26,.22,10.36);
        }
        for(const x of [173.5,176.5]) {
            box(dark,x,7.16,-21+d*5.03,2.61,3.61,.13);
            for(let j=-4;j<=4;j++) box(lacquer,x+j*.267,7.16,-21+d*5.14,.1,3.57,.13);
        }
    }
    roof(175,13.96,-21,7.87,5.39,4.32,{cross:true});
    // Six-post belfry north of the gate, bronze bell and suspended striker.
    for(const x of [139,142,145]) for(const z of [-26,-21]) column(x,court,z,4.96,1.11,lacquer);
    box(wood,142,14.66,-23.5,7.41,.46,.49);
    for(const [a,b,r,R] of [[11,11.23,1.13,1.09],[11.23,13.1,1.04,.94],[13.1,13.52,.94,.46],[13.52,14.63,.14,.14]])
        beam(copper,[142,a,-23.5],[142,b,-23.5],r,R,24);
    for(const t of [11.39,12.29,12.51,13.03]) beam(gold,[142,t,-23.5],[142,t+.045,-23.5],1.052);
    block(142,-23.5,2.24,2.24,11,14.63);
    beam(wood,[142,11.89,-22.34],[142,11.89,-18.62],.17);
    for(const z of [-21.92,-19.14]) beam(dark,[142,11.89,z],[142,15.81,z],.033);
    roof(142,14.97,-23.5,5.14,4.25,3.19,{gableEnd:true,slate:true});
    // Koyasu-to stands on the crest, with a northern viewing apron and
    // open east, west and south landings for the circumambulatory path.
    const crest=koyasu.y;
    paving(1.6,15.6,206.6,220.6,crest,1.17);
    wall(7,206.6,1.6,206.6,crest,11);
    wall(15.6,206.6,10.2,206.6,crest,11);
    for(const x of [1.6,15.6]) {
        const side=x<8 ? 1 : -1;
        for(const [a,b] of [[206.6,212],[215.2,220.6]])
            wall(x,side>0?a:b,x,side>0?b:a,crest,9);
        w.lantern(x+side*1.08,crest,208.23,1.07);
    }
    wall(1.6,220.6,7,220.6,crest,8);
    wall(10.2,220.6,15.6,220.6,crest,8);
    // Taisan-ji: a stepped platform with a recessed approach on the north.
    paving(21.6,45,222,245,taisan.y,1.6);
    sanctuary(taisan.x,taisan.y,taisan.z,9.46,7.24,{paint:wood,slate:true});
    wall(31,222,21.6,222,taisan.y,10);
    wall(45,222,35.6,222,taisan.y,10);
    for(const s of [-1,1]) {
        w.lantern(taisan.x+s*3,taisan.y,223,1.15);
        fence(taisan.x+s*2.12,214,taisan.x+s*2.12,222,crest,taisan.y);
    }
    for(let i=0;i<20;i++)
        paving(31.13,35.47,214+.4*i,214.4+.4*i,crest+.18*(i+1),1.12);

    // A pair of roadside sanctuaries above the wooded eastern path.
    for(const [x,z] of [[-11.2,171.7],[-12,169.5]]) {
        box(stone,x,23.06,z,1.71,1.53,1.59);
        box(ash,x,23.9,z,1.85,.19,1.74);
        box(wood,x,24.52,z,1.18,1.06,1.24);
        for(const d of [-1,1]) {
            column(x+d*.56,24,z-.56,1.3,.24,lacquer);
            column(x+d*.56,24,z+.56,1.3,.24,lacquer);
            box(dark,x-.598,24.53,z+d*.235,.09,.81,.41);
            box(gold,x-.655,24.53,z+d*.09,.04,.12,.07);
        }
        roof(x,25.25,z,1.01,.97,.83,{cross:true,gableEnd:true});
        block(x,z,1.85,1.74,22.3,25.3);
    }
    for(const s of [-1,1]) {
        const z=170.6+1.31*s;
        beam(lacquer,[-15,23.7,z],[-15,26.42,z-s*.12],.137,.115,12);
        beam(dark,[-15,23.7,z],[-15,24.11,z-s*.02],.151);
        block(-15,z,.35,.44,23.58,26.53);
        beam(dark,[-15,26.65,170.6+s*1.24],[-15,26.81,170.6+s*2.12],.116);
    }
    for(const [h,len] of [[25.91,3.59],[26.48,4.02]]) box(lacquer,-15,h,170.6,.181,.19,len);
    box(dark,-15,26.65,170.6,.29,.16,2.64);
    box(gold,-15.08,26.2,170.6,.11,.45,.28);
    block(-15,170.6,.32,4.26,25.81,26.94);
    // Todoroki-mon spans the western approach, leaving the central bay open.
    const gate=49;
    roof(gate,21.12,-5,7.15,4.19,3.78,{cross:true,slate:true,gableEnd:true});
    for(const x of [gate-2,gate+2]) {
        for(const v of [-4.81,-1.87,1.87,4.81]) {
            column(x,16,-5+v,5.16,1.22,wood);
            box(green,x,20.12,-5+v,.82,.24,.68);
            box(gold,x,20.24,-5+v,.83,.062,.71);
        }
        for(const d of [-1,1]) {
            box(wood,x,18.06,-5+3.34*d,.24,4.18,2.94);
            box(dark,x,18.13,-5+3.34*d,.3,2.19,2.52);
            block(x,-5+3.34*d,.45,2.94,16,20.36);
            for(let j=-5;j<=5;j++) box(green,x,18.13,-5+3.34*d+j*.207,.38,2.22,.069);
        }
        for(const h of [19.8,20.58,21]) box(wood,x,h,-5,.45,.367,11.89);
    }
    block(gate,-5,5.38,11.89,19.58,21.12);
    shop.finish();
    const spring=otowa(w,roof);
    finish();
    return {deck:floor,spring};
    function floor(x,z,eye) {
        const dx=x-gateX,dz=abs(z-gateZ);
        const run=max(dx-7.2,-dx-4.24);
        if(run<=4.16 && dz<=2.77) return threshold-.162*ceil(max(0,run)/.32);
        if((abs(dx)<=4.24 && dz<=7.68) || (dx>=0&&dx<=7.2&&dz<=3.11)) return threshold;
        const top=mainDeck(x,z);
        if(top!=null && (eye==null || eye>top-.46)) return top;
        for(const [x0,x1,z0,z1,y] of decks)
            if (x>=x0 && x<=x1 && z>=z0 && z<=z1 && (eye==null||eye>y-.46)) return y;
        if(x>=-52 && x<=-48 && z>17 && z<26) {
            const y=16+ceil((z-17)*2)*.19;
            if (eye==null||eye>y-.46) return y;
        }
        return null;
    };
}

function mainDeck(x,z) {
    const y=9.8-z;
    if(Math.abs(x)<18.61 && y<=24 && y>=(Math.abs(x)<stageHalf ? -9.2 : -4.8)) return 16;
}

// Keep the outer jambs fixed while reallocating width to the central bays.
// Edit in mesh-local units, including the quantized GLB node scale. This
// monotone map preserves winding. Transform normals by the inverse slope.
function fitStage(mesh) {
    const g=mesh.geometry,{position:p,normal:n}=g.attributes;
    const inner=stageHalf/9.2,outer=(18.37-stageHalf)/(18.37-9.2);
    if(mesh.name.startsWith('Butai')) {
        mesh.scale.x*=inner;
        // Seat the front row at +3 m. Keep the ties and deck at their
        // authored levels and shorten only the toes below the lowest tie.
        const {y:base}=mesh.position,sy=mesh.scale.y;
        for(let i=0;i<p.count;i++) {
            const y=16+base+p.getY(i)*sy;
            if(y<2.1) p.setY(i,p.getY(i)+1.148/sy);
        }
        g.computeBoundingBox();
        g.computeBoundingSphere();
        return;
    }
    // The outside shoes move beyond their original Int16 bounds. Decode
    // before fitting so their coordinates cannot wrap to the opposite side.
    const dst=new T.BufferAttribute(new Float32Array(p.count*3),3);
    g.setAttribute('position',dst);
    const origin=mesh.position.x,scale=mesh.scale.x;
    const v=new T.Vector3();
    for(let i=0;i<p.count;i++) {
        const x=origin+p.getX(i)*scale,a=abs(x);
        dst.setXYZ(i,p.getX(i),p.getY(i),p.getZ(i));
        if(a>=18.37) continue;
        const k=a<=9.2?inner:outer;
        const u=a<=9.2?a*k:stageHalf+(a-9.2)*k;
        dst.setX(i,(Math.sign(x)*u-origin)/scale);
        v.fromBufferAttribute(n,i);
        v.x/=k;
        v.normalize();
        n.setXYZ(i,v.x,v.y,v.z);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
}

// The west return has sixteen 1.66 m bays. Remove only the two rails
// and intermediate baluster between jambs, before generating collision cells.
function westOpening(mesh) {
    const g=mesh.geometry, p=g.attributes.position, indices=g.index?.array;
    mesh.updateMatrix();
    const v=new T.Vector3(), keep=[];
    const inside=new Uint8Array(p.count);
    for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrix);
        const z=v.z+9.8;
        inside[i]=v.x>18.14 && z>7.79 && z<10.97;
    }
    for(let i=0;i<(indices?.length??p.count);i+=3) {
        const a=indices?.[i]??i,b=indices?.[i+1]??i+1,c=indices?.[i+2]??i+2;
        if(!inside[a] || !inside[b] || !inside[c]) keep.push(a,b,c);
    }
    g.setIndex(keep);
}

function landmarks(w) {
    w.load(loadGlb(sceneAssetUrl('08_kiyomizu','kiyomizu.glb'),w,{
        atlasCount:15,
        prepare(root,own) {
            const proxies=[];
            root.position.set(0,16,9.8);
            root.traverse(o=>{
                if(!o.isMesh) return;
                // The continuous terrain replaces the rectangular land patch,
                // distant city cards and the isolated camera-side post.
                if(/^(Amida-do|Watari|Otowa|Overlook|Sanju)|_skyline$/.test(o.name)) {
                    o.visible=false;
                    return;
                }
                if(/^(Butai|Engawa|Koran)/.test(o.name)) fitStage(o);
                if(/^(Butai8|Koran10)_/.test(o.name)) {
                    if(o.name==='Koran10_timber') westOpening(o);
                    proxies.push(o);
                    return;
                }
                // Opposing faces on the folded ridge share zero normals
                // in the export. Split their corners before rebuilding them.
                if(o.name==='Hiwada2_tile') {
                    o.geometry=o.geometry.toNonIndexed();
                    own(o.geometry);
                    o.geometry.computeVertexNormals();
                }
                if(o.name.startsWith('Sai-mon'))
                    o.position.add(new T.Vector3(gateX-136,threshold-5.66,gateZ+10.2));
                const m=o.material;
                o.castShadow=true;
                if(m.name==='timber') m.color.setRGB(1.16,1.19,1.24);
                if(m.name==='bark') m.color.setRGB(1.33,1.49,1.7);
                o.receiveShadow=true;
                if(o.material.isMeshStandardMaterial) {
                    o.material.envMapIntensity=1.46;
                    o.material.onBeforeCompile=shader=>templeLight(w,shader);
                }
                if(m.map) {
                    m.normalScale.setScalar(o.name.endsWith('_bark') ? .32 : .82);
                }
                if(o.name.endsWith('_paper')) {
                    o.material=m.clone();
                    own(o.material);
                    o.material.emissive.setHex(0xff9d40);
                    w.glow(o.material,0,4.7);
                }
            });
            registerGlbColliders(root,w,{
                filter:o=>o.visible && !o.name.startsWith('Sai-mon7Base'),
                cellSize:.35,layer:o=>o.name.split('_')[0]
            });
            for(const proxy of proxies) proxy.visible=false;
            return [root];
        }
    }));
}
