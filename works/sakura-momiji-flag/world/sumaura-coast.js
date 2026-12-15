import * as T from 'three';
import { staticPatches } from './surfaces.js?v=89';

const {cos,sin,PI,max,min,abs,floor,SQRT1_2:k}=Math;
const {lerp}=T.MathUtils;

// All windows, bodies and roofs of a moving vehicle share one draw and pivot.
function assembly(w) {
    const parts=[],pivot=new T.Object3D(),tint=new T.Color();
    function box(c,x,y,z,l,h,d,pitch=0,yaw=0,roll=0) {
        pivot.position.set(x,y,z);
        pivot.scale.set(l,h,d);
        pivot.rotation.set(pitch,yaw,roll,'YXZ');
        pivot.updateMatrix();
        parts.push([pivot.matrix.clone(),c]);
    }
    function finish(cellSize) {
        const model=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
        parts.forEach(([m,c],i)=>{ model.setMatrixAt(i,m);model.setColorAt(i,tint.setHex(c)); });
        if (cellSize) staticPatches(w,model,cellSize);
        else w.scene.add(model);
        parts.length=0;
        return model;
    }
    return {box,finish};
}

export function railway(w,{box,block,point,us,bends}) {
    const iron=new T.MeshLambertMaterial({color:0x403c3b});
    const ties=w.mat('wood',0x725d51);
    // A catenary wire is just 38 mm across. Let its coverage (and the
    // sleepers') settle into the ballast before it becomes a row of dots.
    for(const material of [iron,ties]) {
        material.transparent=true;
        material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
                diffuseColor.a*=1.-smoothstep(34.,164.,length(vViewPosition));
                if(diffuseColor.a<.002) discard;
                #include <opaque_fragment>
            `);
        };
    }
    const line=-101;
    // Sweep a single raised cross section along the same vertices as the
    // beach. The carriageway, ballast and rails all bend into town together.
    const profile=[[-111.18,3.89],[-111,4.86],[-103.6,4.86],[-103.25,4.975]];
    for(const c of [line-.693,line+.693])profile.push(
        [c-.064,4.975],[c-.043,5.222],[c+.043,5.222],[c+.064,4.975]);
    profile.push([-98.75,4.975],[-98.53,3.89]);
    const roadway=new T.PlaneGeometry(1,1,us.length-1,profile.length-1);
    const {position,uv}=roadway.attributes;
    let length=0;
    for(let i=0;i<us.length;i++) {
        if(i)length+=Math.hypot(us[i]-us[i-1],bends[i]-bends[i-1]);
        profile.forEach(([v,y],j)=>{
            const n=i+j*us.length;
            position.setXYZ(n,...point(us[i],bends[i]+v,y));
            uv.setXY(n,length,v);
        });
    }
    roadway.computeVertexNormals();
    const road=new T.MeshLambertMaterial({map:w.texture('stone',1,1,true)});
    road.onBeforeCompile=shader=>{
        // Fold the rail heads into the same continuous bed as the distant
        // tracks. Otherwise even a filtered map flashes on the narrow bevel.
        shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
            #include <beginnormal_vertex>
            float aerial=smoothstep(48.,185.,distance(cameraPosition,position));
            objectNormal=mix(objectNormal,vec3(0.,1.,0.),aerial);
        `).replace('#include <begin_vertex>',`
            #include <begin_vertex>
            transformed.y-=aerial*max(0.,position.y-4.975);
        `);
        // Filter the dash length as well as its width. Blend to a mean
        // reflectance once multiple stripes fall inside a pixel.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv;
            vec2 footprint=max(fwidth(p),vec2(.003));
            float gap=abs(p.y+107.33);
            float h=min(.16,.1*footprint.x);
            float dash=1.-smoothstep(.32-h,.32+h,abs(fract(p.x*.2)-.5));
            dash=mix(dash,.64,smoothstep(.78,2.2,footprint.x));
            float line=1.-smoothstep(.04,.09+footprint.y,abs(gap-3.42));
            float median=1.-smoothstep(.04,.09+footprint.y,gap);
            float paint=max(line,median*dash)*.13/(.13+footprint.y);
            float aerial=smoothstep(45.,186.,length(vViewPosition));
            vec3 surface=texture2D(map,p*.347).rgb;
            vec3 rock=vec3(.13,.134,.14)*(.69+surface);
            float heads=1.-smoothstep(.04,.08+footprint.y,abs(abs(p.y+101.)-.693));
            vec3 ballast=rock*vec3(.78,.71,.63)*(.72+.42*surface);
            ballast=mix(ballast,vec3(.038,.035,.031),heads*.16/(.16+footprint.y));
            vec3 tar=mix(rock,vec3(.72,.71,.66),paint*(1.-.31*aerial));
            float shoulder=1.-smoothstep(-110.87,-109.21,p.y);
            tar=mix(tar,vec3(.224,.21,.18),shoulder*(.57+.43*aerial));
            float boundary=clamp(footprint.y,.08,1.32);
            diffuseColor.rgb*=mix(tar,ballast,smoothstep(-103.4-boundary,-103.4+boundary,p.y));
        `);
    };
    w.mesh(roadway,road,false,true);
    function offset(u) {
        let lo=0,hi=us.length-1;
        while(hi-lo>1) {
            const i=(lo+hi)>>1;
            if(us[i]>u)hi=i;else lo=i;
        }
        return lerp(bends[lo],bends[hi],(u-us[lo])/(us[hi]-us[lo]));
    }
    // Reserve the train's full swept length, including the front and rear
    // bogies beyond the two reversing marks.
    block(-46,line,326,3.12,4.59,9.61);
    for(let u=-366;u<390;u+=.84)box(ties,u,line+offset(u),5.006,.185,2.19,.11);
    for(let u=-409;u<=543;u+=17) {
        const v=line+offset(u);
        box(iron,u,v+1.87,7.22,.138,.15,5.1);
        box(iron,u,v+.82,9.56,.115,2.66,.12);
        if(abs(u)<210) {
            block(u,v+1.87,.138,.15,4.67,9.77);
            block(u,v+.82,.115,2.66,9.5,9.62);
        }
        if(u<543)for(const y of [9.19,9.51])
            w.beam(iron,point(u,v,y),point(u+17,line+offset(u+17),y),.019);
    }
    for(const v of [-98,-103.13]) {
        block(-20,v,346,.09,4.87,5.72);
        for(let u=-302;u<=346;u+=3) {
            const d=v+offset(u);
            box(iron,u,d,5.12,.12,.12,1.09);
            if(u<346)w.beam(iron,point(u,d,5.58),point(u+3,v+offset(u+3),5.58),.054,.054,5);
        }
    }

    const train=assembly(w);
    for(let n=-1;n<=1;n++) {
        const x=n*13.1;
        const body=(c,u,y,v,l,h,d)=>train.box(c,u+x,y,v,l,h,d);
        body(0x314354,0,.45,0,11.94,.55,2.31);
        for(const x of [-4.4,-3.55,3.55,4.4])body(0x26292f,x,.28,0,.6,.56,1.62);
        body(0xe9ece5,0,2.07,0,12.72,2.65,2.61);
        body(0x8d9495,0,3.46,0,12.22,.13,2.36);
        for(const x of [-3,3])body(0xa5a9a9,x,3.61,0,2.28,.28,1.65);
        for(const s of [-1,1]) {
            body(0xac3526,0,1.34,s*1.318,12.72,.27,.036);
            body(0xf79144,0,1.12,s*1.318,12.72,.09,.036);
            for(let j=-4;j<=4;j++) {
                const door=abs(j)===3;
                body(door?0x627279:0x243b4b,j*1.31,door?2:2.47,s*1.319,1.19,door?2.34:1.01,.046);
            }
            body(0x263742,s*6.38,2.33,0,.063,1.36,2.51);
            body(0xa93228,s*6.38,1.23,0,.064,.57,2.51);
            for(const z of [-.88,.88])body(0xffffc1,s*6.42,1.44,z,.05,.19,.26);
        }
    }
    const cars=train.finish();
    cars.name='train';
    cars.rotation.y=PI/4;
    return time=>cars.position.set(...point(-46+142*sin(time*.069),line,5.222));
}

function haulRopes(w,path,yaw) {
    const radius=.028, sides=12;
    const points=Array.from({length:57},(_,i)=>new T.Vector3(...path(lerp(-71,63,i/56))));
    const tube=new T.TubeGeometry(new T.CatmullRomCurve3(points),56,radius,sides);
    const axes=new Float32Array(tube.attributes.position.count*3);
    tube.tangents.forEach((axis,i)=>{
        for(let j=0;j<=sides;j++)axis.toArray(axes,3*(i*(sides+1)+j));
    });
    tube.setAttribute('ropeAxis',new T.BufferAttribute(axes,3));
    const wire=new T.MeshLambertMaterial({color:0x292b2d,transparent:true,depthWrite:false});
    const viewport=new T.Vector4(),pixel={value:0};
    // The reflection has its own cropped projection and viewport. Measure
    // pixel size per pass, including when the adaptive resolution changes.
    wire.onBeforeRender=renderer=>{pixel.value=2/renderer.getCurrentViewport(viewport).w;};
    wire.onBeforeCompile=shader=>{
        shader.uniforms.ropePixel=pixel;
        const common=`varying float acrossRope; const float ropeRadius=${radius};\n`;
        shader.vertexShader=common+'uniform float ropePixel; attribute vec3 ropeAxis;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                vec3 center=(modelViewMatrix*vec4(position-normal*ropeRadius,1.)).xyz;
                vec3 lateral=cross(center,mat3(modelViewMatrix)*ropeAxis);
                lateral/=max(1e-6,length(lateral));
                float margin=1.2*max(0.,-center.z)*ropePixel/projectionMatrix[1][1];
                transformed+=normal*margin;
                acrossRope=dot(lateral,mat3(modelViewMatrix)*normal)*(ropeRadius+margin);
            `);
        // Only expand the raster footprint. Integrating between the two
        // true edges preserves the energy of a fraction-of-a-pixel cable.
        shader.fragmentShader=common+shader.fragmentShader.replace('#include <opaque_fragment>',`
            float span=max(1e-6,length(vec2(dFdx(acrossRope),dFdy(acrossRope))))*.88;
            diffuseColor.a*=smoothstep(-span,span,acrossRope+ropeRadius)
                           -smoothstep(-span,span,acrossRope-ropeRadius);
            #include <opaque_fragment>
        `);
    };
    for(const side of [-.53,.53]) {
        const rope=w.mesh(tube,wire);
        rope.position.set(side*sin(yaw),0,side*cos(yaw));
        rope.renderOrder=1;
    }
}

