// أدوات المونتاج الاحترافي: مفاتيح ومنحنيات، سرعة متغيرة، قناع، دمج، تلوين، وأجهزة قياس
import { S, selected, cdur, clamp, commit, uid, newClip, saveAsset } from './core.js';
import { EASE, RAMPS, rampOf, at, get, near, setKey, dropKey, put, kTime, kPlace, times, bez, rate, speedAt, sliceRamp } from './key.js';
import { BLEND, MASK } from './gl.js';
import { GRADE, addLut, listLuts, scope, spline, onLut } from './grade.js';
import { importFile } from './media.js';

let U, watch = []; // U: أدوات الواجهة من ui.js
export const init = u => { U = u; onLut(() => U.draw()); };
export const reset = () => { watch = []; };
export const refresh = () => { for (const f of watch) f(); };
const { abs, round, min, max } = Math, pct = v => round(v * 100) + '%', deg = v => round(v) + '°';
export const NAMES = { x: 'المكان الأفقي', y: 'المكان الرأسي', scale: 'الحجم', size: 'الحجم', rot: 'الدوران', rz: 'الدوران', rx: 'ميلان رأسي', ry: 'ميلان أفقي', opacity: 'الشفافية', vol: 'الصوت', pan: 'اتجاه الصوت', fxA: 'قوة المؤثر', filterA: 'قوة الفلتر', 'adj.b': 'السطوع', 'adj.c': 'التباين', 'adj.s': 'التشبع', 'adj.t': 'الحرارة', 'adj.sh': 'الحدة', 'adj.v': 'تظليل الأطراف', 'mask.x': 'القناع أفقي', 'mask.y': 'القناع رأسي', 'mask.w': 'عرض القناع', 'mask.h': 'ارتفاع القناع', 'mask.rot': 'دوران القناع', 'mask.feather': 'نعومة القناع', 'grade.lutA': 'قوة LUT' };
const inside = c => S.t >= c.start - 1e-3 && S.t <= c.start + (c.dur ?? cdur(c)) + 1e-3;
const NS = 'http://www.w3.org/2000/svg';

// شريط قيمة يفهم المفاتيح: الماسة تضيف أو تحذف مفتاحاً عند المؤشر
export function key(label, c, p, lo, hi, step, f = v => v) {
  const { h } = U, cur = () => get(at(c, S.t), p) ?? 0, out = h('output', {}), i = h('input', { type: 'range', min: lo, max: hi, step, 'aria-label': label, oninput: () => { put(c, p, +i.value, S.t); show(); U.live(); }, onchange: () => U.done() });
  const show = () => { const v = cur(); if (document.activeElement !== i || c.kf?.[p]) i.value = v; out.textContent = f(+(+v).toFixed(3)); const on = !!near(c, p, S.t); d.setAttribute('aria-pressed', on); d.classList.toggle('any', !!c.kf?.[p]); };
  const d = h('button', { cls: 'kf', type: 'button', title: 'مفتاح حركة', 'aria-label': 'مفتاح حركة: ' + label, onclick: e => { e.preventDefault(); if (!inside(c)) return U.toast('حط المؤشر داخل المقطع أول'); const k = near(c, p, S.t); if (k) dropKey(c, p, k); else { setKey(c, p, cur(), S.t); gp = p; } U.done(); } });
  i.value = cur(); show(); watch.push(show); return h('div', { cls: 'f kr' }, h('span', {}, label), out, d, i);
}
export function jumpKey(d) { const f = selected(); if (!f?.c.kf) return U.toast('ما فيه مفاتيح على هذا العنصر'); const l = times(f.c).map(t => kPlace(f.c, t)), t = d > 0 ? l.find(x => x > S.t + .01) : l.findLast(x => x < S.t - .01); if (t != null) U.seek(t); }

