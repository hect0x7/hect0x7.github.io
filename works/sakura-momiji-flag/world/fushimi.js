import * as T from 'three';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js?v=110';
import { noren } from './spring-houses.js?v=110';
import { district, flowerBatch } from './spring-walks.js?v=110';
import { floweringSpur } from './cherry-avenue.js?v=110';
import { boats, willows, dressBoat, chochin } from './jikkokubune.js?v=110';
import { jetty, petals, retainingWall } from './spring-water.js?v=110';
import { koiPond, toroNagashi } from './life.js?v=110';
import { loadBin, loadGlb, loadSurfaceTexture, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=110';

const asset=file=>sceneAssetUrl('03_fushimi_boat',file);
// Convert the master in metres to the shared tour's world units.
const S=1.65, Z=4.1;
// Keep the bridge and brewery on the same track along the east bank.
const eastBank=5.38;
const views=[
    {eye:[.6331*S,.9094*S,Z+8.1044*S],at:[1.4447*S,1.898*S,Z-11.8956*S],
        fov:32.27,fly:true,portraitYaw:.16,portraitLift:17},
    {eye:[eastBank,8.05,-9.73],at:[-.51,3.68,-16.42],fov:65,portraitLift:19,fly:true},
    {eye:[eastBank,3.45,18.2],at:[10.9,5.4,8.5],fov:60,fly:true},
    {eye:[22,37,48],at:[0,3,-15],fov:55,fly:true}
];

function canal(w,sterns) {
    // One unbroken depth-writing plane runs inside both stone courses.
    const plane=new T.PlaneGeometry(10.35*S,780,4,32).rotateX(-Math.PI/2);
    const water=w.mirror(plane,0,0,Z+8*S,true,null,'hyotan');
    w.canalSurface=water;
    // The imported canal has open water between the retaining walls.
    // Give the shallow margins a dark bed below the fish, clear of the hulls.
    w.mesh(new T.PlaneGeometry(21,780).rotateX(-Math.PI/2),
        new T.MeshLambertMaterial({color:0x29473d}),false,true).position.set(0,-.74,Z+8*S);
    const mat=water.material;
    mat.transparent=true;
    Object.assign(mat.uniforms,{sterns:{value:sterns},duskMix:w.duskMix,
        nightMix:w.nightMix,lampMix:w.lampMix});
    mat.fragmentShader=`
        uniform sampler2D reflection,surface;
        uniform float time,sunPower,duskMix,nightMix,lampMix;
        uniform vec3 horizon,sunColor,sunDir;
        uniform vec2 sterns[${sterns.length}];
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 st=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 p=worldPos.xz;
            vec2 q=p-sterns[0];
            for(int i=1;i<${sterns.length};i++){
                vec2 next=p-sterns[i];
                if(abs(next.y)<abs(q.y)) q=next;
            }
            float d=length(cameraPosition-worldPos);
            float eye=abs(cameraPosition.y)/d;
            float fresnel=pow(1.-min(eye,1.),4.);
            vec2 uv=p*vec2(.041,.23);
            vec2 flow=vec2(.012,-.032)*time;
            float a=texture2D(surface,uv+flow,-.6).r-.5;
            float b=texture2D(surface,uv.yx*1.97-flow,-.5).r-.5;
            float c=texture2D(surface,uv*vec2(.29,.43)-flow*.55).r-.5;
            float side=abs(q.x+.066*q.y);
            float phase=side-.26*q.y;
            float wake=sin(14.*phase-time*3.+a*3.)*exp(-abs(phase-2.)*1.55)
                *smoothstep(-2.,1.,q.y)*(1.-smoothstep(2.,15.,q.y));
            // Short capillary waves ride on the canal swell and the two diverging wakes.
            float fine=texture2D(surface,p*vec2(1.56,1.17)+flow*2.2+.13*vec2(a,b),-.45).r-.5;
            float ripple=sin(22.*p.y+3.*p.x-time*3.4+6.*c+4.*a);
            vec2 slope=vec2(a*.53-b*.39+.13*fine,a+.58*b+.55*c+.23*wake+.12*ripple+.18*fine);
            float edge=smoothstep(0.,.03,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
            vec2 offset=slope*vec2(.012,.079)*edge*(1.-smoothstep(16.,60.,d)*.87);
            // Stay inside the padded reflection scissor even on the steepest crests.
            offset=clamp(offset,vec2(-.018),vec2(.018));
            vec3 light=texture2D(reflection,st+offset).rgb;
            float bank=smoothstep(6.5,8.45,abs(p.x));
            vec3 jade=vec3(.021,.076,.052)*(.36+1.25*horizon.g);
            vec3 bed=mix(jade,vec3(.112,.056,.029),duskMix);
            bed=mix(bed,vec3(.007,.019,.071),nightMix*nightMix);
            // Retain warm reflections from the moving lanterns in the
            // mirror. Short displaced taps break them up across the ripples.
            vec3 glimmer=vec3(0.);
            if(lampMix>0.) {
                vec2 vertical=vec2(.0008*b,.008+.01*abs(a))*edge;
                vec3 sheen=texture2D(reflection,st+clamp(offset+vertical,-.018,.018)).rgb+
                    texture2D(reflection,st+clamp(offset-vertical,-.018,.018)).rgb;
                glimmer=.19*sheen*smoothstep(.42,1.4,sheen.r-sheen.b);
            }
            float warm=smoothstep(.22,.97,light.r-light.b);
            light*=mix(vec3(1.),vec3(.52,.66,.91),nightMix*nightMix*(1.-warm));
            vec3 color=mix(bed,light,.18+.58*fresnel+.10*duskMix);
            color+=lampMix*glimmer*(.38+.62*fresnel);
            // Sky highlights on wind-tilted facets. Leave the lee of the bank dark.
            vec3 ray=normalize(cameraPosition-worldPos);
            vec3 n=normalize(vec3(.31*slope.x,1.,.36*slope.y));
            vec3 bounce=reflect(-ray,n);
            float sun=pow(max(dot(bounce,sunDir),0.),148.);
            float flash=smoothstep(.17,.39,fine+.30*slope.y);
            float streak=flash*flash*smoothstep(.03,.64,ripple+.54*wake);
            float detail=1.-smoothstep(12.,54.,d);
            color+=sunColor*sunPower*(.54*sun+streak*(.54+2.5*fresnel)*detail)*(1.-bank);
            color+=duskMix*vec3(.125,.053,.019)*(.24+.76*fresnel)*(1.-bank);
            color*=1.-.34*bank;
            float shadow=1.-smoothstep(1.58,2.7,side);
            color*=1.-.55*shadow*smoothstep(-14.,-10.,q.y)*(1.-smoothstep(0.,1.4,q.y));
            color*=1.02+.31*a+.18*b+.22*c+.12*wake;
            float clarity=.46*smoothstep(2.8,5.7,abs(p.x))*smoothstep(.1,.57,eye)
                *(1.-smoothstep(10.,29.,d));
            gl_FragColor=vec4(mix(color,horizon,smoothstep(135.,240.,d)),1.-clarity);
        }`;
}

// Lift the overhanging sprays with their supporting branches over the footway.
function clearApproach(x,z) {
    return z-3.25*(1-T.MathUtils.smoothstep(Math.abs(z-spans[1]),1,9))*
        (1-T.MathUtils.smoothstep(x,-8,-4));
}
function prune(x,y,z) {
    return 3.6*T.MathUtils.smoothstep(y,2,5)*T.MathUtils.smoothstep(x,-11,-6)*(1-T.MathUtils.smoothstep(x,0,4))*
        (1-T.MathUtils.smoothstep(Math.abs(z-spans[1]),2.4,8));
}

function garden(w) {
    const map=loadSurfaceTexture(asset('spurs.webp'),w,{srgb:true});
    const range=w.ultra?6.1:3.85;
    // The survey records each spray at its centre along +Y. Root both
    // detail levels at the same stem, with blossoms opening along local +Z.
    const rooted=new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(0,-.5,0);
    map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
    const foliage=new T.MeshBasicMaterial({map,alphaTest:.31,side:T.DoubleSide});
    foliage.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{time:w.clock,sunDir:w.sunDir,sunColor:w.sunColor,
            sunPower:w.sunPower,duskMix:w.duskMix,washMix:w.washMix});
        shader.vertexShader=`uniform float time,sunPower,duskMix,washMix;
            uniform vec3 sunDir,sunColor; varying vec3 scatter;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
            vec3 transformed=position;
            vec3 origin=instanceMatrix[3].xyz;
            float rim=pow(max(0.,dot(normalize(origin-cameraPosition),sunDir)),3.);
            float sky=smoothstep(3.,12.,origin.y);
            vec3 daylight=mix(vec3(.68,.78,.93),sunColor,.65)*(.36+.45*sunPower);
            float pool=.71+.21*cos(.68*origin.z+.46*origin.x)+.08*sin(1.76*origin.z);
            float uplight=pool*(1.-.67*sky);
            // These cards have baked petal occlusion but receive no engine
            // lights. Separate the pink crown from willow and understorey.
            #ifdef SPUR_RANGE
                vec3 bloom=vec3(.18,.20,.33)+uplight*vec3(.94,.46,.29);
                scatter=mix(daylight+duskMix*vec3(.13,.07,.055),bloom,washMix);
                scatter*=1.11+.22*sky+.37*rim;
            #else
                vec3 leaf=vec3(.11,.17,.27)+uplight*vec3(.71,.41,.12);
                scatter=mix(daylight,leaf,washMix)*(.97+.17*sky);
            #endif
            float wind=sin(time*1.38+origin.z*.71+origin.x)+.37*sin(time*2.1+origin.x);
            #ifdef SPUR_RANGE
                transformed.x+=wind*.019*position.z;
            #else
                transformed.x+=wind*(uv.y<.25?.25*(.5-position.y):.019*(position.y+.5));
            #endif
        `).replace('#include <project_vertex>',`
            #include <project_vertex>
            #ifdef SPUR_RANGE
                vec3 center=origin+.5*instanceMatrix[2].xyz;
                if(distance(cameraPosition,center)<SPUR_RANGE) gl_Position=vec4(2.,2.,2.,1.);
            #endif
        `);
        shader.fragmentShader='varying vec3 scatter;\n'+shader.fragmentShader.replace(
            '#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=scatter;');
    };
    const blossom=foliage.clone();
    blossom.defines={SPUR_RANGE:range};
    blossom.onBeforeCompile=foliage.onBeforeCompile;
    w.glbResources.add(foliage);
    w.glbResources.add(blossom);
    w.load(loadBin(asset('garden.bin'),w).then(bytes=>{
        // 14 binary16 values per placement: family, variant, centre, three scaled axes.
        if (bytes.byteLength%28) throw Error('Invalid Fushimi plant placements');
        const data=Float32Array.from(new Uint16Array(bytes),T.DataUtils.fromHalfFloat);
        const groups=Array.from({length:9},()=>[]);
        for(let i=0;i<data.length;i+=14) groups[2*data[i]+data[i+1]].push(i);
        const matrix=new T.Matrix4(), pigment=new T.Color();
        const axis=i=>new T.Vector3(data[i],data[i+2],-data[i+1]).multiplyScalar(S);
        groups.forEach((indices,k)=>{
            const row=k>>1, raft=row===4;
            let geo, material=foliage;
            if (raft) {
                geo=new T.CircleGeometry(1,5).rotateX(-Math.PI/2);
                material=new T.MeshLambertMaterial({side:T.DoubleSide});
                material.onBeforeCompile=shader=>{
                    shader.uniforms.time=w.clock;
                    shader.vertexShader='uniform float time;\n'+shader.vertexShader.replace(
                        '#include <begin_vertex>',`vec3 transformed=position;
                        float phase=time*.8+instanceMatrix[3].z*2.;
                        transformed+=vec3(1.3*sin(phase),.16*cos(phase),1.7*sin(phase*.76));`);
                };
            } else {
                geo=new T.BufferGeometry();
                const u=(k%2)*.5, v=.75-row*.25;
                geo.setAttribute('position',new T.Float32BufferAttribute([
                    -.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0,
                    0,-.5,.5, 0,-.5,-.5, 0,.5,-.5, 0,.5,.5],3));
                geo.setAttribute('uv',new T.Float32BufferAttribute([
                    u,v,u+.25,v,u+.25,v+.25,u,v+.25,
                    u+.25,v,u+.5,v,u+.5,v+.25,u+.25,v+.25],2));
                geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
            }
            if(row===0) {
                geo.rotateX(Math.PI/2).translate(0,0,.5);
                material=blossom;
            }
            const mesh=new T.InstancedMesh(geo,material,indices.length);
            indices.sort((a,b)=>data[a+3]-data[b+3]);
            indices.forEach((i,j)=>{
                const x=data[i+2], z=Z-S*data[i+3], y=data[i+4];
                if(raft) {
                    matrix.makeRotationY(w.rng()*6.28).scale(new T.Vector3(.012,.02,.018).multiplyScalar(.75+w.rng()*.68));
                    matrix.setPosition(x*S,.009,z);
                    pigment.setHex(j%3?0xffdce1:0xfff6f1);
                } else {
                    matrix.makeBasis(axis(i+5),axis(i+11),axis(i+8).negate());
                    matrix.setPosition(x*S,y*S+prune(x*S,y*S,z),clearApproach(x*S,z));
                    if(row===0) matrix.multiply(rooted);
                    const sky=T.MathUtils.smoothstep(y,1,8);
                    pigment.setScalar((.72+.5*w.rng())*(row===0?.82+.37*sky:.7+sky*.43));
                }
                mesh.setMatrixAt(j,matrix);
                mesh.setColorAt(j,pigment);
            });
            mesh.renderOrder=raft?0:1;
            mesh.castShadow=row<2;
            mesh.receiveShadow=raft;
            if(raft) w.scene.add(mesh);
            else flowerBatch(w,mesh);
            if(row===0) floweringSpur(w,mesh,k,range);
        });
    }));
}

