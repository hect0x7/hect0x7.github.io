import * as T from 'three';
import { loadBin, loadGlb, loadSurfaceTexture, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=109';
import { district, flowerBatch, streetParts, cutTimber } from './spring-walks.js?v=109';
import { hedgeShoots } from './cherry-avenue.js?v=109';
import { canalReflection, crossing, petals, retainingWall } from './spring-water.js?v=109';
import { noren } from './spring-houses.js?v=109';
import { leaf } from './air.js?v=109';

// Match the master to the existing four-shot camera rail. Blender (x,y,z)
// becomes (x,z,-y) before the uniform scene transform.
const S=1.42, X=-3.60, Y=.8, Z=18.1, waterY=Y-.78*S;
const asset=file=>sceneAssetUrl('02_philosophers_path',file);
const bridgeZ=Z-22.62*S;
const bridgeX=X+3.3725*S;
const bridgeHeight=x=>Y+S*(.129-.019*((x-X)/S-3.4)**2);
// The first tōrō is the hollow lantern in the F76 survey. Each new wick
// sits 1.31 local metres above the base of the turned stone fixture.
const stoneScale=.9;
const bankLights=[6.42,-5.32,-16.7,-27.1].map(z=>new T.Vector3(4.31,Y+1.31*stoneScale,z));
const pathLights=[
    new T.Vector3(X-1.363*S,Y+.837*S,Z-10.23*S),
    ...[-10.34,-20.41,-34.38].map(z=>new T.Vector3(-5.54,Y+1.31*stoneScale,z))
];
const views=[
    {eye:[X-.152730*S,Y+1.443788*S,Z-.88426*S],at:[X+2.8342*S,Y+.5431*S,Z-20.65996*S],
        fov:28.00817,portraitYaw:-.068},
    // Look back down the canal from between the two central posts.
    {eye:[bridgeX,bridgeHeight(bridgeX)+1.58,bridgeZ+.6],at:[bridgeX,.27,bridgeZ+10],fov:60},
    {eye:[2.51,2.81,11.78],at:[7.13,3.41,6.45],fov:59,fly:true},
    {eye:[7.6,30,65],at:[1,2,7],fov:53,fly:true}
];

// Restrict the pools of warm light to their own bank. Keep the texture,
// wet joints and moss visible through the falloff without a row of shadow maps.
function lanternSpill(w,shader,lights) {
    shader.uniforms.lampMix=w.lampMix;
    shader.uniforms.wicks={value:lights};
    shader.fragmentShader=`
        uniform float lampMix;
        uniform vec3 wicks[${lights.length}];
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 surfacePos=cameraPosition-vViewPosition*mat3(viewMatrix);
        float r2=36.;
        for(int i=0;i<${lights.length};i++){
            vec3 offset=wicks[i]-surfacePos;
            r2=min(r2,dot(offset,offset));
        }
        float pool=(1.-smoothstep(4.,29.,r2))/(1.+.52*r2);
        outgoingLight+=lampMix*pool*vec3(1.86,.81,.28)*diffuseColor.rgb;
        #include <opaque_fragment>`);
}