export function ropeway(w,{sample}) {
    const steel=new T.MeshLambertMaterial({color:0x292b2d});
    const concrete=w.mat('stone',0xc2bfbd);
    // Both ropes have the same normal offset as the cabin's running shoes.
    // Keep a constant gradient across their full travel and round the two
    // approaches beyond it. The hangers stay vertical while the shoes climb.
    const yaw=-Math.atan(.43), slope=Math.atan(.48*cos(yaw));
    const path=(x,offset=0)=>[x+offset*sin(yaw),
        52.39+.48*(x-14)+.00019*max(0,abs(x-14)-21)**2,-62+.43*(x-14)+offset*cos(yaw)];
    haulRopes(w,path,yaw);
    for(const sign of [-1,1]) {
        let prev;
        for(let n=0;n<=56;n++) {
            const p=path(lerp(-71,63,n/56),sign*.53);
            if(prev) {
                for(let i=0;i<12;i++) {
                    const u=(i+.5)/12, y=lerp(prev[1],p[1],u);
                    w.block(lerp(prev[0],p[0],u),lerp(prev[2],p[2],u),.25,.15,y-.08,y+.08);
                }
            }
            prev=p;
        }
    }
    for(const x of [-71,-47,63]) {
        const [,y,z]=path(x);
        const low=sample(k*(x-z),k*(x+z));
        for(const s of [-1,1]) {
            const a=z+s*1.26,h=w.soil(x,a);
            w.box(concrete,x,h,a,.94,1.2,.84);
            w.beam(steel,[x,h,a],[x,y+.11,z+s*.72],.26,.138);
            w.block(x,a,.49,.56,h-.22,y+.15);
            w.beam(steel,[x,low+.66,a],[x,y-.31,z-s*.72],.073);
        }
        w.box(steel,x,y-.08,z,.45,.19,3.39);
        if(x!==-47) {
            const post=w.mat('wood',0x705444);
            const tile=w.mat('tile',0x49505a,3,2);
            w.box(post,x,y-5.23,z,6.7,.49,5.19);
            w.box(tile,x,y+.73,z,7.68,.39,6.27);
            for(const dx of [-2.9,2.9])for(const dz of [-2.08,2.08]) {
                const base=w.soil(x+dx,z+dz)-.75;
                w.box(steel,x+dx,(base+y+.73)*.5,z+dz,.24,y+.73-base,.24);
            }
            w.block(x,z,6.78,5.4,y-5.54,y+.87);
        }
    }
    const {box,finish}=assembly(w);
    const enamel=0x15191b,glaze=0x304863,steelGrey=0xa69c8c;
    box(enamel,0,-3.32,0,3.89,1.91,2.16);
    box(0x292626,0,-4.29,0,3.57,.162,1.97);
    box(enamel,0,-2.31,0,3.98,.13,2.31);
    for(const s of [-1,1]) {
        box(steelGrey,0,-3.67,s*1.094,3.9,.056,.065);
        for(let j=-2;j<=2;j++) {
            box(j%2?0x3e5669:glaze,j*.742,-2.99,s*1.088,.651,.99,.071);
            box(0x758593,j*.742,-2.62,s*1.13,.604,.058,.019);
        }
        for(const z of [-.46,.46])box(glaze,s*1.955,-2.98,z,.074,.99,.81);
        box(steelGrey,s*1.965,-3.67,0,.063,.054,2.11);
        for(const z of [-.69,.69])box(0xffeed3,s*1.967,-3.91,z,.074,.111,.18);
        box(enamel,s*.36,-1.21,0,.097,2.26,.091,0,0,s*.24);
        box(enamel,0,-.097/cos(slope),s*.53,2.01,.138,.15,0,0,slope);
        box(enamel,0,-.19,s*.27,.12,.13,.61);
        box(enamel,s*.55,-2.13,0,.39,.27,.41);
    }
    const cabin=finish();
    cabin.name='cabin';
    cabin.rotation.y=yaw;
    const probe=new T.Vector3();
    function update(time,camera) {
        const x=14+15*sin(.085*time);
        cabin.position.set(...path(x));
        avoid(camera.position,true);
    }
    function avoid(eye,resolve) {
        const dx=eye.x-cabin.position.x, dz=eye.z-cabin.position.z;
        const height=eye.y-cabin.position.y;
        if(!cabin.position.y || height<= -4.62+1e-7)return false;
        const along=dx*cos(yaw)-dz*sin(yaw), side=dx*sin(yaw)+dz*cos(yaw);
        const top=max(.67,along*Math.tan(slope)+.31);
        if(height>=top-1e-7)return false;
        const reach=1.38*(1-T.MathUtils.smoothstep(abs(along),2.24,4.1));
        const overlap=reach-abs(side);
        if(overlap<1e-7)return false;
        if(!resolve)return true;
        // A slow ascent or descent under a hovering camera should nudge
        // vertically by one frame's travel, never sideways by a cabin width.
        if(top-height<overlap)eye.y=cabin.position.y+top;
        else if(height+4.62<overlap)eye.y=cabin.position.y-4.62;
        else {
            const delta=(Math.sign(side)||1)*overlap;
            eye.x+=sin(yaw)*delta;
            eye.z+=cos(yaw)*delta;
        }
    }
    update.occupied=(x,y,z)=>avoid(probe.set(x,y,z),false);
    return update;
}

