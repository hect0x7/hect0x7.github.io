import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=110';

const { cos, sin, min, max, PI, floor } = Math;
const { smoothstep } = T.MathUtils;
const V = T.Vector3;
const offset = (p,a,r,h) => new V(p.x + r*cos(a), p.y + h, p.z + r*sin(a));

// Follow the world-space gust field on both the wood and the flowers. The
// flexible ends displace more than the branches they are suspended from.
const breeze = `
    uniform float gardenClock;
    vec3 sway(vec3 p) {
        float phase = dot(p.xz,vec2(.59,.39)) + gardenClock*1.26;
        return vec3(sin(phase+.28*p.y), .09*cos(phase*1.53), cos(.86*phase-.32*p.y))
            * (.031+.019*sin(.52*gardenClock+.54*p.z));
    }
`;

function sprays(w) {
    // Use the two hand-painted blossom fans from the shared spring atlas.
    // RGB stores the irradiance at each shoot, independently of its albedo.
    const mat = new T.MeshBasicMaterial({map:w.foliageAtlas, alphaTest:.374,
        side:T.DoubleSide, vertexColors:true});
    mat.name = 'Daigo-ji pendulous racemes';
    mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { gardenClock:w.clock, lamps:w.lampMix,
            sunlight:w.sunColor, sunDir:w.sunDir, power:w.sunPower });
        shader.vertexShader = breeze + `
            uniform float lamps,power;
            uniform vec3 sunlight,sunDir;
            attribute vec2 growth;
            varying float coverage;
        ` + shader.vertexShader.replace('#include <begin_vertex>', `
            vec3 transformed = position + sway(position)*growth.x;
            vec3 ray = normalize(position-cameraPosition);
            float incidence = abs(dot(ray,normal));
            float face = abs(dot(sunDir,normal));
            float scatter = pow(max(0.,dot(ray,sunDir)),4.);
            float end = fract(uv.y*2.);
            vec3 day = vec3(.107,.118,.201) + sunlight*power*
                (.25+1.01*face+scatter*(.34+.52*end));
            day *= vec3(1.07,.92,1.02)*growth.y;
            vColor.rgb = mix(day,vColor.rgb,lamps)*(.66+.58*end);
            coverage = smoothstep(.18,.54,incidence)*smoothstep(.21,.61,distance(position,cameraPosition));
        `);
        shader.fragmentShader = 'varying float coverage;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>', `
                vec2 dx=.63*dFdx(vMapUv), dy=.63*dFdy(vMapUv);
                if (coverage<.374) discard;
                vec4 blossom = textureGrad(map,vMapUv,dx,dy);
                if (blossom.a*coverage < .34) discard;
                vec3 petals = blossom.rgb/max(.01,blossom.a);
                diffuseColor *= vec4(petals*petals,blossom.a*coverage);
            `);
    };
    return mat;
}

