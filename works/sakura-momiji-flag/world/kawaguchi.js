import * as T from 'three';
import { bank, trail, kairo, hempTube } from './kairo.js?v=110';
import { frameMaples, lakeForest } from './lakeside-maples.js?v=110';
import { soaringFlock } from './life.js?v=110';
import { loadGlb, sceneAssetUrl, registerGlbColliders } from './glb-assets.js?v=110';

const { sin, cos, exp, abs, hypot, max, min, floor } = Math;
const { lerp, smoothstep } = T.MathUtils;
const bell = (x,z) => exp(-x*x-z*z);

// The shoreline faces south (-Z). Keep the plateau below the eastern shoulder
// low enough to see the forested skirt from both the bank and the jetty.
function basin(x,z) {
    const shore = 195*(hypot(x/394,(z+197)/194)-1)
        + (5*sin(x*.065+z*.022)+8*cos(.05*z-.031*x)+2*sin(z*.14+x*.102));
    const hills=smoothstep(hypot(x,z),224,805);
    const u=x+34*sin(z*.008)+21*cos(.013*x-z*.006);
    const v=z+27*sin(x*.013+z*.005);
    const fine=1-.65*smoothstep(hypot(x,z),490,1600);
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
    const slope = lerp(min(3.1,shore*(.32+.084*sin(x*.038+z*.045)+.059*cos(z*.06))),max(2,distant),smoothstep(shore,0,104));
    let y = max(-14,slope);
    const near = max(smoothstep(abs(x),56,98),smoothstep(z,51,112),smoothstep(-z,8,18));
    if (near<1) y=lerp(bank(x,z),y,near);
    // Two gravel spits beside the landing. Continue their toes below
    // water so the maples, reeds and rocks all share the walkable bed.
    if(z< -3 && z> -23 && abs(x-18)<8) {
        const t=abs(x-18)-4.88-.21*sin(.87*z);
        const shoulder=.48+.10*sin(2.2*x+z)+.06*cos(3.3*z-x);
        const beach=shoulder-.52*t*t-.51*smoothstep(-z,10,17);
        y=lerp(y,max(y,beach),smoothstep(-z,3,5)*(1-smoothstep(-z,x<18?19.2:17.9,23)));
    }
    // Join the lateral hills under the submerged foot of the imported shore.
    const opening=smoothstep(-z,175,312)*(1-smoothstep(abs(x),177,283));
    // The imported range has finite edges. Close the saddle behind its
    // shore and continue the forest floor around both flanks of Fuji.
    const far=lerp(y,12+7*folds+7*sin(x*.014+z*.023),smoothstep(-z,420,720));
    const apron=lerp(far,55+29*sin(x*.003+z*.005)*cos(z*.004),smoothstep(hypot(x,z),1850,3160));
    // The village occupies two alluvial steps in front of the survey mesh.
    const distance=-z-365+6*sin(x*.031)+2*cos(x*.058)+2.7*cos(x*.113);
    const terrace=max(-14,min(distance*.36,2.3+.046*distance+.54*folds));
    const outer=smoothstep(hypot(x,z),455,1270)*max(smoothstep(z,-850,-300),smoothstep(abs(x),410,940));
    const range=61+44*cos(.006*u+.005*v)+33*sin(.011*v-.005*u)+10*folds;
    const surface=lerp(apron+outer*range,terrace,opening*(1-smoothstep(-z,418,545)));
    // Outside the catchment, even a hollow lies above the lake datum.
    const rim=smoothstep(max(abs(x)-407,-z-422,z-57),0,63);
    return lerp(surface,max(surface,4.6+3.2*sin(x*.02+z*.019)),rim);
}

// 出典：国土地理院 基盤地図情報 数値標高モデル（DEM10B）を加工して作成。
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
    const tile=48;
    for(let j=0;j<height-1;j+=tile) for(let i=0;i<width-1;i+=tile) {
        const cols=min(width-i-1,tile), rows=min(height-j-1,tile);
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
        const submerged=(x,z)=>abs(x)<630 && z>-960 && z<60;
        const lakeTile=submerged(xs[i],zs[j]) && submerged(xs[i+cols],zs[j+rows]);
        if(lakeTile && top<0) continue;
        // The lake writes opaque depth. Retain every shore-crossing triangle
        // and the complete height samples, but skip the fully submerged bed.
        const index=g.index.array;
        let count=0;
        for(let t=0;t<index.length;t+=3) {
            const a=index[t], b=index[t+1], c=index[t+2];
            if(lakeTile && max(position.getY(a),position.getY(b),position.getY(c))<-.01) continue;
            index[count++]=a; index[count++]=b; index[count++]=c;
        }
        g.setDrawRange(0,count);
        w.mesh(g,material,false,true).name='Lake terrain';
    }
    return (x,z)=>{
        const i=cell(xs,x),j=cell(zs,z),k=i+width*j;
        const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
        if(u+v<1) return data[k]*(1-u-v)+data[k+1]*u+data[k+width]*v;
        return data[k+width+1]*(u+v-1)+data[k+1]*(1-v)+data[k+width]*(1-u);
    };
}

// Warp the lateral foothill rock UVs
// at two unrelated scales before fine detail disappears into aerial haze.
const apron=`
    uniform sampler2D groveShade;
    uniform vec3 sunDir,sunColor,haze;
    uniform float washMix;
    // Use ray length for haze. Camera-space Z makes
    // a visible change of haze at the sides of a wide or oblique view.
    vec3 lowland(vec3 color,float d) {
        return mix(color,haze,1.-exp(-.000000126*d*d));
    }
    vec3 horizonFade(vec3 color,vec3 ray,float d) {
        float mu=max(0.,dot(ray/max(.01,d),sunDir));
        vec3 sky=mix(haze*1.48+sunColor*(.28*pow(mu,8.)+.53*pow(mu,70.)),haze,washMix);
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
        float crown=texture2D(noiseMap,p*.055+offset*.37).g;
        float belt=texture2D(noiseMap,p*.005+offset*.28).r+.33*offset.y+.35*(crown-.5);
        vec3 conifer=mix(vec3(.008,.025,.019),vec3(.067,.084,.031),gravel);
        vec3 larch=mix(vec3(.079,.022,.008),vec3(.215,.084,.016),soil);
        return mix(conifer,larch,smoothstep(.48,.72,belt))*(.16+1.13*crown+.53*gravel+.39*offset.x);
    }
`;

// Invert the film shoulder on the AgX radiance atlas before the shared
// ACES display pass. Lighting changes are applied in linear space.
const linearBake=`
    vec3 radiance(vec3 c) {
        vec3 a=1.-.983729*c;
        vec3 b=.0245786-.432951*c;
        vec3 d=.000090537+.238081*c;
        return .58*(sqrt(b*b+4.*a*d)-b)/(2.*a);
    }`;

