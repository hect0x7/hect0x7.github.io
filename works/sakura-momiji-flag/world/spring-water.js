import * as T from 'three';
import { leaf } from './air.js?v=109';
import { MeshData } from './flora.js?v=109';

const { abs, sin, cos, max, PI, hypot } = Math;
const V=T.Vector3;

// Profiled mirrors inherit w.sky. Keep the reflected scene in linear HDR so
// bright windows survive the blue absorption of the water after sundown.
const springReflection=`
    uniform float duskMix, nightMix, lampMix;
    vec3 springWater(vec3 bed,vec3 sky,float fresnel) {
        float amber=smoothstep(.08,.65,sky.r-sky.b);
        vec3 depth=mix(bed,vec3(.009,.022,.078),nightMix);
        depth+=duskMix*vec3(.116,.025,.005);
        vec3 tint=mix(vec3(1.),vec3(.28,.46,.89),nightMix*(1.-amber));
        vec3 image=sky*tint;
        image+=duskMix*vec3(.21,.065,.022)*(.38+fresnel);
        return mix(depth,image,fresnel)+sky*amber*lampMix*.16;
    }
`;

// Philosopher's Path. The narrow canal has short cross waves and a slower
// current than the Okawa. Project each lantern through the water plane, then
// stretch its highlights along the reflected sightline, even from the bridge.
export function canalReflection(w,mat,bankLights) {
    mat.uniforms.bankLights={value:bankLights};
    mat.fragmentShader=`
        uniform sampler2D reflection, surface;
        uniform float time, sunPower;
        uniform vec3 sunColor;
        uniform vec3 bankLights[${bankLights.length}];
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        ${springReflection}
        float lantern(vec3 light,vec2 slope) {
            vec2 axis=light.xz-cameraPosition.xz;
            float range=max(.01,length(axis));
            float eye=cameraPosition.y-worldPos.y;
            vec2 center=cameraPosition.xz+axis*(eye/(eye+light.y-worldPos.y));
            vec2 dp=worldPos.xz-center;
            axis/=range;
            vec2 spread=vec2(.095+.006*range,.36+.071*range);
            vec2 q=vec2(dot(dp,vec2(-axis.y,axis.x)),dot(dp,axis))/spread;
            q+=vec2(2.6,1.3)*slope;
            float streak=exp(-dot(q,q));
            return streak*(.15+1.1*smoothstep(.08,.48,slope.y))*(1.-smoothstep(21.,52.,range));
        }
        void main(){
            vec2 st=.5+.5*mirrorCoord.xy/mirrorCoord.w;
            vec2 p=worldPos.xz;
            vec2 wind=texture2D(surface,p*.11+time*vec2(.002,-.009)).rg-.5;
            vec2 ripples=texture2D(surface,p*vec2(.18,.93)+wind*.21+vec2(0.,-.043*time)).rg-.5;
            float wave=sin(p.y*16.+p.x*3.2-2.42*time+wind.x*6.)*.24;
            wave+=sin(p.y*36.-p.x*4.8-5.31*time+wind.y*4.)*.13;
            vec2 slope=vec2(ripples.x*.46,ripples.y+wave);
            vec2 edge=min(st,1.-st);
            float margin=smoothstep(0.,.022,min(edge.x,edge.y));
            vec2 uv=st+margin*clamp(slope*vec2(.009,.031),vec2(-.018),vec2(.018));
            vec3 sky=texture2D(reflection,uv).rgb;
            vec3 ray=normalize(cameraPosition-worldPos);
            float fresnel=pow(1.-abs(ray.y),3.);
            float bank=smoothstep(2.22,3.18,abs(p.x-1.19));
            float caustic=smoothstep(.13,.46,wind.y+.24*wave);
            vec3 jade=vec3(.017,.079,.061)*(1.+wind.x*.54+.55*caustic);
            vec3 water=springWater(jade,sky,.21+.55*fresnel);
            water*=(1.+.24*ripples.x+.31*wave)*(1.-.35*bank);
            float crest=smoothstep(.46,.68,slope.y+.27*wind.x);
            float gleam=crest*crest*(1.-smoothstep(15.,48.,length(cameraPosition-worldPos)));
            water+=sunColor*sunPower*gleam*(.24+.64*fresnel)*(1.-bank);
            if(lampMix>0.) {
                float pools=0.;
                for(int i=0;i<${bankLights.length};i++) pools+=lantern(bankLights[i],slope);
                water+=vec3(1.52,.52,.087)*pools*lampMix*(.34+.66*nightMix);
            }
            gl_FragColor=vec4(water,1.);
        }`;
}

