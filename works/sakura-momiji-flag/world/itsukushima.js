import * as T from 'three';
import { MeshData } from './flora.js?v=87';

const {abs,cos,sin,PI,max}=Math;
const {smoothstep}=T.MathUtils;
const {Vector3,Color}=T;

// Each contour describes a cross section of the ridge from the underside,
// around both eaves and back. Shortening the top runs forms the hip ends.
function sweep(data,sections,bend,x,z,steps) {
    const contour=(i,u)=>{
        const [halfLength,y,depth]=sections[i];
        return new Vector3(x+u*halfLength,y+bend(u),z+depth);
    };
    for(let i=0;i<sections.length;i++) {
        const j=(i+1)%sections.length;
        const width=contour(i,0).distanceTo(contour(j,0));
        for(let k=0;k<steps;k++) {
            const a=2*k/steps-1,b=a+2/steps;
            const p=contour(i,a),q=contour(i,b),r=contour(j,b),s=contour(j,a);
            const n=q.clone().sub(p).cross(s.clone().sub(p)).normalize();
            const first=data.positions.length/3;
            const ao=.72+.28*n.y;
            for(const [v,t] of [[p,0],[q,0],[r,width],[s,width]]) data.vertex(v,n,v.x*.42,t*.42,ao);
            data.indices.push(first,first+1,first+2,first,first+2,first+3);
        }
    }
    for(const side of [-1,1]) {
        const n=new Vector3(side,0,0),start=data.positions.length/3;
        sections.forEach((_,i)=>{
            const p=contour(i,side);
            data.vertex(p,n,p.z*.42,p.y*.42,.72);
            if(i>=2) data.indices.push(start,start+i-1,start+i);
        });
    }
}

function nameboard(w) {
    const c=document.createElement('canvas');
    c.width=256;c.height=512;
    const g=c.getContext('2d');
    g.fillStyle='#160f13';g.fillRect(0,0,256,512);
    g.fillStyle=g.strokeStyle='#ebbd68';g.lineWidth=5;
    for(const m of [12,21])g.strokeRect(m,m,256-2*m,512-2*m);
    g.textAlign='center'; g.font='bold 81px "Yu Mincho","Noto Serif CJK JP",serif';
    [...'嚴嶋神社'].forEach((letter,i)=>g.fillText(letter,128,130+i*104));
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const sign=new T.MeshLambertMaterial({map});
    const plaque=new T.PlaneGeometry(1.25,2.12);
    for(const side of [-1,1]) {
        const face=w.mesh(plaque,sign,false);
        face.position.set(0,11.68,.62*side);
        face.rotation.y=side>0?0:PI;
    }
}

