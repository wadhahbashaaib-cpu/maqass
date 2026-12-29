// التصدير: كل إطار يُركَّب بدقته الكاملة ثم يُرمَّز محلياً، بلا رفع وبلا علامة مائية
import * as MB from 'mediabunny';
import { toSrc, S, size, cdur, layout } from './core.js';
import { AC, openInput, seek, sceneSource } from './media.js';
import { Renderer } from './gl.js';
import { readyLuts } from './grade.js';
import { drawTexts, loadFonts } from './text.js';
import { mixdown, schedule, prepareAudio } from './audio.js';

const BPP = { high: .11, max: .19, small: .055 };
export const bitrate = (w, h, fps, q) => Math.round(w * h * Math.min(fps, 40) * BPP[q]);

// إطارات متتابعة لمقطع واحد: فك دقيق عبر WebCodecs مع بديل عبر عنصر الفيديو
async function frames(c, fps, n0, n1, maxSide) {
  const a = S.assets.get(c.asset); if (a.kind === 'image') return { next: async () => ({ src: a.img, w: a.w, h: a.h, still: true }), close() {} };
  const time = n => Math.min(c.out - .001, Math.max(c.in, toSrc(c, n / fps - c.start))), k = Math.min(1, maxSide / Math.max(a.w, a.h));
  if (a.kind === 'scene') { let n = n0; return { next: async () => sceneSource('x' + c.id, a, time(n++), Math.min(a.w, a.h) * k), close() {} }; }
  if (a.wc) {
    const inp = openInput(a.blob), sink = new MB.CanvasSink(await inp.getPrimaryVideoTrack(), { width: Math.round(a.w * k), height: Math.round(a.h * k), fit: 'fill', poolSize: 2 });
    const it = sink.canvasesAtTimestamps((function* () { for (let n = n0; n < n1; n++) yield time(n); })()); let last = null;
    return { next: async () => { const r = await it.next(); if (r.value) last = { src: r.value.canvas, w: a.w, h: a.h }; return last || { w: a.w, h: a.h }; }, close() { it.return?.(); inp.dispose(); } };
  }
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = a.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('تعذّر فتح ' + a.name)); });
  let n = n0; return { next: async () => { await seek(v, time(n++)); return { src: v, w: a.w, h: a.h }; }, close() { v.removeAttribute('src'); v.load(); } };
}

