import * as T from 'three';
import { MeshData, limb, roundedLimb } from './flora.js?v=110';
import { loadBin, loadSurfaceTexture, sceneAssetUrl } from './glb-assets.js?v=110';

const url=file=>sceneAssetUrl('10_arashiyama',file);
const {sin,cos,abs,min,max,floor,hypot}=Math;

const {smoothstep}=T.MathUtils;

export function hillsides(w,extent) {
    const {rng,soil}=w;
    w.foliageAtlas.anisotropy=w.anisotropy;
    // forest() registered this shared material before the scene was built.
    // Avoid reinstalling agedBark's shader after the micro-detail pass.
    const patina=w.mat('bark',0x99816e,1,1.23);
    patina.normalMap=w.texture('bark-n',1.04,1.75);
    patina.map=w.texture('bark',1.04,1.75,true);
    w.enhanceMicroDetail(patina,{tile:.36,normal:.22,roughness:.62,contrast:.31,range:14});
    for(let i=0;i<42;i++) {
        const x=-9.83-.52*(i%6),z=-4+1.49*floor(i/6);
        w.tree('maple',x,soil(x,z)-.39,z,1.01+1.47*sin(19*i)**2,
            [0x71822e,0xc84113,0x94671a,0x5f7226][i%4],0);
    }
    const root=w.mat('bark',0x62412c,1,2);
    for(let i=0;i<6;i++) {
        const a=-10.1,b=-6+2.36*i+sin(i*4);
        for(let j=-2;j<=2;j++) {
            let prev=[a,soil(a,b)+.35,b];
            for(let k=1;k<=6;k++) {
                const x=a+k*.239,z=b+j*k*.104+.093*sin(i+j+k*2);
                const next=[x,soil(x,z)+.023,z];
                w.beam(root,prev,next,.027*(7-k),.027*(6.32-k),16);
                prev=next;
            }
        }
    }
    // Folded, seven-lobed leaves rest on the actual sampled grade.
    const p=[];
    for(let i=0;i<14;i++) {
        const a=i*.391-2.74,b=a+.391,r=i%2?.92:.38,t=i%2?.38:.92;
        p.push(0,.12,0,r*sin(a),0,r*cos(a),t*sin(b),0,t*cos(b));
    }
    const litter=new T.BufferGeometry();
    litter.setAttribute('position',new T.Float32BufferAttribute(p,3));
    litter.computeVertexNormals();
    const leaves=new T.InstancedMesh(litter,new T.MeshLambertMaterial({side:T.DoubleSide}),2900);
    const item=new T.Object3D(),up=new T.Vector3(0,1,0),normal=new T.Vector3();
    const tint=new T.Color();
    for(let i=0;i<leaves.count;i++) {
        const x=-8.54-3.91*((i*.754877666)%1),z=-4.3+12*((i*.569840296)%1);
        item.position.set(x,soil(x,z)+.019,z);
        normal.set(soil(x-.06,z)-soil(x+.06,z),.12,soil(x,z-.06)-soil(x,z+.06));
        item.quaternion.setFromUnitVectors(up,normal.normalize());
        item.rotateY(i*4.24);
        item.scale.setScalar(.042+.062*sin(i*91)**2);
        item.updateMatrix();
        leaves.setMatrixAt(i,item.matrix);
        leaves.setColorAt(i,tint.setHex([0xba2810,0xffaf24,0xb5490e,0xf65810,0xd79022][i%5]));
    }
    leaves.receiveShadow=true;
    w.scene.add(leaves);
    // Screen the cut face above the tea-house, keeping the veranda clear.
    for(let i=0;i<34;i++) {
        const x=6+.8*(i%8),z=-12+2.4*floor(i/8);
        w.tree(i%4?'maple':'cedar',x,soil(x,z)-.69,z,5+3*sin(i)**2,
            [0x324729,0xa23b0a,0xc58319,0x972505][i%4],0);
    }
    for(let i=0;i<24;i++) {
        const x=-10.1-2.3*(i%4),z=-6+2.36*floor(i/4)+sin(i);
        w.tree(i%5?'maple':'cedar',x,soil(x,z)-.26,z,5.6+3.4*cos(i)**2,
            [0xb62c0c,0xf29618,0x832215,0xb35b1b][i%4],i%4===0?1:0);
    }

    const maple=[0x993d14,0x934218,0xc97828,0x961f0e,0x8c451f,0xb86621,0xc28c1c,0xda972d,0x801510,0xb43318];
    const green=[0x30432b,0x37442b,0x384329,0x303a2f,0x526136];
    for(let j=-23;j<275;j+=3.52) for(let i=-250;i<250;i+=3.52) {
        const x=i+3.42*rng(),z=j+3.42*rng(),r=hypot(x,z);
        if(r>150) continue;
        if(x>12 && x<23 && z>-12 && z<-1) continue;
        const y=soil(x,z), edge=extent(x,z);
        if(y<3.16+1.9*rng()+1.8*sin(z*.35+.08*x) || edge<2.92 ||
            (abs(x+2)<11 && abs(z-1.5)<8.5) || (x>-.49*(-z)-4 && x<-.49*z+1.5 && z<0 && z>-39)) continue;
        const grove=.24*cos(x*.097+z*.056)+.17*sin(.101*z-.08*x)+.13*sin(.24*x+.14*z);
        const cedar=rng()+grove<.43;
        const colors=cedar?green:maple;
        const swatch=colors[floor(rng()*colors.length)];
        let h=(8.15+6.51*rng())*(cedar?1.23:1);
        // Keep the wind-scoured edge of the spur low. Its lee, sheltered
        // by the ridge to the west, still supports mature maples and cedars.
        if(z<0 && z>-102 && x>-.26*(-z)-7 && x<27) {
            h=min(h,max(0,40-y+.56*z+.025*x*x+104*smoothstep(abs(x),9.5,19.3)));
            if(h<2.6) continue;
        }
        if(z>0 && z<66 && x>-9 && x<22 && edge<8) {
            h=min(h,(edge-1.3)*(cedar?2.37:1.53));
        }
        if(edge<19 || (z<70 && z>-210 && y<31)) {
            w.tree(cedar?'cedar':'maple',x,y-.11,z,h,swatch,edge<5.2 && z>0?1:0);
        } else if(r<148) w.tree(cedar?'cedar':'maple',x,y-.11,z,h,swatch,0);
    }
    const toes=new MeshData();
    for(let z=-18;z<71;z+=4.55) {
        const x=19.8+.77*rng();
        if(abs(z)<3.1 || z<0 && z>-13) continue;
        const y=soil(x,z),h=6.6+rng()*2.3;
        const close=abs(z-17)<13;
        w.tree('maple',x,y-.09,z,h,maple[floor(rng()*maple.length)],close?2:1);
        if(!close) continue;
        toes.ground=y;
        // The roots sweep downhill over the real cut face and turn back
        // into it. Deterministic turns leave the canopy seed unchanged.
        for(let i=0;i<5;i++) {
            const angle=z+i*2.4,length=.58+.46*sin(i*31+z)**2;
            const foot=[];
            for(let j=0;j<=5;j++) {
                const t=j/5,a=angle+.22*sin(t*4.3+i);
                const u=x+length*t*cos(a),v=z+length*t*sin(a);
                foot.push(new T.Vector3(u,soil(u,v)+.39*(1-t)**5-.09*t*t,v));
            }
            roundedLimb(toes,foot,[.073,.091,.075,.048,.035,.012],14);
        }
    }
    w.mesh(toes.geometry(),patina);
    // Low understorey shelters the stone foot of the hillside. Keep the
    // stream of random choices separate from the established upper trees.
    for(let i=0;i<139;i++) {
        const x=15.16+rng()*5.8, z=-19+88*rng();
        if(z<0 && z>-12 || abs(z)<2.58 || (z>-.8 && z<7 && x<18)) continue;
        const c=i%7===0 ? 0xb14615 : [0x526f29,0x455e23,0x697037,0x748139][i%4];
        w.tree('maple',x,soil(x,z)-.23,z,1.2+2.5*rng(),c,0);
    }
    for(let i=0;i<52;i++) {
        const x=10.25+4.96*rng(),z=-2.96-rng()*22;
        if(x>12 && z>-12) continue;
        const c=i%7===0?0xa5340a:0x516428;
        w.tree('maple',x,soil(x,z)-.26,z,1.1+rng()*2.47,c,0);
    }
    // On the steep face below the lookout the wind prunes the trees.
    // Vary their height with exposure and the distance to the crest.
    for(let i=0;i<835;i++) {
        const x=-57+67*rng(),z=-4.21-19*rng(),y=soil(x,z);
        if(y<2.51 || (x>6 && z>-21) || (x< -41 && rng()<.64)) continue;
        const limit=40.7-y+.57*z+.025*x*x;
        const h=min(limit,2.24+rng()*6.1);
        if(h<1.27) continue;
        const cedar=rng()<.41;
        const tint=cedar ? green[i%green.length] : maple[i%maple.length];
        w.tree(cedar?'cedar':'maple',x,y-.14,z,h,tint,0);
    }
}
// Fixed-point columns from the frozen Geometry Nodes instance clouds.
async function readClouds(w) {
    const packed=await loadBin(url('autumn.bin'),w);
    const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes=await new Response(stream).arrayBuffer();
    w.signal.throwIfAborted();
    let offset=0;
    function read(scales) {
        const n=new DataView(bytes).getUint32(offset,true);
        offset+=4;
        return scales.map(s=>{
            const a=new Int16Array(bytes,offset,n);
            offset+=2*n;
            return Float32Array.from(a,value=>value/s);
        });
    }
    const trees=read([40,30,80,4096,4096,4096,1000,1000,1000,1,255]);
    const leaves=read([4000,4000,700,30000,30000,30000,30000,30000,50000,50000,50000,1,1000,1000,1000]);
    const limbs=read([4000,4000,700,4000,4000,700,300000,300000]);
    return {trees,leaves,limbs,forms:new Float32Array(bytes,offset)};
}

