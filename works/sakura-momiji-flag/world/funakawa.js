import { staticPatches } from './surfaces.js?v=110';
import { tateyama } from './tateyama.js?v=110';
import { petalLight } from './tulips.js?v=110';
import { gardens } from './cherry-avenue.js?v=110';
import { MeshData, limb, roundedLimb } from './flora.js?v=110';
import * as T from 'three';
import { loadBin, loadGlb, loadSurfaceTexture, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=110';

const { sin, cos, abs, min, max, PI, floor } = Math;
const { lerp,smoothstep } = T.MathUtils;
const asset = file=>sceneAssetUrl('04_funakawa',file);
// The survey and planting charts share a datum with the original boardwalk.
const datum=.554824, station=43.225357, field=datum-.028, river=datum-.224;
const crest=datum+1.71, bridgeX=-56, deck=2.27;
const fenceRuns=[[-77.3,11,[0,4,8,11]],[-54.65,9,[0,4,9]]], fenceBay=1.81, fenceZ=-16.54;
const fenceLights=fenceRuns.flatMap(([x,,posts])=>posts.map(i=>x+i*fenceBay));
// Project each point to the closest light on the long waterfront row.
const bankLight=`vec3 bankLight(float x){
    return vec3(clamp(round((x+12.)*.1),-3.,12.)*10.-12.,3.34,-12.25);
}`;
const profile=[
    [-2100,-.028],[37,-.028],[38,.015],[39,.085],[40,-.52],[41,-1.04],[49,-1.04],
    [50,-.67],[51,-.69],[51.29,-.54],[53.24,1.055],[53.5,1.22],[55,1.71],
    [59.7,1.71],[62,.24],[68,0],[2100,0]
];
const bend=x=>smoothstep(abs(x),136,340)*(37*sin(.016*x)+13*cos(.033*x));
// Twin shallow wheel marks, a hard-packed crown and heaped, broken shoulders.
// The same surface grounds the shingle, the petals and the walking camera.
function furrows(x,z){
    const d=abs(x-bridgeX+.036*sin(.91*z)+.026*cos(1.7*z));
    if(d>=1.8 || z<11.6 || z>38)return 0;
    const apron=smoothstep(z,11.6,12.6)*(1-smoothstep(z,36.7,38));
    const rim=smoothstep(d,.79,1.14)*(1-smoothstep(d,1.16,1.53));
    const rut=Math.exp(-((d-.52)**2)/.026);
    return apron*(rim*(.033+.012*sin(17*x+3*z)+.007*cos(12*z-8*x))-.014*rut);
}
function soil(x,z) {
    const v=station-z+bend(x);
    for(let i=1;i<profile.length;i++) {
        const [end,y]=profile[i];
        if(v<=end) {
            const [start,h]=profile[i-1];
            return datum+lerp(h,y,(v-start)/(end-start))+furrows(x,z);
        }
    }
    return datum;
}
// A low footbridge climbs gently to the avenue. Navigation samples the actual
// planks and stair treads, including the landings at both ends.
function walks(w) {
    const wood=w.mat('wood',0xa07857,1,.24), dark=w.mat('wood',0x644434,.32,1);
    const pier=w.mat('stone',0x93887d), cap=new T.MeshLambertMaterial({color:0x41403d});
    const span=25, width=2.82, step=.32, rise=(deck-field)/9;
    const bridgeTop=z=>lerp(crest+.06,field+.07,(z+13)/span)+.64*sin(PI*(z+13)/span);
    const ground=(x,z)=>{
        if(abs(x-bridgeX)<width*.5 && z>=-13 && z<=12) return bridgeTop(z);
        if(abs(z-44)<=2.5 && abs(x+65)<=3) return deck;
        if(abs(z-44)<1.08 && x>-62 && x<-62+9*step)
            return deck-(1+floor((x+62)/step))*rise;
        return max(soil(x,z),river);
    };
    const walkable=(x,z)=>abs(x-bridgeX)<width*.5 || soil(x,z)>river+.06;
    function post(x,y,z) {
        w.box(dark,x,y+.30,z,.117,1.03,.117);
        w.box(cap,x,y+.83,z,.15,.061,.15);
    }
    function fence(x,z,dx,dz,n,y) {
        for(let i=0;i<=n;i++) post(x+dx*i/n,y,z+dz*i/n);
        for(const [h,s] of [[.31,.052],[.56,.047],[.78,.101]])
            w.box(wood,x+dx/2,y+h,z+dz/2,abs(dx)+s,s,abs(dz)+s);
        w.block(x+dx/2,z+dz/2,abs(dx)+.12,abs(dz)+.12,y-.24,y+1.05);
    }
    // The deck is open at the stairs. Prevent stepping through its skirts.
    for(let i=0;i<30;i++) w.box(wood,-67.9+i*.2,deck-.078,44,.193,.156,5);
    for(const z of [41.55,46.45]) {
        fence(-67.95,z,5.9,0,5,deck);
        for(let i=0;i<5;i++) w.box(dark,-67.84+1.42*i,1.38,z,.17,1.81,.18);
        w.box(dark,-65,deck-.21,z,6,.18,.18);
        w.beam(dark,[-67.83,.54,z],[-65,deck-.19,z],.066);
        w.beam(dark,[-65,deck-.19,z],[-62.17,.54,z],.066);
    }
    fence(-67.95,41.55,0,4.9,4,deck);
    fence(-62.05,41.55,0,1.39,1,deck);
    fence(-62.05,45.06,0,1.39,1,deck);
    for(let i=0;i<9;i++)
        w.box(wood,-62+(i+.5)*step,deck-rise*(i+1)-.09,44,step,.18,2.16);
    // One draw per timber profile. The long axis of every rail follows
    // the chord between its two sockets, including over the crown.
    const timber=hex=>{
        const wood=w.mat('wood',hex);
        // Project the two rows of lamps onto the curved rails and planks.
        // Only the nearest bay on each side contributes at this falloff.
        wood.onBeforeCompile=s=>{
            s.uniforms.lampMix=w.lampMix;
            s.vertexShader='varying vec3 railPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                railPoint=(instanceMatrix*vec4(position,1.)).xyz;
            `);
            s.fragmentShader='varying vec3 railPoint; uniform float lampMix;\n'+s.fragmentShader
                .replace('#include <opaque_fragment>',`
                    vec2 d=vec2(abs(railPoint.x+56.)-1.33,mod(railPoint.z+16.125,6.25)-3.125);
                    float spill=1./(1.+dot(d,d));
                    outgoingLight+=lampMix*diffuseColor.rgb*vec3(1.35,.57,.17)*spill*spill;
                    #include <opaque_fragment>`);
        };
        return w.enhanceMicroDetail(wood,{tile:.4,normal:.17,contrast:.31,range:12});
    };
    const boards=timber(0xb8825f), rails=timber(0x855439), cedar=timber(0xaf8659);
    const iron=new T.MeshStandardMaterial({color:0x4c4742,metalness:.62,roughness:.51});
    const pose=new T.Object3D(), color=new T.Color(), pieces=new Map();
    function place(geo,mat,x,y,z,rx=0,ry=0,rz=0,sx=1,shade=1) {
        if(!pieces.has(geo))pieces.set(geo,{mat,items:[]});
        pose.position.set(x,y,z);
        pose.rotation.set(rx,ry,rz,'YZX');
        pose.scale.set(sx,1,1);
        pose.updateMatrix();
        pieces.get(geo).items.push([pose.matrix.clone(),shade]);
    }
    const planks=Array.from({length:9},(_,seed)=>w.plankGeo(width,.193,.16,{seed,tile:.61,bevel:.004}));
    const postGeo=w.chamferBoxGeo(.134,1.11,.134,{bevel:.009,tile:.58,grainAxis:'y'});
    const shoe=w.chamferBoxGeo(.156,.12,.156,{bevel:.004,tile:.64});
    const brim=w.chamferBoxGeo(.175,.032,.175,{bevel:.005,tile:.6});
    const hat=w.profileRailGeo(.183,.185,.052,{bevel:.011,crown:.014,tile:.6});
    const pin=new T.CylinderGeometry(.012,.012,.17,12).rotateZ(PI/2);
    // Cedar andon with a folded metal cap, warm paper and slender corner ribs.
    const paper=new T.MeshStandardMaterial({color:0xe4ceb0,emissive:0xffa149,roughness:.91});
    w.glow(paper,0,3.6);
    const shade=new T.BoxGeometry(.204,.302,.204), rim=new T.BoxGeometry(.252,.036,.252);
    const rib=new T.BoxGeometry(.017,.312,.017), hoop=new T.BoxGeometry(.215,.009,.215);
    const roof=new T.CylinderGeometry(.089,.214,.067,4).rotateY(PI/4);
    function lantern(x,y,z){
        place(rim,iron,x,y+.018,z);
        place(shade,paper,x,y+.186,z);
        for(const dx of [-.1,.1])for(const dz of [-.1,.1])place(rib,rails,x+dx,y+.186,z+dz);
        for(const h of [.107,.265])place(hoop,iron,x,y+h,z);
        place(rim,iron,x,y+.354,z);
        place(roof,iron,x,y+.403,z);
    }
    const bay=span/16;
    const courses=[[.78,.126,.116],[.48,.078,.076],[.23,.084,.079],[-.218,.185,.206]]
        .map(([y,d,h])=>[y,w.profileRailGeo(bay,d,h,{tile:.59,bevel:.01,crown:.009})]);
    for(const s of [-1,1]) {
        const x=bridgeX+s*1.33, z=44+s*1.035;
        w.beam(dark,[-62,deck-.19,z],[-59.23,field-.07,z],.1);
        w.beam(wood,[-62,deck+.78,z],[-59.27,field+.78,z],.054);
        post(-59.27,field,z);
        w.block(-60.6,z,2.78,.12,field,deck+.98);
        for(let i=0;i<=16;i++) {
            const za=-13+span*i/16,zb=za+span/16;
            const ya=bridgeTop(za),yb=bridgeTop(zb);
            place(postGeo,rails,x,ya+.307,za);
            place(shoe,iron,x,ya+.06,za);
            place(brim,iron,x,ya+.847,za);
            place(hat,rails,x,ya+.886,za);
            for(const h of [.06,.48,.78])place(pin,iron,x,ya+h,za);
            if(i%4===0){
                lantern(x,ya+.917,za);
                w.bevelBox(.31,ya+1.33,.47,pier,{bevel:.027,tile:.74,seed:i}).position.set(x,(ya-1.87)/2,za);
                w.bevelBox(.4,.135,.57,pier,{bevel:.016,tile:.74,seed:i+4}).position.set(x,ya-.303,za);
            }
            if(i===16) break;
            w.block(x,(za+zb)/2,.126,zb-za,min(ya,yb)-.27,max(ya,yb)+1.04);
            const slope=Math.atan2(yb-ya,bay);
            for(const [h,g] of courses)place(g,rails,x,(ya+yb)*.5+h,(za+zb)*.5,
                0,-PI/2,slope,(h<0?1:.94)/cos(slope),.98+.07*sin(i*17));
        }
    }
    for(let i=0;i<125;i++) {
        const z=-12.9+i*.2;
        const tilt=-Math.atan((bridgeTop(z+.1)-bridgeTop(z-.1))/.2);
        place(planks[(i*7+floor(i/3))%planks.length],boards,bridgeX,bridgeTop(z)-.08,z,
            tilt,0,0,1,.98+.084*sin(61*i));
    }
    // Mortised cedar rails on short fieldstone footings. Break the runs
    // opposite the bridge so a walker can still descend into the orchards.
    const tie=timber(0x56372a);
    const curb=w.chamferBoxGeo(.24,.25,.23,{bevel:.021,tile:.65});
    const upright=w.chamferBoxGeo(.143,.733,.144,{bevel:.021,tile:.59,grainAxis:'y'});
    const cut=w.chamferBoxGeo(.146,.047,.146,{bevel:.014,tile:.59,grainAxis:'y'});
    const endGrain=w.mat('wood',0xcb9968);
    endGrain.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 core=(vMapUv-.5)*vec2(1.,1.21);
            float ring=length(core)*463.+.7*sin(core.x*139.);
            diffuseColor.rgb*=1.+.18*cos(ring)*(1.-smoothstep(1.,3.,fwidth(ring)));
        `);
    };
    const crossbar=w.profileRailGeo(1.714,.099,.098,{bevel:.028,segments:6,tile:.58,crown:.011});
    const cord=w.chamferBoxGeo(.157,.009,.16,{bevel:.004,segments:2,grainAxis:'x',tile:.32});
    const knot=new T.TubeGeometry(new T.CatmullRomCurve3([
        [-.031,-.005,0],[-.009,.008,.005],[.005,.019,.013],[.013,.009,.018],
        [-.009,-.011,.018],[.002,-.018,.008],[.017,.003,.004],[.032,.004,0]
    ].map(p=>new T.Vector3(...p))),24,.0047,8);
    const peg=new T.CylinderGeometry(.013,.015,.154,20).rotateX(PI/2);
    const edge=fenceZ;
    // The path continues beyond the bridge, on the river side of the trees.
    for(let i=-3;i<=12;i++){
        const x=-12+10*i,z=-12.25,y=soil(x,z);
        place(curb,pier,x,y+.064,z);
        place(upright,cedar,x,y+.523,z);
        lantern(x,y+.89,z);
        w.block(x,z,.24,.24,y,y+1.33);
    }
    for(const [start,n,posts] of fenceRuns){
        const span=fenceBay;
        for(let i=0;i<=n;i++){
            const x=start+span*i, h=.78+.024*sin(i*7);
            place(curb,pier,x,crest-.045,edge,0,.08*sin(i));
            place(upright,cedar,x,crest+h-.391,edge,0,0,0,1,.97+.09*cos(i*31));
            place(cut,endGrain,x,crest+h-.007,edge,.09);
            if(posts.includes(i))lantern(x,crest+h+.017,edge);
            for(const y of [.31,.66]){
                if(i<n)place(crossbar,boards,x+span*.5,crest+y,edge,0,0,0,1,.97+.12*sin(i));
                place(peg,tie,x,crest+y,edge);
                place(knot,tie,x,crest+y-.062,edge+.08);
                for(const side of [-1,1])for(let k=0;k<3;k++)
                    place(cord,tie,x,crest+y+side*(.054+.009*k),edge,.022,0,.021);
            }
        }
        w.block(start+n*span/2,edge,span*n+.15,.16,crest-.22,crest+.82);
    }
    for(const [geometry,{mat,items}] of pieces){
        const group=new T.InstancedMesh(geometry,mat,items.length);
        items.forEach(([matrix,shade],i)=>{
            group.setMatrixAt(i,matrix);
            group.setColorAt(i,color.setScalar(shade));
        });
        group.castShadow=group.receiveShadow=true;
        w.scene.add(group);
    }
    return {ground,walkable};
}


// The mirror owns the reflection pass and hides all its children during that pass.
// Short tiles share a single contiguous wave field in world metres.
function channel(w) {
    const extent=new T.PlaneGeometry(2048,12.98).rotateX(-PI/2);
    const mirror=w.mirror(extent,0,river,station-45.51,true,null,'funakawa');
    extent.setDrawRange(0,0);
    const m=mirror.material;
    m.defines.SHORE=1;
    m.vertexShader='uniform float time;\n'+m.vertexShader.replace('vec4 p = modelMatrix * vec4(position, 1.);',`
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
            p=instanceMatrix*p;
        #endif
        p=modelMatrix*p;
        p.y+=.007*sin(10.*p.z+sin(p.x*2.5)+time)+.004*cos(21.*p.z+p.x*3.-time);
    `);
    m.fragmentShader='uniform float duskMix, nightMix;\n'+m.fragmentShader
        .replace('slope*vec2(.004,.006)+eddy*.0013','slope*vec2(.002,.0035)+eddy*.0007')
        .replace('vec2(.009,-.021)','vec2(-.052,.006)')
        .replace('vec3 water = mix(vec3(.004,.014,.009),light,.36+.4*grazing);',`
            float blue=smoothstep(.2,.65,nightMix);
            vec3 bed=mix(vec3(.008,.065,.11)+.26*zenith,vec3(.064,.036,.048),duskMix);
            bed=mix(bed,vec3(.006,.011,.044),blue);
            vec3 water=mix(bed,light,.18+.41*grazing);
        `)
        .replace('water *= 1.+.095*chop+.13*l;',`
            water*=1.+.31*chop+.55*l;
            vec3 air=mix(zenith,horizon,.36);
            water+=air*(.14+.18*grazing)*(.84+r)*(1.-.77*blue);
            float crest=smoothstep(.15,.37,l+.52*r+.18*eddy.x);
            water+=sunColor*sunPower*grazing*(.12*crest+1.25*crest*crest*crest);
            float path=pow(max(0.,dot(-eye.xz,sunDir.xz)),8.);
            water+=sunColor*duskMix*(.04+.26*path)*(.25+grazing)*(.75+chop+1.9*crest);
            water+=vec3(.024,.057,.19)*blue*(.21+crest)*(.38+.62*grazing);
            water=mix(water,horizon,smoothstep(240.,980.,range));`);
    const stream=new T.PlaneGeometry(1,1,720,6);
    for(let j=0;j<=6;j++)for(let i=0;i<=720;i++){
        const x=(i-360)*5;
        stream.attributes.position.setXYZ(i+721*j,x,0,bend(x)+(j-3)*2.16);
    }
    const water=w.mesh(stream,m,false,false);
    water.renderOrder=-1;
    mirror.add(water);
}

// Decode the measured roots, flower tips and the five branching templates.
function layout(bytes) {
    const source=new DataView(bytes);
    let offset=0;
    function table(cols) {
        const count=source.getUint32(offset,true);
        offset+=4;
        const data=new Int16Array(bytes,offset,count*cols);
        offset+=data.byteLength;
        return Array.from({length:count},(_,i)=>data.subarray(i*cols,(i+1)*cols));
    }
    const records={trees:table(5),trusses:table(7),tulips:table(7),rape:table(4),grove:table(3)};
    if(offset!==bytes.byteLength) throw Error('Invalid Funakawa planting chart');
    return records;
}

function alps(w,m) {
    m.fog=false;
    // Restore the pre-compression atmospheric column. The snow edge, slope
    // normal and roughness all come from the full resolution DEM chart.
    m.onBeforeCompile=s=>{
        Object.assign(s.uniforms,{mistColor:w.sky.horizon,daylight:w.sunPower,alpineSun:w.sunDir,
            sunColor:w.sunColor,duskMix:w.duskMix,nightMix:w.nightMix});
        s.fragmentShader='uniform float daylight,duskMix,nightMix; uniform vec3 mistColor,alpineSun,sunColor;\n'+s.fragmentShader
            .replace('#include <color_fragment>','')
            .replace('#include <opaque_fragment>',`
                float depth=vColor.r;
                float bedrock=1.-smoothstep(.08,.41,diffuseColor.r);
                // Use the DEM normal, including the relief map, in view space.
                vec3 key=normalize(mat3(viewMatrix)*alpineSun);
                float slope=dot(normal,key);
                float face=smoothstep(.12,.81,slope)*daylight;
                vec3 ice=mix(vec3(.43,.64,1.03),vec3(1.39,1.39,1.38),face);
                // The two lateral spurs meet the survey with different
                // tangents. Fade specular relief at the shared UV borders.
                float relief=smoothstep(.0,.062,min(vMapUv.x,1.-vMapUv.x));
                vec3 rock=mix(vec3(.025,.045,.096)*mistColor,outgoingLight,.13*relief);
                vec3 haze=mix(vec3(.069,.132,.247),vec3(.46,.62,.83),depth*depth);
                // The last light grazes the west shoulders. Keep violet in
                // the folds and leave the lower rock below the snow line.
                // Recover the true elevation angle about the survey origin.
                // The compressed DEM keeps that angle, not absolute height.
                vec3 peak=cameraPosition-vViewPosition*mat3(viewMatrix)-vec3(-65.,3.295,44.);
                float rim=smoothstep(.048,.104,normalize(peak).y);
                vec3 west=normalize(vec3(alpineSun.z,.38,-alpineSun.x));
                float shoulder=dot(normal,mat3(viewMatrix)*west);
                float lit=rim*(.31+.69*smoothstep(-.14,.76,shoulder+.22*slope));
                vec3 rose=vec3(.425,.195,.33)+sunColor*(.19+2.46*lit);
                vec3 snow=mix(outgoingLight*ice,diffuseColor.rgb*rose,duskMix);
                vec3 mist=mix(haze*mistColor,vec3(.093,.055,.109)+mistColor*depth*depth*.37,duskMix);
                float blue=smoothstep(.2,.65,nightMix);
                float silver=smoothstep(.31,.94,slope);
                snow=mix(snow,diffuseColor.rgb*sunColor*(.26+.54*silver),blue);
                mist=mix(mist,mistColor*(.105+.31*depth*depth),blue);
                outgoingLight=mix(snow,rock,bedrock)*(.86-.29*depth)+mist;
                #include <opaque_fragment>`);
    };
}

