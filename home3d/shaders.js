// 全部 GLSL 源码（WebGL2 / GLSL ES 3.00）

const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
`;

const COMMON = `
const float TAU = 6.28318530718;
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float rnd(int id, int k){ return float(pcg(uint(id)*16u+uint(k)))*(1.0/4294967296.0); }
float hg(float g, float k){ return float(pcg(uint(g)*97u+uint(k)+7777u))*(1.0/4294967296.0); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
`;

const ARCH = `
float archFork(float x){
  return smoothstep(0.40,0.82,-x);
}
float archSplit(float x){
  return archFork(x)*(0.14+0.036*sin(13.0*x+0.87));
}
float archRidge(float x, float portrait){
  float span = sqrt(max(0.02, 1.0 - 0.932*x*x));
  float height = 0.127 - (0.677 + 0.105*portrait)*(1.0 - span);
  height += 0.043*sin(3.78*x - 0.38) + 0.017*sin(7.94*x - 0.41);
  height += archFork(x)*(0.037+0.028*sin(15.0*x-2.0));
  return height + 0.008*sin(13.85*x + 0.41) - 0.075*portrait;
}
float archLift(float portrait){ return 1.0 + 1.49*portrait; }

// 位移在拱脚衰减为零。反向采样时取相反的位移量，与粒子的正向投影互逆。
float arcX(float x, float s){
  float q = clamp(x, -1., 1.);
  return x + s * (1. - q*q) / (1. + s*q);
}
float archSlide(float angle, float portrait){
  return angle * mix(.44, .50, portrait);
}
`;

// 粒子目标场（模拟着色器与直接模式渲染共用）
const SOLAR_ORBIT = `
uniform vec4 uSolar;
uniform mat3 uSolarPlane;
float orbitalRate(float r) {
  return 0.122 * inversesqrt(r * r * r);
}
vec3 orbitPoint(vec3 p) {
  return uSolar.xyz + uSolarPlane * p * uSolar.w;
}
`;

const TARGET = ARCH + SOLAR_ORBIT + `
uniform float uIntroT;
uniform float uSolarWeight;
uniform float uSolarEpoch;
uniform vec3 uSunPos;
uniform float uSunR;
uniform float uHeroMode; // 0 赤环，1 樱白与枫红的双臂星系
uniform mat3 uDiskRot;
uniform float uWorksW;
uniform float uStarW;
uniform vec4 uOrbit;
uniform vec4 uOrbitTilt;
uniform float uInspect;
uniform float uMorph;
uniform float uMorph0;
uniform int uMotifA;
uniform int uMotifB;
uniform sampler2DArray uMotifs;
uniform vec3 uMotifCenter;
uniform float uMotifScale;
uniform vec3 uTextCenter;
uniform vec3 uTextRight;
uniform vec3 uTextUp;
uniform float uTextScale;
uniform float uAmbientScale;

struct Tgt { vec3 p; float c; float b; float k; };
Tgt mixT(Tgt a, Tgt b, float w){ return Tgt(mix(a.p,b.p,w), mix(a.c,b.c,w), mix(a.b,b.b,w), mix(a.k,b.k,w)); }
float stag(float x, float s, float spread){ return smoothstep(0.0,1.0,clamp(x*(1.0+spread)-s*spread,0.0,1.0)); }

// 收尾星环的近侧和远侧都跟随同一条指针射线。
vec3 pointerDelta(vec3 point, vec3 target, vec3 camera) {
  vec3 ray = target - camera;
  vec3 delta = target - point;
  return delta - uStarW * ray * (dot(delta, ray) / max(dot(ray, ray), 0.01));
}

Tgt diskT(int id, float t){
  float s0=rnd(id,0), s1=rnd(id,1), s2=rnd(id,2), s3=rnd(id,3), kind=rnd(id,4);
  if (uHeroMode > 0.5) {
    // 两条对数螺线绕同一个中心旋转，臂间留少量散射星尘。
    if (kind < 0.14) {
      // 全画幅柔和深空散尘与花屑，填满左右呼吸感
      vec3 sp = vec3((s0 - 0.5) * 11.2, (s1 - 0.5) * 5.8 + sin(s0 * 6.28 + t * 0.18) * 0.45, (s2 - 0.5) * 4.4);
      float c = s3 < 0.48 ? (0.04 + s3 * 0.35) : (0.66 + (s3 - 0.48) * 0.65);
      return Tgt(uDiskRot * sp * uSunR + uSunPos * vec3(0.35, 1.0, 1.0), c, 0.34 + 0.30 * s2, 0.9);
    }
    float arm = kind < 0.56 ? 0.0 : TAU * 0.5;
    float r = 0.018 + 2.45 * pow(s0, 0.88);
    float g = s1 + s2 + s3 - 1.5;
    float dust = smoothstep(0.48, 0.98, s3);
    float strand = floor(s2 * 10.0) - 4.5;
    float core = exp(-r*3.7);
    float a = 4.93*log(2.42/(r+0.23)) + 0.082*t + arm;
    float fold = 0.05*strand + (0.075 + 0.79*dust)*g;
    float wave = 0.115*sin(7.8*r + t*0.23 + 1.1*strand) + 0.048*sin(21.0*r - strand*3.9);
    a += fold + wave;
    float z = (s1 - 0.5) * (0.13 + dust*0.55 + 0.1*r);
    float radial = r + 0.081*g;
    vec3 p = vec3(cos(a)*radial, sin(a)*radial, z);
    p.yz = rot(0.91)*p.yz;
    p.xy = rot(0.66 + sin(t*0.17)*0.047)*p.xy;
    p.z *= 0.51;
    float tail = 1.0 - smoothstep(0.93, 2.5, r);
    float c = kind < 0.56 ? 0.025 + s3*0.37 : 0.41 + s3*0.69;
    c = mix(c, 0.04, core);
    float star = smoothstep(0.942, 1.0, s1);
    float b = (0.45 + 1.12*tail)*(1.0 - 0.55*dust)*(0.64 + 0.72*s1) + core*2.3;
    b += star * (0.6+1.4*tail) * (0.68+0.32*sin(3.0*t+s2*62.0));
    // 缩小星系时按面积减光，避免窄屏上星核过曝。
    float scale = min(1.0, uSunR / 1.40);
    b *= scale * scale;
    vec3 n = cross(uTextRight, uTextUp);
    vec3 point = p.x*uTextRight + p.y*uTextUp + p.z*n;
    return Tgt(point * uSunR + uSunPos, c, b, 1.32);
  }
  vec3 p; float c; float b;
  if (kind < 0.051) {
    // 紧贴赤日边缘的炽白光子内环（Photon Ring）
    float r = 1.18 + (s0-0.5)*0.032;
    float ang = s1*TAU + t*1.25;
    p = vec3(cos(ang)*r, (s2-0.5)*0.01, sin(ang)*r);
    c = 0.02 + s3*0.12; b = 0.82;
  } else if (kind < 0.14) {
    // 深空微尘外晕
    vec3 dir = normalize(vec3(s0-0.5, (s1-0.5)*0.48, s2-0.5) + 1e-4);
    float r = 2.1 + pow(s3, 0.82)*9.2;
    dir.xz = rot(t*0.02*(1.0+3.0/r)) * dir.xz;
    p = dir*r; c = 0.25 + rnd(id,5)*0.82; b = 0.22;
  } else {
    // 带两道清晰开普勒共振环缝与螺旋密度波的吸积盘
    float r;
    if (kind < 0.50) {
      r = mix(1.36, 2.04, pow(s0, 1.18));
    } else if (kind < 0.80) {
      r = mix(2.18, 3.02, pow(s0, 1.1));
    } else {
      r = mix(3.18, 5.55, pow(s0, 1.35));
    }
    float om = 1.28*pow(r, -1.5);
    float ang = s1*TAU + t*om;
    r += 0.11*sin(ang*2.0 - r*2.0)*smoothstep(1.45, 2.6, r);
    float g = (s2 + s3 + rnd(id,6) - 1.5);
    float h = g*(0.005 + 0.011*r*r/5.5);
    // 外盘柔和相对论翘曲
    h += 0.075*sin(ang + 0.7)*smoothstep(2.3, 5.2, r);
    p = vec3(cos(ang)*r, h, sin(ang)*r);
    float rn = clamp((r-1.36)/4.1, 0.0, 1.0);
    c = smoothstep(0.0, 0.82, rn)*1.08 + (rnd(id,7)-0.5)*0.16;
    b = mix(0.89, 0.30, rn);
  }
  return Tgt(uDiskRot*p*uSunR + uSunPos, c, b, 1.0);
}

vec3 fallSakura(vec2 l, float gid, float t, out float fade){
  if (gid < 4.5) {
    // 五朵主视觉盛放大樱花：冠冕双花与左右两翼侧花，完整避开卡片遮挡
    vec3 center;
    float sc;
    vec2 tilt;
    if (gid < 0.5)      { center = vec3(-0.66, 0.38, 0.14); sc = 0.64; tilt = vec2( 0.16, -0.14); }
    else if (gid < 1.5) { center = vec3( 0.72, 0.36,-0.06); sc = 0.54; tilt = vec2(-0.18,  0.16); }
    else if (gid < 2.5) { center = vec3(-1.88,-0.22, 0.12); sc = 0.60; tilt = vec2( 0.14,  0.24); }
    else if (gid < 3.5) { center = vec3( 1.90,-0.28,-0.10); sc = 0.56; tilt = vec2(-0.16, -0.26); }
    else                { center = vec3( 0.02, 0.54,-0.20); sc = 0.40; tilt = vec2( 0.22,  0.08); }
    center.y += sin(t*0.36 + gid*1.9)*0.05;
    center.x += cos(t*0.28 + gid*1.4)*0.045;
    // 花瓣向外舒展，花心保留厚度。
    float radius = length(l);
    float bloom = 0.5 + 0.5 * sin(0.84 * t - gid * 1.65 - radius * 1.5);
    vec3 q = vec3(l * sc * (0.9 + 0.1 * bloom), sc * radius * radius * (0.46 - 0.3 * bloom));
    float dir = mod(gid, 2.0) < 0.5 ? 1.0 : -1.0;
    q.xy = rot(t*0.11*dir + gid*1.25)*q.xy;
    q.yz = rot(tilt.x + sin(t*0.30 + gid)*0.12)*q.yz;
    q.xz = rot(tilt.y + cos(t*0.26 + gid)*0.12)*q.xz;
    fade = 1.24;
    return center + q;
  }
  float h1=hg(gid,1.0), h2=hg(gid,2.0), h3=hg(gid,3.0), h4=hg(gid,4.0), h5=hg(gid,5.0);
  float sc = 0.36*mix(0.62, 0.98, h1);
  float ph = fract(h3 + t*mix(0.014, 0.026, h2));
  float y = mix(1.92, -1.78, ph);
  float lane = (mod(gid, 2.0) < 0.5 ? -1.0 : 1.0)*mix(0.95, 2.45, h4);
  float x = lane + sin(t*0.34 + gid*2.1)*0.18;
  float z = (h5 - 0.5)*1.25;
  fade = smoothstep(0.0, 0.12, ph)*(1.0 - smoothstep(0.86, 1.0, ph))*1.05;
  vec3 q = vec3(l*sc, 0.0);
  q.xy = rot(t*mix(-0.28, 0.28, h1) + gid)*q.xy;
  q.yz = rot(sin(t*0.40 + gid*1.7)*0.34)*q.yz;
  q.xz = rot(cos(t*0.32 + gid*1.1)*0.32)*q.xz;
  return vec3(x, y, z) + q;
}

vec3 fallLeaf(vec2 l, float gid, float t, out float fade){
  if (gid < 2.5) {
    // 三片主视觉七裂大红叶：冠冕正上方主叶 + 左右两翼舒展侧叶，七裂尖与叶柄完整展现
    vec3 center;
    float sc;
    float baseRot;
    vec2 tilt;
    if (gid < 0.5)      { center = vec3(-0.34, 0.34, 0.12); sc = 0.72; baseRot = -0.22; tilt = vec2(-0.12,  0.14); }
    else if (gid < 1.5) { center = vec3( 1.80,-0.06,-0.08); sc = 0.64; baseRot =  0.36; tilt = vec2( 0.14, -0.22); }
    else                { center = vec3(-1.84,-0.20, 0.08); sc = 0.58; baseRot = -0.44; tilt = vec2( 0.12,  0.24); }
    center.y += sin(t*0.34 + gid*2.1)*0.05;
    center.x += cos(t*0.27 + gid*1.6)*0.04;
    vec3 q = vec3(l*sc, sc*(0.21*abs(l.x) + 0.10*l.y*sin(t*1.15 + gid + l.x*2.6)));
    q.xy = rot(baseRot + sin(t*0.24 + gid*1.5)*0.08)*q.xy;
    q.yz = rot(tilt.x + sin(t*0.30 + gid)*0.10)*q.yz;
    q.xz = rot(tilt.y + cos(t*0.65 + gid)*0.33)*q.xz;
    fade = 1.18;
    return center + q;
  }
  float h1=hg(gid,1.0), h2=hg(gid,2.0), h3=hg(gid,3.0), h4=hg(gid,4.0), h5=hg(gid,5.0);
  float sc = 0.32*mix(0.68, 1.06, h1);
  float ph = fract(h3 + t*mix(0.015, 0.028, h2));
  float y = mix(1.88, -1.75, ph);
  float lane = (mod(gid, 2.0) < 0.5 ? -1.0 : 1.0)*mix(0.92, 2.38, h4);
  float x = lane + sin(t*0.36 + gid*1.9)*0.20;
  float z = (h5 - 0.5)*1.2;
  fade = smoothstep(0.0, 0.12, ph)*(1.0 - smoothstep(0.86, 1.0, ph))*0.92;
  vec3 q = vec3(l*sc, 0.0);
  q.xy = rot(t*mix(-0.30, 0.30, h1) + gid)*q.xy;
  q.yz = rot(sin(t*0.42 + gid*1.4)*0.36)*q.yz;
  q.xz = rot(cos(t*0.32 + gid)*0.34)*q.xz;
  return vec3(x, y, z) + q;
}

Tgt galaxyStar(int id,float t,float portrait){
  float layer = rnd(id,70);
  float spread = rnd(id,72)+rnd(id,73)+rnd(id,74)+rnd(id,75)-2.0;
  float x = rnd(id,76)*2.12-1.06;
  float z = (rnd(id,77)-0.5)*0.49;
  float lum = rnd(id,78);
  if(layer<0.29) x=(rnd(id,79)+rnd(id,80)+rnd(id,81)-1.5)*0.448-0.019;
  float phase = TAU*rnd(id,82);
  x += z*0.016*sin(t*0.15+phase);
  float bulge = exp2(-11.7*x*x);
  float width = 0.119+0.07*bulge+0.020*sin(18.4*x+0.2);
  float offset = spread*width + 0.017*sin(28.8*x)+0.009*sin(51.3*x-0.63);
  offset += 0.007*cos(t*0.106+phase);
  float fork = archFork(x);
  bool filament = layer<0.64;
  if(filament) offset = offset*(1.0-0.48*fork)-archSplit(x);
  float y = offset;
  float dust = offset+0.010+0.021*sin(x*11.8+0.48);
  float attenuation = 0.29+0.71*smoothstep(0.003,0.045,abs(dust));
  float c = mix(0.03,0.655,rnd(id,83))+0.21*bulge;
  float brightness = (0.098+0.263*lum*lum)*attenuation;
  if(!filament) brightness *= 1.0-0.85*smoothstep(0.75,0.94,-x);
  if(layer>0.866){
    y=(rnd(id,84)-0.46)*0.81;
    z+=0.119;
    brightness = 0.055+0.28*lum*lum;
  }
  brightness *= (0.81+0.19*sin(0.78*t+phase))*(1.0+2.44*smoothstep(0.977,1.0,lum));
  brightness *= mix(1.38,0.83,portrait);
  float angle = uOrbitTilt.z;
  float dx = archSlide(angle, portrait) * (1. + .48*z);
  float sx = arcX(x, dx);
  vec2 pos = vec2(sx, (y + archRidge(sx,portrait))*archLift(portrait));
  if (layer > .866) {
    vec2 pole = vec2(0., -.18 - .36 * portrait);
    pos = pole + rot(-angle * (.71+.68*z)) * (vec2(x,y*archLift(portrait))-pole);
  }
  return Tgt(vec3(pos,z),c,brightness,6.6);
}

Tgt titleT(ivec2 tc, float t){
  vec4 d = texelFetch(uMotifs, ivec3(tc,0), 0);
  float c = d.w;
  vec3 n = cross(uTextRight, uTextUp);
  float sweep = fract(t*0.36)*1.7 - 0.85;
  float dSweep = (d.x - sweep)/0.14;
  float glint = 1.0 + 0.42*exp(-(dSweep*dSweep));
  return Tgt(uTextCenter + (uTextRight*d.x + uTextUp*d.y)*uTextScale + n*d.z*uTextScale, c, 0.10*glint, 11.2);
}

Tgt finaleT(int id, ivec2 tc, float t){
  if (rnd(id,30) < 0.71) {
    Tgt star = galaxyStar(id, t, uOrbitTilt.x);
    vec3 offset = star.p;
    offset.xy = rot(uOrbitTilt.y) * offset.xy;
    vec3 normal = cross(uTextRight, uTextUp);
    vec3 axis = uTextRight * offset.x + uTextUp * offset.y + normal * offset.z * 0.24;
    return Tgt(uOrbit.xyz + axis * uOrbit.w, star.c, star.b, star.k);
  }
  vec4 d = texelFetch(uMotifs, ivec3(tc,6), 0);
  vec3 q = d.xyz + vec3(sin(t*0.05+d.w*30.0), cos(t*0.04+d.w*20.0), 0.0)*0.08;
  float tw = 0.35 + 0.65*pow(0.5+0.5*sin(t*(0.5+d.w*1.6)+d.w*60.0), 2.6);
  float cc = fract(d.w*7.31) > 0.84 ? 0.92 : 0.06 + fract(d.w*3.7)*0.26;
  return Tgt(q, cc, 0.45*tw, 0.9);
}

Tgt motifT(int m, int id, ivec2 tc, float t){
  vec4 d = texelFetch(uMotifs, ivec3(tc, m), 0);
  vec3 p = d.xyz; float c = d.w; float b = 1.0;
  if (m == 1) {
    bool wake = c < 0.;
    float r = wake ? -c : length(p.xz);
    p.xz = rot((t-uSolarEpoch) * orbitalRate(r)) * p.xz;
    if (wake) c = .04 + .28 * rnd(id,18);
    // 内圈保持细密，主带与远处的尘埃亮度错落。
    float intensity = r < 0.93 ? 0.235 : (r < 1.16 ? 0.68 : 0.89);
    b = (wake ? 0.96 : intensity) * (0.58 + 0.85 * rnd(id,17));
    return Tgt(orbitPoint(p), c, b, 6.6);
  } else if (m == 2) {
    float wv = sin(p.x*1.65 - t*1.15 + p.y*0.55)*0.10 + sin(p.x*3.4 - t*1.85 + p.y*1.0)*0.025;
    p.z += wv*(0.40 + 1.20*clamp(p.x/2.55+0.5, 0.0, 1.0));
    p.y += wv*0.22 + 0.235*(1.0-uInspect);
    p.xz = rot(0.06 + 0.045*sin(0.65*t))*p.xz;
    p.yz = rot(-0.07)*p.yz;
    b = c > 0.7 ? 1.28 : 1.02;
  } else if (m == 3) {
    float fade;
    p = fallSakura(d.xy, d.z, t, fade);
    b = fade;
  } else if (m == 4) {
    float fade;
    p = fallLeaf(d.xy, d.z, t, fade);
    b = fade;
  } else if (m == 5) {
    // 5 页全息漫画分格冠冕长廊：中间拱起露于卡片上方，两侧斜展于卡片两翼
    float pid = d.z;
    float idx = pid - 2.0;
    vec3 q = vec3(d.xy*1.16, 0.0);
    // 顺着书脊弯折，翻页从右侧依次传到左侧，页面分格随纸面运动。
    float bend = pow(0.5 + 0.5 * cos(t*1.42 + idx*0.85), 3.0);
    float x = d.x + 0.52;
    float angle = bend * x * 1.05;
    q.x += x * (cos(angle) - 1.0) * 0.52;
    q.z += 0.06*cos(d.x*2.6) + x * sin(angle) * 0.54;
    q.xz = rot(-idx*0.24 + sin(t*0.32 + pid*1.15)*0.07)*q.xz;
    q.yz = rot(-0.08 + cos(t*0.26 + pid*0.9)*0.045)*q.yz;
    q.x += idx*0.98;
    q.y += 0.22 - idx*idx*0.09 + sin(t*0.38 + pid*1.3)*0.035;
    q.z -= abs(idx)*0.30;
    p = q;
    b = c > 0.7 ? 1.44 : 1.14;
  }
  return Tgt(uMotifCenter + p*uMotifScale, c, b, 6.6);
}

Tgt ambientT(int id, float t){
  float a=rnd(id,21), bq=rnd(id,22), cq=rnd(id,23);
  float y = fract(bq + t*0.008*(0.5+a))*8.0 - 4.0;
  vec3 p = vec3((a*2.0-1.0)*7.2*uAmbientScale, y, mix(-7.0, 2.2, cq));
  float f = smoothstep(-4.0,-3.0,y)*(1.0-smoothstep(3.0,4.0,y));
  return Tgt(uMotifCenter + p, 0.12 + rnd(id,24)*0.88, 0.26*f, 0.75);
}

Tgt voidT(int id, float t){
  float u = rnd(id,25)*2.0-1.0; float ph = rnd(id,26)*TAU; float s = sqrt(1.0-u*u);
  vec3 dir = vec3(s*cos(ph+t*0.08), u*0.62, s*sin(ph+t*0.08));
  return Tgt(vec3(0.0, 0.15, -0.4) + dir*mix(4.2, 8.6, rnd(id,27)), 0.18, 0.14, 1.2);
}

Tgt computeTargetM(int id, ivec2 tc, float t, float morphVal){
  // 作品的粒子汇成海上的星系。进入下一幕后不再模拟首屏的两条旋臂。
  Tgt r;
  float si = stag(uStarW, rnd(id,16), 0.55);
  if (si > 0.0) {
    r = finaleT(id,tc,t);
    if (si >= 1.0) return r;
  }
  float wi = uStarW > 0.0 ? 1.0 : stag(uWorksW, rnd(id,13), 0.55);
  if (wi < 1.0) r = diskT(id, t);
  if (wi > 0.0) {
    Tgt m;
    if (rnd(id,14) > 0.95) {
      m = ambientT(id, t);
    } else {
      // 停稳时只取当前造型。过渡时共用同一段采样逻辑，避免驱动展开多份花叶动画。
      Tgt a;
      for (int i = morphVal >= 1.0 ? 1 : 0; i < 2; ++i) {
        m = motifT(i == 0 ? uMotifA : uMotifB, id, tc, t);
        if (i == 0) a = m;
      }
      if (morphVal < 1.0) {
        // 一阵风由右向左揭开下一件作品，卷起的粒子沿法线离开原平面。
        float offset = clamp(0.5 - 0.14 * (a.p.x + m.p.x) / uMotifScale, 0.0, 1.0);
        float seed = rnd(id,15);
        float mi = stag(morphVal, mix(offset, seed, 0.38), 2.8);
        float lift = 4.0 * mi * (1.0 - mi);
        m = mixT(a, m, mi);
        m.p += uMotifScale * lift * vec3(0.48*(1.0 - 2.0*mi), 0.26, seed*1.15 - 0.42);
        m.b *= 1.0 - 0.58 * lift;
      }
    }
    if (si > 0.0) r = mixT(m, r, si);
    else if (wi < 1.0) r = mixT(r, m, wi);
    else r = m;
  }
  if (uIntroT < 2.25 && uWorksW < 0.35 && uStarW < 0.1) {
    float s9 = rnd(id,9);
    float arrive;
    if (rnd(id,8) < 0.15) {
      vec4 dT = texelFetch(uMotifs, ivec3(tc,0), 0);
      // 字形随日冕亮起，从中心向两侧散入轨道。
      float tear = 0.60 + abs(dT.x)*0.50 + rnd(id,10)*0.20;
      float tw = (1.0 - smoothstep(tear, tear+0.62, uIntroT))*(1.0 - uWorksW*2.8);
      tw = clamp(tw, 0.0, 1.0);
      r = mixT(r, titleT(tc,t), tw);
      arrive = smoothstep(0.0, 0.26 + s9*0.17, uIntroT);
    } else {
      arrive = smoothstep(0.10 + s9*0.65, 0.90 + s9*0.86, uIntroT);
    }
    if (arrive < 1.0) r = mixT(r, voidT(id, t), 1.0 - arrive);
  }
  return r;
}

Tgt computeTarget(int id, ivec2 tc, float t){
  return computeTargetM(id, tc, t, uMorph);
}
`;

export const FULLSCREEN_VS = HEADER + `
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  vUv = p;
  gl_Position = vec4(p*2.0-1.0, 0.0, 1.0);
}`;

export const SIM_FS = HEADER + `out vec4 color;
void main(){ color = vec4(0.0); }`;

const SIM_BODY = `
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uDt;
uniform int uTexW;
uniform int uNeedVelDiff;
uniform vec4 uGrav;
uniform vec3 uCamFwd;
uniform vec3 uCamPos;
uniform vec3 uDrift;
uniform vec4 uPulse[4];
uniform float uSwirl;
uniform vec3 uDiskAxis;
uniform float uK;
uniform float uDamp;
uniform float uTurb;
out vec4 oPos;
out vec4 oVel;
void main(){
  int id = gl_VertexID;
  ivec2 tc = ivec2(id % uTexW, id / uTexW);
  vec3 p = position.xyz, v = velocity.xyz;
  gl_Position = vec4(0.0,0.0,0.0,1.0);
  // 需要差分时先算上一帧，再算当前帧。目标场只编译一次。
  Tgt T;
  vec3 previous;
  for (int i = uNeedVelDiff; i >= 0; --i) {
#ifdef AT_SEA
    float t = uTime - float(i)*uDt;
    float blend = stag(uStarW, rnd(id,16), 0.55);
    T = finaleT(id, tc, t);
    if (blend < 1.0) {
      Tgt last;
      if (rnd(id,14) > 0.95) last = ambientT(id,t);
      else last = motifT(1,id,tc,t);
      T = mixT(last,T,blend);
    }
#else
    T = computeTargetM(id, tc, uTime - float(i)*uDt, i == 0 ? uMorph : uMorph0);
#endif
    if (i == 1) previous = T.p;
  }
  vec3 vT;
  if (uNeedVelDiff == 1) {
    vT = (T.p - previous)/max(uDt, 1e-4);
    float vTl = length(vT);
    if (vTl > 14.5) vT *= 14.5/vTl;
  } else {
    // 稳态省去第二次目标场求值，吸积盘轨道采用解析切向速度近似
    vec3 relT = T.p - uSunPos;
    float rT = max(length(relT)/max(uSunR, 0.25), 1.15);
    float diskW = (1.0 - uWorksW)*(1.0 - uStarW);
    vT = cross(-uDiskAxis, relT)*(1.28*pow(rT, -1.5)*diskW*(1.0-uHeroMode));
  }
  vec3 toT = T.p - p;
  float k = uK*T.k;
  // 文字与作品母题锁定阶段（T.k > 2.0）采用微过阻尼并抑制背景乱流，确保造型如星钻般清晰锐利
  float lockF = smoothstep(2.0, 5.0, T.k);
  float damp = mix(uDamp*sqrt(T.k), 2.12*sqrt(k), lockF);
  vec3 acc = toT*k + (vT - v)*damp;
  // 指针小引力源（偏折 + 涡旋）
  vec3 dg = pointerDelta(p, uGrav.xyz, uCamPos);
  float d2 = dot(dg,dg) + 0.24;
  float inv = uGrav.w/(d2*sqrt(d2))*mix(1.0, mix(0.42,1.05,uStarW), lockF);
  acc += dg*inv + cross(uCamFwd, dg)*inv*0.92;
  acc += uDrift / (1.0 + d2 * 1.45);
  // 点击冲击波脉冲
  for (int i=0;i<4;i++){
    vec4 pu = uPulse[i];
    float age = uTime - pu.w;
    if (age > 0.0 && age < 2.2) {
      vec3 dp = -pointerDelta(p, pu.xyz, uCamPos);
      float dd = length(dp);
      float R = age*5.2;
      float dPulse = (dd - R)/0.75;
      float f = exp(-(dPulse*dPulse))*exp(-age*1.45)*36.0;
      acc += dp/max(dd,1e-3)*f;
    }
  }
  float freeF = 1.0 - lockF*0.92;
  // 绕吸积盘法线的引力旋流（撕裂瞬间形成双旋臂潮汐流）
  vec3 rel = p - uSunPos;
  acc += cross(uDiskAxis, rel)*(uSwirl*freeF)/(dot(rel,rel)+0.85);
  // 预烘焙噪声纹理空间湍流（替代每粒子 3 次实时 3D Simplex Noise）
  float far = min(length(toT), 3.5);
  vec3 nz = texture(uNoise, p.xz*0.075 + vec2(p.y*0.043, uTime*0.012)).rgb*2.0 - 1.0;
  acc += nz*uTurb*freeF*(0.22 + far);
  v += acc*uDt;
  float sp = length(v);
  if (sp > 38.0) v *= 38.0/sp;
  p += v*uDt;
  // 随云带加快跟随速度，避免拖动时形成分离的第二层银心。
  float follow = smoothstep(.9,1.,uStarW) * smoothstep(.0,.083,abs(uOrbitTilt.w)+abs(uOrbitTilt.z));
  // 长按移镜时让日心与轨道同步，离开后保留过渡惯性。
  follow = max(follow, uSolarWeight * .76);
  p += (T.p-p) * (1.0-exp(-18.0*uDt*follow));
  v *= exp(-7.*uDt*follow);
  oPos = vec4(p, T.c);
  oVel = vec4(v, T.b);
}`;

export const SIM_VS = HEADER + COMMON + TARGET + SIM_BODY;
export const FINALE_VS = HEADER + COMMON + TARGET + '#define AT_SEA\n' + SIM_BODY;

// 支持浮点模拟时，顶点阶段直接读取模拟结果，省去整套目标场的重复编译。
export function particleVertex(direct) {
  return HEADER + COMMON + (direct ? '#define DIRECT_PARTICLES\n' : '') + TARGET + PARTICLE_BODY;
}

// 入口的旋转与收缩在相同的投影空间里计算，球体、星环和碎石不会分成两层。
const INFALL = `
uniform vec3 uInfall;
uniform float uAspect;
uniform float uFocus;
float projectInfall(inout vec4 clip) {
  if (uInfall.z <= 0.0) return 0.0;
  vec2 aspect = vec2(uAspect, 1.0);
  vec2 center = uInfall.xy * (1.0 - smoothstep(0.04, 0.45, uInfall.z));
  vec3 d = vec3((clip.xy / clip.w - center) * aspect, (clip.w - uFocus) / uFocus);
  float radius = length(d);
  float orbit = smoothstep(0.02, 0.40 + 0.21 * smoothstep(0.0, 1.9, radius), uInfall.z);
  float fall = orbit * orbit;
  d.xy = rot(-fall * (1.34 + 1.76 / (0.45 + radius))) * d.xy;
  d.yz = rot(0.56 * fall) * d.yz;
  clip.xy = (center + d.xy * (1.0 - fall) / aspect) * clip.w;
  return fall;
}
`;

const PARTICLE_BODY = INFALL + `
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
uniform vec4 uDusk;
uniform int uTexW;
uniform mat4 uVP;
uniform float uViewH;
uniform float uProjY;
uniform vec3 uSunScr;
uniform float uSize;
uniform float uAperture;
uniform float uIntensity;
uniform float uTheme;
uniform float uHorizon;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec4 uGrav;
out vec3 vColD;
out vec3 vColL;
out float vAL;

