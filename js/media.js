// استيراد الملفات، فك الصوت، الصور المصغّرة، ومشغّل المعاينة
import { near, warm, clearScrub } from './scrub.js';
import * as MB from 'mediabunny';
import { toSrc, TIER, S, uid, clamp, cdur, saveAsset, emit } from './core.js';
import { rate } from './key.js';

export const AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, w | 0), height: Math.max(1, h | 0) });
export const openInput = b => new MB.Input({ source: new MB.BlobSource(b), formats: MB.ALL_FORMATS });

function kindOf(f) {
  const t = f.type || '', n = (f.name || '').toLowerCase();
  if (/\.(glb|vrm)$/.test(n)) return 'model'; if (/\.anime\.json$/.test(n)) return 'scene';
  if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(n)) return 'image';
  if (t.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/.test(n)) return 'audio';
  if (t.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v)$/.test(n)) return 'video';
  return null;
}
const videoMeta = url => new Promise((ok, no) => {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'metadata'; const bad = setTimeout(() => no(new Error('timeout')), 15000);
  v.onloadedmetadata = () => { clearTimeout(bad); ok(v); }; v.onerror = () => { clearTimeout(bad); no(new Error('unsupported')); }; v.src = url;
});

let AN = null; export const sceneSource = (key, a, t, short) => ({ src: AN.sceneFrame(key, a, t, short), w: a.w, h: a.h });
export async function importFile(file, extra = {}) {
  const kind = extra.kind || kindOf(file); if (!kind) throw new Error('صيغة غير مدعومة');
  const a = { id: uid(), name: file.name || 'ملف', kind, blob: file, dur: 0, w: 0, h: 0, ...extra };
  a.url = URL.createObjectURL(file);
  if (kind === 'model') { a.dur = 3600; a.hasAudio = false; a.vrm = /\.vrm$/i.test(a.name); if (!a.vrm) await (await import('./three-d.js')).loadModel3(a); S.assets.set(a.id, a); if (!extra.id) saveAsset(a); return a; }
  if (kind === 'scene') { const A = AN = await import('./anime.js'), j = JSON.parse(await file.text()); a.scene = A.check(j.scene); a.w = clamp(+j.w || 1080, 2, 4000); a.h = clamp(+j.h || 1920, 2, 4000); a.dur = a.scene.dur; a.hasAudio = false; a.name = a.scene.title; await A.loadScene(a.scene); S.assets.set(a.id, a); if (!extra.id) saveAsset(a); await thumbs(a); emit('thumbs'); return a; }
  if (kind === 'image') { a.img = await createImageBitmap(file); a.w = a.img.width; a.h = a.img.height; a.dur = 3600; }
  else {
    try {
      const inp = openInput(file), v = await inp.getPrimaryVideoTrack(), au = await inp.getPrimaryAudioTrack();
      if (kind === 'video' && !v && au) a.kind = 'audio';
      a.dur = await inp.computeDuration(); a.hasAudio = !!au;
      if (v) { a.w = await v.getDisplayWidth(); a.h = await v.getDisplayHeight(); a.wc = typeof VideoDecoder !== 'undefined' && await v.canDecode().catch(() => false); }
    } catch { a.dur = 0; }
    if (a.kind === 'video') {
      try { const v = await videoMeta(a.url); if (!a.dur) { a.dur = v.duration; a.hasAudio = true; } if (!a.w) { a.w = v.videoWidth; a.h = v.videoHeight; } }
      catch { if (!a.wc) { URL.revokeObjectURL(a.url); throw new Error('المتصفح لا يستطيع فتح ترميز هذا الفيديو'); } }
    } else { await audioOf(a); if (a.buf) a.dur = a.buf.duration; }
    if (!isFinite(a.dur) || a.dur <= 0) throw new Error('تعذّرت قراءة الملف');
  }
  S.assets.set(a.id, a); if (!extra.id) saveAsset(a);
  thumbs(a).then(() => emit('thumbs')); if (a.kind === 'video') audioOf(a).then(() => emit('thumbs'));
  return a;
}

