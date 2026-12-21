import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=110';
import { soil, left, right, crest } from './chidorigafuchi-banks.js?v=110';

const {sin,cos,abs,max,min,PI}=Math;

const V=T.Vector3;

export function orchard(w) {
    w.soil=soil;
    const detail=archingTrees(w);
    // Original full and compact planting seeds, independent of how many
    // petals now settle on the longer southern waterline.
    let seed=w.ultra?3682401910:4070580510;
    const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function tree(x,z,h,detail=0,pine=false) {
        const y=soil(x,z);
        // Hold a notch in the wooded ridge above the bend, leaving the
        // window grids on the northern horizon visible between the crowns.
        if(z<-45 && abs(x)<-z*.63) {
            const u=x/-z;
            const crown=.08+.095*T.MathUtils.smoothstep(-u,.09,.56)
                -.028*T.MathUtils.smoothstep(u,.0,.19)+.12*T.MathUtils.smoothstep(u,.24,.55);
            const grade=pine ? crown : crown-.067;
            h=min(h,7.3-z*grade-y);
        }
        if(h<2.1)return;
        if(z>82 && abs(x+z*.14)<.24*z) h=min(h,max(2.1,5.4+z*.055-y));
        const green=[0x275726,0x528334,0x3f6521,0x457521,0x496a22];
        const petals=[0xfff3f2,0xffddda,0xffe5ea,0xffd1db];
        const t=pine?green:petals;
        w.tree(pine && r()<.23 ? 'cedar':'sakura',x,y,z,h,t[Math.floor(r()*t.length)],detail);
    }
    // Restart at the avenue so changing the number of trees on the
    // north bend never reseeds the trees bordering the walk.
    for(const south of [false,true]){
      if(south)seed=w.ultra?4289948691:1698037904;
      const start=south?(w.ultra?-33.837918:-34.383486):-208;
      for(let z=start;z<=(south?183:-38);z+=5.5+r()*2.4){
        const near=abs(z+24)<71;
        tree(crest(z)-6.7,z,9.3+r()*3.9,near?(abs(z+22)<10 ? 2:1):0);
        // Keep the access stairs and the ascent from the greenway clear.
        if(abs(z-27)>4 && abs(z+14)>16)
            tree(crest(z)+(z>2 && z<23 ? -10:.49),z,8.1+r()*4,near?1:0);
        tree(right(z)+5.7+r()*1.7,z,7.3+r()*3.4,near?1:0);
        tree(right(z)+11+r()*3,z+r()*3,9+r()*6,0,true);
      }
    }
    // The unlit shoulder of Kitanomaru cuts across the foot of the
    // glass tower. It is visible again from the reverse bend.
    for(let z=-213;z<-167;z+=6) {
        for(let x=-15;x<=3;x+=4){
            if(x<right(z)+2)continue;
            const a=x+.89*sin(z),h=14.3+1.2*cos(x+z);
            w.tree('sakura',a,soil(a,z),z,h,0x4e762b,0);
        }
    }
    for(let z=-181;z<-130;z+=6.4){
        for(let x=-8;x<43;x+=5.7){
            if(x>right(z)+7)tree(x+r()*3,z+r()*4,12+r()*9,0,true);
        }
    }
    // Dark woodland extends right up to the city blocks in every direction.
    // As with the avenue, seed the southern rows independently.
    for(let row=0;row*7.1<514;row++){
      if(row===31)seed=w.ultra?1467529408:863206980;
      const z=row*7.1-258;
      for(let x=-275;x<275;x+=7.1){
        const a=x+6*r(),b=z+6*r(),d=max(crest(b)-a,a-right(b)-6);
        if(d<9 || (d>120 && r()<.39))continue;
        tree(a,b,7+r()*11,0,d>24 ? r()<.97 : r()<.84);
      }
    }
    // Continue the two rows to the stone crossings at the remote bends.
    // Use low crowns outside the flight area to preserve the city silhouette.
    for(const sign of [-1,1]) {
        for(let z=sign<0 ? -222:130;z<(sign<0?-154:226);z+=5.7) {
            const d=4.5+1.37*cos(z);
            tree(left(z)-d,z,6.4+r()*4);
            tree(right(z)+d,z,6.1+r()*3.5);
            tree(crest(z)-7,z,9+r()*3.2,0,true);
        }
    }
    // Layered evergreens mask the lower floors of the offices beyond
    // the hairpin. Their outer crowns read against the warm windows.
    for(const [x,z,top] of [
        [-26,-140,24.9],[-21,-143,22.8],[-15,-148,18.9],[-12,-152,17.4],
        [-5,-160,23.6],[.3,-165,21.2],[5,-167,19.4],[9,-172,19],
        [26,-239,24.5],[32,-238,23.6],[36,-234,20.4],[42,-240,18.4]
    ]){
        for(let i=-1;i<=1;i++){
            const u=x+i*3,v=z-i*3.6,y=soil(u,v);
            w.tree('sakura',u,y,v,top-y-abs(i)*1.27,0x416525,0);
        }
    }
    return detail;
}

