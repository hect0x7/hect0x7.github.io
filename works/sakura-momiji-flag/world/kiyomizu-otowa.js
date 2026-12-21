import * as T from 'three';
import { valleyLevel as floor } from './kiyomizu-paths.js?v=110';
import { incenseSmoke } from './life.js?v=110';

const { sin, cos, abs, PI }=Math;
const waterX=-44.48, lipX=waterX-.14, dropHeight=3.69;
const approachX=-47.28, tread=.4, rise=.182;
// West-facing spouts directly below the Okuno-in rail. Use the same
// centres for the stone troughs, falling water, splash and pool shader.
const spacing=1.43, jets=[38-spacing,38,38+spacing];

// Tea courts on the Otowa loop (OpenStreetMap buildings 10, 27, 13 and
// 66). In site coordinates the first three face west, Shitakiri faces
// north. The occupied rectangles include the open engawa at the front.
const courts=[
    {x:-10.5,z:43.3,y:2.86,a:3.8,back:3.5,front:4.5,bays:3},
    {x:-10.3,z:62.9,y:4.20,a:6.9,back:4.2,front:5.1,bays:5},
    {x:-4.5,z:80.5,y:6.80,a:3.8,back:3.2,front:4.1,bays:3},
    {x:67.2,z:39.8,y:2.86,a:2.9,back:2.9,front:3.9,bays:3,north:true}
];
function margin(x,z,c) {
    const u=c.north?x-c.x:z-c.z, v=c.north?c.z-z:x-c.x;
    return Math.max(abs(u)-c.a,v-c.front,-v-c.back);
}
export function teaClear(x,z) {
    return z>=32 && z<88 && courts.some(c=>margin(x,z,c)<3.1);
}
export function teaGround(x,z,y) {
    if(z<31 || z>89) return y;
    for(const c of courts) {
        const d=margin(x,z,c);
        if(d>4) continue;
        // Keep the side of the plinth facing the walkway open to the steps.
        const v=c.north?c.z-z:x-c.x;
        const fade=Math.max(d/4,(v-c.front)/.5);
        y=T.MathUtils.lerp(c.y-.33,y,T.MathUtils.smoothstep(fade,0,1));
    }
    return y;
}