// Both the imported DEM and the surrounding ranges used to emerge through
// the wooded foreground. Sink their toes behind the last planted contour.
const forestLimit=1010;
function alpineFoot(x,y,z){
    const r=Math.hypot(x,z);
    return r>=1160?y:lerp(min(-24,y),y,smoothstep(r,forestLimit+20,1160));
}

function terrain(root,w) {
    // The surveyed farm and revetment sit on a single continuous floodplain.
    for(const name of ['Shingleandriverbed','Embankment','Paddyplain','Ploughhorizon'])
        root.getObjectByName(name)?.removeFromParent();
    registerGlbColliders(root,w,{filter:o=>/^(Farmhouse|Powerpole)/.test(o.parent.name),cellSize:.6});
    registerGlbColliders(root,w,{filter:o=>o.name==='Servicedrops',cellSize:.65});
    root.traverse(o=>{
        if(!o.isMesh) return;
        const m=o.material;
        if(m.map) m.map.anisotropy=m.name==='Hakuba'?8:4;
        if(m.name==='Hakuba'){
            // Hakuba stores normalized local coordinates with a separate
            // scale and translation for each of the three survey sectors.
            const g=o.geometry,p=g.attributes.position;
            const world=new T.Vector3();
            o.updateWorldMatrix(true,false);
            const local=o.matrixWorld.clone().invert();
            for(let i=0;i<p.count;i++){
                world.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
                const y=alpineFoot(world.x,world.y,world.z);
                if(y===world.y)continue;
                world.y=y;
                p.setY(i,world.applyMatrix4(local).y);
            }
            p.needsUpdate=true;
            g.computeBoundingBox();
            g.computeBoundingSphere();
            return alps(w,m);
        }
        o.receiveShadow=true;
        o.castShadow=/^(Farmhouse|Powerpole)/.test(o.parent.name) || o.name==='Servicedrops';
        if(m.name==='Glass'){
            w.glow(m,0,1.55);
            m.emissive.setHex(0xffae5c);
        }
        if(m.name.startsWith('Concrete')) {
            m.onBeforeCompile=s=>{
                s.vertexShader='varying float level;\n'+s.vertexShader.replace('#include <begin_vertex>',`
                    #include <begin_vertex>
                    level=(modelMatrix*vec4(position,1.)).y;`);
                s.fragmentShader='varying float level;\n'+s.fragmentShader.replace('#include <color_fragment>',`
                    diffuseColor.rgb*=mix(vec3(.19,.21,.17),vec3(1.),smoothstep(.58,.88,level));`);
            };
        }
    });
}

