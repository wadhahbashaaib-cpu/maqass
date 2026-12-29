// تفريغ الكلام داخل المتصفح: Whisper (ONNX) + توقيت لكل كلمة عبر انتباه الترميز المتقاطع
import * as cpu from '../vendor/ort.wasm.bundle.min.mjs';
let ort = cpu, gpu = false;
async function card(soft) { try { const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); return !!a && (soft || !/swiftshader|llvmpipe|basic render/i.test(`${a.info?.architecture} ${a.info?.description}`) && !a.info?.isFallbackAdapter) && a.limits.maxStorageBufferBindingSize >= 128e6; } catch { return false; } } // كرت شاشة حقيقي؟

const SR = 16000, HOP = 160, NFFT = 400, FRAMES = 3000, NB = 201;
let enc, dec, tokens, cfg, ready = '';
const post = (m, t) => self.postMessage(m, t || []);

// ---------- log-mel ----------
const hann = Float32Array.from({ length: NFFT }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NFFT));
const COS = new Float32Array(NFFT), SIN = new Float32Array(NFFT);
for (let i = 0; i < NFFT; i++) { COS[i] = Math.cos(2 * Math.PI * i / NFFT); SIN[i] = Math.sin(2 * Math.PI * i / NFFT); }
const bank = B => {
  const h2m = f => f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27);
  const m2h = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27);
  const top = h2m(8000), pts = Array.from({ length: B + 2 }, (_, i) => m2h(top * i / (B + 1)));
  return Array.from({ length: B }, (_, m) => {
    const [a, b, c] = pts.slice(m, m + 3), out = [];
    for (let k = 0; k < NB; k++) {
      const f = k * 40, w = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b))) * 2 / (c - a);
      if (w > 0) out.push([k, w]);
    }
    return out;
  });
};
let MB = 80, melBank = bank(80);
function logMel(audio, from) {
  const out = new Float32Array(MB * FRAMES), x = new Float32Array(NFFT), p = new Float32Array(NB);
  const ev = new Float32Array(201), od = new Float32Array(201);
  let max = -10; out.fill(-10);
  const last = Math.min(FRAMES, Math.ceil((audio.length - from) / HOP) + 2);
  for (let f = 0; f < last; f++) {
    const s = from + f * HOP - 200;
    for (let i = 0; i < NFFT; i++) { const j = Math.abs(s + i); x[i] = (j < audio.length ? audio[j] : 0) * hann[i]; }
    for (let i = 1; i < 200; i++) { ev[i] = x[i] + x[400 - i]; od[i] = x[i] - x[400 - i]; }
    for (let k = 0; k < NB; k++) {
      let re = x[0] + (k & 1 ? -x[200] : x[200]), im = 0, j = k;
      for (let i = 1; i < 200; i++) { re += ev[i] * COS[j]; im += od[i] * SIN[j]; j += k; if (j >= 400) j -= 400; }
      p[k] = re * re + im * im;
    }
    for (let m = 0; m < MB; m++) {
      let e = 0; for (const [k, w] of melBank[m]) e += p[k] * w;
      const v = Math.log10(Math.max(e, 1e-10)); out[m * FRAMES + f] = v; if (v > max) max = v;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], max - 8) + 4) / 4;
  return out;
}

// ---------- tokens ----------
const SOT = 50258, EOT = 50257; let TRANSCRIBE = 50359, NOTS = 50363, TS0 = 50364, NOSPEECH = 50362; // السمّيع الكبير فيه لغة زيادة، فأرقامه تزيد واحداً
const LANGS = 'en zh de es ru ko fr ja pt tr pl ca nl ar sv it id hi fi vi he uk el ms cs ro da hu ta no th ur hr bg lt la mi ml cy sk te fa lv bn sr az sl kn et mk br eu is hy ne mn bs kk sq sw gl mr pa si km sn yo so af oc ka be tg sd gu am yi lo uz fo ht ps tk nn mt sa lb my bo tl mg as tt haw ln ha ba jw su'.split(' ');
const SUPPRESS = new Set('1,2,7,8,9,10,14,25,26,27,28,29,31,58,59,60,61,62,63,90,91,92,93,359,503,522,542,873,893,902,918,922,931,1350,1853,1982,2460,2627,3246,3253,3268,3536,3846,3961,4183,4667,6585,6647,7273,9061,9383,10428,10929,11938,12033,12331,12562,13793,14157,14635,15265,15618,16553,16604,18362,18956,20075,21675,22520,26130,26161,26435,28279,29464,31650,32302,32470,36865,42863,47425,49870,50254,50258,50358,50359,50360,50361,50362,50363'.split(',').map(Number));
const bytesOf = id => tokens[id] || new Uint8Array(0);
function textOf(ids) {
  const parts = ids.map(bytesOf), n = parts.reduce((a, b) => a + b.length, 0), u = new Uint8Array(n);
  let o = 0; for (const p of parts) { u.set(p, o); o += p.length; }
  return new TextDecoder().decode(u);
}

