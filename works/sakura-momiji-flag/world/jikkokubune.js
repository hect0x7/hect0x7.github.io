import * as T from 'three';
import { MeshData, limb, agedBark } from './flora.js?v=89';

const { PI, cos, sin } = Math;
const up = new T.Vector3(0,1,0);
const grip = [-.845,.912,3.095];
const oarLength=1.41;

// Build each rigid part in boat coordinates. Planks and roof panels have
// sharp edges, while a continuous ring of vertices rounds the cloth and faces.
function workshop() {
    const data=new MeshData(), pigment=new T.Color();
    const sections=[];
    const section=name=>sections.push({name,start:data.indices.length});
    function panel(color,a,b,c,d,grain=0) {
        const first=data.positions.length/3;
        pigment.setHex(color);
        for (const p of [a,b,c,d]) {
            const [x,y,z]=p;
            data.vertex(new T.Vector3(x,y,z),up,
                grain===0 ? x+y : grain===1 ? y+z : x+z,
                grain===0 ? z*.55 : grain===1 ? x*.58 : y,
                pigment.r,pigment.g,pigment.b);
        }
        data.indices.push(first,first+1,first+2,first,first+2,first+3);
    }
    function plank(color,x,y,z,width,height,depth,tilt=0) {
        const point=(i,j,k)=>[x+.5*(i*width*cos(tilt)-j*height*sin(tilt)),
            y+.5*(i*width*sin(tilt)+j*height*cos(tilt)),z+k*depth*.5];
        const a=point(-1,-1,-1),b=point(1,-1,-1),c=point(1,1,-1),d=point(-1,1,-1);
        const e=point(-1,-1,1),f=point(1,-1,1),g=point(1,1,1),h=point(-1,1,1);
        const axis=depth>Math.max(width,height) ? 0 : width>height ? 1:2;
        panel(color,a,d,c,b,1); panel(color,e,f,g,h,1);
        panel(color,a,e,h,d,axis); panel(color,b,c,g,f,axis);
        panel(color,d,h,g,c,axis); panel(color,a,b,f,e,axis);
    }
    function turned(color,origin,profile,n=10,cut) {
        const point=new T.Vector3(), offset=new T.Vector3(...origin);
        for (const [j,[y,rx,rz=rx,dz=0,value=1,bend=0]] of profile.entries()) {
            const start=data.positions.length/3;
            // The boatman's coloured sash is woven into the coat surface.
            // Two close vertex pairs define each edge. The stripe meets
            // the matching collar and belt without a floating end panel.
            const u=T.MathUtils.clamp(.107-.544*(y-.63),.03-rx,rx-.03);
            const near=cut && Math.acos((u+.026)/rx), far=cut && Math.acos((u-.026)/rx);
            for(let i=0;i<n;i++) {
                let angle=i*PI*2/n, dark=false;
                if(cut) {
                    const k=Math.min(n-i,i);
                    angle=k<=7 ? k*near/7 : k<=10 ? T.MathUtils.lerp(near+.008,far-.008,(k-8)/2)
                        : far+(k-11)*(PI-far)/7;
                    if(i>18)angle=-angle;
                    dark=cut==='sash' && (k>=8 && k<=10 || j<2 || j>=profile.length-3);
                }
                pigment.setHex(dark?0x232535:color).multiplyScalar(value);
                point.set(rx*cos(angle),y-rz*sin(angle)*sin(bend),rz*sin(angle)*cos(bend)+dz);
                data.vertex(point.add(offset),up,cos(angle),y,pigment.r,pigment.g,pigment.b);
                if(!j) continue;
                const a=start+i,b=start+(i+1)%n;
                data.indices.push(a-n,a,b,b,b-n,a-n);
            }
        }
    }
    // Sweep one surface around a rounded elbow. The sleeve and wrist share
    // their boundary ring; two capped cylinders would cut a sawtooth seam.
    function sleeve(color,skin,shoulder,elbow,hand,sculling) {
        const a=new T.Vector3(...shoulder), b=new T.Vector3(...elbow), c=new T.Vector3(...hand);
        const upper=b.clone().sub(a).normalize(), lower=c.clone().sub(b).normalize();
        const u=new T.Vector3().crossVectors(upper,lower).normalize();
        const bend=new T.QuadraticBezierCurve3(b.clone().addScaledVector(upper,-.098),b,
            b.clone().addScaledVector(lower,.102));
        let previous;
        function ring(p,axis,r,stitch=true) {
            const v=new T.Vector3().crossVectors(u,axis);
            const start=data.positions.length/3;
            for(let j=0;j<12;j++) {
                const angle=PI*j/6;
                const point=p.clone().addScaledVector(u,r*cos(angle)).addScaledVector(v,r*sin(angle));
                data.vertex(point,up,0,0,pigment.r,pigment.g,pigment.b);
                if(stitch && previous!==undefined) {
                    const k=(j+1)%12;
                    data.indices.push(previous+j,start+j,start+k,start+k,previous+k,previous+j);
                }
            }
            previous=start;
        }
        pigment.setHex(color);
        for(const [d,r] of [[-.061,.001],[-.043,.051],[-.012,.072],[.012,.076]])
            ring(a.clone().addScaledVector(upper,d),upper,r);
        for(let i=0;i<=6;i++) ring(bend.getPoint(i/6),bend.getTangent(i/6),.073);
        ring(c.clone().addScaledVector(lower,-.069),lower,.052);
        const wrist=c.clone().addScaledVector(lower,-.057);
        ring(wrist,lower,.052);
        ring(wrist,lower,.035);
        section(sculling?'grip':'hand');
        pigment.setHex(skin);
        ring(wrist,lower,.035,false);
        for(const [d,r] of [[-.027,.045],[.012,.05],[.037,.041],[.052,.012],[.053,0]])
            ring(c.clone().addScaledVector(lower,d),lower,r);
    }
    function mesh(map) {
        const geometry=data.geometry();
        geometry.computeVertexNormals();
        const material=new T.MeshLambertMaterial({map:map||null,side:T.DoubleSide,vertexColors:true});
        const object=new T.Mesh(geometry,material);
        if(sections.length)geometry.userData.sections=sections;
        // The sun's depth map is static between lighting changes. Moving boats
        // receive the bridge's shadow but must not leave a baked ghost behind.
        object.receiveShadow=true;
        return object;
    }
    return {panel,plank,turned,sleeve,mesh,section};
}

