import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';
import { canopy } from './lakeside-maples.js?v=89';

const { abs, sin, cos, PI, floor, sqrt, min, max, hypot } = Math;
const { Vector3, Color }=T;
const { smoothstep }=T.MathUtils;

export function scarlet(w,height) {
    // The overlook maple grows sideways into the light above the cliff.
    let seed=621;
    const rand=(a=0,b=1)=>a+(b-a)*(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const bark=new MeshData(),leaves=[],pivot=new T.Object3D();
    const y=bark.ground=w.soil(-3.83,-4.67);
    const knots=[[-3.83,y-height-.4,-4.67],[-3.85,-2.1,-4.7],[-3.31,-1.04,-4.26],
        [-2.96,-.62,-4.31],[-2.82,.14,-4.22],[-2.32,.96,-4.34]];
    const P=([x,y,z])=>new Vector3(x,y+height,z);
    const spine=knots.map(P);
    roundedLimb(bark,spine,[.226,.184,.149,.115,.092,.043],13);
    const red=[0xde1c08,0xa81609,0x970b06,0xa70606,0xc71509,0xc62d08];
    const gold=[0xc66604,0xbe4102,0xbd3104,0xe77e01];
    function fan(p,q,light,palette) {
        const t=p.clone().lerp(q,.51);
        t.y+=rand(-.026,.022);
        limb(bark,[p,t,q],[.004,.002,.00045],3);
        const axis=q.clone().sub(p).normalize(), wing=new Vector3(axis.z,0,-axis.x).normalize();
        const c=new Color(palette[floor(rand()*palette.length)]);
        for(let i=1;i<8;i++) for(const s of [-1,1]) {
            const a=i/7;
            const d=wing.clone().applyAxisAngle(axis,i*1.47+rand(-.58,.58)).multiplyScalar(s);
            d.addScaledVector(axis,rand(.12,1.04)+.75*a);
            d.y-=rand(.02,.5);
            if(a<.5) pivot.position.lerpVectors(p,t,2*a);
            else pivot.position.lerpVectors(t,q,2*a-1);
            pivot.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,d.normalize());
            pivot.rotateY(rand(-PI,PI));
            pivot.scale.setScalar(rand(.056,.095));
            pivot.updateMatrix();
            leaves.push([pivot.matrix.clone(),c.clone().multiplyScalar((.71+.61*a)*light*rand(.56,1.49))]);
        }
    }
    function bough(i,end,palette=red) {
        const start=spine[i],tip=P(end), mid=start.clone().lerp(tip,.48);
        mid.y-=rand(.02,.32);
        mid.z+=rand(-.31,.29);
        const path=new T.CatmullRomCurve3([start,mid,tip]);
        const width=start.distanceTo(tip)*.012+.006;
        roundedLimb(bark,[start,mid,tip],[width,width*.53,.003],7);
        const light=rand(.66,1.1)*(palette===gold?.69:1);
        for(let j=0;j<11;j++) {
            const u=.145+.814*(j/10);
            const t=u*6,k=floor(t);
            const a=path.getPoint(k/6).lerp(path.getPoint((k+1)/6),t-k);
            const b=a.clone().lerp(tip,rand(.19,.42));
            b.z+=(j%2?1:-1)*rand(.16,.58)*(1.31-u);
            b.y+=rand(-.28,.24)*(1.31-u);
            if(j===10) b.copy(tip);
            limb(bark,[a,b],[.008,.0015],4);
            for(let m=0;m<6;m++) {
                const p=a.clone().lerp(b,(m+1)/7);
                const q=p.clone().addScaledVector(b.clone().sub(a),rand(.19,.47));
                q.x+=rand(.025,.19);
                q.y+=rand(-.087,.095);
                q.z+=rand(-.23,.19)*(1.12-.46*u);
                fan(p,q,light*(.6+.55*u),palette);
            }
        }
    }
    for(const end of [[.12,.73,-4.6],[-.42,.83,-4.2],[-.37,.49,-4.57],[-.9,.27,-4.39],
        [-1.1,.62,-3.44],[-1.34,.2,-4.5],[-1.4,.31,-3.17]]) bough(4,end);
    for(const end of [[-.23,-.27,-4.88],[-.09,-.39,-4.63],[-.98,-.62,-4.32],
        [-.62,-.85,-4.38],[-1.51,-.26,-4.2],[-1.25,-.77,-4.37]]) bough(3,end);
    for(const end of [[-1.5,-.86,-5],[-.86,-1.02,-4.4],[-1.2,-1.15,-4.31],
        [-1.28,-1.38,-4.13],[-.85,-1.49,-5.27],[-1.5,-1.64,-4.1]]) bough(2,end);
    for(const end of [[-.96,-1.48,-4.82],[-1.4,-1.82,-4.44],[-.75,-1.81,-4.28],
        [-.77,-2.09,-4.14],[-.72,-2.34,-4.6],[-1.43,-2.4,-4.16]]) bough(1,end);
    bough(1,[-.81,-1.92,-4.48]);
    bough(1,[-.87,-2.21,-4.69]);
    bough(5,[-1.18,1.07,-4.71]);
    bough(5,[-1.37,.89,-4.21]);
    bough(5,[-2.93,1.31,-4.31]);
    bough(2,[-1.39,-.43,-5.36],gold);
    bough(3,[-1.44,-.49,-4.9],gold);
    w.mesh(bark.geometry(),agedBark(w));
    canopy(w,leaves);
}

