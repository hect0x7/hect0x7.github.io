import * as T from 'three';
import { MeshData } from './flora.js?v=109';
import { floweringSpur, hedgeShoots, sakuraWash } from './cherry-avenue.js?v=109';
import { district, flowerBatch } from './spring-walks.js?v=109';
import { banks, petals as carpet } from './spring-water.js?v=109';
import { finish, masonry } from './spring-houses.js?v=109';
import { loadBin, loadGlb, loadSurfaceTexture, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=109';

const asset = file => sceneAssetUrl('01_osaka_mint',file);
// Blender (X,Y,Z) -> (X,Z,-Y), offset to the existing walking and crane paths.
const floor = 1.2762, entry = 25.85405;
// The eleven opaline lanterns share one GLB mesh. Keep the original survey
// positions for the cast-iron brackets, wet setts and blossom highlights.
const gaslights = [
    ...[6.3,19.02,32.3,44.3,56.3,68.3].map(s=>new T.Vector2(-3.145,entry-s)),
    ...[14.65,25.27,36.7,48.7,60.7].map(s=>new T.Vector2(3.145,entry-s))
];
const gaslightField = `
    uniform vec2 gaslights[${gaslights.length}];
    uniform float lampMix;
    float gaslightPool(vec2 p) {
        float d2=100.;
        for(int i=0;i<${gaslights.length};i++) {
            vec2 d=p-gaslights[i];
            d2=min(d2,dot(d,d));
        }
        return lampMix*exp(-.17*d2);
    }
`;
const views = [
    // VistaVision 36 mm, 52.34832 mm lens at frame 82.
    {eye:[-.640785,2.75,24], at:[1.0496,4.6256,4.16], fov:21.894, portraitYaw:.06},
    {eye:[.67,2.82,-24], at:[-2.67,8.52,-35.5], fov:62},
    {eye:[1.58,3.04,39.42], at:[11.68,6.96,26.88], fov:52, portraitLift:27},
    {eye:[-27,36,51], at:[-2,3,-9], fov:54, fly:true}
];

function gravelGarden(w,y) {
    // Independent stream: changing ground density must not move the crowns.
    let seed=1071;
    const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    const count=w.ultra?1320:540, pivot=new T.Object3D(), tint=new T.Color();
    const pebbles=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
        new T.MeshStandardMaterial({roughness:.91}),count);
    const shape=new T.Shape();
    shape.moveTo(0,-1);
    shape.quadraticCurveTo(-1.43,.23,-.43,.97);
    shape.lineTo(0,.78);
    shape.lineTo(.43,.97);
    shape.quadraticCurveTo(1.43,.23,0,-1);
    const petal=new T.ShapeGeometry(shape,5).rotateX(-Math.PI/2);
    const p=petal.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,.13*p.getX(i)**2+.094*p.getZ(i)**2);
    petal.computeVertexNormals();
    const fallen=new T.InstancedMesh(petal,new T.MeshLambertMaterial({side:T.DoubleSide}),count);
    const ao=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x211b13});
    ao.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            diffuseColor.a*=.7*(1.-smoothstep(.02,.25,dot(vUv-.5,vUv-.5)));
            #include <opaque_fragment>`);
    };
    ao.defines={USE_UV:''};
    const shadows=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),ao,count*2);
    for(const batch of [pebbles,fallen]) for(let i=0;i<count;i++) {
        const stone=batch===pebbles;
        const z=28.6+random()*12.7;
        const x=3.02+6.62*random()**(stone?.87:1.38);
        const r=stone?.007+.043*random()**3:.013+.011*random();
        pivot.position.set(x,y+(stone?-.11*r:.0027),z);
        pivot.rotation.set(stone?.33*random():0,random()*6.28,stone?.23*random():0);
        pivot.scale.set(.72*r,r*(stone?.28+.34*random():1),r);
        pivot.updateMatrix();
        batch.setMatrixAt(i,pivot.matrix);
        const colors=stone?[0x72634b,0x695f52,0xb5a894,0x968578]:[0xffeceb,0xffbdca,0xf8d5d9];
        batch.setColorAt(i,tint.setHex(colors[i%colors.length]).multiplyScalar(.54+.56*random()));
        pivot.rotation.x=pivot.rotation.z=0;
        pivot.position.y=y+.001;
        pivot.scale.set(2.1*r,1,2.88*r);
        pivot.updateMatrix();
        shadows.setMatrixAt(i+(stone?0:count),pivot.matrix);
    }
    pebbles.receiveShadow=fallen.receiveShadow=true;
    w.scene.add(pebbles,fallen,shadows);
}

function warmWindows(w,glass,intensity) {
    glass.emissive.setHex(0xffa052);
    w.glow(glass,0,intensity);
    glass.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            // Darker fanlights and a soft falloff from the lamps inside each room.
            vec3 pane=cameraPosition-vViewPosition*mat3(viewMatrix);
            float bay=cos(pane.x*1.63+pane.z*1.13);
            float pool=.5+.5*cos((pane.y-3.84)*1.62+.38*bay);
            totalEmissiveRadiance*=(.35+.65*pool)*(.78+.22*bay);
        `);
    };
}

function facadeWash(w,material) {
    const prior=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+' mint facade';
    material.onBeforeCompile=function(s,renderer) {
        prior.call(this,s,renderer);
        s.uniforms.washMix=w.washMix;
        s.fragmentShader='uniform float washMix;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 wall=cameraPosition-vViewPosition*mat3(viewMatrix);
            float falloff=1.-smoothstep(2.,10.,wall.y);
            float columns=.5+.5*cos(wall.x*1.58+wall.z*2.0944);
            float wash=falloff*(.28+.48*columns)*smoothstep(2.,6.,wall.x);
            outgoingLight+=diffuseColor.rgb*vec3(1.,.52,.29)*washMix*wash;
            #include <opaque_fragment>`);
    };
}

