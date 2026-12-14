import * as T from 'three';
import { fern } from './groundcover.js?v=87';
import { scarlet, hillsides } from './hozu-forest.js?v=87';
import { river } from './hozu-river.js?v=87';

const { abs, min, max, sin, cos, floor } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// Survey stations along the gorge: upstream distance, channel centre, half width.
// Flattening the reach through the landing gives the old stone towpath a level bed.
const stations=[
    [-900,-94,24],[-725,53,22],[-603,98,17],[-510,18,14],[-405,-24,19],
    [-320,26,13],[-244,98,22],[-173,65,14],[-110,44,18],[-85,44,18],
    [24,44,18],[44,41,16],[67,19,16],[86,6,16],[100,4,15.5],
    [117,2,11.7],[130,6,8],[151,8,12],[166,2,10],[195,-18,9],
    [219,-46,15],[275,-70,18],[344,-5,16],[423,18,14],[516,-38,22],
    [617,-119,17],[749,-80,13],[910,6,23]
];
function interval(a,x) {
    let l=0, h=a.length-1;
    while (h-l>1) {
        const i=(l+h)>>1;
        if (a[i]<=x) l=i;
        else h=i;
    }
    return l;
}
const distance=stations.map(row=>row[0]);
function course(z,k=1) {
    const i=interval(distance,-z), a=stations[i], b=stations[i+1];
    const t=clamp((-z-a[0])/(b[0]-a[0]),0,1);
    const slope=j=>{
        if (j===0 || j===stations.length-1) return 0;
        const v=stations[j], p=stations[j-1], q=stations[j+1];
        return (v[k]-p[k])*(q[k]-v[k])<=0 ? 0 : (q[k]-p[k])/(q[0]-p[0]);
    };
    return lerp(a[k],b[k],t*t*(3-2*t))+
        t*(1-t)*(b[0]-a[0])*((1-t)*slope(i)-t*slope(i+1));
}

const bank=1.2, lookout=42.42, turn=21.81;
const climb=(x,z)=>x<6 ? lerp(lookout,turn,clamp((z-4)/58,0,1)) :
    lerp(bank,turn,clamp((z-2)/60,0,1));
const extent=(x,z)=>min(
    max(abs(x),abs(z-32)-32),max(abs(x-12),abs(z-32)-32),
    max(abs(z-64),abs(x-6)-6),max(abs(z),abs(x-18)-6),
    max(abs(x-23.7),abs(z-25)-47));

