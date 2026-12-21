import { loadBin, loadGlb, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=110';
import { fern } from './groundcover.js?v=110';
import { MeshData, roundedLimb, agedBark } from './flora.js?v=110';
import { staticPatches } from './surfaces.js?v=110';
import * as T from 'three';

const { sin, cos, exp, hypot, min, max, abs, PI, floor } = Math;
const { lerp } = T.MathUtils;
const ease = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const bell = (x, z) => exp(-x*x - z*z);
const pathX = z => -3 + 3*ease(15, 44, z) + 5.5*sin((z-15)*.096)*ease(15, 32, z)*(1-ease(64, 84, z));
const riser = .1875, tread = .475;
const zBell=122;
const stepAt = z => min(160, max(0, (z - 12)/tread));
const nearRoad = (x, z) => abs(x - pathX(z));

// The historic ridge paths continue past the bell tower. Reserve terraces
// for the hillside hamlets, the timber hall and the upper sanctuary.
const hamlets=[];
for(const [cx,cz,h] of [[-86,155,33],[109,174,64],[-182,251,48],[184,92,17]]){
    for(let row=0;row<3;row++)for(let j=-2;j<=2;j++){
        const x=cx+j*16+row*3,z=cz+row*17+3*sin(j*3.8);
        hamlets.push([x,z,h+row*4+sin(j)*1.8,5.8,4.8]);
    }
}
const sites=[[-3,0,0,10.5,10.8],[-43,128,28,12,11],[46,272,103,10,10],...hamlets];

const settlements=sites.slice(1);
function elevation(x, z) {
    const d = hypot(x, z);
    const east = x + 14*sin(z*.027) + 9*cos(z*.012);
    const folds = 8*sin(x*.052 + z*.043)*cos(z*.031) + 3*sin(x*.106 - z*.083)
        + 1.35*sin(x*.177 + z*.217) + .54*sin(x*.7 - z*.26);

    // Overlapping ridges feed the saddle behind the temple. The asymmetric mountain
    // skyline leaves room for dawn haze in the west, as seen from the upper path.
    let y = -23 + folds
        + 39*bell((east+48)/102, (z+180+.5*x)/63)
        + 29*bell((east+14)/80, (z+79-.2*x)/21)
        + 48*bell((east-99)/67, (z+194-.62*x)/175)
        + 44*bell((east-70)/75, (z+310)/120)
        + 85*bell((east-25)/273, (z+477-.18*x)/138)
        + 28*bell((x-46)/57, (z+428)/56)
        + 38*bell((east+167)/80, (z+378+.35*x)/144)
        + 67*bell((x+127)/66, (z-80-.27*x)/119)
        + 64*bell((x-89)/74, (z-118)/122)
        + 76*bell((x+23)/190, (z-229)/94);
    y = lerp(y, 45 + 21*sin(.016*x)*cos(.019*z) + 23*sin(.023*z+.009*x)
        + .7*folds + 20*cos(.008*x), ease(285, 520, d)*(1-bell(x/292,(z+412)/165)));
    y -= 14*bell((x+43)/93,(z+108)/58);
    y = min(y, 100 + 3*bell((x-46)/14, (z+428)/18));

    if (z > -72 && z < 199 && abs(x)<128) {
        const edge = ease(35, 92, abs(x)) + ease(123, 192, z) + 1-ease(-72, -32, z);
        const hill = .3*folds - 5 - .11*max(0,-x)
            + 17*bell((x-26)/23,(z-15)/67)
            + 12*bell((x-34)/15,(z+23)/68)
            + 35*bell((x+1)/39,(z-100)/52)
            + 14*bell((x+8)/69, (z-149)/48);
        y = lerp(hill, y, min(1, edge));
        const blend = max(ease(1.65, 9, nearRoad(x,z)), 1-ease(6,12,z), ease(90, 109,z));
        y = lerp(riser*stepAt(z) - .32, y, blend);
        y = lerp(29.75, y, max(ease(5.5, 11, abs(x)), ease(3.6,10,abs(z-92))));
        if(z>91) {
            const slope=29.82 - 10*ease(zBell+5,zBell+25,z) + (.033*x*x+folds*.15)*ease(3.7,13,abs(x));
            y=lerp(y,slope,ease(91,96,z)*(1-ease(12,24,abs(x)))*(1-ease(142,176,z)));
        }
        const aperture = ease(44,69,z)*(1-ease(84,89,z))*(1-ease(.46,.86,abs(x)/(abs(92-z)+.001)));
        y=lerp(y,min(y,29.9-.362*(88-z)),aperture);
    }
    y=lerp(y,-.24,1-ease(1,8,max(abs(x+3)-12,abs(z-9)-5)));
    y=lerp(y,-.21,max(0,1-ease(1,5,hypot(x+14.5,z-14.2))));
    if(z>12 && z<88 && nearRoad(x,z)<2.36) y=min(y,stepAt(z)*riser-.23);
    const distance=92-z;
    // Blend up through the survey aprons before either mesh reaches its edge.
    const flank=ease(145,395,abs(x)-.49*distance);
    const rear=ease(-39,6,z);
    const outer=ease(570,1030,hypot(x,z));
    const crest=108+34*cos(x*.009-z*.012)+21*sin(x*.023+z*.016)+folds;
    y=lerp(y,crest,outer);
    y=lerp(-.16*distance-55,y,max(flank,rear));
    y=lerp(y,103+folds*.4,bell((x-46)/71,(z-272)/68));
    for(const [cx,cz,base,rx,rz] of settlements){
        const margin=max(abs(x-cx)-rx,abs(z-cz)-rz);
        if(margin<7)y=lerp(base,y,ease(0,7,margin));
    }
    // Continue the viewing terrace out to the cherry roots on both sides.
    const shelf=max(ease(8,31,abs(x)),ease(4,13,abs(z-92)));
    return lerp(min(y,29.74-.12*max(0,abs(x)-5)),y,shelf);
}

function axis(points) {
    const result = [points[0][0]];
    for (const [end, count] of points.slice(1)) {
        const start = result.at(-1);
        for (let i=1; i<=count; i++) result.push(lerp(start,end,i/count));
    }
    return result;
}

function interval(samples, x) {
    let a=0, b=samples.length-1;
    while (b-a>1) {
        const k=(a+b)>>1;
        if (samples[k]>x) b=k;
        else a=k;
    }
    return a;
}

function mountain(w) {
    const xs = axis([[-1900],[-1140,11],[-510,36],[-135,108],[-43,24],[-12,24],[12,40],[37,20],[135,41],[510,108],[1140,36],[1900,11]]);
    const zs = axis([[-1900],[-1140,11],[-530,36],[-340,34],[-114,36],[-48,20],[10,44],[119,135],[174,26],[510,112],[1140,36],[1900,11]]);
    const cols=xs.length, rows=zs.length;
    const heights = new Float32Array(cols*rows);
    // Sample the same two triangles that the GPU sees, including the coarser outer rings.
    function soil(x,z) {
        const i=interval(xs,x), j=interval(zs,z), n=i+j*cols;
        const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(z-zs[j])/(zs[j+1]-zs[j]);
        if (u+v<1) return heights[n]*(1-u-v)+heights[n+1]*u+heights[n+cols]*v;
        return heights[n+cols+1]*(u+v-1)+heights[n+1]*(1-v)+heights[n+cols]*(1-u);
    }
    const tile = w.mat('moss', 0xffffff);
    tile.vertexColors = true;
    tile.roughnessMap=null;
    tile.normalScale.setScalar(.69);
    tile.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 hill; varying vec3 slope;\n'+shader.vertexShader
            .replace('#include <begin_vertex>',`
                #include <begin_vertex>
                hill = position;
                slope = normal;
            `);
        shader.fragmentShader = 'varying vec3 hill; varying vec3 slope;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec3 p = hill * .47;
                vec3 blend = pow(abs(slope),vec3(3.0));
                blend /= max(dot(blend,vec3(1.)),.01);
                vec3 moss = texture2D(map,p.yz).rgb*blend.x + texture2D(map,p.xz).rgb*blend.y + texture2D(map,p.xy).rgb*blend.z;
                float bark = texture2D(map,p.xz*vec2(.25,.22)).g;
                vec3 leafLitter = mix(vec3(.68,.62,.57),vec3(.91,.83,.82),smoothstep(.25,.91,bark));
                float damp = smoothstep(.42,.85,bark+.22*blend.y);
                diffuseColor.rgb *= mix(leafLitter*.65,moss,damp);
            `);
    };
    w.enhanceMicroDetail(tile,{tile:.39,normal:.31,contrast:.41,roughness:.92,range:15});
    const moss = new T.Color(0x536057), spring = new T.Color(0x857560);
    const sugi = new T.Color(0x303e42), shadow = new T.Color(0x475052);
    const color = new T.Color();
    for(let j=0; j<rows; j++) for (let i=0; i<cols; i++) heights[j*cols+i]=elevation(xs[i],zs[j]);
    const chunks = [];
    // Separate the mountain from the close approach for frustum culling.
    for (let q=0; q<rows-1; q+=68) for (let p=0; p<cols-1; p+=68) {
        const dx=min(cols-1-p,68), dz=min(rows-1-q,68);
        const geo = new T.PlaneGeometry(1, 1, dx, dz);
        const {position, uv} = geo.attributes;
        const colors = new T.BufferAttribute(new Float32Array(position.count * 3),3);
        geo.setAttribute('color',colors);
        for (let j=0,k=0; j<=dz; j++) for (let i=0; i<=dx; i++,k++) {
            const x=xs[p+i], z=zs[q+j], y=heights[p+i+(q+j)*cols];
            position.setXYZ(k,x,y,z);
            uv.setXY(k,x*1.22,z*1.22);
            const f=.5+.27*cos(x*.63+z*.831)+.14*sin(x*1.25-z*.23)+.09*cos(x*.2);
            const near=1-ease(30,72,hypot(x,(z-30)*.52));
            color.copy(sugi).lerp(shadow,f).lerp(moss,near).lerp(spring, near*ease(.51,.92,f));
            color.multiplyScalar((.72 + f*.5) * (1-.45*bell(x/13, z/10)));
            colors.setXYZ(k,color.r,color.g,color.b);
        }
        const normal=geo.attributes.normal;
        for (let j=0,k=0; j<=dz; j++) for (let i=0; i<=dx; i++,k++) {
            const a=p+i,b=q+j;
            const l=max(0,a-1),r=min(cols-1,a+1),f=max(0,b-1),g=min(rows-1,b+1);
            const x=(heights[l+b*cols]-heights[r+b*cols])/(xs[r]-xs[l]);
            const z=(heights[a+f*cols]-heights[a+g*cols])/(zs[g]-zs[f]);
            const s=1/hypot(x,1,z);
            normal.setXYZ(k,x*s,s,z*s);
        }
        chunks.push({geo,x0:p,z0:q});
        w.mesh(geo,tile,false,true);
    }
    // Bake soft contact darkness underneath colonies even outside the shadow frustum.
    function shade(trees) {
        for(const {geo,x0,z0} of chunks) {
            const {position,color} = geo.attributes;
            geo.computeBoundingBox();
            const {min:a,max:b} = geo.boundingBox;
            const stride=geo.parameters.widthSegments+1;
            for (const [x,z,r] of trees) {
                if(x+r<a.x || x-r>b.x || z+r<a.z || z-r>b.z) continue;
                for(let j=max(z0,interval(zs,z-r)); j<rows && zs[j]<=min(b.z+.001,z+r); j++)
                    for (let i=max(x0,interval(xs,x-r)); i<cols && xs[i]<=min(b.x+.001,x+r); i++) {
                        const k=(j-z0)*stride+i-x0;
                        if(k>=position.count) continue;
                        const dark = .42+.58*ease(0,r,hypot(xs[i]-x,zs[j]-z));
                        color.setXYZ(k,color.getX(k)*dark,color.getY(k)*dark,color.getZ(k)*dark);
                    }
            }
        }
    }
    return {soil,shade};
}

// The lamps are fixed. Evaluate falloff on the receiving vertices, leaving
// only a single dimmer on the lit stone and timber in the fragment pass.
function lanternSpill(w,lights,...materials) {
    for (const mat of materials) {
        const prepare=mat.onBeforeCompile, key=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>key+' yoshino lanterns '+lights.length;
        mat.onBeforeCompile=function(shader,renderer) {
            prepare.call(this,shader,renderer);
            shader.uniforms.lanterns={value:lights};
            shader.uniforms.lampMix=w.lampMix;
            shader.vertexShader=`
                uniform vec3 lanterns[${lights.length}];
                varying float spill;
            `+shader.vertexShader.replace('#include <project_vertex>',`
                #include <project_vertex>
                vec3 spot=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
                vec3 surfaceNormal=normalize(transformedNormal)*mat3(viewMatrix);
                spill=0.;
                for(int i=0;i<${lights.length};i++){
                    vec3 delta=lanterns[i]-spot;
                    float d2=dot(delta,delta);
                    float facing=max(0.,dot(surfaceNormal,delta)*inversesqrt(d2+.04));
                    spill+=(.18+.82*facing)*(1.-smoothstep(1.,17.,d2))/(.46+d2);
                }
            `);
            shader.fragmentShader='uniform float lampMix; varying float spill;\n'+shader.fragmentShader
                .replace('#include <opaque_fragment>',`
                    outgoingLight+=diffuseColor.rgb*vec3(2.8,1.04,.28)*spill*lampMix;
                    #include <opaque_fragment>
                `);
        };
    }
}

// The stairs, terrace and shrine share cast fittings and dressed granite.
// Batch by cross-section so a new fastener never costs a draw per post.
function joinery(w) {
    const runs=new Map(), obj=new T.Object3D(), tint=new T.Color();
    function put(geo,mat,x,y,z,{yaw=0,pitch=0,roll=0,sx=1,scale=1,shade=1}={}) {
        const key=geo.id+'/'+mat.id;
        if(!runs.has(key)) runs.set(key,{geo,mat,instances:[]});
        obj.position.set(x,y,z);
        obj.rotation.set(pitch,yaw,roll,'YXZ');
        obj.scale.set(sx*scale,scale,scale);
        obj.updateMatrix();
        runs.get(key).instances.push([obj.matrix.clone(),shade]);
    }
    function finish(){
        for(const {geo,mat,instances} of runs.values()){
            const batch=new T.InstancedMesh(geo,mat,instances.length);
            instances.forEach(([matrix,shade],i)=>{
                batch.setMatrixAt(i,matrix);
                batch.setColorAt(i,tint.setScalar(shade));
            });
            batch.receiveShadow=batch.castShadow=true;
            w.scene.add(batch);
        }
        runs.clear();
    }
    const iron=new T.MeshStandardMaterial({color:0x68635a,metalness:.68,roughness:.44});
    const bronze=new T.MeshStandardMaterial({
        color:0xe6ae65,roughness:.32,metalness:.84,roughnessMap:w.texture('micro',1.6,1.6)
    });
    const oxide=w.texture('moss',1,1,true);
    bronze.onBeforeCompile=shader=>{
        shader.uniforms.oxide={value:oxide};
        shader.fragmentShader='uniform sampler2D oxide;\n'+shader.fragmentShader
            .replace('#include <metalnessmap_fragment>',`
                #include <metalnessmap_fragment>
                float verdigris=smoothstep(.62,.89,texture2D(oxide,vRoughnessMapUv).g);
                roughnessFactor=mix(roughnessFactor,.8,verdigris);
                metalnessFactor=mix(metalnessFactor,.14,verdigris);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.148,.107),verdigris);
            `);
    };
    w.enhanceMicroDetail(bronze,{tile:.29,normal:.065,roughness:.46,contrast:.12,range:10});
    w.enhanceMicroDetail(iron,{tile:.31,normal:.1,roughness:.52,contrast:.18,range:9});
    const timber=w.mat('wood',0x995938);
    // Exposed crosscuts carry concentric growth rings. The planks and beams
    // below all have their local X aligned with the grain.
    timber.onBeforeCompile=shader=>{
        const declaration='varying vec3 cutFace;\n';
        shader.vertexShader=declaration+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            cutFace=vec3(position.yz,abs(normal.x));
        `);
        shader.fragmentShader=declaration+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float radius=length((cutFace.xy+vec2(.063,.081))*vec2(1.,.87));
            float phase=radius*885.+1.7*sin(cutFace.x*48.)+1.6*sin(cutFace.y*31.);
            float rings=cos(phase)*(1.-smoothstep(1.,4.,fwidth(phase)));
            diffuseColor.rgb*=mix(1.,.82+.22*rings,smoothstep(.74,1.,cutFace.z));
        `);
    };
    w.enhanceMicroDetail(timber,{tile:.43,normal:.2,roughness:.68,contrast:.32,range:14});
    const granite=(color)=>w.enhanceMicroDetail(w.mat('stone',color),{
        tile:.38,normal:.24,roughness:.85,contrast:.34,range:16
    });
    const foundation=granite(0x888276), flagstone=granite(0xb6ad9e), base=granite(0x9c9689);
    // Split the charts at changes of plane after chipping the arrises.
    function dressed(geo,seed=0) {
        const p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
            const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
            const notch=max(0,sin(x*46+z*21+seed)*cos(y*79-z*61+seed))**4;
            p.setXYZ(i,x-.004*Math.sign(x)*notch,y-.004*Math.sign(y)*notch,z-.003*Math.sign(z)*notch);
        }
        const stone=w.reprojectMetricUV(geo,{scaleU:1.63,scaleV:1.63});
        const uv=stone.attributes.uv;
        for(let i=0;i<uv.count;i++)
            uv.setXY(i,uv.getX(i)+seed*.618,uv.getY(i)+seed*.414);
        return stone;
    }
    const lintel=w.chamferBoxGeo(.286,.019,.021,{bevel:.0025,tile:.61});
    function lantern(x,y,z,scale) {
        w.lantern(x,y,z,scale);
        for(const side of [-1,1]){
            const offset=side*.17*scale,h=y+1.338*scale;
            put(lintel,base,x,h,z+offset,{scale});
            put(lintel,base,x+offset,h,z,{yaw:PI/2,scale});
        }
        return new T.Vector3(x,y+1.31*scale,z);
    }
    return {put,finish,iron,bronze,timber,foundation,flagstone,base,dressed,lantern};
}

// Curved irimoya roofs. The sweep changes from a gable to a hipped skirt at the
// springing line. Adjacent patches use identical samples along the rising hips.
function carpentry(w,parts) {
    const wood=w.mat('wood',0x99664a,1,3), dark=w.mat('wood',0x674332,1,3);
    const copper=w.mat('wood',0x95724b), wall=w.mat('plaster',0xe3dbcc,3,2);
    const ledge=w.mat('stone',0x9a9589,5,.8),paper=w.mat('paper',0xc4b597);
    paper.emissive.setHex(0xffa253);
    paper.emissiveMap=paper.map;
    w.glow(paper,0,1.65);
    const iron=w.mat('tile',0x3d4b59);
    const tiles=w.mat('tile',0x364e6b);
    tiles.onBeforeCompile = shader => {
        shader.uniforms.soffit={value:wood.map};
        shader.fragmentShader='uniform sampler2D soffit;\n'+shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            float course = vMapUv.y * 6.9;
            float aa = max(fwidth(course),.008);
            float band = smoothstep(.045-aa,.045+aa,abs(fract(course)-.5));
            diffuseColor.rgb *= mix(1.,.48+.52*band+.13*(fract(course)-.5),1.-smoothstep(.12,.6,aa));
            vec3 soffitNormal = cross(dFdx(vViewPosition),dFdy(vViewPosition));
            vec3 boards=texture2D(soffit,vMapUv*vec2(.93,2.2)).rgb;
            if(dot(soffitNormal,viewMatrix[1].xyz)<0.) diffuseColor.rgb=boards*vec3(.134,.062,.033);
        `);
    };
    const {box,beam,block}=w;
    const verts=[],uvs=[],indices=[];
    tiles.side=T.DoubleSide;
    function patch(nx,nz,sample) {
        const start=verts.length/3;
        for(let j=0; j<=nz; j++) for(let i=0; i<=nx; i++) {
            const [x,y,z,u,v]=sample(i/nx, j/nz);
            verts.push(x,y,z); uvs.push(u,v);
            if(i && j) {
                const n=start+j*(nx+1)+i;
                indices.push(n-nx-2,n-1,n-nx-1, n-1,n,n-nx-1);
            }
        }
    }
    function roof(x,y,z,a,b,h,quality=1) {
        const k=min(1,a*.13), split=.565, gable=.595;
        const upper=quality===2 ? 9 : 4, lower=quality===2 ? 7 : 3;
        const relief=quality===0 ? 0 : .048*k;
        const width=u=>a*(gable+(1-gable)*max(0,(u-split)/(1-split)));
        const top=(u,lateral)=>y+h*(1-u)**1.65 + k*(.095 + .62*u)*Math.pow(abs(lateral),5);
        const pitch = (s,count)=>relief*(.64*cos(s*count*2*PI) + .19*cos(s*count*4*PI));
        const rows=Math.round(a/.238), cols=Math.round(b/.235);
        const nx=quality===0 ? 14 : rows*8, nz=quality===0 ? 10 : cols*8;
        const face=(side,f,t)=>{
            const u=t<.5 ? t*split*2 : split+(t-.5)*(1-split)*2;
            const xx=width(u)*f;
            return [x+xx,top(u,xx/a)+pitch(xx/a,rows),z+side*b*u,xx*.48,u*b*.62];
        };
        const edge=(side,f,t)=>{
            const u=split+t*(1-split), zz=f*b*u;
            return [x+side*width(u),top(u,width(u)/a)-k*.3*(1-f*f)*t + pitch(zz/b,cols),
                z+zz,zz*.48,width(u)*.51];
        };
        for(const s of [-1,1]) {
            patch(nx,upper,(u,t)=>face(s,u*2-1,t*.5));
            patch(nx,lower,(u,t)=>face(s,u*2-1,.5+t*.5));
            patch(nz,lower,(u,t)=>edge(s,u*2-1,t));
            for(const s2 of [-1,1]) {
                for(let j=0;j<lower;j++) {
                    const ridge=t=>{
                        const [px,py,pz]=face(s,s2,.5+.5*t);
                        return [px,py+.085*k,pz];
                    };
                    beam(iron,ridge(j/lower),ridge((j+1)/lower),.145*k,.145*k,8);
                }
                for(let j=0;j<upper;j++) {
                    const tip=t=>{
                        const [px,py,pz]=face(s,s2,.5*t);
                        return [px,py-.07*k,pz];
                    };
                    beam(dark,tip(j/upper),tip((j+1)/upper),.155*k,.155*k,6);
                }
            }
            // Layered fascia follows every upswept corner. Extruded clay ends cap the rafters.
            for (const sample of [face,edge]) {
                const n=quality===0 ? 6 : 16;
                for(let j=0; j<n; j++) {
                    const from=sample(s,j*2/n-1,1), to=sample(s,(j+1)*2/n-1,1);
                    const rim=(m,drop,r)=>beam(m,[from[0],from[1]-drop*k,from[2]],[to[0],to[1]-drop*k,to[2]],r*k,r*k,6);
                    rim(dark,.21,.145);
                    rim(iron,.048,.087);
                }
                if (quality===2) {
                    const nTiles = sample===face ? rows : cols;
                    for(let j=-nTiles; j<=nTiles; j++) {
                        const point=t=>sample(s,j/nTiles,t).slice(0,3);
                        const cap=point(1);
                        cap[sample===face ? 2 : 0]+=s*.065;
                        beam(iron,point(.987),cap,.075,.077,9);
                        const foot=point(.98), root=point(.64);
                        foot[1]-=.28;
                        root[1]-=.38;
                        beam(wood,foot,root,.096,.1,4);
                    }
                }
            }
            const gableX=x+s*a*(gable-.056);
            const gableY=top(split,gable)-.09*k;
            const n=quality===0 ? 4 : 12;
            for(let j=0; j<n; j++) {
                const zz=split*b*(1-j/n);
                const bottom=top(split*(1-j/n),gable)-.22*k;
                const rise=top(split*(1-(j+1)/n),gable)-.22*k-bottom;
                box(wall,gableX,bottom+rise*.5,z,.18*k,rise+.012,2*max(.025,zz-b*split/n));
            }
            box(dark,gableX,gableY-.18*k,z,.34*k,.39*k,2*b*split);
            box(wood,gableX+s*.135*k,(y+h+gableY)/2-.14*k,z,.2*k,y+h-gableY,.22*k);
            const capX=x+s*a*gable;
            box(iron,capX,y+h+.16*k,z,.22*k,.64*k,.63*k,0,0,-s*.22);
            if(quality===2) {
                for (const t of [-1,1]) beam(wood,[gableX+s*.16,gableY,z+t*.58*b*split],
                    [gableX+s*.16,y+h-.29,z],.088,.088,5);
                beam(copper,[capX,y+h+.167,z],[capX+s*.152,y+h+.167,z],.18,.16,12);
            }
        }
        box(iron,x,y+h+.083*k,z,2*a*gable,.29*k,.58*k);
        beam(iron,[x-a*gable-.23*k,y+h+.262*k,z],[x+a*gable+.23*k,y+h+.262*k,z],.17*k,.17*k,9);
        for(let i=0;i<8;i++) {
            const u=i/8;
            const r=width((i+1)/8);
            block(x,z,r*2+.08,b*(i+1)*.25,y-.32*k,top(u,r/a)+(.15+(i===0?.46:0))*k);
        }
    }
    function hall(x,base,z,s=1) {
        const place=(mat,dx,y,dz,a,h,b)=>box(mat,x+dx*s,base+y*s,z+dz*s,a*s,h*s,b*s);
        place(ledge,0,.36,0,14.5,.91,12.5);
        place(dark,0,.88,0,14.8,.23,12.8);
        for(let j=-19;j<=19;j++) place(wood,0,1.063,j*.323,14.64,.13,.317);
        place(wall,0,3.18,0,11.6,4.12,8.9);
        place(dark,0,5.77,0,13.18,1.26,10.6);
        block(x,z,11.76*s,9.13*s,base-1,base+7*s);
        for(const sign of [-1,1]) {
            for (let j=-3;j<=3;j++) {
                const px=2.13*j, pz=5.43*sign;
                for(const u of (sign===1 && j===0 ? [-1.04,1.04] : [px])) {
                    place(wood,u,3.13,pz,.346,4.07,.346);
                    block(x+u*s,z+pz*s,.38*s,.38*s,base,base+5.5*s);
                    place(iron,u,1.34,pz,.39,.27,.39);
                }
                for(let j=0;j<3;j++) {
                    place(dark,px,5.02+j*.39,pz+sign*j*.25,.6,.22,.65);
                    place(wood,px,5.22+j*.39,pz+sign*j*.25,.83+j*.42,.2,.44);
                    place(wood,px,5.24+j*.39,pz+sign*(j+.78)*.22,.23,.22,1.22+j*.22);
                }
                if(abs(j)<3) {
                    const door=sign===1 && j===0;
                    place(dark,px,2.84,4.488*sign,2.11,3.43,.15);
                    place(door ? wood : paper,px,3,4.581*sign,1.93,2.45,.064);
                    for(let k=-4;k<=4;k++) place(wood,px+k*.21,3,4.63*sign,door?.13:.04,2.6,.061);
                    for(const y of [1.83,2.24,3,3.77,4.21]) place(wood,px,y,4.64*sign,1.98,.063,.07);
                    if(door) for(const a of [-1,1]) place(copper,a*.22,2.36,4.68*sign,.08,.29,.12);
                }
            }
            for(let j=-2;j<=2;j++) {
                place(wood,6.39*sign,3.14,j*1.91,.358,4.22,.356);
                block(x+6.39*sign*s,z+j*1.91*s,.38*s,.38*s,base,base+5.5*s);
                place(dark,6.39*sign,5.22,j*1.91,1.14,.53,.82);
                place(wood,6.52*sign,5.65,j*1.91,1.86,.26,1.32);
                place(wood,5.83*sign,3.14,j*1.91,.21,4.2,.245);
            }
            for (const [y,a,b] of [[1.5,.1,.14],[1.95,.116,.153],[4.83,.27,.38],[6.05,.47,.29],[6.34,.18,.16]]) {
                const low=y<3;
                if(!low || sign<0) place(wood,0,y,sign*(low?6.1:5.46),low?14.22:13.55,b,a);
                else for(const side of [-1,1]) place(wood,4.6*side,y,6.1,4.94,b,a);
                place(wood,sign*(low?7.1:6.39),y,0,a,b,low?12.26:11.31);
            }
            for(let j=-4;j<=4;j++) {
                place(wood,7.1*sign,1.58,j*1.52,.16,1.12,.16);
                if(sign<0 || abs(j)>=2) place(wood,j*1.56,1.58,6.1*sign,.16,1.12,.16);
            }
            block(x+7.1*sign*s,z,.18*s,12.32*s,base+1.14*s,base+2.1*s);
            block(x+4.6*sign*s,z+6.1*s,5*s,.18*s,base+1.14*s,base+2.1*s);
            if (sign<0) block(x,z-6.1*s,14.41*s,.18*s,base+1.14*s,base+2.1*s);
            for(let j=0;j<5;j++) place(dark,0,6.43+.112*j,sign*(5.78+j*.475),14.28+j*1.13,.19,.212);
        }
        for(let i=0;i<6;i++) place(ledge,0,(6-i)*.094,6.55+.346*i,4.3,(6-i)*.188,.355);
        // The projecting worship porch has its own lower tiled roof and brackets.
        const zFront=z+s*7.82;
        for(const side of [-1,1]) {
            place(ledge,side*2.65,.325,7.82,.69,.66,.69);
            place(wood,side*2.65,2.06,7.82,.31,3.09,.31);
            place(dark,side*2.65,3.41,7.82,.62,.21,.64);
            place(wood,side*2.65,3.6,7.82,1.32,.18,.31);
            place(wood,side*2.65,3.62,6.53,.34,.24,3.84);
            block(x+side*2.65*s,zFront,.48*s,.48*s,base,base+3.77*s);
        }
        place(dark,0,3.72,7.82,6.16,.19,.42);
        roof(x,base+3.81*s,z+6.68*s,3.85*s,2.23*s,1.46*s,1);
        roof(x,base+6.97*s,z,10.25*s,8.25*s,5.18*s,s===1?2:1);
    }
    function house(x,y,z,s) {
        box(ledge,x,y+.11,z,8*s,.6,5.7*s);
        box(wall,x,y+1.96*s+.4,z,7.64*s,3.93*s,5.41*s);
        for(const side of [-1,1]) {
            for(let j=-3;j<=3;j++) box(dark,x+j*1.26*s,y+2*s+.39,z+side*2.74*s,.134*s,4*s,.16*s);
            for(const dy of [.47,2.81,3.91]) box(wood,x,y+.4+dy*s,z+side*2.74*s,7.82*s,.17*s,.18*s);
            box(dark,x,y+1.73*s+.4,z+side*2.75*s,2.32*s,2.55*s,.19*s);
            box(wood,x+side*3.82*s,y+2*s+.39,z,.16*s,4*s,.16*s);
        }
        roof(x,y+3.75*s+.4,z,4.84*s,3.74*s,2.37*s,0);
        block(x,z,7.95*s,5.83*s,y-1,y+4.3*s+.4);
    }
    hall(-43,28,128);
    for(const [x,z,y] of hamlets)house(x,y,z,.83+.21*w.rng());
    // A compact two-storey sanctuary crowns the distant ridge.
    box(ledge,46,103.32,272,10.1,.74,8.7);
    for (const [level,y,k] of [[0,103.69,1],[1,108.01,.72]]) {
        box(wall,46,y+1.53*k,272,8.1*k,3.06*k,6.25*k);
        for (const side of [-1,1]) {
            for(let i=-2;i<=2;i++) {
                box(wood,46+2.06*i*k,y+1.58*k,272+side*3.2*k,.21*k,3.16*k,.26*k);
                box(wood,46+4.1*side*k,y+1.58*k,272+1.6*i*k,.24*k,3.16*k,.28*k);
            }
            box(dark,46,y+2.83*k,272+side*3.23*k,9.43*k,.4*k,.52*k);
            box(wood,46,y+1.18*k,272+side*3.16*k,8.57*k,.16*k,.26*k);
            for(const dx of [-3,-1,1,3])
                box(paper,46+dx*k,y+1.95*k,272+side*3.15*k,1.72*k,1.33*k,.05*k);
        }
        roof(46,y+3.09*k,272,6.44*k,5.24*k,(level?2.96:1.99)*k,1);
    }
    block(46,272,10.12,8.76,102,110.46);
    beam(iron,[46,112.49,272],[46,114.2,272],.133,.049,9);
    for(let j=0;j<4;j++) beam(copper,[46,112.78+j*.32,272],[46,112.97+j*.32,272],.314-j*.05,.17-j*.03,8);
    // The master hall faces the bridge. Extend its shallow eave with a
    // freestanding worship porch, bracketed on the front and return sides.
    const front=-10.15;
    const {put,timber,iron:band,bronze:stud,base,flagstone,foundation,dressed}=parts;
    const beamGeo=(length,h,d,seed)=>w.chamferBoxGeo(length,h,d,{bevel:.009,grainAxis:'x',tile:.58,seed});
    const stoneGeo=(a,h,b,seed)=>dressed(w.chamferBoxGeo(a,h,b,{bevel:.008+.003*cos(seed)}),seed);
    const masonry=(mat,x,y,z,a,h,b)=>{
        const block=w.bevelBox(a,h,b,mat,{bevel:.012,tile:.61});
        block.geometry=dressed(block.geometry,x+z);
        block.position.set(x,y,z);
    };
    // Tie the last stone bridge landing into the full width of the colonnade.
    masonry(foundation,-16.2,-.71,-10.3,18.3,1.99,4.63);
    const capstone=stoneGeo(1.652,.126,4.66,17);
    for(let i=-5;i<=5;i++) put(capstone,base,-16.2+i*1.663,.345,-10.3,{shade:.92+.08*cos(i*1.78)});
    const paving=Array.from({length:5},(_,i)=>stoneGeo(.817,.086,.855,i));
    for(let i=0;i<22;i++)for(let j=0;j<5;j++){
        put(paving[(i*7+j*3)%5],flagstone,-24.91+i*.83,.445,-11.98+j*.87,
            {yaw:PI*((i+j)%2),shade:.91+.085*sin(i*3.15+j*2.4)});
    }
    const upright=w.mat('wood',0x985d40);
    const pedestal=stoneGeo(.85,.278,.84,2), ledgestone=stoneGeo(.76,.104,.76,4);
    const toe=stoneGeo(.916,.058,.91,7), shoe=w.chamferBoxGeo(.54,.046,.54,{bevel:.006});
    const lower=beamGeo(.62,.19,.63,1);
    const brackets=[0,1,2].map(i=>[beamGeo(.91+.41*i,.21,.42,i+1),beamGeo(1.06+i*.36,.24,.26,i+4)]);
    for(const dx of [-8,-5.55,-3.05,3.05,5.55,8]){
        const x=-16.2+dx;
        put(toe,foundation,x,.513,front);
        put(pedestal,base,x,.677,front);
        put(ledgestone,flagstone,x,.864,front);
        put(shoe,band,x,.937,front);
        w.smoothBeam(upright,[x,.89,front],[x,6.37,front],.232,.203,32,{tile:.6,seed:dx});
        block(x,front,.54,.54,-.21,6.42);
        for(const h of [1.01,1.21,5.67]) {
            const r=h>5?.218:.242;
            beam(band,[x,h-.055,front],[x,h+.055,front],r,r,32);
            beam(stud,[x,h+.037,front],[x,h+.047,front],r+.002,r+.002,32);
            for(let j=0;j<8;j++){
                const a=j*PI/4;
                const point=t=>[x+sin(a)*t,h,front+cos(a)*t];
                beam(stud,point(r-.008),point(r+.009),.018,.013,12);
            }
        }
        for(let i=0;i<3;i++){
            const y=5.81+i*.38,z=front+.22*i;
            put(lower,timber,x,y,z,{shade:.54});
            put(brackets[i][0],timber,x,y+.2,z);
            put(brackets[i][1],timber,x,y+.2,z+.23,{yaw:PI/2,shade:.88});
        }
    }
    for(const h of [1.12,5.53,6.92]){
        if(h>2)put(beamGeo(17.1,.29,.32,h),timber,-16.2,h,front);
        else for(const side of [-1,1])put(beamGeo(5.3,.15,.21,side),timber,-16.2+side*5.6,h,front,{shade:.56});
    }
    const porchFoot=stoneGeo(.81,.117,.81,1), porchSill=stoneGeo(.662,.057,.662,4);
    const post=w.chamferBoxGeo(.36,3.98,.36,{bevel:.01,tile:.6});
    const strap=w.chamferBoxGeo(.385,.094,.385,{bevel:.005});
    const lip=w.chamferBoxGeo(.399,.019,.399,{bevel:.004});
    const shoulder=beamGeo(.85,.39,.72,7),tie=beamGeo(1.76,.29,.52,8);
    const bracket=beamGeo(1.21,.16,.59,9);
    for(const x of [-19.2,-13.2]){
        put(toe,foundation,x,.514,-8.57);
        put(porchFoot,base,x,.595,-8.57);
        put(porchSill,flagstone,x,.68,-8.57);
        put(shoe,band,x,.729,-8.57);
        put(post,upright,x,2.706,-8.57);
        for(const y of [.787,.987,4.105]){
            put(strap,band,x,y,-8.57);
            put(lip,stud,x,y-.04,-8.57);
            for(const sign of [-1,1]){
                beam(stud,[x+sign*.12,y,-8.384],[x+sign*.12,y,-8.36],.02,.016,16);
                beam(stud,[x+sign*.186,y,-8.45],[x+sign*.21,y,-8.45],.02,.016,16);
            }
        }
        put(shoulder,timber,x,4.33,-8.57,{shade:.56});
        put(bracket,timber,x,4.55,-8.57,{shade:.72});
        put(tie,timber,x,4.74,-8.57);
        block(x,-8.57,.45,.45,-.5,4.81);
    }
    put(beamGeo(7.58,.21,.43,11),timber,-16.2,4.84,-8.57,{shade:.56});
    roof(-16.2,4.97,-10.15,4.5,2.54,1.84,2);
    const porchLights=[-20.5,-11.9].map(x=>parts.lantern(x,.488,-8.62,1.26));
    lanternSpill(w,porchLights,flagstone,base,upright,timber,foundation);
    // Sanmon astride the trail with a paired bracket stack at each pillar.
    const gx=pathX(22), gy=riser*stepAt(22);
    for (const s of [-1,1]) {
        for (const t of [-1,1]) {
            const x=gx+s*1.8, z=22+t*.86;
            box(ledge,x,gy-.3,z,.75,1.69,.75);
            box(wood,x,gy+2.26,z,.403,3.78,.403);
            box(dark,x,gy+3.71,z,.69,.37,.62);
            box(wood,x,gy+3.99,z,1.12,.29,.79);
            block(x,z,.56,.56,gy-.95,gy+4.5);
        }
        box(dark,gx,gy+3.47,22+s*.86,5.36,.44,.33);
        box(wood,gx,gy+4.13,22+s*.86,5.83,.31,.53);
        box(wood,gx+1.8*s,gy+3.92,22,.46,.58,3.58);
    }
    block(gx,22,5.84,2.24,gy+3.24,gy+4.32);
    roof(gx,gy+4.31,22,3.46,2.31,1.58,1);
    // A bell tower stands just past the viewing deck on the other side of the ridge.
    const bronze=w.mat('tile',0x6e715b);
    box(ledge,0,29.88,zBell,5.83,.61,5.1);
    box(ledge,0,29.81,zBell-2.88,3,.47,.68);
    box(dark,0,30.19,zBell,5.63,.06,4.96);
    for(const s of [-1,1]) {
        for(const t of [-1,1]) {
            const x=2.07*s,z=zBell+1.82*t;
            box(ledge,x,30.295,z,.78,.347,.78);
            box(iron,x,30.482,z,.52,.075,.52);
            box(wood,x,32.105,z,.36,3.58,.36);
            box(wood,x,33.72,z,.71,.3,.69);
            box(wood,x,33.96,z,.32,.29,1.52);
            beam(wood,[x,32.56,z],[x*.51,33.38,z],.089,.089,5);
            block(x,z,.45,.45,30.11,34.03);
        }
        box(dark,0,33.43,zBell+1.82*s,5.39,.37,.36);
        box(wood,0,33.96,zBell+1.82*s,5.75,.25,.4);
        box(wood,2.07*s,33.5,zBell,.36,.44,4.21);
        box(dark,2.07*s,33.9,zBell,.35,.45,4.84);
        beam(copper,[.37*s,33.54,zBell],[.23*s,32.97,zBell],.018);
    }
    box(wood,0,33.65,zBell,.92,.52,4.14);
    const bellMetal=(lo,hi,r,b)=>beam(bronze,[0,lo,zBell],[0,hi,zBell],r,b,24);
    bellMetal(31.24,32.65,.76,.68);
    bellMetal(32.65,32.96,.68,.36);
    for (const h of [31.23,31.33,31.82,32.38,32.62]) bellMetal(h,h+.062,.79-(h-31.22)*.058,.78-(h-31.22)*.058);
    for(let i=0;i<12;i++) {
        const u=i*PI/6;
        beam(bronze,[.758*sin(u),31.34,zBell+.758*cos(u)],[.672*sin(u),32.61,zBell+.672*cos(u)],.034,.034,5);
        const v=u+PI/12;
        for (const y of [32.163,32.278,32.436])
            beam(copper,[.68*sin(v),y,zBell+.68*cos(v)],[.722*sin(v),y,zBell+.722*cos(v)],.047,.032,6);
    }
    beam(bronze,[0,31.74,zBell-.72],[0,31.74,zBell-.82],.19,.173,18);
    beam(copper,[0,31.74,zBell-.82],[0,31.74,zBell-.84],.086,.086,14);
    beam(wood,[.86,31.74,zBell],[1.88,31.74,zBell],.12,.1,12);
    for(const x of [1.06,1.68]) beam(copper,[x,31.77,zBell],[x,33.64,zBell],.017);
    box(dark,1.31,33.77,zBell,.38,.34,4.38);
    block(0,zBell,1.56,1.56,31.19,33.14);
    block(0,zBell,5.75,4.84,33.24,34.19);
    roof(0,34.18,zBell,3.86,3.22,2.02,1);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    w.mesh(geometry,tiles);
}