// Use metre charts for grit and a separate, continuous projection for
// colonies. A damp recess stays dark even where the sun reaches the coping.
function canalGranite(w,moss) {
    const granite=w.mat('stone',0xc1baab).clone();
    granite.roughness=.93;
    granite.onBeforeCompile=shader=>{
        lanternSpill(w,shader,bankLights);
        shader.uniforms.lichen={value:moss};
        shader.fragmentShader='uniform sampler2D lichen;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                #include <map_fragment>
                vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 wn=normalize(vNormal)*mat3(viewMatrix);
                vec3 weight=pow(abs(wn),vec3(4.));
                weight/=dot(weight,vec3(1.));
                vec3 p=wp*.78;
                vec3 growth=texture2D(lichen,p.zy).rgb*weight.x+
                    texture2D(lichen,p.xz).rgb*weight.y+texture2D(lichen,p.xy).rgb*weight.z;
                vec3 mineral=texture2D(map,p.zy).rgb*weight.x+
                    texture2D(map,p.xz).rgb*weight.y+texture2D(map,p.xy).rgb*weight.z;
                float water=wp.y-(${waterY.toFixed(5)});
                float wet=1.-smoothstep(-.04,.21,water+.12*(growth.g-.6));
                float recess=smoothstep(2.40,2.79,abs(wp.x-${bridgeX.toFixed(5)}));
                float spore=growth.g+.19*recess+.15*wet-.12*wn.y+.13*(mineral.r-.65);
                float cover=smoothstep(.72,1.065,spore);
                diffuseColor.rgb*=mix(mineral*1.22,vec3(.36,.54,.19)*growth,cover)
                    *(1.-.26*recess)*(1.-.57*wet);
            `).replace('#include <roughnessmap_fragment>',`
                #include <roughnessmap_fragment>
                roughnessFactor=clamp(roughnessFactor+.09*cover-.48*wet,.24,1.);
            `);
    };
    return w.enhanceMicroDetail(granite,{tile:.36,normal:.24,contrast:.34,range:17});
}

// The crossing and towpath follow the original survey stations. Keep the
// baked collision grid, including the open gaps between the two rails.
function shirakawa(w,granite) {
    const {put,finish}=streetParts(w);
    const wood=cutTimber(w,0x956c50,'x'), post=cutTimber(w,0x805d48,'y');
    const ends=cutTimber(w,0xb68f6c,'y'), pin=cutTimber(w,0x65442e,'z');
    const patina=new T.MeshStandardMaterial({color:0x574737,metalness:.61,roughness:.56});
    const joint=w.mat('wood',0x463426),moss=w.mat('moss',0x62613b,1.5,1.5);
    const box=(a,b,c,bevel=.005,grainAxis)=>w.chamferBoxGeo(a,b,c,{bevel,grainAxis,tile:.54});
    const stem=box(.187,1.19,.187,.006), lip=box(.206,.022,.206,.004);
    const cap=box(.218,.051,.218,.008,'y'), dowel=box(.028,.028,.196,.003);
    const peg=new T.CylinderGeometry(.009,.009,.006,24);
    function top(x,y,z,s=1) {
        put(lip,patina,x,y-.008*s,z).scale.setScalar(s);
        put(cap,ends,x,y+.027*s,z).scale.setScalar(s);
        for(const d of sides) put(peg,patina,x+d*.068*s,y+.053*s,z+d*.068*s).scale.setScalar(s);
    }
    const sides=[-1,1], width=.25*S;
    const slab=w.reprojectMetricUV(box(width-.007,.26,1.92*S,.006),{scaleU:1.64,scaleV:1.64});
    const jointGeo=box(.016,.034,1.92*S-.015,.004);
    for(let i=0;i<20;i++) {
        const x=X+(.901+.25*i)*S,y=bridgeHeight(x);
        const slope=Math.atan(-.038*((x-X)/S-3.4));
        put(slab,granite,x+.13*Math.sin(slope),y-.13*Math.cos(slope),bridgeZ,0,0,slope);
        if(i) put(jointGeo,moss,x-width/2,bridgeHeight(x-width/2)-.022,bridgeZ);
    }
    const dx=.9*S, start=X+1.151*S;
    const sill=box(3.65*S,.288*S,.187*S,.007);
    const rails=[.291,.722].map((h,i)=>{
        const breadth=i?.147:.089,height=i?.121:.081;
        return {h:h*S,rail:w.profileRailGeo(dx-.174,breadth,height,
            {bevel:i?.008:.005,crown:i?.014:.006,tile:.54}),
            socket:box(.013,height+.015,breadth+.015,.003)};
    });
    for(const sign of sides) {
        const z=bridgeZ+sign*.83*S;
        put(sill,wood,X+3.401*S,Y-.215*S,z);
        for(let i=0;i<=5;i++) {
            const x=start+i*dx,y=bridgeHeight(x),rise=bridgeHeight(x+dx)-y;
            put(stem,post,x,y+.582,z);
            top(x,y+1.18,z);
            for(const {h,rail,socket} of rails) {
                put(dowel,pin,x,y+h,z);
                if(i===5) continue;
                const a=Math.atan2(rise,dx);
                put(rail,wood,x+dx/2,y+h+rise/2,z,0,0,a).scale.x=1/Math.cos(a);
                for(const inset of [.095,dx-.095])
                    put(socket,joint,x+inset,y+h+rise*inset/dx,z);
            }
        }
    }
    const x=X+1.105*S;
    const fence=box(.175,.835,.182,.005), tenon=box(.023,.023,.184,.002);
    const mortise=box(.094,.092,.014,.004);
    for(const [start,n,step] of [[-4,17,1.48],[24.03,21,1.47]]) {
        const rail=w.profileRailGeo(step*S-.17,.075,.073,{bevel:.006,crown:.009,tile:.55});
        for(let i=0;i<=n;i++) {
            const z=Z-(start+i*step)*S,y=Y+.748+.034*Math.sin(z*5.1);
            put(fence,post,x,y-.415,z);
            top(x,y,z,.914);
            for(const h of [.14,.431]) {
                const v=Y+h*S;
                put(tenon,pin,x,v,z,0,Math.PI/2);
                if(i===n) continue;
                put(rail,wood,x,v,z-step*S/2,0,Math.PI/2);
                for(const inset of [.093,step*S-.093]) put(mortise,joint,x,v,z-inset);
            }
        }
    }
    finish();
}

// GLB packing joins the street by material, splitting vertices at UV seams.
// Recover connected pieces without changing the original collider geometry.
function pieces(node,replace) {
    const geo=node.geometry, {position:p}=geo.attributes, tri=geo.index.array;
    const links=new Int32Array(p.count),ids=new Map(),groups=new Map();
    function root(i) {
        while(links[i]!==i) { links[i]=links[links[i]]; i=links[i]; }
        return i;
    }
    const v=new T.Vector3();
    for(let i=0;i<p.count;i++) {
        const key=v.fromBufferAttribute(p,i).toArray().join('/');
        if(!ids.has(key)) ids.set(key,i);
        links[i]=ids.get(key);
    }
    for(let i=0;i<tri.length;i+=3) {
        const a=root(tri[i]);
        links[root(tri[i+1])]=links[root(tri[i+2])]=a;
    }
    for(let i=0;i<p.count;i++) {
        const k=root(i);
        if(!groups.has(k)) groups.set(k,{box:new T.Box3(),vertices:[]});
        const {box,vertices}=groups.get(k);
        box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld));
        vertices.push(i);
    }
    for(const part of groups.values()) {
        part.removed=replace(part.box.getCenter(new T.Vector3()),part.box.getSize(new T.Vector3()),part.vertices);
    }
    const kept=[];
    for(let i=0;i<tri.length;i+=3) if(!groups.get(root(tri[i])).removed)
        kept.push(tri[i],tri[i+1],tri[i+2]);
    geo.setIndex(kept);
}

// Project each edge midpoint toward the two tangent planes. Sharing the
// displacement across UV seams rounds the fork without opening little cracks.
function roundBark(w,node) {
    const geo=node.geometry, {position,normal,color,uv}=geo.attributes;
    const positions=[],normals=[],colors=[],uvs=[],faces=[],cache=new Map(),weld=new Map();
    const p=[],n=[],c=[],t=[],smooth=[];
    for(let i=0;i<position.count;i++) {
        p[i]=new T.Vector3().fromBufferAttribute(position,i);
        n[i]=new T.Vector3().fromBufferAttribute(normal,i);
        c[i]=new T.Vector3().fromBufferAttribute(color,i);
        t[i]=new T.Vector2().fromBufferAttribute(uv,i);
        const key=p[i].toArray().join('/');
        if(!weld.has(key)) weld.set(key,new T.Vector3());
        smooth[i]=weld.get(key).add(n[i]);
    }
    for(const v of weld.values()) v.normalize();
    function mid(i,j) {
        const key=Math.min(i,j)*position.count+Math.max(i,j);
        if(cache.has(key)) return cache.get(key);
        const k=p.length, ab=p[j].clone().sub(p[i]);
        const delta=smooth[j].clone().multiplyScalar(ab.dot(smooth[j]))
            .addScaledVector(smooth[i],-ab.dot(smooth[i])).multiplyScalar(.125);
        delta.clampLength(0,.028/(S*node.scale.x));
        p.push(p[i].clone().lerp(p[j],.5).add(delta));
        n.push(n[i].clone().add(n[j]).normalize());
        c.push(c[i].clone().lerp(c[j],.5));
        t.push(t[i].clone().lerp(t[j],.5));
        cache.set(key,k);
        return k;
    }
    const ids=geo.index.array;
    for(let i=0;i<ids.length;i+=3) {
        const a=ids[i],b=ids[i+1],d=ids[i+2],ab=mid(a,b),bd=mid(b,d),da=mid(d,a);
        faces.push(a,ab,da,ab,b,bd,da,bd,d,ab,bd,da);
    }
    for(let i=0;i<p.length;i++) {
        p[i].toArray(positions,i*3); n[i].toArray(normals,i*3);
        c[i].toArray(colors,i*3); t[i].toArray(uvs,i*2);
    }
    const rounded=new T.BufferGeometry();
    for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uvs,2]])
        rounded.setAttribute(name,new T.Float32BufferAttribute(data,size));
    rounded.setIndex(faces);
    node.geometry=w.trackGeometry(rounded);
}

function prunus(w,root) {
    const {put,finish}=streetParts(w);
    // Grade the bark with the same uplight as the flower sprays. The
    // canal-facing ridges and undersides catch more than the upper limbs.
    function lightBark(shader) {
        shader.uniforms.washMix=w.washMix;
        shader.fragmentShader='uniform float washMix;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            vec3 trunk=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 barkNormal=normal*mat3(viewMatrix);
            vec3 fill=normalize(vec3(sign(1.19-trunk.x),-.81,.43));
            float bounce=.29+.92*max(0.,dot(fill,barkNormal));
            float falloff=1.-.68*smoothstep(1.,7.8,trunk.y);
            outgoingLight+=washMix*diffuseColor.rgb*vec3(1.14,.65,.46)*bounce*falloff;
            #include <opaque_fragment>`);
    }
    for(const node of root.children) if(/^Prunus\d+_sakura_bark/.test(node.name))
        node.material.onBeforeCompile=lightBark;
    const collar=new T.LatheGeometry([[.147,0],[.129,.12],[.084,.225],[.069,.276],[.073,.293],
        [.069,.307],[.055,.316],[.044,.313],[.038,.302],[.037,.292]].map(a=>new T.Vector2(...a)),28);
    const {position,uv}=collar.attributes;
    for(let i=0;i<position.count;i++) {
        const u=uv.getX(i), y=position.getY(i);
        const taper=1+.049*Math.sin(10*Math.PI*u+14*y)+.031*Math.cos(18*Math.PI*u);
        position.setXYZ(i,position.getX(i)*taper,y,position.getZ(i)*taper);
        uv.setXY(i,u,y*1.8);
    }
    collar.computeVertexNormals();
    const cut=new T.CylinderGeometry(.042,.045,.014,28).translate(0,.293,0);
    const scar=cutTimber(w,0x805d42,'y');
    // Reuse the tree scan and tint. The original texture transform unpacks
    // a whole tree, while the collar has its own metre chart.
    const bark=root.getObjectByName('Prunus0_sakura_bark').material.clone();
    bark.onBeforeCompile=lightBark;
    bark.vertexColors=false;
    bark.color.setRGB(.259,.251,.22);
    for(const key of ['map','normalMap','roughnessMap']) {
        const tex=bark[key]=bark[key].clone();
        tex.repeat.set(1,1);
        tex.offset.set(0,0);
    }
    w.enhanceMicroDetail(bark,{tile:.29,normal:.23,range:14});
    const up=new T.Vector3(0,1,0);
    for(const node of root.children) if(/^Prunus[02]_sakura_bark/.test(node.name)) {
        const {position,normal}=node.geometry.attributes;
        pieces(node,(center,size,ids)=>{
            if(size.length()>.98 || center.y<1.06) return false;
            // A pruning stub has two planar cuts. Decimation can leave just
            // one; the opposite ring still lies behind its plane.
            const planes=new Map();
            for(const i of ids) {
                const key=new T.Vector3().fromBufferAttribute(normal,i).toArray().join('/');
                if(!planes.has(key)) planes.set(key,[]);
                planes.get(key).push(i);
            }
            const flat=[...planes.values()].find(list=>list.length>=3);
            if(!flat) return false;
            const axis=new T.Vector3().fromBufferAttribute(normal,flat[0]).normalize();
            const ref=new T.Vector3().fromBufferAttribute(position,flat[0]).applyMatrix4(node.matrixWorld);
            const rings=[new T.Box3(),new T.Box3()];
            for(const i of ids) {
                const v=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
                rings[Math.abs(v.dot(axis)-ref.dot(axis))<.012?0:1].expandByPoint(v);
            }
            if(rings[1].isEmpty()) return false;
            const diam=rings.map(b=>b.getSize(new T.Vector3()).length());
            const base=diam[0]>diam[1]?0:1;
            const a=rings[base].getCenter(new T.Vector3()),b=rings[1-base].getCenter(new T.Vector3());
            const r=Math.max(.51,Math.min(1.57,diam[base]/.376));
            const d=b.sub(a),height=d.length()/.3;
            if(height<.24) return false;
            d.normalize();
            for(const [g,m] of [[collar,bark],[cut,scar]]) {
                const part=put(g,m,a.x,a.y,a.z);
                part.scale.set(r,height,r);
                part.quaternion.setFromUnitVectors(up,d);
            }
            return true;
        });
        roundBark(w,node);
        w.enhanceMicroDetail(node.material,{tile:.29,normal:.23,range:14});
    }
    finish();
}