const level=x=>S*(x>0?1.046:.786);
const spans=[-92,-18.4,57,121], half=8.44, reach=9.68, width=3.52;
const landings=[[1,32],[-1,-43]];
// The broad crown leaves room for the outboard corner of the canopy.
// Both springings meet their own towpath, even on the lower cherry bank.
function deck(x) {
    const u=Math.min(1,Math.abs(x)/reach);
    return 5.14-(5.14-level(x))*u**2.45;
}

// Sweep a single crowned section over the deck. The moulding stays plumb
// at the posts. The longitudinal coordinate measures distance along the arch.
function curvedTimber(w,depth,height,crown,seed,hero) {
    const steps=hero?160:64, tile=.61;
    const section=w.profileRailGeo(1,depth,height,{tile,crown,seed,segments:hero?4:2,
        bevel:Math.min(.008,height*.095)});
    const {position:p,normal:n,uv}=section.attributes;
    // Take a complete ring away from the rolled ends, including the UV seam.
    const ring=[];
    for(let i=0;i<p.count;i++) if(p.getX(i)<0 && !n.getX(i)) ring.push(i);
    const positions=[],normals=[],st=[],indices=[];
    let arc=0;
    for(let j=0;j<=steps;j++) {
        const x=reach*(j/steps*2-1), y=deck(x);
        const slope=-Math.sign(x)*(5.14-level(x))*2.45/reach*(Math.abs(x)/reach)**1.45;
        if(j) arc+=Math.hypot(2*reach/steps,y-deck(x-2*reach/steps));
        ring.forEach((v,i)=>{
            const a=positions.length/3,b=a-ring.length;
            positions.push(x,y+p.getY(v),p.getZ(v));
            const nx=-slope*n.getY(v),norm=Math.hypot(nx,1);
            normals.push(nx/norm,n.getY(v)/norm,n.getZ(v)/norm);
            st.push(uv.getX(v),uv.getY(v)+arc/tile);
            if(i && j) indices.push(b-1,b,a-1,a-1,b,a);
        });
    }
    for(const side of [-1,1]) {
        const first=positions.length/3, x=side*reach;
        positions.push(x,deck(x),0);
        normals.push(side,0,0);
        st.push(.5,.5);
        ring.forEach((v,i)=>{
            positions.push(x,deck(x)+p.getY(v),p.getZ(v));
            normals.push(side,0,0);
            st.push(.5+side*p.getY(v)/tile,.5+p.getZ(v)/tile);
            if(i) indices.push(first,first+i+(side<0?1:0),first+i+(side>0?1:0));
        });
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(st,2));
    g.setIndex(indices);
    return w.trackGeometry(g);
}

