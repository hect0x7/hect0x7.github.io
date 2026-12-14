import * as T from 'three';

// Project the local textures in metres, independently on every face of the
// instanced boxes. Keep joinery and brick courses the same size on short and
// long buildings. Filter the joints to their mean colour in oblique views.
function finish(w, name, color, detail = '') {
    const mat = new T.MeshLambertMaterial({map:w.texture(name,1,1,true), color});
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
const masonry = `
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

function sugidama(w) {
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
function noren(w) {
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