function relief(x,z) {
    const r=x-course(z), d=abs(r)-course(z,2);
    const u=x+8*sin(.041*z+.012*x)+7*cos(.043*x-.027*z), v=z+10*sin(.028*x+.021*z);
    const seams=cos(.094*u+.066*v)+.71*sin(.118*v-.124*u)+.36*cos(.308*x+.222*v);
    const sharp=.29*sin(1.61*x-.75*z)+.24*sin(.69*x+1.93*z)+.39*sin(x*.74-.49*z);
    const rock=1-smoothstep(d,1,40);
    const y=d*(.63+.22*cos(v*.037-.025*u))+
        (1.6*seams+sharp*rock)*smoothstep(d,-7,2);
    const ridge=116+31*cos(.013*u-.018*v)+21*sin(v*.037+.012*u)+
        8*cos(.062*v+.035*u)+seams*3.6+3.4*sin(.033*u-.09*v);
    const gorge=1.08*d+(.15*sin(.116*v+.037*u)+.27*sin(.033*u-.014*v))*min(42,d)
        +(2.5*seams+sharp)*smoothstep(d,-2,22);
    const h=max(-7,lerp(y,lerp(gorge,ridge,smoothstep(d,68,161)),smoothstep(d,4,25)));
    if (x<-83 || x>34 || z<-83 || z>116) return h;
    // Two opposing ramps cut into the near cliff. The high flat at the top
    // and the returning bend use the same heights as the backing hillside.
    const first=climb(0,z), second=climb(12,z);
    const escarpment=smoothstep(x,1.8,10.2);
    const ledges=(sin(9.42*escarpment+seams*.38)+sharp)*(1-smoothstep(z,53,61));
    const fold=lerp(first,second,escarpment)+ledges*3.6*escarpment*(1-escarpment);
    const platform=lerp(fold,bank,smoothstep(x,13.8,21.7));
    const foot=smoothstep(x,8,10)*(1-smoothstep(x,14,18))*smoothstep(-z,.8,3.4);
    const wall=max(0,-x-8)*.89+sharp*(.13-.11*foot);
    const ledge=lerp(platform-.17+wall,-3.6,smoothstep(x,25,28));
    const blend=smoothstep(x,-32,-8)*(1-smoothstep(x,27,34))*
        (1-smoothstep(z,73,116))*smoothstep(z,lerp(-19,-50,smoothstep(x,2,17)),lerp(-3,-23,smoothstep(x,2,17)));
    const trail=1-smoothstep(min(extent(x,z),max(abs(x-6)-6,abs(z-63)-1.3)),1.67,2.42);
    const shelter=max(abs(x+3)-5,abs(z-1.7)-3.6);
    const slope=lerp(h,ledge+(1-trail)*smoothstep(shelter,0,3.4)*(.22*seams+.34*sharp)*(1-.95*foot),blend);
    // A south-facing spur falls away directly beneath the railing. Form
    // its brow gradually so the crest never cuts across the river vista.
    const spur=max(d*.19,42.8+min(z,-1.6)*1.26+.88*max(-x-4,0)+.63*seams+.39*sharp);
    const shoulder=smoothstep(x+4.3*seams,-74,-14)*(1-smoothstep(x,19,32));
    return lerp(slope,min(slope,spur),shoulder*smoothstep(-z,1.6,4.4)*(1-smoothstep(-z,39,76)));
}

