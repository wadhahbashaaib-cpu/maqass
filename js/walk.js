// مشي الأبطال: خطواتهم المرسومة نفسها تنعرض وراء بعض على أرض وحدة. ما فيه ولا خط مرسوم بالكود
import { clamp } from './core.js';
export const FPS = 12; // كل رسمة تجلس فريمين، مثل الأنمي
export const WALK = {
  ittihad_hero: {"n":6,"q":[0,1,2,3,4,5],"w":661,"h":1419,"ax":0.5855,"gy":0.9857,"H":0.9815,"step":0.208,"per":6,"dir":-1,"d":[0.0,0.017,0.034,0.029,0.025,0.069]},
  scorpion: {"n":4,"q":[0,1,2,2,3,3],"w":616,"h":1415,"ax":0.5666,"gy":0.989,"H":0.9848,"step":0.246,"per":6,"dir":-1,"d":[0.0,0.015,0.031,0.072,0.017,0.058]},
  ahly_sage: {"n":6,"q":[0,1,2,3,4,5],"w":929,"h":1415,"ax":0.498,"gy":0.9864,"H":0.9822,"step":0.264,"per":6,"dir":-1,"d":[0.0,0.016,0.03,0.031,0.031,0.089]},
  ittihad_sheikh: {"n":6,"q":[0,1,2,3,4,5],"w":722,"h":1414,"ax":0.5317,"gy":0.9922,"H":0.988,"step":0.192,"per":6,"dir":-1,"d":[0.0,0.012,0.023,0.02,0.017,0.062]},
  paris_sheikh: {"n":5,"q":[0,0,1,2,3,4],"w":694,"h":1392,"ax":0.5389,"gy":0.9886,"H":0.9843,"step":0.3,"per":6,"dir":0},
  barca_sage: {"n":5,"q":[0,1,2,2,3,4],"w":810,"h":1392,"ax":0.4898,"gy":0.9876,"H":0.9832,"step":0.3,"per":6,"dir":0},
  ahli_sheikh: {"n":5,"q":[0,1,2,3,4,4],"w":668,"h":1391,"ax":0.5689,"gy":0.9803,"H":0.976,"step":0.166,"per":6,"dir":-1,"d":[0.0,0.016,0.032,0.049,0.055,0.083]},
  paris_son: {"n":3,"q":[0,0,1,1,2,2],"w":538,"h":1416,"ax":0.4946,"gy":0.9925,"H":0.9883,"step":0.224,"per":6,"dir":1,"d":[0.0,-0.037,0.025,-0.012,-0.019,-0.056]},
  bisht: {"n":3,"q":[0,0,1,1,2,2,1,1],"w":693,"h":1404,"ax":0.4632,"gy":0.9896,"H":0.9853,"step":0.3,"per":4,"dir":0},
  madrid_hero: {"n":6,"q":[0,0,1,1,2,2,3,3,4,4,5,5],"w":684,"h":1424,"ax":0.5015,"gy":0.9821,"H":0.9779,"step":0.3,"per":6,"dir":0},
  barca_hero: {"n":6,"q":[0,0,1,1,2,2,3,3,4,4,5,5],"w":738,"h":1430,"ax":0.5027,"gy":0.9874,"H":0.9832,"step":0.3,"per":6,"dir":0},
  zamalek: {"n":6,"q":[0,0,1,1,2,2,3,3,4,4,5,5],"w":642,"h":1429,"ax":0.5031,"gy":0.9841,"H":0.9799,"step":0.3,"per":6,"dir":0},
  ahli_fan: {"n":6,"q":[0,0,1,1,2,2,3,3,4,4,5,5],"w":902,"h":1416,"ax":0.4989,"gy":0.9816,"H":0.9773,"step":0.3,"per":6,"dir":0}
};
export const HOW = { cross: 'يمشي بالعرض', near: 'يقرّب من الكاميرا', spot: 'يمشي في مكانه' };
const url = (id, i) => new URL(`../heroes/walk/${id}-${i + 1}.webp`, import.meta.url).href, got = new Map();
export const can = id => !!WALK[id];
// اللي مرسوم من قدّام ما يمشي بالعرض: رجله تزحلق
export const ways = id => Object.keys(HOW).filter(k => k !== 'cross' || WALK[id]?.dir);
export function load(id, tint) { // الرسمات بلون إضاءة المكان، مرة وحدة
  const k = id + (tint || ''); if (!got.has(k)) { const o = { l: null }; o.p = Promise.all(Array.from({ length: WALK[id].n }, async (_, i) => { const r = await fetch(url(id, i)); if (!r.ok) throw new Error('ما قدرت أفتح رسمات المشي. تأكد من الإنترنت'); const m = await createImageBitmap(await r.blob()); if (!tint) return m; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = m.width; c.height = m.height; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); m.close(); return c; })).then(l => o.l = l).catch(e => { got.delete(k); throw e; }); got.set(k, o); } return got.get(k).p;
}
// مكانه بأي لحظة: يتقدّم مع كل رسمة بقد خطوته، فرجله ما تزحلق على الأرض
export function draw(g, l, t, x, y, s) { // x مركز الجسم، y الأرض، s طول الشخصية بوحدات المشهد
  const w = WALK[l.hero], im = got.get(l.hero + (l.tint || ''))?.l; if (!im) return; const n = Math.floor(t * FPS + 1e-4), i = w.q[n % w.q.length], m = im[i], hh = s / w.H, ww = hh * w.w / w.h, dx = (w.d?.[n % w.q.length] || 0) * s, X = x + dx - ww * w.ax, Y = y - hh * w.gy;
  const r = s * .2, q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(8,8,20,.42)'); q.addColorStop(.6, 'rgba(8,8,20,.2)'); q.addColorStop(1, 'rgba(8,8,20,0)'); g.save(); g.translate(x + dx, y - s * .006); g.scale(1, .16); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); // ظله على الأرض
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(m, X, Y, ww, hh);
}
// يجهّز مشهد المشي: كم يمشي، من وين لوين، وبأي حجم
export function plan(id, { how = 'cross', dur = 4, size = .62, from, to, ar = 9 / 16, tint } = {}) {
  dur = clamp(dur, .5, 30); const w = WALK[id], W = ar * 100, slot = Math.max(1, Math.round(dur * FPS)), one = w.step * size * 100 / w.per, D = w.dir || (from != null && to != null ? Math.sign(to - from) : 1) || 1, q = (n, z = 1) => n * one * z, L = []; let x0, x1, a = size, b = size, y0 = 0, y1 = 0; if (!ways(id).includes(how)) how = 'near';
  if (how === 'cross') { const go = q(slot), half = w.w / w.h / w.H * size * 50; x0 = from != null ? (from - .5) * W : -D * Math.min(W / 2 - half * .7, Math.max(go / 2, W / 2 - half * .7 - go * .1)); x1 = x0 + D * go; a = size * .97; b = size * 1.03; }
  else { x0 = from != null ? (from - .5) * W : 0; x1 = to != null ? (to - .5) * W : how === 'spot' ? x0 : x0 + (w.dir || 0) * W * .04; if (how === 'near') { a = size * .6; b = size * 1.12; y0 = -14; y1 = 3; } }
  for (let n = 0; n <= slot; n++) { const k = n / slot, z = how === 'cross' ? k : 1 / (1 / a + (1 / b - 1 / a) * k), p = how === 'cross' ? k : a === b ? k : (z - a) / (b - a); L.push([+(x0 + (x1 - x0) * (how === 'cross' ? k : p)).toFixed(2), +(92 + y0 + (y1 - y0) * p).toFixed(2), +((how === 'cross' ? a + (b - a) * k : z) * 100).toFixed(2)]); }
  return { type: 'hero', hero: id, path: L, ...(tint ? { tint } : {}) };
}
