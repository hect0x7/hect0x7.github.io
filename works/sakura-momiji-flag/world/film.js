import * as T from 'three';

const screenVertex=`
    varying vec2 st;
    void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
    }`;

// Extract radiance before the display transform. Blur only that light, at
// two scales, with paired bilinear taps of a separable Gaussian.
function bloom(gpu,source,geometry,ortho,night,ultra) {
    const options={type:source.texture.type,depthBuffer:false};
    const bright=new T.WebGLRenderTarget(1,1,options);
    const scratch=new T.WebGLRenderTarget(1,1,options);
    const threshold={value:1}, stepUV={value:new T.Vector2()};
    const pass=(uniforms,fragmentShader)=>new T.Mesh(geometry,new T.ShaderMaterial({
        uniforms,vertexShader:screenVertex,fragmentShader,depthWrite:false,depthTest:false,toneMapped:false
    }));
    const extract=pass({source:{value:source.texture},threshold},`
        varying vec2 st;
        uniform sampler2D source;
        uniform float threshold;
        vec3 highlights(vec2 uv){
            vec3 c=max(texture2D(source,uv).rgb,vec3(0.));
            float y=dot(c,vec3(.26,.64,.10));
            float knee=threshold*.38;
            float soft=clamp(y-threshold+knee,0.,2.*knee);
            float excess=max(y-threshold,soft*soft/(4.*knee));
            return c*(min(excess,2.5)/max(y,.001));
        }
        void main(){
            vec2 d=${ultra ? '.5' : '1.'}/vec2(textureSize(source,0));
            vec3 sum=highlights(st+d)+highlights(st-d)
                +highlights(st+vec2(d.x,-d.y))+highlights(st+vec2(-d.x,d.y));
            gl_FragColor=vec4(sum*.25,1.);
        }`);
    const input={value:bright.texture};
    const blur=pass({image:input,stepUV},`
        varying vec2 st;
        uniform sampler2D image;
        uniform vec2 stepUV;
        void main(){
            vec3 c=texture2D(image,st).rgb*.227027;
            c+=(texture2D(image,st+1.384615*stepUV).rgb+texture2D(image,st-1.384615*stepUV).rgb)*.316216;
            c+=(texture2D(image,st+3.230769*stepUV).rgb+texture2D(image,st-3.230769*stepUV).rgb)*.070270;
            gl_FragColor=vec4(c,1.);
        }`);
    const wide=new T.WebGLRenderTarget(1,1,options);
    const temp=new T.WebGLRenderTarget(1,1,options);
    function gaussian(src,dest,work,stride) {
        work.setSize(dest.width,dest.height);
        input.value=src.texture;
        stepUV.value.set(stride/dest.width,0);
        gpu.setRenderTarget(work);
        gpu.render(blur,ortho);
        input.value=work.texture;
        stepUV.value.set(0,stride/dest.height);
        gpu.setRenderTarget(dest);
        gpu.render(blur,ortho);
    }
    return {
        texture:bright.texture, halo:wide.texture,
        compile() { return [gpu.compileAsync(extract,ortho),gpu.compileAsync(blur,ortho)]; },
        draw() {
            const factor=ultra ? 2 : 4;
            bright.setSize(Math.ceil(source.width/factor),Math.ceil(source.height/factor));
            wide.setSize(Math.ceil(source.width/8),Math.ceil(source.height/8));
            const daylight=source.texture.type===T.HalfFloatType ? .91 : .74;
            threshold.value=T.MathUtils.lerp(daylight,.34,night.value)/gpu.toneMappingExposure;
            gpu.setRenderTarget(bright);
            gpu.render(extract,ortho);
            gaussian(bright,bright,scratch,1);
            gaussian(bright,wide,temp,1.45);
        },
        dispose() {
            wide.dispose();
            temp.dispose();
            bright.dispose();
            scratch.dispose();
            extract.material.dispose();
            blur.material.dispose();
        }
    };
}

// The focus history never crosses the GPU/CPU boundary. Log distance
// gives smooth pulls over both centimetres and kilometres, even on RGBA8.
const readDepth=`
    float depthAt(vec2 uv){
        float z=textureLod(depthMap,uv,0.).x;
        return planes.x/(1.-z+z*(planes.x/planes.y));
    }`;
