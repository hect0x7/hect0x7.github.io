import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=89';
import { canopy } from './lakeside-maples.js?v=89';
import { fern } from './groundcover.js?v=89';
import { shrine } from './itsukushima.js?v=89';

const {sin,cos,hypot,max,min,abs,PI,floor}=Math;
const {smoothstep,lerp}=T.MathUtils;
const {Vector3,Color}=T;
const yaw=.775,S=sin(yaw),C=cos(yaw),bank=1.29;
const coast=(u,d,y)=>new Vector3(48-S*u-C*d,y,63-C*u+S*d);
const inland=(x,z)=>C*(48-x)+S*(z-63);
const along=(x,z)=>S*(48-x)+C*(63-z);

function evening(w) {
    w.dome.fragmentShader=`
        uniform vec3 zenith,horizon,sunDir,sunColor;
        uniform sampler2D noiseMap;
        uniform float time;
        varying vec3 ray;
        float cloud(vec2 p){
            return .72*texture2D(noiseMap,p).r+.215*texture2D(noiseMap,p*2.31).g+.065*texture2D(noiseMap,p*5.13).r;
        }
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y),mu=clamp(dot(d,sunDir),0.,1.);
            float warm=smoothstep(.15,.68,1.-sunColor.b)*smoothstep(.03,.26,sunColor.g);
            vec3 sky=mix(horizon,zenith,1.-exp(-h*9.3));
            vec2 st=d.xz/(h+.18)*.187+vec2(.00039,-.00032)*time;
            float veil=cloud(st*.74);
            float body=cloud(st*.635+vec2(.27,.723));
            float cloudLine=.107+.132*(veil-.5);
            float cover=smoothstep(.242,.686,body+.069-.32*smoothstep(.069,cloudLine+.076,h));
            float late=warm*pow(mu,7.);
            sky+=vec3(2.23,.72,.28)*late*exp(-abs(h-.119)*17.);
            sky+=vec3(.41,.33,.57)*veil*pow(mu,4.)*(1.-smoothstep(.061,.27,h));
            sky+=vec3(.48,.36,.28)*smoothstep(.46,.79,cloud(st*1.47))*(.26+late)*smoothstep(.09,.26,h);
            vec3 shadow=mix(zenith*.53,vec3(.093,.078,.136),warm);
            shadow+=vec3(.31,.123,.079)*late*pow(veil,2.);
            float edge=smoothstep(.03,.79,cover);
            vec3 billow=mix(sky+sunColor*(.16+.74*pow(mu,18.)),shadow,edge);
            sky=mix(sky,billow,smoothstep(.01,.44,cover)*smoothstep(0.,.041,h));
            sky+=sunColor*(.083*pow(mu,59.)+.37*pow(mu,1348.)+2.*smoothstep(.99996,.99999,mu))*(1.-edge);
            gl_FragColor=vec4(sky,1.);
        }`;
}

