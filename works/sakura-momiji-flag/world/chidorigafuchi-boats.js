import * as T from 'three';

const { PI, cos, sin } = Math;
const V = T.Vector3;
const cream = 0xfff5d8, brass = 0xb38c52, steel = 0x42464a;
const lock = [.873,.493,.095], handle = .404;
const skiff = { thwart:-.62, pin:-.26, rim:1.29 }, standard = { thwart:-1.13, pin:lock[2], rim:1 };
const plankProfiles = new WeakMap();

// Each moving part is a single indexed skin. Ring winding is from the
// keel up, over the rolled gunwale and back down inside the hull.
function workshop(w,thwart=standard.thwart) {
    const positions=[], colors=[], indices=[], boards=[];
    const pigment=new T.Color();
    function vertex(x,y,z,color,value=1) {
        positions.push(x,y,z);
        pigment.set(color);
        colors.push(pigment.r*value,pigment.g*value,pigment.b*value);
    }
    function loft(n,rows,sample) {
        for(let j=0;j<rows.length;j++) {
            const b=positions.length/3;
            for(let i=0;i<n;i++) {
                sample(rows[j],i,i*2*PI/n);
                if(j) {
                    const a=b+i,c=b+(i+1)%n;
                    indices.push(a-n,a,c-n,c-n,a,c);
                }
            }
        }
    }
    function lathe(color,x,y,z,rows,n=14,yaw=0) {
        loft(n,rows,([h,r,d=r,offset=0,value=1,shift=0],i,t)=>{
            const u=r*cos(t)+shift, v=d*sin(t)+offset;
            vertex(x+u*cos(yaw)+v*sin(yaw),y+h,z+v*cos(yaw)-u*sin(yaw),color,value);
        });
    }
    // Axis in local metres. Orient the oval blade normal along the stroke.
    function spar(color,start,end,rows,n=12) {
        const axis=new V().subVectors(end,start).normalize();
        const u=new V(0,0,1).cross(axis);
        if(u.lengthSq()<1e-6) u.set(1,0,0);
        u.normalize();
        const v=new V().crossVectors(u,axis);
        const p=new V();
        loft(n,rows,([f,r,d=r,value=1],i,t)=>{
            p.lerpVectors(start,end,f).addScaledVector(u,r*cos(t)).addScaledVector(v,d*sin(t));
            vertex(p.x,p.y,p.z,color,value);
        });
    }
    function plank(c,x,y,z,l,d,h) {
        if(!plankProfiles.has(w)) plankProfiles.set(w,new Map());
        const cache=plankProfiles.get(w), key=[l,d,h].join('/');
        if(!cache.has(key)) cache.set(key,w.chamferBoxGeo(l,h,d,{bevel:.004,segments:2}));
        const geo=cache.get(key);
        const base=positions.length/3, p=geo.attributes.position;
        boards.push({base,uv:geo.attributes.uv,seed:x*1.31+z*.79});
        for(let i=0;i<p.count;i++) {
            const dye=.82+.16*geo.attributes.normal.getY(i)+.03*sin(p.getZ(i)*178);
            vertex(x+p.getX(i),y+p.getY(i),z+p.getZ(i),c,dye);
        }
        for(const k of geo.index.array) indices.push(base+k);
    }
    function finish(roughness) {
        const geo=w.trackGeometry(new T.BufferGeometry());
        geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        // Moving craft never stamp their silhouettes onto the cached sun map.
        const material=new T.MeshStandardMaterial({vertexColors:true,roughness});
        if(boards.length) {
            const coords=new T.BufferAttribute(new Float32Array(2*positions.length/3),2);
            for(const {base,uv,seed} of boards) {
                for(let i=0;i<uv.count;i++) coords.setXY(base+i,1+seed%1+uv.getX(i),uv.getY(i)+seed);
            }
            geo.setAttribute('uv',coords);
            material.map=w.texture('wood',1,1,true);
            // A zero chart isolates the painted skin and bronze fittings
            // from the cedar grain. Bake soft contact under each thwart.
            material.onBeforeCompile=shader=>{
                shader.uniforms.thwart={value:thwart};
                shader.vertexShader='varying vec3 onBoat;\n'+shader.vertexShader
                    .replace('#include <begin_vertex>','#include <begin_vertex>\nonBoat=position;');
                shader.fragmentShader='uniform float thwart; varying vec3 onBoat;\n'+shader.fragmentShader
                    .replace('#include <map_fragment>',`
                        vec3 grain=texture2D(map,vMapUv).rgb*vec3(1.42,1.62,1.89);
                        float dz=min(min(abs(onBoat.z-thwart),abs(onBoat.z-.53)),abs(onBoat.z-1.5));
                        float ao=.58+.42*smoothstep(.03,.42,dz);
                        diffuseColor.rgb*=mix(vec3(1.),grain*mix(ao,1.,smoothstep(.13,.29,onBoat.y)),
                            step(.0001,vMapUv.x));`);
            };
        }
        // Side light from the two banks catches the lacquer and the edge of
        // the riders' coats. Keep the waterline and the inner bilge in shade.
        const grain=material.onBeforeCompile;
        material.onBeforeCompile=shader=>{
            grain.call(material,shader);
            shader.uniforms.bankLamps=w.lampMix;
            shader.fragmentShader='uniform float bankLamps;\n'+shader.fragmentShader
                .replace('#include <opaque_fragment>',`
                    vec3 worldNormal=normal*mat3(viewMatrix);
                    vec3 worldPos=cameraPosition-vViewPosition*mat3(viewMatrix);
                    vec3 peach=vec3(1.,.54,.33)*max(0.,dot(worldNormal,vec3(-.88,.43,.2)));
                    vec3 pearl=vec3(.86,.89,1.)*max(0.,dot(worldNormal,vec3(.86,.38,.34)));
                    float gloss=1.-roughness;
                    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
                    float fill=smoothstep(-.04,.24,worldPos.y)*smoothstep(.55,1.,bankLamps);
                    outgoingLight+=fill*(.095+gloss*.72)*(peach+pearl+vec3(.16))*
                        (diffuseColor.rgb+edge*(.038+.027*gloss));
                    #include <opaque_fragment>`);
        };
        return w.mesh(geo,material,false,true);
    }
    return {lathe,spar,plank,loft,vertex,finish,positions};
}