const palette=[
    [.026,.056,.027],[.062,.083,.031],[.134,.121,.042],[.435,.204,.041],
    [.376,.092,.036],[.471,.071,.025],[.308,.031,.025],[.61,.321,.046]
];

// The eight atlas cells are rendered from the actual compound sprays.
// View-aligned distant trees, crossed crowns and solid boles near the bank.
function woodland(w,atlas,trees) {
    const [xs,ds,ys,sx,sy,sz,rx,ry,rz,kind,light]=trees;
    const mat=new T.ShaderMaterial({
        uniforms:{atlas:{value:atlas},sun:w.sunColor,haze:w.sky.horizon,night:w.hozuNight,
            dusk:w.duskMix,key:w.sunDir,power:w.sunPower},
        side:T.DoubleSide,
        vertexShader:`
            uniform vec3 sun,haze,key;
            uniform float night,power,dusk;
            attribute float species;
            varying vec2 st;
            varying vec3 tint,mist;
            void main(){
                vec3 p=instanceMatrix[3].xyz;
                vec3 eye=cameraPosition-p;
                float d=length(eye);
                vec3 across=normalize(vec3(eye.z,0.,-eye.x)+vec3(.00001,0.,0.));
                vec3 local=mat3(instanceMatrix)*position;
                vec3 world=p+local;
                if (d>19.) {
                    // Tilt the crown towards an overhead observer as well.
                    vec3 up=normalize(cross(normalize(eye),across));
                    world=p+across*position.x*length(instanceMatrix[0].xyz)*1.08+
                        vec3(0.,6.5,0.)*length(instanceMatrix[1].xyz)+up*(position.y-6.5)*length(instanceMatrix[1].xyz);
                }
                st=(vec2(mod(species,4.),1.-floor(species*.25))+uv)*vec2(.25,.5);
                float fog=1.-exp(-max(d-110.,0.)*.0016);
                mist=haze*mix(fog*mix(.21,.79,smoothstep(125.,525.,d)),1.-exp(-d*d*.00000082),smoothstep(310.,650.,d));
                // Round the crown towards the key, keeping skylight in the hollows.
                float side=dot(across,key)*(uv.x-.5);
                float rim=smoothstep(.23,1.,uv.y+side*.56);
                float deep=smoothstep(.2,1.,night);
                vec3 light=vec3(.62,.71,.8)*(1.-.65*night)+sun*power*(.45+1.01*rim);
                // The east wall catches the last light above the shaded narrows.
                float openSlope=smoothstep(-26.,42.,p.x+.41*p.y);
                float ember=dusk*(.24+.76*openSlope)*(.17+rim*rim);
                vec3 crown=instanceColor*(light+vec3(1.27,.94,.18)*ember);
                // Waxy cuticles reflect blue skylight even on scarlet foliage.
                float glint=.34+.66*rim;
                float density=dot(instanceColor,vec3(.45,.48,.07));
                crown+=deep*vec3(.045,.109,.31)*(.14+density)*glint;
                tint=crown*(1.-fog);
                mist+=deep*vec3(.004,.008,.021)*(1.-fog);
                gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            varying vec2 st;
            varying vec3 tint,mist;
            void main(){
                vec4 tree=texture2D(atlas,st,-.68);
                if(tree.a<.41) discard;
                gl_FragColor=vec4(tint*tree.r*tree.r*(.65+.88*tree.r)+mist,1.);
            }`
    });
    const tiles=new Map(),pivot=new T.Object3D(),color=new T.Color();
    for(let i=0;i<xs.length;i++) {
        const x=xs[i],z=-ds[i],y=ys[i];
        const key=floor(x/90)+','+floor(z/90);
        if(!tiles.has(key)) tiles.set(key,[]);
        tiles.get(key).push(i);
        if(hypot(x,z)<400) w.block(x,z,.36*sx[i],.36*sy[i],y-.46,y+6*sz[i]);
    }
    const groups=[];
    const trunk=new T.CylinderGeometry(.055,.205,7,5,1,true).translate(0,2.85,0);
    const bark=new T.MeshBasicMaterial({color:0x36241c});
    for(const ids of tiles.values()) {
        // Keep the tallest crown in each stand before any understory.
        // Prefix draws can then thin overlapped lower tiers from the air.
        const tops=new Map(),lower=[];
        for(const id of ids) {
            const cell=floor(xs[id]/7)+','+floor(ds[id]/7);
            const other=tops.get(cell);
            if(other===undefined) tops.set(cell,id);
            else if(ys[id]+sz[id]*12>ys[other]+sz[other]*12) {
                lower.push(other);
                tops.set(cell,id);
            } else lower.push(id);
        }
        ids.splice(0,ids.length,...tops.values(),...lower);
        const geo=new T.PlaneGeometry(12,15).translate(0,6.5,0);
        const tex=new T.InstancedBufferAttribute(Float32Array.from(ids,i=>kind[i]),1);
        geo.setAttribute('species',tex);
        const crowns=new T.InstancedMesh(geo,mat,ids.length);
        const bases=new T.InstancedMesh(trunk,bark,ids.length);
        ids.forEach((i,j)=>{
            pivot.position.set(xs[i],ys[i]-.24,-ds[i]);
            pivot.scale.set(sx[i],sz[i],sy[i]);
            pivot.rotation.set(rx[i],rz[i],-ry[i],'YXZ');
            pivot.updateMatrix();
            crowns.setMatrixAt(j,pivot.matrix);
            bases.setMatrixAt(j,pivot.matrix);
            const key=kind[i];
            color.setRGB(...palette[key]);
            const fill=xs[i]<0 && ds[i]<205 ? .68 : 1;
            const keyLight=(.31+1.13*light[i]**2.1)*fill*(ds[i]<55?1.36:1);
            color.multiplyScalar(keyLight*(.55+.94*w.rng()));
            color.g*=.65+.39*w.rng();
            color.b*=.49;
            crowns.setColorAt(j,color);
        });
        crowns.renderOrder=2;
        crowns.computeBoundingBox();
        const bounds=crowns.boundingBox.expandByScalar(6);
        w.scene.add(crowns,bases);
        groups.push({crowns,bases,bounds,count:ids.length,lower:lower.length});
    }
    return groups;
}

