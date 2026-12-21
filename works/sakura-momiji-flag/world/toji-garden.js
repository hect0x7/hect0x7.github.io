import * as T from 'three';
import { loadBin, loadSurfaceTexture, sceneAssetUrl } from './glb-assets.js?v=110';
import { koiPond } from './life.js?v=110';

// Metres, Y up. Preserve the grading and survey stations from grounds.py.
const {abs, max, min, sin, cos, exp, hypot} = Math;
const {lerp, smoothstep, clamp} = T.MathUtils;
const stops = [17,19,24,31,36,41,45,49,53,57,61,64,68,72,76,79,82,84,85];
const west = [1,7,10,11,8,11,8,5,3.1,6,14,15,13,15,11,8.5,5.4,3,1];
const east = [2,8,11,8,9,7,11,9,7,8,11,14,13,9,10,7,6,2.1,1];
const sockets = [[9.65,58.02],[-6.3,54],[-10.55,37.43],[10.47,42.39],[-6.05,17.92],
    [12,23],[-14.3,68],[15.03,63.94],[-8.8,80.7],[7.8,80.3]];

function bank(z, sign) {
    const range = sign < 0 ? west : east;
    let i = 1;
    while (i < stops.length - 1 && stops[i] < z) ++i;
    const t = clamp((z - stops[i-1]) / (stops[i] - stops[i-1]),0,1);
    return sign * (lerp(range[i-1],range[i],t) + .43*sin(sign-1.21*z) - .18*sin(2.8*z));
}

const grade=.42;
const stream=z=>-26.5+.61*sin(.42*(z-57));
const channel=(x,z)=>hypot((x-stream(z))/4.6,(z-57)/15.6);
function soil(x,z) {
    const d = min(x-bank(z,-1),bank(z,1)-x,z-17,85-z);
    let y = .42 + (.046*sin(.93*x-.47*z)*cos(z*1.4)+.027*cos(.37*x+1.9*z)
        -.97*clamp(.52+d*.88,0,1))*clamp(max(abs(x)-8,abs(z)-10),0,1);
    y = lerp(.425,y,smoothstep(max(abs(x-22)-10.28,abs(z-51)-7.36),-.775,.775));
    y = lerp(.426,y,smoothstep(max(abs(x-10.2)-1.93,abs(z-55)-2.73),-.265,.265));
    for (const [a,b] of sockets) if (abs(z-b)<1.04 && abs(x-a)<1.04)
        y = lerp(.425,y,smoothstep(hypot(x-a,z-b),.545,1.035));
    // Blend the sand into the same surface. Overlaid coplanar path meshes
    // produce Z fighting from the high, oblique tour viewpoints.
    const c = 17.4 - .84*sin(z*.23) + .21*cos(z*.54);
    const gate = smoothstep(abs(z-51),7.3,18.1);
    const a = abs(x+c+1.46*exp(-(((z-68)/5.2)**2)))-1.6;
    const b = abs(x-lerp(33.68,c,gate))-1.09-.51*gate;
    const road = min(max(min(a,b),abs(z-51.5)-40.5),max(abs(x)-13,abs(z)-12),
        max(abs(x)-19,min(abs(z-92),abs(z-13.5),abs(z+13.6))-1.7));
    const level=lerp(lerp(.493,y,smoothstep(road,-.38,.38)),grade,smoothstep(max(abs(x)-33,abs(z-39)-59),0,3));
    return lerp(-.64,level,smoothstep(channel(x,z),.86,1.13));
}