// Hand-set flagstones with worn arrises. The wind leaves little banks of petals
// against the next riser, while the middle of each step stays relatively clear.
function paving(w) {
    const verts=[],indices=[],colors=[],moisture=[];
    const petals=[],tints=[];
    const {rng}=w;
    const base=new T.Color(), patina=new T.Color(0x788047), color=new T.Color();
    const petalColor=new T.Color(0xffdbdc);
    function slab(x,y,z,width,stone,side) {
        base.copy(stone.color);
        const a=width/2,b=tread*.5-.004,c=.014+rng()*.02;
        const corners=[[-a+c,-b],[-a,-b+c],[-a,b-c],[-a+c,b],[a-c,b],[a,b-c],[a,-b+c],[a-c,-b]];
        const start=verts.length/3;
        // Retain the four original colour samples per corner, then roll the
        // last 12 mm around a quarter circle without consuming new RNG draws.
        const bevel=[];
        for(const dy of [-.32,-.064,-.012,0]) {
            for(let i=0; i<8; i++) {
                let [dx,dz]=corners[i];
                const k=dy===0 ? (.007+rng()*.008) : 0;
                const damp=(dx*side>0?.77:.09)+(dz>0?.15:0);
                const wet=min(1,rng()*damp*1.52);
                color.copy(base).lerp(patina,wet);
                color.multiplyScalar(dy<-.1?.32:.83+rng()*.22);
                if(dy===0){
                    bevel.push({dx,dz,k,wet,shade:color.clone()});
                    continue;
                }
                const n=verts.length/3;
                verts.push(x+dx,y+dy,z+dz);
                moisture.push(wet);
                colors.push(color.r,color.g,color.b);
                if(dy>-.32) {
                    const next=n+(i===7?-7:1);
                    indices.push(n-8,next-8,n, n,next-8,next);
                }
            }
        }
        for(let j=1;j<=3;j++) for(let i=0;i<8;i++){
            const {dx,dz,k,wet,shade}=bevel[i],a=j*PI/6;
            const n=verts.length/3,next=n+(i===7?-7:1),inset=k*(1-cos(a));
            verts.push(x+dx-Math.sign(dx)*inset,y-.012*(1-sin(a)),z+dz-Math.sign(dz)*inset);
            moisture.push(wet);
            colors.push(shade.r,shade.g,shade.b);
            indices.push(n-8,next-8,n,n,next-8,next);
        }
        const top=start+40;
        for(let i=1; i<7; i++) indices.push(top,top+i,top+i+1);
        const count=floor(4+rng()*14);
        for(let i=0;i<count;i++) {
            const px=x+side*(a-.054-(width-.11)*rng()**2);
            const pz=z+b-.048-(tread-.1)*rng()**2;
            const theta=rng()*2*PI, length=.013+.009*rng();
            const l=length*cos(theta), r=length*sin(theta);
            color.copy(petalColor).multiplyScalar(.65+rng()*.46);
            for(const [u,v] of [[0,-1],[-.44,.27],[-.3,.92],[.3,.92],[.44,.27]]) {
                petals.push(px+l*u-r*v,y+.004+rng()*.003,pz+r*u+l*v);
                tints.push(color.r,color.g,color.b);
            }
        }
    }
    function finish(lights) {
        const geo=w.trackGeometry(new T.BufferGeometry());
        geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
        geo.setAttribute('moisture',new T.Float32BufferAttribute(moisture,1));
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const rock=w.mat('stone',0xffffff);
        rock.vertexColors=true;
        rock.onBeforeCompile=shader=>{
            shader.vertexShader='attribute float moisture; varying float dampEdge;\n'+shader.vertexShader
                .replace('#include <begin_vertex>','#include <begin_vertex>\ndampEdge=moisture;');
            shader.fragmentShader='varying float dampEdge;\n'+shader.fragmentShader
                .replace('#include <roughnessmap_fragment>',`
                    #include <roughnessmap_fragment>
                    roughnessFactor*=1.-.32*dampEdge;
                `);
        };
        w.enhanceMicroDetail(rock,{tile:.35,normal:.26,roughness:.82,contrast:.37,range:13});
        lanternSpill(w,lights,rock);
        w.mesh(w.reprojectMetricUV(geo,{scaleU:1.62,scaleV:1.62}),rock);
        const scatter=new T.BufferGeometry(), order=[];
        scatter.setAttribute('position',new T.Float32BufferAttribute(petals,3));
        scatter.setAttribute('color',new T.Float32BufferAttribute(tints,3));
        for(let i=0;i<petals.length/3;i+=5) order.push(i,i+1,i+2, i,i+2,i+3, i,i+3,i+4);
        scatter.setIndex(order);
        scatter.computeVertexNormals();
        w.mesh(scatter,new T.MeshLambertMaterial({vertexColors:true}),false,true);
    }
    return {slab,finish};
}