// Keep the six individual leaf shapes. Sample along each of seven raised
// lobes, retaining the deep sinuses, folded tips and the shared petiole.
function blade(forms,i,compact=false,stem=compact) {
    const coords=[],indices=[],ribs=[];
    function vertex(k,rib) {
        const j=(296*i+k)*3;
        coords.push(forms[j],forms[j+2],-forms[j+1]);
        ribs.push(rib);
        return ribs.length-1;
    }
    vertex(0,1);
    if(stem) {
        // Carry a narrow stalk to the origin of each opposite leaf pair.
        coords.push(-.012,0,.27,.012,0,.27,0,.01,-.04);
        ribs.push(1,1,1);
        indices.push(1,2,3);
    }
    for(let l=0;l<7;l++) {
        const k=9+41*l;
        if(compact) {
            const a=vertex(l+1,0),b=vertex(l+2,0),m=vertex(k+19,1);
            const left=vertex(k+20,0),right=vertex(k+21,0),tip=vertex(k+40,0);
            indices.push(0,a,left,0,left,m,m,left,tip,m,tip,right,m,right,0,0,right,b);
            continue;
        }
        // Each lobe has a raised socket, thirteen alternating edge pairs
        // around a midrib, then the terminal point. Keep the serrations.
        let a=vertex(l+1,0),m=vertex(k,1),b=vertex(l+2,0);
        indices.push(0,a,m,0,m,b);
        for(let j=1;j<=39;j+=3) {
            const mid=vertex(k+j,1),left=vertex(k+j+1,0),right=vertex(k+j+2,0);
            indices.push(a,left,m,m,left,mid,m,mid,right,m,right,b);
            a=left;
            m=mid;
            b=right;
        }
        const tip=vertex(k+40,0);
        indices.push(a,tip,m,m,tip,b);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    g.setAttribute('rib',new T.Float32BufferAttribute(ribs,1));
    g.setIndex(indices);
    if(stem) g.translate(0,0,-.27);
    g.computeVertexNormals();
    return g;
}

function scarlet(w,{leaves,forms,limbs}) {
    const [x,d,y,qx,qy,qz,qw,size,r,g,b,form,phase,rate,amp]=leaves;
    const mat=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{time:w.clock,sun:w.sunColor,key:w.sunDir,night:w.hozuNight,
            power:w.sunPower,dusk:w.duskMix},
        vertexShader:`
            uniform float time,night,power,dusk;
            uniform vec3 sun,key;
            attribute vec3 wave;
            attribute float rib;
            varying vec3 tint;
            varying float vein;
            varying vec2 leafXY;
            varying float ribLight;
            void main(){
                vec3 p=position;
                leafXY=p.xz;
                float bend=wave.z*sin(time*wave.y+wave.x);
                p.y+=p.z*bend;
                vec3 center=instanceMatrix[3].xyz;
                vec3 eye=normalize(cameraPosition-center);
                vec3 n=normalize(mat3(instanceMatrix)*(normal-vec3(0.,0.,bend*normal.y)));
                float s=dot(faceforward(n,-eye,n),key);
                float back=smoothstep(.05,.95,dot(-eye,key));
                float gaps=.5+.5*sin(7.*center.x+3.*center.y+5.*center.z);
                float light=mix(.55,1.27,gaps)*mix(.87,1.,smoothstep(-1.6,-.3,center.x));
                vec3 pigment=instanceColor*vec3(1.,1.52,.66);
                // Transmitted sunlight warms the thin lobes more than the ribs.
                float thickness=.88+.12*cos(p.z*18.+center.x*6.)-.17*abs(p.x);
                float thin=(.36+.64*max(-s,0.))*(.54+.93*back)*(1.-.52*rib)/thickness;
                ribLight=light*power*max(.02,s)*.05;
                vec3 beam=vec3(1.18*max(s,0.))+vec3(1.87,1.19,.54)*thin;
                beam+=dusk*vec3(.37,1.33,.22)*thin;
                vec3 fill=vec3(.63,.72,.83)*(1.-.76*night);
                tint=(pigment*(fill+sun*power*beam)+vec3(.025,.004,.001)*(1.-night))*light;
                float rim=1.-abs(dot(n,eye));
                tint+=smoothstep(.2,1.,night)*vec3(.007,.016,.052)*light*(.39+.66*rim+.44*thin);
                // Grazing moonlight catches the folded lobes over the left
                // bank. Leave the thicker midrib and sheltered faces dark.
                float lip=smoothstep(.24,.92,rim)*(.42+.58*back)*(1.-.63*rib);
                float west=1.-smoothstep(-1.2,.4,center.x);
                tint+=vec3(.026,.055,.108)*light*lip*west*smoothstep(.2,1.,night);
                vein=rib;
                gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            varying vec3 tint;
            varying float vein;
            varying vec2 leafXY;
            varying float ribLight;
            void main(){
                // On the folded blade the rib is a raised edge. Perturb the
                // transmitted light across its two slopes and taper veinlets.
                float span=max(.001,fwidth(vein));
                float ridge=smoothstep(.91-span*.45,1.,vein);
                float slope=clamp((dFdx(vein)-dFdy(vein))/span,-1.,1.);
                float trace=length(leafXY)*79.-vein*2.9;
                float twig=max(0.,cos(trace))*(1.-smoothstep(.45,2.8,fwidth(trace)));
                vec3 fibre=vec3(.055,.013,.002)*(ridge+.27*twig);
                gl_FragColor=vec4(tint*(1.+slope*ridge*ribLight)+fibre,1.);
            }`
    });
    const obj=new T.Object3D(),color=new T.Color();
    const group=new T.Group();
    for(let k=0;k<6;k++) {
        const count=form.reduce((n,id)=>n+(id===k),0);
        const geo=blade(forms,k,!w.ultra),mesh=new T.InstancedMesh(geo,mat,count);
        const wave=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
        geo.setAttribute('wave',wave);
        for(let i=0,j=0;i<x.length;i++) if(form[i]===k) {
            obj.position.set(x[i],y[i],-d[i]);
            obj.quaternion.set(qx[i],qz[i],-qy[i],qw[i]).normalize();
            obj.scale.setScalar(size[i]);
            obj.updateMatrix();
            mesh.setMatrixAt(j,obj.matrix);
            wave.setXYZ(j,phase[i],rate[i]*24,amp[i]);
            mesh.setColorAt(j++,color.setRGB(r[i],g[i],b[i]));
        }
        group.add(mesh);
    }
    w.scene.add(group);
    cliffMaple(w,limbs,forms,mat);
}

