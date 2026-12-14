import * as T from 'three';

const { abs, min, max, ceil, round, hypot, sin, cos, PI, atan2 } = Math;
const palette = new WeakMap();

// The floodlights at the foot of the tower rake the timber from below. Keep
// this contribution in scene-linear colour so the pond receives it too.
function finishes(w) {
    if (palette.has(w)) return palette.get(w);
    const origin = { value:new T.Vector3() };
    function finish(color, intensity, texture = 'wood') {
        const map = texture ? w.texture(texture,1,1,true) : null;
        const mat = new T.MeshLambertMaterial({color,map});
        if (texture==='tile') mat.defines={ KAWARA:1 };
        if (color===0xf4ca79) mat.defines={ GILT:1 };
        mat.onBeforeCompile = shader => {
            shader.uniforms.night=w.night;
            shader.uniforms.origin=origin;
            shader.uniforms.wash={ value:intensity };
            shader.vertexShader='varying vec3 offset; uniform vec3 origin;\n'+shader.vertexShader
                .replace('#include <uv_vertex>',`
                    #include <uv_vertex>
                    #if defined(USE_INSTANCING) && defined(USE_MAP)
                        // World-scaled grain follows the longest axis of each timber.
                        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
                        vec2 dims=abs(normal.x)>.7?size.zy:(abs(normal.y)>.7?size.xz:size.xy);
                        vec2 st=uv*dims;
                        #ifdef KAWARA
                            vMapUv=st;
                        #else
                            vMapUv=(dims.x>dims.y?st.yx:st)*.74+fract(instanceMatrix[3].xz*.73);
                        #endif
                    #endif`)
                .replace('#include <project_vertex>',`
                    #include <project_vertex>
                    offset=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz+cameraPosition-origin;`);
            shader.fragmentShader='varying vec3 offset; uniform float night,wash;\n'+shader.fragmentShader
                .replace('#include <emissivemap_fragment>',`
                    vec3 n=normalize(normal*mat3(viewMatrix));
                    vec3 lamp=normalize(vec3(offset.x,-max(3.,.61*offset.y),offset.z));
                    float face=max(0.,dot(n,lamp));
                    float lantern=.23+.81*face;
                    float tower=1.-smoothstep(13.,18.,length(offset.xz));
                    // Four groups of warm uplights, just outside the stairs.
                    vec2 p=abs(offset.xz);
                    float lamps=length(vec2(max(p.x,p.y)-9.,min(p.x,p.y)-4.8));
                    float pool=.37+.67*exp(-lamps*lamps/(9.+offset.y*.84));
                    float bay=.5+.5*cos(.71*offset.x+.69*offset.z);
                    float galleries=.078+.176*bay*exp(-.052*max(offset.y,0.));
                    float strength=mix(galleries,(.58+.56*smoothstep(6.,36.,offset.y))*pool,tower);
                    // The tips catch the beam. The recessed mortises and the
                    // leeward face of each bracket fall into amber shadow.
                    float rake=.5+.5*dot(n,normalize(vec3(-.83,-.42,.37)));
                    lantern*=mix(1.,.22+1.06*rake,tower);
                    #ifdef GILT
                        float gleam=pow(max(0.,dot(n,normalize(vec3(.32,-.56,.7)))),7.);
                        lantern=.095+.18*face+1.31*gleam+smoothstep(40.,43.,offset.y)*(.12+.61*rake);
                        totalEmissiveRadiance+=night*vec3(.67,.62,.31)*smoothstep(41.,44.,offset.y)*(.09+gleam);
                    #endif
                    #ifdef KAWARA
                        // Alternating concave pans and raised rolls, in metres on
                        // each pitch. Band-limit both courses at grazing angles.
                        vec2 tile=vMapUv*vec2(3.45,3.15);
                        vec2 aa=1.-smoothstep(vec2(.27),vec2(.94),fwidth(tile));
                        vec2 f=fract(tile);
                        float ridge=smoothstep(.63,.98,f.x)-smoothstep(.0,.19,f.x);
                        float seam=smoothstep(.0,.13,f.y);
                        float roll=pow(max(0.,cos(6.283*tile.x)),3.);
                        diffuseColor.rgb*=mix(1.,.97+.4*ridge+.87*roll,aa.x)*mix(1.,.51+.53*seam,aa.y);
                        lantern=.13+aa.x*.49*roll;
                        totalEmissiveRadiance+=night*vec3(.004,.011,.036)*(.41+roll)*(.4+.6*n.y);
                    #endif
                    totalEmissiveRadiance+=diffuseColor.rgb*(.139*(1.-night)+vec3(1.,.76,.214)*wash*night*strength*lantern);`);
        };
        return mat;
    }
    const colors = {origin, timber:finish(0x997358,5.6), oak:finish(0x684432,6.4),
        shadow:finish(0x422a21,4.8), cypress:finish(0xc7a477,3.87), white:finish(0xf7e4c9,2.8,'plaster'),
        stone:finish(0x9f9784,1.2,'stone'), ash:finish(0xc2bcae,1.55,'stone'),
        bronze:finish(0x4e4940,2.1,null), wire:finish(0x959fa8,1.28,null),
        lattice:finish(0x436459,1.62,null),oxide:finish(0x914123,4.65),
        gilt:finish(0xf4ca79,2.09,null), tile:finish(0x3f4858,1.18,'tile')};
    palette.set(w,colors);
    return colors;
}