// The original approach ends above a shallow ravine in the master. A short
// timber crossing joins it to the hall terrace without flattening the valley.
function crossing(w,parts) {
    const {put,timber,iron,bronze,foundation,base,dressed}=parts;
    const rail=w.enhanceMicroDetail(w.mat('wood',0x8d3927),{tile:.39,normal:.17,contrast:.29,range:12});
    const x=-3, z=8.42, length=18.8, angle=.69;
    const s=sin(angle), c=cos(angle);
    const center=(u,v)=>[x+u*c-s*v,z-u*s-c*v];
    const level=v=>.01+.46*v/length+.43*sin(PI*v/length);
    const span=length/8, step=span/12;
    const boards=Array.from({length:7},(_,seed)=>w.plankGeo(3.24,step-.005,.126,{tile:.59,bevel:.0035,seed}));
    const stringer=w.chamferBoxGeo(.25,.36,span+.017,{tile:.62,bevel:.007});
    const apron=dressed(w.chamferBoxGeo(3.4,.7,span,{bevel:.011}));
    for(let j=0;j<96;j++){
        const v=step*(j+.5),h=level(v);
        const pitch=Math.atan2(level(v+step/2)-level(v-step/2),step);
        const [a,b]=center(0,v+.063*sin(pitch));
        put(boards[(j*3+floor(j/6))%7],timber,a,h-.063*cos(pitch),b,
            {yaw:angle,pitch,shade:.87+.11*cos(j*3.821)});
        for(const u of [-1.17,1.17]) {
            const [px,pz]=center(u,v);
            w.beam(iron,[px,h-.012,pz],[px,h+.002,pz],.012,.009,16);
        }
    }
    const [ax,az]=center(0,length-span/2);
    put(apron,foundation,ax,level(length-span/2)-.467,az,
        {yaw:angle,pitch:Math.atan2(level(length)-level(length-span),span)});
    const post=w.chamferBoxGeo(.17,1.3,.17,{bevel:.006,tile:.6});
    const foot=w.chamferBoxGeo(.204,.104,.204,{bevel:.005});
    const collar=w.chamferBoxGeo(.181,.043,.181,{bevel:.004});
    const seat=w.chamferBoxGeo(.213,.029,.213,{bevel:.006});
    const finial=w.giboshiGeo(1.08,48);
    for(const side of [-1,1]) {
        const u=side*1.46;
        for(let j=0;j<=7;j++) {
            const v=j*span,h=level(v);
            const [a,b]=center(u,v);
            const pose={yaw:angle};
            put(post,rail,a,h+.39,b,{...pose,shade:.96+.095*sin(j*2.7+side)});
            put(foot,iron,a,h+.052,b,pose);
            put(collar,bronze,a,h+.12,b,pose);
            put(collar,iron,a,h+1.012,b,pose);
            put(seat,bronze,a,h+1.045,b,pose);
            put(finial,bronze,a,h+1.059,b,pose);
            for(const k of [.06,.42,.92,1.01]){
                const [x0,z0]=center(u-.106,v),[x1,z1]=center(u+.106,v);
                w.beam(bronze,[x0,h+k,z0],[x1,h+k,z1],.013,.013,16);
            }
            w.block(a,b,.21,.21,h-.26,h+1.4);
            if(j===7) break;
            const end=v+span, [e,f]=center(u,end),rise=level(end)-h;
            for(const k of [.42,.92]){
                const r=k>.5?.067:.048;
                w.smoothBeam(rail,[a,h+k,b],[e,h+rise+k,f],r,r,32,{tile:.57,seed:j+k+side,openEnded:true});
                for(const t of [0,1]){
                    const socket=d=>{
                        const q=t+(t?-1:1)*d/span;
                        return [lerp(a,e,q),h+k+rise*q,lerp(b,f,q)];
                    };
                    w.beam(iron,socket(.078),socket(.12),r+.006,r+.006,32);
                    w.beam(bronze,socket(.113),socket(.122),r+.007,r+.007,32);
                }
            }
            for(let t=0;t<1;t+=.125) {
                const [px,pz]=center(u,v+t*span);
                w.block(px,pz,.24,.24,h-.28,h+1.11);
            }
            const [px,pz]=center(u*.8,v+span/2);
            put(stringer,rail,px,h+rise/2-.294,pz,{yaw:angle,pitch:Math.atan2(rise,span)});
        }
    }
    // Fan the abutment out to the straight temple sill. The collision strip
    // uses the same four corners as the stones, including the skew end.
    const left=center(-1.62,length),right=center(1.62,length);
    const corners=[left,right,[-14.02,-8.09],[-18.38,-8.09]];
    for(let j=0;j<4;j++){
        const block=w.chamferBoxGeo(3.24,.75,.68,{bevel:.011});
        const p=block.attributes.position;
        for(let i=0;i<p.count;i++){
            const q=.5+p.getX(i)/3.24,t=(j+.5-p.getZ(i)/.69)/4;
            const [xx,zz]=center((q-.5)*3.24,length);
            p.setXYZ(i,lerp(xx,lerp(-18.38,-14.02,q),t),
                p.getY(i)-.375+lerp(level(length),.488,t),lerp(zz,-8.09,t));
        }
        block.computeVertexNormals();
        w.mesh(dressed(block,7+j),base);
    }
    return (a,b)=>{
        const u=(a-x)*c-(b-z)*s, v=-(a-x)*s-(b-z)*c;
        if(abs(u)<1.62 && v>=0 && v<=length) return level(v);
        if(b<-8.09 || b>left[1]) return -Infinity;
        for(let i=0;i<4;i++){
            const [x0,z0]=corners[i],[x1,z1]=corners[(i+1)%4];
            if((a-x0)*(z1-z0)<(b-z0)*(x1-x0)) return -Infinity;
        }
        return .488;
    };
}

