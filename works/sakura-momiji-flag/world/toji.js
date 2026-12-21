import * as T from 'three';
import { forest, MeshData, limb, roundedLimb, agedBark } from './flora.js?v=110';
import { minami } from './kyoto-basin.js?v=110';
import { precinct, outerCourt } from './toji-halls.js?v=110';
import { garden } from './toji-garden.js?v=110';
import { plant } from './toji-maples.js?v=110';

// The frozen negative uses Z up and looks north. glTF +Y is elevation,
// +Z is south. The water datum stays at exactly zero in all three passes.
const {abs,min,max,cos,sin,floor}=Math;
// Fuji-zakura in late autumn: a gnarled multi-leader trunk, heavy horizontal
// arms held by timber props, and curtains of fine leafless pendent shoots.
function weepingCherry(w,x,z) {
    const soil=w.soil;
    const bark=new MeshData(),y=bark.ground=soil(x,z);
    const at=(u,h,v)=>new T.Vector3(x+u,y+h,z+v);
    const grow=(p,a,r,h)=>p.clone().add(new T.Vector3(cos(a)*r,h,sin(a)*r));
    const trunk=[at(0,-.44,0),at(0,.19,0),at(-.2,1.3,.19),at(.15,2.39,.21),
        at(.64,3.28,.43),at(.32,4.39,.86),at(-.29,5.76,.44),at(.16,7.1,.09)];
    roundedLimb(bark,trunk,[.97,.8,.58,.57,.48,.37,.21,.094],w.ultra?24:14);
    function constrain(p,q,r) {
        const steps=1+floor(p.distanceTo(q)/.49);
        for(let i=0;i<steps;i++) {
            const a=p.clone().lerp(q,i/steps),b=p.clone().lerp(q,(i+1)/steps);
            w.block((a.x+b.x)/2,(a.z+b.z)/2,abs(a.x-b.x)+r*2,abs(a.z-b.z)+r*2,
                min(a.y,b.y)-r,max(a.y,b.y)+r);
        }
    }
    for(let i=1;i<trunk.length;i++) constrain(trunk[i-1],trunk[i],.68-.065*i);
    const prop=w.mat('wood',0x806652);
    for(let i=0;i<21;i++) {
        const a=i*2.397, f=i/20;
        const p=trunk[2+floor(5.9*f)];
        const knee=grow(p,a+.37,1.42,1.88+w.rng());
        const fork=grow(knee,a,1.21+1.19*(1-f),.21+w.rng());
        const elbow=grow(fork,a-.55,1.23,.27+w.rng()-.82*(1-f));
        const tip=grow(elbow,a+.25,2.11-1.77*f,1.37*f-.73);
        roundedLimb(bark,[p,knee,fork,elbow,tip],[.31-f*.21,.21-f*.12,.134-f*.09,.069,.023],w.ultra?16:9);
        constrain(p,knee,.19);
        constrain(knee,fork,.13);
        constrain(fork,elbow,.078);
        if(i<5) {
            const foot=fork.clone();
            foot.y=soil(foot.x,foot.z)-.14;
            w.beam(prop,foot.toArray(),fork.toArray(),.116);
            constrain(foot,fork,.116);
        }
        for(let j=0;j<10;j++) {
            const start=[fork,elbow,tip][j%3];
            const b=a+(j%2?1:-1)*(.34+1.26*w.rng());
            const mid=grow(start,b,.44+.42*w.rng(),.35+w.rng());
            const outer=grow(mid,b-.31,.71+.41*w.rng(),-.91*w.rng());
            limb(bark,[start,mid,outer],[.049,.039,.014],5);
            for(let k=0;k<4;k++) {
                const p=k?outer:mid,spin=b+1.57*k;
                const q=grow(p,spin,.49+.29*w.rng(),-.44*w.rng());
                const r=grow(q,spin+.28,.15+w.rng()*.32,-.67-.89*w.rng());
                const tail=grow(r,spin-.48,.18,-.78-1.13*w.rng());
                tail.y=max(y+1.33,tail.y);
                limb(bark,[p,q,r,tail],[.021,.015,.011,.002],3);
                const spur=grow(r,spin+1.52,.38,-.41);
                limb(bark,[r,spur,grow(spur,spin,.09,-.84)],[.012,.007,.002],3);
            }
        }
    }
    w.mesh(bark.geometry(),agedBark(w));
}


