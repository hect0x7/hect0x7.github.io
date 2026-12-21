import * as T from 'three';
import {shrine,world,quay,gateCentre,galleries,hillside} from './itsukushima.js?v=110';
import {soaringFlock,toroNagashi} from './life.js?v=110';

function afterglow(w) {
    w.dome.fragmentShader=`
        uniform vec3 zenith,horizon,sunDir,sunColor;
        uniform sampler2D noiseMap;
        uniform float time;
        varying vec3 ray;
        float billow(vec2 uv) {
            return .58*texture2D(noiseMap,uv).r+.26*texture2D(noiseMap,uv*2.36).g+
                .11*texture2D(noiseMap,uv*5.13).r+.05*texture2D(noiseMap,uv*11.21).g;
        }
        void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y), mu=max(0.,dot(d,sunDir));
            vec2 p=d.xz/(h+.062)*.32+time*vec2(.00039,-.00032);
            float v=billow(p), cloud=smoothstep(.34,.75,v);
            vec3 sky=mix(horizon,zenith,1.-exp(-h*4.));
            sky+=sunColor*solarEnergy*(1.-duskMix)*(.13*cloud+.41*pow(mu,15.)+6.*pow(mu,1500.));
            // Wind-stretched, copper-bottomed clouds above the island saddle.
            vec2 stripe=vec2(dot(d.xz,vec2(.67,-.74)),h);
            float veil=billow(stripe*vec2(1.16,6.4)+.13*v+time*vec2(.0012,-.0003));
            float ember=exp(-abs(h-.14+.072*(veil-.5))*13.);
            vec3 sunset=mix(vec3(.86,.151,.084),zenith*.64,smoothstep(.126,.34,h+.1*(v-.5)));
            sunset+=ember*vec3(1.52,.54,.075)*(.4+.85*veil);
            sunset*=1.-.48*smoothstep(.48,.76,veil);
            float disc=1.-smoothstep(.010,.012,length(d-sunDir));
            sunset+=vec3(1.,.65,.24)*(12.*disc+1.6*pow(mu,560.))*(1.-.42*cloud);
            vec3 cloudscape=mix(sky,sunset,duskMix*smoothstep(0.,.91,mu));
            gl_FragColor=vec4(mix(horizon,cloudscape,smoothstep(0.,.065,h)),1.);
        }`;
}

function tide(w) {
    const sea=new T.PlaneGeometry(12800,12800,64,64).rotateX(-Math.PI/2);
    const water=w.mirror(sea,0,0,0,true,null,'sea');
    const mirror=water.material.uniforms.reflection.value;
    mirror.generateMipmaps=true;
    mirror.minFilter=T.LinearMipmapLinearFilter;
    const lens=new T.Vector4();
    water.material.defines.SHELTERED_TIDE=1;
    water.material.uniforms.tideLens={value:lens};
    // Independent noise channels for crossing waves. Mips integrate ripples
    // smaller than the projected pixel instead of aliasing at grazing angles.
    const bytes=new Uint8Array(256*256*4);
    let seed=8717;
    for (let i=0;i<bytes.length;i++) {
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        bytes[i]=seed>>>24;
    }
    const waves=new T.DataTexture(bytes,256,256);
    waves.wrapS=waves.wrapT=T.RepeatWrapping;
    waves.generateMipmaps=true;
    waves.magFilter=T.LinearFilter;
    waves.minFilter=T.LinearMipmapLinearFilter;
    waves.needsUpdate=true;
    water.material.uniforms.waves={value:waves};
    water.onBeforeRender=(renderer,scene,camera)=>{
        const {width,height}=renderer.domElement;
        const m=camera.projectionMatrix.elements;
        lens.set(2/width,2/height,1/m[0],1/m[5]);
    };
    // Compute the exact sea-plane intersection. Filter surface slopes in
    // world space before perturbing the live planar reflection.
    water.material.fragmentShader=`
        uniform sampler2D surface,reflection,waves;
        uniform mat4 projection;
        uniform vec4 tideLens;
        uniform vec3 sunDir,sunColor,horizon,zenith;
        uniform float time,solarEnergy,duskMix,nightMix,washMix;
        void main(){
            vec2 film=(gl_FragCoord.xy*tideLens.xy-1.)*tideLens.zw;
            vec3 eye=normalize(vec3(-film,1.)*mat3(viewMatrix));
            float dist=cameraPosition.y/max(eye.y,1e-6);
            vec2 p=cameraPosition.xz-eye.xz*dist;
            vec4 h=projection*vec4(p.x,0.,p.y,1.);
            vec2 st=h.xy/h.w*.5+.5;
            vec2 q=mat2(.743,.669,-.669,.743)*p;
            vec2 t=vec2(.00042,-.0027)*time;
            float swell=texture2D(surface,q*vec2(.012,.045)+t*.7).r-.5;
            vec2 uv=(q+vec2(.26*swell,.13*swell))*vec2(1.32,4.42)/256.;
            vec3 crosswind=texture2D(waves,uv+t).rgb-.5;
            float ripple=crosswind.y;
            float chop=texture2D(waves,uv*2.64-t*1.15).g-.5;
            float fine=texture2D(waves,uv*4.79+t*1.36).r-.5;
            // The extra cross-wave stays fine in the distance, with the mip
            // level set by its actual footprint in the displayed frame.
            vec2 grain=texture2D(waves,q*vec2(5.7,8.)/256.+t*.72,-.4).rg-.5;
            float a=swell*.36+ripple*.46+.52*chop+fine*.42+grain.x*.56;
            vec2 edge=min(st,1.-st);
            // Continuously broaden reflected silhouettes with wave footprint.
            // The same field drives normals, reflected rays and solar glints.
            float swell2=texture2D(waves,q*vec2(.31,.87)/256.+t*.38).r-.5;
            vec2 slope=vec2(a,crosswind.x+.52*chop+.52*fine+grain.y)+vec2(swell2,swell)*.58;
            float rough=dist/(dist+67.+cameraPosition.y*.62);
            float fade=smoothstep(0.,.044,min(edge.x,edge.y));
            vec2 offset=slope*vec2(.014,.023)*fade*(.62+rough);
            vec2 uvR=clamp(st+offset,.001,.999);
            // Estimate the angular footprint on the reflected shore. Preserve
            // the fine image where a ray passes through the gate or galleries.
            vec2 toward=vec3(${gateCentre.join(',')}).xz-p;
            vec2 ray=normalize(-eye.xz);
            float hit=clamp(dot(toward,ray),0.,97.);
            float shore=smoothstep(12.,27.,length(toward-ray*hit));
            float lod=mix(.47+rough*3.4,5.22+.56*rough,shore)+.52*swell2;
            vec3 reflected=textureLod(reflection,uvR,lod).rgb;
            reflected=mix(reflected,textureLod(reflection,uvR,6.45).rgb,shore*.48);
            float blue=smoothstep(.2,.65,nightMix);
            vec3 normal=normalize(vec3(slope.x*.055,1.,slope.y*.058));
            float fresnel=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
            float flash=pow(max(0.,dot(normalize(eye.xz),normalize(-sunDir.xz))),12.);
            vec3 deep=mix(vec3(.019,.136,.22),vec3(.093,.028,.048),duskMix);
            deep=mix(deep,vec3(.004,.015,.054),blue);
            vec3 copper=vec3(.18,.062,.083)+vec3(.64,.215,.054)*flash;
            vec3 sky=mix(horizon*vec3(.29,.55,.75),copper,duskMix);
            sky=mix(sky,.52*horizon+.21*zenith,blue);
            // Retain the live, wave-broken gate and lantern reflections even
            // at blue hour. Let the horizon haze settle behind those piers.
            vec3 color=mix(deep,reflected,.26+.34*fresnel+.19*washMix*(1.-shore));
            float haze=1.-exp(-dist*.0107/(1.+cameraPosition.y*.09));
            color=mix(color,sky,.77*haze*(1.-.8*eye.y)*(1.-.63*washMix*(1.-shore)));
            float spec=max(dot(reflect(-eye,normal),sunDir),0.);
            color+=sunColor*solarEnergy*(.047*pow(spec,60.)+.85*pow(spec,1250.));
            vec3 glint=reflect(-eye,normalize(vec3(.055*slope.x,1.,.058*slope.y)-.13*a*vec3(ray.x,0.,ray.y)));
            float track=pow(max(0.,dot(glint,sunDir)),1300.);
            color+=duskMix*vec3(1.,.54,.135)*(2.7*track+.14*flash*exp(-abs(eye.y-sunDir.y)*14.));
            color*=clamp(1.+(.69*a+.38*fine+.44*grain.y+.34*swell2)*(1.-.48*rough),.46,1.64);
            gl_FragColor=vec4(mix(color,horizon,smoothstep(1150.,3350.,dist)),1.);
        }`;
}

