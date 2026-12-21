import * as T from 'three';

const {sin,cos,abs,max,min,PI}=Math;
const {clamp,smoothstep,lerp}=T.MathUtils;

// Survey sections (distance north, greenway toe, palace toe). The
// masonry, lamps and the navigable surface use the same waterline.
// The 30 m station preserves the old greenway tangent (-3 / 35)
// through 20 m so that the landing camera stays exactly in place.
const sections=[
    [-260,-23,9],[-215,-48,-14],[-180,-64,-32],[-148,-56,-10],[-116,-36,4],
    [-85,-20,10],[-55,-17,14],[-36,-19,15],[-29,-19,17],[-22,-19,20],[-18,-19,21],
    [0,-19,20],[20,-20,21],[30,-19-18/7,16.4],[35,-22,17.35],[42,-26.4,19.3],
    [48,-24.4,20.6],[55,-20.5,22.1],[65,-14.1,23.8],[73,-9.9,24.8],
    [80,-7.7,25.5],[86,-6.9,25.8],[96,-7.4,25.4],[102,-7.6,24.8],
    [112,-1.3,23.7],[120,6.9,21.3],[126,13,22.3],[137,24,37],
    [151,30,55],[173,19,48],[210,-4,29],[260,7,37]
];
function section(z,k) {
    const d=clamp(-z,-260,260);
    let i=1;
    while(d>sections[i][0]) i++;
    const a=sections[i-1],b=sections[i],p=sections[max(0,i-2)],q=sections[min(sections.length-1,i+1)];
    const h=b[0]-a[0], t=(d-a[0])/h;
    return lerp(a[k],b[k],t*t*(3-2*t))+
        t*(1-t)*h*((1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0]));
}
export const left=z=>section(z,1), right=z=>section(z,2), height=()=>6.2;
const curb=.68, width=8.5;
export const crest=z=>left(z)-width;
const bastion=z=>smoothstep(z,10,30)*(1-smoothstep(z,139,160));
function rise(d,z) {
    return smoothstep(d,0,55)*(2.3+2.2*sin(.042*z+.089*d)+1.9*cos(.077*z-.041*d))
         +smoothstep(d,18,70)*2.1*sin(.14*z+.034*d);
}
export function soil(x,z) {
    const east=x-right(z), d=max(left(z)-x,east);
    if(d<=0)return 0;
    const h=height(z)+(east>0 ? 2.7:0);
    const slope=lerp(curb,h,min(1,d/width));
    // The fill behind the battered face rises to a flat, planted parapet.
    const bank=east>0 ? lerp(slope,lerp(curb,h,min(1,d/5)),bastion(z)) : slope;
    return bank+rise(max(0,d-width-12),z);
}