// ---------- audio ----------
export function audioOf(a) {
  if (a.kind === 'image' || a.kind === 'model' || a.kind === 'scene') return Promise.resolve(null);
  return a.audioP ||= (async () => {
    let buf = null;
    try {
      const t = await openInput(a.blob).getPrimaryAudioTrack(); if (!t) { a.hasAudio = false; return null; }
      if (typeof AudioDecoder === 'undefined' && !/^pcm/.test(await t.getCodec() || '') || !await t.canDecode()) throw 0;
      const sr = await t.getSampleRate(), ch = a.dur > 900 ? 1 : Math.min(2, await t.getNumberOfChannels());
      buf = AC.createBuffer(ch, Math.ceil((a.dur || await t.computeDuration()) * sr) + 1, sr);
      for await (const { buffer: b, timestamp: ts } of new MB.AudioBufferSink(t).buffers()) {
        let o = Math.round(ts * sr);
        for (let c = 0; c < ch; c++) {
          let d = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), at = o; if (at < 0) { d = d.subarray(Math.min(d.length, -at)); at = 0; }
          if (at < buf.length) buf.getChannelData(c).set(d.subarray(0, buf.length - at), at);
        }
      }
    } catch { try { buf = await AC.decodeAudioData(await a.blob.arrayBuffer()); } catch { buf = null; } }
    a.buf = buf; a.hasAudio = !!buf; if (buf) a.env = envelope(buf); return buf;
  })();
}
export const ENV = 0.02; // نافذة الطاقة 20ms
function envelope(b) {
  const n = Math.floor(b.sampleRate * ENV), out = new Float32Array(Math.ceil(b.length / n)), chs = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i));
  for (let i = 0; i < out.length; i++) { let e = 0, k = 0; for (const d of chs) for (let j = i * n; j < Math.min((i + 1) * n, d.length); j += 2) { e += d[j] * d[j]; k++; } out[i] = Math.sqrt(e / (k || 1)); }
  return out;
}
export async function mono16k(a) {
  const b = await audioOf(a); if (!b) return null;
  const o = new OfflineAudioContext(1, Math.ceil(b.duration * 16000), 16000), s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start();
  return (await o.startRendering()).getChannelData(0).slice();
}

// ---------- thumbnails ----------
async function thumbs(a) {
  if (a.kind === 'audio') return; const H = 96;
  if (a.kind === 'image') { const c = canvas(H * a.w / a.h, H); c.getContext('2d').drawImage(a.img, 0, 0, c.width, H); a.thumbs = [c]; a.thumbStep = 1e9; return; }
  const n = clamp(Math.ceil(a.dur / 1.5), 1, 48), step = a.dur / n, w = Math.round(H * a.w / a.h); a.thumbs = []; a.thumbStep = step;
  const ts = [...Array(n)].map((_, i) => i * step + Math.min(.05, step / 2));
  if (a.kind === 'scene') { for (const t of ts) { const c = canvas(w, H); AN.drawScene(c.getContext('2d'), a.scene, t, c.width, c.height); a.thumbs.push(c); } return; }
  const push = src => { const c = canvas(w, H); c.getContext('2d').drawImage(src, 0, 0, w, H); a.thumbs.push(c); if (a.thumbs.length % 8 === 1) emit('thumbs'); };
  try {
    if (!a.wc) throw 0; const sink = new MB.CanvasSink(await openInput(a.blob).getPrimaryVideoTrack(), { width: w, height: H, fit: 'fill', poolSize: 1 });
    for await (const r of sink.canvasesAtTimestamps(ts)) push(r ? r.canvas : a.thumbs.at(-1) || canvas(w, H));
  } catch { try { const v = await videoMeta(a.url); v.preload = 'auto'; for (const t of ts.slice(a.thumbs.length)) { await seek(v, t); push(v); } v.removeAttribute('src'); v.load(); } catch { } }
}
export const seek = (v, t) => new Promise(ok => { const done = () => { clearTimeout(k); v.removeEventListener('seeked', done); ok(); }, k = setTimeout(done, 3000); v.addEventListener('seeked', done); v.currentTime = t; });

