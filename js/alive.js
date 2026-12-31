// محرك الحركة الألماسي: يخلي الرسمة الثابتة تعيش. عمق وكاميرا، وشعر وقماش بالهواء، وتنفس، ورمش، وفم مع الصوت، وغيوم وماء وجزيئات
import { S, cdur, clamp, toSrc } from './core.js';
const KEEP = matchMedia('(max-width:820px)').matches ? 7 : 12; // ذاكرة الجوال أقل
export const CAM = { drift: 'انجراف', push: 'تقرّب', pull: 'تبعد', truck: 'تمشي جنب', rise: 'ترتفع', still: 'ثابتة' }, DUST = { none: 'بدون', petals: 'بتلات', dust: 'غبار ضوء', embers: 'شرار', snow: 'ثلج', rain: 'مطر' };
export const KIND = { hair: 1, cloth: 2, plant: 3, water: 4, light: 5 }, MAX = 12;
const FS = `#version 300 es
precision highp float;precision highp int;
in vec2 v;out vec4 o;uniform sampler2D T,D,B;uniform float t,A,W,BR,PX;uniform vec3 C;uniform vec4 SK;uniform int NP,NE,NM,PT;uniform float FD;
uniform vec4 P0[${MAX}],P1[${MAX}],P2[${MAX}];uniform vec4 HD[4],E0[8],M0[4];uniform vec2 E1[8];uniform vec4 M1[4];uniform int NH;
vec2 in1(vec2 u){return clamp(u,.0008,.9992);}
vec3 mp(vec2 u){return texture(D,in1(u)).rgb;}
vec3 plate(vec2 u,float k){u=in1(u);return SK.z>0.?texture(B,vec2(u.x,clamp(u.y,.002,.998)*.5+k*.5)).rgb:texture(B,u).rgb;}
float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}
float wind(float ph){float g=.62+.38*sin(t*.47)*sin(t*.21+1.);return (sin(t*1.7-ph)+.5*sin(t*2.9-ph*1.6+1.)+.24*sin(t*5.1-ph*2.7+2.))*g+.35*g;}
vec2 shift(vec2 u,float d){return (d-.45)*(C.xy/vec2(A,1.)+(u-.5)*C.z);}
// كل طبقة تتزحزح حسب عمقها، والعمق ناعم فما يتقطع شي
vec2 cam(vec2 p,float k){vec2 q=p;for(int i=0;i<4;i++){vec3 m=mp(q);q=p-shift(p,k<.5?m.r:mix(m.g,FD,.5));}return q;}
vec2 sway(vec2 s,float ly){vec2 m=vec2(0);vec2 a=vec2(A,1.);vec2 x=s*a;
  if(ly>.5)for(int i=0;i<NH;i++){vec4 h=HD[i];vec2 d=x-h.xy*a;float r=h.z,e=length(d*vec2(1.,.92))/r;vec2 n=d/max(1e-4,length(d));
    float k=smoothstep(.62,1.25,e)*(1.-smoothstep(1.7,2.15,e))*(1.-smoothstep(.2,.62,n.y)),ph=e*2.6+n.x*1.7+float(i)*1.9;m+=vec2(wind(ph),.4*wind(ph+1.7))*r*.085*W*k;
    float up=(1.-smoothstep(1.2*r,3.4*r,d.y))*(1.-smoothstep(1.6*r,2.8*r,abs(d.x)))*smoothstep(-3.*r,-1.*r,d.y),b=sin(t*1.45+float(i));float far=1.-smoothstep(.07,.2,r);m.y-=up*b*r*(.022+.03*far)*BR;
    float dn=d.y/r,hem=smoothstep(2.6,7.,dn)*(1.-smoothstep(8.2,10.,dn))*smoothstep(.35,2.4,abs(d.x)/r)*(1.-smoothstep(4.5,6.5,abs(d.x)/r))*far;m+=vec2(wind(dn*.55+n.x),.3*wind(dn*.55+2.))*r*.17*W*hem;m.x+=(1.-smoothstep(0.,10.,dn))*(1.-smoothstep(4.,7.,abs(d.x)/r))*far*(sin(t*.8+float(i)*2.)+.4*sin(t*1.7))*r*.05*BR;
    vec2 c=d-vec2(0,2.1*r);m.x+=c.x*.014*b*BR*exp(-dot(c,c)/(1.6*r*r));
    float hd=(1.-smoothstep(.75*r,1.5*r,d.y))*(1.-smoothstep(1.5*r,2.3*r,length(d))),g=(sin(t*.63+float(i)*2.)+.5*sin(t*1.07+1.))*.011*BR;vec2 nk=d-vec2(0,1.1*r);m+=hd*vec2(-nk.y,nk.x)*g;}
  for(int i=0;i<NP;i++){float k=P1[i].x;if(k>3.5||(k>2.5)!=(ly<.5))continue;vec2 p=P0[i].xy*a,q=P0[i].zw*a-p;float l=dot(q,q),y=dot(x-p,q)/max(l,1e-6),r=P1[i].y;vec2 c=x-p-q*clamp(y,0.,1.);float f=1.-smoothstep(r*.55,r,length(c)),z=pow(clamp(y,0.,1.),1.4)*f;vec2 u=vec2(-q.y,q.x)/sqrt(max(l,1e-6));m+=(u*wind(y*3.2+float(i)*1.3)+vec2(.35,0)*wind(y*2.+4.))*z*sqrt(l)*.09*P1[i].z*max(W,.15);}
  m=clamp(m,-.06,.06);return m/a;}
vec3 lids(vec3 c,vec2 s,float al){for(int i=0;i<NE;i++){vec4 e=E0[i];float b=E1[i].y;if(b<.01)continue;vec2 d=(s-e.xy)*vec2(A,1.);float cs=cos(E1[i].x),n=sin(E1[i].x);d=vec2(d.x*cs+d.y*n,-d.x*n+d.y*cs)/vec2(e.z*A,e.w);if(abs(d.x)>1.25||abs(d.y)>1.35)continue;
  float x2=d.x*d.x,in_=1.-smoothstep(.98,1.12,pow(abs(d.x)/1.04,2.6)+pow(abs(d.y)/1.06,2.6)),L=mix(-1.05,.6-.42*x2,b),px=max(fwidth(d.y),.02);
  vec3 sk=vec3(0);for(int k=0;k<5;k++)sk=max(sk,texture(T,e.xy+vec2((d.x*.45+(float(k)-2.)*.16)*e.z,e.w*1.42)).rgb);sk*=.95+.04*smoothstep(-1.,.5,d.y);
  c=mix(c,sk*al,in_*(1.-smoothstep(L-px,L+px,d.y)));float th=(.15-.09*x2)*smoothstep(0.,.35,b),ln=(1.-smoothstep(th-px,th+px,abs(d.y-L)))*(1.-smoothstep(.95,1.08,abs(d.x)));c=mix(c,sk*vec3(.17,.12,.13)*al,ln);
  c=mix(c,sk*vec3(.62,.55,.55)*al,(1.-smoothstep(.03,.03+px*1.5,abs(d.y-L+.62-.12*x2)))*(1.-smoothstep(.5,.8,abs(d.x)))*smoothstep(.7,1.,b)*.7);}return c;}
vec3 dots(vec3 c,vec2 p,float z){if(PT==0)return c;vec2 a=vec2(A,1.);for(int L=0;L<4;L++){float f=float(L),n=PT==5?9.+f*5.:4.+f*3.,dz=.95-f*.24;if(z>dz+.08&&L>0)continue;vec2 g=p*a*n;
  if(PT==1)g+=vec2(-t*(.9-f*.12)+sin(t*.8+p.y*5.+f)*.35,-t*(.62-f*.08));else if(PT==2)g+=vec2(sin(t*.2+f)*.6,t*.09*(1.+f*.4));else if(PT==3)g+=vec2(sin(t*.9+p.y*6.+f)*.3,t*(.85-f*.1));else if(PT==4)g+=vec2(sin(t*.5+p.y*4.+f)*.4-t*.12,-t*(.8-f*.1));else g=vec2(g.x*2.2+p.y*n*.35,p.y*n*.22-t*(5.-f*.6));
  vec2 i=floor(g),q=fract(g)-.5;float r=H(i+f*17.);if(r<(PT==5?.45:.7))continue;q-=(vec2(H(i+3.),H(i+7.))-.5)*.5;float B=PT==5?1.:(1.-f*.15);
  if(PT==1){float th=t*(1.2+r)+r*40.;float k=cos(th),l=sin(th);q=vec2(q.x*k+q.y*l,-q.x*l+q.y*k);q.y/=.25+.55*abs(sin(t*1.7+r*30.));float e=length(vec2(q.x,q.y*1.25))-.115+q.x*.18;c=mix(c,mix(vec3(1.,.72,.8),vec3(1.,.9,.93),q.x*4.+.5),(1.-smoothstep(-.02,.02+f*.012,e))*.92*B);}
  else if(PT==2){float e=length(q);c+=vec3(1.,.88,.62)*exp(-e*e*170.)*(.35+.35*sin(t*1.3+r*50.))*B;}
  else if(PT==3){float e=length(q*vec2(1.,.7));c+=(vec3(1.,.42,.1)*exp(-e*e*260.)*1.5+vec3(1.,.8,.4)*exp(-e*e*1500.))*(.55+.45*sin(t*7.+r*60.))*B;}
  else if(PT==4){float e=length(q);c=mix(c,vec3(.97,.98,1.),(1.-smoothstep(.03,.1+f*.02,e))*.85*B);}
  else c+=vec3(.62,.72,.85)*(1.-smoothstep(.012,.05,abs(q.x)))*(1.-smoothstep(.2,.5,abs(q.y)))*.3;}return c;}
void main(){vec2 a=vec2(A,1.);float ov=1.+1.1*(abs(C.x)+abs(C.y))+abs(C.z)*.55+.012;vec2 p=(v-.5)/ov+.5;
  // الخلفية والسماء
  vec2 k=cam(p,0.);k-=sway(k,0.);
  for(int i=0;i<NP;i++)if(P1[i].x>3.5&&P1[i].x<4.5){vec2 q=(k-P0[i].xy)/max(P0[i].zw,vec2(.001));float m=1.-smoothstep(.75,1.,max(abs(q.x),abs(q.y))),y=(q.y+1.3);float f=60./max(.25,y);k.x+=m*P1[i].z*.0032*y*(sin(k.y*f*2.2-t*2.1)+.6*sin(k.y*f*3.7+k.x*30.+t*1.6));k.y+=m*P1[i].z*.0018*y*sin(k.x*46.+k.y*f+t*1.8);}
  vec3 r=plate(k,0.);if(SK.z>0.){float sk=smoothstep(.25,.9,mp(k).b);if(sk>.003)r=mix(r,plate(p-shift(p,0.)+SK.xy,1.),sk);}
  for(int i=0;i<NP;i++)if(P1[i].x>3.5&&P1[i].x<4.5){vec2 q=(k-P0[i].xy)/max(P0[i].zw,vec2(.001));float m=1.-smoothstep(.7,1.,max(abs(q.x),abs(q.y))),y=q.y+1.4,l=dot(r,vec3(.3,.59,.11));r+=m*P1[i].z*smoothstep(.35,.8,l)*smoothstep(.7,.95,N(vec2(k.x*170./y,k.y*420./y-t*1.4)+sin(t+k.y*90.)))*vec3(1.,.95,.85)*.5;}
  float z=mp(k).r;
  // الشخصية فوقها
  if(FD>=0.){vec2 s=cam(p,1.),u=s-sway(s,1.);u=s-sway((s+u)*.5,1.);
    for(int i=0;i<NM;i++){vec4 m=M0[i];float h=M1[i].y;if(h<=0.||m.w>.985)continue;float cs=cos(M1[i].x),n=sin(M1[i].x);vec2 d=(u-m.xy)*a;d=vec2(d.x*cs+d.y*n,-d.x*n+d.y*cs);float X=abs(d.x)/(m.z*1.45),Y=d.y/h,y=abs(Y),R=Y>0.?max(1.08,M1[i].z*(1.-.3*X*X)):1.6,k=m.w;if(X>1.||y>R)continue;float q=(y<k?y/k:mix(1.,R,(y-k)/(R-k)))*sign(Y);d.y=mix(Y,q,1.-smoothstep(.7,1.,X))*h;u=m.xy+vec2(d.x*cs-d.y*n,d.x*n+d.y*cs)/a;} // فم مفتوح أصلاً: ينقفل وينفتح مع الكلام
    vec4 c=texture(T,in1(u));c.rgb=lids(c.rgb,u,c.a);
    for(int i=0;i<NM;i++){vec4 m=M0[i];if(M1[i].y>0.||m.w<.03)continue;vec2 d=(u-m.xy)*a/m.z;d=vec2(d.x*cos(M1[i].x)+d.y*sin(M1[i].x),-d.x*sin(M1[i].x)+d.y*cos(M1[i].x));float X=d.x/1.06;if(abs(X)>1.1||abs(d.y)>2.4)continue; // خط الفم المرسوم يصير الشفة العليا، والفك ينزل تحته
      float O=m.w*M1[i].w,xx=min(1.,X*X),px=max(fwidth(d.y),.015),yt=M1[i].z*(1.-xx),y=d.y-yt,B=O*pow(1.-xx,.5),th=.07;vec3 sn=texture(T,m.xy+vec2(-sin(M1[i].x)/A,cos(M1[i].x))*m.z*max(M1[i].w*1.05,.5)).rgb;float lm=clamp(dot(sn,vec3(.333))*1.25,.3,1.),sx=1.-smoothstep(1.,1.05,abs(X));
      vec3 q=vec3(.36,.09,.12);float g=length(vec2(X/.62,(y-O)/max(O*.52,.02)));q=mix(q,vec3(.82,.4,.42),1.-smoothstep(.9,1.05,g));q=mix(q,vec3(.97,.95,.93),(1.-smoothstep(O*.2-px,O*.2+px,y))*(1.-smoothstep(.72,.8,abs(X)))*step(.42,m.w)*step(.3,M1[i].w));
      float body=smoothstep(-th-px,-th+px,y)*(1.-smoothstep(B+th-px,B+th+px,y))*sx,in_=smoothstep(-px,px,y)*(1.-smoothstep(B-px,B+px,y));c.rgb=mix(c.rgb,mix(vec3(.2,.07,.08),q,in_)*lm*c.a,body);}
    r=r*(1.-c.a)+c.rgb;z=mix(z,FD,c.a);}
  for(int i=0;i<NP;i++)if(P1[i].x>4.5){vec2 d=(p-P0[i].xy)*a;float f=.82+.12*sin(t*3.1+float(i))+.1*N(vec2(t*6.,float(i)*7.)),e=dot(d,d)/(P1[i].y*P1[i].y);vec3 g=P2[i].rgb*exp(-e*2.6)*f*.5*P1[i].z;r=1.-(1.-r)*(1.-min(g,.95));}
  r=dots(r,p,z);o=vec4(clamp(r,0.,1.),1.);}`;