function architecture(w, tint) {
    const earth=w.mat('soil',0x927854);
    earth.normalScale.setScalar(1.24);
    earth.onBeforeCompile=shader=>{
        shader.uniforms.weather=w.sky.noiseMap;
        shader.fragmentShader='uniform sampler2D weather;\n'+shader.fragmentShader.replace(
            '#include <color_fragment>',`
            #include <color_fragment>
            vec3 ground=cameraPosition-vViewPosition*mat3(viewMatrix);
            float clod=texture2D(weather,ground.xz*.37).g;
            float traffic=smoothstep(2.8,4.2,ground.x+clod*.52);
            float shade=smoothstep(.14,.74,abs(ground.x-9.28)+.25*clod);
            diffuseColor.rgb*=mix(.48,1.,shade)*(.58+.44*clod+.23*traffic);`);
    };
    w.enhanceMicroDetail(earth,{tile:.42,normal:.28,contrast:.39,range:14});
    return loadGlb(asset('mint.glb'),w,{
        prepare(root) {
            root.position.set(0,floor,entry);
            const seen = new Set();
            root.traverse(o=>{
                if (!o.isMesh) return;
                const m = o.material;
                o.castShadow = !/^(Rain|Loam|Mortar)/.test(m.name);
                o.receiveShadow = true;
                if (m.name==='Loam') {
                    // Keep the soil inside the actual retaining walls.
                    const a=o.geometry.attributes.position, owner=o.parent;
                    let top=-Infinity;
                    for(let i=0;i<a.count;i++) {
                        const x=a.getX(i)*owner.scale.x+owner.position.x;
                        a.setX(i,(Math.max(x,-12)-owner.position.x)/owner.scale.x);
                        top=Math.max(top,a.getY(i)*owner.scale.y+owner.position.y);
                    }
                    // Quantised GLB positions are in a 46x parent frame.
                    o.geometry=w.reprojectMetricUV(o.geometry,{scaleU:owner.scale.z*1.67,scaleV:owner.scale.x*1.67});
                    o.material=earth;
                    gravelGarden(w,floor+top);
                    return;
                }
                if (seen.has(m)) return;
                seen.add(m);
                m.side = T.FrontSide;
                // loadGlb applies the hardware anisotropy limit after preparation.
                if (m.name.startsWith('Meiji')) m.color.multiplyScalar(1.54);
                if (/^(Meiji|Chiselled)/.test(m.name)) facadeWash(w,m);
                if (m.name==='Opaline') {
                    m.color.setHex(0xa29b8e);
                    m.emissive.setHex(0xffa444);
                    w.glow(m,0,4.2);
                }
                if (/^(Graphite|Old glass|Oxidised|Worn)/.test(m.name)) {
                    // Keep the brass and cast iron responsive to the rotating sky probe.
                    m.envMapIntensity=1.65;
                    if (m.name.startsWith('Old glass')) {
                        m.color.multiplyScalar(.48);
                        warmWindows(w,m,1.72);
                    }
                    else {
                        m.roughness*=.81;
                        m.color.multiplyScalar(1.45);
                    }
                }
                if (m.name.startsWith('Chiselled')) m.color.multiplyScalar(1.55);
                if (m.name.startsWith('Rain')) {
                    m.roughness = .57;
                    m.color.multiplyScalar(1.94);
                    m.onBeforeCompile = s=>{
                        s.uniforms.airLight = tint;
                        s.uniforms.pools = w.sky.noiseMap;
                        s.uniforms.lampMix=w.lampMix;
                        s.uniforms.gaslights={value:gaslights};
                        s.fragmentShader = gaslightField+'uniform sampler2D pools; uniform vec3 airLight;\n'+s.fragmentShader.replace(
                            '#include <opaque_fragment>',`
                            vec3 p = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
                            vec3 v = normalize(cameraPosition-p);
                            vec3 n = inverseTransformDirection(normal,viewMatrix);
                            vec2 q = p.xz + n.xz*.09;
                            vec2 patchNoise = texture2D(pools,q*.21).rg;
                            float wet = smoothstep(.31,.67,patchNoise.x*.72+patchNoise.y*.28);
                            float fresnel = pow(1.-clamp(dot(v,n),0.,1.),4.);
                            // A broad reflected lobe broken by the actual normal map of each sett.
                            vec3 ray = reflect(-v,n);
                            vec2 crown = p.xz + ray.xz * (4.5/max(.16,ray.y));
                            float canopy = smoothstep(.27,.72,texture2D(pools,crown*.047).r);
                            vec3 blush = mix(vec3(.11,.092,.084),vec3(.79,.61,.59),canopy);
                            outgoingLight *= 1.-.15*wet;
                            outgoingLight += airLight*blush*fresnel*(.046+.25*wet);
                            // Local diffuse pools plus a grazing reflection broken
                            // by the actual cobble normals, 2.42 m below the wick.
                            vec2 mirror=p.xz+ray.xz*(2.42/max(.09,ray.y));
                            float glint=gaslightPool(mirror);
                            vec3 pool=diffuseColor.rgb*gaslightPool(p.xz)*1.12;
                            pool+=glint*glint*fresnel*(.14+.58*wet);
                            outgoingLight+=vec3(1.,.47,.16)*pool;
                            #include <opaque_fragment>`);
                    };
                }
            });
            const group = node => node.parent.name;
            registerGlbColliders(root,w,{filter:o=>/^Mint/.test(group(o))});
            registerGlbColliders(root,w,{
                filter:o=>/^(Spear|Gaslight|Garden|Fanlights)/.test(group(o)),
                cellSize:.18, layer:group
            });
            return [root];
        }
    });
}

