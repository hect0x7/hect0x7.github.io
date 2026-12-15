import * as T from 'three';
import { canopy } from './lakeside-maples.js?v=89';
import { MeshData, roundedLimb, limb, agedBark } from './flora.js?v=89';
import { fern } from './groundcover.js?v=89';
import { staticPatches } from './surfaces.js?v=89';
import { halls } from './kiyomizu-halls.js?v=89';
import { basin, foothillHaze } from './kyoto-basin.js?v=89';

import { grade, reserve, pilgrimPaths, valleyPath, valleyLevel } from './kiyomizu-paths.js?v=89';
import { otowa } from './kiyomizu-otowa.js?v=89';

const {sin,cos,exp,hypot,abs,min,max,floor,PI}=Math;
const {smoothstep,clamp,lerp}=T.MathUtils;
const hill=(x,z)=>exp(-x*x-z*z);
function altitude(x,z) {
    const r=hypot(x,z),swale=x+8*sin(z*.073)+14*sin(z*.025);
    const fold=sin(x*.082+z*.064)*cos(z*.054)+.43*cos(.169*x-z*.081)
        +.16*sin(.27*x+z*.194)+.063*cos(.58*x-z*.316);
    const forest = -12 + 5*fold + 6*cos(x*.05-z*.016)
        +56*hill((swale+60)/96,(z+111)/59)
        +89*hill((x+202)/89,(z+66+.55*x)/186)
        +53*hill((x+25)/93,(z+240-.46*x)/80)
        +49*hill((swale+58)/92,(z-153)/82)
        +25*hill((x-39)/85,(z-89)/51)
        +32*hill((swale-136)/63,(z+137)/64);
    let y=lerp(forest,-38+fold*2,smoothstep(r,170,372));
    y=lerp(y,-38,smoothstep(r,340,378))-smoothstep(r,382,392)*1.4;
    const local=max(smoothstep(abs(x+12),47,103),smoothstep(abs(z-7),45,95));
    if (local<1) {
        let slope=15.34-12.81*smoothstep(z,3.2,17.3);
        slope+=2.7*fold*smoothstep(z,19,46)+5.1*fold*smoothstep(-z,9,51);
        slope+=15*hill((x+54)/15,(z-38)/21)+7.6*hill((x+36)/14,(z-28)/14);
        slope+=12*smoothstep(-z,22,64)+5.45*smoothstep(abs(x),15,39);
        slope=lerp(slope,15.53,max(0,1-smoothstep(z,2,8))*(1-smoothstep(abs(x),18,26)));
        slope=min(slope,15.46+max(0,abs(x)-17.9)*.56+max(0,-z-12)*.7);
        slope=lerp(slope,min(slope,14.94),1-smoothstep(abs(z-10),2.4,4.8));
        if(abs(x+50)<7 && z>8) {
            const h=15.24+clamp(z-17,0,9)*.38;
            slope=lerp(slope,min(h,slope),1-smoothstep(abs(x+50),2.9,7));
        }
        // The Okuno-in terrace overhangs an abrupt, densely wooded bluff.
        const bank=11.25+1.34*sin(.22*x+.19*z)+.75*fold;
        slope=lerp(slope,min(slope,bank),smoothstep(x,-51,-45)*(1-smoothstep(x,-40,-33))
            *smoothstep(z,10,17)*(1-smoothstep(z,44,55)));
        slope-=6.1*smoothstep(x,24,40)*smoothstep(z,-12,4);
        y=lerp(slope,y,local);
    }
    y=lerp(y,15.73,1-smoothstep(max(abs(x-11)-8.8,abs(z+24)-6.2),0,9.7));
    // The front row of keyaki stands just over thirteen metres below the stage.
    const under=max(abs(x)-10.1,16.9-z,z-23.6);
    y=lerp(valleyLevel-.08+.09*fold,y,smoothstep(under,0,4));
    return grade(x,z,y);
}

