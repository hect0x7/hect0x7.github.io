import * as T from 'three';

const { abs, max, min, sin, cos, hypot, ceil, round, atan2 } = Math;
const { lerp, clamp, smoothstep } = T.MathUtils;
export const valleyLevel=2.68, southLevel=15.28;

// Elevations are in metres. A landing belongs to both flights at a bend.
// The same runs cut the hillside, exclude tree roots and carry the treads.
const flights=[], landings=[];
function run(x,z,X,Z,y,n,step=-.18) {
    flights.push({x,z,X,Z,y,n,step,d:hypot(X-x,Z-z)});
    return y+n*step;
}
function turn(x,z,y,open) { landings.push({x,z,y,open}); }
for (const [a,b] of [[-30,-20],[24,34]]) {
    const h=run(a,12,a,22,16,24);
    turn(a,24,h,'NE');
    const k=run(a+2,24,b-2,24,h,14);
    turn(b,24,k,'WS');
    run(b,26,b,40,k,36);
}
turn(-20,42,valleyLevel,'NWE');
turn(34,42,valleyLevel,'NW');
turn(20,42,valleyLevel,'SWE');
let y=run(20,44,20,60,valleyLevel,26,.18);
turn(20,62,y,'NW');
y=run(18,62,6,62,y,18,.18);
turn(4,62,y,'ES');
run(4,64,4,80,y,26,.18);
run(96,-40,110,-40,16,34);

export function valleyPath(x) {
    if (x< -12) return 24+18*smoothstep(-x,12,20);
    if (x>9) return 24+18*smoothstep(x,9,20);
    return 24+.75*sin((x+12)*Math.PI/10.5);
}
// Sample by arc length so the sharp bends get the same clear width.
const curve=[];
for (let i=0;i<=800;i++) {
    const x=-20+i*.05,z=valleyPath(x), p=curve.at(-1);
    if(!p || hypot(x-p.x,z-p.z)>.61 || i===800) curve.push({x,z});
}
function lane(x,z) {
    if (abs(x)>26 || z<17 || z>49) return Infinity;
    let distance=Infinity;
    for(const p of curve) {
        if(abs(p.x-x)>6) continue;
        distance=min(distance,(x-p.x)**2+(z-p.z)**2);
    }
    return Math.sqrt(distance);
}

// Stone terraces: east side chapels, the west approach to Sai-mon,
// the waterfall court, the tea garden and the spur of Koyasu-no-to.
const plots=[
    [-59,-23,-17,8,16,6], [26,35,-29,12,16,8], [23,96,-52,-21,16,12],
    [110,124,-45,-35,9.88,10], [-49,-20,31,48,valleyLevel,5.5],
    [-40,-22,43,55,valleyLevel,6],[20,36,40,44,valleyLevel,6],
    [1,22,80,96,southLevel,16],[-65,-55,27,45,19.4,5]
];
const rect=(x,z,l,r,f,b)=>max(l-x,x-r,f-z,z-b,0);
function nearFlight(x,z,r) {
    return rect(x,z,min(r.x,r.X),max(r.x,r.X),min(r.z,r.Z),max(r.z,r.Z));
}
export function reserve(x,z) {
    return plots.some(([l,r,f,b])=>rect(x,z,l,r,f,b)<1.3) ||
        flights.some(r=>nearFlight(x,z,r)<3.05) ||
        landings.some(p=>max(abs(p.x-x),abs(p.z-z))<2.95) || lane(x,z)<2.55;
}

export function grade(x,z,h) {
    if(x< -72 || x>136 || z< -65 || z>112) return h;
    for(const [l,r,f,b,y,margin] of plots) {
        const d=rect(x,z,l,r,f,b);
        if(d<margin) h=lerp(y-.13,h,smoothstep(d,.3,margin));
    }
    // Recess the basin below the paving. The spring runs out of the
    // retaining wall under the overhanging floor of Okuno-in.
    const pool=rect(x,z,-47,-42,35,41);
    h-=1.08*(1-smoothstep(pool,0,1.4));
    const d=lane(x,z);
    if(d<6) h=lerp(valleyLevel-.17,h,smoothstep(d,1.89,6));
    let edge=5,bed;
    for(const r of flights) {
        const dx=(r.X-r.x)/r.d, dz=(r.Z-r.z)/r.d;
        const along=(x-r.x)*dx+(z-r.z)*dz;
        const across=abs((x-r.x)*dz-(z-r.z)*dx);
        const gap=hypot(max(0,across-2.2),max(0,-along,along-r.d));
        if(gap<edge) {
            edge=gap;
            bed=r.y+clamp(along/r.d,0,1)*r.n*r.step;
        }
    }
    for(const p of landings) {
        const gap=max(0,abs(x-p.x)-2.19,abs(z-p.z)-2.19);
        if(gap<edge) {edge=gap;bed=p.y;}
    }
    return edge<5 ? lerp(bed-.33,h,smoothstep(edge,0,5)) : h;
}

