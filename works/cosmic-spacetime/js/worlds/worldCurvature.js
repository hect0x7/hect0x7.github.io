// Act 2: 02 · 广义相对论 · 时空曲率 (Pure Deep-Space Astrophysics)
// An illustrative metric embedding with a binary, retarded quadrupole and optical paths.
// Spatial scale, strain amplitude and time are exaggerated independently for readability.

const WAVE_COUNT = 256;
const R_MAX = 20;
const COALESCENCE = 2.4;
const ease = (lo, hi, x) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// Inspiral phase ~ (tc - t)^(5/8). Round off the singularity at the last orbit
// so the terminal frequency is resolvable on the mesh and at ordinary frame rates.
function chirpPhase(time) {
  const left = Math.max(0, 1 - time / COALESCENCE);
  return 15 * (Math.pow(1.038, 0.625) - Math.pow(left + 0.038, 0.625))
    + 13.3 * Math.max(0, time - COALESCENCE);
}

// One radial lookup table per frame serves both the GPU sheet and CPU paths.
// xy store the quadrupole coefficients on (cos(2θ), sin(2θ)), z the expanding
// flash front, w the envelope. Evaluate phase at the emission time, t - r/c.
function writeWaveProfile(data, phase, burstAge, mergerTime, startAngle) {
  for (let i = 0; i < WAVE_COUNT; i++) {
    const r = R_MAX * i / (WAVE_COUNT - 1);
    const spread = ease(1.6, 4.6, r) / Math.sqrt(1 + 0.058 * r);
    const lag = Math.max(0, r - 1.6) / 9.4;
    const t = mergerTime - lag;
    const past = t - COALESCENCE;
    const env = ease(0, 0.32, t) * (0.38 + 0.62 * ease(0.5, COALESCENCE, t))
      * Math.exp(-3.5 * Math.max(0, past));
    const alignment = 2 * phase - (r - 3) * 1.22;
    const surge = burstAge - lag;
    const kick = burstAge < 3.6 ? Math.exp(-42 * surge * surge) * ease(0, 0.13, burstAge) : 0;
    const swell = (0.24 + kick * 0.5) * spread;
    const chirp = 2 * (startAngle + chirpPhase(t));
    const amplitude = env * spread;
    const k = 4 * i;
    data[k] = swell * Math.cos(alignment) + amplitude * Math.cos(chirp);
    data[k + 1] = swell * Math.sin(alignment) + amplitude * Math.sin(chirp);
    data[k + 2] = spread * (0.55 * kick + Math.exp(-105 * past * past)
      + 0.48 * Math.exp(-153 * (past - 0.25) ** 2) + 0.22 * Math.exp(-166 * (past - 0.48) ** 2));
    data[k + 3] = amplitude;
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Create crisp circular deep-space pinprick stars (ShaderMaterial Points — zero square pixels!).
 */
function createCircularStarfield(THREE, count, minR, maxR, seed, disposables) {
  const rand = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const pal = [0xffffff, 0xcfe4ff, 0xffe5b8, 0xa6c8ff];
  const tc = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const r = minR + rand() * (maxR - minR);
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    pos[i * 3] = Math.cos(phi) * s * r;
    pos[i * 3 + 1] = u * r;
    pos[i * 3 + 2] = Math.sin(phi) * s * r;
    tc.setHex(pal[Math.floor(rand() * pal.length)]);
    const b = 0.42 + Math.pow(rand(), 1.9) * 0.58;
    col[i * 3] = tc.r * b;
    col[i * 3 + 1] = tc.g * b;
    col[i * 3 + 2] = tc.b * b;
    sizes[i] = 1.5 + Math.pow(rand(), 3.2) * 3.5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  disposables.push(geo);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 color;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (220.0 / max(-mv.z, 1.0)), 1.2, 6.2);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float core = exp(-r * r * 5.8);
        float rim = (1.0 - smoothstep(0.25, 1.0, r)) * 0.32;
        float a = clamp(core + rim, 0.0, 1.0);
        gl_FragColor = vec4(vColor * (core * 1.4 + rim), a);
      }
    `,
  });
  disposables.push(mat);

  return new THREE.Points(geo, mat);
}

/**
 * Create a high-density polar Flamm's paraboloid ring mesh storing (r, theta) cleanly in UV.
 */
function createPolarManifoldGeometry(THREE, rMin, rMax, radialSegs = 96, angularSegs = 128) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const t = ir / radialSegs;
    const r = rMin + (rMax - rMin) * Math.pow(t, 1.55);
    for (let ia = 0; ia <= angularSegs; ia++) {
      const aNorm = ia / angularSegs;
      const theta = aNorm * Math.PI * 2;
      positions.push(Math.cos(theta) * r, 0, Math.sin(theta) * r);
      uvs.push(r, theta);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Shared metric height evaluator matching GPU vertex shader so deflected light-ray ribbons & pulsar hug the manifold.
 */
function evaluateManifoldY(x, z, state) {
  const r = Math.hypot(x, z);
  const rClamped = Math.max(1.38, r);
  let y = -state.depth * Math.pow(2.95 / rClamped, 0.94) + state.depth * 0.145;

  const dpx = x - state.pulsarX;
  const dpz = z - state.pulsarZ;
  const dp2 = dpx * dpx + dpz * dpz;
  y -= (0.95 + state.curvature * 0.75) / (dp2 + 1.45);

  for (let i = 0; i < state.anchors.length; i++) {
    const an = state.anchors[i];
    if (an.strength <= 0.001) continue;
    const dx = x - an.x;
    const dz = z - an.z;
    y -= (an.strength * 2.35) / (dx * dx + dz * dz + 1.85);
  }

  const index = Math.min(r / R_MAX, 1) * (WAVE_COUNT - 1);
  const lo = Math.min(WAVE_COUNT - 2, Math.floor(index));
  const w = state.waves;
  const k = lo * 4;
  const c = (x * x - z * z) / (rClamped * rClamped);
  const s = 2 * x * z / (rClamped * rClamped);
  const prev = w[k] * c + w[k + 1] * s + 0.52 * w[k + 2];
  const next = w[k + 4] * c + w[k + 5] * s + 0.52 * w[k + 6];
  return y + prev + (next - prev) * (index - lo);
}

export function createWorld(THREE, shared) {
  const scene = new THREE.Scene();
  scene.fog = null; // Strictly zero fog
  scene.background = new THREE.Color(0x03050a);

  const disposables = [];
  const trackGeo = (g) => { disposables.push(g); return g; };
  const trackMat = (m) => { disposables.push(m); return m; };

  // Establishing camera matching art_bible_v2.md Section 3 (Act 2)
  const entryPos = new THREE.Vector3(0, 13.8, 29.5);
  const entryLook = new THREE.Vector3(0, -2.4, 0);
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 800);
  camera.position.copy(entryPos);
  camera.lookAt(entryLook);

  // --- Shared Procedural Textures ---
  const photosphereTex = shared?.textures?.createStarPhotosphereTexture
    ? shared.textures.createStarPhotosphereTexture({ size: 512 })
    : null;
  const sparkTex = shared?.textures?.createOpticalSparkTexture
    ? shared.textures.createOpticalSparkTexture(128)
    : null;

  // --- Lighting Rig ---
  const primaryStarLight = new THREE.PointLight(0xffcf82, 3.4, 44, 1.4);
  primaryStarLight.position.set(-0.85, -2.2, 0);
  scene.add(primaryStarLight);

  const pulsarLight = new THREE.PointLight(0x7cc8ff, 2.2, 22, 1.4);
  scene.add(pulsarLight);

  const topCoolRim = new THREE.DirectionalLight(0x5a86d6, 0.72);
  topCoolRim.position.set(0, 26, 12);
  scene.add(topCoolRim);

  // --- 1. Crisp Circular Deep-Space Starfield (zero square specks!) ---
  scene.add(createCircularStarfield(THREE, 5900, 46, 315, 202602, disposables));

  // --- 2. 3D Flamm's Paraboloid Spacetime Metric Manifold (Razor-sharp Sapphire Grid, ZERO milky throat wash!) ---
  const R_MIN = 1.4;
  const waves = new Float32Array(4 * WAVE_COUNT);
  const waveMap = new THREE.DataTexture(waves, WAVE_COUNT, 1, THREE.RGBAFormat, THREE.FloatType);
  disposables.push(waveMap);

  const manifoldUniforms = {
    uWaveMap: { value: waveMap },
    uCurvature: { value: 0.52 },
    uDepth: { value: 8.6 },
    uPulsarPos: { value: new THREE.Vector2(3.4, 1.2) },
    uPrimaryPos: { value: new THREE.Vector2() },
    uFlash: { value: 0 },
    uAnchor0: { value: new THREE.Vector3(0, 0, 0) },
    uAnchor1: { value: new THREE.Vector3(0, 0, 0) },
    uAnchor2: { value: new THREE.Vector3(0, 0, 0) },
  };

  const manifoldGeo = trackGeo(createPolarManifoldGeometry(THREE, R_MIN, R_MAX, 176, 224));
  const manifoldMat = trackMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: manifoldUniforms,
    vertexShader: /* glsl */ `
      uniform sampler2D uWaveMap;
      uniform float uCurvature;
      uniform float uDepth;
      uniform vec2 uPulsarPos;
      uniform vec3 uAnchor0;
      uniform vec3 uAnchor1;
      uniform vec3 uAnchor2;

      varying vec2 vPolar;
      varying vec3 vWave;
      varying vec3 vWorldPos;

      float evalHeight(float x, float z) {
        float r = max(1.38, length(vec2(x, z)));
        float y = -uDepth * pow(2.95 / r, 0.94) + uDepth * 0.145;

        vec2 dp = vec2(x, z) - uPulsarPos;
        y -= (0.95 + uCurvature * 0.75) / (dot(dp, dp) + 1.45);

        if (uAnchor0.z > 0.001) {
          vec2 da = vec2(x, z) - uAnchor0.xy;
          y -= (uAnchor0.z * 2.35) / (dot(da, da) + 1.85);
        }
        if (uAnchor1.z > 0.001) {
          vec2 da = vec2(x, z) - uAnchor1.xy;
          y -= (uAnchor1.z * 2.35) / (dot(da, da) + 1.85);
        }
        if (uAnchor2.z > 0.001) {
          vec2 da = vec2(x, z) - uAnchor2.xy;
          y -= (uAnchor2.z * 2.35) / (dot(da, da) + 1.85);
        }

        // Explicit interpolation keeps FloatType filtering independent of extensions.
        float idx = r * ${(WAVE_COUNT - 1) / R_MAX};
        int lo = min(${WAVE_COUNT - 2}, int(idx));
        vec4 w = mix(texelFetch(uWaveMap, ivec2(lo, 0), 0),
                     texelFetch(uWaveMap, ivec2(lo + 1, 0), 0), idx - float(lo));
        float strain = dot(w.xy, vec2(x*x - z*z, 2.0*x*z)) / (r*r);
        vWave = vec3(strain, w.zw);
        return y + strain + w.z * 0.52;
      }

      void main() {
        float y = evalHeight(position.x, position.z);
        vec4 wp = modelMatrix * vec4(position.x, y, position.z, 1.0);
        vPolar = uv;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec2 uPulsarPos;
      uniform vec2 uPrimaryPos;
      uniform float uFlash;
      uniform vec3 uAnchor0;
      uniform vec3 uAnchor1;
      uniform vec3 uAnchor2;
      varying vec2 vPolar;
      varying vec3 vWave;
      varying vec3 vWorldPos;

      // Measure spacing on the continuous coordinate before folding the grid.
      // Fade each octave before its lines become closer than two screen pixels.
      float grid(float coord, float width) {
        float footprint = max(length(vec2(dFdx(coord), dFdy(coord))), 1e-5);
        float d = abs(fract(coord + 0.5) - 0.5) / footprint;
        float core = 1.0 - smoothstep(0.0, width + 0.65, d);
        float halo = 0.15 * exp(-0.19 * d * d);
        return (core + halo) * (1.0 - smoothstep(0.16, 0.44, footprint));
      }

      void main() {
        float r = vPolar.x;
        vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
        vec3 view = normalize(cameraPosition - vWorldPos);
        float grazing = 1.0 - clamp(abs(dot(n, view)), 0.0, 1.0);
        float depth = smoothstep(-14.0, -0.6, vWorldPos.y);
        float farSide = smoothstep(28.0, 55.0, distance(cameraPosition, vWorldPos));
        float grade = (0.25 + 0.75 * depth) * (1.0 - farSide * 0.32);

        float radial = vPolar.y * (36.0 / 6.28318530718);
        float contour = log(r) * 5.5;
        float ring = grid(contour, 0.88);
        float spoke = grid(radial, 0.73);
        float fine = grid(contour * 4.0, 0.35) + grid(radial * 4.0, 0.32);
        float wire = max(ring, spoke);
        float crosshair = ring * spoke;
        float contourGold = grid(contour * 0.333333, 0.62);

        // The near side reflects amber from the photosphere, the distant
        // portion catches cool scattered light from the orbiting companion.
        float warm = exp(-0.35 * max(0.0, length(vWorldPos.xz - uPrimaryPos) - 2.0));
        float cold = exp(-0.64 * length(vWorldPos.xz - uPulsarPos));
        vec3 ice = vec3(0.075, 0.45, 0.94);
        vec3 amber = vec3(1.0, 0.38, 0.068);
        vec3 wireTint = mix(ice, amber, 0.74 * warm);
        vec3 col = vec3(0.0015, 0.005, 0.018) + vec3(0.011, 0.038, 0.072) * grazing * grazing;
        col += grade * (vec3(0.008, 0.18, 0.43) * fine * 0.16 + wireTint * wire * 0.57);
        col += grade * (vec3(0.28, 0.76, 0.93) * crosshair + amber * contourGold * 0.60);
        col += grade * (amber * warm * 0.11 + ice * cold * 0.55);

        // A narrow caustic on the leading edge, softer emission at the crest.
        // Both are sampled from the same retarded profile that displaces the mesh.
        float crest = max(0.0, vWave.x) / (0.21 + vWave.z);
        float ridge = pow(clamp(crest, 0.0, 1.0), 4.0);
        float surge = clamp(vWave.y, 0.0, 1.0);
        float peak = pow(min(1.0, surge * 1.23), 14.0);
        vec3 waveTint = mix(vec3(0.012, 0.34, 0.62), vec3(0.20, 0.85, 1.0), vWave.z);
        col += waveTint * (ridge * (0.31 + 0.76 * wire) + 0.56 * vWave.z * crest);
        col += vec3(0.078, 0.48, 0.91) * surge * (0.56 + wire) + vec3(1.1, 1.7, 2.1) * peak;
        col += mix(ice, vec3(1.0, 0.72, 0.32), wire) * uFlash * warm * 1.24;

        for (int i = 0; i < 3; i++) {
          vec3 anc = (i == 0) ? uAnchor0 : (i == 1 ? uAnchor1 : uAnchor2);
          if (anc.z > 0.01) {
            float da = length(vWorldPos.xz - anc.xy);
            float delta = (da - 1.35) * 4.5;
            col += amber * (exp(-delta * delta) + exp(-da * 1.8) * 0.45) * anc.z;
          }
        }

        float edge = (1.0 - smoothstep(16.8, 20.0, r)) * smoothstep(1.40, 1.76, r);
        float opacity = 0.28 + grazing * 0.12 + wire * 0.37 + fine * 0.09 + ridge * 0.35
                      + 0.75 * surge + vWave.z * 0.33 + uFlash * warm;
        gl_FragColor = vec4(col, min(0.94, opacity) * edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));

  const manifoldMesh = new THREE.Mesh(manifoldGeo, manifoldMat);
  manifoldMesh.name = 'FlammSpacetimeManifold';
  scene.add(manifoldMesh);

  const clickCatchPlane = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(R_MAX, 64)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  clickCatchPlane.rotation.x = -Math.PI * 0.5;
  clickCatchPlane.position.y = -0.6;
  scene.add(clickCatchPlane);

  // --- 3. Binary Massive System: Fiery Convective Orange-Gold Star + Prominent Blue-White Pulsar ---
  const binaryGroup = new THREE.Group();
  scene.add(binaryGroup);

  // 3a. Primary Convective Orange-Gold Star (rich boiling plasma contrast — NOT bleached pale cream!)
  const starUniforms = {
    uTime: { value: 0 },
    uPhotoMap: { value: photosphereTex },
    uIonization: { value: 0 },
    uFlash: { value: 0 },
  };
  const starMat = trackMat(new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vUv = uv;
        vLocal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uPhotoMap;
      uniform float uIonization;
      uniform float uFlash;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(dot(n, v), 0.0, 1.0);

        // Dual-layer procedural 3D convective solar granulation + photosphere map (high contrast fiery orange-gold!)
        vec2 uv1 = vec2(fract(vUv.x + uTime * 0.018), vUv.y);
        vec3 tex = texture2D(uPhotoMap, uv1).rgb;
        vec3 sp = vLocal * 6.5 + vec3(uTime * 0.22, -uTime * 0.14, uTime * 0.12);
        float cell1 = noise3(sp);
        float cell2 = noise3(sp * 2.4 + cell1 * 1.4);
        float cell3 = noise3(sp * 5.2 - cell2 * 1.1);
        // Dark intergranular sunspot lanes + hot bright convective cells
        float gran = clamp(cell1 * 0.35 + cell2 * 0.40 + cell3 * 0.25 + (tex.r - 0.5) * 0.28, 0.0, 1.0);
        float sharpGran = smoothstep(0.38, 0.89, gran);

        // Deep fiery solar palette (#c95408 dark lanes -> #f69212 molten orange -> #fff3b5 hot granule peaks)
        vec3 cDarkLane = vec3(0.32, 0.018, 0.001);
        vec3 cAmber    = vec3(1.25, 0.175, 0.014);
        vec3 cGold     = vec3(1.98, 0.695, 0.075);
        vec3 cHotPeak  = vec3(2.20, 1.650, 0.620);

        float limb = pow(ndv, 0.72);
        vec3 col = mix(cDarkLane, cAmber, smoothstep(0.08, 0.52, sharpGran * 0.78 + limb * 0.32));
        col = mix(col, cGold, smoothstep(0.42, 0.80, sharpGran * 0.82 + limb * 0.28));
        col = mix(col, cHotPeak, smoothstep(0.76, 0.96, sharpGran * 0.85 + limb * 0.22));

        // Chromospheric fiery orange rim highlight
        float rim = pow(1.0 - ndv, 2.4);
        col += vec3(2.0, 0.65, 0.06) * rim;
        col = mix(col, vec3(0.34, 0.72, 1.0) * (0.8 + sharpGran * 1.7 + limb), uIonization);
        col += uFlash * vec3(6.8, 8.4, 9.8);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  const primaryStar = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.05, 48, 36)), starMat);
  primaryStar.position.set(-0.9, -2.15, 0);
  primaryStar.name = 'PrimaryConvectiveStar';
  binaryGroup.add(primaryStar);

  // View-aligned, depth-tested emission outside the photosphere. The flash
  // and stellar wind share the same billboard, no post-processing required.
  const starCoronaMat = trackMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: starUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        float scale = length(modelMatrix[0].xyz);
        vec4 mv = modelViewMatrix[3];
        vP = position.xy / 2.05;
        mv.xy += scale * position.xy;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIonization;
      uniform float uFlash;
      uniform sampler2D uPhotoMap;
      varying vec2 vP;
      void main() {
        float r = length(vP);
        float h = max(0.0, r - 1.0);
        float a = atan(vP.y, vP.x) / 6.2831853;
        float wind = texture2D(uPhotoMap, vec2(a + 0.03 * sin(4.0 * h + uTime), 0.55 + 0.28 * sin(h - uTime))).g;
        float streamers = pow(0.50 + 0.50 * sin(125.6637 * a + 2.0 * h + 4.0 * wind), 5.0);
        float halo = exp(-h * 1.72) * 0.32 + exp(-h * 12.0) * (0.28 + 0.62 * wind);
        halo += exp(-h * 3.2) * (0.26 * streamers + wind * wind * 0.51);
        vec3 hot = mix(vec3(1.0, 0.27, 0.025), vec3(1.0, 0.78, 0.22), exp(-14.0 * h));
        vec3 col = mix(hot, vec3(0.22, 0.69, 1.0), uIonization) * halo;
        float flare = exp(-0.58 * h) + exp(-abs(vP.y) * 16.0 - abs(vP.x) * 0.18);
        col += vec3(0.59, 0.83, 1.0) * uFlash * flare * 1.1;
        gl_FragColor = vec4(col, 1.0 - smoothstep(3.2, 5.2, r));
      }
    `,
  }));
  const starCorona = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(21.5, 21.5)), starCoronaMat);
  starCorona.renderOrder = 5;
  primaryStar.add(starCorona);

  // 3b. Prominent Orbiting Blue-White Neutron Star / Pulsar with Crisp Twin Relativistic Polar Jets!
  const pulsarGroup = new THREE.Group();
  binaryGroup.add(pulsarGroup);

  const pulsarCoreMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        vec3 cRim  = vec3(0.01, 0.15, 0.62);
        vec3 cCore = vec3(1.65, 2.15, 2.50);
        vec3 col = mix(cRim, cCore, pow(ndv, 3.2));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  const pulsarCore = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.56, 28, 20)), pulsarCoreMat);
  pulsarGroup.add(pulsarCore);

  // The pulsar radiates through a cold magnetosphere, brightest at its limb.
  const pulsarFlare = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8, 8)),
    trackMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: starUniforms.uTime },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vec4 mv = modelViewMatrix[3];
          vP = position.xy;
          mv.xy += vP * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          float h = max(0.0, r - 0.56);
          float pulse = 0.83 + 0.17 * sin(uTime * 9.0);
          float wind = 0.68 * exp(-h * 2.0) + 0.79 * exp(-h * 9.8);
          float streak = exp(-abs(vP.y) * 33.0 - abs(vP.x) * 0.8);
          vec3 color = vec3(0.12, 0.51, 1.0) * wind + vec3(0.46, 0.89, 1.0) * streak;
          gl_FragColor = vec4(color, pulse * (1.0 - smoothstep(1.8, 4.0, r)));
        }
      `,
    }))
  );
  pulsarFlare.renderOrder = 5;
  pulsarGroup.add(pulsarFlare);

  const jetMat = trackMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: { uTime: starUniforms.uTime },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vAxial;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vAxial = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vAxial;
      void main() {
        float dist = vUv.y;
        float core = pow(clamp(vAxial * 1.12, 0.0, 1.0), 22.0);
        float phase = dist * 31.0 - uTime * 10.0;
        float filaments = pow(0.5 + 0.5 * cos(18.8496 * vUv.x + phase), 3.0);
        float pulse = 0.82 + 0.18 * sin(phase);
        vec3 col = vec3(0.11, 0.49, 1.0) * (0.27 + 0.54 * filaments) + vec3(0.75, 0.89, 1.0) * core;
        float a = pow(max(0.0, 1.0 - dist), 1.75) * pulse;
        gl_FragColor = vec4(col, a * vAxial);
      }
    `,
  }));

  const jetAxis = new THREE.Group();
  jetAxis.rotation.set(0.18, 0.12, -0.52); // dramatic diagonal lighthouse tilt matching astro_02_curvature.png
  const jetConeGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.12, 6.8, 32, 1, true));
  jetConeGeo.translate(0, 3.4, 0);
  const jetTop = new THREE.Mesh(jetConeGeo, jetMat);
  const jetBot = new THREE.Mesh(jetConeGeo, jetMat);
  jetBot.rotation.x = Math.PI;
  jetAxis.add(jetTop, jetBot);
  pulsarGroup.add(jetAxis);

  const throatPos = new THREE.Vector3(0, -10.5, 0);
  const throatHitTarget = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 1.5, 8.2, 20)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  throatHitTarget.position.set(0, -7.2, 0);
  throatHitTarget.name = 'CollapsingHorizonThroat';
  scene.add(throatHitTarget);

  // Project ribbons in screen pixels so both the core and its falloff survive
  // perspective, even at grazing angles. Native GL lines lose subpixel coverage.
  const raySpecs = [
    { z0: -10.3, speed: 0.21, phase: 0.05 },
    { z0: -6.5, speed: 0.25, phase: 0.24 },
    { z0: -3.7, speed: 0.29, phase: 0.48 },
    { z0: 3.8, speed: 0.28, phase: 0.67 },
    { z0: 6.7, speed: 0.24, phase: 0.82 },
    { z0: 10.1, speed: 0.20, phase: 0.14 },
  ];
  const raySteps = 224;
  const lightRays = [];
  const viewport = new THREE.Vector2();
  const ribbonMat = trackMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uViewport: { value: viewport },
      uIonization: starUniforms.uIonization,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTangent;
      attribute vec2 aFlow;
      uniform float uTime;
      uniform vec2 uViewport;
      varying vec4 vPath;
      varying float vOrbit;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 tangent = mat3(modelViewMatrix) * aTangent;
        vec2 dir = tangent.xy * (-mv.z) + mv.xy * tangent.z;
        dir *= inversesqrt(max(dot(dir, dir), 1e-9));
        vec4 clip = projectionMatrix * mv;
        vOrbit = min(aFlow.x, 0.0);
        float offset = uv.y * (vOrbit < 0.0 ? 12.0 : 6.0);
        clip.xy += vec2(-dir.y, dir.x) * offset * 2.0 / uViewport * clip.w;
        gl_Position = clip;
        float grade = smoothstep(-12.0, -1.4, position.y) * (1.0 - smoothstep(17.0, 20.0, length(position.xz)));
        vPath = vec4(uv.x, offset, grade, fract(uTime * aFlow.x + aFlow.y) - uv.x);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIonization;
      varying vec4 vPath;
      varying float vOrbit;
      void main() {
        float u = vPath.x;
        float d = abs(vPath.y);
        float grade = vPath.z;
        float alpha = grade * smoothstep(0.0, 0.05, min(u, 1.0-u));
        float head = exp(-abs(vPath.w) * (vPath.w > 0.0 ? 21.0 : 135.0));
        float line = exp(-2.2 * d*d) + (0.13 + head * 0.17) * exp(-0.18 * d*d);
        vec3 col = mix(vec3(0.96, 0.21, 0.06), vec3(1.0, 0.71, 0.36), grade);
        col += vec3(0.46, 0.92, 1.0) * head;
        if (vOrbit < 0.0) {
          alpha = (1.0 - u) * (0.52 + 0.62 * uIonization);
          col = vOrbit < -1.5 ? vec3(1.0, 0.57, 0.19) : vec3(0.24, 0.73, 1.0);
          line = exp(-0.72 * d*d) + 0.32 * exp(-0.042 * d*d);
        }
        gl_FragColor = vec4(col * line, alpha);
      }
    `,
  }));

  function makeRibbon(steps, speed, phase) {
    const geo = trackGeo(new THREE.PlaneGeometry(1, 1, steps, 1));
    // One row per side. Negative speeds identify the orbital trails.
    const vertices = (steps + 1) * 2;
    const tangent = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
    const flow = new THREE.BufferAttribute(new Float32Array(vertices * 2), 2);
    geo.setAttribute('aTangent', tangent.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aFlow', flow);
    const { position, uv } = geo.attributes;
    position.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < vertices; i++) {
      uv.setY(i, i > steps ? -1 : 1);
      flow.setXY(i, speed, phase);
    }
    const line = new THREE.Mesh(geo, ribbonMat);
    line.frustumCulled = false;
    line.renderOrder = 6;
    scene.add(line);
    const pos = position.array;
    const size = 3 * (steps + 1);
    function publish() {
      pos.copyWithin(size, 0, size);
      for (let i = 0; i <= steps; i++) {
        const j = 3 * Math.max(0, i - 1);
        const k = 3 * Math.min(steps, i + 1);
        tangent.setXYZ(i, pos[k] - pos[j], pos[k + 1] - pos[j + 1], pos[k + 2] - pos[j + 2]);
      }
      tangent.array.copyWithin(size, 0, size);
      position.needsUpdate = tangent.needsUpdate = true;
    }
    return { positions: pos, publish, line };
  }

  const trailSteps = 80;
  const blueTrail = makeRibbon(trailSteps, -1, 0);
  const amberTrail = makeRibbon(trailSteps, -2, 0);

  const photonSparkMat = trackMat(new THREE.SpriteMaterial({
    map: sparkTex || null,
    color: 0xfff3d4,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));

  for (const spec of raySpecs) {
    const ribbon = makeRibbon(raySteps, spec.speed, spec.phase);

    // Tiny gliding pinprick photon spark sliding smoothly along the curved geodesic hairline!
    const glider = new THREE.Sprite(photonSparkMat);
    glider.scale.set(0.62, 0.62, 1);
    glider.renderOrder = 7;
    scene.add(glider);

    lightRays.push({ spec, glider, ...ribbon });
  }

  // --- 5. Organic Direct-World Curvature & Luminous Dropped Star Anchors (ZERO exposed slider!) ---
  const INITIAL_MASS = 0.26;
  let curvTarget = INITIAL_MASS;
  let curvCurrent = INITIAL_MASS;
  let orbitPhase = -0.56;
  let startAngle = 0;
  let lastMergerTime = -1;
  let burstAge = 99.0;
  let lastNarrativeStage = -1;
  let hasInteracted = false;
  const userAnchors = [];

  // 3 physical luminous star-orb visuals seated inside dropped Gravity-Well Anchors!
  const anchorStarMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe8a8 }));
  const anchorFlareMat = trackMat(new THREE.SpriteMaterial({
    map: sparkTex || null,
    color: 0xffcc68,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const anchorStarGeo = trackGeo(new THREE.SphereGeometry(0.36, 18, 14));
  const anchorVisuals = [];
  for (let i = 0; i < 3; i++) {
    const grp = new THREE.Group();
    const orb = new THREE.Mesh(anchorStarGeo, anchorStarMat);
    const flare = new THREE.Sprite(anchorFlareMat);
    flare.scale.set(2.2, 2.2, 1);
    grp.add(orb, flare);
    grp.visible = false;
    scene.add(grp);
    anchorVisuals.push(grp);
  }

  const simState = {
    curvature: INITIAL_MASS,
    depth: 6.9,
    pulsarX: 3.8,
    pulsarZ: -0.8,
    waves,
    anchors: [],
  };

  function getNarrativeForCurvature(m, interacted) {
    if (!interacted && m < 0.36) {
      return {
        stage: 0,
        line: '星系物质汇聚成阱，质量在此告诉时空如何弯曲',
        cue: '轻触时空织物投放星体，或点击双星激起引力波涟漪',
      };
    }
    if (m < 0.56) {
      return {
        stage: 1,
        line: '双星旋进搅动时空度规，四极引力波向深空荡漾',
        cue: '继续轻触时空投放星体，或点击中央坍缩深喉跃入弯曲星海',
      };
    }
    return {
      stage: 2,
      line: '质量越聚越深，星光沿测地线弯折，势阱趋近视界坍缩',
      cue: '轻触中央坍缩深喉，跃入弯曲星海',
    };
  }

  function syncNarrative(ctx, force = false) {
    const info = getNarrativeForCurvature(curvCurrent, hasInteracted);
    if (force || info.stage !== lastNarrativeStage) {
      lastNarrativeStage = info.stage;
      ctx?.setNarrative?.(info.line, info.cue);
    }
  }

  function dropMassAnchor(x, z, ctx) {
    userAnchors.push({ x, z, age: 0, maxAge: 18.0 });
    if (userAnchors.length > 3) userAnchors.shift();
    hasInteracted = true;
    curvTarget = Math.min(0.92, curvTarget + 0.22);
    burstAge = 0.0;
    ctx?.triggerAudio?.('gwChirp');
  }

  function setParam(v) {
    curvTarget = Math.max(0, Math.min(1, Number(v) || 0));
    curvCurrent = curvTarget;
    if (curvTarget > 0.36) hasInteracted = true;
  }

  function triggerAction(ctx) {
    hasInteracted = true;
    curvTarget = Math.min(0.92, Math.max(curvTarget + 0.22, 0.54));
    burstAge = 0.0;
    ctx?.triggerAudio?.('gwChirp');
  }

  function advanceStory(ctx) {
    if (curvCurrent < 0.62) {
      dropMassAnchor(-7.2, 3.4, ctx);
      curvTarget = Math.max(curvTarget, 0.78);
      return true;
    }
    ctx?.transitionTo?.('lensing', 'well-dive');
    return true;
  }

  function onEnter(ctx) {
    curvTarget = INITIAL_MASS;
    curvCurrent = INITIAL_MASS;
    hasInteracted = false;
    lastNarrativeStage = -1;
    burstAge = 99.0;
    userAnchors.length = 0;
    syncNarrative(ctx, true);
  }

  /**
   * Smooth lateral gravitational deflection acceleration (RK4) — zero sharp clamping kinks!
   */
  function evalRayAccelZ(x, z, gm) {
    // Softened Schwarzschild potential so grazing rays bend gracefully without snapping into kinks
    const r2 = x * x + z * z + 7.2;
    let az = (-gm * z) / (r2 * Math.sqrt(r2));
    for (let a = 0; a < simState.anchors.length; a++) {
      const anc = simState.anchors[a];
      if (anc.strength <= 0.01) continue;
      const dxa = x - anc.x;
      const dza = z - anc.z;
      const da2 = dxa * dxa + dza * dza + 4.0;
      az += (-anc.strength * 2.2 * dza) / (da2 * Math.sqrt(da2));
    }
    return az;
  }

  function updateLightRays(elapsed) {
    ribbonMat.uniforms.uTime.value = elapsed;
    shared.renderer.getDrawingBufferSize(viewport);
    const gm = 1.40 + curvCurrent * 2.0;

    for (let rIdx = 0; rIdx < lightRays.length; rIdx++) {
      const ray = lightRays[rIdx];
      const z0 = ray.spec.z0;
      const xHalf = Math.sqrt(Math.max(10.0, (R_MAX - 0.35) * (R_MAX - 0.35) - z0 * z0));

      let z = z0;
      let vz = 0;
      const h = (xHalf * 2) / raySteps;
      const pos = ray.positions;

      for (let s = 0; s <= raySteps; s++) {
        const u = s / raySteps;
        const x = -xHalf + u * xHalf * 2;

        if (s > 0) {
          // 4th-order Runge-Kutta integration for silky-smooth, kink-free curved optical geodesics!
          const xm = x - h * 0.5;
          const xPrev = x - h;

          const k1z = vz;
          const k1v = evalRayAccelZ(xPrev, z, gm);

          const k2z = vz + 0.5 * h * k1v;
          const k2v = evalRayAccelZ(xm, z + 0.5 * h * k1z, gm);

          const k3z = vz + 0.5 * h * k2v;
          const k3v = evalRayAccelZ(xm, z + 0.5 * h * k2z, gm);

          const k4z = vz + h * k3v;
          const k4v = evalRayAccelZ(x, z + h * k3z, gm);

          z += (h / 6.0) * (k1z + 2 * k2z + 2 * k3z + k4z);
          vz += (h / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v);
        }

        // Fade at the edge of the metric. Hard clamping folds outgoing paths
        // against the rim and creates spurious bright arcs at high curvature.
        pos[s * 3] = x;
        pos[s * 3 + 1] = evaluateManifoldY(x, z, simState) + 0.22;
        pos[s * 3 + 2] = z;
      }
      ray.publish();

      // Advance tiny pinprick photon spark smoothly along the geodesic hairline!
      const tP = (elapsed * ray.spec.speed + ray.spec.phase) % 1.0;
      const idxF = tP * raySteps;
      const i0 = Math.min(raySteps - 1, Math.floor(idxF));
      const frac = idxF - i0;
      const k0 = i0 * 3;
      const k1 = (i0 + 1) * 3;
      ray.glider.position.set(
        pos[k0] + (pos[k1] - pos[k0]) * frac,
        pos[k0 + 1] + (pos[k1 + 1] - pos[k0 + 1]) * frac,
        pos[k0 + 2] + (pos[k1 + 2] - pos[k0 + 2]) * frac
      );
      const edgeFade = Math.min(1, Math.min(tP / 0.12, (1 - tP) / 0.12));
      const radialFade = 1 - ease(17.0, 20, Math.hypot(ray.glider.position.x, ray.glider.position.z));
      ray.glider.scale.setScalar(1.15 * edgeFade * radialFade * ease(-12, -1.4, ray.glider.position.y));
    }
  }

  // --- 6. Update Loop & Interaction ---
  function update(dt, elapsed, ctx) {
    if (Math.abs(curvTarget - curvCurrent) > 0.0004) {
      curvCurrent += (curvTarget - curvCurrent) * Math.min(1, dt * 5.0);
    }

    const t = ctx?.mergerTime ?? -1;
    const merging = t >= 0;
    const omega = 0.42 + curvCurrent * 0.48;
    orbitPhase += dt * omega;
    if (merging && (lastMergerTime < 0 || t < lastMergerTime)) startAngle = orbitPhase;
    lastMergerTime = t;
    if (burstAge < 4.0) burstAge += dt;

    // Collapse to a hot unresolved remnant, then dissolve back to the initial
    // binary to allow repeated experiments on the same spacetime surface.
    const recovery = ease(3.85, 5.4, t);
    const collapse = merging ? 1 - Math.pow(Math.max(0, 1 - t / COALESCENCE), 0.53) - recovery : 0;
    const hot = ease(0, 1.5, t) * (1 - recovery);
    const flash = ease(2.21, COALESCENCE, t) * Math.exp(-3.6 * Math.max(0, t - COALESCENCE));
    const orbitAngle = merging && t < 3.7 ? startAngle + chirpPhase(t) : orbitPhase;
    const orbitR = (5.15 - curvCurrent * 0.72) * (1 - collapse);
    const px = Math.cos(orbitAngle) * orbitR;
    const pz = Math.sin(orbitAngle) * orbitR;
    const sx = -px * 0.17;
    const sz = -pz * 0.17;
    const depth = 4.2 + curvCurrent * 10.4 + 2.0 * collapse;
    writeWaveProfile(waves, orbitPhase, burstAge, t, startAngle);
    waveMap.needsUpdate = true;

    const activeAnchors = [];
    for (let i = userAnchors.length - 1; i >= 0; i--) {
      const an = userAnchors[i];
      an.age += dt;
      if (an.age > an.maxAge) {
        userAnchors.splice(i, 1);
      } else {
        const rise = Math.min(1, an.age / 0.35);
        const fade = Math.min(1, (an.maxAge - an.age) / 2.2);
        activeAnchors.push({ x: an.x, z: an.z, strength: rise * fade });
      }
    }

    simState.curvature = curvCurrent;
    simState.depth = depth;
    simState.pulsarX = px;
    simState.pulsarZ = pz;
    simState.anchors = activeAnchors;

    manifoldUniforms.uPrimaryPos.value.set(sx, sz);
    manifoldUniforms.uFlash.value = flash;
    manifoldUniforms.uCurvature.value = curvCurrent;
    manifoldUniforms.uDepth.value = depth;
    manifoldUniforms.uPulsarPos.value.set(px, pz);

    const setAnchorUniform = (u, idx) => {
      if (idx < activeAnchors.length) {
        u.value.set(activeAnchors[idx].x, activeAnchors[idx].z, activeAnchors[idx].strength);
      } else {
        u.value.set(0, 0, 0);
      }
    };
    setAnchorUniform(manifoldUniforms.uAnchor0, 0);
    setAnchorUniform(manifoldUniforms.uAnchor1, 1);
    setAnchorUniform(manifoldUniforms.uAnchor2, 2);

    // Sync luminous 3D mini-star visuals sitting inside each dropped Gravity-Well Anchor!
    for (let i = 0; i < anchorVisuals.length; i++) {
      const grp = anchorVisuals[i];
      if (i < activeAnchors.length) {
        const an = activeAnchors[i];
        const ay = evaluateManifoldY(an.x, an.z, simState) + 0.58;
        grp.position.set(an.x, ay, an.z);
        grp.scale.setScalar(0.35 + an.strength * 0.65);
        grp.visible = true;
      } else {
        grp.visible = false;
      }
    }

    syncNarrative(ctx, false);

    // Seat fiery convective primary star cleanly inside the funnel throat
    const starY = -1.95 - curvCurrent * 0.95;
    primaryStar.position.set(sx, starY - sz * 0.20, sz);
    primaryStar.scale.setScalar(1.06 - curvCurrent * 0.14 - hot * 0.4 + flash * 0.33);
    primaryStarLight.position.copy(primaryStar.position);
    starUniforms.uTime.value = elapsed;
    starUniforms.uFlash.value = flash;
    starUniforms.uIonization.value = hot * 0.92;

    const pulsarY = starY + 0.48 * (1 - collapse) - pz * 0.20;
    pulsarGroup.position.set(px, pulsarY, pz);
    pulsarGroup.visible = collapse < 0.999;
    pulsarGroup.scale.setScalar((1.0 + hot * 0.4) * (1 - ease(0.76, 1, collapse)));
    pulsarLight.position.set(px, pulsarY + 0.4, pz);
    jetAxis.rotation.y = elapsed * (4.2 + curvCurrent * 5.2);

    // Sample the recent orbit as the separation shrinks, leaving an inspiral wake.
    const showTrail = collapse < 0.99;
    blueTrail.line.visible = amberTrail.line.visible = showTrail;
    if (showTrail) {
      const inspiral = merging && t < COALESCENCE;
      for (let i = 0; i <= trailSteps; i++) {
        const u = i / trailSteps;
        const prior = t - u * 0.71;
        const a = inspiral ? startAngle + chirpPhase(prior) : orbitAngle - u * 2.2;
        const fraction = inspiral ? Math.pow(1 - Math.max(0, prior) / COALESCENCE, 0.53) : 1 - collapse;
        const distance = (5.15 - curvCurrent * 0.72) * fraction;
        const x = Math.cos(a) * distance;
        const z = Math.sin(a) * distance;
        const k = i * 3;
        blueTrail.positions[k] = x;
        blueTrail.positions[k + 1] = starY + 0.48 * fraction - z * 0.20;
        blueTrail.positions[k + 2] = z;
        amberTrail.positions[k] = -x * 0.17;
        amberTrail.positions[k + 1] = starY + z * 0.034;
        amberTrail.positions[k + 2] = -z * 0.17;
      }
      blueTrail.publish();
      amberTrail.publish();
    }

    updateLightRays(elapsed);
  }

  function onPointerMove(raycaster) {
    if (pulsarGroup.visible && raycaster.intersectObject(pulsarCore, false).length > 0) {
      return { cursor: 'pointer', hoverLabel: '致密中子脉冲星 · 轻触加速双星旋进与引力波' };
    }
    if (raycaster.intersectObject(primaryStar, false).length > 0) {
      return curvCurrent >= 0.56
        ? { cursor: 'pointer', hoverLabel: '视界坍缩核心 · 跃入弯曲星海' }
        : { cursor: 'pointer', hoverLabel: '恒星质量核 · 轻触加深势阱并激起引力波' };
    }
    if (raycaster.intersectObject(throatHitTarget, false).length > 0) {
      return { cursor: 'pointer', hoverLabel: '视界坍缩核心 · 跃入弯曲星海' };
    }
    const manHits = raycaster.intersectObject(clickCatchPlane, false);
    if (manHits.length > 0) {
      return { cursor: 'pointer', hoverLabel: '弗拉姆时空织物 · 轻触投放星体加深弯曲' };
    }
    return null;
  }

  function onClick(raycaster, ctx) {
    // 1. Clicking orbiting pulsar accelerates inspiral + fires quadrupole GW burst!
    if (pulsarGroup.visible && raycaster.intersectObject(pulsarCore, false).length > 0) {
      triggerAction(ctx);
      return true;
    }

    // 2. Clicking primary star deepens curvature & triggers GW burst first; once deep (>= 0.56), dives into Act 3!
    if (raycaster.intersectObject(primaryStar, false).length > 0) {
      if (curvCurrent >= 0.56) {
        ctx?.audio?.playClickTone?.();
        return { action: 'transition', to: 'lensing', mode: 'well-dive' };
      }
      triggerAction(ctx);
      return true;
    }

    // 3. Clicking the deep collapsing throat funnel always dives straight into Act 3 (`lensing`)!
    if (raycaster.intersectObject(throatHitTarget, false).length > 0) {
      ctx?.audio?.playClickTone?.();
      return { action: 'transition', to: 'lensing', mode: 'well-dive' };
    }

    // 4. Clicking anywhere on the sapphire manifold drops a luminous star anchor + deepens curvature + fires GW ripple!
    const hits = raycaster.intersectObject(clickCatchPlane, false);
    if (hits.length > 0) {
      const p = hits[0].point;
      const r = Math.hypot(p.x, p.z);
      if (r > 3.5 && r < R_MAX - 1.2) {
        dropMassAnchor(p.x, p.z, ctx);
        const ySurface = evaluateManifoldY(p.x, p.z, simState);
        return { action: 'fly', target: new THREE.Vector3(p.x, ySurface + 1.6, p.z) };
      }
    }
    return false;
  }

  function onKeyAction(key, ctx) {
    if (key === 'Space') {
      triggerAction(ctx);
    }
  }

  function dispose() {
    for (const item of disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
  }

  return {
    id: 'curvature',
    title: '02 · 广义相对论 · 时空曲率',
    subtitle: 'II · GENERAL RELATIVITY & FLAMM MANIFOLD',
    shortLabel: '02 曲率',
    defaultHint: '星系物质汇聚成阱 · 轻触时空织物投放星体，或点击双星激起引力波涟漪',
    scene,
    camera,
    entryPose: {
      pos: entryPos,
      lookAt: entryLook,
      fov: 42,
    },
    avatarAnchor: new THREE.Vector3(-8.5, 4.8, 12.0),
    guideTarget: new THREE.Vector3(0, -3.2, 0),
    fitView(world, aspect) {
      // Leave room for the pulsar's full orbit on narrow portrait screens.
      const pullback = Math.max(1, 0.58 / aspect);
      world.entryPose.pos.copy(entryPos).sub(entryLook).multiplyScalar(pullback).add(entryLook);
    },
    throatPosition: throatPos.clone(),
    throatPos,
    paramConfig: {
      label: '质量曲率',
      min: 0,
      max: 1,
      initial: INITIAL_MASS,
      format: (v) => {
        const mass = (0.5 + v * 19.5).toFixed(1);
        return v > 0.88 ? `${mass} M☉ · 坍缩临界` : `${mass} M☉`;
      },
      actionLabel: '引力波脉冲',
    },
    setParam,
    triggerAction,
    advanceStory,
    onEnter,
    update,
    onPointerMove,
    onClick,
    onKeyAction,
    dispose,
  };
}
