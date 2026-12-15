import * as T from 'three';
import { bank, trail, kairo } from './kairo.js?v=89';
import { frameMaples } from './lakeside-maples.js?v=89';

const { sin, cos, exp, abs, hypot, max, min, floor } = Math;
const { lerp, smoothstep } = T.MathUtils;
const bell = (x,z) => exp(-x*x-z*z);
const peakX=16, peakZ=-1250;

// The shoreline faces south (-Z). Keep the plateau below the eastern shoulder
// low enough to see the forested skirt from both the bank and the jetty.
function basin(x,z) {
    const shore = 195*(hypot(x/394,(z+197)/194)-1)
        + (5*sin(x*.065+z*.022)+8*cos(.05*z-.031*x)+2*sin(z*.14+x*.102));
    const hills=smoothstep(hypot(x,z),224,805);
    const u=x+34*sin(z*.008)+21*cos(.013*x-z*.006);
    const v=z+27*sin(x*.013+z*.005);
    const fine=1-smoothstep(hypot(x,z),490,1100);
    const folds = (sin(.037*u+.021*v)*cos(v*.053)+.46*sin(.074*u-.045*v)
        +.21*sin(u*.158+v*.094)+.11*cos(u*.26-v*.203))*fine;
    const inland = 32+22*sin(x*.009+z*.007)*sin(.016*z+.004*x)+9*folds
        + hills*(56+37*sin(u*.012+v*.005)*cos(v*.007)+26*cos(.004*v-.015*u))
        +120*bell((x-240)/201,(z-220)/130)+83*bell((x+265)/156,(z-115)/90)
        +70*bell((x+423)/180,(z+279)/141)+47*bell((x-415)/105,(z+234)/142);
    const ridge = 59*bell((x+164)/71,(z+431+.46*x)/75)
        + 29*bell((x-225)/100,(z+394-.27*x)/75);
    const valley = smoothstep(abs(x),113,387)*smoothstep(-z,33,236);
    const distant = max(1.8,inland)*max(valley,1-smoothstep(-z,28,360))
        + ridge + 2.6*folds+5;
    const slope = lerp(min(3.1,shore*.23),max(2,distant),smoothstep(shore,0,104));
    let y = max(-14,slope);
    const near = max(smoothstep(abs(x),56,98),smoothstep(z,51,112),smoothstep(-z,8,18));
    if (near<1) y=lerp(bank(x,z),y,near);
    return lerp(y,69+32*sin(x*.003+z*.005)*cos(z*.004),smoothstep(hypot(x,z),1280,2520));
}

// GSI DEM10B, around 35.3628 N 138.731 E. Resampled facing the north
// shore (west to screen right), in metres, gzip / little-endian Int16 row
// deltas. Keep the original elevation samples for walking and relighting.
const size=1024, spacing=.62;
async function readSummit() {
    const response=await fetch(new URL('../assets/fuji.dem?v=89',import.meta.url));
    if(!response.ok) throw new Error('Fuji terrain '+response.status);
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    const m=new Int16Array(await new Response(stream).arrayBuffer());
    if(m.length!==size*size) throw new Error('Incomplete Fuji terrain');
    for(let i=0;i<m.length;i++) if(i%size) m[i]+=m[i-1];
    return m;
}
const elevations=await readSummit();

function summitHeight(x,z) {
    const u=x/spacing+(size-1)*.5, v=z/spacing+(size-1)*.5;
    const i=floor(u), j=floor(v), k=j*size+i, m=elevations;
    const north=lerp(m[k+size],m[k+size+1],u-i);
    return (lerp(lerp(m[k],m[k+1],u-i),north,v-j)-830)*.076;
}

// The grid spacing grows away from the crater. Recover the smaller gullies
// in the normal and shelter terms, filtered together in the mip chain.
function reliefMap() {
    const m=elevations, rgba=new Uint8ClampedArray(4*m.length);
    for(let z=10;z<size-10;z++) for(let x=10;x<size-10;x++) {
        const i=x+z*size;
        const dx=m[i-2]-m[i+2], dz=m[i-size*2]-m[i+size*2];
        const scale=127/Math.sqrt(dx*dx+dz*dz+31.2*31.2);
        const valley=(m[i-10]+m[i+10]+m[i-size*10]+m[i+size*10])*.25-m[i];
        rgba[4*i]=128+dx*scale;
        rgba[4*i+1]=128+dz*scale;
        rgba[4*i+2]=128+valley*10;
        rgba[4*i+3]=255;
    }
    const map=new T.DataTexture(new Uint8Array(rgba.buffer),size,size);
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.anisotropy=4;
    map.needsUpdate=true;
    return map;
}