// Recut the near façades in place. Read the sash widths and offsets from
// the packed houses to preserve the staggered doors and their glass panes.
function frontage(w,root,fired) {
    const {put,finish}=streetParts(w), profiles=new Map();
    const timber={x:cutTimber(w,0x694d3a,'x'),y:cutTimber(w,0x715542,'y'),z:cutTimber(w,0x604636,'z')};
    const bronze=new T.MeshStandardMaterial({color:0x675046,roughness:.51,metalness:.55});
    const peg=new T.CylinderGeometry(.012,.012,.011,20).rotateZ(Math.PI/2);
    function board(x,y,z,size,tilt=0) {
        const dims=size.toArray().map(a=>Math.round(a*100)/100);
        const axis='xyz'[dims.indexOf(Math.max(...dims))],key=dims.join('/');
        if(!profiles.has(key)) profiles.set(key,w.chamferBoxGeo(...dims,{
            grainAxis:axis,bevel:Math.min(.004,Math.min(...dims)*.067),segments:3,tile:.61}));
        const frame=put(profiles.get(key),timber[axis],x,y,z,0,0,tilt);
        frame.scale.copy(size).divide(new T.Vector3(...dims));
    }
    pieces(root.getObjectByName('Machiya_weathered_planks'),({x,y,z},size)=>{
        // At a grazing angle the original 10 cm deep vertical slats cover
        // the entire aperture. Keep their front edges seated on the rails.
        if(size.x<.125 && size.y>1.5 && size.z<.065) {
            const face=x-size.x*.5;
            size.x=.027;
            board(face+size.x*.5,y,z,size);
            return true;
        }
        if(z<-2.1 || size.x>.48) return false;
        board(x,y,z,size);
        if(size.x>.3 && size.y<.2) {
            // Rebate and dowels in the window rails.
            board(x-size.x*.5,y-.022,z,new T.Vector3(.022,.031,size.z-.052));
            for(const s of [-1,1]) put(peg,bronze,x-size.x*.5-.002,y+.019,z+s*(size.z*.5-.059));
        }
        return true;
    });
    pieces(root.getObjectByName('Tiles_weathered_planks'),({x,y,z},size)=>{
        if(z<-2.1 || size.z>.16 || size.x<.9) return false;
        board(x,y,z,new T.Vector3(.878,.106,.088).multiplyScalar(S),Math.atan(y<6?.34:.398));
        return true;
    });
    // The old end of each roll consists of a short collar and a twelve-sided
    // painted disk. A turned lip, inset centre and bead replace both pieces.
    const rim=new T.LatheGeometry([[0,-.018],[.048,-.018],[.059,-.017],[.063,-.011],
        [.063,.021],[.062,.026],[.059,.029],[.053,.029],[.049,.026],[.045,.019],[.042,.021],
        [.039,.02],[.036,.016],[.021,.016],[.017,.019],[0,.019]].map(a=>new T.Vector2(...a)),32);
    rim.scale(S,S,S);
    const clay=w.reprojectMetricUV(rim,{scaleU:1.8,scaleV:1.8});
    const roll=new T.CylinderGeometry(.051*S,.051*S,1,28,1,true);
    pieces(root.getObjectByName('Tiles_timber_detail'),({x,y,z},size)=>{
        if(z<-2.1 || size.z>.19) return false;
        const slope=y<6?.34:.398,angle=Math.PI/2+Math.atan(slope);
        if(size.x<.13 && size.z>.15) put(clay,fired,x,y,z,0,0,angle);
        else if(size.x>1 && size.z>.13) {
            const length=S*((y<6?.877:3.49)*Math.hypot(1,slope)+.04);
            put(roll,fired,x,y,z,0,0,angle).scale.y=length;
        } else return false;
        return true;
    });
    pieces(root.getObjectByName('Tiles_roof_09'),(c,s)=>c.z>-2.1 && s.z<.13 && s.x<.1);
    // The exporter packs the eave glass with the copper elbows and ridge
    // caps. Mark only the glazing, with a different light level per room.
    const detail=root.getObjectByName('Machiya_timber_detail');
    const panes=new T.BufferAttribute(new Float32Array(detail.geometry.attributes.position.count),1);
    detail.geometry.setAttribute('paneLight',panes);
    const glass=detail.material;
    glass.emissive.setHex(0xffa75f);
    w.glow(glass,0,.86);
    glass.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float paneLight; varying float room;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroom=paneLight;');
        shader.fragmentShader='varying float room;\n'+shader.fragmentShader.replace(
            '#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=room;');
    };
    const band=new T.CylinderGeometry(.076,.076,.038,24);
    pieces(detail,({x,y,z},size,ids)=>{
        if(size.x<.09 && size.y>1.5 && size.z>1.7) {
            const intensity=(y<4?.69:.33)*Math.max(0,.6+.69*Math.cos(1.73*z+2.1*y));
            for(const i of ids) panes.setX(i,intensity);
            return false;
        }
        if(z<-2.1 || size.z>.15 || size.y<3) return false;
        const a=x+.25*S;
        const pipe=new T.CatmullRomCurve3([[a,Y-.04],[a,Y+2.06*S],[a-.03,Y+2.18*S],
            [a-.17,Y+2.23*S],[a-.5*S,Y+2.34*S]].map(([u,v])=>new T.Vector3(u,v,z)));
        w.mesh(new T.TubeGeometry(pipe,36,.048*S,24),bronze);
        for(const h of [.2,1.21,2.04]) {
            const y=Y+h*S;
            put(band,bronze,a,y,z);
            board(a+.111,y,z,new T.Vector3(.15,.047,.083));
        }
        return true;
    });
    finish();
}

