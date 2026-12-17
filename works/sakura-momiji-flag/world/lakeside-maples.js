import * as T from 'three';
import { sceneAssetUrl } from './glb-assets.js?v=109';

import { MeshData, limb, agedBark } from './flora.js?v=109';

export function randomStream(seed) {
    return (a=0,b=1)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

const offset=(p,a,r,h)=>new Vector3(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r);

// All children attach to a point on the tessellated parent, including
// petioles. The swollen collar tapers into the first long internode.
function wood(data,knots,r,sides,steps,end=.09) {
    const curve=new T.CatmullRomCurve3(knots);
    const path=curve.getPoints(steps);
    const widths=path.map((_,i)=>{
        const t=i/steps;
        return r*(end+(1-end)*(1-t)**.83+.31*Math.exp(-95*t*t));
    });
    barkStrip(data,path,widths,sides,r);
    // Reuse the sampled centre-line. A second random tree would visibly
    // move its sockets when the eye crossed the close detail boundary.
    if(data.coarse) {
        const stride=r>.15?2:3;
        const keep=(_,i)=>i%stride===0 || i===steps;
        barkStrip(data.coarse,path.filter(keep),widths.filter(keep),r>.15?12:r>.05?8:5,r);
    }
    return t=>{
        const i=Math.min(steps-1,Math.floor(t*steps));
        return path[i].clone().lerp(path[i+1],t*steps-i);
    };
}

function barkStrip(data,path,widths,sides,r) {
    // Maintain the same metre chart at both resolutions so that ridges
    // follow the parent limb as the number of cross-sections changes.
    const first=data.positions.length/3, wrap=Math.max(.09,2*PI*r*1.62);
    limb(data,path,widths,sides);
    let length=0;
    for(let j=0;j<path.length;j++) {
        if(j) length+=path[j-1].distanceTo(path[j]);
        for(let k=0;k<=sides;k++) {
            const uv=2*(first+j*(sides+1)+k);
            data.uvs[uv]=k/sides*wrap;
            data.uvs[uv+1]=length*1.26;
        }
    }
}

function rootFan(data,base,r,soil,rand) {
    data.ground=base.y;
    if(data.coarse) data.coarse.ground=base.y;
    for(let i=0;i<9;i++) {
        const a=i*.698+rand(-.18,.18), length=r*rand(3.1,6.3);
        function toe(t,b,h) {
            const p=offset(base,a+b,length*t,0);
            p.y=soil(p.x,p.z)+h*r;
            return p;
        }
        const root=wood(data,[offset(base,a,.42*r,r*rand(.86,1.68)),toe(.32,.06,.29),
            toe(.59,-.11,.16),toe(.83,.035,-.01),toe(1,.13,-.42)],r*rand(.36,.62),16,14);
        wood(data,[root(.46),toe(.66,.25,.08),toe(.91,.4,-.26)],r*.19,7,6);
    }
}

function bough(data,start,tip,r,rand,order) {
    const a=Math.atan2(tip.z-start.z,tip.x-start.x)+PI/2;
    const d=start.distanceTo(tip), bend=rand(-.14,.14)*d;
    const knot=(t,s,h)=>offset(start.clone().lerp(tip,t),a,s,h*d);
    return wood(data,[start,knot(.17,bend*.37,.072),knot(.45,bend,rand(.05,.16)),
        knot(.74,-bend*.26,rand(-.035,.088)),tip],r,[24,16,9,6][order],[26,15,9,5][order]);
}

function shoot(data,leaves,stems,rand,start,tip,hue,dye) {
    const axis=bough(data,start,tip,.005,rand,3);
    const phase=rand(0,2*PI);
    for(let j=0;j<10;j++) {
        const p=axis(.13+.87*j/9);
        const a=phase+2.4*j+rand(-.32,.32), tilt=rand(-1.26,.51);
        const dir=offset(new Vector3(),a,cos(tilt),sin(tilt));
        const hub=p.clone().addScaledVector(dir,rand(.025,.049));
        const right=new Vector3(-sin(a),0,cos(a)).applyAxisAngle(dir,rand(-1.43,1.43));
        const normal=new Vector3().crossVectors(right,dir);
        const size=rand(.058,.087)*(abs(hub.x)>1.8 || hub.y>4.65?1.24:1);
        const matrix=new T.Matrix4().makeBasis(right,dir,normal).scale(new Vector3(size,size,size)).setPosition(hub);
        const tint=new Color().setRGB(rand(.54,.97),Math.max(.004,hue*rand(.5,1.6)),rand(.002,.009));
        if(dye) tint.copy(dye).multiplyScalar(rand(.82,1.34));
        const stalk=new T.Matrix4().makeBasis(right,dir,normal)
            .scale(new Vector3(1,p.distanceTo(hub),1)).setPosition(p);
        stems.push(stalk);
        leaves.push([matrix,tint,Math.floor(rand(0,6))]);
    }
}

// Preserve the six authored serrated silhouettes and re-rasterize their
// secondary veins at 512 px per blade. Pack signed slopes into RG, vein
// density into B and coverage into A, so one filtered lookup handles all.
function irohaPage(w) {
    const size=w.ultra?512:320;
    const atlas=new T.CanvasTexture(null);
    atlas.anisotropy=w.anisotropy;
    w.externalMaps.push(atlas);
    w.load(w.readImage(sceneAssetUrl('07_kawaguchi','iroha.webp')).then(image=>{
        w.signal.throwIfAborted();
        const canvas=document.createElement('canvas');
        const width=canvas.width=3*size, height=canvas.height=2*size;
        const c=canvas.getContext('2d',{willReadFrequently:true});
        c.imageSmoothingQuality='high';
        c.drawImage(image,0,0,width,height);
        c.globalCompositeOperation='source-atop';
        c.lineCap='round';
        for(let i=0;i<6;i++) {
            c.save();
            c.translate((i%3+.5)*size,(Math.floor(i/3)+.705)*size);
            c.scale(size,size);
            for(let j=-3;j<=3;j++) {
                c.save();
                c.rotate(j*.728+.014*sin(i+3*j));
                const len=[.595,.509,.452,.256][abs(j)];
                c.strokeStyle='rgba(255,247,205,.82)';
                c.lineWidth=.004;
                c.beginPath();
                c.moveTo(0,0);
                c.quadraticCurveTo(.006,-len*.47,0,-len);
                c.stroke();
                c.strokeStyle='rgba(250,247,207,.71)';
                c.lineWidth=.00185;
                c.beginPath();
                for(const side of [-1,1]) for(let k=1;k<11;k++) {
                    const v=k/12+.01*cos(i+3*k+j+side);
                    const tip=side*len*.156*sin(v*PI);
                    c.moveTo(.002,-v*len);
                    c.quadraticCurveTo(tip*.54,-(v+.049)*len,tip,-(v+.18)*len);
                }
                c.stroke();
                c.restore();
            }
            c.restore();
        }
        const pixels=c.getImageData(0,0,width,height), data=pixels.data;
        const relief=new Uint8ClampedArray(width*height);
        for(let i=0;i<relief.length;i++) {
            const j=4*i;
            const grain=4*sin(i*.1381)*cos(i*2.37);
            relief[i]=data[j+3]<106?184:data[j+1]+grain;
        }
        for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
            const i=y*width+x, j=4*i;
            if(data[j+3]===0) continue;
            data[j]=128+.68*(relief[i-1]-relief[i+1]);
            data[j+1]=128+.68*(relief[i+width]-relief[i-width]);
            data[j+2]=relief[i];
        }
        c.putImageData(pixels,0,0);
        atlas.image=canvas;
        atlas.needsUpdate=true;
    }));
    return atlas;
}

