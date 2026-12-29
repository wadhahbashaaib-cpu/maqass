// موصل مقص: تطبيق Claude يكلّم هذا العنوان (MCP)، وهو يمرّر الأوامر لصفحة مقص المفتوحة عندك.
// كل مستخدم له غرفة برمز سري طويل يصنعه متصفحه. اللي ما عنده الرمز ما يوصل لها.
import { DurableObject } from 'cloudflare:workers';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], DAY = 864e5;
const PATH = /^\/([A-Za-z0-9_-]{40,64})\/(mcp|live)$/;
const text = (t, isError) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
const BASIC = [{ name: 'read_project', title: 'اقرأ المشروع', description: 'Reads the project open in Maqass, the video editor of the user.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } }];

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname === '/') return json({ name: 'maqass-claude', v: 1 });
    const m = u.pathname.match(PATH); if (!m) return json({ error: 'not found' }, 404);
    if (m[2] === 'mcp' && req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
    if (m[2] === 'live' && req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket only' }, 426);
    if (+req.headers.get('content-length') > 1e6) return json({ error: 'too large' }, 413);
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.wait = new Map(); this.hits = []; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  page() { return this.ctx.getWebSockets().find(w => w.readyState === 1 && !w.deserializeAttachment()?.old); }

  async fetch(req) {
    if (req.headers.get('upgrade') === 'websocket') {
      for (const w of this.ctx.getWebSockets()) try { w.serializeAttachment({ old: 1 }); w.send('{"t":"bye"}'); w.close(4000, 'replaced'); } catch { } // آخر صفحة مفتوحة هي اللي تستقبل
      const p = new WebSocketPair(); this.ctx.acceptWebSocket(p[1]); return new Response(null, { status: 101, webSocket: p[0] });
    }
    let b; try { const t = await req.text(); if (t.length > 1e6) return json({ error: 'too large' }, 413); b = JSON.parse(t); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'bad JSON' } }, 400); }
    if (Array.isArray(b)) { const o = (await Promise.all(b.slice(0, 20).map(x => this.rpc(x)))).filter(Boolean); return o.length ? json(o) : new Response(null, { status: 202 }); }
    const o = await this.rpc(b); return o ? json(o) : new Response(null, { status: 202 });
  }

  async rpc(b) {
    if (b?.id === undefined || !b.method) return null; const ok = result => ({ jsonrpc: '2.0', id: b.id, result });
    if (b.method === 'initialize') return ok({ protocolVersion: VERSIONS.includes(b.params?.protocolVersion) ? b.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'maqass', title: 'مقص', version: '1.0.0' }, instructions: 'Maqass (مقص) is the user\'s video editor and anime studio, open in their browser. These tools act on it live while the user watches. Call read_guide once before your first edit. Do the work yourself instead of explaining where to click, look at the result, and answer briefly in the user\'s own dialect.' });
    if (b.method === 'ping') return ok({});
    if (b.method === 'tools/list') return ok({ tools: await this.ctx.storage.get('tools') || BASIC });
    if (b.method === 'tools/call') return ok(await this.call(String(b.params?.name || ''), b.params?.arguments || {}));
    return { jsonrpc: '2.0', id: b.id, error: { code: -32601, message: 'method not found' } };
  }

  async call(name, args) {
    const now = Date.now(); this.hits = this.hits.filter(t => now - t < 6e4); if (this.hits.push(now) > 150) return text('Too many calls in one minute. Wait a little.', true);
    const id = crypto.randomUUID(), w = this.page(), r = w && await this.send(w, { t: 'call', id, name, args }); return r || this.asleep(id, name, args);
  }
  // الصفحة ترد «وصلني» فوراً. إذا كانت بالخلف وسكتت فهي نايمة (الجوال يوقفها)، وإذا كانت قدام المستخدم فهي مشغولة ونصبر عليها
  send(w, m) {
    return new Promise(done => { const end = v => { clearTimeout(o.timer); this.wait.delete(m.id); done(v); }, o = { end, timer: setTimeout(() => end(null), w.deserializeAttachment()?.away ? 4000 : 30000), ack: () => { clearTimeout(o.timer); o.timer = setTimeout(() => end(text('Maqass took the request but has not answered yet. Call read_project to see what changed before trying again.', true)), 75000); } }; this.wait.set(m.id, o); try { w.send(JSON.stringify(m)); } catch { end(null); } });
  }
  async asleep(id, name, args) {
    const S = this.ctx.storage, snap = await S.get('snap'), old = snap && Date.now() - snap.at < DAY;
    if (old && (name === 'read_project' || name === 'read_speech')) return text(JSON.stringify({ note: `Maqass is in the background now. This is the project as it was ${Math.round((Date.now() - snap.at) / 1000)} s ago. You can still send edit calls: they wait and run by themselves when the user returns to Maqass.`, ...(name === 'read_project' ? snap.d.project : { speech: snap.d.speech }) }));
    if (name === 'read_guide') { const g = await S.get('guide'); if (g) return text(g); }
    if (old && name === 'edit') { const q = await S.get('queue') || []; if (q.length >= 20) return text('20 edits are already waiting. Ask the user to open Maqass first.', true); q.push({ t: 'call', id, name, args, at: Date.now() }); await S.put('queue', q); await this.tidyLater(); return text(`Saved, not applied yet. Maqass is in the background, so this edit runs when the user goes back to it (${q.length} waiting). You will not see its result, so later edits must not depend on new ids. Tell the user to open Maqass to see it.`); }
    return text('Maqass is not open now, so nothing was done. Ask the user to open Maqass, turn on Claude in the assistant tab, and keep the page visible.', true);
  }
  async tidyLater() { if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(Date.now() + DAY); }
  async alarm() { const s = await this.ctx.storage.get('snap'); if (s && Date.now() - s.at < DAY) return this.ctx.storage.setAlarm(s.at + DAY); await this.ctx.storage.delete(['snap', 'queue']); } // وصف المشروع ينمسح بعد يوم

  async webSocketMessage(w, m) {
    if (typeof m !== 'string' || w.deserializeAttachment()?.old) return; let b; try { b = JSON.parse(m); } catch { return; } const S = this.ctx.storage;
    if (b.t === 'away') w.serializeAttachment({ away: !!b.v });
    else if (b.t === 'ack') this.wait.get(b.id)?.ack();
    else if (b.t === 'res') { this.wait.get(b.id)?.end(b.r); const q = await S.get('queue'); if (q?.some(x => x.id === b.id)) await S.put('queue', q.filter(x => x.id !== b.id)); }
    else if (b.t === 'hello') { if (Array.isArray(b.tools)) await S.put({ tools: b.tools, guide: String(b.guide || '') }); for (const x of await S.get('queue') || []) if (Date.now() - x.at < DAY) w.send(JSON.stringify({ ...x, late: true })); }
    else if (b.t === 'snap') { if (m.length < 4e5) { await S.put('snap', { at: Date.now(), d: b.d }); await this.tidyLater(); } }
    else if (b.t === 'forget') await S.deleteAll();
  }
  webSocketClose(w, code) { try { w.close(code === 1005 || code === 1006 ? 1000 : code); } catch { } }
  webSocketError() { }
}