function masonry(w) {
    const moss=w.texture('moss',1,1,true);
    const granite=canalGranite(w,moss);
    const fired=w.enhanceMicroDetail(w.mat('tile',0x626570),{tile:.26,normal:.12,range:12});
    shirakawa(w,granite);
    w.load(loadGlb(asset('biwa.glb'),w,{
        prepare(root,own) {
            root.position.set(X,Y,Z);
            root.scale.setScalar(S);
            for(const node of [...root.children]) {
                if(/^Walls_(forest_ground|mossy_rock)/.test(node.name)) root.remove(node);
            }
            registerGlbColliders(root,w,{
                filter:n=>/^(Fence|Lantern|Bridge|Stone|Machiya|Tiles|Walls)/.test(n.name),
                cellSize:.22,layer:n=>n.name
            });
            registerGlbColliders(root,w,{
                filter:n=>n.name.startsWith('Prunus'),cellSize:.14,layer:n=>n.name
            });
            for(const node of [...root.children]) {
                if(/^(Fence_|Bridge_(?!mossy_rock))/.test(node.name)) root.remove(node);
            }
            prunus(w,root);
            // Meshopt aliases the washi and timber materials. Separate the
            // tagged nodes so only the window panes emit through the lattice.
            for(const name of ['Machiya_paper','Machiya_timber_detail']) {
                const node=root.getObjectByName(name);
                node.material=node.material.clone();
                own(node.material);
            }
            frontage(w,root,fired);
            root.traverse(node=>{
                if (!node.isMesh) return;
                node.castShadow=!/^(Earth|Paving|Grove)/.test(node.name);
                node.receiveShadow=true;
                const mat=node.material;
                if (/^(Stone_|Bridge_mossy_rock)/.test(node.name)) {
                    // The meshopt nodes have their own uniform decode scales.
                    const scale=node.scale.x*S*1.56;
                    node.geometry=w.reprojectMetricUV(node.geometry,{scaleU:scale,scaleV:scale});
                    node.material=granite;
                    return;
                }
                if (/Paving|Machiya|Lantern/.test(node.name)) {
                    mat.color.setScalar(1.74);
                }
                if (node.name.startsWith('Paving')) {
                    mat.color.setRGB(1.33,1.38,1.42);
                    mat.roughness=.62;
                    mat.customProgramCacheKey=()=> 'biwa-path';
                    mat.onBeforeCompile=shader=>{
                        lanternSpill(w,shader,pathLights);
                        shader.uniforms.moss={value:moss};
                        shader.fragmentShader='uniform sampler2D moss;\n'+shader.fragmentShader.replace(
                            '#include <color_fragment>',`
                            #include <color_fragment>
                            vec3 world=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
                            vec2 st=vec2(world.z,world.y+world.x);
                            vec3 growth=texture2D(moss,st*.85).rgb;
                            float grain=texture2D(moss,st*4.23).g;
                            float fringe=abs(fract((world.z-23.78)/.639)-.5)*.639;
                            fringe=min(fringe,abs(abs(world.x+3.6)-.927));
                            fringe=1.-smoothstep(.009,.022+.068*grain,fringe);
                            diffuseColor.rgb=mix(diffuseColor.rgb,growth*vec3(.31,.48,.19),
                                fringe*smoothstep(.064,.46,grain+.35*growth.g));
                            `);
                    };
                }
                if (node.name==='Machiya_paper') {
                    mat.name='washi';
                    mat.emissive.setHex(0xffad59);
                    w.glow(mat,0,1.84);
                }
            });
            return [root];
        }
    }));
}

