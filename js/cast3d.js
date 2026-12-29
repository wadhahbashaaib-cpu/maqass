// شخصيات أنمي ثلاثية الأبعاد (VRM): وضعيات وتعابير وشعر متحرك، محسوبة بالزمن
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMMetaLoaderPlugin, VRMUtils } from '../vendor/three/three-vrm.min.js';
import { S, PRO, TIER, clamp, lerp } from './core.js';
import { getSet, SETS } from './sets3d.js';
export { SETS };

const FILES = { ryo: 'cast/ryo.vrm', ken: 'cast/ken.vrm', aoi: 'cast/aoi.vrm', sakura: 'cast/sakura.vrm' }, TAU = Math.PI * 2, rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }, io = x => x * x * (3 - 2 * x), eo = x => 1 - (1 - x) ** 3;
// ذراع: [إنزال، للأمام، ثني المرفق، تأرجح، رفع الساعد] ساق: [للأمام، للخارج، ثني الركبة]
const Z = { sp: [0, 0, 0], hd: [0, 0, 0], L: [1.27, 0, .18, 0, 0], R: [1.27, 0, .18, 0, 0], lL: [0, .05, .03], lR: [0, .05, .03], air: 0, x: 0, pitch: 0, fl: .3, fr: .3, yaw: 0 };
const A = {
  idle: t => { const b = Math.sin(t * 2.1); return { sp: [.015 * b, .03 * Math.sin(t * .9), 0], hd: [.02 * b, .06 * Math.sin(t * .7), .02], L: [1.27 - .015 * b, 0, .2, .03, 0], R: [1.27 - .015 * b, 0, .2, -.02, 0], lL: [.03, .06, .05], lR: [-.03, .08, .02] }; },
  talk: t => { const a = Math.sin(t * 2.6), b = Math.sin(t * 1.7 + 1); return { sp: [.02 * a, .08 * b, 0], hd: [.05 * a, .08 * b, .03 * a], L: [1.2, .2, .5, .1, 0], R: [1.02, .75 + b * .12, 1.35 + a * .25, 0, 0], fr: .12 }; },
  walk: t => { const p = t * 6.4, s = Math.sin(p), c = Math.cos(p); return { sp: [.04, -s * .17, 0], hd: [0, s * .11, 0], lR: [s * .5, .02, Math.max(0, c) * .85 + .05], lL: [-s * .5, .02, Math.max(0, -c) * .85 + .05], R: [1.3, 0, .35, -s * .5, 0], L: [1.3, 0, .35, s * .5, 0], yaw: 48 }; },
  run: t => { const p = t * 11.5, s = Math.sin(p), c = Math.cos(p); return { sp: [.3, -s * .34, 0], hd: [-.22, s * .24, 0], lR: [.35 + s * .72, .02, .35 + Math.max(0, c) * 1.45], lL: [.35 - s * .72, .02, .35 + Math.max(0, -c) * 1.45], R: [1.25, 0, 1.55, -s * 1, 0], L: [1.25, 0, 1.55, s * 1, 0], air: Math.abs(c) * .07, fl: 1, fr: 1, yaw: 58 }; },
  jump: t => { const u = clamp(t / 1.1, 0, 1), k = u < .18 ? u / .18 : u > .85 ? (1 - u) / .15 : 0, h = u > .18 && u < .85 ? Math.sin((u - .18) / .67 * Math.PI) : 0; return { sp: [.45 * k - .1 * h, 0, 0], lL: [1 * k + .9 * h, .1, 1.8 * k + 1.5 * h], lR: [1 * k + .25 * h, .1, 1.8 * k + .7 * h], L: [lerp(1.2, -.9, h), .1, .4, -.8 * k, 0], R: [lerp(1.2, -.9, h), .1, .4, -.8 * k, 0], air: h * .85, fl: .9, fr: .9 }; },
  guard: t => { const b = Math.sin(t * 5) * .03; return { sp: [.14 + b, -.35, 0], hd: [.02, .3, 0], L: [.62, 1.15, 1.75, 0, 0], R: [.95, .85, 2.1, 0, 0], lL: [.5, .16, .6], lR: [-.38, .2, .42], fl: 1, fr: 1, yaw: 28 }; },
  punch: t => { const u = (t / .45) % 2, r = u < 1, v = u % 1, e = v < .26 ? eo(v / .26) : 1 - io((v - .26) / .74), g = A.guard(t), m = (a, k) => a.map((x, i) => lerp(x, [.02, 1.5, .02, 0, 0][i], k)); return { ...g, sp: [.2 + e * .12, r ? lerp(-.35, .65, e) : lerp(-.35, -.85, e), 0], hd: [0, r ? lerp(.3, -.5, e) : lerp(.3, .75, e), 0], R: m(g.R, r ? e : 0), L: m(g.L, r ? 0 : e), lR: [-.38 - e * .15, .2, .42 - e * .25] }; },
  kick: t => { const u = clamp((t % 1) * 1.35, 0, 1), e = Math.sin(u * Math.PI) ** .7, g = A.guard(t); return { ...g, sp: [lerp(.14, -.42, e), lerp(-.35, .3, e), 0], hd: [.3 * e, 0, 0], lR: [lerp(-.38, 1.85, e), .15, lerp(.42, .04, e)], lL: [lerp(.5, -.1, e), .1, lerp(.6, .1, e)], R: [1.1, -.2, .6, 0, 0] }; },
  power: t => { const j = (rnd(Math.floor(t * 24)) - .5) * .03; return { sp: [-.1 + j, j, j], hd: [-.2, 0, j], L: [.88, .15, 1.15, 0, 0], R: [.88, .15, 1.15, 0, 0], lL: [.28, .36, .55], lR: [.28, .36, .55], fl: 1, fr: 1, x: j * .3 }; },
  charge: t => { const j = (rnd(Math.floor(t * 24)) - .5) * .02; return { sp: [.22 + j, -.75, 0], hd: [-.05, .7, 0], L: [.9, 1.55, .8, 0, 0], R: [1.05, .1, 1.35, -.35, 0], lL: [.55, .25, .75], lR: [-.3, .3, .5], fl: .45, fr: .45, yaw: 40 }; },
  blast: t => { const j = (rnd(Math.floor(t * 24)) - .5) * .02; return { sp: [.16 + j, 0, 0], hd: [-.12, 0, 0], L: [.06, 1.42, .05, 0, 0], R: [.06, 1.42, .05, 0, 0], lL: [.72, .14, .9], lR: [-.6, .16, .12], fl: .05, fr: .05, yaw: 66 }; },
  fly: t => ({ pitch: 1.15, hd: [-.75, 0, 0], L: [1.35, 0, .1, 0, 0], R: [-1.4, .1, .05, 0, 0], lL: [-.05, .04, .1], lR: [.25, .04, .6], air: .45 + Math.sin(t * 3) * .04, fl: 1, fr: 1, yaw: 62 }),
  hit: t => { const e = Math.exp(-t * 3); return { sp: [-.6 * (e * .8 + .2), .3 * e, 0], hd: [-.4 * e, 0, .15], L: [.5, .5, .7, 0, 0], R: [.5, .5, .7, 0, 0], lL: [.45, .1, .5], lR: [-.25, .12, .35], x: -.3 * (1 - e), yaw: 40 }; },
  fall: t => { const u = io(clamp(t / .7, 0, 1)); return { pitch: -1.5 * u, L: [.6, .1, .4, 0, 0], R: [.4, .1, .6, 0, 0], lL: [.3 * u, .15, .5], lR: [.1, .15, .2], hd: [.1, .2 * u, 0], yaw: 60 }; },
  sit: t => ({ sp: [.05 + Math.sin(t * 2) * .015, 0, 0], lL: [1.5, .1, 1.5], lR: [1.45, .1, 1.45], L: [.95, .75, .95, 0, 0], R: [.95, .75, .95, 0, 0], yaw: 32 }),
  wave: t => ({ ...A.idle(t), hd: [0, 0, -.1], R: [.35, .1, .1, 0, 1.75 + Math.sin(t * 8.500) * .3], fr: .05 }),
  point: t => ({ ...A.idle(t), sp: [.08, .3, 0], hd: [0, -.25, 0], R: [.04, 1.42, .03, 0, 0], L: [.95, -.35, 1.5, 0, 0], fr: .75, idx: 1, yaw: 34 }),
  cheer: t => { const b = Math.abs(Math.sin(t * 6)); return { hd: [-.12, 0, Math.sin(t * 6) * .06], L: [-1.05, .1, .3, 0, 0], R: [-1.05, .1, .3, 0, 0], lL: [.25 * b, .06, .5 * b], lR: [.1, .06, .2 * b], air: b * .16, fl: 1, fr: 1 }; },
  think: t => ({ ...A.idle(t), hd: [.12, .12, .1], R: [1.05, 1.1, 2.25, 0, 0], L: [1.0, .95, 1.5, 0, 0], fr: .7 }),
  bow: t => { const u = Math.sin(clamp(t / 1.7, 0, 1) * Math.PI); return { sp: [1 * u, 0, 0], hd: [.25 * u, 0, 0], L: [1.35, 0, .05, .5 * u, 0], R: [1.35, 0, .05, .5 * u, 0], yaw: 25 }; },
  sword: t => { const u = (t % .85) / .85, e = u < .32 ? 0 : u < .5 ? eo((u - .32) / .18) : 1 - io((u - .5) / .5), g = A.guard(t); return { ...g, sp: [lerp(-.1, .35, e), lerp(-.5, .5, e), 0], R: [lerp(-1.1, .5, e), lerp(.5, 1.4, e), lerp(.9, .1, e), 0, 0], L: [lerp(-.6, .9, e), .9, .8, 0, 0] }; }
};
const full = p => ({ ...Z, ...p }), mixP = (a, b, k) => { const o = {}; for (const i in Z) o[i] = Array.isArray(Z[i]) ? Z[i].map((_, n) => lerp(a[i][n], b[i][n], k)) : lerp(a[i], b[i], k); return o; };
const FACE = { calm: {}, happy: { happy: .55 }, laugh: { happy: 1, aa: .55 }, angry: { angry: 1 }, shout: { angry: .9, aa: .95 }, sad: { sad: .85 }, cry: { sad: 1, blink: .35 }, shock: { surprised: 1, oh: .35 }, smirk: { relaxed: .5, angry: .35 }, closed: { blink: 1 }, determined: { angry: .55 } };

