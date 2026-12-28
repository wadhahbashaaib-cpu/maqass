// ربط Claude في الموقع المستقل: المتصفح يتصل مباشرة بمفتاح صاحبه، بنفس واجهة sample المستخدمة داخل claude.ai
import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';

const MODEL = 'claude-opus-5-6';
const err = (code, e, text) => ({ code, message: e?.message || code, ...(text ? { text } : {}) });
function code(e) {
  if (e instanceof Anthropic.APIUserAbortError) return 'cancelled';
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return 'bad_key';
  if (e instanceof Anthropic.RateLimitError) return 'rate_limited';
  if (e instanceof Anthropic.APIConnectionError) return 'offline';
  if (e instanceof Anthropic.APIError) return e.status === 402 || e.type === 'billing_error' || /credit balance/i.test(e.message) ? 'no_credit' : e.status === 529 || e.type === 'overloaded_error' ? 'busy' : e.status === 413 ? 'prompt_too_large' : 'upstream_error';
  return null;
}
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); });

export async function checkKey(key) { const c = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 }); try { await c.models.retrieve(MODEL); return null; } catch (e) { return code(e) || 'upstream_error'; } }

export function connect(key) {
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  async function sample(input, { onText, signal, tools = [], images } = {}) {
    let msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(m => ({ role: m.role, content: m.content })), system; const say = [];
    if (msgs.length > 1 && msgs[1].role === 'user' || msgs.length > 2) { system = [{ type: 'text', text: msgs[0].content, cache_control: { type: 'ephemeral' } }]; msgs = msgs.slice(1); }
    if (images?.length) { const l = msgs.at(-1); l.content = [...await Promise.all(images.map(async b => ({ type: 'image', source: { type: 'base64', media_type: b.type, data: await b64(b) } }))), { type: 'text', text: l.content }]; }
    let shown = '', cur = ''; const all = () => [...say, cur].filter(t => t.trim()).join('\n\n');
    try {
      const runner = client.beta.messages.toolRunner({
        model: MODEL, max_tokens: 32000, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', thread: false, stream: true, max_iterations: 14, ...(system ? { system } : {}), messages: msgs,
        tools: tools.map(t => betaTool({ name: t.name, description: t.description, inputSchema: t.inputSchema || { type: 'object', properties: {} }, run: async i => { const r = await t.execute(i || {}, { signal: signal || new AbortController().signal }); if (r?.images) return [{ type: 'text', text: r.text }, ...await Promise.all(r.images.map(async b => ({ type: 'image', source: { type: 'base64', media_type: b.type, data: await b64(b) } })))]; return typeof r === 'string' ? r : JSON.stringify(r ?? 'ok'); } }))
      }, { signal });
      let last; for await (const st of runner) { cur = ''; st.on('text', d => { cur += d; const t = all(); if (t && t !== shown) { shown = t; onText?.({ text: t, delta: d }); } }); last = await st.finalMessage(); if (last.stop_reason === 'refusal') throw err('refused'); if (cur.trim()) say.push(cur); cur = ''; if (last.stop_reason !== 'tool_use') break; if (signal?.aborted) throw err('cancelled'); }
      const text = all(); if (!text) throw err('empty_completion'); return { text, truncated: last?.stop_reason === 'max_tokens' };
    } catch (e) { if (signal?.aborted) throw err('cancelled', e, all()); if (e && typeof e.code === 'string' && !(e instanceof Error)) throw e; throw err(code(e) || 'upstream_error', e, all()); }
  }
  sample.json = async (input, o) => { const { text } = await sample(input, o), i = text.search(/[[{]/), j = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}')); try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { throw err('invalid_json', e, text); } };
  sample.toolImages = true;
  sample.limits = async () => ({ maxPromptBytes: 262144, tools: { maxCount: 16 }, images: { maxCount: 4, mediaTypes: ['image/jpeg'] } });
  return sample;
}
