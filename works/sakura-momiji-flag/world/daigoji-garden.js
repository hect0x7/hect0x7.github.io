import * as T from 'three';

const {sin,cos,PI,abs,min,max,hypot,pow,sign,exp}=Math;
const {smoothstep}=T.MathUtils;

// Two broad lamps at the entrance and small concealed fittings on the rocks.
// The same light field falls across the stone, lichen, leaves and loam.
// Baking it in the horizontal plane keeps the number of light uniforms fixed.
function illumination(w) {
    const n=512,scale=n/64;
    const pixels=new Uint8Array(n*n*4);
    function dab(x,z,r,channel,intensity) {
        const u=(x+32)*scale,v=(z+20)*scale,s=r*scale;
        for(let j=max(0,Math.floor(v-s));j<=min(n-1,v+s);j++)
            for(let i=max(0,Math.floor(u-s));i<=min(n-1,u+s);i++) {
                const d=((i+.5-u)**2+(j+.5-v)**2)/(s*s);
                if(d>=1) continue;
                const k=(j*n+i)*4+channel;
                pixels[k]=min(255,pixels[k]+intensity*255*(exp(-4.5*d)-.011));
            }
    }
    const field=new T.DataTexture(pixels,n,n);
    field.minFilter=field.magFilter=T.LinearFilter;
    field.needsUpdate=true;
    w.externalMaps.push(field);
    const moss=w.texture('moss',1,1,true),grain=w.texture('stone',1,1,true);
    function stone(mat,lichen=false,surface=false) {
        mat.customProgramCacheKey=()=> 'Daigo '+lichen+' '+surface;
        mat.onBeforeCompile=shader=>{
            Object.assign(shader.uniforms,{beds:{value:field},lichen:{value:moss},quartz:{value:grain},nightLight:w.lampMix});
            shader.fragmentShader=`
                uniform sampler2D beds,lichen,quartz;
                uniform float nightLight;
            `+shader.fragmentShader.replace('#include <color_fragment>',`
                #include <color_fragment>
                vec3 garden=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 incident=texture2D(beds,(garden.xz+vec2(32.,20.))/64.).rgb;
                vec3 face=normalize(vNormal*mat3(viewMatrix));
                ${lichen?`
                    // Cross-fade the scan across the battered edges of the stone.
                    // One top projection would streak down the vertical faces.
                    vec3 weight=face*face;
                    weight*=weight;
                    weight/=dot(weight,vec3(1.));
                    vec3 patina=texture2D(lichen,garden.yz*1.17).rgb*weight.x
                               +texture2D(lichen,garden.xz*1.13).rgb*weight.y
                               +texture2D(lichen,garden.xy*1.09).rgb*weight.z;
                    vec2 plane=vec2(garden.x+.73*garden.z,garden.y+.46*garden.z);
                    vec3 schist=texture2D(quartz,plane*1.51).rgb;
                    float matting=smoothstep(.83,1.14,face.y*.86+patina.g*.61+schist.g*.26);
                    vec3 mineral=diffuseColor.rgb*(.31+1.16*schist)*vec3(.72,.75,.82);
                    diffuseColor.rgb=mix(mineral,patina*vec3(.136,.166,.078),matting*.9);
                    diffuseColor.rgb*=.23+.77*smoothstep(.015,.275,garden.y);
                `:''}
                ${surface?`
                    diffuseColor.rgb*=1.-.85*incident.b;
                    diffuseColor.rgb*=mix(vec3(.095,.145,.130),vec3(1.),smoothstep(-.45,.39,garden.y));
                    diffuseColor.rgb*=mix(.24,1.,smoothstep(.13,.96,face.y));
                `:''}
            `).replace('#include <opaque_fragment>',`
                float pool=.43*incident.r+1.47*pow(incident.r,3.);
                vec3 beam=vec3(1.,.405,.125)*pool+incident.g*vec3(.51,.196,.52);
                vec3 facet=normal*mat3(viewMatrix);
                float relief=.21+.79*abs(dot(facet,vec3(.36,.72,.59)));
                outgoingLight*=mix(1.,.72,nightLight);
                outgoingLight+=nightLight*diffuseColor.rgb*beam*relief;
                #include <opaque_fragment>
            `);
        };
        return mat;
    }
    return {stone,dab};
}

