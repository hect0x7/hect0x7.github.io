import * as T from 'three';
import { MeshData, limb, roundedLimb, agedBark } from './flora.js?v=109';

const { PI, cos, sin } = Math;
const up = new T.Vector3(0,1,0);
const grip = [-.845,.912,3.095];
const oarLength=1.41;

// Ribbed paper, black end rings and the suspension cord share one profile.
// Coordinates are local to the bank, bridge or boat carrying the lanterns.
export function chochin(w,placements) {
    const section=[[0,-.36],[.146,-.36],[.146,-.31],[.18,-.285],[.209,-.22],
        [.226,-.135],[.23,0],[.226,.135],[.209,.22],[.18,.285],[.146,.31],
        [.146,.36],[.012,.36],[.012,.54],[0,.54]];
    const geometry=new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),w.ultra?24:14);
    const paper=new T.MeshStandardMaterial({color:0xb54930,emissive:0xff9a40,roughness:.9});
    w.glow(paper,0,3.35);
    paper.onBeforeCompile=shader=>{
        shader.vertexShader='varying float paperY;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\npaperY=position.y;');
        shader.fragmentShader='varying float paperY;\n'+shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',`
            float rib=paperY*32.;
            float weave=.91-.13*cos(rib*6.2831853)*(1.-smoothstep(.19,.58,fwidth(rib)));
            float body=1.-step(.307,abs(paperY));
            diffuseColor.rgb=mix(vec3(.021,.014,.013),diffuseColor.rgb*weave,body);
            totalEmissiveRadiance*=body*weave*(1.-.56*smoothstep(.08,.32,abs(paperY)))
                *(.54+.58*max(0.,normal.z));`);
    };
    const lamps=new T.InstancedMesh(geometry,paper,placements.length),pose=new T.Matrix4();
    placements.forEach(([x,y,z,r],i)=>lamps.setMatrixAt(i,pose.makeScale(r,r,r).setPosition(x,y,z)));
    return lamps;
}

// The light pools belong to the boat. Evaluate them before its world
// transform so the reflected image, the moving deck and the cloth agree.
function lanternBounce(w,node,ends) {
    const {material,scale,position}=node;
    material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{lampMix:w.lampMix,hullScale:{value:scale},
            hullOrigin:{value:position},lanternEnds:{value:ends}});
        shader.vertexShader=`uniform vec3 hullScale,hullOrigin;
            varying vec3 hullPoint;\n`+shader.vertexShader.replace('#include <begin_vertex>',
                '#include <begin_vertex>\nhullPoint=transformed*hullScale+hullOrigin;');
        shader.fragmentShader=`uniform float lampMix; uniform vec4 lanternEnds;
            varying vec3 hullPoint;\n`+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 dz=hullPoint.z-lanternEnds.zw;
            vec2 delta=vec2(abs(hullPoint.x),hullPoint.y)-lanternEnds.xy;
            float spill=1./(.39+dot(delta,delta)+min(dz.x*dz.x,dz.y*dz.y));
            outgoingLight+=lampMix*vec3(1.,.45,.16)*(.038+diffuseColor.rgb)*(.09+.58*spill);
            #include <opaque_fragment>`);
    };
}

