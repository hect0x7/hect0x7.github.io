import * as T from 'three';

const { sin, cos, abs, exp, PI } = Math;
const { lerp, smoothstep } = T.MathUtils;
const bell = x => exp(-x*x);

// Distance and relative elevation of the successive foothills.
const foothills = [[1730,.76],[1400,.56],[1130,.39],[905,.21]];
function ridges(a) {
    const north = 1-smoothstep(abs(a),.42,.82);
    const profile = .115+.065*bell((a+.249)/.163)+.045*bell((a-.157)/.171)
        +.024*bell((a+.467)/.099)+.006*bell((a-.36)/.093);
    const flank = .112+.031*sin(5*a+.2)+.016*cos(14*a)+.007*sin(23*a);
    const crown = lerp(flank,profile,north)+.0021*cos(59*a)+.0008*sin(128*a)+.0005*sin(267*a);
    const chain = [[2200+154*sin(8*a)+61*sin(21*a),crown]];
    for(let k=1;k<=foothills.length;k++) {
        const [distance,scale]=foothills[k-1];
        const p=k*14.7;
        const front=sin(a*(6+k)+p)+.54*cos(23*a+p)+.16*cos(120*a-p);
        const spur=abs(sin((23+5*k)*a+p+.44*sin(24*a+p)));
        const elevation=crown*scale+(.012-.001*k)*front+(.61-spur)*(.032-.004*k);
        chain.push([distance+68*cos(10*a+p)+39*cos(29*a-p),elevation]);
    }
    chain.push([672+58*sin(13*a)+36*cos(36*a),-.014]);
    return chain;
}

// Avalanche chutes diverge on their descent. Keep the hollow of every
// fold as a separate attribute for the snow retained in the lee of a ridge.
function sector(start,end,steps,rows) {
    const height=rows.reduce((sum,n)=>sum+n,0);
    const g=new T.PlaneGeometry(1,1,steps,height);
    const {position,uv}=g.attributes;
    for(let i=0;i<=steps;i++) {
        const a=lerp(start,end,i/steps), chain=ridges(a);
        const dx=sin(a+.88), dz=-cos(a+.88);
        let index=i;
        for(let k=0;k<rows.length;k++) {
            const [r0,h0]=chain[k], [r1,h1]=chain[k+1];
            for(let j=k?1:0;j<=rows[k];j++) {
                const t=j/rows[k], r=lerp(r0,r1,t);
                const u=a+.082*t*cos(12*a+3*k)+.006*sin(38*a+2*t+k);
                const fold=.59*abs(sin(45*u+3*k))+.28*abs(sin(109*u-3.3*t))
                    +.13*abs(cos(241*u+4*t+k));
                const relief=(.012+.037*fold)*sin(PI*t)*(1-.14*k);
                const y=r*(lerp(h0,h1,t)-relief);
                position.setXYZ(index,-65+dx*r,y,44+dz*r);
                uv.setXY(index,a/(2*PI),(fold-.62)*sin(PI*t));
                index+=steps+1;
            }
        }
    }
    g.computeVertexNormals();
    return g;
}

export function tateyama(w) {
    const material = new T.ShaderMaterial({
        uniforms:{noiseMap:w.sky.noiseMap, sunDir:w.sunDir, sunColor:w.sunColor, horizon:w.sky.horizon},
        vertexShader:`
            varying vec3 p,n;
            varying vec2 gully;
            void main(){
                p=position;
                n=normal;
                gully=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec3 p,n;
            varying vec2 gully;
            uniform sampler2D noiseMap;
            uniform vec3 sunDir,sunColor,horizon;
            void main(){
                vec3 N=normalize(n);
                float d=length(cameraPosition-p);
                float facet=max(0.,dot(N,sunDir));
                // Integer turns around the chain keep the warped scree
                // continuous at the closing meridian behind the farm.
                float grade=p.y/length(p.xz-vec2(-65.,44.));
                vec2 st=vec2(gully.x,grade);
                float wave=texture2D(noiseMap,st*vec2(8.,1.2)).r-.5;
                float flecks=texture2D(noiseMap,st*vec2(293.,47.),-2.).r-.5;
                // Tributaries descend from the shoulders of a spur, then
                // converge into a common runout below the saddle.
                float fan=abs(textureLod(noiseMap,mat2(18.,7.,-1.2,2.1)*st,4.).r-.5);
                float split=abs(textureLod(noiseMap,mat2(36.,-18.,3.,4.4)*st,4.).r-.5);
                float fall=grade-.057*fan-.021*split+.003*flecks+.004*wave;
                float veins=texture2D(noiseMap,vec2(st.x*53.+wave*.07,fall*56.),-2.).r-.5;
                float spurs=texture2D(noiseMap,vec2(st.x*159.+grade*12.,grade*7.7+wave*.25),-1.6).r-.5;
                float cut=veins*.66+spurs*.47+flecks*.46+wave*.11;
                float depth=(p.y-173.)*.00064+(grade-.103)*1.21+gully.y*.13+.097*(N.y-.72)+cut;
                float snow=smoothstep(-.048,.053,depth)*smoothstep(39.,168.,p.y);
                float ridge=smoothstep(610.,2100.,d);
                vec3 rock=mix(vec3(.11,.16,.22),vec3(.34,.405,.48),ridge);
                rock*=.79+.37*facet+.39*flecks+.35*wave;
                vec3 ice=vec3(.38,.439,.49)+sunColor*(.36+1.17*facet+.48*veins);
                vec3 slope=mix(rock,ice,snow);
                float veil=.12+.35*smoothstep(229.,388.,p.y+wave*77.);
                gl_FragColor=vec4(mix(slope,horizon,veil),1.);
            }`
    });
    const ranges=[];
    for(let i=-6;i<6;i++) {
        const g=sector(i*PI/6,(i+1)*PI/6,i===-1||i===0?232:61,[19,13,10,8,5]);
        ranges.push(g);
        w.mesh(g,material,false,false);
    }
    // Match the shared edge normals while allowing the renderer to cull
    // sectors behind the eye, including in the reflected camera.
    const v=new T.Vector3(), next=new T.Vector3();
    ranges.forEach((g,i)=>{
        const b=ranges[(i+1)%ranges.length];
        const l=g.attributes.normal,r=b.attributes.normal;
        const nl=g.parameters.widthSegments+1,nr=b.parameters.widthSegments+1;
        for(let j=nl-1,k=0;j<l.count;j+=nl,k+=nr) {
            v.fromBufferAttribute(l,j).add(next.fromBufferAttribute(r,k)).normalize();
            l.setXYZ(j,v.x,v.y,v.z);
            r.setXYZ(k,v.x,v.y,v.z);
        }
    });
}