// ---------- محرر المنحنيات ----------
let gp = null, gi = 0;
export function graph(c) {
  const { h } = U, K = c.kf; if (!K) return [h('h3', {}, 'محرر المنحنيات'), h('p', { cls: 'hint' }, 'اضغط الماسة ◆ جنب أي خاصية تحت، حرّك المؤشر، وغيّر القيمة. مقص يحرّكها بينهم، وهنا يطلع لك المنحنى.')];
  const ps = Object.keys(K); if (!ps.includes(gp)) { gp = ps[0]; gi = 0; } const l = K[gp]; gi = clamp(gi, 0, max(0, l.length - 2));
  const W = 560, H = 260, P = 26, cv = h('canvas', { width: W, height: H, cls: 'graph', role: 'img', 'aria-label': 'منحنى ' + (NAMES[gp] || gp) }), g = cv.getContext('2d');
  const span = () => { const a = l[0].t, b = l.at(-1).t, pad = max(.15, (b - a) * .04), v = l.map(k => k.v), lo = min(...v), hi = max(...v), r = max(hi - lo, .02) * .3; return { a: a - pad, b: b + pad, lo: lo - r, hi: hi + r }; };
  let R = span(), D = null; const X = t => P + (t - R.a) / (R.b - R.a) * (W - 2 * P), Y = v => H - P - (v - R.lo) / (R.hi - R.lo) * (H - 2 * P), iX = x => R.a + (x - P) / (W - 2 * P) * (R.b - R.a), iY = y => R.lo + (H - P - y) / (H - 2 * P) * (R.hi - R.lo);
  const bz = k => k.e === 'hold' ? null : Array.isArray(k.e) ? k.e : (EASE[k.e] || EASE.io)[1], hs = i => { const a = l[i], b = l[i + 1], e = b && bz(a); return e ? [[X(a.t + (b.t - a.t) * e[0]), Y(a.v + (b.v - a.v) * e[1])], [X(a.t + (b.t - a.t) * e[2]), Y(a.v + (b.v - a.v) * e[3])]] : null; };
  const paint = () => {
    g.clearRect(0, 0, W, H); g.strokeStyle = '#ffffff14'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { const y = P + i * (H - 2 * P) / 4, x = P + i * (W - 2 * P) / 4; g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.moveTo(x, P); g.lineTo(x, H - P); g.stroke(); }
    for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], e = bz(a); g.strokeStyle = i === gi ? '#ff4b3a' : '#f4f0e9'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(a.t), Y(a.v)); if (!e) { g.lineTo(X(b.t), Y(a.v)); g.lineTo(X(b.t), Y(b.v)); } else for (let q = 1; q <= 40; q++) g.lineTo(X(a.t + (b.t - a.t) * q / 40), Y(a.v + (b.v - a.v) * bez(e, q / 40))); g.stroke(); }
    const q = hs(gi); if (q && l[gi].v !== l[gi + 1].v) { g.strokeStyle = g.fillStyle = '#ecc968'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(l[gi].t), Y(l[gi].v)); g.lineTo(...q[0]); g.moveTo(X(l[gi + 1].t), Y(l[gi + 1].v)); g.lineTo(...q[1]); g.stroke(); for (const p of q) { g.beginPath(); g.arc(...p, 7, 0, 7); g.fill(); } }
    for (const k of l) { g.save(); g.translate(X(k.t), Y(k.v)); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-7, -7, 14, 14); g.restore(); }
    const x = X(kTime(c, S.t)); if (x > P && x < W - P) { g.fillStyle = '#ffffff90'; g.fillRect(x, 0, 1.5, H); }
  };
  const pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width, (e.clientY - b.top) * H / b.height]; }, d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  cv.onpointerdown = e => { const p = pos(e); cv.setPointerCapture(e.pointerId); const q = hs(gi), r = 24; if (q) for (const j of [0, 1]) if (d2(q[j], p) < r) { D = { h: j }; return; } const i = l.findIndex(k => d2([X(k.t), Y(k.v)], p) < r); if (i >= 0) { D = { i }; gi = min(i, max(0, l.length - 2)); paint(); return; } const t = iX(p[0]), s = l.findLastIndex(k => k.t <= t); if (s >= 0 && s < l.length - 1) { gi = s; paint(); ez.sync(); } };
  cv.onpointermove = e => { if (!D) return; const p = pos(e); if (D.i != null) { const k = l[D.i]; k.v = +iY(p[1]).toFixed(4); if (D.i > 0 && D.i < l.length - 1) k.t = clamp(iX(p[0]), l[D.i - 1].t + .02, l[D.i + 1].t - .02); } else { const a = l[gi], b = l[gi + 1], z = [...bz(a)], dv = b.v - a.v; z[D.h * 2] = clamp((iX(p[0]) - a.t) / (b.t - a.t), 0, 1); if (abs(dv) > 1e-6) z[D.h * 2 + 1] = clamp((iY(p[1]) - a.v) / dv, -1.5, 2.5); a.e = z.map(v => +v.toFixed(3)); ez.sync(); } D.m = 1; paint(); U.live(); };
  cv.onpointerup = cv.onpointercancel = () => { if (D?.m) { D = null; R = span(); U.done(); } D = null; }; paint(); watch.push(paint);
  const ez = h('div', { cls: 'chips' }); ez.sync = () => ez.replaceChildren(...Object.entries(EASE).map(([k, [n]]) => h('button', { 'aria-pressed': String(l[gi]?.e === k), onclick: () => { if (l[gi]) l[gi].e = k; U.done(); } }, n))); ez.sync();
  return [h('h3', {}, 'محرر المنحنيات'), U.chips(Object.fromEntries(ps.map(p => [p, NAMES[p] || p])), () => gp, v => { gp = v; gi = 0; U.insp(); }), cv, l.length > 1 ? ez : h('p', { cls: 'hint' }, 'مفتاح واحد. حرّك المؤشر وغيّر القيمة عشان تبدأ الحركة.'),
    h('div', { cls: 'chips' }, h('button', { onclick: () => jumpKey(-1) }, 'المفتاح السابق'), h('button', { onclick: () => jumpKey(1) }, 'المفتاح التالي'), h('button', { onclick: () => { for (const k of [...l]) dropKey(c, gp, k); U.done(); } }, 'احذف حركة ' + (NAMES[gp] || gp)))];
}