function promenade(w,seat) {
    const iron=new T.MeshStandardMaterial({color:0x24302e,metalness:.69,roughness:.38});
    const gilt=new T.MeshStandardMaterial({color:0xeabb58,metalness:.72,roughness:.29});
    const oak=w.mat('wood',0x84512d);
    // Sweep the metalwork without the pinched end caps of short rods.
    function casting(curve,closed,stations) {
        const geo=new T.TubeGeometry(new T.CatmullRomCurve3(curve,closed),closed?48:36,
            closed?.014:.016,w.ultra?16:12,closed);
        const mesh=new T.InstancedMesh(geo,iron,stations.length), pivot=new T.Object3D();
        stations.forEach(([x,y,z,sign],i)=>{
            pivot.position.set(x,y,z);
            pivot.rotation.y=sign<0?Math.PI:0;
            pivot.updateMatrix();
            mesh.setMatrixAt(i,pivot.matrix);
        });
        mesh.castShadow=mesh.receiveShadow=true;
        w.scene.add(mesh);
    }
    const arms=[],rings=[];
    for(const {x,y:z} of gaslights) {
        const y=floor+2.07;
        for(const sign of [-1,1]) {
            arms.push([x,y,z,sign]);
            w.beam(iron,[x,y,z],[x,y-.136,z+sign*.37],.027,.019,20);
            w.beam(gilt,[x,y-.17,z+sign*.342],[x,y-.067,z+sign*.342],.042,.013,24);
            w.beam(iron,[x,y-.132,z+sign*.342],[x,y-.107,z+sign*.342],.042,.042,24);
        }
        for(const dy of [-.52,-.46,-.1]) w.beam(gilt,[x,y+dy,z],[x,y+dy+.024,z],.081,.079,32);
    }
    for(const side of [-1,1]) {
        for(let i=0;i<52;i++) {
            const u=side*2.795,z=entry+2.25-i*1.5;
            rings.push([u,floor+.44,z,side]);
            w.beam(gilt,[u,floor+.396,z],[u,floor+.484,z],.046,.041,24);
            for(const s of [-1,1]) {
                const y=floor+.44+s*.181;
                w.beam(iron,[u,y,z-.035],[u,y,z+.035],.022,.022,16);
            }
        }
    }
    casting(Array.from({length:19},(_,i)=>{
        const t=i/18, wave=Math.sin(Math.PI*2*t);
        return new T.Vector3(0,-.49+.364*t+.122*wave,.34*t-.088*wave);
    }),false,arms);
    casting(Array.from({length:16},(_,i)=>new T.Vector3(0,.181*Math.sin(i*Math.PI/8),
        .29*Math.cos(i*Math.PI/8))),true,rings);
    for(const z of [16.63,1.81,-14.78,-30.58,33.6]) {
        seat(-2.29,z);
        for(const k of [-1,1]) {
            const u=z+k*.83;
            w.beam(iron,[-2.58,floor+.79,u],[-2.03,floor+.65,u],.037);
            w.beam(iron,[-2.03,floor+.65,u],[-2.11,floor+.39,u],.031);
            w.beam(gilt,[-2.07,floor+.64,u],[-2.01,floor+.66,u],.038);
        }
    }
    // Enamel botanical plates with a specimen drawing and brass fasteners.
    const panel=document.createElement('canvas');
    panel.width=1024;panel.height=512;
    const ctx=panel.getContext('2d');
    ctx.fillStyle='#223b37';ctx.fillRect(0,0,1024,512);
    ctx.lineWidth=5;ctx.strokeStyle='#c6a566';ctx.strokeRect(17,17,990,478);
    ctx.fillStyle='#fff1cf';ctx.font='bold 84px serif';ctx.fillText('八重桜',380,166);
    ctx.font='34px serif';ctx.fillText('ヤエザクラ    バラ科',384,242);
    ctx.font='italic 36px serif';ctx.fillText('Prunus serrulata',384,313);
    ctx.fillStyle='#edcb90';ctx.font='36px serif';ctx.fillText('造幣局   桜の通り抜け',380,427);
    ctx.translate(202,245);
    for(let j=0;j<32;j++) {
        ctx.rotate(2.4);
        ctx.fillStyle=['#e698aa','#f7bac7','#ffdae0','#fff0e7'][j>>3];
        ctx.beginPath();ctx.ellipse(0,76-j*2,34-j*.74,74-j*1.8,0,0,2*Math.PI);ctx.fill();
    }
    const map=new T.CanvasTexture(panel);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=w.anisotropy;
    const plate=new T.MeshStandardMaterial({map,roughness:.56});
    const lip=w.mat('wood',0x573623), angle=.32, c=Math.cos(angle), s=Math.sin(angle);
    for(const z of [15.28,-3.46,-23.41,34.05]) {
        const x=2.49;
        const local=(a,h,b)=>[x+a*c+b*s,floor+h,z+b*c-a*s];
        function trim(mat,a,h,b,dx,dy,dz,bevel) {
            const piece=w.bevelBox(dx,dy,dz,mat,{bevel,tile:.57,seed:z+h+b});
            piece.rotation.y=angle;
            piece.position.set(...local(a,h,b));
        }
        // Set the enamel into a stepped rebate and turn the sign slightly
        // towards approaching visitors. The outer stiles carry the brackets.
        trim(oak,.092,.68,0,.12,1.36,.13,.006);
        trim(iron,.092,.11,0,.138,.22,.148,.005);
        trim(gilt,.092,.213,0,.143,.015,.152,.003);
        trim(lip,.002,1.16,0,.071,.492,.966,.006);
        const board=w.mesh(new T.PlaneGeometry(.91,.455),plate);
        board.position.set(...local(-.035,1.16,0));
        board.rotation.y=angle-Math.PI/2;
        for(const k of [-1,1]) {
            trim(oak,-.014,1.16+k*.253,0,.105,.052,1.025,.004);
            trim(oak,-.014,1.16,k*.484,.105,.454,.056,.004);
            trim(lip,-.043,1.16+k*.227,0,.022,.01,.925,.002);
            trim(lip,-.043,1.16,k*.455,.022,.45,.01,.002);
            w.beam(gilt,local(.153,.115,k*.04),local(.159,.115,k*.04),.012,.01,24);
            for(const sign of [-1,1]) {
                const y=1.16+k*.253,u=sign*.484;
                trim(gilt,-.069,y,u-sign*.034,.009,.03,.103,.002);
                trim(gilt,-.069,y-k*.056,u,.009,.082,.03,.002);
                for(const [h,b,face] of [[y,u-sign*.066,-.0735],[y-k*.079,u,-.0735],
                    [1.16+k*.204,sign*.427,-.035]])
                    w.beam(gilt,local(face+.002,h,b),local(face-.003,h,b),.008,.006,24);
            }
        }
        w.block(x,z,.47,1.05,floor,floor+1.45);
    }
    const bands=[];
    for(const s of [-1,1]) {
        bands.push([9500,s*2.62,floor+.002,.22,.12,-48,29]);
        for(let j=0;j<26;j++) {
            const u=entry+.25-3*j;
            bands.push([48,s*1.66,floor+.001,.98,.012,u-.027,u+.027]);
        }
    }
    carpet(w,bands);
}

