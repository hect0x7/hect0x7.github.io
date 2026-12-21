import * as T from 'three';
import { canopy, forestLOD } from './lakeside-maples.js?v=110';
import { MeshData, roundedLimb, limb, agedBark } from './flora.js?v=110';
import { fern } from './groundcover.js?v=110';
import { staticPatches } from './surfaces.js?v=110';
import { stageHalf, halls, koyasu, taisan, shrineGround, shrineClear } from './kiyomizu-halls.js?v=110';
import { basin, foothillHaze } from './kyoto-basin.js?v=110';

import { grade, reserve, pilgrimPaths, valleyPath, valleyLevel } from './kiyomizu-paths.js?v=110';
import { teaClear, teaGround } from './kiyomizu-otowa.js?v=110';
import { incenseSmoke, soaringFlock } from './life.js?v=110';

const {sin,cos,exp,hypot,abs,min,max,floor,PI}=Math;
const {smoothstep,clamp,lerp}=T.MathUtils;
const hill=(x,z)=>exp(-x*x-z*z);
// OpenStreetMap contributors (ODbL), Kiyomizu-dera extract. Control points
// are [east, north, design elevation] in metres from 34.994856,135.785046.
// Retain bends and junctions, fitting the last metres to the built landings.
// Site geometry uses westings, templeFrame converts those back to world east.
const walks=[],trailCells=new Map();
const cell=(i,j)=>i*1024+j;
// Guard is the signed side of the rail in the westing/southing plane.
// Zero leaves an open frontage at buildings and junctions.
function walk(width,guard,points) {
    const route=points.map(([e,n,h])=>({x:-e,z:-n,h}));
    const segments=[];
    for(let i=1;i<route.length;i++) {
        const a=route[i-1],b=route[i],len=hypot(b.x-a.x,b.z-a.z);
        const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
        const steps=Math.ceil(max(len/1.34,abs(b.h-a.h)/.173));
        const line={a,b,dx,dz,len,steps,width,guard};
        segments.push(line);
        for(let u=floor((min(a.x,b.x)-10)/12);u<=floor((max(a.x,b.x)+10)/12);u++)
            for(let v=floor((min(a.z,b.z)-10)/12);v<=floor((max(a.z,b.z)+10)/12);v++) {
                const key=cell(u,v);
                if(!trailCells.has(key)) trailCells.set(key,[]);
                trailCells.get(key).push(line);
            }
    }
    walks.push(segments);
}
const plaza=valleyLevel,crest=koyasu.y;
// Okuno-in return, Otowa stair and eastern arm of paths 165, 166, 3, 30.
walk(1.48,-1,[[58,-46,19.42],[58,-49,19.42],[55,-54,17.6],
    [48,-58,15.3],[42.8,-60.2,13.7],[39.4,-68.2,10.65]]);
walk(1.36,-1,[[40.4,-48,plaza],[40.4,-52,3.6],[39.4,-68.2,10.65]]);
walk(1.43,-1,[[39.4,-68.2,10.65],[36.3,-76.4,12.3],[34.9,-91.5,14.3],
    [30.1,-103.2,15],[24.4,-112.6,15.3],[22.8,-116.6,15.7],[22.6,-120.8,16],
    [27.9,-132.8,17.9],[28.5,-134.9,18],[27.6,-142.1,19],[30.2,-161.5,21.8],
    [37.2,-183,25.2],[37.5,-188.4,25.7],[33.6,-203.9,27.5],[25,-210,28.3],
    [14,-214,29.4],[5,-214,30.7],[-1.6,-213.6,crest]]);
// Inner footway (3) passes Inari and Benten on the way to the lookout (109).
walk(1.36,1,[[-12,-84,15.28],[-10,-92,14.3],[-6.2,-100,12.3],
    [-7.2,-113.3,12.6],[-5.9,-130.8,14.9],[-3.9,-137.8,16],
    [-2,-139.9,16.4],[9.6,-146.7,18],[13,-148.9,18.7],[17.6,-153.9,20.1],
    [20.4,-160.7,21.5],[25.3,-175.5,23.7],[26.2,-185.3,24.4],
    [25.6,-190.8,25.5],[21.5,-192.1,26],[9.1,-193.1,27.2],
    [5.6,-199.7,28.2],[.6,-203,29],[-8.6,-203,30.1],[-8.6,-206.6,crest]]);
walk(1.21,0,[[25.3,-175.5,23.7],[21.5,-174.3,23.7],[20,-171.5,23.7],[13.5,-170.6,23.7]]);
// Across the south spur to Taisan-ji, returning via the southwest ravine.
walk(1.47,0,[[-15.6,-213.6,crest],[-22,-213.6,crest],[-29,-212,crest],[-33.3,-212,crest],[-33.3,-214,crest]]);
walk(1.37,-1,[[-22,-213.6,crest],[-22,-200,28],[-31,-187,24.8],
    [-42.5,-173.8,22.5],[-34.3,-159.4,20.1],[-28,-141,17.7],
    [-31,-126,16.1],[-38.2,-103.6,13],[-42.1,-91.7,12.5],[-48.3,-86.1,12],
    [-44.5,-75.4,10.4],[-39.7,-68.3,9.2],[-41.4,-63.6,8.6],[-45.4,-63.8,8.35],
    [-58,-58,6.6],[-73.4,-44,3.52],[-73.4,-34.5,plaza]]);
walk(1.4,0,[[-29,-44,plaza],[-29,-46.1,plaza],[-32,-47.3,plaza],[-40,-45,plaza],[-47,-37,plaza],
    [-56,-34.6,plaza],[-67.2,-34.6,plaza],[-73.4,-34.5,plaza]]);
// Lower path through the teahouses. Keep the landings level at the engawa.
walk(1.4,0,[[18,-42,plaza],[16.2,-42,plaza],[15.1,-38.4,plaza],[12.3,-37.5,plaza],[6.4,-37.5,plaza],
    [4.6,-39.5,plaza],[4.6,-47.2,plaza],[3.8,-56,4.02],[3.8,-69.8,4.02],
    [-.33,-76.7,6.62],[-.33,-84.3,6.62],[.8,-89,7.7],[-.5,-94,9.55],[-6.2,-100,12.3]]);

function trailSample(x,z) {
    const nearby=trailCells.get(cell(floor(x/12),floor(z/12)));
    if(!nearby) return null;
    let best=81,line,t;
    for(const r of nearby) {
        const u=x-r.a.x,v=z-r.a.z,s=clamp(u*r.dx+v*r.dz,0,r.len);
        const d=(u-s*r.dx)**2+(v-s*r.dz)**2;
        if(d<best) {best=d;line=r;t=s/r.len;}
    }
    if(!line) return null;
    const {a,b,steps,width}=line;
    const tread=(min(steps-1,floor(t*steps))+.5)/steps;
    return {edge:Math.sqrt(best)-width,bed:lerp(a.h,b.h,t),top:lerp(a.h,b.h,tread)};
}