function volcano(x,z) {
    const u=x-peakX, v=z-peakZ, r=hypot(u,v);
    if(r<140) return summitHeight(u,v);
    const outlying=smoothstep(r,294,740);
    const s=x+outlying*(53*sin(.007*z+.003*x)+17*cos(.012*x-.015*z));
    const t=z+outlying*(49*cos(.006*x-.002*z)+24*sin(.014*z+.009*x));
    const f=sin(s*.042+t*.032)*cos(t*.028)+.52*sin(.122*s-.055*t)+.19*cos(s*.237+t*.207);
    const mountains = 39 + 27*sin(s*.006+t*.003)*cos(.009*t)+13*f*(1-smoothstep(r,851,1500))
        + 19*sin(s*.017+cos(t*.01))*cos(t*.012+s*.007)+14*cos(.014*t-s*.011)
        + 89*bell((x+870)/265,(z+934)/180)+110*bell((x-681)/186,(z+1490)/250);
    // The toe fans out into the compressed foothills beyond the survey.
    const foot=111*exp(-.00294*(r-245))*(1-smoothstep(r,430,870));
    const apron=foot+1.78*f;
    const slope=r<308 ? lerp(summitHeight(u,v),apron,smoothstep(r,140,308)) : apron;
    return max(2,slope,mountains*smoothstep(r,493,938)*smoothstep(-z,605,952));
}

function axis(start, ...bands) {
    const list=[start];
    for(const [to,n] of bands) {
        for(let i=1;i<=n;i++) list.push(lerp(start,to,i/n));
        start=to;
    }
    return list;
}

function cell(axis,x) {
    let l=0, h=axis.length-1;
    while(h-l>1) {
        const m=(l+h)>>1;
        if(x<axis[m]) h=m;
        else l=m;
    }
    return l;
}

// A single sample buffer per region supports the rendered mesh, footfalls
// and roots. Group triangles spatially to reject hidden slopes early.
function field(w,xs,zs,altitude,material,paint) {
    const width=xs.length, height=zs.length;
    const data=new Float32Array(width*height);
    for(let j=0;j<height;j++) for(let i=0;i<width;i++)
        data[j*width+i]=altitude(xs[i],zs[j]);
    for(let j=0;j<height-1;j+=80) for(let i=0;i<width-1;i+=80) {
        const cols=min(width-i-1,80), rows=min(height-j-1,80);
        const g=new T.PlaneGeometry(1,1,cols,rows);
        const {position,normal,uv}=g.attributes;
        const tint=new T.BufferAttribute(new Float32Array(position.count*3),3);
        g.setAttribute('color',tint);
        let top=-Infinity;
        for(let b=j,k=0;b<=j+rows;b++) for(let a=i;a<=i+cols;a++,k++) {
            const x=xs[a], z=zs[b], y=data[a+width*b];
            position.setXYZ(k,x,y,z);
            top=max(top,y);
            uv.setXY(k,x*.39,z*.39);
            const left=max(0,a-1),right=min(width-1,a+1),back=max(0,b-1),front=min(height-1,b+1);
            const dx=(data[left+width*b]-data[right+width*b])/(xs[right]-xs[left]);
            const dz=(data[a+width*back]-data[a+width*front])/(zs[front]-zs[back]);
            const n=hypot(dx,1,dz);
            normal.setXYZ(k,dx/n,1/n,dz/n);
            const c=paint(x,y,z);
            tint.setXYZ(k,c.r,c.g,c.b);
        }
        if(top<0) continue;
        // The lake writes opaque depth. Retain every shore-crossing triangle
        // and the complete height samples, but skip the fully submerged bed.
        const index=g.index.array;
        let count=0;
        for(let t=0;t<index.length;t+=3) {
            const a=index[t], b=index[t+1], c=index[t+2];
            if(max(position.getY(a),position.getY(b),position.getY(c))<-.01) continue;
            index[count++]=a; index[count++]=b; index[count++]=c;
        }
        g.setDrawRange(0,count);
        w.mesh(g,material,false,true);
    }
    return (x,z)=>{
        const i=cell(xs,x),j=cell(zs,z),k=i+width*j;
        const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
        if(u+v<1) return data[k]*(1-u-v)+data[k+1]*u+data[k+width]*v;
        return data[k+width+1]*(u+v-1)+data[k+1]*(1-v)+data[k+width]*(1-u);
    };
}

