import * as T from 'three';

// Circular segment through the two granite thresholds and the crown.
const center=6.45, half=5.3, rise=1.07, radius=(half*half+rise*rise)/(2*rise);
const crown=1.32+rise, railZ=1.046;
const deck=x=>crown-radius+Math.sqrt(radius*radius-Math.min(half,Math.abs(x-center))**2);

// Sweep the shared crowned handrail profile at constant arc-length intervals.
// The shear keeps the cut faces vertical where they enter the end posts.
function arch(w,width,height,camber,seed) {
    const tile=.79, angle=Math.asin(half/radius), count=w.ultra?96:48;
    const profile=w.profileRailGeo(1,width,height,{
        bevel:Math.min(.009,height*.1),segments:w.ultra?4:2,crown:camber,tile,seed
    });
    const {position:p,normal:n,uv}=profile.attributes, rim=[];
    for(let i=0;i<p.count;i++) if(p.getX(i)<0 && n.getX(i)===0) rim.push(i);
    const positions=[],normals=[],coords=[],indices=[];
    for(let j=0;j<=count;j++) {
        const a=angle*(2*j/count-1), x=center+radius*Math.sin(a), y=deck(x);
        rim.forEach((v,i)=>{
            const k=positions.length/3, prev=k-rim.length;
            positions.push(x,y+p.getY(v),p.getZ(v));
            const nx=n.getY(v)*Math.tan(a), inv=1/Math.hypot(1,nx);
            normals.push(nx*inv,n.getY(v)*inv,n.getZ(v)*inv);
            coords.push(uv.getX(v),uv.getY(v)+(a+angle)*radius/tile);
            if(j && i) indices.push(prev-1,prev,k-1,k-1,prev,k);
        });
    }
    for(const sign of [-1,1]) {
        const k=positions.length/3, x=center+sign*half;
        positions.push(x,deck(x),0);
        normals.push(sign,0,0);
        coords.push(.5,.5);
        rim.forEach((v,i)=>{
            positions.push(x,deck(x)+p.getY(v),p.getZ(v));
            normals.push(sign,0,0);
            coords.push(.5+sign*p.getY(v)/tile,.5+p.getZ(v)/tile);
            if(i) indices.push(k,k+i+(sign<0?1:0),k+i+(sign>0?1:0));
        });
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    geo.setIndex(indices);
    return w.trackGeometry(geo);
}

// Low lamps at the landings graze the outside of the arch. Recover world
// position from the current view so the falloff remains fixed in the mirror.
function illuminated(w,material,gain,lampTone) {
    material.onBeforeCompile=shader=>{
        shader.uniforms.bridgeWash=w.lampMix;
        shader.uniforms.bridgeGain={value:gain};
        shader.fragmentShader=lampTone+'uniform float bridgeWash, bridgeGain;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',`
            vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 face=normal*mat3(viewMatrix);
            float x=site.x-6.45;
            vec3 source=vec3(sign(x)*4.47,.82,sign(site.z)*2.53);
            vec3 ray=source-vec3(x,site.y,site.z);
            float cosine=max(.0,dot(face,normalize(ray)));
            float falloff=6.7/(1.94+dot(ray,ray));
            float bounce=.15+.26*max(0.,face.y)+.31*abs(face.z);
            vec3 light=vec3(1.,.76,.54)*falloff*(.24+1.05*cosine);
            light+=vec3(.91,.72,.72)*bounce;
            float crownLight=max(0.,.9*face.y+.36*abs(face.z));
            light+=vec3(.57,.54,.76)*crownLight*smoothstep(1.76,2.51,site.y);
            float spec=pow(max(0.,dot(face,normalize(ray+normalize(cameraPosition-site)*length(ray)))),22.);
            outgoingLight+=bridgeWash*vec3(1.,.71,.46)*spec*falloff*(.033+.36*metalnessFactor);
            float wet=smoothstep(.02,.42,site.y);
            outgoingLight+=lanternWash(bridgeWash*bridgeGain*diffuseColor.rgb*light);
            outgoingLight*=mix(.28,1.,wet);
            #include <opaque_fragment>`);
    };
    return material;
}

