import * as T from 'three';
import { precinct } from './toji-halls.js?v=89';
import { minami } from './kyoto-basin.js?v=89';
import { fern } from './groundcover.js?v=89';
import { groundTiles } from './surfaces.js?v=89';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';
import { canopy } from './lakeside-maples.js?v=89';

const { abs, sin, cos, PI, exp, hypot, min, max, floor } = Math;
const { smoothstep } = T.MathUtils;
const grade = .54;
const bell = n => exp(-n*n);

// The pond, stone revetment, flood line and walking contour share the same
// pinched ellipse. The short eastern channel encloses a maple island.
const center = z => 1.4 + 2.6*sin(z*.131+.85) + .71*sin(z*.43);
const width = z => 21.5 + 2.12*sin(z*.24+1.51) + .61*cos(z*.63) - 14.3*bell((z-12)/7.8);
const stream = z => -17.8+.64*sin(.42*(z-11));
const channel = (x,z) => (hypot((x-stream(z))/4.9,(z-11)/16.1)-1)*4.9;
function shore(x,z) {
    const w=width(z), u=(x-center(z))/w, v=(z-10)/30;
    return min(channel(x,z),(hypot(u,v)-1)*(w+(30-w)*min(1,v*v)));
}
function bank(a,r=0) {
    const z=10+(30+r)*sin(a);
    return [center(z)+(width(z)+r)*cos(a),z];
}
function soil(x,z) {
    const d=shore(x,z);
    const garden=grade-1.36*(1-smoothstep(d,-1.55,1.06));
    // The surrounding street grid meets the temple on a single level.
    const moss=.095*sin(x*.54+z*.18)*cos(z*.71)+.041*sin(x*.93-z*.54);
    return garden+moss*smoothstep(d,4.6,10)*(1-smoothstep(abs(z-12),32,42))*
        (1-smoothstep(abs(x),20,29))*smoothstep(abs(x-5),2,9);
}

