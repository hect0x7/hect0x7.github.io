import * as T from 'three';
import { fern } from './groundcover.js?v=110';
import { autumn, hillsides } from './hozu-forest.js?v=110';
import { soaringFlock, toroNagashi } from './life.js?v=110';
import { loadGlb, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=110';

const { abs, min, max, sin, cos, floor } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// Survey stations along the gorge: upstream distance, channel centre, half width.
// Flattening the reach through the landing gives the old stone towpath a level bed.
const stations=[
    [-900,-94,24],[-725,53,22],[-603,98,17],[-510,18,14],[-405,-24,32],
    [-320,26,34],[-244,98,29],[-173,65,14],[-110,44,18],[-85,44,18],
    [24,44,18],[44,41,16],[67,19,16]
];
function interval(a,x) {
    let l=0, h=a.length-1;
    while (h-l>1) {
        const i=(l+h)>>1;
        if (a[i]<=x) l=i;
        else h=i;
    }
    return l;
}
const distance=stations.map(row=>row[0]);
function course(z,k=1) {
    const i=interval(distance,-z), a=stations[i], b=stations[i+1];
    const t=clamp((-z-a[0])/(b[0]-a[0]),0,1);
    const slope=j=>{
        if (j===0 || j===stations.length-1) return 0;
        const v=stations[j], p=stations[j-1], q=stations[j+1];
        return (v[k]-p[k])*(q[k]-v[k])<=0 ? 0 : (q[k]-p[k])/(q[0]-p[0]);
    };
    return lerp(a[k],b[k],t*t*(3-2*t))+
        t*(1-t)*(b[0]-a[0])*((1-t)*slope(i)-t*slope(i+1));
}

const bank=1.2, lookout=40.42, turn=21.81;
const climb=(x,z)=>x<6 ? lerp(lookout,turn,clamp((z-4)/58,0,1)) :
    lerp(bank,turn,clamp((z-2)/60,0,1));
const extent=(x,z)=>min(
    max(abs(x),abs(z-32)-32),max(abs(x-12),abs(z-32)-32),
    max(abs(z-64),abs(x-6)-6),max(abs(z),abs(x-18)-6),
    max(abs(x-23.7),abs(z-25)-47));

function relief(x,z) {
    const r=x-course(z), d=abs(r)-course(z,2);
    const u=x+8*sin(.041*z+.012*x)+7*cos(.043*x-.027*z), v=z+10*sin(.028*x+.021*z);
    const seams=cos(.094*u+.066*v)+.71*sin(.118*v-.124*u)+.36*cos(.308*x+.222*v);
    const sharp=.29*sin(1.61*x-.75*z)+.24*sin(.69*x+1.93*z)+.39*sin(x*.74-.49*z);
    const rock=1-smoothstep(d,1,40);
    const y=d*(.63+.22*cos(v*.037-.025*u))+
        (1.6*seams+sharp*rock)*smoothstep(d,-7,2);
    const ridge=116+31*cos(.013*u-.018*v)+21*sin(v*.037+.012*u)+
        8*cos(.062*v+.035*u)+seams*3.6+3.4*sin(.033*u-.09*v);
    const gorge=1.08*d+(.15*sin(.116*v+.037*u)+.27*sin(.033*u-.014*v))*min(42,d)
        +(2.5*seams+sharp)*smoothstep(d,-2,22);
    const incision=max(-7,lerp(y,lerp(gorge,ridge,smoothstep(d,68,161)),smoothstep(d,4,25)));
    const plain=smoothstep(z,128,220)*(1-smoothstep(z,420,531))*(1-smoothstep(d,116,235));
    const h=lerp(incision,min(incision,2.4+.023*d+.27*seams),plain);
    if (x<-83 || x>34 || z<-83 || z>116) return h;
    // Two opposing ramps cut into the near cliff. The high flat at the top
    // and the returning bend use the same heights as the backing hillside.
    const first=climb(0,z), second=climb(12,z);
    const escarpment=smoothstep(x,1.8,10.2);
    const ledges=(sin(9.42*escarpment+seams*.38)+sharp)*(1-smoothstep(z,53,61));
    const fold=lerp(first,second,escarpment)+ledges*3.6*escarpment*(1-escarpment);
    const platform=lerp(fold,bank,smoothstep(x,13.8,21.7));
    const foot=smoothstep(x,8,10)*(1-smoothstep(x,14,18))*smoothstep(-z,.8,3.4);
    const wall=max(0,-x-8)*.89+sharp*(.13-.11*foot);
    const ledge=lerp(platform-.17+wall,-3.6,smoothstep(x,25,28));
    const blend=smoothstep(x,-32,-8)*(1-smoothstep(x,27,34))*
        (1-smoothstep(z,73,116))*smoothstep(z,lerp(-19,-50,smoothstep(x,2,17)),lerp(-3,-23,smoothstep(x,2,17)));
    const trail=1-smoothstep(min(extent(x,z),max(abs(x-6)-6,abs(z-63)-1.3)),1.67,2.42);
    const shelter=max(abs(x+3)-5,abs(z-1.7)-3.6);
    const slope=lerp(h,ledge+(1-trail)*smoothstep(shelter,0,3.4)*(.22*seams+.34*sharp)*(1-.95*foot),blend);
    // A south-facing spur falls away directly beneath the railing. Form
    // its brow gradually so the crest never cuts across the river vista.
    const spur=max(d*.19,40.8+min(z,-1.6)*1.26+.88*max(-x-4,0)+.63*seams+.39*sharp);
    const shoulder=smoothstep(x+4.3*seams,-74,-14)*(1-smoothstep(x,19,32));
    const terrace=1-smoothstep(max(abs(x-18)-4,abs(z+6.5)-5),0,2);
    return lerp(lerp(slope,1.05,terrace),min(slope,spur),shoulder*smoothstep(-z,1.6,4.4)*(1-smoothstep(-z,39,76)));
}

function axis(size,intervals) {
    const a=[-size];
    for(const [to,span] of intervals) {
        const from=a.at(-1), count=Math.ceil((to-from)/span);
        for(let i=1;i<=count;i++) a.push(lerp(from,to,i/count));
    }
    return a;
}
function terrain(w) {
    const xs=axis(1300,[[-398,19],[-122,5],[-65,2],[-16,.5],[39,1],[120,2],[398,5],[1300,19]]);
    const zs=axis(25,[[89,.5],[211,2],[411,4],[1300,21]]);
    const width=xs.length, height=zs.length;
    const t=zs.map(z=>course(z)), data=new Float32Array(width*height);
    const mat=w.mat('stone',0xffffff);
    mat.vertexColors=true;
    mat.roughnessMap=null;
    mat.normalScale.setScalar(.67);
    const moss=w.texture('moss',1,1,true),soil=w.texture('soil',1,1,true);
    w.externalMaps.push(soil,moss);
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{noiseMap:w.sky.noiseMap,moss:{value:moss},soil:{value:soil}});
        const slope='varying vec3 slopeWeight, rockUV;\n';
        shader.vertexShader=slope+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            rockUV=position*.39;
            slopeWeight=normal*normal;
        `);
        shader.fragmentShader=slope+'uniform sampler2D noiseMap,moss,soil;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv*.027;
            vec2 warp=vec2(texture2D(noiseMap,p*.17).r,texture2D(noiseMap,p.yx*.22+.38).g)-.5;
            vec2 q=vMapUv+warp*.52;
            float gravel=texture2D(noiseMap,p+warp*.3).g;
            // Project the talus onto all three planes. A z-facing
            // outcrop keeps its grain even when the slope is near vertical.
            vec3 weights=slopeWeight*slopeWeight;
            weights/=max(.0001,dot(weights,vec3(1.)));
            vec3 stone=texture2D(map,rockUV.zy+warp*.39).rgb*weights.x
                      +texture2D(map,rockUV.xz+warp*.45).rgb*weights.y
                      +texture2D(map,rockUV.xy+warp*.33).rgb*weights.z;
            vec3 turf=mix(texture2D(moss,q*.7).rgb,texture2D(soil,q*.86).rgb,
                          smoothstep(.18,.82,gravel+warp.x*.68));
            diffuseColor.rgb*=mix(stone,turf,smoothstep(.075,.41,vColor.g-vColor.r+gravel*.42));
            diffuseColor.rgb*=.72+.61*gravel+.41*warp.y;
            vec2 bank=rockUV.xz/.39;
            float slope=1.-smoothstep(3.,7.,length(bank-vec2(-11.,1.)));
            float sunspot=texture2D(noiseMap,bank*.52).r*.54+texture2D(noiseMap,bank*.09).r*.46;
            float scatter=texture2D(noiseMap,bank*1.59).g;
            float leaves=smoothstep(.39,.68,scatter*.51+.49*sunspot);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.23,.031)*(.42+gravel),
                leaves*slope*.78);
            diffuseColor.rgb*=1.+slope*(.43+1.52*smoothstep(.45,.65,sunspot));
        `);
    };
    const g=new T.PlaneGeometry(1,1,width-1,height-1);
    const {position,uv}=g.attributes;
    const color=new T.BufferAttribute(new Float32Array(position.count*3),3);
    const tint=new T.Color(),earth=new T.Color(0x5c724c),granite=new T.Color(0xb5b4b8);
    for(let j=0,k=0;j<height;j++) for(let i=0;i<width;i++,k++) {
        const x=xs[i]+t[j], z=zs[j], y=data[k]=relief(x,z);
        position.setXYZ(k,x,y,z);
        const fall=clamp(xs[i]/5,-1,1);
        uv.setXY(k,.37*x+.28*y*fall,z*.37+.093*y);
        const stain=.7*cos(x*.36-z*.29)+sin(z*.19+x*.21);
        const grove=(1-smoothstep(x,21,25))*smoothstep(x,-24,4)*
            smoothstep(z,-26,-18)*(1-smoothstep(z,72,78));
        tint.copy(granite).lerp(earth,max(grove,smoothstep(y+stain*1.43,1.7,8)));
        const talus=(1-grove)*(1-smoothstep(y,4,10))*smoothstep(y,-1,1.85);
        tint.multiplyScalar(1-.33*grove-.39*talus);
        tint.multiplyScalar((.68+.19*stain)*(.31+.69*smoothstep(y,-.17,.76)));
        color.setXYZ(k,tint.r,tint.g,tint.b);
    }
    g.setAttribute('color',color);
    g.computeVertexNormals();
    // Share vertex buffers and normals across the draw ranges of adjacent tiles.
    for(let j=0;j<height-1;j+=72) for(let i=0;i<width-1;i+=72) {
        const tile=new T.BufferGeometry(), indices=[],bounds=new T.Box3(),p=new T.Vector3();
        for(const [id,attribute] of Object.entries(g.attributes)) tile.setAttribute(id,attribute);
        for(let v=j;v<=min(height-1,j+72);v++) for(let u=i;u<=min(width-1,i+72);u++) {
            const k=u+v*width;
            bounds.expandByPoint(p.fromBufferAttribute(position,k));
            if(u>i && v>j) indices.push(k-width-1,k-1,k-width,k-1,k,k-width);
        }
        tile.setIndex(indices);
        tile.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
        tile.boundingBox=bounds;
        w.approach.push(w.mesh(tile,mat,false,true));
    }
    // Barycentric sampling in channel coordinates lands trunks and feet on
    // the same triangles as the visible, curving riverbank.
    return (x,z)=>{
        const j=interval(zs,z), v=(z-zs[j])/(zs[j+1]-zs[j]);
        const r=x-lerp(t[j],t[j+1],v), i=interval(xs,r), u=(r-xs[i])/(xs[i+1]-xs[i]);
        const k=i+width*j;
        return u+v<1 ? data[k]*(1-u-v)+u*data[k+1]+v*data[k+width] :
            data[k+width+1]*(u+v-1)+(1-u)*data[k+width]+(1-v)*data[k+1];
    };
}

