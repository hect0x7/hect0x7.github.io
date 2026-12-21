import * as T from 'three';
import { mergeGeometries, mergeVertices } from '../vendor/utils/BufferGeometryUtils.js?v=110';
import { fern } from './groundcover.js?v=110';
import { mapleBlade, randomStream } from './lakeside-maples.js?v=110';

const { abs, sin, cos, PI, max, min } = Math;
const { smoothstep, lerp } = T.MathUtils;
const creek = z => -8 + (.38 + .8*smoothstep(z,15,36))*sin(z*PI/14) + .18*sin(.674*z);
const edge = x => -4 + .23*sin(x*.49) + .14*cos(x*1.13);
const path = z => 4.18 + .23*sin(z*.52);
const pierX = 18;

export function trail(x,z) {
    if (z<0 || z>54) return 0;
    const dx = abs(x-creek(z));
    const side = abs(dx-path(z));
    const cross = max(dx-4.1,abs(z-14),3.46-dx);
    const wear = 1-smoothstep(min(side,cross)+.17*sin(5*x+z),.45,1.34);
    return wear * (1-smoothstep(z,45,54)) * (.71+.048*sin(x*4.1-z*.45)+.048*cos(z*1.41+x));
}

// One continuous height field. Both banks pinch together at the source,
// while the south mouth cuts through the stone embankment into the lake.
export function bank(x,z) {
    const beach = smoothstep(z,edge(x)-1.2,-1.13);
    const channel = smoothstep(abs(x-creek(z)),.67,2.72);
    const rise = smoothstep(z,16,62);
    const roots = .2*sin(x*1.2+z*.4) + .16*cos(z*1.17-x*.26) + .35*sin(x*.48-z*.38)
        + .065*sin(3.2*x+z)*cos(2.17*z-.5*x)+.04*cos(5.2*z-2.8*x);
    const terrace = 1.817 + smoothstep(z,1.16,6) *
        (rise*(3.1+.79*sin(.25*x)) + (1-.93*smoothstep(trail(x,z),0,.62))*roots);
    const bed = lerp(-.42,terrace,lerp(channel,1,smoothstep(z,44,50)));
    return lerp(-.61-.31*max(0,-z-5.2),bed,beach);
}

const bridgeHeight = (dx,z) => 1.87 + (z===0 ? .14 : .58)*max(0,1-(dx/3.36)**2);
const deck = z => 1.87 - 1.03*smoothstep(-z,1.2,9);
const span = z => z<=-14.4 ? 3.12 : 1.22;

// Anchor the damp band to lake level in both cameras. Capillary stains climb
// farther up porous wood than basalt. On stone the dry lip catches lichen.
function weather(w,material,wood=false) {
    const finish=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+(wood?' wet piles':' wet stone');
    material.onBeforeCompile=shader=>{
        finish.call(material,shader);
        shader.uniforms.stain=w.sky.noiseMap;
        if(!wood) shader.uniforms.lichen={value:w.texture('moss',1,1,true)};
        shader.fragmentShader='uniform sampler2D stain,lichen;\n'+shader.fragmentShader
            .replace('#include <metalnessmap_fragment>',`
                #include <metalnessmap_fragment>
                vec3 locationWS=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec2 site=locationWS.xz+locationWS.y*vec2(.34,.68);
                float patina=texture2D(stain,site*.26).r;
                float fleck=sampledDiffuseColor.g;
                float tide=locationWS.y-(.11*patina+.055*fleck);
                ${wood?`
                    float damp=1.-smoothstep(.01,.22,tide);
                    float silver=smoothstep(.36,.78,.69*patina+.31*fleck);
                    float seam=smoothstep(.05,.1,tide)*(1.-smoothstep(.1,.13,tide));
                    diffuseColor.rgb*=mix(vec3(.91,.98,1.02),vec3(1.12,1.35,1.64),silver);
                    diffuseColor.rgb*=1.-.65*damp+.37*seam;
                    roughnessFactor=mix(.73+.13*silver,.36,damp);
                `:`
                    float damp=max(1.-smoothstep(-.06,.12,tide),.65*smoothstep(.49,.7,patina));
                    // Project lichen across the fracture planes. Using only
                    // the top projection streaks the steep creek-side faces.
                    vec3 axis=normalize(vNormal)*mat3(viewMatrix);
                    vec3 weight=axis*axis;
                    vec3 tuft=weight.x*texture2D(lichen,locationWS.zy).rgb
                        +weight.y*texture2D(lichen,locationWS.xz).rgb
                        +weight.z*texture2D(lichen,locationWS.xy).rgb;
                    float grit=texture2D(map,1.72*(site+vec2(.83,-.39)*locationWS.y)).r;
                    float moss=smoothstep(.45,.71,.58*patina+.42*tuft.g+.13*axis.y-.12*(grit-.58));
                    moss*=smoothstep(-.02,.18,tide)*mix(.45,1.,1.-smoothstep(1.1,2.1,locationWS.y));
                    diffuseColor.rgb=mix(diffuseColor.rgb,tuft*vec3(.135,.196,.052),moss);
                    diffuseColor.rgb*=.37+.22*fleck+.8*grit-.31*damp;
                    roughnessFactor=mix(.87+.08*fleck,.39,damp);
                `}
            `);
    };
    return w.enhanceMicroDetail(material,{tile:wood?.42:.51,normal:wood?.15:.21,contrast:.3,range:14});
}

// Bake only unique joinery into local, material-sorted draws. The imported
// GLB remains the source of the landscape but no longer defines the pier.
function joinery(w) {
    const groups=new Map();
    function add(mesh,x,y,z,rx=0,ry=0,rz=0) {
        const {geometry,material}=mesh;
        if(x!==undefined) {
            mesh.position.set(x,y,z);
            mesh.rotation.set(rx,ry,rz,'YXZ');
        }
        mesh.updateMatrix();
        mesh.removeFromParent();
        if(!groups.has(material)) groups.set(material,[]);
        groups.get(material).push(geometry.applyMatrix4(mesh.matrix));
    }
    function cut(mat,x,y,z,sx,sy,sz,bevel=.004,rx=0,ry=0,rz=0) {
        add(w.bevelBox(sx,sy,sz,mat,{tile:.625,seed:3*x+y-2*z,bevel,segments:w.ultra?3:2}),
            x,y,z,rx,ry,rz);
    }
    function finish() {
        for(const [mat,parts] of groups) w.mesh(mergeGeometries(parts),mat);
    }
    return {add,cut,finish};
}

