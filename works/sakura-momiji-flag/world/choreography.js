import { CatmullRomCurve3, Vector3, MathUtils } from 'three';

const {lerp,clamp}=MathUtils;
const {sin,cos,atan2,PI}=Math;

// Intermediate positions only. The four ends (including their composition
// and lens) come directly from the buttons' views. In order: 12, 23, 34, 41.
const bridges={
    osakaMint:[
        [[-.41,3.15,7],[-1.18,3.07,-11]],
        [[.75,3.2,-12],[1.62,3.02,8],[2.88,2.78,14.05]],
        [[2.44,3.22,14],[.32,5.1,13],[-3.2,12,16],[-17,24,25]],
        [[-13,21,39],[-2,13,30],[.2,6,25]]
    ],
    philosophy:[
        [[-3.74,3,10],[-2.25,3.45,-2]],
        [[1.1,3.42,-1],[1.94,3.31,9],[3.84,2.94,12]],
        [[3.58,3.34,11],[1.84,3.59,10.21],[.46,6.99,10],[.22,14,10]],
        [[-.95,13,18],[-1.3,7,21],[-3.06,3.76,21.9]]
    ],
    fushimi:[
        [[0,1.35,5],[0,2.6,-6],[.16,5.32,-12.7]],
        [[1.6,5.49,-7],[3.2,3.96,9],[6.04,3.36,25],[7.66,3.04,29]],
        [[8.44,5.11,33],[9.7,11,34],[17,21,39]],
        [[10,20,29],[1.54,9,23],[.1,3.2,20]]
    ],
    funakawa:[
        [[-59,4.54,37],[-55.8,3.48,31]],
        [[-58,4.12,13],[-63,6,1],[-65.91,4.16,-10]],
        [[-68,15,-4],[-65,36,31]],
        [[-87,33,63],[-73,13,49]]
    ],
    sumaura:[
        [[-14,59,1],[-36,51,-4],[-51,39,-12.1]],
        [[-48,41,-17],[-37,48,-10]],
        [[-23,64,2],[-11,111,49]],
        [[14,151,61],[-6,102,10],[-2,68,.7]]
    ],
    yoshino:[
        [[-1,34,78],[-3,29,59],[2.4,16,42]],
        [[2.4,8.45,28],[-1.13,6.37,23],[-3,5.72,19],[-9,3.6,15]],
        [[-14,7.5,15],[-22,25,29],[-42,66,73]],
        [[-20,69,119],[.6,43,104]]
    ],
    kawaguchi:[
        [[.03,3.43,-2.75],[.15,3.27,-4.38],[1.31,2.61,-6.09],[6.4,1.68,-7.58],[10.67,1.36,-8.18]],
        [[9.32,1.45,-13.7],[-2.42,2.42,-11.92],[-7.5,3.62,-5.4],[-8,3.95,1],[-7.53,2.47,8],[-8,4.09,14]],
        [[-9.44,4.26,22.94],[-10.4,8.82,28.95],[-13.55,15.12,32],[-31,24,40]],
        [[-26,38,38],[-6,29,18],[-.59,15.4,.7],[-.61,6.49,-1.25]]
    ],
    kiyomizu:[
        [[-38,24.5,35.4],[-18,25.2,30.5],[1.5,22.7,24.8],[7.2,19.4,20.5]],
        [[6.2,18.15,19.7],[3.6,14.5,20.5],[-2.1,9.97,20.3],[-6.6,6.34,21.47]],
        [[-6.24,10.2,22.39],[-1.8,16,24.1],[28,36,61],[61,78,111]],
        [[31,85,102],[-32,47,66],[-46,27,42]]
    ],
    rurikoin:[
        [[-2.2,4.74,-1.3],[-3.87,4.92,-3.57],[-4.21,5,-4.59]],
        [[-5.15,5.12,-6.81],[-4,3.31,-10]],
        [[2.85,1.99,-12.75],[5.19,2.41,-7.55],[5.56,6.2,-7.08],[6.12,10.6,-7.16]],
        [[8,12,-8.25],[6.89,8,-7.2],[6.98,5.45,-5.58],[6,5.1,-3],[3.41,4.91,-2.85]]
    ],
    arashiyama:[
        [[7,47,-2],[25,33,-6],[31,11,-4]],
        [[32,3.4,5],[28,3.36,14]],
        [[28,14,27],[22,63,43],[-6,118,69]],
        [[-24,116,57],[1,70,16],[2,54,3]]
    ],
    toji:[
        [[-.23,2.4,37],[-7.4,3.41,27.7],[-17.3,2.84,21.7],[-19.2,3.07,15.5]],
        [[-18.9,5.7,6.3],[-11,12,-3],[1,12.5,-21],[5,5.8,-35]],
        [[.8,15,-31],[-18,52,9],[-53,98,96]],
        [[-21,89,111],[2,34,66],[.16,9,49]]
    ],
    miyajima:[
        [[43,2.6,58],[34,7.8,49],[13,8.41,42]],
        [[12,10.2,45],[37,11.1,65],[50,5.21,71]],
        [[51,6.9,70],[34,14,59],[-20,43,25]],
        [[-41,42,-3],[19,17,44],[42,7.4,61.5]]
    ]
};

// A sinusoidal acceleration and brake with a short, constant-speed middle.
// Distance along the rail, rather than knot index, controls the dolly.
function ease(t) {
    const ramp=.32, s=Math.min(t,1-t);
    const v=s<ramp ? (s-ramp/PI*sin(PI*s/ramp))*.5 : s-ramp*.5;
    // Cancellation in s - sin(s) can produce a tiny negative near a knot.
    const distance=Math.max(0,v)/(1-ramp);
    return t<.5 ? distance : 1-distance;
}