function redLacquer(w) {
    const lacquer=w.mat('wood',0xc63718);
    lacquer.roughness=.61;
    lacquer.normalScale.setScalar(.63);
    // Expose a little warm undercoat on the rounded edges of the paint.
    lacquer.onBeforeCompile=shader=>{
        shader.uniforms.lampMix=w.lampMix;
        shader.vertexShader='varying float rimWear;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 facets=normal*normal;
            rimWear=1.-dot(facets,facets);`);
        shader.fragmentShader='uniform float lampMix; varying float rimWear;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            diffuseColor.rgb+=vec3(.16,.105,.039)*rimWear*smoothstep(.16,.39,diffuseColor.r);`)
            .replace('#include <opaque_fragment>',`
            vec3 timber=cameraPosition-vViewPosition*mat3(viewMatrix);
            float post=abs(abs(timber.x)-${reach/2})-${reach/4};
            outgoingLight+=lampMix*diffuseColor.rgb*vec3(1.,.47,.23)*(.26+1.15/(.56+post*post));
            #include <opaque_fragment>`);
    };
    w.enhanceMicroDetail(lacquer,{tile:.39,normal:.11,contrast:.24,range:14});
    return lacquer;
}

// The lantern brackets hang outside the rail, clear of the footway and
// the moving canopy below. Keep the two banks slightly out of phase.
const lampPitch=10.8, eastStart=6.2, westStart=.3;
function canalLights(w,metal) {
    const lights=[],cedar=w.mat('wood',0x774831);
    for(const z of spans) for(const i of [-6,-2,2,6]) {
        const x=i*reach/8,top=deck(x)+1.05;
        for(const side of [-1,1]) {
            const u=z+side*(width/2+.34);
            w.beam(metal,[x,top,z+side*(width/2-.09)],[x,top,u+side*.05],.037);
            lights.push([x,top-.49,u,.94]);
        }
    }
    for(const side of [-1,1]) {
        const y=level(side),x=side*(half+.19),u=side*(half-.46);
        const start=side>0?eastStart:westStart;
        for(let i=-8;i<=1;i++) {
            const z=start+i*lampPitch;
            if(landings.some(([s,v])=>s===side && Math.abs(v-z)<5)) continue;
            w.box(cedar,x,y+1.25,z,.117,2.63,.117);
            w.box(cedar,(x+u)/2,y+2.38,z,.94,.091,.092);
            w.box(metal,x,y+.19,z,.147,.39,.147);
            w.beam(metal,[x,y+1.97,z],[u+.25*side,y+2.37,z],.022);
            w.block(x,z,.17,.17,y,y+2.56);
            lights.push([u,y+1.83,z,1.07]);
        }
    }
    w.scene.add(chochin(w,lights));
}