function patch(w,rows,cols,point,mat,cast=true) {
    const p=[],uv=[],idx=[];
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++){
        const [x,y,z,u,v]=point(i,j);
        p.push(x,y,z);
        uv.push(u,v);
        if(i && j) {
            const k=i*(cols+1)+j,a=k-cols-1;
            idx.push(a-1,k-1,a,a,k-1,k);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return w.mesh(g,mat,cast);
}

// The blades and moss catch the same cone, widening as it climbs uphill.
const lampPitch=4.75;
function uplight(w,s) {
    s.uniforms.lamps=w.lampMix;
    s.vertexShader='attribute float run; varying float slopeRun;\n'+s.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nslopeRun=run;');
    s.fragmentShader='uniform float lamps; varying float slopeRun;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 pos=cameraPosition-vViewPosition*mat3(viewMatrix);
        float d=abs(slopeRun), gate=1.-smoothstep(8.,16.,d);
        float station=pos.z+(pos.z< -20.?-1.5:0.);
        float dz=mod(station+${lampPitch*.5},${lampPitch})-${lampPitch*.5};
        float z=pos.z-dz;
        float lamp=smoothstep(.12,1.,lamps)*gate;
        float north=1.-smoothstep(-32.,-16.,pos.z);
        float along=dz+(.16+.22*north)*d+.11*sin(z*7.)*d;
        float beam=along/(.082+.115*d+north*(.113+.102*d));
        float pool=exp(-beam*beam)*exp(-(1.08-.28*north)*d);
        float bleed=exp(-abs(dz)*1.53-.53*d);
        vec3 warm=vec3(1.6,.59,.072)*(.74+.26*sin(z*1.4));
        float paint=.5+.5*sin(.59*pos.z+.31*pos.y+sin(pos.x));
        vec3 flood=slopeRun<0. ? vec3(.15,.104,.017)*paint : vec3(.26,.24,.09)*(.11+.89*paint);
        float bend=smoothstep(70.,110.,-pos.z);
        if (slopeRun<0. && abs(z-27.)>2. && z> -153. && z<214.)
            flood+=warm*((23.-11.*north)*pool+(.52+north*.44)*bleed)*(1.-.73*bend);
        outgoingLight*=1.-lamp*(slopeRun<0. ? .68:.54);
        outgoingLight+=lamp*diffuseColor.rgb*flood;
        outgoingLight=mix(outgoingLight,outgoingLight*(slopeRun<0.?vec3(1.13,.98,.82):vec3(1.08,.98,.79))
            +vec3(.037,.022,.019),north*lamp);
        outgoingLight*=1.-.71*lamp*bend;
        // Outside the strip lit from below, the forest floor receives
        // only the cool, diffuse light filtering down through the canopy.
        float canopy=smoothstep(8.5,19.,d)*smoothstep(.65,1.,lamps);
        outgoingLight*=mix(vec3(1.),vec3(.079,.091,.123),canopy);
        outgoingLight*=1.-.59*smoothstep(.65,1.,lamps)*smoothstep(150.,225.,abs(pos.z));
        #include <opaque_fragment>`);
}
function meadow(w) {
    const grass=w.mat('moss',0x93ac54,.235,.235);
    grass.side=T.DoubleSide;
    grass.onBeforeCompile=s=>{
        uplight(w,s);
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
            float clump=texture2D(map,p.xz*.067).g;
            float tuft=texture2D(map,p.zx*.83+.27).g;
            diffuseColor.rgb*=mix(vec3(.47,.59,.32),vec3(1.6,1.4,.9),smoothstep(.25,.76,clump))*(.47+1.22*tuft);
        `);
    };
    const cols=[0,.27,1,2,3,4,5,6,7,8,width,10,12,15,20];
    for(let i=24;i<=72;i+=8)cols.push(i);
    cols.push(120,220,340);
    const stations=[];
    for(let i=-260;i<=260;i+=abs(i)<148 ? .5:2)stations.push(i);
    for(const side of [1,-1]) {
        const run=[];
        const land=patch(w,stations.length-1,cols.length-1,(i,j)=>{
            const z=side*stations[i], d=cols[j];
            run.push(side*d);
            const x=(side>0 ? right(z):left(z))+d*side;
            const y=d===0?curb-.015:soil(x,z);
            return [x,y,z,x,z];
        },grass);
        land.geometry.setAttribute('run',new T.Float32BufferAttribute(run,1));
    }
    // A dark mineral bed seen through the shallow water, and the outer city plain.
    const bed=w.mat('stone',0x1d5942,.11,.11);
    w.mesh(new T.PlaneGeometry(150,520).rotateX(-PI/2),bed,false).position.y=-1;
    const distant=new T.MeshLambertMaterial({color:0x1a221d});
    for(const sign of [-1,1]) {
        w.mesh(new T.PlaneGeometry(3100,1300).rotateX(-PI/2),distant,false,false).position.set(0,4.8,sign*909);
        w.mesh(new T.PlaneGeometry(1310,520).rotateX(-PI/2),distant,false,false).position.set(sign*936,4.8,0);
        const z=sign*238;
        const bank=w.mat('stone',0x706a62,5,1.1), granite=w.mat('stone',0x9f9990,9,1);
        const center=.5*(left(z)+right(z));
        // A shaded culvert and a causeway close the long reaches of the moat.
        w.box(bank,center,1.72,z+sign*13,74,6.13,21);
        w.box(granite,center,4.06,z,75,1.74,9.4);
        for(let i=-2;i<=2;i++)w.box(bank,center+9*i,1.36,z,2.15,4.9,9.72);
        for(let i=-17;i<=17;i++)w.box(granite,center+1.85*i,5.25,z-4.52*sign,.21,1.27,.21);
        w.box(granite,center,5.67,z-4.52*sign,63.4,.21,.23);
        const lamp=new T.MeshStandardMaterial({color:0xefce82,emissive:0xffae49});
        w.glow(lamp,0,4.7);
        for(let i=-3;i<=3;i++){
            const x=center+5.55*i;
            w.box(bank,x,5.58,z-4.5*sign,.34,1.48,.34);
            w.box(lamp,x,6.51,z-4.5*sign,.36,.42,.36);
            w.box(bank,x,6.78,z-4.5*sign,.53,.12,.53);
        }
        for(let i=-10;i<=10;i++) {
            const x=center+3.48*i;
            w.tree('cedar',x,4.76,z+sign*(7.53+1.3*sin(i)),8.3+3.7*cos(4.75*i),0x436433,0);
            w.tree('sakura',x+1.7,4.74,z+sign*13,8.3+2.74*cos(i),0xf6d8d6,0);
        }
    }
}

function masonry(w) {
    const m=w.bankStone(0x86827b,.54,.54);
    m.vertexColors=true;
    m.onBeforeCompile=s=>{
        s.uniforms.dusk=w.duskMix;
        s.uniforms.mossField={value:w.texture('moss',1,1,true)};
        s.uniforms.wash=w.washMix;
        s.fragmentShader='uniform sampler2D mossField; uniform float wash,dusk;\n'+s.fragmentShader
        .replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec2 st=p.zy+vec2(.31,-.41)*p.x;
            vec3 growth=texture2D(mossField,st*.39).rgb;
            float runs=texture2D(mossField,st*vec2(.21,.074)).g;
            float damp=1.-smoothstep(.03,.41,p.y+.25*(runs-.45));
            float moss=smoothstep(.72,.96,.38*runs+.55*growth.g+.26*(1.-vColor.g)+.17*damp);
            if(p.z>10.) moss*=.12;
            diffuseColor.rgb=mix(diffuseColor.rgb,growth*vec3(.12,.18,.033)*vColor.g,moss);
            diffuseColor.rgb*=1.-.65*damp;
        `).replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,.58,damp);
        `).replace('#include <opaque_fragment>',`
            // A sunlit slit between the upper spreading limbs sweeps along
            // the batter. Break its penumbra with the irregular leaf mask.
            float band=sin(.44*p.z+.87*p.y+.5*sin(1.18*p.y));
            float dust=smoothstep(.47,.94,band*.27+.73*runs+.3*growth.g);
            outgoingLight+=dusk*diffuseColor.rgb*vec3(1.29,.68,.28)*dust;
            outgoingLight*=.96-.72*damp;
            vec2 pool=vec2((fract(.109*p.z+.56)-.5)*9.17,p.y-1.8);
            pool.x/=.85+.22*p.y;
            outgoingLight+=diffuseColor.rgb*wash*vec3(.25,.21,.15)*exp(-.52*pool.x*pool.x-.053*pool.y*pool.y);
            if(p.z<0.)outgoingLight+=diffuseColor.rgb*wash*vec3(1.05,.76,.64);
            if(p.z>10.){
                float wet=1.-smoothstep(.09,1.15,p.y+.74*(runs-.39));
                float seam=1.-smoothstep(.05,.39,vColor.g);
                float lichen=smoothstep(.91,1.08,.43*runs+.77*growth.g+.19*seam+.12*wet);
                vec3 patina=growth*vec3(.14,.212,.067)*vColor.g;
                vec3 rock=mix(diffuseColor.rgb,patina,lichen);
                outgoingLight=mix(outgoingLight,patina*(1.7-1.44*wash),lichen);
                float dz=mod(p.z+4.6+.21*p.y+.64*sin(.81*p.z),9.2)-4.6;
                float ray=dz/(.68+.187*p.y);
                float spot=exp(-ray*ray-.056*pow(abs(p.y-2.),2.));
                outgoingLight+=rock*(wash*(vec3(2.47,1.35,.61)*spot+vec3(.135,.135,.19))+
                    dusk*vec3(1.7,.81,.28)*(.58+.64*dust));
                outgoingLight*=1.-.71*wet;
            }
            #include <opaque_fragment>`);
    };
    return m;
}

