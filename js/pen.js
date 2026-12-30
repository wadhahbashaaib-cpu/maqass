// رسّام مقص الخاص: قلم واحد لكل رسماتك. كلود يتحكم فيه من الياقوتي، وأنت تقدر تستعمله بدونه
let wk, n = 0; const wait = new Map();
export const PENS = { // الاسم، وكلمات الرسم اللي تناسب كل قلم. أساليب عامة، بدون اسم رسّام
  maqass: ['قلم مقص', 'modern anime illustration, clean confident dark ink outlines, tidy lineart, flat cel colors, hard edged shadow shapes, vivid light, detailed background'],
  bold: ['عريض للمغامرات', 'adventure manga color illustration, bold confident black ink outlines, strong varying line weight, lively expressive face, flat cel colors, hard edged shadow shapes, crisp highlights, detailed background'],
  clean: ['نظيف للغموض', 'classic mystery anime illustration, thin clean even ink lines, simple flat colors, one hard shadow tone, tidy sharp shapes, clear readable background'],
  soft: ['ناعم للدراما', 'soft drama anime illustration, fine colored lineart, gentle flat colors, warm light, delicate shapes, painted background'] };
const keys = new WeakMap(), ready = new Set();
export async function ink(blob, o = {}, on = () => {}, sharpen = b => b) { // يرجّع الرسمة محبّرة، والأصل ما ينلمس. القراءة والتنظيف يمشون مع بعض
  if (!wk) { ready.clear(); wk = new Worker(new URL('./pen-worker.js', import.meta.url), { type: 'module' }); wk.onmessage = ({ data: d }) => { const c = wait.get(d.id); if (!c) return; wait.delete(d.id); d.error ? c.no(new Error(d.error)) : c.ok(d); }; wk.onerror = e => { for (const c of wait.values()) c.no(new Error(e.message || 'توقف القلم')); wait.clear(); wk = null; }; }
  if (!keys.has(blob)) keys.set(blob, 'k' + ++n); const key = keys.get(blob), send = (m, t = []) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); wk.postMessage({ id, key, o, ...m }, t); });
  if (ready.has(key)) { on('أحبّرها'); const d = await send({}); if (!d.again) return Object.assign(d.b, { ms: d.ms }); }
  on('أقرأ خطوط الرسمة وأنظّفها'); const src = await createImageBitmap(blob); wk.postMessage({ key, src, base: new URL('../models/', import.meta.url).href }, [src]); const img = await createImageBitmap(await sharpen(blob)); on('أحبّرها'); const d = await send({ img }, [img]); if (d.again) throw new Error('توقف القلم، جرّب مرة ثانية'); ready.add(key); return Object.assign(d.b, { ms: d.ms });
}