function annex(w,brick,sill,roof,mid) {
    const zinc=w.mat('tile',0x454342),glass=new T.MeshStandardMaterial({color:0x384e56,roughness:.27});
    warmWindows(w,glass,.86);
    for(let i=0;i<=10;i++) {
        const z=mid-38.5+i*7.7;
        w.box(brick,18.76,5.43,z,.63,8.39,.62);
        for(const h of [1.73,5.52,9.51]) w.box(sill,18.76,h,z,.76,.28,.75);
        if(i%2) {
            w.beam(zinc,[19.18,floor,z],[19.18,9.65,z],.102,.102,12);
            for(let h=2;h<9;h+=2) w.box(zinc,19.09,h,z,.39,.111,.28);
        }
        if(i===10 || i%3===0) continue;
        for(const s of [-1,1]) {
            const x=12.25+s*3.3;
            w.box(brick,x,11.05,z,2.14,1.83,2.51);
            w.box(glass,x+s*1.09,11.18,z,.076,1.12,1.77);
            w.box(sill,x+s*1.15,10.57,z,.29,.16,2.17);
            for(const k of [-1,1]) {
                w.box(sill,x+s*1.16,11.18,z+k*.32,.09,1.19,.071);
                w.box(roof,x,12.18,z+k*.7,2.73,.18,1.52,k*.38);
            }
            w.box(roof,x,12.47,z,2.86,.19,.29);
            w.block(x,z,2.65,2.91,10,12.57);
        }
    }
    for(const z of [mid-20,mid+15]) {
        w.box(brick,23.24,4.57,z,9.45,6.65,13.8);
        w.block(23.26,z,9.76,14.27,floor,9.63);
        for(const s of [-1,1]) {
            w.box(roof,23.31,8.52,z+s*3.53,10,.27,7.39,s*.29);
            w.box(sill,23.23,7.63,z+s*6.91,9.66,.34,.32);
        }
        for(let j=-2;j<=2;j++) {
            w.box(glass,28.04,4.68,z+j*2.51,.18,3.66,1.52);
            for(const h of [2.82,4.73,6.56]) w.box(sill,28.12,h,z+j*2.51,.3,.18,1.89);
        }
    }
}

// The master has only a street facade. Close its back and roof for free flight,
// and surround the finite promenade with the wooded banks of the Okawa.
function park(w) {
    const wall = finish(w,'stone',0xc36548,masonry);
    const sill = w.mat('stone',0xbfa985,12,2);
    facadeWash(w,wall);
    facadeWash(w,sill);
    const roof = w.mat('tile',0x485054,12,6);
    const mid = entry-37;
    w.box(wall,12.55,floor+4.25,mid,12,8.5,78);
    const gable = new T.Shape();
    gable.moveTo(-6.55,0);
    gable.lineTo(6.55,0);
    gable.lineTo(0,1.95);
    gable.closePath();
    const attic = new T.ExtrudeGeometry(gable,{depth:78,bevelEnabled:false});
    w.mesh(attic,w.mat('stone',0x9c4631,5,2)).position.set(12.25,floor+8.5,mid-39);
    for(let i=0;i<6;i++) {
        const z=mid-32.5+13*i;
        w.box(wall,15.4,floor+10.1,z,.65,1.84,.85);
        w.box(sill,15.4,floor+11,z,.81,.19,1.03);
        w.block(15.4,z,.81,1.03,floor+9.2,floor+11.1);
    }
    w.block(12.5,mid,12,78,floor,floor+8.6);
    for (const side of [-1,1]) {
        w.box(roof,12.25+side*3.34,floor+9.52,mid,7,.22,79.5,0,0,-side*.29);
        w.box(sill,12.25+side*6.46,floor+8.47,mid,.55,.3,79.2);
        for(let i=0;i<5;i++) w.box(sill,7.1+i*2.68,floor+4.23,mid+side*39,.46,8.46,.27);
    }
    for(let i=0;i<=39;i++)
        for (const side of [-1,1]) w.box(roof,12.25+side*3.34,floor+9.64,mid-39+2*i,7,.045,.055,0,0,-side*.29);
    w.box(roof,12.25,floor+10.54,mid,.38,.34,79.8);
    for(let i=0;i<14;i++) w.block(6+i*.93,mid,.96,79.6,floor+8.25,floor+10.78-Math.abs(i-6.5)*.27);
    entrance(w,wall,sill,mid+39);
    annex(w,wall,sill,roof,mid);
    const bank=banks(w,'okawa',floor-.07);
    const d=district(w,{center:-32.5,half:bank.half,level:()=>floor-.07,mint:true});
    const {lamp,seat,rail}=d.fixtures(floor-.07), pave=d.paving(floor-.04);
    for(const [a,b] of [[-148,-49.2],[28.8,148]]) {
        pave(0,5.72,6,1.26,a,b);
        for(let z=a+3;z<b;z+=5.69) for(const side of [-1,1]) {
            const u=z+(side>0?1.4:0);
            if(Math.abs(u-42)<4 || side>0 && u<42 && u>28) continue;
            d.cherries.plant(side,side*4.38,floor-.07,u,5.36,3.14,7.23+w.rng()*1.5);
            for(let i=-4;i<=4;i++) d.plants.shrub(side*3.61,floor-.07,u+i*.66,.84);
        }
        for(let z=a+6;z<b;z+=15) lamp(z<40 && z>28?-3.06:3.05,z,.94);
    }
    pave(-11.42,2.82,3,1.12,-145,145);
    pave(12.24,4.54,5,1.12,28,42);
    const hedge=[];
    for(const s of [-1,1]) for(let z=29;z<41;z+=.57) {
        const h=.58+w.rng()*.34;
        d.plants.shrub(12.24+s*2.8,floor-.07,z,h);
        d.plants.patch(12.24+s*3.39,floor-.07,z,.57);
        hedge.push([12.24+s*2.98,floor-.07,z,h*1.26],[12.24+s*3.48,floor-.07,z,h*.89]);
    }
    hedgeShoots(w,hedge);
    for(let z=-136;z<=136;z+=16) {
        rail(-13.13,z,16,true);
        seat(-7.58,z+4.7);
        w.lantern(-7.69,floor-.07,z-.68,.76);
        for(let i=0;i<7;i++) d.plants.patch(-7.61+w.rng()*.62,floor-.07,z-i*.52,.77);
        for(let i=-1;i<=1;i++) {
            d.town.tree('sakura',-8.96,floor-.07,z+i*5.32,6.3+w.rng()*2.41,0xffe4e3);
            d.town.tree('sakura',-53,floor-.07,z+i*5.32,7.6+w.rng()*3,0xffdedf);
        }
    }
    for(const z of [-118,-92,-66,57,83,109,135]) d.town.house('mint',1,8.81,z,22.4,floor-.07,Math.abs(z)%9);
    carpet(w,[-1,1].map(side=>[7100,side*2.55,floor+.006,1.27,.39,-133,139]));
    pave(-55.61,3.3,3,1.28,-148,148);
    rail(-51.98,0,294,true);
    promenade(w,d.fixtures(floor).seat);
    d.finish();
}

