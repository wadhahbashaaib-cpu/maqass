// المزج الصوتي: نفس الرسم البياني للمعاينة الحية والتصدير
import { toSrc, S, clamp, cdur, uid } from './core.js';
import { kTime, val } from './key.js';
import { AC, ENV, audioOf } from './media.js';

// ---------- تغيير السرعة مع ثبات طبقة الصوت (WSOLA) ----------
const cache = new Map();
function stretched(a, c) {
  const B0 = c.clean && a.clean || a.buf, k = [a.id, c.clean && a.clean ? 1 : 0, c.in.toFixed(3), c.out.toFixed(3), c.speed, c.ramp ? JSON.stringify(c.ramp) : ''].join('|'); if (cache.has(k)) return cache.get(k);
  const b = B0, sr = b.sampleRate, i0 = Math.floor(c.in * sr), i1 = Math.min(b.length, Math.floor(c.out * sr)), n = Math.max(1, Math.floor(cdur(c) * sr)), out = AC.createBuffer(b.numberOfChannels, n, sr);
  const F = Math.floor(sr * .04), hs = F >> 1, R = Math.floor(sr * .012), src = [...Array(b.numberOfChannels)].map((_, i) => b.getChannelData(i).subarray(i0, i1)), dst = src.map((_, i) => out.getChannelData(i)), x = src[0], win = Float32Array.from({ length: F }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / F));
  let prev = 0;
  for (let o = 0; o < n; o += hs) {
    const want = Math.max(0, Math.floor((toSrc(c, (o + hs) / sr) - c.in) * sr) - hs); let best = want; // نطابق وسط النافذة، فيبقى الصوت مع الصورة حتى في البطيء
    if (o) { const ref = prev + hs; let bs = -Infinity; for (let d = -R; d <= R; d += 6) { const q = want + d; if (q < 0 || q + hs >= x.length || ref + hs >= x.length) continue; let s = 0; for (let j = 0; j < hs; j += 8) s += x[q + j] * x[ref + j]; if (s > bs) { bs = s; best = q; } } }
    prev = best; for (let ch = 0; ch < src.length; ch++) for (let j = 0; j < F && o + j < n; j++) dst[ch][o + j] += (src[ch][best + j] || 0) * (o === 0 && j < hs ? 1 : win[j]);
  }
  if (cache.size > 40) cache.delete(cache.keys().next().value); cache.set(k, out); return out;
}

export const stretch = (buf, speed) => stretched({ id: uid(), buf }, { in: 0, out: buf.duration, speed });

// ---------- خفض الموسيقى تلقائياً تحت الكلام ----------
const STEP = .04;
function speechMap() {
  const n = Math.ceil(S.dur / STEP) + 2, m = new Float32Array(n);
  for (const c of [...S.p.main, ...S.p.audios.filter(x => x.role === 'voice')]) { const e = S.assets.get(c.asset)?.env; if (!e || !c.vol) continue; for (let i = Math.floor(c.start / STEP), z = (c.start + cdur(c)) / STEP; i < z && i < n; i++) if (e[Math.floor(toSrc(c, i * STEP - c.start) / ENV)] > .02) m[i] = 1; }
  let h = 0; for (let i = n - 1; i >= 0; i--) { h = m[i] ? 8 : h - 1; if (h > 0) m[i] = 1; } h = 0; for (let i = 0; i < n; i++) { h = m[i] ? 14 : h - 1; if (h > 0) m[i] = 1; }
  let v = 0; for (let i = 0; i < n; i++) m[i] = v += (m[i] - v) * .22; return m;
}

export async function prepareAudio() { await Promise.all([...new Set([...S.p.main, ...S.p.overlays, ...S.p.audios].map(c => c.asset))].map(id => S.assets.get(id)).filter(Boolean).map(audioOf)); await cleanUp(); }
export async function cleanUp(prog) { for (const id of new Set([...S.p.main, ...S.p.overlays, ...S.p.audios].filter(c => c.clean).map(c => c.asset))) { const a = S.assets.get(id); if (a?.buf && !a.clean) await (await import('./lab.js')).cleanAsset(a, prog); } }

