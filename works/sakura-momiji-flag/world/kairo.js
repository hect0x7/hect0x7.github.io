import * as T from 'three';
import { leaf } from './air.js?v=87';
import { fern } from './groundcover.js?v=87';

const { abs, sin, cos, PI, max, min } = Math;
const { smoothstep, lerp } = T.MathUtils;
const creek = z => -8 + (.38 + .8*smoothstep(z,15,36))*sin(z*PI/14) + .18*sin(.674*z);
const edge = x => -4 + .23*sin(x*.49) + .14*cos(x*1.13);
const path = z => 4.18 + .23*sin(z*.52);
const pierX = 18;

export function trail(x,z) {
    if (z<0 || z>54) return 0;
    const dx = abs(x-creek(z));
    const side = abs(dx-path(z));
    const cross = max(dx-4.1,abs(z-14),3.46-dx);
    const wear = 1-smoothstep(min(side,cross)+.17*sin(5*x+z),.45,1.34);
    return wear * (1-smoothstep(z,45,54)) * (.71+.048*sin(x*4.1-z*.45)+.048*cos(z*1.41+x));
}

// One continuous height field. Both banks pinch together at the source,
// while the south mouth cuts through the stone embankment into the lake.
export function bank(x,z) {
    const beach = smoothstep(z,edge(x)-1.2,-1.13);
    const channel = smoothstep(abs(x-creek(z)),.67,2.72);
    const rise = smoothstep(z,16,62);
    const roots = .2*sin(x*1.2+z*.4) + .16*cos(z*1.17-x*.26) + .35*sin(x*.48-z*.38);
    const terrace = 1.817 + smoothstep(z,1.16,6) *
        (rise*(3.1+.79*sin(.25*x)) + (1-.93*smoothstep(trail(x,z),0,.62))*roots);
    const bed = lerp(-.42,terrace,lerp(channel,1,smoothstep(z,44,50)));
    return lerp(-.61-.31*max(0,-z-5.2),bed,beach);
}

const bridgeHeight = (dx,z) => 1.87 + (z===0 ? .14 : .58)*max(0,1-(dx/3.36)**2);
const deck = z => 1.87 - 1.03*smoothstep(-z,1.2,9);
const span = z => z<=-14.4 ? 3.12 : 1.22;

function crossings(w) {
    const { box, beam, block, mat, rng } = w;
    const granite = [0xb5aca0,0x9e988d,0x948f85,0xa29f96].map(c=>w.paver(c,1.2,.71));
    const paving = () => granite[Math.floor(rng()*granite.length)];
    const dark = w.bankStone(0x807d70);
    const cap = mat('tile',0x45423e);
    // Break joints between courses, with a narrow coping at the water's edge.
    for (const [a,b] of [[-55,-11.36],[-4.64,55]]) {
        for (let row=0;row<4;row++) {
            for (let x=a;x<b;) {
                let step=.71+.47*rng();
                if (b-x<step+.31) step=b-x;
                box(paving(),x+step/2,1.766-.009*rng(),-.90+.6*row,step,.208,.6);
                x+=step;
            }
        }
        for (let x=a;x<b;x+=.87) {
            const end=min(x+.87,b);
            if (x<pierX+1.22 && end>pierX-1.22) continue;
            box(dark,(x+end)/2,1.692,-1.32,end-x,.48,.24);
        }
    }
    for (const z of [0,14]) {
        const half = z===0 ? 1.2 : 1.09;
        const y = dx=>bridgeHeight(dx,z);
        for (let i=0;i<16;i++) {
            const a=-3.36+.42*i, b=a+.42, x=-8+(a+b)/2;
            const slab=w.bridgeSpan(-8+a,y(a),-8+b,y(b)), h=(y(a)+y(b))/2;
            slab(paving(),-.125,z,.25,2*half);
            const depth=.39+.84*(abs(x+8)/3.36)**4;
            slab(dark,-.19-depth/2,z,depth,2*half-.12);
            block(x,z,.42,half*2,h-.19-depth,h);
        }
        for (const sign of [-1,1]) {
            const v=z+sign*(half-.08);
            for (let i=0;i<=6;i++) {
                const dx=-3.18+1.06*i, x=dx-8;
                const end=i===0||i===6;
                const post=end ? .265 : .16, h=y(dx)+(end?1.01:.83);
                box(granite[1],x,(h+y(dx))*.5-.1,v,post,h-y(dx)+.2,post);
                box(dark,x,h,v,post+.052,.068,post+.052);
                block(x,v,post,post,y(dx)-.1,h+(end ? .189 : .034));
                if(end) {
                    beam(cap,[x,h,v],[x,h+.112,v],.123,.061,8);
                    beam(cap,[x,h+.112,v],[x,h+.189,v],.063,.001,8);
                }
                if(i===6) continue;
                const rail=w.bridgeSpan(x,y(dx),x+1.06,y(dx+1.06));
                for (const height of [.26,.739])
                    rail(granite[0],height,v,.12,.131);
                block(x+.53,v,1.23,.18,y(dx)-.1,h+.07);
            }
        }
    }
}

