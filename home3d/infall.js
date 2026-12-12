// 透明层只画视界和吸积盘。后方的首页粒子与 DOM 由同一时钟牵引。
const duration = 1740;

const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uTime;
const float PI = 3.141593;
mat2 turn(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3 += dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

// 在盘面交点采样沿差速轨道流动的物质。靠近内缘的气体更亮，迎面的一侧偏白。
vec3 plasma(vec3 hit,float t){
  float r=length(hit);
  if (r<1.24 || r>5.8) return vec3(0.);
  float u = (r-1.24)/4.56;
  vec2 az=normalize(hit.xz);
  vec2 flow=turn(8.*t/(r*sqrt(r))-2.3*log(r))*az;
  float eddy=noise(flow*3.+r*2.8);
  float dust=noise(flow*8.0+r*10.-t);
  float strand=noise(flow*2.8+vec2(24.*r,8.*r)+eddy);
  float bands=.5+.5*cos(r*148.+eddy*5.+dust*2.);
  float surface=smoothstep(0.,.048,u)*(1.-smoothstep(.03,1.,u));
  float light=surface*(.19+1.5*strand*strand+.36*bands)*(.48+eddy+.32*dust);
  float hot=exp(-abs(u-.083)*21.);
  float side=smoothstep(-.86,.95,-az.x);
  vec3 hue=mix(vec3(1.,.21,.065),vec3(1.,.69,.39),side);
  hue=mix(hue,vec3(1.,.91,.76),hot*.86);
  return hue*(light+hot*.86)*(.68+side*.91);
}

// 以阴影半径为单位，在光线所在平面中求与倾斜吸积盘的两次交点。
// 临界光线的弯曲角按对数增长，远侧盘面因此被抬升到黑洞上方。
vec3 disk(vec2 q,float t,float b){
  if (b>6.) return vec3(0.);
  vec2 n=q/max(b,.0001);
  float phi=atan(.115,-.993*n.y);
  vec3 ray=vec3(n*sin(phi),cos(phi));
  float lens=.81*log(1.+.68/max(.006,b-1.));
  float k=PI/(PI+lens);
  float peri=b*(1.-.31/max(1.,b*b));
  float nearSide=1.-smoothstep(.3,1.45,phi);
  float seen=smoothstep(.995,1.015,b);
  float r=mix(peri/max(.001,sin(k*phi)),b/sin(phi),nearSide);
  vec3 col=plasma(ray*r,t)*max(seen,nearSide);
  float second=sin(k*(phi+PI));
  if (second>0. && b>1.)
    col+=.57*seen*plasma(-ray*peri/second,t);
  return col;
}

void main(){
  float t=uTime;
  float birth=smoothstep(.0,.32,t);
  float plunge=smoothstep(.5,.845,t);
  vec2 size=uRes/min(uRes.x,uRes.y);
  vec2 center=mix(uOrigin,vec2(.5),smoothstep(.04,.45,t));
  vec2 d=(uv-center)*size;
  float r=max(.00001,length(d));
  float radius=.0001+.165*birth+.59*length(size)*plunge*plunge*plunge;
  float b=r/radius;
  float edge=max(.002,1.15/min(uRes.x,uRes.y)/radius);
  float shadow=1.-smoothstep(1.-edge,1.+edge,b);
  float tide=smoothstep(.01,.52,t);
  float winding=tide*(.28+3.2/(b*b+.5))+plunge*.5;
  vec3 sky=vec3(.016,.024,.047);
  // 越过视界前，外部星光沿切线拉成向内加速的细丝。
  float a=atan(d.y,d.x);
  vec2 field=turn(winding*.78)*(d/r);
  float streak=pow(noise(field*88.+log(r)*4.+t*9.),10.);
  float drift=.4+.6*noise(field*14.+log(r)*6.+t*20.);
  sky+=vec3(1.,.57,.35)*streak*drift*tide*1.32;
  vec2 q=turn(-.175-.105*sin(t*5.))*d/radius;
  vec3 emission=disk(q,t,b);
  float rim=abs(b-1.019);
  float halo=exp(-4.9*rim);
  float line=exp(-rim/max(.008,edge))+.34*exp(-rim*40.);
  emission+=vec3(1.,.75,.47)*(line*2.5+halo*.48)*(1.-.26*cos(a));
  emission+=vec3(1.,.42,.13)*(.21*exp(-abs(b-1.094)*69.));
  emission*=smoothstep(0.,.10,t);
  float veil=max(smoothstep(.325,.56,t),birth*(1.-smoothstep(1.,3.5,b)));
  float alpha=max(shadow,veil);
  vec3 radiance=mix(sky,vec3(.002,.003,.006),shadow)*alpha;
  vec3 glow=1.-exp(-1.42*emission);
  alpha=max(alpha,max(glow.x,max(glow.y,glow.z)));
  radiance=min(vec3(alpha),radiance*(1.-glow)+glow);
  color=vec4(radiance,alpha);
}`;

// 探测 WebGL 的 2×2 画布预先编译黑洞着色器。真正点击前不分配全屏缓冲。
let optics = null;

export function prepareBlackHole(gl) {
  const program = gl.createProgram();
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  function ready() {
    if (gl.isContextLost()) return;
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      requestAnimationFrame(ready);
      return;
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("[home] 入口使用简化引力效果", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return;
    }
    const resolution = gl.getUniformLocation(program, "uRes");
    const center = gl.getUniformLocation(program, "uOrigin");
    const time = gl.getUniformLocation(program, "uTime");
    const canvas = gl.canvas;
    gl.useProgram(program);
    function size(x, y) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.uniform2f(center, x, 1 - y);
    }
    function draw(t) {
      gl.uniform1f(time, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    size(.5, .5);
    draw(.33);
    optics = {
      canvas, draw,
      available: () => !gl.isContextLost(),
      place(origin) {
        const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(1900000 / (innerWidth * innerHeight)));
        canvas.width = Math.round(innerWidth * ratio);
        canvas.height = Math.round(innerHeight * ratio);
        canvas.className = "entry-infall";
        size(origin.x / innerWidth, origin.y / innerHeight);
      },
      release() {
        canvas.width = canvas.height = 2;
      },
    };
  }
  ready();
}

// 直接牵引眼前的卡片、标题与导航，各自沿螺旋落入视界。
function capturePage(link, origin, play) {
  const actors = document.querySelectorAll(
    ".site-header > *, .works-head, .orbit-item, .orbit-counter, .orbit-rail, " +
    ".hero-copy, .hero-preview, .hero-index-head, .hero-index-item, .hero-foot, .about-inner"
  );
  const track = document.getElementById("workGrid").getBoundingClientRect();
  const orbit = !document.documentElement.classList.contains("layout-static");
  const w = innerWidth, h = innerHeight;
  const offsetX = w / 2 - origin.x, offsetY = h / 2 - origin.y;
  for (const el of actors) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.right <= 0 || r.left >= w || r.top >= h || r.bottom <= 0) continue;
    const css = getComputedStyle(el);
    const base = css.transform === "none" ? "" : css.transform;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const dx = x - origin.x, dy = y - origin.y;
    // 透视卡的原点在轨道上。绕可见中心旋转，避免起始帧弹回未变换的位置。
    const isCard = orbit && el.matches(".orbit-item");
    const ox = isCard ? x - track.left - el.offsetWidth / 2 : 0;
    const oy = isCard ? y - track.top - el.offsetHeight / 2 : 0;
    const distance = Math.hypot(dx, dy) / Math.hypot(w, h);
    const selected = el.contains(link);
    const delay = selected ? 0 : .035 + distance * .11;
    const angle = Math.atan2(dy, dx);
    const frames = [];
    for (let i = 0; i <= 20; i++) {
      const f = i / 20;
      const t = delay + .43 * f;
      const aim = Math.min(1, Math.max(0, (t - .04) / .41));
      const shift = aim * aim * (3 - 2 * aim);
      const fall = f * f;
      const spin = fall * fall * 2.28;
      // 封面跟随奇点向中央移动。远处文字只向它靠近，避免先向屏幕外滑动。
      const drift = selected ? shift : shift * fall;
      const rx = Math.cos(spin) * dx - Math.sin(spin) * dy;
      const ry = Math.sin(spin) * dx + Math.cos(spin) * dy;
      const tx = (1 - fall) * rx - dx + drift * offsetX;
      const ty = (1 - fall) * ry - dy + drift * offsetY;
      const along = Math.max(.005, 1 - fall * fall);
      const across = Math.max(.005, (1 - fall) ** 2);
      frames.push({
        transform: `translate(${ox+tx}px,${oy+ty}px) rotate(${angle+spin}rad) ` +
          `scale(${along},${across}) rotate(${-angle}rad) translate(${-ox}px,${-oy}px) ${base}`,
        opacity: Number(css.opacity) * Math.min(1, (1-f)*3.6),
      });
    }
    play(el, frames, .43, delay);
  }
  const bar = document.querySelector(".site-header");
  const css = getComputedStyle(bar);
  play(bar, {
    backgroundColor: [css.backgroundColor, "transparent"],
    borderBottomColor: [css.borderBottomColor, "transparent"],
    backdropFilter: [css.backdropFilter, "none"],
  }, .115);
  play(document.querySelector(".frame"), { opacity: [1, 0] }, .23);
}

export function enterBlackHole(scene, link, rect, drawInfall) {
  const origin = {
    x: Math.max(0, Math.min(innerWidth, rect.left + rect.width * .815)),
    y: Math.max(0, Math.min(innerHeight, rect.top + rect.height * .455)),
  };
  const lens = drawInfall && optics?.available() ? optics : null;
  const animations = [];
  let raf = 0;
  function play(node, frames, length = 1, delay = 0) {
    const a = node.animate(frames, { duration: duration * length, delay: duration * delay, fill: "both" });
    animations.push(a);
    return a;
  }
  function dispose() {
    cancelAnimationFrame(raf);
    for (const a of animations) a.cancel();
    lens?.release();
  }
  try {
    if (lens) {
      lens.place(origin);
      scene.append(lens.canvas);
    } else {
      const shadow = document.createElement("div");
      shadow.className = "entry-shadow";
      scene.append(shadow);
      play(shadow, {transform: [
        `translate(${origin.x}px,${origin.y}px) scale(0)`,
        "translate(50vw,50vh) scale(1)",
        "translate(50vw,50vh) scale(7)",
      ]}, .81);
    }
    const curtain = document.createElement("div");
    curtain.className = "entry-curtain";
    const photon = document.createElement("div");
    photon.className = "entry-photon";
    curtain.append(photon);
    scene.append(curtain);
    capturePage(link, origin, play);
    // 最后留下与作品开场同坐标的光子，网络等待期间保持这一帧。
    play(photon, { opacity: [0,1,1], transform: ["scale(5)", "scale(.84)", "scale(1)"] }, .18, .82);
    const end = play(curtain, [{opacity: 0}, {opacity: 0, offset: .76}, {opacity: 1, offset: .84}, {opacity: 1}]);
    document.body.append(scene);
    if (lens) {
      // 与首页的活跃帧率保持一致，避免高刷屏让背景和前景重复绘制。
      let lastFrame = -1;
      const tick = () => {
        const ms = end.currentTime || 0;
        const frame = Math.floor((ms + 1) * 60 / 1000);
        if (frame !== lastFrame) {
          lastFrame = frame;
          const t = ms / duration;
          if (t < .56) drawInfall(origin.x / innerWidth, origin.y / innerHeight, t);
          lens.draw(t);
        }
        if (ms < duration * .86) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    return { scene, end, dispose };
  } catch (e) {
    dispose();
    scene.remove();
    throw e;
  }
}