function axis(size,intervals) {
    const a=[-size];
    for(const [to,span] of intervals) {
        const from=a.at(-1), count=Math.ceil((to-from)/span);
        for(let i=1;i<=count;i++) a.push(lerp(from,to,i/count));
    }
    return a;
}
function terrain(w) {
    const xs=axis(1300,[[-398,19],[-122,5],[-65,2],[-16,.5],[39,1],[120,2],[398,5],[1300,19]]);
    const zs=axis(1300,[[-411,21],[-208,4],[-29,1],[89,.5],[211,2],[411,4],[1300,21]]);
    const width=xs.length, height=zs.length;
    const t=zs.map(z=>course(z)), data=new Float32Array(width*height);
    const mat=w.mat('stone',0xffffff);
    mat.vertexColors=true;
    mat.roughnessMap=null;
    mat.normalScale.setScalar(.67);
    const moss=w.texture('moss',1,1,true),soil=w.texture('soil',1,1,true);
    w.externalMaps=[soil,moss];
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{noiseMap:w.sky.noiseMap,moss:{value:moss},soil:{value:soil}});
        const slope='varying vec3 slopeWeight, rockUV;\n';
        shader.vertexShader=slope+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            rockUV=position*.39;
            slopeWeight=normal*normal;
        `);
        shader.fragmentShader=slope+'uniform sampler2D noiseMap,moss,soil;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=vMapUv*.027;
            vec2 warp=vec2(texture2D(noiseMap,p*.17).r,texture2D(noiseMap,p.yx*.22+.38).g)-.5;
            vec2 q=vMapUv+warp*.52;
            float gravel=texture2D(noiseMap,p+warp*.3).g;
            // Project the talus onto all three planes. A z-facing
            // outcrop keeps its grain even when the slope is near vertical.
            vec3 weights=slopeWeight*slopeWeight;
            weights/=max(.0001,dot(weights,vec3(1.)));
            vec3 stone=texture2D(map,rockUV.zy+warp*.39).rgb*weights.x
                      +texture2D(map,rockUV.xz+warp*.45).rgb*weights.y
                      +texture2D(map,rockUV.xy+warp*.33).rgb*weights.z;
            vec3 turf=mix(texture2D(moss,q*.7).rgb,texture2D(soil,q*.86).rgb,
                          smoothstep(.18,.82,gravel+warp.x*.68));
            diffuseColor.rgb*=mix(stone,turf,smoothstep(.075,.41,vColor.g-vColor.r+gravel*.42));
            diffuseColor.rgb*=.72+.61*gravel+.41*warp.y;
        `);
    };
    const g=new T.PlaneGeometry(1,1,width-1,height-1);
    const {position,uv}=g.attributes;
    const color=new T.BufferAttribute(new Float32Array(position.count*3),3);
    const tint=new T.Color(),earth=new T.Color(0x5c724c),granite=new T.Color(0xb5b4b8);
    for(let j=0,k=0;j<height;j++) for(let i=0;i<width;i++,k++) {
        const x=xs[i]+t[j], z=zs[j], y=data[k]=relief(x,z);
        position.setXYZ(k,x,y,z);
        const fall=clamp(xs[i]/5,-1,1);
        uv.setXY(k,.37*x+.28*y*fall,z*.37+.093*y);
        const stain=.7*cos(x*.36-z*.29)+sin(z*.19+x*.21);
        const grove=(1-smoothstep(x,21,25))*smoothstep(x,-24,4)*
            smoothstep(z,-26,-18)*(1-smoothstep(z,72,78));
        tint.copy(granite).lerp(earth,max(grove,smoothstep(y+stain*1.43,1.7,8)));
        const talus=(1-grove)*(1-smoothstep(y,4,10))*smoothstep(y,-1,1.85);
        tint.multiplyScalar(1-.33*grove-.39*talus);
        tint.multiplyScalar((.68+.19*stain)*(.31+.69*smoothstep(y,-.17,.76)));
        color.setXYZ(k,tint.r,tint.g,tint.b);
    }
    g.setAttribute('color',color);
    g.computeVertexNormals();
    // Share vertex buffers and normals across the draw ranges of adjacent tiles.
    for(let j=0;j<height-1;j+=72) for(let i=0;i<width-1;i+=72) {
        const tile=new T.BufferGeometry(), indices=[],bounds=new T.Box3(),p=new T.Vector3();
        for(const [id,attribute] of Object.entries(g.attributes)) tile.setAttribute(id,attribute);
        for(let v=j;v<=min(height-1,j+72);v++) for(let u=i;u<=min(width-1,i+72);u++) {
            const k=u+v*width;
            bounds.expandByPoint(p.fromBufferAttribute(position,k));
            if(u>i && v>j) indices.push(k-width-1,k-1,k-width,k-1,k,k-width);
        }
        tile.setIndex(indices);
        tile.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
        tile.boundingBox=bounds;
        w.mesh(tile,mat,false,true);
    }
    // Darken each stone's footprint once on the actual bank vertices.
    // Overlapping rocks contribute the strongest occlusion at that point.
    const shade=new Float32Array(data.length);
    w.embedRock=(x,y,z,r)=>{
        const span=r*1.68;
        const last=interval(zs,z+span)+1;
        for(let j=interval(zs,z-span);j<=last;j++) {
            const end=interval(xs,x-t[j]+span)+1;
            for(let i=interval(xs,x-t[j]-span);i<=end;i++) {
                const k=j*width+i;
                const d=(xs[i]+t[j]-x)**2+(zs[j]-z)**2+(.53*(data[k]-y))**2;
                const contact=.57*(1-smoothstep(d,0,span*span));
                if(contact<=shade[k]) continue;
                const factor=(1-contact)/(1-shade[k]);
                color.setXYZ(k,color.getX(k)*factor,color.getY(k)*factor,color.getZ(k)*factor);
                shade[k]=contact;
            }
        }
    };
    // Barycentric sampling in channel coordinates lands trunks and feet on
    // the same triangles as the visible, curving riverbank.
    return (x,z)=>{
        const j=interval(zs,z), v=(z-zs[j])/(zs[j+1]-zs[j]);
        const r=x-lerp(t[j],t[j+1],v), i=interval(xs,r), u=(r-xs[i])/(xs[i+1]-xs[i]);
        const k=i+width*j;
        return u+v<1 ? data[k]*(1-u-v)+u*data[k+1]+v*data[k+width] :
            data[k+width+1]*(u+v-1)+(1-u)*data[k+width]+(1-v)*data[k+1];
    };
}