// Build four cutouts from branching clusters instead of repeating the same
// silhouette up the slope. Each cluster stores its own local occlusion.
function sprays(rng) {
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=768;
    const c=sheet.getContext('2d');
    const shades=Array.from({length:256},(_,i)=>'rgb('+i+','+i+','+i+')');
    for(let tile=0;tile<4;tile++) {
        const cedar=tile===3;
        c.save();
        c.translate(192+384*(tile%2),192+384*floor(tile/2));
        for(let i=0;i<117;i++) {
            const a=i*2.4, r=sqrt(rng()), y=cedar ? 139-i*2.36 : sin(a)*r*129;
            const x=cedar ? (rng()-.5)*(182+y)*.92 : cos(a)*r*(119+21*rng());
            const sy=cedar?13:22;
            const lum=(.68+.49*rng())*(.72-y*.0013);
            c.fillStyle=shades[floor(79*lum)];
            c.beginPath();c.ellipse(x,y,15,sy*.71,0,0,PI*2);c.fill();
            for(let j=0;j<158;j++) {
                const b=j*2.39,l=sqrt(rng()),u=cos(b)*l*34,v=sin(b)*l*sy*1.41;
                const light=lum*(.84+rng()*.57)*(.85-.34*sin(b)*l);
                c.fillStyle=shades[min(255,floor(204*light))];
                c.fillRect(x+u,y+v,1.18+3.6*rng(),1.19+3.8*rng());
            }
        }
        c.restore();
    }
    const map=new T.CanvasTexture(sheet);
    map.premultiplyAlpha=true;
    return map;
}