function batch(w,geo,material,instances,cast=true) {
    const mesh=new T.InstancedMesh(geo,material,instances.length);
    instances.forEach(({matrix,color},i)=>{
        mesh.setMatrixAt(i,matrix);
        if(color) mesh.setColorAt(i,color);
    });
    mesh.castShadow=cast;
    mesh.receiveShadow=true;
    w.scene.add(mesh);
}

// Split granite: rotate and shear the fractured planes independently, with
// chips along the arrises and a flatter, lichen-bearing upper surface.
function granite(phase,n) {
    const g=new T.SphereGeometry(1,n,Math.ceil(n*.625));
    const {position:p,uv}=g.attributes;
    const split=(x,k)=>sign(x)*pow(abs(x),k);
    const tilt=.21*sin(phase);
    for(let i=0;i<p.count;i++) {
        let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const cut=sin(6*x+2*z+phase)*sin(5*z+4*y-phase);
        const fracture=.056*sin(12*y+7*x+4*z+phase)*cos(9*z+4*y);
        const f=1+.106*cut+fracture-.13*max(0,x-.6*y+.36*z);
        x=split(x,.69)*f;
        z=split(z,.72)*f;
        y=split(y,.68)*f+tilt*x+.094*z;
        p.setXYZ(i,x+.135*y*cos(phase),y,z);
        uv.setXY(i,uv.getX(i)*2.24,uv.getY(i)*1.28);
    }
    g.computeVertexNormals();
    return g;
}

function stones(w,soil,shore,{stone,dab},bush) {
    const {rng}=w;
    const mat=stone(w.mat('stone',0xfff9f2,1,1,'granite'),true);
    const groups=Array.from({length:10},()=>[]);
    const o=new T.Object3D(),tints=[0x9b9289,0xb4a499,0xa59d9f,0x938982,0xd0bca6,0xb6adaa];
    function rock(x,y,z,a,b,d,angle=0,laid=false) {
        o.position.set(x,y,z);
        o.rotation.set((rng()-.5)*(laid?.06:.43),angle,(rng()-.5)*(laid?.05:.34),'YXZ');
        o.scale.set(a,b,d);
        o.updateMatrix();
        const color=new T.Color(tints[Math.floor(rng()*tints.length)]);
        const fine=a>=.52 && z>=-6 && z<=21 && abs(x)<=14;
        groups[fine ? Math.floor(6*rng()) : 6+Math.floor(4*rng())].push({matrix:o.matrix.clone(),color});
        dab(x,z,max(a,d)*1.71,2,1.16);
        if(b>.49 && y+b>soil(x,z)+.32) w.block(x,z,a*1.41,d*1.41,y-b,y+b);
    }
    // Scatter along the actual water contour, so both sides of the inlet
    // and the mound behind the viewing lantern carry the same revetment.
    const occupied=[];
    for(let i=0;i<7800;i++) {
        const x=rng()*29-11.9,z=rng()*33-8.7,d=shore(x,z);
        if(abs(d)>.41 || abs(z)<1.24 || abs(x)<1.9 && z>20) continue;
        const r=.26+.55*rng()**1.35;
        if(occupied.some(p=>(p.x-x)**2+(p.z-z)**2<(.71*(p.r+r))**2)) continue;
        occupied.push({x,z,r});
        const dx=shore(x+.04,z)-d,dz=shore(x,z+.04)-d,a=Math.atan2(dx,dz);
        const h=max(.14,soil(x,z),soil(x+.43*sin(a),z+.43*cos(a)));
        const b=max(.28,h*.43+.115+rng()*.19);
        rock(x,b-.31,z,r*1.27,b,r*.87,a);
        if(rng()<.72) {
            const u=x+.5*sin(a),v=z+.5*cos(a);
            rock(u,soil(u,v)-.345,v,.35+r*.54,r*.54+.14,.37+r*.38,a+.34);
            if(rng()<.6) bush(u+.37*sin(a),v+.37*cos(a),r*.66+.27);
        }
        if(rng()<.76) rock(x-r*sin(a),.025,z-r*cos(a),r*.57,r*.34,r*.43,a);
    }
    // The hall sits on three receding courses laid roughly to the batter
    // of the earthwork. Break the bond at the stair and on the corners.
    for(let j=0;j<4;j++) for(let k=0;k<3;k++) {
        const angle=.64+PI*.5*j,v=4.18-k*.42;
        let u=-v;
        while(u<v) {
            const span=.83+rng()*.78;
            if(j!==0 || abs(u+span*.5)>1+span*.41) {
                const x=-5+cos(angle)*(u+.5*span)+sin(angle)*v;
                const z=-3-sin(angle)*(u+.5*span)+cos(angle)*v;
                rock(x,1.43+k*.56,z,.60*span,.41+rng()*.095,.61,angle,true);
                if(!k && rng()<.78) bush(x+sin(angle)*.62,z+cos(angle)*.62,.52+.35*rng());
            }
            u+=span;
        }
    }
    for(const [x,z,r] of [[-4.42,2.81,1.04],[-3.52,3.63,.69],[-6.43,3.24,.81],[-7.59,3.53,.82],
        [-6.56,12.27,.72],[-5.39,12.58,.42],[-6.61,11.62,.43],[12.8,2.65,.72],[14,4.64,1.2]]) {
        rock(x,soil(x,z)+r*.24,z,r,.88*r,r*.79,rng()*PI);
    }
    groups.forEach((poses,i)=>batch(w,granite(i*7.1,w.ultra && i<6 ? 16 : 9),mat,poses));
}