// Work in each boat's local frame. The canopy and strakes move with the
// vessel so both the weave and its relief need to follow the UVs, even on
// the return run when the hull turns through 180 degrees.
function boatwright(w,scale) {
    const wood=new MeshData(), fabric=new MeshData(), tint=new T.Color();
    const point=new T.Vector3();
    function vertex(data,x,y,z,u,v,color,shade=1) {
        tint.setHex(color).multiplyScalar(shade);
        data.vertex(point.set(x,y,z),up,u*scale,v*scale,tint.r,tint.g,tint.b);
    }
    function join(data,start,n,flip=false) {
        for(let i=start+1;i<start+n;i++) {
            const a=i-n-1,b=i-n;
            if(flip) data.indices.push(a,i-1,b,b,i-1,i);
            else data.indices.push(a,b,i-1,b,i,i-1);
        }
    }

    // One continuous chart per timber, including the return under the lip.
    // Integrate the section and centreline lengths independently so the
    // grain follows the turn into the bow instead of restarting at each rib.
    function sweep(count,section,flip=false,caps=true) {
        const last=new T.Vector3(), previous=new T.Vector3(), ends=[];
        let arc=0;
        for(let j=0;j<=count;j++) {
            const row=section(j/count), start=wood.positions.length/3;
            const [x,y,z]=row[0];
            if(j) arc+=last.distanceTo(point.set(x,y,z));
            last.set(x,y,z);
            let u=0;
            for(const [i,[a,b,c,color,shade]] of row.entries()) {
                if(i) u+=previous.distanceTo(point.set(a,b,c));
                previous.set(a,b,c);
                vertex(wood,a,b,c,u,arc,color,shade);
            }
            if(j) join(wood,start,row.length,flip);
            if(caps && (j===0 || j===count)) ends.push(row);
        }
        // Keep all rows contiguous until both ends have been joined. The
        // stepped gunwale is concave, so triangulate its cap in its own plane.
        for(const [end,row] of ends.entries()) {
            const cap=wood.positions.length/3;
            const outline=[];
            for(const [a,b,c,color] of row.slice(0,-1)) {
                vertex(wood,a,b,c,b,a+c,color,.76);
                outline.push(new T.Vector2(a+c,b));
            }
            for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,[])) {
                if(end) wood.indices.push(cap+a,cap+c,cap+b);
                else wood.indices.push(cap+a,cap+b,cap+c);
            }
        }
    }
    function pavilion(half,peak,rise,start,end,bays) {
        const n=w.ultra?24:14, pitch=(end-start)/bays, edge=.038;
        const crown=x=>peak-rise*(x/half)**2;
        const xs=[-half,-half+.011,-half+edge,-half+edge+.009];
        for(let j=1;j<n;j++) xs.push(half*(2*j/n-1));
        xs.push(half-edge-.009,half-edge,half-.011,half);
        // Tension over each bent bamboo rib, then a shallow drape. Two
        // stitched selvages follow the crown across every panel join.
        const rows=[[0,0,.76],[.009,.004,.95],[.016,0,.68],[.024,0,1],
            [.115,0,1],[.26,0,1],[.5,0,1]];
        for(let i=rows.length-2;i>=0;i--) {
            const [t,h,v]=rows[i];
            rows.push([1-t,h,v]);
        }
        for(let j=0;j<bays;j++) {
            for(const [t,ridge,shade] of rows) {
                if(j && !t) continue;
                const z=start+(j+t)*pitch, offset=fabric.positions.length/3;
                const bow=sin(t*PI)**2;
                let arc=0;
                for(const [i,x] of xs.entries()) {
                    const hem=half-Math.abs(x), seam=hem<edge+.005;
                    const tuck=.0027*sin(x*42+.7*j)*Math.exp(-9*hem);
                    const y=crown(x)-bow*(.017+tuck)+ridge+(seam?.004:0);
                    if(i) arc+=Math.hypot(x-xs[i-1],crown(x)-crown(xs[i-1]));
                    const color=hem<.016?0x243753:seam?0xb59156:0xe7d6b6;
                    const value=shade*(.984+.027*cos(5*j+7*x)+.024*sin(24*z+2*x));
                    vertex(fabric,x,y,z,z,arc,color,value);
                }
                if(offset) join(fabric,offset,xs.length,true);
            }
        }
        for(let i=0;i<=bays;i++) {
            const z=start+i*pitch;
            const segments=w.ultra?(i===0 || i===bays?16:12):8;
            sweep(n,t=>{
                const x=(t*2-1)*(half-.014), y=crown(x)-.023;
                return Array.from({length:segments+1},(_,k)=>{
                    const a=k*2*PI/segments;
                    return [x,y+.022*cos(a),z+.022*sin(a),0xd3a96b,
                        .94+.06*cos(21*x)+.07*cos(a)];
                });
            });
        }
    }

    // The piping, side gusset and slightly depressed cushion centre are
    // part of a single sewn shell. The upper face uses a flat loom chart.
    function cushion(x,y,z,width,depth,height,color) {
        const half=width/2, reach=depth/2;
        const rim=[];
        for(let j=0;j<4;j++) {
            const angle=(j+.5)*PI/2;
            const a=Math.sign(cos(angle)),b=Math.sign(sin(angle));
            for(let k=0;k<=3;k++) {
                const t=(j+k/3)*PI/2;
                rim.push([a*(half-.028)+.028*cos(t),b*(reach-.028)+.028*sin(t)]);
            }
            rim.push(j%2 ? [a*half,0] : [0,b*reach]);
        }
        rim.push(rim[0]);
        const welt=0xc78851;
        for(const [i,[q,h,value,paint=color]] of [
            [.94,0,.48],[.997,.21,.58],[1,.62,.78],[1.006,.72,.9,welt],
            [1.006,.8,1.1,welt],[1.006,.8,1.1,welt],[.99,.85,.73],[.949,.96,.94],[.91,1,1.14],
            [.85,.96,1.08],[.64,.95,1],[.32,.9,.91]
        ].entries()) {
            const start=fabric.positions.length/3;
            let arc=0;
            for(const [k,[a,b]] of rim.entries()) {
                if(k) arc+=Math.hypot(a-rim[k-1][0],b-rim[k-1][1]);
                vertex(fabric,x+a*q,y+h*height,z+b*q,i<5?arc:x+a*q,
                    i<5?h*height:z+b*q,paint,value);
            }
            // Split the chart at the welt, where the top meets the gusset.
            if(i && i!==5) join(fabric,start,rim.length,true);
        }
        const centre=fabric.positions.length/3;
        vertex(fabric,x,y+.85*height,z,x,z,color,.84);
        for(let i=centre-rim.length;i<centre-1;i++) fabric.indices.push(i,centre,i+1);
    }
    function finish(boat,own=()=>{}) {
        // A coarser reed bundle stays legible above the finer thread relief.
        for(const [data,kind,tile] of [[wood,'wood',.64],[fabric,'tatami',.4]]) {
            const geometry=data.geometry();
            own(geometry);
            geometry.computeVertexNormals();
            const repeat=kind==='wood'?1/tile:1;
            const material=new T.MeshStandardMaterial({
                map:w.texture(kind,repeat,repeat,true),normalMap:w.texture(kind+'-n',1/tile,1/tile),
                roughnessMap:w.texture('micro',1/tile,1/tile),side:T.DoubleSide,
                vertexColors:true,roughness:kind==='wood'?.82:1
            });
            own(material);
            const mesh=new T.Mesh(geometry,material);
            mesh.name=kind==='wood'?'Strakes and bamboo':'Reed canopy and cushions';
            mesh.receiveShadow=true;
            boat.add(mesh);
        }
    }
    return {sweep,pavilion,cushion,finish};
}