// A fixed-width gravel walk follows the outer bank, independent of how
// sharply the waterline turns at the neck of the gourd and the island.
const walk=new T.CatmullRomCurve3([
    [0,45],[-13,39],[-24,30],[-27,20],[-27,11],[-26,-5],[-19,-15],[-9,-23],[5,-24],
    [15,-18],[24,-8],[29,1],[21,8],[18.9,14],[22,21],[20,33],[11,41]
].map(([x,z])=>new T.Vector3(x,0,z)),true);
const trail=walk.getSpacedPoints(156);
function distanceToWalk(x,z) {
    if(abs(x)>38 || abs(z-10)>44) return 12;
    let d=144;
    for(let i=1;i<trail.length;i++) {
        const u=x-trail[i].x,v=z-trail[i].z;
        if(u*u+v*v>d+6) continue;
        const a=trail[i-1].x-trail[i].x,b=trail[i-1].z-trail[i].z;
        const t=max(0,min(1,(u*a+v*b)/(a*a+b*b)));
        d=min(d,(u-a*t)**2+(v-b*t)**2);
    }
    return Math.sqrt(d);
}
function paths(x,z) {
    const strip=(a,b,dx,dz)=>max(abs(x-a)-dx,abs(z-b)-dz);
    const loop=distanceToWalk(x,z)-1.6;
    const bridge=strip(-19,11,9,1.43), trellis=strip(15.5,13.3,5.7,1.43);
    const tower=min(strip(5,-31,2.51,8),strip(13,-54,26,19));
    const axis=min(strip(51,1,4.82,99),strip(54,-3,27.4,70),strip(51,75,25,14));
    const side=min(strip(36,57,96,2.91),strip(-41,-10,19,2.06),strip(78,-11.1,55,2.06),strip(25,-67,26,2.63));
    const courts=min(strip(121,13,2.54,92),strip(121,71,21,19),strip(121,-37,19,14),
        strip(-28,68,1.92,17),strip(-28,79,13,10),strip(0,51,1.81,7));
    const patrol=abs(max(abs(x-51),abs(z-12))-104)-1.34;
    return min(loop,bridge,trellis,tower,axis,side,courts,patrol);
}
function earth(w,lights) {
    const axis=[];
    for (const [lo,hi,n] of [[-99,-40,44],[-40,45,180],[45,163,85]])
        for(let i=0;i<n;i++) axis.push(lo+(hi-lo)*i/n);
    axis.push(163);
    const geometry=new T.PlaneGeometry(1,1,axis.length-1,axis.length-1);
    const {position,uv}=geometry.attributes;
    const masks=[];
    for(let i=0;i<position.count;i++) {
        const x=axis[i%axis.length], z=axis[floor(i/axis.length)];
        position.setXYZ(i,x,soil(x,z),z);
        uv.setXY(i,x*.32,z*.32);
        // Bake contact shade on the mesh. The larger tree crowns and roof
        // shadows still follow the live sun across the three lighting presets.
        const apron=(a,b,u,v)=>max(abs(x-a)-u,abs(z-b)-v);
        const edge=min(abs(apron(51,12,108,108)),apron(51,-41,17,11.8),apron(51,12,18.25,11.23),
            apron(51,73,13.8,7.87),apron(121,75,11.7,6.67),apron(120,-37,11.9,6.8),
            apron(120,41,8.4,4.79),apron(-28,79,7.2,4.1),hypot(x-7,z+55)-8,hypot(x+15,z-49)-1.2);
        // Project each actual garden lantern onto the ground once. Outside
        // a nine-metre throw the grass receives only sky and moonlight.
        let pool=0;
        for(const [u,h,v] of lights) {
            const d2=(x-u)**2+(z-v)**2;
            if(d2<81) pool+=((1-d2/81)**2)*h*h/(d2+h*h);
        }
        masks.push(paths(x,z),shore(x,z),.46+.54*smoothstep(edge,-.35,2.91),pool);
    }
    geometry.setAttribute('garden',new T.Float32BufferAttribute(masks,4));
    geometry.computeVertexNormals();
    const turf=new T.MeshLambertMaterial({map:w.texture('moss',1,1,true)});
    const stone=w.texture('stone',1,1,true), loam=w.texture('soil',1,1,true);
    turf.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{granite:{value:stone},loam:{value:loam},noiseMap:w.sky.noiseMap,night:w.night});
        shader.vertexShader='attribute vec4 garden; varying vec4 mask;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n mask=garden;');
        shader.fragmentShader=`
            uniform sampler2D granite,loam,noiseMap;
            uniform float night;
            varying vec4 mask;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv;
            // Break up the small source tiles at both walking and aerial
            // scales. Two independent rotations keep the sand and grass
            // from aligning in long parallel rows along the approach.
            vec2 q=mat2(.631,.776,-.776,.631)*p;
            vec2 grain=vec2(texture2D(noiseMap,.033*p).g,texture2D(noiseMap,.049*q+.7).g)-.5;
            vec2 scatter=vec2(texture2D(noiseMap,.214*q).g,texture2D(noiseMap,.342*p).r)-.5;
            vec2 turfUV=q+.61*grain+.2*scatter;
            vec2 detail=mat2(.304,-.953,.953,.304)*p+.8*grain+.12*scatter;
            float soilMix=smoothstep(-.22,.26,grain.x-grain.y+.37*scatter.y);
            vec3 moss=mix(texture2D(map,turfUV*.61).rgb,texture2D(map,detail*1.32).rgb,soilMix);
            vec3 dust=texture2D(loam,turfUV*1.74).rgb;
            vec3 sand=texture2D(granite,detail*2.71).rgb;
            float grit=.52+.71*sand.g+.81*dust.r+.079*scatter.x;
            vec3 gravel=vec3(.496,.49,.458)*grit;
            // Mortared andesite with staggered courses inside the gravel rim.
            vec2 cell=p*vec2(3.32,5.26);
            cell.x+=floor(cell.y)*.5;
            vec2 seam=abs(fract(cell)-.5);
            float joint=smoothstep(.46,.495,max(seam.x,seam.y));
            float tone=fract(sin(dot(floor(cell),vec2(5.3,7.74)))*127.24);
            float approach=1.-smoothstep(1.85,2.08,abs(p.x/.32-51.));
            float paving=max(approach,1.-smoothstep(4.6,6.8,mask.y));
            float fade=1.-smoothstep(.04,.43,length(fwidth(p*4.)));
            vec3 slab=vec3(.36,.354,.34)*(sand.r+(.31+.33*tone)*fade+.45*(1.-fade))*(1.-.62*joint*fade);
            gravel=mix(gravel,slab,paving);
            vec3 lawn=mix(moss*vec3(.43,.59,.32),dust*.63,.23+.32*grain.x);
            lawn=mix(lawn,vec3(.106,.127,.059),.19+.29*soilMix);
            vec3 albedo=mix(gravel,lawn,smoothstep(-.23,.18,mask.x+.28*grain.y+.18*dust.g));
            albedo*=.24+.76*smoothstep(-.24,.84,mask.y);
            albedo*=clamp(.86+.64*grain.x+.4*grain.y,.49,1.37)*mask.z;
            diffuseColor.rgb*=albedo;
        `).replace('#include <opaque_fragment>',`
            vec2 p0=vMapUv/.32;
            vec2 axis=abs(p0-vec2(51.,-14.5));
            float court=exp(-.052*length(p0-vec2(7.,-55.)))+.75*exp(-.041*length(vec2(axis.x,axis.y-26.5)));
            outgoingLight*=mix(1.,.33,night);
            vec2 cherry=p0-vec2(-15.,49.);
            float uplight=exp(-.16*abs(length(cherry)-3.9))*(.6+.4*cos(cherry.x*.81+cherry.y*.4));
            outgoingLight+=night*diffuseColor.rgb*vec3(1.,.56,.17)*(mask.w+.61*court+.84*uplight);
            #include <opaque_fragment>
        `);
    };
    groundTiles(w,geometry,turf,70);
    w.mirror(new T.PlaneGeometry(61,65).rotateX(-PI/2),1,0,10,true,null,'hyotan');
}

