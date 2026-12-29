// الذكاء: تفريغ الكلام، الكابشن، حذف الصمت والكلمات الزائدة
import { toLocal, S, uid, cdur, clamp, idb, saveAsset, layout } from './core.js';
import { trim } from './key.js';
import { ENV, audioOf, mono16k } from './media.js';
import { cleanWord } from './text.js';

export const MODELS = {
  base: { label: 'سريع، مناسب للجوال', parts: { enc: 2, dec: 2 }, mb: 80, cfg: { L: 6, D: 512 } },
  s4: { label: 'دقيق، أبطأ، مناسب للكمبيوتر', parts: { enc: 3, dec: 4 }, mb: 170, cfg: { L: 12, D: 768 } },
  big: { label: 'الأقوى للكلام واللهجات، للابتوب', mb: 760, cfg: { L: 4, D: 1280, big: true } }
};
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), BIG = LOCAL ? location.origin + '/_tb/' : 'https://huggingface.co/onnx-community/whisper-large-v3-turbo_timestamped/resolve/b3f77bf9a8c4d5ea3415827033d1ffea7955fd9a/onnx/';
export const canBig = !matchMedia('(pointer:coarse)').matches && (navigator.deviceMemory || 8) >= 8 && (navigator.hardwareConcurrency || 4) >= 4; // يحتاج ذاكرة، فما نعرضه للجوال
export const best = async () => canBig && (await hasBig() || (navigator.hardwareConcurrency || 4) >= 8) ? 'big' : 's4';
export const hasBig = async () => { try { const c = await caches.open('maqass-ear'); return !!(await c.match(BIG + 'decoder_model_merged_q4.onnx') && await c.match(BIG + 'encoder_model_q4.onnx')); } catch { return false; } };
async function bigFile(f, onb) { // ينزل مرة واحدة ويبقى محفوظاً. إذا انقطع النت يكمل من مكانه
  const url = BIG + f; let c; try { c = await caches.open('maqass-ear'); const h = await c.match(url); if (h) return h.arrayBuffer(); } catch { }
  const ps = []; let n = 0, tot = 0; for (let t = 0; ; t++) { try { const r = await fetch(url, n ? { headers: { Range: `bytes=${n}-` } } : {}); if (!r.ok) throw new Error('تعذّر تنزيل السمّيع (' + r.status + ')'); if (n && r.status !== 206) { onb(-n); n = 0; ps.length = 0; } tot ||= +r.headers.get('content-length') || 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; ps.push(value); n += value.length; onb(value.length); } if (tot && n < tot) throw new Error('انقطع التنزيل'); break; } catch (e) { if (t > 4) throw e; await new Promise(r => setTimeout(r, 1500 * (t + 1))); } }
  const b = new Blob(ps); ps.length = 0; navigator.storage?.persist?.().catch(() => {}); try { await c?.put(url, new Response(b)); } catch { } return b.arrayBuffer();
}
export const LANGUAGES = { ar: 'العربية', en: 'الإنجليزية', auto: 'تلقائي', fr: 'الفرنسية', tr: 'التركية', ur: 'الأردية', fa: 'الفارسية', es: 'الإسبانية' };

let worker, wasmSent = false, loaded = null; export let onGpu = false; let noGpu = false; const calls = new Map();
function call(m, onmsg, transfer = []) {
  if (!worker) { worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { const c = calls.get(data.id); if (!c) return; if (data.type === 'done') { calls.delete(data.id); c.ok(data); } else if (data.type === 'error') { calls.delete(data.id); c.no(new Error(data.message)); } else c.onmsg?.(data); }; worker.onerror = e => { for (const c of calls.values()) c.no(new Error(e.message || 'تعذّر تشغيل محرك الكلام')); calls.clear(); worker = null; wasmSent = false; loaded = null; }; }
  return new Promise((ok, no) => { const id = uid(); calls.set(id, { ok, no, onmsg }); worker.postMessage({ ...m, id }, transfer); });
}
export function cancelAI() { for (const [id, c] of calls) c.no(new Error('canceled')); calls.clear(); worker?.terminate(); worker = null; wasmSent = false; loaded = null; }