function entrance(w,brick,stone,z) {
    const iron=new T.MeshStandardMaterial({color:0x273434,metalness:.69,roughness:.39});
    const gold=new T.MeshStandardMaterial({color:0xf5bd53,metalness:.71,roughness:.25});
    const oak=w.mat('wood',0x6a3926), glass=new T.MeshStandardMaterial({color:0x4f696e,roughness:.24,metalness:.28,envMapIntensity:1.5});
    warmWindows(w,glass,1.88);
    // Repeat the masonry bays around the return and the riverside wing.
    for(let i=0;i<25;i++) {
        const v=z-1.62-i*3.12;
        w.box(stone,18.59,5.55,v,.46,.19,3.12);
        for(const h of [3.45,7.44]) {
            w.box(glass,18.61,h,v,.18,2.48,1.46);
            for(const side of [-1,1]) {
                w.box(stone,18.62,h,v+side*.81,.22,2.48,.16);
                w.box(stone,18.64,h+side*1.29,v,.39,.17,1.96);
            }
            w.box(iron,18.73,h,v,.09,2.51,.07);
            w.box(iron,18.73,h+.31,v,.09,.07,1.49);
        }
    }
    const x=12.4;
    function arch(cx,y,r,depth) {
        for(let k=0;k<19;k++) {
            const angle=Math.PI*(k+.5)/19;
            w.box(stone,cx+(r+.14)*Math.cos(angle),y+(r+.14)*Math.sin(angle),z+depth,
                k===9?.48:.3,(r+.14)*.157,.34,0,0,angle);
        }
        const fan=new T.CircleGeometry(r,40,0,Math.PI);
        w.mesh(fan,glass).position.set(cx,y,z+depth+.04);
        for(let i=1;i<8;i++) w.beam(iron,[cx,y,z+depth+.08],
            [cx+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8),z+depth+.08],.031);
    }
    w.box(brick,x,5.57,z+.16,12.1,8.61,.38);
    for(const h of [1.8,5.25,9.57,9.86]) w.box(stone,x,h,z+.36,12.54,.22,.41);
    for(const side of [-1,1]) {
        for(const h of [4.04,7.71]) {
            const u=x+side*3.67;
            arch(u,h,.87,.45);
            w.box(glass,u,h-1.03,z+.48,1.76,2.13,.11);
            for(const k of [-1,1]) w.box(stone,u+k,h-1.02,z+.44,.23,2.09,.32);
            for(let i=-1;i<=1;i++) w.box(iron,u+i*.44,h-1.05,z+.56,.049,2.1,.1);
            for(let i=0;i<=3;i++) w.box(iron,u,h-.69*i,z+.57,1.74,.043,.11);
            w.box(stone,u,h-2.14,z+.46,2.41,.21,.54);
        }
        for(let i=0;i<14;i++) w.box(stone,x+side*5.78,1.59+i*.59,z+.32,i%2?.56:.86,.55,.42);
        w.box(stone,x+side*3.14,10.79,z+.23,6.73,.28,.36,0,0,-side*.286);
        const u=x+side*1.77;
        w.beam(stone,[u,1.64,z+1.78],[u,5.4,z+1.78],.28,.219,24);
        for(const h of [1.67,1.91,5.14,5.37]) w.box(stone,u,h,z+1.78,.73,.18,.75);
        w.block(u,z+1.78,.73,.75,floor,5.54);
        w.box(oak,x+side*.617,3.24,z+.51,1.21,3.42,.22);
        for(const h of [2.4,3.98]) w.box(iron,x+side*.617,h,z+.64,.92,1.29,.08);
        w.beam(gold,[x+side*.14,2.84,z+.75],[x+side*.14,3.46,z+.75],.048);
    }
    arch(x,7.52,1.27,.44);
    w.box(glass,x,6.65,z+.48,2.56,1.77,.12);
    for(let i=-2;i<=2;i++) w.box(iron,x+i*.42,6.65,z+.59,.058,1.79,.1);
    for(let i=0;i<3;i++) w.box(stone,x,1.26+i*.16,z+1.53,4.89-.28*i,.18,3.3-.44*i);
    w.box(stone,x,5.54,z+1.17,4.85,.33,2.58);
    for(let i=-8;i<=8;i++) w.box(stone,x+i*.263,5.33,z+2.29,.14,.21,.3);
    w.block(x,z+1.1,4.87,2.65,5.26,5.72);
    for(const s of [-1,1]) {
        const u=3.38*s;
        w.box(brick,u,3.32,42,1.14,4.18,1.16);
        w.block(u,42,1.34,1.36,floor,5.92);
        for(const h of [1.59,4.77,5.34]) w.box(stone,u,h,42,1.43,.27,1.43);
        w.beam(gold,[u,5.47,42],[u,6.12,42],.256,.028,12);
        for(let j=0;j<37;j++) {
            const a=s*(4+j*.24),h=3.06+.76*Math.exp(-j*.15);
            w.beam(iron,[a,floor,42],[a,h,42],.036);
            w.beam(gold,[a,h,42],[a,h+.21,42],.079,.006);
        }
        for(const h of [1.55,2.77]) w.box(iron,s*8.36,h,42,8.86,.081,.076);
        w.block(8.36*s,42,8.86,.1,floor,3.2);
    }
}

