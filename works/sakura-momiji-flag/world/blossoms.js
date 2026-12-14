// Two tiers of flowering wood. Paint at texture resolution once, independently
// of the scene RNG. Only the CPU image is shared between visits.
let sheet;
export function blossomAtlas(original) {
    if (sheet) return sheet;
    const tile=1536;
    sheet=document.createElement('canvas');
    sheet.width=sheet.height=2*tile;
    const ctx=sheet.getContext('2d',{willReadFrequently:true});
    const {width,height}=original;
    // Keep the distant thicket and conifer cells below the flowering shoots.
    ctx.drawImage(original,0,height/2,width,height/2,0,tile,2*tile,tile);
    ctx.scale(tile/1000,tile/1000);
    ctx.lineCap='round';
    let seed=7113;
    const rand=(a,b)=>a+(b-a)*(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const {cos,sin,PI}=Math;
    const rgb=(r,g,b)=>`rgb(${r},${g},${b})`;
    function stroke(color,weight,x,y,u,v) {
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(u,v);
        ctx.strokeStyle=color;
        ctx.lineWidth=weight;
        ctx.stroke();
    }
    function oval(x,y,r,h,fill) {
        ctx.fillStyle=fill;
        ctx.beginPath();
        ctx.ellipse(x,y,r,h,0,0,2*PI);
        ctx.fill();
    }
    // Cupped, notched petals. The two sides of a fold catch different
    // amounts of skylight. Veins converge on the carmine throat.
    const petals=[
        new Path2D('M0 3 C-18 -19 -53 -39 -48 -76 Q-42 -108 -13 -101 L-2 -89 Q8 -109 29 -101 C66 -83 46 -31 0 3'),
        new Path2D('M0 2 C-25 -23 -52 -65 -36 -88 Q-15 -109 2 -93 Q28 -117 40 -91 C57 -73 34 -25 0 2'),
        new Path2D('M0 3 Q-58 -58 -38 -89 Q-25 -108 -5 -99 L3 -88 Q14 -103 28 -96 C69 -75 35 -27 0 3')
    ];
    function flower(x,y,r,depth) {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(rand(-PI,PI));
        const tilt=rand(.41,1);
        ctx.scale(.01*r,.01*r*tilt);
        const lit=rand(.79,1.06)+depth*.24;
        const pink=rand(-6,11),sun=rand(0,2*PI);
        for (let k=0;k<5;k++) {
            ctx.rotate(PI*.4);
            ctx.save();
            ctx.rotate(rand(-.11,.11));
            ctx.scale(rand(.86,1.1),rand(.81,1.06));
            const petal=petals[Math.floor(rand(0,3))];
            const angle=2*PI*k/5+sun;
            const l=lit*(rand(.88,1.06)+.098*cos(angle));
            const wash=ctx.createLinearGradient(0,0,35*sin(angle),-95);
            wash.addColorStop(0,rgb(144*l,28*l,45*l));
            wash.addColorStop(.17,rgb(216*l,(130-pink)*l,152*l));
            wash.addColorStop(.43,rgb(247*l,(227-pink)*l,(234-pink*.5)*l));
            wash.addColorStop(.85,rgb(260*l,(255-pink)*l,256*l));
            wash.addColorStop(1,rgb(273*l,268*l,264*l));
            ctx.fillStyle=wash;
            ctx.fill(petal);
            ctx.fillStyle='rgba(110,54,79,.12)';
            ctx.beginPath();
            ctx.moveTo(-2,-89);
            ctx.bezierCurveTo(-22,-63,18,-45,0,-6);
            ctx.quadraticCurveTo(23,-54,-2,-89);
            ctx.fill();
            ctx.strokeStyle='rgba(114,73,86,.31)';
            ctx.lineWidth=1.8;
            ctx.stroke(petal);
            for (let j=-3;j<=3;j++) {
                ctx.beginPath();
                ctx.moveTo(0,-9);
                ctx.quadraticCurveTo(j*4,-32,j*10+rand(-4,4),rand(-85,-54));
                ctx.strokeStyle=j%2 ? 'rgba(154,48,79,.31)' : 'rgba(255,245,228,.44)';
                ctx.lineWidth=rand(.8,2.1);
                ctx.stroke();
            }
            ctx.restore();
        }
        oval(0,0,10,10,'#77253a');
        for(let k=0;k<16;k++) {
            ctx.rotate(2.4);
            const length=rand(13,33),x=rand(-6,6);
            stroke('#fff2d2',1.69,0,-4,x,-length);
            oval(x,-length,3.2,4.6,'#944a29');
            oval(x,-length-1.3,2.64,3,'#ffcc52');
        }
        ctx.restore();
    }
    function twig(a,b,r) {
        const [x,y]=a,[u,v]=b;
        const n=Math.ceil(Math.hypot(x-u,y-v)/36);
        const path=[a];
        let px=x,py=y;
        for(let i=1;i<=n;i++) {
            const t=i/n, bend=sin(t*PI), d=r*(1-.44*t)*rand(.85,1.15);
            const q=x+(u-x)*t+bend*rand(-9,9);
            const h=y+(v-y)*t+bend*rand(-12,12);
            stroke('#352128',d,px,py,q,h);
            stroke('#583d39',d*.6,px-d*.11,py,q-d*.12,h);
            stroke('#82584b',d*.17,px-d*.27,py,q-d*.16,h);
            if(i!==n && rand(0,1)<.44) {
                const s=rand(-1,1);
                stroke('#45252a',d*.41,q,h,q+16*s,h-16);
                oval(q+16*s,h-16,d*.48,d*.73,'#782c36');
            }
            px=q;py=h;
            path.push([q,h]);
        }
        return path;
    }
    function fan(radius,tips) {
        const flowers=[];
        const joints=[[500,992],[488,819],[534,686],[495,523],[523,381],[492,237]];
        const stem=joints.map((p,i)=>i ? twig(joints[i-1],p,16-1.7*i) : []);
        for(const [x,y,index] of tips) {
            const section=stem[index];
            const start=section[Math.floor(rand(section.length*.42,section.length))];
            const crook=[x*.61+start[0]*.39+rand(-25,25),y*.56+start[1]*.44+rand(-38,38)];
            twig(start,crook,radius*.164);
            twig(crook,[x,y],radius*.119);
            const phase=rand(0,PI*2);
            const n=radius>40 ? 5 : 8;
            for(let i=0;i<n+1;i++) {
                const a=phase+i*2.4;
                const reach=radius*(i===0 ? .25 : rand(1.02,1.94));
                const u=x+cos(a)*reach,v=y+sin(a)*reach;
                stroke('#702f30',radius*.058,x,y,u,v);
                if(i<n) {
                    flowers.push([u,v,radius*rand(.69,1.13),rand(-.41,.56)]);
                } else {
                    ctx.save();
                    ctx.translate(u,v);
                    ctx.rotate(a-PI/2);
                    const bud=ctx.createLinearGradient(-.17*radius,0,.16*radius,0);
                    bud.addColorStop(0,'#973446');
                    bud.addColorStop(.36,'#ffced2');
                    bud.addColorStop(1,'#bf4055');
                    oval(0,0,.156*radius,.29*radius,'#702739');
                    oval(0,radius*.125,.164*radius,.236*radius,bud);
                    stroke('#822432',radius*.035,-.14*radius,-.06*radius,-.057*radius,.14*radius);
                    ctx.restore();
                }
            }
        }
        flowers.sort((a,b)=>a[3]-b[3]);
        for(const args of flowers) flower(...args);
    }
    fan(51,[
        [247,735,1],[714,801,1],[579,650,1],[831,582,2],[310,537,2],
        [168,366,3],[465,405,3],[673,447,3],[815,265,4],[604,167,4],[352,197,5]
    ]);
    ctx.translate(1000,0);
    fan(31,[
        [211,819,1],[341,718,1],[683,832,1],[816,744,1],[465,617,1],
        [133,641,2],[295,553,2],[593,717,2],[685,583,2],[867,561,2],
        [172,459,3],[413,442,3],[545,512,3],[605,374,3],[755,443,3],
        [885,327,3],[255,312,4],[128,224,4],[376,283,4],[500,281,4],
        [731,263,4],[639,117,5],[420,143,5],[273,135,5],[562,187,5]
    ]);
    return sheet;
}
