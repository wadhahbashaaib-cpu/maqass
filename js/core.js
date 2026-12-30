// حالة المشروع، التراجع، والحفظ التلقائي في المتصفح
import { rampLen, toSrc, toLocal } from './key.js';
export { toSrc, toLocal };
export const uid = () => Math.random().toString(36).slice(2, 10);
export { PRO, T as TIER } from './tier.js'; // فئة الجهاز تحدد الجودة
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const fmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t % 60; return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`; };

export const RATIOS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5], '3:4': [3, 4], '21:9': [21, 9] };
export const size = (ratio, short) => {
  const [a, b] = RATIOS[ratio], k = short / Math.min(a, b);
  return [Math.round(a * k / 2) * 2, Math.round(b * k / 2) * 2];
};

export const CAP_DEFAULT = { font: 'Cairo', size: 74, color: '#ffffff', hl: '#ff4b3a', stroke: '#000000', strokeW: 8, bg: '', bgA: .8, mode: 'box', shadow: 0, x: .5, y: .74, w: .84, maxWords: 4, noPunct: true, on: true };
export const blank = () => ({ v: 1, name: 'مشروع جديد', ratio: '9:16', fps: 30, bg: '#000000', main: [], overlays: [], texts: [], d3: [], audios: [], caps: [], marks: [], capStyle: { ...CAP_DEFAULT }, duck: true });

export const newClip = (a, extra = {}) => ({
  id: uid(), asset: a.id, in: 0, out: a.kind === 'image' ? 4 : a.dur, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, enh: false,
  fit: 'blur', x: 0, y: 0, scale: 1, rot: 0, rx: 0, ry: 0, flip: false, opacity: 1, round: 0,
  adj: { b: 0, c: 0, s: 0, t: 0, v: 0, sh: 0 }, filter: 'none', filterA: 1, fx: 'none', fxA: .6, motion: 'none',
  trans: null, chroma: null, ...extra
});
export const newText = (extra = {}) => ({
  id: uid(), text: 'اكتب النص هنا', start: 0, dur: 3, font: 'Cairo', size: 96, color: '#ffffff', hl: '#ffd23f', stroke: '#000000', strokeW: 0,
  bg: '', bgA: 1, mode: 'none', shadow: .5, x: .5, y: .4, w: .86, rot: 0, inA: 'pop', outA: 'fade', ...extra
});

export const S = { p: blank(), assets: new Map(), sel: null, multi: new Set(), t: 0, dur: 0, playing: false };
const subs = new Set();
export const on = f => subs.add(f);
export const emit = (why = 'all') => { layout(); subs.forEach(f => f(why)); };

export const cdur = c => (c.out - c.in) / c.speed * rampLen(c);
// ترتيب المقاطع الرئيسية مع تداخل الانتقالات
export function layout() {
  const m = S.p.main; let t = 0;
  m.forEach((c, i) => {
    c.start = t; const d = cdur(c), n = m[i + 1];
    c.td = c.trans && n ? Math.min(c.trans.dur, d * .45, cdur(n) * .45) : 0;
    t += d - c.td;
  });
  let e = m.length ? m.at(-1).start + cdur(m.at(-1)) : 0;
  const x = Math.max(e, ...S.p.overlays.map(c => c.start + cdur(c)), ...S.p.texts.map(c => c.start + c.dur), ...S.p.d3.map(c => c.start + c.dur), ...S.p.audios.map(c => c.start + cdur(c)), 0);
  S.mainEnd = e; S.dur = e || x; // المسار الرئيسي يحدد طول الفيديو
  S.t = clamp(S.t, 0, S.dur);
}
export const lists = ['main', 'overlays', 'texts', 'd3', 'audios', 'caps'];
export function find(id) { for (const k of lists) { const i = S.p[k].findIndex(c => c.id === id); if (i >= 0) return { k, i, c: S.p[k][i] }; } return null; }
export const selected = () => S.sel && find(S.sel);

// ---------- undo ----------
const U = { a: [], i: -1 };
const snap = () => JSON.stringify(S.p);
export function commit(why) {
  layout(); const s = snap(); if (U.a[U.i] !== s) { U.a.length = U.i + 1; U.a.push(s); if (U.a.length > 120) U.a.shift(); U.i = U.a.length - 1; }
  emit(why); save();
}
export const resetHistory = () => { layout(); U.a = [snap()]; U.i = 0; };
export const history = () => U;
export function jump(i) { if (i < 0 || i >= U.a.length || i === U.i) return false; U.i = i; S.p = JSON.parse(U.a[i]); if (S.assets.size) for (const k of ['main', 'overlays', 'audios']) S.p[k] = S.p[k].filter(c => S.assets.has(c.asset)); if (S.sel && !find(S.sel)) S.sel = null; emit(); save(); return true; }
export const undo = d => jump(U.i + d);
export function loadHistory(h) { layout(); const s = snap(); if (!Array.isArray(h?.a) || !h.a.length) return resetHistory(); U.a = h.a.slice(); U.i = clamp(h.i | 0, 0, U.a.length - 1); if (U.a[U.i] !== s) { U.a.length = U.i + 1; U.a.push(s); U.i++; } }
const NM = { main: 'مقطع', overlays: 'طبقة', texts: 'نص', d3: 'عنصر 3D', audios: 'صوت', caps: 'كابشن' }, PR = { filter: 'الفلتر', filterA: 'قوة الفلتر', fx: 'المؤثر', fxA: 'قوة المؤثر', motion: 'الحركة', trans: 'الانتقال', vol: 'مستوى الصوت', speed: 'السرعة', adj: 'الألوان', in: 'بداية المقطع', out: 'نهاية المقطع', x: 'المكان', y: 'المكان', ramp: 'منحنى السرعة', kf: 'مفاتيح الحركة', grade: 'التلوين', mask: 'القناع', mblur: 'ضبابية الحركة', blend: 'الدمج', eq: 'معادل الصوت', pan: 'اتجاه الصوت', scale: 'الحجم', size: 'الحجم', rot: 'الدوران', text: 'النص', font: 'الخط', color: 'اللون', start: 'التوقيت', clean: 'تنقية الصوت', enh: 'وضوح الكلام', asset: 'الصورة أو الصوت', fit: 'الإطار', words: 'الكلمات', opacity: 'الشفافية', fadeIn: 'دخول الصوت', fadeOut: 'خروج الصوت' };
export function stepName(i) { // وش تغيّر بين خطوة والتي قبلها
  if (!i) return 'البداية'; const a = JSON.parse(U.a[i - 1]), b = JSON.parse(U.a[i]); if (a.ratio !== b.ratio) return 'مقاس الفيديو ' + b.ratio; if (!a.audios.some(c => c.dub) && b.audios.some(c => c.dub)) return 'دبلجة الفيديو';
  const ch = lists.filter(k => a[k].length !== b[k].length); if (ch.length) { const k = ch[0], d = b[k].length - a[k].length; if (ch.length > 2) return 'تعديل شامل'; if (k === 'main' && d > 0 && b.main.every(c => a.main.some(x => x.asset === c.asset)) && b.main.length - a.main.length < 3) return 'تقسيم ' + NM[k]; return (d > 0 ? 'إضافة ' : 'حذف ') + NM[k] + (Math.abs(d) > 1 ? ` (${Math.abs(d)})` : ''); }
  for (const k of lists) { if (a[k].map(c => c.id).join() !== b[k].map(c => c.id).join()) return 'ترتيب ' + NM[k]; const n = b[k].filter((c, q) => JSON.stringify(c) !== JSON.stringify(a[k][q])); for (const c of n) { const o = a[k].find(x => x.id === c.id), p = Object.keys(PR).find(p => JSON.stringify(o[p]) !== JSON.stringify(c[p])); if (p) return `${PR[p]}: ${NM[k]}` + (n.length > 1 ? ` (${n.length})` : ''); } }
  return JSON.stringify(a.capStyle) !== JSON.stringify(b.capStyle) ? 'شكل الكابشن' : 'تعديل';
}
export const canUndo = d => U.i + d >= 0 && U.i + d < U.a.length;

// ---------- IndexedDB ----------
let dbp; const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('maqass', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('assets'); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
export async function idb(store, op, ...a) {
  const d = await db(); return new Promise((ok, no) => { const tx = d.transaction(store, op === 'get' || op === 'getAll' ? 'readonly' : 'readwrite'), r = tx.objectStore(store)[op](...a); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error); });
}
let st, sh; export const save = () => { clearTimeout(st); st = setTimeout(() => idb('kv', 'put', snap(), 'project').catch(() => {}), 500); clearTimeout(sh); sh = setTimeout(() => { let f = Math.max(0, U.i - 40), z = Math.min(U.a.length, U.i + 15), n = 0; for (let i = z - 1; i >= f; i--) { n += U.a[i].length; if (n > 6e6 && i < U.i) { f = i + 1; break; } } idb('kv', 'put', { a: U.a.slice(f, z), i: U.i - f }, 'history').catch(() => {}); }, 1500); };
export const saveAsset = a => idb('assets', 'put', { id: a.id, name: a.name, kind: a.kind, blob: a.blob, words: a.words, wordsKey: a.wordsKey, gen: a.gen, ...(a.hero ? { hero: a.hero } : {}) }, a.id).catch(() => {});
