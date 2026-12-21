import * as T from 'three';
import { precinct } from './daigoji-gate.js?v=110';
import { leaf } from './air.js?v=110';
import { koiPond, incenseSmoke } from './life.js?v=110';
import { hall } from './daigoji-hall.js?v=110';
import { bridge } from './daigoji-bridge.js?v=110';
import { sakura } from './daigoji-sakura.js?v=110';
import { garden } from './daigoji-garden.js?v=110';

const {sin,cos,abs,max,min,hypot,PI}=Math;
const {smoothstep}=T.MathUtils;
const c=cos(.64),s=sin(.64);
const across=(x,z)=>c*(x+5)-s*(z+3);
const along=(x,z)=>s*(x+5)+c*(z+3);

// Positive on land. The eastern inlet curls behind the stone platform.
// A second tongue of land carries the old weeper and the viewing stone.
function shore(x,z) {
    const basin=(hypot((x-2.35)/13.7,(z-13.34)/10.22)-1)*11;
    const inlet=(hypot((x-6.45)/5.6,(z-1.84)/10.3)-1)*6+.46*(1-smoothstep(abs(z),1.24,3.2));
    const point=1-hypot((x+10.7)/6.36,(z-13.6)/5.4);
    const notch=1-hypot((x+5.6)/7.3,(z-1.7)/3.45);
    const rough=.23*sin(x*1.19+z*.96)+.15*sin(x*.56-z*2.07)+.08*cos(x*3.31+z*2.7);
    return max(min(basin,inlet),point*5.8,notch*3.4)+rough*smoothstep(abs(z),1.3,3.1);
}

function soil(x,z) {
    const d=shore(x,z);
    const hummocks=.092*sin(x*.81+z*.48)+.097*sin(z*1.24-.33*x)+.045*cos(2*x+1.8*z);
    const terrace=(1-smoothstep(abs(z),3.1,6.1))*smoothstep(x,-10,-6)*(1-smoothstep(x,14,18));
    const apron=smoothstep(x,-2.02,-1.48)*(1-smoothstep(abs(z),1.08,1.58));
    const hill=(1-smoothstep(max(abs(across(x,z)),abs(along(x,z))),2.94,5.05))*(1-apron);
    const bank=.65+.67*terrace+(2.4-.67*terrace)*hill+hummocks*(1-terrace)*(1-hill)
        *(1-smoothstep(max(abs(x),z-9),18,23))*smoothstep(abs(x),1,4);
    return -1.14+(1.14+bank)*smoothstep(d,-.67,.65);
}

