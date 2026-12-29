// منظر البداية: لوحة حية. الغيوم تمشي، البحر يلمع، العشب يتمايل، وبتلات الزهر تطير
const VS = '#version 300 es\nout vec2 v;void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}';
const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D T;uniform float t,h,R,A;uniform vec2 m,S;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
void main(){
  float ia=float(textureSize(T,0).x)/float(textureSize(T,0).y);vec2 u=v-.5;if(R>ia)u.y*=ia/R;else u.x*=R/ia;u.x+=S.x*max(0.,1.-R/ia);u.y+=S.y*max(0.,1.-ia/R);u*=.955;
  float dep=smoothstep(h,1.,u.y+.5);u+=m*(.004+dep*.012);u+=.5; // قرب الأرض من الكاميرا يعطي عمق
  vec3 k=texture(T,u).rgb;float sky=smoothstep(h-.03,h-.2,u.y),blos=1.-smoothstep(A,A+.05,max(u.x,u.y*.55)); // الغصن فوق على اليسار
  vec2 q=u;float w=sky*(1.-blos);
  if(w>.001){vec2 n=(vec2(N(u*4.+t*.05),N(u*4.+9.-t*.04))-.5)*.011,f=vec2(sin(t*.09)*.016+sin(t*.031)*.01,sin(t*.07)*.003)*(1.35-u.y);k=texture(T,u+(n+f)*w).rgb;} // انجراف بطيء ذهاب وإياب بلا ظل مزدوج
  if(blos>.01){q=u+vec2(sin(t*1.1+u.y*9.)*.0022,sin(t*.9+u.x*12.)*.003)*blos*smoothstep(0.,.12,u.x);k=mix(k,texture(T,q).rgb,blos);}
  float below=smoothstep(h,h+.02,u.y),blue=smoothstep(.02,.16,k.b-k.r)*below*smoothstep(-.12,.05,k.b-k.g+.1);
  if(blue>.01){float d=(u.y-h)*8.+.25;vec2 z=vec2(sin(u.y*260./d+t*1.7)+sin(u.x*40.+t)*.6,0.)*.0011*d;vec3 c=texture(T,u+z).rgb;c+=pow(N(vec2(u.x*150./d+t*.35,u.y*520./d-t*.8)),9.)*vec3(1.,.97,.85)*1.1*smoothstep(.33,.0,abs(u.x-.54));k=mix(k,c,blue);}
  float gr=smoothstep(.03,.12,k.g-k.b)*smoothstep(h+.08,h+.3,u.y);if(gr>.01){float g=sin(t*1.5+u.x*14.+N(u*8.)*4.)*.5+N(vec2(u.x*3.-t*.5,1.))-.5;vec2 z=vec2(g*.0045*smoothstep(h+.1,1.,u.y),0.);k=mix(k,texture(T,u+z).rgb*(1.+g*.05),gr);}
  float an=atan(u.y+.25,u.x+.05),ry=N(vec2(an*16.,t*.12))*N(vec2(an*37.+4.,-t*.09));k+=ry*vec3(1.,.93,.75)*.34*smoothstep(1.,.05,length(u*vec2(1.,1.2)));
  o=vec4(k,1.);}`;
export function vista(cv, still) {
  const g = cv.getContext('webgl2', { alpha: false, powerPreference: 'low-power' }); if (!g) return null; let on = false, raf = 0, last = 0, tex = null, cfg = null, m = [0, 0], tm = [0, 0], t0 = performance.now(), slow = 0, q = 1, w0 = '';
  const pc = document.createElement('canvas'); pc.className = cv.className; pc.setAttribute('aria-hidden', 'true'); cv.after(pc); const x = pc.getContext('2d'), P = [...Array(26)].map((_, i) => ({ x: Math.random(), y: Math.random(), z: .35 + Math.random() * .9, a: Math.random() * 6, s: .6 + Math.random() }));
  const sh = (k, s) => { const y = g.createShader(k); g.shaderSource(y, s); g.compileShader(y); return y; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) { console.warn(g.getProgramInfoLog(p)); return null; } g.useProgram(p); const U = n => g.getUniformLocation(p, n), u = Object.fromEntries(['t', 'h', 'R', 'A', 'm', 'S'].map(n => [n, U(n)]));
  const pickImg = () => innerWidth / innerHeight < .9 ? { src: 'demo/home-tall.webp', h: .565, A: -1, S: [0, 0] } : { src: 'demo/home.webp', h: .565, A: .19, S: [0, .1] };
  async function load() { const c = pickImg(); if (cfg?.src === c.src) return; cfg = c; const im = new Image(); im.src = c.src; try { await im.decode(); } catch { return; } if (cfg !== c) return; tex ||= g.createTexture(); g.bindTexture(g.TEXTURE_2D, tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b); cv.classList.add('on'); w0 = ''; draw(performance.now()); }
  function draw(n) {
    if (!tex) return; const k = Math.min(devicePixelRatio || 1, 1.5) * q, W = Math.round(cv.clientWidth * k), H = Math.round(cv.clientHeight * k); if (w0 !== W + 'x' + H) { w0 = W + 'x' + H; cv.width = pc.width = W; cv.height = pc.height = H; g.viewport(0, 0, W, H); } const t = still ? 3 : (n - t0) / 1000; for (const i of [0, 1]) m[i] += (tm[i] - m[i]) * .05;
    g.uniform1f(u.t, t); g.uniform1f(u.h, cfg.h); g.uniform1f(u.R, W / H); g.uniform1f(u.A, cfg.A); g.uniform2f(u.m, m[0], m[1]); g.uniform2f(u.S, ...cfg.S); g.drawArrays(g.TRIANGLES, 0, 3);
    x.clearRect(0, 0, W, H); const s0 = Math.min(W, H) / 85; for (const e of P) { const X = ((e.x + t * .028 * e.s * e.z) % 1.15 - .07) * W, Y = ((e.y + t * .021 * e.s) % 1.15 - .07) * H + Math.sin(t * 1.2 * e.s + e.a) * s0 * 3, r = s0 * e.z; x.save(); x.translate(X, Y); x.rotate(e.a + t * e.s * .8); x.scale(1, .35 + .65 * Math.abs(Math.sin(t * 1.4 * e.s + e.a))); x.globalAlpha = .55 + .4 * Math.min(1, e.z); x.fillStyle = e.s > 1.1 ? '#ffd3df' : '#ffb6c9'; x.beginPath(); x.moveTo(0, -r); x.bezierCurveTo(r * 1.1, -r * .8, r * .8, r * .7, 0, r); x.bezierCurveTo(-r * .8, r * .7, -r * 1.1, -r * .8, 0, -r); x.fill(); x.restore(); }
  }
  const loop = n => { if (!on) return; raf = requestAnimationFrame(loop); const d = n - last; if (d < 30) return; last = n; if (d < 500) { slow = slow * .9 + d * .1; if (slow > 60 && q > .5) { q *= .75; slow = 33; } } draw(n); };
  addEventListener('pointermove', e => { if (on && e.pointerType === 'mouse') tm = [-(e.clientX / innerWidth - .5) * 2, -(e.clientY / innerHeight - .5)]; }, { passive: true }); addEventListener('resize', () => on && load().then(() => still && draw(0)));
  return { play() { if (on) return; on = true; load(); if (!still) raf = requestAnimationFrame(loop); }, pause() { on = false; cancelAnimationFrame(raf); } };
}