// The Blender master's 48 hull bays are measured from the stern along -Z.
// Keep its deck, transoms, rigging, lanterns, rolled blinds and noren.
const beamAt=s=>1.132-.16*Math.max(0,1-s/2.45)**2-.97*Math.max(0,(s-5.35)/2.85)**2.32;
const sheerAt=s=>.053*Math.max(0,1-s/1.63)**2+.272*Math.max(0,(s-5.7)/2.5)**2;

function removeParts(node,test) {
    const g=node.geometry, p=g.attributes.position, c=g.attributes.color;
    const mask=new Int8Array(p.count), v=new T.Vector3(), keep=[];
    for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).multiply(node.scale).add(node.position);
        mask[i]=test(v.x,v.y,v.z,c.getX(i));
    }
    const ids=g.index.array;
    for(let i=0;i<ids.length;i+=3) {
        const a=ids[i],b=ids[i+1],k=ids[i+2];
        if(!mask[a] || mask[a]!==mask[b] || mask[a]!==mask[k]) keep.push(a,b,k);
    }
    g.setIndex(keep);
}

export function dressBoat(w,boat,own,scale) {
    const cloth=boat.getObjectByName('Boat_Cloth'), timber=boat.getObjectByName('Boat_Wood');
    removeParts(cloth,(x,y,z,r)=>{
        if(y>1.82) return r>.12?1:0;
        return y>.605 && y<.667 && Math.abs(x)<.81 && z<-1.4 && z>-6.07 ? 2:0;
    });
    removeParts(timber,(x,y,z)=>{
        // Only longitudinal strakes use the station grid. The transom
        // triangles span opposite signs of X and must remain in place.
        const s=Math.round(-z*48/8.2)*8.2/48, h=y-sheerAt(s);
        return Math.abs(z+s)<.0002 && h>-.052 && h<.662 &&
            Math.abs(x)>beamAt(s)-.24 ? Math.sign(x):0;
    });
    const repeats=cloth.scale.x*scale/.4;
    cloth.geometry=w.reprojectMetricUV(cloth.geometry,{scaleU:repeats,scaleV:repeats});
    cloth.material=cloth.material.clone();
    own(cloth.material);
    cloth.material.map=w.texture('tatami',1,1,true);
    cloth.material.normalMap=w.texture('tatami-n');
    cloth.material.roughnessMap=w.texture('micro');
    const yard=boatwright(w,scale);
    yard.pavilion(1.18,2.066,.181,-6.623,-.779,12);
    for(const side of [-1,1]) {
        for(let i=0;i<6;i++)
            yard.cushion(side*.65,.604,-1.76-i*.79,.302,.704,.07,0x9e493b);
        for(let k=2;k<6;k++) {
            const color=[0x604338,0x835241,0x684133,0x935d44][k-2];
            yard.sweep(w.ultra?72:48,t=>{
                const s=t*8.2, width=beamAt(s), y=sheerAt(s)-.351+.15*k;
                const a=width*(.803+.032*k), b=a+width*.032;
                const row=[[a-.045,0,.6],[a-.006,0,.29],[a,.005,.71]];
                if(k===2) {
                    const tide=.067+.009*sin(4*s)+.004*cos(15*s);
                    const wet=1-T.MathUtils.smoothstep(y,-.05,.02);
                    row.push([a+(b-a)*tide/.148,tide,.84-.55*wet],
                        [a+(b-a)*.59,.088,.85+.26*wet]);
                }
                row.push([b-.001,.143,1],[b-.004,.148,.67],[b-.045,.148,.49],[a-.045,0,.6]);
                return row.map(([x,h,value])=>[side*x,y+h,-s,color,value]);
            },side>0);
        }
        yard.sweep(w.ultra?96:48,t=>{
            const s=t*8.2, a=beamAt(s)-.035, y=.549+sheerAt(s);
            const teak=0xd49c6d, oak=0x593225, core=0x261c18;
            return [[-.078,0,oak],[.073,0,oak],[.078,.005,oak],[.078,.059,teak],
                [.087,.066,core],[.087,.092,core],[.084,.096,teak],[.083,.105,teak],
                [.08,.11,teak],[.075,.112,teak],[-.075,.112,teak],[-.082,.108,teak],
                [-.084,.095,oak],[-.087,.092,core],[-.087,.066,core],[-.078,.061,oak],
                [-.078,0,oak]].map(([x,h,color])=>[side*(a+x),y+h,-s,color]);
        },side>0);
    }
    yard.finish(boat,own);
    // Leave the original pair of washi lanterns at the stern. Hang a
    // matching pair under the forward rib, visible from the arched bridge.
    timber.material=timber.material.clone();
    own(timber.material);
    const ends=new T.Vector4(.86,1.43,-.856,-6.62);
    for(const node of boat.children) {
        if(node.name!=='Boat_Washi' && node.name!=='Boat_Metal') lanternBounce(w,node,ends);
    }
    const lamps=chochin(w,[-1,1].map(s=>[s*ends.x,ends.y,ends.w,.97]));
    own(lamps.geometry);
    own(lamps.material);
    boat.add(lamps);
}

