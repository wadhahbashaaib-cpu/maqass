// قلب الورشة: بيانات المشروع، التراجع، الحفظ التلقائي، الإطارات المفتاحية
export const $ = (s, r = document) => r.querySelector(s), id = () => Math.random().toString(36).slice(2, 10), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const S = { P: null, t: 0, playing: false, sel: null, A: new Map(), dirty: true, D: { on: false, tool: 'pen', color: '#1c1b22', size: 14, smooth: .5, onion: true, ghosts: 2, fresh: true } };
export const PHONE = matchMedia('(max-width:820px)');
const L = {}; export const on = (k, f) => (L[k] ||= []).push(f), emit = k => { S.dirty = true; L[k]?.forEach(f => f()); };
export const newP = (w = 1080, h = 1920) => ({ v: 1, w, h, fps: 24, bg: '#ffffff', tracks: [] });

// ---------- المقاطع ----------
export const all = () => S.P.tracks.flatMap(t => t.clips), find = i => all().find(c => c.id === i), sel = () => S.sel && find(S.sel), trackOf = c => S.P.tracks.find(t => t.clips.includes(c));
export const dur = () => Math.max(1, ...all().map(c => c.start + c.dur)), active = (c, t = S.t) => t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6;
export const make = (type, o = {}) => ({ id: id(), type, name: '', start: 0, dur: 3, p: { x: 0, y: 0, s: 1, r: 0, o: 1 }, keys: {}, e: 'io', ...o });
export function place(c, at) { // يحط المقطع في طبقة فاضية، وإذا ما فيه يفتح طبقة جديدة فوق
  const free = t => t.clips.every(q => q === c || c.start >= q.start + q.dur - 1e-4 || c.start + c.dur <= q.start + 1e-4), P = S.P, had = trackOf(c); if (had) had.clips.splice(had.clips.indexOf(c), 1);
  const t = at != null && P.tracks[at]; if (t && free(t)) t.clips.push(c); else P.tracks.splice(clamp(at ?? 0, 0, P.tracks.length), 0, { id: id(), clips: [c] }); P.tracks = P.tracks.filter(t => t.clips.length);
}

// ---------- الإطارات المفتاحية ومنحنيات الحركة ----------
export const EASE = { lin: ['ثابتة', t => t], in: ['تبدأ بهدوء', t => t ** 3], out: ['توقف بهدوء', t => 1 - (1 - t) ** 3], io: ['ناعمة', t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2], back: ['ترتد', t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2], bounce: ['تنطّ', t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; }], hold: ['قفز', t => t < 1 ? 0 : 1] };
export const BZ = [.6, 0, .2, 1], bez = (b, x) => { const [p, q, r, s] = b, f = (a, c, u) => 3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * c + u * u * u; let lo = 0, hi = 1, u = x; for (let i = 0; i < 22; i++) { u = (lo + hi) / 2; if (f(p, r, u) < x) lo = u; else hi = u; } return f(q, s, u); }; // منحنى تسحبه بيدك
export function val(c, k, t = S.t) { const K = c.keys[k]; if (!K?.length) return c.p[k] ?? 0; let u = t - c.start; if (u <= K[0].t) return K[0].v; const L = K.at(-1).t - K[0].t; if (c.loop && L > .01 && u > K.at(-1).t) { const n = (u - K[0].t) / L, f = n % 1; u = K[0].t + (c.loop === 'pp' && Math.floor(n) % 2 ? 1 - f : f) * L; } for (let i = 0; i < K.length - 1; i++) { const a = K[i], b = K[i + 1]; if (u < b.t) { const x = (u - a.t) / (b.t - a.t); return a.v + (b.v - a.v) * (a.e === 'cu' ? bez(a.b || BZ, x) : (EASE[a.e] || EASE.io)[1](x)); } } return K.at(-1).v; }
const near = () => .5 / S.P.fps; export const keyAt = (c, k, t = S.t) => c.keys[k]?.find(q => Math.abs(q.t - (t - c.start)) < near());
export function putKey(c, k, v, t = S.t, e = c.e) { const K = c.keys[k] ||= [], q = keyAt(c, k, t); if (q) q.v = v; else { K.push({ t: Math.max(0, t - c.start), v, e }); K.sort((a, b) => a.t - b.t); } }
export const setP = (c, k, v) => c.keys[k]?.length ? putKey(c, k, v) : c.p[k] = v;
export function toggleKey(c, k) { const q = keyAt(c, k); if (q) { c.p[k] = q.v; c.keys[k].splice(c.keys[k].indexOf(q), 1); if (!c.keys[k].length) delete c.keys[k]; } else putKey(c, k, val(c, k)); }
export const keyTimes = c => [...new Set(Object.values(c.keys).flat().map(q => +q.t.toFixed(3)))].sort((a, b) => a - b);