function basin(w) {
    // Concentrate rows at the waterline and around the lamp foundations.
    const rows = [-96,-50];
    for (let i=-25;i<16;i++) rows.push(i);
    for (let i=0;i<=210;i++) rows.push(16+i/3);
    for (let i=87;i<=103;i++) rows.push(i);
    rows.push(120);
    const edge = [-.38,0,.38,.72,1.05,1.5,2,2.8,3.8,5,6.5,8,10,13,17,23,33,48,142];
    const geo = new T.PlaneGeometry(1,1,edge.length*2+36,rows.length-1);
    const p = geo.attributes.position;
    let n = 0;
    for (const z of rows) {
        const l = bank(z,-1), r = bank(z,1);
        const cross=[];
        for (let i=-edge.length;i<=edge.length;i++) {
            const x = i===-edge.length ? -57 : i===edge.length ? 159 : i===0 ? (l+r)*.5 : i<0 ? max(-55,l-edge[-i-1]) : r+edge[i-1];
            cross.push(x);
        }
        for(let i=0;i<36;i++) cross.push(-33.95+i*.4);
        for(const x of cross.sort((a,b)=>a-b)) {
            p.setXYZ(n++,x,soil(x,z),z);
        }
    }
    geo.computeVertexNormals();
    const humus = loadSurfaceTexture(sceneAssetUrl('11_toji','toji-humus.webp'),w,{srgb:true});
    const gravel = loadSurfaceTexture(sceneAssetUrl('11_toji','toji-gravel.webp'),w,{srgb:true});
    const court = loadSurfaceTexture(sceneAssetUrl('11_toji','toji-court.webp'),w);
    court.wrapS = court.wrapT = T.ClampToEdgeWrapping;
    const mat = new T.MeshLambertMaterial();
    mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,{humus:{value:humus},gravel:{value:gravel},court:{value:court},
            noiseMap:w.sky.noiseMap,night:w.washMix,lampMix:w.lampMix});
        shader.vertexShader = 'varying vec3 site;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\n site=position;');
        shader.fragmentShader = `
            uniform sampler2D humus,gravel,court,noiseMap;
            uniform float night,lampMix;
            varying vec3 site;
        ` + shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 st=(site.xz+vec2(40.,25.))/vec2(80.,128.);
            float precinct=1.-smoothstep(.487,.51,max(abs(st.x-.5),abs(st.y-.5)));
            // R contact, G sand distance, B root-encoded luminance from the local fixtures.
            vec3 masks=mix(vec3(.31,0.,0.),texture2D(court,st).rgb,precinct);
            vec2 q=site.xz;
            float axis=min(abs(q.x-62.),abs(q.x-121.));
            float lanes=min(abs(q.y-57.),min(abs(q.y+10.),abs(q.y-106.)));
            float walk=min(min(axis,lanes),abs(q.x+42.));
            float courtEdge=max(abs(q.x-62.)-21.,abs(q.y-12.)-77.);
            float paving=1.-smoothstep(1.6,2.,min(walk,courtEdge));
            float glow=exp(-abs(abs(q.x-62.)-21.)*.32)*(.55+.45*cos((q.y+72.)*.523599));
            masks=mix(vec3(.78,paving,.51*glow),masks,precinct);
            vec2 variation=texture2D(noiseMap,site.xz*.019).rg-.5;
            vec2 p=site.xz+site.y*vec2(.54,-.69)+variation*.39;
            vec2 detail=mat2(.69,-.724,.724,.69)*p*.51;
            vec3 forest=texture2D(humus,p/4.3).rgb;
            vec3 litter=texture2D(humus,detail).rgb;
            vec3 turf=mix(forest,litter,smoothstep(-.33,.39,variation.x))*
                mix(vec3(.47,1.08,.36),vec3(.85,.87,.61),smoothstep(-.27,.25,variation.y));
            vec3 sand=texture2D(gravel,p/3.).rgb*vec3(.91,1.16,1.45);
            float path=smoothstep(.39,.61,masks.g+.12*variation.x+.32*(litter.g-.12));
            diffuseColor.rgb=mix(turf,sand,path)*masks.r*(.94+.53*variation.x);
            diffuseColor.rgb*=.31+.69*smoothstep(.04,.38,site.y);
        `).replace('#include <opaque_fragment>',`
            // Light the path between the inner wall and the autumn grove.
            vec2 delta=abs(q)-vec2(4.,96.);
            float pool=exp(-.105*dot(delta,delta));
            vec2 side=vec2(abs(q.x),q.y);
            vec2 stone=side-vec2(q.x<0.?8.8:7.8,q.x<0.?80.7:80.3);
            vec2 outer=side-vec2(20.,89.);
            vec2 low=side-vec2(5.3,84.);
            vec2 turn=side-vec2(11.8,88.);
            pool+=.47*exp(-.084*dot(stone,stone))+.73*exp(-.093*dot(outer,outer));
            pool+=.57*exp(-.74*dot(low,low))+.48*exp(-.49*dot(turn,turn));
            vec2 closeLamp=q-vec2(12.6,60.8);
            pool+=exp(-.32*dot(closeLamp,closeLamp));
            outgoingLight*=mix(1.,.25,night);
            // A broad sky hemisphere receives through the gaps in the
            // maples. Keep contact and retain the texture in deep occlusion.
            float up=clamp((normal*mat3(viewMatrix)).y*.54+.46,0.,1.);
            vec3 bounce=sqrt(max(vec3(.0001),mix(turf,sand,path)));
            float upland=smoothstep(.08,.41,site.y)*(.56+.44*masks.r);
            outgoingLight+=night*upland*bounce*vec3(.037,.058,.111)*(.36+.64*up)
                *(.92+.46*variation.x+.28*variation.y);
            // Small pools form beneath the lanterns before the garden wash.
            outgoingLight+=lampMix*lampMix*vec3(1.,.48,.16)*diffuseColor.rgb*pool*3.9;
            outgoingLight+=night*diffuseColor.rgb*vec3(2.1,1.16,.49)*masks.b*masks.b;
            #include <opaque_fragment>
        `);
    };
    w.mesh(geo,mat,false,true).name='Toji | Basin';
    return court;
}

function basalt(w,court,rock) {
    const mat = new T.MeshStandardMaterial({roughness:.94,normalMap:w.texture('stone-n'),
        roughnessMap:w.texture('micro'),normalScale:new T.Vector2(.69,.69)});
    mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,{rock:{value:rock},court:{value:court},
            noiseMap:w.sky.noiseMap,night:w.night});
        const attrs = 'varying vec3 site,facetAxis;\n';
        shader.vertexShader = attrs + shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            site=(instanceMatrix*vec4(position,1.)).xyz;
            facetAxis=normalize(transformedNormal*mat3(viewMatrix));
        `);
        shader.fragmentShader = attrs + `
            uniform sampler2D rock,court,noiseMap;
            uniform float night;
        ` + shader.fragmentShader.replace('#include <map_fragment>',`
            // Metric triplanar sampling keeps the scan continuous on the cuts
            // and its grain the same size on large boulders and small pebbles.
            vec3 wt=facetAxis*facetAxis;
            wt*=wt;
            wt/=max(.001,wt.x+wt.y+wt.z);
            vec3 q=site*1.43;
            vec3 worn=texture2D(rock,q.yz).rgb*wt.x+
                      texture2D(rock,q.xz).rgb*wt.y+
                      texture2D(rock,q.xy).rgb*wt.z;
            float hue=texture2D(noiseMap,site.xz*.17+site.y*.093).g;
            float dry=smoothstep(.085,.36,site.y+.10*hue);
            vec3 tint=mix(vec3(.26,.25,.31),vec3(.33,.46,.17),
                smoothstep(.4,.66,hue)*smoothstep(-.16,.91,facetAxis.y));
            diffuseColor.rgb=worn*tint*mix(.38,1.26,dry)*(.69+.69*hue);
        `).replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            roughnessFactor=mix(.24,roughnessFactor,dry);
        `).replace('#include <opaque_fragment>',`
            float pool=texture2D(court,(site.xz+vec2(40.,25.))/vec2(80.,128.)).b;
            vec3 slope=normal*mat3(viewMatrix);
            float wrap=.52+.35*slope.y+.13*dot(slope,vec3(-.72,.37,.59));
            outgoingLight*=mix(1.,.34,night);
            outgoingLight+=night*sqrt(diffuseColor.rgb)*vec3(.025,.039,.076)*wrap*dry;
            outgoingLight+=night*diffuseColor.rgb*vec3(2.6,1.55,.73)*pool*pool*wrap;
            float sheen=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
            outgoingLight+=vec3(.023,.036,.063)*(1.-dry)*sheen*mix(1.,.37,night);
            #include <opaque_fragment>
        `);
    };
    return w.enhanceMicroDetail(mat,{tile:.42,normal:.25,roughness:.62,contrast:.48,range:21});
}

// Split each shared edge just once. Project its midpoint onto the two end
// tangent planes to soften broken corners without inflating the whole stone.
function erode(w,geo,seed,rounds=2) {
    const position=geo.attributes.position;
    const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
    let indices=geo.index.array;
    for(let pass=0;pass<rounds;pass++) {
        const normals=points.map(()=>new T.Vector3());
        const next=[], edges=new Map(), side=new T.Vector3(), normal=new T.Vector3();
        for(let i=0;i<indices.length;i+=3) {
            const a=indices[i],b=indices[i+1],c=indices[i+2];
            normal.subVectors(points[b],points[a]).cross(side.subVectors(points[c],points[a])).normalize();
            normals[a].add(normal); normals[b].add(normal); normals[c].add(normal);
        }
        for(const v of normals) v.normalize();
        function split(a,b) {
            const key=min(a,b)*65536+max(a,b);
            if(edges.has(key))return edges.get(key);
            const n=normals[a],m=normals[b];
            const p=points[a].clone().lerp(points[b],.5);
            side.subVectors(points[b],points[a]);
            const vein=sin(p.x*9+seed*3.1-p.y*6)*cos(p.z*11+p.y*5);
            const d=side.length()*(.036*vein+.015*sin(p.y*19+seed));
            p.addScaledVector(n,-.11*n.dot(side)+d).addScaledVector(m,.11*m.dot(side)+d);
            const i=points.push(p)-1;
            edges.set(key,i);
            return i;
        }
        for(let i=0;i<indices.length;i+=3) {
            const a=indices[i],b=indices[i+1],c=indices[i+2];
            const ab=split(a,b),bc=split(b,c),ca=split(c,a);
            next.push(a,ab,ca,b,bc,ab,c,ca,bc,ab,bc,ca);
        }
        indices=next;
    }
    const result=new T.BufferGeometry().setFromPoints(points).setIndex(indices);
    result.computeVertexNormals();
    return w.reprojectMetricUV(result,{scaleU:1.48,scaleV:1.48});
}

function embankment(w,court,rock,buffer) {
    // Mirrors web_export/garden/extract.py. 12 shore shapes plus the six
    // original tobi-ishi. All translations are relative to the pond centre.
    const data = new Int16Array(buffer);
    let cursor = 0;
    const read = () => data[cursor++];
    const shapes = read(), setts = read();
    // Validate the complete record layout before allocating GPU resources.
    // An error page returned as HTTP 200 must not turn into instance counts.
    if (shapes!==12 || setts!==6) throw new Error('To-ji bank header');
    let end=cursor;
    for (let k=0;k<shapes+setts;k++) {
        const n=data[end], m=data[end+1], count=data[end+2];
        if (!(n>0 && m>0 && m%3===0 && count>0)) throw new Error('To-ji bank record');
        end+=3+n*3+m+count*12;
    }
    const arcs=384;
    if (end+17*(arcs+1)!==data.length) throw new Error('To-ji relief length');
    const material = basalt(w,court,rock);
    for (let k=0;k<shapes+setts;k++) {
        const n=read(), m=read(), count=read();
        const geo=new T.BufferGeometry();
        const p=new Float32Array(n*3);
        for (let i=0;i<p.length;i++) p[i]=read()/16000;
        geo.setAttribute('position',new T.BufferAttribute(p,3));
        geo.setIndex(new T.Uint16BufferAttribute(data.subarray(cursor,cursor+m),1));
        cursor+=m;
        const groups=[[],[]];
        const matrix=new T.Matrix4();
        for (let i=0;i<count;i++) {
            const t = cursor;
            cursor+=12;
            const x=data[t+9]/800, y=data[t+10]/800, z=data[t+11]/800+51;
            matrix.set(data[t]/16000,data[t+1]/16000,data[t+2]/16000,x,
                data[t+3]/16000,data[t+4]/16000,data[t+5]/16000,y,
                data[t+6]/16000,data[t+7]/16000,data[t+8]/16000,z,
                0,0,0,1);
            const r=matrix.getMaxScaleOnAxis();
            const close=k>=shapes || r>.26 && (hypot(x-3,z-65.7)<17 || hypot(x,z-86)<13);
            groups[+close].push(matrix.clone());
            if (k<shapes && r>.35) w.block(x,z,1.59*r,1.59*r,y-r,y+r);
        }
        groups.forEach((matrices,near)=>{
            if(!matrices.length)return;
            const form=erode(w,geo,k,near?(w.ultra?2:1):0);
            const mesh=new T.InstancedMesh(form,material,matrices.length);
            mesh.name=k<shapes ? 'Toji | Basalt '+(k+4) : 'Toji | Tobi-ishi '+(k-shapes);
            matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
            mesh.castShadow=mesh.receiveShadow=true;
            w.scene.add(mesh);
        });
    }
    // Resampled radial rows of the original continuous Otowa relief.
    const survey=Array.from({length:17},()=>Array.from({length:arcs+1},()=>read()*.01));
    const cols=arcs*3,rows=96;
    const g=new T.PlaneGeometry(1,1,cols,rows);
    for (let i=0;i<=rows;i++) {
        const t=16*i/rows,r=91*(1920/91)**(t/16),row=min(15,Math.floor(t));
        for (let j=0;j<=cols;j++) {
            const a=2*Math.PI*j/cols,u=j/3,k=Math.floor(u)%arcs;
            const sample=line=>lerp(line[k],line[k+1],u-Math.floor(u));
            const height=lerp(sample(survey[row]),sample(survey[row+1]),t-row);
            const x=r*sin(a),z=32-r*cos(a);
            const fold=sin(x*.051+z*.029)*cos(z*.044)+.46*cos(z*.088-x*.071)+.25*sin(x*.173+z*.114);
            const ridge=(55+16*sin(7*a)+10*cos(21*a)+6*fold)*exp(-(((r-979-55*sin(8*a))/116)**2));
            const peak=(94+27*cos(9*a)+18*sin(17*a)+13*fold)*exp(-(((r-1390-76*cos(6*a))/158)**2));
            // Raise the saddle above the edge of the alluvial fan.
            // This avoids exposing a flat patch between the two ridges.
            const saddle=38*smoothstep(r,834,1090)+21*smoothstep(r,1040,1270);
            const h=-12+smoothstep(r,690,880)*(height*.76+ridge+peak+10+6*fold+saddle);
            g.attributes.position.setXYZ(i*(cols+1)+cols-j,x,h,z);
        }
    }
    g.computeVertexNormals();
    const hills=new T.MeshLambertMaterial({color:0x20342c});
    hills.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{night:w.night,terrainNoise:w.sky.noiseMap});
        shader.vertexShader='varying vec3 hill;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\n hill=position;');
        shader.fragmentShader='uniform float night; uniform sampler2D terrainNoise; varying vec3 hill;\n'+
            shader.fragmentShader.replace('#include <fog_fragment>',`
                float d=length(cameraPosition-hill);
                float veil=1.-exp(-d*.00147);
                float forest=texture2D(terrainNoise,hill.xz*.006).r;
                vec3 mist=mix(fogColor,vec3(.051,.073,.157),night);
                vec3 nearHill=gl_FragColor.rgb*(.34+.88*forest);
                vec3 blue=mix(vec3(.009,.022,.05),vec3(.046,.071,.156),
                    smoothstep(734.,1710.,d-1.24*hill.y));
                vec3 otowaNormal=normal*mat3(viewMatrix);
                blue*=.77+.27*forest+.38*max(0.,dot(otowaNormal,vec3(.45,.21,-.67)));
                // Share the city's low-lying haze where the fan meets the ridge.
                vec3 foot=mix(vec3(.012,.024,.065),mist,smoothstep(331.,857.,d));
                float relief=hill.y+4.*forest+45.*smoothstep(874.,1120.,length(hill.xz));
                blue=mix(foot,blue,smoothstep(1.,67.,relief));
                gl_FragColor.rgb=mix(mix(nearHill,mist,veil*.86),blue,night);
            `);
    };
    w.mesh(g,hills,false,false).name='Toji | Otowa';
}

// Low arched crossing with fitted slabs. Each rise is sampled from the
// same curve that the walking controller uses to place the visitor's feet.
const span=7.64;
const bridgeHeight=x=>grade+.062+.68*max(0,1-(x/span)**2);
function bridge(w) {
    const {block}=w;
    const curb=w.bankStone(0xa09d90), granite=w.bankStone(0xbab3a5);
    const wood=w.mat('wood',0x8b6045);
    const metal=new T.MeshStandardMaterial({color:0x756039,metalness:.56,roughness:.45});
    for(const mat of [curb,granite,wood,metal]) w.enhanceMicroDetail(mat,{range:16,tile:.49});
    const z=57, x=stream(z);
    const n=28, dx=2*span/n;
    // The survey fixes the deck surface. Rotate about the top contact
    // and follow the local slope, leaving a 6 mm joint between voussoirs.
    function batch(geo,mat,count) {
        const mesh=new T.InstancedMesh(geo,mat,count), transform=new T.Object3D();
        mesh.count=0;
        mesh.castShadow=mesh.receiveShadow=true;
        w.scene.add(mesh);
        return (u,h,v,angle=0,stretch=1)=>{
            transform.position.set(u,h,v);
            transform.rotation.z=angle;
            transform.scale.x=stretch;
            transform.updateMatrix();
            mesh.setMatrixAt(mesh.count++,transform.matrix);
        };
    }
    const stone=(h,d,mat,count)=>batch(w.chamferBoxGeo(dx-.006,h,d,
        {bevel:.011,tile:.73,segments:3}),mat,count);
    const deck=[stone(.27,3.16,curb,n/4),stone(.27,3.16,granite,3*n/4)];
    const spring=stone(.38,.45,curb,2*n), coping=stone(.14,.24,curb,2*n);
    const rails=[.075,.125].map(h=>batch(w.profileRailGeo(span/4,.134,h,{tile:.62}),wood,16));
    const crown=batch(w.giboshiGeo(.89,w.ultra?40:20),metal,6);
    const posts=[.113,.182].map(size=>[
        batch(w.chamferBoxGeo(size,.94,size,{bevel:.006,tile:.6}),wood,12),
        batch(w.chamferBoxGeo(size+.022,.095,size+.022,{bevel:.006}),metal,12)
    ]);
    for(let i=0;i<n;i++){
        const u=-span+i*dx;
        const h=bridgeHeight(u+dx/2);
        const angle=Math.atan2(bridgeHeight(u+dx)-bridgeHeight(u),dx);
        const slab=(place,rise,v)=>place(x+u+dx/2-rise*sin(angle),h+rise*cos(angle),v,angle,1/cos(angle));
        slab(deck[+(i%4!==0)],-.135,z);
        for(const side of [-1,1]) {
            slab(spring,-.344,z+side*1.34);
            slab(coping,.025,z+side*1.51);
        }
        block(x+u+dx/2,z,dx,3.26,h-.54,h);
    }
    for(const side of [-1,1]) {
        const v=z+side*1.46;
        for(let i=0;i<=8;i++) {
            const t=span*(i/4-1), a=x+t, h=bridgeHeight(t);
            const big=i%4===0,[shaft,cap]=posts[+big];
            shaft(a,h+.43,v);
            cap(a,h+.91,v);
            if(big) {
                crown(a,h+.951,v);
                w.bevelBox(.6,h+1.14,.59,curb,{bevel:.018,tile:.73}).position.set(a,h/2-.59,v);
            }
            if(i===8) break;
            const next=t+span/4;
            const rise=bridgeHeight(next)-h, angle=Math.atan2(rise,span/4);
            rails.forEach((rail,i)=>rail(a+span/8,h+.5*rise+(i?.78:.34),v,angle,1/cos(angle)));
            block(a+span/8,v,span/4,.15,h-.05,h+.91);
        }
    }
    return (u,v)=>abs(u-x)<=span && abs(v-z)<=1.63 ? bridgeHeight(u-x) : undefined;
}

// The timber trellis on the right bank frames the approach to the small hall.
function trellis(w) {
    const stone=w.mat('stone',0x908f84);
    const post=w.mat('wood',0xb88c64,.34,2.1);
    const rail=w.mat('wood',0xac7443,3.6,.31);
    for(const mat of [post,rail]) {
        mat.onBeforeCompile=shader=>{
            shader.uniforms.night=w.night;
            shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                vec3 n=normal*mat3(viewMatrix);
                float backlight=max(0.,dot(n,normalize(vec3(.83,-.4,.26))));
                outgoingLight+=night*diffuseColor.rgb*vec3(1.,.68,.36)*(.036+1.04*backlight);
                #include <opaque_fragment>`);
        };
    }
    const vine=w.mat('wood',0x805536);
    const sprig=new T.Object3D(), tint=new T.Color();
    const foliage=new T.MeshLambertMaterial({side:T.DoubleSide});
    foliage.onBeforeCompile=shader=>{
        shader.uniforms.night=w.night;
        shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight+=night*diffuseColor.rgb*vec3(.49,.38,.25);
            #include <opaque_fragment>`);
    };
    const blade=new T.PlaneGeometry(1,1,1,2);
    const {position}=blade.attributes;
    for (let i=0;i<position.count;i++) {
        const v=position.getY(i);
        position.setXYZ(i,position.getX(i)*(v===0?1:.08),v+.5,v===0?.2:0);
    }
    blade.computeVertexNormals();
    const leaves=new T.InstancedMesh(blade,foliage,17*9*27);
    leaves.count=0;
    w.scene.add(leaves);
    const tips=[0xffdd91,0xfff1c4,0xd3ae5a,0xbc8841,0xc8a970];
    for(const x of [23.55,29.15]) {
        for(const z of [30.7,36]) {
            w.box(stone,x,grade-.06,z,.53,.79,.53);
            w.box(post,x,grade+2.32,z,.235,4.24,.235);
            for(const h of [3.64,4.01,4.28]) w.box(rail,x,grade+h,z,.52,.142,.42);
            w.block(x,z,.41,.41,grade,grade+4.51);
            // Twin interweaving stems wrap each post and branch out along
            // the laths. Use the same cutout leaves as the near maples.
            for(const sign of [-1,1]) {
                let last;
                for(let i=0;i<=17;i++) {
                    const a=i*.52+sign;
                    const p=[x+.19*sin(a),grade+.255*i,z+.19*cos(a)];
                    if(last) w.beam(vine,last,p,.059,.05,5);
                    last=p;
                }
            }
        }
        w.box(rail,x,grade+4.24,33.35,.23,.24,6.69);
    }
    for(const z of [30.7,36]) {
        for(const h of [3.84,4.41]) w.box(rail,26.35,grade+h,z,6.87,.176,.16);
    }
    for(let i=0;i<=16;i++) {
        const x=23.15+.4*i;
        w.box(rail,x,grade+4.55,33.35,.094,.119,6.52);
        for(let j=0;j<9;j++) {
            const a=[x,grade+4.58,30.28+j*.73];
            const b=[x+.89*w.rng()-.42,a[1]+.18+.73*w.rng(),a[2]+.82*w.rng()-.4];
            if(j===8 || !j) b[1]-=1.53*w.rng();
            w.beam(vine,a,b,.032,.009,4);
            const start=new T.Vector3(...a),tip=new T.Vector3(...b);
            const glow=.24+1.45*w.rng()**2;
            for(let k=0;k<27;k++) {
                sprig.position.lerpVectors(start,tip,w.rng());
                sprig.rotation.set(w.rng()*6,w.rng()*6,w.rng()*6);
                sprig.scale.set(.113,.24,.12);
                sprig.updateMatrix();
                leaves.setMatrixAt(leaves.count,sprig.matrix);
                leaves.setColorAt(leaves.count++,tint.setHex(tips[k%5]).multiplyScalar(glow*(.38+1.68*w.rng())));
            }
        }
    }
    w.block(26.35,33.35,6.87,6.69,grade+3.69,grade+5.39);
}

