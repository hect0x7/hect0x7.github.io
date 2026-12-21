import * as T from 'three';
import {loadBin, loadGlb, registerGlbColliders, sceneAssetUrl} from './glb-assets.js?v=110';

import { MeshData } from './flora.js?v=110';
import { fern } from './groundcover.js?v=110';
import { staticPatches } from './surfaces.js?v=110';
import { sacredDeer } from './life.js?v=110';

const {sin,cos,hypot,max,min,abs,PI,floor}=Math;
const {smoothstep,lerp}=T.MathUtils;
const {Vector3,Color}=T;

const asset=file=>sceneAssetUrl('12_miyajima',file);
const angle=42*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
// Align the F088 camera with the start of the shared tour. One metre per unit.
const origin=new T.Vector3(48-c*.1138-s*57.669,0,63+s*.1138-c*57.669);
export const world=(x,y,z)=>[origin.x+c*x+s*z,y,origin.z-s*x+c*z];
// The surveyed lintel runs east-west after the gallery rotation.
export const gateCentre=world(8.26,0,0);
function place(group) {
    group.position.copy(origin);
    group.rotation.y=angle;
    return group;
}

const ca=Math.cos(.206), sa=Math.sin(.206);
export function quay(u,h,d) {
    return world(-.936-ca*d-sa*u,h,58+sa*d-ca*u);
}

// Project in metres on all three planes. Adding height to the plan UVs
// collapses a whole band of texels on the steep return of the headland.
const slopeMaps=`
    vec3 slopeWeights(vec3 n) {
        vec3 weight=n*n;
        weight*=weight;
        return weight/max(dot(weight,vec3(1.)),.001);
    }
    vec3 slopeSample(sampler2D page,vec3 p,vec3 weight) {
        return weight.x*texture2D(page,p.yz).rgb+
               weight.y*texture2D(page,p.zx).rgb+
               weight.z*texture2D(page,p.xy).rgb;
    }`;

// Closed, polar cross-sections keep inlets continuous around the whole
// island. The final ring dives below the tide even at the rocky headlands.
function islands(w) {
    let seed=82471;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const shells=[
        [-421,-127,215,94,44,-.87],[-141,-552,223,102,72,-.35],
        [-670,-587,344,147,102,-.83],[-1090,-42,430,178,145,1.13],
        [-60,-1105,548,216,168,.13],[610,-385,302,109,84,1.35],
        [449,194,196,115,74,-.87],[-563,437,253,148,109,-.41],
        [190,1218,574,218,162,.4],[1090,91,489,215,161,1.93],
        [304,-89,76,36,25,-.51],[-353,-362,74,33,31,.92],
        [-603,-247,91,49,46,1.27],[810,618,271,137,97,-.55]
    ];
    // Retain the Blender skyline stations, with a full back face and
    // submerged shoreline in place of the straight-edged scenic flats.
    for(const [x,z,l,b,h] of [[146,-259,58,39,17],[282,-534,211,79,39],
        [-350,-824,326,122,81],[540,-1322,532,181,97],
        [-1120,-2645,1140,371,237],[990,-2274,1024,369,192]]) {
        const [u,,v]=world(x,0,z);
        shells.push([u,v,l,b,h,-angle]);
    }
    for(let j=0;j<23;j++) {
        const a=j*2.4,r=1470+680*random();
        shells.push([cos(a)*r,sin(a)*r,324+327*random(),115+152*random(),83+163*random(),a+1.6]);
    }
    const land=new T.ShaderMaterial({
        uniforms:w.sky,
        vertexShader:`
            varying vec3 p,n;
            void main() {
                p=position;
                n=normal;
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform vec3 horizon,zenith,sunDir,sunColor;
            uniform sampler2D noiseMap;
            uniform float nightMix;
            varying vec3 p,n;
            ${slopeMaps}
            void main() {
                vec3 N=normalize(n);
                vec3 weight=slopeWeights(N);
                vec2 mass=slopeSample(noiseMap,p*.009,weight).rg;
                vec2 fleck=slopeSample(noiseMap,p*.095,weight).rg;
                float trees=smoothstep(.41,.63,.62*mass.r+.38*fleck.g);
                vec3 leaves=mix(vec3(.014,.062,.036),vec3(.212,.046,.012),trees);
                leaves+=vec3(.15,.063,.009)*smoothstep(.56,.81,mass.g*.63+fleck.r*.37);
                vec3 rock=mix(vec3(.041,.042,.052),vec3(.221,.177,.125),fleck.r);
                // Break up the understory between full tree meshes. Sample in
                // metres on the slope so the far layer keeps its own scale.
                vec2 grove=slopeSample(noiseMap,p*.033+mass.rgr*.041,weight).rg;
                float crown=smoothstep(.28,.72,.72*grove.r+.28*fleck.g);
                leaves*=.48+.91*crown;
                leaves+=vec3(.095,.031,.004)*smoothstep(.43,.74,grove.g)*crown;
                vec3 base=mix(rock,leaves,smoothstep(.4,4.5,p.y+2.*mass.g)*smoothstep(.12,.66,N.y));
                float key=max(0.,dot(N,sunDir));
                float sky=.32+.61*max(N.y,0.);
                vec3 lit=base*(.38+1.34*fleck.r)*(.56*sky*vec3(.75,.83,1.)+sunColor*key*.96);
                float d=distance(p,cameraPosition);
                // Soft shoals give the coast a broken strand of wet granite.
                lit+=vec3(.073,.053,.033)*(.3+fleck.g)*(1.-smoothstep(.3,2.8,p.y));
                vec3 haze=mix(.25*zenith+.058*horizon,zenith*.84+horizon*.16,smoothstep(550.,2900.,d));
                float blue=smoothstep(.2,.65,nightMix);
                float edge=1.-abs(dot(N,normalize(cameraPosition-p)));
                vec3 moon=vec3(.026,.061,.147)*(.3+key+.49*edge*edge)*(.34+.82*crown);
                lit=mix(lit,.22*lit+moon,blue);
                vec3 color=mix(lit,haze,1.-exp(-d*.00065));
                gl_FragColor=vec4(mix(color,horizon,smoothstep(1650.,3480.,d)),1.);
            }`
    });
    const houses=[],reefs=[],pivot=new T.Object3D();
    function item(batch,color,x,y,z,width,height,depth,yaw,tilt=0) {
        pivot.position.set(x,y,z);
        pivot.rotation.set(tilt,yaw,0,'YXZ');
        pivot.scale.set(width,height,depth);
        pivot.updateMatrix();
        batch.push([pivot.matrix.clone(),new Color(color)]);
    }
    function port(x,z,theta,h,width,pier) {
        const yaw=PI/2-theta;
        const part=(tone,u,y,v,a,b,d,tilt=0)=>item(houses,tone,
            x+u*cos(yaw)+v*sin(yaw),y,z-u*sin(yaw)+v*cos(yaw),a,b,d,yaw,tilt);
        part(0x494546,0,.06,1,width+1,1.67,6);
        part(random()<.4?0x876957:0x6b5b54,0,h*.5,0,width,h,4.4);
        for(const side of [-1,1]) part(0x30313c,0,h+.41,side*1.26,width+.75,.26,2.79,side*.33);
        part(0x242537,0,h+.96,0,width+.92,.27,.34);
        part(0x453537,0,h*.6,2.46,width+.45,.23,1.1,.16);
        for(let j=-1;j<=1;j++) for(let k=0;k<(h>5?2:1);k++)
            part(random()<.43?0xffb465:0x29232b,j*width*.28,1.8+k*2.17,2.23,width*.18,.72,.14);
        if(!pier) return;
        part(0x685344,0,.83,10,1.86,.26,13);
        for(let j=4;j<=16;j+=3) for(const k of [-1,1])
            part(0x302624,k*.8,.23,j,.23,2.4,.23);
        part(0x645951,4,.12,19,17,1.16,2.4);
        part(0xffb569,-4,1.33,19,.54,1.39,.54);
    }
    const autumn=[0xd48518,0xc53b0a,0x893313,0xa5170b,0xe15a0c];
    shells.forEach(([cx,cz,l,b,h,axis],index)=>{
        const distance=hypot(cx,cz);
        const cols=distance<1350?320:196,rows=distance<1350?58:32;
        const geo=new T.PlaneGeometry(1,1,cols,rows);
        const pos=geo.attributes.position;
        const phase=index*2.786;
        function point(a,r) {
            const coast=1+.136*sin(5*a+phase)+.091*cos(8*a-1.7*phase)+
                .062*sin(13*a+phase)+.037*cos(23*a+phase)+.02*sin(47*a-phase);
            const u=r*cos(a),v=r*sin(a), warp=1+(coast-1)*r;
            // Offshore terraces and erosion act in metres, independently of
            // the island's major axis. Let gullies flood below the tide line.
            const x=u*l*warp,z=b*(v*warp+.19*sin(4.9*u+phase)+.08*sin(11*u-phase));
            const spine=.73+.20*sin(6*u+3*v+phase)+.125*cos(11*u-6*v)+
                .064*sin(17*u+13*v+phase)+.049*cos(32*v-17*u)+.021*sin(76*u+39*v);
            const cut=sin(.093*x+.076*z)+.67*cos(.179*z-.13*x)+.42*sin(.268*x-.351*z);
            const shelf=smoothstep(r,.38,.84);
            const y=h*spine*(1-smoothstep(r,0,1))**.91+min(4,h*.052)*cut*(.42+shelf)
                +min(1,r*3)*sin(37*a+r*17)*.69-1.45-shelf*min(6,h*.027);
            return new Vector3(cx+x*cos(axis)-z*sin(axis),r>1?-9:y,cz+x*sin(axis)+z*cos(axis));
        }
        for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
            const a=-2*PI*i/cols,r=j/rows*1.04,p=point(a,r);
            pos.setXYZ(j*(cols+1)+i,p.x,p.y,p.z);
            if(distance>1300 || p.y<1.1 || j%2) continue;
            // Group evergreens along folds, with warmer deciduous patches on
            // the shoulders. The outer rings cover more ground per sample.
            const small=l<100;
            if(random()>(small?.13:.46)*r) continue;
            const fold=sin(.067*p.x+.087*p.z)+.63*cos(.152*p.x-.046*p.z);
            const cedar=random()<.34+.17*fold;
            const size=(small?3.1:5.3)+random()*(small?4.1:6.8);
            const tint=cedar ? (fold>.5?0x204931:0x3e602d) :
                autumn[floor(autumn.length*random())];
            w.tree(cedar?'cedar':'maple',p.x,p.y-.62,p.z,size*(cedar?1.14:1)*(1+.24*smoothstep(l,170,500)),tint,0);
        }
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        w.mesh(geo,land,false,false);
        if(distance>1500) return;
        let last=new Vector3(0,-50,0);
        for(let i=0;i<cols;i++) {
            const a=2*PI*i/cols;
            let lo=.62,hi=1;
            for(let k=0;k<9;k++) {
                const mid=(lo+hi)/2;
                if(point(a,mid).y>0) lo=mid;
                else hi=mid;
            }
            const p=point(a,lo),q=point(a+.015,lo),theta=Math.atan2(p.x-q.x,q.z-p.z);
            const facing=-(p.x*cos(theta)+p.z*sin(theta))/hypot(p.x,p.z);
            if(distance<1050 && facing>.57 && l>100 && sin(5*a+phase)>.05 && p.distanceTo(last)>6.4) {
                port(p.x,p.z,theta,3.3+4.2*random(),4.1+1.85*random(),random()<.14);
                last.copy(p);
            } else if(random()<.73) {
                const size=.48+random()**2*(l>100?2.9:1.35);
                item(reefs,random()<.5?0x5e5752:0x494349,p.x,-.36,p.z,size*1.48,.72*size,size*.77,theta,random()-.5);
            }
        }
    });
    for(const [batch,geo] of [[houses,new T.BoxGeometry()],[reefs,new T.DodecahedronGeometry(1,0)]]) {
        const mat=new T.MeshLambertMaterial({fog:false});
        mat.onBeforeCompile=shader=>{
            shader.uniforms.horizon=w.sky.horizon;
            shader.uniforms.zenith=w.sky.zenith;
            shader.uniforms.lampMix=w.lampMix;
            shader.fragmentShader='uniform vec3 horizon,zenith; uniform float lampMix;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                float d=length(vViewPosition);
                vec3 haze=mix(.25*zenith+.058*horizon,zenith*.84+horizon*.16,smoothstep(550.,2900.,d));
                float lit=smoothstep(.91,.98,diffuseColor.r);
                outgoingLight=mix(outgoingLight*.49,haze,1.-exp(-d*.00065))+lit*lampMix*vec3(1.,.39,.071);
                #include <opaque_fragment>`);
        };
        const mesh=new T.InstancedMesh(geo,mat,batch.length);
        batch.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color);});
        w.scene.add(mesh);
    }
}
// Survey coordinates follow the granite quay. The north end turns into
// the bay behind the hall, the south end into the forested headland.
function edge(u) {
    const cape=smoothstep(u,12,26);
    const beach=smoothstep(-u,29,84);
    return 9.65+cape*(40+1.14*sin(u*.309)+.72*cos(u*.62))+beach*(-16+8*sin(u*.042))+
        (beach+smoothstep(u,123,178))*(4*sin(.153*u)+2*sin(.49*u)+18*sin(u*.023));
}
function slope(u,d) {
    const t=d-edge(u);
    const ground=lerp(-3,1.2,smoothstep(t,-2.5,.1));
    if(t<=0) return ground;
    const v=d+9*sin(.048*u)+3*cos(.087*d-.04*u);
    const folds=sin(.039*u+.017*v)+.54*sin(.051*v-.067*u)+.17*cos(.153*u+.13*d);
    const ridge=94+20*folds+62*Math.exp(-(((u-24)/77)**2+((v-181)/92)**2));
    const rise=max(0,(t-4)*(.59+.096*folds)+2.1*sin(.21*u+.22*d)+.79*cos(u*.42));
    const peak=lerp(rise,ridge,smoothstep(t,77,195))*smoothstep(t,4,14);
    const ledge=max(abs(u-54)-23,abs(d-68)-12);
    const foothills=lerp(16,peak,smoothstep(ledge,.2,15))*smoothstep(t,0,5);
    const radius=hypot(u-41,d-86)+19*folds;
    // Keep a flat landing under both ends of the bridge before the
    // cliff climbs to Senjokaku. Use this grade for trees and feet too.
    const landing=max(abs(u-36.4)-3.4,d-54);
    return lerp(ground+foothills*smoothstep(landing,0,4),-9,smoothstep(radius,300,457));
}
function local(x,z) {
    const a=c*(x-origin.x)-s*(z-origin.z),b=s*(x-origin.x)+c*(z-origin.z);
    return [a,b,(58-b)*ca-(a+.936)*sa,-(a+.936)*ca-(58-b)*sa];
}

