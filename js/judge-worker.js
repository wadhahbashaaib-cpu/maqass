// عين مقص: يلقى الوجوه ويقيس وضوحها، ويعرف هل هذا نفس البطل. كله على جهازك
import * as ort from '../vendor/ort.wasm.bundle.min.mjs';
import { packed } from './unpack.js';
const S = {}; let ready;
const get = async u => { const box = await caches.open('maqass-tts').catch(() => null), kept = await box?.match(u).catch(() => null), r = kept || await fetch(u); if (!r.ok) throw new Error('تعذّر تحميل عين مقص'); const b = new Uint8Array(await r.arrayBuffer()); if (!kept) await box?.put(u, new Response(b)).catch(() => {}); return b; };
const O = { executionProviders: ['wasm'], logSeverityLevel: 3 };
async function net(k, base) { if (S[k]) return S[k]; if (k === 'same') return S.same = await packed(ort, get, base + 'same/same', O); return S[k] = await ort.InferenceSession.create(await get(`${base}alive/${k}.onnx`), O); }
const px = (im, w, h, b = [0, 0, im.width, im.height]) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, ...b, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
const tens = (d, w, h, M, D) => { const n = w * h, x = new Float32Array(3 * n); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (d[i * 4 + c] / 255 - M[c]) / D[c]; return new ort.Tensor('float32', x, [1, 3, h, w]); };
const run = async (s, x) => (await s.run({ [s.inputNames[0]]: x }))[s.outputNames[0]];
async function boxes(s, im, th) {
  const k = 640 / Math.max(im.width, im.height), w = Math.max(32, Math.round(im.width * k / 32) * 32), h = Math.max(32, Math.round(im.height * k / 32) * 32), o = await run(s, tens(px(im, w, h), w, h, [0, 0, 0], [1, 1, 1])), n = o.dims[2], d = o.data, l = []; for (let i = 0; i < n; i++) if (d[4 * n + i] > th) l.push({ x: d[i] / w, y: d[n + i] / h, w: d[2 * n + i] / w, h: d[3 * n + i] / h, p: d[4 * n + i] });
  return l.sort((a, b) => b.p - a.p).reduce((r, a) => { if (!r.some(b => Math.abs(a.x - b.x) < Math.max(a.w, b.w) * .5 && Math.abs(a.y - b.y) < Math.max(a.h, b.h) * .5)) r.push(a); return r; }, []);
}
function crisp(im, f) { // وضوح الوجه: قوة الحواف داخله
  const N = 96, d = px(im, N, N, [(f.x - f.w / 2) * im.width, (f.y - f.h / 2) * im.height, f.w * im.width, f.h * im.height]), L = i => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; let e = 0; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; e += Math.abs(4 * L(i) - L(i - 1) - L(i + 1) - L(i - N) - L(i + N)); } return e / (N * N);
}
const hair = (im, f) => { const d = px(im, 12, 6, [(f.x - f.w * .4) * im.width, Math.max(0, (f.y - f.h * .85) * im.height), f.w * .8 * im.width, f.h * .35 * im.height]), l = [[], [], []]; for (let i = 0; i < 72; i++) for (let k = 0; k < 3; k++) l[k].push(d[i * 4 + k]); return l.map(a => a.sort((x, y) => x - y)[36]); };
function seam(im) { // خط عمودي قاطع الرسمة كلها: يعني الرسّام قسمها لوحتين
  const W = 384, H = 96, d = px(im, W, H), L = (x, y) => { const i = (y * W + x) * 4; return d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; }; let best = 0; for (let x = W * .2 | 0; x < W * .8; x++) { let n = 0; for (let y = 0; y < H; y++) if (Math.max(Math.abs(L(x + 1, y) - L(x - 1, y)), Math.abs(L(x + 2, y) - L(x, y))) > 9) n++; best = Math.max(best, n / H); } return best;
}
self.onmessage = async ({ data: { id, im, base, wasm, face } }) => { try {
  ready ||= (ort.env.wasm.wasmBinary = wasm, ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1, ort.env.wasm.proxy = false, 1);
  const F = (await boxes(await net('face', base), im, .35)).filter(f => f.h > .03).slice(0, 5), E = F.length ? await boxes(await net('eye', base), im, .22) : [];
  const out = F.map(f => ({ ...f, eyes: E.filter(e => Math.abs(e.x - f.x) < f.w * .55 && Math.abs(e.y - f.y) < f.h * .55 && e.w < f.w * .6).slice(0, 2).length, crisp: crisp(im, f), hair: hair(im, f) }));
  if (face) for (const f of out.slice(0, 3)) { const W = im.width, H = im.height, s = Math.max(f.w * W, f.h * H), x0 = Math.max(0, f.x * W - s * 1.6), y0 = Math.max(0, f.y * H - s * 1.1), x1 = Math.min(W, f.x * W + s * 1.6), y1 = Math.min(H, f.y * H + s * 2.2), v = (await run(await net('same', base), tens(px(im, 384, 384, [x0, y0, x1 - x0, y1 - y0]), 384, 384, [.48145466, .4578275, .40821073], [.26862954, .26130258, .27577711]))).data; let n = 0; for (const q of v) n += q * q; n = Math.sqrt(n); f.id = Float32Array.from(v, q => q / n); }
  out.seam = seam(im); self.postMessage({ id, faces: out, seam: out.seam });
} catch (e) { self.postMessage({ id, error: e.message || String(e) }); } };
