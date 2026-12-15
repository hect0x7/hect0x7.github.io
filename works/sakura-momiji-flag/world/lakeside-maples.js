import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';

const { sin, cos, PI, abs } = Math;
const { Vector3, Color } = T;

// Serrated lobes, ribs and petiole share one small cutout. Its base is the
// attachment to the twig. The two sides of the blade fold down independently.
function mapleBlade(shore) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const c = canvas.getContext('2d');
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
    const blade = new T.PlaneGeometry(1,1,2,1);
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
        blade.setIndex([...folded,0,3,2,3,5,2]);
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
        mesh.castShadow=mesh.receiveShadow=true;
        mesh.renderOrder=1;
        w.scene.add(mesh);
    }
}

const vermilion=[0xae160b,0xc43310,0x870d19,0xe7440c,0xd36310,0x82162b,0xd22111];
const amber=[0xf98d04,0xffbb15,0xec8711,0xf2a211,0xcd6d11,0xf9b416];
const copper=[0x9f3810,0xb24311,0xe28c15,0xf4a006,0xe66b0f,0x872415];

// The two old shoreline maples grow out over the lake. Each fork carries
// opposite pairs of leaves, with progressively shorter shoots near the tip.
export function frameMaples(w) {
    let state=7913;
    const random=(a=0,b=1)=>a+(b-a)*(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
    const wood=new MeshData(), leaves=[], pivot=new T.Object3D();
    function twig(base,tip,palette,scale,light) {
        const bend=base.clone().lerp(tip,.53);
        bend.y-=random(.002,.03);
        limb(wood,[base,bend,tip],[.003,.0017,.00046],3);
        const color=new Color(palette[Math.floor(random()*palette.length)]);
        const axis=tip.clone().sub(base).normalize();
        const radial=new Vector3(axis.z,0,-axis.x).normalize();
        const spin=random(0,PI);
        const count=7;
        for(let i=0;i<count;i++) {
            const f=(i+1)/count;
            const along=f<.53 ? base.clone().lerp(bend,f/.53) : bend.clone().lerp(tip,(f-.53)/.47);
            for(const sign of [-1,1]) {
                const d=radial.clone().applyAxisAngle(axis,spin+i*1.49+random(-.58,.58));
                d.multiplyScalar(sign).addScaledVector(axis,random(.12,.96)+f*.44);
                d.y-=random(.03,.56);
                d.normalize();
                pivot.position.copy(along);
                pivot.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,d);
                // Leaves fan towards the sky around the petiole, then turn
                // independently with the changing azimuth of the twig.
                pivot.rotateY(Math.atan2(-d.x,-d.z)+random(-1.29,1.29));
                const length=random(.047,.093)*scale;
                pivot.scale.set(length*(.93+.12*sin(spin+2*i)),length,length*(1+.36*sign));
                pivot.updateMatrix();
                const tint=color.clone().multiplyScalar(light*random(.55,1.29)*(.63+.65*f));
                tint.g*=random(.63,1.34);
                leaves.push([pivot.matrix.clone(),tint]);
            }
        }
    }
    function spray(p,q,palette,scale,light,terminal) {
        const elbow=p.clone().lerp(q,.46);
        elbow.y+=random(-.045,.02);
        elbow.z+=random(-.031,.031);
        if(terminal) elbow.lerpVectors(p,q,.46);
        else limb(wood,[p,elbow,q],[.007,.004,.0012],4);
        for(let i=0;i<6;i++) {
            const a=i*2.4+random(-.65,.65);
            const start=i===0?p.clone().lerp(elbow,.48):elbow.clone().lerp(q,(i-1)*.25);
            const tip=start.clone().addScaledVector(q.clone().sub(p),random(.19,.49));
            tip.addScaledVector(new Vector3(cos(a),random(-.51,.55),sin(a)),scale*random(.071,.17));
            twig(start,tip,palette,scale,light*random(.47,1.18));
        }
    }
    function bough(start, end, palette=vermilion, size=1, clusters=11) {
        const tip=new Vector3(...end);
        const span=tip.distanceTo(start);
        const points=[start];
        for(let i=1;i<6;i++) {
            const p=start.clone().lerp(tip,i/6);
            p.y-=sin(PI*i/6)*random(.012,.1)*span;
            p.z+=random(-.047,.047)*span;
            points.push(p);
        }
        points.push(tip);
        const width=.01+span*.0085;
        roundedLimb(wood,points,[1,1.07,.78,.51,.37,.21,.05].map(k=>width*k),6);
        // The upper south-facing crown is exposed to direct morning sun.
        // On the lower, sheltered limbs a little of the transmitted light
        // survives, especially on the outermost leaf pairs.
        const exposed=.23*T.MathUtils.smoothstep(tip.y,3.3,4.4);
        const light=random(.72,1.25)*(palette===amber ? .88 : 1.28+exposed);
        const path=new T.CatmullRomCurve3(points);
        for(let i=0;i<clusters;i++) {
            // Match the three subdivisions of each segment in roundedLimb.
            const u=.28+.68*i/(clusters-1), t=u*18;
            const j=Math.floor(t);
            const p=path.getPoint(j/18).lerp(path.getPoint((j+1)/18),t-j);
            const q=p.clone().lerp(tip,random(.13,.28));
            const reach=(1.24-u)*size;
            q.y+=random(-.26,.32)*reach;
            q.z+=(i%2===0?1:-1)*random(.18,.47)*reach;
            q.x+=random(-.12,.12)*reach;
            // The terminal spray continues along the main branch. The other
            // sprays fork laterally, fanning out to catch the light.
            const terminal=i===clusters-1;
            if(terminal) q.copy(tip);
            spray(p,q,palette,size,light*(.61+.59*u),terminal);
        }
    }
    const trunks=[];
    for(const side of [-1,1]) {
        const x=side*2.88, z=-2.32, y=wood.ground=w.soil(x,z);
        const root=new Vector3(x,y,z);
        const spine=[new Vector3(x,y-.6,z),root,new Vector3(x-.08*side,y+.53,z+.04),
            new Vector3(x-.21*side,2.31,z-.04),new Vector3(x-.15*side,2.98,z-.24),
            new Vector3(x-.41*side+.12,3.58,z-.18),new Vector3(x-.31*side+.075,4.28,z-.28),
            new Vector3(x-.12*side-.23,4.88,z-.18*side)];
        trunks.push(spine);
        roundedLimb(wood,spine,[.25,.228,.167,.149,.123,.095,.063,.034],13);
        for(let i=1;i<spine.length;i++) {
            const a=spine[i-1], b=spine[i];
            const width=.43-.043*i;
            for(let j=0;j<5;j++) {
                const p=a.clone().lerp(b,(j+.5)/5);
                w.block(p.x,p.z,width,width,p.y-.11,p.y+.11);
            }
        }
        for(let i=0;i<7;i++) {
            const a=2.4*i, toe=root.clone().add(new Vector3(.7*cos(a),0,.7*sin(a)));
            toe.y=w.soil(toe.x,toe.z)-.16;
            const mid=root.clone().lerp(toe,.46);
            mid.y=w.soil(mid.x,mid.z)+.028;
            roundedLimb(wood,[spine[2].clone().lerp(root,.51),mid,toe],[.13,.086,.023],7);
        }
        if(side<0) {
            bough(spine[6],[-.25,4.28,-2.43]);
            bough(spine[6],[-.36,4.17,-2.6]);
            bough(spine[5],[-.69,4.01,-3.26]);
            bough(spine[5],[-.68,3.48,-2.45]);
            bough(spine[4],[-1.21,3.62,-3.5]);
            bough(spine[4],[-.92,3.24,-3.72],amber);
            bough(spine[3],[-.58,2.98,-3.39],amber);
            bough(spine[3],[-.24,2.81,-3.12],amber);
            bough(spine[3],[-.34,2.57,-3.32],amber);
        } else {
            bough(spine[5],[.56,4.38,-2.06]);
            bough(spine[7],[.53,4.15,-3.28],vermilion,1.05);
            bough(spine[7],[.71,3.99,-3.58],vermilion,.88);
            bough(spine[6],[1.17,3.84,-3.22]);
            bough(spine[5],[.76,3.55,-3.51]);
            bough(spine[4],[.59,3.29,-3.46]);
            bough(spine[4],[.65,3.13,-3.24]);
            bough(spine[3],[.74,2.88,-3.67]);
            bough(spine[3],[.68,2.66,-3.29]);
        }
        for(let i=0;i<16;i++) {
            const f=i/15, a=i*2.4;
            const end=[x+side*cos(a)*1.43,3.27+2.52*f,z+sin(a)*1.49];
            if(end[2]<-3) end[0]=side*Math.max(abs(end[0]),2.38);
            bough(spine[Math.floor(3+4*f)],end,side<0&&f<.18?amber:vermilion,1.8,7);
        }
        if(side<0) {
            bough(spine[6],[-1.05,4.43,-3.06],vermilion,1.31);
            bough(spine[6],[-.92,4.52,-3.36],copper,1.26);
            bough(spine[5],[-1.25,4.03,-3.62],vermilion,1.18);
            bough(spine[4],[-1.12,3.37,-3.41],copper,1.16);
            bough(spine[3],[-1.35,3.17,-3.93],amber,1.27);
            bough(spine[3],[-1.52,2.79,-3.91],amber,1.38);
            bough(spine[3],[-.83,2.75,-3.47],amber,1.28);
            bough(spine[3],[-.23,2.43,-3.71],amber,1.28);
        } else {
            bough(spine[6],[.68,4.39,-4.03],copper);
            bough(spine[6],[1.07,4.53,-3.38],vermilion);
            bough(spine[4],[1.32,3.57,-3.28],vermilion);
            bough(spine[4],[.93,3.31,-3.96],vermilion);
            bough(spine[3],[1.12,2.74,-3.91],copper);
            bough(spine[3],[1.12,2.73,-2.65],vermilion);
        }
    }
    const [west,east]=trunks;
    wood.ground=west[1].y;
    bough(west[3],[-.62,2.98,-3.83],amber,1.31);
    bough(west[3],[-.17,2.47,-3.44],amber,1.38);
    bough(west[6],[-1.18,4.15,-3.34],vermilion,1.11);
    wood.ground=east[1].y;
    bough(east[3],[.81,2.71,-3.14],vermilion,1.25);
    bough(east[3],[1.12,3.01,-3.76],copper,1.17);
    w.mesh(wood.geometry(),agedBark(w));
    canopy(w,leaves,true);
}