export function hillside(w) {
    islands(w);
    const axis=(lo,hi)=>{
        const t=[-490];
        for(const [end,step] of [[lo-88,5],[lo,2],[hi,.71],[hi+82,2],[595,4.3]]) {
            const start=t.at(-1),n=Math.ceil((end-start)/step);
            for(let i=1;i<=n;i++)t.push(lerp(start,end,i/n));
        }
        return t;
    };
    const us=axis(-47,135),ds=axis(-29,91);
    const g=new T.PlaneGeometry(1,1,ds.length-1,us.length-1), {position,uv}=g.attributes;
    const colors=[], rng=w.rng;
    for(const u of us) for(const d of ds) {
        const y=slope(u,d), id=colors.length/3;
        position.setXYZ(id,...quay(u,y,d));
        uv.setXY(id,u*.24,d*.24);
        const tone=.68+.28*rng()+.15*sin(u*.082+d*.13)+.11*cos(d*.061-u*.034);
        const sand=1-smoothstep(y,.8,3);
        colors.push((.078+.29*sand)*tone,(.097+.16*sand)*tone,(.049+.11*sand)*tone);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const land=w.mat('soil',0xffffff);
    land.vertexColors=true;
    land.side=T.DoubleSide;
    land.roughnessMap=null;
    land.onBeforeCompile=shader=>{
        shader.uniforms.grain=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D grain;\n'+slopeMaps+'\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec3 terrain=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 weights=slopeWeights(vNormal*mat3(viewMatrix));
            float patchiness=slopeSample(grain,terrain*.013,weights).g;
            vec3 soilUV=terrain*.17;
            vec3 soil=slopeSample(map,soilUV,weights);
            diffuseColor.rgb*=(.58+patchiness)*(.59+soil*1.61);
        `).replace('#include <normal_fragment_maps>',`
            // Rotate the sampled slopes back into their world axes before
            // projecting the joint gradient onto the terrain tangent plane.
            vec2 gx=texture2D(normalMap,soilUV.yz).xy*2.-1.;
            vec2 gy=texture2D(normalMap,soilUV.zx).xy*2.-1.;
            vec2 gz=texture2D(normalMap,soilUV.xy).xy*2.-1.;
            vec3 tilt=mat3(viewMatrix)*(weights.x*vec3(0.,gx)+
                weights.y*vec3(gy.y,0.,gy.x)+weights.z*vec3(gz,0.));
            normal=normalize(normal+tilt-normal*dot(normal,tilt));
        `);
    };
    w.mesh(g,land,false,true);
    const autumn=[0xd34412,0x9a1912,0xe68912,0xb14116,0x8a2609,0xf4ab25];
    for(let u=-374;u<452;u+=5.3) for(let d=-61;d<475;d+=5.3) {
        const a=u+rng()*5,b=d+rng()*5,y=slope(a,b);
        if(y<1.1 || b<edge(a)+1.52 || abs(a-54)<24 && abs(b-68)<11) continue;
        if(a>33 && a<39 && b<56 || a>64 && a<123 && b<51) continue;
        const [x,,z]=quay(a,0,b);
        const cedar=rng()<.35+.19*sin(.104*a+.17*b)+.15*cos(.057*a-.12*b);
        const h=(7.8+rng()*6.9)*(cedar?1.24:1);
        w.tree(cedar?'cedar':'maple',x,y-.55,z,h,cedar?0x28402e:autumn[floor(6*rng())],0);
    }
    // Break up the cut bank behind the shrines. Keep the path onto
    // the rear bridge and the two roof lines clear of overhanging trees.
    for(let i=0;i<290;i++) {
        const u=26+103*rng(),d=edge(u)+.63+7*rng();
        if(u>32 && u<40 || d>57) continue;
        const [x,y,z]=quay(u,slope(u,d),d);
        const h=1.72+rng()*4.51;
        w.tree('maple',x,y-.43,z,h,i%4===0?0x50632e:autumn[i%6],0);
    }
    for(let i=-34;i<=61;i+=5.1) {
        const d=edge(i)+1.01;
        const [x,y,z]=quay(i,slope(i,d),d);
        if(i>12) continue;
        w.tree('maple',x,y-.16,z,6+2.3*rng(),autumn[floor(6*rng())],abs(i)<19?2:1);
    }
    // Shelter the southern landing with a band of low shrubs and scree.
    const rubble=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),w.bankStone(0x675e53),480);
    const stone=new T.Object3D();
    for(let i=0;i<480;i++) {
        const u=-73+86*rng(),d=edge(u)+.6+7*rng(),h=.34+1.26*rng();
        stone.position.set(...quay(u,slope(u,d)-.3,d));
        stone.rotation.set(.36*rng(),6*rng(),.3*rng());
        stone.scale.set(h,h*(.61+rng()*.69),h*1.17);
        stone.updateMatrix();
        rubble.setMatrixAt(i,stone.matrix);
        if(i%3===0) {
            const [x,y,z]=quay(u,slope(u,d),d);
            w.tree('maple',x,y-.21,z,1.6+2.7*rng(),i%4?0x687831:0xc2390a,0);
        }
    }
    rubble.receiveShadow=true;
    w.scene.add(rubble);
    const {geo,material}=fern(w),mesh=new T.InstancedMesh(geo,material,864);
    const obj=new T.Object3D();
    mesh.count=0;
    for(let i=0;i<144;i++) {
        const u=-8+70*rng(),d=9.97+rng()*2.64;
        if(u>12) continue;
        obj.position.set(...quay(u,slope(u,d)-.06,d));
        for(let j=0;j<6;j++) {
            obj.rotation.set(rng()*.25,j+rng(),.26*rng());
            obj.scale.setScalar(.41+.68*rng());
            obj.updateMatrix();
            mesh.setMatrixAt(mesh.count++,obj.matrix);
        }
    }
    mesh.receiveShadow=true;
    w.scene.add(mesh);
}

// Footprints from the three engawa slabs, in the unrotated survey.
const halls=[[-30,-34,12,3],[-33,-46,8,6],[-49,-38,4,3.8]];

// Quartz, mica and pinholes in the chisel cuts. Pack the slope pair, roughness
// and mineral value in one linear page, leaving the scanned base maps intact.
function granitePage(w) {
    const n=w.ultra?2048:512, mask=n-1;
    const data=new Uint8ClampedArray(4*n*n), relief=new Uint8ClampedArray(n*n);
    let seed=0x71d5;
    const noise=new Uint8Array(n*n);
    for(let i=0;i<noise.length;i++) noise[i]=(seed=Math.imul(1664525,seed)+1013904223)>>>24;
    for(let y=0,i=0;y<n;y++) for(let x=0;x<n;x++,i++) {
        const fine=noise[i], grain=noise[(y>>2)*n+((x+(fine>>7))>>2)];
        const chip=noise[((y>>3)+n/2)*n+((x+(grain>>6))>>3)];
        const pit=grain<19 || fine<5;
        relief[i]=.41*fine+.29*grain+.2*chip+(pit?-62:25);
        data[4*i+1]=pit?242:218-.37*grain+.09*fine;
        data[4*i+3]=.33*fine+.41*grain+.26*chip+(pit?-84:0);
    }
    for(let y=0,i=0;y<n;y++) for(let x=0;x<n;x++,i++) {
        data[4*i]=128+relief[y*n+((x-1)&mask)]-relief[y*n+((x+1)&mask)];
        data[4*i+2]=128+relief[((y-1)&mask)*n+x]-relief[((y+1)&mask)*n+x];
    }
    const tex=new T.DataTexture(new Uint8Array(data.buffer),n,n);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.generateMipmaps=tex.needsUpdate=true;
    tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.anisotropy=w.anisotropy;
    w.externalMaps.push(tex);
    return tex;
}

function shoreFinish(w,mat,crystals,sand=false) {
    const first=quay(11.48,3.3275,.49), next=quay(17.03,3.3275,.49);
    mat.normalScale.setScalar(sand?1.22:.92);
    mat.customProgramCacheKey=()=>sand?'Miyajima gravel':'Miyajima granite';
    mat.onBeforeCompile=shader=>{
        shader.uniforms.lampNight=w.lampMix;
        shader.uniforms.crystalPage={value:crystals};
        // Reconstruct world position after instancing. In the quay frame X is
        // the shore normal and Z runs along the nine lamp centres.
        shader.fragmentShader='uniform float lampNight; uniform sampler2D crystalPage;\n'+shader.fragmentShader
            .replace('#include <normal_fragment_maps>',`
                #include <normal_fragment_maps>
                vec3 bank=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 delta=bank-vec3(${first.join(',')});
                vec2 axis=normalize(vec2(${next[0]-first[0]},${next[2]-first[2]}));
                float along=dot(delta.xz,axis);
                float inland=dot(delta.xz,vec2(axis.y,-axis.x))+.49;
                vec4 chips=texture2D(crystalPage,vMapUv*.4+floor(along/5.55+.5)*.191);
                normal=normalize(normal+tbn*vec3((chips.rb-.5)*.52,0.));
                roughnessFactor=mix(roughnessFactor,chips.g,.47);
                ${sand?`
                float track=1.-smoothstep(.34,1.24,abs(inland-2.16-.19*sin(along*.38)));
                diffuseColor.rgb*=(.77+.23*track)*(.74+.53*chips.a);
                roughnessFactor-=.12*track;
                `:`
                vec2 flow=vec2(dot(bank.xz,vec2(.63,.91)),bank.y);
                float rain=texture2D(map,flow*vec2(1.31,.086)).g;
                float stain=texture2D(map,flow*vec2(.27,.39)).g;
                float wet=1.-smoothstep(.02,.38,bank.y+.45*stain);
                float moss=smoothstep(.30,.445,stain+.38*rain+.15*wet);
                diffuseColor.rgb*=mix(vec3(.66+.72*chips.a),vec3(.42,.66,.28),.62*moss);
                diffuseColor.rgb*=1.09-.58*rain-.34*wet;
                roughnessFactor=clamp(roughnessFactor+.12*moss-.45*wet,0.,1.);
                `}
            `)
            .replace('#include <opaque_fragment>',`
                delta.xz-=axis*clamp(floor(along/5.55+.5),0.,8.)*5.55;
                vec3 faceN=nonPerturbedNormal*mat3(viewMatrix);
                float glow=(.21+.92*max(0.,dot(faceN,-normalize(delta))))/(1.+dot(delta,delta)*4.5);
                outgoingLight+=vec3(1.,.41,.09)*glow*lampNight*diffuseColor.rgb*3.72;
                // Cool sky bounce on the carved lips and the seaward face.
                float skyFill=.09+.32*max(0.,dot(faceN,normalize(vec3(.62,.76,-.35))));
                outgoingLight+=vec3(.54,.72,1.)*skyFill*diffuseColor.rgb*(1.-.8*lampNight);
                #include <opaque_fragment>
            `);
    };
    w.enhanceMicroDetail(mat,{tile:.38,normal:.23,roughness:.74,contrast:.38,range:14});
}

// Keep the six-sided F088 silhouette. Each horizontal section is a rounded
// hexagon; the curvature and pitch of the six flying corners vary with radius.
function carvedStone(w,profile,{roof=false,round=false,lotus=false}={}) {
    const path=[];
    profile.forEach(([r,y,radius=.009],i)=>{
        const end=new T.Vector2(r,y);
        if(!i || i===profile.length-1 || !radius) return path.push(end);
        const trim=([x,z])=>{
            const v=new T.Vector2(x-r,z-y);
            return v.multiplyScalar(min(.45,radius/v.length())).add(end);
        };
        const curve=new T.QuadraticBezierCurve(trim(profile[i-1]),end,trim(profile[i+1]));
        path.push(...curve.getPoints(w.ultra?3:2));
    });
    const steps=round?48:(w.ultra?72:48);
    const geo=new T.LatheGeometry(path,steps), p=geo.attributes.position;
    if(!round) {
        for(let i=0;i<=steps;i++) {
            const a=2*PI*i/steps, corner=abs(i*6/steps-Math.round(i*6/steps))*2;
            const side=cos(PI*(1-corner)/6);
            const radius=cos(PI/6)/side-(corner===0 ? .009 : 0);
            for(let j=0;j<path.length;j++) {
                const index=i*path.length+j, {x:r,y}=path[j];
                const lift=roof ? .112*(1-smoothstep(corner,0,.76))*smoothstep(r,.24,.66) : 0;
                const petal=lotus ? .025*cos(12*a)*smoothstep(y,2.77,2.86)*(1-smoothstep(y,2.9,2.97)) : 0;
                p.setXYZ(index,sin(a)*r*radius*(1+petal),y+lift,cos(a)*r*radius*(1+petal));
            }
        }
        // The cap seam is coincident. Weld it before smoothing and let the
        // metric projection split only the UV charts that need a new tangent.
        const seam=steps*path.length, ids=geo.index.array;
        for(let i=0;i<ids.length;i++) if(ids[i]>=seam) ids[i]-=seam;
        geo.computeVertexNormals();
    }
    return w.reprojectMetricUV(geo,{scaleU:2.5,scaleV:2.5});
}

function tideLanterns(w,stone,brass,sand) {
    const bank=new T.Group(), obj=new T.Object3D();
    const paper=w.washiPaper.clone();
    paper.emissive.setHex(0xff902f);
    paper.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 pane;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            pane=position.zy/vec2(.135,.23);
        `);
        shader.fragmentShader='varying vec2 pane;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            float wick=exp(-dot(pane,pane)*1.7);
            float grain=texture2D(roughnessMap,vRoughnessMapUv).a;
            totalEmissiveRadiance*=(.28+.93*wick)*(.65+.7*grain);
            totalEmissiveRadiance.gb*=.88+.58*wick;
        `);
    };
    w.glow(paper,0,3.65);
    bank.position.set(...quay(0,0,0));
    bank.rotation.y=angle+.206;
    w.scene.add(bank);
    function batch(name,geo,mat,count,place) {
        const mesh=new T.InstancedMesh(geo,mat,count);
        mesh.name=name;
        mesh.castShadow=mat!==paper && mat!==sand;
        mesh.receiveShadow=true;
        bank.add(mesh);
        for(let i=0;i<count;i++) {
            obj.scale.setScalar(1);
            obj.rotation.set(0,0,0);
            const shade=place(i)??1;
            obj.updateMatrix();
            mesh.setMatrixAt(i,obj.matrix);
            mesh.setColorAt(i,new Color().setScalar(shade));
        }
        return mesh;
    }
    const metric={tile:.4,segments:3};
    batch('Coping',w.chamferBoxGeo(.884,.15,1.178,{...metric,bevel:.01}),stone,50,i=>{
        obj.position.set(-.33,1.357,-1.184*(i+.5));
        obj.rotation.y=PI*(i%2);
        return .87+.085*sin(i*4.8);
    });
    let seed=59631;
    const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    const gravel=new T.OctahedronGeometry(1,1);
    const pebble=w.reprojectMetricUV(gravel,{scaleU:.066,scaleV:.066});
    batch('Shingle',pebble,sand,w.ultra?2304:720,i=>{
        const d=.8+random()**2*5.3;
        const radius=(.006+.019*random()**2)*min(1,.4+abs(d-2.16));
        obj.position.set(-d,1.281,-random()*59);
        obj.scale.set(radius,.36*radius,.7*radius);
        obj.rotation.y=random()*PI;
        return .46+random()*1.06;
    }).layers.set(1);

    const centre=i=>obj.position.set(-.49,0,-11.48-5.55*i);
    function carving(name,profile,options,shade=1) {
        batch(name,carvedStone(w,profile,options),stone,9,i=>{
            centre(i);
            return shade*(1+.06*cos(i*2));
        });
    }
    carving('Ishidoro base',[
        [0,1.432],[.618,1.432],[.618,1.507],[.602,1.531],[.57,1.54],
        [.55,1.58],[.479,1.638],[.446,1.717],[.43,1.736],[.307,1.783],
        [.3,1.815],[.256,1.824],[.24,1.864],[.238,1.9],[0,1.9]
    ],{},.88);
    carving('Ishidoro shaft',[
        [0,1.894],[.22,1.894],[.225,1.918],[.198,1.949],[.173,2.609],
        [.187,2.654],[.221,2.687],[.229,2.72],[0,2.72]
    ],{round:true});
    carving('Chudai',[
        [0,2.715],[.249,2.715],[.249,2.763],[.237,2.78],[.255,2.805],
        [.321,2.837],[.377,2.899],[.42,2.93],[.49,2.954],[.502,2.975],
        [.502,3.037],[.491,3.059],[.409,3.08],[.39,3.097],[0,3.097]
    ],{lotus:true});
    carving('Kasa',[
        [0,3.558],[.406,3.558],[.426,3.582],[.428,3.61],[.57,3.626],
        [.623,3.641],[.67,3.684],[.67,3.716],[.649,3.734],[.58,3.737],
        [.49,3.746],[.406,3.761],[.319,3.79],[.248,3.829],[.19,3.881],
        [.165,3.926],[0,3.926]
    ],{roof:true},.95);
    carving('Hoju',[
        [0,3.922],[.143,3.922],[.157,3.941],[.156,3.96],[.137,3.972],
        [.127,3.988],[.091,4.002],[.09,4.018],[.118,4.046],[.134,4.082],
        [.135,4.116],[.122,4.151],[.104,4.174],[.056,4.215],
        [.028,4.25],[.013,4.286],[0,4.296]
    ],{round:true});
    function panel(name,mat,width,height,depth,bevel,radius,offsets,levels,corner=0) {
        const geo=w.chamferBoxGeo(depth,height,width,{bevel,tile:mat===paper ? .31 : .4,segments:2});
        const parts=offsets.length*levels.length;
        batch(name,geo,mat,54*parts,i=>{
            centre(floor(i/(6*parts)));
            const a=(floor(i/parts)%6+corner)*PI/3, b=offsets[i%offsets.length];
            obj.position.x+=radius*cos(a)-b*sin(a);
            obj.position.z+=radius*sin(a)+b*cos(a);
            obj.position.y=levels[floor(i/offsets.length)%levels.length];
            obj.rotation.y=-a;
        });
    }
    panel('Hibukuro jamb',stone,.092,.461,.099,.008,.316,[0],[3.3275],.5);
    panel('Hibukuro lintel',stone,.114,.041,.12,.005,.316,[0],[3.119,3.536],.5);
    panel('Washi',paper,.27,.461,.009,.001,.231,[0],[3.3275]);
    panel('Grille',brass,.012,.461,.016,.002,.244,[-.077,0,.077],[3.3275]);
    panel('Transom',brass,.233,.013,.009,.002,.256,[0],[3.18,3.46]);
}

// Interpolate each tide stone edge in its two tangent planes. The source
// positions are normalized, so the maximum 16 mm displacement is scaled too.
function tideStones(node) {
    const {attributes:{position,normal},index}=node.geometry;
    const points=[],normals=[],faces=[],midpoints=new Map();
    const a=new Vector3(), b=new Vector3(), na=new Vector3(), nb=new Vector3();
    for(let i=0;i<position.count;i++) {
        a.fromBufferAttribute(position,i).toArray(points,3*i);
        na.fromBufferAttribute(normal,i).toArray(normals,3*i);
    }
    function midpoint(i,j) {
        const key=min(i,j)*position.count+max(i,j);
        if(midpoints.has(key)) return midpoints.get(key);
        const k=points.length/3;
        a.fromArray(points,3*i);
        b.fromArray(points,3*j).sub(a);
        na.fromArray(normals,3*i);
        nb.fromArray(normals,3*j);
        const offset=min(.016/node.scale.x,max(0,(nb.dot(b)-na.dot(b))*.125));
        na.add(nb).normalize().toArray(normals,3*k);
        a.addScaledVector(b,.5).addScaledVector(na,offset).toArray(points,3*k);
        midpoints.set(key,k);
        return k;
    }
    for(let i=0;i<index.count;i+=3) {
        const x=index.getX(i), y=index.getX(i+1), z=index.getX(i+2);
        const xy=midpoint(x,y), yz=midpoint(y,z), zx=midpoint(z,x);
        faces.push(x,xy,zx,xy,y,yz,yz,z,zx,xy,yz,zx);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setIndex(faces);
    return geo;
}

// The exported Carex retained just the first triangle of each blade. Its two
// roots and the first bend (34% reach, 73% height) recover the original arc.
function bendReeds(w,node) {
    const {attributes:{position},index}=node.geometry;
    const vertices=[],colors=[],faces=[];
    const a=new Vector3(), b=new Vector3(), tip=new Vector3(), v=new Vector3();
    for(let i=0;i<index.count;i+=3) {
        a.fromBufferAttribute(position,index.getX(i));
        b.fromBufferAttribute(position,index.getX(i+1));
        tip.fromBufferAttribute(position,index.getX(i+2));
        // Meshopt rotates the corners while preserving winding.
        if(a.y>b.y && a.y>tip.y) { v.copy(a); a.copy(b); b.copy(tip); tip.copy(v); }
        if(b.y>a.y && b.y>tip.y) { v.copy(b); b.copy(a); a.copy(tip); tip.copy(v); }
        a.lerp(b,.5);
        b.sub(a);
        tip.sub(a).addScaledVector(b,-.71);
        const k=vertices.length/3;
        for(let j=0;j<=3;j++) {
            const t=j/3;
            v.copy(a).addScaledVector(tip,t*t/.34);
            v.y=a.y+tip.y*t*(1.61-.61*t)/.73;
            const width=(1-t*t)*1.15;
            v.addScaledVector(b,-width).toArray(vertices,vertices.length);
            if(j<3) v.addScaledVector(b,2*width).toArray(vertices,vertices.length);
            const light=.43+.89*t;
            for(let n=0;n<(j<3?2:1);n++) colors.push(light,light,.8*light);
        }
        faces.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4,k+4,k+3,k+5,k+4,k+5,k+6);
    }
    const geo=w.trackGeometry(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    node.geometry=geo;
    node.material.vertexColors=true;
}

// Four overlapping beams at tide level. Shade the surveyed timber and
// fittings in world space so the same wash appears in the planar mirror.
function lightGate(w,mat) {
    mat.onBeforeCompile=shader=>{
        shader.uniforms.washMix=w.washMix;
        shader.uniforms.duskMix=w.duskMix;
        shader.fragmentShader='uniform float washMix,duskMix;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 gate=cameraPosition-vViewPosition*mat3(viewMatrix)-vec3(${gateCentre.join(',')});
            vec3 N=normal*mat3(viewMatrix);
            vec3 flood=vec3(sign(gate.x)*5.18,.23,sign(gate.z)*7.6)-gate;
            float depth=dot(flood,flood);
            float incidence=max(0.,dot(N,normalize(flood)));
            float pool=1./(1.+.022*depth);
            // Brass grilles and sumi also occur on the shore. Keep the
            // spill inside the 26 m span of the gate.
            float foot=smoothstep(.24,1.17,gate.y)*(1.-smoothstep(13.,17.,length(gate.xz)));
            float wash=foot*(.21+pool*(.63+3.14*incidence));
            float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
            outgoingLight+=diffuseColor.rgb*vec3(1.,.67,.26)*washMix*wash;
            outgoingLight+=vec3(.17,.053,.008)*rim*(washMix*wash+duskMix*foot);
            #include <opaque_fragment>
        `);
    };
}

