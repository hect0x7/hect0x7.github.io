import { staticPatches } from './surfaces.js?v=110';
import * as T from 'three';
import { gardens } from './cherry-avenue.js?v=110';
import { loadBin, loadGlb, loadSurfaceTexture, sceneAssetUrl } from './glb-assets.js?v=110';

const {lerp,smoothstep}=T.MathUtils;
const asset=file=>sceneAssetUrl('05_sumaura',file);
const {sin,cos,abs,hypot,floor,PI,SQRT1_2:k}=Math;

// Continue the reflected sea beyond the horizon in the sky pass.
function strait(w) {
    w.dome.uniforms.clouds={value:loadSurfaceTexture(asset('clouds.webp'),w,{anisotropy:1})};
    w.dome.uniforms.level={value:0};
    w.dome.fragmentShader=`
        uniform vec3 zenith,horizon,sunDir,sunColor;
        uniform sampler2D clouds,noiseMap;
        uniform float time,level;
        varying vec3 ray;
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y);
            float blue=smoothstep(.2,.65,nightMix);
            vec3 sky=mix(horizon,zenith,1.-exp(-h*8.4));
            sky.r=max(.002,sky.r-.029*smoothstep(.02,.14,h)*(1.-nightMix));
            vec2 uv=vec2(.5+.88*d.x+.00026*time,.018+3.52*h);
            vec2 c=texture2D(clouds,uv).rg;
            c*=step(uv.y,1.)*smoothstep(.0,.08,h*6.)*(1.-smoothstep(.44,.52,abs(d.x)));
            vec3 cloud=mix(vec3(.46,.57,.88)*sunColor,vec3(1.14,.46,.33),duskMix);
            sky=mix(sky,cloud,c.r*(1.-blue))+c.g*sunColor*.52*(1.-blue);
            float mu=clamp(dot(d,sunDir),0.,1.);
            float disk=1.-smoothstep(.009,.011,length(d-sunDir));
            sky+=sunColor*solarEnergy*(.17*pow(mu,9.)+.53*pow(mu,128.)+15.*disk);
            if(d.y<0.){
                float range=(cameraPosition.y-level)/max(.0001,-d.y);
                vec2 p=cameraPosition.xz+d.xz*range;
                vec2 wind=vec2(time*.013,-time*.003);
                // Filter deep-water waves before their projected wavelength
                // falls below a pixel. Resolve smaller highlights in ray space.
                vec2 current=mat2(.94,.342,-.342,.94)*p;
                float swell=texture2D(noiseMap,current*vec2(.0011,.0016)+wind*.09).g;
                float wave=texture2D(noiseMap,p*vec2(.003,.009)+wind).r;
                float breeze=texture2D(noiseMap,current*.00024+wind*.04).r;
                float shelf=smoothstep(.036,.26,-d.y+.08*(breeze-.5));
                vec3 sea=mix(vec3(.003,.107,.30),vec3(.006,.196,.29),shelf);
                sea=mix(sea,vec3(.139,.083,.115),duskMix);
                sea=mix(sea,vec3(.008,.018,.076),blue);
                sea*=.84+.17*breeze+.15*swell;
                vec2 facet=vec2(atan(d.x,-d.z),d.y)*vec2(13.5,68.);
                vec2 drift=texture2D(noiseMap,facet*.067+wind*.14).rg;
                facet+=.037*vec2(swell,wave)+.55*drift;
                float cap=texture2D(noiseMap,facet+wind*.85).r;
                float chop=texture2D(noiseMap,mat2(2.19,.94,-.94,2.19)*facet-wind*.72).g;
                float sheen=pow(max(0.,dot(normalize(d.xz),normalize(sunDir.xz))),12.);
                float crest=smoothstep(.555,.82,.39*chop+.42*cap+.19*wave);
                sea+=sunColor*solarEnergy*((.012+.043*sheen+.26*duskMix*sheen)*smoothstep(.14,.86,.38*cap+.32*wave+.30*drift.g)
                    +(.17+.61*sheen)*crest*crest*smoothstep(.008,.066,-d.y));
                sky=mix(sea,horizon,1.-exp(-range*range*5.4e-8));
            }
            gl_FragColor=vec4(sky,1.);
        }`;
}

// Fog for the 2–39 km band. Derivative normals retain crisp facades on
// shared box vertices. The last few metres of beach fade to pale surf.
function coastMaterial(w) {
    return new T.ShaderMaterial({
        side:T.FrontSide, uniforms:{...w.sky,level:{value:0}},
        vertexShader:`
            attribute vec3 color;
            varying vec3 surface,albedo;
            void main(){
                vec4 p=modelMatrix*vec4(position,1.);
                surface=p.xyz;
                albedo=color;
                gl_Position=projectionMatrix*viewMatrix*p;
            }`,
        fragmentShader:`
            varying vec3 surface,albedo;
            uniform vec3 sunDir,sunColor,horizon;
            uniform float level,nightMix,lampMix,washMix,time;
            uniform sampler2D noiseMap;
            void main(){
                float height=surface.y-level;
                if(height<0.)discard;
                vec3 n=normalize(cross(dFdx(surface),dFdy(surface)));
                float dist=distance(cameraPosition,surface);
                float light=max(0.,dot(n,sunDir));
                float band=smoothstep(.33,.52,fract(height*.303));
                float windows=mix(.47,1.,band);
                vec3 col=albedo*(.16+.72*light)*sunColor;
                if(height>5.4){
                    col*=mix(windows,1.,abs(n.y));
                    col*=vec3(.86,.92,1.);
                }
                if(abs(albedo.r-.054)<.002 && abs(albedo.g-.091)<.003){
                    vec2 district=surface.xz*.051+vec2(.23,.3)*sin(surface.zx*.009);
                    vec2 lane=abs(fract(district)-.5);
                    float park=texture2D(noiseMap,surface.xz*.00137).g;
                    float plots=texture2D(noiseMap,district*.063).r;
                    float streets=smoothstep(.40,.49,max(lane.x,lane.y))*smoothstep(370.,540.,length(surface.xz));
                    vec3 garden=mix(vec3(.026,.051,.017),vec3(.185,.215,.121),plots);
                    col=mix(garden,vec3(.108,.107,.105),streets)*(.55+.55*park)*sunColor;
                }
                if(height<5.4 && albedo.r>.88)col=vec3(.45,.35,.26)*sunColor;
                if(height<.44 && albedo.r>.88)col=vec3(.62,.74,.77)*sunColor;
                col*=mix(.84,1.,smoothstep(0.,6.,height));
                float haze=1.-exp(-dist*.00021);
                col*=1.-.81*nightMix;
                float seed=fract(sin(dot(floor(surface.xz*.34),vec2(8.1,5.3)))*73.3);
                float lit=smoothstep(.81,.91,seed)*(.92+.08*sin(1.8*time+seed*127.));
                col+=vec3(1.9,.83,.26)*lit*band*(1.-abs(n.y))*lampMix*(.27+.73*washMix)*step(2.,height);
                col=mix(col,horizon*1.11,haze);
                gl_FragColor=vec4(col,1.);
            }`
    });
}

// The seven survey trunks have faceted normals and no bark coordinates.
// Weld normals across the duplicated triangle seams, then sample bark in
// local metres so each fork keeps its grain on the reverse side as well.
function barkGeometry(node){
    const geo=node.geometry,p=geo.attributes.position;
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    const v=new T.Vector3(),normals=new Map(),groups=[];
    geo.computeVertexNormals();
    const normal=geo.attributes.normal;
    for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(node.matrix);
        uv.setXY(i,(v.x+.73*v.z)*1.4,v.y*.38+.24*v.z);
        const key=[p.getX(i),p.getY(i),p.getZ(i)].join('/');
        if(!normals.has(key))normals.set(key,new T.Vector3());
        groups[i]=normals.get(key).add(v.fromBufferAttribute(normal,i));
    }
    for(let i=0;i<p.count;i++){
        const n=groups[i].normalize();
        normal.setXYZ(i,n.x,n.y,n.z);
    }
    geo.setAttribute('uv',uv);
    return geo;
}