// The frozen sprays grow east over the water. Their bases lie along several
// tiers, from a low trailing limb up to the sunlit edge of the crown.
function cliffMaple(w,limbs,forms,material) {
    const [ax,ad,ay,bx,bd,by,ra,rb]=limbs;
    const point=(x,y,z)=>new T.Vector3(x,y,z);
    const bark=new MeshData();
    const ground=bark.ground=w.soil(-4.14,-4.34);
    const root=point(-4.14,ground,-4.34);
    const offset=(p,a,r,h)=>point(p.x+r*cos(a),p.y+h,p.z+r*sin(a));
    let seed=41791;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const bole=[root.clone().setY(ground-.85),root,point(-4.38,ground+.93,-4.63),
        point(-4.24,37.71,-4.94),point(-3.92,38.69,-4.85),point(-4.01,39.48,-4.56),
        point(-4.27,40.13,-4.43),point(-4.53,41.19,-4.65),point(-4.36,41.86,-4.94),
        point(-4.48,42.85,-5.06),point(-4.21,43.62,-5.34)];
    const widths=[.71,.65,.47,.39,.35,.29,.25,.202,.16,.105,.061];
    roundedLimb(bark,bole,widths,28);
    for(let j=1;j<bole.length;j++) {
        const a=bole[j-1],b=bole[j],r=widths[j];
        w.block((a.x+b.x)/2,(a.z+b.z)/2,2*r,2*r,a.y,b.y);
    }
    // Buttresses follow the actual triangulated cliff, then disappear into it.
    for(let i=0;i<9;i++) {
        const angle=i*2.4+.31*random(),span=1.3+.96*random();
        const path=[bole[2]];
        for(let j=1;j<=7;j++) {
            const p=offset(root,angle+.12*sin(j+i),span*j/7,0);
            p.y=w.soil(p.x,p.z)+.23*(1-j/6)-(j===7?.31:0);
            path.push(p);
        }
        roundedLimb(bark,path,[.24,.25,.2,.15,.104,.078,.044,.015],16);
    }
    const bend=(a,b,side,rise)=>point((a.x+b.x)*.5+(b.z-a.z)*side,
        (a.y+b.y)*.5+rise,(a.z+b.z)*.5-(b.x-a.x)*side);
    const east=point(-3.45,40.12,-4.19),lip=point(-2.84,40.73,-4.07);
    const low=point(-3.32,39.55,-5.16),outer=point(-3.59,40.48,-5.69);
    roundedLimb(bark,[bole[4],point(-3.66,39.12,-5.01),low],[.185,.141,.104],22);
    roundedLimb(bark,[bole[5],point(-3.74,39.87,-4.48),east,lip],[.17,.139,.109,.074],22);
    roundedLimb(bark,[bole[6],point(-3.98,40.56,-5.09),outer],[.141,.106,.082],20);

    // grove.py encodes 363 segments per spray. Distribute the forks along
    // each parent arc, then turn the new growth into the measured tangents.
    const stride=363,spurs=[];
    function scaffold(start,shoulder,end,ids) {
        const path=[start,point(...shoulder),point(...end)];
        const curve=new T.CatmullRomCurve3(path);
        const radius=ra[ids.at(-1)*stride];
        roundedLimb(bark,path,[.061,.042,radius*1.22],16);
        ids.forEach((id,j)=>{
            const i=id*stride,tip=point(ax[i],ay[i],-ad[i]);
            const axis=point(bx[i],by[i],-bd[i]).sub(tip).normalize();
            const fork=curve.getPoint(.41+.59*j/(ids.length-1));
            spurs.push(fork);
            const length=fork.distanceTo(tip);
            const neck=tip.clone().addScaledVector(axis,-min(.14,.27*length));
            const elbow=bend(fork,neck,.24*random()-.12,(random()-.38)*.19*length);
            const r=ra[i];
            roundedLimb(bark,[fork,elbow,neck,tip],[1.36*r,1.18*r,1.03*r,r],12);
        });
    }
    scaffold(east,[-3.12,41.08,-4.51],[-2.43,41.62,-4.19],[25,29,24,27,4,1]);
    scaffold(lip,[-2.56,41.33,-3.84],[-2.03,41.57,-3.37],[7,0,6,8,3]);
    scaffold(lip,[-2.33,41.03,-3.25],[-1.59,41.56,-2.67],[26,28,2,5,23]);
    scaffold(east,[-2.74,40.39,-4.21],[-1.68,41.18,-2.83],[9,11,13,12,10,15]);
    scaffold(low,[-2.83,40.08,-4.43],[-1.93,40.65,-3.16],[17,19,14,16,18]);
    scaffold(low,[-3.19,40.29,-4.86],[-2.86,40.98,-4.74],[39,22,21,20]);
    scaffold(outer,[-3.64,41.07,-6.03],[-3.12,41.58,-5.52],[34,31,32,30,33]);
    scaffold(bole[4],[-3.74,39.68,-5.61],[-3.04,40.72,-5.45],[38,36,35,37]);

    // Preserve continuous rings along the exported wood, including the
    // tiny petioles. Ignore only sub-millimetre quantization at shared knots.
    for(let i=0;i<ax.length;) {
        const path=[point(ax[i],ay[i],-ad[i])],radii=[ra[i]];
        do {
            path.push(point(bx[i],by[i],-bd[i]));
            radii.push(rb[i++]);
        } while(i<ax.length && abs(ra[i]-rb[i-1])<.00001 &&
            hypot(ax[i]-bx[i-1],ay[i]-by[i-1],ad[i]-bd[i-1])<.002);
        const sides=radii[0]>.013?16:radii[0]>.007?12:8;
        limb(bark,path,radii,w.ultra?sides:6);
    }

    // Broad, low tables towards the ravine, shorter upright forks towards
    // the shelter. Each carries secondary branches and paired leaf shoots.
    const limbsOut=[
        [5,-6.88,41.74,-4.95],[6,-5.96,42.23,-2.97],[6,-5.52,41.85,-6.68],
        [7,-4.17,42.47,-2.79],[7,-3.71,42.86,-6.92],[8,-6.51,43.46,-5.74],
        [8,-2.61,43.26,-4.02],[9,-5.68,44.13,-3.42],[9,-3.11,44.05,-5.88],
        [10,-4.84,44.73,-5.68],[10,-4.04,44.41,-4.38],
        [5,-2.91,40.55,-3.24],[6,-2.59,41.84,-3.51],[7,-2.63,42.58,-4.61]
    ];
    const shoots=5,twigs=7,pairs=6;
    const laterals=6;
    const tiles=new Map(),obj=new T.Object3D(),tint=new T.Color();
    function spray(base,angle,lift) {
        const end=offset(base,angle,.36+.27*random(),lift);
        const mid=bend(base,end,random()*.28-.14,.074);
        limb(bark,[base,mid,end],[.009,.006,.0019],10);
        const gold=random()<.17;
        for(let j=0;j<twigs;j++) {
            const a=angle+(j%2?1:-1)*(.46+random())*(1-.09*j);
            const p=j<3?base.clone().lerp(mid,.28+.24*j):mid.clone().lerp(end,(j-2)/4);
            const q=offset(p,a,.24+.23*random(),.27*random()-.11+.47*lift);
            const elbow=bend(p,q,.12,.05);
            limb(bark,[p,elbow,q],[.0038,.0024,.0007],8);
            for(let k=1;k<=pairs;k++) {
                const t=k/pairs;
                if(t<.5) obj.position.lerpVectors(p,elbow,t*2);
                else obj.position.lerpVectors(elbow,q,t*2-1);
                for(const side of [-1,1]) {
                    const size=.078+.046*random();
                    obj.scale.set(size*(.83+.25*random()),size,size);
                    obj.rotation.set(.82*random()-.58,-a-Math.PI/2+side*(1.29-.64*t+.35*random()),
                        side*(random()-.5)*1.77,'YXZ');
                    obj.updateMatrix();
                    const {x,y,z}=obj.position;
                    const key=[x,y,z].map(a=>floor(a/1.32)).join('/');
                    if(!tiles.has(key)) tiles.set(key,{matrices:[],colours:[],wind:[]});
                    const tile=tiles.get(key);
                    tile.matrices.push(...obj.matrix.elements);
                    tint.setRGB(.21+.22*random(),gold?.066+.1*random():.004+.022*random(),.009);
                    tint.multiplyScalar(.63+.31*t+.14*(end.y-42));
                    tile.colours.push(tint.r,tint.g,tint.b);
                    tile.wind.push(random()*6.28,2.6+2.9*random(),.065+.094*random());
                }
            }
        }
    }
    for(const [i,x,y,z] of limbsOut) {
        const start=bole[i],tip=point(x,y,z);
        const angle=Math.atan2(z-start.z,x-start.x);
        const m=bend(start,tip,random()*.44-.22,.27);
        const path=[start,bend(start,m,.13,-.07),m,bend(m,tip,-.11,.09),tip];
        const r=min(.136,widths[i]*.69);
        roundedLimb(bark,path,[r,.86*r,.68*r,.49*r,.026],18);
        const arc=new T.CatmullRomCurve3(path);
        for(let k=0;k<laterals;k++) {
            const p=arc.getPoint((k+2)/(laterals+1));
            const a=angle+(k%2?1:-1)*(1.61-.23*k+.39*random());
            const q=offset(p,a,.52+.57*random(),.69*random()-.21);
            const knots=[p,bend(p,q,.22,.16),q];
            roundedLimb(bark,knots,[.031,.021,.007],12);
            const branch=new T.CatmullRomCurve3(knots);
            for(let j=0;j<shoots;j++) {
                const b=a+(j%2?1:-1)*(1.46-.27*j+.47*random());
                spray(branch.getPoint((j+1)/shoots),b,.54*random()-.27);
            }
        }
    }
    // Short leafy spurs break up the exposed side of the river-facing limbs.
    for(const fork of spurs) spray(fork,.4+1.8*random(),.46*random()-.23);
    w.mesh(bark.geometry(),w.mat('bark',0x99816e,1,1.23));

    // Cull small groups independently. The closest point of the group's
    // bounds and its largest leaf set a conservative projected size in px.
    const fine=blade(forms,2,false,true),coarse=blade(forms,2,true);
    const clusters=[];
    for(const {matrices,colours,wind} of tiles.values()) {
        const wave=new T.InstancedBufferAttribute(Float32Array.from(wind),3);
        const make=base=>{
            const geo=w.trackGeometry(new T.BufferGeometry());
            for(const [name,attr] of Object.entries(base.attributes)) geo.setAttribute(name,attr);
            geo.setIndex(base.index);
            return geo.setAttribute('wave',wave);
        };
        const low=make(coarse),high=make(fine);
        const mesh=new T.InstancedMesh(high,material,wind.length/3);
        mesh.instanceMatrix.array.set(matrices);
        mesh.instanceColor=new T.InstancedBufferAttribute(Float32Array.from(colours),3);
        mesh.computeBoundingBox();
        mesh.boundingBox.expandByScalar(.025);
        mesh.boundingSphere=mesh.boundingBox.getBoundingSphere(new T.Sphere());
        w.scene.add(mesh);
        clusters.push({mesh,low,high});
    }
    w.hozuLeaves=(camera,frustum)=>{
        const focal=540*camera.projectionMatrix.elements[5];
        for(const {mesh,low,high} of clusters) {
            mesh.visible=frustum.intersectsBox(mesh.boundingBox);
            if(!mesh.visible) continue;
            const nearest=mesh.boundingBox.distanceToPoint(camera.position);
            mesh.geometry=w.ultra && nearest*24<.143*focal ? high:low;
        }
    };
}

