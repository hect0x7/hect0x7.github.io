import { loadBin } from './glb-assets.js?v=109';
import * as T from 'three';

const up = new T.Vector3(0, 1, 0);

// Local metres. A single unwrapped strip runs around the timber, with its
// seam underneath. The cedar texture's fibres run in V along the long axis.
function heroGeometry(w) {
    const { PI, sin, cos, min, max, hypot } = Math;
    function timber(length, height, width, axis, {
        bevel=.004, segments=3, tile=1, seed=0, crown=0, endBevel=bevel
    }) {
        const L=length/2, H=height/2, W=width/2;
        const r=min(max(.0001,bevel),.9*min(L,H,W)), n=max(2,Math.floor(segments));
        const end=min(.9*L,max(.0001,endBevel)), inset=.85*r;
        const u0=seed*.618033989%1, v0=seed*.414213562%1;
        const profile=[], positions=[], normals=[], uvs=[], indices=[];
        const d=W-r, rise=min(max(0,crown),.8*d,H-r);
        // The arch and the two shoulders share the same tangent at the join.
        const angle=2*Math.atan(rise/d), radius=rise ? (d*d+rise*rise)/(2*rise) : 0;
        function point(y,z,t) {
            const ny=cos(t), nz=sin(t);
            profile.push({y:y+r*ny,z:z+r*nz,ny,nz});
        }
        function corner(y,z,start,stop) {
            for (let i=0;i<=n;i++) point(y,z,start+(stop-start)*i/n);
        }
        corner(r-H,-d,PI,1.5*PI);
        corner(H-r-rise,-d,-.5*PI,-angle);
        if (rise) for (let i=1;i<2*n;i++) {
            const t=angle*(i/n-1);
            point(H-r+radius*(cos(t)-1),radius*sin(t),t);
        }
        corner(H-r-rise,d,angle,.5*PI);
        corner(r-H,d,.5*PI,PI);
        profile.push(profile[0]);
        const count=profile.length, arc=[0];
        for (let i=1;i<count;i++) {
            const a=profile[i-1], b=profile[i];
            arc.push(arc[i-1]+hypot(b.y-a.y,b.z-a.z));
        }
        function push(array,x,y,z) {
            if (axis===0) array.push(x,y,z);
            else if (axis===1) array.push(z,x,y);
            else array.push(y,z,x);
        }
        // Roll the edges back onto each cap. Analytic ellipse normals leave
        // the large flat faces planar even with a slightly deeper end cut.
        let lastX, lastR, distance=0;
        for (const sign of [-1,1]) for (let j=0;j<=n;j++) {
            const t=(sign<0 ? n-j : j)*PI/(2*n);
            const x=sign*(L-end+end*sin(t)), offset=inset*(1-cos(t));
            const nx=sign*inset*sin(t), radial=end*cos(t), norm=hypot(nx,radial);
            const first=positions.length/3;
            if (first) distance+=hypot(x-lastX,offset-lastR);
            lastX=x;
            lastR=offset;
            profile.forEach(({y,z,ny,nz},i)=>{
                push(positions,x,y-offset*ny,z-offset*nz);
                push(normals,nx/norm,ny*radial/norm,nz*radial/norm);
                uvs.push(u0+arc[i]/tile,v0+distance/tile);
                if (!first || !i) return;
                const a=first+i-1, b=a-count;
                indices.push(b,b+1,a,a,b+1,a+1);
            });
        }
        for (const sign of [-1,1]) {
            const center=positions.length/3;
            push(positions,sign*L,0,0);
            push(normals,sign,0,0);
            uvs.push(u0+.5,v0+.5);
            profile.forEach(({y,z,ny,nz},i)=>{
                y-=inset*ny;
                z-=inset*nz;
                push(positions,sign*L,y,z);
                push(normals,sign,0,0);
                uvs.push(u0+.5+sign*y/tile,v0+.5+z/tile);
                if (i) {
                    const a=center+i;
                    if (sign>0) indices.push(center,a,a+1);
                    else indices.push(center,a+1,a);
                }
            });
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
        geo.setIndex(indices);
        return w.trackGeometry(geo);
    }
    w.chamferBoxGeo=(sx,sy,sz,opts={})=>{
        const size=[sx,sy,sz], axis='xyz'.indexOf(opts.grainAxis ?? 'auto');
        const i=axis<0 ? size.indexOf(max(...size)) : axis;
        return timber(size[i],size[(i+1)%3],size[(i+2)%3],i,opts);
    };
    w.profileRailGeo=(length,width,height,opts={})=>timber(length,height,width,0,{
        bevel:.007,segments:4,crown:min(.18*height,.1*width),...opts
    });
    w.plankGeo=(length,width,thickness,opts={})=>timber(length,thickness,width,0,{
        bevel:.0025,endBevel:.0035+.0004*sin(31*(opts.seed ?? 0)),...opts
    });

    // Bronze gibōshi. Profile coordinates are millimetres above the post.
    // Third column blends the octagonal socket (-1) into eight lotus petals (+1).
    w.giboshiGeo=(scale=1,segs=48)=>{
        const profile=[
            [0,0],[92,0,-1],[96,3,-1],[96,12,-1],[93,16,-1],[88,18,-1],
            [86,24,-.8],[82,29,-.4],[79,32],[79,36],[84,38],[86,42],[84,46],
            [76,48],[74,51,.2],[71,58,.8],[66,65,1],[56,71,.65],[50,74],
            [49,77],[52,80],[51,83],[45,85],[39,89],[35,95],[34,102],
            [36,110],[43,116],[49,117],[51,121],[50,125],[47,128],[47,130],
            [56,134],[66,140],[76,153],[81,167],[82,180],[80,193],
            [74,207],[63,220],[49,231],[35,240],[24,249],[17,257],
            [14,264],[15,269],[19,271],[21,275],[20,279],[15,282],
            [11,282],[10,287],[7,295],[4,304],[0,321]
        ];
        const path=profile.map(([r,h])=>new T.Vector2(r,h).multiplyScalar(.001*scale));
        const geo=new T.LatheGeometry(path,max(8,Math.floor(segs)));
        const {position,uv,normal}=geo.attributes, rows=profile.length, step=PI/4;
        const last=position.count-rows;
        for (let i=0;i<position.count;i++) {
            const row=i%rows, t=uv.getX(i)*2*PI, relief=profile[row][2] ?? 0;
            const octagon=cos(step/2)/cos(t%step-step/2);
            const k=1+min(0,relief)*(1-octagon)+max(0,relief)*.076*sin(4*t)**2;
            position.setXYZ(i,position.getX(i)*k,position.getY(i),position.getZ(i)*k);
            const v=row ? uv.getY(i-1)+path[row].distanceTo(path[row-1]) : 0;
            uv.setXY(i,t*.082*scale,v);
        }
        // Remove the collapsed half-quads on the axis and weld seam normals.
        const faces=[];
        for (let i=0;i<geo.index.count;i+=3) {
            const [a,b,c]=geo.index.array.subarray(i,i+3);
            if (a%rows===b%rows && (a%rows===0 || a%rows===rows-1)) continue;
            faces.push(a,b,c);
        }
        geo.setIndex(faces);
        geo.computeVertexNormals();
        const n=new T.Vector3(), other=new T.Vector3();
        for (let j=0;j<rows;j++) {
            n.fromBufferAttribute(normal,j).add(other.fromBufferAttribute(normal,last+j)).normalize();
            normal.setXYZ(j,n.x,n.y,n.z);
            normal.setXYZ(last+j,n.x,n.y,n.z);
        }
        for (let j=0;j<=last;j+=rows) {
            normal.setXYZ(j,0,-1,0);
            normal.setXYZ(j+rows-1,0,1,0);
        }
        return w.trackGeometry(geo);
    };

    // Return a new geometry so GLB instances can retain the original charts.
    // Fixed axes name the projection normal. Auto picks one plane per triangle,
    // splitting shared vertices only where two projection charts meet.
    w.reprojectMetricUV=(geometry,{scaleU=1,scaleV=1,axis='auto'}={})=>{
        const {index,attributes}=geometry, p=attributes.position;
        const fixed='xyz'.indexOf(axis), extra=[], seams=new Map();
        const charts=new Int8Array(p.count).fill(-1), indices=[];
        const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3();
        if (fixed<0) {
            const count=index ? index.count : p.count;
            for (let i=0;i+2<count;i+=3) {
                a.fromBufferAttribute(p,index ? index.getX(i) : i);
                b.fromBufferAttribute(p,index ? index.getX(i+1) : i+1);
                c.fromBufferAttribute(p,index ? index.getX(i+2) : i+2);
                b.sub(a).cross(c.sub(a));
                const x=Math.abs(b.x), y=Math.abs(b.y), z=Math.abs(b.z);
                const plane=x>=y && x>=z ? 0 : y>=z ? 1 : 2;
                for (let k=i;k<i+3;k++) {
                    const j=index ? index.getX(k) : k;
                    if (charts[j]<0) charts[j]=plane;
                    if (!index) continue;
                    if (charts[j]===plane) indices.push(j);
                    else {
                        const key=j*3+plane;
                        if (!seams.has(key)) {
                            seams.set(key,p.count+extra.length);
                            extra.push(j);
                        }
                        indices.push(seams.get(key));
                    }
                }
            }
        }
        const uv=new T.BufferAttribute(new Float32Array(2*(p.count+extra.length)),2);
        function project(target,source,plane) {
            a.fromBufferAttribute(p,source);
            uv.setXY(target,a.getComponent((plane+1)%3)*scaleU,a.getComponent((plane+2)%3)*scaleV);
        }
        for (let i=0;i<p.count;i++) project(i,i,fixed<0 ? max(0,charts[i]) : fixed);
        for (const [key,i] of seams) project(i,Math.floor(key/3),key%3);
        function copy(attr) {
            if (attr.isInstancedBufferAttribute || (!extra.length && !attr.isInterleavedBufferAttribute))
                return attr.clone();
            const {array,itemSize,normalized}=attr;
            const stride=attr.isInterleavedBufferAttribute ? attr.data.stride : itemSize;
            const values=new array.constructor((p.count+extra.length)*itemSize);
            for (let i=0;i<p.count+extra.length;i++) {
                const source=(i<p.count ? i : extra[i-p.count])*stride+(attr.offset ?? 0);
                for (let j=0;j<itemSize;j++) values[i*itemSize+j]=array[source+j];
            }
            const Attribute=attr.isFloat16BufferAttribute ? T.Float16BufferAttribute : T.BufferAttribute;
            const result=new Attribute(values,itemSize,normalized);
            result.gpuType=attr.gpuType ?? T.FloatType;
            return result;
        }
        const geo=new T.BufferGeometry();
        geo.name=geometry.name;
        geo.userData={...geometry.userData};
        if (index) geo.setIndex(fixed<0 ? indices : index.clone());
        for (const [name,attr] of Object.entries(attributes)) {
            // Old tangents point along the previous UVs. Derive the new TBN in the shader.
            if (name!=='uv' && name!=='tangent') geo.setAttribute(name,copy(attr));
        }
        geo.setAttribute('uv',uv);
        for (const [name,targets] of Object.entries(geometry.morphAttributes))
            if (name!=='uv' && name!=='tangent') geo.morphAttributes[name]=targets.map(copy);
        geo.morphTargetsRelative=geometry.morphTargetsRelative;
        for (const group of geometry.groups) geo.addGroup(group.start,group.count,group.materialIndex);
        geo.setDrawRange(geometry.drawRange.start,geometry.drawRange.count);
        return w.trackGeometry(geo);
    };
}

// Use the same HTML image source and WebGL orientation as TextureLoader,
// but cancel network reads as soon as the visit ends. No global URL cache.
async function readImage(url,w) {
    const {signal}=w;
    const blob=new Blob([await loadBin(url,w)], {type:'image/webp'});
    signal.throwIfAborted();
    const image=new Image();
    const source=URL.createObjectURL(blob);
    let released=false;
    function release() {
        if (released) return;
        released=true;
        URL.revokeObjectURL(source);
    }
    const cancel=()=>{
        release();
        image.removeAttribute('src');
    };
    signal.addEventListener('abort',cancel,{once:true});
    try {
        image.src=source;
        await image.decode();
        signal.throwIfAborted();
        return image;
    } finally {
        signal.removeEventListener('abort',cancel);
        release();
    }
}

// A single bounding sphere for a hillside submits every fern, stone and
// fallen petal even when looking straight up. Keep static batches local so
// the eye, shadow and reflection cameras can each cull them independently.
export function staticPatches(w,source,size) {
    const patches=new Map(), matrix=new T.Matrix4(), color=new T.Color();
    for (let i=0;i<source.count;i++) {
        source.getMatrixAt(i,matrix);
        const key=Math.floor(matrix.elements[12]/size)+'/'+Math.floor(matrix.elements[14]/size);
        if (!patches.has(key)) patches.set(key,[]);
        patches.get(key).push(i);
    }
    for (const indices of patches.values()) {
        const batch=new T.InstancedMesh(source.geometry,source.material,indices.length);
        batch.renderOrder=source.renderOrder;
        batch.castShadow=source.castShadow;
        batch.receiveShadow=source.receiveShadow;
        indices.forEach((index,i)=>{
            source.getMatrixAt(index,matrix);
            batch.setMatrixAt(i,matrix);
            if (source.instanceColor) {
                source.getColorAt(index,color);
                batch.setColorAt(i,color);
            }
        });
        w.scene.add(batch);
    }
}

// Keep normals and UVs continuous across the terrain. Only split the
// plane's index buffer so the camera can reject whole strips of hillside.
export function groundTiles(w,plane,material,step) {
    const {widthSegments:cols,heightSegments:rows}=plane.parameters;
    const p=new T.Vector3(),index=plane.index.array;
    for (let j=0;j<rows;j+=step) for (let i=0;i<cols;i+=step) {
        const tile=new T.BufferGeometry(), box=new T.Box3();
        const right=Math.min(cols,i+step),bottom=Math.min(rows,j+step);
        for (const [name,attr] of Object.entries(plane.attributes)) tile.setAttribute(name,attr);
        const indices=new index.constructor((right-i)*(bottom-j)*6);
        for (let v=j;v<=bottom;v++) {
            const start=(v*cols+i)*6;
            if (v<bottom) indices.set(index.subarray(start,start+(right-i)*6),(v-j)*(right-i)*6);
            for (let u=i;u<=right;u++)
                box.expandByPoint(p.fromBufferAttribute(plane.attributes.position,v*(cols+1)+u));
        }
        tile.setIndex(new T.BufferAttribute(indices,1));
        tile.boundingSphere=box.getBoundingSphere(new T.Sphere());
        w.mesh(tile,material,false,true);
    }
}

// One periodic linear data page for the visit. R/B encode the two slopes,
// G is independent roughness, A is diffuse relief. A 1024² RGBA8 page with
// mips costs 5.33 MiB, shared by all materials, repeats and projection axes.
function detailPage(w) {
    const size=w.ultra ? 1024 : 256, mask=size-1;
    const bytes=new Uint8ClampedArray(size*size*4);
    const height=new Float32Array(size*size);
    // Separate stream: changing detail must never move trees, stones or petals.
    let seed=0x7b129a;
    const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5;
    const noise=new Float32Array(size*size);
    for (let i=0;i<noise.length;i++) noise[i]=rand();
    function sample(x,y,step) {
        const u=x%step/step, v=y%step/step;
        const a=x-x%step, b=(a+step)&mask;
        const top=(y-y%step)*size, bottom=((y-y%step+step)&mask)*size;
        return (noise[top+a]*(1-u)+noise[top+b]*u)*(1-v)
            +(noise[bottom+a]*(1-u)+noise[bottom+b]*u)*v;
    }
    for (let y=0,i=0;y<size;y++) for (let x=0;x<size;x++,i++) {
        const pore=sample(x,y,2), fleck=sample(x,y,8);
        height[i]=.38*noise[i]+.56*pore+.42*fleck;
        bytes[4*i+1]=220+46*sample(x,y,32)+34*fleck+24*rand();
        bytes[4*i+3]=128+215*height[i];
    }
    for (let y=0,i=0;y<size;y++) for (let x=0;x<size;x++,i++) {
        bytes[4*i]=128+183*(height[y*size+((x-1)&mask)]-height[y*size+((x+1)&mask)]);
        bytes[4*i+2]=128+183*(height[((y-1)&mask)*size+x]-height[((y+1)&mask)*size+x]);
    }
    const texture=new T.DataTexture(new Uint8Array(bytes.buffer),size,size);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.generateMipmaps=true;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.anisotropy=w.anisotropy;
    texture.needsUpdate=true;
    return texture;
}

// Use the view-space position after skinning, batching and instancing. The
// same world coordinates also work in the reflected camera. Explicit gradients
// keep mip selection valid across the distance branch at grazing angles.
const microDetail=`
    {
        vec3 p=(cameraPosition-vViewPosition*mat3(viewMatrix))*microParams.x;
        vec3 dx=dFdx(p), dy=dFdy(p);
        float fade=1.-smoothstep(microRange*.42,microRange,length(vViewPosition));
        if(fade>0.) {
            vec3 n=nonPerturbedNormal*mat3(viewMatrix);
            vec3 weight=n*n;
            weight*=weight;
            weight/=max(.001,dot(weight,vec3(1.)));
            vec4 a=textureGrad(microPage,p.yz,dx.yz,dy.yz);
            vec4 b=textureGrad(microPage,p.zx,dx.zx,dy.zx);
            vec4 c=textureGrad(microPage,p.xy,dx.xy,dy.xy);
            vec4 relief=weight.x*a+weight.y*b+weight.z*c;
            vec2 sx=a.rb*2.-1., sy=b.rb*2.-1., sz=c.rb*2.-1.;
            vec3 slope=weight.x*vec3(0.,sx)+weight.y*vec3(sy.y,0.,sy.x)+weight.z*vec3(sz,0.);
            slope-=n*dot(n,slope);
            normal=normalize(normal+mat3(viewMatrix)*slope*microParams.y*fade);
            roughnessFactor=clamp(roughnessFactor+(relief.g-.863)*microParams.z*fade,0.,1.);
            diffuseColor.rgb*=1.+(relief.a-.5)*microParams.w*fade;
        }
    }`;

// Retain the normalized uv attribute for existing joint shaders. Only the
// texture lookups on plain unit-box batches use metric board coordinates.
function woodBoxUV(shader) {
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #ifdef USE_INSTANCING
            vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
            vec3 p=position*size, n=abs(normal);
            if(size.y>=size.x && size.y>=size.z) { p=p.yzx; n=n.yzx; }
            else if(size.z>=size.x) { p=p.zxy; n=n.zxy; }
            vec2 board=n.x>.5 ? p.yz : vec2(n.y>.5 ? p.z : p.y,p.x);
            vec3 origin=instanceMatrix[3].xyz;
            board+=fract(vec2(dot(origin,vec3(.83,2.37,1.45)),dot(origin,vec3(.17,.68,3.13))));
            vMapUv=board;
            vNormalMapUv=board;
            vRoughnessMapUv=board;
        #endif
    `);
}

export function surfaces(w) {
    const maps = new Map(), materials = new Map(), batches = new Map();
    w.surfaceMaps = maps;
    w.trackGeometry=geo=>{
        w.glbResources.add(geo);
        return geo;
    };
    heroGeometry(w);
    w.readImage = url=>readImage(url,w);
    const cube = w.trackGeometry(new T.BoxGeometry()), rod = new Map(), transform = new T.Object3D();
    w.mesh = (geometry, material, cast = true, receive = true) => {
        const mesh = new T.Mesh(geometry, material);
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        w.scene.add(mesh);
        return mesh;
    };
    function detail() {
        if (!maps.has('micro')) maps.set('micro',detailPage(w));
        return maps.get('micro');
    }
    // Soil is the one sub-1K scan in the close-up set. Resample it once,
    // adding resolved pores and the corresponding normal slopes on desktop.
    function soilImage(image,normal) {
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=1024;
        const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,0,1024,1024);
        const pixels=ctx.getImageData(0,0,1024,1024), out=pixels.data;
        const grain=detail().image.data;
        for (let i=0;i<out.length;i+=4) {
            if (normal) {
                out[i]+=(grain[i]-128)*.16;
                out[i+1]-=(grain[i+2]-128)*.16;
            } else {
                const d=(grain[i+3]-128)*.12;
                out[i]+=d; out[i+1]+=d; out[i+2]+=d;
            }
        }
        ctx.putImageData(pixels,0,0);
        return canvas;
    }
    w.texture = (name, x = 1, y = 1, srgb = false) => {
        const key = [name, x, y, srgb].join('/');
        if (maps.has(key)) return maps.get(key);
        let texture = name==='micro' ? detail() : maps.get(name);
        if (!texture) {
            // Only these canvases belong to the visit. Shared decoded atlases
            // elsewhere use plain Texture and must outlive individual scenes.
            const soil=w.ultra && (name==='soil' || name==='soil-n');
            texture = soil ? new T.CanvasTexture(null) : new T.Texture();
            texture.wrapS = texture.wrapT = T.RepeatWrapping;
            // Noise is sampled in a warped domain. Trilinear mips avoid
            // sharpening the horizon into isolated moving points.
            texture.anisotropy = name==='haze' ? 1 : w.anisotropy;
            const path = new URL('../assets/surfaces/' + name + '.webp?v=109', import.meta.url);
            w.load(w.readImage(path).then(image => {
                if (w.signal.aborted) return;
                texture.image = soil ? soilImage(image,name==='soil-n') : image;
                for (const tex of maps.values()) if (tex.source===texture.source) tex.needsUpdate=true;
            }));
            maps.set(name, texture);
        }
        // All repeats share a Source. UV layout changes do not duplicate GPU data.
        const view = texture.clone();
        view.repeat.set(x, y);
        if (srgb) view.colorSpace = T.SRGBColorSpace;
        maps.set(key, view);
        return view;
    };
    w.mat = (name, color = 0xffffff, x = 1, y = 1, finish = '') => {
        const key = [name, color, x, y, finish].join('/');
        if (materials.has(key)) return materials.get(key);
        const map = w.texture(name, x, y, true);
        const normalMap = w.texture(name + '-n', x, y);
        const material = new T.MeshStandardMaterial({
            color, map, normalMap, roughnessMap:w.texture('micro',x,y),
            roughness: name === 'wood' ? .89 : (name === 'tile' ? .71 : 1),
            metalness: 0
        });
        if (name==='wood') material.normalScale.setScalar(1.12);
        if (name==='stone') material.normalScale.setScalar(finish==='worn' ? .84 : .96);
        if (finish==='paving') material.onBeforeCompile=pavingJoints;
        material.name = name;
        materials.set(key, material);
        return material;
    };
    // A dark pore in the albedo must not become a polished spot on a worn sill.
    w.bankStone = (color, x, y) => w.mat('stone', color, x, y, 'worn');
    w.paver = (color, x, y) => w.mat('stone', color, x, y, 'paving');
    const enhanced=new WeakMap();
    // Call after any custom material hook. Repeated calls update uniforms
    // without nesting wrappers or generating additional shader variants.
    w.enhanceMicroDetail=(mat,{tile=.52,normal=.18,roughness=.72,contrast=.24,range=9}={})=>{
        if (!w.ultra || !mat.isMeshStandardMaterial) return mat;
        let state=enhanced.get(mat);
        if (!state) {
            const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
            state={microPage:{value:detail()},microParams:{value:new T.Vector4()},microRange:{value:range}};
            enhanced.set(mat,state);
            mat.customProgramCacheKey=()=>key+' metric relief';
            mat.onBeforeCompile=function(shader,renderer) {
                previous.call(this,shader,renderer);
                // Some wire/trim materials delegate to a parent shader.
                if (shader.uniforms.microPage) return;
                Object.assign(shader.uniforms,state);
                const anchor='#include <lights_physical_fragment>';
                shader.fragmentShader='uniform sampler2D microPage; uniform vec4 microParams; uniform float microRange;\n'
                    +shader.fragmentShader.replace(anchor,microDetail+'\n'+anchor);
            };
            mat.needsUpdate=true;
        }
        state.microParams.value.set(1/Math.max(.001,tile),normal,roughness,contrast);
        state.microRange.value=Math.max(.001,range);
        return mat;
    };
    w.finishSurface=mat=>{
        for (const slot of ['map','normalMap','bumpMap','roughnessMap','metalnessMap','aoMap','emissiveMap']) {
            const tex=mat[slot];
            if (tex?.isTexture && !tex.isRenderTargetTexture && tex.anisotropy!==w.anisotropy) {
                tex.anisotropy=w.anisotropy;
                tex.needsUpdate=true;
            }
        }
        if (!mat.isMeshStandardMaterial || mat.transparent || mat.alphaTest || enhanced.has(mat)) return;
        // Keep foliage, glass, sky and emissive cards out of the detail pass.
        if (/wood|timber|plank|cedar|hinoki|keyaki|veranda|bark|tatami|igusa/i.test(mat.name))
            w.enhanceMicroDetail(mat,{normal:.14,contrast:.28});
        else if (/stone|plaster|rock|soil|earth|moss|gravel|ground|loam|granite|basalt|concrete|ashlar|setts|stucco/i.test(mat.name))
            w.enhanceMicroDetail(mat);
    };
    // Fit the blocks edge to edge. Filter the mortar on the top face over
    // its pixel footprint instead of revealing a sliver of dark subsoil.
    function pavingJoints(shader) {
        const varying='varying vec2 slabUV;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            slabUV=normal.y>.5 ? uv : vec2(.5);
        `);
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            // A metric chart can span several tiles, including negative UVs.
            vec2 inset=.5-abs(fract(slabUV)-.5);
            vec2 width=.007+.65*fwidth(slabUV);
            vec2 joint=(1.-smoothstep(vec2(0.),width,inset))*.003/width;
            diffuseColor.rgb*=1.-max(joint.x,joint.y);
        `);
    }
    function instance(geometry, material) {
        const id = geometry.id + '/' + material.id;
        if (!batches.has(id)) batches.set(id, { geometry, material, matrices: [] });
        transform.updateMatrix();
        batches.get(id).matrices.push(transform.matrix.clone());
    }
    w.box = (material, x, y, z, width, height, depth, rx = 0, ry = 0, rz = 0) => {
        transform.position.set(x, y, z);
        transform.scale.set(width, height, depth);
        transform.rotation.set(rx, ry, rz, 'YXZ');
        instance(cube, material);
    };
    // Explicit hero builders add a mesh immediately. Use the geometry-only
    // variants with InstancedMesh when placing a whole run of identical parts.
    w.bevelBox=(sx,sy,sz,mat,opts={})=>
        w.mesh(w.chamferBoxGeo(sx,sy,sz,opts),mat,opts.cast,opts.receive);
    // Cut the ends vertically at the same stations on the arch. Rotating
    // and extending boxes here used to overlap their exposed side faces.
    const bridgeParts = new Map(), stations=new Map();
    w.bridgeSpan = (x0,y0,x1,y1) => (material, rise, z, height, depth) => {
        if (!bridgeParts.has(material)) bridgeParts.set(material,{positions:[],uvs:[],indices:[]});
        const {positions,uvs,indices}=bridgeParts.get(material);
        const first=positions.length/3, {position,uv,normal}=cube.attributes;
        // Preserve explicit repeat layouts and the normalized paver seams.
        const metric=plainWood(material);
        const station=(x,y)=>[x.toFixed(5),y.toFixed(5),z].join('/');
        const start=stations.get(station(x0,y0)) ?? x0;
        const stop=start+Math.hypot(x1-x0,y1-y0)*Math.sign(x1-x0);
        stations.set(station(x1,y1),stop);
        for (let i=0;i<position.count;i++) {
            const end=position.getX(i)>0;
            const h=rise+height*position.getY(i), cross=z+depth*position.getZ(i);
            positions.push(end?x1:x0,(end?y1:y0)+h,cross);
            if (!metric) uvs.push(uv.getX(i),uv.getY(i));
            else if (normal.getX(i)) uvs.push(h,cross);
            else uvs.push(normal.getY(i) ? cross : h,end ? stop : start);
        }
        for (const i of cube.index.array) indices.push(first+i);
    };
    const axis = new T.Vector3();
    w.beam = (material, a, b, r1, r2 = r1, sides = Math.max(r1,r2)>=.04 ? (w.ultra ? 24 : 12) : 8) => {
        const ratio = Math.round(r2 / r1 * 12) / 12;
        const id = ratio + '/' + sides;
        if (!rod.has(id)) rod.set(id, w.trackGeometry(new T.CylinderGeometry(ratio, 1, 1, sides)));
        axis.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
        transform.position.fromArray(a).addScaledVector(axis, .5);
        transform.scale.set(r1, axis.length(), r1);
        transform.quaternion.setFromUnitVectors(up, axis.normalize());
        instance(rod.get(id), material);
    };
    w.smoothBeam=(mat,a,b,r0,r1=r0,segs=24,{
        tile=1,seed=0,openEnded=false,cast=true,receive=true
    }={})=>{
        axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
        const length=axis.length(), sides=Math.max(3,Math.floor(segs));
        const geo=w.trackGeometry(new T.CylinderGeometry(r1,r0,length,sides,1,openEnded));
        const {position,uv}=geo.attributes, slope=Math.hypot(length,r1-r0);
        const u0=seed*.618033989%1, v0=seed*.414213562%1;
        for (let i=0;i<uv.count;i++) {
            if (i<2*(sides+1)) {
                const r=i<=sides ? r1 : r0;
                uv.setXY(i,u0+(uv.getX(i)-.5)*2*Math.PI*r/tile,v0+uv.getY(i)*slope/tile);
            } else uv.setXY(i,u0+position.getX(i)/tile,v0+position.getZ(i)/tile);
        }
        const mesh=w.mesh(geo,mat,cast,receive);
        mesh.position.fromArray(a).addScaledVector(axis,.5);
        mesh.quaternion.setFromUnitVectors(up,axis.normalize());
        return mesh;
    };
    // One turned stone shaft and one flared, moss-stained cap per lantern.
    // Parameterize V by actual profile length, including the nearly flat lips.
    const carved = [];
    let wick, pillar, eave, mullion;
    function carving(profile, cap) {
        const path = profile.map(([r,h]) => new T.Vector2(r,h));
        const geometry = w.trackGeometry(new T.LatheGeometry(path,32));
        const { position,uv } = geometry.attributes;
        const shades = [], stone = new T.Color(), moss = new T.Color(0x72824c);
        for (let i=0;i<position.count;i++) {
            const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
            const row=i%path.length;
            const scars=Math.sin(39*x+21*z)*Math.cos(31*y+15*z)+.6*Math.sin(65*z-x*19);
            const k=1+.009*scars;
            position.setXYZ(i,x*k,y+.0025*scars,z*k);
            const v=row===0 ? 0 : uv.getY(i-1)+path[row].distanceTo(path[row-1])*1.5;
            uv.setXY(i,uv.getX(i)*2,v);
            const dirt=cap ? Math.max(0,1-Math.abs(1.69-y)*7) : Math.max(0,1-y*3);
            stone.setHex(0xb4ae9f).lerp(moss,Math.min(1,dirt*(1.15+scars*.58)));
            stone.multiplyScalar((.61+.11*scars)*(profile[row][2]??1));
            shades.push(stone.r,stone.g,stone.b);
        }
        geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3));
        geometry.computeVertexNormals();
        return geometry;
    }
    w.lantern = (x, y, z, scale = 1) => {
        const granite = w.mat('stone', 0x8a8474);
        const mottled = w.mat('stone',0xfdfcf9);
        mottled.vertexColors=true;
        if (!carved.length) {
            const segments=w.ultra ? 3 : 2;
            pillar=w.chamferBoxGeo(.072,.42,.072,{bevel:.004,segments});
            eave=w.chamferBoxGeo(.433,.054,.433,{bevel:.006,segments});
            mullion=w.chamferBoxGeo(.018,.31,.018,{bevel:.002,segments:2});
            carved.push(carving([[.42,-.34],[.418,.04],[.4,.09],[.36,.116,.64],[.37,.16],
                [.32,.21],[.23,.245],[.191,.253,.54],[.21,.303],[.205,.337],[.15,.36,.8],
                [.144,.46],[.144,.69],[.163,.724],[.171,.75],[.143,.777,.73],
                [.135,.87],[.22,.93,.61],[.306,.97],[.37,1.033,.74],[.369,1.081],[.35,1.112],[0,1.116]],false));
            carved.push(carving([[0,1.499],[.235,1.5],[.246,1.534],[.24,1.56,.45],[.444,1.57],
                [.458,1.589],[.452,1.62],[.391,1.634],[.276,1.678],[.166,1.752],[.115,1.81],
                [.11,1.86],[.074,1.872,.63],[.067,1.9],[.092,1.934],[.097,1.982],
                [.076,2.013],[.028,2.051],[0,2.102]],true));
        }
        transform.position.set(x,y,z);
        transform.rotation.set(0,x*11+z,0);
        transform.scale.setScalar(scale);
        for (const geometry of carved) instance(geometry,mottled);
        const point = (h, dx = 0, dz = 0) => [x + scale * dx, y + h * scale, z + dz * scale];
        // Tō-ji has its own flame and halo pass. Elsewhere the paper cores
        // share one instanced draw and never need individual point lights.
        if (!w.night) {
            if (!wick) {
                wick = new T.MeshLambertMaterial({color:0x765947, emissive:0xffb55f});
                w.glow(wick,0,2.25);
            }
            w.box(wick,...point(1.31),.26*scale,.32*scale,.26*scale);
        }
        // Keep the original envelope, footprint and paper aperture. The four
        // mullions sit outside the lit core and inside the corner posts.
        transform.rotation.set(0,0,0);
        transform.scale.setScalar(scale);
        function frame(geo,h,dx,dz) {
            transform.position.set(...point(h,dx,dz));
            instance(geo,granite);
        }
        for (const a of [-.17,.17]) {
            for (const b of [-.17,.17]) frame(pillar,1.312,a,b);
            frame(mullion,1.312,a,0);
            frame(mullion,1.312,0,a);
        }
        for (const height of [1.136,1.487]) frame(eave,height,0,0);
        w.block(x,z,scale*.64,scale*.64,y-.2,y+scale*2.05);
    };
    function plainWood(m) {
        return m.name==='wood' && m.map?.repeat.x===1 && m.map.repeat.y===1 &&
            m.normalMap && m.roughnessMap && m.onBeforeCompile===T.Material.prototype.onBeforeCompile;
    }
    return () => {
        for (const [material,{positions,uvs,indices}] of bridgeParts) {
            const geometry=w.trackGeometry(new T.BufferGeometry());
            geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
            geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();
            w.mesh(geometry,material);
        }
        bridgeParts.clear();
        stations.clear();
        for (const { geometry, material, matrices } of batches.values()) {
            // A material may also cover rods, custom geometry or GLB parts.
            // Limit the instance-matrix projection to the unit cube batch.
            let finish=material;
            if (geometry===cube && plainWood(material)) {
                finish=material.clone();
                finish.onBeforeCompile=woodBoxUV;
                w.finishSurface(finish);
            }
            const group = new T.InstancedMesh(geometry, finish, matrices.length);
            matrices.forEach((matrix, i) => group.setMatrixAt(i, matrix));
            group.receiveShadow = group.castShadow = true;
            w.scene.add(group);
        }
        batches.clear();
        // Scene builders have now installed their UV, weather and light hooks.
        // Compose these before compileAsync so we only compile one variant.
        for (const material of materials.values()) w.finishSurface(material);
    };
}

// A finite water or lacquer surface is projected from the virtual eye below it.
// The virtual frustum's near plane coincides with the physical surface.
export function reflections(w, renderer, camera) {
    const mirrors = [], reflected = new T.PerspectiveCamera();
    w.reflectionHeights = [];
    const eye = new T.Vector3(), aim = new T.Vector3(), origin = new T.Vector3();
    const plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4();
    const frustum = new T.Frustum(), vp = new T.Matrix4();
    const corners=Array.from({length:4},()=>new T.Vector4());
    const edge=new T.Vector4(), area=new T.Box2(), pixel=new T.Vector2();
    // Clip the rectangle against the virtual eye before dividing by w.
    // Only shade the part of the target that can be sampled on the physical mirror.
    function scissor(target,bounds,projection,water) {
        const {width,height}=target, {min,max}=bounds;
        const margin=water?.019:.003;
        function expand(p) {
            area.expandByPoint(pixel.set(.5+.5*p.x/p.w,.5+.5*p.y/p.w));
        }
        area.makeEmpty();
        for(let i=0;i<4;i++) {
            corners[i].set(i===1||i===2?max.x:min.x,min.y,i<2?min.z:max.z,1).applyMatrix4(projection);
        }
        for(let i=0;i<4;i++) {
            const a=corners[i], b=corners[(i+1)%4];
            if (a.w>.001) expand(a);
            if ((a.w>.001)!==(b.w>.001)) expand(edge.lerpVectors(a,b,(.001-a.w)/(b.w-a.w)));
        }
        if (area.isEmpty()) return false;
        const x=Math.max(0,Math.floor((area.min.x-margin)*width));
        const y=Math.max(0,Math.floor((area.min.y-margin)*height));
        const r=Math.min(width,Math.ceil((area.max.x+margin)*width));
        const t=Math.min(height,Math.ceil((area.max.y+margin)*height));
        if (x>=r || y>=t) return false;
        target.scissor.set(x,y,r-x,t-y);
        target.scissorTest=true;
        // Clip geometry to the same region as the pixels. The surface's
        // lookup matrix still addresses the original full-size texture.
        target.viewport.copy(target.scissor);
        const m=reflected.projectionMatrix.elements;
        const sx=width/(r-x), sy=height/(t-y);
        m[0]*=sx; m[5]*=sy;
        m[8]=m[8]*sx+(x+r-width)/(r-x);
        m[9]=m[9]*sy+(y+t-height)/(t-y);
        return true;
    }
    w.mirror = (geometry, x, y, z, water = false, occluded, profile) => {
        const target = new T.WebGLRenderTarget(1, 1, {
            type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
        });
        const projection = new T.Matrix4();
        const material = new T.ShaderMaterial({
            uniforms: {
                sunDir:w.sunDir, sunColor:w.sunColor, sunPower:w.sunPower,
                reflection: { value: target.texture }, projection: { value: projection },
                parallax: { value: new T.Vector4(0,0,0,0) },
                surface: { value: w.texture(water ? 'haze' : 'wood') }, time: w.clock
            },
            transparent: water, depthWrite: true, defines: water ? { POND: 1 } : {},
            vertexShader: `
                uniform mat4 projection;
                uniform vec4 parallax;
                varying vec4 mirrorCoord;
                varying vec3 worldPos;
                void main(){
                    vec4 p = modelMatrix * vec4(position, 1.);
                    worldPos = p.xyz;
                    mirrorCoord = projection * p;
                    #ifdef SHORE
                        // Match the old ray at the typical height of the
                        // reflected bank. The water itself is animated live.
                        mirrorCoord += parallax;
                    #elif !defined(POND)
                        // Reproject the previous view along today's reflected
                        // ray to the shoin windows, about 5.5 m from the desk.
                        mirrorCoord += parallax*(1.-mirrorCoord.w/5.5);
                    #endif
                    gl_Position = projectionMatrix * viewMatrix * p;
                }`,
            fragmentShader: `
                uniform sampler2D reflection, surface;
                uniform float time, sunPower;
                uniform vec3 sunDir, sunColor;
                ${waterSpecular}
                varying vec4 mirrorCoord;
                varying vec3 worldPos;
                void main(){
                    vec2 uv = mirrorCoord.xy / mirrorCoord.w * .5 + .5;
                    float grazing = pow(1.-abs(normalize(cameraPosition-worldPos).y), 5.);
                    vec2 p = worldPos.xz;
                    #ifdef POND
                        float a = texture2D(surface,p*.31+vec2(.012,.033)*time).r;
                        float b = texture2D(surface,p*.47+vec2(.015,-.018)*time).r;
                        vec2 slope=(vec2(a,b)-.5)*.11+.042*capillary(p);
                        uv+=clamp(slope*.235,-.017,.017);
                        vec3 light = texture2D(reflection, uv).rgb;
                        vec3 eye=normalize(cameraPosition-worldPos);
                        vec3 shimmer=glints(eye,slope);
                        grazing=schlick(eye,slope);
                        gl_FragColor = vec4(mix(vec3(.013,.042,.032),light,.32+.61*grazing)+shimmer, .72+.19*grazing);
                    #else
                        float grain = texture2D(surface,p*vec2(.72,.22)).g-.76;
                        uv += vec2(grain*.0009,grain*.0015);
                        vec3 light = texture2D(reflection,uv).rgb;
                        gl_FragColor = vec4(light*(.62+.28*grazing+grain*.14)+vec3(.003,.0012,.0009)*(1.+grain),1.);
                    #endif
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`
        });
        if (profile) {
            // Reflect linear radiance. The shared film pass applies exposure once.
            material.transparent = false;
            Object.assign(material.uniforms, w.sky);
            material.fragmentShader = waterLight;
            if (profile==='sea') material.defines.TIDAL = 1;
            if (profile==='hyotan') material.defines.HYOTAN = 1;
        }
        const mesh = w.mesh(geometry, material, false, false);
        // Opaque reflectors occlude the landscape behind them.
        if (!material.transparent) mesh.renderOrder=-1;
        mesh.position.set(x,y,z);
        mesh.userData.surface = profile || (water ? 'pond' : 'lacquer');
        const bounds = new T.Box3().setFromObject(mesh);
        w.reflectionHeights.push(y);
        const cache={eye:new T.Vector3(), rotation:new T.Quaternion(), time:-1};
        mirrors.push({ mesh, target, projection, water, bounds, occluded, cache });
        return mesh;
    };
    return {
        draw(lightChanged) {
            if (!mirrors.length) return;
            camera.updateMatrixWorld();
            frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
            for (const { mesh } of mirrors) mesh.visible = false;
            for (const { mesh, target, projection, water, bounds, occluded, cache } of mirrors) {
                mesh.updateWorldMatrix(true, false);
                mesh.getWorldPosition(origin);
                const h = origin.y;
                if (camera.position.y < h+.005 || !frustum.intersectsBox(bounds)) continue;
                if ((!water && camera.position.y > h+3.09) || occluded?.(camera.position,bounds)) continue;
                // The grain in lacquer already spreads the reflected sample
                // over neighbouring texels. Size only this secondary pass.
                const width = Math.max(1,Math.floor(Math.min(mesh.userData.surface==='hyotan' ? 1536 : mesh.userData.surface==='sea'
                    ? 1280 : mesh.userData.surface==='hozu' ? 768 : water ? 1024 : 1280, renderer.domElement.width,
                    Math.sqrt(camera.aspect*(w.ultra ? 1536*864 : 768*432)))));
                const height=Math.max(1, Math.round(width / camera.aspect));
                eye.copy(camera.position);
                eye.y = 2*h - eye.y;
                if (water) {
                    // Small moves leave the previous reflection inside the
                    // ripple footprint. Reproject the scene but still draw
                    // water, wakes, fish and glints at display rate. From
                    // above, the reflected shore is many metres away.
                    const kind=mesh.userData.surface;
                    const bank=kind==='lake'||kind==='funakawa';
                    const altitude=h-eye.y;
                    const overhead=(kind==='pond'||kind==='hozu'||kind==='sea'||bank) && altitude>10;
                    // Approximate the dominant reflected plane by the
                    // opposite crowns. Motion parallel to the bank is then
                    // exact on that plane, even during a steady pan.
                    const slack=bank ? .035+altitude*.013 : Math.max(.016,altitude*(overhead?.006:.002));
                    // From above the garden only tiny patches of pond show
                    // through the trees. Reuse their background longer when
                    // the camera is stationary. Ripples still run every frame.
                    const movement=eye.distanceToSquared(cache.eye);
                    // The distant pagoda is static. Only wind in reflected leaves
                    // needs refreshing between camera/light changes. Water ripples
                    // and the direct view still animate every frame.
                    const stillPond=kind==='hyotan' && movement<1e-8 &&
                        camera.quaternion.angleTo(cache.rotation)<1e-5 && camera.fov===cache.fov;
                    const reuse=stillPond ? .082 : bank ? .052 : overhead ? (kind==='pond' && movement<1e-6 ? .22 : .074)
                        : kind==='hozu' ? .052 : .035;
                    // The torii and the distant shore have very different parallax.
                    // Reusing one projection during a dolly makes the pillars skip.
                    const movingTide=mesh.material.defines.SHELTERED_TIDE && movement>1e-8;
                    if (!movingTide && !lightChanged && target.width===width && target.height===height &&
                        w.clock.value-cache.time<reuse && movement<slack*slack &&
                        camera.quaternion.angleTo(cache.rotation)<(bank?.012:overhead?.006:.003) &&
                        Math.abs(camera.fov-cache.fov)<(bank?.25:.09) && camera.aspect===cache.aspect) {
                        if (bank) {
                            const k=6/(6+altitude);
                            mesh.material.uniforms.parallax.value.set(cache.eye.x-eye.x,cache.eye.y-eye.y,
                                cache.eye.z-eye.z,0).multiplyScalar(k).applyMatrix4(projection);
                        } else if (!stillPond && !overhead && kind!=='hozu') cache.time=-1;
                        continue;
                    }
                    if(bank) mesh.material.uniforms.parallax.value.set(0,0,0,0);
                } else {
                    const shift=mesh.material.uniforms.parallax.value;
                    // Reuse at most one frame of lacquer on a very slow dolly.
                    // The old projection handles rotation. Correct translation
                    // relative to the window plane in homogeneous coordinates.
                    if (!lightChanged && target.width===width && target.height===height &&
                        w.clock.value-cache.time<.035 && eye.distanceToSquared(cache.eye)<.0001 &&
                        camera.quaternion.angleTo(cache.rotation)<.002 &&
                        Math.abs(camera.fov-cache.fov)<.08 && camera.aspect===cache.aspect) {
                        shift.set(cache.eye.x-eye.x,cache.eye.y-eye.y,cache.eye.z-eye.z,0).applyMatrix4(projection);
                        cache.time=-1;
                        continue;
                    }
                    shift.set(0,0,0,0);
                }
                target.setSize(width,height);
                camera.getWorldDirection(aim);
                aim.y *= -1;
                reflected.position.copy(eye);
                reflected.up.set(0,-1,0);
                reflected.lookAt(aim.add(eye));
                reflected.updateMatrixWorld();
                const proj = reflected.projectionMatrix.copy(camera.projectionMatrix);
                plane.set(up, -h-.002).applyMatrix4(reflected.matrixWorldInverse);
                clip.set(...plane.normal.toArray(), plane.constant);
                const m = proj.elements;
                q.set((Math.sign(clip.x)+m[8])/m[0], (Math.sign(clip.y)+m[9])/m[5], -1, (1+m[10])/m[14]);
                clip.multiplyScalar(2/clip.dot(q));
                m[2]=clip.x; m[6]=clip.y; m[10]=clip.z+1; m[14]=clip.w;
                projection.multiplyMatrices(proj,reflected.matrixWorldInverse);
                if (!scissor(target,bounds,projection,water)) continue;
                reflected.projectionMatrixInverse.copy(proj).invert();
                renderer.setRenderTarget(target);
                renderer.render(w.scene,reflected);
                cache.time=w.clock.value;
                cache.eye.copy(eye);
                cache.rotation.copy(camera.quaternion);
                cache.fov=camera.fov;
                cache.aspect=camera.aspect;
                mesh.userData.passes = (mesh.userData.passes || 0) + 1;
            }
            renderer.setRenderTarget(null);
            for (const { mesh } of mirrors) mesh.visible = true;
        },
        dispose() { for (const { target } of mirrors) target.dispose(); }
    };
}

// Broaden the reflected solar disk when a pixel spans many different
// wave normals. Keep the integrated energy bounded at a grazing angle.
const waterSpecular=`
    vec2 capillary(vec2 p){
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        vec2 q=mat2(.83,.558,-.558,.83)*p;
        vec2 fine=texture2D(surface,q*vec2(.74,1.36)+vec2(.043,-.068)*time).rg-.5;
        fine+=.46*(texture2D(surface,q.yx*2.17+vec2(-.083,.055)*time).gr-.5);
        return fine*(1.-smoothstep(.008,.095,footprint));
    }
    float schlick(vec3 eye,vec2 slope){
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        return .02+.98*pow(1.-clamp(dot(n,eye),0.,1.),5.);
    }
    vec3 glints(vec3 eye,vec2 slope){
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 ray=reflect(-eye,n);
        float sun=clamp(dot(ray,sunDir),0.,1.);
        vec3 dx=dFdx(ray),dy=dFdy(ray);
        float gloss=1./(.00043+.24*(dot(dx,dx)+dot(dy,dy)));
        float fresnel=.19+.81*schlick(eye,slope);
        float sparkle=.28*pow(sun,86.)+.0038*gloss*pow(sun,max(gloss,42.));
        sparkle+=.0012*gloss*pow(sun,2.*gloss);
        return sunColor*sunPower*fresnel*sparkle;
    }`;

// Sample a continuous wind field in world space. Perturb only the reflected
// ray, keeping the shoreline and the feet of columns on the exact water plane.
const waterLight = `
    uniform sampler2D reflection, surface;
    uniform float time,sunPower;
    uniform vec3 sunDir, sunColor, zenith, horizon;
    ${waterSpecular}
    #ifdef SHELTERED_TIDE
        uniform vec4 tideLens;
        uniform mat4 projection;
    #endif
    varying vec4 mirrorCoord;
    varying vec3 worldPos;
    void main() {
        #ifdef SHELTERED_TIDE
            // Reconstruct the y=0 intersection from the pixel's ray. Interpolating
            // a reflection across two clipped 5.5 km triangles loses precision
            // when the eye is only a metre above the tide.
            vec2 film = (gl_FragCoord.xy*tideLens.xy-1.)*tideLens.zw;
            vec3 eye = normalize(vec3(-film,1.)*mat3(viewMatrix));
            float range = cameraPosition.y/max(eye.y,1e-6);
            vec2 p = cameraPosition.xz-eye.xz*range;
            vec4 mirror = projection*vec4(p.x,0.,p.y,1.);
            vec2 st = mirror.xy/mirror.w*.5+.5;
        #else
            vec3 eye = cameraPosition-worldPos;
            float range = length(eye);
            eye /= range;
            vec2 st = mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 p = worldPos.xz;
        #endif
        vec2 flow = vec2(.009,-.021)*time;
        vec2 wind = vec2(texture2D(surface,.0031*p+flow*.071).r,
                         texture2D(surface,.0046*p.yx-flow*.053).r)-.5;
        vec2 eddy = vec2(texture2D(surface,.018*p+wind*.31+flow*.11).r,
                         texture2D(surface,.031*p.yx-wind*.38-flow*.17).r)-.5;
        vec2 a = (p+.48*eddy+wind*2.4)*vec2(.115,.32);
        vec2 b = mat2(.91,.415,-.415,.91)*a-.36*wind;
        #ifdef SHELTERED_TIDE
            // At grazing incidence a pixel spans many capillary waves. Filter
            // their slopes before the nonlinear reflection and specular terms.
            float footprint = max(length(dFdx(p)),length(dFdy(p)));
            float detail = smoothstep(.025,.22,eye.y)*(1.-smoothstep(.018,.18,footprint));
            float l = (texture2D(surface,a+flow,1.15).r-.5)*detail;
            float r = (texture2D(surface,b*1.61-flow*1.13,1.35).r-.5)*detail;
            // Long swells still move under the gate when the fine waves vanish.
            float chop = texture2D(surface,a*.14-flow*.19+eddy*.045,.85).r-.5;
            chop *= 1.-smoothstep(.12,.8,footprint);
        #else
            float l = texture2D(surface,a+flow,-.82).r-.5;
            float r = texture2D(surface,b*1.61-flow*1.13,-.63).r-.5;
            float chop = texture2D(surface,a*.32-flow*.37+eddy*.12,-.74).r-.5;
        #endif
        vec2 slope = vec2(.42*r-.29*l,l+.44*r+.54*chop);
        slope+=.24*capillary(p);
        float grazing=schlick(eye,slope*.12);
        vec2 rim = min(st,1.-st);
        float edge = smoothstep(.0,.028,min(rim.x,rim.y));
        #ifdef TIDAL
            float offshore = smoothstep(78.,259.,range);
            float scale = (1.-.97*offshore)*(1.-.66*smoothstep(8.,54.,cameraPosition.y));
            #ifdef SHELTERED_TIDE
                scale *= .34+.31*detail;
            #endif
            vec3 n = normalize(vec3(.16*slope.x,1.,.145*slope.y)*vec3(scale,1.,scale));
            vec2 perturb = (mat3(viewMatrix)*(reflect(-eye,n)-vec3(-eye.x,eye.y,-eye.z))).xy;
            vec2 uv = st + edge*clamp(perturb*.49,vec2(-.018),vec2(.018));
            // At the far shore a texel on the virtual near plane can also
            // sample sky below the island. Bias the footprint into land.
            uv.y -= offshore*edge*1.6/float(textureSize(reflection,0).y);
            vec3 light = texture2D(reflection,uv).rgb;
            vec3 basin = vec3(.012,.053,.063)+.071*zenith+.051*horizon;
            float warm = smoothstep(.18,.67,1.-sunColor.b);
            vec3 water = mix(basin,light,.29+.59*grazing);
            // A broad path of scattered copper light survives in the troughs
            // even where the distant islands occlude the solar disk.
            float gleam = pow(max(0.,dot(eye.xz,-sunDir.xz)),4.);
            water += vec3(.157,.055,.033)*warm*gleam*(.48+.52*grazing)*(.9+l+2.*r);
            water += glints(eye,n.xz/n.y);
            water *= clamp(1.+(.19*eddy.y+.77*chop+1.03*l-.67*r)*scale+.14*wind.x,.56,1.55);
            water = mix(water,basin,.26*offshore);
            water = mix(water,horizon,smoothstep(1050.,2380.,range));
        #elif defined(HYOTAN)
            // The sheltered garden pool only has a capillary shimmer. Bound
            // the displacement in texels so even the kōrin rings stay intact.
            vec2 texel=1./vec2(textureSize(reflection,0));
            vec2 uv=st+edge*texel*clamp(slope*vec2(1.2,2.7)+eddy*.61,-.81,.81);
            vec3 light=texture2D(reflection,uv).rgb;
            vec3 water=mix(vec3(.001,.003,.005),light,.38+.31*grazing);
            water*=1.+.046*chop+.058*l;
            water+=glints(eye,slope*.055);
        #else
            vec2 uv = st+edge*(slope*vec2(.004,.006)+eddy*.0013);
            vec3 light = texture2D(reflection,uv).rgb;
            vec3 water = mix(vec3(.004,.014,.009),light,.36+.4*grazing);
            water *= 1.+.095*chop+.13*l;
            water+=glints(eye,slope*vec2(.13,.17))*(1.-smoothstep(75.,210.,range));
        #endif
        #ifndef TIDAL
            water=mix(water,light,.16*grazing);
        #endif
        gl_FragColor=vec4(water,1.);
    }`;
