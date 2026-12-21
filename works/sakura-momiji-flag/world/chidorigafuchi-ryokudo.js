import * as T from 'three';
import { left, crest, height } from './chidorigafuchi-banks.js?v=110';

const {PI,abs,sin,cos,hypot,atan2}=Math;
const path=height(-15)+.06, deck=.78, steps=32, rise=(path-deck)/steps;
const dockZ=27, landing=.04, toe=left(dockZ)-crest(dockZ), run=(toe-landing)/steps;
const verge=z=>crest(z)-.75;
const benches=[-122.5,-67.5,-42.5,-22.5,7.5,32.5,62.5,92.5];

// Both the walking surface and the visible treads use the survey of the
// western escarpment. On the flat ridge u increases away from the moat.
export function promenadeGround(x,z,base) {
    const u=verge(z)-x;
    if (u>=0 && u<=4.669 && z>=-180 && z<=150) return path+(u>4.5 ? .039:0);
    const d=left(z)-x;
    if (abs(z-dockZ)<=1.6 && d>=landing && u<0)
        return deck+rise*Math.min(steps,1+Math.floor((d-landing)/run));
    if (abs(z-dockZ)<=9 && d>=-4.8 && d<=landing) return deck;
    return base;
}

// Half-bond granite slabs. Evaluate the joints in local metres so that
// each course follows the bank without seams at changes of direction.
function paving(w) {
    const mat=w.mat('stone',0xe9e1d7,.54,.54,'chidorigafuchi');
    mat.normalScale.setScalar(.43);
    mat.onBeforeCompile=shader=>{
        shader.uniforms.parkLamp=w.lampMix;
        shader.uniforms.seats={value:benches};
        const vary='varying vec2 station;\n';
        shader.vertexShader=vary+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            station=uv;
        `);
        shader.fragmentShader=vary+`uniform float parkLamp, seats[${benches.length}];\n`+shader.fragmentShader
            .replace('#include <map_fragment>',`
                #include <map_fragment>
                vec2 grid=(station-vec2(.15,0.))/vec2(.7,.35);
                vec2 pixel=max(fwidth(grid),vec2(.0001));
                grid.x+=.5*mod(floor(grid.y),2.);
                vec2 cell=floor(grid);
                float tint=fract(sin(dot(cell,vec2(3.77,8.69)))*3256.7);
                vec2 dist=.5-abs(fract(grid)-.5);
                vec2 joint=1.-smoothstep(vec2(.0),pixel+vec2(.009,.018),dist);
                joint*=vec2(.004,.008)/(pixel+vec2(.005,.01));
                float rim=min(abs(station.x),abs(station.x-4.5));
                float border=smoothstep(.14,.152,rim);
                diffuseColor.rgb*=mix(.45,.88+.23*tint,border)*(1.-max(joint.x,joint.y));
                diffuseColor.rgb*=.72+.28*smoothstep(0.,.8,rim);
                // Contact under the slats and the two pairs of iron feet.
                if(station.x>2.9){
                    float along=10.;
                    for(int i=0;i<${benches.length};i++) along=min(along,abs(station.y-seats[i]));
                    float across=abs(station.x-3.84);
                    vec2 leg=vec2(across-.202,along-.71);
                    diffuseColor.rgb*=1.-.46*exp(-7.*across*across-9.*pow(max(0.,along-.59),2.));
                    diffuseColor.rgb*=1.-.57*exp(-66.*dot(leg,leg));
                }
            `)
            .replace('#include <opaque_fragment>',`
                vec2 pool=vec2(station.x-.39,mod(station.y+30.,14.)-7.);
                float radius=dot(pool,pool);
                float occlusion=1.-.78*exp(-radius*8.);
                vec3 lantern=vec3(1.,.54,.21)*(2.9*exp(-.19*radius)+.52*exp(-.057*radius));
                vec3 bounce=vec3(.37,.143,.12)*(.65+.35*cos(station.y*.92+2.*station.x));
                outgoingLight+=parkLamp*diffuseColor.rgb*(lantern+bounce)*occlusion;
                #include <opaque_fragment>
            `);
    };
    return mat;
}

function plaque(w,x,y,z,yaw,width,title,caption) {
    const sheet=document.createElement('canvas');
    sheet.width=1024;
    sheet.height=288;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#19332f';
    ctx.fillRect(0,0,1024,288);
    ctx.strokeStyle='#c9b37b';
    ctx.lineWidth=4;
    ctx.strokeRect(12,12,1000,264);
    ctx.textAlign='center';
    ctx.fillStyle='#fff5d9';
    ctx.font='bold 116px "Yu Mincho",serif';
    ctx.fillText(title,512,155,928);
    ctx.font='500 51px "Georgia",serif';
    ctx.fillText(caption,512,236);
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    const enamel=new T.MeshStandardMaterial({map,roughness:.46,emissiveMap:map,emissive:0xffd79c});
    w.glow(enamel,0,.34);
    const face=w.mesh(new T.PlaneGeometry(width,width*288/1024),enamel,false);
    face.position.set(x,y,z);
    face.rotation.y=yaw;
}

// Petals collect against the feet of the railing. Their shallow bowl and
// split tip catch the backlight even at the low angle of the walking shot.
function fallenPetals(w) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([
        0,0,-.014, -.008,.001,-.004, -.009,.003,.007, -.004,.002,.012, 0,.002,.009,
        .004,.002,.012, .009,.003,.007, .008,.001,-.004, 0,0,0
    ],3));
    g.setIndex([8,0,1,8,1,2,8,2,3,8,3,4,8,4,5,8,5,6,8,6,7,8,7,0]);
    g.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide});
    mat.onBeforeCompile=s=>{
        s.uniforms.parkLamp=w.lampMix;
        s.fragmentShader='uniform float parkLamp;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
            float dz=mod(p.z+30.,14.)-7.;
            outgoingLight+=parkLamp*diffuseColor.rgb*vec3(.65,.34,.22)*(.21+.79*exp(-.16*dz*dz));
            #include <opaque_fragment>`);
    };
    const scattered=w.ultra?4200:1500;
    const petals=new T.InstancedMesh(g,mat,scattered+(w.ultra?1300:410));
    petals.receiveShadow=true;
    const stamp=new T.Object3D(),color=new T.Color();
    let seed=7562;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    for(let i=0;i<petals.count;i++) {
        const drift=i>=scattered, lawn=drift && i%3===0;
        const z=drift ? -20.6-i%7*2.57+1.39*(rand()+rand()-1)
            : i%5 ? -45+rand()*53 : -179+rand()*308;
        const u=drift ? (lawn ? 4.69+rand()**2*1.72 : 4.49-rand()**2*(.48+.31*cos(z*2)))
            : rand()<.72 ? .06+rand()**2.4*3.5 : 4.44-rand()**2*4.3;
        stamp.position.set(verge(z)-u,(lawn?height(z):path)+.002+rand()*.002,z);
        stamp.rotation.y=rand()*2*PI;
        stamp.scale.setScalar(.7+rand()*.76);
        stamp.updateMatrix();
        petals.setMatrixAt(i,stamp.matrix);
        petals.setColorAt(i,color.setHex(i%4 ? 0xffebef : 0xffc0ce).multiplyScalar(.8+rand()*.26));
    }
    w.scene.add(petals);
}

