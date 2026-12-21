import * as T from 'three';
import { staticPatches } from './surfaces.js?v=110';

const { abs, max, min, hypot, floor, sin, cos } = Math;
const { smoothstep } = T.MathUtils;

// Each 126 m city block is split by a pair of narrower residential lanes.
// Both settlements share the fabric, but the one at Tō-ji starts on the
// temple axis, so Kushige-dōri meets the middle bay of the south gate.
const pitch = 63;
const bearing=-.17, c=cos(bearing), s=sin(bearing);
export const cityAir = `
    vec3 streetMist(float d) {
        vec3 dusk=mix(vec3(.012,.024,.065),vec3(.051,.073,.157),smoothstep(331.,857.,d));
        return mix(horizon*vec3(.6,.75,.92),dusk,night);
    }
`;
// From Higashiyama the same layer of air sits over the houses, the
// alluvial fan and the foot of the mountains behind Kyoto Tower.
export const basinAir = `
    uniform float duskMix, nightMix, lampMix, washMix;
    vec3 streetMist(float d) {
        float depth=smoothstep(310.,1120.,d);
        vec3 rose=mix(vec3(.81,.52,.69),vec3(1.16,.78,.71),depth);
        vec3 haze=horizon*mix(vec3(.6,.75,.92),rose,duskMix);
        vec3 indigo=mix(vec3(.015,.023,.064),vec3(.046,.066,.14),depth);
        return mix(haze,indigo,smoothstep(.2,1.,nightMix));
    }
`;
export const streetGrid = `
    vec2 basinGrid(vec2 p) {
        return mat2(${c},${-s},${s},${c})*(p-vec2(-26.,-2.));
    }
    float road(vec2 p) {
        vec2 d=abs(mod(p+63.,126.)-63.);
        return min(min(d.x,d.y)-5.72,60.92-max(d.x,d.y));
    }
`;