function waterfront(w,{point,sample,us,bends}) {
    const {box,finish}=assembly(w),r=w.rng;
    const walls=[0xecdac2,0xb7ac93,0xfff8ea,0xc8c4ba,0x8d9ca6,0xa89089,0xd4c2a7];
    const roof=[0x343941,0x495863,0xa77664,0x515863,0x777572,0x62514b,0xc5c8c6];
    const crowns=[],green=[0x596937,0x3a4736,0x57623d,0x6c8652];
    const choose=a=>a[floor(r()*a.length)];
    const strips=us.map((_,j)=>j).sort((a,b)=>us[a]>0&&us[b]<0?-1:us[a]<0&&us[b]>0?1:a-b);
    for(const j of strips) {
        if(!j || us[j]>1725 || us[j]<-1270 || us[j]>-250 && us[j]<207)continue;
        const u=(us[j-1]+us[j])*.5;
        const d=(bends[j-1]+bends[j])*.5;
        for(let i=0;i<(u<0?23:48);i++) {
            if(r()<.21)continue;
            const s=u+6.1*(r()-.5),v=d-90+i*6.73+r()*3.9;
            const [x,y,z]=point(s,v,sample(s,v));
            // Dark evergreen pockets separate the hillside neighbourhoods.
            if(r()<.138+.087*sin(u*.12+v*.048)) {
                const size=2.7+2.3*r();
                box(0x534437,x,y+.48,z,.47,size,.47);
                crowns.push({x,y:y+size*.51,z,size});
                continue;
            }
            const high=r()<.048 && i<24;
            const h=high?8+12*r():2.6+4.3*r(),l=3.8+3.44*r(),b=3.7+3*r(),a=PI/4+sin(u*.22)*.56;
            const base=choose(walls);
            box(base,x,y+h/2-1.94,z,l,h+3.88,b,0,a);
            const colour=choose(roof);
            if(!high && r()<.68) {
                for(const e of [-1,1]) {
                    const d=e*b*.25;
                    box(colour,x+sin(a)*d,y+h+.11,z+cos(a)*d,l+.76,.34,b*.61,e*.385,a);
                }
                box(colour,x,y+h+.12*b,z,l+.75,.34,.44,0,a);
            } else box(colour,x,y+h,z,l+.32,.29,b+.33,0,a);
            for(let level=1.58;level<h-.61;level+=2.51) {
                box(0x34404c,x,y+level,z,l*.72,.79,b+.13,0,a);
                if(high)box(0x3b4047,x,y+level,z,l+.13,1.06,b*.78,0,a);
            }
            if(high)box(0xe1dedc,x,y+h+.74,z,l*.6,1.32,b*.67,0,a);
        }
        if(j%8===0) {
            const [x,,z]=point(u,d-131,1);
            box(0x6c6e73,x,.16,z,3.7,2.25,41,0,PI/4);
        }
    }
    finish(240);
    const canopy=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial(),crowns.length);
    const tree=new T.Object3D();
    crowns.forEach(({x,y,z,size},i)=>{
        tree.position.set(x,y,z);tree.rotation.y=2*PI*r();
        tree.scale.set(size,.89*size,size*1.04);tree.updateMatrix();
        canopy.setMatrixAt(i,tree.matrix);canopy.setColorAt(i,new T.Color(choose(green)));
    });
    w.scene.add(canopy);
}