// The two trees below the deck grow in lookout-relative metres. Keep the
// lower forks connected to their own whorl of flower-bearing shoots.
function lookoutCherries(w,root,own,anchors,texture,contact,soil,eye){
    let seed=731;
    const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const vector=(...v)=>new T.Vector3(...v);
    const shift=(p,a,r,h)=>p.clone().add(vector(r*cos(a),h,r*sin(a)));
    const wood=[],uv=[],faces=[],sprays=[],st=[],colors=[],indices=[],flowers=[];
    // Parallel transport along the grain keeps UVs continuous through bends.
    function limb(points,radii,sides,steps,phase=rand()*6.28){
        const curve=new T.CatmullRomCurve3(points);
        const rings=steps*(points.length-1),frame=curve.computeFrenetFrames(rings,false);
        const start=wood.length/3;
        let distance=0,prev;
        for(let j=0;j<=rings;j++){
            const t=j/rings,p=curve.getPointAt(t),q=curve.getUtoTmapping(t)*(points.length-1);
            const m=Math.min(points.length-2,floor(q));
            const r=lerp(radii[m],radii[m+1],q-m);
            if(prev)distance+=p.distanceTo(prev);
            prev=p;
            const collar=1+.25*Math.exp(-(((distance-radii[0]*.8)/radii[0])**2));
            for(let i=0;i<=sides;i++){
                const a=i*2*PI/sides;
                const bark=r*collar*(1+.065*cos(5*a+phase+2*t)+.038*sin(3*a-7*t)+.027*sin(9*a+12*t));
                const v=p.clone().addScaledVector(frame.normals[j],bark*cos(a))
                    .addScaledVector(frame.binormals[j],bark*sin(a));
                wood.push(v.x,v.y,v.z);
                // An integer number of bark repeats closes the girth seam.
                uv.push(phase+i/sides*Math.ceil(2*PI*radii[0]/.68),distance/.68);
                if(i<sides && j<rings){
                    const lo=start+j*(sides+1)+i,hi=lo+sides+1;
                    faces.push(lo,lo+1,hi,hi,lo+1,hi+1);
                }
            }
            if(r>.085)w.block(p.x,p.z,1.84*r,1.84*r,eye+p.y-r-.13,eye+p.y+r+.13);
        }
        return curve;
    }
    function shoot(p,end,a,r,sides){
        const span=p.distanceTo(end);
        return limb([p,shift(p.clone().lerp(end,.32),a+.9,.082*span,.06*span),
            shift(p.clone().lerp(end,.7),a-1.3,.053*span,-.03*span),end],
            [r,r*.78,r*.48,r*.17],sides,sides>7?5:2);
    }
    // A cupped, fixed spray faces out from each twig. The last few centimetres
    // carry individual five-petal flowers, including the reverse of the crown.
    function bloom(p,a,r){
        const key=T.MathUtils.clamp(.78+.092*p.y-.035*p.x+.18*rand(),.48,1.26);
        const tint=new T.Color(1,.58+.25*rand(),.75+.14*rand()).multiplyScalar(key);
        const tile=rand()<.4?0:1;
        const pitch=rand()*1.63-.61;
        for(const turn of [0,PI/2]){
            const b=sprays.length/3,angle=a+turn;
            const axis=vector(cos(angle)*cos(pitch),sin(pitch),sin(angle)*cos(pitch));
            const side=vector(-sin(angle),0,cos(angle)),up=side.clone().cross(axis);
            for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]){
                const tip=!u&&!v;
                const q=p.clone().addScaledVector(side,u*r).addScaledVector(up,(v+.69)*r)
                    .addScaledVector(axis,tip ? .42*r : 0);
                sprays.push(q.x,q.y,q.z);
                st.push((tile+.5+.494*u)*.5,(1.5+.494*v)*.5);
                const light=tip?1.14:.87+.15*v;
                colors.push(tint.r*light,tint.g*light,tint.b*light);
            }
            for(let j=0;j<4;j++)indices.push(b+j,b+(j+1)%4,b+4);
        }
        for(let i=0;i<6;i++){
            const f=shift(p,rand()*6.28,.026+.065*rand(),.15*rand()-.063);
            flowers.push([p,f,tint]);
        }
    }
    for(let j=0;j<2;j++){
        const sign=j?1:-1,x=j?5.85:-6.05,z=j?-5.62:-5.43;
        const y=soil(x,z)-eye,base=vector(x,y,z),anchor=anchors[j];
        contact((x-z)*k,(x+z)*k,2.6);
        const bole=limb([shift(base,0,0,-.55),shift(base,0,0,.14),
            vector(x+.21*sign,y+1.03,z+.14),vector(x+.16*sign,.1,z-.17),
            vector(x+.52*sign,1.38,z-.04),vector(x+.26*sign,2.83,z+.34)],
            [.49,.38,.30,.246,.159,.043],24,9);
        for(let i=0;i<7;i++){
            const a=i*2.4+rand()*.46;
            const end=shift(base,a,.92+rand()*.67,0);
            end.y=soil(end.x,end.z)-eye-.13;
            limb([shift(base,a,.06,.62),shift(base,a,.45,.1),end],[.19,.117,.032],14,5);
        }
        // Healed branch stubs swell around the old cuts. The last ring
        // rolls back into the trunk, closing the end of each knot.
        for(let i=0;i<5;i++){
            const p=bole.getPointAt(.28+i*.107),a=j+i*2.4;
            const r=.31-i*.029;
            limb([p,shift(p,a,r,.083),shift(p,a,r+.048,.107),shift(p,a,r-.02,.107)],
                [.121,.084,.055,.002],11,4,a);
        }
        // Lift the leeward spray above the rising bank, and carry it on
        // a spreading lower fork rather than bending down to the soil.
        anchor.x+=sign*(j?.54:.23);
        anchor.y+=j?.28:-.16;
        const graft=bole.getPointAt(j?.233:.27);
        const low=limb([graft,graft.clone().lerp(anchor,.33).add(vector(-sign*.06,.10,.18)),
            graft.clone().lerp(anchor,.72).add(vector(sign*.065,-.08,-.074)),anchor],
            [.111,.081,.046,.026],18,6);
        for(let i=0;i<13;i++){
            const a=i*2.4+rand()*.49+j*1.57;
            const outer=i<8, height=outer?.64+rand()*1.13:2.6+rand()*1.14;
            const start=i===0?bole.getPointAt(.39):bole.getPointAt(.36+i*.044+rand()*.06);
            const tip=shift(vector(x+sign*.42,0,z),a,outer?2.4+rand()*.68:.66+rand()*1.32,height);
            // Inner scaffolds arch above the younger low limbs.
            if(sign*tip.x<3.2)tip.y+=1.12;
            const primary=shoot(start,tip,a,i===0?.052:.137-.004*i,16);
            for(let h=0;h<7;h++){
                const branch=a+(h%2?1:-1)*(.45+rand()*1.2);
                const fork=primary.getPointAt(.34+h*.108);
                const end=shift(fork,branch,.55+rand()*.65,.38+rand()*.93);
                const secondary=shoot(fork,end,branch,.044-.003*h,7);
                for(let n=0;n<7;n++){
                    const az=branch+n*2.4+rand()*.46;
                    const joint=secondary.getPointAt(.24+.125*n);
                    const bud=shift(joint,az,.19+rand()*.42,rand()*.69-.16);
                    const twig=shoot(joint,bud,az,.011,5);
                    for(const t of [.43,.78,1])bloom(twig.getPointAt(t),az+rand()*2,.19+rand()*.21);
                }
            }
        }
        // Flowering spurs break up the long exposed lower limb. Their
        // lateral stems terminate at the same nodes as the petal clusters.
        const canopySeed=seed;
        for(let i=0;i<6;i++){
            const start=low.getPointAt(.21+.14*i),a=i*2.4+j;
            const end=shift(start,a,.38+.33*rand(),.35+.46*rand());
            const fork=shoot(start,end,a,.033-.003*i,8);
            for(let h=0;h<6;h++){
                const joint=fork.getPointAt(.29+h*.14),dir=a+h*2.4;
                const bud=shift(joint,dir,.14+.19*rand(),.015+.32*rand());
                const twig=shoot(joint,bud,dir,.007,5);
                for(const t of [.5,.82,1])bloom(twig.getPointAt(t),dir,.1+.07*rand());
            }
        }
        // Fan the two grafts into curved stems. All are rooted in the low
        // fork, including the blossoms outlined against the strait.
        for(let i=0;i<7;i++){
            const end=shift(anchor,(i-3)*.58+(j?PI:0),.54+.57*rand(),.44+.71*rand());
            const leader=shoot(anchor,end,i,.022,7);
            for(let h=0;h<8;h++){
                const p=leader.getPointAt(.14+.122*h),a=2.4*h+i;
                const q=shift(p,a,.15+.23*rand(),.12+.21*rand());
                const twig=shoot(p,q,a,.006,5);
                for(const t of [.53,1])bloom(twig.getPointAt(t),a,.117+.067*rand());
            }
        }
        seed=canopySeed;
    }
    function mesh(pos,tex,tris,material,tints){
        const geo=new T.BufferGeometry();
        own(geo);
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
        if(tints)geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
        geo.setIndex(tris);
        geo.computeVertexNormals();
        const node=new T.Mesh(geo,material);
        node.castShadow=node.receiveShadow=true;
        root.add(node);
    }
    const bark=w.mat('bark',0x92665b,1,1,'cherry');
    bark.normalScale.setScalar(1.26);
    w.enhanceMicroDetail(bark,{tile:.32,normal:.2,contrast:.32,range:14});
    mesh(wood,uv,faces,bark);
    const spray=new T.MeshLambertMaterial({map:texture,vertexColors:true,side:T.DoubleSide,
        alphaTest:w.ultra?.24:.38,alphaToCoverage:w.ultra});
    // The spring atlas is premultiplied before mip generation. Recover the
    // petal colour independently of edge coverage, including on the back.
    function petalLight(shader){
        Object.assign(shader.uniforms,{nightMix:w.nightMix,duskMix:w.duskMix,sunDir:w.sunDir,sunColor:w.sunColor});
        shader.fragmentShader='uniform float nightMix,duskMix; uniform vec3 sunDir,sunColor;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
                vec3 key=mat3(viewMatrix)*sunDir;
                float through=max(0.,-dot(normalize(vViewPosition),key));
                float rim=1.-abs(dot(normal,normalize(vViewPosition)));
                float blue=smoothstep(.2,.65,nightMix);
                outgoingLight*=mix(vec3(1.),vec3(.54,.59,.83),blue);
                outgoingLight+=diffuseColor.rgb*(mix(vec3(.18),vec3(.033,.052,.14),blue)
                    +duskMix*sunColor*(.19+.61*through*through)*(.43+rim));
                #include <opaque_fragment>
            `);
    }
    spray.onBeforeCompile=shader=>{
        petalLight(shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
                vec4 flower=texture2D(map,vMapUv);
                vec3 pigment=flower.rgb/max(.01,flower.a);
                float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
                diffuseColor*=vec4(.15+.75*pigment*pigment,flower.a*smoothstep(.16,.54,facing));
            `);
    };
    own(spray);
    mesh(sprays,st,indices,spray,colors);
    const corolla=new T.BufferGeometry(),petals=[],pigment=[],triangles=[];
    for(let j=0;j<5;j++){
        const a=j*2*PI/5;
        for(const [u,v,h] of [[0,0,0],[-.38,.61,.17],[-.23,.98,.33],[.24,.97,.29],[.4,.61,.16]]){
            petals.push(u*cos(a)+v*sin(a),v*cos(a)-u*sin(a),h*.26);
            pigment.push(1,v?.96:.18,v?.99:.26);
        }
        const i=5*j;
        triangles.push(i,i+2,i+1,i,i+3,i+2,i,i+4,i+3);
    }
    // Three-sided pedicels run from the twig to the centre of each flower.
    for(let i=0;i<3;i++){
        const a=i*PI*2/3;
        for(const z of [-1,0]){
            petals.push(.047*cos(a),.047*sin(a),z);
            pigment.push(.24,.087,.048);
        }
        const u=25+i*2,v=25+(i+1)%3*2;
        triangles.push(u,v,u+1,v,v+1,u+1);
    }
    corolla.setAttribute('position',new T.Float32BufferAttribute(petals,3));
    corolla.setAttribute('color',new T.Float32BufferAttribute(pigment,3));
    corolla.setIndex(triangles);
    corolla.computeVertexNormals();
    const silk=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    silk.onBeforeCompile=petalLight;
    const blooms=new T.InstancedMesh(corolla,silk,flowers.length),place=new T.Object3D();
    own(corolla);own(silk);own(blooms);
    flowers.forEach(([joint,point,tint],i)=>{
        place.position.copy(point);
        place.lookAt(point.clone().sub(joint).add(point));
        place.rotateZ(rand()*6.28);
        const r=.017+.009*rand();
        place.scale.set(r,r,joint.distanceTo(point));
        place.updateMatrix();
        blooms.setMatrixAt(i,place.matrix);
        blooms.setColorAt(i,tint);
    });
    blooms.receiveShadow=true;
    root.add(blooms);
    return camera=>{
        const p=camera.position;
        blooms.visible=hypot(p.x,p.y-eye-2,p.z+5.5)<(blooms.visible?39:34);
    };
}

