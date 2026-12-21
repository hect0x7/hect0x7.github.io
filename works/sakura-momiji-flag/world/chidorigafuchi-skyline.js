import * as T from 'three';

// Measure each facade in its own bays. Projecting world XZ onto a grid
// would stretch the windows at the exposed corners of the angled offices.
const vertex = `
    attribute vec4 facade;
    varying vec4 design;
    varying vec3 site, face;
    varying vec2 grid;
    varying float flank, floors;
    void main() {
        mat4 m=modelMatrix*instanceMatrix;
        vec4 p=m*vec4(position,1.);
        site=p.xyz;
        face=normalize(mat3(m)*normal);
        flank=abs(normal.x);
        design=facade;
        float span=mix(length(m[0].xyz),length(m[2].xyz),flank);
        float pitch=max(facade.x,.8);
        vec2 cells=round(vec2(span/(pitch*(facade.z<-.5 ? .74 : .66)),length(m[1].xyz)/pitch));
        floors=cells.y;
        grid=uv*max(cells,vec2(1.));
        gl_Position=projectionMatrix*viewMatrix*p;
    }`;

const offices = `
    varying vec4 design;
    varying vec3 site, face;
    varying vec2 grid;
    varying float flank, floors;
    uniform vec3 horizon, zenith, sunColor, sunDir;
    uniform float nightMix, lampMix, duskMix;
    float hash(vec3 p) {
        p=fract(p*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yzx+19.19);
        return fract((p.x+p.y)*p.z);
    }
    void main() {
        float night=smoothstep(.2,1.,nightMix);
        float range=length(site-cameraPosition);
        float ribbon=step(.5,design.z);
        float concrete=step(1.5,design.z);
        float seed=design.w+17.*flank;
        vec2 bay=grid;
        if(design.z<-.5) bay.y+=.21;
        vec2 cell=floor(bay);
        vec2 f=fract(bay);
        vec2 aa=clamp(.53*fwidth(grid),.01,.46);
        if(design.z<-.5) aa=min(aa*2.15,vec2(.4));
        vec2 size=mix(vec2(.34,.29),vec2(.434,.24),ribbon);
        if(design.z<-.5) size=vec2(.312,.245);
        size.x-=.154*concrete;
        vec2 pane=1.-smoothstep(size-aa,size+aa,abs(f-.5));
        float mask=pane.x*pane.y*(1.-abs(face.y))*step(.01,design.x);
        // A whole office suite can be occupied, with blinds closed at
        // individual desks. Leave the stair core of the glass shaft dark.
        float room=hash(vec3(floor(cell.x*.44),cell.y,seed));
        float desk=hash(vec3(cell,seed+1.21));
        float chance=design.y;
        float lit=step(room,chance)*smoothstep(.06,.2,desk);
        float blind=mix(.46,1.,smoothstep(.27,.75,f.y));
        float jamb=1.-.61*(1.-smoothstep(.012,.102,abs(f.x-.5)))*ribbon;
        // Room lights still spill over partially closed blinds.
        float openShade=mix(.24,1.,step(.17,room));
        float shutter=mix(openShade,1.,smoothstep(.54,.69,f.y));
        if(design.z<-.5){
            // A dark mechanical crown over bands of open-plan offices.
            // The tall central building has a recessed lift core at the west end.
            float row=floors-cell.y;
            float floorLight=hash(vec3(row,design.w,3.7));
            float core=design.z== -1. ? 3.+2.*step(row,3.) : 0.;
            float strip=step(3.,row)*step(core*(1.-flank),cell.x);
            float suite=mix(room,floorLight,design.z== -3. ? .74:.18);
            lit=strip*step(suite,chance-.23*flank)*smoothstep(.04,.27,desk);
            if(design.z== -2.) lit=max(lit,strip*step(.82,desk)*.42);
            if(row==3. && design.z!= -2.) lit=strip*(1.-.97*flank);
            if(design.z== -1. && row<=6. && row>=5.) lit*=mix(.025,1.,step(13.,cell.x));
            // Strips of corridor lighting recede round the corner.
            if(flank>.5) lit=max(lit,strip*step(.7,floorLight)*.71);
            shutter=mix(.13,1.,smoothstep(.02,.32,room));
            blind=mix(.59,1.,smoothstep(.16,.76,f.y));
        }
        vec3 bulb=mix(vec3(3.08,1.34,.053),vec3(2.22,1.83,.81),
            hash(vec3(cell.y,seed,9.3))*.83+.11*desk);
        // Filter the last rows of windows into the distant city glow.
        float fade=smoothstep(.32,1.,max(fwidth(grid.x),fwidth(grid.y)));
        float blockLight=mix(lit*mask*blind*jamb*shutter,.042*chance*step(.01,design.x)*(1.-abs(face.y)),fade);
        vec3 glow=blockLight*bulb*(.47+.79*desk)*lampMix*(.083+.917*night);
        if(design.z<-.5){
            float key=design.z== -1. ? 1.28 : .66;
            glow*=vec3(1.04,.99,.75)*key*(1.-.81*flank);
        }

        float front=.53+.35*abs(face.z)+.24*flank;
        float rim=max(0.,dot(face,sunDir));
        vec3 wall=mix(vec3(.105,.136,.19),vec3(.41,.39,.365),ribbon);
        vec3 glass=mix(vec3(.045,.075,.126),zenith,.24)*(.81+.32*desk);
        vec3 day=mix(wall,glass,mask)*(.51*front+sunColor*(.16+rim));
        vec3 ray=reflect(normalize(site-cameraPosition),face);
        float glint=pow(max(0.,dot(ray,sunDir)),28.);
        day+=sunColor*glint*mask*(.27+.86*duskMix);
        vec3 cladding=mix(vec3(.008,.011,.017),vec3(.049,.041,.037),ribbon);
        vec3 dark=mix(cladding,vec3(.002,.004,.008)*(.64+desk),mask)*front;
        if(design.z<-.5){
            float frame=1.-smoothstep(.02,.19,min(f.x,1.-f.x));
            dark+=vec3(.012,.014,.026)*(.52+.29*desk+.44*frame)*(1.-.27*flank);
        }
        float reflectSky=smoothstep(.02,.21,ray.y);
        dark+=mask*reflectSky*vec3(.004,.006,.009);
        dark*=.74+.21*fract(seed)+.22*smoothstep(13.,43.,site.y);
        float haze=smoothstep(240.,1370.,range);
        vec3 veil=mix(horizon*vec3(.87,.91,.99),vec3(.024,.035,.073),night);
        vec3 district=mix(day,dark,night)+glow*(1.-.93*smoothstep(360.,995.,range));
        vec3 radiance=mix(district,veil,mix(.12,.021,night)+.83*haze);
        gl_FragColor=vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }`;