// ---------- السرعة المتغيرة ----------
export function ramp(c) {
  const { h } = U, out = [U.chips(Object.fromEntries(Object.entries(RAMPS).map(([k, [n]]) => [k, n])), () => c.ramp ? Object.keys(RAMPS).find(k => JSON.stringify(rampOf(k)) === JSON.stringify(c.ramp)) || '' : 'none', v => { c.ramp = rampOf(v); U.done(); })]; if (!c.ramp) return [h('h3', {}, 'منحنى السرعة'), ...out];
  const W = 560, H = 190, P = 22, L = Math.log2, cv = h('canvas', { width: W, height: H, cls: 'graph', role: 'img', 'aria-label': 'منحنى السرعة' }), g = cv.getContext('2d'), X = p => P + p * (W - 2 * P), Y = v => H / 2 - L(v) / 3 * (H / 2 - P / 2), iV = y => 2 ** ((H / 2 - y) / (H / 2 - P / 2) * 3); let D = null;
  const paint = () => { g.clearRect(0, 0, W, H); g.font = '16px "Readex Pro"'; for (const v of [.25, 1, 4]) { g.fillStyle = '#ffffff20'; g.fillRect(P, Y(v), W - 2 * P, 1); g.fillStyle = '#aca7a1'; g.fillText(v + '×', P + 4, Y(v) - 5); } g.strokeStyle = '#ff4b3a'; g.lineWidth = 3; g.beginPath(); const r = c.ramp; for (let q = 0; q <= 200; q++) g.lineTo(X(q / 200), Y(speedAt(r, q / 200))); g.stroke(); g.fillStyle = '#fff'; for (const k of r) if (k.p >= 0 && k.p <= 1) { g.beginPath(); g.arc(X(k.p), Y(k.v), 8, 0, 7); g.fill(); } if (inside(c)) { g.fillStyle = '#ffffff90'; g.fillRect(X((kTime(c, S.t) - c.in) / (c.out - c.in)), 0, 1.5, H); } sp.textContent = `${rate(c, clamp(S.t - c.start, 0, cdur(c))).toFixed(2)}× عند المؤشر · الطول ${cdur(c).toFixed(2)} ث`; };
  const pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width, (e.clientY - b.top) * H / b.height]; }, sp = h('p', { cls: 'hint' });
  cv.onpointerdown = e => { const p = pos(e); cv.setPointerCapture(e.pointerId); if (c.ramp[0].p < 0 || c.ramp.at(-1).p > 1) c.ramp = sliceRamp(c.ramp, 0, 1); let i = c.ramp.findIndex(k => Math.hypot(X(k.p) - p[0], Y(k.v) - p[1]) < 24); if (i < 0) { const q = clamp((p[0] - P) / (W - 2 * P), .02, .98); i = c.ramp.findIndex(k => k.p > q); c.ramp.splice(i, 0, { p: q, v: clamp(iV(p[1]), .125, 8) }); } D = i; paint(); };
  cv.onpointermove = e => { if (D == null) return; const p = pos(e), r = c.ramp, k = r[D]; k.v = +clamp(iV(p[1]), .125, 8).toFixed(3); if (D && D < r.length - 1) k.p = +clamp((p[0] - P) / (W - 2 * P), r[D - 1].p + .02, r[D + 1].p - .02).toFixed(3); paint(); };
  cv.onpointerup = cv.onpointercancel = () => { if (D != null) { D = null; U.done(); } }; cv.ondblclick = e => { const p = pos(e), i = c.ramp.findIndex(k => Math.hypot(X(k.p) - p[0], Y(k.v) - p[1]) < 24); if (i > 0 && i < c.ramp.length - 1) { c.ramp.splice(i, 1); U.done(); } }; paint(); watch.push(paint);
  return [h('h3', {}, 'منحنى السرعة'), ...out, cv, sp, h('p', { cls: 'hint' }, 'اسحب النقاط. اضغط على الفراغ تضيف نقطة، ومرتين على النقطة تحذفها.')];
}