// A low, uneven skirt beneath the avenue cherries. Build the clipped
// crowns and their outer shoots from the same lobed surface.
function azaleas(w) {
    let seed=847;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const mound=new T.SphereGeometry(1,11,6,0,2*PI,0,1.83);
    const p=mound.attributes.position, shades=[];
    const lobe=(x,z)=>.154*cos(5*x-2*z)*sin(6*z+x);
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
        p.setY(i,y+lobe(x,z));
        const shade=.19+.81*T.MathUtils.smoothstep(y,0,1);
        shades.push(shade,shade,shade);
    }
    mound.computeVertexNormals();
    mound.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    const moss=w.mat('moss',0xffffff,2,1,'tsutsuji');
    moss.vertexColors=true;
    const crowns=[],shoots=[],pose=new T.Object3D(), point=new T.Vector3();
    function bush(u,z,r) {
        const x=verge(z)-u, depth=r*(.92+.46*rand()), h=r*(.58+.24*rand());
        const color=new T.Color().setHSL(.24+.081*rand(),.42+.23*rand(),.19+.10*rand());
        pose.position.set(x,height(z),z);
        pose.scale.set(r,h,depth);
        pose.rotation.set(0,0,0);
        pose.updateMatrix();
        crowns.push([pose.matrix.clone(),color.clone().multiplyScalar(1.8)]);
        w.block(x,z,1.6*r,1.6*depth,height(z),height(z)+h);
        if(abs(z+12)>31 || u>8) return;
        const count=(w.ultra?153:69)*r*depth;
        for(let j=0;j<count;j++){
            // Barycentric roots stay attached even on the faceted shoulders.
            const k=3*Math.floor(rand()*mound.index.count/3), b=rand(), c=(1-b)*rand();
            const root=pose.position.set(0,0,0);
            for(const [i,f] of [1-b-c,b,c].entries())
                root.addScaledVector(point.fromBufferAttribute(p,mound.index.getX(k+i)),f);
            const a=atan2(root.z,root.x),y=root.y;
            root.set(x+r*root.x,height(z)-.005+h*y,z+depth*root.z);
            pose.scale.setScalar(.13+rand()*.085);
            pose.rotation.set(.1+rand()*.68,PI/2-a+.84*(rand()-.5),rand()*1.8-.9,'YXZ');
            pose.updateMatrix();
            const tint=j%53 ? color.clone().multiplyScalar((.59+rand())*(.43+.78*y))
                : new T.Color(0xb84d69);
            shoots.push([pose.matrix.clone(),tint]);
        }
    }
    for(let z=-74;z<45;z+=6.4+rand()*3) {
        for(let i=0;i<5;i++) bush(5.86+rand()*1.08,z+i*.95,.56+.42*rand());
        for(let i=0;i<3;i++) bush(9.4+rand()*1.5,z+i*1.58,.74+.72*rand());
    }
    // Three new leaves unfold from a single point on the crown.
    const twig=new T.BufferGeometry(),vertices=[],indices=[];
    for(let j=0;j<3;j++) {
        const a=j*2.4,y=.095*j;
        const start=vertices.length/3;
        for(const [u,v,h] of [[0,0,0],[.23,.108,.2+y],[.41,0,.33+y],[.23,-.108,.2+y]])
            vertices.push(u*cos(a)-v*sin(a),h,v*cos(a)+u*sin(a));
        for(const i of [0,1,2,2,3,0])indices.push(start+i);
    }
    twig.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    twig.setIndex(indices);
    twig.computeVertexNormals();
    const leaf=new T.MeshLambertMaterial({side:T.DoubleSide});
    for(const [g,mat,batch] of [[mound,moss,crowns],[twig,leaf,shoots]]) {
        const mesh=new T.InstancedMesh(g,mat,batch.length);
        batch.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
        mesh.castShadow=g===mound;
        mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}