// Rigid furniture, crew and scull of the smaller return launch.
function workshop() {
    const data=new MeshData(), pigment=new T.Color();
    const sections=[];
    const section=name=>sections.push({name,start:data.indices.length});
    function panel(color,a,b,c,d,grain=0) {
        const first=data.positions.length/3;
        pigment.setHex(color);
        for (const p of [a,b,c,d]) {
            const [x,y,z]=p;
            data.vertex(new T.Vector3(x,y,z),up,
                grain===0 ? x+y : grain===1 ? y+z : x+z,
                grain===0 ? z*.55 : grain===1 ? x*.58 : y,
                pigment.r,pigment.g,pigment.b);
        }
        data.indices.push(first,first+1,first+2,first,first+2,first+3);
    }
    function plank(color,x,y,z,width,height,depth,tilt=0) {
        const point=(i,j,k)=>[x+.5*(i*width*cos(tilt)-j*height*sin(tilt)),
            y+.5*(i*width*sin(tilt)+j*height*cos(tilt)),z+k*depth*.5];
        const a=point(-1,-1,-1),b=point(1,-1,-1),c=point(1,1,-1),d=point(-1,1,-1);
        const e=point(-1,-1,1),f=point(1,-1,1),g=point(1,1,1),h=point(-1,1,1);
        const axis=depth>Math.max(width,height) ? 0 : width>height ? 1:2;
        panel(color,a,d,c,b,1); panel(color,e,f,g,h,1);
        panel(color,a,e,h,d,axis); panel(color,b,c,g,f,axis);
        panel(color,d,h,g,c,axis); panel(color,a,b,f,e,axis);
    }
    function turned(color,origin,profile,n=10,cut) {
        const point=new T.Vector3(), offset=new T.Vector3(...origin);
        for (const [j,[y,rx,rz=rx,dz=0,value=1,bend=0]] of profile.entries()) {
            const start=data.positions.length/3;
            // The boatman's coloured sash is woven into the coat surface.
            // Two close vertex pairs define each edge. The stripe meets
            // the matching collar and belt without a floating end panel.
            const u=T.MathUtils.clamp(.107-.544*(y-.63),.03-rx,rx-.03);
            const near=cut && Math.acos((u+.026)/rx), far=cut && Math.acos((u-.026)/rx);
            for(let i=0;i<n;i++) {
                let angle=i*PI*2/n, dark=false;
                if(cut) {
                    const k=Math.min(n-i,i);
                    angle=k<=7 ? k*near/7 : k<=10 ? T.MathUtils.lerp(near+.008,far-.008,(k-8)/2)
                        : far+(k-11)*(PI-far)/7;
                    if(i>18)angle=-angle;
                    dark=cut==='sash' && (k>=8 && k<=10 || j<2 || j>=profile.length-3);
                }
                pigment.setHex(dark?0x232535:color).multiplyScalar(value);
                point.set(rx*cos(angle),y-rz*sin(angle)*sin(bend),rz*sin(angle)*cos(bend)+dz);
                data.vertex(point.add(offset),up,cos(angle),y,pigment.r,pigment.g,pigment.b);
                if(!j) continue;
                const a=start+i,b=start+(i+1)%n;
                data.indices.push(a-n,a,b,b,b-n,a-n);
            }
        }
    }
    // Sweep one surface around a rounded elbow. The sleeve and wrist share
    // their boundary ring; two capped cylinders would cut a sawtooth seam.
    function sleeve(color,skin,shoulder,elbow,hand,sculling) {
        const a=new T.Vector3(...shoulder), b=new T.Vector3(...elbow), c=new T.Vector3(...hand);
        const upper=b.clone().sub(a).normalize(), lower=c.clone().sub(b).normalize();
        const u=new T.Vector3().crossVectors(upper,lower).normalize();
        const bend=new T.QuadraticBezierCurve3(b.clone().addScaledVector(upper,-.098),b,
            b.clone().addScaledVector(lower,.102));
        let previous;
        function ring(p,axis,r,stitch=true) {
            const v=new T.Vector3().crossVectors(u,axis);
            const start=data.positions.length/3;
            for(let j=0;j<12;j++) {
                const angle=PI*j/6;
                const point=p.clone().addScaledVector(u,r*cos(angle)).addScaledVector(v,r*sin(angle));
                data.vertex(point,up,0,0,pigment.r,pigment.g,pigment.b);
                if(stitch && previous!==undefined) {
                    const k=(j+1)%12;
                    data.indices.push(previous+j,start+j,start+k,start+k,previous+k,previous+j);
                }
            }
            previous=start;
        }
        pigment.setHex(color);
        for(const [d,r] of [[-.061,.001],[-.043,.051],[-.012,.072],[.012,.076]])
            ring(a.clone().addScaledVector(upper,d),upper,r);
        for(let i=0;i<=6;i++) ring(bend.getPoint(i/6),bend.getTangent(i/6),.073);
        ring(c.clone().addScaledVector(lower,-.069),lower,.052);
        const wrist=c.clone().addScaledVector(lower,-.057);
        ring(wrist,lower,.052);
        ring(wrist,lower,.035);
        section(sculling?'grip':'hand');
        pigment.setHex(skin);
        ring(wrist,lower,.035,false);
        for(const [d,r] of [[-.027,.045],[.012,.05],[.037,.041],[.052,.012],[.053,0]])
            ring(c.clone().addScaledVector(lower,d),lower,r);
    }
    function mesh(map) {
        const geometry=data.geometry();
        geometry.computeVertexNormals();
        const material=new T.MeshLambertMaterial({map:map||null,side:T.DoubleSide,vertexColors:true});
        const object=new T.Mesh(geometry,material);
        if(sections.length)geometry.userData.sections=sections;
        // The sun's depth map is static between lighting changes. Moving boats
        // receive the bridge's shadow but must not leave a baked ghost behind.
        object.receiveShadow=true;
        return object;
    }
    return {panel,plank,turned,sleeve,mesh,section};
}

