import * as T from 'three';
import { flowerBeds } from './tulips.js?v=89';
import { tateyama } from './tateyama.js?v=89';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';
import { gardens } from './cherry-avenue.js?v=89';

const { sin, cos, abs, min, max, PI, floor } = Math;
const { lerp, smoothstep } = T.MathUtils;
const field = .84, river = .718, crest = 2.88, bridgeX = -56;
const cameraX = -63.77, cameraZ = 43.18, deck = 2.27;

// The valley turns beyond both ends of the levee. All cross-sections include
// the toe, waterline and crown so there are no intersecting terrain sheets.
const bend = x => smoothstep(abs(x),74,310)*(37*sin(.016*x)+13*cos(.033*x));
const profile = [
    [-1620,field],[-48,field],[-26,field],[-22,1.54],[-19,crest],[-18,crest],[-15,crest],
    [-13,crest],[-12,2.78],[-10,1.91],[-8.4,.98],[-7.4,.93],[-6.5,.63],[-5.8,-.44],
    [-4,-1.16],[2,-1.16],[4.9,-.63],[6,.26],[7,.65],[8.5,field],[11,field],[42,field],
    [46,field],[78,field],[1620,field]
];
function soil(x,z) {
    const v=z-bend(x);
    for(let i=1;i<profile.length;i++) {
        const [end,y]=profile[i];
        if(v<=end) {
            const [start,h]=profile[i-1];
            return lerp(h,y,(v-start)/(end-start));
        }
    }
    return field;
}