// One draw per cross section. Instance colours and UV offsets keep adjacent
// courses independent without building a unique geometry for each stone.
function run(w,geometry,material,count) {
    const group=new T.InstancedMesh(geometry,material,count);
    group.count=0;
    group.castShadow=group.receiveShadow=true;
    w.scene.add(group);
    const pivot=new T.Object3D(),tint=new T.Color();
    return (x,y,z,tone=0xffffff,yaw=0)=>{
        pivot.position.set(x,y,z);
        pivot.rotation.y=yaw;
        pivot.updateMatrix();
        group.setMatrixAt(group.count,pivot.matrix);
        group.setColorAt(group.count++,tint.setHex(tone));
    };
}

// Flecks of feldspar and dark mica at a finer scale than the scanned
// granite. One 2K single-channel page, shared by dressed and natural stone.
function minerals(w) {
    if(!w.ultra) return w.texture('micro');
    const n=2048,data=new Uint8Array(n*n);
    let seed=2109;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    for(let i=0;i<data.length;i++) data[i]=101+54*rand();
    for(let i=0;i<97000;i++) {
        const x=floor(rand()*n),y=floor(rand()*n),r=1+floor(4*rand()**2);
        const l=rand()>.59 ? 182+65*rand() : 42+49*rand();
        for(let j=-r;j<=r;j++) {
            const k=floor((r-abs(j))*.76+rand());
            for(let a=-k;a<=k;a++) data[((y+j)&2047)*n+((x+a+(j>>1))&2047)]=l;
        }
    }
    const tex=new T.DataTexture(data,n,n,T.RedFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    tex.anisotropy=w.anisotropy;
    tex.needsUpdate=true;
    w.externalMaps.push(tex);
    return tex;
}

// The centre is polished by foot traffic. Darker pores and a wet margin
// follow the actual worn edges, including those on the vertical river wall.
function towpath(w,rng) {
    const mat=w.mat('stone',0xffffff,1,1,'hozu');
    mat.onBeforeCompile=shader=>{
        shader.uniforms.feldspar={value:w.minerals};
        const attr='varying vec2 edgeLocal;\n';
        shader.vertexShader=attr+'attribute vec2 margins;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            edgeLocal=margins;
            vec2 shift=fract(instanceMatrix[3].xz*vec2(.6223,.8197));
            vMapUv+=shift;
            vNormalMapUv+=shift;
            vRoughnessMapUv+=shift;`);
        shader.fragmentShader='uniform sampler2D feldspar;\n'+attr+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float crystal=texture2D(feldspar,vMapUv*.57).r-.5;
            diffuseColor.rgb*=1.+1.08*crystal;
            roughnessFactor-=.24*crystal;
            float speckle=texture2D(roughnessMap,vRoughnessMapUv*.27).g;
            float rim=1.-smoothstep(.002,.049,min(edgeLocal.x,edgeLocal.y)+.074*(speckle-.86));
            vec3 point=cameraPosition-vViewPosition*mat3(viewMatrix);
            float waterline=1.-smoothstep(.02,.51,point.y+.4*(speckle-.85));
            float wear=1.-smoothstep(.19,1.06,abs(point.x-23.68)+.4*(speckle-.86));
            diffuseColor.rgb*=vec3(1.-.16*rim-.41*waterline+.038*wear);
            roughnessFactor=clamp(roughnessFactor-.15*wear-.21*rim-.35*waterline,.29,1.);`);
    };
    w.enhanceMicroDetail(mat,{tile:.49,normal:.23,roughness:.81,contrast:.32,range:17});
    const palette=[0xcabdad,0xb9afa4,0xbfb6ac,0xaaa39b];
    function cut(width,height,depth,count,bevel) {
        // Slightly uneven arrises. Keep the four load-bearing corners level.
        const geo=w.chamferBoxGeo(width,height,depth,{bevel,segments:2,tile:.65});
        const {position:p}=geo.attributes;
        const edges=new T.BufferAttribute(new Float32Array(p.count*2),2);
        for(let i=0;i<p.count;i++) {
            const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
            const dx=width*.5-abs(x),dz=depth*.5-abs(z);
            const chip=.0013*sin(6.7*x+13*z+width*18);
            p.setXYZ(i,x+chip,y+.5*chip,z+chip*.68);
            edges.setXY(i,dx,dz);
        }
        geo.setAttribute('margins',edges);
        const put=run(w,geo,mat,count);
        return (x,y,z,settle=0)=>{
            const tone=palette[floor(rng()*palette.length)];
            put(x,y-(settle?rng()*settle:0),z,tone,sin(z*7+x)>.1 ? Math.PI : 0);
        };
    }
    const pave=[cut(.873,.3,.992,94,.011),cut(.872,.3,.993,94,.008),cut(.703,.3,.994,94,.01)];
    const facing=cut(.451,.514,.993,376,.008);
    const coping=cut(.453,.195,.992,94,.012);
    for(let i=-22;i<72;i++) {
        pave[0](22.82,bank-.15,i+.5,.008);
        pave[1](23.70,bank-.15,i+.5,.008);
        pave[2](24.495,bank-.15,i+.5,.008);
        for(let j=0;j<4;j++) facing(25.08,bank-.31-j*.52,i+.5-.5*(j%2));
        if(i<-2 || i>1) coping(25.08,bank+.0475,i+.5);
    }
    const duff=w.mat('moss',0x484827,3.6,119);
    w.box(duff,23.615,bank-.148,25,2.457,.249,94);
    w.box(w.mat('moss',0x393e31,.5,117),25.08,bank-1.06,25,.411,1.987,94);
    for(const [z,len] of [[-12,20],[37,70]])
        w.box(w.mat('moss',0x455035,.47,len),25.08,bank+.025,z,.42,.198,len);
}

