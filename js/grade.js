// تلوين احترافي: عجلات ظلال/وسط/إضاءة، منحنيات RGB، وملفات LUT ‏(.cube)
import { idb, uid, clamp } from './core.js';
const luts = new Map(), wait = new Map(); let ping = () => {};
export const onLut = f => { ping = f; };
export function parseCube(txt) {
  let n = 0, name = '', lo = [0, 0, 0], hi = [1, 1, 1]; const v = []; for (const l of txt.split(/\r?\n/)) { const s = l.trim(); if (!s || s[0] === '#') continue; if (/^TITLE/i.test(s)) name = s.replace(/^TITLE\s*/i, '').replace(/"/g, ''); else if (/^LUT_3D_SIZE/i.test(s)) n = +s.split(/\s+/)[1]; else if (/^LUT_1D/i.test(s)) throw new Error('هذا ملف 1D. أحتاج ملف LUT ثلاثي الأبعاد'); else if (/^DOMAIN_MIN/i.test(s)) lo = s.split(/\s+/).slice(1).map(Number); else if (/^DOMAIN_MAX/i.test(s)) hi = s.split(/\s+/).slice(1).map(Number); else if (/^[-\d.]/.test(s)) { const q = s.split(/\s+/).map(Number); if (q.length >= 3) v.push(q); } }
  if (!(n >= 2 && n <= 65) || v.length !== n ** 3 || v.some(q => q.slice(0, 3).some(x => !isFinite(x)))) throw new Error('ملف LUT غير مكتمل'); if (lo.some(x => Math.abs(x) > .01) || hi.some(x => Math.abs(x - 1) > .01)) throw new Error('مجال الملف غير مدعوم. استعمل LUT عادي من 0 إلى 1');
  const d = new Uint8Array(n ** 3 * 4); v.forEach((q, i) => { for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(clamp(q[k], 0, 1) * 255); d[i * 4 + 3] = 255; }); return { n, d, name };
}
export async function addLut(file) { if (file.size > 2e7) throw new Error('الملف كبير'); const l = parseCube(await file.text()), id = uid(); l.name = l.name || file.name.replace(/\.cube$/i, ''); luts.set(id, l); await idb('kv', 'put', l, 'lut:' + id); const all = await listLuts(); all.push({ id, name: l.name }); await idb('kv', 'put', all, 'luts'); return { id, name: l.name }; }
export const listLuts = async () => (await idb('kv', 'get', 'luts').catch(() => null)) || [];
const load = id => { if (!wait.has(id)) wait.set(id, idb('kv', 'get', 'lut:' + id).then(l => { if (l) { luts.set(id, l); ping(); } return l; }).catch(() => null)); return wait.get(id); };
export const lutOf = id => luts.get(id) || (load(id), null);
export const readyLuts = p => Promise.all([...new Set([...p.main, ...p.overlays].map(c => c.grade?.lut).filter(Boolean))].map(id => luts.has(id) || load(id))); // قبل التصدير
export const GRADE = () => ({ lr: 0, lg: 0, lb: 0, lm: 0, gr: 0, gg: 0, gb: 0, gm: 0, hr: 0, hg: 0, hb: 0, hm: 0, curve: null, lut: null, lutA: 1 });
export function graded(g) {
  if (!g) return {}; const w = ['l', 'g', 'h'].some(k => ['r', 'g', 'b', 'm'].some(j => g[k + j])), t = k => ['r', 'g', 'b'].map(j => g[k + j] + g[k + 'm']);
  return { wheels: w, lift: t('l').map(v => v * .5), gamma: t('g').map(v => 2 ** (v * 1.2)), gain: t('h').map(v => 1 + v * .8), curve: g.curve && Object.values(g.curve).some(l => l?.length) ? g.curve : null, lut: g.lut };
}
// منحنى ناعم ما يتجاوز النقاط (Fritsch–Carlson)
export function spline(P) {
  const p = [...P].sort((a, b) => a[0] - b[0]), n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / Math.max(1e-5, p[i + 1][0] - p[i][0]);
  for (let i = 0; i < n; i++) m[i] = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (p[i + 1][0] < x) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1]; };
}
let ck, cr; export function curveRow(c) { const k = JSON.stringify(c || 0); if (k === ck) return cr; const o = new Uint8Array(1024), f = q => c?.[q]?.length > 1 ? spline(c[q]) : x => x, M = f('m'), F = [f('r'), f('g'), f('b')]; for (let i = 0; i < 256; i++) { for (let j = 0; j < 3; j++) o[i * 4 + j] = Math.round(clamp(M(clamp(F[j](i / 255), 0, 1)), 0, 1) * 255); o[i * 4 + 3] = 255; } ck = k; return cr = o; }

// ---------- أجهزة القياس: موجة RGB ودائرة الألوان والتوزيع ----------
const sc = document.createElement('canvas'), sx = sc.getContext('2d', { willReadFrequently: true });
export function scope(cv, src, kind) {
  sc.width = 200; sc.height = Math.max(40, Math.round(200 * src.height / src.width)); sx.drawImage(src, 0, 0, sc.width, sc.height); const d = sx.getImageData(0, 0, sc.width, sc.height).data, g = cv.getContext('2d'), W = cv.width, H = cv.height, im = g.createImageData(W, H), o = im.data, add = (x, y, r, gg, b) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; o[i] = Math.min(255, o[i] + r); o[i + 1] = Math.min(255, o[i + 1] + gg); o[i + 2] = Math.min(255, o[i + 2] + b); };
  for (let i = 3; i < o.length; i += 4) o[i] = 255; const n = sc.width * sc.height;
  if (kind === 'vec') for (let i = 0; i < n; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], u = -.147 * r - .289 * gg + .436 * b, v = .615 * r - .515 * gg - .1 * b, k = Math.min(W, H) / 300; add(W / 2 + u * k, H / 2 - v * k, r * .25 + 12, gg * .25 + 12, b * .25 + 12); }
  else if (kind === 'hist') { const h = [0, 1, 2].map(() => new Uint32Array(256)); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) h[j][d[i * 4 + j]]++; const m = Math.max(1, ...h.flatMap(x => [...x.subarray(3, 252)])); for (let x = 0; x < W; x++) for (let j = 0; j < 3; j++) { const t = Math.min(H, h[j][x / W * 256 | 0] / m * H); for (let y = H - 1; y > H - t; y--) add(x, y, j === 0 ? 150 : 0, j === 1 ? 150 : 0, j === 2 ? 170 : 0); } }
  else for (let i = 0; i < n; i++) { const x = i % sc.width / sc.width; for (let j = 0; j < 3; j++) add((j + x * .96) * W / 3, H - 1 - d[i * 4 + j] / 255 * (H - 2), j === 0 ? 46 : 6, j === 1 ? 46 : 6, j === 2 ? 60 : 6); }
  g.putImageData(im, 0, 0); g.fillStyle = '#ffffff30'; if (kind === 'vec') { g.fillRect(W / 2, 0, 1, H); g.fillRect(0, H / 2, W, 1); } else for (const q of [.25, .5, .75]) g.fillRect(0, H * q, W, 1);
}