function valley(w) {
    const n=240, xs=Array.from({length:n+1},(_,i)=>{
        const u=i-n/2;
        return u*2+Math.sign(u)*1380*(max(0,abs(u)-90)/30)**2;
    });
    const surface=new T.PlaneGeometry(1,1,n,profile.length-1);
    const {position,uv}=surface.attributes;
    let k=0;
    for(const [v,y] of profile) for(const x of xs) {
        position.setXYZ(k,x,y,v+bend(x));
        uv.setXY(k++,x,v);
    }
    surface.computeVertexNormals();
    const turf=new T.MeshLambertMaterial({map:w.texture('moss',1,1,true)});
    const textures={earth:{value:w.texture('soil',1,1,true)},stone:{value:w.texture('stone',1,1,true)},
        grain:w.sky.noiseMap};
    turf.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,textures);
        shader.fragmentShader='uniform sampler2D earth, stone, grain;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec2 p=vMapUv;
                float x=p.x, z=p.y;
                vec2 drift=texture2D(grain,p*.028).rg-.5;
                float n=texture2D(grain,p*.16+drift*.21).r;
                vec3 a=texture2D(map,p*.39+drift*.48).rgb;
                vec3 b=texture2D(map,p.yx*.1-drift*.17).rgb;
                vec3 dirt=texture2D(earth,p*.24+drift*.074).rgb;
                vec3 grass=(a*.57+b*.43)*vec3(.238,.328,.069)*(.9+.8*drift.x+.46*n);
                vec3 farm=grass;
                // Wet paddies, last year's stubble and narrow earthen divisions.
                vec2 lot=p/vec2(43.,25.);
                lot.x+=.35*sin(floor(lot.y)*45.);
                vec2 edge=.5-abs(fract(lot)-.5);
                float crop=texture2D(grain,floor(lot)*.137).g;
                vec3 stubble=mix(vec3(.114,.162,.053),vec3(.48,.346,.145),smoothstep(.28,.74,crop));
                float furrow=smoothstep(.003,.032,min(edge.x,edge.y)+.017*drift.y);
                // Subtle pools of retained moisture break up repeating plots.
                float wet=smoothstep(.35,.74,.41*crop+.59*texture2D(grain,p*.006+.053*drift).g);
                vec3 blades=mix(b,a,.39)*(.82+.29*n);
                farm=mix(dirt*.57,stubble*(.33+blades)*mix(vec3(1.),vec3(.59,.76,.93),wet),furrow);
                float lots=smoothstep(0.,13.,max(max(z-46.,-z-24.),abs(x+10.)-113.));
                float bank=smoothstep(-10.8,-9.7,z+drift.y)*(1.-smoothstep(-7.25,-6.8,z));
                vec3 rock=texture2D(stone,p*vec2(.43,.67)+drift*.11).rgb;
                vec2 block=vec2(x*1.12,z*2.95);
                // Measure before staggering the rows. A half-brick offset is
                // not part of the pixel footprint at a mortar joint.
                float footprint=length(fwidth(block));
                block.x+=.5*mod(floor(block.y),2.);
                vec2 joint=.5-abs(fract(block)-.5);
                float blur=.5*footprint;
                float seam=min(joint.x,joint.y)+.09*(n-.52);
                float stoneEdge=smoothstep(-blur,.075+blur,seam);
                stoneEdge=mix(stoneEdge,.86,smoothstep(.05,.36,footprint));
                float patina=mix(texture2D(grain,floor(block)*.071).x,.5,smoothstep(.22,.87,footprint));
                rock*=vec3(.39,.34,.29)*(.21+.84*stoneEdge)*(.36+patina*1.28);
                grass=mix(grass,rock,bank*(.65+n*.35));
                grass=mix(grass,farm,lots);
                float lane=abs(z+16.62)-1.21;
                float fieldPath=min(min(abs(z-44.)-1.46,abs(z-20.6)-.68),
                    min(abs(x+56.)-1.18,min(abs(x-6.),abs(x-58.))-.75));
                if(z>8. && z<46. && x>-122. && x<106.) {
                    lane=min(fieldPath,abs(z-9.6)-.84);
                    if(lane>.4 && z>10. && z<42.)
                        grass*=vec3(.58,.71,.74)*(.53+.31*n);
                }
                float trail=1.-smoothstep(-.15,.265,lane+.43*drift.x+.28*(n-.5));
                diffuseColor.rgb*=mix(grass,dirt*vec3(.97,.78,.59),trail);
            `);
    };
    w.mesh(surface,turf,false,true);
    const stream=new T.PlaneGeometry(1,1,n,1);
    for(let i=0;i<=n;i++) for(let j=0;j<2;j++)
        stream.attributes.position.setXYZ(i+j*(n+1),xs[i],0,bend(xs[i])+j*16-7.5);
    const water=w.mirror(stream,0,river,0,true,null,'funakawa');
    water.material.defines.SHORE=1;
    water.material.fragmentShader=water.material.fragmentShader
        .replace('vec2(.009,-.021)','vec2(-.052,.006)')
        .replace('vec3(.004,.014,.009),light,.36+.4*grazing','vec3(.032,.113,.116),light,.39+.33*grazing')
        .replace('water *= 1.+.095*chop+.13*l;',`
            water *= 1.+.34*chop+.4*l;
            water += vec3(.41,.54,.61)*smoothstep(.24,.48,l+.51*r)*grazing;
            water=mix(water,horizon,smoothstep(240.,1040.,range));`);
}

// A low footbridge climbs gently to the avenue. Navigation samples the actual
// planks and stair treads, including the landings at both ends.
function walks(w) {
    const wood=w.mat('wood',0xa07857,1,.24), dark=w.mat('wood',0x644434,.32,1);
    const pier=w.mat('stone',0x93887d), cap=new T.MeshLambertMaterial({color:0x41403d});
    const span=25, width=2.82, step=.32, rise=(deck-field)/9;
    const bridgeTop=z=>lerp(crest+.06,field+.07,(z+13)/span)+.64*sin(PI*(z+13)/span);
    const ground=(x,z)=>{
        if(abs(x-bridgeX)<width*.5 && z>=-13 && z<=12) return bridgeTop(z);
        if(abs(z-44)<=2.5 && abs(x+65)<=3) return deck;
        if(abs(z-44)<1.08 && x>-62 && x<-62+9*step)
            return deck-(1+floor((x+62)/step))*rise;
        return max(soil(x,z),river);
    };
    const walkable=(x,z)=>abs(x-bridgeX)<width*.5 || soil(x,z)>river+.06;
    function post(x,y,z) {
        w.box(dark,x,y+.30,z,.117,1.03,.117);
        w.box(cap,x,y+.83,z,.15,.061,.15);
    }
    function fence(x,z,dx,dz,n,y) {
        for(let i=0;i<=n;i++) post(x+dx*i/n,y,z+dz*i/n);
        for(const [h,s] of [[.31,.052],[.56,.047],[.78,.101]])
            w.box(wood,x+dx/2,y+h,z+dz/2,abs(dx)+s,s,abs(dz)+s);
        w.block(x+dx/2,z+dz/2,abs(dx)+.12,abs(dz)+.12,y-.24,y+1.05);
    }
    // The deck is open at the stairs. Prevent stepping through its skirts.
    for(let i=0;i<30;i++) w.box(wood,-67.9+i*.2,deck-.078,44,.193,.156,5);
    for(const z of [41.55,46.45]) {
        fence(-67.95,z,5.9,0,5,deck);
        for(let i=0;i<5;i++) w.box(dark,-67.84+1.42*i,1.51,z,.17,1.55,.18);
        w.box(dark,-65,deck-.21,z,6,.18,.18);
        w.beam(dark,[-67.83,.87,z],[-65,deck-.19,z],.066);
        w.beam(dark,[-65,deck-.19,z],[-62.17,.87,z],.066);
    }
    fence(-67.95,41.55,0,4.9,4,deck);
    fence(-62.05,41.55,0,1.39,1,deck);
    fence(-62.05,45.06,0,1.39,1,deck);
    for(let i=0;i<9;i++)
        w.box(wood,-62+(i+.5)*step,deck-rise*(i+1)-.09,44,step,.18,2.16);
    const theta=Math.atan((bridgeTop(12)-bridgeTop(-13))/span);
    for(const s of [-1,1]) {
        const x=bridgeX+s*1.33, z=44+s*1.035;
        w.beam(dark,[-62,deck-.19,z],[-59.23,field-.07,z],.1);
        w.beam(wood,[-62,deck+.78,z],[-59.27,field+.78,z],.054);
        post(-59.27,field,z);
        w.block(-60.6,z,2.78,.12,field,deck+.98);
        for(let i=0;i<=16;i++) {
            const za=-13+span*i/16,zb=za+span/16;
            const ya=bridgeTop(za),yb=bridgeTop(zb);
            post(x,ya,za);
            if(i%4===0) w.box(pier,x,(ya-1.6)/2,za,.31,ya+1.39,.47);
            if(i===16) break;
            w.block(x,(za+zb)/2,.126,zb-za,min(ya,yb)-.27,max(ya,yb)+1.04);
            for(const [h,r] of [[.78,.069],[.48,.042],[.23,.043],[-.18,.14]])
                w.beam(dark,[x,ya+h,za],[x,yb+h,zb],r,r,8);
        }
    }
    for(let i=0;i<125;i++) {
        const z=-12.9+i*.2;
        w.box(wood,bridgeX,bridgeTop(z)-.08,z,width,.16,.195,
            -theta-.64*PI/span*cos(PI*(z+13)/span));
    }
    return {ground,walkable};
}

// Scatter farmsteads along the field divisions. Low gables, dark openings,
// lean-tos and shelter belts break up the plain on the far side of the river.
function hamlets(w) {
    const r=w.rng;
    const walls=[0xc8bda0,0xa4a6a5,0xe1dbce,0x8e7a6e].map(color=>new T.MeshLambertMaterial({color}));
    const roofs=[0x484b54,0x5f636b,0x40545a,0x77665c,0x679996].map(color=>new T.MeshLambertMaterial({color}));
    const dark=new T.MeshLambertMaterial({color:0x27343d});
    for(let i=0;i<61;i++) {
        const a=i*2.39996, d=316+305*r();
        const cx=d*sin(a),cz=d*cos(a);
        if(abs(cz)<64) continue;
        for(let j=-2;j<=2;j++) {
            const x=cx+j*16,z=cz+r()*11;
            if(abs(z-bend(x))<33) continue;
            const m=walls[floor(r()*4)],roof=roofs[floor(5*r())];
            const h=2.45+2.38*r(), len=5+r()*5, y=field+h;
            w.box(m,x,y-h*.5,z,len,h,6);
            w.box(roof,x,y,z,len,1.18,4.8);
            for(const s of [-1,1]) {
                w.box(roof,x,y+.78,z+s*1.79,len+1.3,.28,4.08,s*.44);
                w.box(dark,x,y-1.13,z+s*3.05,len*.71,.93,.15);
                w.box(roof,x,y-1.92,z+s*3.45,len*.93,.17,1.25,s*.16);
            }
            w.block(x,z,len+1.3,8,field,y+1.84);
            if(r()<.53) w.tree('cedar',x+6.9,field,z-4,5+6*r(),0x485341,0);
        }
    }
}

// Field lanes continue behind the view deck. Glazed roofs are bent around a
// shared set of ribs, with full-height end walls and a door on each gable.
function marketGarden(w) {
    const tin=w.mat('stone',0x858683);
    const glass=new T.MeshLambertMaterial({color:0xb6c9c4});
    const frame=new T.MeshLambertMaterial({color:0xece4c8});
    const cable=new T.MeshLambertMaterial({color:0x4d5048});
    const gate=w.mat('wood',0x4f5958,2,1);
    for(const [cx,cz,count] of [[-111,101,3],[45,114,2],[63,-135,3]]) {
        for(let i=0;i<count;i++) {
            const x=cx+7*i,z=cz+5*sin(i*3.7);
            const shell=new T.CylinderGeometry(2.61,2.61,19,16,1,false,-PI*.5,PI);
            shell.rotateX(-PI*.5);
            const house=w.mesh(shell,glass);
            house.position.set(x,field+.49,z);
            w.block(x,z,5.32,19.5,field,field+3.14);
            w.box(tin,x,field+.23,z,5.2,.52,19);
            for(const side of [-1,1]) {
                w.box(gate,x,field+1.13,z+9.52*side,1.93,2.26,.068);
                w.box(frame,x,field+1.13,z+9.57*side,.063,2.26,.075);
                w.box(frame,x+side*2.61,field+.55,z,.075,.098,19);
            }
            for(let j=0;j<=10;j++) for(let k=0;k<12;k++) {
                const arch=a=>[x+2.62*cos(a),field+.49+2.62*sin(a),z-9.5+j*1.9];
                w.beam(frame,arch(k*PI/12),arch((k+1)*PI/12),.044,.044,5);
            }
        }
        for(let i=0;i<12;i++) {
            const x=cx-12+i*3.9,z=cz+19+1.73*sin(i*1.87);
            w.tree('cedar',x,soil(x,z),z,5.3+3.1*(.5+.5*cos(i*1.4)),0x475a32,0);
        }
    }
    for(const z of [75,-76]) {
        for(let x=-164;x<=164;x+=41) {
            w.beam(tin,[x,field-.11,z],[x,7.97,z],.128,.095);
            w.box(cable,x,7.58,z,.12,.106,2.71);
            w.block(x,z,.28,.28,field,8);
            for(const side of [-1,1]) {
                const line=z+side*1.12;
                w.box(frame,x,7.73,line,.124,.31,.12);
                if(x===164) continue;
                const wire=t=>[x+t*41,7.81-2.49*t*(1-t),line];
                for(let j=0;j<8;j++) w.beam(cable,wire(j/8),wire((j+1)/8),.018,.018,4);
            }
        }
    }
}

// Old riverside cherries fork near the root and trail out over the revetment.
// Branches on the land side stay high enough to leave the footpath open.
function weeping(w) {
    const r=w.rng, wood=new MeshData(), buds=new MeshData();
    const bark=agedBark(w), V=T.Vector3;
    const petals=new T.MeshBasicMaterial({map:w.foliageAtlas,alphaTest:.41,vertexColors:true,side:T.DoubleSide});
    petals.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{light:w.sunColor,time:w.clock});
        shader.vertexShader='uniform vec3 light; uniform float time;\n'+shader.vertexShader
            .replace('#include <begin_vertex>',`
                vec3 transformed=position;
                transformed.x+=.025*fract(uv.y*2.)*sin(position.x+.41*position.z+1.24*time);
                vColor.rgb*=vec3(.23,.24,.29)+.77*light;
                vColor.rgb*=.72+.25*abs(dot(normal,normalize(cameraPosition-position)));
            `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 tex=texture2D(map,vMapUv,-.85);
            vec3 petal=tex.rgb/max(.02,tex.a);
            diffuseColor*=vec4(petal*petal*vec3(.94,1.03,1.08),tex.a);
        `);
    };
    function spray(base,axis,len,roll,shade) {
        const side=new V(axis.z,0,-axis.x).normalize().applyAxisAngle(axis,roll);
        const face=new V().crossVectors(side,axis);
        const index=buds.positions.length/3;
        const tile=r()<.21?0:1;
        for(let j=0;j<=2;j++) for(let i=0;i<=1;i++) {
            const q=base.clone().addScaledVector(axis,len*j*.5).addScaledVector(side,(i-.5)*len);
            if(j===1) q.y+=len*.126;
            const light=shade*(.59+j*.24);
            buds.vertex(q,face,(tile+.005+i*.99)*.5,.504+j*.246,light,light*.944,light*.93);
            if(i && j) {
                const k=index+2*j+1;
                buds.indices.push(k-3,k-2,k-1,k-1,k-2,k);
            }
        }
    }
    function grow(x,y,z,h) {
        if(abs(x-bridgeX)<5.7) return;
        wood.ground=y;
        const fork=new V(x+.12,y+1.74,z+.32);
        roundedLimb(wood,[new V(x,y-.12,z),new V(x,y+.86,z+.09),fork],[.21,.168,.12],7);
        for(let k=0;k<5;k++) {
            const a=k*.77+r()*.37;
            const wide=k>0 && k<4,reach=wide?4.23+r()*1.24:3.83+r();
            const knuckle=new V(x+reach*.63*cos(a),y+h*(.27+r()*.31),z+reach*.54*sin(a));
            const tip=new V(x+reach*cos(a),y+(wide?.22:1.64)+r()*1.74,z+reach*sin(a));
            const shoulder=fork.clone().lerp(knuckle,.36);
            shoulder.y+=r()*.47;
            const elbow=knuckle.clone().lerp(tip,.6);
            elbow.y+=.41;
            roundedLimb(wood,[fork,shoulder,knuckle,elbow,tip],[.091,.084,.051,.028,.005],5);
            for(let j=0;j<11;j++) {
                const start=j<4?shoulder.clone().lerp(knuckle,j*.24):knuckle.clone().lerp(tip,(j-4)/7);
                if(j>=4) start.y+=.36*sin((j-4)*PI/7);
                const dir=a+(j%2?-1:1)*(.5+r()*.94);
                const end=new V(start.x+cos(dir),start.y+r()*1.48-.73,start.z+sin(dir));
                end.y=max(y+.68,end.y);
                limb(wood,[start,end],[.021,.004],4);
                for(let i=0;i<5;i++) {
                    const elevation=r()*1.6-.89;
                    const axis=new V(cos(dir+2.4*i),elevation,sin(dir+2.4*i)).normalize();
                    const from=start.clone().lerp(end,r());
                    spray(from,axis,.83+r()*1.03,PI*r(),.7+.68*r());
                }
            }
        }
    }
    return {grow,finish(){
        w.mesh(wood.geometry(),bark);
        w.mesh(buds.geometry(),petals,true,false).renderOrder=1;
    }};
}