// Islands are independent lobed ridges, with a spur and a tidal apron on
// each side of the spine. Vary both the horizontal and vertical scales.
function islands(w) {
    const data=new MeshData(),p=new Vector3(),n=new Vector3(0,1,0);
    const town=[];
    for(const [cx,cz,length,width,height,axis,phase] of [
        [-418,-132,278,85,35,-.87,.5],[-171,-527,265,129,58,-.33,3],
        [-659,-590,500,151,72,-.83,9],[-1068,-42,567,192,129,1.13,2],
        [-60,-1057,740,231,126,.13,.4],[600,-365,395,128,63,1.35,.8],
        [422,192,208,146,57,-.88,1.4],[-530,415,280,162,81,-.41,2.7],
        [195,1191,697,213,142,.4,.63],[1074,92,698,198,117,1.93,.28]
    ]) {
        const cols=121;
        for(let j=0;j<=12;j++)for(let i=0;i<cols;i++) {
            const u=i/60-1,v=j/6-1;
            const a=u*length+v*width*.146*sin(u*17+phase);
            const b=width*(v*(.746+.18*sin(5.12*u+phase)+.043*cos(u*14.8))*(1-.49*u**4)+.31*sin(3*u+phase));
            const spine=.553+.17*sin(u*4.6+phase)+.14*cos(8.1*u-phase)+.044*sin(19*u+phase)+.012*sin(u*68);
            const y=height*spine*(1-u**4)*(1-abs(v)**1.2)*(.971+.058*w.rng())-2;
            p.set(cx+a*cos(axis)-b*sin(axis),y,cz+a*sin(axis)+b*cos(axis));
            const light=.64+.21*w.rng()+.12*j/12+.51*smoothstep(y,-2,height*.66);
            data.vertex(p,n,0,0,.025*light,.047*light,.078*light);
            // Follow the inshore slope, skipping the wooded headlands.
            if(j===12 && phase<4 && sin(17*u+phase)>-.21) {
                const slope=new Vector3().fromArray(data.positions,data.positions.length-3*(cols+1));
                if(slope.y<.12) continue;
                const home=slope.clone().lerp(p,slope.y/(slope.y+2)*.86);
                const height=1.97+1.07*cos(i*2.24)+3.8*max(0,cos(14*u+phase))**8;
                town.push([home,axis,height,(.72+.19*cos(i*4.23))*length/60]);
            }
            const k=data.positions.length/3-1;
            if(i&&j)data.indices.push(k-cols-1,k-1,k-cols,k-1,k,k-cols);
        }
    }
    const mat=new T.MeshBasicMaterial({vertexColors:true,fog:false});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{zenith:w.sky.zenith,skyTint:w.sunColor});
        shader.fragmentShader='uniform vec3 zenith,skyTint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            float dist=gl_FragCoord.w>0.?1./gl_FragCoord.w:1100.;
            vec3 cool=vec3(.11,.126,.23)*.17+zenith*.081;
            outgoingLight=outgoingLight*(.59+.22*skyTint.b)+cool*smoothstep(210.,1300.,dist);
            #include <opaque_fragment>
        `);
    };
    w.mesh(data.geometry(),mat,false,false);
    const buildings=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({fog:false}),town.length*4);
    const pivot=new T.Object3D(),color=new Color();
    let index=0;
    for (const [base,angle,h,l] of town) {
        function course(dy,height,span,depth,tone) {
            pivot.position.copy(base);pivot.position.y+=dy;
            pivot.rotation.y=-angle;
            pivot.scale.set(span,height,depth);
            pivot.updateMatrix();
            buildings.setMatrixAt(index,pivot.matrix);
            buildings.setColorAt(index++,color.setHex(tone));
        }
        course((h-3)*.5,h+3,l,3.1,h>3?0x524f60:0x3d4052);
        course(h,.27,l+.39,3.54,0x2a3043);
        for(const level of [.39,.83]) course(h*level,.35,l-.27,3.3,0x262d3c);
    }
    w.scene.add(buildings);
}

function height(x,z) {
    const d=inland(x,z),u=along(x,z);
    const join=lerp(52,39,smoothstep(x,5,17));
    const inlet=lerp(z-join,d,smoothstep(x,14,24));
    const bay=lerp(max(26*sin(x*.028)+38,32)+19*cos(x*.046),52,smoothstep(x,-84,-36));
    const shore=x<0 ? z-bay : inlet;
    const ledge=shore+1.29*sin(.23*u+.81)+.35*sin(.52*u)
        -3.83*smoothstep(u,3.5,15)*(1-smoothstep(u,28,48));
    const shallow=-.29-.035*max(0,hypot(x,z)-27)*smoothstep(abs(d+.112*u)+max(0,-u),8,14);
    const beach=.29+.046*sin(x*1.34-z*.38)+.034*cos(.85*z+.13*x);
    const tide=lerp(shallow,beach,smoothstep(ledge,-4.3,1.1));
    const stairwell=2.8*(1-smoothstep(abs(u+5),1.95,2.86));
    const land=lerp(tide,1.144,smoothstep(shore,4.24+stairwell,5.32+stairwell));
    const hills=shore-12+1.87*sin(.098*x-.21*z);
    const peak=108+28*cos(.032*x+.009*z)+35*sin(.026*z-.017*x)+11*sin(x*.045+.043*z);
    const rock=1.73*sin(.24*x+.07*z)+1.58*cos(.133*z-.12*x)+.46*sin(x*.73+z*.21);
    const climb=hills*(.58+.14*cos(x*.027+z*.041)+.083*sin(.091*x-.027*z))+rock;
    const garden=min(max(abs(x-26)-8,abs(z-65)-5),max(abs(x+24)-9,abs(z-60)-6));
    const delta=max(0,lerp(climb,peak+2*rock,smoothstep(hills,79,183)));
    const edge=1-smoothstep(hypot(x,z)+23*sin(.026*x+.017*z),235,382);
    return lerp(-12,land+delta*smoothstep(hills,0,12)*smoothstep(garden,.1,9),edge);
}
function island(w) {
    const axis=(a,b)=>{
        const t=[-471];
        for(const [end,step] of [[a-78,7],[a,2],[b,.76],[b+68,2],[458,7]]) {
            const start=t.at(-1),n=Math.ceil((end-start)/step);
            for(let i=1;i<=n;i++)t.push(lerp(start,end,i/n));
        }
        return t;
    };
    const xs=axis(-44,85),zs=axis(23,105);
    const geom=new T.PlaneGeometry(1,1,xs.length-1,zs.length-1);
    const {position,uv}=geom.attributes,tint=new Color(),sand=new Color(0xa78a70),brown=new Color(0x645139);
    const colors=[];
    for(const z of zs)for(const x of xs) {
        const i=colors.length/3,y=height(x,z);
        uv.setXY(i,x*.33,z*.33);
        position.setXYZ(i,x,y,z);
        tint.copy(sand).multiplyScalar(.59+.43*smoothstep(y,-.18,.68)).lerp(brown,smoothstep(y,.99,1.71));
        const c=.69+.13*sin(.088*x+.13*z)+.21*sin(.035*x-.087*z)+.18*w.rng();
        colors.push(tint.r*c,tint.g*c,tint.b*c);
    }
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({vertexColors:true,map:w.texture('soil',1,1,true)});
    mat.onBeforeCompile=shader=>{
        shader.uniforms.noiseMap=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D noiseMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            float variation=texture2D(noiseMap,vMapUv*.046).r;
            vec3 grains=texture2D(map,vMapUv*.57+.41*variation).rgb;
            vec3 stones=texture2D(map,vMapUv.yx*1.86).rgb;
            diffuseColor.rgb*=(.81+variation)*(.45+1.12*grains+.94*stones);
        `);
    };
    w.mesh(geom,mat,false,true);
    function span(v,t) {
        let a=0,b=t.length-1;
        while(b-a>1){const m=(a+b)>>1;if(t[m]<=v)a=m;else b=m;}
        return a;
    }
    return (x,z)=>{
        const i=span(x,xs),j=span(z,zs),k=i+j*xs.length;
        const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
        const y=i=>position.getY(i);
        return u+v<1?y(k)*(1-u-v)+y(k+1)*u+y(k+xs.length)*v:
            y(k+xs.length+1)*(u+v-1)+y(k+1)*(1-v)+y(k+xs.length)*(1-u);
    };
}