function orchard(w,root,own,data,texture,contact,soil,eye,bark) {
    const random=w.rng,pivot=new T.Object3D(),p=new T.Vector3(),c=new T.Color();
    const trees=Array.from({length:7},()=>[]);
    // Only the two graft positions are needed from the survey (Z up).
    const anchors=[0,16].map(i=>new T.Vector3(data[i+3],data[i+11],-data[i+7]));
    root.getObjectByName('Sprig').removeFromParent();
    const closeFlowers=lookoutCherries(w,root,own,anchors,texture,contact,soil,eye);
    const start=32+7*96*3;
    for(let i=start;i<data.length;i+=6){
        const [x,y,h,r,k,bloom]=data.subarray(i,i+6);
        trees[k].push([x,-y,soil(x,-y)-eye,r,bloom,1]);
    }
    // Young trees along the contour below the lookout. The lower bank
    // carries the flowering canopy through to the foot of the cableway.
    for(const [x,z,k,s] of [[-6.7,-16.2,1,.84],[-3.3,-15.8,2,.67],[.8,-18.2,3,.73],[4.8,-16,0,.53]]){
        trees[k].push([x,z,soil(x,z)-eye,x*.82,1,s]);
    }
    // Continue the original seven species behind the still camera along the walk.
    for(let x=-270;x<270;x+=5)for(let z=-270;z<270;z+=5){
        const a=x+random()*7-1+2*sin(z*.17),b=z+random()*7-1+2*cos(x*.19),u=(a-b)*Math.SQRT1_2,v=(a+b)*Math.SQRT1_2;
        if(hypot(a,b)>276 || hypot(a,b)<10 || abs(a)<-b*.53+11 && b>-202 ||
            v<-49 && v>-77 && abs(u+31)<12 ||
            abs(u+20)<3 && v>-105 || abs(v)<3 && abs(u+10)<14 ||
            abs(v+48)<7 && abs(u+28)<14 || abs(v-35)<6 && abs(u+20)<10 ||
            abs(.573*(a-16.54)-.82*(b+98))<9 && abs(a)<100 || v < -230 && u < -125)continue;
        const grove=sin(a*.105+b*.072)+cos(b*.166-.052*a)+.6*sin(.29*a-.26*b);
        if(grove+random()*2<-.94)continue;
        const k=random()<.34-.12*grove?4+Math.floor(random()*3):Math.floor(random()*4);
        trees[k].push([a,b,soil(a,b)-eye,random()*6.28,1,.64+random()*.58]);
    }
    // Taper the grove into mixed woodland below the trail, extending
    // beyond the square edge of the original camera survey.
    for(let i=0;i<3600;i++){
        const angle=random()*Math.PI*2,r=254+random()*128;
        const x=cos(angle)*r,z=sin(angle)*r;
        const k=4+Math.floor(random()*3);
        trees[k].push([x,z,soil(x,z)-eye,angle,1,.75+1.24*random()]);
    }
    const beds=gardens(w);
    for(let i=0;i<520;i++){
        const u=-20+(random()-.5)*12,v=random()*101-86;
        if(abs(u+20)<1.83 || abs(v)<2.6 || abs(v+47.77)<2.8)continue;
        const x=(u+v)*Math.SQRT1_2,z=(v-u)*Math.SQRT1_2;
        const plant=random()<.45?beds.shrub:beds.patch;
        plant(x,soil(x,z),z,.48+.73*random());
    }
    beds.finish();
    // Procedural fans for the flowering tips, fuller thickets beneath.
    // Rotate within the fan plane, keeping a border inside each mip cell.
    const clusterUV=`
        vec2 sprigUV(vec2 uv,float id){
            return (.01+.98*uv+vec2(mod(id,2.),1.-floor(id*.5)))*.5;
        }`;
    const filteredSpray=`
        vec4 filteredSpray(sampler2D atlas,vec2 st){
            vec4 leaf=texture2D(atlas,st,.14);
            float alpha=smoothstep(.14,.72,leaf.a);
            if(alpha<${w.ultra?'.04':'.4'})discard;
            vec3 pigment=leaf.rgb/max(leaf.a,.01);
            return vec4(.076+.92*pigment*pigment,alpha);
        }`;
    // Keep gold transmission on the sunward edges in both canopy LODs.
    const crownKey=`
        uniform vec3 sunColor,sunDir;
        uniform float nightMix,duskMix;
        vec3 canopyLight(float wrap){
            vec3 key=mix(vec3(.76,.85,1.),sunColor,.73)*(.59+.60*sunDir.y);
            key+=duskMix*(vec3(.13,.095,.14)+sunColor*wrap*wrap*.39);
            return mix(key,vec3(.125,.145,.298)+sunColor*wrap*.116,smoothstep(.2,.65,nightMix));
        }`;
    const lightCrown=`
        vec2 key=(mat3(viewMatrix)*sunDir).xy;
        float wrap=clamp(.5+dot(position.xy,key),.06,1.);
        pigment=instanceColor*canopyLight(wrap);
        pigment*=mix(vec3(.39,.35,.46),vec3(1.23,1.21,1.18),wrap);`;
    const material=new T.ShaderMaterial({
        alphaToCoverage:w.ultra,
        uniforms:{...w.sky,sprays:{value:texture}},
        vertexShader:`
            varying vec3 pigment;
            varying vec2 st;
            uniform float time;
            ${crownKey}
            ${clusterUV}
            void main(){
                vec4 center=modelViewMatrix*instanceMatrix[3];
                float tile=instanceMatrix[0].x;
                float size=instanceMatrix[1].y;
                st=sprigUV(uv,tile);
                float a=instanceMatrix[2].z;
                // Let the spray overlap the last few centimetres of its twig.
                center.z+=.075*size;
                center.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*size;
                center.x+=.021*sin(time*1.63+instanceMatrix[3].x*.64+instanceMatrix[3].z);
                ${lightCrown}
                gl_Position=projectionMatrix*center;
            }`,
        fragmentShader:`
            varying vec3 pigment;
            varying vec2 st;
            uniform sampler2D sprays;
            ${filteredSpray}
            void main(){
                gl_FragColor=vec4(pigment,1.)*filteredSpray(sprays,st);
            }`
    });
    const quad=new T.PlaneGeometry();
    own(material);own(quad);
    // Fixed, scalloped spray clusters around a branching scaffold. Outer skirts
    // lean out, upper whorls turn skyward so the crowns also close from above.
    const vertices=[],layers=[],tex=[],indices=[];
    // Keep the distant silhouette inexpensive. The two forks follow bends in
    // the leader at different heights and finish inside the lower sprays.
    function limb(points){
        const start=vertices.length/3;
        for(let j=0;j<points.length;j++)for(let i=0;i<4;i++){
            const [x,y,z,r]=points[j],a=i*PI*.5;
            vertices.push(x+r*sin(a),y,z+r*cos(a));
            layers.push(-2,.6+.3*cos(a),0);
            tex.push(0,0);
            const lo=start+j*4+i,hi=start+j*4+(i+1)%4;
            if(j+1<points.length)indices.push(lo,hi,lo+4,hi,hi+4,lo+4);
        }
    }
    const low=[.22,2.12,-.09],high=[-.11,3.69,.26];
    limb([[0,-.68,0,.43],[...low,.25],[...high,.17],[.57,5.06,.47,.093],[.39,6.47,.83,.018]]);
    limb([[...low,.15],[1.15,3.6,-.42,.106],[2.26,4.29,-.36,.066],[2.71,5.63,.12,.012]]);
    limb([[...high,.105],[-1.36,4.48,.13,.065],[-2.05,5.78,-.46,.014]]);
    // Cross the upper sprays with upright clusters through the same centres.
    // A grazing view then sees blossom underneath every horizontal lobe.
    for(let j=0;j<31;j++){
        const upright=j>=24,i=upright?j-7:j;
        const a=i*2.39996,ring=i<9?0:i<17?1:2;
        const pitch=upright?-.18:[.24,.69,1.21][ring]+.21*cos(a*7);
        const radius=[3.01,2.44,1.67][ring]+.74*sin(i*7);
        const h=[5.53,7.21,8.04][ring]+.77*cos(i*4)-(upright?.46:0);
        const scale=(upright?1.74:2.14)+.38*cos(7*a),base=vertices.length/3;
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]){
            const bulge=u===0?.17:0;
            const r=radius-v*scale*sin(pitch)+bulge*cos(pitch);
            vertices.push(r*sin(a)+u*scale*cos(a),h+v*scale*cos(pitch)+bulge*sin(pitch),r*cos(a)-u*scale*sin(a));
            layers.push(pitch,.34+ring*.207+.14*v+.51*bulge,a);
            tex.push(.5+(j%2?.5:-.5)*u,.5+.5*v);
        }
        for(let j=0;j<4;j++)indices.push(base+j,base+(j+1)%4,base+4);
    }
    const crown=new T.BufferGeometry();
    crown.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    crown.setAttribute('layer',new T.Float32BufferAttribute(layers,3));
    crown.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    crown.setIndex(indices);
    own(crown);
    const distant=new T.ShaderMaterial({
        alphaToCoverage:w.ultra,
        uniforms:{...w.sky,atlas:{value:texture}},
        side:T.DoubleSide,
        vertexShader:`
            attribute vec3 layer;
            varying vec3 pigment;
            varying vec3 st;
            varying float facing;
            ${crownKey}
            ${clusterUV}
            void main(){
                float tile=2.+step(instanceColor.r,.39);
                st=vec3(sprigUV(uv,tile),layer.x);
                float pitch=layer.x;
                vec3 axis=normalize(mat3(instanceMatrix)*vec3(sin(layer.z)*cos(pitch),sin(pitch),cos(layer.z)*cos(pitch)));
                // Use a single direction across all four triangles of a fan.
                // Fade oblique clusters before the petals stretch into streaks.
                vec3 ray=cameraPosition-(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
                facing=abs(dot(axis,normalize(ray)));
                float light=.81+.37*dot(sunDir,axis);
                vec3 base=layer.x< -1.?vec3(.087,.055,.041):instanceColor;
                pigment=base*canopyLight(light)
                    *layer.y*mix(vec3(.72,.71,.86),vec3(1.28,1.26,1.18),light);
                gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec3 pigment;
            varying vec3 st;
            varying float facing;
            uniform sampler2D atlas;
            ${filteredSpray}
            void main(){
                gl_FragColor=vec4(pigment,1.);
                if(st.z> -1.){
                    gl_FragColor*=filteredSpray(atlas,st.xy);
                    gl_FragColor.a*=smoothstep(.55,.85,facing);
                    if(gl_FragColor.a<${w.ultra?'.04':'.4'})discard;
                }
            }`
    });
    own(distant);
    // Grow each local crown and its wood together. A private seed keeps the
    // planting grid, colours and the rest of the scene independent of branching.
    function sapling(kind,close){
        let seed=731+4099*kind;
        const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
        const shift=(p,a,r,h)=>new T.Vector3(p.x+r*cos(a),p.y+h,p.z+r*sin(a));
        const wood=[],uv=[],faces=[],sprays=[],spurs=[];
        function spray(tip,size){
            const roll=rand()*2*PI;
            const tile=kind>=4?3:size>1.3?2:1;
            const lit=T.MathUtils.clamp(.56+.106*(tip.y-5)-tip.x*.044+.14*rand(),.39,1.18);
            sprays.push({tip,size,tile,lit,roll});
        }
        function limb(points,radius,sides,steps){
            const curve=new T.CatmullRomCurve3(points);
            const frame=curve.computeFrenetFrames(steps,false);
            const phase=rand()*6.28,start=wood.length/3,length=curve.getLength();
            for(let j=0;j<=steps;j++){
                const t=j/steps,center=curve.getPointAt(t);
                const r=radius*(1-.94*t)*(1+.19*Math.exp(-t*16));
                for(let i=0;i<=sides;i++){
                    const a=2*PI*i/sides,grain=r*(1+.065*sin(3*a+phase+5*t));
                    const v=center.clone().addScaledVector(frame.normals[j],grain*cos(a))
                        .addScaledVector(frame.binormals[j],grain*sin(a));
                    wood.push(v.x,v.y,v.z);
                    uv.push(phase+i/sides*Math.ceil(2*PI*radius/.66),t*length/.66);
                    if(i===sides || j===steps)continue;
                    const lo=start+j*(sides+1)+i,hi=lo+sides+1;
                    faces.push(lo,lo+1,hi,hi,lo+1,hi+1);
                }
            }
            return curve;
        }
        function fork(base,tip,a,radius,sides,steps){
            const bend=(rand()<.5?-1:1)*base.distanceTo(tip);
            return limb([base,shift(base.clone().lerp(tip,.29),a+1.57,.102*bend,.062*abs(bend)),
                shift(base.clone().lerp(tip,.69),a+1.57,-.052*bend,-.045*abs(bend)),tip],
                radius,sides,steps);
        }
        const a=rand()*6.28,lean=.41+rand()*.62,height=7.74+rand()*.99;
        const origin=new T.Vector3(),leader=shift(origin,a,lean,height);
        const trunk=limb([new T.Vector3(0,-.69,0),origin,shift(origin,a,.16,1.25),
            shift(origin,a+.83,.43,2.58),shift(origin,a-.31,lean,4.11),
            shift(origin,a+.59,lean*.72,5.85),leader],.382,close?24:10,close?32:23);
        spray(leader,2.39);
        for(let i=0;i<8;i++){
            const angle=a+i*2.4+.62*rand(),t=.265+i*.082+.033*rand();
            const base=trunk.getPointAt(t);
            const span=(3.08+rand()*.91)*(1-.059*i);
            const end=shift(base,angle,span,Math.max(1.27,5.05+.39*i+rand()*.85-base.y));
            const primary=fork(base,end,angle,.156-.014*i,close?12:7,close?12:10);
            spurs.push({primary,angle});
            spray(end,1.77+rand()*.5);
            for(let j=0;j<4;j++){
                const dir=angle+(j%2?1:-1)*(.54+rand()*1.04);
                const joint=primary.getPointAt(.28+.185*j+.064*rand());
                const tip=shift(joint,dir,.74+.66*rand(),.57+rand()*1.09);
                const secondary=fork(joint,tip,dir,.054-.011*j,5,6);
                spray(tip,1.58+rand()*.68);
                for(let n=0;n<3;n++){
                    const az=dir+2.4*n+rand(),p=secondary.getPointAt(.34+.234*n+.067*rand());
                    const bud=shift(p,az,.29+.44*rand(),.61*rand()-.12);
                    fork(p,bud,az,.014-.004*n,4,4);
                    spray(bud,.73+.65*rand());
                }
            }
        }
        // Short flowering spurs grow below the longer side branches.
        for(const {primary,angle} of spurs){
            for(let j=0;j<3;j++){
                const p=primary.getPointAt(.19+j*.215+.05*rand());
                const az=angle+(j===1?-1:1)*(1.03+.81*rand());
                const tip=shift(p,az,.42+.38*rand(),.14+.48*rand());
                const spur=fork(p,tip,az,.026-.006*j,4,5);
                spray(spur.getPointAt(.68),.43+.26*rand());
                spray(tip,.56+.31*rand());
            }
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(wood,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geo.setIndex(faces);
        geo.computeVertexNormals();
        own(geo);
        return {geo,sprays};
    }
    // 46 m detail radius on the two source planting grids. Reserve a
    // margin for overlap and the denser front row, uploading live rows only.
    const kRoot=Math.SQRT1_2,capacity=w.ultra ? 580 : 260;
    const forest=[],trunks=[],crowns=[];
    for(let k=0;k<7;k++){
        const node=root.getObjectByName('Trunk'+k);
        // Both LODs share identical curve knots, forks and flowering tips.
        // Densify only the wood in reach of the camera.
        const {geo,sprays}=sapling(k,false);
        crowns.push(sprays);
        const wood=new T.InstancedMesh(geo,bark,capacity);
        own(wood);
        node.removeFromParent();
        root.add(wood);
        wood.frustumCulled=false;
        wood.castShadow=wood.receiveShadow=true;
        trunks.push(wood);
        for(const [x,z,h,r,bloom,scale] of trees[k]){
            const s=z<-7 && z>-16 && abs(x)<7 && scale>=1?scale*.81:scale;
            const u=(x-z)*kRoot,v=(x+z)*kRoot;
            if(v< -92 || abs(u+20)<2.7 || abs(v+48)<7 && abs(u+28)<14 ||
                abs(v)<7.2 && abs(u+9)<16 || abs(v-35)<5 && abs(u+20)<9 ||
                abs(.573*(x-16.54)-.82*(z+98))<9 && abs(x)<104)continue;
            if(v< -49 && u>-38 && u+v< -67 && u+v>-104)continue;
            if(z<-7 && abs(x)<-z*.4 && h+10.4*s>-.11*(-z))continue;
            pivot.position.set(x,h-.29*s,z);
            pivot.rotation.y=r;
            pivot.scale.setScalar(s);
            pivot.updateMatrix();
            if(hypot(x,z)<204)w.block(x,z,.48*s,.48*s,h+eye-.35,h+eye+3.3*s);
            const tone=.69+random()*.38,rose=random();
            const tint=k>=4?new T.Color(.091+.05*rose,.148+.09*rose,.068):
                new T.Color(1.08,.81+.22*rose,.92+.19*rose);
            const m=pivot.matrix.clone().scale(new T.Vector3(.79+.46*random(),.85+.32*random(),.82+.35*random()));
            contact(u,v,4.9*s);
            forest.push({x,z,h,k,bloom,s,tint:tint.multiplyScalar(tone),m,matrix:pivot.matrix.clone()});
        }
    }
    if(w.ultra)for(let k=0;k<7;k++){
        const wood=new T.InstancedMesh(sapling(k,true).geo,bark,capacity);
        own(wood);
        wood.frustumCulled=false;
        wood.castShadow=wood.receiveShadow=true;
        root.add(wood);
        trunks.push(wood);
    }
    // A single unculled forest submitted the whole coast to every
    // shadow refresh. Each camera can now reject distant stands.
    const tiles=new Map();
    for(const tree of forest){
        const key=Math.floor(tree.x/48)+','+Math.floor(tree.z/48);
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push(tree);
    }
    // Clip the shadow pass to the sprays too. Trunks use the full silhouette.
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
    depth.onBeforeCompile=shader=>{
        shader.uniforms.sprays={value:texture};
        shader.vertexShader='attribute vec3 layer; varying vec3 coord;'+clusterUV+'\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`#include <begin_vertex>
            coord=vec3(sprigUV(uv,2.+step(instanceColor.r,.39)),layer.x);`);
        shader.fragmentShader='varying vec3 coord; uniform sampler2D sprays;\n'+shader.fragmentShader.replace(
            '#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
            if(coord.z> -1. && texture2D(sprays,coord.xy).a<.31)discard;`);
    };
    const stands=[];
    for(const trees of tiles.values()){
        const far=new T.InstancedMesh(crown,distant,trees.length);
        trees.forEach((tree,i)=>{
            tree.stand=far;
            far.setMatrixAt(i,tree.m);
        });
        // Keep the conservative full-tile bound as near trees move out.
        far.computeBoundingSphere();
        far.castShadow=true;
        far.customDepthMaterial=depth;
        stands.push(far);
    }
    own(depth);
    const limit=capacity*Math.max(...crowns.map(row=>row.length));
    const near=new T.InstancedMesh(quad,material,limit);
    for(const o of [near,...stands]){
        own(o);
        o.frustumCulled=o!==near;
        o.renderOrder=2;
        root.add(o);
    }
    const last=new T.Vector3(Infinity,0,0),m=new T.Matrix4();
    function refresh(eyePos){
        if(last.distanceToSquared(eyePos)<1)return;
        last.copy(eyePos);
        let b=0;
        for(const stand of stands)stand.count=0;
        for(const wood of trunks)wood.count=0;
        for(const tree of forest){
            const {x,z,h,k,bloom,s,tint,matrix}=tree;
            const distance=(x-last.x)**2+(z-last.z)**2+(h+eye+6-last.y)**2;
            tree.close=w.ultra && distance<(tree.close?17*17:14*14);
            const wood=trunks[k+(tree.close?7:0)];
            if(distance>(tree.near?46*46:42*42) || b+crowns[k].length>limit || wood.count>=capacity){
                tree.near=false;
                tree.stand.setMatrixAt(tree.stand.count,tree.m);
                tree.stand.setColorAt(tree.stand.count++,tint);
                continue;
            }
            tree.near=true;
            wood.setMatrixAt(wood.count++,matrix);
            // Retain a lighter flush on sparse survey trees, including the tips.
            const width=s*(bloom?.81:.72);
            for(const {tip,tile,size,lit,roll} of crowns[k]){
                p.copy(tip).applyMatrix4(matrix);
                m.makeScale(tile,width*size,roll).setPosition(p);
                near.setMatrixAt(b,m);
                near.setColorAt(b++,c.copy(tint).multiplyScalar(lit));
            }
        }
        near.count=b;
        for(const o of [near,...stands,...trunks]){
            for(const attribute of [o.instanceMatrix,o.instanceColor]){
                if(!attribute || !o.count)continue;
                attribute.clearUpdateRanges();
                attribute.addUpdateRange(0,o.count*attribute.itemSize);
                attribute.needsUpdate=true;
            }
        }
    }
    refresh(new T.Vector3(0,eye,0));
    return (t,camera)=>{
        closeFlowers(camera);
        refresh(camera.position);
    };
}


