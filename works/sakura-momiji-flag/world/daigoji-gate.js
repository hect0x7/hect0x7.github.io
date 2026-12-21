import * as T from 'three';

const sides=[-1,1], {abs,sin,cos,PI}=Math;

function finishes(w) {
    // Keep the grain in metres across the full run of wall. Lantern light
    // falls off on both faces of the gate and the projecting rafter ends.
    function finish(type,color,roughness=.82,metalness=0) {
        const mat=w.mat(type,color,1,1,'daigoji-court');
        mat.roughness=roughness;
        mat.metalness=metalness;
        mat.normalScale.setScalar(metalness?.18:type==='stone'?.97:.63);
        mat.onBeforeCompile=shader=>{
            shader.uniforms.courtLamps=w.lampMix;
            shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
                #include <uv_vertex>
                #ifdef USE_INSTANCING
                    vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
                    vec2 dim=abs(normal.y)>.67?span.xz:abs(normal.x)>.67?span.zy:span.xy;
                    vec2 chart=dim*uv;
                    vMapUv=(dim.x>dim.y?chart.yx:chart)+fract(instanceMatrix[3].xz*.73);
                    vNormalMapUv=vRoughnessMapUv=vMapUv;
                #endif`);
            shader.fragmentShader='uniform float courtLamps;\n'+shader.fragmentShader.replace(
                '#include <opaque_fragment>',`
                vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 n=normal*mat3(viewMatrix);
                vec3 ray=vec3(sign(site.x)*1.82,3.06,34.+sign(site.z-34.)*1.46)-site;
                float pool=1.83*(.31+max(.0,dot(n,normalize(ray))))/(.39+dot(ray,ray));
                vec3 pathLamp=vec3(-1.62,1.79,38.67)-site;
                vec3 porch=vec3(9.+sign(site.x-9.)*1.78,1.8,39.78)-site;
                pool+=max(0.,n.y)*(.85/(.76+dot(pathLamp,pathLamp))+.8/(.72+dot(porch,porch)));
                float wall=.28+.24*sin(2.7*site.x+site.z*.8+sin(3.3*site.y));
                float sky=.14+.55*max(0.,n.y);
                vec3 shade=vec3(.27,.33,.72)*sky;
                shade+=vec3(.40,.14,.53)*wall*(1.-smoothstep(.9,3.2,site.y));
                outgoingLight+=courtLamps*diffuseColor.rgb*(shade+vec3(1.,.54,.24)*pool);
                #include <opaque_fragment>`);
        };
        return mat;
    }
    const washi=finish('paper',0xfcd699);
    washi.emissive.setHex(0xffac54);
    washi.emissiveMap=washi.map;
    w.glow(washi,0,3.32);
    const shoji=finish('paper',0xd7b681);
    shoji.emissive.setHex(0xf39b55);
    shoji.emissiveMap=shoji.map;
    w.glow(shoji,0,.51);
    return {
        wood:finish('wood',0xab5830),oak:finish('wood',0x693421),
        aged:finish('wood',0x4a2d23),clay:finish('plaster',0xf3e0c7),
        iron:finish('tile',0x342d28,.54,.45),gilt:finish('tile',0xedbb61,.36,.56),
        tile:finish('tile',0x444860,.65),ridge:finish('tile',0x63677b,.57),
        ashlar:finish('stone',0x888077),stone:finish('stone',0xb2aa9e),washi,shoji
    };
}

