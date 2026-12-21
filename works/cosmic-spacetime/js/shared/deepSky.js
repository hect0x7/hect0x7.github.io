// Finite stellar shells and two independently sampled layers of interstellar dust.
// The camera orbits through the field, so nearer stars drift against the nebula.
export function createDeepSky(THREE, scene, disposables, random, inclination) {
  // Bilinear texture filtering supplies the lattice interpolation. Mipmaps suppress
  // sparkle in fine tendrils when the camera dives through the scene.
  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < noise.length; i++) noise[i] = random() * 256;
  const texture = new THREE.DataTexture(noise, 256, 256);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const dome = new THREE.SphereGeometry(335, 40, 28);
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uNoise: { value: texture },
      uTilt: { value: new THREE.Vector2(Math.cos(inclination), Math.sin(inclination)) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vFar;
      void main() {
        vFar = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vFar;
      uniform sampler2D uNoise;
      uniform vec2 uTilt;
      vec3 clouds(vec2 p, float z) {
        vec3 f = vec3(0.);
        float gain = .445;
        for (int i=0; i<6; i++) {
          // Alternate projection axes so the band retains depth at grazing angles.
          f += (texture2D(uNoise, (p + vec2(z, .25*z)) / 256.).rgb - .5) * gain;
          z *= -2.07;
          p = mat2(1.64,1.32,-1.32,1.64) * p + 33.5;
          gain *= .61;
        }
        return f;
      }
      vec2 galactic(vec3 d) {
        return vec2(dot(d.xy,uTilt),dot(d.xy,vec2(-uTilt.y,uTilt.x))) + d.z * vec2(.23,-.074);
      }
      void main() {
        vec3 ray = normalize(vFar - cameraPosition);
        vec3 farDir = normalize(vFar);
        vec3 nearDir = normalize(cameraPosition + ray * 202.);
        vec2 farField = galactic(farDir);
        vec2 nearField = galactic(nearDir);
        vec3 warp = clouds(farField * 4.5, 3.*(1.+farDir.z));
        vec3 gas = clouds(farField * vec2(11.,16.) + warp.xy * 1.68, 9.*(1.+farDir.z));
        vec3 rift = clouds(nearField * vec2(12.,19.) + gas.yz * 1.8 + 12., 10.*(1.+nearDir.z));
        float h = farField.y + warp.y * .23 + gas.x * .06;
        float galacticBand = exp(-h*h*28.);
        float ridge = exp(-abs(h + rift.r * .18) * 11.);
        float nebula = max(.1, .6 + gas.x * 2.3 + warp.x);
        float extinction = 1. - smoothstep(-.08,.21, rift.x + gas.z * .6 - abs(h)*.3);
        vec3 tint = mix(vec3(.12,.42,1.),vec3(1.,.45,.18),smoothstep(-.21,.23,warp.z + gas.y));
        vec3 sky = vec3(.0011,.0021,.005);
        sky += vec3(.07,.28,.94) * nebula * (.004 + .017*galacticBand);
        sky += tint * nebula * (.027 * galacticBand + .09 * ridge) * extinction;
        sky += vec3(.21,.56,.99) * .025 * ridge * smoothstep(.09,.3,rift.g);
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const cloud = new THREE.Mesh(dome, sky);
  cloud.renderOrder = -20;
  scene.add(cloud);

  const count = 42000;
  const xyz = new Float32Array(count * 3);
  const light = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const latitude = i % 3 === 0 ? (random() + random() - 1) * .34 - .075 : random() * 2 - 1;
    const longitude = random() * Math.PI * 2;
    const radius = 76 + 218 * random();
    const ring = radius * Math.sqrt(1 - latitude * latitude);
    xyz[i*3] = ring * Math.cos(longitude);
    xyz[i*3+1] = radius * latitude;
    xyz[i*3+2] = ring * Math.sin(longitude);
    light[i*2] = random();
    light[i*2+1] = random() ** 12;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('aLight', new THREE.BufferAttribute(light, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aLight;
      varying vec2 vLight;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        float scale = clamp(180. / max(-mv.z,1.), .7, 2.);
        vLight = vec2(aLight.x, (.12 + .88*aLight.y) * scale * smoothstep(5., 44., -mv.z));
        gl_PointSize = (2. + 7. * aLight.y*aLight.y) * scale;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vLight;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float r2 = dot(p,p);
        float glow = exp(-r2*4.) * .14 + exp(-r2 * (6. + 19.*vLight.y));
        vec3 tint = mix(vec3(.56,.76,1.), vec3(1.), smoothstep(.18,.65,vLight.x));
        tint = mix(tint, vec3(1.,.67,.35), smoothstep(.7,1.,vLight.x));
        gl_FragColor = vec4(tint, glow * vLight.y);
      }
    `,
  });
  const stars = new THREE.Points(geo, mat);
  stars.rotation.z = inclination;
  stars.renderOrder = -10;
  stars.raycast = () => {};
  scene.add(stars);
  disposables.push(texture, dome, sky, geo, mat);
  return texture;
}