async function get(url, onb) {
  const r = await fetch(url); if (!r.ok) throw new Error('تعذّر تنزيل النموذج (' + r.status + ')'); const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onb(value.length); }
  const u = new Uint8Array(n); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } return u;
}
async function loadModel(name, prog) {
  if (loaded === name && worker) return; const M = MODELS[name];
  if (M.cfg.big) { let got = 0; const b = n => { got += n; prog(`أنزّل السمّيع القوي، مرة واحدة: ${Math.round(got / 1e6)} من ${M.mb} م.ب`, Math.min(.99, got / M.mb / 1e6)); }, enc = await bigFile('encoder_model_q4.onnx', b), dec = await bigFile('decoder_model_merged_q4.onnx', b), tokens = await (await fetch(new URL('../models/tokens.txt', import.meta.url))).text(), wasm = wasmSent ? null : (await get(new URL('../vendor/ort-wasm-simd-threaded.wasm', import.meta.url), () => {})).buffer; prog('أجهّز السمّيع القوي…', null); const d = await call({ type: 'load', name, cfg: M.cfg, wasm, enc, dec, tokens, nogpu: noGpu || !(LOCAL || localStorage.getItem('maqass-gpu-ear')), soft: LOCAL && location.search.includes('softgpu') }, null, [enc, dec, ...(wasm ? [wasm] : [])]); onGpu = !!d.gpu; wasmSent = true; loaded = name; return; }
  const base = new URL(`../models/${name}/`, import.meta.url); let files = null;
  try { const c = await idb('kv', 'get', 'model3:' + name); if (c) files = c; } catch { }
  if (!files) {
    let got = 0; const tot = M.mb * 1e6, b = n => { got += n; prog(`تنزيل نموذج التفريغ لأول مرة: ${Math.round(got / 1e6)} من ${M.mb} م.ب`, Math.min(.99, got / tot)); }; files = {};
    for (const k of ['enc', 'dec']) { const ps = []; for (let i = 0; i < M.parts[k]; i++) ps.push(await get(new URL(`${k}.${i}.bin`, base), b)); const u = new Uint8Array(ps.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of ps) { u.set(p, o); o += p.length; } files[k] = u.buffer; }
    files.tokens = new TextDecoder().decode(await get(new URL('../models/tokens.txt', import.meta.url), () => {}));
    try { await idb('kv', 'put', files, 'model3:' + name); } catch { }
  }
  prog('تجهيز النموذج…', null); const wasm = wasmSent ? null : (await get(new URL('../vendor/ort-wasm-simd-threaded.wasm', import.meta.url), () => {})).buffer;
  await call({ type: 'load', name, cfg: M.cfg, wasm, ...files }, null, [files.enc, files.dec, ...(wasm ? [wasm] : [])]); wasmSent = true; loaded = name;
}

// عبارات يختلقها Whisper عادةً فوق الصمت أو الموسيقى
const GHOST = /ترجمة نانسي|نانسي قنقر|اشتركوا? في القناة|شكرا? على المشاهدة|شكراً? للمشاهدة|amara\.org|thanks for watching|subtitles by/i;
const active = a => { const e = [...a.env].sort((x, y) => x - y), floor = e[Math.floor(e.length * .1)] || 0, peak = e[Math.floor(e.length * .95)] || 0; return { floor, peak, thr: Math.max(.0025, floor * 1.8, peak * .05) }; };

