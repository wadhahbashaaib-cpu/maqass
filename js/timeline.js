// الخط الزمني: رسم المسارات، السحب، القص من الأطراف، والالتقاط
import { toSrc, toLocal, S, clamp, cdur, find, commit, layout, uid, fmt } from './core.js';
import { trim, times, kPlace, shiftKeys } from './key.js';
import { ENV } from './media.js';
import { captions, dirtyCaps } from './text.js';

const $ = s => document.querySelector(s); let zoom = 60; const PAD = 24;
export const px = t => PAD + t * zoom;
let api = {}; const el = (c, p) => { const e = document.createElement('div'); e.className = c; p?.append(e); return e; };
export function setZoom(z, keep = S.t) { const sc = $('#tl'), off = px(keep) - sc.scrollLeft; zoom = clamp(z, 4, 400); $('#zoom').value = Math.log(zoom); render(); sc.scrollLeft = px(keep) - off; }
export const getZoom = () => zoom;
export const fit = () => { const w = $('#tl').clientWidth - PAD * 3; if (S.dur) setZoom(w / S.dur); };

const lanes = (list, dur) => { const ends = []; return list.map(c => { let i = ends.findIndex(e => c.start >= e - .001); if (i < 0) i = ends.push(0) - 1; ends[i] = c.start + dur(c); return i; }); };
export function cursor() { $('#head').style.transform = `translateX(${px(S.t)}px)`; $('#time').textContent = `${fmt(S.t)} / ${fmt(S.dur)}`; if (S.playing) { const s = $('#tl'), x = px(S.t) - s.scrollLeft; if (x > s.clientWidth * .85 || x < 0) s.scrollLeft = px(S.t) - s.clientWidth * .15; } }