function hillside(w,tiles) {
    // A fine central grid around the scaffold grades into wider mountain cells.
    const axis=(a,b)=>{
        const v=[-399];
        for (const [end,n] of [[-140,28],[a,35],[b,(b-a)*2],[138,37],[399,31]]) {
            const start=v.at(-1);
            for(let i=1;i<=n;i++) v.push(lerp(start,end,i/n));
        }
        return v;
    };
    const xs=axis(-66,45),zs=axis(-31,57),stride=xs.length;
    const data=new Float32Array(stride*zs.length);
    for(let j=0;j<zs.length;j++) for(let i=0;i<stride;i++) data[j*stride+i]=altitude(xs[i],zs[j]);
    function index(a,v) {
        let l=0,r=a.length-1;
        while(r>l+1) {
            const m=(l+r)>>1;
            if (a[m]<=v) l=m;
            else r=m;
        }
        return l;
    }
    // Interpolate precisely on the same diagonal as PlaneGeometry.
    function soil(x,z) {
        const i=index(xs,x),j=index(zs,z),p=j*stride+i;
        const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
        return u+v<=1?data[p]*(1-u-v)+data[p+1]*u+data[p+stride]*v:
            data[p+stride+1]*(u+v-1)+data[p+1]*(1-v)+data[p+stride]*(1-u);
    }
    const mat=w.mat('moss',0xfffefd);
    mat.roughnessMap=null;
    mat.normalScale.setScalar(.56);
    mat.vertexColors=true;
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{loam:{value:w.texture('soil',1,1,true)},
            cliff:{value:w.texture('stone',1,1,true)},horizon:w.sky.horizon,noiseMap:w.sky.noiseMap});
        shader.vertexShader='varying vec3 slopePoint, faceNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            slopePoint=position;
            faceNormal=normal;
        `);
        shader.fragmentShader=foothillHaze+'uniform sampler2D loam,cliff; varying vec3 slopePoint, faceNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=slopePoint.xz+vec2(.31,-.43)*slopePoint.y;
            vec2 v=mat2(.57,-.81,.81,.57)*p;
            float m=texture2D(map,v*.053).g;
            vec3 base=texture2D(map,p*.33+.25*m).rgb;
            vec3 mulch=texture2D(loam,v*.59).rgb;
            vec3 moss=mix(base,texture2D(map,v*.23).rgb,smoothstep(.3,.71,m));
            vec3 grass=mix(mulch,moss,smoothstep(.19,.55,m));
            vec3 weights=pow(abs(normalize(faceNormal)),vec3(5.));
            weights/=max(.001,weights.x+weights.y+weights.z);
            vec2 a=slopePoint.zy*.41;
            vec2 b=slopePoint.xy*.41;
            vec3 faces=texture2D(cliff,a).rgb*weights.x+texture2D(cliff,b).rgb*weights.z;
            vec3 lichen=texture2D(map,a*.78).rgb*weights.x+texture2D(map,b*.78).rgb*weights.z;
            float weather=texture2D(noiseMap,(a+b)*.18).g;
            diffuseColor.rgb*=grass*weights.y+mix(faces*.86,lichen,smoothstep(.31,.65,weather));
        `).replace('#include <fog_fragment>',`
            #include <fog_fragment>
            float margin=length(slopePoint.xz);
            float grove=texture2D(noiseMap,slopePoint.xz*.009).g;
            gl_FragColor.rgb=mix(gl_FragColor.rgb,plainColor(slopePoint),
                smoothstep(230.+grove*52.,370.,margin));
        `);
    };
    const green=new T.Color(0x6d794c),umber=new T.Color(0xb38464),c=new T.Color();
    const shade=new T.Color(0x45573c);
    for(let j=0;j<zs.length-1;j+=64) for(let i=0;i<stride-1;i+=64) {
        const a=min(stride-1-i,64),b=min(zs.length-1-j,64);
        const g=new T.PlaneGeometry(1,1,a,b);
        const {position,uv,normal}=g.attributes;
        const colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
        g.setAttribute('color',colors);
        for(let k=0;k<position.count;k++) {
            const u=i+k%(a+1),v=j+floor(k/(a+1)),x=xs[u],z=zs[v],h=data[u+v*stride];
            position.setXYZ(k,x,h,z);
            uv.setXY(k,x*.36+h*.11,z*.36-h*.15);
            const l=max(0,u-1),r=min(stride-1,u+1),f=max(0,v-1),t=min(zs.length-1,v+1);
            const dx=(data[l+stride*v]-data[r+stride*v])/(xs[r]-xs[l]);
            const dz=(data[u+stride*f]-data[u+stride*t])/(zs[t]-zs[f]);
            const mag=hypot(dx,1,dz);
            normal.setXYZ(k,dx/mag,1/mag,dz/mag);
            const moss=.5+.29*sin(x*.48+z*.31)+.21*cos(.67*z-.056*x);
            c.copy(umber).lerp(green,moss).multiplyScalar((.64+.42*moss)*(1-.68*hill(x/18,(z-5)/15)));
            const bluff=max(abs(x+44)-12,abs(z-34)-20);
            c.lerp(shade,(1-smoothstep(bluff,0,5))*(.74+.23*moss));
            colors.setXYZ(k,c.r,c.g,c.b);
        }
        // Occlude the far forest behind each ridge before drawing its sprays.
        const tile=w.mesh(g,mat,false,true);
        tile.renderOrder=1.5;
        g.computeBoundingBox();
        tiles.push(tile);
    }
    return soil;
}

