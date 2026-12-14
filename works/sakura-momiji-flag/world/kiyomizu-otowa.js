import * as T from 'three';
import { valleyLevel as floor } from './kiyomizu-paths.js?v=87';

const { sin, cos, abs, PI }=Math;
const waterX=-44.48;

// The runnel lips, ripple centres and splashes use a common local origin.
// The water contracts with increasing speed below each stone chute.
function spring(w,stone) {
    const pool=new T.ShaderMaterial({
        uniforms:{time:w.clock,noiseMap:w.sky.noiseMap,bed:{value:w.texture('stone',1,1,true)}},
        vertexShader:`
            varying vec2 p;
            void main(){
                p=position.xz;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            uniform float time;
            uniform sampler2D noiseMap,bed;
            varying vec2 p;
            void main() {
                vec2 q=p+vec2(.31,0.);
                q.y-=clamp(floor(q.y/1.43+.5),-1.,1.)*1.43;
                float r=length(q);
                vec2 noise=texture2D(noiseMap,p*.6+time*vec2(.021,.013)).xy-.5;
                float crest=sin(r*36.-time*13.+noise.x*2.);
                vec2 st=p+.021*(noise+.33*crest*q/max(r,.01));
                vec2 d=abs(fract(st*1.86)-.5);
                vec3 c=texture2D(bed,st*.69).rgb*vec3(.139,.17,.078);
                c*=1.-.6*smoothstep(.46,.498,max(d.x,d.y));
                c+=vec3(.013,.035,.037)*(.65+.44*noise.g+.52*crest*exp(-r*1.4));
                c+=(.28+.35*noise.x)*exp(-r*r*22.);
                gl_FragColor=vec4(c,1.);
            }`
    });
    const stream=new T.ShaderMaterial({
        uniforms:{time:w.clock},transparent:true,depthWrite:false,
        vertexShader:`
            uniform float time;
            varying vec2 st;
            void main(){
                st=uv;
                vec3 p=position;
                float drop=sqrt(1.01-uv.y);
                float speed=drop*50.-time*29.;
                p.x+=.14*drop+.013*sin(speed)*drop;
                p.z+=.017*drop*cos(.76*speed);
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform float time;
            void main(){
                float h=sqrt(1.01-st.y)*50.-time*29.;
                float sparkle=.5+.5*cos(31.416*st.x+.64*cos(h)+.48*sin(h*1.92));
                float spec=pow(sparkle,5.)*(.75+.41*sin(h));
                gl_FragColor=vec4(vec3(.61,.78,.88)+vec3(1.26*spec),.52+.39*spec);
            }`
    });
    const level=floor-.48;
    w.mesh(new T.PlaneGeometry(4.34,6).rotateX(-PI/2),pool,false,false).position.set(-44.17,level,38);
    const jet=new T.CylinderGeometry(.047,.031,3.69,8,29, true);
    for(const z of [36.57,38,39.43]) {
        w.mesh(jet,stream,false,false).position.set(waterX-.14,level+1.84,z);
        for(const s of [-1,1]) {
            const x=waterX+s*.42;
            w.beam(stone,[x,level-.42,z],[x,level+.132,z],.32,.306,10);
            w.block(x,z,.59,.61,level-.49,level+.14);
        }
    }
    const spray=new T.ShaderMaterial({
        uniforms:{time:w.clock},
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
        fragmentShader:'void main(){ gl_FragColor=vec4(.82,1.,1.,1.); }'
    });
    const mist=new T.BufferGeometry(), points=[], phase=[];
    for(let i=0;i<226;i++) {
        points.push(waterX,level+.041,38+1.43*(i%3-1));
        phase.push(i*2.399);
    }
    mist.setAttribute('position',new T.Float32BufferAttribute(points,3));
    mist.setAttribute('phase',new T.Float32BufferAttribute(phase,1));
    w.scene.add(new T.Points(mist,spray));
}

function teaHouse(w,wood,dark,tile,stone) {
    const {box,block,beam}=w;
    const red=w.mat('paper',0xdf2113,1.1,1.42), cream=w.mat('paper',0xf9da9f);
    red.emissive.setHex(0x620900);
    w.glow(red,.2,3.4);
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
        beam(cream,[x,floor+1.91,47.92],[x,floor+2.76,47.92],.28,.28,14);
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
    cream.emissive.setHex(0xab5924);
    w.glow(cream,.2,3.4);
    // Fittings in the kiosk stay behind the counter, visible between the split curtains.
    for(const x of [-34.75,-31,-27.25]) {
        box(cream,x,floor+1.74,52.48,2.98,1.58,.12);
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
    // Oil-paper parasols shade the outer seats.
    const silk=red.clone();
    silk.side=T.DoubleSide;
    for(const x of [-36.16,-25.84]) {
        const h=floor+2.89,z=47.03;
        beam(bamboo,[x,floor,z],[x,h+.13,z],.052);
        block(x,z,.109,.11,floor,h+.15);
        for(const [r,dy] of [[.68,.11],[1.79,.52]]) {
            const rr=dy===.11?.03:.68;
            const cone=new T.CylinderGeometry(rr,r,dy,32,1,true);
            w.mesh(cone,silk).position.set(x,h-dy/2-(r>1?.11:0),z);
        }
        for(let i=0;i<32;i++) {
            const a=PI*i/16;
            beam(bamboo,[x,h-.048,z],[x+1.79*cos(a),h-.66,z+1.79*sin(a)],.014,.014,4);
        }
        block(x,z,3.47,3.47,h-.68,h+.11);
    }
}

export function otowa(w) {
    const {box,beam,block}=w;
    const stone=w.mat('stone',0xa29f96,1.44,.97), moss=w.mat('stone',0x606349,1.12,.55);
    const granite=w.mat('stone',0xc6beb0,2.47,.8), dark=w.mat('wood',0x402f25);
    const wood=w.mat('wood',0x865e44,1,2.1), tile=w.mat('tile',0x596159,3.6,1.4);
    const h=floor+.91;
    const lichen=w.mat('stone',0x978e78,1.6,1.2);
    for(const m of [stone,lichen,granite,moss]) {
        m.emissiveMap=m.map;
        m.emissive.copy(m.color).multiplyScalar(.19);
    }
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
        for(let i=0;i<5;i++)
            box(i%2?stone:granite,-47.28,h-.58-.182*i,38+side*(5.2+.4*i),2.81,1.16,.397);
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
    }
    beam(stone,[-48.96,h+3.69,38],[-43.85,h+3.69,38],.136);
    box(stone,-46.42,h+2.39,38,1.11,.34,4.91);
    block(-46.42,38,1.11,4.91,h+2.21,h+2.57);
    for(const z of [36.57,38,39.43]) {
        box(granite,-46.44,h+2.31,z,3.64,.19,.39);
        for(const d of [-1,1]) box(moss,-46.44,h+2.45,z+d*.165,3.64,.14,.073);
        block(-46.44,z,3.64,.39,h+2.21,h+2.53);
        box(dark,-48.1,h+1.04,z,.39,2.16,1.14);
        box(wood,-47.85,h+.17,z,.38,.32,1.27);
    }
    // Long bamboo ladles on the rail face the three separate streams.
    for(const i of [-1,0,1]) {
        const z=38+1.43*i;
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
    teaHouse(w,wood,dark,tile,stone);
    return (x,z)=>{
        if(x< -48.68 || x> -45.87 || abs(z-38)>7) return null;
        return h-.182*Math.ceil(Math.max(0,abs(z-38)-5)/.4);
    };
}