function launch(w) {
    const wood=workshop(), {panel,plank}=wood, people=workshop();
    const trim=0xe7d6ad, oak=0x875137, umber=0x523528, bronze=0x352d24;
    // Keel to gunwale, mirrored across the centreline. Both ends have solid
    // transoms matching the last section, including the part under water.
    const stations=[[-3.81,.12,.81],[-3.24,.67,.63],[-2.58,.91,.55],[-1.5,1,.51],
        [.39,1.02,.5],[2.25,.99,.52],[3.17,.94,.565],[3.75,.824,.604]];
    const boards=[0x33251f,0x543831,0x84533b,0x57372a,0x98664c,0x68432d,trim,0xbba07e,oak];
    const ribs=stations.map(([z,r,h])=>[[.64*r,-.26],[.79*r,.013],[.87*r,h*.40],
        [.89*r,h*.45],[.97*r,h-.094],[.986*r,h-.066],[r+.034,h-.063],
        [r+.034,h],[r-.066,h],[r-.116,.101]].map(([x,y])=>[x,y,z]));
    for(const s of [-1,1]) {
        const side=ribs.map(row=>row.map(([x,y,z])=>[s*x,y,z]));
        for(let i=1;i<side.length;i++) {
            const a=side[i-1],b=side[i];
            boards.forEach((color,j)=>panel(color,a[j],a[j+1],b[j+1],b[j]));
            for(const k of [0,9]) panel(k?oak:umber,a[k],b[k],[0,b[k][1],b[k][2]],[0,a[k][1],a[k][2]]);
        }
        for(const end of [side[0],side.at(-1)]) {
            for(let j=0;j<7;j++) {
                const [x,y,z]=end[j], [u,v]=end[j+1];
                panel(j===6?trim:j===0?umber:oak,[0,y,z],[x,y,z],[u,v,z],[0,v,z],1);
            }
            const [x,y,z]=end[7], dz=z>0?-.1:.09;
            plank(0xb89369,x*.5,y-.055,z+dz*.51,Math.abs(x),.11,.097);
            plank(umber,x*.45,y*.5,z+dz*.63,Math.abs(x)*.89,y-.08,.061);
        }
        for(const z of [-2.59,-1.35,-.05,1.23]) {
            const x=s*.88;
            plank(oak,x,1.26,z,.065,1.63,.076);
            plank(bronze,x,.56,z,.079,.18,.09);
            plank(umber,s*.844,.444,z,.226,.079,.113);
            plank(0xaa8051,x*.80,1.87,z,.065,.52,.061,s*.77);
        }
        // Shallow cambered canopy. A lacquer fascia and narrow reed slats
        // keep the rear open, framing the seated passengers and sculler.
        for(let i=0;i<9;i++) {
            const a=(i+.5)/9, h=2.267-.183*a**1.6;
            plank(i%3?0x51473a:0x685749,s*.554*2*a,h,-.7,.13,.067,4.29,-s*.26*a**.6);
        }
        plank(umber,s*1.092,2.046,-.7,.071,.113,4.34);
        plank(0x9c4027,s*1.055,1.971,-.7,.032,.071,4.29);
        for(let i=0;i<15;i++) plank(trim,s*1.076,1.973,-2.75+i*.291,.01,.058,.071);
        for(const z of [-2.849,1.449]) plank(0x72432b,.554*s,2.17,z,1.14,.115,.055,-s*.16);
    }
    plank(umber,0,2.292,-.7,.096,.066,4.36);
    for(const z of [-2.59,-1.35,-.05,1.23]) plank(0xc79865,0,2.062,z,2.15,.072,.081);
    for(const z of [-1.97,-.71,.52,1.78,3.01]) {
        plank(umber,0,.271,z,1.31,.32,.215);
        plank(0xbc8761,0,.419,z,1.66,.075,.338);
    }
    for(const s of [-1,1]) {
        plank(bronze,.642*s,.332,3.765,.065,.51,.035,-s*.19);
        for(const y of [.176,.47]) plank(0xab977e,s*(.642+.19*(y-.332)),y,3.788,.025,.025,.012);
    }
    passenger(people,-.31,3.01,0x235da4,0x191415,'sculler');
    passenger(people,.36,1.78,0xa1c6b1,0x34231d,'long');
    passenger(people,-.36,1.78,0xf1d8c2,0x312427,'bun');
    passenger(people,.33,.52,0x413c48,0x20191a,'short');
    passenger(people,-.36,-.71,0x96362e,0x2e201d,'long');
    passenger(people,.32,-1.97,0xddac72,0x362827,'short');
    const boat=new T.Group(), grain=w.texture('wood',1,1,true);
    boat.add(wood.mesh(grain),people.mesh());
    boat.name='launch';
    boat.children[0].name='timbers';
    boat.children[1].name='crew';
    const oar=workshop();
    // The butt ends inside the palm, clear of the cuff as the blade rotates.
    oar.turned(0xc48b52,[0,0,0],[[-.027,0],[-.023,.021],[.03,.024],[1.03,.024],
        [1.13,.065,.019],[oarLength-.02,.077,.015],[oarLength,.047,.007],[oarLength,0]],10);
    const sweep=oar.mesh(grain);
    sweep.name='scull';
    sweep.position.fromArray(grip);
    boat.add(sweep);
    return boat;
}