function walls(w) {
    // One instanced batch for the whole plaster enclosure. Keep the
    // two roof slopes, cedar cap, sill, granite foundation and cedar piers.
    const cube=new T.BoxGeometry();
    const mesh=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:0xffffff}),224);
    mesh.name='Toji | Tsuiji';
    mesh.material.onBeforeCompile = shader => {
        shader.uniforms.night=w.night;
        shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
                float pool=exp(-.19*abs(abs(p.x)-4.)-.33*abs(p.z-101.));
                outgoingLight*=mix(1.,.39,night);
                outgoingLight+=night*diffuseColor.rgb*vec3(.56,.24,.059)*(.04+pool);
                #include <opaque_fragment>`);
    };
    const o=new T.Object3D(), color=new T.Color();
    let n=0;
    for (const [x,z,length,angle] of [
        [-19,101,32,0],[19.5,101,33,0],[-19,-23,32,0],[19.5,-23,33,0],
        ...[-35,36].flatMap(u=>[[u,-18,10,Math.PI/2],[u,23.5,61,Math.PI/2],[u,80.5,41,Math.PI/2]])
    ]) {
        const a=cos(angle), b=sin(angle);
        function block(tint,x0,y0,z0,width,height,depth,tilt=0) {
            o.position.set(x+a*x0+b*z0,y0+.42,z-b*x0+a*z0);
            o.rotation.set(tilt,angle,0,'YXZ');
            o.scale.set(width,height,depth);
            o.updateMatrix();
            mesh.setMatrixAt(n,o.matrix);
            mesh.setColorAt(n++,color.setHex(tint));
        }
        block(0x605b52,0,.19,0,length,.62,.63);
        block(0x847761,0,.48,0,length,.09,.68);
        block(0xccbb97,0,1.33,0,length,1.65,.47);
        block(0x462916,0,2.16,0,length,.17,.64);
        block(0x30313a,0,2.5,0,length,.21,.22);
        for (const side of [-1,1]) block(0x393942,0,2.32,.27*side,length,.14,.62,.41*side);
        const m=Math.round(length/2.65);
        for (let i=0;i<m;i++) block(0x6b442d,((i+.5)/m-.5)*length,1.3,0,.144,1.64,.53);
        w.block(x,z,a*length+b*.84,b*length+a*.84,0,3.1);
    }
    mesh.count=n;
    mesh.castShadow=mesh.receiveShadow=true;
    w.scene.add(mesh);
}

