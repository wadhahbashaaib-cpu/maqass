// لقطات خفيفة حول المؤشر، حتى يكون السحب للخلف سلساً مثل الأمام
import * as MB from 'mediabunny';
import { S } from './core.js';
const L = 2, FPS = 12, PRO = matchMedia('(min-width:821px)').matches, MAX = PRO ? 10 : 6, SIDE = PRO ? 480 : 360, box = new Map(), sinks = new WeakMap(); let busy = false, next = null;
async function sink(a, open) { let s = sinks.get(a); if (!s) { const t = await open(a.blob).getPrimaryVideoTrack(), k = SIDE / Math.max(a.w, a.h); s = new MB.CanvasSink(t, { width: Math.round(a.w * k / 2) * 2, height: Math.round(a.h * k / 2) * 2, fit: 'fill', poolSize: 1 }); sinks.set(a, s); } return s; }
export function near(a, t) { // أقرب لقطة محفوظة
  const n = Math.floor(t / L); let b = null, d = .22; for (const i of [n, n - 1, n + 1]) for (const f of box.get(a.id + ':' + i)?.f || []) { const e = Math.abs(f.t - t); if (e < d) { d = e; b = f; } } return b;
}
export function warm(a, t, open, redraw) { if (!a.wc || a.noScrub) return; next = { a, t, open, redraw }; if (!busy) run(); }
async function run() {
  busy = true; while (next && !S.playing) {
    const { a, t, open, redraw } = next, n = Math.floor(t / L), i = (PRO ? [n, n - 1, n + 1, n - 2, n - 3, n + 2, n - 4, n - 5] : [n, n - 1, n + 1, n - 2, n - 3]).find(i => i >= 0 && i * L < a.dur && !box.get(a.id + ':' + i)?.ok); if (i == null) { next = null; break; }
    const k = a.id + ':' + i, c = { f: [], ok: false }; for (const f of box.get(k)?.f || []) f.b.close(); box.delete(k); box.set(k, c);
    try { const s = await sink(a, open); let last = -1; for await (const r of s.canvases(i * L, Math.min(a.dur, (i + 1) * L))) { if (S.playing || !box.has(k)) break; if (r.timestamp - last < 1 / FPS - .004) continue; last = r.timestamp; c.f.push({ t: r.timestamp, b: await createImageBitmap(r.canvas) }); if (Math.abs(r.timestamp - next.t) < .1) redraw(); } c.ok = !S.playing; } catch (e) { a.noScrub = true; next = null; }
    for (const [q, v] of box) { if (box.size <= MAX) break; if (q === k) continue; box.delete(q); v.f.forEach(f => f.b.close()); }
    await new Promise(r => setTimeout(r));
  } busy = false; next = null;
}
export const clearScrub = () => { next = null; for (const v of box.values()) v.f.forEach(f => f.b.close()); box.clear(); };
