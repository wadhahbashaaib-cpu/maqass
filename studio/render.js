// يرسم المشروع عند أي ثانية: للشاشة وللتصدير بنفس الكود
import { S, val, active, all, clamp } from './core.js'; import * as D from './draw.js';
const els = new Map(), M = document.createElement('canvas').getContext('2d');
export const FONTS = { 'Readex Pro': 'هادئ', Lalezar: 'عريض', Rakkas: 'رقعة', Changa: 'حديث' };
export const font = c => `${c.font === 'Changa' ? 700 : c.font === 'Readex Pro' ? 600 : 400} ${c.size}px "${c.font}"`;
export function size(c) { const { w, h } = S.P; if (c.type === 'draw') return [w, h]; if (c.type === 'shape') return [c.w, c.h]; if (c.type === 'text') { M.font = font(c); const l = c.text.split('\n'); return [Math.max(20, ...l.map(x => M.measureText(x).width)) + c.sw + 12, l.length * c.size * 1.35]; } const a = S.A.get(c.asset); if (!a?.w) return [0, 0]; const k = Math.min(w / a.w, h / a.h); return [a.w * k, a.h * k]; }
export const matrix = (c, t = S.t) => new DOMMatrix().translate(S.P.w / 2 + val(c, 'x', t), S.P.h / 2 + val(c, 'y', t)).rotate(val(c, 'r', t)).scale(val(c, 's', t));
export function media(c) { // عنصر الفيديو أو الصوت حق المقطع
  let e = els.get(c.id); const a = S.A.get(c.asset); if (e || !a) return e; e = document.createElement(c.type === 'image' ? 'img' : c.type); e.src = a.url; if (c.type === 'image') e.onload = () => S.dirty = true; else { e.preload = 'auto'; e.playsInline = true; e.onseeked = e.onloadeddata = () => S.dirty = true; } els.set(c.id, e); return e;
}
export function sync() { // آخر مكان تطلبه هو اللي ينفّذ، فالرجوع لورا ما يتكدّس
  const live = new Set(); for (const c of all()) if (c.type === 'video' || c.type === 'audio') {
    live.add(c.id); if (!active(c)) { let e = els.get(c.id); if (e && !e.paused) e.pause(); const far = c.start > S.t ? c.start - S.t : S.t - c.start - c.dur; if (far > 8 && e) { live.delete(c.id); } else if (c.start > S.t && far < 1.5) { e = media(c); if (e && !e.seeking && Math.abs(e.currentTime - c.in) > .04) e.currentTime = c.in; } continue; } const e = media(c); if (!e) continue; const to = c.in + (S.t - c.start) * c.speed; e.volume = clamp(c.vol ?? 1, 0, 1); e.playbackRate = c.speed;
    if (S.playing) { if (e.paused) { if (Math.abs(e.currentTime - to) > .06) e.currentTime = to; e.play().catch(() => { }); } else if (Math.abs(e.currentTime - to) > .28) e.currentTime = to; } else { if (!e.paused) e.pause(); if (c.type === 'video' && !e.seeking && Math.abs(e.currentTime - to) > .02) e.currentTime = to; }
  } for (const [k, e] of els) if (e.pause && !live.has(k)) { e.pause(); e.removeAttribute('src'); els.delete(k); }
}
export const ready = () => all().every(c => c.type !== 'video' || !active(c) || !S.A.has(c.asset) || els.get(c.id)?.readyState > 1); // حتى ما تومض الشاشة عند القصّة
const poly = (g, n, w, h, inr) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = inr && i % 2 ? inr : 1; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r); } g.closePath(); };
export const SHAPES = { rect: ['مستطيل', (g, w, h, c) => g.roundRect(-w / 2, -h / 2, w, h, Math.min(c.rad || 0, w / 2, h / 2))], oval: ['دائرة', (g, w, h) => g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7)], tri: ['مثلث', (g, w, h) => poly(g, 3, w, h)], star: ['نجمة', (g, w, h) => poly(g, 10, w, h, .46)], hex: ['سداسي', (g, w, h) => poly(g, 6, w, h)], arrow: ['سهم', (g, w, h) => { const a = w / 2, b = h / 2; [[-a, -b * .4], [a * .2, -b * .4], [a * .2, -b], [a, 0], [a * .2, b], [a * .2, b * .4], [-a, b * .4]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); }], bubble: ['فقاعة كلام', (g, w, h) => { const a = w / 2, b = h / 2, y = b * .62; g.roundRect(-a, -b, w, b + y, Math.min(w, h) * .2); g.moveTo(-a * .35, y - 2); g.lineTo(-a * .55, b); g.lineTo(a * .02, y - 2); }] };
export function paint(g, t = S.t, frames) {
  const { w, h, bg, tracks } = S.P; g.save(); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = tracks.length - 1; i >= 0; i--) { if (tracks[i].off) continue; for (const c of tracks[i].clips) {
    if (c.type === 'audio' || !active(c, t)) continue; const m = matrix(c, t); g.save(); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.globalAlpha = clamp(val(c, 'o', t), 0, 1);
    if (c.type === 'draw') { if (!frames && S.D.on && S.D.onion && !S.playing && S.sel === c.id) { g.save(); g.globalAlpha = 1; D.onion(g, c); g.restore(); } const q = frames ? D.held(c, t) : D.shown(c); if (q) g.drawImage(D.picture(q), -w / 2, -h / 2); }
    else if (c.type === 'shape') { g.beginPath(); SHAPES[c.shape][1](g, c.w, c.h, c); if (c.fill) { g.fillStyle = c.fill; g.fill(); } if (c.sw) { g.lineJoin = 'round'; g.lineWidth = c.sw; g.strokeStyle = c.stroke; g.stroke(); if (c.shape === 'bubble' && c.fill) g.fill(); } }
    else if (c.type === 'text') { g.font = font(c); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.lineJoin = 'round'; const l = c.text.split('\n'), H = c.size * 1.35; l.forEach((x, n) => { const y = (n - (l.length - 1) / 2) * H; if (c.sw) { g.lineWidth = c.sw; g.strokeStyle = c.stroke; g.strokeText(x, 0, y); } g.fillStyle = c.fill; g.fillText(x, 0, y); }); }
    else { const s = frames?.get(c.id) || (c.type === 'video' && frames ? null : media(c)), [W, H] = size(c); if (s && (s instanceof HTMLVideoElement ? s.readyState > 1 : s instanceof HTMLImageElement ? s.complete && s.naturalWidth : 1)) g.drawImage(s, -W / 2, -H / 2, W, H); }
    g.restore(); } } g.restore();
}