vec3 rampDark(float c){
  vec3 a=vec3(1.0,0.94,0.95);
  vec3 b=vec3(1.0,0.58,0.68);
  vec3 cc=vec3(0.88,0.12,0.15);
  vec3 d=vec3(0.96,0.28,0.12);
  vec3 e=vec3(1.0,0.62,0.32);
  c = clamp(c, 0.0, 2.0);
  if (c < 0.5) return mix(a,b,c*2.0);
  if (c < 1.0) return mix(b,cc,(c-0.5)*2.0);
  if (c < 1.5) return mix(cc,d,(c-1.0)*2.0);
  return mix(d,e,(c-1.5)*2.0);
}
vec3 rampInk(float c){
  // 和纸水墨色板：浓墨 #14110d → 松烟淡墨 → 朱砂印红 #c3272b → 赭石金红
  vec3 inkDeep = vec3(0.078, 0.066, 0.051);
  vec3 inkMid  = vec3(0.20, 0.17, 0.145);
  vec3 vermil  = vec3(0.765, 0.153, 0.169);
  vec3 autumn  = vec3(0.68, 0.22, 0.11);
  c = clamp(c, 0.0, 2.0);
  if (c < 0.45) return mix(inkDeep, inkMid, c/0.45);
  if (c < 0.85) return mix(inkMid, vermil, smoothstep(0.45, 0.85, c));
  return mix(vermil, autumn, clamp((c - 0.85)/0.8, 0.0, 1.0));
}