function passenger(body,x,z,coat,hair,style) {
    const {turned,sleeve,section}=body;
    const pilot=style==='sculler', skin=pilot?0xc48059:0xe5ae87;
    const neck=pilot?1.094:style==='long'?1.018:1.046;
    const width=pilot?.252:.209;
    // The seat ends at .4565. Roll a single continuous trouser tube around
    // each knee, share its lowest ring with the shoe, and end the jacket above
    // the highest point of the lap. No hidden leg extends inside the coat.
    section('seat');
    turned(0x353443,[x,0,z],[[.457,.129,.098],[.479,.17,.123],
        [.553,.183,.123],[.609,.174,.118],[.619,.174,.129]],pilot?36:14,pilot && 'seat');
    for(const s of [-1,1]) {
        const a=x+s*.094;
        const cuff=[.203,.055,.058,-.417];
        section('shoe');
        turned(0x29252a,[a,0,z],[[.102,0,0,-.465],[.102,.067,.13,-.465],
            [.146,.071,.131,-.465],[.169,.063,.099,-.442],cuff]);
        section('trousers');
        turned(0x353443,[a,0,z],[cuff,[.212,.062,.064,-.417,.72],[.31,.068,.073,-.409],
            [.434,.073,.071,-.408],[.506,.074,.073,-.377,1,PI/4],[.539,.075,.074,-.303,1,PI/2],
            [.538,.076,.078,-.092,1,PI/2],[.538,.053,.05,0,1,PI/2],[.538,0,0,.039,1,PI/2]]);
        const shoulder=[x+s*(width-.018),neck-.085,z];
        const sculling=pilot && s<0;
        const elbow=sculling ? [-.653,.909,3.037] : [x+s*(width+.029),.774,z-.062];
        const hand=sculling ? grip : [x+s*.131,.687,z-.284];
        section('sleeve');
        sleeve(coat,skin,shoulder,elbow,hand,sculling);
    }
    const jacket=[[.619,.174,.129],[.639,width,.151,0,.62],
        [.641,width,.151],[.653,width*.96,.142],[.705,width*.84,.13],
        [neck-.14,width,.144],[neck-.073,width*.97,.132],[neck-.003,.115,.091,-.025],[neck,.11,.089,-.026],
        [neck+.028,.107,.084,-.028],[neck+.027,.064,.057,-.03]];
    section('coat');
    turned(coat,[x,0,z],jacket,pilot?36:14,pilot && 'sash');
    const face=[x,neck,z-.032];
    section('head');
    turned(skin,face,[[-.021,.064],[.05,.059],[.069,.056,.088,-.031],[.143,.101,.102],
        [.211,.104,.104],[.267,.07,.078],[.29,0]],12);
    for(const s of [-1,1]) {
        turned(0x352525,[x+s*.041,neck+.157,z-.126],[[-.006,.001],[0,.011,.007],[.006,.001]],6);
        turned(skin,[x+s*.096,neck+.133,z-.02],[[-.031,.001],[0,.016],[.031,.001]],6);
    }
    turned(skin,[x,neck+.12,z-.138],[[-.007,.015],[.009,.013,.02],[.035,.003]],6);
    turned(hair,face,[[.049,.067,.06,.048],[.096,.099,.074,.036],[.153,.112,.084,.027],
        [.195,.116,.121],[.245,.107,.115],[.291,.068,.072],[.308,.005]],14);
    section('hair');
    if(style==='long') turned(hair,face,[[-.292,.096,.024,.198],[-.218,.144,.032,.206],
        [-.075,.123,.038,.217],[-.021,.117,.04,.176],[.063,.112,.057,.119],[.184,.101,.082,.029]],12);
    if(style==='bun') turned(hair,face,[[.174,.034,.04,.084],[.236,.077,.067,.11],[.292,.025,.04,.095]]);
    if(pilot) {
        section('hat');
        turned(0xffdf9a,[x,neck+.208,z-.036],[[0,.12,.125],[.01,.302,.302,0,.55],
            [.022,.307],[.035,.288,.288,0,.79],[.042,.282],[.171,.067],
            [.18,.061,.061,0,.73],[.195,.034],[.201,0]],40);
    }
}