// ---------- decoder ----------
const HEADS = [[2, 4], [2, 11], [3, 3], [3, 6], [3, 11], [3, 14]], int = ids => new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
async function bigStep(ids, st, all) { // السمّيع الكبير: أربع طبقات، وذاكرته بأسماء مختلفة
  const f = { input_ids: int(ids), encoder_hidden_states: st.ck, use_cache_branch: new ort.Tensor('bool', [!!st.m], [1]) }, z = () => new ort.Tensor('float32', new Float32Array(0), [1, 20, 0, 64]);
  for (let l = 0; l < 4; l++) for (const a of ['decoder', 'encoder']) for (const b of ['key', 'value']) f[`past_key_values.${l}.${a}.${b}`] = st.m ? st.m[`${l}.${a}.${b}`] : z();
  const want = ['logits', ...(all ? HEADS.map(([l]) => 'cross_attentions.' + l).filter((x, i, y) => y.indexOf(x) === i) : [])]; for (let l = 0; l < 4; l++) { want.push(`present.${l}.decoder.key`, `present.${l}.decoder.value`); if (!st.m) want.push(`present.${l}.encoder.key`, `present.${l}.encoder.value`); }
  const r = await dec.run(f, want), m = {}; for (let l = 0; l < 4; l++) for (const a of ['decoder', 'encoder']) for (const b of ['key', 'value']) { const k = `${l}.${a}.${b}`; m[k] = r['present.' + k] || st.m[k]; } st.m = m;
  if (all) { const W = r['cross_attentions.2'].dims[3], n = ids.length, A = new Float32Array(n * W); for (const [l, h] of HEADS) { const d = r['cross_attentions.' + l].data, o = h * n * W; for (let i = 0; i < A.length; i++) A[i] += d[o + i] / HEADS.length; } r.align = { data: A, dims: [1, n, W] }; }
  return r;
}
async function step(ids, st, all) {
  if (cfg.big) return bigStep(ids, st, all);
  const { L, D } = cfg;
  const r = await dec.run({
    tokens: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    in_n_layer_self_k_cache: st.k, in_n_layer_self_v_cache: st.v,
    n_layer_cross_k: st.ck, n_layer_cross_v: st.cv,
    offset: new ort.Tensor('int64', BigInt64Array.from([BigInt(st.off)]), [1])
  });
  st.k = r.out_n_layer_self_k_cache; st.v = r.out_n_layer_self_v_cache; st.off += ids.length;
  return r;
}
const fresh = (ck, cv) => {
  if (cfg.big) return { ck };
  const { L, D } = cfg, z = () => new ort.Tensor('float32', new Float32Array(L * 448 * D), [L, 1, 448, D]);
  return { k: z(), v: z(), ck, cv, off: 0 };
};
function pick(lg, seq, limit) {
  // قواعد التوقيت المعتمدة في Whisper
  for (const s of SUPPRESS) lg[s] = -Infinity;
  for (let i = 50259; i < TS0; i++) lg[i] = -Infinity;
  const n = seq.length, l1 = n > 0 && seq[n - 1] >= TS0, l2 = n < 2 || seq[n - 2] >= TS0;
  if (!n) { lg[EOT] = -Infinity; lg[220] = -Infinity; for (let i = 0; i < TS0; i++) lg[i] = -Infinity; for (let i = TS0 + 51; i < lg.length; i++) lg[i] = -Infinity; }
  if (l1) { if (l2) for (let i = TS0; i < lg.length; i++) lg[i] = -Infinity; else for (let i = 0; i < EOT; i++) lg[i] = -Infinity; }
  let lastTs = 0; for (const s of seq) if (s >= TS0) lastTs = s;
  if (lastTs) for (let i = TS0; i < (l1 && !l2 ? lastTs : lastTs + 1); i++) lg[i] = -Infinity;
  for (let i = TS0 + limit + 1; i < lg.length; i++) lg[i] = -Infinity;
  let mt = -Infinity, bt = 0, ms = -Infinity, bs = 0;
  for (let i = 0; i < TS0; i++) if (lg[i] > mt) { mt = lg[i]; bt = i; }
  for (let i = TS0; i < lg.length; i++) if (lg[i] > ms) { ms = lg[i]; bs = i; }
  let sum = 0; const top = Math.max(mt, ms);
  let all = 0; for (let i = 0; i < lg.length; i++) if (lg[i] > -Infinity) { const e = Math.exp(lg[i] - top); all += e; if (i >= TS0) sum += e; }
  const id = Math.log(sum) + top > mt ? bs : bt;
  return [id, lg[id] - top - Math.log(all)];
}
const looping = s => { for (let n = 1; n <= 12; n++) { if (s.length < n * 4) break; const tail = s.slice(-n).join(); let c = 1; while (s.slice(-n * (c + 1), -n * c).join() === tail) c++; if (c >= (n < 3 ? 6 : 4)) return n * (c - 1); } return 0; };

