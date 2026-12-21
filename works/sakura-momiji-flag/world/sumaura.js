import * as T from 'three';
import { fern } from './groundcover.js?v=110';
import { MeshData, limb } from './flora.js?v=110';
import { gardens } from './cherry-avenue.js?v=110';
import { coast } from './sumaura-coast.js?v=110';

const { sin,cos,hypot,PI, abs, max, min, floor, SQRT1_2:k } = Math;
const { clamp,lerp,smoothstep } = T.MathUtils;

// u runs along the contour towards Akashi, v climbs the slope from the lower landing.
const point = (u,v,y) => [k*(v+u),y,k*(v-u)];
const run=.34, rise=.194, stair=-20;
const level = n => 4.9+rise*(n+280-clamp(n+146,0,11)-clamp(n+6,0,12)-clamp(n-97,0,15));
// The final flight slopes down from the lower promenade.
const lastStep=-355;
const descent=(level(-248)-.78)/(-309-lastStep);
const trailLevel=n=>n>=-248?level(n):level(-248)+min(0,n+309)*descent;
const terraces=[
    // A pier, two landings and a mountain pavilion. All gates face the trail.
    {u:-3,v:.66,a:7,b:1.32,n:0},
    {u:-28,v:-47.77,a:8,b:1.87,n:-140},
    {u:-20,v:35.53,a:6,b:2.47,n:104}
];
const eyeHeight=x=>level(0)+1.58-5.05+.29*(x-16.54)/cos(.61);
function plain(u,v) {
    const edge=v+126+1.16*sin(u*.095)+.61*sin(.351*u);
    const beach=.155*edge+.059*sin(u+.76*v);
    if(v<-114) return max(-21,beach);
    if(v<-95.2) return lerp(beach,4.67,smoothstep(v,-114,-111));
    const profile=4.7+.535*(v+95.2);
    const spur=6.8*sin(.077*u+.036*v)+2.9*sin(.145*u-.032*v)+.9*cos(.35*u+.067*v);
    const warp=v+24*sin(.014*u+.018*v)+11*sin(.027*u-.045*v);
    const summit=74+16*sin(u*.023+warp*.014)+12*cos(warp*.019-.021*u)+6*sin(.034*warp+.053*u);
    const hills=lerp(profile, summit, smoothstep(v,37,152));
    const distant=5+min(48,max(0,(v+25)*.116))*(.82+.22*cos(u*.018+.023*warp)+.18*sin(u*.041-.016*warp));
    const urban=smoothstep(abs(u),130,289);
    const inland=105+51*cos(.008*u+.009*warp)+22*sin(.016*u-.011*v)+9*sin(.026*u+.031*warp);
    const y=lerp(lerp(hills+spur*smoothstep(v,-95,-53),distant,urban),inland,smoothstep(v,192,451));
    const trail=abs(u-stair);
    // Settle the paving into a shallow cut; the timber piers stand on footings
    // which continue down to this same surface.
    const gap=min(trail-1.8,max(abs(v)-4.9,abs(u+8)-13),
        max(abs(v+47.77)-2,abs(u+28)-8),max(abs(v-35.53)-2.5,abs(u+20)-6));
    const near=max(gap,v-38);
    const garden=smoothstep(u,-16,-10)*(1-smoothstep(u,6,17))*
        smoothstep(v,-.2,2)*(1-smoothstep(v,7,15));
    const bank=lerp(level(v/run),level(0),garden)-.22+.07*sin(u*.63+.34*v)*smoothstep(gap,0,2);
    const cut=(1-smoothstep(abs(u+31),6,13))*smoothstep(-v,49,62)*(1-smoothstep(-v,74,95));
    const ridge=lerp(lerp(bank,y,smoothstep(near,0,13)),profile-6,cut);
    const headland=55.68+.566*v+.054*spur-1.27*smoothstep(-v,2,12);
    // Keep the suspended cabin above the spur at both travel limits.
    const [x,,z]=point(u,v,0);
    const lateral=abs(z+98-.699*(x-16.54));
    const cutline=eyeHeight(x)-10;
    const clearance=lerp(min(ridge,cutline),ridge,smoothstep(lateral,7,28));
    return lerp(lerp(clearance,bank,garden),min(clearance,headland),smoothstep(u,-15,-4)*(1-smoothstep(u,79,117))*
        smoothstep(v,-91,-58)*(1-smoothstep(v,0,25)));
}