export function bridge(w,lampTone) {
    const illuminate=(material,gain)=>illuminated(w,material,gain,lampTone);
    const wood=(color,gain,roughness,bump)=>{
        const mat=w.mat('wood',color,1,1,'daigoji-bridge');
        mat.roughness=roughness;
        mat.normalScale.setScalar(bump);
        illuminate(mat,gain);
        return w.enhanceMicroDetail(mat,{tile:.53,normal:.09,contrast:.18,range:10});
    };
    const shu=wood(0xe7552e,1.46,.57,.55);
    const red=wood(0xbe3c25,.97,.66,.73);
    const cypress=wood(0xc38b60,.81,.82,.98);
    const skirt=wood(0xf2e2d7,.78,.74,.92);
    const chestnut=wood(0x873b26,.83,.87,1);
    const granite=illuminate(w.mat('stone',0x9c9892,1,1,'daigoji-bridge'),.53);
    const bronze=illuminate(new T.MeshStandardMaterial({
        color:0x524130,metalness:.64,roughness:.39,roughnessMap:w.texture('micro')
    }),.57);
    const brass=illuminate(new T.MeshStandardMaterial({
        color:0xc3934d,metalness:.58,roughness:.37,roughnessMap:w.texture('micro')
    }),.85);

    const batches=[], pose=new T.Object3D(), sides=[-1,1];
    function part(geometry,material) {
        const instances=[];
        batches.push({geometry,material,instances});
        return (x,y,z,angle=0,length=1,tone=1)=>{
            pose.position.set(x,y,z);
            pose.rotation.z=angle;
            pose.scale.x=length;
            pose.updateMatrix();
            instances.push([pose.matrix.clone(),tone]);
        };
    }
    const beam=(mat,x,y,z,bevel=.005,seed=0)=>part(
        w.chamferBoxGeo(x,y,z,{bevel,seed,segments:2,tile:.82}),mat
    );

    // Sheathed outer stringers, a pale end-grain strip, then three levels
    // of kōran. The gently rounded upper rail catches the cold sky light.
    part(arch(w,1.91,.208,0,0),chestnut)(0,-.213,0);
    const sections=[
        [chestnut,-.287,.231,.396,0,.633],
        [red,-.283,.216,.378,0,1.05],
        [shu,-.108,.241,.064,.002,1.05],
        [skirt,-.046,.025,.074,.002,1.165],
        [red,.111,.177,.133,.003,railZ],
        [shu,.464,.117,.107,.004,railZ],
        [red,.748,.104,.055,.002,railZ],
        [shu,.821,.168,.105,.014,railZ]
    ];
    sections.forEach(([mat,h,d,t,c,z],i)=>{
        const place=part(arch(w,d,t,c,i+1),mat);
        for(const side of sides) place(0,h,side*z);
    });

    const n=56, pitch=2*half/n;
    const boards=Array.from({length:w.ultra?7:3},(_,i)=>part(
        w.plankGeo(2.303,pitch-.004,.109,{tile:1.31,seed:i+9,segments:2}).rotateY(Math.PI/2),cypress
    ));
    const peg=part(w.trackGeometry(new T.CylinderGeometry(.008,.009,.009,10)),bronze);
    for(let i=0;i<n;i++) {
        const a=center-half+i*pitch,b=a+pitch,x=(a+b)/2,y=(deck(a)+deck(b))/2;
        const angle=Math.atan2(deck(b)-deck(a),pitch);
        // The exposed upper faces meet the arc, not the board centres.
        boards[i%boards.length](x+.0545*Math.sin(angle),y-.0545*Math.cos(angle),0,
            angle,1/Math.cos(angle),.92+.105*Math.sin(i*34.51));
        w.block(x,0,pitch,2.36,y-.49,y-.02);
        for(const side of sides) {
            peg(x,y-.003,.64*side,angle);
            w.block(x,railZ*side,pitch,.176,y-.48,y+.89);
        }
    }

    const post=beam(shu,.119,.756,.14,.008);
    const saddle=beam(red,.157,.065,.162);
    const joint=beam(red,.082,.069,.157,.003);
    const upright=beam(shu,.211,1.236,.211,.012);
    const shoe=beam(bronze,.233,.152,.233);
    const collar=beam(brass,.236,.014,.236,.002);
    const finial=part(w.giboshiGeo(1.17,w.ultra?40:20),bronze);
    const pin=part(w.trackGeometry(new T.CylinderGeometry(.015,.015,.017,16).rotateX(Math.PI/2)),brass);
    const mortise=beam(bronze,.06,.142,.018,.002);
    for(const sign of sides) {
        const z=sign*railZ;
        for(let j=-6;j<=6;j++) {
            const x=center+j*half/6,y=deck(x);
            if(Math.abs(j)===6) {
                upright(x,y+.445,z);
                for(const h of [.064,.999]) {
                    shoe(x,y+h,z);
                    collar(x,y+h+(h<.5?.053:-.053),z);
                }
                finial(x,y+1.07,z);
                for(const side of sides) pin(x,y+.464,z+.106*side);
                w.block(x,z,.234,.234,y-.22,y+1.45);
            } else {
                post(x,y+.391,z);
                saddle(x,y+.713,z);
                joint(x,y+.463,z);
                for(const side of sides) pin(x,y+.463,z+.079*side);
            }
            mortise(x,y-.273,1.16*sign);
            pin(x,y-.273,1.172*sign);
        }
    }

    // Tapering granite footings carry two paired bents. Stack the caps
    // directly under the haunch and mortise each tie through both legs.
    const footing=beam(granite,.433,1.61,.433,.021);
    const leg=beam(chestnut,.304,1.437,.304,.014);
    const wrap=beam(bronze,.318,.11,.318);
    const tie=beam(red,.14,.155,2.061,.008);
    const bearer=beam(red,.398,.197,2.322,.009);
    const bracket=beam(chestnut,.654,.126,.327,.007);
    const plate=beam(bronze,.228,.13,.024,.005);
    const coping=beam(granite,.83,.18,2.589,.014);
    const stones=[3,4].map(n=>beam(granite,.823,.353,2.54/n-.006,.016,n));
    for(const sign of sides) {
        const x=center+sign*2.08,y=deck(x)-.489;
        bearer(x,y-.093,0);
        tie(x,.754,0);
        for(const side of sides) {
            const z=.829*side;
            footing(x,-.508,z);
            leg(x,1.004,z);
            wrap(x,.344,z);
            bracket(x,y-.251,z);
            plate(x,y-.093,1.166*side);
            pin(x,y-.093,1.181*side);
            w.block(x,z,.434,.434,-1.3,y);
        }
        w.block(x,0,.398,2.323,y-.198,y+.05);
        w.block(x,0,.14,2.062,.676,.832);
        const end=center+sign*(half+.101);
        coping(end,1.23,0);
        for(let row=0;row<6;row++) {
            const m=3+row%2;
            for(let i=0;i<m;i++) stones[row%2](end,.962-.357*row,
                2.54*((i+.5)/m-.5),0,1,.85+.14*Math.cos(25*i+row));
        }
        w.block(end,0,.83,2.59,-1,1.32);
    }

    const tint=new T.Color();
    for(const {geometry,material,instances} of batches) {
        const batch=new T.InstancedMesh(geometry,material,instances.length);
        instances.forEach(([matrix,tone],i)=>{
            batch.setMatrixAt(i,matrix);
            if(tone!==1) batch.setColorAt(i,tint.setScalar(tone));
        });
        batch.castShadow=batch.receiveShadow=true;
        w.scene.add(batch);
    }
    return deck;
}
