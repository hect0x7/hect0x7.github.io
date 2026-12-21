// Act IV · Schwarzschild lens. Distances are in scene units at M/M₀ = 1.
const R_SHADOW = 4;
const DISK_ROLL_RAD = 7.5 * Math.PI / 180;
const MAX_INFALL = 4;
const ORBIT_ROWS = 384;
const IMPACT_STEPS = 480;
const ORBIT_TURNS = 2;

// Spherical symmetry reduces a null ray to one plane. Integrate from infinity
// once in u = r_s / r using u'' + u = 3u²/2. Angular sampling is uniform,
// but cubic impact spacing concentrates samples at the critical curve.
// RG and BA encode u and the outgoing asymptote as linearly filterable UNORM16.
function createOrbitTable(THREE) {
  const width = 4 * IMPACT_STEPS + 1;
  const height = ORBIT_ROWS + 1;
  const data = new Uint8Array(width * height * 4);
  const step = 2 * Math.PI * ORBIT_TURNS / ORBIT_ROWS;
  const accel = (u) => u * (1.5 * u - 1);
  for (let i = 0; i < width; i++) {
    const impact = Math.max(0.001, 1 + (i / IMPACT_STEPS - 1) ** 3);
    let u = 0;
    let slope = 2 / (3 * Math.sqrt(3) * impact);
    let exit = 1;
    for (let j = 0; j <= ORBIT_ROWS; j++) {
      const index = 4 * (j * width + i);
      const encoded = Math.round(65535 * u);
      data[index] = encoded >> 8;
      data[index + 1] = encoded;
      if (u >= 1 || exit < 1) continue;
      const k1 = accel(u);
      const v2 = slope + 0.5 * step * k1;
      const k2 = accel(u + 0.5 * step * slope);
      const v3 = slope + 0.5 * step * k2;
      const k3 = accel(u + 0.5 * step * v2);
      const v4 = slope + step * k3;
      const k4 = accel(u + step * v3);
      const du = step * (slope + 2 * (v2 + v3) + v4) / 6;
      if (u + du < 0) exit = (j - u / du) / ORBIT_ROWS;
      u = Math.max(0, Math.min(1, u + du));
      slope += step * (k1 + 2 * (k2 + k3) + k4) / 6;
    }
    const encoded = Math.round(65535 * exit);
    // Only the first row is read for the outgoing asymptote.
    data[4 * i + 2] = encoded >> 8;
    data[4 * i + 3] = encoded;
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Tileable fBm, generated locally. Each octave wraps so phi = ±π shares the
// same flow field, and the hardware mip chain filters the higher-order images.
function createFlowMap(THREE) {
  const size = 512;
  const data = new Uint8Array(size * size);
  const noise = new Float32Array(size * size);
  let seed = 137;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    noise[i] = seed / 4294967296;
  }
  function octave(x, y, n) {
    const u = x * n / size, v = y * n / size;
    const i = Math.floor(u), j = Math.floor(v);
    const ii = (i + 1) % n, jj = (j + 1) % n;
    const a = u - i, b = v - j;
    const t = a * a * (3 - 2 * a), s = b * b * (3 - 2 * b);
    return (noise[i + j * size] * (1 - t) + noise[ii + j * size] * t) * (1 - s)
      + (noise[i + jj * size] * (1 - t) + noise[ii + jj * size] * t) * s;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let f = 0;
      for (let n = 8, w = 0.39; n <= size; n *= 2, w *= 0.63) {
        f += w * (octave(x, y, n) - 0.5);
      }
      data[x + size * y] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + 1.4 * f)));
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const BLACKHOLE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BLACKHOLE_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime, uMass, uMerger, uJet, uHoverCore;
  uniform mat3 uWorldToLocal, uLocalToWorld;
  uniform vec4 uInfall[4];
  uniform sampler2D uOrbits, uFlow;
  varying vec3 vWorldPos;

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;
  const float RS = 1.5396007;
  const float R_DISK_OUT = 14.9;
  const vec2 unpack16 = vec2(256.0, 1.0) / 257.0;
  float sq(float x) { return x*x; }
  float bell(float x) { return exp(-x*x); }
  float flow(vec2 p) { return texture2D(uFlow, p).r; }
  float impactUV(float b) {
    float q = sign(b - 1.0) * pow(abs(b - 1.0), 1.0/3.0);
    return ((1.0 + q) * ${IMPACT_STEPS}.0 + 0.5) / ${IMPACT_STEPS * 4 + 1}.0;
  }
  float orbitU(float bx, float phi) {
    float y = (phi * (${ORBIT_ROWS}.0 / (TAU * ${ORBIT_TURNS}.0)) + 0.5) / ${ORBIT_ROWS + 1}.0;
    return dot(texture2D(uOrbits, vec2(bx, y)).rg, unpack16);
  }
  float escapeAngle(float bx) {
    return dot(texture2D(uOrbits, vec2(bx, 0.0)).ba, unpack16) * (TAU * ${ORBIT_TURNS}.0);
  }
  vec3 hash23(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }

  // Sample stars in the *outgoing* sky direction so each distorted image
  // (including those that circle the hole) resolves to the same source.
  vec3 sky(vec3 d) {
    vec2 uv = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
    float pixel = min(0.006, 0.65 * length(fwidth(uv)));
    float lat = dot(d, normalize(vec3(-0.44, 0.92, -0.16)));
    vec2 gal = vec2(uv.x, lat);
    float clouds = flow(gal * vec2(0.48, 1.07));
    float dust = flow(gal * vec2(1.14, 2.6) + clouds * 0.17);
    float band = bell(lat*6.0 + (clouds-0.5)*1.3);
    vec3 col = vec3(0.0006, 0.0010, 0.0025);
    col += mix(vec3(0.008,0.023,0.071), vec3(0.079,0.050,0.041), smoothstep(0.42,0.83,clouds))
      * (band + 0.32 * bell(lat * 2.8)) * sq(dust) * (0.20 + clouds);
    for (int i = 0; i < 3; i++) {
      float density = i == 0 ? 28.0 : (i == 1 ? 82.0 : 206.0);
      vec2 s = uv * density;
      vec3 rnd = hash23(floor(s) + float(i)*18.72);
      float mag = (rnd.z - 0.875 + band * 0.09) / (0.125 + band * 0.09);
      if (mag <= 0.0) continue;
      vec2 delta = fract(s) - (rnd.xy*0.76 + 0.12);
      float sigma = density * (i == 0 ? 0.00093 : 0.00047) * (0.6 + mag*0.58);
      float width2 = sq(sigma) + sq(density * pixel * 0.58);
      float pin = exp(-dot(delta,delta) / width2) * sq(sigma) / width2;
      float scatter = i == 0 ? 0.05*exp(-length(delta)*13.5) : 0.0;
      vec3 tint = mix(vec3(0.46,0.68,1.0), vec3(1.0,0.74,0.48), rnd.x);
      col += tint * (pin + scatter) * (i == 0 ? 2.65 : 1.31) * (0.08 + mag*mag);
    }
    return col;
  }

  // Advect two overlapping, periodically reset Keplerian flow fields to
  // retain differential rotation without winding filaments down to subpixels.
  float plasma(vec2 uv, float omega) {
    float f = fract(uTime * 0.124);
    float g = fract(f + 0.5);
    uv.y += uTime * 0.037;
    float a = flow(uv + vec2(0.0, (f - 0.5)*omega));
    float b = flow(uv + vec2(0.37, (g - 0.5)*omega));
    return mix(a, b, abs(2.0*f - 1.0));
  }

  // The ray lies in the plane spanned by eye and tangent. Sampling at a
  // range of crossing angles integrates the vertically stratified disk.
  vec4 disk(vec3 p, vec3 rayNormal, float b, float rs, float observerLapse, float layer, float flash) {
    float r = length(p);
    float rin = max(3.38, 2.18 * rs);
    if (r < rin || r > R_DISK_OUT) return vec4(0.0);
    float rn = (r-rin) / (R_DISK_OUT-rin);
    float phi = atan(p.z,p.x);
    float logR = log(r/rin);
    float omega = 1.02 * sqrt(rs / RS) * pow(r * 0.22,-1.5);
    vec2 uv = vec2(logR * 1.32 - uTime * 0.006, phi / TAU + logR * 0.24);
    float eddy = plasma(uv * vec2(0.58,1.0) + layer*0.021, omega);
    uv.x += (eddy-0.5) * 0.132 + layer*0.015;
    float strand = plasma(uv * vec2(2.95,1.0), omega);
    float thread = plasma(uv * vec2(8.3,2.0) + strand*0.021, omega*2.0);
    float sheet = 0.34*eddy + 0.45*strand + 0.21*thread;
    float clouds = plasma(uv*vec2(0.18,2.0)+0.12*vec2(strand,eddy),omega*2.0);
    float furrows = pow(max(0.0, sheet*1.85), 5.2) * (0.23 + 0.90*clouds);
    float hotEdge = bell((rn-0.092)*12.0);
    float weight = smoothstep(0.0,0.065,rn) * (1.0 - smoothstep(0.29,1.0,rn));
    float density = (0.055 + furrows + 0.26*hotEdge) * weight;
    float radiance = density * exp(-3.15*rn) * (1.0+flash*3.2);

    // Local circular speed and the actual photon direction in the static
    // emitter frame (L_z/E from the geodesic, including higher images).
    // Liouville: I_nu / nu^3 is invariant, g combines lapse and Doppler.
    float lapse = sqrt(1.0 - rs/r);
    float beta = sqrt(rs / (2.0*(r-rs)));
    float cosTheta = clamp(-rayNormal.y * b * lapse/r,-1.0,1.0);
    float doppler = sqrt(1.0-beta*beta) / (1.0-beta*cosTheta);
    float g = doppler * lapse / observerLapse;
    float beam = g*g*g;
    float heat = g * pow(1.0 + rn * 3.4,-0.61) * (0.91 + sheet * 0.44 + 0.13*hotEdge);
    vec3 tint = mix(vec3(1.0,0.054,0.007), vec3(1.0,0.41,0.122), smoothstep(0.32,0.77,heat));
    tint = mix(tint,vec3(1.0,0.84,0.60),smoothstep(0.78,1.06,heat));
    tint = mix(tint,vec3(0.137,0.53,1.34),smoothstep(0.94,1.36,heat));
    vec3 emission = tint * radiance * beam * 1.90;

    if (layer == 0.0) {
      float infall = 0.0;
      for (int i = 0; i < 4; i++) {
        if (uInfall[i].w < 0.5) continue;
        float progress = uInfall[i].z;
        float dr = r - mix(uInfall[i].x,rin + 0.25,sq(progress));
        float angle = phi - uInfall[i].y + progress*7.8 - dr*0.95;
        infall += exp(-48.0*(1.0-cos(angle))-max(0.0,dr))
          * smoothstep(-0.55,0.05,dr) * sin(progress*PI);
      }
      emission += vec3(1.0,0.79,0.42)*infall*2.6;
    }
    return vec4(emission, 1.0 - exp(-density*1.45));
  }

  // 沿弯曲的光线采样极区发光等离子体，喷流的遮挡和透镜与吸积盘共用同一条光路。
  vec3 jetEmission(vec3 p) {
    float h = abs(p.y);
    float width = 0.32 + h * 0.094;
    float r2 = dot(p.xz,p.xz) / (width*width);
    if (r2 > 3.4 || h < 2.2) return vec3(0.0);
    float axial = h - 7.6*uTime;
    float phase = 0.83*axial + 0.52*sin(1.6*h) + p.y*0.32;
    vec2 offset = vec2(cos(phase), sin(phase)) * 0.48;
    vec2 q = p.xz / width;
    float filament = exp(-43.0 * dot(q-offset,q-offset)) + exp(-48.0 * dot(q+offset,q+offset));
    float knots = pow(0.5 + 0.5*cos(axial*1.4), 5.0);
    float core = exp(-r2 * 19.5) * (0.90 + knots * 3.2);
    float sheath = exp(-r2 * 1.7) * (0.11 + 0.06 * sin(phase + q.y*3.0));
    float envelope = smoothstep(2.2,3.7,h) * (1.0-smoothstep(15.5,21.0,h));
    envelope *= 1.0 - smoothstep(1.9 + uJet*18.0,4.0 + uJet*18.0,h);
    vec3 col = vec3(0.38,0.78,1.0)*core + vec3(0.07,0.31,1.0)*(sheath + filament*1.08);
    return col * envelope * uJet * (p.y > 0.0 ? 1.28 : 0.86) / width;
  }

  void main() {
    vec3 eye = normalize(uWorldToLocal * cameraPosition);
    vec3 xAxis = normalize(cross(vec3(0.,1.,0.), eye));
    vec3 yAxis = cross(eye,xAxis);
    vec3 rd = normalize(uWorldToLocal * (vWorldPos-cameraPosition));
    float distanceToEye = length(cameraPosition);
    vec2 screen = vec2(dot(rd,xAxis),dot(rd,yAxis)) * distanceToEye / max(0.05,-dot(rd,eye));

    // Screen-plane binary approximation. The chirp's orbital separation
    // scales as (tc-t)^1/4, phase as (tc-t)^5/8. Ringdown uses retarded time.
    float t = uMerger - 2.4;
    float pre = clamp(-t/2.4,0.0,1.0);
    float flash = uMerger >= 0.0 ? bell(t*3.45) : 0.0;
    float binary = smoothstep(0.0,0.42,uMerger) * smoothstep(0.0,0.22,-t);
    float phase = 0.65 + 14.6*(1.0-pow(pre,0.625));
    vec2 separation = vec2(cos(phase),0.72*sin(phase)) * 9.0 * uMass * pow(pre,0.25);
    float mass = uMass * (1.0 - 0.24 * binary);
    float rs = RS*mass;
    float dist = length(screen);
    vec2 axis = screen / max(0.0001,dist);
    float retarded = t - dist / 10.5;
    float chirp = retarded * (36.0 + 10.0*min(0.0,retarded));
    float wave = bell(retarded*3.1) * cos(chirp);
    float crest = bell(retarded*80.0) + 0.47*bell((retarded-0.17)*60.0);
    vec2 strain = vec2(axis.x,-axis.y)*cos(chirp) + axis.yx*sin(chirp);
    vec2 plane = screen + 0.24*separation*binary + strain*bell(retarded*3.1)*0.34;
    vec2 companion = screen - 0.76*separation;
    float rc = 1.24*uMass*binary;
    if (binary > 0.0) {
      plane -= companion*sq(rc)*2.6 / (dot(companion,companion) + 0.68*sq(rc));
    }
    vec3 tangent = normalize(plane.x*xAxis + plane.y*yAxis + xAxis*1e-6);
    vec3 rayNormal = cross(eye,tangent);
    float observerLapse = sqrt(max(0.01,1.0 - rs/distanceToEye));
    float b = distanceToEye * length(plane) / (length(vec3(plane,distanceToEye))*observerLapse);
    float B = b/(4.0*mass);
    float bx = impactUV(B);
    float pixel = max(0.00035, length(vec2(dFdx(B), dFdy(B))));

    // Move the origin of the tabulated ray from infinity to the observer.
    // First post-Newtonian estimate, then one Newton correction on the LUT.
    float s = min(0.983,b / distanceToEye);
    float c = sqrt(1.0-s*s);
    float observerPhi = asin(s) - 0.5*rs*sq(1.0-c) / (max(0.001,b)*c);
    observerPhi += (rs/distanceToEye - orbitU(bx,observerPhi)) * b / (rs*c);
    observerPhi = max(0.0, observerPhi);
    float toInfinity = escapeAngle(bx) - observerPhi;
    vec3 outward = cos(toInfinity)*eye + sin(toInfinity)*tangent;
    vec3 background = sky(uLocalToWorld*outward);
    vec3 light = vec3(0.0);
    float trans = 1.0;
    float inclination = length(vec2(eye.y,tangent.y));
    float midplane = mod(atan(-eye.y,tangent.y),PI);
    float thickness = min(0.42,0.026/max(0.02,inclination));

    for (int order = 0; order < 3; ++order) {
      float phi0 = midplane + float(order)*PI;
      if (phi0 - thickness > toInfinity && B>1.0) break;
      // Resolve a central incandescent sheet plus two cooler, turbulent
      // scattering layers. Higher-order images are too thin to split.
      int last = order == 0 ? 1 : 0;
      for (int i = -last; i <= last; i++) {
        float layer = float(i);
        float phi = phi0 + layer*thickness;
        if (phi < 0.0) continue;
        float u = orbitU(bx,observerPhi + phi);
        if (u < rs/R_DISK_OUT || u > 0.46) continue;
        vec3 p = (cos(phi)*eye + sin(phi)*tangent) * (rs/u);
        vec4 column = disk(p,rayNormal,b,rs,observerLapse,layer,flash);
        float weight = i == 0 ? 1.0 : 0.18;
        light += column.rgb * weight * trans;
        trans *= 1.0 - column.a * weight;
      }
    }
    // Grazing rays can lie entirely inside the plasma without crossing
    // its midplane. Sample a radial column when viewing nearly edge-on.
    if (abs(eye.y) < 0.085 && abs(plane.y) < 1.8) {
      vec3 mist = vec3(0.0);
      float opacity = 0.0;
      for (int j = 0; j < 12; ++j) {
        float z = (11.5 - float(j)) * 1.24;
        if (z >= distanceToEye) continue;
        float phi = atan(b * (1.0-z/distanceToEye), z);
        float u = orbitU(bx,observerPhi + phi);
        if (u < rs/R_DISK_OUT || u > 0.46) continue;
        vec3 dir = cos(phi)*eye + sin(phi)*tangent;
        float fog = bell(dir.y * 48.0);
        if (fog < 0.001) continue;
        vec4 sampleD = disk(dir*(rs/u),rayNormal,b,rs,observerLapse,dir.y*23.0,flash);
        mist += (1.0-opacity) * sampleD.rgb * fog;
        opacity += (1.0-opacity) * sampleD.a * fog;
      }
      float w = (1.0-smoothstep(0.013,0.085,abs(eye.y))) * (1.0-smoothstep(1.2,1.8,abs(plane.y)));
      light = light * (1.0 - w*opacity) + w*mist*0.60;
      trans *= 1.0 - w*opacity;
    }
    if (uJet > 0.001) {
      float closest = mod(atan(tangent.y,eye.y),PI);
      for (int k = 0; k < 2; k++) {
        for (int j = -7; j <= 7; j++) {
          float phi = closest + PI*float(k) + 0.038*float(j);
          if (phi <= 0.0) continue;
          float u = orbitU(bx,observerPhi + phi);
          if (u < rs/21.0 || u > 0.83) continue;
          vec3 p = (cos(phi)*eye + sin(phi)*tangent)*(rs/u);
          light += jetEmission(p) * 0.038 * (rs/u) * mix(1.0,trans,step(midplane,phi));
        }
      }
    }

    light += background * trans * smoothstep(1.0,1.0 + pixel,B);
    // The unresolved subrings converge exponentially to the critical curve.
    // Use an area-normalized pixel footprint to keep them stable while zooming.
    float limb = -normalize(plane + 1e-6).x;
    float gain = 0.86 + 0.48 * limb;
    vec3 ringCol = mix(vec3(1.0,0.39,0.10), vec3(0.48,0.78,1.0),smoothstep(-0.85,0.60,limb));
    float width = max(0.0020,pixel*0.73);
    float edge = bell((B-1.002)/width) * (0.009/width)
      + bell((B-1.022)/width) * (0.0024/width);
    float glow = 0.16*bell((B-1.01)/0.021) + 0.042*bell((B-1.055)/0.10);
    light += ringCol * (edge + glow) * gain * (1.0+uHoverCore*0.32+flash*2.6) * mix(0.13,1.0,trans);

    if (binary > 0.0) {
      float r = length(companion)/max(0.0001,rc);
      float ang = atan(companion.y,companion.x);
      float arc = flow(vec2(r*0.68, ang/TAU + uTime*0.4));
      float knots = (0.16 + 2.4*arc*arc) * (0.82 + 0.55*sin(ang - phase));
      vec3 color = mix(vec3(1.0,0.29,0.064),vec3(0.68,0.87,1.0),smoothstep(-0.6,0.8,sin(ang-phase)));
      float rim = 3.2 * bell((r-1.01)*49.0) + knots*bell((r-1.18)*4.4);
      light *= smoothstep(0.98,1.01,r);
      light += color * binary * (rim + 0.12*bell((r-1.3)*1.8));
    }
    float fade = 1.0-smoothstep(4.75,5.5,uMerger);
    light += fade * vec3(0.26,0.62,1.0) * (0.61*crest + 0.13*max(0.0,wave))
      * smoothstep(0.70,1.08,B) * (0.63 + 0.45*dot(strain,axis));
    light += vec3(1.0,0.71,0.37)*flash*0.28*bell(screen.y*3.1)*bell(screen.x*0.08);

    gl_FragColor = vec4(light,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWorld(THREE, shared) {
  const scene = new THREE.Scene();
  scene.fog = null;
  scene.background = new THREE.Color(0x000003);
  if (shared && shared.envMap) {
    scene.environment = shared.envMap;
  }

  let mass = 1;
  const entryPos = new THREE.Vector3(0, 2.2, 21.4);
  const entryLookAt = new THREE.Vector3(0, -0.35, 0);
  const entryFov = 42;

  const camera = new THREE.PerspectiveCamera(
    entryFov,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.05,
    800
  );
  camera.position.copy(entryPos);
  camera.lookAt(entryLookAt);

  const bhQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), DISK_ROLL_RAD);
  const localToWorldMat4 = new THREE.Matrix4().makeRotationFromQuaternion(bhQuat);
  const worldToLocalMat4 = localToWorldMat4.clone().invert();
  const localToWorldMat3 = new THREE.Matrix3().setFromMatrix4(localToWorldMat4);
  const worldToLocalMat3 = new THREE.Matrix3().setFromMatrix4(worldToLocalMat4);

  // Interactive infalling relativistic plasma streaks (up to 4 active spiraling streams)
  const infallStreaks = [
    new THREE.Vector4(9.0, 0.0, 0.0, 0.0),
    new THREE.Vector4(9.0, 0.0, 0.0, 0.0),
    new THREE.Vector4(9.0, 0.0, 0.0, 0.0),
    new THREE.Vector4(9.0, 0.0, 0.0, 0.0),
  ];
  let nextInfallSlot = 0;
  let infallTriggered = false;

  const orbits = createOrbitTable(THREE);
  const flow = createFlowMap(THREE);
  const bhGeo = new THREE.SphereGeometry(85, 48, 32);
  const bhMat = new THREE.ShaderMaterial({
    vertexShader: BLACKHOLE_VERT,
    fragmentShader: BLACKHOLE_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uTime: { value: 0 },
      uOrbits: { value: orbits },
      uFlow: { value: flow },
      uMerger: { value: -1 },
      uMass: { value: mass },
      uWorldToLocal: { value: worldToLocalMat3 },
      uLocalToWorld: { value: localToWorldMat3 },
      uHoverCore: { value: 0 },
      uJet: { value: 0 },
      uInfall: { value: infallStreaks },
    },
  });
  const bhDomainMesh = new THREE.Mesh(bhGeo, bhMat);
  bhDomainMesh.frustumCulled = false;
  bhDomainMesh.renderOrder = 0;
  scene.add(bhDomainMesh);

  // Invisible hit-target for Event Horizon shadow -> Act 5 Light Cone
  const singularityGeo = new THREE.SphereGeometry(R_SHADOW * 1.06, 32, 24);
  const singularityMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    colorWrite: false,
  });
  const singularityHitMesh = new THREE.Mesh(singularityGeo, singularityMat);
  singularityHitMesh.name = 'event-horizon-portal';
  singularityHitMesh.userData.portalTarget = 'lightcone';
  scene.add(singularityHitMesh);

  // Invisible tilted equatorial disk plane for clicking infalling plasma streaks
  const diskPlaneNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(bhQuat).normalize();
  const diskPlane = new THREE.Plane(diskPlaneNormal, 0);

  let hoverTarget = 0;
  let hoverSmooth = 0;
  const tmpDiskHit = new THREE.Vector3();
  const tmpDiskLocal = new THREE.Vector3();

  let jetHeld = false;
  let jetTimer = 0;
  let jet = 0;
  function playJets(duration) {
    jetTimer = duration;
  }

  function onHold(ctx) {
    jetHeld = true;
    triggerHorizonAudio(ctx);
    ctx.setHoverLabel('极向喷流 · 松开后可拖动环绕');
    ctx.setNarrative('炽热的等离子体沿吸积盘的两极喷向深空', '松开后拖动视角 · 轻触黑洞中央进入光锥');
    return true;
  }

  function onRelease(ctx, cancelled) {
    jetHeld = false;
    playJets(cancelled ? 0 : 2.1);
    ctx.setHoverLabel('');
    ctx.setHint('长按激发喷流 · 拖动环绕 · 轻触黑洞中央穿越视界');
  }

  function fitView(world, aspect) {
    const base = Math.max(21.4, 19.4 / aspect) * (1 + Math.max(0, mass - 1) * 0.42);
    world.entryPose.pos.z = base + (Math.max(base * 1.32, 36) - base) * jet;
  }

  function triggerHorizonAudio(ctx) {
    if (!ctx) return;
    if (typeof ctx.triggerAudio === 'function') {
      ctx.triggerAudio('lensingPing');
    } else if (ctx.audio && typeof ctx.audio.playLensingPing === 'function') {
      ctx.audio.playLensingPing(0.85);
    }
  }

  function launchInfallStreak(rStart, startAngle, ctx) {
    const slot = nextInfallSlot;
    nextInfallSlot = (nextInfallSlot + 1) % MAX_INFALL;
    const rClamped = Math.max(4.6, Math.min(11.8, rStart));
    infallStreaks[slot].set(rClamped, startAngle, 0.001, 1.0);
    triggerHorizonAudio(ctx);

    if (!infallTriggered) {
      infallTriggered = true;
      ctx?.setNarrative?.(
        '被潮汐撕裂的炽热等离子沿螺旋轨道坠向视界，最后一瞬被红移定格',
        '继续拖动环绕吸积盘，或轻触中央黑洞视界穿越因果边界'
      );
    }
  }

  function setMass(m) {
    mass = Math.max(0.65, Math.min(1.45, m));
    bhMat.uniforms.uMass.value = mass;
    singularityHitMesh.scale.setScalar(mass);
  }

  function setParam(v) {
    // Allow QA/debug to trigger a clean infalling streak when parameter increases
    if (Number(v) > 0.6) {
      launchInfallStreak(9.2, 2.4, null);
    }
  }

  function triggerAction(ctx) {
    launchInfallStreak(8.8 + Math.random() * 2.4, Math.random() * Math.PI * 2, ctx);
  }

  function advanceStory(ctx) {
    if (!infallTriggered) {
      launchInfallStreak(9.4, 2.2, ctx);
      launchInfallStreak(8.2, 5.1, ctx);
      return true;
    }
    return false;
  }

  function update(dt, elapsed, ctx) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
    const active = jetHeld || jetTimer > 0;
    jetTimer = Math.max(0, jetTimer - safeDt);
    jet += ((active ? 1 : 0) - jet) * (1 - Math.exp(-safeDt * (active ? 3.6 : 1.8)));
    bhMat.uniforms.uJet.value = jet;

    bhMat.uniforms.uMerger.value = ctx?.mergerTime ?? -1;
    bhMat.uniforms.uTime.value = elapsed;

    hoverSmooth += (hoverTarget - hoverSmooth) * (1 - Math.exp(-safeDt * 9.0));
    bhMat.uniforms.uHoverCore.value = hoverSmooth;

    for (let i = 0; i < MAX_INFALL; i++) {
      if (infallStreaks[i].w > 0.5) {
        infallStreaks[i].z += safeDt * 0.42;
        if (infallStreaks[i].z >= 1.0) {
          infallStreaks[i].set(9.0, 0.0, 0.0, 0.0);
        }
      }
    }
  }

  function onEnter(ctx) {
    hoverTarget = 0;
    hoverSmooth = 0;
    infallTriggered = false;
    jetHeld = false;
    jetTimer = jet = bhMat.uniforms.uJet.value = 0;
    for (let i = 0; i < MAX_INFALL; i++) {
      infallStreaks[i].set(9.0, 0.0, 0.0, 0.0);
    }
    if (ctx && typeof ctx.setHoverLabel === 'function') {
      ctx.setHoverLabel('');
    }
    ctx?.setNarrative?.(
      '当质量坍缩至史瓦西半径之内，连光也被锁入永夜视界',
      '长按激发双极喷流 · 拖动环绕 · 轻触黑洞中央穿越视界'
    );
  }

  function onLeave(ctx) {
    hoverTarget = 0;
    jetHeld = false;
    jetTimer = jet = bhMat.uniforms.uJet.value = 0;
    if (ctx && typeof ctx.setHoverLabel === 'function') {
      ctx.setHoverLabel('');
    }
  }

  function onPointerMove(raycaster) {
    const coreHits = raycaster.intersectObject(singularityHitMesh, false);
    if (coreHits.length > 0) {
      hoverTarget = 1.0;
      return { cursor: 'pointer', hoverLabel: '轻触穿越视界 · 长按激发喷流' };
    }
    hoverTarget = 0.0;

    if (raycaster.ray.intersectPlane(diskPlane, tmpDiskHit)) {
      tmpDiskLocal.copy(tmpDiskHit).applyMatrix3(worldToLocalMat3);
      const r = Math.hypot(tmpDiskLocal.x, tmpDiskLocal.z);
      if (r >= 4.2 && r <= 12.6) {
        return { cursor: 'pointer', hoverLabel: '吸积盘 · 轻触激发坠入视界的等离子流' };
      }
    }
    return null;
  }

  function onClick(raycaster, ctx) {
    // 1. Direct click on Event Horizon shadow -> dive across causal boundary into Act 5 Light Cone
    const coreHits = raycaster.intersectObject(singularityHitMesh, false);
    if (coreHits.length > 0) {
      if (ctx && typeof ctx.setHoverLabel === 'function') {
        ctx.setHoverLabel('');
      }
      return { action: 'transition', to: 'lightcone', mode: 'horizon-dive' };
    }

    // 2. Click on accretion disk (or surrounding space) -> launch spiraling infalling plasma streak into ISCO!
    if (raycaster.ray.intersectPlane(diskPlane, tmpDiskHit)) {
      tmpDiskLocal.copy(tmpDiskHit).applyMatrix3(worldToLocalMat3);
      const r = Math.hypot(tmpDiskLocal.x, tmpDiskLocal.z);
      const ang = Math.atan2(tmpDiskLocal.z, tmpDiskLocal.x);
      launchInfallStreak(Math.max(5.2, Math.min(11.6, r)), ang, ctx);
      if (ctx && ctx.avatar && typeof ctx.avatar.flyTo === 'function') {
        ctx.avatar.flyTo(tmpDiskHit.clone());
      }
      return true;
    }

    launchInfallStreak(9.2, Math.random() * Math.PI * 2, ctx);
    return true;
  }

  function onKeyAction(key, ctx) {
    if (key === 'Space') {
      triggerAction(ctx);
    }
  }

  function dispose() {
    orbits.dispose();
    flow.dispose();
    bhGeo.dispose();
    bhMat.dispose();
    singularityGeo.dispose();
    singularityMat.dispose();
  }

  return {
    id: 'blackhole',
    title: '04 · 黑洞视界 · 史瓦西深渊',
    subtitle: 'IV · SCHWARZSCHILD EVENT HORIZON',
    shortLabel: '04 黑洞',
    defaultHint: '拖动环绕吸积盘，轻触中央黑洞视界穿越因果边界',
    scene,
    camera,
    entryPose: {
      pos: entryPos,
      lookAt: entryLookAt,
      fov: entryFov,
    },
    avatarAnchor: new THREE.Vector3(-4.5, -1.6, 11.2),
    guideTarget: new THREE.Vector3(0, 0, 0),
    corePosition: new THREE.Vector3(0, 0, 0),
    paramConfig: {
      label: '坠落吸积',
      min: 0,
      max: 1,
      initial: 0.2,
      format: () => '史瓦西视界',
      actionLabel: '激发等离子流',
    },
    setMass,
    setParam,
    triggerAction,
    advanceStory,
    update,
    fitView,
    onHold,
    onRelease,
    playJets,
    onEnter,
    onLeave,
    onPointerMove,
    onClick,
    onKeyAction,
    dispose,
  };
}