function axis(intervals) {
    const out=[intervals[0]];
    for(const [to,step] of intervals.slice(1)) {
        const base=out.at(-1),n=Math.ceil((to-base)/step);
        for(let i=1;i<=n;i++) out.push(lerp(base,to,i/n));
    }
    return out;
}
function terrain(w) {
    const us=axis([-4600,[-203,18],[-65,3],[16,.79],[161,2.3],[315,6],[4700,14]]);
    const vs=axis([-154,[-135,5],[-112,.89],[-95.2,1.4],[42,.83],[144,2.2],[352,6],[3850,25]]);
    // The coast folds twice beyond the headland. Bend its coordinates before
    // triangulation so the beach remains continuous all the way to the strait.
    const bends=us.map(u=>-29*smoothstep(u,149,251)-214*smoothstep(u,225,412)
        -136*smoothstep(u,403,665)-220*smoothstep(u,644,822)-55*sin((u-772)*.014)*smoothstep(u,781,1090)
        -734*smoothstep(u,961,1554)-410*smoothstep(u,1700,2290)+73*smoothstep(-u,226,521)
        +smoothstep(-u,263,534)*(118*sin(.0077*u)+62*cos(.015*u)+23*sin(.031*u)));
    const cols=us.length;
    const geo=new T.PlaneGeometry(1,1,cols-1,vs.length-1);
    const {position,uv}=geo.attributes;
    const color=new T.Color(),sand=new T.Color(0xc8b496),rock=new T.Color(0x776f61),shrub=new T.Color(0x626d3d);
    const colors=new Float32Array(position.count*3);
    for(let j=0;j<vs.length;j++) for(let i=0;i<cols;i++) {
        const n=i+j*cols,u=us[i],v=vs[j],y=plain(u,v);
        position.setXYZ(n,...point(u,v+bends[i],y));
        uv.setXY(n,u*.38,v*.38);
        color.copy(sand).lerp(rock,smoothstep(y,1.48,4.3)).lerp(shrub,smoothstep(y,4.8,6.1));
        if(abs(u)>155)color.lerp(rock,.5*smoothstep(y,4.4,8));
        color.multiplyScalar(1-.56*smoothstep(v+33*sin(u*.047),148,231));
        const shade=.84+.15*sin(.12*u+.22*v)+.1*cos(.28*u-.14*v)+w.rng()*.32;
        color.multiplyScalar(shade).toArray(colors,3*n);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    const mat=new T.MeshStandardMaterial({
        map:w.texture('soil',1,1,true),vertexColors:true,roughness:.96,
        normalMap:w.texture('soil-n',3.8,3.8),roughnessMap:w.texture('micro',3.8,3.8)
    });
    const granite=w.texture('stone',1,1,true),moss=w.texture('moss',1,1,true);
    mat.onBeforeCompile=shader=>{
        shader.uniforms.granite={value:granite};
        shader.uniforms.moss={value:moss};
        shader.vertexShader='varying vec3 slope;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
            #include <beginnormal_vertex>
            slope=normal;
        `);
        shader.uniforms.grain=w.sky.noiseMap;
        shader.fragmentShader='varying vec3 slope; uniform sampler2D moss,granite,grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 st=vMapUv;
            float patchiness=texture2D(grain,st*.046).r;
            vec3 soil=texture2D(map,st+.31*patchiness).rgb;
            vec3 grit=texture2D(map,vec2(st.y-st.x,st.y+st.x)*.37).rgb;
            float fine=texture2D(grain,st*.39).g;
            float steep=1.-slope.y;
            float shade=clamp(.5+.46*(slope.x-slope.z),.1,.93);
            float gully=abs(sin(1.88*st.x+.67*sin(st.y*.94)+2.*patchiness+fine*.43));
            float runoff=(1.-smoothstep(.05,.39,gully))*(1.-smoothstep(.14,.72,length(fwidth(st))));
            float highland=smoothstep(-39.,-34.,st.y)*(1.-smoothstep(90.,360.,length(vViewPosition)));
            float exposure=.74*patchiness+.26*fine+.52*steep+.19*runoff;
            float stone=smoothstep(.73,.85,exposure);
            vec3 litter=vec3(1.28,.65,.47)*(.29+soil*1.57+grit*.54);
            vec3 cover=vec3(.66,.84,.63)*(.56+texture2D(moss,st*.53).rgb*1.75);
            vec3 rock=vec3(2.09,1.75,2.87)*(.31+texture2D(granite,st*.42).rgb);
            float moisture=smoothstep(.18,.63,.54*shade+.33*fine+.21*patchiness-.22*runoff);
            vec3 floorColor=mix(mix(litter,cover,moisture),rock,stone)*(.79+.43*fine-.32*runoff);
            // Keep the broad drainage pattern. Resolve individual grains and
            // short turf at the foot of the slope independently of that mask.
            vec3 humus=texture2D(map,st*3.8).rgb;
            vec3 turf=texture2D(moss,st*3.47+.35*humus.r).rgb;
            vec3 grainTint=mix(humus,turf,moisture*(1.-stone));
            float nearPath=1.-smoothstep(9.,24.,length(vViewPosition));
            floorColor*=mix(vec3(1.),vec3(.56)+grainTint*1.35,nearPath);
            diffuseColor.rgb*=mix((.53+soil*.67+grit*.89)*(.69+.82*patchiness),floorColor,highland);

        `);
    };
    // Split the index buffer, not the surface. The upper beach and hills
    // stay opaque. Only the inundated rows blend over the actual sea pass.
    // Use interpolated ground height, so the contact line is independent
    // of depth quantisation and the reflected ray's wind displacement.
    const swash=mat.clone(),soilShader=mat.onBeforeCompile;
    w.enhanceMicroDetail(mat,{tile:.31,normal:.24,roughness:.87,contrast:.39,range:14});
    swash.transparent=true;
    swash.onBeforeCompile=shader=>{
        soilShader(shader);
        shader.uniforms.tideTime=w.clock;
        const varying='varying float elevation;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            elevation=position.y;
        `);
        shader.fragmentShader=varying+'uniform float tideTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            float span=clamp(fwidth(elevation),.001,.77);
            float distant=smoothstep(38.,236.,length(vViewPosition));
            float width=min(1.4,.18+.49*distant+1.65*span);
            diffuseColor.a=smoothstep(0.,width,elevation);
            float damp=1.-smoothstep(.24,1.58,elevation+.18*(patchiness-.5));
            diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.51,.62),damp);
            // On the landward side, sediment and gravel approach the
            // colour of the seaward kerb before it occludes the sand.
            float shingle=smoothstep(-119.2,-115.1,st.y/.38);
            vec3 gravel=vec3(.224,.21,.18)*(.83+.29*patchiness+.11*grit.r);
            diffuseColor.rgb=mix(diffuseColor.rgb,gravel,shingle*distant);
            // Low tide leaves a broken lace on the wet sand. Integrate it
            // into the transition when one pixel covers the entire crest.
            float crest=.15+.048*sin(1.17*tideTime+.67*st.x+patchiness*5.);
            float foam=1.-smoothstep(.012,.075+span,abs(crest-elevation));
            foam*=.066/(.066+span)*(1.-distant)*(.24+.6*grit.r);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.83,.85),foam);
        `);
    };
    const beach=vs.findIndex(v=>v>=-111)*(cols-1)*6;
    geo.addGroup(0,beach,1);
    geo.addGroup(beach,geo.index.count-beach,0);
    w.mesh(geo,[mat,swash],false,true).renderOrder=-2;
    function span(a,value) {
        let lo=0,hi=a.length-1;
        while(hi-lo>1) {const mid=(hi+lo)>>1;if(a[mid]>value) hi=mid; else lo=mid;}
        return lo;
    }
    // Barycentric heights match the visible triangles even at the sparse edge.
    function sample(u,d) {
        const i=span(us,u),f=(u-us[i])/(us[i+1]-us[i]),v=d-lerp(bends[i],bends[i+1],f);
        if(v<vs[0])return -20;
        const j=span(vs,v),g=(v-vs[j])/(vs[j+1]-vs[j]),a=i+j*cols;
        const h=n=>position.getY(n);
        return f+g<1?h(a)*(1-f-g)+h(a+1)*f+h(a+cols)*g:
            h(a+cols+1)*(g+f-1)+h(a+cols)*(1-f)+h(a+1)*(1-g);
    }
    w.soil=(x,z)=>sample(k*(x-z),k*(x+z));
    return {
        point,sample,us,bends,
        // Bake ambient occlusion at the actual tree bases into the terrain grid.
        contact(u,v,r){
            for(let i=span(us,u-r);i<cols && us[i]<u+r;i++){
                const d=v-bends[i];
                for(let j=span(vs,d-r);j<vs.length && vs[j]<d+r;j++){
                    const falloff=max(0,1-((us[i]-u)**2+(vs[j]-d)**2)/(r*r));
                    const offset=(j*cols+i)*3;
                    for(let c=0;c<3;c++)colors[offset+c]*=1-.37*falloff*falloff;
                }
            }
            geo.attributes.color.needsUpdate=true;
        },
        box:(m,u,v,y,a,b,h)=>w.box(m,...point(u,v,y),a,h,b,0,PI/4),
        block:(u,v,width,depth,low,high)=>{
            const n=Math.ceil(max(width,depth)/.26);
            for(let i=0;i<n;i++) {
                const s=(i+.5)/n-.5;
                const [x,,z]=point(u+(width>depth?width*s:0),v+(width>depth?0:depth*s),0);
                const span=(min(width,depth)+max(width,depth)/n)*k;
                w.block(x,z,span,span,low,high);
            }
        }
    };
}