// The sheltered hollow behind the spring, the north bank and the bend at
// the stairs share the same mossy understory. Keep the upper deck clear.
function bluffCover(soil,place) {
    for(let i=0;i<100;i++) {
        let x,z;
        if(i<54) {
            x=-51.71+1.17*sin(i*3.71);
            z=28.67+i*.48;
        } else if(i<86) {
            x=-42.81+3.9*sin(i*2.26);
            z=14.3+(i-54)*.46;
        } else {
            x=-34.02+3.75*sin(i*2.13);
            z=28.21+.83*cos(i*3.78);
        }
        const y=soil(x,z);
        const h=min(2.35+.57*cos(i*3.8),z<45.8 ? (18.45-y)*.84:3);
        if(h>.8) place(x,y,z,h,i);
    }
}

function maples(w,soil,deck) {
    const {rng}=w;
    const scarlet=[0xd32511,0xc5290d,0xd94319,0xbd150b,0xea3710,0xbe3317,0xed6114,0xab1f08,0xc23613,0xcb1c0e];
    const autumn=[...scarlet,0xe9871e,0xda771c,0xd0a332,0x9b4922,0xe65d16,0xb65414];
    const greens=[0x30462c,0x254333,0x414f27,0x47502e,0x374738];
    const clear=(x,z)=>deck(x,z)!=null || abs(x)<20.2&&z>-14.9&&z<14.21 ||
        abs(x)<12.4&&z>=14&&z<21.97 || abs(x+60)<6.83&&abs(z-36)<10.38 ||
        abs(x-11)<10.5&&abs(z+24)<8.5 || reserve(x,z) ||
        abs(x+35)<18.81 && abs(z-10)<3.85 || abs(x-22)<6.3 && abs(z-10)<3.39 ||
        abs(x+50)<3.77&&z>11&&z<28 || abs(x+52)<6.2 && abs(z-36)<10;
    function grow(x,z,r) {
        const d=hypot(x,z);
        if (clear(x,z) || d>371 || rng()<smoothstep(d,246,376)) return;
        const near=x>-53&&x<33&&z>6&&z<57;
        const dist=sin(x*.11+z*.15)*cos(z*.14)+.37*sin(x*.27-z*.09);
        const cedar=rng()<(near?.05:.26)+.24*smoothstep(d,81,164)+dist*(near?.081:.205);
        let h=(6.5+4.3*rng()+1.32*dist)*(r>5?1.28:1)*(cedar?1.34:1);
        const y=soil(x,z);
        const depth=(x+49)*.914-(z-37)*.406;
        const side=(x+49)*.406+(z-37)*.914;
        const frame=side/max(.3,depth);
        if(depth>-2 && depth<46 && frame>-.7 && frame<.69) {
            // The canopy rises near the gallery and falls away into the ravine.
            const limit=21-depth*(.131+.093*exp(-((frame-.08)**2)/.013))-.21;
            h=min(h,(limit-y)*(.85+.15*rng()));
        }
        if (depth>64 && depth<260) h=lerp(h,min(h,max(5.1,20-depth*.089-y+dist*3)),
            smoothstep(frame,.075,.265)*(1-smoothstep(frame,.58,.98)));
        if (h<3.7 || hypot(x+49,z-37)<4.45) return;
        // Keep the opposite pagoda framed by branches, with the view from
        // the stage looking across a lower canopy above the stream bed.
        if(z>26 && z<90 && abs(x-14*z/89)<4+z*.044 && y+h>17+.06*z) h=16+.06*z-y;
        if(h<3.4) return;
        const colors=cedar?greens:near&&rng()>.19?scarlet:autumn;
        const detail=near && ((z>26&&x<-34&&x>-46) || (x<13&&x>-20&&z>14&&z<32)) ? 1 : 0;
        let color=colors[floor(rng()*colors.length)];
        // Groups on a sheltered slope turn together. Keep the individual
        // tree variation, but let the colour follow the folds of the hill.
        if (!near && !cedar) {
            const patch=sin(.079*x-.056*z+.092*y)+.53*cos(.17*z+.087*x)+.36*dist;
            const pigment=new T.Color(color);
            pigment.lerp(new T.Color(0x91291f),.63*smoothstep(patch,.03,1.15));
            pigment.lerp(new T.Color(0xcb832e),.55*smoothstep(-patch,.18,1.32));
            color=pigment.multiplyScalar(.85+.13*dist).getHex();
        }
        // Leave space for the full crown on both sides of the two galleries.
        const span=(cedar?.38:.59)*h;
        const gap=(cx,cz,a,b)=>hypot(max(0,abs(x-cx)-a),max(0,abs(z-cz)-b));
        if (min(gap(-55,36,6.3,9.1),gap(-41,-9,16,6),gap(62,-40,35,8),
            gap(106,-40,12,2),gap(14,89,6,6),gap(-31,51,6,3.8))<span*.94) return;
        if (min(gap(-35,10,17,2),gap(22,10,4,2),gap(-50,20,2,8))<span &&
            y<21 && y+h*1.13>15.46) return;
        if (gap(0,0,18.5,12.6)<span && y+h>16) return;
        w.tree(cedar?'cedar':'maple',x,y-.06,z,h,color,detail);
    }
    const {geo,material}=fern(w);
    // The frond is linear from the midrib to either edge. Keep all seven
    // bends along its length, sharing the same normals and UVs at the fold.
    const indices=[];
    const stride=geo.parameters.widthSegments+1;
    for(let j=0;j<geo.parameters.heightSegments;j++) for(let k=0;k<2;k++) {
        const a=j*stride+k*2, b=a+stride;
        indices.push(a,b,a+2,b,b+2,a+2);
    }
    geo.setIndex(indices);
    const groundcover=new T.InstancedMesh(geo,material,4400),o=new T.Object3D();
    let n=0;
    for(let i=0;i<793;i++) {
        const x=-35+64*rng(),z=12+38*rng();
        if (clear(x,z)) continue;
        const h=soil(x,z);
        for(let j=0;j<5;j++) {
            o.position.set(x,h-.041,z);
            o.rotation.set(rng()*.11,j*2.4+rng(),-.04);
            o.scale.setScalar(.37+.47*rng());
            o.updateMatrix();
            groundcover.setMatrixAt(n++,o.matrix);
        }
    }
    // Fronds rooted in the capstones and in the wet joints of the
    // waterfall wall hang down over the edge rather than above the path.
    for(let i=0;i<104;i++) {
        const z=31.28+(i%26)*.53;
        const y=i<52?8.35:6.76-(i%6)*.45;
        if(abs(z-38)<(i<52 ? 1.54:3.12)) continue;
        for(let j=0;j<4;j++) {
            o.position.set(i<52?-48.48:-48.36,y,z);
            o.rotation.set(1.22+.45*sin(i*22+j),1.38+1.29*sin(j*1.71+i),.17,'YXZ');
            o.scale.setScalar(.51+.36*cos(j*42+i*12));
            o.updateMatrix();
            groundcover.setMatrixAt(n++,o.matrix);
        }
    }
    groundcover.count=n;
    groundcover.receiveShadow=true;
    staticPatches(w,groundcover,10);
    for (const [step,inner,outer] of [[3.59,0,75],[5.12,75,141],[8.65,141,375]]) {
        for(let i=-outer;i<outer;i+=step) for(let j=-outer;j<outer;j+=step) {
            const x=i+rng()*step,z=j+rng()*step;
            const d=hypot(x,z);
            if(d>=inner&&d<outer) grow(x,z,step);
        }
    }
    // Planted specimens flanking the courts leave the central axes open.
    for(const [x,z,h,color] of [[-56.4,3.4,8.3,0xaf2910],[-25.13,4.8,7.13,0xdb4d11],
        [37.53,-22,9,0xb3290f],[57.31,-21.58,7.54,0xbb3b14],[86,-22,7.1,0xc7220c],
        [-40.77,46.76,9.21,0xc3350b],[-39.77,31.16,8.06,0xe6580b],[-23.46,47.57,8.32,0x981f09],
        [0,85,7.56,0xb32808],[22,86,8.6,0xc6370d],[9,96,12,0x325535],
        [-23.68,29.1,7.16,0xbf2610]]) {
        w.tree('maple',x,soil(x,z)-.12,z,h,color,1);
    }
    for(const [x,z,h,color] of [[-43.68,29.8,8.95,0xe1240a],[-40.35,28.7,10.39,0xe1410a],
        [-24.31,19.9,8.3,0xad2106],[-35.3,17,5.71,0xbd1b06],[-34.16,21.46,5.81,0xb32307],[-16.3,16.5,10.8,0xcd331a],[16.77,17.3,10.6,0xf0671d],
        [-12.1,29.38,8.7,0xe2420a],[7.1,28.65,9.13,0xb21b08],[23,34.8,10.11,0xe43213],
        [20.27,20.35,7.53,0xac1809],[20.14,24.8,9.2,0xb82709],[28.5,24.7,9.2,0xc03008]]) {
        w.tree('maple',x,soil(x,z)-.081,z,h,color,2);
    }
    // The terrace is raised over the spring. Follow the two folds of the
    // cliff, keeping the crowns below the floor or outside the balustrade.
    for(const [x,z,h,color] of [
        [-55.8,48.1,6.9,0xc2210e],[-52.67,46.85,6.2,0xf2620e],[-51.6,49.31,8.4,0xa01b08],
        [-53.16,50.86,7.91,0xd0360b],[-52.34,54.8,8.73,0xe36a0c],[-53.1,47.45,7.55,0xc02d0b],
        [-51.16,46.16,8.28,0xcd210b],[-50.74,43.97,7.76,0xed460a],[-50.3,47.54,10.96,0xc7350c],
        [-50.76,40.28,6.48,0xc62008],[-50.8,36.72,5.81,0xe96518],[-50.85,33.64,6.46,0xa71809],
        [-50.89,30.28,6.87,0xe3360c],[-44.9,26.17,6.86,0xc24612],[-41.13,27.52,7.86,0xb91d0a],
        [-45.1,20.9,6.1,0xb51b0b],[-44.8,16.18,5.35,0xe8640a],[-40.61,16.45,6.9,0xc52d0a],
        [-34.25,29.51,8.62,0xcd2d08],[-30.3,29.35,7.38,0xf26718],[-37.71,28.19,5.4,0xad2208]
    ]) {
        w.tree('maple',x,soil(x,z)-.14,z,h,color,1);
    }
    bluffCover(soil,(x,y,z,h,i)=>w.tree('maple',x,y-.32,z,h,greens[i%greens.length],0));
}