const VS = '#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p*.5+.5;gl_Position=vec4(p,0,1);}';

const rnd = n => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const when = c => { let n = 7; for (const x of String(c.id)) n = (n * 31 + x.charCodeAt(0)) % 9973; return n % 390 / 10; }; // كل لقطة ترمش في وقتها
export function blink(t, i = 0) { // كل 2.4 إلى 5 ثواني، يقفل بسرعة ويفتح أهدى، وأحياناً رمشتين
  let T = 1.1 + rnd(i * 9.1) * 1.4, n = 0; while (T < t - .6 && n < 4000) { T += 2.4 + rnd(++n + i * 31) * 2.6; } const one = d => d < 0 || d > .3 ? 0 : d < .08 ? d / .08 : d < .13 ? 1 : 1 - (d - .13) / .17; return Math.max(one(t - T), rnd(n + 77 + i) > .8 ? one(t - T - .34) : 0);
}
export function talk(t) { // قوة صوت المتكلم الآن، بإيقاع 12 صورة مثل الأنمي
  const q = Math.floor(t * 12) / 12; let v = -1; for (const c of S.p.audios) { if (c.role !== 'voice' || q < c.start || q > c.start + cdur(c)) continue; const a = S.assets.get(c.asset), e = a?.env; if (!e?.length || !a.dur) continue; const i = Math.floor(toSrc(c, q - c.start) / a.dur * e.length); a.envMax ||= e.reduce((m, x) => Math.max(m, x), .02); v = Math.max(v, (e[i] || 0) / a.envMax); } const w = Math.floor(q * 12); return v < 0 ? -1 : v < .1 ? 0 : clamp(.25 + v * .85 - (w % 3 === 0 ? .3 : 0), .16, 1);
}
export class Alive {
  constructor(g) { this.g = g; const mk = (k, s) => { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; }, p = this.p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, VS)); g.attachShader(p, mk(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); this.u = new Proxy({}, { get: (o, k) => k in o ? o[k] : o[k] = g.getUniformLocation(p, k) }); this.maps = new Map(); this.out = new Map(); }
  tex() { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, x] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, x); return t; }
  draw(c, w, h, lt, top) {
    const g = this.g, u = this.u, L = c.live; if (L.of && L.of !== c.asset) return null; const im = k => k && S.assets.get(k)?.img; if (!im(L.asset) || !im(L.plate) || L.cut && !im(L.cut)) return null; const own = (k, slot) => { g.activeTexture(slot); let m = this.maps.get(k); if (m) this.maps.delete(k); else { m = this.tex(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im(k)); } this.maps.set(k, m); g.bindTexture(g.TEXTURE_2D, m); while (this.maps.size > KEEP) { const [q, x] = this.maps.entries().next().value; g.deleteTexture(x); this.maps.delete(q); } }; own(L.asset, g.TEXTURE1); own(L.plate, g.TEXTURE2); if (L.cut) own(L.cut, g.TEXTURE4);
    g.activeTexture(g.TEXTURE0); const k = Math.min(1, top / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); let f = this.out.get(c.id); if (!f || f.W !== W || f.H !== H) { if (f) { g.deleteTexture(f.t); g.deleteFramebuffer(f.f); } f = { t: this.tex(), f: g.createFramebuffer(), W, H }; g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, f.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, f.t, 0); this.out.set(c.id, f); if (this.out.size > 4) { const [q, x] = [...this.out].find(([q]) => q !== c.id); g.deleteTexture(x.t); g.deleteFramebuffer(x.f); this.out.delete(q); } }
    g.bindFramebuffer(g.FRAMEBUFFER, f.f); g.viewport(0, 0, W, H); g.useProgram(this.p); g.disable(g.BLEND); g.uniform1i(u.T, L.cut ? 4 : 2); g.uniform1i(u.D, 1); g.uniform1i(u.B, 2); g.uniform1f(u.FD, L.cut ? L.heads?.length ? L.fd ?? .7 : .7 : -1);
    const t = lt + 20, q = clamp(lt / Math.max(.5, cdur(c)), 0, 1), e = q * q * (3 - 2 * q), a = .048 * (L.depth ?? 1), C = { drift: [Math.sin(t * .55) * a * .8, Math.sin(t * .37 + 1) * a * .3, Math.sin(t * .29) * a * .5], push: [Math.sin(t * .4) * a * .2, 0, e * a * 4.2], pull: [Math.sin(t * .4) * a * .2, 0, (1 - e) * a * 4.2], truck: [(1 - 2 * e) * a * 1.25, 0, a * .4], rise: [0, (2 * e - 1) * a, a * .4], still: [0, 0, 0] }[L.cam] || [0, 0, 0]; g.uniform3f(u.C, ...C);
    g.uniform1f(u.t, t); g.uniform1f(u.A, w / h); g.uniform1f(u.W, L.wind ?? 1); g.uniform1f(u.BR, L.breath ?? 1); const D = Math.max(.5, cdur(c)), sp = Math.min(.007, .05 / D) * (L.sky ?? 1); g.uniform4f(u.SK, L.open ? sp * (lt - D / 2) : 0, 0, L.open ? 1 : 0, 0); g.uniform1i(u.PT, Math.max(0, Object.keys(DUST).indexOf(L.dust || 'none')));
    const arr = (n, l, s, z) => { const d = new Float32Array(n * z); l.slice(0, n).forEach((x, i) => d.set(s(x, i), i * z)); return d; }, P = (L.parts || []).slice(0, MAX), F = (L.heads || []).slice(0, 4), E = L.blink === false ? [] : (L.eyes || []).slice(0, 8), M = L.talk === false ? [] : (L.mouths || []).slice(0, 4), hex = s => [1, 3, 5].map(i => parseInt((s || '#ffc27a').slice(i, i + 2), 16) / 255), say = M.length ? talk(c.start + lt) : 0;
    g.uniform1i(u.NP, P.length); g.uniform4fv(u.P0, arr(MAX, P, p => p.k === 'water' ? [p.x, p.y, p.w / 2, p.h / 2] : p.k === 'light' ? [p.x, p.y, 0, 0] : [p.x, p.y, p.x2, p.y2], 4)); g.uniform4fv(u.P1, arr(MAX, P, p => [KIND[p.k], p.r || .1, p.amp ?? 1, 0], 4)); g.uniform4fv(u.P2, arr(MAX, P, p => [...hex(p.color), 0], 4));
    g.uniform1i(u.NH, F.length); g.uniform4fv(u.HD, arr(4, F, p => [p.x, p.y, p.r, 0], 4)); g.uniform1i(u.NE, E.length); g.uniform4fv(u.E0, arr(8, E, p => [p.x, p.y, p.w / 2, p.h / 2], 4)); g.uniform2fv(u.E1, arr(8, E, p => [(p.rot || 0) * Math.PI / 180, blink(lt + when(c), p.who || 0)], 2));
    g.uniform1i(u.NM, M.length); g.uniform4fv(u.M0, arr(4, M, p => { const on = !p.when || p.when.some(([a, b]) => lt >= a && lt <= b); return [p.x, p.y, p.w / 2 * w / h, p.open ? on && say >= 0 ? .28 + .72 * say : 1 : on ? Math.max(0, say) : 0]; }, 4)); g.uniform4fv(u.M1, arr(4, M, p => { const z = p.w / 2 * w / h; return [(p.rot || 0) * Math.PI / 180, (p.open || 0) / 2, p.open ? clamp((p.jaw || p.open * .9) / (p.open / 2) * .9, 1.08, 1.8) : p.bend || 0, clamp(p.drop ? p.drop / z : .85, .3, 2)]; }, 4)); g.drawArrays(g.TRIANGLES, 0, 3); return f.t;
  }
}