export async function mainMix() { await prepareAudio(); const o = new OfflineAudioContext(1, Math.max(1, Math.ceil((S.mainEnd || S.dur) * 48000)), 48000); schedule(o, o.destination, 0, 0, true); return o.startRendering(); } // صوت الفيديو وحده
export function schedule(ctx, dest, from, at, only) {
  const nodes = [], duck = S.p.duck && S.p.audios.some(c => c.role === 'music') ? speechMap() : null, bus = ctx.createDynamicsCompressor();
  bus.threshold.value = -3; bus.knee.value = 3; bus.ratio.value = 12; bus.attack.value = .003; bus.release.value = .12; { const g = ctx.createGain(); g.gain.value = .9; bus.connect(g); g.connect(dest); }
  const { main } = S.p;
  const add = (c, xin, xout) => {
    const a = S.assets.get(c.asset), d = cdur(c); if (!a?.buf || c.vol <= 0 && !c.kf?.vol) return; const s0 = Math.max(from, c.start), end = Math.min(c.start + d, S.dur || 1e9); if (end - s0 < .005) return;
    const src = ctx.createBufferSource(), lt = s0 - c.start, len = end - s0; let raw; src.buffer = (raw = c.speed === 1 && !c.ramp) ? c.clean && a.clean || a.buf : stretched(a, c);
    const off = raw ? c.in + lt : lt, g = ctx.createGain(), when = at + s0 - from, fi = Math.max(c.fadeIn, xin, .004), fo = Math.max(c.fadeOut, xout, .004);
    // منحنى الصوت: التلاشي + تقاطع الانتقال + الخفض التلقائي
    const n = Math.max(2, Math.ceil(len / .01) + 1), cv = new Float32Array(Math.min(n, 60000)), md = c.role === 'music' && duck;
    for (let i = 0; i < cv.length; i++) { const x = lt + len * i / (cv.length - 1); const T = c.start + x; let v = (c.kf?.vol ? Math.max(0, val(c.kf.vol, kTime(c, T))) : c.vol) * Math.sin(Math.PI / 2 * clamp(Math.min(x / fi, (d - x) / fo), 0, 1)); if (md) v *= 1 - .72 * (duck[Math.floor((c.start + x) / STEP)] || 0); cv[i] = v; }
    g.gain.value = 0; g.gain.setValueCurveAtTime(cv, when, len);
    let tail = src; if (c.enh) { const f = (type, fr, q, gn) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; if (gn) b.gain.value = gn; tail.connect(b); tail = b; }; f('highpass', 85, .7); f('peaking', 300, 1, -2.5); f('peaking', 3200, .9, 4); f('highshelf', 9000, .7, 1.5); const k = ctx.createDynamicsCompressor(); k.threshold.value = -26; k.ratio.value = 3.5; const mk = ctx.createGain(); mk.gain.value = 1.25; tail.connect(k); k.connect(mk); tail = mk; }
    if (c.eq?.some(v => v)) [['lowshelf', 180, .7], ['peaking', 1100, .8], ['highshelf', 5200, .7]].forEach(([ty, fr, q], i) => { const b = ctx.createBiquadFilter(); b.type = ty; b.frequency.value = fr; b.Q.value = q; b.gain.value = c.eq[i]; tail.connect(b); tail = b; });
    tail.connect(g); if (c.pan || c.kf?.pan) { const pn = ctx.createStereoPanner(); if (c.kf?.pan) { const m = Math.max(2, Math.min(4000, Math.ceil(len / .02))), pv = new Float32Array(m); for (let i = 0; i < m; i++) pv[i] = clamp(val(c.kf.pan, kTime(c, s0 + len * i / (m - 1))), -1, 1); pn.pan.setValueCurveAtTime(pv, when, len); } else pn.pan.value = c.pan; g.connect(pn); pn.connect(bus); } else g.connect(bus); src.start(when, off, len + .01); nodes.push(src);
  };
  main.forEach((c, i) => add(c, i ? main[i - 1].td : 0, c.td)); if (!only) S.p.overlays.forEach(c => add(c, 0, 0)); if (!only) S.p.audios.forEach(c => add(c, 0, 0));
  return () => { for (const n of nodes) try { n.stop(); n.disconnect(); } catch { } bus.disconnect(); };
}
export async function mixdown(rate = 48000) {
  await prepareAudio(); const o = new OfflineAudioContext(2, Math.max(1, Math.ceil(S.dur * rate)), rate); schedule(o, o.destination, 0, 0); return o.startRendering();
}
export function wav(b) {
  const n = b.length, ch = b.numberOfChannels, v = new DataView(new ArrayBuffer(44 + n * ch * 2)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = [...Array(ch)].map((_, i) => b.getChannelData(i)); let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++, o += 2) v.setInt16(o, clamp(d[c][i], -1, 1) * 32767, true); return new Blob([v.buffer], { type: 'audio/wav' });
}