async function detect(st) {
  const r = await step([SOT], st), d = r.logits.data; let b = 50259, m = -Infinity;
  for (let i = 50259; i < 50358; i++) if (d[i] > m) { m = d[i]; b = i; }
  return b;
}
async function align(text, ck, cv, lang, frames) {
  // تمرير واحد للنص النظيف ثم محاذاة زمنية ديناميكية (DTW)
  const st = fresh(ck, cv), pre = [SOT, lang, TRANSCRIBE, NOTS];
  const r = await step([...pre, ...text, EOT], st, true), A = r.align.data, W = r.align.dims[2];
  const n = text.length + 1, T = Math.max(4, Math.min(W, frames)), M = new Float32Array(n * T);
  for (let f = 0; f < T; f++) {
    let mu = 0, sd = 0;
    for (let i = 0; i < n; i++) mu += A[(i + 3) * W + f]; mu /= n;
    for (let i = 0; i < n; i++) sd += (A[(i + 3) * W + f] - mu) ** 2; sd = Math.sqrt(sd / n) + 1e-9;
    for (let i = 0; i < n; i++) M[i * T + f] = (A[(i + 3) * W + f] - mu) / sd;
  }
  const C = new Float32Array((n + 1) * (T + 1)).fill(Infinity), B = new Uint8Array((n + 1) * (T + 1)), w = T + 1; C[0] = 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= T; j++) {
    const a = C[(i - 1) * w + j - 1], b = C[(i - 1) * w + j], c = C[i * w + j - 1];
    let m = a, k = 0; if (b < m) { m = b; k = 1; } if (c < m) { m = c; k = 2; }
    C[i * w + j] = m - M[(i - 1) * T + j - 1]; B[i * w + j] = k;
  }
  const at = new Float32Array(n + 1).fill(T); let i = n, j = T;
  while (i > 0 && j > 0) { at[i - 1] = Math.min(at[i - 1], j - 1); const k = B[i * w + j]; if (k === 0) { i--; j--; } else if (k === 1) i--; else j--; }
  return at; // بداية كل رمز بإطارات 20ms
}
function toWords(ids, at, base) {
  const out = []; let cur = [], s = 0;
  const flush = e => { const t = textOf(cur).trim(); if (t) out.push({ w: t, s: base + at[s] * 0.02, e: base + at[e] * 0.02 }); };
  ids.forEach((id, i) => {
    const b = bytesOf(id);
    if (b[0] === 32 && cur.length) { flush(i); cur = []; }
    if (!cur.length) s = i; cur.push(id);
  });
  if (cur.length) flush(ids.length);
  // علامات الترقيم المنفصلة تُلحق بالكلمة السابقة
  return out.reduce((a, x) => { if (a.length && /^[\p{P}\p{S}]+$/u.test(x.w)) { a[a.length - 1].w += x.w; } else a.push(x); return a; }, []);
}

