import { fern } from './groundcover.js?v=89';
import { staticPatches } from './surfaces.js?v=89';
import * as T from 'three';

const { sin, cos, exp, hypot, min, max, abs, PI, floor } = Math;
const { lerp } = T.MathUtils;
const ease = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const bell = (x, z) => exp(-x*x - z*z);
const pathX = z => -3 + 3*ease(15, 44, z) + 5.5*sin((z-15)*.096)*ease(15, 32, z)*(1-ease(64, 84, z));
const riser = .1875, tread = .475;
const zBell=122;
const stepAt = z => min(160, max(0, (z - 12)/tread));
const nearRoad = (x, z) => abs(x - pathX(z));

// Terraces are shared between the mesh, footsteps, temple foundations and forest placement.
const sites = [
    [-3, 0, 0, 10.5, 10.8], [-22, -25, 2.1, 8, 7], [-34, -43, 3, 5, 4],
    [-30, -10, -3.1, 5, 4], [-20, 6, -4.8, 5, 4], [-11, -40, 1.3, 5, 4],
    [46, -428, 103, 8, 8]
];

function elevation(x, z) {
    const d = hypot(x, z);
    const east = x + 14*sin(z*.027) + 9*cos(z*.012);
    const folds = 8*sin(x*.052 + z*.043)*cos(z*.031) + 3*sin(x*.106 - z*.083)
        + 1.35*sin(x*.177 + z*.217) + .54*sin(x*.7 - z*.26);

    // Overlapping ridges feed the saddle behind the temple. The asymmetric mountain
    // skyline leaves room for dawn haze in the west, as seen from the upper path.
    let y = -23 + folds
        + 39*bell((east+48)/102, (z+180+.5*x)/63)
        + 29*bell((east+14)/80, (z+79-.2*x)/21)
        + 48*bell((east-99)/67, (z+194-.62*x)/175)
        + 44*bell((east-70)/75, (z+310)/120)
        + 85*bell((east-25)/273, (z+477-.18*x)/138)
        + 28*bell((x-46)/57, (z+428)/56)
        + 38*bell((east+167)/80, (z+378+.35*x)/144)
        + 67*bell((x+127)/66, (z-80-.27*x)/119)
        + 64*bell((x-89)/74, (z-118)/122)
        + 76*bell((x+23)/190, (z-229)/94);
    y = lerp(y, 45 + 21*sin(.016*x)*cos(.019*z) + 23*sin(.023*z+.009*x)
        + .7*folds + 20*cos(.008*x), ease(285, 520, d)*(1-bell(x/292,(z+412)/165)));
    y -= 14*bell((x+43)/93,(z+108)/58);
    y = min(y, 100 + 3*bell((x-46)/14, (z+428)/18));

    if (z > -72 && z < 199 && abs(x)<128) {
        const edge = ease(35, 92, abs(x)) + ease(123, 192, z) + 1-ease(-72, -32, z);
        const hill = .3*folds - 5 - .11*max(0,-x)
            + 17*bell((x-26)/23,(z-15)/67)
            + 12*bell((x-34)/15,(z+23)/68)
            + 35*bell((x+1)/39,(z-100)/52)
            + 14*bell((x+8)/69, (z-149)/48);
        y = lerp(hill, y, min(1, edge));
        const blend = max(ease(1.65, 9, nearRoad(x,z)), 1-ease(6,12,z), ease(90, 109,z));
        y = lerp(riser*stepAt(z) - .32, y, blend);
        y = lerp(29.75, y, max(ease(5.5, 11, abs(x)), ease(3.6,10,abs(z-92))));
        if(z>91) {
            const slope=29.82 - 10*ease(zBell+5,zBell+25,z) + (.033*x*x+folds*.15)*ease(3.7,13,abs(x));
            y=lerp(y,slope,ease(91,96,z)*(1-ease(12,24,abs(x)))*(1-ease(142,176,z)));
        }
        const aperture = ease(44,69,z)*(1-ease(84,89,z))*(1-ease(.46,.86,abs(x)/(abs(92-z)+.001)));
        y=lerp(y,min(y,29.9-.362*(88-z)),aperture);
    }
    // A terrace inside its footprint takes precedence over every neighbouring
    // slope. Blend the remaining aprons by distance where the village is dense.
    let sum=y, weight=1;
    for (const [cx, cz, base, rx, rz] of sites) {
        const margin = max(abs(x-cx)-rx, abs(z-cz)-rz);
        if (margin>=8) continue;
        const t=ease(.25,8,margin);
        const influence=(1-t)/max(.00001,t);
        sum+=influence*base;
        weight+=influence;
    }
    y=sum/weight;
    y=lerp(y,-.21,max(0,1-ease(1,5,hypot(x+14.5,z-14.2))));
    if(z>12 && z<88 && nearRoad(x,z)<2.36) y=min(y,stepAt(z)*riser-.23);
    return y;
}

function axis(points) {
    const result = [points[0][0]];
    for (const [end, count] of points.slice(1)) {
        const start = result.at(-1);
        for (let i=1; i<=count; i++) result.push(lerp(start,end,i/count));
    }
    return result;
}

function interval(samples, x) {
    let a=0, b=samples.length-1;
    while (b-a>1) {
        const k=(a+b)>>1;
        if (samples[k]>x) b=k;
        else a=k;
    }
    return a;
}