function awaji(w) {
    const n=181,rows=24,geo=new T.PlaneGeometry(1,1,n-1,rows);
    const pos=geo.attributes.position;
    const {box,finish}=assembly(w);
    for(let j=0;j<=rows;j++)for(let i=0;i<n;i++) {
        const f=i/(n-1),t=j/rows;
        const x=-3560+3354*f+sin(t*8)*36;
        const z=-2375+816*t+124*sin(f*14)+43*sin(61*f)+8*sin(f*219)-275*f;
        const h=(49+11*sin(8.5*f)+18*cos(25*f)+4*sin(128*f))*(1-f**10);
        const y=h*sin(t*PI)**1.4*(.96+.23*w.rng())-6;
        pos.setXYZ(j*n+i,x,y,z);
        if(j===rows-2 && w.rng()>.26) {
            box(0xadb4ba,x,y+1,z,11,14*w.rng()+3,8);
            box(0x6c7786,x+5,y+4,z,8,10,7);
        }
    }
    geo.computeVertexNormals();
    w.mesh(geo,new T.MeshLambertMaterial({color:0x425b62}),false,false);
    const z=-1870,steel=new T.MeshLambertMaterial({color:0xe2edf0,emissive:0x949a9f});
    box(0x818f9a,8,14,z,592,2.2,6);
    for(const x of [-157,46]) {
        for(const s of [-1,1])box(0xffffff,x,20.1,z+s*3,4.1,43,2.7);
        box(0x626d74,x,.89,z,6,5,13);
        w.beam(steel,[x,.42,z],[x,41.6,z],1.89,1.59,6);
        for(const y of [10,17,27,36])box(0xe8eeee,x,y,z,3,1.31,6.2);
    }
    for(const [a,b] of [[-288,-157],[-157,46],[46,304]]) {
        let prev;
        for(let i=0;i<=32;i++) {
            const t=i/32,x=lerp(a,b,t);
            const y=15+24*(a===-288?t:b===304?1-t:2*t-1)**2;
            const q=[x,y,z];
            if(prev)w.beam(steel,prev,q,.65,.65,5);
            if(i%2===0 && y>16)box(0xc4d1df,x,(y+15)*.5,z,.34,y-15,.34);
            prev=q;
        }
    }
    finish();
}

