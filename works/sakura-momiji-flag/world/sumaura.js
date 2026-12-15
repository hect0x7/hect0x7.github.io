import * as T from 'three';
import { gardens } from './cherry-avenue.js?v=89';
import { strait, ropeway, railway } from './sumaura-coast.js?v=89';

const { sin, cos, PI, abs, max, min, floor, hypot, SQRT1_2:k } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// u runs along the railway towards Akashi, v climbs the slope from the beach.
const point = (u,v,y) => [k*(v+u),y,k*(v-u)];
const run=.34, rise=.194, stair=-20;
const level = n => 4.9+rise*(n+280-clamp(n+146,0,11)-clamp(n+6,0,12)-clamp(n-97,0,15));
// Leave a strip of dry sand between the last riser and the water. This
// landing is sampled across the width of the treads, not at high tide.
const lastStep=-355;
const descent=(level(-248)-.78)/(-309-lastStep);
const trailLevel=n=>n>=-248?level(n):level(-248)+min(0,n+309)*descent;
const terraces=[
    // A pier, two landings and a mountain pavilion. All gates face the trail.
    {u:-3,v:.66,a:7,b:1.32,n:0},
    {u:-28,v:-47.77,a:8,b:1.87,n:-140},
    {u:-20,v:35.53,a:6,b:2.47,n:104}
];
function plain(u,v) {
    const edge=v+126+1.16*sin(u*.095)+.61*sin(.351*u);
    const beach=.155*edge+.059*sin(u+.76*v);
    if(v<-114) return max(-21,beach);
    if(v<-95.2) return lerp(beach,4.67,smoothstep(v,-114,-111));
    const profile=4.7+.535*(v+95.2);
    const spur=6.8*sin(.077*u+.036*v)+2.9*sin(.145*u-.032*v)+.9*cos(.35*u+.067*v);
    const warp=v+24*sin(.014*u+.018*v)+11*sin(.027*u-.045*v);
    const summit=74+16*sin(u*.023+warp*.014)+12*cos(warp*.019-.021*u)+6*sin(.034*warp+.053*u);
    const hills=lerp(profile, summit, smoothstep(v,37,152));
    const distant=5+min(48,max(0,(v+25)*.116))*(.82+.22*cos(u*.018+.023*warp)+.18*sin(u*.041-.016*warp));
    const urban=smoothstep(abs(u),130,289);
    const inland=78+32*cos(.008*u+.009*warp)+22*sin(.016*u-.011*v)+9*sin(.026*u+.031*warp);
    const y=lerp(lerp(hills+spur*smoothstep(v,-95,-53),distant,urban),inland,smoothstep(v,192,451));
    const trail=abs(u-stair);
    // Settle the paving into a shallow cut; the timber piers stand on footings
    // which continue down to this same surface.
    const gap=min(trail-1.8,max(abs(v)-2.25,abs(u+8)-12),
        max(abs(v+47.77)-2,abs(u+28)-8),max(abs(v-35.53)-2.5,abs(u+20)-6));
    const near=max(gap,v-38);
    const bank=level(v/run)-.22+.07*sin(u*.63+.34*v)*smoothstep(gap,0,2);
    const cut=(1-smoothstep(abs(u+31),6,13))*smoothstep(-v,49,62)*(1-smoothstep(-v,74,95));
    const ridge=lerp(lerp(bank,y,smoothstep(near,0,13)),profile-6,cut);
    const headland=55.68+.566*v+.054*spur-1.27*smoothstep(-v,2,12);
    return lerp(ridge,min(ridge,headland),smoothstep(u,-15,-4)*(1-smoothstep(u,79,117))*
        smoothstep(v,-91,-58)*(1-smoothstep(v,0,25)));
}