// Local +Z is the front. Every course and step uses the same transform as
// the collision samples, even for the oblique view over the pond.
function structure(w,x,z,y,angle,scale) {
    const m=finishes(w), c=cos(angle), s=sin(angle);
    const point=(u,h,v)=>[x+scale*(u*c+v*s),y+scale*h,z+scale*(v*c-u*s)];
    const box=(mat,u,h,v,a,b,d,rx=0,ry=0,rz=0)=>
        w.box(mat,...point(u,h,v),a*scale,b*scale,d*scale,rx,angle+ry,rz);
    const rod=(mat,p,q,r)=>w.beam(mat,point(...p),point(...q),r*scale,r*scale,10);
    const side=(j,u,h,v)=>[[u,h,v],[v,h,-u],[-u,h,-v],[-v,h,u]][j];
    const member=(j,mat,u,h,v,a,b,d,rx=0,rz=0)=>box(mat,...side(j,u,h,v),a,b,d,rx,j*PI/2,rz);
    function solid(a,b,low,high) {
        const width=(a*abs(c)+b*abs(s))*scale, depth=(a*abs(s)+b*abs(c))*scale;
        const block=(l,r,f,g)=>w.block(x+(l+r)*.5,z+(f+g)*.5,r-l,g-f,y+low*scale,y+high*scale);
        if (min(abs(c),abs(s))<.001) return block(-width,width,-depth,depth);
        const rows=ceil(2*depth/.35), step=depth*2/rows;
        for(let i=0;i<rows;i++) {
            const f=-depth+step*i, g=f+step;
            const l=max(-width,min(s*f/c,s*g/c)-a*scale/abs(c),min(-c*f/s,-c*g/s)-b*scale/abs(s));
            const r=min(width,max(s*f/c,s*g/c)+a*scale/abs(c),max(-c*f/s,-c*g/s)+b*scale/abs(s));
            block(l,r,f,g);
        }
    }
    function foundation(a,b,n,run,rise,span=4.8) {
        const h=n*rise;
        box(m.stone,0,h*.5-.62,0,2*a-.14,h+.92,2*b-.14);
        box(m.ash,0,h-.09,0,2*a,.18,2*b);
        for(let j=0;j<4;j++) {
            const [u,v]=j%2?[b,a]:[a,b];
            for(let i=0;i<n;i++) {
                const top=h-i*rise;
                member(j,m.ash,0,top-.097,v+(i+.5)*run,span,.194,run-.006);
                member(j,m.stone,0,top*.5-.31,v+(i+.5)*run,span-.056,top+.24,run);
            }
            const count=round(1.15*u);
            for(let i=0;i<count;i++) member(j,i%3?m.stone:m.ash,
                u*((i+.5)*2/count-1),h*.5-.18,v-.055,2*u/count-.018,h-.02,.103);
        }
        return (X,Z)=>{
            const u=abs((X-x)*c-(Z-z)*s)/scale, v=abs((Z-z)*c+(X-x)*s)/scale;
            if(u<=a && v<=b) return y+h*scale;
            if(min(u,v)>span*.5) return;
            const d=max(u-a,v-b);
            if(d<n*run) return y+scale*(h-rise*Math.floor(d/run));
        };
    }

    // Four pitches share their exact hip curve. The shell, soffit, lip,
    // rafters, ridge ornaments and flight envelope all sample this function.
    const sheets=new Map();
    function sheet(mat,n,k,sample,flip,collision=false) {
        if(!sheets.has(mat)) sheets.set(mat,{xyz:[],uv:[],indices:[]});
        const {xyz,uv,indices}=sheets.get(mat);
        for(let j=0;j<=k;j++) for(let i=0;i<=n;i++) {
            const [u,h,v,S,T]=sample(2*i/n-1,j/k), idx=xyz.length/3;
            xyz.push(...point(u,h,v));
            uv.push(S*scale,T*scale);
            if(!i || !j) continue;
            const a=idx-n-2,b=a+1,d=idx-1;
            if(flip) indices.push(a,b,d,d,b,idx);
            else indices.push(a,d,b,b,d,idx);
            if(collision) {
                const corners=[a*3,b*3,d*3,idx*3];
                const l=corners.map(k=>xyz[k]), f=corners.map(k=>xyz[k+2]), heights=corners.map(k=>xyz[k+1]);
                w.block((max(...l)+min(...l))/2,(max(...f)+min(...f))/2,max(...l)-min(...l),max(...f)-min(...f),
                    min(...heights)-.73*scale,max(...heights)+.21*scale);
            }
        }
    }
    function roof(y,a,b,rise,start,ridge=0,gable=false,cutaway=false) {
        const H=(t,u)=>y+rise*(1-t)*(.36+.64*(1-t))+1.26*(abs(u)*t)**4;
        const hip=gable ? 4/9 : 0;
        const width=t=>ridge+(a-ridge)*max(0,t-hip)/(1-hip);
        for(let j=0;j<4;j++) {
            const cross=j%2, half=cross?b:a, dist=t=>cross?width(t):b*t;
            const span=t=>cross?b*t:width(t);
            const first=cross?max(hip,start):start;
            // The central bay of the Kondō's lower eaves lifts above a second
            // pair of shutters. Follow the same curve with every rafter tail.
            const profile=(t,u)=>H(t,u)+(cutaway&&!j ? 2.1*T.MathUtils.smoothstep(t,.5,.97)*
                (1-T.MathUtils.smoothstep(abs(u*span(t)),2.05,4.47)) : 0);
            const sample=(u,t,dy=0,extra=0)=>side(j,u*span(t),profile(t,u)+dy,dist(t)+extra);
            const count=2*ceil(half*1.05);
            for(const [mat,dy] of [[m.tile,0],[m.timber,-.44]]) {
                sheet(mat,count,cross&&gable?5:9,(u,v)=>{
                    const t=first+(1-first)*v;
                    return [...sample(u,t,dy),u*span(t),dist(t)];
                },dy<0,dy===0);
            }
            for(const [mat,lo,hi,extra] of [[m.oak,-.48,.04,0],[m.cypress,-.25,-.13,.018],[m.bronze,-.03,.08,.03]]) {
                sheet(mat,count,1,(u,v)=>[...sample(u,1,lo+(hi-lo)*v,extra),u*half,v*(hi-lo)],true);
            }
            // The rafter tails run parallel to one another, terminating at
            // either the hip timber or the inner purlin.
            const tails=round(2*half/.41);
            for(let i=0;i<tails;i++) {
                const dx=half*((i+.5)*2/tails-1);
                const t0=max(.656,(cross?0:hip)+(1-(cross?0:hip))*(abs(dx)-span(0))/(half-span(0)));
                const height=t=>profile(t,dx/span(t))-.537;
                const v=dist(1), h=height(1), dz=v-dist(t0), dy=h-height(t0);
                member(j,m.cypress,dx,h-dy/2,v-dz/2,.153,.224,hypot(dz,dy)+.06,-atan2(dy,dz));
                member(j,m.timber,dx,h,v+.04,.158,.225,.096);
            }
            for(let i=0;i<9;i++) {
                const t=first+(1-first)*i/9,t2=first+(1-first)*(i+1)/9;
                rod(m.bronze,sample(1,t,.05),sample(1,t2,.05),.17);
                rod(m.oak,sample(1,t,-.47),sample(1,t2,-.47),.24);
            }
            if(cross && gable) {
                // A framed triangular end closes the half-hip on each side.
                // The bargeboard follows the sweep of the upper tile courses.
                const end=(dx,h,d=0)=>side(j,dx,h,ridge+d);
                const edge=u=>H(abs(u)*hip,1);
                const sill=H(hip,1);
                sheet(m.white,24,1,(u,v)=>[...end(u*b*hip,sill-.43+v*(edge(u)-sill+.43)),
                    u*b*hip,v*(edge(u)-sill+.43)],true,true);
                for(const sign of [-1,1]) {
                    for(let k=0;k<8;k++) {
                        const segment=(u,dy)=>end(sign*u*b*hip,edge(u)+dy,.066);
                        rod(m.oak,segment(k/8,-.23),segment((k+1)/8,-.23),.255);
                        rod(m.bronze,segment(k/8,.04),segment((k+1)/8,.04),.186);
                    }
                    rod(m.oak,end(sign*b*hip*.67,sill),end(0,sill+(edge(0)-sill)*.66),.19);
                }
                for(let k=-2;k<=2;k++)
                    rod(m.timber,end(k*b*hip/3,sill),end(k*b*hip/3,edge(k/3)),k===0?.234:.132);
                member(j,m.timber,0,sill,ridge,2*b*hip+.42,.46,.51);
                member(j,m.bronze,0,sill+.27,ridge,2*b*hip+.52,.12,.55);
            }
            const tip=sample(1,1);
            rod(m.bronze,tip,sample(1,1,.51,.07),.126);
            rod(m.gilt,sample(1,1,.25),sample(1,1,.36,.12),.155);
            if(!ridge) {
                const bell=dy=>sample(1-.43/a,1,dy);
                rod(m.bronze,bell(-.34),bell(-1.31),.032);
                rod(m.gilt,bell(-1.21),bell(-1.42),.111);
                rod(m.bronze,bell(-1.41),bell(-1.48),.154);
                const [x,h,z]=point(...bell(0));
                w.block(x,z,.31,.31,h-1.49,h);
            }
        }
        if(gable) {
            box(m.bronze,0,y+rise+.19,0,ridge*2+.49,.64,.74);
            box(m.tile,0,y+rise+.49,0,ridge*2+.61,.22,.89);
            for(const s of [-1,1]) {
                box(m.bronze,s*ridge,y+rise+.49,0,.48,.98,.82,0,0,-s*.22);
                rod(m.tile,[s*(ridge-1.26),y+rise+.56,0],[s*(ridge+.34),y+rise+.86,0],.17);
            }
            solid(ridge+.41,.52,y+rise-.2,y+rise+1.02);
        }
        return {tip:y+1.26, seat:H(start,1)+.284};
    }
    function finish() {
        for(const [mat,{xyz,uv,indices}] of sheets) {
            const geo=new T.BufferGeometry();
            geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
            geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            w.mesh(geo,mat);
        }
    }
    return {m,point,box,rod,side,member,solid,foundation,roof,finish};
}

