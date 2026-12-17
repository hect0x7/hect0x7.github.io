import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=109';
import { fern } from './groundcover.js?v=109';

const { PI, sin, cos, abs, min, max, floor } = Math;
const V = T.Vector3;

// Anchor the pools of uplight to the trees. Both the detailed petals and
// their distant cuts should warm from below and retain a cool upper rim.
export const sakuraWash = `
    uniform float washMix;
    vec3 sakuraUplight(vec3 p) {
        float underside=1.-smoothstep(4.5,9.8,p.y);
        float pools=.5+.5*cos(1.13*p.z+.48*p.x)*cos(.94*p.x-.46*p.y);
        return washMix*vec3(1.,.66,.59)*(.27+underside*(.32+.67*pools));
    }
`;

// Sculpt one double cherry spur per cultivar, in the same local +Z frame
// as the two orthographic cuts. Clusters share their stem and flutter origin.
function spurShape(tile) {
    const data=new MeshData(), rgb=new T.Color();
    const vertex=(p,color,shade=1)=>{
        rgb.setHex(color).multiplyScalar(shade);
        data.vertex(p,p,0,0,rgb.r,rgb.g,rgb.b);
    };
    const stem=(a,b,r,color)=>{
        const dir=b.clone().sub(a).normalize();
        const x=new V(-dir.y,dir.x,0);
        if(x.lengthSq()<.001) x.set(1,0,0);
        const y=new V().crossVectors(dir,x.normalize());
        const start=data.positions.length/3;
        for(let i=0;i<5;i++) {
            const t=i*2*PI/5;
            const side=x.clone().multiplyScalar(r*cos(t)).addScaledVector(y,r*sin(t));
            vertex(a.clone().add(side),color);
            vertex(b.clone().addScaledVector(side,.64),color);
            const j=start+i*2,k=start+((i+1)%5)*2;
            data.indices.push(j,k,j+1,k,k+1,j+1);
        }
    };
    function floret(root,theta,tilt,size) {
        const face=new V(cos(theta),sin(theta),tilt).normalize();
        const x=new V(-sin(theta),cos(theta),0), y=new V().crossVectors(face,x);
        const petal=(a,r,s,h)=>root.clone().addScaledVector(face,h*size)
            .addScaledVector(x,(r*cos(a)-s*sin(a))*size).addScaledVector(y,(r*sin(a)+s*cos(a))*size);
        // A rose throat, cupped blade, folded shoulders and a split lip.
        for(let i=0;i<10;i++) {
            const a=i*2.4+theta, lift=i<5?.19:.52;
            const length=i<5?1:.76;
            const j=data.positions.length/3;
            vertex(root,0xb43556);
            for(const [r,s,h,color] of [
                [.39,-.36,.068,0xf3a1b1],[.83,-.44,.14,0xffe0dd],[1,-.21,.1,0xfff8ed],
                [.86,0,.03,0xffe8df],[1,.22,.1,0xfff9f2],[.81,.43,.14,0xffe6e3],
                [.39,.36,.07,0xf3a1b1],[.54,0,-.06,0xffc9ce]
            ]) vertex(petal(a,r*length,s*length,h+r*lift),color,.93+.07*cos(a));
            for(let k=0;k<8;k++) data.indices.push(j+8,j+k,j+(k+1)%8);
        }
        for(let i=0;i<8;i++) {
            const a=i*2.4, tip=.59+.17*cos(i*4);
            const j=data.positions.length/3;
            vertex(petal(a,.05,-.04,.08),0xf76d86);
            vertex(petal(a,.25,0,tip),0xffedc5);
            vertex(petal(a,.05,.04,.08),0xf76d86);
            vertex(petal(a,.23,-.057,tip),0xffb635);
            vertex(petal(a,.28,0,tip+.11),0xffdb70);
            vertex(petal(a,.23,.057,tip),0xffb635);
            data.indices.push(j,j+1,j+2,j+3,j+4,j+5);
        }
    }
    const axis=t=>new V(.061*sin(t*4),.055*sin(t*6+tile)*t,t);
    for(let i=0;i<8;i++) {
        const a=i*2.4+tile, t=i/8;
        const from=axis(t), reach=.18+.046*sin(tile+i*3)-.12*t*t;
        const end=from.clone().add(new V(reach*cos(a),reach*sin(a),.22-.09*t));
        stem(from,axis(t+.125),.009-.005*t,0x573a30);
        stem(from,end,.0044,0x774a3d);
        for(let j=0;j<5;j++) {
            const base=from.clone().lerp(end,.42+.14*j);
            const theta=a+j*2.4+.29*i, tilt=.38+.82*sin(theta*3.2);
            const root=base.clone().addScaledVector(new V(cos(theta),sin(theta),tilt),.044);
            stem(base,root,.0019,0x954b43);
            floret(root,theta,tilt,.029+.005*sin(i*8+j+tile));
        }
    }
    const geo=data.geometry();
    geo.computeVertexNormals();
    return geo;
}