export function createTour(name,views) {
    // Give the lake a longer take. The lens slips through the opening
    // between the two low branches, skims the jetty, then tracks backwards
    // over both bridges. Keep the mountain on the same side of the axis.
    const lake=name==='kawaguchi';
    const hold=lake ? 2.1 : 1.7, flight=lake ? 5.4 : 3.1, beat=hold+flight;
    const eyes=views.map(v=>new Vector3(...v.eye));
    const moves=[
        {slide:[.02,-.015,-1.36], pan:.028, tilt:.026, widen:1.4},
        {slide:[.57,-.11,-1.87], pan:.68, tilt:.084, widen:12},
        {slide:[-.4,.5,1.8], pan:.047, tilt:.166, widen:4},
        {slide:[-1.4,1.06,3.25], pan:-.036, tilt:.083, widen:4}
    ];
    const stage=views.map(({at},i)=>{
        const eye=eyes[i], dir=new Vector3(...at).sub(eye);
        // Keep the garden's short overhead shot as gentle as the mountain
        // panoramas. Limit parallax in proportion to subject distance.
        const push=i===3 ? Math.min(1.18,.02*dir.length()) : .16;
        dir.normalize();
        const right=new Vector3(-dir.z,0,dir.x).normalize();
        const end=eye.clone().addScaledVector(dir,push).addScaledVector(right,push*.56);
        if(lake) end.fromArray(moves[i].slide).add(eye);
        const via=bridges[name][i].map(p=>new Vector3(...p));
        const rail=new CatmullRomCurve3([end,...via,eyes[(i+1)%4]]);
        rail.arcLengthDivisions=512;
        rail.updateArcLengths();
        return {end,rail};
    });
    const duration=4*beat, direction=new Vector3();
    const act=u=>Math.min(3,Math.floor(4*u));
    let speed=1;
    return {
        // Scale only camera time, leaving wind, water and light in real time.
        step(dt,boost) {
            speed=MathUtils.damp(speed,boost ? 2.5 : 1,6,dt);
            return dt*speed;
        },
        resetSpeed() { speed=1; },
        nearest(eye) {
            const probe=new Vector3(), aim=new Vector3();
            const choices=[];
            for (let k=0;k<96;k++) {
                const u=k/96;
                this.sample(u,probe,aim);
                choices.push({u,d:probe.distanceToSquared(eye)});
            }
            return choices.sort((a,b)=>a.d-b.d).map(p=>p.u);
        },
        // A blocked shortcut can always retrace the checked rail. Use
        // distance along it to avoid stopping for the intervening holds.
        between(from,to) {
            const delta=((to-from+1.5)%1)-.5;
            const probe=new Vector3(), prev=new Vector3(), aim=new Vector3();
            const curve=t=>(from+delta*t+1)%1;
            const n=512, lengths=[0];
            this.sample(from,prev,aim);
            for(let i=1;i<=n;i++) {
                this.sample(curve(i/n),probe,aim);
                lengths.push(lengths[i-1]+probe.distanceTo(prev));
                prev.copy(probe);
            }
            return {getPoint:(t,out)=>{
                const d=t*lengths[n];
                let i=1;
                while(i<n && lengths[i]<d) i++;
                const fraction=(d-lengths[i-1])/(lengths[i]-lengths[i-1] || 1);
                this.sample(curve((i-1+fraction)/n),out,aim);
                return out;
            }};
        },
        duration, act, finale:(3*beat+hold)/duration,
        sample(u,eye,target,narrow=false,spring=false) {
            const i=act(u), j=(i+1)%4;
            const {end,rail}=stage[i];
            const time=u*duration-i*beat;
            const drift=.5-.5*cos(PI*clamp(time/hold,0,1));
            const phase=clamp((time-hold)/flight,0,1);
            const t=ease(phase);
            if (time<=hold) eye.lerpVectors(eyes[i],end,drift);
            else rail.getPointAt(t,eye);
            // Pan on the short arc about the horizon. Interpolating world
            // targets directly can flip the camera when a landmark passes it.
            const a=views[i], b=views[j];
            const start=direction.fromArray(a.at).sub(time<=hold?eye:end).normalize();
            const yaw=atan2(-start.x,-start.z)+(narrow && !i ? a.portraitYaw??0 : 0);
            const pitch=Math.asin(start.y);
            const finish=direction.fromArray(b.at).sub(eyes[j]).normalize();
            const delta=atan2(-finish.x,-finish.z)+(narrow && !j ? b.portraitYaw??0 : 0)-yaw;
            // On the garden descent look back towards the veranda, away
            // from the maple on the opposite bank. Both arcs are near 180°.
            const turn=atan2(sin(delta),cos(delta));
            let pan=yaw+t*(name==='rurikoin' && i===3 && turn>0 ? turn-2*PI : turn);
            const arc=4*t*(1-t);
            let tilt=lerp(pitch,Math.asin(finish.y),t);
            if (lake) {
                // Follow the bank on the return. Open the lens for nearby
                // masonry, then level the horizon before revealing Fuji.
                // Time the long pan independently of distance, so the
                // rail and the pan do not both peak as we reach the creek.
                const sweep=phase+.12*sin(PI*phase);
                pan+=moves[i].pan*(i===1 ? sin(PI*sweep)**2 : arc);
                tilt-=arc*moves[i].tilt;
            } else tilt-=arc*(i>=2?.21:.064);
            target.set(-sin(pan)*cos(tilt),sin(tilt),-cos(pan)*cos(tilt)).add(eye);
            const lift=narrow ? views[0].portraitLift??(spring?8:0) : 0;
            return lerp(a.fov+(!i?lift:0)-.72*drift,b.fov+(!j?lift:0),t)+arc*(lake ? moves[i].widen : 3);
        }
    };
}