// Keep the master cherry lenticels. Derive the relief and matte fissures
// together so the highlights stay registered when the bark wraps a fork.
function cherryBark(w) {
    const size=w.ultra?2048:512, mask=size-1;
    const map=new T.CanvasTexture(null), relief=new T.DataTexture(null,size,size);
    for(const tex of [map,relief]) {
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.anisotropy=w.anisotropy;
        tex.generateMipmaps=true;
        tex.minFilter=T.LinearMipmapLinearFilter;
        tex.magFilter=T.LinearFilter;
        w.externalMaps.push(tex);
    }
    map.colorSpace=T.SRGBColorSpace;
    const detail=w.texture('micro').image;
    w.load(w.readImage(asset('bark.webp')).then(image=>{
        w.signal.throwIfAborted();
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,0,size,size);
        const rgb=ctx.getImageData(0,0,size,size), p=rgb.data;
        const heights=new Uint8ClampedArray(size*size);
        const rgba=new Uint8ClampedArray(p.length);
        for(let y=0,i=0;y<size;y++) for(let x=0;x<size;x++,i++) {
            const grain=detail.data[4*((y%detail.height)*detail.width+x%detail.width)+3]-128;
            const h=p[4*i+1];
            heights[i]=h+.19*grain;
            for(let c=0;c<3;c++) p[4*i+c]+=5+.16*grain;
            rgba[4*((size-1-y)*size+x)+3]=235-.46*h+.24*grain;
        }
        for(let y=0,i=0;y<size;y++) for(let x=0;x<size;x++,i++) {
            const dx=heights[y*size+((x-1)&mask)]-heights[y*size+((x+1)&mask)];
            const dy=heights[((y+1)&mask)*size+x]-heights[((y-1)&mask)*size+x];
            const norm=127/Math.sqrt(dx*dx+dy*dy+64*64), j=4*((size-1-y)*size+x);
            rgba[j]=128+norm*dx;
            rgba[j+1]=128+norm*dy;
            rgba[j+2]=128+norm*64;
        }
        ctx.putImageData(rgb,0,0);
        map.image=canvas;
        relief.image.data=new Uint8Array(rgba.buffer);
        map.needsUpdate=relief.needsUpdate=true;
    }));
    // The fourth channel holds its own linear roughness field. Sharing one
    // sampler avoids an extra 21 MiB RGBA page on the integrated renderer.
    const bark=new T.MeshStandardMaterial({map,normalMap:relief,roughnessMap:relief,
        vertexColors:true,emissive:0x130b06,roughness:.96});
    bark.onBeforeCompile=shader=>{
        shader.uniforms.washMix=w.washMix;
        shader.fragmentShader='uniform float washMix;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
            T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g','texelRoughness.a'))
            .replace('#include <opaque_fragment>',`
                vec3 tree=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 intoPath=normalize(vec3(-tree.x,-3.,0.));
                float lit=max(0.,dot(normal,mat3(viewMatrix)*intoPath));
                outgoingLight+=washMix*diffuseColor.rgb*vec3(1.,.53,.32)*(.18+.87*lit);
                #include <opaque_fragment>`);
    };
    return w.enhanceMicroDetail(bark,{tile:.36,normal:.21,contrast:.29,range:13});
}

// Parallel transport a fluted section along the original survey knots. Both
// the collar and the rolled lip of a pruning scar use the last bark frame.
function bough(out,knots,radii,sides,steps) {
    const path=new T.CatmullRomCurve3(knots), segments=knots.length-1;
    const tangent=new T.Vector3(), across=new T.Vector3(), binormal=new T.Vector3();
    const p=new T.Vector3(), last=new T.Vector3(), n=new T.Vector3(), q=new T.Vector3();
    const phase=knots[0].z+knots[0].x*2, scale=1/.79, base=radii[0];
    let arc=0, rim;
    function ring(radius,offset,roll,tint=1) {
        const start=out.positions.length/3;
        for(let i=0;i<=sides;i++) {
            const u=i/sides, a=Math.PI*2*u;
            const ridge=.055*Math.sin(5*a+phase+arc*2)+.036*Math.cos(3*a-arc*3.6);
            n.copy(across).multiplyScalar(Math.cos(a)).addScaledVector(binormal,Math.sin(a));
            q.copy(p).addScaledVector(n,radius*(1+ridge)).addScaledVector(tangent,offset);
            n.multiplyScalar(Math.cos(roll)).addScaledVector(tangent,Math.sin(roll));
            const light=tint*(.96+ridge+.08*n.y);
            out.vertex(q,n,phase+u*2*Math.PI*radius*scale,phase+(arc+offset)*scale,light);
            if(i && rim!==undefined) {
                const a=rim+i, b=start+i;
                out.indices.push(a-1,b-1,a,a,b-1,b);
            }
        }
        rim=start;
    }
    for(let j=0;j<=segments*steps;j++) {
        const t=j/(segments*steps), k=Math.min(segments-1,Math.floor(j/steps));
        path.getPoint(t,p);
        path.getTangent(t,tangent);
        if(!j) across.set(Math.abs(tangent.x)<.9?1:0,0,Math.abs(tangent.x)<.9?0:1);
        else arc+=p.distanceTo(last);
        binormal.crossVectors(across,tangent).normalize();
        across.crossVectors(tangent,binormal).normalize();
        const r=T.MathUtils.lerp(radii[k],radii[k+1],j/steps-k);
        const collar=Math.exp(-arc/(base*1.42));
        const slope=(radii[k]-radii[k+1])/knots[k].distanceTo(knots[k+1]);
        ring(r*(1+.32*collar),0,Math.atan(slope+.21*collar),1-.28*collar);
        last.copy(p);
    }
    const r=radii.at(-1), cut=r>.022 && p.y>floor;
    if(cut) {
        ring(r*.94,r*.24,.71);
        ring(r*.76,r*.29,1.65,.87);
        ring(r*.66,r*.18,1.93,.62);
        ring(r*.59,r*.16,1.57,2.27);
        ring(r*.37,r*.15,1.57,1.54);
    }
    const center=out.positions.length/3;
    q.copy(p).addScaledVector(tangent,r*(cut?.14:.58));
    out.vertex(q,tangent,.5,.5,cut?1.92:.76);
    for(let i=0;i<sides;i++) out.indices.push(center,rim+i+1,rim+i);
    return path;
}