function dinghy(w,paint,layout) {
    const {lathe,spar,plank,loft,vertex,finish}=workshop(w,layout.thwart);
    const stations=[[0,-1.99],[.16,-1.92],[.45,-1.64],[.71,-1.16],[.844,-.56],
        [.865,.04],[.834,.69],[.739,1.28],[.602,1.82],[.537,1.88],[0,1.91]];
    const path=new T.CatmullRomCurve3(stations.concat(stations.slice(1,-1).reverse()
        .map(([x,z])=>[-x,z])).map(([x,z])=>new V(x,0,z)),true);
    const rim=path.getPoints(w.ultra?80:54);
    // [half beam, height amidships, lacquer, occlusion, sheer]
    loft(rim.length-1,[
        [0,-.27,steel],[.62,-.27,steel],[.74,-.17,paint,.36],[.826,-.022,paint,.53],
        [.844,.025,paint,.83],[.943,.21,paint],[.993,.325,paint],[.996,.345,paint,.82],
        [1.011,.348,steel],[1.021,.354,steel],[1.023,.365,steel],
        [1.024,.366,cream],[1.029,.372,cream],[1.029,.398,cream],[1.024,.407,cream],
        [1.012,.411,cream],[.953,.411,cream],[.939,.407,cream],
        [.934,.398,cream,.87],[.932,.379,cream,.82],[.922,.375,paint,.62],
        [.919,.354,paint,.59],[.913,.352,0xcdd9d8,.62],[.891,.298,0xcdd9d8,.81],
        [.744,.082,0xcdd9d8,.49,.35],[.718,.055,0xb3c2c5,.4,.24],
        [0,.052,0x53605f,.71,0]
    ],([r,y,c,ao=1,sheer=1],i)=>{
        const {x,z}=rim[i];
        const lift=layout===skiff?(z<0?.014:.005)*z*z:(z<0?.047:.023)*z*z;
        const worn=layout===skiff && c===0xcdd9d8;
        vertex(x*r,(y+sheer*lift)*layout.rim,z*(.5+.5*r),worn?0x7e6558:c,ao);
    });
    const bolt=(x,y,z)=>lathe(brass,x,y,z,[[0,.012],[.004,.012],[.007,0]],8);
    for(const [z,length] of [[layout.thwart,layout===skiff?1.47:1.21],[.53,1.53],[1.5,1.16]]) {
        plank(0x6a4331,0,.291,z,length*.93,.09,.092);
        for(const s of [-1,1]) {
            plank(0x5f3b2a,s*(length/2-.19),.179,z,.062,.163,.188);
            plank(0x765139,s*(length/2-.19),.239,z,.074,.217,.042);
            plank(s<0?0xae7652:0xbc865a,0,.352,z+s*.078,length,.15,.047);
            for(const a of [-1,1]) bolt(a*(length*.5-.084),.376,z+s*.078);
        }
    }
    for(let i=-6;i<=6;i++) {
        const d=3.03-.022*i*i;
        plank(i%2?0x825940:0x76533f,i*.088,.104,.09,.084,d,.026);
    }
    for(const s of [-1,1]) {
        const x=s*lock[0];
        const rise=lock[1]*(layout.rim-1);
        lathe(steel,x,.397+rise,layout.pin,[[0,.048],[.024,.048],[.038,.023],[.077,.023],[.08,0]]);
        for(const end of [-1,1]) {
            lathe(brass,x,.452+rise,layout.pin+end*.043,[[0,.013],[.071,.012],[.08,0]],8);
        }
        for(const z of [-1.43,1.78]) {
            const x=s*(z<0?.534:.568),y=layout===skiff?.543:z<0?.496:.475;
            lathe(steel,x,y,z,[[0,.031],[.029,.03],[.043,.017],[.071,.017],[.071,0]],10);
            spar(brass,new V(x,y+.061,z-.065),new V(x,y+.061,z+.065),
                [[0,0],[.04,.011],[.5,.016],[.96,.011],[1,0]],8);
        }
    }
    return finish(.38);
}