function mountain(w) {
    const xs = axis([[-1900],[-1140,11],[-510,36],[-135,48],[-43,24],[-12,24],[12,40],[37,20],[135,24],[510,48],[1140,36],[1900,11]]);
    const zs = axis([[-1900],[-1140,11],[-530,36],[-340,34],[-114,36],[-48,20],[10,44],[119,135],[174,15],[510,40],[1140,36],[1900,11]]);
    const cols=xs.length, rows=zs.length;
    const heights = new Float32Array(cols*rows);
    // Sample the same two triangles that the GPU sees, including the coarser outer rings.
    function soil(x,z) {
        const i=interval(xs,x), j=interval(zs,z), n=i+j*cols;
        const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(z-zs[j])/(zs[j+1]-zs[j]);
        if (u+v<1) return heights[n]*(1-u-v)+heights[n+1]*u+heights[n+cols]*v;
        return heights[n+cols+1]*(u+v-1)+heights[n+1]*(1-v)+heights[n+cols]*(1-u);
    }
    const tile = w.mat('moss', 0xffffff);
    tile.vertexColors = true;
    tile.roughnessMap=null;
    tile.normalScale.setScalar(.42);
    tile.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 hill; varying vec3 slope;\n'+shader.vertexShader
            .replace('#include <begin_vertex>',`
                #include <begin_vertex>
                hill = position;
                slope = normal;
            `);
        shader.fragmentShader = 'varying vec3 hill; varying vec3 slope;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
                vec3 p = hill * .47;
                vec3 blend = pow(abs(slope),vec3(3.0));
                blend /= max(dot(blend,vec3(1.)),.01);
                vec3 moss = texture2D(map,p.yz).rgb*blend.x + texture2D(map,p.xz).rgb*blend.y + texture2D(map,p.xy).rgb*blend.z;
                float bark = texture2D(map,p.xz*vec2(.25,.22)).g;
                vec3 leafLitter = mix(vec3(.68,.62,.57),vec3(.91,.83,.82),smoothstep(.25,.91,bark));
                float damp = smoothstep(.42,.85,bark+.22*blend.y);
                diffuseColor.rgb *= mix(leafLitter*.65,moss,damp);
            `);
    };
    const moss = new T.Color(0x536057), spring = new T.Color(0x857560);
    const sugi = new T.Color(0x303e42), shadow = new T.Color(0x475052);
    const color = new T.Color();
    for(let j=0; j<rows; j++) for (let i=0; i<cols; i++) heights[j*cols+i]=elevation(xs[i],zs[j]);
    const chunks = [];
    // Separate the mountain from the close approach for frustum culling.
    for (let q=0; q<rows-1; q+=68) for (let p=0; p<cols-1; p+=68) {
        const dx=min(cols-1-p,68), dz=min(rows-1-q,68);
        const geo = new T.PlaneGeometry(1, 1, dx, dz);
        const {position, uv} = geo.attributes;
        const colors = new T.BufferAttribute(new Float32Array(position.count * 3),3);
        geo.setAttribute('color',colors);
        for (let j=0,k=0; j<=dz; j++) for (let i=0; i<=dx; i++,k++) {
            const x=xs[p+i], z=zs[q+j], y=heights[p+i+(q+j)*cols];
            position.setXYZ(k,x,y,z);
            uv.setXY(k,x*.28,z*.28);
            const f=.5+.27*cos(x*.63+z*.831)+.14*sin(x*1.25-z*.23)+.09*cos(x*.2);
            const near=1-ease(30,72,hypot(x,(z-30)*.52));
            color.copy(sugi).lerp(shadow,f).lerp(moss,near).lerp(spring, near*ease(.51,.92,f));
            color.multiplyScalar((.72 + f*.5) * (1-.45*bell(x/13, z/10)));
            colors.setXYZ(k,color.r,color.g,color.b);
        }
        const normal=geo.attributes.normal;
        for (let j=0,k=0; j<=dz; j++) for (let i=0; i<=dx; i++,k++) {
            const a=p+i,b=q+j;
            const l=max(0,a-1),r=min(cols-1,a+1),f=max(0,b-1),g=min(rows-1,b+1);
            const x=(heights[l+b*cols]-heights[r+b*cols])/(xs[r]-xs[l]);
            const z=(heights[a+f*cols]-heights[a+g*cols])/(zs[g]-zs[f]);
            const s=1/hypot(x,1,z);
            normal.setXYZ(k,x*s,s,z*s);
        }
        chunks.push({geo,x0:p,z0:q});
        w.mesh(geo,tile,false,true);
    }
    // Bake soft contact darkness underneath colonies even outside the shadow frustum.
    function shade(trees) {
        for(const {geo,x0,z0} of chunks) {
            const {position,color} = geo.attributes;
            geo.computeBoundingBox();
            const {min:a,max:b} = geo.boundingBox;
            const stride=geo.parameters.widthSegments+1;
            for (const [x,z,r] of trees) {
                if(x+r<a.x || x-r>b.x || z+r<a.z || z-r>b.z) continue;
                for(let j=max(z0,interval(zs,z-r)); j<rows && zs[j]<=min(b.z+.001,z+r); j++)
                    for (let i=max(x0,interval(xs,x-r)); i<cols && xs[i]<=min(b.x+.001,x+r); i++) {
                        const k=(j-z0)*stride+i-x0;
                        if(k>=position.count) continue;
                        const dark = .42+.58*ease(0,r,hypot(xs[i]-x,zs[j]-z));
                        color.setXYZ(k,color.getX(k)*dark,color.getY(k)*dark,color.getZ(k)*dark);
                    }
            }
        }
    }
    return {soil,shade};
}

// Curved irimoya roofs. The sweep changes from a gable to a hipped skirt at the
// springing line. Adjacent patches use identical samples along the rising hips.
function carpentry(w) {
    const wood=w.mat('wood',0x99664a,1,3), dark=w.mat('wood',0x674332,1,3);
    const copper=w.mat('wood',0x95724b), wall=w.mat('plaster',0xe3dbcc,3,2);
    const ledge=w.mat('stone',0x9a9589,5,.8), paper=w.mat('paper',0xc4b597);
    const iron=w.mat('tile',0x3d4b59);
    const tiles=w.mat('tile',0x364e6b);
    tiles.onBeforeCompile = shader => {
        shader.uniforms.soffit={value:wood.map};
        shader.fragmentShader='uniform sampler2D soffit;\n'+shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            float course = vMapUv.y * 6.9;
            float aa = max(fwidth(course),.008);
            float band = smoothstep(.045-aa,.045+aa,abs(fract(course)-.5));
            diffuseColor.rgb *= mix(1.,.48+.52*band+.13*(fract(course)-.5),1.-smoothstep(.12,.6,aa));
            vec3 soffitNormal = cross(dFdx(vViewPosition),dFdy(vViewPosition));
            vec3 boards=texture2D(soffit,vMapUv*vec2(.93,2.2)).rgb;
            if(dot(soffitNormal,viewMatrix[1].xyz)<0.) diffuseColor.rgb=boards*vec3(.134,.062,.033);
        `);
    };
    const {box,beam,block}=w;
    const verts=[],uvs=[],indices=[];
    tiles.side=T.DoubleSide;
    function patch(nx,nz,sample) {
        const start=verts.length/3;
        for(let j=0; j<=nz; j++) for(let i=0; i<=nx; i++) {
            const [x,y,z,u,v]=sample(i/nx, j/nz);
            verts.push(x,y,z); uvs.push(u,v);
            if(i && j) {
                const n=start+j*(nx+1)+i;
                indices.push(n-nx-2,n-1,n-nx-1, n-1,n,n-nx-1);
            }
        }
    }
    function roof(x,y,z,a,b,h,quality=1) {
        const k=min(1,a*.13), split=.565, gable=.595;
        const upper=quality===2 ? 9 : 4, lower=quality===2 ? 7 : 3;
        const relief=quality===0 ? 0 : .048*k;
        const width=u=>a*(gable+(1-gable)*max(0,(u-split)/(1-split)));
        const top=(u,lateral)=>y+h*(1-u)**1.65 + k*(.095 + .62*u)*Math.pow(abs(lateral),5);
        const pitch = (s,count)=>relief*(.64*cos(s*count*2*PI) + .19*cos(s*count*4*PI));
        const rows=Math.round(a/.238), cols=Math.round(b/.235);
        const nx=quality===0 ? 14 : rows*8, nz=quality===0 ? 10 : cols*8;
        const face=(side,f,t)=>{
            const u=t<.5 ? t*split*2 : split+(t-.5)*(1-split)*2;
            const xx=width(u)*f;
            return [x+xx,top(u,xx/a)+pitch(xx/a,rows),z+side*b*u,xx*.48,u*b*.62];
        };
        const edge=(side,f,t)=>{
            const u=split+t*(1-split), zz=f*b*u;
            return [x+side*width(u),top(u,width(u)/a)-k*.3*(1-f*f)*t + pitch(zz/b,cols),
                z+zz,zz*.48,width(u)*.51];
        };
        for(const s of [-1,1]) {
            patch(nx,upper,(u,t)=>face(s,u*2-1,t*.5));
            patch(nx,lower,(u,t)=>face(s,u*2-1,.5+t*.5));
            patch(nz,lower,(u,t)=>edge(s,u*2-1,t));
            for(const s2 of [-1,1]) {
                for(let j=0;j<lower;j++) {
                    const ridge=t=>{
                        const [px,py,pz]=face(s,s2,.5+.5*t);
                        return [px,py+.085*k,pz];
                    };
                    beam(iron,ridge(j/lower),ridge((j+1)/lower),.145*k,.145*k,8);
                }
                for(let j=0;j<upper;j++) {
                    const tip=t=>{
                        const [px,py,pz]=face(s,s2,.5*t);
                        return [px,py-.07*k,pz];
                    };
                    beam(dark,tip(j/upper),tip((j+1)/upper),.155*k,.155*k,6);
                }
            }
            // Layered fascia follows every upswept corner. Extruded clay ends cap the rafters.
            for (const sample of [face,edge]) {
                const n=quality===0 ? 6 : 16;
                for(let j=0; j<n; j++) {
                    const from=sample(s,j*2/n-1,1), to=sample(s,(j+1)*2/n-1,1);
                    const rim=(m,drop,r)=>beam(m,[from[0],from[1]-drop*k,from[2]],[to[0],to[1]-drop*k,to[2]],r*k,r*k,6);
                    rim(dark,.21,.145);
                    rim(iron,.048,.087);
                }
                if (quality===2) {
                    const nTiles = sample===face ? rows : cols;
                    for(let j=-nTiles; j<=nTiles; j++) {
                        const point=t=>sample(s,j/nTiles,t).slice(0,3);
                        const cap=point(1);
                        cap[sample===face ? 2 : 0]+=s*.065;
                        beam(iron,point(.987),cap,.075,.077,9);
                        const foot=point(.98), root=point(.64);
                        foot[1]-=.28;
                        root[1]-=.38;
                        beam(wood,foot,root,.096,.1,4);
                    }
                }
            }
            const gableX=x+s*a*(gable-.056);
            const gableY=top(split,gable)-.09*k;
            const n=quality===0 ? 4 : 12;
            for(let j=0; j<n; j++) {
                const zz=split*b*(1-j/n);
                const bottom=top(split*(1-j/n),gable)-.22*k;
                const rise=top(split*(1-(j+1)/n),gable)-.22*k-bottom;
                box(wall,gableX,bottom+rise*.5,z,.18*k,rise+.012,2*max(.025,zz-b*split/n));
            }
            box(dark,gableX,gableY-.18*k,z,.34*k,.39*k,2*b*split);
            box(wood,gableX+s*.135*k,(y+h+gableY)/2-.14*k,z,.2*k,y+h-gableY,.22*k);
            const capX=x+s*a*gable;
            box(iron,capX,y+h+.16*k,z,.22*k,.64*k,.63*k,0,0,-s*.22);
            if(quality===2) {
                for (const t of [-1,1]) beam(wood,[gableX+s*.16,gableY,z+t*.58*b*split],
                    [gableX+s*.16,y+h-.29,z],.088,.088,5);
                beam(copper,[capX,y+h+.167,z],[capX+s*.152,y+h+.167,z],.18,.16,12);
            }
        }
        box(iron,x,y+h+.083*k,z,2*a*gable,.29*k,.58*k);
        beam(iron,[x-a*gable-.23*k,y+h+.262*k,z],[x+a*gable+.23*k,y+h+.262*k,z],.17*k,.17*k,9);
        for(let i=0;i<8;i++) {
            const u=i/8;
            const r=width((i+1)/8);
            block(x,z,r*2+.08,b*(i+1)*.25,y-.32*k,top(u,r/a)+(.15+(i===0?.46:0))*k);
        }
    }
    function hall(x,base,z,s=1) {
        const place=(mat,dx,y,dz,a,h,b)=>box(mat,x+dx*s,base+y*s,z+dz*s,a*s,h*s,b*s);
        place(ledge,0,.36,0,14.5,.91,12.5);
        place(dark,0,.88,0,14.8,.23,12.8);
        for(let j=-19;j<=19;j++) place(wood,0,1.063,j*.323,14.64,.13,.317);
        place(wall,0,3.18,0,11.6,4.12,8.9);
        place(dark,0,5.77,0,13.18,1.26,10.6);
        block(x,z,11.76*s,9.13*s,base-1,base+7*s);
        for(const sign of [-1,1]) {
            for (let j=-3;j<=3;j++) {
                const px=2.13*j, pz=5.43*sign;
                for(const u of (sign===1 && j===0 ? [-1.04,1.04] : [px])) {
                    place(wood,u,3.13,pz,.346,4.07,.346);
                    block(x+u*s,z+pz*s,.38*s,.38*s,base,base+5.5*s);
                    place(iron,u,1.34,pz,.39,.27,.39);
                }
                for(let j=0;j<3;j++) {
                    place(dark,px,5.02+j*.39,pz+sign*j*.25,.6,.22,.65);
                    place(wood,px,5.22+j*.39,pz+sign*j*.25,.83+j*.42,.2,.44);
                    place(wood,px,5.24+j*.39,pz+sign*(j+.78)*.22,.23,.22,1.22+j*.22);
                }
                if(abs(j)<3) {
                    const door=sign===1 && j===0;
                    place(dark,px,2.84,4.488*sign,2.11,3.43,.15);
                    place(door ? wood : paper,px,3,4.581*sign,1.93,2.45,.064);
                    for(let k=-4;k<=4;k++) place(wood,px+k*.21,3,4.63*sign,door?.13:.04,2.6,.061);
                    for(const y of [1.83,2.24,3,3.77,4.21]) place(wood,px,y,4.64*sign,1.98,.063,.07);
                    if(door) for(const a of [-1,1]) place(copper,a*.22,2.36,4.68*sign,.08,.29,.12);
                }
            }
            for(let j=-2;j<=2;j++) {
                place(wood,6.39*sign,3.14,j*1.91,.358,4.22,.356);
                block(x+6.39*sign*s,z+j*1.91*s,.38*s,.38*s,base,base+5.5*s);
                place(dark,6.39*sign,5.22,j*1.91,1.14,.53,.82);
                place(wood,6.52*sign,5.65,j*1.91,1.86,.26,1.32);
                place(wood,5.83*sign,3.14,j*1.91,.21,4.2,.245);
            }
            for (const [y,a,b] of [[1.5,.1,.14],[1.95,.116,.153],[4.83,.27,.38],[6.05,.47,.29],[6.34,.18,.16]]) {
                const low=y<3;
                if(!low || sign<0) place(wood,0,y,sign*(low?6.1:5.46),low?14.22:13.55,b,a);
                else for(const side of [-1,1]) place(wood,4.6*side,y,6.1,4.94,b,a);
                place(wood,sign*(low?7.1:6.39),y,0,a,b,low?12.26:11.31);
            }
            for(let j=-4;j<=4;j++) {
                place(wood,7.1*sign,1.58,j*1.52,.16,1.12,.16);
                if(sign<0 || abs(j)>=2) place(wood,j*1.56,1.58,6.1*sign,.16,1.12,.16);
            }
            block(x+7.1*sign*s,z,.18*s,12.32*s,base+1.14*s,base+2.1*s);
            block(x+4.6*sign*s,z+6.1*s,5*s,.18*s,base+1.14*s,base+2.1*s);
            if (sign<0) block(x,z-6.1*s,14.41*s,.18*s,base+1.14*s,base+2.1*s);
            for(let j=0;j<5;j++) place(dark,0,6.43+.112*j,sign*(5.78+j*.475),14.28+j*1.13,.19,.212);
        }
        for(let i=0;i<6;i++) place(ledge,0,(6-i)*.094,6.55+.346*i,4.3,(6-i)*.188,.355);
        // The projecting worship porch has its own lower tiled roof and brackets.
        const zFront=z+s*7.82;
        for(const side of [-1,1]) {
            place(ledge,side*2.65,.325,7.82,.69,.66,.69);
            place(wood,side*2.65,2.06,7.82,.31,3.09,.31);
            place(dark,side*2.65,3.41,7.82,.62,.21,.64);
            place(wood,side*2.65,3.6,7.82,1.32,.18,.31);
            place(wood,side*2.65,3.62,6.53,.34,.24,3.84);
            block(x+side*2.65*s,zFront,.48*s,.48*s,base,base+3.77*s);
        }
        place(dark,0,3.72,7.82,6.16,.19,.42);
        roof(x,base+3.81*s,z+6.68*s,3.85*s,2.23*s,1.46*s,1);
        roof(x,base+6.97*s,z,10.25*s,8.25*s,5.18*s,s===1?2:1);
    }
    function house(x,y,z,s) {
        box(ledge,x,y+.11,z,8*s,.6,5.7*s);
        box(wall,x,y+1.96*s+.4,z,7.64*s,3.93*s,5.41*s);
        for(const side of [-1,1]) {
            for(let j=-3;j<=3;j++) box(dark,x+j*1.26*s,y+2*s+.39,z+side*2.74*s,.134*s,4*s,.16*s);
            for(const dy of [.47,2.81,3.91]) box(wood,x,y+.4+dy*s,z+side*2.74*s,7.82*s,.17*s,.18*s);
            box(dark,x,y+1.73*s+.4,z+side*2.75*s,2.32*s,2.55*s,.19*s);
            box(wood,x+side*3.82*s,y+2*s+.39,z,.16*s,4*s,.16*s);
        }
        roof(x,y+3.75*s+.4,z,4.84*s,3.74*s,2.37*s,0);
        block(x,z,7.95*s,5.83*s,y-1,y+4.3*s+.4);
    }
    hall(-3,0,0);
    hall(-22,2.1,-25,.693);
    for(let i=2;i<sites.length-1;i++) {
        const [x,z,y]=sites[i];
        house(x,y,z,.92);
    }
    // A compact two-storey sanctuary crowns the distant ridge.
    box(ledge,46,103.32,-428,10.1,.74,8.7);
    for (const [level,y,k] of [[0,103.69,1],[1,108.01,.72]]) {
        box(wall,46,y+1.53*k,-428,8.1*k,3.06*k,6.25*k);
        for (const side of [-1,1]) {
            for(let i=-2;i<=2;i++) {
                box(wood,46+2.06*i*k,y+1.58*k,-428+side*3.2*k,.21*k,3.16*k,.26*k);
                box(wood,46+4.1*side*k,y+1.58*k,-428+1.6*i*k,.24*k,3.16*k,.28*k);
            }
            box(dark,46,y+2.83*k,-428+side*3.23*k,9.43*k,.4*k,.52*k);
            box(wood,46,y+1.18*k,-428+side*3.16*k,8.57*k,.16*k,.26*k);
        }
        roof(46,y+3.09*k,-428,6.44*k,5.24*k,(level?2.96:1.99)*k,1);
    }
    block(46,-428,10.12,8.76,102,110.46);
    beam(iron,[46,112.49,-428],[46,114.2,-428],.133,.049,9);
    for(let j=0;j<4;j++) beam(copper,[46,112.78+j*.32,-428],[46,112.97+j*.32,-428],.314-j*.05,.17-j*.03,8);
    // Sanmon astride the trail with a paired bracket stack at each pillar.
    const gx=pathX(22), gy=riser*stepAt(22);
    for (const s of [-1,1]) {
        for (const t of [-1,1]) {
            const x=gx+s*1.8, z=22+t*.86;
            box(ledge,x,gy-.3,z,.75,1.69,.75);
            box(wood,x,gy+2.26,z,.403,3.78,.403);
            box(dark,x,gy+3.71,z,.69,.37,.62);
            box(wood,x,gy+3.99,z,1.12,.29,.79);
            block(x,z,.56,.56,gy-.95,gy+4.5);
        }
        box(dark,gx,gy+3.47,22+s*.86,5.36,.44,.33);
        box(wood,gx,gy+4.13,22+s*.86,5.83,.31,.53);
        box(wood,gx+1.8*s,gy+3.92,22,.46,.58,3.58);
    }
    block(gx,22,5.84,2.24,gy+3.24,gy+4.32);
    roof(gx,gy+4.31,22,3.46,2.31,1.58,1);
    // A bell tower stands just past the viewing deck on the other side of the ridge.
    const bronze=w.mat('tile',0x6e715b);
    box(ledge,0,29.88,zBell,5.83,.61,5.1);
    box(ledge,0,29.81,zBell-2.88,3,.47,.68);
    box(dark,0,30.19,zBell,5.63,.06,4.96);
    for(const s of [-1,1]) {
        for(const t of [-1,1]) {
            const x=2.07*s,z=zBell+1.82*t;
            box(ledge,x,30.295,z,.78,.347,.78);
            box(iron,x,30.482,z,.52,.075,.52);
            box(wood,x,32.105,z,.36,3.58,.36);
            box(wood,x,33.72,z,.71,.3,.69);
            box(wood,x,33.96,z,.32,.29,1.52);
            beam(wood,[x,32.56,z],[x*.51,33.38,z],.089,.089,5);
            block(x,z,.45,.45,30.11,34.03);
        }
        box(dark,0,33.43,zBell+1.82*s,5.39,.37,.36);
        box(wood,0,33.96,zBell+1.82*s,5.75,.25,.4);
        box(wood,2.07*s,33.5,zBell,.36,.44,4.21);
        box(dark,2.07*s,33.9,zBell,.35,.45,4.84);
        beam(copper,[.37*s,33.54,zBell],[.23*s,32.97,zBell],.018);
    }
    box(wood,0,33.65,zBell,.92,.52,4.14);
    const bellMetal=(lo,hi,r,b)=>beam(bronze,[0,lo,zBell],[0,hi,zBell],r,b,24);
    bellMetal(31.24,32.65,.76,.68);
    bellMetal(32.65,32.96,.68,.36);
    for (const h of [31.23,31.33,31.82,32.38,32.62]) bellMetal(h,h+.062,.79-(h-31.22)*.058,.78-(h-31.22)*.058);
    for(let i=0;i<12;i++) {
        const u=i*PI/6;
        beam(bronze,[.758*sin(u),31.34,zBell+.758*cos(u)],[.672*sin(u),32.61,zBell+.672*cos(u)],.034,.034,5);
        const v=u+PI/12;
        for (const y of [32.163,32.278,32.436])
            beam(copper,[.68*sin(v),y,zBell+.68*cos(v)],[.722*sin(v),y,zBell+.722*cos(v)],.047,.032,6);
    }
    beam(bronze,[0,31.74,zBell-.72],[0,31.74,zBell-.82],.19,.173,18);
    beam(copper,[0,31.74,zBell-.82],[0,31.74,zBell-.84],.086,.086,14);
    beam(wood,[.86,31.74,zBell],[1.88,31.74,zBell],.12,.1,12);
    for(const x of [1.06,1.68]) beam(copper,[x,31.77,zBell],[x,33.64,zBell],.017);
    box(dark,1.31,33.77,zBell,.38,.34,4.38);
    block(0,zBell,1.56,1.56,31.19,33.14);
    block(0,zBell,5.75,4.84,33.24,34.19);
    roof(0,34.18,zBell,3.86,3.22,2.02,1);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    w.mesh(geometry,tiles);
}

