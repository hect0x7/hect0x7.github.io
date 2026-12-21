import * as T from 'three';

const {sin,cos,PI,abs,max,min} = Math;
const heading=.64, step=PI/2, eave=3.9, deck=4.28, landing=1.32, run=3.91/15, rise=(deck-landing)/16;
const treadSize=[2.05,rise-.003,run+.019];
const sides=[0,1,2,3], signs=[-1,1];
function point(j,u,y,v) {
    const a=heading+j*step, c=cos(a), s=sin(a);
    return [-5+c*u+s*v,y,-3-s*u+c*v];
}

// The eaves and the projecting gallery occlude the flood lamps. Evaluate
// those light pools in the hall's frame, including in the reflected camera.
function finishes(w,lampTone) {
    function surface(name,color,gain,roughness=.75,metalness=0) {
        const mat=w.mat(name,color,1,1,'benten');
        mat.roughness=roughness;
        mat.metalness=metalness;
        mat.normalScale.setScalar(name==='wood' ? .48 : .86);
        if(name==='stone') mat.defines.BENTEN_GRANITE=1;
        mat.onBeforeCompile=shader=>{
            shader.uniforms.lamps=w.lampMix;
            shader.uniforms.wash={value:new T.Vector3(...gain)};
            if(name==='stone') {
                shader.uniforms.stairMoss={value:w.texture('moss',1,1,true)};
                const varying='varying vec4 blockCoord;\n';
                shader.vertexShader=varying+shader.vertexShader;
                shader.fragmentShader=varying+'uniform sampler2D stairMoss;\n'+shader.fragmentShader;
            }
            shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
                #include <uv_vertex>
                #if defined(USE_INSTANCING) && defined(USE_MAP)
                    vec3 dim=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
                    #ifdef BENTEN_GRANITE
                        // The cheek wall uses unit boxes. The treads have bevels in metres.
                        blockCoord.xyz=length(dim-1.)>.001 ? position : position/vec3(${treadSize});
                        blockCoord.w=sin(dot(instanceMatrix[3].xyz,vec3(21.76,18.47,14.23)));
                    #endif
                    if(length(dim-1.)>.001) {
                        vec2 sz=abs(normal.x)>.65?dim.zy:abs(normal.y)>.65?dim.xz:dim.xy;
                        vec2 st=sz*uv;
                        vMapUv=(sz.x>sz.y?st.yx:st)+fract(instanceMatrix[3].xz*.89);
                    } else vMapUv+=fract(instanceMatrix[3].xz*.89);
                    vNormalMapUv=vRoughnessMapUv=vMapUv;
                #endif`);
            shader.fragmentShader=lampTone+'uniform float lamps; uniform vec3 wash;\n'+shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',`
                #include <emissivemap_fragment>
                vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix)+vec3(5.,0.,3.);
                mat2 rot=mat2(.802096,.597195,-.597195,.802096);
                p.xz=rot*p.xz;
                vec3 n=normal*mat3(viewMatrix);
                n.xz=rot*n.xz;
                vec2 q=abs(p.xz);
                vec2 bay=vec2(min(q.x,q.y),max(q.x,q.y));
                float outer=smoothstep(2.,2.65,bay.y);
                vec3 lightDir=normalize(vec3(sign(p.x)*1.5-p.x,-1.8,4.1-p.z));
                float face=max(0.,dot(n,lightDir));
                float side=max(0.,dot(n,normalize(vec3(-1.2,-.76,.38))));
                float front=smoothstep(.1,1.4,p.z-q.x*.71);
                float vignette=1.-.38*smoothstep(5.76,6.16,p.y)*(1.-outer);
                float under=mix(.58+.29*outer,1.,smoothstep(4.05,4.38,p.y));
                float spill=.084+.4*side+.099*outer+(.269+1.16*face)*front;
                vec3 delta=p-vec3(1.39,4.38,2.16);
                float wick=2.17/(.21+dot(delta,delta));
                vec3 bounce=vec3(1.,.58,.28)*wick*(.19+.91*max(0.,dot(n,-normalize(delta))));
                vec3 stairs=p-vec3(-1.24,3.43,4.32);
                float granite=1.65/(.28+dot(stairs,stairs));
                bounce+=vec3(1.,.63,.28)*granite*(.19+.96*max(0.,dot(n,-normalize(stairs))));
                #ifdef BENTEN_GRANITE
                    // Moisture collects at the foot of each riser, along the back
                    // of each tread and under the stones overhanging the cheek.
                    vec3 moss=texture2D(stairMoss,(p.xy+vec2(.91,.18)*p.z)*1.94).rgb;
                    float damp=texture2D(stairMoss,(p.xz+vec2(-.63,1.08)*p.y)*.73).g;
                    if(q.x<1.04 && p.z>2.82 && p.y<4.22) {
                        float edge=smoothstep(.53,1.,q.x);
                        float joint=.5+mix(blockCoord.y,blockCoord.z,smoothstep(.34,.8,n.y));
                        float flank=smoothstep(.61,.94,abs(n.x));
                        float sideJoint=min(.5-abs(blockCoord.y),1.2-2.4*abs(blockCoord.z));
                        joint=mix(joint,sideJoint,flank);
                        float crevice=1.-smoothstep(0.,.32,joint);
                        float growth=.45*crevice+(.43-.14*flank)*edge+.52*moss.g+.43*damp;
                        float pad=.86*smoothstep(1.02,1.44,growth);
                        vec3 mineral=diffuseColor.rgb*(.71+.104*blockCoord.w-.22*crevice);
                        diffuseColor.rgb=mix(mineral,moss*vec3(.103,.135,.053),pad);

                        // Bounced light from the stone lantern by the lower landing.
                        vec3 toro=vec3(1.15,2.22,7.19)-p;
                        float amber=(.41+1.69*max(0.,dot(n,normalize(toro))))/(.93+dot(toro,toro));
                        bounce+=vec3(1.,.438,.131)*(2.67*amber+.24);
                    }
                #endif
                float rake=max(0.,dot(n,normalize(vec3(-.4,-.62,.66))));
                vec3 pool=vec3(1.,.74,.61)*spill+bounce+(.041+.26*rake)*smoothstep(6.1,6.55,p.y);
                float openSky=smoothstep(6.62,6.785,p.y-.312*pow(clamp(bay.x/3.9,0.,1.),3.7)
                    -1.84*pow(1.-clamp(bay.y/3.9,0.,1.),1.68));
                vec3 blue=vec3(.49,.64,1.51)*(.22+.29*n.y+.2*rake);
                float glint=pow(max(0.,dot(n,normalize(vec3(.44,-.41,.77)))),9.);
                blue+=vec3(1.,.69,.22)*(glint*4.1+.17*rake)*smoothstep(8.52,8.85,p.y);
                totalEmissiveRadiance+=lanternWash(diffuseColor.rgb*wash*lamps*under*vignette*mix(pool,blue,openSky));`);
        };
        return mat;
    }
    const paper=surface('paper',0xf4cb88,[.09,.08,.07]);
    paper.emissive.setHex(0xffa241);
    paper.emissiveMap=paper.map;
    w.glow(paper,0,.77);
    return {
        red:surface('wood',0xef4927,[1.19,1.36,1.15],.49),
        dark:surface('wood',0xa32c19,[.82,.9,.85],.58),
        oak:surface('wood',0x5d2919,[.65,.59,.51]),
        paper, chalk:surface('plaster',0xffede0,[.76,.64,.71]),
        stone:surface('stone',0xb8b4ad,[.94,.85,.79]),
        sill:surface('stone',0x928d85,[.47,.47,.53]),
        tile:surface('tile',0x596076,[2.1,1.51,1.03],.64),
        edge:surface('tile',0x323236,[1.28,1.1,1.02],.49,.18),
        bronze:surface('tile',0x735942,[.92,.84,.72],.44,.52),
        gold:surface('tile',0xffca76,[1.72,1.42,1.04],.34,.56)
    };
}

export function hall(w,lampTone) {
    const m=finishes(w,lampTone);
    const box=(j,mat,x,y,z,a,b,d,pitch=0)=>w.box(mat,...point(j,x,y,z),a,b,d,pitch,heading+j*step);
    const beam=(j,mat,a,b,r,t=r,n=12)=>w.beam(mat,point(j,...a),point(j,...b),r,t,n);
    function block(j,u,z,size,base,top) {
        const [x,,v]=point(j,u,0,z);
        w.block(x,v,size,size,base,top);
    }
    // Cache by shared section, then send an entire group of like mouldings
    // in one draw. Their unit-scale transforms preserve metric UVs.
    const batches=new Map();
    function place(geo,mat,j,x,y,z,pitch=0) {
        if(!batches.has(geo)) batches.set(geo,{mat,poses:[]});
        const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,heading+j*step,0,'YXZ'));
        batches.get(geo).poses.push(pose.setPosition(...point(j,x,y,z)));
    }
    function turned(mat,x,y,z,profile,n=32) {
        const path=profile.map(([r,h])=>new T.Vector2(r,h));
        place(w.trackGeometry(new T.LatheGeometry(path,n)),mat,0,x,y,z);
    }

    // Foundation shoes, through-ties, joists and the open perimeter deck.
    for(const j of sides) {
        for(const x of [-2.65,-1.78,-.87,0,.87,1.78]) {
            box(j,m.sill,x,2.62,2.65,.42,1.16,.42);
            box(j,m.stone,x,3.19,2.65,.38,.1,.38);
            box(j,m.dark,x,3.69,2.65,.188,.98,.188);
            box(j,m.bronze,x,3.27,2.65,.199,.075,.199);
        }
        for(const [y,d,h] of [[3.51,.108,.098],[4.02,.213,.2]]) box(j,m.red,0,y,2.65,5.56,h,d);
        for(let k=-11;k<=11;k++) box(j,m.oak,k*.237,4.142,2.3,.07,.096,1.04);
        box(j,m.red,0,4.164,2.778,5.52,.099,.095);
    }
    box(0,m.sill,0,3.19,0,3.44,1.97,3.44);
    const floor=w.plankGeo(5.67,5.67/30-.003,.086,{segments:2});
    for(let k=0;k<30;k++) place(floor,m.dark,0,0,deck-.043,(k-14.5)*5.67/30);

    // Shikkui infill, latticed shutters, door leaf rails, escutcheons.
    const column=w.chamferBoxGeo(.198,2.21,.198,{bevel:.009});
    for(const j of sides) {
        const doors=j%2===0;
        for(const s of signs) {
            box(j,m.chalk,s*1.35,5.23,1.748,.91,1.96,.082);
            if(!doors) box(j,m.chalk,s*.452,5.25,1.746,.913,1.94,.095);
            else {
                box(j,m.paper,s*.44,5.248,1.746,.877,1.92,.054);
                for(let i=1;i<10;i++) box(j,m.oak,s*i*.088,5.26,1.792,.023,1.78,.038);
                for(let i=1;i<19;i++) box(j,m.oak,s*.44,4.33+i*.098,1.805,.88,.017,.019);
                for(const y of [4.35,4.72,5.95,6.17]) box(j,m.dark,s*.448,y,1.821,.882,.084,.065);
                box(j,m.dark,s*.038,5.25,1.822,.069,1.92,.078);
                box(j,m.bronze,s*.096,5.11,1.85,.084,.21,.035);
                beam(j,m.gold,[s*.096,5.04,1.892],[s*.096,5.18,1.892],.012);
                for(const y of [5.04,5.18]) beam(j,m.gold,[s*.096,y,1.86],[s*.096,y,1.9],.015);
                for(const y of [4.57,5.77]) {
                    box(j,m.bronze,s*.762,y,1.839,.215,.056,.019);
                    for(const u of [.694,.78]) beam(j,m.gold,[s*u,y,1.84],[s*u,y,1.857],.012);
                }
            }
        }
        for(const x of [-1.8,-.9,.9]) {
            place(column,m.red,j,x,5.365,1.8);
            box(j,m.bronze,x,4.35,1.8,.207,.135,.207);
            box(j,m.gold,x,4.416,1.8,.211,.014,.211);
            box(j,m.dark,x,6.097,1.8,.232,.059,.231);
            box(j,m.gold,x,6.069,1.8,.225,.011,.225);
        }
        box(j,m.red,0,4.327,1.813,3.59,.075,.14);
        box(j,m.red,0,6.19,1.824,3.82,.14,.19);
        box(j,m.chalk,0,6.31,1.762,3.55,.18,.132);
        box(j,m.dark,0,6.417,1.825,3.96,.11,.225);
        for(let i=-5;i<=5;i++) box(j,m.red,.307*i,6.32,1.85,.041,.13,.05);
        if(doors) {
            box(j,m.bronze,0,6.223,1.94,.352,.334,.054);
            box(j,m.gold,0,6.223,1.969,.319,.305,.012);
            box(j,m.oak,0,6.223,1.977,.294,.279,.013);
            for(let i=0;i<12;i++) {
                const u=.071*sin(i*PI/6), h=.071*cos(i*PI/6);
                beam(j,m.gold,[u*.53,6.223+h*.53,1.994],[u*1.36,6.223+h*1.36,1.991],.009,.021,8);
            }
            beam(j,m.gold,[0,6.223,1.98],[0,6.223,2.013],.033,.028,16);
        }
        for(let i=-9;i<=9;i++) block(j,i*.2,1.794,.24,4.23,6.5);
    }
    box(0,m.oak,0,6.46,0,4.25,.158,4.25);

    // Mitered rail corners, balusters and turned copper gibōshi.
    const knob=w.giboshiGeo(.8,16);
    const rail=w.profileRailGeo(5.53,.116,.082,{segments:2});
    const short=w.profileRailGeo(1.795,.116,.082,{segments:2});
    for(const j of sides) {
        const spans=j===0?[[-1.8485,1.795],[1.8485,1.795]]:[[0,5.52]];
        for(const [x,span] of spans) {
            place(j===0?short:rail,m.red,j,x,4.978,2.746);
            for(const y of [4.425,4.65]) box(j,m.red,x,y,2.746,span,.077,.078);
            const count=j?8:3;
            for(let i=1;i<count;i++) {
                const u=x+span*(i/count-.5);
                box(j,m.red,u,4.61,2.746,.069,.67,.069);
                box(j,m.dark,u,4.882,2.746,.095,.072,.092);
                box(j,m.bronze,u,4.329,2.746,.084,.106,.084);
            }
            for(let i=0;i<Math.ceil(span/.22);i++) {
                const u=x+span*((i+.5)/Math.ceil(span/.22)-.5);
                box(j,m.dark,u,4.535,2.746,.036,.19,.053);
            }
            for(let i=0;i<span;i+=.14) block(j,x-span*.5+i,2.746,.129,4.25,5.08);
        }
        for(const x of j?[-2.746]:[-2.746,-.951,.951]) {
            box(j,m.red,x,4.692,2.746,.143,.87,.143);
            box(j,m.bronze,x,4.35,2.746,.154,.159,.154);
            box(j,m.gold,x,4.425,2.746,.157,.012,.157);
            box(j,m.gold,x,5.115,2.746,.148,.013,.148);
            place(knob,m.bronze,j,x,5.12,2.746);
        }
    }

    // Sixteen risers. A granite cheek wall steps down with the flight.
    const tread=w.chamferBoxGeo(...treadSize,{bevel:.011,segments:2});
    for(let i=0;i<15;i++) {
        const y=deck-(i+1)*rise, z=2.84+(i+.5)*run;
        place(tread,m.stone,0,0,y-rise/2,z);
        // Stagger the joints below the nosing instead of carrying one
        // vertical joint from the top of each riser all the way to soil.
        const length=(i+1)*run, count=Math.ceil(length/.859);
        let start=0;
        for(let k=1;k<=count;k++) {
            const end=k===count?length:length*(k+.17*sin(i*2.93+k))/count;
            box(0,m.sill,0,y-1.5*rise,2.84+(start+end)/2,
                2.004+.012*sin(i*7+k*1.2),rise-.005,end-start-.006);
            start=end;
        }
    }
    box(0,m.sill,0,1.1,4.795,1.978,.44,3.91);
    const slope=Math.atan(rise/run), railStart=2.746;
    for(const s of signs) {
        const u=s*.951;
        for(const i of [3,6]) {
            const z=railStart+run*i, y=deck-rise*i;
            box(0,m.red,u,y+.376,z,.114,.754,.114);
            box(0,m.bronze,u,y+.059,z,.13,.126,.13);
            box(0,m.gold,u,y+.126,z,.132,.012,.132);
            if(i===6) place(knob,m.bronze,0,u,y+.748,z);
        }
        for(const h of [.42,.708]) box(0,m.red,u,deck-3*rise+h,railStart+3*run,.095,.084,6*run/cos(slope),slope);
        for(let i=0;i<=12;i++) block(0,u,railStart+run*i/2,.121,deck-rise*i/2-.2,deck-rise*i/2+.84);
    }

    // The tokyō step out below two tiers of purlins. Small white-painted
    // rafter ends read as a row of pin lights from the far shore.
    const lift=(x,z)=>6.76+1.84*max(0,1-z/eave)**1.68+.312*(abs(x)/eave)**3.7;
    for(const j of sides) {
        for(const x of [-1.8,-.9,0,.9,1.8]) {
            box(j,m.dark,x,6.456,1.91,.233,.186,.284);
            for(let i=0;i<3;i++) {
                const y=6.527+i*.118, z=1.96+i*.205, span=.31+i*.118;
                box(j,m.red,x,y,z-.151,.109,.096,.68);
                box(j,m.dark,x,y,z+.121,span,.078,.135);
                for(const s of signs) {
                    box(j,m.red,x+s*(span*.5-.066),y+.069,z+.12,.111,.073,.148);
                    box(j,m.chalk,x+s*(span*.5-.066),y+.079,z+.197,.068,.021,.009);
                }
                box(j,m.gold,x,y,z+.195,.04,.04,.015);
            }
        }
        box(j,m.red,0,6.834,2.493,5.26,.154,.177);
        box(j,m.oak,0,6.899,2.52,5.28,.083,.226);
        for(let k=-20;k<=20;k++) {
            const u=k*.184, z0=max(abs(u),2.29), z1=3.864;
            const y0=lift(u,z0)-.247, y1=lift(u,z1)-.223;
            const angle=Math.atan2(y0-y1,z1-z0);
            box(j,m.red,u,(y0+y1)/2,(z0+z1)/2,.072,.092,(z1-z0)/cos(angle),angle);
            box(j,m.chalk,u,y1,z1,.061,.072,.018,angle);
        }
        for(let i=-9;i<=9;i++) for(let k=0;k<=9;k++) {
            const u=i*.42, v=k*.42;
            if(abs(u)>v) continue;
            block(j,u,v,.6,6.36,lift(u,v)+.19);
        }
    }

    // One parametric roof quarter. A common pitch function carries all
    // the vertical rolls, lapped courses, soffits and swept hip mouldings.
    const sheets=new Map();
    function sheet(mat,nu,nv,sample,flip=false) {
        if(!sheets.has(mat)) sheets.set(mat,{xyz:[],uv:[],indices:[]});
        const {xyz,uv,indices}=sheets.get(mat);
        for(let k=0;k<=nv;k++) for(let i=0;i<=nu;i++) {
            const [x,y,z,s,t]=sample(i/nu,k/nv);
            const d=xyz.length/3, a=d-nu-2;
            xyz.push(x,y,z);
            uv.push(s,t);
            if(i&&k) {
                if(flip) indices.push(a,d,a+1,a,d-1,d);
                else indices.push(a,a+1,d,a,d,d-1);
            }
        }
    }
    sheet(m.oak,48,20,(u,t)=>{
        const z=.06+(eave-.06)*t,x=(2*u-1)*z;
        return [x,lift(x,z)-.168,z,x,z];
    });
    const courses=w.ultra?19:14, dx=eave/18/(w.ultra?8:6);
    for(let i=0;i<courses;i++) {
        // The concave pan and raised roll intersect each hip on the
        // diagonal. Roll frequency stays constant from verge to peak.
        const extent=Math.ceil((i+1.11)*eave/(courses+.08)/dx);
        function tile(u,t,edge=false) {
            const z=(edge?i+1.11:i+.08+1.03*t)*(eave/(courses+.08)),x=max(-z,min(z,(2*u-1)*extent*dx));
            const roll=max(0,cos(x/eave*36*PI));
            const h=lift(x,z)+.027*roll*roll+.009*t;
            return edge ? [x,h-.035*(1-t),z,x,t*.044] : [x,h,z,x*.76,z*.76];
        }
        sheet(m.tile,extent*2,2,tile,true);
        sheet(m.edge,extent*2,1,(u,t)=>tile(u,t,true));
    }
    for(const [mat,z,h0,h1] of [[m.dark,3.87,-.228,-.083],[m.edge,3.906,-.17,-.011],
        [m.bronze,3.917,-.148,-.126],[m.tile,3.921,-.066,.01]]) {
        sheet(mat,48,1,(u,t)=>{
            const x=(2*u-1)*z, y=h0+(h1-h0)*t;
            return [x,lift(x,eave)+y,z,x,y];
        });
    }
    for(const [mat,{xyz,uv,indices}] of sheets) {
        const g=w.trackGeometry(new T.BufferGeometry());
        g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        g.setIndex(indices);
        g.computeVertexNormals();
        for(const j of sides) place(g,mat,j,0,0,0);
    }
    for(const j of sides) {
        for(let i=-17;i<=17;i++) {
            const x=i*eave/18, y=lift(x,eave)-.01;
            beam(j,m.tile,[x,y,3.86],[x,y,3.946],.047,.047,12);
            beam(j,m.edge,[x,y,3.945],[x,y,3.95],.032,.032,12);
            beam(j,m.bronze,[x,y,3.95],[x,y,3.956],.013,.013,8);
        }
        for(let i=0;i<28;i++) {
            const at=(t,h)=>{
                const z=.116+3.867*t;
                return [z,lift(z,z)+.061*t**19+h,z];
            };
            for(const [mat,r,h] of [[m.dark,.098,-.17],[m.edge,.107,.047],[m.tile,.061,.138]]) {
                beam(j,mat,at(i/28,h),at((i+1)/28,h),r,r);
            }
        }
        const y=lift(3.983,3.983)+.117;
        beam(j,m.edge,[3.941,y,3.941],[4,y,4],.128,.128,20);
        beam(j,m.bronze,[4,y,4],[4.028,y,4.028],.071,.071,20);
        beam(j,m.gold,[4.028,y,4.028],[4.041,y,4.041],.043,.043,12);
        for(let i=0;i<15;i++) {
            const wire=t=>[3.83*t,10.544-3.341*t-.39*sin(PI*t),3.83*t];
            beam(j,m.bronze,wire(i/15),wire((i+1)/15),.006,.006,5);
        }
    }

    // Square reliquary, lotus, nine rings and the onion-shaped hōju.
    for(const [mat,y,span,h] of [[m.edge,8.535,.928,.182],[m.bronze,8.667,.709,.242],
        [m.gold,8.766,.764,.034],[m.edge,8.807,.812,.062]]) box(0,mat,0,y,0,span,h,span);
    for(const j of sides) for(const x of [-.232,0,.232])
        beam(j,m.gold,[x,8.686,.354],[x,8.686,.37],.048,.032,12);
    turned(m.bronze,0,8.811,0,[[0,0],[.29,0],[.29,.067],[.19,.121],[.242,.202],
        [.226,.269],[.113,.36],[.077,1.92],[.163,2.037],[.104,2.149],[0,2.16]]);
    for(let k=0;k<9;k++) {
        const r=.205-.011*k;
        turned(m.gold,0,9.18+k*.17,0,[[.066,0],[r*.9,.008],[r,.03],[r,.062],
            [r*.68,.095],[.07,.099]],24);
    }
    place(w.giboshiGeo(1.97,32),m.gold,0,0,10.766,0);
    block(0,0,0,.5,8.2,11.43);

    // Bronze incense brazier, feet, rolled rim and a bed of pale ash.
    const bx=-1.43,bz=2.32;
    turned(m.bronze,bx,deck,bz,[[0,0],[.216,0],[.21,.051],[.158,.079],[.103,.16],
        [.087,.389],[.145,.411],[.139,.475],[.203,.51],[.229,.579],[.223,.637],
        [.206,.674],[.241,.682],[.238,.709],[.19,.706],[.172,.65],[0,.59]]);
    beam(0,m.sill,[bx,4.898,bz],[bx,4.938,bz],.188,.188,24);
    for(const s of signs) {
        beam(0,m.gold,[bx+.201*s,4.838,bz],[bx+.268*s,4.956,bz],.017);
        beam(0,m.gold,[bx+.268*s,4.956,bz],[bx+.191*s,4.933,bz],.017);
        beam(0,m.oak,[bx+s*.034,4.926,bz],[bx+s*.061,5.083,bz],.006,.006,6);
    }
    block(0,bx,bz,.474,deck,5.056);
    for(const [geo,{mat,poses}] of batches) {
        const group=new T.InstancedMesh(geo,mat,poses.length);
        poses.forEach((pose,i)=>group.setMatrixAt(i,pose));
        group.castShadow=group.receiveShadow=true;
        w.scene.add(group);
    }
    return {incense:point(0,bx,5.084,bz)};
}
