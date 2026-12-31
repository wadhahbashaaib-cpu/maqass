// الرسم باليد إطار بإطار: كل رسمة قائمة ضربات، وتنحفظ صورتها جاهزة حتى ما يعلّق
import { S, id, clamp, PHONE } from './core.js';
const cache = new Map(), MAX = PHONE.matches ? 10 : 30; let tmp;
const board = () => { const c = document.createElement('canvas'); c.width = S.P.w; c.height = S.P.h; return c; };
export const idx = (c, t = S.t) => Math.floor((t - c.start) * c.ff + 1e-4), held = (c, t = S.t) => { const i = idx(c, t); let b = null; for (const q of c.cells) if (q.i <= i && (!b || q.i > b.i)) b = q; return b; }, exact = (c, t = S.t) => c.cells.find(q => q.i === idx(c, t));
export const shown = c => S.D.on && !S.playing && S.sel === c.id && S.D.fresh ? exact(c) : held(c);

// ضربة بعرض متغير: منحنى بين منتصفات النقاط
export function seg(g, p, i) { const a = 3 * i, x1 = p[a - 3], y1 = p[a - 2], x2 = p[a], y2 = p[a + 1], mx = (x1 + x2) / 2, my = (y1 + y2) / 2; g.lineWidth = Math.max(.6, (p[a - 1] + p[a + 2]) / 2); g.beginPath(); if (i < 2) g.moveTo(x1, y1); else g.moveTo((p[a - 6] + x1) / 2, (p[a - 5] + y1) / 2); g.quadraticCurveTo(x1, y1, mx, my); g.stroke(); }
export const pen = (g, o) => { g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = o.k === 'e' ? '#000' : o.c; g.globalCompositeOperation = o.k === 'e' ? 'destination-out' : 'source-over'; };
export const dot = (g, p) => { g.beginPath(); g.arc(p[0], p[1], Math.max(.4, p[2] / 2), 0, 7); g.fill(); };
function line(g, o) { pen(g, o); const p = o.p, n = p.length / 3; if (n < 2) return dot(g, p); for (let i = 1; i < n; i++) seg(g, p, i); const a = p.length - 3; g.lineWidth = Math.max(.6, p[a + 2]); g.beginPath(); g.moveTo((p[a - 3] + p[a]) / 2, (p[a - 2] + p[a + 1]) / 2); g.lineTo(p[a], p[a + 1]); g.stroke(); }
function op(g, o) {
  if (o.k === 'f') return flood(g, o); g.save();
  if (o.a < 1) { tmp ||= board(); if (tmp.width !== S.P.w || tmp.height !== S.P.h) tmp = board(); const q = tmp.getContext('2d'); q.clearRect(0, 0, tmp.width, tmp.height); q.save(); line(q, o); q.restore(); g.globalAlpha = o.a; g.drawImage(tmp, 0, 0); } else line(g, o); g.restore();
}
export function picture(cell) { // صورة الرسمة، وما يعيد إلا الضربات الجديدة
  let e = cache.get(cell.id); const O = cell.ops, same = e && e.c.width === S.P.w && e.c.height === S.P.h && !e.bad && e.n <= O.length && (!e.n || O[e.n - 1] === e.last);
  if (!same) { e = { c: e?.c.width === S.P.w && e.c.height === S.P.h ? e.c : board(), n: 0 }; e.g = e.c.getContext('2d', { willReadFrequently: false }); e.g.clearRect(0, 0, S.P.w, S.P.h); }
  for (; e.n < O.length; e.n++) op(e.g, O[e.n]); e.last = O.at(-1); cache.delete(cell.id); cache.set(cell.id, e); if (cache.size > MAX) cache.delete(cache.keys().next().value); return e.c;
}
export const raw = cell => { picture(cell); return cache.get(cell.id); }, spoil = cell => { const e = cache.get(cell.id); if (e) e.bad = true; }, wipe = () => { cache.clear(); tmp = null; };