function mooringLine(w,z) {
    // A single continuous lay around the timber, then a catenary to the
    // foredeck cleat. Use arclength for the twisted fibres across both.
    const points=[],side=Math.sign(z);
    for(let j=0;j<=100;j++) {
        const a=(j/20)*Math.PI*2;
        points.push(new T.Vector3(36.31+.176*sin(a),1.16+j*.0022,z+side*.176*cos(a)));
    }
    const start=points.at(-1),tip=new T.Vector3(38.12,.395,side*.91*(side>0?4.76:4.64));
    const rim=new T.Vector3(37.40,.86,z*.922);
    for(let j=1;j<=12;j++) {
        const t=j/12,p=start.clone().lerp(rim,t);
        p.y-=.286*t*(1-t);
        points.push(p);
    }
    points.push(tip);
    const line=new T.CatmullRomCurve3(points);
    line.arcLengthDivisions=900;
    const geo=new T.TubeGeometry(line,216,.021,12,false);
    const hemp=w.mat('wood',0xd7ad62,1,1,'hemp');
    hemp.roughness=.96;
    hemp.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            float phase=vMapUv.x*135.+vMapUv.y*18.84956;
            float twist=sin(phase);
            diffuseColor.rgb*=.88+.14*cos(phase);
            normal=normalize(normal+.21*twist*tbn[1]);`);
    };
    const uv=geo.attributes.uv,length=line.getLength();
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*length);
    w.mesh(geo,hemp);
}

function footpaths(w) {
    const {mat,block,box,beam,rng}=w;
    const soil=(x,z)=>w.soil(x,z);
    const timber=mat('wood',0x583924,1.51,.92), post=mat('wood',0x513429,.66,2.4);
    const metal=mat('tile',0x303235);
    const choice=(name,palette)=> {
        const choices=palette.map(c=>name==='stone' ? w.paver(c,1.4,.73) : mat(name,c,1.4,.73));
        return ()=>choices[floor(rng()*choices.length)];
    };
    const granite=choice('stone',[0xcabdad,0xb9afa4,0xbfb6ac,0xaaa39b]);
    const planks=choice('wood',[0xb77b4f,0xa7744b,0xa6734e,0x936548]);
    const oak=mat('wood',0x633f29), iron=mat('tile',0x3d3936,1,1,'aged iron');
    iron.metalness=.51;
    iron.roughness=.68;
    const baluster=run(w,w.chamferBoxGeo(.129,1.41,.129,{bevel:.006,tile:.62}),oak,20);
    const shortPost=run(w,w.chamferBoxGeo(.129,1.08,.129,{bevel:.006,tile:.62}),oak,8);
    const cap=run(w,w.chamferBoxGeo(.152,.07,.152,{bevel:.008}),iron,28);
    const rail=(x,z,h,length,side=0,level=1)=>{
        const count=Math.ceil(length/1.65);
        const a=side?0:1,b=side?1:0;
        for(let i=0;i<=count;i++) {
            const u=x+a*i*length/count,v=z+b*i*length/count;
            (level<1 ? shortPost : baluster)(u,h+level*.5-.16,v);
            cap(u,h+level+.08,v);
            if(h===lookout) {
                box(metal,u,h+.087,v,.146,.174,.146);
                box(metal,u,h+.016,v,.223,.032,.223);
                for(const dx of [-.086,.086]) for(const dz of [-.086,.086])
                    box(metal,u+dx,h+.036,v+dz,.026,.015,.026);
            }
        }
        const cross=w.profileRailGeo(length+.11,.11,.084,{tile:.62,crown:.008});
        for(const y of [.39,level]) {
            const member=w.mesh(cross,oak);
            member.position.set(x+a*length/2,h+y,z+b*length/2);
            member.rotation.y=-side*Math.PI/2;
        }
        block(x+a*length/2,z+b*length/2,a*length+.11,b*length+.11,h-.19,h+level+.12);
    };
    towpath(w,rng);
    for(let i=-21;i<72;i+=6) if(abs(i)>3.9) {
        const z=i+.44;
        w.smoothBeam(oak,[25,bank-.12,z],[25,bank+.63,z],.115,.11,32,{tile:.63,seed:i});
        beam(iron,[25,bank+.58,z],[25,bank+.68,z],.128,.128,36);
        beam(iron,[25,bank+.68,z],[25,bank+.693,z],.128,.111,36);
        beam(iron,[25,bank+.145,z],[25,bank+.181,z],.119,.119,32);
        block(25,z,.22,.22,bank,bank+.71);
    }
    for(let i=0;i<12;i++) for(let j=0;j<3;j++) {
        // Stop the cross path at the first towpath slab.
        const width=i===11 ? .38 : 1;
        box(granite(),11+i+width/2,bank-.155,(j-1)*.8,width,.31,.8);
    }
    for(const x of [0,12]) {
        const start=x===0?4:2,n=(62-start)*2;
        const slope=(climb(x,62)-climb(x,start))/(62-start);
        for(let i=0;i<n;i++) {
            const z=start+.25+.5*i,y=climb(x,z);
            box(granite(),x,y-.195,z,2.49,.39,.495);
            if (i%4===0) {
                box(post,x+1.25,y+.28,z,.125,1.56,.125);
                box(metal,x+1.25,y+1.07,z,.149,.08,.15);
                if(i+4<=n) for(const h of [.5,.96])
                    beam(timber,[x+1.25,y+h,z],[x+1.25,y+2*slope+h,z+2],.056);
            }
        }
        for(let i=0;i<n/4;i++) {
            const z=start+2*i;
            block(x+1.25,z+1,.11,2,climb(x,z)-.48,climb(x,z)+1.7);
        }
        box(post,x+1.25,climb(x,62)+.36,62.25,.13,1.57,.13);
        for(const z of [8,21,37,54]) w.lantern(x-1.65,soil(x-1.65,z)-.045,z,.68);
    }
    for(let x=-1;x<14;x++) for(let i=0;i<3;i++)
        box(granite(),x,turn-.175,62.5+i,.991,.35,.993);
    box(granite(),12,bank-.175,1.6,2.5,.35,.797);
    // Roofed rest stop next to the overhanging lookout.
    // Metre-based saw cuts. Grain follows the long axis of each plank,
    // with an individual knot, dark end grain and a worn edge.
    const boards=[0xb57e54,0x986c4e,0xaa7550,0xb17f5d,0xa06b4b].map((tone,i)=>{
        const m=mat('wood',tone,1,1,'lookout');
        m.roughness=.66+.053*i;
        m.normalScale.setScalar(.51);
        m.onBeforeCompile=shader=>{
            const attrs='varying vec4 board;\n';
            shader.vertexShader=attrs+shader.vertexShader.replace('#include <uv_vertex>',`
                #include <uv_vertex>
                vec2 dims=vec2(length(instanceMatrix[2].xyz),length(instanceMatrix[0].xyz));
                vec2 offset=fract(instanceMatrix[3].xz*vec2(7.37,3.11));
                vec2 local=uv.yx*dims;
                board=vec4(min(local,dims-local),local-dims*(.19+.62*offset));
                vec2 warp=board.zw*vec2(7.,23.);
                vMapUv=local.yx*vec2(1.34,.58)+offset;
                vMapUv.x+=board.w*1.87*exp(-dot(warp,warp));
                vNormalMapUv=vMapUv;`);
            shader.fragmentShader=attrs+shader.fragmentShader.replace('#include <map_fragment>',`
                #include <map_fragment>
                float knot=length(board.zw*vec2(18.,32.));
                float grain=.54+.22*cos(16.*knot);
                diffuseColor.rgb*=mix(grain,1.,smoothstep(.22,1.43,knot));
                float lip=min(board.x,board.y);
                diffuseColor.rgb*=.56+.44*smoothstep(0.,.009,lip);`);
        };
        return m;
    });
    box(metal,-2.75,lookout-.167,1.25,11.5,.055,5.5);
    for(let i=0;i<46;i++) {
        const x=-8.5+(i+.5)*.25,cut=-.44+2.08*((i*13+i*i*3)%31)/31;
        const cuts=[-1.5,cut,cut+1.88,4];
        const tone=floor(rng()*5);
        for(let j=0;j<3;j++) {
            const a=cuts[j],b=cuts[j+1];
            box(boards[(tone+j*3)%5],x,lookout-.06,(a+b)*.5,.241,.12,b-a-.012);
            for(const z of [a+.046,b-.046]) for(const dx of [-.077,.077])
                box(metal,x+dx,lookout-.002,z,.014,.006,.014);
        }
    }
    for(const z of [-1.4,3.9]) {
        box(timber,-2.75,lookout-.29,z,11.55,.31,.26);
        for(const x of [-8.23,-5.42,-2.7,0,2.83]) {
            const h=soil(x,z)-.79;
            box(post,x,(lookout+h)/2,z,.26,lookout-h,.26);
        }
    }
    rail(-8.3,-1.38,lookout,11.14,0,.67);
    rail(2.83,-1.38,lookout,5.22,1);
    rail(-8.3,-1.38,lookout,5.22,1);
    rail(-8.3,3.84,lookout,7);
    for(const x of [-7.96,-3.9]) for(const z of [-.89,3.35]) {
        box(post,x,lookout+1.37,z,.237,2.86,.237);
        box(metal,x,lookout+.138,z,.254,.276,.254);
        box(metal,x,lookout+.034,z,.335,.068,.335);
        box(metal,x,lookout+.256,z,.27,.03,.27);
        box(timber,x,lookout+2.61,z,.54,.22,.55);
        block(x,z,.24,.24,lookout-.12,lookout+2.75);
    }
    for(const z of [-.89,3.35]) box(timber,-5.93,lookout+2.78,z,5.52,.25,.21);
    for(const x of [-7.96,-3.9]) box(timber,x,lookout+2.78,1.23,.21,.25,5.76);
    const tiles=mat('tile',0x3c4145,6,3);
    for(const side of [-1,1]) {
        box(tiles,-5.93+side*1.51,lookout+3.32,1.23,3.27,.2,6.38,0,0,-side*.34);
        for(let i=-10;i<=10;i++) box(timber,-5.93+side*1.51,lookout+3.16,1.23+i*.302,3.26,.108,.1,0,0,-side*.34);
        for(let i=0;i<8;i++) block(-5.93+side*(i+.5)*.39,1.23,.39,6.38,
            lookout+3.54-i*.14,lookout+3.98-i*.14);
    }
    box(metal,-5.93,lookout+3.92,1.23,.32,.24,6.59);

    // Tee landing. Mortised beams carry the boards, piles reach below the bed.
    const jetty=1.13, face=25.31, step=(34-face)/36;
    const cedar=mat('wood',0xffffff,1,1,'wet jetty');
    cedar.roughness=.77;
    cedar.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            vec2 phase=fract(instanceMatrix[3].xz*vec2(3.83,5.41));
            vMapUv+=phase; vNormalMapUv+=phase; vRoughnessMapUv+=phase;`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            vec3 pos=cameraPosition-vViewPosition*mat3(viewMatrix);
            float margin=max(abs(pos.z)-(pos.x<34.?1.21:4.76),pos.x-36.3);
            float rain=smoothstep(-.14,.31,margin+texture2D(roughnessMap,pos.xz*.54).r*.21);
            roughnessFactor-=rain*.23;
            diffuseColor.rgb*=1.-rain*.18;`);
    };
    w.enhanceMicroDetail(cedar,{tile:.48,normal:.21,roughness:.69,contrast:.33,range:22});
    const gangway=run(w,w.plankGeo(2.86,step-.006,.154,{bevel:.004,tile:.64}),cedar,36);
    const head=run(w,w.plankGeo(2.5,.244,.154,{bevel:.0045,tile:.64}),cedar,40);
    const bolt=run(w,w.trackGeometry(new T.CylinderGeometry(.008,.011,.005,12)),iron,152);
    for(let i=0;i<36;i++) {
        const x=face+(i+.5)*step;
        gangway(x,jetty-.077,0,planks().color.getHex(),Math.PI/2);
        for(const z of [-1.19,1.19]) bolt(x,jetty,z);
    }
    for(let i=0;i<40;i++) {
        const z=(i-19.5)*.25;
        head(35.25,jetty-.077,z,planks().color.getHex());
        for(const x of [34.23,36.31]) bolt(x,jetty,z);
    }
    const pile=mat('wood',0x653e2f,1,1,'cedar pile');
    pile.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float h=cameraPosition.y-(vViewPosition*mat3(viewMatrix)).y;
            float damp=1.-smoothstep(.04,.56,h+texture2D(roughnessMap,vMapUv).r*.12);
            diffuseColor.rgb*=1.-.43*damp;
            roughnessFactor*=1.-.52*damp;`);
    };
    function mooring(x,z,r,top) {
        w.smoothBeam(pile,[x,-8,z],[x,top,z],r,r,36,{tile:.65,seed:x+z});
        beam(iron,[x,1.385,z],[x,top-.018,z],r+.01,r+.01,36);
        beam(iron,[x,top-.018,z],[x,top+.006,z],r+.013,r-.002,36);
        beam(iron,[x,top-.027,z],[x,top-.016,z],r+.017,r+.017,36);
        block(x,z,2*r,2*r,-8,top+.01);
    }
    // Stagger the scarf joints at the piles and protect the end grain.
    for(const z of [-1.19,1.19]) {
        for(const [a,b] of [[24.725,27],[27,30],[30,33],[33,34.675]])
            w.bevelBox(b-a-.004,.30,.24,oak,{tile:.64,bevel:.006,seed:a}).position.set((a+b)/2,.824,z);
        for(const x of [27,30,33]) mooring(x,z,.148,1.50);
    }
    for(const x of [34.23,36.31]) {
        for(const [a,b] of [[-5.1,-2.24],[-2.24,2.24],[2.24,5.1]])
            w.bevelBox(.22,.30,b-a-.004,oak,{tile:.62,bevel:.006,seed:b}).position.set(x,.824,(a+b)/2);
        for(const z of [-4.76,-2.24,2.24,4.76]) mooring(x,z,.155,1.56);
        for(const z of [-5.058,5.058])
            w.bevelBox(.235,.306,.05,iron,{bevel:.004}).position.set(x,.823,z);
    }
    block((face+34)/2,0,34-face,2.86,.69,jetty);
    block(35.25,0,2.5,10,.69,jetty);
    // A riverside tea counter, with a raised veranda facing the boat.
    const tile=mat('tile',0x494448,3,7), lime=mat('plaster',0xf4dfb8);
    const noren=mat('paper',0x9e2815), bamboo=mat('wood',0xb79955);
    const paper=new T.MeshStandardMaterial({color:0xe37b26,emissive:0xff8026,roughness:.84});
    w.glow(paper,0,4.5);
    // Small bronze-capped lamps on the outer piles and along the towpath.
    function postLamp(x,y,z) {
        beam(metal,[x,y,z],[x,y+.06,z],.145,.117,16);
        beam(paper,[x,y+.06,z],[x,y+.37,z],.11,.11,16);
        beam(metal,[x,y+.37,z],[x,y+.45,z],.17,.063,16);
        for(const dx of [-.079,.079]) for(const dz of [-.079,.079])
            box(metal,x+dx,y+.215,z+dz,.019,.31,.019);
    }
    for(const z of [-4.76,4.76]) postLamp(34.23,1.565,z);
    for(const z of [-1.19,1.19]) postLamp(27,1.505,z);
    for(let i=-21;i<72;i+=12) if(abs(i)>3.9) postLamp(25,bank+.693,i+.44);
    for(const [x,y,z,power] of [[20.87,3.64,-6.5,14],[34.23,1.79,4.76,3.2]]) {
        const pool=new T.PointLight(0xffa254,0,6);
        pool.position.set(x,y,z);
        w.glow(pool,0,power);
        w.scene.add(pool);
    }
    function chochin(x,z,y) {
        beam(metal,[x,y+.36,z],[x,y+.68,z],.024);
        beam(paper,[x,y-.3,z],[x,y+.3,z],.225,.225,18);
        for(const k of [-1,1]) {
            beam(paper,[x,y+k*.3,z],[x,y+k*.39,z],.225,.14,18);
            beam(metal,[x,y+k*.39,z],[x,y+k*.46,z],.15,.15,16);
        }
        for(let i=-5;i<=5;i++) beam(timber,[x,y+i*.053,z],[x,y+i*.053+.009,z],.228,.228,18);
    }
    box(granite(),17.5,1.21,-6.5,6.4,1,9);
    box(lime,16.4,3.07,-6.5,4.1,2.8,8.6);
    block(16.4,-6.5,4.2,8.6,0,4.62);
    for(let j=0;j<36;j++) box(planks(),19.6,1.77,-10.875+j*.25,2.4,.13,.246);
    for(let j=0;j<4;j++) {
        box(granite(),20.95+j*.39,1.57-j*.157,-6.5,.399,.22,3.2);
    }
    for(let i=-2;i<=2;i++) {
        const z=-6.5+i*2.1;
        for(const x of [14.36,18.53,20.58]) {
            box(post,x,3.1,z,.19,3.24,.19);
            block(x,z,.2,.2,1.6,4.72);
        }
        if(i%2===0) chochin(20.87,z,3.64);
    }
    for(let j=-20;j<=20;j++) {
        const z=-6.5+j*.202;
        box(timber,18.53,3.04,z,.085,2.56,.042);
        if(!(j%2)) box(noren,20.53,3.96,z,.055,.61,.38);
    }
    for(const y of [1.94,2.56,3.44,4.17,4.48]) box(timber,18.53,y,-6.5,.2,.12,8.75);
    box(post,20.63,4.32,-6.5,.28,.2,9.4);
    for(const side of [-1,1]) {
        const x=17.55+side*2.07;
        box(tile,x,5.21,-6.5,4.44,.22,10.37,0,0,-side*.335);
        for(let j=-17;j<=17;j++) box(timber,x,5.04,-6.5+j*.29,4.42,.115,.107,0,0,-side*.335);
    }
    box(metal,17.55,5.98,-6.5,.39,.32,10.62);
    block(17.55,-6.5,8.4,10.37,4.29,6.14);
    for(const z of [-16,6]) {
        for(let j=-19;j<=19;j++) beam(bamboo,[21.86,.64,z+j*.177],[21.86,2.13+.055*sin(j),z+j*.177],.065);
        for(const h of [1.51,1.93]) beam(post,[21.94,h,z-3.5],[21.94,h,z+3.5],.05);
        block(21.86,z,.18,7,.7,2.19);
    }
    for(const z of [-4.76,4.76]) mooringLine(w,z);
    const overWater=(x,z)=>x>=face && x<=36.5 && abs(z)<=(x<34?1.43:5);
    const indoors=(x,y,z)=>x>=-9 && x<=-2.8 && abs(z-1.23)<3.1 && y<lookout+3.6;
    const ground=(x,z)=>{
        if(overWater(x,z)) return jetty;
        if(abs(z+6.5)<4.5 && x>=14.3 && x<=20.8) return 1.835;
        if(abs(z+6.5)<1.6 && x>20.8 && x<22.32) return 1.68-.157*floor((x-20.8)/.39);
        if(x>=-8.5 && x<=3 && z>=-1.5 && z<=4) return lookout;
        if(x>=22.38 && x<=25.33 && z>=-22 && z<=72) return bank;
        if(x>=11 && x<=23 && abs(z)<=1.2) return bank;
        if(x>=-1.5 && x<=13.5 && z>=62 && z<=65) return turn;
        if(abs(x)<=1.24 && z>=4 && z<=62) return climb(0,z);
        if(abs(x-12)<=1.24 && z>=1 && z<=62) return climb(12,z);
        return max(0,soil(x,z));
    };
    const walkable=(x,z)=>ground(x,z)>.13;
    return {ground,walkable,indoors};
}