// ---------- الدمج والقناع ----------
export const blur = c => [U.toggle('ضبابية الحركة', () => !!c.mblur, v => { c.mblur = v ? .6 : 0; U.done(); }), c.mblur ? U.range('قوة الضبابية', c, 'mblur', .1, 2, .05, pct) : null];
export function mix(c, over) {
  const { h } = U, m = c.mask, sel = Object.fromEntries(Object.entries(MASK)); const out = [];
  if (over && !c.adjust) out.push(U.select('وضع الدمج', BLEND, c.blend || 'normal', v => { c.blend = v === 'normal' ? undefined : v; U.done(); }));
  out.push(h('h3', {}, 'القناع'), U.chips(sel, () => m?.type || 'none', v => { if (v === 'none') { delete c.mask; for (const k in c.kf || {}) if (k.startsWith('mask.')) delete c.kf[k]; if (c.kf && !Object.keys(c.kf).length) delete c.kf; } else c.mask = { x: 0, y: 0, w: .6, h: .6, rot: 0, feather: .05, round: .1, inv: false, ...m, type: v }; U.done(); }));
  if (m) out.push(key('المكان الأفقي', c, 'mask.x', -.7, .7, .002, pct), key('المكان الرأسي', c, 'mask.y', -.7, .7, .002, pct), m.type !== 'line' ? [m.type !== 'band' && key('العرض', c, 'mask.w', .02, 3, .01, pct), key('الارتفاع', c, 'mask.h', .02, 3, .01, pct)] : null, key('الدوران', c, 'mask.rot', -180, 180, 1, deg), key('نعومة الحافة', c, 'mask.feather', 0, 1, .005, pct), m.type === 'rect' ? U.range('استدارة الزوايا', m, 'round', 0, 1, .01, pct) : null, U.toggle('اعكس القناع', () => m.inv, v => { m.inv = v; U.done(); }));
  return out;
}
let adjA = null; export async function addAdjust() { // طبقة ضبط: لون ومؤثر على كل اللي تحتها
  adjA = [...S.assets.values()].find(a => a.name === 'طبقة ضبط') || null; if (!adjA) { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 18; const b = await new Promise(r => cv.toBlob(r)); adjA = await importFile(new File([b], 'طبقة ضبط.png', { type: 'image/png' }), { gen: true, name: 'طبقة ضبط' }); saveAsset(adjA); }
  const c = newClip(adjA, { adjust: true, start: S.t, out: clamp(S.dur - S.t, 1, 6) }); S.p.overlays.push(c); commit(); U.pickClip(c.id); return c;
}