// Stone causeway follows the NE shore. The cut in the retaining wall is
// a continuous, walkable flight of steps down onto the wet sand.
function causeway(w) {
    const {box,rng}=w;
    const stones=[0xcac3b5,0xc6b7a8,0xc4b7a6,0xada091].map(color=>w.paver(color));
    const stone=()=>stones[floor(rng()*4)];
    const brick=(u,d,y,length,depth,h)=>{
        const p=coast(u,d,y-(u>39 && d>5.4?.055:0));
        box(stone(),p.x,p.y,p.z,depth,h,length,0,yaw);
    };
    for(let i=-71;i<43;i++) {
        const u=i+.5;
        const stairs=abs(u+5)<2;
        for(let j=0;j<5;j++) {
            if(stairs&&j<3)continue;
            brick(u,4.5+j,bank-.206-rng()*.009,1,1,.412);
        }
        if(stairs) {
            for(let k=0;k<7;k++)brick(u,3.88+k*.48,.33+k*.152-.39,1,.48,.78);
        } else {
            brick(u,6.5,.048,1,4.93,1.93);
            for(let j=0;j<4;j++) brick(u,4.14-.09*j,1.073-.38*j,.986,.482,.372);
        }
    }
    for(let i=-68;i<=41;i+=6) {
        if(abs(i+5)<4)continue;
        const {x,z}=coast(i,4.61,bank);
        w.lantern(x,bank-.015,z,.81+.08*rng());
    }
    return (x,z)=>{
        const u=along(x,z),d=inland(x,z);
        if(u< -71||u>43)return;
        if(abs(u+5)<2&&d>=3.64&&d<7)return .33+floor((d-3.64)/.48)*.152;
        if(d>=4&&d<9)return bank-(u>39&&d>5.4?.055:0);
    };
}