function approach(w,soil,parts) {
    const {block,rng}=w;
    const {put,timber,iron,bronze,dressed,lantern}=parts;
    const stones = [0x91877b,0xa59e94,0xa59b8c,0x9e9991].map(c=>w.mat('stone',c));
    const rock=w.mat('stone',0x73746a);
    const moss=w.mat('moss',0x57614f);
    const wood=w.enhanceMicroDetail(w.mat('wood',0x835335),{tile:.37,normal:.19,contrast:.33,range:13});
    const randomStone=()=>stones[floor(rng()*stones.length)];
    const pavers=paving(w),trailLights=[];
    const core=dressed(w.chamferBoxGeo(3.04,.926,tread-.012,{bevel:.008}),3);
    const kerb=dressed(w.chamferBoxGeo(.182,.54,tread-.009,{bevel:.009}),5);
    const podium=dressed(w.chamferBoxGeo(.91,1.19,.85,{bevel:.011}),8);
    // Split joints deliberately differ on successive treads. Each is inset against
    // the riser, so the landing remains closed even on the tightest bends.
    for(let i=0;i<160;i++) {
        const z=12+tread*(i+.5), x=pathX(z), y=(i+1)*riser;
        const joint=(rng()-.5)*1.18;
        put(core,rock,x,y-.578,z,{shade:.76+.12*cos(i)});
        for(const side of [-1,1]) {
            const b=1.43+rng()*.027;
            pavers.slab(x+(joint+side*b)/2,y-rng()*.012,z,b-side*joint-.009,randomStone(),side);
            put(kerb,rng()<.4?moss:rock,x+side*1.522,y-.32,z,{yaw:i%2*PI,shade:.9+.07*sin(i)});
            if(i%24===12 && z<66) {
                const u=x+side*1.971;
                put(podium,rock,u,y-.46,z);
                trailLights.push(lantern(u,y+.126,z,.94+rng()*.16));
            }
        }
    }
    pavers.finish(trailLights);
    lanternSpill(w,trailLights,wood,rock);
    // Rail shoes and tenoned cedar rails follow each bend on the actual treads.
    const posts=[1,2,3].map(seed=>w.chamferBoxGeo(.125,1.24,.125,{bevel:.005,tile:.58,seed}));
    const shoe=w.chamferBoxGeo(.138,.124,.138,{bevel:.005});
    const cap=w.chamferBoxGeo(.144,.054,.144,{bevel:.014});
    const fold=w.chamferBoxGeo(.154,.015,.154,{bevel:.004});
    const reveal=w.chamferBoxGeo(.139,.007,.139,{bevel:.002});
    const upper=w.profileRailGeo(2.2,.099,.098,{segments:7,bevel:.031,crown:.011,tile:.54,seed:8});
    const lower=w.profileRailGeo(2.2,.079,.076,{segments:6,bevel:.026,crown:.008,tile:.54,seed:9});
    const sleeve=w.profileRailGeo(.033,.106,.107,{bevel:.034,crown:.011,segments:5});
    for(const side of [-1,1]){
        let last;
        for(let i=0;i<=160;i+=2){
            const z=12+tread*i,y=i*riser,x=pathX(z)+side*1.53;
            if(abs(z-22)<1.7){last=null;continue;}
            if(i%4 && last) continue;
            put(posts[i%3],wood,x,y+.32,z,{shade:.98+.09*sin(i*2.62+side)});
            put(shoe,iron,x,y+.174,z);
            put(fold,iron,x,y+.93,z);
            put(reveal,bronze,x,y+.94,z);
            put(cap,iron,x,y+.969,z);
            for(const h of [.36,.83,.967])
                w.beam(bronze,[x-.076,y+h,z],[x+.076,y+h,z],.011,.011,16);
            block(x,z,.14,.14,y-.22,y+.997);
            if(last){
                const [a,b,c]=last;
                const run=hypot(x-a,z-c),length=hypot(run,y-b);
                const yaw=Math.atan2(c-z,x-a),roll=Math.atan2(y-b,run);
                const pose={yaw,roll,sx:length/2.2,shade:.94+.1*cos(i)};
                put(upper,wood,(a+x)/2,(b+y)/2+.83,(c+z)/2,pose);
                put(lower,wood,(a+x)/2,(b+y)/2+.36,(c+z)/2,pose);
                for(const t of [.085/run,1-.085/run])
                    put(sleeve,iron,lerp(a,x,t),lerp(b,y,t)+.83,lerp(c,z,t),{yaw,roll});
                for(let i=0;i<10;i++){
                    const t=i*.1,h=lerp(b,y,t);
                    block(lerp(a,x,t),lerp(c,z,t),.11,.2,h-.12,h+.96);
                }
            }
            last=[x,y,z];
        }
    }
    const landing=dressed(w.chamferBoxGeo(1.166,.409,.47,{bevel:.01}),1);
    for(let j=0;j<8;j++) {
        for(let i=-1;i<=1;i++)
            put(landing,randomStone(),-3+i*1.18,-.184,8.53+j*.477);
    }
    for (const x of [-6.75,.75]) lantern(x,soil(x,8.33),8.33,1.27);
    const ridge=dressed(w.chamferBoxGeo(2,.28,.519,{bevel:.012}),2);
    for(let i=0;i<43;i++) {
        const z=96.31+i*.535, offset=sin(i*.199)*.53;
        put(ridge,randomStone(),offset,29.768,z,{sx:.94+rng()*.115,yaw:(rng()-.5)*.018});
        if(i===11 || i===31) for(const sign of [-1,1])
            lantern(offset+1.95*sign,29.82,z,1);
    }
    // The deck is approached from both the stairway and the uphill wood.
    const boards=Array.from({length:6},(_,seed)=>w.plankGeo(3.995,.212,.18,{tile:.6,seed}));
    for(let i=-23;i<=23;i++)for(const side of [-1,1]){
        const x=i*.218,z=92+side*2;
        put(boards[(i+25+side)%6],timber,x,29.91,z,{yaw:side*PI/2,shade:.81+.11*sin(i*5+side)});
        for(const dz of [-1.925,1.925])w.beam(iron,[x,29.98,z+dz],[x,30.002,z+dz],.011,.009,16);
    }
    const joist=w.chamferBoxGeo(10.22,.56,.21,{tile:.62,bevel:.007});
    for(let i=-4;i<=4;i++)put(joist,timber,0,29.54,92+i*.97,{shade:.62});
    const pillar=w.chamferBoxGeo(.178,1.53,.178,{bevel:.006,tile:.57});
    const hood=w.chamferBoxGeo(.202,.064,.202,{bevel:.017});
    const trim=w.chamferBoxGeo(.214,.016,.214,{bevel:.004});
    const handrail=w.profileRailGeo(1.54,.14,.135,{tile:.57,crown:.019});
    function summitPost(x,z){
        put(pillar,wood,x,30.31,z);
        put(trim,bronze,x,31.063,z);
        put(hood,iron,x,31.097,z);
        put(trim,iron,x,30.015,z);
        for(const h of [30.37,30.953])
            w.beam(bronze,[x-.096,h,z],[x+.096,h,z],.016,.016,16);
    }
    for(const side of [-1,1]) {
        for(let i=0;i<6;i++) {
            const z=88.16+i*1.54;
            summitPost(side*5,z);
            if(i>0)for(const y of [30.37,30.953])put(handrail,wood,side*5,y,z-.77,{yaw:PI/2});
        }
        for (const z of [88.16,95.86]) {
            const opening=2.37,mid=(opening+5)*.5,bay=mid-opening;
            for (const x of [opening,mid]) {
                summitPost(x*side,z);
                for(const y of [30.37,30.953])put(handrail,wood,(x+bay/2)*side,y,z,{sx:bay/1.54});
            }
            block(mid*side,z,5.2-opening,.16,29.5,31.09);
        }
        block(side*5,92,.16,7.86,29.5,31.09);
    }
    return (x,z)=>{
        if(abs(x)<5.11 && abs(z-92)<=4) return 30;
        if(abs(x)<2.91 && abs(z-zBell)<2.55) return 30.22;
        if(abs(x)<1.5 && z>96 && z<zBell-2.55) return z<zBell-3?29.908:30.045;
        if(z>=12 && z<88 && nearRoad(x,z)<1.6) return riser*Math.ceil(stepAt(z));
        if(abs(x+43)<7.35 && abs(z-128)<=6.39)return 29.13;
        if(abs(x+43)<2.17 && z>134.39 && z<136.46)return 28+riser*Math.ceil((136.46-z)/.346);
        return soil(x,z);
    };
}