// Each of the six cylinders has flat split normals after the PBR bake.
// Restore the smooth cross-section for a continuous filtered silhouette.
function filterWire(node) {
    const {position,normal}=node.geometry.attributes;
    const axis=new T.Vector3(cos(.61),.29,sin(.61)).normalize();
    const groups=new Map(),n=new T.Vector3();
    for(let i=0;i<position.count;i++){
        const id=[position.getX(i),position.getY(i),position.getZ(i)].join(',');
        if(!groups.has(id))groups.set(id,{normal:new T.Vector3(),indices:[]});
        const ring=groups.get(id);
        n.fromBufferAttribute(normal,i);
        if(abs(n.dot(axis))<.5){
            ring.indices.push(i);
            ring.normal.add(n);
        }
    }
    for(const {normal:v,indices} of groups.values()){
        v.normalize();
        for(const i of indices)normal.setXYZ(i,v.x,v.y,v.z);
    }
    normal.needsUpdate=true;
    const mat=node.material;
    mat.transparent=true;
    mat.side=T.FrontSide;
    mat.depthWrite=false;
    mat.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
            vec3 transformed=position+normal*.00044;
        `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 axis=normalize(mat3(viewMatrix)*vec3(.819648,.29,.572867));
            vec3 edge=normalize(cross(axis,vViewPosition));
            float across=abs(dot(normal,edge));
            // A strand narrower than a pixel already has partial MSAA coverage.
            float subpixel=smoothstep(.24,.83,fwidth(across));
            float coverage=mix(1.-smoothstep(.38,1.,across),.65,subpixel);
            diffuseColor.a=mix(.87,.64,smoothstep(35.,180.,length(vViewPosition)))*coverage;
            #include <opaque_fragment>
        `);
    };
}