function vessels(w) {
    const boats=[];
    for(const [x,z,speed,size] of [[-100,-299,2.37,.45],[-94,-493,-4.26,.79],
        [-322,-616,3.6,.91],[-642,-1275,-2.2,2.17],[88,-1330,-1.36,1.59]]) {
        const {box,finish}=assembly(w);
        box(0x393f4c,0,.24,0,13.1,.94,3.32);
        box(0xf1ede1,0,.91,0,13.8,.48,3.32);
        box(0xd8d9d7,-1,1.41,0,7.78,.67,2.72);
        box(0x435561,-1,2,0,7.46,.69,2.59);
        box(0xfffdf1,-1,2.47,0,8,.26,3);
        box(0xeb9449,-2,3,0,.91,1.21,1.27);
        box(0x374554,.6,3.51,0,.083,2.28,.085);
        const boat=finish();
        boat.name='ferry';
        boat.scale.setScalar(size);
        boats.push(time=>{
            // Follow the tangent through both turns, clear of the cape even
            // when the long axis of the hull points straight at the shore.
            const phase=time*speed/82;
            boat.position.set(x+82*sin(phase),.033*sin(time*2),z+33*(cos(phase)-1));
            boat.rotation.set(0,Math.atan2(33*speed*sin(phase),82*speed*cos(phase)),.021*sin(time*2+x),'YXZ');
        });
    }
    return t=>boats.forEach(animate=>animate(t));
}