function surroundings(w) {
    const flush=forest(w);
    minami(w,.42);
    const level=outerCourt(w,.42);
    weepingCherry(w,-15,96);
    const colors=[0xe7470b,0xb31b08,0xf59919,0x916422,0xdb1f06];
    for(const [cx,cz,dx,dz] of [
        [-26,34,5,46],[-49,10,3,77],[28,19,5,20],[27,78,5,15],
        [4,96,24,2],[0,-18,29,2],[2,-62,12,21],[-25,-81,24,5],
        [85,27,3,48],[118,-7,20,13],[106,32,4,12],[129,94,14,5],
        [6,113,42,3],[109,112,38,3],[93,-83,47,4]
    ]) {
        for(let i=0;i<Math.ceil(dx*dz*.27);i++) {
            const x=cx+dx*(2*w.rng()-1),z=cz+dz*(2*w.rng()-1);
            if(abs(x+26)<7 && abs(z-57)<18 || abs(x-26)<5 && abs(z-33)<6 ||
                abs(z-57)<3.5 || abs(z+10)<3.5 || abs(x)<4 && (z>90 || z<-14) ||
                abs(x+15)<7 && z>90 || abs(x-121)<3 || level(x,z)!==undefined) continue;
            const cedar=w.rng()<.38;
            w.tree(cedar?'cedar':'maple',x,.31,z,6.3+7.2*w.rng()+(cedar?3:0),
                cedar?0x283b2b:colors[i%5],0);
        }
    }
    // Amber light from the side courts picks up the bare cherry and gates.
    for(const [x,z] of [[-15,96],[-24,48],[22,87],[16,54]]) {
        const lamp=new T.PointLight(0xffa146,0,14,1.65);
        lamp.position.set(x,.88,z);
        w.scene.add(lamp);
        w.glow(lamp,0,31);
    }
    flush();
    return level;
}

// Stepped apartment blocks behind the tiled roofs, aligned to the lanes
// of Minami. Window occupancy is stable in world space during a flyover.
function cityLights(w) {
    const boxes=[],o=new T.Object3D();
    let state=7206;
    const rand=()=>(state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
    function part(x,y,z,a,b,d) {
        o.position.set(x,y,z);
        o.scale.set(a,b,d);
        o.updateMatrix();
        boxes.push(o.matrix.clone());
    }
    for(let i=-12;i<12;i++) for(let j=-12;j<12;j++) {
        const x=51+63*i+17+rand()*27,z=12+63*j+17+rand()*27;
        const r=Math.hypot(x,z);
        if(r<252 || r>702 || rand()>.55+.21*sin(i+j*.71)) continue;
        const a=10+rand()*12,d=9+rand()*7,h=3.1*(3+floor(8*rand()**2*(1-.61*T.MathUtils.smoothstep(r,510,710))));
        part(x,.42+h/2,z,a,h,d);
        part(x,h+1.61,z,a*.51,2.53,d*.63);
        if(rand()<.68) part(x+a*.37,.42+h*.31,z+5,a*.69,h*.62,d);
    }
    const mat=new T.MeshLambertMaterial({color:0x877e75,fog:false});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{night:w.night,lamps:w.lampMix,horizon:w.sky.horizon});
        shader.fragmentShader='uniform float night,lamps; uniform vec3 horizon;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 side=abs(normal*mat3(viewMatrix));
            vec2 bay=vec2(site.x+site.z,site.y)/vec2(2.65,3.1);
            vec2 uv=abs(fract(bay)-.5);
            vec2 window=1.-smoothstep(vec2(.21),vec2(.21)+fwidth(bay)*.65,uv);
            float seed=fract(sin(dot(floor(bay),vec2(12.73,74.19)))*813.7);
            float occupancy=smoothstep(.53,.7,seed+.13*sin(site.z*.051));
            float d=length(vViewPosition);
            vec3 tint=vec3(.57,.274,.091)*occupancy*window.x*window.y*(1.-side.y);
            vec3 air=mix(horizon,vec3(.051,.073,.157),night);
            outgoingLight=mix(outgoingLight,vec3(.012,.017,.036)*(.68+side.y+side.x*.45),night)+tint*lamps;
            outgoingLight=mix(outgoingLight,air,smoothstep(170.,925.,d)*.98);
            #include <opaque_fragment>`);
    };
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,boxes.length);
    boxes.forEach((m,i)=>mesh.setMatrixAt(i,m));
    w.scene.add(mesh);
}