// One indexed plant per species. Near tulips carry six overlapping petals,
// a hollow, a pistil, two whorls of leaves and a tapering, rooted stem.
function specimen(rape,level,leavesOnly=false) {
    const near=level===0,coarse=level===2;
    const pos=[],pigment=[],index=[],veins=[];
    function strip(n,m,point) {
        const base=pos.length/3;
        for(let j=0;j<=n;j++) for(let i=0;i<=m;i++) {
            const [x,y,z,p,l,g=0]=point(j/n,i/m);
            pos.push(x,y,z);
            pigment.push(p,l,g);
            veins.push(i/m,j/n);
            const k=base+j*(m+1)+i;
            if(i&&j){
                index.push(k-m-2,k-1,k);
                // Floret fans and leaf bases collapse to one point.
                if(j!==1 || pos[(k-m-2)*3]!==pos[(k-m-1)*3] || pos[(k-m-2)*3+2]!==pos[(k-m-1)*3+2])
                    index.push(k-m-2,k,k-m-1);
            }
        }
    }
    if(!leavesOnly)strip(1,near?12:6,(t,f)=>{
        const a=f*2*PI,d=.006-t*.002;
        return [cos(a)*d,t*(rape?.91:.81),sin(a)*d,0,.31+t*.4+.1*cos(a)];
    });
    for(let i=0;i<(coarse?3:5);i++) {
        const a=i*2.4,len=.67-.062*i;
        strip(near?14:coarse?6:10,near?8:coarse?2:6,(t,f)=>{
            const u=(f-.5)*(.088+.025*sin(i*7))*sin(PI*t)**.69;
            const d=.003+t*t*(.29-i*.023)+.024*t,b=a+t*.49*sin(i*7);
            const mid=.044*i+len*sin(t*(1.89+.28*cos(4*i)));
            const fold=.004*Math.exp(-abs(f-.5)*22)+.006*sin(8*t+i+3*f)*abs(f-.5)*2;
            return [d*cos(b)-u*sin(b),mid+u*u*7+.009*cos(f*2*PI)*t+fold*sin(PI*t),d*sin(b)+u*cos(b),
                0,.22+.47*t+.14*f+.085*sin(i),1];
        });
    }
    if(rape) {
        for(let i=0;i<7;i+=coarse?2:1) {
            const a=i*2.4, h=.99-.052*i, reach=.028+i*.026;
            strip(1,near?10:4,(t,f)=>{
                const d=t*reach,b=f*2*PI;
                return [d*cos(a)+.003*cos(b),h-.32+t*.32,d*sin(a)+.003*sin(b),0,.74];
            });
            for(let j=0;j<10;j+=coarse?3:1) {
                const angle=j*2.4, dist=reach*(1-j*.012/.32);
                const x=dist*cos(a),z=dist*sin(a),y=h-.012*j;
                const dx=.016*sin(angle),dz=.016*cos(angle);
                if(near){
                    strip(1,10,(t,f)=>[x+t*dx+.0014*cos(f*2*PI),y+.013*t,z+t*dz+.0014*sin(f*2*PI),0,.91]);
                    for(let k=0;k<4;k++){
                        const b=k*PI/2+angle,reach=.02+.003*sin(k+j);
                        strip(6,3,(t,f)=>{
                            const u=(f-.5)*.019*sin(PI*t**1.45)**.5,d=t*reach;
                            return [x+dx+d*cos(b)-u*sin(b),
                                y+.013+.009*d/.02*sin(b+angle)+.006*t*t+27*u*u,
                                z+dz+d*sin(b)+u*cos(b),.56+.49*t+.12*cos(b),0,-3];
                        });
                    }
                    continue;
                }
                if(!coarse)strip(1,1,(t,f)=>[x+t*dx+.002*f,y+.013*t,z+t*dz+.002*f,0,.91]);
                strip(1,coarse?4:8,(t,f)=>{
                    const b=f*2*PI, radius=t*(coarse?1.42:1)*(.014+.007*cos(4*b));
                    return [x+dx+radius*cos(b),y+.013+t*(.006+.009*sin(b+angle)),z+dz+radius*sin(b),
                        .43+.41*t+.16*cos(b),0];
                });
            }
        }
    } else if(!leavesOnly){
        for(let i=0;i<6;i++) {
            const a=i*PI/3+.067*cos(7*i),outer=i%2;
            // The last two rings curl over the lip. This keeps a full
            // fourteen intervals from calyx to rim, even on the inner whorl.
            strip(near?16:coarse?3:8,near?12:coarse?3:8,(v,f)=>{
                const t=near?min(1,v*16/14):v;
                const lip=near?max(0,v*8-7)*PI:0;
                const u=f-.5,b=a+u*(1.69-.34*t)+.083*t*sin(i*13);
                const rim=t**4,notch=Math.exp(-u*u*116)*(.009+.006*cos(i*8));
                const curl=.006*sin(11*f+5*i)+.016*outer;
                const roll=.0017+.0007*sin(f*9+i);
                const d=.007+.071*sin(2.32*t**.72)+.014*t*outer+rim*(curl-.049*u*u)+roll*(1-cos(lip));
                const y=.774+.218*t+rim*(.016*sin(17*i)-.152*u*u-notch+.004*sin(17*f+i))+roll*sin(lip);
                const pigment=(.23+.62*t+.13*sin(PI*f))*(outer?1:.77);
                return [cos(b)*d,y,sin(b)*d,pigment,0,outer?-1:-2];
            });
        }
        strip(1,near?12:5,(t,f)=>[.008*cos(f*2*PI),.78+t*.132,.008*sin(f*2*PI),0,.24+t*.64]);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('vein',new T.Float32BufferAttribute(veins,2));
    g.setAttribute('pigment',new T.Float32BufferAttribute(pigment,3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
}

// Give the open beds a little light from the western sky. Use the same
// pigment and distance falloff on the sculpted flowers and their atlas LOD.
const fieldLight=petalLight+`
    vec3 twilightFill(vec3 dye,float openSky,float depth){
        float blue=smoothstep(.2,.65,nightMix)*(1.-smoothstep(28.,65.,depth));
        return dye*vec3(.085,.099,.146)*blue*(.34+.66*openSky);
    }`;

function gardenMaterial(w){
    const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87});
    mat.onBeforeCompile=s=>{
        Object.assign(s.uniforms,{wind:w.clock,key:w.sunDir,day:w.sunColor,
            duskMix:w.duskMix,nightMix:w.nightMix});
        const vary='varying vec3 botany;\n';
        s.vertexShader=vary+'attribute vec3 pigment; attribute vec2 vein; uniform float wind;\n'+s.vertexShader
            .replace('#include <color_vertex>',`
                #include <color_vertex>
                botany=vec3(vein,pigment.z);
                vColor.rgb=vec3(.064,.218,.046)*pigment.y+instanceColor*pigment.x;
            `).replace('#include <begin_vertex>',`
                #include <begin_vertex>
                vec3 root=instanceMatrix[3].xyz;
                float phase=dot(root.xz,vec2(37.43,23.78));
                float wave=sin(root.x*.83+root.z*.53+wind*1.56)+.4*sin(wind*2.73-root.z);
                if(pigment.z<0. && pigment.z> -2.5){
                    float open=.36+.49*sin(phase)+.18*cos(phase*3.);
                    float fold=vein.y*vein.y*open;
                    transformed.xz*=1.+fold*(pigment.z< -1.5?.51:.91);
                    transformed.y-=.035*fold;
                    transformed.z+=.046*sin(phase*4.)*vein.y;
                }else if(pigment.z>.5){
                    transformed.y+=.071*sin(phase)*vein.y*vein.y;
                    transformed.xz*=1.+.21*cos(phase);
                }
                transformed.x+=.073*cos(phase)*position.y*position.y;
                transformed+=transpose(mat3(instanceMatrix))*vec3(.052,0.,.018)*wave*position.y*position.y;
            `);
        s.fragmentShader=vary+fieldLight+'uniform vec3 key,day;\n'+s.fragmentShader
        .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            // Resolve fine ribs only while they subtend several pixels.
            vec2 veinGrad=vec2(dFdx(botany.x),dFdy(botany.x));
            float width=length(veinGrad);
            vec3 ribAxis=dFdx(-vViewPosition)*veinGrad.x+dFdy(-vViewPosition)*veinGrad.y;
            float ribX=botany.x-.5, blade=step(.5,botany.z);
            float stria=cos(ribX*109.+.65*sin(botany.y*6.))*(1.-smoothstep(.008,.035,width));
            float relief=ribX*exp(-ribX*ribX*650.)*blade*(1.-smoothstep(.035,.12,width));
            normal=normalize(normal+(stria*.044+relief*9.)*ribAxis/max(.0000001,length(ribAxis)));
            roughnessFactor=mix(.66,.51,blade)+.064*stria+.085*abs(ribX);
        `).replace('#include <opaque_fragment>',`
            float x=botany.x,y=botany.y;
            float taper=abs(x-.5);
            float grain=sin(x*109.+.65*sin(y*6.));
            float aa=1.-smoothstep(.008,.037,fwidth(x));
            if(botany.z<0.){
                vec3 light=normalize(mat3(viewMatrix)*key);
                float through=pow(max(0.,-dot(normal,light)),1.35);
                float thin=.13+.52*y*y+.22*smoothstep(.31,.5,taper);
                float cavity=mix(.36,1.,smoothstep(.02,.94,y));
                outgoingLight*=cavity*(1.+.053*grain*aa);
                outgoingLight+=day*diffuseColor.rgb*vec3(1.,.64,.44)*through*thin*(.86-.74*nightMix);
                outgoingLight=petalLight(outgoingLight,diffuseColor.rgb,thin*(.67+.55*through));
            }else if(botany.z>.5){
                float midrib=1.-smoothstep(.012,.045+fwidth(x),taper);
                outgoingLight*=.88+.31*midrib+.074*aa*grain;
                float back=max(0.,-dot(normal,normalize(mat3(viewMatrix)*key)));
                outgoingLight+=day*diffuseColor.rgb*vec3(.69,.44,.16)*back*y*(1.-nightMix);
            }
            outgoingLight+=twilightFill(diffuseColor.rgb,smoothstep(.03,.85,y),length(vViewPosition));
            #include <opaque_fragment>
        `);
    };
    return mat;
}

// A real, many-sided terminal spray. The five petals turn up around a
// carmine throat and each carries a stamen with a warm pollen tip.
function cherrySprig(){
    const data=new MeshData(),turn=new T.Euler();
    function stem(a,b,r){
        const start=data.colors.length;
        const middle=a.clone().lerp(b,.47);
        middle.y+=.087*sin(a.x*14+b.z*11)*a.distanceTo(b);
        middle.z+=.099*cos(a.y*17)*a.distanceTo(b);
        limb(data,[a,middle,b],[r*.76,r*.6,.39*r],3);
        for(let i=start;i<data.colors.length;i+=3){
            data.colors[i]*=.27;
            data.colors[i+1]*=.102;
            data.colors[i+2]*=.071;
        }
        return middle;
    }
    const p=new T.Vector3(),n=new T.Vector3();
    function flower(center,angle){
        turn.set(sin(angle*7)*1.4,cos(angle*13)*1.39,angle);
        const size=.038+.008*cos(angle*9);
        for(let j=0;j<5;j++){
            const a=2*PI*j/5+.054*cos(angle+j);
            const start=data.positions.length/3;
            function pt(u,v,h,r,g,b){
                const x=u*cos(a)-v*sin(a),y=v*cos(a)+u*sin(a);
                p.set(x,y,h).multiplyScalar(size).applyEuler(turn).add(center);
                n.set(-x*.57,-y*.57,1).normalize().applyEuler(turn);
                data.vertex(p,n,u,v,r,g,b);
            }
            pt(0,0,0,.62,.079,.139);
            for(const [u,v] of [[.49,-.35],[.78,-.45],[.96,-.34],[1.01,-.11],[.91,0],
                [1,.14],[.91,.36],[.67,.45],[.42,.31]]){
                pt(u,v,u*u*(.3+.139*sin(angle+j))+.69*v*v,1.04,.62+.36*u,.71+.27*u);
            }
            for(let k=1;k<=8;k++)data.indices.push(start,start+k,start+k+1);
            pt(.36,-.035,.29,1.31,.73,.09);
            pt(.36,.035,.29,1.31,.73,.09);
            data.indices.push(start,start+10,start+11);
            pt(.405,0,.32,1.41,.95,.22);
            data.indices.push(start+10,start+11,start+12);
        }
    }
    let base=new T.Vector3(0,-.44,0);
    for(let i=0;i<10;i++){
        const join=new T.Vector3(.051*sin(i),-.34+i*.082,.046*cos(i));
        stem(base,join,.007-i*.00051);
        const a=i*2.4;
        const tip=join.clone().add(new T.Vector3(.32*cos(a),.073+.062*sin(i),.28*sin(a)));
        const elbow=stem(join,tip,.0039);
        for(let j=0;j<5;j++){
            // Attach the flower stalk to the bend in the twig.
            const t=.29+.166*j;
            const at=t<.47?join.clone().lerp(elbow,t/.47):elbow.clone().lerp(tip,(t-.47)/.53);
            const angle=i*5.21+j*2.4;
            const center=at.clone().add(new T.Vector3(.067*cos(angle),.076*sin(angle),.067*cos(3*angle)));
            stem(at,center,.0015);
            flower(center,angle);
        }
        base=join;
    }
    return data.geometry();
}

// Cards are cut from orthographic Cycles renders of individual specimens.
// Their centres are in three dimensions, including every terminal flower truss.
function nursery(w,atlas) {
    const reds=[0xbc1533,0xe03339,0x971632,0xcf1930,0xeb5140,0xd42926,0xf293a5,0xcb1635];
    const eye={value:new T.Vector3()}, radius={value:w.ultra?3.76:2.41};
    const shoots=[],bloom=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    bloom.onBeforeCompile=s=>{
        Object.assign(s.uniforms,{wind:w.clock,power:w.sunPower,lightColor:w.sunColor,
            duskMix:w.duskMix,nightMix:w.nightMix});
        s.vertexShader='uniform float wind;\n'+s.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 root=instanceMatrix[3].xyz;
            transformed.x+=.016*sin(wind*1.56+root.x*.83+root.z*.53);
        `);
        s.fragmentShader='uniform float power,duskMix,nightMix; uniform vec3 lightColor;\n'+s.fragmentShader
            .replace('#include <opaque_fragment>',`
                float rim=1.-abs(dot(normalize(vViewPosition),normal));
                outgoingLight+=lightColor*diffuseColor.rgb*(.055+.088*rim*rim)*power;
                outgoingLight+=diffuseColor.rgb*(.3+rim*rim)*(duskMix*vec3(.39,.12,.06)
                    +smoothstep(.2,.65,nightMix)*vec3(.109,.067,.158));
                #include <opaque_fragment>
            `);
    };
    const sprays=new T.InstancedMesh(cherrySprig(),bloom,900);
    sprays.instanceMatrix.setUsage(T.DynamicDrawUsage);
    sprays.setColorAt(0,new T.Color());
    sprays.instanceColor.setUsage(T.DynamicDrawUsage);
    sprays.count=0;
    sprays.receiveShadow=true;
    sprays.boundingSphere=new T.Sphere(eye.value,5);
    w.scene.add(sprays);
    const material=new T.ShaderMaterial({
        uniforms:{atlas:{value:atlas},...w.sky,reds:{value:reds.map(color=>new T.Color(color))},
            sprigEye:eye,sprigRadius:radius,blossoms:{value:w.foliageAtlas}},
        side:T.DoubleSide,
        vertexShader:`
            uniform float time,sprigRadius,duskMix,lampMix;
            uniform vec3 sunDir,sprigEye;
            varying vec2 st;
            varying vec3 shade;
            varying vec3 specimen;
            varying vec3 cultivar;
            uniform vec3 reds[8];
            varying float depth,detail;
            ${bankLight}
            void main(){
                bool second=instanceColor.x>=32.;
                float tile=instanceColor.x-(second?24.:0.);
                vec3 root=instanceMatrix[3].xyz;
                float span=instanceMatrix[0].x;
                float h=instanceMatrix[1].y;
                vec3 v=cameraPosition-root;
                float distanceToEye=length(v);
                vec3 right=normalize(vec3(v.z,0.,-v.x)+vec3(.00001,0.,0.));
                vec3 up=normalize(cross(v,right));
                bool tree=tile>=8. && tile<16.;
                float range=length(root-sprigEye);
                bool closeTwig=tree && root.x< -47. && range<10.;
                detail=closeTwig?1.:0.;
                if((second && !closeTwig) || (closeTwig && range<sprigRadius)){
                    gl_Position=vec4(2.,2.,2.,1.);
                    return;
                }
                float crop=tile<8. ? .42 : tree ? .98 : tile<28. ? .75 : .99;
                float aerial=smoothstep(7.,27.,cameraPosition.y);
                if(!tree && tile<28.) span*=1.+.53*aerial;
                float u=(uv.x-.5)*crop;
                float y=uv.y*(tree ? .99 : tile>=28. ? .55 : .98);
                st=(vec2(mod(tile,8.),3.-floor(tile/8.))+vec2(.5+u,y+.005))/vec2(8.,4.);
                float sway=sin(root.x*.83+root.z*.53+time*1.56)+.4*sin(time*2.73-root.z);
                vec3 p=root;
                float curve=1.-4.*dot(position.xy,position.xy);
                vec3 front=v/max(.001,distanceToEye);
                if(tree){
                    float a=instanceMatrix[2].z;
                    vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(u,y-.5);
                    p+=span*(q.x*right+q.y*up+.118*curve*front);
                    if(closeTwig){
                        // Two crossed, bowed fans in the finer 1536px atlas.
                        // Both grow in branch space and stay put as we turn.
                        float yaw=instanceColor.z+a+(second?1.570796:0.);
                        vec3 axis=vec3(cos(yaw),0.,sin(yaw));
                        vec3 bow=vec3(-axis.z,0.,axis.x);
                        p=root+span*(.8*q.x*axis+.84*q.y*vec3(0.,1.,0.)+.096*curve*bow);
                        st=vec2((mod(tile,2.)+uv.x)*.49+.005,.507+uv.y*.486);
                    }
                    p.x+=sway*.021;
                }else{
                    up=normalize(mix(vec3(0.,1.,0.),up,smoothstep(.18,1.,abs(v.y)/distanceToEye)));
                    p+=span*u*right+h*(y-(tile>=28.?.06:.033))*up;
                    p+=span*.073*curve*front*y;
                    p.x+=h*y*y*sway*(tile<8.?.036:.012);
                }
                specimen=vec3(u,y,tile);
                // Use the same cultivar on both sides of the LOD switch.
                int variety=int(abs(dot(root.xz,vec2(167.,89.))))%8;
                cultivar=tile<20.?reds[variety]:(variety%3==0?vec3(1.,.66,.071):vec3(1.,.423,.006));
                shade=vec3(instanceColor.y*mix(.41,1.,smoothstep(.015,.79,y))*(1.+.22*aerial));
                if(tree){
                    // Orient the broad lighting lobe around the actual crown.
                    float az=instanceColor.z;
                    vec3 n=normalize(vec3(cos(az),instanceColor.y-.55,sin(az)));
                    float wrap=smoothstep(-.36,1.,dot(n,sunDir));
                    float clusters=sin(root.x*2.7+root.y*2.1)*cos(root.z*2.8-root.y*1.5);
                    wrap=clamp(wrap+.27*clusters,0.,1.);
                    float rim=pow(max(0.,1.-abs(dot(n,front))),2.);
                    float through=max(0.,dot(-front,sunDir));
                    shade=instanceColor.y*mix(vec3(.51,.43,.54),vec3(1.13,1.11,1.13),wrap);
                    shade+=vec3(.125,.098,.11)*rim*(.44+through);
                    shade+=duskMix*vec3(.47,.43,.24)*through*(.18+.78*rim+.32*wrap);
                    shade*=.84+.27*abs(dot(normalize(front+right*u+up*(y-.5)),sunDir));
                    shade*=.95+.22*curve;
                    // A little transmitted amber under each lamp-side spray.
                    vec3 d=root-bankLight(root.x);
                    shade+=lampMix*vec3(1.65,.48,.071)*exp(-.42*dot(d,d));
                }else if(tile<24.){
                    float key=dot(sunDir,right);
                    shade*=.85+.35*y+.37*key*position.x;
                }else if(tile>=28. && root.z>=-45.){
                    shade*=vec3(1.34,1.81,.84);
                }
                if(tile>=28. && root.z< -45.)shade=vec3(.12,.185,.069)*instanceColor.y;
                depth=distanceToEye;
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas,blossoms;
            uniform vec3 sunColor,horizon;
            ${fieldLight}
            varying vec2 st;
            varying vec3 shade;
            varying vec3 specimen;
            varying vec3 cultivar;
            varying float depth,detail;
            void main(){
                vec4 c=texture2D(atlas,st,-.38);
                if(detail>.5){
                    c=texture2D(blossoms,st,-.68);
                    c.rgb=pow(c.rgb/max(.01,c.a),vec3(2.))*.79;
                }
                if(c.a<mix(.29,.20,smoothstep(6.,28.,cameraPosition.y))) discard;
                vec3 pigment=c.rgb;
                float tile=specimen.z;
                float u=specimen.x,y=specimen.y;
                float value=dot(pigment,vec3(.24,.62,.14));
                if(tile>=8. && tile<16.){
                    // Keep the twig ink and lift only the translucent petals.
                    float petal=smoothstep(.055,.25,value);
                    pigment=mix(pigment,vec3(.028+.98*value)*vec3(1.09,.96,1.),petal);
                }else if(tile<28.){
                    float flower=smoothstep(.65,.81,y)*smoothstep(.78,1.14,pigment.r/(pigment.g+.003));
                    vec3 leaf=pigment*vec3(.62,.84,.46);
                    float relief=smoothstep(.026,tile<8.?.63:.38,value);
                    vec3 dye=tile<8.?vec3(.97,.51,.012):cultivar;
                    vec3 head=dye*(.37+.91*relief);
                    pigment=mix(leaf,head,flower);
                    if(tile>=24.)pigment=leaf;
                }
                bool tree=tile>=8. && tile<16.;
                float blue=smoothstep(.2,.65,nightMix);
                vec3 skyLight=mix(sunColor,horizon,tree?.24:.13);
                vec3 moon=tree ? vec3(.218,.163,.354) : vec3(.123,.162,.254);
                vec3 color=pigment*shade*mix(skyLight,moon,blue);
                if(tree)color+=pigment*shade*vec3(.051,.128,.203)*duskMix;
                else if(tile<28.){
                    if(tile<24.)color=petalLight(color,pigment*shade,smoothstep(.68,.98,y));
                    color+=twilightFill(pigment*shade,smoothstep(.41,.88,y),depth);
                }
                gl_FragColor=vec4(mix(color,horizon,smoothstep(120.,880.,depth)*.07),1.);
            }`
    });
    const plots=[],groups=new Map(),dummy=new T.Object3D(),tint=new T.Color();
    // A centre row and spine let the truss bow towards the eye while
    // the tips recede. Distant flowers need only two triangles per stem.
    const geometry=new T.PlaneGeometry(1,1,2,2),card=new T.PlaneGeometry();
    function add(x,y,z,span,h,tile,shade,angle=1,azimuth=0) {
        const distant=z< -45;
        const foreground=abs(x-bridgeX)<6 && z>=8 && z<38 || x< -47 && x> -75 && z< -10 && z> -22;
        const flower=tile<8 || tile>=16 && tile<(foreground?28:24);
        const cell=foreground && abs(x-bridgeX)<4 && z>=21 && z<30?1:foreground?2:abs(x-bridgeX)<23?4:8;
        const key=flower? [tile<8?'rape':tile>=24?'leaf':'tulip',cell,floor(x/cell),floor(z/cell)].join('/'):
            distant?'grove':floor(x/14)*1024+floor(z/10);
        if(!groups.has(key)) groups.set(key,[]);
        groups.get(key).push([x,y,z,span,h,tile,shade,angle,azimuth]);
        if(x< -47 && tile>=8 && tile<16){
            const fan='fans';
            if(!groups.has(fan))groups.set(fan,[]);
            groups.get(fan).push([x,y,z,span,h,tile+24,shade,angle,azimuth]);
            dummy.position.set(x,y,z);
            dummy.rotation.set(.56*sin(angle),azimuth,angle,'YXZ');
            dummy.scale.setScalar(span);
            dummy.updateMatrix();
            shoots.push({origin:dummy.position.clone(),matrix:dummy.matrix.clone(),shade});
            dummy.rotation.set(0,0,0);
        }
    }
    function finish(){
        const models=['tulip','rape','leaf'].map(type=>[0,1,2].map(level=>specimen(type==='rape',level,type==='leaf')));
        for(const g of models.flat())w.glbResources.add(g);
        const lit=gardenMaterial(w);
        for(const [key,group] of groups){
            const flowersOnly=typeof key==='string' && key!=='grove' && key!=='fans';
            const batch=new T.InstancedMesh(flowersOnly?card:geometry,material,group.length);
            group.forEach(([x,y,z,span,h,tile,shade,angle,azimuth],i)=>{
                dummy.position.set(x,y,z);
                dummy.scale.set(span,h,angle);
                dummy.updateMatrix();
                batch.setMatrixAt(i,dummy.matrix);
                batch.setColorAt(i,tint.setRGB(tile,shade,azimuth));
            });
            batch.computeBoundingSphere();
            batch.boundingSphere.radius+=2;
            w.scene.add(batch);
            if(!flowersOnly)continue;
            const rape=key.startsWith('rape');
            const forms=models[rape?1:key.startsWith('leaf')?2:0];
            const flowers=new T.InstancedMesh(forms[0],lit,group.length);
            const bounds=new T.Box3();
            group.forEach(([x,y,z,,h,tile,shade],i)=>{
                dummy.position.set(x,(z< -10?y:min(y,field)+furrows(x,z))-.018,z);
                bounds.expandByPoint(dummy.position);
                bounds.expandByPoint(new T.Vector3(x,y+h,z));
                dummy.rotation.y=x*17+z*21;
                const size=rape?.81:.54+.089*cos(x*31+z*36);
                dummy.scale.set(size,h,size);
                dummy.updateMatrix();
                flowers.setMatrixAt(i,dummy.matrix);
                const variety=floor(abs(167*x+z*89))%8;
                tint.setHex(rape?0xffc923:tile<20?reds[variety]:variety%3?0xffae13:0xffd44b);
                flowers.setColorAt(i,tint.multiplyScalar(shade));
            });
            dummy.rotation.y=0;
            flowers.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
            flowers.boundingSphere.radius+=.4; // curled leaf tips and wind travel
            flowers.visible=false;
            flowers.receiveShadow=true;
            w.scene.add(flowers);
            plots.push({batch,flowers,forms,rape,bounds,center:batch.boundingSphere.center});
        }
    }
    return {add,finish,update(camera){
        eye.value.copy(camera.position);
        let used=0;
        for(const {origin,matrix,shade} of shoots){
            if(origin.distanceToSquared(eye.value)>=radius.value**2)continue;
            sprays.setMatrixAt(used,matrix);
            sprays.setColorAt(used++,tint.setRGB(.98,.88,.96).multiplyScalar(.82*shade));
        }
        sprays.count=used;
        if(used)sprays.instanceMatrix.needsUpdate=sprays.instanceColor.needsUpdate=true;
        // Project a cup or a floret into screen pixels. Three's per-pass
        // sphere test also culls the same parcels in the reflected frustum.
        const focal=540*camera.projectionMatrix.elements[5];
        for(const {batch,flowers,forms,rape,center,bounds} of plots){
            const d=max(.2,center.distanceTo(camera.position)-1.6);
            const px=(rape?.029:.085)*focal/d;
            const near=bounds.distanceToPoint(camera.position)<(flowers.geometry===forms[0]?3.43:3.21);
            const fine=px>(rape?14:27)*(flowers.geometry===forms[1] ?.92:1);
            flowers.visible=near || px>(rape?5.45:13)*(flowers.visible?.91:1);
            flowers.geometry=forms[near?0:fine?1:2];
            batch.visible=!flowers.visible;
        }
    }};
}
function prunusBark(w){
    const mat=w.mat('bark',0x957868);
    mat.normalScale.setScalar(1.24);
    mat.vertexColors=true;
    // One linear channel for split bark and horizontal cherry lenticels.
    // The albedo scan and tangent normal remain in the same wood coordinates.
    const n=w.ultra?2048:512, relief=new Uint8Array(n*n).fill(154);
    let seed=26141;
    const r=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const paint=(x,y,v)=>{relief[(floor(x)&(n-1))+n*(floor(y)&(n-1))]=v;};
    for(let i=0;i<n;i++){
        let x=n*r(),y=n*r();
        if(i%3){
            const span=6+n*.057*r()**2;
            for(let j=0;j<span;j++){
                x+=1;
                y+=.42*(r()-.5);
                paint(x,y,72);
                paint(x,y+1,218);
                if(sin(PI*j/span)>.47){
                    paint(x,y-1,45);
                    paint(x,y-2,93);
                    paint(x,y+2,221);
                }
            }
        }else{
            const span=29+n*.182*r()**2;
            for(let j=0;j<span;j++){
                x+=1.72*(r()-.5)+.31*sin(j*.063+i);
                y+=1;
                const depth=sin(PI*j/span);
                paint(x,y,149-114*depth);
                paint(x-1,y,157+57*depth);
                if(depth>.52){
                    paint(x+1,y,43);
                    paint(x+2,y,88);
                    paint(x-2,y,196);
                }
            }
        }
    }
    const grooves=new T.DataTexture(relief,n,n,T.RedFormat);
    grooves.generateMipmaps=true;
    grooves.magFilter=T.LinearFilter;
    grooves.minFilter=T.LinearMipmapLinearFilter;
    grooves.wrapS=grooves.wrapT=T.RepeatWrapping;
    grooves.anisotropy=w.anisotropy;
    grooves.needsUpdate=true;
    w.glbResources.add(grooves);
    const moss=w.texture('moss',1,1,true);
    mat.onBeforeCompile=s=>{
        Object.assign(s.uniforms,{grooves:{value:grooves},lichen:{value:moss}});
        s.vertexShader='attribute float damp; varying float wetBark;\n'+s.vertexShader
            .replace('#include <begin_vertex>','#include <begin_vertex>\nwetBark=damp;');
        s.fragmentShader='uniform sampler2D grooves,lichen; varying float wetBark;\n'+s.fragmentShader
            .replace('#include <map_fragment>',`
                #include <map_fragment>
                float crack=texture2D(grooves,vMapUv).r;
                vec3 stain=texture2D(lichen,vMapUv*vec2(1.,.67)).rgb;
                diffuseColor.rgb*=max(.28,1.+1.95*(crack-.6));
                diffuseColor.rgb=mix(diffuseColor.rgb,stain*vec3(.115,.143,.053),
                    .68*smoothstep(.36,.82,stain.g*wetBark));
            `).replace('#include <roughnessmap_fragment>',`
                #include <roughnessmap_fragment>
                roughnessFactor=clamp(roughnessFactor+.27*(.6-crack)-.1*wetBark,.45,1.);
            `);
    };
    return w.enhanceMicroDetail(mat,{tile:.34,normal:.24,contrast:.42,range:13});
}