// Timber bays, plank doors, barred transoms and three successive sets of
// bearing blocks. The projecting arms carry the continuous outer purlins.
function storey(build,a,b,base,eaves,width,rise,upper=false,hall=false) {
    const {m,box,member,rod,side,solid}=build;
    const lintel=eaves-2.32, clear=lintel-base;
    const expansion=hall?1.29:2.33;
    const crown=t=>rise*(1-t)*(.36+.64*(1-t));
    const top=eaves+crown(b/width)-.065;
    box(upper?m.timber:m.shadow,0,(top+base)/2,0,2*a,top-base,2*b);
    solid(a+.35,b+.35,base,top);
    solid(a+expansion+.32,b+expansion+.32,lintel-.14,eaves+.61);
    for(let j=0;j<4;j++) {
        const [half,depth]=j%2?[b,a]:[a,b], count=hall ? (a>12?7:5)-2*(j%2) : 3;
        const bay=2*half/count;
        const beam=(mat,u,h,v,A,H,B,rx,rz)=>member(j,mat,u,h,depth+v,A,H,B,rx,rz);
        const post=(mat,u,h1,h2,r)=>rod(mat,side(j,u,h1,depth+.04),side(j,u,h2,depth+.04),r);
        for(let i=0;i<count;i++) {
            const u=bay*(i-count*.5+.5), col=u-bay/2;
            const door=(abs(u)<.1 || hall && a>12 && !j && abs(u)<bay*1.1) && !upper;
            const plaster=hall && !door && (upper || abs(u)>bay*1.25);
            const frame=clear*.8, width=bay-.46;
            beam(hall?m.white:m.timber,u,base+clear*.5,.025,width+.21,clear,.075);
            if(!plaster) beam(door?m.oak:m.shadow,u,base+frame/2,.096,width+.038,frame,.092);
            if(door && !j && hall==='kodo') {
                // Bronze diamond screens above the square grilles of the
                // Kōdō. Clip the diagonal rails to the jambs and transom.
                const r=width*.41, h=frame*.58;
                beam(m.shadow,u,base+frame*.5,.141,2*r,frame,.082);
                for(const s of [-1,1]) {
                    beam(m.oxide,u+s*(r+.13),base+frame*.5,.22,.307,frame,.252);
                    for(let k=-10;k<=10;k++) {
                        const intercept=k*(r+h*.5)/10;
                        const l=max(-r,-h*.5-intercept),end=min(r,h*.5-intercept);
                        if(end-l<.01) continue;
                        const mid=(l+end)/2;
                        beam(m.lattice,u+s*mid,base+frame-h*.5+mid+intercept,.21,
                            (end-l)*Math.SQRT2,.036,.047,0,s*PI/4);
                    }
                }
                for(let k=-11;k<=11;k++)
                    beam(m.oak,u+k*r/11,base+(frame-h)/2,.21,.055,frame-h,.061);
                for(let k=0;k<=9;k++)
                    beam(m.oak,u,base+(frame-h)*k/9,.24,2*r,k===9?.16:.044,.079);
            } else if(door) {
                for(let d=-4;d<4;d++) beam(m.oak,u+(d+.5)*width/8,
                    base+frame/2,.148,width/8-.015,frame-.07,.077);
                for(const s of [-1,1]) {
                    beam(m.timber,u+s*.035,base+frame/2,.206,.055,frame,.11);
                    for(const k of [.13,.86]) {
                        const h=base+frame*k;
                        beam(m.bronze,u+s*width*.375,h,.205,width*.27,.16,.063);
                        beam(m.bronze,u+s*width*.27,h,.205,.095,.274,.08);
                        for(const d of [.27,.4]) beam(m.gilt,u+s*width*d,h,.249,.055,.056,.034);
                    }
                    beam(m.bronze,u+s*.17,base+frame*.48,.202,.19,.38,.074);
                    beam(m.gilt,u+s*.17,base+frame*.5,.249,.094,.112,.066);
                }
                const louver=(clear-frame)*.71;
                for(let j=-6;j<=6;j++) beam(m.oak,u+j*width/14,base+frame+louver*.47,.09,.058,louver,.092);
                beam(m.timber,u,base+frame+.96*louver,.12,width,.117,.163);
            } else if(plaster) {
                beam(m.timber,u,base+clear*.31,.101,bay,.19,.165);
                if(upper) for(let k=-5;k<=5;k++) {
                    beam(m.oak,u+k*width/13,base+clear*.557,.11,.08,clear*.42,.16);
                }
            } else {
                for(let d=-3;d<=3;d++)
                    beam(m.oak,u+d*width/8,base+frame*.5,.174,.092,frame,.119);
                beam(m.timber,u,base+frame*.49,.208,width,.115,.14);
            }
            beam(m.oak,u,base+frame,.14,bay,.18,.26);
            const radius=hall&&a>12?.38:.288;
            post(hall==='kodo'?m.oxide:hall?m.timber:m.oak,col,base,lintel+.31,radius);
            for(const h of [base+.14,lintel-.27]) post(m.bronze,col,h-.08,h+.081,radius+.021);
            // The outermost arm turns diagonally at the corner.
            for(let k=0;k<3;k++) {
                const h=lintel+.39+k*.686, ext=expansion*(k+1)/3;
                const start=ext-expansion/3;
                beam(m.timber,col,h,start,.48,.33,.52);
                beam(m.cypress,col,h+.246,start,.32,.21,2*expansion/3+.47);
                beam(m.oak,col,h+.457,ext,1.06+.17*k,.24,.33);
                for(const s of [-1,1])
                    beam(m.timber,col+s*(.4+.08*k),h+.62,ext,.221,.137,.39);
                if(!i) {
                    const corner=side(j,-half-start*.5-ext*.5,h+.25,depth+start*.5+ext*.5);
                    box(m.cypress,...corner,.405,.33,expansion*.48+.48,0,j*PI/2-PI/4);
                    beam(m.timber,-half-ext,h+.53,ext,.61,.35,.61);
                }
            }
            if(!hall) {
                beam(m.timber,u,lintel+.49,.37,.51,.48,.64);
                for(const s of [-1,1])
                    beam(m.cypress,u+s*.408,lintel+.734,.37,.954,.15,.34,0,s*.45);
                beam(m.cypress,u,lintel+1.48,1.28,.39,.91,.43);
                beam(m.gilt,u,lintel+1.31,1.475,.17,.19,.084);
            }
        }
        const cornice=crown((b+expansion)/width)-.35;
        if(cornice>.26) beam(m.oak,0,eaves+cornice*.5+.12,expansion,2*(half+expansion),cornice-.2,.24);
        for(const [h,v,H,D,mat] of [[base+.113,.178,.196,.23,m.timber],[lintel,.08,.48,.56,m.oak],
            [lintel+.22,.18,.088,.58,m.cypress],[lintel+.99,expansion/3,.23,.295,m.timber],
            [lintel+1.68,2*expansion/3,.215,.29,m.oak],[eaves+.04,expansion,.51,.46,m.timber]])
            beam(mat,0,h,v,2*(half+v)+.55,H,D);
    }
}