function launch(w) {
    const wood=workshop(), {panel,plank}=wood, people=workshop();
    const yard=boatwright(w,1);
    const trim=0xe7d6ad, oak=0x875137, umber=0x523528, bronze=0x352d24;
    // Keel to gunwale, mirrored across the centreline. Both ends have solid
    // transoms matching the last section, including the part under water.
    const stations=[[-3.81,.12,.81],[-3.24,.67,.63],[-2.58,.91,.55],[-1.5,1,.51],
        [.39,1.02,.5],[2.25,.99,.52],[3.17,.94,.565],[3.75,.824,.604]];
    const line=new T.CatmullRomCurve3(stations.map(([z,r,h])=>new T.Vector3(r,h,z)));
    for(const s of [-1,1]) {
        function section(t) {
            const {x:r,y:h,z}=line.getPoint(t);
            return [[0,-.26,umber],[.64*r,-.26,umber],[.79*r,.013,0x392a24],
                [.87*r,h*.4,oak],[.865*r,h*.42,0x352118],[.89*r,h*.45,0x976049],
                [.97*r,h-.094,oak],[.986*r,h-.066,umber],[r+.028,h-.063,umber],
                [r+.034,h-.057,trim],[r+.034,h-.008,trim],[r+.031,h-.003,trim],
                [r+.026,h,trim],[r-.058,h,trim],[r-.066,h-.008,oak],
                [r-.116,.101,oak],[0,.101,oak]].map(([x,y,c])=>[s*x,y,z,c]);
        }
        yard.sweep(w.ultra?56:28,section,s<0,false);
        for(const end of [section(0),section(1)]) {
            for(let j=1;j<12;j++) {
                const [x,y,z,c]=end[j], [u,v]=end[j+1];
                panel(c,[0,y,z],[x,y,z],[u,v,z],[0,v,z],1);
            }
            const [x,y,z]=end[12], dz=z>0?-.1:.09;
            plank(0xb89369,x*.5,y-.055,z+dz*.51,Math.abs(x),.11,.097);
            plank(umber,x*.45,y*.5,z+dz*.63,Math.abs(x)*.89,y-.08,.061);
        }
        for(const z of [-2.59,-1.35,-.05,1.23]) {
            const x=s*.88;
            plank(oak,x,1.26,z,.065,1.63,.076);
            plank(bronze,x,.56,z,.079,.18,.09);
            plank(umber,s*.844,.444,z,.226,.079,.113);
            plank(0xaa8051,x*.80,1.87,z,.065,.52,.061,s*.77);
        }
        plank(umber,s*1.092,2.046,-.7,.071,.113,4.34);
        plank(0x9c4027,s*1.055,1.971,-.7,.032,.071,4.29);
        for(let i=0;i<15;i++) plank(trim,s*1.076,1.973,-2.75+i*.291,.01,.058,.071);
    }
    yard.pavilion(1.12,2.299,.186,-2.849,1.449,9);
    for(const z of [-2.59,-1.35,-.05,1.23]) plank(0xc79865,0,2.062,z,2.15,.072,.081);
    for(const z of [-1.97,-.71,.52,1.78,3.01]) {
        plank(umber,0,.25,z,1.31,.288,.215);
        plank(0xbc8761,0,.398,z,1.66,.034,.338);
        for(const s of [-1,1]) yard.cushion(.395*s,.415,z,.752,.32,.047,0xd4a16a);
    }
    for(const s of [-1,1]) {
        plank(bronze,.642*s,.332,3.765,.065,.51,.035,-s*.19);
        for(const y of [.176,.47]) plank(0xab977e,s*(.642+.19*(y-.332)),y,3.788,.025,.025,.012);
    }
    passenger(people,-.31,3.01,0x235da4,0x191415,'sculler');
    passenger(people,.36,1.78,0xa1c6b1,0x34231d,'long');
    passenger(people,-.36,1.78,0xf1d8c2,0x312427,'bun');
    passenger(people,.33,.52,0x413c48,0x20191a,'short');
    passenger(people,-.36,-.71,0x96362e,0x2e201d,'long');
    passenger(people,.32,-1.97,0xddac72,0x362827,'short');
    const boat=new T.Group(), grain=w.texture('wood',1,1,true);
    boat.add(wood.mesh(grain),people.mesh());
    boat.name='launch';
    boat.children[0].name='timbers';
    boat.children[1].name='crew';
    const oar=workshop();
    // The butt ends inside the palm, clear of the cuff as the blade rotates.
    oar.turned(0xc48b52,[0,0,0],[[-.027,0],[-.023,.021],[.03,.024],[1.03,.024],
        [1.13,.065,.019],[oarLength-.02,.077,.015],[oarLength,.047,.007],[oarLength,0]],10);
    const sweep=oar.mesh(grain);
    sweep.name='scull';
    sweep.position.fromArray(grip);
    boat.add(sweep);
    yard.finish(boat);
    return boat;
}