// 暗色发光、浅色着墨。两端沿同一混合曲线换色，首屏和尾声仍用原有色板。
vec3 workColor(int layer, float pigment, vec3 base, bool ink) {
  float c = smoothstep(0.08, 0.96, pigment);
  if (layer == 1) return ink ? mix(vec3(0.27,0.15,0.13), vec3(0.71,0.11,0.05), c)
                             : mix(vec3(1.0,0.85,0.68), vec3(1.0,0.057,0.09), c);
  if (layer == 3) return ink ? mix(vec3(0.30,0.12,0.20), vec3(0.77,0.18,0.34), c)
                             : mix(vec3(1.0,0.84,0.88), vec3(1.0,0.17,0.38), c);
  if (layer == 4) return ink ? mix(vec3(0.54,0.20,0.04), vec3(0.68,0.08,0.04), c)
                             : mix(vec3(1.0,0.70,0.20), vec3(1.0,0.12,0.035), c);
  if (layer == 5) return ink ? mix(vec3(0.10,0.10,0.17), vec3(0.30,0.22,0.61), c)
                             : mix(vec3(0.78,0.83,1.0), vec3(0.36,0.29,1.0), c);
  return base;
}

void main(){
  int id = gl_VertexID;
  ivec2 tc = ivec2(id % uTexW, id / uTexW);
  vec3 p; vec3 v; float c; float b;
#ifdef DIRECT_PARTICLES
  Tgt T = computeTarget(id, tc, uTime);
  p = T.p; c = T.c; b = T.b; v = vec3(0.0);
  vec3 dg = pointerDelta(p, uGrav.xyz, uCamPos); float d2 = dot(dg,dg)+0.3;
  p += dg*uGrav.w*0.04/d2;
#else
  p = position.xyz; c = position.w; v = velocity.xyz; b = velocity.w;
#endif
  float orbit = rnd(id,30) < 0.71 ? uHorizon : 0.0;
  vec4 clip = uVP*vec4(p, 1.0);
  bool bad = any(isnan(p)) || any(isinf(p)) || isnan(b) || isnan(c) || any(isnan(v));
  if (bad || clip.w < 0.08 || b <= 0.001) {
    gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0;
    vColD = vec3(0.0); vColL = vec3(0.0); vAL = 0.0; return;
  }
  float sizeW = uSize*(0.62 + rnd(id,20)*0.76)*mix(1.0, 1.18, uTheme)*mix(1.0, mix(0.88, 1.12, uTheme), uWorksW);
  float glitter = smoothstep(0.986, 1.0, rnd(id,1));
  sizeW *= 1.0 + orbit * (0.095 + 0.90 * glitter);
  sizeW *= 1.0 + 1.3*glitter*uHeroMode*(1.0 - max(uWorksW,uStarW));
  float px = sizeW*uProjY*0.5*uViewH/clip.w;
  float coc = uAperture*abs(1.0/uFocus - 1.0/clip.w)*uViewH;
  float sz = max(px + coc, 1.35);
  float energy = min(1.0, (px*px + 0.68)/(sz*sz));
  float speed = length(v);
  float heat = clamp(speed*0.055, 0.0, 1.0);
  vec3 rd = normalize(p - uCamPos);
  float dop = dot(v, -rd)/max(speed, 0.25);
  float dopBoost = 1.0 + 0.5*clamp(dop, -1.0, 1.0)*smoothstep(0.15, 0.9, speed);
  vec2 screen = clip.xy / clip.w * 0.5 + 0.5;
  vec2 delta = (screen - uDusk.xy) * vec2(uAspect, 1.0);
  float skyMask = smoothstep(0.0, 0.019, delta.y);
  float horMask = mix(1.0, skyMask * mix(0.37, 1.0, orbit), uHorizon);
  vec2 ndcP = clip.xy/clip.w;
  float leftSpace = smoothstep(-0.48, 0.18, ndcP.x);
  vec2 toSun = ((ndcP + 1.0)*0.5 - uSunScr.xy)*vec2(uAspect, 1.0);
  float discDistance = length(toSun)/max(uSunScr.z, 0.001);
  float discMask = mix(mix(0.09, 1.0, smoothstep(0.86, 1.16, discDistance)), 1.0, step(0.5, uHeroMode));
  // 作品区左上角标题避让区：亮色水墨模式下更明显，避免高密度粒子直穿文字
  float worksCorner = (1.0 - smoothstep(-0.60, -0.20, ndcP.x))*smoothstep(0.16, 0.56, ndcP.y);
  float worksReadability = 1.0 - worksCorner*mix(0.58, 0.88, uTheme);
  float readability = mix(mix(0.25, 1.0, leftSpace)*discMask, mix(worksReadability, 1.0, uInspect), uWorksW);
  readability = mix(readability, 1.0, uStarW);
  float wBoostD = mix(1.0, 1.08, uWorksW);
  float wBoostL = mix(0.85, 2.15, uWorksW);

  float aD = b*energy*uIntensity*wBoostD*(1.0 + heat*1.05)*dopBoost*horMask*readability;
  aD *= 1.0 + orbit * (0.43 + 1.56 * glitter);
  vec3 dark = rampDark(c);
  vec3 light = rampInk(c);
  if (uWorksW > 0.0) {
    float blend = smoothstep(0.08, 0.92, uMorph);
    dark = mix(dark, mix(workColor(uMotifA,c,dark,false), workColor(uMotifB,c,dark,false), blend), uWorksW);
    light = mix(light, mix(workColor(uMotifA,c,light,true), workColor(uMotifB,c,light,true), blend), uWorksW);
  }
  float warmth = smoothstep(0.36, 1.0, c);
  vec3 starlight = mix(vec3(0.31,0.60,1.0), vec3(1.0,0.94,0.87), smoothstep(0.0,0.44,c));
  starlight = mix(starlight, vec3(1.0,0.32,0.145), warmth);
  dark = mix(dark, starlight, orbit);
  light = mix(light, mix(vec3(0.115,0.195,0.31), vec3(0.55,0.166,0.095), warmth), orbit);
  vec3 colD = mix(dark, vec3(1.0, 0.92, 0.90), heat*0.35);
  colD *= 1.0 + 0.45*smoothstep(0.65, 1.0, c);
  vColD = colD*aD;

  vColL = mix(light, vec3(0.66, 0.31, 0.29), 0.24*(1.0 - max(uWorksW, uStarW)));
  vAL = clamp(b*energy*uIntensity*wBoostL*horMask*(1.0 + heat*0.35)*readability, 0.0, 0.92);

  vAL *= 1.0 - orbit * 0.26;
  vAL *= 1.0 - .44 * uSolarWeight;

  if (uInfall.z > 0.0) {
    float fall = projectInfall(clip);
    float visible = 1.0 - smoothstep(0.72, 0.98, fall);
    vColD *= visible;
    vAL *= visible;
  }
  gl_PointSize = min(sz, 56.0);
  gl_Position = clip;
}`;

export const PARTICLE_FS = HEADER + `
in vec3 vColD;
in vec3 vColL;
in float vAL;
uniform float uTheme;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord*2.0 - 1.0;
  float d2 = dot(q,q);
  if (d2 > 1.0) discard;
  float gD = exp(-d2*3.2);
  float gL = exp(-d2*3.0);
  vec3 cD = vColD*gD;
  float aL = clamp(vAL*gL, 0.0, 0.90);
  vec3 cL = vColL*aL;
  o = vec4(mix(cD, cL, uTheme), aL*uTheme);
}`;

export const BG_FS = HEADER + COMMON + ARCH + `
in vec2 vUv;
out vec4 o;
uniform sampler2D uNoise;
uniform vec3 uCamPos;
uniform vec3 uCamR;
uniform vec3 uCamU;
uniform vec3 uCamF;
uniform vec2 uTanHalf;
uniform float uTheme;
uniform float uTime;
uniform float uHorizon;
uniform vec4 uDusk;
uniform vec3 uSunPos;
uniform float uSunR;
uniform float uHeroMode; // 0 赤环，1 樱白与枫红的双臂星系
uniform float uSunVis;
uniform vec4 uOrbitTilt;
uniform vec2 uRes;