function valleyMist(w) {
    const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{noiseMap:w.sky.noiseMap,haze:w.sky.horizon,time:w.clock,night:w.hozuNight,dusk:w.duskMix},
        vertexShader:`
            varying vec2 st;
            varying float fade;
            void main(){
                st=uv;
                vec4 world=instanceMatrix*vec4(position,1.);
                fade=smoothstep(50.,180.,distance(cameraPosition,world.xyz));
                fade*=1.-.4*smoothstep(68.,154.,cameraPosition.y);
                gl_Position=projectionMatrix*viewMatrix*world;
            }`,
        fragmentShader:`
            uniform sampler2D noiseMap;
            uniform vec3 haze;
            uniform float time,night,dusk;
            varying vec2 st;
            varying float fade;
            void main(){
                float n=texture2D(noiseMap,st*.6+vec2(.0018*time,0.)).r;
                float edge=max(0.,1.-4.*dot(st-.5,st-.5));
                float strength=.075+.041*dusk-.045*night;
                gl_FragColor=vec4(haze,strength*edge*edge*fade*n);
            }`
    });
    const fog=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,12);
    const pivot=new T.Object3D();
    for(let j=0;j<12;j++) {
        pivot.position.set(93*sin(j*2.4),22+9*(j%5),-183-26*j);
        pivot.scale.set(230,65,1);
        pivot.updateMatrix();
        fog.setMatrixAt(j,pivot.matrix);
    }
    w.scene.add(fog);
}