function lanterns(w) {
    const lights=[];
    for(const [x,z,h] of [[9.65,58.02,1.94],[-6.3,54,1.68],[-10.55,37.43,1.6],[10.47,42.39,1.54],
        [-6.05,17.92,1.4],[12,23,1.6],[-14.3,68,1.75],[15.03,63.94,1.87],[-8.8,80.7,1.54],
        [7.8,80.3,1.65],[-9.31,8,1.85],[9.31,8,1.85]]) {
        lights.push([x,(z<13?.592:.572)+h*.685,z]);
        w.block(x,z,.62,.62,0,h+.6);
    }
    const washi=w.texture('paper',1,1,true);
    const paper=new T.MeshLambertMaterial({color:0xffdfaf,map:washi,emissive:0xffa447,emissiveMap:washi});
    const cores=[];
    w.glow(paper,0,3.6);
    function gardenLamp(x,z,s) {
        const y=w.soil(x,z);
        w.lantern(x,y,z,s);
        cores.push(new T.Matrix4().makeScale(s,s,s).setPosition(x,y+1.31*s,z));
        lights.push([x,y+1.31*s,z]);
    }
    for(const x of [41,83]) for(let z=-72;z<=96;z+=12) gardenLamp(x,z,1.18);
    for(const x of [-20,20]) for(const z of [2,23,38,72,89]) gardenLamp(x,z,.91);
    for(const [x,z] of [[-4,96],[4,96],[-4,-18],[4,-18],[12.6,60.8],[15.4,58]]) gardenLamp(x,z,1);
    const screens=new T.InstancedMesh(w.chamferBoxGeo(.27,.33,.27,
        {bevel:.006,tile:.38}),paper,cores.length);
    cores.forEach((matrix,i)=>screens.setMatrixAt(i,matrix));
    w.scene.add(screens);
    const points=[[-11.8,88],[11.8,88],[-5.3,84],[5.3,84],[-7.1,56.1],[-10.2,58],[-4.9,55.14],[-6.2,49.9],[6.7,53],[10.1,46.1],
        [-7.5,18.7],[-2.4,16.9],[.72,16.6],[5.5,17.9],[9.7,19.5]];
    const sleeve=new T.MeshStandardMaterial({color:0x423124,metalness:.39,roughness:.55});
    const wick=new T.MeshStandardMaterial({color:0x897968,emissive:0xffb76a});
    w.glow(wick,0,9);
    const housing=new T.CylinderGeometry(1,1,1,w.ultra?32:12);
    const bodies=new T.InstancedMesh(housing,sleeve,2*points.length);
    const wicks=new T.InstancedMesh(housing,wick,points.length);
    const o=new T.Object3D();
    let a=0,b=0;
    for(const [x,z] of points) {
        const y=Math.max(.34,w.soil(x,z));
        for(const [center,r,h,m] of [[(y+.15)/2,.061,y+.39,sleeve],[y+.348,.075,.024,sleeve],[y+.28,.054,.112,wick]]) {
            o.position.set(x,center,z);
            o.scale.set(r,h,r);
            o.updateMatrix();
            if(m===wick) wicks.setMatrixAt(a++,o.matrix);
            else bodies.setMatrixAt(b++,o.matrix);
        }
        lights.push([x,y+.28,z]);
    }
    const map=new T.ShaderMaterial({
        uniforms:{lampMix:w.lampMix},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
        vertexShader:`
            varying vec2 st;
            void main(){
                st=2.*uv-1.;
                vec4 center=modelViewMatrix*instanceMatrix[3];
                gl_Position=projectionMatrix*(center+vec4(position.xy,0.,0.));
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform float lampMix;
            void main(){
                float r=length(st);
                float halo=lampMix*lampMix*(exp(-12.*r)+.144*exp(-4.4*r));
                gl_FragColor=vec4(1.,.54,.17,halo*(1.-smoothstep(.7,1.,r)));
            }`
    });
    const glows=new T.InstancedMesh(new T.PlaneGeometry(1.77,1.77),map,lights.length);
    lights.forEach((p,i)=>glows.setMatrixAt(i,new T.Matrix4().makeTranslation(...p)));
    w.scene.add(glows,bodies,wicks);
}