float h31(vec3 p){ p = fract(p*vec3(443.897,441.423,437.195)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }

vec3 stars(vec3 rd){
  vec3 acc = vec3(0.0);
  for (int l=0; l<2; l++){
    float sc = l==0 ? 120.0 : 260.0;
    vec3 p = rd*sc;
    vec3 cell = floor(p);
    float h = h31(cell + float(l)*17.0);
    float th = l==0 ? 0.994 : 0.998;
    if (h > th) {
      vec3 off = vec3(h31(cell+1.3), h31(cell+2.7), h31(cell+5.1)) - 0.5;
      vec3 f = fract(p) - 0.5 - off*0.6;
      float d = length(f);
      float br = (h - th)/(1.0 - th);
      float tw = 0.7 + 0.3*sin(uTime*(1.0+h*3.0) + h*90.0);
      float s = 1.0 - smoothstep(0.0, 0.22, d);
      vec3 sc2 = mix(vec3(1.0,0.86,0.84), vec3(0.86,0.9,1.0), h31(cell+9.0));
      acc += sc2*s*s*(0.18+br*0.80)*tw*(l==0?1.0:0.55);
    }
  }
  return acc;
}

float archCloud(vec2 v){
  return exp2(-dot(v,v));
}
float archDust(vec2 uv){
  vec4 n = textureLod(uNoise, uv, 0.0);
  return dot(n - vec4(0.5,0.5,0.68,0.5),vec4(1.2,-0.84,0.42,0.41));
}

// 银道投影中，银心周围的尘带比远处的星云有更密的细节。
vec3 galaxySky(vec2 p, vec3 field, float px, float t, float portrait, float angle){
  float travel = archSlide(angle,portrait);
  vec2 ray = p;
  float x = arcX(p.x, -travel);
  float y = p.y/archLift(portrait) - archRidge(p.x, portrait);
  p = vec2(x,(y+archRidge(x,portrait))*archLift(portrait));
  float bulge = exp2(-11.7*x*x);
  vec2 uv = vec2(x,y);
  vec4 neb = textureLod(uNoise, uv*vec2(0.81,1.33) + vec2(0.713,0.22), 0.0);
  vec2 warp = (neb.rg - 0.5)*vec2(0.126,0.153);
  vec2 u = uv + warp - vec2(.018,.014)*travel;
  float coarse = archDust(u*vec2(1.53,2.20)+0.29);
  float cloud = archDust(rot(0.61)*u*3.85+vec2(0.385,0.62));
  float fleck = archDust(rot(-0.79)*u*10.6 + 0.12);
  float fine = archDust(p*24.7+u*5.15);
  float knots = coarse + 0.7*cloud + 0.37*fleck + 0.24*fine;
  float broad = y + 0.39*warp.y + 0.028*coarse + 0.026*cloud;
  float density = 0.076 + 0.037*bulge + 0.013*sin(18.4*x+0.2);
  float band = exp2(-broad*broad/(density*density));
  float fork = archFork(x);
  float thread = broad + archSplit(x) + 0.044*cloud + 0.024*fleck;
  float spray = exp2(-510.0*thread*thread)*fork;
  float gaps = clamp(0.47 + 1.94*knots - 1.3*coarse,0.04,1.49);
  float fray = 1.0 - smoothstep(0.72,0.936,-x);
  band *= mix(1.0, fray*clamp(0.62+1.82*knots,0.06,1.12), fork);
  float roundness = 0.62 + 0.38*exp2(-x*x*1.87);
  float starsWide = band*roundness*clamp(0.71+1.19*knots+0.83*(neb.b-0.59),0.08,1.64);
  vec2 corePos = vec2(x+0.026+warp.x*0.5, broad-0.026);
  float granules = clamp(0.99+1.62*knots+0.35*fine,0.23,1.85);
  float core = 0.37*archCloud(corePos*vec2(3.85,8.7))
             + 0.56*archCloud(corePos*vec2(8.8,15.4))
             + 0.34*archCloud((corePos-vec2(0.057,0.017))*vec2(15.4,23.3));
  core *= granules;
  float dustLine = y + warp.y + travel*.029 + 0.010 + 0.021*sin(x*11.8+0.48)
                 + 0.049*cloud + 0.022*fleck + 0.011*fine;
  float width = 0.012 + 0.015*bulge + 0.009*coarse;
  float lane = exp2(-dustLine*dustLine/max(0.00005,width*width));
  float branch = dustLine - 0.046 + 0.059*sin(x*5.9-0.42)+0.14*x + 0.044*coarse;
  float split = exp2(-2500.0*branch*branch)*bulge;
  float dust = clamp((lane+0.75*split)*(0.81+0.93*cloud-0.7*fleck)+0.13*coarse,0.0,1.0);
  float transmission = exp2(-3.68*dust);
  float fading = 1.0-smoothstep(0.88,1.08,abs(x));
  float freeLight = fading*transmission;
  float embers = archCloud((u-vec2(-0.305,0.041))*vec2(25.,34.))
                +archCloud((u-vec2( 0.419,-0.016))*vec2(15.,53.))
                +archCloud((u-vec2( 0.24,0.051))*vec2(58.,41.));
  embers *= max(0.0,0.60 + 1.64*cloud + 1.48*fleck + 0.89*fine);
  // 左臂逐渐散成两缕碎云，疏散星团藏在分岔处和右臂的暗带上。
  float clusters = archCloud((uv-vec2(-0.637,-0.074))*vec2(22.,39.))
                 + archCloud((uv-vec2(-0.783,0.032))*vec2(29.,46.))
                 + archCloud((uv-vec2( 0.318,0.019))*vec2(21.,26.))
                 + archCloud((uv-vec2( 0.528,-0.044))*vec2(32.,31.));
  float blue = clusters*clamp(0.49+1.60*cloud+1.12*fleck,0.0,1.23);
  vec3 night = field + vec3(0.018,0.026,0.044)*roundness;
  float halo = exp2(-18.0*broad*broad)*fading;
  halo *= 1.0 - 0.48*fork;
  night += vec3(0.051,0.031,0.047)*halo;
  night += vec3(0.062,0.091,0.15)*spray*gaps + vec3(0.039,0.070,0.177)*blue;
  vec3 nebula = mix(vec3(0.115,0.160,0.24),vec3(0.22,0.125,0.123),smoothstep(-0.34,0.68,coarse+0.31*bulge));
  vec3 gold = mix(vec3(0.39,0.153,0.091),vec3(0.65,0.478,0.32),1.0-dust);
  vec3 glow = starsWide*nebula + core*gold + vec3(0.235,0.042,0.058)*embers;

  // 远景未分辨星野的闪烁与近层可拖动恒星彼此独立。
  vec2 cell = p*34.0;
  float key = h31(vec3(floor(cell),0.832));
  vec2 seed = fract(vec2(54.39,87.12)*key)-0.5;
  vec2 delta = (fract(cell)-0.5-seed*0.82)/34.0;
  float peak = smoothstep(0.72-0.38*clusters,0.994,key);
  float size = max(0.00044,0.69*px);
  float twinkle = 0.85+0.15*sin(1.47*t+key*481.0);
  float dotLight = exp2(-dot(delta,delta)/(size*size))*peak*twinkle;
  vec3 pin = mix(vec3(1.0,0.78,0.63),vec3(0.62,0.82,1.0),seed.y+0.5);
  night += glow*freeLight;
  night += pin*dotLight*(0.24+0.54*band)*(1.0-0.43*dust);
  night += vec3(0.65,0.94,1.6)*dotLight*clusters;
  // 少量近星的窄核、柔边让银河在桌面宽幅下保持纵深。
  vec2 pole = vec2(0., -.18 - .36*portrait);
  vec2 group = (pole + rot(angle)*(ray-pole))*11.;
  float mag = h31(vec3(floor(group),0.61));
  float power = smoothstep(0.824-0.13*band-0.24*clusters,1.0,mag);
  vec2 center = (fract(vec2(31.12,65.9)*mag)-0.5)*0.70;
  vec2 d = (fract(group)-0.5-center)/11.0;
  float dist2 = dot(d,d)/max(0.0000016,px*px);
  float spark = exp2(-dist2*1.14) + 0.122*exp2(-dist2*0.097);
  float variation = 0.9 + 0.1*sin(1.14*t+mag*415.0);
  float glint = spark*power*variation*(1.0-0.8*portrait);
  night += mix(vec3(1.13,0.835,0.70),vec3(0.57,0.78,1.275),0.5+center.x)*glint;
  vec3 pigment = mix(vec3(0.355,0.312,0.221),vec3(0.183,0.365,0.417),clamp(0.33+0.74*coarse,0.0,1.0));
  vec3 paper = field-vec3(0.054,0.068,0.079)*halo;
  paper -= freeLight*(starsWide*pigment+core*vec3(0.321,0.56,0.63)+embers*vec3(0.079,0.32,0.325));
  paper -= vec3(0.23,0.21,0.17)*(spray*gaps+0.36*blue);
  paper -= dotLight*0.24 + glint*0.46;
  return mix(night,max(paper,vec3(0.12,0.095,0.081)),uTheme);
}

uniform vec2 uMirror;
uniform vec3 uEcho[2];

// 固定天极和星表。每道弧都从一颗星在快门打开时的位置延伸到它当前的位置。
vec3 skyLayer(float r, float thetaSky, float px, vec2 angles, float density, float salt) {
  float layer = floor(r * density);
  float seed = h31(vec3(layer, .41, 3.5 + salt));
  float hue = h31(vec3(layer, .39 + salt, 17.28));
  float orbitR = (layer + .30 + .40 * seed) / density;
  float spread = max(.00051, .60 * px);
  float radial = (r - orbitR) / spread;
  // 近景的小星群转得更快。先按方位分扇区，再在扇区内错开星距。
  float rate = .84 + .33 * hue;
  float a = thetaSky + angles.x * rate;
  float dirs = mix(2., 4., step(.43, r));
  float middle = angles.y*rate*.5;
  float theta = (a-middle) * dirs / TAU + seed;
  float sector = floor(theta);
  float phase = h31(vec3(layer, mod(sector, dirs), 59.2));
  float center = .39 + .22 * phase;
  float d = (fract(theta) - center) * TAU / dirs + middle;
  float trail = clamp(angles.y * rate * (.37 + .63 * phase), -.86, .86);
  float lens = max(abs(trail), .0001);
  float offset = d * sign(trail);
  float after = clamp(offset / lens, 0., 1.);
  float away = (offset - after * lens) * orbitR / spread;
  float magnitude = h31(vec3(layer + salt, mod(sector,dirs), 13.8));
  float peak = magnitude * magnitude * magnitude;
  float fade = smoothstep(.021,.36, lens) * (.22 + .78*sqrt(peak));
  float core = exp2(-radial * radial) + .072*exp2(-.19*radial*radial);
  float track = core * exp2(-away * away) * (1. - smoothstep(.04, 1., after));
  float dd = radial*radial + pow(abs(d) * orbitR / spread, 2.);
  float head = exp2(-dd) + .13 * exp2(-.13 * dd);
  float trailZone = smoothstep(.088,.244,r);
  float energy = head * (.135 + .64*peak) + track * (.235 + .22*peak) * fade * trailZone;
  vec3 tint = mix(vec3(.49,.68,1.),vec3(1.,.94,.82), smoothstep(.1,.7,hue));
  tint = mix(tint,vec3(1.,.61,.39),smoothstep(.77,1.,hue));
  vec3 ink = mix(vec3(.41,.33,.25),vec3(.26,.39,.48),hue);
  return mix(tint,-ink,uTheme) * energy;
}
vec3 exposureLight(vec2 at, float px, vec2 angles){
  vec2 q = at - vec2(0.,uDusk.w * .37);
  float r = length(q);
  float a = atan(q.y, q.x);
  vec3 stars = skyLayer(r,a,px,angles,221.,0.);
  if(abs(angles.y) > .012) {
    stars += skyLayer(r,a,px,angles,262.,31.) * .49*smoothstep(.012,.33,abs(angles.y));
  }
  return stars * smoothstep(.009,.079,at.y);
}

// 夜空与倒影沿同一方位接力。点在水中时先起波纹，再由对应的星光回应。
vec3 starlitWake(vec3 event, vec2 at, vec2 wave, float gleam, float slope, float px, float aspect) {
  float age = event.z;
  vec2 source = (event.xy - uDusk.xy) * vec2(aspect,1.);
  bool onSea = source.y < 0.;
  float x = source.x;
  float u = x / uDusk.z;
  float stellarY = onSea ? uDusk.w + uDusk.z * archRidge(clamp(u,-.83,.83),uOrbitTilt.x) * archLift(uOrbitTilt.x)
                          : source.y;
  vec2 anchor = vec2(x, max(stellarY, onSea ? .105 : .007));
  float hue = .5 + .5 * sin(32. * x + 11. * anchor.y);
  vec3 tint = mix(vec3(.51,.75,1.), vec3(1.,.76,.48), hue);
  vec3 color = mix(tint,-mix(vec3(.40,.37,.30),vec3(.33,.47,.57),hue),uTheme);
  if(at.y >= 0.) {
    float t = age - (onSea ? .25 : 0.);
    if(t <= 0. || t >= 1.48) return vec3(0.);
    vec2 delta = at - anchor;
    float power = smoothstep(0.,.10,t) * (1.-smoothstep(.16,1.46,t));
    vec2 v = delta / max(px,.00135);
    float r = length(v);
    float star = 2.40*exp2(-.35*r*r) + .56*exp2(-.37*r) + .19*exp2(-.073*r);
    vec2 axes = abs(rot(.14)*v);
    float rays = exp2(-axes.x*.096-axes.y*1.68) + exp2(-axes.y*.061-axes.x*1.85);
    float ring = exp2(-pow(abs((length(delta)-.083*t)/.018),2.));
    vec2 cell = delta * 55.;
    float k = h31(vec3(floor(cell),15.));
    vec2 starD = (fract(cell) - .22 - .56*fract(vec2(37.74,91.88)*k)) / (55.*px);
    float sparks = exp2(-dot(starD,starD)) * smoothstep(.58,.94,k) * ring;
    return color * power * (star + .51*rays*power + .85*sparks);
  }
  float t = age - (onSea ? 0. : .174);
  if(t < 0.) return vec3(0.);
  float surf = -at.y;
  float rise = smoothstep(0.,.13,t) * (1.-smoothstep(.37,1.56,t));
  float width = .0055 + .241 * surf;
  float dx = wave.x - x;
  float shine = exp2(-pow(abs(dx/width),2.));
  float plane = smoothstep(-.16,.57,slope);
  float front = .006 + .133 * smoothstep(-.03,.87,t);
  float travel = exp2(-pow(abs((surf-front)/(.025+.48*surf)),2.));
  float ripple = 0.;
  if (onSea) {
    float dist = length(vec2(at.x-source.x,(at.y-source.y)*3.65));
    float crest = (dist - t*.21 + .021*slope)/.022;
    ripple = exp2(-crest*crest) * (.17+.83*gleam);
    travel = max(travel, exp2(-abs(at.y-source.y)*23.));
  }
  float glimmer = (.057 + .29*gleam + 1.53*plane*plane*plane) * shine;
  return color * rise * (glimmer * (.33 + .96*travel) + .30*ripple)
       * (1.-smoothstep(.109, .171,surf));
}

vec3 sunset(vec3 field) {
  float aspect = uRes.x / uRes.y;
  vec2 at = (vUv - uDusk.xy) * vec2(aspect,1.0);
  float y = at.y;
  float t = uTime;
  float surf = max(0.0,-y);
  float px = 1.0 / uRes.y;
  float size = uDusk.z;
  float slope = 0.0;
  float gleam = 0.0;
  float crest = exp(-abs(y)*345.0);
  float spread = exp(-abs(at.x)/size*1.75);
  if (y < 0.0) {
    float z = 0.208/(surf + 0.052);
    vec2 uv = vec2(at.x*z*0.91,z*2.1);
    float swell = textureLod(uNoise,uv*vec2(0.53,0.20)+vec2(0.009,0.042)*t,0.0).r;
    vec2 st = uv + vec2(swell*0.055,swell*0.16+t*0.073);
    float a = textureLod(uNoise,st,0.0).g - 0.5;
    float b = textureLod(uNoise,st*vec2(2.8,3.5)-vec2(0.06,0.28)*t,0.0).r - 0.5;
    float c = textureLod(uNoise,st*vec2(6.6,8.3)+vec2(0.032,0.3)*t,0.0).b - 0.5;
    slope = 1.4*a + 0.91*b + 0.42*c;
    gleam = smoothstep(-0.17,0.37,slope);
    at.x += (0.006+surf*0.37)*(1.45*c + 0.68*b);
    at.y = surf*2.22 + (0.035+surf*0.92)*slope;
  }
  vec2 angles = y < 0. ? uMirror : uOrbitTilt.zw;
  vec2 p = rot(-uOrbitTilt.y)*vec2(at.x, at.y-uDusk.w) / size;
  vec3 band = galaxySky(p,field,px/size,t,uOrbitTilt.x,angles.x);
  vec3 traces = exposureLight(at,px,angles);
  float centerLight = length(band-field);
  band += traces * (1. - .84*smoothstep(.037,.52,centerLight));

  // 银心从渐散的轨道内侧显影，直到外臂和海天线连在一起。
  float opening = smoothstep(.15, .98, uHorizon);
  float front = length(p * vec2(.78, mix(1.5,.92,uOrbitTilt.x)));
  float welcome = smoothstep(-.31,.21,opening*1.83 - front);
  band = mix(field,band,welcome);
  vec3 line = mix(vec3(0.132,0.064,0.041), -vec3(0.128,0.139,0.135), uTheme);
  float haze = exp(-abs(y)*16.0)*(0.36+0.86*spread);
  vec3 air = line * (haze*0.37 + crest*(0.46+0.91*spread));
  for(int i=0; i<2; i++){
    if(uEcho[i].z >= 0.) air += starlitWake(uEcho[i], (vUv-uDusk.xy)*vec2(aspect,1.), at, gleam, slope, px, aspect);
  }
  if(y >= 0.0) return band+air;
  float falloff = 1.0-smoothstep(0.08,0.285,surf);
  float sheen = (0.10+0.52*gleam+0.40*pow(clamp(slope+0.48,0.0,1.0),7.0))*falloff;
  vec3 water = mix(vec3(0.017,0.016,0.024),field,uTheme);
  vec3 sea = water + (band-field)*sheen*mix(0.83,0.64,uTheme);
  sea += mix(vec3(0.041,0.037,0.047),vec3(-0.087,-0.082,-0.074),uTheme)
       * (0.32 + slope)*exp(-surf*8.0)*(1.0+0.20*spread);
  return sea+air;
}

void main(){
  vec2 ndc = vUv*2.0 - 1.0;
  vec3 rd = normalize(uCamF + ndc.x*uTanHalf.x*uCamR + ndc.y*uTanHalf.y*uCamU);
  vec3 toSun = uSunPos - uCamPos;
  float sunDist = length(toSun);
  vec3 sd = toSun/sunDist;
  float cs = dot(rd, sd);
  float ang = acos(clamp(cs, -1.0, 1.0));
  float angR = asin(clamp(uSunR/sunDist, 0.0, 0.99));
  vec3 colD = vec3(0.0); vec3 colL = vec3(0.0);
  float y = rd.y;
  vec2 skyUv = vec2(atan(rd.x, -rd.z)*(1.0/TAU), y*0.44 + 0.5);
  if (uTheme < 0.999) {
    // 冷墨星野托住赤色日冕，星云和散射都保持在远处。
    vec3 c = vec3(0.024, 0.021, 0.030);
    float n1a = texture(uNoise, skyUv*vec2(2.0, 1.8) + vec2(uTime*0.0009, 0.0)).r;
    float n1b = texture(uNoise, skyUv*vec2(3.0, 2.5) - vec2(uTime*0.0006, 0.19)).g;
    float n1 = (n1a*0.62 + n1b*0.38)*2.0 - 1.0;
    c += vec3(0.044, 0.018, 0.037)*pow(smoothstep(-0.08, 0.68, n1), 2.0);
    float n2 = texture(uNoise, skyUv*vec2(4.0, 3.4) + vec2(0.37, 0.61)).g*2.0 - 1.0;
    c += vec3(0.012, 0.017, 0.032)*smoothstep(0.05, 0.72, n2)*0.52;
    float sunGlowMask = 1.0 - step(0.5, uHeroMode);
    c += vec3(0.17, 0.036, 0.054)*exp(-max(ang - angR, 0.0)/(angR*1.12 + 0.015))*0.57*uSunVis*sunGlowMask;
    c += stars(rd)*(1.0 - 0.88*uHorizon*step(y, 0.0))*mix(0.42, 1.0, smoothstep(0.35, 0.73, vUv.x));
    colD = c;
  }
  if (uTheme > 0.001) {
    // 和纸 #faf8f3 纤维与淡墨晕染（预烘焙噪声纹理采样）
    vec3 paper = vec3(0.980, 0.973, 0.953);
    vec2 sp = vUv*uRes;
    float fib1 = texture(uNoise, sp*vec2(0.0016, 0.014)).a*2.0 - 1.0;
    float fib2 = texture(uNoise, sp*vec2(0.0085, 0.0012) + 0.37).a*2.0 - 1.0;
    float fib = fib1*0.5 + fib2*0.5;
    float pulp = texture(uNoise, sp*0.0012 + 0.19).r*2.0 - 1.0;
    paper *= 1.0 - 0.015*fib - 0.018*pulp;
    float wash = smoothstep(0.36, 0.78, texture(uNoise, skyUv*vec2(2.0, 1.4) + 0.23).g);
    paper = mix(paper, paper*vec3(0.92, 0.905, 0.885), wash*0.24);
    float sunGlowMaskL = 1.0 - step(0.5, uHeroMode);
    paper = mix(paper, vec3(0.965, 0.89, 0.865), exp(-max(ang - angR, 0.0)/(angR*2.4 + 0.02))*0.18*uSunVis*sunGlowMaskL);
    colL = paper;
  }
  vec3 color = mix(colD, colL, uTheme);
  if (uHorizon > 0.0) color = mix(color, sunset(color), smoothstep(0.14, 0.91, uHorizon));
  o = vec4(color, 1.0);
}`;

// 用相机朝向的包围矩形限制片元开销，在片元阶段求射线和球面、环面的交点。
export const SOLAR_VS = HEADER + COMMON + SOLAR_ORBIT + INFALL + `
uniform mat4 uVP;
uniform vec3 uCamR;
uniform vec3 uCamU;
uniform vec3 uPlanets[8];
uniform float uTime;
uniform float uVisibility;
flat out int vBody;
flat out vec4 vSphere;
flat out float vAlpha;
out vec3 vWorld;
out vec2 vQ;
void main() {
  vBody = gl_InstanceID;
  vec3 center = uSolar.xyz;
  float radius = 0.211;
  if (vBody > 0) {
    vec3 body = uPlanets[vBody-1];
    float a = body.z + uTime * orbitalRate(body.x);
    center = orbitPoint(vec3(cos(a), 0., sin(a)) * body.x);
    radius = body.y;
  }
  vec4 projected = uVP * vec4(center, 1.);
  vec4 arrival = projected;
  float fall = projectInfall(arrival);
  float show = smoothstep(0.03 * float(vBody), 0.91, uVisibility);
  vAlpha = show * (1. - smoothstep(.52, .93, fall));
  vSphere = vec4(center, radius * uSolar.w * mix(.55, 1., show));
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.;
  vQ = q * (vBody == 0 ? 3.85 : (vBody == 6 ? 3.02 : 1.72));
  vWorld = center + (uCamR * vQ.x + uCamU * vQ.y) * vSphere.w;
  gl_Position = uVP * vec4(vWorld, 1.);
  gl_Position.xy = arrival.xy + (gl_Position.xy - projected.xy) * (1. - fall);
}
`;

export const SOLAR_FS = HEADER + COMMON + `
uniform sampler2D uNoise;
uniform vec3 uCamPos;
uniform mat4 uVP;
uniform vec4 uSolar;
uniform float uTime;
uniform float uTheme;
flat in int vBody;
flat in vec4 vSphere;
flat in float vAlpha;
in vec3 vWorld;
in vec2 vQ;
out vec4 o;

vec3 photosphere(vec3 n, float limb) {
  vec2 uv = n.xy * .52 + n.z * vec2(.16,.09) + uTime * vec2(.013,.004);
  vec4 cells = texture(uNoise, uv);
  vec4 flares = texture(uNoise, uv * 2.6 + cells.rg * .43 - uTime * .018);
  float grain = texture(uNoise, uv * 3.5 - .04*uTime).a;
  float heat = clamp(.41 + (cells.r-.5)*1.07 + (flares.a-.5)*.84 + (grain-.5)*.6, 0., 1.);
  float arcs = smoothstep(.67,.94,flares.b) * smoothstep(.48,.76,cells.g);
  vec3 surface = mix(vec3(.46,.018,.003),vec3(1.83,.42,.026),heat);
  surface += vec3(1.,.48,.16) * (arcs*.9 + pow(heat,4.));
  surface *= 1. - .39 * limb;
  surface += vec3(2.5,1.28,.51) * pow(limb,6.);
  return mix(surface, vec3(.96,.15,.026) + vec3(.04,.55,.23)*(heat+.28*arcs), uTheme);
}

vec3 clouds(vec3 n) {
  vec2 uv = vec2(atan(n.z,n.x) / TAU - uTime * .014, n.y * .5);
  vec4 wind = texture(uNoise, uv + .31);
  vec4 grit = texture(uNoise, uv * 3. + wind.rg * .07);
  float band = n.y + .075 * (wind.r-.5) + .032 * (grit.g-.5);
  float lines = sin(30. * band) + .43 * sin(67. * band) + .28 * sin(156. * band);
  if (vBody == 5) {
    float spot = length(vec2(fract(uv.x+.32)-.5, band+.23) * vec2(15.,6.3));
    float zonal = abs(band + .047*wind.r + .042*exp(-spot*spot));
    float belts = smoothstep(.075,.225,zonal) - smoothstep(.24,.32,zonal);
    belts += .82 * (smoothstep(.4,.52,zonal) - smoothstep(.53,.60,zonal));
    vec3 stripe = mix(vec3(.97,.73,.48),vec3(.43,.15,.063),belts);
    stripe *= .88 + .13*lines + .34*(grit.g-.5);
    stripe = mix(stripe,vec3(.96,.77,.51),.6 * (1. - smoothstep(.65,1.5,spot)));
    stripe = mix(stripe,vec3(.77,.21,.072),1.-smoothstep(.54,1.,spot));
    return stripe * (1. + .54 * (grit.a-.5));
  }
  if (vBody == 6) return vec3(.99,.72,.39) * (.90 + .09 * lines);
  if (vBody == 7) return vec3(.20,.72,.79) * (.98 + .065 * lines);
  if (vBody == 8) return vec3(.075,.25,.89) * (.90 + .12 * lines);
  if (vBody == 3) {
    vec3 ground = mix(vec3(.028,.22,.66),vec3(.21,.55,.33),smoothstep(.51,.59,wind.g));
    return mix(ground, vec3(.93,.98,1.), smoothstep(.55,.73,grit.r + .24*pow(abs(n.y),4.)));
  }
  vec3 rock = vBody == 1 ? vec3(.58,.48,.42) : (vBody == 2 ? vec3(1.,.64,.24) : vec3(.93,.21,.076));
  return rock * (.54 + .59 * wind.r + .44 * grit.a);
}

void main() {
  if (vAlpha < .001) discard;
  vec3 rd = normalize(vWorld-uCamPos);
  // 在球半径为 1 的坐标中取射线最近点，保留小行星边缘的次像素精度。
  vec3 offset = (vWorld-vSphere.xyz)/vSphere.w;
  vec3 nearPoint = offset - rd*dot(offset,rd);
  float d = length(nearPoint);
  float edge = clamp(fwidth(d)*.6, .002, .34);
  float cover = 1. - smoothstep(1.-edge,1.+edge,d);
  float z = sqrt(max(0.,1.-d*d));
  vec3 n = nearPoint - z*rd;
  vec3 pos = n;
  vec3 color = vec3(0.);
  float alpha = cover;
  if (vBody == 0) {
    float distanceToEdge = max(0.,d-1.);
    vec2 direction = vQ / max(.01,length(vQ));
    vec2 ray = direction * (.59 + .045*d) - vec2(.0,uTime*.008);
    vec4 noise = texture(uNoise,ray);
    float rayGain = .55 + .9*noise.r + .65*(texture(uNoise,ray*4.).a-.5);
    float rays = exp(-distanceToEdge*3.5/rayGain) * rayGain;
    float glow = (1. - smoothstep(2.6,3.6,d)) * (.24 * exp(-distanceToEdge*1.35) + .7*rays);
    vec3 corona = vec3(.85,.093,.008)*glow + vec3(1.47,.57,.08)*exp(-distanceToEdge*27.);
    float prominences = smoothstep(.63,.88, texture(uNoise, ray*2.2 + distanceToEdge*.66).b);
    corona += vec3(1.,.26,.02)*prominences*exp(-7.*distanceToEdge);
    vec3 disk = photosphere(n,1.-z);
    color = mix(corona, disk, cover);
    alpha += (1.-cover)*uTheme*min(.36,glow*.33);
    color = mix(color, mix(vec3(.94,.31,.10)*alpha, disk, cover), uTheme);
  } else {
    vec3 light = normalize(uSolar.xyz-vSphere.xyz);
    vec3 axis = normalize(vec3(.25,.90,.36));
    float ring = 0.;
    vec3 ringColor = vec3(0.);
    if (vBody == 6) {
      float tilt = dot(rd,axis);
      float slide = -dot(nearPoint,axis) / (abs(tilt) < .0001 ? .0001 : tilt);
      vec3 p = nearPoint + rd*slide;
      float r = length(p);
      float aa = min(.18,.55*fwidth(r));
      ring = smoothstep(1.18-aa,1.33+aa,r) * (1.-smoothstep(2.10-aa,2.19+aa,r));
      ring *= .97 - .91*(1.-smoothstep(.018,.049+aa,abs(r-1.85)));
      if (slide > -z) ring *= 1.-cover;
      float shadow = dot(p,light);
      float lit = shadow > 0. ? 1. : smoothstep(.87,1.08,r*r-shadow*shadow);
      ringColor = vec3(1.,.76,.48) * (.34+.69*lit) * (.94+.13*sin(42.*r));
      if (ring > .45) pos = p;
    }
    if (cover + ring < .001) discard;
    float sun = dot(n,light);
    float diffuse = smoothstep(-.22,.81,sun);
    float rim = pow(1.-z,2.5) * (.30 + .70 * smoothstep(-.55,.21,sun));
    vec3 normal = vBody == 6 ? vec3(n.x,dot(n,axis),n.z) : n;
    vec3 tint = clouds(normal);
    vec3 disk = tint * (.092 + .97*diffuse) + (.22*tint + vec3(.94,.61,.37)) * rim;
    disk += tint * .14 * (1.-diffuse) * (1.-z);
    disk += vec3(.32,.55,1.) * rim * float(vBody==3);
    disk = mix(disk, min(vec3(1.),tint*(.29+.65*diffuse)+.12*rim),uTheme);
    color = mix(disk * cover, ringColor, ring);
    alpha = mix(cover,1.,ring);
  }
  vec4 clip = uVP * vec4(vSphere.xyz + pos*vSphere.w,1.);
  gl_FragDepth = alpha > .48 ? .5 + .5*clip.z/clip.w : 1.;
  o = vec4(color,alpha)*vAlpha;
}
`;

export const SUN_VS = HEADER + `
uniform vec3 uSunPos;
uniform vec3 uCamR;
uniform vec3 uCamU;
uniform float uSunRw;
uniform float uExtent;
uniform mat4 uVP;
out vec2 vQ;
out vec3 vWp;
void main(){
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1))*2.0 - 1.0;
  vQ = c*uExtent;
  vec3 wp = uSunPos + (uCamR*c.x + uCamU*c.y)*uExtent*uSunRw;
  vWp = wp;
  gl_Position = uVP*vec4(wp, 1.0);
}`;

export const SUN_FS = HEADER + COMMON + `
in vec2 vQ;
in vec3 vWp;
out vec4 o;
uniform sampler2D uNoise;
uniform vec3 uSunPos;
uniform vec3 uCamR;
uniform vec3 uCamU;
uniform vec3 uCamF;
uniform vec3 uCamPos;
uniform float uSunRw;
uniform float uExtent;
uniform mat4 uVP;
uniform float uTime;
uniform float uTheme;
uniform float uFlare;
uniform float uHorizon;
uniform vec2 uCorona;