// Hand-set flagstones with worn arrises. The wind leaves little banks of petals
// against the next riser, while the middle of each step stays relatively clear.
function paving(w) {
    const verts=[],uvs=[],indices=[],colors=[];
    const petals=[],tints=[];
    const {rng}=w;
    const base=new T.Color(), patina=new T.Color(0x788047), color=new T.Color();
    const petalColor=new T.Color(0xffdbdc);
    function slab(x,y,z,width,stone,side) {
        base.copy(stone.color);
        const a=width/2,b=tread*.5-.004,c=.014+rng()*.02;
        const corners=[[-a+c,-b],[-a,-b+c],[-a,b-c],[-a+c,b],[a-c,b],[a,b-c],[a,-b+c],[a-c,-b]];
        const start=verts.length/3;
        for(const dy of [-.32,-.064,-.021,0]) {
            for(let i=0; i<8; i++) {
                let [dx,dz]=corners[i];
                const k=dy===0 ? (.012+rng()*.012) : 0;
                dx-=Math.sign(dx)*k;
                dz-=Math.sign(dz)*k;
                const n=verts.length/3;
                verts.push(x+dx,y+dy,z+dz);
                uvs.push((x+dx)*.78,(z+dz+dy*.92)*.78);
                const damp=(dx*side>0?.77:.09)+(dz>0?.15:0);
                color.copy(base).lerp(patina, min(1,rng()*damp*1.52));
                color.multiplyScalar(dy<-.1?.32:.83+rng()*.22);
                colors.push(color.r,color.g,color.b);
                if(dy>-.32) {
                    const next=n+(i===7?-7:1);
                    indices.push(n-8,next-8,n, n,next-8,next);
                }
            }
        }
        const top=start+24;
        for(let i=1; i<7; i++) indices.push(top,top+i,top+i+1);
        const count=floor(4+rng()*14);
        for(let i=0;i<count;i++) {
            const px=x+side*(a-.054-(width-.11)*rng()**2);
            const pz=z+b-.048-(tread-.1)*rng()**2;
            const theta=rng()*2*PI, length=.013+.009*rng();
            const l=length*cos(theta), r=length*sin(theta);
            color.copy(petalColor).multiplyScalar(.65+rng()*.46);
            for(const [u,v] of [[0,-1],[-.44,.27],[-.3,.92],[.3,.92],[.44,.27]]) {
                petals.push(px+l*u-r*v,y+.004+rng()*.003,pz+r*u+l*v);
                tints.push(color.r,color.g,color.b);
            }
        }
    }
    function finish() {
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const rock=w.mat('stone',0xffffff);
        rock.vertexColors=true;
        w.mesh(geo,rock);
        const scatter=new T.BufferGeometry(), order=[];
        scatter.setAttribute('position',new T.Float32BufferAttribute(petals,3));
        scatter.setAttribute('color',new T.Float32BufferAttribute(tints,3));
        for(let i=0;i<petals.length/3;i+=5) order.push(i,i+1,i+2, i,i+2,i+3, i,i+3,i+4);
        scatter.setIndex(order);
        scatter.computeVertexNormals();
        w.mesh(scatter,new T.MeshLambertMaterial({vertexColors:true}),false,true);
    }
    return {slab,finish};
}