// An old Acer leans over the beach. The main trunk is set back from
// the tide; the small red sprays touch the water only in reflection.
function maple(w,eye) {
    const wood=new MeshData(),leaves=[],pivot=new T.Object3D();
    const random=(a,b)=>lerp(a,b,w.rng());
    const root=coast(4.9,3.13,0);
    const height=wood.ground=w.soil(root.x,root.z);
    const spine=[coast(4.9,3.13,height-.31),coast(4.91,3.12,height+.41),
        coast(4.58,2.91,eye+.129),coast(4.16,2.72,eye+.61),
        coast(3.32,2.31,eye+1.05),coast(2.96,1.34,eye+1.28),coast(2.9,.39,eye+1.31)];
    roundedLimb(wood,spine,[.267,.216,.171,.158,.105,.069,.035],12);
    for(let j=1;j<spine.length;j++)for(let i=0;i<6;i++) {
        const p=spine[j-1].clone().lerp(spine[j],i/6),r=.42-.052*j;
        w.block(p.x,p.z,r,r,p.y-r*.61,p.y+r*.61);
    }
    const red=[0xb41502,0xd3310b,0x890902,0x961107,0xd92804,0xe74809,0xbc1e08];
    function spray(base,end,scale) {
        const tangent=end.clone().sub(base).normalize();
        const wing=new Vector3(-tangent.z,0,tangent.x).normalize();
        const burgundy=new Color(red[floor(random(0,red.length))]).multiplyScalar(random(.58,1.37));
        limb(wood,[base,end],[.003,.00061],3);
        for(let i=1;i<7;i++)for(const side of [-1,1]) {
            const t=i/6;
            pivot.position.lerpVectors(base,end,t);
            const dir=wing.clone().applyAxisAngle(tangent,1.54*i+random(-.59,.59));
            dir.multiplyScalar(side).addScaledVector(tangent,t*1.03+random(.16,.72));
            dir.y-=random(.08,.67);
            pivot.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,dir.normalize());
            pivot.rotateY(random(0,2*PI));
            pivot.scale.setScalar(scale*random(.073,.113));
            pivot.updateMatrix();
            leaves.push([pivot.matrix.clone(),burgundy.clone().multiplyScalar(random(.56,1.3)*(.62+.61*t))]);
        }
    }
    function branch(base,u,d,h,scale=1,n=8) {
        const from=spine[base],to=coast(u,d,eye+h+(base>=6?.249:base>3?.14:base===3?.197:.341));
        const mid=from.clone().lerp(to,.48);
        mid.y+=random(-.153,.13);mid.z+=random(-.23,.21);
        const thick=from.distanceTo(to)*.009+.007;
        roundedLimb(wood,[from,mid,to],[thick,.48*thick,.002],7);
        const path=new T.CatmullRomCurve3([from,mid,to]);
        for(let i=0;i<n;i++) {
            const t=.24+.759*i/(n-1), k=floor(6*t);
            const p=path.getPoint(k/6).lerp(path.getPoint((k+1)/6),t*6-k);
            const q=p.clone().lerp(to,random(.13,.36));
            q.y+=random(-.216,.177)*(1.22-t);
            q.x+=random(-.2,.25);q.z+=random(-.21,.18);
            if(i===n-1)q.copy(to);
            limb(wood,[p,q],[.006,.0015],4);
            for(let j=0;j<5;j++) {
                const base=p.clone().lerp(q,(j+1)/5),tip=base.clone().addScaledVector(q.clone().sub(p),.29);
                tip.x+=random(-.15,.173);tip.z+=random(-.175,.185);tip.y+=random(-.14,.096);
                spray(base,tip,scale);
            }
        }
    }
    for(const [u,d,h] of [[2.81,-1.06,1.104],[2.44,-.51,.798],[2.39,0,.631],[2.51,.53,.89],
        [2.72,.22,.675],[2.15,-.45,.731],[3.17,-.87,1.06],[3.6,-1.31,1.39]])branch(6,u,d,h);
    for(const [u,d,h] of [[2.63,.73,.81],[3.56,.88,.86],[2.54,.91,.78],
        [3.11,.63,.4],[3.02,.51,.38],[3.72,.71,.53],[3.84,.95,.83]])branch(4,u,d,h);
    for(const [u,d,h] of [[4.12,.78,.223],[4.38,.712,.26],[3.54,1,.21],
        [3.34,.64,.19],[3.05,.54,.41],[3.13,1.15,.61]])branch(3,u,d,h,.9,5);
    for(const [u,d,h] of [[4.31,.84,-.012],[4.29,.46,-.219],[4.06,1.21,.21],
        [3.55,.87,.27],[3.78,.69,.196],[4.74,.78,.162]])branch(2,u,d,h,.89,5);
    for(let i=0;i<13;i++)branch(4,random(2.91,6.37),random(1.82,3.79),random(.27,3.34),1.93,11);
    w.mesh(wood.geometry(),agedBark(w));
    canopy(w,leaves);
}