function crossings(w) {
    const { box, block, rng } = w;
    const {add,cut,finish}=joinery(w);
    const granite = [0xb5aca0,0x9e988d,0x948f85,0xa29f96].map(c=>weather(w,w.bankStone(c)));
    const paving = () => granite[Math.floor(rng()*granite.length)];
    const dark = weather(w,w.bankStone(0x807d70));
    const bronze=w.enhanceMicroDetail(new T.MeshStandardMaterial({
        color:0x597367,metalness:.59,roughness:.43
    }),{tile:.26,normal:.14,contrast:.42,range:12});
    const caps=new T.InstancedMesh(w.giboshiGeo(.85,w.ultra?48:24),bronze,8);
    caps.castShadow=caps.receiveShadow=true;
    w.scene.add(caps);
    let cap=0;
    // Break joints between courses, with a narrow coping at the water's edge.
    for (const [a,b] of [[-55,-11.36],[-4.64,55]]) {
        for (let row=0;row<4;row++) {
            for (let x=a;x<b;) {
                let step=.71+.47*rng();
                if (b-x<step+.31) step=b-x;
                box(paving(),x+step/2,1.766-.009*rng(),-.90+.6*row,step,.208,.6);
                x+=step;
            }
        }
        for (let x=a;x<b;x+=.87) {
            const end=min(x+.87,b);
            if (x<pierX+1.22 && end>pierX-1.22) continue;
            box(dark,(x+end)/2,1.692,-1.32,end-x,.48,.24);
        }
    }
    for (const z of [0,14]) {
        const half = z===0 ? 1.2 : 1.09;
        const y = dx=>bridgeHeight(dx,z);
        for (let i=0;i<16;i++) {
            const a=-3.36+.42*i, b=a+.42, x=-8+(a+b)/2;
            const h=(y(a)+y(b))/2, slope=(y(b)-y(a))/.42;
            // Shear the ends vertically so adjacent voussoirs share their
            // station on the arch and the paving keeps a constant 5 mm joint.
            const slab=(material,depth,offset,width)=>{
                const g=w.chamferBoxGeo(.415,depth,width,{tile:.64,seed:i,bevel:.011});
                g.applyMatrix4(new T.Matrix4().makeShear(slope,0,0,0,0,0));
                add(w.mesh(g,material),x,h+offset,z);
            };
            slab(paving(),.25,-.125,2*half);
            const depth=.39+.84*(abs(x+8)/3.36)**4;
            slab(dark,depth,-.19-depth/2,2*half-.12);
            block(x,z,.42,half*2,h-.19-depth,h);
        }
        for (const sign of [-1,1]) {
            const v=z+sign*(half-.08);
            for (let i=0;i<=6;i++) {
                const dx=-3.18+1.06*i, x=dx-8;
                const end=i===0||i===6;
                const post=end ? .265 : .16, h=y(dx)+(end?1.01:.83);
                cut(granite[1],x,(h+y(dx))*.5-.1,v,post,h-y(dx)+.2,post,.009);
                cut(dark,x,h-.052,v,post+.03,.058,post+.03,.006);
                cut(granite[2],x,h,v,post+.067,.061,post+.067,.011);
                cut(dark,x,y(dx)+.11,v,post+.059,.21,post+.059,.009);
                block(x,v,post+.067,post+.067,y(dx)-.1,h+(end ? .303 : .034));
                if(end) caps.setMatrixAt(cap++,new T.Matrix4().makeTranslation(x,h+.03,v));
                if(i===6) continue;
                const middle=(y(dx)+y(dx+1.06))*.5, dy=y(dx+1.06)-y(dx);
                const tilt=Math.atan2(dy,1.06), length=Math.hypot(1.06,dy)-.08;
                cut(granite[0],x+.53,middle+.26,v,length,.12,.131,.008,0,0,tilt);
                cut(dark,x+.53,middle+.697,v,length,.085,.118,.006,0,0,tilt);
                const rail=w.profileRailGeo(length,.16,.073,{tile:.6,seed:i+v,bevel:.009,crown:.011});
                add(w.mesh(rail,granite[0]),x+.53,middle+.764,v,0,0,tilt);
                cut(granite[3],x+.53,middle+.48,v,.084,.385,.086,.006);
                block(x+.53,v,1.23,.18,y(dx)-.1,max(h,y(dx+1.06)+.83)+.07);
            }
        }
    }
    finish();
}

// TubeGeometry's first coordinate is normalized distance along the path.
// Re-chart it in metres so the pitch stays the same on the coil and rails.
export function hempTube(path,steps,radius) {
    const geo=new T.TubeGeometry(path,steps,radius,16);
    const uv=geo.attributes.uv, turns=path.getLength()/(1.92*radius);
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),uv.getX(i)*turns);
    return geo;
}

function hempMaterial(w) {
    // One repeat contains three plies. Store their twist and finer combed
    // fibres in a tileable height field, then differentiate for tangent normals.
    const n=256, height=new Float32Array(n*n), normals=new Uint8Array(4*n*n);
    const albedo=new Uint8Array(4*n*n);
    const rand=randomStream(1938);
    for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
        const k=i+n*j, t=(3*i-j)*2*PI/n, a=(i+j)*2*PI/n;
        const strand=cos(t)-.27*cos(2*t);
        const grain=sin(14*t+6*a+.61*sin(2*a))-cos(21*t-4*a)+rand(-1,1);
        height[k]=strand+.011*grain;
        const c=197+38*strand+9*grain;
        albedo.set([c,.97*c,.91*c,255],k*4);
    }
    const dir=new T.Vector3();
    for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
        const k=i+n*j;
        const dx=height[(i+n-1)%n+n*j]-height[(i+1)%n+n*j];
        const dy=height[i+n*((j+n-1)%n)]-height[i+n*((j+1)%n)];
        dir.set(dx*4,dy*12,1).normalize();
        normals.set([128+127*dir.x,128+127*dir.y,128+127*dir.z,255],k*4);
    }
    function page(data,srgb) {
        const tex=new T.DataTexture(data,n,n);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.magFilter=T.LinearFilter;
        tex.minFilter=T.LinearMipmapLinearFilter;
        tex.generateMipmaps=true;
        tex.anisotropy=w.anisotropy;
        if(srgb) tex.colorSpace=T.SRGBColorSpace;
        tex.needsUpdate=true;
        return tex;
    }
    return w.enhanceMicroDetail(new T.MeshStandardMaterial({
        color:0xdeb984,map:page(albedo,true),normalMap:page(normals,false),roughness:.92
    }),{tile:.13,normal:.12,roughness:.55,contrast:.32,range:9});
}