// ---------- التلوين ----------
let cvq = 'm', scK = 'par';
function wheel(name, g, k) {
  const { h } = U, N = 132, cv = h('canvas', { width: N, height: N, cls: 'wheel', role: 'img', 'aria-label': name }), x = cv.getContext('2d'), A = [90, 210, 330].map(a => a * Math.PI / 180), R = N / 2 - 6;
  const paint = () => { const im = x.createConicGradient(0, N / 2, N / 2); [['#e0483d', 90], ['#d8c13c', 30], ['#46b44e', 330], ['#3fb6c4', 270], ['#4664d6', 210], ['#c04bc0', 150], ['#e0483d', 90]].forEach(([c, a]) => im.addColorStop(((-a % 360) + 360) % 360 / 360, c)); x.clearRect(0, 0, N, N); x.fillStyle = im; x.beginPath(); x.arc(N / 2, N / 2, R + 4, 0, 7); x.fill(); const q = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, R); q.addColorStop(0, '#29282d'); q.addColorStop(.82, '#29282dee'); q.addColorStop(1, '#29282d20'); x.fillStyle = q; x.fill();
    const v = [g[k + 'r'], g[k + 'g'], g[k + 'b']]; let px = 0, py = 0; v.forEach((s, i) => { px += s * Math.cos(A[i]) * 2 / 3; py += s * Math.sin(A[i]) * 2 / 3; }); x.fillStyle = '#fff'; x.beginPath(); x.arc(N / 2 + px * 2 * R, N / 2 - py * 2 * R, 6, 0, 7); x.fill(); };
  const mv = e => { const b = cv.getBoundingClientRect(); let px = ((e.clientX - b.left) / b.width - .5) * N / R / 2, py = -((e.clientY - b.top) / b.height - .5) * N / R / 2; const l = Math.hypot(px, py); if (l > .5) { px *= .5 / l; py *= .5 / l; } ['r', 'g', 'b'].forEach((j, i) => { g[k + j] = +(px * Math.cos(A[i]) + py * Math.sin(A[i])).toFixed(4); }); paint(); U.live(); }; let dn = 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); dn = 1; mv(e); }; cv.onpointermove = e => dn && mv(e); cv.onpointerup = () => { dn = 0; U.done(); }; cv.ondblclick = () => { for (const j of 'rgbm') g[k + j] = 0; U.done(); }; paint();
  const i = h('input', { type: 'range', min: -.5, max: .5, step: .005, 'aria-label': 'إضاءة ' + name, oninput: () => { g[k + 'm'] = +i.value; U.live(); }, onchange: () => U.done() }); i.value = g[k + 'm']; return h('div', { cls: 'wh' }, h('b', {}, name), cv, i);
}
function curve(g) {
  const { h } = U, N = 300, cv = h('canvas', { width: N, height: N, cls: 'graph sq', role: 'img', 'aria-label': 'منحنى اللون' }), x = cv.getContext('2d'), C = { m: '#f4f0e9', r: '#ff6b5e', g: '#63cf6d', b: '#6f9dff' }; let D = null; const P = () => (g.curve ||= {})[cvq] ||= [[0, 0], [1, 1]];
  const paint = () => { x.clearRect(0, 0, N, N); x.fillStyle = '#ffffff14'; for (let i = 1; i < 4; i++) { x.fillRect(N * i / 4, 0, 1, N); x.fillRect(0, N * i / 4, N, 1); } for (const q of ['r', 'g', 'b', 'm']) { const l = g.curve?.[q]; if (!l && q !== cvq) continue; const f = l ? spline(l) : v => v; x.strokeStyle = C[q]; x.globalAlpha = q === cvq ? 1 : .4; x.lineWidth = q === cvq ? 3 : 1.5; x.beginPath(); for (let i = 0; i <= N; i += 3) x.lineTo(i, N - clamp(f(i / N), 0, 1) * N); x.stroke(); x.globalAlpha = 1; } x.fillStyle = '#fff'; for (const p of g.curve?.[cvq] || [[0, 0], [1, 1]]) { x.beginPath(); x.arc(p[0] * N, N - p[1] * N, 6, 0, 7); x.fill(); } };
  const pos = e => { const b = cv.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width, 0, 1), clamp(1 - (e.clientY - b.top) / b.height, 0, 1)]; };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); const p = pos(e), l = P(); let i = l.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .07); if (i < 0) { i = l.findIndex(q => q[0] > p[0]); if (i < 1) return; l.splice(i, 0, p); } D = i; paint(); U.live(); };
  cv.onpointermove = e => { if (D == null) return; const l = P(), p = pos(e); l[D] = [D === 0 ? 0 : D === l.length - 1 ? 1 : clamp(p[0], l[D - 1][0] + .02, l[D + 1][0] - .02), p[1]].map(v => +v.toFixed(3)); paint(); U.live(); };
  cv.onpointerup = cv.onpointercancel = () => { if (D != null) { D = null; U.done(); } }; cv.ondblclick = e => { const p = pos(e), l = P(), i = l.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .07); if (i > 0 && i < l.length - 1) { l.splice(i, 1); U.done(); } }; paint();
  return [U.chips({ m: 'الكل', r: 'أحمر', g: 'أخضر', b: 'أزرق' }, () => cvq, v => { cvq = v; paint(); }), cv];
}
export function colour(c) {
  const { h } = U, on = !!c.grade, g = c.grade; const sc = h('canvas', { width: 480, height: 200, cls: 'graph scp', role: 'img', 'aria-label': 'جهاز قياس الألوان' }); let last = 0; const f = () => { const n = performance.now(); if (n - last < 90 || !sc.isConnected) return; last = n; scope(sc, U.view(), scK); }; watch.push(f); setTimeout(f, 60);
  const out = [h('h3', {}, 'تلوين احترافي'), U.chips({ par: 'موجة RGB', vec: 'دائرة الألوان', hist: 'التوزيع' }, () => scK, v => { scK = v; last = 0; f(); }), sc]; if (!on) { out.push(h('button', { cls: 'wide', onclick: () => { c.grade = GRADE(); U.done(); } }, 'افتح العجلات والمنحنيات وLUT')); return out; }
  const l = h('div', { cls: 'chips' }), fi = h('input', { type: 'file', accept: '.cube', hidden: true, onchange: async () => { const x = fi.files[0]; if (x) try { const r = await addLut(x); g.lut = r.id; U.done(); U.toast('طبّقت ' + r.name); } catch (e) { U.toast(e.message, 5000); } } });
  listLuts().then(a => l.replaceChildren(h('button', { 'aria-pressed': String(!g.lut), onclick: () => { g.lut = null; U.done(); } }, 'بدون LUT'), ...a.map(x => h('button', { 'aria-pressed': String(g.lut === x.id), onclick: () => { g.lut = x.id; U.done(); } }, x.name)), h('button', { onclick: () => fi.click() }, 'أضف ملف ‎.cube')));
  out.push(h('div', { cls: 'whs' }, wheel('الظلال', g, 'l'), wheel('الوسط', g, 'g'), wheel('الإضاءة', g, 'h')), ...curve(g), l, fi, g.lut ? key('قوة LUT', c, 'grade.lutA', 0, 1, .01, pct) : null, h('button', { cls: 'wide', onclick: () => { delete c.grade; U.done(); } }, 'إلغاء التلوين')); return out;
}
// ---------- الصوت ----------
export function sound(c) { const e = c.eq || [0, 0, 0], { h } = U; return [key('يمين / يسار', c, 'pan', -1, 1, .02, v => abs(v) < .01 ? 'وسط' : (v > 0 ? 'يمين ' : 'يسار ') + round(abs(v) * 100)), h('h3', {}, 'معادل الصوت'), ...['الغليظ', 'الوسط', 'الحاد'].map((n, i) => { const o = { v: e[i] }; return U.range(n, o, 'v', -18, 18, .5, v => { if (v !== e[i]) { e[i] = v; c.eq = e; } return (v > 0 ? '+' : '') + v + ' dB'; }); })]; }
// مقياس الصوت الحي
export function meter(ctx, cv) { const an = [ctx.createAnalyser(), ctx.createAnalyser()], sp = ctx.createChannelSplitter(2), inp = ctx.createGain(); inp.channelCount = 2; inp.channelCountMode = 'explicit'; inp.connect(sp); inp.connect(ctx.destination); an.forEach((a, i) => { a.fftSize = 1024; sp.connect(a, i); }); const b = new Float32Array(1024), pk = [0, 0], g = cv.getContext('2d'); return { inp, draw: on => { const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H); an.forEach((a, i) => { a.getFloatTimeDomainData(b); let m = 0; if (on) for (const v of b) m = max(m, abs(v)); pk[i] = max(m, pk[i] * .93); const db = clamp(1 + 20 * Math.log10(pk[i] + 1e-5) / 48, 0, 1), y = i * (H / 2) + 1; g.fillStyle = '#ffffff1c'; g.fillRect(0, y, W, H / 2 - 2); g.fillStyle = db > .97 ? '#ff4b3a' : db > .8 ? '#ecc968' : '#78bfae'; g.fillRect(0, y, W * db, H / 2 - 2); }); } }; }