function approach(w,soil) {
    const {box,block,rng,lantern}=w;
    const stones = [0x91877b,0xa59e94,0xa59b8c,0x9e9991].map(c=>w.mat('stone',c,1.54,.78));
    const rock=w.mat('stone',0x73746a);
    const moss=w.mat('moss',0x57614f);
    const wood=w.mat('wood',0x724630,1,3), board=w.mat('wood',0x795a42,.4,5);
    const iron=w.mat('tile',0x364446);
    const randomStone=()=>stones[floor(rng()*stones.length)];
    const pavers=paving(w);
    // Split joints deliberately differ on successive treads. Each is inset against
    // the riser, so the landing remains closed even on the tightest bends.
    for(let i=0;i<160;i++) {
        const z=12+tread*(i+.5), x=pathX(z), y=(i+1)*riser;
        const joint=(rng()-.5)*1.18;
        box(rock,x,y-.578,z,3.05,.926,tread+.01);
        for(const side of [-1,1]) {
            const b=1.43+rng()*.027;
            pavers.slab(x+(joint+side*b)/2,y-rng()*.012,z,b-side*joint-.009,randomStone(),side);
            box(rng()<.4?moss:rock,x+side*1.522,y-.32,z,.182,.54,tread-.009);
            if(i%24===12 && z<66) {
                const u=x+side*1.971;
                box(rock,u,y-.46,z,.91,1.19,.85);
                lantern(u,y+.126,z,.94+rng()*.16);
            }
        }
    }
    pavers.finish();
    for(let j=0;j<8;j++) {
        for(let i=-1;i<=1;i++)
            box(randomStone(),-3+i*1.18,-.184,8.53+j*.477,1.166,.409,.47);
    }
    for (const x of [-6.75,.75]) lantern(x,soil(x,8.33),8.33,1.27);
    for(let i=0;i<43;i++) {
        const z=96.31+i*.535, offset=sin(i*.199)*.53;
        box(randomStone(),offset,29.768,z,1.88+rng()*.23,.28,.519,0,(rng()-.5)*.018);
        if(i===11 || i===31) for(const sign of [-1,1])
            lantern(offset+1.95*sign,29.82,z,1);
    }
    // The deck is approached from both the stairway and the uphill wood.
    for(let i=-15; i<=15; i++) box(board,i*.33,29.91,92,.323,.18,8);
    for(let i=-3;i<=3;i++) box(wood,i*1.6,29.526,92,.32,.57,8.08);
    for(const side of [-1,1]) {
        for(let i=0;i<6;i++) {
            const pillar=(x,z)=>{
                box(wood,x,30.31,z,.178,1.53,.178);
                box(iron,x,31.093,z,.19,.072,.193);
            };
            pillar(side*5,88.16+i*1.54);
            if(i>0) continue;
            for (const z of [88.16,95.86]) {
                const opening = 2.37;
                const mid=(opening+5)*.5;
                for (const x of [opening,mid]) pillar(x*side,z);
                for (const y of [30.37,30.953]) box(wood,mid*side,y,z,5.16-opening,.135,.14);
                block(mid*side,z,5.2-opening,.16,29.5,31.09);
            }
            for (const y of [30.37,30.953]) box(wood,5*side,y,92,.139,.135,7.75);
            block(side*5,92,.16,7.86,29.5,31.09);
        }
    }
    return (x,z)=>{
        if(abs(x)<5.11 && abs(z-92)<=4) return 30;
        if(abs(x)<2.91 && abs(z-zBell)<2.55) return 30.22;
        if(abs(x)<1.5 && z>96 && z<zBell-2.55) return z<zBell-3?29.908:30.045;
        if(z>=12 && z<88 && nearRoad(x,z)<1.6) return riser*Math.ceil(stepAt(z));
        for (const [cx,cz,base,k] of [[-3,0,0,1],[-22,-25,2.1,.693]]) {
            if(abs(x-cx)<7.35*k && abs(z-cz)<=6.39*k) return base+1.13*k;
            if(abs(x-cx)<2.17*k && z>cz+6.39*k && z<cz+8.46*k)
                return base + riser*k*Math.ceil((8.46-(z-cz)/k)/.346);
        }
        return soil(x,z);
    };
}