function taiko(w,stations,metal,gold,lacquer,hero) {
    const rail=w.mat('wood',0x651f14), cypress=w.mat('wood',0xd59c63);
    const oak=w.mat('wood',0x72422b), granite=w.bankStone(0x847a68);
    // Separate the close span from the three distant spans for culling.
    const batches=new Map(), transform=new T.Object3D();
    function place(g,mat,x,y,z,angle=0,stretch=1,tint=1) {
        if(!batches.has(g)) batches.set(g,{mat,poses:[]});
        transform.position.set(x,y,z);
        transform.rotation.set(0,0,angle);
        transform.scale.set(stretch,1,1);
        transform.updateMatrix();
        batches.get(g).poses.push([transform.matrix.clone(),tint]);
    }
    const rails=[
        [oak,-.34,.23,.54,0],[lacquer,-.06,.26,.18,.003],
        [lacquer,.23,.106,.093,.004],[lacquer,.64,.106,.093,.004],
        [lacquer,1,.18,.14,.004],[rail,1.09,.206,.058,.013]
    ].map(([mat,h,d,t,c],i)=>[mat,h,curvedTimber(w,d,t,c,i+1,hero)]);
    const belly=curvedTimber(w,width-.14,.32,0,0,hero);
    const beam=(x,y,z,bevel=.005)=>w.chamferBoxGeo(x,y,z,{bevel,segments:hero?3:2,tile:.64});
    const posts=[.14,.21].map(d=>({
        main:beam(d,1.41,d,.007), shoe:beam(d+.034,.126,d+.034),
        lip:beam(d+.041,.012,d+.041,.002), joint:beam(.105,.064,d+.012,.003)
    }));
    const giboshi=w.giboshiGeo(1.41,hero?48:16);
    const cross=beam(.18,.26,width+.39), end=beam(.19,.27,.071), picket=beam(.052,.93,.063,.004);
    const boards=Array.from({length:hero?6:2},(_,i)=>
        w.plankGeo(width,reach/40-.004,.13,{tile:.74,seed:i,segments:hero?3:2}).rotateY(Math.PI/2));
    for(const z of stations) {
        place(belly,oak,0,-.29,z);
        for(const side of [-1,1]) {
            const u=z+side*(width/2-.09);
            for(const [mat,h,g] of rails) place(g,mat,0,h,u);
        }
        for(let i=-40;i<40;i++) {
            const a=reach*i/40,b=reach*(i+1)/40,x=(a+b)/2,y=deck(x);
            const angle=Math.atan2(deck(b)-deck(a),b-a);
            // Offset the plank centre along the local normal so its top
            // matches the original walking surface even near each abutment.
            place(boards[(i+40)%boards.length],cypress,x+.065*Math.sin(angle),y-.065*Math.cos(angle),
                z,angle,1/Math.cos(angle),.93+.09*Math.sin(14.2*i));
            w.block(x,z,b-a,width,y-.46,y-.01);
            for(const side of [-1,1]) {
                const u=z+side*(width/2-.09);
                w.block(x,u,b-a,.21,y-.58,y+1.12);
                if(i%5) place(picket,lacquer,a,deck(a)+.49,u);
                if(i%2===0) {
                    w.beam(metal,[x,y-.31,u],[x,y-.31,u+side*.124],.053,.053,24);
                    w.beam(gold,[x,y-.31,u+side*.123],[x,y-.31,u+side*.143],.041,.034,28);
                }
            }
        }
        for(let i=-8;i<=8;i++) {
            const x=reach*i/8,y=deck(x),heavy=i%2===0;
            const post=posts[+heavy], size=heavy?.21:.14;
            place(cross,oak,x,y-.33,z);
            for(const side of [-1,1]) {
                const u=z+side*(width/2-.09), tip=z+side*(width/2+.2);
                place(post.main,lacquer,x,y+.49,u);
                place(end,metal,x,y-.33,tip);
                for(const h of [.1,1.17]) {
                    place(post.shoe,metal,x,y+h,u);
                    if(hero) place(post.lip,gold,x,y+h+(h<1?.042:-.042),u);
                }
                if(hero) {
                    w.beam(gold,[x,y-.33,tip],[x,y-.33,tip+side*.05],.036,.028,24);
                    for(const h of [.23,.64]) {
                        place(post.joint,rail,x,y+h,u);
                        w.beam(gold,[x,y+h,u-size/2-.014],[x,y+h,u+size/2+.014],.017,.017,24);
                    }
                }
                if(heavy) {
                    place(giboshi,metal,x,y+1.229,u);
                    w.beam(gold,[x,y+1.284,u],[x,y+1.293,u],.123,.123,32);
                }
            }
        }
        for(const s of [-1,1]) {
            const x=s*7.63;
            for(let j=0;j<5;j++) {
                const breadth=1.01-.063*j, span=width+.31-j*.052;
                if(!hero) {
                    w.box(granite,x,.23+j*.48,z,breadth,.468,span);
                    continue;
                }
                // Stagger the stones so the long side has no through-joint.
                const n=j%2?4:3, pitch=span/n;
                for(let k=0;k<n;k++) {
                    const block=w.bevelBox(breadth,.475,pitch-.006,granite,
                        {bevel:.012,tile:.79,seed:k+5*j+s});
                    block.position.set(x,.23+j*.48,z+pitch*(k+.5-n/2));
                }
            }
            w.block(x,z,1.02,width+.3,-.3,2.45);
            for(const k of [-1,1]) {
                const u=z+k*1.48;
                const brace=hero?w.smoothBeam:w.beam;
                brace(oak,[x,1.9,u],[s*5.14,deck(s*5.14)-.4,u],.23,.19,28);
                brace(oak,[x,2.13,u],[x,deck(x)-.2,u],.22,.19,28);
            }
        }
    }
    for(const [g,{mat,poses}] of batches) {
        const mesh=new T.InstancedMesh(g,mat,poses.length);
        poses.forEach(([matrix,tint],i)=>{
            mesh.setMatrixAt(i,matrix);
            if(mat===cypress) mesh.setColorAt(i,new T.Color().setScalar(tint));
        });
        mesh.castShadow=mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}

// A dense bundle of evergreen sprays. Each bent spray fans out from its
// own stem, with darker needles in the shade and pale young tips.
function cedarBall(w) {
    const positions=[],colors=[],normals=[],indices=[];
    const count=w.ultra?1350:480, axis=new T.Vector3(),tangent=new T.Vector3(),up=new T.Vector3();
    const point=new T.Vector3();
    function vertex(r,x,y,tint) {
        point.copy(axis).multiplyScalar(r).addScaledVector(tangent,x).addScaledVector(up,y);
        positions.push(point.x,point.y*.99-.025*r,point.z);
        normals.push(axis.x,axis.y,axis.z);
        colors.push(.68*tint,tint,.32*tint);
    }
    for(let i=0;i<count;i++) {
        const a=2.399963*i, y=(i+.5)*2/count-1, radial=Math.sqrt(1-y*y);
        axis.set(radial*Math.cos(a),y,radial*Math.sin(a));
        tangent.set(-Math.sin(a),0,Math.cos(a));
        up.crossVectors(tangent,axis);
        const h=.463+.024*Math.sin(i*43.74)+.016*Math.cos(i*.74);
        const shade=(.72+.34*y)*(.88+.32*Math.sin(5.73*i));
        for(let j=-2;j<=2;j++) {
            const k=positions.length/3, t=j*.015, r=h-.008*Math.abs(j);
            vertex(.388,0,0,.17);
            vertex(r-.036,t-.009,-.016,shade*.57);
            vertex(r+.004,t*1.4,-.032+.014*Math.sin(i+j),shade);
            vertex(r-.036,t+.009,-.016,shade*.57);
            indices.push(k,k+1,k+2,k,k+2,k+3);
        }
    }
    const g=new T.BufferGeometry();
    for(const [name,data] of [['position',positions],['normal',normals],['color',colors]])
        g.setAttribute(name,new T.Float32BufferAttribute(data,3));
    g.setIndex(indices);
    const leaf=new T.MeshLambertMaterial({color:0x789545,vertexColors:true,side:T.DoubleSide});
    const core=new T.SphereGeometry(.417,28,18), moss=w.mat('moss',0x466532,3,2);
    return (x,y,z)=>{
        w.mesh(core,moss).position.set(x,y,z);
        w.mesh(g,leaf).position.set(x,y,z);
    };
}

function brewerySigns(w,metal,gold) {
    const curtain=noren(w),ball=cedarBall(w),cedar=w.mat('wood',0x664633);
    const rope=w.mat('wood',0xb29562,1.7,1.4);
    // Two small transom lights in the lower shutter bays of the second
    // brewery. The existing rail, sill and posts define their openings.
    const panes=new T.MeshStandardMaterial({color:0x463630,emissive:0xff9b42});
    w.glow(panes,0,1.37);
    for(const z of [1.139,-5.675]) {
        w.box(panes,12.327,4.175,z,.022,.914,1.906);
        w.box(cedar,12.283,4.175,z,.055,.053,1.932);
        for(let k=-4;k<=4;k++) w.box(cedar,12.238,4.175,z+k*.1947,.043,.893,.037);
    }
    for(const z of [12.3,-2.7,-28.7,-47]) {
        const hook=z+1.73;
        const timber=(x,y,u,sx,sy,sz,angle=0)=>{
            const m=w.bevelBox(sx,sy,sz,cedar,{bevel:.005,tile:.65,seed:u});
            m.position.set(x,y,u);
            m.rotation.z=angle;
        };
        timber(10.74,5.01,z,.13,.14,3.27);
        curtain(10.74,5,z,1.5,1.09,2.87,0x263b60);
        // Brackets run to the plaster wall behind the lattice, not just
        // to the inner edge of the fabric.
        for(const s of [-1,1]) {
            const u=z+s*1.53;
            timber(11.68,5.09,u,2.02,.11,.091);
            w.beam(metal,[10.735,4.993,u],[10.735,5.163,u],.027,.027,24);
            w.box(metal,10.73,5.013,u,.151,.151,.067);
        }
        timber(11.47,5.46,hook,2.58,.17,.17);
        timber(11.97,5.02,hook,1.27,.11,.112,-.72);
        for(const x of [10.33,11.54]) {
            w.box(metal,x,5.46,hook,.083,.184,.183);
            w.beam(gold,[x,5.46,hook-.104],[x,5.46,hook+.104],.017,.017,24);
        }
        w.smoothBeam(metal,[10.34,5.45,hook],[10.34,5.24,hook],.021,.021,24);
        w.mesh(new T.TorusGeometry(.049,.012,12,32),metal).position.set(10.34,5.21,hook);
        w.smoothBeam(rope,[10.34,5.18,hook],[10.34,4.58,hook],.027,.03,24,{tile:.26});
        for(let j=0;j<5;j++) {
            const y=4.75+.018*j;
            w.beam(rope,[10.34,y,hook],[10.34,y+.018,hook],.05,.045,24);
        }
        ball(10.34,4.28,hook);
    }
}

function surroundings(w) {
    const d=district(w,{half,level,shipping:true});
    const metal=new T.MeshStandardMaterial({color:0x34443e,metalness:.63,roughness:.34});
    const gold=new T.MeshStandardMaterial({color:0xe8b35a,metalness:.68,roughness:.26});
    const lacquer=redLacquer(w);
    taiko(w,[spans[1]],metal,gold,lacquer,w.ultra);
    taiko(w,spans.filter(z=>z!==spans[1]),metal,gold,lacquer,false);
    canalLights(w,metal);
    const sprays=[];
    for(const side of [-1,1]) {
        const y=level(side), {lamp,seat}=d.fixtures(y);
        for(const [a,b] of [[-400,-105],[25,400]]) retainingWall(w,side,side*half,y,a,b);
        d.paving(y)(side*9.84,1.91,2,1.12,-138,138);
        for(let i=-6;i<=6;i++) {
            const z=38+i*22;
            if(side>0 && z>-95 && z<31) continue;
            if(side<0 && i%3 && z<24) continue;
            d.town.house('kura',side,side<0&&z<24?16:12.4,z,19.7,y,i+7);
        }
        for(let i=-24;i<=25;i++) {
            const z=i*6.23+side*1.56;
            if(spans.some(v=>Math.abs(v-z)<5) || landings.some(([s,v])=>s===side&&Math.abs(v-z)<7)) continue;
            if(z<23 && z>-103) {
                if(side>0 && (i===0 || i===-6 || i===-10)) sprays.push({x:8.72,y,z,side});
                continue;
            }
            if(i%4===0) sprays.push({x:side*8.76,y,z,side});
            else d.cherries.plant(side,side*8.87,y,z,6.5,2.78,7.1+w.rng()*2.6);
            for(let j=-3;j<=3;j++) {
                d.plants.shrub(side*8.83,y,z+j*.8,.56+w.rng()*.59);
                d.plants.patch(side*8.56,y,z+j*.8,.71);
            }
        }
        for(let z=-140;z<154;z+=5.8) {
            if(side<0 && z<22 && z>-102) continue;
            d.town.tree('sakura',side*22,y,z,8+w.rng()*5,0xffdfdc);
        }
        for(const [s,z] of landings) if(s===side) {
            jetty(w,s,z,y,half);
            lamp(s*8.82,z+5.3);
            seat(s*11.33,z-3);
        }
    }
    // Cultivated slope behind the landing, including the former camera side.
    for(let z=-104;z<29;z+=4.7) {
        d.town.tree('cedar',-21.2,level(-1),z,10+w.rng()*5,0x485d3b);
        if(z<10) d.town.tree('sakura',-14.5,level(-1),z+1,8+w.rng()*3,0xffdada);
    }
    for(let z=15;z<37;z+=3.8) {
        d.cherries.plant(-1,-11.42,level(-1),z,5.16,3.8,7.6+w.rng()*2);
        for(let j=0;j<8;j++) d.plants.shrub(-11.4-w.rng()*1.4,level(-1),z+j*.52,1.56);
    }
    brewerySigns(w,metal,gold);
    willows(w,sprays);
    petals(w,[-1,1].map(s=>[3900,s*7.53,0,.68,.35,-132,129]));
    d.finish();
}

// Local height above the centre of each paper skin. Keep the ribs fixed
// to the boat while it pitches, and retain their contrast in emission.
function lantern(node,w) {
    const {geometry,material}=node;
    const positions=geometry.attributes.position;
    const h=new Float32Array(positions.count);
    node.updateMatrix();
    const v=new T.Vector3();
    for(let i=0;i<h.length;i++) {
        v.fromBufferAttribute(positions,i).applyMatrix4(node.matrix);
        h[i]=v.y-(v.x<0?1.457:1.407);
    }
    geometry.setAttribute('paperHeight',new T.BufferAttribute(h,1));
    material.emissive.setHex(0xff842e);
    w.glow(material,0,3.73);
    material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float paperHeight; varying float heightOnLamp;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nheightOnLamp=paperHeight;');
        shader.fragmentShader='varying float heightOnLamp;\n'+shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',`
            float rib=heightOnLamp/.0193;
            float wrap=.86-.18*cos(6.2831853*rib)*(1.-smoothstep(.24,.68,fwidth(rib)));
            float softness=1.-.48*smoothstep(.04,.2,abs(heightOnLamp));
            diffuseColor.rgb*=wrap*softness;
            totalEmissiveRadiance*=wrap*softness*(.46+.61*max(normal.z,0.));`);
    };
}

// UV and normal seams duplicate vertices. Weld their quantized positions
// for connectivity only, giving each course stone one stable texture offset.
function stoneIslands(geo) {
    const p=geo.attributes.position, index=geo.index.array;
    const parent=Int32Array.from({length:p.count},(_,i)=>i),points=new Map();
    function root(i) {
        while(parent[i]!==i) { parent[i]=parent[parent[i]]; i=parent[i]; }
        return i;
    }
    for(let i=0;i<p.count;i++) {
        const key=[p.getX(i),p.getY(i),p.getZ(i)].join('/');
        if(points.has(key)) parent[i]=points.get(key);
        else points.set(key,i);
    }
    for(let i=0;i<index.length;i+=3) {
        const a=root(index[i]);
        parent[root(index[i+1])]=a;
        parent[root(index[i+2])]=a;
    }
    const ids=new Float32Array(p.count);
    for(let i=0;i<p.count;i++) ids[i]=Math.abs(Math.sin(34.184*root(i)));
    geo.setAttribute('island',new T.BufferAttribute(ids,1));
}

// All three scans use the same metric footprint. Decode the slopes in
// their respective world planes, never in the packed GLB tangent frame.
function revetment(w,stone,moss,grain) {
    stone.onBeforeCompile=shader=>{
        shader.uniforms.lampMix=w.lampMix;
        shader.uniforms.lichen={value:moss};
        shader.uniforms.grainMap={value:grain};
        shader.vertexShader='attribute float island; varying float chip;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nchip=island;');
        shader.fragmentShader='uniform float lampMix; varying float chip; uniform sampler2D lichen,grainMap;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec3 wp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
                vec3 wn=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
                vec3 weights=pow(abs(wn),vec3(5.));
                weights/=dot(weights,vec3(1.));
                vec3 metric=wp*.53+chip*vec3(7.11,17.4,31.8);
                vec2 tx=metric.zy,ty=metric.xz,tz=metric.xy;
                vec3 rock=texture2D(map,tx).rgb*weights.x+
                    texture2D(map,ty).rgb*weights.y+texture2D(map,tz).rgb*weights.z;
                vec3 colony=texture2D(lichen,tx*.6).rgb*weights.x+
                    texture2D(lichen,ty*.6).rgb*weights.y+texture2D(lichen,tz*.6).rgb*weights.z;
                float recess=smoothstep(.018,.136,abs(wp.x)-7.68)*(1.-smoothstep(7.91,8.5,abs(wp.x)));
                float seam=max(recess*.56,(1.-abs(wn.x))*(1.-abs(wn.y))*.72);
                float wet=1.-smoothstep(.015,.54,wp.y+.18*rock.g-.32*colony.g);
                vec3 speck=texture2D(grainMap,tx*2.49).rgb*weights.x+
                    texture2D(grainMap,ty*2.49).rgb*weights.y+texture2D(grainMap,tz*2.49).rgb*weights.z;
                float growth=smoothstep(.18,.51,colony.g+.13*seam+.11*wet+.04*wn.y-.07*chip);
                float mineral=dot(rock,vec3(.31,.48,.21));
                vec3 clean=mix(rock,vec3(mineral)*vec3(1.06,1.02,.98),.82);
                vec3 granite=mix(clean,clean*vec3(.49,.63,.28),growth)*(.36+.54*speck+.19*chip);
                diffuseColor.rgb*=granite*(1.-.42*seam)*mix(vec3(1.03,1.,.97),vec3(.44,.55,.49),wet);
            `).replace('#include <opaque_fragment>',`
                // Pool on the damp stone immediately beneath each chōchin.
                float east=step(0.,wp.x);
                float station=(wp.z-mix(${westStart},${eastStart},east))/${lampPitch};
                float nearest=clamp(floor(station+.5),-8.,1.);
                vec3 delta=vec3(abs(wp.x)-${half-.46},wp.y-mix(${level(-1)+1.83},${level(1)+1.83},east),
                    (station-nearest)*${lampPitch});
                float pool=(east==0. && nearest==-4.)?0.:1./(1.+dot(delta,delta));
                outgoingLight+=lampMix*vec3(1.,.46,.16)*diffuseColor.rgb*pool*3.8;
                #include <opaque_fragment>
            `).replace('#include <roughnessmap_fragment>',`
                float grit=texture2D(roughnessMap,tx).g*weights.x+
                    texture2D(roughnessMap,ty).g*weights.y+texture2D(roughnessMap,tz).g*weights.z;
                float roughnessFactor=clamp(roughness*grit+.09*growth-.43*wet,.24,.98);
            `).replace('#include <normal_fragment_maps>',`
                vec2 nx=texture2D(normalMap,tx).xy*2.-1.;
                vec2 ny=texture2D(normalMap,ty).xy*2.-1.;
                vec2 nz=texture2D(normalMap,tz).xy*2.-1.;
                vec3 relief=weights.x*vec3(0.,nx.y,nx.x)+weights.y*vec3(ny.x,0.,ny.y)
                    +weights.z*vec3(nz,0.);
                relief-=wn*dot(wn,relief);
                normal=normalize(mat3(viewMatrix)*(wn+relief*(.81-.21*wet)));
            `);
    };
}