// A small additive lens around each roof light. Depth testing lets the
// roofline, foliage and mirror camera all occlude the beacons naturally.
function aviationLights(w,points,time) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{clockTime:time,lamps:w.lampMix},
        vertexShader:`
            uniform float clockTime;
            varying float pulse;
            void main() {
                vec4 p=modelViewMatrix*vec4(position,1.);
                gl_Position=projectionMatrix*p;
                gl_PointSize=clamp(1610.*projectionMatrix[1][1]/max(1.,-p.z),3.,22.);
                pulse=.55+.45*smoothstep(.12,.97,sin(clockTime*2.4+position.x*.19));
                if(position.z< -245.){
                    gl_PointSize*=.65;
                    pulse*=.14;
                }
            }`,
        fragmentShader:`
            uniform float lamps;
            varying float pulse;
            void main() {
                vec2 q=2.*gl_PointCoord-1.;
                float d=dot(q,q);
                vec3 lens=vec3(8.,.06,.02)*exp(-53.*d)+vec3(.47,.002,.001)*exp(-6.*d);
                gl_FragColor=vec4(lens,lamps*pulse);
            }`
    });
    const lights=new T.Points(geo,material);
    lights.name='Rooftop obstruction lights';
    w.scene.add(lights);
}

export function skyline(w) {
    const time={value:0}, sectors=new Map(), beacons=[];
    const pose=new T.Object3D();
    // Keep the skyline seed independent of the plantings at the waterline.
    let seed=2751;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function box(x,y,z,width,height,depth,yaw,pitch=0,occupancy=0,style=1) {
        // Frustum-cull districts in both the real and reflected views.
        const key=Math.floor(Math.atan2(x,z)*4/Math.PI)+(x*x+z*z>720*720 ? 8:0);
        if(!sectors.has(key)) sectors.set(key,{matrices:[],layouts:[]});
        const {matrices,layouts}=sectors.get(key);
        pose.position.set(x,y,z);
        pose.rotation.y=yaw;
        pose.scale.set(width,height,depth);
        pose.updateMatrix();
        matrices.push(pose.matrix.clone());
        layouts.push(pitch,occupancy,style,random()*53);
    }
    function office(x,z,h,width,depth,yaw,floors,occupancy,style,shaft=false) {
        const s=Math.sin(yaw),c=Math.cos(yaw);
        box(x,(h-1)*.5,z,width,h+1,depth,yaw,(h+1)/floors,occupancy,style);
        box(x,h+.12,z,width+.19,.24,depth+.19,yaw,0,0,0);
        box(x,h+.33,z,width*.68,.28,depth*.55,yaw,0,0,0);
        // Set-back roof plant stays low in the silhouette.
        box(x,h+.47,z,width*.4,.56,depth*.32,yaw,0,0,0);
        if(shaft) box(x-width*.18,h+.64,z,width*.14,.94,depth*.21,yaw,0,0,0);
        for(const side of [-1,1]){
            const u=side*(width*.5-.36),v=depth*.5-.36;
            const px=x+c*u+s*v,pz=z-s*u+c*v;
            box(px,h+.56,pz,.19,.49,.19,yaw,0,0,0);
            beacons.push(px,h+.86,pz);
        }
    }

    // Kudanshita. Each footprint fits the three visible roof corners in
    // the 32° moat view, including the recession of the east-facing wall.
    office(-65.79,-331,51.92,21.49,11.04,-.274,33,.68,-3);
    office(-25.77,-319,40.98,10.97,10.44,-.266,28,.44,-2,true);
    office(9.67,-309,52.02,22.19,11.61,-.432,35,.81,-1,true);
    office(36.30,-347,46.25,13.39,19.48,-.381,33,.64,-2);
    office(51.92,-312,37.97,14.76,13.13,-.449,28,.59,-3,true);
    office(87.43,-399,41.28,16.02,20.71,-.445,26,.67,-2);
    office(96.98,-370,33.8,7.22,20.6,-.403,22,.39,-2);
    office(98.95,-308,43.85,25.42,20.41,-.837,30,.52,-3,true);

    // Smaller roof terraces stretch out past the park in every direction.
    // Reserve the foreground parcels occupied by the authored offices.
    for(let side=0;side<4;side++){
        const angle=side*Math.PI*.5,c=Math.cos(angle),s=Math.sin(angle);
        for(let d=269;d<1350;){
            const pitch=d<438 ? 20 : d<760 ? 29 : 41;
            const turn=angle+random()*.26-.13;
            for(let u=-d+pitch*.5;u<d;u+=pitch){
                const v=d+pitch*.19*random();
                const x=c*u+s*v,z=s*u-c*v;
                if(!side && v<417 && u>-100 && u<149)continue;
                const belt=Math.sin(.025*x-.017*z)+Math.cos(.036*x+.021*z);
                const tall=random()<.06 && d>356;
                let h=9+random()*(17+5*belt)+.012*(d-255);
                if(tall) h+=22+random()*39;
                if(!side && Math.abs(u)<v*.6) h=Math.min(h,v*.083);
                if(side===2 && Math.abs(x+.14*z)<.24*z) h=Math.min(h,z*.061);
                const width=pitch*(.51+.33*random()),depth=pitch*(.53+.29*random());
                const style=Math.floor(random()*3);
                box(x,(h-1)*.5,z,width,h+1,depth,turn,2+random()*.84,.085+random()*.14,style);
                if(d<670 || tall)box(x,h+1.4,z,width*.56,2.8,depth*.51,turn,0,0,0);
                if(tall && h>52 && d<840 && random()<.42)beacons.push(x,h+3.21,z);
            }
            d+=pitch;
        }
    }
    // A continuous street-level datum under the outer districts.
    box(0,-1.5,0,2780,1,2780,0,0,0,0);
    const mat=new T.ShaderMaterial({uniforms:w.sky,vertexShader:vertex,fragmentShader:offices});
    for(const {matrices,layouts} of sectors.values()) {
        const geo=w.trackGeometry(new T.BoxGeometry());
        geo.setAttribute('facade',new T.InstancedBufferAttribute(new Float32Array(layouts),4));
        const mesh=new T.InstancedMesh(geo,mat,matrices.length);
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
        mesh.name='Chiyoda offices';
        w.scene.add(mesh);
    }
    aviationLights(w,beacons,time);
    return t=>{ time.value=t; };
}