// Weld before disturbing the profile. Every shared vertex, including those
// along the original icosahedron edges, participates in the final normals.
function riverStone(w,id,detail) {
    const ico=new T.IcosahedronGeometry(1,detail);
    const p=ico.attributes.position,points=[],indices=[],cavities=[],lookup=new Map();
    const phase=id*2.39996;
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const key=[x,y,z].map(v=>Math.round(v*1e5)).join(',');
        if(!lookup.has(key)) {
            lookup.set(key,points.length/3);
            const seam=sin(8*x+5*y-2*z+phase);
            const ridge=.072*cos(4*x+7*z+phase)+.038*sin(13*x-7*y+11*z-phase);
            const breakage=.083*max(0,.7-abs(seam));
            const r=.965+ridge+.054*seam-breakage;
            const flatten=.21+.093*cos(phase);
            points.push(x*r+.143*y*cos(phase),r*(y-flatten*y**3),z*r-.165*x*sin(phase));
            cavities.push(max(0,breakage*8-ridge*2));
        }
        indices.push(lookup.get(key));
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('cavity',new T.Float32BufferAttribute(cavities,1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return w.reprojectMetricUV(geo,{scaleU:1.5,scaleV:1.5});
}

function mossGranite(w) {
    const mat=w.mat('stone',0x918e88,1,1,'hozu talus');
    const turf=w.texture('moss',1,1,true),fronds=w.texture('moss-n');
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{turf:{value:turf},fronds:{value:fronds},feldspar:{value:w.minerals}});
        const attr='varying vec4 bankPoint; varying float shelter;\n';
        shader.vertexShader=attr+'attribute float cavity;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            bankPoint=modelMatrix*instanceMatrix*vec4(position,1.);
            shelter=cavity;`);
        shader.fragmentShader=attr+'uniform sampler2D turf,fronds,feldspar;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec3 rock=bankPoint.xyz*1.18;
                vec3 nWorld=normalize(vNormal*mat3(viewMatrix));
                vec3 weight=nWorld*nWorld;
                weight*=weight;
                weight/=max(.001,dot(weight,vec3(1.)));
                vec3 mineral=texture2D(map,rock.yz).rgb*weight.x
                    +texture2D(map,rock.zx).rgb*weight.y+texture2D(map,rock.xy).rgb*weight.z;
                float quartz=texture2D(feldspar,vMapUv*.65).r-.5;
                vec2 matUV=rock.xz+vec2(.32,-.27)*rock.y;
                vec3 moss=texture2D(turf,matUV).rgb;
                float lush=texture2D(turf,matUV*.31).g;
                float dry=smoothstep(.03,.46,bankPoint.y+.12*(lush-.5));
                float cap=smoothstep(.52,1.18,nWorld.y+.24*shelter+.38*moss.g+.23*lush)*dry;
                vec3 stone=diffuseColor.rgb*mineral*(1.+.85*quartz);
                diffuseColor.rgb=mix(stone,moss*vec3(.157,.235,.068),cap*.85)
                    *(.56+.44*dry)*(1.-.32*shelter);`)
            .replace('#include <normal_fragment_maps>',`
                vec2 sx=texture2D(normalMap,rock.yz).rg*2.-1.;
                vec2 sy=texture2D(normalMap,rock.zx).rg*2.-1.;
                vec2 sz=texture2D(normalMap,rock.xy).rg*2.-1.;
                vec2 fibre=texture2D(fronds,matUV).rg*2.-1.;
                vec3 slope=weight.x*vec3(0.,sx)+weight.y*vec3(sy.y,0.,sy.x)+weight.z*vec3(sz,0.);
                slope=mix(slope,vec3(fibre.x,0.,fibre.y),.74*cap);
                normal=normalize(normal+mat3(viewMatrix)*(slope-nWorld*dot(slope,nWorld))*.81);
                roughnessFactor=clamp(mix(.32,roughnessFactor,dry)+.1*cap-.09*quartz,.24,1.);`);
    };
    return w.enhanceMicroDetail(mat,{tile:.56,normal:.24,contrast:.36,range:16});
}