function gallery(build,half,h) {
    const {m,box,member,solid}=build;
    box(m.oak,0,h-.233,0,2*half,.466,2*half);
    solid(half,half,h-.49,h+.88);
    for(let j=0;j<4;j++) {
        const v=half-.124;
        for(let i=0;i<9;i++) {
            const r=i%3?.102:.176;
            member(j,m.timber,v*(2*i/9-1),h+.409,v,r,.848,r);
        }
        for(const [dy,r] of [[-.172,.178],[.21,.09],[.74,.144]])
            member(j,m.cypress,0,h+dy,v+.055,half*2+.113,r,.18);
    }
}

// The sōrin is turned as one profile so even close aerial views see the
// underside of all nine discs and the lotus mouldings below the jewel.
function finial(w,build) {
    const {m,point,rod,box,solid}=build;
    const profile=[[0,41.16],[.8,41.16],[.96,41.74],[.98,41.97],[.81,42.15],[.52,42.35],
        [.86,42.58],[.83,42.7],[.53,42.89],[.27,43]];
    for(let i=0;i<9;i++) {
        const h=43.23+.84*i,r=.907-.047*i;
        profile.push([.235,h-.184],[r*.56,h-.106],[r,h],[r,h+.139],[r*.65,h+.195],[.235,h+.218]);
    }
    profile.push([.193,50.36],[.55,50.58],[.55,50.73],[.145,50.95],[.145,52.64],
        [.486,52.94],[.465,53.08],[.216,53.26],[.158,53.57],[.335,53.81],[.295,54.07],
        [.128,54.23],[.237,54.48],[.184,54.67],[0,55]);
    const geo=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),24);
    const mast=w.mesh(geo,m.gilt);
    mast.position.set(...point(0,0,0));
    for(let j=0;j<8;j++) {
        const a=PI*j/4;
        const p=(r,h)=>[r*cos(a),h,r*sin(a)];
        rod(m.gilt,p(.72,42.73),p(.421,50.63),.04);
        rod(m.gilt,p(.195,50.56),p(.482,51.07),.057);
        rod(m.gilt,p(.482,51.07),p(.482,52.41),.057);
        rod(m.gilt,p(.482,52.41),p(.16,53.09),.057);
    }
    box(m.bronze,0,41.26,0,2.56,.52,2.56);
    box(m.gilt,0,41.54,0,2.43,.23,2.43);
    solid(1.29,1.29,40.93,41.69);
    solid(.99,.99,41.66,50.4);
    solid(.5,.5,50.38,55);
}