// ---------- النسخ واللصق والتحديد المتعدد ----------
let clip = null; const LOOK = ['scale', 'x', 'y', 'rot', 'rx', 'ry', 'flip', 'opacity', 'round', 'adj', 'filter', 'filterA', 'fx', 'fxA', 'motion', 'grade', 'mask', 'blend', 'mblur', 'chroma', 'fit', 'eq', 'pan', 'enh'];
export function copy() { const l = U.many(); if (!l.length) return; const t = min(...l.map(f => f.c.start)); clip = l.map(f => ({ k: f.k, d: f.c.start - t, c: structuredClone(f.c) })); U.toast(l.length > 1 ? `نسخت ${l.length} عناصر` : 'نسخت العنصر'); }
export function paste() { if (!clip) return U.toast('انسخ عنصر أول'); let id; const at0 = S.t; let i = S.p.main.findIndex(c => at0 < c.start + cdur(c) / 2); if (i < 0) i = S.p.main.length; for (const { k, d, c } of clip) { if (c.asset && !S.assets.has(c.asset)) continue; const n = structuredClone(c); id = n.id = uid(); if (k === 'main') S.p.main.splice(i++, 0, n); else { n.start = at0 + d; S.p[k].push(n); } } S.sel = id; commit(); }
export function pasteLook() { if (!clip) return U.toast('انسخ عنصر أول'); const s = clip[0].c, l = U.many().filter(f => f.c.adj && s.adj); if (!l.length) return U.toast('اختر المقطع اللي تبغى تلصق عليه'); for (const { c } of l) { for (const k of LOOK) if (s[k] === undefined) delete c[k]; else c[k] = structuredClone(s[k]); if (s.kf) { const o = {}; for (const p in s.kf) { if (p === 'vol') continue; o[p] = s.kf[p].map(q => ({ ...structuredClone(q), t: q.t - s.in + c.in })); } c.kf = { ...o, ...(c.kf?.vol ? { vol: c.kf.vol } : {}) }; } else if (c.kf) { const v = c.kf.vol; if (v) c.kf = { vol: v }; else delete c.kf; } } commit(); U.toast('لصقت الشكل والحركة'); }