// Mitred flagstones follow the actual bends, including their exposed risers.
// One indexed mesh for the pavement, instanced timber and masonry for edges.
function valleyWalks(w,soil) {
    const {box,beam,block}=w,stone=w.mat('stone',0x918f84);
    const sill=w.mat('stone',0x85847d,1.75,.82),timber=w.mat('wood',0x694b3f,1,5);
    const p=[],uv=[],indices=[];
    function quad(a,b,c,d,length,height) {
        const i=p.length/3;
        p.push(...a,...b,...c,...d);
        uv.push(0,0,length,0,length,height,0,height);
        indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const ends=walks.flatMap(lines=>[lines[0].a,lines.at(-1).b]);
    function join(a,b) {
        const k=1+a.dx*b.dx+a.dz*b.dz;
        return [-(a.dz+b.dz)/k,(a.dx+b.dx)/k];
    }
    const posts=new Set();
    let count=0;
    for(const lines of walks) for(let j=0;j<lines.length;j++) {
        const r=lines[j],{a,b,len,steps,width,dx,dz}=r;
        const near=join(lines[j-1]??r,r),far=join(r,lines[j+1]??r);
        const at=(t,h,side)=>[lerp(a.x,b.x,t)+side*lerp(near[0],far[0],t),h,
            lerp(a.z,b.z,t)+side*lerp(near[1],far[1],t)];
        const yaw=Math.atan2(dx,dz);
        // Keep the rail on the valley side across switchbacks. The two
        // Otowa flights share an open apron at the fork.
        const side=r.guard;
        for(let i=0;i<steps;i++) {
            const u=i/steps,v=(i+1)/steps,t=(u+v)/2,h=lerp(a.h,b.h,t);
            const A=at(u,h,-width),B=at(u,h,width),C=at(v,h,width),D=at(v,h,-width);
            quad(A,B,C,D,width*2,len/steps);
            const base=[A,B,C,D].map(([x,y,z])=>[x,y-.69,z]);
            for(let k=0;k<4;k++) {
                const m=(k+1)%4;
                quad([A,B,C,D][k],base[k],base[m],[A,B,C,D][m],.69,k%2?len/steps:width*2);
            }
            // Offset the apron corners at the formal landings, leaving
            // the gates and teahouse entrances entirely open.
            const [x,,z]=at(t,h,0);
            if(!r.guard || ends.some(e=>hypot(x-e.x,z-e.z)<2.55)) continue;
            const edge=at(t,h,side*(width-.12));
            const rows=min(5,max(1,Math.ceil((h-soil(edge[0]-side*dz,edge[2]+side*dx))/.36)));
            for(let k=0;k<rows;k++)
                box(k%2?stone:sill,edge[0],h-.14-.36*k,edge[2],.38,.35,len/steps-.012,0,yaw);
        }
        const n=Math.ceil(len/2.35);
        for(let i=0;i<n;i++) {
            const t=i/n,v=(i+1)/n,x=lerp(a.x,b.x,t),z=lerp(a.z,b.z,t);
            if(!r.guard || ends.some(e=>hypot(x-e.x,z-e.z)<2.6 ||
                hypot(lerp(a.x,b.x,v)-e.x,lerp(a.z,b.z,v)-e.z)<2.6)) continue;
            const off=side*(width-.15),h=lerp(a.h,b.h,t),H=lerp(a.h,b.h,v);
            const [u,,f]=at(t,h,off),[U,,F]=at(v,H,off);
            for(const [cx,y,cz] of [[u,h,f],[U,H,F]]) {
                const key=cx.toFixed(3)+'/'+cz.toFixed(3);
                if(posts.has(key)) continue;
                posts.add(key);
                box(timber,cx,y+.375,cz,.126,1.04,.126,0,yaw);
                block(cx,cz,.15,.15,y-.1,y+.91);
            }
            for(const y of [.39,.82]) beam(timber,[u,h+y,f],[U,H+y,F],.052);
            const pieces=Math.ceil(hypot(u-U,f-F)/.38);
            for(let k=0;k<pieces;k++) {
                const s=(k+.5)/pieces;
                block(lerp(u,U,s),lerp(f,F,s),.11+abs(U-u)/pieces,.11+abs(f-F)/pieces,
                    min(h,H)-.12,max(h,H)+.87);
            }
            if(count++%11===3) {
                const [X,,Z]=at(t,h,-side*(width+.52));
                w.lantern(X,soil(X,Z),Z,.93);
            }
        }
    }
    // Two staggered stone terraces turn the corner above Otowa. Build
    // into the cut, with a slight batter and broken joints at each lift.
    const lichen=w.mat('stone',0x978e78,1.6,1.2),moss=w.mat('stone',0x606349,1.12,.55);
    function revetment(x,z,X,Z,h,H,base,batter) {
        const dx=X-x,dz=Z-z,len=hypot(dx,dz),angle=Math.atan2(dx,dz);
        const rows=Math.ceil((max(h,H)-base)/.43);
        for(let j=0;j<rows;j++) {
            const n=Math.ceil(len/1.14)+j%2;
            let last=0;
            for(let i=0;i<n;i++) {
                const shade=sin(8.57*i+3.67*j+z+sin(3.31*i+4.76*j)*4.2);
                const next=(i+1+(i===n-1?0:.19*shade))/n,t=(last+next)/2;
                const top=lerp(h,H,t),y=top-.43*(j+.5);
                if(y>base-.31) {
                    const d=batter*(j*.032+.04*shade);
                    const u=x+t*dx+d*dz/len,v=z+t*dz-d*dx/len;
                    const m=shade>.82?lichen:shade<-.9?moss:shade<.17?sill:stone;
                    box(m,u,y,v,.74,.416,len*(next-last)-.012,0,angle);
                    if(j===0) {
                        // Backing below sloping capstones closes all riser joints.
                        const down=rows*.43;
                        box(sill,u-.08*batter*dz/len,top-down/2-.16,v+.08*batter*dx/len,
                            .55,down,len*(next-last)+.04,0,angle);
                    }
                }
                last=next;
            }
        }
        const n=Math.ceil(len/.56);
        for(let i=0;i<n;i++) {
            const t=(i+.5)/n;
            block(x+t*dx,z+t*dz,.68+abs(dx)/n,.68+abs(dz)/n,base-.4,lerp(h,H,t));
        }
    }
    revetment(-48.97,45,-48.97,48.4,8.46,8.46,2.24,1);
    revetment(-48.97,48.4,-42.74,56.7,8.46,8.46,2.24,1);
    revetment(-42.74,56.7,-42.1,62,8.46,9.32,4.64,1);
    revetment(-51,47,-51,50,15.52,15.52,7.4,1);
    revetment(-51,50,-44.5,57.3,15.52,13.37,7.4,1);
    revetment(-44.5,57.3,-42.1,60,13.37,12.93,5.05,1);
    revetment(-42.1,60,-41.85,64.1,12.93,11.35,5.4,.45);
    // The lower teahouses pass directly beneath the old switchback.
    revetment(2.42,64,2.42,80,10.55,15.22,3.33,-.45);
    revetment(2.42,80,2.42,84,15.22,15.22,5.98,-.45);
    revetment(2.42,84,2.85,92,15.22,12.64,6.02,-.45);

    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    w.mesh(g,stone,false,true);
}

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
    // The front row of keyaki stands just over thirteen metres below the stage.
    const under=max(abs(x)-stageHalf-1,16.9-z,z-23.6);
    y=lerp(valleyLevel-.08+.09*fold,y,smoothstep(under,0,4));
    // Match the Blender footing datum beneath all three grids. Blend
    // outside their rock shoes, before cutting the public paths.
    const edge=max(abs(x)-18.35,z-(abs(x)<stageHalf+.1?19.1:14.84),-z-14);
    if(edge<3.5) {
        const v=9.8-z;
        const bluff=max(2.94,16+min(-.96-clamp(1.48*(.35-v),0,17),-1.67-.72*clamp(4-v,0,7)));
        y=lerp(bluff,y,smoothstep(edge,0,3.5));
    }
    y=grade(x,z,y);
    function bench(l,r,f,b,h,margin) {
        const edge=max(l-x,x-r,f-z,z-b);
        if(edge<margin) y=lerp(h,y,smoothstep(edge,0,margin));
    }
    // Cut the valley side below the facing, then seat the stone courts.
    if(x>32 && z<35) {
        // The upper approach has a sheer valley face, with the trail below it.
        bench(39,97,5,18,2.8,5);
        bench(34,38.5,0,12,15.78,1);
        bench(34,95,-23,4,15.78,1);
        bench(98,107,-19,12,6.1,3);
        bench(99,108,-33,-18,8.51,5);
        bench(36,95,-52,-21,15.79,1.6);
        bench(106,182,14,18,1.42,10);
        bench(108,160,10,14,3.97,2);
        bench(154,184,-36,10,4.25,6);
        bench(109,160,-34,10,9.66,1.35);
        bench(110,120,-37,-34,9.67,3);
        for(const [axis,width] of [[2,4],[-21,5]]) {
            if(x>=160 && x<=172 && abs(z-axis)<=width)
                y=4.18;
        }
    }
    bench(-64,-52,-14,17,15.78,3);
    bench(-52,-26,5,12,15.75,2);
    bench(-52,-48,12,17,15.76,1.5);
    bench(-52,-25,-14,-2,15.77,3);
    bench(-69,-55,27,46,19.18,3);
    // Previously the Otowa cut and the veranda bench ended abruptly
    // against a 15 m Gaussian knoll. Carry the shoulder down through two
    // broad folds instead, meeting the tea court along the valley floor.
    if(z>41 && z<103 && x< -18) {
        const mask=smoothstep(z,41,48)*(1-smoothstep(z,78,103))*
            smoothstep(x,-97,-70)*(1-smoothstep(x,-31,-18));
        const toe=43.8+1.7*cos(z*.29)-.16*max(0,z-51);
        const shoulder=16.8*smoothstep(-x-toe,0,17)+4.5*smoothstep(-x,64,94);
        const bank=2.49+shoulder+10*smoothstep(z,52,81)+1.2*fold;
        y=lerp(y,bank,mask);
        bench(-69,-55,44,46,19.18,4);
        bench(-49,-38,44,48,2.49,3);
        bench(-37,-24,48,55,2.49,4);
    }
    // The inner stream bed stays below both arms of the pilgrimage route.
    // Raise the forested spur beyond the tower instead of a ridge in front.
    if(z>80 && z<327) {
        const bed=6.4+12*smoothstep(z,87,179)+11*smoothstep(z,162,215);
        const east=14*smoothstep(-x,18,78)+9*hill((x+43)/29,(z-166)/48);
        const west=7*hill((x-62)/31,(z-167)/62);
        const summit=29*hill((x-12)/70,(z-292)/40);
        const ridge=bed+east+west+summit+2.5*fold;
        y=lerp(y,ridge,smoothstep(z,80,111)*(1-smoothstep(z,269,327))*
            (1-smoothstep(abs(x),61,119)));
        bench(1.6,15.6,206.6,220.6,crest-.19,9);
        bench(21.6,45,222,245,taisan.y-.2,14);
        bench(31,35.6,214,222,crest-.25+clamp(z-214,0,8)*.45,3.5);
        bench(-16,-10,168,173,23.63,4);
    }
    y=shrineGround(x,z,teaGround(x,z,y));
    const run=trailSample(x,z);
    if(run) {
        const blend=1-smoothstep(run.edge,.37,5.6);
        y=lerp(y,run.bed-.32,blend);
    }
    // Between the two parallel stairs the nearest tread changes abruptly.
    // Seat the intermediate shelf in its own wall instead of interpolating
    // directly across the 12 m drop at the watershed.
    if(z>45 && z<64 && x< -41.6 && x> -54) {
        const face=-48.97+clamp((z-48.4)/8.3,0,1)*6.23+clamp((z-56.7)/5.3,0,1)*.64;
        const upper=-51+clamp((z-50)/7.3,0,1)*6.5+clamp((z-57.3)/4.7,0,1)*2.14;
        const lower=lerp(2.47,7.76,smoothstep(z,48,63))+.27*fold;
        const ledge=lerp(8.21,lower,smoothstep(x-face,-.28,.16));
        const wall=lerp(15.23,12.13,smoothstep(z,50,62));
        const slope=lerp(wall,ledge,smoothstep(x-upper,-.39,.2));
        const weight=smoothstep(z,45,47)*(1-smoothstep(z,60,64))*
            (1-smoothstep(x-face,.47,.98))*smoothstep(x-upper,-1.45,-.27);
        if(!run || run.edge>.6) y=lerp(y,slope,weight);
    }
    if(x>1.9 && x<7 && z>63 && z<96) {
        const bed=10.24+.2925*clamp(z-64,0,16)-.34*max(0,z-84);
        y=lerp(y,bed,smoothstep(x,1.9,2.59)*(1-smoothstep(x,5,7))*
            smoothstep(z,63,64)*(1-smoothstep(z,90,96)));
    }
    return y;
}