// ---------- القص والتقسيم ----------
export function split(c, t = S.t) {
  const d = t - c.start; if (d < .05 || d > c.dur - .05) return null; const r = cp(c); r.id = id(); r.start = t; r.dur = c.dur - d; r.in = (c.in || 0) + d * (c.speed || 1);
  for (const k in r.keys) for (const q of r.keys[k]) q.t -= d; // النقاط تبقى مكانها بالثانية، فالحركة ما تتغير بعد القص
  if (c.cells) { const i = Math.round(d * c.ff), h = [...c.cells].reverse().find(q => q.i <= i); r.cells = [...(h ? [{ id: id(), i: 0, ops: h.ops.slice() }] : []), ...c.cells.filter(q => q.i > i).map(q => ({ id: id(), i: q.i - i, ops: q.ops.slice() }))]; c.cells = c.cells.filter(q => q.i < i); }
  c.dur = d; trackOf(c).clips.push(r); return r;
}

// ---------- التراجع: يحفظ الشكل، والخطوط المرسومة مشتركة فما تثقل الذاكرة ----------
export const cp = o => Array.isArray(o) ? o.map(cp) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'ops' ? v.slice() : cp(v)])) : o;
let H = [], hi = -1; export const can = () => [hi > 0, hi < H.length - 1];
export function commit(ev = 'change') { H = H.slice(Math.max(0, hi - 80), hi + 1); H.push(cp(S.P)); hi = H.length - 1; save(); emit(ev); if (ev !== 'change') emit('hist'); }
export function undo(n = -1) { if (!H[hi + n]) return; S.P = cp(H[hi += n]); if (!sel()) S.sel = null; save(); emit('change'); emit('sel'); }
export const fresh = P => { S.P = P; H = [cp(P)]; hi = 0; S.t = 0; S.sel = null; save(); emit('change'); emit('sel'); };

// ---------- الحفظ في الجهاز ----------
const db = new Promise((ok, no) => { const r = indexedDB.open('maqass-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('p'); r.result.createObjectStore('a'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (s, m, f) => { const q = f((await db).transaction(s, m).objectStore(s)); return new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); };
let tm; export function save() { if (S.guest) return; clearTimeout(tm); tm = setTimeout(() => tx('p', 'readwrite', s => s.put(S.P, 'now')).catch(() => emit('nosave')), 700); }
export const flush = () => { clearTimeout(tm); return S.guest ? 0 : tx('p', 'readwrite', s => s.put(S.P, 'now')).catch(() => { }); };
export const keep = a => { if (S.guest) return; const { url, ...o } = a; return tx('a', 'readwrite', s => s.put(o, a.id)).catch(() => emit('nosave')); };
export async function load() { const P = await tx('p', 'readonly', s => s.get('now')).catch(() => null); if (!P) return null; for (const a of await tx('a', 'readonly', s => s.getAll())) if (P.tracks.some(t => t.clips.some(c => c.asset === a.id || c.g?.lut === a.id))) S.A.set(a.id, { ...a, url: URL.createObjectURL(a.blob) }); return P; }
addEventListener('pagehide', () => S.P && !S.guest && tx('p', 'readwrite', s => s.put(S.P, 'now')).catch(() => { }));