// The landing lights are below the tree canopy. Use their actual spacing
// to paint local pools on the planks, stair treads and varnished handrail.
function warmTimber(w,material) {
    material.onBeforeCompile=s=>{
        s.uniforms.parkLamp=w.lampMix;
        s.fragmentShader='uniform float parkLamp;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
            float lampZ=mod(p.z+30.,14.)-7.;
            float glow=.21+.95*exp(-.21*lampZ*lampZ);
            vec2 q=p.xz-vec2(${left(dockZ).toFixed(2)},${dockZ.toFixed(2)});
            if(abs(q.y)<9.2 && q.x>-.25) {
                vec2 pile=vec2(q.x-4.64,mod(q.y+1.47,2.94)-1.47);
                vec2 kiosk=vec2(q.x-2.52,max(0.,abs(q.y+5.65)-1.87));
                float apron=1.-.72*smoothstep(1.,1.96,p.y);
                glow=(.16+2.2*exp(-1.74*dot(pile,pile))+1.42*exp(-.81*dot(kiosk,kiosk))*apron)
                    *smoothstep(.34,.81,p.y);
            } else if(abs(q.y)<1.76 && q.x>-${toe.toFixed(2)}) {
                vec2 rail=vec2(mod(q.x+${(2*run+landing).toFixed(3)},${(4*run).toFixed(3)})-${(2*run).toFixed(3)},1.6-abs(q.y));
                glow=.38+2.12*exp(-3.2*dot(rail,rail));
            }
            outgoingLight+=parkLamp*diffuseColor.rgb*vec3(1.,.61,.34)*glow;
            #include <opaque_fragment>`);
    };
}