function undergrowth(w,soil) {
    const {rng}=w;
    const stones = new T.IcosahedronGeometry(1,2);
    const p=stones.attributes.position;
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const s=.87+.09*sin(x*4+y*2+z*3)+.056*cos(z*7+x*3-y*4);
        p.setXYZ(i,x*s,y*s,z*s);
    }
    // Keep the smooth vertex normals across the duplicated UV seam.
    const patches=new T.InstancedMesh(stones,w.mat('moss',0x797768),548+480);
    const {geo,material}=fern(w);
    const fans=new T.InstancedMesh(geo,material,548*9+480*6);
    const obj = new T.Object3D(), color=new T.Color();
    let n=0;
    for(let i=0;i<patches.count;i++) {
        const sign=rng()>.5?1:-1;
        let z=14+73*rng();
        let x=pathX(z) + sign*(1.96+7*rng()**1.48);
        if(i<95) {
            z=96.7+21.8*rng();
            x=sin((z-96.31)*.37)*.53+sign*(1.66+6*rng()**1.49);
        }
        if(i>=95&&i<163) {
            z=8.91+7.2*rng();
            x=-3+sign*(2.53+6.35*rng());
        }
        const outer=i>=548;
        if (outer) {
            z=14+71*rng();
            x=pathX(z)+sign*(6.1+14.4*rng());
            if (i>966) {
                z=-9+rng()*19;
                x=-3+sign*(8+6.8*rng());
            }
        }
        const r=.12+rng()**1.3*(outer?.47:.65);
        obj.position.set(x,soil(x,z)-r*.27,z);
        obj.rotation.set(.7*rng(),PI*rng(),.4*rng());
        obj.scale.set(r,r*(.5+.78*rng()),r*1.24);
        obj.updateMatrix();
        patches.setMatrixAt(i,obj.matrix);
        patches.setColorAt(i,color.setScalar(.58+.41*rng()));
        const phase=rng()*PI*2;
        for(let j=0;j<(outer?6:9);j++) {
            const a=phase+j*2.399, u=x+sin(a)*.89*r,v=z+cos(a)*.89*r;
            obj.position.set(u,soil(u,v)-.028,v);
            obj.rotation.set(-rng()*.52,a,.54*rng()-.27,'YXZ');
            const scale=.17+rng()*.56;
            obj.scale.set(scale,scale,scale);
            obj.updateMatrix();
            fans.setMatrixAt(n,obj.matrix);
            fans.setColorAt(n++, color.setScalar(.44+.46*rng()));
        }
    }
    patches.castShadow=patches.receiveShadow=fans.receiveShadow=true;
    const first=w.scene.children.length;
    staticPatches(w,patches,10);
    const stonesEnd=w.scene.children.length-first;
    staticPatches(w,fans,10);
    forestFloor(w,soil);
    // In the summit panorama each grass blade, fallen petal and fern
    // leaflet is subpixel. Cull just this ground layer in 10 m patches.
    const details=w.scene.children.slice(first);
    for (const group of details) group.computeBoundingSphere();
    return (time,camera)=>{
        const range=min(35,18*camera.projectionMatrix.elements[5]);
        for(let i=0;i<details.length;i++){
            const group=details[i];
            group.visible=group.boundingSphere.distanceToPoint(camera.position)<(i<stonesEnd?range*2:range);
        }
    };
}