// Each bed joint meanders continuously across successive blocks. Irregular
// voussoirs have a recessed skirt, a chipped arris and a slightly bulged face.
function ishigaki(w,side,fort=false) {
    const edge=side>0 ? right:left;
    let seed=715;
    const r=fort ? ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296) : w.rng;
    const stone=masonry(w), mortar=w.mat('stone',0x4d503a,.6,.6);
    mortar.side=T.DoubleSide;
    stone.side=T.DoubleSide;
    const start=fort?10:-260, end=fort?160:260, rows=fort?10:2;
    // In section the lower courses lean into the hill. The last few
    // courses straighten as they approach the coping (musha-gaeshi).
    const top=z=>fort ? curb+8.22*bastion(z) : curb;
    const faceX=(z,y)=>edge(z)+(fort ? bastion(z)*(-.55+.592*y-.025*y*y) : 0);
    // The stone projects past the earth behind it. Follow the batter
    // course by course so free flight also stops at the exposed face.
    if(fort)for(let z=start+.25;z<end;z+=.5){
        const h=top(z);
        for(let i=0;i<rows;i++){
            const front=faceX(z,h*i/rows)-.35;
            const back=edge(z)+5.6;
            w.block((front+back)*.5,z,back-front,.5,-.4,h*(i+1)/rows+.25);
        }
    }
    patch(w,(end-start)*2,rows,(i,j)=>{
        const z=start+i*.5,y=lerp(-.35,top(z),j/rows);
        return [faceX(z,y)+side*.113,y,z,z,y];
    },mortar);
    const bed=(i,z)=>lerp(-.31,top(z),i/rows)+(i===rows ? 0 :
        (fort?2.85*bastion(z):1)*(.033*sin(z*1.32+i*3.2)+.025*sin(z*2.9-i*.67)+.022*cos(z*5.3+i)));
    const step=fort?30:20;
    for(let chunk=start;chunk<end;chunk+=step){
        const near=fort || (chunk>=-140 && chunk<60);
        const pos=[],uv=[],colors=[],idx=[];
        for(let i=0;i<=rows;i++){
            const cap=i===rows;
            let z=chunk,lean=0;
            while(z<chunk+step-.001){
                let b=z+(cap ? 1.8+r()*.6 : (.66+r()*.91)*(fort ? 1.48 : near ? 1:1.7));
                if(b>chunk+step-(fort?.86:.49))b=chunk+step;
                const slant=b===chunk+step ? 0 : (r()-.5)*(fort?.64:.28);
                const upper=a=>cap ? top(a)+(fort?.19:.074) : bed(i+1,a);
                const corners=[[z,bed(i,z)],[z+lean,upper(z+lean)],
                    [b+slant,upper(b+slant)],[b,bed(i,b)]];
                const mid=(b+z)*.5, yc=(corners[0][1]+corners[2][1])*.5;
                const col=new T.Color([0xf6f4ff,0xc1bdbe,0xdbc7ab,0xf8e8c7,0xc4c3cd,0xaaa197][Math.floor(r()*6)]);
                col.multiplyScalar((.55+r()*.65)*(cap ? 1.1 : 1));
                const offset=cap ? .12 : r()*.102-.024, u=r()*19,v=r()*6;
                const face=[];
                for(let j=0;j<4;j++){
                    const p=corners[j],q=corners[(j+1)%4];
                    if(!near){face.push(p);continue;}
                    for(const t of [r()*.145,.37+r()*.26,.846+r()*.15])
                        face.push([lerp(p[0],q[0],t),lerp(p[1],q[1],t)]);
                }
                const n=face.length;
                function vertex(a,h,lift,shade) {
                    pos.push(faceX(a,h)-side*lift,h,a);
                    uv.push(u+a*.91,v+h+.18*a);
                    colors.push(col.r*shade,col.g*shade,col.b*shade);
                }
                for(let k=0;k<3;k++){
                    const root=pos.length/3;
                    for(let j=0;j<n;j++){
                        const [a,h]=face[j];
                        const inset=(k===0 ? -.008 : k===1 ? .005 : .039+r()*.054)*(cap?.41:1);
                        const depth=k===0 ? (cap ? (fort?-2.73:-.41) : -.17) : offset+(k===2 ? .033 : -.031)+r()*.03;
                        vertex(lerp(a,mid,inset*1.5),lerp(h,yc,inset*2.25),depth,k===0?.17:k===1?.49+r()*.31:.84+r()*.18);
                        if(k){
                            const a=root+j,b=root+(j+1)%n;
                            idx.push(a-n,b-n,a,a,b-n,b);
                        }
                    }
                }
                const center=pos.length/3;
                vertex(mid,yc,offset+.046+r()*.04,1);
                for(let j=0;j<n;j++) idx.push(center,center-n+j,center-n+(j+1)%n);
                z=b;lean=slant;
            }
        }
        const g=new T.BufferGeometry();
        for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
            g.setAttribute(name,new T.Float32BufferAttribute(data,size));
        g.setIndex(idx);
        g.computeVertexNormals();
        w.mesh(g,stone).name='Uchikomi-hagi';
    }
}

