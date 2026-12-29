// ربط Gemini: محادثة تنفّذ المونتاج، وتوليد الصور وتعديلها. المفتاح يبقى في المتصفح ويُرسل إلى Google فقط
const API = 'https://generativelanguage.googleapis.com/v1beta/', err = (code, message = code, text) => Object.assign(new Error(message), { code, text });
export const WHY_G = { invalid_json: 'رد Gemini ما اكتمل. جرّب مرة ثانية.', upstream: 'خدمة Gemini مشغولة الآن. جرّب بعد قليل.', bad_key: 'مفتاح Gemini غير صحيح.', billing: 'توليد الصور في Gemini يحتاج تفعيل الدفع على مفتاحك من Google AI Studio.', limit: 'وصلت حد Gemini الحالي. انتظر قليلاً ثم جرّب.', blocked: 'Gemini رفض هذا الطلب. غيّر الوصف وجرّب.', no_audio: 'Gemini ما رجّع صوتاً. جرّب مرة ثانية.', no_image: 'Gemini ما رجّع صورة. وضّح الوصف وجرّب.', no_model: 'مفتاحك لا يتيح نموذجاً مناسباً في Gemini.', offline: 'تعذّر الاتصال بـ Gemini. تأكد من الإنترنت.', region: 'Gemini غير متاح لمنطقتك بهذا المفتاح.' };
async function call(key, path, body, signal) {
  let r; try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal }); } catch (e) { throw signal?.aborted ? err('cancelled') : err('offline'); }
  const j = await r.json().catch(() => ({})); if (r.ok) return j; throw bad(r, j, path);
}
function bad(r, j, path) {
  const m = j.error?.message || '', st = j.error?.status || '';
  return err(/API[ _]key/i.test(m) || r.status === 401 ? 'bad_key' : /location is not supported/i.test(m) ? 'region' : r.status === 429 ? (/limit: 0|billing|free_tier/i.test(JSON.stringify(j.error)) && /image/.test(path) ? 'billing' : 'limit') : r.status === 402 || /billing/i.test(m) ? 'billing' : r.status === 400 ? 'invalid' : 'upstream', m || st);
}
async function stream(key, path, body, signal, onPart) { // الرد يطلع كلمة كلمة
  let r; try { r = await fetch(API + path + ':streamGenerateContent?alt=sse', { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal }); } catch { throw signal?.aborted ? err('cancelled') : err('offline'); }
  if (!r.ok) throw bad(r, await r.json().catch(() => ({})), path); const rd = r.body.getReader(), td = new TextDecoder(), parts = []; let buf = '', last = {};
  try { for (;;) { const { done, value } = await rd.read(); buf += done ? '\n' : td.decode(value, { stream: true }); const l = buf.split(/\r?\n/); buf = l.pop(); for (const x of l) { if (!x.startsWith('data:')) continue; const j = JSON.parse(x.slice(5)); if (j.error) throw err(j.error.code === 429 ? 'limit' : 'upstream', j.error.message); last = j; for (const p of j.candidates?.[0]?.content?.parts || []) { const z = parts.at(-1); if (z && p.text != null && z.text != null && !!z.thought === !!p.thought && !z.thoughtSignature && !p.thoughtSignature) z.text += p.text; else parts.push(p); if (p.text && !p.thought) onPart(p.text); } } if (done) break; } } catch (e) { throw signal?.aborted ? err('cancelled') : e.code && typeof e.code === 'string' ? e : err('offline'); }
  return { ...last, candidates: [{ ...last.candidates?.[0], content: { role: 'model', parts } }] };
}
const ver = n => +(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || 0);
export async function connectGemini(key) {
  const all = []; let tok = ''; do { const j = await call(key, 'models?pageSize=1000' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); all.push(...(j.models || [])); tok = j.nextPageToken; } while (tok);
  const gen = all.filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/', '')), rank = (l, f) => l.sort((a, b) => f(b) - f(a) || a.length - b.length);
  const imgs = rank(gen.filter(n => /^gemini-.*image/.test(n)), n => ver(n) * 10 + (/flash/.test(n) ? 3 : 0) - (/lite/.test(n) ? 4 : 0) - (/preview/.test(n) ? 1 : 0)), chats = rank(gen.filter(n => /^gemini-[\d.]+-flash/.test(n) && !/image|tts|live|audio|robot|computer|embed/.test(n)), n => ver(n) * 10 - (/lite/.test(n) ? 40 : 0) - (/preview|exp/.test(n) ? 5 : 0) - (/\d{3}$/.test(n) ? 1 : 0)); if (!chats.length && gen.includes('gemini-flash-latest')) chats.push('gemini-flash-latest'); let chat = chats[0]; const tired = new Map(); // نموذج وصل حده نتركه ربع ساعة
  const tts = rank(gen.filter(n => /^gemini-.*tts/.test(n)), n => ver(n) * 10 + (/flash/.test(n) ? 3 : 0) - (/lite/.test(n) ? 1 : 0));
  if (!chat && !imgs.length) throw err('no_model');

  async function sample(msgs, { tools = [], signal, onText, images } = {}) {
    if (!chat) throw err('no_model'); const sys = msgs[0].content, contents = []; for (const m of msgs.slice(1)) { const role = m.role === 'assistant' ? 'model' : 'user', p = { text: m.content }; if (contents.at(-1)?.role === role) contents.at(-1).parts.push(p); else contents.push({ role, parts: [p] }); }
    for (const b of images || []) contents.at(-1).parts.push(await blobPart(b)); let said = ''; { const l = chats.filter(m => !(tired.get(m) > Date.now())); chat = l[0] || chats[0]; }
    for (let round = 0; round < 12; round++) {
      let j, live = ''; for (let n = 0; ; n++) try { j = await stream(key, `models/${chat}`, { systemInstruction: { parts: [{ text: sys.replace('You are Claude,', 'You are the assistant') }] }, contents, ...(tools.length ? { tools: [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, ...(t.inputSchema ? { parametersJsonSchema: t.inputSchema } : {}) })) }] } : {}) }, signal, d => { live += d; onText?.({ text: said + (said ? '\n\n' : '') + live, delta: d }); }); break; } catch (e) { live = ''; if (e.code === 'limit') { tired.set(chat, Date.now() + 9e5); const o = chats.find(m => !(tired.get(m) > Date.now())); if (o && !contents.some(c => c.role === 'model' && c.parts.some(p => p.thoughtSignature))) { chat = o; continue; } } if (n < 2 && e.code === 'upstream') { await new Promise(r => setTimeout(r, 1500 * (n + 1))); continue; } e.text = said; throw e; }
      const c = j.candidates?.[0], parts = c?.content?.parts || []; if (!parts.length) { if (said) break; throw err('blocked'); } contents.push({ role: 'model', parts }); // تُعاد كما هي لأن فيها توقيعات التفكير
      const t = parts.filter(p => p.text && !p.thought).map(p => p.text).join(''); if (t.trim()) { said += (said ? '\n\n' : '') + t.trim(); onText?.({ text: said, delta: '' }); }
      const calls = parts.filter(p => p.functionCall).map(p => p.functionCall); if (!calls.length) break; const back = [], extra = [];
      for (const f of calls) { if (signal?.aborted) throw err('cancelled'); let out; try { const T = tools.find(t => t.name === f.name); if (!T) throw new Error('unknown tool'); out = await T.execute(f.args || {}); } catch (e) { out = 'error: ' + e.message; } if (out?.images) { for (const b of out.images) extra.push(await blobPart(b)); out = out.text; } back.push({ functionResponse: { ...(f.id ? { id: f.id } : {}), name: f.name, response: { result: out } } }); }
      contents.push({ role: 'user', parts: [...back, ...extra] });
    }
    return { text: said || 'تم.', truncated: false };
  }
  sample.json = async (input, o) => { const { text } = await sample(typeof input === 'string' ? [{ role: 'user', content: 'Reply with only the requested JSON.' }, { role: 'user', content: input }] : input, o), i = text.search(/[[{]/), k = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}')); try { return JSON.parse(text.slice(i, k + 1)); } catch (e) { throw err('invalid_json', e.message, text); } };
  sample.limits = async () => caps; sample.toolImages = true; sample.gemini = true;
  const caps = { tools: { maxCount: 16 }, images: { maxCount: 4 } };
  async function image(prompt, { ref, aspect, size = '2K', signal } = {}) { // صورة جديدة، أو إعادة رسم صورة مرفقة
    if (!imgs.length) throw err('no_model'); let last;
    for (const model of imgs.slice(0, 3)) for (const cfg of [{ aspectRatio: aspect, imageSize: size }, { aspectRatio: aspect }]) { try {
      const j = await call(key, `models/${model}:generateContent`, { contents: [{ role: 'user', parts: [{ text: prompt }, ...await Promise.all([].concat(ref || []).map(blobPart))] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: cfg } }, signal), p = j.candidates?.[0]?.content?.parts?.filter(p => p.inlineData && !p.thought).at(-1);
      if (!p) throw err(/SAFETY|PROHIBITED|RECITATION/.test(j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || '') ? 'blocked' : 'no_image'); const b = Uint8Array.from(atob(p.inlineData.data), c => c.charCodeAt(0)); return new Blob([b], { type: p.inlineData.mimeType || 'image/png' });
    } catch (e) { last = e; if (e.code === 'invalid') continue; if (e.code === 'upstream' && /not found/i.test(e.message)) break; throw e; } } throw last;
  }
  async function speech(text, { voice, tone, signal } = {}) { // كلام منطوق بصوت Gemini
    if (!tts.length) throw err('no_model'); let last; for (const model of tts.slice(0, 3)) try { const j = await call(key, `models/${model}:generateContent`, { contents: [{ role: 'user', parts: [{ text: tone ? `${tone}: ${text}` : text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }, signal), p = j.candidates?.[0]?.content?.parts?.find(p => p.inlineData); if (!p) throw err('no_audio');
      const u = Uint8Array.from(atob(p.inlineData.data), c => c.charCodeAt(0)), mt = p.inlineData.mimeType || '', raw = !(u[0] === 82 && u[1] === 73), sr = raw ? +(mt.match(/rate=(\d+)/)?.[1] || 24000) : new DataView(u.buffer).getUint32(24, true), d = new DataView(u.buffer, raw ? 0 : 44), pcm = new Float32Array(d.byteLength >> 1); for (let i = 0; i < pcm.length; i++) pcm[i] = d.getInt16(i * 2, true) / 32768; return { pcm, sr };
    } catch (e) { last = e; if (!['upstream', 'invalid', 'no_audio'].includes(e.code)) throw e; } throw last;
  }
  return { sample, caps, image, speech, hasVoice: tts.length > 0, label: /3\.1-flash-image/.test(imgs[0]) ? 'Nano Banana 2' : /pro-image/.test(imgs[0]) ? 'Nano Banana Pro' : /image/.test(imgs[0] || '') ? 'Nano Banana' : '', hasImages: imgs.length > 0, models: { chat, image: imgs[0] } };
}
const blobPart = async b => { if (typeof b === 'string') return { inlineData: { mimeType: b.slice(5, b.indexOf(';')), data: b.slice(b.indexOf(',') + 1) } }; const u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); return { inlineData: { mimeType: b.type || 'image/jpeg', data: u.slice(u.indexOf(',') + 1) } }; };
export const STYLES = { anime: ['أنمي حديث', 'modern high-budget TV anime key visual, clean confident ink lines, cel shading with crisp two-tone shadows, painterly detailed background, cinematic light'], film: ['واقعي سينمائي', 'photorealistic cinematic film still, natural light, shallow depth of field, real materials and skin'], movie: ['فيلم أنمي', 'theatrical anime film frame, luminous sky, rich hand-painted background, delicate light and atmosphere'], manga: ['مانجا', 'black and white manga panel, expressive inking, screentone shading'], d3: ['3D', 'stylised 3D animated feature film render, soft global illumination'] };
export const RESTYLE = 'Redraw the attached image in this style. Keep the same composition, pose, camera angle, clothing and number of people. Style: ';