function hillside(w,tiles) {
    // A fine central grid around the scaffold grades into wider mountain cells.
    const axis=(a,b,outer)=>{
        const v=[-399];
        for (const [end,n] of [[-140,28],[a,35],[b,(b-a)*2],...outer]) {
            const start=v.at(-1);
            for(let i=1;i<=n;i++) v.push(lerp(start,end,i/n));
        }
        return v;
    };
    const xs=axis(-70,185,[[217,37],[399,31]]);
    const zs=axis(-54,57,[[207,150],[251,44],[399,23]]),stride=xs.length;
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
    // Albedo is projected below at landscape scale. Keep the tangent-space
    // moss and its roughness at ~1.08 repeats/m on the valley floor.
    const mat=w.mat('moss',0xfffefd,3,3);
    mat.normalScale.setScalar(.84);
    mat.vertexColors=true;
    const soilNormal=w.ultra && w.texture('soil-n');
    const rockNormal=w.ultra && w.texture('stone-n');
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{...w.sky,loam:{value:w.texture('soil',1,1,true)},
            cliff:{value:w.texture('stone',1,1,true)}});
        shader.vertexShader='varying vec3 slopePoint, faceNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            slopePoint=(modelMatrix*vec4(position,1.)).xyz;
            faceNormal=normal;
        `);
        shader.fragmentShader=foothillHaze+'uniform sampler2D loam,cliff; varying vec3 slopePoint, faceNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            vec2 p=slopePoint.xz+vec2(.31,-.43)*slopePoint.y;
            vec2 v=mat2(.57,-.81,.81,.57)*p;
            float m=texture2D(map,v*.053).g;
            vec3 base=texture2D(map,p*.33+.25*m).rgb;
            vec3 mulch=texture2D(loam,v*.59).rgb;
            vec3 moss=mix(base,texture2D(map,v*.23).rgb,smoothstep(.3,.71,m));
            float cover=smoothstep(.19,.55,m);
            vec3 grass=mix(mulch,moss,cover);
            vec3 weights=pow(abs(normalize(faceNormal)),vec3(5.));
            weights/=max(.001,weights.x+weights.y+weights.z);
            vec2 a=slopePoint.zy*.41;
            vec2 b=slopePoint.xy*.41;
            vec3 faces=texture2D(cliff,a).rgb*weights.x+texture2D(cliff,b).rgb*weights.z;
            vec3 lichen=texture2D(map,a*.78).rgb*weights.x+texture2D(map,b*.78).rgb*weights.z;
            float weather=texture2D(noiseMap,(a+b)*.18).g;
            float growth=smoothstep(.31,.65,weather);
            diffuseColor.rgb*=grass*weights.y+mix(faces*.86,lichen,growth);
        `).replace('#include <fog_fragment>',`
            #include <fog_fragment>
            float margin=length(slopePoint.xz);
            float grove=texture2D(noiseMap,slopePoint.xz*.009).g;
            gl_FragColor.rgb=mix(gl_FragColor.rgb,plainColor(slopePoint),
                smoothstep(230.+grove*52.,370.,margin));
        `);
        if(!w.ultra) return;
        shader.uniforms.soilNormal={value:soilNormal};
        shader.uniforms.rockNormal={value:rockNormal};
        shader.fragmentShader='uniform sampler2D soilNormal,rockNormal;\n'+shader.fragmentShader.replace(
            '#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            // Keep soil grains on the bank and exposed granite on the steep
            // faces. Project their gradients into the local tangent plane.
            float nearBank=1.-smoothstep(9.,18.,length(vViewPosition));
            vec3 bank=slopePoint*1.21;
            vec3 dxBank=dFdx(bank), dyBank=dFdy(bank);
            if(nearBank>0.) {
                vec2 ground=textureGrad(soilNormal,bank.xz,dxBank.xz,dyBank.xz).rg*2.-1.;
                vec2 side=textureGrad(rockNormal,bank.zy,dxBank.zy,dyBank.zy).rg*2.-1.;
                vec2 front=textureGrad(rockNormal,bank.xy,dxBank.xy,dyBank.xy).rg*2.-1.;
                vec3 gradient=weights.y*(1.-cover)*vec3(ground.x,0.,ground.y)
                    +(1.-growth)*(weights.x*vec3(0.,side.yx)+weights.z*vec3(front,0.));
                vec3 n=nonPerturbedNormal*mat3(viewMatrix);
                gradient-=n*dot(n,gradient);
                normal=normalize(normal+.74*nearBank*(mat3(viewMatrix)*gradient));
                roughnessFactor=clamp(roughnessFactor+nearBank*(.06*cover*weights.y-.05*(1.-growth)*(1.-weights.y)),.5,1.);
            }`);
    };
    w.enhanceMicroDetail(mat,{tile:.59,normal:.21,roughness:.72,contrast:.32,range:15});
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
        tiles.push({mesh:tile,bounds:g.boundingBox.clone().applyMatrix4(w.scene.matrix)});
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
        if(h>.8 && !(trailSample(x,z)?.edge<1.1)) place(x,y,z,h,i);
    }
}

function maples(w,soil,deck) {
    const {rng}=w;
    const scarlet=[0xd32511,0xc5290d,0xd94319,0xbd150b,0xea3710,0xbe3317,0xed6114,0xab1f08,0xc23613,0xcb1c0e];
    const autumn=[...scarlet,0xe9871e,0xda771c,0xd0a332,0x9b4922,0xe65d16,0xb65414];
    const greens=[0x30462c,0x254333,0x414f27,0x47502e,0x374738];
    // Keep the seeded distribution around Hondo stable. Cull against
    // the new courts only after sampling the original stand.
    const clear=(x,z)=>x>105&&x<186&&z>-38&&z<13 ||
        z>81&&z<189&&abs(x-12)<3.35 ||
        abs(x-koyasu.x)<9&&abs(z-koyasu.z)<9 ||
        abs(x+58)<10&&z>-16&&z<19 || deck(x,z)!=null || abs(x)<20.2&&z>-14.9&&z<14.21 ||
        abs(x)<stageHalf+2.8&&z>=14&&z<21.97 || abs(x+60)<6.83&&abs(z-36)<10.38 ||
        abs(x-11)<10.5&&abs(z+31)<8.5 || reserve(x,z) ||
        abs(x+35)<18.81 && abs(z-10)<3.85 || abs(x-22)<6.3 && abs(z-10)<3.39 ||
        abs(x+50)<3.77&&z>11&&z<28 || abs(x+52)<6.2 && abs(z-36)<10;
    function canopyLimit(x,z,y,h) {
        const trail=trailSample(x,z);
        if(teaClear(x,z) || trail?.edge<.98 ||
            abs(x-koyasu.x)<9.1&&abs(z-koyasu.z)<9.1 ||
            abs(x-taisan.x)<14&&abs(z-taisan.z)<14.5 ||
            abs(x+14)<6.5&&abs(z-170)<4.7) return 0;
        if(trail) {
            // Low branches near the engawa need more clearance than trunks.
            if(trail.edge<2.3 && (abs(x)<8&&z<89 || x>60&&z<42)) return 0;
            h=min(h,2.95+trail.edge*1.16);
        }
        // Maintain sight lines from both viewing decks to the top storeys.
        for(const [eye,from,level] of [[9.1,16.49,17.58],[-48.83,37,21]]) {
            const t=(z-from)/(koyasu.z-from);
            if(t>0 && t<1 && abs(x-lerp(eye,koyasu.x,t))<5.8+2*t)
                h=min(h,(lerp(level,crest+.8,t)-y)*.84);
        }
        // Frame the teahouses from the plaza, keeping the far bank wooded.
        if(x>-19 && x<4 && z<84) h=min(h,7.1);
        if(z<83 && x<-34 && x>-48) h=min(h,6.9);
        return h;
    }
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
        if(z>28 && z<koyasu.z) {
            const u=(z-16.49)/(koyasu.z-16.49);
            const ray=lerp(9.1,koyasu.x,u);
            if(abs(x-ray)<5+7*u) h=min(h,(lerp(17.58,koyasu.y,u)-y)*.87);
        }
        if(x>32&&x<108&&z>-23&&z<8) return;
        if(x>32&&x<105&&z>=8&&z<31) h=min(h,7.8+2.6*dist+.19*(z-8)-y);
        if(x<-29 && x>-49 && z>31 && z<52) return;
        // Keep the spring court visible from the south above the near canopy.
        if(z>48 && z<112 && abs(x+45-.23*(z-38))<10)
            h=min(h,3.3+.31*(z-38)-y);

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
        if (min(gap(-59,37,10.8,9.6),gap(-57,2,7,15),gap(62,-40,35,8),
            gap(106,-40,12,2),gap(koyasu.x,koyasu.z,7,7),gap(-31,51,6,3.8))<span*.94) return;
        if (min(gap(-35,10,17,2),gap(22,10,4,2),gap(-50,20,2,8))<span &&
            y<21 && y+h*1.13>15.46) return;
        if (gap(0,0,18.5,12.6)<span && y+h>16) return;
        // Keep the two west landmarks visible over the descending hillside.
        if(x>22 && x<140 && abs(z-42+(x+49)*.24)<13) h=min(h,15-y);
        if(abs(x)<14 && z>28 && z<90) h=min(h,4.6+.24*(z-19)-y);
        if(h<2) return;
        if(shrineClear(x,z)) return;
        if(x< -20 && x> -43 && z>14 && z<31 && frame<-.21) {
            h=min(h,(18.1-.126*depth-y)*.92);
            if(h<2) return;
        }
        if(z>33 && z<252 && x>-123 && x<86) {
            h=canopyLimit(x,z,y,h);
            if(h<2) return;
        }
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
    const groundcover=new T.InstancedMesh(geo,material,4800),o=new T.Object3D();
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
    // In the damp shadow of the spring, ferns root between the two lifts
    // of masonry. The clumps share the existing fern material and atlas.
    for(let i=0;i<81;i++) {
        const high=i%2===0,t=(i*.61803)%1,course=i%7;
        const x=high?-51+6.5*t:-48.97+6.23*t;
        const z=high?50+7.3*t:48.4+8.3*t;
        const y=(high?15.52-2.15*t:8.46)-course*.43;
        for(let j=0;j<4;j++) {
            const d=.37+course*.02;
            o.position.set(x+d,y,z-d);
            o.rotation.set(.93+.56*cos(i*22+j),2.27+sin(j*1.71+i),.2,'YXZ');
            o.scale.setScalar(.64+.36*cos(j*42+i*12));
            o.updateMatrix();
            groundcover.setMatrixAt(n++,o.matrix);
        }
    }
    groundcover.count=n;
    groundcover.receiveShadow=true;
    staticPatches(w,groundcover,12);
    for (const [step,inner,outer] of [[3.59,0,75],[5.12,75,141],[8.65,141,375]]) {
        for(let i=-outer;i<outer;i+=step) for(let j=-outer;j<outer;j+=step) {
            const x=i+rng()*step,z=j+rng()*step;
            const d=hypot(x,z);
            if(d>=inner&&d<outer) grow(x,z,step);
        }
    }
    // Planted specimens flanking the courts leave the central axes open.
    for(const [x,z,h,color] of [[-26.55,-17.6,8.13,0xdb4d11],
        [45,14,5.5,0xb3290f],[67,12,4.54,0xbb3b14],[86,10,6.1,0xc7220c],
        [108,12,7.3,0xd44112],[128,14,6.9,0xaf2210],[149,13,7.56,0xcf2610],
        [132,-13,6.5,0xcf3011],[114,-24,7.8,0xb32415],[152,-28,7.1,0xef661c],
        [126,-26,6.6,0xc22a0c],[157,-9,6.94,0xc6370d],[137,-8,5.84,0xd0310d],
        [-33.77,49.76,6.21,0xc3350b],[-39.77,30.16,7.06,0xe6580b],[-23.46,47.57,8.32,0x981f09],
        [23,89,7.3,0xc6370d],
        [-23.68,29.1,7.16,0xbf2610]]) {
        w.tree('maple',x,soil(x,z)-.12,z,h,color,1);
    }
    for(const [x,z,h,color] of [[-43.68,29.8,8.95,0xe1240a],[-40.35,28.7,10.39,0xe1410a],
        [-24.31,19.9,5.6,0xad2106],[-35.3,17,5.71,0xbd1b06],[-34.16,21.46,5.81,0xb32307],[-19.8,17.5,7.8,0xcd331a],[18.77,18.3,7.6,0xf0671d],
        [-12.1,29.38,7.2,0xe2420a],[7.1,28.65,6.13,0xb21b08],[23,34.8,10.11,0xe43213],
        [20.27,20.35,7.53,0xac1809],[20.14,24.8,9.2,0xb82709],[28.5,24.7,9.2,0xc03008]]) {
        w.tree('maple',x,soil(x,z)-.081,z,h,color,2);
    }
    // The terrace is raised over the spring. Follow the two folds of the
    // cliff, keeping the crowns below the floor or outside the balustrade.
    for(const [x,z,h,color] of [
        [-57.3,49.8,5.5,0xc2210e],[-62.67,50.84,5.2,0xf2620e],[-51.6,49.31,4.4,0xa01b08],
        [-53.16,50.86,7.91,0xd0360b],[-52.34,54.8,8.73,0xe36a0c],
        [-44.9,26.17,6.86,0xc24612],[-41.13,27.52,7.86,0xb91d0a],
        [-45.1,20.9,6.1,0xb51b0b],[-44.8,16.18,5.35,0xe8640a],[-40.61,16.45,6.9,0xc52d0a],
        [-34.25,29.51,8.62,0xcd2d08],[-30.3,29.35,7.38,0xf26718],[-37.71,28.19,5.4,0xad2208]
    ]) {
        if(!(trailSample(x,z)?.edge<.9)) w.tree('maple',x,soil(x,z)-.14,z,h,color,1);
    }
    // The temple gardens screen the rear service paths. Small planted
    // groups leave the public stair and the stone approach unobstructed.
    for(let i=0;i<47;i++) {
        const x=25+i*1.46,z=-48+2.2*sin(3.73*i);
        w.tree(i%4?'maple':'cedar',x,soil(x,z)-.13,z,7.2+3*cos(1.21*i),
            i%4?autumn[i%autumn.length]:greens[i%5],0);
    }
    for(const [x,z,h] of [[24,-16,8],[21,-8,6],[41,-17,8],[54,-16,7],
        [35,-34,7],[63,-36,9],[79,-39,8],[99,-12,8],[102,1,10],[103,-23,9],
        [-37,-11,7],[-59,-7,8],[-56,20,6],[-39,14,6],[-28,-5,6]]) {
        if(!shrineClear(x,z)) w.tree('maple',x,soil(x,z)-.1,z,h,autumn[abs(x)%autumn.length],1);
    }
    for(let i=0;i<16;i++) {
        const x=-49.6-1.3*Math.cos(i*1.94),z=49+i*.7;
        if(!(trailSample(x,z)?.edge<1)) w.tree('maple',x,soil(x,z)-.23,z,3.8+1.1*sin(i*2.3),autumn[i],0);
    }
    // Break up the steep escarpment behind the chapels and reforest
    // the outer slopes visible from the south-east flyover.
    for(let i=0;i<15;i++) {
        const x=-59+i*2.48,z=-17.8-1.35*cos(i*2.61);
        if(!shrineClear(x,z)) w.tree('maple',x,soil(x,z)-.17,z,5.31+1.66*sin(i*1.7),autumn[i],1);
    }
    // Two strata on the southern and eastern slopes. All use the shared
    // six instanced tree templates; wide stands thin out behind the crest.
    let seed=32769;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function stand(l,r,f,b,pitch,low) {
        for(let i=l;i<r;i+=pitch) for(let j=f;j<b;j+=pitch) {
            const x=i+random()*pitch,z=j+random()*pitch;
            if(z<49 && x>-72 || z<29 && x>-76 || z>48&&z<56&&x>-39&&x<-22 ||
                abs(x+61)<11 && z<50 || reserve(x,z) || shrineClear(x,z)) continue;
            const y=soil(x,z),cluster=sin(x*.19+z*.11)+cos(z*.22-x*.074);
            const cedar=!low && random()<.22+.14*cluster;
            let h=(low?2.9+random()*3.3:7.4+random()*5.9)*(cedar?1.3:1);
            h=canopyLimit(x,z,y,h);
            if(z<65 && x>-54 && x<-17) h=min(h,(z-45)*.48+1.4);
            if(x>-23 && x<24 && z<88) h=min(h,7);
            if(h<2.1) continue;
            const palette=cedar?greens:cluster<-.44?scarlet:autumn;
            const color=palette[floor(random()*palette.length)];
            w.tree(cedar?'cedar':'maple',x,y-.18,z,h,color,0);
        }
    }
    stand(-162,-66,-60,251,6.35,false);
    stand(-66,73,46,260,4.68,false);
    stand(-87,-33,44,112,2.85,true);
    stand(-70,68,99,247,6.7,true);
    stand(73,138,56,257,5.1,false);
    stand(62,123,70,235,5.8,true);
    stand(-26,64,248,288,4.9,false);
    stand(15,55,249,266,3.9,true);
    for(const [x,z,h] of [[-17.1,-32,6.7],[-1.4,-27.2,5.2],[14.2,-32.7,6.9],
        [-4.6,-50.7,6.8],[13.4,-48.2,8.6],[-48.2,50.8,5.7],[-45.7,54.5,4.6],
        [-16.4,40.1,9.28],[-42.25,53.9,6.74],[-47.1,48.7,4.8]])
        w.tree('maple',x,soil(x,z)-.13,z,h,autumn[floor(random()*autumn.length)],1);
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
        for(const tile of tiles) tile.mesh.visible=frustum.intersectsBox(tile.bounds);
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

// Blender and the shared pilgrimage plan measure westings. Convert once at
// the site boundary. World +X is east, +Z south. Three handles the reversed
// front face and normal matrix on the group (including the depth pass).
// Instances keep positive determinants and world-space culling bounds.
function templeFrame(world) {
    const scene=new T.Group();
    scene.name='Otowa precinct';
    scene.scale.x=-1;
    scene.updateMatrix();
    world.scene.add(scene);
    const point=([x,y,z])=>[-x,y,z];
    return Object.assign(Object.create(world),{
        scene,
        mesh(...args) {
            const mesh=world.mesh(...args);
            scene.add(mesh);
            return mesh;
        },
        box:(m,x,y,z,a,b,c,rx=0,ry=0,rz=0)=>world.box(m,-x,y,z,a,b,c,rx,-ry,-rz),
        beam:(m,a,b,...rest)=>world.beam(m,point(a),point(b),...rest),
        block:(x,...rest)=>world.block(-x,...rest),
        lantern:(x,...rest)=>world.lantern(-x,...rest),
        tree:(type,x,...rest)=>world.tree(type,-x,...rest)
    });
}

// The little strip of western sky between the tower and the main hall is
// only ten degrees tall. Keep the basin colour at the ridge, then resolve
// the long, rose-coloured undersides of the clouds above the low sun.
function westernSky(w) {
    w.dome.fragmentShader=w.dome.fragmentShader.replace('#include <tonemapping_fragment>',`
        float clearDay=max(0.,1.-duskMix-washMix);
        vec3 clearSky=mix(horizon*vec3(1.33,1.12,1.),zenith,1.-exp(-h*12.8));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,clearSky,
            clearDay*.84*smoothstep(.006,.085,h)*(1.-pow(mu,8.)));
        if(duskMix>0.) {
            float west=smoothstep(.24,.96,mu);
            vec2 layer=vec2(dot(d.xz,vec2(-sunDir.z,sunDir.x))*.38,h*2.8);
            layer+=vec2(.00054*time,.29);
            float veil=texture2D(noiseMap,layer).g;
            float bank=.68*veil+.32*texture2D(noiseMap,layer*2.64+.07*veil).r;
            float cloud=smoothstep(.37,.67,bank);
            float edge=cloud*(1.-smoothstep(.54,.74,bank));
            vec3 afterglow=mix(vec3(1.12,.174,.094),zenith*.53,1.-exp(-h*8.5));
            afterglow=mix(afterglow,vec3(.16,.019,.074),cloud*.84);
            afterglow+=vec3(1.,.245,.048)*(.68*edge+.18*(1.-cloud))*west;
            afterglow+=vec3(1.,.40,.077)*(1.-.72*cloud)*(.51*pow(mu,52.)+14.*smoothstep(.99989,.99994,mu));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,afterglow,
                duskMix*west*smoothstep(.001,.052,h)*(1.-smoothstep(.22,.62,h)));
        }
        #include <tonemapping_fragment>`);
}