function jetty(w) {
    const { box, beam, block, mat, rng } = w;
    const timber=mat('wood',0x644538,1.31,1);
    const iron=mat('tile',0x454845);
    const rope=mat('wood',0xbd996b,1,.5);
    const boards=[0xa8805e,0x86664d,0x987353,0xaf8967,0x8e6c50].map((c,i)=>mat('wood',c,.23+i*.033,1.41+i*.37));
    // Filter the join over its projected width instead of leaving tiny gaps
    // between boards that alias into a dashed line at grazing angles.
    for(const board of boards) board.onBeforeCompile=shader=>{
        const varying='varying float plank;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            plank=uv.x;
            vec2 offsetUV=fract(instanceMatrix[3].zz*vec2(1.824,3.539));
            vMapUv+=offsetUV;
            vNormalMapUv+=offsetUV;
            vRoughnessMapUv+=offsetUV;
        `);
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float dist=min(plank,1.-plank);
            float width=.022+.62*fwidth(plank);
            diffuseColor.rgb*=1.-.019*(1.-smoothstep(0.,width,dist))/width;
        `);
    };
    // The same grade drives the boards, stringers, piles and walking surface.
    for(let i=0;i<84;i++) {
        const z=-1.3-.2*i, width=span(z);
        const tilt=Math.atan2(deck(z-.1)-deck(z+.1),.2);
        const y=deck(z);
        box(boards[Math.floor(rng()*boards.length)],pierX,y-.056,z,.2/cos(tilt),.112,width*2,0,PI/2,tilt);
        block(pierX,z,width*2,.2,y-.119,y);
        for(const side of [-1,1]) {
            if(width<2) box(iron,pierX+side*.872,y-.004,z,.022,.011,.022,0,PI/2,tilt);
        }
    }
    for(let i=0;i<14;i++) {
        const z=-1.8-1.2*i, tilt=Math.atan2(deck(z-.6)-deck(z+.6),1.2);
        for (const dx of (i<11?[-.87,.87]:[-2.86,-.87,.87,2.86])) {
            box(timber,pierX+dx,deck(z)-.219,z,.164,.27,1.2/cos(tilt),tilt);
            block(pierX+dx,z,.164,1.2,deck(z)-.353,deck(z));
        }
    }
    for (const side of [-1,1]) {
        let prev;
        for(let i=0;i<=8;i++) {
            const landing=i>=7;
            const z=landing ? (i===7?-14.62:-17.77) : -1.63-2.075*i;
            const x=pierX+side*(landing?2.91:1.104);
            const top=deck(z)+(landing ? .46 : .86);
            const bed=w.soil(x,z)-.22;
            beam(timber,[x,bed,z],[x,top,z],.123,.106,12);
            beam(iron,[x,top-.03,z],[x,top+.018,z],.113,.113,12);
            for (const dh of [.13,.157,.184])
                beam(rope,[x,top-dh,z],[x,top+.025-dh,z],.119,.12,12);
            block(x,z,.21,.21,bed,top);
            if(side<0) {
                const width=landing ? 5.95 : 2.36;
                box(timber,pierX,deck(z)-.318,z,width,.185,.156);
                block(pierX,z,width,.156,deck(z)-.412,deck(z));
            }
            if(!landing) {
                if(prev) {
                    let p=[x,prev[0]-.16,prev[1]];
                    for(let j=1;j<=8;j++) {
                        const t=j/8;
                        const q=[x,lerp(prev[0],top,t)-.16-.81*t*(1-t),lerp(prev[1],z,t)];
                        beam(rope,p,q,.022,.022,6);
                        block(x,(q[2]+p[2])/2,.044,.27,q[1]-.084,q[1]+.084);
                        p=q;
                    }
                }
                prev=[top,z];
            }
        }
    }
}

