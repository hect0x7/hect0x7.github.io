import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';
import { fern } from './groundcover.js?v=89';

const { PI, sin, cos, abs, min, max, floor } = Math;
const V = T.Vector3;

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
        Object.assign(shader.uniforms,{ time:w.clock, sunDir:w.sunDir, lightColor:w.sunColor });
        shader.vertexShader = `
            uniform float time;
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
            vColor.rgb *= vec3(.154,.17,.217)+lightColor*key*.81;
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