// The runnel lips, ripple centres and splashes use a common local origin.
// The water contracts with increasing speed below each stone chute.
function spring(w,stone) {
    const light={time:w.clock,nightMix:w.nightMix,lampMix:w.lampMix,duskMix:w.duskMix};
    const pool=new T.ShaderMaterial({
        uniforms:{...light,noiseMap:w.sky.noiseMap,bed:{value:w.texture('stone',1,1,true)}},
        vertexShader:`
            varying vec2 p;
            void main(){
                p=position.xz;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            uniform float time,nightMix,lampMix,duskMix;
            uniform sampler2D noiseMap,bed;
            varying vec2 p;
            void main() {
                vec2 q=p+vec2(.31,0.);
                q.y-=clamp(floor(q.y/${spacing}+.5),-1.,1.)*${spacing};
                float r=length(q);
                vec2 noise=texture2D(noiseMap,p*.6+time*vec2(.021,.013)).xy-.5;
                float crest=sin(r*36.-time*13.+noise.x*2.);
                vec2 st=p+.021*(noise+.33*crest*q/max(r,.01));
                vec2 d=abs(fract(st*1.86)-.5);
                vec3 c=texture2D(bed,st*.69).rgb*vec3(.139,.17,.078);
                c*=1.-.6*smoothstep(.46,.498,max(d.x,d.y));
                c+=vec3(.013,.035,.037)*(.65+.44*noise.g+.52*crest*exp(-r*1.4));
                c+=(.28+.35*noise.x)*exp(-r*r*22.);
                // Two granite lanterns face each other across the pool.
                float path=p.x+.03+noise.x*.52+crest*.075;
                float glint=exp(-path*path*4.)*smoothstep(.4,3.,abs(p.y));
                c*=mix(vec3(1.),vec3(.39,.52,.83),nightMix);
                c+=vec3(.39,.18,.047)*lampMix*glint*(.6+.39*crest+.3*noise.y);
                c+=vec3(.053,.018,.004)*duskMix*(.7+.55*noise.x);
                gl_FragColor=vec4(c,1.);
            }`
    });
    const stream=new T.ShaderMaterial({
        uniforms:light,transparent:true,depthWrite:false,
        vertexShader:`
            uniform float time;
            varying vec2 st;
            void main(){
                st=uv;
                vec3 p=position;
                float drop=sqrt(max(0.,1.-uv.y));
                float speed=drop*50.-time*29.;
                p.x+=.14*drop+.013*sin(speed)*drop;
                p.z+=.017*drop*cos(.76*speed);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform float time,nightMix,lampMix,duskMix;
            void main(){
                float h=sqrt(1.01-st.y)*50.-time*29.;
                float sparkle=.5+.5*cos(31.416*st.x+.64*cos(h)+.48*sin(h*1.92));
                float spec=pow(sparkle,5.)*(.75+.41*sin(h));
                vec3 water=mix(vec3(.61,.78,.88),vec3(.17,.29,.45),nightMix);
                vec3 reflection=vec3(1.26)-nightMix*vec3(.43,.56,.63);
                water+=vec3(.23,.095,.02)*(duskMix+lampMix*(1.-st.y));
                gl_FragColor=vec4(water+reflection*spec,.52+.39*spec);
            }`
    });
    const level=floor-.48;
    w.mesh(new T.PlaneGeometry(4.34,6).rotateX(-PI/2),pool,false,false).position.set(-44.17,level,38);
    const jet=new T.CylinderGeometry(.047,.031,dropHeight,8,29, true);
    for(const z of jets) {
        w.mesh(jet,stream,false,false).position.set(lipX,level+dropHeight/2-.005,z);
        for(const s of [-1,1]) {
            const x=waterX+s*.42;
            w.beam(stone,[x,level-.42,z],[x,level+.132,z],.32,.306,10);
            w.block(x,z,.59,.61,level-.49,level+.14);
        }
    }
    const spray=new T.ShaderMaterial({
        uniforms:light,
        vertexShader:`
            uniform float time;
            attribute float phase;
            void main(){
                float t=fract(phase*5.7+time*(2.3+.44*sin(phase)));
                float r=.03+t*(.19+.1*cos(phase*16.));
                vec3 p=position+vec3(cos(phase)*r,t*(1.-t)*(.34+.38*cos(phase*9.)),sin(phase)*r);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
                gl_PointSize=clamp(14./gl_Position.w,1.,3.);
            }`,
        fragmentShader:`
            uniform float nightMix;
            void main(){
                gl_FragColor=vec4(mix(vec3(.82,1.,1.),vec3(.42,.53,.73),nightMix),1.);
            }`
    });
    const mist=new T.BufferGeometry(), points=[], phase=[];
    for(let i=0;i<226;i++) {
        points.push(waterX,level+.041,jets[i%3]);
        phase.push(i*2.399);
    }
    mist.setAttribute('position',new T.Float32BufferAttribute(points,3));
    mist.setAttribute('phase',new T.Float32BufferAttribute(phase,1));
    w.scene.add(new T.Points(mist,spray));
    incenseSmoke(w,{sources:jets.map(z=>[waterX,level+.034,z]),mist:true});
}

