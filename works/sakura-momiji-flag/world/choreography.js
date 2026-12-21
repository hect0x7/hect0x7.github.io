import { LineCurve3, QuadraticBezierCurve3, CubicBezierCurve3, Vector3, MathUtils } from 'three';

const {lerp,clamp}=MathUtils;
const {sin,cos,atan2,PI}=Math;

// Only obstructed sightlines need control points. Keys are the two button
// numbers in ascending order. Reverse trips retrace the same clear passage.
const bends={
    // Swing out over open water for the reverse angle. Enter and leave
    // the greenway below the blossom arch, then climb above the channel.
    chidorigafuchi:{
        12:[[-14,4.4,12]],
        13:[[-15,8.2,-1.5]],
        14:[[-6,23,-30],[-125,34,-89]],
        23:[[-9,5.2,13],[-18,8.7,-.5]],
        24:[[7,28,-52]],
        34:[[0,8.1,0],[10,32,-29]]
    },
    funakawa:{34:[[-79.065,30.422,34.748]]},
    sumaura:{12:[[-28.988,50.087,-4.303]],13:[[-15.553,53.891,-1.404]],23:[[-44.23,38.684,-7.202]]},
    yoshino:{12:[[2.373,25.823,62.6]],13:[[-4.685,19.844,45.8]],23:[[-4.029,2.415,17.122]]},
    kawaguchi:{13:[[-4.65,3.74,6.605]],23:[[2.209,3.225,-.936]]},
    // World coordinates. Stay above the lookout and stair rails on 13,
    // leave the stage level before descending past the front rail on 23,
    // and rise beside the valley maple before drifting east on 34.
    kiyomizu:{
        13:[[25,19,32]],
        23:[[-4,17.58,23],[1,12.7,23]],
        34:[[7,46,99]]
    },
    // Thread the two openings under the gallery eaves.
    rurikoin:{
        13:[[2.351,4.869,.203],[5.746,5.072,-3.075]],
        14:[[2.871,4.95,-10.372]],23:[[1.047,5.368,-6.65]],24:[[3.908,10.99,-10.468]]
    },
    arashiyama:{12:[[18.048,41.774,1.864],[19.474,17.513,6.687]],13:[[15.728,42.393,5.412]]},
    // The second view is inside the covered walkway. Exit between
    // columns at eye level before rising over the shrine.
    miyajima:{
        12:[[22.051,9.739,65.386],[-14.012,3.053,27.126]],
        13:[[43.185,2.851,61.376]],14:[[-4.016,55.486,-10.376]],
        23:[[-20.284,3.125,25.123],[15.557,4.254,61.494]],
        24:[[-21.976,2.849,24.468],[-47.949,28.459,-53.796]]
    }
};

// Sinusoidal ramps join each hold with zero velocity and acceleration.
function ease(t) {
    const ramp=.32, s=Math.min(t,1-t);
    const v=s<ramp ? (s-ramp/PI*sin(PI*s/ramp))*.5 : s-ramp*.5;
    // Cancellation in s - sin(s) can produce a tiny negative near a knot.
    const distance=Math.max(0,v)/(1-ramp);
    return t<.5 ? distance : 1-distance;
}

export function createTour(name,views) {
    const lake=name==='kawaguchi';
    const hold=lake ? 2.1 : 1.7, flight=lake ? 5.4 : 3.1, beat=hold+flight;
    const eyes=views.map(v=>new Vector3(...v.eye));
    const paths=new Map();
    function route(i,j) {
        const key=10*(Math.min(i,j)+1)+Math.max(i,j)+1;
        if (!paths.has(key)) {
            const a=eyes[Math.min(i,j)], b=eyes[Math.max(i,j)];
            const [p,q]=(bends[name]?.[key]??[]).map(v=>new Vector3(...v));
            const curve=q ? new CubicBezierCurve3(a,p,q,b) :
                p ? new QuadraticBezierCurve3(a,p,b) : new LineCurve3(a,b);
            curve.arcLengthDivisions=1024;
            paths.set(key,curve);
        }
        const curve=paths.get(key);
        // The temple bends are timed directly in the Bézier parameter so
        // the C2 easing never crosses a piecewise-linear length lookup.
        const sample=name==='kiyomizu' ? curve.getPoint : curve.getPointAt;
        return {getPoint:(t,out)=>sample.call(curve,i<j ? t : 1-t,out),curve};
    }
    const stage=eyes.map((_,i)=>route(i,(i+1)%4));
    // GLB obstacles finish loading after createTour. Validate on first use,
    // when manual and automatic transitions see the same collision grid.
    function clear({curve},safe) {
        // Sweep by distance regardless of the playback speed or direction.
        const probe=new Vector3();
        const count=Math.max(1,Math.ceil(curve.getLength()/.04));
        for (let k=0;k<=count;k++)
            if (!safe(curve.getPointAt(k/count,probe),.023)) return false;
        return true;
    }
    let prepared=false;
    const duration=4*beat, direction=new Vector3();
    const act=u=>Math.min(3,Math.floor(4*u));
    let speed=1;
    return {
        connect(eye,j,safe) {
            if (j===undefined) return null;
            const i=eyes.findIndex(p=>p.distanceToSquared(eye)<1e-12);
            if (i<0 || i===j) return null;
            const path=route(i,j);
            return clear(path,safe) ? path : null;
        },
        prepare(safe,detour) {
            if (prepared) return;
            for (const [i,path] of stage.entries()) {
                if (clear(path,safe)) continue;
                const alternative=detour(eyes[i],eyes[(i+1)%4],safe);
                if (alternative) stage[i]=alternative;
            }
            prepared=true;
        },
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
            // Hold the exact authored frame. One eased progress value drives
            // position, shortest pan, tilt and lens, easing to rest at both ends.
            const time=u*duration-i*beat;
            const t=ease(clamp((time-hold)/flight,0,1));
            stage[i].getPoint(t,eye);
            // Pan on the short arc about the horizon. Interpolating world
            // targets directly can flip the camera when a landmark passes it.
            const a=views[i], b=views[j];
            const start=direction.fromArray(a.at).sub(eyes[i]).normalize();
            const yaw=atan2(-start.x,-start.z)+(narrow ? a.portraitYaw??0 : 0);
            const pitch=Math.asin(start.y);
            const finish=direction.fromArray(b.at).sub(eyes[j]).normalize();
            const delta=atan2(-finish.x,-finish.z)+(narrow ? b.portraitYaw??0 : 0)-yaw;
            const pan=yaw+t*atan2(sin(delta),cos(delta));
            const tilt=lerp(pitch,Math.asin(finish.y),t);
            target.set(-sin(pan)*cos(tilt),sin(tilt),-cos(pan)*cos(tilt)).add(eye);
            const liftA=narrow ? a.portraitLift??(spring&&!i?8:0) : 0;
            const liftB=narrow ? b.portraitLift??(spring&&!j?8:0) : 0;
            return lerp(a.fov+liftA,b.fov+liftB,t);
        }
    };
}
