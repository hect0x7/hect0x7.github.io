import * as T from 'three';

const { sin, cos, abs, PI, atan2 } = Math;

// Sections of the flared hull. The waterline cuts the planking above the keel.
function yakatabune(w) {
    const hull=new T.Group(), timbers=w.mat('wood',0xa3643f,1.2,4.6);
    const flat=new T.MeshStandardMaterial({map:w.texture('wood',1.3,.87,true),roughness:.78});
    const pieces=[],pivot=new T.Object3D();
    function spar(color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) {
        pivot.position.set(x,y,z);
        pivot.rotation.set(rx,ry,rz,'YXZ');
        pivot.scale.set(sx,sy,sz);
        pivot.updateMatrix();
        pieces.push([pivot.matrix.clone(),new T.Color(color)]);
    }
    const oak=0x642f18, pine=0xd28647, dark=0x352c22, lacquer=0xbe3822;
    const stations=[[-4.62,.09,1.04],[-3.9,.63,.76],[-3.1,.99,.64],
        [-2.3,1.11,.58],[1.7,1.11,.58],[3.26,.98,.66],[4.4,.71,.83]];
    const vertices=[],uv=[],colors=[],indices=[];
    function rib(x,y,z,u,v,tint) {
        vertices.push(x,y,z);
        uv.push(u,v);
        colors.push(tint,tint,tint);
    }
    for(let i=0;i<stations.length;i++) {
        const [z,b,h]=stations[i];
        const section=[[-b+.074,h],[-b,h],[-.91*b,.17],[-.65*b,-.35],[.65*b,-.35],
            [.91*b,.17],[b,h],[b-.074,h],[.85*b,.04],[-.85*b,.04]];
        for(let j=0;j<section.length;j++) {
            const [x,y]=section[j],k=i*10+j;
            rib(x,y,z,j*.34,z*.264,[1,1,.75,.29,.29,.75,1,1,.53,.53][j]);
            if(i) {
                const n=i*10+(j+1)%10;
                indices.push(k-10,n-10,k,n-10,n,k);
            }
        }
        if(i===0) continue;
        const [q,a,g]=stations[i-1],len=Math.hypot(z-q,b-a,h-g);
        for(const s of [-1,1]) for(const [dy,c] of [[0,pine],[-.1,dark],[-.23,lacquer]])
            spar(c,s*(a+b)*.5,(h+g)*.5+dy,(q+z)*.5,.099,.078,len+.049,
                atan2(g-h,z-q),s*atan2(b-a,z-q));
    }
    const geo=new T.BufferGeometry();
    for(const [key,a,size] of [['position',vertices,3],['uv',uv,2],['color',colors,3]])
        geo.setAttribute(key,new T.Float32BufferAttribute(a,size));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    timbers.side=T.DoubleSide;
    timbers.vertexColors=true;
    hull.add(new T.Mesh(geo,timbers));
    spar(oak,0,.28,4.39,1.45,1.09,.11);
    spar(oak,0,.36,-4.57,.22,1.34,.14);
    for(let i=0;i<29;i++) {
        const z=(i-14)*.263;
        spar(pine,0,.13,z,1.74-.48*Math.max(0,abs(z)-2.58),.12,.258);
    }
    for(const s of [-1,1]) {
        for(const z of [-2.55,-.85,.85,2.55]) spar(oak,.73*s,.245,z,.23,.11,.14);
        spar(oak,.73*s,.36,0,.37,.12,5.82);
        spar(lacquer,.739*s,.433,0,.345,.06,5.59);
        for(let i=-2;i<=2;i++) {
            spar(oak,.978*s,1.28,i*1.37,.065,1.67,.083);
            spar(dark,.975*s,.678,i*1.37,.075,.153,.093);
            if(s>0) spar(pine,0,2.105,i*1.37,2.49,.079,.078);
        }
        for(let i=-6;i<=6;i++) spar(0x6b6252,.618*s,2.267,i*.483,1.29,.096,.481,0,0,-s*.198);
        spar(dark,1.245*s,2.115,0,.085,.122,6.39);
        spar(lacquer,1.16*s,2.008,0,.069,.16,6.17);
        for(let i=-15;i<=15;i+=2) spar(0xf5e2b5,1.199*s,2,i*.19,.017,.128,.103);
    }
    spar(dark,0,2.396,0,.117,.077,6.38);
    for(const z of [-3.116,3.116]) for(const s of [-1,1]) {
        spar(dark,.618*s,2.267,z,1.29,.14,.091,0,0,-s*.198);
        spar(pine,.782*s,1.86,Math.sign(z)*2.74,.078,.59,.094,0,0,s*.76);
    }
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),flat,pieces.length);
    pieces.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    hull.add(mesh);
    return hull;
}