function architecture(w,root) {
    place(root);
    barkCharts(w,root);
    const crystals=granitePage(w);
    const shore=new Map();
    root.traverse(node=>{
        if (!node.isMesh) return;
        const [kind,key]=node.name.split('_');
        const mat=node.material;
        if(kind==='Rush' && w.ultra) bendReeds(w,node);
        if (kind==='Island') {
            // The surveyed island stations now have radial terrain above.
            node.visible=false;
            return;
        }
        if (['post','small','shu','sumi','granite','rock','sand','tile'].includes(key)) {
            if (!mat.map || !mat.normalMap || !mat.roughnessMap) throw Error('Incomplete PBR '+node.name);
        }
        if (kind==='Lamp' || kind==='Walk' || kind==='Wall' || kind==='Reef') {
            if(!shore.has(key)) {
                shore.set(key,mat);
                if(['granite','sand','rock'].includes(key)) {
                    if(key==='granite') mat.color.setRGB(1.03,1.17,1.53);
                    else mat.color.setRGB(.88,.85,1);
                    shoreFinish(w,mat,crystals,key==='sand');
                }
            }
            if(kind==='Lamp' || key==='granite') {
                // Retain the survey meshes for the original collision grid.
                node.visible=false;
                return;
            }
            // Quantized GLB positions are normalized inside a per-mesh scale.
            const scale=2.5*node.scale.x;
            const geo=kind==='Reef' && w.ultra ? tideStones(node) : node.geometry;
            node.geometry=w.reprojectMetricUV(geo,{scaleU:scale,scaleV:scale});
        }
        if (['post','small','shu'].includes(key)) mat.color.setRGB(1.2,.99,.94);
        if (kind==='Gate' || kind==='Pier') lightGate(w,mat);
        if (key==='gold' || key==='beni') w.glow(mat,0,1);
        if (key==='white') {
            // Subdivide the distant plain plaster into framed shoji bays.
            mat.onBeforeCompile=shader=>{
                shader.uniforms.lampNight=w.lampMix;
                shader.vertexShader='varying vec3 hall;\n'+shader.vertexShader.replace(
                    '#include <project_vertex>', `
                    #include <project_vertex>
                    vec3 p=(modelMatrix*vec4(transformed,1.)).xyz-vec3(${origin.toArray().join(',')});
                    hall=vec3(dot(p.xz,vec2(.743145,-.669131)),p.y,dot(p.xz,vec2(.669131,.743145)));
                `);
                shader.fragmentShader='uniform float lampNight; varying vec3 hall;\n'+shader.fragmentShader.replace(
                    '#include <opaque_fragment>', `
                    float u=hall.x+hall.z, v=hall.y-1.655;
                    float jamb=abs(fract(u*.68)-.5);
                    vec2 bars=abs(fract(vec2(u*4.08,v*3.))- .5);
                    float paper=smoothstep(.034,.055,jamb)*smoothstep(.018,.064,min(bars.x,bars.y));
                    paper*=smoothstep(.67,.72,v)*(1.-smoothstep(2.88,2.94,v));
                    outgoingLight=mix(vec3(.084,.009,.005),outgoingLight*.6+vec3(.52,.185,.05)*lampNight,paper);
                    #include <opaque_fragment>
                `);
            };
        }
        node.castShadow=!['Reef','Colonies','Rush','Relief','Sprig'].includes(kind);
        node.receiveShadow=kind!=='Colonies';
        // Subpixel shell lips, inscriptions and fine twigs contribute to
        // the direct view. The 896 px reflection only needs their support.
        if (/^(Colonies|Relief|Sprig|Rush)$/.test(kind)) node.layers.set(1);
    });
    tideLanterns(w,shore.get('granite'),shore.get('brass'),shore.get('sand'));
    // Separate lintels, the two rows of ties and the piers. Open space below
    // a beam must remain navigable even if their horizontal cells coincide.
    registerGlbColliders(root,w,{
        filter:n=>/^(Pier|Gate|TiesLow|TiesHigh|Lamp|Reef|Trunk|HallRoof|Deck)_/.test(n.name),
        cellSize:.24, layer:n=>n.name.split('_')[0]
    });
    // A long diagonal handrail has a large world AABB. Discard cells
    // outside its own deck so they cannot obstruct the adjoining gallery.
    registerGlbColliders(root,{
        block(x,z,width,depth,low,high) {
            const [a,b]=local(x,z);
            if(halls.some(([u,v,dx,dz])=>abs(a-u)<=dx+.16 && abs(b-v)<=dz+.16))
                w.block(x,z,width,depth,low,high);
        }
    },{filter:n=>n.name.startsWith('Hall_'),cellSize:.24});
}

