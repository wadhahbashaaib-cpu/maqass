// نطق النص على الجهاز: Supertonic 3 (ONNX)، 31 لغة منها العربية، 10 أصوات
import * as ort from '../vendor/ort.wasm.bundle.min.mjs';
const post = (m, t) => self.postMessage(m, t || []), F = ['duration_predictor.onnx', 'text_encoder.onnx', 'vector_estimator.onnx', 'vocoder.onnx', 'unicode_indexer.bin', 'voice.bin'], SIZE = 145287515;
let ready, dp, te, ve, vo, ix, vs; const SR = 44100, CH = 512 * 6, LD = 24 * 6;
async function load(id, base, wasm) {
  ort.env.wasm.wasmBinary = wasm; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.wasm.proxy = false; let got = 0, last = 0;
  const box = await caches.open('maqass-tts').catch(() => null);
  const get = async f => { const kept = await box?.match(base + f).catch(() => null), r = kept || await fetch(base + f); if (!r.ok) throw new Error('تعذّر تحميل الصوت'); const rd = r.body.getReader(), p = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; p.push(value); n += value.length; got += value.length; if (got - last > 1e6) { last = got; post({ id, type: 'load', p: Math.min(1, got / SIZE) }); } } const o = new Uint8Array(n); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } if (!kept) await box?.put(base + f, new Response(o)).catch(() => {}); return o; }; // نحفظها في المتصفح فتشتغل بعدها بلا إنترنت
  const b = []; for (const f of F) b.push(await get(f)); post({ id, type: 'load', p: 1 }); const mk = x => ort.InferenceSession.create(x, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  dp = await mk(b[0]); te = await mk(b[1]); ve = await mk(b[2]); vo = await mk(b[3]); ix = new Int32Array(b[4].buffer); vs = new Float32Array(b[5].buffer, 48);
}
const clean = (t, l) => { t = t.normalize('NFKD').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/[–‑—]/g, '-').replace(/[_[\]|/#→←«»]/g, ' ').replace(/[“”]/g, '"').replace(/[‘’´`]/g, "'").replace(/\s+([,.!?;:،؟؛])/g, '$1').replace(/\s+/g, ' ').trim(); if (!/[.!?;:,'")،؟؛…]$/.test(t)) t += '.'; return `<${l}>${t}</${l}>`; };
function chunks(t) { const o = []; for (const s of t.split(/(?<=[.!?؟…\n])\s+|\n+/)) { let r = s.trim(); while (r.length > 220) { let k = Math.max(r.lastIndexOf('،', 220), r.lastIndexOf(',', 220)); if (k < 60) k = r.lastIndexOf(' ', 220); if (k < 60) k = 220; o.push(r.slice(0, k + 1)); r = r.slice(k + 1).trim(); } if (!r) continue; if (o.length && o.at(-1).length + r.length < 160) o[o.length - 1] += ' ' + r; else o.push(r); } return o; }
let seed = 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + .5) / 4294967296; };
const style = (o, n, v, mix) => { const a = vs.slice(o + v * n, o + (v + 1) * n); if (mix) { const [b, r] = mix; for (let i = 0; i < n; i++) a[i] += (vs[o + b * n + i] - a[i]) * r; } return a; }; // صوت واحد أو خليط من صوتين
async function one(text, lang, v, steps, speed, mix) {
  const s = clean(text, lang), n = s.length, T = (d, s) => new ort.Tensor('float32', d, s), ids = new BigInt64Array(n); for (let i = 0; i < n; i++) ids[i] = BigInt(Math.max(0, ix[s.charCodeAt(i)]));
  const tid = new ort.Tensor('int64', ids, [1, n]), tm = T(new Float32Array(n).fill(1), [1, 1, n]), st = T(style(0, 12800, v, mix), [1, 50, 256]), sd = T(style(128000, 128, v, mix), [1, 8, 16]);
  const dur = (await dp.run({ text_ids: tid, style_dp: sd, text_mask: tm })).duration.data[0] / speed, emb = (await te.run({ text_ids: tid, style_ttl: st, text_mask: tm })).text_emb, L = Math.ceil(dur * SR / CH), lm = T(new Float32Array(L).fill(1), [1, 1, L]); let x = new Float32Array(LD * L); for (let i = 0; i < x.length; i++) x[i] = Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283185 * rnd());
  for (let k = 0; k < steps; k++) x = (await ve.run({ noisy_latent: T(x, [1, LD, L]), text_emb: emb, style_ttl: st, text_mask: tm, latent_mask: lm, total_step: T(new Float32Array([steps]), [1]), current_step: T(new Float32Array([k]), [1]) })).denoised_latent.data;
  return (await vo.run({ latent: T(x, [1, LD, L]) })).wav_tts.data.slice(0, Math.floor(dur * SR));
}
self.onmessage = async ({ data: m }) => { try {
  await (ready ||= load(m.id, m.base, m.wasm).catch(e => { ready = null; throw e; })); const c = chunks(m.text), out = []; seed = 7 + m.voice + (m.take || 0) * 101; const t0 = performance.now(); for (let i = 0; i < c.length; i++) { out.push(await one(c[i], m.lang, m.voice, m.steps || 8, m.speed || 1.05, m.mix)); if (i < c.length - 1) out.push(new Float32Array(SR * (/[؟?]$/.test(c[i]) ? .3 : /[…]$/.test(c[i]) ? .42 : .24) * (.85 + .3 * rnd()) | 0)); post({ id: m.id, type: 'say', p: (i + 1) / c.length }); }
  const n = out.reduce((a, x) => a + x.length, 0), pcm = new Float32Array(n); let i = 0; for (const x of out) { pcm.set(x, i); i += x.length; } post({ id: m.id, type: 'done', pcm, sr: SR, ms: performance.now() - t0 }, [pcm.buffer]);
} catch (e) { post({ id: m.id, type: 'error', message: e.message || String(e) }); } };
