// تحسين خطوط الأنيميشن: Real-ESRGAN للأنمي، قطعة قطعة، تكبير ×4
import * as ort from '../vendor/ort.wasm.bundle.min.mjs';
let s; self.onmessage = async ({ data: m }) => { try {
  if (!s) { ort.env.wasm.wasmBinary = m.wasm; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.wasm.proxy = false; s = await ort.InferenceSession.create(new Uint8Array(await (await fetch(m.url)).arrayBuffer()), { executionProviders: ['wasm'] }); }
  const { w, h, rgba } = m, T = 176, P = 8, o = new OffscreenCanvas(w * 4, h * 4), g = o.getContext('2d'), nx = Math.ceil(w / T), ny = Math.ceil(h / T); let k = 0;
  for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) { // كل قطعة معها هامش حتى ما تبان الحدود
    const x0 = tx * T, y0 = ty * T, tw = Math.min(T, w - x0), th = Math.min(T, h - y0), W = tw + P * 2, H = th + P * 2, x = new Float32Array(3 * W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = (Math.min(h - 1, Math.max(0, y0 + j - P)) * w + Math.min(w - 1, Math.max(0, x0 + i - P))) * 4; for (let c = 0; c < 3; c++) x[c * W * H + j * W + i] = rgba[q + c] / 255; }
    const y = (await s.run({ x: new ort.Tensor('float32', x, [1, 3, H, W]) })).y.data, L = W * 4, A = L * H * 4, I = new ImageData(tw * 4, th * 4);
    for (let j = 0; j < th * 4; j++) for (let i = 0; i < tw * 4; i++) { const a = (j * tw * 4 + i) * 4, b = (j + P * 4) * L + i + P * 4; for (let c = 0; c < 3; c++) I.data[a + c] = y[c * A + b] * 255; I.data[a + 3] = 255; }
    g.putImageData(I, x0 * 4, y0 * 4); self.postMessage({ p: ++k / (nx * ny) });
  }
  const b = o.transferToImageBitmap(); self.postMessage({ img: b }, [b]);
} catch (e) { self.postMessage({ error: e.message || String(e) }); } };