// Short sedges grow in colonies. Each blade has a darker base, folded tip and
// independent lean. A second layer of dry leaves and blossoms hugs the actual slope.
function forestFloor(w,soil) {
    const {rng}=w;
    const blades=[],colors=[],indices=[];
    for(let j=0;j<13;j++) {
        const a=j*2.4, x=sin(a), z=cos(a), spread=.06+rng()*.17;
        const h=.13+.19*rng(), width=.007+.013*rng(), k=blades.length/3;
        for(const [r,y,b,l] of [[.04,-.055,-1,.2],[.04,-.055,1,.27],[spread*.6,h*.72,-.78,.8],
            [spread*.6,h*.72,.92,.88],[spread*1.57,h*(.65+rng()*.57),0,1.3]]) {
            blades.push(r*x+b*z*width,y,r*z-b*x*width);
            colors.push(l,l,l*.92);
        }
        indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    const grass=new T.InstancedMesh(tuft,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),7800);
    const leaf=new T.BufferGeometry();
    leaf.setAttribute('position',new T.Float32BufferAttribute([0,0,-1,-.62,0,.22,-.3,0,.96,.29,0,1,.6,0,.26],3));
    leaf.setIndex([0,1,2,0,2,3,0,3,4]);
    leaf.computeVertexNormals();
    const litter=new T.InstancedMesh(leaf,new T.MeshLambertMaterial({side:T.DoubleSide}),46800);
    const obj=new T.Object3D(), shade=new T.Color();
    let g=0,l=0;
    for(let i=0;i<1300;i++) {
        const s=rng()>.5?1:-1;
        let z=15+69*rng(), x=pathX(z)+s*(2.7+18.3*rng());
        if (i<215) {
            z=96.9+29*rng();
            x=s*((z>118.4?4:2.65)+12*rng());
        } else if (i<404) {
            z=-11+22*rng();
            x=-3+s*(8.2+rng()*12);
        }
        const scale=.52+.87*rng(), faded=rng()>.78;
        for(let j=0;j<6;j++) {
            const u=x+rng()*1.6-.8,v=z+rng()*1.6-.8;
            obj.position.set(u,soil(u,v)-.01,v);
            obj.rotation.set(.36*rng()-.18,PI*2*rng(),.32*rng()-.16);
            obj.scale.setScalar((.4+.7*rng())*scale);
            obj.updateMatrix();
            grass.setMatrixAt(g,obj.matrix);
            grass.setColorAt(g++,shade.setHex(faded?0xa38d64:0x7d8c51).multiplyScalar(.45+rng()*.61));
        }
        const blush=rng()<.69;
        for(let j=0;j<36;j++) {
            const u=x+2.8*(rng()+rng()-1),v=z+2.8*(rng()+rng()-1);
            const y=soil(u,v), b=.026, a=rng()*2*PI;
            const petal=blush && rng()<.84;
            obj.position.set(u,y+.009,v);
            obj.rotation.set(0,a,0);
            obj.scale.setScalar(petal?.014+.012*rng():.027+.03*rng());
            obj.updateMatrix();
            // Shear each little polygon to match both slopes, even on steep banks.
            const dx=(soil(u+b,v)-soil(u-b,v))/(2*b),dz=(soil(u,v+b)-soil(u,v-b))/(2*b);
            const m=obj.matrix.elements;
            m[1]=m[0]*dx+m[2]*dz;
            m[9]=m[8]*dx+m[10]*dz;
            litter.setMatrixAt(l,obj.matrix);
            litter.setColorAt(l++,shade.setHex(petal?0xf9d6d7:0xae8058).multiplyScalar(.36+rng()*.7));
        }
    }
    grass.receiveShadow=litter.receiveShadow=true;
    staticPatches(w,grass,10);
    staticPatches(w,litter,10);
}