// Each survey mesh contains disconnected caps and UV-unwrapped tubes.
// Collect complete rings by their common V, omitting the duplicate seam.
// Fitting in world metres after the arching transform preserves both fork
// and blossom anchors without stretching the bark with the original tree.
function rebuildTree(w,geometry,transform,x,z,bark){
    const {position,uv}=geometry.attributes,indices=geometry.index.array;
    const links=Array.from({length:position.count},(_,i)=>i);
    const find=i=>links[i]===i?i:(links[i]=find(links[i]));
    for(let i=0;i<indices.length;i+=3){
        const first=find(indices[i]);
        links[find(indices[i+1])]=links[find(indices[i+2])]=first;
    }
    const parts=new Map(), data=new MeshData();
    data.ground=soil(x,z);
    for(let i=0;i<links.length;i++){
        const key=find(i);
        if(!parts.has(key))parts.set(key,[]);
        parts.get(key).push(i);
    }
    function branch(points,widths,sides){
        const offset=data.uvs.length;
        roundedLimb(data,points,widths,sides);
        const turns=Math.ceil(2*PI*widths[0]/.64);
        for(let i=offset;i<data.uvs.length;i+=2){
            // roundedLimb wraps twice around a mature branch and advances
            // V by .68 per metre. Use whole repeats to close the seam.
            data.uvs[i]*=turns/(sides>=10?2:1);
            data.uvs[i+1]/=.68*.64;
        }
    }
    for(const vertices of parts.values()){
        if(vertices.length<20)continue; // planar end caps
        const rings=new Map();
        for(const i of vertices){
            const v=uv.getY(i);
            if(!rings.has(v))rings.set(v,[]);
            rings.get(v).push(i);
        }
        const points=[],widths=[];
        for(const [,ring] of [...rings].sort(([a],[b])=>b-a)){
            ring.sort((a,b)=>uv.getX(a)-uv.getX(b));
            const pts=ring.slice(1).map(i=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(transform));
            const center=pts.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(pts.length);
            points.push(center);
            widths.push(pts.reduce((s,p)=>s+p.distanceTo(center),0)/pts.length);
        }
        const trunk=widths[0]>.28;
        if(trunk){
            points[0].y-=.13;
            widths[0]*=1.15;
            widths[1]*=1.07;
            // Buttresses emerge underneath the first fork and taper into
            // the soil. Follow the embankment height at the river side.
            for(let j=0;j<8;j++){
                const a=2.4*j+.31*x, d=.77+.33*abs(sin(j*17+x));
                const p=(t,h)=>{
                    const angle=a+.16*t+.19*sin(5*t+j);
                    const u=x+d*t*cos(angle),v=z+d*t*sin(angle);
                    return new T.Vector3(u,soil(u,v)+h,v);
                };
                branch([points[1].clone().lerp(points[2],.15),p(.24,.16),p(.51,.023),p(.79,-.03),p(1,-.1)],
                    [.192,.149,.098,.053,.016],16);
            }
            // A healed pruning spur breaks the smooth vertical silhouette.
            const scar=points[1].clone().lerp(points[2],.53);
            branch([scar,scar.clone().add(new T.Vector3(-.26,.06,-.14)),
                scar.clone().add(new T.Vector3(-.35,.116,-.202))],[.14,.113,.073],20);
        }
        branch(points,widths,trunk?40:widths[0]>.1?24:12);
    }
    w.mesh(data.geometry(),bark);
}

