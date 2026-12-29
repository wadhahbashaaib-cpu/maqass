// مشهد ثلاثي الأبعاد فوق الفيديو: نص عربي مجسّم، أشكال، ومجسمات GLB من بلندر
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from '../vendor/three/utils/SkeletonUtils.js';
import { S, clamp } from './core.js';
import { at as posed } from './key.js';
import { FONTS, loadFont } from './text.js';

let shared = null; const CAM = 10, FOV = 30, VIEW = 2 * CAM * Math.tan(FOV * Math.PI / 360); // ارتفاع المشهد بالوحدات عند z=0
// ---------- نص مجسّم: نتتبّع حواف النص المرسوم حتى يبقى تشكيل الحروف العربية صحيحاً ----------
function textGeo(text, font, depth, bevel) {
  const px = 150, f = `${FONTS[font] || 700} ${px}px "${font}", "Cairo", sans-serif`, cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }), L = text.split('\n'), lh = px * 1.35; c.font = f;
  const w = Math.ceil(Math.max(20, ...L.map(l => c.measureText(l).width)) + px), h = Math.ceil(L.length * lh + px * .8); cv.width = w; cv.height = h; c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = /[\u0590-\u08ff]/.test(text) ? 'rtl' : 'ltr'; c.fillStyle = '#fff'; L.forEach((l, i) => c.fillText(l, w / 2, px * .4 + (i + .5) * lh));
  const d = c.getImageData(0, 0, w, h).data, A = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3] / 255, next = new Map(), pts = new Map();
  const seg = (a, b) => { pts.set(a[2], a); pts.set(b[2], b); next.set(a[2], b[2]); }, it = (a, b) => (.5 - a) / (b - a);
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) { // المربعات الزاحفة مع استيفاء خطي، الداخل دائماً على جهة واحدة
    const a = A(x, y), b = A(x + 1, y), e = A(x + 1, y + 1), g = A(x, y + 1), m = (a > .5 ? 8 : 0) | (b > .5 ? 4 : 0) | (e > .5 ? 2 : 0) | (g > .5 ? 1 : 0); if (!m || m === 15) continue;
    const T = () => [x + it(a, b), y, `h${x},${y}`], R = () => [x + 1, y + it(b, e), `v${x + 1},${y}`], B = () => [x + it(g, e), y + 1, `h${x},${y + 1}`], Q = () => [x, y + it(a, g), `v${x},${y}`];
    switch (m) { case 1: seg(Q(), B()); break; case 2: seg(B(), R()); break; case 3: seg(Q(), R()); break; case 4: seg(R(), T()); break; case 5: seg(Q(), T()); seg(R(), B()); break; case 6: seg(B(), T()); break; case 7: seg(Q(), T()); break; case 8: seg(T(), Q()); break; case 9: seg(T(), B()); break; case 10: seg(T(), R()); seg(B(), Q()); break; case 11: seg(T(), R()); break; case 12: seg(R(), Q()); break; case 13: seg(R(), B()); break; case 14: seg(B(), Q()); break; }
  }
  const loops = []; while (next.size) { const s = next.keys().next().value, l = []; let k = s; while (next.has(k)) { l.push(pts.get(k)); const n = next.get(k); next.delete(k); k = n; } if (l.length > 8) loops.push(simplify(l, .3)); }
  const area = l => { let s = 0; for (let i = 0; i < l.length; i++) { const [a, b] = l[i], [c2, d2] = l[(i + 1) % l.length]; s += a * d2 - c2 * b; } return s / 2; }, inside = (p, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };
  const big = loops.filter(l => l.length > 2 && Math.abs(area(l)) > 6).map(l => ({ l, a: Math.abs(area(l)), d: 0 })); for (const x of big) for (const y of big) if (y !== x && y.a > x.a && inside(x.l[0], y.l)) x.d++;
  const V = l => l.map(([x, y]) => new THREE.Vector2((x - w / 2) / px, (h / 2 - y) / px)), shapes = big.filter(x => x.d % 2 === 0).map(x => { const s = new THREE.Shape(V(x.l)); for (const y of big) if (y.d === x.d + 1 && y.a < x.a && inside(y.l[0], x.l)) s.holes.push(new THREE.Path(V(y.l))); return s; });
  const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .55, bevelOffset: -bevel * .2, bevelSegments: 3, curveSegments: 1 }); g.center(); return g;
}
function simplify(l, tol) { // دوغلاس-بويكر على حلقة مغلقة
  const n = l.length, m = n >> 1, dp = a => { if (a.length < 3) return a; const [x1, y1] = a[0], [x2, y2] = a.at(-1), L = Math.hypot(x2 - x1, y2 - y1) || 1e-9; let k = 0, b = 0; for (let i = 1; i < a.length - 1; i++) { const d = Math.abs((x2 - x1) * (y1 - a[i][1]) - (x1 - a[i][0]) * (y2 - y1)) / L; if (d > b) { b = d; k = i; } } return b > tol ? [...dp(a.slice(0, k + 1)).slice(0, -1), ...dp(a.slice(k))] : [a[0], a.at(-1)]; };
  return [...dp(l.slice(0, m + 1)).slice(0, -1), ...dp([...l.slice(m), l[0]]).slice(0, -1)];
}
const extr = (s, d) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 5, curveSegments: 28 }); g.center(); return g; };
const poly = p => { const s = new THREE.Shape(); p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
const GEO = {
  cube: () => new THREE.BoxGeometry(1.1, 1.1, 1.1), ball: () => new THREE.SphereGeometry(.7, 48, 32), ring: () => new THREE.TorusGeometry(.55, .2, 28, 72), gem: () => new THREE.OctahedronGeometry(.8), knot: () => new THREE.TorusKnotGeometry(.45, .15, 160, 20),
  coin: () => { const g = new THREE.CylinderGeometry(.7, .7, .16, 64); g.rotateX(Math.PI / 2); return g; },
  star: () => extr(poly([...Array(10)].map((_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .34 : .8; return [Math.cos(a) * r, Math.sin(a) * r]; })), .22),
  heart: () => { const s = new THREE.Shape(); s.moveTo(0, -.65); s.bezierCurveTo(-1.25, .15, -.6, .95, 0, .4); s.bezierCurveTo(.6, .95, 1.25, .15, 0, -.65); return extr(s, .25); },
  arrow: () => extr(poly([[0, -.75], [.62, -.1], [.26, -.1], [.26, .75], [-.26, .75], [-.26, -.1], [-.62, -.1]]), .24), play: () => extr(poly([[-.5, -.65], [.7, 0], [-.5, .65]]), .25), check: () => extr(poly([[-.75, .02], [-.28, -.5], [.75, .52], [.52, .74], [-.28, -.06], [-.52, .24]]), .22)
};
export const SHAPES = { cube: 'مكعب', ball: 'كرة', ring: 'حلقة', gem: 'جوهرة', coin: 'عملة', star: 'نجمة', heart: 'قلب', arrow: 'سهم', play: 'تشغيل', check: 'صح', knot: 'عقدة' };
export const MATS = { plastic: 'لامع', metal: 'معدن', gold: 'ذهب', chrome: 'كروم', matte: 'مطفي', neon: 'مضيء', glass: 'زجاجي', toon: 'كرتوني' };
export const ANIM3 = { none: 'ثابت', spin: 'دوران كامل', sway: 'تمايل', float: 'طفو', bounce: 'نطّ', tumble: 'تقلّب', pulse: 'نبض', orbit: 'دوران حول المركز', wave: 'موجة عمق' };
export const IN3 = { none: 'بدون', flip: 'انقلاب', fly: 'قدوم من العمق', drop: 'سقوط مع ارتداد', spin: 'لفّة وظهور', rise: 'صعود مائل', grow: 'تكبير' };
const mat = (k, color) => { const c = new THREE.Color(color); if (k === 'toon') return new THREE.MeshToonMaterial({ color: c }); if (k === 'neon') return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .85, roughness: .4 }); const o = { plastic: { roughness: .22, clearcoat: 1, clearcoatRoughness: .25 }, metal: { metalness: 1, roughness: .28 }, gold: { metalness: .9, roughness: .24, color: '#ffc648', emissive: '#6b4300', emissiveIntensity: .8 }, chrome: { metalness: 1, roughness: .08, color: '#ffffff', emissive: '#30343a' }, matte: { roughness: .95 }, glass: { roughness: .05, transparent: true, opacity: .45, clearcoat: 1, side: THREE.DoubleSide } }[k] || {}; return new THREE.MeshPhysicalMaterial({ color: c, ...o }); };