function cherryBank(w) {
    w.soil=soil;
    const r=w.rng, hedge=gardens(w), boughs=weeping(w);
    for(let i=-23;i<=12;i++) {
        const x=i*7.08+.62+r()*.61+(i<=-8?-3.24:0);
        const z=-13.56+bend(x)+r()*.48;
        const h=(9.11+r()*1.22)*(1-.28*smoothstep(x,62,101));
        w.tree('cherry',x,soil(x,z),z,h,0xfff0ed,abs(x)<100?1:0);
        boughs.grow(x,soil(x,z),z,h);
        if(i>=-17 && i<=9) {
            const u=x+3.9,v=-19.45+bend(u)-r()*.54;
            w.tree('cherry',u,soil(u,v),v,h*(.71+.22*r()),0xffebed,1);
        }
    }
    boughs.finish();
    for(let i=0;i<520;i++) {
        const x=r()*294-154;
        const z=bend(x)+(i%2===0?-11.7+r()*1.59:7.79+r()*.81);
        if(abs(x-bridgeX)<1.83) continue;
        const y=soil(x,z);
        if(i%5===0) hedge.shrub(x,y,z,.29+.29*r());
        else hedge.patch(x,y,z,.27+.32*r());
    }
    hedge.finish();
    for(let i=0;i<39;i++) {
        const a=i*2.4, d=95+100*r(),x=sin(a)*d,z=cos(a)*d;
        if(abs(z-bend(x))<54 || (z<0 && x>0) || (z>0 && z<58)) continue;
        for(let j=0;j<6;j++) {
            const u=x+r()*15,v=z+r()*13;
            const h=4+r()*8;
            if(abs(abs(v)-75)<5 || (abs(u+104)<19 && abs(v-101)<24)
                || (abs(u-49)<19 && abs(v-114)<24) || (abs(u-70)<19 && abs(v+135)<24)) continue;
            w.tree('cedar',u,soil(u,v),v,h,0x545d34,0);
        }
    }
}