function avenue(w,root,chart,add,bark) {
    const r=w.rng, placement=new T.Object3D(), point=new T.Vector3();
    const habits=Array.from({length:5},()=>[]);
    for(const [i,x,y,z,angle] of chart.trees){
        // Keep the end of the existing bridge-to-levee rail clear of the
        // outer trunk, outside the original camera's field of view.
        const portal=x===-6079, nearEnd=x===-6728;
        const shift=nearEnd ? .82 : portal ? .78 : 0;
        habits[i].push([x/100+shift,y/100,z/100-(portal ? .2 : 0),angle/1000,portal,nearEnd]);
    }
    for(let i=0;i<5;i++){
        const wood=root.getObjectByName('Bark'+i);
        wood.updateMatrix();
        const stems=new T.InstancedMesh(wood.geometry,wood.material,habits[i].length);
        stems.castShadow=true;
        stems.receiveShadow=true;
        const tips=chart.trusses.filter(t=>t[0]===i);
        let count=0;
        habits[i].forEach(([x,y,z,angle,portal,nearEnd])=>{
            placement.position.set(x,y,z);
            // The two old trees at the bridge arch over the walkway. Turn
            // the entire scaffolds, including their terminal flower trusses.
            const turn=portal ? .58 : nearEnd ? 2.6 : 0;
            placement.rotation.set(portal ? -.125 : 0,
                angle-Math.atan2(.8285,.56)+turn,portal ? -.14 : 0,'ZXY');
            const width=portal ? .91 : nearEnd ? .93 : 1;
            placement.scale.set(width,portal || nearEnd ? 1.36 : 1,width);
            placement.updateMatrix();
            // Lift the water-facing sprays as a unit while the low sprays
            // on the dry bank sweep down towards the split rail.
            if(portal){
                const m=placement.matrix.elements;
                m[1]+=.34*m[2];
                m[9]+=.34*m[10];
            }
            const world=placement.matrix.clone().multiply(wood.matrix);
            if(x< -50)rebuildTree(w,wood.geometry,world,x,z,bark);
            else stems.setMatrixAt(count++,world);
            w.block(x,z,.75,.75,y,y+2.9);
            for(const [,a,b,c,dx,dy,dz] of tips){
                point.set(a+.08*dx,c+.08*dz,-b-.08*dy).multiplyScalar(.001).applyMatrix4(placement.matrix);
                const shade=(.48+.72*T.MathUtils.smoothstep(point.y-y,1.4,7.4))*(.80+.40*r());
                const size=1.02+r()*.29;
                add(point.x,point.y,point.z,size,size,8+floor(8*r()),shade,Math.atan2(dy,dz)+r()*.9,Math.atan2(point.z-z,point.x-x));
            }
        });
        stems.count=count;
        root.remove(wood);
        root.add(stems);
    }
}

function fields(w,chart,add) {
    const r=w.rng, path=x=>abs(x-bridgeX)<1.07+.12*sin(x*1.52)+r()*.16;
    function flower(x,y,z,h,tone) {
        if(path(x))return;
        const tile=(tone<0?24:tone?20:16)+floor(r()*4);
        add(x,y,z,.58+r()*.18,(h+(tone<0?-.03:.074))/.883,tile,.83+r()*.38);
    }
    for(const [x,y,z,dx,dy,dz,tone] of chart.tulips)
        flower(x*.01+dx*.00065,y*.01,z*.01+dz*.00065,dy*.001,tone);
    for(const [x,y,z,h] of chart.rape){
        if(!path(x*.01)) add(x*.01,y*.01,z*.01,1.46+r()*.26,(h*.001+.14)/.883,floor(8*r()),.9+r()*.34);
    }
    // Continue the plantings past the limits of the 68 mm camera. Leave a
    // footpath along the axis of the bridge and gaps at the ends of the rows.
    for(let row=0;row<19;row++){
        const edge=-87+sin(row*.7)*1.9;
        for(let x=edge;x< -36;x+=.204){
            const z=7.7+row*1.52+.18*r();
            const across=(x+63.76)*.56+(z-43.225)*.8285;
            const along=(x+63.76)*.8285-(z-43.225)*.56;
            if(abs(across)<along*.312+4.8 && along>10 && x>-56)continue;
            if(x>-57 && along<30 && abs(across)<along*.31+4.9)continue;
            if(path(x)||r()<.08)continue;
            for(let k=0;k<5;k++){
                const a=x+.15*r(),b=z+.223*k+.09*r();
                flower(a,field,b,.32+r()*.22,r()<.37?-1:(row<3+.38*sin(x*.41)||row>12+sin(x*.23))?1:0);
            }
        }
    }
    // Repeat small, irregular parcels beyond the photographed wedge. Rotate
    // the cultivation lines slightly so their ends follow the field boundary.
    for(let row=0;row<17;row++){
        const end=44+3*sin(row*1.1)+r()*3;
        for(let x=-45;x<end;x+=.26){
            const z=8.25+row*1.56+.025*x;
            const across=(x+63.76)*.56+(z-43.225)*.8285;
            const along=(x+63.76)*.8285-(z-43.225)*.56;
            if(abs(across)<along*.312+4.35 && along>10)continue;
            if(x< -36 || r()<.065+.058*cos(x*.72+row*.75))continue;
            const rape=row>10+.8*sin(.17*x) && x<32+4*cos(row);
            for(let i=0;i<4;i++){
                const a=x+.14*r(),b=z+i*.32+.14*r();
                if(rape) add(a,field,b,1.49+r()*.35,1.14+r()*.43,floor(8*r()),.86+r()*.33);
                else flower(a,field,b,.36+r()*.19,r()<.27?-1:row>3 && row<7?1:0);
            }
        }
    }
    for(const side of [-1,1])for(let i=0;i<250;i++){
        const z=12+i*.105,x=bridgeX+side*(1.22+.38*r());
        if(sin(z*1.3+side)>.72)add(x,field,z,1.46,.91+r()*.28,floor(r()*8),1);
        else flower(x,field,z,.46+r()*.17,r()<.24?1:0);
    }
    // Side plots follow the farm lanes beyond the viewing deck.
    for(const [cx,cz,n] of [[-108,9,16],[53,10,14],[-84,51,11],[-39,54,8]]){
        for(let i=0;i<n;i++)for(let j=0;j<92;j++)for(let k=0;k<4;k++){
            const x=cx+j*.21+r()*.09,z=cz+i*1.28+k*.251+r()*.15;
            if(i%7===0)add(x,field,z,1.44,.81+r()*.47,floor(r()*8),.87+r()*.21);
            else flower(x,field,z,.37+r()*.21,i%7<4?1:0);
        }
    }
    for(let j=0;j<10400;j++) {
        const x=r()*202-105;
        const v=j%5===0?37.8+r()*1.28:53.29+r()*3.26;
        if(abs(x-bridgeX)<1.6 || sin(.71*x+v)+cos(.211*x-2*v)+r()<-.92)continue;
        const z=station-v;
        add(x,soil(x,z)-.046,z,.66+r()*.48,.51+.52*r(),28+floor(4*r()),.24+r()*.29);
    }
    for(const [x,y,z] of chart.grove){
        const h=1.55+r()*3.1;
        for(let i=0;i<4;i++) add(x*.1+r()*2,y*.1,z*.1+r()*2,4.5,h*2,28+floor(r()*4),.75+r()*.56);
    }
}