// A little aerated water at the transom. Broad waves live on the reflected
// water itself, so these broken crests never replace the reflected image.
function froth(w) {
    const data=new MeshData();
    for(let i=0;i<145;i++) {
        const side=i%2?1:-1, size=.01+.033*w.rng(), depth=.5+6*w.rng();
        const x=side*(1.19+.22*depth+(w.rng()-.5)*.11*depth);
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
            data.vertex(new T.Vector3(x+u*size,.006,3.07+depth+v*size*1.9),up,u,v,depth);
        }
        const j=i*4;
        data.indices.push(j,j+2,j+1,j+2,j,j+3);
    }
    const material=new T.ShaderMaterial({
        uniforms:{time:w.clock},transparent:true,depthWrite:false,vertexColors:true,
        vertexShader:`
            uniform float time;
            varying vec2 st;
            varying float opacity;
            void main(){
                st=uv;
                float phase=3.1*time+color.r*11.7;
                opacity=(.21+.18*cos(phase))*(1.-smoothstep(1.,6.5,color.r));
                vec3 p=position+vec3(.026*sin(phase),0.,.085*sin(phase));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            varying float opacity;
            void main(){
                gl_FragColor=vec4(.74,.86,.79,opacity*(1.-smoothstep(.0,1.,dot(st,st))));
            }`
    });
    return new T.Mesh(data.geometry(),material);
}