// Paper lanterns tethered in the lee of the masonry. The timber and
// paper float together, following the local phase of the wavelets.
function toro(w,lamps,tones) {
    const frame=new T.MeshStandardMaterial({color:0x673922});
    const paper=new T.MeshStandardMaterial({color:0xffefdb,emissive:0xff983d});
    w.glow(paper,0,5);
    for(const m of [frame,paper]){
        m.onBeforeCompile=s=>{
            s.uniforms.clock=w.clock;
            s.uniforms.lamps=w.lampMix;
            s.vertexShader='uniform float clock,lamps;\n'+s.vertexShader.replace('#include <project_vertex>',`
                #include <project_vertex>
                float a=instanceMatrix[3].z*.61+.72*clock;
                float bob=.014*sin(a)+.006*cos(a*2.17);
                mvPosition+=viewMatrix*vec4(0.,bob-.68*(1.-smoothstep(.14,.65,lamps)),0.,0.);
                gl_Position=projectionMatrix*mvPosition;`);
        };
    }
    for(const z of [23,32,40.2,48.9,58,66.2,76,87,95,107,116,125,134]){
        const x=right(z)-1.46-.35*cos(z), a=sin(z)*.47;
        w.box(frame,x,.048,z,.54,.105,.54,0,a);
        w.box(paper,x,.285,z,.362,.382,.362,0,a);
        for(const y of [.103,.476])w.box(frame,x,y,z,.421,.027,.421,0,a);
        for(const u of [-.184,.184])for(const v of [-.184,.184]){
            w.box(frame,x+u*cos(a)+v*sin(a),.29,z+v*cos(a)-u*sin(a),.022,.38,.022,0,a);
        }
        lamps.push(x-.225,.31,z);
        tones.push(.39,.15,.043);
        w.block(x,z,.57,.57,-.1,.495);
    }
}