// U follows the coast and V points uphill. Keep the repeated hardware in
// local metres, including the small parts visible in the reverse views.
function joinery(w,land) {
    const tile=.64, batches=new Map(),pivot=new T.Object3D();
    const wood=w.mat('wood',0x895940,1,1,'handrail');
    const cedar=w.mat('wood',0xc29169,1,1,'slats');
    const iron=new T.MeshStandardMaterial({color:0x41484a,roughness:.64,metalness:.61});
    const rim=new T.MeshStandardMaterial({color:0xa38a68,roughness:.43,metalness:.78});
    const oxide=new T.MeshStandardMaterial({color:0x415553,roughness:.72,metalness:.49});
    // Offset all three channels together. Warp fibres around occasional
    // knots and expose tighter, darker growth rings on the sawn ends.
    cedar.onBeforeCompile=shader=>{
        const varying='varying vec4 cut;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            cut=vec4(position.yz,abs(normal.x),abs(position.z));
            #ifdef USE_INSTANCING
                vec3 origin=instanceMatrix[3].xyz;
                vec2 jitter=fract(vec2(dot(origin,vec3(.63,1.84,4.23)),dot(origin,vec3(2.73,.38,1.83))));
                vMapUv+=jitter;
                vNormalMapUv+=jitter;
                vRoughnessMapUv+=jitter;
            #endif
        `);
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 ring=fract(vMapUv*vec2(1.,.41))-.5;
            float d=length(ring*vec2(1.,1.56));
            float knot=1.-smoothstep(.005,.091,d);
            vec2 fibres=vMapUv+vec2(.54*ring.x*knot,.003*sin(5.*vMapUv.y));
            vec3 grain=texture2D(map,fibres).rgb;
            float core=(.46+.16*cos(d*490.))*knot;
            float age=length(cut.xy*vec2(1.22,1.)+vec2(.033,.008))+.002*grain.r;
            float rings=.71+.16*sin(age*1520.)+.08*sin(age*403.);
            // Interpolating both signed and absolute Z recovers the setback
            // from the arris, even on planks of different widths.
            float setback=max(0.,cut.w-abs(cut.y));
            float face=mix(1.,rings,smoothstep(.76,1.,cut.z));
            float crease=.48*(1.-smoothstep(0.,.006+fwidth(cut.y),setback));
            diffuseColor.rgb*=grain*(1.-core)*face*(1.-crease*(1.-cut.z));
        `);
    };
    // The plank ends can be several metres apart. Find the nearest deck
    // lamp per fragment to keep the falloff round across the timber seams.
    const deckLamps=[];
    for(const mat of [cedar,wood]){
        const grain=mat.onBeforeCompile;
        mat.onBeforeCompile=shader=>{
            grain.call(mat,shader);
            shader.uniforms.deckLamps={value:deckLamps};
            shader.uniforms.lampMix=w.lampMix;
            shader.fragmentShader=`uniform vec3 deckLamps[${deckLamps.length}]; uniform float lampMix;\n`
                +shader.fragmentShader.replace('#include <opaque_fragment>',`
                    vec3 timberWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
                    float d2=20.;
                    for(int i=0;i<${deckLamps.length};i++){
                        vec3 d=deckLamps[i]-timberWorld;
                        d2=min(d2,dot(d,d));
                    }
                    outgoingLight+=diffuseColor.rgb*vec3(2.16,.91,.24)*lampMix/(.68+d2*(.91+.28*d2));
                    #include <opaque_fragment>
                `);
        };
        mat.customProgramCacheKey=()=>grain.toString()+' deck lamps';
        w.enhanceMicroDetail(mat,{tile:.37,normal:.18,roughness:.76,contrast:.32,range:13});
    }
    for(const mat of [iron,oxide,rim])w.enhanceMicroDetail(mat,{tile:.23,normal:.09,roughness:.68,contrast:.19});
    function put(geo,mat,u,v,y,pitch=0,yaw=0,roll=0,tint=0xffffff){
        pivot.position.set(...point(u,v,y));
        pivot.rotation.set(pitch,PI/4+yaw,roll,'YXZ');
        pivot.updateMatrix();
        // Keep the other decks and the long lower flight out of the close
        // camera's batches, particularly the several thousand fasteners.
        const key=geo.id+'/'+mat.id+'/'+floor((y+4)/17);
        if(!batches.has(key))batches.set(key,{geo,mat,parts:[]});
        batches.get(key).parts.push([pivot.matrix.clone(),tint]);
    }
    function finish(){
        const color=new T.Color();
        for(const {geo,mat,parts} of batches.values()){
            const mesh=new T.InstancedMesh(geo,mat,parts.length);
            parts.forEach(([matrix,tint],i)=>{
                mesh.setMatrixAt(i,matrix);
                mesh.setColorAt(i,color.setHex(tint));
            });
            mesh.castShadow=mat!==bolt;
            mesh.receiveShadow=true;
            w.scene.add(mesh);
        }
    }
    const block=(x,y,z,bevel=.004)=>w.chamferBoxGeo(x,y,z,{tile,bevel,segments:3});
    // Countersunk head. A dark recessed hex drive sits below the polished lip.
    function fixing(r){
        const profile=[[1.12,-.43],[1.1,.024],[.96,.11],[.86,.18],[.4,.18],[.34,.12],[.34,.017],[0,.017]];
        const segments=r<.01?12:18;
        const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x*r,y*r)),segments);
        const colors=[];
        for(let i=0;i<g.attributes.position.count;i++){
            const j=i%profile.length;
            const t=j<2?.21:j>=5?.08:1;
            if(j===5 || j===6){
                const a=floor(i/profile.length)%(segments/6)===0?1:.877;
                const p=g.attributes.position;
                p.setXYZ(i,p.getX(i)*a,p.getY(i),p.getZ(i)*a);
            }
            colors.push(t,t,t);
        }
        g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        return w.trackGeometry(g);
    }
    const screw=fixing(.007),pin=fixing(.013),bolt=rim.clone();
    bolt.vertexColors=true;
    w.enhanceMicroDetail(bolt,{tile:.21,normal:.08});
    const plankColors=[0xf4eee3,0xe4d9cc,0xd5d3d0,0xf7e9da,0xe6e1d6,0xf1f0ea,0xd6cabe];
    function boards(u,v,y,a,b){
        const count=Math.round(2*a/.21),pitch=2*a/count;
        const stock=Array.from({length:4},(_,seed)=>w.plankGeo(2*b,pitch-.005,.094,{
            bevel:.0035,tile,seed:seed+floor(b*37)
        }));
        // Shadowed subfloor 94 mm below the walking plane. Pairs of screws
        // follow each joist, including the intermediate supports.
        land.box(iron,u,v,y-.123,2*a-.05,2*b-.07,.052);
        const spans=Math.ceil((2*b-.32)/1.25);
        for(let i=0;i<=spans;i++){
            const z=v+(b-.16)*(2*i/spans-1);
            land.box(w.mat('wood',0x725039),u,z,y-.261,2*a-.01,.17,.228);
            for(let j=0;j<count;j++)for(const s of [-1,1]){
                put(screw,bolt,u-a+pitch*(j+.5)+s*.056,z,y,0,j*.61);
            }
        }
        for(let j=0;j<count;j++){
            const seed=floor(1231+1141*sin(j*3.707+b));
            put(stock[seed%4],cedar,u-a+pitch*(j+.5),v,y-.047,0,-PI/2,0,plankColors[seed%7]);
        }
    }
    const foot=block(.177,.026,.177),shoe=block(.156,.101,.156),lip=block(.166,.012,.166,.002);
    const cap=block(.163,.052,.163,.006),band=block(.169,.009,.169,.002);
    const hood=w.chamferBoxGeo(.179,.027,.179,{grainAxis:'x',bevel:.006,crown:.01,endBevel:.01});
    // Low copper-capped lights follow the rail, clear of the sight lines
    // across each landing. The cage shares the existing hardware batches.
    const paper=new T.MeshLambertMaterial({color:0xdec6a3,emissive:0xffac55});
    w.glow(paper,0,2.35);
    function railLamp(u,v,y){
        land.box(paper,u,v,y+.111,.133,.133,.178);
        land.box(oxide,u,v,y+.022,.16,.16,.017);
        for(const x of [-.066,.066])for(const z of [-.066,.066])
            land.box(iron,u+x,v+z,y+.111,.014,.014,.18);
        land.box(rim,u,v,y+.142,.146,.146,.007);
        put(hood,iron,u,v,y+.206);
        land.block(u,v,.18,.18,y,y+.224);
    }
    // The folded copper cap has a shallow pitch and a rolled drip edge.
    function fittings(x,z,y,h,across){
        const yaw=across?0:-PI/2;
        put(foot,iron,x,z,y+.012);
        put(shoe,oxide,x,z,y+.07);
        put(lip,iron,x,z,y+.119);
        put(cap,oxide,x,z,y+h-.034);
        put(band,rim,x,z,y+h-.053);
        put(hood,iron,x,z,y+h);
        for(const side of [-1,1]){
            const turn=side*PI/2;
            const fasten=(g,d,height)=>put(g,bolt,x+(across?0:d)*side,z+(across?d:0)*side,y+height,turn,yaw);
            fasten(screw,.0815,h-.029);
            fasten(pin,.078,.068);
            fasten(pin,.072,.429);
            fasten(pin,.072,h-.126);
        }
    }
    // Through mortises are cut across the grain of the intermediate posts.
    // Their narrow tenons extend through the post and into both shoulders.
    const postShape=new T.Shape();
    postShape.moveTo(-.066,.016).lineTo(.066,.016).lineTo(.066,1.03).lineTo(-.066,1.03).closePath();
    for(const h of [.429,.954]){
        const cut=new T.Path();
        cut.moveTo(-.034,h-.037).lineTo(-.034,h+.037).lineTo(.034,h+.037).lineTo(.034,h-.037).closePath();
        postShape.holes.push(cut);
    }
    const post=w.trackGeometry(new T.ExtrudeGeometry(postShape,{
        depth:.132,bevelSize:.006,bevelThickness:.006,bevelSegments:3
    }).translate(0,0,-.066).rotateY(PI/2));
    const {position,uv}=post.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(position.getX(i)+position.getZ(i))/tile,position.getY(i)/tile);
    const tenon=block(.179,.058,.052,.002);
    const terminal=block(.144,1.034,.144,.006),installed=new Set();
    function fence(u,v,length,across,y){
        const n=Math.ceil(length/1.57),pitch=length/n,yaw=across?0:-PI/2;
        const top=w.profileRailGeo(pitch-.15,.114,.106,{tile,bevel:.007,crown:.013,seed:length});
        const bottom=w.profileRailGeo(pitch-.15,.082,.083,{tile,bevel:.005,crown:.004,seed:n});
        for(let j=0;j<=n;j++){
            const d=(j/n-.5)*length;
            const x=u+(across?d:0),z=v+(across?0:d);
            const corner=x.toFixed(4)+'/'+z.toFixed(4);
            if(!installed.has(corner)){
                installed.add(corner);
                put(j && j<n?post:terminal,wood,x,z,y+(j && j<n?0:.517),0,yaw);
                fittings(x,z,y,1.08,across);
                if(across && j%3===1 && j<n && hypot(x,z)>1.55){
                    railLamp(x,z,y+1.08);
                    deckLamps.push(new T.Vector3(...point(x,z,y+1.191)));
                }
                const base=Math.min(land.sample(x,z)-.36,y-.42);
                const pile=w.bevelBox(.144,y-base,.144,wood,{bevel:.006,tile,grainAxis:'y',seed:j});
                pile.position.set(...point(x,z,(y+base)/2));
                pile.rotation.y=PI/4;
            }
            for(const [profile,h] of [[top,.954],[bottom,.429]]){
                put(tenon,wood,x,z,y+h,0,yaw);
                if(j<n)put(profile,wood,x+(across?pitch/2:0),z+(across?0:pitch/2),y+h,0,yaw,0,
                    j%3===1?0xece4dc:0xffffff);
            }
        }
        land.block(u,v,across?length:.095,across?.095:length,y-.48,y+1.09);
    }
    const upright=block(.144,1.413,.144,.005);
    const rods=new Map();
    function span(mat,u,v,y,d,dy,r){
        const length=hypot(d,dy),key=length.toFixed(5)+'/'+r;
        if(!rods.has(key)){
            // Only the pitch changes down a flight. Instance a metric shaft
            // in its local +Y frame and turn it toward the next socket.
            const shaft=w.smoothBeam(mat,[0,0,0],[0,length,0],r,r,w.ultra?32:24,{tile,openEnded:true});
            shaft.removeFromParent();
            rods.set(key,shaft.geometry);
        }
        put(rods.get(key),mat,u,v+d/2,y+dy/2,Math.atan2(d,dy));
    }
    function stairPost(u,v,y,join,dy,lit){
        put(upright,wood,u,v,y+.31);
        fittings(u,v,y,1.037,false);
        if(lit)railLamp(u,v,y+1.037);
        if(join)for(const h of [.429,.911])span(wood,u,v-4*run,y-dy+h,4*run,dy,.052);
    }
    // One continuous casting: splayed feet, radiused arch, seat cradle
    // and swept-back stile. The V/Y outline is extruded across the seat.
    const casting=new T.Shape();
    casting.moveTo(-.214,.023).lineTo(-.16,.023)
        .bezierCurveTo(-.099,.23,-.158,.359,.002,.362)
        .bezierCurveTo(.152,.363,.113,.195,.163,.023)
        .lineTo(.215,.023).quadraticCurveTo(.18,.204,.188,.316)
        .bezierCurveTo(.191,.433,.251,.49,.263,.576)
        .lineTo(.326,.932).quadraticCurveTo(.323,.95,.304,.944)
        .lineTo(.284,.937).lineTo(.218,.581)
        .bezierCurveTo(.204,.513,.191,.448,.171,.416)
        .lineTo(.157,.413).quadraticCurveTo(-.03,.383,-.22,.426)
        .lineTo(-.22,.389).quadraticCurveTo(-.148,.375,-.155,.319)
        .quadraticCurveTo(-.17,.158,-.214,.023);
    const castFrame=w.trackGeometry(new T.ExtrudeGeometry(casting,{
        depth:.049,steps:1,curveSegments:12,bevelThickness:.006,bevelSize:.005,bevelSegments:4
    }).translate(0,0,-.0245).rotateY(-PI/2));
    const footplate=block(.147,.026,.108),tie=block(1.49,.047,.045);
    const seat=w.plankGeo(1.98,.083,.056,{bevel:.005,tile,seed:38});
    const backrest=w.plankGeo(1.98,.092,.05,{bevel:.005,tile,seed:12});
    function bench(u,v,y,back=1){
        const yaw=back>0?0:PI;
        function place(geo,mat,x,z,h,tilt=0,tint){
            put(geo,mat,u+x*back,v+z*back,y+h,tilt,yaw,0,tint);
        }
        for(const side of [-.72,.72]){
            place(castFrame,iron,side,0,0);
            for(const end of [-.184,.184]){
                place(footplate,oxide,side,end,.013);
                for(const x of [-.049,.049])place(pin,bolt,side+x,end,.026);
            }
        }
        place(tie,iron,0,0,.384);
        function slat(g,z,h,tilt,half,i){
            place(g,cedar,0,z,h,tilt,plankColors[i]);
            for(const x of [-.72,.72])place(pin,bolt,x,z+half*sin(tilt),h+half*cos(tilt),tilt);
        }
        for(let j=-2;j<=2;j++){
            const z=j*.092;
            slat(seat,z,.433+.52*z*z-.024*z,.024-1.04*z,.028,j+2);
        }
        for(let j=0;j<4;j++){
            const h=.604+.103*j;
            slat(backrest,.195+(h-.581)*.188,h,.186-PI/2,.025,j+2);
        }
        land.block(u,v,1.98,.43,y,y+.94);
    }
    return {boards,fence,bench,stairPost,span,iron,finish};
}