// The valley floor, Okuno-in and the western gate have separate banks of
// lights. Calculate their falloff on the sprays, before the atlas cutout.
// This also keeps the illumination fixed in metres across the forest LODs.
function lightCrowns(w,mat) {
    const base=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+' Otowa crowns';
    mat.onBeforeCompile=shader=>{
        base(shader);
        Object.assign(shader.uniforms,{otowaSun:w.sunDir,nightMix:w.nightMix,washMix:w.washMix,
            duskMix:w.duskMix,lampMix:w.lampMix});
        const light='varying vec3 crownLight;\n';
        shader.vertexShader=light+`
            uniform vec3 otowaSun;
            uniform float nightMix,washMix,duskMix,lampMix;
            float pool(vec3 d) { return exp(-dot(d,d)); }
        `+shader.vertexShader.replace('#include <project_vertex>',`
            {
                vec3 pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
                vec3 N=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
                vec3 V=normalize(cameraPosition-pos);
                float rim=1.-abs(dot(N,V));
                float tips=abs(dot(N,otowaSun));
                float ravine=pool((pos-vec3(4.,6.,26.))/vec3(47.,14.,21.));
                float spring=pool((pos-vec3(46.,12.,39.))/vec3(14.,17.,23.));
                float gate=pool((pos-vec3(-108.,9.,6.))/vec3(45.,19.,28.));
                float wash=ravine+spring+gate*.79;
                float beams=.5+.25*sin(pos.x*.59+pos.z*.24)+.25*sin(pos.z*.53-pos.x*.28+pos.y*.12);
                float warm=washMix*wash*(.15+2.34*beams*beams)*(.34+.66*abs(N.y));
                warm+=lampMix*.23*pool((pos-vec3(28.,5.,64.))/vec3(34.,11.,16.));
                float moon=nightMix*(.36+.84*rim*rim)*(.41+.59*tips)*(1.-.67*min(1.,wash));
                float back=duskMix*pow(max(0.,-dot(V,otowaSun)),5.)*(.29+.71*tips);
                crownLight=vec3(warm,moon,back);
                vColor.rgb*=1.-nightMix*(.66-.19*min(wash,1.))-.17*duskMix;
            }
            #include <project_vertex>`);
        shader.fragmentShader=light+shader.fragmentShader.replace('#include <opaque_fragment>',`
            {
                vec3 leaf=diffuseColor.rgb;
                float red=max(0.,leaf.r-.85*leaf.g);
                vec3 amber=(leaf*vec3(1.36,.68,.18)+red*vec3(.24,.077,.006))*crownLight.x;
                outgoingLight+=amber/(1.+.63*amber.r);
                outgoingLight+=vec3(.31,.46,1.)*sqrt(max(leaf.g,leaf.r*.18))*.36*crownLight.y;
                outgoingLight+=vec3(.36,.076,.005)*red*crownLight.z;
            }
            #include <opaque_fragment>`);
    };
}