function ridgeForest(w) {
    const {rng}=w, groups=new Map(),pivot=new T.Object3D();
    const mat=new T.MeshBasicMaterial({map:sprays(rng),vertexColors:true,alphaTest:.39,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{sunDir:w.sunDir,sunlight:w.sunColor});
        const facing='varying float facing;\n';
        shader.vertexShader=facing+'uniform vec3 sunDir,sunlight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 n=normalize(mat3(instanceMatrix)*normal);
            vec3 sight=normalize((instanceMatrix*vec4(position,1.)).xyz-cameraPosition);
            facing=abs(dot(n,sight));
            float key=.56*max(dot(sunDir,n),0.);
            vColor.rgb*=vec3(.22,.25,.28)+sunlight*(.19+key);
        `);
        shader.fragmentShader=facing+shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 leaf=texture2D(map,vMapUv,-.55);
            vec3 value=leaf.rgb/max(.08,leaf.a);
            diffuseColor*=vec4(value*value*1.37,leaf.a*smoothstep(.085,.36,facing));
        `);
    };
    const models=[false,true].map(cedar=>{
        const geom=new MeshData(),n=new Vector3();
        function leaf(a,y,lean,r,size,h,tile,light) {
            const k=geom.positions.length/3;
            n.set(cos(a)*cos(lean),sin(lean),sin(a)*cos(lean));
            for (const [u,v] of [[0,0],[1,0],[0,1],[1,1]]) {
                const rad=r-(v-.5)*h*sin(lean),across=(u-.5)*size;
                const p=new Vector3(rad*cos(a)-across*sin(a),y+(v-.5)*h*cos(lean),rad*sin(a)+across*cos(a));
                geom.vertex(p,n,(tile%2+u)*.5,(1-floor(tile/2)+v)*.5,light*(.53+v));
            }
            geom.indices.push(k,k+1,k+2,k+2,k+1,k+3);
        }
        if(cedar) {
            for(let i=0;i<4;i++) leaf(i*1.57,.608,.072,.025,.64,1.09,3,.96);
            for(let i=0;i<3;i++) leaf(i*2.09,.53,.82,.092,.36,.34,1,.74);
        } else {
            for(let i=0;i<7;i++) leaf(i*2.4,.35+i*.063,.24+i*.095,.172,.59,.56,i%3,.74+.081*i);
            leaf(.3,.74,1.19,.023,.587,.51,0,1.05);
        }
        // At distance only draw the silhouette cards. Keep both facing
        // directions, plus the horizontal spray for overhead views.
        const order=cedar ? [0,1,4,6,2,3,5] : [7,5,3,2,6,4,1,0];
        geom.indices=order.flatMap(i=>geom.indices.slice(i*6,i*6+6));
        return geom.geometry();
    });
    const trunk=new T.CylinderGeometry(.008,.026,.85,4,1,true).translate(0,.312,0);
    const bark=new T.MeshBasicMaterial({color:0x3b2e26});
    function plant(x,y,z,h,cedar,color) {
        const key=[floor(x/123),floor(z/123),cedar].join('/');
        if(!groups.has(key)) groups.set(key,{geo:models[+cedar],trees:[]});
        pivot.position.set(x,y-.11,z);
        pivot.rotation.set(0,6.28*rng(),0);
        const s=h*(cedar?.89:1)*(.82+.52*rng());
        pivot.scale.set(s,h,s);
        pivot.updateMatrix();
        groups.get(key).trees.push([pivot.matrix.clone(),color]);
        if(hypot(x,z)<402) w.block(x,z,.035*h,.035*h,y-.34,y+.61*h);
    }
    function flush(rocks) {
        const tiles=[];
        for(const {geo,trees} of groups.values()) {
            // Each tile needs its own draw range, but shares the buffers.
            const tile=new T.BufferGeometry();
            for(const [id,attribute] of Object.entries(geo.attributes)) tile.setAttribute(id,attribute);
            tile.setIndex(geo.index);
            const crowns=new T.InstancedMesh(tile,mat,trees.length);
            const bases=new T.InstancedMesh(trunk,bark,trees.length);
            trees.forEach(([m,c],i)=>{
                crowns.setMatrixAt(i,m);bases.setMatrixAt(i,m);
                crowns.setColorAt(i,c);
            });
            crowns.renderOrder=2;
            w.scene.add(crowns,bases);
            crowns.computeBoundingBox();
            tiles.push({bounds:crowns.boundingBox,crowns,bases,tile});
        }
        // The forest follows the opposite slopes. Its wide bounding spheres
        // also reach behind the camera and into the reflection frustum.
        const f=new T.Frustum(), vp=new T.Matrix4();
        w.scene.onBeforeRender=(renderer,scene,camera)=>{
            f.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
            const zoom=Math.abs(camera.projectionMatrix.elements[5]);
            const reflection=camera.position.y<0;
            // The river only resolves the outline of distant stones. Both
            // meshes use the same vertices, with no extra instance uploads.
            for(const rock of rocks) {
                const d=rock.boundingBox.distanceToPoint(camera.position);
                rock.visible=f.intersectsBox(rock.boundingBox);
                if(d>(reflection ? 16 : 61)*zoom) rock.geometry.setDrawRange(240,60);
                else rock.geometry.setDrawRange(0,240);
            }
            for(const {bounds,crowns,bases,tile} of tiles) {
                const d=bounds.distanceToPoint(camera.position);
                crowns.visible=f.intersectsBox(bounds);
                bases.visible=crowns.visible && d<(reflection ? 31 : 87)*zoom;
                tile.setDrawRange(0,d>(reflection ? 50 : 134)*zoom ? 24 : tile.index.count);
            }
        };
    }
    return {plant,flush};
}