function jetty(w,boards,rope) {
    const { block, mat, rng } = w;
    const {add,cut,finish}=joinery(w);
    const timber=weather(w,mat('wood',0x624932),true);
    const iron=mat('tile',0x545450);
    // The same grade drives the boards, stringers, piles and walking surface.
    for(let i=0;i<84;i++) {
        const z=-1.3-.2*i, width=span(z);
        const tilt=Math.atan2(deck(z-.1)-deck(z+.1),.2);
        const y=deck(z);
        const seed=rng()*21;
        const board=w.plankGeo(width*2,.196/cos(tilt),.112,{bevel:.003,seed,tile:.625});
        // Rotate about the long axis with the board centre offset down
        // along its normal, keeping the walking plane tangent to the grade.
        add(w.mesh(board,boards),pierX,y-.056*cos(tilt),z-.056*sin(tilt),tilt);
        block(pierX,z,width*2,.2,y-.119,y);
        for(const side of [-1,1]) {
            const x=pierX+side*(width<2?.872:2.86);
            w.beam(iron,[x,y-.009,z],[x,y+.001,z],.012,.011,12);
        }
    }
    // Lap the landing fascia under the end grain and leave a drip edge.
    for(const sign of [-1,1]) {
        cut(timber,pierX+sign*3.061,.645,-16.2,.092,.17,3.56,.006);
        cut(timber,pierX+sign*1.538,.637,-17.935,3.07,.18,.117,.006);
        cut(timber,pierX+sign*2.16,.637,-14.47,1.83,.18,.117,.006);
    }
    for(let i=0;i<14;i++) {
        const z=-1.8-1.2*i, tilt=Math.atan2(deck(z-.6)-deck(z+.6),1.2);
        for (const dx of (i<11?[-.87,.87]:[-2.86,-.87,.87,2.86])) {
            cut(timber,pierX+dx,deck(z)-.219,z,.164,.27,1.2/cos(tilt),.005,tilt);
            if(i<11) cut(timber,pierX+Math.sign(dx)*1.158,deck(z)-.205,z,.084,.167,1.198/cos(tilt),.004,tilt);
            block(pierX+dx,z,.164,1.2,deck(z)-.353,deck(z));
        }
    }
    // One helical lashing per mooring post. Use the same rope as the
    // handrail, with the longitudinal UV following the lay of the strands.
    const thread=Array.from({length:47},(_,i)=>{
        const a=i*PI/7;
        return new T.Vector3(.119*cos(a),-.205+.00227*i,.119*sin(a));
    });
    const binding=hempTube(new T.CatmullRomCurve3(thread),108,.016);
    const knots=new T.InstancedMesh(binding,rope,18), matrix=new T.Matrix4();
    knots.castShadow=knots.receiveShadow=true;
    w.scene.add(knots);
    for (const side of [-1,1]) {
        let prev;
        for(let i=0;i<=8;i++) {
            const landing=i>=7;
            const z=landing ? (i===7?-14.62:-17.77) : -1.63-2.075*i;
            const x=pierX+side*(landing?2.91:1.104);
            const top=deck(z)+(landing ? .46 : .86);
            const bed=w.soil(x,z)-.22;
            add(w.smoothBeam(timber,[x,bed,z],[x,top,z],.128,.109,w.ultra?48:32,{tile:.61,seed:i+side}));
            knots.setMatrixAt(i+(side>0?9:0),matrix.makeRotationY(i+side).setPosition(x,top,z));
            block(x,z,.27,.27,bed,top+.043);
            if(landing) {
                // Knee braces bear on the stringers and the outer piles.
                // At water level the fasteners and damp wood sit in silhouette.
                const sign=i===7?-1:1;
                cut(timber,x-.39*side,.405,z,.12,.92,.14,.005,0,0,side*1.07);
                cut(timber,x,.405,z+.39*sign,.14,.92,.12,.005,sign*1.07);
                for(let j=0;j<5;j++) {
                    const t=j*.2+.1,y=.187+.436*t;
                    block(x-.8*t*side,z,.27,.15,y-.122,y+.122);
                    block(x,z+.8*t*sign,.15,.27,y-.122,y+.122);
                }
                w.beam(iron,[x,.24,z],[x+side*.146,.24,z],.032,.032,8);
                w.beam(iron,[x,.54,z],[x+side*.146,.54,z],.036,.036,8);
            }
            if(side<0) {
                const width=landing ? 5.95 : 2.36;
                cut(timber,pierX,deck(z)-.318,z,width,.185,.156);
                block(pierX,z,width,.156,deck(z)-.412,deck(z));
            }
            if(!landing) {
                if(prev) {
                    let p=[x,prev[0]-.16,prev[1]];
                    const points=[new T.Vector3(...p)];
                    for(let j=1;j<=8;j++) {
                        const t=j/8;
                        const q=[x,lerp(prev[0],top,t)-.16-.81*t*(1-t),lerp(prev[1],z,t)];
                        points.push(new T.Vector3(...q));
                        block(x,(q[2]+p[2])/2,.044,.27,q[1]-.084,q[1]+.084);
                        p=q;
                    }
                    add(w.mesh(hempTube(new T.CatmullRomCurve3(points),40,.022),rope));
                }
                prev=[top,z];
            }
        }
    }
    finish();
}