// The GLB joinery consists of independent six-face boards. Recut the
// canal-side façade in world metres, preserving the surveyed gaps, wood
// tints, and diagonal braces. Keep the original bounds for collisions.
function kuraJoinery(w,node) {
    const {geometry:g}=node, {position:p,color}=g.attributes;
    if(!g.index || p.count%24 || g.index.count!==p.count/24*36) return;
    const retained=[],pieces=[],bounds=new T.Box3(),v=new T.Vector3(),size=new T.Vector3();
    const tint=new T.Color(), mat=node.material;
    function piece(x,y,z,sx,sy,sz,r,shade,seed) {
        const geo=w.chamferBoxGeo(sx,sy,sz,{bevel:r,segments:w.ultra?3:2,tile:.82,seed});
        geo.translate(x,y,z);
        // The master atlas applies a KHR_texture_transform after UV lookup.
        const {uv}=geo.attributes, colors=new Float32Array(uv.count*3);
        for(let i=0;i<uv.count;i++) {
            uv.setXY(i,uv.getX(i)/mat.map.repeat.x,uv.getY(i)/mat.map.repeat.y);
            shade.toArray(colors,3*i);
        }
        geo.setAttribute('color',new T.BufferAttribute(colors,3));
        pieces.push(geo);
    }
    for(let first=0;first<p.count;first+=24) {
        const ix=first/24*36;
        bounds.makeEmpty();
        for(let j=0;j<24;j++)
            bounds.expandByPoint(v.fromBufferAttribute(p,first+j).applyMatrix4(node.matrixWorld));
        bounds.getSize(size);
        bounds.getCenter(v);
        const {x,y,z}=v, {x:sx,y:sy,z:sz}=size;
        if(bounds.min.z<5 || sx>.5) {
            for(let k=0;k<36;k++) retained.push(g.index.getX(ix+k));
            continue;
        }
        const fine=sz<.1||sy<.1;
        tint.fromBufferAttribute(color,first).multiplyScalar(.83).addScalar(.018);
        piece(x,y,z,sx,sy,sz,fine?.003:.005,tint,first/24);
        // Projecting sill, a slim drip lip and visible plugs in the stile
        // mortises. Short rails sit in front of the vertical kōshi bars.
        if(sz>1.4 && sz<3 && sy>.14) {
            piece(x-sx/2,y-sy*.38,z,.032,.034,sz+.014,.003,tint,first+1);
            for(const side of [-1,1]) {
                const u=z+side*(sz/2-.147);
                piece(x-sx/2,y+.012,u,.016,.037,.043,.002,tint.clone().multiplyScalar(.54),first+side);
            }
        }
        if(sy>3.8 && sz>.26 && sz<.29) {
            // A dark batten covers each koshikabe joint.
            const edge=z-sz/2;
            piece(x-sx/2-.005,y,edge,.03,sy,.028,.003,tint.clone().multiplyScalar(.66),first+2);
        }
    }
    if(!pieces.length) return;
    g.setIndex(retained);
    const detail=mergeGeometries(pieces);
    w.mesh(detail,mat);
    // Only the merged buffer needs to live for the rest of this visit.
    for(const geometry of pieces) {
        w.glbResources.delete(geometry);
        geometry.dispose();
    }
}

