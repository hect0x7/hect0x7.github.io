import * as T from 'three';
import { MeshData } from './flora.js?v=110';

const {sin,cos,PI,hypot}=Math;
const sides=[-1,1];

// Build the outer surface from connected cross-sections. Adjacent garments
// share a cut line, not overlapping cylinders. A signed joint selects the
// corresponding limb; the second channel chooses a per-instance fabric.
function figure(style) {
    const data=new MeshData(), tags=[], parts=[];
    const v=new T.Vector3(), tint=new T.Color();
    const section=name=>parts.push({name,first:data.indices.length});
    function vertex(bone,color,x,y,z,shade=1) {
        tint.setHex(color<3?0xffffff:color).multiplyScalar(shade);
        v.set(x,y,z);
        data.vertex(v,v,0,0,tint.r,tint.g,tint.b);
        tags.push(bone,color<3?color:0);
        return tags.length/2-1;
    }
    function ring(bone,color,[y,rx,rz=rx,z=0,shade=1,x=0],n) {
        return Array.from({length:n},(_,i)=>{
            const a=i*PI*2/n;
            return vertex(bone,color,x+rx*cos(a),y,z+rz*sin(a),shade);
        });
    }
    function sew(low,high,skip,end=low.length) {
        for(let i=0;i<end;i++) {
            if(skip?.(i)) continue;
            const j=(i+1)%low.length;
            data.indices.push(low[i],high[i],high[j],high[j],low[j],low[i]);
        }
    }
    function tube(bone,color,rows,n=12) {
        let last;
        for(const row of rows) {
            const next=ring(bone,color,row,n);
            if(last) sew(last,next);
            last=next;
        }
        return last;
    }
    const skin=0xe3a782, hair=style===2?0x452d27:0x302324;
    const w=style===1?.196:.179;
    const coat=[
        [.747,.192,.143,0,.57],[.738,.215,.158,0,.74],[.755,.219,.162],
        [.781,.217,.157,0,.91],[.84,w+.022,.15],[.929,w+.015,.137,0,.91],
        [1.048,w-.008,.123,-.012],[1.158,w+.004,.13,-.018],[1.25,w+.011,.122,-.022],
        [1.332,w-.013,.107,-.027],[1.368,.113,.082,-.042],[1.381,.077,.06,-.045]
    ];
    section('coat');
    const body=coat.map(row=>ring(0,1,row,20));
    for(let i=1;i<body.length;i++) {
        // Six panels on either side form a real opening for the sleeve.
        const shoulder=i===8 || i===9;
        sew(body[i-1],body[i],j=>shoulder && (j+3)%10<6);
    }
    tube(0,1,[[.797,.001,.001,0,.18],[.797,.177,.135,0,.34]]);
    for(const s of sides) {
        section('leg '+s);
        const x=s*.091;
        // The upper thigh stays fitted at the waistband. The knee and
        // ankle each have a single deforming seam, including the shoe welt.
        const ankle=[.124,.055,.059,.006,.69,x];
        tube(s,2,[ankle,[.125,.067,.071,0,.72,x],[.144,.068,.07,0,1,x],
            [.195,.064,.066,0,1,x],[.292,.074,.08,.014,1,x],
            [.392,.077,.076,0,.96,x],[.435,.077,.078,0,1,x],
            [.476,.076,.08,0,1,x],[.574,.079,.083,0,1,x],
            [.66,.079,.085,0,.88,x],[.727,.075,.081,0,.76,x],[.787,.068,.076,0,.48,x]]);
        section('shoe '+s);
        const welt=[.036,.066,.138,-.044,1,x];
        tube(s,0xd4ccbd,[[.001,.001,.001,0,.77,x],[.004,.061,.137,-.044,1,x],welt]);
        tube(s,style===1?0x4b4039:0xf1e5d8,[welt,[.042,.063,.133,-.044,1,x],
            [.067,.064,.122,-.037,1,x],[.093,.057,.084,-.012,1,x],ankle]);

        section('sleeve '+s);
        const arm=s*.288, wrist=[.747,.03,.038,0,.61,arm];
        const sleeve=[wrist,[.748,.051,.053,0,.74,arm],[.769,.05,.052,0,.88,arm],
            [.803,.059,.065,0,.88,arm],[.873,.06,.068,0,1,arm],
            [.999,.062,.069,0,.98,arm-s*.005],[1.045,.064,.07,0,.87,arm-s*.01],
            [1.111,.064,.073,-.004,.97,arm-s*.013],[1.16,.062,.077,-.012,1,arm-s*.015]];
        const armhole=[];
        // From the shoulder summit down the back, under the arm and up
        // the chest. Match the winding of the horizontal sleeve rings.
        for(const [row,offset] of [[9,0],[9,1],[9,2],[9,3],[8,3],[7,3],[7,2],[7,1],
            [7,0],[7,-1],[7,-2],[7,-3],[8,-3],[9,-3],[9,-2],[9,-1]]) {
            armhole.push(body[row][(20+(s<0?10:0)+s*offset)%20]);
        }
        if(s<0) { armhole.reverse(); armhole.push(...armhole.splice(0,7)); }
        let edge;
        for(const row of sleeve) {
            const next=ring(4*s,1,row,16);
            if(edge) sew(edge,next);
            edge=next;
        }
        const shoulder=Array.from({length:16},(_,i)=>{
            const a=i*PI/8, d=s*cos(a);
            return vertex(4*s,1,arm-.026*s+.053*cos(a),1.225+.036*d,-.017+.081*sin(a));
        });
        const cap=shoulder.map((id,i)=>{
            const a=id*3,b=armhole[i]*3,p=data.positions, bow=Math.max(0,s*cos(i*PI/8));
            return vertex(4*s,1,(p[a]+p[b])*.5+.027*s*bow,
                (p[a+1]+p[b+1])*.5+.016*bow,(p[a+2]+p[b+2])*.5);
        });
        sew(edge,shoulder);
        sew(shoulder,cap);
        sew(cap,armhole);
        section('hand '+s);
        tube(4*s,skin,[[.622,.005,.006,0,.73,arm],[.652,.024,.041,0,.94,arm],
            [.708,.028,.043,0,1,arm],wrist],16);
    }

    // Neckwear replaces the upper collar surface. The brim, scalp, face
    // and back of the head are lofted about a common axis.
    section('neck');
    const neck=[1.424,.061,.062,-.049];
    tube(0,style===2?0x8e4738:style===1?1:skin,
        style===0?[coat.at(-1),neck]:[coat.at(-1),[1.384,.128,.105,-.032,.86],
            [1.413,.119,.1,-.032,1.08],neck],20);
    section('head');
    const head=[
        [1.433,.059,.073,-.065],[1.455,.082,.094,-.062],[1.494,.097,.107,-.059],
        [1.519,.101,.111,-.058],[1.563,.108,.122,-.057],[1.584,.109,.124,-.055]
    ];
    const jaw=ring(0,skin,neck,20);
    let last=jaw;
    const scalp=[];
    for(const [k,[y,rx,rz,z]] of head.entries()) {
        const next=Array.from({length:20},(_,i)=>{
            const a=i*PI/10;
            const locks=sin(a)>-.1 || (k>=3 && sin(a)>-.4) || k===5;
            const nose=i===15 && k===2;
            return vertex(6,locks?hair:skin,rx*cos(a),y,z+rz*sin(a)-(nose?.021:0));
        });
        sew(last,next,i=>style===0 && k>=4 && i>=2 && i<8);
        scalp.push(next);
        last=next;
    }
    const crown=style===2?[[1.585,.17,.2,-.055],[1.599,.171,.201,-.055],
        [1.609,.122,.138,-.055,.87],[1.638,.12,.131,-.055,.57],
        [1.642,.12,.13,-.055],[1.699,.104,.112,-.055],[1.703,.001,.001,-.055]]
        :[[1.623,.099,.115,-.054],[1.66,.067,.082,-.053],[1.677,.001,.001,-.052]];
    section(style===2?'hat':'hair');
    for(const row of crown) {
        const next=ring(6,style===2?0xd4c1a0:hair,row,20);
        sew(last,next);
        last=next;
    }
    section('eyes');
    for(const s of sides) {
        tube(6,0x312423,[[1.511,.002,.001,-.167,1,s*.037],[1.516,.01,.003,-.167,1,s*.037],
            [1.521,.002,.001,-.167,1,s*.037]],8);
    }
    if(style===0) {
        // Lay the strap over the actual changing radii of the coat. Bring
        // its front end around the left flank, clear of the swinging cuff.
        section('sling');
        let edge;
        function ribbon(a,b) {
            const next=[a,b].map(p=>vertex(0,0x392b2a,...p));
            if(edge) sew(edge,next,null,1);
            edge=next;
        }
        ribbon([-.151,.885,.2],[-.174,.885,.206]);
        ribbon([-.191,.886,.1],[-.205,.912,.103]);
        ribbon([-.207,.89,0],[-.205,.918,0]);
        ribbon([-.187,.899,-.073],[-.188,.929,-.074]);
        ribbon([-.135,.937,-.113],[-.154,.955,-.097]);
        const rows=coat.slice(6,10);
        function strap([y,rx,rz,z],s) {
            const at=x=>[x,y,z+s*((y>1.3?.016:.004)+rz*Math.sqrt(1-(x/rx)**2))];
            const x=.55*(y-1.153);
            ribbon(at(x+.014),at(x-.014));
        }
        for(const row of rows) strap(row,-1);
        ribbon([.13,1.369,-.089],[.101,1.379,-.092]);
        ribbon([.13,1.378,-.024],[.101,1.388,-.028]);
        ribbon([.13,1.363,.039],[.101,1.377,.043]);
        for(const row of rows.reverse()) strap(row,1);
        ribbon([-.079,.974,.125],[-.11,.974,.115]);
        ribbon([-.119,.885,.204],[-.145,.885,.206]);
        section('satchel');
        tube(0,0x533833,[[.686,.001,.001,.204,1,-.106],[.693,.081,.041,.204,1,-.106],
            [.807,.092,.048,.203,1,-.106],[.823,.088,.043,.203,.67,-.106],
            [.829,.093,.048,.203,1,-.106],[.87,.092,.05,.203,1,-.106],
            [.884,.075,.035,.203,1,-.109],[.885,.001,.001,.203,1,-.109]]);
        section('long hair');
        const tail=tube(0,hair,[[1.203,.001,.001,.144,.81],[1.221,.093,.016,.144,.88],
            [1.26,.12,.028,.146,.95],[1.301,.124,.037,.138,1.1],
            [1.386,.117,.046,.105,.93],[1.463,.102,.033,.084]],16);
        sew(tail,[scalp[4][2],...scalp[5].slice(2,9),scalp[4][8],...scalp[3].slice(2,9).reverse()]);
    } else if(style===1) {
        section('pack');
        tube(0,0x556175,[[.88,.001,.001,.21],[.893,.127,.064,.224],[.928,.156,.082,.231],
            [.958,.165,.092,.233,.74],[1.032,.168,.094,.22,.87],[1.044,.163,.091,.216,.63],
            [1.058,.166,.093,.216],[1.22,.163,.092,.21],[1.286,.139,.087,.2],
            [1.319,.096,.066,.192],[1.33,.001,.001,.189]],16);
        section('pack straps');
        for(const s of sides) {
            let edge;
            for(const [x,y,z,u,v,w] of [
                [.0532,1.286,.119,.0983,1.286,.138],
                [.092,1.33,.089,.137,1.326,.084],
                [.12,1.375,.025,.161,1.36,.024],
                [.13,1.384,-.031,.17,1.36,-.035],
                [.121,1.367,-.089,.161,1.349,-.091],
                [.1,1.332,-.132,.141,1.332,-.123],
                [.097,1.25,-.143,.139,1.25,-.133],
                [.093,1.158,-.144,.133,1.158,-.127],
                [.106,1.052,-.125,.14,1.064,-.108],
                [.144,.984,-.106,.166,1.01,-.085],
                [.19,.96,-.071,.195,.998,-.053],
                [.213,.957,0,.206,1,0],
                [.191,.958,.095,.189,1.01,.095],
                [.153,.958,.197,.156,1.032,.184]
            ]) {
                const next=[vertex(0,0x424b61,s*x,y,z),vertex(0,0x424b61,s*u,v,w)];
                if(edge) sew(edge,next,null,1);
                edge=next;
            }
        }
    }
    const g=data.geometry();
    g.userData.parts=parts;
    g.setAttribute('joint',new T.Float32BufferAttribute(tags,2));
    g.computeVertexNormals();
    return g;
}
function clothing() {
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    material.onBeforeCompile=shader=>{
        shader.vertexShader=`
            attribute vec2 joint;
            attribute vec3 jacket,trousers;
            attribute vec4 gait,leftLeg,rightLeg;
            varying float coverage;
            vec2 turn(vec2 p,float a) {
                float s=sin(a),c=cos(a);
                return mat2(c,s,-s,c)*p;
            }
            vec3 pose(vec3 p,float point) {
                float id=abs(joint.x), s=sign(joint.x), h=position.y;
                if(id==1.) {
                    vec4 leg=s<0.?leftLeg:rightLeg;
                    vec2 ankle=vec2(.087,0.)*point, knee=vec2(.4345,0.)*point, hip=vec2(.782,0.)*point;
                    p.x-=(1.-smoothstep(.11,.72,h))*leg.w*point;
                    p.yz=turn(p.yz-ankle,(leg.z-leg.y)*(1.-smoothstep(.099,.181,h)))+ankle;
                    p.yz=turn(p.yz-knee,(leg.y-leg.x)*(1.-smoothstep(.32,.55,h)))+knee;
                    p.yz=turn(p.yz-hip,leg.x*(1.-smoothstep(.56,.716,h)))+hip;
                } else {
                    if(id==4.) {
                        vec2 shoulder=vec2(1.26,-.022)*point, elbow=vec2(1.042,0.)*point;
                        p.yz=turn(p.yz-elbow,.21*(1.-smoothstep(.99,1.107,h)))+elbow;
                        p.yz=turn(p.yz-shoulder,(-s*gait.x-.075)*(1.-smoothstep(1.15,1.29,h)))+shoulder;
                    }
                    p.xz=turn(p.xz,gait.x*.19+(id==6.?gait.y:0.));
                }
                p.y+=gait.z*point;
                return p;
            }
        `+shader.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal = pose(normal,0.);')
            .replace('#include <begin_vertex>',`
                vec3 transformed=pose(position,1.);
                coverage=gait.w;
                if(joint.y>.5) vColor.rgb*=joint.y>1.5?trousers:jacket;
            `);
        shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
            #include <clipping_planes_fragment>
            if (coverage<1. && coverage<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
        `);
    };
    return material;
}

function contacts(w,n) {
    const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,vertexColors:true,
        vertexShader:`
            varying vec2 p;
            varying float alpha;
            void main(){
                p=uv*2.-1.;
                alpha=instanceColor.r;
                gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec2 p;
            varying float alpha;
            void main(){
                gl_FragColor=vec4(.023,.012,.011,alpha*pow(max(0.,1.-dot(p,p)),2.));
            }`
    });
    const mesh=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI*.5),material,n*2);
    // Ultra compiles before the first animated foot contact.
    mesh.setColorAt(0,new T.Color(0));
    mesh.frustumCulled=false;
    w.scene.add(mesh);
    return mesh;
}

// One immutable speed per lane preserves headway even across the wrap.
// Keep opposing streams on separate tracks with room for a full stride.
// Each slot is [initial z, outfit, height scale].
const street=[
    [.91,-1,[[5.7,0,.98],[-13,1,1.012],[-33,2,.98],[42,1,1.04],[95,0,1.01]]],
    [1.82,-1,[[6,2,.956],[-5,1,1.053],[-25,0,1.02],[54,2,.96]]],
    [0,-1,[[.25,1,.99],[-19,0,1.04],[-45,2,.94],[72,1,.96]]],
    [-.91,1,[[-9,2,.95],[-27,0,.961],[-62,1,1.023],[34,0,1.02]]],
    [-1.82,1,[[1,1,.97],[-17,2,.95],[-44,0,1.01],[68,1,1.04]]]
];
const lane=[
    [-4.45,-1,[[11,0,.982],[-4,1,1.04],[-27,2,.998],[46,1,1.01]]],
    [-3.63,1,[[-9,2,.938],[-20,1,.997],[-45,0,.957],[77,0,.967]]]
];
const limit=104, speed=.94;
function slots([x,direction,people]) {
    const starts=people.map(p=>p[0]).sort((a,b)=>a-b);
    starts.push(starts[0]+2*limit);
    for(let i=1;i<starts.length;i++)
        if(starts[i]-starts[i-1]<3.6) throw Error('Insufficient pedestrian headway');
    return people.map(([start,style,scale])=>({x,direction,start,style,scale}));
}
const coats=[0xeee8de,0x334059,0xc6a48d,0x8b715c,0x636a64,0xc1c0b7,0x454554,0x989baf,0xbcae94];
const pants=[0x978788,0x3a3f4a,0x6c6359,0x767977,0x453e43,0x68607b];

export function visitors(w,mint,base) {
    const crowd=(mint?street:lane).flatMap(slots), mat=clothing(), shadow=contacts(w,crowd.length);
    const pose=new T.Object3D(), tint=new T.Color(), shade=new T.Color();
    const batches=[0,1,2].map(style=>{
        const group=crowd.filter(v=>v.style===style);
        const geometry=figure(style), n=group.length;
        const mesh=new T.InstancedMesh(geometry,mat,n);
        mesh.receiveShadow=true;
        mesh.frustumCulled=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        w.scene.add(mesh);
        for(const name of ['jacket','trousers','leftLeg','rightLeg','gait']) {
            const size=name==='jacket'||name==='trousers'?3:4;
            geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(n*size),size));
        }
        const attrs=geometry.attributes;
        group.forEach((v,i)=>{
            tint.setHex(coats[(i*3+style)%coats.length]);
            attrs.jacket.setXYZ(i,tint.r,tint.g,tint.b);
            tint.setHex(pants[(i*2+style)%pants.length]);
            attrs.trousers.setXYZ(i,tint.r,tint.g,tint.b);
        });
        return {group,attrs,mesh};
    });
    return (time,camera)=>{
        let count=0;
        for(const {group,attrs,mesh} of batches) {
            group.forEach(({x,direction,start,style,scale},i)=>{
                const z=T.MathUtils.euclideanModulo(start+limit+direction*time*speed,2*limit)-limit;
                const distance=hypot(camera.position.x-x,camera.position.z-z,
                    Math.max(0,camera.position.y-base-1.77*scale));
                const fade=T.MathUtils.smoothstep(distance,.94,2.08)*(1-T.MathUtils.smoothstep(Math.abs(z),88,limit));
                const phase=(time*speed/(.956*scale)+.43*i+.37*style)%1;
                const angle=phase*PI*2, sway=.017*sin(angle);
                const height=.7565-.018*cos(2*angle);
                attrs.gait.setXYZW(i,.285*cos(angle),style===0?0:.154*sin(time*.68+start),height-.782,fade);
                pose.rotation.y=direction<0?0:PI;
                // Highest flagstone is +.041, with a further .010 of petals.
                pose.position.set(x-direction*sway,base+.051,z);
                pose.scale.setScalar(scale);
                pose.updateMatrix();
                mesh.setMatrixAt(i,pose.matrix);
                // Both soles stay planted through stance. The receding leg
                // lifts before folding forward, following a cubic return.
                for(const s of sides) {
                    const f=(phase+(s<0?.5:0))%1, u=Math.max(0,2*f-1);
                    const step=.239*(f<.5?4*f-1:1+u*(2+u*(-12+8*u)));
                    const lift=sin(PI*u)**2, dy=height-.087-.097*lift;
                    const pitch=Math.atan2(-step,dy), bend=Math.acos(Math.min(1,hypot(step,dy)/.695));
                    (s<0?attrs.leftLeg:attrs.rightLeg).setXYZW(i,pitch+bend,pitch-bend,-.38*lift*cos(PI*u),sway/scale);
                    pose.position.set(x-direction*s*.091*scale,base+.045,z-direction*(step-.045)*scale);
                    pose.scale.set(.59,.01,.81);
                    pose.updateMatrix();
                    shadow.setMatrixAt(count,pose.matrix);
                    shadow.setColorAt(count++,shade.setScalar(fade*(.54-.35*lift)));
                }
            });
            mesh.instanceMatrix.needsUpdate=true;
            attrs.gait.needsUpdate=attrs.leftLeg.needsUpdate=attrs.rightLeg.needsUpdate=true;
        }
        shadow.instanceMatrix.needsUpdate=shadow.instanceColor.needsUpdate=true;
    };
}