// Project the reflected camera in surfaces.js. Confine the ripple footprint
// to its scissor margin. The waterline itself never moves off the masonry.
function water(w,x,width,kind,traffic) {
    const mesh=w.mirror(new T.PlaneGeometry(width+.24,780).rotateX(-PI/2),x,0,0,true,
        null,kind);
    const mat=mesh.material;
    if(traffic) {
        mat.defines.BOATS=1;
        mat.uniforms.wakes=traffic.wakes;
    }
    if(kind==='canal') mat.defines.SHALLOW=1;
    mat.fragmentShader=`
        uniform sampler2D reflection, surface;
        uniform float time, sunPower;
        uniform vec3 sunDir, sunColor, horizon;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        ${springReflection}
        #ifdef BOATS
            uniform vec4 wakes[4];
        #endif
        void main() {
            vec3 ray=cameraPosition-worldPos;
            float d=length(ray);
            ray/=d;
            vec2 st=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 edge=min(st,1.-st);
            vec2 p=worldPos.xz;
            vec2 flow=vec2(.035,-.043)*time;
            vec2 swell=texture2D(surface,.073*p+flow*.18).rg-.5;
            vec2 a=p*vec2(.36,.71)+swell*.58;
            float l=texture2D(surface,a+flow,-.6).g-.5;
            float r=texture2D(surface,a.yx*1.41-flow*.89,-.5).r-.5;
            float fleck=texture2D(surface,p*.97+swell*.57+flow.yx).r-.5;
            vec2 slope=vec2(.44*l+.66*r,.92*l-.63*r+fleck*.46);
            float sparkle=0.;
            #ifdef BOATS
                for(int i=0;i<4;i++) {
                    vec2 delta=p-wakes[i].xy;
                    float aft=delta.y*wakes[i].w;
                    float trail=smoothstep(1.,4.2,aft)*(1.-smoothstep(5.,16.,aft));
                    float crest=abs(delta.x)-.67-.22*aft+.41*swell.y+.13*l;
                    float foam=.7+.76*fleck+.32*r;
                    float wave=wakes[i].z*trail*foam*exp(-1.67*abs(crest));
                    slope+=wave*vec2(sign(delta.x),-.32*wakes[i].w)*sin(crest*14.+swell.x);
                    sparkle+=wave*(.058+.035*sin(crest*14.+fleck));
                }
            #endif
            float rim=smoothstep(.0,.023,min(edge.x,edge.y));
            float scale=1.-.83*smoothstep(9.,52.,cameraPosition.y);
            vec2 uv=st+rim*scale*clamp(slope*vec2(.005,.026)+swell*.002,vec2(-.014),vec2(.014));
            vec3 light=texture2D(reflection,uv).rgb;
            float grazing=pow(1.-abs(ray.y),3.);
            #ifdef SHALLOW
                vec3 body=vec3(.021,.038,.013)*(.8+.52*swell.y);
            #else
                vec3 body=vec3(.009,.085,.067)*(.84+.59*swell.y);
            #endif
            vec3 water=springWater(body,light,.21+.43*grazing);
            vec3 normal=normalize(vec3(slope.x*.24,1.,slope.y*.31));
            float glitter=pow(max(0.,dot(reflect(-ray,normal),sunDir)),370.);
            water=water*(1.+.65*l+.36*fleck)+sunColor*sunPower*(sparkle+glitter*1.47);
            water+=sunColor*sunPower*smoothstep(.245,.4,fleck+.52*l)*(.41+.56*grazing)*scale;
            gl_FragColor=vec4(mix(water,horizon,smoothstep(103.,225.,d)),1.);
        }`;
}