export function garden(w) {
    w.soil = soil;
    const court = basin(w);
    const rock = loadSurfaceTexture(sceneAssetUrl('11_toji','toji-schist.webp'),w,{srgb:true});
    w.load(loadBin(sceneAssetUrl('11_toji','toji-banks.bin'),w).then(buffer=>{
        if (!w.signal.aborted) embankment(w,court,rock,buffer);
    }));
    walls(w);
    const crossing=bridge(w);
    let seed=1907;
    const rng=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    trellis({...w,rng});
    // Small groups of fallen momiji in the clearings beside the approach.
    const points=[];
    for(let i=0;i<14;i++) {
        const a=(i-7)*.382,b=a+.382,u=i%2?1:.36,v=i%2?.36:1;
        points.push(0,.165,0,u*sin(a),0,u*cos(a),v*sin(b),0,v*cos(b));
    }
    const blades=new T.BufferGeometry();
    blades.setAttribute('position',new T.Float32BufferAttribute(points,3));
    blades.computeVertexNormals();
    const litter=new T.MeshLambertMaterial({side:T.DoubleSide});
    litter.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{night:w.washMix,lampMix:w.lampMix});
        shader.fragmentShader='uniform float night,lampMix;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 loc=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec2 q=vec2(abs(loc.x),loc.z);
            float lamp=min(length(q-vec2(5.3,84.)),length(q-vec2(11.8,88.)));
            outgoingLight=mix(outgoingLight,diffuseColor.rgb*.125,night);
            outgoingLight+=diffuseColor.rgb*.56*lampMix*lampMix*exp(-.52*lamp*lamp);
            #include <opaque_fragment>`);
    };
    const fallen=new T.InstancedMesh(blades,litter,1460),leaf=new T.Object3D(),tone=new T.Color();
    let leafSeed=163302;
    const random=()=>(leafSeed=Math.imul(leafSeed,1664525)+1013904223>>>0)/4294967296;
    for(let i=0;i<fallen.count;i++) {
        const x=(i%2?1:-1)*(3.1+17*random()),z=86+3.53*sin(x*1.4)+8*(random()-.5);
        leaf.position.set(x,soil(x,z)+.015,z);
        leaf.scale.setScalar(.031+.047*random());
        leaf.rotation.set(.19*random(),random()*6.28,.18*random());
        leaf.updateMatrix();
        fallen.setMatrixAt(i,leaf.matrix);
        fallen.setColorAt(i,tone.setHex([0xc5370a,0xe9820c,0xd34a0f,0xf39f24,0xa73214][i%5]));
    }
    w.scene.add(fallen);
    const core=new T.BufferGeometry();
    core.setAttribute('position',new T.Float32BufferAttribute([
        1,0,.08, -.08,.04,.92, -.94,0,-.12, .12,-.17,-1, -.15,1,.07, .12,-.91,0],3));
    core.setIndex([0,4,1,1,4,2,2,4,3,3,4,0,0,1,5,1,2,5,2,3,5,3,0,5]);
    const rim=new T.InstancedMesh(erode(w,core,77,w.ultra?3:2),basalt(w,court,rock),156);
    const stone=new T.Object3D();
    rim.count=0;
    for(let i=0;i<156;i++) {
        const a=i*Math.PI/78,z=57+15.65*sin(a);
        if(abs(z-57)<1.94) continue;
        const r=.34+.27*rng();
        stone.position.set(stream(z)+4.65*cos(a),.12,z);
        stone.rotation.set(.41*rng(),a,.31*rng());
        stone.scale.set(r,.34+.26*rng(),r*1.25);
        stone.updateMatrix();
        rim.setMatrixAt(rim.count++,stone.matrix);
    }
    rim.receiveShadow=rim.castShadow=true;
    w.scene.add(rim);
    // Two shoals in the deeper water off the south bank and the trellis.
    // Leave the centre of the pagoda reflection undisturbed.
    const swim=koiPond(w,{y:0,scale:1.09,loops:[
        {count:4,speed:.28,points:[[-2.6,81.25],[-4.4,79.9],[-5.1,77.4],
            [-3.4,76.6],[-1.3,78.6],[-.26,80.5]]},
        {count:5,speed:.34,points:[[4.6,65.4],[5.8,62.1],[8.2,60.2],
            [10,61.85],[9.2,64.3],[6.5,66.1]]}
    ]});
    return {
        swim,
        ground:(x,z)=>crossing(x,z)??max(0,soil(x,z)),
        walkable:(x,z)=>x>-57 && x<159 && z>-96 && z<120 && (crossing(x,z)!==undefined || soil(x,z)>.23)
    };
}