function undergrowth(w,soil) {
    const {rng}=w;
    const stones = new T.IcosahedronGeometry(1,2);
    const p=stones.attributes.position;
    for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const s=.87+.09*sin(x*4+y*2+z*3)+.056*cos(z*7+x*3-y*4);
        p.setXYZ(i,x*s,y*s,z*s);
    }
    // Keep the smooth vertex normals across the duplicated UV seam.
    const patches=new T.InstancedMesh(stones,w.mat('moss',0x797768),548+480);
    const {geo,material}=fern(w);
    const fans=new T.InstancedMesh(geo,material,548*9+480*6);
    const obj = new T.Object3D(), color=new T.Color();
    let n=0;
    for(let i=0;i<patches.count;i++) {
        const sign=rng()>.5?1:-1;
        let z=14+73*rng();
        let x=pathX(z) + sign*(1.96+7*rng()**1.48);
        if(i<95) {
            z=96.7+21.8*rng();
            x=sin((z-96.31)*.37)*.53+sign*(1.66+6*rng()**1.49);
        }
        if(i>=95&&i<163) {
            z=8.91+7.2*rng();
            x=-3+sign*(2.53+6.35*rng());
        }
        const outer=i>=548;
        if (outer) {
            z=14+71*rng();
            x=pathX(z)+sign*(6.1+14.4*rng());
            if (i>966) {
                z=-9+rng()*19;
                x=-3+sign*(8+6.8*rng());
            }
        }
        const r=.12+rng()**1.3*(outer?.47:.65);
        obj.position.set(x,soil(x,z)-r*.27,z);
        obj.rotation.set(.7*rng(),PI*rng(),.4*rng());
        obj.scale.set(r,r*(.5+.78*rng()),r*1.24);
        obj.updateMatrix();
        patches.setMatrixAt(i,obj.matrix);
        patches.setColorAt(i,color.setScalar(.58+.41*rng()));
        const phase=rng()*PI*2;
        for(let j=0;j<(outer?6:9);j++) {
            const a=phase+j*2.399, u=x+sin(a)*.89*r,v=z+cos(a)*.89*r;
            obj.position.set(u,soil(u,v)-.028,v);
            obj.rotation.set(-rng()*.52,a,.54*rng()-.27,'YXZ');
            const scale=.17+rng()*.56;
            obj.scale.set(scale,scale,scale);
            obj.updateMatrix();
            fans.setMatrixAt(n,obj.matrix);
            fans.setColorAt(n++, color.setScalar(.44+.46*rng()));
        }
    }
    patches.castShadow=patches.receiveShadow=fans.receiveShadow=true;
    staticPatches(w,patches,10);
    const first=w.scene.children.length;
    staticPatches(w,fans,10);
    forestFloor(w,soil);
    // In the summit panorama each grass blade, fallen petal and fern
    // leaflet is subpixel. Cull just this ground layer in 10 m patches.
    const details=w.scene.children.slice(first);
    for (const group of details) group.computeBoundingSphere();
    return (time,camera)=>{
        const range=33*camera.projectionMatrix.elements[5];
        for (const group of details)
            group.visible=group.boundingSphere.distanceToPoint(camera.position)<range;
    };
}