// All windows, bodies and roofs of a moving vehicle share one draw and pivot.
function assembly(w) {
    const parts=[],pivot=new T.Object3D(),tint=new T.Color();
    function box(c,x,y,z,l,h,d,pitch=0,yaw=0,roll=0) {
        pivot.position.set(x,y,z);
        pivot.scale.set(l,h,d);
        pivot.rotation.set(pitch,yaw,roll,'YXZ');
        pivot.updateMatrix();
        parts.push([pivot.matrix.clone(),c]);
    }
    function finish(cellSize) {
        const model=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
        parts.forEach(([m,c],i)=>{ model.setMatrixAt(i,m);model.setColorAt(i,tint.setHex(c)); });
        if (cellSize) staticPatches(w,model,cellSize);
        else w.scene.add(model);
        parts.length=0;
        return model;
    }
    return {box,finish};
}

export function railway(w,{box,block,point,us,bends}) {
    const iron=new T.MeshLambertMaterial({color:0x403c3b});
    const ties=w.mat('wood',0x725d51);
    // A catenary wire is just 38 mm across. Let its coverage (and the
    // sleepers') settle into the ballast before it becomes a row of dots.
    for(const material of [iron,ties]) {
        material.transparent=true;
        material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
                diffuseColor.a*=1.-smoothstep(34.,164.,length(vViewPosition));
                if(diffuseColor.a<.002) discard;
                #include <opaque_fragment>
            `);
        };
    }
    const line=-101;
    // Sweep a single raised cross section along the same vertices as the
    // beach. The carriageway, ballast and rails all bend into town together.
    const profile=[[-111.18,3.89],[-111,4.86],[-103.6,4.86],[-103.25,4.975]];
    for(const c of [line-.693,line+.693])profile.push(
        [c-.064,4.975],[c-.043,5.222],[c+.043,5.222],[c+.064,4.975]);
    profile.push([-98.75,4.975],[-98.53,3.89]);
    const roadway=new T.PlaneGeometry(1,1,us.length-1,profile.length-1);
    const {position,uv}=roadway.attributes;
    let length=0;
    for(let i=0;i<us.length;i++) {
        if(i)length+=Math.hypot(us[i]-us[i-1],bends[i]-bends[i-1]);
        profile.forEach(([v,y],j)=>{
            const n=i+j*us.length;
            position.setXYZ(n,...point(us[i],bends[i]+v,y));
            uv.setXY(n,length,v);
        });
    }
    roadway.computeVertexNormals();
    const road=new T.MeshLambertMaterial({map:w.texture('stone',1,1,true)});
    road.onBeforeCompile=shader=>{
        // Fold the rail heads into the same continuous bed as the distant
        // tracks. Otherwise even a filtered map flashes on the narrow bevel.
        shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
            #include <beginnormal_vertex>
            float aerial=smoothstep(48.,185.,distance(cameraPosition,position));
            objectNormal=mix(objectNormal,vec3(0.,1.,0.),aerial);
        `).replace('#include <begin_vertex>',`
            #include <begin_vertex>
            transformed.y-=aerial*max(0.,position.y-4.975);
        `);
        // Filter the dash length as well as its width. Blend to a mean
        // reflectance once multiple stripes fall inside a pixel.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv;
            vec2 footprint=max(fwidth(p),vec2(.003));
            float gap=abs(p.y+107.33);
            float h=min(.16,.1*footprint.x);
            float dash=1.-smoothstep(.32-h,.32+h,abs(fract(p.x*.2)-.5));
            dash=mix(dash,.64,smoothstep(.78,2.2,footprint.x));
            float line=1.-smoothstep(.04,.09+footprint.y,abs(gap-3.42));
            float median=1.-smoothstep(.04,.09+footprint.y,gap);
            float paint=max(line,median*dash)*.13/(.13+footprint.y);
            float aerial=smoothstep(45.,186.,length(vViewPosition));
            vec3 surface=texture2D(map,p*.347).rgb;
            vec3 rock=vec3(.13,.134,.14)*(.69+surface);
            float heads=1.-smoothstep(.04,.08+footprint.y,abs(abs(p.y+101.)-.693));
            vec3 ballast=rock*vec3(.78,.71,.63)*(.72+.42*surface);
            ballast=mix(ballast,vec3(.038,.035,.031),heads*.16/(.16+footprint.y));
            vec3 tar=mix(rock,vec3(.72,.71,.66),paint*(1.-.31*aerial));
            float shoulder=1.-smoothstep(-110.87,-109.21,p.y);
            tar=mix(tar,vec3(.224,.21,.18),shoulder*(.57+.43*aerial));
            float boundary=clamp(footprint.y,.08,1.32);
            diffuseColor.rgb*=mix(tar,ballast,smoothstep(-103.4-boundary,-103.4+boundary,p.y));
        `);
    };
    w.mesh(roadway,road,false,true);
    function offset(u) {
        let lo=0,hi=us.length-1;
        while(hi-lo>1) {
            const i=(lo+hi)>>1;
            if(us[i]>u)hi=i;else lo=i;
        }
        return lerp(bends[lo],bends[hi],(u-us[lo])/(us[hi]-us[lo]));
    }
    // Reserve the train's full swept length, including the front and rear
    // bogies beyond the two reversing marks.
    block(-46,line,326,3.12,4.59,9.61);
    for(let u=-366;u<390;u+=.84)box(ties,u,line+offset(u),5.006,.185,2.19,.11);
    for(let u=-409;u<=543;u+=17) {
        const v=line+offset(u);
        box(iron,u,v+1.87,7.22,.138,.15,5.1);
        box(iron,u,v+.82,9.56,.115,2.66,.12);
        if(abs(u)<210) {
            block(u,v+1.87,.138,.15,4.67,9.77);
            block(u,v+.82,.115,2.66,9.5,9.62);
        }
        if(u<543)for(const y of [9.19,9.51])
            w.beam(iron,point(u,v,y),point(u+17,line+offset(u+17),y),.019);
    }
    for(const v of [-98,-103.13]) {
        block(-20,v,346,.09,4.87,5.72);
        for(let u=-302;u<=346;u+=3) {
            const d=v+offset(u);
            box(iron,u,d,5.12,.12,.12,1.09);
            if(u<346)w.beam(iron,point(u,d,5.58),point(u+3,v+offset(u+3),5.58),.054,.054,5);
        }
    }

    const train=assembly(w);
    for(let n=-1;n<=1;n++) {
        const x=n*13.1;
        const body=(c,u,y,v,l,h,d)=>train.box(c,u+x,y,v,l,h,d);
        body(0x314354,0,.45,0,11.94,.55,2.31);
        for(const x of [-4.4,-3.55,3.55,4.4])body(0x26292f,x,.28,0,.6,.56,1.62);
        body(0xe9ece5,0,2.07,0,12.72,2.65,2.61);
        body(0x8d9495,0,3.46,0,12.22,.13,2.36);
        for(const x of [-3,3])body(0xa5a9a9,x,3.61,0,2.28,.28,1.65);
        for(const s of [-1,1]) {
            body(0xac3526,0,1.34,s*1.318,12.72,.27,.036);
            body(0xf79144,0,1.12,s*1.318,12.72,.09,.036);
            for(let j=-4;j<=4;j++) {
                const door=abs(j)===3;
                body(door?0x627279:0x243b4b,j*1.31,door?2:2.47,s*1.319,1.19,door?2.34:1.01,.046);
            }
            body(0x263742,s*6.38,2.33,0,.063,1.36,2.51);
            body(0xa93228,s*6.38,1.23,0,.064,.57,2.51);
            for(const z of [-.88,.88])body(0xffffc1,s*6.42,1.44,z,.05,.19,.26);
        }
    }
    const cars=train.finish();
    cars.name='train';
    cars.rotation.y=PI/4;
    return time=>cars.position.set(...point(-46+142*sin(time*.069),line,5.222));
}

function waterfront(w,{point,sample,us,bends}) {
    const {box,finish}=assembly(w),r=w.rng;
    const walls=[0xecdac2,0xb7ac93,0xfff8ea,0xc8c4ba,0x8d9ca6,0xa89089,0xd4c2a7];
    const roof=[0x343941,0x495863,0xa77664,0x515863,0x777572,0x62514b,0xc5c8c6];
    const crowns=[],green=[0x596937,0x3a4736,0x57623d,0x6c8652];
    const choose=a=>a[floor(r()*a.length)];
    const strips=us.map((_,j)=>j).sort((a,b)=>us[a]>0&&us[b]<0?-1:us[a]<0&&us[b]>0?1:a-b);
    for(const j of strips) {
        if(!j || us[j]>2890 || us[j]<-2100 || us[j]>-250 && us[j]<207)continue;
        const u=(us[j-1]+us[j])*.5;
        const d=(bends[j-1]+bends[j])*.5;
        for(let i=0;i<(u<0?23:48);i++) {
            if(r()<.21)continue;
            const s=u+6.1*(r()-.5),v=d-90+i*6.73+r()*3.9;
            const [x,y,z]=point(s,v,sample(s,v));
            // Dark evergreen pockets separate the hillside neighbourhoods.
            if(r()<.138+.087*sin(u*.12+v*.048)) {
                const size=2.7+2.3*r();
                box(0x534437,x,y+.48,z,.47,size,.47);
                crowns.push({x,y:y+size*.51,z,size});
                continue;
            }
            const high=r()<.048 && i<24;
            const h=high?8+12*r():2.6+4.3*r(),l=3.8+3.44*r(),b=3.7+3*r(),a=PI/4+sin(u*.22)*.56;
            const base=choose(walls);
            const close=abs(u)<680;
            box(base,x,y+h/2-1.94,z,l,h+3.88,b,0,a);
            const colour=choose(roof);
            if(!high && r()<.68) {
                for(const e of [-1,1]) {
                    const d=e*b*.25;
                    box(colour,x+sin(a)*d,y+h+.11,z+cos(a)*d,l+.76,.34,b*.61,e*.385,a);
                }
                box(colour,x,y+h+.12*b,z,l+.75,.34,.44,0,a);
            } else box(colour,x,y+h,z,l+.32,.29,b+.33,0,a);
            for(let level=1.58;level<h-.61;level+=2.51) {
                box(0x34404c,x,y+level,z,l*.72,.79,b+.13,0,a);
                if(high)box(0x3b4047,x,y+level,z,l+.13,1.06,b*.78,0,a);
            }
            if(close){
                for(const sign of [-1,1]){
                    const dx=sign*l*.32;
                    box(0x61584c,x+dx*cos(a),y+h*.5,z-dx*sin(a),.15,h,b+.22,0,a);
                }
                box(0x354751,x,y+1.43,z,l+.14,1,b*.53,0,a);
                box(0x51595e,x,y+h-.29,z,l+.57,.15,b+.68,0,a);
            }
            if(high)box(0xe1dedc,x,y+h+.74,z,l*.6,1.32,b*.67,0,a);
        }
        if(j%8===0) {
            const [x,,z]=point(u,d-131,1);
            box(0x6c6e73,x,.16,z,3.7,2.25,41,0,PI/4);
        }
    }
    // Window boxes are the only storey-height bands in this batch. Keep
    // them in their culling cells with the houses and seed each floor once.
    const town=finish(240);
    town.material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{time:w.clock,lampMix:w.lampMix,washMix:w.washMix});
        const room='varying vec3 apartment;\n';
        shader.vertexShader=room+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float height=instanceMatrix[1].y;
            float seed=fract(sin(dot(instanceMatrix[3].xyz,vec3(.78,17.13,5.72)))*841.14);
            apartment=vec3(uv.x*3.,seed,step(.78,height)*step(height,1.07)*(1.-abs(normal.y)));
        `);
        shader.fragmentShader=room+'uniform float time,lampMix,washMix;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
                float id=fract(apartment.y+.393*floor(apartment.x));
                float pane=smoothstep(.05,.17,abs(fract(apartment.x)-.5));
                float lit=smoothstep(.61,.84,id)*apartment.z*(1.-.72*(1.-pane));
                float flicker=.94+.06*sin(1.42*time+id*109.);
                vec3 glow=mix(vec3(1.,.36,.09),vec3(1.,.69,.31),apartment.y);
                outgoingLight+=glow*lit*lampMix*(.54+1.43*washMix)*flicker;
                #include <opaque_fragment>
            `);
    };
    const canopy=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial(),crowns.length);
    const tree=new T.Object3D();
    crowns.forEach(({x,y,z,size},i)=>{
        tree.position.set(x,y,z);tree.rotation.y=2*PI*r();
        tree.scale.set(size,.89*size,size*1.04);tree.updateMatrix();
        canopy.setMatrixAt(i,tree.matrix);canopy.setColorAt(i,new T.Color(choose(green)));
    });
    w.scene.add(canopy);
}

// A sub-pixel source still has a visible halo in mist. Draw each group
// in its parent's local coordinates with depth testing against the coast.
function beacons(w,lights){
    const geometry=new T.BufferGeometry(),colors=[],points=[];
    for(const [x,y,z,color] of lights){
        points.push(x,y,z);
        colors.push(...new T.Color(color).toArray());
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const material=new T.ShaderMaterial({
        uniforms:{lampMix:w.lampMix,washMix:w.washMix},
        transparent:true,blending:T.AdditiveBlending,depthWrite:false,vertexColors:true,
        vertexShader:`
            varying vec3 lamp;
            void main(){
                lamp=color;
                vec4 p=modelViewMatrix*vec4(position,1.);
                p.xyz*=.9996;
                gl_Position=projectionMatrix*p;
                gl_PointSize=clamp(5.4+270./max(1.,-p.z),5.4,14.);
            }`,
        fragmentShader:`
            uniform float lampMix,washMix;
            varying vec3 lamp;
            void main(){
                vec2 d=gl_PointCoord-.5;
                float r=dot(d,d);
                float glow=3.8*exp(-98.*r)+.32*exp(-21.*r);
                gl_FragColor=vec4(lamp*glow*lampMix*(.22+.78*washMix),1.);
            }`
    });
    return new T.Points(geometry,material);
}

function illuminateBridge(w,node,own,scale){
    const metres=node.scale.x/scale;
    const center=260+node.position.y/scale;
    // Sample the upper silhouette of the near cable at 50 m intervals
    // along the surveyed Akashi axis, including the two tower saddles.
    const cable=new Map(),p=new T.Vector3(),position=node.geometry.attributes.position;
    for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i);
        if(.627*p.z-.779*p.x<0)continue;
        const u=(.627*p.x+.779*p.z)*metres,j=Math.round(u/50);
        if(abs(j)>39 || abs(u-j*50)>2 || cable.get(j)?.[1]>=p.y)continue;
        cable.set(j,[p.x,p.y,p.z,abs(j)===20?0xff4128:0xffeac4]);
    }
    const chain=beacons(w,cable.values());
    own(chain.geometry);own(chain.material);
    node.add(chain);
    node.material.fog=false;
    node.material.color.multiplyScalar(.46);
    node.material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{washMix:w.washMix,duskMix:w.duskMix});
        const survey='varying vec2 span;\n';
        shader.vertexShader=survey+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            span=vec2(abs(dot(position.xz,vec2(.627,.779))),position.y)*${metres.toFixed(3)};
            span.y+=${center.toFixed(3)};
        `);
        shader.fragmentShader=survey+'uniform float washMix,duskMix;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
                float tower=1.-smoothstep(12.,28.,abs(span.x-995.));
                float deck=1.-smoothstep(8.,17.,abs(span.y-76.));
                vec3 haze=mix(vec3(.84,.93,1.08),vec3(.18,.073,.068),duskMix);
                vec3 flood=vec3(.44,.79,1.53)*(.21+1.66*tower)+deck*vec3(.65,.32,.09);
                outgoingLight+=mix(haze,flood,washMix);
                #include <opaque_fragment>
            `);
    };
}

function vessels(w) {
    const boats=[];
    for(const [x,z,speed,size] of [[-100,-299,2.37,.45],[2,-552,1.7,.88],[-173,-767,2.35,1.5],[-94,-493,-4.26,.79],
        [-322,-616,3.6,.91],[-642,-1275,-2.2,2.17],[88,-1330,-1.36,1.59]]) {
        const {box,finish}=assembly(w);
        box(0x393f4c,0,.24,0,13.1,.94,3.32);
        box(0xf1ede1,0,.91,0,13.8,.48,3.32);
        box(0xd8d9d7,-1,1.41,0,7.78,.67,2.72);
        box(0x435561,-1,2,0,7.46,.69,2.59);
        box(0xfffdf1,-1,2.47,0,8,.26,3);
        box(0xeb9449,-2,3,0,.91,1.21,1.27);
        box(0x374554,.6,3.51,0,.083,2.28,.085);
        const boat=finish();
        boat.name='ferry';
        boat.add(beacons(w,[[.6,4.7,0,0xfff5ce],[-6.6,1.26,0,0xffbb69],
            [2.72,2.54,-1.5,0xff3d28],[2.72,2.54,1.5,0x47ffb1]]));
        const foam=new T.ShaderMaterial({
            transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{...w.sky},
            vertexShader:`varying vec2 st;
                void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:`varying vec2 st;
                uniform float time,nightMix;uniform sampler2D noiseMap;uniform vec3 sunColor;
                void main(){
                    float dist=1.-st.x;
                    float f=texture2D(noiseMap,st*vec2(5.,2.)+vec2(time*.23,0.)).g;
                    float side=abs(st.y-.5);
                    float foam=1.-smoothstep(.01,.08+.04*dist,abs(side-.33*dist-.05+.075*(f-.5)));
                    foam+=.44*(1.-smoothstep(.0,.23,side));
                    gl_FragColor=vec4(sunColor*(.88-nightMix),(1.-dist)*foam*(.25+.72*f));
                }`
        });
        const wake=w.mesh(new T.PlaneGeometry(63,42).rotateX(-PI/2),foam,false,false);
        wake.scale.setScalar(size);
        boat.scale.setScalar(size);
        boats.push(time=>{
            // Follow the tangent through both turns, clear of the cape even
            // when the long axis of the hull points straight at the shore.
            const phase=time*speed/82;
            boat.position.set(x+82*sin(phase),.033*sin(time*2),z+33*(cos(phase)-1));
            boat.rotation.set(0,Math.atan2(33*speed*sin(phase),82*speed*cos(phase)),.021*sin(time*2+x),'YXZ');
            wake.rotation.y=boat.rotation.y;
            wake.position.set(-37*size,.13,0).applyAxisAngle(new T.Vector3(0,1,0),wake.rotation.y).add(boat.position);
        });
    }
    return t=>boats.forEach(animate=>animate(t));
}