export function floweringSpur(w,cards,tile,range) {
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{clockTime:w.clock,sunDir:w.sunDir,sunColor:w.sunColor,sunPower:w.sunPower,
            washMix:w.washMix});
        shader.vertexShader=sakuraWash+'uniform float clockTime; varying vec3 wash;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            vec3 transformed=position;
            float phase=dot(instanceMatrix[3].xz,vec2(.65,.38));
            vec2 motion=position.z*vec2(.021*sin(phase+clockTime*1.6),.014*cos(phase+clockTime*2.1));
            transformed+=vec3(motion,0.)*mat3(instanceMatrix);
            wash=sakuraUplight((instanceMatrix*vec4(transformed,1.)).xyz);`);
        shader.fragmentShader='uniform vec3 sunDir,sunColor; uniform float sunPower; varying vec3 wash;\n'+
            shader.fragmentShader.replace('#include <opaque_fragment>',`
                vec3 sun=mat3(viewMatrix)*sunDir;
                float back=max(0.,-dot(normal,sun));
                float scatter=pow(max(0.,-dot(normalize(vViewPosition),sun)),3.);
                outgoingLight+=diffuseColor.rgb*sunColor*sunPower*(.044+back*(.13+.18*scatter));
                vec3 petalNormal=inverseTransformDirection(normal,viewMatrix);
                outgoingLight+=diffuseColor.rgb*wash*(.77-.31*petalNormal.y);
                #include <opaque_fragment>`);
    };
    const mesh=new T.InstancedMesh(spurShape(tile),mat,cards.instanceMatrix.count);
    const matrix=new T.Matrix4(),color=new T.Color(),sphere=new T.Sphere(new V(),.76);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,color);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    w.scene.add(mesh);
    // Run immediately after the corresponding card cell cull. The old
    // silhouettes remain inexpensive shadow casters in the directional pass.
    w.streetBatches.push((frustum,eye)=>{
        let n=0;
        for(let i=0;i<cards.count;i++) {
            cards.getMatrixAt(i,matrix);
            sphere.center.set(0,0,.5).applyMatrix4(matrix);
            if(sphere.center.distanceToSquared(eye)>range*range || !frustum.intersectsSphere(sphere)) continue;
            cards.getColorAt(i,color);
            mesh.setMatrixAt(n,matrix);
            mesh.setColorAt(n++,color);
        }
        mesh.count=n;
        mesh.visible=n>0;
        for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) if(n) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0,n*attr.itemSize);
            attr.needsUpdate=true;
        }
    });
}