// 日珥沿局部磁场抛出，环的两端顺着球面曲率回落。
float prominence(vec2 q, float angle, float span, float rise){
  vec2 local = rot(1.57079633 - angle)*q;
  float along = local.x/span;
  float base = sqrt(max(1.0 - local.x*local.x, 0.0));
  float height = rise*sqrt(max(1.0 - along*along, 0.0));
  float dist = abs(local.y - base - height);
  float profile = exp(-dist*130.0) + exp(-dist*38.0)*0.23;
  return profile*(1.0 - smoothstep(0.85, 1.02, abs(along)))*step(0.0, local.y);
}

void main(){
  vec2 q = vQ;
  float r = length(q);
  if (r > uExtent) discard;
  if (uTheme > 0.999 && r > 1.46) discard;
  vec3 rdv = normalize(vWp - uCamPos);
  float vis = mix(1.0, smoothstep(-0.0015, 0.0015, rdv.y), uHorizon);
  if (vis <= 0.001) discard;

  float aa = max(fwidth(r), 0.002);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float rr = max(r - 1.0, 0.0);
  float z = sqrt(max(1.0 - r*r, 0.0));
  float dsc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  vec2 angleVec = q/max(r, 0.001);
  vec2 keyLight = vec2(0.78, 0.626);
  float lightFacing = max(dot(angleVec, keyLight), 0.0);
  float crescent = smoothstep(0.03, 0.94, lightFacing);
  if (uTheme < 0.999) {
    // 1A：彻底移除厚重实心黑球，保留空灵通透的赤金日冕光环与极轻微暖雾
    vec3 corona = vec3(0.0);
    vec2 qc = q - uCorona * smoothstep(0.85, 1.85, r);
    float a = atan(qc.y, qc.x) / TAU;
    float drift = uTime * 0.013;
    float flow = texture(uNoise, vec2(a * 3.0 - rr * 0.15, rr * 0.28 - drift)).r;
    float fibres = texture(uNoise, vec2(a * 10.0 + (flow - 0.5) * rr * 0.28, rr * 0.22 - drift)).g;
    float stream = pow(smoothstep(0.27, 0.82, fibres * 0.88 + flow * 0.22), 1.7);
    float ringBand = exp(-abs(r - 1.0) * 18.0) * (0.32 + crescent * 0.82);
    float softMist = exp(-r * r * 1.45) * 0.08;
    float plume = exp(-rr / 0.26) * (0.04 + stream * 0.42) * smoothstep(0.82, 1.06, r);
    float flare = pow(lightFacing, 36.0) * exp(-abs(r - 1.02) * 11.0);
    float loops = prominence(q, 2.02 + sin(uTime * 0.17) * 0.027, 0.20, 0.23) * smoothstep(0.88, 1.02, r);
    corona = vec3(0.89, 0.14, 0.19) * (plume + softMist);
    corona += vec3(1.48, 0.54, 0.32) * ringBand;
    corona += vec3(1.18, 0.30, 0.22) * (0.62 * flare + 0.56 * loops);
    corona *= (1.0 + uFlare * 1.35) * (1.0 - smoothstep(1.45, uExtent, r));
    col += corona * (1.0 - uTheme);
  }
  if (uTheme > 0.001 && r < 1.46) {
    // 浅色版画：移除实心暗饼，改为极轻透的空心朱砂毛笔圆印
    vec4 ink = texture(uNoise, q * 0.56 + 0.50);
    vec4 fibres = texture(uNoise, q * 2.9 + 0.27);
    float edge = 1.0 + 0.012 * (ink.r * 2.0 - 1.0) + 0.006 * (fibres.a * 2.0 - 1.0);
    float brushRing = exp(-abs(r - edge) * 26.0) * (0.36 + 0.48 * crescent) * (0.72 + 0.28 * fibres.r);
    float innerWash = exp(-abs(r - edge) * 9.0) * 0.08 * (1.0 - smoothstep(1.18, 1.42, r));
    vec3 inkRim = mix(vec3(0.68, 0.15, 0.18), vec3(0.90, 0.30, 0.20), crescent);
    float inkA = clamp((brushRing + innerWash) * (1.0 + 0.3 * min(uFlare, 0.6)), 0.0, 0.72);
    col += inkRim * inkA * uTheme;
    alpha += inkA * uTheme;
  }
  col *= vis; alpha *= vis;
  if ((col.r + col.g + col.b + alpha) < 0.003) discard;
  gl_FragDepth = 1.0;
  o = vec4(col, alpha);
}`;

export const BLOOM_DOWN_FS = HEADER + `
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uPrefilter;
uniform float uThreshold;
uniform float uKnee;
vec3 pf(vec3 c){
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0*uKnee);
  soft = soft*soft/(4.0*uKnee + 1e-4);
  float w = max(soft, br - uThreshold)/max(br, 1e-4);
  return c*w;
}
void main(){
  vec2 t = uTexel;
  vec3 a = texture(uSrc, vUv + t*vec2(-2.0, 2.0)).rgb;
  vec3 b = texture(uSrc, vUv + t*vec2( 0.0, 2.0)).rgb;
  vec3 c = texture(uSrc, vUv + t*vec2( 2.0, 2.0)).rgb;
  vec3 d = texture(uSrc, vUv + t*vec2(-2.0, 0.0)).rgb;
  vec3 e = texture(uSrc, vUv).rgb;
  vec3 f = texture(uSrc, vUv + t*vec2( 2.0, 0.0)).rgb;
  vec3 g = texture(uSrc, vUv + t*vec2(-2.0,-2.0)).rgb;
  vec3 h = texture(uSrc, vUv + t*vec2( 0.0,-2.0)).rgb;
  vec3 i = texture(uSrc, vUv + t*vec2( 2.0,-2.0)).rgb;
  vec3 j = texture(uSrc, vUv + t*vec2(-1.0, 1.0)).rgb;
  vec3 k = texture(uSrc, vUv + t*vec2( 1.0, 1.0)).rgb;
  vec3 l = texture(uSrc, vUv + t*vec2(-1.0,-1.0)).rgb;
  vec3 m = texture(uSrc, vUv + t*vec2( 1.0,-1.0)).rgb;
  vec3 s = e*0.125 + (a+c+g+i)*0.03125 + (b+d+f+h)*0.0625 + (j+k+l+m)*0.125;
  if (uPrefilter > 0.5) s = pf(s);
  o = vec4(min(s, vec3(40.0)), 1.0);
}`;

export const BLOOM_UP_FS = HEADER + `
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uRadius;
void main(){
  vec2 t = uTexel*uRadius;
  vec3 s = texture(uSrc, vUv).rgb*4.0;
  s += (texture(uSrc, vUv + vec2(-t.x, 0.0)).rgb + texture(uSrc, vUv + vec2(t.x, 0.0)).rgb + texture(uSrc, vUv + vec2(0.0, -t.y)).rgb + texture(uSrc, vUv + vec2(0.0, t.y)).rgb)*2.0;
  s += texture(uSrc, vUv + vec2(-t.x, -t.y)).rgb + texture(uSrc, vUv + vec2(t.x, -t.y)).rgb + texture(uSrc, vUv + vec2(-t.x, t.y)).rgb + texture(uSrc, vUv + vec2(t.x, t.y)).rgb;
  o = vec4(s/16.0, 1.0);
}`;

export const COMPOSITE_FS = HEADER + `
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uRes;
uniform vec3 uSunScr;
uniform float uLens;
uniform float uCA;
uniform float uBloomI;
uniform float uGrain;
uniform float uVig;
uniform float uTheme;
uniform float uTime;
uniform float uExposure;
uniform float uUseBloom;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec3 filmic(vec3 x){
  x = max(x, 0.0);
  vec3 a = x*(2.51*x + 0.03);
  vec3 b = x*(2.43*x + 0.59) + 0.14;
  vec3 aces = clamp(a/b, 0.0, 1.0);
  float L = dot(x, vec3(0.2126, 0.7152, 0.0722));
  float Lt = L*(2.51*L + 0.03)/(L*(2.43*L + 0.59) + 0.14);
  vec3 hue = x*(Lt/max(L, 1e-4));
  // 提高色相保持权重，避免高光赤红被 ACES 漂成橘黄
  return mix(aces, min(hue, vec3(1.0)), 0.62);
}
void main(){
  vec2 uv = vUv;
  float asp = uRes.x/uRes.y;
  vec2 cc = uv - 0.5;
  // 纯亮色和纸稳态极简分支：跳过引力透镜、Bloom 采样与 Filmic 色调映射
  if (uTheme > 0.999) {
    vec3 c = clamp(texture(uScene, uv).rgb, 0.0, 1.0);
    if (uCA > 0.005) {
      float cr = dot(cc*vec2(asp,1.0), cc*vec2(asp,1.0));
      vec2 ca = cc*cr*uCA;
      c.r = clamp(texture(uScene, uv + ca).r, 0.0, 1.0);
      c.b = clamp(texture(uScene, uv - ca).b, 0.0, 1.0);
    }
    float vg = 1.0 - smoothstep(0.24, 1.38, length(cc*vec2(asp*0.8, 1.0))*1.22);
    c = mix(c, c*vec3(0.95, 0.925, 0.89), (1.0 - vg)*0.55);
    float g = hash12(uv*uRes + fract(uTime*7.13)*vec2(97.0, 57.0)) - 0.5;
    c *= 1.0 + g*uGrain*0.48;
    c += (hash12(uv*uRes*1.7 + 3.1) - 0.5)/255.0;
    o = vec4(c, 1.0);
    return;
  }
  vec2 dv = (uv - uSunScr.xy)*vec2(asp, 1.0);
  float d = length(dv);
  float rs = uSunScr.z;
  float lens = 0.0;
  if (rs > 0.0) {
    // 爱因斯坦环式边缘引力透镜折射（将背景星尘与后盘光线在赤日边缘弯曲拱起）
    lens = uLens*rs*rs/max(d, 1e-4)*smoothstep(rs*0.98, rs*1.45, d)*(1.0 - smoothstep(rs*2.6, rs*9.5, d));
  }
  vec2 suv = uv - dv/max(d, 1e-4)*lens/vec2(asp, 1.0);
  float cr = dot(cc*vec2(asp,1.0), cc*vec2(asp,1.0));
  vec2 ca = cc*cr*uCA;
  vec3 col;
  col.r = texture(uScene, suv + ca).r;
  col.g = texture(uScene, suv).g;
  col.b = texture(uScene, suv - ca).b;
  vec3 bl = uUseBloom > 0.5 ? texture(uBloom, suv).rgb : vec3(0.0);
  vec3 dark = filmic(col*uExposure + bl*uBloomI);
  vec3 light = clamp(col, 0.0, 1.0);
  vec3 c = mix(dark, light, uTheme);
  float vg = 1.0 - smoothstep(0.24, 1.38, length(cc*vec2(asp*0.8, 1.0))*1.22);
  c *= mix(1.0, vg, uVig*(1.0 - uTheme));
  c = mix(c, c*vec3(0.95, 0.925, 0.89), (1.0 - vg)*0.55*uTheme);
  float g = hash12(uv*uRes + fract(uTime*7.13)*vec2(97.0, 57.0)) - 0.5;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c += g*uGrain*(0.35 + 0.65*(1.0 - lum))*(1.0 - uTheme);
  c *= 1.0 + g*uGrain*0.48*uTheme;
  c += (hash12(uv*uRes*1.7 + 3.1) - 0.5)/255.0;
  o = vec4(c, 1.0);
}`;