// Kasuga's tall baluster and yukimi's squat tripod share the same firebox.
// Flute the canopy along six hips and let the eaves lift at each arris.
function lamps(w,soil,{stone,dab}) {
    const granite=stone(w.mat('stone',0xb9b7b5,1,1,'toro'),true);
    const grille=stone(w.mat('stone',0x7a6d5e,1,1,'screen'));
    const washi=w.texture('paper',1,1,true);
    const wick=new T.MeshLambertMaterial({color:0xffe9c6,emissive:0xffba5a,map:washi,emissiveMap:washi});
    const bulb=new T.MeshLambertMaterial({color:0x8e8a72,emissive:0xffd377});
    w.glow(wick,0,7.9);
    w.glow(bulb,0,9.8);
    const lights=[];
    const tall=[],low=[];
    function turned(profile,instances,cap=false) {
        const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48);
        const p=g.attributes.position,uv=g.attributes.uv;
        for(let i=0;i<p.count;i++) {
            const x=p.getX(i),z=p.getZ(i),r=hypot(x,z);
            const a=2*PI*uv.getX(i);
            const rib=cap?pow(.5+.5*cos(6*a),4):0;
            const k=1+rib*.057+.012*sin(11*a+profile[i%profile.length][1]*34);
            p.setXYZ(i,x*k,p.getY(i)+r*r*.068*rib,z*k);
            uv.setXY(i,uv.getX(i)*2.1,p.getY(i)*1.13+r*.83);
        }
        g.computeVertexNormals();
        batch(w,g,granite,instances);
    }
    const layout=[
        [-5.87,11.71,.97],[-5.94,3.95,.87],[.22,2.08,.74],[13.4,4.23,.87,1],
        [10.8,22,.93,1],[16.8,12,1],[4.32,24.85,.93],[-4.32,24.85,.93],
        [-6.76,18.55,1,1],[-14,8,.92],[-2,-8.6,.94],[11.1,-8.84,.81,1],
        [-3.47,31.28,.93,1],[3.47,31.28,.93,1],[19,-2,.89],[-19,23.7,1],
        [-13,30.1,.88],[13.6,30.1,.88],[16.4,19,1],[-10.7,-2.3,.92]
    ];
    for(const [x,z,s,short] of layout) {
        const y=soil(x,z)-.039;
        const h=short?.82:1.28;
        const base=y+(h-1.28)*s;
        const heading=.22+sin(x*4)*.34;
        const matrix=new T.Matrix4().makeRotationY(heading).scale(new T.Vector3(s,s,s)).setPosition(x,base,z);
        (short?low:tall).push({matrix});
        if(short) for(let j=0;j<3;j++) {
            const a=heading+j*2*PI/3;
            const at=(r,u)=>[x+r*s*sin(a),y+u*s,z+r*s*cos(a)];
            w.beam(granite,at(.39,-.21),at(.23,.45),.119*s,.098*s,14);
        }
        const box=(m,u,v,d,a,b,c,angle=heading)=>{
            w.box(m,x+s*(u*cos(angle)+d*sin(angle)),base+v*s,
                z+s*(d*cos(angle)-u*sin(angle)),a*s,b*s,c*s,0,angle);
        };
        box(wick,0,1.28,0,.314,.377,.314);
        for(let i=0;i<4;i++) {
            const a=heading+i*PI/2;
            box(granite,.193,1.285,.193,.089,.469,.089,a);
            for(let j=-2;j<=2;j++) box(grille,.052*j,1.285,.168,.013,.414,.014,a);
            for(let j=-1;j<=1;j++) box(grille,0,1.285+j*.093,.171,.316,.012,.015,a);
        }
        lights.push([x,y+h*s,z,1.85*s]);
        dab(x,z,3.1*s,0,.37);
        dab(x,z,1.61*s,2,1);
        w.block(x,z,.61*s,.61*s,y-.16,y+(h+.8)*s);
    }
    turned([[.41,-.37],[.43,.07],[.424,.116],[.38,.13],[.357,.204],[.21,.264],
        [.206,.292],[.223,.301],[.223,.347],[.156,.381],[.163,.732],[.18,.754],
        [.179,.778],[.153,.797],[.155,.88],[.243,.932],[.271,.971]],tall);
    turned([[0,.844],[.21,.852],[.345,.92],[.394,.964],[.391,1.025],[.373,1.04],[.346,1.065],
        [.275,1.073],[.267,1.106],[0,1.11]],tall.concat(low));
    for(const [poses,r] of [[low,.72],[tall,.528]]) {
        turned([[0,1.456],[.282,1.456],[.29,1.486],[.298,1.536],[r*.91,1.541],
            [r,1.576],[r*.99,1.606],[r*.805,1.625],[r*.62,1.672],[r*.37,1.747],
            [.13,1.801],[.143,1.84],[.105,1.872],[.076,1.896],[.088,1.931],
            [.103,1.966],[.099,1.997],[.064,2.027],[.018,2.071],[0,2.108]],poses,true);
    }
    for(const [x,z] of [[-7.84,4],[-3.54,4.08],[-6.9,12.21],[.59,2.69],[12.81,2.1],[11.82,4.5],
        [4.98,-8.9],[1.18,-7.42],[-10,2.4],[-13.3,18.88],[17,16.26],[16.84,9],[-16,11],
        [-7,24.8],[7,24.8],[-2.67,32.34],[2.67,32.34],[-11.6,-4],[16,-9],[-17,28],[16,31]]) {
        const y=soil(x,z);
        if(y<.17) continue;
        w.beam(grille,[x,y-.28,z],[x,y+.245,z],.08,.105,16);
        w.beam(bulb,[x,y+.245,z],[x,y+.262,z],.086,.086,16);
        dab(x,z,3.48,0,.42);
        dab(x,z,1.38,0,.73);
        lights.push([x,y+.28,z,1.92]);
    }
    const halo=new T.ShaderMaterial({
        uniforms:{lamps:w.lampMix},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
        vertexShader:`
            varying vec2 st;
            void main(){
                st=2.*uv-1.;
                vec4 p=modelViewMatrix*instanceMatrix[3];
                p.xy+=position.xy*instanceMatrix[0].x;
                p.z+=.23;
                gl_Position=projectionMatrix*p;
            }`,
        fragmentShader:`
            uniform float lamps;
            varying vec2 st;
            void main(){
                float r=length(st);
                float a=(1.-smoothstep(.47,1.,r))*(1.12*exp(-13.*r)+.23*exp(-4.6*r));
                gl_FragColor=vec4(1.,.46,.096,a*lamps*lamps);
            }`
    });
    batch(w,new T.PlaneGeometry(),halo,lights.map(([x,y,z,s])=>({
        matrix:new T.Matrix4().makeScale(s,s,s).setPosition(x,y,z)
    })),false);
}