export function coast(w,eye,land) {
    strait(w);
    const sea=w.mirror(new T.PlaneGeometry(22000,22000).rotateX(-PI/2),0,0,0,true,null,'sea');
    // Keep the engine's projected reflection, capillary waves and specular
    // lobe, deepening the offshore colour and extending its horizon to Awaji.
    sea.material.fragmentShader='uniform float duskMix,nightMix;\n'+sea.material.fragmentShader
        .replace('vec3 basin = vec3(.012,.053,.063)+.071*zenith+.051*horizon;',`
            float blue=smoothstep(.2,.65,nightMix);
            vec3 basin=mix(vec3(.009,.093,.198)+.23*zenith,vec3(.108,.066,.105),duskMix);
            basin=mix(basin,vec3(.005,.015,.071),blue);`)
        .replace('.29+.59*grazing','.21+.35*grazing')
        .replace('float warm = smoothstep(.18,.67,1.-sunColor.b);','float warm = duskMix;')
        .replace('.26*offshore','.54*offshore')
        .replace('water = mix(water,horizon,smoothstep(1050.,2380.,range));',`
            // Resolve the low sun's broken reflection in angle space. At the
            // far shore a pixel spans many metres of physical wave normals.
            vec2 heading=-eye.xz/max(.001,length(eye.xz));
            vec2 azimuth=normalize(sunDir.xz);
            float across=dot(heading,vec2(-azimuth.y,azimuth.x));
            vec2 facet=vec2(across,eye.y)*vec2(.36,2.43)+.014*eddy;
            vec2 wave=texture2D(surface,facet+.13*flow).rg;
            float crest=smoothstep(.43,.76,.61*wave.r+.39*wave.g);
            float spark=smoothstep(.46,.67,texture2D(surface,facet*vec2(8.,5.2)+flow*.53,-.9).g);
            float facing=smoothstep(.72,.98,dot(heading,azimuth));
            float path=exp(-abs(across+.044*wind.x)*14.)*facing;
            float reach=1.-smoothstep(.14,.48,eye.y);
            vec3 key=sunColor*(duskMix+blue*.056);
            water+=key*reach*path*(.15+(.21+1.49*spark)*(1.85*crest+6.5*path*pow(crest,3.)));
            water=mix(water,horizon,smoothstep(2300.,6900.,range));`)
        .replace('+.14*wind.x','+.34*wind.x+.21*eddy.y');

    const soil=w.soil;
    let sway=()=>{};
    waterfront(w,land);
    const train=railway(w,land),ships=vessels(w);

    const bark=w.mat('bark',0x845e51);
    bark.normalScale.setScalar(1.19);
    w.enhanceMicroDetail(bark,{tile:.37,normal:.18,contrast:.31,range:15});
    const carrier=new T.Group();
    const dir=new T.Vector3(cos(.61),.29,sin(.61));
    const load=loadBin(asset('grove.bin'),w).then(bytes=>{
        if(bytes.byteLength!==32672)throw Error('Incomplete Sumaura tree survey');
        return loadGlb(asset('sumaura.glb'),w,{
            prepare(root,own){
                root.position.y=eye;
                const distant=coastMaterial(w);
                own(distant);
                // Compress the distant survey about the lookout. Its original
                // 260 m eye height now shares the walkable beach datum.
                const straitScale=eye/260;
                for(const node of [...root.children]){
                    if(/^(Slope|Kobe|Coast|Beach|Jetty|Boat)/.test(node.name))root.remove(node);
                    if(/^(Iwaya|Island|Foreshore|Bridge)/.test(node.name)){
                        node.position.multiplyScalar(straitScale);
                        node.scale.multiplyScalar(straitScale);
                    }
                }
                root.add(carrier);
                for(const node of [...root.children]){
                    if(/^(Cabin|Yoke|Glass)$/.test(node.name)){
                        carrier.add(node);
                        if(node.name==='Glass'){
                            node.material.depthWrite=false;
                            node.material.color.setRGB(.23,.42,.53);
                            node.material.opacity=.79;
                            node.material.side=T.FrontSide;
                            node.material.emissive.setHex(0xffaa52);
                            w.glow(node.material,0,2.06);
                            // Recessed ceiling strips brighten the top of each
                            // window while the frames and lower sill stay dark.
                            node.material.onBeforeCompile=shader=>{
                                const panes='varying vec3 pane;\n';
                                shader.vertexShader=panes+shader.vertexShader.replace('#include <begin_vertex>',`
                                    #include <begin_vertex>
                                    pane=position;
                                `);
                                shader.fragmentShader=panes+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
                                    #include <emissivemap_fragment>
                                    float strip=smoothstep(-.26,.23,pane.y);
                                    totalEmissiveRadiance*=(.22+.92*strip)*(.87+.13*cos(dot(pane.xz,vec2(11.,7.))));
                                `);
                            };
                        }
                    } else if(/^(Iwaya|Island|Foreshore)/.test(node.name)){
                        node.material=distant;
                    } else if(node.name==='Ropes'){
                        filterWire(node);
                    } else if(node.name==='Bridge'){
                        illuminateBridge(w,node,own,straitScale);
                    }
                }
                for(const name of ['Branch','BranchB'])root.getObjectByName(name).removeFromParent();
                sway=orchard(w,root,own,new Float32Array(bytes),w.foliageAtlas,land.contact,soil,eye,bark);
                return [root];
            }
        });
    });
    w.load(load);
    return {
        soil:(x,z)=>soil(x,z),
        occupied(x,y,z){
            const dx=x-16.54,dz=z+98;
            const u=dx*dir.x+dz*dir.z,v=dz*dir.x-dx*dir.z;
            const h=y-eye+5.05;
            if(u>-106.15 && u<96.15 && (abs(v)<.62||abs(v-5.04)<.62) && abs(h-.29*u)<.55)return true;
            const t=carrier.position.x/dir.x;
            return abs(u-t)<2.4 && abs(v)<1.43 && h-.29*t<.77 && h-.29*t>-5.14;
        },
        update(time,camera){
            const near=lerp(.09,1.25,smoothstep(camera.position.y,110,200));
            if(camera.near!==near || camera.far!==12000){
                camera.near=near;
                camera.far=12000;
                camera.updateProjectionMatrix();
            }
            train(time);
            ships(time);
            carrier.position.copy(dir).multiplyScalar(7.45*sin(time*.218));
            sway(time,camera);
        }
    };
}