// ---------- الفهم: من الرسمة إلى خريطة حركة ----------
let wk, n = 0, wasm; const wait = new Map();
const ask = (im, on, hero) => new Promise(async (ok, no) => { try { wasm ||= await (await fetch(new URL('../vendor/ort-wasm-simd-threaded.wasm', import.meta.url))).arrayBuffer(); if (!wk) { wk = new Worker(new URL('./alive-worker.js', import.meta.url), { type: 'module' }); wk.onmessage = ({ data: d }) => { const w = wait.get(d.id); if (!w) return; if (d.on) return w.on(d.on); wait.delete(d.id); d.error ? w.no(new Error(d.error)) : w.ok(d); }; wk.onerror = e => { wk = null; for (const w of wait.values()) w.no(new Error(e.message || 'توقف محرك الحركة')); wait.clear(); }; } const id = ++n, b = await createImageBitmap(im), known = hero?.cut ? { cut: await createImageBitmap(hero.cut), bg: hero.bg ? await createImageBitmap(hero.bg) : null, heads: hero.heads } : null; wait.set(id, { ok, no, on: on || (() => {}) }); wk.postMessage({ id, im: b, wasm, known, base: new URL('../models/alive/', import.meta.url).href }, known ? [b, known.cut, known.bg].filter(Boolean) : [b]); } catch (e) { no(e); } });
const r3 = v => +v.toFixed(4);
export function rig(im, F, eyes) { // مكان الراس والعيون والفم
  const E = [], M = []; F.forEach((f, k) => { const e = eyes.filter(e => Math.abs(e.x - f.x) < f.w * .55 && Math.abs(e.y - f.y) < f.h * .55 && e.w < f.w * .6).slice(0, 2), tl = e.length > 1 ? (([a, b]) => Math.atan2((b.y - a.y) * im.height, (b.x - a.x) * im.width) * 180 / Math.PI)([...e].sort((a, b) => a.x - b.x)) : 0; for (const x of e) E.push({ x: r3(x.x), y: r3(x.y), w: r3(x.w), h: r3(x.h), who: k, ...(Math.abs(tl) > 5 && Math.abs(tl) < 40 ? { rot: Math.round(tl) } : {}) }); const m = lips(im, f); if (m) M.push(m); });
  return { heads: F.map(f => ({ x: r3(f.x), y: r3(f.y), r: r3(f.h * .62) })), eyes: E, mouths: M };
}
export async function read(im, on, hero) { const { faces, eyes, map, plate, cut, sky } = await ask(im, on, hero); return { map, plate, cut, sky, rig: rig(im, faces, eyes) }; } // يرجّع الطبقات والوجوه
function lips(im, f) { // الفم من نقاط الوجه: مكانه وعرضه وميلانه، وهل هو مفتوح أصلاً في الرسمة
  const p = f.pts?.slice(24); if (!p || p[0][2] < .42 || p[2][2] < .42 || p.reduce((s, q) => s + q[2], 0) < 1.9) return null; const W = im.width, H = im.height, q = p.map(([x, y]) => [x * W, y * H]), dx = q[2][0] - q[0][0], dy = q[2][1] - q[0][1], len = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx), up = Math.abs((q[3][0] - q[1][0]) * -dy + (q[3][1] - q[1][1]) * dx) / len, fw = f.w * W; if (Math.abs(ang) > .9 || len > fw * .6) return null;
  const ch = f.pts[2], cxl = (q[0][0] + q[2][0]) / 2, cyl = (q[0][1] + q[2][1]) / 2, big = up > len * .34 && up > fw * .07, cx = big ? (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4 : (q[0][0] + q[2][0]) / 2, cy = big ? (q[1][1] + q[3][1]) / 2 : cyl, w = clamp(len, fw * (big ? .1 : .11), fw * (big ? .55 : .3)); return { x: +(cx / W).toFixed(4), y: +(cy / H).toFixed(4), w: +(w / W).toFixed(4), rot: +(ang * 180 / Math.PI).toFixed(1), ...(big ? { open: +(up / H).toFixed(4), jaw: +(Math.hypot(ch[0] * W - cx, ch[1] * H - cy) / H).toFixed(4) } : { bend: +clamp((((q[1][0] + q[3][0]) / 2 - cxl) * -dy + ((q[1][1] + q[3][1]) / 2 - cyl) * dx) / len / (w / 2), -.7, .7).toFixed(2), drop: +(clamp(Math.hypot(ch[0] * W - cx, ch[1] * H - cy) * .52, fw * .05, fw * .2) / H).toFixed(4) }) };
}
export const valid = c => !!c.live && c.live.of === c.asset && [c.live.asset, c.live.plate].every(k => S.assets.has(k)), ids = c => c.live ? [c.live.asset, c.live.plate, c.live.cut].filter(Boolean) : [];
const num = (v, a, b, n) => { const x = Number(v); if (v == null || !Number.isFinite(x)) throw new Error(`${n} must be a number`); return clamp(x, a, b); };
export function tune(L, o) { // تعديل خريطة الحركة بأمر من كلود أو من الواجهة
  L = structuredClone(L); const P = (v, n) => num(v, -.2, 1.2, n), S_ = (v, n) => num(v, .002, 1, n);
  if (o.cam != null) { if (!Object.hasOwn(CAM, o.cam)) throw new Error('camera: ' + Object.keys(CAM).join(', ')); L.cam = o.cam; } if (o.dust != null) { if (!Object.hasOwn(DUST, o.dust)) throw new Error('particles: ' + Object.keys(DUST).join(', ')); L.dust = o.dust; } for (const [k, z] of [['wind', 3], ['breath', 3], ['depth', 2], ['sky', 4]]) if (o[k] != null) L[k] = num(o[k], 0, z, k); for (const k of ['blink', 'talk']) if (o[k] != null) L[k] = !!o[k];
  if (o.heads) L.heads = [].concat(o.heads).slice(0, 4).map(p => ({ x: P(p.x, 'head x'), y: P(p.y, 'head y'), r: num(p.r, .01, .8, 'head r') })); if (o.eyes) L.eyes = [].concat(o.eyes).slice(0, 8).map(p => ({ x: P(p.x, 'eye x'), y: P(p.y, 'eye y'), w: S_(p.w, 'eye w'), h: S_(p.h, 'eye h'), rot: num(p.rot || 0, -90, 90, 'rot'), who: Math.round(num(p.who || 0, 0, 3, 'who')) }));
  if (o.mouths) L.mouths = [].concat(o.mouths).slice(0, 4).map(p => ({ x: P(p.x, 'mouth x'), y: P(p.y, 'mouth y'), w: S_(p.w, 'mouth w'), ...(p.rot ? { rot: num(p.rot, -60, 60, 'mouth rot') } : {}), ...(p.open ? { open: S_(p.open, 'mouth open'), ...(p.jaw ? { jaw: S_(p.jaw, 'mouth jaw') } : {}) } : {}), ...(p.bend ? { bend: num(p.bend, -1, 1, 'mouth bend') } : {}), ...(p.drop ? { drop: S_(p.drop, 'mouth drop') } : {}), ...(Array.isArray(p.when) ? { when: p.when.slice(0, 40).map(q => [num(q?.[0], 0, 1e5, 'when'), num(q?.[1], 0, 1e5, 'when')]) } : {}) }));
  if (o.parts) L.parts = [].concat(o.parts).slice(0, MAX).map(p => { if (!Object.hasOwn(KIND, p?.k)) throw new Error('part k: ' + Object.keys(KIND).join(', ')); const b = { k: p.k, x: P(p.x, 'x'), y: P(p.y, 'y'), amp: num(p.amp ?? 1, 0, 3, 'amp') }; if (p.k === 'water') return { ...b, w: S_(p.w, 'w'), h: S_(p.h, 'h') }; b.r = num(p.r ?? .08, .005, 1, 'r'); if (p.k === 'light') return { ...b, color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ffc27a' }; return { ...b, x2: P(p.x2, 'x2'), y2: P(p.y2, 'y2') }; }); return L;
}