function teaHouse(w,wood,dark,tile,stone,roof,lights) {
    const {box,block,beam}=w;
    const red=w.mat('paper',0xdf2113,1.1,1.42), cream=w.mat('paper',0xf9da9f);
    const lantern=w.mat('paper',0xffdfa7,1,1,'tea-lamp');
    const shoji=w.mat('paper',0xdab68a,1,1,'tea-screen');
    lantern.emissive.setHex(0xffad50);
    shoji.emissive.setHex(0xff9443);
    lantern.emissiveMap=lantern.map;
    shoji.emissiveMap=shoji.map;
    w.glow(lantern,0,4.1);
    w.glow(shoji,0,1.12);
    const plaster=w.mat('plaster',0xe9dcbd,4,1);
    const bamboo=w.mat('wood',0xb7864b);
    const roofLevel=floor+3.49;
    // A service window under a deep tiled awning and split noren.
    box(stone,-31,floor-.16,51.48,12,.78,6.12);
    box(plaster,-31,floor+1.61,53.61,11.87,3.02,1.76);
    box(dark,-31,floor+1.61,52.66,10.8,2.47,.2);
    block(-31,51.48,12,6.18,floor-.8,roofLevel+.17);
    for(const x of [-36.82,-25.18]) {
        box(plaster,x,floor+1.56,51.48,.18,2.98,6.04);
        for(let i=0;i<8;i++) box(wood,x,floor+1.53,48.57+i*.81,.21,3.06,.142);
    }
    for(let i=0;i<7;i++) {
        const x=-36.8+i*1.934;
        for(const z of [48.51,54.38]) box(wood,x,floor+1.52,z,.18,3.07,.18);
        if(i>0 && i<6) continue;
        for(let j=-3;j<4;j++) box(dark,x+(i?-.91:.91)+j*.253,floor+1.49,48.57,.083,2.84,.18);
    }
    box(wood,-31,floor+.58,48.62,11.61,.93,.23);
    box(bamboo,-31,floor+1.08,48.45,11.92,.13,.62);
    box(wood,-31,floor+2.9,48.43,12.24,.26,.31);
    for(let i=-7;i<=7;i++) {
        const x=-31+i*.504;
        box(red,x,floor+2.53,48.26,.487,.74,.043,.081*sin(i),sin(i*8)*.062);
        box(cream,x,floor+2.26,48.23,.481,.041,.044);
    }
    for(const x of [-35.74,-26.26]) {
        lights.push(new T.Vector3(-x,floor+2.335,47.92));
        beam(lantern,[x,floor+1.91,47.92],[x,floor+2.76,47.92],.28,.28,14);
        for(let i=0;i<=10;i++) {
            const h=floor+1.9+i*.084;
            beam(i%10?wood:dark,[x,h,47.92],[x,h+(i%10?.012:.077),47.92],.288,.288,14);
        }
    }
    for(const d of [-1,1]) {
        box(tile,-31,roofLevel,51.48+2.027*d,13.48,.168,4.31,d*.32);
        box(dark,-31,roofLevel-.124,51.48+2.027*d,13.48,.154,4.31,d*.32);
        for(let i=-29;i<=29;i++) {
            const x=-31+i*.226;
            beam(tile,[x,roofLevel+.77,51.48],[x,roofLevel-.56,51.48+d*4.08],.062);
        }
        block(-31,51.48+d*2.03,13.49,4.13,roofLevel-.91,roofLevel+.85);
    }
    box(dark,-31,roofLevel-.71,51.48,11.9,.34,5.86);
    for(let i=0;i<12;i++) box(wood,-31,roofLevel-.51+i*.081,51.48,11.88,.083,5.86-.49*i);
    // Fittings in the kiosk stay behind the counter, visible between the split curtains.
    for(const x of [-34.75,-31,-27.25]) {
        box(shoji,x,floor+1.74,52.48,2.98,1.58,.12);
        for(let i=-5;i<=5;i++) box(wood,x+i*.267,floor+1.74,52.39,.056,1.61,.065);
        for(const h of [1,1.51,2.05,2.52]) box(dark,x,floor+h,52.31,3.07,.061,.1);
        box(dark,x,floor+1.168,48.36,.74,.042,.32);
        for(const u of [-.24,0,.24]) beam(stone,[x+u,floor+1.18,48.36],[x+u,floor+1.32,48.36],.056,.084,9);
    }
    beam(tile,[-37.89,roofLevel+.87,51.48],[-24.11,roofLevel+.87,51.48],.161);
    for(const x of [-36.1,-32.79,-29.21,-25.9]) {
        for(const u of [-1,1]) for(const v of [-.3,.3])
            box(wood,x+u,floor+.201,46.41+v,.132,.429,.142);
        box(wood,x,floor+.397,46.41,2.67,.114,.87);
        box(red,x,floor+.47,46.41,2.73,.045,.92);
        for(const side of [-1,1]) box(red,x+1.35*side,floor+.363,46.41,.044,.231,.92);
        block(x,46.41,2.75,.94,floor,floor+.499);
    }
    // The tea courts share one instanced oil-paper canopy and the same
    // bamboo rib batch. Keep poles within the bench footprint.
    const silk=red.clone();
    silk.side=T.DoubleSide;
    const shades=[];
    function parasol(x,y,z,r,h) {
        beam(bamboo,[x,y,z],[x,h+.13,z],.052);
        block(x,z,.109,.11,y,h+.15);
        shades.push(new T.Matrix4().makeScale(r,r,r).setPosition(x,h,z));
        for(let i=0;i<32;i++) {
            const a=PI*i/16;
            beam(bamboo,[x,h-.048,z],[x+r*cos(a),h-.37*r,z+r*sin(a)],.014,.014,4);
        }
        block(x,z,2*r,2*r,h-.37*r,h+.11);
    }
    for(const x of [-36.16,-25.84]) parasol(x,floor,47.03,1.79,floor+2.89);

    for(const {x,y,z,a,back,front,bays,north} of courts) {
        // u runs along the eaves, v out toward the path. Both the kitchen
        // and open seating area have a full floor beneath them.
        const pt=(u,h,v)=>north?[x+u,y+h,z-v]:[x+v,y+h,z+u];
        const panel=(m,u,h,v,w,t,d)=>box(m,...pt(u,h,v),north?w:d,t,north?d:w);
        const solid=(u,v,w,d,lo,hi)=>{
            const [X,,Z]=pt(u,0,v);
            block(X,Z,north?w:d,north?d:w,y+lo,y+hi);
        };
        const mid=(front-back)/2,depth=back+front,span=2*a;
        const pitch=(span-.32)/bays,screen=-back+1.56,line=front-2.06;
        const tall=bays===5,soffit=tall?3.5:3.19;
        panel(stone,0,-1.03,mid,span-.22,1.83,depth-.22);
        solid(0,mid,span,depth,-1.94,0);
        for(let j=0;j<4;j++) {
            const n=Math.ceil(span/1.18)+j%2;
            for(let i=0;i<n;i++)
                panel((i+j)%3?stone:tile,-a+span*(i+.5)/n,-.36-j*.41,front-.17,
                    span/n-.026,.395,.33+.035*sin(i*2.4));
            const m=Math.ceil(depth/1.13)+j%2;
            for(const d of [-1,1]) for(let i=0;i<m;i++)
                panel((i+2*j)%5?stone:tile,d*(a-.17),-.36-j*.41,-back+depth*(i+.5)/m,
                    .34,.395,depth/m-.026);
        }
        panel(dark,0,-.142,mid,span,.15,depth);
        const boards=Math.ceil(depth/.26);
        for(let i=0;i<boards;i++)
            panel(wood,0,-.043,-back+depth*(i+.5)/boards,span,.086,depth/boards-.009);
        panel(plaster,0,soffit/2,(screen-back)/2,span-.28,soffit,1.56);
        solid(0,(screen-back)/2,span,1.56,0,soffit);
        panel(dark,0,soffit-.08,-.45,span,.18,back+line+.36);
        solid(0,-.45,span,back+line+.36,soffit-.18,soffit+.14);
        for(const side of [-1,1]) {
            panel(plaster,side*(a-.16),1.26,screen+.67,.16,2.52,1.34);
            solid(side*(a-.16),screen+.67,.16,1.34,0,2.52);
            for(const h of [.24,2.42,soffit-.22])
                panel(dark,side*(a-.16),h,screen+.67,.21,.135,1.42);
        }
        for(const v of [line,-back+.16]) {
            panel(dark,0,soffit-.25,v,span+.39,.24,.26);
            panel(plaster,0,soffit-.62,v,span-.32,.54,.14);
            panel(wood,0,soffit-.92,v,span,.11,.18);
            for(let j=0;j<=bays;j++) {
                const u=(j-bays*.5)*pitch;
                panel(dark,u,soffit/2,v,.18,soffit,.18);
                panel(stone,u,.095,v,.235,.19,.235);
                panel(wood,u,soffit-.35,v,.47,.13,.49);
                solid(u,v,.2,.2,0,soffit);
            }
        }
        // Cedar kōshi over the glowing paper screens, and bound tatami
        // mats under the eaves either side of the central service window.
        for(let i=0;i<bays;i++) {
            const u=(i-(bays-1)*.5)*pitch;
            panel(u?shoji:dark,u,1.36,screen+.04,pitch-.13,2.13,.08);
            for(let j=-5;j<=5;j++)
                panel(wood,u+j*pitch/11,1.36,screen+.12,.044,2.15,.08);
            for(const h of [.31,1.17,2.43]) panel(dark,u,h,screen+.14,pitch,.095,.08);
            if(!u) {
                panel(wood,u,.56,screen+.46,pitch-.14,1.12,.74);
                panel(bamboo,u,1.13,screen+.55,pitch,.095,1.03);
                solid(u,screen+.55,pitch,1.03,0,1.18);
                for(let j=-2;j<=2;j++) panel(red,j*pitch/5,2.24,screen+.85,pitch*.19,.6,.06);
                continue;
            }
            for(const side of [-1,1]) {
                const t=u+side*pitch*.22;
                panel(dark,t,.09,screen+1.12,pitch*.44,.18,1.79);
                panel(bamboo,t,.18,screen+1.12,pitch*.44-.067,.046,1.74);
            }
            const v=front-.87;
            panel(wood,u,.41,v,pitch-.38,.11,.82);
            panel(red,u,.49,v,pitch-.34,.06,.87);
            for(const d of [-1,1]) {
                panel(red,u+d*(pitch/2-.19),.38,v,.05,.21,.87);
                panel(dark,u+d*(pitch/2-.34),.2,v,.135,.4,.65);
            }
            solid(u,v,pitch-.34,.87,0,.52);
            if(i===0 || i===bays-1) {
                const [X,,Z]=pt(u,0,v+.36);
                parasol(X,y,Z,Math.min(1.59,pitch*.64),y+2.65);
            }
        }
        for(const d of [-1,1]) {
            const u=d*pitch*.36,at=h=>pt(u,h,line+.17);
            const [x,y,z]=at(soffit-.765);
            lights.push(new T.Vector3(-x,y,z));
            beam(lantern,at(soffit-1.1),at(soffit-.43),.22,.22,14);
            for(let i=0;i<=8;i++) {
                const h=soffit-1.11+i*.084;
                beam(i%8?wood:dark,at(h),at(h+(i%8?.011:.061)),.224,.224,14);
            }
            panel(dark,u,soffit-.23,line+.17,.046,.47,.046);
        }
        const [X,H,Z]=pt(0,soffit+.13,-.49);
        roof(X,H,Z,a+.78,back+.58,tall?2.1:1.57,
            {cross:!north,slate:true,hip:0,peak:tall?.61:.35,gableEnd:north});
    }
    const profile=[[1,-.37],[.38,-.062],[.016,0]].map(([r,h])=>new T.Vector2(r,h));
    const silkMesh=new T.InstancedMesh(new T.LatheGeometry(profile,32),silk,shades.length);
    shades.forEach((matrix,i)=>silkMesh.setMatrixAt(i,matrix));
    silkMesh.castShadow=silkMesh.receiveShadow=true;
    w.scene.add(silkMesh);
    // Limit the pool of each lantern to nearby wood and masonry. This
    // keeps the cedar lattice visible against the light through the paper.
    for(const mat of [wood,dark,stone,bamboo,plaster,red,silk]) otowaLight(w,mat,lights);
}