// A cedar bench angled in towards the lake, with through-tenons, brass
// pins and a slight rake to the back. Keep both feet off the board ends.
function lookout(w,brass) {
    const {cut,finish}=joinery(w);
    const cedar=w.mat('wood',0xe4aa71), heart=w.mat('wood',0xb77b4d);
    const foot=w.mat('tile',0x443b33);
    const yaw=-.49, c=cos(yaw),s=sin(yaw), y=deck(-16);
    const point=(u,h,v)=>[15.99+c*u+s*v,y+h,-15.93-s*u+c*v];
    const rail=(mat,u,h,v,a,b,d,tilt=0)=>cut(mat,...point(u,h,v),a,b,d,.004,tilt,yaw);
    for(const u of [-.64,.64]) {
        for(const v of [-.19,.19]) {
            rail(heart,u,.215,v,.085,.42,.092);
            rail(foot,u,.043,v,.106,.086,.113);
        }
        rail(heart,u,.368,0,.095,.11,.59);
        rail(heart,u,.692,.266,.067,.614,.069,.137);
        rail(heart,u,.549,-.176,.056,.246,.06);
        rail(cedar,u,.672,.016,.079,.056,.563);
        rail(heart,u,.699,-.176,.036,.007,.032);
        w.beam(brass,point(u-.046,.657,.26),point(u+.046,.657,.26),.011,.011,20);
        const [x,,z]=point(u,0,0);
        w.block(x,z,.52,.58,y,y+1);
    }
    rail(heart,0,.263,.09,1.39,.097,.074);
    for(let i=0;i<5;i++) rail(cedar,0,.443,-.216+i*.108,1.69,.056,.099);
    for(let i=0;i<3;i++) {
        const h=.625+.139*i,v=.208+.019*i;
        rail(i===1?heart:cedar,0,h,v,1.695,.123,.052,.137);
        for(const u of [-.64,.64]) w.beam(brass,point(u,h,v+.04),point(u,h,v+.113),.013,.013,20);
    }
    for(const u of [-.36,0,.36]) {
        const [x,,z]=point(u,0,0);
        w.block(x,z,.46,.64,y,y+1);
    }
    // A low andon. The same flame warms the cedar bench and the wet deck.
    const paper=w.mat('paper',0xcab89d,2.4,2.4,'andon');
    paper.emissive.set(0xffaf4b);
    paper.emissiveMap=paper.map;
    paper.normalScale.setScalar(.38);
    w.glow(paper,0,4.2);
    const x=15.37, z=-15.06;
    const flame=new T.PointLight(0xffa347,0,3.4,1.8);
    flame.position.set(x,y+.38,z);
    w.scene.add(flame);
    w.glow(flame,0,2.4);
    const panel=(m,a,h,b,dx,dy,dz)=>cut(m,x+a,y+h,z+b,dx,dy,dz,min(.004,.18*min(dx,dy,dz)));
    panel(foot,0,.045,0,.418,.09,.418);
    panel(heart,0,.117,0,.36,.055,.36);
    for(const d of [-.154,.154]) {
        panel(paper,0,.381,d*.881,.28,.49,.009);
        panel(paper,d*.881,.381,0,.009,.49,.28);
        for(const e of [-.154,.154]) panel(heart,d,.392,e,.036,.541,.036);
        for(const h of [.189,.242,.544,.595]) {
            panel(heart,0,h,d,.3,.014,.015);
            panel(heart,d,h,0,.015,.014,.3);
        }
        panel(heart,0,.385,d,.013,.49,.013);
        panel(heart,d,.385,0,.013,.49,.013);
    }
    panel(heart,0,.643,0,.384,.05,.384);
    panel(foot,0,.684,0,.467,.042,.467);
    panel(brass,0,.703,0,.472,.013,.472);
    const roof=w.smoothBeam(brass,[x,y+.708,z],[x,y+.776,z],.327,.059,4);
    roof.rotateY(PI/4);
    panel(brass,0,.777,0,.088,.013,.088);
    finish();
    w.block(x,z,.45,.45,y,y+.78);
}

function moorings(w,brass,hemp) {
    const iron=new T.MeshStandardMaterial({color:0x6d6253,roughness:.48,metalness:.5});
    w.enhanceMicroDetail(iron,{tile:.24,normal:.16,contrast:.23,range:9});
    const profile=[[.119,-.064],[.126,-.059],[.126,-.055],[.119,-.05],
        [.119,-.043],[.122,-.041],[.119,-.038],[.119,-.008],[.13,-.004],
        [.13,.012],[.126,.016],[.108,.024],[.102,.022],[.098,.028],
        [.054,.046],[.05,.054],[.036,.054],[.032,.059],[0,.06]];
    const caps=new T.InstancedMesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48),brass,18);
    const rings=new T.InstancedMesh(new T.TorusGeometry(.067,.011,16,48),iron,6);
    const m=new T.Matrix4();
    let cap=0,ring=0;
    for(const side of [-1,1]) for(let i=0;i<=8;i++) {
        const z=i<7?-1.63-2.075*i:i===7?-14.62:-17.77;
        const x=pierX+side*(i<7?1.104:2.91),top=deck(z)+(i<7?.86:.46);
        caps.setMatrixAt(cap++,m.makeTranslation(x,top,z));
        if(i<6) continue;
        const h=top-.254;
        w.beam(iron,[x,h,z+.092],[x,h,z+.16],.028,.022,24);
        rings.setMatrixAt(ring++,m.makeRotationY(-side*.32).setPosition(x,h-.053,z+.156));
    }
    for(const hardware of [caps,rings]) {
        hardware.castShadow=hardware.receiveShadow=true;
        w.scene.add(hardware);
    }
    // The outer turn of one continuous hawser climbs to the right post.
    const points=[];
    for(let i=0;i<=160;i++) {
        const t=i/32, a=2*PI*t, r=.155+.055*t;
        points.push(new T.Vector3(20.12+1.09*r*cos(a),.869+.003*sin(3*a),-15.51+.8*r*sin(a)));
    }
    points.push(new T.Vector3(20.58,.876,-15.19),new T.Vector3(20.71,.958,-14.84),
        new T.Vector3(20.81,1.112,-14.63));
    w.mesh(hempTube(new T.CatmullRomCurve3(points),384,.026),hemp);

}

// Stem and leaf blades curl off the supporting surface. Keeping the centre
// vein down gives each leaf contact with both the deck and the sloping path.
function fallenLeaf(w) {
    const {map,blade}=mapleBlade(true);
    map.anisotropy=w.anisotropy;
    const {position,uv}=blade.attributes;
    for(let i=0;i<position.count;i++) {
        const x=uv.getX(i)-.5,y=uv.getY(i)-.5;
        position.setXYZ(i,x,y,.24*x*x+.2*y*y+.22*x*y);
    }
    blade.rotateX(-PI/2);
    blade.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({map,alphaTest:.42,side:T.DoubleSide});
    return {blade,mat};
}