// Both shaders meet on the same noisy, weathered apron. Warp the rock UVs
// at two unrelated scales before fine detail disappears into aerial haze.
const apron=`
    uniform sampler2D groveShade;
    uniform vec3 sunDir,sunColor,haze;
    // Use ray length on both sides of the mesh join. Camera-space Z makes
    // a visible change of haze at the sides of a wide or oblique view.
    vec3 lowland(vec3 color,float d) {
        return mix(color,haze,1.-exp(-.000000247*d*d));
    }
    vec3 horizonFade(vec3 color,vec3 ray,float d) {
        float mu=max(0.,dot(ray/max(.01,d),sunDir));
        vec3 sky=haze*1.48+sunColor*(.28*pow(mu,8.)+.53*pow(mu,70.));
        return mix(color,sky,smoothstep(2250.,4880.,d));
    }
    float contact(vec2 p) {
        vec2 st=(p+vec2(768.,932.))/1536.;
        vec2 margin=min(st,1.-st);
        return 1.-.68*texture2D(groveShade,st).r*smoothstep(.0,.018,min(margin.x,margin.y));
    }
    vec3 apron(vec2 p) {
        vec2 q=p*.0027;
        vec2 offset=vec2(texture2D(noiseMap,q).r,texture2D(noiseMap,q.yx+.39).r)-.5;
        float soil=texture2D(rock,p*.27+offset*.36).g;
        float gravel=texture2D(noiseMap,mat2(.73,.68,-.68,.73)*p*.017+offset*.27).r;
        return vec3(.038,.049,.057)*(.52+.46*soil+.61*gravel+.49*offset.x);
    }
`;