function forest(w,soil,shade) {
    // Keep the positions independent of random choices inside the branch generator.
    let seed=707;
    const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const roots=[];
    const palette=[0xfff2f2,0xffe7e9,0xf6d7de,0xffefe8,0xf4cbd4,0xd6a6b4,0xeac8cf];
    const cedar=[0x36555d,0x446459,0x33515a,0x506a5d,0x406169];
    const pick=colors=>colors[floor(rand()*colors.length)];
    const rows=[];
    const plant=(x,z,h,pink,detail,frame=false)=>{
        const y=soil(x,z);
        if(!frame && x>0 && x<15 && z>60 && z<78) {
            const d=92-z;
            h=min(h,max(4.25,31.58-y-d*(.039+.035*sin(x*2.3))));
            pink=true;
            if(x<11.8) detail=2;
        }
        if(!frame && z>7 && z<87) {
            const d=92-z;
            const spread=(pink?.53:.26)*h;
            const edge=abs(x)-.37*d-spread;
            const window=1-ease(-.4,.66,edge);
            h=lerp(h,min(h,(31.58-d*.265-y)*.91),window);
            if(h<2.8) return;
        }
        roots.push([x,z,h*(pink?.39:.24)]);
        rows.push([pink?'sakura':'cedar',x,y-.12,z,h,pick(pink?palette:cedar),detail]);
    };

    for(const [x,z,h,c] of [[-24,-7,8,0xffb3c4],[-7.2,-6.3,7.1,0xffefe9]]){
        w.tree('cherry',x,-.7,z,h,c,2);
    }
    // Older cherries arch over the lee side of the stone approach.
    for (const [x,z,h] of [
        [-7.1,93.5,7.2],[6.45,94,8.1],[4.53,102,9.7],[-4.56,105,8],[-7.36,84,7],
        [6.1,81,4.18],[-8.6,77,8.6],[9.6,73,7.7],[-10.4,71,8.7],[-9.4,62,8.2],
        [13.5,53,7.8],[-8.3,55,7.8],[-6.8,48,8.8],[-2.6,44,7.4],[7.95,42,8.6],
        [.65,37,8.7],[8.89,35.1,7.69],[7.21,29.3,8],[-4.4,29,9.1],
        [-6.6,19,8.74],[1.8,17.1,9],[-15.83,17.97,8.8],[5.45,13.2,7.8],
        [-18.6,3,10.5],[10.35,-6.63,8.2],[6.39,113,9.6],[-6.77,111,8.3],
        [12.41,59,7.81],[9.84,48,7.12],[19.2,40.1,9.1],[14.8,34.1,8.5]
    ]) plant(x,z,h,true,2);
    // The windward cherries frame the lower right of the original panorama.
    // Avoid pruning their tops to the central sightline through the stairs.
    plant(7.55,76.7,8.6,true,2,true);
    plant(10.8,71,9.65,true,2,true);
    const candidates=[];
    function populate(x0,x1,z0,z1,spacing) {
        for(let j=z0; j<z1; j+=spacing) for(let i=x0; i<x1; i+=spacing) {
            const x=i+(.1+.8*rand())*spacing, z=j+(.1+.8*rand())*spacing;
            const d=92-z;
            const near=abs(x)<50 && z>-60 && z<134;
            if(near && spacing>5 || spacing>10 && abs(x)<152 && z<260) continue;
            if(spacing>10 && hypot(x,z)>860)continue;
            if(near && z>9 && z<104 && nearRoad(x,z)<(z>85?6.25:3.16)) continue;
            if(z>98 && z<zBell+5 && abs(x)<5.5) continue;
            if(z>6 && z<17 && abs(x+5)<11) continue;
            if(sites.some(([u,v,,a,b])=>abs(x-u)<a+1.14 && abs(z-v)<b+1.14)) continue;
            if(near && roots.some(([u,v])=>hypot(x-u,z-v)<3.9)) continue;
            const patch=.62*sin(.08*x+.04*z) + .45*cos(.123*x-.033*z) + .31*sin(.16*z+.14*x);
            let pink=patch+rand()*.62>.43;
            if(near && x>8 && z<88) pink=rand()<.88;
            const y=soil(x,z);
            let h=(pink?7.6:10.2)*(.84+.37*rand())*max(1,spacing*.128);
            if(!pink) h*=1-.25*ease(75,311,d);
            // The approach opens onto a narrow view of the ridge and temple.
            if(z>7 && z<92 && x>-.22*d-2.1 && x<.145*d+1.75) {
                const visible=31.58-d*.259-y;
                if (visible<4) continue;
                pink=true;
                h=min(visible, h);
            }
            const priority=near?min(hypot(x,z),nearRoad(x,z)+max(0,z-104)+max(0,7-z)):500;
            candidates.push([x,z,h,pink,priority]);
        }
    }
    populate(-48,48,10,134,3.79);
    populate(-152,152,5,260,6.7);
    populate(-860,860,8,855,11.4);
    for(let i=0;i<4400;i++){
        const a=i*2.39996,r=440+rand()*770;
        const x=cos(a)*r,z=sin(a)*r;
        if(z>8 || abs(x)<345+.5*(92-z))continue;
        plant(x,z,17+19*rand(),rand()<.28,0);
    }
    candidates.sort((a,b)=>a[4]-b[4]);
    candidates.forEach(([x,z,h,pink],i)=>plant(x,z,h,pink,i<122?1:0));
    for(const tree of rows) {
        const [,x,,z]=tree;
        if (hypot(x+8.7,z-11.6)<4 || z<7) continue;
        w.tree(...tree);
    }
    if(w.ultra){
        // These are the original trees: retain their branch seeds and flower
        // sprays. Carry the large root flares farther down the actual slope.
        const bark=agedBark(w), data=new MeshData();
        bark.normalMap=w.texture('bark-n',1.88,2.32);
        const weather=bark.onBeforeCompile;
        bark.onBeforeCompile=shader=>{
            weather(shader);
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
                #include <map_fragment>
                vec3 fissures=texture2D(map,vMapUv*vec2(2.,3.1)).rgb;
                diffuseColor.rgb*=.81+.68*fissures;
            `);
        };
        w.enhanceMicroDetail(bark,{tile:.36,normal:.26,roughness:.87,contrast:.39,range:13});
        for(const [kind,x,y,z,h,,detail] of rows){
            if(kind!=='sakura'||detail!==2||z<28||z>44||nearRoad(x,z)>6) continue;
            data.ground=y;
            for(let i=0;i<5;i++){
                const a=i*2.4+x,r=h*(.092+.018*cos(i+z));
                const path=[[0,.46],[.21,.23],[.46,.072],[.78,.018],[1,-.117]].map(([t,lift])=>{
                    const bend=a+.24*sin(t*PI+x);
                    const u=x+r*t*cos(bend),v=z+r*t*sin(bend);
                    return new T.Vector3(u,soil(u,v)+lift,v);
                });
                roundedLimb(data,path,[.102,.125,.089,.052,.015],14);
            }
        }
        w.mesh(data.geometry(),bark);
    }
    shade(roots);
}

// Rigid placement of Blender F080 (Y up after glTF conversion). The temple
// threshold sits at the foot of the existing stairs and the eye on the deck.
const size=1.35, tilt=-.053;
const asset=file=>sceneAssetUrl('06_yoshino',file);
function place(group) {
    group.position.set(0,31.58,92);
    group.scale.setScalar(size);
    group.rotation.x=tilt;
    group.updateMatrixWorld(true);
}

// Bucket the actual decoded triangles in x/z, including quantization and
// placement. Stairs and the GLB overlap along the edge of the walkable apron.
function surfaceIndex() {
    const bins=new Map(), key=(i,j)=>i*65536+j;
    const read=(x,z)=>{
        const bin=bins.get(key(floor(x/6),floor(z/6)));
        let y=-Infinity;
        if(bin) for(const [a,b,c,d] of bin) {
            const u=((x-a.x)*(c.z-a.z)-(z-a.z)*(c.x-a.x))/d;
            const v=((z-a.z)*(b.x-a.x)-(x-a.x)*(b.z-a.z))/d;
            if(u>=-1e-5 && v>=-1e-5 && u+v<=1.00001) y=max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
        }
        return y;
    };
    read.index=node=>{
        const {index,attributes:{position}}=node.geometry;
        const p=Array.from({length:position.count},(_,i)=>
            new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
        for(let k=0;k<index.count;k+=3) {
            const a=p[index.getX(k)],b=p[index.getX(k+1)],c=p[index.getX(k+2)];
            if(max(a.z,b.z,c.z)<-472) continue;
            const d=(b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z);
            if(abs(d)<1e-8) continue;
            const tri=[a,b,c,d];
            for(let i=floor(min(a.x,b.x,c.x)/6);i<=floor(max(a.x,b.x,c.x)/6);i++)
                for(let j=floor(min(a.z,b.z,c.z)/6);j<=floor(max(a.z,b.z,c.z)/6);j++) {
                    const id=key(i,j);
                    if(!bins.has(id)) bins.set(id,[]);
                    bins.get(id).push(tri);
                }
        }
    };
    return read;
}

// The survey supplies roots and species only. Like the original hillside,
// each instance has a leader, forks and overlapping sprays in three axes.
// Coordinates are normalized by height, so culling sees the actual crown.
function groveCrown(pine, fine){
    const points=[],uv=[],indices=[],tips=[];
    function vertex(p,u,v,light){
        points.push(...p);
        uv.push(u,v);
        tips.push(light);
    }
    function limb(a,b,r,s){
        const first=points.length/3;
        for(let i=0;i<3;i++){
            const t=i*2*PI/3,dx=cos(t),dz=sin(t);
            for(const [p,w] of [[a,r],[b,s]])
                vertex([p[0]+w*dx,p[1],p[2]+w*dz],-1,0,.75+.2*dx);
            const j=first+2*i,k=first+2*((i+1)%3);
            indices.push(j,k,j+1,k,k+1,j+1);
        }
    }
    function spray(p,a,pitch,width,height,tile,light){
        const start=points.length/3;
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
            const x=u*width,d=-v*height*sin(pitch);
            vertex([p[0]+d*sin(a)+x*cos(a),p[1]+v*height*cos(pitch),p[2]+d*cos(a)-x*sin(a)],
                (.5+.49*u+tile%2)*.5,(.5+.49*v+(tile<2?1:0))*.5,light*(1+.21*v));
        }
        indices.push(start,start+1,start+2,start,start+2,start+3);
    }
    const fork=[.023,.27,-.013];
    limb([0,-.085,0],fork,.021,.014);
    limb(fork,[-.016,pine?.86:.79,.017],.014,.003);
    if(pine){
        for(let i=0;i<22;i++){
            const t=i/22,a=i*2.39996,r=.164*(1-.69*t);
            spray([.44*r*sin(a),.26+.67*t,.44*r*cos(a)],a,.63*sin(5*a),r,r*1.42,3,.78+.43*t);
        }
        for(let i=0;i<4;i++){
            const a=2.4*i;
            spray([-.014,.84-.013*i,.014],a,.17*sin(a),.049+.008*i,.19,3,1.12);
        }
    }else{
        for(let i=0;i<9;i++){
            const a=i*2.39996,t=i/8,r=(.33+.056*sin(4*a))*(1-.70*t);
            const bud=[r*sin(a),.51+.33*t+.064*cos(5*a),r*cos(a)];
            if(fine)limb([.023-.035*t,.27+.36*t,-.013+.032*t],bud,.012,.003);
            // Alternate ascending sprays with flatter ones over the same
            // joint. The top of the canopy stays closed on an overflight.
            for(let j=0;j<4;j++){
                const b=a+1.78*j,h=.137+.033*cos(7*b),d=j===3?-.086:.10;
                const p=[bud[0]+d*sin(b),bud[1]+.057*sin(3*b),bud[2]+d*cos(b)];
                spray(p,b,[.22,1.19,-.62,.82][j],h*1.31,h,2,.80+.18*cos(11*b));
                if(fine && j<2)spray([p[0],p[1]+.048,p[2]],b+.68,j?.99:.32,.113,.109,1,.92);
            }
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('tip',new T.Float32BufferAttribute(tips,1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function woodland(w) {
    // The shared spring texture includes the procedural five-petal fans.
    // Its mipmaps contain premultiplied pigment and fractional coverage.
    const material=new T.ShaderMaterial({
        side:T.DoubleSide,alphaToCoverage:w.ultra,
        uniforms:{atlas:{value:w.foliageAtlas},...airUniforms(w)},
        vertexShader:`
            varying vec2 st;
            varying vec3 tint,air;
            varying float haze,facing;
            varying vec4 vapor;
            attribute float tip;
            ${valleyAir}
            void main(){
                st=uv;
                vec4 world=instanceMatrix*vec4(position,1.);
                vec3 root=instanceMatrix[3].xyz;
                world.x+=position.y*position.y*.038*sin(mistTime*1.3+root.x*.4);
                gl_Position=projectionMatrix*viewMatrix*world;
                float top=smoothstep(.24,.94,position.y);
                // Fade a branch when seen edge-on, preserving the solid
                // forks and exposing the next layer of fans underneath.
                vec3 axis=normalize(mat3(instanceMatrix)*normal);
                facing=abs(dot(axis,normalize(cameraPosition-world.xyz)));
                vec3 radial=normalize(world.xyz-root-instanceMatrix[1].xyz*.61+vec3(.0,.12,.0));
                float key=.5+.5*dot(sunDir,radial);
                vec3 ambient=mix(vec3(.36,.41,.55),vec3(1.18,1.12,1.06),key);
                // Low sun grazes the rounded, overlapping crowns. After sunset
                // only their upper fans catch the cool directional key.
                float moon=smoothstep(.20,.65,nightMix);
                vec3 peach=vec3(.65,.36,.35)+sunColor*(.32+.58*key*top);
                vec3 silver=vec3(.116,.16,.333)+sunColor*(.054+.24*key*top);
                vec3 light=mix(mix(vec3(1.06,1.028,.98),peach,duskMix),silver,moon);
                tint=instanceColor*ambient*tip*(.32+1.03*top)*light;
                if(uv.x<0.)tint=vec3(.084,.054,.051)*light*tip;
                vapor=valleyFog(root+instanceMatrix[1].xyz*.62);
                vapor.a*=.8;
                float range=distance(cameraPosition,world.xyz);
                haze=1.-exp(-(.00033+.00018*duskMix+.00012*moon)*range);
                air=mix(vec3(.28,.32,.39),vec3(.17,.19,.28),smoothstep(0.,132.,root.y))*light;
                air=mix(air,vec3(.54,.225,.20),duskMix);
                air=mix(air,vec3(.064,.078,.21),moon);
            }`,
        fragmentShader:`
            varying vec2 st;
            varying vec3 tint,air;
            varying float haze,facing;
            varying vec4 vapor;
            uniform sampler2D atlas;
            void main(){
                vec4 bloom=texture2D(atlas,st,.18);
                vec3 color=tint;
                float alpha=1.;
                if(st.x>=0.){
                    alpha=smoothstep(.11,.68,bloom.a)*smoothstep(.10,.44,facing);
                    if(alpha<${w.ultra?'.04':'.42'})discard;
                    vec3 petal=bloom.rgb/max(.01,bloom.a);
                    color*=mix(vec3(.42),petal*petal,.80);
                }
                gl_FragColor=vec4(mix(mix(color,air,haze),vapor.rgb,vapor.a),alpha);
            }`
    });
    w.glbResources.add(material);
    const stands=[],coarse=groveCrown(false,false),fine=groveCrown(false,true),cedar=groveCrown(true,false);
    for(const g of [coarse,fine,cedar])w.glbResources.add(g);
    w.load(loadBin(asset('grove.bin'),w).then(bytes=>{
        const records=new Int16Array(bytes);
        const trees=[[],[]],placement=new T.Group();
        place(placement);
        const p=new T.Vector3(),scale=new T.Vector3(),c=new T.Color();
        for(let i=0;i<records.length;i+=4) {
            const x=records[i]/50,z=-(records[i+1]+30000)/50,y=records[i+2]/50;
            const code=records[i+3]&32767,phase=(code%4096)/4096,id=code>>12;
            p.set(x,y,z).applyMatrix4(placement.matrixWorld);
            if(p.z>1 && abs(p.x)<22 && p.z<25 || p.z<=1 && p.z>-9 && abs(p.x+10-p.z*.825)<3.7)continue;
            const spur=sin(x*.109+z*.052)+.76*cos(z*.169-x*.047)+.48*sin(x*.31-z*.21);
            const pine=id>=4 || spur+.62*phase>1.87;
            const h=(pine?17.2:id<2?11.8:14.2)*(.84+.37*((phase*31.7)%1));
            const width=.915+.407*phase;
            const m=new T.Matrix4().makeRotationY(phase*2*PI);
            m.scale(scale.set(h*width,h,h*(1.15-.23*phase))).setPosition(p);
            const wash=.80+.32*phase+.105*cos(x*.19+z*.13)+.076*spur;
            const variety=phase*17.7%1;
            if(pine)c.setRGB(.089,.158+.033*variety,.149+.048*phase);
            else c.setRGB(.71,.50+.23*variety,.55+.2*variety);
            trees[+pine].push([m,c.clone().multiplyScalar(wash)]);
            if(p.z>-475)w.block(p.x,p.z,.49,.49,p.y-.4,p.y+(pine?10:3));
        }
        for(const [i,geometry] of [coarse,cedar].entries()){
            const batch=new T.InstancedMesh(geometry,material,trees[i].length);
            trees[i].forEach(([transform,tint],j)=>{
                batch.setMatrixAt(j,transform);
                batch.setColorAt(j,tint);
            });
            const first=w.scene.children.length;
            batch.renderOrder=2;
            staticPatches(w,batch,140);
            for(const patch of w.scene.children.slice(first)){
                patch.computeBoundingSphere();
                patch.boundingSphere.radius+=3;
                if(!i)stands.push(patch);
            }
            batch.dispose();
        }
    }));
    return camera=>{
        const focal=540*camera.projectionMatrix.elements[5];
        for(const patch of stands){
            const px=14*focal/max(1,patch.boundingSphere.distanceToPoint(camera.position));
            patch.geometry=px>(patch.geometry===fine?72:86)?fine:coarse;
        }
    };
}

// Evaluate the same density at terrain and canopy samples. The camera ray
// stops at the actual surface, so ridges occlude the mist without alpha planes.
const valleyAir=`
    uniform sampler2D valleyNoise;
    uniform float mistTime,duskMix,nightMix;
    uniform vec3 sunColor,sunDir;
    vec4 valleyFog(vec3 surface){
        vec3 ray=surface-cameraPosition;
        float distanceToEye=length(ray);
        float pitch=abs(ray.y)/max(distanceToEye,.01);
        float bank=4.+.012*max(0.,-surface.z)+3.*sin(surface.x*.024+surface.z*.012);
        float depth=bank-surface.y;
        float weight=smoothstep(45.,170.,distanceToEye)*(1.-smoothstep(545.,950.,distanceToEye));
        if(weight<.001 || depth< -26.)return vec4(0.);
        float t=clamp((cameraPosition.y-bank)*ray.y/(-ray.y*ray.y-480.),.46,1.);
        vec3 p=mix(cameraPosition,surface,t)*vec3(.0038,.008,.0051);
        p.x-=mistTime*.0019;
        vec2 drift=textureLod(valleyNoise,p.xz+.31*p.y,0.).rg-.5;
        vec2 q=p.xz+drift*.21;
        float n=.53*textureLod(valleyNoise,q,0.).g+
            .27*textureLod(valleyNoise,q.yx*2.09-p.y*.38+mistTime*.001,0.).r+
            .14*textureLod(valleyNoise,4.27*q+vec2(p.y,-p.y),0.).g+
            .06*textureLod(valleyNoise,8.8*q+.34*p.y,0.).r;
        float column=smoothstep(-12.,12.,depth+26.*(n-.5));
        float veil=weight*column*(.063+.27*smoothstep(.28,.78,n))*(1.-.59*smoothstep(.18,.78,pitch));
        float gold=smoothstep(-.16,.46,-ray.x/max(distanceToEye,1.)+.53*drift.x);
        vec3 scatter=mix(vec3(.55,.65,.81),vec3(.77,.70,.68),gold)*sunColor;
        // Light the rolling upper surface of the fog; keep the gullies cool.
        float crest=smoothstep(.24,.81,n+.16*(1.-column));
        float forwardSun=max(0.,dot(ray,sunDir)/max(distanceToEye,1.));
        float rim=crest*(.37+.63*pow(forwardSun,6.));
        vec3 sunset=vec3(.34,.135,.18)+sunColor*(.30+1.06*rim);
        vec3 violet=mix(vec3(.048,.063,.175),vec3(.156,.17,.355),crest);
        scatter=mix(mix(scatter,sunset,duskMix),violet,smoothstep(.20,.65,nightMix));
        return vec4(scatter*(.73+.43*n),veil);
    }
`;
function airUniforms(w){
    return {valleyNoise:w.sky.noiseMap,mistTime:w.clock,sunDir:w.sunDir,sunColor:w.sunColor,
        duskMix:w.duskMix,nightMix:w.nightMix};
}
function ridgeFog(w,mat){
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,airUniforms(w));
        shader.vertexShader=valleyAir+'varying vec4 vapor;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vapor=valleyFog((modelMatrix*vec4(position,1.)).xyz);
        `);
        shader.fragmentShader='varying vec4 vapor;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight=mix(outgoingLight,vapor.rgb,vapor.a);
            #include <opaque_fragment>
        `);
    };
}
function valley(w) {
    w.dome.fragmentShader=`
        uniform vec3 zenith,horizon,sunColor,sunDir;
        uniform sampler2D noiseMap;
        uniform float dawn,time;
        varying vec3 ray;
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y+.053);
            float r=distance(d,normalize(vec3(-.214,.064,-.966)));
            float wisps=texture2D(noiseMap,d.xy*vec2(.76,2.4)+time*.0006).g;
            vec3 sky=mix(horizon,zenith,smoothstep(.0,.54,h));
            float solar=distance(d,sunDir);
            sky+=sunColor*solarEnergy*(.54*exp(-solar*6.)+duskMix*(
                2.2*exp(-solar*27.)+vec3(11.,15.,17.)*(1.-smoothstep(.008,.009,solar))));
            vec3 pearl=mix(vec3(1.41,1.08,.91),vec3(.17,.36,.65),smoothstep(.0,.30,h));
            pearl+=vec3(1.,.55,.16)*(2.4*exp(-r*7.)+11.*exp(-r*38.));
            gl_FragColor=vec4(mix(sky,pearl,dawn)*(.93+.14*wisps),1.);
        }`;
}

// Petals and copper leaves use the master cross-sections, point colours and
// quaternions. Keep the bark, pedicels and all eight batches on one wind pivot.
function blossom(w) {
    const wind=new T.Group(), limb=new T.Group(), tree=new T.Group();
    place(tree);
    tree.add(wind);
    wind.position.set(2.46,-.94,-3.74);
    wind.add(limb);
    limb.position.copy(wind.position).negate();
    w.scene.add(tree);
    // The master bough ends just outside the film gate. Carry its trunk
    // down to the slope for free-look and flight past the deck.
    const trunk=w.mat('wood',0x533329,1,3);
    w.beam(trunk,[3.32,30.04,87.02],[4.25,29.36,86.7],.056,.145,9);
    w.beam(trunk,[4.25,29.36,86.7],[5.58,28.5,86.1],.145,.186,9);
    w.beam(trunk,[5.58,28.5,86.1],[5.92,w.soil(5.92,85.82)-.5,85.82],.186,.29,10);
    w.block(5.8,86,.46,.46,w.soil(5.92,85.82)-.5,28.67);
    const rest=new T.Euler();
    w.load(loadBin(asset('spray.bin'),w).then(bytes=>{
        const data=new Float32Array(bytes), count=782;
        rest.set(data[0],data[2],-data[1],'YZX');
        const flowers=new T.Group();
        flowers.rotation.x=-PI/2;
        limb.add(flowers);
        let offset=3+8*count;
        for(let kind=0;kind<8;kind++) {
            const cols=5;
            const n=kind<4 ? 180 : kind===4 ? 88 : 55;
            const xyz=[], rgb=[], indices=[];
            for(let i=0;i<n;i++,offset+=4) {
                xyz.push(...data.subarray(offset,offset+3));
                const t=data[offset+3];
                if(kind<4) rgb.push(.85+.51*t,.13+1.03*t*t,.18+1.12*t*t);
                else if(kind===4) rgb.push(.54,.08,.09);
                else rgb.push(.13+.31*t,.018+.099*t,.007+.03*t);
                if(kind<4) {
                    const k=i%36, a=[0,2,3,4,5].indexOf(k%6), b=[0,2,4,5].indexOf(floor(k/6));
                    if(a>0 && b>0) {
                        const left=i-(a===1?2:1), above=b===3?6:12;
                        indices.push(left-above,left,i,left-above,i,i-above);
                    }
                } else if(kind===4) {
                    const base=i<54 ? 0 : 54, k=i-base;
                    if(k<32) {
                        const j=i-k%8+(k+1)%8;
                        if(k<24) indices.push(i,j,j+8,i,j+8,i+8);
                        if(k<8) indices.push(base+32,j,i,base+33,i+24,j+24);
                    } else if(i>=34 && i<54 && (i-34)%4===0) indices.push(i,i+1,i+2,i,i+2,i+3);
                } else if(i%cols && i>=cols)
                    indices.push(i-cols-1,i-1,i,i-cols-1,i,i-cols);
            }
            const geo=new T.BufferGeometry();
            geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
            geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
            if(kind<4) {
                // Backlight passes through the thin petal but not its calyx.
                mat.onBeforeCompile=shader=>{
                    shader.uniforms.keyDir=w.sunDir;
                    shader.uniforms.keyColor=w.sunColor;
                    shader.uniforms.power=w.sunPower;
                    shader.uniforms.nightMix=w.nightMix;
                    shader.uniforms.duskMix=w.duskMix;
                    shader.fragmentShader='uniform vec3 keyDir,keyColor; uniform float power,nightMix,duskMix;\n'+shader.fragmentShader
                        .replace('#include <opaque_fragment>',`
                            vec3 key=normalize(mat3(viewMatrix)*keyDir);
                            float through=max(0.,-dot(normal,key));
                            float edge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
                            outgoingLight+=keyColor*power*diffuseColor.rgb*(.32*through+.21*edge);
                            outgoingLight+=diffuseColor.rgb*(.12+.28*edge)*(
                                keyColor*duskMix+vec3(.32,.42,.88)*smoothstep(.2,.65,nightMix));
                            #include <opaque_fragment>`);
                };
            }
            const batch=new T.InstancedMesh(geo,mat,count);
            const obj=new T.Object3D();
            batch.count=0;
            for(let i=3;i<3+8*count;i+=8) {
                if(data[i]!==kind) continue;
                obj.position.fromArray(data,i+1);
                obj.quaternion.fromArray(data,i+4);
                obj.updateMatrix();
                batch.setMatrixAt(batch.count++,obj.matrix);
            }
            flowers.add(batch);
        }
        if(offset!==data.length) throw Error('Unexpected Yoshino flower layout');
    }));
    return {limb,update(t,camera){
        tree.visible=camera.position.distanceToSquared(tree.position)<101**2;
        wind.rotation.set(rest.x+.003*sin(2*t),rest.y+.004*sin(t*1.9),rest.z+.002*sin(t*3.1),'YZX');
    }};
}