// Use a single set of pitches and gable walls for both townhouses and
// contemporary infill. On the latter flatten the ridge to a parapet.
// Close to the temple the roof also has a lip, a soffit and a first-floor
// awning. All form part of the same culled instance.
function house(close,hip=false) {
    const p=[], index=[], part=[];
    function face(kind,...points) {
        const i=part.length;
        for(const xyz of points) {
            p.push(...xyz);
            part.push(kind);
        }
        index.push(i,i+1,i+2);
        if(points.length===4) index.push(i+2,i+3,i);
    }
    for (const s of [-1,1]) {
        const xyz=(x,y,z)=>[s*x,y,s*z];
        const l=(y,z)=>xyz(-.5,y,z), r=(y,z)=>xyz(.5,y,z);
        face(0,l(0,.5),r(0,.5),r(1,.5),l(1,.5));
        face(0,r(0,.5),r(0,-.5),r(1,-.5),r(1,.5));
        if(hip) {
            // Flared eaves, a short gable above the hipped end and a
            // separate ridge cap. All pitches share the wall instance.
            const e=(x,z)=>xyz(x,1,z);
            const l=xyz(-.35,1.22,.165), r=xyz(.35,1.22,.165);
            face(1,e(-.565,.59),e(.565,.59),r,l);
            face(1,e(.565,.59),e(.565,-.59),xyz(.35,1.22,-.165),r);
            face(1,l,r,xyz(.35,1.36,0),xyz(-.35,1.36,0));
            face(0,r,xyz(.35,1.22,-.165),xyz(.35,1.36,0));
            face(2,xyz(-.37,1.34,.046),xyz(.37,1.34,.046),xyz(.37,1.41,0),xyz(-.37,1.41,0));
            continue;
        }
        face(0,r(1,.5),r(1,-.5),r(1.31,0));
        if (!close) face(1,l(1,.5),r(1,.5),r(1.31,0),l(1.31,0));
        if (!close) continue;
        for (const [h,b] of [[1,1.31],[.54,.59]]) {
            const inner=h===1?0:.43;
            const edge=(x,y)=>xyz(x*.518,y,.542);
            const tip=(x,y)=>xyz(x*.518,y,inner);
            face(2,edge(-1,h),edge(1,h),tip(1,b),tip(-1,b));
            face(3,edge(1,h-.031),edge(-1,h-.031),tip(-1,b-.031),tip(1,b-.031));
            face(3,edge(-1,h-.031),edge(1,h-.031),edge(1,h),edge(-1,h));
            for (const d of [-1,1]) {
                const sides=[edge(d,h-.031),tip(d,b-.031),tip(d,b),edge(d,h)];
                face(3,...(d===1?sides:sides.reverse()));
            }
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('part',new T.Float32BufferAttribute(part,1));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
}

function facades(w,flat) {
    return new T.ShaderMaterial({
        uniforms:{ ...w.sky, night:flat ? w.night ?? {value:0} : w.nightMix },
        vertexShader:`
            attribute float part;
            uniform vec3 sunDir, sunColor, horizon;
            uniform float night;
            ${flat?cityAir:basinAir}
            varying vec3 color, air, local;
            varying vec4 surface;
            varying float fade;
            void main() {
                vec3 size=vec3(length(instanceMatrix[0].xyz),instanceMatrix[1].y,length(instanceMatrix[2].xyz));
                float seed=fract(dot(instanceMatrix[3].xz,vec2(.69,.438)));
                bool flatTop=instanceColor.r<0.;
                vec3 v=position;
                if (flatTop) {
                    // Apartments have no projecting machiya shop awning.
                    if(part>1. && v.y<.7) v=vec3(0.,.5,0.);
                    v.y=min(v.y,1.);
                }
                vec4 p=instanceMatrix*vec4(v,1.);
                vec3 n=normalize(mat3(instanceMatrix)*(normal/size));
                if(flatTop && part>0. && n.y>.3) n=vec3(0.,1.,0.);
                vec3 paint=abs(instanceColor);
                if(part>0.) paint=part>2. ? vec3(.064,.037,.028) :
                    mix(vec3(.047,.063,.081),vec3(.19,.19,.18),seed)+.11*paint;
                ${flat?'':`
                if(part>0. && !flatTop) {
                    paint=mix(vec3(.021,.028,.036),vec3(.086,.097,.109),seed);
                    paint*=.73+.49*max(0.,dot(n,sunDir));
                }
                // Occlusion in the alley and at the foot of a wall is
                // interpolated once per vertex, outside the shadow atlas.
                if(part==0.) paint*=mix(.36,.92,min(v.y,1.));
                `}
                float d=length(cameraPosition-p.xyz);
                fade=exp(-${flat?(w.night?'.0000046':'.00000126'):'.00000084'}*d*d);
                vec3 sky=streetMist(d);
                air=sky*(1.-fade);
                vec3 day=vec3(.29,.34,.41)+sunColor*max(0.,dot(n,sunDir));
                ${flat?'':'day*=mix(vec3(1.),vec3(.93,.64,.67),duskMix);'}
                color=paint*mix(day,vec3(.062,.075,.128),night);
                local=vec3(abs(normal.x)>.95?v.z*size.z:v.x*size.x,v.y,v.z*size.z);
                surface=vec4(part,seed,flatTop?1.:0.,max(2.,floor(size.y/2.75+.5)));
                gl_Position=projectionMatrix*viewMatrix*p;
            }`,
        fragmentShader:`
            uniform float night;
            uniform float lampMix, washMix;
            varying vec3 color, air, local;
            uniform sampler2D noiseMap;
            varying vec4 surface;
            varying float fade;
            void main() {
                vec3 c=color;
                vec2 st=local.xy;
                float seed=surface.y;
                if(surface.x<.5) {
                    bool timber=surface.z<.5 && seed<.75;
                    vec2 tile=st*vec2(.34+.24*seed,surface.w);
                    float storey=floor(tile.y);
                    float row=fract(tile.y);
                    float wood=texture2D(noiseMap,tile*vec2(1.21,.22)).r;
                    vec2 mask=abs(fract(tile)-.5);
                    vec2 aa=min(fwidth(tile)*.5,vec2(.25));
                    float bay=fract(8.72*seed+dot(floor(tile),vec2(.582,.341)));
                    float lit=step(.79-.14*seed,bay);
                    float glass=step(.21,bay);
                    float width=timber?.407:.255+.092*seed;
                    float high=timber && storey<1.?.377:.226;
                    vec2 aperture=vec2(width,high);
                    vec2 windows=1.-smoothstep(aperture-aa,aperture+.017+aa,mask);
                    float panes=windows.x*windows.y*glass*step(st.y,1.);
                    float post=max(step(.46,mask.x),step(.45,mask.y));
                    float mullions=step(mask.x,.016)+step(abs(mask.y-.133),.017);
                    vec3 beam=vec3(.078,.044,.027)*(.37+wood)*(1.-.86*night);
                    if(timber){
                        c=mix(c,beam,storey<1.?.9:post);
                        float slat=step(fract(14.*tile.x),.26)*(1.-smoothstep(.01,.06,aa.x));
                        mullions+=slat;
                    } else {
                        c*=1.-.32*step(.893,row);
                    }
                    vec3 pane=mix(c*.14+vec3(.012,.017,.022),vec3(.06,.084,.116),row*.37);
                    ${flat?`
                    pane+=mix(vec3(.24,.17,.106),vec3(.17,.224,.239),step(.92,seed))*lit*night;
                    `:`
                    // Vary the colour by house and the output by window.
                    // The brightest few panes stay distinct through the haze.
                    vec3 bulb=mix(vec3(1.,.49,.16),vec3(.66,.8,1.),smoothstep(.83,.94,seed));
                    float outputLevel=.21+1.69*pow(bay,12.);
                    pane+=bulb*outputLevel*lit*lampMix*(.19+.81*washMix);
                    `}
                    if(storey<1. && abs(st.x)<.76) {
                        panes=step(.071,row)*step(row,.84);
                        pane=beam*(.34+.52*step(fract(st.x*8.),.41));
                    }
                    c=mix(c,mix(pane,beam,min(1.,mullions)),panes);
                    c*=.32+.66*smoothstep(.024,.241,st.y);
                    c*=.91+.16*wood-.41*smoothstep(.69,1.,row);
                    if(st.y>1.) c*=.53;
                } else if(surface.x<2.5) {
                    vec2 tile=local.xz*vec2(4.4,3.6);
                    float roll=pow(max(0.,cos(tile.x*6.283)),3.);
                    float joint=1.-smoothstep(.0,.152,fract(tile.y));
                    vec2 aa=1.-smoothstep(.26,.93,fwidth(tile));
                    c*=.87+aa.x*(.56*roll-.13)-aa.y*.35*joint;
                    if(surface.z<.5) c*=1.+.42*(1.-smoothstep(.087,.17,abs(local.z)));
                }
                gl_FragColor=vec4(air+c*fade,1.);
            }`
    });
}

// Plant and lot seeds are independent of the hero trees around the pond.
export function streets(w,grade,soil,tower) {
    const flat=!soil;
    const east=(u,v)=>flat?51+u:-26+u*c-v*s;
    const north=(u,v)=>flat?12+v:-2+u*s+v*c;
    let state=1794;
    const rand=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
    const paint=[0x928777,0x747f8d,0xcbba9e,0xaca59b,0xbbafa2,0xdbd8c7,0x948b86,0x766459];
    const near=[], far=[], hips=[], crowns=[], shade=[];
    function grove(x,z,a,b,n) {
        const r=hypot(x,z);
        for(let i=0;i<n;i++) {
            const u=x+a*(rand()-.5), v=z+b*(rand()-.5);
            const green=rand()>(!flat && r<430?.35:.12);
            const h=(4.1+4.7*rand())*(flat?1:1.67-.87*smoothstep(r,365,557));
            const tint=green?(rand()<.51?0x45542d:0x354235):(rand()<.5?0x9b3415:0x865519);
            if(flat && r<238){
                if(!i) w.tree('maple',x,grade-.1,z,h,tint,0);
                continue;
            }
            const base=!flat && hypot(u,v)<385?soil(u,v):grade;
            const m=new T.Matrix4().makeScale(h*.62,h*.68,h*.54);
            crowns.push([m.setPosition(u,base+h*.515,v),new T.Color(tint)]);
        }
    }
    function place(x,z,width,depth,h,paint,flip,flatRoof,base=0,hip=false) {
        const radius=hypot(x,z), y=flat?grade:radius<390?soil(x,z):grade;
        const matrix=new T.Matrix4().makeRotationY((flip?Math.PI*.5:0)-(flat?0:bearing));
        matrix.scale(new T.Vector3(width,h+.3,depth)).setPosition(x,y+base-.3,z);
        const tint=new T.Color(paint);
        if (flatRoof) tint.r*=-1;
        const close=flat && radius<242;
        (hip?hips:close?near:far).push([matrix,tint]);
        if(!base && flat && radius<497) shade.push(matrix);
        if (!close) return;
        const solid=(dz,a,b,lo,hi)=>w.block(x+(flip?dz:0),z+(flip?0:dz),
            flip?b:a,flip?a:b,y+base+lo,y+base+hi);
        solid(0,width,depth,-.4,h);
        solid(0,width*1.036,depth*1.084,h-.031*(h+.3),h);
        if (!flatRoof) solid(0,width*1.036,depth*1.084,h*.51-.16,h*.59-.11);
        if (!flatRoof) for(let j=0;j<7;j++)
            solid((j-3)*depth/7,width*1.036,depth/7,h-.07,h+.31*(h+.3)*(1-max(0,abs(j)-.5)/3.5));
    }
    if(tower) place(...tower,18,14,10,0xaba59b,false,true);
    function plot(u,v,a,b,rotate,leafy) {
        const x=east(rotate?v:u,rotate?u:v),z=north(rotate?v:u,rotate?u:v);
        const r=hypot(x,z);
        let coverage=1;
        if (flat) {
            if(rand()<smoothstep(r,536,791)) return;
        } else {
            const west=(-x*cos(.59)+z*sin(.59))/r;
            coverage=smoothstep(west,.30,.607)*smoothstep(r+36*sin(z*.028),307,463);
            if(west<.268 || r<310 || rand()<smoothstep(r,969,1180) || hypot(x-tower[0],z-tower[1])<18) return;
        }
        if (rand()>coverage*(1-leafy)) {
            grove(x,z,rotate?b:a,rotate?a:b,2+floor(rand()*(flat?3:5)));
            return;
        }
        // Arterials lie on the even grid lines. Keep taller hotels and
        // shop buildings on these corridors, below the foothill temples.
        const avenue=min(abs(u-126*Math.round(u/126)),abs(v-126*Math.round(v/126)));
        const central=(1-smoothstep(avenue,10,24))*smoothstep(r,416,660);
        const modern=rand()<(flat?.24+.19*sin(.017*x+.026*z):.018+.46*central);
        const h=(modern ? 5.2+rand()**2*(flat?13:6+12*central) : 3.91+2.73*rand())*(flat && r<240?.76+.23*rand():1);
        const width=a*(.7+.237*rand()),depth=b*(.57+.346*rand());
        const style=paint[floor(rand()*paint.length)];
        const flip=rand()<.22;
        place(x,z,flip?depth:width,flip?width:depth,h,style,rotate!==flip,modern,0,!flat && !modern && rand()<.35);
        if(modern && rand()<.68) {
            place(x,z,width*.35,depth*.44,1.64,0x8c918e,rotate,true,h);
        } else if (r>250 && rand()<.42) {
            const side=rotate?1:0;
            grove(x+side*b*.413,z+(1-side)*b*.413,rotate?2:a,rotate?a:2,1);
        }
    }
    function bounds(i) {
        const half=j=>j%2===0?7.65:2.94;
        return [pitch*i+half(i),pitch*(i+1)-half(i+1)];
    }
    const count=flat?13:20;
    for (let i=-count;i<count;i++) for(let j=-count;j<count;j++) {
        if(flat && max(abs(i+.5),abs(j+.5))<2) continue;
        const u=pitch*(i+.5),v=pitch*(j+.5),x=east(u,v),z=north(u,v),r=hypot(x,z);
        if(flat ? r>816 : r<271 || r>1230 || -x*cos(.59)+z*sin(.59)<.245*r) continue;
        if(!flat && r>358 && -x*cos(.59)+z*sin(.59)>.41*r && hypot(x-tower[0],z-tower[1])>53) {
            if(i%2===0) for(let t=-24;t<=24;t+=8) {
                grove(east(u-24,v+t),north(u-24,v+t),1,1,1);
            }
            if(rand()<(r<508?.17:.037)) {
                // Temple compound with a raised irimoya nave,
                // smaller gate, side hall and grove behind the sanctuary.
                place(x,z,24,18,8,0x82634c,false,false,0,true);
                place(x,z,17,12,3.8,0x635449,false,false,9.1,true);
                place(east(u,v+19),north(u,v+19),11,6,4.3,0x84402a,false,false,0,true);
                place(east(u+19,v),north(u+19,v),15,7,5,0x896557,true,false);
                grove(east(u,v-18),north(u,v-18),45,9,16);
                grove(east(u-19,v),north(u-19,v),8,40,10);
                continue;
            }
        }
        const flip=rand()<.53;
        const [a,b]=bounds(flip?j:i), [l,h]=bounds(flip?i:j);
        const leafy=.07+.18*rand()+.37*rand()**6;
        const rows=r<252?3+floor(rand()*2):2+floor(2.27*rand()), depth=(h-l)/rows;
        for(let k=0;k<rows;k++) {
            const n=(r<260?4:2)+floor(4.6*rand());
            let left=a;
            for(let t=1;t<=n;t++) {
                const right=t===n?b:a+(t+.55*rand()-.275)*(b-a)/n;
                plot((left+right)/2,l+(k+.5)*depth,right-left,depth,flip,leafy);
                left=right;
            }
        }
    }
    // A lower layer of crowns connects the outermost 3D stands to
    // the basin. Stop at the first rising contour of the outer range.
    if(!flat) for(let i=0;i<2350;i++) {
        const angle=i*2.399963, r=286+rand()*139;
        const x=r*cos(angle),z=r*sin(angle);
        if(-cos(angle+.59)>.37 && r>343) continue;
        grove(x,z,9,9,2);
    }
    // Project the footprints onto the avenue and narrow gaps between rows.
    // The mesh offset keeps the dark edges stable at glancing angles.
    if(flat) {
        const contact=new T.ShaderMaterial({
            uniforms:{sunDir:w.sunDir,night:w.night ?? {value:0}},
            transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
            vertexShader:`
                uniform vec3 sunDir;
                uniform float night;
                varying float fade;
                varying vec2 st;
                void main() {
                    st=position.xy*2.;
                    vec4 p=instanceMatrix*vec4(position.x*1.45,0.,-position.y*1.45,1.);
                    p.xz-=sunDir.xz*instanceMatrix[1].y*(.21-.16*night);
                    p.y+=.337;
                    float d=length(p.xyz-cameraPosition);
                    fade=exp(-${flat?'.0000046':'.00000126'}*d*d);
                    gl_Position=projectionMatrix*viewMatrix*p;
                }`,
            fragmentShader:`
                varying float fade;
                varying vec2 st;
                void main() {
                    float t=1.-smoothstep(.57,1.,max(abs(st.x),abs(st.y)));
                    gl_FragColor=vec4(.012,.015,.019,.66*t*fade);
                }`
        });
        const shadows=new T.InstancedMesh(new T.PlaneGeometry(),contact,shade.length);
        shade.forEach((m,i)=>shadows.setMatrixAt(i,m));
        shadows.frustumCulled=false;
        w.scene.add(shadows);
    }
    const mat=facades(w,flat);
    const foliage=new T.ShaderMaterial({
        uniforms:{...w.sky,night:flat ? w.night ?? {value:0} : w.nightMix},
        vertexShader:`
            uniform vec3 horizon;
            uniform float night;
            ${flat?cityAir:basinAir}
            varying vec3 paint, air;
            varying vec2 leaf, origin;
            void main() {
                vec4 p=instanceMatrix[3];
                float d=length(p.xyz-cameraPosition);
                float t=exp(-${flat?'.0000046':'.00000126'}*d*d);
                air=streetMist(d)*(1.-t);
                ${flat?`
                paint=instanceColor*t*(1.-.9*night);
                `:`
                vec3 tint=instanceColor*mix(vec3(1.),vec3(1.16,.67,.46),duskMix);
                vec3 moon=instanceColor*vec3(.24,.13,.27)+vec3(.008,.013,.042);
                paint=mix(tint,moon,nightMix)*t;
                `}
                leaf=position.xy;
                origin=fract(p.xz*.47);
                vec4 view=viewMatrix*p;
                view.xy+=leaf*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
                gl_Position=projectionMatrix*view;
            }`,
        fragmentShader:`
            uniform sampler2D noiseMap;
            varying vec3 paint, air;
            varying vec2 leaf, origin;
            void main(){
                vec2 p=origin+leaf*.21;
                vec2 n=texture2D(noiseMap,p).rg;
                float t=texture2D(noiseMap,p*5.1).r;
                float r=dot(leaf,leaf);
                if(r>-.19+.92*n.g+.73*t) discard;
                float light=(.08+.74*n.x+1.12*t)*(.77+.58*leaf.y-.39*r);
                ${flat?'':'light*=.64+.54*t;'}
                gl_FragColor=vec4(air+paint*light,1.);
            }`
    });
    for(const batch of [near,far,hips,crowns]) {
        if (!batch.length) continue;
        const geometry=batch===crowns?new T.PlaneGeometry(2,2):house(batch===near,batch===hips);
        const town=new T.InstancedMesh(geometry,batch===crowns?foliage:mat,batch.length);
        batch.forEach(([matrix,tint],i)=>{
            town.setMatrixAt(i,matrix);
            town.setColorAt(i,tint);
        });
        town.castShadow=town.receiveShadow=false;
        town.renderOrder=4;
        staticPatches(w,town,batch===near?185:335);
    }
}