// The locks and abutments are static, but the launch can overtake a hovering
// camera. A tapered envelope guides it sideways into the two clear strips
// rather than pushing it along the river. The scull is always on the bank side.
function clearLaunch(eye,x,z,direction,resolve) {
    const aft=(eye.z-z)*direction, side=eye.x-x;
    if(!direction || eye.y>=2.52 || Math.abs(aft)>6.4 || Math.abs(side)>=2.18)return false;
    const {smoothstep}=T.MathUtils;
    let reach=1.29*(1-smoothstep(Math.abs(aft),4.05,6.4));
    if(side*direction<0) {
        const stroke=(1-smoothstep(eye.y,1.13,1.51))*(1-smoothstep(Math.abs(aft-3.5),.77,1.64));
        // The outer camera limit (1.55 + 2.18) also clears the jetty,
        // including the eye radius, when the blade is at full extension.
        reach+=.89*stroke;
    }
    const overlap=reach-Math.abs(side);
    if(overlap<1e-7)return false;
    if(!resolve)return true;
    if(2.52-eye.y<overlap) eye.y=2.52;
    else eye.x=x+(Math.sign(side)||direction)*reach;
}

export function boats(w) {
    const vessel=launch(w), bubbles=froth(w);
    const fleet=Array.from({length:4},(_,i)=>{
        const hull=i?vessel.clone():vessel, foam=i?bubbles.clone():bubbles;
        for(const mesh of hull.children) {
            if(i) mesh.material=mesh.material.clone();
            mesh.material.alphaHash=true;
        }
        w.scene.add(hull,foam);
        return {hull,foam,oar:hull.getObjectByName('scull'),wake:new T.Vector4()};
    });
    const stroke=new T.Vector3(), probe=new T.Vector3();
    function update(t,camera) {
        for(const [i,{hull,foam,oar,wake}] of fleet.entries()) {
            const direction=i%2?-1:1, x=-direction*1.55;
            const along=(i%2?-25.5:5.25)-direction*.82*t+(i>=2?156:0);
            const z=T.MathUtils.euclideanModulo(along+156,312)-156;
            const phase=t*1.93+i*2.1;
            hull.position.set(x,.014*sin(phase),z);
            hull.rotation.set(.004*sin(phase*.67),i%2?PI:0,.012*sin(phase*.87),'YXZ');
            const fade=1-T.MathUtils.smoothstep(Math.abs(z),133,154);
            hull.visible=fade>0;
            for(const mesh of hull.children)mesh.material.opacity=fade;
            foam.position.set(x,0,z);
            foam.rotation.y=hull.rotation.y;
            foam.visible=Math.abs(z-camera.position.z)<54 && hull.visible;
            // Rotate the blade around the boatman's grip. Its tip describes
            // a figure eight, feathering just above the water on the return.
            const dy=-.988-.155*cos(phase*2), dz=.416+.444*sin(phase);
            stroke.set(-Math.sqrt(oarLength**2-dy*dy-dz*dz),dy,dz).normalize();
            oar.quaternion.setFromUnitVectors(up,stroke);
            wake.set(x,z,fade,direction);
            clearLaunch(camera.position,x,z,direction,true);
        }
    }
    update.wakes={value:fleet.map(v=>v.wake)};
    update.occupied=(x,y,z)=>{
        probe.set(x,y,z);
        return fleet.some(({wake})=>clearLaunch(probe,wake.x,wake.y,wake.w,false));
    };
    return update;
}