function mountain(w) {
    // The shaded north face has a long saddle behind the bridge.
    function ridge(x,z) {
        const r=hypot(x,z-8),a=Math.atan2(x,8-z);
        const spine=22+4*sin(a*5-.74)+3*sin(a*11-4)+1.55*cos(a*16)+.67*sin(a*42);
        const texture=sin(x*.35+z*.24)+sin(x*.18-z*.33)+.37*cos(z*.69-x*.87);
        return .65+smoothstep(r,43,112)*(spine+texture+4*sin(r*.087));
    }
    // An outer ridge with overlapping spurs, plotted by bearing so the
    // skyline reads continuously from the pond and from the top of the gate.
    const crest=new T.PlaneGeometry(1,1,1130,21),q=crest.attributes.position;
    function summit(a,f) {
        const high=.338+.023*cos(9*a+1.8)+.017*sin(15*a-.15)+.004*sin(48*a);
        return high*(136+91*f)*smoothstep(f,0,.89)+1.91*cos(23*a+4.2*f)
            +.92*sin(47*a-7*f)+.53*sin(a*174+f*35)+.27*sin(397*a+7*f);
    }
    const shades=[];
    for(let i=0;i<q.count;i++) {
        const a=2*PI*q.getX(i),f=.5+q.getY(i);
        const r=121+91*f;
        const height=summit(a,f);
        q.setXYZ(i,r*sin(a),height,-r*cos(a));
        const k=.43+.24*cos(41*a-4*f)+.24*sin(131*a+21*f)+.12*sin(201*a-46*f);
        shades.push(.053*k,.108*k,.076*k);
    }
    crest.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    crest.computeVertexNormals();
    const mountains=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:w.texture('moss',137,14,true)});
    // Fog varies with depth on both the slopes and the tree silhouettes.
    const haze=`
        #ifdef USE_FOG
            float haze=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.78*haze);
        #endif`;
    mountains.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',haze);
    };
    // Break the high horizon into irregular, overlapping sugi crowns.
    // Only a few pixels wide at this distance, the needles share the
    // conifer cell of the grove atlas and take on the colour of the haze.
    const conifer=new T.PlaneGeometry().translate(0,.44,0);
    const uv=conifer.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,.502+.496*uv.getX(i),.002+.496*uv.getY(i));
    const needles=new T.MeshBasicMaterial({
        map:w.foliageAtlas,side:T.DoubleSide,alphaTest:.29
    });
    needles.onBeforeCompile=shader=>{
        shader.uniforms.ridgeNight=w.nightMix;
        shader.fragmentShader='uniform float ridgeNight;\n'+shader.fragmentShader
            .replace('#include <fog_fragment>',haze)
            .replace('#include <opaque_fragment>',`
                outgoingLight*=mix(vec3(.07,.12,.097),vec3(.013,.021,.048),ridgeNight);
                #include <opaque_fragment>
            `);
    };
    const n=w.ultra?8973:4877;
    const summits=new T.InstancedMesh(conifer,needles,n);
    const transform=new T.Object3D(),shade=new T.Color();
    for(let i=0;i<n;i++) {
        const a=i*2.39996323,f=.47+.53*((i*.6976127)%1),r=121+91*f;
        const h=3.67+1.16*sin(a*71)+1.11*cos(a*419)+1.17*sin(i*21);
        transform.position.set(r*sin(a),summit(a,f)-.97,-r*cos(a));
        transform.rotation.set(.21*sin(i),-a+.59*cos(i),.13*sin(i*31));
        transform.scale.set(3.9+1.24*sin(i*18),h,1);
        transform.updateMatrix();
        summits.setMatrixAt(i,transform.matrix);
        summits.setColorAt(i,shade.setScalar(.61+.36*sin(a*45-f*9)+.21*cos(11*i)));
    }
    summits.renderOrder=3;
    w.scene.add(summits);
    w.mesh(crest,mountains,false,false).renderOrder=3;
    const g=new T.PlaneGeometry(298,298,174,174).rotateX(-PI/2);
    const {position:p}=g.attributes;
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),z=p.getZ(i);
        if(abs(x)<23 && z>-14 && z<32) p.setY(i,-3);
        else p.setY(i,abs(x)<20 && z>36 && z<54 ? .645 : ridge(x,z)-.46);
    }
    g.computeVertexNormals();
    const forest=new T.MeshLambertMaterial({color:0x263628,map:w.texture('moss',43,43,true)});
    w.mesh(g,forest,false,true).renderOrder=1;
    let seed=7927;
    const rng=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const colors=[0x17361e,0x29412e,0x1e3733,0x344923,0x2e3922];
    for(let i=0;i<(w.ultra?2190:1260);i++) {
        const a=rng()*PI*2,r=26+104*rng(), x=r*sin(a),z=8-r*cos(a);
        if(abs(x)<25 && z>-14 && z<37 || abs(x-7)<11 && z>33 && z<51) continue;
        const h=(7+8*rng())*(.86+.27*sin(x*.13+z*.18));
        w.tree('cedar',x,ridge(x,z)-.69,z,h,colors[i%5],0);
    }
    for(const [x,z,h] of [[-12,-10,17],[-9,-14,19],[-4,-16,15],[-2,-14,16],[2,-17,13],[13,-18,11],
        [20,-7,15],[22,6,12],[-19,5,16],[-20,16,13],[-20,23,14],[-10,31,14],[21,32,14],
        [-6,39,13],[-3.9,43,14],[18,38,12],[-14,37,18]]) w.tree('cedar',x,.47,z,h,0x283c23,1);
}