// Individual waxy leaves, with a lighter folded edge and branching veins.
// A single cutout lets the nearest azaleas carry several thousand shoots.
function azalea(w) {
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=384;
    const ctx=sheet.getContext('2d');
    const stroke=(x,y,a,b,r,tint)=>{
        ctx.strokeStyle=tint;
        ctx.lineWidth=r;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(a,b);
        ctx.stroke();
    };
    stroke(184,390,196,86,6,'#696444');
    for(const [x,y,a,l,b] of [[185,352,-1.39,129,33],[186,336,1.12,154,36],
        [187,296,-.91,159,41],[188,263,.66,143,41],[190,211,-1.2,153,39],
        [192,185,1.13,135,36],[193,159,-.49,130,35],[194,134,.33,116,33]]) {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(a);
        ctx.scale(b,l);
        const pigment=ctx.createLinearGradient(-1,0,1,0);
        pigment.addColorStop(0,'#9eb398');
        pigment.addColorStop(.47,'#758765');
        pigment.addColorStop(.56,'#b7c5a5');
        pigment.addColorStop(1,'#859a78');
        ctx.fillStyle=pigment;
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.bezierCurveTo(-.63,-.19,-1.41,-.91,-.08,-1);
        ctx.bezierCurveTo(1.31,-.94,.7,-.26,0,0);
        ctx.fill();
        ctx.clip();
        stroke(0,0,-.08,-.95,.026,'#c1c59a');
        for(let j=0;j<8;j++) for(const k of [-1,1])
            stroke(-j*.008,-j*.1,k*.9,-j*.1-.33,.01,'#a4ae83');
        ctx.restore();
    }
    // Darken the tucked-in shoots and leave only the tips in the lamp spill.
    const shade=ctx.createLinearGradient(0,88,0,384);
    shade.addColorStop(0,'rgba(7,21,15,0)');
    shade.addColorStop(1,'rgba(7,21,15,.58)');
    ctx.globalCompositeOperation='source-atop';
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,384,384);
    const leaves=new T.CanvasTexture(sheet);
    leaves.colorSpace=T.SRGBColorSpace;
    w.externalMaps.push(leaves);
    return leaves;
}