// The weighted boughs below the upright crown are authored in metres. A
// drooping shoot and its forks share the same timber spline at each socket.
function archingTrees(w) {
    // Give the weighted boughs their own seed. Replanting the bank must
    // never move a low fork into the path of the camera.
    let seed=178;
    const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const bark=agedBark(w);
    const prepare=bark.onBeforeCompile;
    bark.onBeforeCompile=s=>{
        prepare(s);
        s.uniforms.uplights=w.lampMix;
        s.fragmentShader='uniform float uplights;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
            float up=(1.-smoothstep(-27.,-13.,site.z))*uplights
                *(1.-smoothstep(65.,125.,-site.z))*(1.-.58*step(0.,site.x));
            float rimLight=.51+.49*dot(normal,normalize(mat3(viewMatrix)*vec3(.61,-.58,.53)));
            outgoingLight+=up*(.028+pow(max(0.,rimLight),4.)*.64)*(1.-smoothstep(5.,18.,site.y))
                *diffuseColor.rgb*vec3(1.05,.57,.29);
            #include <opaque_fragment>`);
    };
    const blossom=petalWood(w,false), needles=petalWood(w,true);
    const rand=(lo,hi)=>lo+r()*(hi-lo);
    const add=(a,x,y,z)=>new V(a.x+x,a.y+y,a.z+z);
    const scaffolds=[];
    let wood,clusters,fine;
    function begin(z) {
        wood=new MeshData();
        wood.limbs=[];
        clusters=[[],[]];
        fine=z>-117 && z<26;
    }
    function flush(pine=false) {
        // Keep the finest twigs at the end of each index buffer. The
        // aerial lens can drop them while retaining every blossom spray.
        const g=wood.geometry(), indices=g.index.array;
        const stems=[],boughs=[],twigs=[];
        wood.limbs.forEach(({start,width},i)=>{
            const end=wood.limbs[i+1]?.start ?? indices.length;
            (width>.085 ? stems : width>.03 ? boughs:twigs).push(...indices.subarray(start,end));
        });
        const mesh=w.mesh(g,bark,fine);
        mesh.name=pine?'Kuromatsu':'Somei Yoshino • scaffold';
        if(twigs.length || boughs.length){
            indices.set(stems);
            indices.set(boughs,stems.length);
            indices.set(twigs,stems.length+boughs.length);
            g.computeBoundingSphere();
            // Preserve the main fork at any range. The blurred water
            // pass cannot resolve the smaller tapering shoot tips.
            const level={g,close:stems.length+boughs.length,far:stems.length,count:indices.length};
            scaffolds.push(level);
            mesh.onBeforeRender=(renderer,scene,camera)=>{
                g.setDrawRange(0,camera.position.y<0 ? level.far:level.count);
            };
        }
        for(let i=0;i<2;i++){
            const list=clusters[i];
            if(!list.length)continue;
            const {templates,material}=pine?needles:blossom;
            const spray=new T.InstancedMesh(templates[i],material,list.length);
            list.forEach(([pose,color],k)=>{
                spray.setMatrixAt(k,pose);spray.setColorAt(k,color);
            });
            spray.name=pine?'Pine whorls':'Blossom trusses';
            spray.receiveShadow=true;
            spray.castShadow=fine;
            spray.renderOrder=1;
            w.scene.add(spray);
        }
    }
    function fan(p,angle,pitch,roll,length,color,cell=1) {
        const dir=new V(cos(angle)*cos(pitch),sin(pitch),sin(angle)*cos(pitch));
        const u=new V(-sin(angle),0,cos(angle)).applyAxisAngle(dir,roll);
        const n=new V().crossVectors(u,dir);
        const matrix=new T.Matrix4().makeBasis(u.multiplyScalar(length*rand(.87,1.17)),
            dir.multiplyScalar(length),n.multiplyScalar(length)).setPosition(p);
        clusters[cell].push([matrix,color]);
    }
    function spray(p,side,a,droop,phase) {
        const count=fine?5:4;
        const size=(fine?1.11:1.51)*(1.-.29*T.MathUtils.smoothstep(-p.z,61,118));
        const base=new T.Color(r()<.38?0xffe5e4:0xfffaf6).multiplyScalar(rand(.83,1.25));
        for(let j=0;j<count;j++){
            const b=a+2.4*j,reach=rand(.62,1.42);
            const q=add(p,side*(cos(b)*reach+.34),sin(b*1.57)*.51-droop*rand(.07,.72),sin(b)*reach);
            const joint=add(p.clone().lerp(q,.51),rand(-.14,.14),rand(-.04,.24),rand(-.13,.13));
            limb(wood,[p,joint,q],[.029,.018,.005],3);
            for(let k=0;k<(fine?6:5);k++){
                const b2=b+k*2.4;
                const v=joint.clone().lerp(q,rand(-.3,1.04));
                const s=size*rand(.63,1.17),up=rand(-.91,1.32)-.26*droop;
                const c=base.clone().multiplyScalar((.91+.21*cos(phase+b))*(.99+.21*sin(up)));
                fan(v,b2,up,rand(-1.55,1.55),s,c,fine && r()<.36?0:1);
            }
        }
    }
    function arch(z,side,span,tip,drift,base,liftCrown=0) {
        const x=side===1 ? crest(z)+base : right(z)+(z>12 && z<155 ? max(base,5.2):base);
        const y=soil(x,z);
        wood.ground=y;
        const root=new V(x,y,z);
        const a=add(root,side*.29,1.01,.14),fork=add(a,side*.68,.7,-.27);
        const trunk=[add(root,0,-.65,0),root,a,fork,add(fork,side*.27,.82,.2),add(fork,-side*.66,2.75,.32)];
        roundedLimb(wood,trunk,[.34,.51,.36,.295,.195,.058],fine?14:8);
        w.block(x,z,.74,.74,y-.18,y+1.23);
        for(let i=0;i<6;i++){
            const dx=cos(i*2.4)*.84,dz=sin(i*2.4)*.84;
            limb(wood,[add(root,.14,.6,0),add(root,dx*.62,.01,dz*.62),add(root,dx,-.45,dz)],[.24,.16,.08],7);
        }
        const tuck=T.MathUtils.smoothstep(-z,66,115)*(1.-T.MathUtils.smoothstep(-z,145,177));
        const reach=(u,h,d)=>new V(x+u*side*span,h-max(0,h-5.2)*tuck*.51,z+d+drift*u);
        for(let i=0;i<5;i++){
            const branch=i===0 || i===1;
            const dist=[1,.8,.63,.55,.23][i];
            const dz=[0,2.48,-2.62,.52,-.17][i]+rand(-.62,.62);
            const endY=(branch ? tip+.47*i : i===2 ? y+2.1 : y+3.8+(i-3)*1.63)+liftCrown;
            const start=i===4 ? trunk[5] : i===3 ? trunk[4] : i===1 ? a : fork;
            const lift=(branch ? 1.3 : 2.08)+.21*span+liftCrown*.71;
            const p=reach(dist*.42,start.y+lift*.72,dz*.31);
            const elbow=add(start.clone().lerp(p,.54),.14,.58*cos(z+i),.49*sin(z+2*i));
            const q=reach(dist*.71,.65*start.y+.35*endY+lift*(.56+.15*sin(z*3+i)),dz*.64);
            const end=reach(dist,endY,dz);
            const mid=add(q.clone().lerp(end,.61),rand(-.26,.26),rand(.12,.69),rand(-.29,.29));
            const size=i===0 ? 1.14 : i===4 ? .41 : .8;
            const kink=add(p.clone().lerp(q,.42),.37*cos(z),.48*sin(z+i),.45*sin(2*z+i));
            const knurl=add(q.clone().lerp(mid,.62),.14*cos(z+i),.41*cos(z+3*i),.26*sin(i-z));
            roundedLimb(wood,[start,elbow,p,kink,q,knurl,mid,end],
                [.154,.19,.14,.108,.088,.066,.043,.011].map(n=>n*size),fine?8:6);
            // Secondary forks arc around the lit masses. Give them their
            // own irregular joints and fruiting spurs on the exposed side.
            if(fine && span>8 && i<4) {
                for(let j=0;j<4;j++){
                    const stem=[elbow,p,q,mid][j], phase=z*4.19+i*1.77+j*.89;
                    const len=(.74+.31*cos(phase))*(1.-.11*j);
                    const dir=(cos(phase*2)<-.25 ? -.94:1.43)*side;
                    const bend=add(stem,dir*.54*len,.62*sin(phase),1.19*len);
                    const knuckle=add(bend,dir*len,.38+.7*cos(phase),1.17*len);
                    const spur=add(knuckle,dir*.54*len,.82*sin(phase),.69*len);
                    const last=add(spur,dir*.83*len,.71*cos(phase*3),.37*len);
                    limb(wood,[stem,bend,knuckle,spur,last],[.086,.063,.049,.026,.009].map(v=>v*size),5);
                    for(let n=0;n<6;n++){
                        const a=phase+2.4*n;
                        const t=[knuckle,spur,last][n%3];
                        const u=add(t,.47*cos(a),.34*sin(a),.33);
                        const v=add(u,.46*cos(a+.72),.44*sin(a+.72),.11);
                        limb(wood,[t,u,v],[.023,.015,.004],3);
                        for(let k=0;k<3;k++){
                            const b=a+2.4*k;
                            fan(v,b,.76*sin(b),1.05*cos(b),.51+.15*cos(phase+k),
                                new T.Color(0xfff3f0).multiplyScalar(.78+.34*sin(b)),0);
                        }
                    }
                }
            }
            // Spread the weight into unequal fans, so the bottom edge breaks
            // into individual pendants instead of one solid scalloped skirt.
            for(let j=0;j<(fine ? 6:4);j++){
                const base=[p,q,mid,end,q,mid][j],sign=j%2?1:-1;
                const tip=add(base,side*rand(-.36,.67),rand(-.63,.7),sign*rand(.48,1.68));
                const joint=add(base.clone().lerp(tip,.57),rand(-.17,.17),.28,rand(-.11,.11));
                limb(wood,[base,joint,tip],[.055*size,.033*size,.017*size],fine?6:4);
                spray(tip,side,i*2.4+j,branch?1:0,z);
            }
        }
    }
    // Low fans, descending into the moat at the outside of the bend.
    // Their tips reach far beyond the vertical crowns on the promenade.
    for(const [z,span,h,dz,base] of [
        [-33,6,6.3,1,.8],[-45,11,7,-2,2.9],[-54,12,6.9,1,1.4],[-62,11,6.8,-.8,1.1],
        [-69,10,6,-2,3.2],[-76,10.5,6,-1,3.1],[-84,10.3,5.7,2,3.2],
        [-91,11,5.4,1,2.7],[-97,10,5.1,1.6,3.2],[-101,9,4.6,-1.6,3.8],
        [-105,9.1,5.3,-1,3.4],[-111,9.7,4.2,1,3.5],[-119,10,4.5,1,4],
        [-126,9,4,0,3.7],[-137,9,5,1.4,3.3],[-151,10,4,0,2.65],
        [-6,10,5,-1,.5],[34,11,4,1,.79],[39,11,4.2,1.4,.6],[51,10,4.6,0,.64],
        [62,12,4.4,1.1,.82],[77,12,4.4,1.1,.7],[92,12,4,.3,.7],[111,12,4,-1,.5]
    ]){
        begin(z);
        if(z===-6)seed=3686805538; // Independent seed for the landing and southern promenade.
        if(z===34)fine=true; // Detailed sprays beside the landing.
        arch(z,1,span,h,dz,base);
        flush();
    }
    // Overlapping trees create the long white overhang. The oldest
    // limbs are rooted high on the rampart; the lowest skirts skim the water.
    for(const [z,span,h,dz,base] of [
        [-6,10,3.36,-3,4],[-19,9,4,-1,5],[-29,10,5.4,-2,4],
        [-36,9.6,6.8,-1.3,4.4],[-40,10,7.2,-1,5.1],[-41,11,6.7,1.8,7.4],
        [-44,10.8,6.5,-1.4,6.8],[-48,10.1,7.4,1.1,5.8],[-53,10,6.3,-1,6],
        [-60,9.1,5.9,-1,5],[-71,9.2,5.6,1,5.8],[-80,8,5.71,1,4],
        [-91,8.5,5.2,-1,4.8],[-102,9,4.3,-2,4],[-113,8.3,4.3,-.7,5],
        [-124,8,3.42,1,5],[-135,9,4,-1,4.5],[-144,11,4,1,6],[-157,10,4.7,1,5],
        [9,8.8,3.52,.2,4],[22,9.5,3.8,1.6,4],[32,10.4,3.28,.4,5],
        [44,9,3.5,0,4],[57,10,3.8,1,4],[68,11,4.6,1,5],[81,11,4,1,5],[95,10,4,0,4],
        [-30,10.6,6.47,1.45,6.64],[-46,10.94,6.27,.5,5.25],
        [106,10.4,4.36,.18,4],[117,11,4.6,1,4.5],[129,11.4,4.81,-2,4],
        [142,10,4.4,-2,4.6],[157,11,4.8,-1,5],[-173,10,4.8,1,5],[-188,11,4.3,0,4]
    ]){
        if(z===9)seed=2966924958; // Preserve the white boughs over the bastion.
        const south=z>10 && z<140;
        begin(z);
        arch(z,-1,span,south ? h+(z<88?4.6:2):h,dz,base);
        flush();
    }
    // Keep the promenade tree independent of the low and distant fans.
    const avenueSeed=seed;
    // The lowest fans on the outside of the curve cross the greenway
    // rail in silhouette. Give them shorter, downward curling shoots.
    for(const [z,span,h,dz,base] of [
        [-48,13.7,7.75,1.3,.91],[-55,13.3,6.55,-.6,1.1],[-63,12.6,6.2,-1.4,1.9],
        [-72,11,5.77,.72,1.3],[-81,10.3,5.89,-1,1.4]
    ]){
        begin(z);arch(z,1,span,h,dz,base);flush();
    }
    for(let z=132;z<=222;z+=12.5){
        begin(z);
        arch(z,1,11.6+1.26*cos(z),4.7+sin(z),2.2*sin(z),1.22);
        if(z>159)arch(z,-1,10.7,4.16+sin(z),cos(z),4.74);
        flush();
    }
    seed=avenueSeed;
    // An old, lopsided avenue tree spans the walk above the lanterns.
    // Its main arm clears the opening onto the water at head height.
    begin(2.7);
    const root=new V(crest(2.7)-6.31,6.2,2.7);
    wood.ground=6.2;
    const fork=add(root,1.04,2.46,-.21);
    const shoulder=add(fork,1.39,1.18,.1);
    const beam=add(shoulder,2.13,-.045,-.31);
    const spur=add(beam,1.87,-.33,.59);
    roundedLimb(wood,[add(root,0,-.3,0),add(root,-.19,1,.22),fork,shoulder,
        add(shoulder,1.11,-.22,.22),beam,spur,add(spur,1.25,.23,.34)],
        [.43,.32,.26,.184,.131,.084,.041,.012],13);
    w.block(root.x+.21,root.z,.84,.8,6,8.68);
    for(let k=0;k<14;k++) {
        const base=[shoulder,beam,spur][k%3];
        const tip=add(base,rand(-.29,1.91),rand(.46,1.16),rand(-1.52,1.37));
        const bend=add(base.clone().lerp(tip,.61),.22,.1,.11);
        roundedLimb(wood,[base,bend,tip],[.078,.047,.008],6);
        spray(tip,1,k*2.4,0,k);
    }
    for(let i=0;i<32;i++) {
        const p=shoulder.clone().lerp(beam,r());
        const q=add(p,-.29,rand(-.26,.19),rand(.21,1.02));
        limb(wood,[p,add(p.clone().lerp(q,.58),.05,.12,0),q],[.032,.022,.006],5);
        for(let j=0;j<6;j++)fan(q,rand(-3.14,3.14),rand(-.73,.64),rand(-1.42,1.42),rand(.41,.71),
            new T.Color(0xfff5ee).multiplyScalar(rand(.73,1.24)),0);
    }
    flush();
    // Level, asymmetric pads on the black pines break the rounded skyline.
    function pine(z,x,h=rand(6.9,11.7)){
        begin(z);
        const root=new V(x,soil(x,z),z);
        wood.ground=root.y;
        const spine=[add(root,0,-.43,0),add(root,.21,h*.26,-.24),add(root,-.57,h*.53,.17),add(root,.43,h*.76,.35),add(root,1.3,h,-.07)];
        roundedLimb(wood,spine,[.41,.31,.23,.155,.031],10);
        w.block(x,z,.72,.74,root.y-.3,root.y+h*.61);
        for(let j=0;j<14;j++) {
            const u=j/14,k=1+Math.floor(u*3),a=j*2.4+z;
            const p=spine[k].clone().lerp(spine[k+1],u*3%1),size=rand(2.4,4.4)*(1.09-u*.75);
            const tip=add(p,size*cos(a),rand(-.53,.57),size*sin(a));
            const bend=add(p.clone().lerp(tip,.56),.11,-.31,.19);
            limb(wood,[p,bend,tip],[.109,.078,.024],6);
            for(let i=0;i<17;i++) {
                const b=i*2.4, v=add(tip,cos(b)*.69,r()*.39,sin(b)*.74);
                fan(v,b,rand(-.08,.71),rand(-1.51,1.51),rand(.86,1.82),
                    new T.Color(0x445f2d).multiplyScalar(rand(.58,1.7)),1);
            }
        }
        flush(true);
    }
    for(let z=-112;z<100;z+=9.2)pine(z,crest(z)-rand(10,14));

    // At arm's length, buds have a solid calyx and five folded petals. The
    // finest tassels are supported by short, forked, tapering lateral twigs.
    const flowers=[];
    {
        const line=[spur,add(spur,.76,.06,.23),add(spur,1.4,-.35,.46)];
        begin(spur.z);
        roundedLimb(wood,line,[.041,.024,.006],7);
        for(let j=0;j<11;j++){
            const k=j%2;
            const base=line[k].clone().lerp(line[k+1],r());
            const q=add(base,rand(.13,.55),rand(-.28,.16),rand(-.55,.44));
            const elbow=add(base.clone().lerp(q,.52),.066,.073,.061);
            limb(wood,[base,elbow,q],[.021,.014,.005],6);
            for(let i=0;i<4;i++) {
                const p=elbow.clone().lerp(q,r());
                const v=add(p,rand(-.07,.21),rand(-.21,.17),rand(-.18,.21));
                limb(wood,[p,v],[.006,.0028],4);
                const shade=rand(.57,1.17);
                for(let k=0;k<7;k++){
                    const a=k*2.4, c=add(v,.055*cos(a),.051*sin(a),rand(-.045,.053));
                    const l=rand(.026,.043);
                    limb(wood,[v,c],[.0022,.0013],3);
                    flowers.push([c,l,shade]);
                }
                if(i===1 || i===2)fan(v,rand(0,6.28),rand(-1.18,.77),rand(-1.46,1.46),
                    rand(.47,.84),new T.Color(0xffede3).multiplyScalar(shade),0);
            }
        }
        flush();
    }
    corollas(w,flowers,rand);

    // Old scaffold limbs visible in front of the outer mantle. Vary the
    // height of the knuckles and the direction of the elbows on each fork.
    // Young shoots grow up from the loaded, descending edge of the branch.
    function veteran(z,side,inset,span,crown) {
        begin(z);
        const x=side===1?left(z)-inset:right(z)+inset;
        const y=wood.ground=soil(x,z);
        const root=new V(x,y,z);
        for(let i=0;i<7;i++){
            const a=2.4*i,u=cos(a),v=sin(a);
            const end=add(root,.82*u,soil(x+.82*u,z+.82*v)-y-.21,.82*v);
            roundedLimb(wood,[add(root,.04,.61,0),add(root,.44*u,.1+.2*u,.44*v),end],[.142,.09,.025],6);
        }
        const knee=add(root,side*.22,1.06,.16);
        const fork=add(knee,side*.56,1.47,-.28);
        const high=add(fork,-side*.38,1.35,.36);
        roundedLimb(wood,[add(root,0,-.97,0),root,knee,fork,high],[.36,.445,.34,.29,.19],10);
        w.block(x,z,.92,.92,y-.46,knee.y+.21);
        for(let i=0;i<5;i++){
            const start=i%2?fork:high, turn=i===3?-1:1;
            const length=span*[1,.66,.41,.35,.79][i];
            const points=[start];
            const phase=rand(0,PI*2);
            for(let j=1;j<=8;j++){
                const t=j/8;
                const u=length*t+.17*sin(2.7*j+phase);
                const arc=sin(t*PI*.93)*[2.4,2.08,3.07,2.83,3.29][i]*(side<0?.38:.88);
                const end=[side<0 ? 2.6 : 5.2,6.76,crown,8.15,crown-.83][i];
                const h=T.MathUtils.lerp(start.y,end,t)+arc+.26*cos(phase+1.8*j);
                points.push(new V(start.x+side*turn*u,h,start.z+.81*sin(phase+3*t)+t*(i-2)*.76));
            }
            const sizes=[.236,.18,.168,.117,.14];
            roundedLimb(wood,points,points.map((_,k)=>.012+sizes[i]*(1.-k/8)**1.39),8);
            for(let j=1;j<=8;j++){
                const p=points[j], a=rand(.14,2.82);
                const v=add(p,1.08*cos(a),sin(a)*.94,.32);
                const end=add(v,1.48*cos(a+.42),sin(a+.94)*1.16,.37);
                const taper=1.-.71*(j/8)**2;
                roundedLimb(wood,[p,add(p.clone().lerp(v,.6),.16,-.13,.17),v,end],
                    [.071,.048,.029,.008].map(radius=>radius*taper),5);
                for(let k=0;k<4;k++){
                    const b=phase+k*2.4, q=k===0?p:k%2===0?v:end;
                    const tip=add(q,cos(b)*.72,sin(b)*.53,.21);
                    limb(wood,[q,add(q.clone().lerp(tip,.44),.12,.14,.13),tip],[.024,.012,.004],3);
                    for(let n=0;n<4;n++){
                        fan(tip,b+n*2.4,rand(-.96,1.18),rand(-1.48,1.48),rand(.38,.82),
                            new T.Color(0xfff8f2).multiplyScalar(rand(.72,1.5)),n?0:1);
                    }
                }
            }
        }
        flush();
    }
    veteran(-55,1,3.7,13.5,12.25);
    veteran(-61,1,3.4,11.3,11.4);
    veteran(-25,-1,3.5,13.64,8.68);
    for(const z of [26,39,52,59,72,81,98,113,128,142])pine(z,right(z)+rand(7,10));
    // Silvery curtains crown the stonework. Opposite them the long
    // greenway branches dip down to brush the surface of the water.
    for(const [z,side,span,h,dz,base] of [
        [16,-1,9,6.7,-1,5],[37,-1,11,9,-1,4],[48,-1,10,8.2,.8,3.9],[53,-1,9,9,0,4],
        [62,-1,10,8.3,1,4.2],[74,-1,9.1,6.6,-1,4.3],[88,-1,9,6,1,4.5],
        [43,1,20.7,10.9,.8,1.5],[45,1,16,3.2,.8,1.3],[50,1,18.6,2.1,-.8,1.5],[54,1,17.9,3,.7,1.3],
        [59,1,17.1,4.9,1,1.1],[67,1,15.7,4,.6,1.4],[74,1,15.2,4,-1,1],
        [83,1,14.3,4,1.7,1.2],[98,1,14.4,4.8,-1,1.3],[106,1,14.1,4,1,1.1]
    ]){
        begin(z);
        fine=w.ultra && z<68;
        arch(z,side,span,h,dz,base);
        flush();
    }
    // Second storey on the near slope. Large lateral forks sit
    // behind the older trunks and frame a window over the bend.
    for(const [z,span,h,dz,base,rise] of [
        [-42,13.7,9,1,1.8,7.1],[-48,14.6,9.6,.4,1.2,6.3],
        [-51,12,9.6,2.1,.9,5.6],[-56,12,9,-1,1.3,4.1],
        [-59,10.1,8,-.6,.6,3.3],[-65,10.8,8.1,1.1,.82,2.4]
    ]){
        begin(z);
        arch(z,1,span,h,dz,base,rise);
        flush();
    }
    // Spreading leaders visible against open water. Alternate pendants
    // and new shoots along each taper, leaving the old wood exposed.
    function cascade(knots,thickness,scale) {
        const path=new T.CatmullRomCurve3(knots.map(p=>new V(...p)));
        const points=path.getPoints(24);
        const side=Math.sign(points[0].x);
        roundedLimb(wood,points,points.map((_,i)=>.014+thickness*(1.-i/24)**1.5),7);
        for(let j=7;j<=24;j++){
            const tip=points[j],angle=j*2.4+tip.x*.2;
            const length=scale*rand(.53,1.26);
            const arch=.9*sin(angle);
            const elbow=add(tip,-side*.42*length,.24+arch*length*.59,cos(angle)*length*.6);
            const end=add(tip,-side*length,(arch-.18)*length,cos(angle)*length);
            roundedLimb(wood,[tip,elbow,end],[.053,.027,.008],5);
            for(let k=0;k<6;k++){
                const a=angle+2.4*k;
                const base=elbow.clone().lerp(end,k*.2);
                const bud=add(base,cos(a)*scale*.39,sin(a)*scale*.33,.24*cos(a*3.));
                limb(wood,[base,bud],[.017,.003],3);
                for(let n=0;n<6;n++){
                    const b=a+n*2.4;
                    fan(bud,b,rand(-.9,1.25),rand(-1.4,1.4),scale*rand(.26,.64),
                        new T.Color(0xfff2f4).multiplyScalar(rand(.91,1.63)),n%3===0?1:0);
                }
            }
        }
    }
    begin(-25);
    const east=right(-25)+3.5;
    wood.ground=soil(east,-25);
    const arm=[east-.78,wood.ground+2.53,-25.12];
    cascade([arm,[16,9,-24],[13.4,7.2,-23.6],[11.4,6.2,-23],[9.6,5.1,-23.4],[7.72,3.6,-23.7]],.195,.69);
    cascade([arm,[14,7.6,-26],[12.2,6.7,-26],[11.3,5.4,-25.5],[10.6,3.65,-25.6],[9,2.98,-25.8]],.17,.76);
    cascade([arm,[17,11,-29],[14.8,11.8,-30],[14.1,11.53,-31],[13,10.6,-31.6]],.22,1.08);
    flush();
    // Finer sprays touch the silhouette of the grass without
    // covering the low blue skiffs in the open channel.
    for(const [z,base] of [[-53,6],[-60,5],[-71,5.8],[-80,4],[-91,4.8],[-102,4],[-113,5]]){
        begin(z);
        const x=right(z)+base,y=wood.ground=soil(x,z);
        for(let k=0;k<2;k++){
            const drift=2.25*cos(z+k*2.7);
            const reach=base+1.9+.78*sin(z*2.1+k);
            cascade([[x-.97,y+1.71,z-.13],[x-3.6,9,z+.3],[x-reach*.67,7.7,z+drift*.46],
                [x-reach*.91,5.4,z+drift*.74],[x-reach,2.56+.51*sin(z+k),z+drift]],.145,.94);
        }
        flush();
    }
    begin(-55);
    const west=left(-55)-3.7;
    wood.ground=soil(west,-55);
    const crook=[west+.78,wood.ground+2.53,-55.12];
    cascade([crook,[-22,8.6,-51],[-19.2,9.3,-49.4],[-16,9,-48],[-14,7.5,-49],[-12.5,5.6,-49]],.23,1.36);
    cascade([crook,[-21,10.6,-50],[-19,12,-48],[-16,12.1,-47],[-14.5,11.3,-47]],.23,1.46);
    cascade([crook,[-23.5,9,-51],[-24,13,-49],[-20.4,15.9,-49],[-18.8,16.1,-49]],.21,1.38);
    cascade([crook,[-22,10.8,-49],[-18.4,13,-47],[-15.9,14.6,-47],[-14.81,14.41,-47]],.18,1.36);
    // A few windward limbs cross in front of the illuminated mantle.
    // Their lateral shoots thin from branch to twig to flowering tip.
    function leader(points){
        const spine=new T.CatmullRomCurve3(points.map(p=>new V(...p))).getPoints(15);
        for(let i=3;i<15;i++)spine[i].y+=.095*sin(i*2.6+points[1][1]);
        roundedLimb(wood,spine,spine.map((_,i)=>.011+.179*(1.-i/15)**1.44),8);
        for(let i=5;i<=15;i++){
            const base=spine[i],s=i%4===0?-1:1;
            const a=add(base,s*rand(.085,.38),rand(.08,.59),.19);
            const b=add(a,rand(-.19,.58),rand(.09,.69),.26);
            const c=add(b,rand(.13,.78),rand(-.19,.37),.16);
            roundedLimb(wood,[base,a,b,c],[.044,.029,.015,.004],5);
            for(let j=0;j<7;j++){
                const u=a.clone().lerp(c,r());
                const q=add(u,rand(-.53,.54),rand(-.31,.64),rand(.06,.22));
                limb(wood,[u,q],[.019,.002],3);
                for(let n=0;n<5;n++)fan(q,n*2.4,rand(-1.,1.16),rand(-1.41,1.31),rand(.41,.84),
                    new T.Color(0xffefe6).multiplyScalar(rand(.76,1.56)),0);
            }
        }
    }
    leader([crook,[-21,8,-48],[-18,10.2,-43],[-16,10.1,-42],[-13.5,9.9,-42],[-10.4,8.2,-44]]);
    leader([crook,[-21.3,8.5,-49],[-19.1,11.4,-44],[-17,12.2,-42],[-15,12.4,-42]]);
    leader([crook,[-21,7.4,-49],[-18,7.6,-46],[-14.7,8.1,-44],[-12.1,7,-43],[-10.6,5.9,-43]]);
    flush();
    for(const [z,h] of [[175,10],[181,11.8],[186,10.7],[193,10.2]])pine(z,right(z)+6,h);
    return camera=>{
        // Below a pixel in projection, let the finer shoots resolve into the sprays.
        const lens=camera.projectionMatrix.elements[5];
        for(const level of scaffolds){
            const g=level.g,d=g.boundingSphere.distanceToPoint(camera.position)/lens;
            level.count=d>31 ? level.far : d>12 ? level.close : g.index.count;
            g.setDrawRange(0,level.count);
        }
    };
}