// The lower stalks sit in shadow. Each blade folds outward from a compact
// root. Small flowers share that root so they stay put on the steep slope.
function tussock(bloom) {
    const p=[],c=[],indices=[];
    function vertex(x,y,z,r,g,b){
        p.push(x,y,z);
        c.push(r,g,b);
    }
    for(let i=0;i<10;i++){
        const a=2.4*i,dx=cos(a),dz=sin(a),d=.04+.007*i;
        const k=p.length/3,h=.21+.085*cos(i*7);
        for(const side of [-1,1]){
            vertex(.29*d*dx-.009*side*dz,0,.29*d*dz+.009*side*dx,.025,.062,.009);
            vertex(.75*d*dx-.006*side*dz,.68*h,.75*d*dz+.006*side*dx,.16,.36,.035);
        }
        vertex(1.73*d*dx,h,1.73*d*dz,.41,.61,.094);
        indices.push(k,k+1,k+2,k+1,k+3,k+2,k+1,k+4,k+3);
    }
    if(bloom){
        const k=p.length/3;
        for(const s of [-1,1]){
            vertex(.003*s,0,0,.04,.09,.01);
            vertex(.003*s,.36,0,.25,.45,.055);
        }
        indices.push(k,k+1,k+2,k+1,k+3,k+2);
        for(let i=0;i<8;i++){
            const a=i*PI/4,dx=cos(a),dz=sin(a),b=p.length/3;
            vertex(0,.36,0,1,.58,.05);
            for(const s of [-1,1])vertex(.018*dx-.009*s*dz,.364,.018*dz+.009*s*dx,1,.84,.99);
            vertex(.032*dx,.372,.032*dz,1,1,1);
            indices.push(b,b+1,b+2,b+1,b+3,b+2);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
}

function springBank(w,add) {
    // A private stream keeps all surveyed plantings and terrain unchanged.
    let seed=91753;
    const r=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
    const lush=gardens({scene:w.scene,rng:r});
    const pose=new T.Object3D(),tint=new T.Color(),details=[];
    function scatter(geometry,material,count,place){
        const mesh=new T.InstancedMesh(geometry,material,count);
        let used=0;
        for(let i=0;i<count;i++){
            pose.rotation.set(0,2*PI*r(),0,'YXZ');
            if(!place(i))continue;
            pose.updateMatrix();
            mesh.setMatrixAt(used,pose.matrix);
            mesh.setColorAt(used++,tint);
        }
        mesh.count=used;
        mesh.receiveShadow=true;
        mesh.computeBoundingSphere();
        w.scene.add(mesh);
        details.push(mesh);
    }
    // The denser meadow follows the dry side of the levee. Break up the
    // river-side rushes with smaller islands that leave the landing clear.
    for(let i=0;i<4700;i++){
        const x=-86+59*r(),z=-16.46-5.3*r()**1.6;
        if(sin(x*1.34+z*2)+cos(x*.47+z)<-1.36)continue;
        const y=soil(x,z);
        add(x,y-.025,z,.58+.38*r(),.51+.52*r(),28+floor(4*r()),.3+.34*r());
        if(i%36===0)lush.shrub(x,y,z,.36+.61*r());
        if(i%29===0)lush.patch(x,y,z,.35+.42*r());
    }
    for(let i=0;i<109;i++){
        const left=i<73,cx=-79+42*r(),cz=left?-16.58-3.9*r()**2:-13.96+2.7*r();
        if(!left && abs(cx-bridgeX)<2.42)continue;
        const vigor=.65+.35*r();
        for(let j=0;j<11;j++){
            const x=cx+.69*(r()-r()),z=cz+.39*(r()-r());
            const h=(.66+.49*r())*vigor*(left?1:.86);
            add(x,soil(x,z)-.025,z,1.26,h,floor(8*r()),1+.35*r());
        }
        if(!left)lush.patch(cx,soil(cx,cz),cz,.43+.21*r());
    }
    for(let j=0;j<62;j++){
        const x=-63+5.9*r(),z=-16.64-.48*r();
        if(sin(x*3.17)+r()<.06)continue;
        add(x,soil(x,z)-.025,z,1.22,.9+.31*r(),floor(8*r()),1.19);
    }
    lush.finish();
    const blades=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    for(const bloom of [false,true])scatter(tussock(bloom),blades,bloom?470:2450,()=>{
        const x=-73+25*r(), left=r()<.62;
        const z=left?-16.29-2.45*r()**2:-14.43+3.32*r()**1.3;
        if(!left && abs(x-bridgeX)<1.79)return false;
        const h=.51+.49*r()+.42*abs(sin(2*x+z));
        pose.position.set(x,soil(x,z)-.029,z);
        pose.scale.set(1,h,1);
        pose.rotation.x=.4*r()-.2;
        tint.setHex(bloom && r()<.42?0xac94ff:0xfffada).multiplyScalar(.72+.54*r());
        return true;
    });

    // Weathered edging stones disappear into fine shingle. The wind stacks
    // cupped, notched petals along the edges, with a few crossing the track.
    const pebble=new T.IcosahedronGeometry(1,1);
    const rock=pebble.attributes.position;
    for(let i=0;i<rock.count;i++){
        const x=rock.getX(i),y=rock.getY(i),z=rock.getZ(i);
        const q=1+.097*sin(x*6+z*4)*cos(y*5-2*x)+.045*sin(z*7+y);
        rock.setXYZ(i,x*q,y*q,z*q);
    }
    pebble.computeVertexNormals();
    const shingle=w.mat('stone',0xd9d1c5,.54,.38);
    scatter(pebble,shingle,1270,i=>{
        const kerb=i<74, x=kerb?-74+.37*i:-74+27*r();
        const z=kerb?-16.31+.024*sin(x*3):-15.37+(r()-.5)*2.12;
        const size=.008+.031*r()**2;
        pose.position.set(x,crest-(kerb?.038:.001),z);
        if(kerb){
            pose.scale.set(.193+.028*r(),.074+.018*r(),.106+.025*r());
            pose.rotation.y=.22*(r()-.5);
        }else pose.scale.set(size,size*.31,size*.73);
        tint.setScalar(.56+.62*r());
        return true;
    });
    // Gravel washed to the sides of each rut, with sparse small chips on
    // the compacted parts. Independent of the surveyed plants' random stream.
    scatter(pebble,shingle,w.ultra?5800:1900,()=>{
        const side=r()<.5?-1:1,z=12.06+r()*24.5;
        const x=bridgeX+side*(r()<.55?1.27-.43*r()**2:1.18*r());
        const size=.003+.022*r()**2;
        pose.position.set(x,soil(x,z)-size*.08,z);
        pose.scale.set(size,size*(.22+.29*r()),size*(.45+.42*r()));
        tint.setHex(r()<.45?0xb2a084:0xebdfc9).multiplyScalar(.29+.64*r());
        return true;
    });
    const petal=new T.RingGeometry(0,1,16,2).rotateX(-PI/2);
    const pos=petal.attributes.position;
    for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i);
        pos.setXYZ(i,.009*x*(1+.33*z),.003*x*x+.001*z*z,.015*(z>.99?.72:z));
    }
    petal.computeVertexNormals();
    scatter(petal,new T.MeshLambertMaterial({side:T.DoubleSide}),8960,i=>{
        if(i>=8600){
            const x=bridgeX+(r()<.5?1:-1)*(r()<.67?.94+.33*r():r()), z=12.2+23.7*r();
            pose.position.set(x,soil(x,z)+.003,z);
            pose.scale.setScalar(.69+.7*r());
            tint.setHex(r()<.24?0xf4ae31:r()<.26?0xee5249:0xffdee4);
            return true;
        }
        const x=-73+26*r(),s=r()<.51?1:-1;
        const ridge=.95+.084*sin(3*x)+.092*cos(7*x+s);
        const z=-15.34+s*(r()<.22?r():ridge+(r()-r())*.41);
        if(z< -16.17)return false;
        const size=(.87+r()*.78)*(1+.42*cos(x*2.5+z));
        pose.position.set(x,crest+.002+r()**2*.009,z);
        pose.scale.setScalar(size);
        tint.setHex(r()<.3?0xffb8ce:0xffe9ef).multiplyScalar(.68+.44*r());
        return true;
    });
    return camera=>{
        const near=details[0].boundingSphere.distanceToPoint(camera.position)<21*camera.projectionMatrix.elements[5];
        for(const mesh of details)mesh.visible=near || mesh.boundingSphere.distanceToPoint(camera.position)<12;
    };
}