export function pagoda(w,x,z,y,angle=0) {
    const build=structure(w,x,z,y,angle,1);
    const {m,foundation,roof,finish,rod,side,point}=build;
    m.origin.value.set(x,y,z);
    const ground=foundation(7.4,7.4,6,.4,.181);
    const heights=[8.18,14.42,21.06,27.62,34.12];
    const wall=i=>5.1-.4*i;
    let last,base=1.086;
    for(let i=0;i<5;i++) {
        const h=heights[i];
        const a=wall(i), width=11.28-.475*i, rise=i===4?7.62:7.25;
        if(i) gallery(build,a+1.08,base);
        storey(build,a,a,base,h,width,rise,i>0);
        // Terminate each pitched tile course below the next gallery, leaving
        // clearance for the ridge rolls beneath the level perimeter deck.
        const {tip,seat}=roof(h,width,width,rise,i===4?0:(wall(i+1)+.905)/width);
        if(last) for(let j=0;j<4;j++) {
            rod(m.wire,side(j,...last),side(j,width,tip,width),.087);
            for(let k=0;k<5;k++) {
                const t=(k+.5)/5, d=last[0]+t*(width-last[0]);
                const [x,h,z]=point(...side(j,d,last[1]+t*(tip-last[1]),d));
                w.block(x,z,.266,.266,h-.72,h+.72);
            }
        }
        base=seat;
        last=[width,tip,width];
    }
    finial(w,build);
    finish();
    return {ground};
}