function illumination(w) {
    // The evening profile has a cobalt dome with a low belt of city light.
    // Hold the cobalt layer back until after the warm low sun has set.
    w.dome.fragmentShader=w.dome.fragmentShader.replace(
        'gl_FragColor = vec4(sky,1.);',`
        vec3 blue=mix(vec3(.006,.09,.349),vec3(.005,.039,.176),smoothstep(.055,.59,h));
        blue+=vec3(.065,.043,.014)*exp(-h*47.);
        vec3 morning=mix(vec3(1.21,.74,.39),vec3(.068,.304,.72),1.-exp(-h*4.6));
        vec2 layer=d.xz/(h+.14);
        float cloud=texture2D(noiseMap,layer*vec2(.24,.17)+time*.0007).g;
        cloud+=.37*texture2D(noiseMap,layer*.59).r;
        morning+=vec3(.5,.37,.26)*smoothstep(.61,1.05,cloud);
        sky=mix(sky,morning,.85*dawn);
        blue+=vec3(.002,.015,.024)*smoothstep(.58,1.04,cloud);
        gl_FragColor=vec4(mix(sky,blue,smoothstep(.16,1.,washMix)),1.);`);
    return [
        [[-.76,.51,.45],0xffd99b,.79,.84,1.01,0x102043,0x102450,'blue'],
        [[-.59,.38,.74],0xffe8ce,3.84,1.62,1.03,0xffe7ce,0x477cc0,'dawn'],
        [[-.26,.30,-.92],0xffa151,4.54,1.14,.96,0xf4a07b,0x69567f,'dusk']
    ];
}

export function build(w) {
    // The legacy precinct and city shaders expect full floodlighting at blue hour.
    w.night=w.washMix;
    const update=precinct(w);
    const terrain=garden(w);
    lanterns(w);
    plant(w);
    const level=surroundings(w);
    cityLights(w);
    const pond=w.mirror(new T.PlaneGeometry(52,72).rotateX(-Math.PI/2),-8,0,51,true,null,'hyotan');
    // Only transmit light from the bed when looking down nearby. The
    // low, long view of the pagoda retains the original mirror response.
    pond.material.transparent=true;
    // Still water holds the dawn silhouette. Wind breaks the reflections
    // into small glints by sunset, without moving the foot of the pagoda.
    pond.material.fragmentShader='uniform float dawn,duskMix;\n'+pond.material.fragmentShader.replace(
        'clamp(slope*vec2(1.2,2.7)+eddy*.61,-.81,.81)',
        'clamp(slope*vec2(1.52,3.12)+eddy*.74,-1.02,1.02)*(1.-.68*dawn)'
    ).replace('light,.38+.31*grazing','light,.32+.28*grazing+.17*dawn+.09*duskMix')
        .replace('gl_FragColor=vec4(water,1.);',`
            float clarity=.46*smoothstep(.09,.53,eye.y)*(1.-smoothstep(9.,22.,range));
            gl_FragColor=vec4(water,1.-clarity);`);
    return {
        views:[
            {eye:[.04,2.028,86],at:[-6.95,15.22,0],fov:53.68,portraitLift:12,portraitYaw:-.04},
            {eye:[2.94,1.35,65.68],at:[11.25,2.79,57.13],fov:38,fly:true,portraitLift:11},
            {eye:[-.79,23.98,15.91],at:[2.35,27.39,4.73],fov:28,fly:true,portraitLift:9,portraitYaw:-.064},
            {eye:[14.8,14.7,43.1],at:[-3.2,26.2,.2],fov:62,fly:true,portraitLift:17,portraitYaw:-.045}
        ],
        driftCount:136,warmLeaves:true,
        radius:208,ceiling:168,flightMargin:18,landingRadius:48,walkFov:54,
        flightSpeed:eye=>6.3+Math.min(29,eye.y*.36),shadow:[0,10,37,114],fog:.0033,
        ground:(x,z)=>level(x,z)??terrain.ground(x,z),
        walkable:terrain.walkable,
        light:illumination(w),
        onLight(wash) {w.scatterScale.value=1-.93*wash;},
        update(time,camera){
            update(camera);
            terrain.swim(time);
        }
    };
}