// Street cherries have a high fork and are pruned back on the building side.
// Each scaffold has a fan of smaller branches. Wind bends their tips only.
export function avenue(w, double) {
    const bark = agedBark(w), tiles = new Map();
    bark.normalScale.set(1.75,1.75);
    const rand = (a,b) => a+(b-a)*w.rng();
    const spray = new T.MeshBasicMaterial({
        map:w.foliageAtlas, vertexColors:true, side:T.DoubleSide, alphaTest:.39
    });
    spray.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,{ time:w.clock, sunDir:w.sunDir, lightColor:w.sunColor,
            washMix:w.washMix, sunPower:w.sunPower });
        shader.vertexShader = sakuraWash + `
            uniform float time, sunPower;
            uniform vec3 sunDir, lightColor;
            varying float coverage;
        ` + shader.vertexShader.replace('#include <begin_vertex>', `
            vec3 transformed = position;
            float tip = fract(uv.y*2.);
            vec3 ray = position-cameraPosition;
            float dist = length(ray);
            ray/=max(.001,dist);
            transformed.xz += vec2(.028,.016)*tip*tip*sin(time*1.3+position.z*.83+position.x*.36);
            float diffuse = abs(dot(normal,sunDir));
            float through = pow(max(0.,dot(ray,sunDir)),3.);
            float key=.21+.82*diffuse+.32*through+.25*tip;
            float mottling=sin(1.3*position.x+position.y)*sin(1.6*position.y+position.z);
            key*=1.+.33*mottling;
            vColor.rgb *= vec3(.154,.17,.217)+lightColor*key*min(.81,sunPower)
                +sakuraUplight(position)*(.68+.32*tip);
            coverage = (.13+.87*smoothstep(.19,.67,abs(dot(normal,ray))))*smoothstep(.22,.82,dist);
        `);
        shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec4 bloom = texture2D(map,vMapUv,-.86);
            vec3 petal = bloom.rgb/max(.02,bloom.a);
            petal*=vec3(1.,1.036,1.049);
            // Retain thin dark twigs when individual stalks fall below a pixel.
            float stem=1.-smoothstep(.29,.65,petal.g);
            diffuseColor *= vec4(petal*petal,bloom.a*coverage*(1.+.63*stem));
        `);
    };
    function plant(side, x, y, z, reach, back, height) {
        const key = [side,floor(z/15)].join('/');
        if (!tiles.has(key)) tiles.set(key,{wood:new MeshData(), flowers:new MeshData()});
        const {wood,flowers} = tiles.get(key);
        wood.ground=y;
        const radius = rand(.154,.32), lean=rand(-.22,.61), offset=rand(-.59,.59);
        const p = (u,h,v) => new V(x-side*u,y+h,z+v);
        const fork = p(lean,rand(1.56,2.31),offset);
        const heart = p(lean+rand(-.26,.66),2.97+.31*sin(z),offset+rand(-.79,.79));
        const core = p(rand(-.38,.84),height*.74,rand(-.51,.51));
        roundedLimb(wood,[p(0,-.27,0),p(0,.16,0),p(.44*lean+.08*cos(z),.84,.5*offset),fork,heart,core],
            [radius*1.69,radius*1.2,radius,radius*.86,radius*.61,.048],10);
        for (let i=0;i<5;i++) {
            const a=i*2.4, dx=cos(a)*radius, dz=sin(a)*radius;
            limb(wood,[p(0,.55,0),p(dx,.14,dz),p(2.4*dx,-.075,2.4*dz)],
                [radius*.67,radius*.6,.038],5);
        }
        for (let j=0;j<4;j++) {
            const q=p((j+.5)*lean/4,0,(j+.5)*offset/4);
            w.block(q.x,q.z,2*radius,2*radius,y+.49*j-.11,y+.49*j+.68);
        }
        const tint = new T.Color(double ? 0xffe6e7 : 0xeff8ff);
        tint.lerp(new T.Color(double?0xfff9f6:0xf9ffff),w.rng()*.8);
        function cluster(root,axis,len,roll,shade,tile) {
            const right=new V(axis.z,0,-axis.x).normalize().applyAxisAngle(axis,roll);
            const face=new V().crossVectors(right,axis);
            const index=flowers.positions.length/3, width=len*(len<.5?1.04:rand(.89,1.18));
            for (let j=0;j<=2;j++) for (let i=0;i<=2;i++) {
                const t=j*.5, a=i*.5, bow=(.2*t*(1.-t)-.31*(a-.5)**2)*len;
                const q=root.clone().addScaledVector(axis,len*(t-.026)).addScaledVector(right,(a-.5)*width)
                    .addScaledVector(face,bow);
                q.y=max(y+2.46,q.y);
                if((q.x-x)*side>back) q.x=x+side*back;
                const u=(tile%2+.007+.986*a)*.5, v=((tile<2?1:0)+.007+.986*t)*.5;
                const c=tint.clone().multiplyScalar(shade*(.82+.33*t));
                flowers.vertex(q,face,u,v,c.r,c.g,c.b);
                if(i && j) {
                    const b=index+3*j+i;
                    flowers.indices.push(b-4,b-3,b-1,b-1,b-3,b);
                }
            }
        }
        // Drape the lower fans towards the centreline, splay the top fans
        // along the avenue. The shoulder stays above a pedestrian's head.
        const phase=rand(-.46,.46);
        for(let i=0;i<11;i++) {
            const a=phase+[.41,-.7,1.61,-1.54,2.83,-2.41,.04,1.1,-1.16,2.3,-.3][i]+rand(-.23,.23);
            const high=i>=6, near=i<2, length=i===10?.29:rand(.68,1.11);
            const start=near ? fork : high ? heart.clone().lerp(core,rand(.18,.94)) : heart;
            const dx=cos(a)*(cos(a)>0 ? reach : max(.1,back-1.48))*length;
            const dz=sin(a)*rand(2.7,3.65)*length;
            const h=high ? height*rand(.77,.96) : near ? rand(2.86,4.14) : rand(3.49,5.27);
            const tip=p(dx,h,dz);
            const elbow=start.clone().lerp(tip,.38);
            elbow.y+=near?.57+.16*cos(z):rand(-.08,.46);
            elbow.z+=rand(-.38,.38);
            const joint=elbow.clone().lerp(tip,.53);
            joint.y+=rand(-.1,.35);
            joint.x+=rand(-.22,.22);
            const r=radius*rand(.17,.39)*(high?.55:1);
            roundedLimb(wood,[start,start.clone().lerp(elbow,.42),elbow,joint,tip],
                [r,r*.95,r*.67,r*.36,.01],5);
            // Finish the exposed lower limbs with a fork in two planes. The
            // leading flower buds remain visible from under the river bank.
            if (near) for (const sign of [-1,1]) {
                const b=a+sign*.63, axis=new V(-side*cos(b),.18+sign*.35,sin(b)).normalize();
                const node=tip.clone().addScaledVector(axis,.18);
                limb(wood,[tip,node],[.01,.003],3);
                cluster(node,axis,.45+.04*cos(z+i),b+sign*.92,.92+.18*sin(z+b),0);
            }
            for(let j=0;j<7;j++) {
                const f=(j+rand(.34,.98))/7;
                const from=f<.48 ? elbow.clone().lerp(joint,f/.48) : joint.clone().lerp(tip,(f-.48)/.52);
                const heading=a+(j%2?1:-1)*rand(.19,1.39);
                const end=from.clone().add(new V(-side*cos(heading)*rand(.55,1.17),
                    rand(-.72,.91),sin(heading)*rand(.72,1.52)));
                if ((end.x-x)*side>back-1.47) end.x=x+side*(back-1.47);
                end.y=max(end.y,y+2.59);
                const mid=from.clone().lerp(end,.48);
                mid.y+=rand(-.09,.09);
                const radius=.016+.006*sin(z+j);
                limb(wood,[from,mid,end],[radius,radius*.68,.003],4);
                const intensity=rand(.68,1.34)*(.99+.26*(h-3)/4);
                // Short spurs open on the older wood below the leading sprays.
                // Their small double blossoms break up the branch silhouette.
                if(!high) for(const sign of [-1,1]) {
                    const base=from.clone().lerp(mid,sign<0?.17:.69);
                    const b=heading+sign*(1.15+.34*sin(z+j));
                    const axis=new V(-side*cos(b),-.36+.65*cos(a+j),sin(b)).normalize();
                    const point=base.clone().addScaledVector(axis,.17);
                    if(point.y<y+2.59 || side*(point.x-x)>back-.65) continue;
                    limb(wood,[base,point],[.008,.002],3);
                    cluster(point,axis,.4+.09*sin(j*z),j*2.4,intensity,0);
                }
                for(let k=0;k<4;k++) {
                    const pos=k===0 ? from.clone().lerp(mid,.73) : mid.clone().lerp(end,rand(.33,1));
                    const angle=heading+rand(-1.41,1.41);
                    const axis=new V(-side*cos(angle),rand(-.7,1.08),sin(angle)).normalize();
                    if ((pos.x-x)*side>back-1.81) axis.x=-side*abs(axis.x);
                    if(pos.y<y+3.34) axis.y=abs(axis.y);
                    const len=rand(.68,1.48)*(k===3?.61:1);
                    cluster(pos,axis,len,rand(-1.51,1.51),intensity,k===3 || (j%3===1 && k===2) ? 0 : 1);
                }
            }
        }
    }
    function finish() {
        for (const {wood,flowers} of tiles.values()) {
            w.mesh(wood.geometry(),bark);
            w.mesh(flowers.geometry(),spray,true,false).renderOrder=1;
        }
        tiles.clear();
    }
    return {plant,finish};
}

// Raised midribs split the highlights across each leaf. Keep the darker
// woody framework opaque so the low hedge has depth against the soil.
export function hedgeShoots(w,roots,shade=1) {
    if(!roots.length) return;
    const data=new MeshData(),tint=new T.Color();
    for(let j=0;j<(w.ultra?17:9);j++) {
        const a=2.4*j, radius=.17+.29*(j%7)/6;
        const tip=new V(radius*cos(a),1.06-.6*radius+.12*sin(2*a),radius*sin(a));
        const foot=new V(tip.x*.28,-.027,tip.z*.28);
        const mid=foot.clone().lerp(tip,.48).add(new V(.036*sin(a),0,.029*cos(2*a)));
        limb(data,[foot,mid,tip],[.012,.006,.002],7);
        for(let i=0;i<11;i++) {
            const t=.26+.074*i, theta=i*2.4+a;
            const origin=t<.48 ? foot.clone().lerp(mid,t/.48):mid.clone().lerp(tip,(t-.48)/.52);
            const out=new V(cos(theta),.18+.58*sin(i+2*a),sin(theta)).normalize();
            const across=new V(-sin(theta),0,cos(theta)).applyAxisAngle(out,.54*sin(theta));
            const up=new V().crossVectors(across,out);
            const len=.099+.029*sin(theta*3),steps=w.ultra?7:4;
            const start=data.positions.length/3;
            tint.setHSL(.218+.045*sin(a+i),.65+.19*cos(theta),.098+.119*t+.033*cos(a));
            for(let k=0;k<=steps;k++) {
                const u=k/steps;
                for(let h=-1;h<=1;h++) {
                    const point=origin.clone().addScaledVector(out,u*len)
                        .addScaledVector(across,h*len*(.003+.235*sin(PI*u)**.78))
                        .addScaledVector(up,len*((h===0?.24:.14)*sin(PI*u)-.21*u*u));
                    const c=tint.clone().multiplyScalar(shade*(h===0?1.19:.81+.11*h));
                    data.vertex(point,up,u,(h+1)*.5,c.r,c.g,c.b);
                    if(k && h>-1) {
                        const b=start+k*3+h+1;
                        data.indices.push(b-4,b-3,b-1,b-3,b,b-1);
                    }
                }
            }
        }
    }
    // limb() writes a neutral bark tint. Negative U masks these vertices
    // out of the vein pattern without an extra per-vertex attribute.
    const geo=data.geometry();
    const colors=geo.attributes.color;
    for(let i=0;i<colors.count;i++) if(colors.getX(i)===colors.getZ(i)) {
        const light=colors.getX(i);
        colors.setXYZ(i,.085*light,.052*light,.026*light);
        geo.attributes.uv.setX(i,-1);
    }
    geo.computeVertexNormals();
    const foliage=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    foliage.defines={USE_UV:''};
    foliage.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{sunDir:w.sunDir,sunPower:w.sunPower,sunColor:w.sunColor});
        shader.fragmentShader='uniform vec3 sunDir,sunColor; uniform float sunPower;\n'+
            shader.fragmentShader.replace('#include <opaque_fragment>',`
                float r=abs(vUv.y-.5);
                float vein=abs(fract(vUv.x*6.5-r*1.6)-.5);
                float midrib=1.-smoothstep(.013,.039+fwidth(r),r);
                float margin=(1.-smoothstep(.02,.067,vein))*(1.-smoothstep(.06,.45,fwidth(vein)));
                float through=max(0.,-dot(normal,mat3(viewMatrix)*sunDir));
                if(vUv.x>=0.) {
                    outgoingLight+=diffuseColor.rgb*sunColor*through*sunPower*.074;
                    outgoingLight*=1.+.22*midrib+.13*margin;
                }
                #include <opaque_fragment>`);
    };
    const plants=new T.InstancedMesh(geo,foliage,roots.length), frame=new T.Object3D();
    roots.forEach(([x,y,z,h],i)=>{
        frame.position.set(x,y,z);
        frame.rotation.y=2.4*i;
        frame.scale.setScalar(h);
        frame.updateMatrix();
        plants.setMatrixAt(i,frame.matrix);
    });
    plants.castShadow=plants.receiveShadow=true;
    w.scene.add(plants);
}