function woods(w) {
    const {rng,soil,tree}=w;
    const colors=[0x9a3212,0x9c2509,0x984d24,0xcf7d1b,0x992018,0xcaa033,0xba3621,0x76432a];
    const pine=[0x293b2c,0x41472a,0x2c412b,0x365038];
    const pick=a=>a[floor(a.length*rng())];
    for(let i=-66;i<=41;i+=5.46) {
        const {x,z}=coast(i+.91*rng(),9.81+rng(),0);
        if(x<20.1 || (abs(x-26)<12.5 && abs(z-65)<9.2))continue;
        tree('maple',x,soil(x,z)-.095,z,6.72+2.26*rng(),pick(colors),abs(i)<19?2:1);
    }
    for(let z=-14;z<325;z+=5.31)for(let x=-317;x<266;x+=5.17) {
        const a=x+5*rng(),b=z+5*rng(),y=soil(a,b);
        if(y<1.03||hypot(a,b)>268+64*rng())continue;
        const d=inland(a,b);
        if((a>11&&d<12.4)||(a<21&&a>-22&&b<67)||(abs(a+24)<16&&abs(b-60)<13)||(abs(a-26)<15&&abs(b-65)<12))continue;
        const grove=.21*sin(.12*a+.058*b)+.13*cos(.112*b-.047*a);
        const cedar=rng()<.32+grove;
        const h=(7.1+5.57*rng())*(cedar?1.32:1);
        tree(cedar?'cedar':'maple',a,y-.19,b,h,pick(cedar?pine:colors),0);
    }
    const {geo,material}=fern(w),mesh=new T.InstancedMesh(geo,material,576);
    const obj=new T.Object3D();let n=0;
    for(let i=0;i<96;i++) {
        const p=coast(-53+85*rng(),9.17+1.43*rng(),0);
        p.y=soil(p.x,p.z);
        if(p.y<.76)continue;
        for(let j=0;j<6;j++) {
            obj.position.copy(p);obj.position.y-=.081;
            obj.rotation.set(rng()*.25,j+rng(),.26*rng());
            obj.scale.setScalar(.41+.58*rng());obj.updateMatrix();mesh.setMatrixAt(n++,obj.matrix);
        }
    }
    mesh.count=n;mesh.receiveShadow=true;w.scene.add(mesh);
}
function pebbles(w) {
    const {rng,soil}=w,pivot=new T.Object3D(),tint=new Color();
    const geometry=new T.IcosahedronGeometry(1,0);
    const mat=w.mat('stone',0x9f958e);
    const pebbles=new T.InstancedMesh(geometry,mat,1860);
    let count=0;
    for(let i=0;i<1860;i++) {
        const p=coast(-53+94*rng(),-.16+3.76*rng(),0);
        const y=soil(p.x,p.z);
        if(y<-.11||y>.67)continue;
        const size=.023+.191*rng()**8;
        pivot.position.set(p.x,y-.043*size,p.z);
        pivot.rotation.set(.52*rng(),3*rng(),.47*rng());
        pivot.scale.set(size*(1+.64*rng()),size*(.29+.61*rng()),size);
        pivot.updateMatrix();
        pebbles.setMatrixAt(count,pivot.matrix);
        pebbles.setColorAt(count++,tint.setHex(0xb8b4b3).multiplyScalar(.51+.6*rng()));
    }
    pebbles.count=count;pebbles.receiveShadow=true;w.scene.add(pebbles);
}
export function build(w) {
    w.scatterScale.value=.18;
    evening(w);
    islands(w);
    w.soil=island(w);
    const quay=causeway(w),floor=shrine(w);
    const eye=w.soil(48,63)+1.58;
    maple(w,eye);
    woods(w);
    pebbles(w);
    const sea=new T.PlaneGeometry(5500,5500).rotateX(-PI/2);
    const tide=w.mirror(sea,0,0,0,true,null,'sea');
    tide.material.defines.SHELTERED_TIDE=1;
    const lens=new T.Vector4();
    tide.material.uniforms.tideLens={value:lens};
    tide.onBeforeRender=(renderer,scene,camera)=>{
        const {width,height}=renderer.domElement;
        const m=camera.projectionMatrix.elements;
        lens.set(2/width,2/height,1/m[0],1/m[5]);
    };
    // Firm sand beneath the tide allows walking up to the individual pillars.
    // Flying always respects the sea surface.
    const ground=(x,z)=>floor(x,z)??quay(x,z)??max(0,w.soil(x,z));
    const walkable=(x,z)=>ground(x,z)>.01||w.soil(x,z)>-.53||hypot(x,z)<14;
    w.indoor=(x,y,z)=>ground(x,z)<.01||y<5&&abs(abs(x)-11)<2.42&&z>35&&z<61;
    return {
        views:[
            {eye:[48,eye,63],at:[48-80*S,eye+10.37,63-80*C],fov:30.4,portraitLift:22,portraitYaw:-.085},
            {eye:[0,2.86,41.25],at:[0,7,0],fov:55},
            {eye:coast(-13,6.66,bank+1.58).toArray(),at:coast(16,3.81,2.18).toArray(),fov:63},
            {eye:[-64,65,-62],at:[4,3.6,34],fov:54,fly:true}
        ],
        light:[
            [[-.77,.13,-.642],0xffbb88,2.72,1.52,.99,0xed9775,0x455f8b,'dusk'],
            [[.57,.81,-.23],0xfff6e9,3.16,1.43,.98,0xcbdce6,0x477fbd],
            [[-.53,.29,.65],0xb9c6ff,1.28,.85,.96,0xc78784,0x2f325d,'blue']
        ],
        radius:215,flightMargin:25,ceiling:239,landingRadius:235,walkFov:58,
        flightSpeed:p=>8+min(36,.52*p.y),shadow:[22,3,32,101],fog:.00062,
        ground,walkable
    };
}
