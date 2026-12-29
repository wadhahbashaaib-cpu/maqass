// شنطة الأناشيد: تسجيلات حقيقية برخص تسمح بالنشر والربح، ومع كل وحدة صاحبها ورخصتها
let list = null, au = null, cur = null; const base = new URL('../nasheed/', import.meta.url);
export const load = async () => list ||= []; // المكتبة الجاهزة: تنضاف هنا فقط أناشيد ثبتت رخصتها من صاحبها
export const url = x => new URL(x.f, base).href;
const flat = s => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
export const find = (l, q, k) => { const w = flat(q).split(/\s+/).filter(Boolean); return l.filter(x => (!k || (k === 'voice' ? x.voice : x.k === k)) && w.every(t => flat([x.t, x.by, x.o].join(' ')).includes(t))); };
export const credit = x => `${x.o || x.t} - ${x.by} (${x.lic}) ${x.url}`;
export const playing = () => cur;
export function listen(x, on) { // استماع قبل الإضافة
  if (cur === x.id) { stop(); on(); return; } stop(); au = new Audio(x.b ? URL.createObjectURL(x.b) : url(x)); au.onended = () => { cur = null; on(); }; au.onerror = () => { cur = null; on('ما قدرت أشغّلها. تأكد من النت'); }; cur = x.id; au.play().catch(e => { if (e.name !== 'AbortError') { cur = null; on('ما قدرت أشغّلها. تأكد من النت'); } }); on();
}
export function stop() { cur = null; if (au) { au.onerror = au.onended = null; au.pause(); if (au.src.startsWith('blob:')) URL.revokeObjectURL(au.src); au.removeAttribute('src'); au = null; } }
export const file = async x => { if (x.b) return new File([x.b], x.t + '.' + x.ext, { type: x.b.type }); const r = await fetch(url(x)); if (!r.ok) throw new Error('ما قدرت أنزّل الأنشودة. تأكد من النت'); const b = await r.blob(); return new File([b], x.t + '.' + x.f.split('.').pop(), { type: b.type || 'audio/mp4' }); };

// أناشيدي: ملفات صاحب الجهاز، تنحفظ عنده فقط ولا تنرسل لأي مكان
const open_ = () => new Promise((ok, no) => { const r = indexedDB.open('maqass-bag', 1); r.onupgradeneeded = () => r.result.createObjectStore('n', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (m, f) => { const d = await open_(); try { return await new Promise((ok, no) => { const t = d.transaction('n', m), q = f(t.objectStore('n')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const mine = async () => (await run('readonly', s => s.getAll())).sort((a, b) => a.t.localeCompare(b.t, 'ar', { numeric: true }));
export const drop = id => run('readwrite', s => s.delete(id));
const length = b => new Promise(ok => { const a = new Audio(), u = URL.createObjectURL(b), end = v => { URL.revokeObjectURL(u); ok(v); }; a.preload = 'metadata'; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(null); setTimeout(() => end(0), 8000); a.src = u; });
export async function keep(files, on) { // يرجّع كم انحفظ وكم ما اشتغل
  let ok = 0, bad = 0, i = 0; navigator.storage?.persist?.().catch(() => {}); for (const f of files) { on?.(++i, files.length); const dur = await length(f); if (dur == null) { bad++; continue; } try { await run('readwrite', s => s.put({ id: 'my' + Date.now().toString(36) + i, t: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 80), by: 'من جهازك', dur, k: 'mine', mine: true, b: f, ext: f.name.split('.').pop(), at: Date.now() + i })); ok++; } catch (e) { if (e?.name === 'QuotaExceededError') throw new Error(`امتلأت مساحة الجهاز بعد ${ok}`); bad++; } } return { ok, bad };
}

// نقل الشنطة: ملف واحد فيه كل الأناشيد. الترويسة: MQB1 ثم طول الفهرس ثم الفهرس ثم الملفات
export async function pack() { const l = await mine(); if (!l.length) throw new Error('الشنطة فاضية. أضف أناشيدك أول'); const j = new TextEncoder().encode(JSON.stringify(l.map(x => ({ t: x.t, dur: x.dur, ext: x.ext, type: x.b.type, size: x.b.size })))), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, j.length); return { b: new Blob(['MQB1', n, j, ...l.map(x => x.b)], { type: 'application/octet-stream' }), n: l.length }; }
export const packed = async f => await f.slice(0, 4).text() === 'MQB1';
export async function unpack(f, on) { // الموجود من قبل ما يتكرر
  const bad = () => new Error('الملف ناقص أو خربان. انقله مرة ثانية'); let L, p; try { const k = new DataView(await f.slice(4, 8).arrayBuffer()).getUint32(0); p = 8 + k; L = JSON.parse(await f.slice(8, p).text()); } catch { throw bad(); }
  if (!Array.isArray(L) || L.some(x => !Number.isSafeInteger(x?.size) || x.size < 0) || p + L.reduce((a, x) => a + x.size, 0) !== f.size) throw bad();
  const have = new Set((await mine()).map(x => x.t + '|' + x.b.size)); let ok = 0, same = 0, i = 0; navigator.storage?.persist?.().catch(() => {});
  for (const x of L) { on?.(++i, L.length); const t = String(x.t).slice(0, 80), at = p; p += x.size; if (have.has(t + '|' + x.size)) { same++; continue; } const b = new Blob([await f.slice(at, p).arrayBuffer()], { type: String(x.type || 'audio/mpeg') }); try { await run('readwrite', s => s.put({ id: 'my' + Date.now().toString(36) + 'p' + i, t, by: 'من جهازك', dur: +x.dur || 0, k: 'mine', mine: true, b, ext: String(x.ext || 'mp3').slice(0, 8), at: Date.now() + i })); ok++; } catch (e) { if (e?.name === 'QuotaExceededError') throw new Error(`امتلأت مساحة الجهاز بعد ${ok}`); throw e; } } return { ok, same };
}