function sakuraBark(w,moss) {
    // The authored bark charts cover about 2.6 m per UV unit. Integer
    // repeats keep adjacent chart edges in phase across the wrap.
    const bark=w.mat('bark',0xd8b79e,3,3);
    bark.vertexColors=true;
    bark.normalScale.setScalar(1.27);
    bark.onBeforeCompile=shader=>{
        shader.uniforms.lichen={value:moss};
        shader.uniforms.washMix=w.washMix;
        shader.fragmentShader='uniform float washMix; uniform sampler2D lichen;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 axis=normalize(vNormal)*mat3(viewMatrix);
            vec3 weights=axis*axis;
            vec3 stain=texture2D(lichen,wp.zy*.81).rgb*weights.x+
                texture2D(lichen,wp.xz*.81).rgb*weights.y+
                texture2D(lichen,wp.xy*.81).rgb*weights.z;
            stain*=.76+.54*texture2D(lichen,vMapUv*2.).g;
            float shade=1.-smoothstep(1.6,5.7,wp.y);
            float moss=smoothstep(.27,.62,stain.g+.17*shade);
            diffuseColor.rgb=mix(diffuseColor.rgb,stain*vec3(.145,.19,.071),.59*moss);`)
            .replace('#include <opaque_fragment>',`
                float under=max(0.,-axis.y-.55*sign(wp.x)*axis.x);
                outgoingLight+=washMix*diffuseColor.rgb*vec3(1.,.46,.23)*(.16+.64*under);
                #include <opaque_fragment>`);
    };
    return w.enhanceMicroDetail(bark,{tile:.41,normal:.24,contrast:.34,range:18});
}