export function pilgrimPaths(w,soil) {
    const {box,block,beam,mat}=w;
    const stone=mat('stone',0xb1aca1,1.8,.82),damp=mat('stone',0x716e68,1.63,.86);
    const granite=mat('stone',0xa1a3a0,1.16,.87), wood=mat('wood',0x976544),cap=mat('wood',0x49382f);
    // Shift the UV origin independently on each slab, including its normals.
    for(const m of [stone,granite,damp]) m.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            #ifdef USE_INSTANCING
                vec2 st=fract(mat2(2.793,7.131,11.76,2.034)*instanceMatrix[3].xz);
                vMapUv+=st;
                vNormalMapUv+=st;
                vRoughnessMapUv+=st;
            #endif`);
    };
    const grounds=[];
    function terrace(l,r,f,b,y,n=1.03) {
        const dx=r-l,dz=b-f,nx=round(dx/n),nz=round(dz/(n*.82));
        grounds.push([l,r,f,b,y]);
        box(damp,(l+r)/2,y-.33,(b+f)/2,dx,.57,dz);
        for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
            const t=sin(i*31.2+j*241);
            box(t>.58?stone:granite,l+(i+.5)*dx/nx,y-.093+.005*t,f+(j+.5)*dz/nz,
                dx/nx-.014,.186,dz/nz-.013,0,(i+j)%2*Math.PI);
        }
    }
    function barrier(a,b,steps) {
        const [x,y,z]=a, [X,Y,Z]=b;
        for(let i=0;i<=steps;i++) {
            const u=i/steps,px=lerp(x,X,u),pz=lerp(z,Z,u),h=lerp(y,Y,u);
            box(wood,px,h+.414,pz,.137,1.05,.137);
            box(cap,px,h+.938,pz,.175,.096,.175);
            if(i) block(lerp(x,X,u-.5/steps),lerp(z,Z,u-.5/steps),
                abs(X-x)/steps+.15,abs(Z-z)/steps+.15,h-.18-max(0,Y-y)/steps,h+1.01+max(0,y-Y)/steps);
        }
        for(const v of [.46,.92]) beam(wood,[x,y+v,z],[X,Y+v,Z],.068);
    }
    for(const r of flights) {
        const {x,z,X,Z,y,n,d,step}=r,dx=(X-x)/d,dz=(Z-z)/d;
        for(let j=0;j<n;j++) {
            const s=(j+.5)*d/n, u=x+s*dx,v=z+s*dz,h=y+(j+1)*step;
            box(j%7?granite:stone,u,h-.37,v,4,.74,d/n+.002,0,atan2(dx,dz));
            box(stone,u,h-.064,v,3.98,.128,d/n-.011,0,atan2(dx,dz));
            for(const side of [-1,1]) {
                box(damp,u+side*1.87*dz,h-.135,v-side*1.87*dx,.26,.49,d/n-.006,0,atan2(dx,dz));
                if(j%17===7) {
                    const a=u+side*2.54*dz,b=v-side*2.54*dx;
                    w.lantern(a,soil(a,b),b,.87);
                }
            }
        }
        for(const side of [-1,1]) {
            const u=side*1.87*dz,v=-side*1.87*dx;
            barrier([x+u,y,z+v],[X+u,y+step*n,Z+v],ceil(d/2.34));
        }
    }
    for(const {x,z,y,open} of landings) {
        terrace(x-2,x+2,z-2,z+2,y);
        for(const [dir,u,v] of [['N',0,-1],['S',0,1],['W',-1,0],['E',1,0]]) {
            if(open.includes(dir)) continue;
            const corner=s=>[x+1.87*(u+s*v),y,z+1.87*(v-s*u)];
            barrier(corner(-1),corner(1),2);
        }
    }
    terrace(-56,-25,-2,5,16);
    terrace(-44,-40,5,8,16);
    terrace(26,34,-23,12,16,1.41);
    terrace(26,96,-29,-23,16,1.46);
    terrace(48,56,-34,-29,16);
    terrace(71,77,-35,-29,16);
    terrace(88,94,-38,-29,16);
    terrace(88,96,-43,-38,16);
    terrace(110,120,-43,-37,9.88);
    terrace(-42,-22,31,48,valleyLevel,1.38);
    terrace(-49,-42,31,35,valleyLevel);
    terrace(-49,-42,41,48,valleyLevel);
    terrace(22,32,40,44,valleyLevel);
    terrace(2,21,80,84,southLevel);
    for(const x of [-54.2,-45.41,-38.18,-28.47]) w.lantern(x,16,-1.34,.89);
    for(const x of [34,46,59,68,82,94]) w.lantern(x,soil(x,-22.24),-22.24,1.04);
    for(const x of [9.11,18.89]) w.lantern(x,southLevel,83.27,.91);
    // The path curves in a shallow S under the outermost row of posts.
    // A continuous mesh avoids overlapping flat stones on the inner bends.
    const pos=[],uv=[],idx=[];
    let length=0;
    curve.forEach(({x,z},i)=>{
        const a=curve[max(0,i-1)],b=curve[min(curve.length-1,i+1)];
        const dir=atan2(b.z-a.z,b.x-a.x);
        if(i) length+=hypot(x-a.x,z-a.z);
        for(const s of [-1,1]) {
            pos.push(x-1.56*s*sin(dir),valleyLevel+.014,z+1.56*s*cos(dir));
            uv.push(s*.64,length*.52);
        }
        const k=2*i;
        if(i) idx.push(k-2,k-1,k,k,k-1,k+1);
        if(i%14===5 && abs(x)<12) {
            const X=x-2.13*sin(dir), Z=z+2.13*cos(dir);
            w.lantern(X,soil(X,Z),Z,.92);
        }
    });
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    w.mesh(g,stone,false,true);
    return (x,z)=>{
        for(const r of flights) {
            const along=((x-r.x)*(r.X-r.x)+(z-r.z)*(r.Z-r.z))/r.d;
            if(along>=0 && along<=r.d && nearFlight(x,z,r)<=2)
                return r.y+r.step*ceil(along*r.n/r.d);
        }
        for(const [l,r,f,b,y] of grounds)
            if(x>=l && x<=r && z>=f && z<=b) return y;
        if(lane(x,z)<1.56) return valleyLevel+.014;
        return null;
    };
}