// A small lakeside sub-temple. The plaster transoms, exposed rafter tails
// and sliding cedar screens wrap around the visible return of the building.
function lodge(w,y) {
    const {m,box,member,roof,solid,foundation,finish}=structure(w,25.3,14,y,-.76,1);
    const ground=foundation(5.44,3.14,2,.31,.18,2.47);
    solid(5.12,2.89,.36,5.49);
    box(m.shadow,0,2.94,0,10.1,5.16,5.62);
    for(let side=0;side<4;side++) {
        const half=side%2 ? 2.79:5.02, front=side%2 ? 5.02:2.79;
        const count=side%2 ? 3:5, bay=half*2/count;
        const beam=(material,u,h,v,a,b,d)=>member(side,material,u,h,front+v,a,b,d);
        beam(m.white,0,3.91,.037,2*half,1.03,.13);
        for(let i=0;i<count;i++) {
            const u=(i+.5)*bay-half;
            beam(m.timber,u-bay*.5,2.48,.15,.19,4.36,.29);
            const screen=i===1 || i===count-2;
            beam(screen?m.shadow:m.oak,u,1.91,.04,bay-.14,2.79,.11);
            for(let j=-5;j<=5;j++)
                beam(screen?m.timber:m.shadow,u+j*bay/12,1.91,.134,screen?.048:.016,2.73,.048);
            if(screen) for(let k=0;k<7;k++) beam(m.timber,u,.61+k*.421,.164,bay-.18,.044,.085);
        }
        for(const h of [.51,3.34,4.36,4.74]) beam(m.oak,0,h,.15,2*half+.43,.18,.29);
        for(let i=0;i<2*count;i++) beam(m.timber,(i+.5)*bay*.5-half,4.57,.22,.23,.37,.51);
    }
    roof(5.29,6.33,4.12,2.91,0,3.71,true);
    finish();
    return {ground};
}