function footpaths(w) {
    const {mat,block,box,beam,rng,soil}=w;
    const timber=mat('wood',0x583924,1.51,.92), post=mat('wood',0x513429,.66,2.4);
    const metal=mat('tile',0x303235);
    const choice=(name,palette)=> {
        const choices=palette.map(c=>name==='stone' ? w.paver(c,1.4,.73) : mat(name,c,1.4,.73));
        return ()=>choices[floor(rng()*choices.length)];
    };
    const granite=choice('stone',[0xcabdad,0xb9afa4,0xbfb6ac,0xaaa39b]);
    const planks=choice('wood',[0xb77b4f,0xa7744b,0xa6734e,0x936548]);
    const rail=(x,z,h,length,side=0,level=1)=>{
        const count=Math.ceil(length/1.65);
        const a=side?0:1,b=side?1:0;
        for(let i=0;i<=count;i++) {
            const u=x+a*i*length/count,v=z+b*i*length/count;
            box(post,u,h+level*.5-.16,v,.129,level+.41,.129);
            box(metal,u,h+level+.08,v,.152,.07,.152);
        }
        for(const y of [.39,level]) box(timber,x+a*length/2,h+y,z+b*length/2,a*length+.11,.084,b*length+.11);
        block(x+a*length/2,z+b*length/2,a*length+.11,b*length+.11,h-.19,h+level+.12);
    };
    // The courses meet at full pitch. Seat the cap on the top course and
    // carry it across the whole face, leaving the opening for the pier.
    for(let i=-22;i<72;i++) {
        for(let j=0;j<3;j++) {
            const width=j===2 ? .71 : .88;
            box(granite(),22.38+j*.88+width/2,bank-.15-rng()*.008,i+.5,width,.3,1);
        }
        for(let j=0;j<4;j++) box(granite(),25.08,bank-.31-j*.52,i+.5-.5*(j%2),.46,.52,1);
        if(i<-2 || i>1) box(granite(),25.08,bank+.0475,i+.5,.46,.195,1);
    }
    for(let i=-21;i<72;i+=6) if(abs(i)>3.9) {
        const z=i+.44;
        beam(post,[25,bank-.12,z],[25,bank+.63,z],.115,.11,8);
        beam(metal,[25,bank+.58,z],[25,bank+.68,z],.128);
        block(25,z,.22,.22,bank,bank+.71);
    }
    for(let i=0;i<12;i++) for(let j=0;j<3;j++) {
        // Stop the cross path at the first towpath slab.
        const width=i===11 ? .38 : 1;
        box(granite(),11+i+width/2,bank-.155,(j-1)*.8,width,.31,.8);
    }
    for(const x of [0,12]) {
        const start=x===0?4:2,n=(62-start)*2;
        const slope=(climb(x,62)-climb(x,start))/(62-start);
        for(let i=0;i<n;i++) {
            const z=start+.25+.5*i,y=climb(x,z);
            box(granite(),x,y-.195,z,2.49,.39,.495);
            if (i%4===0) {
                box(post,x+1.25,y+.28,z,.125,1.56,.125);
                box(metal,x+1.25,y+1.07,z,.149,.08,.15);
                if(i+4<=n) for(const h of [.5,.96])
                    beam(timber,[x+1.25,y+h,z],[x+1.25,y+2*slope+h,z+2],.056);
            }
        }
        for(let i=0;i<n/4;i++) {
            const z=start+2*i;
            block(x+1.25,z+1,.11,2,climb(x,z)-.48,climb(x,z)+1.7);
        }
        box(post,x+1.25,climb(x,62)+.36,62.25,.13,1.57,.13);
        for(const z of [8,21,37,54]) w.lantern(x-1.65,soil(x-1.65,z)-.045,z,.68);
    }
    for(let x=-1;x<14;x++) for(let i=0;i<3;i++)
        box(granite(),x,turn-.175,62.5+i,.991,.35,.993);
    box(granite(),12,bank-.175,1.6,2.5,.35,.797);
    // Roofed rest stop next to the overhanging lookout.
    for(let i=0;i<46;i++) box(planks(),-8.5+(i+.5)*.25,lookout-.108,1.25,.249,.216,5.5);
    for(const z of [-1.4,3.9]) {
        box(timber,-2.75,lookout-.29,z,11.55,.31,.26);
        for(const x of [-8.23,-5.42,-2.7,0,2.83]) {
            const h=soil(x,z)-.79;
            box(post,x,(lookout+h)/2,z,.26,lookout-h,.26);
        }
    }
    rail(-8.3,-1.38,lookout,11.14,0,.67);
    rail(2.83,-1.38,lookout,5.22,1);
    rail(-8.3,-1.38,lookout,5.22,1);
    rail(-8.3,3.84,lookout,7);
    for(const x of [-7.96,-3.9]) for(const z of [-.89,3.35]) {
        box(post,x,lookout+1.37,z,.237,2.86,.237);
        box(timber,x,lookout+2.61,z,.54,.22,.55);
        block(x,z,.24,.24,lookout-.12,lookout+2.75);
    }
    for(const z of [-.89,3.35]) box(timber,-5.93,lookout+2.78,z,5.52,.25,.21);
    for(const x of [-7.96,-3.9]) box(timber,x,lookout+2.78,1.23,.21,.25,5.76);
    const tiles=mat('tile',0x3c4145,6,3);
    for(const side of [-1,1]) {
        box(tiles,-5.93+side*1.51,lookout+3.32,1.23,3.27,.2,6.38,0,0,-side*.34);
        for(let i=-10;i<=10;i++) box(timber,-5.93+side*1.51,lookout+3.16,1.23+i*.302,3.26,.108,.1,0,0,-side*.34);
        for(let i=0;i<8;i++) block(-5.93+side*(i+.5)*.39,1.23,.39,6.38,
            lookout+3.54-i*.14,lookout+3.98-i*.14);
    }
    box(metal,-5.93,lookout+3.92,1.23,.32,.24,6.59);

    // Tee landing. Mortised beams carry the boards, piles reach below the bed.
    const jetty=1.13, face=25.31, step=(34-face)/36;
    for(let i=0;i<36;i++) box(planks(),face+(i+.5)*step,jetty-.077,0,step-.001,.154,2.86);
    for(let i=0;i<40;i++) box(planks(),35.25,jetty-.077,(i-19.5)*.25,2.5,.154,.249);
    for(const z of [-1.19,1.19]) {
        box(timber,29.7,.83,z,9.95,.3,.24);
        for(const x of [27,30,33]) {
            beam(post,[x,-8,z],[x,1.5,z],.148);
            beam(metal,[x,1.38,z],[x,1.47,z],.156);
            block(x,z,.29,.29,-8,1.54);
        }
    }
    for(const x of [34.23,36.31]) {
        box(timber,x,.83,0,.22,.3,10.2);
        for(const z of [-4.76,-2.24,2.24,4.76]) {
            beam(post,[x,-8,z],[x,1.56,z],.155);
            beam(metal,[x,1.39,z],[x,1.54,z],.169);
            block(x,z,.31,.31,-8,1.56);
        }
    }
    block((face+34)/2,0,34-face,2.86,.69,jetty);
    block(35.25,0,2.5,10,.69,jetty);
    const overWater=(x,z)=>x>=face && x<=36.5 && abs(z)<=(x<34?1.43:5);
    const indoors=(x,y,z)=>x>=-9 && x<=-2.8 && abs(z-1.23)<3.1 && y<lookout+3.6;
    const ground=(x,z)=>{
        if(overWater(x,z)) return jetty;
        if(x>=-8.5 && x<=3 && z>=-1.5 && z<=4) return lookout;
        if(x>=22.38 && x<=25.33 && z>=-22 && z<=72) return bank;
        if(x>=11 && x<=23 && abs(z)<=1.2) return bank;
        if(x>=-1.5 && x<=13.5 && z>=62 && z<=65) return turn;
        if(abs(x)<=1.24 && z>=4 && z<=62) return climb(0,z);
        if(abs(x-12)<=1.24 && z>=1 && z<=62) return climb(12,z);
        return max(0,soil(x,z));
    };
    const walkable=(x,z)=>ground(x,z)>.13;
    return {ground,walkable,indoors};
}