function topiary(w,soil,shore,{stone,dab},lanes) {
    const {rng}=w;
    const domes=[],sprigs=[],o=new T.Object3D();
    const mat=stone(w.mat('moss',0x799866,1,1,'azalea'));
    mat.vertexColors=true;
    const g=new T.SphereGeometry(1,13,8);
    const p=g.attributes.position,colors=[];
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const k=.15+.67*smoothstep(y,-.12,.98);
        colors.push(k,k,k);
        // Extend the shaded root skirt into the sloping bank.
        p.setXYZ(i,x,y+.11*cos(4*x+z)*sin(z*5)+.76*min(0,y),z);
    }
    g.computeVertexNormals();
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    function bush(x,z,r) {
        const y=soil(x,z);
        if(y<.26 || abs(x)<2 && z>21 || abs(z)<1.46 && x>-.62 && x<15) return;
        if(lanes.some(p=>(x-p.x)**2+(z-p.z)**2<(.74+.93*r)**2)) return;
        const depth=r*(.69+rng()*.34),h=r*(.49+.46*rng());
        o.position.set(x,y+.018,z);
        o.scale.set(r,h,depth);
        o.rotation.set(0,0,0);
        o.updateMatrix();
        const color=new T.Color().setHSL(.232+rng()*.056,.38+rng()*.24,.192+rng()*.121);
        domes.push({matrix:o.matrix.clone(),color:color.clone().multiplyScalar(1.68)});
        dab(x,z,r*1.86,2,1.49);
        const count=(w.ultra?198:76)*r*r;
        for(let j=0;j<count;j++) {
            const a=rng()*PI*2,f=rng(),b=Math.sqrt(1-f*f);
            const u=cos(a)*b,v=sin(a)*b;
            o.position.set(x+r*u,y-.009+h*(f+.11*cos(4*u+v)*sin(v*5)),z+depth*v);
            o.rotation.set(.19+rng()*.85,1.57-a+(rng()-.5)*1.21,(rng()-.5)*1.87,'YXZ');
            o.scale.setScalar(.108+.075*rng());
            o.updateMatrix();
            const tint=j%37?color.clone().multiplyScalar((.92+1.68*rng())*(.6+.58*f)):
                new T.Color(j%2?0xb36383:0xa43a59);
            if(hypot(x+5,z-11)<6 || j%3===0) sprigs.push({matrix:o.matrix.clone(),color:tint});
        }
    }
    function plant() {
        for(let i=0;i<228;i++) {
            const a=rng()*2*PI;
            let x=2+cos(a)*(16+rng()*6),z=9+sin(a)*(15+rng()*6);
            if(shore(x,z)<1.25 || (abs(x)<4 && z>0) || abs(z-26)<1.42 ||
              abs(z)<2 && x>0 || abs(x-19)<1 || abs(x+16)<1.3) continue;
            bush(x,z,.42+rng()*.93);
        }
        for(const [x,z,r] of [[-7,3.84,.89],[-5.33,3.53,.65],[-3.26,3.27,.69],[-2.56,3.87,.43],
            [.62,3.41,.54],[-7.05,11.33,.83],[-6.53,12.89,.43],[-5.3,10.76,.46],
            [13.7,3.2,.77],[13.5,3.8,.68],[-11,20,.9],[12,4.8,.85]]) bush(x,z,r);
        for(const s of [-1,1]) for(let i=0;i<13;i++) bush(s*(3.4+rng()*3.6),26.94+rng()*5.36,.53+.62*rng());
        batch(w,g,mat,domes);
        const blades=new T.PlaneGeometry(1,1,2,1).translate(0,.5,0);
        blades.attributes.position.setZ(1,.16);
        blades.attributes.position.setZ(4,.053);
        blades.computeVertexNormals();
        const leaf=stone(new T.MeshLambertMaterial({side:T.DoubleSide,map:azalea(w),alphaTest:.34}));
        batch(w,blades,leaf,sprigs,false);
    }
    return {bush,plant};
}