function hall(w,x,z,y,scale=1,kind='annex') {
    const build=structure(w,x,z,y,PI,scale);
    const {m,foundation,roof,box,solid,finish}=build;
    let ground;
    if(kind==='kondo') {
        ground=foundation(17,11.8,6,.44,.17,11.4);
        storey(build,15,9.82,1.02,8.87,13.72,6.25,false,true);
        roof(8.87,19.65,13.72,6.25,.43,6.4,false,true);
        storey(build,12.46,7.53,9.22,15.93,12.7,8.28,true,true);
        roof(15.93,18.32,12.7,8.28,0,10.82,true);
        box(m.shadow,0,8.78,10.53,5.08,3.18,1.54);
        solid(2.55,11.35,7.16,10.38);
        for(const s of [-1,1]) {
            box(m.timber,s*1.08,8.84,11.34,2.08,2.52,.15);
            box(m.oak,s*2.27,8.83,11.43,.27,2.79,.27);
            for(const h of [7.91,9.74]) box(m.bronze,s*1.82,h,11.48,.76,.15,.08);
        }
        for(const h of [7.42,10.19]) box(m.oak,0,h,11.42,5.24,.23,.29);
    } else if(kind==='kodo') {
        ground=foundation(18.25,11.23,5,.43,.164,12.3);
        storey(build,16.1,9.36,.82,8.53,13.45,8.49,false,kind);
        roof(8.53,20.42,13.45,8.49,0,12.2,true);
    } else {
        ground=foundation(10,5.7,4,.4,.17);
        storey(build,8.43,4.24,.68,5.96,7.5,3.87,false,true);
        roof(5.96,12,7.5,3.87,0,6.62,true);
    }
    finish();
    return {ground};
}

