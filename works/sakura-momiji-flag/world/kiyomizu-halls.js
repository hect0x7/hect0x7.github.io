import * as T from 'three';
import { southLevel } from './kiyomizu-paths.js?v=89';

const {abs, min, max, ceil, round, hypot} = Math;
const {lerp} = T.MathUtils;

// Each roof is a closed shell. At the break of the hip the ends turn vertical,
// leaving two timber gables over the veranda. Keep the sweep on the soffit,
// bargeboards, ridge trim, rafter tails and the collision envelope in sync.
function roofShop(w, wood, dark, copper, gold) {
    const cypress = w.mat('soil',0x715750);
    cypress.roughnessMap = null;
    cypress.normalScale.setScalar(1.18);
    cypress.onBeforeCompile = shader => {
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
    function roof(x,y,z,a,b,h,{cross=false,slate=false,hip=.48,peak=.59}={}) {
        const k=min(1,b*.16), edge=.36*k;
        const pos=(u,v,d)=>cross?[x-d,v,z+u]:[x+u,v,z+d];
        const width=t=>a*(peak+(1-peak)*max(0,(t-hip)/(1-hip)));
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
                const u=!hip?t:t<.5?hip*t*2:hip+(t*2-1)*(1-hip);
                const dx=width(u)*f;
                return [...pos(dx,height(u,dx/a),s*b*u),dx,u*b];
            };
            const side=(f,t)=>{
                const u=hip+t*(1-hip),dx=width(u);
                return [...pos(s*dx,height(u,dx/a)-.63*k*t*(1-f*f),f*b*u),f*b*u,dx];
            };
            strip(face,run,s<0);
            strip(side,end,s>0);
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
                        const p=face(d,j/24),q=face(d,(j+1)/24);
                        // Both pitches carry a narrow gilt fillet just below the ridge.
                        line(dark,p,q,.235);
                        p[1]-=.235*k; q[1]-=.235*k;
                        line(wood,p,q,.145);
                        p[1]-=.102*k; q[1]-=.102*k;
                        line(gold,p,q,.045);
                    }
                }
            }
            for(const d of [-1,1]) for(let j=0;j<12;j++) {
                const p=side(d,j/12),q=side(d,(j+1)/12);
                line(slate?copper:wood,p,q,.108);
            }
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