async function transcribe({ audio, lang, id }) {
  const total = audio.length; let seek = 0, L = lang === 'auto' ? 0 : 50259 + LANGS.indexOf(lang); const words = [];
  // عتبة طاقة بسيطة لتخطي النوافذ الصامتة
  const loud = (a, b) => { let m = 0; for (let i = a; i < b; i += 320) { let e = 0; for (let j = i; j < Math.min(i + 320, b); j++) e += audio[j] ** 2; m = Math.max(m, e / 320); } return Math.sqrt(m) > 0.004; };
  while (seek < total - 1600) {
    if (canceled === id) throw new Error('canceled');
    const winLen = Math.min(30 * SR, total - seek);
    post({ id, type: 'progress', p: seek / total });
    if (!loud(seek, seek + winLen)) { seek += winLen; continue; }
    const mel = logMel(audio, seek);
    const e = await enc.run({ [cfg.big ? 'input_features' : 'mel']: new ort.Tensor('float32', mel, [1, MB, FRAMES]) });
    const ck = cfg.big ? e.last_hidden_state : e.n_layer_cross_k, cv = e.n_layer_cross_v;
    if (!L) L = await detect(fresh(ck, cv));
    const st = fresh(ck, cv), seq = [], lim = Math.ceil(winLen / SR * 50);
    let r = await step([SOT, L, TRANSCRIBE], st), V = r.logits.dims[2], lg = r.logits.data.slice(2 * V), lp = 0;
    const s0 = r.logits.data.subarray(0, V); let mx = -Infinity, sm = 0; for (const v of s0) if (v > mx) mx = v; for (const v of s0) sm += Math.exp(v - mx);
    const noSpeech = Math.exp(s0[NOSPEECH] - mx) / sm;
    for (let i = 0; i < 220; i++) {
      const [t, p] = pick(lg, seq, lim); lp += p; if (t === EOT) break; seq.push(t);
      const cut = looping(seq.filter(x => x < TS0)); if (cut && seq.length > 12) { seq.splice(-cut); break; }
      if (i % 12 === 0) post({ id, type: 'progress', p: (seek + winLen * Math.min(.95, .25 + i / 150)) / total });
      r = await step([t], st); lg = r.logits.data;
    }
    const avg = lp / (seq.length + 1); if (gpu && !words.length && (!Number.isFinite(avg) || avg < -1.3 && noSpeech < .5)) throw new Error('gpu-doubt'); // نتيجة مشكوك فيها من كرت الشاشة
    // نهاية المقاطع المكتملة تحدد نقطة المتابعة
    let adv = winLen, keep = seq.length; const n = seq.length;
    if (winLen === 30 * SR) {
      let cutAt = -1; for (let i = 1; i < n; i++) if (seq[i] >= TS0 && seq[i - 1] >= TS0) cutAt = i;
      const single = n > 1 && seq[n - 1] >= TS0 && seq[n - 2] < TS0;
      if (cutAt > 0 && !single) { const t = (seq[cutAt - 1] - TS0) * 320; if (t > SR) { adv = t; keep = cutAt; } }
    }
    const text = seq.slice(0, keep).filter(x => x < EOT);
    if (text.length && !(noSpeech > 0.6 && avg < -1)) {
      const at = await align(text.slice(0, 400), ck, cv, L, Math.ceil(adv / 320));
      const ws = toWords(text.slice(0, 400), at, seek / SR); words.push(...ws);
      post({ id, type: 'partial', words: ws });
    }
    seek += Math.max(adv, SR);
  }
  post({ id, type: 'done', words, lang: LANGS[L - 50259] || lang });
}

let canceled = null, queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.type === 'cancel') { canceled = data.id; return; }
  queue = queue.then(async () => {
    try {
      if (data.type === 'load') {
        if (ready !== data.name || data.nogpu) {
          if (enc) { await enc.release(); await dec.release(); enc = dec = null; }
          ort = cpu; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(data.cfg.big ? 8 : 4, navigator.hardwareConcurrency || 1) : 1;
          if (data.wasm) ort.env.wasm.wasmBinary = data.wasm;
          cfg = data.cfg; tokens = []; { const o = cfg.big ? 1 : 0; TRANSCRIBE = 50359 + o; NOTS = 50363 + o; TS0 = 50364 + o; NOSPEECH = 50362 + o; const b = cfg.big ? 128 : 80; if (MB !== b) melBank = bank(MB = b); }
          for (const l of data.tokens.split('\n')) { const i = l.lastIndexOf(' '); if (i < 0) continue; const b = l.slice(0, i); if (/^[A-Za-z0-9+/]+=*$/.test(b)) tokens[+l.slice(i + 1)] = Uint8Array.from(atob(b), c => c.charCodeAt(0)); }
          const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, thr = ort.env.wasm.numThreads; gpu = false;
          if (cfg.big && !data.nogpu && await card(data.soft)) try { // كرت الشاشة يسمع أسرع بكثير. وإذا رفض نرجع للمعالج
            const g = await import('../vendor/ort.webgpu.bundle.min.mjs'); g.env.wasm.numThreads = thr; g.env.wasm.wasmBinary = await (await fetch(new URL('../vendor/ort-gpu.wasm', import.meta.url))).arrayBuffer();
            enc = await g.InferenceSession.create(new Uint8Array(data.enc), { executionProviders: ['webgpu'], graphOptimizationLevel: 'all' }); const y = (await enc.run({ input_features: new g.Tensor('float32', new Float32Array(MB * FRAMES), [1, MB, FRAMES]) })).last_hidden_state.data; if (!y.every(Number.isFinite)) throw new Error('bad output'); ort = g; gpu = true;
          } catch (e) { console.warn('gpu', e.message); enc = null; }
          if (!gpu) { ort = cpu; enc = await ort.InferenceSession.create(new Uint8Array(data.enc), o); } data.enc = null;
          dec = await ort.InferenceSession.create(new Uint8Array(data.dec), o); data.dec = null;
          ready = data.name;
        }
        post({ id: data.id, type: 'done', gpu });
      } else if (data.type === 'run') await transcribe(data);
    } catch (e) { post({ id: data.id, type: 'error', message: String(e?.message || e) }); }
  });
};