function landing(w,hemp,{blade,mat}) {
    const copper=new T.MeshStandardMaterial({color:0xcf884a,metalness:.61,roughness:.32});
    copper.onBeforeCompile=shader=>{
        shader.uniforms.oxide=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D oxide;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec2 metal=site.xz+.67*site.y;
            float tapped=texture2D(oxide,metal*86.).r;
            float aged=texture2D(oxide,metal*6.8).r+.35*tapped;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.104,.205,.144),smoothstep(.71,.98,aged));
            diffuseColor.rgb*=.58+.87*tapped;
        `);
    };
    w.enhanceMicroDetail(copper,{tile:.18,normal:.09,roughness:.84,contrast:.19,range:10});
    lookout(w,copper);
    moorings(w,copper,hemp);
    // Independently seeded wrack lines at the corners, a few windblown
    // leaves in the middle and a scattering on the sloping approach.
    const rand=randomStream(2701);
    const leaves=new T.InstancedMesh(blade,mat,1300);
    const palette=[0xe53909,0xb41006,0xf8540a,0xff8711,0xffc324,0xa7260b];
    const obj=new T.Object3D(),color=new T.Color();
    for(let i=0;i<leaves.count;i++) {
        const side=i%2?1:-1;
        let z=-14.56-rand()*3.29;
        let x=side*(2.97-1.19*rand()**2);
        if(i<370) {
            x=side*(.15+2.78*rand());
            z=-17.88+rand()**2*(.16+.34*abs(x));
        } else if(i<620) {
            z=-1.48-rand()*12.88;
            x=side*(1.09-rand()**2*.87);
        } else if(i<720) x=side*2.12*rand();
        else if(i<950) {
            z=-14.59-.65*rand()**2;
            x=side*(1.22+1.69*rand());
        }
        const size=.082+.082*rand();
        obj.position.set(pierX+x,deck(z)+.004+.006*rand(),z);
        obj.rotation.set(rand()*.045,2*PI*rand(),0,'YXZ');
        obj.scale.setScalar(size);
        obj.updateMatrix();
        const slope=(deck(z+.05)-deck(z-.05))/.1, e=obj.matrix.elements;
        e[1]+=slope*e[2];
        e[9]+=slope*e[10];
        leaves.setMatrixAt(i,obj.matrix);
        leaves.setColorAt(i,color.setHex(palette[Math.floor(rand()*palette.length)]).multiplyScalar(.59+.94*rand()));
    }
    leaves.receiveShadow=true;
    w.scene.add(leaves);
}

// Two irregular courses bend with each bank. Set the chamfer into the soil
// so the joints remain legible without a coplanar decal on the path.
const tread = (side,z)=>creek(z)+side*path(z);
const rise = .038;
function flagstones(w,terrain) {
    const positions=[],uvs=[],colors=[],indices=[];
    for(const side of [-1,1]) for(let row=0,z=1.21;z<43;row++) {
        const end=z+.48+.09*sin(row*5.7+side)+.05*cos(row*3.1);
        const split=.19*sin(row*3.8+side);
        const edges=[-.71+.043*sin(row*3.21),split,.69+.063*cos(row*2.76)];
        for(let i=0;i<2;i++) {
            const a=edges[i]+.008, b=edges[i+1]-.008, c=z+.007, d=end-.007;
            const k=row*2+i+side, u=(a+b)*.5, v=(c+d)*.5;
            const base=.73+.11*sin(k*1.83)+.055*cos(k*4.68);
            const chip=.053+.027*sin(k*1.38);
            function point(dx,t,h,tint) {
                const x=tread(side,t)+dx;
                positions.push(x,terrain(x,t)+h,t);
                uvs.push(x*1.6+.33*k,t*1.6-.58*k);
                colors.push(tint,tint*.98,tint*.93);
            }
            const center=positions.length/3;
            point(u,v,rise+.004,base);
            const rim=[[a,c+chip],[a,v],[a,d-.04],[a+.05,d],[u,d],[b-chip,d],
                [b,d-.07],[b,v],[b,c+.05],[b-.04,c],[u,c],[a+chip,c]];
            rim.forEach(([dx,t],j)=>{
                point(lerp(dx,u,.08),lerp(t,v,.08),rise-.003+.003*sin(j*2+k),base);
                point(dx,t,-.031,base*.25);
                const p=center+1+2*j,q=center+1+2*((j+1)%rim.length);
                indices.push(center,p,q,p,p+1,q+1,p,q+1,q);
            });
        }
        z=end;
    }
    const g=new T.BufferGeometry();
    for(const [name,values,n] of [['position',positions,3],['uv',uvs,2],['color',colors,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(values,n));
    g.setIndex(indices);
    g.computeVertexNormals();
    const slate=weather(w,w.bankStone(0xb1ac9e));
    slate.normalScale.setScalar(1.09);
    slate.vertexColors=true;
    w.mesh(g,slate,false,true);
}

function walkingSurface(terrain) {
    return (x,z,y=Infinity) => {
        if(z<=-1.2 && z>=-18 && abs(x-pierX)<=span(z) && y>=deck(z)-.1) return deck(z);
        const dx=abs(x+8);
        for (const center of [0,14]) {
            if(dx>3.36 || abs(z-center)>(center===0?1.2:1.09)) continue;
            const top=bridgeHeight(dx,center);
            if(y>=top-.2) return top;
        }
        if(dx>3.36 && abs(x)<55 && abs(z)<=1.2) return 1.87;
        const soil=terrain(x,z);
        if(z<=1.2 || z>43) return soil;
        const offset=abs(abs(x-creek(z))-path(z));
        return soil+rise*(1-smoothstep(offset,.65,.76));
    };
}

function amenities(w,terrain) {
    const { mat, box, block, lantern } = w;
    const teak=mat('wood',0x926442,.23,1.32);
    const iron=mat('tile',0x373739);
    const foot=mat('stone',0x77695b);
    for (const x of [-28,8.4,24.2,41]) {
        const z=1.94, y=terrain(x,z)+.476;
        for (const side of [-1,1]) {
            const u=x+side*.73;
            box(foot,u,y-.55,z,.21,.42,.57);
            box(iron,u,y-.235,z,.097,.38,.386);
            box(iron,u,y+.11,z+.237,.091,.816,.081,.107);
        }
        for (let i=0;i<4;i++) box(teak,x,y-.038,z-.18+i*.12,.11,.076,1.95,0,PI/2);
        for (let i=0;i<3;i++) box(teak,x,y+.19+.13*i,z+.182+i*.014,.063,.117,1.95,0,PI/2,.107);
        block(x,z,1.96,.58,y-.5,y+.52);
    }
    for(const [x,z,scale] of [[-5.36,3,.74],[-5.3,11.82,.86],[-10.92,16,.95],[-2.02,19.72,.74],
        [-14.26,7.22,.67],[-3.6,30.45,.86],[-18.65,1.83,.76],[15.72,1.91,.82],[19.88,1.95,.81]])
        lantern(x,terrain(x,z)-.022,z,scale);
    // A single local bounce from the tōrō beside the bridge catches
    // the moss, stepping stones and lower branches around its base.
    const pool=new T.PointLight(0xffa454,0,5.5,1.65);
    pool.position.set(-10.92,terrain(-10.92,16)+1.22,16);
    w.scene.add(pool);
    w.glow(pool,0,8.5);
}

function corridorBark(w,bark) {
    // Keep the bark and normal scans registered on both trunk LODs. Select
    // trees by their fixed roots so the grain never slides as the eye moves.
    w.enhanceMicroDetail(bark,{tile:.26,normal:.29,roughness:.73,contrast:.39,range:12});
    const finish=bark.onBeforeCompile,key=bark.customProgramCacheKey();
    bark.customProgramCacheKey=()=>key+' kairo bark';
    bark.onBeforeCompile=function(shader,renderer) {
        finish.call(this,shader,renderer);
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            #ifdef USE_INSTANCING
                vec2 root=instanceMatrix[3].xz-vec2(-8.,18.);
                float grove=1.-smoothstep(6.,12.,length(root*vec2(1.,.56)));
                vec2 grainScale=1.+vec2(.58,.39)*grove;
                vMapUv*=grainScale;
                vNormalMapUv*=grainScale;
            #endif`);
    };
}

