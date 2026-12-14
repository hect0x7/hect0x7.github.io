import { fern as frond } from './groundcover.js?v=87';
import { staticPatches, groundTiles } from './surfaces.js?v=87';
import * as T from 'three';

// The north and east facades share a corner at (4.2, -4.2).
// The floor, outside stair and roof use the same dimensions for walking and for drawing.
const floor = 3.4, ceiling = 7.12, half = Math.PI / 2, tau = 2 * Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = v => (v = clamp(v), v * v * (3 - 2 * v));
const { sin, cos, abs, hypot, max, min } = Math;
const stairX = -7.1, stairRun = 6.2, steps = 20;
const inHall = (x, z) => x >= -8.4 && x <= 5.35 && z >= -5.35 && z <= 8.4;
const onStairs = (x, z) => abs(x - stairX) < .99 && z < -5.35 && z >= -5.35 - stairRun;
const indoor = (x, y, z) => inHall(x, z) && y < ceiling + 1;
const roofSlope = (x, z) => min(8.13 - abs(x + 1.525), 8.13 - abs(z - 1.525));
const roofTop = h => 7.32 + h * (.165 + .028 * h);

function pondEdge(angle) {
    return 1 + .092 * sin(angle * 3) + .064 * sin(angle * 5 + .52) + .031 * cos(angle * 8);
}

function pondDistance(x, z) {
    const u = (x - 15) / 4, v = (z - 1) / 6.8;
    return hypot(u, v) / pondEdge(Math.atan2(v, u));
}

function earth(x, z) {
    const d = pondDistance(x, z);
    if (d < 1) return -.65 + .63 * smooth((d - .68) / .32);
    const r = hypot(x, z);
    const slope = smooth((r - 16) / 43);
    const hills = (sin(x * .21 + z * .13) * 2.7 + cos(z * .19) * 2.4 +
        sin(x * .41 - z * .26) * 1.8 + 9) * slope + max(0, r - 43) * .24;
    const hummock = .11 * sin(x * 1.14 + z * .6) + .14 * cos(x * .73 - z * .88) +
        .08 * cos(z * 1.3 + x * .6) + .017 * sin(x * 3.2) * cos(z * 3.1);
    const apron = max(0, -8.4 - x, x - 5.35, -5.35 - z, z - 8.4);
    const landing = hypot(x - stairX, z + 11.5);
    return -.02 + smooth((d - 1) / .28) * smooth(apron / 2.5) * smooth(landing / 2.5) *
        (.29 + hummock + hills);
}

function ground(x, z, eyeY = 0) {
    const h = roofSlope(x, z);
    if (eyeY >= ceiling + .12 && h >= 0) return roofTop(h) + .14;
    if (inHall(x, z)) return floor;
    if (onStairs(x, z)) return floor * Math.ceil((z + 5.35 + stairRun) / stairRun * steps) / steps;
    return earth(x, z);
}