export async function ensureWords(a, { lang, model }, prog) {
  const key = lang + '|' + model; if (a.words && a.wordsKey === key) return a.words; const b = await audioOf(a); if (!b) return a.words = [];
  await loadModel(model, prog); const pcm = await mono16k(a); prog(`تفريغ «${a.name}»…`, 0);
  const hear = x => call({ type: 'run', audio: x, lang }, m => m.type === 'progress' && prog(`أسمع الكلام في «${a.name}»…`, m.p), [x.buffer]); let r; try { r = await hear(onGpu && model === 'big' ? pcm.slice() : pcm); } catch (e) { if (e.message !== 'gpu-doubt') throw e; noGpu = true; loaded = null; await loadModel(model, prog); r = await hear(pcm); }
  const { thr } = active(a), at = t => a.env[clamp(Math.floor(t / ENV), 0, a.env.length - 1)];
  let ws = r.words.filter(w => w.e > w.s).map(w => ({ ...w, e: Math.min(w.e, a.dur) }));
  // ضبط الحواف على الطاقة الفعلية للصوت
  ws.forEach((w, i) => { // صمت طويل داخل الكلمة: نُبقي الجزء الأعلى طاقة ونترك الباقي
    let g = null, s = -1; for (let t = w.s; t <= w.e; t += ENV) { if (at(t) < thr && t < w.e - ENV) { if (s < 0) s = t; } else if (s >= 0) { if (t - s > .24 && (!g || t - s > g[1] - g[0])) g = [s, t]; s = -1; } }
    if (!g) return; const en = (a, b) => { let x = 0; for (let t = a; t < b; t += ENV) x += at(t); return x; };
    if (en(w.s, g[0]) > en(g[1], w.e)) w.e = g[0]; else { if (ws[i - 1] && w.s - ws[i - 1].e < .05) ws[i - 1].e = g[0]; w.s = g[1]; }
  });
  for (const w of ws) { while (w.s < w.e - .1 && at(w.s) < thr) w.s += ENV; while (w.e > w.s + .1 && at(w.e - ENV) < thr) w.e -= ENV; }
  ws.forEach((w, i) => { w.s = Math.max(w.s, ws[i - 1]?.e ?? 0); w.e = Math.max(w.s + .06, w.e); });
  ws = ws.filter(w => { let m = 0; for (let t = w.s; t < w.e; t += ENV) m = Math.max(m, at(t)); return m >= thr * .8; });
  for (let i = 0; i < ws.length; i++) for (let n = 5; n > 1; n--) if (GHOST.test(ws.slice(i, i + n).map(w => w.w).join(' '))) { ws.splice(i, n); i--; break; }
  ws = ws.filter((w, i) => !(/^[\[(♪]*(موسيقى|موسيقا|music|تصفيق|applause|ضحك)[\])♪.]*$/i.test(w.w) && w.s - (ws[i - 1]?.e ?? -9) > .45 && (ws[i + 1]?.s ?? 1e9) - w.e > .45));
  a.words = ws.map(w => ({ w: w.w, s: +w.s.toFixed(3), e: +w.e.toFixed(3) })); a.wordsKey = key; saveAsset(a); return a.words;
}
export const spokenAssets = () => { const ids = new Set(S.p.main.map(c => c.asset)); S.p.audios.filter(c => c.role === 'voice').forEach(c => ids.add(c.asset)); return [...ids].map(i => S.assets.get(i)).filter(a => a && a.kind !== 'image' && a.hasAudio !== false); };

export function buildCaptions(max = S.p.capStyle.maxWords) {
  S.p.caps = [];
  for (const a of spokenAssets()) {
    let g = null; for (const w of a.words || []) {
      const p = g?.words.at(-1); if (!g || g.words.length >= max || w.s - p.e > .7 || /[.!?؟،؛]$/.test(p.w) && g.words.length > 1) S.p.caps.push(g = { id: uid(), asset: a.id, words: [] }); g.words.push({ ...w });
    }
  }
}
export function retext(chunk, text) { // توزيع التوقيت بعد تعديل النص
  const n = text.split(/\s+/).filter(Boolean), o = chunk.words; if (!n.length || !o.length) return;
  if (n.length === o.length) { n.forEach((w, i) => o[i].w = w); return; }
  const s = o[0].s, e = o.at(-1).e, tot = n.reduce((a, w) => a + w.length + 1, 0); let t = s; chunk.words = n.map(w => { const d = (e - s) * (w.length + 1) / tot, r = { w, s: t, e: t + d }; t += d; return r; });
}