// سطل التعبئة: يعبي المساحة المقفولة ويدخل شوي تحت الخط حتى ما يبقى فراغ أبيض
function flood(g, o) {
  const W = S.P.w, H = S.P.h, x0 = Math.round(o.x), y0 = Math.round(o.y); if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return; const im = g.getImageData(0, 0, W, H), d = im.data, i0 = (y0 * W + x0) * 4, T = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], empty = T[3] < 110;
  const ok = i => { const j = i * 4; return empty ? d[j + 3] < 110 : d[j + 3] >= 110 && Math.abs(d[j] - T[0]) + Math.abs(d[j + 1] - T[1]) + Math.abs(d[j + 2] - T[2]) < 60; };
  const M = new Uint8Array(W * H), st = [y0 * W + x0]; while (st.length) { let i = st.pop(); if (M[i]) continue; const y = i / W | 0, r0 = y * W; while (i > r0 && !M[i - 1] && ok(i - 1)) i--; let u = 0, v = 0; for (; i < r0 + W && !M[i] && ok(i); i++) { M[i] = 1; if (y > 0) { const a = !M[i - W] && ok(i - W); if (a && !u) st.push(i - W); u = a; } if (y < H - 1) { const a = !M[i + W] && ok(i + W); if (a && !v) st.push(i + W); v = a; } } }
  let E = M; for (let k = 0; k < 2; k++) { const N = E.slice(); for (let i = W; i < W * (H - 1); i++) if (!E[i] && (E[i - 1] || E[i + 1] || E[i - W] || E[i + W])) N[i] = 1; E = N; }
  const c = [1, 3, 5].map(k => parseInt(o.c.slice(k, k + 2), 16)); for (let i = 0; i < E.length; i++) if (E[i]) { const j = i * 4, a = M[i] && !empty ? 0 : d[j + 3] / 255; for (let k = 0; k < 3; k++) d[j + k] = d[j + k] * a + c[k] * (1 - a); d[j + 3] = 255; } g.putImageData(im, 0, 0);
}

// ---------- قشر البصل: الرسمة السابقة بالأحمر والتالية بالأزرق ----------
let tin; export function onion(g, c) {
  const cur = shown(c), i = cur ? cur.i : idx(c), K = [...c.cells].sort((a, b) => a.i - b.i), back = K.filter(q => q.i < i || (!cur && q.i <= i)).slice(-S.D.ghosts).reverse(), front = K.filter(q => q.i > i).slice(0, S.D.ghosts); tin ||= board(); if (tin.width !== S.P.w || tin.height !== S.P.h) tin = board(); const q = tin.getContext('2d');
  for (const [l, col] of [[back, '#ff4d3d'], [front, '#2f8bff']]) l.forEach((x, n) => { q.globalCompositeOperation = 'copy'; q.drawImage(picture(x), 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, tin.width, tin.height); g.save(); g.globalAlpha = [.42, .22, .12][n] || .08; g.drawImage(tin, -S.P.w / 2, -S.P.h / 2); g.restore(); });
}
export function cellFor(c) { // الرسمة اللي بينرسم فيها
  let q = S.D.fresh ? exact(c) : held(c); if (!q) { q = { id: id(), i: Math.max(0, idx(c)), ops: [] }; c.cells.push(q); c.cells.sort((a, b) => a.i - b.i); } return q;
}
export const copyPrev = c => { const h = held(c), e = exact(c); if (!h || e?.ops.length) return false; const q = e || { id: id(), i: idx(c) }; q.ops = (e ? [...c.cells].filter(z => z.i < e.i).at(-1)?.ops : h.ops)?.slice() || []; if (!e) c.cells.push(q); c.cells.sort((a, b) => a.i - b.i); return true; };
export const width = (e, v, size) => e.pointerType === 'pen' && e.pressure ? size * (.25 + e.pressure * 1.25) : size * clamp(1.12 - v * .16, .42, 1.12); // القلم بالضغط، والأصبع بالسرعة
