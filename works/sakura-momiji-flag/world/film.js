import * as T from 'three';

// Keep radiance linear through reflections, contact shadows and in-scattering.
// The final resolve performs the one display transform for the whole scene.
export function film(w, gpu, camera) {
    const target = new T.WebGLRenderTarget(1,1,{
        type:gpu.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
        depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
    });
    const frame = new T.Scene();
    const ortho = new T.OrthographicCamera(-1,1,1,-1,0,1);
    const uniforms = {
        colorMap:{value:target.texture}, depthMap:{value:target.depthTexture},
        invSize:{value:new T.Vector2()}, focal:{value:new T.Vector2()},
        planes:{value:new T.Vector2(camera.near,camera.far)},
        toWorld:{value:camera.matrixWorld}, toSun:{value:w.sun.shadow.matrix},
        shadowDepth:{value:null}, rayDir:w.sunDir, tint:w.sunColor,
        scatterScale:w.scatterScale={value:1}
    };
    const material = new T.ShaderMaterial({
        uniforms, depthTest:false, depthWrite:false,
        defines: w.spring ? {SPRING:1} : {},
        vertexShader:`
            varying vec2 st;
            void main(){
                st=uv;
                gl_Position=vec4(position.xy,0.,1.);
            }`,
        fragmentShader:`
            varying vec2 st;
            uniform mat4 toWorld,toSun;
            uniform vec2 invSize,planes,focal;
            uniform sampler2D colorMap,depthMap;
            uniform highp sampler2DShadow shadowDepth;
            uniform vec3 rayDir,tint;
            uniform float scatterScale;
            float depthAt(vec2 uv){
                float z=texture2D(depthMap,uv).x;
                return planes.x*planes.y/(planes.y-(planes.y-planes.x)*z);
            }
            float grain(vec2 p){
                return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
            }
            float contact(vec2 off,float z,float r){
                float d = (z-depthAt(st+off))/r;
                return clamp(d*4.-.11,-1.,1.)*(1.-smoothstep(.5,2.,abs(d)));
            }
            float shade(float z,float noise){
                float ao=0.;
                float r=clamp(.031*z,.086,.79);
                vec2 radius = r * .45 / (focal*z);
                vec2 d = vec2(cos(noise*3.14159),sin(noise*3.14159));
                for(int i=0;i<4;++i){
                    vec2 u=d*radius*(.17+.22*float(i));
                    ao+=max(0.,contact(u,z,r)+contact(-u,z,r));
                    d=mat2(.36,-.933,.933,.36)*d;
                }
                return 1.-min(.42,ao*.152)*(1.-smoothstep(15.,60.,z));
            }
            vec3 scatter(vec3 origin,vec3 ray,float depth,float noise){
                vec3 start=(toSun*vec4(origin,1.)).xyz;
                float range = min(depth,32.);
                vec3 dir=(toSun*vec4(ray,0.)).xyz*(range/6.);
                vec3 q=start+dir*noise;
                float clear=0.;
                for(int i=0;i<6;i++){
                    float v=texture(shadowDepth,q);
                    if (min(q.x,q.y)>.003 && max(q.x,q.y)<.997 && q.z<1. && q.z>0.) clear+=v;
                    q+=dir;
                }
                float mu=max(0.,dot(rayDir,normalize(ray)));
                return tint*(.45+2.8*pow(mu,5.))*clear*range*.00032;
            }
            float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
            void main(){
                vec3 center=texture2D(colorMap,st).rgb;
                vec2 px=invSize*.67;
                vec3 north=texture2D(colorMap,st+vec2(0.,px.y)).rgb;
                vec3 south=texture2D(colorMap,st-vec2(0.,px.y)).rgb;
                vec3 east=texture2D(colorMap,st+vec2(px.x,0.)).rgb;
                vec3 west=texture2D(colorMap,st-vec2(px.x,0.)).rgb;
                vec3 local=(north+south+east+west)*.25;
                float contrast=abs(luma(center-local))/(.025+luma(local));
                #ifdef SPRING
                    // Preserve the dark side of a twig against backlit petals.
                    // At high contrast only soften the brighter sample.
                    float bright=step(luma(local),luma(center));
                    vec3 color=mix(center,local,.055+.23*bright*smoothstep(.14,.8,contrast));
                #else
                    vec3 color=mix(center,local,.16+.38*smoothstep(.12,.72,contrast));
                #endif
                float z=depthAt(st);
                float noise=grain(gl_FragCoord.xy);
                #ifdef FLOODLIT
                    // Soft glow around bright lanterns, leaves and eaves.
                    // Gather the HDR highlights before tone mapping, including
                    // those on the water. Keep the cobalt sky below threshold.
                    vec3 glow=vec3(0.);
                    vec2 spoke=vec2(cos(noise*6.283),sin(noise*6.283));
                    for(int i=0;i<10;i++){
                        float r=1.25+float(i)*.61;
                        vec3 sampleLight=texture2D(colorMap,st+invSize*spoke*r).rgb;
                        glow+=clamp(sampleLight-.36,0.,1.7)*(.018-.0012*float(i));
                        spoke=mat2(-.737,-.675,.675,-.737)*spoke;
                    }
                    color+=glow*(1.-scatterScale);
                #endif
                vec3 ray=mat3(toWorld)*vec3((st*2.-1.)*focal,-1.);
                vec3 origin=toWorld[3].xyz;
                float d=z*length(ray);
                vec3 p=origin+ray*z;
                if (z<60.) color*=shade(z,noise);
                color+=scatter(origin,ray,z,noise)*scatterScale;
                #ifdef SPRING
                    // Cool diffuse skylight below the warm layer of dawn mist.
                    float falloff=exp(-max(0.,p.y-12.)*.022);
                    float aerial=(1.-exp(-d*.0022))*(.048+.115*falloff);
                    if (z<planes.y*.975) color=mix(color,vec3(.51,.58,.68),aerial);
                    color=mix(color,vec3(luma(color)),.115);
                    if (z<planes.y*.975) {
                        // Let the intervening cedar ridges read through the valley haze.
                        float ridge=smoothstep(79.,274.,d);
                        color*=mix(vec3(1.),vec3(.72,.78,.93),ridge);
                    }
                    color=color*vec3(.98,1.,1.045)+vec3(.006,.011,.019);
                #else
                    color=mix(color,vec3(luma(color)),.052);
                    color+=vec3(.0029,.0024,.0031);
                #endif
                // Ease bright, saturated pigments into the film shoulder
                // before ACES can clip just one channel. Preserve moonlit
                // water and deep lacquer by keeping the toe local to shadows.
                float Y=luma(color);
                float peak=max(max(color.r,color.g),color.b);
                float dye=smoothstep(.24,1.4,peak-Y);
                color=mix(color,vec3(Y),.081*dye);
                color*=1.-.135*smoothstep(.64,3.2,peak);
                color+=vec3(.0016,.0026,.0044)*(1.-smoothstep(.0,.113,Y));
                vec2 edge=st-.5;
                color*=1.-.34*dot(edge,edge);
                gl_FragColor=vec4(color,1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                gl_FragColor.rgb+=(noise-.5)*.009;
            }`
    });
    const geometry = new T.PlaneGeometry(2,2);
    frame.add(new T.Mesh(geometry,material));
    return {
        compile() {
            // Program keys depend on whether the output is linear HDR or the
            // display. Compile each pass with its actual output bound.
            if (w.night) material.defines.FLOODLIT=1;
            gpu.setRenderTarget(target);
            let sceneReady;
            try {
                sceneReady=gpu.compileAsync(w.scene,camera);
            } finally {
                gpu.setRenderTarget(null);
            }
            return Promise.allSettled([sceneReady,gpu.compileAsync(frame,ortho)]).then(results=>{
                for (const pass of results) if (pass.status==='rejected') throw pass.reason;
            });
        },
        draw() {
            const {width,height} = gpu.domElement;
            target.setSize(width,height);
            uniforms.planes.value.set(camera.near,camera.far);
            uniforms.invSize.value.set(1/width,1/height);
            uniforms.focal.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
            gpu.setRenderTarget(target);
            gpu.render(w.scene,camera);
            gpu.setRenderTarget(null);
            uniforms.shadowDepth.value=w.sun.shadow.map.depthTexture;
            gpu.render(frame,ortho);
        },
        dispose() { target.dispose(); geometry.dispose(); material.dispose(); }
    };
}
