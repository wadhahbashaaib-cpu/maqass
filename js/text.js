// رسم النصوص والكابشن كلمةً كلمة مع تشكيل الحروف العربية ودعم اتجاه RTL
import { toLocal, S, clamp, cdur, lerp } from './core.js';
import { at as posed } from './key.js';

export const FONTS = { Cairo: 800, Tajawal: 800, Almarai: 800, Changa: 700, 'Readex Pro': 700, 'El Messiri': 700, Lalezar: 400, Rakkas: 400, Marhey: 700, 'Baloo Bhaijaan 2': 800, 'Reem Kufi': 700, 'Aref Ruqaa': 700, Amiri: 700, Mirza: 700, Alexandria: 800, Zain: 800, Beiruti: 800, Kufam: 800, Rubik: 800, Lemonada: 700, 'Noto Kufi Arabic': 800, Blaka: 400, Handjet: 700 };
export const MODES = { none: 'ثابت', box: 'صندوق متحرك', karaoke: 'تلوين الكلمة', fill: 'تعبئة كاريوكي', pop: 'ظهور قافز', one: 'كلمة واحدة', rise: 'صعود', bounce: 'قفز الكلمة', glow: 'توهج', type: 'آلة كاتبة', wave: 'موجة', zoomw: 'تكبير الكلمة' };
export const ANIMS = { none: 'بدون', fade: 'تلاشي', pop: 'قفز', up: 'من الأسفل', down: 'من الأعلى', left: 'من اليسار', right: 'من اليمين', zoom: 'تقريب', spin: 'دوران' };
export const TEMPLATES = {
  box: ['الصندوق', { font: 'Cairo', mode: 'box', color: '#ffffff', hl: '#ff4b3a', strokeW: 8, stroke: '#000000', bg: '', size: 74 }],
  gold: ['ذهبي', { font: 'Lalezar', mode: 'karaoke', color: '#ffffff', hl: '#ffd23f', strokeW: 12, stroke: '#000000', bg: '', size: 88 }],
  pop: ['فقاعات', { font: 'Baloo Bhaijaan 2', mode: 'pop', color: '#ffffff', hl: '#7be0ff', strokeW: 14, stroke: '#17384a', bg: '', size: 84 }],
  one: ['كلمة كلمة', { font: 'Changa', mode: 'one', color: '#ffffff', hl: '#ffffff', strokeW: 14, stroke: '#000000', bg: '', size: 136 }],
  fill: ['كاريوكي', { font: 'Almarai', mode: 'fill', color: '#ffffff', hl: '#35d07f', strokeW: 8, stroke: '#0b2a19', bg: '', size: 72 }],
  strip: ['شريط أنيق', { font: 'Tajawal', mode: 'karaoke', color: '#e9e4dc', hl: '#ffffff', strokeW: 0, stroke: '#000000', bg: '#16161a', bgA: .82, size: 62 }],
  neon: ['نيون', { font: 'Readex Pro', mode: 'glow', color: '#ffffff', hl: '#ff5bd1', strokeW: 0, stroke: '#000000', bg: '', shadow: .4, size: 74 }],
  jump: ['مرح', { font: 'Marhey', mode: 'bounce', color: '#ffffff', hl: '#ffe14d', strokeW: 12, stroke: '#3a1d5c', bg: '', size: 78 }],
  rise: ['وثائقي', { font: 'El Messiri', mode: 'rise', color: '#fff7e8', hl: '#fff7e8', strokeW: 0, stroke: '#000000', bg: '', shadow: .8, size: 70 }],
  type: ['آلة كاتبة', { font: 'Reem Kufi', mode: 'type', color: '#111111', hl: '#111111', strokeW: 0, stroke: '#ffffff', bg: '#ffffff', bgA: .95, size: 64 }],
  ruqaa: ['رقعة', { font: 'Aref Ruqaa', mode: 'zoomw', color: '#ffffff', hl: '#ffb35c', strokeW: 8, stroke: '#2a1406', bg: '', size: 88 }],
  wave: ['موجة', { font: 'Rakkas', mode: 'wave', color: '#fdf3d8', hl: '#ff8a5c', strokeW: 10, stroke: '#1f1a17', bg: '', size: 84 }],
  anime: ['أوبننج أنمي', { font: 'Alexandria', mode: 'zoomw', color: '#ffffff', hl: '#ffcf33', strokeW: 18, stroke: '#1b1140', bg: '', shadow: .7, size: 92 }],
  shonen: ['قتال', { font: 'Blaka', mode: 'bounce', color: '#fff3d0', hl: '#ff3b1f', strokeW: 16, stroke: '#14060a', bg: '', shadow: .9, size: 118 }],
  manga: ['مانجا', { font: 'Kufam', mode: 'pop', color: '#0d0d10', hl: '#0d0d10', strokeW: 16, stroke: '#ffffff', bg: '', size: 80 }],
  slice: ['أنمي هادئ', { font: 'Zain', mode: 'rise', color: '#ffffff', hl: '#ffe6ef', strokeW: 6, stroke: '#5b6f9c', bg: '', shadow: .35, size: 80 }]
};
export const loadFont = f => document.fonts.load(`${FONTS[f] || 700} 40px "${f}"`, 'أبجد هوّز ABC 123').catch(() => {});
export const loadFonts = p => Promise.all([...new Set([p.capStyle.font, ...p.texts.map(t => t.font)])].map(loadFont));