// Reflected brass fixtures and a small diffraction halo at each lens.
function footlights(w,tuft) {
    const brass=new T.MeshStandardMaterial({color:0x302c22,metalness:.43,roughness:.48});
    const gold=new T.MeshStandardMaterial({color:0xfce299,emissive:0xffbf38});
    const clear=new T.MeshStandardMaterial({color:0xfbf4ee,emissive:0xfff6df});
    w.glow(gold,0,48);
    w.glow(clear,0,33);
    const lamps=[],tones=[];
    for(let i=-45;i<=45;i++) {
        const z=i*lampPitch+(i< -4 ? 1.5:0);
        if(abs(z-27)<2 || z<-153)continue;
        const x=left(z)-.11, y=soil(x,z)+.12;
        w.box(brass,x,y,z,.41,.25,.32,0,0,.58);
        w.box(gold,x+.128,y+.073,z,.18,.156,.24,0,0,.58);
        lamps.push(x+.34,y+.19,z);
        tones.push(1,z< -20?.52:.62,.095);
        if(i%2===0 && z>-20){
            const a=z+1.38, b=left(a)-.54, c=soil(b,a);
            w.box(brass,b,c+.44,a,.056,.95,.056);
            w.box(clear,b,c+.96,a,.134,.12,.134);
            lamps.push(b+.14,c+.99,a);
            tones.push(1,.97,.9);
        }
        if(abs(z)<136){
            for(let k=0;k<30;k++){
                const u=w.rng()*2.65+.15, v=z-u*.23+(w.rng()-.5)*(.57+u*.43);
                tuft(left(v)-u,v,.15+w.rng()*.47,-u);
            }
        }
    }
    toro(w,lamps,tones);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(lamps,3));
    g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    const m=new T.ShaderMaterial({
        vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{lamps:w.lampMix},
        vertexShader:`
            varying vec3 tint;
            varying float softLens;
            void main(){
                vec4 p=modelViewMatrix*vec4(position,1.);
                gl_Position=projectionMatrix*p;
                gl_PointSize=clamp(1380.*projectionMatrix[1].y/(-p.z),10.,120.);
                tint=color;
                softLens=step(position.z,-20.);
            }`,
        fragmentShader:`
            varying vec3 tint;
            varying float softLens;
            uniform float lamps;
            void main(){
                vec2 p=gl_PointCoord-.5;
                float d=length(p);
                float rays=pow(abs(cos(4.*atan(p.y,p.x))),14.);
                float halo=exp(-12.*d)*(.98+2.14*rays)+exp(-710.*d*d)*11.;
                halo=mix(halo,.34*exp(-8.*d)+exp(-340.*d*d)*1.4,softLens);
                gl_FragColor=vec4(tint*halo*smoothstep(.3,1.,lamps),1.);
            }`
    });
    const glow=new T.Points(g,m);
    glow.renderOrder=3;
    w.scene.add(glow);
    // At grazing angles the sloping bank hides the lowest clusters
    // from the mirror camera. Integrate their scattered light from
    // the same drooping edge as the white boughs, just above the moat.
    for(let i=0;i<34;i++){
        const z=-33-i*2.63+.62*sin(2.14*i);
        const power=(.079+.114*cos(i*1.7)**2)*(1.+.41*smoothstep(-z,67,108));
        lamps.push(right(z)-1.1-.83*cos(i*1.32),3.1+.84*sin(i),z);
        tones.push(power,power*.96,power*1.09);
    }
    lightTrails(w,lamps,tones);
}