function highlands(w,xs) {
    const stone=w.texture('stone',1,1,true);
    const mountain = new T.ShaderMaterial({
        uniforms:{ rock:{value:stone}, noiseMap:{value:w.texture('haze')},
            sunDir:w.sunDir, sunColor:w.sunColor, haze:{value:w.scene.fog.color},
            summit:{value:new T.Vector2(peakX,peakZ)}, groveShade:w.groveShade,
            reliefMap:{value:reliefMap()}, span:{value:size*spacing} },
        vertexShader:`
            varying vec3 pos,n;
            void main(){
                pos=position;
                n=normal;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec3 pos,n;
            uniform vec2 summit;
            uniform float span;
            uniform sampler2D noiseMap,rock,reliefMap;
            ${apron}
            void main(){
                vec2 p=pos.xz-summit;
                float r=length(p), h=pos.y, d=length(cameraPosition-pos);
                vec3 detail=texture2D(reliefMap,.5+p/span).rgb;
                float measured=1.-smoothstep(241.,306.,r);
                vec2 slope=(detail.rg*255.-128.)/127.;
                vec3 normalDEM=vec3(slope.x,sqrt(max(.01,1.-dot(slope,slope))),slope.y);
                vec3 N=normalize(mix(normalize(n),normalDEM,.84*measured));
                float valley=(detail.b-.5)*measured;
                vec2 warp=vec2(texture2D(noiseMap,p*.00113).r,
                               texture2D(noiseMap,p.yx*.00113+.31).r)-.5;
                float facet=dot(N,sunDir);
                float crag=texture2D(noiseMap,p*.008+warp*.05).r;
                float chips=texture2D(noiseMap,p*.051+warp*.1).r;
                float basalt=texture2D(rock,p*.16+warp*.23).g;
                // Snow collects in sheltered channels and falls away from
                // the steeper ribs. Both respond to the same actual relief.
                vec2 fall=p/max(18.,r);
                float chute=texture2D(noiseMap,fall*.79+warp*.052).g;
                float drift=valley*82.+(crag-.5)*31.+(chute-.5)*48.+(chips-.5)*21.;
                float line=h+drift-133.-7.*facet+38.*(N.y-.84);
                float snow=smoothstep(-5.,7.,line)*(1.-smoothstep(209.,278.,r));
                float exposed=N.y+.22*valley+.11*(chips-.5)+.068*(chute-.5);
                snow*=smoothstep(.60,.845,exposed);
                float key=smoothstep(.105,.74,facet-.42*max(0.,valley));
                float grain=.64+.4*crag+.23*chips+.21*basalt;
                vec3 scree=mix(vec3(.043,.057,.068),vec3(.062,.055,.061),smoothstep(78.,125.,h));
                scree*=grain*(.71+max(0.,facet)*1.27-.56*valley);
                float day=smoothstep(.12,.82,sunColor.r);
                vec3 skylight=vec3(.111,.231,.417)*(.84-.74*valley+.19*grain);
                vec3 ice=skylight*(.49+.51*day)+sunColor*key*(.109+.96*day)*grain;
                ice+=sunColor*(1.-sunColor.b)*smoothstep(176.,220.,h)*.34;
                vec3 land=mix(scree*sunColor,ice,snow);
                // Blend the exposed rock into the basin before applying haze.
                // Only elevation changes the density, including on the far side.
                vec3 foothill=apron(pos.xz)*contact(pos.xz);
                float relief=.53+.81*max(0.,facet)+.4*warp.y;
                // Breaks in the timber line are bands of russet larch,
                // not the same tint as the talus above.
                float larch=texture2D(noiseMap,pos.xz*vec2(.008,.017)+warp*.16).g;
                float stands=texture2D(noiseMap,pos.xz*.066).r;
                foothill+=vec3(.069,.027,.006)*smoothstep(.49,.79,larch+.39*(stands-.5))*smoothstep(620.,788.,-pos.z);
                foothill*=mix(vec3(1.),sunColor*relief,smoothstep(600.,830.,-pos.z));
                land=mix(land,foothill,smoothstep(265.,585.,r+warp.x*96.));
                // Exponential molecular and low aerosol layers. Use the
                // mean density along the ray so the bank and drone shots
                // share a horizon, including in the reflected camera.
                float height=max(0.,cameraPosition.y)+max(0.,h);
                float dust=exp(-height*.013)*d*.00031;
                dust*=.88+.25*texture2D(noiseMap,pos.xz*vec2(.0012,.006)).g;
                vec3 tau=vec3(.000051,.000102,.000219)*d*exp(-height*.0019);
                float mu=max(0.,dot(normalize(pos-cameraPosition),sunDir));
                vec3 mist=haze*.86+sunColor*(.084+.26*pow(mu,8.));
                vec3 air=mix(land,mist,1.-exp(-tau-dust));
                float alpine=smoothstep(600.,856.,-pos.z);
                land=mix(lowland(land,d),air,alpine);
                gl_FragColor=vec4(horizonFade(land,pos-cameraPosition,d),1.);
            }`
    });
    const c=new T.Color();
    return field(w,xs,
        axis(-8200,[-3590,8],[-2240,13],[-1660,15],[-1410,20],[-1090,133],[-883,24],[-600,18]),
        (x,z)=>{
            const skirt=76*sin(x*.009)+42*cos(x*.021);
            const join=smoothstep(-z,600,839+skirt);
            return lerp(basin(x,z),volcano(x,z),join);
        },mountain,()=>c);
}