function paths(w,soil,{stone,dab}) {
    const stoneMat=stone(w.mat('stone',0xb7b1ac,1,1,'walk'));
    let seed=396;
    const rng=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const o=new T.Object3D();
    const slabs=[],lanes=[];
    // Each slab follows the slope at its centre; sink the bottom into the
    // earth to leave a continuous edge where the path bends.
    function set(x,z,a,width,depth,height) {
        const y=soil(x,z);
        if(y<.25) return;
        const h=(u,v)=>soil(x+cos(a)*u+sin(a)*v,z-sin(a)*u+cos(a)*v);
        const slope=(h(0,-.24)-h(0,.24))/.48;
        const bank=(h(.24,0)-h(-.24,0))/.48;
        const thickness=.39;
        o.rotation.set(Math.atan(slope),a,Math.atan(bank),'YXZ');
        o.position.set(x,y+height-thickness*.5,z);
        o.scale.set(width,thickness,depth);
        o.updateMatrix();
        slabs.push({matrix:o.matrix.clone(),color:new T.Color().setScalar(.64+.33*rng())});
        dab(x,z,1.05,2,.28);
    }
    for(let i=0;i<17;i++) for(let j=-1;j<=1;j++) set(j*1.04,24.38+i*.68,0,1.027,.667,.054);
    for(const s of [-1,1]) {
        const points=s===1?[[1.44,26],[9,27.21],[15.54,23.3],[19.8,16],[20,8],[17,0],[12,0]]:
            [[-1.44,26],[-7.42,26],[-15.26,21],[-16.56,13],[-17,6],[-13,-1],[-12,-6],[-8,-9]];
        const path=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
        const count=Math.round(path.getLength()/.74);
        for(let j=0;j<count;j++) {
            const t=(j+.5)/count,p=path.getPointAt(t),d=path.getTangentAt(t);
            lanes.push(p);
            set(p.x,p.z,Math.atan2(d.x,d.z)+.06*(rng()-.5),1.23+rng()*.33,.68,.069);
        }
    }
    for(let i=0;i<4;i++) set(.82-.59*i,0,0,.576,1.69,.041);
    for(let i=0;i<4;i++) set(-.94,1.067+i*.47,0,1.38,.452,.047);
    batch(w,w.chamferBoxGeo(1,1,1,{bevel:.043,segments:2}),stoneMat,slabs);
    return lanes;
}