// Below the narrows the valley widens into an inhabited alluvial fan.
function valleyTown(w) {
    const {box,block,mat,rng}=w;
    const slate=mat('tile',0x474553,4,2), oak=mat('wood',0x654336);
    const plaster=mat('plaster',0xcdba9e), stone=w.bankStone(0x83918b);
    const window=new T.MeshLambertMaterial({color:0x55332a,emissive:0xffb761});
    w.glow(window,0,1.67);
    w.inTown=(x,z)=>z>215 && z<426 && abs(x-course(z))<course(z,2)+102;
    for(let z=227;z<419;z+=13) for(let x=-150;x<245;x+=12) {
        const d=abs(x-course(z))-course(z,2);
        if(d<15 || d>93 || abs(z-321)<11 || rng()<.29) continue;
        const y=w.soil(x,z),levels=rng()<.39?2:3,a=6.86+2.46*rng();
        const h=levels*2.68+.26+.37*sin(7*x+z);
        const wall=rng()<.32?plaster:oak;
        const beams=mat('wood',0x402923,.46,2);
        const clay=mat('tile',0x353237,5,1.73);
        const roof=cos(x-z)>.07?slate:clay;
        const paper=mat('plaster',0xae9274);
        const depth=6.7+1.14*cos(x*3+z);
        box(stone,x,y-.58,z,a+.42,1.91,depth+.42);
        box(wall,x,y+h*.5,z,a,h,depth);
        block(x,z,a,depth,y-1.5,y+h+1.6);
        // Stacked verge boards under both gables, ridge cap and finials.
        const half=depth*.5+.93, rise=half*.41;
        for(let j=0;j<5;j++)
            box(beams,x,y+h+(j+.45)*rise/5,z,a,rise*.21,depth*(1-j*.197));
        box(roof,x,y+h+rise+.17,z,a+1.74,.33,.44);
        for(const side of [-1,1]) {
            box(roof,x,y+h+rise*.5,z+side*half*.5,a+1.5,.26,half*1.091,side*.389);
            box(roof,x+side*(a*.5+.71),y+h+rise+.31,z,.31,.51,.53);
            box(beams,x,y+h-.09,z+side*(half-.08),a+1.54,.19,.19);
            for(const front of [true,false]) {
                const width=front?a:depth;
                const face=(m,u,v,out,l,b,t)=>box(m,
                    x+(front?u:side*(a*.5+out)),y+v,z+(front?side*(depth*.5+out):u),
                    front?l:t,b,front?t:l);
                for(let k=-1;k<=1;k++)
                    face(beams,k*(width-.23)*.5,h*.5,.06,.21,h,.22);
                for(let level=0;level<levels;level++) {
                    const base=.21+2.68*level;
                    face(beams,0,base+.41,.12,width,.26,.3);
                    face(beams,0,base+2.35,.12,width,.21,.27);
                    for(const bay of [-1,1]) {
                        const mid=bay*width*.241;
                        face(sin(x+z*bay+level*3)>.38?window:paper,mid,base+1.42,.05,width*.41,1.51,.13);
                        const bars=front && d<54?3:1;
                        for(let k=-bars;k<=bars;k++)
                            face(beams,mid+k*width*.205/bars,base+1.42,.148,.121,1.65,.14);
                    }
                    if(level===0 || front && level===1 && levels===3)
                        face(roof,0,base+2.54,.38,width+.55,.19,1.17);
                }
            }
        }
        if(d<68 && sin(x*5+z)>.02)
            w.tree('maple',x-4.9,w.soil(x-4.9,z-4.6)-.31,z-4.6,
                5+2.3*cos(x+z)**2,x%3?0xbf4516:0xd19a28,0);
    }
    // A continuous towpath follows each meander, with coping on the river side.
    const lamp=new T.MeshLambertMaterial({color:0xffac4c,emissive:0xff8d32});
    w.glow(lamp,0,2.81);
    for(const side of [-1,1]) for(let z=216;z<422;z+=3) {
        const shore=q=>course(q)+side*(course(q,2)+4.8);
        const x=shore(z),dx=shore(z+1.5)-shore(z-1.5);
        const yaw=Math.atan2(dx,3),len=Math.hypot(dx,3);
        const y=w.soil(x,z);
        box(stone,x,y-1.61,z,1.29,3.39,len+.16,0,yaw);
        box(w.paver(0xbbaa95),x+side*1.51,y+.059,z,3.29,.24,len+.19,0,yaw);
        box(stone,x-side*.31,y+.287,z,.64,.29,len+.21,0,yaw);
        if(z%12===0) {
            box(oak,x,y+1.23,z,.19,2.23,.19);
            box(lamp,x,y+2.37,z,.49,.69,.49);
            box(slate,x,y+2.81,z,.81,.19,.81);
        }
        if(z%9===0 && abs(z-321)>8) {
            const u=x+side*4.3;
            w.tree('maple',u,w.soil(u,z)-.36,z,5.1+2.8*sin(z)**2,
                z%18?0xe2891b:0xb0370f,0);
        }
    }
    const x=course(321);
    for(let i=-7;i<=7;i++) {
        const u=x+i*6;
        box(stone,u,.75,321,.78,7,5.6);
        box(oak,u,3.74,321,6.01,.56,6.4);
        for(const side of [-1,1]) {
            box(oak,u,5,321+3*side,6.01,.17,.18);
            for(let j=-1;j<=1;j++) box(oak,u+j*2,4.42,321+3*side,.16,1.31,.16);
        }
    }
    block(x,321,90,6.4,3.46,5.08);
    // Rounded, mossy granite along the shaded side of the towpath.
    const stonework=mossGranite(w);
    const variants=Array.from({length:10},(_,id)=>riverStone(w,id,w.ultra?7:4));
    const rings=variants.map(geo=>new T.InstancedMesh(geo,stonework,158));
    const low=variants.map((_,id)=>riverStone(w,id,2));
    const outer=Array.from({length:3},(_,i)=>new T.InstancedMesh(riverStone(w,i+10,2),stonework,525));
    const o=new T.Object3D();
    for(const rocks of [...rings,...outer]) {
        rocks.count=0;
        rocks.receiveShadow=rocks.castShadow=true;
        w.scene.add(rocks);
    }
    // The same prototypes extend onto the shallow shelf on the opposite bank.
    w.chert={stonework,variants,rings,low};
    for(let i=0;i<1490;i++) {
        const shore=i<270;
        const x=shore?26.1+1.8*rng():i<830?15.5+5.4*rng():3+6*rng();
        const z=-19+86*rng();
        if(abs(z)<(shore?6:2.4) || z<0 && z>-14 || shore && i%3===1) continue;
        const rocks=x>=15 && z>=-16 && z<34 ? rings[i%10] : outer[i%3];
        const r=shore?.24+.85*rng():.33+.81*rng();
        const depth=shore?-.19:w.soil(x,z)-.49*r;
        o.position.set(x,depth,z);
        o.rotation.set(rng()*.5,rng()*6,rng()*.45);
        o.scale.set(r*1.11,(shore?.57:1.09)*r+.61*r*rng(),r*1.23);
        o.updateMatrix();
        rocks.setMatrixAt(rocks.count++,o.matrix);
    }
    for(let i=0;i<80;i++) {
        const rocks=outer[i%3];
        const x=-8.84-3.7*sin(i*51)**2,z=-4+i*.156;
        const size=.14+.52*cos(i*78)**4;
        o.position.set(x,w.soil(x,z)-.17*size,z);
        o.rotation.set(.37*sin(i),i*2.4,.36);
        o.scale.set(size,.76*size,1.42*size);
        o.updateMatrix();
        rocks.setMatrixAt(rocks.count++,o.matrix);
    }
}