// ---------- preview video pool ----------
// كل مقطع نشط يحجز عنصر فيديو، والمقطع التالي يُجهَّز مسبقاً حتى لا تتقطع القصات
const pool = []; let redraw = () => {};
export const onFrame = f => redraw = f;
function take(clip, a, busy) {
  let e = pool.find(p => p.clip === clip.id); if (e) return e;
  e = pool.find(p => p.asset === a.id && !busy.has(p.clip));
  if (!e && pool.length >= 5) { e = pool.find(p => !busy.has(p.clip)); if (e) { e.v.pause(); e.asset = a.id; e.v.src = a.url; } }
  if (!e) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = a.url;
    v.addEventListener('seeked', () => redraw()); v.addEventListener('loadeddata', () => redraw()); e = { v, asset: a.id }; pool.push(e);
  }
  e.clip = clip.id; return e;
}
export function syncVideos(t, playing) {
  const { main, overlays } = S.p, all = [...main, ...overlays].filter(c => S.assets.get(c.asset)?.kind === 'video');
  const act = all.filter(c => t >= c.start - 1e-4 && t < c.start + cdur(c)), soon = playing ? all.filter(c => c.start > t && c.start < t + 1.2).slice(0, 2) : [];
  const busy = new Set([...act, ...soon].map(c => c.id));
  for (const p of pool) if (!busy.has(p.clip) && !p.v.paused) p.v.pause();
  for (const c of act) {
    const { v } = take(c, S.assets.get(c.asset), busy), to = toSrc(c, t - c.start), d = to - v.currentTime;
    if (playing) {
      if (v.paused) { if (Math.abs(d) > .06) v.currentTime = to; v.play().catch(() => {}); }
      else if (Math.abs(d) > .35 && !v.seeking) v.currentTime = to + .05;
      v.playbackRate = clamp(rate(c, t - c.start) * (Math.abs(d) > .03 ? 1 + clamp(d * 1.5, -.25, .25) : 1), .0625, 16);
    } else { if (!v.paused) v.pause(); if (Math.abs(d) > .008 && !v.seeking) v.currentTime = to; else if (Math.abs(d) > .008 && !v.again) { v.again = true; v.addEventListener('seeked', () => { v.again = false; syncVideos(S.t, S.playing); }, { once: true }); } }
  }
  for (const c of soon) { const { v } = take(c, S.assets.get(c.asset), busy); if (!v.paused) v.pause(); if (Math.abs(v.currentTime - c.in) > .03 && !v.seeking) v.currentTime = c.in; }
}
export function previewSource(c) {
  const a = S.assets.get(c.asset); if (!a) return null; if (a.kind === 'image') { const L = c.live, ok = k => !!S.assets.get(k)?.img; return { src: L && (!L.of || L.of === c.asset) && ok(L.asset) && ok(L.plate) && (!L.cut || ok(L.cut)) && a.thumbs?.[0] || a.img, w: a.w, h: a.h, still: true }; } // الرسمة الحية تنرسم من طبقاتها، فما نرسل صورتها الكاملة لكرت الشاشة على الفاضي
  if (a.kind === 'scene') return sceneSource(c.id, a, clamp(toSrc(c, S.t - c.start), c.in, c.out - .001), S.playing ? (Math.min(1080, TIER.src * 2 / 3)) : TIER.src);
  const e = pool.find(p => p.clip === c.id), at = toSrc(c, S.t - c.start); if (!S.playing) { warm(a, at, openInput, redraw); if (!e || e.v.readyState < 2 || e.v.seeking || Math.abs(e.v.currentTime - at) > .1) { const f = near(a, at); if (f) return { src: f.b, w: a.w, h: a.h, stamp: f.t }; } }
  if (!e || e.v.readyState < 2 || e.v.seeking && !S.playing) return { w: a.w, h: a.h };
  return { src: e.v, w: a.w, h: a.h };
}
export const clearPool = () => { clearScrub(); for (const p of pool) { p.v.pause(); p.v.removeAttribute('src'); p.v.load(); } pool.length = 0; };