export function build(w) {

    const {soil,shade}=mountain(w);
    w.soil=soil;
    const parts=joinery(w);
    const path=approach(w,soil,parts);
    const bridge=crossing(w,parts);
    carpentry(w,parts);
    parts.finish();
    const details=undergrowth(w,soil);
    forest(w,soil,shade);

    const terrain=surfaceIndex();
    const ground=(x,z)=>max(path(x,z),terrain(x,z),bridge(x,z),
        abs(x+16.2)<9.15 && abs(z+10.3)<2.32 ? .49 : -Infinity);
    const spray=blossom(w);
    w.load(loadGlb(asset('yoshino.glb'),w,{
        prepare(root) {
            place(root);
            root.userData.master=true;
            const stems=[];
            root.traverse(node=>{
                if(!node.isMesh) return;
                const mat=node.material;
                if(node.name.startsWith('Bough')) {
                    stems.push(node);
                    return;
                }
                if(node.name.startsWith('ridge')) {
                    terrain.index(node);
                    ridgeFog(w,mat);
                    node.receiveShadow=node.name==='ridge26';
                    mat.side=T.FrontSide;
                    mat.color.setScalar(.61);
                    return;
                }
                node.castShadow=node.receiveShadow=!node.name.startsWith('Hall5');
                if(node.name==='Hall1Base_Plinth'){
                    // The master is uniformly quantized in a scaled node.
                    const density=node.getWorldScale(new T.Vector3()).x*1.63;
                    node.geometry=w.reprojectMetricUV(node.geometry,{scaleU:density,scaleV:density});
                    node.material=parts.foundation;
                }
                w.finishSurface(node.material);
                if(mat.name==='Kawara') {
                    mat.color.setScalar(1.55);
                    mat.roughness=.57;
                    mat.metalness=.14;
                }
                if(mat.name==='Hinoki') mat.color.setScalar(2.95);
                if(mat.name==='Shoji') {
                    mat.emissive.setHex(0xff9c47);
                    w.glow(mat,0,1.84);
                    // Each hall is centred and uniformly quantized. Fade the
                    // transmitted light near the sill and beneath the eaves.
                    mat.onBeforeCompile=shader=>{
                        shader.vertexShader='varying vec2 panel;\n'+shader.vertexShader.replace(
                            '#include <begin_vertex>','#include <begin_vertex>\npanel=position.xy;');
                        shader.fragmentShader='varying vec2 panel;\n'+shader.fragmentShader.replace(
                            '#include <emissivemap_fragment>',`
                                #include <emissivemap_fragment>
                                float bulb=exp(-8.*pow(abs(panel.y+.096),2.));
                                float bays=.78+.22*cos(14.*panel.x+.41);
                                totalEmissiveRadiance*=.31+bulb*bays;
                            `);
                    };
                }
            });
            for(const stem of stems) spray.limb.add(stem);
            registerGlbColliders(root,w,{
                filter:n=>n.name.startsWith('Hall'),cellSize:.51,
                layer:n=>n.name.includes('Roof') ? 'roof':'base'
            });
            return [root];
        }
    }));
    const canopy=woodland(w);
    valley(w);
    for(const bank of [
        [-41,6,-136,170,36,.43],[-55,9,-213,230,47,.57],[-88,12,-294,287,56,.52],
        [-91,21,-382,329,54,.51],[63,4,-205,167,34,.28],[14,13,-296,179,55,.27],
        [-130,24,-472,366,85,.42],[144,22,-386,322,68,.37],[-117,49,156,316,52,.26]
    ])w.mist(...bank);
    w.dof={maxFarBlur:0};
    w.scatterScale.value=.16;
    const walk=(x,z,at,fov)=>({eye:[x,path(x,z)+1.58,z],at,fov,fly:false});
    return {
        views:[
            walk(0,92,[0,25.92,0],27.2),
            walk(pathX(33.2)+.27,33.2,[3.33,13.76,42],62),
            {eye:[-9.37,2.264,-.4],at:[-16.3,5.57,-13.5],fov:55},
            {eye:[-57,124,156],at:[-13,14,-134],fov:50,fly:true}
        ],
        light:[
            [[-.95,.437,-.246],0xffead4,3.04,1.30,.99,0xb7bcca,0xb8bdcf,'dawn'],
            [[-.318,.087,-.944],0xffa361,3.72,1.03,.96,0xec9882,0x705782,'dusk'],
            [[.46,.53,-.72],0xa6c3ff,.78,.84,.86,0x554f7d,0x15224d,'blue']
        ],
        partition(batches){
            // The shared lantern builder keeps the animated glow on a single
            // instanced core. Let that same light pass through washi fibres.
            for(const {material} of batches){
                if(material?.isMeshLambertMaterial && material.emissive.getHex()===0xffb55f){
                    material.map=material.emissiveMap=w.texture('paper',1,1,true);
                    w.glow(material,0,4.6);
                }
            }
            // Use the original branch generator along the walk. Its fine sprays
            // share two materials; match their mip filtering to the ridge.
            const leaves=new Set(w.scene.children.map(o=>o.material).filter(m=>m?.map===w.foliageAtlas));
            for(const material of leaves){
                material.alphaToCoverage=w.ultra;
                const prepare=material.onBeforeCompile,key=material.customProgramCacheKey;
                material.customProgramCacheKey=()=>key()+' yoshino';
                material.onBeforeCompile=shader=>{
                    prepare(shader);
                    shader.uniforms.duskMix=w.duskMix;
                    shader.uniforms.nightMix=w.nightMix;
                    shader.fragmentShader='uniform float duskMix,nightMix;\n'+shader.fragmentShader
                        .replace(/texture2D\(map,vMapUv,-[.\d]+\)/,'texture2D(map,vMapUv,.22)')
                        .replace('coverage += fringe * (.26 * speckle - .11);','')
                        .replace('#include <alphatest_fragment>',`
                            #ifdef ALPHA_TO_COVERAGE
                                diffuseColor.a=smoothstep(.18,.73,diffuseColor.a);
                                if(diffuseColor.a<.04)discard;
                            #else
                                #include <alphatest_fragment>
                            #endif
                        `)
                        .replace('#include <opaque_fragment>',`
                            outgoingLight*=mix(1.,.72,smoothstep(.17,.74,diffuseColor.r));
                            outgoingLight*=mix(vec3(1.),vec3(.57,.68,.94),smoothstep(.2,.65,nightMix));
                            outgoingLight+=diffuseColor.rgb*sunlight*duskMix*(.12+.26*tipLight);
                            #include <opaque_fragment>
                        `);
                };
            }
        },
        ground, driftCount:210, radius:472, ceiling:176, fog:.00112, shadow:[-6,13,29,148],
        update(t,camera) {
            canopy(camera);
            details(t,camera);
            spray.update(t,camera);
        }
    };
}