function bentenIke(w) {
    // Only foliage moves in a locked-off reflection. Koi, rings, falling
    // petals and the moving surface continue at the full display rate.
    const previous=new T.Matrix4(),lens=new T.Matrix4();
    let cache=false,stamp=-Infinity;
    const water=w.mirror(new T.PlaneGeometry(35,36).rotateX(-PI/2),2,0,8,true,()=>cache,'hyotan');
    const mat=water.material;
    mat.transparent=true;
    mat.fragmentShader=mat.fragmentShader
        .replace('slope*vec2(1.2,2.7)+eddy*.61,-.81,.81','slope*vec2(2.7,8.2)+eddy*.84,-2.41,2.41')
        .replace('light,.38+.31*grazing','light,.32+.52*grazing')
        .replace('gl_FragColor=vec4(water,1.);',`
            // At high elevation the sky reflection gives way to the dark pond bed.
            water=mix(water,vec3(.004,.013,.019),.64*smoothstep(.36,.82,eye.y));
            float depth=smoothstep(.12,.62,eye.y)*(1.-smoothstep(4.8,8.2,range));
            gl_FragColor=vec4(water,1.-.68*depth);`);

    const tint=new T.MeshLambertMaterial({map:leaf(true),alphaTest:.32,side:T.DoubleSide,emissive:0xffb1dc});
    w.glow(tint,0,.73);
    const petal=new T.InstancedMesh(new T.PlaneGeometry(),tint,w.ultra?4900:2060);
    const {rng}=w, o=new T.Object3D(),color=new T.Color();
    let n=0;
    for(let j=0;j<870 && n<petal.count;j++) {
        const x=rng()*26-10,z=rng()*29-6;
        for(let k=0;k<19 && n<petal.count;k++) {
            const u=x+(rng()-rng())*1.05,v=z+(rng()-rng())*.46;
            if(shore(u,v)>-.18) continue;
            const r=.032+rng()*.039;
            o.position.set(u,.004+.002*rng(),v);
            o.rotation.set(-PI/2+.082*(rng()-.5),0,PI*2*rng());
            o.scale.set(r*.89,r*1.39,1);
            o.updateMatrix();
            petal.setMatrixAt(n,o.matrix);
            petal.setColorAt(n++,color.setHex(k%3?0xffc7d9:0xfff3ec));
        }
    }
    petal.count=n;
    w.scene.add(petal);
    const swim=koiPond(w,{y:0,scale:1.26,loops:[
        {points:[[-3.5,9.8],[-2.55,12.4],[-1,13.7],[.4,11],[-1.5,8.4]],speed:.34,count:7},
        {points:[[-2,7.3],[-3.4,11.2],[-.9,10.8],[2,7.6],[.3,6.5]],speed:.23,count:5},
        {points:[[5,-3],[6,4.3],[10,8],[8.6,2.4],[8,-4]],speed:.37,count:6},
        {points:[[-2.4,15.2],[.5,16.13],[5,15.9],[6.9,13],[.15,14]],speed:.29,count:6}
    ]});
    // Amber light reaches just below the surface beside the viewing stone.
    // The shared koi shader still owns the markings, fins and tail motion.
    const scales=w.scene.getObjectByName('Kohaku, Sanke and Yamabuki').material;
    const paint=scales.onBeforeCompile;
    scales.onBeforeCompile=shader=>{
        paint(shader);
        shader.uniforms.gardenLamps=w.lampMix;
        shader.fragmentShader='uniform float gardenLamps;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            vec3 carp=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 delta=vec3(-4.5,1.62,11.48)-carp;
            float beam=max(.0,dot(normal*mat3(viewMatrix),normalize(delta)));
            outgoingLight+=gardenLamps*diffuseColor.rgb*vec3(1.,.76,.53)*beam*3.8/(1.+dot(delta,delta));
            #include <opaque_fragment>`);
    };
    let lamps=-1;
    return (time,camera)=>{
        swim(time);
        camera.updateMatrixWorld();
        cache=previous.equals(camera.matrixWorld) && lens.equals(camera.projectionMatrix)
            && lamps===w.lampMix.value && time-stamp<.156;
        if(!cache) {
            previous.copy(camera.matrixWorld);
            lens.copy(camera.projectionMatrix);
            lamps=w.lampMix.value;
            stamp=time;
        }
    };
}