export function build(w) {
    // Keep the next launch clear of the low waterline camera on departure.
    // Share geometry, lamps and materials, staggering only the hull transforms.
    const boat=new T.Group(),fleet=[boat];
    const sterns=Array.from({length:5},()=>new T.Vector2());
    const moss=w.texture('moss',1,1,true),grain=w.texture('stone',1,1,true);
    const bark=sakuraBark(w,moss), plaster=w.mat('plaster',0xfffefa);
    plaster.color.multiplyScalar(1.23);
    plaster.vertexColors=true;
    plaster.onBeforeCompile=shader=>{
        shader.uniforms.washMix=w.washMix;
        shader.fragmentShader='uniform float washMix;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
                vec3 wall=cameraPosition-vViewPosition*mat3(viewMatrix);
                float graze=(.62+.38*cos(.86*wall.z))*(1.-smoothstep(5.,13.,wall.y));
                outgoingLight+=washMix*diffuseColor.rgb*vec3(.27,.093,.027)*graze;
                #include <opaque_fragment>`);
    };
    garden(w);
    canal(w,sterns);
    surroundings(w);
    const traffic=boats(w,true);
    // Keep both routes outside the sculls' full strokes. End each drift
    // before the jetty on its own bank, with room for a floating frame.
    const drift=toroNagashi(w,{y:0,scale:1.08,lanes:[
        {speed:.16,count:11,points:[[6.67,24],[5.97,10],[6.51,-4],[6.08,-16],[6.79,-39],[6.18,-58]]},
        {speed:.19,count:9,points:[[-6.12,36],[-6.6,21],[-5.92,6],[-6.64,-6],[-6.17,-22],[-6.75,-36]]}
    ]});
    const swim=koiPond(w,{y:0,scale:1.07,loops:[
        {speed:.32,count:5,points:[[6.56,-16.4],[6.98,-14.1],[6.92,-10.2],
            [6.19,-9.23],[5.81,-11.7],[6.02,-14.5]]},
        {speed:.29,count:4,points:[[-6.48,9.6],[-6.97,7.91],[-7.02,4.68],
            [-6.7,2.9],[-5.82,4.3],[-5.97,7.27]]}
    ]});
    w.scatterScale.value=.39;
    w.sun.shadow.normalBias=.024;
    w.sun.shadow.bias=-.00012;
    w.sun.shadow.radius=2.15;

    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        sky=mix(horizon*1.35,zenith,1.-exp(-h*4.2));
        sky+=horizon*.65*smoothstep(.38,.73,wisps)*smoothstep(.0,.1,h)+sunColor*pow(mu,850.)*2.;
        gl_FragColor=vec4(sky,1.);`);
    w.load(loadGlb(asset('canal.glb'),w,{prepare(root,own){
        root.scale.setScalar(S);
        root.position.z=Z;
        const materials=new Set();
        for(const node of [...root.children]) {
            if(node.name.startsWith('Backwater_')) { root.remove(node); continue; }
            if(/^(Roof|Kura)/.test(node.name)) node.position.x+=1.62;
            const mat=node.material;
            if(!materials.has(mat)) {
                materials.add(mat);
                if(mat.name==='Wood') {
                    mat.color.setScalar(4.79);
                    mat.roughness=.78;
                }
                if(mat.name==='Rock') mat.color.setScalar(1.56);
                if(mat.name==='Washi') lantern(node,w);
            }
            if(node.name==='Kura_Wood') {
                // Sky and canal bounce reach the lower timber lattice under the eaves.
                const wood=node.material=mat.clone();
                own(wood);
                wood.onBeforeCompile=shader=>{
                    shader.uniforms.daylight=w.sunPower;
                    shader.uniforms.lampMix=w.lampMix;
                    shader.fragmentShader='uniform float daylight,lampMix;\n'+shader.fragmentShader.replace(
                        '#include <opaque_fragment>',`
                        vec3 n=inverseTransformDirection(normal,viewMatrix);
                        float bounce=max(0.,-n.x-.42*n.y);
                        outgoingLight+=daylight*diffuseColor.rgb*vec3(.21,.28,.31)*bounce;
                        outgoingLight+=lampMix*diffuseColor.rgb*vec3(.43,.19,.055)*(.32+.68*bounce);
                        #include <opaque_fragment>`);
                };
            }
            // The master's 33 dark metal infills sit behind the kōshi
            // lattice. Separate them from the boat fittings and roof trim.
            if(node.name==='Kura_Metal') {
                // Seat the paper just inside the face of the vertical bars.
                // Their full depth would hide the light along the canal.
                node.position.x-=.103/S;
                const window=node.material=mat.clone();
                own(window);
                window.emissive.setHex(0xffa450);
                w.glow(window,0,2.29);
                window.onBeforeCompile=shader=>{
                    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
                        vec3 pane=cameraPosition-vViewPosition*mat3(viewMatrix);
                        totalEmissiveRadiance*=.76+.19*sin(.81*pane.z)+.05*cos(3.3*pane.y);`);
                };
            }
            if(node.name==='Kura_Cloth') {
                const scale=node.scale.x*S/1.24;
                node.geometry=w.reprojectMetricUV(node.geometry,{scaleU:scale,scaleV:scale});
                node.material=plaster;
            }
            if(/^(Stone|Benten|Bank|Kura)_Rock$/.test(node.name)) {
                const stone=node.material=mat.clone();
                own(stone);
                if(node.name==='Stone_Rock') stoneIslands(node.geometry);
                else node.geometry.setAttribute('island',new T.BufferAttribute(
                    new Float32Array(node.geometry.attributes.position.count),1));
                revetment(w,stone,moss,grain);
                w.enhanceMicroDetail(stone,{tile:.42,normal:.19,range:12,contrast:.25});
            }
            if(mat.name==='Bark') {
                const p=node.geometry.attributes.position;
                for(let i=0;i<p.count;i++) {
                    const x=(p.getX(i)*node.scale.x+node.position.x)*S;
                    const y=(p.getY(i)*node.scale.y+node.position.y)*S;
                    const z=Z+(p.getZ(i)*node.scale.z+node.position.z)*S;
                    p.setY(i,p.getY(i)+prune(x,y,z)/(S*node.scale.y));
                    p.setZ(i,p.getZ(i)+(clearApproach(x,z)-z)/(S*node.scale.z));
                }
                node.geometry.computeBoundingSphere();
                // Preserve the branch charts from the master, undoing its
                // packed 16-tile UV scale before using the shared bark set.
                const uv=node.geometry.attributes.uv,decoded=new Float32Array(uv.count*2);
                for(let i=0;i<uv.count;i++) {
                    decoded[2*i]=uv.getX(i)*mat.map.repeat.x+mat.map.offset.x;
                    decoded[2*i+1]=uv.getY(i)*mat.map.repeat.y+mat.map.offset.y;
                }
                node.geometry.setAttribute('uv',new T.BufferAttribute(decoded,2));
                node.material=bark;
            }
            node.receiveShadow=!node.name.startsWith('Boat_');
            if(node.name.startsWith('Boat_')) boat.add(node);
            else node.castShadow=true;
        }
        dressBoat(w,boat,own,S);
        while(fleet.length<sterns.length) fleet.push(boat.clone());
        root.add(...fleet);
        // Keep the two original Benten bridges at the wooded ends of the reach.
        for(const node of [...root.children]) if(node.name.startsWith('Benten_')) {
            node.position.z-=83/S;
            const twin=node.clone();
            twin.position.z+=330/S;
            root.add(twin);
        }
        registerGlbColliders(root,w,{cellSize:.37,
            filter:n=>/^(Stone|Roof\d*|Kura|Benten|Backwater)_/.test(n.name),
            layer:n=>n.name.split('_')[0]});
        const kura=root.getObjectByName('Kura_Wood');
        if(kura) kuraJoinery(w,kura);
        return [root];
    }}));
    let epoch=0,approach=false;
    const tributary=(x,z)=>Math.abs(x-55)<2.5 && Math.abs(z)<160 && !w.branchCrossings.some(v=>Math.abs(v-z)<1.55);
    const bridge=(x,z)=>Math.abs(x)<=reach && spans.some(u=>Math.abs(z-u)<width/2);
    const dock=(x,z)=>landings.some(([s,u])=>s*x>half-2.135 && s*x<half && Math.abs(z-u)<4.55);
    return {
        partition:w.streetPartition,
        views, radius:95, ceiling:73, flightMargin:12, landingRadius:30, walkFov:55, fog:.007,
        shadow:[0,3,-6,94], driftCount:240,
        light:[
            [[-.93,.46,.42],0xffaf68,4.82,1.58,1.045,0xf6b590,0x88699a,'dusk'],
            [[-.91,1.04,.55],0xffeed9,5.46,2.34,1.17,0xc5deee,0x75abdf,'dawn'],
            [[-.53,.88,-.4],0x91b9ff,.96,.84,.99,0x414e76,0x111b40,'night']
        ],

        ground(x,z,y=Infinity) {
            if(tributary(x,z)) return .06;
            if(bridge(x,z) && y>deck(x)-.46) return deck(x);
            if(dock(x,z) && y>level(x)-.34) return level(x)-.10;
            return Math.abs(x)>half-.12?level(x):0;
        },
        walkable:(x,z)=>!tributary(x,z) && (Math.abs(x)>half-.12 || bridge(x,z) || dock(x,z)),
        landingPoint(x,z) {
            const span=spans.find(u=>Math.abs(z-u)<9);
            if(span!==undefined && Math.abs(x)<half) return {x,z:span};
        },
        landingGround:(x,z)=>bridge(x,z)?deck(x):level(x)-(dock(x,z)?.1:0),
        occupied(x,y,z) {
            return traffic.occupied(x,y,z) || y<3.62 && sterns.some(stern=>{
                const d=stern.y-z;
                return d>-.26 && d<13.9 && Math.abs(x-stern.x-.066*d)<2.3;
            });
        },
        onView(i) {
            if(i<2) {
                epoch=w.clock.value;
                approach=i===1;
            }
        },
        update(t,camera) {
            traffic(t,camera);
            drift(t);
            swim(t);
            const elapsed=t-epoch;
            // The bridge preset opens on the bow entering the span at low speed.
            // Leave the full stern and indigo curtain in view as the hull glides under.
            const ramp=approach?6:1.8;
            const travel=(approach?5.6:0)+1.6*(elapsed-ramp*(1-Math.exp(-elapsed/ramp)));
            for(const [i,hull] of fleet.entries()) {
                const z=T.MathUtils.euclideanModulo(1.26-travel+i*307.2/sterns.length+153.6,307.2)-153.6;
                const x=-2.69+.76*T.MathUtils.smoothstep(Math.abs(z),1,14);
                const phase=t+i*3.13;
                hull.position.set(x/S,-.0097+.012*Math.sin(phase*1.51),(z-Z)/S);
                hull.rotation.set(.0021+.003*Math.sin(1.23*phase),-.0662+.004*Math.sin(.6*phase),-.0063+.007*Math.sin(1.64*phase));
                sterns[i].set(x,z);
            }
        }
    };
}