function branches(w,data,bark) {
    const point=i=>new T.Vector3(data[i]*.001,floor+data[i+2]*.001,entry-36-data[i+1]*.002);
    const eye=new T.Vector3().fromArray(views[1].eye);
    const scaffold=[],nearest=new T.Vector3();
    // The survey attaches shoots to straight chords. Snap each socket back
    // onto its parent's spline and taper a heavy shoot to fit a fine tip.
    function socket(knots,radii) {
        const p=knots[0];
        let best=.006**2,parent,fraction;
        for(const segment of scaffold) {
            const t=segment.line.closestPointToPointParameter(p,true);
            const d=segment.line.at(t,nearest).distanceToSquared(p);
            if(d<best) { best=d; parent=segment; fraction=t; }
        }
        if(!parent) return;
        const {path,k,widths}=parent;
        path.getPoint((k+fraction)/(widths.length-1),p);
        const width=T.MathUtils.lerp(widths[k],widths[k+1],fraction);
        const taper=Math.min(1,Math.max(.005,.87*width)/radii[0]);
        if(taper<1) for(let i=0;i<radii.length;i++) radii[i]*=taper;
    }
    let tree;
    // Adjacent records with an identical position AND radius are successive
    // rings of one limb. A new trunk starts each independently culled batch.
    for(let i=0;i<data.length;) {
        const knots=[point(i)],radii=[data[i+3]*.0001];
        if(knots[0].y<floor) {
            if(tree) w.mesh(tree.geometry(),bark);
            tree=new MeshData();
            scaffold.length=0;
        }
        let distance=eye.distanceTo(knots[0]);
        do {
            const a=knots.at(-1), b=point(i+4), r=radii.at(-1);
            if(r>.055) w.block((a.x+b.x)/2,(a.z+b.z)/2,Math.abs(a.x-b.x)+r*1.65,
                Math.abs(a.z-b.z)+r*1.65,Math.min(a.y,b.y)-r,Math.max(a.y,b.y)+r);
            knots.push(b);
            radii.push(data[i+7]*.0001);
            distance=Math.min(distance,eye.distanceTo(b));
            i+=8;
        } while(i<data.length && data[i]===data[i-4] && data[i+1]===data[i-3] &&
            data[i+2]===data[i-2] && data[i+3]===data[i-1]);
        const thick=radii[0]>.075, near=distance<(thick?12:6.5);
        const sides=near?(thick?32:20):thick?16:radii[0]>.027?10:7;
        const steps=near?(thick?5:3):thick?3:2;
        const origin=knots[0].clone();
        socket(knots,radii);
        const path=bough(tree,knots,radii,w.ultra?sides:Math.ceil(sides*.58),w.ultra?steps:Math.ceil(steps*.6));
        for(let k=0;k+1<knots.length;k++) {
            const line=new T.Line3(k?knots[k]:origin,knots[k+1]);
            scaffold.push({line,path,k,widths:radii});
        }
    }
    if(tree) w.mesh(tree.geometry(),bark);
}