// Keep one draw per timber or lantern type, with the transforms sorted into
// small cells. Only rewrite the visible run when the eye crosses a cell's
// sight line. Shadow refreshes always see the entire building group.
function partition(groups,tiles) {
    const matrix=new T.Matrix4(), box=new T.Box3(), batches=[];
    for(const group of groups) {
        if(group.count*group.geometry.index.count<16000) continue;
        const grid=new Map();
        group.geometry.computeBoundingBox();
        for(let i=0;i<group.count;i++) {
            group.getMatrixAt(i,matrix);
            const e=matrix.elements;
            const key=floor(e[12]/4)+'/'+floor(e[13]/4)+'/'+floor(e[14]/4);
            if(!grid.has(key)) grid.set(key,{bounds:new T.Box3(),ids:[],visible:true});
            const cell=grid.get(key);
            cell.ids.push(i);
            cell.bounds.union(box.copy(group.geometry.boundingBox).applyMatrix4(matrix));
        }
        const cells=[...grid.values()];
        if(cells.length<2) continue;
        const data=new Float32Array(group.count*16);
        let offset=0;
        for(const cell of cells) {
            const start=offset;
            for(const i of cell.ids) {
                group.getMatrixAt(i,matrix);
                matrix.toArray(data,offset);
                offset+=16;
            }
            cell.matrices=data.subarray(start,offset);
            delete cell.ids;
        }
        group.frustumCulled=false;
        group.instanceMatrix.setUsage(T.DynamicDrawUsage);
        batches.push({group,cells});
    }
    const frustum=new T.Frustum(),vp=new T.Matrix4(),last=new T.Matrix4();
    let full;
    return (camera,shadow)=>{
        vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        if(full===shadow && vp.equals(last)) return;
        last.copy(vp);
        full=shadow;
        frustum.setFromProjectionMatrix(vp);
        // The long, flat outer tiles have very loose bounding spheres.
        for(const tile of tiles) tile.visible=frustum.intersectsBox(tile.geometry.boundingBox);
        for(const {group,cells} of batches) {
            let dirty=false;
            for(const cell of cells) {
                const visible=shadow || frustum.intersectsBox(cell.bounds);
                if(visible!==cell.visible) dirty=true;
                cell.visible=visible;
            }
            if(!dirty) continue;
            let offset=0;
            for(const cell of cells) if(cell.visible) {
                group.instanceMatrix.array.set(cell.matrices,offset);
                offset+=cell.matrices.length;
            }
            group.count=offset/16;
            group.visible=offset>0;
            group.instanceMatrix.clearUpdateRanges();
            if(offset) group.instanceMatrix.addUpdateRange(0,offset);
            group.instanceMatrix.needsUpdate=true;
        }
    };
}