// A lens subtends less than a texel in the planar mirror. Integrate
// its long specular tail separately on the water, using the reflected
// light's intersection with y=0. The footprint rotates with the viewer.
function lightTrails(w,lamps,tones) {
    const g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));
    g.setIndex([0,1,2,2,1,3]);
    g.setAttribute('source',new T.InstancedBufferAttribute(new Float32Array(lamps),3));
    g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(tones),3));
    g.instanceCount=lamps.length/3;
    const m=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{time:w.clock,lamps:w.lampMix},
        vertexShader:`
            attribute vec3 source, tint;
            varying vec3 glow;
            varying vec4 spot;
            varying float north, crown, taper;
            void main(){
                north=step(source.z,-20.);
                vec2 delta=cameraPosition.xz-source.xz;
                float d=max(.01,length(delta));
                vec2 dir=delta/d;
                float h=max(.1,cameraPosition.y);
                float r=source.y/(h+source.y);
                float reach=min(.82-r,.067*d/(h+source.y));
                float t=position.y*(r+reach);
                bool petals=source.y>2.1 && north>.5;
                crown=petals ? 1.:0.;
                float width=petals ? .031*d*(1.-t) : min(2.,.44+.013*d);
                vec2 p=source.xz+delta*t+position.x*width*vec2(dir.y,-dir.x);
                taper=petals ? 1.-t : 1.;
                spot=vec4(position.x*taper,(t-r)/max(.001,reach),p);
                glow=tint*(.19+.81*smoothstep(.0,.81,dir.x))
                    *(1.-smoothstep(85.,153.,d))*(1.-smoothstep(10.,43.,h));
                if(petals)glow=tint*(1.-smoothstep(122.,143.,d))*(1.-smoothstep(9.,23.,h));
                gl_Position=projectionMatrix*viewMatrix*vec4(p.x,.004,p.y,1.);
            }`,
        fragmentShader:`
            uniform float time, lamps;
            varying vec3 glow;
            varying vec4 spot;
            varying float north, crown, taper;
            void main(){
                vec2 p=spot.zw;
                float phase=sin(5.7*p.y+1.4*p.x+time*.65)+sin(4.55*p.x-time*.4);
                float a=sin(17.5*p.y-.7*p.x-time*1.24+phase);
                float b=sin(39.8*p.y+2.15*p.x+phase*2.+time*1.13);
                float x=spot.x+.062*a+.034*phase;
                float tail=exp(-4.3*abs(spot.y));
                float wave=smoothstep(.16,1.34,a+.71*b);
                float streak=exp(-10.*abs(x))*(.15+wave*2.72)+.083*wave*exp(-4.*abs(x));
                if(north>.5){
                    x=spot.x/taper+.021*a+.015*phase;
                    tail=exp(-3.7*abs(spot.y));
                    streak=(1.99*exp(-22.*x*x)+.34*exp(-5.*x*x))*(.94+.16*a+.06*b);
                }
                if(crown>.5){
                    tail=exp(-1.79*abs(spot.y))*(1.-smoothstep(.64,1.,spot.y));
                    streak=(.73*exp(-6.*x*x)+1.2*exp(-155.*x*x))*(.94+.09*a+.04*b);
                }
                gl_FragColor=vec4(glow*tail*streak*smoothstep(.42,1.,lamps),1.);
            }`
    });
    const trails=w.mesh(g,m,false,false);
    trails.name='Waterline light trails';
    trails.frustumCulled=false;
    trails.renderOrder=1;
    m.forceSinglePass=true;
}