// Low arched crossing with fitted slabs. Each rise is sampled from the
// same curve that the walking controller uses to place the visitor's feet.
const span=7.64;
const bridgeHeight=x=>grade+.062+.68*max(0,1-(x/span)**2);
function bridge(w) {
    const {mat,box,beam,block}=w;
    const curb=w.bankStone(0xa09d90);
    const granite=w.bankStone(0xbab3a5,1,2);
    const wood=mat('wood',0x8b6045,1.6,1);
    const metal=mat('stone',0x61543e);
    const z=11, x=stream(z);
    const n=28, dx=2*span/n;
    for(let i=0;i<n;i++){
        const u=-span+i*dx;
        const h=bridgeHeight(u+dx/2);
        const slab=w.bridgeSpan(x+u,bridgeHeight(u),x+u+dx,bridgeHeight(u+dx));
        slab(i%4 ? granite:curb,-.135,z,.27,3.16);
        for(const side of [-1,1]) {
            slab(curb,-.344,z+side*1.34,.38,.45);
            slab(curb,.025,z+side*1.51,.14,.24);
        }
        block(x+u+dx/2,z,dx,3.26,h-.54,h);
    }
    for(const side of [-1,1]) {
        const v=z+side*1.46;
        for(let i=0;i<=8;i++) {
            const t=span*(i/4-1), a=x+t, h=bridgeHeight(t);
            const big=i%4===0, size=big?.182:.113;
            box(wood,a,h+.43,v,size,.94,size);
            box(metal,a,h+.91,v,size+.022,.095,size+.022);
            if(big) {
                beam(metal,[a,h+.91,v],[a,h+1.12,v],.113,.018,12);
                box(curb,a, h/2-.59,v,.6,h+1.14,.59);
            }
            if(i===8) break;
            const next=t+span/4;
            const rail=w.bridgeSpan(a,h,x+next,bridgeHeight(next));
            for(const dy of [.34,.78])
                rail(wood,dy,v,dy===.78?.125:.075,.134);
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
    for(const x of [11.55,17.15]) {
        for(const z of [10.7,16]) {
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
        w.box(rail,x,grade+4.24,13.35,.23,.24,6.69);
    }
    for(const z of [10.7,16]) {
        for(const h of [3.84,4.41]) w.box(rail,14.35,grade+h,z,6.87,.176,.16);
    }
    for(let i=0;i<=16;i++) {
        const x=11.15+.4*i;
        w.box(rail,x,grade+4.55,13.35,.094,.119,6.52);
        for(let j=0;j<9;j++) {
            const a=[x,grade+4.58,10.28+j*.73];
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
    w.block(14.35,13.35,6.87,6.69,grade+3.69,grade+5.39);
}

function handrails(w) {
    const rail=w.mat('wood',0x916d46,2.1,.42);
    const post=w.mat('wood',0x614029,.41,1.3);
    const cap=w.mat('stone',0x726650);
    // Place short runs on the tight curves. Leave both the bridge approaches
    // and the central line of sight from the picture viewpoint unobstructed.
    const n=98;
    let last;
    for(let i=0;i<n;i++) {
        const t=i/n, p=walk.getPointAt(t), d=walk.getTangentAt(t);
        const x=p.x-1.47*d.z,z=p.z+1.47*d.x;
        if((z>30 && abs(x)<10) || abs(z-11)<3 || (z< -11 && x> -11 && x<16) ||
            (z>-17 && z<4 && x< -22) || z>22 && x< -15 || shore(x,z)<1.15) {
            last=null;
            continue;
        }
        const y=soil(x,z);
        w.box(post,x,y+.371,z,.13,.912,.13);
        w.box(cap,x,y+.845,z,.159,.073,.159);
        w.block(x,z,.15,.15,y-.13,y+.88);
        if(last) {
            for(const h of [.28,.734])
                w.beam(rail,[last.x,last.y+h,last.z],[x,y+h,z],h>.5?.063:.038);
            for(let j=0;j<6;j++) {
                const f=(j+.5)/6;
                w.block(last.x+(x-last.x)*f,last.z+(z-last.z)*f,abs(x-last.x)/6+.12,
                    abs(z-last.z)/6+.12,min(y,last.y),max(y,last.y)+.82);
            }
        }
        last={x,y,z};
    }
}

// A bank of rough volcanic stone, clipped azaleas and fern rosettes. Grow
// them on the landward side of the waterline, clear of the walk and bridge.
function banks(w) {
    const {rng,mat,box}=w;
    const stones=new T.IcosahedronGeometry(1,1);
    const boulders=new T.IcosahedronGeometry(1,6);
    const shrubs=new T.IcosahedronGeometry(1,2);
    const pivot=new T.Object3D(), tint=new T.Color(), v=new T.Vector3();
    for (const g of [stones,boulders,shrubs]) {
        const {position,normal}=g.attributes;
        for(let i=0;i<position.count;i++) {
            const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
            const k=g===boulders ? 1+.058*sin(5*x+5*z)+.016*sin(13*x-8*y+11*z)
                : 1+(g===stones?.14:.033)*sin(32*x+14*z-19*y);
            const skew=g===shrubs ? 0:y;
            position.setXYZ(i,x*k+.105*skew,y*k,z*k-.153*skew);
        }
        g.computeVertexNormals();
        for(let i=0;i<normal.count;i++) {
            v.fromBufferAttribute(normal,i).lerp(new T.Vector3().fromBufferAttribute(position,i).normalize(),.53).normalize();
            normal.setXYZ(i,v.x,v.y,v.z);
        }
    }
    function batch(geometry,material,n) {
        const m=new T.InstancedMesh(geometry,material,n);
        m.count=0;
        m.receiveShadow=m.castShadow=true;
        w.scene.add(m);
        return (x,y,z,s,h,d,color,angle=rng()*PI*2)=>{
            pivot.position.set(x,y,z);
            pivot.rotation.set(0,angle,0);
            pivot.scale.set(s,h,d);
            pivot.updateMatrix();
            m.setMatrixAt(m.count,pivot.matrix);
            m.setColorAt(m.count++,tint.setHex(color).multiplyScalar(.58+.51*rng()));
        };
    }
    const coat=w.bankStone(0xe6d8c8,2,2);
    coat.onBeforeCompile=shader=>{
        shader.uniforms.moss={value:w.texture('moss',1,1,true)};
        shader.fragmentShader='uniform sampler2D moss;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            vec3 stain=texture2D(moss,vMapUv*.74).rgb;
            vec3 n=normal*mat3(viewMatrix);
            float green=smoothstep(.64,.96,n.y+.43*stain.g);
            diffuseColor.rgb=mix(diffuseColor.rgb,stain*vec3(.29,.35,.22),.77*green);
            roughnessFactor=mix(.24,.89,green);
            vec3 world=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
            float glow=smoothstep(36.,39.,world.z)*max(0.,dot(n,normalize(vec3(-1.,.74,.2))));
            totalEmissiveRadiance+=night*diffuseColor.rgb*glow*vec3(1.15,.34,.084);`);
        shader.uniforms.night=w.night;
        shader.fragmentShader='uniform float night;\n'+shader.fragmentShader;
    };
    const rock=batch(stones,coat,1100);
    const topiary=mat('moss',0xc7dda6,2,2);
    topiary.onBeforeCompile=shader=>{
        shader.uniforms.night=w.night;
        shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 n=normal*mat3(viewMatrix);
            float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
            float tips=texture2D(map,2.41*vMapUv).r;
            float speckle=smoothstep(.13,.52,tips);
            float light=max(.0,n.y+.53*n.x);
            outgoingLight*=mix(1.,.21+.79*speckle,night);
            outgoingLight+=night*vec3(.29,.34,.052)*(.011+rim)*light*speckle;
            #include <opaque_fragment>`);
    };
    const bush=batch(shrubs,topiary,420);
    const {geo,material}=fern(w);
    const frond=batch(geo,material,1000);
    const flame=new T.MeshBasicMaterial({color:0xffd88b});
    const lights=[];
    function lantern(x,z,s) {
        const y=soil(x,z);
        w.lantern(x,y,z,s);
        box(flame,x,y+1.31*s,z,.3*s,.365*s,.3*s);
        lights.push([x,y+1.31*s,z]);
    }
    for(let i=0;i<365+106;i++) {
        const branch=i>=365;
        const a=2*PI*(branch ? (i-365)/106 : i/365);
        const [x,z]=branch ? [stream(11+16.1*sin(a))+5.38*cos(a),11+16.1*sin(a)] : bank(a,.36+rng()*.34);
        if(shore(x,z)<.07 || abs(z-11)<1.95 && x<-9.3) continue;
        const size=(.29+.43*rng()+.35*rng()**5)*(z>38 ? (abs(x)<1.65?.12:.74) : 1);
        rock(x,.073,z,size,.32+size*(.34+rng()*.47),size*.98,0x969288);
        w.block(x,z,1.79*size,1.79*size,-.35,.397+size*.71);
        rock(x+.38*rng(),.049,z+.42,size*.53,.32,size*.43,0x888576);
        if(i%3 || branch) continue;
        const [u,v]=bank(a,1.52);
        if(shore(u,v)<1 || abs(v-11)<2.1 || abs(u)<4.6 && v>31 || paths(u,v)<.26) continue;
        if(i%27===0) {
            lantern(u,v,.76+rng()*.35);
            continue;
        }
        const y=soil(u,v);
        if(i%5<2) {
            const h=.42+.81*rng();
            w.block(u,v,1.09,1.09,y-.13,y+.18+h*.62);
            for(let k=0;k<6;k++) {
                const l=.32+.41*rng();
                bush(u+.43*sin(k*2.4),y+.21,v+.4*cos(k*2.4),l,l*h,.92*l,0x9fb458);
            }
        } else for(let j=0;j<7;j++) {
            const h=.38+.42*rng();
            frond(u,y-.072,v,h,h,h,0xabba87,j*2.4);
        }
    }
    for(let i=0;i<20;i++) {
        const [x,z]=bank(i*PI/10+.1,5.94);
        if(shore(x,z)>1.35 && abs(z-11)>2.1 && paths(x,z)>.52 && !(x>19 && z<20)) lantern(x,z,.86+.28*rng());
    }
    for(const x of [1.7,8.3]) for(const z of [-27,-34,-41]) lantern(x,z,1.07);
    for(const x of [25,77]) for(let z=-72;z<=72;z+=12) {
        if(abs(z+12)<1 || z>=0&&z<=24 && x===25) continue;
        lantern(x,z,1.13);
    }
    for(const x of [42.5,59.5]) for(const z of [-86,-67,-17,-6,30,56,93]) lantern(x,z,1.36);
    for(const x of [-13,20]) for(const z of [-45,-68]) lantern(x,z,1.18);
    const nearStone=batch(boulders,coat,2);
    for (const [x,z,h,s] of [[-2.02,39.73,.76,.42],[-1.41,39.78,.79,.38]]) {
        nearStone(x,.03,z,s,h,s*.92,0x937969);
        w.block(x,z,s*1.8,s*1.8,0,h);
    }
    // Karikomi: the silhouettes of the old azaleas overlap, leaving gaps
    // at the steps, between the four vine posts and along the stone walk.
    for (const [x,z,r,h] of [
        [-4.48,13.48,1.36,1.37],[-6.15,15.13,1.07,.75],[-8.48,16.23,1.46,1.28],
        [-9.73,17.12,.86,.74],[-12.18,17.67,1.21,1.11],[-10.76,16.41,1.04,.82],
        [8.51,13.43,1.14,.92],[9.53,14.92,.78,.68],[10.33,15.14,.95,.97],
        [14.53,16.95,1.12,.86],[16.46,18.44,1.71,1.66],[18.53,19.65,.81,.67],
        [19.73,21,1.37,1.36],[18.36,25.17,1.23,1.12],
        ...Array.from({length:14},(_,i)=>bank(PI*1.5+.064*(i-6.5),1.54).concat(.69+.46*sin(i*4.5)**2,.86))
    ]) {
        const y=soil(x,z);
        bush(x,y+.28*h,z,r,.88*h,r*.81,0x6c995c);
        w.block(x,z,r*1.57,r*1.57,y-.11,y+1.11*h);
    }
    const housing=mat('stone',0x514a44),lamp=new T.MeshBasicMaterial({color:0xf6bf74});
    function spotlight(x,z,dx,dz) {
        const a=Math.atan2(dx-x,dz-z);
        box(housing,x,grade+.178,z,.57,.39,.24,-.81,a);
        box(lamp,x+.092*sin(a),grade+.272,z+.092*cos(a),.49,.311,.032,-.81,a);
        w.block(x,z,.52,.52,grade,grade+.43);
    }
    for(const x of [-3,-1,15,17]) for(const z of [-65,-45]) spotlight(x,z,7,-55);
    for(const x of [-19.5,-10.5]) spotlight(x,51.72,-15,49);
    for(const s of [-1,1]) spotlight(3.41*s,42.02,s*2.32,40.74);
    for(const [x,z] of [[-5,12.5],[-11,16.1],[9.1,12.8],[17,11.4],[-8.2,-19.9],[.6,-20.9],[7.1,-20.6],[12,-19.6]]) {
        spotlight(x,z,x+1,z-.88);
        lights.push([x,grade+.39,z]);
    }
    const map=new T.ShaderMaterial({
        uniforms:{night:w.night},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
        vertexShader:`
            varying vec2 st;
            void main(){
                st=2.*uv-1.;
                vec4 center=modelViewMatrix*instanceMatrix[3];
                gl_Position=projectionMatrix*(center+vec4(position.xy,0.,0.));
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform float night;
            void main(){
                float r=length(st);
                gl_FragColor=vec4(1.,.54,.17,night*(exp(-9.*r)+.16*exp(-3.*r))*(1.-smoothstep(.7,1.,r)));
            }`
    });
    const glows=new T.InstancedMesh(new T.PlaneGeometry(3.2,3.2),map,lights.length);
    lights.forEach((p,i)=>glows.setMatrixAt(i,new T.Matrix4().makeTranslation(...p)));
    w.scene.add(glows);
    return { lights, update(night) {
        flame.color.setHex(0xffc276).multiplyScalar(.46+4.64*night);
        lamp.color.setHex(0xffd591).multiplyScalar(.24+3.46*night);
    }};
}

function maples(w) {
    const {rng,tree}=w;
    const fall=[0xc42604,0xf05607,0xcb2005,0xad1b04,0xe69411,0xb94c08,0x53652b];
    const positions=[];
    function plant(x,z,h,c,fine=0) {
        if(positions.some(p=>hypot(p.x-x,p.z-z)<(p.h+h)*.167)) return;
        positions.push({x,z,h});
        tree(c===null?'cedar':'maple',x,soil(x,z)-.075,z,h,c??0x313d26,fine);
    }
    // A low, broken screen across the far bank conceals the platform but
    // leaves the lowest tiled pitch and the reflected eaves in the clear.
    for(const [x,z,h,c] of [
        [-7,-21,8.1,1],[-1.4,-21.8,5.73,4],[2.46,-21.6,5.1,5],[6.95,-21.5,4.9,4],
        [4.83,-20.97,4.81,4],[9.1,-20,5.61,1],[13.6,-19.6,7.9,2],[17,-16.4,9.4,4],[20,-14,10.8,6],
        [1.5,-26,5.74,1],[8.82,-25.88,5.57,5],
        [-7.34,12.82,7.6,1],[-10.9,14.55,7.34,4],[-9.96,6.42,8.7,0],[-12.63,18.07,7.84,0],
        [12.32,9.3,7.33,6],[14.97,7.78,9.5,6],[18.25,6.31,11.36,3],
        [16.39,9.61,3.52,6],[18.46,10.04,3.33,6],
        [23.26,3.87,8.39,0],[24.1,-2.68,10.76,6]
    ]) plant(x,z,h,fall[c],1);
    // Backlit specimen trees break up the outline of the garden wall.
    for(const [x,z,h,c] of [[-8,-23,12,4],[-3,-19,9,1],[12,-20,9,4],[16,-16,12,5],
        [-12,7,9,1],[-17,4,13,2],[21,1,10,3],
        [-17,14,10,3],[-22,19,12,1],[-12,38,8,2],[9,39,8,4]]) {
        if(soil(x,z)>.42 && paths(x,z)>.03) plant(x,z,h,fall[c],2);
    }
    for(let i=0;i<90;i++) {
        const angle=2*PI*i/90;
        const [x,z]=bank(angle,6.2+4.2*rng());
        if(shore(x,z)<2 || paths(x,z)<.64 || abs(z-11)<2.6 || (z>30 && abs(x)<8) ||
            (x>7 && z>3 && z<26) || (z<0 && abs(x-4)<5)) continue;
        const h=6.3+6*rng();
        // Keep vigorous self-seeded maples pruned along the pagoda approach.
        plant(x,z,z<0 && abs(x-4)<10 ? h*.52 : h,fall[floor(rng()*fall.length)],1);
    }
    // Group the trees by garden, leaving gaps between them for views of
    // the plaster walls, gates and dense low-rise streets beyond the precinct.
    for(const [cx,cz,sx,sz,n] of [
        [-39,19,8,29,21],[-25,-51,19,22,31],[0,-81,36,6,21],[94,-82,41,5,14],
        [12,76,16,12,21],[85,30,3,48,16],[129,90,16,8,14],[111,-4,13,12,12],
        [133,-49,9,12,9],[15,104,44,6,21],[-37,98,8,8,9],[109,30,5,6,7]
    ]) for(let i=0;i<n;i++) {
        const x=cx+sx*(2*rng()-1),z=cz+sz*(2*rng()-1);
        if(paths(x,z)<1.35 || shore(x,z)<7 || abs(x-51)<32 && abs(z+41)<37 ||
            x>90 && (abs(z-16)<5 || abs(z-104)<5 || abs(z+72)<5) ||
            abs(x+15)<10 && abs(z-49)<12 || abs(x-51)>99 || abs(z-12)>99) continue;
        const cedar=rng()<.34;
        const h=6.42+6.58*rng()+(cedar?2.8:0);
        plant(x,z,h,cedar?null:fall[floor(rng()*fall.length)],0);
    }
    for(const [x,z,h,c] of [[-3.6,-29,10.2,1],[-13,-27,11.8,3],[-22,-20,10.3,1],
        [11,-29,9.4,2],[17,-32,10.4,3],[20,-25,11,1],[-6,61,10,3],[4,65,9.5,0],
        [-41,49,8.3,1],[-47,65,9.8,4],[88,-78,8.1,1],[39,-78,9.3,0],[64,-76,9.5,3]]) {
        plant(x,z,h,fall[c],1);
    }
}

// Fuji-zakura in late autumn: a gnarled multi-leader trunk, heavy horizontal
// arms held by timber props, and curtains of fine leafless pendent shoots.
function weepingCherry(w,x,z) {
    const bark=new MeshData(),y=bark.ground=soil(x,z);
    const at=(u,h,v)=>new T.Vector3(x+u,y+h,z+v);
    const grow=(p,a,r,h)=>p.clone().add(new T.Vector3(cos(a)*r,h,sin(a)*r));
    const trunk=[at(0,-.44,0),at(0,.19,0),at(-.2,1.3,.19),at(.15,2.39,.21),
        at(.64,3.28,.43),at(.32,4.39,.86),at(-.29,5.76,.44),at(.16,7.1,.09)];
    roundedLimb(bark,trunk,[.97,.8,.58,.57,.48,.37,.21,.094],14);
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
        roundedLimb(bark,[p,knee,fork,elbow,tip],[.31-f*.21,.21-f*.12,.134-f*.09,.069,.023],9);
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

// Two real trees rooted behind the foreground rocks. Each of their serrated
// leaves has an attachment point and a different roll around its petiole.
function frame(w) {
    const bark=new MeshData(), leaves=[], pivot=new T.Object3D();
    const { Vector3,Color }=T;
    let seed=131;
    const rand=(a=0,b=1)=>a+(b-a)*(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const red=[0xff2205,0xec0a01,0xff3102,0x960302,0xd31102];
    const gold=[0xffbe04,0xffda1e,0xffb206,0xed9102,0xffcd11];
    function spray(start,end,palette,light) {
        const tip=end.clone().sub(start);
        const axis=tip.clone().normalize(), lateral=new Vector3(-axis.z,0,axis.x).normalize();
        const base=new Color(palette[floor(rand()*palette.length)]);
        const fork=start.clone().lerp(end,.52);
        fork.y+=rand(-.033,.028);
        limb(bark,[start,fork,end],[.004,.002,.0007],4);
        for(let j=1;j<=7;j++) for(const side of [-1,1]) {
            const t=j/7;
            const v=lateral.clone().applyAxisAngle(axis,j*1.38+rand(-.32,.32)).multiplyScalar(side);
            v.addScaledVector(axis,t+rand(0,.55));
            v.y-=rand(-.2,.53);
            if(t<.52) pivot.position.lerpVectors(start,fork,t/.52);
            else pivot.position.lerpVectors(fork,end,(t-.52)/.48);
            pivot.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,v.normalize());
            pivot.rotateY(rand(-PI,PI));
            pivot.scale.setScalar(rand(.065,.119));
            pivot.updateMatrix();
            const color=base.clone().multiplyScalar(light*rand(.37,1.62)*(.43+.83*t));
            color.g*=rand(.63,1.15);
            // Bake the two rake angles into the individual sprays. Warmth
            // peaks along each beam, with deep carmine on the outer forks.
            const {x,y,z}=pivot.position;
            const cone=bell((abs(x)-3.41+.36*y)/.92)*bell((z-41.48+.74*y)/1.22);
            const glow=cone*(.65+.35*sin(4.71*x+7.42*y-3.2*z));
            const beam=bell((y-.93)/.53)*bell((x+2.78)/.96);
            color.multiplyScalar(1+1.34*glow+1.6*beam);
            if(x<0 && palette===red) {
                color.g+=color.r*(.004+.067*glow+.028*beam);
                color.b+=color.r*.004*glow;
            }
            leaves.push([pivot.matrix.clone(),color]);
        }
    }
    function bough(root,tail,palette,tone) {
        const mid=root.clone().lerp(tail,.54);
        mid.y-=rand(.02,.27);
        mid.z+=rand(-.33,.31);
        const path=new T.CatmullRomCurve3([root,mid,tail]);
        const r=.016*root.distanceTo(tail);
        roundedLimb(bark,[root,mid,tail],[r,r*.63,.004],7);
        const light=rand(.56,1.42)*tone;
        for(let i=0;i<12;i++) {
            const t=.18+.79*i/11, k=floor(t*6);
            const a=path.getPoint(k/6).lerp(path.getPoint((k+1)/6),t*6-k);
            const b=a.clone().lerp(tail,rand(.12,.36));
            b.z+=(i%2?1:-1)*rand(.19,.69)*(1.43-t);
            b.y+=rand(-.32,.36)*(1.35-t);
            if(i===11) b.copy(tail);
            limb(bark,[a,b],[.01,.002],5);
            for(let j=0;j<6;j++) {
                const p=a.clone().lerp(b,(1+j)/6);
                const q=p.clone().addScaledVector(b.clone().sub(a),rand(.19,.37));
                q.add(new Vector3(rand(-.24,.21),rand(-.17,.21),rand(-.28,.23)));
                spray(p,q,palette,light*rand(.57,1.22));
            }
        }
    }
    for(const side of [-1,1]) {
        const x=4.29*side, z=41.48, y=bark.ground=soil(x,z);
        const trunk=[[4.32,y-.48,41.48],[4.29,y,41.48],[4.04,1.73,41.21],
            [3.83,2.31,40.51],[3.78,3.12,39.81],[3.49,4.13,39.17],
            [3.17,4.99,38.78],[2.87,5.57,38.69]].map(([u,h,v])=>new Vector3(side*u,h,v));
        roundedLimb(bark,trunk,[.39,.34,.23,.199,.167,.134,.081,.019],14);
        w.block(x,z,.67,.68,y-.21,1.71);
        for(let i=2;i<trunk.length;i++) {
            const p=trunk[i-1],q=trunk[i];
            w.block((p.x+q.x)/2,(p.z+q.z)/2,abs(p.x-q.x)+.39,abs(p.z-q.z)+.39,p.y,q.y);
        }
        for(let i=0;i<8;i++) {
            const a=i*PI/4;
            const toe=new Vector3(x+cos(a),0,z+sin(a));
            toe.y=soil(toe.x,toe.z)-.16;
            const mid=toe.clone().lerp(trunk[1],.51);
            mid.y=soil(mid.x,mid.z)+.05;
            roundedLimb(bark,[trunk[1].clone().lerp(trunk[2],.37),mid,toe],[.18,.103,.021],8);
        }
        const shoots=side<0 ? [
            [6,1.39,4.67,4.28],[6,1.55,4.43,4.19],[6,1.91,4.13,4.68],[5,1.26,4.03,4.49],
            [5,1.21,3.72,4.19],[5,.82,3.68,4.72],[5,1.21,3.57,4.51],[4,1.17,3.36,4.17],
            [5,1.46,3.33,4.97],[4,1.66,3.09,4.82],[4,1.39,3.14,4.62],[4,1.86,2.88,4.56],
            [4,1.17,2.8,4.88],[3,1.27,2.76,4.25],[4,1.63,2.71,4.88,1],[3,1.56,2.48,4.16,1],
            [3,2.43,2.61,4.8],[3,2.51,2.47,4.13],[3,2.21,2.02,4.43],[2,2.36,1.89,4.55],
            [2,1.98,1.65,4.67],[2,2.81,1.39,4.08],[2,2.18,1.28,4.47],[2,2.99,1.16,4.45]
        ] : [
            [6,.94,4.81,4.5],[6,1.39,4.61,4.38],[6,1.03,4.49,4.52],[6,1.04,4.23,4.31],
            [5,.84,4.14,4.19],[5,1.48,4.07,4.62],[5,1.78,3.89,4.54],[5,1.91,3.69,4.5],
            [5,1.87,3.5,4.86],[5,1.65,3.38,4.71],[4,1.67,3.24,4.59],[4,1.73,3.19,4.33],
            [4,1.89,3.09,4.46],[4,2.36,3.01,4.7],[4,2.98,2.94,4.57]
        ];
        for(const [i,u,h,d,amber] of shoots) {
            const bright=side>0||amber;
            const lift=side>0 ? .27-.31*bell((u-1.65)/.51) : -.46;
            const cutback=side<0 ? .43*smoothstep(2.89-h,0,1) : .31;
            bough(trunk[i],new Vector3(side*(u+cutback),h+lift,42.15-d*.79),bright?gold:red,bright?1.39:1.68);
        }
        for(let i=0;i<15;i++) {
            const tip=new Vector3(x+cos(i*2.4)*1.64,3.43+rand(0,2.78),z+sin(i*2.4)*1.88);
            bough(trunk[4+floor(rand(0,3))],tip,side>0?gold:red,.78);
        }
    }
    w.mesh(bark.geometry(),agedBark(w));
    canopy(w,leaves);
}

function illumination(w) {
    // The evening profile has a cobalt dome with a low belt of city light.
    // Use the same transition weight for the sky, lanterns and wooden eaves.
    w.dome.uniforms.night=w.night;
    w.dome.fragmentShader='uniform float night;\n'+w.dome.fragmentShader.replace(
        'gl_FragColor = vec4(sky,1.);',`
        vec3 blue=mix(vec3(.006,.09,.349),vec3(.005,.039,.176),smoothstep(.055,.59,h));
        blue+=vec3(.065,.043,.014)*exp(-h*47.);
        gl_FragColor=vec4(mix(sky,blue,night),1.);`);
    return [
        [[-.76,.51,.45],0xffd99b,.79,.43,1.01,0x102043,0x102450,'night'],
        [[.53,.85,-.19],0xffedda,3.16,1.45,.94,0xc7d7e4,0x5886c0],
        [[-.75,.31,-.54],0xffa159,3.41,1.12,.98,0xf6b886,0x826d8c]
    ];
}

export function build(w) {
    w.soil=soil;
    w.night={value:1};
    minami(w,grade);
    const crossing=bridge(w);
    trellis(w);
    handrails(w);
    const buildings=precinct(w,grade);
    const lamps=banks(w);
    earth(w,lamps.lights);
    maples(w);
    weepingCherry(w,-15,49);
    frame(w);
    function ground(x,z) {
        const deck=crossing(x,z);
        if(deck!==undefined) return deck;
        for(const b of buildings) {
            const y=b.ground(x,z);
            if(y!==undefined) return y;
        }
        return max(0,soil(x,z));
    }
    w.indoor=(x,y,z)=>buildings.some(b=>b.ground(x,z)!==undefined);
    return {
        views:[
            {eye:[0,grade+1.58,42.15],at:[6.6,0,-55],fov:64.2,portraitLift:8},
            {eye:[stream(11)-2,bridgeHeight(-2)+1.58,11],at:[.4,10,-36],fov:66},
            {eye:[3.05,grade+1.58,-43.5],at:[7,16,-55],fov:86},
            {eye:[-77,121,152],at:[40,3,5],fov:65,fly:true}
        ],
        radius:206,ceiling:188,landingRadius:34,flightMargin:18,walkFov:56,
        flightSpeed:eye=>8+min(27,eye.y*.47),shadow:[28,11,-6,209],fog:.00354,
        ground,walkable:(x,z)=>ground(x,z)>.14,
        light:illumination(w),
        onLight(night) {
            w.night.value=night;
            w.scatterScale.value=1-.93*night;
            lamps.update(night);
        }
    };
}