// Clumps of arching sedge in the joints of the retaining stones.
// Give each blade a spine and an independently bending, tapered tip.
function verge(w,soil,shore,{stone,dab}) {
    let seed=708;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const verts=[],tints=[],triangles=[];
    function tuft(x,z,y,size) {
        const blades=w.ultra?36:20;
        for(let i=0;i<blades;i++) {
            const a=rand()*2*PI,l=size*(.4+.78*rand());
            const dx=cos(a),dz=sin(a),height=.84+.75*rand();
            const gold=rand();
            for(let j=0;j<=4;j++) {
                const f=j*.25;
                const width=(1.01-f*f)*.026*l;
                const k=verts.length/3;
                const r=l*(.061+f*(.49+.28*f));
                const h=y+l*(height*f-.89*f*f)-.027;
                const v=(.32+.68*gold)*(.18+f);
                for(const side of [-1,1]) {
                    verts.push(x+dx*r+side*dz*width,h-width*side*.51,z+dz*r-side*dx*width);
                    tints.push(.091*v,.168*v,.059*v);
                }
                if(j) triangles.push(k-2,k,k-1,k-1,k,k+1);
            }
        }
        dab(x,z,size*1.17,2,.71);
    }
    for(let i=0;i<1120;i++) {
        const x=rand()*28-11,z=rand()*33-8,d=shore(x,z);
        if(d<.36 || d>2.06 || abs(z)<1.61 || (abs(x)<2 && z>20) || (abs(x+.94)<.84 && z<3)) continue;
        tuft(x,z,soil(x,z),.24+rand()*.39);
    }
    for(const [x,z] of [[-6.48,12.61],[-5.92,12.04],[-5.46,12.09],[-5.32,12.98],[-4.68,13.31],
        [-7.18,12.4],[-6.3,11.73],[.51,-.92],[-.19,1.87],[-2,3.21],[12.59,2.81]]) {
        for(let j=0;j<4;j++) {
            const u=x+(rand()-.5)*.4,v=z+(rand()-.5)*.4;
            tuft(u,v,soil(u,v),.31+rand()*.37);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    const leaves=stone(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
    w.mesh(g,leaves,false,true);
}

export function garden(w,soil,shore) {
    const field=illumination(w);
    const grid=new T.PlaneGeometry(54,55,254,258).rotateX(-PI/2).translate(0,0,11);
    const p=grid.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,soil(p.getX(i),p.getZ(i)));
    grid.computeVertexNormals();
    const terrain=field.stone(w.mat('moss',0x717a53,24,24,'bed'),false,true);
    w.mesh(grid,terrain,false,true);
    const lanes=paths(w,soil,field);
    const {bush,plant}=topiary(w,soil,shore,field,lanes);
    lamps(w,soil,field);
    stones(w,soil,shore,field,bush);
    plant();
    verge(w,soil,shore,field);
    for(const [x,z] of [[-7.7,12],[13.6,1.5],[-12,3],[-14,17],[17,11],[-8,24],[9,25]]) {
        field.dab(x,z,5.2,1,.68);
        field.dab(x,z,3,2,1);
    }
    field.dab(-5,-3,7,2,1.5);
    for(const [x,z,r,power] of [[-5.88,13.59,3.4,.46],[-6.74,10.1,2,.49],
        [-2.39,4.92,2.2,.54],[.11,-1.8,2.7,.7],[-1.81,-.18,2.7,.36],
        [-1.03,2.64,1.8,.53],[14,4.58,2.73,.88],[12.68,4.26,2,.66],
        [-7.09,4.84,2.8,.62],[.1,33,4,.54],[.1,36.6,4.41,.64],
        [4,26,2.8,.33],[-4,26,2.8,.33],[13,24,4,.5],[-12,24,4,.49],
        [19,17,3,.52],[20,7,3,.46],[-16,14,4,.48],[-16,6,3.4,.45],
        [-4.11,1.28,2.5,.52],[-8,2.8,2.31,.52],[-6.26,13.78,2.53,.39]]) field.dab(x,z,r,0,power);
}