function wood(w) {
    const source = agedBark(w);
    const bark = source.clone();
    bark.name = 'Daigo-ji mossy bark';
    bark.onBeforeCompile = shader => {
        source.onBeforeCompile(shader);
        shader.uniforms.gardenClock = w.clock;
        shader.uniforms.gardenLamp = w.lampMix;
        shader.vertexShader = breeze + 'attribute float flex;\n'+shader.vertexShader
            .replace('#include <begin_vertex>', 'vec3 transformed=position+sway(position)*flex;');
        shader.fragmentShader = 'uniform float gardenLamp;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
                vec3 site = cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 facet = normal*mat3(viewMatrix);
                float direct = max(0.,dot(facet,normalize(vec3(sin(site.x),-1.,cos(site.z)))));
                vec3 lamp = mix(vec3(3.4,1.31,.53),vec3(1.24,.47,2.5),
                    smoothstep(1.7,5.7,site.y));
                float amber = 1.-smoothstep(.6,4.6,length(site-vec3(0.,4.1,-9.)));
                lamp += amber*vec3(12.,4.3,.57);
                direct += .25*amber;
                outgoingLight += gardenLamp * diffuseColor.rgb * lamp * direct*direct;
                #include <opaque_fragment>
            `);
    };
    return bark;
}

// Overlapping pools, with larger footprints and softer edges at the crown.
// The ochre pools stay under the branches to pick out low sprays and buds.
function uplight(p,side) {
    const {x,y,z} = p;
    const beam = (u,v,h,r,s) => Math.exp(-((x-u)**2+(z-v)**2)/(r+.14*y)**2 - ((y-h)/s)**2);
    const l = new V(.021,.018,.056);
    function add(k,r,g,b) {l.x+=k*r; l.y+=k*g; l.z+=k*b;}
    if (side === -1) {
        add(beam(-7.9,13,4.3,2.7,4.3), .46,.126,1.26);
        add(beam(-5.2,12.7,4.5,1.4,3.6), 1.32,.54,1.05);
        add(beam(-6.1,9,3.1,1.8,3.2), 1.46,.26,.51);
        add(beam(-7.8,12.2,1.8,1.5,2.2), 2.3,1.11,.31);
        add(beam(-6.8,14.6,2.74,.79,2.3), .67,.31,.22);
    } else if (side === 1) {
        add(beam(10,.4,4.4,4.2,5.5), .33,.11,1.52);
        add(beam(10.1,4.8,6,2.5,4.5), 1.21,.53,.95);
        add(beam(13.7,3.2,6.8,2.4,4.4), .83,.25,.58);
        add(beam(8.2,2.8,3.1,1.3,2.8), 1.81,.51,.66);
        add(beam(7.4,5.44,2.96,1.07,2.7), 1.07,.41,.58);
        add(beam(10.1,2.91,7.57,1.61,1.22), .41,.16,.39);
        add(beam(13.3,2.6,2.1,2.5,2.8), 2.3,.86,.23);
    } else {
        const phase = .5+.5*cos(x*.58+z*.36);
        add(1-phase,.38,.067,.28);
        add(phase,.16,.078,.67);
        add(beam(1.2,-8.5,3.9,2.4,2.05),3.44,1.59,.23);
        add(beam(6.5,-10,6,4.2,4.2),.23,.132,1.11);
        add(beam(14,-9,5,3.5,4.8),.51,.16,.49);
        add(beam(-7,23,4,2.2,2.6)+beam(8,26,4,2.4,3.7),1.72,.51,.18);
        add(beam(-11,20,5.5,3,3)+beam(16,18,5,3,4),.38,.19,.87);
    }
    return l;
}

// Integrate flower density in two oblique projections per tree. Shoots on
// the sunlit edge at dawn sit in shadow above a night uplight, and vice
// versa. The maps only live for the duration of a single tree's bake.
function transmission(petals,growth,base,stride,hero,night) {
    const grid = new Float32Array(128*128);
    const p=petals.positions, c=petals.colors;
    const shoots=[];
    const bin = f => min(126,max(1,floor(64+f*4)));
    for (let i=0; i<p.length; i+=3*stride) {
        const last = i+3*(stride-1);
        const h = (p[i+1]+p[last+1])*.5 - base.y;
        const u = (p[i]+p[last])*.5-base.x + (h-4)*(night ? .32 : -1.19);
        const v = (p[i+2]+p[last+2])*.5-base.z + (h-4)*(night ? .84 : -.61);
        shoots.push({i,d:night?h:-h,cell:bin(u)+128*bin(v)});
    }
    shoots.sort((a,b)=>a.d-b.d);
    for (const {i,cell} of shoots) {
        const t = Math.exp(-grid[cell]);
        for (let j=i; j<i+stride*3; j+=3) {
            if (night) {
                c[j]*=.105+1.26*t;
                c[j+1]*=.079+1.39*t;
                c[j+2]*=.24+.89*t;
            } else growth[2*j/3+1]*=.39+1.36*t;
        }
        for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
            grid[cell+a+128*b]+=(hero ? .152 : .251)/(1+a*a+b*b);
        }
    }
}

export function sakura(w,soil) {
    const flowers = sprays(w), bark = wood(w);
    function tree(seed,x,z,h,radius,side=0) {
        const hero = side !== 0;
        const central = x===.4;
        const fine = hero && w.ultra;
        let state = seed;
        const rand = (a=0,b=1) => a+(b-a)*(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
        const branches = new MeshData(), petals = new MeshData();
        const base = new V(x,soil(x,z),z);
        branches.ground = base.y;
        const flex = [], growth = [];
        function twig(path,radii,sides,movement=0,rounded=false) {
            (rounded?roundedLimb:limb)(branches,path,radii,sides);
            const n = branches.positions.length/3, start = flex.length;
            for (let j=start;j<n;j++) flex.push(movement * ((j-start)/(n-start))**2);
        }
        function spray(p,a,pitch,length,roll,exposure,movement) {
            const tile = !hero || rand()<.42 ? 1 : 0;
            const axis = new V(cos(a)*cos(pitch),sin(pitch),sin(a)*cos(pitch));
            const wide = new V(-sin(a),0,cos(a)).applyAxisAngle(axis,roll);
            const normal = new V().crossVectors(wide,axis);
            const width = length*rand(.64,1.02)*(rand()<.5?-1:1);
            const day = exposure*rand(.72,1.14);
            const lit = uplight(p,side).multiplyScalar(day*rand(.54,1.39));
            const first = petals.positions.length/3;
            const seg = fine ? 2 : 1;
            const q = new V();
            for (let j=0;j<=seg;j++) for (let i=0;i<=seg;i++) {
                const u = i/seg, v = j/seg;
                q.copy(p).addScaledVector(wide,(u-.5)*width).addScaledVector(axis,length*v)
                    .addScaledVector(normal,length*v*(.15*v-.46*(u-.5)**2));
                petals.vertex(q,normal,(u*.996+.002+tile)*.5,.501+.498*v,lit.x,lit.y,lit.z);
                growth.push(movement+v*.24,day);
                if (i && j) {
                    const b = first+j*(seg+1)+i, c = b-seg-1;
                    petals.indices.push(c-1,c,b-1,b-1,c,b);
                }
            }
        }

        // Buttresses, a bowed leader, then alternate low lateral scaffold
        // branches with progressively shorter, higher forks.
        const spin = hero ? (side<0 ? .21 : PI-.28) : rand(-PI,PI);
        const thick = h*(hero ? .057 : central ? .029 : .038);
        const trunk = [offset(base,spin,0,-.56),offset(base,spin,0,.07)];
        for (const [d,height,angle] of [[.048,.15,.4],[-.024,.31,-.73],[.058,.48,.12],
            [.09,.62,.73],[.061,.76,.08],[.089,.87,-.75]]) {
            const joint = offset(base,spin+angle,h*d,height*h);
            joint.x -= (side===1 ? 1.1 : side===-1 ? .75 : .75*cos(seed))*height;
            trunk.push(joint);
        }
        twig(trunk,[1.42,1.12,.77,.71,.53,.4,.24,.064].map(f=>f*thick),fine?20:9,0,true);
        for (let k=0;k<8;k++) {
            const a = k*.785+rand(-.27,.27);
            const mid = offset(base,a,1.12*thick,thick*.18);
            const tip = offset(mid,a+rand(-.5,.5),thick*rand(1.3,2.1),0);
            tip.y=min(tip.y,soil(tip.x,tip.z))-.17;
            twig([trunk[2],mid,tip],[.59*thick,.45*thick,.07*thick],fine?11:6,0,hero);
        }
        for (let k=1;k<6;k++) {
            const p=trunk[k-1],q=trunk[k];
            w.block((p.x+q.x)*.5,(p.z+q.z)*.5,thick*1.48+Math.abs(q.x-p.x),
                thick*1.48+Math.abs(q.z-p.z),p.y-.16,q.y+.14);
        }
        // Train the eastern crown around the bridge deck. All terminal
        // branches inherit this arc before the drooping shoots are grown.
        function prune(p) {
            if (side===1) p.x += 3.1*(1-smoothstep(p.x,8.1,13.25))*(1-smoothstep(Math.abs(p.z),1.1,2.53));
            return p;
        }
        const arms = hero ? 21 : 12;
        for (let i=0;i<arms;i++) {
            const t = i/arms, a = i*2.4+spin;
            const p = trunk[2+floor(t*5)];
            const size = radius*rand(.77,1.04)*(1-.56*t*t);
            const y = base.y+h*(.53+.34*t+rand(-.063,.081));
            const knee = offset(p,a+.34,size*.31,(y-p.y)*.62);
            const fork = prune(offset(knee,a-.32,size*.34,(y-p.y)*.38));
            const end = prune(offset(fork,a,size*.22,.25));
            const width = thick*(.41-.29*t);
            twig([p,knee,fork,end],[width,width*.71,width*.4,.019],fine?11:6,0,true);
            const shoots = hero ? 7 : central ? 4 : 5;
            for (let j=0;j<shoots;j++) {
                const b = a+(j%2?1:-1)*rand(.34,1.24);
                const start = j<2?knee:j<5?fork:end;
                const mid = prune(offset(start,b,size*rand(.11,.21),rand(.21,.78)));
                const tip = prune(offset(mid,b-.32,size*rand(.12,.19),rand(-.38,.43)));
                twig([start,mid,tip],[.041,.024,.009],hero?6:4);
                for (let k=0;k<(hero?5:4);k++) {
                    const c=b+rand(-1.16,1.16);
                    const root=k<2?mid:tip;
                    const spread=rand(.43,1.07);
                    const shoulder=offset(root,c,spread*.57,rand(.07,.42));
                    const elbow=offset(shoulder,c-.16,spread*.43,rand(-.39,.18));
                    const exposed=rand(.63,1.07);
                    for (const joint of [root,shoulder,elbow]) {
                        spray(joint,c+rand(-1.45,1.45),rand(-.8,.83),hero?rand(.26,.53):rand(.43,.91),
                            rand(-1.57,1.57),exposed,.05);
                    }
                    const tail = [root,shoulder,elbow];
                    // Preserve the lantern opening under the south branches.
                    const low = side<0 && elbow.z>11.5 && elbow.x>-6.25 ? 2.83 : 1.28;
                    const reach = side===1 && elbow.z>1.9 && elbow.x<10.8 ? 5.68 : 4.15;
                    const run = min(elbow.y-low,hero ? (.53+rand()**1.78*reach)*(1-.42*t)
                        : central ? rand(.03,.42) : rand(.19,.89));
                    const count=max(1,Math.ceil(run/.57));
                    const movement=run*.34;
                    const radii=[.016,.011,.009];
                    for (let n=1;n<=count;n++) {
                        const f=n/count;
                        const node=offset(elbow,c+.24*sin(f*7),spread*.58*Math.sqrt(f),-run*f);
                        tail.push(node);
                        radii.push(.008-.006*f);
                        for (let s=0;s<2;s++) {
                            const q = tail.at(-2).clone().lerp(node,(s+rand(.12,.86))*.5);
                            spray(q,c+rand(-1.28,1.28),rand(-1.58,-.86),hero?rand(.25,.46):rand(.37,.71),
                                rand(-1.57,1.57),exposed*(.91+.3*f),movement*f*f);
                        }
                    }
                    twig(tail,radii,3,movement);
                }
            }
        }
        // Train the lower sprays around the opening beside the viewing
        // stone and leave the sloping passage above the bridge clear.
        for (const data of [branches,petals]) {
            const p=data.positions;
            for (let j=0; j<p.length; j+=3) {
                const u=p[j], height=p[j+1], v=p[j+2];
                if (side<0) {
                    const margin = smoothstep(u,-6.4,-5.1)*smoothstep(v,12.61,14.24)
                        +.41*smoothstep(u,-4.4,-3.45)*(1-smoothstep(v,13,14.24));
                    p[j+1]+=1.08*margin*(1-smoothstep(height,2.87,4.95));
                } else if (side>0) {
                    const inset = 1-smoothstep(u,8.26,11.57);
                    p[j]+=inset*1.72*smoothstep(v,1.4,2.6);
                }
            }
        }
        // Two low scaffold limbs lean out past the bank. Individual tails
        // are attached along an arch and curl back as they approach water.
        if (hero) {
            const left = side<0;
            const bough = left
                ? [trunk[3],new V(-7.91,4.13,13.1),new V(-7.33,4.86,13.64),
                    new V(-6.62,4.89,13.94),new V(-6.5,4.47,14.05)]
                : [trunk[3],new V(11.23,5.16,2.92),new V(10.11,5.39,3.95),
                    new V(8.29,5.04,4.91),new V(7.15,4.78,5.35)];
            twig(bough,[.17,.116,.079,.045,.018],fine?10:7,0,true);
            const curve = new T.CatmullRomCurve3(bough);
            const count = left ? 33 : 47;
            for (let j=0;j<count;j++) {
                const t = .43+.57*j/count;
                const anchor = curve.getPoint(t);
                const b = rand(.12,3.21);
                const shoulder = offset(anchor,b,rand(.13,.55),rand(.02,.39));
                const length = left ? rand(1.53,3.69) : rand(1.41,3.99);
                const m = Math.ceil(length/.32);
                const points = [anchor,shoulder], radii = [.014,.01];
                const strength = rand(.59,1.29);
                for (let k=1;k<=m;k++) {
                    const f = k/m;
                    const node = offset(shoulder,b+.25*sin(f*7),.39*Math.sqrt(f),-length*f);
                    points.push(node);
                    radii.push(.008-.006*f);
                    spray(node,b+rand(-1.32,1.32),rand(-1.73,-.89),rand(.29,.45),
                        rand(-1.55,1.55),strength,.85*f*f);
                }
                twig(points,radii,3,.85);
            }
        }
        transmission(petals,growth,base,fine?9:4,hero,true);
        transmission(petals,growth,base,fine?9:4,hero,false);
        const branchesGeo=branches.geometry(), petalsGeo=petals.geometry();
        branchesGeo.setAttribute('flex',new T.Float32BufferAttribute(flex,1));
        petalsGeo.setAttribute('growth',new T.Float32BufferAttribute(growth,2));
        // Write the blossom cutouts to depth before the more expensive
        // bark and lichen pass. Hidden twigs then fail the early depth test.
        w.mesh(branchesGeo,bark).renderOrder=2;
        w.mesh(petalsGeo,flowers,true,false).renderOrder=1;
    }
    tree(845,-7.7,12,7.8,3.28,-1);
    tree(492,13.6,1.5,7.52,4.35,1);
    const grove = [
        [-17,-12],[-11,-13],[-5,-12],[.4,-10],[5.9,-13],[10,-10],[16,-12],[21,-9],
        [-15,3],[-13,18],[-8,24],[9,25],[16,18],[18,10],[21,2],[-17,28],[16,31],[-13,-6]
    ];
    grove.forEach(([x,z],i)=>tree(491+i*923,x,z,
        i===3 ? 8.94 : i===4 ? 8.35 : 6.25+1.21*sin(i*9.3),3.43+.64*cos(i*3.7)));
}