function focusMeter(w,gpu,source,geometry,ortho,planes) {
    const buffer=()=>new T.WebGLRenderTarget(1,1,{type:source.texture.type,depthBuffer:false});
    let front=buffer(),back=buffer(),last;
    const history={value:null}, subject={value:0}, ease={value:1};
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
        depthTest:false,depthWrite:false,toneMapped:false,vertexShader:screenVertex,
        uniforms:{history,subject,ease,planes,depthMap:{value:source.depthTexture}},
        fragmentShader:`
            uniform sampler2D history,depthMap;
            uniform vec2 planes;
            uniform float subject,ease;
            ${readDepth}
            void main(){
                float z=subject;
                if(z<=0.){
                    // Median of five rejects a passing petal or a gap in a bough.
                    float v[5];
                    for(int i=0;i<5;i++){
                        float a=1.5707963*float(i);
                        v[i]=depthAt(.5+(i==4 ? vec2(0.) : vec2(.024,.04)*vec2(cos(a),sin(a))));
                    }
                    for(int i=0;i<3;i++) for(int j=i+1;j<5;j++){
                        float lo=min(v[i],v[j]);
                        v[j]=max(v[i],v[j]);
                        v[i]=lo;
                    }
                    z=clamp(v[2],.65,180.);
                }
                float value=log2(1.+z)/16.;
                gl_FragColor=vec4(mix(texture2D(history,vec2(.5)).r,value,ease),0.,0.,1.);
            }`
    }));
    return {
        compile:()=>gpu.compileAsync(mesh,ortho),
        draw(){
            const now=w.clock.value;
            if (last===now) return front.texture;
            ease.value=last===undefined ? 1 : 1-Math.exp(-8*(now-last));
            subject.value=w.subjectDistance?.() || 0;
            gpu.setRenderTarget(back);
            gpu.render(mesh,ortho);
            [front,back]=[back,front];
            last=now;
            return history.value=front.texture;
        },
        dispose(){ front.dispose(); back.dispose(); mesh.material.dispose(); }
    };
}

// Integrate visibility toward the projected sun on a quarter-size grid.
// Clip rays at the viewport so an offscreen sun cannot smear border texels.
function lightShafts(w,gpu,source,geometry,ortho,planes,camera) {
    const map=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
    const light=new T.Vector3(), strength={value:0};
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
        depthTest:false,depthWrite:false,toneMapped:false,vertexShader:screenVertex,
        uniforms:{light:{value:light},planes,depthMap:{value:source.depthTexture}},
        fragmentShader:`
            uniform sampler2D depthMap;
            uniform vec3 light;
            uniform vec2 planes;
            varying vec2 st;
            ${readDepth}
            void main(){
                vec2 dir=light.xy-st;
                vec2 reach=abs(step(vec2(0.),dir)-st)/max(abs(dir),vec2(.000001));
                dir*=clamp(min(reach.x,reach.y),0.,1.);
                float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
                float sum=0.;
                const int count=${w.ultra ? 44 : 16};
                for(int i=0;i<count;i++){
                    float t=(float(i)+jitter)/float(count);
                    float d=depthAt(st+dir*t);
                    sum+=smoothstep(35.,260.,d)*(1.-.65*t);
                }
                gl_FragColor=vec4(sum/(.675*float(count)));
            }`
    }));
    return {
        map:{value:map.texture},strength,
        compile:()=>gpu.compileAsync(mesh,ortho),
        draw(){
            light.copy(w.sunDir.value).transformDirection(camera.matrixWorldInverse);
            strength.value=w.sunPower.value*smooth(.08,.55,-light.z);
            if (strength.value<=0) return;
            light.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
            strength.value*=1-smooth(.55,1.48,Math.max(Math.abs(light.x-.5),Math.abs(light.y-.5)));
            if (strength.value<=0) return;
            map.setSize(Math.ceil(source.width/4),Math.ceil(source.height/4));
            gpu.setRenderTarget(map);
            gpu.render(mesh,ortho);
        },
        dispose(){map.dispose();mesh.material.dispose();}
    };
}
function smooth(lo,hi,x){return T.MathUtils.smoothstep(x,lo,hi);}

