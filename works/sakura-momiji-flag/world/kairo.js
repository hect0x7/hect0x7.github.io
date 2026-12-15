import * as T from 'three';
import { leaf } from './air.js?v=89';
import { fern } from './groundcover.js?v=89';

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
    const roots = .2*sin(x*1.2+z*.4) + .16*cos(z*1.17-x*.26) + .35*sin(x*.48-z*.38);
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
    return material;
}

function crossings(w) {
    const { box, block, mat, rng } = w;
    const granite = [0xb5aca0,0x9e988d,0x948f85,0xa29f96].map(c=>weather(w,w.paver(c,1.2,.71)));
    const paving = () => granite[Math.floor(rng()*granite.length)];
    const dark = weather(w,w.bankStone(0x807d70));
    // The bronze gibōshi is a single turned casting on each corner post.
    const profile=[[.128,.026],[.128,.056],[.085,.071],[.075,.094],
        [.088,.111],[.066,.143],[.024,.166],[0,.189]].map(p=>new T.Vector2(...p));
    const caps=new T.InstancedMesh(new T.LatheGeometry(profile,12),mat('tile',0x466257),8);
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
            const slab=w.bridgeSpan(-8+a,y(a),-8+b,y(b)), h=(y(a)+y(b))/2;
            slab(paving(),-.125,z,.25,2*half);
            const depth=.39+.84*(abs(x+8)/3.36)**4;
            slab(dark,-.19-depth/2,z,depth,2*half-.12);
            block(x,z,.42,half*2,h-.19-depth,h);
        }
        for (const sign of [-1,1]) {
            const v=z+sign*(half-.08);
            for (let i=0;i<=6;i++) {
                const dx=-3.18+1.06*i, x=dx-8;
                const end=i===0||i===6;
                const post=end ? .265 : .16, h=y(dx)+(end?1.01:.83);
                box(granite[1],x,(h+y(dx))*.5-.1,v,post,h-y(dx)+.2,post);
                box(dark,x,h-.052,v,post+.03,.058,post+.03);
                box(granite[2],x,h,v,post+.067,.061,post+.067);
                box(dark,x,y(dx)+.11,v,post+.059,.21,post+.059);
                block(x,v,post+.067,post+.067,y(dx)-.1,h+(end ? .189 : .034));
                if(end) caps.setMatrixAt(cap++,new T.Matrix4().makeTranslation(x,h,v));
                if(i===6) continue;
                const rail=w.bridgeSpan(x,y(dx),x+1.06,y(dx+1.06));
                rail(granite[0],.26,v,.12,.131);
                rail(dark,.697,v,.085,.118);
                rail(granite[0],.764,v,.073,.16);
                const middle=(y(dx)+y(dx+1.06))*.5;
                box(granite[3],x+.53,middle+.48,v,.084,.385,.086);
                block(x+.53,v,1.23,.18,y(dx)-.1,max(h,y(dx+1.06)+.83)+.07);
            }
        }
    }
}