function jokoro(w,x,z) {
    const bronze=new T.MeshStandardMaterial({color:0x48605a,roughness:.52,metalness:.38});
    const lip=new T.MeshStandardMaterial({color:0xae8248,roughness:.37,metalness:.44});
    const ash=new T.MeshLambertMaterial({color:0x928477});
    const sticks=new T.MeshLambertMaterial({color:0x6f4934});
    const ember=new T.MeshBasicMaterial({color:0xff581c});
    // Turn the foot, stem and bowl in one piece. Leave the lip open so
    // the ash bed is visible from the Okuno-in side of the terrace.
    const profile=[[.35,0],[.35,.06],[.316,.086],[.28,.1],[.2,.15],[.116,.23],
        [.106,.36],[.17,.39],[.17,.42],[.137,.45],[.18,.51],[.32,.55],
        [.406,.62],[.45,.72],[.449,.813],[.42,.86],[.45,.88],[.45,.908],
        [.388,.908],[.379,.862],[.354,.81]];
    const bowl=w.mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48),bronze);
    bowl.position.set(x,16,z);
    bowl.name='Jokoro';
    for(const [h,r] of [[.074,.329],[.412,.171],[.798,.45],[.887,.453]])
        w.beam(lip,[x,16+h,z],[x,16.014+h,z],r,r,48);
    w.beam(ash,[x,16.8,z],[x,16.854,z],.368,.38,40);
    for(let i=0;i<17;i++) {
        const a=2.4*i,r=.037*Math.sqrt(i),h=17.04+.087*cos(i*11);
        const dx=r*cos(a),dz=r*sin(a);
        const tip=[x+1.29*dx,h,z+1.29*dz];
        w.beam(sticks,[x+dx,16.84,z+dz],tip,.004);
        w.beam(ember,tip,[tip[0],h+.009,tip[2]],.0045);
    }
    w.block(x,z,.89,.89,16,17.12);
    incenseSmoke(w,{sources:[[x,17.07,z],[x+.084,17.02,z+.086]]});
}