// A three-bay gate: leave the timber leaves folded back against the returns
// so each bay actually opens onto the road across the moat.
function gate(w,x,z,y,angle,scale) {
    const {m,box,point,rod,solid,roof,finish}=structure(w,x,z,y,angle,scale);
    function post(u,v) {
        const [px,,pz]=point(u,0,v);
        w.block(px,pz,.93*scale,.93*scale,y-.31,y+6.57*scale);
        box(m.stone,u,.04,v,1,.4,1);
        rod(m.oak,[u,.16,v],[u,6.68,v],.398);
        for(const h of [.31,4.87]) rod(m.bronze,[u,h,v],[u,h+.22,v],.427);
        for(let k=0;k<3;k++) {
            const h=5.48+.402*k;
            box(m.timber,u,h,v,1.02+.74*k,.217,.35);
            box(m.timber,u,h+.057,v,.42,.26,1.2+.63*k);
            for(const s of [-1,1]) box(m.oak,u+s*(.34+k*.26),h+.18,v,.32,.19,.43);
        }
    }
    for(const s of [-1,1]) {
        for(const u of [s*7.52,s*2.76]) {
            for(const v of [-2.6,0,2.6]) post(u,v);
            box(m.oak,u,5.17,0,.6,.48,7.47);
            box(m.timber,u,2.48,1.32,.24,4.79,2.61);
            for(const v of [.59,1.04,1.49,1.94]) box(m.oak,u,2.54,v,.266,4.6,.056);
            for(const h of [.46,2.52,4.56]) box(m.bronze,u,h,1.32,.277,.187,2.59);
            const [px,,pz]=point(u,0,1.32);
            w.block(px,pz,(angle?2.62:.3)*scale,(angle?.3:2.62)*scale,y,y+4.93*scale);
        }
        for(const h of [5.11,6.04,6.68]) box(m.oak,0,h,s*2.6,17.65,.358,.54);
        box(m.white,0,5.61,s*2.61,15.01,.97,.192);
        for(let i=-13;i<=13;i++) box(m.timber,i*.542,5.61,s*2.74,.11,.91,.17);
        box(m.white,s*7.58,2.84,0,.26,5.54,5.2);
        box(m.oak,s*7.58,1.19,0,.38,.22,5.2);
        const [px,,pz]=point(s*7.58,0,0);
        w.block(px,pz,(angle?5.2:.38)*scale,(angle?.38:5.2)*scale,y,y+5.73*scale);
    }
    for(let i=-13;i<=13;i++) box(m.timber,i*.62,6.49,0,.17,.34,7.64);
    box(m.oak,0,6.83,0,16.4,.59,6.5);
    solid(8.79,3.71,4.89,7.31);
    roof(7.17,10.58,5.97,5.26,0,6.48,true);
    finish();
}

// Tsuiji-bei: stone footing, white lime render, five horizontal suji and
// two pitches of dark kawara. The voids are also used by the collision mesh.
function enclosure(w,y) {
    const m=finishes(w);
    function wall(axis,u,v,t) {
        const center=(u+v)*.5, d=v-u;
        const x=axis?t:center, z=axis?center:t;
        const bar=(mat,h,H,b,offset=0,tilt=0)=>w.box(mat,x+(axis?offset:0),y+h,z+(axis?0:offset),
            d,H,b,tilt,axis?PI/2:0);
        bar(m.stone,.13,.7,.98);
        bar(m.ash,.52,.14,1.03);
        bar(m.white,1.54,1.93,.783);
        for(let k=0;k<5;k++) bar(m.ash,1.53+.115*k,.043,.816);
        bar(m.oak,2.51,.16,.91);
        bar(m.timber,2.64,.139,1.24);
        for(const s of [-1,1]) bar(m.tile,2.803,.146,.91,s*.405,.345*s);
        bar(m.bronze,3.01,.199,.29);
        bar(m.tile,3.144,.094,.37);
        w.block(x,z,axis?.98:d,axis?d:.98,y-.18,y+2.67);
        w.block(x,z,axis?1.72:d,axis?d:1.72,y+2.51,y+3.2);
    }
    wall(0,-57.4,43,-96);
    wall(0,59,159.4,-96);
    wall(0,-57.4,159.4,120);
    wall(1,-96,-13.75,-57);
    wall(1,-6.25,52,-57);
    wall(1,62,120,-57);
    wall(1,-96,120,159);
    gate(w,51,-96,y,0,1.012);
    gate(w,-57,57,y,PI/2,.642);
    gate(w,-57,-10,y,PI/2,.486);
    // Smaller courts west of the central axis frame the Miei-dō precinct.
    wall(1,-72,-16,93);
    wall(1,-8,53,93);
    wall(1,61,104,93);
    for(const z of [-72,104]) wall(0,93,149,z);
    wall(1,-72,104,149);
    wall(0,93,116,16);
    wall(0,126,149,16);
}

export function precinct(w,y) {
    enclosure(w,y);
    // South to north: Nandaimon, Kondō, Kōdō, Jikidō on one axis.
    return [
        pagoda(w,7,-55,y,-.36),
        lodge(w,y),
        hall(w,51,-41,y,1,'kondo'), hall(w,51,12,y,1,'kodo'),
        hall(w,51,73,y,1.38),
        hall(w,121,75,y,1.17), hall(w,120,41,y,.84),
        hall(w,120,-37,y,1.19), hall(w,-28,79,y,.72)
    ];
}