// الحلقات الطويلة تنكتب على القرص أول بأول، بدل ما تمتلئ الذاكرة
async function diskFile(bytes) {
  if (bytes < 12e7) return null; try {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('maqass-export', { create: true }); for await (const n of d.keys()) await d.removeEntry(n).catch(() => {});
    const { quota = 0, usage = 0 } = await navigator.storage.estimate(); if (quota - usage < bytes * 1.15) return null; const f = await d.getFileHandle(`v${Date.now()}.mp4`, { create: true }); return f.createWritable ? { f, w: await f.createWritable(), d } : null;
  } catch { return null; }
}
export async function exportVideo({ short, fps, quality }, prog, signal) {
  layout(); const [W, H] = size(S.p.ratio, short), total = Math.max(1, Math.round(S.dur * fps)), br = bitrate(W, H, fps, quality);
  prog('تجهيز الصوت والخطوط…', 0); await loadFonts(S.p); await readyLuts(S.p); let D3 = null; if (S.p.d3.length) { const m = await import('./three-d.js'); await m.prepare3D(); D3 = new m.Stage3D(); }
  if (typeof VideoEncoder === 'undefined') return record(W, H, fps, br, prog, signal, D3);
  const codec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate: br }); if (!codec) throw new Error('جهازك لا يستطيع الترميز بهذه الدقة، جرّب دقة أقل');
  if (!await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) try { (await import('../vendor/mediabunny-aac-encoder.min.mjs')).registerAacEncoder(); } catch { }
  const acodec = await MB.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }), mix = await mixdown();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const R = new Renderer(cv), tc = document.createElement('canvas'); tc.width = W; tc.height = H; const tx = tc.getContext('2d');
  const est = (br + 192e3) / 8 * S.dur, disk = await diskFile(est); if (!disk && est > 1.7e9) throw new Error('الفيديو كبير ومساحة المتصفح ما تكفي. فضّ مساحة أو قلّل الدقة');
  const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: disk ? false : 'in-memory' }), target: disk ? new MB.StreamTarget(disk.w, { chunked: true }) : new MB.BufferTarget() }), vs = new MB.CanvasSource(cv, { codec, bitrate: br, keyFrameInterval: 2 });
  out.addVideoTrack(vs, { frameRate: fps }); let as; if (acodec) { as = new MB.AudioBufferSource({ codec: acodec, bitrate: 192000 }); out.addAudioTrack(as); }
  const open = new Map(), all = [...S.p.main, ...S.p.overlays].filter(c => S.assets.has(c.asset)); await out.start(); const t0 = performance.now();
  try {
    if (as) await as.add(mix);
    for (let n = 0; n < total; n++) {
      if (signal.aborted) throw new Error('canceled'); const t = n / fps, now = new Map();
      for (const c of all) {
        const e = c.start + cdur(c); if (t < c.start - 1e-6 || t >= e) { if (open.has(c.id) && t >= e) { open.get(c.id).close(); open.delete(c.id); } continue; }
        if (!open.has(c.id)) open.set(c.id, await frames(c, fps, n, Math.ceil(e * fps) + 1, Math.max(W, H) * 1.5)); now.set(c.id, await open.get(c.id).next());
      }
      const any = drawTexts(tx, W, H, t); R.draw(S.p, t, c => now.get(c.id), any ? tc : null, D3?.draw(S.p.d3, t, W, H) ? D3.cv : null); await vs.add(t, 1 / fps);
      if (n % 5 === 0) { const el = (performance.now() - t0) / 1000, left = n > 20 ? el / n * (total - n) : null; prog('تصدير الفيديو…', n / total, left); await new Promise(r => setTimeout(r)); }
    }
    prog('كتابة الملف…', .995); await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); if (disk) { await disk.w.abort().catch(() => {}); await disk.d.removeEntry(disk.f.name).catch(() => {}); } if (e.name === 'QuotaExceededError') throw new Error('امتلأت مساحة المتصفح. فضّ مساحة أو قلّل الدقة'); throw e; } finally { for (const f of open.values()) f.close(); D3?.dispose(); R.g.getExtension('WEBGL_lose_context')?.loseContext(); }
  return { blob: disk ? new Blob([await disk.f.getFile()], { type: 'video/mp4' }) : new Blob([out.target.buffer], { type: 'video/mp4' }), ext: 'mp4', W, H, codec, acodec };
}

// بديل للمتصفحات القديمة: تسجيل بالزمن الحقيقي
async function record(W, H, fps, br, prog, signal, D3) {
  if (typeof MediaRecorder === 'undefined') throw new Error('هذا المتصفح لا يدعم تصدير الفيديو، استخدم Chrome أو Safari حديثاً'); const { syncVideos, previewSource } = await import('./media.js');
  await prepareAudio(); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const R = new Renderer(cv), tc = document.createElement('canvas'); tc.width = W; tc.height = H; const tx = tc.getContext('2d'), dst = AC.createMediaStreamDestination(); await AC.resume();
  const st = cv.captureStream(fps); st.addTrack(dst.stream.getAudioTracks()[0]); const mime = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)), rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: br }), parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const at = AC.currentTime + .1, stop = schedule(AC, dst, 0, at); rec.start(500);
  await new Promise((ok, no) => { const f = () => { const t = Math.max(0, AC.currentTime - at); if (signal.aborted) return no(new Error('canceled')); if (t >= S.dur) return ok(); syncVideos(t, true); const any = drawTexts(tx, W, H, t); R.draw(S.p, t, previewSource, any ? tc : null, D3?.draw(S.p.d3, t, W, H) ? D3.cv : null); prog('تسجيل الفيديو بالزمن الحقيقي، أبقِ الصفحة مفتوحة…', t / S.dur, S.dur - t); requestAnimationFrame(f); }; f(); }).finally(stop);
  await new Promise(ok => { rec.onstop = ok; rec.stop(); }); syncVideos(0, false); const ext = mime.includes('mp4') ? 'mp4' : 'webm'; return { blob: new Blob(parts, { type: 'video/' + ext }), ext, W, H };
}