// The white pedal launch has a moulded cockpit and open-sided sun hood.
function swan(w) {
    const {lathe,spar,loft,vertex,finish}=workshop(w);
    const pearl=0xf0e3dc, blue=0x343039, rubber=0x1e2632, silver=0xa9adba;
    const oval=t=>Math.sign(t)*Math.pow(Math.abs(t),.65);
    loft(64,[
        [0,-.3,rubber],[.71,-.28,steel],[.86,-.08,blue],[.94,.06,pearl,.72],
        [.99,.21,pearl],[1,.28,blue],[1.012,.31,rubber],[1.015,.354,rubber],
        [1.015,.365,pearl],[1.014,.413,pearl],[1,.44,pearl],[.93,.48,pearl],
        [.86,.49,pearl],[.839,.47,pearl],[.78,.136,silver,.45],[0,.136,steel,.35]
    ],([scale,y,c,a=1],i,t)=>{
        const z=oval(sin(t));
        vertex(scale*.947*oval(cos(t))*(1+.078*z),y+.034*z*z,z*scale*1.83,c,a);
    });
    for(const side of [-1,1]){
        lathe(0xe8d6c7,0,0,side*.51,[[.12,.54,.21],[.29,.67,.235],[.36,.68,.242],[.38,0]],32);
        lathe(pearl,0,0,side*1.21,[[.33,.6,.49],[.48,.78,.53],[.64,.72,.49],
            [.73,.64,.41],[.795,.51,.28],[.823,0,0]],32);
        for(const edge of [-1,1]){
            lathe(pearl,edge*.799,0,side*.54,[[.42,.09,.417],[.56,.084,.405],
                [.59,.079,.38],[.59,0]],24);
        }
    }
    for(const side of [-1,1]) {
        const frame=new T.CatmullRomCurve3([
            [.77,.45,-1.32],[.73,1.26,-.934],[.69,1.464,-.734],
            [.68,1.535,-.499],[.68,1.535,.57],[.69,1.46,.82],
            [.73,1.302,1.014],[.77,.45,1.243]
        ].map(([x,y,z])=>new V(x*side,y,z)));
        // One bent aluminium tube. Carry its cross section continuously
        // around both shoulders of the arch to avoid gaps at the bends.
        const rings=frame.getPoints(36).map((p,i)=>{
            const u=frame.getTangent(i/36).multiplyScalar(.071+.049*Math.pow(cos(PI*i/36),8));
            return {p,u};
        });
        loft(12,rings,({p,u},i,t)=>{
            vertex(p.x+.054*cos(t),p.y-u.z*sin(t),p.z+u.y*sin(t),pearl);
        });
        const axis=new V(side,0,0);
        for(let j=0;j<2;j++) {
            const pin=new V(side*(.227+.165*j),.237,-.34);
            spar(steel,pin,pin.clone().add(axis),[[-.082,0],[-.08,.037],[.08,.037],[.082,0]]);
        }
    }
    loft(44,[[0,1.482,steel],[.93,1.482,pearl],[1,1.49,pearl],[1,1.547,pearl],
        [.97,1.582,pearl],[.75,1.636,pearl],[0,1.653,pearl]],([k,y,c],i,t)=>{
        vertex(.787*k*oval(cos(t)),y,.043+1.03*k*oval(sin(t)),c);
    });
    return finish(.29);
}