// Stone base in staggered courses, plaster with five suji stripes and
// two slopes of overlapping fired tile, including the exposed round caps.
function enclosure(w,m,side,turn) {
    const length=turn?46.64:23.36;
    const point=(along,y,out)=>turn?[25*side+out,y,-13+along]:[side*(1.64+along),y,34+out];
    const bar=(mat,h,height,depth,off=0,pitch=0,u=length/2,L=length)=>
        w.box(mat,...point(u,h,off),L,height,depth,pitch,turn?PI/2:0);
    for(let j=0;j<3;j++) {
        const n=Math.ceil(length/.86)+j,d=length/n;
        for(let i=0;i<n;i++) bar((i+2*j)%5===1?m.stone:m.ashlar,.61+.216*j,.212,
            .745-j*.023,0,0,d*(i+.5),d-.008);
    }
    bar(m.stone,1.179,.079,.729);
    bar(m.clay,1.951,1.5,.59);
    for(let j=0;j<5;j++) bar(m.ashlar,2.003+j*.101,.023,.602);
    bar(m.aged,2.705,.124,.704);
    bar(m.oak,2.785,.072,.891);
    const count=Math.round(length/.243),d=length/count;
    for(const s of sides) {
        bar(m.tile,2.897,.094,.607,s*.263,s*.364);
        for(let i=0;i<count;i++) {
            const x=(i+.5)*d;
            w.beam(m.ridge,point(x,3.044,0),point(x,2.835,.565*s),.057,.057,8);
        }
    }
    bar(m.ridge,3.051,.115,.224);
    bar(m.tile,3.126,.066,.25);
    const [x,,z]=point(length/2,0,0);
    w.block(x,z,turn?.759:length,turn?length:.759,.32,2.7);
    w.block(x,z,turn?1.19:length,turn?length:1.19,2.7,3.17);
}