export function build(w) {
    valley(w);
    const routes=walks(w);
    cherryBank(w);
    hamlets(w);
    marketGarden(w);
    tateyama(w);
    const updateBeds=flowerBeds(w,field);
    w.scatterScale.value=.36;
    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        float cloud=texture2D(noiseMap,domain*vec2(.63,.73)+time*.0006).r;
        sky=mix(horizon,zenith,1.-exp(-h*4.3))+
            sunColor*(.19*pow(mu,6.)+.75*pow(mu,68.)+5.*pow(mu,1100.));
        sky+=vec3(.51,.48,.45)*smoothstep(.29,.76,cloud*.61+wisps*.39)*smoothstep(.0,.11,h);
        gl_FragColor=vec4(sky,1.);`);
    return {
        ...routes, radius:175, ceiling:135, flightMargin:17, landingRadius:22,
        fog:.0018, shadow:[-24,2,4,179], walkFov:54,
        views:[
            {eye:[cameraX,deck+1.58,cameraZ],at:[cameraX+sin(.88)*100,4.95,cameraZ-cos(.88)*100],
                fov:26,portraitLift:6,portraitYaw:.067},
            {eye:[bridgeX,field+1.58,25.6],at:[bridgeX,1.69,15.5],fov:57},
            {eye:[-69,crest+1.58,-16.6],at:[-51,4.1,-15.96],fov:66},
            {eye:[-79,54,82],at:[-12,20,-16],fov:56,fly:true}
        ],
        light:[
            [[-.49,.84,.39],0xfff0df,3.04,1.46,1.01,0xc2d1e4,0x789ac9],
            [[.31,1,-.33],0xfff9ef,3.56,1.39,.98,0xb8d6e7,0x3b85c5],
            [[.54,.28,-.9],0xffae60,3.57,1.06,.93,0xf6bea2,0x856685]
        ],
        update(t,camera) { updateBeds(camera); }
    };
}