export function build(w) {
    w.deepAutumn=true;
    const tiles=[],soil=w.soil=hillside(w,tiles);
    const deck=halls(w,soil),trail=pilgrimPaths(w,soil);
    const spring=otowa(w);
    const ground=(x,z,eye)=>deck(x,z,eye)??spring(x,z)??trail(x,z)??soil(x,z);
    w.indoor=(x,y,z)=>abs(x)<17.5 && abs(z)<11.5 || abs(x)<9&&z>12&&z<18.5&&y<16
        || abs(x+35)<17.5&&abs(z-10)<2.5 || abs(x+56)<6&&abs(z-36)<9;
    maples(w,soil,deck);
    outcrops(w,soil);
    foreground(w,soil);
    basin(w,soil);
    return {
        partition:groups=>partition(groups,tiles),
        ground, radius:300, flightMargin:40, ceiling:170, walkFov:56,
        flightSpeed:eye=>9+min(30,max(0,eye.y-22)*.68),
        views:[
            {eye:[-48.57,21,37],at:[42.78,6.5,-3.67],fov:32,portraitLift:24},
            {eye:[8.3,17.58,17.66],at:[-16,18.38,11],fov:58},
            {eye:[-10,ground(-10,valleyPath(-10))+1.58,valleyPath(-10)],at:[1,10.6,15.31],fov:71},
            {eye:[102,100,140],at:[9,12,18],fov:57,fly:true}
        ],
        light:[
            [[.01,.52,.89],0xffdfc0,2.99,1.01,.97,0x99b9d9,0x195c9e],
            [[.41,.91,.25],0xfff7e9,3.38,1.46,.94,0xcadbeb,0x3689c8],
            [[.94,.31,.22],0xffaa65,3.32,1.01,.90,0xf1c4ac,0x7b7899]
        ],
        shadow:[14,12,15,165],fog:.0022
    };
}