function undergrowth(w) {
    const {rng,soil}=w;
    const {geo,material}=fern(w);
    material.map.anisotropy=w.anisotropy;
    material.alphaToCoverage=w.ultra;
    material.alphaTest=.28;
    const group=new T.InstancedMesh(geo,material,2700);
    const obj=new T.Object3D();
    let n=0;
    for(let i=0;i<346;i++) {
        const x=[-2.17,2.17,10,14.14,21.44][i%5]+rng()-.5,z=6+55*rng(),y=soil(x,z);
        if(y<.22 || y>climb(x,z)+2) continue;
        for(let j=0;j<5;j++) {
            obj.position.set(x,y-.055,z);
            obj.rotation.set(.25*rng(),j*2.4+rng(),rng()*.32-.16);
            obj.scale.setScalar(.44+rng()*.48);
            obj.updateMatrix();
            group.setMatrixAt(n++,obj.matrix);
        }
    }
    for(let i=0;i<160;i++) {
        const x=-8.59-3.02*sin(i*19)**2,z=-4.1+i*.078;
        obj.position.set(x,soil(x,z)-.09,z);
        for(let j=0;j<6;j++) {
            obj.rotation.set(.18*sin(j+i),j*2.4+i,.31*cos(i-j));
            obj.scale.setScalar(.32+.63*cos(71*i+j)**2);
            obj.updateMatrix();
            group.setMatrixAt(n++,obj.matrix);
        }
    }
    group.count=n;
    group.receiveShadow=true;
    w.scene.add(group);
    group.computeBoundingSphere();
    return group;
}


// Read the decoded, quantized vertices back into the same rows as the
// survey. Collision queries interpolate on the actual triangle diagonal.
function ravine(w,bank,approach) {
    const geo=bank.geometry;
    bank.updateWorldMatrix(true,false);
    const p=geo.attributes.position;
    const rows=new Map(),v=new T.Vector3();
    const points=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(bank.matrixWorld);
        const d=-v.z;
        if(!rows.has(d)) rows.set(d,[]);
        rows.get(d).push(v.clone());
        v.toArray(points,3*i);
    }
    const ds=[...rows.keys()].sort((a,b)=>a-b);
    const grid=ds.map(d=>rows.get(d).sort((a,b)=>a.x-b.x));
    if(!grid.every(row=>row.length===grid[0].length)) throw Error('Incomplete bank cross-section');
    // Keep the landing and trail outside the original camera frustum.
    // Blend to the first mapped gravel shelf before the first tree at 51m.
    const shift=d=>38*(1-smoothstep(d,25,51));
    for(let i=0;i<p.count;i++){
        const j=i*3,d=-points[j+2];
        if(d>=51) continue;
        points[j]+=shift(d);
        points[j+1]=lerp(approach(points[j],-25),points[j+1],smoothstep(d,25,51));
        if(d===ds[0]) points[j+2]=-25;
    }
    for(let i=0;i<ds.length && ds[i]<51;i++) for(const q of grid[i]) {
        q.x+=shift(ds[i]);
        q.y=lerp(approach(q.x,-25),q.y,smoothstep(ds[i],25,51));
    }
    // Join both differently sampled edge polylines with a vertical skirt.
    const edgePoints=[],idx=[];
    const row=grid[0];
    for(let i=1;i<row.length;i++) {
        const a=row[i-1],b=row[i],n=Math.ceil((b.x-a.x)*5);
        for(let k=0;k<n;k++) {
            const x=lerp(a.x,b.x,k/n),h=lerp(a.y,b.y,k/n),j=edgePoints.length/3;
            edgePoints.push(x,min(h,approach(x,-25))-.4,-25,x,max(h,approach(x,-25))+.4,-25);
            if(j) idx.push(j-2,j-1,j,j-1,j,j+1);
        }
    }
    const strip=new T.BufferGeometry();
    strip.setAttribute('position',new T.Float32BufferAttribute(edgePoints,3));
    strip.setIndex(idx);
    w.mesh(strip,new T.MeshBasicMaterial({color:0x51432e,side:T.DoubleSide}),false,false);
    geo.setAttribute('position',new T.BufferAttribute(points,3));
    geo.deleteAttribute('normal');
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    bank.position.setScalar(0);
    bank.scale.setScalar(1);
    // Plant to the surveyed rim. Extrapolation off the last rock
    // triangle produces entire floating ridges in a high oblique view.
    const edge=(a,b,k,t)=>lerp(a[k].x,b[k].x,t);
    return (x,z)=>{
        if(z>=-25) return approach(x,z);
        const j=interval(ds,-z),a=grid[j],b=grid[j+1];
        const t=clamp((-z-ds[j])/(ds[j+1]-ds[j]),0,1);
        let l=0,h=a.length-1;
        while(h-l>1) {
            const m=(l+h)>>1;
            if(edge(a,b,m,t)<=x) l=m;
            else h=m;
        }
        if(x<edge(a,b,0,t) || x>edge(a,b,a.length-1,t)) return -8;
        const start=edge(a,b,l,t),split=lerp(a[h].x,b[l].x,t);
        if(x<=split) return lerp(a[l].y,b[l].y,t)+(x-start)*(a[h].y-a[l].y)/(a[h].x-a[l].x);
        return lerp(a[h].y,b[h].y,t)+(x-edge(a,b,h,t))*(b[h].y-b[l].y)/(b[h].x-b[l].x);
    };
}


// Continue the exported scree prototypes over the transition to the pier.
// Sample the merged relief, so the new stones sit on the same collision bed.
function landingRocks(w,root,own) {
    const m=new T.Matrix4(),color=new T.Color(),scale=new T.Vector3();
    for(const source of [...root.children]) {
        if(!source.isInstancedMesh || source.userData.level!==1) continue;
        const {variants,stonework,rings}=w.chert;
        const id=Number(source.name.slice(-3,-2));
        const batch=new T.InstancedMesh(source.geometry,source.material,340);
        const near=new T.InstancedMesh(variants[id],stonework,340);
        near.castShadow=near.receiveShadow=true;
        own(batch);
        own(near);
        near.count=batch.count=0;
        let n=0;
        for(let i=0;i<750 && n<340;i++) {
            const z=i%2 ? 78-w.rng()*136 : -25-32*w.rng();
            const center=z>-25 ? course(z) : 6+38*(1-smoothstep(-z,25,51));
            const side=z<-27 && w.rng()<.5 ? -1 : 1;
            const x=center+side*(z>=-25 ? 14+w.rng()*13 : 9+w.rng()*33);
            const y=w.soil(x,z);
            if(y<-.54 || y>5.8 || (x<26 && z>-24)) continue;
            source.getMatrixAt(i%source.count,m);
            m.scale(scale.setScalar(.81+2.23*w.rng()**2));
            m.setPosition(x,y-.05,z);
            // This cloud extends for 136 metres along the far shore. Only
            // enlarged stones facing the boat show a silhouette at this range.
            const close=Math.hypot(x-43.2,z-10.7)<23 && m.getMaxScaleOnAxis()>.52;
            const layer=close?near:batch;
            layer.setMatrixAt(layer.count,m);
            layer.setColorAt(layer.count++,color.setScalar(.34+.81*w.rng()));
            n++;
        }
        batch.userData.level=1;
        near.userData.level=1;
        if(near.count) {
            near.userData.variant=id;
            rings.push(near);
        }
        if(batch.count) root.add(batch);
        if(near.count) root.add(near);
    }
}

// Meshopt split every triangle of the original 7 mm fillet. Restore smooth
// transitions across matching positions without welding the hard chines or
// joining adjacent pieces of timber. Area weights keep broad faces flat.
function yakataFinish(w,vessel) {
    const geo=vessel.geometry,{position:p,normal,uv,color}=geo.attributes;
    const bins=new Map(),weights=new Float32Array(p.count);
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
    const ids=geo.index.array;
    for(let i=0;i<ids.length;i+=3) {
        a.fromBufferAttribute(p,ids[i]);
        b.fromBufferAttribute(p,ids[i+1]);
        c.fromBufferAttribute(p,ids[i+2]);
        const area=b.sub(a).cross(c.sub(a)).length();
        for(let j=0;j<3;j++) weights[ids[i+j]]+=area;
    }
    const chart=new T.BufferAttribute(new Float32Array(2*p.count),2);
    const finish=new T.BufferAttribute(new Float32Array(p.count),1);
    for(let i=0;i<p.count;i++) {
        a.fromBufferAttribute(p,i);
        const key=[a.x,a.y,a.z].join(',');
        if(!bins.has(key)) bins.set(key,[]);
        bins.get(key).push(i);
        a.multiply(vessel.scale).add(vessel.position);
        // The original KHR_texture_transform repeats twelve times. Keep
        // the loft's unwrapped perimeter but run fibres along the keel.
        const u=uv.getX(i)-.5,v=uv.getY(i)-.5;
        const seat=color.getY(i)<.17 && a.y>.35 && a.y<.43 && abs(a.x)<.8;
        const roof=color.getZ(i)>.9;
        const across=seat || (a.y>1.9 && abs(a.z)>3.67 && color.getX(i)>.9);
        const s=roof?2.20:seat?2.63:2.31;
        chart.setXY(i,.5+(across?u:v)*s,.5+(across?v:u)*2.86);
        finish.setX(i,seat?.64:roof?1.28:1);
    }
    const smooth=new T.BufferAttribute(new Float32Array(3*p.count),3);
    for(const group of bins.values()) for(const i of group) {
        a.fromBufferAttribute(normal,i).normalize();
        b.setScalar(0);
        for(const j of group) {
            c.fromBufferAttribute(normal,j).normalize();
            if(a.dot(c)>.58) b.addScaledVector(c,Math.sqrt(weights[j]));
        }
        if(!b.lengthSq()) b.copy(a);
        b.normalize();
        smooth.setXYZ(i,b.x,b.y,b.z);
    }
    geo.setAttribute('normal',smooth);
    geo.setAttribute('uv',chart);
    geo.setAttribute('finish',finish);
    const m=vessel.material;
    m.normalScale.setScalar(1.19);
    m.onBeforeCompile=shader=>{
        // Local coordinates follow the cloned hull as it pitches and turns.
        Object.assign(shader.uniforms,{lamps:w.lampMix,hullScale:{value:vessel.scale},hullOrigin:{value:vessel.position}});
        const attr='varying float grainFinish,spill;\n';
        shader.vertexShader=attr+'attribute float finish; uniform vec3 hullScale,hullOrigin;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            grainFinish=finish;
            vec3 local=position*hullScale+hullOrigin;
            vec3 offset=local-vec3(.63*sign(local.z),1.61,3.71*sign(local.z));
            spill=(1.-smoothstep(1.96,2.21,local.y))/(.27+dot(offset,offset));`);
        shader.fragmentShader=attr+'uniform float lamps;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float y=cameraPosition.y-(vViewPosition*mat3(viewMatrix)).y;
            float dry=smoothstep(.04,.47,y);
            roughnessFactor=clamp(roughnessFactor*grainFinish*mix(.58,1.,dry),.24,.91);
            diffuseColor.rgb*=.74+.26*dry;
            totalEmissiveRadiance+=lamps*spill*diffuseColor.rgb*vec3(1.38,.49,.104);`);
    };
    w.enhanceMicroDetail(m,{tile:.42,normal:.16,roughness:.71,contrast:.27,range:20});
}