function gardenWalk(w,land) {
    const {box,sample,block}=land;
    const {boards,fence,bench,span,stairPost,iron,finish}=joinery(w,land);
    const rail=w.mat('wood',0x63412d);
    const flags=[0xc2bdb3,0xc9c6bb,0xa8a79d,0xb9b4a9].map(c=>w.mat('stone',c));
    const mortar=w.mat('stone',0x54534a);
    const stones=[],patina=[],faces=[],phase=[];
    function paving(u,v,y,width,depth){
        const value=.74+w.rng()*.23;
        const first=stones.length/3;
        // Split the corners of the dressed granite, rolling the nose over
        // three narrow shoulders. Build in trail coordinates for the UVs.
        for(const [inset,dy,tone] of [[0,-.36,.53],[0,-.032,.92],[.004,-.015,.98],[.013,-.005,1.07],[.024,0,1]]){
            for(let j=0;j<8;j++){
                const sx=j<4?-1:1,sz=j<2 || j>5?-1:1;
                const wear=.0026*sin(32*u*sx+v*73+j),chip=.014+.008*cos(u*14+j+v*63);
                const a=u+sx*(width*.5-.004-inset+wear-(j%4===0 || j%4===3?chip:0));
                const b=v+sz*(depth*.5-.003-inset+.47*wear-(j%4===1 || j%4===2?chip:0));
                stones.push(a,y+dy,b);
                phase.push(sin(33*u+18*v),cos(21*u-33*v));
                const t=value*tone*(1+wear*14);
                patina.push(t,.99*t,.94*t);
            }
        }
        for(let r=0;r<32;r++){
            const a=first+r,b=r%8===7?a-7:a+1;
            faces.push(a,b,a+8,b,b+8,a+8);
        }
        const t=first+32;
        for(let i=1;i<7;i++)faces.push(t,t+i,t+i+1);
    }
    // The lower stair runs on piers above the ravine.
    for(let n=lastStep;n<112;n++) {
        const v=(n+.5)*run,y=trailLevel(n);
        if(n < -248) {
            if([-342,-322,-309,-285,-261].includes(n)) {
                const base=sample(stair,v)-.42;
                box(flags[0],stair,v,(base+y-.21)*.5,2.33,.56,y-base-.21);
                block(stair,v,2.21,.49,base,y-.29);
            }
            for(const side of [-1,1]) {
                const u=stair+side*1.29;
                if(n%3===0)box(iron,u,v,y+.42,.071,.071,1.09);
                span(iron,u,v-run*.5,y+.96,run,trailLevel(n+1)-y,.043);
                block(u,v,.07,run,y-.04,y+1.01);
            }
        }
        if(n<97){
            const landing=n>=-146 && n<-135;
            const joint=landing?0:(n%2?.34:-.34)+.19*sin(n*3.88);
            box(mortar,stair+(landing?.69:0),v,y-.293,landing?1.38:2.755,run-.033,.544);
            for(const sign of [-1,1]){
                if(sign<0 && landing)continue;
                paving(stair+.5*(joint+sign*1.38),v,y,1.38-sign*joint,run);
            }
        }
        if(n>=-6 && n<6 || n>=-146 && n<-135 || n>=97)continue;
        if(n%4===0 && n>=-248)for(const sign of [-1,1]) {
            const u=stair+sign*1.29;
            const join=n>=-244 && n!==-132 && n!==8;
            stairPost(u,v,y,join,y-level(n-4),n%16===0);
            if(join) {
                for(let i=0;i<4;i++)block(u,v-i*run,.054,run,level(n-i)-.2,level(n-i)+.95);
            }
        }
    }
    for(let i=0;i<9;i++)for(let j=-1;j<=1;j++)paving(-10-(i+.5)*8.62/9,j*.81,level(0),8.62/9,.81);
    box(mortar,-14.31,0,level(0)-.293,8.62,2.43,.544);
    const masonry=w.trackGeometry(new T.BufferGeometry());
    masonry.setAttribute('position',new T.Float32BufferAttribute(stones,3));
    masonry.setAttribute('phase',new T.Float32BufferAttribute(phase,2));
    masonry.setAttribute('color',new T.Float32BufferAttribute(patina,3));
    masonry.setIndex(faces);
    masonry.computeVertexNormals();
    const granite=w.reprojectMetricUV(masonry,{scaleU:1.58,scaleV:1.58}).rotateY(PI/4);
    const {uv,phase:offset}=granite.attributes;
    for(let i=0;i<uv.array.length;i++)uv.array[i]+=offset.array[i];
    granite.deleteAttribute('phase');
    const weathered=w.mat('stone',0xdcd9d4,1,1,'trail');
    weathered.vertexColors=true;
    weathered.onBeforeCompile=shader=>{
        shader.uniforms.lichen={value:w.texture('moss',1,1,true)};
        shader.uniforms.lampMix=w.lampMix;
        // Distance to the nearest lit pair of stair posts, in trail metres.
        // Evaluate on the paving alone instead of adding dozens of point lights.
        shader.fragmentShader='uniform sampler2D lichen; uniform float lampMix;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                #include <map_fragment>
                vec3 moss=texture2D(lichen,vMapUv*.48).rgb;
                float damp=smoothstep(.63,.87,moss.g+.34*(1.-vColor.r));
                diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.49,.61,.32),damp*.56);
            `).replace('#include <roughnessmap_fragment>',`
                #include <roughnessmap_fragment>
                roughnessFactor-=.19*damp;
            `).replace('#include <opaque_fragment>',`
                vec3 stoneWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec2 trail=vec2(stoneWorld.x-stoneWorld.z,stoneWorld.x+stoneWorld.z)*.70710678;
                float n=round((trail.y/${run}-.5)/16.)*16.;
                vec2 delta=vec2(abs(trail.x-(${stair}.0))-1.29,trail.y-(n+.5)*${run});
                if(n>=-240. && n!=0. && n<=96. && n!=-144.)
                    outgoingLight+=diffuseColor.rgb*vec3(1.49,.58,.13)*lampMix*exp(-1.24*dot(delta,delta));
                #include <opaque_fragment>
            `);
    };
    w.enhanceMicroDetail(weathered,{tile:.29,normal:.23,roughness:.88,contrast:.35,range:13});
    w.mesh(granite,weathered);
    const decks=terraces.map(t=>({...t,y:level(t.n)}));
    for(const {u,v,a,b,y,n} of decks) {
        boards(u,v,y,a,b);
        if(n===-140) {
            bench(-30.1,-48.92,y,-1);
        }
        if(n===104) {
            fence(u-a,v,b*2,false,y);fence(u+a,v,b*2,false,y);fence(u,v+b,2*a,true,y);
            for(const side of [-1,1])fence(u+side*(a+1.5)*.5,v-b,a-1.5,true,y);
            bench(u-3.7,v+1.53,y);bench(u+3.7,v+1.53,y);
        } else {
            const hand=n===0?1:-1;
            fence(u+a*hand,v,2*b,false,y);
            // The lower deck replaces the left half of the stone landing.
            // Stop both rails at the *outside* handrail of the stair, leaving
            // the full width clear even on an oblique exit from the deck.
            const inset=n===-140?1.29:0;
            fence(u-inset*.5,v-b,2*a-inset,true,y);
            if(n===0){
                // Garden-side exit between the benches. Keep the seaward
                // balustrade continuous and stop both rear rails at the path.
                fence(-6.65,v+b,6.7,true,y);
                fence(1.7,v+b,4.6,true,y);
            }else fence(u-inset*.5,v+b,2*a-inset,true,y);
            bench(u+hand*2.6+(n===0?1.09:0),v+b-.52,y);
            bench(u-hand*3.3,v+b-.52,y);
        }
    }
    finish();
    // Hipped roof, exposed rafters, tiled ridge and four mortised posts.
    const {u,v,y}=decks[2];
    const tile=w.mat('tile',0x434b52,5,2);
    for(const side of [-1,1]) {
        box(rail,u+side*3.13,v,y+2.72,.23,4.6,.27);
        box(rail,u,v+side*1.68,y+2.88,7.69,.21,.22);
        for(const end of [-1,1]) {
            const x=u+3.13*side,z=v+1.68*end;
            box(rail,x,z,y+1.34,.218,.218,2.68);
            block(x,z,.22,.22,y,y+2.8);
            w.beam(rail,point(x,z,y+2.07),point(x-side*.61,z,y+2.82),.072);
        }
        w.box(tile,...point(u,v+side*1.24,y+3.41),8.27,.159,2.79,side*.421,PI/4);
    }
    box(rail,u,v,y+4.02,8.52,.28,.24);
    for(let d=-2.45;d<2.5;d+=.25) {
        const h=y+3.94-abs(d)*.447;
        block(u,v+d,8.27,.26,h-.21,h+.22);
    }
    function surface(u,v) {
        for(const t of decks)if(abs(u-t.u)<=t.a && abs(v-t.v)<=t.b)return t.y;
        if(abs(u-stair)<1.38 && v>=lastStep*run && v<112*run) return trailLevel(floor(v/run));
        if(u>=-19 && u<=-10 && abs(v)<1.22)return level(0);
        return max(0,sample(u,v));
    }
    return (x,z)=>surface(k*(x-z),k*(x+z));
}

// Follow the same triangulated grade as the collision surface. A local
// stream keeps the coastal planting survey independent of the verge density.
function stairVerge(w,{sample},stone) {
    let seed=5173;
    const r=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    const vertices=[],colors=[],indices=[];
    for(let i=0;i<13;i++){
        const a=2.4*i+r(),x=cos(a),z=sin(a),h=.52+.48*r(),reach=.26+.7*r();
        for(let j=0;j<=4;j++){
            const t=j/4,l=.08+reach*(.4*t+.6*t*t),b=.045*(1-t*t);
            const n=vertices.length/3;
            for(const sign of [-1,1]){
                vertices.push(x*l-z*sign*b,h*t*(1.46-.67*reach*t),z*l+x*sign*b);
                colors.push(.28+.63*t,.33+.67*t,.21+.54*t);
            }
            if(j)indices.push(n-2,n,n-1,n-1,n,n+1);
        }
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    const petal=new T.PlaneGeometry(1,1,4,6),p=petal.attributes.position;
    for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getY(i),t=z+.5;
        p.setXYZ(i,x*(.11+.74*sin(2.71*t)),.18*x*x+.19*z*z,z-(x===0 && t===1?.09:0));
    }
    petal.computeVertexNormals();
    const count=w.ultra?1450:520;
    const grass=new T.InstancedMesh(tuft,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),count);
    const petals=new T.InstancedMesh(petal,new T.MeshLambertMaterial({side:T.DoubleSide}),count*2);
    const rocks=new T.InstancedMesh(stone,w.mat('stone',0xb5ac92),Math.ceil(count/5));
    const pivot=new T.Object3D(),color=new T.Color();
    for(const m of [grass,petals,rocks]){
        m.count=0;
        m.receiveShadow=true;
        m.castShadow=m===rocks;
        w.scene.add(m);
    }
    function place(m,u,v,y,sx,sy,sz,tint){
        pivot.position.set(...point(u,v,y));
        pivot.scale.set(sx,sy,sz);
        pivot.updateMatrix();
        m.setMatrixAt(m.count,pivot.matrix);
        m.setColorAt(m.count++,color.setHex(tint).multiplyScalar(.63+.47*r()));
    }
    for(let i=0;i<count;i++){
        const side=i%2?1:-1,v=-27+19*r(),u=stair+side*(1.43+2.6*r()**2);
        const y=sample(u,v),s=(.075+.19*r())*(.78+.23*cos(4*v+3*u));
        pivot.rotation.set(.15*r(),r()*2*PI,.24*r()-.12);
        place(grass,u,v,y-.018,s,s*1.22,s,i%3?0x8a9d42:0xb6b062);
        if(i%5===0){
            const a=.022+.175*r()**3;
            place(rocks,u,v,y-.2*a,1.24*a,a*.76,a,i%3?0xa19d8b:0xd2caba);
        }
        for(const onStep of [false,true]){
            const x=onStep?stair+side*(1.21-.99*r()**3):u;
            const z=onStep?(floor(v/run)+.13+.74*r())*run:v;
            const h=onStep?trailLevel(floor(z/run)):y;
            const along=onStep?0:(sample(x,z+.01)-sample(x,z-.01))*50;
            const cross=onStep?0:(sample(x+.01,z)-sample(x-.01,z))*50;
            pivot.rotation.set(-Math.atan(along),PI/4,Math.atan(cross),'YXZ');
            pivot.rotateY(PI*r());
            const size=.014+.016*r();
            place(petals,x,z,h+.002,size,size,size,i%3?0xffd6e2:0xfff2f4);
        }
    }
}

function forestFloor(w,land,garden,trees){
    const {sample,contact}=land,r=w.rng;
    const {geo,material}=fern(w);
    const fans=new T.InstancedMesh(geo,material,360*7);
    const stone=new T.IcosahedronGeometry(1,3),pos=stone.attributes.position;
    for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),f=1+.18*sin(7*x+4*y)*cos(5*z);
        pos.setXYZ(i,x*f,min(.67,y*f)+.08*x,z*f);
    }
    const radial=stone.attributes.normal.clone();
    stone.computeVertexNormals();
    const normals=stone.attributes.normal;
    for(let i=0;i<normals.count;i++){
        const n=new T.Vector3().fromBufferAttribute(normals,i);
        n.lerp(new T.Vector3().fromBufferAttribute(radial,i),.56).normalize();
        normals.setXYZ(i,n.x,n.y,n.z);
    }
    stairVerge(w,land,stone);
    const rubble=new T.InstancedMesh(stone,w.mat('stone',0xc1bcb0),360);
    const litter=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshLambertMaterial(),360*12);
    const matrix=new T.Object3D(),c=new T.Color();
    for(const o of [fans,rubble,litter]){
        o.count=0;
        o.receiveShadow=true;
        o.castShadow=o===rubble;
        w.scene.add(o);
    }
    function plant(o,u,v,dy,a,b,d,color){
        matrix.position.set(...point(u,v,sample(u,v)+dy));
        matrix.rotation.set(-.16*r(),r()*6.28,.29*r()-.14);
        matrix.scale.set(a,b,d);
        matrix.updateMatrix();
        o.setMatrixAt(o.count,matrix.matrix);
        o.setColorAt(o.count++,c.setHex(color).multiplyScalar(.68+.49*r()));
    }
    // Cluster up-slope of the landing, with smaller colonies in rock crevices.
    for(let i=0;i<360;i++){
        const u=-17+37*r(),v=2.21+16*r();
        if(v<5.98 && u<4 || sin(.58*u+.22*v)+cos(.94*v-.4*u)<-.84)continue;
        const s=.18+.69*r()**2;
        if(i%3===0){
            plant(rubble,u,v,-.26*s,s*1.21,s*1.13,s,i%2?0x90916e:0xc5beb4);
            contact(u,v,.6+s*1.81);
            for(let j=0;j<7;j++){
                const a=2.4*j,du=u+s*cos(a),dv=v+s*sin(a);
                garden.patch(...point(du,dv,sample(du,dv)-.052),.34+.19*cos(7*j));
            }
        }
        if(i%4===0){
            const [x,y,z]=point(u,v,sample(u,v));
            garden.shrub(x,y-.13,z,.61+s);
        }
        for(let j=0;j<7;j++){
            const h=.19+r()*.54;
            plant(fans,u+.13*r(),v+.13*r(),-.035,h,h,h,0xc9db9b);
        }
        for(let j=0;j<12;j++){
            plant(litter,u+r()*1.55,v+r(),.018,.04+.046*r(),.009,.029,
                [0x946338,0x644835,0xcc8e52,0xc09572][j%4]);
        }
    }
    const root=w.mat('bark',0x684734);
    for(const [u,v] of trees){
        contact(u,v,4.6);
        for(let i=0;i<7;i++){
            let last=point(u,v,sample(u,v)+.32);
            const a=i*2.4+r(),length=.126+.092*r();
            for(let j=1;j<=9;j++){
                const x=u+length*j*cos(a+.08*sin(j*.74)),z=v+length*j*sin(a);
                const end=point(x,z,sample(x,z)+.077-j*.014);
                const radius=.155*.82**(j-1);
                w.beam(root,last,end,radius,radius*.82,7);
                last=end;
            }
        }
    }
}

// The shared fine tree has 16-sided leaders and smaller, independently
// culled laterals. Reuse the actual growth centres so the 24-sided bark
// meets the exact same roots, forks and flowers. Keep the index offsets
// used by the twig LOD, drawing only the remaining groups of that mesh.
function trailBark(w){
    const data=new MeshData();
    let bark;
    for(const tree of w.scene.children){
        const g=tree.geometry;
        if(tree.isInstancedMesh || !g?.attributes.damp || !g.index)continue;
        const {position,normal,uv}=g.attributes, stride=17;
        const ring=i=>i+stride<=uv.count && uv.getX(i)===0 && uv.getX(i+1)===.125 &&
            uv.getX(i+16)===2 && uv.getY(i)===uv.getY(i+16);
        const leaders=new Uint8Array(uv.count);
        let found=false;
        for(let i=0;i<uv.count;i++){
            if(!ring(i))continue;
            const start=i,points=[],radii=[],p=new T.Vector3();
            while(ring(i)){
                // At a quarter turn the radial normals are perpendicular,
                // even where the root flare is asymmetric.
                const n=new T.Vector3().fromBufferAttribute(normal,i);
                const c=new T.Vector3().fromBufferAttribute(position,i);
                c.addScaledVector(n,p.fromBufferAttribute(position,i+4).sub(c).dot(n));
                let radius=0;
                for(let j=0;j<16;j++)radius+=p.fromBufferAttribute(position,i+j).distanceTo(c);
                points.push(c);
                radii.push(radius/16);
                i+=stride;
            }
            if(points.length<4)continue;
            leaders.fill(1,start,i);
            data.ground=w.soil(points[0].x,points[0].z);
            limb(data,points,radii,24);
            found=true;
        }
        if(!found)continue;
        const indices=g.index.array;
        let start=0;
        for(let i=0;i<indices.length;i+=3){
            if(!leaders[indices[i]] && !leaders[indices[i+1]] && !leaders[indices[i+2]])continue;
            if(i>start)g.addGroup(start,i-start,0);
            start=i+3;
        }
        if(start<indices.length)g.addGroup(start,indices.length-start,0);
        bark=tree.material;
        tree.material=[bark];
    }
    if(bark){
        for(let i=1;i<data.uvs.length;i+=2)data.uvs[i]*=1.92;
        w.mesh(data.geometry(),bark);
    }
}

function hillside(w,land) {
    const {sample,box,us,bends}=land,trees=[];
    const landBend=u=>bends[us.findIndex(a=>a>=u)];
    const r=w.rng,shrubbery=gardens(w);
    const cedars=[0x405232,0x546630,0x435037,0x3b492c];
    const palette=a=>a[floor(r()*a.length)];
    for(let i=0;i<29;i++){
        const u=stair+(i%2?-1:1)*(3.6+r()),v=-82+i*4;
        if(abs(v+48)<5 || abs(v)<4 || v>30 || v< -52 && abs(u+v+82)<13)continue;
        const [x,y,z]=point(u,v,sample(u,v));
        const near=w.ultra && abs(v+24)<12;
        w.tree(i%5?'cherry':'cedar',x,y,z,7+r()*2,i%5?0xffe4ec:0x384c39,near?2:1);
    }
    // A stepped stone garden behind the upper landing.
    const stone=w.mat('stone',0x797a72,2,.5);
    for(let i=-11;i<=10;i++){
        const u=i*.94;
        for(let j=0;j<3;j++){
            const v=5.8+j*.18;
            box(stone,u,v,level(0)-.08+j*.19,.933,.41,.32);
        }
        if(i%3===0){
            const v=6.54, [x,y,z]=point(u,v,sample(u,v));
            shrubbery.shrub(x,y,z,.75+r()*.32);
        }
    }
    const wick=new T.MeshLambertMaterial({color:0xa08d76,emissive:0xffaf60});
    w.glow(wick,0,2.25);
    for(const u of [-16,-8,1.6]){
        const [x,y,z]=point(u,4.2,sample(u,4.2));
        w.lantern(x,y,z,1.09);
        w.box(wick,x,y+1.31*1.09,z,.28,.35,.28);
    }
    for(let i=0;i<7;i++){
        const u=-17+i*3.4-(i===3?1.3:0),v=6.8+r()*1.4;
        const [x,y,z]=point(u,v,sample(u,v));
        trees.push([u,v]);
        w.tree('cherry',x,y,z,7.1+r(),0xffe8e7,1);
    }
    for(let i=0;i<660;i++) {
        const s=-18+31*r(),t=3.02+r()*11;
        const [x,y,z]=point(s,t,sample(s,t));
        if(r()<.6)shrubbery.patch(x,y-.035,z,.27+.38*r());
        else shrubbery.shrub(x,y,z,.26+.47*r());
    }
    for(const [u,v] of [[7.6,9.4],[12.3,8.4],[13,14.2],[5.2,15]]){
        trees.push([u,v]);
        w.tree('cedar',...point(u,v,sample(u,v)),8+3*r(),0x425335,1);
    }
    forestFloor(w,land,shrubbery,trees);
    shrubbery.finish();
    for(let i=0;i<2700;i++){
        const u=250+r()*1830,v=276+r()*465+landBend(u);
        const [x,y,z]=point(u,v,sample(u,v));
        if(y>28)w.tree('cedar',x,y-.6,z,13+r()*21,0x394e39,0);
    }
    // Let scattered stands thin out along the spurs, including the valley
    // behind the town. Use the same cedar silhouettes as the near forest.
    // The outer edge of the cape has a different coastline on each side.
    for(let i=0;i<380;i++) {
        const a=i*2.39996;
        const radius=266+765*r()**1.5;
        const cu=radius*sin(a),cv=radius*abs(cos(a));
        const span=23+45*r();
        const shade=palette(cedars);
        for(let j=0;j<52;j++) {
            const angle=2.4*j+a,dist=span*Math.sqrt(r());
            const u=cu+dist*cos(angle),v=cv+dist*sin(angle);
            const d=hypot(u,v);
            if(d<204+34*r() || v<64+27*sin(.038*u))continue;
            const h=sample(u,v);
            // Skip rooftops and the low, sandy coves, even where a bend
            // carries the opposite shoreline into the same v interval.
            if(h<21 || (abs(u)>198 && h<42+6*r()))continue;
            const size=(9.2+r()*12.3)*(1+.41*smoothstep(d,318,672))*(1-.34*dist/span);
            const [x,,z]=point(u,v,h);
            w.tree('cedar',x,h-.08,z,size,shade,0);
        }
    }
}

function stations(w,land){
    const {box,block}=land;
    const pier=w.mat('stone',0x817d78,4,2);
    const red=w.mat('wood',0x913a26);
    // The lower terminal stands on a breakwater linked to the promenade.
    const u=66;
    box(pier,u,-161,.12,22,18,3.8);
    box(pier,u,-135,.34,7.6,40,2.7);
    for(let i=0;i<27;i++){
        const v=-116-i*1.38;
        for(const side of [-1,1]){
            const a=u+side*3.55;
            box(red,a,v,2.17,.14,.14,1.26);
            box(red,a,v,2.72,.12,1.39,.12);
            box(pier,a+side*.45,v,.47,1.57,1.47,1.39);
        }
    }
    block(u,-144,7.6,53,-2,2);
    for(let j=0;j<60;j++){
        const a=j*PI/30;
        box(pier,u+11*cos(a),-161+9*sin(a),.37,2.1,2.8,1.2+1.15*w.rng());
    }
    const wall=w.mat('plaster',0xead9b6,3,2),roof=w.mat('tile',0x394751,6,3);
    const timber=w.mat('wood',0x694632),glass=new T.MeshStandardMaterial({color:0x264054,roughness:.2,emissive:0xffad5e});
    w.glow(glass,0,.95);
    for(const end of [-106,96]){
        const x=16.54+end*cos(.61),z=-98+end*sin(.61),y=eyeHeight(x);
        const sign=Math.sign(end),cx=x+sign*4;
        for(const dx of [-4,4])for(const dz of [-4,4]){
            const low=w.soil(cx+dx,z+dz)-1;
            w.box(timber,cx+dx,(y+low)/2,z+dz,.4,y-low+2,.4);
            w.block(cx+dx,z+dz,.4,.4,low,y+1);
        }
        w.box(timber,cx,y-5.39,z,10,.45,10);
        if(end<0){
            w.box(wall,cx,(y-3.4)/2,z,8.15,y-6.98,8.15);
            for(let floor=3;floor<y-5.5;floor+=2.9){
                w.box(glass,cx,floor,z,8.22,1.41,8.22);
                w.box(roof,cx,floor+.8,z,8.56,.17,8.56);
            }
        }
        w.box(wall,cx+sign*2,y-2.11,z,5.5,6.2,9.7);
        for(const side of [-1,1]){
            w.box(roof,cx,y+1.66,z+side*2.78,11.8,.34,5.95,side*.26);
            w.box(glass,cx+sign*2,y-1.84,z+side*4.86,5,1.88,.08);
            w.box(glass,cx+sign*2+side*2.76,y-1.84,z,.08,1.88,8.8);
            for(let i=-4;i<=4;i++)w.box(timber,cx+sign*2+side*2.84,y-1.96,z+i,.15,6,.16);
        }
        w.box(roof,cx,y+2.48,z,12,.42,.54);
        w.box(timber,cx,y+.86,z,10,.55,10.4);
        for(let i=0;i<8;i++)w.box(wall,cx,y+1.14+.15*i,z,10,.16,9.6-i*1.2);
        w.block(cx,z,10,10,y-5.62,y+2.7);
    }
}

export function build(w) {
    w.dof={maxFarBlur:0};
    w.scatterScale.value=.09;
    w.night=w.nightMix;
    const eye=level(0)+1.58,shelf=level(-140)+1.58;
    const land=terrain(w);
    const ground=gardenWalk(w,land);
    stations(w,land);
    hillside(w,land);
    const shore=coast(w,eye,land);
    w.indoor=(x,y,z)=>y>ground(x,z)+12;
    return {
        views:[
            {eye:[0,eye,0],at:[0,eye-4.11,-100],fov:34,portraitLift:21,portraitYaw:-.123},
            {eye:point(-34.9,-47.1,shelf),at:[-53,shelf-5,-48],fov:56},
            {eye:point(stair,-24,level(floor(-24/run))+1.58),at:point(stair,-14,level(-42)+.72),fov:65},
            {eye:[37,188,123],at:[-31,24,-213],fov:56,fly:true}
        ],
        light:[
            [[-.25,.087,-1],0xffb36e,3.69,1.19,.96,0xf7b699,0x735d92,'dusk'],
            [[-.62,.58,.45],0xfff0db,3.15,1.57,1.03,0xa4cce8,0x1e73bf,'dawn'],
            [[-.22,.18,-.91],0xb5cfff,.89,.86,.81,0x475688,0x11214a,'blue']
        ],
        radius:203,flightMargin:20,ceiling:267,landingRadius:132,walkFov:57,
        flightSpeed:p=>9+min(34,max(0,p.y-ground(p.x,p.z)-3)*.46),shadow:[-17,46,-3,104],
        walkable:(x,z)=>ground(x,z)>.035 && (abs((x+z)*k+101)>2.82 || abs((x-z)*k-stair)<1.29),
        partition(){
            if(w.ultra)trailBark(w);
            // Restrict the coverage change to this hillside's shared tree batches.
            const leaves=new Set(w.scene.children.map(o=>o.material).filter(m=>m?.map===w.foliageAtlas));
            for(const material of leaves){
                material.alphaToCoverage=w.ultra;
                if(w.ultra)material.alphaTest=.24;
                const prepare=material.onBeforeCompile,key=material.customProgramCacheKey;
                material.customProgramCacheKey=()=>key()+' sumaura';
                material.onBeforeCompile=shader=>{
                    prepare(shader);
                    shader.fragmentShader=shader.fragmentShader
                        .replace(/texture2D\(map,vMapUv,-[.\d]+\)/,'texture2D(map,vMapUv,.24)')
                        .replace('coverage += fringe * (.26 * speckle - .11);','')
                        .replace('#include <opaque_fragment>',`
                            outgoingLight*=mix(1.,.62,smoothstep(.17,.74,diffuseColor.r));
                            #include <opaque_fragment>
                        `);
                };
            }
        },
        fog:.00112,driftCount:165,ground,occupied:shore.occupied,update:shore.update
    };
}