function riders(w,shirts,style,pedal,layout) {
    const {lathe,spar,loft,vertex,finish,positions}=workshop(w);
    const arms=[];
    function sleeve(coat,shoulder,elbow,wrist,moving) {
        // The softly bent elbow joins both halves of one sleeve. Each row
        // carries an elbow and wrist weight for following the rotating grip.
        const rows=[
            [-.264,.003,0,0],[-.231,.044,0,0],[-.127,.07,0,0],[.11,.077,.11,0],
            [.61,.067,.61,0],[.69,.072,.69,0],[.73,.068,.73,0],[.79,.069,.79,0],
            [.88,.07,.87,.012],[1,.068,.91,.05],[1.12,.067,.86,.14],[1.34,.063,.66,.34],
            [1.66,.054,.34,.66],[1.74,.059,.26,.74],[1.87,.049,.13,.87],[1.89,.052,.11,.89],
            [1.994,.049,0,1],[2,.006,0,1]
        ];
        const n=14, first=positions.length, upper=elbow.clone().sub(shoulder);
        const lower=wrist.clone().sub(elbow), pt=new V(),u=new V(),v=new V();
        const forward=upper.clone().normalize(), down=lower.clone().normalize();
        const axis=new V();
        loft(n,rows,([t,r,a,b],i,tau)=>{
            pt.copy(elbow).addScaledVector(t<1?upper:lower,t-1);
            axis.lerpVectors(forward,down,T.MathUtils.smoothstep(t,.71,1.29)).normalize();
            u.set(1,0,0).addScaledVector(axis,-axis.x).normalize();
            v.crossVectors(u,axis);
            const fold=sin(24*t+1.76*cos(tau))*.065+sin(5*tau+2*t)*.036;
            const radius=r*(1+fold);
            pt.addScaledVector(u,radius*cos(tau)).addScaledVector(v,radius*sin(tau));
            vertex(pt.x,pt.y,pt.z,coat,t===1.87?.56:.94+1.97*fold);
        });
        if(moving) arms.push({first,rows,n,base:positions.slice(first)});
    }
    for(const [index,coat] of shirts.entries()) {
        const first=positions.length, side=index?1:-1;
        const long=side>0 && !pedal;
        const rowing=!pedal && !index;
        const x=0, z=.545;
        const hair=long?0x55352c:0x2f2728;
        const high=long?(style<2?.915:.946):1.006, width=long?.179:.204;
        const skin=long?0xefbb93:0xd09978, trousers=long?0x725953:0x2d3441;
        // Tension folds radiate from the pulling shoulder. Offset each
        // waist crease on the bias, leaving the rolled collar smooth.
        const lean=layout===skiff?.009:.039*cos(style*1.97+side);
        loft(26,[[.373,.141,.105,0,.31],[.394,width,.153,0,.61],
            [.417,width+.01,.151,0,.85],[.437,width-.004,.139,0,.62],
            [.471,width,.145,0,1],[.539,width-.012,.13,-.012,.9],
            [.568,width-.019,.123,-.015,.67],[.587,width-.007,.133,-.015,1],
            [.613,width-.017,.126,-.018,.76],[.642,width-.015,.131,-.019,.96],
            [high-.187,width-.006,.135,-.023,.9],[high-.121,width+.006,.136,-.029,1],
            [high-.078,width,.127,-.04,.94],[high-.048,width-.028,.111,-.043,1],
            [high,.091,.084,-.052,.66],[high+.024,.094,.083,-.053,1],
            [high+.029,.056,.06,-.054,.47]],([h,r,d,offset,shade],i,t)=>{
                const u=cos(t), v=sin(t), f=(h-.373)/(high-.373);
                const roll=sin(7*t+f*4+side)*.06+sin(11*t-3*f)*.029;
                const crease=roll*Math.max(0,sin(f*PI));
                const bias=(side*u+.53*sin(t*3+f+side*2))*sin(f*PI)*.041;
                vertex(x+r*u*(1+crease)+f*lean,h+bias,z+offset+d*v*(1+crease),
                    coat,(shade+crease*1.88)*(1-.32*u*u));
            });
        // A folded cotton hood and its shaded underside on the front pair.
        if(!long && style<2) lathe(0x2c3140,x+lean,high,z+.077,[
            [-.194,0,0,.026,.35,.023],[-.168,.066,.042,.021,.59,.018],[-.135,.119,.041,.026,.83],
            [-.106,.135,.049,.03,.74],[-.073,.152,.051,.02,.99],[-.027,.126,.048,-.002,.89],
            [.005,.103,.047,-.024,.71],[-.024,0,0,-.04,.4]],18,.27*side);
        for(const s of [-1,1]) {
            const a=x+s*.083;
            const hip=new V(a,.464,z), knee=new V(a,.458,z-.39), foot=new V(a,.174,z-.334);
            spar(trousers,hip,knee,[[0,.086],[.78,.088],[.97,.08],[1.11,.062],[1.17,0]]);
            spar(trousers,knee,foot,[[-.14,.056],[.14,.074],[.86,.058],[.98,.064],[1,0]]);
            lathe(0x282328,a,.113,z-.329,[[0,0],[0,.064,.119,-.054],[.016,.064,.12,-.054],
                [.049,.062,.115,-.052],[.083,.059,.067,-.006],[.087,0]]);
            const shoulder=new V(x+lean+s*(width-.03),high-.096,z-.042);
            const pulling=rowing && (layout===standard || s>0);
            const elbow=new V(x+s*(pulling?.33:width+.042),pulling?.695:.626,z-(pulling?.1:.037));
            const wrist=pulling?new V(s*.49,.609,.128):new V(x+s*.07,pedal?.68:.557,z-(pedal?.401:.278));
            sleeve(coat,shoulder,elbow,wrist,pulling);
            if(!pulling) lathe(skin,wrist.x,wrist.y,wrist.z-.026,[[-.026,0],[-.017,.042,.057],
                [.012,.035,.057],[.029,0]],10);
        }
        // Both riders turn slightly towards the channel. Hairlines curve
        // behind the ears, leaving a simple profile without painted features.
        const yaw=layout===skiff?-.39:side*(.24+.19*sin(style+side)), headZ=z-.061, headX=x+lean;
        lathe(skin,headX,high,headZ,[[-.038,.057],[.064,.058,.059,-.013],
            [.081,.049,.073,-.047],[.107,.077,.094,-.026],[.167,.094,.102,-.011],
            [.223,.089,.105,-.003],[.282,.056,.069],[.297,0]],18,yaw);
        for(const s of [-1,1]) lathe(skin,headX+cos(yaw)*s*.092,high+.151,headZ-sin(yaw)*s*.092,
            [[-.03,0],[-.016,.016,.021],[.018,.014,.023],[.031,0]],8,yaw);
        lathe(skin,headX-sin(yaw)*.106,high+.139,headZ-cos(yaw)*.106,
            [[-.014,.004],[-.006,.013,.017],[.007,.011,.019],[.042,0]],10,yaw);
        function detail(c,u,v,h,r,d,l) {
            lathe(c,headX+cos(yaw)*u+sin(yaw)*v,high+h,headZ+cos(yaw)*v-sin(yaw)*u,
                [[-l,0],[0,r,d],[l,0]],10,yaw);
        }
        for(const s of [-1,1]){
            detail(0x382a28,s*.037,-.105,.167,.014,.005,.005);
            detail(hair,s*.037,-.101,.182,.022,.008,.004);
        }
        detail(0x955854,0,-.119,.108,.022,.005,.005);
        lathe(hair,headX,high,headZ,[[.06,.059,.034,.061,.43],[.107,.095,.065,.044,.58],
            [.171,.108,.086,.026,.89],[.205,.11,.116,.006],[.24,.107,.126,-.003],
            [.278,.089,.106,.005,.95],[.306,.056,.069,.004,1,.018],[.316,0,0,0,1,.022]],22,yaw);
        if(!pedal && (style%4===2 || long && style>0 && style%3===0)) {
            const scarf=long?0x8c4942:0x495064;
            lathe(scarf,headX,high,headZ,[[-.09,.139,.123,.019,.53],[-.064,.141,.127,.014],
                [-.046,.132,.132,0,.76],[-.031,.142,.136],[-.017,.128,.125,0,.82],
                [.026,.132,.129],[.037,.115,.119],[.027,.055,.055]],22,yaw);
        }
        if(!long && style%5===3) {
            lathe(0x413946,headX,high,headZ,[[.208,.121,.134],[.244,.118,.137],[.293,.105,.109],
                [.327,.073,.076],[.342,0]],20,yaw);
            lathe(0x302b37,headX,high+.216,headZ,[[-.009,.083,.081,-.115],
                [.002,.099,.086,-.121],[.008,0,0,-.119]],18,yaw);
        }
        if(long) {
            // Lock the roots into the crown and split the tapered ends.
            const tied=style===4, spread=tied?.53:1;
            lathe(hair,headX,high,headZ,[[-.235,0,0,.185,.4],[-.208,.079*spread,.029,.197,.48],
                [-.137,.098*spread,.035,.19,.7],
                [-.028,.101*spread,.044,.157,.88],[.089,.109*spread,.063,.074,.57],
                [.197,.094,.077,.038,.86]],18,yaw*.28);
            if(tied) lathe(0x8c4751,headX,high+.04,headZ+.116,[[0,.066],[.025,.067]],14);
            if(style===3) lathe(hair,headX,high+.24,headZ+.102,[[-.062,0],[0,.071],[.064,0]]);
            if(style<2) for(let k=-4;k<=4;k++) {
                const u=k*.024*spread, t=sin(k*2.4), r=.021+.004*t;
                lathe(hair,headX,high,headZ,[
                    [-.252+.019*t+.029*(k/4)**2,0,0,.197,.38,u*.89+.009*t],
                    [-.21+.016*t,r*.77,.014,.213,.49,u*.96-.012*t],
                    [-.174,r,.019,.217,.75,u-.009*t],
                    [-.092,r,.021,.221,1.13+.41*t,u],
                    [.021,r,.019,.162,.72,u-.007*t],
                    [.139,r,.025,.107,.91+.24*t,u*.88],
                    [.229,0,0,.081,.9,u*.65]],7,yaw*.28);
            }
        } else if(style<2) {
            for(let i=0;i<10;i++){
                const t=i*.628, u=.064*cos(t), v=.067*sin(t);
                lathe(hair,headX+u,high,headZ+v,[[.212,0],[.245,.043,.042,0,.93],
                    [.277,.031,.029,0,1.24+.37*cos(4*t),.009],[.304+.012*sin(t*3),0,0,-.007,1,.008]],7,yaw);
            }
        }
        // Both kinds of craft have a pair of facing seats.
        if(index) for(let j=first;j<positions.length;j+=3) {
            positions[j]*=-1;
            positions[j+2]=z+(pedal?-.51:layout.thwart)-positions[j+2];
        }
    }
    const body=finish(.89), pos=body.geometry.attributes.position;
    if(pedal) return {body};
    pos.setUsage(T.DynamicDrawUsage);
    function stroke(tilt,sweep) {
        const dx=(lock[0]-handle*cos(tilt)*cos(sweep))/body.scale.x-.49;
        const dy=lock[1]*layout.rim+handle*sin(tilt)-.602;
        const dz=layout.pin-lock[2]-handle*cos(tilt)*sin(sweep);
        pos.clearUpdateRanges();
        for(const [side,{first,rows,n,base}] of arms.entries()) {
            let p=0;
            for(const [,,a,b] of rows) {
                const x=(side || layout===skiff?dx:-dx)*(.52*a+b),y=dy*(.17*a+b),z=dz*(.87*a+b);
                for(let i=0;i<n;i++) {
                    pos.array[first+p]=base[p]+x;
                    pos.array[first+p+1]=base[p+1]+y;
                    pos.array[first+p+2]=base[p+2]+z;
                    p+=3;
                }
            }
            pos.addUpdateRange(first,p);
        }
        pos.needsUpdate=true;
    }
    return {body,stroke};
}