// One section from the submerged mortar up to the turf. Only the rounded
// shoulder turns towards the sky. No horizontal faces under the coping.
const verge=.36, lip=.11, sections=100;
export function retainingWall(w,side,x,base,start=-400,end=400,waterY=0) {
    const r=w.rng, data=new MeshData();
    const m=w.bankStone(0xfffefd);
    m.vertexColors=true;
    m.onBeforeCompile=shader=>{
        shader.uniforms.mossMap={value:w.texture('moss',1,1,true)};
        shader.vertexShader='varying vec3 bank;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            bank=position;
        `);
        shader.fragmentShader='uniform sampler2D mossMap; varying vec3 bank;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 grain=vec2(bank.z,bank.y+abs(bank.x));
            vec3 stain=texture2D(mossMap,grain*.68).rgb;
            float edge=texture2D(mossMap,grain*3.17).g;
            float newGrowth=smoothstep(.27,.76,stain.g+.23*edge-.07*bank.y);
            diffuseColor.rgb=mix(diffuseColor.rgb,stain*vec3(.21,.27,.082),.68*newGrowth);
            diffuseColor.rgb*=.68+.35*smoothstep(.02,.38,bank.y);
        `);
    };
    base-=waterY;
    const shoulder=base-.19, depth=shoulder+.29;
    const v=new V(), n=new V(-side,0,0), tint=new T.Color();
    // Inward offset, height, normal angle from vertical wall, weathering.
    const section=[
        [0,-.34,0,0x464637], [0,shoulder,0,0x494b3d],
        [-lip,base-.15,0,0x53574b], [-lip,base-.10,.13,0x565c52],
        [-.09,base-.046,.64,0x5b6056], [-.047,base-.013,1.14,0x60655b],
        [.02,base,PI/2,0x65695f], [verge,base,PI/2,0x61614c]
    ];
    let arc=0;
    for(let i=0;i<section.length;i++) {
        const [u,y,angle,color]=section[i];
        if(i) arc+=hypot(u-section[i-1][0],y-section[i-1][1]);
        n.set(-side*cos(angle),sin(angle),0);
        tint.setHex(color);
        // Short strips also keep UV derivatives stable as the near plane
        // clips a long, oblique bank. Match the stations of the grass plane.
        for(let j=0;j<=sections;j++) {
            const z=start+(end-start)*j/sections;
            v.set(x+side*u,y,z);
            data.vertex(v,n,z*.7,arc*.7,tint.r,tint.g,tint.b);
            if(!i || !j) continue;
            const b=i*(sections+1)+j, a=b-sections-1;
            data.indices.push(a-1,a,b-1,b-1,a,b);
        }
    }
    for(let j=0;j<4;j++) {
        const bottom=-.29+depth*j/4, top=bottom+depth/4;
        for(let z=max(start,-145);z<Math.min(end,145);) {
            const length=.38+r()*.85;
            const edge=top-.013, lo=bottom+.012;
            const offset=r()*5, sk=r()*.11;
            const pts=[[z+.022,lo+.061],[z+.088,lo],[z+length-.08,lo],[z+length-.012,lo+.083],
                [z+length-.021,edge-.047],[z+length-.08,edge],[z+.083+sk,edge],[z+.024,edge-.072]];
            const index=data.positions.length/3, h=(bottom+top)/2, center=z+length/2;
            tint.setHex([0x55543e,0x78785f,0x828061,0x999380][j]).multiplyScalar(.56+.76*r());
            if (r()<.32) tint.lerp(new T.Color(0x505722),.73);
            for(let ring=0;ring<2;ring++) for(let k=0;k<8;k++) {
                const [u,y]=pts[k], t=ring?.88:1;
                v.set(x-side*(ring?.052+r()*.059:0),h+(y-h)*t,center+(u-center)*t);
                n.set(-side,(y-h)*(ring?1.1:4.3),(u-center)*(ring?.42:1.93)).normalize();
                const s=ring?.81+r()*.42:.49;
                data.vertex(v,n,v.z*.7+offset,v.y*.7,s*tint.r,s*tint.g,s*tint.b);
                if(!ring) continue;
                const a=index+k,b=index+(k+1)%8;
                data.indices.push(a,b,a+8,b,b+8,a+8);
                if(k>=2) data.indices.push(index+8,a+7,a+8);
            }
            z+=length;
        }
    }
    if(side<0) for(let i=0;i<data.indices.length;i+=3) {
        const a=data.indices[i+1];
        data.indices[i+1]=data.indices[i+2];
        data.indices[i+2]=a;
    }
    w.mesh(data.geometry(),m,false).position.y=waterY;
}