// Follow the centreline through the hairpin bends, even where the
// opposing banks both lie to the west of the overlook.
function bankField(s){
    s.uniforms.channel={value:Float32Array.from({length:53},(_,i)=>{
        const z=i*10-260;
        return (left(z)+right(z))*.5;
    })};
    // The LED response fully replaces solar shading at night. Bypass
    // the directional shadow filter in that state, keeping fog and coverage.
    s.fragmentShader=s.fragmentShader
        .replace('#include <lights_fragment_begin>','if(lamps<1.) {\n#include <lights_fragment_begin>')
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n}');
    s.vertexShader=`
        uniform float channel[53];
        varying float eastBank;
        float eastern(vec3 p){
            float f=clamp(p.z*.1+26.,0.,51.999);
            int k=int(f);
            return step(mix(channel[k],channel[k+1],fract(f)),p.x);
        }
    `+s.vertexShader;
}

// Both canopy systems share a photometric response. Grey levels from
// the premultiplied atlas preserve the fine black stems between petals.
const bloomLight=`
    varying float eastBank;
    vec3 yozakura(vec3 p,float reflectance){
        float patchA=sin(.67*p.z+.56*p.x+.27*p.y+.6*sin(1.2*p.y));
        float patchB=sin(1.49*p.x-1.72*p.y+.48*p.z+.6*sin(p.x*3.));
        float veil=.64+.27*patchA+.19*patchB+.139*sin(3.76*p.z+3.2*p.x-3.7*p.y);
        float reach=(1.-.74*smoothstep(8.,18.,p.y))*(1.-.57*smoothstep(155.,230.,abs(p.z)));
        vec3 led=mix(vec3(3.58,1.16,.72),vec3(2.34,2.31,2.37),eastBank);
        float north=1.-smoothstep(-38.,-18.,p.z);
        reach*=1.-.14*smoothstep(76.,120.,-p.z);
        veil=mix(veil,.16+.69*veil,north);
        led=mix(led,mix(vec3(2.65,.96,.928),vec3(2.22,2.18,2.42),eastBank),north);
        reach*=1.+north*.41*smoothstep(9.,16.,p.y);
        led*=1.-north*.16*smoothstep(6.4,10.5,p.y);
        led+=north*(1.-eastBank)*vec3(2.36,.96,.27)*smoothstep(.43,.92,patchA)
            *(1.-smoothstep(6.,12.,p.y));
        float south=smoothstep(10.,29.,p.z);
        led=mix(led,mix(vec3(2.38,1.32,1.39),vec3(2.45,1.65,1.74),eastBank),south);
        reach*=1.+south*.31*smoothstep(8.,13.,p.y);
        return led*reach*max(.041,veil)*reflectance*min(1.16,reflectance*1.68);
    }
`;
function petalWood(w,pine) {
    const material=new T.MeshLambertMaterial({
        map:w.foliageAtlas,side:T.DoubleSide,alphaTest:.34,alphaToCoverage:w.ultra
    });
    material.name=pine?'Kuromatsu sprays':'Translucent Yoshino';
    material.customProgramCacheKey=()=>material.name;
    material.onBeforeCompile=s=>{
        bankField(s);
        Object.assign(s.uniforms,{time:w.clock,lamps:w.lampMix,sun:w.sunDir,keyColor:w.sunColor,solar:w.sunPower});
        s.vertexShader='uniform float time; varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>',`
            vec3 transformed=position;
            localP=(instanceMatrix*vec4(transformed,1.)).xyz;
            vec3 base=instanceMatrix[3].xyz;
            eastBank=eastern(base);
            float phase=dot(base,vec3(.69,.33,.44))+time;
            transformed.x+=position.y*position.y*(.019*sin(phase)+.008*cos(3.4*phase));
            transformed.z+=position.y*.012*sin(phase*.88);
        `);
        s.fragmentShader=bloomLight+'uniform vec3 sun,keyColor;uniform float solar,lamps;varying vec3 localP;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`
            vec4 tex=texture2D(map,vMapUv,localP.z< -18. ? .43 : -.53);
            float alpha=tex.a*smoothstep(.32,.91,length(vViewPosition));
            if(alpha<.18) discard;
            vec3 petal=tex.rgb/max(.01,tex.a);
            diffuseColor*=vec4(petal*petal,alpha);
        `).replace('#include <opaque_fragment>',`
            vec3 dir=normalize(localP-cameraPosition);
            float shine=pow(max(0.,dot(dir,sun)),7.);
            float lit=smoothstep(.62,1.,lamps);
            float fade=(.54+.46*sin(.74*localP.z+localP.x*.38+.34*sin(localP.y)));
            float pool=(.42+1.38*fade*fade)*(1.-smoothstep(7.,16.,localP.y));
            float occlusion=.77+.23*sin(localP.y*2.83+localP.x*.74+localP.z*.66);
            outgoingLight*=(.64+.41*fade)*occlusion;
            outgoingLight+=diffuseColor.rgb*(vec3(.1,.13,.18)
                +solar*(.07+shine*(.24+.51*(1.-alpha)))*keyColor*vec3(1.04,1.26,1.72));
            outgoingLight+=pow(max(0.,dot(dir,sun)),190.)*keyColor*solar*(.06+.56*occlusion);
            float tone=dot(diffuseColor.rgb,vec3(.28,.52,.2));
            outgoingLight=mix(outgoingLight,${pine?'pool*diffuseColor.rgb*vec3(.29,.21,.08)':'yozakura(localP,tone)'},lit);
            #include <opaque_fragment>
        `);
    };
    const templates=[];
    for(let i=pine?1:0;i<2;i++){
        const g=new T.PlaneGeometry(1,1).translate(0,.5,0);
        const {position:p,uv}=g.attributes;
        for(let j=0;j<p.count;j++){
            const x=p.getX(j),y=p.getY(j);
            p.setZ(j,y*(.044+.16*x));
            uv.setXY(j,.002+i*.5+uv.getX(j)*.496,(pine?.002:.502)+uv.getY(j)*.496);
        }
        g.computeVertexNormals();
        templates[i]=w.trackGeometry(g);
    }
    return {templates,material};
}

// The shared spring atlas also supplies the distant evergreen canopy.
// The basal pine green separates it from the pale crowns under warm light.
export function finishGroves(w) {
    const layers=new Set();
    for(const o of w.scene.children){
        const m=o.material;
        if(m?.map===w.foliageAtlas && m.vertexColors) layers.add(m);
    }
    for(const m of layers){
        const prepare=m.onBeforeCompile;
        m.onBeforeCompile=shader=>{
            prepare(shader);
            bankField(shader);
            shader.uniforms.lamps=w.lampMix;
            shader.vertexShader='varying vec3 woodland;varying float needle;\n'+shader.vertexShader
                .replace('float phase = dot(p.xz',`
                    woodland=p;
                    eastBank=eastern(instanceMatrix[3].xyz);
                    needle=step(instanceColor.r*1.055,instanceColor.g);
                    float phase = dot(p.xz`);
            shader.fragmentShader=bloomLight+'uniform float lamps;varying vec3 woodland;varying float needle;\n'+shader.fragmentShader
                .replace('#include <opaque_fragment>',`
                    float lit=smoothstep(.62,1.,lamps);
                    vec3 p=woodland;
                    float center=-.18*max(0.,-p.z-112.)+7.*sin(p.z*.036);
                    float range=abs(p.x-center);
                    float tone=dot(diffuseColor.rgb,vec3(.28,.52,.2));
                    float skirt=(1.-smoothstep(32.,72.,range))*(1.-.46*smoothstep(145.,226.,abs(p.z)));
                    vec3 wash=yozakura(p,tone)*skirt;
                    float edge=.5+.5*sin(.54*p.x+.68*p.z+.33*p.y);
                    vec3 fir=diffuseColor.rgb*vec3(.91,.72,.13)*(.18+skirt*.85*edge);
                    fir*=mix(vec3(.57,.49,.57),vec3(1.),smoothstep(-60.,-30.,p.z));
                    outgoingLight*=mix(vec3(1.),vec3(.43,.73,.25),needle);
                    outgoingLight=mix(outgoingLight,mix(wash,fir,needle),lit);
                    #include <opaque_fragment>`);
        };
    }
}