const AR = /[\u0590-\u08ff\ufb1d-\ufefc]/;
const back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, out3 = x => 1 - (1 - x) ** 3;
const mc = new Map(), mctx = document.createElement('canvas').getContext('2d');
export const clearMeasure = () => mc.clear();
function width(font, w) { const k = font + w; let v = mc.get(k); if (v == null) { mctx.font = font; v = mctx.measureText(w).width; if (mc.size > 4000) mc.clear(); mc.set(k, v); } return v; }

function place(words, st, W, u) {
  const px = st.size * u, font = `${FONTS[st.font] || 700} ${px}px "${st.font}", "Cairo", sans-serif`, sp = px * .27, max = st.w * W, rtl = AR.test(words.map(w => w.w).join(''));
  const lines = []; let L = null;
  words.forEach((w, i) => { const ww = width(font, w.w); if (!L || w.br || L.w + sp + ww > max && L.a.length) { L = { a: [], w: 0 }; lines.push(L); } L.w += ww + (L.a.length ? sp : 0); L.a.push({ ...w, i, ww }); });
  const lh = px * 1.38, H = lines.length * lh; let bw = 0;
  lines.forEach((l, k) => {
    bw = Math.max(bw, l.w); let v = l.a;
    // ترتيب بصري: كلمات لاتينية متجاورة داخل سطر عربي تبقى من اليسار لليمين
    if (rtl) { const r = []; let g = []; const fl = () => { r.push(...g.reverse()); g = []; }; for (const w of v) { if (/[A-Za-z0-9]/.test(w.w) && !AR.test(w.w)) g.push(w); else { fl(); r.push(w); } } fl(); v = r.reverse(); }
    let x = -l.w / 2; for (const w of v) { w.x = x + w.ww / 2; w.y = -H / 2 + (k + .5) * lh; x += w.ww + sp; }
  });
  return { font, px, lh, H, W: bw, rtl, all: lines.flatMap(l => l.a), lines };
}
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };

// t بالزمن المحلي؛ كل كلمة لها s,e
function paint(c, words, st, t, dur, W, H, ina, outa) {
  const u = Math.min(W, H) / 1080; let cur = -1; words.forEach((w, i) => { if (t >= w.s) cur = i; });
  let show = words; if (st.mode === 'one') { show = [{ ...words[Math.max(0, cur)], br: false }]; cur = 0; }
  const P = place(show, st, W, u), { px } = P;
  c.save(); c.translate(st.x * W, st.y * H); if (st.rot) c.rotate(st.rot * Math.PI / 180);
  const A = (k, q) => { if (k === 'none' || q >= 1) return; const z = out3(clamp(q, 0, 1)); if (k !== 'pop' || true) c.globalAlpha *= clamp(q * 1.6, 0, 1); const d = (1 - z) * px * 1.6; if (k === 'pop') { const s = Math.max(.01, back(clamp(q, 0, 1))); c.scale(s, s); } else if (k === 'zoom') { const s = 2 - z; c.scale(s, s); } else if (k === 'up') c.translate(0, d); else if (k === 'down') c.translate(0, -d); else if (k === 'left') c.translate(-d * 2, 0); else if (k === 'right') c.translate(d * 2, 0); else if (k === 'spin') { c.rotate((1 - z) * -1.2); c.scale(z, z); } };
  A(ina, t / .35); A(outa, (dur - t) / .28);
  c.font = P.font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.direction = P.rtl ? 'rtl' : 'ltr';
  const padX = px * .36, a0 = c.globalAlpha;
  if (st.bg) { c.globalAlpha = a0 * st.bgA; c.fillStyle = st.bg; rr(c, -P.W / 2 - padX, -P.H / 2 - px * .08, P.W + padX * 2, P.H + px * .16, px * .26); c.fill(); c.globalAlpha = a0; }
  const w1 = P.all[cur];
  if (st.mode === 'box' && w1) { const p = P.all[cur - 1], k = out3(clamp((t - w1.s) / .13, 0, 1)), f = p && Math.abs(p.y - w1.y) < 1 ? p : w1, x = lerp(f.x, w1.x, k), ww = lerp(f.ww, w1.ww, k), s = f === w1 ? .8 + .2 * k : 1; c.fillStyle = st.hl; rr(c, x - (ww / 2 + px * .16) * s, w1.y - px * .62 * s, (ww + px * .32) * s, px * 1.24 * s, px * .24); c.fill(); }
  for (const w of P.all) {
    const act = w === w1, el = t - w.s, on = w.i <= cur; c.save(); let dx = 0, dy = 0, s = 1, al = 1, col = st.color, txt = w.w, glow = 0;
    switch (st.mode) {
      case 'karaoke': if (act) col = st.hl; break;
      case 'pop': if (!on) al = 0; else { const q = clamp(el / .24, 0, 1); s = back(q); al = Math.min(1, q * 3); if (act) col = st.hl; } break;
      case 'one': { const q = clamp(el / .18, 0, 1); s = .6 + .4 * back(q); al = Math.min(1, q * 3); break; }
      case 'rise': { const q = clamp((el + .12) / .4, 0, 1); al = q; dy = (1 - out3(q)) * px * .5; break; }
      case 'bounce': if (act) { col = st.hl; const q = clamp(el / .32, 0, 1); dy = -Math.sin(q * Math.PI) * px * .32; s = 1 + .1 * Math.sin(q * Math.PI); } break;
      case 'glow': if (act) { col = '#ffffff'; glow = 1; } else al = on ? .9 : .5; break;
      case 'type': if (!on) al = 0; else { const q = clamp(el / Math.max(.08, Math.min(.35, (w.e - w.s) * .8)), 0, 1); txt = w.w.slice(0, Math.max(1, Math.ceil(q * w.w.length))); } break;
      case 'wave': dy = Math.sin(t * 5 - w.i * .8) * px * .1; if (act) col = st.hl; break;
      case 'zoomw': if (act) { col = st.hl; s = 1 + .16 * out3(clamp(el / .15, 0, 1)); } break;
    }
    if (al <= 0) { c.restore(); continue; }
    c.globalAlpha = a0 * al; c.translate(w.x + dx, w.y + dy); if (s !== 1) c.scale(Math.max(.01, s), Math.max(.01, s));
    let tx = 0; if (txt !== w.w) { c.textAlign = P.rtl ? 'right' : 'left'; tx = P.rtl ? w.ww / 2 : -w.ww / 2; if (c.direction === 'rtl') c.textAlign = 'right'; }
    if (st.shadow) { c.shadowColor = `rgba(0,0,0,${.85 * st.shadow})`; c.shadowBlur = px * .22; c.shadowOffsetY = px * .05; }
    if (glow) { c.shadowColor = st.hl; c.shadowBlur = px * .5; c.shadowOffsetY = 0; c.fillStyle = st.hl; c.fillText(txt, tx, 0); c.fillText(txt, tx, 0); }
    if (st.strokeW) { c.lineWidth = st.strokeW * u * 1.3; c.strokeStyle = st.stroke; c.strokeText(txt, tx, 0); c.shadowColor = 'transparent'; }
    c.fillStyle = col; c.fillText(txt, tx, 0);
    if (st.mode === 'fill' && on) { const q = clamp(el / Math.max(.08, w.e - w.s), 0, 1), f = w.ww + px * .1; c.shadowColor = 'transparent'; c.beginPath(); c.rect(P.rtl ? f / 2 - f * q : -f / 2, -px, f * q, px * 2); c.clip(); c.fillStyle = st.hl; c.fillText(txt, tx, 0); }
    c.restore();
  }
  c.restore(); return { x: st.x * W, y: st.y * H, w: P.W + padX * 2, h: P.H, rot: st.rot || 0 };
}
export function textWords(o) { // توقيت تقديري لكلمات النص اليدوي
  const out = []; o.text.split('\n').forEach((l, k) => l.split(/\s+/).filter(Boolean).forEach((w, i) => out.push({ w, br: k > 0 && i === 0 })));
  const step = Math.min(.28, o.dur * .7 / Math.max(1, out.length)); out.forEach((w, i) => { w.s = i * step; w.e = (i + 1) * step; });
  if (['box', 'karaoke', 'bounce', 'zoomw', 'glow', 'one', 'fill'].includes(o.mode)) { const d = o.dur / Math.max(1, out.length); out.forEach((w, i) => { w.s = i * d; w.e = (i + 1) * d; }); }
  return out;
}
export const cleanWord = w => w.replace(/[.,!?؟،؛:;"'«»…()[\]]+/g, '');

// ---------- الكابشن يتبع القصات: توقيت المصدر -> توقيت الخط الزمني ----------
export function placedCaptions() {
  const { p } = S, out = [], by = new Map();
  for (const c of p.caps) { if (!c.asset) { if (c.words.length) out.push({ id: c.id, s: c.words[0].s, e: c.words.at(-1).e, words: c.words.map(w => ({ ...w })) }); } else (by.get(c.asset) || by.set(c.asset, []).get(c.asset)).push(c); }
  if (by.size) for (const c of [...p.main, ...p.overlays, ...p.audios]) {
    const l = by.get(c.asset); if (!l) continue; const end = c.start + cdur(c);
    for (const k of l) for (const w of k.words) {
      const m = (w.s + w.e) / 2; if (m < c.in || m >= c.out) continue;
      const s = c.start + toLocal(c, Math.max(w.s, c.in)), e = Math.min(end, c.start + toLocal(c, w.e));
      const g = out.findLast(x => x.id === k.id), n = { w: w.w, s, e }; if (g && s - g.e < 1.2 && s >= g.s) { g.words.push(n); g.e = e; } else out.push({ id: k.id, s, e, words: [n] });
    }
  }
  out.sort((a, b) => a.s - b.s);
  // يبقى السطر ظاهراً حتى التالي إن كان الفراغ قصيراً
  out.forEach((g, i) => { const n = out[i + 1]; g.show = n ? Math.min(n.s, g.e + .35) : g.e + .35; });
  return out;
}
let cache = null; export const captions = () => cache ||= placedCaptions(); export const dirtyCaps = () => cache = null;

export const boxes = new Map();
export function drawTexts(c, W, H, t) {
  const { p } = S; c.clearRect(0, 0, W, H); boxes.clear(); let any = false;
  if (p.capStyle.on) { const g = captions().findLast(x => t >= x.s && t < x.show); if (g) { any = true; const ws = g.words.map(w => ({ ...w, w: p.capStyle.noPunct ? cleanWord(w.w) : w.w, s: w.s - g.s, e: w.e - g.s })).filter(w => w.w); if (ws.length) boxes.set('caps', paint(c, ws, p.capStyle, t - g.s, 1e6, W, H, 'none', 'none')); } }
  for (const o0 of p.texts) if (t >= o0.start && t < o0.start + o0.dur) { const o = posed(o0, t); const w = textWords(o); if (!w.length) continue; any = true; boxes.set(o.id, paint(c, w, o, t - o.start, o.dur, W, H, o.inA, o.outA)); }
  return any;
}
// معاينة مصغّرة لقوالب الكابشن
export function preview(cv, st, t) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, ws = 'كلامك يظهر هنا'.split(' ').map((w, i) => ({ w, s: i * .5, e: i * .5 + .5 })); c.clearRect(0, 0, W, H);
  paint(c, ws, { ...st, x: .5, y: .5, w: .94, size: st.mode === 'one' ? 420 : Math.min(330, st.size * 3.6), strokeW: st.strokeW * 3 }, t % 2.1, 9, W, H, 'none', 'none');
}