export function build(w) {
    const { mat, block, box, beam, rng } = w;
    // The garden fills both the window and the lacquer reflection. The
    // foliage shader already fades edge-on sprays before sampling the atlas.
    w.foliageAtlas.anisotropy = 1;
    // At roof height the small bends in a fern or a cluster of leaves
    // project to less than one pixel. Use the same UVs and silhouettes
    // with fewer subdivisions. Keep close-ups and telephoto views intact.
    const layers=[], crowns=[];
    // Draw the upper canopy first and gradually skip the innermost
    // sprays hidden under it as the eye rises away from the garden.
    w.overstory=mesh=>crowns.push({mesh,total:mesh.count});
    function detail(geometry,coarse) {
        const n=geometry.index.count;
        geometry.setIndex([...geometry.index.array,...coarse]);
        layers.push({geometry,n,count:coarse.length});
    }
    w.fineSpray=g=>detail(g,[0,2,4,2,8,4,8,6,4,6,0,4]);
    w.fernDetail=g=>{
        const indices=[];
        const cols=g.parameters.widthSegments, rows=g.parameters.heightSegments;
        for(let i=0;i<rows;i+=3) {
            const a=i*(cols+1), b=min(i+3,rows)*(cols+1);
            indices.push(a,b,a+cols,b,b+cols,a+cols);
        }
        detail(g,indices);
    };
    const cypress = mat('wood', 0x72412c, 1, 1.6);
    const keyaki = mat('wood', 0x4a251b, 1.5, 2);
    const walnut = mat('wood', 0x351811, 1, 2);
    const ebon = mat('wood', 0x211314);
    const bronze = mat('tile', 0xb18c53);
    const paper = mat('paper', 0xfbe6be, 2, 3);
    const plaster = mat('plaster', 0xd8c39e, 3, 2);
    const transom = mat('paper', 0x704432, 4, 2);
    const stone = mat('stone', 0x7c7c74, 1, 1);
    const ridge = mat('tile', 0x46515b, 1, 1);
    const timber = [cypress, keyaki, walnut];
    const pick = a => a[Math.floor(a.length * rng())];
    w.indoor = indoor;
    w.soil = earth;
    const bounce = new T.PointLight(0xffdcaf, 12, 9, 2);
    bounce.position.set(-3.45, 5.95, 3.95);
    w.scene.add(bounce);
    const screenGlow = new T.PointLight(0xffeed2, 4.3, 6.4, 2);
    screenGlow.position.set(-6.67, 5.17, 2.67);
    w.scene.add(screenGlow);
    w.glow(bounce,9,21);
    w.glow(screenGlow,3,8.2);

    function facade(east) {
        // s runs along each window, d runs inwards. Turn the wood grain with the long edge.
        const point = (s, d) => east ? [4.2 - d, -4.2 + s] : [4.2 - s, -4.2 + d];
        function bar(m, s, y, d, length, height, depth) {
            const [x, z] = point(s, d);
            if (height >= length || m === paper || m === plaster || m === transom) {
                box(m, x, y, z, east ? depth : length, height, east ? length : depth);
            } else if (east) box(m, x, y, z, depth, length, height, half);
            else box(m, x, y, z, height, length, depth, 0, 0, half);
        }
        function wall(s, d, length, depth, bottom, top) {
            const [x, z] = point(s, d);
            block(x, z, east ? depth : length, east ? length : depth, bottom, top);
        }
        function screen(s, y, d, width, height, cols, rows, shade) {
            bar(shade, s, y, d, width - .014, height, .036);
            for (let i = 0; i <= cols; i++) {
                const end = !i || i === cols;
                bar(end ? keyaki : walnut, s - width / 2 + width * i / cols, y, d,
                    end ? .052 : .013, height + .01, end ? .108 : .062);
            }
            for (let i = 0; i <= rows; i++) {
                const end = !i || i === rows;
                bar(end ? keyaki : walnut, s, y - height / 2 + height * i / rows, d,
                    width, end ? .05 : .013, end ? .116 : .068);
            }
        }

        // Open shoin corner with two rows of ranma and a deep, shadowed lintel.
        for (const [y, h, depth] of [[5.7,.14,.24],[5.805,.045,.255],[6.17,.075,.22],
            [6.29,.18,.30],[6.405,.055,.31],[7.025,.17,.29]]) {
            bar(walnut, 6.30, y, 0, 12.6, h, depth);
        }
        wall(6.30, 0, 12.6, .31, 5.63, ceiling);
        for (let i = 0; i < 7; i++) {
            const s = .9 + 1.8 * i;
            screen(s, 5.99, .012, 1.8, .315, 10, 2, transom);
            screen(s, 6.69, .017, 1.8, .54, 6, 3, transom);
            if (i > 4 && (east || i < 6)) {
                screen(s, 4.52, 0, 1.8, 2.22, 7, 9, paper);
                wall(s, 0, 1.8, .09, floor, 5.69);
            }
        }
        for (const s of east ? [1.77, 5.14, 9, 10.8, 12.53] : [0, 1.77, 5.14, 9, 10.8, 12.53]) {
            const size = !s ? .225 : s < 8 ? .082 : .145;
            bar(walnut, s, 5.25, 0, size, 3.7, size);
            bar(ebon, s, 3.49, 0, size + .025, .18, size + .025);
            wall(s, 0, size, size, floor, ceiling);
        }
        for (let j = 0; j < 3; j++) {
            bar(keyaki, 6.3, 3.413, j * .05, 12.6, .026, .039);
        }
        // Upper balcony handrail and projecting rafter tails.
        const a = -1.15, b = east ? 12.6 : 10.29, len = b - a;
        for (const [y, h, depth] of [[4.41, .077, .10],[4.463,.023,.117],[3.68,.066,.072]]) {
            bar(keyaki, (a + b) / 2, y, a, len, h, depth);
        }
        wall((a + b) / 2, a, len, .10, floor - .06, 4.48);
        const count = east ? 7 : 6;
        for (let i = 0; i <= count; i++) {
            if (east && !i) continue;
            const s = a + i * len / count;
            bar(keyaki, s, 3.93, a, .091, 1.155, .091);
            bar(bronze, s, 4.521, a, .111, .04, .111);
            bar(ebon, s, 3.495, a, .124, .19, .124);
        }
        bar(keyaki, 5.725, 5.86, a, 13.75, .15, .15);
        bar(keyaki, 5.725, 6.91, a, 13.75, .22, .22);
        wall(5.725, a, 13.75, .15, 5.785, 5.935);
        wall(5.725, a, 13.75, .22, 6.80, 7.02);
        for (let i = 0; i < 30; i++) {
            const s = a + .23 + i * .46;
            bar(keyaki, s, 6.69, -.67, .075, .095, 1.42);
            bar(cypress, s, 5.94, -.59, .049, .057, 1.13);
            wall(s, -.67, .075, 1.42, 6.642, 6.738);
            wall(s, -.59, .049, 1.13, 5.911, 5.969);
        }
        if (east) {
            bar(keyaki, 4.3, 5.47, .01, 8.5, .021, .025);
            wall(4.3, .01, 8.5, .025, 5.459, 5.481);
            for (const s of [1.1, 3.1, 4.7]) bar(keyaki, s, 5.56, .01, .016, .24, .016);
        }

        // Back and west walls share narrow projecting storm shutters.
        wall(5.725, 12.55, 13.75, .10, 0, ceiling);
        for (let i = 0; i < 7; i++) {
            const s = .9 + 1.8 * i;
            bar(plaster, s, 6.54, 12.55, 1.8, 1.04, .1);
            bar(keyaki, s, 3.65, 12.55, 1.8, .50, .093);
            screen(s, 4.935, 12.55, 1.8, 2.07, 9, 10, paper);
            bar(walnut, s, 6.016, 12.55, 1.8, .14, .185);
            bar(walnut, s - .90, 5.25, 12.55, .144, 3.7, .18);
            bar(ebon, s + (i % 2 ? -.67 : .67), 4.25, 12.485, .055, .18, .016);
        }
        bar(walnut, -.58, 5.25, 12.55, 1.15, 3.7, .10);
        // Enclosed lower storey. Plinth, lattice, tiled hoods and underfloor joists.
        const d = 1.1;
        wall(6.85, d, 11.5, .12, 0, floor);
        for (let i = 0; i < 6; i++) {
            const s = 1.1 + (i + .5) * 11.5 / 6;
            for (const depth of [d, 12.55]) {
                bar(plaster, s, 1.6, depth, 11.5 / 6, 3.2, .104);
                bar(cypress, s, .69, depth, 11.5 / 6, .85, .17);
                screen(s, 1.88, depth + (depth === d ? -.09 : .09), 1.81, 1.45, 11, 6, transom);
                bar(walnut, s - .945, 1.64, depth, .16, 3.28, .222);
                bar(stone, s, .16, depth, 11.5 / 6, .34, .264);
            }
        }
        wall(.0, 12.55, 2.35, .12, 0, floor);
        bar(keyaki,.0,1.62,12.55,2.34,3.24,.105);
        for (const d of [-1.09,.95,12.53]) {
            bar(keyaki, 5.725, 3.15, d, 13.75, .265, .215);
            bar(walnut, 5.725, 3.285, d, 13.75, .075, .26);
            bar(ebon, 5.725, 3.015, d, 13.75, .062, .235);
        }
        for (let i = 0; i <= 6; i++) {
            if (east && i === 0 || !east && i === 5) continue;
            const s = -1.02 + i * 2.234;
            bar(keyaki, s, 1.61, -1.02, .206, 3.14, .206);
            bar(stone, s, .15, -1.02, .42, .32, .42);
            bar(walnut, s, 2.915, -1.02, .46, .205, .34);
        }
    }

    facade(false);
    facade(true);
    // The ceiling slab doubles as a flight stop. The upper surface follows the tiled roof.
    box(walnut, -1.525, 3.295, 1.525, 13.75, .12, 13.75);
    box(walnut, -1.525, 7.17, 1.525, 16.26, .10, 16.26);
    block(-1.525, 1.525, 16.26, 16.26, ceiling, 7.24);
    block(-1.525, 1.525, 13.75, 13.75, -.25, floor - .23);
    const mats = [0xe3c888, 0xe7cd92, 0xeadaad].map(color => mat('tatami', color, 2, 1));
    const border = mat('tatami', 0x2e3833, 1, 2);
    // Attenuate the window fill towards the perimeter and beneath each low desk.
    for (const mat of [...mats, border]) {
        mat.onBeforeCompile = shader => {
            shader.vertexShader = 'varying vec3 floorPoint;\n' + shader.vertexShader.replace(
                '#include <project_vertex>', '#include <project_vertex>\nfloorPoint=(instanceMatrix*vec4(transformed,1.)).xyz;');
            shader.fragmentShader = 'varying vec3 floorPoint;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
                vec2 p=floorPoint.xz;
                float wall=min(p.x+8.4,8.4-p.y);
                float window=max(p.x,-p.y);
                float shade=(.46+.54*smoothstep(-3.,4.1,window))*(.38+.62*smoothstep(0.,1.1,wall));
                for(int i=0;i<4;i++){
                    vec2 d=abs(p-vec2(-5.62+float(i)*2.88,5.50));
                    shade*=.37+.63*smoothstep(.0,.42,length(max(vec2(0.),d-vec2(.71,.23))));
                    shade*=.16+.84*smoothstep(.0,.145,length(max(vec2(0.),vec2(abs(d.x-.61),d.y)-vec2(.054,.26))));
                    shade*=.24+.76*smoothstep(.0,.23,length(max(vec2(0.),vec2(d.x,abs(p.y-6.28))-vec2(.28,.25))));
                }
                shade*=.32+.68*smoothstep(-.35,.54,max(max(p.x,-p.y)-3.,.52-(p.x-p.y)*.707));
                outgoingLight*=shade;
                #include <opaque_fragment>
            `);
        };
    }
    for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 14; j++) {
            const x = -7.5 + 1.8 * i, z = -3.75 + .9 * j;
            box(pick(mats), x, 3.371, z, 1.796, .058, .827);
            for (const side of [-1, 1]) box(border, x, 3.372, z + side * .431, 1.797, .06, .0357);
        }
        for (let k = 0; k < 2; k++) {
            const j = i * 2 + k;
            box(keyaki, 4.2 - .90 * j, 7.038, 2.08, .065, 12.57, .125, half);
            box(keyaki, -2.08, 7.054, -4.2 + .90 * j, .097, 12.57, .077, 0, 0, half);
        }
    }
    for (let i = 0; i < 8; i++) {
        const u = 4.272 + .1436 * i;
        box(pick(timber), -1.525, 3.377, -u, .044, 13.75, .142, 0, 0, half);
        box(pick(timber), u, 3.377, 2.1, .142, 12.6, .044, half);
    }
    // Treads, stringers and handrails share a constant pitch.
    for (let i = 0; i < steps; i++) {
        const z = -5.35 - (i + .5) * stairRun / steps, y = floor * (1 - i / steps);
        box(cypress, stairX, y - .05, z, .10, 1.98, .328, 0, 0, half);
        box(keyaki, stairX, y - .135, z - .119, .12, 1.90, .038, 0, 0, half);
        for (const side of [-1, 1]) {
            const x = stairX + side * .924;
            block(x, z, .096, .31, -.1, y + 1);
            if (!(i % 3) || i === 19) {
                box(keyaki, x, y + .405, z, .09, 1.22, .09);
                box(bronze, x, y + 1.037, z, .107, .047, .107);
            }
        }
    }
    for (const side of [-1, 1]) {
        const x = stairX + side * .924;
        for (const y of [-.135, .31, 1.05]) {
            beam(keyaki, [x, floor + y, -5.35], [x, y + .024, -11.55], y < 0 ? .155 : .057);
        }
    }
    block(stairX - 1.145, -5.32, .303, .07, floor, floor + 1);
    box(keyaki, stairX - 1.145, 3.91, -5.32, .303, 1.03, .07);

    roof(w, ridge, walnut);
    furnishings(w, { walnut, keyaki, bronze, ebon, paper });
    const update = garden(w, { stone, keyaki, bronze });
    return {
        views: [
            { eye: [0, 4.51, 0], at: [3.77, 4.51, -4.20], fov: 65, fly: false },
            { eye: [-5.25, 4.98, -4.77], at: [2.53, 4.03, -7.36], fov: 64, fly: false },
            { eye: [-2.71, ground(-2.71,-13.28) + 1.58, -13.28], at: [1.54, 1.24, -11.64], fov: 63, fly: false },
            { eye: [14, 19, -16], at: [2.7, 3.6, -1.6], fov: 64, fly: true },
        ],
        ground, indoor, radius: 40, ceiling: 52, shadow: [1, 4, -3, 41], fog: .022,
        update(time,camera) {
            update(time);
            const altitude=(camera.position.y-9)/camera.projectionMatrix.elements[5];
            const overhead=altitude>4;
            const visible=1-.31*smooth((altitude-3)/3);
            for(const {mesh,total} of crowns) mesh.count=Math.ceil(total*visible);
            for(const {geometry,n,count} of layers)
                geometry.setDrawRange(overhead?n:0,overhead?count:n);
        }
    };
}

// Four curved planes meet at the hips. The round cap tiles follow the
// same parabola so they meet the hip tiles at every course.
function roof(w, tile, wood) {
    const { mesh, beam, box } = w;
    const cx = -1.525, cz = 1.525, edge = 8.13;
    const verts = [], uv = [], faces = [];
    for (let side = 0; side < 4; side++) {
        const dx = Math.round(cos(half * side)), dz = Math.round(sin(half * side));
        const p = (s, d, h = 0) => [cx + dx * (edge - d) - dz * s, roofTop(d) + h, cz + dz * (edge - d) + dx * s];
        const base = verts.length / 3;
        for (let j = 0; j <= 22; j++) {
            const d = edge * j / 22;
            for (const s of [d - edge, edge - d]) {
                verts.push(...p(s, d));
                uv.push(s, d);
            }
            if (j) {
                const a = base + 2 * j;
                faces.push(a-2, a, a-1, a-1, a, a+1);
                beam(tile, p(d - edge - edge / 22, d - edge / 22, .078), p(d - edge, d, .078), .137, .137, 10);
                if (j < 22) beam(tile, p(-edge + d, d, .008), p(edge - d, d, .008), .019, .019, 6);
            }
        }
        for (let k = -32; k <= 32; k++) {
            const s = k * .25, length = edge - abs(s);
            const segments = Math.ceil(length / 1.58);
            for (let i = 0; i < segments; i++) {
                beam(tile, p(s, length * i / segments, .02), p(s, length * (i + 1) / segments, .02), .055, .055, 7);
            }
            beam(tile, p(s, -.053, 0), p(s, .052, 0), .083, .064, 10);
        }
        box(wood, cx + dx * 8.036, 7.24, cz + dz * 8.036, dx ? .14 : 16.1, .17, dz ? .14 : 16.1);
        box(tile, cx + dx * 8.10, 7.293, cz + dz * 8.10, dx ? .14 : 16.26, .075, dz ? .14 : 16.26);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    mesh(geometry, tile);
    beam(tile, [cx, roofTop(edge), cz], [cx, roofTop(edge) + .27, cz], .24, .148, 12);
}

function furnishings(w, { walnut, keyaki, bronze, ebon, paper }) {
    const { box, beam, mat, mesh, block } = w;
    const lacquer = mat('wood', 0x241315, 4, 2);
    lacquer.roughness = .36;
    // The viewer kneels immediately behind this chamfered corner. Keeping
    // the mirror inside the bevel avoids bleeding over the polished edge.
    function top(inset) {
        const a = 3.04 - inset, b = 2.23 - inset, cut = .752 + Math.SQRT2 * inset;
        const s = new T.Shape();
        s.moveTo(a, a);
        s.lineTo(-b, a);
        s.lineTo(-b, cut + b);
        s.lineTo(cut + b, -b);
        s.lineTo(a, -b);
        s.closePath();
        return s;
    }
    const table = new T.ExtrudeGeometry(top(0), {
        depth: .074, bevelEnabled: true, bevelSegments: 4, bevelSize: .019, bevelThickness: .018,
    }).rotateX(-half);
    mesh(table, lacquer).position.y = 4.037;
    w.mirror(new T.ShapeGeometry(top(.001)).rotateX(-half), 0, 4.1304, 0);
    for (let i = 0; i < 22; i++) {
        const width = 5.27 / 22, x = -2.23 + width * (i + .5), far = min(2.23, x - .752);
        block(x, (far - 3.04) / 2, width, far + 3.04, floor, 4.13);
    }
    for (const [x, z] of [[2.85,-2.85],[-1.92,-2.85],[2.85,1.92],[.55,-.55],[.36,-2.85],[2.85,-.36]]) {
        box(lacquer, x, 3.725, z, .122, .65, .122);
        box(walnut, x, 3.953, z, .17, .13, .17);
        box(bronze, x, 3.435, z, .13, .06, .13);
    }
    // Writing benches, sumi stones, paper, brushes and indigo zabuton.
    const indigo = mat('tatami', 0x33455b, 2, 2);
    const seam = mat('tatami', 0x192539);
    const seat = new T.SphereGeometry(1, 22, 12);
    const coords = seat.attributes.position;
    const compress = v => Math.sign(v) * abs(v) ** .45;
    for (let i = 0; i < coords.count; i++) {
        const x = compress(coords.getX(i)), z = compress(coords.getZ(i));
        const y = compress(coords.getY(i)) * (.78 + .18 * (x*x + z*z));
        coords.setXYZ(i, x * .34, y * .069, z * .318);
    }
    seat.computeVertexNormals();
    for (let i = 0; i < 4; i++) {
        const x = -5.62 + i * 2.88;
        box(keyaki, x, 3.702, 5.50, .067, 1.57, .62, 0, 0, half);
        for (const side of [-1, 1]) {
            box(walnut, x + side * .61, 3.55, 5.50, .066, .30, .46);
            box(walnut, x + side * .61, 3.421, 5.50, .105, .04, .53);
        }
        block(x, 5.5, 1.57, .62, floor, 3.74);
        const cushion = mesh(seat, indigo);
        cushion.position.set(x, 3.468, 6.28);
        cushion.rotation.y = (w.rng() - .5) * .25;
        for (const s of [-1, 1]) {
            box(seam, x + s * .03, 3.526, 6.28, .055, .004, .008, 0, s * .46);
        }
        box(paper, x, 3.747, 5.53, .32, .022, .406, 0, .04);
        box(ebon, x + .42, 3.756, 5.44, .117, .037, .214);
        box(bronze, x + .28, 3.748, 5.46, .081, .024, .025);
        beam(keyaki, [x + .241,3.789,5.35],[x + .316,3.738,5.63],.007, .009);
        beam(ebon, [x + .241,3.789,5.35],[x + .227,3.797,5.30],.009, .001);
    }
    // Tokonoma: unbleached paper with layered ink-wash ridges, silk mounting and brass rollers.
    const silk = mat('tatami', 0x696144);
    box(keyaki, -7.68, 3.505, 2.24, 1.40, .21, 3.51);
    box(walnut, -8.099, 4.87, 2.24, .273, 2.56, 3.50);
    block(-7.68, 2.24, 1.4, 3.51, floor, 3.61);
    box(silk, -7.94, 4.976, 2.24, .047, 1.95, .793);
    for (const y of [4, 5.95]) {
        beam(bronze, [-7.927,y,1.793],[-7.927,y,2.687],.022);
    }
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 602;
    const ink = canvas.getContext('2d');
    ink.fillStyle = '#f7e8c9';
    ink.fillRect(0, 0, 256, 602);
    ink.fillStyle = '#b65a3c';
    ink.beginPath();
    ink.arc(168, 167, 24, 0, tau);
    ink.fill();
    for (let i = 0; i < 7; i++) {
        const start = 253 + i * 53;
        const wash = ink.createLinearGradient(0,start - 62,0,start + 49);
        wash.addColorStop(0,'rgba(25,28,22,' + (.42 + i * .08) + ')');
        wash.addColorStop(1,'rgba(245,232,205,0)');
        ink.fillStyle = wash;
        ink.beginPath();
        ink.moveTo(0, 602);
        for (let x = 0; x < 257; x++) {
            const y = start + sin(x * .024 + i * 16) * 43 + sin(x * .074 + i * 3) * 7 + w.rng() * 7;
            ink.lineTo(x, y);
        }
        ink.lineTo(256, 602);
        ink.fill();
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const scroll = mesh(new T.PlaneGeometry(.624, 1.47), new T.MeshStandardMaterial({ map, roughness: 1 }));
    scroll.position.set(-7.914, 4.97, 2.24);
    scroll.rotation.y = half;
    // Small glazed vase and a spray of persimmons.
    const ceramic = mat('tile', 0x497079);
    ceramic.roughness = .32;
    const jar = new T.LatheGeometry([[.068,0],[.096,.03],[.122,.145],[.087,.21],[.052,.23],[.048,.286],
        [.06,.297],[.056,.305],[.039,.305],[.032,.27],[.03,.12]].map(p => new T.Vector2(...p)),24);
    mesh(jar, ceramic).position.set(-7.51, 3.61, 3.05);
    const fruit = new T.SphereGeometry(.032, 9, 7);
    const orange = mat('paper', 0xd55f22);
    for (let j = 0; j < 6; j++) {
        const end = [-7.51 + (w.rng() - .5) * .38, 4.11 + w.rng() * .52, 3.05 + (w.rng() - .5) * .65];
        beam(bronze, [-7.51,3.845,3.05], end, .013, .006);
        mesh(fruit, orange).position.set(...end);
    }
}

// A gently rising, closed mountain basin. Sample densely underfoot, then
// stretch the outer rings well past the flight boundary and into the mist.
function mossGarden(w, roots, stones) {
    const n = 240;
    const geo = new T.PlaneGeometry(1,1,n,n).rotateX(-half);
    const {position, uv} = geo.attributes;
    const colors = [];
    const col = new T.Color();
    const coordinate = f => {
        const d = abs(f) * 146;
        return Math.sign(f) * (d * .37 + .081 * max(0,d - 42) ** 2);
    };
    for (let i = 0; i < position.count; i++) {
        const x = coordinate(position.getX(i)), z = coordinate(position.getZ(i)), y = earth(x,z);
        position.setXYZ(i, x, y, z);
        uv.setXY(i, x * .42, z * .42);
        const d = pondDistance(x, z);
        const f = sin(x * .53 + z * .16) * .5 + cos(x * .82 - z * .94) * .2 + sin(z * 2.5) * .24;
        col.setHex(d < 1.035 ? 0x504c35 : f > .16 ? 0x869754 : 0x648451);
        let shade = .78 + f * .24 + w.rng() * .16;
        if (abs(x) < 26 && abs(z) < 26) {
            for (const root of roots) {
                const r2 = (x - root[0]) ** 2 + (z - root[1]) ** 2;
                if (r2 < 8) shade *= 1 - .72 / (1 + r2 * 1.35);
            }
            for (const stone of stones) {
                if (abs(x-stone.x)>2.6 || abs(z-stone.z)>2.6) continue;
                const r2 = ((x-stone.x)/stone.width)**2+((z-stone.z)/stone.depth)**2;
                shade*=.39+.61*smooth((r2-.42)/2.15);
            }
        }
        col.multiplyScalar(shade);
        colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const material = w.mat('moss', 0xffffff);
    material.vertexColors = true;
    const soil = w.texture('soil',1,1,true);
    const grains = w.texture('soil-n');
    w.externalMaps = [soil,grains];
    material.onBeforeCompile = shader => {
        shader.uniforms.earth = {value:soil};
        shader.uniforms.grains = {value:grains};
        shader.fragmentShader = 'uniform sampler2D earth, grains;\n' + shader.fragmentShader
            .replace('#include <map_fragment>', `
                vec3 cover = texture2D(map,vMapUv).rgb;
                float dew = texture2D(map,vMapUv*.32).g;
                vec3 dust=texture2D(earth,vMapUv*1.62).rgb;
                float dry = smoothstep(.57,1.05,dew+.25*dust.g);
                float fragments = texture2D(map,vMapUv*3.82).g;
                float strands = texture2D(earth,vMapUv*6.1).r;
                vec3 velvet = (cover*.61+.24)*(.60+.57*fragments+.44*strands);
                float tips = texture2D(grains,vMapUv*1.27).x;
                float bud = smoothstep(.58,.86,tips+.15*strands);
                velvet *= .86+.3*tips;
                velvet += vec3(.18,.14,.037)*bud;
                diffuseColor.rgb *= mix(velvet,dust*vec3(1.53,1.17,1.31),dry*.54);
                diffuseColor.rgb += vec3(.043,.036,.009)*smoothstep(.81,.98,strands*.53+fragments*.64);
            `)
            .replace('#include <normal_fragment_maps>', `
                #include <normal_fragment_maps>
                normal = normalize(normal+.35*(texture2D(grains,vMapUv*2.).rgb-vec3(.5,.5,1.)));
            `);
    };
    groundTiles(w,geo,material,48);
}

function garden(w, { stone, keyaki }) {
    const { rng, block, mat, beam } = w;
    // These foreground trees carry the red, yellow and green bands on either
    // side of the corner post. Clear the stair and maintain sightlines along the path.
    const maples = [
        [-3.14,-10.2,8.45,0xc9383e], [.06,-10.35,9.5,0xd32657], [3.47,-9.5,7.6,0xd64976],
        [5.82,-10.42,6.7,0xd9684b], [3.8,-13.75,10.3,0xbe2943], [-3,-15,9.2,0xf67b30],
        [10.16,-6.5,7.83,0xe8c22a], [10.37,-3.84,10.53,0xf2c429], [9.72,-1.02,8.6,0xeeca33],
        [10.96,2.25,9.75,0xcea81d], [8.71,4.3,6.7,0x64b83d], [9.74,8.59,8.10,0xf78020],
        [7.15,12.65,8.61,0xdd2e37], [2.96,13.84,10.22,0xfeb831], [-2.95,12.8,7.62,0xc4352f],
        [-8.3,13.81,9.73,0xf15f3b], [-12.3,7.4,7.13,0xe53a28], [-13.3,3.03,9.42,0xebb531],
        [-12.3,-2.43,6.7,0xd54d49], [-12.27,-7.34,8.63,0xe8822e], [-9.97,-12.6,7.53,0xe44f49],
        [-6.23,-17.02,7.97,0xc62029], [1.57,-16.35,7.91,0xea8429], [10.5,-13.4,9.43,0xe9641b],
        [15.92,-8.53,8.49,0xf4bd35],
    ];
    const red = [0xe53c27,0x9b161c,0xd7333f,0xff801a,0xfdb332,0xf38016];
    const green = [0x446f26,0x68ae2d,0x81af33,0x274f28];
    const pick = a => a[Math.floor(a.length * rng())];
    for (const [x, z, h, color] of maples) w.tree('maple', x, earth(x,z) - .11, z, h, color, 2);
    for (const [x,z] of [[-4.47,-11.2],[1.7,-9.26],[4.88,-10.8],[9.56,-4.81],[8.4,1.04],
        [10.23,6.15],[15.7,8.59],[18.75,4.87],[20.45,-.54],[20.66,-4]]) {
        w.tree('maple', x, earth(x,z) - .11, z, 4.9 + rng() * 1.24, pick(green), 1);
    }
    // Cluster stands by elevation and direction, leaving a winding clearing between groves.
    for (let i = 0; i < 15; i++) {
        const count = 30 + 7 * i;
        for (let j = 0; j < count; j++) {
            const a = tau * ((j + .7 * rng()) / count + i * .328);
            const r = 16.7 + i * 3.5 + 2.5 * rng();
            const x = cos(a) * r, z = sin(a) * r;
            if (pondDistance(x, z) < 1.34 || (z < -12 && z > -19 && abs(x) < 8)) continue;
            const high = rng() < (.14 + .025 * i);
            const color = rng() + .35 * sin(a * 5) < .35 ? pick(green) : pick(red);
            const height = 6.4 + rng() * 5.7;
            w.tree(high ? 'cedar' : 'maple', x, earth(x,z) - .18, z, height * (high ? 1.5 : 1),
                high ? 0x2a5038 : color, i < 3 ? 1 : 0);
        }
    }

    // Clusters of weathered granite, partly buried in the moss. Use a
    // compressed asymmetric profile on the stepping stones to keep the tops flat.
    const stones = [], plants = [];
    function rock(x,z,width,height,depth,flat=false) {
        const y = earth(x, z);
        stones.push({ x, y: y - (flat ? .085 : .022), z, width, height, depth, flat });
        if (!flat && height > .41) block(x, z, width * 1.26, depth * 1.26, y - .32, y + height * .92);
    }
    function fern(x, z, scale) { plants.push([x,earth(x,z)-.029,z,scale]); }
    for (let i = 0; i < 78; i++) {
        const a = tau * (i + rng() * .41) / 78;
        const d = pondEdge(a) * (1.01 + .104 * rng());
        const x = 15 + cos(a) * d * 4, z = 1 + sin(a) * d * 6.8;
        rock(x, z, .24 + rng() * .59, .15 + rng() * .57, .24 + rng() * .5);
        if (i % 3 === 0) fern(x + .47 * cos(a), z + .47 * sin(a), .45 + rng() * .66);
    }
    const trail = new T.CatmullRomCurve3([[-7.1,-11.78],[-5.75,-12.54],[-2.32,-13.2],[3,-12],
        [7.12,-11.96],[10.34,-9.12],[8.4,-5.05],[7.35,.02],[7.54,6.57],[5.57,10.71],[-4,10.98],
        [-10.63,9.31],[-10.18,2.23],[-10.07,-7.45],[-8.16,-10.19]].map(([x,z]) => new T.Vector3(x,0,z)));
    const points = trail.getSpacedPoints(Math.ceil(trail.getLength() / .656));
    points.forEach(({x,z},i) => {
        rock(x + (rng() - .5) * .145, z + (rng() - .5) * .18, .31 + .142 * rng(), .16 + rng() * .05, .24 + rng() * .132, true);
        if (!(i % 2)) {
            const angle = rng() * tau;
            fern(x + .92 * cos(angle), z + .92 * sin(angle), .42 + .31 * rng());
        }
    });
    for (const [x,z] of maples) {
        for (let i = 0; i < 4; i++) {
            const angle = rng() * tau, r = .5 + .7 * rng();
            fern(x + r * cos(angle), z + r * sin(angle), .66 + rng() * .67);
        }
    }
    for (let i = 0; i < 110; i++) {
        const a = rng() * tau, r = 15.5 + rng() * 23;
        const x = r*cos(a), z = r*sin(a);
        if (pondDistance(x,z) < 1.28) continue;
        rock(x,z,.33 + rng() * 1.33, .4 + rng(), .47 + rng() * 1.42);
    }
    for (const [x,z,scale] of [[-1.23,-11.57,.91],[8.53,-10.58,.95],[9.41,1.78,1.02],[-10.2,-4.27,.92],[3.2,12.34,.91]]) {
        w.lantern(x, earth(x,z)-.01, z, scale);
        fern(x + .46, z + .11, .62);
    }
    const basinX = .76, basinZ = -10.98;
    const bamboo = mat('wood', 0xb49f5b);
    const node = mat('wood', 0x635025);
    const y = earth(basinX, basinZ) - .029;
    const profile = [[.17,0],[.29,.045],[.32,.26],[.417,.37],[.406,.472],[.378,.487],
        [.29,.485],[.277,.45],[.235,.212],[0,.19]];
    const bowl = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 36);
    w.mesh(bowl, stone).position.set(basinX, y, basinZ);
    block(basinX, basinZ, .62, .62, y, y + .49);
    const water = new T.MeshPhysicalMaterial({ color: 0x557673, emissive: 0x263b3c, roughness: .064, clearcoat: .82 });
    w.mesh(new T.CircleGeometry(.271,32).rotateX(-half), water, false).position.set(basinX, y + .43, basinZ);
    const p = (u,h,v) => [basinX+u,y+h,basinZ+v];
    beam(bamboo, p(.01,-.25,.49),p(.01,1.224,.49),.056,.053,12);
    for (let i = 0; i < 5; i++) beam(node,p(.01,.18 + i*.24,.49),p(.01,.194+i*.24,.49),.06,.064,12);
    beam(bamboo, p(.01,.93,.63),p(.01,.815,.048),.049,.047,16);
    beam(keyaki, p(.01,.815,.048),p(.01,.811,.042),.033,.033,16);
    // A gravity-fed jet narrows and bends as it leaves the bamboo spout.
    const curve = new T.CatmullRomCurve3(Array.from({length:12},(_,i)=>{
        const f=i/11;
        return new T.Vector3(...p(.01,.81-.39*f*f,-.117*f+.04));
    }));
    const stream = new T.ShaderMaterial({
        transparent:true, depthWrite:false, uniforms:{time:w.clock},
        vertexShader:`
            varying vec2 st;
            varying float rim;
            uniform float time;
            void main(){
                st=uv;
                float r=uv.x;
                vec3 p=position-normal*(.009*r+.0012*sin(r*31.-time*18.));
                vec4 mv=modelViewMatrix*vec4(p,1.);
                rim=1.-abs(dot(normalMatrix*normal,normalize(-mv.xyz)));
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            varying vec2 st;
            varying float rim;
            uniform float time;
            void main(){
                float streak=sin(st.y*12.57+st.x*5.+sin(22.*st.x-time*11.));
                float sparkle=pow(max(streak,0.),8.);
                gl_FragColor=vec4(vec3(.38,.56,.59)+sparkle+rim*.6,.27+.51*rim+.21*sparkle);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    w.mesh(new T.TubeGeometry(curve,24,.018,12),stream,false,false);
    const ripple = new T.MeshBasicMaterial({color:0xbad6cb,transparent:true,opacity:.56,depthWrite:false});
    const rings = [0,1].map(()=>{
        const ring=w.mesh(new T.RingGeometry(.92,1,40).rotateX(-half),ripple.clone(),false,false);
        ring.position.set(...p(.01,.431,-.077));
        return ring;
    });
    for (let i = 0; i < 12; i++) rock(basinX + rng() * 1.3 - .65,basinZ + rng() * .88 - .45,.16,.087,.12);

    for (let i=0;i<260;i++) {
        const [rx,rz]=pick(maples);
        const a=rng()*tau, r=.53+rng()*1.66;
        fern(rx+cos(a)*r,rz+sin(a)*r,.38+rng()*.71);
    }
    mossGarden(w, maples, stones);
    rockInstances(w, stones);
    fernInstances(w, plants);
    const animateFish = koiPond(w);
    return t=>{
        rings.forEach((ring,i)=>{
            const phase=(t*1.22+i*.5)%1;
            ring.scale.setScalar(.012+.168*phase);
            ring.material.opacity=.66*(1-phase);
        });
        animateFish(t);
    };
}

function rockInstances(w, stones) {
    // Vary cleavage, weathering and bedding angle independently. A flatter top
    // on the trail keeps the height of adjacent footholds consistent.
    for (let variant=0;variant<5;variant++) {
        const group=stones.filter((_,i)=>i%5===variant);
        rockBatch(w,group,variant);
    }
}

function rockBatch(w, stones, variant) {
    const model = new T.IcosahedronGeometry(1, 3);
    const point = model.attributes.position, uv = model.attributes.uv;
    const phase=variant*2.399;
    const bevel = v=>Math.sign(v)*abs(v)**(.75+.16*sin(phase));
    for (let i = 0; i < point.count; i++) {
        const x = point.getX(i), y = point.getY(i), z = point.getZ(i);
        const k = .94 + .103 * sin(x * 3.7 + z * 1.8 + y * 1.6 + phase) + .071 * cos(z * 3 - y * 2 - phase);
        const ledge = .83 + .17*k - .31*max(0,x*cos(phase)+z*sin(phase));
        const height=Math.sign(y)*abs(y)**(.59+.21*cos(phase))*ledge;
        point.setXYZ(i, bevel(x)*k+y*.16*sin(phase), height, bevel(z)*k-y*.12*cos(phase));
        uv.setXY(i, x*.69+y*.16+phase, z*.75-y*.18);
    }
    const mesh = new T.InstancedMesh(model, w.mat('stone', 0xffffff), stones.length);
    const rockTint = [];
    for (let i=0; i<point.count; i++) {
        const u=point.getX(i),v=point.getY(i),t=point.getZ(i);
        const lichen=smooth(.64*v+.28*sin(u*7.4+t*1.9+phase)+.22*cos(t*8.1-phase));
        const tone=.78+.19*v;
        rockTint.push(tone*(1-.32*lichen),tone*(1+.04*lichen),tone*(1-.48*lichen));
    }
    model.setAttribute('color',new T.Float32BufferAttribute(rockTint,3));
    mesh.material.vertexColors=true;
    const tmp = new T.Object3D(), c = new T.Color();
    stones.forEach(({x,y,z,width,height,depth,flat},i) => {
        tmp.position.set(x,y,z);
        tmp.rotation.set((w.rng() - .5) * (flat ? .16 : .63), w.rng()*tau, 0);
        tmp.scale.set(width,height,depth);
        tmp.updateMatrix();
        mesh.setMatrixAt(i, tmp.matrix);
        const granite=[0x7c7768,0x847969,0x777670,0x6c705f,0x797d76][variant];
        mesh.setColorAt(i, c.setHex(flat ? 0xb3afa6 : granite).multiplyScalar(.65 + w.rng() * .62));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    staticPatches(w,mesh,10);
}

function fernInstances(w, plants) {
    const { geo, material } = frond(w);
    w.fernDetail(geo);
    const group = new T.InstancedMesh(geo, material, plants.length*8);
    const tmp = new T.Object3D(), hue = new T.Color();
    let n=0;
    for (const [x,y,z,s] of plants) {
        const phase=w.rng()*tau;
        for (let i=0;i<8;i++) {
            const tilt=w.rng()*.69-.12;
            tmp.position.set(x,y,z);
            tmp.rotation.set(-tilt,phase+i*2.4,.49*w.rng()-.245,'YXZ');
            const scale=(.26+.39*w.rng())*s;
            tmp.scale.set(scale*.87,scale,scale);
            tmp.updateMatrix();
            group.setMatrixAt(n,tmp.matrix);
            group.setColorAt(n++,hue.setHex(0xc8ffb5).multiplyScalar(.56+.71*w.rng()));
        }
    }
    group.receiveShadow = group.castShadow = true;
    staticPatches(w,group,8);
}

function koiPond(w) {
    const shape = new T.Shape();
    for (let i = 0; i < 128; i++) {
        const a = tau * i / 128, d = pondEdge(a) * 1.026;
        const x = 4 * cos(a) * d, y = -6.8 * sin(a) * d;
        if (!i) shape.moveTo(x,y);
        else shape.lineTo(x,y);
    }
    shape.closePath();
    // Project the pond bounds onto the solid deck. Skip the reflected pass only
    // when the entire projection falls inside, leaving the veranda view live.
    w.mirror(new T.ShapeGeometry(shape).rotateX(-half), 15, -.043, 1, true, (eye, bounds) => {
        if (eye.y <= 3.35) return false;
        const t=(eye.y-3.35)/(eye.y-bounds.max.y);
        const hidden=p=>inHall(eye.x+t*(p.x-eye.x),eye.z+t*(p.z-eye.z));
        return hidden(bounds.min) && hidden(bounds.max);
    });
    // Keep a shallow shelf around the pond for viewing the carp.
    for (let i = -5; i <= 5; i++) {
        const x = 15 + i * .584;
        let lo = 1, hi = 1;
        while (pondDistance(x,lo) < .79) lo -= .125;
        while (pondDistance(x,hi) < .79) hi += .125;
        if (hi > lo) w.block(x,(lo+hi)/2,.584,hi-lo,-1.2,.06);
    }
    // Cross sections in metres, from the caudal peduncle to the snout (+Z).
    const body = new T.BufferGeometry();
    const spine = [
        [-.236, .001, .002, .004], [-.222, .012, .018, .003],
        [-.193, .016, .021, .003], [-.158, .022, .028, .002],
        [-.112, .034, .043, .002], [-.063, .046, .057, .004],
        [-.022, .054, .065, .006], [ .035, .061, .071, .006],
        [ .078, .063, .070, .004], [ .115, .061, .064, .002],
        [ .150, .056, .056, .000], [ .182, .049, .046,-.002],
        [ .214, .038, .032,-.005], [ .239, .024, .018,-.007],
        [ .253, .012, .009,-.009], [ .254, .001, .001,-.009],
    ];
    const skin=[], faces=[], sides=18;
    spine.forEach(([z,rx,ry,cy],j)=>{
        for (let i=0; i<sides; i++) {
            const a=tau*i/sides;
            skin.push(rx*sin(a),cy+ry*cos(a),z);
            if (!j) continue;
            const v=(j-1)*sides+i, u=(j-1)*sides+(i+1)%sides;
            faces.push(v,v+sides,u,u,v+sides,u+sides);
        }
    });
    const nose=skin.length/3;
    skin.push(0,-.009,.2545,0,.004,-.2365);
    for (let k=0;k<sides;k++) {
        const next=(k+1)%sides;
        faces.push(k,next,nose+1,nose-sides+k,nose,nose-sides+next);
    }
    body.setAttribute('position',new T.Float32BufferAttribute(skin,3));
    body.setIndex(faces);
    body.computeVertexNormals();

    // A fan of translucent, ribbed rays. Each ring shares its root with the
    // skin's travelling wave, so the forked tail flexes with the spine.
    const fins=new T.BufferGeometry(), rays=[], tint=[], membrane=[];
    function fan(point) {
        const base=rays.length/3;
        for (let j=0;j<=4;j++) for (let k=0;k<=16;k++) {
            const r=j/4, u=k/8-1;
            rays.push(...point(r,u));
            tint.push(1,.58+.24*r,.31+.31*r,.81-.42*r+(k%2?0:.16));
            if (j && k) {
                const v=base+j*17+k;
                membrane.push(v-18,v-17,v,v-18,v,v-1);
            }
        }
    }
    fan((r,u)=>[
        .009*r*r*sin(4*u), .004+u*(.014+.053*r),
        -.212-r*(.105+.067*sin(abs(u)*2.09)),
    ]);
    fan((r,u)=>[0,.045+.022*u+.041*r*(1-.68*u*u),-.009+.089*u-.036*r]);
    for (const s of [-1,1]) {
        fan((r,u)=>[
            s*(.046+r*(.084-.029*u*u)), -.018-.014*r+.006*u*r,
            .093+.011*u-r*(.081-.042*u),
        ]);
        fan((r,u)=>[s*(.026+.037*r*(1-.31*u*u)),-.036-.009*r,-.043+.009*u-r*(.064-.022*u)]);
    }
    fins.setAttribute('position',new T.Float32BufferAttribute(rays,3));
    fins.setAttribute('color',new T.Float32BufferAttribute(tint,4));
    fins.setIndex(membrane);
    fins.computeVertexNormals();

    const scales=new T.MeshStandardMaterial({roughness:.39});
    const silk=new T.MeshLambertMaterial({
        vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide
    });
    silk.forceSinglePass=true;
    for (const material of [scales,silk]) {
        material.onBeforeCompile=shader=>{
            shader.uniforms.koiTime=w.clock;
            shader.vertexShader=`
                uniform float koiTime;
                varying vec4 vKoi;
            `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
                #include <beginnormal_vertex>
                float fishId=float(gl_InstanceID);
                vKoi=vec4(position,fishId);
                float bend=max(0.,(.12-position.z)*2.);
                float phase=koiTime*(5.+.13*fishId)+7.*fishId-3.1*bend;
                float slope=-.146*bend*(2.*sin(phase)-3.1*bend*cos(phase));
                objectNormal.z-=objectNormal.x*slope;
            `).replace('#include <begin_vertex>',`
                #include <begin_vertex>
                transformed.x+=.073*bend*bend*sin(phase);
                // Let the tail trail behind vertical turns, clear of the surface.
                transformed.y-=.58*smoothstep(.14,.37,-position.z)*position.z*
                    instanceMatrix[2].y/instanceMatrix[1].y;
                transformed.y+=.016*smoothstep(.056,.125,abs(position.x))*sin(phase+.7);
            `);
            if (material===silk) return;
            shader.fragmentShader='varying vec4 vKoi;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
                vec3 p=vKoi.xyz;
                float seed=vKoi.w*2.19;
                float s=p.z*42.+seed;
                float patchField=sin(s+.66*sin(p.x*56.+seed))+.52*sin(84.*p.x+1.47*s)
                    +.27*sin(115.*p.y+2.3*s)+.14*cos(199.*p.x-4.*s);
                float beni=smoothstep(-.17,.18,patchField+.27*mod(vKoi.w,2.));
                vec3 red=mix(vec3(.85,.042,.009),vec3(1.,.26,.026),.5+.5*cos(seed));
                vec3 skinTone=mix(vec3(.98,.90,.73),red,beni);
                float ink=smoothstep(.78,1.08,cos(s*1.78+seed)+.34*sin(p.x*95.))*
                    step(3.,vKoi.w)*smoothstep(.03,.06,.195-p.z);
                skinTone=mix(skinTone,vec3(.034,.028,.025),ink);
                float scaleSheen=cos(356.*p.z+1.5*sin(238.*p.x));
                skinTone*=.86+.13*smoothstep(-.06,.06,p.y)+.045*scaleSheen;
                float eye=length(vec2(p.z-.182,p.y-.021));
                skinTone=mix(skinTone,vec3(.87,.54,.12),1.-smoothstep(.009,.012,eye));
                skinTone=mix(skinTone,vec3(.008),1.-smoothstep(.006,.008,eye));
                diffuseColor.rgb=skinTone;
            `);
        };
    }
    const carp=new T.InstancedMesh(body,scales,6), fans=new T.InstancedMesh(fins,silk,6);
    carp.name='carp';
    fans.name='fins';
    // Blend submerged membranes before the transparent, depth-writing pond.
    fans.renderOrder=-1;
    for (const mesh of [carp,fans]) {
        mesh.boundingSphere=new T.Sphere(new T.Vector3(15,-.271,1),4.5);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        w.scene.add(mesh);
    }
    const pose=new T.Object3D(), sizes=Array.from({length:6},()=>.69+.46*w.rng());
    return t=>{
        for (let i=0;i<6;i++) {
            // Stagger the turns at the ends of the pond. Independent lap
            // speeds let the shoal overtake at the same point on both banks.
            const sway=t*.31+i, speed=.179+.0186*cos(sway);
            const a=t*.179+i*tau/6+.06*sin(sway), radius=1.49+i*.066;
            pose.position.set(15+radius*sin(a),-.3+.058*sin(t+i),1+3.34*cos(a));
            const vx=radius*cos(a)*speed, vz=-3.34*sin(a)*speed, vy=.058*cos(t+i);
            pose.rotation.set(-Math.atan2(vy,hypot(vx,vz)),Math.atan2(vx,vz),0,'YXZ');
            pose.scale.setScalar(sizes[i]);
            pose.updateMatrix();
            carp.setMatrixAt(i,pose.matrix);
            fans.setMatrixAt(i,pose.matrix);
        }
        carp.instanceMatrix.needsUpdate=fans.instanceMatrix.needsUpdate=true;
    };
}
