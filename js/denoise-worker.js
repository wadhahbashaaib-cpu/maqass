// عزل الضجيج: RNNoise على الجهاز، 48 كيلوهرتز، إطار 480 عينة
import { Rnnoise } from '../vendor/rnnoise.mjs';
let lib; self.onmessage = async ({ data: { id, pcm } }) => { try {
  lib ||= await Rnnoise.load(); const st = lib.createDenoiseState(), F = lib.frameSize, n = pcm.length, D = F * 2, out = new Float32Array(n), f = new Float32Array(F); let last = 0; // العازل يؤخّر الصوت إطارين فنعوّضها
  for (let i = 0; i < n + D; i += F) { for (let j = 0; j < F; j++) f[j] = (pcm[i + j] || 0) * 32768; st.processFrame(f); for (let j = 0; j < F; j++) { const k = i + j - D; if (k >= 0 && k < n) out[k] = f[j] / 32768; } if (i - last > 480000) { last = i; self.postMessage({ id, p: i / n }); } }
  st.destroy(); self.postMessage({ id, out }, [out.buffer]);
} catch (e) { self.postMessage({ id, error: e.message || String(e) }); } };
