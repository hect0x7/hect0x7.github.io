import * as T from 'three';
import { blossomAtlas } from './blossoms.js?v=110';

const { sin, cos, PI, abs, min, max, floor } = Math;
const { Vector3, Color, Matrix4 } = T;
const turn = PI * (3 - Math.sqrt(5));

// Each tree owns a random stream so moving one planting leaves its neighbours intact.
function seed(n) {
    let s = n | 1;
    return (a = 0, b = 1) => {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        return a + (b - a) * ((s >>> 0) / 4294967296);
    };
}

// Preserve depth testing while walking between shoots or looking through a fork.
// Interleaved gradient noise gives adjacent pixels different coverage thresholds.
function nearFade(inner, outer) {
    return `{
        float eyeDistance = length(vViewPosition);
        if (eyeDistance < ${outer}) {
            float threshold = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            if (smoothstep(${inner},${outer},eyeDistance) <= threshold) discard;
        }
    }`;
}

function foliageMaterial(w, atlas, distant) {
    // Evaluate compressed sprays as coverage, not a solid edge-on surface.
    // Premultiplied mip levels retain a bright border on each individual petal.
    const Type = distant ? T.MeshBasicMaterial : T.MeshLambertMaterial;
    const mat = new Type({ map: atlas, vertexColors: true, alphaTest: .39, side: T.DoubleSide });
    mat.name = distant ? 'Ridge canopy' : 'Translucent flower and leaf sprays';
    mat.customProgramCacheKey = () => mat.name + (w.spring ? ' spring' : '') + (w.deepAutumn && !distant ? ' autumn' : '') + (w.night ? ' floodlit' : '');
    mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { clockTime: w.clock, sunlight: w.sunColor,
            sunDir: w.sunDir, sunPower:w.sunPower, shootEye:w.shootEye, shootRadius:w.shootRadius });
        shader.vertexShader = `
            attribute vec3 sprayAxis;
            uniform float clockTime, shootRadius, sunPower;
            uniform vec3 sunlight, sunDir, shootEye;
            varying float tipLight, sprayView;
        ` + shader.vertexShader.replace('#include <begin_vertex>', `
            vec3 transformed = position;
            vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
            ${distant ? '' : `
                vec3 center=instanceMatrix[3].xyz+instanceMatrix[1].xyz*.53;
                float eyeRange=length(center-shootEye);
                float span=length(instanceMatrix[1].xyz);
                float cover=smoothstep(.42*span+.28,.65*span+.65,eyeRange);
                if (uv.x<.5 && uv.y>.5) cover*=smoothstep(.51,.9,eyeRange/max(.001,shootRadius));
                // Cull a replaced spray as a whole, before it can cover millions
                // of pixels directly on the near plane.
                // At grazing angles the maximum possible alpha is below
                // the cutout. Include the full bow and width in the bound.
                vec3 view=center-cameraPosition;
                vec3 zAxis=instanceMatrix[2].xyz;
                float extent=length(zAxis);
                float front=abs(dot(view,zAxis))/max(.0001,extent);
                float radius=length(vec2(.55*span,.54*extent));
                if (cover<.31 || front+.17*extent<.4*(length(view)-radius)) {
                    gl_Position=vec4(2.,2.,2.,1.); return;
                }
                vColor.a*=cover;`}
            float phase = dot(p.xz, vec2(.62,.37)) + p.y * .23 + clockTime * 1.35;
            float t = fract(uv.y * 2.);
            float breeze = .72 * sin(phase) + .28 * sin(2.9 * phase + .77 * clockTime);
            float gust = smoothstep(-1.2,1., sin(.24 * p.x + .51 * clockTime));
            transformed.z += t * t * breeze * (.012 + .017 * gust) * ${distant ? '.18' : '1.'};
            transformed.x += t * sin(phase * .63) * .017 * ${distant ? '.18' : '1.'};
            vec3 normalWS = normalize(mat3(instanceMatrix) * normal);
            float facing = dot(normalWS, sunDir);
            // Evaluate the axis of the entire branch. UV derivatives change
            // abruptly at triangle boundaries along a curved flower cluster.
            vec3 ray = normalize(p - cameraPosition);
            vec3 axis = normalize(mat3(instanceMatrix) * sprayAxis);
            sprayView=abs(dot(axis,ray));
            float scatter = clamp(dot(ray,sunDir),0.,1.);
            float back = max(0.,facing*sign(dot(normalWS,ray)));
            float rim = 1.-abs(dot(normalWS,ray));
            float flutter = breeze*gust*t;
            float through = pow(scatter,4.)*(.38+.52*back+.45*rim*rim);
            tipLight = sunPower*(.055+through)*(.46+.54*t)*(1.+.19*flutter);
            vColor.rgb *= 1.+.054*flutter*sunPower;
            ${distant ? `
                float key = .14 + .68 * max(0.,facing);
                vColor.rgb *= vec3(.16,.205,.28) + sunlight * (key + tipLight);
            ` : ''}
        `);
        // Light the underside of the garden crowns from small pools of
        // floodlight. Trees beyond the temple precinct stay in silhouette.
        if (w.night) {
            shader.uniforms.night=w.night;
            shader.vertexShader='uniform float night;\n'+shader.vertexShader.replace('#include <project_vertex>',`
                float distanceToGarden=length(p.xz*vec2(1.18,1.));
                float uplight=pow(.5+.5*sin(p.x*.82+p.z*.43+.51*sin(p.y)),2.);
                float lift=1.-smoothstep(4.,12.,p.y);
                float pool=(.26+2.64*uplight)*lift*(1.-smoothstep(31.,65.,distanceToGarden));
                pool*=mix(1.,.23,step(vColor.r,vColor.g));
                float shade=1.-smoothstep(38.,113.,distanceToGarden);
                vColor.rgb*=mix(vec3(1.),vec3(.039+.15*shade)+vec3(1.3,1.03,.19)*pool,night);
                vColor.g+=night*.108*pool*vColor.r;
                #include <project_vertex>
            `);
        }
        shader.fragmentShader = `
            uniform vec3 sunlight,sunDir;
            uniform float sunPower,clockTime;
            varying float tipLight, sprayView;
        ` + shader.fragmentShader.replace('#include <map_fragment>', `
            vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
            float area = abs(dx.x * dy.y - dx.y * dy.x);
            // Even the brightest speckle adds at most .15 to coverage.
            // Reject grazing fragments before both texture lookups.
            if (sprayView < ${distant ? '.278' : '.416'}) discard;
            float facing = smoothstep(${distant ? '.18,.58' : '.31,.73'},sprayView);
            vec4 tex = texture2D(map,vMapUv,${w.spring && !distant ? '-.9' : '-.55'});
            if (tex.a*(.08+.92*facing)<.24) discard;
            vec3 pigment = tex.rgb / max(tex.a,.01);
            // Alpha densities are integrated by the mip chain. A fine branch pattern
            // breaks up distant silhouettes where a pixel spans several blossoms.
            float fringe = smoothstep(.002,.015, sqrt(area));
            ${w.spring && !distant ? `
                // The flower already contains veins and anthers. Only add
                // variation where the projected footprint spans a cluster.
                float speckle = .43;
                if (fringe>0.) {
                    vec2 detailUV=vec2(.5)+fract(vMapUv*5.7)*.5;
                    speckle=textureLod(map,detailUV,clamp(log2(sqrt(area)*3072.)+.3,1.,7.)).a;
                }
            ` : `
                vec2 detailUV = vec2(.5,.5) + fract(vMapUv*5.7)*.5;
                float speckle = textureGrad(map,detailUV,dx*1.24,dy*1.24).a;
            `}
            // Taper the last few texels of each atlas cell to a broken outline.
            vec2 rim=min(fract(2.*vMapUv),1.-fract(2.*vMapUv));
            float coverage=tex.a*(.08+.92*facing)*smoothstep(.003,.039,min(rim.x,rim.y));
            ${distant ? '' : 'coverage *= smoothstep(.42,.95,length(vViewPosition));'}
            coverage += fringe * (.26 * speckle - .11);
            diffuseColor *= vec4(pigment * pigment * ${w.spring && !distant ? '(1.+fringe*(.29*speckle-.13))' : '(.87+.22*speckle)'}, coverage);
        `);
        if (!distant) {
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <normal_fragment_maps>', `
                    #include <normal_fragment_maps>
                    // Keep the relief in leaf coordinates. Fade beyond the
                    // atlas footprint to avoid sparkling in distant sprays.
                    vec2 fold=sin(vMapUv*vec2(187.,131.)+pigment.rg*5.+clockTime*.83);
                    vec3 relief=vec3(fold,.5-speckle);
                    normal=normalize(normal+(.065*(1.-fringe))*(relief-normal*dot(normal,relief)));
                `)
                .replace('#include <lights_lambert_pars_fragment>',
                    T.ShaderChunk.lights_lambert_pars_fragment.replace(
                        'saturate( dot( geometryNormal, directLight.direction ) )',
                        '(.18 + .82 * abs(dot(geometryNormal,directLight.direction)))'))
                .replace('#include <opaque_fragment>', `
                    vec3 toLight=mat3(viewMatrix)*sunDir;
                    float rear=max(0.,-dot(normal,toLight));
                    float forwardLobe=pow(max(0.,-dot(normalize(vViewPosition),toLight)),6.);
                    float tissue=rear*(.10+.36*forwardLobe)*sunPower*(1.15-.42*tex.a);
                    outgoingLight += diffuseColor.rgb * (vec3(.082,.095,.123)
                        + (.81*tipLight+tissue) * sunlight * vec3(1.12,.86,.68)
                            *(.79+.38*(1.-tex.a)+.17*speckle));
                    ${w.spring ? `outgoingLight += diffuseColor.rgb*vec3(.087,.111,.114);` : `
                        float crimson = max(0.,outgoingLight.r - outgoingLight.g * 1.65);
                        float glow = smoothstep(.01,.24,outgoingLight.g);
                        float leafGreen=max(0.,outgoingLight.g-outgoingLight.r*.75);
                        outgoingLight *= vec3(1.64,1.76,.94);
                        outgoingLight += ${w.night?'vec3(.02,.055,.024)':'vec3(.02,.116,.146)'}*crimson;
                        outgoingLight.g += .009*glow+.32*leafGreen;
                        ${w.deepAutumn ? `
                            // Keep the sunlit tips vermilion even in the crowns
                            // above the ravine where very little sky is occluded.
                            float maple=smoothstep(.035,.19,crimson);
                            outgoingLight*=mix(vec3(.86),vec3(.40,.20,.079),maple);
                        ` : ''}
                    `}
                    #include <opaque_fragment>
                `);
        }
    };
    return mat;
}

class MeshData {
    ground = 0;
    dampness = [];
    axes = [];
    positions = [];
    normals = [];
    colors = [];
    uvs = [];
    indices = [];
    vertex(p, n, u, v, r, g = r, b = r) {
        this.positions.push(p.x,p.y,p.z);
        this.normals.push(n.x,n.y,n.z);
        this.uvs.push(u,v);
        this.colors.push(r,g,b);
    }
    geometry() {
        const g = new T.BufferGeometry();
        for (const [name, data, size] of [
            ['position',this.positions,3], ['normal',this.normals,3],
            ['color',this.colors,3], ['uv',this.uvs,2]
        ]) g.setAttribute(name, new T.Float32BufferAttribute(data,size));
        if (this.axes.length) g.setAttribute('sprayAxis', new T.Float32BufferAttribute(this.axes,3));
        if (this.dampness.length === this.positions.length/3)
            g.setAttribute('damp',new T.Float32BufferAttribute(this.dampness,1));
        g.setIndex(this.indices);
        return g;
    }
}

// Parallel-transport the bark frame through each fork, retaining a continuous
// length coordinate and a fluted, irregular cross-section at the root flare.
function limb(data, points, radii, sides, scale = 1) {
    const start = data.positions.length / 3;
    if (data.limbs) data.limbs.push({start:data.indices.length,width:max(...radii)});
    const x = new Vector3(), z = new Vector3(), y = new Vector3();
    const q = new Vector3(), n = new Vector3();
    let v = 0;
    for (let j = 0; j < points.length; j++) {
        y.subVectors(points[min(j+1,points.length-1)],points[max(j-1,0)]).normalize();
        if (j === 0) x.set(abs(y.x)>.85 ? 0:1, 0, abs(y.x)>.85 ? 1:0);
        else v += points[j-1].distanceTo(points[j]) * scale * .68;
        z.crossVectors(x,y).normalize();
        x.crossVectors(y,z).normalize();
        for (let k = 0; k <= sides; k++) {
            const u = k / sides;
            const a = 2 * PI * u;
            const knot = sin(3*a+points[j].x*2.1) * cos(2*a+v*7.4);
            const flute = sides>6 ? 1 + .096*sin(5*a+.21*j) + .077*cos(3*a+.42*j)
                + .121*knot + .042*sin(7*a+v*16) : 1;
            n.copy(x).multiplyScalar(cos(a)).addScaledVector(z,sin(a));
            q.copy(points[j]).addScaledVector(n,radii[j] * flute);
            const occlusion = (.74 + .24 * sin(a*3) + .15 * n.y) * (j === 0 ? .8 : 1);
            const wet = Math.exp(-max(0,q.y-data.ground)*scale*1.43) + .21*n.z + .22*n.y;
            data.dampness.push(max(0,wet));
            data.vertex(q, n, u * (sides >= 10 ? 2:1), v, occlusion * (1 + knot*.23));
            if (k && j) {
                const b = start + j * (sides+1) + k;
                const a = b - sides - 1;
                data.indices.push(a-1,b-1,a, a,b-1,b);
            }
        }
    }
    // Closed sockets matter when looking along a limb from inside the canopy.
    if (sides>=4 && scale===1) for (const j of [0,points.length-1]) {
        const center = data.positions.length/3, rim = start+j*(sides+1);
        const end = points[j];
        n.subVectors(end,points[j ? j-1:1]).normalize();
        q.copy(end).addScaledVector(n,radii[j]*.43);
        data.vertex(q,n,.5,j ? v:0,.56);
        data.dampness.push(data.dampness[rim]);
        for (let k=rim; k<rim+sides; k++) {
            if (j) data.indices.push(center,k+1,k);
            else data.indices.push(center,k,k+1);
        }
    }
}

function roundedLimb(data, knots, widths, sides) {
    const path = new T.CatmullRomCurve3(knots,false,'centripetal');
    const positions = [], radii = [];
    for (let j=0; j<knots.length-1; j++) {
        const count = sides>8 ? 6 : 3;
        for (let k=0; k<count; k++) {
            const f = k/count;
            positions.push(path.getPoint((j+f)/(knots.length-1)));
            radii.push(widths[j]*(1-f)+widths[j+1]*f);
        }
    }
    positions.push(knots.at(-1));
    radii.push(widths.at(-1));
    limb(data,positions,radii,sides);
}

function offset(origin, angle, radius, height) {
    return new Vector3(origin.x + cos(angle)*radius,origin.y+height,origin.z+sin(angle)*radius);
}

// Apical growth turns towards the light. The leaf stalks use the same
// centreline, so each one starts on the wood even at macro distances.
function twigPath(root,tip,phase) {
    const length=root.distanceTo(tip);
    const a=offset(root.clone().lerp(tip,.33),phase+1.43,length*.062,-length*.08);
    const b=offset(root.clone().lerp(tip,.68),phase-1.18,length*.041,-length*.067);
    const knots=[root,a,b,tip];
    return { knots, at(t) {
        const i=min(2,floor(t*3));
        return knots[i].clone().lerp(knots[i+1],t*3-i);
    }};
}

// Columns define breadth, direction of the shoot and curvature. The angle
// leaves some sprays vertical and others nearly horizontal when seen from above.
function frame(origin, azimuth, elevation, roll, width, length) {
    const y = offset(new Vector3(), azimuth, cos(elevation), sin(elevation));
    const x = new Vector3(-sin(azimuth),0,cos(azimuth)).applyAxisAngle(y,roll);
    const z = new Vector3().crossVectors(x,y);
    return new Matrix4().makeBasis(x.multiplyScalar(width), y.multiplyScalar(length),
        z.multiplyScalar(width)).setPosition(origin);
}

function spray(data, tile, matrix, light, segments, across = segments) {
    const p = new Vector3(), n = new Vector3();
    const start = data.positions.length / 3;
    const face = new Vector3(0,0,1).transformDirection(matrix);
    for (let j=0; j<=segments; j++) for (let i=0; i<=across; i++) {
        data.axes.push(face.x,face.y,face.z);
        const u = i/across, v = j/segments, x = u-.5;
        p.set(x, v-.015, (v*(1-v)*.32 - x*x*(across>1 ? .65:.32))*v + .15*x*sin(PI*v)).applyMatrix4(matrix);
        n.set(x*.85, .32 + v*.55, .68).transformDirection(matrix);
        const shade = light * (.53+.63*v+.09*sin(PI*u));
        data.vertex(p,n,(u*.996+.002+(tile%2))*.5,(v*.996+.002+(tile<2 ? 1:0))*.5, shade,shade,shade);
        if (i && j) {
            const b = start + j*(across+1)+i, a = b-across-1;
            data.indices.push(a-1,a,b-1, b-1,a,b);
        }
    }
}

function crown(tree, bark, cards, block, soil) {
    const { h, center: root, tint, detail, random: r, cedar } = tree;
    const fine = detail === 2, sides = fine ? 16 : 8;
    bark.ground = root.y;
    const trunkWidth = h * r(.015,.028) * (cedar ? .68:1);
    const phase = r(0, PI*2);
    function grow(p, a, d, y) { return offset(p, a, d*h, y*h); }
    function add(p, angle, pitch, roll, width, len, light) {
        const color = tint.clone().multiplyScalar(light*r(.75,1.24));
        if (!cedar) {
            color.g *= r(.9,1.11);
            color.b *= r(.88,1.13);
        }
        cards.push([frame(p,angle,pitch,roll,width*h,len*h),color]);
    }
    const foot = grow(root, phase, 0, -.08);
    const base = grow(root, phase, 0, .012);
    // Bind each section of a root to the terrain triangles underneath it.
    // A separate stream keeps the shape and colour of the crown unchanged.
    const rootNoise = seed(floor(root.x*53777)^floor(root.z*38947));
    const ground = p => soil?.(p.x,p.z) ?? root.y;
    const startRoots = bark.dampness.length;
    for (let i=0; i<(fine ? 7:4); i++) {
        const a = phase + turn*i + rootNoise(-.51,.51);
        const span = (fine ? r(2.48,3.43) : rootNoise(2.4,3.22)) * trunkWidth;
        const bend = rootNoise(-.51,.51);
        const weight = rootNoise(.71,1.15);
        const points = [offset(root,a,trunkWidth*.52,0)];
        points[0].y = ground(root)+trunkWidth*1.57;
        // Only the thick, fluted buttress emerges from the soil. The finger-thin
        // tips turn down early, including on the uphill side of each planting.
        for (let j=0; j<6; j++) {
            const t = [.33,.48,.62,.77,.9,1][j];
            const p = offset(root,a+bend*sin(PI*t),span*t,0);
            const level = [.94,.43,.11,-.21,-.58,-1.33][j] + (weight-1)*.45;
            p.y = min(ground(p) + trunkWidth*level,points[j].y - trunkWidth*.13);
            points.push(p);
        }
        const profile = [.62,.69,.63,.51,.39,.29,.18];
        limb(bark,points,profile.map(v=>v*trunkWidth*weight),fine ? 7:5);
        foot.y = min(foot.y,ground(offset(root,a,trunkWidth*1.99,0))-.19);
    }
    for (let i=startRoots; i<bark.dampness.length; i++) {
        bark.dampness[i] *= .53;
        const shade = .42+.38*T.MathUtils.smoothstep(bark.positions[i*3+1]-root.y,0,trunkWidth*1.65);
        for (let k=0; k<3; k++) bark.colors[i*3+k]*=shade;
    }
    if (cedar) {
        const top = grow(root,phase,.013,.96);
        limb(bark,[foot,base,grow(base,phase,.005,.25),top],
            [trunkWidth*1.38,trunkWidth*1.23,trunkWidth*.9,.012],sides);
        const count = fine ? 64 : 39;
        for (let k=0; k<count; k++) {
            const t=k/count, a=k*turn+phase, s=.206*(1-.74*t)*r(.81,1.13);
            const p=base.clone().lerp(top,.243+.743*t);
            const tip=grow(p,a,s*.63,-s*.19);
            limb(bark,[p,tip],[.003*h,.0009*h],4);
            for (let j=0;j<4;j++) add(p.clone().lerp(tip,j*.25),a+r(-.68,.68),
                r(-.46,.22)+t*.53,r(-1.33,1.33),s*1.53,s*(1.34-j*.18),.9+t*.74);
        }
        // The leading shoots form a narrow tuft, covering the exposed woody tip.
        for (let k=0; k<17; k++) {
            const t=k/17;
            const p=base.clone().lerp(top,.77+.18*t);
            add(p,k*turn+phase,r(.82,1.52),r(-.54,.54),.195-.084*t,.199-.067*t,1.37);
        }
        return;
    }

    const knee = grow(base,phase,r(.007,.044),r(.096,.162));
    const fork = grow(knee,phase+r(-2.2,2.2),r(.022,.07),r(.091,.17));
    const leader = grow(fork,phase+r(1.45,4.15),r(.021,.117),r(.14,.214));
    const trunkTop = grow(leader,phase,.055,.089);
    // Follow the bends above eye level as well as the root. Leave lateral
    // twigs clear for passage, even where they overhang the path.
    const spine = [base,knee,fork,leader,trunkTop];
    for (let i=1;i<spine.length;i++) {
        const a = spine[i-1], b = spine[i];
        const r = trunkWidth * [0,1.13,.94,.72,.42][i];
        const steps = Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))/.14) || 1;
        for(let j=0;j<steps;j++) {
            const p = a.clone().lerp(b,(j+.5)/steps);
            const h = (b.y-a.y)/(2*steps);
            block(p.x,p.z,2*r,2*r,p.y-h-.024,p.y+h+.024);
        }
    }
    const limbs = fine ? floor(r(7,10)) : floor(r(5,8));
    const bendDirection = r(0,2*PI);
    const skew = r(.06,.27);
    const spread = r(.84,1.11);
    const lowBranch = r() < .43;
    for (let i=0; i<limbs; i++) {
        const a = phase+i*turn+r(-.37,.37), t = i/(limbs-1);
        const jnt = i===0 && lowBranch ? knee : i<limbs*.5 ? fork : i===limbs-1 ? trunkTop : leader;
        const radial = r(.173,.243)*(1.21-.75*t)*spread*(1+skew*cos(a-bendDirection));
        const y = r(.358,.466)+.301*t;
        const elbow = grow(jnt,a+r(-.55,.55),radial*r(.28,.54),r(.041,.094));
        const p = grow(root,a,radial,y);
        const mid = elbow.clone().lerp(p,.52);
        mid.x += r(-.032,.032)*h;
        mid.z += r(-.03,.03)*h;
        elbow.lerp(jnt.clone().lerp(p,.34),.37);
        mid.lerp(elbow.clone().lerp(p,.57),.42);
        const shoulder = jnt.clone().lerp(elbow,.37);
        const incoming = p.clone().sub(mid).normalize();
        const shoots = [];
        let continuation, best = -2;
        const sub = fine ? 5:3;
        for(let j=0; j<sub; j++) {
            const da = a + ((j+.5)/sub-.5)*2.67 + r(-.44,.44);
            const p0 = j===0 ? mid : p;
            const q = grow(p0,da,r(.069,.138),r(.022,.133));
            const bend = grow(p0.clone().lerp(q,.52),da+1,r(.005,.018),r(-.009,.018));
            const shoot = {p0,bend,q};
            shoots.push(shoot);
            const alignment = bend.clone().sub(p0).normalize().dot(incoming);
            if (j>0 && alignment>best) {
                best = alignment;
                continuation = shoot;
            }
            if (fine && j<2) {
                const spur = grow(bend,da+r(-2,2),r(.015,.041),r(-.04,.019));
                const twig = grow(spur,da+r(-2,2),r(.012,.024),r(-.021,.014));
                limb(bark,[bend,spur,twig],[.068*trunkWidth,.046*trunkWidth,.0008],3);
            }
            const num = fine ? 4:2;
            for(let k=0; k<num; k++) {
                const dir = da+(k-(num-1)/2)*.94+r(-.45,.45);
                const end = grow(q, dir,r(.028,.089),r(-.012,.089));
                const baseWidth = trunkWidth * (fine ? .033:.049);
                const twig=fine ? twigPath(q,end,dir) : null;
                if (twig) limb(bark,twig.knots,[baseWidth,baseWidth*.74,baseWidth*.52,.0012],4);
                else limb(bark,[q,end],[baseWidth,.002],3);
                const ao = (.42 + 1.13*(end.y-root.y)/h) * r(.82,1.23);
                const count = fine ? 9:5;
                for (let l=0;l<count; l++) {
                    const dir2 = dir + l*turn + r(-.48,.48);
                    const s = r(.78,1.27)*(fine ? .087 : .194);
                    const join = twig ? twig.at(r(.31,1)) : q.clone().lerp(end,r(.31,1));
                    add(join,dir2,r(-.42,1.27),r(-1.4,1.4),s*r(.87,1.16),s*r(.81,1.09),ao);
                }
            }
        }
        // Carry the parent bark frame through the best-aligned daughter shoot.
        // The swollen collar envelopes the narrower lateral sockets.
        const widths = jnt===trunkTop ? [.122,.222,.203,.184,.162,.095,.057]
            : [.231,.386,.343,.241,.198,.103,.063];
        roundedLimb(bark,[jnt,shoulder,elbow,mid,p,continuation.bend,continuation.q],
            widths.map(x=>x*trunkWidth),fine ? 8:5);
        for (const shoot of shoots) {
            if (shoot===continuation) continue;
            const {p0,bend,q} = shoot;
            if (fine) {
                const neck = p0.clone().lerp(bend,.24);
                roundedLimb(bark,[p0,neck,bend,q],[.094,.137,.093,.059].map(x=>x*trunkWidth),5);
            } else limb(bark,[p0,bend,q],[.112,.092,.061].map(x=>x*trunkWidth),4);
        }
    }

    // A continuation of the main leader grows through the centre. Its upper
    // fans overlap the shoulders of the side limbs in the view from above.
    const apex = grow(root,bendDirection,r(.005,.048),r(.781,.886));
    const crownNeck = grow(trunkTop.clone().lerp(apex,.44),phase,.052,.016);
    roundedLimb(bark,[foot,base,grow(base,phase,.003,.04),knee,fork,leader,trunkTop,crownNeck,apex],
        [1.52,1.4,1.05,.94,.77,.42,.246,.134,.047].map(x=>x*trunkWidth),sides);
    for (let i=0;i<(fine ? 9 : 5);i++) {
        const a = phase + i*turn;
        const base = crownNeck.clone().lerp(apex,r(.12,1));
        const p = grow(base,a,i<2 ? .018 : r(.071,.168),r(.029,.111));
        const q = grow(base.clone().lerp(p,.52),a+1.43,.016,.021);
        limb(bark,[base,q,p],[.091*trunkWidth,.047*trunkWidth,.001],3);
        for (let j=0;j<(fine ? 8:6);j++) {
            const origin = base.clone().lerp(p,(j+.5)/(fine ? 8:6));
            const dir = a+j*turn;
            const tip = grow(origin,dir,r(.021,.064),r(-.011,.063));
            if (fine) limb(bark,twigPath(origin,tip,dir).knots,[.029,.022,.014,.006].map(v=>v*trunkWidth),3);
            else limb(bark,[origin,tip],[.035*trunkWidth,.0008],3);
            for (let k=0;k<(fine ? 5:2);k++) {
                const s = r(.75,1.12)*(fine ? .102 : .164);
                add(tip,dir+k*turn,r(-.27,.73),r(-.82,.85),s*1.09,s,r(1.08,1.72));
            }
        }
    }
}

// Evergreen and blossom groves share large batches. A second set of branch
// whorls on the same trunk becomes visible as a distant stand is approached.
function stand(cedar, variant) {
    const r = seed(977 + variant*1936);
    const bark = new MeshData(), main = new MeshData(), extra = new MeshData();
    const base = new Vector3(0, -.105, 0);
    const fork = new Vector3(r(-.034,.034),.262,r(-.034,.034));
    const tip = offset(fork, r(0,2*PI), cedar ? .005 : .066, cedar ? .691 : .389);
    const width = cedar ? .015:.021;
    limb(bark,[base,fork,tip],[width,width*.68,.003],4,9);
    if (cedar) {
        for (let i=0;i<19;i++) {
            const t = i/19;
            const root = fork.clone().lerp(tip,t);
            const s = r(.23,.339)*(1.14-.94*t);
            spray(main,3,frame(root,i*turn,r(-.41,.56)+.79*t,r(-1.42,1.42),1.49*s,s),r(.81,1.75),1);
        }
        for (let i=0;i<3;i++) {
            const root = fork.clone().lerp(tip,.45);
            spray(main,3,frame(root,i*turn,1.53,.03,r(.22,.314),1.04-root.y),1.2,1);
        }
        for (let i=0;i<23;i++) {
            const root = fork.clone().lerp(tip,(i+1)/24);
            const s = .315*(1.14-root.y);
            spray(extra,3,frame(root,i*turn,r(-.43,.2),r(-1.3,1.3),1.52*s,s),1.31,1);
        }
    } else {
        const phase = r(0,2*PI);
        const spread = r(.89,1.17);
        const lean = r(.09,.27);
        for (let i=0; i<8; i++) {
            const a = phase+i*turn+r(-.35,.35);
            const y = (i+r(-.24,.24))/7.4;
            const root = fork.clone().lerp(tip,y);
            const bias = 1 + lean * cos(a-phase);
            const end = offset(root,a,r(.211,.385)*spread*(1.09-.71*y)*bias,r(.083,.226));
            limb(bark,[root,end],[.012,.0018],3,9);
            const reach = r(.77,1.16);
            for (let j=0;j<7;j++) {
                const dir = a+(j-3)*.78+r(-.53,.53);
                const rise = r(-.32,.87)+y*.47;
                const length = r(.196,.327)*(1-.11*y)*reach;
                const p = root.clone().lerp(end,j<2 ? r(.25,.68) : r(.81,1));
                spray(main,2,frame(p,dir,rise,r(-1.43,1.43),length*r(.91,1.37),length),
                    r(.47,1.48)+y*.42,1);
                const q = offset(p,dir,length*.53*cos(rise),length*.53*sin(rise));
                spray(extra,1,frame(q,dir+r(-1,1),r(-.3,1),r(-1,1),r(.14,.226),r(.123,.192)),r(.58,1.53),1);
            }
        }
    }
    return { bark:bark.geometry(), main:main.geometry(), extra:extra.geometry() };
}

function batch(w, geometry, material, instances, shadows) {
    const group = new T.InstancedMesh(geometry, material, instances.length);
    group.castShadow = group.receiveShadow = shadows;
    for (let i=0;i<instances.length;i++) {
        const [matrix, tint] = instances[i];
        group.setMatrixAt(i,matrix);
        if (tint) group.setColorAt(i,tint);
    }
    group.computeBoundingSphere();
    w.scene.add(group);
    return group;
}

// Inside a crown the individual sprays nearest the eye resolve to modelled
// petioles, lobed leaves and cupped blossoms. Positions are local to a single
// shoot. Trees reuse this mesh with different orientations and scale.
function flowerShoot(spring) {
    const random = seed(177209);
    const data = new MeshData(), rot = new T.Quaternion();
    function stem(a,b,width) {
        const start=data.colors.length;
        const st=data.uvs.length;
        const hinge=a.clone().lerp(b,.51);
        hinge.z-=a.distanceTo(b)*.093;
        limb(data,[a,hinge,b],[width*.28,width*.213,width*.124],3);
        for(let i=st;i<data.uvs.length;i+=2) data.uvs[i+1]=-2;
        for(let i=start;i<data.colors.length;i+=3) {
            data.colors[i]*=.091;
            data.colors[i+1]*=.054;
            data.colors[i+2]*=.047;
        }
    }
    function bloom(pos) {
        const s=random(.82,1.23);
        const base=random(.72,1.13);
        rot.setFromEuler(new T.Euler(random(-1.15,1.15),random(-1.31,1.31),random(-PI,PI)));
        const radius=s*(spring ? .038:.071);
        function point(x,y,z,color,nx=0,ny=0,u=0,v=0) {
            const p=new Vector3(x,y,z).applyQuaternion(rot).multiplyScalar(radius).add(pos);
            const normal=new Vector3(nx,ny,1).normalize().applyQuaternion(rot);
            data.vertex(p,normal,u,v,color[0]*base,color[1]*base,color[2]*base);
        }
        if (spring) {
            for(let j=0;j<5;j++) {
                const a=j*2*PI/5, size=random(.81,1.15), bend=random(.18,.61);
                const root=data.positions.length/3;
                point(0,0,0,[.79,.21,.22]);
                const edge=[[.48,-.354],[.83,-.416],[1,-.25],[1.04,-.084],
                    [.91,.008],[1.04,.115],[.94,.353],[.73,.434],[.42,.31]];
                for (let k=0;k<edge.length;k++) {
                    const [u,v]=edge[k];
                    const x=(cos(a)*u-sin(a)*v)*size, y=(sin(a)*u+cos(a)*v)*size;
                    point(x,y,bend*u*u+v*v*.72,[1,.7+.32*u,.76+.27*u],-x*bend,-y*bend,u,v);
                    if (k) data.indices.push(root,root+k,root+k+1);
                }
                const n=data.positions.length/3;
                point(0,0,.01,[1,.21,.08],0,0,0,-2);
                point(.32*cos(a-.039),.32*sin(a-.039),.31,[1.24,.82,.29],0,0,0,-2);
                point(.32*cos(a+.039),.32*sin(a+.039),.31,[1.24,.82,.29],0,0,0,-2);
                data.indices.push(n,n+1,n+2);
                const x=cos(a)*.321, y=sin(a)*.321;
                point(x-.047,y-.024,.315,[1.36,.71,.15],0,0,0,-2);
                point(x+.046,y-.029,.315,[1.36,.71,.15],0,0,0,-2);
                point(x,y+.048,.315,[1.36,.71,.15],0,0,0,-2);
                data.indices.push(n+3,n+4,n+5);
            }
        } else {
            for(let j=-3;j<=3;j++) {
                const a=j*.617, size=(1-j*j*.052)*random(.95,1.12);
                for(const sign of [-1,1]) {
                    const i=data.positions.length/3;
                    point(0,0,0,[.54,.44,.38]);
                    const edge=[[.23,.162],[.37,.197],[.341,.159],[.48,.2],[.449,.153],
                        [.61,.174],[.57,.126],[.73,.145],[.675,.086],[.82,.095],[.784,.057],[1,0]];
                    for(let k=0;k<edge.length;k++) {
                        const [u,v]=edge[k];
                        const x=(cos(a)*u-sign*sin(a)*v)*size, y=(sin(a)*u+sign*cos(a)*v)*size;
                        point(x,y,.21*sin(a*3)*u+.25*u*u-.29*v,
                            [1.03+sign*.044,.97-sign*.05,.92],
                            -.23*sign*sin(a)-x*.46,.23*sign*cos(a)-y*.46,u,sign*v);
                        if(k && sign>0) data.indices.push(i,i+k+1,i+k);
                        else if(k) data.indices.push(i,i+k,i+k+1);
                    }
                }
            }
        }
    }
    let prev=new Vector3();
    for(let i=0;i<10;i++) {
        const p=new Vector3(.051*sin(i*.7),.09*(1+i),.07*sin(i*.37));
        stem(prev,p,.008-i*.00053);
        prev=p;
        if (i<2) continue;
        const side = i%2===0 ? 1:-1;
        const tip=offset(p,random(-.68,.68),side*random(.14,.323)*(i===9 ? .43 : 1),random(.011,.107));
        stem(p,tip,.005);
        for(let j=0;j<(spring ? 5:3);j++) {
            const joint=p.clone().lerp(tip,.24+.73*random());
            const center=offset(joint,random(-PI,PI),random(.04,.109),random(-.074,.092));
            stem(joint,center,.0035);
            bloom(center);
        }
    }
    return data.geometry();
}

function closeShoots(w) {
    const grid=new Map(), key=(x,y,z)=>x*4194304+y*2048+z;
    const limit=w.ultra ? 196 : 80;
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.name='Individual blooms and leaves';
    mat.onBeforeCompile=shader=>{
        shader.uniforms.clockTime=w.clock;
        shader.uniforms.sunDir=w.sunDir;
        shader.uniforms.sunPower=w.sunPower;
        shader.uniforms.sunlight=w.sunColor;
        shader.uniforms.fibre={value:w.texture('haze')};
        shader.vertexShader='uniform float clockTime; varying vec2 blade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            blade=uv;
            vec3 transformed=position;
            vec3 p=instanceMatrix[3].xyz;
            float phase=dot(p.xz,vec2(.62,.37))+p.y*.23+clockTime*1.35;
            transformed.z+=position.y*position.y*.019*sin(phase);
            transformed.x+=position.y*.017*sin(phase*.63);
        `);
        shader.fragmentShader=`
            varying vec2 blade;
            uniform sampler2D fibre;
            uniform vec3 sunDir,sunlight;
            uniform float sunPower;
        `+shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            if (blade.y> -1.) {
                float t=blade.x;
                float width=abs(blade.y);
                float gr=texture2D(fibre,blade*vec2(1.2,2.7)).g;
                float fleck=texture2D(fibre,blade*vec2(5.2,11.3)).g;
                float warp=.003*sin(t*12.)+.007*(gr-.5);
                float rib=abs(blade.y+warp);
                float df=max(.002,fwidth(blade.y)*.77);
                ${w.spring ? `
                    // Radiating veins and a deeper flush near the calyx.
                    float fibrePos=atan(blade.y,t+.028)*5.4+.26*gr;
                    float edge=abs(fract(fibrePos)-.5);
                    float stripe=1.-smoothstep(.0,.19+fwidth(fibrePos),edge);
                    diffuseColor.rgb*=vec3(.93+.17*gr,.82+.25*gr,.85+.24*fleck);
                    diffuseColor.rgb*=1.-.12*stripe*(1.-t);
                    diffuseColor.rgb*=mix(vec3(.88,.39,.55),vec3(1.08,1.,1.05),smoothstep(.04,.68,t));
                ` : `
                    // A pale midrib branches into short secondary veins. The
                    // mottling follows local leaf coordinates as it rotates.
                    float center=1.-smoothstep(.0015,.009+df,rib);
                    float slope=t-1.29*width+.22*width*width+.012*gr;
                    float forks=abs(fract(slope*8.8)-.5);
                    float branch=(1.-smoothstep(.0,.052+df*5.,forks))*(1.-smoothstep(.08,.19,width));
                    float veins=clamp(center*.72+branch*.42,0.,1.);
                    diffuseColor.rgb*=vec3(.53+.67*gr,.44+.69*gr,.4+.81*fleck);
                    diffuseColor.rgb*=.76+.44*fleck;
                    diffuseColor.rgb*=1.-.33*smoothstep(.64,.96,t+.25*gr);
                    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.46+vec3(.12,.053,.007),veins);
                `}
            }
        `).replace('#include <opaque_fragment>', `
            ${nearFade(.286,.376)}
            if (blade.y < -1.) outgoingLight += vec3(.046,.023,.014);
            else {
                // Double-sided normals face the viewer. Light on the far
                // side passes through thin tissue, especially near the tip.
                vec3 L=mat3(viewMatrix)*sunDir;
                vec3 V=normalize(vViewPosition);
                float back=max(0.,-dot(normal,L));
                float forward=pow(max(0.,-dot(L,V)),5.);
                float rim=1.-abs(dot(normal,V));
                float transmit=(.23*back+.72*forward*(.35+back)+.13*rim*rim)
                    *mix(.39,1.,smoothstep(.06,.85,blade.x));
                outgoingLight+=diffuseColor.rgb*sunlight*vec3(1.,.82,.65)*transmit*sunPower;
            }
            outgoingLight+=diffuseColor.rgb*vec3(.135,.117,.11);
            #include <opaque_fragment>
        `);
    };
    const mesh=new T.InstancedMesh(flowerShoot(w.spring),mat,limit);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,new Color());
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.boundingSphere=new T.Sphere(new Vector3(),3.6);
    mesh.receiveShadow=true;
    mesh.count=0;
    w.scene.add(mesh);
    const eye=w.shootEye={value:new Vector3()};
    const radius=w.shootRadius={value:0};
    const m=new Matrix4(), scale=new Vector3();
    return {
        index(cards) {
            for(const [matrix,tint] of cards) {
                const p=new Vector3(0,.53,0).applyMatrix4(matrix);
                const id=key(floor(p.x/3),floor(p.y/3),floor(p.z/3));
                if (!grid.has(id)) grid.set(id,[]);
                grid.get(id).push({p,matrix,tint,distance:0});
            }
        },
        update(position) {
            mesh.boundingSphere.center.copy(position);
            const {x,y,z}=eye.value.copy(position);
            const active=[];
            for(let i=floor(x/3)-1;i<=floor(x/3)+1;i++)
                for(let j=floor(y/3)-1;j<=floor(y/3)+1;j++)
                    for(let k=floor(z/3)-1;k<=floor(z/3)+1;k++) {
                        const cell=grid.get(key(i,j,k));
                        if(!cell) continue;
                        for(const shoot of cell) {
                            shoot.distance=shoot.p.distanceTo(position);
                            if(shoot.distance<2.33) active.push(shoot);
                        }
                    }
            if(active.length>limit) active.sort((a,b)=>a.distance-b.distance);
            const threshold=radius.value=active[limit]?.distance ?? 2.33;
            mesh.count=min(active.length,limit);
            for(let i=0;i<mesh.count;i++) {
                const {distance,matrix,tint}=active[i];
                const size=(1-T.MathUtils.smoothstep(distance/threshold,.64,1))
                    *T.MathUtils.smoothstep(distance,.35,.72);
                m.copy(matrix).scale(scale.setScalar(max(.001,size)));
                mesh.setMatrixAt(i,m);
                mesh.setColorAt(i,tint);
            }
            mesh.instanceMatrix.needsUpdate=true;
            mesh.instanceColor.needsUpdate=true;
        }
    };
}

function agedBark(w) {
    const mat = w.mat('bark',0x99816e,1,1.23);
    mat.emissive.set(0x181712);
    mat.roughnessMap = null;
    mat.normalScale.set(1.32,1.32);
    mat.vertexColors = true;
    const patina = w.texture('moss',1,1,true);
    mat.onBeforeCompile = shader => {
        shader.uniforms.patinaMask = { value:patina };
        shader.vertexShader = `
            attribute float damp;
            varying float dampness;
        ` + shader.vertexShader.replace('#include <begin_vertex>',`
            dampness = damp;
            #include <begin_vertex>
        `);
        shader.fragmentShader = `
            uniform sampler2D patinaMask;
            varying float dampness;
        ` + shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            ${nearFade(.11,.345)}
            // Lichens break up the coarse bark on sheltered, north-facing wood.
            vec3 stain = texture2D(patinaMask,vMapUv*vec2(.5,.79)).rgb;
            float rough = texture2D(patinaMask,vMapUv*vec2(2.,3.2)).g;
            float patina = smoothstep(.54,.89,.74*stain.g+.26*rough-.3*dampness);
            float moss = smoothstep(.24,.64,(.36+.66*rough)*dampness*stain.g);
            diffuseColor.rgb *= .71+.44*rough;
            diffuseColor.rgb = mix(diffuseColor.rgb,stain*vec3(.24,.238,.188),.65*patina);
            diffuseColor.rgb = mix(diffuseColor.rgb,stain*vec3(.13,.148,.068),.68*moss);
        `).replace('#include <roughnessmap_fragment>',`
            // The dark fissures of a root scatter light even when damp.
            float roughnessFactor=.82+.14*rough-.09*dampness;
        `);
        if (w.night) {
            shader.uniforms.night=w.night;
            shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                vec3 tree=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
                vec3 n=normal*mat3(viewMatrix);
                float garden=(1.-smoothstep(30.,44.,length(tree.xz)))*(1.-smoothstep(4.,9.,tree.y));
                float beam=max(0.,dot(n,normalize(vec3(cos(tree.z),-.74,sin(tree.x)))));
                outgoingLight+=night*garden*diffuseColor.rgb*vec3(5.7,3.1,1.04)*beam*beam;
                #include <opaque_fragment>`);
        }
    };
    return mat;
}

