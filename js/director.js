// المخرج الياقوتي: يعرف وين الوجه، فيختار الكادر والكاميرا والإيقاع، ويراجع الفيديو ويلقى عيوبه
import { S, RATIOS, cdur, clamp } from './core.js';
import * as LV from './alive.js';
export const FRAME = { wide: 'واسعة', medium: 'نصفية', close: 'وجه', eyes: 'عيون', detail: 'تفصيل' };
export const MOOD = { // الجو يحدد اللون والإيقاع والهواء والموسيقى
  calm: { name: 'هادي', filter: 'filmic', music: 'cine', wide: 3.6, near: 2.8, wind: .8, tr: 'fade', cam: ['drift', 'push', 'truck', 'pull'] },
  joy: { name: 'فرح', filter: 'warm', music: 'cine', wide: 3, near: 2.2, wind: 1.2, tr: null, cam: ['truck', 'push', 'drift', 'rise'] },
  sad: { name: 'حزين', filter: 'cold', music: 'lofi', wide: 4.2, near: 3.4, wind: .5, tr: 'black', cam: ['pull', 'drift', 'push', 'still'] },
  tense: { name: 'توتر', filter: 'moody', music: 'cine', wide: 2.8, near: 2, wind: 1.3, tr: null, cam: ['push', 'drift', 'rise', 'pull'] },
  action: { name: 'أكشن', filter: 'teal', music: 'drive', wide: 1.9, near: 1.3, wind: 2, tr: 'whip', cam: ['push', 'truck', 'pull', 'drift'] }
};
const asp = () => { const [a, b] = RATIOS[S.p.ratio]; return a / b; };
const span = a => { const k = asp(), p = a.w / a.h; return p > k ? [p / k, 1] : [1, k / p]; }; // حجم الصورة بالنسبة للشاشة لما تغطيها
export function where(c, p) { // مكان نقطة من الرسمة على الشاشة
  const a = S.assets.get(c.asset), [x, y] = span(a), s = c.scale || 1; return { x: .5 + (c.x || 0) + (p.x - .5) * x * s, y: .5 + (c.y || 0) + (p.y - .5) * y * s, r: (p.r || 0) * y * s };
}
export function frame(c, want, who = 0, at) { // يحط الوجه في مكانه الصحيح، وما يطلع برا الرسمة
  const a = S.assets.get(c.asset), H = c.live?.heads || [], [px, py] = span(a); let kind = FRAME[want] ? want : 'wide', s = 1, u = .5, v = .5, X = .5, Y = .5;
  if (kind === 'detail' && at) { s = clamp(+at.zoom || 1.8, 1, 2.6); u = at.x; v = at.y; }
  else if (kind === 'detail' || kind !== 'wide' && !H.length) { kind = 'wide'; }
  else if (kind !== 'wide') { let h = H[Math.min(who, H.length - 1)]; if (kind === 'medium' && H.length > 1 && who == null) { const l = H.map(p => p.x), t = H.map(p => p.y); h = { x: (Math.min(...l) + Math.max(...l)) / 2, y: (Math.min(...t) + Math.max(...t)) / 2, r: Math.max(...H.map(p => p.r)) }; s = clamp(.56 / Math.max(.05, (Math.max(...l) - Math.min(...l) + h.r * 3 / (a.w / a.h)) * px), 1, 2); } else s = { medium: .3, close: .66, eyes: 1.2 }[kind] / (2 * h.r * py);
    if (kind !== 'medium') { const e = (c.live.eyes || []).filter(e => (e.who || 0) === who).map(e => e.x), w = e.length > 1 ? Math.max(...e) - Math.min(...e) : 0; s = Math.min(s, 1.05 / Math.max(.01, 2 * h.r * py * .8 / asp()), w ? .56 / (w * px) : 9); } s = clamp(s, 1, { medium: 1.9, close: 2.5, eyes: 2.6 }[kind]); u = h.x; v = h.y; Y = { medium: .36, close: .46, eyes: .5 }[kind]; if (kind === 'eyes') { const e = (c.live.eyes || []).filter(e => (e.who || 0) === who); if (e.length) { u = e.reduce((n, q) => n + q.x, 0) / e.length; v = e.reduce((n, q) => n + q.y, 0) / e.length; } } else if (kind === 'medium' && H.length === 1) X = h.x < .42 ? .4 : h.x > .58 ? .6 : .5; }
  else { // الواسعة: كل الرؤوس داخل الشاشة حتى لو الشاشة طولية
    if (H.length) { const t = Math.min(...H.map(p => p.y - p.r)), l = H.map(p => p.x); u = clamp((Math.min(...l) + Math.max(...l)) / 2, 0, 1); v = .5 + (py > 1.02 ? clamp(t + .42 / py - .5, -.5, .5) : 0); } }
  const lim = (z, m) => clamp(z, -Math.max(0, (m * s - 1) / 2), Math.max(0, (m * s - 1) / 2)); Object.assign(c, { fit: 'cover', scale: +s.toFixed(3), x: +lim(X - .5 - (u - .5) * px * s, px).toFixed(4), y: +lim(Y - .5 - (v - .5) * py * s, py).toFixed(4), rot: 0, motion: 'none', shot: kind }); return s;
}
const twin = (a, b) => a && b && a.asset === b.asset && Math.max(a.scale, b.scale) / Math.min(a.scale, b.scale) < 1.2 && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < .15;
export function unlike(c, b, who = 0) { // قطعة على نفس الرسمة لازم تغيّر الكادر فعلاً، وإلا العين تحسها قفزة
  if (!twin(c, b)) return; const first = c.shot; for (const k of ['close', 'medium', 'eyes', 'wide']) if (k !== first) { frame(c, k, who); if (!twin(c, b)) return; } const h = c.live?.heads?.[who] || { x: .5, y: .42 }, z = b.scale * 1.32 <= 2.6 ? b.scale * 1.32 : b.scale / 1.32; frame(c, 'detail', 0, { x: h.x, y: h.y + (h.r || 0) * .4, zoom: z });
}
export const can = (c, kind) => { const t = structuredClone(c); return frame(t, kind) > (kind === 'medium' ? 1.22 : 1.3); }; // هل يفرق عن الواسعة؟
export function split(c) { // لقطات رسمة وحدة: واسعة ثم أقرب، بشرط الفرق ينشاف
  const H = c.live?.heads || []; if (!H.length) return ['wide']; if (H.length > 1) return can(c, 'close') ? ['wide', 'close', 'close'] : ['wide']; const big = 2 * H[0].r * span(S.assets.get(c.asset))[1]; return big > .6 ? can(c, 'eyes') ? ['wide', 'eyes'] : ['wide'] : big < .16 ? ['wide', 'medium'] : can(c, 'close') ? ['wide', 'close'] : ['wide'];
}
export function camera(kind, i, mood, before) { const l = MOOD[mood].cam.filter(k => k !== before && !(kind !== 'wide' && (k === 'rise' || k === 'truck'))); return l[i % l.length] || (before === 'drift' ? 'push' : 'drift'); }
export function look(c, kind, i, mood, before, o = {}) { const M = MOOD[mood], near = kind !== 'wide', d = { wide: 1, detail: .7, medium: .8, close: .55, eyes: .4 }[kind]; c.live = LV.tune(c.live, { wind: M.wind, depth: d, cam: camera(kind, i, mood, before), breath: near ? 1.2 : 1, ...o }); c.filter = M.filter; c.filterA = .7; return c.live.cam; }