function boatJoinery(w) {
    const rig=new T.Group();
    const cedar=w.mat('wood',0xa76741),oak=w.mat('wood',0x432a20),brass=w.mat('tile',0x947044);
    brass.metalness=.61;
    // Trace the 49 original stations, not the quantized triangle edges.
    const beam=z=>1.195-.876*(abs(z)/5.9)**3.6;
    const rise=z=>.604+.59*(abs(z)/5.9)**4;
    for(const side of [-1,1]) {
        const path=Array.from({length:49},(_,i)=>{
            const z=-5.45+i*11.35/48;
            return new T.Vector3(side*(beam(z)+.044),rise(z)+.063,z);
        });
        const line=new T.CatmullRomCurve3(path);
        const lip=new T.TubeGeometry(line,114,.018,12,false);
        const uv=lip.attributes.uv,length=line.getLength();
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i)*.21,uv.getX(i)*length/.57);
        rig.add(w.mesh(lip,oak));
        // Oars stowed on cleats just outboard of the two rows of stanchions.
        const x=side*.966;
        for(const z of [-1.6,1.6]) {
            const pin=w.bevelBox(.21,.052,.068,oak,{bevel:.009,tile:.59});
            pin.position.set(side*.937,.882,z);
            rig.add(pin);
            rig.add(w.smoothBeam(brass,[x,.916,z-.025],[x,.916,z+.025],.043,.043,24));
        }
        rig.add(w.smoothBeam(cedar,[x,.93,-2.1],[x,.93,1.77],.031,.023,24,{tile:.56}));
        rig.add(w.smoothBeam(oak,[x,.93,1.7],[x,.93,2.04],.032,.029,24,{tile:.56}));
        const blade=w.bevelBox(.045,.165,.76,cedar,{bevel:.017,tile:.59,segments:4});
        const p=blade.geometry.attributes.position;
        for(let i=0;i<p.count;i++) {
            const t=smoothstep(p.getZ(i),-.36,.38);
            p.setY(i,p.getY(i)*(1-.69*t));
        }
        blade.position.set(x,.93,-2.43);
        blade.rotation.z=side*.37;
        rig.add(blade);
    }
    // Suspended from both fascias, shared by the moored and moving boats.
    const paper=new T.MeshLambertMaterial({color:0xefad61,emissive:0xff9f3f});
    w.glow(paper,0,6);
    const lantern=new T.Group();
    lantern.add(w.mesh(new T.CylinderGeometry(.152,.152,.396,20),paper,false));
    for(const k of [-1,1])
        lantern.add(w.smoothBeam(brass,[0,k*.194,0],[0,k*.24,0],.16,.127,20));
    lantern.add(w.smoothBeam(oak,[0,.24,0],[0,.365,0],.019));
    lantern.position.set(.63,1.61,3.71);
    const aft=lantern.clone();
    aft.position.set(-.63,1.61,-3.71);
    rig.add(lantern,aft);
    for(const z of [-5.45,5.9]) {
        const rail=w.mesh(w.profileRailGeo(beam(z)*2+.09,.117,.079,{tile:.59}),oak);
        rail.position.set(0,rise(z)+.036,z+Math.sign(z)*.043);
        rig.add(rail);
    }
    return rig;
}