export function build(w) {
    w.overstoryTiles=[];
    w.overstory=mesh=>w.overstoryTiles.push(mesh);
    w.deepAutumn=true;
    w.scatterScale.value=.27;
    westernSky(w);
    const site=templeFrame(w),tiles=[],soil=hillside(site,tiles);
    w.soil=(x,z)=>soil(-x,z);
    const {deck,spring}=halls(site,soil),trail=pilgrimPaths(site,soil);
    valleyWalks(site,soil);
    const ground=(x,z,eye)=>{
        const level=deck(-x,z,eye)??spring(-x,z)??trail(-x,z);
        if(level!=null) return level;
        const path=trailSample(-x,z);
        return path && path.edge<=0 ? path.top : soil(-x,z);
    };
    w.indoor=(x,y,z)=>abs(x)<17.5 && abs(z)<11.5 || abs(x)<stageHalf&&z>12&&z<19&&y<16
        || abs(x-62)<7&&abs(z-36)<8;
    maples(site,soil,deck);
    outcrops(site,soil);
    const leafDetail=foreground(site,soil);
    basin(w,w.soil);
    jokoro(w,-5.85,17.77);
    const kites=soaringFlock(w,{x:-73,y:32,z:22,rx:22,rz:19,count:6,scale:1.32});
    return {
        update:kites,
        partition(groups) {
            // Planting has now emitted both shared atlas materials and
            // the individual shoots used within arm's reach.
            const leaves=new Set();
            for(const {material} of w.scene.children)
                if(material?.map===w.foliageAtlas || material?.name==='Individual blooms and leaves')
                    leaves.add(material);
            for(const material of leaves) lightCrowns(w,material);
            const cull=partition(groups,tiles), trees=forestLOD(w);
            return (camera,shadow)=>{
                cull(camera,shadow);
                trees(camera);
                leafDetail?.(camera);
            };
        },
        ground, radius:300, flightMargin:40, ceiling:170, walkFov:56,
        flightSpeed:eye=>9+min(30,max(0,eye.y-22)*.68),
        views:[
            {eye:[48.83,21,37],at:[-14,11.3,10],fov:37,portraitLift:22},
            {eye:[-9.1,17.58,16.49],at:[5,16.9,30],fov:81},
            {eye:[7,ground(7,valleyPath(-7))+1.58,valleyPath(-7)],at:[0,11,16],fov:84},
            {eye:[24,87,173],at:[-17,13,9],fov:44,fly:true}
        ],
        light:[
            [[-.99,.081,-.066],0xff9039,5.35,1.18,.94,0xf4ad94,0x704b79,'dusk'],
            [[-.3665,.58,.8199],0xffebcf,4.62,1.56,1.02,0xb2cadf,0x175fa6,'noon'],
            [[.54,.72,.51],0x98b6ff,1.43,.88,.93,0x303f69,0x131e46,'night']
        ],
        shadow:[-14,12,15,165],fog:.0016
    };
}