function oar(w,s,layout) {
    const {spar,finish}=workshop(w), pivot=new V(), axis=new V(s,0,0);
    const shaft=[[-.447,0],[-.439,.023],[-.34,.022],[-.309,.029],
        [-.12,.028],[-.113,.029,.029,.2],[.098,.029,.029,.19],[.109,.026],
        [1.031,.023]];
    const blade=[[1.156,.042,.021],[1.27,.069,.017],[1.57,.081,.014],[1.596,.074,.011],[1.601,0]];
    if(layout===skiff) {
        spar(0x79432f,pivot,axis,[...shaft,[1.055,0]]);
        spar(0xf9eee3,pivot,axis,[[1.02,.023],...blade]);
    } else spar(0xcb9051,pivot,axis,[...shaft,...blade]);
    spar(s>0?0xefbb93:0xd09978,pivot,axis,[[-.45,0],[-.429,.042,.048],
        [-handle,.046,.059],[-.369,.041,.042],[-.36,0]]);
    const o=finish(.55);
    o.position.set(s*lock[0],lock[1]*layout.rim,layout.pin);
    return o;
}

// The wake stays horizontal while its hull pitches. Only the narrow glints
// and contact shadow blend over the planar reflection; there is no second sea.
function wake(w,plane,phase,rate,moored) {
    const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        defines:moored?{MOORED:1}:{},
        uniforms:{time:w.clock,night:w.nightMix,phase:{value:phase},rate:{value:rate}},
        vertexShader:`
            varying vec2 point;
            void main() {
                point=position.xz;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec2 point;
            uniform float time, night, phase, rate;
            void main() {
                float stroke=phase+rate*time;
                vec2 q=vec2(abs(point.x),point.y);
                float ripple=sin(14.*point.y-2.8*time+5.*point.x);
                float r=length(q*vec2(1.,.405));
                float shade=.36*(1.-smoothstep(.63,1.12,r));
                #ifdef MOORED
                // Resting above the water, the blades shed no travelling wake.
                shade=.61*(1.-smoothstep(.78,1.27,r));
                float foam=.047*exp(-abs(r-1.08+.013*ripple)*28.);
                #else
                float s=point.y+1.35;
                float crest=q.x-.49-.415*s-.017*ripple-.033*sin(4.*q.y+time);
                float width=.017+.01*max(0.,s)+min(.055,fwidth(crest));
                float band=exp(-abs(crest)/width)+.36*exp(-abs(crest+.18)/width)
                    +.24*exp(-abs(crest+.41)/width);
                float spread=smoothstep(.3,2.,s)*(1.-smoothstep(2.5,8.8,s));
                float v=band*spread;
                shade+=.19*exp(-abs(crest+.09)/width)*spread;
                float foam=.37*v;
                // Annuli shed at each blade's submerged end.
                float age=fract((stroke-1.35)/6.283185);
                float d=length(q-vec2(2.31,.16+age*1.26));
                float ring=d-.05-age*1.56+.011*ripple;
                float ripples=exp(-abs(ring)*22.)+.62*exp(-abs(ring-.17)*21.)
                    +.26*exp(-abs(ring-.32)*19.);
                foam+=.27*ripples*(1.-age);
                #endif
                foam*=(.72+.26*ripple)*(1.-smoothstep(3.55,4.1,q.x));
                float alpha=shade+foam;
                vec3 light=mix(vec3(1.14,1.24,1.18),vec3(.104,.115,.137),night);
                gl_FragColor=vec4(light*foam/max(.001,alpha),alpha);
            }`
    });
    const obj=w.mesh(plane,mat,false,false);
    obj.renderOrder=3;
    return obj;
}