function passenger(body,x,z,coat,hair,style) {
    const {turned,sleeve,section}=body;
    const pilot=style==='sculler', skin=pilot?0xc48059:0xe5ae87;
    const neck=pilot?1.094:style==='long'?1.018:1.046;
    const width=pilot?.252:.209;
    // The seat ends at .4565. Roll a single continuous trouser tube around
    // each knee, share its lowest ring with the shoe, and end the jacket above
    // the highest point of the lap. No hidden leg extends inside the coat.
    section('seat');
    turned(0x353443,[x,0,z],[[.457,.129,.098],[.479,.17,.123],
        [.553,.183,.123],[.609,.174,.118],[.619,.174,.129]],pilot?36:14,pilot && 'seat');
    for(const s of [-1,1]) {
        const a=x+s*.094;
        const cuff=[.203,.055,.058,-.417];
        section('shoe');
        turned(0x29252a,[a,0,z],[[.102,0,0,-.465],[.102,.067,.13,-.465],
            [.146,.071,.131,-.465],[.169,.063,.099,-.442],cuff]);
        section('trousers');
        turned(0x353443,[a,0,z],[cuff,[.212,.062,.064,-.417,.72],[.31,.068,.073,-.409],
            [.434,.073,.071,-.408],[.506,.074,.073,-.377,1,PI/4],[.539,.075,.074,-.303,1,PI/2],
            [.538,.076,.078,-.092,1,PI/2],[.538,.053,.05,0,1,PI/2],[.538,0,0,.039,1,PI/2]]);
        const shoulder=[x+s*(width-.018),neck-.085,z];
        const sculling=pilot && s<0;
        const elbow=sculling ? [-.653,.909,3.037] : [x+s*(width+.029),.774,z-.062];
        const hand=sculling ? grip : [x+s*.131,.687,z-.284];
        section('sleeve');
        sleeve(coat,skin,shoulder,elbow,hand,sculling);
    }
    const jacket=[[.619,.174,.129],[.639,width,.151,0,.62],
        [.641,width,.151],[.653,width*.96,.142],[.705,width*.84,.13],
        [neck-.14,width,.144],[neck-.073,width*.97,.132],[neck-.003,.115,.091,-.025],[neck,.11,.089,-.026],
        [neck+.028,.107,.084,-.028],[neck+.027,.064,.057,-.03]];
    section('coat');
    turned(coat,[x,0,z],jacket,pilot?36:14,pilot && 'sash');
    const face=[x,neck,z-.032];
    section('head');
    turned(skin,face,[[-.021,.064],[.05,.059],[.069,.056,.088,-.031],[.143,.101,.102],
        [.211,.104,.104],[.267,.07,.078],[.29,0]],12);
    for(const s of [-1,1]) {
        turned(0x352525,[x+s*.041,neck+.157,z-.126],[[-.006,.001],[0,.011,.007],[.006,.001]],6);
        turned(skin,[x+s*.096,neck+.133,z-.02],[[-.031,.001],[0,.016],[.031,.001]],6);
    }
    turned(skin,[x,neck+.12,z-.138],[[-.007,.015],[.009,.013,.02],[.035,.003]],6);
    turned(hair,face,[[.049,.067,.06,.048],[.096,.099,.074,.036],[.153,.112,.084,.027],
        [.195,.116,.121],[.245,.107,.115],[.291,.068,.072],[.308,.005]],14);
    section('hair');
    if(style==='long') turned(hair,face,[[-.292,.096,.024,.198],[-.218,.144,.032,.206],
        [-.075,.123,.038,.217],[-.021,.117,.04,.176],[.063,.112,.057,.119],[.184,.101,.082,.029]],12);
    if(style==='bun') turned(hair,face,[[.174,.034,.04,.084],[.236,.077,.067,.11],[.292,.025,.04,.095]]);
    if(pilot) {
        section('hat');
        turned(0xffdf9a,[x,neck+.208,z-.036],[[0,.12,.125],[.01,.302,.302,0,.55],
            [.022,.307],[.035,.288,.288,0,.79],[.042,.282],[.171,.067],
            [.18,.061,.061,0,.73],[.195,.034],[.201,0]],40);
    }
}

// A little aerated water at the transom. Broad waves live on the reflected
// water itself, so these broken crests never replace the reflected image.
function froth(w) {
    const data=new MeshData();
    for(let i=0;i<145;i++) {
        const side=i%2?1:-1, size=.01+.033*w.rng(), depth=.5+6*w.rng();
        const x=side*(1.19+.22*depth+(w.rng()-.5)*.11*depth);
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
            data.vertex(new T.Vector3(x+u*size,.006,3.07+depth+v*size*1.9),up,u,v,depth);
        }
        const j=i*4;
        data.indices.push(j,j+2,j+1,j+2,j,j+3);
    }
    const material=new T.ShaderMaterial({
        uniforms:{time:w.clock,nightMix:w.nightMix},transparent:true,depthWrite:false,vertexColors:true,
        vertexShader:`
            uniform float time;
            varying vec2 st;
            varying float opacity;
            void main(){
                st=uv;
                float phase=3.1*time+color.r*11.7;
                opacity=(.21+.18*cos(phase))*(1.-smoothstep(1.,6.5,color.r));
                vec3 p=position+vec3(.026*sin(phase),0.,.085*sin(phase));
                gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform float nightMix;
            varying vec2 st;
            varying float opacity;
            void main(){
                vec3 foam=mix(vec3(.74,.86,.79),vec3(.17,.26,.42),nightMix);
                gl_FragColor=vec4(foam,opacity*(1.-smoothstep(.0,1.,dot(st,st))));
            }`
    });
    return new T.Mesh(data.geometry(),material);
}