export function ryokudo(w) {
    const iron=new T.MeshStandardMaterial({color:0x363e3d,metalness:.48,roughness:.42});
    const brass=new T.MeshStandardMaterial({color:0xc49a57,metalness:.58,roughness:.37});
    const glass=new T.MeshStandardMaterial({color:0xfff3ce,emissive:0xffb760,roughness:.36});
    w.glow(glass,.08,6);
    const cedar=w.mat('wood',0xa98972,1,1,'ryokudo'), timber=w.mat('wood',0x997358,.94,.94,'ryokudo');
    warmTimber(w,cedar);
    warmTimber(w,timber);
    const curb=w.bankStone(0xadaba6,.8,.8), flags=paving(w);
    const at=(d,y,z)=>[left(z)-d,y,z];

    // A continuous rolled edge is shared by the curb, stairs and stringers.
    const strips=new Map();
    function ledge(a,b,y,h,z0,z1,mat,base=verge) {
        if (!strips.has(mat)) strips.set(mat,{pos:[],uv:[],ix:[]});
        const {pos,uv,ix}=strips.get(mat),n=Math.ceil((z1-z0)*2);
        const section=[[a,y-h],[a,y-.014],[a+.014,y],[b-.014,y],[b,y-.014],[b,y-h]];
        for (let i=0;i<=n;i++) {
            const z=z0+(z1-z0)*i/n;
            for (let k=1;k<section.length;k++) {
                const f=pos.length/3,g=f-(section.length-1)*2;
                for (const [d,v] of [section[k-1],section[k]]) {
                    pos.push(base(z)-d,v,z);
                    uv.push(d+(v-y)*(k<3?-1:1),z);
                }
                if (i) ix.push(g,f+1,f,g,g+1,f+1);
            }
        }
        for (const z of [z0,z1]) {
            const f=pos.length/3;
            for (const [d,v] of section) {
                pos.push(base(z)-d,v,z);
                uv.push(d,v);
            }
            for(let i=1;i<section.length-1;i++) {
                if (z===z0) ix.push(f,f+i+1,f+i);
                else ix.push(f,f+i,f+i+1);
            }
        }
    }
    ledge(0,4.5,path,.18,-180,150,flags);
    ledge(4.5,4.669,path+.039,.152,-180,150,curb);
    ledge(-.75,0,path,.18,dockZ-1.6,dockZ+1.6,curb);
    fallenPetals(w);
    azaleas(w);

    // Turned ironwork is built once per profile. The same batches serve both
    // sides of the landing, including the change of grade down to the pier.
    const stamp=new T.Object3D(),parts=[];
    function repeat(geometry,material) {
        const transforms=[];
        w.trackGeometry(geometry);
        parts.push({geometry,material,transforms});
        return (x,y,z,yaw=0,sx=1,sy=1,sz=1)=>{
            stamp.position.set(x,y,z);
            stamp.scale.set(sx,sy,sz);
            stamp.rotation.set(0,yaw,0);
            stamp.updateMatrix();
            transforms.push(stamp.matrix.clone());
        };
    }
    const turned=(material,profile,n=16)=>repeat(
        new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),n),material);
    const post=turned(iron,[[.088,0],[.088,.045],[.068,.055],[.061,.134],[.045,.157],
        [.042,.185],[.042,.902],[.056,.916],[.056,.957],[.062,.965],[0,.967]],12);
    const cap=repeat(w.profileRailGeo(1.9,.124,.091,{segments:2,tile:1.4}),timber);
    const stud=turned(brass,[[.047,.167],[.047,.184],[.042,.19]],12);
    function rail(z0,z1) {
        const count=Math.ceil((z1-z0)/1.95);
        let last;
        for (let i=0;i<=count;i++) {
            const z=z0+(z1-z0)*i/count,x=verge(z)-.09;
            post(x,path,z);
            stud(x,path,z);
            if (last) {
                const [u,v]=last,dx=x-u,dz=z-v,len=hypot(dx,dz);
                cap((x+u)/2,path+.95,(z+v)/2,-atan2(dz,dx),(len+.009)/1.9);
                for (const h of [.27,.598,.903])
                    w.beam(iron,[x,path+h,z],[u,path+h,v],.022,.022,8);
                if (abs(z)<100) for (let j=1;j<=4;j++)
                    w.box(iron,u+dx*j/5,path+.586,v+dz*j/5,.022,.63,.022);
                const blocks=Math.ceil(len/.42);
                for (let j=0;j<blocks;j++) w.block(u+dx*(j+.5)/blocks,v+dz*(j+.5)/blocks,
                    .14+abs(dx)/blocks,.14+abs(dz)/blocks,path-.09,path+1);
            }
            last=[x,z];
        }
    }
    rail(-180,dockZ-1.68);
    rail(dockZ+1.68,150);

    const lampStand=turned(iron,[[.178,0],[.178,.048],[.156,.058],[.142,.082],[.127,.122],
        [.116,.38],[.098,.42],[.085,.45],[.085,.478],[.067,.501],[.056,2.66],
        [.067,2.67],[.067,2.721],[.145,2.797],[.174,2.82],[.174,2.855],[0,2.855]],24);
    const panes=turned(glass,[[.14,2.84],[.212,3.264]],6);
    const roof=turned(iron,[[0,3.254],[.294,3.254],[.291,3.275],[.208,3.286],[.06,3.404],
        [.036,3.416],[.036,3.454],[0,3.469]],6);
    const tip=turned(brass,[[.017,3.43],[.017,3.46],[.048,3.489],[.039,3.531],[0,3.58]],16);
    const bollard=turned(iron,[[.104,0],[.104,.04],[.081,.058],[.078,.17],[.064,.2],
        [.06,.679],[.078,.692],[.078,.72],[.064,.734],[.075,.77],[.07,.809],[.043,.838],[0,.851]]);
    // Small cones of light in the air around the enamelled lamps. Offset
    // towards the eye just enough to clear the depth of the six glass panes.
    const halo=new T.ShaderMaterial({
        uniforms:{lamps:w.lampMix},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`
            varying vec2 local;
            void main(){
                vec4 eye=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
                local=uv*2.-1.;
                eye.xy+=position.xy;
                eye.z+=.23;
                gl_Position=projectionMatrix*eye;
            }`,
        fragmentShader:`
            uniform float lamps;
            varying vec2 local;
            void main(){
                float r=dot(local,local);
                float glow=(.34*exp(-r*28.)+.084*exp(-r*5.))*lamps*lamps;
                gl_FragColor=vec4(1.,.53,.21,glow);
            }`
    });
    const aureole=new T.InstancedMesh(new T.PlaneGeometry(3.8,3.8),halo,24);
    aureole.renderOrder=4;
    w.scene.add(aureole);
    for (let i=0;i<aureole.count;i++) {
        const z=-177+14*i,x=verge(z)-.39;
        aureole.setMatrixAt(i,new T.Matrix4().makeTranslation(x,path+3.05,z));
        for (const place of [lampStand,panes,roof,tip]) place(x,path,z);
        for (let k=0;k<6;k++) {
            const u=sin(k*PI/3),v=cos(k*PI/3);
            w.beam(iron,[x+.14*u,path+2.837,z+.14*v],[x+.212*u,path+3.26,z+.212*v],.015,.015,8);
        }
        for (const h of [.455,2.696]) w.beam(brass,[x,path+h,z],[x,path+h+.018,z],h<1?.088:.07);
        w.block(x,z,.26,.26,path,path+3.58);
    }
    for (let z=-175;z<=148;z+=5) {
        const x=verge(z)-4.29;
        bollard(x,path,z);
        w.beam(brass,[x,path+.626,z],[x,path+.65,z],.064,.064,14);
        w.block(x,z,.16,.16,path,path+.85);
    }
    const signX=verge(5)-.39;
    w.box(iron,signX,path+2.15,4.89,1.25,.375,.075);
    plaque(w,signX,path+2.15,4.85,PI,1.21,'千鳥ヶ淵緑道','Chidorigafuchi Greenway');
    w.block(signX,4.89,1.25,.08,path+1.96,path+2.34);

    // Bench slats lie along the local tangent. The backs lean just enough
    // to catch the low light coming over the trees.
    const slat=repeat(w.plankGeo(1.83,.097,.044,{segments:2}),timber);
    for (const z of benches) {
        const x=verge(z)-3.84,a=Math.atan((verge(z+1)-verge(z-1))*.5);
        const point=(d,y,l)=>[x-cos(a)*d+sin(a)*l,path+y,z+cos(a)*l+sin(a)*d];
        for (let k=-2;k<=2;k++) slat(...point(.105*k,.427,0),a-PI/2);
        for (let k=0;k<4;k++) w.box(cedar,...point(.24+.017*k,.536+.102*k,0),.046,.094,1.83,0,a,.162);
        for (const l of [-.71,.71]) {
            for(const s of [-1,1]) {
                w.beam(iron,point(s*.202,0,l),point(s*.17,.417,l),.031);
                w.box(iron,...point(s*.202,.018,l),.136,.036,.084,0,a);
            }
            w.beam(iron,point(-.224,.38,l),point(.24,.38,l),.03);
            w.beam(iron,point(.26,.356,l),point(.345,.871,l),.031);
            w.beam(iron,point(-.193,.643,l),point(.285,.643,l),.025);
            w.beam(iron,point(-.177,.391,l),point(-.191,.641,l),.025);
        }
        for (const l of [-.65,0,.65]) {
            const [u,,v]=point(0,0,l);
            w.block(u,v,.72,.69,path,path+.9);
        }
    }

    // Transverse deck boards; gently vary the grain phase between planks.
    const plank=Array.from({length:4},(_,seed)=>repeat(w.plankGeo(4.8+landing,.174,.091,
        {seed,segments:2,tile:1.68}),timber));
    for (let i=0;i<100;i++) {
        const z=dockZ-9+(i+.5)*.18;
        plank[(i*7+Math.floor(i/5))%4](...at(-2.38,deck-.0455,z));
        for (const d of [-4.64,-.32]) w.box(iron,...at(d,deck,z),.014,.003,.014);
    }
    for (const d of [-4.64,-2.38,-.32]) ledge(d-.111,d+.111,deck-.09,.26,dockZ-9,dockZ+9,cedar,left);
    const postZ=i=>dockZ+(i-3)*2.94;
    for (let i=0;i<=6;i++) {
        const z=postZ(i);
        for (const d of [-4.64,-.32]) {
            if (i===3 && d>-.5) continue;
            w.beam(cedar,at(d,-.98,z),at(d,deck+.35,z),.138,.138,16);
            w.beam(iron,at(d,deck+.29,z),at(d,deck+.38,z),.146,.146,16);
            w.beam(iron,at(d,.014,z),at(d,.138,z),.142,.142,16);
            if (d<-4 || i%2===0) {
                w.beam(glass,at(d,deck+.38,z),at(d,deck+.45,z),.096,.096,12);
                w.beam(iron,at(d,deck+.45,z),at(d,deck+.48,z),.12,.11,12);
            }
            w.block(left(z)-d,z,.29,.29,-.1,deck+.48);
        }
        w.box(cedar,...at(-2.38,.22,z),4.74,.21,.212);
    }
    // The tread elevations follow the straight grade. The last 75 cm are
    // a level arrival platform between the two ends of the greenway rail.
    for (let i=0;i<steps;i++) {
        const d=landing+i*run,y=deck+(i+1)*rise;
        ledge(d,d+run,y,.24,dockZ-1.6,dockZ+1.6,cedar,left);
        w.box(brass,...at(d+.038,y+.001,dockZ),.024,.003,3.08);
    }
    for (const z of [dockZ-1.6,dockZ+1.6]) {
        for (let i=0;i<=steps;i+=4) {
            const d=landing+i*run,y=deck+i*rise;
            w.beam(iron,at(d,y-.17,z),at(d,y+.98,z),.041);
            w.beam(glass,at(d,y+.235,z),at(d,y+.319,z),.055,.055,8);
            w.beam(iron,at(d,y+.319,z),at(d,y+.346,z),.07,.057,8);
            if(i<steps) w.block(left(z)-d-2*run,z,4*run,.084,y-.17,y+4*rise+1.02);
        }
        w.block(crest(z)-.42,z,.84,.084,path-.12,path+1);
        for (const h of [-.174,.48,.95]) {
            const mat=h===.95?cedar:iron;
            w.beam(mat,at(landing,deck+h,z),at(toe,path+h,z),h<0?.111:.046);
            w.beam(mat,at(toe,path+h,z),at(toe+.84,path+h,z+Math.sign(z-dockZ)*.08),.046);
        }
    }

    // Small timber ticket kiosk with a copper hipped roof and paper panes.
    const z=dockZ-5.65,x=left(z)+1.71;
    w.box(cedar,x,deck+.51,z,1.91,1.02,4.18);
    const paper=w.mat('paper',0xffe5c6);
    paper.emissive.setHex(0xffab58);
    w.glow(paper,0,.98);
    w.box(paper,x,deck+1.51,z,1.82,1.04,4.07);
    for (const s of [-1,1]) {
        for (let i=-4;i<=4;i++) {
            const a=i%2?.035:.084;
            w.box(cedar,x+.954*s,deck+1.066,z+i*.51,a,2.124,a);
        }
        for (const y of [deck+.97,deck+1.76,deck+2.03]) {
            w.box(cedar,x+s*.948,y,z,.13,.081,4.25);
            w.box(cedar,x,y,z+s*2.06,1.92,.081,.13);
        }
    }
    w.box(cedar,x,deck+2.12,z,2.67,.12,4.83);
    const hip=new T.CylinderGeometry(.1,1,.67,4,1,false,PI/4);
    const roofMesh=w.mesh(hip,new T.MeshStandardMaterial({color:0x365751,metalness:.46,roughness:.49}));
    roofMesh.position.set(x,deck+2.495,z);
    roofMesh.scale.set(2.01,1,3.59);
    const orange=new T.MeshStandardMaterial({color:0xf24c1d,roughness:.69});
    const ring=w.mesh(new T.TorusGeometry(.275,.077,12,48),orange);
    ring.position.set(x,deck+.69,z+2.21);
    const band=w.trackGeometry(new T.TorusGeometry(.275,.08,12,7,.32));
    for (let k=0;k<4;k++) {
        const strap=w.mesh(band,paper);
        strap.position.copy(ring.position);
        strap.rotation.z=k*.5*PI+.625;
    }
    w.box(iron,x,deck+.97,z+2.16,.078,.05,.29);
    w.box(iron,x+1.057,deck+1.741,z,.145,.638,2.27);
    plaque(w,x+1.133,deck+1.741,z,PI/2,2.18,'ボート乗り場','Chidorigafuchi Boat Pier');
    w.block(x,z,2.23,4.27,deck,deck+2.1);
    w.block(x,z,2.84,5.08,deck+2.06,deck+2.84);

    for (const [mat,{pos,uv,ix}] of strips) {
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geo.setIndex(ix);
        geo.computeVertexNormals();
        w.mesh(geo,mat);
    }
    for (const {geometry,material,transforms} of parts) {
        const mesh=new T.InstancedMesh(geometry,material,transforms.length);
        transforms.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
        mesh.castShadow=mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}