// Four sprays of lanceolate leaves. All twigs in a spray share a socket at
// the top of the strip. The lower tips are free to move in the wind.
function willowSprays(w) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d'), {rng}=w;
    for(let tile=0;tile<4;tile++) {
        ctx.save();
        ctx.translate(tile*256+128,2);
        for(let j=-3;j<=3;j++) {
            const reach=(964-rng()*(j?244:21))*(1-.047*Math.abs(j)), phase=rng()*PI*2;
            const x=t=>j*25*(1-Math.exp(-6*t))+t*16*sin(phase+8*t)+5*sin(12*t);
            ctx.lineWidth=2;
            ctx.strokeStyle='#685f31';
            ctx.beginPath();
            for(let k=0;k<30;k++) ctx.lineTo(x(k/29),reach*k/29);
            ctx.stroke();
            for(let k=1;k<=37;k++) {
                const t=k/37, len=(27+34*rng())*(1-.26*t), width=3.2+rng()*3;
                ctx.save();
                ctx.translate(x(t),reach*t);
                ctx.rotate((.16+.39*rng())*(k%2?1:-1));
                ctx.fillStyle=['#6e9938','#bcd868','#9db844','#c5dd6a','#81a641'][Math.floor(rng()*5)];
                ctx.beginPath();
                ctx.moveTo(0,0);
                ctx.quadraticCurveTo(-width,len*.43,-width*.57,len);
                ctx.quadraticCurveTo(width*1.52,len*.38,0,0);
                ctx.fill();
                ctx.restore();
            }
        }
        ctx.restore();
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map,alphaTest:.25});
    material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{windTime:w.clock,lightColor:w.sunColor});
        shader.vertexShader='uniform float windTime; uniform vec3 lightColor;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`
                vec3 transformed=position;
                float drop=1.-uv.y;
                float phase=position.x*.84+position.z*.73-position.y*.51;
                transformed.xz+=drop*drop*vec2(.095*sin(1.47*windTime+phase),.14*cos(windTime+phase));
                vColor.rgb*=.29+.79*lightColor;
            `);
    };
    return material;
}

export function willows(w,positions) {
    if(!positions.length) return;
    const bark=new MeshData(), leaves=new MeshData(), {rng}=w;
    for(const {x,y,z,side} of positions) {
        bark.ground=y;
        const p=(u,h,v)=>new T.Vector3(x-u*side,y+h,z+v);
        const seed=rng()*PI*2, drift=.38*sin(seed), height=5.5+1.75*rng();
        const fork=p(.29,1.83,.4*drift), heart=p(.53,3.02,drift), top=p(.43,height*.79,0);
        limb(bark,[p(0,-.24,0),p(.06,.23,0),p(.08,1.12,.21*drift),fork,heart,top],
            [.46,.312,.249,.21,.139,.053],9);
        w.block(x-.1*side,z,.55,.55,y-.3,y+1.28);
        w.block(x-.36*side,z+drift*.66,.43,.45,y+1.17,y+3.2);
        for(let i=0;i<17;i++) {
            const a=i?seed+i*2.4:.26*sin(seed);
            const reach=Math.min(3.34,Math.abs(x)-4.31);
            const extent=i<14 ? 1 : .27;
            const u=cos(a)*(cos(a)>0?reach:1.38)*(.97+(rng()-.95)*(i?.37:.04))*extent;
            const tip=p(u,height*(.59+.32*i/14),2.18*sin(a)*(.72+.28*rng())*extent);
            const root=i<5?fork:i<10?heart:top;
            const mid=root.clone().lerp(tip,.82);
            mid.y=tip.y+1.26+.68*rng();
            const arc=new T.QuadraticBezierCurve3(root,mid,tip).getPoints(5);
            limb(bark,arc,[.103-.003*i,.064,.045,.029,.015,.007],5);
            for(let j=0;j<6;j++) {
                const index=2+j*.6, k=Math.min(4,Math.floor(index));
                const joint=arc[k].clone().lerp(arc[k+1],index-k), start=joint.clone();
                start.x+=.18*sin(j*2.4);
                start.z+=.14*cos(j*2.4);
                start.y+=.13+.095*cos(j*4.3+a);
                limb(bark,[joint,start],[.017,.005],3);
                const overWater=Math.abs(start.x)<5.25;
                const bottom=overWater?.03+1.1*rng():y+2.01+.47*rng();
                const length=.55+.45*rng();
                const drop=!i&&j===5 ? start.y-.07 : (start.y-bottom)*length;
                const azimuth=2*PI*rng(), tile=Math.floor(4*rng());
                const width=.42+.19*rng(), br=leaves.positions.length/3;
                const shade=.49+.59*rng();
                for(let k=0;k<=5;k++) {
                    const t=k/5, b=shade*(1+.26*t), curve=1-Math.exp(-6*t);
                    for(let h=0;h<2;h++) {
                        const q=start.clone();
                        q.x+=width*(2*h-1)*cos(azimuth)-side*curve*.19;
                        // Reserve the oar's swept width, including wind sway.
                        q.x=side*Math.max(3.86,side*q.x);
                        q.z+=width*(2*h-1)*sin(azimuth)+curve*.125*sin(a+4*t);
                        q.y-=drop*t;
                        leaves.vertex(q,up,(tile+h*.992+.004)*.25,1-t,b,b,b);
                    }
                    const m=br+2*k;
                    if(k) leaves.indices.push(m-2,m-1,m,m,m-1,m+1);
                }
            }
        }
    }
    w.mesh(bark.geometry(),agedBark(w));
    w.mesh(leaves.geometry(),willowSprays(w),true,false);
}