// ---------- الصمت ----------
export async function findSilence({ level, min, pad }) {
  const out = [];
  for (const a of new Set(S.p.main.map(c => S.assets.get(c.asset)))) {
    if (!a || a.kind === 'image' || !await audioOf(a)) continue; const { floor, peak } = active(a);
    // level من 0 (حذر) إلى 1 (جريء): العتبة بين أرضية الضجيج وذروة الكلام
    const f = Math.max(floor, 1e-4), pk = Math.max(peak, f * 1.5), thr = Math.max(.0012, f * (pk / f) ** (.12 + level * .4)); let s = -1;
    const end = i => { if (s < 0) return; const x = s * ENV, y = i * ENV; if (y - x >= min) out.push({ asset: a.id, s: s === 0 ? 0 : x + pad, e: i >= a.env.length ? a.dur : y - pad, type: 'silence' }); s = -1; };
    for (let i = 0; i < a.env.length; i++) { if (a.env[i] < thr) { if (s < 0) s = i; } else if (s >= 0 && !(a.env[i + 1] < thr && a.env[i + 2] < thr)) end(i); } end(a.env.length);
  }
  return out.filter(r => r.e - r.s > .08);
}
// ---------- الكلمات الزائدة ----------
export const DEFAULT_FILLERS = ['اه', 'آه', 'أه', 'إه', 'آآ', 'ااه', 'ام', 'أم', 'امم', 'اممم', 'إمم', 'همم', 'ايه', 'يعني', 'um', 'uh', 'umm', 'hmm'];
const norm = w => cleanWord(w).toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/(.)\1{1,}/g, '$1');
export function findFillers(list) {
  const set = new Set(list.map(norm)), out = [];
  for (const a of spokenAssets()) {
    const ws = a.words || []; if (!a.env) continue; const { thr } = active(a), at = t => a.env[clamp(Math.floor(t / ENV), 0, a.env.length - 1)];
    const low = (t, lo, hi) => { let b = t, m = Infinity; for (let x = Math.max(lo, t - .09); x <= Math.min(hi, t + .09); x += ENV) if (at(x) < m) { m = at(x); b = x; } return b; };
    const rep = new Set(); // تكرار كلمة أو عبارة حتى أربع كلمات: تُحذف المحاولة الأولى
    for (let i = 0; i < ws.length; i++) for (let L = 4; L > 0; L--) { const x = ws.slice(i, i + L).map(w => norm(w.w)), y = ws.slice(i + L, i + 2 * L).map(w => norm(w.w)); if (y.length === L && x.join(' ') === y.join(' ') && x.join('').length > 1 && ws[i + L].s - ws[i + L - 1].e < .8) { for (let j = 0; j < L; j++) rep.add(i + j); break; } }
    ws.forEach((w, i) => {
      const n = ws[i + 1], p = ws[i - 1], k = norm(w.w), type = set.has(k) ? 'filler' : rep.has(i) ? 'repeat' : null;
      if (type) out.push({ asset: a.id, s: low(w.s, p ? (p.s + p.e) / 2 : 0, w.e), e: low(w.e, w.s, n ? (n.s + n.e) / 2 : a.dur), type, label: cleanWord(w.w), on: true });
      // صوت مسموع بين كلمتين بلا نص = تردد على الأغلب
      const g0 = w.e + .06, g1 = (n ? n.s : a.dur) - .06; if (g1 - g0 > .3) { let v = 0, s = -1, e = 0; for (let t = g0; t < g1; t += ENV) if (at(t) > thr * 1.6) { if (s < 0) s = t; e = t + ENV; v += ENV; } if (v > .22) out.push({ asset: a.id, s: low(s, w.e, g1), e: low(e, s, n ? n.s : a.dur), type: 'hum', label: 'صوت تردد', on: false }); }
    });
  }
  return out.filter(r => r.e - r.s > .05).sort((x, y) => x.s - y.s);
}