// Keep radiance linear through reflections, contact shadows and in-scattering.
// The final resolve performs the one display transform for the whole scene.
export function film(w, gpu, camera) {
    const hdr=gpu.extensions.has('EXT_color_buffer_float');
    let samples=0;
    if (w.ultra && gpu.getContext) {
        // MAX_SAMPLES alone doesn't guarantee multisampling on RGBA16F.
        const gl=gpu.getContext();
        const supported=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
        const color=supported(hdr ? gl.RGBA16F : gl.RGBA8);
        const depth=supported(gl.DEPTH_COMPONENT24);
        samples=[4,2].find(n=>color?.includes(n) && depth?.includes(n)) || 0;
    }
    const target = new T.WebGLRenderTarget(1,1,{
        samples,
        type:hdr ? T.HalfFloatType : T.UnsignedByteType,
        depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
    });
    const frame = new T.Scene();
    const ortho = new T.OrthographicCamera(-1,1,1,-1,0,1);
    const geometry = new T.PlaneGeometry(2,2);
    const glow=bloom(gpu,target,geometry,ortho,w.nightMix,w.ultra);
    const planes={value:new T.Vector2(camera.near,camera.far)};
    const meter=w.ultra && focusMeter(w,gpu,target,geometry,ortho,planes);
    const shafts=lightShafts(w,gpu,target,geometry,ortho,planes,camera);
    const uniforms = {
        bloomMap:{value:glow.texture}, night:w.nightMix, horizon:w.sky.horizon, zenith:w.sky.zenith,
        colorMap:{value:target.texture}, depthMap:{value:target.depthTexture},
        rain:{value:0}, grade:{value:0},
        invSize:{value:new T.Vector2()}, focal:{value:new T.Vector2()},
        maxNearBlur:{value:0}, maxFarBlur:{value:-1}, planes, focusMap:{value:null},
        haloMap:{value:glow.halo}, shaftMap:shafts.map, sunlight:shafts.strength,
        toWorld:{value:camera.matrixWorld}, toSun:{value:w.sun.shadow.matrix},
        shadowDepth:{value:null}, rayDir:w.sunDir, tint:w.sunColor,
        scatterScale:w.scatterScale={value:1}
    };
    const material = new T.ShaderMaterial({
        uniforms, depthTest:false, depthWrite:false,
        defines: {...(w.spring && {SPRING:1}),...(w.ultra && {ULTRA:1})},
        vertexShader:screenVertex,
        fragmentShader:`
            varying vec2 st;
            uniform mat4 toWorld,toSun;
            uniform vec2 invSize,planes,focal;
            uniform sampler2D colorMap,depthMap,bloomMap;
            uniform highp sampler2DShadow shadowDepth;
            uniform vec3 rayDir,tint,horizon,zenith;
            uniform float scatterScale,night;
            uniform sampler2D focusMap,haloMap,shaftMap;
            uniform float sunlight,maxNearBlur,maxFarBlur;
            ${readDepth}
            float grain(vec2 p){
                return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
            }
            // Paired horizons cancel the tilt of a flat surface. Reject
            // silhouettes outside the view-space support of each sample.
            float horizonAt(vec2 uv,float z,float span,float r){
                float delta=z-depthAt(uv);
                float sine=delta*inversesqrt(delta*delta+span*span);
                return sine*(1.-smoothstep(.48*r,1.5*r,abs(delta)));
            }
            float occlusion(float z,vec2 axis,float r,float jitter){
                vec2 radius=.5*r/(focal*z);
                float total=0.;
                #ifdef ULTRA
                    const int dirs=4,steps=3;
                #else
                    const int dirs=3,steps=2;
                #endif
                for(int i=0;i<dirs;i++){
                    vec2 peaks=vec2(-1.);
                    for(int j=0;j<steps;j++){
                        float t=(float(j)+.58+.36*jitter)/float(steps);
                        vec2 u=axis*radius*t;
                        peaks=max(peaks,vec2(horizonAt(st+u,z,r*t,r),horizonAt(st-u,z,r*t,r)));
                    }
                    total+=max(0.,peaks.x+peaks.y-.085);
                    #ifdef ULTRA
                        axis=mat2(.7071,.7071,-.7071,.7071)*axis;
                    #else
                        axis=mat2(.5,.866,-.866,.5)*axis;
                    #endif
                }
                return total/float(dirs);
            }
            float shade(float z,float noise){
                vec2 dir=vec2(cos(noise*3.14159),sin(noise*3.14159));
                float fine=occlusion(z,dir,clamp(.023*z,.07,.46),noise);
                float broad=occlusion(z,mat2(.92,.392,-.392,.92)*dir,clamp(.11*z,.46,5.),1.-noise);
                float ao=.29*fine*(1.-smoothstep(18.,58.,z))+.19*broad;
                return 1.-min(.36,ao)*(1.-smoothstep(55.,155.,z));
            }
            #ifdef ULTRA
            vec3 bokeh(vec3 sharp,float z){
                if(maxNearBlur==0. && (z<=56. || maxFarBlur==0.)) return sharp;
                float focus=exp2(texture2D(focusMap,vec2(.5)).r*16.)-1.;
                // Thin lens circle of confusion in sensor pixels. Protect
                // middle distances even when a free look focuses on infinity.
                float defocus=1.-focus/z;
                float nearMask=smoothstep(.9,3.8,-defocus)*(1.-smoothstep(1.3,5.,z));
                float farMask=smoothstep(.66,.94,defocus)*smoothstep(56.,175.,z);
                float coc=abs(defocus)*.00074/max(.25,focal.y);
                float radius=min(coc,.004)*max(nearMask,farMask)/invSize.y;
                if(defocus<0.) radius=min(radius,maxNearBlur);
                else if(maxFarBlur>=0.) radius=min(radius,maxFarBlur);
                if(radius<.45) return sharp;
                vec3 sum=sharp;
                float weight=1.;
                vec2 axis=vec2(1.,0.);
                for(int i=0;i<18;i++){
                    float t=sqrt((float(i)+.5)/18.);
                    // Match colour and depth at exactly the same texel.
                    // Bilinear colour alone leaks across foreground outlines.
                    vec2 uv=st+round(axis*radius*t)*invSize;
                    float other=depthAt(uv);
                    float accept=1.-smoothstep(.032,.16,abs(other-z)/min(other,z));
                    float w=accept*step(0.,(other-focus)*(z-focus));
                    sum+=textureLod(colorMap,uv,0.).rgb*w;
                    weight+=w;
                    axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
                }
                return mix(sharp,sum/weight,smoothstep(.45,1.35,radius));
            }
            #endif
            vec3 scatter(vec3 origin,vec3 ray,float depth,float noise){
                vec3 start=(toSun*vec4(origin,1.)).xyz;
                float range = min(depth,32.);
                vec3 dir=(toSun*vec4(ray,0.)).xyz*(range/6.);
                vec3 q=start+dir*noise;
                float clear=0.;
                for(int i=0;i<6;i++){
                    float v=textureLod(shadowDepth,q,0.);
                    if (min(q.x,q.y)>.003 && max(q.x,q.y)<.997 && q.z<1. && q.z>0.) clear+=v;
                    q+=dir;
                }
                float mu=max(0.,dot(rayDir,normalize(ray)));
                return tint*(.45+2.8*pow(mu,5.))*clear*range*.00032;
            }
            float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
            #ifdef STUDIO
            uniform float rain;
            uniform int grade;
            // The depth buffer gives the slope of the visible surface, even on
            // baked architecture. Suppress discontinuities along silhouettes.
            vec3 wetPlate(vec3 c,vec3 p,vec3 ray,float d,float z){
                vec3 dx=dFdx(p),dy=dFdy(p);
                vec3 normal=cross(dx,dy);
                normal*=inversesqrt(max(1.e-16,dot(normal,normal)));
                vec3 sky=mix(horizon,zenith,.44);
                vec3 fog=mix(sky,vec3(luma(sky)),.55)*vec3(.57,.67,.76);
                c*=vec3(.80,.86,.93);
                if(z<planes.y*.975){
                    vec3 view=normalize(ray);
                    vec3 bounce=reflect(view,normal);
                    float edge=max(length(dx),length(dy))/(d*invSize.y*focal.y);
                    float coat=smoothstep(.32,.93,normal.y)*(1.-smoothstep(7.,22.,edge));
                    float rim=pow(1.-clamp(dot(-view,normal),0.,1.),4.);
                    float key=pow(max(dot(bounce,rayDir),0.),52.);
                    c+=coat*((.026+.17*rim)*sky+key*tint*mix(.35,.055,night));
                }
                return mix(c,fog,(1.-exp(-.017*d))*.24);
            }
            // Print curves are display-referred. Reuse the resolve's four
            // neighbouring samples for ink contours and its noise for grain.
            vec3 printStock(vec3 c,float detail,float noise){
                float y=luma(c);
                float mid=4.*y*(1.-y);
                if(grade==1){
                    // Portra: lifted cyan toe, warm midtones and a soft shoulder.
                    vec3 toe=mix(vec3(.045,.057,.065),vec3(1.,.976,.928),c);
                    return mix(vec3(luma(toe)),toe,.88)+vec3(.065,.031,.005)*mid+noise*.017;
                }
                if(grade==2){
                    // Velvia: deep primaries, cooler shade, restrained highlights.
                    float chroma=max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b);
                    float boost=(1.-smoothstep(.34,.85,chroma))*(1.-smoothstep(.62,.98,y));
                    vec3 dye=mix(vec3(y),c,1.+.24*boost);
                    dye+=mid*vec3(.008,.004,.024);
                    return mix(dye,smoothstep(vec3(.02),vec3(.99),dye),.29)+noise*.009;
                }
                if(grade==3){
                    // Indigo and vermilion on warm paper. Rounded value steps
                    // keep fine detail in the washes between carved lines.
                    float v=y*8.;
                    float tone=(floor(v)+smoothstep(.26,.74,fract(v)))/8.;
                    vec3 ink=vec3(.066,.126,.167),paper=vec3(1.,.933,.80);
                    vec3 wash=mix(ink,paper,tone)+(c-y)*vec3(.69,.55,.40);
                    wash+=vec3(.06,-.015,-.035)*smoothstep(.12,.43,c.r-c.g);
                    return mix(wash,ink,.60*smoothstep(.08,.46,-detail))+noise*.028;
                }
                float silver=dot(c,vec3(.31,.59,.10));
                silver=mix(silver,smoothstep(.035,.967,silver),.46);
                return vec3(.018+.969*silver+noise*(.018+.019*mid));
            }
            #endif
            void main(){
                vec3 center=texture2D(colorMap,st).rgb;
                vec2 px=invSize;
                vec3 north=texture2D(colorMap,st+vec2(0.,px.y)).rgb;
                vec3 south=texture2D(colorMap,st-vec2(0.,px.y)).rgb;
                vec3 east=texture2D(colorMap,st+vec2(px.x,0.)).rgb;
                vec3 west=texture2D(colorMap,st-vec2(px.x,0.)).rgb;
                vec3 local=(north+south+east+west)*.25;
                // A hot pixel must outshine all four neighbours. Protect thin
                // dark lines, and sharpen luminance without coloured fringes.
                float Y=luma(center);
                float support=max(max(luma(north),luma(south)),max(luma(east),luma(west)));
                float spike=smoothstep(1.6,4.,Y)*smoothstep(4.,10.,Y/(.06+support));
                float detail=(Y-luma(local))/(.045+Y+luma(local));
                float gain=.37*detail*(1.-smoothstep(.34,.83,abs(detail)));
                vec3 color=center*(1.+gain-.52*spike);
                float z=depthAt(st);
                #ifdef ULTRA
                    color=bokeh(color,z);
                #endif
                float noise=grain(gl_FragCoord.xy);
                vec3 ray=mat3(toWorld)*vec3((st*2.-1.)*focal,-1.);
                vec3 origin=toWorld[3].xyz;
                float d=z*length(ray);
                vec3 p=origin+ray*z;
                #ifdef FLOODLIT
                    // Toji's irradiance already contains contact shadows. Keep
                    // some screen-space occlusion where different props meet.
                    if (z<155.) color*=mix(1.,shade(z,noise),.55);
                #else
                    if (z<155.) color*=shade(z,noise);
                #endif
                color+=scatter(origin,ray,z,noise)*scatterScale*(1.-.9*night);
                if (sunlight>0.) {
                    float angle=clamp(dot(normalize(ray),rayDir),0.,1.);
                    float air=smoothstep(.65,10.,d)*(1.-.72*smoothstep(90.,300.,d));
                    color+=texture2D(shaftMap,st).r*tint*sunlight*air*scatterScale*.115*pow(angle,4.);
                }
                if (z<planes.y*.975) {
                    float falloff=exp(-max(0.,p.y-12.)*.022);
                    float aerial=(1.-exp(-d*.0016))*(.022+.055*falloff);
                    color=mix(color,mix(horizon,zenith,.32),aerial);
                }
                #ifdef STUDIO
                    if(rain>0.) color=mix(color,wetPlate(color,p,ray,d,z),rain);
                #endif
                color+=texture2D(bloomMap,st).rgb*mix(.057,.099,night);
                color+=texture2D(haloMap,st).rgb*mix(.029,.046,night);
                #ifdef SPRING
                    // Separate blush midtones from warm soil, saturated flowers
                    // and white snow. Keep the shoulder neutral in direct sun.
                    float mid=smoothstep(.024,.17,luma(color))*(1.-smoothstep(.48,1.16,luma(color)));
                    float warmth=(color.r-color.g)/(.04+luma(color));
                    float blush=smoothstep(.015,.17,warmth)*(1.-smoothstep(.4,.83,warmth))
                        *smoothstep(.55,.88,color.b/(.01+color.g));
                    float day=1.-night;
                    color*=1.+day*mid*(.105+blush*vec3(.47,.30,.62));
                    color+=vec3(.003,.005,.009)*night*(1.-smoothstep(.015,.12,luma(color)));
                    if (z>=planes.y*.975) {
                        float blue=smoothstep(.02,.27,zenith.b-zenith.r)*day;
                        color*=mix(vec3(1.),vec3(.78,.92,1.05),blue);
                    }
                #else
                    color*=1.+.065*(1.-night)*(1.-smoothstep(.09,.58,luma(color)));
                #endif
                // Ease bright, saturated pigments into the film shoulder
                // before ACES can clip just one channel. Preserve moonlit
                // water and deep lacquer by keeping the toe local to shadows.
                Y=luma(color);
                float peak=max(max(color.r,color.g),color.b);
                float dye=smoothstep(.24,1.4,peak-Y);
                color=mix(color,vec3(Y),.065*dye);
                color*=1.-.15*smoothstep(.82,3.5,peak);
                color+=vec3(.0038,.0041,.0052)*(1.-smoothstep(.0,.113,Y));
                vec2 edge=st-.5;
                color*=1.-.14*dot(edge,edge);
                gl_FragColor=vec4(color,1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #ifdef STUDIO
                    if(grade!=0) gl_FragColor.rgb=printStock(gl_FragColor.rgb,detail,noise-.5);
                #endif
                gl_FragColor.rgb+=(noise-.5)*.004;
            }`
    });
    const screen=new T.Mesh(geometry,material);
    frame.add(screen);
    let studio;
    return {
        samples,
        // Keep the original shader on clear/natural. The optional program
        // shares all render targets and uniforms, including the focus history.
        look(grade,rain) {
            uniforms.grade.value=grade;
            uniforms.rain.value=rain;
            if (grade || rain) {
                studio ??= new T.ShaderMaterial({
                    uniforms,defines:{...material.defines,STUDIO:1},depthTest:false,depthWrite:false,
                    vertexShader:material.vertexShader,fragmentShader:material.fragmentShader
                });
                screen.material=studio;
            } else screen.material=material;
        },
        // The HDR target survives presentation. A scene transition needs
        // just the final composite, never a second multi-million-face draw.
        present() { gpu.render(frame,ortho); },
        compile() {
            // Program keys depend on whether the output is linear HDR or the
            // display. Compile each pass with its actual output bound.
            if (w.night) material.defines.FLOODLIT=1;
            gpu.setRenderTarget(target);
            let passes;
            try {
                passes=[gpu.compileAsync(w.scene,camera),...glow.compile(),shafts.compile()];
                if (meter) passes.push(meter.compile());
            } finally {
                gpu.setRenderTarget(null);
            }
            return Promise.allSettled([...passes,gpu.compileAsync(frame,ortho)]).then(results=>{
                // r187 deletes linked shader objects on first uniform lookup.
                // Also finalize culled variants and passes skipped at night
                // before a failed load or early exit can destroy the programs.
                for (const program of gpu.info.programs) program.getUniforms();
                for (const pass of results) if (pass.status==='rejected') throw pass.reason;
            });
        },
        draw() {
            const {width,height} = gpu.domElement;
            target.setSize(width,height);
            // Independent CoC caps in render pixels. Near blur is opt-in.
            const {maxNearBlur,maxFarBlur}=w.dof;
            uniforms.maxNearBlur.value=Number.isFinite(maxNearBlur) ? Math.max(0,maxNearBlur) : 0;
            uniforms.maxFarBlur.value=Number.isFinite(maxFarBlur) ? Math.max(0,maxFarBlur) : -1;
            uniforms.planes.value.set(camera.near,camera.far);
            uniforms.invSize.value.set(1/width,1/height);
            uniforms.focal.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
            try {
                gpu.setRenderTarget(target);
                gpu.render(w.scene,camera);
                glow.draw();
                shafts.draw();
                if (meter) uniforms.focusMap.value=meter.draw();
            } finally {
                gpu.setRenderTarget(null);
            }
            uniforms.shadowDepth.value=w.sun.shadow.map.depthTexture;
            gpu.render(frame,ortho);
        },
        dispose() { if (meter) meter.dispose(); shafts.dispose(); glow.dispose(); target.dispose(); geometry.dispose(); studio?.dispose(); material.dispose(); }
    };
}