function axis(intervals) {
    const out=[intervals[0]];
    for(const [to,step] of intervals.slice(1)) {
        const base=out.at(-1),n=Math.ceil((to-base)/step);
        for(let i=1;i<=n;i++) out.push(lerp(base,to,i/n));
    }
    return out;
}
function terrain(w) {
    const us=axis([-2240,[-203,18],[-65,3],[16,.79],[161,2.3],[315,6],[2670,12]]);
    const vs=axis([-154,[-135,5],[-112,.89],[-95.2,1.4],[42,.83],[144,2.2],[352,6],[1520,30]]);
    // The coast folds twice beyond the headland. Bend its coordinates before
    // triangulation so the beach remains continuous all the way to the strait.
    const bends=us.map(u=>-29*smoothstep(u,149,251)-214*smoothstep(u,225,412)
        -136*smoothstep(u,403,665)-220*smoothstep(u,644,822)-55*sin((u-772)*.014)*smoothstep(u,781,1090)
        -734*smoothstep(u,961,1554)+73*smoothstep(-u,226,521)
        +smoothstep(-u,263,534)*(118*sin(.0077*u)+62*cos(.015*u)+23*sin(.031*u)));
    const cols=us.length;
    const geo=new T.PlaneGeometry(1,1,cols-1,vs.length-1);
    const {position,uv}=geo.attributes;
    const color=new T.Color(),sand=new T.Color(0xc8b496),rock=new T.Color(0x776f61),shrub=new T.Color(0x626d3d);
    const colors=new Float32Array(position.count*3);
    for(let j=0;j<vs.length;j++) for(let i=0;i<cols;i++) {
        const n=i+j*cols,u=us[i],v=vs[j],y=plain(u,v);
        position.setXYZ(n,...point(u,v+bends[i],y));
        uv.setXY(n,u*.38,v*.38);
        color.copy(sand).lerp(rock,smoothstep(y,1.48,4.3)).lerp(shrub,smoothstep(y,4.8,6.1));
        if(abs(u)>155)color.lerp(rock,.5*smoothstep(y,4.4,8));
        color.multiplyScalar(1-.56*smoothstep(v+33*sin(u*.047),148,231));
        const shade=.84+.15*sin(.12*u+.22*v)+.1*cos(.28*u-.14*v)+w.rng()*.32;
        color.multiplyScalar(shade).toArray(colors,3*n);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    const mat=new T.MeshLambertMaterial({map:w.texture('soil',1,1,true),vertexColors:true});
    mat.onBeforeCompile=shader=>{
        shader.uniforms.grain=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 st=vMapUv;
            float patchiness=texture2D(grain,st*.046).r;
            vec3 soil=texture2D(map,st+.31*patchiness).rgb;
            vec3 grit=texture2D(map,vec2(st.y-st.x,st.y+st.x)*.37).rgb;
            diffuseColor.rgb*=(.53+soil*.67+grit*.89)*(.69+.82*patchiness);
        `);
    };
    // Split the index buffer, not the surface. The upper beach and hills
    // stay opaque. Only the inundated rows blend over the actual sea pass.
    // Use interpolated ground height, so the contact line is independent
    // of depth quantisation and the reflected ray's wind displacement.
    const swash=mat.clone();
    swash.transparent=true;
    swash.onBeforeCompile=shader=>{
        mat.onBeforeCompile(shader);
        shader.uniforms.tideTime=w.clock;
        const varying='varying float elevation;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            elevation=position.y;
        `);
        shader.fragmentShader=varying+'uniform float tideTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            float span=clamp(fwidth(elevation),.001,.77);
            float distant=smoothstep(38.,236.,length(vViewPosition));
            float width=min(1.4,.18+.49*distant+1.65*span);
            diffuseColor.a=smoothstep(0.,width,elevation);
            float damp=1.-smoothstep(.24,1.58,elevation+.18*(patchiness-.5));
            diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.51,.62),damp);
            // On the landward side, sediment and gravel approach the
            // colour of the seaward kerb before it occludes the sand.
            float shingle=smoothstep(-119.2,-115.1,st.y/.38);
            vec3 gravel=vec3(.224,.21,.18)*(.83+.29*patchiness+.11*grit.r);
            diffuseColor.rgb=mix(diffuseColor.rgb,gravel,shingle*distant);
            // Low tide leaves a broken lace on the wet sand. Integrate it
            // into the transition when one pixel covers the entire crest.
            float crest=.15+.048*sin(1.17*tideTime+.67*st.x+patchiness*5.);
            float foam=1.-smoothstep(.012,.075+span,abs(crest-elevation));
            foam*=.066/(.066+span)*(1.-distant)*(.24+.6*grit.r);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.83,.85),foam);
        `);
    };
    const beach=vs.findIndex(v=>v>=-111)*(cols-1)*6;
    geo.addGroup(0,beach,1);
    geo.addGroup(beach,geo.index.count-beach,0);
    w.mesh(geo,[mat,swash],false,true).renderOrder=-2;
    function span(a,value) {
        let lo=0,hi=a.length-1;
        while(hi-lo>1) {const mid=(hi+lo)>>1;if(a[mid]>value) hi=mid; else lo=mid;}
        return lo;
    }
    // Barycentric heights match the visible triangles even at the sparse edge.
    function sample(u,d) {
        const i=span(us,u),f=(u-us[i])/(us[i+1]-us[i]),v=d-lerp(bends[i],bends[i+1],f);
        if(v<vs[0])return -20;
        const j=span(vs,v),g=(v-vs[j])/(vs[j+1]-vs[j]),a=i+j*cols;
        const h=n=>position.getY(n);
        return f+g<1?h(a)*(1-f-g)+h(a+1)*f+h(a+cols)*g:
            h(a+cols+1)*(g+f-1)+h(a+cols)*(1-f)+h(a+1)*(1-g);
    }
    w.soil=(x,z)=>sample(k*(x-z),k*(x+z));
    return {
        point,sample,us,bends,
        box:(m,u,v,y,a,b,h)=>w.box(m,...point(u,v,y),a,h,b,0,PI/4),
        block:(u,v,width,depth,low,high)=>{
            const n=Math.ceil(max(width,depth)/.26);
            for(let i=0;i<n;i++) {
                const s=(i+.5)/n-.5;
                const [x,,z]=point(u+(width>depth?width*s:0),v+(width>depth?0:depth*s),0);
                const span=(min(width,depth)+max(width,depth)/n)*k;
                w.block(x,z,span,span,low,high);
            }
        }
    };
}

function gardenWalk(w,land) {
    const {box,sample,block}=land;
    const pine=w.mat('wood',0xa9734b),rail=w.mat('wood',0x63412d),metal=new T.MeshLambertMaterial({color:0x393c3a});
    const flags=[0xc2bdb3,0xc9c6bb,0xa8a79d,0xb9b4a9].map(c=>w.mat('stone',c));
    function paving(u,v,y,width,depth){
        box(flags[floor(4*w.rng())],u,v,y-.28,width-.01,depth-.004,.56);
    }
    function fence(u,v,length,across,y) {
        const a=across?length:.095,b=across?.095:length;
        for(const h of [.46,.99])box(rail,u,v,y+h,a,b,.098);
        const n=Math.ceil(length/1.57);
        for(let j=0;j<=n;j++) {
            const d=(j/n-.5)*length;
            const x=u+(across?d:0),z=v+(across?0:d),base=sample(x,z)-.36;
            box(rail,x,z,(base+y+1.042)*.5,.128,.128,y+1.042-base);
            box(metal,x,z,y+1.063,.142,.142,.048);
        }
        block(u,v,a,b,y-.48,y+1.09);
    }
    function bench(u,v,y) {
        for(const d of [-.71,.71]) {
            box(metal,u+d,v,y+.25,.08,.44,.49);
            box(metal,u+d,v+.19,y+.6,.08,.064,.69);
        }
        for(let j=-1;j<=1;j++)box(pine,u,v+j*.152,y+.485,1.98,.144,.06);
        for(let j=0;j<=2;j++)box(pine,u,v+.15,y+.66+j*.119,1.98,.055,.097);
        block(u,v,1.98,.43,y,y+.94);
    }
    // A pedestrian overpass keeps the walkers on their own level. At its
    // lowest point the deck still clears the train's overhead line by 90 cm.
    for(let n=lastStep;n<112;n++) {
        const v=(n+.5)*run,y=trailLevel(n);
        if(n < -248) {
            if([-342,-322,-309,-285,-261].includes(n)) {
                const base=sample(stair,v)-.42;
                box(flags[0],stair,v,(base+y-.21)*.5,2.33,.56,y-base-.21);
                block(stair,v,2.21,.49,base,y-.29);
            }
            for(const side of [-1,1]) {
                const u=stair+side*1.29;
                if(n%3===0)box(metal,u,v,y+.42,.071,.071,1.09);
                w.beam(metal,point(u,v-run*.5,y+.96),point(u,v+run*.5,trailLevel(n+1)+.96),.043);
                block(u,v,.07,run,y-.04,y+1.01);
            }
        }
        if(n<97)for(const sign of [-1,1]) {
            if(sign<0 && n>=-146 && n<-135) continue;
            paving(stair+sign*.69,v,y,1.38,run);
        }
        if(n>=-6 && n<6 || n>=-146 && n<-135 || n>=97)continue;
        if(n%4===0 && n>=-248) {
            const u=stair-1.29;
            box(metal,u,v,y+.28,.065,.065,1.28);
            if(n>=-244 && n!==-132 && n!==8) {
                w.beam(metal,point(u,v-4*run,level(n-4)+.91),point(u,v,y+.91),.033);
                for(let i=0;i<4;i++)block(u,v-i*run,.054,run,level(n-i)-.2,level(n-i)+.95);
            }
        }
    }
    for(let i=0;i<9;i++)for(let j=-1;j<=1;j++)paving(-10-(i+.5)*8.62/9,j*.81,level(0),8.62/9,.81);
    const decks=terraces.map(t=>({...t,y:level(t.n)}));
    for(const {u,v,a,b,y,n} of decks) {
        const count=Math.round(2*a/.21),width=2*a/count;
        for(let j=0;j<count;j++)box(pine,u-a+width*(j+.5),v,y-.092,width-.005,b*2,.184);
        for(const side of [-1,1])box(rail,u,v+(b-.16)*side,y-.26,a*2,.21,.24);
        if(n===104) {
            fence(u-a,v,b*2,false,y);fence(u+a,v,b*2,false,y);fence(u,v+b,2*a,true,y);
            for(const side of [-1,1])fence(u+side*(a+1.5)*.5,v-b,a-1.5,true,y);
            bench(u-3.7,v+1.53,y);bench(u+3.7,v+1.53,y);
        } else {
            const hand=n===0?1:-1;
            fence(u+a*hand,v,2*b,false,y);
            // The lower deck replaces the left half of the stone landing.
            // Stop both rails at the *outside* handrail of the stair, leaving
            // the full width clear even on an oblique exit from the deck.
            const inset=n===-140?1.29:0;
            for(const side of [-1,1])fence(u-inset*.5,v+side*b,2*a-inset,true,y);
            bench(u+hand*2.6,v+b-.52,y);
            bench(u-hand*3.3,v+b-.52,y);
        }
    }
    // Hipped roof, exposed rafters, tiled ridge and four mortised posts.
    const {u,v,y}=decks[2];
    const tile=w.mat('tile',0x434b52,5,2);
    for(const side of [-1,1]) {
        box(rail,u+side*3.13,v,y+2.72,.23,4.6,.27);
        box(rail,u,v+side*1.68,y+2.88,7.69,.21,.22);
        for(const end of [-1,1]) {
            const x=u+3.13*side,z=v+1.68*end;
            box(rail,x,z,y+1.34,.218,.218,2.68);
            block(x,z,.22,.22,y,y+2.8);
            w.beam(rail,point(x,z,y+2.07),point(x-side*.61,z,y+2.82),.072);
        }
        w.box(tile,...point(u,v+side*1.24,y+3.41),8.27,.159,2.79,side*.421,PI/4);
    }
    box(rail,u,v,y+4.02,8.52,.28,.24);
    for(let d=-2.45;d<2.5;d+=.25) {
        const h=y+3.94-abs(d)*.447;
        block(u,v+d,8.27,.26,h-.21,h+.22);
    }
    function surface(u,v) {
        for(const t of decks)if(abs(u-t.u)<=t.a && abs(v-t.v)<=t.b)return t.y;
        if(abs(u-stair)<1.38 && v>=lastStep*run && v<112*run) return trailLevel(floor(v/run));
        if(u>=-19 && u<=-10 && abs(v)<1.22)return level(0);
        return max(0,sample(u,v));
    }
    return (x,z)=>surface(k*(x-z),k*(x+z));
}

function hillside(w,{sample}) {
    const r=w.rng,shrubbery=gardens(w);
    const blossoms=[0xffe4e8,0xffeaed,0xfff3ef,0xffd5e1,0xffe6ec];
    const cedars=[0x405232,0x546630,0x435037,0x3b492c];
    const palette=a=>a[floor(r()*a.length)];
    const lane=(u,v)=>min(abs(u-stair)-2.14,max(abs(v)-2.55,abs(u+8)-13),
        max(abs(v+47.77)-3.3,abs(u+28)-9),max(abs(v-35.53)-3.9,abs(u+20)-7.5));
    const wire=(x,z)=>abs(z+62-.43*(x-14));
    const prune=(x,y,z,h)=>{
        if(z<-11 && z>-61 && abs(x+.224*z)<.48*h-.034*z)
            return clamp((level(0)+1.58+.159*z-y)*.89,2.65,h);
        return h;
    };
    for(let u=-205;u<210;u+=4.81)for(let v=-91;v<232;v+=4.88) {
        const s=u+r()*4.14,t=v+r()*4.14;
        if(lane(s,t)<0 || hypot(s,t)>197+62*r())continue;
        const [x,y,z]=point(s,t,sample(s,t));
        if(wire(x,z)<4.1 && x>-94 && x<70 || hypot(x,z)<15)continue;
        if(t<-50 && abs(s+32)<8)continue;
        const wood=.63+.23*sin(s*.13+t*.045)+.21*cos(t*.13-s*.11);
        const cedar=r()<wood*smoothstep(hypot(s+3,t*.91),36,121);
        const h=min((5.17+3.97*r())*(cedar?1.43:1),
            max(4.9,4.8+.165*(hypot(s,t)-15)));
        const nearby=lane(s,t)<4 && t<45 || hypot(s,t)<24;
        w.tree(cedar?'cedar':'cherry',x,y-.052,z,prune(x,y,z,h),palette(cedar?cedars:blossoms),nearby?1:0);
    }
    for(const [x,z,h] of [[-4.35,-8.4,6.43],[-8,-6,7.88],[5.2,-10.5,3.39],[-1,-10.8,5.34],
        [-7.64,-14.7,9.96],[-3.7,-15.8,7.76],[.4,-17.2,7.07],[4.2,-16,4.35],
        [7,-8,4.14],[5.4,0,6.8],[1,7,7.67],[-3.2,10,6.72]]) {
        const y=w.soil(x,z);
        w.tree('cherry',x,y-.064,z,prune(x,y,z,h),palette(blossoms),2);
    }
    for(let i=0;i<385;i++) {
        const t=-93+r()*136,s=stair+(r()<.5?1:-1)*(1.74+2.5*r());
        if(lane(s,t)<-.31)continue;
        const [x,y,z]=point(s,t,sample(s,t));
        if(r()<.47)shrubbery.patch(x,y,z,.42+.47*r());
        else shrubbery.shrub(x,y,z,.34+.68*r());
    }
    for(let i=0;i<390;i++) {
        const s=-18+26*r(),t=2.81+r()*10;
        const [x,y,z]=point(s,t,sample(s,t));
        if(r()<.6)shrubbery.patch(x,y,z,.41+.67*r());
        else shrubbery.shrub(x,y,z,.56+1.2*r());
    }
    shrubbery.finish();
    // Let scattered stands thin out along the spurs, including the valley
    // behind the town. Use the same cedar silhouettes as the near forest.
    // The outer edge of the cape has a different coastline on each side.
    for(let i=0;i<195;i++) {
        const a=i*2.39996;
        const radius=218+385*r()**1.7;
        const cu=radius*sin(a),cv=radius*abs(cos(a));
        const span=23+45*r();
        const shade=palette(cedars);
        for(let j=0;j<52;j++) {
            const angle=2.4*j+a,dist=span*Math.sqrt(r());
            const u=cu+dist*cos(angle),v=cv+dist*sin(angle);
            const d=hypot(u,v);
            if(d<204+34*r() || v<64+27*sin(.038*u))continue;
            const h=sample(u,v);
            // Skip rooftops and the low, sandy coves, even where a bend
            // carries the opposite shoreline into the same v interval.
            if(h<21 || (abs(u)>198 && h<42+6*r()))continue;
            const size=(7.2+r()*10.3)*(1-.66*smoothstep(d,318,672))*(1-.34*dist/span);
            const [x,,z]=point(u,v,h);
            w.tree('cedar',x,h-.08,z,size,shade,0);
        }
    }
}

// Fine blossom spurs on the old plum-coloured leader immediately below the
// front rail. The joints fan out in depth in front of the distant crowns.
function fringe(w,eye) {
    const bark=w.mat('bark',0x947969),r=w.rng;
    const geometry=new T.PlaneGeometry(1,1,2,2).translate(0,.5,0);
    const {uv,position}=geometry.attributes;
    for(let i=0;i<uv.count;i++) {
        const u=uv.getX(i),v=uv.getY(i);
        uv.setXY(i,.005+.49*u,.505+.49*v);
        position.setZ(i,-.32*(u-.5)**2+.04*sin(PI*v));
    }
    geometry.computeVertexNormals();
    const material=new T.MeshLambertMaterial({map:w.foliageAtlas,side:T.DoubleSide,alphaTest:.4});
    material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 spray=texture2D(map,vMapUv,-.86);
            vec3 petals=spray.rgb/max(.01,spray.a);
            diffuseColor*=vec4(petals*petals*vec3(1.,1.08,1.1),spray.a);
        `);
    };
    const mesh=new T.InstancedMesh(geometry,material,140);
    const pivot=new T.Object3D(),tint=new T.Color(0xffeaf2);
    const soil=w.soil(-2.65,-4.68);
    const elbow=[-1.74,eye-1.6,-3.69],knee=[-2.47,soil+1.87,-4.13];
    w.beam(bark,[-2.65,soil-.34,-4.68],knee,.123,.087);
    w.beam(bark,knee,elbow,.087,.032);
    w.block(-2.6,-4.45,.19,.43,soil-.24,soil+1.9);
    let count=0;
    for(const [x,y,z] of [[-1.41,-.27,-3.3],[-1.93,-.48,-3.94],[-1.31,-.41,-3.97],
        [-1.21,-.67,-4.39],[-1.96,-.69,-3.09],[-.92,-.83,-3.8]]) {
        let p=elbow;
        for(let j=0;j<7;j++) {
            const t=(j+1)/7;
            const q=[lerp(elbow[0],x,t)+r()*.06,lerp(elbow[1],eye+y,t),lerp(elbow[2],z,t)+r()*.09];
            const radius=.018*(1-t)+.003;
            w.beam(bark,p,q,radius,radius*.79,5);
            p=q;
            for(let i=0;i<3;i++) {
                pivot.position.set(...q);
                pivot.rotation.set(r()*.85-.52,r()*PI,(i-1)*1.16+r()*.41);
                pivot.scale.setScalar(.174+.109*r());pivot.updateMatrix();
                mesh.setMatrixAt(count,pivot.matrix);
                mesh.setColorAt(count++,tint.clone().multiplyScalar(.96+.52*r()));
            }
        }
    }
    mesh.count=count;
    mesh.renderOrder=1;
    w.scene.add(mesh);
}