let R, scene, cam, key, amb; const rigs = new Map(), loading = new Map();
function init() { if (R) return; R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(20, 1, .1, 60); key = new THREE.DirectionalLight('#ffffff', 2.3); amb = new THREE.AmbientLight('#ffffff', .62); scene.add(key, key.target, amb); }
const REG = { hair: /hair/i, eyes: /EyeIris/i, top: /Tops|Puffer_(Shell|Lining)|Cardigan_Knit/i, bottom: /Bottoms|Skirt/i, face: /FACE|EYE|_Face_|^Face_/, eye: /EYE|Brow|Eyel/ };
async function rig(model, id) { // نسخة مستقلة لكل شخصية لأن حركة الشعر لها ذاكرة
  init(); const k = model + '#' + id; if (rigs.has(k)) return rigs.get(k); if (loading.has(k)) return loading.get(k);
  const p = (async () => {
    let buf; if (FILES[model]) { const r = await fetch(FILES[model]); if (!r.ok) throw new Error('شخصيات 3D متوفرة في الموقع المستقل فقط'); buf = await r.arrayBuffer(); } else { const a = S.assets.get(model); if (!a) throw new Error('ملف الشخصية غير موجود في المشروع'); buf = await a.blob.arrayBuffer(); }
    const L = new GLTFLoader(); L.register(q => new VRMLoaderPlugin(q, { metaPlugin: new VRMMetaLoaderPlugin(q, { acceptLicenseUrls: ['https://vrm.dev/licenses/1.0/', 'https://creativecommons.org/publicdomain/zero/1.0/'] }) })); const v = (await L.parseAsync(buf, '')).userData.vrm; if (!v?.humanoid) throw new Error('الملف ليس شخصية VRM'); VRMUtils.rotateVRM0(v);
    const root = new THREE.Group(), piv = new THREE.Group(); root.add(piv); piv.add(v.scene); root.visible = false; scene.add(root); const mats = new Set(); v.scene.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; if (o.isMesh) [].concat(o.material).forEach(m => mats.add(m)); });
    v.humanoid.resetNormalizedPose(); v.update(0); v.scene.updateMatrixWorld(true); const y = n => v.humanoid.getRawBoneNode(n)?.getWorldPosition(new THREE.Vector3()).y ?? 0, h = y('head') + .24;
    for (const m of mats) if (m.isMToonMaterial) { m.shadingToonyFactor = .955; m.normalScale?.setScalar(.22); m.matcapFactor?.multiplyScalar(.35); if (m.outlineWidthFactor) m.outlineWidthFactor *= 1.3; } // تظليل خلوي نظيف وخطوط أوضح
    const o = { dir: v.meta?.metaVersion === '0' ? -1 : 1, v, root, piv, h, foot: Math.min(y('leftFoot'), y('rightFoot')), hips: y('hips'), mats: [...mats].map(m => ({ m, c: m.color?.clone(), s: m.shadeColorFactor?.clone(), map: m.map, sm: m.shadeMultiplyTexture, name: m.name })), f: null }; rigs.set(k, o); return o;
  })(); loading.set(k, p); p.finally(() => loading.delete(k)).catch(() => {}); return p;
}
export const loadCast = async s => { for (const l of s.layers) if (l.type === 'char' && l.look.model) await rig(l.look.model, l.id); };
const grays = new Map(); function gray(t) { // خامة رمادية حتى يظهر اللون المطلوب صافياً
  if (!t?.image) return t; if (grays.has(t)) return grays.get(t); const c = document.createElement('canvas'), k = Math.min(1, 1024 / t.image.width); c.width = Math.max(1, t.image.width * k); c.height = Math.max(1, t.image.height * k); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let sum = 0, n = 0; for (let i = 0; i < p.length; i += 16) if (p[i + 3] > 40) { sum += .3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]; n++; } const q = 205 / Math.max(30, sum / (n || 1)); for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.min(255, (.3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]) * q); g.putImageData(d, 0, 0); const x = t.clone(); x.image = c; x.source = new THREE.Source(c); x.needsUpdate = true; grays.set(t, x); return x;
}
function dress(o, L, hide, tone) {
  const id = JSON.stringify([L, Math.round(hide * 20), tone]); if (o.look === id) return; o.look = id; const dk = new THREE.Color('#0b0812');
  for (const e of o.mats) { const { m } = e; if (!e.c) continue; m.color.copy(e.c); e.s && m.shadeColorFactor.copy(e.s); m.map = e.map; if (e.sm) m.shadeMultiplyTexture = e.sm;
    const p = ['eyes', 'hair', 'top', 'bottom'].find(p => REG[p].test(e.name)), c = p && L[p === 'hair' ? 'hairColor' : p]; if (c) { const q = new THREE.Color(c); m.map = gray(e.map); if (e.sm) m.shadeMultiplyTexture = m.map; m.color.copy(q); e.s && m.shadeColorFactor.copy(q).multiplyScalar(.52); }
    const face = REG.face.test(e.name), k = L.hide === 'dark' ? .93 : L.hide === 'shadow' && face ? 1 : L.hide === 'eyes' && REG.eye.test(e.name) && face ? .98 : 0; if (k && hide) { m.color.lerp(dk, k * hide); e.s && m.shadeColorFactor.lerp(dk, k * hide); }
    if (m.parametricRimColorFactor) { m.parametricRimColorFactor.set(tone[0]).multiplyScalar(k && L.hide !== 'dark' ? .12 : .32); m.parametricRimFresnelPowerFactor = 4.2; m.rimLightingMixFactor = .3; } m.needsUpdate = true; }
}
const FING = ['Index', 'Middle', 'Ring', 'Little'], e_ = new THREE.Euler();
function apply(o, p, a, t) {
  const H = o.v.humanoid, set = (n, x, y, z) => { const b = H.getNormalizedBoneNode(n); if (b) b.quaternion.setFromEuler(e_.set(x * o.dir, y, z * o.dir, 'XYZ')); };
  const [sx, sy, sz] = p.sp, hy = p.pitch ? 0 : clamp((p.lR[0] - p.lL[0]) * .13, -.24, .24), hz = p.pitch ? 0 : clamp((p.lR[2] - p.lL[2]) * .055, -.08, .08); set('hips', 0, hy, hz); set('spine', sx * .4, sy * .35 - hy, sz * .4 - hz); // الحوض يتبع الخطوة والصدر يعاكسه
  set('chest', sx * .35, sy * .35, sz * .3); set('upperChest', sx * .25, sy * .3, sz * .3); set('neck', p.hd[0] * .4, p.hd[1] * .4, p.hd[2] * .4); set('head', p.hd[0] * .6, p.hd[1] * .6, p.hd[2] * .6);
  for (const [s, q, l, d, f] of [['left', p.L, p.lL, 1, p.fl], ['right', p.R, p.lR, -1, p.fr]]) {
    set(s + 'UpperArm', -q[3], -q[1] * d, -q[0] * d); set(s + 'LowerArm', 0, -q[2] * d, q[4] * d); set(s + 'Hand', 0, 0, 0); set(s + 'UpperLeg', -l[0], 0, l[1] * d); set(s + 'LowerLeg', l[2], 0, 0); set(s + 'Foot', clamp(l[0] - l[2], -.5, .7) * .9, 0, -l[1] * d);
    for (const n of FING) for (const [j, k] of [['Proximal', 1.35], ['Intermediate', 1.55], ['Distal', 1]]) set(s + n + j, 0, 0, -(a.act === 'point' && s === 'right' && n === 'Index' ? .02 : f) * k * d); set(s + 'ThumbProximal', 0, f * .45 * d, 0); set(s + 'ThumbDistal', 0, f * .8 * d, 0);
  }
  const E = o.v.expressionManager; if (E) { for (const x of ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'blink', 'aa', 'ih', 'ou', 'ee', 'oh']) E.setValue(x, 0); const f = { ...FACE[a.face] }; if (a.talk) { const s = Math.abs(Math.sin(t * 15) * .6 + Math.sin(t * 9.3) * .45), v = ['aa', 'ih', 'ou', 'aa', 'ee', 'oh'][Math.floor(t * 7) % 6]; f[v] = Math.max(f[v] || 0, s * .85); } if (!f.blink && !f.happy && (t + 2.1) % 3.6 < .13) f.blink = 1; for (const x in f) E.setValue(x, f[x]); }
}
// v: {W,H,zoom,roll,orbit}، والموضع بالمتر من مركز النظر. الكاميرا ثابتة عند الأصل والعالم يتحرك أمامها
const D = 5.2, UM = 1.6 / 62;
function lens(v) { init(); if (R.domElement.width !== v.W || R.domElement.height !== v.H) R.setSize(v.W, v.H, false); cam.fov = 2 * Math.atan(100 * UM / v.zoom / 2 / D) * 180 / Math.PI; cam.aspect = v.W / v.H; cam.far = 900; cam.position.set(0, 0, D); cam.rotation.set(0, 0, v.roll); cam.updateProjectionMatrix(); }
export function drawSet(place, time, t, v, off, cast) { // المكان مع ظلال الشخصيات عليه
  lens(v); const s = getSet(place, time); if (!s.g.parent) scene.add(s.g); s.tick(t); s.g.rotation.y = v.orbit; const [x, y] = off, c = Math.cos(v.orbit), n = Math.sin(v.orbit); s.g.position.set(x * c, y, -x * n); s.g.visible = true; scene.fog = s.fog; key.visible = amb.visible = false; const mats = [];
  for (const r of rigs.values()) { r.root.visible = cast.includes(r); if (r.root.visible) for (const { m } of r.mats) { mats.push([m, m.colorWrite, m.depthWrite]); m.colorWrite = m.depthWrite = false; } }
  s.g.updateMatrixWorld(true); R.shadowMap.needsUpdate = true; ink(v); for (const [m, a, b] of mats) { m.colorWrite = a; m.depthWrite = b; } s.g.visible = false; scene.fog = null; key.visible = amb.visible = true; return R.domElement;
}
// خطوط حبر على حواف المباني والأثاث من خريطة العمق، مثل خلفيات الأنمي. الأوراق والعشب بلا خطوط
let pp; function ink(v) {
  if (!pp) { const u = { c: { value: null }, d: { value: null }, r: { value: new THREE.Vector2() }, n: { value: 1 }, f: { value: 900 }, w: { value: 1 } }, q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 k;void main(){k=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 k;uniform sampler2D c,d;uniform vec2 r;uniform float n,f,w;
    float D(vec2 o){return texture2D(d,k+o*w/r).r;}
    void main(){vec4 q=texture2D(c,k);float m=D(vec2(0)),z=n*f/(f-(f-n)*m),i=1./z,g=f/(f-n);
    float a=abs(D(vec2(1,0))+D(vec2(-1,0))-2.*m),b=abs(D(vec2(0,1))+D(vec2(0,-1))-2.*m);float e=max(a,b)/(n*g)/i;
    float l=smoothstep(.0022,.012,e)*step(.8,q.a)*(1.-smoothstep(26.,120.,z)*.8);vec3 h=q.rgb;float y=dot(h,vec3(.2126,.7152,.0722));h=mix(vec3(y),h,1.1);
    h=mix(h,h*h*.35+vec3(.012,.008,.02),l*.82);gl_FragColor=vec4(h,1.);
    #include <colorspace_fragment>
    }` })); q.frustumCulled = false; pp = { u, s: new THREE.Scene().add(q), rt: null }; }
  if (!pp.rt || pp.rt.width !== v.W || pp.rt.height !== v.H) { pp.rt?.depthTexture.dispose(); pp.rt?.dispose(); const dt = new THREE.DepthTexture(v.W, v.H, THREE.FloatType); pp.rt = new THREE.WebGLRenderTarget(v.W, v.H, { type: THREE.HalfFloatType, samples: TIER.id === 'max' ? 8 : PRO ? 4 : 2, depthTexture: dt }); }
  const nr = cam.near; cam.near = .7; cam.updateProjectionMatrix(); R.setRenderTarget(pp.rt); R.clear(); R.render(scene, cam); R.setRenderTarget(null); cam.near = nr; cam.updateProjectionMatrix(); const u = pp.u; u.c.value = pp.rt.texture; u.d.value = pp.rt.depthTexture; u.r.value.set(v.W, v.H); u.n.value = .7; u.f.value = cam.far; u.w.value = Math.max(.75, Math.min(v.W, v.H) / 900); R.render(pp.s, cam);
}
export const loadSets = () => init();
const SUN = { day: [-1.9, 2.7, 2.5], sunset: [3.1, 1.25, 1.5], night: [2.3, 2.9, 1.9], in: [-1.7, 2.4, 2.4] }; // نفس جهة شمس المكان، مع إبقاء الوجه مضيئاً
export function drawCast(c, t, v, X, Y, m, tone, fps, only, sun) {
  const o = rigs.get(c.look.model + '#' + c.id); if (!o) return null; let i = c.acts.length - 1; while (i > 0 && c.acts[i].t > t) i--; const a = c.acts[i], dir = c.face === 'left' ? -1 : 1;
  const at = t => { let j = c.acts.length - 1; while (j > 0 && c.acts[j].t > t) j--; const b = c.acts[j]; let p = full(A[b.act](t - b.t)), y = b.yaw ?? (p.yaw || (b.turn ?? .3) * 45); if (j && t - b.t < .22) { const q = c.acts[j - 1], k = io((t - b.t) / .22), pp = full(A[q.act](t - q.t)); y = lerp(q.yaw ?? (pp.yaw || (q.turn ?? .3) * 45), y, k); p = mixP(pp, p, k); } return [p, y, b]; };
  const pose = tt => { const [p, y, b] = at(tt); apply(o, p, b, tt); o.root.rotation.set(0, (y * dir + m.yaw) * Math.PI / 180 + v.orbit, 0); o.piv.position.set(0, 0, 0); o.piv.rotation.set(0, 0, 0); o.v.scene.position.set(0, 0, 0); if (p.pitch) { o.v.scene.position.y = -o.hips; o.piv.position.y = o.hips * (p.pitch < 0 ? 1 - .82 * Math.min(1, -p.pitch / 1.5) : 1); o.piv.rotation.x = p.pitch; } return p; };
  if (!only) lens(v); const oc = Math.cos(v.orbit), on = Math.sin(v.orbit);
  const ground = p => { const xx = X + p.x * dir; o.root.position.set(xx * oc, Y, -xx * on); o.root.scale.setScalar(m.k); if (!p.pitch) { o.v.humanoid.update(); o.v.scene.updateMatrixWorld(true); const w = new THREE.Vector3(), fy = n => { o.v.humanoid.getRawBoneNode(n).getWorldPosition(w); return w.y; }, low = Math.min(fy('leftFoot'), fy('rightFoot')); o.root.position.y += Y + o.foot * m.k - low; } o.root.position.y += p.air * m.k; o.root.updateMatrixWorld(true); };
  // حركة الشعر والملابس: نكمل من الإطار السابق أو نعيد نصف ثانية تمهيد
  const dt = 1 / Math.min(fps, 24), f = t; if (o.f == null || f < o.f || f - o.f > dt * 3.5 || o.key !== c) { const s0 = Math.max(0, t - .5); ground(pose(s0)); o.v.springBoneManager?.reset(); for (let s = s0 + dt; s < t - 1e-4; s += dt) { ground(pose(s)); o.v.update(dt); } }
  const p = pose(t); ground(p); if (f !== o.f || o.key !== c) o.v.update(dt); else o.v.update(0); o.f = f; o.key = c;
  const hide = c.look.hide === 'none' ? 0 : c.reveal == null ? 1 : 1 - clamp((t - c.reveal) / .5, 0, 1); dress(o, c.look, hide, tone); key.color.set(tone[0]); { const [a, b, d] = SUN[sun] || [1.6, 2.4, 3]; key.position.set(a * oc + d * on * .5, b, d); } amb.color.set(tone[1]).lerp(new THREE.Color('#ffffff'), .62);
  if (only) return o; for (const r of rigs.values()) r.root.visible = r === o; R.render(scene, cam); return R.domElement;
}