// Kirizuma for the gate. The larger hall has four hipped faces sharing
// exactly the same sampling along each diagonal, down to the soffit.
function roof(w,m,x,y,z,width,depth,rise,hip) {
    const k=hip?1.41:1, pos=[],uv=[],index=[];
    function sheet(n,rows,point,flip) {
        for(let j=0;j<=rows;j++) for(let i=0;i<=n;i++) {
            const p=point(2*i/n-1,j/rows),d=pos.length/3;
            pos.push(...p);
            uv.push(hip?.77*(p[0]+p[2]):p[0],j*depth/rows);
            if(!i||!j) continue;
            const a=d-n-2,b=a+1,c=d-1;
            if(flip) index.push(a,b,c,b,d,c);
            else index.push(a,c,b,b,c,d);
        }
    }
    const line=(mat,a,b,r)=>w.beam(mat,a,b,k*r,k*r,8);
    const end=hip?width-depth:width;
    function face(s,short) {
        const edge=short?depth:width;
        const n=Math.ceil(edge/.106),steps=hip?8:6;
        function point(u,t,h=0) {
            const dx=short?s*(end+depth*t):u*(end+(width-end)*t);
            const dz=short?u*depth*t:s*depth*t;
            const up=hip?(.6*t**3*abs(u)**4):(.105+.20*t)*abs(u)**5;
            return [x+dx,y+rise*(1-t)**1.39+up+k*h,z+dz];
        }
        sheet(n,steps,point,short?s>0:s<0);
        sheet(n,steps,(u,t)=>point(u,t,-.18),short?s<0:s>0);
        for(let i=0;i<n;i++) {
            const u=i*2/n-1,v=(i+1)*2/n-1,c=(u+v)/2;
            line(m.aged,point(u,1,-.136),point(v,1,-.136),.106);
            line(m.ridge,point(u,1,-.037),point(v,1,-.037),.064);
            if(!hip) line(m.wood,point(u,1,-.186),point(v,1,-.186),.032);
            const first=hip?.75:0;
            for(let j=first*steps;j<steps;j++)
                line(m.ridge,point(c,j/steps,.014),point(c,(j+1)/steps,.014),.052);
            line(m.ridge,point(c,.973),point(c,1.014,-.008),.074);
            if(i%2===0) line(m.oak,point(c,.43,-.201),point(c,.99,-.223),.071);
        }
        if(!short) for(const u of sides) for(let j=0;j<steps;j++){
            const a=j/steps,b=(j+1)/steps;
            line(m.ridge,point(u,a,.058),point(u,b,.058),.113);
            if(!hip) {
                line(m.oak,point(u,a,-.117),point(u,b,-.117),.158);
                line(m.wood,point(u,a,-.21),point(u,b,-.21),.073);
            }
        }
    }
    for(const side of sides) {
        face(side,false);
        if(hip) face(side,true);
        const u=x+side*end;
        line(m.ridge,[u,y+rise,z],[u+side*.13*k,y+rise+.5*k,z],.158);
        line(m.gilt,[u+side*.08,y+rise+.32*k,z-.16*k],[u+side*.08,y+rise+.32*k,z+.16*k],.074);
    }
    const geo=w.trackGeometry(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    w.mesh(geo,m.tile);
    for(let j=0;j<3;j++) w.box(j===2?m.ridge:m.tile,x,y+rise+k*(.046+.094*j),z,
        end*2+.18*k,.098*k,k*(.39-.04*j));
    w.block(x,z,2*width,2*depth,y-.32*k,y+rise+.52*k);
}

function pendant(w,m,x,z) {
    const h=3.06;
    w.beam(m.iron,[x,h+.345,z],[x,4.185,z],.018);
    const profile=[[.12,-.351],[.18,-.299],[.223,-.19],[.233,0],
        [.223,.19],[.18,.299],[.12,.351]].map(p=>new T.Vector2(...p));
    const paper=w.trackGeometry(new T.LatheGeometry(profile,w.ultra?32:16));
    w.mesh(paper,m.washi,false,false).position.set(x,h,z);
    for(const s of sides) {
        w.beam(m.iron,[x,h+.326*s,z],[x,h+.397*s,z],.156,.156,24);
        w.beam(m.gilt,[x,h+.34*s,z],[x,h+.353*s,z],.162,.162,24);
    }
    for(let i=-8;i<=8;i++) {
        const y=i*.036;
        const r=.241-.052*(y/.29)**2;
        w.beam(m.aged,[x,h+y-.003,z],[x,h+y+.003,z],r,r,18);
    }
}

function gate(w,m) {
    for(const s of sides) {
        const x=1.82*s;
        for(const z of [33.29,34.71]) {
            w.box(m.ashlar,x,.696,z,.62,.32,.62);
            w.box(m.stone,x,.85,z,.556,.17,.556);
            w.beam(m.oak,[x,.87,z],[x,4.086,z],.217,.217,28);
            for(const h of [1.032,3.404]) {
                w.beam(m.iron,[x,h-.102,z],[x,h+.102,z],.229,.229,28);
                w.beam(m.gilt,[x,h+.054,z],[x,h+.074,z],.233,.233,28);
            }
            for(let j=0;j<3;j++) {
                const h=3.69+j*.194;
                w.box(m.wood,x,h,z,.67+.427*j,.128,.226);
                w.box(m.oak,x,h+.026,z,.212,.161,.75+.466*j);
                for(const d of sides) w.box(m.wood,x+d*(.23+.18*j),h+.128,z,.177,.106,.217);
            }
        }
        w.block(x,34.328,.572,2.655,.42,4.33);
        w.block(x,32.54,.475,.475,2.65,3.59);
        // Door leaves folded against their cheeks; the centre remains open.
        for(let i=0;i<9;i++) w.box(i%3?m.oak:m.wood,x,.65+1.41,34.11+i*.177,
            .172,2.636,.173);
        for(const h of [.941,1.674,2.707,3.225]) {
            w.box(m.iron,x,h,34.823,.198,.086,1.61);
            for(let i=0;i<5;i++) w.beam(m.gilt,[x,h,34.237+i*.292],
                [x-s*.117,h,34.237+i*.292],.021,.021,10);
        }
        w.box(m.oak,x,3.599,34,.32,.266,3.914);
        for(const d of sides) pendant(w,m,x,34+d*1.46);
        const z=34+s*.71;
        w.box(m.aged,0,3.53,z,5.89,.288,.319);
        w.box(m.clay,0,3.89,z,3.67,.477,.161);
        w.box(m.wood,0,4.096,z,5.957,.176,.223);
        for(let i=-7;i<=7;i++) w.box(m.oak,i*.219,3.879,z,.051,.391,.232);
        w.box(m.aged,0,3.876,z+s*.232,.661,.69,.119);
        // A gilt eight-petal crest sits on the lintel on each approach.
        const front=z+s*.298;
        for(let i=0;i<8;i++) {
            const t=PI*i/4;
            w.beam(m.gilt,[.063*sin(t),3.87+.063*cos(t),front],
                [.214*sin(t),3.87+.214*cos(t),front],.025,.067,10);
        }
        w.beam(m.gilt,[0,3.87,front],[0,3.87,front+s*.04],.063,.063,24);
    }
    w.box(m.oak,0,4.192,34,6.267,.23,3.147);
    w.block(0,34,5.94,3.813,3.374,4.331);
    roof(w,m,0,4.417,34,3.384,2.07,1.062,false);
}

// The main path carries through the gate and turns past a cedar before
// meeting the raised veranda. The first joint is at z=35.60.
function approach(w,m) {
    for(let i=0;i<4;i++) for(let j=0;j<3;j++)
        w.box(j===1?m.stone:m.ashlar,(j-1)*.954,.642,35.935+i*.67,
            .945,.115,.662);
    for(let i=0;i<13;i++) {
        const x=1.439+.662*(i+.5),z=37.43+.092*Math.sin(i*1.17);
        w.box(i%3?m.stone:m.ashlar,x,.637,z,.651,.119,1.62+.12*Math.cos(i*.98));
    }
    for(let i=0;i<3;i++) w.box(m.stone,9,.646,38.621+.534*i,2.27,.119,.524);
    for(let i=0;i<4;i++) w.box(i%2?m.stone:m.ashlar,9,.697+.187*i,40.055+.419*i,
        2.469,.334,.418);
    w.block(9,40.684,2.468,1.677,.45,1.424);
    for(const [x,z,k] of [[-1.62,38.67,.879],[1.82,36.37,.62],
        [4.6,38.85,.73],[7.22,39.78,.87],[10.78,39.78,.87]]) w.lantern(x,.65,z,k);
}

function hall(w,m) {
    const x=9,z=46;
    w.box(m.ashlar,x,.86,z,12.49,.712,8.938);
    w.box(m.oak,x,1.327,z,12.664,.261,9.13);
    w.box(m.clay,x,3.617,z,10.97,4.381,7.27);
    for(const s of sides) {
        const face=z+s*3.71;
        for(let i=-3;i<=3;i++) w.box(m.oak,x+i*1.84,3.68,face,.211,4.584,.252);
        for(let i=-2;i<=2;i++) w.box(m.oak,x+s*5.54,3.68,z+i*1.844,.266,4.641,.221);
        for(let i=-3;i<3;i++) {
            const u=x+(i+.5)*1.84;
            w.box(m.shoji,u,3.148,face,1.65,2.83,.086);
            for(let j=-3;j<=3;j++) w.box(m.aged,u+.23*j,3.135,face+s*.066,.03,2.864,.056);
        }
        for(const h of [1.736,2.42,3.102,3.852,4.587,5.412,5.83])
            w.box(m.oak,x,h,face+s*.042,11.16,h>5?.224:.078,.148);
    }
    w.box(m.aged,x,5.937,z,12.37,.464,8.76);
    roof(w,m,x,6.18,z,7.603,5.714,3.535,true);
    w.block(x,z,12.665,9.13,.34,6.34);
}

export function precinct(w) {
    const m=finishes(w);
    for(const s of sides) {
        enclosure(w,m,s,false);
        enclosure(w,m,s,true);
    }
    gate(w,m);
    approach(w,m);
    hall(w,m);
}