export function banks(w) {
    const r=w.rng, turf=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    turf.onBeforeCompile=s=>uplight(w,s);
    const blades=[],tones=[],run=[];
    function tuft(x,z,h,d) {
        if(d<0 && abs(z-27)<1.85)return;
        const tint=new T.Color(r()<.4 ? 0x63822b : 0x97b137);
        for(let k=0;k<9;k++){
            const a=r()*PI*2, l=h*(.39+r()*.73);
            const u=x+(r()-.5)*h*.65,v=z+(r()-.5)*h*.74;
            const by=soil(u,v)-.021;
            const sx=sin(a)*.081*l,sz=cos(a)*.081*l;
            blades.push(u-sx,by,v+sz,u+sx,by,v-sz,u+.58*cos(a)*l,by+l*(.54+r()*.7),v+.65*sin(a)*l);
            for(const b of [.12,.26,.83+r()*.45])tones.push(tint.r*b,tint.g*b,tint.b*b);
            run.push(d,d,d);
        }
    }
    meadow(w);
    ishigaki(w,-1);
    ishigaki(w,1);
    ishigaki(w,1,true);
    footlights(w,tuft);
    for(let i=0;i<(w.ultra?16200:5900);i++){
        const z=-137+r()*204, d=(r()<.52?-1:1)*(.21+r()*8.2);
        tuft((d<0?left(z):right(z))+d,z,.09+r()*.29,d);
    }
    // Feathered fern rosettes rise from the stone lip into the light.
    // Local seeding keeps the blossom layout independent of the fronds.
    for(let i=-29;i<=17;i++) {
        const z=i*lampPitch+(i< -4 ? 1.5:0);
        if(abs(z-27)<2)continue;
        for(let plant=0;plant<3;plant++){
            const a=i*37.2+plant*2.4;
            const v=z+.73*sin(a),d=-.68-.53*cos(a);
            const x=left(v)+d,y=soil(x,v);
            for(let k=0;k<8;k++){
                const b=a+2.4*k, l=.56+.28*cos(3.6*b);
                const stem=t=>[x+cos(b)*l*t,y+l*t*(1.73-t),v+sin(b)*l*t];
                const edge=(p,w)=>[p[0]-sin(b)*w,p[1],p[2]+cos(b)*w];
                for(let j=0;j<8;j++){
                    const t=j/8,p=stem(t),q=stem(t+.125);
                    blades.push(...edge(p,-.012),...edge(p,.012),...q);
                    tones.push(.14,.21,.005,.23,.31,.012,.41,.54,.02);
                    run.push(d,d,d);
                    for(const side of [-1,1]){
                        const tip=edge(stem(t+.18),side*l*(.19-.115*t));
                        blades.push(...p,...q,...tip);
                        tones.push(.12,.15,.007,.27,.36,.011,.43,.56,.02);
                        run.push(d,d,d);
                    }
                }
            }
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    g.setAttribute('run',new T.Float32BufferAttribute(run,1));
    g.computeVertexNormals();
    // The broad moss mesh carries the same light cones as the grass.
    // Drop isolated blades where only the reflected wash is visible.
    const grass=w.mesh(g,turf,false);
    grass.onBeforeRender=(renderer,scene,camera)=>{
        const h=camera.position.y;
        g.setDrawRange(0,h<0 || h>46 ? 0:g.attributes.position.count);
    };
}