export function build(w) {
    w.scatterScale.value=.14;
    const land=terrain(w),ground=gardenWalk(w,land);
    hillside(w,land);
    const ship=strait(w,land),cable=ropeway(w,land),train=railway(w,land);
    const eye=level(0)+1.58,shelf=level(-140)+1.58;
    fringe(w,eye);
    const walkable=(x,z)=>ground(x,z)>.035 && (abs((x+z)*k+101)>2.82 || abs((x-z)*k-stair)<1.29);
    w.indoor=(x,y,z)=>y>ground(x,z)+14 || (x+z)*k<-92;
    return {
        views:[
            {eye:[0,eye,0],at:[0,eye-4.11,-100],fov:34,portraitLift:21,portraitYaw:-.123},
            {eye:point(-31,-48.8,shelf),at:point(-36,-120,13),fov:57},
            {eye:point(stair,-24,level(floor(-24/run))+1.58),at:point(stair,-42,level(-124)+2.3),fov:65},
            {eye:[37,188,123],at:[-60,8,-151],fov:59,fly:true}
        ],
        light:[
            [[-.56,.72,.39],0xfff4e6,3.11,1.59,1.04,0x96bcdd,0x166abc],
            [[.57,.88,-.12],0xfff9ef,3.17,1.52,.99,0xc5dae4,0x367fbe],
            [[-.75,.31,-.58],0xffab70,3.26,1.14,.97,0xe5b093,0x695b8b]
        ],
        radius:203,flightMargin:20,ceiling:267,landingRadius:132,walkFov:57,
        flightSpeed:p=>9+min(34,max(0,p.y-ground(p.x,p.z)-3)*.46),shadow:[-17,46,-3,104],fog:.00121,
        ground,walkable,occupied:cable.occupied,
        update(time,camera) {
            ship(time);cable(time,camera);train(time);
            // At altitude a 9 cm near plane can move the beach by nearly
            // half a metre per depth bin. Keep it for pedestrians and only
            // open up the depth range once clear of the highest crowns.
            const {x,y,z}=camera.position;
            const near=lerp(.09,1.6,smoothstep(y-max(124,ground(x,z)),12,52));
            if(camera.near!==near) {
                camera.near=near;
                camera.updateProjectionMatrix();
            }
        }
    };
}