// Orthogonal projections of the ten Yoshino sprays, with each silhouette
// passing through the stem. The overhead plane follows the crown, not the root.
function specimen(rects,id) {
    const pos=[],uv=[],ix=[];
    function plane(tile,axis) {
        const [x,y,width,height]=rects[tile], start=pos.length/3;
        for (const [a,b] of [[0,0],[1,0],[1,1],[0,1]]) {
            const u=x+a*width,v=y+b*height;
            pos.push(...(axis===0?[u,v,0]:axis===1?[0,v,-u]:[u,id<30?.54:0,-v]));
            uv.push((tile%8+a)/8,1-(Math.floor(tile/8)+1-b)/6);
        }
        ix.push(start,start+1,start+2,start,start+2,start+3);
    }
    plane(id,0);
    plane(id<30?id+1:id,1);
    if (id<30 || id>=45) plane(id<30?id+2:id,2);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
}

function garden(w) {
    const map=loadSurfaceTexture(asset('sprays.webp'),w,{srgb:true,anisotropy:4});
    w.load(loadBin(asset('f76.bin'),w).then(bytes=>{
        const data=new Int16Array(bytes);
        const [count,land,rafts]=data;
        let k=3;
        if (data.length!==3+48*4+8*count+3*(land+rafts)) throw Error('Incomplete F76 layout');
        const rects=Array.from({length:48},()=>Array.from({length:4},()=>data[k++]/4096));
        const blooms=new T.MeshBasicMaterial({map,alphaTest:.235,side:T.DoubleSide});
        const greens=new T.MeshLambertMaterial({map,alphaTest:.32,side:T.DoubleSide,color:0xffed9d});
        blooms.onBeforeCompile=shader=>{
            shader.uniforms.breeze=w.clock;
            shader.uniforms.sunDir=w.sunDir;
            shader.uniforms.sunColor=w.sunColor;
            shader.uniforms.sunPower=w.sunPower;
            shader.uniforms.duskMix=w.duskMix;
            shader.uniforms.washMix=w.washMix;
            // The three crossed sprays share a light field in world space.
            // Vary the bounce from the lower branches to the sunward tips.
            shader.vertexShader=`
                uniform float breeze,sunPower,duskMix,washMix;
                uniform vec3 sunDir,sunColor;
                varying vec3 petals;
            `+shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                vec3 root=instanceMatrix[3].xyz;
                float phase=dot(root.xz,vec2(.67,.34));
                transformed.x+=.018*position.y*sin(1.94*breeze+phase);
                transformed.z+=.014*position.y*cos(2.37*breeze+phase);
                vec3 p=(instanceMatrix*vec4(transformed,1.)).xyz;
                float sky=smoothstep(3.6,10.,p.y);
                float forward=pow(max(0.,dot(sunDir,normalize(p-cameraPosition))),3.);
                float sunlit=.5+.5*sin(phase+.9*p.y+dot(p,sunDir));
                petals=vec3(.078,.091,.16)+sunPower*(vec3(.22,.244,.29)
                    +sunColor*(.24+.22*sky+.16*sunlit+.34*forward));
                // Sunset skims the crown. At night the lower sprays catch
                // overlapping pools of uplight, fading to moonlit tips.
                petals+=duskMix*vec3(.19,.049,.094)*(.34+.66*sunlit);
                float uplight=.78+.21*cos(.61*p.z+.46*p.x)+.17*sin(1.9*phase+p.y);
                petals+=washMix*vec3(.93,.48,.4)*uplight*(1.-.73*sky);`);
            shader.fragmentShader='varying vec3 petals;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                outgoingLight*=petals;
                #include <opaque_fragment>`);
        };
        const batches=new Map(), pivot=new T.Object3D(),color=new T.Color();
        function place(id,shade) {
            if (!batches.has(id)) batches.set(id,[]);
            pivot.updateMatrix();
            batches.get(id).push([pivot.matrix.clone(),shade]);
        }
        const shrubs=[];
        for (let j=0;j<count;j++) {
            const x=data[k++]/500,y=data[k++]/500,z=data[k++]/500;
            pivot.position.set(X+x*S,Y+z*S,Z-y*S);
            pivot.quaternion.set(data[k]/32767,data[k+2]/32767,-data[k+1]/32767,data[k+3]/32767).normalize();
            k+=4;
            const tile=data[k++];
            pivot.scale.setScalar(S);
            const shade=tile<30?.54+w.rng()*.83:.58+w.rng()*.72;
            const pos=pivot.position;
            if(tile>=30 && tile<36 && pos.x>4 && pos.z>2 && pos.z<18) {
                const height=[.39,.57,.77,.96,1.16,1.38][tile-30];
                shrubs.push([pos.x,pos.y,pos.z,height*(.93+.08*shade)]);
                continue;
            }
            // Thin the bank grass in clumps below the coping. These plants
            // grow out of joints, leaving sections of the stone face free.
            if(tile>=39 && tile<43 && pos.y<.54) {
                if(Math.sin(3.61*pos.z)+.53*Math.cos(7*pos.z)<.24 || j%3) continue;
                pivot.scale.multiplyScalar(.48+.35*shade);
            }
            place(tile,shade);
        }
        hedgeShoots(w,shrubs,.54);
        for (const [id,list] of batches) {
            // Process overlapping blossoms front to back along the main view.
            list.sort((a,b)=>b[0].elements[14]-a[0].elements[14]);
            const batch=new T.InstancedMesh(specimen(rects,id),id>=30?greens:blooms,list.length);
            list.forEach(([matrix,shade],i)=>{
                batch.setMatrixAt(i,matrix);
                batch.setColorAt(i,color.setScalar(shade));
            });
            batch.castShadow=id<39;
            batch.receiveShadow=id>=30;
            batch.renderOrder=id<30?2:1;
            flowerBatch(w,batch);
        }

        const petal=leaf(true);
        for (const floating of [false,true]) {
            const n=floating?rafts:land;
            const mat=new T.MeshLambertMaterial({map:petal,alphaTest:.21});
            mat.emissive.setHex(0xffc4d5);
            w.glow(mat,0,floating?.24:.095);
            if (floating) mat.onBeforeCompile=shader=>{
                shader.uniforms.flow=w.clock;
                shader.vertexShader='uniform float flow;\n'+shader.vertexShader.replace('#include <project_vertex>',`
                    vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
                    float s=mvPosition.z;
                    mvPosition.z=mod(s+18.+flow*.182,41.)-18.;
                    mvPosition.x+=.045*sin(s*.58+flow*1.13);
                    mvPosition.y+=.003*sin(s*5.7+flow*2.42);
                    mvPosition=modelViewMatrix*mvPosition;
                    gl_Position=projectionMatrix*mvPosition;
                    if (cameraPosition.y<${waterY}) gl_Position=vec4(2.,2.,2.,1.);`);
            };
            const mesh=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),mat,n);
            for (let j=0;j<n;j++) {
                const x=data[k++]/900,y=data[k++]/900,z=data[k++]/8000;
                pivot.position.set(X+x*S,floating?waterY+.012:Y+z*S+.004,Z-y*S);
                pivot.rotation.set(0,w.rng()*6.28,0);
                pivot.scale.setScalar((floating?.035:.024)*(.8+.4*w.rng()));
                pivot.updateMatrix();
                mesh.setMatrixAt(j,pivot.matrix);
                mesh.setColorAt(j,color.setHex([0xffdddf,0xffb9ca,0xffeff1][j%3]));
            }
            mesh.receiveShadow=true;
            mesh.frustumCulled=!floating;
            w.scene.add(mesh);
        }
    }));
}