function corollas(w,flowers,rand) {
    const positions=[],colors=[],indices=[];
    for(let i=0;i<5;i++) {
        const a=2*PI*i/5;
        const b=positions.length/3;
        for(const [u,v,d,tint] of [[.0,.0,.0,0x882c41],[.33,-.22,.07,0xed9a9d],
            [.31,.24,.08,0xf5b6bd],[.73,-.48,.3,0xffebeb],[.69,.42,.27,0xfffaf7],
            [.99,-.26,.43,0xfff8fa],[.86,.0,.27,0xffeee9],[.97,.21,.41,0xfff7fa]]){
            positions.push(u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),d);
            colors.push(...new T.Color(tint).toArray());
        }
        for(const k of [0,1,2,1,3,2,3,4,2,3,5,6,3,6,4,6,7,4])indices.push(b+k);
        const f=b+8;
        for(const [r,h] of [[.059,0],[.21,.25],[.15,.29]]) {
            positions.push(r*cos(a),r*sin(a),h);
            colors.push(1,.52,.06);
        }
        indices.push(f,f+1,f+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    m.onBeforeCompile=s=>{
        s.uniforms.lamps=w.lampMix;
        s.fragmentShader='uniform float lamps;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight+=diffuseColor.rgb*(vec3(.14,.14,.21)+smoothstep(.62,1.,lamps)*vec3(1.98,.58,.34));
            #include <opaque_fragment>`);
    };
    const mesh=new T.InstancedMesh(g,m,flowers.length);
    mesh.name='Five-petal Yoshino flowers';
    mesh.receiveShadow=true;
    const pose=new T.Object3D();
    flowers.forEach(([p,l,shade],i)=>{
        pose.position.copy(p);
        pose.scale.setScalar(l);
        pose.rotation.set(rand(-1.95,1.86),rand(-2.2,2.31),rand(-PI,PI));
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
        mesh.setColorAt(i,new T.Color().setScalar(shade));
    });
    w.scene.add(mesh);
}