// ---------- مكتبة مولّدة برمجياً: مؤثرات وموسيقى خالية من الحقوق ----------
const synth = async (len, f) => { const o = new OfflineAudioContext(2, Math.ceil(len * 44100), 44100); await f(o, o.destination); const b = await o.startRendering(); let m = 0; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) m = Math.max(m, Math.abs(v)); if (m) for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .85 / m; } return wav(b); };
const noiseBuf = (o, l) => { const b = o.createBuffer(1, l * o.sampleRate, o.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
const env = (o, pts) => { const g = o.createGain(); g.gain.setValueAtTime(pts[0][1], 0); for (const [t, v] of pts) g.gain.linearRampToValueAtTime(v, t); return g; };
const osc = (o, d, type, f, t, l, v = .5, f2) => { const s = o.createOscillator(), g = o.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2) s.frequency.exponentialRampToValueAtTime(f2, t + l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + l); s.connect(g).connect(d); s.start(t); s.stop(t + l + .02); };
const hiss = (o, d, type, f1, f2, q, l, pts) => { const s = o.createBufferSource(), b = o.createBiquadFilter(), g = env(o, pts); s.buffer = noiseBuf(o, l); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f1, 0); b.frequency.exponentialRampToValueAtTime(f2, l); s.connect(b).connect(g).connect(d); s.start(); };
export const SFX = {
  whoosh: ['ووش', .6, (o, d) => hiss(o, d, 'bandpass', 300, 3800, 1.2, .6, [[0, 0], [.3, 1], [.6, 0]])],
  swish: ['خاطف', .3, (o, d) => hiss(o, d, 'bandpass', 5200, 900, 1.6, .3, [[0, 0], [.08, 1], [.3, 0]])],
  riser: ['تصاعد', 2, (o, d) => { hiss(o, d, 'bandpass', 250, 7000, 3, 2, [[0, 0], [1.9, 1], [2, 0]]); osc(o, d, 'sawtooth', 110, 0, 2, .05, 880); }],
  boom: ['انفجار عميق', 1.8, (o, d) => { osc(o, d, 'sine', 120, 0, 1.7, 1, 28); hiss(o, d, 'lowpass', 900, 60, .7, 1, [[0, .7], [.05, .5], [1, 0]]); }],
  pop: ['فرقعة', .16, (o, d) => osc(o, d, 'sine', 320, 0, .13, 1, 1250)],
  click: ['نقرة', .08, (o, d) => { osc(o, d, 'square', 2200, 0, .02, .5); hiss(o, d, 'highpass', 3000, 5000, .7, .08, [[0, .5], [.02, 0], [.08, 0]]); }],
  ding: ['تنبيه', 1.6, (o, d) => [1, 2.01, 3.02, 5.4].forEach((k, i) => osc(o, d, 'sine', 1046 * k, 0, 1.5 / (i + 1), .5 / (i + 1)))],
  success: ['نجاح', 1.1, (o, d) => [523, 659, 784, 1046].forEach((f, i) => osc(o, d, 'triangle', f, i * .1, .6, .5))],
  error: ['خطأ', .5, (o, d) => [0, .2].forEach(t => osc(o, d, 'sawtooth', 160, t, .17, .5, 140))],
  shutter: ['كاميرا', .25, (o, d) => { hiss(o, d, 'highpass', 2500, 4000, .7, .25, [[0, 1], [.03, 0], [.1, 0], [.11, .8], [.17, 0], [.25, 0]]); }],
  glitch: ['تشويش', .5, (o, d) => { for (let i = 0; i < 14; i++) osc(o, d, 'square', 80 + Math.random() * 3200, i * .034, .03, .4); }],
  rain: ['مطر', 12, (o, d) => { hiss(o, d, 'highpass', 1400, 1400, .5, 12, [[0, .16], [12, .16]]); hiss(o, d, 'lowpass', 420, 420, .5, 12, [[0, .22], [12, .22]]); for (let i = 0; i < 170; i++) { const t = Math.random() * 11.9; osc(o, d, 'sine', 900 + Math.random() * 2400, t, .035, .02 + Math.random() * .05, 500); } }],
  wind: ['ريح', 12, (o, d) => { hiss(o, d, 'bandpass', 260, 420, .8, 12, [[0, .35], [2.5, .8], [5, .3], [8, .9], [10.5, .4], [12, .35]]); hiss(o, d, 'bandpass', 700, 520, 3, 12, [[0, .05], [3, .3], [6, .06], [8.6, .34], [12, .05]]); }],
  sea: ['بحر', 12, (o, d) => { hiss(o, d, 'lowpass', 520, 520, .5, 12, [[0, .25], [2, .8], [4.4, .22], [7.6, .9], [10.2, .25], [12, .25]]); hiss(o, d, 'highpass', 2400, 1800, .5, 12, [[0, .02], [2.4, .2], [4.6, .02], [8, .24], [10.6, .02], [12, .02]]); }],
  heart: ['نبض', 1, (o, d) => [0, .28].forEach((t, i) => osc(o, d, 'sine', 90, t, .24, 1 - i * .3, 38))]
};
const mtof = m => 440 * 2 ** ((m - 69) / 12);
export const MUSIC = {
  lofi: ['هادئ لو-فاي', 78, [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 65]], 'triangle', 'lofi'],
  drive: ['حماسي', 124, [[57, 64, 69], [53, 60, 65], [60, 64, 67], [55, 62, 67]], 'sawtooth', 'house'],
  oud: ['شرقي', 96, [[50, 57, 62], [51, 58, 63], [50, 57, 62], [48, 55, 60]], 'triangle', 'maqsum'],
  cine: ['ملهم', 88, [[52, 59, 64, 67], [48, 55, 60, 64], [55, 59, 62, 67], [50, 57, 62, 66]], 'sine', 'pad']
};
export function makeMusic(key, len) {
  const [, bpm, ch, type, kind] = MUSIC[key], B = 60 / bpm;
  return synth(len, (o, d) => {
    const lp = o.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'lofi' ? 1700 : kind === 'house' ? 2600 : 4200; lp.connect(d);
    const nb = noiseBuf(o, .3), hit = (t, f, l, v) => { const s = o.createBufferSource(), b = o.createBiquadFilter(), g = o.createGain(); s.buffer = nb; b.type = f > 5000 ? 'highpass' : 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(b).connect(g).connect(d); s.start(t, 0, l); };
    const kick = (t, v = .9) => osc(o, d, 'sine', 140, t, .28, v, 42), HJ = [0, 1, 4, 5, 7, 8, 10, 12, 10, 8, 7, 5, 4, 1, 0, -2];
    for (let i = 0, t = 0; t < len; i++, t = i * B) {
      const bar = Math.floor(i / 4), b = i % 4, c = ch[bar % ch.length]; if (len - t < .05) break;
      if (b === 0) for (const n of c) { const s = o.createOscillator(), g = o.createGain(); s.type = type; s.frequency.value = mtof(n); s.detune.value = Math.random() * 8 - 4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'house' ? .05 : .1, t + (kind === 'pad' ? B : .06)); g.gain.linearRampToValueAtTime(0, t + B * 4.1); s.connect(g).connect(lp); s.start(t); s.stop(t + B * 4.2); }
      if (b % 2 === 0 || kind === 'house') osc(o, d, 'sine', mtof(c[0] - 12), t + (kind === 'house' ? B / 2 : 0), B * .8, .4);
      if (kind === 'lofi') { if (b === 0 || b === 2) kick(t); if (b === 2) kick(t + B * .5, .5); if (b % 2) hit(t, 1700, .16, .5); hit(t, 8000, .04, .14); hit(t + B * .56, 8000, .04, .09); if (i % 3 === 0) osc(o, lp, 'sine', mtof(c[(i * 7) % c.length] + 24), t + B / 2, .9, .12); }
      if (kind === 'house') { kick(t); if (b % 2) hit(t, 1900, .14, .55); hit(t + B / 2, 9000, .06, .25); for (let k = 0; k < 4; k++) osc(o, lp, 'sawtooth', mtof(c[(k + i) % c.length] + 12), t + k * B / 4, .15, .1); }
      if (kind === 'maqsum') { if (b === 0) { kick(t); hit(t + B / 2, 3200, .07, .5); } if (b === 1) hit(t + B / 2, 3200, .07, .5); if (b === 2) kick(t, .8); if (b === 3) hit(t, 3200, .07, .5); hit(t + B / 4, 7000, .03, .1); hit(t + B * .75, 7000, .03, .1); for (let k = 0; k < 2; k++) osc(o, d, 'triangle', mtof(62 + HJ[(i * 2 + k + bar * 3) % HJ.length]), t + k * B / 2, .5, .28); }
      if (kind === 'pad') { for (let k = 0; k < 2; k++) osc(o, d, 'triangle', mtof(c[(i * 2 + k) % c.length] + 12), t + k * B / 2, 1.1, .16); if (bar > 1 && b === 0) kick(t, .5); }
    }
  });
}
export const makeSfx = k => synth(SFX[k][1], SFX[k][2]);