function stream(w) {
    // One opaque plane seated inside the stone courses. Only the reflected
    // ray ripples, so the bank and its depth stay fixed even at grazing angles.
    const river=w.mirror(new T.PlaneGeometry(4.54*S,780,2,40).rotateX(-Math.PI/2),
        X+3.3725*S,waterY,Z-25*S,true,null,'canal');
    canalReflection(w,river.material,bankLights);
}

const center=bridgeX,half=3.07,spans=[-116,-77,36,76,118];
const deck=x=>Y+.17*Math.max(0,1-((x-center)/3.78)**2);
function higashiyama(w) {
    const d=district(w,{center,half,level:()=>Y-.055});
    const {rail}=d.fixtures(Y-.055),pave=d.paving(Y-.04);
    const cane=w.mat('wood',0xd3bb83), oak=w.mat('wood',0x694529);
    const {put,finish}=streetParts(w);
    const cord=new T.MeshStandardMaterial({color:0x46372d,roughness:.97});
    const iron=new T.MeshStandardMaterial({color:0x53453c,metalness:.62,roughness:.47});
    const frame=cutTimber(w,0x795034,'x'),spar=cutTimber(w,0x704b35,'z');
    const pole=new T.LatheGeometry([[.041,0],[.037,1.13],[.036,1.15],[.03,1.15],
        [.029,1.144],[.029,1.119],[0,1.119]].map(a=>new T.Vector2(...a)),20);
    const joint=new T.LatheGeometry([[.036,-.017],[.042,-.006],[.043,0],[.041,.006],[.036,.019]]
        .map(a=>new T.Vector2(...a)),20);
    for(const g of [pole,joint]) {
        const {uv,position}=g.attributes;
        for(let j=0;j<uv.count;j++) uv.setXY(j,uv.getX(j)*.52,position.getY(j)*1.45);
    }
    const ribbon=new T.TorusGeometry(.048,.004,8,24).rotateY(Math.PI/2);
    const railGeo=w.chamferBoxGeo(.068,.057,.084*34,{bevel:.004,tile:.51});
    function bamboo(x,z,n) {
        for(let j=0;j<n;j++) {
            const u=z+.084*j,h=1.12+w.rng()*.08;
            put(pole,cane,x,Y,u,0,j*2.4).scale.y=h/1.15;
            for(const dy of [.32,.79]) put(joint,cane,x,Y+dy+.076*Math.sin(u*17+dy),u);
            if(j%5===1) for(const dy of [.21,.67,1.03]) {
                for(const s of [-1,1]) put(ribbon,cord,x-.05,Y+dy,u,0,s*.53).scale.z=1.39;
                w.beam(cord,[x-.088,Y+dy-.029,u-.031],[x-.088,Y+dy+.03,u+.031],.005,.005,12);
            }
        }
        for(const h of [.21,.67,1.03]) put(railGeo,spar,x-.059,Y+h,z+.042*(n-1)).scale.z=n/34;
        w.block(x,z+.042*(n-1),.14,.084*n,Y,Y+1.21);
    }
    const paper=new T.MeshStandardMaterial({color:0xffd6a0,emissive:0xff882b,
        map:w.texture('paper',1,1,true),roughness:.87});
    w.glow(paper,0,3.25);
    const wick=new T.MeshLambertMaterial({color:0xac957d,emissive:0xffb65e});
    w.glow(wick,0,3.45);
    const core=pathLights[0];
    w.box(wick,core.x,core.y,core.z,.247,.378,.247);
    for(const {x,z} of [...pathLights.slice(1),...bankLights]) w.lantern(x,Y,z,stoneScale);
    function chochin(z) {
        const x=5.96;
        w.bevelBox(1.31,.083,.095,frame,{tile:.52}).position.set(6.45,3.87,z);
        const bracket=w.bevelBox(.67,.061,.063,frame,{tile:.52});
        bracket.position.set(6.73,3.68,z);
        bracket.rotation.z=-.52;
        w.smoothBeam(iron,[x,3.87,z],[x,3.58,z],.013,.013,24);
        for(const y of [3.624,3.814]) w.beam(iron,[x,y-.012,z],[x,y+.012,z],.03,.03,24);
        put(hook,iron,x,3.72,z);
        for(let j=-9;j<=9;j++) {
            const y=3.22+.036*j;
            const radius=t=>.139+.093*Math.sqrt(1-(t/10)**2);
            w.beam(paper,[x,y-.018,z],[x,y+.018,z],radius(j-.5),radius(j+.5),18);
            w.beam(oak,[x,y-.02,z],[x,y-.016,z],radius(j-.5)+.002, radius(j-.5)+.002,18);
        }
        for(const y of [2.86,3.58]) w.beam(oak,[x,y-.033,z],[x,y+.033,z],.168,.168,16);
        w.block(x,z,.47,.47,2.81,3.61);
    }
    const curtains=noren(w),hook=new T.TorusGeometry(.057,.009,12,28);
    const bar=w.chamferBoxGeo(.078,.083,2.84,{bevel:.005,tile:.58});
    const support=w.chamferBoxGeo(.89,.105,.101,{bevel:.006,tile:.54});
    const brace=w.chamferBoxGeo(.62,.069,.073,{bevel:.004,tile:.54});
    for(const [i,z] of [6.3,-7.4,-29.4,-40.2].entries()) {
        put(bar,spar,6.28,3.72,z);
        for(const s of [-1,1]) {
            const u=z+s*1.29;
            put(support,frame,6.66,3.72,u);
            put(brace,frame,6.802,3.518,u,0,0,-.593);
            w.beam(iron,[6.201,3.72,u],[6.228,3.72,u],.021,.021,24);
            put(hook,iron,6.28,3.679,z+s*1.188,0,Math.PI/2);
        }
        curtains(6.28,3.69,z,1.56,1.04,2.51,[0x813930,0x204267,0x485140,0x935137][i]);
        chochin(z+1.54);
        bamboo(5.82,z+1.62,34);
    }
    for(const z of spans) crossing(w,{center,z,span:3.78,width:2.54,deck,depth:.36},false,Y);
    for(const side of [-1,1]) {
        for(const [a,b] of [[-400,-62.2],[26.5,400]]) {
            retainingWall(w,side,center+side*half,Y-.055,a,b,waterY);
            const start=Math.max(-146,a),end=Math.min(146,b);
            pave(side<0?-3.6:5.89,1.91,2,.81,start,end);
            for(let z=start+3;z<end;z+=5.65) {
                const u=z+w.rng();
                if(spans.some(v=>Math.abs(v-u)<4.54)) continue;
                const x=side<0?-5.65:4.78;
                d.cherries.plant(side,x,Y-.055,u,side<0?5.36:4.58,3.04,6.94+w.rng()*2.1);
                for(let j=-3;j<=3;j++) {
                    d.plants.shrub(x,Y-.055,u+j*.77,.72+w.rng()*.62);
                    d.plants.patch(center+side*3.37,Y-.055,u+j*.77,.56);
                }
            }
            if(side<0) {
                const ends=[start,...spans.filter(z=>z>start&&z<end),end];
                for(let i=1;i<ends.length;i++) rail(-2.31,(ends[i]+ends[i-1])/2,ends[i]-ends[i-1]-3.22);
            }
        }
        for(let i=-6;i<=6;i++) {
            const z=37+i*21;
            if(z<30 && z>-67 && side>0) continue;
            d.town.house('machiya',side,side<0?14.38:8.36,z,16.5+w.rng()*2,Y-.055,i+7);
            if(side<0) {
                bamboo(-7.23,z+3,49);
                if(i!==-2) w.lantern(-6.68,Y-.055,z-3.5,.8);
            }
        }
        for(let z=-136;z<142;z+=5.2) d.town.tree('sakura',side*(side>0?19:12),Y-.055,z,7+w.rng()*5,0xffe3e4);
    }
    pave(-3.6,1.91,2,.81,-62.2,-59.6);
    pave(-3.6,1.91,2,.81,24.09,26.5);
    for(let z=-134;z<=140;z+=4.1) {
        if(z<-62 || z>24) {
            d.town.tree('sakura',-10.49,Y-.055,z,6.8+w.rng()*3.1,0xffe2e1);
            for(let j=0;j<6;j++) d.plants.shrub(-8.57,Y-.055,z+j*.69,.71+w.rng()*.72);
        }
    }
    const {seat}=d.fixtures(Y);
    for(const z of [15.88,28.61,49.87,-9.33,-26.6,-45.58]) seat(-6.58,z);
    const seam=w.mat('moss',0x51572f,.28,2.3);
    for(let j=0;j<130;j++) {
        const z=Z+S*(4-(j+.5)*.45);
        for(const side of [-1,1]) {
            const a=side*(.26+.44*w.rng());
            w.box(seam,X+a,Y-.006,z,.22+.32*w.rng(),.014,.019);
            w.box(seam,X+side*.929,Y-.011,z,.04+.05*w.rng(),.021,.33+.28*w.rng());
        }
    }
    const rafts=[];
    for(const s of [-1,1]) {
        rafts.push([6700,center+s*2.52,0,.41,.23,-121,121]);
        for(let i=-6;i<=6;i++) {
            const z=18*i+bridgeZ+2;
            // Break each slow eddy into irregular lobes, denser against the banks.
            for(let j=0;j<9;j++) {
                const u=z+(j+.35*w.rng())*.81-1.59;
                const x=center+s*(1.13+.65*Math.sin(i+u*.87+s)+.64*w.rng());
                const spread=.21+.58*w.rng();
                rafts.push([Math.round((i===0?840:267)*spread),x,0,spread,.34,u-1.27,u+.97]);
            }
        }
    }
    petals(w,rafts,waterY);
    petals(w,[[3100,-4.41,Y,.42,.09],[2700,-2.78,Y,.38,.064]]);
    // Tiled temple halls and layered eaves above the cedar belt.
    const tiles=w.mat('tile',0x46535b,7,11), lime=w.mat('plaster',0xe6dbbf,4,3);
    for(const [x,z] of [[31,-49],[-32,36],[30,72]]) {
        w.box(oak,x,5,z,9,9,12);
        w.block(x,z,9,12,0,16);
        for(let i=0;i<3;i++) {
            const y=8+3.75*i,r=6.88-i*1.28;
            w.box(lime,x,y-1.6,z,1.38*r,3.15,1.56*r);
            for(const s of [-1,1]) {
                w.box(tiles,x+s*r*.5,y+.43,z,r*1.09,.34,r*2,0,0,-s*.38);
                for(let j=-3;j<=3;j++) w.box(oak,x+s*r*.695,y-1.73,z+j*r*.25,.17,2.96,.19);
            }
            w.box(tiles,x,y+.58+r*.2,z,.45,.39,r*2+.59);
        }
    }
    finish();
    d.finish();
}

