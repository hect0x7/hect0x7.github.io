import * as T from 'three';

// Project the local textures in metres, independently on every face of the
// instanced boxes. Keep joinery and brick courses the same size on short and
// long buildings. Filter the joints to their mean colour in oblique views.
export function finish(w, name, color, detail = '') {
    const mat = new T.MeshLambertMaterial({map:w.texture(name,1,1,true), color});
    if(detail===lattice) {
        mat.normalMap=w.texture('wood-n',3,1);
        mat.normalScale=new T.Vector2(.56,.38);
    }
    mat.customProgramCacheKey = () => name + detail;
    mat.onBeforeCompile = shader => {
        const varyings = 'varying vec2 metres, originUV;\n';
        shader.vertexShader = varyings + shader.vertexShader.replace('#include <uv_vertex>', `
            #include <uv_vertex>
            vec3 size = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
            vec2 face = abs(normal.x)>.5 ? size.zy : abs(normal.z)>.5 ? size.xy : size.xz;
            metres = uv * face;
            vec3 p = instanceMatrix[3].xyz;
            originUV = fract(vec2(dot(p,vec3(.581,.759,.213)),dot(p,vec3(.435,.154,.748))));
            ${name==='wood' ? 'if(face.y<.32 && face.x>face.y) metres=metres.yx;' : ''}
        `);
        shader.fragmentShader = varyings + `
            float tintAt(vec2 p){
                vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
                h+=dot(h,h.yzx+33.33);
                return fract((h.x+h.y)*h.z);
            }
            float joints(vec2 p, vec2 width){
                vec2 aa=max(vec2(.0001),.55*fwidth(p));
                vec2 f=smoothstep(width-aa,width+aa,abs(fract(p)-.5));
                vec2 edge=mix(f,1.-width*2.,smoothstep(vec2(.1),vec2(.45),aa));
                return max(edge.x,edge.y);
            }
        ` + shader.fragmentShader.replace('#include <map_fragment>', `
            vec3 grain=texture2D(map,metres*vec2(${name==='wood' ? '1.31,.29' : '.68,.68'})+originUV).rgb;
            diffuseColor.rgb*=grain*(.88+.24*originUV.y);
            ${detail}
        `);
    };
    return mat;
}

// Stretcher and header courses, with individual fired faces and worn mortar.
export const masonry = `
    vec2 p=metres+vec2(originUV.x*7.,0.)+.0036*(grain.rb-.5);
    p.y/=.079;
    float header=mod(floor(p.y),2.);
    p.x=p.x*(1.+header)/.225+.42*header;
    float variation=tintAt(floor(p))-.5;
    variation*=1.-smoothstep(.36,1.4,fwidth(metres.y)*12.);
    diffuseColor.rgb*=vec3(1.+.55*variation,1.+.84*variation,1.+.94*variation);
    float joint=joints(p,vec2(.48-.019*header,.443));
    diffuseColor.rgb=mix(diffuseColor.rgb,grain*vec3(.43,.40,.36),.85*joint);
`;
const blocks = `
    vec2 p=metres/vec2(1.12,.374);
    p.x+=floor(p.y)*.5;
    diffuseColor.rgb*=(.85+.28*tintAt(floor(p)))*(1.-.53*joints(p,vec2(.494,.485)));
`;
const planks = `
    vec2 p=metres/vec2(.176,4.);
    float board=tintAt(vec2(floor(p.x),originUV.y));
    float groove=joints(p,vec2(.472,.5));
    diffuseColor.rgb*=(.71+.65*board)*(1.-.77*groove)*(.64+.36*smoothstep(.0,.65,metres.y));
    diffuseColor.rgb*=1.-.39*smoothstep(.8,1.,vMapUv.y);
`;
const kawara = `
    vec2 p=metres/vec2(.229,.254);
    float wave=sin(p.y*6.28318)*(1.-smoothstep(.18,.84,fwidth(p.y)));
    float lip=joints(p,vec2(.455,.485));
    diffuseColor.rgb*=(.95+.36*wave+.12*tintAt(floor(p)))*(1.-.56*lip);
`;
const panes = `
    vec2 p=vMapUv*vec2(4.,6.);
    diffuseColor.rgb*=(.74+.55*tintAt(floor(p)))*(1.-.8*joints(p,vec2(.474)));
    diffuseColor.rgb+=vec3(.048,.063,.076)*smoothstep(.0,1.,vMapUv.y);
`;
const lattice = `
    vec2 p=metres/vec2(.082,.49);
    float frame=joints(p,vec2(.335,.467));
    diffuseColor.rgb=mix(diffuseColor.rgb,grain*vec3(.128,.081,.053),frame);
    float occlusion=1.-.36*joints(p,vec2(.284,.433));
    diffuseColor.rgb*=occlusion;
    diffuseColor.rgb*=(.67+.36*originUV.x)*(1.-.4*smoothstep(.74,1.,vMapUv.y));
`;