// Short sedges grow in colonies. Each blade has a darker base, folded tip and
// independent lean. A second layer of dry leaves and blossoms hugs the actual slope.
function forestFloor(w,soil) {
    const {rng}=w;
    const blades=[],colors=[],indices=[];
    for(let j=0;j<13;j++) {
        const a=j*2.4, x=sin(a), z=cos(a), spread=.06+rng()*.17;
        const h=.13+.19*rng(), width=.007+.013*rng(), k=blades.length/3;
        for(const [r,y,b,l] of [[.04,-.055,-1,.2],[.04,-.055,1,.27],[spread*.6,h*.72,-.78,.8],
            [spread*.6,h*.72,.92,.88],[spread*1.57,h*(.65+rng()*.57),0,1.3]]) {
            blades.push(r*x+b*z*width,y,r*z-b*x*width);
            colors.push(l,l,l*.92);
        }
        indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    const grass=new T.InstancedMesh(tuft,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),7800);
    const leaf=new T.BufferGeometry();
    leaf.setAttribute('position',new T.Float32BufferAttribute([0,0,-1,-.62,0,.22,-.3,0,.96,.29,0,1,.6,0,.26],3));
    leaf.setIndex([0,1,2,0,2,3,0,3,4]);
    leaf.computeVertexNormals();
    const litter=new T.InstancedMesh(leaf,new T.MeshLambertMaterial({side:T.DoubleSide}),46800);
    const obj=new T.Object3D(), shade=new T.Color();
    let g=0,l=0;
    for(let i=0;i<1300;i++) {
        const s=rng()>.5?1:-1;
        let z=15+69*rng(), x=pathX(z)+s*(2.7+18.3*rng());
        if (i<215) {
            z=96.9+29*rng();
            x=s*((z>118.4?4:2.65)+12*rng());
        } else if (i<404) {
            z=-11+22*rng();
            x=-3+s*(8.2+rng()*12);
        }
        const scale=.52+.87*rng(), faded=rng()>.78;
        for(let j=0;j<6;j++) {
            const u=x+rng()*1.6-.8,v=z+rng()*1.6-.8;
            obj.position.set(u,soil(u,v)-.01,v);
            obj.rotation.set(.36*rng()-.18,PI*2*rng(),.32*rng()-.16);
            obj.scale.setScalar((.4+.7*rng())*scale);
            obj.updateMatrix();
            grass.setMatrixAt(g,obj.matrix);
            grass.setColorAt(g++,shade.setHex(faded?0xa38d64:0x7d8c51).multiplyScalar(.45+rng()*.61));
        }
        const blush=rng()<.69;
        for(let j=0;j<36;j++) {
            const u=x+2.8*(rng()+rng()-1),v=z+2.8*(rng()+rng()-1);
            const y=soil(u,v), b=.026, a=rng()*2*PI;
            const petal=blush && rng()<.84;
            obj.position.set(u,y+.009,v);
            obj.rotation.set(0,a,0);
            obj.scale.setScalar(petal?.014+.012*rng():.027+.03*rng());
            obj.updateMatrix();
            // Shear each little polygon to match both slopes, even on steep banks.
            const dx=(soil(u+b,v)-soil(u-b,v))/(2*b),dz=(soil(u,v+b)-soil(u,v-b))/(2*b);
            const m=obj.matrix.elements;
            m[1]=m[0]*dx+m[2]*dz;
            m[9]=m[8]*dx+m[10]*dz;
            litter.setMatrixAt(l,obj.matrix);
            litter.setColorAt(l++,shade.setHex(petal?0xf9d6d7:0xae8058).multiplyScalar(.36+rng()*.7));
        }
    }
    grass.receiveShadow=litter.receiveShadow=true;
    staticPatches(w,grass,10);
    staticPatches(w,litter,10);
}