function walkingSurface(terrain) {
    return (x,z,y=Infinity) => {
        if(z<=-1.2 && z>=-18 && abs(x-pierX)<=span(z) && y>=deck(z)-.1) return deck(z);
        const dx=abs(x+8);
        for (const center of [0,14]) {
            if(dx>3.36 || abs(z-center)>(center===0?1.2:1.09)) continue;
            const top=bridgeHeight(dx,center);
            if(y>=top-.2) return top;
        }
        if(dx>3.36 && abs(x)<55 && abs(z)<=1.2) return 1.87;
        return terrain(x,z);
    };
}

function amenities(w,terrain) {
    const { mat, box, block, lantern } = w;
    const teak=mat('wood',0x926442,.23,1.32);
    const iron=mat('tile',0x373739);
    const foot=mat('stone',0x77695b);
    for (const x of [-28,8.4,24.2,41]) {
        const z=1.94, y=terrain(x,z)+.476;
        for (const side of [-1,1]) {
            const u=x+side*.73;
            box(foot,u,y-.55,z,.21,.42,.57);
            box(iron,u,y-.235,z,.097,.38,.386);
            box(iron,u,y+.11,z+.237,.091,.816,.081,.107);
        }
        for (let i=0;i<4;i++) box(teak,x,y-.038,z-.18+i*.12,.11,.076,1.95,0,PI/2);
        for (let i=0;i<3;i++) box(teak,x,y+.19+.13*i,z+.182+i*.014,.063,.117,1.95,0,PI/2,.107);
        block(x,z,1.96,.58,y-.5,y+.52);
    }
    for(const [x,z,scale] of [[-5.36,3,.74],[-5.3,11.82,.86],[-10.92,16,.95],[-2.02,19.72,.74],
        [-14.26,7.22,.67],[-3.6,30.45,.86],[-18.65,1.83,.76],[15.72,1.91,.82],[19.88,1.95,.81]])
        lantern(x,terrain(x,z)-.022,z,scale);
}

function grove(w,terrain) {
    const { rng, tree } = w;
    const leaves=[0xb42a1e,0xd54321,0xb21e14,0xda6322,0xe59123,0xd49f28,0xb32918];
    const evergreens=[0x35472c,0x646337,0x6e852a,0x688143];
    const pick=a=>a[Math.floor(rng()*a.length)];
    const roots=[];
    function maple(x,z,h,color,detail) {
        roots.push([x,z]);
        tree('maple',x,terrain(x,z)-.09,z,h,color,detail);
    }
    // Alternate the banks, leaving breaks in the crown for patches of sunlight.
    const old = [
        [-2.08,4.45,8.72,0xcd4821],[-5.89,6.47,7.2,0xe29019],[-1.76,8.68,7.82,0xba251a],
        [-10.38,9.17,8.31,0xbe2518],[-13.97,12.41,8.2,0xe55218],[-1.81,12.16,8.79,0xd73818],
        [-5.55,16.93,7.48,0xdf8919],[-11.17,18.63,9.57,0xba2119],[-10.35,4.01,7.37,0xc83318],
        [-14.26,3.21,8.1,0xd52f18],[-14.13,8.94,8.55,0xce8e23],[-14.28,16.93,8.25,0xc9421c],
        [-2.37,16.45,8.44,0x9b1816],[-6.14,22.11,8.57,0xbd211b],[-2.39,22.39,8.65,0xea7c18],
        [1.46,3.65,9.39,0xc92916],[6.31,3.3,7.32,0xe0591e],[11.36,2.52,8.28,0xcc311d],
        [14.71,3.63,8.75,0xe79929],[21.68,3.04,9.54,0xbc1715],[25.84,4.48,8.01,0xcd5322]
    ];
    old.forEach(([x,z,h,tint],i)=>maple(x,z,h,tint,i<6?2:1));
    for (let i=-55;i<55;i+=3.7) {
        const x=i+rng()*1.75, z=-1.69-rng()*.96;
        if(abs(x)<6.3 || abs(x-pierX)<3.5 || abs(x+8)<3.67) continue;
        maple(x,z,5.2+3*rng(),pick(leaves),abs(x)<26?1:0);
    }
    for (let iz=1;iz<50;iz+=3.58) for(let ix=-55;ix<55;ix+=3.58) {
        const x=ix+.32+rng()*3, z=iz+1.83+rng()*3;
        const dx=abs(x-creek(z));
        if(dx<2.46 || trail(x,z)>.05 || abs(x+8)<5.6&&abs(z-14)<2.2) continue;
        if(roots.some(([a,b])=>(a-x)**2+(b-z)**2<8.46)) continue;
        const cedar=dx>7.6 && rng()<.33;
        const tint=cedar?0x375332:rng()<.21?pick(evergreens):pick(leaves);
        const detailed=z<26 && dx<9 || z<10 && abs(x)<24;
        const h=(6.64+rng()*4.19)*(cedar?1.42:1);
        if(cedar) tree('cedar',x,terrain(x,z)-.13,z,h,tint,0);
        else maple(x,z,h,tint,detailed?1:0);
    }
    return roots;
}