export function build(w) {
    // Use the blue-hour sky depth for the shared canopy shading. Applying
    // the full architectural wash here would black out the wooded islands.
    w.night=w.nightMix;
    w.dof={maxFarBlur:0};
    w.scatterScale.value=.08;
    afterglow(w);
    tide(w);
    hillside(w);
    const {updateGallery,...paths}=galleries(w);
    const shoreline=shrine(w);
    const [x,y,z]=world(3,21,-36);
    const gulls=soaringFlock(w,{x,y,z,rx:22,rz:14,count:5,scale:1.06});
    // Follow the ebb outside the foreshore rocks and the landing steps.
    // The two currents fan apart before passing the end of the quay.
    const channel=knots=>knots.map(([u,d])=>{
        const [x,,z]=quay(u,0,d);
        return [x,z];
    });
    const lanterns=toroNagashi(w,{y:0,scale:1,lanes:[
        {points:channel([[51,-7.8],[38,-5.6],[26,-6.9],[16,-5.5],[5,-7.2],[-9,-9.1]]),count:10,speed:.13},
        {points:channel([[42,-14.6],[30,-12.3],[17,-14.2],[6,-13.3],[-14,-20.1]]),count:7,speed:.18}
    ]});
    return {
        ...paths,
        update(time,camera) {
            updateGallery(camera);
            shoreline.update(time,camera);
            gulls(time);
            lanterns(time);
        },
        views:[
            {eye:[48,2.8404,63],at:world(.061,6.19,0),fov:32.065,portraitLift:27,portraitYaw:-.14},
            {eye:world(-31.92,3.235,-19),at:world(-20,3.54,-6),fov:63,portraitLift:41},
            {eye:quay(9.4,2.862,2.9),at:quay(27.4,3.27,-7.65),fov:58},
            {eye:world(21,77,-121),at:world(-16,15,4),fov:58,fly:true}
        ],
        light:[
            [[-.737,.144,-.66],0xffa654,2.88,1.13,.98,0xff9865,0x685584,'dusk'],
            [[.43,.78,.53],0xfff6e7,3.13,1.43,.98,0xb8d9ec,0x1e6fc0,'noon'],
            [[-.53,.36,.65],0x99bdff,.97,.88,.96,0x485e95,0x101e4b,'blue']
        ],
        radius:225,flightMargin:25,ceiling:239,landingRadius:235,walkFov:58,
        flightSpeed:p=>8+Math.min(36,.52*p.y),shadow:[27,4,35,92],fog:.00064,
        driftCount:135
    };
}