// The two bark batches have no texture coordinates. Account for the GLB's
// normalized positions and separate charts at changes of projection plane.
function barkCharts(w,root) {
    const bark=w.mat('bark',0x684734);
    w.enhanceMicroDetail(bark,{tile:.36,normal:.23,roughness:.61,range:14});
    root.traverse(node=>{
        if (!/^(Sprig|Trunk)_bark/.test(node.name)) return;
        const scale=node.scale.x*1.65;
        node.geometry=w.reprojectMetricUV(node.geometry,{scaleU:scale,scaleV:scale});
        node.material=bark;
    });
}

// Reuse one serrated blade and vein pattern for the surveyed twigs and
// the entire bank of Acer sprays, including those seen in the reflection.
function bladeMap() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    ctx.translate(128,193);
    for (let j=-3;j<=3;j++) {
        ctx.save();
        ctx.rotate(j*.684);
        const r=[182,157,122,75][Math.abs(j)];
        ctx.scale(r,r);
        for(const sign of [-1,1]) {
            ctx.fillStyle=sign<0?'#fff7de':'#c59474';
            ctx.beginPath();ctx.moveTo(0,0);
            for(const [x,y] of [[.13,.23],[.125,.38],[.18,.43],[.115,.47],[.166,.59],[.1,.61],[.119,.73],[.073,.73],[0,1]])
                ctx.lineTo(x*sign,-y);
            ctx.fill();
            ctx.strokeStyle='rgba(255,227,169,.48)';
            ctx.lineWidth=.006;
            for(let i=0;i<5;i++) {
                ctx.beginPath();
                ctx.moveTo(0,-.14-i*.107);
                ctx.lineTo(sign*(.125-i*.009),-.32-i*.106);
                ctx.stroke();
            }
        }
        ctx.fillStyle='#ffd5aa';
        ctx.fillRect(-.009,-.86,.018,.86);
        ctx.restore();
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return map;
}