function grove(w,terrain) {
    const { rng, tree } = w;
    const leaves=[0x973420,0xc54922,0x832033,0xc96a2b,0xd49b31,0xb48c38,0x9a2c1a];
    const evergreens=[0x243e37,0x50532f,0x66703d,0x3e583d];
    const pick=a=>a[Math.floor(rng()*a.length)];
    const roots=[];
    function maple(x,z,h,color) {
        roots.push([x,z]);
        tree('maple',x,terrain(x,z),z,h,color);
    }
    // Alternate the banks, leaving breaks in the crown for patches of sunlight.
    const old = [
        [-2.63,5.56,9.62,0xad4220],[-5.89,6.47,7.2,0xc18023],[-2.29,9.42,8.82,0x952126],
        [-10.38,9.17,8.31,0x9c2a1e],[-13.97,12.41,8.2,0xc65321],[-1.81,12.16,8.79,0xcb3d16],
        [-5.55,16.93,7.48,0xdf8919],[-11.17,18.63,9.57,0x852631],[-10.35,4.01,7.37,0xa23822],
        [-14.26,3.21,8.1,0xd52f18],[-14.13,8.94,8.55,0xce8e23],[-14.28,16.93,8.25,0xc9421c],
        [-2.37,16.45,8.44,0x9b1816],[-6.14,22.11,8.57,0xbd211b],[-2.39,22.39,8.65,0xea7c18],
        [3.96,4.83,9.39,0xc92916],[7.03,3.3,7.32,0xe0591e],[11.36,2.52,8.28,0xcc311d],
        [14.71,3.63,8.75,0xe79929],[21.68,3.04,9.54,0xbc1715],[25.84,4.48,8.01,0xcd5322]
    ];
    old.forEach(([x,z,h,tint])=>maple(x,z,h,tint));
    for (let i=-55;i<55;i+=3.7) {
        const x=i+rng()*1.75, z=-1.69-rng()*.96;
        if(abs(x)<6.3 || abs(x-pierX)<3.5 || abs(x+8)<3.67) continue;
        maple(x,z,5.2+3*rng(),pick(leaves));
    }
    for (let iz=1;iz<50;iz+=3.58) for(let ix=-55;ix<55;ix+=3.58) {
        const x=ix+.32+rng()*3, z=iz+1.83+rng()*3;
        const dx=abs(x-creek(z));
        if(abs(x)<3.5 && z<15 || dx<2.46 || trail(x,z)>.05 || abs(x+8)<5.6&&abs(z-14)<2.2) continue;
        if(roots.some(([a,b])=>(a-x)**2+(b-z)**2<8.46)) continue;
        const cedar=dx>7.6 && rng()<.33;
        const tint=cedar?0x375332:rng()<.21?pick(evergreens):pick(leaves);
        const h=(6.64+rng()*4.19)*(cedar?1.42:1);
        if(cedar) tree('cedar',x,terrain(x,z),z,h,tint);
        else maple(x,z,h,tint);
    }
    return roots;
}

