// الشريط الزمني: أثناء السحب يتحرك العنصر نفسه فقط، وما ينبني شيء من جديد
import { $, S, PHONE, on, emit, all, find, dur, clamp, commit, place, trackOf, keyTimes } from './core.js'; import { size } from './render.js';
const sc = $('#sc'), lanes = $('#lanes'), heads = $('#heads'), rul = $('#ruler'), head = $('#head'); let pps = PHONE.matches ? 70 : 90, LH = 46, exp = -9;
const pad = () => PHONE.matches ? sc.clientWidth / 2 : 14, fmt = t => `${t / 60 | 0}:${String(t % 60 | 0).padStart(2, '0')}`;
export const ICON = { video: 'فيديو', image: 'صورة', audio: 'صوت', text: 'نص', shape: 'شكل', draw: 'رسم', adjust: 'طبقة تلوين', camera: 'كاميرا' };
const label = c => c.type === 'text' ? c.text.split('\n')[0] : c.name || ICON[c.type];

export function build() {
  LH = PHONE.matches ? 44 : 46; S.t = clamp(S.t, 0, Math.max(0, dur() - .5 / S.P.fps)); const P = S.P, W = pad() * 2 + dur() * pps; lanes.style.width = W + 'px'; lanes.style.height = P.tracks.length * LH + 'px';
  lanes.replaceChildren(...P.tracks.flatMap((t, i) => t.clips.map(c => el(c, i)))); heads.replaceChildren(...P.tracks.map((t, i) => { const b = document.createElement('button'); b.className = 'th' + (t.off ? ' off' : ''); b.style.height = LH + 'px'; b.title = t.off ? 'أظهر الطبقة' : 'أخف الطبقة'; b.setAttribute('aria-label', b.title + ' ' + (i + 1)); b.innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-${t.off ? 'eyeoff' : 'eye'}"/></svg>`; b.onclick = () => { t.off = !t.off; commit(); }; return b; })); mark(); follow(true);
}
function el(c, i) {
  const e = document.createElement('div'), a = S.A.get(c.asset); e.className = 'c ' + c.type; e.dataset.i = c.id; e.style.cssText = `left:${pad() + c.start * pps}px;width:${c.dur * pps}px;top:${i * LH + 3}px;height:${LH - 6}px`;
  const n = document.createElement('span'); n.textContent = label(c); e.append(n); if (a?.thumb) { const th = document.createElement('div'); th.className = 'th'; th.style.backgroundImage = `url(${a.thumb})`; e.prepend(th); }
  if (a?.peaks) { const cv = document.createElement('canvas'); cv.width = Math.min(2400, c.dur * pps); cv.height = LH - 6; e.prepend(cv); wave(cv, a, c); } if (c.type === 'draw') e.append(cells(c)); const k = document.createElement('i'); k.className = 'ks'; e.append(k); keys(k, c);
  for (const s of ['l', 'r']) { const h = document.createElement('b'); h.className = 'h ' + s; e.append(h); } return e;
}
const wave = (cv, a, c) => { const g = cv.getContext('2d'), n = a.peaks.length, H = cv.height; g.fillStyle = 'rgba(255,255,255,.5)'; for (let x = 0; x < cv.width; x += 3) { const v = a.peaks[Math.floor((c.in + x / cv.width * c.dur * c.speed) / a.dur * n)] || 0, h = Math.max(1, v * H * .9); g.fillRect(x, (H - h) / 2, 2, h); } };
const cells = c => { const d = document.createElement('div'); d.className = 'cells'; for (const q of c.cells) { const m = document.createElement('u'); m.style.left = q.i / c.ff * pps + 'px'; m.style.width = Math.max(2, pps / c.ff - 1) + 'px'; d.append(m); } return d; };
const keys = (k, c) => { k.replaceChildren(...keyTimes(c).map(t => { const s = document.createElement('s'); s.style.left = t * pps + 'px'; s.dataset.t = t; return s; })); };
export function refresh() { for (const c of all()) { const e = lanes.querySelector(`[data-i="${c.id}"]`); if (!e) return build(); keys($('.ks', e), c); if (c.type === 'draw') $('.cells', e).replaceWith(cells(c)); } }
export const mark = () => { for (const e of lanes.children) e.classList.toggle('on', e.dataset.i === S.sel); };

function ruler() { const w = rul.clientWidth, dp = devicePixelRatio || 1; if (rul.width !== Math.round(w * dp)) { rul.width = Math.round(w * dp); rul.height = Math.round(24 * dp); } const g = rul.getContext('2d'); g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, w, 24); const st = [.25, .5, 1, 2, 5, 10, 30, 60].find(s => s * pps >= 58) || 60, x0 = pad() - sc.scrollLeft; g.fillStyle = '#8d95a5'; g.font = '11px "Readex Pro",sans-serif'; for (let t = Math.max(0, Math.floor(-x0 / pps / st) * st); x0 + t * pps < w; t += st) { const x = x0 + t * pps; g.fillRect(x, 16, 1, 8); g.fillText(st < 1 && t % 1 ? t.toFixed(2).replace(/0$/, '') : fmt(t), x + 4, 14); for (let k = 1; k < 4; k++) g.fillRect(x + k * st * pps / 4, 20, 1, 4); } }
export function follow(jump) { // المؤشر: بالجوال ثابت بالنص والشريط يمشي تحته، وباللابتوب هو اللي يمشي
  const x = S.t * pps; if (PHONE.matches) { if (Math.abs(sc.scrollLeft - x) > .8) { sc.scrollLeft = x; exp = sc.scrollLeft; } head.style.transform = `translateX(${sc.clientWidth / 2}px)`; } else { const v = pad() + x - sc.scrollLeft; if ((S.playing || jump) && (v > sc.clientWidth - 30 || v < 0)) { sc.scrollLeft = pad() + x - (S.playing ? 60 : sc.clientWidth / 2); exp = sc.scrollLeft; } head.style.transform = `translateX(${pad() + x - sc.scrollLeft}px)`; } ruler();
}
export const seek = t => { S.t = clamp(t, 0, Math.max(0, dur() - .5 / S.P.fps)); follow(true); emit('time'); };
sc.addEventListener('scroll', () => { if (Math.abs(sc.scrollLeft - exp) < 1) { exp = -9; ruler(); return; } if (PHONE.matches) { if (S.playing) return; S.t = clamp(sc.scrollLeft / pps, 0, Math.max(0, dur() - .5 / S.P.fps)); emit('time'); ruler(); } else follow(); }, { passive: true });
for (const n of ['touchstart', 'wheel']) sc.addEventListener(n, () => { if (S.playing && PHONE.matches) emit('pause'); }, { passive: true });
export function zoom(k) { pps = clamp(pps * k, 8, 600); build(); follow(true); }
sc.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * .004)); } else if (!e.deltaX && e.shiftKey === false && lanes.scrollWidth > sc.clientWidth && !e.altKey) { sc.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
let pz; sc.addEventListener('touchstart', e => { if (e.touches.length === 2) { e.preventDefault(); pz = Math.abs(e.touches[0].clientX - e.touches[1].clientX) || 1; } }, { passive: false }); sc.addEventListener('touchmove', e => { if (pz && e.touches.length === 2) { e.preventDefault(); const d = Math.abs(e.touches[0].clientX - e.touches[1].clientX) || 1; if (Math.abs(d / pz - 1) > .04) { zoom(d / pz); pz = d; } } }, { passive: false }); sc.addEventListener('touchend', () => pz = null);
// المسطرة: اضغط أو اسحب
{ let r = 0, x0, t0; const go = e => { if (PHONE.matches) seek(t0 - (e.clientX - x0) / pps); else seek((e.clientX - rul.getBoundingClientRect().left - pad() + sc.scrollLeft) / pps); }; rul.onpointerdown = e => { r = 1; x0 = e.clientX; t0 = S.t; rul.setPointerCapture(e.pointerId); emit('pause'); if (!PHONE.matches) go(e); }; rul.onpointermove = e => r && go(e); rul.onpointerup = rul.onpointercancel = () => r = 0; }

// ---------- سحب المقاطع وتقصيرها ----------
let D = null, raf = 0, lp = 0; const pick = i => { if (S.sel !== i) { S.sel = i; mark(); emit('sel'); } };
lanes.addEventListener('click', e => { if (D?.moved) return; const k = e.target.closest('.c'); if (e.target.dataset.t) return seek(find(k.dataset.i).start + +e.target.dataset.t + .001); pick(k?.dataset.i || null); });
sc.addEventListener('click', e => { if (e.target === sc) pick(null); });
lanes.addEventListener('pointerdown', e => {
  const k = e.target.closest('.c'); D = null; if (!k || e.button || e.target.dataset.t) return; const side = e.target.classList.contains('h') ? e.target.classList.contains('l') ? 'l' : 'r' : ''; clearTimeout(lp); if (e.pointerType === 'touch' && !side) { lp = setTimeout(() => { navigator.vibrate?.(12); lift(k, e, ''); k.classList.add('go'); }, 260); return; } lift(k, e, side); // بالأصبع: السحب يمرّر الشريط، والضغطة المطولة تشيل المقطع
});
function lift(k, e, side) {
  pick(k.dataset.i); emit('pause'); const c = find(k.dataset.i);
  D = { k, c, side, x: e.clientX, y: e.clientY, s: c.start, d: c.dur, in: c.in || 0, tr: S.P.tracks.indexOf(trackOf(c)), sl: sc.scrollLeft, ev: e, pts: [0, S.t, ...all().filter(q => q !== c).flatMap(q => [q.start, q.start + q.dur])] }; D.id = e.pointerId;
}
lanes.addEventListener('touchmove', e => { if (D) e.preventDefault(); }, { passive: false }); lanes.addEventListener('contextmenu', e => e.preventDefault());
const snap = v => { const p = D.pts.reduce((b, q) => Math.abs(q - v) < Math.abs(b - v) ? q : b, 1e9); return Math.abs(p - v) * pps < 9 ? p : v; };
function drag() {
  raf = 0; if (!D) return; const { c, k, side, ev } = D, dx = (ev.clientX - D.x + sc.scrollLeft - D.sl) / pps, sp = c.speed || 1, a = S.A.get(c.asset), min = 2 / S.P.fps;
  if (side === 'r') { let e = snap(D.s + D.d + dx); e = Math.max(c.start + min, e); if (a?.dur) e = Math.min(e, c.start + (a.dur - c.in) / sp); c.dur = e - c.start; }
  else if (side === 'l') { let s = clamp(snap(D.s + dx), 0, D.s + D.d - min); if (a?.dur) s = Math.max(s, D.s - D.in / sp); c.start = s; c.dur = D.s + D.d - s; if (c.in != null) c.in = D.in + (s - D.s) * sp; }
  else { let s = D.s + dx; const q = snap(s), z = snap(s + D.d) - D.d; s = q !== s ? q : z; c.start = Math.max(0, s); D.to = clamp(D.tr + Math.round((ev.clientY - D.y) / LH), -1, S.P.tracks.length); k.style.transform = `translateY(${(D.to - D.tr) * LH}px)`; }
  k.style.left = pad() + c.start * pps + 'px'; k.style.width = c.dur * pps + 'px'; S.dirty = true;
}
lanes.addEventListener('pointermove', e => { if (!D) return; D.ev = e; if (!D.moved && Math.hypot(e.clientX - D.x, e.clientY - D.y) < 5) return; if (!D.moved) try { lanes.setPointerCapture(D.id); } catch { } D.moved = true; D.k.classList.add('go'); raf ||= requestAnimationFrame(drag); });
const drop = e => {
  clearTimeout(lp); if (!D) return; D.k.classList.remove('go'); const d = D; if (raf) { cancelAnimationFrame(raf); drag(); } if (d.moved) {
    const c = d.c; if (d.side === 'l') { const g = c.start - d.s; for (const n in c.keys) for (const q of c.keys[n]) q.t -= g; if (c.cells && Math.abs(g) > 1e-4) { const m = Math.round(g * c.ff), h = [...c.cells].reverse().find(q => q.i <= m); c.cells = c.cells.filter(q => q.i > m || q === h).map(q => ({ ...q, i: Math.max(0, q.i - m) })); } }
    if (!d.side) place(c, d.to < 0 ? 0 : d.to); else if (trackOf(c).clips.some(q => q !== c && c.start < q.start + q.dur - 1e-4 && c.start + c.dur > q.start + 1e-4)) place(c, d.tr); commit(); setTimeout(() => D = null);
  } else D = null;
};
lanes.addEventListener('pointerup', drop); lanes.addEventListener('pointercancel', e => { clearTimeout(lp); if (D?.moved) drop(e); else D = null; });
on('change', build); on('sel', mark); on('cells', refresh); addEventListener('resize', () => S.P && build());