function leaves(w,geometry,count,cloud,map) {
    const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:cloud,map,alphaTest:.31});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{clock:w.clock,duskMix:w.duskMix,nightMix:w.nightMix});
        shader.vertexShader='uniform float clock,duskMix,nightMix;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`
            vec3 transformed=position;
            vec3 p=instanceMatrix[3].xyz;
            float sway=sin(clock*1.65+p.x*2.4+p.z*1.74)+.32*sin(clock*4.2+p.y*6.);
            transformed.z+=sway*position.y*${cloud?'.035':'.123'};
            float tip=smoothstep(3.4,5.5,p.y+position.y*.08);
            float blue=smoothstep(.2,.65,nightMix);
            vColor.rgb*=mix(.46,.26+.14*tip,blue)+.28*duskMix*tip;
            vColor.rgb+=vec3(.012,.057,.19)*blue*(.39+.61*tip)*vColor.r;
            vColor.rgb*=.94+.06*sway;
        `);
    };
    return new T.InstancedMesh(geometry,mat,count);
}

// Fold both wings about the midrib. Even the most distant instance uses
// a seven-lobed silhouette, so walking into a crown needs no LOD change.
function spray(rng) {
    const p=[],col=[],uv=[],indices=[];
    for(let j=0;j<154;j++) {
        const t=rng()*6.283, r=.53*Math.sqrt(rng());
        const x=r*Math.cos(t),z=r*Math.sin(t),y=(rng()-.5)*(.9-r);
        const a=rng()*6.283, b=.042+.072*rng();
        const shade=(.38+.93*rng())*(.83+y*.63);
        const start=p.length/3;
        for(const v of [0,1]) for(const u of [-1,0,1]) {
            const dx=u*.76,dz=(v-.45)*1.68,dy=.49*u+.53*dz-.19*abs(u);
            p.push(x+b*(dx*cos(a)+dz*sin(a)),y+b*dy,z+b*(dz*cos(a)-dx*sin(a)));
            uv.push((u+1)/2,v);
            const k=shade*(.79+.58*v+.14*u);
            col.push(k,k,k);
        }
        for(const i of [start,start+1]) {
            indices.push(i,i+1,i+3,i+1,i+4,i+3);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    return g;
}

function maples(w,bytes) {
    w.signal.throwIfAborted();
    const [n,m]=new Uint32Array(bytes,0,2), data=new Int16Array(bytes,8,n*10), rows=new Float32Array(bytes,8+n*20);
    if (n!==14871 || m!==504 || rows.length!==7*m) throw Error('Incomplete maple data');
    const group=place(new T.Group()), rng=w.rng;
    const blade=bladeMap(), folded=new T.PlaneGeometry(1.41,1.41,2).translate(0,.358,0);
    const p=folded.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,-.19*abs(p.getX(i)));
    const near=leaves(w,folded,n,false,blade), far=leaves(w,spray(rng),m,true,blade);
    const X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3(),matrix=new T.Matrix4(),color=new T.Color();
    const pivot=new T.Object3D();
    function pigment(amber) {
        const intensity=.18+rng()**2*1.14;
        return color.setRGB(.46+rng()*.34,amber?.081:.006+rng()*.014,.002).multiplyScalar(intensity);
    }
    for(let i=0;i<n;i++) {
        const k=i*10;
        X.fromArray(data,k+3).multiplyScalar(.71/200000);
        Y.fromArray(data,k+6).multiplyScalar(1/200000);
        Z.crossVectors(X,Y).setLength(Y.length());
        matrix.makeBasis(X,Y,Z).setPosition(data[k]/500,data[k+1]/500,data[k+2]/500);
        near.setMatrixAt(i,matrix);
        near.setColorAt(i,pigment(data[k+9]));
    }
    for(let i=0;i<m;i++) {
        const k=i*7;
        pivot.position.fromArray(rows,k);
        pivot.scale.set(rows[k+3],rows[k+5],rows[k+4]);
        pivot.rotation.y=rng()*6.28;
        pivot.updateMatrix();
        far.setMatrixAt(i,pivot.matrix);
        far.setColorAt(i,pigment(rows[k+6]).multiplyScalar(.79));
    }
    near.layers.set(1);
    group.add(near);
    staticPatches({scene:group},far,8);
    w.scene.add(group);
    return {near};
}

export function shrine(w) {
    const foreground=new T.Vector3(44,4,60);
    // Carex verge of the level sand slab. The clear walk follows d=2.16,
    // the lantern bases d=.49, and the bridge stairs start beyond u=25.
    function sika(u,d,turn,scale,stag,grazing) {
        const [x,y,z]=quay(u,1.282,d);
        w.block(x,z,.62*scale,.62*scale,y,y+1.26*scale);
        return {x,y,z,yaw:angle+.206+turn,scale,stag,grazing};
    }
    const deer=sacredDeer(w,{herd:[
        sika(13.2,4.5,1.05,1.06,true,false),
        sika(15.4,5.2,-1.02,.91,false,true),
        sika(22.1,5.36,2.18,.78,false,false)
    ]});
    let acer;
    w.load(loadGlb(asset('miyajima.glb'),w,{atlasCount:24,prepare(root,own){
        architecture(w,root);
        return [root];
    }}));
    w.load(loadBin(asset('maple.bin'),w).then(bytes=>{acer=maples(w,bytes);}));
    return {
        update(time,camera) {
            deer(time);
            camera.layers.enable(1);
            if (!acer) return;
            acer.near.visible=camera.position.distanceToSquared(foreground)<125*125;
        }
    };
}

// Each contour describes a cross section of the ridge from the underside,
// around both eaves and back. Shortening the top runs forms the hip ends.
function sweep(data,sections,bend,x,z,steps) {
    const contour=(i,u)=>{
        const [halfLength,y,depth]=sections[i];
        return new Vector3(x+u*halfLength,y+bend(u),z+depth);
    };
    for(let i=0;i<sections.length;i++) {
        const j=(i+1)%sections.length;
        const width=contour(i,0).distanceTo(contour(j,0));
        for(let k=0;k<steps;k++) {
            const a=2*k/steps-1,b=a+2/steps;
            const p=contour(i,a),q=contour(i,b),r=contour(j,b),s=contour(j,a);
            const n=q.clone().sub(p).cross(s.clone().sub(p)).normalize();
            const first=data.positions.length/3;
            const ao=.72+.28*n.y;
            for(const [v,t] of [[p,0],[q,0],[r,width],[s,width]]) data.vertex(v,n,v.x*.42,t*.42,ao);
            data.indices.push(first,first+1,first+2,first,first+2,first+3);
        }
    }
    for(const side of [-1,1]) {
        const n=new Vector3(side,0,0),start=data.positions.length/3;
        sections.forEach((_,i)=>{
            const p=contour(i,side);
            data.vertex(p,n,p.z*.42,p.y*.42,.72);
            if(i>=2) data.indices.push(start,start+i-1,start+i);
        });
    }
}


// Keep one pair of templates per repeating cross section. Partition their
// instance lists in survey metres, even when walking away from the presets.
// Fine metalwork and rolled board edges don't need a second full draw at sea.
function joinery(w) {
    const group=place(new T.Group()), types=new Map(), pivot=new T.Object3D();
    w.scene.add(group);
    function part(key,mat,build,proxy) {
        if (!types.has(key)) types.set(key,{mat,geo:build(),proxy,items:[]});
        const {items}=types.get(key);
        return (x,y,z,yaw=0,roll=0,tint=0xffffff)=>{
            pivot.position.set(x,y,z);
            pivot.rotation.set(0,yaw,roll,'YXZ');
            pivot.updateMatrix();
            items.push([pivot.matrix.clone(),new Color(tint)]);
        };
    }
    function stock(mat,a,b,d,bevel=.004,style='square') {
        const key=[mat.id,a,b,d,bevel,style].join('/');
        const tile=.625;
        function boardWidth(geo) {
            // Keep width constant across each end cap as its fan converges
            // on the centre. Interpolating abs(z) there leaves dark wedges.
            const width=new Float32Array(geo.attributes.position.count).fill(d*.5);
            geo.setAttribute('halfBoard',new T.BufferAttribute(width,1));
            return geo;
        }
        return part(key,mat,()=>{
            if (style==='floor') return boardWidth(w.plankGeo(a,d,b,{tile,bevel,segments:3,seed:types.size}));
            if (style==='rail') return w.profileRailGeo(a,d,b,{tile,bevel,crown:.014});
            return w.chamferBoxGeo(a,b,d,{tile,bevel,segments:bevel>.005?3:2});
        },()=>{
            // Retain the same grain axis and density on distant members.
            // Beyond the near field a subpixel drainage slot is filtered
            // into the wood instead of flashing in the gaps between samples.
            const geo=w.trackGeometry(style==='floor'
                ? new T.BoxGeometry(a+.0069,b,d+.0109) : new T.BoxGeometry(a,b,d));
            const {position:p,normal:n,uv}=geo.attributes;
            const axis=b>=a && b>=d?1:d>=a?2:0;
            for(let i=0;i<p.count;i++) {
                const u=(axis+1)%3,v=(axis+2)%3;
                const end=n.getComponent(i,axis);
                uv.setXY(i,p.getComponent(i,end||n.getComponent(i,v)?u:v)/tile,
                    p.getComponent(i,end?v:axis)/tile);
            }
            return style==='floor'?boardWidth(geo):geo;
        });
    }
    function finish() {
        const last=new Vector3(Infinity,0,0);
        const pools=[];
        function pool(geometry,mat,count) {
            const mesh=new T.InstancedMesh(geometry,mat,count);
            mesh.castShadow=mesh.receiveShadow=true;
            group.add(mesh);
            return mesh;
        }
        for (const [key,{geo,mat,items,proxy}] of types) {
            const high=pool(geo,mat,items.length);
            const low=proxy && items.length>=14 ? pool(proxy(),mat,items.length) : null;
            if(key==='pin') {
                high.layers.set(1);
                low?.layers.set(1);
            }
            const radius=key==='giboshi'||key==='pin'?12:key.endsWith('/floor')?16:14;
            pools.push({items,high,low,radius});
        }
        const eye=new Vector3();
        return camera=>{
            if (last.distanceToSquared(camera.position)<.49) return;
            last.copy(camera.position);
            const [x,z]=local(last.x,last.z);
            for(const {items,high,low,radius} of pools) {
                if (!low && high.instanceColor) continue;
                high.count=0;
                if (low) low.count=0;
                for(const [matrix,tint] of items) {
                    const p=eye.setFromMatrixPosition(matrix);
                    const near=(x-p.x)**2+(z-p.z)**2+(last.y-p.y)**2<radius**2;
                    const mesh=low && !near ? low : high;
                    mesh.setMatrixAt(mesh.count,matrix);
                    mesh.setColorAt(mesh.count++,tint);
                }
                for(const mesh of [high,low]) if (mesh) {
                    mesh.visible=mesh.count>0;
                    if (!mesh.visible) continue;
                    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
                    mesh.boundingSphere=null;
                }
            }
        };
    }
    return {part,stock,finish};
}

// The vermilion coats leave a trace of sapwood visible. Vary the origin
// of all three maps per timber without changing the physical texel size.
function galleryFinishes(w) {
    const paint=w.mat('wood',0xff6032,1,1,'lacquer'),board=w.mat('wood',0xffffff,1,1,'tidal');
    paint.emissive.setHex(0xbf2309);
    w.glow(paint,0,.119);
    paint.normalScale.setScalar(.54);
    paint.roughness=.64;
    for (const mat of [paint,board]) {
        const floor=mat===board;
        mat.customProgramCacheKey=()=>floor?'tidal boards':'shrine lacquer';
        mat.onBeforeCompile=shader=>{
            const varying='varying vec4 member;\n';
            shader.vertexShader=(floor?'attribute float halfBoard;\n':'')+varying+shader.vertexShader.replace('#include <uv_vertex>',`
                #include <uv_vertex>
                vec3 base=instanceMatrix[3].xyz;
                vec2 phase=fract(base.xz*mat2(.838,.437,1.319,3.113)+base.y);
                vMapUv+=phase;
                vNormalMapUv+=phase;
                vRoughnessMapUv+=phase;
                member=vec4(position.z,${floor?'halfBoard,base.x+position.x,base.z+position.z':
                    '(instanceMatrix*vec4(position,1.)).xyz'});
            `);
            const weather=floor?`
                float pixel=fwidth(member.x);
                float seam=(1.-smoothstep(.001,.017+.55*pixel,member.y-abs(member.x)))*.018/(.018+pixel);
                float worn=1.-smoothstep(.18,1.37,lane+relief*.18);
                float centre=36.8-bay*clamp(floor((36.8-member.w)/bay+.5),0.,23.);
                float shoe=length(vec2(lane-1.59,member.w-centre));
                float contact=1.-smoothstep(.148,.34,shoe);
                diffuseColor.rgb*=(1.-seam*.31+worn*.09)*(1.-.53*contact);
                roughnessFactor=clamp(roughnessFactor-.18*worn+.09*seam,.28,1.);
            `:`
                float salt=1.-smoothstep(1.88,2.33,member.z+relief*.07);
                float head=1.-smoothstep(.045,.24,abs(member.z-3.91));
                float returnEdge=1.-smoothstep(.015,.126,abs(abs(member.x)-.108));
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.112,.041),.17+.1*salt);
                diffuseColor.rgb*=(.98+relief*.31)*(1.-.14*salt-.21*head-.07*returnEdge);
                roughnessFactor+=.092*salt;
            `;
            shader.uniforms.galleryLight=w.lampMix;
            shader.fragmentShader='uniform float galleryLight;\n'+varying+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
                #include <roughnessmap_fragment>
                float relief=texture2D(roughnessMap,vRoughnessMapUv).a-.5;
                float bay=67.6/23.;
                float u=${floor?'member.z':'member.y'};
                float lane=min(abs(u+32.),abs(u+50.));
                ${weather}
            `).replace('#include <opaque_fragment>',`
                // Each odd bay carries one pendant, centred at 3.683 m.
                // The floor and the rafters share its falloff and dimmer.
                float hanger=1.+2.*clamp(floor((36.8-member.w)/(2.*bay)),0.,11.);
                float longitudinal=member.w-36.8+bay*hanger;
                ${floor?`
                float radius2=lane*lane+longitudinal*longitudinal;
                float bounce=.59/(1.+.61*radius2);
                `:`
                vec3 span=vec3((u < -41. ? -50. : -32.)-u,3.683-member.z,-longitudinal);
                vec3 beam=vec3(.743145*span.x+.669131*span.z,span.y,.743145*span.z-.669131*span.x);
                float facing=max(0.,dot(normal,mat3(viewMatrix)*normalize(beam)));
                float bounce=(.18+1.82*facing)/(1.+1.37*dot(span,span));
                `}
                outgoingLight+=vec3(1.,.43,.13)*galleryLight*bounce*diffuseColor.rgb;
                #include <opaque_fragment>
            `);
        };
        w.enhanceMicroDetail(mat,{tile:.34,normal:floor?.19:.095,roughness:.65,contrast:floor?.32:.22,range:14});
    }
    const paper=w.mat('paper',0xdedbd1);
    paper.side=T.DoubleSide;
    paper.emissive.setHex(0xffa542);
    paper.emissiveMap=paper.map;
    paper.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            float fibres=texture2D(roughnessMap,vRoughnessMapUv).a;
            float wick=1.-smoothstep(.05,.49,abs(vMapUv.y-.47));
            totalEmissiveRadiance*=(.65+.7*fibres)*(.48+.58*wick);
            totalEmissiveRadiance.gb*=.81+.21*wick;
        `);
    };
    w.glow(paper,0,4.15);
    function metal(color,metalness,roughness,emissive) {
        const mat=new T.MeshStandardMaterial({color,metalness,roughness,emissive,
            roughnessMap:w.texture('micro',2,2)});
        w.glow(mat,0,1);
        // The sea and open sky light the grazing edges under the eaves.
        mat.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
                float rim=1.-abs(dot(normal,normalize(vViewPosition)));
                float up=(normal*mat3(viewMatrix)).y;
                outgoingLight+=vec3(.063,.068,.082)*rim*rim*(.8+.47*up);
                #include <opaque_fragment>
            `);
        };
        return w.enhanceMicroDetail(mat,{tile:.24,normal:.1,contrast:.35,range:11});
    }
    return {paint,board,paper,bronze:metal(0x637968,.5,.51,0x121815),
        iron:metal(0x52473b,.51,.48,0x100e0b),gold:metal(0xffcc71,.44,.34,0x614018)};
}