function jetty(w) {
    const { box, beam, block, mat, rng } = w;
    const timber=weather(w,mat('wood',0x8d725c,1.31,1),true);
    const iron=mat('tile',0x545450);
    const rope=mat('wood',0xc4a87b,1,.5);
    rope.roughnessMap=null;
    const boards=[0xab8d70,0x8c7562,0xa38a73,0xb89e81,0x997f67].map((c,i)=>mat('wood',c,.23+i*.033,1.41+i*.37));
    rope.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float yarn=dot(vMapUv,vec2(3.,-19.));
            float fibre=cos(yarn*6.2831853)*(1.-smoothstep(.16,.55,fwidth(yarn)));
            diffuseColor.rgb*=.84+.21*fibre;
        `);
    };
    // Filter the join over its projected width instead of leaving tiny gaps
    // between boards that alias into a dashed line at grazing angles.
    function boardFinish(shader) {
        const varying='varying float plank;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            // Continue the grain over the board edge, where the box UV
            // convention swaps the long and short dimensions.
            bool edge=abs(normal.x)>.5;
            plank=edge ? .5 : uv.x;
            vec2 grain=edge ? vec2(uv.y*.56,uv.x) : uv;
            grain.y*=mix(1.,2.56,step(4.,length(instanceMatrix[2].xyz)));
            vec2 offsetUV=fract(instanceMatrix[3].zz*vec2(1.824,3.539));
            vMapUv=(mapTransform*vec3(grain,1.)).xy+offsetUV;
            vNormalMapUv=vMapUv;
            vRoughnessMapUv=vMapUv;
        `);
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float dist=min(plank,1.-plank);
            float width=.022+.62*fwidth(plank);
            diffuseColor.rgb*=1.-.019*(1.-smoothstep(0.,width,dist))/width;
        `);
    }
    for(const board of boards) {
        board.onBeforeCompile=boardFinish;
        weather(w,board,true);
    }
    // The same grade drives the boards, stringers, piles and walking surface.
    for(let i=0;i<84;i++) {
        const z=-1.3-.2*i, width=span(z);
        const tilt=Math.atan2(deck(z-.1)-deck(z+.1),.2);
        const y=deck(z);
        box(boards[Math.floor(rng()*boards.length)],pierX,y-.056,z,.2/cos(tilt),.112,width*2,0,PI/2,tilt);
        block(pierX,z,width*2,.2,y-.119,y);
        for(const side of [-1,1]) {
            if(width<2) box(iron,pierX+side*.872,y-.004,z,.022,.011,.022,0,PI/2,tilt);
        }
    }
    for(let i=0;i<14;i++) {
        const z=-1.8-1.2*i, tilt=Math.atan2(deck(z-.6)-deck(z+.6),1.2);
        for (const dx of (i<11?[-.87,.87]:[-2.86,-.87,.87,2.86])) {
            box(timber,pierX+dx,deck(z)-.219,z,.164,.27,1.2/cos(tilt),tilt);
            block(pierX+dx,z,.164,1.2,deck(z)-.353,deck(z));
        }
    }
    // One helical lashing per mooring post. Use the same rope as the
    // handrail, with the longitudinal UV following the lay of the strands.
    const thread=Array.from({length:47},(_,i)=>{
        const a=i*PI/7;
        return new T.Vector3(.119*cos(a),-.205+.00227*i,.119*sin(a));
    });
    const binding=new T.TubeGeometry(new T.CatmullRomCurve3(thread),46,.016,5,false);
    const uv=binding.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),uv.getX(i)*8);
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
            beam(timber,[x,bed,z],[x,top,z],.128,.109,18);
            beam(iron,[x,top-.058,z],[x,top-.006,z],.116,.116,18);
            beam(iron,[x,top-.006,z],[x,top+.014,z],.125,.125,18);
            beam(iron,[x,top+.014,z],[x,top+.043,z],.122,.046,18);
            knots.setMatrixAt(i+(side>0?9:0),matrix.makeRotationY(i+side).setPosition(x,top,z));
            block(x,z,.27,.27,bed,top+.043);
            if(landing) {
                // Knee braces bear on the stringers and the outer piles.
                // At water level the fasteners and damp wood sit in silhouette.
                const sign=i===7?-1:1;
                box(timber,x-.39*side,.405,z,.12,.92,.14,0,0,side*1.07);
                box(timber,x,.405,z+.39*sign,.14,.92,.12,sign*1.07);
                for(let j=0;j<5;j++) {
                    const t=j*.2+.1,y=.187+.436*t;
                    block(x-.8*t*side,z,.27,.15,y-.122,y+.122);
                    block(x,z+.8*t*sign,.15,.27,y-.122,y+.122);
                }
                beam(iron,[x,.24,z],[x+side*.146,.24,z],.032,.032,8);
                beam(iron,[x,.54,z],[x+side*.146,.54,z],.036,.036,8);
            }
            if(side<0) {
                const width=landing ? 5.95 : 2.36;
                box(timber,pierX,deck(z)-.318,z,width,.185,.156);
                block(pierX,z,width,.156,deck(z)-.412,deck(z));
            }
            if(!landing) {
                if(prev) {
                    let p=[x,prev[0]-.16,prev[1]];
                    for(let j=1;j<=8;j++) {
                        const t=j/8;
                        const q=[x,lerp(prev[0],top,t)-.16-.81*t*(1-t),lerp(prev[1],z,t)];
                        beam(rope,p,q,.022,.022,6);
                        block(x,(q[2]+p[2])/2,.044,.27,q[1]-.084,q[1]+.084);
                        p=q;
                    }
                }
                prev=[top,z];
            }
        }
    }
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
                uvs.push(x*.91+.33*k,t*.84-.58*k);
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
}

function grove(w,terrain) {
    const { rng, tree } = w;
    const leaves=[0x973420,0xc54922,0x832033,0xc96a2b,0xd49b31,0xb48c38,0x9a2c1a];
    const evergreens=[0x243e37,0x50532f,0x66703d,0x3e583d];
    const pick=a=>a[Math.floor(rng()*a.length)];
    const roots=[];
    function maple(x,z,h,color,detail) {
        roots.push([x,z]);
        tree('maple',x,terrain(x,z)-.09,z,h,color,detail);
    }
    // Alternate the banks, leaving breaks in the crown for patches of sunlight.
    const old = [
        [-2.08,4.45,8.72,0xad4220],[-5.89,6.47,7.2,0xc18023],[-1.76,8.68,7.82,0x952126],
        [-10.38,9.17,8.31,0x9c2a1e],[-13.97,12.41,8.2,0xc65321],[-1.81,12.16,8.79,0xcb3d16],
        [-5.55,16.93,7.48,0xdf8919],[-11.17,18.63,9.57,0x852631],[-10.35,4.01,7.37,0xa23822],
        [-14.26,3.21,8.1,0xd52f18],[-14.13,8.94,8.55,0xce8e23],[-14.28,16.93,8.25,0xc9421c],
        [-2.37,16.45,8.44,0x9b1816],[-6.14,22.11,8.57,0xbd211b],[-2.39,22.39,8.65,0xea7c18],
        [1.46,3.65,9.39,0xc92916],[6.31,3.3,7.32,0xe0591e],[11.36,2.52,8.28,0xcc311d],
        [14.71,3.63,8.75,0xe79929],[21.68,3.04,9.54,0xbc1715],[25.84,4.48,8.01,0xcd5322]
    ];
    old.forEach(([x,z,h,tint],i)=>maple(x,z,h,tint,i<6?2:1));
    for (let i=-55;i<55;i+=3.7) {
        const x=i+rng()*1.75, z=-1.69-rng()*.96;
        if(abs(x)<6.3 || abs(x-pierX)<3.5 || abs(x+8)<3.67) continue;
        maple(x,z,5.2+3*rng(),pick(leaves),abs(x)<26?1:0);
    }
    for (let iz=1;iz<50;iz+=3.58) for(let ix=-55;ix<55;ix+=3.58) {
        const x=ix+.32+rng()*3, z=iz+1.83+rng()*3;
        const dx=abs(x-creek(z));
        if(dx<2.46 || trail(x,z)>.05 || abs(x+8)<5.6&&abs(z-14)<2.2) continue;
        if(roots.some(([a,b])=>(a-x)**2+(b-z)**2<8.46)) continue;
        const cedar=dx>7.6 && rng()<.33;
        const tint=cedar?0x375332:rng()<.21?pick(evergreens):pick(leaves);
        const detailed=z<26 && dx<9 || z<10 && abs(x)<24;
        const h=(6.64+rng()*4.19)*(cedar?1.42:1);
        if(cedar) tree('cedar',x,terrain(x,z)-.13,z,h,tint,0);
        else maple(x,z,h,tint,detailed?1:0);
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

function understory(w,terrain,roots) {
    const { rng, block } = w;
    const stone=new T.IcosahedronGeometry(1,1);
    const {position, uv}=stone.attributes;
    for(let i=0;i<position.count;i++) {
        const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
        const k=.95+.116*sin(x*4+y*2.32-z)+.07*cos(y*3.2+z*4.7);
        position.setXYZ(i,k*x+y*.21,k*Math.sign(y)*abs(y)**.71,z*k);
        uv.setXY(i,.57*x+y*.18,.58*z-y*.31);
    }
    // Retain the broad fracture planes while rounding their water-worn edges.
    const radial=stone.attributes.normal.clone(), n=new T.Vector3();
    stone.computeVertexNormals();
    const normal=stone.attributes.normal;
    for(let i=0;i<normal.count;i++) {
        n.fromBufferAttribute(normal,i);
        normal.setXYZ(i,n.x+.91*radial.getX(i),n.y+.91*radial.getY(i),n.z+.91*radial.getZ(i));
    }
    stone.normalizeNormals();
    const obj=new T.Object3D(), tint=new T.Color();
    // Keep the creek and the banks in separate batches. Looking across the
    // lake can then reject the entire understory behind the viewer.
    const batches=[];
    function batch(geometry,material,casts=false) {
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
            tint.setHex(hex).multiplyScalar(.5+rng()*.68).toArray(colors,colors.length);
            return obj.matrix;
        };
    }
    const rock=batch(stone,weather(w,w.bankStone(0xaea897)),true);
    const {geo,material}=fern(w);
    const frond=batch(geo,material);
    const tuft=batch(sedge(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
    const bounds=new T.Box3(), vertex=new T.Vector3();
    function cluster(x,z,r) {
        const y=terrain(x,z);
        const h=r*(.43+rng()*.45);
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
        for(let k=0;k<2;k++) {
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
    for(const {geometry,material,casts,matrices,colors} of batches) {
        const mesh=new T.InstancedMesh(geometry,material,matrices.length/16);
        mesh.instanceMatrix.array.set(matrices);
        mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3);
        mesh.castShadow=casts;
        mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
}

function leafDrifts(w,ground) {
    const { rng }=w;
    const material=new T.MeshLambertMaterial({map:leaf(false),side:T.DoubleSide,alphaTest:.46});
    const blade=new T.PlaneGeometry().rotateX(-PI/2);
    blade.attributes.position.setY(0,.055);
    blade.attributes.position.setY(3,.14);
    blade.computeVertexNormals();
    const litter=new T.InstancedMesh(blade,material,12600);
    const obj=new T.Object3D(), tint=new T.Color();
    const colors=[0xb44b28,0xc97c32,0xa7361f,0xd19837,0x883825,0x995125,0x87371f,0x79312b];
    litter.receiveShadow=true;
    let count=0;
    for (let patch=0;patch<360;patch++) {
        const z=2.3+rng()**1.4*34;
        const side=patch%3===0 ? -1 : 1;
        const x=creek(z)+side*(patch%9===0 ? .97 : path(z)+(rng()-.5)*2.84);
        for (let i=0;i<35;i++) {
            const u=x+(rng()+rng()-1)*1.16, v=z+(rng()+rng()-1)*2.1;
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

export function kairo(w,terrain) {
    crossings(w);
    jetty(w);
    flagstones(w,terrain);
    amenities(w,terrain);
    const roots=grove(w,terrain);
    understory(w,terrain,roots);
    const ground=walkingSurface(terrain);
    leafDrifts(w,ground);
    w.indoor=(x,y,z)=>z<-5.1 || z>50 || abs(x)>55 || y>terrain(x,z)+10;
    return ground;
}