// A continuous understory with fern fronds, new leaf tips and deep shadows.
export function gardens(w,walkway) {
    const {geo,material}=fern(w), fronds=[], leaves=[], r=w.rng;
    const pivot=new T.Object3D();
    // A tilted frond can reach well beyond the planting bed. Move just its
    // root back by the actual overhang of the transformed leaf geometry.
    function prune(matrix,geometry) {
        if(!walkway) return matrix;
        const m=matrix.elements, p=geometry.attributes.position;
        const left=m[12]<walkway[0], edge=left?walkway[0]:walkway[1];
        let offset=0;
        for(let i=0;i<p.count;i++) {
            const d=edge-(m[0]*p.getX(i)+m[4]*p.getY(i)+m[8]*p.getZ(i)+m[12]);
            offset=left?min(offset,d):max(offset,d);
        }
        m[12]+=offset;
        return matrix;
    }
    function patch(x,y,z,size=.65) {
        for (let j=0;j<7;j++) {
            pivot.position.set(x,y-.04,z);
            pivot.rotation.set(r()*.55-.64,2*PI*j/7+r()*.71,0,'YXZ');
            pivot.scale.setScalar(size*(.48+.6*r()));
            pivot.updateMatrix();
            fronds.push(pivot.matrix.clone());
        }
    }
    function shrub(x,y,z,size) {
        for(let i=0;i<8;i++) {
            const a=i*2.4, h=size*(.67+.44*r());
            pivot.position.set(x+size*.27*sin(a),y-.06,z+size*.27*cos(a));
            pivot.rotation.set(.07+r()*.67,a,r()-.5,'YXZ');
            pivot.scale.set(h*1.05,h*1.28,h);
            pivot.updateMatrix();
            leaves.push([pivot.matrix.clone(),new T.Color().setHSL(.178+r()*.066,.46+r()*.37,.13+r()*.24)]);
        }
    }
    function finish() {
        const sheet=document.createElement('canvas');
        sheet.width=sheet.height=256;
        const ctx=sheet.getContext('2d');
        ctx.translate(128,256);
        for(let j=0;j<36;j++) {
            const x=(r()-.5)*190,y=-108-r()*(124-.63*abs(x));
            ctx.strokeStyle='#665a43';
            ctx.lineWidth=2;
            ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(x,y); ctx.stroke();
            for(let i=0;i<16;i++) {
                ctx.save();
                const t=(i+6)/22;
                ctx.translate(t*x,t*y);
                ctx.rotate((i%2?1:-1)*(.6+r())+x/160);
                const c=85+floor(80*t+85*r());
                ctx.fillStyle='rgb('+c+','+c+','+c+')';
                ctx.beginPath();
                ctx.moveTo(0,0);ctx.quadraticCurveTo(-8,-12,0,-22);ctx.quadraticCurveTo(8,-11,0,0);ctx.fill();
                ctx.restore();
            }
        }
        const map=new T.CanvasTexture(sheet);
        const m=new T.MeshLambertMaterial({map,alphaTest:.43,side:T.DoubleSide});
        const bush=new T.PlaneGeometry(1,1,3,3).translate(0,.5,0);
        const a=bush.attributes.position;
        for(let i=0;i<a.count;i++) {
            const u=a.getX(i), t=a.getY(i);
            a.setXYZ(i,u,t*(1.13-.24*u*u),.19*t*(t-.65)-.38*u*u);
        }
        bush.computeVertexNormals();
        const shrubs=new T.InstancedMesh(bush,m,leaves.length);
        leaves.forEach(([matrix,tint],i)=>{shrubs.setMatrixAt(i,prune(matrix,bush));shrubs.setColorAt(i,tint);});
        const mesh=new T.InstancedMesh(geo,material,fronds.length);
        fronds.forEach((matrix,i)=>mesh.setMatrixAt(i,prune(matrix,geo)));
        for (const plants of [mesh,shrubs]) {
            plants.receiveShadow=true;
            plants.castShadow=true;
            w.scene.add(plants);
        }
        fronds.length=leaves.length=0;
    }
    return {patch,shrub,finish};
}
