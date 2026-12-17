import { fern as frond } from './groundcover.js?v=109';
import { staticPatches, groundTiles } from './surfaces.js?v=109';
import { loadBin, loadGlb, loadSurfaceTexture, registerGlbColliders, sceneAssetUrl } from './glb-assets.js?v=109';
import { mergeGeometries, mergeVertices } from '../vendor/utils/BufferGeometryUtils.js?v=109';
import * as T from 'three';

// Frame 84. Blender's (x,y,z) becomes (4.2+1.25x, 3.4+1.25z, -4.2-1.25y).
// The existing tour passes the two open galleries on opposite sides of this corner.
const floor = 3.4, ceiling = 8.225, half = Math.PI / 2, tau = 2 * Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = v => (v = clamp(v), v * v * (3 - 2 * v));
const { sin, cos, abs, hypot, max, min } = Math;
const inHall = (x,z) => x>=-5.8 && x<=5.325 && z>=-5.325 && z<=5.8;
const indoor = (x,y,z) => inHall(x,z) && y<ceiling+.3;
const roofSlope = (x,z) => 6.95-max(1.54*abs(x+.8)-3.753,abs(z-.8));
const roofTop = h => 8.56+h*(.165+.028*h);
const asset = name => sceneAssetUrl('09_rurikoin',name);

function pondEdge(angle) {
    return 1 + .092*sin(angle*3) + .064*sin(angle*5+.52) + .031*cos(angle*8);
}

// Use the same bend for the bed, bank stones, reflected surface and carp.
const bend=z=>.33*sin(z*1.04)+.15*cos(.56*z);
const river=z=>-26+2.6*sin(.16*z)+1.8*cos(.053*z);
const bridgeZ=-1.42;
const bridge=x=>.42+.28*max(0,1-((x-7.19)/1.94)**2);
function pondDistance(x,z) {
    const u=(x-7.32-bend(z))/1.37, v=(z-.9)/5.45;
    return hypot(u,v)/pondEdge(Math.atan2(v,u));
}

function earth(x,z) {
    const d=pondDistance(x,z);
    if (d<1) return -.72+.69*smooth((d-.66)/.34);
    const u=(x-4.2)/1.25, v=(-z-4.2)/1.25;
    const hill=.47*max(0,max(u,v)-4)+.45*cos(.53*u+.21*v)*sin(.69*v);
    const r=hypot(x,z);
    const ridge=(8+3*sin(x*.21+z*.13)+2*cos(z*.19))*smooth((r-16)/30)+.19*max(0,r-42);
    const moss=.09*sin(x*1.4+z*.6)+.074*cos(x*.73-z*.88)+.034*sin(x*3.2)*cos(z*3.1);
    const rise=max(.21+moss,-1.34+min(8,hill)*1.25);
    const dr=abs(x-river(z));
    const hills=(9*sin(x*.087+z*.06)+6*cos(z*.19)+4*sin(.36*x+.23*z))*smooth((r-36)/55);
    const bank=-.03+smooth((d-1)/.29)*(rise+ridge+hills);
    return -1.5+(bank+1.5)*smooth((dr-2.4)/4.2);
}

function ground(x,z,y=0) {
    const slope=roofSlope(x,z);
    if (y>=ceiling+.17 && slope>=0) return roofTop(slope)+.14;
    if(abs(z-bridgeZ)<.57 && x>=5.25 && x<=9.13 && y<3.14) return bridge(x);
    if(inHall(x,z)) {
        if(y<3.14 && (x>=4.1 || z<=-4.1)) return .42;
        return floor;
    }
    if(x>=-7.54 && x< -5.8 && z>=-5.32 && z<=1.16)
        return floor*(1-Math.floor((z+5.32)/.324)/20);
    return earth(x,z);
}

// One linear page packs both slopes, thread brightness and roughness. The rush
// and brocade have their own repeat lengths; the diamond sits inside a 36 mm hem.
function weave(w,heri) {
    const n=heri?512:w.ultra?2048:512, data=new Uint8Array(n*n*4);
    const rib=heri?128:w.ultra?512:128, warp=heri?112:w.ultra?80:20;
    const height=new Float32Array(n*n);
    let seed=133;
    for(let y=0,i=0;y<n;y++) {
        const v=y/n, cross=cos(tau*v*warp);
        for(let x=0;x<n;x++,i++) {
            const u=x/n;
            seed=(Math.imul(seed,1664525)+1013904223)>>>0;
            const fleck=seed/4294967296-.5;
            const ridge=cos(tau*u*rib+.41*cross+.22*sin(tau*v*9));
            const thread=.5+.5*ridge;
            let value=thread*(.78+.22*cross), silk=0;
            if(heri) {
                const diamond=abs(u*4-Math.round(u*4))+abs(v*4-Math.round(v*4));
                silk=smooth((.057-abs(diamond-.34))/.038)+.6*smooth((.12-diamond)/.045);
                value=.44+.24*ridge+.22*cross+.1*silk;
            }
            height[i]=value+.11*fleck;
            data[i*4+2]=clamp(.29+.44*value+.22*fleck+.23*silk)*255;
            data[i*4+3]=clamp((heri?.72:.91)-.14*value+.08*fleck)*255;
        }
    }
    const mask=n-1;
    for(let y=0,i=0;y<n;y++) for(let x=0;x<n;x++,i++){
        data[4*i]=128+64*(height[y*n+((x-1)&mask)]-height[y*n+((x+1)&mask)]);
        data[4*i+1]=128+64*(height[((y-1)&mask)*n+x]-height[((y+1)&mask)*n+x]);
    }
    const page=new T.DataTexture(data,n,n);
    page.wrapS=page.wrapT=T.RepeatWrapping;
    page.generateMipmaps=true;
    page.minFilter=T.LinearMipmapLinearFilter;
    page.magFilter=T.LinearFilter;
    page.anisotropy=w.anisotropy;
    page.needsUpdate=true;
    w.externalMaps.push(page);
    return page;
}

// The F084 export stores 6 x 3² quads per timber (6 x 5² on the lacquer).
// Work in metres after expanding the signed, normalized GLB coordinates. Keep
// the original weighted bevels, AO and sky samples on every retained part.
function fitJoinery(w,node,own) {
    const src=node.geometry, {position,normal}=src.attributes;
    const name=node.material.name, lacquer=name==='RoIro';
    if(name.startsWith('Leaf')) {
        node.matrixWorld.decompose(node.position,node.quaternion,node.scale);
        node.updateMatrix();
        return;
    }
    const stride=lacquer?600:216;
    const p=new T.Vector3(), n=new T.Vector3(), bounds=new T.Box3();
    const points=new T.Float32BufferAttribute(new Float32Array(position.count*3),3);
    const uv=new T.Float32BufferAttribute(new Float32Array(position.count*2),2);
    const pieces=[];
    const cap=node.name.startsWith('Solid_Baluster_cap');
    const boards=name==='Veranda' || /^Solid_(Soffit|Ceiling)/.test(node.name);
    for(let i=0;i<position.count;i+=stride) {
        bounds.makeEmpty();
        const end=min(i+stride,position.count);
        for(let j=i;j<end;j++) {
            p.fromBufferAttribute(position,j).applyMatrix4(node.matrixWorld);
            bounds.expandByPoint(p);
            points.setXYZ(j,p.x,p.y,p.z);
        }
        const size=bounds.getSize(new T.Vector3()), center=bounds.getCenter(new T.Vector3());
        const axis=size.x>=max(size.y,size.z)?0:size.y>size.z?1:2;
        const seed=i/stride+center.x*1.7+center.z*3.1;
        if(cap || boards) {
            const along=axis===2?2:0, across=2-along;
            const length=size.getComponent(along), width=size.getComponent(across);
            const rows=cap || name==='Veranda'?1:Math.ceil(width/.218);
            if(boards && name!=='Veranda') {
                // Keep the plank reveals dark where the deep eaves overhang open air.
                const lining=w.chamferBoxGeo(size.x-.008,.012,size.z-.008,{segments:2,tile:.6});
                lining.translate(center.x,bounds.max.y-.011,center.z);
                const shade=new T.Float32BufferAttribute(new Float32Array(lining.attributes.position.count*3),3);
                for(let j=0;j<shade.count;j++) shade.setXYZ(j,.18,0,0);
                lining.setAttribute('color',shade);
                pieces.push(lining);
            }
            for(let row=0;row<rows;row++) {
                const pitch=width/rows;
                const cuts=[0];
                if(!cap) {
                    // Butt joints stagger between courses. Seams finish above the subfloor.
                    for(let x=2.05+1.42*(.5+.5*sin(17*(row+seed)));x<length-.8;x+=3.68) cuts.push(x);
                }
                cuts.push(length);
                for(let k=1;k<cuts.length;k++) {
                    const len=cuts[k]-cuts[k-1], opts={tile:.49,seed:seed+row*3+k,segments:w.ultra?3:2};
                    const part=cap ? w.profileRailGeo(len,width,size.y,{...opts,bevel:.00875,crown:.009})
                        : w.plankGeo(len-.0028,pitch-.0032,size.y,opts);
                    if(along===2) part.rotateY(-half);
                    const origin=center.clone();
                    origin.setComponent(across,bounds.min.getComponent(across)+pitch*(row+.5));
                    origin.setComponent(along,bounds.min.getComponent(along)+(cuts[k]+cuts[k-1])*.5);
                    part.translate(...origin.toArray());
                    const pos=part.attributes.position, shade=[];
                    // Preserve the baked exposure of the outside edge, and deepen
                    // contact shadows down the board reveals.
                    for(let j=0;j<pos.count;j++) {
                        p.fromBufferAttribute(pos,j);
                        const up=part.attributes.normal.getY(j);
                        const outer=smooth((max(p.x,-p.z)-3.22)/2.08);
                        const wear=.5+.5*sin(17*seed+row*11+k*3);
                        shade.push((.56+.37*max(0,up))*(.93+.07*wear),
                            cap?.48+.17*up:.18+.51*outer,0);
                    }
                    part.setAttribute('color',new T.Float32BufferAttribute(shade,3));
                    pieces.push(part);
                }
            }
            continue;
        }
        // Project the six faces separately, including end grain. A quad has
        // four private vertices, so corner seams never stretch over a face.
        const tile=name==='Heri'?.145:name==='Igusa'?1.12:name==='Kozo'?.27:.49;
        for(let j=i;j<end;j+=4) {
            n.fromBufferAttribute(normal,j);
            const face=abs(n.x)>=max(abs(n.y),abs(n.z))?0:abs(n.y)>abs(n.z)?1:2;
            const v=face===axis?(axis+1)%3:axis, u=3-v-face;
            for(let a=j;a<min(j+4,end);a++){
                p.fromBufferAttribute(points,a);
                uv.setXY(a,p.getComponent(u)/tile+(name==='Heri'?-center.getComponent(u)/tile:seed%1),
                    p.getComponent(v)/tile+(name==='Heri'?0:(seed*.31)%1));
            }
        }
    }
    if(pieces.length) {
        node.geometry=mergeGeometries(pieces);
        own(node.geometry);
    } else {
        src.setAttribute('position',points);
        src.setAttribute('uv',uv);
        src.deleteAttribute('tangent');
        src.boundingBox=src.boundingSphere=null;
    }
    node.position.set(0,0,0);
    node.scale.setScalar(1);
    node.updateMatrix();
}

// Keep the collision envelopes registered from the master. Batch only pieces
// that share lighting and vertex layout, without baking transforms twice.
function batchTimber(root,own) {
    const batches=new Map();
    for (const node of root.children) {
        if (!node.name.startsWith('Solid_')) continue;
        const key=node.name.replace(/_\d+$/,'');
        if (!batches.has(key)) batches.set(key,[]);
        batches.get(key).push(node);
    }
    for (const [name,nodes] of batches) {
        if (nodes.length<2) continue;
        const geometry=mergeGeometries(nodes.map(node=>node.geometry));
        own(geometry);
        const mesh=new T.Mesh(geometry,nodes[0].material);
        mesh.name=name;
        root.remove(...nodes);
        root.add(mesh);
    }
}