function foothills(w,xs,upper) {
    const soil=w.texture('soil',1,1,true);
    w.externalMaps=[soil];
    const turf=w.mat('moss',0xffffff);
    turf.vertexColors=true;
    turf.normalScale.setScalar(.39);
    turf.roughnessMap=null;
    turf.onBeforeCompile=shader=>{
        shader.uniforms.soil={value:soil};
        shader.uniforms.rock={value:w.texture('stone',1,1,true)};
        shader.uniforms.noiseMap=w.sky.noiseMap;
        shader.uniforms.groveShade=w.groveShade;
        shader.uniforms.sunDir=w.sunDir;
        shader.uniforms.sunColor=w.sunColor;
        shader.uniforms.haze=w.sky.horizon;
        shader.fragmentShader='uniform sampler2D rock,soil,noiseMap;\n'+apron+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 broad=vMapUv*.008;
            vec2 warp=vec2(texture2D(noiseMap,broad).r,texture2D(noiseMap,broad.yx+.43).r)-.5;
            vec3 moss=texture2D(map,vMapUv+warp*.32).rgb;
            vec3 dirt=texture2D(soil,vMapUv*.83+warp*.29).rgb;
            float clearing=smoothstep(.18,.7,vColor.r-vColor.g+.15*dirt.r);
            float canopy=texture2D(noiseMap,vMapUv*.029+warp*.24).r;
            vec3 turf=mix(moss,dirt,clearing);
            turf=mix(turf,vec3(.57,.62,.55),.77*smoothstep(32.,154.,length(vViewPosition)));
            diffuseColor.rgb*=turf*(.67+.65*canopy+warp.x*.43);
        `).replace('#include <opaque_fragment>',`
            vec3 foothill=apron(vMapUv/.39);
            outgoingLight=mix(outgoingLight,foothill,smoothstep(495.,600.,-vMapUv.y/.39));
            outgoingLight*=contact(vMapUv/.39);
            #include <opaque_fragment>
        `).replace('#include <fog_fragment>',`
            float d=length(vViewPosition);
            vec3 ray=-vViewPosition*mat3(viewMatrix);
            gl_FragColor.rgb=horizonFade(lowland(gl_FragColor.rgb,d),ray,d);
        `);
    };
    const c=new T.Color(), earth=new T.Color(0xeebf87);
    return field(w,xs,
        axis(-600,[-350,40],[-45,40],[-8,19],[6,64],[32,81],[58,39],[180,28],[650,38],[1630,27],[2780,12],[8200,9]),
        (x,z)=>z===-600 ? upper(x,z) : basin(x,z),turf,(x,y,z)=>{
            const shade=(sin(x*.158+z*.17)*.14+cos(x*.24-z*.09)*.16)*(1-smoothstep(hypot(x,z),70,220));
            const near=1-smoothstep(max(abs(x),abs(z-20)),27,93);
            c.setHex(y<.54 ? 0x797365 : 0x54645a);
            c.multiplyScalar(.52+shade+near*.74);
            if(near) c.lerp(earth,trail(x,z));
            return c;
        });
}

function weather(w) {
    w.dome.fragmentShader=`
        uniform vec3 zenith, sunDir, sunColor, horizon;
        uniform sampler2D noiseMap;
        uniform float time;
        varying vec3 ray;
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y), mu=max(0.,dot(d,sunDir));
            float blaze=pow(mu,8.);
            vec3 sky=mix(horizon*1.48,zenith,1.-exp(-h*7.4));
            vec2 p=d.xz/(.08+h)*vec2(.26,.58)+vec2(.0012*time,0.);
            float vapor=texture2D(noiseMap,p).r*.72+texture2D(noiseMap,p*3.5).r*.28;
            // A thin lenticular wisp in the lee of the rim, anchored
            // in the world so it also tracks correctly in the lake.
            vec3 peak=vec3(43.,241.,-1250.)-cameraPosition;
            vec3 q=d*dot(d,peak)-peak;
            float filaments=texture2D(noiseMap,q.xy*vec2(.003,.042)+time*vec2(-.0009,0.)).r;
            float veil=exp(-pow(abs(q.y+.00028*q.x*q.x),2.)*.016-dot(q.xz,q.xz)*.000054);
            sky=mix(sky,horizon+sunColor*.45,.29*veil*smoothstep(.35,.69,filaments)*step(0.,dot(d,peak)));
            sky+=sunColor*(smoothstep(.57,.82,vapor)*.055*smoothstep(.02,.29,h)
                +.28*blaze+pow(mu,70.)*.53+pow(mu,1120.)*3.+smoothstep(.99991,.99996,mu)*14.);
            gl_FragColor=vec4(sky,1.);
        }`;
    return [
        [[.81,.45,-.42],0xffedd3,3.46,1.44,1.04,0x99c9ef,0x165395],
        [[-.53,.19,-.84],0xffa258,3.97,1.14,1.01,0xffb27e,0x514d83,'dusk'],
        [[.38,.36,.69],0x98bbff,1.54,1.26,.81,0x9885a1,0x12294f,'blue']
    ];
}

// Sum the slopes of a small set of waves on a periodic domain. Storing the
// two derivatives lets the GPU filter out subpixel wavelets in the distance.
function ripples() {
    const size=256, pixels=new Uint8Array(size*size*2);
    const waves=Array.from({length:32},(_,i)=>{
        const a=1.58+.9*sin(94.8*i), f=5+(i*71)%43;
        return [Math.round(f*cos(a)),Math.round(f*sin(a)),i*4.3];
    });
    for(let z=0,k=0;z<size;z++) for(let x=0;x<size;x++) {
        let dx=0,dz=0;
        for(const [u,v,phase] of waves) {
            const value=sin((x*u+z*v)*(2*Math.PI/size)+phase);
            dx+=u*value;
            dz+=v*value;
        }
        pixels[k++]=T.MathUtils.clamp(128+dx*.64,0,255);
        pixels[k++]=T.MathUtils.clamp(128+dz*.47,0,255);
    }
    const map=new T.DataTexture(pixels,size,size,T.RGFormat);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
    map.anisotropy=4;
    map.needsUpdate=true;
    return map;
}

function lake(w) {
    const surface=w.mirror(new T.PlaneGeometry(884,520).rotateX(-Math.PI/2),0,0,-192,true);
    surface.userData.surface='lake';
    const mat=surface.material;
    mat.defines.SHORE=1;
    mat.transparent=false;
    // Let opaque stones and banks reject occluded ripple samples.
    surface.renderOrder=.5;
    Object.assign(mat.uniforms,{sunDir:w.sunDir,sunColor:w.sunColor,zenith:w.sky.zenith,
        horizon:w.sky.horizon,waves:{value:ripples()}});
    mat.fragmentShader=`
        uniform sampler2D reflection,surface,waves;
        uniform vec3 sunDir,sunColor,zenith,horizon;
        uniform float time;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 p=worldPos.xz;
            vec3 view=cameraPosition-worldPos;
            float d=length(view);
            view/=d;
            // Short capillary ripples ride two oblique, independently advected
            // wave trains. Use the local surface normal for both sun and sky.
            vec2 weather=p*.0021+vec2(.0003,-.0005)*time;
            vec2 bend=vec2(texture2D(surface,weather).r,texture2D(surface,weather.yx+.34).r)-.5;
            vec2 f=(p+.78*bend)*vec2(.137,.088);
            float gust=texture2D(surface,p*.011+bend*.23+time*.0037).r;
            vec2 a=texture2D(waves,f+vec2(.009,-.028)*time+gust*.019,-.5).rg-.5;
            vec2 b=texture2D(waves,mat2(.96,.28,-.28,.96)*f*1.73+vec2(.016,.053)*time,-.5).rg-.5;
            vec2 c=texture2D(waves,f*.32+vec2(-.005,.012)*time,-1.).rg-.5;
            float chop=texture2D(surface,(p+.54*bend)*vec2(.32,.28)+vec2(.023,.029)*time,-1.6).r-.5;
            float averaged=smoothstep(.08,.58,length(fwidth(p)))*smoothstep(8.,38.,cameraPosition.y);
            vec2 swell=vec2(0.,texture2D(surface,mat2(.83,.55,-.55,.83)*p*.034+bend*.44+time*.0073).r-.5);
            vec2 slope=mix((a+.69*b+.81*c)*(.043+.022*gust)+vec2(.009,.044)*chop,
                           .018*swell+.008*bend+.018*c,averaged);
            // Short fetch at the lee bank leaves a quiet strip of water.
            // Give the open lake broader ripples without sharpening the horizon.
            float fetch=smoothstep(15.,102.,-p.y+8.*bend.x);
            float wind=mix(.25,.96,fetch)*(.62+.78*gust);
            slope*=wind;
            vec3 normal=normalize(vec3(slope.x,1.,slope.y));
            vec2 uv=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 shift=(mat3(viewMatrix)*(reflect(-view,normal)-vec3(-view.x,view.y,-view.z))).xy;
            shift*=min(1.,min(uv.y,1.-uv.y)*13.)*(.53-.44*smoothstep(29.,185.,d));
            // Keep the far-bank sample just inside the reflected land.
            // The sky on the other side of the oblique clip is much brighter.
            shift.y-=smoothstep(92.,265.,d)*1.5/float(textureSize(reflection,0).y);
            vec3 light=texture2D(reflection,uv+shift).rgb;
            float grazing=pow(1.-clamp(dot(view,normal),0.,1.),5.);
            float fresnel=.021+.979*grazing;
            float facet=dot(normalize(vec3(view.x,0.,view.z)+.0001),normal);
            float sun=max(0.,dot(reflect(-view,normal),sunDir));
            vec3 blue=mix(vec3(.024,.068,.073),vec3(.024,.067,.108),smoothstep(2.,17.,-p.y));
            vec3 water=mix(blue+zenith*.061,light*vec3(.78,.86,.93),.25+.66*fresnel);
            water+=vec3(.012,.03,.051)*smoothstep(24.,144.,d);
            // The shallow, tree-covered inlet has a mossy bed under
            // the same reflected sky. It opens out at the stone bridge.
            float sheltered=smoothstep(-3.,4.,p.y)*(1.-smoothstep(2.,5.,abs(p.x+8.)));
            vec3 stream=vec3(.026,.043,.021)*(.46+gust)+light*vec3(.23,.29,.22)*(.86+.4*fresnel);
            water=mix(water,stream,sheltered);
            water+=sunColor*(.48*pow(sun,120.)+3.9*pow(sun,3020.));
            water*=clamp(1.+facet*7.2+wind*((.17*(b.y-a.y)+.28*chop)*(1.-averaged)+.13*(gust-.5)),.49,1.6);
            water=mix(water,horizon*.78,smoothstep(510.,2190.,d));
            gl_FragColor=vec4(water,1.);
        }`;
}

function woodland(w,soil) {
    let seed=563169;
    const rng=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const reds=[0x944627,0x85401b,0xd88424,0x955622,0x796333,0xb52512];
    const greens=[0x344d3e,0x224037,0x444936,0x284348];
    // Bake only diffuse contact at the tree bases outside the live shadow map.
    const shade=w.groveShade.value.image.data;
    function darken(x,z,r) {
        const u=(x+768)/3-.5, v=(z+932)/3-.5;
        for(let j=Math.ceil(v-r);j<=v+r;j++) for(let i=Math.ceil(u-r);i<=u+r;i++) {
            const k=j*512+i;
            const opacity=1-smoothstep(hypot(i-u,j-v),0,r);
            shade[k]=max(shade[k],255*opacity);
        }
    }
    const inns=[];
    const roof=w.mat('tile',0x3d4244,4,2);
    const plaster=w.mat('plaster',0x928474,4,2);
    const frame=w.mat('wood',0x654630,3,1);
    const glass=new T.MeshStandardMaterial({color:0x192432,roughness:.25});
    glass.emissive.setHex(0xffaa52);
    w.glow(glass,0,.54);
    for(let x=-123;x<=127;x+=10+rng()*16) {
        if(rng()<.44) continue;
        let z=-335;
        while(z>-450 && soil(x,z)<.24) z-=1;
        z-=6.4+rng()*17;
        const y=soil(x,z), span=5.1+rng()*5, h=2.9+rng()*2.25;
        inns.push([x,z]);
        w.box(plaster,x,y+h/2-1,z,span,h+2,5.3);
        w.block(x,z,span,5.92,y-2,y+h);
        for(const s of [-1,1]) {
            w.box(roof,x,y+h+.57,z+s*1.57,span+1.48,.25,3.57,s*.39);
            w.box(roof,x,y+h-2.06,z+s*2.96,span+.68,.16,1.35,s*.25);
            w.box(frame,x,y+h-.22,z+s*2.69,span+.4,.24,.24);
            for(let level=0;level<(h>4.5?2:1);level++){
                const row=y+h-1.25-level*2.28;
                const facade=.28+.13*sin(x+level);
                w.box(glass,x+span*(.42-facade),row,z+s*2.73,span*2*facade,1.18,.22);
                w.box(frame,x,row-.64,z+s*2.79,span,.13,.3);
                for(let i=-2;i<=2;i++) w.box(frame,x+i*span*.22,row,z+s*2.88,.16,1.32,.16);
            }
        }
        w.box(roof,x,y+h+1.29,z,span+1.49,.24,.33);
        for(let i=0;i<8;i++)
            w.box(plaster,x,y+h+.084+i*.143,z,span,.149,5.3*(1-i/8));
        w.block(x,z,span+1.3,6.4,y+h-.24,y+h+1.44);
    }
    function grow(x,z) {
        if(abs(x)<55 && z<51 && z>-40) return;
        const y=soil(x,z);
        if(y<.23 || z<-340 && inns.some(([u,v])=>abs(x-u)<5.65 && abs(z-v)<4.3)) return;
        const grove=.25*sin(.049*x+.083*z)+.19*cos(z*.114-.061*x);
        const alpine=smoothstep(-z,510,785);
        const evergreen=rng()+grove<(z<-260?.64:.43)+alpine*.34;
        const palette=evergreen?greens:reds;
        const height=(5.2+5.4*rng())*(evergreen?1.27:1)*(z<-320?.81:1)*(1-.54*alpine)
            *(.48+.52*smoothstep(y,0,6));
        const tint=palette[floor(rng()*palette.length)];
        if(abs(x)>385) {
            // Break up the outer forest along the ridges without changing the
            // seeded plantings on the shore or the paths through the maples.
            const edge=abs(x)+.24*y+38*sin(.027*z+.011*x)+22*cos(.048*z-.019*x);
            const loss=smoothstep(edge,448,690);
            const sample=sin(x*71.41+z*19.93)*1537;
            if(sample-floor(sample)<loss) return;
        }
        darken(x,z,1+height*.124);
        w.tree(evergreen?'cedar':'maple',x,y-.15,z,height,tint,0);
    }
    for(let j=-531;j<246;j+=7.6) for(let i=-510;i<=510;i+=7.6) grow(i+7*rng(),j+7*rng());
    for(let j=-443;j<-325;j+=4.6) for(let i=-218;i<=218;i+=4.6) grow(i+4*rng(),j+4*rng());
    for(let j=246;j<581;j+=11) for(let i=-510;i<=510;i+=11)
        if(rng()>smoothstep(j,299,581)) grow(i+11*rng(),j+11*rng());
    for(let j=-531;j>-926;j-=9.3) for(let i=-520;i<=520;i+=9.3) {
        const x=i+9*rng(),z=j-9*rng(),alt=soil(x,z);
        const thinning=smoothstep(-z,511,767)*1.3+smoothstep(alt,31,67)*.58;
        if(rng()>.09+thinning-.27*sin(.045*x+.03*z)) grow(x,z);
    }
    for(const side of [-1,1]) for(let j=-748;j<581;j+=8.3) for(let i=517;i<733;i+=8.3) {
        const x=side*(i+rng()*8), z=j+rng()*8;
        if(rng()>smoothstep(-z,478,746)+smoothstep(z,224,565)) grow(x,z);
    }
}

// The long banks and shallow forest tiles have poor bounding spheres. Reject
// them against each camera separately, keeping off-screen shadow casters.
function clipBanks(scene) {
    const tiles=[];
    const vp=new T.Matrix4(), frustum=new T.Frustum();
    scene.onBeforeRender=(renderer,scene,camera)=>{
        if (!tiles.length) for(const mesh of scene.children) {
            if(!mesh.isMesh || !mesh.frustumCulled || mesh.userData.surface ||
                mesh.instanceMatrix?.usage===T.DynamicDrawUsage) continue;
            const box=new T.Box3().setFromObject(mesh).expandByScalar(.15);
            tiles.push({mesh,box});
        }
        frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        for(const {mesh,box} of tiles)
            mesh.visible=(mesh.castShadow && renderer.shadowMap.needsUpdate) || frustum.intersectsBox(box);
    };
}

export function build(w) {
    const shade=new T.DataTexture(new Uint8Array(512*512),512,512,T.RedFormat);
    shade.magFilter=shade.minFilter=T.LinearFilter;
    shade.needsUpdate=true;
    w.groveShade={value:shade};
    // Both regions share every vertex along the foot of the volcano.
    const xs=axis(-8200,[-2640,21],[-1050,50],[-410,39],[-180,42],[-56,44],[-20,45],
        [24,172],[56,39],[180,44],[410,42],[1050,40],[2640,50],[8200,21]);
    // The trail needs a fine grid near the camera, not at the summit.
    // Fit the basin's shared edge to the triangles of the coarser grid.
    const summitAxis=xs.filter((x,i)=>abs(x)<56 ? i%4===0 : abs(x)<410 || i%2===0 || abs(x)===8200);
    const upper=highlands(w,summitAxis), lower=foothills(w,xs,upper);
    const terrain=w.soil=(x,z)=>z< -600 ? upper(x,z) : lower(x,z);
    const ground=kairo(w,terrain);
    frameMaples(w);
    woodland(w,terrain);
    lake(w);
    clipBanks(w.scene);
    return {
        views:[
            {eye:[0,3.45,0],at:[0,6.4,-100],fov:34,portraitLift:22},
            {eye:[13.02,1.61,-10.33],at:[14.76,1.82,-32],fov:35,fly:true},
            {eye:[-7.55,2.6,20],at:[-8.97,3.18,11],fov:62,fly:true},
            {eye:[-52,30,51],at:[18,0,-171],fov:45,fly:true}
        ],
        ground:(x,z,eyeY)=>max(0,ground(x,z,eyeY)),
        // A fly-through below a bridge must land on the same deck tested by walkable.
        landingGround:(x,z)=>max(0,ground(x,z)),
        walkable:(x,z)=>ground(x,z)>-.14,
        walkFov:54, landingRadius:245,
        flightSpeed:eye=>10+min(59,max(0,eye.y-6)*.85),
        radius:2160, flightMargin:190, ceiling:495, shadow:[0,3,13,74], fog:.00092, light:weather(w),
        update(t,camera) { w.frameDetail(camera); }
    };
}