export function halls(w,soil) {
    const {box,beam,block}=w;
    const wood=w.mat('wood',0x8c6248,1.2,2), dark=w.mat('wood',0x412d29,1,2);
    const plank=w.mat('wood',0xbc9575,3.6,.46), cap=w.mat('wood',0xae896d,2.7,.69);
    const post=w.mat('wood',0x694b3f,1,5), rail=w.mat('wood',0xdec7af,3,.64);
    const stone=w.mat('stone',0x918f84), ash=w.mat('stone',0xb1a794,2,1);
    const copper=new T.MeshStandardMaterial({color:0x384443,roughness:.65,metalness:.25});
    const gold=new T.MeshStandardMaterial({color:0xcb9952,roughness:.43,metalness:.24});
    const paper=w.mat('paper',0xffeac7),red=w.mat('wood',0xd23b19);
    const {roof,finish}=roofShop(w,wood,dark,copper,gold);
    // Warm light bounced off the boards reaches the shaded rafter tails.
    wood.emissive.setHex(0x170d06);
    dark.emissive.setHex(0x0e0905);
    // A separate origin for every board keeps knots from lining up.
    plank.customProgramCacheKey=cap.customProgramCacheKey=()=>'kiyomizu-boards';
    for (const mat of [plank,cap,rail,post,stone,ash]) mat.onBeforeCompile=shader=>{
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
            box(j%7===3?cap:plank,alongX?x:x0+s,y-.069,alongX?z0+s:z,
                alongX?a:b,.138,width,0,alongX?0:Math.PI/2);
        }
        block(x,z,a,b,y-.45,y-.01);
        for(const s of [-1,1]) {
            box(wood,x,y-.39,z+s*(b*.5-.14),a+.12,.265,.32);
            box(wood,x+s*(a*.5-.14),y-.39,z,.32,.265,b+.12);
        }
    }
    function fence(x,z,X,Z,y,Y=y) {
        const d=hypot(X-x,Z-z),n=round(d/1.86)||1;
        for (let i=0;i<=n;i++) {
            const u=i/n,a=lerp(x,X,u),b=lerp(z,Z,u),h=lerp(y,Y,u);
            const end=!i||i===n, r=end?.225:.137;
            box(end?rail:cap,a,h+.485,b,r,1.14,r);
            box(copper,a,h+.088,b,r+.02,.13,r+.02);
            if(end) {
                beam(copper,[a,h+1.037,b],[a,h+1.18,b],.156,.10,12);
                beam(copper,[a,h+1.17,b],[a,h+1.32,b],.103,.015,10);
                beam(gold,[a,h+1.105,b],[a,h+1.14,b],.147,.141,12);
            }
            if (i) block(lerp(x,X,u-.5/n),lerp(z,Z,u-.5/n),abs(X-x)/n+.12,
                abs(Z-z)/n+.12,h-.24,h+1.08+max(0,(y-Y)/n));
        }
        for (const [h,size] of [[.16,.16],[.54,.094],[.94,.135]]) {
            box(rail,(x+X)/2,(y+Y)/2+h,(z+Z)/2,hypot(d,Y-y)+.09,size,size,
                0,x===X?-Math.PI/2:0,Math.atan2(Y-y,d));
        }
    }
    function foot(x,z,top,r=.32,base=soil(x,z)+.21) {
        if (base>=top) return;
        box(stone,x,base-.63,z,r*2.84,1.26,r*2.84);
        box(ash,x,base-.013,z,r*2.58,.137,r*2.58);
        beam(post,[x,base,z],[x,top,z],r,r*.96,14);
        box(dark,x,top-.14,z,r*2.34,.27,r*2.34);
        block(x,z,2*r,2*r,base,top);
        block(x,z,2.84*r,2.84*r,base-1.26,base+.06);
    }
    // The scaffold stops at each individual footing. A tie is only installed
    // where the next post has emerged from the hillside at that level.
    function scaffold() {
        const rows=[-10.8,-7.6,-4.4,-1.2,2,5.2,8.4,11.6,14.6,17.75];
        const xs=Array.from({length:13},(_,i)=>(i-6)*2.89);
        for (const [j,z] of rows.entries()) {
            const edge=j>7?3:0;
            const span=xs[12-edge]*2+1.8;
            box(wood,0,15.16,z,span,.54,.48);
            block(0,z,span,.5,14.84,15.44);
            for(let i=edge;i<=12-edge;i++) {
                const x=xs[i];
                foot(x,z,15.09);
                box(cap,x,15.33,z,1.1,.24,.81);
                for (const h of [5.26,7.82,10.38,12.94,14.51]) {
                    if (soil(x,z)+.32>h) continue;
                    function tie(X,Z,y) {
                        if (soil(X,Z)+.26>y) return;
                        const a=abs(X-x),b=abs(Z-z);
                        box(post,(x+X)/2,y,(z+Z)/2,a?a+.97:.245,.35,b?b+.97:.245);
                        block((x+X)/2,(z+Z)/2,a?a+.97:.245,b?b+.97:.245,y-.175,y+.175);
                    }
                    if (i>edge) tie(xs[i-1],z,h);
                    if (j>0) tie(x,rows[j-1],h-.34);
                    box(wood,x,h+.19,z,.57,.083,.64);
                    box(cap,x-.432,h,z,.078,.489,.294);
                }
            }
        }
        for (let i=-28;i<=28;i++) {
            const x=i*.632, z=abs(x)<9?18.61:12.61;
            box(wood,x,15.55,(z-11.6)/2,.21,.26,z+11.6);
            box(cap,x,15.54,z,.192,.215,.068);
        }
    }
    deck(-18,18,-11.5,12.5,16);
    deck(-9,9,12.5,18.5,16,false);
    scaffold();
    fence(-8.89,18.35,8.89,18.35,16);
    fence(-17.86,-11.34,17.86,-11.34,16);
    for(const s of [-1,1]) {
        fence(8.89*s,12.37,8.89*s,18.35,16);
        fence(s<0?-17.86:8.89,12.37,s<0?-8.89:17.86,12.37,16);
        fence(s*17.86,-11.34,s*17.86,8.03,16);
    }
    // Stacked bearing blocks, cantilevered arms and through beams.
    function column(x,y,z,h,s,m=wood) {
        beam(m,[x,y,z],[x,y+h,z],s*.266,s*.245,12);
        block(x,z,s*.535,s*.535,y,y+h);
        block(x,z,1.96*s,.46*s,y+h-1.18*s,y+h);
        block(x,z,.47*s,2.1*s,y+h-1.18*s,y+h);
        for(const dy of [.075,h-1.25*s])
            beam(copper,[x,y+dy,z],[x,y+dy+.114*s,z],s*.279,s*.279,12);
        for(let j=0;j<3;j++) {
            const v=y+h-(1.07-.368*j)*s;
            box(dark,x,v,z,.647*s,.223*s,.647*s);
            box(m,x,v+.156*s,z,(1.03+.43*j)*s,.15*s,.29*s);
            box(m,x,v+.17*s,z,.31*s,.21*s,(1.17+.45*j)*s);
        }
    }
    const back=-3.4;
    box(dark,0,18.63,back,27,5.26,10.25);
    block(0,back,27.1,10.38,16,22.1);
    for(const s of [-1,1]) {
        const z=back+5.18*s;
        for(let i=-4;i<=4;i++) {
            const x=i*3;
            box(wood,x,18.25,z,2.97,4.5,.16);
            box(i%3?paper:dark,x,18.46,z+s*.09,2.57,2.65,.061);
            for(let j=-6;j<=6;j++) box(dark,x+j*.196,18.46,z+s*.142,.05,2.7,.08);
            for(let j=-2;j<=2;j++) box(wood,x,18.46+j*.643,z+s*.16,2.68,.071,.12);
            for(const d of [-1,1]) box(gold,x+d*1.21,17.06,z+s*.146,.14,.31,.08);
        }
        for(let i=-5;i<=5;i++) {
            const x=i*3.1;
            for(const dz of [s*9.69,s*5.24]) column(x,16,dz,5,1.09);
            if (abs(i)>2 && s>0) column(x,16,11.54,4.7,.97);
        }
        for(let j=-2;j<=2;j++) column(s*15.5,16,j*1.89,5,1.13);
        for(const h of [19.81,20.69,21.19]) {
            box(dark,0,h,9.69*s,33.9,.305,.458);
            box(dark,s*15.5,h,0,.435,.305,22.5);
            block(s*15.5,0,.45,22.52,h-.16,h+.16);
            block(0,s*9.69,33.91,.46,h-.16,h+.16);
        }
        for(let i=-32;i<=32;i++) box(wood,i*.506,21.24,s*10.04,.145,.22,5.1,s*.062);
        for(let j=-20;j<=20;j++) box(wood,s*16.74,21.14,j*.52,4.05,.22,.159,0,0,-s*.07);
        block(s*16.74,0,4.06,21,20.88,21.53);
        block(0,s*10.04,33,5.12,20.94,21.55);
        // The projecting east and west porches have their own transverse gables.
        const cx=s*12.27;
        box(wood,cx,20.31,11.29,9.46,.426,.41);
        box(dark,cx,20.55,11.73,9.94,.17,.45);
        for(let i=-14;i<=14;i++) box(cap,cx+i*.338,20.61,11.98,.112,.157,2.36,.079);
        block(cx,11.83,10,2.8,20.08,21.09);
        roof(cx,20.85,8.84,6.55,6.52,3.19,{cross:true,hip:.57,peak:.72});
    }
    box(dark,0,21.62,0,33.1,1.36,21.2);
    block(0,0,33.1,21.2,20.55,22.3);
    for(let i=-5;i<=5;i++) box(wood,i*3.1,20.53,0,.36,.51,22);
    roof(0,21.54,-.66,20.67,13.66,8.02,{hip:.438,peak:.54});
    // Slatted ceiling and the heads of the long sliding shutters.
    for(const z of [2.14,5.24]) {
        box(wood,0,19.74,z,31.56,.34,.53);
        block(0,z,31.56,.53,19.56,20.98);
        for(let i=-49;i<=49;i++) box(i%5 ? post : wood,i*.312,20.19,z,.082,.61,.094);
    }
    for(const s of [-1,1]) {
        for(const z of [-7,-4,-1]) {
            box(wood,s*13.54,18.24,z,.14,4.48,2.96);
            box(dark,s*13.63,18.02,z,.09,3.47,2.63);
            for(let i=-6;i<=6;i++) box(post,s*13.72,18.02,z+i*.19,.114,3.49,.083);
        }
        block(s*13.61,-3.51,.37,10.02,16,20.97);
    }
    // Alternate the hanging lanterns between the eaves and the inner aisle.
    for(const s of [-1,1]) for(const [bay,z] of [[1.55,10.62],[4.65,7.14],[7.75,10.62],[10.85,7.14]]) {
        const x=s*bay;
        block(x,z,.68,.68,18.9,21.34);
        beam(dark,[x,19.71,z],[x,21.32,z],.025);
        beam(paper,[x,18.93,z],[x,19.75,z],.28,.28,10);
        for(const h of [18.91,19.75]) beam(copper,[x,h,z],[x,h+.07,z],.335,.335,10);
        for(let j=1;j<7;j++) beam(wood,[x,18.96+j*.107,z],[x,18.975+j*.107,z],.289,.289,10);
    }
    box(wood,0,16.52,3.77,4.1,1.04,1.2);
    block(0,3.77,4.1,1.2,16,17.15);
    for(let j=-4;j<=4;j++) box(dark,0,17.094,3.77+j*.13,4.17,.131,.084);

    // Okuno-in, the stair landing, and the sheltered galleries to the hall.
    deck(-57,-48,28,44,19.42,false);
    deck(-52,-48,12,17,16,false);
    deck(-52,-48,26,28,19.42,false);
    deck(-52,-18,8,12,16);
    deck(18,26,8,12,16);
    fence(-47.99,26,-47.99,44,19.42);
    fence(-57,43.89,-48,43.89,19.42);
    fence(-57,28.14,-52,28.14,19.42);
    fence(-51.91,8.1,-51.91,17,16);
    fence(-48.09,12,-48.09,17,16);
    fence(-51.91,26,-51.91,28,19.42);
    for (const x of [-51.91,-48.09]) fence(x,17,x,26,16,19.42);
    for (const [a,b] of [[-48,-32],[-28,-18],[18,22]]) fence(a,11.96,b,11.96,16);
    for (const [a,b] of [[-52,-18],[18,26]]) {
        if(a<0) {
            fence(a,8.06,-44,8.06,16);
            fence(-40,8.06,b,8.06,16);
        } else fence(a,8.06,b,8.06,16);
        block((a+b)/2,10,b-a+.1,4.73,19.23,19.68);
        const n=ceil((b-a)/3.5);
        for (let j=0;j<=n;j++) {
            const x=lerp(a+.26,b-.26,j/n);
            for (const z of [8.31,11.69]) {
                foot(x,z,15.74,.195);
                column(x,16,z,3.52,.7);
            }
            box(wood,x,19.39,10,.21,.26,4.68);
        }
        for(const z of [8.29,11.71]) box(wood,(a+b)/2,19.37,z,b-a,.28,.21);
        roof((a+b)/2,19.64,10,(b-a)/2+.73,2.78,1.43,{slate:true,peak:.89});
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
    for(const x of [-55,-52.3,-48.5]) {
        box(post,x,18.91,36,.43,.6,16);
        block(x,36,.43,16,18.6,19.26);
        for(const z of [28.57,32.4,43.37]) {
            // Two posts bear on the spring's retaining wall, clear of its facing.
            const sill=x===-48.5 && z>31 ? 8.49 : undefined;
            foot(x,z,18.86,.26,sill);
        }
        for(const h of [10.87,14.71,17.93]) {
            box(post,x,h,37.9,.244,.36,11.73);
            block(x,37.9,.244,11.73,h-.18,h+.18);
        }
    }
    const lacquer=w.mat('wood',0xf0551f,.91,1.84);
    const green=w.mat('wood',0x175654);
    // Recessed front, lattice doors and painted bracket complexes of Okuno-in.
    // The gallery level and its cantilever share the very same plank deck.
    function sanctuary(x,y,z,a,b,{cross=false,paint=wood,slate=false,porch=0}={}) {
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
            for(let i=-2.5;i<=2.5;i++) {
                const t=i*u*.4;
                column(x+(cross?face:t),y,z+(cross?t:face),4.44,.85,porch?post:paint);
                for(let k=0;k<3;k++) {
                    local(k===1?green:paint,t,3.91+k*.236,face+s*(.19+.21*k),.33,.22,.88);
                    local(k===1?paint:green,t,4.05+k*.236,face+s*(.53+.21*k),.72+k*.16,.137,.19);
                }
            }
            for(let i=-2;i<=2;i++) {
                const t=i*u*.4,width=u*.4-.16;
                local(porch?post:dark,t,1.55,v*s,width,3.1,.24);
                if(!porch || abs(i)<2) {
                    local(dark,t,1.48,v*s+s*.13,width-.21,2.76,.14);
                    for(let j=-5;j<=5;j++) local(green,t+j*(width-.26)/11,1.48,v*s+s*.23,.065,2.72,.07);
                    for(let j=-4;j<=4;j++) local(porch?green:post,t,1.48+j*.293,v*s+s*.26,width-.16,.054,.065);
                    for(const d of [-1,1]) local(gold,t+d*width*.432,1.51,v*s+s*.27,.091,.23,.11);
                }
                if(abs(i)<2) local(paint,t+u*.2,1.51,v*s,.27,3.12,.28);
                local(paint,u*s,2.1,i*v*.373,.26,4.21,.26);
            }
            for(const h of [.23,2.95,3.96,4.37]) {
                local(paint,0,h,s*v,2*u+.3,.189,.29);
                local(paint,s*u,h,centre,.23,.189,2*v+porch);
            }
            if(porch && s>0) {
                local(paper,0,3.57,front,2*u,.87,.18);
                local(lacquer,0,3.1,front,2*u+.48,.24,.33);
                local(lacquer,0,3.95,front,2*u+.48,.19,.34);
                solid(0,front+.42,2*u+.58,1.36,2.97,4.91);
            }
        }
        roof(x+(cross?centre:0),y+4.69,z+(cross?0:centre),u+2.28,v+centre+2.18,
            porch?4.81:3.91,{cross,slate,peak:porch?.38:.56,hip:porch?0:.5});
    }
    // Small roofed lanterns and open shutters on the recessed front.
    for(const z of [30.16,41.84]) {
        box(dark,-53.58,23.12,z,.16,1.94,.11);
        beam(paper,[-53.58,21.92,z],[-53.58,22.74,z],.304,.304,12);
        for(let i=0;i<=7;i++) {
            const h=21.91+i*.116;
            beam(copper,[-53.58,h,z],[-53.58,h+(i%7?.019:.074),z],i%7?.311:.357);
        }
        block(-53.58,z,.71,.71,21.91,23.91);
    }
    paper.emissive.setHex(0x382107);
    w.glow(paper,.15,3.55);
    sanctuary(-60,19.42,36,4.7,7.51,{cross:true,porch:3.68,paint:lacquer});
    sanctuary(11,16,-24,7.66,5.75);
    sanctuary(-32,16,-8.54,6.24,4.81,{slate:true});
    sanctuary(-50,16,-8.54,5.86,4.81,{paint:lacquer});
    sanctuary(52,16,-40,7.58,5.91,{paint:red,slate:true});
    sanctuary(34,16,-40,5.59,4.83,{paint:wood});
    function pagoda(x,y,z,scale,slate) {
        const part=(m,u,h,v,a,b,d)=>box(m,x+u*scale,y+h*scale,z+v*scale,a*scale,b*scale,d*scale);
        const solid=(r,lo,hi)=>block(x,z,2*r*scale,2*r*scale,y+lo*scale,y+hi*scale);
        part(ash,0,-.32,0,10.2,1.52,10.2);
        part(wood,0,.47,0,9.3,.31,9.3);
        solid(5.1,-1,.67);
        for(let i=0;i<3;i++) {
            const s=4.08-.56*i,h=.58+i*5.33;
            part(paper,0,h+1.97,0,2*s,4.1,2*s);
            solid(s+.25,h,h+5.5);
            if(i) {
                part(wood,0,h+.14,0,2*s+1.31,.34,2*s+1.31);
                solid(s+.73,h-.14,h+1.32);
            }
            for(const d of [-1,1]) {
                for(let j=-2;j<=2;j++) {
                    const u=j*s*.5;
                    column(x+d*s*scale,y+h*scale,z+u*scale,4.12*scale,.83*scale,lacquer);
                    column(x+u*scale,y+h*scale,z+d*s*scale,4.12*scale,.83*scale,lacquer);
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
                part(dark,0,h+1.64,d*(s+.02),s*.86,3.11,.17);
                for (let j=-4;j<=4;j++) part(red,j*s*.094,h+1.61,d*(s+.152),.125,3.16,.107);
            }
            part(red,0,h+4.26,0,2*s+2,.47,2*s+2);
            solid(s+1.55,h+3.49,h+4.71);
            roof(x,y+(h+4.48)*scale,z,(s+2.48)*scale,(s+2.48)*scale,3.14*scale,{slate,peak:0,hip:0});
        }
        const mast=(m,h,H,r,R)=>beam(m,[x,y+h*scale,z],[x,y+H*scale,z],r*scale,R*scale,12);
        mast(copper,18,25.4,.195,.068);
        for (let j=0;j<9;j++) {
            const h=19.4+j*.53,r=.73-j*.048;
            mast(copper,h,h+.12,r,r*.83);
            mast(gold,h+.12,h+.16,r*.8,r*.75);
        }
        mast(gold,25,25.74,.197,.002);
        solid(.74,18,23.84);
        solid(.22,23.84,25.74);
    }
    pagoda(74,16,-40,1.17,true);
    pagoda(14,southLevel,89,.736,false);
    // Stone balustrades around the two tower terraces.
    for(const [x,z,h,a] of [[74,-40,16,7.41],[14,89,southLevel,6.01]]) {
        for(const d of [-1,1]) {
            const u=x+d*a;
            for(let j=0;j<=12;j++) {
                const v=z+a*(j/6-1);
                box(ash,u,h+.34,v,.154,.91,.154);
                if(j%4===0) box(stone,u,h+.84,v,.23,.161,.23);
            }
            for(const y of [h+.16,h+.71]) box(stone,u,y,z,.164,.142,2*a);
            block(u,z,.19,a*2+.19,h-.18,h+.89);
        }
    }
    // Sai-mon opens towards the city. The stairs pass through its middle bay.
    for(const x of [89.1,93.1]) {
        for(const v of [-4.81,-1.87,1.87,4.81]) {
            column(x,16,-40+v,5.16,1.22,lacquer);
            box(green,x,20.12,-40+v,.82,.24,.68);
            box(gold,x,20.24,-40+v,.83,.062,.71);
        }
        for(const d of [-1,1]) {
            box(red,x,18.06,-40+3.34*d,.24,4.18,2.94);
            box(dark,x,18.13,-40+3.34*d,.3,2.19,2.52);
            block(x,-40+3.34*d,.45,2.94,16,20.36);
            for(let j=-5;j<=5;j++) box(green,x,18.13,-40+3.34*d+j*.207,.38,2.22,.069);
        }
        for(const h of [19.8,20.58,21]) box(lacquer,x,h,-40,.45,.367,11.89);
    }
    block(91,-40,5.38,11.89,19.58,21.12);
    roof(91,21.12,-40,7.15,4.19,3.78,{cross:true,peak:.75});
    for(const x of [95,110]) for(const d of [-1,1]) w.lantern(x,x===95?16:9.88,-40+d*2.81,1.21);
    finish();
    return function floor(x,z,eye) {
        for(const [x0,x1,z0,z1,y] of decks)
            if (x>=x0 && x<=x1 && z>=z0 && z<=z1 && (eye==null||eye>y-.46)) return y;
        if(x>=-52 && x<=-48 && z>17 && z<26) {
            const y=16+ceil((z-17)*2)*.19;
            if (eye==null||eye>y-.46) return y;
        }
        return null;
    };
}