export function strait(w,land) {
    waterfront(w,land);
    awaji(w);
    w.dome.fragmentShader=`
        uniform vec3 zenith,horizon,sunDir,sunColor;
        uniform sampler2D noiseMap;
        uniform float time;
        varying vec3 ray;
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y),mu=clamp(dot(sunDir,d),0.,1.);
            vec3 sky=mix(horizon*.87,zenith*1.14,1.-exp(-h*11.4));
            vec2 st=d.xz/(h+.08)*.268+time*vec2(.00073,-.00034);
            float layer=.69*texture2D(noiseMap,st).r+.21*texture2D(noiseMap,2.43*st).r+.1*texture2D(noiseMap,5.1*st).g;
            float cloud=smoothstep(.58,.78,layer)*smoothstep(.006,.02,h)*(1.-smoothstep(.025,.078,h));
            sky=mix(sky,sunColor*.89+zenith*.47,cloud);
            sky+=sunColor*(.32*pow(mu,9.)+.73*pow(mu,103.)+3.9*smoothstep(.9998,.99997,mu));
            gl_FragColor=vec4(sky,1.);
        }`;
    const sea=w.mirror(new T.PlaneGeometry(9200,9200).rotateX(-PI/2),0,0,0,true,null,'sea');
    // Keep the engine's projected reflection, capillary waves and specular
    // lobe, deepening the offshore colour and extending its horizon to Awaji.
    sea.material.fragmentShader=sea.material.fragmentShader
        .replace('vec3(.012,.053,.063)+.071*zenith+.051*horizon','vec3(.001,.122,.191)+.19*zenith')
        .replace('.31+.45*grazing','.21+.085*grazing')
        .replace('.26*offshore','.71*offshore')
        .replace('2.2*pow(sun,2260.)','mix(2.2,.38,offshore)*pow(sun,mix(2260.,390.,offshore))')
        .replace('water = mix(water,horizon,smoothstep(1050.,2380.,range));',`
            vec3 haze=(.87*horizon/vec3(.72,.78,.93)-vec3(.51,.58,.68)*.163)/.837;
            water=mix(water,haze,smoothstep(1040.,3130.,range));`)
        .replace('+.14*wind.x','+.34*wind.x+.21*eddy.y');
    return vessels(w);
}