// The desk hides everything below it whose projection fits inside the flat top.
// Reject whole static batches, never parts of a tree seen in the virtual camera.
function deskOcclusion(w,mirror) {
    let low;
    const patches=[],vp=new T.Matrix4(),frustum=new T.Frustum();
    // Rebuild visibility for each real/virtual camera. A garden tile can
    // straddle the main frustum while falling outside the clipped mirror.
    w.scene.onBeforeRender=(renderer,scene,camera)=>{
        frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        for(const {o,box} of patches) {
            o.visible=(o.castShadow && renderer.shadowMap.needsUpdate) || frustum.intersectsBox(box);
        }
    };
    const bounds=new T.Box3().setFromObject(mirror);
    const previous=new T.Vector3(Infinity,Infinity,Infinity);
    let shadows;
    return (camera,refresh)=>{
        const eye=camera.position;
        if (previous.equals(eye) && shadows===refresh) return;
        shadows=refresh;
        previous.copy(eye);
        if (!low) {
            low=[];
            w.scene.traverse(o=>{
                if (!o.isMesh || o.material.transparent || !o.frustumCulled || o===mirror ||
                    o.instanceMatrix?.usage===T.DynamicDrawUsage) return;
                const box=new T.Box3().setFromObject(o);
                if(o.renderOrder===1 && o.isInstancedMesh && box.max.y>bounds.min.y) {
                    patches.push({o,box:box.expandByScalar(.1)});
                } else if (box.max.y<bounds.min.y-.001) low.push({o,box});
            });
        }
        const h=eye.y-bounds.max.y;
        const over=eye.x>=bounds.min.x && eye.x<=bounds.max.x && eye.z>=bounds.min.z && eye.z<=bounds.max.z;
        for (const {o,box} of low) {
            const t=h/(eye.y-box.max.y);
            o.visible=refresh || !over || h<=0 || h>3.09 ||
                eye.x+t*(box.min.x-eye.x)<bounds.min.x || eye.x+t*(box.max.x-eye.x)>bounds.max.x ||
                eye.z+t*(box.min.z-eye.z)<bounds.min.z || eye.z+t*(box.max.z-eye.z)>bounds.max.z;
        }
    };
}

