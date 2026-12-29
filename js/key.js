// مفاتيح الحركة والسرعة المتغيرة: الأساس اللي تمشي عليه المعاينة والتصدير والصوت بنفس الحساب
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// ---------- السرعة المتغيرة ----------
// c.ramp = نقاط {p: مكانها في المقطع 0..1، v: مضاعف السرعة}. نحسب جدول زمن مرة وحدة ونقرأ منه بالاتجاهين
const N = 256, RC = new Map();
export const speedAt = (r, p) => { if (p <= r[0].p) return r[0].v; for (let i = 1; i < r.length; i++) if (p <= r[i].p) { const a = r[i - 1], b = r[i], q = (p - a.p) / Math.max(1e-6, b.p - a.p), k = q * q * (3 - 2 * q); return a.v + (b.v - a.v) * k; } return r.at(-1).v; };
function table(r) {
  const k = JSON.stringify(r); let t = RC.get(k); if (t) return t; t = new Float64Array(N + 1); for (let i = 0; i < N; i++) t[i + 1] = t[i] + 1 / clamp(speedAt(r, (i + .5) / N), .05, 20) / N;
  if (RC.size > 60) RC.delete(RC.keys().next().value); RC.set(k, t); return t;
}
export const RAMPS = { none: ['ثابتة', null], montage: ['مونتاج', [[0, 3], [.35, .5], [.65, .5], [1, 3]]], hero: ['لحظة البطل', [[0, 1.6], [.3, 1.6], [.45, .25], [.7, .25], [.85, 1.6], [1, 1.6]]], bullet: ['طلقة', [[0, 4], [.42, 4], [.5, .2], [.58, 4], [1, 4]]], jump: ['قفزات', [[0, 1], [.22, 1], [.28, 4], [.4, 4], [.46, 1], [.7, 1], [.76, 4], [.88, 4], [.94, 1], [1, 1]]], inn: ['انطلاق', [[0, .4], [.5, 1], [1, 3.5]]], out: ['هبوط', [[0, 3.5], [.5, 1], [1, .4]]] };
export const rampOf = k => RAMPS[k]?.[1]?.map(([p, v]) => ({ p, v })) || null;
export const rampLen = c => c.ramp?.length > 1 ? table(c.ramp)[N] : 1;
// من زمن الخط الزمني (من بداية المقطع) إلى زمن الملف، والعكس
export function toSrc(c, lt) {
  if (!(c.ramp?.length > 1)) return c.in + lt * c.speed; const t = table(c.ramp), L = c.out - c.in, x = lt * c.speed / L; if (x <= 0) return c.in + x * L; if (x >= t[N]) return c.out + (x - t[N]) * L;
  let a = 0, b = N; while (b - a > 1) { const m = a + b >> 1; t[m] <= x ? a = m : b = m; } return c.in + (a + (x - t[a]) / (t[b] - t[a])) / N * L;
}
export function toLocal(c, s) { if (!(c.ramp?.length > 1)) return (s - c.in) / c.speed; const t = table(c.ramp), L = c.out - c.in, q = (s - c.in) / L * N; if (q <= 0) return (s - c.in) / c.speed; if (q >= N) return (t[N] * L + s - c.out) / c.speed; const i = q | 0; return (t[i] + (t[i + 1] - t[i]) * (q - i)) * L / c.speed; }
export const rate = (c, lt) => c.ramp?.length > 1 ? c.speed * speedAt(c.ramp, clamp((toSrc(c, lt) - c.in) / (c.out - c.in), 0, 1)) : c.speed;
export function sliceRamp(r, a, b) { if (!r) return r; const o = [{ p: 0, v: speedAt(r, a) }, ...r.filter(k => k.p > a + .005 && k.p < b - .005).map(k => ({ p: (k.p - a) / (b - a), v: k.v })), { p: 1, v: speedAt(r, b) }]; return o; }