// A folded blade with a dark basal sheath. Stiffer reeds use the same
// geometry, stretched up where the shallows meet the shoreline.
function sedge() {
    const positions=[], colors=[], indices=[];
    for (let i=0;i<9;i++) {
        const a=i*2.4, x=sin(a), z=cos(a), h=.48+.17*sin(i*4.3), k=positions.length/3;
        const bend=.094+.026*i;
        for (const [r,y,b,c] of [[.022,-.097,-1,.21],[.022,-.097,1,.18],
            [bend*.56,h*.76,-.71,.74],[bend*.56,h*.76,.81,.58],[bend*1.31,h,0,.72]]) {
            positions.push(r*x+b*z*.021,y,r*z-b*x*.021);
            colors.push(c,c,c*.89);
        }
        indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    return tuft;
}

function understory(w,terrain,roots) {
    const { rng, block } = w;
    const stone=new T.IcosahedronGeometry(1,1);
    const {position, uv}=stone.attributes;
    for(let i=0;i<position.count;i++) {
        const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
        const k=.95+.116*sin(x*4+y*2.32-z)+.07*cos(y*3.2+z*4.7);
        position.setXYZ(i,k*x+y*.21,k*Math.sign(y)*abs(y)**.71,z*k);
        uv.setXY(i,.57*x+y*.18,.58*z-y*.31);
    }
    stone.computeVertexNormals();
    const obj=new T.Object3D(), tint=new T.Color();
    // Keep the creek and the banks in separate batches. Looking across the
    // lake can then reject the entire understory behind the viewer.
    const batches=[];
    function batch(geometry,material,casts=false) {
        const stands=new Map();
        return (x,y,z,rx,ry,sx,sy,sz,hex) => {
            const key=z<0 ? Math.sign(Math.trunc(x/6)) : (x>2 ? 2 : 3);
            if (!stands.has(key)) {
                const stand={geometry,material,casts,matrices:[],colors:[]};
                stands.set(key,stand);
                batches.push(stand);
            }
            const {matrices,colors}=stands.get(key);
            obj.position.set(x,y,z);
            obj.rotation.set(rx,ry,0,'YXZ');
            obj.scale.set(sx,sy,sz);
            obj.updateMatrix();
            obj.matrix.toArray(matrices,matrices.length);
            tint.setHex(hex).multiplyScalar(.5+rng()*.68).toArray(colors,colors.length);
            return obj.matrix;
        };
    }
    const rock=batch(stone,w.bankStone(0xaea897),true);
    const {geo,material}=fern(w);
    const frond=batch(geo,material);
    const tuft=batch(sedge(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
    const bounds=new T.Box3(), vertex=new T.Vector3();
    function cluster(x,z,r) {
        const y=terrain(x,z);
        const h=r*(.43+rng()*.45);
        const matrix=rock(x,y-.1*r,z,rng()*.42,PI*rng(),r,h,r*.92,rng()<.4?0x959c6e:0xb8b1a9);
        // Shallow stones matter at water level. Fit the rotated rock instead
        // of extending a radius-wide obstacle across the narrow stream.
        bounds.makeEmpty();
        for(let i=0;i<position.count;i++)
            bounds.expandByPoint(vertex.fromBufferAttribute(position,i).applyMatrix4(matrix));
        const {min:a,max:b}=bounds;
        block((a.x+b.x)/2,(a.z+b.z)/2,b.x-a.x,b.z-a.z,a.y,b.y);
        for (let j=0;j<3;j++) {
            const a=rng()*PI*2, u=x+r*sin(a), v=z+r*cos(a);
            const level=terrain(u,v);
            if(level<-.28 || abs(v)<1.33 || trail(u,v)>.13) continue;
            const s=.37+rng()*.71;
            tuft(u,level-.017,v,.11,rng()*PI*2,s,s*(level<.1?1.96:1),s,rng()<.49?0x92824e:0x76883c);
        }
    }
    for(let i=0;i<347;i++) {
        const x=-55+rng()*110;
        if(abs(x+8)<1.6 || abs(x-pierX)<1.73) continue;
        cluster(x,edge(x)+rng()*2.17-.67,.25+rng()*.58);
    }
    // Water-worn boulders at the toes of both banks continue under the
    // bridge. Smaller mossy stones and ferns grow in their upper crevices.
    for (const side of [-1,1]) for (let z=1.29;z<42;z+=.5+.36*rng()) {
        const x=creek(z)+side*(1.24+rng()*.38);
        cluster(x,z,.49+rng()*.29);
        if(abs(z-14)<1.27) continue;
        const u=x+side*(.47+rng()*.42), v=z+.31*rng();
        cluster(u,v,.26+rng()*.39);
        const y=terrain(u,v);
        for (let j=0;j<4;j++) {
            const s=.36+.53*rng();
            frond(u,y-.06,v,.19+rng()*.47,-side*1.57+(j-1.5)*.81,s,s,s,0xced47e);
        }
        tuft(x-side*.32,terrain(x-side*.32,z)-.042,z,.15,rng()*PI,.91,1.48,.87,0xa6a558);
    }
    for(const [x,z] of roots) {
        if(abs(x)>32 || z>32) continue;
        for(let k=0;k<2;k++) {
            const a=rng()*PI*2, u=x+cos(a)*.82, v=z+sin(a)*.82;
            if (abs(v)<1.43 || trail(u,v)>.22) continue;
            cluster(u,v,.13+.31*rng());
            const y=terrain(u,v);
            for(let j=0;j<6;j++) {
                const s=.31+rng()*.51;
                frond(u,y-.04,v,-rng()*.41,a+j*2.4,s,s,s,0xb1c992);
            }
        }
    }
    for(const {geometry,material,casts,matrices,colors} of batches) {
        const mesh=new T.InstancedMesh(geometry,material,matrices.length/16);
        mesh.instanceMatrix.array.set(matrices);
        mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3);
        mesh.castShadow=casts;
        mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}

function leafDrifts(w,ground) {
    const { rng }=w;
    const material=new T.MeshLambertMaterial({map:leaf(false),side:T.DoubleSide,alphaTest:.46});
    const litter=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-PI/2),material,12600);
    const obj=new T.Object3D(), tint=new T.Color();
    const colors=[0xb44b28,0xc97c32,0xa7361f,0xd19837,0x883825,0x995125,0x87371f];
    litter.receiveShadow=true;
    let count=0;
    for (let patch=0;patch<360;patch++) {
        const z=2.3+rng()**1.4*34;
        const side=patch%3===0 ? -1 : 1;
        const x=creek(z)+side*(path(z)+(rng()-.5)*2.84);
        for (let i=0;i<35;i++) {
            const u=x+(rng()+rng()-1)*1.16, v=z+(rng()+rng()-1)*2.1;
            const y=ground(u,v), b=.064;
            const dx=(ground(u+b,v)-ground(u-b,v))/(2*b);
            const dz=(ground(u,v+b)-ground(u,v-b))/(2*b);
            if(y<.18 || abs(dx)+abs(dz)>.87) continue;
            obj.position.set(u,y+.006+rng()*.009,v);
            obj.rotation.set(0,rng()*PI*2,0);
            obj.scale.setScalar(.087+rng()*.106);
            obj.updateMatrix();
            const m=obj.matrix.elements;
            m[1]=m[0]*dx+m[2]*dz;
            m[9]=m[8]*dx+m[10]*dz;
            litter.setMatrixAt(count,obj.matrix);
            litter.setColorAt(count++,tint.setHex(colors[Math.floor(rng()*colors.length)]).multiplyScalar(.44+rng()*.78));
        }
    }
    litter.count=count;
    w.scene.add(litter);
}

export function kairo(w,terrain) {
    crossings(w);
    jetty(w);
    amenities(w,terrain);
    const roots=grove(w,terrain);
    understory(w,terrain,roots);
    const ground=walkingSurface(terrain);
    leafDrifts(w,ground);
    w.indoor=(x,y,z)=>z<-5.1 || z>50 || abs(x)>55 || y>terrain(x,z)+10;
    const walk=(x,z,at,fov)=>({eye:[x,ground(x,z)+1.58,z],at,fov});
    return {
        ground,
        pier:walk(pierX,-10.2,[17.24,1.48,-26],49),
        corridor:walk(-3.62,5.2,[-7.13,3.42,14],59)
    };
}