function loadGorge(w,launch,tied,rocks) {
    const rig=boatJoinery(w);
    launch.add(rig);
    const loaded=loadGlb(sceneAssetUrl('10_arashiyama','hozu.glb'),w,{
        requiredMaps:['map','normalMap','roughnessMap'],
        prepare(root,own) {
            const bank=root.getObjectByName('Ravine');
            w.soil=ravine(w,bank,w.soil);
            // Use the canopy's distance law on the exposed ground beneath
            // it. The stock exponential fog leaves dark holes at ridge level.
            bank.material.onBeforeCompile=shader=>{
                shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
                    float d=length(vViewPosition);
                    float veil=1.-exp(-max(d-110.,0.)*.0016);
                    float mist=mix(veil*mix(.21,.79,smoothstep(125.,525.,d)),
                        1.-exp(-d*d*.00000082),smoothstep(310.,650.,d));
                    gl_FragColor.rgb=gl_FragColor.rgb*(1.-veil)+fogColor*mist;
                `);
            };
            const vessel=root.getObjectByName('Yakata');
            vessel.castShadow=true;
            vessel.receiveShadow=true;
            vessel.material.side=T.DoubleSide;
            vessel.material.color.setRGB(1.4,1.51,1.66);
            yakataFinish(w,vessel);
            launch.add(vessel);
            tied.add(vessel.clone(),rig.clone());
            registerGlbColliders(tied,w,{cellSize:.45});
            const color=new T.Color(),m=new T.Matrix4();
            for(const o of root.children) if(o.isInstancedMesh) {
                o.userData.level=Number(o.name.slice(-1));
                for(let i=0;i<o.count;i++) {
                    o.getMatrixAt(i,m);
                    const [x,y]=m.elements.slice(12,14);
                    const wet=smoothstep(y,-.16,.49);
                    const key=(.25+1.53*w.rng())*(x<0?.56:1.42)*(.39+.61*wet);
                    o.setColorAt(i,color.setRGB(key,key*.97,key*.94));
                }
                o.computeBoundingBox();
                rocks.push(o);
            }
            landingRocks(w,root,own);
            for(const o of root.children) if(o.isInstancedMesh && !o.boundingBox) {
                o.computeBoundingBox();
                rocks.push(o);
            }
            registerGlbColliders(root,w,{filter:o=>o.isInstancedMesh && o.userData.level>0,
                minSpan:.62,footprint:.79});
            return [root];
        }
    });
    w.load(loaded);
    autumn(w,rocks,loaded);
}

// A second copy of the same hull is tied at the walkable landing.
function river(w,rocks) {
    const launch=new T.Group(),tied=new T.Group();
    launch.name='riverboat';
    tied.name='moored';
    launch.scale.setScalar(.91);
    tied.scale.setScalar(.91);
    tied.position.set(38.12,0,0);
    w.scene.add(launch,tied);
    loadGorge(w,launch,tied,rocks);
    // The parent supplies the mirror frustum and hides all strips in the
    // reflection pass. Draw only the instanced water patches.
    const plane=new T.PlaneGeometry(390,2300).rotateX(-Math.PI/2);
    const surface=w.mirror(plane,0,0,0,true);
    // Match the full HD film gate. The shared mirror clips its viewport to
    // the actual target and reuses frames only at its default small size.
    const target=surface.material.uniforms.reflection.value.renderTarget;
    const resize=target.setSize.bind(target);
    target.setSize=(width,height)=>{
        const scale=1920/Math.max(width,height);
        resize(Math.round(width*scale),Math.round(height*scale));
    };
    surface.userData.surface='hozu';
    const mat=surface.material,wake=new T.Vector4();
    mat.transparent=false;
    plane.setDrawRange(0,0);
    const patches=new T.InstancedMesh(new T.PlaneGeometry(390,100,16,8).rotateX(-Math.PI/2),mat,23);
    const m=new T.Matrix4();
    for(let j=0;j<23;j++) patches.setMatrixAt(j,m.makeTranslation(0,0,(j-11)*100));
    surface.add(patches);
    mat.vertexShader=mat.vertexShader.replace('worldPos = p.xyz;',`
            #ifdef USE_INSTANCING
                p=instanceMatrix*p;
            #endif
            worldPos=p.xyz;`);
    Object.assign(mat.uniforms,{sunDir:w.sunDir,sunColor:w.sunColor,
        haze:w.sky.horizon,wake:{value:wake},speed:{value:1},night:w.hozuNight,
        dusk:w.duskMix,lamps:w.lampMix});
    mat.fragmentShader=`
        uniform sampler2D reflection,surface;
        uniform vec3 sunDir,sunColor,haze;
        uniform vec4 wake;
        uniform float time,speed,night,dusk,lamps;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 p=worldPos.xz;
            vec3 V=cameraPosition-worldPos;
            float d=length(V);
            V/=d;
            vec2 tide=p*.006+vec2(.001,-.002)*time;
            vec2 curl=vec2(texture2D(surface,tide).r,texture2D(surface,tide.yx+.317).r)-.5;
            vec2 field=p+curl*1.06;
            field+=vec2(sin(p.y*.83+p.x*.19),cos(.77*p.x+.21*p.y))*.19;
            float a=texture2D(surface,field*vec2(.46,1.17)-vec2(.008,.044)*time,-.8).r-.5;
            float b=texture2D(surface,mat2(.83,.56,-.56,.83)*field*vec2(.48,.97)+vec2(.014,.076)*time,-.7).r-.5;
            float c=texture2D(surface,field*vec2(.038,.062)+vec2(.004,.01)*time,-.7).r-.5;
            vec2 rel=p-wake.xy;
            float aft=dot(rel,wake.zw);
            float side=abs(dot(rel,vec2(-wake.w,wake.z))+.52*c);
            float keel=side-(1.06+.26*aft);
            float pulse=speed*exp(-abs(keel)*1.52)*smoothstep(-4.,1.,aft)*(1.-smoothstep(3.,17.,aft));
            float core=speed*(1.-smoothstep(.22,1.6+.09*max(aft,0.),side))*smoothstep(2.,5.,aft)*(1.-smoothstep(5.,16.,aft));
            float crest=pulse*sin(keel*8.6-.51*time);
            vec3 N=normalize(vec3((a-b)*.117+.026*curl.x,1.,.23*a+.14*b+.044*c+.067*crest));
            vec2 uv=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec3 ray=reflect(-V,N);
            vec2 bend=(mat3(viewMatrix)*(ray-vec3(-V.x,V.y,-V.z))).xy;
            vec3 reflected=texture2D(reflection,clamp(uv+bend*.115,.001,.999)).rgb;
            float grazing=pow(1.-clamp(dot(N,V),0.,1.),3.);
            float sun=max(0.,dot(ray,sunDir));
            // Let the warm cores in the live planar reflection survive the
            // exposure change. Only the diffuse river and foam lose daylight.
            float peak=max(max(reflected.r,reflected.g),reflected.b);
            float practical=lamps*smoothstep(.82,2.4,reflected.r-reflected.b);
            reflected/=1.+mix(.62,.13,practical)*peak;
            float deep=smoothstep(.2,1.,night);
            vec3 body=mix(vec3(.016,.216,.164),vec3(.138,.114,.067),dusk);
            body=mix(body,vec3(.009,.025,.064),deep)*(.88+.36*curl.x+.23*c);
            float shade=mix(.39,1.,smoothstep(-12.,-3.,p.x-.09*p.y-13.+c*3.));
            shade=mix(1.,shade,smoothstep(70.,140.,-p.y));
            body*=shade*mix(vec3(1.),sunColor,.32);
            vec3 filterTint=mix(vec3(.71,.83,.79),vec3(1.,.84,.65),dusk);
            filterTint=mix(filterTint,vec3(.69,.78,1.),deep);
            vec3 water=mix(body,reflected*filterTint,.065+.49*grazing+.26*practical);
            float silver=pow(smoothstep(.85,1.,dot(ray,normalize(vec3(-.118,.526,-.842)))),6.);
            water+=sunColor*(.08*pow(sun,49.)+2.1*pow(sun,1300.))*(1.-.86*deep);
            float fleck=smoothstep(.12,.33,a+.67*b+.21*c);
            vec3 sheen=mix(vec3(.25,.29,.33),sunColor*.43,dusk);
            sheen=mix(sheen,vec3(.028,.061,.122),deep);
            water+=sheen*silver*(.46+1.08*a+.62*b+2.8*fleck);
            water+=sunColor*fleck*shade*(.09+.46*pow(sun,18.))*(1.-.89*deep);
            water+=sheen*(pulse*.57+core*1.36)*max(0.,.32+.77*a+.39*crest);
            water*=clamp(1.+.47*a+.59*b+.28*c+.25*crest,.56,1.55);
            water*=1.-.71*smoothstep(-5.6,-4.,aft)*(1.-smoothstep(3.,5.,aft))*(1.-smoothstep(.95,1.69,side));
            vec2 shadow=rel-vec2(1.2,-.58);
            float along=dot(shadow,wake.zw),across=dot(shadow,vec2(-wake.w,wake.z));
            water*=1.-.53*(1.-smoothstep(2.9,3.6,abs(along)))*(1.-smoothstep(.98,1.43,abs(across)+.23*a));
            float shore=1.-smoothstep(1.,4.4,abs(p.x-26.4)+.75*c);
            float breaking=shore*smoothstep(.2,.45,a+b+.62*c)*smoothstep(4.,8.,abs(p.y))*
                (1.-smoothstep(62.,73.,abs(p.y)));
            water=mix(water,sheen*2.8,.74*breaking);
            water=mix(water,haze,1.-exp(-.00000079*d*d));
            gl_FragColor=vec4(water,1.);
        }`;
    const probe=new T.Vector3();
    const route=new T.CatmullRomCurve3([
        [-19,231],[-11,210],[-3,186],[5,162],[1.69,146.5],[-.6,129],[2,104],[5,79],
        [12,55],[28,40],[44,28],[47,8],[50,-29],[43,-41],[40,-23],[42,0],[42,17],[38,29],
        [21,40],[1,53],[-2,78],[-4,114],[-5,138],[-2,168],[-6,191],[-19,211],[-28,229]
    ].map(([x,d])=>new T.Vector3(x,0,-d)),true);
    route.arcLengthDivisions=1200;
    const start=route.getLengths(1200)[Math.round(4*1200/route.points.length)]/route.getLength();
    const dir=new T.Vector3();
    function update(t,camera) {
        const u=(start+(t-10)*.67/route.getLength())%1;
        route.getPointAt(u,launch.position);
        route.getTangentAt(u,dir);
        const heading=Math.atan2(dir.x,dir.z);
        launch.position.y=.011*sin(t*2.04);
        launch.rotation.set(.005*sin(t*2.43),heading,.009*cos(t*1.78),'YXZ');
        tied.position.y=.013*sin(t*1.82);
        tied.rotation.z=.009*sin(t*1.18);
        wake.set(launch.position.x,launch.position.z,-dir.x,-dir.z);
        avoid(camera.position,true);
    }
    // A hovering visitor can be overtaken. Ease them out in the vessel's
    // local frame, including where it turns across the stream.
    function avoid(eye,resolve) {
        if(eye.y>=2.68 || !wake.z && !wake.w)return false;
        const u=eye.x-wake.x, v=eye.z-wake.y;
        const along=u*wake.z+v*wake.w, side=u*wake.w-v*wake.z;
        const reach=1.53*(1-T.MathUtils.smoothstep(abs(along),4.92,7.6));
        const overlap=reach-abs(side);
        if(overlap<1e-7)return false;
        if(!resolve)return true;
        if(2.68-eye.y<overlap) eye.y=2.68;
        else {
            const delta=(Math.sign(side)||1)*overlap;
            eye.x+=wake.w*delta;
            eye.z-=wake.z*delta;
        }
    }
    update.occupied=(x,y,z)=>avoid(probe.set(x,y,z),false);
    return update;
}

// air.js emits the animated leaf batch after the scene is built. Reuse its
// wind, colour and collision simulation. Leave the static ground litter alone.
function curlDrift(w) {
    function attach({child}) {
        if(!child.isInstancedMesh || child.instanceMatrix.usage!==T.DynamicDrawUsage ||
            child.geometry.type!=='PlaneGeometry' || !child.material.isMeshLambertMaterial) return;
        w.scene.removeEventListener('childadded',attach);
        const geo=new T.PlaneGeometry(1,1,6,5),p=geo.attributes.position;
        for(let i=0;i<p.count;i++) {
            const x=p.getX(i),y=p.getY(i);
            p.setZ(i,.18*abs(x)-.23*y*y+.32*x*y);
        }
        geo.computeVertexNormals();
        child.geometry=geo;
        child.material=child.material.clone();
        child.material.alphaToCoverage=w.ultra;
        child.material.onBeforeCompile=shader=>{
            shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                float depth=-(modelViewMatrix*instanceMatrix[3]).z;
                float width=length(instanceMatrix[0].xyz)*projectionMatrix[1].y*540.;
                float gate=min(1.,44.*max(0.,depth)/max(.01,width));
                transformed*=gate*smoothstep(.56,1.53,depth);`);
        };
    }
    w.scene.addEventListener('childadded',attach);
}

export function build(w) {
    curlDrift(w);
    w.hozuNight=w.nightMix;
    w.approach=[];
    w.soil=terrain(w);
    w.minerals=minerals(w);
    const {ground,walkable,indoors}=footpaths(w);
    w.indoor=indoors;
    const ferns=undergrowth(w);
    hillsides(w,extent);
    valleyTown(w);
    const rocks=[];
    const update=river(w,rocks);
    const kites=soaringFlock(w,{x:8,y:51.6,z:-181,rx:26,rz:22,count:5,scale:1.13});
    // Positive Z runs downstream. Keep the upper reach east of both
    // yakatabune tracks and break the near-bank drift around the jetty.
    const lanterns=toroNagashi(w,{y:0,scale:1,lanes:[
        {points:[[5,-183],[9,-152],[7.8,-129],[10,-109],[12,-86]],count:8,speed:.29},
        {points:[[13,-157],[11.7,-137],[15,-118],[16.4,-93]],count:4,speed:.24},
        {points:[[32,-24],[30,-16],[31.8,-10],[30.6,-3.2]],count:4,speed:.18},
        {points:[[30.4,3],[31.9,9],[30.2,18],[32,31]],count:6,speed:.19},
        {points:[[35,6.8],[36,11],[34.6,19],[35.8,29]],count:4,speed:.23}
    ]});
    return {
        views:[
            {eye:[0,42,0],at:[.0149,29.685,-100],fov:26.498,portraitLift:19},
            {eye:[43.2,4.18,10.7],at:[30.1,1.95,-1.9],fov:48,fly:true},
            {eye:[23.72,2.78,20],at:[24.3,2.14,-4],fov:58},
            {eye:[-33,162,111],at:[16,18,-87],fov:58,fly:true}
        ],
        light:[
            [[-.16,.29,-.96],0xffa554,4.42,1.16,.98,0xf4ae84,0x775680,'dusk'],
            [[-.51,.68,-.88],0xfff1d9,4.23,1.73,1.04,0xd6e5f1,0x699bc9,'noon'],
            [[.22,.54,-.82],0x9fbeff,1.23,.87,1.01,0x485b92,0x101d47,'night']
        ],
        onLight() {
            w.scatterScale.value=.36+.28*w.duskMix.value-.29*w.hozuNight.value;
        },
        radius:394,flightMargin:47,ceiling:254,landingRadius:85,walkFov:57,
        flightSpeed:eye=>9+min(41,eye.y*.45),shadow:[12,17,24,94],fog:.0021,
        ground,walkable,occupied:update.occupied,
        update(t,camera) {
            update(t,camera);
            kites(t);
            lanterns(t);
            ferns.visible=ferns.boundingSphere.distanceToPoint(camera.position)<43*camera.projectionMatrix.elements[5];
        }
    };
}