export function hillsides(w,course,extent) {
    const {rng,soil}=w;
    const forest=ridgeForest(w);
    const maple=[0x993d14,0x934218,0xc97828,0x961f0e,0x8c451f,0xb86621,0xc28c1c,0xda972d,0x801510,0xb43318];
    const green=[0x30432b,0x37442b,0x384329,0x303a2f,0x526136];
    for(let j=-740;j<740;j+=3.52) for(let i=-740;i<740;i+=3.52) {
        const x=i+3.42*rng(),z=j+3.42*rng(),r=hypot(x,z);
        if(r>729 || rng()<smoothstep(r+38*sin(.036*x+.027*z),491,735)) continue;
        const y=soil(x,z), edge=extent(x,z);
        if(y<3.16+1.9*rng()+1.8*sin(z*.35+.08*x) || edge<2.92 ||
            (abs(x+2)<11 && abs(z-1.5)<8.5) || (x>-.49*(-z)-4 && x<-.49*z+1.5 && z<0 && z>-39)) continue;
        const grove=.24*cos(x*.097+z*.056)+.17*sin(.101*z-.08*x)+.13*sin(.24*x+.14*z);
        const cedar=rng()+grove<.43;
        const colors=cedar?green:maple;
        const swatch=colors[floor(rng()*colors.length)];
        const c=new Color(swatch).multiplyScalar(.78+.68*rng());
        let h=(8.15+6.51*rng())*(cedar?1.23:1);
        // Keep the wind-scoured edge of the spur low. Its lee, sheltered
        // by the ridge to the west, still supports mature maples and cedars.
        if(z<0 && z>-102 && x>-.26*(-z)-7 && x<27) {
            h=min(h,max(0,41-y*.99+.495*z+.036*x*x+104*smoothstep(abs(x),9.5,19.3)));
            if(h<2.6) continue;
        }
        if(z>0 && z<66 && x>-9 && x<22 && edge<8) {
            h=min(h,(edge-1.3)*(cedar?2.37:1.53));
        }
        if(edge<19 || (z<70 && z>-210 && y<31)) {
            w.tree(cedar?'cedar':'maple',x,y-.11,z,h,swatch,edge<5.2 && z>0?1:0);
        } else forest.plant(x,y,z,h,cedar,c);
    }
    for(let z=-18;z<71;z+=4.55) {
        const x=19.8+.77*rng();
        if(abs(z)<3.1) continue;
        w.tree('maple',x,soil(x,z)-.09,z,6.6+rng()*2.3,maple[floor(rng()*maple.length)],abs(z-20)<6?2:1);
    }
    // Low understorey shelters the stone foot of the hillside. Keep the
    // stream of random choices separate from the established upper trees.
    for(let i=0;i<139;i++) {
        const x=15.16+rng()*5.8, z=-19+88*rng();
        if(abs(z)<2.58 || (z>-.8 && z<7 && x<18)) continue;
        const c=i%7===0 ? 0xb14615 : [0x526f29,0x455e23,0x697037,0x748139][i%4];
        w.tree('maple',x,soil(x,z)-.23,z,1.2+2.5*rng(),c,0);
    }
    for(let i=0;i<52;i++) {
        const x=10.25+4.96*rng(),z=-2.96-rng()*22;
        const c=i%7===0?0xa5340a:0x516428;
        w.tree('maple',x,soil(x,z)-.26,z,1.1+rng()*2.47,c,0);
    }
    for(const [x,z,h] of [[-15,-86,9],[-14,-92,11],[-13,-98,9],[-16,-103,13],
        [-17,-107,13],[-14,-110,12],[-14,-116,11],[-16,-120,9]]) {
        const y=soil(x,z);
        if(y>1.42) w.tree('cedar',x,y-.12,z,h,0x203524,0);
    }
    // On the steep face below the lookout the wind prunes the trees.
    // Vary their height with exposure and the distance to the crest.
    for(let i=0;i<835;i++) {
        const x=-57+67*rng(),z=-4.21-66*rng(),y=soil(x,z);
        if(y<2.51 || (x>6 && z>-21) || (x< -41 && rng()<.64)) continue;
        const limit=42-y+.51*z+.036*x*x;
        const h=min(limit,2.24+rng()*6.1);
        if(h<1.27) continue;
        const cedar=rng()<.41;
        const tint=cedar ? green[i%green.length] : maple[i%maple.length];
        w.tree(cedar?'cedar':'maple',x,y-.14,z,h,tint,0);
    }
    const rocks=[];
    forest.flush(rocks);
    // Broken, darkened outcrops along the changing waterline.
    const stone=w.mat('stone',0x9295a0,2.64,2.12);
    stone.roughnessMap=null;
    stone.normalScale.setScalar(1.42);
    const geo=new T.IcosahedronGeometry(1,1);
    const {position}=geo.attributes;
    for(let i=0;i<position.count;i++) {
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        const k=.95+.13*sin(27*x+13*z+18*y);
        position.setXYZ(i,x*k+.26*y,k*(y-.22*y*y*y),z*k-.16*x);
    }
    geo.computeVertexNormals();
    // Preserve chipped edges but round off the abruptly lit facets.
    const nrm=geo.attributes.normal, blendN=new Vector3(), radial=new Vector3();
    for(let i=0;i<nrm.count;i++) {
        radial.fromBufferAttribute(position,i).normalize();
        blendN.fromBufferAttribute(nrm,i).lerp(radial,.68).normalize();
        nrm.setXYZ(i,blendN.x,blendN.y,blendN.z);
    }
    // Each original icosahedron face is subdivided into four triangles.
    // The three outer corners recover the unsplit triangle for the far LOD.
    const indices=Array.from({length:position.count},(_,i)=>i);
    for(let i=0;i<position.count;i+=12) indices.push(i+2,i+6,i+10);
    const index=new T.Uint16BufferAttribute(indices,1);
    function batch(size) {
        const g=new T.BufferGeometry();
        for(const [id,attribute] of Object.entries(geo.attributes)) g.setAttribute(id,attribute);
        g.setIndex(index);
        g.setDrawRange(0,240);
        const mesh=new T.InstancedMesh(g,stone,size);
        rocks.push(mesh);
        return mesh;
    }
    const p=new T.Object3D(),c=new Color();
    const bluff=batch(1290);
    let count=0;
    for(let i=0;i<1290;i++) {
        const x=i<1080 ? 3.1+6.17*rng() : 15.4+5.31*rng();
        const z=-18+79*rng(), y=soil(x,z);
        if(x>11 && abs(z)<2.23) continue;
        const s=x<10 ? min(.65+1.31*rng(),(x-1.43)*.63,(10.55-x)*.63) : .26+.61*rng();
        w.embedRock(x,y,z,s);
        p.position.set(x,y-.44*s,z);
        p.rotation.set(.19*sin(.15*x+.24*z),rng()*2,.17-.41*rng());
        p.scale.set(.94*s,(1.39+.49*rng())*s,1.21*s);
        p.updateMatrix();
        bluff.setMatrixAt(count,p.matrix);
        bluff.setColorAt(count++,c.setHex(i%4===2?0x79964e:0x888061).multiplyScalar(.72+.57*rng()));
    }
    bluff.count=count;
    bluff.receiveShadow=true;
    w.scene.add(bluff);
    const ledge=batch(640);
    let blocks=0;
    for(let i=0;i<640;i++) {
        const x=-47+55*rng(),z=-4.7-46*rng(),y=soil(x,z);
        if(y<.4 || (x>5 && z>-21)) continue;
        const s=min(1.1+rng()*1.88,42-y+.49*z+.025*x*x);
        if(s<.45) continue;
        p.position.set(x,y-.45*s,z);
        p.scale.set(1.29*s,1.32*s,1.07*s);
        p.rotation.set(.17+.39*rng(),rng()*1.61,.27*rng()-.11);
        p.updateMatrix();
        w.embedRock(x,y,z,s);
        ledge.setMatrixAt(blocks,p.matrix);
        ledge.setColorAt(blocks++,c.setHex(i%3 ? 0x999085 : 0x82936c).multiplyScalar(.55+.76*rng()));
    }
    ledge.count=blocks;
    w.scene.add(ledge);
    for(let from=-494;from<495;from+=96) for(const side of [-1,1]) {
        const limit=abs(from+48)<196 ? 823 : 346;
        const stones=batch(limit);
        let n=0;
        for(let i=0;i<limit;i++) {
            const z=from+rng()*96,x=course(z)+side*(course(z,2)-1.5+rng()*11.7);
            const y=soil(x,z);
            if(y<-.72 || y>9 || (side<0 && z>-22 && z<72)) continue;
            const s=.28+1.76*rng()**1.65;
            w.embedRock(x,y,z,s);
            p.position.set(x,y-.29*s,z);
            p.rotation.set(rng()*.72-.36,4.9*rng(),(rng()-.5)*.63);
            p.scale.set(1.39*s,s*(.42+.49*rng()),s);
            p.updateMatrix();
            stones.setMatrixAt(n,p.matrix);
            stones.setColorAt(n++,c.setHex(0xcbc9b9).multiplyScalar(.65+.9*rng()));
        }
        stones.count=n;
        w.scene.add(stones);
    }
    for(const mesh of rocks) mesh.computeBoundingBox();
}