// Keep the timber courses in the survey frame of the GLB. Rotate the
// narrow colliders by subdividing their long axis before taking AABBs.
export function galleries(w) {
    const {rng,mat}=w;
    function box(m,x,y,z,a,b,d,rx=0,ry=0,rz=0) {
        w.box(m,...world(x,y,z),a,b,d,rx,angle+ry,rz);
    }
    function beam(m,p,q,...args) { w.beam(m,world(...p),world(...q),...args); }
    function block(x,z,width,length,lo,hi) {
        const n=Math.ceil(width/.35),m=Math.ceil(length/.35);
        const a=width/n,b=length/m;
        for(let i=0;i<n;i++) for(let j=0;j<m;j++) {
            const [u,,v]=world(x+width*((i+.5)/n-.5),0,z+length*((j+.5)/m-.5));
            w.block(u,v,c*a+s*b,c*b+s*a,lo,hi);
        }
    }
    const {part,stock,finish}=joinery(w);
    const {paint,board,paper,bronze,iron,gold}=galleryFinishes(w);
    w.washiPaper=paper;
    const wick=mat('paper',0xdedbd1,1,1,'quay');
    wick.emissive.setHex(0xff9838);
    w.glow(wick,0,2.15);
    const red=mat('wood',0xf85621),dark=mat('wood',0x382422);
    red.emissive.setHex(0xbe2106);
    w.glow(red,0,.16);
    const roof=mat('tile',0x54403a), timber=mat('wood',0x795545);
    const shades=[0xc5a589,0xcfae90,0xb79379];
    const white=mat('plaster',0xffefd8),deck=1.655;
    // Radius/height profiles in metres. Unwrap V along the arc, including
    // horizontal ledges, rather than assigning one row per height sample.
    function turned(name,material,profile,sides=48,tile=.625) {
        const path=profile.map(([r,h])=>new T.Vector2(r,h));
        function generate(count) {
            const geo=new T.LatheGeometry(path,count);
            const uv=geo.attributes.uv;
            const radius=max(...profile.map(p=>p[0]));
            for(let i=0;i<uv.count;i++) {
                const row=i%path.length;
                const t=row?uv.getY(i-1)+path[row].distanceTo(path[row-1])/tile:0;
                uv.setXY(i,uv.getX(i)*2*PI*radius/tile,t);
            }
            if (sides===6) {
                const flat=geo.toNonIndexed();
                flat.computeVertexNormals();
                return w.trackGeometry(flat);
            }
            return w.trackGeometry(geo);
        }
        return part(name,material,()=>generate(sides),sides>16?()=>generate(12):null);
    }
    const stud=part('pin',gold,()=>w.trackGeometry(new T.SphereGeometry(.013,12,8)),
        ()=>w.trackGeometry(new T.IcosahedronGeometry(.013)));
    const shaft=turned('hashira',paint,[[.133,1.68],[.133,1.91],[.131,2.34],[.126,3.78],[.126,3.94]]);
    const shoe=turned('shoe',iron,[[.13,1.645],[.159,1.653],[.16,1.676],[.156,1.689],[.148,1.695],
        [.146,1.727],[.145,1.854],[.15,1.861],[.15,1.875],[.147,1.886],[.13,1.894]]);
    const cuff=turned('cuff',bronze,[[.142,0],[.152,.002],[.153,.012],[.15,.016],[.142,.017]]);
    const neck=turned('neck',gold,[[.125,0],[.135,.006],[.135,.013],[.13,.016],[.13,.047],
        [.135,.049],[.135,.056],[.125,.059]]);
    const finial=part('giboshi',iron,()=>w.giboshiGeo(.91,48),()=>w.trackGeometry(
        new T.LatheGeometry([[.086,0],[.084,.025],[.064,.048],[.035,.072],
            [.033,.092],[.047,.112],[.065,.133],[.075,.166],[.066,.191],[.034,.217],
            [.014,.234],[.016,.249],[.009,.26],[0,.292]].map(([r,h])=>new T.Vector2(r,h)),12)));
    const trim=turned('inlay',gold,[[.068,0],[.079,.002],[.081,.005],[.081,.017],[.079,.022],[.063,.023]]);
    const collar=turned('collar',gold,[[.03,0],[.047,.002],[.049,.007],[.047,.012],[.035,.014]]);
    const pier=turned('pier',timber,[[.195,-6.655],[.157,-.338],[.151,-.32],[0,-.32]],24);
    const floors=[];
    function floor(x,z,width,length,y=deck) {
        floors.push([x,z,width/2,length/2,y]);

        const runs=Math.ceil(width/5), planks=Math.ceil(length/.265);
        const plank=stock(board,width/runs-.007,.176,length/planks-.011,.0025,'floor');
        for(let i=0;i<runs;i++) {
            const u=x-width/2+(i+.5)*width/runs;
            for(let j=0;j<planks;j++) {
                const v=z-length/2+(j+.5)*length/planks;
                plank(u,y-.088+.0009*sin(17*u+29*v),v,0,0,shades[Math.floor(rng()*3)]);
            }
        }
        const m=Math.ceil(width/3.5), n=Math.ceil(length/3.25);
        for(let i=0;i<=m;i++) {
            const u=x+(.5-i/m)*(width-.36);
            box(dark,u,y-.289,z,.245,.25,length);
            for(let j=0;j<=n;j++) {
                const v=z+(.5-j/n)*(length-.41);
                pier(u,y,v);
                stock(dark,.49,.155,.46,.007)(u,y-.425,v);
                block(u,v,.32,.32,-1,y-.21);
            }
        }
    }
    const posts=new Set();
    function rail(x,z,len,alongZ=false) {
        const a=alongZ?0:1,b=1-a,n=Math.ceil(len/2.61);
        const spacing=len/n,yaw=alongZ?PI/2:0;
        const hand=stock(paint,spacing-.121,.103,.132,.008,'rail');
        const mid=stock(paint,spacing-.12,.079,.088,.005);
        const sill=stock(paint,spacing-.12,.113,.119,.006);
        for(let i=0;i<=n;i++) {
            const u=x+a*len*(.5-i/n),v=z+b*len*(.5-i/n);
            // The perpendicular runs at the projecting stage share a post.
            const corner=u.toFixed(3)+'/'+v.toFixed(3);
            if (!posts.has(corner)) {
                posts.add(corner);
                stock(paint,.139,1.072,.139,.008)(u,2.187,v);
                stock(iron,.161,.104,.161,.007)(u,1.703,v);
                stock(iron,.154,.053,.154,.009)(u,2.711,v);
                finial(u,2.735,v);
                trim(u,2.766,v);
                collar(u,2.836,v);
            }
            if(i===n) continue;
            const X=u-a*spacing/2,Z=v-b*spacing/2;
            hand(X,2.62,Z,yaw);
            mid(X,2.27,Z,yaw);
            sill(X,1.86,Z,yaw);
        }
        for(let j=0;j<4*n;j++) {
            const t=len*(.5-(j+.5)/(4*n));
            stock(paint,.049,.67,.049,.003)(x+a*t,2.24,z+b*t);
        }
        block(x,z,.14+a*len,.14+b*len,1.6,3.03);
    }
    const drop=turned('pendant',bronze,[[0,3.445],[.014,3.454],[.031,3.479],[.029,3.493],[.021,3.51]],24);
    const shade=turned('paper',paper,[[.174,3.538],[.174,3.828]],6,.31);
    const tray=turned('tray',bronze,[[0,3.498],[.123,3.5],[.162,3.521],[.212,3.529],
        [.224,3.541],[.224,3.549],[.218,3.555],[.17,3.557]],6);
    const canopy=turned('canopy',bronze,[[.016,3.819],[.198,3.817],[.267,3.804],[.281,3.806],
        [.287,3.818],[.283,3.827],[.251,3.83],[.179,3.846],[.116,3.883],[.063,3.936],[.02,3.946]],6);
    const bead=turned('bead',gold,[[.17,0],[.196,.003],[.196,.01],[.17,.014]],6);
    const fillet=turned('fillet',gold,[[.278,0],[.288,.001],[.288,.005],[.28,.007]],6);
    const hook=turned('hook',iron,[[.034,3.935],[.035,3.948],[.016,3.962],[.016,4.014]],20);
    function hangingLantern(x,v) {
        for(const fixture of [drop,shade,tray,canopy,hook]) fixture(x,0,v);
        for(const y of [3.554,3.799]) bead(x,y,v);
        fillet(x,3.816,v);
        for(let i=0;i<6;i++) {
            const a=i*PI/3,b=a+PI/6;
            stock(bronze,.019,.286,.018,.002)(x+.176*sin(a),3.684,v+.176*cos(a),a);
            stock(gold,.006,.248,.007,.001)(x+.154*sin(b),3.683,v+.154*cos(b),b);
            for(const y of [3.602,3.754])
                stock(bronze,.176,.008,.008,.0015)(x+.155*sin(b),y,v+.155*cos(b),b);
        }
        // The short hanger enters a purlin, not the void between rafters.
        stock(iron,.067,.072,.067,.003)(x,3.949,v);
        block(x,v,.43,.43,3.445,4.07);
    }
    const pitch=Math.atan2(.89,2.51),run=hypot(2.51,.89);
    const ridgeTile=turned('ridge tile',roof,[[.065,0],[.083,run-.006],[.08,run],[.072,run+.002],[0,run+.002]],20);
    function corridor(x,z,len) {
        floor(x,z,4,len);
        const n=Math.ceil(len/3);
        for(let j=1;j<n;j+=2) {
            const v=z+(.5-j/n)*(len-.4);
            hangingLantern(x,v);
        }
        for(const side of [-1,1]) {
            const u=x+side*1.59;
            for(let j=0;j<=n;j++) {
                const v=z+(.5-j/n)*(len-.4);
                shaft(u,0,v);
                shoe(u,0,v);
                cuff(u,1.697,v);
                cuff(u,1.842,v);
                neck(u,3.81,v);
                for(let k=0;k<8;k++) {
                    const a=PI*k/4;
                    stud(u+.145*cos(a),1.81,v+.145*sin(a));
                }
                // The nuki passes through the bearing block and keys into a
                // wedge beyond the face. Two interlocking arms carry the eave.
                stock(paint,.302,.096,.302,.009)(u,3.908,v);
                stock(paint,.387,.143,.349,.009)(u,3.998,v);
                stock(dark,.052,.245,.125,.005)(u+side*.254,4.025,v,0,side*.072);
                stock(paint,.429,.114,.4,.012)(u,4.149,v);
                stock(paint,.79,.129,.214,.008)(u,4.243,v);
                stock(paint,.235,.126,.737,.008)(u,4.27,v);
                for(const k of [-1,1]) {
                    stock(paint,.192,.119,.255,.009)(u+k*.262,4.354,v);
                    stock(paint,.255,.114,.186,.009)(u,4.363,v+k*.253);
                }
                stock(paint,.808,.072,.335,.008)(u,4.438,v);
                if (j<n) {
                    const span=(len-.4)/n;
                    stock(paint,.27,.25,span-.002,.007)(u,4.546,v-span/2);
                }
                block(u,v,.263,.263,1,4.5);
                if(side===1) stock(paint,4.54,.196,.219,.007)(x,4.03,v);
            }
            stock(roof,2.69,.19,len+1.64,.006)(x+1.246*side,5.075,z,0,-side*.342);
            const rafter=stock(paint,2.67,.1,.093,.003);
            for(let i=0;i<len*3+5;i++)rafter(x+side*1.23,4.928,z-len/2-.69+i*.331,0,-side*.342);
        }
        for(let i=0;i<=len*3;i++) for(const sign of [-1,1]) {
            const v=z-len/2+i/3;
            ridgeTile(x,5.64,v,0,-sign*(PI/2+pitch));
        }
        stock(dark,.31,.24,len+1.89,.008)(x,5.58,z);
        block(x,z,4.88,len+1.56,4.32,5.69);
    }

    // East gallery terminates at the existing northern hall. A second
    // covered passage and three open crossings frame the two tidal courts.
    corridor(-32,3,68);
    corridor(-50,3,68);
    floor(-50,-32.6,4,3.2);
    for(const x of [-51.84,-33.84,-48.16,-30.16]) {
        const bays=x===-30.16 ? [[-29,3.5],[10,40]] :
            [[-23,15],[-2,16],[10,6],[24,11]];
        for(const [z,l] of bays) {
            rail(x,z,l,true);
        }
    }
    for(const z of [-13,16,33]) floor(-41,z,14,4.9);
    floor(-41,-28,14,6);
    floor(-41,0,14,20);
    floor(-41,24,14,11);
    // Takabutai and the projecting Hitasaki platform face the torii.
    floor(-23,-19,14,16);
    floor(-13.5,-19,5,5);
    rail(-11.1,-19,4.8,true);
    for(const k of [-1,1]) {
        rail(-16.14,-19+k*5.14,5.48,true);
        rail(-13.62,-19+k*2.4,5.04);
        rail(-23,-19+k*7.88,13.72);
        const [x,y,z]=world(-11.68,deck,-19+k*1.81);
        w.lantern(x,y,z,.85);
        w.box(wick,x,y+1.11,z,.24,.28,.24);
    }
    // The landward crossing descends to the wooded foot of the hill.
    for(let j=0;j<12;j++) {
        const x=-52.3-.6*j;
        const y=deck-.42*j/11+.38*sin(PI*j/11);
        floor(x,33,.6,3.36,y);
        for(const sign of [-1,1]) {
            const z=33+sign*1.56;
            box(red,x,y+.44,z,.126,.96,.126);
            box(gold,x,y+.97,z,.145,.078,.145);
            block(x,z,.15,.15,y,y+.94);
            if(j===0) continue;
            const prev=deck-.42*(j-1)/11+.38*sin(PI*(j-1)/11);
            for(const h of [.36,.83])
                beam(red,[x,y+h,z],[x+.6,prev+h,z],.063);
        }
    }
    // From the promenade to the bays, including the step down to the sand.
    floor(-22,33,16,4.4);
    // Leave the bottom tread clear of the 1.282 m sand plane.
    for(let i=0;i<3;i++) floor(-13.75+.5*i,33,.5,4.4,1.53-i*.119);
    for(const z of [30.92,35.08]) rail(-22,z,15.9);
    for(let j=0;j<8;j++) floor(-29.75+j*.5,-8,.5,2.8,1.475-j*.18);
    for(let i=0;i<34;i++) {
        const x=-25.5+i,z=-8-.77*sin(i*.104),y=.205+.023*cos(i*.65);
        box(mat('stone',0x8f8679,1.81,.8),x,y-.76,z,.992,1.52,2.23,0,.014*sin(i));
        floors.push([x,z,.51,1.115,y]);
    }
    const temples=new MeshData();
    function hall(x,z,width,depth,h) {
        box(mat('stone',0x807469,7,1),x,-.245,z,width+.48,3,depth+.48);
        box(white,x,(h+1.25)/2,z,width,h-1.25,depth);
        block(x,z,width+.42,depth+.42,-1,h+.2);
        for(const s of [-1,1]) {
            for(let i=-3;i<=3;i++) {
                box(red,x+i*width/6,h/2+.57,z+s*depth/2,.24,h-.97,.24);
                box(red,x+s*width/2,h/2+.57,z+i*depth/6,.24,h-.97,.24);
            }
            for(const y of [1.58,2.26,h-1,h-.35]) {
                box(red,x,y,z+s*depth/2,width+.34,.24,.22);
                box(red,x+s*width/2,y,z,.22,.24,depth+.34);
            }
            box(dark,x,3.29,z+s*(depth/2+.12),width*.31,4,.15);
            for(let j=-7;j<=7;j++)box(red,x+j*width*.021,3.31,z+s*(depth/2+.21),.068,4,.08);
        }
        const l=width/2+1.96,d=depth/2+1.86,m=l-d*.66,top=h+d*.532;
        sweep(temples,[[l,h-.29,-d],[l,h-.29,d],[l,h,d],[l-.84,h+.36,d-.99],
            [m,top,.28],[m,top,-.28],[l-.84,h+.36,.99-d],[l,h,-d]],u=>u**4*.6,x,z,28);
        box(dark,x,top+.22,z,m*2+.74,.46,.61);
        for(const s of [-1,1]) {
            box(red,x,h-.314,z+s*(d-.91),2*l-.53,.19,.268);
            box(red,x,h-.483,z+s*(d-1.26),2*l-1.23,.185,.23);
            for(let j=-15;j<=15;j++)
                box(dark,x+j*(l-.65)/15,h-.407,z+s*(d-.996),.117,.131,2.012);
            box(gold,x+s*m,top+.461,z,.153,.141,.625);
        }
        block(x,z,2*l,2*d,h-.27,top+.42);
    }

    hall(-41,.8,11.5,15.2,7.71);
    hall(-41,24,10.3,8.24,6.38);
    // Senjokaku and the five diminishing storeys above the tree line.
    const [px,,pz]=quay(68,0,67);
    const [tx,tz]=local(px,pz);
    const [sx,,sz]=quay(44,0,67);
    const [hx,hz]=local(sx,sz);
    const foundation=w.bankStone(0x7d7466,5,1);
    box(foundation,hx,15.7,hz,19.3,3.35,15.6);
    box(foundation,tx,15.76,tz,8.1,3.48,8.1);
    box(timber,hx,19.8,hz,17,5.4,13);
    for(const side of [-1,1]) for(let i=-5;i<=5;i++) {
        box(dark,hx+i*1.76,20.1,hz+side*7.1,.36,6.6,.36);
        box(dark,hx+side*9.2,20.1,hz+i*1.27,.36,6.6,.36);
    }
    function hip(x,z,y,a,b,rise) {
        const m=max(.2,a-.74*b);
        sweep(temples,[[a,y-.42,-b],[a,y-.42,b],[a,y,b],[a-.62,y+.19,b-.81],
            [m,y+rise,.17],[m,y+rise,-.17],[a-.62,y+.19,.81-b],[a,y,-b]],u=>u**4*.79,x,z,28);
        box(dark,x,y+rise+.16,z,m*2+.92,.38,.46);
        block(x,z,a*2,b*2,y-.5,y+rise+.4);
    }
    hip(hx,hz,23,11.2,8.5,5);
    block(hx,hz,18,14,16,23);
    for(let i=0;i<5;i++) {
        const y=22.6+i*4.2,a=5.91-i*.54,b=a*.56;
        box(white,tx,y-2.3,tz,2*b,5.54,2*b);
        for(const k of [-1,1]) {
            for(let j=-2;j<=2;j++) {
                box(red,tx+j*b/2,y-2.3,tz+k*b,.26,5.53,.26);
                box(red,tx+k*b,y-2.3,tz+j*b/2,.26,5.53,.26);
            }
            box(red,tx,y-.54,tz+k*(a-.65),2*a-.6,.31,.43);
            box(red,tx+k*(a-.65),y-.54,tz,.43,.31,2*a-.6);
        }
        hip(tx,tz,y,a,a,3.35);
    }
    block(tx,tz,6.7,6.7,16,44);
    beam(dark,[tx,42,tz],[tx,51,tz],.19,.056,12);
    for(let j=0;j<9;j++) beam(gold,[tx,43+j*.54,tz],[tx,43.15+j*.54,tz],.76-j*.035,.36,12);
    const tile=mat('tile',0x574340);
    tile.side=T.DoubleSide;
    tile.vertexColors=true;
    place(w.mesh(temples.geometry(),tile));
    // Extend the stone embankment around the back of the measured walk.
    // Two openings, one for the gallery bridge, one for the tidal stairs.
    const granite=w.bankStone(0x908579,1,1), coping=w.bankStone(0xaca395,1,1);
    for(const stone of [granite,coping])
        w.enhanceMicroDetail(stone,{tile:.33,normal:.24,contrast:.36,roughness:.72,range:12});
    function ashlar(u,d,y,a,b,h,m) {
        const tint=new Color().setScalar(.91+.07*cos(12*u+17*d+4*y));
        stock(m,a-.003,h-.002,b-.003,.008)(-.936-ca*d-sa*u,y,58+sa*d-ca*u,.206,0,tint);
    }
    // The first camera stands on a short projecting stone landing.
    for(let i=-4;i<2;i++) {
        for(let j=0;j<2;j++) ashlar(i+.5,-.56-j*.9,1.12,.897,.995,.28,coping);
        for(let j=0;j<5;j++) ashlar(i+.5,-1.01,.83-.38*j,1.79,.996,.38,granite);
    }
    for(let j=0;j<7;j++) ashlar(-2,-2.12-.39*j,.91-.16*j,.382,3,.38,granite);
    for(let i=-36;i<64;i++) {
        const u=i+.5;
        if(i<-10) for(let j=0;j<10;j++) ashlar(u,.5+j,1.1,1,.998,.362,coping);
        if(i<0 || i>=59) {
            for(let j=0;j<6;j++) ashlar(u,.29,.98-j*.37,.69,.99,.36,granite);
            ashlar(u,.39,1.349,.83,.997,.152,coping);
        }
        for(let j=0;j<7;j++) ashlar(u,9.97,1.05-j*.43,1,.994,.42,granite);
        if(i<60 && i>-10) {
            for(let j=0;j<3;j++) ashlar(u,7.5+j,1.22,1,.998,.124,coping);
        }
        if(i%6===0 && i<0) {
            const [x,y,z]=quay(u,1.425,.44);
            w.lantern(x,y,z,1.01);
            w.box(wick,x,y+1.32,z,.29,.31,.29);
        }
    }
    for(let j=0;j<5;j++) ashlar(64.28+j*.53,5,1.015-j*.214,9.89,.53,.49,granite);
    const mound=w.mat('moss',0x718156,2,2);
    const root=w.mat('bark',0x604330);
    const turf=new T.IcosahedronGeometry(1,2);
    for(let i=0;i<64;i+=4) {
        if(i>=20 && i<30) continue;
        const [x,y,z]=quay(i,1.28,9.4);
        w.tree('maple',x,y-.27,z,5.3+rng()*2.45,[0xb61b06,0xcc4915,0xc88209][(i/4)%3],i<20?1:0);
        for(let k=0;k<9;k++) {
            const a=k*2.4+i;
            const u=i+.77*sin(a),d=9.4+.45*cos(a);
            const rock=w.mesh(turf,k%3?mound:granite);
            rock.position.set(...quay(u,1.24,d));
            rock.scale.set(.47+.21*sin(a),.22+.085*cos(3*a),.56);
            rock.rotation.y=a;
            w.beam(root,[x,1.67,z],quay(u,1.36,d),.11,.026,7);
        }
    }
    // Continue the rear quay down to the headland.
    for(let j=0;j<3;j++) {
        const u=-36.25-j*.5;
        ashlar(u,5,1.08-j*.18,10,.49,.38,granite);
    }
    function ground(x,z) {
        const [a,b,u,d]=local(x,z);
        for(const [cx,cz,dx,dz,y] of floors)
            if(abs(a-cx)<=dx && abs(b-cz)<=dz) return y;
        if(halls.some(([cx,cz,dx,dz])=>abs(a-cx)<=dx && abs(b-cz)<=dz)) return deck;
        if(u>=-4 && u<=2 && d>=-1.925 && d<0) return 1.26;
        if(abs(u+2)<1.5 && d< -1.925 && d>=-4.655) return 1.1-.16*floor((-d-1.925)/.39);
        if(u>=0 && u<59.2 && d>=-.112 && d<.772) return 1.432;
        if(u>=-37.5 && u< -36 && d>=0 && d<=10) return 1.27-.18*floor((-36-u)*2);
        if(u>=-36 && u<64 && d>=0 && d<=10.36) return 1.282;
        if(u>=64 && u<66.65 && d>=0 && d<=10) return 1.26-.214*floor((u-64)/.53);
        return max(0,slope(u,d));
    }
    w.indoor=(x,y,z)=>{
        const [a,b]=local(x,z);
        return y<.12 || y<4.6 && b>=-31 && b<=37 && min(abs(a+32),abs(a+50))<2.38;
    };
    return {updateGallery:finish(),ground,walkable:(x,z)=>ground(x,z)>.01 || hypot(x-origin.x,z-origin.z)<16};
}