// ---------- مفاتيح الحركة ----------
// c.kf = { scale: [{t, v, e}] }. زمن المفتاح من زمن الملف نفسه، فالقص والتقسيم ما يخربونه
export const EASE = { lin: ['خطي', [0, 0, 1, 1]], io: ['ناعم', [.42, 0, .58, 1]], in: ['يتسارع', [.55, 0, 1, .45]], out: ['يهدأ', [0, .55, .45, 1]], back: ['يرتد', [.34, 1.56, .64, 1]], snap: ['خاطف', [.85, 0, .15, 1]], hold: ['ثابت ثم يقفز', null] };
export function bez([x1, y1, x2, y2], x) { if (x <= 0) return 0; if (x >= 1) return 1; let a = 0, b = 1, u = x; const f = (p, q, u) => 3 * p * u * (1 - u) ** 2 + 3 * q * u * u * (1 - u) + u ** 3; for (let i = 0; i < 24; i++) { const e = f(x1, x2, u) - x; if (Math.abs(e) < 1e-5) break; e > 0 ? b = u : a = u; u = (a + b) / 2; } return f(y1, y2, u); }
export function val(l, t) {
  if (t <= l[0].t) return l[0].v; const z = l.at(-1); if (t >= z.t) return z.v; let i = 1; while (l[i].t < t) i++; const a = l[i - 1], b = l[i]; if (a.e === 'hold') return a.v;
  return a.v + (b.v - a.v) * bez(Array.isArray(a.e) ? a.e : (EASE[a.e] || EASE.io)[1], (t - a.t) / (b.t - a.t));
}
export const kTime = (c, t) => c.dur != null ? t - c.start : toSrc(c, t - c.start); // زمن المفتاح عند المؤشر
export const kPlace = (c, k) => c.dur != null ? c.start + k : c.start + toLocal(c, k); // والعكس، لرسمه على الخط الزمني
export function at(c, t) { // نسخة من العنصر بقيمه عند هذي اللحظة
  const K = c.kf; if (!K) return c; const o = { ...c }, x = kTime(c, t); let n = 0;
  for (const p in K) { const l = K[p]; if (!l?.length) continue; n++; const d = p.indexOf('.'); if (d < 0) o[p] = val(l, x); else { const g = p.slice(0, d); if (!o[g]) continue; if (o[g] === c[g]) o[g] = { ...c[g] }; o[g][p.slice(d + 1)] = val(l, x); } } return n ? o : c;
}
export const get = (c, p) => p.split('.').reduce((o, k) => o?.[k], c);
const EPS = .034;
export const near = (c, p, t) => c.kf?.[p]?.find(k => Math.abs(k.t - kTime(c, t)) < EPS * (c.speed || 1));
export function setKey(c, p, v, t, e = 'io') { const l = (c.kf ||= {})[p] ||= [], x = kTime(c, t), k = near(c, p, t); if (k) k.v = v; else { const i = l.findIndex(k => k.t > x); l.splice(i < 0 ? l.length : i, 0, { t: +x.toFixed(4), v, e: l[(i < 0 ? l.length : i) - 1]?.e || e }); } }
export function dropKey(c, p, k) { const l = c.kf?.[p]; if (!l) return; l.splice(l.indexOf(k), 1); if (!l.length) { delete c.kf[p]; const last = k.v, d = p.split('.'); if (d.length > 1) { if (c[d[0]]) c[d[0]][d[1]] = last; } else c[p] = last; if (!Object.keys(c.kf).length) delete c.kf; } }
export function put(c, p, v, t) { if (c.kf?.[p]?.length) setKey(c, p, v, t); else { const d = p.split('.'); if (d.length > 1) c[d[0]][d[1]] = v; else c[p] = v; } } // إذا الخاصية متحركة نحط مفتاح، وإلا نغيّرها كلها
export const shiftKeys = (c, d) => { for (const p in c.kf || {}) for (const k of c.kf[p]) k.t += d; };
export const times = c => [...new Set(Object.values(c.kf || {}).flat().map(k => k.t))].sort((a, b) => a - b);
// تغيير بداية ونهاية المقطع مع الحفاظ على شكل منحنى السرعة
export function trim(c, a, b) { if (c.ramp) { const L = c.out - c.in; const p0 = (a - c.in) / L, w = (b - a) / L; c.ramp = c.ramp.map(k => ({ p: (k.p - p0) / w, v: k.v })); /* النقاط اللي برا المقطع تبقى عشان المنحنى يظل نفسه بالضبط */ } c.in = a; c.out = b; }