export const new3D = (id, o = {}) => ({ id, start: 0, dur: 4, kind: 'text', text: 'نص مجسّم', font: 'Cairo', shape: 'star', model: null, mat: 'plastic', color: '#ff4b3a', side: '#8f1f14', depth: .3, x: 0, y: 0, scale: 1, rx: 0, ry: 0, rz: 0, anim: 'sway', speed: 1, inA: 'flip', outA: 'grow', light: 1, shadow: .5, ...o });
export const isFrame3 = o => o.kind === 'model';
const models = new Map(); // المجسمات المحمّلة: لكل ملف مشهد ومشاهد حركة
export function loadModel3(a) { return a.gltfP ||= a.blob.arrayBuffer().then(b => new GLTFLoader().parseAsync(b, '')).then(g => { const b = new THREE.Box3().setFromObject(g.scene), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), k = 1.6 / (Math.max(s.x, s.y, s.z) || 1); a.clips = g.animations.length; models.set(a.id, { g, c, k }); return g; }); }

export class Stage3D {
  constructor() {
    const r = this.r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; this.cv = r.domElement;
    this.sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); this.sc.environment = pm.fromScene(new RoomEnvironment(), .03).texture; this.cam = new THREE.PerspectiveCamera(FOV, 1, .1, 60); this.cam.position.z = CAM;
    this.key = new THREE.DirectionalLight(0xffffff, 2.2); this.key.position.set(-3, 5, 7); this.rim = new THREE.DirectionalLight(0xffffff, 1.2); this.rim.position.set(5, -2, -3); this.sc.add(this.key, this.rim); this.items = new Map();
  }
  size(w, h) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  build(o) {
    const k = [o.kind, o.text, o.font, o.shape, o.model, o.mat, o.color, o.side, o.depth, document.fonts.check(`${FONTS[o.font]} 40px "${o.font}"`, 'أ')].join('|'); let e = this.items.get(o.id); if (e?.k === k) return e; if (e) this.drop(o.id);
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); e = { k, g, inner };
    if (o.kind === 'model') { const m = models.get(o.model); if (m) { const s = cloneSkinned(m.g.scene); s.position.sub(m.c); const w = new THREE.Group(); w.scale.setScalar(m.k); w.add(s); inner.add(w); if (m.g.animations.length) { e.mix = new THREE.AnimationMixer(w.children[0]); e.len = Math.max(...m.g.animations.map(a => a.duration)); for (const a of m.g.animations) e.mix.clipAction(a).play(); } } else e.k = ''; }
    else { const geo = o.kind === 'text' ? textGeo(o.text || ' ', o.font, Math.max(.02, o.depth), Math.min(.035, o.depth * .3)) : GEO[o.shape](); if (o.kind === 'shape') geo.scale(1, 1, .4 + o.depth * 2); const f = mat(o.mat, o.color); inner.add(new THREE.Mesh(geo, o.kind === 'text' && ['plastic', 'matte', 'neon', 'toon', 'metal'].includes(o.mat) ? [f, mat(o.mat === 'neon' ? 'matte' : o.mat, o.side)] : f)); geo.computeBoundingBox(); e.box = geo.boundingBox.getSize(new THREE.Vector3()); }
    this.items.set(o.id, e); this.sc.add(g); return e;
  }
  drop(id) { const e = this.items.get(id); if (!e) return; this.sc.remove(e.g); e.g.traverse(o => { if (o.isMesh && o.geometry.type === 'ExtrudeGeometry') o.geometry.dispose(); }); this.items.delete(id); }
  // كل الحركة دالة في الزمن فقط، فتتطابق المعاينة مع التصدير إطاراً بإطار
  draw(list, t, W, H) {
    this.size(W, H); const act = list.filter(o => t >= o.start && t < o.start + o.dur).map(o => posed(o, t)); for (const e of this.items.values()) e.g.visible = false; for (const id of this.items.keys()) if (!list.some(o => o.id === id)) this.drop(id); if (!act.length) return false;
    const out3 = x => 1 - (1 - x) ** 3, back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, bnc = x => { const n = 7.5625, d = 2.75; return x < 1 / d ? n * x * x : x < 2 / d ? n * (x -= 1.5 / d) * x + .75 : x < 2.5 / d ? n * (x -= 2.25 / d) * x + .9375 : n * (x -= 2.625 / d) * x + .984375; }, vw = VIEW * W / H, unit = Math.min(1, W / H) * VIEW / 5, R = Math.PI / 180;
    for (const o of act) {
      const e = this.build(o), g = e.g, n = e.inner, l = t - o.start, a = l * o.speed; g.visible = true; let s = unit * o.scale, x = o.x * vw, y = -o.y * VIEW, z = 0, rx = 0, ry = 0, rz = 0; if (o.kind === 'text' && e.box) s *= Math.min(1.6, 4.2 / Math.max(1, e.box.x));
      switch (o.anim) { case 'spin': ry = a * 2.2; break; case 'sway': ry = Math.sin(a * 1.8) * .55; rx = Math.sin(a * 1.2) * .12; break; case 'float': y += Math.sin(a * 2) * .14 * unit; rz = Math.sin(a * 1.3) * .07; ry = Math.sin(a) * .3; break; case 'bounce': y += Math.abs(Math.sin(a * 3)) * .45 * unit; ry = Math.sin(a * 1.5) * .3; break; case 'tumble': rx = a * 1.1; ry = a * 1.5; break; case 'pulse': s *= 1 + .1 * Math.max(0, Math.sin(a * 6)) ** 3; break; case 'orbit': x += Math.sin(a * 1.6) * vw * .28; z = Math.cos(a * 1.6) * 2; ry = a * 1.6; break; case 'wave': z = Math.sin(a * 2) * 1.6; ry = Math.sin(a * 2 + 1) * .5; break; }
      const ph = (k, q) => { if (k === 'none' || q >= 1) return; q = clamp(q, 0, 1); const u = out3(q); if (k === 'flip') { rx += (1 - u) * -Math.PI * .95; s *= .3 + .7 * u; } else if (k === 'fly') z -= (1 - u) * 40; else if (k === 'drop') y += (1 - bnc(q)) * VIEW * .8; else if (k === 'spin') { ry += (1 - u) * -Math.PI * 3; s *= u; } else if (k === 'rise') { y -= (1 - u) * VIEW * .7; rx += (1 - u) * 1.2; } else s *= Math.max(.001, back(q)); };
      ph(o.inA, l / .8); ph(o.outA, (o.dur - l) / .5); g.position.set(x, y, z); g.scale.setScalar(Math.max(1e-4, s)); g.rotation.set(o.rx * R, o.ry * R, -o.rz * R); n.rotation.set(rx, ry, rz); if (e.mix) e.mix.setTime(a % (e.len || 1));
    }
    const li = act[0].light ?? 1, shiny = act.some(o => ['gold', 'chrome', 'metal', 'glass'].includes(o.mat)); this.key.intensity = 1.5 * li * (shiny ? 1.9 : 1); this.sc.environmentIntensity = .5 * li * (shiny ? 1.9 : 1); this.r.render(this.sc, this.cam); return true;
  }
  rect(o, W, H) { const e = this.items.get(o.id); if (!e?.g.visible) return null; const b = new THREE.Box3().setFromObject(e.g), v = new THREE.Vector3(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(this.cam); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, rot: 0 }; }
  dispose() { for (const id of [...this.items.keys()]) this.drop(id); this.r.dispose(); this.r.forceContextLoss(); }
}
export async function prepare3D() { await Promise.all(S.p.d3.map(o => o.kind === 'model' ? S.assets.get(o.model) && loadModel3(S.assets.get(o.model)) : o.kind === 'text' ? loadFont(o.font) : null)); }
export const stage = () => shared ||= new Stage3D();