// The outer sprays lean over the Okuno-in parapet. Each leaf is attached at
// its petiole to a joint on a twig so this framing also works from the path.
function foreground(w,soil) {
    const {rng}=w, bark=new MeshData(),leaves=[],pivot=new T.Object3D();
    const {Vector3,Color}=T,up=new Vector3(0,1,0);
    const root=new Vector3(-45.49,soil(-45.49,30.42),30.42);
    bark.ground=root.y;
    const fork=new Vector3(-45.78,18.23,35.11);
    roundedLimb(bark,[root.clone().addScaledVector(up,-.77),root,
        root.clone().lerp(fork,.57),fork],[.153,.128,.085,.044],10);
    for(let i=0;i<18;i++) {
        const p=root.clone().lerp(fork,(i+.5)/18);
        w.block(p.x,p.z,.25,.47,p.y-.48,p.y+.48);
    }
    for(let i=0;i<21;i++) {
        const a=i*2.399,s=.42+rng()*1.16;
        const tip=new Vector3(-45.96+.61*cos(a)*s,19.16+.86*rng()-.18*cos(a),34.95+sin(a)*s);
        const mid=tip.clone().lerp(fork,.46);
        mid.x+=.32*cos(a);
        mid.y-=.14;
        roundedLimb(bark,[fork,mid,tip],[.034,.019,.004],6);
        const color=new Color([0xbc220d,0xdd2012,0xc8170b,0xe02909,0xd0310d][i%5]);
        for(let j=0;j<16;j++) {
            const u=.18+.81*j/15,angle=a+j*2.4;
            const start=mid.clone().lerp(tip,u),len=.16+.26*rng();
            const end=start.clone().add(new Vector3(len*cos(angle),-.086+rng()*.28,len*sin(angle)));
            const elbow=start.clone().lerp(end,.53);
            elbow.y+=.043;
            limb(bark,[start,elbow,end],[.006,.0032,.001],4);
            for (let k=0;k<7;k++) for(const side of [-1,1]) {
                const f=(k+1)/7;
                pivot.position.copy(f<.53?start.clone().lerp(elbow,f/.53):elbow.clone().lerp(end,(f-.53)/.47));
                const spin=angle+side*(1.14-.089*k)+.68*(rng()-.5);
                const dir=new Vector3(cos(spin),rng()-.5,sin(spin)).normalize();
                pivot.quaternion.setFromUnitVectors(up,dir);
                pivot.rotateY(PI*(rng()-.5));
                pivot.scale.setScalar(.083+.062*rng());
                pivot.updateMatrix();
                leaves.push([pivot.matrix.clone(),color.clone().multiplyScalar(.53+rng())]);
            }
        }
    }
    w.mesh(bark.geometry(),agedBark(w));
    canopy(w,leaves);
}