export function build(w) {
    w.scatterScale.value=.38;
    w.sun.shadow.normalBias=.027;
    w.sun.shadow.bias=-.00012;
    w.sun.shadow.radius=3.2;
    masonry(w);
    garden(w);
    stream(w);
    higashiyama(w);
    const crossingAt=(x,z)=>Math.abs(x-center)<3.78 && spans.some(u=>Math.abs(z-u)<1.27);
    return {
        partition:w.streetPartition,
        views,radius:98,ceiling:73,flightMargin:10,landingRadius:24,walkFov:55,
        fog:.0067,shadow:[0,3,1,89],driftCount:431,
        ground(x,z) {
            const u=(x-X)/S;
            if(crossingAt(x,z)) return deck(x);
            if(Math.abs(z-bridgeZ)<1.34 && u>.78 && u<5.78) return bridgeHeight(x);
            return Math.abs(x-center)<half?waterY:Y;
        },
        walkable(x,z) {
            return Math.abs(x-center)>half || crossingAt(x,z) || Math.abs(z-bridgeZ)<1.34;
        },
        light:[
            [[-.84,.36,-.53],0xffa566,4.56,1.3,1.01,0xf3b39b,0x79638b,'dusk'],
            [[-.88,.83,.78],0xffecd5,6.93,2.54,1.15,0xd6cbbc,0x78afe9,'dawn'],
            [[.44,.85,-.56],0xafcaff,1.12,.88,.99,0x374372,0x101638,'night']
        ]
    };
}

