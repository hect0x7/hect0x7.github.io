import * as T from 'three';

// Keep survey heights in metres. The miniature is scaled as a whole so
// the two observatories and the striped broadcast mast stay in proportion.
const tower={x:-53,z:300,height:68};
const red   =[.83,.048,.009, 3.85,.263,.014];
const ivory =[1.42,1.36,1.27, 3.54,1.44,.39];
const shaft =[.37,.028,.012, .81,.049,.004];
const brass =[.82,.63,.41, 4.9,2.28,.65];
const glass =[.087,.114,.17, .072,.032,.013];
const lamp  =[.99,.76,.48, 7.3,3.5,1.26];
const alarm =[.98,.09,.04, 13,.052,.008,-1];
const office=[.14,.185,.256, .007,.011,.024,1];
const plant =[.124,.144,.17, .005,.009,.018];

export function minato(w) {
    const pose=new T.Object3D(), up=new T.Vector3(0,1,0), axis=new T.Vector3();
    const matrices=[],paint=[],lights=[];
    function part(x,y,z,sx,sy,sz,finish,dir=up) {
        pose.position.set(x,y,z);
        pose.scale.set(sx,sy,sz);
        pose.quaternion.setFromUnitVectors(up,dir);
        pose.updateMatrix();
        matrices.push(pose.matrix.clone());
        paint.push(...finish.slice(0,3));
        lights.push(finish[3],finish[4],finish[5],finish[6]??0);
    }
    function beam(a,b,width,finish) {
        const [x,y,z]=a,[u,v,r]=b;
        axis.set(u-x,v-y,r-z);
        const length=axis.length();
        part((x+u)*.5,(y+v)*.5,(z+r)*.5,width,length,width,finish,axis.normalize());
    }
    const pulse={value:1};
    const material=new T.ShaderMaterial({
        uniforms:{...w.sky,pulse},
        vertexShader:`
            attribute vec3 enamel;
            attribute vec4 illumination;
            varying vec3 day, face, bays;
            varying vec4 light;
            void main(){
                mat4 m=modelMatrix*instanceMatrix;
                face=normalize(mat3(m)*normal);
                day=enamel;
                light=illumination;
                float span=length(abs(normal.x)>.5 ? m[2].xyz : m[0].xyz);
                vec2 size=vec2(span*.68,length(m[1].xyz)*.48);
                bays=vec3(uv*round(size),m[3].x+abs(normal.x));
                gl_Position=projectionMatrix*viewMatrix*m*vec4(position,1.);
            }`,
        fragmentShader:`
            uniform float nightMix, lampMix, duskMix, pulse;
            uniform vec3 horizon, sunColor, sunDir;
            varying vec3 day, face, bays;
            varying vec4 light;
            void main(){
                float night=smoothstep(.2,1.,nightMix);
                vec3 key=sunColor*max(0.,dot(face,sunDir));
                vec3 daylight=day*(.76+.61*key);
                vec3 lit=light.rgb*(.73+.27*abs(face.z));
                if(light.w>0.){
                    // Window groups wrapping around the corner of each office.
                    vec3 h=fract(vec3(floor(bays.xy),bays.z)*vec3(.103,.137,.126));
                    h+=dot(h,h.yzx+19.19);
                    float room=fract((h.x+h.y)*h.z);
                    vec2 pane=1.-smoothstep(vec2(.19,.16),vec2(.41,.34),abs(fract(bays.xy)-.5));
                    float window=pane.x*pane.y*(1.-abs(face.y));
                    daylight*=1.-.35*window;
                    lit+=window*step(.83,room)*mix(vec3(.43,.26,.12),vec3(.23,.33,.46),h.x-floor(h.x));
                }else{
                    if(light.w<0.) lit*=pulse;
                    daylight+=.073*duskMix*lampMix*lit;
                }
                daylight=mix(daylight,horizon,light.w>0. ? .26 : .092);
                gl_FragColor=vec4(mix(daylight,lit,night),1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    function batch(name,x,z,scale,yaw) {
        const geo=w.trackGeometry(new T.BoxGeometry());
        geo.setAttribute('enamel',new T.InstancedBufferAttribute(new Float32Array(paint),3));
        geo.setAttribute('illumination',new T.InstancedBufferAttribute(new Float32Array(lights),4));
        const mesh=new T.InstancedMesh(geo,material,matrices.length);
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
        mesh.position.set(x,0,z);
        mesh.rotation.y=yaw;
        mesh.scale.setScalar(scale);
        mesh.name=name;
        w.scene.add(mesh);
        matrices.length=paint.length=lights.length=0;
    }

    // Each flared leg has its own open web. Leave the ground arch clear,
    // then tie the four legs together above the arch with lighter bracing.
    const levels=[[0,43],[19,34],[38,27],[57,22],[75,19],[92,17],[109,15],
        [126,13.5],[143,12],[153,11.5],[163,10.8],[174,10],[185,9.3],
        [196,8.6],[207,7.8],[218,7.2],[230,6.5],[245,5.8]];
    for(let i=1;i<levels.length;i++){
        const [y,a]=levels[i-1],[h,b]=levels[i];
        const finish=(y>=174 && y<196) || y>=218 ? ivory:red;
        const width=y>=143 ? .97:1.54;
        for(const s of [-1,1]) for(const swap of [false,true]){
            const point=(r,v,k)=>swap ? [s*r,v,r*k]:[r*k,v,s*r];
            const bottom=k=>point(a,y,k), top=k=>point(b,h,k);
            if(!swap){
                beam(bottom(1),top(1),width,finish);
                beam(bottom(-1),top(-1),width,finish);
            }
            for(const end of [-1,1]){
                const j=end*(y<75 ? .64:.55);
                beam(bottom(j),top(j),width*.68,finish);
                beam(bottom(j),top(end),width*.45,finish);
                beam(bottom(end),top(j),width*.45,finish);
                beam(top(end),top(j),width*.71,finish);
            }
            if(h>=75) beam(top(-.64),top(.64),width*.71,finish);
            if(y>=75) for(const end of [-1,1]) beam(bottom(-.55*end),top(.55*end),.62,finish);
        }
    }
    part(0,72,0,5,144,5,shaft);
    part(0,197,0,2.6,94,2.6,shaft);
    function deck(y,width,height,count) {
        const d=width*.5;
        part(0,y,0,width,height,width,glass);
        for(const s of [-1,1]){
            part(0,y+s*height*.48,0,width+1.6,1.34,width+1.6,brass);
            part(0,y+s*height*.32,0,width+.52,.46,width+.52,lamp);
            for(let i=0;i<=count;i++){
                const x=(i/count-.5)*width;
                part(x,y,d*s,.61,height,.64,ivory);
                part(d*s,y,x,.64,height,.61,ivory);
            }
            for(const j of [-1,1]) part(s*d,y+height*.5+1,j*d,1.4,1.8,1.4,alarm);
        }
        part(0,y,0,width+1,.85,width+1,brass);
    }
    deck(148,35,10,15);
    deck(250,16,9,9);
    for(let i=0;i<7;i++){
        const y=254+i*11.2,d=6.6-i*.86;
        part(0,y+5.6,0,d,11.3,d,i%2 ? ivory:red);
        if(i<4)part(0,y+1,0,d+2.2,.81,d+2.2,brass);
    }
    part(0,332.2,0,1.6,1.6,1.6,alarm);
    batch('Tokyo Tower',tower.x,tower.z,tower.height/333,.092);

    // An irregular line of nearer roofs breaks the lower edge of the
    // distant business district, leaving open sky around the main deck.
    for(const [x,z,h,d] of [[-85,252,33,16],[-66,257,27,14],[-24,252,33,12],
        [0,257,25,15],[29,251,32,19],[52,257,27,14]]){
        part(x,h*.5,z,d,h,d*.84,office);
        part(x,h+.13,z,d+.3,.28,d*.84+.3,plant);
        part(x+d*.09,h+.91,z,d*.61,1.56,d*.52,plant);
        part(x-d*.13,h+2,z,.1,3.4,.1,plant);
    }
    batch('Minato palace frontage',0,0,1,0);
    return t=>{pulse.value=.63+.37*Math.sin(t*2.2);};
}