function fitShoin(root,w,own) {
    root.position.set(4.2,floor,-4.2);
    root.scale.setScalar(1.25);
    registerGlbColliders(root,w,{filter:o=>o.name.startsWith('Solid_')});
    let roiro;
    for(const o of root.children) {
        if(!o.isMesh) continue;
        fitJoinery(w,o,own);
        if(o.material.name==='RoIro') {
            if(!roiro) {
                const {name,color,vertexColors,map,normalMap,roughness}=o.material;
                roiro=new T.MeshPhysicalMaterial({name,color,vertexColors,map,normalMap,roughness});
                own(roiro);
                roiro.clearcoat=.88;
                roiro.clearcoatRoughness=.094;
                roiro.clearcoatNormalMap=w.texture('wood-n');
                roiro.clearcoatNormalScale.setScalar(.035);
            }
            o.material=roiro;
        }
    }
    root.position.setScalar(0);
    root.scale.setScalar(1);
    batchTimber(root,own);
    const materials=new Set();
    root.traverse(o=>{
        if (!o.isMesh) return;
        o.castShadow=true;
        o.renderOrder=-1;
        const m=o.material;
        if (materials.has(m)) return;
        materials.add(m);
        m.fog=false;
        const paper=m.name==='Kozo', leaf=m.name.startsWith('Leaf');
        const lacquer=m.name==='RoIro', heri=m.name==='Heri', matting=heri||m.name==='Igusa';
        if(matting) {
            m.map=m.normalMap=weave(w,heri);
            m.roughnessMap=null;
            m.color.setRGB(...(heri?[.038,.064,.062]:[.285,.208,.104]));
        } else if(paper) {
            m.map=w.texture('paper',1,1,true);
            m.normalMap=w.texture('paper-n');
            m.roughnessMap=w.texture('micro');
            m.color.multiplyScalar(.72);
        } else if(!leaf) {
            // The baked planks include dark joints in the colour scan. A
            // continuous cut of cedar keeps those joints off the handrail.
            if(!lacquer) {
                m.map=w.texture('wood',1,1,true);
                m.normalMap=w.texture('wood-n');
                m.color.multiply(new T.Color(.147,.115,.093));
            }
            m.normalScale.setScalar(lacquer?.12:.85);
            m.roughnessMap=w.texture('micro');
            m.roughness*=.82;
        }
        m.customProgramCacheKey=()=>m.name;
        m.onBeforeCompile=shader=>{
            Object.assign(shader.uniforms,{duskMix:w.duskMix,lampMix:w.lampMix,sunDir:w.sunDir});
            if(matting) shader.fragmentShader=shader.fragmentShader
                .replace('#include <map_fragment>', `
                    vec4 weave=texture2D(map,vMapUv);
                    diffuseColor.rgb*=.28+1.48*weave.b;
                `)
                .replace('#include <roughnessmap_fragment>','float roughnessFactor=weave.a;')
                .replace('#include <normal_fragment_maps>',
                    'normal=normalize(tbn*vec3((weave.rg-.5)*1.72,1.));');
            // R: short-range AO, G: unobstructed hemisphere, B: bevel wear.
            shader.vertexShader='varying vec3 timberPoint;\n'+shader.vertexShader.replace(
                '#include <project_vertex>', '#include <project_vertex>\ntimberPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
            shader.fragmentShader=`
                varying vec3 timberPoint;
                uniform float duskMix,lampMix;
                uniform vec3 sunDir;
            `+shader.fragmentShader
                .replace('#include <color_fragment>',lacquer ?
                    'diffuseColor.rgb*=1.+vec3(37.,17.,8.)*vColor.b;' : '')
                .replace('#include <opaque_fragment>',`
                    vec3 p=timberPoint;
                    float opening=smoothstep(-4.,5.,max(p.x,-p.z));
                    float lintel=smoothstep(5.8,7.3,p.y);
                    float underDesk=1.-smoothstep(2.98,3.42,max(abs(p.x+.119),abs(p.z-.119)));
                    float light=(.10+.32*opening+.72*vColor.g)*(.43+.57*vColor.r);
                    light*=1.-.76*underDesk*(1.-smoothstep(3.4,3.75,p.y));
                    ${matting?'light+=.049+.037*vColor.r;':''}
                    light*=1.-.63*lintel;
                    float nearWindow=smoothstep(3.75,4.17,max(p.x,-p.z));
                    float reflection=nearWindow*(1.-smoothstep(5.6,6.6,p.y));
                    vec3 bounce=mix(vec3(1.12,.48,.39),vec3(1.17,.83,.39),smoothstep(-1.,1.,p.x+p.z));
                    outgoingLight=(outgoingLight*.42+diffuseColor.rgb*bounce*.59)*light;
                    vec3 wash=mix(vec3(.035,.005,.004),vec3(.036,.025,.003),smoothstep(-1.,1.,p.x+p.z));
                    outgoingLight+=wash*nearWindow*(.24+.76*smoothstep(4.21,4.93,max(p.x,-p.z)))*smoothstep(6.17,6.47,p.y)*(1.-smoothstep(6.55,6.8,p.y));
                    outgoingLight+=reflection*vec3(.034,.02,.013)*(.69+vColor.r*.42);
                    ${paper?'outgoingLight=diffuseColor.rgb*(.052+.078*vColor.r+.025*abs(dot(normal,normalize(vViewPosition))));':''}
                    // Follow the low sun back to the two open galleries. The
                    // lintel cuts the amber bounce off as it crosses the room.
                    vec2 reach=vec2(4.2-p.x,4.2+p.z)/max(vec2(.05),vec2(sunDir.x,-sunDir.z));
                    float rayHeight=p.y+max(0.,min(reach.x,reach.y))*sunDir.y;
                    float rake=duskMix*(1.-smoothstep(5.85,6.56,rayHeight))*light;
                    outgoingLight+=diffuseColor.rgb*vec3(1.15,.42,.095)*rake;
                    ${paper?'outgoingLight+=diffuseColor.rgb*vec3(.62,.28,.08)*lampMix*lampMix*(.46+.54*vColor.r);':
                        'outgoingLight+=vec3(.024,.009,.003)*lampMix*vColor.r*(.45+.55*opening);'}
                    ${leaf?'outgoingLight=diffuseColor.rgb*.79;':''}
                    #include <opaque_fragment>
                `);
        };
        if(!leaf) w.enhanceMicroDetail(m,{tile:matting?.21:.38,normal:lacquer?.027:.14,
            roughness:lacquer?.18:.57,contrast:lacquer?.09:.25,range:11});
    });
    return [root];
}

// Cache the reflected garden only while the optical transform is unchanged.
// Koi, ripples and glints remain in the live pass. The two mirrors have
// independent visibility, so track refresh requests separately.
function reflectionCache(w) {
    const view=new T.Matrix4(),lens=new T.Matrix4(),sun=new T.Vector3(),light=new T.Color();
    let changed=0;
    w.mirrorEpoch=0;
    return camera=>{
        if(view.equals(camera.matrixWorld) && lens.equals(camera.projectionMatrix) &&
            sun.equals(w.sunDir.value) && light.equals(w.sunColor.value)) return;
        view.copy(camera.matrixWorld);
        lens.copy(camera.projectionMatrix);
        sun.copy(w.sunDir.value);
        light.copy(w.sunColor.value);
        w.mirrorEpoch=++changed;
    };
}

function cachedView(w,interval) {
    let epoch=-1,refreshed=-1;
    return ()=>{
        const now=w.clock.value;
        if(epoch===w.mirrorEpoch && now-refreshed<interval) return true;
        epoch=w.mirrorEpoch;
        refreshed=now;
        return false;
    };
}

// Reuse the shared oblique camera, clipping, cache and visibility. Only the
// lacquer pass needs a native-resolution destination. Compensate the integer
// viewport rounding so a rail never jumps a fraction of a pixel on a pan.
function nativeReflection(w,mirror) {
    if(!w.ultra) return;
    const uniforms=mirror.material.uniforms;
    const source=uniforms.reflection.value.renderTarget, target=source.clone();
    w.glbResources.add(target);
    uniforms.reflection.value=target.texture;
    const before=w.scene.onBeforeRender;
    w.scene.onBeforeRender=(renderer,scene,camera,current)=>{
        before(renderer,scene,camera,current);
        if(current!==source) return;
        const {width,height}=renderer.domElement;
        target.setSize(width,height);
        const {x,y,z,w:rows}=source.viewport;
        const sx=width/source.width, sy=height/source.height;
        const left=Math.floor(x*sx), bottom=Math.floor(y*sy);
        const cols=Math.ceil((x+z)*sx)-left, lines=Math.ceil((y+rows)*sy)-bottom;
        target.scissor.set(left,bottom,cols,lines);
        target.scissorTest=true;
        target.viewport.copy(target.scissor);
        uniforms.crop.value.set(cols/(z*sx),lines/(rows*sy),
            (left-x*cols/z)/width,(bottom-y*lines/rows)/height);
        renderer.setRenderTarget(target);
    };
    w.scene.onAfterRender=renderer=>{
        if(renderer.getRenderTarget()===target) renderer.setRenderTarget(source);
    };
}

function urushi(w) {
    // Exclude the 12 mm radius. Keep the physical bevel, apron, petiole and ribs.
    const size=1.25*(4.99-.024);
    const mirror=w.mirror(new T.PlaneGeometry(size,size).rotateX(-half),-.11875,4.30012,.11875,
        false,cachedView(w,.119));
    mirror.renderOrder=-2;
    const m=mirror.material;
    m.polygonOffset=true;
    m.polygonOffsetFactor=-.1;
    m.polygonOffsetUnits=-1;
    m.uniforms.crop={value:new T.Vector4(1,1,0,0)};
    m.uniforms.polish={value:w.texture('micro')};
    m.fragmentShader=`
        uniform sampler2D reflection,surface,polish;
        uniform vec4 crop;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 uv=(mirrorCoord.xy/mirrorCoord.w*.5+.5)*crop.xy+crop.zw;
            vec2 st=worldPos.zx/.62;
            vec4 finish=texture2D(polish,st*1.82);
            float grain=texture2D(surface,st).g-.78;
            float rough=.012+.026*(1.-finish.g)+.009*abs(grain);
            vec2 slope=(finish.rb-.5)*.14+vec2(grain,.0)*.07;
            uv+=slope/vec2(textureSize(reflection,0));
            vec3 reflected=texture2D(reflection,uv).rgb;
            vec3 eye=normalize(cameraPosition-worldPos);
            vec3 normal=normalize(vec3(slope.y*.003,1.,slope.x*.003));
            float grazing=pow(1.-abs(dot(eye,normal)),5.);
            vec3 wood=vec3(.005,.00135,.0006)*(.98+grain*.32+(finish.a-.5)*.17);
            float coat=(.54+.43*grazing)*(1.-rough);
            gl_FragColor=vec4(wood+reflected*coat,1.);
        }`;
    const occlude=deskOcclusion(w,mirror);
    nativeReflection(w,mirror);
    return {
        occlude,
        update(eye){
            const height=eye.position.y-mirror.position.y;
            m.colorWrite=m.depthWrite=height>=.005 && height<=3.09;
        }
    };
}

// Static joinery shares a draw per finish. Use full-sized bevels on posts
// and a smaller return on the recessed kumiko and paper stops.
function carpentry(w) {
    const lots=new Map();
    function put(m,x,y,z,g) {
        if(!lots.has(m)) lots.set(m,[]);
        lots.get(m).push(g.translate(x,y,z));
    }
    function cut(m,x,y,z,a,b,c) {
        const bevel=min(.006,.09*min(a,b,c));
        put(m,x,y,z,w.chamferBoxGeo(a,b,c,{bevel,segments:2,tile:m.name==='paper'?.25:.57,seed:x+y*13+z*7}));
    }
    function deck(m,x,y,z,length,width,thickness,alongZ,i) {
        const n=Math.ceil(length/3.8);
        let start=-length*.5;
        for(let k=1;k<=n;k++) {
            const end=k===n?length*.5:length*(k/n-.5)+.33*sin(i*7+k*3.4);
            const g=w.plankGeo(end-start-.003,width-.0035,thickness,{tile:.55,segments:2,seed:7*i+k});
            if(alongZ) g.rotateY(-half);
            const d=(start+end)*.5;
            put(m,x+(alongZ?0:d),y,z+(alongZ?d:0),g);
            start=end;
        }
    }
    return {cut,deck,finish(){
        for(const [m,list] of lots) w.mesh(mergeGeometries(list),m);
        lots.clear();
    }};
}

export function build(w) {
    w.indoor=indoor;
    w.soil=earth;
    w.scatterScale.value=.28;
    const updateCache=reflectionCache(w);
    const upper=[];
    w.overstory=mesh=>upper.push(mesh);
    const polish=urushi(w);
    w.load(loadGlb(asset('shoin.glb'),w,{
        requiredMaps:['map','normalMap','roughnessMap'],prepare:(root,own)=>fitShoin(root,w,own)
    }));
    // The frozen set ends at the second floor. Complete the exterior under its deck.
    const wood=w.mat('wood',0x4c2b1c), tile=w.mat('tile',0x485264);
    const {cut,deck,finish}=carpentry(w);
    const paper=w.mat('paper',0xe6d0a9);
    paper.onBeforeCompile=shader=>{
        shader.uniforms.lampMix=w.lampMix;
        shader.fragmentShader='uniform float lampMix;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 fibre=vMapUv*vec2(1.6,.26);
            float pulp=texture2D(map,fibre).r;
            outgoingLight+=diffuseColor.rgb*(.046+.078*pulp);
            outgoingLight+=diffuseColor.rgb*vec3(.72,.32,.092)*lampMix*(.54+.46*pulp);
            #include <opaque_fragment>
        `);
    };
    w.enhanceMicroDetail(paper,{normal:.09,tile:.19,contrast:.34});
    const plaster=w.mat('plaster',0xb7a58a,3,2);
    const stone=granite(w,0x85827a,.41);
    w.block(-.8,.8,9.77,9.77,-3,3.12);
    // Lower engawa runs underneath the open L of the upper floor.
    const sill=w.mat('wood',0x965e3e);
    w.enhanceMicroDetail(sill,{tile:.37,normal:.16,contrast:.29,range:11});
    for(let i=0;i<8;i++) {
        deck(sill,4.175+i*.152,.36,.85,9.9,.152,.12,true,i);
        deck(sill,-.24,.36,-4.175-i*.152,11.12,.152,.12,false,i+8);
    }
    for(let i=0;i<20;i++) {
        const h=floor*(1-i/20),z=-5.32+(i+.5)*.324;
        cut(sill,-6.67,h-.047,z,1.74,.094,.321);
        cut(wood,-6.67,h-.13,z+.13,1.72,.17,.064);
        if(i%3===0 || i===19) cut(wood,-7.46,h+.42,z,.088,1.18,.088);
        w.block(-7.46,z,.1,.324,-.2,h+1.03);
    }
    for(const x of [-7.46,-5.88]) {
        w.beam(wood,[x,3.18,-5.32],[x,-.22,1.16],.126);
        if(x< -7) w.beam(sill,[x,4.46,-5.32],[x,1.06,1.16],.063);
    }
    for(const sign of [-1,1]) {
        for(let j=0;j<6;j++) {
            const a=sign===1&&j===2 ? -.45 : -5.31+j*2.12;
            const x=sign===1?5.13:a, z=sign===1?a:-5.13;
            cut(wood,x,1.66,z,.148,2.95,.148);
            cut(wood,x,2.943,z,.197,.076,.197);
            cut(sill,x,2.998,z,.22,.04,.22);
            cut(wood,x,.459,z,.18,.078,.18);
            w.block(sign===1?5.13:a,sign===1?a:-5.13,.15,.15,.2,3.2);
        }
    }
    // Close the band between the imported lintels and the deep eaves.
    for(const d of [-5.75,5.27]) {
        cut(wood,d,8.28,.24,.17,.32,11.16);
        cut(wood,-.24,8.28,-d,11.16,.32,.17);
    }
    w.block(-.8,.8,13.9,13.9,8.42,8.56);
    for(let i=0;i<58;i++) deck(wood,-.8,8.47,-6.15+(i+.5)*13.9/58,13.9,13.9/58,.1,false,i);
    for (const axis of [0,1]) for (const sign of [-1,1]) {
        const wall=(mat,s,h,d,width,height,depth)=>{
            const t=sign*(4.72+d);
            cut(mat,-.8+(axis?t:s),h,.8+(axis?s:t),
                axis?depth:width,height,axis?width:depth);
        };
        wall(plaster,0,1.42,0,9.5,3.23,.15);
        wall(wood,0,.49,.1,9.55,.96,.1);
        wall(wood,0,2.85,.14,9.8,.23,.23);
        for(let i=-2;i<=2;i++){
            const s=i*1.88;
            wall(paper,s,1.85,.1,1.77,1.6,.038);
            for(let j=-4;j<=4;j++) wall(wood,s+.19*j,1.85,.146,.022,1.62,.045);
            for(let j=-4;j<=4;j++) wall(wood,s,1.85+j*.2,.146,1.8,.024,.05);
        }
        for(let j=0;j<=5;j++) wall(wood,(j-2.5)*1.88,1.42,.15,.16,3.25,.22);
        wall(wood,0,3.02,.81,11.1,.16,.18);
    }
    for (let i=0;i<11;i++) {
        const d=.9*i;
        cut(wood,-5.3+d,8.18,.8,.045,.09,9.93);
        cut(wood,-.8,8.18,-3.7+d,9.93,.09,.045);
    }
    roof(w,tile,wood);
    writingRoom(w,wood,paper);
    const bounce=new T.PointLight(0xffbf79,0,8);
    bounce.position.set(-3.53,6.2,3.94);
    // The stone lantern lights the bank. A second, concealed source grazes
    // the arch from the waterline only as the garden illumination comes up.
    const lantern=new T.PointLight(0xffb25b,0,4.8);
    lantern.position.set(8.98,earth(8.98,-2.5)+1.4,-2.5);
    const arch=new T.PointLight(0xffb867,0,4.4);
    arch.position.set(6.65,.28,bridgeZ-1.57);
    w.scene.add(bounce,lantern,arch);
    // Inset shoji on both returns. Keep the alcove and the entry clear.
    for(let i=0;i<6;i++) {
        const u=-4.79+1.62*i;
        for(const side of [0,1]) {
            if(side && i<4) continue;
            const panel=(m,s,y,d,a,h,b)=>cut(m,side?-d:s,y,side?-s:d,
                side?b:a,h,side?a:b);
            panel(paper,u,5.16,5.69,1.59,2.52,.032);
            for(let j=-4;j<=4;j++) panel(wood,u+.19*j,5.16,5.66,.031,2.56,.057);
            for(let j=-5;j<=5;j++) panel(wood,u,5.16+j*.25,5.65,1.61,.028,.066);
            panel(wood,u-.803,5.78,5.65,.094,4.79,.135);
            panel(wood,u,6.51,5.62,1.63,.146,.19);
        }
    }
    finish();
    enclosure(w,wood,stone,tile);

    const atlas=loadSurfaceTexture(asset('acer.webp'),w);
    const grove=loadBin(asset('garden.bin'),w).then(bytes=>mapleGrove(w,bytes,atlas));
    const animate=garden(w,stone,grove);
    return {
        views:[
            // The master lens floats over the desk. F lands on the closest clear tatami.
            {eye:[-.680458,4.549697,.781642],at:[4.464792,4.72518,-4.672311],fov:57.38354,fly:true},
            {eye:[-5.12,4.98,-4.74],at:[2.53,4.62,-5.74],fov:68,fly:false},
            {eye:[7.39,ground(7.39,-5.45)+1.58,-5.45],at:[7.4,.55,-.14],fov:68,fly:false},
            {eye:[14,17,-14],at:[1.2,4.8,-.8],fov:61,fly:true}
        ],
        ground,indoor,radius:40,ceiling:52,shadow:[1,4,-3,34],fog:.013,driftCount:112,warmLeaves:true,
        flightSpeed:p=>indoor(p.x,p.y,p.z)?2.55:6.4,
        light:[
            [[3,5,-6],0xffeed4,4.28,1.95,1.09,0xffedcf,0x92bbdf,'noon'],
            [[.86,.29,-.45],0xffa857,4.48,1.31,.99,0xf3b689,0x775e88,'dusk'],
            [[.54,.61,-.74],0x98baff,1.52,.87,.98,0x394978,0x151c43,'night']
        ],
        lamps:[[bounce,0,29],[lantern,0,6.4]],
        onLight(wash) { arch.intensity=wash*3.8; },
        partition:()=>polish.occlude,
        update(time,camera) {
            animate(time);
            updateCache(camera);
            polish.update(camera);
            // The nearest maple fans remain intact in the hall and garden.
            // Above the eaves, trim the inner, down-facing layers first.
            const height=smooth((camera.position.y-11)/25);
            for(const mesh of upper) mesh.count=Math.ceil(mesh.instanceMatrix.count*(1-.49*height));
        }
    };
}

// Each limb in garden.bin is a strip of complete rings. Read the original
// stations, smooth between them, then transport the cross section along the
// centre line. The seam is duplicated, so U never wraps across a triangle.
function mapleLimbs(w,branch,index,bankOffset,verts,normals,uv,indices) {
    const tangent=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3(), radial=new T.Vector3();
    const previous=new T.Vector3(), delta=new T.Vector3();
    for(let first=0;first<index.length;) {
        const start=index[first], count=index[first+2]-start-1;
        let rows=1;
        do {
            first+=count*6;
            rows++;
        } while(first<index.length && index[first]===start+(rows-1)*count);
        const path=[],radii=[];
        let near=false;
        for(let j=0;j<rows;j++) {
            const at=6*(start+j*count), center=new T.Vector3();
            for(let k=0;k<count;k++) center.add(delta.fromArray(branch,at+k*6));
            center.multiplyScalar(.001/count);
            const radius=center.distanceTo(delta.fromArray(branch,at).multiplyScalar(.001));
            center.x+=bankOffset(center.x,center.y,center.z);
            path.push(center);
            radii.push(max(.0006,radius));
            if(nearMaple(center.x,center.y,center.z)<8.6) near=true;
        }
        const trunk=start===0;
        const sides=w.ultra && near ? (trunk?32:rows>=5?18:8) : count;
        const divisions=w.ultra && near && rows>=5?2:1;
        const curve=divisions>1 ? new T.CatmullRomCurve3(path) : null;
        const line=curve?curve.getPoints((rows-1)*divisions):path;
        let arc=0;
        for(let j=0;j<line.length;j++) {
            const p=line[j], row=j/divisions, lo=Math.floor(row);
            if(j) arc+=p.distanceTo(line[j-1]);
            tangent.subVectors(line[min(j+1,line.length-1)],line[max(j-1,0)]).normalize();
            if(!j) u.fromArray(branch,6*start+3).normalize();
            u.addScaledVector(tangent,-u.dot(tangent)).normalize();
            v.crossVectors(tangent,u).normalize();
            const r=T.MathUtils.lerp(radii[lo],radii[min(lo+1,rows-1)],row-lo);
            const flare=trunk?.29*Math.exp(-max(0,p.y-earth(p.x,p.z))*2.3):.21*Math.exp(-arc/(r*2.4));
            const base=verts.length/3;
            for(let k=0;k<=sides;k++) {
                const a=tau*k/sides;
                radial.copy(u).multiplyScalar(cos(a)).addScaledVector(v,sin(a));
                const burls=1+flare*(.7+.3*cos(5*a))+.043*sin(5*a+.71*arc)+.023*cos(3*a-1.94*arc);
                previous.copy(p).addScaledVector(radial,r*burls);
                verts.push(previous.x,previous.y,previous.z);
                normals.push(radial.x,radial.y,radial.z);
                uv.push(a*r/.56,arc/.56+(start*.382)%1);
                if(j && k<sides) {
                    const b=base+k, a=b-sides-1;
                    indices.push(a,a+1,b+1,a,b+1,b);
                }
            }
        }
    }
}

// Resolve the outer layer of each nearby spray into separate, cupped blades.
// The baked twigs and inner leaves retain their original sky and sun visibility.
function nearMaple(x,y,z) {
    return min(hypot(x+.68,y-4.55,z-.78),hypot(x+5.12,y-4.98,z+4.74),
        hypot(x-7.39,y-1.8,z+5.45),hypot(x-14,y-17,z+14));
}

function leafSpray(cards,count) {
    const p=Array.from(cards.attributes.position.array), uv=Array.from(cards.attributes.uv.array);
    const index=Array.from(cards.index.array);
    for(let i=0;i<count;i++) {
        const phi=i*2.39996, r=.276*Math.sqrt((i+.5)/count);
        const x=.034+r*cos(phi), y=.83*r*sin(phi), z=.044*sin(i*11.1);
        const size=.038+.008*cos(i*17.5);
        const first=p.length/3;
        const side=cos(phi+.5), front=sin(phi+.5);
        function point(a,radius,vein) {
            const u=size*cos(a)*radius, v=size*sin(a)*radius;
            p.push(x+side*u-front*v,y+front*u+side*v,z+.39*v+.32*abs(v)-.16*u);
            uv.push(-1-vein,.59+.17*sin(17.*i)+.06*cos(a*3));
        }
        point(0,0,1);
        for(let j=0;j<=14;j++) {
            const a=(j-7)*.29;
            point(a,(j%2?1:.49)*(.84+.24*cos(a)),j%2?.69:0);
            if(j) index.push(first,first+j,first+j+1);
        }
        // Slender petiole back toward the centre of the spray.
        p.push(x+.001*front,y-.001*side,z,x-.001*front,y+.001*side,z,.72*x,.72*y,.42*z);
        uv.push(-3,0,-3,0,-3,0);
        index.push(first+16,first+17,first+18);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);
    return g;
}

// Each instance carries one of the master's 12 leaf sprays. Its edge projection
// fills the gaps at low angles without turning the canopy to face the viewer.
function mapleGrove(w,bytes,atlas) {
    const roots=[];
    // Grow the lower branches away from the bridge parapet and stone light.
    // Apply the same displacement to wood, leaves and the trunk colliders.
    const bankOffset=(x,y,z)=>1.46*smooth((x-6.2)/1.5)*smooth((13-x)/2.7)*
        smooth((4.65-y)/2.1)*smooth((z+6.7)/2.2)*smooth((2.2-z)/2.6);
    const header=new Uint32Array(bytes,0,3);
    const count=header[1], trees=header[2];
    if (header[0]!==0x34383059 || count!==13560 || trees!==68) throw Error('Invalid Yase grove');
    const fans=new Int16Array(bytes,12,count*11);
    let offset=12+fans.byteLength;
    const foliage=new T.ShaderMaterial({
        uniforms:{atlas:{value:atlas},time:w.clock,sun:w.sunColor,ray:w.sunDir,power:w.sunPower,
            night:w.nightMix,duskMix:w.duskMix,washMix:w.washMix},
        side:T.DoubleSide,
        vertexShader:`
            uniform float time;
            uniform vec3 sun,ray;
            uniform float power,night,duskMix,washMix;
            varying vec2 st;
            varying float threshold;
            varying vec3 dye,highlight;
            // Soft cones aimed up the two banks. Use the same world-space
            // falloff in the real and reflected views, independent of the eye.
            float uplight(vec3 p,vec2 foot){
                vec2 d=p.xz-foot;
                float width=1.12+.32*p.y;
                return exp2(-dot(d,d)/(width*width))*(1.-smoothstep(4.7,9.,p.y));
            }
            void main(){
                vec3 center=instanceMatrix[3].xyz;
                vec3 local=position;
                vec3 axis=normalize(uv.x<0. || abs(position.y)>.01?instanceMatrix[2].xyz:instanceMatrix[1].xyz);
                vec3 look=normalize(center-cameraPosition);
                float facing=abs(dot(axis,look));
                threshold=.448+.38*(1.-smoothstep(.04,.33,facing));
                float phase=dot(center,vec3(1.3,.56,.91));
                local.z+=.014*(.47+local.x)*sin(time*2.4+phase);
                vec3 p=(instanceMatrix*vec4(local,1.)).xyz;
                float tile=floor(instanceColor.r/8.);
                int k=int(mod(instanceColor.r,8.));
                st=uv.x<0.?uv:(uv+vec2(mod(tile,4.),2.-floor(tile/4.)))/vec2(4.,3.);
                vec3 pigments[6]=vec3[6](
                    vec3(1.04,.023,.045),vec3(.94,.11,.008),vec3(.96,.4,.014),
                    vec3(.78,.54,.036),vec3(.076,.238,.024),vec3(.031,.115,.018));
                float sky=instanceColor.g, direct=instanceColor.b;
                float height=smoothstep(1.,8.,center.y);
                // The two baked channels separate sky visibility from direct sun.
                // Wrap light around the fans without brightening woody stems.
                float back=max(0.,dot(normalize(center-cameraPosition),ray));
                float wrap=.32+.68*abs(dot(axis,ray));
                float through=back*wrap*(.38+.62*sky);
                vec3 fill=vec3(1.,1.04,1.12)*(.35+.85*sky+.13*height);
                vec3 beam=sun*power*(direct*(1.04+.73*wrap)+through*.55);
                fill*=mix(vec3(1.),vec3(1.12,.71,.46),duskMix);
                vec3 light=fill*mix(vec3(1.),vec3(.07,.115,.28),night)+beam;
                light+=duskMix*vec3(1.04,.39,.085)*(.23+through+direct*.46);
                float pool=uplight(center,vec2(-.9,-8.4))+uplight(center,vec2(5.4,-9.7))
                    +.86*uplight(center,vec2(9.3,-4.2))+.72*uplight(center,vec2(9.6,2.5));
                float lift=washMix*pool*(.5+.72*abs(axis.y))*(1.-.45*sky);
                light+=vec3(2.1,1.03,.39)*lift*(k>=4 ? .18 : 1.);
                float scarlet=k==0 ? 1. : 0.;
                dye=pigments[k]*light*(.68+.5*height)*(1.+scarlet*(.18+.14*wrap));
                highlight=light*(.009+.026*direct)+vec3(.145,.155,.17)*height*sky*(1.-night);
                highlight*=k>=4 ? .56 : 1.;
                // Cool gaps stay visible between branches in the lacquer.
                highlight+=night*vec3(.015,.043,.155)*(.36+sky)*(1.-.67*min(1.,lift));
                gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;
            varying vec2 st;
            varying float threshold;
            varying vec3 dye,highlight;
            void main(){
                vec4 leaf=texture2D(atlas,st,-.24);
                if(st.x<0.) {
                    float vein=smoothstep(.58,.92,-1.-st.x);
                    leaf=vec4(st.y+.116*vein,.35+vein*.38,step(-2.5,st.x),1.);
                }
                if(leaf.a<threshold) discard;
                vec3 warm=mix(vec3(1.,.59,.84),vec3(.91,1.22,1.12),leaf.g);
                vec3 color=dye*warm*leaf.r*(.29+1.34*leaf.r)+highlight*leaf.g;
                gl_FragColor=vec4(mix(vec3(.046,.029,.017),color,leaf.b),1.);
            }`
    });
    const cards=new T.BufferGeometry();
    const u=.375;
    cards.setAttribute('position',new T.Float32BufferAttribute([
        -u,-u,0, u,-u,0, u,u,0, -u,u,0,
        -u,0,-u/4, u,0,-u/4, u,0,u/4, -u,0,u/4
    ],3));
    cards.setAttribute('uv',new T.Float32BufferAttribute([
        0,.2,1,.2,1,1,0,1, 0,0,1,0,1,.2,0,.2
    ],2));
    cards.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
    const tiers=[[],[],[],[]];
    for(let i=0;i<count;i++) {
        const x=fans[i*11]*.001,y=fans[i*11+1]*.001,z=fans[i*11+2]*.001;
        // Prune low growth over the carp stream and bridge, keeping the arch overhead.
        if(y<3.65 && x>5.1 && x<9.16 && z>-7.2 && z<6.8) continue;
        const d=w.ultra?nearMaple(x+bankOffset(x,y,z),y,z):Infinity;
        tiers[d<4.25?3:d<7.12?2:y<3.28?0:1].push(i);
    }
    const pivot=new T.Object3D(), color=new T.Color();
    const axes=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-half);
    pivot.scale.setScalar(1.25);
    for(const [level,tier] of tiers.entries()) {
        if(!tier.length) continue;
        const geometry=level<2?cards:leafSpray(cards,level===3?27:9);
        const leaves=new T.InstancedMesh(geometry,foliage,tier.length);
        tier.forEach((index,i)=>{
            const j=index*11;
            pivot.position.fromArray(fans,j).multiplyScalar(.001);
            pivot.position.x+=bankOffset(...pivot.position.toArray());
            pivot.quaternion.fromArray(fans,j+3).normalize().premultiply(axes);
            pivot.updateMatrix();
            leaves.setMatrixAt(i,pivot.matrix);
            leaves.setColorAt(i,color.setRGB(fans[j+7]*8+fans[j+8],fans[j+9]/255,fans[j+10]/255));
        });
        leaves.renderOrder=1;
        staticPatches(w,leaves,4.5);
    }
    const bark=w.mat('bark',0x75685d,1,1,'yase');
    bark.normalScale.setScalar(1.18);
    bark.emissive.setHex(0x15100c);
    // Reconstruct continuous indexed tubes instead of drawing each limb separately.
    const verts=[],normals=[],uv=[],indices=[];
    for(let i=0;i<trees;i++) {
        const [x,y,z]=new Float32Array(bytes,offset,3);
        const [n,ni]=new Uint32Array(bytes,offset+12,2);
        offset+=20;
        const branch=new Int16Array(bytes,offset,6*n);
        offset+=branch.byteLength;
        const index=new Uint16Array(bytes,offset,ni);
        offset+=index.byteLength;
        const rootX=x+bankOffset(x,y,z);
        roots.push([rootX,z]);
        w.block(rootX,z,.37,.37,y,y+4);
        mapleLimbs(w,branch,index,bankOffset,verts,normals,uv,indices);
    }
    const limbs=new T.BufferGeometry();
    limbs.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    limbs.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    limbs.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    // Keep the roots separate so desk occlusion can reject them in one test.
    const low=[],high=[];
    for (let i=0;i<indices.length;i+=3) {
        const a=indices[i], b=indices[i+1], c=indices[i+2];
        const group=max(verts[a*3+1],verts[b*3+1],verts[c*3+1])<2.7?low:high;
        group.push(a,b,c);
    }
    limbs.setIndex(high);
    const trunks=new T.BufferGeometry();
    for(const [key,attr] of Object.entries(limbs.attributes)) trunks.setAttribute(key,attr);
    trunks.setIndex(low);
    const v=new T.Vector3(),box=trunks.boundingBox=new T.Box3();
    for(const i of low) box.expandByPoint(v.fromBufferAttribute(trunks.attributes.position,i));
    trunks.boundingSphere=box.getBoundingSphere(new T.Sphere());
    w.mesh(trunks,bark);
    bark.onBeforeCompile=shader=>{
        shader.vertexShader='varying float sky;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nsky=smoothstep(3.,8.,position.y);');
        shader.fragmentShader='varying float sky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
            'outgoingLight+=vec3(.025,.021,.018)*sky;\n#include <opaque_fragment>');
    };
    w.enhanceMicroDetail(bark,{tile:.29,normal:.21,roughness:.66,contrast:.31,range:13});
    w.mesh(limbs,bark);
    return roots;
}

// Four curved planes meet at the hips. The round cap tiles follow the
// same parabola so they meet the hip tiles at every course.
function roof(w, tile, wood) {
    const { mesh, beam, box } = w;
    const cx = -.8, cz = .8, edge = 6.95;
    const verts = [], uv = [], faces = [];
    for (let side = 0; side < 4; side++) {
        const dx = Math.round(cos(half * side)), dz = Math.round(sin(half * side));
        // End hips climb faster to meet the two ends of the main ridge.
        const reach=d=>edge-d/(dx?1:1.54);
        const p=(s,d,h=0)=>[cx+dx*(edge-d/1.54)-dz*s,roofTop(d)+h,cz+dz*(edge-d)+dx*s];
        const base = verts.length / 3;
        for (let j = 0; j <= 22; j++) {
            const d = edge * j / 22;
            for (const s of [-reach(d),reach(d)]) {
                verts.push(...p(s, d));
                uv.push(s, d);
            }
            if (j) {
                const a = base + 2 * j;
                faces.push(a-2, a, a-1, a-1, a, a+1);
                beam(tile, p(-reach(d-edge/22),d-edge/22,.078),p(-reach(d),d,.078), .137, .137, 10);
                if (j < 22) beam(tile, p(-reach(d),d,.008),p(reach(d),d,.008), .019, .019, 6);
            }
        }
        for (let k = -27; k <= 27; k++) {
            const s=k*.25,length=min(edge,(edge-abs(s))*(dx?1:1.54));
            const segments = Math.ceil(length / 1.58);
            for (let i = 0; i < segments; i++) {
                beam(tile, p(s, length * i / segments, .02), p(s, length * (i + 1) / segments, .02), .055, .055, 7);
            }
            beam(tile, p(s, -.053, 0), p(s, .052, 0), .083, .064, 10);
        }
        box(wood, cx + dx * 6.856, 8.48, cz + dz * 6.856, dx ? .14 : 13.74, .17, dz ? .14 : 13.74);
        box(tile, cx + dx * 6.92, 8.533, cz + dz * 6.92, dx ? .14 : 13.9, .075, dz ? .14 : 13.9);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    mesh(geometry, tile);
    const y=roofTop(edge),span=edge-edge/1.54;
    box(tile,cx,y+.12,cz,2*span+.32,.32,.29);
    beam(tile,[cx-span-.24,y+.33,cz],[cx+span+.24,y+.33,cz],.157,.157,16);
    for(const side of [-1,1]) {
        const u=cx+side*span;
        beam(tile,[u,y+.18,cz],[u+.2*side,y+.65,cz],.22,.12,12);
    }
}

// A gently rising, closed mountain basin. Sample densely underfoot, then
// stretch the outer rings well past the flight boundary and into the mist.
function mossGarden(w, roots, stones, material) {
    const n = 336;
    const geo = new T.PlaneGeometry(1,1,n,n).rotateX(-half);
    const {position, uv} = geo.attributes;
    const colors = [];
    const col = new T.Color();
    const coordinate = f => {
        const d = abs(f) * 176;
        return Math.sign(f) * (d * .31 + .14 * max(0,d - 46) ** 2);
    };
    for (let i = 0; i < position.count; i++) {
        const x = coordinate(position.getX(i)), z = coordinate(position.getZ(i)), y = earth(x,z);
        position.setXYZ(i, x, y, z);
        uv.setXY(i, x * .42, z * .42);
        const d = pondDistance(x, z);
        const f = sin(x * .53 + z * .16) * .5 + cos(x * .82 - z * .94) * .2 + sin(z * 2.5) * .24;
        col.setHex(d < 1.035 ? 0x504c35 : f > .16 ? 0x98bf54 : 0x77a34a);
        let shade = .78 + f * .24 + w.rng() * .16;
        if (abs(x) < 26 && abs(z) < 26) {
            for (const root of roots) {
                const r2 = (x - root[0]) ** 2 + (z - root[1]) ** 2;
                if (r2 < 8) shade *= 1 - .72 / (1 + r2 * 1.35);
            }
            for (const stone of stones) {
                if (abs(x-stone.x)>2.6 || abs(z-stone.z)>2.6) continue;
                const r2 = ((x-stone.x)/stone.width)**2+((z-stone.z)/stone.depth)**2;
                shade*=.39+.61*smooth((r2-.42)/2.15);
            }
        }
        col.multiplyScalar(shade);
        colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    material.vertexColors = true;
    const soil = w.texture('soil',1,1,true);
    const grains = w.texture('soil-n');

    material.onBeforeCompile = shader => {
        shader.uniforms.earth = {value:soil};
        shader.uniforms.grains = {value:grains};
        shader.fragmentShader = 'uniform sampler2D earth, grains;\n' + shader.fragmentShader
            .replace('#include <map_fragment>', `
                vec3 cover = texture2D(map,vMapUv).rgb;
                float dew = texture2D(map,vMapUv*.32).g;
                vec3 dust=texture2D(earth,vMapUv*1.62).rgb;
                float dry = smoothstep(.57,1.05,dew+.25*dust.g);
                float fragments = texture2D(map,vMapUv*3.82).g;
                float strands = texture2D(earth,vMapUv*6.1).r;
                vec3 velvet = (cover*.61+.24)*(.60+.57*fragments+.44*strands);
                float tips = texture2D(grains,vMapUv*1.27).x;
                float bud = smoothstep(.58,.86,tips+.15*strands);
                velvet *= .86+.3*tips;
                velvet += vec3(.18,.14,.037)*bud;
                diffuseColor.rgb *= mix(velvet,dust*vec3(1.53,1.17,1.31),dry*.54);
                diffuseColor.rgb += vec3(.043,.036,.009)*smoothstep(.81,.98,strands*.53+fragments*.64);
            `)
            .replace('#include <normal_fragment_maps>', `
                #include <normal_fragment_maps>
                normal = normalize(normal+.35*(texture2D(grains,vMapUv*2.).rgb-vec3(.5,.5,1.)));
            `);
    };
    const before=w.scene.children.length;
    groundTiles(w,geo,material,32);
    // Draw the terrain after opaque foliage; let the canopy reject its expensive samples.
    const v=new T.Vector3();
    for (const tile of w.scene.children.slice(before)) {
        tile.renderOrder=3;
        // Tiles share position buffers. Use the referenced vertices only.
        const g=tile.geometry, box=g.boundingBox=new T.Box3();
        for(const index of g.index.array)
            box.expandByPoint(v.fromBufferAttribute(g.attributes.position,index));
    }
}

// Metric granite with dark, damp feet. The moss grows preferentially on
// sheltered, upward-facing shelves; thin worn edges retain the stone pores.
function granite(w,tint,coverage=0) {
    const m=w.mat('stone',tint,1,1,'garden'+coverage);
    if(m.userData.gardenStone) return m;
    m.userData.gardenStone=true;
    m.customProgramCacheKey=()=>`yase stone ${coverage}`;
    m.onBeforeCompile=shader=>{
        shader.uniforms.velvet={value:w.texture('moss',1,1,true)};
        shader.uniforms.buds={value:w.texture('moss-n')};
        shader.fragmentShader='uniform sampler2D velvet,buds;\n'+shader.fragmentShader
            .replace('#include <lights_physical_fragment>',`
                vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
                vec3 n=nonPerturbedNormal*mat3(viewMatrix);
                vec2 st=(p.xz+vec2(.24,.63)*p.y)*1.83;
                vec3 moss=texture2D(velvet,st).rgb;
                float wet=1.-smoothstep(-.02,.21,p.y+.11*(moss.r-.56));
                float patchiness=.23*sin(9.2*p.x+6.1*p.y)+.19*cos(11.1*p.z-5.3*p.y);
                float lichen=${coverage.toFixed(2)}*smoothstep(.45,1.26,
                    n.y*.65+.76*moss.g+patchiness)*(1.-wet*.75);
                diffuseColor.rgb=mix(diffuseColor.rgb,moss*vec3(.12,.177,.054),lichen)*(1.-wet*.35);
                vec2 tips=texture2D(buds,st).rg-.5;
                normal=normalize(normal+lichen*mat3(viewMatrix)*vec3(tips.x,0.,tips.y));
                roughnessFactor=mix(roughnessFactor,.93,lichen)*(1.-.46*wet);
                #include <lights_physical_fragment>
            `);
    };
    return w.enhanceMicroDetail(m,{tile:.36,normal:.21,roughness:.72,contrast:.27,range:12});
}

// Follow the walking parabola. The outer rings are individually cut voussoirs
// with radial bedding planes; a continuous, inset soffit closes their joints.
function gardenBridge(w,stone) {
    const paving=granite(w,0xb5aea0,.18), shade=granite(w,0x666458,.64);
    const slope=x=>-.56*(x-7.19)/(1.94**2);
    const step=3.88/13;
    function arch(a,b,top,bottom,width,z,bevel,samples) {
        const outline=new T.Shape();
        for(let i=0;i<=samples;i++) {
            const x=a+(b-a)*i/samples;
            if(i) outline.lineTo(x,bridge(x)+top);
            else outline.moveTo(x,bridge(x)+top);
        }
        for(let i=samples;i>=0;i--) {
            const x=a+(b-a)*i/samples;
            outline.lineTo(x-slope(x)*bottom,bridge(x)+bottom);
        }
        outline.closePath();
        const g=new T.ExtrudeGeometry(outline,{depth:width-2*bevel,bevelEnabled:true,
            bevelThickness:bevel,bevelSize:bevel,bevelSegments:w.ultra?3:2});
        return g.translate(0,0,z-width*.5+bevel);
    }
    const deck=[],curbs=[],trim=[];
    const core=arch(5.29,9.09,-.024,-.226,1.106,bridgeZ,.008,52);
    w.mesh(w.reprojectMetricUV(core,{scaleU:1.85,scaleV:1.85}),shade);
    for(let i=0;i<13;i++) {
        const x=5.25+(i+.5)*step, a=x-step*.5+.012, b=x+step*.5-.012;
        deck.push(arch(a,b,-.009,-.232,1.14,bridgeZ,.009,4));
        for(const side of [-1,1]) {
            const z=bridgeZ+side*.544;
            curbs.push(arch(a,b,.092,-.014,.11,z,.009,4));
            if(i%3) continue;
            const y=bridge(x);
            for(const [h,r,t] of [[.113,.17,.07],[.158,.144,.034],[.247,.12,.178],
                [.333,.135,.026],[.363,.163,.042],[.39,.125,.026]]) {
                trim.push(w.chamferBoxGeo(r,t,r,{bevel:.008,tile:.49,seed:i+h}).translate(x,y+h,z));
            }
        }
    }
    for(const [list,mat] of [[deck,paving],[curbs,stone]]) {
        const g=w.reprojectMetricUV(mergeGeometries(list),{scaleU:1.85,scaleV:1.85});
        w.mesh(g,mat);
    }
    w.mesh(mergeGeometries(trim),stone);
    for(const x of [5.46,8.91]) w.bevelBox(.43,.69,1.29,shade,{bevel:.022,tile:.54}).position.set(x,-.03,bridgeZ);
}

function stoneLight(w,x,y,z,s) {
    const cap=granite(w,0x949181,.65), shaft=granite(w,0x928d82,.32);
    function turn(profile,mat) {
        const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r*s,h*s)),56);
        const {position:p}=g.attributes;
        for(let i=0;i<p.count;i++) {
            const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
            const k=1+.008*sin(31*a+b*17)*cos(c*35-a*13);
            p.setXYZ(i,a*k,b+.0017*sin(31*a+22*c),c*k);
        }
        g.computeVertexNormals();
        w.mesh(w.reprojectMetricUV(g,{scaleU:1.86,scaleV:1.86}),mat).position.set(x,y,z);
    }
    turn([[.418,-.34],[.42,.03],[.405,.078],[.37,.114],[.363,.133],[.37,.16],[.35,.188],
        [.28,.223],[.19,.253],[.191,.28],[.21,.31],[.201,.34],[.156,.358],[.144,.39],
        [.144,.68],[.152,.709],[.172,.735],[.16,.761],[.136,.78],[.136,.856],[.16,.89],
        [.232,.934],[.309,.968],[.363,1.023],[.369,1.05],[.355,1.101],[.321,1.116],[0,1.116]],shaft);
    turn([[0,1.5],[.232,1.5],[.245,1.524],[.239,1.552],[.43,1.568],[.452,1.58],[.458,1.6],
        [.441,1.618],[.382,1.632],[.279,1.676],[.202,1.72],[.145,1.771],[.114,1.814],
        [.11,1.853],[.082,1.872],[.066,1.897],[.093,1.93],[.098,1.966],[.089,1.995],
        [.064,2.026],[.025,2.057],[0,2.095]],cap);
    const light=new T.MeshStandardMaterial({color:0x866147,emissive:0xffb55f,map:w.texture('paper',1,1,true)});
    w.glow(light,0,2.25);
    w.bevelBox(.26*s,.32*s,.26*s,light,{tile:.32}).position.set(x,y+1.31*s,z);
    const pieces=[];
    function frame(dx,h,dz,r,height,bevel) {
        pieces.push(w.chamferBoxGeo(r*s,height*s,r*s,{tile:.48,bevel,seed:dx+h+dz})
            .translate(x+dx*s,y+h*s,z+dz*s));
    }
    for(const a of [-.17,.17]) {
        for(const b of [-.17,.17]) frame(a,1.31,b,.074,.42,.005);
        for(const b of [-.055,.055]){
            frame(a,1.31,b,.015,.307,.002);
            frame(b,1.31,a,.015,.307,.002);
        }
    }
    for(const h of [1.137,1.486]) frame(0,h,0,.433,.056,.006);
    w.mesh(mergeGeometries(pieces),shaft);
    w.block(x,z,s*.64,s*.64,y-.2,y+s*2.05);
}

function garden(w, stone, grove) {
    const { rng, block, mat } = w;
    // Layer the native grove with the planted garden and cedar foothills.
    for(const [x,z,h] of [[-9,-8,8],[-11,-4,9],[-11,2,8],[-10,7,7],[-6,11,9],
        [0,11,8],[5,10,8],[9,9,10],[-6,-11,8],[2,14,10]]) {
        w.tree('maple',x,earth(x,z)-.11,z,h,rng()<.5?0xc5230d:0xf59919,2);
    }
    for(let i=0;i<23;i++){
        const count=28+i*7;
        for(let j=0;j<count;j++) {
            const a=tau*((j+rng())/count+i*.328),r=15.8+i*3.65+2.4*rng();
            const x=r*cos(a),z=r*sin(a);
            if(abs(x-river(z))<4.5 || (r<20 && (x>7 || z< -7))) continue;
            const cedar=rng()<.16+i*.018;
            const tint=[0xca2411,0xf46412,0xe49713,0x8f2516,0x69822b][j%5];
            const height=(6.4+6*rng())*(cedar?1.42:1);
            // Outer rows overlap in projection. Retain the skyline while
            // thinning sheltered understory behind the first dense belts.
            if(i>9 && height<9.7 && (j+3*i)%4) continue;
            w.tree(cedar?'cedar':'maple',x,earth(x,z)-.27,z,height,
                cedar?0x214932:tint,i<2?1:0);
        }
    }
    const moss=mat('moss',0xffffff);
    w.texture('soil',1,1,true);
    w.texture('soil-n');
    // Clusters of weathered granite, partly buried in the moss. Use a
    // compressed asymmetric profile on the stepping stones to keep the tops flat.
    const stones = [], plants = [];
    function rock(x,z,width,height,depth,flat=false) {
        const y = earth(x, z);
        if(!flat && abs(x-7.4)<.67 && z< -4.8) return;
        stones.push({ x, y: y - (flat ? .085 : .022), z, width, height, depth, flat });
        if (!flat && height > .41) block(x, z, width * 1.26, depth * 1.26, y - .32, y + height * .92);
    }
    function fern(x, z, scale) { plants.push([x,earth(x,z)-.029,z,scale]); }
    for (let i = 0; i < 78; i++) {
        const a = tau * (i + rng() * .41) / 78;
        const d = pondEdge(a) * (1.01 + .104 * rng());
        const z=.9+sin(a)*d*5.45,x=7.32+bend(z)+cos(a)*d*1.37;
        if(abs(z-bridgeZ)<.8 || z< -4.1 && abs(x-7.4)<1) continue;
        rock(x, z, .17 + rng() * .42, .11 + rng() * .36, .19 + rng() * .42);
        if (i % 3 === 0) fern(x + .47 * cos(a), z + .47 * sin(a), .45 + rng() * .66);
    }
    for(let j=0;j<680;j++) {
        const a=rng()*tau,r=6.4+9.2*rng(),x=r*cos(a),z=r*sin(a);
        if(inHall(x,z) || pondDistance(x,z)<1.12 || abs(z-bridgeZ)<.77 && x>4 && x<10) continue;
        fern(x,z,.37+rng()*.63);
    }
    const trail = new T.CatmullRomCurve3([[-7.1,-11.78],[-5.75,-12.54],[-5.72,-6.64],[-2.32,-7.61],[3,-8.17],
        [7.12,-11.96],[10.34,-9.12],[10.71,-5.05],[10.89,.02],[9.78,6.57],[5.57,10.71],[-4,10.98],
        [-10.63,9.31],[-10.18,2.23],[-10.07,-7.45],[-8.16,-10.19]].map(([x,z]) => new T.Vector3(x,0,z)));
    const points = trail.getSpacedPoints(Math.ceil(trail.getLength() / .656));
    points.forEach(({x,z},i) => {
        rock(x + (rng() - .5) * .145, z + (rng() - .5) * .18, .31 + .142 * rng(), .16 + rng() * .05, .24 + rng() * .132, true);
        if (!(i % 2)) {
            const angle = rng() * tau;
            fern(x + .92 * cos(angle), z + .92 * sin(angle), .42 + .31 * rng());
        }
    });
    for (let i = 0; i < 110; i++) {
        const a = rng() * tau, r = 15.5 + rng() * 23;
        const x = r*cos(a), z = r*sin(a);
        if (pondDistance(x,z) < 1.28) continue;
        rock(x,z,.33 + rng() * 1.33, .4 + rng(), .47 + rng() * 1.42);
    }
    for (const [x,z,scale] of [[-1.23,-7.22,.91],[8.53,-10.58,.95],[8.98,-2.5,1.08],[6.08,2.9,.92],[-10.2,-4.27,.92],[3.2,12.34,.91]]) {
        if(w.ultra && x>5 && z<0) stoneLight(w,x,earth(x,z)-.01,z,scale);
        else w.lantern(x,earth(x,z)-.01,z,scale);
        fern(x + .46, z + .11, .62);
    }
    const basinX = 5.88, basinZ = -3.2;
    const bamboo=w.enhanceMicroDetail(mat('wood',0xbda85f),{tile:.22,normal:.13,contrast:.23});
    const node=mat('wood',0x826727);
    const y=earth(basinX,basinZ)-.029;
    const profile=[[.17,0],[.275,.034],[.295,.062],[.32,.24],[.34,.29],[.402,.35],[.417,.38],
        [.413,.44],[.405,.467],[.395,.478],[.379,.486],[.309,.488],[.292,.483],[.281,.47],
        [.276,.448],[.272,.43],[.259,.335],[.235,.23],[.219,.206],[0,.19]];
    const bowl=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64);
    const lip=granite(w,0x787774,.16);
    const finish=lip.onBeforeCompile;
    lip.onBeforeCompile=function(shader,renderer){
        finish.call(this,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
            vec3 basinPoint=cameraPosition-vViewPosition*mat3(viewMatrix)-vec3(${basinX},${y},${basinZ});
            float damp=(1.-smoothstep(.427,.471,basinPoint.y))*(1.-smoothstep(.275,.313,length(basinPoint.xz)));
            diffuseColor.rgb*=1.-.46*damp;
            roughnessFactor*=1.-.65*damp;
            #include <lights_physical_fragment>
        `);
    };
    w.mesh(w.reprojectMetricUV(bowl,{scaleU:1.8,scaleV:1.8}),lip).position.set(basinX,y,basinZ);
    block(basinX,basinZ,.62,.62,y,y+.49);
    const water=new T.MeshPhysicalMaterial({color:0x557673,emissive:0x263b3c,roughness:.064,clearcoat:.82});
    w.mesh(new T.CircleGeometry(.273,64).rotateX(-half),water,false).position.set(basinX,y+.43,basinZ);
    const p=(u,h,v)=>[basinX+u,y+h,basinZ+v];
    w.smoothBeam(bamboo,p(.01,-.25,.49),p(.01,1.224,.49),.056,.053,32,{tile:.29});
    for(let i=0;i<5;i++) {
        const h=.18+i*.24;
        w.smoothBeam(node,p(.01,h,.49),p(.01,h+.01,.49),.054,.06,32,{tile:.24});
        w.smoothBeam(bamboo,p(.01,h+.01,.49),p(.01,h+.021,.49),.06,.053,32,{tile:.24});
    }
    // Hollow cane. Oblique end-grain annulus, recessed dark bore and node just
    // behind the lip all share the same local axis as the falling water.
    const a=p(.01,.93,.63), b=p(.01,.815,.048);
    const cane=w.smoothBeam(bamboo,a,b,.049,.047,32,{tile:.31,openEnded:true});
    const bore=mat('wood',0x452a12);
    bore.side=T.BackSide;
    const inner=w.smoothBeam(bore,a,b,.038,.036,32,{tile:.31,openEnded:true});
    for(const mesh of [cane,inner]) {
        const {position,uv}=mesh.geometry.attributes;
        for(let j=0;j<=32;j++) {
            const cut=.55*position.getZ(j);
            position.setY(j,position.getY(j)+cut);
            uv.setY(j,uv.getY(j)+cut/.31);
        }
    }
    const ring=new T.RingGeometry(.036,.047,32).rotateX(-half);
    const rim=ring.attributes.position;
    for(let i=0;i<rim.count;i++) rim.setY(i,.55*rim.getZ(i));
    ring.computeVertexNormals();
    const cut=w.mesh(ring,mat('wood',0xe1c486));
    cut.position.fromArray(b);
    cut.quaternion.copy(cane.quaternion);
    const at=t=>a.map((v,j)=>v+(b[j]-v)*t);
    for(const t of [.44,.81]) {
        w.smoothBeam(node,at(t),at(t+.012),.048,.052,32,{tile:.23,openEnded:true});
        w.smoothBeam(bamboo,at(t+.012),at(t+.033),.052,.047,32,{tile:.23,openEnded:true});
    }
    // A gravity-fed jet narrows and bends as it leaves the bamboo spout.
    const curve = new T.CatmullRomCurve3(Array.from({length:12},(_,i)=>{
        const f=i/11;
        return new T.Vector3(...p(.01,.81-.39*f*f,-.117*f+.04));
    }));
    const stream = new T.ShaderMaterial({
        transparent:true, depthWrite:false, uniforms:{time:w.clock},
        vertexShader:`
            varying vec2 st;
            varying float rim;
            uniform float time;
            void main(){
                st=uv;
                float r=uv.x;
                vec3 p=position-normal*(.009*r+.0012*sin(r*31.-time*18.));
                vec4 mv=modelViewMatrix*vec4(p,1.);
                rim=1.-abs(dot(normalMatrix*normal,normalize(-mv.xyz)));
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            varying vec2 st;
            varying float rim;
            uniform float time;
            void main(){
                float streak=sin(st.y*12.57+st.x*5.+sin(22.*st.x-time*11.));
                float sparkle=pow(max(streak,0.),8.);
                gl_FragColor=vec4(vec3(.38,.56,.59)+sparkle+rim*.6,.27+.51*rim+.21*sparkle);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    w.mesh(new T.TubeGeometry(curve,24,.018,12),stream,false,false);
    const ripple = {color:0xbad6cb,transparent:true,opacity:.56,depthWrite:false};
    const rings = [0,1].map(()=>{
        const ring=w.mesh(new T.RingGeometry(.92,1,40).rotateX(-half),new T.MeshBasicMaterial(ripple),false,false);
        ring.position.set(...p(.01,.431,-.077));
        return ring;
    });
    for (let i = 0; i < 12; i++) rock(basinX + rng() * 1.3 - .65,basinZ + rng() * .88 - .45,.16,.087,.12);

    w.load(grove.then(maples=>{
        for (const [x,z] of maples) {
            for (let i=0;i<3;i++) {
                const a=rng()*tau, r=.53+rng()*1.66;
                fern(x+cos(a)*r,z+sin(a)*r,.38+rng()*.71);
            }
        }
        mossGarden(w,maples,stones,moss);
        fernInstances(w,plants);
    }));
    rockInstances(w, stones);

    const animateFish = koiPond(w);
    return t=>{
        rings.forEach((ring,i)=>{
            const phase=(t*1.22+i*.5)%1;
            ring.scale.setScalar(.012+.168*phase);
            ring.material.opacity=.66*(1-phase);
        });
        animateFish(t);
    };
}

function rockInstances(w,stones) {
    const graniteMoss=granite(w,0xffffff,.83);
    graniteMoss.vertexColors=true;
    for(let variant=0;variant<8;variant++) {
        const group=stones.filter((_,i)=>i%8===variant);
        for(const near of [true,false]) {
            const batch=group.filter(s=>(hypot(s.x-7.39,s.z+5.45)<13 || s.flat)===near);
            if(batch.length) rockBatch(w,batch,variant,near,graniteMoss);
        }
    }
}

function rockBatch(w,stones,variant,near,material) {
    // Weld before displacement and split UV seams only after smoothing. Eight
    // subdivisions give 1280 triangles per near granite and stepping stone.
    const poly=new T.IcosahedronGeometry(1,near&&w.ultra?7:2);
    poly.deleteAttribute('normal');
    poly.deleteAttribute('uv');
    const model=mergeVertices(poly);
    const point=model.attributes.position;
    const phase=variant*2.399;
    const bevel=v=>Math.sign(v)*abs(v)**(.75+.16*sin(phase));
    const tint=[];
    for(let i=0;i<point.count;i++) {
        const x=point.getX(i), y=point.getY(i), z=point.getZ(i);
        const seam=.025*sin(9*x+6*y+phase)*cos(12*z-3*y)+.013*sin(16*y+3*z+phase);
        const k=.94+.103*sin(x*3.7+z*1.8+y*1.6+phase)+.071*cos(z*3-y*2-phase)+seam;
        const ledge=.83+.17*k-.31*max(0,x*cos(phase)+z*sin(phase));
        const height=Math.sign(y)*abs(y)**(.59+.21*cos(phase))*ledge+seam;
        point.setXYZ(i,bevel(x)*k+y*.16*sin(phase),height,bevel(z)*k-y*.12*cos(phase));
        const shade=.83+.14*height+1.8*seam;
        tint.push(shade,shade,shade);
    }
    model.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    model.computeVertexNormals();
    const scale=near?1.1:1.86;
    const g=w.reprojectMetricUV(model,{scaleU:scale,scaleV:scale});
    const mesh=new T.InstancedMesh(g,material,stones.length);
    const tmp = new T.Object3D(), c = new T.Color();
    stones.forEach(({x,y,z,width,height,depth,flat},i) => {
        tmp.position.set(x,y,z);
        tmp.rotation.set((w.rng() - .5) * (flat ? .16 : .63), w.rng()*tau, 0);
        tmp.scale.set(width,height,depth);
        tmp.updateMatrix();
        mesh.setMatrixAt(i, tmp.matrix);
        const granite=[0x7c7768,0x847969,0x777670,0x6c705f,0x797d76,0x817963,0x686862,0x797763][variant];
        mesh.setColorAt(i, c.setHex(flat ? 0xb3afa6 : granite).multiplyScalar(.65 + w.rng() * .62));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    staticPatches(w,mesh,10);
}

function fernInstances(w, plants) {
    const { geo, material } = frond(w);
    const coarse=[];
    for(const i of [0,15,30]) {
        const j=Math.min(i+15,35);
        coarse.push(i,j,i+4,j,j+4,i+4);
    }
    if(!w.ultra) geo.setIndex(coarse);
    const group = new T.InstancedMesh(geo, material, plants.length*8);
    const tmp = new T.Object3D(), hue = new T.Color();
    let n=0;
    for (const [x,y,z,s] of plants) {
        const phase=w.rng()*tau;
        for (let i=0;i<8;i++) {
            const tilt=w.rng()*.69-.12;
            tmp.position.set(x,y,z);
            tmp.rotation.set(-tilt,phase+i*2.4,.49*w.rng()-.245,'YXZ');
            const scale=(.26+.39*w.rng())*s;
            tmp.scale.set(scale*.87,scale,scale);
            tmp.updateMatrix();
            group.setMatrixAt(n,tmp.matrix);
            group.setColorAt(n++,hue.setHex(0xc8ffb5).multiplyScalar(.56+.71*w.rng()));
        }
    }
    group.receiveShadow = group.castShadow = true;
    staticPatches(w,group,8);
}

function koiPond(w) {
    const shape = new T.Shape();
    for (let i = 0; i < 128; i++) {
        const a = tau * i / 128, d = pondEdge(a) * 1.026;
        const y=-5.45*sin(a)*d,x=1.37*cos(a)*d+bend(.9-y);
        if (!i) shape.moveTo(x,y);
        else shape.lineTo(x,y);
    }
    shape.closePath();
    // Project the pond bounds onto the solid deck. Skip the reflected pass only
    // when the entire projection falls inside, leaving the veranda view live.
    const reuse=cachedView(w,.218);
    w.mirror(new T.ShapeGeometry(shape).rotateX(-half), 7.32, -.043, .9, true, (eye, bounds) => {
        if (eye.y <= 3.35) return reuse();
        const t=(eye.y-3.35)/(eye.y-bounds.max.y);
        const hidden=p=>inHall(eye.x+t*(p.x-eye.x),eye.z+t*(p.z-eye.z));
        return (hidden(bounds.min) && hidden(bounds.max)) || reuse();
    });
    // Keep a shallow shelf around the pond for viewing the carp.
    for(let z=-4.6;z<6.6;z+=.16) {
        if(abs(z-bridgeZ)<.65) continue;
        const x=7.32+bend(z);
        let l=x,r=x;
        while(pondDistance(l,z)<.85) l-=.06;
        while(pondDistance(r,z)<.85) r+=.06;
        if(r>l) w.block((l+r)/2,z,r-l,.16,-1.2,.51);
    }
    // Cross sections in metres, from the caudal peduncle to the snout (+Z).
    const body = new T.BufferGeometry();
    const spine = [
        [-.236, .001, .002, .004], [-.222, .012, .018, .003],
        [-.193, .016, .021, .003], [-.158, .022, .028, .002],
        [-.112, .034, .043, .002], [-.063, .046, .057, .004],
        [-.022, .054, .065, .006], [ .035, .061, .071, .006],
        [ .078, .063, .070, .004], [ .115, .061, .064, .002],
        [ .150, .056, .056, .000], [ .182, .049, .046,-.002],
        [ .214, .038, .032,-.005], [ .239, .024, .018,-.007],
        [ .253, .012, .009,-.009], [ .254, .001, .001,-.009],
    ];
    const skin=[], faces=[], sides=18;
    spine.forEach(([z,rx,ry,cy],j)=>{
        for (let i=0; i<sides; i++) {
            const a=tau*i/sides;
            skin.push(rx*sin(a),cy+ry*cos(a),z);
            if (!j) continue;
            const v=(j-1)*sides+i, u=(j-1)*sides+(i+1)%sides;
            faces.push(v,v+sides,u,u,v+sides,u+sides);
        }
    });
    const nose=skin.length/3;
    skin.push(0,-.009,.2545,0,.004,-.2365);
    for (let k=0;k<sides;k++) {
        const next=(k+1)%sides;
        faces.push(k,next,nose+1,nose-sides+k,nose,nose-sides+next);
    }
    body.setAttribute('position',new T.Float32BufferAttribute(skin,3));
    body.setIndex(faces);
    body.computeVertexNormals();

    // A fan of translucent, ribbed rays. Each ring shares its root with the
    // skin's travelling wave, so the forked tail flexes with the spine.
    const fins=new T.BufferGeometry(), rays=[], tint=[], membrane=[];
    function fan(point) {
        const base=rays.length/3;
        for (let j=0;j<=4;j++) for (let k=0;k<=16;k++) {
            const r=j/4, u=k/8-1;
            rays.push(...point(r,u));
            tint.push(1,.58+.24*r,.31+.31*r,.81-.42*r+(k%2?0:.16));
            if (j && k) {
                const v=base+j*17+k;
                membrane.push(v-18,v-17,v,v-18,v,v-1);
            }
        }
    }
    fan((r,u)=>[
        .009*r*r*sin(4*u), .004+u*(.014+.053*r),
        -.212-r*(.105+.067*sin(abs(u)*2.09)),
    ]);
    fan((r,u)=>[0,.045+.022*u+.041*r*(1-.68*u*u),-.009+.089*u-.036*r]);
    for (const s of [-1,1]) {
        fan((r,u)=>[
            s*(.046+r*(.084-.029*u*u)), -.018-.014*r+.006*u*r,
            .093+.011*u-r*(.081-.042*u),
        ]);
        fan((r,u)=>[s*(.026+.037*r*(1-.31*u*u)),-.036-.009*r,-.043+.009*u-r*(.064-.022*u)]);
    }
    fins.setAttribute('position',new T.Float32BufferAttribute(rays,3));
    fins.setAttribute('color',new T.Float32BufferAttribute(tint,4));
    fins.setIndex(membrane);
    fins.computeVertexNormals();

    const scales=new T.MeshStandardMaterial({roughness:.39});
    const silk=new T.MeshLambertMaterial({
        vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide
    });
    silk.forceSinglePass=true;
    for (const material of [scales,silk]) {
        material.onBeforeCompile=shader=>{
            shader.uniforms.koiTime=w.clock;
            shader.vertexShader=`
                uniform float koiTime;
                varying vec4 vKoi;
            `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
                #include <beginnormal_vertex>
                float fishId=float(gl_InstanceID);
                vKoi=vec4(position,fishId);
                float bend=max(0.,(.12-position.z)*2.);
                float phase=koiTime*(5.+.13*fishId)+7.*fishId-3.1*bend;
                float slope=-.146*bend*(2.*sin(phase)-3.1*bend*cos(phase));
                objectNormal.z-=objectNormal.x*slope;
            `).replace('#include <begin_vertex>',`
                #include <begin_vertex>
                transformed.x+=.073*bend*bend*sin(phase);
                // Let the tail trail behind vertical turns, clear of the surface.
                transformed.y-=.58*smoothstep(.14,.37,-position.z)*position.z*
                    instanceMatrix[2].y/instanceMatrix[1].y;
                transformed.y+=.016*smoothstep(.056,.125,abs(position.x))*sin(phase+.7);
            `);
            if (material===silk) return;
            shader.fragmentShader='varying vec4 vKoi;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
                vec3 p=vKoi.xyz;
                float seed=vKoi.w*2.19;
                float s=p.z*42.+seed;
                float patchField=sin(s+.66*sin(p.x*56.+seed))+.52*sin(84.*p.x+1.47*s)
                    +.27*sin(115.*p.y+2.3*s)+.14*cos(199.*p.x-4.*s);
                float beni=smoothstep(-.17,.18,patchField+.27*mod(vKoi.w,2.));
                vec3 red=mix(vec3(.85,.042,.009),vec3(1.,.26,.026),.5+.5*cos(seed));
                vec3 skinTone=mix(vec3(.98,.90,.73),red,beni);
                float ink=smoothstep(.78,1.08,cos(s*1.78+seed)+.34*sin(p.x*95.))*
                    step(3.,vKoi.w)*smoothstep(.03,.06,.195-p.z);
                skinTone=mix(skinTone,vec3(.034,.028,.025),ink);
                float scaleSheen=cos(356.*p.z+1.5*sin(238.*p.x));
                skinTone*=.86+.13*smoothstep(-.06,.06,p.y)+.045*scaleSheen;
                float eye=length(vec2(p.z-.182,p.y-.021));
                skinTone=mix(skinTone,vec3(.87,.54,.12),1.-smoothstep(.009,.012,eye));
                skinTone=mix(skinTone,vec3(.008),1.-smoothstep(.006,.008,eye));
                diffuseColor.rgb=skinTone;
            `);
        };
    }
    const carp=new T.InstancedMesh(body,scales,6), fans=new T.InstancedMesh(fins,silk,6);
    carp.name='carp';
    fans.name='fins';
    // Blend submerged membranes before the transparent, depth-writing pond.
    fans.renderOrder=-1;
    for (const mesh of [carp,fans]) {
        mesh.boundingSphere=new T.Sphere(new T.Vector3(7.32,-.271,.9),4.5);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        w.scene.add(mesh);
    }
    const pose=new T.Object3D(), sizes=Array.from({length:6},()=>.69+.46*w.rng());
    return t=>{
        for (let i=0;i<6;i++) {
            // Stagger the turns at the ends of the pond. Independent lap
            // speeds let the shoal overtake at the same point on both banks.
            const sway=t*.31+i, speed=.179+.0186*cos(sway);
            const a=t*.179+i*tau/6+.06*sin(sway), radius=.48+i*.061;
            const z=.9+3.34*cos(a);
            pose.position.set(7.32+bend(z)+radius*sin(a),-.3+.058*sin(t+i),z);
            const vz=-3.34*sin(a)*speed, vy=.058*cos(t+i);
            const vx=radius*cos(a)*speed+vz*(bend(z+.01)-bend(z-.01))*50;
            pose.rotation.set(-Math.atan2(vy,hypot(vx,vz)),Math.atan2(vx,vz),0,'YXZ');
            pose.scale.setScalar(sizes[i]);
            pose.updateMatrix();
            carp.setMatrixAt(i,pose.matrix);
            fans.setMatrixAt(i,pose.matrix);
        }
        carp.instanceMatrix.needsUpdate=fans.instanceMatrix.needsUpdate=true;
    };
}

function enclosure(w,wood,stone,tile) {
    const bamboo=w.mat('wood',0xb29351,.44,3.7);
    gardenBridge(w,stone);
    // Bamboo screens leave a passage on each side of the garden.
    for(let side=0;side<4;side++) {
        const dx=Math.round(cos(side*half)),dz=Math.round(sin(side*half));
        const at=(u,d=14)=>[d*dx-u*dz,d*dz+u*dx];
        for(let i=-7;i<=7;i++) {
            const [x,z]=at(i*2),y=earth(x,z);
            w.box(wood,x,y+.65,z,.16,2.33,.16);
            w.box(tile,x,y+1.84,z,.21,.093,.21);
            if(i===7 || i===0) continue;
            const [u,v]=at(i*2+2),h=earth(u,v);
            for(const t of [.25,.88,1.44])
                w.beam(wood,[x,y+t,z],[u,h+t,v],.052);
            for(let j=1;j<18;j++) {
                const [a,b]=at(i*2+j/9),c=y+(h-y)*j/18;
                w.beam(bamboo,[a,min(c,earth(a,b))-.12,b],[a,c+1.63,b],.051,.046,7);
            }
            w.block((x+u)/2,(z+v)/2,dx?.17:2,dz?.17:2,min(y,h)-.4,max(y,h)+1.7);
        }
    }
    // Cap the recessed garden entrance with a short tiled gate.
    for(const x of [-.11,-1.89]) {
        const h=earth(x,14);
        w.box(wood,x,h+1.32,14,.18,2.9,.18);
        w.block(x,14,.18,.18,h-.1,h+2.77);
    }
    const y=earth(-1,14)+2.72;
    w.box(wood,-1,y-.23,14,2.82,.34,.46);
    for(const sign of [-1,1]) {
        w.box(tile,-1,y,14+.43*sign,3.1,.137,1.04,.39*sign);
        for(let i=-8;i<=8;i++) w.beam(tile,[-1+i*.18,y+.25,14],[-1+i*.18,y-.13,14+.92*sign],.052);
    }
    w.beam(tile,[-2.62,y+.26,14],[.62,y+.26,14],.105);
    const riverbed=new T.PlaneGeometry(1,1,1,300).rotateX(-half);
    const p=riverbed.attributes.position;
    for(let i=0;i<p.count;i++) {
        const z=p.getZ(i)*360;
        p.setXYZ(i,river(z)+p.getX(i)*10,-.49,z);
    }
    for(let i=-46;i<46;i++) {
        w.block(river(i),i,6.3,1.1,-2,.68);
    }
    const water=new T.MeshPhysicalMaterial({color:0x295654,roughness:.23,clearcoat:.7});
    w.mesh(riverbed,water,false,true);
}

function writingRoom(w,keyaki,paper) {
    const {box,beam,mat,mesh,block}=w;
    const bronze=mat('tile',0xb18c53),walnut=mat('wood',0x351811),ebon=mat('wood',0x211314);
    // Writing benches, sumi stones, paper, brushes and indigo zabuton.
    const indigo = mat('tatami', 0x33455b, 2, 2);
    const seam = mat('tatami', 0x192539);
    const seat = new T.SphereGeometry(1, 22, 12);
    const coords = seat.attributes.position;
    const compress = v => Math.sign(v) * abs(v) ** .45;
    for (let i = 0; i < coords.count; i++) {
        const x = compress(coords.getX(i)), z = compress(coords.getZ(i));
        const y = compress(coords.getY(i)) * (.78 + .18 * (x*x + z*z));
        coords.setXYZ(i, x * .34, y * .069, z * .318);
    }
    seat.computeVertexNormals();
    for (let i = 0; i < 3; i++) {
        const x = -3.28 + i * 2.88;
        box(keyaki, x, 3.702, 4.25, .067, 1.57, .62, 0, 0, half);
        for (const side of [-1, 1]) {
            box(walnut, x + side * .61, 3.55, 4.25, .066, .30, .46);
            box(walnut, x + side * .61, 3.421, 4.25, .105, .04, .53);
        }
        block(x, 4.25, 1.57, .62, floor, 3.74);
        const cushion = mesh(seat, indigo);
        cushion.position.set(x, 3.468, 5.01);
        cushion.rotation.y = (w.rng() - .5) * .25;
        for (const s of [-1, 1]) {
            box(seam, x + s * .03, 3.526, 5.01, .055, .004, .008, 0, s * .46);
        }
        box(paper, x, 3.747, 4.28, .32, .022, .406, 0, .04);
        box(ebon, x + .42, 3.756, 4.19, .117, .037, .214);
        box(bronze, x + .28, 3.748, 4.21, .081, .024, .025);
        beam(keyaki, [x + .241,3.789,4.10],[x + .316,3.738,4.38],.007, .009);
        beam(ebon, [x + .241,3.789,4.10],[x + .227,3.797,4.05],.009, .001);
    }
    // Tokonoma: unbleached paper with layered ink-wash ridges, silk mounting and brass rollers.
    const silk = mat('tatami', 0x696144);
    box(keyaki, -4.98, 3.505, 2.24, 1.40, .21, 3.51);
    box(walnut, -5.59, 4.87, 2.24, .273, 2.56, 3.50);
    block(-4.98, 2.24, 1.4, 3.51, floor, 3.61);
    box(silk, -5.44, 4.976, 2.24, .047, 1.95, .793);
    for (const y of [4, 5.95]) {
        beam(bronze, [-5.427,y,1.793],[-5.427,y,2.687],.022);
    }
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 602;
    const ink = canvas.getContext('2d');
    ink.fillStyle = '#f7e8c9';
    ink.fillRect(0, 0, 256, 602);
    ink.fillStyle = '#b65a3c';
    ink.beginPath();
    ink.arc(168, 167, 24, 0, tau);
    ink.fill();
    for (let i = 0; i < 7; i++) {
        const start = 253 + i * 53;
        const wash = ink.createLinearGradient(0,start - 62,0,start + 49);
        wash.addColorStop(0,'rgba(25,28,22,' + (.42 + i * .08) + ')');
        wash.addColorStop(1,'rgba(245,232,205,0)');
        ink.fillStyle = wash;
        ink.beginPath();
        ink.moveTo(0, 602);
        for (let x = 0; x < 257; x++) {
            const y = start + sin(x * .024 + i * 16) * 43 + sin(x * .074 + i * 3) * 7 + w.rng() * 7;
            ink.lineTo(x, y);
        }
        ink.lineTo(256, 602);
        ink.fill();
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const scroll = mesh(new T.PlaneGeometry(.624, 1.47), new T.MeshStandardMaterial({ map, roughness: 1 }));
    scroll.position.set(-5.414, 4.97, 2.24);
    scroll.rotation.y = half;
    // A four-legged flower stand rests on the tokonoma sill. The ceramic
    // foot sits above the desk plane in both the real and reflected view.
    const x=-4.97,z=3.13,top=4.57;
    for(const dx of [-.205,.205]) for(const dz of [-.252,.252]) {
        box(walnut,x+dx,(3.61+top-.034)/2,z+dz,.043,top-.034-3.61,.043);
        box(bronze,x+dx,3.638,z+dz,.046,.049,.046);
    }
    box(keyaki,x,3.724,z,.467,.035,.55);
    box(walnut,x,top-.077,z,.473,.079,.575);
    box(ebon,x,top-.022,z,.55,.044,.669);
    box(bronze,x,top-.037,z,.553,.004,.672);
    block(x,z,.55,.67,3.61,top);
    const glaze=new T.MeshStandardMaterial({color:0x548a85,roughness:.23,metalness:.19,vertexColors:true});
    const jar=new T.LatheGeometry([[0,0],[.094,0],[.096,.014],[.089,.022],[.1,.034],[.134,.077],
        [.153,.126],[.155,.174],[.146,.215],[.13,.239],[.101,.265],[.069,.281],[.052,.303],
        [.048,.342],[.052,.362],[.066,.369],[.065,.38],[.046,.381],[.042,.375],[.036,.318],[0,.31]]
        .map(p=>new T.Vector2(...p)),48);
    const colors=[];
    for(let j=0;j<jar.attributes.position.count;j++) {
        const h=jar.attributes.position.getY(j);
        const a=.34+.86*smooth((h-.015)/.25)+.05*sin(285*h)+.034*sin(j*35.1);
        colors.push(a,a,a);
    }
    jar.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(jar,glaze).position.set(x,top,z);
    for(const [r,y] of [[.095,.012],[.056,.365],[.064,.379]]) {
        const ring=mesh(new T.TorusGeometry(r,.0035,6,40),bronze);
        ring.position.set(x,top+y,z);
        ring.rotation.x=half;
    }
    const twig=mat('wood',0x87502e),fruit=mat('paper',0xde511b);
    const leaf=new T.BufferGeometry(),points=[];
    for(let i=-3;i<=3;i++) {
        const a=i*.555,len=.114-.016*Math.abs(i);
        for(const [u,r,d] of [[0,0,0],[a-.29,len*.43,.011],[a,len,0],
            [0,0,0],[a,len,0],[a+.29,len*.43,.011]]) points.push(d,r*cos(u),r*sin(u));
    }
    leaf.setAttribute('position',new T.Float32BufferAttribute(points,3));
    leaf.computeVertexNormals();
    const autumn=[0xdd3612,0xf09116,0xab2611].map(color=>
        new T.MeshLambertMaterial({color,side:T.DoubleSide}));
    const berry=new T.SphereGeometry(.022,12,9);
    const mouth=[x,top+.364,z],fork=[x+.014,top+.508,z+.035];
    beam(twig,[x,top+.32,z],mouth,.015);
    beam(twig,mouth,fork,.014,.011);
    for(const [j,[dx,dy,dz]] of [[.05,.94,.33],[-.12,.75,.46],[.11,.64,-.35],
        [-.04,1.08,.072],[.14,.54,.28],[.07,.832,-.206]].entries()) {
        const start=j%2?fork:mouth;
        const end=[x+dx,top+dy,z+dz];
        const mid=start.map((a,k)=>(a+end[k])*.5+[.019,.046,.012][k]);
        beam(twig,start,mid,.009,.006);
        beam(twig,mid,end,.006,.003);
        for(let i=0;i<3;i++) {
            const node=i===0?mid:end,side=i===1?-1:1;
            const tip=[node[0]+.018*i,node[1]+.024,node[2]+side*.044];
            beam(twig,node,tip,.004,.002);
            const blade=mesh(leaf,autumn[(i+j)%3]);
            blade.position.set(...tip);
            blade.rotation.set(side*(.74+.36*i)+.41*sin(j*7),.63*cos(j+i),.23*sin(j));
            blade.scale.setScalar(.64+.31*sin(i+j)**2);
            if(i===0 || i===2 && j%2) {
                const bud=[node[0]+.024,node[1]-.035,node[2]-.028];
                beam(twig,node,bud,.004);
                mesh(berry,fruit).position.set(...bud);
            }
        }
    }
}