// The closest leaves subtend several dozen pixels. Cut each tooth against
// the sky and carry a fine lateral vein from the midrib to its tip.
function autumnBlade() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d');
    c.translate(256,316);
    c.lineCap='round';
    c.lineWidth=6;
    c.strokeStyle='#b78147';
    c.beginPath(); c.moveTo(0,196); c.quadraticCurveTo(-10,100,0,0); c.stroke();
    for(let i=-3;i<=3;i++) {
        c.save();
        c.rotate(i*.682+.035*sin(i*4));
        const s=1-.048*i*i;
        c.scale(s,s);
        const wash=c.createLinearGradient(-34,0,34,0);
        for(const [t,color] of [[0,'#db8e61'],[.44,'#fff4d3'],[.5,'#d5ab86'],[.69,'#ffe6bd'],[1,'#cf865d']])
            wash.addColorStop(t,color);
        c.fillStyle=wash;
        for(const sign of [-1,1]) {
            c.save();
            c.scale(sign,1);
            const veins=[];
            c.beginPath(); c.moveTo(-1,2);
            for(let j=1;j<=10;j++) {
                const y=24*j+3*sin(j*4+i);
                const x=8+28*sin((j+.4)*.266)+2*cos(3*j+i);
                c.lineTo(x,-y);
                c.lineTo(x-6,-y+7);
                veins.push([x,-y]);
            }
            c.lineTo(0,-301); c.lineTo(-1,-290); c.closePath();
            c.fill(); c.clip();
            c.strokeStyle='#fff2b49e'; c.lineWidth=2;
            for(const [x,y] of veins) {
                c.beginPath(); c.moveTo(0,y+42); c.quadraticCurveTo(x*.65,y+22,x,y); c.stroke();
            }
            c.restore();
        }
        c.strokeStyle='#fff3ca'; c.lineWidth=4.2;
        c.beginPath(); c.moveTo(0,0); c.lineTo(0,-261); c.stroke();
        c.restore();
    }
    c.globalCompositeOperation='source-atop';
    c.fillStyle='#7f361c67';
    for(let j=1;j<=750;j++) {
        c.beginPath(); c.arc(227*cos(113*j),-66+204*sin(43*j),2.1+1.9*cos(j),0,2*PI); c.fill();
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return map;
}