export function autumn(w,rocks,loaded) {
    const atlas=loadSurfaceTexture(url('grove.webp'),w,{anisotropy:4});
    let groups=[];
    valleyMist(w);
    w.load(Promise.all([readClouds(w),loaded]).then(([data])=>{
        w.signal.throwIfAborted();
        // Continue the canopy on slopes outside the 43 mm camera cone.
        const rows=data.trees.map(a=>Array.from(a));
        const spacing=w.ultra ? 3.8 : 5.6;
        for(let d=-830;d<850;d+=spacing) for(let x=-550;x<550;x+=spacing) {
            const u=x+4*w.rng(),v=d+4*w.rng(),y=w.soil(u,-v);
            if(v<24 && hypot(u,v)<143) continue;
            if(v<0 && w.inTown(u,-v)) continue;
            if(v>510 && abs(u)>455 || y>252) continue;
            if(y<1.9 || (v>53 && v<510 && abs(u)<v*.49+16 && y<53+.08*v)) continue;
            if(v>=24 && v<86 && abs(u)<.44*v && y>26-.2*v) continue;
            const scale=(.73+.65*w.rng())*min(1.27,.44+.086*y);
            const k=floor(8*w.rng());
            const row=[u,v,y-.58,scale,scale,scale,0,0,w.rng()*6.28,k,.28+.59*w.rng()];
            row.forEach((n,i)=>rows[i].push(n));
        }
        groups=woodland(w,atlas,rows);
        scarlet(w,data);
    }));
    const f=new T.Frustum(),vp=new T.Matrix4();
    w.scene.onBeforeRender=(renderer,scene,camera)=>{
        f.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        const eye=camera.position,reflection=eye.y<0;
        w.hozuLeaves?.(camera,f);
        // Leave full, welded silhouettes within walking range. The distant
        // flyover and the mirrored camera only need the coarse shape.
        const {variants,low,rings}=w.chert;
        for(let i=0;i<rings.length;i++) {
            const rocks=rings[i],k=rocks.userData.variant ?? i;
            if(!rocks.boundingBox) rocks.computeBoundingBox();
            const close=!reflection && rocks.boundingBox.distanceToPoint(eye)<28;
            rocks.geometry=close ? variants[k] : low[k];
        }
        for(const tile of w.approach) tile.visible=f.intersectsBox(tile.geometry.boundingBox);
        for(const {crowns,bases,bounds,count,lower} of groups) {
            const d=bounds.distanceToPoint(eye);
            const thinning=smoothstep(eye.y,78,157)*smoothstep(d,113,405);
            crowns.count=count-floor(lower*thinning*.87);
            crowns.visible=f.intersectsBox(bounds) && (!reflection || bounds.distanceToPoint(eye)<270);
            bases.visible=crowns.visible && !reflection && bounds.distanceToPoint(eye)<46;
        }
        for(const rock of rocks) {
            const lod=rock.userData.level;
            rock.visible=(!reflection || (lod===2 && eye.y>-15)) && f.intersectsBox(rock.boundingBox);
            if(rock.visible && lod===0)
                rock.visible=rock.boundingBox.distanceToPoint(eye)<145;
        }
    };
}