// Keep the wood grain in the brightest vermilion rails. Compress only the
// artificial light, before bloom and the shared filmic transform.
const lampTone=`
    vec3 lanternWash(vec3 light) {
        float tip=max(0.,light.r-.76);
        float roll=tip*tip/(.57+tip);
        light.gb*=1.-.59*roll/(.001+light.r);
        light.r-=roll;
        return light;
    }
`;

export function build(w) {
    w.dof.maxNearBlur=0;
    w.dof.maxFarBlur=.34;
    w.soil=soil;
    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        vec3 afterglow=mix(vec3(.59,.172,.25),vec3(.066,.049,.24),1.-exp(-h*4.6));
        afterglow+=smoothstep(.46,.8,wisps)*vec3(.21,.073,.117);
        sky=mix(sky,afterglow,.76*duskMix);
        gl_FragColor=vec4(sky,1.);`);
    w.dome.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor=vec4(light,1.);',`
            vec3 cobalt=mix(vec3(.012,.073,.62),vec3(.003,.008,.074),smoothstep(.21,.86,h));
            cobalt+=vec3(.014,.019,.047)*smoothstep(.29,.79,mass);
            light=mix(light,cobalt,.57*deep);
            gl_FragColor=vec4(light,1.);`);
    };
    const {incense}=hall(w,lampTone);
    const deck=bridge(w,lampTone);
    const onBridge=(x,z)=>x>=1.15 && x<=11.75 && abs(z)<=1.18;
    const ground=(x,z)=>{
        if(onBridge(x,z)) return deck(x);
        const u=abs(across(x,z)),v=along(x,z);
        if(u<=2.84 && abs(v)<=2.84) return 4.28;
        if(u<=1.025 && v>2.84 && v<=6.75) return 4.28-2.96*(v-2.84)/3.91;
        return max(0,soil(x,z));
    };
    w.indoor=(x,y,z)=>y<7 && abs(across(x,z))<3.5 && abs(along(x,z))<3.5;
    precinct(w);
    garden(w,soil,shore);
    sakura(w,soil);
    mountain(w);
    incenseSmoke(w,{sources:[incense]});
    const update=bentenIke(w);
    return {
        views:[
            {eye:[0,1.8,24],at:[0,1.61,0],fov:44.4,portraitLift:20},
            {eye:[7.26,deck(7.26)+1.58,.43],at:[-4,5.09,-1.78],fov:56,portraitLift:14},
            {eye:[-4.98,2.22,14.85],at:[-3.89,1.02,10],fov:59,portraitLift:12},
            {eye:[16,28.5,44],at:[.4,2.36,11.91],fov:56,fly:true,portraitLift:18}
        ],
        moods:['night','dawn','dusk'],
        light:[
            [[.47,.66,.57],0x909eff,.78,.8,1.02,0x142352,0x3044be,'night'],
            [[.76,.59,.35],0xffe3c7,3.65,1.52,1.02,0xe7ecf8,0x5e99d1,'dawn'],
            [[.54,.22,-.81],0xffac8a,1.85,1.07,1.01,0xc97b9a,0x433885,'dusk']
        ],
        shadow:[0,4,9,57],fog:.0107,driftCount:180,
        radius:49,ceiling:42,landingRadius:18,flightMargin:7,walkFov:54,
        ground,walkable:(x,z)=>onBridge(x,z) || shore(x,z)>.12,
        update
    };
}