// GSI DEM10B, around 35.3628 N 138.731 E. Resampled facing the north
// shore (west to screen right), in metres, gzip / little-endian Int16 row
// deltas. Keep the original elevation samples for walking and relighting.
const size=1024;
async function readSummit(signal) {
    const response=await fetch(new URL('../assets/fuji.dem?v=110',import.meta.url),{signal});
    if(!response.ok) throw new Error('Fuji terrain '+response.status);
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    const m=new Int16Array(await new Response(stream).arrayBuffer());
    if(m.length!==size*size) throw new Error('Incomplete Fuji terrain');
    for(let i=0;i<m.length;i++) if(i%size) m[i]+=m[i-1];
    return m;
}
function reliefMap(m) {
    const rgba=new Uint8ClampedArray(4*m.length);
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

function mountainMaterial(w,map,fuji) {
    map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
    map.anisotropy=1;
    return new T.ShaderMaterial({
        uniforms:{reliefMap:w.relief,noiseMap:w.sky.noiseMap,rock:{value:w.texture('stone',1,1,true)},
            groveShade:w.groveShade,haze:w.sky.horizon,map:{value:map},sunDir:w.sunDir,sunColor:w.sunColor,
            duskMix:w.duskMix,washMix:w.washMix},
        vertexShader:`
            varying vec2 st;
            varying vec3 n,site;
            varying float distanceToEye;
            void main(){
                st=uv;
                site=(modelMatrix*vec4(position,1.)).xyz;
                n=normalize(mat3(modelMatrix)*normal);
                vec4 eye=modelViewMatrix*vec4(position,1.);
                distanceToEye=length(eye.xyz);
                gl_Position=projectionMatrix*eye;
            }`,
        fragmentShader:`
            uniform sampler2D map,reliefMap;
            uniform float duskMix;
            uniform sampler2D rock,noiseMap;
            ${apron}
            varying vec2 st;
            varying vec3 n,site;
            varying float distanceToEye;
            ${linearBake}
            void main(){
                vec3 baked=radiance(texture2D(map,st,-.45).rgb);
                baked=max(vec3(.001),baked*vec3(.91,1.,1.14)-vec3(.018,.011,.005));
                vec3 N=normalize(n);
                float low=max(0.,dot(N,sunDir));

                // The export's projection also contains sky between the trees.
                // Use measured slopes and DEM curvature for all exposed sides.
                vec2 p=site.xz;
                float scale=texture2D(noiseMap,p*.035).g;
                float ridge=texture2D(noiseMap,p*.009).r;
                float grain=.58+.47*ridge+.39*scale;
                float d=distanceToEye;
                vec3 grove=apron(p)*contact(p)*grain;
                grove+=vec3(.13,.042,.003)*smoothstep(.52,.84,ridge+.26*(scale-.5));
                grove*=(.49+.87*sunColor*low)*mix(vec3(1.),vec3(.29,.45,.74),washMix);
                vec3 field=lowland(grove,d);
                ${fuji?`
                // Match the Blender mesh pitch and vertical exaggeration to DEM10B.
                p=(site.xz-vec2(22.,-1930.))*(.62/.78);
                float r=length(p),h=(site.y-2.545)*.76;
                vec3 detail=texture2D(reliefMap,.5+p/(1024.*.62),-.55).rgb;
                float measured=1.-smoothstep(241.,306.,r);
                vec2 slope=(detail.rg*255.-128.)/127.;
                vec3 normalDEM=vec3(slope.x,sqrt(max(.01,1.-dot(slope,slope))),slope.y);
                N=normalize(mix(normalize(n),normalDEM,.84*measured));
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
                grain=.64+.4*crag+.23*chips+.21*basalt;
                vec3 scree=mix(vec3(.043,.057,.068),vec3(.062,.055,.061),smoothstep(78.,125.,h));
                scree*=grain*(.71+max(0.,facet)*1.27-.56*valley);
                vec3 skylight=vec3(.111,.231,.417)*(.84-.74*valley+.19*grain);
                vec3 ice=skylight+sunColor*key*1.069*grain;
                // At sunset the shaded north face sees a broad red sky.
                // The last grazing rays only reach high, west-facing ribs.
                float high=smoothstep(85.,208.,h);
                float rim=smoothstep(-.42,.39,facet-.5*valley)*(.41+.59*high);
                vec3 rose=vec3(.36,.072,.079)*grain+skylight*.29;
                rose+=mix(vec3(1.28,.19,.036),vec3(1.83,.64,.135),high)*rim*grain;
                vec3 rockLight=sunColor+vec3(2.4,.34,.09)*rim*duskMix;
                ice=mix(ice,rose,duskMix);
                ice=mix(ice,skylight*.44+sunColor*grain*(.044+.38*key),washMix);
                vec3 land=mix(scree*rockLight,ice,snow);
                // Blend the exposed rock into the basin before applying haze.
                // Only elevation changes the density, including on the far side.
                vec3 foothill=apron(site.xz)*contact(site.xz);
                float relief=.53+.81*max(0.,facet)+.4*warp.y;
                // Breaks in the timber line are bands of russet larch,
                // not the same tint as the talus above.
                float larch=texture2D(noiseMap,site.xz*vec2(.008,.017)+warp*.16).g;
                float stands=texture2D(noiseMap,site.xz*.066).r;
                foothill+=vec3(.069,.027,.006)*smoothstep(.49,.79,larch+.39*(stands-.5))*smoothstep(620.,788.,-site.z);
                foothill*=mix(vec3(1.),sunColor*relief,smoothstep(600.,830.,-site.z));
                land=mix(land,foothill,smoothstep(265.,585.,r+warp.x*96.));
                // Exponential molecular and low aerosol layers. Use the
                // mean density along the ray so the bank and drone shots
                // share a horizon, including in the reflected camera.
                float height=max(0.,cameraPosition.y)+max(0.,h);
                float optical=.68*d;
                float dust=exp(-height*.013)*optical*.00031;
                dust*=.88+.25*texture2D(noiseMap,site.xz*vec2(.0012,.006)).g;
                vec3 tau=vec3(.000051,.000102,.000219)*optical*exp(-height*.0019);
                float mu=max(0.,dot(normalize(site-cameraPosition),sunDir));
                vec3 mist=haze*.86+sunColor*(.084+.26*pow(mu,8.))*(1.-.91*washMix);
                vec3 air=mix(land,mist,1.-exp(-tau-dust));
                field=mix(field,air*(.96+.13*clamp(baked.r,0.,.6)),smoothstep(23.,62.,h));
                `:''}
                gl_FragColor=vec4(horizonFade(field,site-cameraPosition,d),1.);
            }`
    });
}

// Meshopt reorders vertices. Restore the regular height grid from decoded
// coordinates, including the same diagonal split used by the export.
function heightGrid(mesh) {
    const pos=mesh.geometry.attributes.position;
    const xs=new Set(), zs=new Set(), p=new T.Vector3();
    const vertex=i=>p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    for(let i=0;i<pos.count;i++) {
        vertex(i);
        xs.add(p.x);
        zs.add(p.z);
    }
    const x=[...xs].sort((a,b)=>a-b), z=[...zs].sort((a,b)=>a-b);
    const ix=new Map(x.map((v,i)=>[v,i])), iz=new Map(z.map((v,i)=>[v,i]));
    const width=x.length, heights=new Float32Array(width*z.length);
    if(heights.length!==pos.count) throw Error('Incomplete '+mesh.name+' grid');
    for(let i=0;i<pos.count;i++) {
        vertex(i);
        heights[ix.get(p.x)+width*iz.get(p.z)]=p.y;
    }
    return (a,b)=>{
        if(a<x[0] || b<z[0] || a>x.at(-1) || b>z.at(-1)) return -Infinity;
        const i=cell(x,a),j=cell(z,b),k=i+width*j;
        const u=(a-x[i])/(x[i+1]-x[i]),v=(b-z[j])/(z[j+1]-z[j]);
        return u+v<1 ? heights[k]*(1-u-v)+heights[k+1]*u+heights[k+width]*v :
            heights[k+width+1]*(u+v-1)+heights[k+1]*(1-v)+heights[k+width]*(1-u);
    };
}

// The top of each board follows the original 20 cm stations. The 4 mm
// gaps and the end grain are geometry. Fade only the damp polish at a joint.
function pierFinish(w) {
    const material=w.mat('wood',0x664b39,1,1,'pier');
    material.normalScale.setScalar(.93);
    material.onBeforeCompile=shader=>{
        shader.uniforms.stain=w.sky.noiseMap;
        shader.uniforms.skyFill=w.sky.horizon;
        shader.fragmentShader='uniform sampler2D stain; uniform vec3 skyFill;\n'+shader.fragmentShader
            .replace('#include <metalnessmap_fragment>',`
                #include <metalnessmap_fragment>
                vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 face=normalize(vNormal)*mat3(viewMatrix);
                float station=-p.z*5.;
                float seam=.5-abs(fract(station)-.5);
                float aa=.55*fwidth(station);
                float rim=1.-smoothstep(.025,.073+aa,seam);
                float fade=1.-smoothstep(.04,.34,aa);
                float board=fract(sin(floor(station)*46.81)*2371.1);
                float wear=texture2D(stain,p.xz*vec2(.25,.68)).r;
                float fibres=texture2D(stain,p.xz*vec2(.6,13.)+wear*.04).r;
                float wet=smoothstep(.4,.68,.49*wear+.31*fibres+.2*board+.11*rim*fade);
                float top=smoothstep(.87,.97,face.y)*step(.83,p.y);
                vec3 patina=mix(vec3(.76,.64,.53),vec3(1.24,1.47,1.74),board);
                patina*=.78+.55*fibres-.24*wet;
                patina*=1.+.17*rim*fade;
                diffuseColor.rgb*=mix(vec3(.81),patina,top);
                roughnessFactor=mix(roughnessFactor,.68-.36*wet+.09*rim*fade,top);
            `).replace('#include <opaque_fragment>',`
                // Broken sky reflections at grazing incidence, between the seams.
                float glaze=pow(clamp(1.-abs(dot(normalize(vViewPosition),normal)),0.,1.),3.);
                outgoingLight+=skyFill*top*(1.-rim*fade)*glaze*(.012+.18*wet);
                // Contact under the rope turns and the lantern's plinth.
                float rope=length((p.xz-vec2(20.12,-15.51))*vec2(.9,1.22));
                vec2 base=abs(p.xz-vec2(15.37,-15.06));
                float lamp=max(base.x,base.y);
                outgoingLight*=1.-top*(.56*(1.-smoothstep(.11,.19,abs(rope-.29)))
                    +.52*(1.-smoothstep(.17,.35,lamp)));
                #include <opaque_fragment>
            `);
    };
    return w.enhanceMicroDetail(material,{tile:.38,normal:.16,roughness:.68,contrast:.29,range:13});
}

function loadLandscape(w,grids,ready) {
    // The export compresses the last 3.7 km of the Misaka mesh into
    // 122 m. Ease those rows under the foothills before the pitch changes.
    function soften(world) {
        const back=smoothstep(-world.z+24*sin(world.x*.015),624,902);
        world.y=lerp(world.y,3+.26*world.y,back);
    }
    w.load(loadGlb(sceneAssetUrl('07_kawaguchi','kawaguchi.glb'),w,{
        atlasCount:8,
        prepare(root,own) {
            root.updateMatrixWorld(true);
            for(const name of ['Caldera','Misaka']) {
                const mesh=root.getObjectByName(name);
                const fuji=name==='Caldera';
                // Sink the outermost survey rows into the continuous apron.
                // Use the same coordinates for the height lookup and the visible terrain.
                const p=mesh.geometry.attributes.position;
                const world=new T.Vector3(),local=mesh.matrixWorld.clone().invert();
                for(let i=0;i<p.count;i++) {
                    world.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
                    const margin=fuji?min(1449-abs(world.x-22),733-abs(world.z+1631.63)):
                        min(912-abs(world.x),342-abs(world.z+653.85));
                    if(!fuji) soften(world);
                    world.y=lerp(-10,world.y,smoothstep(margin,0,fuji?240:112));
                    p.setY(i,world.applyMatrix4(local).y);
                }
                mesh.geometry.computeBoundingSphere();
                grids.push(heightGrid(mesh));
                mesh.material=mountainMaterial(w,mesh.material.emissiveMap,fuji);
                own(mesh.material);
                root.getObjectByName(name+'Far').visible=false;
            }
            for(const name of ['Stems','Iroha','Crowns']) root.getObjectByName(name).visible=false;
            // The new deck, posts, ropes and fasteners have matching runtime
            // colliders. Detach their baked counterparts before bank culling.
            for(const name of ['Railing','Pier','Bolts']) root.getObjectByName(name).removeFromParent();
            const basalt=root.getObjectByName('Basalt');
            const density=2*basalt.scale.x;
            basalt.geometry=w.reprojectMetricUV(basalt.geometry,{scaleU:density,scaleV:density});
            w.enhanceMicroDetail(basalt.material,{tile:.39,normal:.21,contrast:.32,range:14});
            basalt.castShadow=basalt.receiveShadow=true;
            basalt.userData.bankProp=true;
            registerGlbColliders(root,w,{filter:o=>o.name==='Basalt',cellSize:.28});
            ready();
            return [root];
        }
    }));
}

function foothills(w,xs) {
    const soil=w.texture('soil',1,1,true);
    w.externalMaps.push(soil);
    const turf=w.mat('moss',0xffffff);
    turf.vertexColors=true;
    turf.normalScale.setScalar(.56);
    turf.onBeforeCompile=shader=>{
        shader.uniforms.soil={value:soil};
        shader.uniforms.rock={value:w.texture('stone',1,1,true)};
        shader.uniforms.noiseMap=w.sky.noiseMap;
        shader.uniforms.groveShade=w.groveShade;
        shader.uniforms.sunDir=w.sunDir;
        shader.uniforms.sunColor=w.sunColor;
        shader.uniforms.haze=w.sky.horizon;
        shader.uniforms.washMix=w.washMix;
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
        `).replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float bankHeight=(cameraPosition-vViewPosition*mat3(viewMatrix)).y;
            float moist=(1.-smoothstep(.0,.78,bankHeight))*(.32+.55*canopy);
            roughnessFactor=mix(roughnessFactor,.43,moist);
            diffuseColor.rgb*=1.-.26*moist;
        `).replace('#include <opaque_fragment>',`
            vec3 foothill=apron(vMapUv/.39);
            vec3 N=normalize(normal*mat3(viewMatrix));
            foothill*=(.29+sunColor*(.23+1.14*max(0.,dot(N,sunDir))))*mix(vec3(1.),vec3(.29,.45,.74),washMix);
            outgoingLight=mix(outgoingLight,foothill,smoothstep(83.,266.,length(vMapUv/.39)));
            outgoingLight*=contact(vMapUv/.39);
            #include <opaque_fragment>
        `).replace('#include <fog_fragment>',`
            float d=length(vViewPosition);
            vec3 ray=-vViewPosition*mat3(viewMatrix);
            gl_FragColor.rgb=horizonFade(lowland(gl_FragColor.rgb,d),ray,d);
        `);
    };
    w.enhanceMicroDetail(turf,{tile:.55,normal:.23,roughness:.86,contrast:.37,range:16});
    const c=new T.Color(), earth=new T.Color(0xeebf87);
    return field(w,xs,
        axis(-8200,[-2350,20],[-950,45],[-600,26],[-350,50],[-45,40],[-8,19],[6,64],[32,81],[58,39],[180,28],[650,38],[1630,27],[2780,12],[8200,9]),
        basin,turf,(x,y,z)=>{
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
        uniform float time, dawn;
        varying vec3 ray;
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y), mu=max(0.,dot(d,sunDir));
            float blaze=pow(mu,8.);
            vec3 sky=mix(horizon*1.48,zenith,1.-exp(-h*7.4));
            vec2 p=d.xz/(.08+h)*vec2(.26,.58)+vec2(.0012*time,0.);
            float vapor=texture2D(noiseMap,p).r*.72+texture2D(noiseMap,p*3.5).r*.28;
            sky=mix(sky,mix(vec3(.44,.66,1.06),vec3(.042,.199,.57),
                pow(smoothstep(.0,.35,h),.88)),dawn);
            sky+=sunColor*(smoothstep(.57,.82,vapor)*.014*smoothstep(.02,.29,h)
                +.28*blaze+pow(mu,70.)*.53+pow(mu,1120.)*3.+smoothstep(.99991,.99996,mu)*14.);
            vec3 moon=mix(horizon,zenith,1.-exp(-h*6.))+sunColor*.37*pow(mu,950.);
            gl_FragColor=vec4(mix(sky,moon,washMix),1.);
        }`;
    return [
        [[.81,.45,-.42],0xffedd3,3.46,1.44,1.04,0x99c9ef,0x165395,'dawn'],
        [[-.61,.2,-.77],0xffa258,3.97,1.14,.98,0xffb18a,0x624b80,'dusk'],
        [[.38,.36,.69],0xa8caff,1.38,.89,.94,0x435a89,0x101e47,'blue']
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
    // The lake surface and its normals still animate every frame. At rest,
    // reuse the reflected landscape until foliage needs a refresh. Allow the
    // shared reprojection cache to settle after the last moving frame.
    const lastView=new T.Matrix4(), lens=new T.Matrix4(), sun=new T.Vector3();
    let changed=0, refreshed=0, reuse=false;
    const surface=w.mirror(new T.PlaneGeometry(1320,700).rotateX(-Math.PI/2),
        0,0,-282,true,()=>reuse);
    surface.userData.surface='lake';
    // Sample the actual bed once. The shelf retints the sky progressively
    // at steep incidence while low grazing rays preserve the white summit.
    const depths=new Uint8Array(512*320);
    for(let j=0;j<320;j++) for(let i=0;i<512;i++) {
        const y=w.soil((i+.5)*2-512,(j+.5)*2-550);
        depths[i+j*512]=255*T.MathUtils.clamp(-y/14,0,1);
    }
    const depth=new T.DataTexture(depths,512,320,T.RedFormat);
    depth.minFilter=depth.magFilter=T.LinearFilter;
    depth.needsUpdate=true;
    w.externalMaps.push(depth);
    const mat=surface.material;
    mat.uniforms.bed={value:depth};
    mat.defines.SHORE=1;
    mat.transparent=false;
    // Let opaque stones and banks reject occluded ripple samples.
    surface.renderOrder=.5;
    Object.assign(mat.uniforms,{sunDir:w.sunDir,sunColor:w.sunColor,duskMix:w.duskMix,washMix:w.washMix,
        horizon:w.sky.horizon,waves:{value:ripples()}});
    mat.fragmentShader=`
        uniform sampler2D reflection,surface,waves,bed;
        uniform vec3 sunDir,sunColor,horizon;
        uniform float time,duskMix,washMix;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 p=worldPos.xz;
            vec3 view=cameraPosition-worldPos;
            float d=length(view);
            view/=d;
            // Short capillary ripples ride two oblique, independently advected
            // wave trains. Use the local surface normal for both sun and sky.
            vec2 bend=texture2D(surface,p*.009+time*vec2(.001,-.002)).rg-.5;
            vec2 f=p*vec2(.034,.083)+bend*.025;
            float gust=.51+.65*bend.x;
            vec2 a=texture2D(waves,f+vec2(.009,-.028)*time).rg-.5;
            vec2 b=texture2D(waves,mat2(.91,.41,-.41,.91)*f*1.46+vec2(.016,.053)*time).rg-.5;
            vec2 c=texture2D(waves,f*.32+vec2(-.005,.012)*time).rg-.5;
            float averaged=smoothstep(.08,.58,length(fwidth(p)))*smoothstep(8.,38.,cameraPosition.y);
            float wind=(.91+.24*smoothstep(12.,90.,-p.y))*(.71+.58*gust);
            vec2 slope=wind*mix((a+.65*b+.75*c)*.021,.009*bend+.019*c,averaged);
            vec3 normal=normalize(vec3(slope.x,1.,slope.y));
            vec2 uv=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 shift=(mat3(viewMatrix)*(reflect(-view,normal)-vec3(-view.x,view.y,-view.z))).xy;
            shift*=min(1.,min(uv.y,1.-uv.y)*13.)*(.155-.14*smoothstep(21.,97.,d));
            // Keep the far-bank sample just inside the reflected land.
            // The sky on the other side of the oblique clip is much brighter.
            shift.y-=smoothstep(92.,265.,d)*1.5/float(textureSize(reflection,0).y);
            vec3 light=texture2D(reflection,uv+shift).rgb;
            float grazing=pow(1.-clamp(dot(view,normal),0.,1.),5.);
            float fresnel=.021+.979*grazing;
            float facet=dot(normalize(vec3(view.x,0.,view.z)+.0001),normal);
            float sun=max(0.,dot(reflect(-view,normal),sunDir));
            float ripple=slope.y*6.;
            float lane=smoothstep(5.,39.,-p.y)*(1.-smoothstep(40.,152.,d));
            float depth=texture2D(bed,(p+vec2(512.,550.))/vec2(1024.,640.)).r;
            float plume=texture2D(surface,p*.0021+bend*.045).r;
            float sand=texture2D(surface,p*.034+bend*.25).r;
            depth=clamp(depth+.23*(plume-.5)+.11*bend.y+.09*(sand-.5),0.,1.);
            vec3 deep=mix(vec3(.024,.043,.063),vec3(.052,.117,.125),plume);
            vec3 shelf=mix(vec3(.173,.198,.135),vec3(.064,.19,.17),smoothstep(0.,.19,depth));
            shelf*=.56+.67*sand+.42*bend.x;
            vec3 basin=mix(shelf,deep,smoothstep(.08,1.,depth+.18*bend.x));
            // Keep the mirror in scene radiance. Only the light returning
            // from under the surface loses its daylight teal at blue hour.
            vec3 bedLight=mix(vec3(1.),vec3(1.34,.68,.55),duskMix);
            bedLight=mix(bedLight,vec3(.21,.18,.42),washMix);
            vec3 mirrorTint=mix(vec3(.84,.91,.96),vec3(.99,.9,.79),duskMix);
            vec3 water=mix(basin*bedLight,light*mirrorTint,.063+.89*sqrt(grazing));
            water*=clamp(1.+ripple*lane,.61,1.46);
            water+=vec3(.0,.004,.008)*bedLight;
            // The shallow, tree-covered inlet has a mossy bed under
            // the same reflected sky. It opens out at the stone bridge.
            float sheltered=smoothstep(-3.,4.,p.y)*(1.-smoothstep(2.,5.,abs(p.x+8.)));
            // Advect along the winding rill. The shallows around the
            // boulder toes break up the current into short cross eddies.
            float center=-8.+(.38+.8*smoothstep(15.,36.,p.y))*sin(p.y*.2243995)+.18*sin(.674*p.y);
            vec2 channel=vec2(p.x-center,p.y);
            float bank=smoothstep(.49,1.17,abs(channel.x));
            vec2 curl=texture2D(surface,channel*vec2(.53,.37)+bend*.23).rg-.5;
            vec2 flow=channel*vec2(.22,.097)+curl.yx*vec2(.12,-.18)*(.26+bank);
            vec2 eddies=texture2D(waves,flow+time*vec2(.003,.026)).rg-.5;
            eddies+=.59*(texture2D(waves,flow.yx*1.67+time*vec2(.039,-.006)).gr-.5);
            float eddy=clamp((eddies.y+bank*eddies.x)*2.,-1.,1.);
            vec3 stream=vec3(.017,.062,.057)*(.65+gust);
            stream+=vec3(.015,.031,.026)*(.5+.5*eddy)+bank*max(0.,eddy)*vec3(.027,.039,.036);
            stream=stream*bedLight+light*mix(vec3(.46,.61,.56),vec3(.75,.65,.7),washMix)*(.86+.4*fresnel);
            water=mix(water,stream,sheltered);
            float shore=p.y+4.-.23*sin(p.x*.49)-.14*cos(p.x*1.13);
            float wash=sin(shore*13.-time*2.8+gust*4.);
            float shoal=smoothstep(-4.,.1,shore+.09*wash)*(1.-sheltered);
            float pebbles=texture2D(surface,p*1.16+slope).r;
            water=mix(water,light*.22+vec3(.096,.15,.128)*pebbles*bedLight,shoal*.66);
            water+=vec3(.15,.18,.17)*shoal*pow(.5+.5*wash,9.)*pebbles*bedLight;
            water+=sunColor*(.48*pow(sun,120.)+3.9*pow(sun,3020.))*(1.-.9*washMix);
            water*=clamp(1.+facet*2.8+wind*((.085*(b.y-a.y))*(1.-averaged)+.13*(gust-.5)),.49,1.6);
            water=mix(water,horizon*.56,smoothstep(760.,2490.,d));
            gl_FragColor=vec4(water,1.);
        }`;
    return (time,camera)=>{
        if(!lastView.equals(camera.matrixWorld) || !lens.equals(camera.projectionMatrix) ||
            !sun.equals(w.sunDir.value)) {
            changed=time;
            lastView.copy(camera.matrixWorld);
            lens.copy(camera.projectionMatrix);
            sun.copy(w.sunDir.value);
        }
        reuse=time-changed>.11 && time-refreshed<(camera.position.y>95?.65:.24);
        if(!reuse) refreshed=time;
    };
}

// A cedar wasen. Each station gives the sheer, breadth and rake of the
// bottom plank. Loft the strakes, thwarts and paddles into one moving mesh
// so the lake's oblique camera also sees the real underside of the gunwale.
function mooredBoat(w,hemp) {
    const positions=[],uv=[],colors=[],indices=[],tint=new T.Color();
    const cedar=0xe5a15d, pine=0xffce84, oak=0x98532b, tar=0x392e28, red=0xac3113;
    function face(color,a,b,c,d) {
        const i=positions.length/3;
        tint.setHex(color);
        for(const [x,y,z] of [a,b,c,d]) {
            positions.push(x,y,z);
            // Preserve horizontal fibre direction on both vertical strakes
            // and the top lip, including the steep transition at the stem.
            uv.push((y+z)*1.75,x*1.75);
            colors.push(tint.r,tint.g,tint.b);
        }
        indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    function join(a,b,paint) {
        for(let i=0;i<a.length;i++) {
            const j=(i+1)%a.length;
            face(paint[i]??paint[0],a[i],b[i],b[j],a[j]);
        }
    }
    function plank(color,x,y,z,length,h,width) {
        const end=u=>[[u,y,z-width],[u,y+h,z-width],[u,y+h,z+width],[u,y,z+width]];
        const a=end(x-length/2), b=end(x+length/2);
        join(a,b,[color]);
        face(color,...a);
        face(color,...b);
    }
    const stations=[[-2.46,.058,.79,.64],[-2.04,.313,.593,.32],[-1.6,.495,.488,.16],
        [-1.13,.608,.421,.06],[-.62,.684,.394,0],[0,.712,.388,0],[.63,.69,.399,0],
        [1.19,.637,.435,-.04],[1.7,.55,.49,-.08],[2.25,.412,.575,-.16]];
    let bilge;
    for(const side of [-1,1]) {
        let prev;
        for(const [x,b,h,rake] of stations) {
            const skin=(depth,inset=0)=>[x+rake*depth,h-(h+.18)*depth,side*(b*(1-.36*depth)-inset)];
            const section=[skin(0,-.02),skin(.069,-.02),skin(.069),skin(.158),
                skin(.201),skin(.405),skin(.422,.008),skin(.44),skin(.62),skin(1),
                skin(1,.048),skin(.05,.05),skin(.05,.077),skin(0,.077)];
            if(prev) join(prev,section,[pine,oak,tar,red,cedar,tar,tar,0xba7038,tar,tar,oak,oak,cedar,pine]);
            prev=section;
            if(side>0) {
                const [u,y,r]=skin((h-.047)/(h+.18),.01);
                const floor=[[u,y,-r],[u,y,r]];
                if(bilge) face(oak,...bilge,floor[1],floor[0]);
                bilge=floor;
            }
            if(b>.45) {
                const rib=(t,d)=>[[x-.035,h-t,side*(b-d)],[x+.035,h-t,side*(b-d)],
                    [x+.035,h-t,side*(b-d-.047)],[x-.035,h-t,side*(b-d-.047)]];
                join(rib(.027,.045),rib(h-.057,b*.26),[cedar]);
            }
        }
    }
    // Raked stem and stern, with a raised sole and a small foredeck.
    for(const [x,b,h,rake] of [stations[0],stations.at(-1)]) {
        const end=t=>[x+rake*t,h-(h+.18)*t,b*(1-.36*t)];
        const edge=t=>{
            const [u,v,r]=end(t);
            return [[u-.04,v,-r],[u+.04,v,-r],[u+.04,v,r],[u-.04,v,r]];
        };
        join(edge(0),edge(1),[oak]);
        plank(pine,x,h,0,.107,.041,b+.015);
    }
    for(let i=-2;i<=2;i++) plank(0xb66c35,.19,.033,i*.152,3.51-.24*abs(i),.036,.073);
    for(const [x,b,h] of [stations[3],stations[5],stations[7]]) plank(cedar,x,h-.122,0,.267,.064,b-.041);
    for(let i=0;i<5;i++) plank(cedar,-2.36+i*.115,.724-i*.042,0,.113,.036,.092+i*.064);
    plank(oak,-2.36,.73,0,.096,.18,.047);
    plank(tar,-2.36,.861,0,.119,.04,.055);
    plank(oak,.526,.34,-.651,.08,.222,.04);
    plank(tar,.526,.55,-.651,.131,.035,.05);
    for(const x of [.469,.583]) plank(tar,x,.57,-.651,.022,.092,.042);
    // Turned handles open into flattened blades. One paddle lies along the
    // thwarts, the other rests across both rails with its blade outboard.
    function paddle(x,y,z,angle,grade) {
        let last;
        for(const [u,r,h,color] of [[-1.47,.003,.003,pine],[-1.46,.037,.037,pine],
            [-1.24,.027,.027,cedar],[-1.15,.035,.035,tar],[.57,.031,.031,pine],
            [.69,.04,.031,oak],[.85,.101,.022,cedar],[1.36,.126,.017,pine],
            [1.43,.125,.016,red],[1.49,.11,.014,tar],[1.5,0,0,tar]]) {
            const section=Array.from({length:24},(_,i)=>{
                const a=i*Math.PI/12, v=cos(a)*r;
                return [x+cos(angle)*u-sin(angle)*v,y-grade*u+sin(a)*h,z+sin(angle)*u+cos(angle)*v];
            });
            if(last) join(last,section,[color]);
            last=section;
        }
    }
    paddle(.16,.399,-.14,.078,-.008);
    paddle(.46,.486,.19,1.65,.135);
    const geometry=new T.BufferGeometry();
    for(const [key,array,n] of [['position',positions,3],['uv',uv,2],['color',colors,3]])
        geometry.setAttribute(key,new T.Float32BufferAttribute(array,n));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const timber=w.mat('wood',0xffffff,1,1,'wasen');
    timber.side=T.DoubleSide;
    timber.vertexColors=true;
    const boat=w.mesh(geometry,timber,false);
    boat.name='Wasen';
    // A rounded rub rail follows the sheer as a child of the rocking hull.
    const trim=w.mat('wood',0xf1bd78,1,1,'gunwale');
    for(const side of [-1,1]) {
        const edge=new T.CatmullRomCurve3(stations.map(([x,b,h])=>new T.Vector3(x,h-.009,side*(b-.015))));
        const rail=new T.TubeGeometry(edge,72,.026,16);
        const {uv}=rail.attributes;
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i)*.29,uv.getX(i)*edge.getLength()*1.75);
        const lip=new T.Mesh(rail,trim);
        lip.receiveShadow=true;
        boat.add(lip);
    }
    // Shear the slack line from the fixed bollard to the moving bow cleat
    // without rebuilding a tube or allocating new buffers on every swell.
    const post=new T.Vector3(20.91,1.11,-17.77), up=new T.Vector3(0,1,0);
    const forward=new T.Vector3(), right=new T.Vector3();
    const sag=new T.QuadraticBezierCurve3(new T.Vector3(),new T.Vector3(0,-.54,3),new T.Vector3(0,0,6));
    const line=w.mesh(hempTube(sag,52,.018),hemp,false);
    line.matrixAutoUpdate=false;
    function sway(time) {
        const swell=sin(1.48*time), drift=sin(.61*time);
        boat.position.set(26.65+.036*drift,.018*swell+.009*cos(time*2.3),-26.55+.031*drift);
        boat.rotation.set(.025*cos(time*1.7),.425+.014*drift,.009*sin(1.27*time),'YXZ');
        boat.updateMatrix();
        forward.set(-2.36,.842,0).applyMatrix4(boat.matrix).sub(post).divideScalar(6);
        right.crossVectors(up,forward).normalize();
        line.matrix.makeBasis(right,up,forward).setPosition(post);
        line.matrixWorldNeedsUpdate=true;
    }
    sway(0);
    return sway;
}

// Request textures during synchronous setup. The shared box batch can
// already be closed by the time the survey arrives, so keep a local batch.
function woodland(w,soil) {
    const walls=[0xb6a182,0xad937a,0xe0c9a7,0x85674c,0xd6ccb9].map(c=>w.mat('plaster',c,4,2));
    const roof=w.mat('tile',0x41484f,4,2);
    const frame=w.mat('wood',0x654630,3,1);
    const glass=new T.MeshStandardMaterial({color:0x243343,roughness:.25,emissive:0xffaa52});
    // The inns and bridge lamps are already part of the mirrored draw.
    // Give each bay its own occupancy and faint, asynchronous shimmer.
    w.glow(glass,0,2.7);
    glass.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{time:w.clock,washMix:w.washMix});
        shader.vertexShader='varying vec2 room;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float span=length(instanceMatrix[0].xyz);
            room=vec2((position.x+.5)*max(1.,floor(span*.56+.5)),
                dot(instanceMatrix[3].xyz,vec3(.43,1.24,.29)));
        `);
        shader.fragmentShader='uniform float time,washMix; varying vec2 room;\n'+shader.fragmentShader
            .replace('#include <emissivemap_fragment>',`
                float pane=fract(sin(room.y+7.3*floor(room.x))*237.84);
                float glint=.93+.07*sin(time*(1.3+pane)+43.*pane);
                totalEmissiveRadiance*=smoothstep(.36,.92,pane)*(.14+.86*washMix)*glint;
            `);
    };
    const road=w.mat('stone',0x686764,3,1),steel=w.mat('tile',0x779598);
    const pier=w.mat('stone',0xa99888),line=new T.MeshLambertMaterial({color:0xe3d6af});
    const materials={walls,roof,frame,glass,road,steel,pier,line};
    return ()=>settlement(w,soil,materials);
}