export function river(w,course) {
    const launch=yakatabune(w), tied=launch.clone();
    launch.name='riverboat';
    tied.name='moored';
    tied.position.set(38.12,0,0);
    w.scene.add(launch,tied);
    w.block(38.12,0,2.68,9.4,-.37,2.49);
    const rope=w.mat('wood',0xbb9865);
    for(const s of [-1,1]) {
        // Keep the line above the moving gunwale. Only the cleat sits
        // in the rail, not the rope running in from the pier.
        const cleat=s>0?37.24:37.35;
        w.beam(rope,[36.31,1.365,4.76*s],[36.65,.967,3.89*s],.026);
        w.beam(rope,[36.65,.967,3.89*s],[cleat,.88,3.51*s],.027);
        w.box(rope,cleat,.79,3.51*s,.093,.26,.127);
    }
    const plane=new T.PlaneGeometry(390,2300).rotateX(-PI/2);
    const surface=w.mirror(plane,0,0,0,true);
    surface.userData.surface='hozu';
    const mat=surface.material, wake=new T.Vector4();
    mat.transparent=false;
    Object.assign(mat.uniforms,{sunDir:w.sunDir,sunColor:w.sunColor,
        haze:w.sky.horizon,wake:{value:wake},speed:{value:1}});
    mat.fragmentShader=`
        uniform sampler2D reflection,surface;
        uniform vec3 sunDir,sunColor,haze;
        uniform vec4 wake;
        uniform float time,speed;
        varying vec4 mirrorCoord;
        varying vec3 worldPos;
        void main(){
            vec2 p=worldPos.xz;
            vec3 V=cameraPosition-worldPos;
            float d=length(V);
            V/=d;
            vec2 tide=p*.006+vec2(.001,-.002)*time;
            vec2 curl=vec2(texture2D(surface,tide).r,texture2D(surface,tide.yx+.317).r)-.5;
            vec2 field=p+curl*.72;
            float a=texture2D(surface,field*vec2(.17,.31)-vec2(.008,.044)*time,-.8).r-.5;
            float b=texture2D(surface,mat2(.83,.56,-.56,.83)*field*.22+vec2(.014,.076)*time,-.7).r-.5;
            float c=texture2D(surface,field*vec2(.038,.062)+vec2(.004,.01)*time,-.7).r-.5;
            // A moving pair of diverging waves follows the launch. Filter
            // capillary glints with the same derivatives as the reflected sky.
            vec2 rel=p-wake.xy;
            float aft=dot(rel,wake.zw)+3.8;
            float side=abs(dot(rel,vec2(-wake.w,wake.z)));
            float keel=side-(.68+.146*aft);
            float pulse=speed*exp(-abs(keel)*1.94)*smoothstep(0.,2.,aft)*(1.-smoothstep(6.,29.,aft));
            float crest=pulse*sin(keel*8.6-.51*time);
            vec3 N=normalize(vec3((a-b)*.073+.026*curl.x,1.,.13*a+.09*b+.044*c+.053*crest));
            vec2 uv=mirrorCoord.xy/mirrorCoord.w*.5+.5;
            vec2 bend=(mat3(viewMatrix)*(reflect(-V,N)-vec3(-V.x,V.y,-V.z))).xy;
            vec3 reflected=texture2D(reflection,clamp(uv+bend*.154,.001,.999)).rgb;
            float grazing=pow(1.-clamp(dot(N,V),0.,1.),3.);
            float sun=max(0.,dot(reflect(-V,N),sunDir));
            reflected/=(1.+.62*max(max(reflected.r,reflected.g),reflected.b));
            vec3 body=vec3(.013,.144,.088)*(.89+.36*curl.x+.23*c);
            float shade=.84+.16*smoothstep(-.27,.56,sunDir.y);
            body*=shade*mix(vec3(1.),sunColor,.29);
            vec3 water=mix(body,reflected*vec3(.71,.83,.79),.18+.58*grazing);
            water+=sunColor*(.08*pow(sun,49.)+2.1*pow(sun,1300.));
            water+=vec3(.22,.29,.25)*pulse*(.35+.52*a+.39*crest);
            water*=clamp(1.+.47*a+.59*b+.28*c+.25*crest,.56,1.55);
            water=mix(water,haze,1.-exp(-.0000031*d*d));
            gl_FragColor=vec4(water,1.);
        }`;
    const probe=new T.Vector3();
    function update(t,camera) {
        // The track spreads into two turning loops at the wide pools. Its
        // tangent remains defined as the along-stream velocity crosses zero.
        const phase=.0063*t-.009, s=sin(phase), c=cos(phase);
        const z=-114-126*s, x=course(z)+4.8*c*s**8;
        const dz=-126*c, dx=(course(z+3)-course(z-3))*dz/6+4.8*s**7*(8*c*c-s*s);
        const heading=atan2(-dx,-dz);
        launch.position.set(x,.02*sin(t*1.84),z);
        launch.rotation.set(.006*sin(t*1.23),heading,.012*sin(t*1.34),'YXZ');
        mat.uniforms.speed.value=T.MathUtils.smoothstep(abs(c),.065,.52);
        tied.position.y=.013*sin(t*1.82);
        tied.rotation.z=.009*sin(t*1.18);
        wake.set(launch.position.x,z,sin(heading),cos(heading));
        avoid(camera.position,true);
    }
    // A hovering visitor can be overtaken. Ease them out in the vessel's
    // local frame, including where it turns across the stream.
    function avoid(eye,resolve) {
        if(eye.y>=2.68 || !wake.z && !wake.w)return false;
        const u=eye.x-wake.x, v=eye.z-wake.y;
        const along=u*wake.z+v*wake.w, side=u*wake.w-v*wake.z;
        const reach=1.53*(1-T.MathUtils.smoothstep(abs(along),4.92,7.6));
        const overlap=reach-abs(side);
        if(overlap<1e-7)return false;
        if(!resolve)return true;
        if(2.68-eye.y<overlap) eye.y=2.68;
        else {
            const delta=(Math.sign(side)||1)*overlap;
            eye.x+=wake.w*delta;
            eye.z-=wake.z*delta;
        }
    }
    update.occupied=(x,y,z)=>avoid(probe.set(x,y,z),false);
    return update;
}