function torii(w,red,dark,gold) {
    const {box,beam,block}=w;
    const lacquer=w.mat('wood',0xff692a,1.3,2.9);
    const cap=new T.CylinderGeometry(.054,1.43,.4,4).rotateY(PI/4);
    const charcoal=w.mat('tile',0x554743);
    const timber=new MeshData(),roof=new MeshData(),fascia=new MeshData();
    const post=w.mat('wood',0xffffff);
    post.vertexColors=true;
    post.normalScale.setScalar(.61);
    post.onBeforeCompile=shader=>{
        shader.uniforms.salt=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D salt;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec3 wood=texture2D(map,vMapUv).rgb;
            float saltwater=texture2D(salt,vMapUv*.31).r;
            float flakes=texture2D(salt,vMapUv*1.87).g;
            diffuseColor.rgb*=vec3(.67,.82,.58)+wood*.73;
            diffuseColor.rgb*=1.-smoothstep(.72,.92,.67*saltwater+.33*flakes)*.59;
        `);
    };
    // The main shafts are unsawn camphor trunks, inclined slightly inward.
    // Colour follows the tide line around the fluted, salt-blackened feet.
    function shaft(x,z,height,radius,lean) {
        const n=40,m=40,origin=timber.positions.length/3;
        const wet=new Color(0x251819),stain=new Color(0x7e2d1b),dry=new Color(0xed5d17);
        for(let j=0;j<=m;j++) {
            const y=(height+1.1)*j/m-1.1;
            const center=x+lean*y+.05*sin(y*.9+z);
            for(let k=0;k<=n;k++) {
                const a=k*PI*2/n;
                const swell=.11*max(0,1-y*.58);
                const flute=sin(a*5+y*.55)+.65*sin(a*8-y*.72+x)+.24*cos(a*13+y*2);
                const r=radius*(1+swell+.028*flute-.21*y/height);
                const p=new Vector3(center+r*cos(a),y,z+r*sin(a));
                const high=y+.16*flute+.17*cos(7*a+y+x);
                const tint=wet.clone().lerp(stain,smoothstep(high,.27,.92))
                    .lerp(dry,smoothstep(high,1,2.36)).multiplyScalar(.86+.1*flute+.09*cos(a*11+y));
                timber.vertex(p,new Vector3(cos(a),.04,sin(a)),k*3/n,y*.42,tint.r,tint.g,tint.b);
                const b=origin+j*(n+1)+k;
                if(j&&k) timber.indices.push(b-n-2,b-1,b,b-n-2,b,b-n-1);
            }
        }
        for(let j=0;j<8;j++) {
            const h=height/8,diameter=2*radius*(1-.21*j/8);
            block(x+lean*(j+.5)*h,z,diameter,diameter,j*h-.04,(j+1)*h);
        }
    }
    for(const side of [-1,1]) {
        const x=5.44*side;
        shaft(x,0,12.89,.866,-side*.046);
        beam(red,[x*.893,12.57,0],[x*.893,13.27,0],.91,.99,32);
        for(const z of [-5.05,5.05]) {
            shaft(x,z,7.11,.532,0);
            box(lacquer,x,7.19,z,1.49,.36,1.49);
            box(dark,x,7.4,z,1.63,.14,1.63);
            w.mesh(cap,charcoal).position.set(x,7.62,z);
            box(charcoal,x,7.44,z,2.02,.085,2.02);
            block(x,z,1.87,1.87,7,7.76);
        }
        for(const y of [2.13,5.81]) {
            box(lacquer,x,y,0,.44,.72,11.73);
            box(red,x,y+.39,0,.48,.075,11.89);
            block(x,0,.45,11.71,y-.36,y+.43);
            for(const z of [-1,1]) {
                box(gold,x,y,z*5.89,.486,.81,.079);
                for(const j of [4.34,5.64,.94]) {
                    box(red,x,y+.46,z*j,.51,.14,.29);
                    box(gold,x,y+.54,z*j,.57,.053,.33);
                }
            }
        }
        for(const z of [-1,1]) {
            for(const dir of [-1,1]) {
                box(red,x*.912+dir*.9,10.65,.241*z,.76,.131,.219,0,0,-dir*.247);
                box(red,x*.912+dir*.81,10.591,.241*z,.13,.18,.19);
            }
            box(dark,side*.65,11.66,z*.51,.18,2.44,.21,0,0,side*.103);
            for(const y of [10.52,12.78]) box(gold,side*.68,y,z*.564,.25,.23,.185);
        }
        box(gold,9.5*side,10,0,.17,1.03,.52);
        for(const s of [-1,1])
            beam(dark,[11.54*side,15.21,1.08*s],[11.99*side,16.33,0],.093);
    }
    box(lacquer,0,10,0,19,.9,.43);
    box(red,0,10.47,0,19.34,.11,.56);
    box(dark,0,11.68,0,1.24,2.54,1.2);
    nameboard(w);
    block(0,0,19.3,.65,9.54,10.59);block(0,0,1.45,1.24,10.47,13);
    const bend=u=>.53*u*u+1.04*u**6;
    sweep(fascia,[[9.57,12.96,-.52],[9.57,12.96,.52],[10.31,13.65,.59],[10.31,13.65,-.59]],bend,0,0,48);
    sweep(roof,[[11.8,13.78,-1.18],[11.8,13.78,1.18],[11.8,14.1,1.18],[12.18,14.94,0],[11.8,14.1,-1.18]],bend,0,0,64);
    sweep(roof,[[12.18,14.8,-.15],[12.18,14.8,.15],[12.28,15.1,.14],[12.28,15.1,-.14]],bend,0,0,64);
    sweep(fascia,[[11.3,13.54,-.79],[11.3,13.54,.79],[11.52,13.8,.91],[11.52,13.8,-.91]],bend,0,0,56);
    for(let x=-12;x<12;x++)block(x+.5,0,1,2.39,12.91+bend((x+.5)/11),15.12+bend((x+.5)/12));
    const cladding=w.mat('wood',0xff6927);cladding.vertexColors=true;cladding.side=T.DoubleSide;
    const slate=w.mat('tile',0x665c60);slate.vertexColors=true;slate.side=T.DoubleSide;
    w.mesh(timber.geometry(),post);
    w.mesh(fascia.geometry(),cladding);
    w.mesh(roof.geometry(),slate);
}

export function shrine(w) {
    const {box,beam,mat,block,rng}=w;
    const red=mat('wood',0xf85621,1.5,1.36),dark=mat('wood',0x382422);
    const gold=new T.MeshStandardMaterial({color:0xf3be63,metalness:.34,roughness:.45});
    torii(w,red,dark,gold);
    const roof=mat('tile',0x54403a,6,3), timber=mat('wood',0x795545,1,2);
    const board=[0xb3967b,0xc39e7e,0xa17d64].map(c=>mat('wood',c,.31,3.24));
    const white=mat('plaster',0xffefd8),deck=1.28;
    const floors=[];
    function floor(x,z,width,length,y=deck) {
        floors.push([x,z,width/2,length/2,y]);
        block(x,z,width,length,y-.26,y);
        const runs=Math.ceil(width/5), planks=Math.ceil(length/.265);
        for(let i=0;i<runs;i++) {
            const u=x-width/2+(i+.5)*width/runs;
            for(let j=0;j<planks;j++)box(board[Math.floor(rng()*3)],u,y-.088,z-length/2+(j+.5)*length/planks,length/planks-.011,.176,width/runs-.007,0,PI*.5);
        }
        const m=Math.ceil(width/3.5), n=Math.ceil(length/3.25);
        for(let i=0;i<=m;i++) {
            const u=x+(.5-i/m)*(width-.36);
            box(dark,u,y-.289,z,.245,.25,length);
            for(let j=0;j<=n;j++) {
                const v=z+(.5-j/n)*(length-.41);
                beam(timber,[u,-4,v],[u,y-.32,v],.195,.157);
                box(dark,u,y-.425,v,.49,.155,.46);
                block(u,v,.32,.32,-1,y-.21);
            }
        }
    }
    function rail(x,z,len,alongZ=false) {
        const a=alongZ?0:1,b=1-a,n=Math.ceil(len/2.61);
        for(let i=0;i<=n;i++) {
            const u=x+a*len*(.5-i/n),v=z+b*len*(.5-i/n);
            box(red,u,1.83,v,.139,1.12,.139);
            box(dark,u,2.42,v,.166,.137,.166);
            box(gold,u,2.51,v,.171,.045,.171);
        }
        for(const y of [1.54,1.91,2.23])box(red,x,y,z,.122+a*len,.099,.122+b*len);
        block(x,z,.14+a*len,.14+b*len,1,2.52);
    }
    function corridor(x,z,len) {
        floor(x,z,4,len);
        const n=Math.ceil(len/3);
        const bronze=mat('tile',0x38504e);
        const paper=mat('paper',0xfada9e);
        paper.emissive.setHex(0xdb7d28);
        w.glow(paper,.09,1.36);
        for(let j=1;j<n;j+=2) {
            const v=z+(.5-j/n)*(len-.4);
            beam(bronze,[x,3.72,v],[x,4.01,v],.022);
            beam(bronze,[x,3.6,v],[x,3.79,v],.282,.032,6);
            beam(bronze,[x,3.28,v],[x,3.34,v],.17,.239,6);
            beam(paper,[x,3.32,v],[x,3.64,v],.18,.18,6);
            for(let k=0;k<6;k++) {
                const a=k*PI/3;
                box(bronze,x+.181*sin(a),3.48,v+.181*cos(a),.033,.36,.033);
            }
            block(x,v,.43,.43,3.28,4.07);
        }
        for(const side of [-1,1]) {
            const u=x+side*1.59;
            for(let j=0;j<=n;j++) {
                const v=z+(.5-j/n)*(len-.4);
                box(red,u,2.875,v,.256,3.25,.256);
                box(dark,u,1.41,v,.292,.255,.292);
                box(red,u,4.23,v,.66,.18,.51);
                box(gold,u,3.84,v,.266,.068,.266);
                box(red,u,3.962,v,.389,.147,.387);
                box(red,u,4.38,v,.79,.14,.79);
                block(u,v,.263,.263,1,4.5);
                if(side===1) box(red,x,4.03,v,4.54,.19,.22);
            }
            box(red,u,4.53,z,.27,.25,len+.38);
            box(roof,x+1.246*side,5.075,z,2.69,.19,len+1.64,0,0,-side*.342);
            for(let i=0;i<len*3+5;i++)box(red,x+side*1.23,4.928,z-len/2-.69+i*.331,2.67,.1,.093,0,0,-side*.342);
        }
        box(dark,x,5.58,z,.31,.24,len+1.89);
        block(x,z,4.88,len+1.56,4.32,5.69);
    }
    // From the landward gallery onto the uncovered high stage and Hitasaki.
    floor(0,41,18,14);
    floor(0,31.5,5,5);
    rail(0,29.1,4.92);
    for(const s of [-1,1]) {
        corridor(s*11,48,24);
        rail(s*5.68,34.14,6.25);
        rail(s*2.39,31.53,4.92,true);
        rail(s*8.91,35.04,1.9,true);
        rail(s*12.87,37,1.93,true);
        rail(s*12.87,51.3,17.23,true);
        w.lantern(s*1.88,deck,29.68,.86);
    }
    floor(16.65,40.5,7.3,4.4,1.32);
    floor(-15,40.5,4,4.4);
    floor(0,54,18,12);
    // West steps continue across the tidal flat. The last stones look
    // across all six feet instead of intersecting the direct shrine vista.
    for(let j=0;j<6;j++)floor(-15.4,38.05-j*.5,2.81,.5,1.11-j*.172);
    for(let i=0;i<34;i++) {
        const x=-15.4-.77*sin(i*.104),z=34.8-i;
        const y=.205+.023*cos(i*.65);
        box(mat('stone',0x8f8679,1.81,.8),x,y-.76,z,2.23,1.52,.986,0,.014*sin(i),0);
        floors.push([x,z,1.115,.51,y]);
    }
    const temples=new MeshData();
    function hall(x,z,width,depth,h) {
        box(mat('stone',0x807469,7,1),x,-.245,z,width+.48,3,depth+.48);
        box(white,x,(h+1.25)/2,z,width,h-1.25,depth);
        block(x,z,width+.42,depth+.42,-1,h+.2);
        for(const s of [-1,1]) {
            for(let i=-3;i<=3;i++) {
                box(red,x+i*width/6,h/2+.57,z+s*depth/2,.24,h-.97,.24);
                box(red,x+s*width/2,h/2+.57,z+i*depth/6,.24,h-.97,.24);
            }
            for(const y of [1.58,2.26,h-1,h-.35]) {
                box(red,x,y,z+s*depth/2,width+.34,.24,.22);
                box(red,x+s*width/2,y,z,.22,.24,depth+.34);
            }
            box(dark,x,3.29,z+s*(depth/2+.12),width*.31,4,.15);
            for(let j=-7;j<=7;j++)box(red,x+j*width*.021,3.31,z+s*(depth/2+.21),.068,4,.08);
        }
        const l=width/2+1.96,d=depth/2+1.86,m=l-d*.66,top=h+d*.532;
        sweep(temples,[[l,h-.29,-d],[l,h-.29,d],[l,h,d],[l-.84,h+.36,d-.99],
            [m,top,.28],[m,top,-.28],[l-.84,h+.36,.99-d],[l,h,-d]],u=>u**4*.6,x,z,28);
        box(dark,x,top+.22,z,m*2+.74,.46,.61);
        for(const s of [-1,1]) {
            box(red,x,h-.314,z+s*(d-.91),2*l-.53,.19,.268);
            box(red,x,h-.483,z+s*(d-1.26),2*l-1.23,.185,.23);
            for(let j=-15;j<=15;j++)
                box(dark,x+j*(l-.65)/15,h-.407,z+s*(d-.996),.117,.131,2.012);
            box(gold,x+s*m,top+.461,z,.153,.141,.625);
        }
        block(x,z,2*l,2*d,h-.27,top+.42);
    }
    hall(0,53.8,13.28,9.45,6.28);
    hall(-24,60,15,8.46,6.71);
    hall(26,65,13.33,7.2,5.59);
    const tile=mat('tile',0x574340);tile.side=T.DoubleSide;tile.vertexColors=true;
    w.mesh(temples.geometry(),tile);
    return (x,z)=>floors.find(([u,v,a,b])=>abs(x-u)<=a && abs(z-v)<=b)?.[4];
}