// The locks and abutments are static, but the launch can overtake a hovering
// camera. A tapered envelope guides it sideways into the two clear strips
// rather than pushing it along the river. The scull is always on the bank side.
function clearLaunch(eye,x,z,direction,resolve) {
    const aft=(eye.z-z)*direction, side=eye.x-x;
    if(!direction || eye.y>=2.52 || Math.abs(aft)>6.4 || Math.abs(side)>=2.18)return false;
    const {smoothstep}=T.MathUtils;
    let reach=1.29*(1-smoothstep(Math.abs(aft),4.05,6.4));
    if(side*direction<0) {
        const stroke=(1-smoothstep(eye.y,1.13,1.51))*(1-smoothstep(Math.abs(aft-3.5),.77,1.64));
        // The outer camera limit (1.55 + 2.18) also clears the jetty,
        // including the eye radius, when the blade is at full extension.
        reach+=.89*stroke;
    }
    const overlap=reach-Math.abs(side);
    if(overlap<1e-7)return false;
    if(!resolve)return true;
    if(2.52-eye.y<overlap) eye.y=2.52;
    else eye.x=x+(Math.sign(side)||direction)*reach;
}

export function boats(w,returnLane=false) {
    const vessel=launch(w), bubbles=froth(w);
    const ends=new T.Vector4(.86,1.65,-2.84,1.44);
    const lamps=[ends.z,ends.w].flatMap(z=>[-1,1].map(s=>[s*ends.x,ends.y,z,.95]));
    const fleet=Array.from({length:returnLane?2:4},(_,i)=>{
        const hull=i?vessel.clone():vessel, foam=i?bubbles.clone():bubbles;
        for(const mesh of hull.children) {
            if(i) mesh.material=mesh.material.clone();
            mesh.material.alphaHash=true;
            if(mesh.name!=='scull') lanternBounce(w,mesh,ends);
        }
        w.scene.add(hull,foam);
        return {hull,foam,oar:hull.getObjectByName('scull'),wake:new T.Vector4()};
    });
    // Add the lights after cloning, so each launch can fade independently.
    for(const {hull} of fleet) {
        const lights=chochin(w,lamps);
        lights.material.alphaHash=true;
        hull.add(lights);
    }
    const stroke=new T.Vector3(), probe=new T.Vector3();
    function update(t,camera) {
        for(const [i,{hull,foam,oar,wake}] of fleet.entries()) {
            const direction=returnLane || i%2?-1:1, x=returnLane?3.14:-direction*1.55;
            const along=returnLane ? -49+.92*t+i*156 : (i%2?-25.5:5.25)-direction*.82*t+(i>=2?156:0);
            const z=T.MathUtils.euclideanModulo(along+156,312)-156;
            const phase=t*1.93+i*2.1;
            hull.position.set(x,.014*sin(phase),z);
            hull.rotation.set(.004*sin(phase*.67),direction<0?PI:0,.012*sin(phase*.87),'YXZ');
            const fade=1-T.MathUtils.smoothstep(Math.abs(z),133,154);
            hull.visible=fade>0;
            for(const mesh of hull.children)mesh.material.opacity=fade;
            foam.position.set(x,0,z);
            foam.rotation.y=hull.rotation.y;
            foam.visible=Math.abs(z-camera.position.z)<54 && hull.visible;
            // Rotate the blade around the boatman's grip. Its tip describes
            // a figure eight, feathering just above the water on the return.
            const dy=-.988-.155*cos(phase*2), dz=.416+.444*sin(phase);
            stroke.set(-Math.sqrt(oarLength**2-dy*dy-dz*dz),dy,dz).normalize();
            oar.quaternion.setFromUnitVectors(up,stroke);
            wake.set(x,z,fade,direction);
            clearLaunch(camera.position,x,z,direction,true);
        }
    }
    update.wakes={value:fleet.map(v=>v.wake)};
    update.occupied=(x,y,z)=>{
        probe.set(x,y,z);
        return fleet.some(({wake})=>clearLaunch(probe,wake.x,wake.y,wake.w,false));
    };
    return update;
}