function outcrops(w,soil) {
    const {rng}=w;
    const rock=w.mat('stone',0xb6b2a5,1.6,1.27);
    rock.vertexColors=true;
    const o=new T.Object3D(),color=new T.Color(),base=new T.Color(0x858449);
    const geometry=new T.DodecahedronGeometry(1,1);
    const {position}=geometry.attributes;
    const stains=new T.BufferAttribute(new Float32Array(position.count*3),3);
    for(let i=0;i<position.count;i++) {
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        const f=1+.13*sin(x*8+y*5)*cos(z*6);
        position.setXYZ(i,x*f,y*f,z*f);
        color.setHex(0xdaced0).lerp(base,smoothstep(y+.21*sin(x*6+z),.18,.87));
        color.multiplyScalar(.63+.32*y);
        stains.setXYZ(i,color.r,color.g,color.b);
    }
    geometry.computeVertexNormals();
    geometry.setAttribute('color',stains);
    const boulders=new T.InstancedMesh(geometry,rock,1250);
    let n=0;
    function group(x,z,r,random=rng) {
        const y=soil(x,z);
        o.position.set(x,y-.22*r,z);
        o.scale.set(r*(.63+.33*random()),r*(.53+.28*random()),r);
        o.rotation.set(random()*.46,random()*6.28,random()*.33);
        o.updateMatrix();
        boulders.setMatrixAt(n,o.matrix);
        boulders.setColorAt(n++,color.setScalar(.61+random()*.71));
    }
    for(let i=0;i<354;i++) {
        const x=-53+32*rng(),z=4+2.74*rng();
        const r=.33+.93*rng();
        if(!reserve(x,z)) group(x,z,r);
    }
    for(const x of [-30,24]) for(let i=0;i<227;i++) {
        const z=12+34*rng(),u=x+(i%2?1:-1)*(3.27+3.37*rng());
        if(!reserve(u,z) && (x!==-30 || u>-26.9 || z<21)) group(u,z,.41+.83*rng());
    }
    // A low mossy skirt breaks up the stone-to-earth transition behind
    // the pavilion. Keep the stair approaches on both sides unobstructed.
    for(let i=0;i<85;i++) {
        const x=-53.2+3.43*rng(),z=29+18*rng(),r=.33+1.15*rng();
        if(soil(x,z)+r<18.4) group(x,z,r);
    }
    // A local sequence keeps the foreground sprays and skyline unchanged.
    let phase=0;
    const variation=()=>.5+.5*sin(phase+=1.79);
    bluffCover(soil,(x,y,z,h,i)=>group(x,z+.32,h*(.4+.13*cos(i*1.85)),variation));
    boulders.count=n;
    boulders.receiveShadow=boulders.castShadow=true;
    staticPatches(w,boulders,10);

    // Let the outer groves spill across the foot of the slope and into
    // neighbourhoods on the plain. The last ground ring lies at r=390.
    for(let i=0;i<2580;i++) {
        const a=rng()*2*PI,r=254+188*rng();
        const x=r*cos(a),z=r*sin(a);
        const loss=smoothstep(r+36*cos(a*17)+22*sin(a*41),307,452);
        if (rng()<loss) continue;
        const cedar=rng()<.65;
        w.tree(cedar?'cedar':'maple',x,r>380?-38.38:soil(x,z)-.17,z,6+8*rng(),
            cedar?0x34482f:rng()<.5?0xa64012:0xb77019,0);
    }
}