export { MeshData, limb, roundedLimb, agedBark };

// Pack each woody branch as a unit, thickest first. Skip subpixel
// twig tips in aerial shots without resubmitting any vertex buffers.
function barkDetail(data) {
    const g=data.geometry();
    const branches=data.limbs;
    const packed=g.index.array, source=packed.slice();
    branches.forEach((b,i)=>b.end=branches[i+1]?.start ?? source.length);
    branches.sort((a,b)=>b.width-a.width);
    let n=0;
    for(const b of branches) {
        packed.set(source.subarray(b.start,b.end),n);
        const count=b.end-b.start;
        b.start=n;
        n+=count;
    }
    g.computeBoundingSphere();
    return {g,update(camera) {
        const minWidth=g.boundingSphere.distanceToPoint(camera.position)*.0011/camera.projectionMatrix.elements[5];
        let lo=0,hi=branches.length;
        while(lo<hi) {
            const mid=(lo+hi)>>1;
            if(branches[mid].width<minWidth) hi=mid;
            else lo=mid+1;
        }
        g.setDrawRange(0,branches[lo]?.start ?? packed.length);
    }};
}

export function forest(w) {
    const near = new Map();
    const far = Array.from({length:6},()=>[]);
    const texture = new T.Texture();
    w.foliageAtlas = texture;
    texture.premultiplyAlpha = true;
    // Oblique sprays have already faded before a greater aspect is needed.
    texture.anisotropy = 2;
    const url = new URL('../assets/trees/' + (w.spring ? 'sakura':'maple') + '.webp?v=110',import.meta.url);
    w.load(w.readImage(url).then(image => {
        if (w.signal.aborted) return;
        texture.image = w.spring ? blossomAtlas(image) : image;
        texture.needsUpdate = true;
    }));
    const close = closeShoots(w);
    const sprays = foliageMaterial(w,texture,false);
    const thickets = foliageMaterial(w,texture,true);
    const barkMaterial = agedBark(w);
    w.tree = (species,x,y,z,h,tintHex,detail=1) => {
        const cedar = species === 'cedar';
        if (!w.ultra && detail && x*x+z*z>36*36) detail=0;
        const random = seed((floor(x*13473)^floor(z*84291)^floor(h*1577773)) | 1);
        const tint = new Color(tintHex ?? (cedar ? 0x345042 : w.spring ? 0xffdfd9 : 0xe34330));
        if (cedar) tint.lerp(new Color(0x4b625f),.26);
        else if(w.spring) tint.lerp(new Color(0xd6ceda),.37);
        else if (tint.g > tint.r) tint.lerp(new Color(0x81b842),.19);
        else tint.lerp(new Color(0x989c98),.078);
        tint.multiplyScalar(random(.82,1.21) * (cedar ? 1.49 : w.spring ? 1.22 : 1.58));
        const center = new Vector3(x,y,z);
        const width = h*(cedar ? .04 : .053);
        if (!detail || cedar) w.block(x,z,width,width,y-.12,y+h*(cedar ? .93 : .51));
        if (detail) {
            const cell = detail===2 ? 7 : 18;
            const key = [cedar,detail,floor(x/cell),floor(z/cell)].join('/');
            if (!near.has(key)) near.set(key,{cedar,detail,trees:[]});
            near.get(key).trees.push({ center, tint, h, detail, random, cedar });
        } else {
            const matrix = new Matrix4().makeRotationY(random(0,2*PI));
            matrix.scale(new Vector3(h*random(.8,1.21),h,h*random(.86,1.18))).setPosition(center);
            far[cedar ? 5:floor(random(0,5))].push({ matrix, tint, center, h });
        }
    };
    return () => {
        const templates = new Map(), details=[];
        for(const {cedar,detail,trees} of near.values()) {
            const tile = cedar ? 3 : 2-detail;
            if (!templates.has(tile)) {
                const data = new MeshData();
                spray(data,tile,new Matrix4(),1,tile===0 ? 2 : 1,tile<2 ? 2:1);
                const template=data.geometry();
                if(tile===0) w.fineSpray?.(template);
                templates.set(tile,template);
            }
            const bark = new MeshData(), cards = [];
            bark.limbs=[];
            for (const tree of trees) crown(tree,bark,cards,w.block,w.soil);
            if (tile===0) close.index(cards);
            const detailMesh=barkDetail(bark);
            details.push(detailMesh);
            w.mesh(detailMesh.g,barkMaterial);
            // Let opaque trunks, buildings and the hillside fill depth before
            // shading cutouts. The dense foreground in turn masks distant trees.
            if (tile===0 && w.overstory) cards.sort((a,b)=>b[0].elements[13]-a[0].elements[13]);
            const leaves=batch(w,templates.get(tile),sprays,cards,true);
            leaves.renderOrder=1;
            if (tile===0) w.overstory?.(leaves);
        }
        near.clear();
        const layers = [];
        for(let i=0;i<far.length;i++) {
            const trees = far[i];
            if (!trees.length) continue;
            const model = stand(i===5,i);
            const trunks = new T.InstancedMesh(model.bark,barkMaterial,trees.length);
            const leaves = new T.InstancedMesh(model.main,thickets,trees.length);
            leaves.renderOrder=2;
            leaves.setColorAt(0,trees[0].tint);
            for(const mesh of [trunks,leaves]) {
                mesh.frustumCulled = false;
                mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
                mesh.count = 0;
                w.scene.add(mesh);
            }
            leaves.instanceColor.setUsage(T.DynamicDrawUsage);
            const layer = new T.InstancedMesh(model.extra,thickets,min(271,trees.length));
            layer.renderOrder=2;
            layer.frustumCulled = false;
            layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
            layer.setColorAt(0,trees[0].tint);
            layer.instanceColor.setUsage(T.DynamicDrawUsage);
            layer.count = 0;
            layers.push({ layer,trees,trunks,leaves });
            w.scene.add(layer);
        }
        const frustum = new T.Frustum(), bounds = new T.Sphere(), vp = new Matrix4();
        const last = new Matrix4().makeScale(0,0,0);
        w.updateForest = camera => {
            camera.updateMatrixWorld();
            vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
            if (vp.equals(last)) return;
            frustum.setFromProjectionMatrix(vp);
            last.copy(vp);
            close.update(camera.position);
            for (const detail of details) detail.update(camera);
            for(const { layer,trees,trunks,leaves } of layers) {
                let count = 0, visible = 0, stems = 0;
                for (const t of trees) {
                    // Reflected views can see beyond the eye frustum in the garden.
                    bounds.center.copy(t.center);
                    bounds.center.y+=t.h*.53;
                    bounds.radius=t.h*.98;
                    if (!frustum.intersectsSphere(bounds)) {
                        const y=bounds.center.y;
                        let reflected=false;
                        for (const h of w.reflectionHeights) {
                            if (camera.position.y<=h || y+bounds.radius<h) continue;
                            bounds.center.y=2*h-y;
                            if (frustum.intersectsSphere(bounds)) { reflected=true; break; }
                        }
                        if (!reflected) continue;
                        bounds.center.y=y;
                    }
                    const d2 = bounds.center.distanceToSquared(camera.position);
                    // The thinnest trunks behind a ridge project to less than
                    // half a pixel. Keep their crowns and avoid twig sparkle.
                    if (d2<1600*t.h*t.h*camera.projectionMatrix.elements[5]**2)
                        trunks.setMatrixAt(stems++,t.matrix);
                    leaves.setMatrixAt(visible,t.matrix);
                    leaves.setColorAt(visible++,t.tint);
                    if (d2 > 58*t.h*t.h || count === layer.instanceMatrix.count) continue;
                    layer.setMatrixAt(count,t.matrix);
                    layer.setColorAt(count++,t.tint);
                }
                layer.count = count;
                trunks.count = stems;
                leaves.count = visible;
                for(const mesh of [layer,trunks,leaves]) {
                    if (!mesh.count) continue;
                    mesh.instanceMatrix.clearUpdateRanges();
                    mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
                    mesh.instanceMatrix.needsUpdate = true;
                    if(mesh.instanceColor) {
                        mesh.instanceColor.clearUpdateRanges();
                        mesh.instanceColor.addUpdateRange(0,mesh.count*3);
                        mesh.instanceColor.needsUpdate = true;
                    }
                }
            }
        };
    };
}
