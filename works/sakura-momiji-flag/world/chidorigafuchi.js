import * as T from 'three';
import { banks, crest, left, right, soil } from './chidorigafuchi-banks.js?v=110';
import { orchard, finishGroves } from './chidorigafuchi-grove.js?v=110';
import { ryokudo, promenadeGround } from './chidorigafuchi-ryokudo.js?v=110';
import { rowboats } from './chidorigafuchi-boats.js?v=110';
import { skyline } from './chidorigafuchi-skyline.js?v=110';
import { minato } from './chidorigafuchi-minato.js?v=110';
import { soaringFlock, koiPond } from './life.js?v=110';

const {sin,cos,PI}=Math;
function atmosphere(w) {
    // The sun sits in the eastern gap of the framing branches. Keep a band
    // of clear blue above the warm suspended dust over the business district.
    w.dome.fragmentShader=w.dome.fragmentShader.replace('gl_FragColor = vec4(sky,1.);',`
        vec2 q=d.xz/(.094+h)*vec2(.32,.57)+time*.00045;
        float cirrus=texture2D(noiseMap,q*.34).r*.54+
            texture2D(noiseMap,q*.97).g*.29+texture2D(noiseMap,q*2.2).r*.17;
        vec3 day=mix(horizon*1.5,zenith*1.28,1.-exp(-h*9.));
        day=mix(day,vec3(.008,.435,1.62),duskMix*smoothstep(.041,.204,h));
        day+=sunColor*(.11*pow(mu,8.)+1.56*pow(mu,145.)+smoothstep(.99991,.999976,mu)*16.);
        day+=vec3(1.85,1.4,1.08)*smoothstep(.51,.63,cirrus)*smoothstep(.0,.12,h);
        gl_FragColor=vec4(day,1.);`);
    // A layer of high cirrocumulus above the shared atmospheric scattering.
    // Leave the air probe diffuse, preserving the warm bounce below the boughs.
    w.dome.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor=vec4(light,1.);',`
            vec2 q=d.xz/(.063+h)*vec2(.41,.77)+time*.00055;
            float banks=.51*texture2D(noiseMap,q*.42).r+.27*texture2D(noiseMap,q*1.21).g+
                .14*texture2D(noiseMap,q*2.9).r+.08*texture2D(noiseMap,q*5.1).g;
            float film=smoothstep(.52,.644,banks);
            vec3 dusk=mix(vec3(2.08,1.13,.32),vec3(.15,.21,.486),smoothstep(.052,.37,h));
            dusk=mix(dusk,vec3(.98,.52,.26)+vec3(.83,.39,.14)*film,film*.89);
            float disc=max(0.,mu);
            // Light scattered back through the southern cloud bank.
            float gold=max(0.,dot(d,normalize(vec3(-.31,.177,1.))));
            dusk+=vec3(1.,.61,.23)*(.64*pow(gold,29.)+2.3*pow(gold,161.)+4.1*pow(gold,980.));
            dusk+=vec3(1.,.46,.092)*(.68*pow(disc,27.)+3.92*pow(disc,191.)
                 +3.*pow(disc,1200.)+16.*smoothstep(.99992,.99997,disc));
            light=mix(light,dusk,duskMix*.96*smoothstep(.017,.052,h));
            vec3 midnight=mix(vec3(.026,.035,.091),vec3(.003,.006,.023),1.-exp(-h*6.5));
            midnight+=vec3(.006,.005,.007)*(banks-.53);
            midnight+=smoothstep(.15,.82,-d.z)*vec3(.01,.014,.04);
            gl_FragColor=vec4(mix(light,midnight,smoothstep(.35,1.,nightMix)),1.);`);
    };
    return [
        [[.41,.53,-.96],0x94bdff,.51,.79,.97,0x253253,0x0c1839,'night'],
        [[.457,.145,-1],0xffb663,5.12,1.45,1.01,0xffd8a7,0x2d94ef,'dusk'],
        [[-.54,.74,-.42],0xfff2e2,3.76,1.91,1.04,0xc8e6f3,0x438ed5,'dawn'],
    ];
}

function moat(w,boats) {
    const water=w.mirror(new T.PlaneGeometry(154,520,12,32).rotateX(-PI/2),0,0,0,true,null,'hyotan');
    // Horizontal wavelets spread the reflected blossom and lamp images vertically.
    // Keep local contrast near the oars and fade the short waves at grazing angles.
    const m=water.material;
    // Filter the live half-float mirror before stretching it. Explicit
    // base-level reads keep the lantern and oar ripples on the south reach.
    const reflection=m.uniforms.reflection.value;
    reflection.generateMipmaps=true;
    reflection.minFilter=T.LinearMipmapLinearFilter;
    m.transparent=true;
    water.renderOrder=0;
    m.uniforms.moorings={value:boats.moorings};
    m.fragmentShader='uniform vec3 moorings[5]; uniform float washMix, duskMix;\n'+m.fragmentShader
        .replace('clamp(slope*vec2(1.2,2.7)+eddy*.61,-.81,.81)',
                 'clamp(slope*vec2(30.,96.)+eddy*3.7,vec2(-8.,-36.),vec2(8.,36.))*(1.-.69*smoothstep(36.,128.,range))')
        .replaceAll('texture2D(reflection,uv).rgb','textureLod(reflection,uv,0.).rgb')
        .replace('slope+=.24*capillary(p);',`
            slope+=.24*capillary(p);
            float swash=sin(6.3*p.y+1.38*p.x+time*.65+1.2*sin(2.47*p.x+time)+eddy.y*4.);
            float ripple=sin(16.4*p.y-.83*p.x-time*1.24+swash);
            float folds=sin(24.8*p.y+3.24*p.x+swash*1.9+time*1.13);
            slope+=vec2(.024*ripple,.064*swash+.069*ripple+.054*folds)*(1.-smoothstep(48.,98.,range));`)
        .replace('vec3 water=mix(vec3(.001,.003,.005),light,.38+.31*grazing);',`
            float evening=smoothstep(.16,1.,washMix);
            vec3 bed=mix(vec3(.002,.136,.082),vec3(.009,.01,.014),evening);
            bed*=.78+eddy.y*.36+wind.x*.48;
            vec3 water=mix(bed,light,.24+.63*grazing+.04*duskMix);
            water*=mix(vec3(.77,1.,.96),vec3(1.21,1.055,1.0),evening);
            float flecks=.88*l+.42*chop-.46*r;
            float crest=.38*swash+.27*ripple+.21*folds+.81*flecks;
            water*=1.+.44*flecks+evening*.47*crest;
            // Uneven subpixel waves divide the bright banks into broken
            // silver and copper ribbons; preserve the dark gaps in between.
            float shortWave=sin(52.*p.y+2.6*p.x+3.6*swash+5.*chop+time*2.);
            float wave=shortWave*.36+crest+chop+.21*sin(7.*p.x+swash*3.);
            float micro=sin(83.*p.y+4.75*p.x+3.7*folds+time*.91);
            water*=mix(1.,.21+.83*smoothstep(-.13,.81,wave),evening);
            water+=evening*vec3(.013,.014,.016);
            // Broad, softer lobes of the same reflection give the glints
            // some width in the lee of the trees.
            vec2 blur=vec2(.0016,.026)*edge*(1.-smoothstep(58.,115.,range));
            vec3 fringe=textureLod(reflection,uv+blur,0.).rgb+textureLod(reflection,uv-blur,0.).rgb;
            water+=evening*min(vec3(3.),fringe)*(.022+.074*smoothstep(.06,.96,wave));
            water+=evening*vec3(.084,.078,.072)*smoothstep(.07,.91,wave+.22*micro)
                *(1.-smoothstep(58.,100.,range));
            water+=duskMix*vec3(.23,.119,.015)*pow(max(0.,dot(-eye.xz,sunDir.xz)),8.)*
                smoothstep(.012,.32,flecks);

            // Long, shallow wave fronts in the sheltered northern basin.
            // Sample along the reflected column, widening the filter as
            // we leave the shore. The same kernel follows a moving eye.
            float basin=(1.-smoothstep(-17.,3.,p.y))*evening*(1.-smoothstep(12.,37.,cameraPosition.y));
            if(basin>0.){
                float span=1.-smoothstep(24.,112.,range);
                float swell=swash*.54+ripple*.28+folds*.18;
                float fine=1.-smoothstep(.045,.36,fwidth(p.y));
                vec2 tilt=vec2(chop*.73+l*.42+r*.24,eddy.x*.8+chop+swell*.21*fine);
                vec2 center=st+edge*tilt*vec2(.004,.015);
                float lod=max(.7,log2(1./(texel.y*148.)));
                vec3 silk=vec3(0.);
                float spread=.054+.087*span;
                for(int i=-5;i<=5;i++){
                    float k=float(i)/5.;
                    float weight=1.-.74*k*k;
                    vec2 tap=center+vec2(0.,k*spread+.064*(1.-span));
                    vec3 sampleLight=textureLod(reflection,tap,lod+1.49*abs(k)).rgb;
                    silk+=weight*min(sampleLight,vec3(2.2,2.1,2.2));
                }
                silk*=1./7.744;
                vec3 haze=textureLod(reflection,center,lod+2.25).rgb;
                vec3 core=textureLod(reflection,center,lod-1.37).rgb;
                vec3 sheen=.81*silk+.15*min(haze,vec3(2.))+.04*min(core,vec3(2.));
                // Thin bands of reflected light follow a constant bearing
                // to the far bank. Keep just a trace of transverse ripple.
                vec2 ray=normalize(eye.xz+vec2(.00001));
                float strand=ray.x*299.+ray.y*187.+tilt.x*.24;
                float streak=.49*sin(strand)+.32*sin(strand*2.24)+.27*sin(strand*.39);
                streak+=2.9*(texture2D(surface,ray*.91+.004*tilt.x,-.3).g-.5);
                float rose=smoothstep(.035,.3,sheen.r-sheen.g);
                sheen*=mix(vec3(.75,.665,.715),vec3(.66,.55,.52),rose);
                sheen*=1.+.14*streak+.087*chop+.053*l+.065*swell*fine;
                sheen+=vec3(.015,.018,.025);
                // At grazing incidence the lit windows are smaller than a
                // mirror texel. Broaden the contribution of the high floors
                // around the reflected bearing to the Kudanshita office.
                vec3 tower=vec3(9.67,42.,-309.)-cameraPosition*vec3(1.,-1.,1.);
                vec2 toward=normalize(tower.xz);
                float bay=dot(ray,vec2(toward.y,-toward.x))+.0016*tilt.x;
                float glass=1.-smoothstep(.006,.034,abs(bay));
                float offset=eye.y-tower.y/length(tower);
                float windowLight=exp(-abs(offset)*19.)*glass*step(dot(ray,toward),0.);
                sheen+=vec3(.296,.151,.041)*windowLight*(.72+.13*sin(1720.*bay)+.17*streak);
                // Close to the drifting boats, the hull and its occupants
                // occlude the long reflection of the opposite shore.
                float focus=0.;
                for(int i=0;i<5;i++){
                    vec2 delta=p-moorings[i].xz;
                    float along=dot(delta,ray);
                    float across=length(delta-ray*along);
                    float reach=clamp(range*.13,2.,7.);
                    focus=max(focus,(1.-smoothstep(1.,1.84,across))*
                        (1.-smoothstep(.08,1.,along/reach))*smoothstep(-.87,0.,along));
                }
                vec3 contact=textureLod(reflection,st+tilt*vec2(.003,.009),max(0.,lod-1.76)).rgb;
                sheen=mix(sheen,min(sheen,contact*.83+vec3(.009,.007,.009)),.85*focus);
                // Reflections of the warm cabin light between the struts.
                vec2 cabin=moorings[2].xz-p;
                float distanceToBow=dot(-cabin,ray);
                float rail=dot(cabin,vec2(ray.y,-ray.x))+.041*swell;
                float post=abs(abs(rail)-.83);
                float stripe=.77*exp(-post*15.)+1.21*exp(-abs(rail+.18)*11.);
                sheen+=vec3(1.41,.76,.31)*stripe*smoothstep(.9,2.1,distanceToBow)
                    *exp(-.27*abs(distanceToBow-2.4))*(1.+.24*swell);
                water=mix(water,sheen,basin);
            }
        `).replace('gl_FragColor=vec4(water,1.);',`
            float under=.47*smoothstep(.13,.73,eye.y)*(1.-smoothstep(6.,22.,range));
            gl_FragColor=vec4(water,1.-under);`);
}

// Advect each little patch in the same eddy as its neighbours. The scatter
// is measured across a spline, which lets narrow strands split and rejoin.
function hanaikada(w) {
    const r=w.rng, points=[],attrs=[];
    function ribbon(n,spread,route) {
        const path=new T.CatmullRomCurve3(route.map(([x,z])=>new T.Vector3(x,0,z)));
        for(let i=0;i<n;i++){
            const t=r(), p=path.getPointAt(t);
            const a=path.getTangentAt(t),s=(r()+r()+r()-1.5)*spread*(.55+.38*sin(t*33)+.17*cos(t*91));
            const dx=p.x+a.z*s,dz=p.z-a.x*s;
            if(dx<left(dz)+.14 || dx>right(dz)-.1)continue;
            points.push(dx,.007+r()*.005,dz);
            attrs.push(r()*PI,r(),.013+r()*.023);
        }
    }
    ribbon(950,.62,[[-17,-13],[-12,-18],[-6,-21],[-2,-25],[-4,-29],[-12,-32]]);
    ribbon(860,.52,[[17,-29],[14,-35],[12,-39],[13,-44],[11,-49],[14,-57]]);
    for(const f of [left,right]){
        for(let j=-6;j<5;j++){
            const path=[];
            for(let k=0;k<=6;k++){
                const z=j*21+k*3.5;
                path.push([f(z)+(f===left?1:-1)*(.76+.47*cos(z*.49)+r()*.28),z]);
            }
            ribbon(610,.71,path);
        }
    }
    ribbon(4900,.86,[[14,36],[11,39],[7,40.5],[4.5,42],[5.5,45],[10.3,49],[11.6,54],[10,62]]);
    ribbon(3850,1.05,[[-9,41],[-7,46],[-3,50],[-3,55],[-6,61],[-7,67],[-4,71]]);
    ribbon(2270,.71,[[6,59],[3,64],[4,72],[2,82],[-4,86],[-8,90]]);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('seed',new T.Float32BufferAttribute(attrs,3));
    const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,uniforms:{time:w.clock,wash:w.washMix},
        vertexShader:`
            uniform float time;
            attribute vec3 seed;
            varying vec4 flower;
            void main(){
                vec3 p=position;
                float a=time*.29+p.z*.68+p.x*.34;
                p.xz+=vec2(.087*sin(a),.16*cos(a*.78))+.021*sin(a+seed.x);
                vec4 eye=modelViewMatrix*vec4(p,1.);
                gl_Position=projectionMatrix*eye;
                float d=seed.z*540.*projectionMatrix[1].y/max(.01,-eye.z);
                d*=1.+.76*smoothstep(18.,34.,p.z);
                gl_PointSize=clamp(d,1.2,44.);
                flower=vec4(seed.xy,smoothstep(.22,1.69,d)*(1.+smoothstep(18.,34.,p.z)),abs(normalize(cameraPosition-p).y));
            }`,
        fragmentShader:`
            varying vec4 flower;
            uniform float wash;
            void main(){
                vec2 p=gl_PointCoord*2.-1.;
                p.y*=2.26-1.17*flower.w;
                p.x+=.33*p.y*sin(flower.x*2.);
                float a=1.-smoothstep(.56,1.,length(p));
                vec3 c=mix(vec3(.94,.43,.51),vec3(1.04,.93,.83),flower.y);
                gl_FragColor=vec4(c*(1.-.74*wash)*max(1.,flower.z),a*min(1.,flower.z));
            }`
    });
    const raft=new T.Points(geometry,material);
    raft.name='Hanaikada';
    raft.renderOrder=4;
    w.scene.add(raft);
}

function life(w) {
    const soar=soaringFlock(w,{x:-9,y:24,z:-104,rx:25,rz:19,count:5,scale:.69});
    const swim=koiPond(w,{y:0,scale:1.1,loops:[
        {speed:.29,count:6,points:[[-9,-14],[-8.1,-18],[-8,-22],[-6.85,-23],[-6.6,-20],[-7.2,-15]]},
        {speed:.26,count:4,points:[[7.72,-6],[8.11,-13],[7.39,-15],[6.4,-11],[6.31,-7]]}
    ]});
    return t=>{swim(t);soar(t);};
}

export function build(w) {
    w.dof.maxNearBlur=w.dof.maxFarBlur=0;
    w.scatterScale.value=.34;
    w.sun.shadow.normalBias=.024;
    w.sun.shadow.bias=-.00009;
    w.sun.shadow.radius=2;
    const light=atmosphere(w);
    const city=skyline(w);
    const tower=minato(w);
    banks(w);
    ryokudo(w);
    const boats=rowboats(w);
    moat(w,boats);
    const activity=life(w);
    hanaikada(w);
    const detail=orchard(w);
    const ground=(x,z)=>promenadeGround(x,z,soil(x,z));
    return {
        views:[
            {eye:[0,7.4,0],at:[0,2.1,-100],fov:32,portraitLift:20,fly:true},
            {eye:[3.5,5.3,27],at:[4,5.2,112],fov:36,portraitLift:16,fly:true},
            {eye:[crest(-1)-2.65,8,-1],at:[-12,5.6,34],fov:68,portraitLift:14},
            {eye:[-22,80,-127],at:[-5,-5,26],fov:62,portraitLift:16,fly:true}
        ],
        moods:['night','dusk','dawn'],light,shadow:[-7,5,-38,128],fog:.0024,
        radius:137,ceiling:112,flightMargin:18,landingRadius:40,walkFov:58,driftCount:210,
        flightSpeed:p=>7.4+Math.min(24,Math.max(0,p.y-8)*.42),
        walkable:(x,z)=>x<=crest(z) || (z>=18 && z<=36 && x<left(z)+4.8 && ground(x,z)>.5),
        occupied:boats.occupied,
        ground,
        partition(){finishGroves(w);return detail;},
        onLight(){
            // The cloud and ripple samplers share one 512px map. Snapshot the
            // decoded pixels once so neither upload relies on the lifetime of
            // a blob-backed HTML image during the first sky probe.
            const wind=w.sky.noiseMap.value;
            if(wind.image instanceof HTMLImageElement){
                const canvas=document.createElement('canvas');
                canvas.width=wind.image.naturalWidth;
                canvas.height=wind.image.naturalHeight;
                const ctx=canvas.getContext('2d',{willReadFrequently:true});
                ctx.drawImage(wind.image,0,0);
                wind.image=ctx.getImageData(0,0,canvas.width,canvas.height);
                wind.needsUpdate=true;
            }
        },
        update(t) {
            boats(t);
            activity(t);
            city(t);
            tower(t);
        }
    };
}