export function rowboats(w) {
    const hulls=[], parts=new Map();
    // Rigid parts share the same buffers and finish. Only the riders'
    // sleeves need a separate dynamic position buffer for each stroke.
    function part(key,make) {
        if(parts.has(key)) return parts.get(key).clone();
        const mesh=make();
        parts.set(key,mesh);
        return mesh;
    }
    const blue=0x2368e2, sky=0x2587cb, yellow=0xffbd05, orange=0xff6d26, white=0xffffff;
    const coats=[0x182433,0x2c2835,0x181521,0x433844,0x302b35,0x383c49];
    const plane=w.trackGeometry(new T.PlaneGeometry(8.4,10.5).rotateX(-PI/2).translate(0,.013,2.55));
    // Anchor x,z, heading, enamel, drift, beam, freeboard and length scales.
    // The five northern waterline marks are back-projected from View 01.
    const fleet=[
        [-4.64,-24.24,-1.41,orange,.065,.53,.845,.73],
        [-12.04,-41.49,-1.86,0xffc217,.12,.54,.9,.81],
        [6.29,-49.47,1.27,white,.14,.94,.94,.829],
        [-.69,-80.19,-1.44,0x1d74b6,.19,.58,.74,.56],
        [17.17,-74.57,-1.51,sky,.2,.54,.72,.54],
        // South of the landing, leave open water under the tower's reflection.
        [-.52,52,-2.72,blue,.63],
        [8.3,61.5,2.55,yellow,.49],
        [-6.95,19.8,-2.12,0xc9333b,.5]
    ].map(([x,z,yaw,paint,drift,beam=1,height=1,length=1],i)=>{
        const pedal=paint===white, boat=new T.Group();
        const north=z<0, layout=north?skiff:standard;
        boat.name=pedal?'Swan launch':'Rowboat';
        boat.scale.set(beam,height,length);
        hulls.push({boat,pedal,layout});
        const shirts=[coats[i%coats.length]];
        if(i<2) shirts.push(0xffe9d9);
        else if(i%7) shirts.push(pedal?0x917369:i===4 || i===5 ? 0xc8ba9f:coats[(i+3)%coats.length]);
        const crew=riders(w,shirts,i,pedal,layout);
        const shell=part(paint,()=>pedal?swan(w):dinghy(w,paint,layout));
        boat.add(shell,crew.body);
        let left,right;
        if(!pedal) {
            if(!north) left=part('port',()=>oar(w,-1,layout));
            right=part('starboard'+layout.pin,()=>oar(w,1,layout));
            if(north) {
                crew.body.scale.x=1.45;
            }
            if(left) boat.add(left);
            boat.add(right);
        }
        w.scene.add(boat);
        const phase=north?0:i*2.372, rate=north?.54+.08*i:1.58+.12*cos(i*3.4);
        const foam=wake(w,plane,phase,rate,north);
        foam.scale.set(beam,1,length);
        return t=>{
            const stroke=phase+rate*t, travel=t*(.12+.023*sin(phase))+.35*sin(phase);
            const along=drift*.96*sin(travel), across=drift*.23*sin(travel*2);
            const X=x-along*sin(yaw)+across*cos(yaw);
            const Z=z-along*cos(yaw)-across*sin(yaw);
            const heading=north?yaw+.021*sin(travel*2):yaw+.117*sin(travel*2)+.01*cos(stroke);
            boat.position.set(X,.011*sin(stroke),Z);
            boat.rotation.set(.005*cos(stroke),heading,.01*sin(.85*stroke),'YXZ');
            foam.position.set(X,0,Z);
            foam.rotation.y=heading;
            if(pedal) return;
            const tilt=north?.227+.022*sin(stroke):.257+.147*sin(stroke);
            const sweep=north?(i===1?-1.09:-.77)+.037*sin(stroke):.33*cos(stroke);
            if(left) left.rotation.set(0,sweep,tilt,'YZX');
            right.rotation.set(0,-sweep,-tilt,'YZX');
            crew.stroke(tilt,sweep);
        };
    });
    function update(t) { for(const move of fleet) move(t); }
    update.occupied=(x,y,z)=>y<1.8 && hulls.some(({boat,pedal,layout})=>{
        const dx=x-boat.position.x,dz=z-boat.position.z;
        const c=cos(boat.rotation.y),s=sin(boat.rotation.y);
        const u=(dx*c-dz*s)/boat.scale.x,v=(dx*s+dz*c)/boat.scale.z;
        return (Math.abs(u)<1.16 && Math.abs(v)<2.19) ||
            (y<.76 && !pedal && layout===skiff && Math.abs(u)<2.38 && v> -1.84 && v<.12) ||
            (y<.76 && !pedal && Math.abs(u)<2.64 && Math.abs(v-.095)<.74);
    });
    update.moorings=hulls.filter(({layout})=>layout===skiff).map(({boat})=>boat.position);
    update(0);
    return update;
}