function strip(c, w, h) { // شريط الصور والموجة
  const a = S.assets.get(c.asset); if (!a) return null; const cv = document.createElement('canvas'), W = Math.min(3000, Math.max(1, Math.round(w))), k = W / w; cv.width = W; cv.height = h; const g = cv.getContext('2d'), d = cdur(c);
  const isV = a.kind !== 'audio', vh = isV ? h - (a.hasAudio ? 14 : 0) : 0;
  if (isV && a.thumbs?.length) { const tw = vh * a.w / a.h * k; for (let x = 0; x < W; x += tw) { const t = toSrc(c, x / W * d), im = a.thumbs[clamp(Math.floor(t / a.thumbStep), 0, a.thumbs.length - 1)]; if (im) g.drawImage(im, x, 0, tw, vh); } }
  if (a.env && a.kind !== 'image') { const y0 = isV ? h - 7 : h / 2, amp = isV ? 7 : h / 2 - 2; g.fillStyle = isV ? '#ffffffb0' : '#00000075'; for (let x = 0; x < W; x += 2) { const i0 = Math.floor(toSrc(c, x / W * d) / ENV), i1 = Math.max(i0 + 1, Math.floor(toSrc(c, (x + 2) / W * d) / ENV)); let m = 0; for (let i = i0; i < i1; i += Math.max(1, (i1 - i0) >> 4)) m = Math.max(m, a.env[i] || 0); const y = Math.max(.6, Math.min(1, m * 3.2) * amp * Math.min(1.4, c.vol)); g.fillRect(x, y0 - y, 1.4, y * 2); } }
  return cv;
}
function ruler(w) {
  const r = $('#ruler'); r.style.width = w + 'px'; const st = [.1, .25, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find(s => s * zoom > 62) || 600; let h = ''; for (let t = 0; t <= S.dur + 30 && px(t) < w && t / st < 1500; t += st) h += `<i style="left:${px(t)}px">${st < 1 ? t.toFixed(st < .25 ? 1 : 2).replace(/0$/, '') : fmt(t).slice(0, 5)}</i>`; for (const m of S.p.marks || []) h += `<b class="mk" style="left:${px(m)}px"></b>`; r.innerHTML = h;
}
export function render() {
  const box = $('#tracks'); if (!box) return; layout(); const W = Math.max($('#tl').clientWidth, px(S.dur) + 260); box.textContent = ''; box.style.width = W + 'px'; ruler(W);
  const { p } = S; const row = (cls, list, dur, label, H) => {
    if (!list.length) return; const ln = lanes(list, dur), n = Math.max(...ln) + 1, r = el('row ' + cls, box); r.style.height = n * (H + 4) + 'px';
    list.forEach((c, i) => { const w = Math.max(6, dur(c) * zoom), e = el('clip ' + cls + (S.sel === c.id ? ' sel' : '') + (S.multi.has(c.id) ? ' mul' : ''), r); e.dataset.id = c.id; e.style.cssText = `left:${px(c.start)}px;width:${w}px;top:${ln[i] * (H + 4)}px;height:${H}px`; if (c.asset) { const s = strip(c, w, H); s && e.append(s); } const t = el('lb', e); t.textContent = label(c); if (/^[\s\d\W]*[a-z]/i.test(t.textContent) && !/^[^a-z]*[\u0600-\u06ff]/i.test(t.textContent)) t.style.direction = 'ltr'; if (S.sel === c.id) { el('hd l', e); el('hd r', e); if (c.kf) for (const q of times(c)) { const x = (kPlace(c, q) - c.start) * zoom; if (x >= -2 && x <= w + 2) el('kd', e).style.left = x + 'px'; } } });
  };
  row('text', p.texts, c => c.dur, c => c.text, 26);
  row('d3', p.d3, c => c.dur, c => '3D ' + (c.kind === 'text' ? c.text.replace(/\n/g, ' ') : c.label || ''), 26);
  if (p.caps.length) { const r = el('row caps', box); r.style.height = '26px'; for (const c of captions()) { const e = el('clip caps' + (S.sel === c.id ? ' sel' : ''), r); e.dataset.cap = c.id; e.dataset.t = c.s; e.style.cssText = `left:${px(c.s)}px;width:${Math.max(4, (c.e - c.s) * zoom - 1)}px;top:0;height:22px`; el('lb', e).textContent = c.words.map(w => w.w).join(' '); } }
  row('over', p.overlays, cdur, c => S.assets.get(c.asset)?.name || '', 34);
  const m = el('row main', box); const keys = (c, e) => { if (!c.kf || S.sel !== c.id) return; for (const t of times(c)) { const x = (kPlace(c, t) - c.start) * zoom; if (x < -2 || x > (c.dur ?? cdur(c)) * zoom + 2) continue; const k = el('kd', e); k.style.left = x + 'px'; } }; box._keys = keys; m.style.height = '62px';
  p.main.forEach((c, i) => {
    const w = Math.max(4, (cdur(c) - c.td) * zoom), e = el('clip main' + (S.sel === c.id ? ' sel' : '') + (S.multi.has(c.id) ? ' mul' : ''), m); e.dataset.id = c.id; e.style.cssText = `left:${px(c.start)}px;width:${w - 1.5}px;top:0;height:58px`; const s = strip(c, w, 58); s && e.append(s);
    if (c.speed !== 1 || c.ramp || c.grade || c.fx !== 'none' || c.filter !== 'none') el('lb', e).textContent = [c.speed !== 1 && c.speed + '×', c.ramp && 'سرعة متغيرة', c.grade && 'تلوين', c.fx !== 'none' && 'مؤثر', c.filter !== 'none' && 'فلتر'].filter(Boolean).join(' · '); if (S.sel === c.id) { el('hd l', e); el('hd r', e); } keys(c, e);
    if (i < p.main.length - 1 && (zoom > 22 || c.trans) && S.sel !== c.id && S.sel !== p.main[i + 1].id) { const b = document.createElement('button'); b.className = 'tr' + (c.trans ? ' on' : ''); b.dataset.tr = c.id; b.setAttribute('aria-label', 'انتقال'); b.style.left = px(c.start) + w - 1 + 'px'; m.append(b); }
  });
  if (!p.main.length) { const e = document.createElement('button'); e.className = 'ghost'; e.textContent = 'أضف فيديو أو صورة لتبدأ'; e.onclick = () => api.add(); e.style.left = PAD + 'px'; m.append(e); }
  row('audio', p.audios, cdur, c => c.label || S.assets.get(c.asset)?.name || '', 30); cursor();
}

const tAt = x => (x - $('#tracks').getBoundingClientRect().left - PAD) / zoom;
function snaps(id) { const a = [0, S.t, S.mainEnd, ...(S.p.marks || [])]; for (const k of ['main', 'overlays', 'texts', 'd3', 'audios']) for (const c of S.p[k]) if (c.id !== id) a.push(c.start, c.start + (c.dur ?? cdur(c))); return a; }
const snap = (t, pts) => { if (!magnet) return t; let b = t, d = 8 / zoom; for (const p of pts) if (Math.abs(p - t) < d) { d = Math.abs(p - t); b = p; } return b; };

let D = null; export const dragging = () => !!D && !D.bg;
export function initTimeline(a) {
  api = a; const sc = $('#tl'), box = $('#tracks');
  const scrub = e => { api.seek(clamp(tAt(e.clientX), 0, S.dur)); };
  $('#ruler').onpointerdown = e => { $('#ruler').setPointerCapture(e.pointerId); api.pause(); scrub(e); $('#ruler').onpointermove = scrub; }; $('#ruler').onpointerup = $('#ruler').onpointercancel = () => $('#ruler').onpointermove = null;
  // مقبض المؤشر قابل للسحب
  const hd = $('#head'); hd.onpointerdown = e => { hd.setPointerCapture(e.pointerId); api.pause(); hd.onpointermove = scrub; }; hd.onpointerup = hd.onpointercancel = () => hd.onpointermove = null;
  box.addEventListener('pointerdown', e => {
    if (e.button) return; const tr = e.target.closest('.tr'); if (tr) return; const c = e.target.closest('.clip'), h = e.target.closest('.hd');
    if (!c) { D = { bg: true, x: e.clientX, y: e.clientY }; return; } const f = c.dataset.id && find(c.dataset.id); D = { x: e.clientX, y: e.clientY, e: c, f, cap: c.dataset.cap, id: e.pointerId, h: h && (h.classList.contains('l') ? 'l' : 'r'), touch: e.pointerType === 'touch' };
    if (!f) return; D.o = structuredClone(f.c); D.pts = snaps(f.c.id); if (D.h) { D.go = true; c.setPointerCapture(e.pointerId); api.pause(); } else if (D.touch) D.lp = setTimeout(() => { if (D) { D.go = true; c.classList.add('drag'); navigator.vibrate?.(12); } }, 320);
  });
  box.addEventListener('touchmove', e => { if (D?.go) e.preventDefault(); }, { passive: false });
  const mv = e => {
    if (!D || D.bg || !D.f) return; const dx = e.clientX - D.x; if (!D.go) { if (Math.hypot(dx, e.clientY - D.y) < 6) return; if (D.touch) { clearTimeout(D.lp); D = null; return; } D.go = true; D.e.setPointerCapture(D.id); D.e.classList.add('drag'); api.pause(); }
    const { c, k } = D.f, o = D.o, dt = dx / zoom, as = S.assets.get(c.asset), im = as?.kind === 'image', maxd = im ? 3600 : as?.dur; D.moved = true;
    if (k === 'main' && tool !== 'sel') { // أدوات القص الاحترافية
      D.L ||= S.p.main.map(x => structuredClone(x)); D.i ??= D.f.i; const L = D.L, m = S.p.main, i = D.i, src = c => { const a = S.assets.get(c.asset); return a?.kind === 'image' ? 3600 : a?.dur ?? c.out; }, set = (j, a, b) => { const o = L[j], c = m[j]; Object.assign(c, { in: o.in, out: o.out, ramp: o.ramp }); trim(c, a, b); }, lim = (j, d) => { const o = L[j]; return clamp(d, -(o.out - o.in) / o.speed + .1, (src(o) - o.out) / o.speed); }, limL = (j, d) => { const o = L[j]; return clamp(d, -o.in / o.speed, (o.out - o.in) / o.speed - .1); };
      if (tool === 'slip' && !D.h) { const o = L[i], d = clamp(-dt * o.speed, -o.in, src(o) - o.out); set(i, o.in, o.out); m[i].in = o.in + d; m[i].out = o.out + d; }
      else if (tool === 'slide' && !D.h) { if (i < 1 || i > m.length - 2) return; let d = limL(i + 1, lim(i - 1, dt)); set(i - 1, L[i - 1].in, L[i - 1].out + d * L[i - 1].speed); set(i + 1, L[i + 1].in + d * L[i + 1].speed, L[i + 1].out); }
      else if (tool === 'roll') { const j = D.h === 'l' ? i - 1 : D.h === 'r' ? i : -1; if (j < 0 || j > m.length - 2) return; const t = L[j + 1].start, s = snap(t + dt, D.pts) - t, d = limL(j + 1, lim(j, s)); set(j, L[j].in, L[j].out + d * L[j].speed); set(j + 1, L[j + 1].in + d * L[j + 1].speed, L[j + 1].out); }
      else return; dirtyCaps(); render(); api.seek(tool === 'roll' ? m[D.h === 'l' ? i : i + 1].start : S.t, true); return;
    }
    if (D.h) {
      if (k === 'texts' || k === 'd3') { if (D.h === 'l') { const s = clamp(snap(o.start + dt, D.pts), 0, o.start + o.dur - .2); c.start = s; c.dur = o.start + o.dur - s; if (o.kf) { c.kf = structuredClone(o.kf); shiftKeys(c, o.start - s); } } else c.dur = Math.max(.2, snap(o.start + o.dur + dt, D.pts) - o.start); }
      else if (D.h === 'l') { if (im) { const d = clamp(dt, -(k === 'main' ? 3600 : o.start), cdur(o) - .1); c.out = o.out - d * o.speed; if (k !== 'main') c.start = o.start + d; } else { const lo = k === 'main' ? -1e9 : -o.start, n = clamp(toSrc(o, Math.max(lo, (k === 'main' ? dt : snap(o.start + dt, D.pts) - o.start))), 0, o.out - .1 * o.speed); Object.assign(c, { in: o.in, out: o.out, ramp: o.ramp }); trim(c, n, o.out); if (k !== 'main') c.start = o.start + toLocal(o, n); } }
      else { const n = clamp(toSrc(o, k === 'main' ? cdur(o) + dt : snap(o.start + cdur(o) + dt, D.pts) - o.start), o.in + .1 * o.speed, maxd); Object.assign(c, { in: o.in, out: o.out, ramp: o.ramp }); trim(c, o.in, n); }
      dirtyCaps(); render(); api.seek(D.h === 'l' ? c.start : c.start + (c.dur ?? cdur(c)) - .04, true); return;
    }
    if (k === 'main') { D.e.style.transform = `translate(${dx}px,-6px)`; const t = tAt(e.clientX), l = S.p.main.filter(x => x !== c); let i = l.findIndex(x => t < x.start + cdur(x) / 2); if (i < 0) i = l.length; D.to = i; let mk = $('#ins'); if (!mk) { mk = el('', box); mk.id = 'ins'; } const row = box.querySelector('.row.main'); mk.style.cssText = `left:${i < l.length ? px(l[i].start) : px(S.mainEnd)}px;top:${row.offsetTop}px`; }
    else { const len = c.dur ?? cdur(c); let s = o.start + dt; const a = snap(s, D.pts), b = snap(s + len, D.pts) - len; s = Math.max(0, Math.abs(a - s) > 1e-6 ? a : b); c.start = s; D.e.style.left = px(s) + 'px'; if (S.multi.has(c.id)) { D.G ||= many().filter(f => f.k !== 'main' && f.k !== 'caps' && f.c !== c).map(f => [f.c, f.c.start]); for (const [x, s0] of D.G) { x.start = Math.max(0, s0 + s - o.start); const n = box.querySelector(`[data-id="${x.id}"]`); if (n) n.style.left = px(x.start) + 'px'; } } api.seek(S.t, true); }
  };
  addEventListener('pointermove', mv);
  const up = e => {
    if (!D) return; clearTimeout(D.lp); const d = D; D = null; $('#ins')?.remove(); if (e.type === 'pointercancel') { if (d.moved) commit(); return; }
    if (d.bg) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) { S.multi.clear(); api.select(null); api.seek(clamp(tAt(e.clientX), 0, S.dur)); } return; }
    if (d.moved) { if (d.f.k === 'main' && !d.h && d.to != null) { const l = S.p.main.filter(x => x !== d.f.c); l.splice(d.to, 0, d.f.c); S.p.main = l; } api.select(d.f.c.id, true); commit(); return; }
    if (d.cap) { api.pause(); api.seek(+d.e.dataset.t + .05); api.caption(d.cap); return; } if (d.f && (e.shiftKey || e.ctrlKey || e.metaKey)) { if (S.sel) S.multi.add(S.sel); S.multi.has(d.f.c.id) && S.sel !== d.f.c.id ? S.multi.delete(d.f.c.id) : S.multi.add(d.f.c.id); api.select(d.f.c.id); return; } if (d.f) { S.multi.clear(); api.select(d.f.c.id); const t = tAt(e.clientX); if (t < d.f.c.start || t > d.f.c.start + (d.f.c.dur ?? cdur(d.f.c))) return; if (!S.playing) api.seek(clamp(t, 0, S.dur)); }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  box.addEventListener('click', e => { const t = e.target.closest('.tr'); if (t) api.transition(t.dataset.tr); });
  sc.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * .004), clamp(tAt(e.clientX), 0, S.dur)); } }, { passive: false });
  let pz = null; sc.addEventListener('touchstart', e => { if (e.touches.length === 2) pz = [Math.abs(e.touches[0].clientX - e.touches[1].clientX), zoom]; }, { passive: true }); sc.addEventListener('touchmove', e => { if (pz && e.touches.length === 2) { e.preventDefault(); clearTimeout(D?.lp); D = null; setZoom(pz[1] * Math.abs(e.touches[0].clientX - e.touches[1].clientX) / Math.max(20, pz[0])); } }, { passive: false }); sc.addEventListener('touchend', () => pz = null);
  $('#zoom').oninput = e => setZoom(Math.exp(+e.target.value)); new ResizeObserver(() => render()).observe(sc);
}

