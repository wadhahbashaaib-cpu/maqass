// رسم بيدك فوق الفيديو: يفتح ورشة الرسم فوق مقص، والرسمات ترجع طبقة وحدة شفافة على الشريط
import { S, idb } from './core.js';
const pics = new WeakMap(), OK = /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/;
export const check = (l, bad) => { if (!Array.isArray(l.seq)) bad('hand layer has no drawings'); return { ff: Math.min(60, Math.max(1, +l.ff || 12)), seq: l.seq.slice(0, 1500).filter(q => Number.isFinite(+q?.[0]) && (q[1] === '' || OK.test(q[1]))).map(q => [+q[0], q[1]]) }; };
export async function load(l) { if (!pics.has(l)) pics.set(l, await Promise.all(l.seq.map(async q => q[1] ? createImageBitmap(await (await fetch(q[1])).blob()) : null))); }
export function draw(g, l, t) { const m = pics.get(l); if (!m) return; const n = Math.floor(t * l.ff + 1e-4); let i = -1; for (let k = 0; k < l.seq.length; k++) if (l.seq[k][0] <= n) i = k; else break; const b = m[i]; if (!b) return; const w = 100 * b.width / b.height; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(b, -w / 2, 0, w, 100); }
// ctx: أدوات مقص نفسه. on: الطبقة المختارة إذا كانت رسمة نعدّل عليها
export async function open({ h, size, cdur, newClip, makeScene, saveAsset, done, draw: paint, select, toast, TL, blank, sel }) {
  const old = sel && await idb('kv', 'get', 'hand:' + sel.asset).catch(() => null), [w, hh] = size(S.p.ratio, 1080), all = blank ? [] : S.p.main, t = old ? sel.start : Math.min(S.t, Math.max(0, S.dur - .2)), dur = old ? old.dur : Math.max(1, Math.min(4, (S.dur - t) || 3)), clips = [];
  for (const c of all) { const a = S.assets.get(c.asset), d = cdur(c); if (!a || !['video', 'image'].includes(a.kind) || c.start + d <= t || c.start >= t + dur) continue; const s = Math.max(t, c.start), e = Math.min(t + dur, c.start + d), cover = c.fit === 'cover' ? Math.max(w / a.w, hh / a.h) / Math.min(w / a.w, hh / a.h) : 1; clips.push({ blob: a.blob, type: a.kind, name: a.name, w: a.w, h: a.h, full: a.dur, start: s - t, dur: e - s, in: c.in + (s - c.start) * c.speed, speed: c.speed, s: (c.scale || 1) * cover, x: (c.x || 0) * w, y: (c.y || 0) * hh }); }
  const f = h('iframe', { cls: 'handf', src: 'studio/index.html', title: 'رسم بيدك' }), back = document.activeElement; let shut; const close = () => { f.remove(); delete window.__hand; back?.focus?.(); };
  return new Promise(ok => { window.__hand = { w, h: hh, dur, clips, clip: old, cancel: () => { close(); ok(null); }, done: async r => { close(); if (!r.seq.some(q => q[1])) return ok(null); toast('أركّب رسمتك على الفيديو', 30000); try {
    const a = await makeScene({ title: 'رسم بيدي', dur: r.dur, fps: 24, layers: [{ type: 'hand', ff: r.ff, seq: r.seq }] }); saveAsset(a); await idb('kv', 'put', r.clip, 'hand:' + a.id).catch(() => {}); let c; if (old) { c = sel; c.asset = a.id; c.out = Math.min(c.out, r.dur); } else { const first = !S.p.main.length; c = newClip(a, { fit: 'contain', motion: 'none', out: r.dur, ...(first ? {} : { start: t, scale: 2 }) }); (first ? S.p.main : S.p.overlays).push(c); if (first) TL.fit(); } done(); select(c.id); paint(); toast('رسمتك صارت طبقة على الفيديو. اخترها وافتح «ارسم» إذا تبغى تعدّل', 6000); ok(c); } catch (e) { ok(null); toast(e.message, 6000); } } }; document.body.append(f); });
}

// ورشة المحترفين: تلوين وطبقات ومفاصل وكاميرا. يروح لها المقطع المختار، ويرجع فيديو جاهز
export function studio({ h, files, take }) {
  if (window.__studio) return; const f = h('iframe', { cls: 'handf', src: 'studio/index.html', title: 'ورشة مقص' }), back = document.activeElement, close = () => { f.remove(); delete window.__studio; back?.focus?.(); }; window.__studio = { files, close, take: async b => { close(); await take(b); } }; document.body.append(f);
}