export function petals(w,bands,waterY=0) {
    const r=w.rng, pivot=new T.Object3D(), tint=new T.Color();
    const material=new T.MeshBasicMaterial({map:leaf(true),side:T.DoubleSide,alphaTest:.36});
    const floating=bands[0][2]===0;
    material.customProgramCacheKey=()=>floating?'spring-rafts':'spring-litter';
    material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{nightMix:w.nightMix,duskMix:w.duskMix});
        shader.fragmentShader='uniform float nightMix, duskMix;\n'+shader.fragmentShader.replace(
            '#include <color_fragment>',`
            #include <color_fragment>
            // Retain a pale rim on the petal rafts; fallen petals pick up
            // only the weaker, reflected light of the promenade.
            diffuseColor.rgb*=mix(vec3(1.),${floating?'vec3(.61,.51,.64)':'vec3(.19,.15,.2)'},nightMix);
            diffuseColor.rgb*=vec3(1.,1.-.13*duskMix,1.-.21*duskMix);
        `);
        if(!floating) return;
        shader.uniforms.driftTime=w.clock;
        shader.vertexShader='uniform float driftTime;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
            vec3 transformed=position;
            float z=instanceMatrix[3].z;
            float phase=driftTime*.39+z*.56;
            transformed.x+=sin(phase)*.029/length(instanceMatrix[0].xyz);
            // Local rotations are random, so move the entire raft in world space below.
        `).replace('#include <project_vertex>',`
            vec4 v=instanceMatrix*vec4(transformed,1.);
            v.z+=sin(phase)*.23;
            vec4 mvPosition=modelViewMatrix*v;
            gl_Position=projectionMatrix*mvPosition;
        `);
    };
    const count=bands.reduce((sum,band)=>sum+band[0],0);
    const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,count);
    let i=0;
    for (const [num,x,y,spread,flow,start=-87,end=87] of bands) {
        for(let k=0;k<num;k++) {
            const z=start+(end-start)*r(), t=r()+r()-1;
            const wave=flow*(.47*sin(z*.41)+.17*sin(z*1.94)+.2*cos(z*.22));
            const s=.021+r()*.043;
            pivot.position.set(x+wave+spread*t,y+.004+r()*.006,z);
            pivot.rotation.set(-PI/2,0,r()*PI*2);
            pivot.scale.set(s*.73,s,s);
            pivot.updateMatrix();
            mesh.setMatrixAt(i,pivot.matrix);
            tint.setHex(r()<.48?0xffc3cd:0xffe9eb).multiplyScalar(.55+r()*.45);
            mesh.setColorAt(i++,tint);
        }
    }
    mesh.position.y=waterY;
    mesh.renderOrder=2;
    w.scene.add(mesh);
}

export function crossing(w,bridge,arch,base) {
    const stone=w.bankStone(0xaaa697,1.3,2.2), granite=w.bankStone(0x817e72);
    const wood=w.mat('wood',0x9b6242), dark=w.mat('wood',0x583625), cap=w.mat('wood',0xb28c61);
    const bronze=new T.MeshLambertMaterial({color:0x43524b});
    const {z,span,width,deck,depth,center=0}=bridge;
    const count=arch ? 56 : 12;
    for(let i=0;i<count;i++) {
        const x0=center+(i*2/count-1)*span,x1=x0+2*span/count;
        const x=(x0+x1)/2,y=(deck(x0)+deck(x1))/2;
        const slab=w.bridgeSpan(x0,deck(x0),x1,deck(x1));
        slab(arch?dark:granite,-depth*.57,z,depth*.86,width-.24);
        slab(arch?wood:stone,-.053,z,.106,width-.2);
        for(const s of [-1,1]) {
            const edge=z+s*(width/2-.095);
            slab(arch?wood:granite,-depth*.62,edge,depth*.82,.19);
            if(abs(x)>span*.85 && arch) continue;
            slab(arch?dark:granite,-.014,edge,.16,.23);
            for (const h of [.34,.74,.81]) slab(h>.8?cap:dark,h*.99,edge,h>.8?.075:.081,h>.8?.15:.09);
            w.block(x,edge,x1-x0,.13,y-.13,y+.87);
        }
        w.block(x,z,x1-x0,width,y-depth-.02,y-.008);
    }
    const n=arch?12:4, reach=arch?span*24/28:span;
    for(const s of [-1,1]) for(let i=0;i<=n;i++) {
        const x=center+(2*i/n-1)*reach,y=deck(x),u=z+s*(width/2-.095),end=i===0 || i===n;
        const size=end?.21:.13;
        w.box(arch?dark:stone,x,y+.365,u,size,1.04,size);
        w.box(bronze,x,y+.917,u,size*1.17,.068,size*1.17);
        if(end) w.beam(bronze,[x,y+.933,u],[x,y+1.15,u],.14,.023,8);
    }
    if(arch) for(const s of [-1,1]) {
        w.box(granite,s*5.96,.89,z,.61,2.31,width+.08);
        w.block(s*5.96,z,.61,width+.08,-.5,2.09);
        for(const edge of [-1,1]) {
            const u=z+edge*(width/2-.16);
            w.beam(wood,[s*5.89,1.38,u],[s*3.73,deck(3.73)-.32,u],.145,.131);
        }
    }
}

export function jetty(w,side,z,base,half=6) {
    const pine=w.mat('wood',0xad875f,3,.84), oak=w.mat('wood',0x63462d);
    const start=half-2.135, end=half-lip;
    for(let j=0;j<38;j++) {
        w.box(pine,side*(start+end)/2,base-.165,z+(j-18.5)*.24,end-start,.13,.232);
    }
    for (const x of [half-1.98,half-.45]) {
        w.box(oak,x*side,base-.33,z,.2,.23,9.1);
        for(let j=-2;j<=2;j++) {
            const u=z+2.18*j;
            w.beam(oak,[x*side,-.22,u],[x*side,base+.36,u],.12,.116,10);
            w.beam(pine,[x*side,base+.295,u],[x*side,base+.376,u],.131,.13,10);
            w.block(x*side,u,.24,.24,-.22,base+.37);
        }
    }
    w.block(side*(start+end)/2,z,end-start,9.12,base-.34,base-.10);
}

export function banks(w,kind,base,traffic) {
    const arch=kind==='hori', osaka=kind==='okawa';
    const x=osaka?-32.5:0, half=osaka?19:arch?6:2.08;
    water(w,x,2*half,kind,traffic);
    for(const side of [-1,1]) retainingWall(w,side,x+half*side,base);
    const spans=osaka ? [] : arch ? [-78,-16,53,113] : [-87,-49,-9,35,77];
    const docks=arch ? [[1,25],[-1,-39]] : [];
    const bridges=spans.map(z=>{
        const span=arch?8.04:2.8, width=arch?3.02:2.31, depth=arch?.42:.29;
        const deck=x=>base+(arch?2.76:.13)*max(0,1-(x/span)**2);
        const b={z,span,width,depth,deck};
        crossing(w,b,arch,base);
        return b;
    });
    for(const [s,z] of docks) jetty(w,s,z,base);
    if(!osaka) {
        const bands=[];
        for(const s of [-1,1]) {
            bands.push([arch?1250:3200,s*(half-.41),0,.27,.23]);
            if(!arch) for(let i=-3;i<4;i++)
                bands.push([1300,s*.78,0,.22,.83,i*18+.88*s,i*18+7-1.6*s]);
            if(arch) bands.push([1450,s*2.7,0,2.51,.47,-44,39]);
        }
        petals(w,bands);
    }
    const aboveBridge=(x,z)=>bridges.find(b=>abs(z-b.z)<b.width/2 && abs(x)<b.span);
    const overDock=(x,z)=>docks.some(([s,u])=>abs(z-u)<4.55 && s*x>3.89 && s*x<6);
    const dry=u=>abs(u-x)>=half;
    const ground=(x,z,y=Infinity)=>{
        const b=aboveBridge(x,z);
        if(b && y>b.deck(x)-b.depth) return b.deck(x);
        if(overDock(x,z) && y>base-.34) return abs(x)<half-lip ? base-.10 : base;
        return dry(x) ? base : 0;
    };
    return {
        spans,half,verge,sections,docks,ground,
        walkable:(x,z)=>dry(x) || !!aboveBridge(x,z) || overDock(x,z),
        landingGround:(x,z)=>ground(x,z),
        landingPoint(x,z) {
            if(!arch || dry(x) || aboveBridge(x,z) || overDock(x,z)) return;
            return {x:x<0?-8.64:8.64,z};
        }
    };
}