// Two staggered rows of hidden uplights flank the rill. The pools
// broaden up the crown, fading before the lakeside and outer forest.
const kairoLights=`
    uniform float washMix;
    float kairoWash(vec3 p) {
        float corridor=smoothstep(1.,8.,p.z)*(1.-smoothstep(40.,49.,p.z));
        float x=p.x+8.-.74*sin(.2244*p.z);
        float height=max(0.,p.y-2.);
        float width=1.+.43*height;
        float row=abs(x)-2.46;
        float pool=.67+.33*cos(.84*p.z+1.44*sign(x));
        return washMix*corridor*pool*exp(-row*row/(width*width))*(1.-smoothstep(6.,12.,height));
    }
`;

function mapleBark(w) {
    const bark=agedBark(w);
    const finish=bark.onBeforeCompile;
    bark.onBeforeCompile=shader=>{
        finish(shader);
        shader.uniforms.washMix=w.washMix;
        shader.fragmentShader=kairoLights+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 grain=vMapUv*vec2(3.8,1.94);
            float ridge=texture2D(map,grain).r;
            float crack=1.-smoothstep(.085,.32,ridge);
            diffuseColor.rgb*=1.09+.53*ridge-.51*crack;
        `).replace('#include <metalnessmap_fragment>',`
            #include <metalnessmap_fragment>
            roughnessFactor=clamp(roughnessFactor-.05+.11*crack,.24,1.);
        `).replace('#include <opaque_fragment>',`
            vec3 trunk=cameraPosition-vViewPosition*mat3(viewMatrix);
            float underside=.62-.38*(normal*mat3(viewMatrix)).y;
            outgoingLight+=vec3(2.7,1.05,.27)*diffuseColor.rgb*kairoWash(trunk)*underside;
            #include <opaque_fragment>
        `);
    };
    return w.enhanceMicroDetail(bark,{tile:.4,normal:.19,roughness:.73,contrast:.33,range:14});
}

export function frameMaples(w,atlas,bark) {
    const blades=[], stems=[];
    for(const side of [-1,1]) {
        const rand=randomStream(side<0?3281:7105);
        const data=new MeshData(), x=2.88*side,z=-2.32;
        const base=new Vector3(x,w.soil(x,z),z);
        rootFan(data,base,.29,w.soil,rand);
        const trunk=wood(data,[
            base.clone().add(new Vector3(0,-.23,0)),offset(base,0,-.055*side,.44),
            offset(base,-.34,-side*.24,1.23),offset(base,.48,-side*.11,1.96),
            offset(base,1.1,side*.28,2.89),offset(base,.1,side*.48,3.77),
            offset(base,.9,side*.47,4.51),offset(base,1.44,side*.75,5.12)
        ],.292,32,42,.057);
        for(let j=1;j<16;j++) {
            const p=trunk(j/42),d=.57-.015*j;
            w.block(p.x,p.z,d,d,p.y-.16,p.y+.16);
        }
        const leaves=[];
        // Low lakeward limbs hang below the taller, wind-swept crown.
        // The other scaffolds spiral around the leader towards the sky.
        const arms=[
            [.232,.83,side<0?2.68:2.79,-3.19],
            [.298,1.14,3.52,-3.71],
            [.384,.87,4.19,-3.18],
            [.46,1.56,4.88,-4.05]
        ];
        for(let i=0;i<10;i++) {
            const a=.18+i*2.4+side*.46;
            const r=rand(2.05,3.07)*(1-i*.046);
            arms.push([.31+i*.075,Math.max(side>0?1.84:1.69,2.88+cos(a)*r),base.y+rand(2.94,3.52)+i*.287,z+sin(a)*r]);
        }
        for(const [i,[t,u,y,v]] of arms.entries()) {
            const lake=i<4, tip=new Vector3(u*side,y,v);
            const start=trunk(t), angle=Math.atan2(v-start.z,tip.x-start.x);
            const branch=bough(data,start,tip,(lake?.076:.122)*(1-.66*t),rand,0);
            const n=lake?7:9;
            for(let j=0;j<n;j++) {
                const origin=branch(.27+.73*j/(n-1));
                const a=angle+(j%2?1:-1)*rand(.54,1.43);
                const end=offset(origin,a,lake?rand(.18,.44):rand(.51,1.04),
                    lake?rand(-.24,.22):rand(-.17,.53));
                const fork=bough(data,origin,end,.026*(1-.54*j/n),rand,1);
                const hue=(i===0 && side<0 || rand()<.092)?rand(.22,.44):rand(.004,.084);
                for(let k=0;k<6;k++) {
                    const p=fork(.18+.82*k/5),b=a+(k%2?1:-1)*rand(.53,1.63);
                    const q=offset(p,b,lake?rand(.12,.28):rand(.23,.49),rand(-.19,.21));
                    const twig=bough(data,p,q,.011,rand,2);
                    for(let l=0;l<4;l++) {
                        const from=twig(.28+.24*l);
                        const to=offset(from,b+rand(-2,2),rand(.106,lake?.23:.34),rand(-.22,.13));
                        shoot(data,leaves,stems,rand,from,to,hue);
                    }
                }
            }
        }
        const tree=w.mesh(data.geometry(),bark);
        tree.name='Iroha wood '+side;
        tree.userData.crown={total:leaves.length,outer:leaves.filter(([m])=>side*m.elements[12]>2.88).length,
            back:leaves.filter(([m])=>m.elements[14]>z).length};
        blades.push(...leaves);
    }
    irohaLeaves(w,atlas,blades,stems,'Iroha blades');
    landingMaples(w,atlas,bark);
}

// Two smaller trees on the gravel spits. The lower limbs carry sparse
// sprays out over the landing, the leaders fork back over the shore.
function landingMaples(w,atlas,bark) {
    const data=new MeshData(), blades=[], stems=[];
    for(const side of [-1,1]) {
        const rand=randomStream(7921+side),x=18+4.84*side,z=side<0?-10.68:-10.13;
        const base=new Vector3(x,w.soil(x,z),z);
        rootFan(data,base,.22,w.soil,rand);
        const trunk=wood(data,[offset(base,0,0,-.24),offset(base,1,.1,.49),
            offset(base,.7,-side*.41,1.46),offset(base,1.3,-.37,2.51),
            offset(base,2.1,.26,3.72),offset(base,.81,.52,4.49)],.226,32,31);
        for(let j=1;j<=19;j++) {
            const p=trunk(j/31),r=.45-.012*j;
            w.block(p.x,p.z,r,r,p.y-.15,p.y+.15);
        }
        const arms=[
            [.42,18+side*2.34,side<0?3.41:3.63,-13.55],
            [.58,18+side*(side<0?1.64:1.39),side<0?3.84:3.92,-13.67]
        ];
        for(let j=0;j<9;j++) {
            const a=j*2.4, r=rand(1.64,2.37);
            arms.push([.4+.072*j,x+r*cos(a),base.y+3.14+j*.268,z+r*sin(a)]);
        }
        for(const [i,[t,u,h,v]] of arms.entries()) {
            const from=trunk(t), tip=new Vector3(u,h,v);
            const branch=bough(data,from,tip,.085*(1-.63*t),rand,0);
            const dir=Math.atan2(v-from.z,u-from.x), low=i<2;
            // Short spur shoots on last year's wood interrupt the long
            // bare internodes between the forks over the jetty.
            if(low) {
                const buds=randomStream(971+i+side);
                for(const f of [.76,.83,.91,.96]) {
                    const start=branch(f);
                    const end=offset(start,dir+buds(-1.4,1.4),buds(.11,.19),buds(-.16,.09));
                    const spur=bough(data,start,end,.007,buds,2);
                    for(const t of [.27,.49,.68,.84,1]) {
                        const p=spur(t);
                        shoot(data,blades,stems,buds,p,offset(p,buds(0,2*PI),.128,buds(-.137,.103)),.039);
                    }
                }
            }
            for(let j=0;j<7;j++) {
                const start=branch(.28+.12*j);
                const a=dir+(j%2?1:-1)*rand(.68,1.6);
                const end=offset(start,a,rand(.33,low?.49:.86),rand(-.14,low?.15:.56));
                const fork=bough(data,start,end,.024-.0025*j,rand,1);
                const hue=rand()<(side<0?.16:.57)?rand(.19,.47):rand(.003,.056);
                for(let k=0;k<5;k++) {
                    const p=fork(.2+.2*k),b=a+rand(-1.8,1.8);
                    const q=offset(p,b,rand(.15,low?.29:.47),rand(-.16,.24));
                    const twig=bough(data,p,q,.009,rand,2);
                    for(const f of [.42,.7,1]) {
                        const o=twig(f);
                        shoot(data,blades,stems,rand,o,offset(o,b+rand(-1.8,1.8),rand(.13,.29),rand(-.19,.11)),hue);
                    }
                }
            }
        }
    }
    w.mesh(data.geometry(),bark).name='Landing maples';
    irohaLeaves(w,atlas,blades,stems,'Landing blades');
}

function irohaLeaves(w,atlas,blades,stems,name,stalkSides=5) {
    const stalks=new T.InstancedMesh(new T.CylinderGeometry(.00082,.00151,1,stalkSides,1,true).translate(0,.5,0),
        new T.MeshStandardMaterial({color:0x702110,roughness:.86}),stems.length);
    stems.forEach((m,i)=>stalks.setMatrixAt(i,m));
    w.scene.add(stalks);
    const count=blades.length;
    // Fit the card to the lobes. The fan bends around the petiole and
    // skips the empty corners of a rectangle before alpha testing.
    const geometry=new T.BufferGeometry();
    const outline=[[0,0],[-.33,-.26],[.33,-.26],[.545,.065],[.425,.525],
        [.11,.75],[-.11,.75],[-.425,.525],[-.545,.065]];
    const xyz=[],uv=[],indices=[];
    for(const [x,y] of outline) {
        xyz.push(x,y,-.19*x*x-.18*y*y+.063*x*y);
        uv.push(.5+x/1.1,(.32+y)/1.1);
    }
    for(let i=1;i<=8;i++) indices.push(0,i,1+i%8);
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const forms=new T.InstancedBufferAttribute(new Float32Array(count*2),2);
    geometry.setAttribute('tile',forms);
    const material=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{atlas:{value:atlas},time:w.clock,sunDir:w.sunDir,sunColor:w.sunColor,power:w.sunPower,
            night:w.nightMix,duskMix:w.duskMix,washMix:w.washMix},
        vertexShader:`
            ${kairoLights}
            attribute vec2 tile;
            uniform float time,power,night,duskMix;
            uniform vec3 sunDir,sunColor;
            varying vec3 tint;
            varying vec2 st,incidence;
            varying float transmit;
            void main(){
                vec3 hub=instanceMatrix[3].xyz;
                float phase=dot(hub,vec3(3.5,1.2,4.1));
                float breeze=.12*sin(2.6*time+phase)+.05*sin(4.7*time+phase*3.);
                vec3 p=position;
                p.z+=breeze*p.y+.094*sin(phase)*p.x*p.y;
                vec3 n=normalize(mat3(instanceMatrix)*(normal-vec3(0.,breeze,0.)));
                vec3 eye=normalize(cameraPosition-hub);
                float s=dot(faceforward(n,-eye,n),sunDir);
                float fleck=fract(sin(float(gl_InstanceID)*71.23)*714.3);
                float cover=.32+.76*fleck;
                float back=smoothstep(-.25,.86,dot(-eye,sunDir));
                float thin=(.43+.57*back)*(.65+.35*uv.y);
                vec3 beam=vec3(1.77*max(s,0.))+vec3(2.05,1.63,.89)*thin*(.23+max(-s,0.));
                vec3 fill=vec3(.24,.29,.38)*(1.-.79*night);
                fill+=vec3(.51,.3,.044)*thin*duskMix;
                fill+=vec3(2.92,1.64,.42)*kairoWash(hub)*(.36+.64*abs(n.y))*cover;
                tint=(instanceColor+vec3(0.,.011,0.))*vec3(.94,1.15,.26)*(fill+sunColor*power*cover*beam);
                tint.g+=tint.r*.064*duskMix*thin;
                st=(tile+uv)/vec2(3.,2.);
                incidence=vec2(dot(normalize(instanceMatrix[0].xyz),sunDir),dot(normalize(instanceMatrix[1].xyz),sunDir));
                transmit=back*thin;
                gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            varying vec3 tint;
            varying vec2 st,incidence;
            varying float transmit;
            void main(){
                vec4 leaf=texture2D(atlas,st,-.38);
                if(leaf.a<.37) discard;
                // A raised vein shadows its lee side and transmits less
                // light than the thin tissue along the serrated edges.
                float vein=smoothstep(.76,.97,leaf.b);
                float slope=dot(leaf.rg*2.-1.,incidence);
                float edge=1.-smoothstep(.37,.89,leaf.a);
                float tissue=1.+transmit*(.16*edge-.24*vein);
                vec3 light=tint*max(.23,leaf.b*2.09-.79)*tissue*(1.+.44*slope);
                light+=vec3(.09,.049,.012)*vein*tint.r;
                gl_FragColor=vec4(light,1.);
            }`
    });
    const mesh=new T.InstancedMesh(geometry,material,count);
    blades.forEach(([matrix,color,index],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color);
        forms.setXY(i,index%3,1-Math.floor(index/3));
    });
    mesh.name=name;
    mesh.renderOrder=1;
    w.scene.add(mesh);
}

const { sin, cos, PI, abs } = Math;
const { Vector3, Color } = T;

// Serrated lobes, ribs and petiole share one small cutout. Its base is the
// attachment to the twig. The two sides of the blade fold down independently.
export function mapleBlade(shore) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = shore?512:256;
    const c = canvas.getContext('2d');
    if(shore) c.scale(2,2);
    c.translate(128,158);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0,98);
    c.quadraticCurveTo(-5,56,0,0);
    c.strokeStyle = '#a16741';
    c.lineWidth = 3.1;
    c.stroke();
    for (let lobe=-3;lobe<=3;lobe++) {
        c.save();
        c.rotate(lobe*.682+.035*sin(lobe*4));
        const scale = 1-.048*lobe*lobe;
        c.scale((shore ? .56 : .64)*scale,scale);
        for (const side of [-1,1]) {
            c.save();
            c.scale(side,1);
            const wash = c.createLinearGradient(0,0,20,-143);
            wash.addColorStop(0,'#9e7057');
            wash.addColorStop(.41,side>0 ? '#ffead0' : '#e3cabb');
            wash.addColorStop(.72,side>0 ? '#f8e2c1' : '#fbebd9');
            wash.addColorStop(1,'#cc7963');
            c.fillStyle=wash;
            c.beginPath();
            c.moveTo(-1,2);
            for (const [x,y] of [[13,10],[24,29],[19,27],[28,44],[22,41],[29,60],
                [24,56],[27,75],[22,70],[24,89],[19,85],[18,103],[14,99],[13,115],
                [10,111],[0,151],[-1,143]]) c.lineTo(x,-y);
            c.fill();
            c.strokeStyle='#ffefb899';
            c.lineWidth=1.4;
            for (let i=0;i<7;i++) {
                const y=-8-i*14;
                c.beginPath();
                c.moveTo(0,y);
                c.quadraticCurveTo(13,y-15,23-i*.95,y-30);
                c.stroke();
            }
            c.restore();
        }
        c.strokeStyle='#fff1bc';
        c.lineWidth=2.4;
        c.beginPath(); c.moveTo(0,0); c.lineTo(0,-126); c.stroke();
        c.restore();
    }
    if(shore) {
        // Flecks and senescent patches belong to the blade, not the screen.
        // They disappear with its finer veins in the first few mip levels.
        c.globalCompositeOperation='source-atop';
        for(const [tint,r] of [['#81250f5e',1.9],['#faad5944',4.6]]) {
            c.fillStyle=tint;
            c.beginPath();
            for(let i=1;i<=130;i++) {
                const x=123*sin(72.13*i+r), y=117*cos(23.41*i)-39;
                c.moveTo(x+r,y);
                c.arc(x,y,r*(.6+.4*sin(i*34)),0,2*PI);
            }
            c.fill();
        }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const blade = new T.PlaneGeometry(1,1,2,shore?3:1);
    const {position,uv}=blade.attributes;
    for(let i=0;i<position.count;i++) {
        const x=uv.getX(i)-.5, y=uv.getY(i);
        position.setXYZ(i,x,y,-.61*x*x+.28*x*y);
    }
    blade.computeVertexNormals();
    return {map,blade};
}

export function canopy(w, leaves, shore=false) {
    const {map,blade} = mapleBlade(shore);
    if(shore) {
        // Once the central fold is smaller than a pixel, draw the same
        // outline, pigment and wind with two triangles instead of four.
        const folded=Array.from(blade.index.array);
        blade.setIndex([...folded,0,9,2,9,11,2]);
        blade.setDrawRange(0,folded.length);
        const center=new T.Vector3(0,3.6,-2.5);
        w.frameDetail=camera=>{
            const far=camera.position.distanceTo(center)>18*camera.projectionMatrix.elements[5];
            blade.setDrawRange(far?folded.length:0,far?6:folded.length);
        };
    }
    const material = new T.MeshLambertMaterial({map,alphaTest:.42,side:T.DoubleSide});
    if(shore) material.defines={...material.defines,SHORE_MAPLE:1};
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,{ breeze:w.clock, sunDir:w.sunDir, sunlight:w.sunColor });
        shader.vertexShader = `
            uniform float breeze;
            uniform vec3 sunDir;
            varying float transmitted;
        `+shader.vertexShader.replace('#include <begin_vertex>',`
            vec3 transformed=position;
            vec3 p=instanceMatrix[3].xyz;
            float t=breeze*1.53+dot(p,vec3(2.37,1.64,.81));
            transformed.z+=position.y*position.y*(.067*sin(t)+.038*sin(t*2.17+p.x*23.));
            vec3 n=normalize(mat3(instanceMatrix)*normal);
            #ifdef SHORE_MAPLE
                // Thin, backlit tips pass the most light. The petiole and
                // near-horizontal surfaces receive a softer sky bounce.
                float forward=max(0.,dot(normalize(p-cameraPosition),sunDir));
                float wrap=.26+.74*abs(dot(n,sunDir));
                transmitted=wrap*(.52+.77*forward*forward)*smoothstep(.04,.93,position.y);
            #else
                transmitted=pow(abs(dot(n,sunDir)),2.)*smoothstep(.07,.85,position.y);
            #endif
        `);
        shader.fragmentShader = `
            uniform vec3 sunlight;
            varying float transmitted;
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
            float d=length(vViewPosition);
            if (d < .39 && smoothstep(.19,.39,d)<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;
            #ifdef SHORE_MAPLE
                outgoingLight+=diffuseColor.rgb*sunlight*(vec3(.036,.047,.068)
                    +vec3(1.15,1.55,.83)*transmitted);
                outgoingLight.gb+=outgoingLight.r*vec2(.018+.055*transmitted,.012);
            #else
                outgoingLight+=diffuseColor.rgb*sunlight*(.055+1.22*transmitted);
                outgoingLight.g+=.036*outgoingLight.r;
            #endif
            #include <opaque_fragment>
        `);
    };
    // Keep the outer crown out of the near-eye and reflected frusta when
    // only a few waterside limbs are visible.
    const sectors = new Map();
    for(const leaf of leaves) {
        const {12:x,13:y,14:z}=leaf[0].elements;
        const id=(x<0?1:0)+(abs(x)>2?2:0)+(y>3.71?4:0)+(z>-2.51?8:0);
        if(!sectors.has(id)) sectors.set(id,[]);
        sectors.get(id).push(leaf);
    }
    for(const group of sectors.values()) {
        const mesh = new T.InstancedMesh(blade,material,group.length);
        group.forEach(([matrix,tint],i)=>{
            mesh.setMatrixAt(i,matrix);
            mesh.setColorAt(i,tint);
        });
        mesh.castShadow=w.ultra;
        mesh.receiveShadow=true;
        mesh.renderOrder=1;
        w.scene.add(mesh);
    }
}

// Distant maple and cryptomeria stands. Split only the frustum-selected
// instances, after flora has included the reflected eye. Keep nearby twig
// geometry, but rasterise textured crowns below a few dozen pixels.
export function forestLOD(w) {
    const list=w.scene.children.slice(), batches=[];
    // Preserve the original 3D branch directions, UVs, shading and species
    // at distance. Merge adjacent sprays into wider fans rooted in the
    // same fork. Every far crown still has an irregular alpha silhouette.
    function crown(source) {
        const g=source.clone(),p=g.attributes.position,indices=[];
        const cedar=p.count===22*4;
        const factor=cedar?1.24:1.53;
        const root=new T.Vector3(),point=new T.Vector3();
        for(let i=0;i<p.count/4;i++) {
            if(cedar ? i<19 && i%2 : i%7!==2 && i%7!==5) continue;
            const base=4*i;
            root.fromBufferAttribute(p,base).lerp(point.fromBufferAttribute(p,base+1),.5);
            for(let j=base;j<base+4;j++) {
                point.fromBufferAttribute(p,j).sub(root).multiplyScalar(factor).add(root);
                p.setXYZ(j,point.x,point.y,point.z);
            }
            indices.push(...source.index.array.subarray(6*i,6*i+6));
        }
        g.setIndex(indices);
        return g;
    }
    const main=list.filter(o=>o.material?.name==='Ridge canopy' && o.isInstancedMesh);
    for(let i=0;i<main.length;i+=2) {
        const leaves=main[i], trunk=list[list.indexOf(leaves)-1];
        const outer=new T.InstancedMesh(crown(leaves.geometry),leaves.material,leaves.instanceMatrix.count);
        outer.renderOrder=2;
        outer.frustumCulled=false;
        outer.instanceMatrix.setUsage(T.DynamicDrawUsage);
        outer.setColorAt(0,new T.Color());
        outer.instanceColor.setUsage(T.DynamicDrawUsage);
        outer.count=0;
        w.scene.add(outer);
        batches.push({trunk,leaves,outer});
    }
    const center=new T.Vector3();
    function split(mesh,outer,camera) {
        const a=mesh.instanceMatrix.array, c=mesh.instanceColor?.array;
        let keep=0;
        const limit=camera.projectionMatrix.elements[5]*(outer?(camera.position.y<70?28:14):13);
        for(let j=0;j<mesh.count;j++) {
            const k=j*16, h=a[k+5];
            center.fromArray(a,k+12);
            center.y+=h*.53;
            if(center.distanceToSquared(camera.position)>limit*limit*h*h) {
                if(!outer) continue;
                const idx=outer.count++;
                outer.instanceMatrix.array.set(a.subarray(k,k+16),idx*16);
                outer.instanceColor.array.set(c.subarray(j*3,j*3+3),idx*3);
            } else {
                if(keep!==j) {
                    a.copyWithin(16*keep,k,k+16);
                    c?.copyWithin(3*keep,3*j,3*j+3);
                }
                keep++;
            }
        }
        mesh.count=keep;
    }
    const upper=w.overstoryTiles || [];
    return camera=>{
        // Upper cards were sorted by height during planting.
        for(const mesh of upper) {
            const blend=T.MathUtils.smoothstep(camera.position.y,65,161);
            mesh.count=Math.ceil(mesh.instanceMatrix.count*(1-.45*blend));
        }
        for(const b of batches) {
            const {trunk,leaves,outer}=b;
            // The engine caches its compacted arrays until the VP changes.
            // A fully rejected batch writes count=0 without a version bump.
            if(b.version===leaves.instanceMatrix.version && b.matrix.equals(camera.matrixWorld) &&
                b.projection.equals(camera.projectionMatrix)) continue;
            b.version=leaves.instanceMatrix.version;
            (b.matrix??=new T.Matrix4()).copy(camera.matrixWorld);
            (b.projection??=new T.Matrix4()).copy(camera.projectionMatrix);
            outer.count=0;
            split(leaves,outer,camera);
            split(trunk,null,camera);
            if(outer.count) for(const attr of [outer.instanceMatrix,outer.instanceColor]) {
                attr.clearUpdateRanges();
                attr.addUpdateRange(0,outer.count*attr.itemSize);
                attr.needsUpdate=true;
            }
        }
    };
}

// Eight metre reference trees. Pack the four orders separately so that the
// fine forks can enter the draw list without moving the scaffold or foliage.
function specimen(index,shoots) {
    const rand=randomStream(62171+index*915), cedar=index===0, birch=index===8, pine=index===9;
    const trunk=new MeshData(), arms=new MeshData(), twigs=new MeshData(), fans=new MeshData(), broad=new MeshData();
    trunk.coarse=new MeshData();
    arms.coarse=new MeshData();
    const base=new Vector3(), lean=cedar?.1:birch?.31:rand(.63,1.32), phase=rand(0,6.28);
    const leader=wood(trunk,[new Vector3(0,-.38,0),offset(base,phase,.09,.53),
        offset(base,phase+.31,lean*.53,1.67),offset(base,phase-.44,lean*.71,2.86),
        offset(base,phase+.3,lean*.49,3.67),offset(base,phase+.91,lean,4.88),
        offset(base,phase+.31,lean*1.27,6.16),offset(base,phase+.14,lean,7.42)],birch?.174:.246,32,44,.036);
    function spray(p,a,rise,size,tile) {
        const dir=offset(base,a,cos(rise),sin(rise));
        const across=new Vector3(-sin(a),0,cos(a)).applyAxisAngle(dir,rand(-1.51,1.51));
        const normal=new Vector3().crossVectors(across,dir);
        // Split the nearest, broadest fans into their own draw. On the
        // old maples flanking the bridge these become real twig clusters.
        const separate=shoots && tile===1 && p.y<5.75;
        if(separate) shoots.push({p,dir,across,size});
        const target=separate?broad:fans;
        const start=target.positions.length/3;
        const shade=rand(.79,1.37)*(.63+p.y*.066);
        for(let j=0;j<=2;j++) for(let i=0;i<=1;i++) {
            const v=j*.5;
            const q=p.clone().addScaledVector(across,(i-.5)*size*1.17)
                .addScaledVector(dir,(v-.04)*size).addScaledVector(normal,size*v*(.27-.39*v+.1*i));
            target.vertex(q,normal,(i*.99+.005+tile%2)*.5,(v*.99+.005+(tile<2?1:0))*.5,shade*(.46+v*.72));
            const k=start+2*j;
            if(i && j) target.indices.push(k-2,k-1,k,k,k-1,k+1);
        }
    }
    const n=cedar?21:birch?15:11;
    for(let i=0;i<n;i++) {
        const f=i/(n-1),a=phase+2.4*i+rand(-.34,.34);
        const p=leader(pine?.45+f*.5:.302+f*.68);
        const reach=cedar?1.97*(1-.91*f):birch?1.42*(1-.67*f):rand(2,3.07)*(1-.68*f*f);
        const q=offset(p,a,reach,cedar?.87:pine?.54:rand(2.1,3.31)*(1-.84*f));
        const turn=a+PI/2,sway=rand(.11,.23)*reach*(i%2?1:-1);
        const elbow=(t,bend,lift)=>offset(p.clone().lerp(q,t),turn,sway*bend,lift*reach);
        const limb=wood(arms,[p,elbow(.17,.28,.091),elbow(.39,1,.067),
            elbow(.64,.81,.021),elbow(.83,.19,.063),q],
            (cedar?.058:birch?.074:.124)*(1-.81*f),20,22);
        for(let j=0;j<(cedar?3:6);j++) {
            const point=limb(.31+.69*j/(cedar?2:5));
            const b=a+(j%2?1:-1)*rand(.42,1.38);
            const end=offset(point,b,rand(.43,1.08)*(cedar?.5:1),rand(.06,.84));
            const fork=bough(arms,point,end,.033*(1-.084*j),rand,2);
            for(let k=0;k<4;k++) {
                const start=fork(.25+.25*k),c=b+rand(-1.63,1.63);
                const tip=offset(start,c,rand(.24,.64),rand(-.32,.35));
                const at=bough(twigs,start,tip,.012,rand,3);
                spray(at(.21),c,rand(-.65,.73),rand(.8,1.18),cedar || pine?3:1);
                for(let l=0;l<2;l++) {
                    const t=c+(l?1:-1)*rand(.45,1.43);
                    const root=at(l?.93:.51),bud=offset(root,t,rand(.14,.34),rand(-.23,.18));
                    wood(twigs,[root,offset(root,t+.33,.11,.08),bud],.005,4,3);
                    spray(root,t,rand(-.88,.73),rand(.48,.77),cedar || pine?3:0);
                }
            }
        }
    }
    return {trunk,arms,twigs,fans,broad};
}

function sprays(w) {
    const mat=new T.MeshLambertMaterial({map:w.foliageAtlas,side:T.DoubleSide,vertexColors:true,alphaTest:.34});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{time:w.clock,sunDir:w.sunDir,day:w.sunColor,power:w.sunPower,
            duskMix:w.duskMix,washMix:w.washMix});
        shader.vertexShader=kairoLights+`
            uniform float time,power,duskMix;
            uniform vec3 sunDir,day;
            varying vec3 glow;
        `+shader.vertexShader
            .replace('#include <begin_vertex>',`
                vec3 transformed=position;
                vec3 site=(instanceMatrix*vec4(position,1.)).xyz;
                float tip=fract(2.*uv.y);
                transformed.z+=tip*tip*.045*sin(time*1.6+dot(site,vec3(.67,.2,.88)));
                vec3 n=normalize(mat3(instanceMatrix)*normal);
                glow=day*power*(.12+.41*abs(dot(sunDir,n)))*(.48+.52*tip);
                glow+=vec3(.33,.16,.025)*tip*duskMix;
                glow+=vec3(3.14,1.81,.56)*kairoWash(site)*(.37+.63*abs(n.y))*(.62+.49*tip);
            `);
        shader.fragmentShader='varying vec3 glow;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec4 spray=texture2D(map,vMapUv,-.56);
                vec3 dye=spray.rgb/max(.01,spray.a);
                diffuseColor*=vec4(dye*dye,spray.a*smoothstep(.23,.88,length(vViewPosition)));
            `).replace('#include <opaque_fragment>',`
                outgoingLight+=diffuseColor.rgb*glow;
                #include <opaque_fragment>
            `);
    };
    return mat;
}

// The distant silhouette is a closed, irregular crown, including its
// underside in the reflection. Whorls of cedar taper to a narrow spire.
function envelope(cedar,sides) {
    const g=new T.BufferGeometry(), p=[],indices=[];
    const rings=cedar?[[.29,.32],[.53,.255],[.79,.14]]:
        [[.46,.34],[.72,.44],[.9,.31]];
    for(const [j,[y,r]] of rings.entries()) for(let i=0;i<sides;i++) {
        const a=i*2*PI/sides+j*.39, k=p.length/3, next=k+1-(i===sides-1?sides:0);
        const width=r*(1+.15*sin(7.2*i+2*j));
        p.push(cos(a)*width,y+.048*sin(9.7*i+j),sin(a)*width);
        if(j) indices.push(k-sides,k,next,next,next-sides,k-sides);
        else indices.push(i,next,sides*rings.length+1);
        if(j===rings.length-1) indices.push(k,sides*rings.length,next);
    }
    p.push(.04,1.014,-.03,0,.21,0);
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
}

function mantle(w) {
    return new T.ShaderMaterial({
        uniforms:{noiseMap:w.sky.noiseMap,sprigs:{value:w.foliageAtlas},haze:w.sky.horizon,day:w.sunColor,sunDir:w.sunDir,
            eye:{value:new Vector3()},washMix:w.washMix,power:w.sunPower},
        vertexShader:`
            ${kairoLights}
            uniform float power;
            uniform vec3 eye,sunDir,day;
            varying vec3 site,lit;
            varying float depth,fade,rim;
            void main(){
                vec3 root=instanceMatrix[3].xyz;
                depth=length(root-cameraPosition);
                fade=smoothstep(36.,53.,length(root-eye));
                if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
                site=(instanceMatrix*vec4(position,1.)).xyz;
                vec3 n=normalize(mat3(instanceMatrix)*normal);
                rim=abs(dot(n,normalize(cameraPosition-site)));
                float sun=max(0.,dot(sunDir,n));
                vec3 sky=vec3(.16,.20,.24)*(1.-.52*washMix);
                vec3 warm=vec3(1.92,1.04,.37)*kairoWash(site);
                lit=instanceColor*(sky+day*power*(.16+sun*.97)+warm)*
                    (.14+.84*smoothstep(.3,1.,position.y));
                gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
            }`,
        fragmentShader:`
            uniform vec3 haze;
            uniform sampler2D noiseMap,sprigs;
            varying vec3 site,lit;
            varying float depth,fade,rim;
            void main(){
                vec2 st=site.xz+site.y*vec2(.39,.86);
                float detail=texture2D(noiseMap,st*.023,-1.7).g;
                float clump=texture2D(noiseMap,st*.006,-1.).r;
                vec2 uv=st*.24+clump*.19;
                float leaf=textureGrad(sprigs,fract(uv)*.5+vec2(.5,0.),dFdx(uv)*.16,dFdy(uv)*.16).a;
                float cover=.67*detail+.34*clump+.45*leaf;
                if(cover<.69-.31*rim+(1.-fade)*.73) discard;
                vec3 c=lit*(.09+.97*detail+.43*clump+.36*leaf);
                gl_FragColor=vec4(mix(c,haze,1.-exp(-.00000011*depth*depth)),1.);
            }`
    });
}

// A second shell of bowed, backlit sprays roughens the silhouette wherever
// individual crowns resolve. Its anchors are distributed through the volume.
function fringe(cedar) {
    const data=new MeshData(), rand=randomStream(cedar?443:1978);
    for(let i=0;i<36;i++) {
        const a=i*2.4,t=i/36;
        const width=rand(.27,.44)*(cedar?1-.59*t:1);
        const rise=cedar?.25+.59*t:.42+.38*t;
        const start=offset(new Vector3(),a,cedar?.08*(1-t):.13,rise);
        const slope=cedar?-.36+1.55*t:-.58+1.87*t;
        const dir=offset(new Vector3(),a,cos(slope),sin(slope));
        const across=new Vector3(-sin(a),0,cos(a)).applyAxisAngle(dir,rand(-1.46,1.46));
        const n=new Vector3().crossVectors(across,dir);
        const norm=offset(new Vector3(),a,.78,t).normalize();
        for(let j=0;j<3;j++) {
            const v=j*.5,k=data.positions.length/3;
            for(const side of [-1,1]) {
                const p=start.clone().addScaledVector(dir,v*width)
                    .addScaledVector(across,side*width*.74).addScaledVector(n,v*(1-v)*width*.59);
                data.vertex(p,norm,((cedar?1:0)+.5+.496*side)*.5,(.005+v*.99)*.5,.53+.58*v);
            }
            if(j) data.indices.push(k-2,k-1,k,k,k-1,k+1);
        }
    }
    return data.geometry();
}

function fringeMaterial(w) {
    return new T.ShaderMaterial({
        side:T.DoubleSide,vertexColors:true,
        uniforms:{atlas:{value:w.foliageAtlas},sunDir:w.sunDir,day:w.sunColor,haze:w.sky.horizon,
            washMix:w.washMix,power:w.sunPower},
        vertexShader:`
            ${kairoLights}
            uniform float power;
            uniform vec3 sunDir,day;
            varying vec2 st;
            varying vec3 lit;
            varying float depth;
            void main(){
                st=uv;
                vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
                vec3 n=normalize(mat3(instanceMatrix)*normal);
                depth=length(world-cameraPosition);
                float sun=max(0.,dot(n,sunDir));
                vec3 warm=vec3(1.92,1.04,.37)*kairoWash(world);
                lit=color*instanceColor*(.21-.11*washMix+day*power*(.18+sun*.99)+warm)*(.27+position.y*.82);
                gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            uniform vec3 haze;
            varying vec2 st;
            varying vec3 lit;
            varying float depth;
            void main(){
                vec4 leaf=texture2D(atlas,st,-.71);
                if(leaf.a<.37) discard;
                vec3 dye=leaf.rgb/leaf.a;
                gl_FragColor=vec4(mix(lit*dye*dye,haze,1.-exp(-.00000011*depth*depth)),1.);
            }`
    });
}

// Paper-white birch bark with narrow horizontal lenticels. Short ovate
// leaves alternate along each drooping shoot, unlike the lobed maples.
function birchMaterials(w) {
    const bark=w.mat('bark',0xe4d5bb,1,1);
    bark.roughnessMap=null;
    bark.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec3 bark=texture2D(map,vMapUv.yx*vec2(2.7,.72)).rgb;
            float scar=1.-smoothstep(.08,.22,bark.g);
            diffuseColor.rgb*=mix(vec3(.63)+.34*bark,.31*bark,scar);
        `);
    };
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d'),rand=randomStream(19331);
    for(const x of [128,384]) {
        c.save();
        c.translate(x,255);
        for(let i=0;i<19;i++) {
            c.save();
            c.translate(0,-i*11);
            c.rotate((i%2?1:-1)*rand(.41,1.25));
            const length=rand(76,117)*(1-i*.025);
            c.strokeStyle='#75654a';
            c.beginPath(); c.moveTo(0,0); c.lineTo(0,-length); c.stroke();
            for(let k=1;k<=13;k++) {
                c.save();
                c.translate(0,-length*k/13);
                c.rotate((k%2?1:-1)*rand(.45,1.67));
                const g=Math.floor(rand(155,255));
                c.fillStyle='rgb('+g+','+g+','+g+')';
                c.beginPath();
                c.moveTo(0,0);
                c.quadraticCurveTo(-14,-5,0,-19);
                c.quadraticCurveTo(14,-5,0,0);
                c.fill();
                c.restore();
            }
            c.restore();
        }
        c.restore();
    }
    const map=new T.CanvasTexture(canvas);
    map.premultiplyAlpha=true;
    return [bark,sprays({...w,foliageAtlas:map})];
}

export function lakeForest(w) {
    const trees=[], tiles=new Map(), rand=randomStream(7216);
    const bark=mapleBark(w), foliage=sprays(w), distant=mantle(w);
    const atlas=irohaPage(w);
    const shoots=Array.from({length:10},(_,i)=>w.ultra && i>0 && i<8?[]:null);
    const crowns=[false,true].map(cedar=>envelope(cedar,w.ultra ? 6 : 4));
    const tips=fringeMaterial(w);
    const edges=[false,true].map(cedar=>{
        const mesh=new T.InstancedMesh(fringe(cedar),tips,w.ultra ? 16384 : 4096);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled=false;
        mesh.count=0;
        mesh.setColorAt(0,new Color());
        mesh.renderOrder=3;
        w.scene.add(mesh);
        return mesh;
    });
    const [silver,gold]=birchMaterials(w);
    const rootTiles=[], dynamic=[...edges];
    function layer(data,material,leaves=false,casts=true) {
        if(!data.indices.length) return null;
        const mesh=new T.InstancedMesh(data.geometry(),material,768);
        mesh.count=0;
        mesh.frustumCulled=false;
        mesh.castShadow=casts;
        mesh.receiveShadow=true;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        if(leaves) mesh.setColorAt(0,new Color());
        w.scene.add(mesh);
        dynamic.push(mesh);
        return mesh;
    }
    const models=Array.from({length:10},(_,i)=>{
        const {trunk,arms,twigs,fans,broad}=specimen(i,shoots[i]);
        const wood=i===8?silver:bark, leaves=i===8?gold:foliage;
        const trunkMesh=layer(trunk,wood), armMesh=layer(arms,wood);
        trunkMesh.geometry.computeBoundingBox();
        armMesh.geometry.computeBoundingBox();
        return {
            trunk:trunkMesh,coarseTrunk:layer(trunk.coarse,wood),
            arms:armMesh,coarseArms:layer(arms.coarse,wood),
            twigs:layer(twigs,wood,false,false),
            fans:layer(fans,leaves,true),broad:layer(broad,leaves,true)
        };
    });
    function plant(species,x,y,z,h,tint) {
        const needle=species==='cedar' || species==='pine';
        const variant=needle?0:Math.floor(rand(1,8));
        const id=species==='pine'?9:species==='birch'?8:variant;
        const key=Math.floor(x/96)+'/'+Math.floor(z/96)+'/'+Number(id===0);
        if(!tiles.has(key)) tiles.set(key,[]);
        const width=h*(id===8?.73:id===9?.92:1);
        const tree={x,y,z,h,width,id,angle:rand(0,2*PI),color:new Color(tint).multiplyScalar(rand(.88,1.46))};
        tree.detailed=!!shoots[id] && Math.hypot(x+8,z-14)<5.9;
        tiles.get(key).push(tree);
        trees.push(tree);
        if(abs(x)<560 && z>-760 && z<560) w.block(x,z,h*.052,h*.052,y,y+h*.52);
    }
    function finish() {
        const matrix=new T.Matrix4(), size=new Vector3();
        for(const group of tiles.values()) {
            const mesh=new T.InstancedMesh(crowns[Number(!group[0].id)],distant,group.length);
            group.forEach(({x,y,z,h,width,angle,color},i)=>{
                mesh.setMatrixAt(i,matrix.makeRotationY(angle).scale(size.set(width,h,width)).setPosition(x,y,z));
                mesh.setColorAt(i,color);
            });
            mesh.name='Lake forest';
            mesh.renderOrder=2;
            w.scene.add(mesh);
        }
        // One 110 m root mesh submits even the hidden bank in both the
        // direct and mirrored passes. Keep local batches and use their
        // actual world bounds to retain all roots within ten metres.
        const cells=new Map();
        for(const {x,y,z,h} of trees) if(abs(x)<57 && z>-5 && z<55) {
            const key=Math.floor(x/9)+'/'+Math.floor(z/9);
            if(!cells.has(key)) {
                const roots=new MeshData();
                roots.coarse=new MeshData();
                cells.set(key,roots);
            }
            rootFan(cells.get(key),new Vector3(x,y,z),h*.032,w.soil,rand);
        }
        for(const roots of cells.values()) {
            const near=w.trackGeometry(roots.geometry());
            const far=w.trackGeometry(roots.coarse.geometry());
            near.computeBoundingBox();
            rootTiles.push({mesh:w.mesh(near,bark),near,far});
        }
        // Reuse the exact parent transform for the independent leaves and
        // sockets. Draw each of the three subsidiary shoots from one stalk.
        const buds=randomStream(49077), blades=[], stems=[], woodwork=new MeshData();
        for(const {x,y,z,h,id,color,angle,detailed} of trees) {
            if(!detailed) continue;
            matrix.makeRotationY(angle).scale(size.setScalar(h/8)).setPosition(x,y,z);
            woodwork.ground=y;
            for(const {p,dir,across,size} of shoots[id]) {
                const point=(t,d)=>p.clone().addScaledVector(dir,t*size).addScaledVector(across,d*size).applyMatrix4(matrix);
                const main=wood(woodwork,[point(0,0),point(.23,-.04),point(.49,.01),point(.66,0)],.009,8,7,.29);
                for(const side of [-1,0,1]) {
                    const from=main(side?.42+.09*side:1);
                    const end=point(side?buds(.54,.82):.96,side*buds(.27,.48));
                    shoot(woodwork,blades,stems,buds,from,end,0,color);
                }
            }
        }
        if(blades.length) {
            w.mesh(woodwork.geometry(),bark).name='Kaede sprays';
            // These petioles are 1.6–3 mm wide. Keep the curved blades
            // and their anchors but use the minimum closed stalk profile.
            irohaLeaves(w,atlas,blades,stems,'Kaede leaves',3);
        }
    }
    const matrix=new T.Matrix4(), scale=new Vector3(), bounds=new T.Sphere();
    const frustum=new T.Frustum(),vp=new T.Matrix4();
    const localEye=new Vector3();
    function place(mesh,color) {
        if(!mesh || mesh.count>=mesh.instanceMatrix.count) return;
        mesh.setMatrixAt(mesh.count,matrix);
        if(color) mesh.setColorAt(mesh.count,color);
        mesh.count++;
    }
    function update(camera,shadow) {
        const eye=camera.position;
        for(const {mesh,near,far} of rootTiles)
            mesh.geometry=near.boundingBox.distanceToPoint(eye)<10.5?near:far;
        distant.uniforms.eye.value.copy(eye);
        frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        for(const mesh of dynamic) mesh.count=0;
        const focus=camera.projectionMatrix.elements[5];
        const reach=w.ultra ? Math.min(510,Math.max(145,141*focus)) : 120;
        for(const group of tiles.values()) {
            const first=group[0];
            if(abs(first.x-eye.x)>reach+96 || abs(first.z-eye.z)>reach+96) continue;
            for(const {x,y,z,h,width,id,color,angle,detailed} of group) {
                const d2=(eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2;
                if(d2>reach*reach) continue;
                bounds.center.set(x,y+h*.54,z);
                bounds.radius=h*.81;
                if((!shadow || d2>55*55) && !frustum.intersectsSphere(bounds)) {
                    bounds.center.y*=-1;
                    if(!frustum.intersectsSphere(bounds)) continue;
                }
                if(d2>39*39 && d2<(h*19*focus)**2) {
                    const edge=edges[Number(!id)];
                    if(edge.count<edge.instanceMatrix.count) {
                        edge.setMatrixAt(edge.count,matrix.makeRotationY(angle).scale(scale.set(width,h,width)).setPosition(x,y,z));
                        edge.setColorAt(edge.count++,color);
                    }
                }
                if(d2>55*55) continue;
                matrix.makeRotationY(angle).scale(scale.setScalar(h/8)).setPosition(x,y,z);
                // Inverse-transform the eye rather than transforming two
                // boxes for each tree. Keep the full branch and trunk meshes
                // whenever any part of their silhouette is within ten metres.
                const model=models[id], c=cos(angle),s=sin(angle), dx=eye.x-x, dz=eye.z-z;
                localEye.set(c*dx-s*dz,eye.y-y,s*dx+c*dz).multiplyScalar(8/h);
                const threshold=10.5*8/h;
                const closeStem=model.trunk.geometry.boundingBox.distanceToPoint(localEye)<threshold;
                place(closeStem?model.trunk:model.coarseTrunk);
                if(d2<(w.ultra?31*31:16*16)) {
                    const closeArm=model.arms.geometry.boundingBox.distanceToPoint(localEye)<threshold;
                    place(closeArm?model.arms:model.coarseArms);
                }
                if(w.ultra && d2<=13*13) place(model.twigs);
                place(model.fans,color);
                if(!detailed) place(model.broad,color);
            }
        }
        for(const mesh of dynamic) if(mesh.count) {
            for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) if(attr) {
                attr.clearUpdateRanges();
                attr.addUpdateRange(0,mesh.count*attr.itemSize);
                attr.needsUpdate=true;
            }
        }
    }
    return {plant,finish,update,atlas,bark};
}