// ---------- تطبيق القص مع إزاحة بقية المسارات ----------
export const savedTime = ranges => { let t = 0; for (const c of S.p.main) for (const [s, e] of merged(ranges, c)) t += toLocal(c, e) - toLocal(c, s); return t; };
function merged(ranges, c) { const r = ranges.filter(x => x.asset === c.asset && (!x.clip || x.clip === c.id) && x.e > c.in && x.s < c.out).map(x => [Math.max(x.s, c.in), Math.min(x.e, c.out)]).sort((a, b) => a[0] - b[0]), o = []; for (const x of r) { const l = o.at(-1); if (l && x[0] <= l[1] + .06) l[1] = Math.max(l[1], x[1]); else o.push([...x]); } return o; }
export function applyCuts(ranges) {
  layout(); const removed = [], out = [];
  for (const c of S.p.main) {
    const cuts = merged(ranges, c); if (!cuts.length || S.assets.get(c.asset)?.kind === 'image') { out.push(c); continue; }
    const keep = []; let t = c.in; for (const [s, e] of cuts) { if (s - t > .06) keep.push([t, s]); removed.push([c.start + toLocal(c, s), toLocal(c, e) - toLocal(c, s)]); t = e; } if (c.out - t > .06) keep.push([t, c.out]);
    keep.forEach(([s, e], i) => { const n = structuredClone(c); trim(n, s, e); out.push({ ...n, id: i ? uid() : c.id, trans: i === keep.length - 1 ? c.trans : null, fadeIn: i ? 0 : c.fadeIn, fadeOut: i === keep.length - 1 ? c.fadeOut : 0, motion: keep.length > 1 ? 'none' : c.motion }); });
  }
  if (!out.length) return false; const map = t => { let d = 0; for (const [s, l] of removed) if (s < t) d += Math.min(l, t - s); return t - d; };
  for (const k of ['overlays', 'texts', 'd3', 'audios']) for (const c of S.p[k]) if (c.role !== 'music') c.start = Math.max(0, map(c.start)); S.t = map(S.t); S.p.main = out; return true;
}

// ---------- تصحيح النص بواسطة Claude (داخل claude.ai فقط) ----------
export async function polish(sample, prog) {
  const cs = S.p.caps; let fixed = 0;
  for (let i = 0; i < cs.length; i += 60) {
    prog('مراجعة النص…', i / cs.length); const part = cs.slice(i, i + 60);
    const r = await sample.json(`هذه أسطر كابشن من تفريغ آلي لكلام منطوق، غالباً بالعربية وقد يكون بلهجة محلية. صحّح أخطاء السماع والإملاء حسب السياق فقط. لا تترجم، لا تحوّل اللهجة إلى فصحى، لا تضف ولا تحذف معلومات، وأبقِ عدد كلمات كل سطر كما هو قدر الإمكان. أعد مصفوفة JSON من النصوص بنفس عدد الأسطر (${part.length}) ونفس الترتيب دون أي شيء آخر.\n\n${JSON.stringify(part.map(c => c.words.map(w => w.w).join(' ')))}`);
    if (!Array.isArray(r) || r.length !== part.length) throw new Error('أعاد المساعد عدد أسطر مختلفاً، لم يتغيّر النص'); r.forEach((t, j) => { if (typeof t === 'string' && t.trim() && t !== part[j].words.map(w => w.w).join(' ')) { retext(part[j], t); fixed++; } });
  }
  return fixed;
}
const ts = t => { const m = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(m / 36e5))}:${p(Math.floor(m / 6e4) % 60)}:${p(Math.floor(m / 1000) % 60)},${p(m % 1000, 3)}`; };
export const srt = l => l.map((c, i) => `${i + 1}\n${ts(c.s)} --> ${ts(c.e)}\n${c.words.map(w => w.w).join(' ')}\n`).join('\n');
