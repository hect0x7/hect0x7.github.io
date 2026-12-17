import { Vector3, QuadraticBezierCurve3, CatmullRomCurve3 } from 'three';

// Test the actual curve, including both ends. Bound steps by the fastest
// part of the Bézier, so steep take-offs don't skip a thin rail or lintel.
function direct(from,to,safe) {
    const sample=new Vector3();
    const offset=to.clone().sub(from);
    const side=new Vector3(offset.z,0,-offset.x).normalize();
    const distance=offset.length();
    const arm=Math.min(5,distance*.065);
    const bow=Math.min(2.8,distance*.036);
    const curve=new QuadraticBezierCurve3(from,new Vector3(),to);
    function clear(lift,swing) {
        const mid=curve.v1.lerpVectors(from,to,.5).addScaledVector(side,2*swing);
        mid.y+=2*lift;
        const n=Math.max(1,Math.ceil(2*Math.max(mid.distanceTo(from),mid.distanceTo(to))/.045));
        // Each sample covers half a step in every direction, including
        // grazing contacts where a corner only clips the lens briefly.
        for (let i=0;i<=n;i++) if (!safe(curve.getPoint(i/n,sample),.023)) return false;
        return true;
    }
    // A clear sightline needs neither a crane lift nor a lateral sweep.
    for (const lift of [0,arm*.3,arm,arm*2,arm*4,arm*7,arm*12]) {
        for (const swing of [0,bow,-bow,3*bow,-3*bow]) {
            if (clear(lift,swing)) return curve;
        }
    }
    return null;
}

// Under a bridge or inside the gallery, the nearest clear exit is often
// just ahead or behind on the rail itself. Round the join, then validate
// the resulting spline again since rounding can cut across an inside post.
export function crane(from,to,safe,rail,progress=null) {
    const arc=direct(from,to,safe);
    if (arc || progress===null) return arc;
    const p=new Vector3(), aim=new Vector3();
    for (const step of [.045,.09,.15,.23,.32]) for (const sign of [1,-1]) {
        const exit=progress+sign*step;
        if (exit<0 || exit>1) continue;
        rail.sample(exit,p,aim);
        const tail=direct(p,to,safe);
        if (!tail) continue;
        const points=[from];
        const count=Math.ceil(step*56);
        for (let i=1;i<count;i++) {
            const point=new Vector3();
            rail.sample(progress+sign*step*i/count,point,aim);
            points.push(point);
        }
        points.push(...tail.getPoints(Math.max(4,Math.ceil(tail.getLength()/2))));
        const bend=new CatmullRomCurve3(points);
        const n=Math.ceil(bend.getLength()/.022);
        let clear=true;
        for (let i=0;i<=n;i++) {
            if (!safe(bend.getPointAt(i/n,p),.023)) { clear=false; break; }
        }
        if (clear) return {getPoint:(t,out)=>bend.getPointAt(t,out)};
    }
    return null;
}