// The triangular gables and the cedar balls use the same lifetime as the
// engine's box batches. No retained scene or material between visits.
function ornaments(w, geometry, material) {
    let batch;
    const transform = new T.Object3D();
    return (x,y,z,width,height,depth,tint) => {
        if (!batch || batch.count===64) {
            batch=new T.InstancedMesh(geometry,material,64);
            batch.count=0;
            batch.castShadow=batch.receiveShadow=true;
            w.scene.add(batch);
        }
        transform.position.set(x,y,z);
        transform.scale.set(width,height,depth);
        transform.updateMatrix();
        if (tint) batch.setColorAt(batch.count,new T.Color(tint));
        batch.setMatrixAt(batch.count++,transform.matrix);
    };
}

export function sugidama(w) {
    // A moss-dark core with individual sprigs pointing out of the bundle.
    // Radial normals keep the lighter tips visible against the underside.
    const core=new T.IcosahedronGeometry(.913,4);
    const {position,normal,uv}=core.attributes;
    const p=[...position.array], n=[...normal.array], st=[...uv.array], colors=[];
    for(let i=0;i<position.count;i++) {
        const f=.45+.14*normal.getY(i);
        colors.push(f,f,f);
    }
    core.dispose();
    for(let i=0;i<850;i++) {
        const y=(i+.5)/425-1, a=i*2.399963, r=Math.sqrt(1-y*y);
        const x=Math.cos(a)*r,z=Math.sin(a)*r;
        const flake=Math.sin(a*812);
        for (const s of [-1,1,0]) {
            const length=s?.899:1.04+flake*.06;
            p.push(x*length+s*.069*Math.sin(a), y*length-(s?0:.048),
                z*length-s*.069*Math.cos(a));
            n.push(x,y,z);
            st.push(.5+x*.4,.5+y*.4);
            const f=s?.38:(.87+.18*y)*(1.12+.57*flake);
            colors.push(f*1.16,f,f*.69);
        }
    }
    const ball=new T.BufferGeometry();
    ball.setAttribute('position',new T.Float32BufferAttribute(p,3));
    ball.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    ball.setAttribute('uv',new T.Float32BufferAttribute(st,2));
    ball.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return ornaments(w,ball,new T.MeshLambertMaterial({
        map:w.texture('moss',2,2,true),vertexColors:true,side:T.DoubleSide
    }));
}

