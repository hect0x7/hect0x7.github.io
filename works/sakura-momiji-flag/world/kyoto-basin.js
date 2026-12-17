import * as T from 'three';
import { streets, streetGrid, cityAir, basinAir } from './kyoto-streets.js?v=109';

const { sin, cos, hypot, abs, PI } = Math;
const { smoothstep } = T.MathUtils;
const plain = -38;

// Both ground meshes overlap on the flat alluvial fan. Use the same
// scattering and mottling there even as the observer flies out of the hills.
export const foothillHaze = `
    uniform sampler2D noiseMap;
    uniform vec3 horizon;
    ${streetGrid}
    ${basinAir}
    vec3 plainColor(vec3 p){
        float d = length(p-cameraPosition);
        float transmission = exp(-.00000089*d*d);
        vec2 coord=p.xz+vec2(.4,.8)*p.y;
        float n=texture2D(noiseMap,coord*.0032).r;
        float detail=texture2D(noiseMap,coord*.023).g;
        vec3 ground=vec3(.044,.05,.034)*(.33+.81*n+.49*detail);
        float r=length(p.xz);
        float west=dot(p.xz,vec2(-.831,.556))/max(1.,r);
        float town=smoothstep(.29,.62,west)*smoothstep(338.,449.,r+34.*detail);
        vec2 grid=basinGrid(p.xz);
        float asphalt=1.-smoothstep(-.59,.38,road(grid));
        vec3 belt=mix(vec3(.017,.041,.022),vec3(.117,.073,.021),smoothstep(.39,.77,n+.26*(detail-.5)));
        ground=mix(ground,belt,.86*smoothstep(275.,355.,r)*(1.-smoothstep(384.,526.,r)));
        vec3 blocks=mix(vec3(.054,.042,.031),vec3(.088,.089,.085),asphalt);
        ground=mix(ground,blocks*(.42+.52*n+.55*detail),town);
        ground*=mix(vec3(1.),vec3(1.,.68,.52),duskMix);
        ground*=mix(vec3(1.),vec3(.17,.21,.46),nightMix);
        // Pools of sodium light run along the two kerbs of each arterial,
        // broken up by the same tree cover and junctions as the houses.
        if(town>0. && lampMix>0.) {
            vec2 lane=abs(mod(grid+63.,126.)-63.);
            float kerb=min(lane.x,lane.y)-4.7;
            float bulbs=pow(.5+.5*cos(.32*max(lane.x,lane.y)),6.);
            float pools=exp(-.39*kerb*kerb)*(.08+.92*bulbs)*smoothstep(.31,.66,n);
            ground+=vec3(.57,.24,.069)*town*pools*lampMix*washMix;
        }
        return mix(mix(streetMist(d),ground,transmission),horizon,.011+.064*n);
    }
`;