// A folded blade with a dark basal sheath. Stiffer reeds use the same
// geometry, stretched up where the shallows meet the shoreline.
function sedge() {
    const positions=[], colors=[], indices=[];
    for (let i=0;i<7;i++) {
        const a=i*2.4, x=sin(a), z=cos(a), h=.48+.17*sin(i*4.3), k=positions.length/3;
        const bend=.094+.026*i;
        for (const [r,y,b,c] of [[.022,-.097,-1,.21],[.022,-.097,1,.18],
            [bend*.56,h*.76,-.71,.74],[bend*.56,h*.76,.81,.58],[bend*1.31,h,0,.72]]) {
            positions.push(r*x+b*z*.021,y,r*z-b*x*.021);
            colors.push(c,c,c*.89);
        }
        indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    }
    // Crossed planes keep the drooping plume readable from both banks.
    for (const face of [0,1]) {
        const k=positions.length/3;
        for(const [x,y,r,c] of [[0,-.03,.006,.32],[.08,.54,.005,1.04],
            [.15,.69,.019,1.37],[.26,.76,.011,1.67],[.32,.75,.001,1.88]]) {
            for(const b of [-r,r]) {
                positions.push(x+b*face,y,.3*x+b*(1-face));
                colors.push(c*1.62,c*1.18,c*.87);
            }
        }
        for(let j=k;j<k+8;j+=2) indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    return tuft;
}

// Reed blades bend low over the stones. A taller culm carries a fan of
// fine, drooping seed heads which sway with it, anchored at the waterline.
function reedBed(w) {
    const rand=randomStream(9782), xyz=[],colors=[],indices=[];
    function ribbon(a,rows) {
        let i=xyz.length/3;
        for(const [j,[x,y,z,r,c]] of rows.entries()) {
            const width=max(r,.00016);
            for(const d of [-width,0,width]) {
                const rib=d===0?.32*width:0,light=d===0?1.12:.92;
                xyz.push(x+d*cos(a)-rib*sin(a),y,z+d*sin(a)+rib*cos(a));
                colors.push(c*light,c*.94*light,c*.84*light);
            }
            if(j) for(const k of [i,i+1]) indices.push(k-3,k-2,k,k-2,k+1,k);
            i+=3;
        }
    }
    for(let i=0;i<9;i++) {
        const a=i*2.4, h=rand(.36,.82), spread=rand(.12,.47);
        const row=(r,y,b,c)=>[r*cos(a)*spread,y*h,r*sin(a)*spread,b,c];
        ribbon(a+PI/2,[row(.03,-.3,.017,.15),row(.13,.48,.023,.41),
            row(.46,.88,.016,.67),row(.76,.98,.009,.88),row(1,.81,0,.76)]);
    }
    for(const a of [0,PI/2]) ribbon(a,[[0,-.23,0,.006,.25],[.03,.64,0,.005,.75],
        [.091,.89,0,.004,1],[.19,1.13,0,.002,1.74]]);
    for(let i=0;i<21;i++) {
        const a=i*2.4, t=i/21, x=.091+t*.099, y=.89+.24*t;
        const u=rand(.034,.059)*(1-.72*t)*cos(a), v=.039*sin(a)*(1-.72*t);
        ribbon(a,[[x,y,0,.002,1.1],[x+.018+u*.7,y+.069,v*.64,.009,1.87],
            [x+.049+u,y+.102,v,.005,2.49],[x+.083+u,y+.11,v,.001,2.56]]);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    mat.onBeforeCompile=shader=>{
        shader.uniforms.wind=w.clock;
        shader.vertexShader='uniform float wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 base=instanceMatrix[3].xyz;
            float phase=wind*1.94+base.x*1.75+base.z*2.32;
            transformed.x+=max(0.,position.y)*position.y*(.038*sin(phase)+.016*sin(2.57*phase));
            vColor.rgb=mix(vColor.rgb,vec3(1.,.81,.52)*color.r,smoothstep(.88,1.15,position.y)*.79);
        `);
    };
    return [g,mat];
}

// The low retaining courses are set behind the larger boulders. Broken
// joints, lichen and a submerged foot follow the bend of the channel.
function canalWalls(w) {
    const {add,finish}=joinery(w), rand=randomStream(4576);
    const face=weather(w,w.bankStone(0x817e72));
    for(const side of [-1,1]) for(let row=0;row<2;row++) {
        for(let a=1.1;a<36;) {
            const b=a+rand(.56,1.03),z=(a+b)/2,dx=creek(b)-creek(a);
            const x=creek(z)+side*(1.47+.175*row+rand(-.036,.036));
            const h=rand(.245,.29), y=.035+row*.257+rand(-.009,.009);
            const stone=w.chamferBoxGeo(.37,h,Math.hypot(dx,b-a)-.018,{bevel:rand(.016,.034),segments:2});
            const g=w.reprojectMetricUV(stone,{scaleU:1.6,scaleV:1.6});
            g.attributes.uv.applyMatrix3(new T.Matrix3().makeTranslation(rand(),rand()));
            add(w.mesh(g,face),x,y,z,0,Math.atan2(dx,b-a));
            w.block(x,z,.37+abs(dx),b-a,y-h/2,y+h/2);
            a=b;
        }
    }
    finish();
}

function understory(w,terrain,roots) {
    const { rng, block } = w;
    // Weld the sphere before erosion so normals stay continuous over UV
    // splits. Use eight silhouettes near the pier and the two walking lines.
    function stone(index,detail) {
        const sphere=new T.IcosahedronGeometry(1,detail);
        sphere.deleteAttribute('uv');
        sphere.deleteAttribute('normal');
        const g=mergeVertices(sphere), pos=g.attributes.position;
        const phase=index*2.4, skew=.22*cos(phase);
        for(let i=0;i<pos.count;i++) {
            const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
            const split=abs(.54*x-.39*y+.69*z-skew);
            const k=.98+.092*sin(x*4+y*2.32-z+phase)+.071*cos(y*3.2+z*4.7-phase)
                +.025*cos(9*x+6*y+3*z+phase)-.049*Math.exp(-30*split);
            pos.setXYZ(i,k*x+y*skew,k*y*(1.29-.32*y*y),z*k);
        }
        g.computeVertexNormals();
        return w.reprojectMetricUV(g,{scaleU:1.35,scaleV:1.35});
    }
    const stones=Array.from({length:8},(_,i)=>stone(i,w.ultra?6:3));
    const distant=stone(8,2);
    const obj=new T.Object3D(), tint=new T.Color();
    // Keep the creek and the banks in separate batches. Looking across the
    // lake can then reject the entire understory behind the viewer.
    const batches=[];
    function batch(geometry,material,casts=false,random=rng) {
        const stands=new Map();
        return (x,y,z,rx,ry,sx,sy,sz,hex) => {
            const key=z<0 ? Math.sign(Math.trunc(x/6)) : (x>2 ? 2 : 3);
            if (!stands.has(key)) {
                const stand={geometry,material,casts,matrices:[],colors:[]};
                stands.set(key,stand);
                batches.push(stand);
            }
            const {matrices,colors}=stands.get(key);
            obj.position.set(x,y,z);
            obj.rotation.set(rx,ry,0,'YXZ');
            obj.scale.set(sx,sy,sz);
            obj.updateMatrix();
            obj.matrix.toArray(matrices,matrices.length);
            tint.setHex(hex).multiplyScalar(.5+random()*.68).toArray(colors,colors.length);
            return obj.matrix;
        };
    }
    const basalt=weather(w,w.bankStone(0xaea897));
    const rocks=stones.map(g=>batch(g,basalt,true));
    const distantRock=batch(distant,basalt,true);
    const variant=(x,z)=>Math.floor(abs(13.57*x+17.281*z))%stones.length;
    const {geo,material}=fern(w);
    const frond=batch(geo,material);
    const tuft=batch(sedge(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
    const bounds=new T.Box3(), vertex=new T.Vector3();
    function cluster(x,z,r) {
        const y=terrain(x,z);
        const h=r*(.43+rng()*.45);
        const near=abs(x+8)<9 && z>0 && z<34 || z<3 && (abs(x)<7 || abs(x-pierX)<9);
        const id=variant(x,z), rock=near?rocks[id]:distantRock;
        const {position}=(near?stones[id]:distant).attributes;
        const matrix=rock(x,y-.1*r,z,rng()*.42,PI*rng(),r,h,r*.92,rng()<.4?0x9ba08a:0xc3beb6);
        // Shallow stones matter at water level. Fit the rotated rock instead
        // of extending a radius-wide obstacle across the narrow stream.
        bounds.makeEmpty();
        for(let i=0;i<position.count;i++)
            bounds.expandByPoint(vertex.fromBufferAttribute(position,i).applyMatrix4(matrix));
        const {min:a,max:b}=bounds;
        block((a.x+b.x)/2,(a.z+b.z)/2,b.x-a.x,b.z-a.z,a.y,b.y);
        for (let j=0;j<3;j++) {
            const a=rng()*PI*2, u=x+r*sin(a), v=z+r*cos(a);
            const level=terrain(u,v);
            if(level<-.28 || abs(v)<1.33 || trail(u,v)>.13) continue;
            const s=.37+rng()*.71;
            tuft(u,level-.017,v,.11,rng()*PI*2,s,s*(level<.1?1.96:1),s,rng()<.49?0x92824e:0x76883c);
        }
    }
    for(let i=0;i<347;i++) {
        const x=-55+rng()*110;
        if(abs(x+8)<1.6 || abs(x-pierX)<1.73) continue;
        cluster(x,edge(x)+rng()*2.17-.67,.25+rng()*.58);
    }
    // Water-worn boulders at the toes of both banks continue under the
    // bridge. Smaller mossy stones and ferns grow in their upper crevices.
    for (const side of [-1,1]) for (let z=1.29;z<42;z+=.5+.36*rng()) {
        const x=creek(z)+side*(1.24+rng()*.38);
        cluster(x,z,.49+rng()*.29);
        if(abs(z-14)<1.27) continue;
        const u=x+side*(.47+rng()*.42), v=z+.31*rng();
        cluster(u,v,.26+rng()*.39);
        const y=terrain(u,v);
        for (let j=0;j<4;j++) {
            const s=.36+.53*rng();
            frond(u,y-.06,v,.19+rng()*.47,-side*1.57+(j-1.5)*.81,s,s,s,0xced47e);
        }
        tuft(x-side*.32,terrain(x-side*.32,z)-.042,z,.15,rng()*PI,.91,1.48,.87,0xa6a558);
    }
    for(const [x,z] of roots) {
        if(abs(x)>32 || z>32) continue;
        for(let k=0;k<3;k++) {
            const a=rng()*PI*2, u=x+cos(a)*.82, v=z+sin(a)*.82;
            if (abs(v)<1.43 || trail(u,v)>.22) continue;
            cluster(u,v,.13+.31*rng());
            const y=terrain(u,v);
            for(let j=0;j<6;j++) {
                const s=.31+rng()*.51;
                frond(u,y-.04,v,-rng()*.41,a+j*2.4,s,s,s,0xb1c992);
            }
        }
    }
    const rand=randomStream(7392);
    const gravel=weather(w,w.bankStone(0xb9b5a5));
    const shingle=stones.map(g=>batch(g,gravel,true,rand));
    const reeds=batch(...reedBed(w),false,rand);
    for(const side of [-1,1]) for(let i=0;i<185;i++) {
        const z=rand(side<0?-19.3:-17.84,-4.8);
        const x=pierX+side*rand(3.75,6.07),y=terrain(x,z);
        if(y<-.46) continue;
        const r=rand(.086,.46), h=r*rand(.57,.91);
        shingle[variant(x,z)](x,y-.08*r,z,rand(-.19,.28),rand(0,PI),r,h,r*.86,rand()<.42?0x8f9c78:0xc0b8a3);
        if(r>.3) block(x,z,r*1.54,r*1.54,y-h,y+h);
        if(i%3===0) continue;
        for(let j=0;j<5;j++) {
            const u=x+rand(-.33,.33),v=z+rand(-.31,.31),level=terrain(u,v);
            if(level<-.34 || level>.35) continue;
            const s=rand(.67,1.23), height=rand(.64,side>0 && v< -15?.88:1.34);
            reeds(u,level-.04,v,0,rand(-1.12,1.65),s,height,s,rand()<.43?0xd59b49:0x93863d);
        }
    }
    for(const {geometry,material,casts,matrices,colors} of batches) {
        const mesh=new T.InstancedMesh(geometry,material,matrices.length/16);
        mesh.instanceMatrix.array.set(matrices);
        mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3);
        mesh.castShadow=casts;
        mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}

function leafDrifts(w,ground,{blade,mat}) {
    const { rng }=w;
    const litter=new T.InstancedMesh(blade,mat,21000);
    const obj=new T.Object3D(), tint=new T.Color();
    const colors=[0xb44b28,0xc97c32,0xa7361f,0xd19837,0x883825,0x995125,0x87371f,0x79312b];
    litter.receiveShadow=true;
    let count=0;
    for (let patch=0;patch<600;patch++) {
        const z=patch<360?2.3+rng()**1.4*34:-2.42+rng()*13;
        const side=patch%3===0 ? -1 : 1;
        const x=patch>=360?rng()*38-17:creek(z)+side*(patch%9===0 ? .97 : path(z)+(rng()-.5)*2.84);
        for (let i=0;i<35;i++) {
            const u=x+(rng()+rng()-1)*1.16, v=z+(rng()+rng()-1)*2.1;
            if(v<edge(u)+.43 || abs(u-creek(v))<1.38 && abs(v)>1.12 && abs(v-14)>1.08) continue;
            const y=max(0,ground(u,v)), b=.064;
            const dx=(max(0,ground(u+b,v))-max(0,ground(u-b,v)))/(2*b);
            const dz=(max(0,ground(u,v+b))-max(0,ground(u,v-b)))/(2*b);
            if(abs(dx)+abs(dz)>.87) continue;
            obj.position.set(u,y+.006+rng()*.009,v);
            obj.rotation.set(0,rng()*PI*2,0);
            obj.scale.setScalar(.064+rng()*.091);
            obj.updateMatrix();
            const m=obj.matrix.elements;
            m[1]=m[0]*dx+m[2]*dz;
            m[9]=m[8]*dx+m[10]*dz;
            litter.setMatrixAt(count,obj.matrix);
            litter.setColorAt(count++,tint.setHex(colors[Math.floor(rng()*colors.length)]).multiplyScalar(.44+rng()*.78));
        }
    }
    litter.count=count;
    w.scene.add(litter);
}

export function kairo(w,terrain,boards,bark) {
    corridorBark(w,bark);
    const hemp=hempMaterial(w), leaves=fallenLeaf(w);
    landing(w,hemp,leaves);
    crossings(w);
    jetty(w,boards,hemp);
    flagstones(w,terrain);
    amenities(w,terrain);
    const roots=grove(w,terrain);
    canalWalls(w);
    understory(w,terrain,roots);
    const ground=walkingSurface(terrain);
    leafDrifts(w,ground,leaves);
    w.indoor=(x,y,z)=>z<-5.1 || z>50 || abs(x)>55 || y>terrain(x,z)+10;
    return {ground,hemp};
}