function forest(w,soil,shade) {
    // Keep the positions independent of random choices inside the branch generator.
    let seed=707;
    const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const roots=[];
    const palette=[0xffedeb,0xf8e0dc,0xe1c9c6,0xf7e9e0,0xe4c0c0,0xae999e,0xc7b4b4];
    const cedar=[0x364549,0x3b4d4e,0x2c3d3e,0x465a4f,0x3b5155];
    const pick=colors=>colors[floor(rand()*colors.length)];
    const rows=[];
    const plant=(x,z,h,pink,detail)=>{
        const y=soil(x,z);
        if(x>0 && x<15 && z>60 && z<78) {
            const d=92-z;
            h=min(h,max(4.25,31.58-y-d*(.039+.035*sin(x*2.3))));
            pink=true;
            if(x<11.8) detail=2;
        }
        if(z>7 && z<87) {
            const d=92-z;
            const spread=(pink?.53:.26)*h;
            const edge=max(-.171*d-x,x-.087*d)-spread;
            const window=1-ease(-.4,.66,edge);
            h=lerp(h,min(h,(31.58-d*.303-y)*.86),window);
            if(h<3.35) return;
        }
        roots.push([x,z,h*(pink?.39:.24)]);
        rows.push([pink?'sakura':'cedar',x,y-.12,z,h,pick(pink?palette:cedar),detail]);
    };

    // Older cherries arch over the lee side of the stone approach.
    for (const [x,z,h] of [
        [-7.1,93.5,7.2],[6.45,94,8.1],[4.53,102,9.7],[-4.56,105,8],[-7.36,84,7],
        [6.1,81,4.18],[-8.6,77,8.6],[9.6,73,7.7],[-10.4,71,8.7],[-9.4,62,8.2],
        [13.5,53,7.8],[-8.3,55,7.8],[-6.8,48,8.8],[-2.6,44,7.4],[7.95,42,8.6],
        [.65,37,8.7],[8.89,35.1,7.69],[7.21,29.3,8],[-4.4,29,9.1],
        [-6.6,19,8.74],[1.8,17.1,9],[-15.83,17.97,8.8],[5.45,13.2,7.8],
        [-18.6,3,10.5],[10.35,-6.63,8.2],[6.39,113,9.6],[-6.77,111,8.3],
        [12.41,59,7.81],[9.84,48,7.12],[19.2,40.1,9.1],[14.8,34.1,8.5]
    ]) plant(x,z,h,true,2);

    const candidates=[];
    function populate(x0,x1,z0,z1,spacing) {
        for(let j=z0; j<z1; j+=spacing) for(let i=x0; i<x1; i+=spacing) {
            const x=i+(.1+.8*rand())*spacing, z=j+(.1+.8*rand())*spacing;
            const d=92-z;
            const near=abs(x)<50 && z>-60 && z<134;
            if(near && spacing>5) continue;
            if(spacing>10 && abs(x)<min(209,70+max(0,d)*.314) && z>-520 && z<150) continue;
            if(spacing<=10 && spacing>5 && abs(x)>min(209,72+max(0,d)*.314)) continue;
            if(hypot(x,z)>655) continue;
            if(near && z>9 && z<104 && nearRoad(x,z)<(z>85?6.25:3.16)) continue;
            if(z>98 && z<zBell+5 && abs(x)<5.5) continue;
            if(z>6 && z<17 && abs(x+5)<11) continue;
            if(sites.some(([u,v,,a,b])=>abs(x-u)<a+1.14 && abs(z-v)<b+1.14)) continue;
            if(near && roots.some(([u,v])=>hypot(x-u,z-v)<3.9)) continue;
            const patch=.62*sin(.08*x+.04*z) + .45*cos(.123*x-.033*z) + .31*sin(.16*z+.14*x);
            const bank=1.95*bell((x-59)/61,(z+291)/107)+1.37*bell((x+20)/97,(z+366)/45)
                + .88*bell((x-25)/21,(z+20)/64) + .96*bell((x+32)/20,(z+46)/19);
            let pink = patch+bank+rand()*.62>.69;
            if(near && x>8 && z<88) pink=rand()<.88;
            if(z<-392 || (z<-65 && z>-188 && x<26)) pink=rand()<.07;
            const y=soil(x,z);
            let h=(pink?7.6:10.2)*(.84+.37*rand())*max(1,spacing*.128);
            if(!pink) h*=1-.25*ease(75,311,d);
            // The approach opens onto a narrow view of the ridge and temple.
            if(z>7 && z<92 && x>-.22*d-2.1 && x<.145*d+1.75) {
                const visible=31.58-d*.259-y;
                if (visible<4) continue;
                pink=true;
                h=min(visible, h);
            }
            if(z<-390 && abs(x-46)<52) h=min(h,107-y);
            const priority=near?min(hypot(x,z),nearRoad(x,z)+max(0,z-104)+max(0,7-z)):500;
            candidates.push([x,z,h,pink,priority]);
        }
    }
    populate(-50,50,-60,134,3.79);
    populate(-210,210,-520,150,5.34);
    populate(-650,650,-650,650,14.1);
    candidates.sort((a,b)=>a[4]-b[4]);
    candidates.forEach(([x,z,h,pink],i)=>plant(x,z,h,pink,i<145?1:0));
    // Mixed stands continue across the ridges flanking the approach.
    for (const sign of [-1,1]) {
        for(let z=-85;z<186;z+=7.6) for(let i=88;i<190;i+=7.6) {
            const x=sign*(i+rand()*5.8),u=z+rand()*6;
            if(abs(x)<75+max(0,92-u)*.31) continue;
            const pink=sin(x*.081+z*.031)+cos(z*.139)*.47+rand()>.95;
            plant(x,u,(pink?11:15)*(.79+.42*rand()),pink,0);
        }
    }
    for(const tree of rows) {
        const [,x,,z]=tree;
        if (hypot(x+13.11,z-12.42)<5.56) continue;
        w.tree(...tree);
    }
    shade(roots);
}