function settlement(w,soil,{walls,roof,frame,glass,road,steel,pier,line}) {
    let seed=563169;
    const rng=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const batches=new Map(),obj=new T.Object3D();
    function box(mat,x,y,z,width,h,d,rx=0,ry=0) {
        obj.position.set(x,y,z);
        obj.scale.set(width,h,d);
        obj.rotation.set(rx,ry,0,'YXZ');
        obj.updateMatrix();
        if(!batches.has(mat)) batches.set(mat,[]);
        batches.get(mat).push(obj.matrix.clone());
    }
    const lanes=[],indices=[];
    function lane(x,z,u,v,width) {
        const length=hypot(u-x,v-z), steps=Math.ceil(length/1.6);
        const dx=(v-z)*width/(2*length),dz=(x-u)*width/(2*length);
        for(let j=0;j<=steps;j++) {
            const k=lanes.length/3;
            for(const side of [-1,1]) {
                const a=lerp(x,u,j/steps)+side*dx,b=lerp(z,v,j/steps)+side*dz;
                lanes.push(a,soil(a,b)+.105,b);
            }
            if(j) indices.push(k-2,k-1,k,k,k-1,k+1);
        }
    }
    function coast(x) {
        let z=-165;
        while(z>-450 && soil(x,z)<.24) z-=.5;
        return z;
    }
    const inns=[],tiles=[],uv=[];
    // Independent lots on two terraces. A local facade frame keeps eaves,
    // balconies, window reveals and the ridge aligned on rotated buildings.
    for(const row of [0,1]) for(let x=-333;x<332;x+=14+rng()*9) {
        if(abs(x+298)<21 || sin(x*.064+row*.9)+cos(x*.129)>.94) continue;
        const bank=coast(x),z=bank-(row?25:10)-rng()*5;
        const angle=.34*Math.atan2(coast(x-4)-coast(x+4),8)+.52*(rng()-.5);
        const c=cos(angle),s=sin(angle);
        const y=soil(x,z),hotel=row && rng()<.43,hip=rng()<.53;
        const width=hotel?11+rng()*3:6.4+rng()*3.7, depth=hotel?7.8:4.3+rng()*2;
        const floors=hotel?3+floor(3*rng()):1+floor(rng()*2.62);
        const h=floors*2.44+.66,wall=walls[floor(rng()*walls.length)];
        const point=(u,v,d)=>[x+c*u+s*d,y+v,z-s*u+c*d];
        const part=(m,u,v,d,a,b,e)=>box(m,...point(u,v,d),a,b,e,0,angle);
        inns.push([x,z,width*.5+1.12,depth*.5+1.12]);
        part(wall,0,h*.5-3,0,width,h+6,depth);
        w.block(x,z,width,depth,y-6,y+h+1.55);
        if(hotel) {
            part(roof,0,h,0,width+.8,.31,depth+.8);
            part(wall,-width*.21,h+.69,-1,width*.37,1.32,3.6);
            part(steel,0,h+.16,depth/2,width+.85,.36,.29);
        } else {
            const a=width*.5+.69,b=depth*.5+.64,r=hip?a-b*.81:a;
            const peak=1.14+rng()*.75;
            function face(...verts) {
                for(const v of verts) {
                    tiles.push(...point(...v));
                    uv.push((v[0]+a)/(2*a),(v[2]+b)/(2*b)+v[1]-h);
                }
            }
            for(const d of [-1,1]) {
                const left=[-a,h,b*d],right=[a,h,b*d],lo=[-r,h+peak,0],hi=[r,h+peak,0];
                face(left,right,lo,lo,right,hi);
                face([a*d,h,b],[a*d,h,-b],[r*d,h+peak,0]);
                part(frame,0,h,d*b,a*2,.2,.18);
            }
            part(roof,0,h+peak,0,2*r+.34,.19,.25);
        }
        for(let j=0;j<floors;j++) for(const d of [-1,1]) {
            const level=1.62+j*2.44,front=d*depth*.5;
            const span=width*(hotel?.93:.62+.25*rng());
            part(glass,0,level,front,span,1.32,.18);
            part(frame,0,level-.74,front,width,.17,hotel?1.42:.48);
            const bays=hotel?7:4;
            for(let k=0;k<=bays;k++)
                part(hotel?wall:frame,span*(k/bays-.5),level,front+d*.14,.14,1.52,.15);
            if(j && d>0) {
                part(frame,0,level-.21,front+.56,span,.094,.09);
                part(roof,0,level-.89,front+.42,width+.32,.18,.91);
            }
        }
        if(!hotel && rng()<.64) {
            part(frame,width*.27,1.21,depth*.5,2.28,2.42,2.8);
            part(roof,width*.27,2.48,depth*.5,2.78,.28,3.45);
        }
        if(row || rng()<.6) lane(x,z+depth/2,x+2,bank-(row?19:5),1.87);
    }
    const roofs=new T.BufferGeometry();
    roofs.setAttribute('position',new T.Float32BufferAttribute(tiles,3));
    roofs.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    roofs.computeVertexNormals();
    const ceramic=roof.clone();
    ceramic.side=T.DoubleSide;
    w.mesh(roofs,ceramic,false,false);

    const axis=-298;
    let south=-180,north=-180;
    while(soil(axis,south)<2.1 && south>-400) south--;
    while(soil(axis,north)<2.1 && north<0) north++;
    const stations=54,step=(north-south)/stations;
    const center=t=>axis+14*sin(Math.PI*t);
    const arch=t=>lerp(soil(axis,south),soil(axis,north),t)+7.4*sin(Math.PI*t);
    for(let i=0;i<stations;i++) {
        const t=i/stations,v=(i+1)/stations;
        const a=south+i*step,z=a+step/2,x=center(t),dx=center(v)-x;
        const h=arch(t),k=arch(v),y=(h+k)/2;
        const yaw=Math.atan2(dx,step),length=hypot(step,dx,k-h);
        const pitch=-Math.atan2(k-h,hypot(dx,step));
        function rail(mat,d,lift,width,height,len=length+.11) {
            box(mat,x+dx/2+d*cos(yaw),y+lift,z-d*sin(yaw),width,height,len,pitch,yaw);
        }
        rail(road,0,-.23,8.4,.46);
        rail(line,0,.014,.14,.024,length*.59);
        if(i && i%3===0) {
            box(pier,x,h/2-1.93,a,3.6,h+1.54,1.84,0,yaw);
            box(pier,x,h-1.46,a,7.92,.82,2.18,0,yaw);
            box(pier,x,.18,a,4.72,.52,2.8,0,yaw);
        }
        for(const d of [-1,1]) {
            rail(steel,3.48*d,-.82,.61,.85);
            rail(pier,3.69*d,.1,.98,.22);
            rail(line,2.96*d,.025,.11,.025);
            for(const h of [.62,1.12]) rail(steel,4*d,h,.12,.13);
            for(let j=0;j<3;j++) box(steel,x+dx*j/3+4*d*cos(yaw),lerp(h,k,j/3)+.62,
                a+step*j/3-4*d*sin(yaw),.115,1.01,.115);
            w.block(x+dx*.5+4*d,z,.23,step,y-.23,y+1.2);
        }
        w.block(x+dx*.5,z,8.2,step,y-1.19,min(h,k)-.25);
        if(i%3===0) {
            const side=i%2?1:-1;
            box(steel,x+side*3.83,h+2.42,a,.15,4.92,.15);
            box(steel,x+side*3.14,h+4.84,a,1.49,.13,.17);
            box(glass,x+side*2.52,h+4.72,a,.78,.2,.4);
        }
    }
    for(const d of [-1,1]) {
        const a=d<0?south:north;
        box(pier,axis,soil(axis,a)-2.17,a,9.44,4.29,2.8);
        lane(axis,a,axis,a+d*14,8.4);
        for(const side of [-1,1]) lane(axis,a+d*14,axis+side*31,a+d*19,4.1);
    }
    let last;
    for(let x=-335;x<=335;x+=2) {
        const z=coast(x);
        if(last) lane(x-2,last-19,x,z-19,3.46);
        if((x+335)%54===0 && !inns.some(([u])=>abs(u-x)<7)) lane(x,z-5,x,z-39,2.6);
        last=z;
    }
    const streets=new T.BufferGeometry();
    streets.setAttribute('position',new T.Float32BufferAttribute(lanes,3));
    streets.setIndex(indices);
    streets.computeVertexNormals();
    w.mesh(streets,new T.MeshLambertMaterial({color:0x675d52,side:T.DoubleSide}),false,false);
    const cube=new T.BoxGeometry();
    for(const [material,items] of batches) {
        const mesh=new T.InstancedMesh(cube,material,items.length);
        items.forEach((m,i)=>mesh.setMatrixAt(i,m));
        w.scene.add(mesh);
    }

    const reds=[0x913717,0x823822,0xc6741a,0xa4521c,0xa37a28,0x9a2912];
    const greens=[0x344d3e,0x224037,0x444936,0x284348];
    const shade=w.groveShade.value.image.data;
    function darken(x,z,r) {
        const u=(x+768)/3-.5, v=(z+932)/3-.5;
        for(let j=max(0,Math.ceil(v-r));j<=min(511,v+r);j++)
            for(let i=max(0,Math.ceil(u-r));i<=min(511,u+r);i++) {
                const k=j*512+i;
                shade[k]=max(shade[k],255*(1-smoothstep(hypot(i-u,j-v),0,r)));
            }
    }
    function grow(x,z,spacing,shore=false) {
        if(abs(x)<55 && z<51 && z>-40) return;
        const y=soil(x,z);
        if(y<.23 || abs(x-axis)<7 && z>south-17 && z<north+17) return;
        if(z< -157 && z> -490 && abs(x)<355 &&
            inns.some(([u,v,a,b])=>abs(x-u)<a && abs(z-v)<b)) return;
        const altitude=smoothstep(y,77,182),fuji=smoothstep(-z,970,1570);
        if(fuji && y>92+11*sin(.051*x)+rng()*24) return;
        const grove=.29*sin(.049*x+.083*z)+.25*cos(z*.114-.061*x)+.22*sin(.024*x+.039*z);
        const evergreen=rng()+grove<.35+altitude*.21+fuji*.42;
        const palette=evergreen?greens:reds;
        const town=z< -165 && z> -440 && abs(x)<345 && z>coast(x)-37;
        if(town && !shore && rng()<.52) return;
        const height=(shore?2.1+rng()*3.35:town?3.25+rng()*4.8:min(spacing,8.5)*(1.37+rng()*1.18))
            *(evergreen?1.21:1)*(shore?1:.61+.39*smoothstep(y,0,7))*(1-.54*fuji);
        const tint=palette[floor(rng()*palette.length)];
        if(abs(x)<780 && z>-947 && z<620) darken(x,z,1+height*.117);
        const belt=sin(.033*x+.012*z)+cos(.051*z-.018*x);
        const species=evergreen?(belt>.53?'pine':'cedar'):
            (tint===reds[4] || tint===reds[2] && belt<-.32?'birch':'maple');
        w.tree(species,x,y,z,height,tint);
    }
    // Jittered bands follow the watershed, not the camera. Keep high
    // stocking density across shoreline contours and the Misaka saddle.
    for(const [inner,outer,spacing] of [[0,576,4.9],[576,990,7.9],[990,1660,13.1]]) {
        for(let j=-outer;j<outer;j+=spacing) for(let i=-outer;i<outer;i+=spacing) {
            const x=i+rng()*spacing,z=j+rng()*spacing-191;
            const r=hypot(x,z+191);
            if(r>=inner && r<outer) grow(x,z,spacing);
        }
    }
    for(let x=-330;x<333;x+=1.7+rng()*2.5) {
        const z=coast(x);
        if(rng()<.68) grow(x,z-1-rng()*6,3,true);
        if(rng()<.38) grow(x+1,z-9-rng()*8,3,true);
    }
    return (u,z,eye=Infinity)=>{
        if(z<south || z>north) return null;
        const t=(z-south)/step,i=min(stations-1,floor(t));
        if(abs(u-lerp(center(i/stations),center((i+1)/stations),t-i))>4.2) return null;
        const h=lerp(arch(i/stations),arch((i+1)/stations),t-i);
        return eye>h-.14?h:null;
    };
}