function foldedLeaves(w,leaves) {
    const blade=new T.PlaneGeometry(1,1,4,3);
    const {position,uv}=blade.attributes;
    for(let i=0;i<position.count;i++) {
        const x=uv.getX(i)-.5,y=uv.getY(i);
        position.setXYZ(i,x,y,-.24*abs(x)-.16*x*x+.27*x*y+.064*sin(PI*y));
    }
    blade.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({map:autumnBlade(),alphaTest:.42,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{breeze:w.clock,sunDir:w.sunDir,sunlight:w.sunColor,sunPower:w.sunPower});
        shader.vertexShader='uniform float breeze; uniform vec3 sunDir; varying float transmitted;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`
                #include <begin_vertex>
                vec3 twig=instanceMatrix[3].xyz;
                float phase=breeze*1.53+dot(twig,vec3(2.37,1.64,.81));
                transformed.z+=position.y*position.y*(.067*sin(phase)+.038*sin(phase*2.17+twig.x*23.));
                vec3 bladeN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
                vec3 eyeRay=(modelMatrix*vec4(twig,1.)).xyz-cameraPosition;
                float through=max(0.,dot(normalize(eyeRay),sunDir));
                transmitted=pow(abs(dot(bladeN,sunDir)),2.)*(.78+.71*through)*smoothstep(.07,.85,position.y);`);
        shader.fragmentShader='uniform vec3 sunlight; uniform float sunPower; varying float transmitted;\n'+
            shader.fragmentShader.replace('#include <opaque_fragment>',`
                float d=length(vViewPosition);
                if(d<.39 && smoothstep(.19,.39,d)<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;
                outgoingLight+=diffuseColor.rgb*sunlight*sunPower*(.045+.97*transmitted);
                outgoingLight.g+=(.018+.046*transmitted)*outgoingLight.r;
                #include <opaque_fragment>`);
    };
    const mesh=new T.InstancedMesh(blade,mat,leaves.length);
    leaves.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color);
    });
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.renderOrder=1;
    w.scene.add(mesh);
    // Keep the same cutout, central fold and twig attachment at distance.
    const near=blade.index.count;
    blade.setIndex([...blade.index.array,0,15,2,15,17,2,2,17,4,17,19,4]);
    blade.setDrawRange(0,near);
    const center=new T.Vector3(46,19,35);
    return camera=>{
        const far=camera.position.distanceTo(center)>12*camera.projectionMatrix.elements[5];
        blade.setDrawRange(far?near:0,far?12:near);
    };
}

// The outer sprays lean over the Okuno-in parapet. Each leaf is attached at
// its petiole to a joint on a twig so this framing also works from the path.
function foreground(w,soil) {
    const {rng}=w, bark=new MeshData(),leaves=[],pivot=new T.Object3D();
    const {Vector3,Color}=T,up=new Vector3(0,1,0);
    const root=new Vector3(-45.49,soil(-45.49,30.42),30.42);
    bark.ground=root.y;
    // Irregular leaders divide progressively. Every collar lies on an
    // actual segment of the parent, not on a chord through a bend.
    const trunk=[root.clone().addScaledVector(up,-.77),root,
        new Vector3(-45.2,14.62,32.56),new Vector3(-45.67,16.42,33.58),
        new Vector3(-45.48,17.71,34.49),new Vector3(-45.94,18.74,35.19)];
    roundedLimb(bark,trunk,[.158,.142,.119,.094,.062,.018],w.ultra?24:10);
    for(let i=1;i<trunk.length;i++) {
        const a=trunk[i-1],b=trunk[i],n=Math.ceil(a.distanceTo(b)/.38);
        for(let j=0;j<n;j++) {
            const p=a.clone().lerp(b,j/n);
            w.block(p.x,p.z,.26,.34,p.y-.27,p.y+.27);
        }
    }
    const leaders=[];
    for(let i=0;i<7;i++) {
        const j=2+floor(i/3),a=2.4*i;
        const start=trunk[j].clone().lerp(trunk[j+1],.18+.28*(i%3));
        const end=new Vector3(-45.84+.68*cos(a),18.65+.43*sin(i*3.23),34.96+1.04*sin(a));
        const elbow=start.clone().lerp(end,.49);
        elbow.x+=.31*cos(a+.51);
        elbow.z+=.23*sin(a-.57);
        roundedLimb(bark,[start,elbow,end],[.053-.003*i,.032,.014],w.ultra?16:7);
        leaders.push([elbow,end]);
    }
    for(let i=0;i<21;i++) {
        const [a0,a1]=leaders[i%7],n=floor(i/7);
        const base=a0.clone().lerp(a1,[.32,.68,1][n]);
        const a=(i%7)*2.4+(n-1)*.68,s=.42+rng()*1.16;
        const tip=new Vector3(-45.96+.71*cos(a)*s,19.16+.86*rng()-.18*cos(a),34.95+sin(a)*s);
        const mid=tip.clone().lerp(base,.48);
        mid.x+=.18*cos(a+.73);
        mid.y-=.11;
        roundedLimb(bark,[base,mid,tip],[.019,.012,.003],w.ultra?12:6);
        const color=new Color([0xbc220d,0xdd2012,0xc8170b,0xe02909,0xd0310d][i%5]);
        for(let j=0;j<16;j++) {
            const u=.18+.81*j/15,angle=a+j*2.4;
            const start=mid.clone().lerp(tip,u),len=.16+.26*rng();
            const end=start.clone().add(new Vector3(len*cos(angle),-.086+rng()*.28,len*sin(angle)));
            const elbow=start.clone().lerp(end,.53);
            elbow.y+=.043;
            limb(bark,[start,elbow,end],[.006,.0032,.001],w.ultra?10:4);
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
    // Both the folded hero mesh and the lighter sector batches share one
    // material across all leaves of this tree.
    const first=w.scene.children.length;
    const update=w.ultra ? foldedLeaves(w,leaves) : canopy(w,leaves);
    lightCrowns(w,w.scene.children[first].material);
    return update;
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
    staticPatches(w,boulders,14);
    const stones=new T.InstancedMesh(geometry,rock,290);
    let used=0;
    for(let i=0;i<290;i++) {
        const z=48+variation()*52,x=-46-variation()*18;
        if(trailSample(x,z)?.edge<1.23) continue;
        const y=soil(x,z),r=.38+variation()*.91;
        o.position.set(x,y-.44*r,z);
        o.rotation.set(.32*variation(),6*variation(),.17);
        o.scale.set(r,.66*r,1.27*r);
        o.updateMatrix();
        stones.setMatrixAt(used,o.matrix);
        stones.setColorAt(used++,color.setScalar(.5+variation()*.46));
    }
    stones.count=used;
    stones.receiveShadow=stones.castShadow=true;
    w.scene.add(stones);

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