// The three strips share one dye pattern. Leave small openings between
// the folds so the wooden doors show through at oblique angles.
export function noren(w) {
    const p=[],st=[],index=[];
    for(let j=0;j<3;j++) for(let row=0;row<4;row++) for(let i=0;i<=9;i++) {
        const u=(j+.02+.96*i/9)/3,v=row/3,k=p.length/3;
        const fold=Math.sin(44*u+v*.65)+.68*Math.sin(19*u-v);
        p.push(v*.024*fold,-v*(.983+.017*Math.cos(u*29)),u-.5);
        st.push(u,1-v);
        if (row && i) index.push(k-11,k-10,k,k,k-1,k-11);
    }
    const cloth=new T.BufferGeometry();
    cloth.setAttribute('position',new T.Float32BufferAttribute(p,3));
    cloth.setAttribute('uv',new T.Float32BufferAttribute(st,2));
    cloth.setIndex(index);
    cloth.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,map:w.texture('paper',1,1,true)});
    mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            vec2 q=(vMapUv-.5)*vec2(2.85,1.);
            float r=length(q);
            float petals=.209+.031*cos(5.*atan(q.x,q.y));
            float crest=smoothstep(.04,.05,r)*(1.-smoothstep(petals-.009,petals,r));
            if(diffuseColor.r>diffuseColor.b){
                float diamond=abs(q.x)+abs(q.y);
                crest=smoothstep(.197,.207,diamond)*(1.-smoothstep(.27,.28,diamond));
            }
            crest+=smoothstep(.284,.297,r)*(1.-smoothstep(.305,.32,r));
            crest+=.6*(1.-smoothstep(.006,.012,abs(vMapUv.y-.055)));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.73,.61),crest);
            diffuseColor.rgb*=1.-.31*smoothstep(.68,1.,vMapUv.y);
        `);
    };
    return ornaments(w,cloth,mat);
}

export function houses(w) {
    const dark=finish(w,'wood',0x493933), door=finish(w,'wood',0x845437,planks);
    const stone=finish(w,'stone',0xbcb1a3), plinth=finish(w,'stone',0xb4aba0,blocks);
    const tile=finish(w,'tile',0x59616a,kawara), ridge=finish(w,'tile',0x455059);
    let brick,glass,cedar,charred,plaster,shoji,slats,curtain,ball;
    const triangle = new T.BufferGeometry();
    triangle.setAttribute('position',new T.Float32BufferAttribute([-4,0,0,4,0,0,0,1,0],3));
    triangle.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,1],2));
    triangle.computeVertexNormals();
    const lime=new T.MeshLambertMaterial({map:w.texture('plaster',1,1,true),side:T.DoubleSide});
    const gable=ornaments(w,triangle,lime);

    // Local x goes into the building from its street front, u follows the
    // canal. All roofs close against the same wall height and gable pitch.
    return (style,side,front,z,length,base=0,variant=0) => {
        const mint=style==='mint', kura=style==='kura';
        const variation=Math.sin(variant*2.52+side*1.6);
        const h=(mint?7.34:kura?6.9:5.37)+variation*(kura?1.07:.42);
        const pitch=mint?.32:kura?.46+.074*variation:.41+.042*variation;
        const half=length/2, floor=mint?1.13:.23, skirt=kura?3.29+.33*variation:2.59;
        const eave=mint?.44:.72, run=4+eave, peak=h+4*pitch;
        const roofLength=length+.52, slope=Math.atan(pitch);
        const X=x=>side*(front+x);
        function put(mat,x,y,u,d,height,width,angle=0) {
            w.box(mat,X(x),base+y,z+u,d,height,width,0,0,angle*side);
        }
        function solid(x,u,d,width,lo,hi) {
            w.block(X(x),z+u,d,width,base+lo,base+hi);
        }
        put(plinth,4,floor/2-.1,0,8.14,floor+.2,length+.14);
        put(stone,4,floor,0,8.21,.13,length+.21);
        if (mint) {
            brick??=finish(w,'stone',0xc36951,masonry);
            glass??=finish(w,'tile',0x43525a,panes);
            put(brick,4,(h+floor)/2,0,8,h-floor,length);
            put(stone,4,4.34,0,8.22,.18,length+.22);
            put(stone,4,h-.12,0,8.39,.29,length+.35);
            put(stone,4,h-.34,0,8.2,.09,length+.2);
        } else {
            cedar??=finish(w,'wood',0x956647);
            charred??=finish(w,'wood',0x544644,planks);
            plaster??=finish(w,'plaster',0xf3f2ef,`
                float wash=texture2D(map,.064*metres+originUV).r;
                diffuseColor.rgb*=(.77+.27*wash)*(1.-.44*smoothstep(.72,1.,vMapUv.y));
            `);
            slats??=finish(w,'wood',0x282321,lattice);
            if (!kura) shoji??=finish(w,'paper',0xdbc9a8,lattice);
            curtain??=noren(w);
            put(charred,4,(skirt+floor)/2,0,8,skirt-floor,length);
            put(plaster,4,(skirt+h)/2,0,7.97,h-skirt,length-.03);
            put(dark,4,skirt+.125,0,8.15,.43,length+.15);
            put(dark,4,h-.13,0,8.17,.29,length+.17);
        }
        solid(4,0,8.42,length+.36,-.28,h);
        for(const end of [-1,1]) {
            gable(X(4),base+h-.06,z+end*(half-.022),1,pitch*4+.16,1);
            const x=4+end*run/2;
            put(tile,x,peak+.083-pitch*run/2,0,run/Math.cos(slope),.19,roofLength,-end*slope);
            put(ridge,4+end*run,h-pitch*eave+.046,0,.13,.235,roofLength+.034);
            for(const d of [-1,1])
                put(mint?stone:dark,x,peak-.03-pitch*run/2,d*(half+.22),
                    run/Math.cos(slope),.23,.12,-end*slope);
            for(let i=0;i<8;i++) {
                const dx=run*i/8;
                solid(4+end*(dx+run/16),0,run/8+.154,roofLength+.12,
                    h-.18-pitch*eave,peak+.22-pitch*dx);
            }
        }
        put(ridge,4,peak+.174,0,.33,.27,length+.64);
        solid(4,0,.33,length+.64,peak-.11,peak+.32);
        // Raised vent ridges on selected brewery roofs. The slatted box
        // intersects both slopes, closing the gap below its own tile cap.
        if (kura && variant%3!==2) {
            const width=length*(.33+.09*variation), u=.067*length*variation;
            put(charred,4,peak+.173,u,1.26,1.04,width);
            for(const sign of [-1,1]) {
                gable(X(4),base+peak+.65,z+u+sign*(width/2-.01),.157,.266,1);
                for(let j=0;j<4;j++)
                    put(dark,4+sign*.665,peak+.073+.161*j,u,.139,.094,width+.024);
                put(tile,4+sign*.428,peak+.767,u,.957,.142,width+.32,-sign*.394);
            }
            put(ridge,4,peak+.982,u,.173,.22,width+.41);
            solid(4,u,1.82,width+.41,peak-.32,peak+1.1);
        }

        const bays=Math.max(3,Math.round(length/(mint?2.96:3.3)));
        const step=(length-.54)/bays;
        const entry=Math.floor(bays/2)+(variant%3===2?-1:0);
        for (const n of [-1,1]) {
            const street=n<0;
            const face=4+n*4;
            function part(mat,u,y,out,width,height,depth,angle=0) {
                put(mat,face+n*out,y,u,depth,height,width,-n*angle);
            }
            if (mint) {
                const u=(half-.41)*(variant%2?1:-1);
                part(ridge,u,h/2,.235,.093,h-.098,.103);
                part(ridge,u,h-.167,.341,.112,.102,.301);
                for(const y of [.21,1.27,3.24,4.49,h-.526])
                    part(ridge,u,y,.152,.149,.088,.326);
                solid(face+n*.245,u,.164,.14,.03,h-.206);
            } else {
                // Secondary tiled eaves shelter a recessed timber storefront.
                part(tile,0,skirt+.2,.397,length+.24,.128,.858,.28);
                part(dark,0,skirt+.008,.762,length+.28,.133,.11);
                part(ridge,0,skirt+.08,.819,length+.295,.111,.067);
                if (street) {
                    const tails=Math.round(length/.54);
                    for(let j=0;j<=tails;j++)
                        part(dark,(j/tails-.5)*length,skirt+.088,.385,.072,.103,.808,.28);
                }
                solid(face+n*.4,0,.86,length+.3,skirt-.14,skirt+.41);
                for(let j=0;j<=bays;j++) {
                    const u=(j-bays/2)*step;
                    part(dark,u,skirt/2,.047,.144,skirt,.158);
                    if(!kura) part(dark,u,(skirt+h)/2,.032,.127,h-skirt,.114);
                    part(cedar,u,skirt-.18,.366,.108,.105,.831,-.42);
                    solid(face+n*.4,u,.8,.11,skirt-.42,skirt);
                }
                if (kura) {
                    const posts=bays*(variant%2?3:4);
                    for(const y of [.49,1.24,1.94]) part(dark,0,y,.073,length,.079,.085);
                    if (street) for(let j=0;j<posts;j++)
                        part(dark,(j+.5-posts*.5)*step*bays/posts,1.11,.095,.061,1.69,.076);
                }
            }
            for(let j=0;j<bays;j++) {
                const u=(j+.5-bays/2)*step;
                const gate=j===entry;
                if (mint) {
                    for(const level of [1,2]) {
                        if (level===1 && gate) continue;
                        const high=level===2;
                        const y=high?(h+4.1)/2:2.73, height=high?h-5.37:2.28;
                        const span=high?.95:1.18;
                        part(dark,u,y,.032,span+.14,height+.11,.09);
                        part(glass,u,y,.082,span,height,.034);
                        part(stone,u,y-height/2-.045,.089,span+.43,.15,.294);
                        part(stone,u,y+height/2+.094,.067,span+.34,.189,.204);
                        if (street) {
                            for (const sign of [-1,1])
                                part(stone,u+sign*(span/2+.105),y,.069,.135,height,.19);
                            part(dark,u,y,.114,.056,height,.061);
                            part(dark,u,y+height*.17,.114,span,.052,.061);
                            part(stone,u,y+height/2+.117,.133,.234,.304,.122);
                        }
                    }
                } else {
                    const span=kura?.89+.14*variation:step*.78;
                    const height=kura?1.1+.21*variation:1.38, y=(skirt+h)/2;
                    if (kura && !gate && (j+variant)%4===1) {
                        part(slats,u,skirt-.674,.025,step*.46,.614,.079);
                        part(dark,u,skirt-.973,.067,step*.51,.072,.136);
                        continue;
                    }
                    part(dark,u,y,.055,span+.18,height+.2,.145);
                    part(kura?slats:shoji,u,y,.137,span,height,.045);
                    part(dark,u,y-height/2-.061,.096,span+.31,.125,.246);
                    if (kura) {
                        part(ridge,u,y+height/2+.121,.177,span+.4,.085,.46,.26);
                        if (street) {
                            for(let k=-2;k<=2;k++) part(dark,u+k*span/5,y,.173,.035,height,.063);
                            if ((j+variant)%3===1) for(const sign of [-1,1])
                                part(charred,u+sign*(span*.74+.084),y,.046,span*.45,height+.11,.16);
                        }
                        solid(face+n*.186,u,.47,span+.4,y+height/2-.01,y+height/2+.26);
                    } else {
                        part(cedar,u,y,.162,.081,height,.081);
                        if (!gate) {
                            part((variant+j)%3?slats:shoji,u,1.46,.046,step-.26,1.75,.096);
                            for(const dy of [.56,1.08,2.37]) part(cedar,u,dy,.118,step-.18,.092,.098);
                            if (street) for(let i=-3;i<=3;i++)
                                part(dark,u+i*step/8,1.48,.106,.066,1.8,.088);
                        }
                    }
                }
                if (!gate) continue;
                const jamb=mint?stone:dark, height=mint?3.22:skirt-.34;
                const span=mint?1.88:Math.min(2.14,step-.54);
                part(jamb,u,height/2+.07,.164,span+.43,height,.149);
                part(door,u,height/2+.05,.255,span,height-.23,.068);
                part(jamb,u,height+.035,.179,span+.57,.195,.292);
                part(dark,u,height/2+.05,.29,.069,height-.23,.074);
                for (const d of [-1,1]) part(ridge,u+d*.117,1.08,.334,.062,.272,.068);
                part(stone,u,.046,.274,span+.49,.159,.603);
                solid(face+n*.19,u,.39,span+.5,-.1,height+.17);
                if (mint) {
                    part(stone,u,height+.183,.164,span+.724,.108,.363);
                    part(glass,u,height-.351,.298,span-.147,.43,.045);
                    for (let k=-2;k<=2;k++) part(dark,u+k*.276,height-.351,.328,.042,.436,.027);
                    part(dark,u,height-.593,.31,span,.108,.044);
                    for (const d of [-1,1]) {
                        part(ridge,u+d*.477,.285,.309,.762,.194,.041);
                        for (const y of [1.03,2.18]) {
                            part(dark,u+d*.477,y,.295,.638,.112,.031);
                            part(door,u+d*.477,y-.49,.298,.584,.741,.028);
                        }
                    }
                }
                if (!mint && street && variant%4!==0) {
                    for (const d of [-1,1]) part(dark,u+d*(span/2+.097),height-.015,.349,.056,.077,.198);
                    part(dark,u,height-.028,.404,span+.33,.061,.056);
                    const dye=[0x704236,0x2b4364,0x2e5044,0x824d38,0x413748][variant%5];
                    curtain(X(face+n*.404),base+height-.028,z+u,1,.701+.092*variation,span,dye);
                    if (kura) {
                        const offset=u+step/2;
                        part(cedar,offset,skirt-.24,.515,.036,.76,.036);
                        ball??=sugidama(w);
                        const size=.272+.021*variation;
                        ball(X(face+n*.515),base+skirt-.71,z+offset,size,size*1.06,size,
                            variant%3===1?0x987441:0x78933c);
                        solid(face+n*.503,offset,.65,.61,skirt-1.05,skirt-.03);
                    }
                }
            }
        }
        // End elevations and deep corner quoins remain visible from alleys.
        for (const sign of [-1,1]) {
            const u=sign*half;
            for(const d of [-1,1]) {
                const x=4+d*4;
                if (mint) {
                    put(brick,x,h/2+.5,u,.46,h-1.37,.46);
                    for(let i=0;i<7;i++)
                        put(stone,x,1.45+i*.8,u,.47,.329,.474);
                } else put(dark,x,h/2,u,.141,h,.141);
                put(mint?stone:dark,4+d*2,h-.038+pitch*2,u+sign*.04,
                    4/Math.cos(slope),.182,.131,-d*slope);
                for (const y of [mint?2.56:1.69,h-1.44]) {
                    put(mint?stone:dark,4+d*1.94,y,u+sign*.035,1.099,1.54,.121);
                    put(mint?glass:slats,4+d*1.94,y,u+sign*.107,.902,1.34,.053);
                }
            }
            put(mint?stone:dark,4,h+2*pitch,u+sign*.043,.173,pitch*4,.132);
        }
    };
}

// The back streets use one set of instanced wall, roof and paving batches.
// Coordinates u,v follow and cross a parcel, so the ridge can turn a corner.
export function backstreets(w,town,mint,shipping,level) {
    const r=w.rng, sides=[-1,1];
    const road=finish(w,'stone',mint?0x777575:0x898070,blocks);
    const pediments=[],coords=[];
    const kerb=finish(w,'stone',0xd8cbb0,blocks);
    const yard=finish(w,'soil',0xc0ac8e), cedar=finish(w,'wood',0x55423a,planks);
    const walls=[0xe0d4ba,0xb3987d,0xd7c7ab,0x948270].map(c=>finish(w,'plaster',c));
    const roofs=[0x44454a,0x586068,0x485356,0x6e6560].map(c=>finish(w,'tile',c,kawara));
    const trim=finish(w,'wood',0x574134), screen=finish(w,'paper',0xac987b,lattice);
    const offices=[0xb6ab9b,0xa88b76,0x7f8585,0xc7bfae].map(color=>finish(w,'stone',color,`
        vec2 p=metres/vec2(mix(1.23,2.17,originUV.x),3.15);
        vec2 frame=originUV.y>.63?vec2(.472,.425):originUV.x>.45?vec2(.31,.268):vec2(.446,.31);
        float pane=1.-joints(p,frame);
        vec3 sky=mix(vec3(.056,.086,.101),vec3(.18,.25,.29),tintAt(floor(p)+originUV));
        diffuseColor.rgb=mix(diffuseColor.rgb,sky,pane*.94);
        diffuseColor.rgb*=.84+.16*smoothstep(.09,.35,fract(p.y));
    `));
    function tower(x,z,b,dx,dz,storeys) {
        const h=storeys*3.15, office=offices[Math.floor(r()*4)];
        w.box(office,x,b+h/2,z,dx,h,dz);
        w.block(x,z,dx,dz,b,b+h+.52);
        w.box(kerb,x,b+h,z,dx+.22,.25,dz+.22);
        for(const k of sides) {
            w.box(road,x+k*dx*.49,b+h+.27,z,.18,.55,dz);
            w.box(road,x,b+h+.27,z+k*dz*.49,dx,.55,.18);
            for(const j of sides) w.box(kerb,x+k*(dx*.5-.19),b+h*.5,z+j*(dz*.5-.22),.52,h,.62);
            if(storeys%3===1) for(let j=1;j<storeys;j++)
                w.box(road,x+k*(dx*.5+.22),b+j*3.15,z,.58,.29,dz*.72);
        }
        const variant=Math.abs(Math.floor(z*11+x*7))%5;
        if(variant===0) {
            // A timber pergola over the roof terrace.
            w.box(cedar,x,b+h+.16,z,dx*.72,.16,dz*.69);
            for(const k of sides) {
                w.box(trim,x+dx*.32*k,b+h+.85,z,.13,1.37,dz*.59);
                w.box(kerb,x+dx*.32*k,b+h+1.53,z,.37,.18,dz*.63);
            }
            for(let i=-3;i<=3;i++) w.box(trim,x,b+h+1.71,z+dz*i*.094,dx*.71,.16,.22);
            return;
        }
        if(variant===1) {
            w.box(road,x,b+h+.41,z-dz*.22,dx*.84,.71,dz*.41);
            for(let k=0;k<4;k++) w.box(roofs[1],x,b+h+1.02,z-dz*.22+(k-1.5)*dz*.09,dx*.78,.1,dz*.085,.34);
            return;
        }
        if(variant===2) {
            w.box(office,x,b+h+1.57,z+dz*.18,dx*.84,3.15,dz*.52);
            w.box(road,x,b+h+3.21,z+dz*.18,dx*.85,.19,dz*.54);
            w.block(x,z+dz*.18,dx*.85,dz*.54,b+h,b+h+3.31);
            return;
        }
        if(storeys%2) {
            w.box(office,x-dx*.16,b+h+1.57,z,dx*.53,3.15,dz*.77);
            w.box(road,x-dx*.16,b+h+3.21,z,dx*.55,.19,dz*.79);
            w.block(x-dx*.16,z,dx*.55,dz*.79,b+h,b+h+3.31);
        } else w.box(road,x-dx*.22,b+h+1,z,dx*.38,2,dz*.39);
        for(let j=-1;j<=1;j++) {
            w.box(kerb,x+dx*.24,b+h+.58,z+j*1.81,1.64,.94,1.39);
            w.box(cedar,x+dx*.24,b+h+1.08,z+j*1.81,1.14,.07,.89);
        }
    }
    function wing(x,z,b,dx,dz,h,turn,store) {
        const width=turn?dz:dx,len=turn?dx:dz, slope=.32+r()*.17;
        const roof=roofs[Math.floor(4*r())], run=width*.5+.45;
        const wall=walls[Math.floor(r()*walls.length)];
        function put(m,u,y,v,a,height,c,pitch=0) {
            w.box(m,x+(turn?v:u),b+y,z+(turn?-u:v),a,height,c,0,turn?Math.PI/2:0,pitch);
        }
        put(wall,0,h*.5,0,width,h,len);
        put(cedar,0,1.39,0,width+.11,2.78,len+.11);
        put(road,0,.19,0,width+.19,.38,len+.19);
        const peak=h+slope*width*.5;
        w.block(x,z,dx+.15,dz+.15,b,b+peak+.18);
        for(const k of sides) {
            put(roof,k*run*.5,peak-run*.5*slope,0,run*Math.hypot(1,slope),.24,len+.76,-k*Math.atan(slope));
            put(trim,k*run,h-.21,0,.14,.23,len+.86);
            put(roof,k*(width*.5+.34),2.94,0,.96,.14,len+.39,-k*.32);
            put(screen,k*(width*.5+.081),1.57,0,.09,1.52,len*.68);
            if(h>4.9) put(store?cedar:screen,k*(width*.5+.05),h-1.17,0,.12,1.1,len*(store?.31:.8));
            for(let j=-2;j<=2;j++) put(trim,k*(width*.5+.15),1.48,j*len*.22,.13,2.94,.16);
            // Match the exact rake of the roof instead of stepping boxes.
            const end=k*(len*.5-.024);
            for(const [u,y] of [[-width*.5,h-.024],[width*.5,h-.024],[0,peak]]) {
                pediments.push(x+(turn?end:u),b+y,z+(turn?-u:end));
                coords.push(u*.42,y*.42);
            }
            for(const f of sides) {
                put(screen,f*width*.237,h-1.26,k*(len*.5+.048),width*.22,1.24,.113);
                put(roof,f*width*.237,h-.52,k*(len*.5+.19),width*.26,.106,.54);
            }
            put(cedar,0,1.27,k*(len*.5+.071),width*.44,2.47,.101);
            put(trim,0,h-.07,k*(len*.5+.03),width,.17,.17);
        }
        put(roof,0,peak+.13,0,.36,.32,len+1);
        if(store) {
            put(cedar,0,peak+.21,0,1.25,.86,len*.41);
            put(roof,0,peak+.69,0,1.67,.2,len*.45);
        }
    }
    function sideCanal(x,b) {
        const m=new T.MeshStandardMaterial({color:0x386b63,roughness:.19,metalness:.24,
            normalMap:w.texture('haze',3,92),normalScale:new T.Vector2(.14,.18)});
        const surface=w.mesh(new T.PlaneGeometry(5.2,320).rotateX(-Math.PI/2),m,false);
        surface.position.set(x,.06,0);
        m.onBeforeCompile=s=>{
            s.uniforms.flow=w.clock;
            s.vertexShader='uniform float flow;\n'+s.vertexShader.replace('#include <uv_vertex>',
                '#include <uv_vertex>\nvNormalMapUv.y+=.039*flow;');
        };
        for(const k of sides) {
            w.box(road,x+k*2.63,b*.5,0,.43,b+.14,320);
            w.box(kerb,x+k*2.63,b+.09,0,.57,.15,320);
            w.block(x+k*2.63,0,.46,320,-.5,b+.13);
            w.box(road,x,b*.5,k*159.9,5.1,b,.35);
        }
    }
    for(const s of sides) {
        const b=level(s),canal=shipping&&s>0;
        const lanes=mint?(s<0?[59,83,111,142,171]:[30,56,86,117,148,177]):
            shipping?[27,50,60,85,114,142]:[25,48,73,99];
        const width=mint?5.8:3.1;
        const cross=[-145];
        while(cross.at(-1)<112) cross.push(cross.at(-1)+32+18*r());
        if(canal) {
            sideCanal(55,b);
            w.branchCrossings=cross;
        }
        for(const a of lanes) {

            const u=s*a;
            w.box(road,u,b-.035,0,width,.14,310);
            for(const k of sides) w.box(kerb,u+k*width*.49,b+.036,0,.23,.06,310);
            if(mint) for(let z=-150;z<155;z+=6) w.box(kerb,u,b+.044,z,.102,.016,2.6);
        }
        const end=lanes.at(-1),begin=mint?(s<0?54:21):shipping?25:23;
        for(const v of cross) {
            w.box(road,s*(end+begin)*.5,b-.036,v,end-begin,.19,width);
            for(const k of sides) w.box(kerb,s*(begin+end)*.5,b+.064,v+k*width*.49,end-begin,.08,.19);
            if(canal) for(const k of sides) {
                const z=v+k*width*.45;
                w.box(road,55,b-.15,z,5.48,.45,.35);
                w.box(kerb,55,b+.67,z,5.64,.13,.18);
                w.block(55,z,5.64,.21,b,b+.74);
                for(let i=-3;i<=3;i++) w.box(road,55+i*.89,b+.36,z,.16,.81,.16);
            }
        }
        for(let i=1;i<lanes.length;i++) {
            if(shipping && i===2) {
                if(!canal) for(let z=-146;z<150;z+=5) town.tree('sakura',-55,b,z,7+r()*2,0xffd7cf);
                continue;
            }
            const start=lanes[i-1]+width/2, depth=lanes[i]-width/2-start;
            for(let j=1;j<cross.length;j++) {
                const lo=cross[j-1]+width/2,hi=cross[j]-width/2;
                const court=!mint && !shipping && i===1 && (s>0?[-49,72]:[36]).some(z=>z>=lo-4&&z<=hi+4);
                const mid=s*(start+depth*.5);
                if(court || (!mint && i===lanes.length-1 && r()<.57)) {
                    for(let z=lo+3;z<hi-1;z+=4) for(let u=start+3;u<start+depth-1;u+=4) {
                        if(court && u<40) continue;
                        town.tree('cedar',s*u,b,z+r()*2,7+r()*10,0x406043);
                    }
                    continue;
                }
                const cut=lo+(hi-lo)*(.365+.27*r());
                w.box(road,mid,b-.05,cut,depth,.16,1.79);
                for(const [a,v] of [[lo,cut-.89],[cut+.89,hi]]) {
                    const length=v-a,z=(v+a)*.5;
                    w.box(yard,mid,b-.057,z,depth,.14,length);
                    if(mint && i===1 && (s>0 && Math.abs(z-32)<19 || r()<.29)) {
                        for(let t=0;t<14;t++) {
                            const pink=t%3;
                            w.tree(pink?'sakura':'cedar',mid+(r()-.5)*depth,b,z+(r()-.5)*length,
                                6+r()*5,pink?0xffdcdf:0x475a3c,0);
                        }
                        continue;
                    }
                    if(mint && (i>2 || r()<.53)) {
                        for(const k of sides) w.tree('cedar',mid+k*(depth*.5-.58),b,z,6+r()*4,0x4a6342,0);
                        const stories=2+Math.floor(r()*(i===1?3:i*2.5));
                        tower(mid,z,b,depth*(.57+.3*r()),length-2.84,stories);
                        continue;
                    }
                    const front=start+1.25+r()*2.3, dx=6.5+r()*2.63;
                    const store=shipping && r()<.71;
                    wing(s*(front+dx*.5),z,b,dx,Math.min(17,length-2.33),(store?6.6:4.89)+r()*2.16,r()<.36,store);
                    const back=start+depth-3.78;
                    if(back-front-dx>3.7)
                        wing(s*back,z-length*.14,b,5.16,length*.52,3.13+r()*1.25,true,false);
                    const fence=s*(start+depth-.4);
                    w.box(shipping?cedar:walls[0],fence,b+.93,z,.25,1.86,length-.27);
                    w.box(roofs[0],fence,b+1.91,z,.58,.21,length-.13);
                    w.block(fence,z,.33,length-.27,b,b+2);
                    for(const k of sides) {
                        const edge=z+k*(length*.5-.2);
                        w.box(cedar,mid,b+.71,edge,depth-.91,1.42,.19);
                        w.box(roofs[1],mid,b+1.48,edge,depth-.69,.14,.38);
                        w.block(mid,edge,depth-.91,.25,b,b+1.56);
                    }
                    const tree=s*(back-1.66),pink=r()<.38;
                    w.tree(pink?'sakura':'cedar',tree,b,z+length*.32,5.2+r()*3.45,pink?0xffdddc:0x38523b,0);
                    if(r()<.72) w.tree('cedar',s*(start+.85),b,z+length*.36,4.22+r()*4.13,0x4b673d,0);
                }
            }
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pediments,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    g.computeVertexNormals();
    w.mesh(g,new T.MeshLambertMaterial({color:0xb49c83,map:w.texture('plaster',1,1,true),side:T.DoubleSide}));
}