// Two intersecting orthographic cuts per spur. Cropping empty atlas margins
// matters on integrated GPUs, especially when looking down the whole tunnel.
function cutout(tile) {
    const positions=[], uv=[], index=[];
    const half = tile===5?.63:tile===4?.41:.36;
    const bottom = tile===5?-.63:-.066;
    const top = tile===5?.63:1.18;
    const anchor = tile===5?.64:.08;
    for(let k=0;k<2;k++) {
        const base = positions.length/3;
        for(const y of [bottom,top]) for(const x of [-half,half]) {
            positions.push(k?0:x,k?x:0,y);
            uv.push((tile%3+.5+x/1.28)/3,(1-Math.floor(tile/3)+(anchor+y)/1.28)/2);
        }
        index.push(base,base+1,base+2,base+1,base+3,base+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);
    return g;
}

function orchard(w, data, atlas, airLight) {
    const range=w.ultra?4.65:2.8;
    const shader = new T.ShaderMaterial({
        uniforms:{atlas:{value:atlas},airLight,time:w.clock,sunDir:w.sunDir,haze:w.sky.horizon,density:{value:0},
            washMix:w.washMix, lampMix:w.lampMix, gaslights:{value:gaslights}, duskMix:w.duskMix},
        side:T.DoubleSide,
        vertexShader:sakuraWash+gaslightField+`
            uniform vec3 airLight;
            uniform float density,time,duskMix;
            uniform vec3 sunDir;
            varying vec2 st;
            varying vec4 tint;
            varying float distanceFade;
            void main(){
                vec3 origin=instanceMatrix[3].xyz;
                // Only tiles 0–3 are flowers. Keep both views of the hedge.
                bool blossom=uv.y>.5 || uv.x<1./3.;
                if(blossom && distance(origin+.5*instanceMatrix[2].xyz,cameraPosition)<=${range}) {
                    gl_Position=vec4(2.,2.,2.,1.);
                    return;
                }
                float phase=dot(origin.xz,vec2(.65,.38));
                vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
                p.xz+=position.z*vec2(.021*sin(phase+time*1.6),.014*cos(phase+time*2.1));
                vec4 view=modelViewMatrix*vec4(p,1.);
                float wrap=.5+.5*dot(instanceMatrix[2].xyz,sunDir);
                float crown=smoothstep(3.,9.,p.y);
                float through=pow(max(0.,dot(normalize(p-cameraPosition),sunDir)),3.);
                vec3 light=airLight*(.79+.31*wrap+.22*crown+.29*through);
                light+=vec3(1.,.53,.24)*gaslightPool(p.xz)*(.54-.37*crown);
                if(blossom) {
                    light+=sakuraUplight(p);
                    light+=vec3(1.,.48,.18)*duskMix*(.12*wrap+.27*through);
                }

                gl_Position = projectionMatrix*view;
                st = uv;
                distanceFade=smoothstep(30.,68.,-view.z);
                float d = density * view.z;
                tint = vec4(light*instanceColor,exp(-d*d));
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            uniform vec3 haze;
            varying vec2 st;
            varying vec4 tint;
            varying float distanceFade;
            void main(){
                // Preserve thin petals as mipmaps average their alpha into the sky.
                vec4 c=texture2D(atlas,st,-distanceFade*.81);
                if(c.a<mix(.245,.079,distanceFade)) discard;
                c.rgb=mix(c.rgb,max(c.rgb,vec3(.67,.49,.46)),distanceFade*.75);
                gl_FragColor=vec4(mix(haze,c.rgb*tint.rgb,tint.a),1.);
            }`
    });
    // Let the cutout silhouettes, including holes between flowers, cast the dapple.
    shader.map=atlas;
    shader.alphaTest=.245;
    const obj = new T.Object3D(), color = new T.Color();
    const rot = new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
    for(let tile=0;tile<6;tile++) {
        const ids=[];
        for(let i=0;i<data.length;i+=7) if(data[i+6]===tile) ids.push(i);
        const mesh = new T.InstancedMesh(cutout(tile),shader,ids.length);
        ids.forEach((i,n)=>{
            obj.position.set(data[i]*.001,floor+data[i+2]*.001,entry-36-data[i+1]*.002);
            obj.rotation.set(data[i+3]/5000,data[i+4]/5000,data[i+5]/5000,'ZYX');
            obj.quaternion.premultiply(rot);
            obj.scale.setScalar(tile===5?1.28:1);
            obj.updateMatrix();
            mesh.setMatrixAt(n,obj.matrix);
            color.setHex([0xfff6f1,0xffdde4,0xfff9f9,0xffd7df,0x9cbd77,0x8d9f71][tile]);
            mesh.setColorAt(n,color.multiplyScalar(.48+.92*w.rng()));
        });
        mesh.castShadow=true;
        mesh.renderOrder=1;
        flowerBatch(w,mesh);
        if(tile<4) floweringSpur(w,mesh,tile,range);
        if(tile===4) {
            const hedge=[];
            for(const i of ids) if(Math.abs(data[i])<3710)
                hedge.push([data[i]*.001,floor+data[i+2]*.001,entry-36-data[i+1]*.002,1.02+.12*Math.cos(i)]);
            hedgeShoots(w,hedge);
        }
    }
    return ()=>{shader.uniforms.density.value=w.scene.fog.density;};
}

// F82 ground scatter and the actual animated petal origins use the same
// notched outline. Only the airborne batch needs a matrix upload each frame.
function petals(w, litter, wind, light) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([
        0,-.009,0, .008,.001,0, .006,.009,0, 0,.007,.002, -.006,.009,0, -.008,.001,0
    ],3));
    g.setIndex([0,1,3,1,2,3,0,3,5,3,4,5]);
    const m = new T.MeshBasicMaterial({side:T.DoubleSide});
    const obj = new T.Object3D(), color = new T.Color();
    const ground = new T.InstancedMesh(g,m,litter.length/3);
    const air = new T.InstancedMesh(g,m,wind.length/6);
    for(const mesh of [ground,air]) {
        w.scene.add(mesh);
        for(let n=0;n<mesh.count;n++) mesh.setColorAt(n,
            color.setHex([0xffd5cd,0xffacbc,0xffede5][n%3]).multiplyScalar(.5+.5*w.rng()));
    }
    for(let i=0;i<litter.length;i+=3) {
        obj.position.set(litter[i]*.001,floor+.003,entry-36-litter[i+1]*.002);
        obj.rotation.set(-Math.PI/2,0,litter[i+2]/5000);
        obj.updateMatrix();
        ground.setMatrixAt(i/3,obj.matrix);
    }
    air.instanceMatrix.setUsage(T.DynamicDrawUsage);
    air.frustumCulled=false;
    const blush=new T.Color(.43,.32,.38);
    return t=>{
        m.color.copy(light.value).lerp(blush,w.washMix.value);
        for(let i=0;i<wind.length;i+=6) {
            const a = wind[i+5]/5000, phase = a+t*3;
            const y = T.MathUtils.euclideanModulo(wind[i+2]*.001-t*(.49+.12*Math.sin(a)),3.7);
            const ease = Math.min(1,y*3,(3.7-y)*3);
            obj.position.set(wind[i]*.001+ease*.32*Math.sin(phase),
                floor+.006+y,entry-36-wind[i+1]*.002+ease*.19*Math.cos(phase));
            obj.rotation.set(-Math.PI/2+ease*(wind[i+3]/5000+Math.sin(phase)),
                ease*Math.cos(phase*1.3),a+t*2.1);
            obj.scale.setScalar(1.64*ease);
            obj.updateMatrix();
            air.setMatrixAt(i/6,obj.matrix);
        }
        air.instanceMatrix.needsUpdate=true;
    };
}


export function build(w) {
    const airLight = {value:new T.Color()};
    const bounce = new T.Color();
    const bark = cherryBark(w);
    const atlas = loadSurfaceTexture(asset('sprays.webp'),w,{srgb:true,anisotropy:4});
    w.scatterScale.value=.58;
    w.dome.fragmentShader = w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',
        'gl_FragColor = vec4(mix(horizon,sky,smoothstep(.04,.39,h)),1.);');
    w.sun.shadow.normalBias=.026;
    w.sun.shadow.radius=3.1;
    park(w);
    w.load(architecture(w,airLight));
    let animate;
    w.load(loadBin(asset('avenue.bin'),w).then(bytes=>{
        const [limbs,plants,fallen,wind] = new Uint32Array(bytes,0,4);
        if (16+2*(limbs*8+plants*7+fallen*3+wind*6)!==bytes.byteLength)
            throw new Error('Invalid Osaka avenue layout');
        let offset=16;
        function read(n) {
            const v = new Int16Array(bytes,offset,n);
            offset+=2*n;
            return v;
        }
        branches(w,read(limbs*8),bark);
        const haze = orchard(w,read(plants*7),atlas,airLight);
        const flutter = petals(w,read(fallen*3),read(wind*6),airLight);
        animate = t=>{haze();flutter(t);};
    }));
    return {
        partition:w.streetPartition,
        views, radius:98, ceiling:73, flightMargin:12, landingRadius:90, walkFov:55,
        ground:(x,z)=>x<-13.5 && x>-51.5 ? 0 : floor,
        walkable:(x,z)=>x>=-13.48 || x<=-51.5,
        shadow:[0,3,-10,82], fog:.0067, driftCount:0,
        light:[
            [[-.86,.53,-.91],0xffeddc,5.38,2.06,1.09,0xdbe1e7,0x82b8ea,'dawn'],
            [[-.92,.31,.42],0xffae63,4.68,1.32,.99,0xf2ac8e,0x87618a,'dusk'],
            [[-.45,.87,-.38],0x9bc1ff,.86,.82,.87,0x343f6e,0x121e47,'night']
        ],
        update(t) {
            const wash=w.washMix.value;
            bounce.setRGB(.22-.16*wash,.24-.15*wash,.27-.10*wash);
            airLight.value.copy(w.sun.color).multiplyScalar(w.sun.intensity*.14).add(bounce);
            animate?.(t);
        }
    };
}