// ---------- عمليات ----------
export function split() {
  const t = S.t; let hit = 0; const at = (c, k, i) => { const d = c.dur ?? cdur(c); if (t <= c.start + .05 || t >= c.start + d - .05) return; const n = structuredClone(c); n.id = uid(); hit++; if (c.dur != null) { n.start = t; n.dur = c.start + d - t; shiftKeys(n, c.start - t); c.dur = t - c.start; } else { const m = toSrc(c, t - c.start); trim(n, m, n.out); trim(c, c.in, m); n.fadeIn = 0; c.fadeOut = 0; if (k === 'main') { c.trans = null; } else n.start = t; } S.p[k].splice(i + 1, 0, n); };
  const f = S.sel && find(S.sel); if (f && f.k !== 'caps') at(f.c, f.k, f.i); if (!hit) for (let i = S.p.main.length - 1; i >= 0; i--) at(S.p.main[i], 'main', i); if (hit) commit(); return hit;
}
export const many = () => [...new Set([...S.multi, S.sel])].filter(Boolean).map(find).filter(Boolean); // كل المحدد
export function remove() { const l = many(); if (!l.length) return false; const ids = new Set(l.map(f => f.c.id)); for (const k of new Set(l.map(f => f.k))) S.p[k] = S.p[k].filter(c => !ids.has(c.id)); S.sel = null; S.multi.clear(); commit(); return true; }
export function mark() { const m = S.p.marks ||= [], i = m.findIndex(x => Math.abs(x - S.t) < .05); if (i >= 0) m.splice(i, 1); else { m.push(+S.t.toFixed(3)); m.sort((a, b) => a - b); } commit(); }
export function edge(end) { // قص من البداية أو النهاية إلى المؤشر
  const t = S.t, on = c => t > c.start + .03 && t < c.start + (c.dur ?? cdur(c)) - .03, f = S.sel && find(S.sel), g = f && f.k !== 'caps' && on(f.c) ? f : (c => c && { k: 'main', c })(S.p.main.find(on)); if (!g) return false; const { c, k } = g;
  if (c.dur != null) { if (end) c.dur = t - c.start; else { c.dur = c.start + c.dur - t; shiftKeys(c, c.start - t); c.start = t; } } else { const m = toSrc(c, t - c.start), im = S.assets.get(c.asset)?.kind === 'image'; if (end) trim(c, c.in, m); else { trim(c, m, c.out); if (k !== 'main') c.start = t; } } commit(); if (!end && k === 'main') api.seek(c.start); return true;
}
export const TOOLS = { sel: ['تحديد', 'حرّك وقص'], roll: ['ترحيل القطع', 'اسحب حافة المقطع: القطع يتحرك وطول الفيديو ثابت'], slip: ['انزلاق المحتوى', 'اسحب المقطع: يتغير الجزء الظاهر منه ومكانه ثابت'], slide: ['انزلاق المقطع', 'اسحب المقطع: يتحرك والجيران يعوّضون'] }; let tool = 'sel', magnet = true;
export const getTool = () => tool, setTool = t => { tool = t; $('#tl').dataset.tool = t; }, flipMagnet = () => magnet = !magnet;
export function duplicate() { const f = S.sel && find(S.sel); if (!f || f.k === 'caps') return false; const n = structuredClone(f.c); n.id = uid(); if (f.k === 'main') S.p.main.splice(f.i + 1, 0, n); else { n.start = f.c.start + (f.c.dur ?? cdur(f.c)); S.p[f.k].push(n); } S.sel = n.id; commit(); return true; }