// A shallow saddle opens to the city in the west. Join the last angular
// samples to the first, so even the normal field wraps around the valley.
function mountains(w, material) {
    const rings = [382,390,410,460,510,565,610,655,690,735,780,820,870,930,990,
        1050,1100,1160,1210,1250,1290,1350,1410,1490,1550,1600,1650,1700,1770,
        1850,1980,2250,2900,3750];
    const n = 704, positions = [], colors = [], indices = [];
    const stone = new T.Color(0x344553), grove = new T.Color(0x3b453c), tint = new T.Color();
    const bell = t => Math.exp(-t*t);
    for (const r of rings) for (let i=0; i<n; i++) {
        const a = -i*2*PI/n, x = r*cos(a), z = r*sin(a);
        const flank = 1-smoothstep(-cos(a+.59),.075,.264);
        const folds = 8*sin(x*.026+z*.021)*cos(z*.031)+4*cos(x*.051-z*.044)
            +1.7*sin(x*.135+z*.091)+.74*sin(x*.213-z*.148);
        const east = 64+16*sin(5*a)+7*cos(13*a+.006*r)+3*sin(a*39);
        const near = 18+7*cos(13*a)+4*sin(a*21)+.62*folds;
        const far = 29+17*smoothstep(sin(a),-.31,-.045)
            +10*sin(5*a+1.2)+6*cos(17*a)+3.6*sin(38*a)+.63*folds;
        // Stagger the spurs in depth. Narrower gullies break the skyline,
        // while broad shoulders turn gently down towards the city.
        const shoulder = 50+12*sin(11*a+.5)+4*cos(29*a)+.36*folds;
        const rise = flank*(shoulder*bell((r-660-64*cos(5*a))/135)
                +(east+.48*folds)*bell((r-994-90*sin(6*a))/195)
                +east*smoothstep(r,1060,1470))*smoothstep(r,410,580)
            +near*bell((r-1260-37*sin(8*a))/92)*smoothstep(r,1188,1250)
            +far*bell((r-1630-79*cos(6*a))/172);
        const y = plain+rise-(r<390 ? 1 : 0);
        tint.copy(grove).lerp(stone,smoothstep(r,620,1200)).multiplyScalar(.86+.021*folds);
        positions.push(x,y,z);
        colors.push(tint.r,tint.g,tint.b);
        if (r===rings[0]) continue;
        const k=positions.length/3-1, next=i===n-1 ? k-n+1 : k+1;
        indices.push(k-n,k,next-n, next-n,k,next);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    w.mesh(g,material,false,false).renderOrder=5;
}

// Keep the nine-storey hotel and observation room in scale with the shorter
// viewing distance used for the city beyond Higashiyama.
function tower(w) {
    const x=-892, z=41;
    const ivory=0xfff9ea, glass=0x243246, red=0xb43721;
    const section = [[1.85,10,ivory],[1.18,13,ivory],[.68,30.5,ivory],[.96,32.5,ivory],
        [1.68,33.25,red],[1.69,33.6,red],[1.7,33.65,glass],[1.7,34.98,glass],
        [1.7,35,ivory],[1.58,35.44,ivory],[.49,35.77,red],[.49,36.65,red],
        [.21,36.87,ivory],[.2,39.35,ivory],[.2,39.38,red],[.16,41.6,red],[0,42.9,red]];
    const g=new T.LatheGeometry(section.map(([radius,h])=>new T.Vector2(radius,h)),18);
    const colors=[];
    for (let i=0;i<g.attributes.position.count;i++)
        colors.push(...new T.Color(section[i%section.length][2]).toArray());
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    // The deck lights come on before the uplights. Preserve the silhouette
    // of the tapering shaft against the brighter western sky until then.
    const material=new T.ShaderMaterial({
        uniforms:{...w.sky},
        vertexColors:true,
        vertexShader:`
            uniform vec3 horizon, sunDir, sunColor;
            ${basinAir}
            varying vec3 light;
            void main() {
                vec4 p=modelMatrix*vec4(position,1.);
                vec3 n=normalize(normalMatrix*normal)*mat3(viewMatrix);
                float d=length(p.xyz-cameraPosition);
                float transmission=exp(-.00000084*d*d);
                float edge=max(0.,dot(n,(cameraPosition-p.xyz)/d));
                vec3 day=vec3(.27,.32,.41)*(1.-.86*duskMix)+sunColor*max(0.,dot(n,sunDir));
                vec3 flood=vec3(2.48,2.03,1.44)*(.39+.61*edge);
                float deck=step(33.65,position.y)*step(position.y,34.98);
                float beacon=step(39.38,position.y);
                vec3 mast=color*mix(day,flood,smoothstep(.16,1.,washMix));
                mast+=lampMix*(deck*vec3(1.89,.76,.21)+beacon*vec3(3.4,.12,.04));
                light=mix(streetMist(d)*(1.-.56*duskMix),mast,transmission);
                gl_Position=projectionMatrix*viewMatrix*p;
            }`,
        fragmentShader:`
            varying vec3 light;
            void main() { gl_FragColor=vec4(light,1.); }`
    });
    const mast=w.mesh(g,material,false,false);
    mast.position.set(x,plain+10-10*1.32,z);
    mast.scale.set(1.9,1.32,1.9);
    return [x,z];
}

export function basin(w,soil) {
    // Use the same ray-length haze on the walls and the two mountain ranges.
    // The ambient blue in the valley gives way to the horizon tint at altitude.
    const material=new T.ShaderMaterial({
        uniforms:{...w.sky},
        vertexColors:true,
        vertexShader:`
            uniform vec3 sunDir, sunColor, horizon;
            uniform float solarEnergy;
            ${basinAir}
            varying vec3 air, light, pos;
            void main() {
                vec4 p = modelMatrix*vec4(position,1.);
                pos = p.xyz;
                vec3 ray = p.xyz-cameraPosition;
                float d = length(ray);
                float transmission = exp(-.00000089*d*d);
                vec3 haze = mix(streetMist(d),horizon*.96,smoothstep(880.,2200.,d));
                // Keep the two staggered western ridges darker than the sky
                // behind them, even when the valley is full of city lights.
                float range=length(pos.xz);
                vec3 silhouette=horizon*mix(vec3(.32,.43,.48),vec3(.85,.88,.96),
                    smoothstep(1230.,1940.,range));
                haze=mix(haze,silhouette,smoothstep(.2,1.,nightMix)*smoothstep(990.,1240.,range));
                // Match the sky below the horizon, also when seen from above
                // the mountain crest during a high flight.
                if (d>1950.) {
                    vec3 dir = ray/d;
                    float mu = clamp(dot(dir,sunDir),0.,1.);
                    vec3 dusk = normalize(vec3(sunDir.x,.09,sunDir.z));
                    float sunlit=1.-smoothstep(.16,1.,washMix);
                    vec3 sky = horizon*1.24+sunlit*vec3(.68,.48,.26)*pow(max(0.,dot(dir,dusk)),3.);
                    sky += sunlit*sunColor*(pow(mu,6.)*.55+pow(mu,68.)*.85);
                    // Continue the sky's low ridge tint through gaps in
                    // the skyline instead of leaving a bright horizon seam.
                    float belt=(.65*min(1.,solarEnergy)+.48*(1.-sunlit))*smoothstep(-.07,0.,dir.y);
                    sky=mix(sky,horizon*.91,belt);
                    haze = mix(haze,sky,smoothstep(1950.,3250.,d));
                }
                air = haze*(1.-transmission);
                float facing=max(0.,dot(normal,sunDir));
                float rim=1.-abs(dot(normal,ray/d));
                vec3 day=vec3(.25,.31,.38)+sunColor*facing*solarEnergy;
                vec3 moon=vec3(.12,.19,.46)*(.48+facing+rim*rim);
                light=transmission*color*mix(day,moon,nightMix);
                gl_Position = projectionMatrix*viewMatrix*p;
            }`,
        fragmentShader:`
            varying vec3 air, light, pos;
            ${foothillHaze}
            void main() {
                vec2 ground = pos.xz+vec2(.4,.8)*pos.y;
                float n = texture2D(noiseMap,ground*.0032).r;
                float detail = texture2D(noiseMap,ground*.023).g;
                float canopy=texture2D(noiseMap,ground*.084,-1.).r;
                float mist = (.011+.091*n)*(1.-smoothstep(1150.,1780.,length(ground)));
                vec3 c = air+light*(.53+.59*n+.31*detail);
                float autumn=smoothstep(.46,.78,n+.4*(detail-.5)+.29*(canopy-.5));
                vec3 ridge=mix(vec3(.012,.035,.018),vec3(.173,.058,.009),autumn);
                ridge*=mix(vec3(1.),vec3(1.23,.62,.46),duskMix);
                ridge=mix(ridge,vec3(.008,.011,.033)+ridge*vec3(.22,.12,.33),nightMix);
                float forest=1.-smoothstep(560.,1170.,length(ground));
                c+=forest*ridge*(.25+.59*detail+.64*canopy);
                c=mix(c,horizon,mist);
                float r=length(pos.xz);
                float west=dot(pos.xz,vec2(-.831,.556))/r;
                float city=smoothstep(.29,.62,west);
                float plain=1.-smoothstep(418.+680.*city,562.+655.*city,r);
                c=mix(c,plainColor(pos),plain*(1.-smoothstep(-38.,-34.,pos.y)));
                gl_FragColor=vec4(c,1.);
            }`
    });
    mountains(w,material);
    streets(w,plain,soil,tower(w));
}
// The southern city sits on one flat fan. Start exactly under the enclosing
// walls, round the square apron out into a circle, and raise only the two
// distant flanks of the basin. There is no embankment against the garden.
function minamiGround(w,grade) {
    const n=320, positions=[], indices=[];
    const rings=[107.95,159,419,723,806,874,917,967,1010,1080,1140,1200,
        1260,1310,1370,1420,1480,1550];
    for (const r of rings) for(let i=0;i<n;i++) {
        const a=-2*PI*i/n, u=cos(a), v=sin(a);
        const d=r<200?r/Math.max(abs(u),abs(v)):r;
        const x=d*u, z=d*v, flank=smoothstep(abs(u),.15,.94);
        const crags=6*sin(11*a+r*.014)+4*cos(31*a)+2*sin(51*a)+2*cos(x*.062+z*.091);
        const near=(10+7*flank+crags*.52)*Math.exp(-(((r-944-43*sin(6*a))/73)**2));
        const far=(17+29*flank+11*sin(7*a)+crags)*Math.exp(-(((r-1310-50*cos(5*a))/99)**2));
        positions.push(51+x,grade+.013+(near+far)*smoothstep(r,723,915),12+z);
        if (r===rings[0]) continue;
        const k=positions.length/3-1, next=i===n-1 ? k-n+1 : k+1;
        indices.push(k-n,k,next-n, next-n,k,next);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    const material=new T.ShaderMaterial({
        uniforms:{...w.sky,night:w.night},
        polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
        vertexShader:`
            varying vec3 pos;
            void main() {
                pos=position;
                gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            uniform float night;
            uniform vec3 horizon,sunDir,sunColor;
            uniform sampler2D noiseMap;
            varying vec3 pos;
            ${streetGrid}
            ${cityAir}
            void main() {
                vec2 p=pos.xz-vec2(51.,12.);
                float d=length(pos-cameraPosition);
                vec2 lane=abs(mod(p+63.,126.)-63.);
                float edge=road(p);
                float n=texture2D(noiseMap,p*.084).r;
                float t=texture2D(noiseMap,p*.89).g;
                vec3 asphalt=vec3(.097,.099,.108)*(.47+.53*n+.44*t);
                float axis=min(lane.x,lane.y), along=max(lane.x,lane.y);
                float dash=step(.43,fract(along*.134))*step(axis,.064)*step(8.,along);
                float stripe=step(abs(axis-5.21),.071)*step(6.5,along);
                float crossing=step(abs(along-7.9),1.23)*step(axis,4.95)*step(.52,fract(axis*1.16));
                asphalt+=vec3(.47)*max(crossing,max(stripe,dash))*(1.-smoothstep(41.,102.,d));
                float slab=abs(fract(p.x*1.35)-.5)+abs(fract(p.y*1.35)-.5);
                vec3 pavement=vec3(.213,.199,.177)*(.47+n*.44+t*.56-.17*step(.91,slab));
                vec3 garden=vec3(.069,.09,.04)*(.4+.68*n+.39*t);
                float verge=max(abs(p.x),abs(p.y));
                float approach=min(abs(p.x),abs(p.y-45.));
                float walk=1.-smoothstep(7.7,8.,min(approach,abs(p.y+22.)));
                float lawn=(1.-walk)*smoothstep(108.5,111.,verge)*(1.-smoothstep(115.,117.7,verge));
                vec3 ground=mix(asphalt,mix(pavement,garden,lawn),smoothstep(-.04,.03,edge));
                ground=mix(ground,ground*.38,smoothstep(2.,5.5,edge)*smoothstep(132.,140.,verge));
                float avenue=texture2D(noiseMap,.013*p).g;
                float lamp=smoothstep(.36,1.,cos(along*.27))*exp(-.29*abs(axis-6.5));
                lamp*=smoothstep(.21,.73,avenue)*(1.-smoothstep(137.,230.,verge));
                ground*=mix(vec3(.44)+sunColor*sunDir.y,vec3(.068,.081,.143)+vec3(.245,.117,.044)*lamp,night);
                vec3 c=mix(streetMist(d),ground,exp(-.0000046*d*d));
                vec3 ridge=mix(horizon*vec3(.54,.69,.82),vec3(.046,.068,.14),night);
                c=mix(c,ridge,smoothstep(1.,14.,pos.y)*(.79+.16*n));
                vec3 far=mix(horizon*vec3(.89,.92,.95),vec3(.067,.104,.237),night);
                c=mix(c,far,smoothstep(961.,1450.,length(p)));
                gl_FragColor=vec4(c,1.);
            }`
    });
    w.mesh(g,material,false,false).renderOrder=4;
}

export function minami(w,grade) {
    minamiGround(w,grade);
    streets(w,grade);
    frontage(w,grade);
}

// Ōmiya-dōri borders the east enclosure; Kujō-dōri runs past the south
// gate. A stone-lined watercourse turns the corner between these avenues.
// Treat the three broad causeways as breaks in the coping and collision map.
function frontage(w,y) {
    const stone=w.mat('stone',0x8d8679,1,.28), curb=w.mat('stone',0xbbb4a4);
    const metal=w.mat('wood',0x4b433a,.3,1.73);
    const lamp=new T.MeshLambertMaterial({color:0x827466,emissive:0xffdea2});
    w.glow(lamp,0,1.31);
    const water=new T.ShaderMaterial({
        uniforms:{...w.sky,night:w.night},
        vertexShader:`
            varying vec2 p;
            void main(){
                vec4 pt=modelMatrix*vec4(position,1.);
                p=pt.xz;
                gl_Position=projectionMatrix*viewMatrix*pt;
            }`,
        fragmentShader:`
            varying vec2 p;
            uniform float night,time;
            uniform vec3 horizon;
            uniform sampler2D noiseMap;
            void main(){
                vec2 q=p+vec2(61.5,100.5);
                float n=texture2D(noiseMap,p*.43+time*vec2(.024,.04)).r;
                float r=texture2D(noiseMap,p*vec2(.71,2.1)-time*.032).g;
                float bank=abs(min(q.x,q.y))+.36*n;
                vec3 moss=vec3(.027,.048,.046)*(.41+.64*r);
                vec3 c=mix(moss,.31*horizon,smoothstep(.76,1.65,n+r));
                c*=1.-.77*smoothstep(1.94,2.58,bank);
                gl_FragColor=vec4(c*(1.-.58*night),1.);
            }`
    });
    for(const east of [true,false]) {
        const point=(u,d)=>east?[-57-d,u]:[u,-96-d];
        const width=(a,b)=>east?[b,a]:[a,b];
        const part=(m,u,d,h,a,b,k)=>{
            const [x,z]=point(u,d),[sx,sz]=width(a,b);
            w.box(m,x,y+h,z,sx,k,sz);
        };
        function solid(u,d,a,b,high,lo=0) {
            w.block(...point(u,d),...width(a,b),y+lo,y+high);
        }
        const start=east?-103:-59, end=east?120:159;
        const gates=east?[[-10,3.77],[57,5.1]]:[[51,8.36]];
        const [x,z]=point((start+end)/2,4.5);
        const panel=new T.PlaneGeometry(...width(end-start,5)).rotateX(-Math.PI/2);
        w.mesh(panel,water,false,false).position.set(x,y+.048,z);
        function edge(a,b,d) {
            const count=Math.ceil((b-a)/2.7),len=(b-a)/count;
            for(let j=0;j<count;j++) {
                const u=a+len*(j+.5);
                part(stone,u,d,.122,len-.012,.41,.32);
                part(curb,u,d,.289,len-.012,.44,.08);
                part(metal,u-len/2,d,.564,.109,.109,.81);
                for(const h of [.61,.93]) part(metal,u,d,h,len,.075,.064);
            }
            part(metal,b,d,.564,.109,.109,.81);
            solid((a+b)/2,d,b-a,.38,.973);
        }
        let prev=start;
        for(const [u,half] of [...gates,[end,0]]) {
            const a=u-half, b=u+half;
            edge(prev===start && east?-98:prev,a,2);
            edge(prev===start && !east?-64:prev,a,7);
            // Water can only be approached in flight. Landing uses the
            // same blocked region as the two long stretches of railing.
            solid((prev+a)/2,4.5,a-prev,5,.42);
            if(!half) break;
            const n=Math.ceil(2*half/.87),step=2*half/n;
            for(let j=0;j<n;j++) for(let k=0;k<7;k++) {
                const d=1.49+k;
                part(k%3?curb:stone,a+step*(j+.5),d,.044,step-.012,.993,.111);
            }
            for(const t of [a,b]) {
                part(curb,t,4.5,.262,.43,6.21,.371);
                for(const d of [1.77,3.16,4.5,5.84,7.23]) {
                    part(stone,t,d,.766,.293,.304,.783);
                    part(curb,t,d,1.178,.367,.368,.119);
                }
                for(const h of [.662,.964]) part(curb,t,4.5,h,.176,5.87,.124);
                solid(t,4.5,.4,6.21,1.25);
            }
            prev=b;
        }
        part(stone,end,4.5,.192,.46,5.3,.41);
        solid(end,4.5,.45,5.3,.42);
        // Pruned roadside maples leave an unbroken pedestrian line between
        // the water and the lamps. Align the poles with the ground wash.
        for(let i=0;i<18;i++) {
            const u=(east?12:51)+(i-8.5)*11.63;
            if(gates.some(([center,half])=>abs(u-center)<half+4.6)) continue;
            const d=8.33+.39*cos(9*u);
            const [x,z]=point(u,d);
            w.tree('maple',x,y-.063,z,5.3+1.62*sin(u*.37),
                i%3===0?0x9a451e:0x526337,0);
        }
        for(let i=-4;i<=4;i++){
            const u=(east?12:51)+i*23.27;
            if(gates.some(([center,half])=>abs(u-center)<half+2)) continue;
            part(metal,u,11.37,2.7,.14,.14,5.4);
            part(metal,u,11.37,.375,.33,.33,.91);
            part(metal,u,11.93,5.39,.19,1.24,.17);
            part(lamp,u,12.32,5.279,.224,.544,.092);
            solid(u,11.37,.28,.28,5.46);
            solid(u,12,.27,1.31,5.49,5.17);
        }
    }
    for(let i=0;i<24;i++) {
        const offset=9.08*(i-11.5);
        if(abs(offset)<7) continue;
        for(const [x,z] of [[51+offset,126+cos(offset)],[165+sin(offset),12+offset]]) {
            w.tree('maple',x,y-.052,z,6.43+1.34*cos(x+z),i%3===1?0x7b4324:0x4a5f37,0);
        }
    }
}