const r1 = v => Math.round(v * 10) / 10;
const hits = (t, p) => { const hh = (t.size || 90) / 1080 * .62 * Math.max(1, asp() > 1 ? 1 : asp()), ww = Math.min(.45, String(t.text || '').length * (t.size || 90) / 1080 * .3 / Math.max(1, asp())); return p.y > -.1 && p.y < 1.1 && Math.abs(p.y - t.y) < p.r * .95 + hh && Math.abs(p.x - t.x) < p.r / asp() + ww; };
const low = (t, p) => t.y >= .8 ? { ...p, r: p.r * .55 } : p; // الترجمة تحت مسموح تلمس الذقن، بس ما تغطي الفم والعيون
export function spot(t) { // مكان للعنوان بعيد عن الوجوه
  const l = S.p.main.filter(c => LV.valid(c) && Math.min(t.start + t.dur, c.start + cdur(c)) - Math.max(t.start, c.start) > Math.min(.6, t.dur * .3)).flatMap(c => (c.live.heads || []).map(h => where(c, h))), busy = S.p.texts.filter(x => x !== t && x.start < t.start + t.dur && x.start + x.dur > t.start); return [.14, .8, .88, .08, .68, .5].find(y => !l.some(p => hits({ ...t, y }, low({ y }, p))) && !busy.some(x => Math.abs(x.y - y) < .09)) ?? .88;
}
export function check() { // عيوب الفيديو بالأرقام. كل عيب معه وقته وطريقة إصلاحه
  const out = [], add = (c, code, text, fix) => out.push({ at: r1(c?.start || 0), id: c?.id, code, text, ...(fix ? { fix } : {}) }), m = S.p.main, img = c => S.assets.get(c.asset)?.kind === 'image'; if (!m.length) { add(null, 'empty', 'the timeline is empty'); return out; }
  m.forEach((c, i) => { const d = cdur(c), n = m[i + 1], L = LV.valid(c) ? c.live : null;
    if (img(c)) { if (!L && c.motion === 'none' && !Object.keys(c.keys || {}).length) add(c, 'still', 'a picture with no movement at all', 'animate'); if (L && c.motion !== 'none' && L.cam !== 'still') add(c, 'two_cameras', `two camera moves on top of each other (${c.motion} + ${L.cam})`, 'motion');
      if (L && c.fit === 'cover' && c.shot !== 'detail') { const hs = (L.heads || []).map(p => where(c, p)), cut = hs.filter(p => p.y < p.r * .35 && p.y > -.9 && p.x > -.05 && p.x < 1.05 || p.x < p.r * .1 && p.x > -p.r && p.y > 0 && p.y < 1 || p.x > 1 - p.r * .1 && p.x < 1 + p.r && p.y > 0 && p.y < 1); if (cut.length && (c.scale <= 1.01 || cut.length === hs.length || cut.some(p => p.y < p.r * .35))) add(c, 'head_cut', 'a head is cut off by the edge of the frame', 'frame'); }
      if (c.scale > 2.65) add(c, 'soft', `zoomed ${r1(c.scale)} times, the picture turns soft`, 'frame'); if (d > 9) add(c, 'long', `one picture for ${r1(d)} s`); }
    if (d < .7) add(c, 'short', `only ${r1(d)} s, too fast to read`); if (n && L && LV.valid(n) && L.cam === n.live.cam && L.cam !== 'still') add(n, 'same_camera', `same camera (${L.cam}) twice in a row`, 'camera'); if (n && n.asset === c.asset && img(c) && Math.max(c.scale, n.scale) / Math.min(c.scale, n.scale) < 1.2 && Math.abs(c.x - n.x) + Math.abs(c.y - n.y) < .15) add(n, 'jump', 'cut to nearly the same framing of the same picture'); });
  const V = S.p.audios.filter(a => a.role === 'voice').sort((a, b) => a.start - b.start); V.forEach((a, i) => { const n = V[i + 1], e = a.start + cdur(a); if (n && e > n.start + .08) add(n, 'voices', 'two voices talk over each other'); if (e > S.dur + .05) add(a, 'voice_end', 'the voice is cut by the end of the video'); });
  if (!S.p.audios.length && !m.some(c => S.assets.get(c.asset)?.hasAudio)) add(null, 'silent', 'no sound at all: add music, ambience or voices'); const M = S.p.audios.filter(a => a.role === 'music'); if (V.length && M.some(a => a.vol > .45) && !S.p.duck) add(M[0], 'loud', 'the music is louder than it should be under voices', 'duck');
  for (const t of S.p.texts) { const mid = t.start + t.dur / 2, c = m.find(c => mid >= c.start && mid < c.start + cdur(c) && LV.valid(c)); if (c) for (const h of c.live.heads || []) { const p = where(c, h); if (hits(t, low(t, p))) { out.push({ at: r1(t.start), id: t.id, code: 'text_face', text: 'a title covers the face', fix: 'text' }); break; } } }
  return out;
}
export function repair(l) { // يصلّح العيوب الواضحة لحاله
  let n = 0; const m = S.p.main; for (const e of l.filter(e => e.fix)) { const i = m.findIndex(c => c.id === e.id), c = m[i]; if (e.fix === 'duck') { S.p.duck = true; n++; } else if (e.fix === 'text') { const t = S.p.texts.find(t => t.id === e.id); if (t) { t.y = spot(t); n++; } } else if (!c) continue; else if (e.fix === 'motion') { c.motion = 'none'; n++; } else if (e.fix === 'frame') { frame(c, c.shot && c.shot !== 'detail' ? c.shot : 'wide', c.who ?? 0); n++; } else if (e.fix === 'camera') { const no = [m[i - 1]?.live?.cam, m[i + 1]?.live?.cam]; c.live = LV.tune(c.live, { cam: ['push', 'drift', 'pull', 'truck'].find(k => !no.includes(k)) || 'still' }); n++; } } return n;
}