// The long banks and shallow forest tiles have poor bounding spheres. Reject
// them against each camera separately, keeping off-screen shadow casters.
function clipBanks(scene) {
    const tiles=[];
    const vp=new T.Matrix4(), frustum=new T.Frustum();
    scene.onBeforeRender=(renderer,scene,camera)=>{
        if (!tiles.length) scene.traverse(mesh=>{
            // Nested GLB meshes retain their authored visibility.
            if(mesh.parent!==scene && !mesh.userData.bankProp) return;
            if(!mesh.isMesh || !mesh.frustumCulled || mesh.userData.surface ||
                mesh.instanceMatrix?.usage===T.DynamicDrawUsage) return;
            const box=new T.Box3().setFromObject(mesh).expandByScalar(.15);
            tiles.push({mesh,box});
        });
        frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        for(const {mesh,box} of tiles)
            mesh.visible=(mesh.castShadow && renderer.shadowMap.needsUpdate) || frustum.intersectsBox(box);
    };
}

export function build(w) {
    const forest=lakeForest(w);
    w.tree=forest.plant;
    w.dof.maxFarBlur=0;
    w.relief={value:null};
    w.load(readSummit(w.signal).then(m=>{
        if(w.signal.aborted) return;
        w.relief.value=reliefMap(m);
        w.externalMaps.push(w.relief.value);
    }));
    const shade=new T.DataTexture(new Uint8Array(512*512),512,512,T.RedFormat);
    shade.magFilter=shade.minFilter=T.LinearFilter;
    shade.needsUpdate=true;
    w.groveShade={value:shade};
    w.externalMaps.push(shade);
    const grids=[];

    const xs=axis(-8200,[-2640,8],[-1050,21],[-410,31],[-180,42],[-56,44],[-20,45],
        [24,172],[56,39],[180,44],[410,36],[1050,23],[2640,20],[8200,9]);
    const shore=foothills(w,xs);
    const terrain=w.soil=(x,z)=>{
        let height=shore(x,z);
        if(z< -300) for(const sample of grids) height=max(height,sample(x,z));
        return height;
    };
    const {ground:promenadeHeight,hemp}=kairo(w,terrain,pierFinish(w),forest.bark);
    frameMaples(w,forest.atlas,forest.bark);
    const buildShore=woodland(w,terrain);
    let bridge=()=>null;
    loadLandscape(w,grids,()=>{
        bridge=buildShore();
        forest.finish();
        shade.needsUpdate=true;
    });
    const ground=(x,z,y)=>bridge(x,z,y)??promenadeHeight(x,z,y);
    // Extend the two old rows upstream. The canopy spans the rill,
    // with staggered trunks outside the flagstone walking lines.
    for(let i=0;i<11;i++) for(const side of [-1,1]) {
        const z=4.5+i*3.63+side*.72;
        const x=-8+(.38+.8*smoothstep(z,15,36))*sin(z*Math.PI/14)+.18*sin(.674*z)+side*2.48;
        if(abs(z-14)<2 || z<22 && side>0) continue;
        w.tree('maple',x,terrain(x,z),z,8.1+1.4*sin(i*7.38),
            [0xd9270a,0xda3708,0xff970f,0xb61306][(i+(side>0?1:0))%4]);
    }
    for(const [x,z] of [[-10.16,20.1],[-5.84,24.2],[-10.94,29.7],[-6.27,33.2]])
        w.lantern(x,terrain(x,z)-.025,z,.92);
    const updateBoat=mooredBoat(w,hemp);
    const updateLake=lake(w);
    const kites=soaringFlock(w,{x:20,y:29,z:-149,rx:28,rz:19,count:5,scale:1.07});
    clipBanks(w.scene);
    return {
        partition:()=>forest.update,
        views:[
            {eye:[0,3.45,0],at:[.014,6.04,-100],fov:28.41,portraitLift:22},
            // Keep Fuji and its mirror on axis, with room for the andon
            // and the moored boat on opposite sides of the landing.
            {eye:[18,2.42,-9.65],at:[18.15,2.19,-32],fov:44},
            {eye:[-7.9,4.0295,14],at:[-8.1,3.75,27],fov:66},
            {eye:[-106,229,255],at:[15,32,-306],fov:54,fly:true}
        ],
        ground:(x,z,eyeY)=>max(0,ground(x,z,eyeY)),
        // A fly-through below a bridge must land on the same deck tested by walkable.
        landingGround:(x,z)=>max(0,ground(x,z)),
        walkable:(x,z)=>ground(x,z)>-.14,
        driftCount:115, walkFov:54, landingRadius:520,
        flightSpeed:eye=>10+min(59,max(0,eye.y-6)*.85),
        radius:2160, flightMargin:190, ceiling:495, shadow:[0,3,13,74], fog:.00092, light:weather(w),
        update(time,camera) {
            updateBoat(time);
            updateLake(time,camera);
            kites(time);
        }
    };
}