// Four sprays of lanceolate leaves. All twigs in a spray share a socket at
// the top of the strip. The lower tips are free to move in the wind.
function willowSprays(w) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d'), {rng}=w;
    for(let tile=0;tile<4;tile++) {
        ctx.save();
        ctx.translate(tile*256+128,2);
        for(let j=-3;j<=3;j++) {
            const reach=(964-rng()*(j?244:21))*(1-.047*Math.abs(j)), phase=rng()*PI*2;
            const x=t=>j*25*(1-Math.exp(-6*t))+t*16*sin(phase+8*t)+5*sin(12*t);
            ctx.lineWidth=2;
            ctx.strokeStyle='#685f31';
            ctx.beginPath();
            for(let k=0;k<30;k++) ctx.lineTo(x(k/29),reach*k/29);
            ctx.stroke();
            for(let k=1;k<=37;k++) {
                const t=k/37, len=(27+34*rng())*(1-.26*t), width=3.2+rng()*3;
                ctx.save();
                ctx.translate(x(t),reach*t);
                ctx.rotate((.16+.39*rng())*(k%2?1:-1));
                ctx.fillStyle=['#6e9938','#bcd868','#9db844','#c5dd6a','#81a641'][Math.floor(rng()*5)];
                ctx.beginPath();
                ctx.moveTo(0,0);
                ctx.quadraticCurveTo(-width,len*.43,-width*.57,len);
                ctx.quadraticCurveTo(width*1.52,len*.38,0,0);
                ctx.fill();
                ctx.restore();
            }
        }
        ctx.restore();
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map,alphaTest:.25});
    material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{windTime:w.clock,lightColor:w.sunColor,
            washMix:w.washMix,duskMix:w.duskMix});
        shader.vertexShader='uniform float windTime,washMix,duskMix; uniform vec3 lightColor;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`
                vec3 transformed=position;
                float drop=1.-uv.y;
                float phase=position.x*.84+position.z*.73-position.y*.51;
                transformed.xz+=drop*drop*vec2(.095*sin(1.47*windTime+phase),.14*cos(windTime+phase));
                vec3 day=.29+.79*lightColor+duskMix*vec3(.35,.12,.015);
                float wash=(.46+.54*drop)*(.78+.22*sin(phase));
                vColor.rgb*=mix(day,vec3(.13,.18,.36)+vec3(.97,.54,.07)*wash,washMix);
            `);
    };
    return material;
}

export function willows(w,positions) {
    if(!positions.length) return;
    const bark=new MeshData(), leaves=new MeshData(), {rng}=w;
    for(const {x,y,z,side} of positions) {
        bark.ground=y;
        const p=(u,h,v)=>new T.Vector3(x-u*side,y+h,z+v);
        const seed=rng()*PI*2, drift=.38*sin(seed), height=5.5+1.75*rng();
        const fork=p(.29,1.83,.4*drift), heart=p(.53,3.02,drift), top=p(.43,height*.79,0);
        const near=w.ultra && Math.abs(z)<35;
        const grow=near?roundedLimb:limb;
        grow(bark,[p(0,-.24,0),p(.06,.23,0),p(.08,1.12,.21*drift),fork,heart,top],
            [.46,.312,.249,.21,.139,.053],near?24:12);
        w.block(x-.1*side,z,.55,.55,y-.3,y+1.28);
        w.block(x-.36*side,z+drift*.66,.43,.45,y+1.17,y+3.2);
        for(let i=0;i<17;i++) {
            const a=i?seed+i*2.4:.26*sin(seed);
            const reach=Math.min(3.34,Math.abs(x)-4.31);
            const extent=i<14 ? 1 : .27;
            const u=cos(a)*(cos(a)>0?reach:1.38)*(.97+(rng()-.95)*(i?.37:.04))*extent;
            const tip=p(u,height*(.59+.32*i/14),2.18*sin(a)*(.72+.28*rng())*extent);
            const root=i<5?fork:i<10?heart:top;
            const mid=root.clone().lerp(tip,.82);
            mid.y=tip.y+1.26+.68*rng();
            const arc=new T.QuadraticBezierCurve3(root,mid,tip).getPoints(5);
            grow(bark,arc,[.103-.003*i,.064,.045,.029,.015,.007],near?14:7);
            for(let j=0;j<6;j++) {
                const index=2+j*.6, k=Math.min(4,Math.floor(index));
                const joint=arc[k].clone().lerp(arc[k+1],index-k), start=joint.clone();
                start.x+=.18*sin(j*2.4);
                start.z+=.14*cos(j*2.4);
                start.y+=.13+.095*cos(j*4.3+a);
                limb(bark,[joint,start],[.017,.005],near?9:5);
                const overWater=Math.abs(start.x)<5.25;
                const bottom=overWater?.03+1.1*rng():y+2.01+.47*rng();
                const length=.55+.45*rng();
                const drop=!i&&j===5 ? start.y-.07 : (start.y-bottom)*length;
                const azimuth=2*PI*rng(), tile=Math.floor(4*rng());
                const width=.42+.19*rng(), br=leaves.positions.length/3;
                const shade=.49+.59*rng();
                for(let k=0;k<=5;k++) {
                    const t=k/5, b=shade*(1+.26*t), curve=1-Math.exp(-6*t);
                    for(let h=0;h<2;h++) {
                        const q=start.clone();
                        q.x+=width*(2*h-1)*cos(azimuth)-side*curve*.19;
                        // Reserve the oar's swept width, including wind sway.
                        q.x=side*Math.max(3.86,side*q.x);
                        q.z+=width*(2*h-1)*sin(azimuth)+curve*.125*sin(a+4*t);
                        q.y-=drop*t;
                        leaves.vertex(q,up,(tile+h*.992+.004)*.25,1-t,b,b,b);
                    }
                    const m=br+2*k;
                    if(k) leaves.indices.push(m-2,m-1,m,m,m-1,m+1);
                }
            }
        }
    }
    w.mesh(bark.geometry(),agedBark(w));
    w.mesh(leaves.geometry(),willowSprays(w),true,false);
}
