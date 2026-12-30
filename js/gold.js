// كلود الذهبي: تطبيق Claude حقك يتحكم في مقص مباشرة، عبر موصل خاص (مجلد connector في المستودع)
const K = 'maqass-gold', HOME = 'maqass.wadhahbashaaib.workers.dev'; // HOME: عنوان موصل مقص المشترك، فما يحتاج أحد يركّب موصل
const rnd = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
let st = { host: HOME, room: '', on: false, eyes: true, used: 0 }; try { st = { ...st, ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { } st.host ||= HOME; if (!/^[\w-]{40,64}$/.test(st.room)) st.room = rnd();
const save = () => { try { localStorage.setItem(K, JSON.stringify(st)); } catch { } };
let A, ws, tm, beat, tries = 0, chain = Promise.resolve(), snapT, lastSnap = '', seen = (() => { try { return JSON.parse(sessionStorage.getItem(K + '-seen') || '[]'); } catch { return []; } })(); const jobs = new Map(); let jn = 0;
export const G = { state: 'off', log: [], get host() { return st.host; }, get on() { return st.on; }, get eyes() { return st.eyes; }, get used() { return st.used; }, get link() { return st.host ? `https://${st.host}/${st.room}/mcp` : ''; } };
export const eyes = v => { st.eyes = v; save(); };
export const init = a => { A = a; if (st.on && st.host) open_(); addEventListener('pagehide', () => { if (!st.on || !ws) return; snap(); const w = ws; ws = null; clearInterval(beat); w.close(); set('wait'); }); addEventListener('pageshow', e => { if (e.persisted && st.on && !ws) open_(); }); addEventListener('online', () => st.on && G.state !== 'on' && open_()); document.addEventListener('visibilitychange', () => { if (!st.on) return; tx({ t: 'away', v: document.hidden }); if (document.hidden) snap(); else if (G.state !== 'on') { tries = 0; open_(); } }); };
const set = s => { if (G.state === s) return; G.state = s; A.changed(); };
const tx = o => { try { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); } catch { } };

export async function join(addr) { // يتأكد إن العنوان موصل مقص فعلاً
  const h = String(addr).trim().replace(/^https?:\/\//i, '').split(/[/?#\s]/)[0].toLowerCase(); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) && !/^localhost:\d+$/.test(h)) throw new Error('العنوان ناقص. شكله مثل: maqass-claude.اسمك.workers.dev');
  let j; try { j = await (await fetch(`${/^localhost/.test(h) ? 'http' : 'https'}://${h}/`, { signal: AbortSignal.timeout(9000), cache: 'no-store' })).json(); } catch { throw new Error('ما رد هذا العنوان. إذا توك مركّبه انتظر دقيقة وجرّب'); }
  if (j?.name !== 'maqass-claude') throw new Error('هذا العنوان مو موصل مقص'); st.host = h; start();
}
export const start = () => { st.on = true; tries = 0; save(); open_(); };
export const stop = () => { st.on = false; save(); clearTimeout(tm); clearInterval(beat); const w = ws; ws = null; w?.close(); set('off'); for (const j of jobs.values()) j.ac.abort(); };
export function renew() { tx({ t: 'forget' }); st.room = rnd(); st.used = 0; save(); const w = ws; ws = null; w?.close(); set('off'); start(); } // رابط جديد يلغي القديم فوراً
export const leave = () => { tx({ t: 'forget' }); stop(); st.host = HOME; st.room = rnd(); st.used = 0; save(); A.changed(); };

function open_() {
  clearTimeout(tm); clearInterval(beat); const old = ws; ws = null; old?.close(); set('wait'); const w = ws = new WebSocket(`${/^localhost/.test(st.host) ? 'ws' : 'wss'}://${st.host}/${st.room}/live`); let pong = Date.now();
  w.onopen = () => { if (ws !== w) return w.close(); tries = 0; lastSnap = ''; tx({ t: 'away', v: document.hidden }); tx({ t: 'hello', tools: list(), guide: A.guide() }); snap(); set('on'); beat = setInterval(() => { if (Date.now() - pong > 70000) return w.close(); try { w.send('ping'); } catch { } }, 25000); };
  w.onmessage = e => { if (e.data === 'pong') { pong = Date.now(); return; } let m; try { m = JSON.parse(e.data); } catch { return; } if (ws !== w) return; if (m.t === 'bye') { ws = null; clearInterval(beat); set('moved'); return; } if (m.t === 'call') take(m); };
  w.onclose = () => { if (ws !== w) return; ws = null; clearInterval(beat); if (!st.on) return; set('wait'); tm = setTimeout(open_, Math.min(30000, 1000 * 2 ** tries++)); };
}
export function touched() { if (G.state === 'on') { clearTimeout(snapT); snapT = setTimeout(snap, 1500); } } // بعد كل تعديل
function snap() { clearTimeout(snapT); if (G.state === 'off') return; const d = A.snapshot(), s = JSON.stringify(d); if (s === lastSnap) return; lastSnap = s; tx({ t: 'snap', d }); }

const list = () => A.tools().concat(WAIT).map(t => ({ name: t.name, title: t.title || t.name.replace(/_/g, ' '), description: t.description, inputSchema: { type: 'object', properties: {}, ...t.inputSchema }, annotations: { readOnlyHint: !!t.read, destructiveHint: false, openWorldHint: false } }));
const WAIT = [{ name: 'wait', read: true, title: 'انتظر النتيجة', description: 'Waits up to 40 seconds for a long job that another tool started, and returns its result when ready. Call again while it says it is still running.', inputSchema: { properties: { job: { type: 'string' } }, required: ['job'] } }];
const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
async function pack(r) { if (r?.images) return { content: [{ type: 'text', text: r.text || 'ok' }, ...await Promise.all(r.images.map(async b => ({ type: 'image', data: await b64(b), mimeType: b.type || 'image/jpeg' })))] }; const t = typeof r === 'string' ? r : JSON.stringify(r ?? 'ok'); return { content: [{ type: 'text', text: t.length > 120000 ? t.slice(0, 120000) + '… (cut)' : t }] }; }
const bad = e => ({ content: [{ type: 'text', text: 'error: ' + (e?.message || e) }], isError: true });

function take(m) {
  tx({ t: 'ack', id: m.id }); if (seen.includes(m.id)) { if (m.late) tx({ t: 'res', id: m.id, r: {} }); return; } seen.push(m.id); seen = seen.slice(-60); try { sessionStorage.setItem(K + '-seen', JSON.stringify(seen)); } catch { }
  const T = A.tools().find(t => t.name === m.name) || WAIT.find(t => t.name === m.name), back = r => tx({ t: 'res', id: m.id, r }); if (!T) return back(bad(/_scene$/.test(m.name) ? 'Drawing with code is closed. Use hero_picture for the main characters, draw_options for places, animate_action for movement.' : 'unknown tool'));
  if (!st.used) A.changed(); st.used++; save(); const line = { name: m.name, text: A.label(m.name, m.args), s: 'run', at: Date.now() }; if (m.name !== 'wait') { G.log.push(line); G.log = G.log.slice(-40); A.busy(true, line); }
  const end = s => { line.s = s; if (m.name !== 'wait') A.busy(false, line); };
  if (m.name === 'wait') { const j = jobs.get(String(m.args?.job)); if (!j) return back(bad('no such job')); return hold(j, back); }
  const ac = new AbortController(), run = async () => { if (!st.on) throw new Error('the user stopped you'); return pack(await T.execute(m.args || {}, ac.signal, line)); };
  const p = T.long ? run() : chain = chain.catch(() => {}).then(run), j = { id: 'j' + ++jn, ac, p: p.then(r => { end('ok'); return r; }, e => { end('bad'); return bad(e); }) }; jobs.set(j.id, j); if (jobs.size > 30) jobs.delete(jobs.keys().next().value); hold(j, back);
}
async function hold(j, back) { let t; const r = await Promise.race([j.p, new Promise(k => { t = setTimeout(k, 40000); })]); clearTimeout(t); back(r || { content: [{ type: 'text', text: `Still running on the user's device. Call wait with job "${j.id}".` }] }); }

// ---------- الشاشة: كل زر وخانة ظاهرة، برقم يقدر Claude يضغطه ----------
let refs = []; const vis = e => e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false && e.getClientRects().length && !e.closest('[inert]');
const name = e => (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.title || e.innerText || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 70);
export function screen() {
  refs = []; const d = document.querySelector('#dlg[open]'), roots = d ? [['dialog', d]] : [['top', 'header'], ['tabs', '#rail'], ['panel', '#panel'], ['properties', '#insp'], ['playback', '#bar'], ['home', '#home']].map(([n, q]) => [n, document.querySelector(q)]), out = [];
  for (const [n, r] of roots) { if (!r || !vis(r)) continue; const L = []; for (const e of r.querySelectorAll('h1,h2,h3,p,button,input,select,textarea,summary')) {
    if (!vis(e) || e.closest('[data-mine]') || e.type === 'password' || e.type === 'file' || refs.length > 260) continue; const t = e.tagName; if (/^(H\d|P)$/.test(t)) { const x = e.innerText.trim().slice(0, 160); if (x) L.push((t === 'P' ? '' : '## ') + x); continue; }
    refs.push(e); const i = refs.length, on = e.getAttribute('aria-pressed') === 'true' || e.checked ? ' (on)' : '', off = e.disabled ? ' (disabled)' : '';
    L.push(`[${i}] ${t === 'SELECT' ? `select "${name(e)}" = ${e.selectedOptions[0]?.text}; options: ${[...e.options].map(o => o.text).slice(0, 40).join(' | ')}` : e.type === 'range' ? `slider "${name(e)}" = ${e.value} (${e.min}..${e.max})` : e.type === 'checkbox' ? `switch "${name(e)}"` : e.type === 'color' ? `color "${name(e)}" = ${e.value}` : t === 'INPUT' || t === 'TEXTAREA' ? `field "${name(e)}" = ${JSON.stringify(e.value.slice(0, 200))}` : `button "${name(e)}"`}${on}${off}`);
  } if (L.length) out.push(`=== ${n} ===`, ...L); } const toast = document.querySelector('#toast.on'); if (toast) out.push('message: ' + toast.textContent); return out.join('\n');
}
const RISK = /ابدأ مشروع|مشروع جديد|احذف|حذف|امسح|افصل|اشترك|ادفع|اشحن|ثبّت/;
const target = o => { let e = o.ref != null ? refs[+o.ref - 1] : null; if (!e && o.label) { screen(); const q = String(o.label).trim(); e = refs.find(x => name(x) === q) || refs.find(x => name(x).includes(q)); } if (!e?.isConnected || !vis(e)) throw new Error('that control is not on the screen now; call screen again'); if (e.disabled) throw new Error('that control is disabled'); return e; };
export async function press(o) { const e = target(o), n = name(e); if (e.matches('input:not([type=checkbox]),select,textarea')) throw new Error('use fill for this one'); if (RISK.test(n) && !await A.allow(n)) throw new Error('the user said no to this button'); e.click(); await new Promise(r => setTimeout(r, 350)); return `pressed "${n}"\n${screen().slice(0, 6000)}`; }
export async function fill(o) {
  const e = target(o), v = String(o.value ?? ''); if (e.matches('button,summary,[type=checkbox]')) throw new Error('use press for this one'); let set = v;
  if (e.tagName === 'SELECT') { const x = [...e.options].find(p => p.text === v || p.value === v) || [...e.options].find(p => p.text.includes(v)); if (!x || !v) throw new Error('no such option'); set = x.value; } else if (e.type === 'range') { if (v === '' || !isFinite(v)) throw new Error('needs a number'); set = String(Math.min(+e.max, Math.max(+e.min, +v))); } else if (e.type === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) throw new Error('needs #rrggbb');
  e.value = set; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 120)); return `"${name(e) || 'field'}" is now ${e.tagName === 'SELECT' ? v : e.value}`;
}
