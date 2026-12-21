import * as T from 'three';
import { crane } from './crane.js?v=110';

const { clamp, damp, lerp } = T.MathUtils;
const sector = x => Math.floor(x/4);
const hash = (x, z) => x*65536+z;

export function obstacles(w) {
    const grid = new Map();
    w.block = (x,z,width,depth,low=-Infinity,high=Infinity) => {
        const l=x-width/2, r=x+width/2, front=z-depth/2, back=z+depth/2;
        const box = { l, r, front, back, low, high };
        for (let i=sector(l-.28); i<=sector(r+.28); i++)
            for (let j=sector(front-.28); j<=sector(back+.28); j++) {
                const id = hash(i,j);
                if (!grid.has(id)) grid.set(id,[]);
                grid.get(id).push(box);
            }
    };
    return (x,y,z,fly,pad=0) => {
        const nearby = grid.get(hash(sector(x),sector(z)));
        if (!nearby) return false;
        const foot = y-(fly ? .105 : 1.26)-pad;
        const head = y+.105+pad;
        const radius = (fly ? .115 : .205)+pad;
        return nearby.some(b=>foot<b.high && head>b.low &&
            x>b.l-radius && x<b.r+radius && z>b.front-radius && z<b.back+radius);
    };
}

export function navigation(camera, spec, blocked, input, spring, rail) {
    let fly, yaw, pitch, focus, framed, walking=false, motion=null;
    let cursor=0;
    const eye=camera.position, target=new T.Vector3();
    const boosting=()=>input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    const occupied=(x,y,z,airborne)=>blocked(x,y,z,airborne) || !!spec.occupied?.(x,y,z);
    const safe=({x,y,z},pad=0)=>y<=spec.ceiling && y>=spec.ground(x,z,y)+.14+pad && !blocked(x,y,z,true,pad);
    camera.rotation.order='YXZ';
    function orient() {
        camera.rotation.set(pitch,yaw,0);
        camera.updateProjectionMatrix();
    }
    function preset(index) {
        const view=spec.views[index], to=new T.Vector3(...view.eye);
        const dir=target.fromArray(view.at).sub(to).normalize();
        const narrow=camera.aspect<.8;
        return {index,to,fly:!!view.fly,
            yaw:Math.atan2(-dir.x,-dir.z)+(narrow ? view.portraitYaw ?? 0 : 0),
            pitch:Math.asin(dir.y),
            fov:view.fov+(narrow ? view.portraitLift ?? (spring && !index ? 8 : 0) : 0)};
    }
    function arrive(end) {
        motion=null;
        if (end.index!==undefined) {
            cursor=end.index/4;
            spec.onView?.(end.index);
        }
        framed=end.index;
        fly=end.fly;
        walking=false;
        eye.copy(end.to);
        yaw=end.yaw;
        pitch=end.pitch;
        camera.fov=focus=end.fov;
        orient();
    }
    arrive(preset(0));

    // The displayed pose is also the manual pose. Keep it airborne when
    // interrupted mid-shot, even if the destination would have been on foot.
    function interrupt() {
        if (!motion) return;
        if (motion.type==='arc' || motion.type==='tour') input.moved();
        motion=null;
        focus=camera.fov;
        walking=false;
        input.changed();
    }
    function moveTo(end) {
        const progress=motion?.type==='tour' ? motion.u : null;
        interrupt();
        const distance=eye.distanceTo(end.to);
        const turn=end.yaw-yaw;
        const angle=Math.atan2(Math.sin(turn),Math.cos(turn));
        end.yaw=yaw+angle;
        if (distance<1e-6 && Math.abs(angle)<1e-6 && Math.abs(pitch-end.pitch)<1e-6 &&
            Math.abs(camera.fov-end.fov)<1e-6) return arrive(end);
        let path=!input.reduced && (rail.connect(eye,end.index,safe) ||
            crane(eye.clone(),end.to,safe,rail,progress));
        if (!path && progress!==null && end.index!==undefined && !input.reduced)
            path=rail.between(progress,end.index/4);
        if (!path) {
            // A free flight can start under a closed roof.
            input.dissolve();
            arrive(end);
            return;
        }
        // Give a reverse angle time to turn, even across a short bridge.
        const duration=Math.max(clamp(1.12+distance*.006,1.12,2.4),Math.abs(angle)*.78);
        motion={type:'arc',path,end,yaw,pitch,fov:camera.fov,u:0,duration};
        framed=undefined; walking=false;
        fly=true;
    }
    function follow(p) {
        const u=cursor=p.u;
        const index=rail.act(u);
        if (index!==p.index) {
            input.act(index);
            p.index=index;
        }
        const lens=rail.sample(u,eye,target,camera.aspect<.8,spring);
        target.sub(eye).normalize();
        const mix=T.MathUtils.smoothstep(p.elapsed,0,.72);
        const origin=mix<1 ? p.yaw : yaw;
        const turn=Math.atan2(-target.x,-target.z)-origin;
        yaw=origin+Math.atan2(Math.sin(turn),Math.cos(turn))*mix;
        pitch=lerp(p.pitch,Math.asin(target.y),mix);
        camera.fov=focus=lerp(p.fov,lens,mix);
        orient();
    }
    function animate(dt) {
        const p=motion;
        // The connector back from free flight is part of the tour too.
        if (p.type==='tour' || p.resume!==undefined) dt=rail.step(dt,boosting());
        if (p.type==='tour') {
            p.elapsed+=dt;
            // Land exactly on a shot boundary even when repeated additions
            // end a few ulps short (e.g. 0.4999999999999992).
            const value=p.u+dt/rail.duration;
            const boundary=Math.round(value*4)/4;
            const next=Math.abs(value-boundary)<1e-12 ? boundary : value;
            if (input.series && p.u<rail.finale && next>=rail.finale) {
                p.u=rail.finale;
                follow(p);
                input.tourEnd();
            } else {
                p.u=next%1;
                follow(p);
            }
            return;
        }
        p.u=Math.min(1,p.u+dt/p.duration);
        const t=T.MathUtils.smootherstep(p.u,0,1);
        if (p.type==='entry') {
            camera.fov=lerp(p.fov,focus,t);
            if (p.u===1) motion=null;
        } else {
            p.path.getPoint(t,eye);
            yaw=lerp(p.yaw,p.end.yaw,t);
            pitch=lerp(p.pitch,p.end.pitch,t);
            camera.fov=lerp(p.fov,p.end.fov,t);
            if (p.u===1) {
                arrive(p.end);
                if (p.resume!==undefined) startTour(p.resume);
                else input.changed();
                return;
            }
        }
        orient();
    }
    function startTour(u) {
        framed=undefined; walking=false;
        fly=true;
        motion={type:'tour',u,elapsed:0,fov:camera.fov,pitch,yaw};
        follow(motion);
        input.changed();
    }
    const update = dt => {
        if (motion) return animate(dt);
        const keys = input.keys;
        const has = (...codes)=>codes.some(c=>keys.has(c)) ? 1 : 0;
        const fwd = has('KeyW','ArrowUp')-has('KeyS','ArrowDown')-input.stick.y;
        const side = has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+input.stick.x;
        const rise = has('KeyE','Space')-has('KeyQ','ControlLeft','ControlRight');
        const speed = fly ? (spec.flightSpeed?.(eye) ?? (spring ? 11 : 6.4)) : 2.75;
        const distance = speed * (boosting() ? (fly ? 2.8 : 2.05) : 1) * dt;
        const travel = distance / Math.max(1,Math.hypot(fwd,side));
        let dx = (side*Math.cos(yaw)-fwd*Math.sin(yaw))*travel;
        let dz = (-side*Math.sin(yaw)-fwd*Math.cos(yaw))*travel;
        // Ease out only the outward component. Turning along a distant ridge
        // or flying back toward the lake keeps full steering and speed.
        if (fly && spec.flightMargin) {
            const r = Math.hypot(eye.x,eye.z);
            if (r>spec.radius-spec.flightMargin) {
                const outward = Math.max(0,dx*eye.x+dz*eye.z)/(r*r);
                const brake = outward*T.MathUtils.smoothstep(r,spec.radius-spec.flightMargin,spec.radius);
                dx-=eye.x*brake;
                dz-=eye.z*brake;
            }
        }
        const dy = fly ? rise*distance*.75 : 0;
        if (dx||dz||dy) {
            if (framed===0 && (spring || spec.walkFov) && focus<40) focus=spec.walkFov ?? 55;
            framed=undefined;
            walking = true;
            input.moved();
        }
        function move(x,z) {
            if (x*x+z*z>spec.radius*spec.radius) return;
            const floor=spec.ground(x,z,eye.y);
            if (!fly && spec.walkable && !spec.walkable(x,z)) return;
            if (!fly && Math.abs(floor-spec.ground(eye.x,eye.z,eye.y))>.49) return;
            if (fly && floor>eye.y-.14) return;
            if (occupied(x,fly ? eye.y : floor+1.58,z,fly)) return;
            eye.x=x;
            eye.z=z;
        }
        // Sweep in substeps smaller than a baluster, sliding along the free axis.
        const count=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))/.085));
        if (walking) for (let i=0; i<count; i++) {
            if (dy) {
                const next = Math.min(eye.y+dy/count,spec.ceiling);
                if (next>spec.ground(eye.x,eye.z,next)+.17 && !occupied(eye.x,next,eye.z,true)) eye.y=next;
            }
            if (dx) move(eye.x+dx/count,eye.z);
            if (dz) move(eye.x,eye.z+dz/count);
        }
        if (walking && !fly) {
            const y = spec.ground(eye.x,eye.z,eye.y)+1.58;
            eye.y = clamp(damp(eye.y,y,13,dt),y-.48,y+.31);
        }
        camera.fov = damp(camera.fov,focus,9,dt);
        orient();
    };
    return {
        update, interrupt, resetSpeed:rail.resetSpeed,
        get fly(){return fly;},
        get motion(){return motion?.type ?? null;},
        get tour(){return motion?.type==='tour' ? motion.u : motion?.resume ?? null;},
        get act(){return motion?.index ?? motion?.end?.index ?? null;},
        duration:rail.duration,
        resize(previousAspect) {
            if ((previousAspect<.8)===(camera.aspect<.8)) return;
            const index=motion?.end?.index ?? framed;
            const view=spec.views[index];
            if (index!==0 && view?.portraitLift==null && view?.portraitYaw==null) return;
            if (motion?.end?.index!==undefined) {
                motion.end=preset(index);
                const turn=motion.end.yaw-motion.yaw;
                motion.end.yaw=motion.yaw+Math.atan2(Math.sin(turn),Math.cos(turn));
            } else {
                focus=camera.fov=preset(index).fov;
                if (motion?.type==='entry') motion.fov=focus*1.023;
                yaw+=(camera.aspect<.8 ? 1 : -1)*(view.portraitYaw ?? 0);
                orient();
            }
        },
        settle() {
            if (input.reduced) return;
            camera.fov=focus*1.023;
            motion={type:'entry',fov:camera.fov,duration:2.2,u:0};
            orient();
        },
        play() {
            rail.prepare(safe,crane);
            // Preserve the frame being shown, including a paused tour or a
            // partially completed button move. Never rewind the traffic clock.
            if (motion?.type==='arc' && motion.end.index!==undefined) {
                motion.resume=motion.end.index/4;
                input.changed();
                return;
            }
            const to=new T.Vector3();
            rail.sample(cursor,to,target);
            if (eye.distanceToSquared(to)<1e-10) return startTour(cursor);
            // After free flight, join the nearest reachable section. Test
            // the connector with the same padded lens as a manual crane.
            const options=rail.nearest(eye);
            for (const u of options) {
                const fov=rail.sample(u,to,target,camera.aspect<.8,spring);
                const path=crane(eye.clone(),to,safe,rail);
                if (!path) continue;
                const dir=target.sub(to).normalize();
                const turn=Math.atan2(-dir.x,-dir.z)-yaw;
                const end={fly:true,to,yaw:yaw+Math.atan2(Math.sin(turn),Math.cos(turn)),pitch:Math.asin(dir.y),fov};
                motion={type:'arc',path,end,pitch,yaw,fov:camera.fov,u:0,resume:u,
                    duration:clamp(.64+eye.distanceTo(to)*.026,.64,2.7)};
                framed=undefined; walking=false;
                fly=true;
                input.act(rail.act(u));
                input.changed();
                return;
            }
            // A sealed interior has no continuous direct exit.
            input.dissolve();
            arrive(preset(Math.floor(cursor*4)));
            startTour(cursor);
        },
        snap(index) { arrive(preset(index)); },
        goto(index) { moveTo(preset(index)); },
        turn(dx,dy,span) {
            interrupt();
            const step = Math.PI / span * clamp(camera.fov/54,.55,1.4);
            yaw-=dx*step;
            pitch=clamp(pitch-dy*step,-1.565,1.565);
            orient();
            input.moved();
        },
        zoom(delta) {
            interrupt();
            // An authored view may reframe on rotation. A manual lens stays put.
            framed=undefined;
            focus=clamp(focus*Math.exp(clamp(delta,-500,500)*.0011),15,89);
            input.moved();
        },
        toggle() {
            if (fly) {
                // Land on the nearest accessible patch beside the canopy, desk or pond.
                const origin=spec.landingPoint?.(eye.x,eye.z) ?? eye;
                const limit=spec.landingRadius ?? 6;
                for (let ring=0;;ring++) {
                    // Search coarsely beyond the immediate bank so F can land
                    // on a beach even when the camera is over open water.
                    const radius=ring<=30 ? .2*ring : 6+(ring-30)*1.5;
                    if (radius>limit) break;
                    const n=Math.min(181,1+ring*6);
                    for (let i=0;i<n;i++) {
                        const a=yaw+i*2*Math.PI/n;
                        const x=origin.x-radius*Math.sin(a),z=origin.z-radius*Math.cos(a);
                        if (x*x+z*z>spec.radius*spec.radius) continue;
                        if (spec.walkable && !spec.walkable(x,z)) continue;
                        const y=(spec.landingGround ?? spec.ground)(x,z,eye.y)+1.58;
                        if (occupied(x,y,z,false)) continue;
                        input.moved();
                        moveTo({to:new T.Vector3(x,y,z),fly:false,yaw,pitch,fov:camera.fov});
                        return;
                    }
                }
                interrupt();
                return;
            }
            interrupt();
            fly=true;
            walking=true;
            input.moved();
        }
    };
}