function valley(w) {
    const xs=Array.from({length:721},(_,i)=>(i-360)*5);
    // Subdivide only the field lane. Its four edges meet the flat survey.
    const rows=[...profile].reverse();
    rows.splice(-1,0,[station-38,-.028]);
    xs.push(bridgeX-2,bridgeX+2);
    xs.sort((a,b)=>a-b);
    const n=xs.length-1, surface=new T.PlaneGeometry(1,1,n,rows.length-1);
    const {position,uv}=surface.attributes;
    let k=0;
    for(const [v,y] of rows) for(const x of xs) {
        position.setXYZ(k,x,datum+y,station-v+bend(x));
        uv.setXY(k++,x,station-v);
    }
    const start=6*((rows.length-3)*n+xs.indexOf(bridgeX-2));
    const faces=Array.from(surface.index.array);
    faces.splice(start,12); // two survey quads straddle x=-55
    surface.setIndex(faces);
    surface.computeVertexNormals();
    const laneGeo=new T.PlaneGeometry(1,1,80,320);
    const lane=laneGeo.attributes;
    for(let i=0;i<lane.position.count;i++){
        const x=bridgeX+4*lane.position.getX(i);
        const z=lerp(station-37,38,.5-lane.position.getY(i));
        lane.position.setXYZ(i,x,soil(x,z),z);
        lane.uv.setXY(i,x,z);
    }
    laneGeo.computeVertexNormals();
    const turf=new T.MeshStandardMaterial({map:w.texture('moss',1,1,true),
        normalMap:w.texture('soil-n',1.72,1.72),roughnessMap:w.texture('micro',1.72,1.72)});
    const textures={earth:{value:w.texture('soil',1,1,true)},stone:{value:w.texture('stone',1,1,true)},
        grain:w.sky.noiseMap};
    turf.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,textures,{lampMix:w.lampMix,fenceLights:{value:fenceLights}});
        shader.fragmentShader=`
            uniform float lampMix,fenceLights[${fenceLights.length}];
            uniform sampler2D earth, stone, grain;
            ${bankLight}
        `+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec2 p=vMapUv;
                float x=p.x, z=p.y;
                vec2 drift=texture2D(grain,p*.028).rg-.5;
                float n=texture2D(grain,p*.16+drift*.21).r;
                vec3 a=texture2D(map,p*.39+drift*.48).rgb;
                vec3 b=texture2D(map,p.yx*.1-drift*.17).rgb;
                vec3 dirt=texture2D(earth,p*.24+drift*.074).rgb;
                vec3 grass=(a*.57+b*.43)*vec3(.163,.251,.044)*(.9+.8*drift.x+.46*n);
                vec3 farm=grass;
                // Wet paddies, last year's stubble and narrow earthen divisions.
                vec2 lot=p/vec2(43.,25.);
                lot.x+=.35*sin(floor(lot.y)*45.);
                vec2 edge=.5-abs(fract(lot)-.5);
                float crop=texture2D(grain,floor(lot)*.137).g;
                vec3 stubble=mix(vec3(.114,.162,.053),vec3(.38,.302,.107),smoothstep(.28,.74,crop));
                float furrow=smoothstep(.003,.032,min(edge.x,edge.y)+.017*drift.y);
                // Subtle pools of retained moisture break up repeating plots.
                float wet=smoothstep(.35,.74,.41*crop+.59*texture2D(grain,p*.006+.053*drift).g);
                vec3 blades=mix(b,a,.39)*(.82+.29*n);
                farm=mix(dirt*.57,stubble*(.33+blades)*mix(vec3(1.),vec3(.59,.76,.93),wet),furrow);
                float lots=smoothstep(0.,13.,max(max(z-46.,-z-24.),abs(x+10.)-113.));
                float bank=smoothstep(-10.8,-9.7,z+drift.y)*(1.-smoothstep(-7.25,-6.8,z));
                vec3 rock=texture2D(stone,p*vec2(.43,.67)+drift*.11).rgb;
                vec2 block=vec2(x*1.12,z*2.95);
                // Measure before staggering the rows. A half-brick offset is
                // not part of the pixel footprint at a mortar joint.
                float footprint=length(fwidth(block));
                block.x+=.5*mod(floor(block.y),2.);
                vec2 joint=.5-abs(fract(block)-.5);
                float blur=.5*footprint;
                float seam=min(joint.x,joint.y)+.09*(n-.52);
                float stoneEdge=smoothstep(-blur,.075+blur,seam);
                stoneEdge=mix(stoneEdge,.86,smoothstep(.05,.36,footprint));
                float patina=mix(texture2D(grain,floor(block)*.071).x,.5,smoothstep(.22,.87,footprint));
                rock*=vec3(.39,.34,.29)*(.21+.84*stoneEdge)*(.36+patina*1.28);
                grass=mix(grass,rock,bank*(.65+n*.35));
                float dike=min(edge.x*43.,edge.y*25.);
                float rows=sin(p.x*21.+drift.x*1.4);
                float aa=1.-smoothstep(.025,.14,fwidth(p.x));
                farm*=1.+.14*rows*aa;
                float flooded=smoothstep(.43,.68,wet+.11*n)*smoothstep(.45,1.6,dike);
                float grazing=pow(1.-abs(normalize(cameraPosition-vec3(p.x,.53,p.y)).y),3.);
                farm=mix(farm,vec3(.091,.18,.195)+vec3(.13,.21,.29)*grazing,
                    flooded*(.41+.35*n));
                float road=min(abs(mod(z+24.,100.)-50.),abs(mod(x+55.,129.)-64.5));
                farm=mix(dirt*vec3(.68,.58,.46),farm,smoothstep(.96,1.5,road+.4*drift.x));
                grass=mix(grass,farm,lots);
                float lane=abs(z+15.55)-1.21;
                float fieldPath=min(min(abs(z-44.)-1.46,abs(z-39.)-.68),
                    min(abs(x+56.)-1.18,abs(x-72.)-.75));
                if(z>6. && z<46. && x>-122. && x<106.) {
                    lane=min(fieldPath,abs(z-7.2)-.84);
                    if(lane>.4 && z>10. && z<42.)
                        grass*=vec3(.58,.71,.74)*(.53+.31*n);
                }
                float trail=1.-smoothstep(-.15,.265,lane+.43*drift.x+.28*(n-.5));
                vec3 gravel=texture2D(stone,p*2.6+drift*.32).rgb;
                float levee=1.-smoothstep(1.1,1.61,abs(z+15.32));
                trail*=smoothstep(-16.48,-16.19,z);
                float wheel=abs(x+56.+.036*sin(.91*z)+.026*cos(1.7*z));
                float garden=smoothstep(11.6,12.6,z)*(1.-smoothstep(36.7,38.,z))*(1.-smoothstep(1.4,1.7,wheel));
                float rut=garden*(1.-smoothstep(.045,.19,abs(wheel-.52)+.053*(n-.5)));
                float shoulder=garden*smoothstep(.72,1.24,wheel+.09*drift.y);
                float damp=clamp(.2+.37*drift.x+.39*rut+.19*shoulder,0.,1.);
                // A metre-scale colour wash under the granular aggregate.
                // The fine scan and its normal agree at 1761 texels/metre.
                vec3 grit=texture2D(earth,p*1.72).rgb;
                float cavity=1.-smoothstep(.08,.38,dot(grit,vec3(.26,.58,.16)));
                vec3 earthBase=.36*dirt+.44*grit+.20*gravel;
                vec3 track=mix(earthBase*vec3(.65,.51,.36),
                    (.57*earthBase+.43*gravel)*vec3(.55,.48,.4),levee);
                float kerb=levee*(1.-smoothstep(.047,.17,abs(z+16.31-.024*sin(x*3.))));
                float verge=garden*(1.-smoothstep(.014,.076,abs(abs(wheel-.52)-.18)));
                track*=1.-.32*shoulder-.23*damp-.22*cavity-.31*kerb-.144*rut+.083*verge;
                track*=.79+.56*texture2D(earth,p.yx*3.31).g;
                float roots=min(length(p-vec2(-60.01,-13.87)),length(p-vec2(-66.46,-14.03)));
                float contact=1.-smoothstep(.31,.94,roots+.14*(n-.5));
                diffuseColor.rgb*=mix(grass,track,trail)*(1.-.47*contact);
            `).replace('#include <normal_fragment_maps>',`
                #include <normal_fragment_maps>
                normal=normalize(mix(nonPerturbedNormal,normal,trail*(.86-.43*rut)));
                roughnessFactor=mix(.98,roughnessFactor*(1.-.29*damp),trail);
            `).replace('#include <opaque_fragment>',`
                if(z< -9. && z> -20.){
                    vec2 delta=p-bankLight(x).xz;
                    float pool=exp(-.57*dot(delta,delta));
                    float dx=10.;
                    for(int i=0;i<${fenceLights.length};i++)dx=min(dx,abs(fenceLights[i]-x));
                    vec2 fence=vec2(dx,z-(${fenceZ}));
                    pool+=exp(-.62*dot(fence,fence));
                    outgoingLight+=diffuseColor.rgb*vec3(1.8,.69,.28)*pool*lampMix;
                }
                #include <opaque_fragment>
            `);
    };
    w.enhanceMicroDetail(turf,{tile:.39,normal:.28,roughness:.91,contrast:.47,range:14});
    w.mesh(surface,turf,false,true);
    w.mesh(laneGeo,turf,false,true);
}

// Scatter farmsteads along the field divisions. Low gables, dark openings,
// lean-tos and shelter belts break up the plain on the far side of the river.
function hamlets(w) {
    const r=w.rng;
    const walls=[0xc8bda0,0xa4a6a5,0xe1dbce,0x8e7a6e].map(color=>w.mat('plaster',color,3,2));
    const roofs=[0x484b54,0x5f636b,0x40545a,0x77665c,0x679996].map(color=>w.mat('tile',color,4,2));
    const dark=new T.MeshStandardMaterial({color:0x243747,roughness:.29});
    const rooms=[0xffa45a,0xffc581].map((color,i)=>{
        const pane=dark.clone();
        pane.emissive.setHex(color);
        w.glow(pane,0,i?.87:1.48);
        return pane;
    });
    const trim=w.mat('wood',0x584333), sill=w.mat('stone',0xa9a5a2);
    const joinery=w.mat('wood',0x724529,2,1),zinc=w.mat('tile',0x485051,1,4);
    for(const mat of [joinery,zinc,trim,sill])mat.userData.farmTrim=true;
    const lots=[];
    for(let i=0;i<102;i++) {
        const a=i*2.39996, d=163+487*r();
        const cx=d*sin(a),cz=d*cos(a);
        if(abs(cz)<64) continue;
        for(let j=-2;j<=2;j++) {
            const x=cx+j*16,z=cz+r()*11;
            if(abs(z-bend(x))<43 || lots.some(([a,b])=>abs(x-a)<13 && abs(z-b)<10))continue;
            if(abs(x)<145 && abs(z)<151)continue;
            lots.push([x,z]);
            const m=walls[floor(r()*4)],roof=roofs[floor(5*r())];
            const h=2.45+2.38*r(), len=5+r()*5, y=soil(x,z)+h;
            w.box(m,x,y-h*.5,z,len,h,6);
            w.box(m,x,y+.37,z,len,.8,3.5);
            w.box(roof,x,y+1.65,z,len+1.42,.24,.33);
            for(let j=0;j<8;j++) w.box(m,x,y+.11+j*.19,z,len,.2,6.7-.84*j);
            for(const s of [-1,1]) {
                w.box(roof,x,y+.78,z+s*1.79,len+1.3,.28,4.08,s*.44);
                // Vary occupancy without perturbing the planting RNG.
                const home=sin(x*7.1+z*1.4+s*3.9);
                w.box(home<.24?rooms[0]:dark,x+s*(len*.5+.03),y-.99,z,.11,1.23,2.48);
                w.box(home<-.27?dark:rooms[home>.66?1:0],x,y-1.13,z+s*3.05,len*.71,.93,.15);
                w.box(roof,x,y-1.92,z+s*3.45,len*.93,.17,1.25,s*.16);
            }
            if(d<315){
                for(const side of [-1,1]){
                    const eave=z+side*3.68;
                    w.box(joinery,x,y-.16,eave,len+1.34,.19,.17);
                    w.box(zinc,x,y-.13,eave+side*.12,len+1.39,.13,.12);
                    w.box(zinc,x+side*(len/2-.18),y-h/2,eave,.104,h,.11);
                    for(let k=-5;k<=5;k++){
                        const dx=k*len*.096;
                        w.box(joinery,x+dx,y-.21,eave-side*.32,.092,.12,.84,.33*side);
                        w.box(zinc,x+dx,y+.93,z+side*1.79,.058,.061,4.09,.44*side);
                    }
                    for(const dy of [-1.64,-1.12,-.62])
                        w.box(joinery,x,y+dy,z+side*3.16,len*.75,.072,.09);
                    for(const dz of [-1.11,1.11])
                        w.box(joinery,x+side*(len*.5+.11),y-.99,z+dz,.12,1.24,.12);
                    const fence=x+side*(len*.25+.84);
                    w.box(sill,fence,y-h+.36,z+5.08,len*.5,.71,.24);
                    w.box(zinc,fence,y-h+.74,z+5.08,len*.5+.12,.11,.33);
                    w.block(fence,z+5.08,len*.5,.24,y-h,y-h+.8);
                }
                if(j%2===0){
                    const u=x-len*.5-1.66;
                    w.box(walls[3],u,y-h+1.11,z,3.2,2.28,4.5);
                    w.box(roof,u,y-h+2.31,z,3.66,.22,5,.07);
                    w.box(dark,u,y-h+1.04,z+2.28,2.3,1.99,.11);
                    for(let k=-3;k<=3;k++)w.box(joinery,u+k*.32,y-h+1,z+2.36,.24,1.96,.075);
                    w.block(u,z,3.2,4.5,y-h,y-h+2.8);
                }
                w.box(sill,x,y-h+.16,z,len+.17,.39,6.15);
                for(const sign of [-1,1]){
                    const end=x+sign*(len/2+.064);
                    w.box(trim,end,y+.12,z,.15,.2,6.48);
                    w.box(trim,end,y-1.61,z,.22,.13,2.81);
                    for(let k=-2;k<=2;k++)w.box(trim,end,y-.99,z+.59*k,.13,1.28,.064);
                    for(let k=-3;k<=3;k++)w.box(trim,x+len*k*.116,y-1.13,z+sign*3.14,.083,1.12,.11);
                    for(const side of [-1,1])w.box(trim,end,y-h/2,z+side*2.95,.154,h,.17);
                    for(let k=0;k<5;k++)w.box(trim,end,y+.4+k*.13,z,.14,.068,1.26);
                }
                w.box(trim,x,y-h+1.05,z+3.16,1.22,2.1,.18);
                w.box(roof,x,y-h+2.24,z+3.52,1.88,.19,1.17,.18);
                w.box(sill,x,y-h+.13,z+3.5,1.54,.25,.93);
            }
            w.block(x,z,len+1.3,8,field,y+1.84);
            if(r()<.53) w.tree('cedar',x+6.9,field,z-4,5+6*r(),0x485341,0);
        }
    }
}

// Field lanes continue behind the view deck. Glazed roofs are bent around a
// shared set of ribs, with full-height end walls and a door on each gable.
function marketGarden(w) {
    const tin=w.mat('stone',0x858683);
    const glass=new T.MeshLambertMaterial({color:0xb6c9c4});
    const frame=new T.MeshLambertMaterial({color:0xece4c8});
    const cable=new T.MeshLambertMaterial({color:0x4d5048});
    const gate=w.mat('wood',0x4f5958,2,1);
    for(const [cx,cz,count] of [[-111,101,3],[45,114,2],[63,-135,3]]) {
        for(let i=0;i<count;i++) {
            const x=cx+7*i,z=cz+5*sin(i*3.7);
            const shell=new T.CylinderGeometry(2.61,2.61,19,16,1,false,-PI*.5,PI);
            shell.rotateX(-PI*.5);
            const house=w.mesh(shell,glass);
            house.position.set(x,field+.49,z);
            w.block(x,z,5.32,19.5,field,field+3.14);
            w.box(tin,x,field+.23,z,5.2,.52,19);
            for(const side of [-1,1]) {
                w.box(gate,x,field+1.13,z+9.52*side,1.93,2.26,.068);
                w.box(frame,x,field+1.13,z+9.57*side,.063,2.26,.075);
                w.box(frame,x+side*2.61,field+.55,z,.075,.098,19);
            }
            for(let j=0;j<=10;j++) for(let k=0;k<12;k++) {
                const arch=a=>[x+2.62*cos(a),field+.49+2.62*sin(a),z-9.5+j*1.9];
                w.beam(frame,arch(k*PI/12),arch((k+1)*PI/12),.044,.044,5);
            }
        }
        for(let i=0;i<12;i++) {
            const x=cx-12+i*3.9,z=cz+19+1.73*sin(i*1.87);
            w.tree('cedar',x,soil(x,z),z,5.3+3.1*(.5+.5*cos(i*1.4)),0x475a32,0);
        }
    }
    for(const z of [75,-76]) {
        for(let x=-164;x<=164;x+=41) {
            w.beam(tin,[x,field-.11,z],[x,7.97,z],.128,.095);
            w.box(cable,x,7.58,z,.12,.106,2.71);
            w.block(x,z,.28,.28,field,8);
            for(const side of [-1,1]) {
                const line=z+side*1.12;
                w.box(frame,x,7.73,line,.124,.31,.12);
                if(x===164) continue;
                const wire=t=>[x+t*41,7.81-2.49*t*(1-t),line];
                for(let j=0;j<8;j++) w.beam(cable,wire(j/8),wire((j+1)/8),.018,.018,4);
            }
        }
    }
}

// Field access lanes bridge the irrigation channel at regular crossings.
function irrigation(w){
    const stone=w.mat('stone',0x837d70,5,1),earth=w.mat('soil',0x967652,7,2);
    const water=new T.MeshStandardMaterial({color:0x638d94,roughness:.17,metalness:.26});
    const verge=gardens(w);
    for(const z of [48.5,77.3,-51.5]){
        for(let i=-9;i<=9;i++){
            const x=i*16,y=soil(x,z);
            w.box(water,x,y+.026,z,16,.031,1.43);
            for(const side of [-1,1]){
                w.box(stone,x,y+.081,z+side*.73,16,.21,.15);
                w.box(earth,x,y+.044,z+side*1.07,16,.136,.55);
            }
            if(i%4===0 || i===-3)w.box(stone,x,y+.202,z,3.55,.066,3.2);
            for(let j=0;j<15;j++){
                const v=z+(j%2?1:-1)*(.88+.48*w.rng());
                const u=x+16*w.rng()-8;
                if(abs(x-u)<2 && (i%4===0 || i===-3))continue;
                verge.patch(u,y+.084,v,.18+.39*w.rng());
            }
        }
    }
    verge.finish();
}

// Preserve both boundary rows when reducing the distant relief grid.
function ridgeLevels(w,mesh){
    const g=mesh.geometry,{widthSegments:n,heightSegments:m}=g.parameters;
    const low=new T.BufferGeometry(),indices=[];
    for(const [key,attr] of Object.entries(g.attributes))low.setAttribute(key,attr);
    for(let j=0;j<m;j+=2)for(let i=0;i<n;i+=2){
        const a=j*(n+1)+i,b=a+min(2,m-j)*(n+1),d=min(2,n-i);
        indices.push(a,b,a+d,b,b+d,a+d);
    }
    low.setIndex(indices);
    w.glbResources.add(low);w.glbResources.add(g);
    return camera=>{mesh.geometry=camera.projectionMatrix.elements[5]>2.4?g:low;};
}

function floodplain(w){
    w.soil=soil;
    valley(w);
    const start=w.scene.children.length;
    tateyama(w);
    // The outer chain is procedural. All twelve sectors share one shader.
    const spurs=w.scene.children[start].material;
    Object.assign(spurs.uniforms,{duskMix:w.duskMix,nightMix:w.nightMix});
    spurs.fragmentShader='uniform float duskMix,nightMix;\n'+spurs.fragmentShader
        .replace('vec3 slope=mix(rock,ice,snow);',`
            float blue=smoothstep(.2,.65,nightMix);
            ice=mix(ice,vec3(.41,.175,.22)+sunColor*(.16+1.1*facet+.44*veins),duskMix);
            ice=mix(ice,sunColor*(.13+.21*facet+.09*veins),blue);
            rock*=mix(vec3(1.),vec3(.65,.36,.47),duskMix);
            rock*=mix(vec3(1.),vec3(.043,.066,.14),blue);
            vec3 slope=mix(rock,ice,snow);`);
    const relief=[];
    // The DEM supplies the snowy eastern skyline. Let the surrounding
    // foothills descend into its basin with a smooth angular transition.
    for(const range of w.scene.children.slice(start)){
        const {position,uv}=range.geometry.attributes;
        for(let i=0;i<position.count;i++){
            // Restore the outer snowy spur above the meadows on the far
            // side of the bridge, beyond the eastern DEM's field of view.
            const u=uv.getX(i);
            const spur=smoothstep(u,.169,.206)*(1-smoothstep(u,.243,.287));
            const ribs=.63+.24*cos(225*u)+.084*sin(686*u)+.051*sin(1556*u);
            const scale=lerp(.07,.83,smoothstep(abs(u),.135,.286))+spur*ribs*.72;
            position.setY(i,alpineFoot(position.getX(i),position.getY(i)*scale,position.getZ(i)));
        }
        range.geometry.computeVertexNormals();
        relief.push(ridgeLevels(w,range));
    }
    // Overlapping wooded ridges screen the toes of the DEM and the
    // alluvial plain, including from the upper flight limit.
    const sectors=1440,rows=76;
    const hills=new T.PlaneGeometry(1,1,sectors,rows);
    const {position,uv}=hills.attributes;
    const colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
    const tint=new T.Color(),shade=new T.Color(0x203f47),sun=new T.Color(0x738f91);
    const planting=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=sectors;i++){
        const a=2*PI*(i%sectors)/sectors,t=j/rows,r=1170-555*t+26*sin(a*11+t*6);
        const phase=a+.037*sin(12*t+11*a)+.013*cos(35*a+6*t);
        const folds=.48+.23*sin(23*phase)+.16*cos(37*phase+5*t)+.09*cos(79*phase)+.04*sin(205*phase);
        const foothill=lerp(.37,.92,smoothstep(abs(a-2.165),.28,.91));
        const gully=abs(sin(73*phase+3*sin(9*t+17*a)))**.47;
        const shelf=sin(PI*t)**1.2*(.81+.19*cos(17*t+13*a));
        const ravine=abs(sin(126*phase+3*cos(52*a+12*t)))**.57;
        const crag=3.1*sin(304*a+19*t)*cos(52*t+97*a)+1.5*sin(537*a+71*t);
        const reliefHeight=foothill*(18+64*folds+26*gully+11*ravine+crag+15*sin(9*a))*shelf-9;
        // A continuous rolling apron spans the low saddles. Its inner edge
        // runs beneath the plain, outside the cultivated lots and windbreaks.
        const toe=735+11*sin(17*a)+6*cos(47*a);
        const apron=5+10*folds+6*gully+3*sin(13*a+7*t)+.35*crag;
        // Carry the back slope up to the DEM, rather than exposing the
        // continuation of the field mesh through the saddle in flight.
        const shoulder=23+14*folds+6*ravine+4*sin(21*a)+.49*crag;
        const slope=max(reliefHeight,lerp(apron,shoulder,smoothstep(r,829,1038)));
        const h=lerp(-18,slope,smoothstep(r,toe,toe+76)*(1-smoothstep(r,1060,1138)));
        // PlaneGeometry winds upward when rows proceed from inside out.
        const x=r*sin(a),z=r*cos(a),id=(rows-j)*(sectors+1)+i;
        position.setXYZ(id,x,h,z);
        uv.setXY(id,x*.042,z*.042);
        tint.copy(shade).lerp(sun,.18+.48*folds+.17*gully).multiplyScalar(.55+.38*folds+.29*gully);
        // Only vertices retained by both index buffers can carry a tree.
        if(i<sectors && j%2===0 && i%2===0 && r<=forestLimit &&
            sin(17*a+t*11)+cos(29*a-7*t)+sin(221*a+43*t)>.53 &&
            sin(i*17+j*11+i*j*.35)>0)
            planting.push([id,7+5*ravine+3*sin(i*12+j)]);
        colors.setXYZ(id,tint.r,tint.g,tint.b);
    }
    hills.setAttribute('color',colors);
    hills.computeVertexNormals();
    for(const [id,size] of planting){
        const x=position.getX(id),y=position.getY(id),z=position.getZ(id);
        if(!Number.isFinite(x+y+z) || y<=soil(x,z)+4 || hills.attributes.normal.getY(id)<.45)continue;
        // Distant cedars lose their subpixel trunks. Seat the lowest sprays
        // in the slope even in that LOD, using the final Float32 vertex.
        w.tree('cedar',x,y-.26*size,z,size,0x385449,0);
    }
    const woodland=new T.MeshLambertMaterial({map:w.texture('moss',1,1,true),vertexColors:true,side:T.DoubleSide});
    woodland.onBeforeCompile=s=>{
        s.uniforms.forest=w.sky.noiseMap;
        s.fragmentShader='uniform sampler2D forest;\n'+s.fragmentShader.replace('#include <map_fragment>',`
            vec2 q=vMapUv;
            vec2 warp=texture2D(forest,q*.046).rg-.5;
            float crown=texture2D(forest,q*.39+.16*warp).r;
            float wet=texture2D(forest,q*.049+.08*crown).g;
            float fissure=abs(sin(23.*atan(q.x,q.y)+4.6*warp.y+1.3*warp.x));
            vec3 leaves=mix(vec3(.28,.49,.41),vec3(1.16,.95,.49),smoothstep(.34,.65,wet));
            float talus=smoothstep(.62,.82,crown*.58+.35*wet+.28*(1.-fissure));
            leaves=mix(leaves,vec3(1.21,1.08,.97),talus);
            diffuseColor.rgb*=leaves*(.19+.86*crown+.45*texture2D(map,q*.71).g)*(.67+.4*fissure);
        `);
    };
    relief.push(ridgeLevels(w,w.mesh(hills,woodland,false,false)));
    const undergrowthStart=w.scene.children.length;
    irrigation(w);
    marketGarden(w);
    hamlets(w);
    const hedge=gardens(w),r=w.rng;
    for(let i=-75;i<=75;i++){
        const x=i*6.7+r();
        if(x< -76 || x>59)w.tree('cherry',x,crest,bend(x)-13.7,7+r()*3,0xffedec,abs(x)<112?1:0);
        if(abs(x)<148 && abs(x-bridgeX)>3){
            const z=bend(x)-18.6-(abs(x+60)<2 ? .55 : 0);
            w.tree('cherry',x,soil(x,z),z,6.5+r()*2,0xffe0e4,abs(x)<93?1:0);
        }
    }
    for(let i=0;i<620;i++){
        const x=r()*346-173,z=bend(x)+(i%2?6.16+r()*.62:-11.94+r()*.69);
        if(abs(x-bridgeX)>1.85)hedge.patch(x,soil(x,z),z,.32+.31*r());
    }
    hedge.finish();
    for(let i=0;i<36;i++){
        const x=-155+i*8.8,z=65+6*sin(x*.061);
        if(abs(x+56)<4 || (i%8)<2)continue;
        w.tree(i%4?'cedar':'cherry',x,field,z,5+5*r(),i%4?0x536334:0xffeaed,1);
    }
    for(let i=0;i<198;i++){
        const a=i*2.4,d=92+582*r(),cx=sin(a)*d,cz=cos(a)*d;
        for(let j=0;j<14;j++){
            const x=cx+j*3,z=cz+9*r();
            if(abs(z-bend(x))<49 || abs(z)<82 && abs(x)<165 || abs(z)<145 && abs(x)<122)continue;
            w.tree('cedar',x,soil(x,z),z,6+r()*9,0x465d37,0);
        }
    }
    const margins=gardens(w);
    for(let i=0;i<36;i++){
        const cx=-155+i*8.8,cz=65+6*sin(cx*.061);
        if(abs(cx+56)<4 || i%8<2)continue;
        for(let j=0;j<45;j++){
            const radius=.38+2.73*r()**2,a=j*2.4;
            const x=cx+radius*sin(a),z=cz+.7*radius*cos(a);
            if(j%11===0)margins.shrub(x,field-.09,z,.43+r()*.62);
            else margins.patch(x,field-.014,z,.26+.49*r());
        }
    }
    for(let i=0;i<820;i++){
        const x=157*sin(i*16.2),z=(i%2?49.9:75.75)+.51*r();
        if(abs(x-64*Math.round(x/64))<2 || abs(x+48)<2)continue;
        margins.patch(x,field,z,.21+r()*.54);
    }
    margins.finish();
    // The fern fans and low bushes cast shadows only when resolved.
    const undergrowth=[];
    for(const group of w.scene.children.slice(undergrowthStart)){
        if(!group.isInstancedMesh || !group.material.alphaTest)continue;
        group.removeFromParent();
        if(group.count){
            const first=w.scene.children.length;
            staticPatches(w,group,24);
            for(const part of w.scene.children.slice(first)){
                part.computeBoundingSphere();
                undergrowth.push(part);
            }
        }else{
            w.glbResources.add(group.geometry);
            w.glbResources.add(group.material);
            w.glbResources.add(group.material.map);
        }
        group.dispose();
    }
    return camera=>{
        relief.forEach(update=>update(camera));
        const zoom=camera.projectionMatrix.elements[5];
        for(const part of undergrowth){
            const d=part.boundingSphere.distanceToPoint(camera.position)/zoom;
            part.visible=d<55;
            part.castShadow=d<21;
        }
    };
}

export function build(w) {
    w.scatterScale.value=.18;
    w.dof={maxFarBlur:.42};
    const relief=floodplain(w);
    channel(w);
    const routes=walks(w);
    const atlas=loadSurfaceTexture(asset('botany.webp'),w,{srgb:true,anisotropy:w.anisotropy});
    const bark=prunusBark(w);
    let updateBeds;
    const planting=loadBin(asset('planting.bin'),w).then(layout);
    w.load(Promise.all([planting,loadGlb(asset('funakawa.glb'),w)]).then(([chart,file])=>{
        w.signal.throwIfAborted();
        const root=file.scene;
        terrain(root,w);
        const plants=nursery(w,atlas);
        avenue(w,root,chart,plants.add,bark);
        fields(w,chart,plants.add);
        const bank=springBank(w,plants.add);
        plants.finish();
        updateBeds=camera=>{plants.update(camera);bank(camera);};
    }));
    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        float cloud=texture2D(noiseMap,domain*vec2(.34,.71)+time*.0006).r;
        sky=mix(horizon,zenith,1.-exp(-h*9.6));
        float veil=smoothstep(.42,.73,.56*cloud+.44*wisps)*smoothstep(.0,.1,h);
        sky+=mix(horizon,sunColor,duskMix*.55)*veil*(.68-.85*nightMix);
        float sunset=duskMix*(1.-smoothstep(.0057,.0063,length(d-sunDir)));
        sky+=sunColor*solarEnergy*(.07*pow(mu,6.)+.43*pow(mu,68.)+1.38*pow(mu,1100.)+14.*sunset);
        gl_FragColor=vec4(sky,1.);`);
    return {
        ...routes,radius:175,ceiling:135,flightMargin:17,landingRadius:22,
        fog:.00071,shadow:[-19,2,3,165],walkFov:54,driftCount:280,
        views:[
            {eye:[-63.77,3.85,43.18],at:[19.089,3.1333,-12.802],fov:16.936,portraitLift:6,portraitYaw:.067},
            {eye:[bridgeX,field+1.58,25.6],at:[bridgeX,1.28,21.4],fov:61},
            {eye:[-64.15,crest+1.58,-15.25],at:[-55.24,2.94,-10.71],fov:65},
            {eye:[-104,57,81],at:[-8,12,-8],fov:49,fly:true}
        ],
        light:[
            [[.35,.82,1.28],0xfff1dd,3.98,1.61,1.08,0xbde2ff,0x3285d8,'dawn'],
            [[.704,.116,-.719],0xffaa61,4.36,1.19,.94,0xf3a38f,0x75588b,'dusk'],
            [[-.42,.67,.55],0x98baff,.84,.87,.74,0x626699,0x151b47,'blue']
        ],
        partition(batches){
            // Beyond the surveyed avenue the stock tree material has its
            // own daylight fill. Match its exposures to the custom trusses.
            const sprays=new Set(w.scene.children.map(o=>o.material).filter(m=>m?.map===w.foliageAtlas));
            for(const m of sprays){
                const prepare=m.onBeforeCompile,key=m.customProgramCacheKey();
                m.customProgramCacheKey=()=>key+' funakawa';
                m.onBeforeCompile=s=>{
                    prepare(s);
                    Object.assign(s.uniforms,{duskMix:w.duskMix,nightMix:w.nightMix});
                    s.fragmentShader='uniform float duskMix,nightMix;\n'+s.fragmentShader
                        .replace('#include <opaque_fragment>',`
                            float blossom=smoothstep(.22,.67,diffuseColor.r);
                            vec3 scale=mix(vec3(.71),vec3(.46,.37,.39),duskMix);
                            scale=mix(scale,vec3(.26,.204,.31),smoothstep(.2,.65,nightMix));
                            outgoingLight*=mix(vec3(1.),scale,blossom);
                            #include <opaque_fragment>`);
                };
            }
            const trim=[];
            for(const group of batches){
                if(!group.material.userData.farmTrim)continue;
                const start=w.scene.children.length;
                staticPatches(w,group,74);
                group.removeFromParent();
                group.dispose();
                for(const part of w.scene.children.slice(start-1)){
                    part.computeBoundingSphere();
                    trim.push(part);
                }
            }
            return camera=>{
                const range=138*camera.projectionMatrix.elements[5];
                for(const part of trim)part.visible=part.boundingSphere.distanceToPoint(camera.position)<range;
            };
        },
        update(t,camera){relief(camera);updateBeds?.(camera);}
    };
}