function otowaLight(w,mat,lights) {
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{otowaLamps:{value:lights},lampMix:w.lampMix,washMix:w.washMix});
        shader.fragmentShader=`
            uniform vec3 otowaLamps[${lights.length}];
            uniform float lampMix,washMix;
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
            if(lampMix>0. || washMix>0.) {
                vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 n=inverseTransformDirection(normal,viewMatrix);
                float light=0.;
                for(int i=0;i<${lights.length};i++) {
                    vec3 ray=otowaLamps[i]-p;
                    float d2=dot(ray,ray);
                    float cosine=max(0.,dot(ray,n)*inversesqrt(.04+d2));
                    light+=(.3+.7*cosine)*(1.-smoothstep(5.,17.,d2))/(.72+d2);
                }
                vec3 d=(p-vec3(46.,5.,38.))/vec3(4.,3.7,4.6);
                float spring=exp(-dot(d,d))*(.48+.39*max(-n.x,0.));
                outgoingLight+=diffuseColor.rgb*vec3(1.,.49,.16)*(2.7*light*lampMix+spring*washMix);
            }
            #include <opaque_fragment>`);
    };
}

export function otowa(w,roof) {
    const {box,beam,block}=w;
    const stone=w.mat('stone',0xa29f96,1.44,.97), moss=w.mat('stone',0x606349,1.12,.55);
    const granite=w.mat('stone',0xc6beb0,2.47,.8), dark=w.mat('wood',0x402f25);
    const wood=w.mat('wood',0x865e44,1,2.1), tile=w.mat('tile',0x596159,3.6,1.4);
    const h=floor+5*rise;
    const lichen=w.mat('stone',0x978e78,1.6,1.2);
    const lights=[];
    // Retaining courses under the eastern veranda with a raised drawing
    // platform, two short flights and a pair of turned stone columns.
    box(moss,-49.34,h+1.65,38,1.69,6.34,14);
    block(-49.34,38,2.12,14,floor-1,h+4.87);
    for(let i=0;i<13;i++) {
        const count=13+Math.floor(2.8*sin(i*7.93));
        let near=31;
        for(let j=0;j<count;j++) {
            const u=sin(91.33*i+135.11*j);
            const far=31+14*(j+1)/count+(j===count-1?0:u*.169);
            box(u>.4 ? lichen : (u<-.72 && (i<5 || j<2) ? moss:stone),
                -48.46,h-1+i*.45,(near+far)/2,.37+.072*sin(j*4+i),.435,far-near-.013);
            near=far;
        }
    }
    // A small votive niche rises above the water gable. Capstones and a
    // second ledge catch the wet vegetation along the face of the cliff.
    const paint=w.mat('wood',0xca4926), verdigris=w.mat('wood',0x285751);
    box(dark,-48.35,h+5.86,38,.75,2.27,2.81);
    block(-48.35,38,.94,2.94,h+4.6,h+7.34);
    for(const side of [-1,1]) {
        box(paint,-47.89,h+5.91,38+side*1.32,.21,2.41,.21);
        box(wood,-47.94,h+5.95,38+side*.59,.12,1.91,1.04);
        box(dark,-47.85,h+5.95,38+side*.59,.095,1.68,.87);
        box(granite,-47.78,h+5.94,38+side*.16,.09,.32,.14);
        for(let j=0;j<5;j++) {
            const z=38+side*(1.64+j*1.16);
            box(stone,-48.73,h+5.06,z,.21,.78,.21);
            box(granite,-48.73,h+5.42,z,.27,.11,.26);
            block(-48.73,z,.3,.3,h+4.66,h+5.49);
        }
        for(const dy of [4.87,5.3]) {
            box(granite,-48.73,h+dy,38+side*3.93,.16,.14,4.63);
            block(-48.73,38+side*3.93,.16,4.63,h+dy-.07,h+dy+.07);
        }
    }
    for(const dy of [4.89,6.97]) box(paint,-47.89,h+dy,38,.22,.19,2.98);
    box(verdigris,-48.33,h+7.17,38,1.46,.19,3.57);
    block(-48.33,38,1.46,3.57,h+7.05,h+7.32);
    box(granite,-48.98,h+4.67,38,1.32,.23,14.45);
    box(stone,-47.38,h-1.35,38,2.94,2.7,10);
    box(granite,-47.32,h-.13,38,2.89,.26,10);
    block(-47.38,38,2.94,10,h-2.7,h);
    for(const side of [-1,1]) {
        for(let i=0;i<5;i++) {
            const top=h-(i+1)*rise+.012, z=38+side*(5+(i+.5)*tread);
            box(i%2?stone:granite,approachX,top-.58,z,2.81,1.16,tread);
            box(granite,approachX,top-.057,z+side*.165,2.83,.104,.086);
            block(approachX,z,2.81,tread,top-1.16,top);
        }
        const z=38+side*1.85;
        for(const [a,b,r,R] of [[0,.18,.34,.34],[.18,.31,.31,.225],[.31,2.48,.201,.198],[2.48,2.72,.22,.295]])
            beam(granite,[-46.19,h+a,z],[-46.19,h+b,z],r,R,12);
        block(-46.19,z,.57,.57,h,h+2.81);
        box(granite,-46.15,h+.36,38+side*3.43,.2,.72,2.96);
        block(-46.15,38+side*3.43,.23,2.96,h,h+.75);
        box(stone,-46.41,h+3.04,38+side*1.31,4.89,.22,2.77,side*.312);
        box(tile,-46.41,h+3.19,38+side*1.31,4.92,.124,2.8,side*.312);
        block(-46.41,38+side*1.31,4.94,2.71,h+2.5,h+3.71);
        beam(granite,[-43.95,h+3.49,38],[-43.95,h+2.66,38+side*2.61],.099);
        beam(moss,[-43.95,h+3.66,38],[-43.95,h+2.83,38+side*2.61],.067);
        box(stone,-46.4,h+2.59,38+side*1.85,.95,.34,.87);
        block(-46.4,38+side*1.85,.95,.87,h+2.39,h+2.79);
        for(const i of [0,1,2,3]) {
            const x=-47.88+.94*i;
            box(granite,x,h+2.88,38+side*1.31,.14,.119,2.76,side*.312);
        }
        for(const v of [3.81,4.92]) {
            box(stone,-46.14,h+.36,38+side*v,.26,.86,.23);
            box(granite,-46.14,h+.82,38+side*v,.35,.113,.32);
        }
        box(granite,-46.12,h+.71,38+side*3.42,.27,.14,3.19);
        block(-46.12,38+side*3.42,.27,3.19,h,h+.84);
        for(let i=0;i<4;i++)
            box(granite,-43.98,h-1.04-.151*i,38+side*(2.85-i*.334),3.88,.48,.332);
        w.lantern(-44.14,floor,38+side*4.49,1.02);
        lights.push(new T.Vector3(44.14,floor+1.31*1.02,38+side*4.49));
    }
    // Open gable and projecting tile caps above the three channels.
    for(const side of [-1,1]) {
        for(let j=0;j<16;j++) {
            const x=-48.69+j*.31;
            beam(tile,[x,h+3.69,38],[x,h+2.85,38+side*2.66],.069,.093,10);
        }
        beam(dark,[-43.92,h+3.41,38],[-43.92,h+2.65,38+side*2.47],.082);
    }
    beam(stone,[-48.96,h+3.69,38],[-43.85,h+3.69,38],.136);
    box(stone,-46.42,h+2.39,38,1.11,.34,4.91);
    block(-46.42,38,1.11,4.91,h+2.21,h+2.57);
    for(const z of jets) {
        box(granite,lipX-1.82,h+2.31,z,3.64,.19,.39);
        for(const d of [-1,1]) box(moss,-46.44,h+2.45,z+d*.165,3.64,.14,.073);
        block(-46.44,z,3.64,.39,h+2.21,h+2.53);
        box(dark,-48.1,h+1.04,z,.39,2.16,1.14);
        box(wood,-47.85,h+.17,z,.38,.32,1.27);
    }
    // Long bamboo ladles on the rail face the three separate streams.
    for(const z of jets) {
        box(verdigris,-47.826,h+1.086,z,.115,1.62,.95);
        for(let j=-3;j<=3;j++) box(dark,-47.748,h+1.086,z+j*.129,.055,1.64,.058);
        // With the handle inclined over the rail the contact is on its
        // forward shoulder. A short cradle supports the upper end.
        box(verdigris,-46.31,h+.85,z-.43,.46,.058,.08);
        box(verdigris,-46.35,h+.957,z-.43,.077,.172,.08);
        beam(wood,[-46.35,h+1.071,z-.43],[-45.82,h+.801,z+.43],.027);
        beam(granite,[-45.82,h+.762,z+.43],[-45.82,h+.942,z+.43],.093);
    }
    beam(verdigris,[-46.14,h+.86,36.15],[-46.14,h+.86,39.85],.063);
    block(-46.14,38,.39,3.72,h,h+.94);
    block(-48,38,.72,4.5,h,h+2.22);
    box(granite,-42.07,floor-.34,38,.23,.74,6.18);
    block(-44,38,4,6,floor-1,floor+.13);
    spring(w,moss);
    teaHouse(w,wood,dark,tile,stone,roof,lights);
    for(const mat of [lichen,granite,moss,paint,verdigris]) otowaLight(w,mat,lights);
    return (x,z)=>{
        for(const c of courts) if(margin(x,z,c)<1e-6) return c.y;
        if(abs(x-approachX)>1.405 || abs(z-38)>7) return null;
        const n=Math.min(5,Math.ceil(Math.max(0,abs(z-38)-5)/tread));
        return n?h-rise*n+.012:h;
    };
}