function undergrowth(w) {
    const {rng,soil}=w;
    const {geo,material}=fern(w);
    const group=new T.InstancedMesh(geo,material,1900);
    const obj=new T.Object3D();
    let n=0;
    for(let i=0;i<346;i++) {
        const x=[-2.17,2.17,10,14.14,21.44][i%5]+rng()-.5,z=6+55*rng(),y=soil(x,z);
        if(y<.22 || y>climb(x,z)+2) continue;
        for(let j=0;j<5;j++) {
            obj.position.set(x,y-.055,z);
            obj.rotation.set(.25*rng(),j*2.4+rng(),rng()*.32-.16);
            obj.scale.setScalar(.44+rng()*.48);
            obj.updateMatrix();
            group.setMatrixAt(n++,obj.matrix);
        }
    }
    group.count=n;
    group.receiveShadow=true;
    w.scene.add(group);
    group.computeBoundingSphere();
    return group;
}

export function build(w) {
    w.soil=terrain(w);
    const {ground,walkable,indoors}=footpaths(w);
    w.indoor=indoors;
    const ferns=undergrowth(w);
    hillsides(w,course,extent);
    delete w.embedRock;
    scarlet(w,lookout+1.58);
    const update=river(w,course);
    return {
        views:[
            {eye:[0,lookout+1.58,0],at:[0,28.5,-100],fov:35,portraitLift:19},
            {eye:[31.67,2.71,.46],at:[39.58,1.32,-2.75],fov:66},
            {eye:[23.72,2.78,20],at:[24.3,2.14,-4],fov:58},
            {eye:[-33,162,111],at:[16,18,-87],fov:58,fly:true}
        ],
        light:[
            [[-.15,.39,-.94],0xfff1df,2.93,1.34,.97,0xc0d9ec,0x8fb4cb],
            [[.14,.95,-.38],0xfff8f1,3.34,1.45,.96,0xc8dceb,0x4c88c1],
            [[-.69,.29,.31],0xffa972,3.35,1.02,.95,0xe9bf9c,0x746592]
        ],
        radius:394,flightMargin:47,ceiling:254,landingRadius:85,walkFov:57,
        flightSpeed:eye=>9+min(41,eye.y*.45),shadow:[12,17,24,94],fog:.00395,
        ground,walkable,occupied:update.occupied,
        update(t,camera) {
            update(t,camera);
            ferns.visible=ferns.boundingSphere.distanceToPoint(camera.position)<43*camera.projectionMatrix.elements[5];
        }
    };
}