export function build(w) {
    const {soil,shade}=mountain(w);
    w.soil=soil;
    const ground=approach(w,soil);
    carpentry(w);
    const update=undergrowth(w,soil);
    forest(w,soil,shade);
    const vapor=[
        [-44,8,-52,140,22,.38],[-13,8,-107,151,25,.53],[-68,9,-123,212,33,.62],
        [-74,23,-154,197,46,.56],[-80,31,-178,185,27,.45],[-17,26,-208,217,41,.52],
        [-8,31,-252,236,49,.4],[-115,43,-303,196,38,.4],[150,26,-186,281,43,.44],
        [42,23,45,138,19,.12],[120,21,76,133,25,.23],[-164,16,24,169,52,.42],
        [-201,53,-355,411,85,.29],[-58,48,-264,295,39,.17],[-42,21,-83,189,39,.23],
        [34,38,147,230,32,.29],[-140,32,196,238,48,.43],[218,36,198,346,34,.37]
    ];
    for(const layer of vapor) w.mist(...layer);
    const walk=(x,z,at,fov)=>({eye:[x,ground(x,z)+1.58,z],at,fov,fly:false});
    return {
        views:[
            walk(0,92,[0,25.92,0],27.2),
            walk(pathX(33.2)+.27,33.2,[3.33,13.76,42],62),
            walk(-13.11,12.42,[-7.33,5.21,1.4],64),
            {eye:[-59,96,128],at:[14,12,-49],fov:54,fly:true}
        ],
        ground, update, radius:472, ceiling:176, fog:.00155, shadow:[-1,16,39,121]
    };
}


