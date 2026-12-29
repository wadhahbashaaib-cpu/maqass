// طبقات السل مثل استوديوهات الأنمي: البطل ينرسم مرة وحدة بكل وضعياته في لوحة وحدة، ثم يتركّب على خلفيات مستقلة
// كذا يبقى نفس الوجه ونفس اللبس في كل لقطة، لأنه نفس الرسمة فعلاً
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), cx = c => c.getContext('2d', { willReadFrequently: true });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// يفصل الشخصية عن الخلفية السادة. الأخضر بالكروما، والأبيض بالتعبئة من الحواف حتى يبقى القميص الأبيض
export function matte(img) {
  const W = img.width, H = img.height, c = mk(W, H), g = cx(c); g.drawImage(img, 0, 0); const im = g.getImageData(0, 0, W, H), d = im.data, N = W * H, al = new Float32Array(N), bd = []; for (let x = 0; x < W; x += 3) for (const y of [0, 1, H - 2, H - 1]) bd.push(y * W + x); for (let y = 0; y < H; y += 3) for (const x of [0, 1, W - 2, W - 1]) bd.push(y * W + x);
  const med = k => { const l = bd.map(i => d[i * 4 + k]).sort((a, b) => a - b); return l[l.length >> 1]; }, B = [med(0), med(1), med(2)], sat = Math.max(...B) - Math.min(...B);
  if (sat > 70) { // كروما: مسافة اللون نفسه بغض النظر عن الإضاءة، ثم نشيل انعكاس الأخضر من الحواف
    const hi = B.indexOf(Math.max(...B)), o = [0, 1, 2].filter(k => k !== hi), full = B[hi] - Math.max(B[o[0]], B[o[1]]); for (let i = 0; i < N; i++) { const p = i * 4, e = d[p + hi] - Math.max(d[p + o[0]], d[p + o[1]]), a = 1 - clamp((e / full - .08) / .72, 0, 1); al[i] = a; if (e > 0) d[p + hi] -= e; if (a > .02 && a < .98) for (const k of o) d[p + k] = clamp((d[p + k] - B[k] * (1 - a)) / a, 0, 255); }
  } else {
    const df = i => { const p = i * 4; return Math.max(Math.abs(d[p] - B[0]), Math.abs(d[p + 1] - B[1]), Math.abs(d[p + 2] - B[2])); }, bg = new Uint8Array(N), q = new Int32Array(N); let n = 0; const put = i => { if (!bg[i] && df(i) < 22) { bg[i] = 1; q[n++] = i; } }; for (const i of bd) put(i); for (let k = 0; k < n; k++) { const i = q[k], x = i % W; if (x) put(i - 1); if (x < W - 1) put(i + 1); if (i >= W) put(i - W); if (i < N - W) put(i + W); }
    for (let i = 0; i < N; i++) { if (bg[i]) continue; const x = i % W; let e = 0; for (const j of [x ? i - 1 : i, x < W - 1 ? i + 1 : i, i >= W ? i - W : i, i < N - W ? i + W : i]) e |= bg[j]; al[i] = e ? clamp((df(i) - 30) / 170, 0, 1) : 1; if (e && al[i] < 1) for (let k = 0; k < 3; k++) d[i * 4 + k] = clamp((d[i * 4 + k] - B[k] * (1 - al[i])) / Math.max(.05, al[i]), 0, 255); }
  }
  for (let i = 0; i < N; i++) d[i * 4 + 3] = Math.round(al[i] * 255); g.putImageData(im, 0, 0); return c;
}
// يقسّم اللوحة إلى وضعيات من اليسار لليمين
export function split(m, want = 0) {
  const k = Math.max(1, m.width / 512), w = Math.round(m.width / k), h = Math.round(m.height / k), s = mk(w, h), g = cx(s); g.drawImage(m, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, id = new Int32Array(w * h), L = []; const on = i => d[i * 4 + 3] > 70;
  for (let i = 0; i < w * h; i++) if (on(i) && !id[i]) { const n = L.length + 1, q = [i], b = { n, a: 0, x0: w, y0: h, x1: 0, y1: 0 }; id[i] = n; while (q.length) { const j = q.pop(), x = j % w, y = j / w | 0; b.a++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const u = x + dx, v = y + dy, t = v * w + u; if (u >= 0 && v >= 0 && u < w && v < h && on(t) && !id[t]) { id[t] = n; q.push(t); } } } L.push(b); }
  if (!L.length) return []; const top = Math.max(...L.map(b => b.a)), big = L.filter(b => b.a > top * .2).map(b => ({ ...b, ids: new Set([b.n]) })); for (const b of L) if (b.a <= top * .2 && b.a > 6) { const o = big.map(q => [Math.max(0, q.x0 - b.x1, b.x0 - q.x1), q]).sort((a, c) => a[0] - c[0])[0]; if (o && o[0] < w * .02) { o[1].ids.add(b.n); o[1].x0 = Math.min(o[1].x0, b.x0); o[1].x1 = Math.max(o[1].x1, b.x1); o[1].y0 = Math.min(o[1].y0, b.y0); o[1].y1 = Math.max(o[1].y1, b.y1); } }
  // وضعيتان متلاصقتان: نقص عند أنحف عمود
  while (want && big.length < want) { const b = big.reduce((a, c) => c.x1 - c.x0 > a.x1 - a.x0 ? c : a), bw = b.x1 - b.x0, rest = big.filter(x => x !== b), avg = rest.length ? rest.reduce((a, c) => a + c.x1 - c.x0, 0) / rest.length : bw / want; if (bw < avg * 1.45) break; let best = -1, low = 1e9; for (let x = Math.round(b.x0 + bw * .3); x < b.x0 + bw * .7; x++) { let n = 0; for (let y = b.y0; y <= b.y1; y++) n += b.ids.has(id[y * w + x]); if (n < low) { low = n; best = x; } } if (low > (b.y1 - b.y0) * .3) break; big.splice(big.indexOf(b), 1, { ...b, x1: best, cutR: best }, { ...b, x0: best + 1, cutL: best + 1 }); }
  return big.sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1).map(b => {
    const p = 3, X = Math.max(0, (b.cutL ?? b.x0 - p) * k), Y = Math.max(0, (b.y0 - p) * k), WW = Math.min(m.width - X, ((b.cutR ?? b.x1 + p) + 1) * k - X), HH = Math.min(m.height - Y, (b.y1 + p + 1) * k - Y), c = mk(WW, HH), q = cx(c); q.drawImage(m, -X, -Y); const im = q.getImageData(0, 0, c.width, c.height), e = im.data; // نمسح أطراف الجار
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (!e[i + 3]) continue; const n = id[Math.min(h - 1, (y + Y) / k | 0) * w + Math.min(w - 1, (x + X) / k | 0)]; if (n && !b.ids.has(n)) e[i + 3] = 0; } q.putImageData(im, 0, 0); c.cut = b.y1 >= h - 3; return c;
  });
}
// نتيجة سليمة؟ عدد الوضعيات، وما فيه بقايا خلفية
export function sheet(img, want) { const f = split(matte(img), want).filter(c => c.height > img.height * .3 && c.width > img.width * .04); return f; }

// يلبّس الشخصية إضاءة المكان: لون الجو، ونور الحافة من جهة الضوء، وظل من تحت
export function relight(fig, bg, box, amt = 1) {
  const s = mk(48, 48 * bg.height / bg.width), g = cx(s); g.drawImage(bg, 0, 0, s.width, s.height); const d = g.getImageData(0, 0, s.width, s.height).data, av = (x0, x1, y0, y1, top) => { const l = []; for (let y = clamp(y0 * s.height, 0, s.height - 1) | 0; y <= clamp(y1 * s.height, 0, s.height - 1); y++) for (let x = clamp(x0 * s.width, 0, s.width - 1) | 0; x <= clamp(x1 * s.width, 0, s.width - 1); x++) { const i = (y * s.width + x) * 4; l.push([d[i], d[i + 1], d[i + 2], d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11]); } l.sort((a, b) => b[3] - a[3]); if (top) l.length = Math.max(1, l.length * top | 0); return [0, 1, 2, 3].map(k => l.reduce((a, c) => a + c[k], 0) / l.length); };
  const all = av(0, 1, 0, 1), near = av(box.x - box.w * .8, box.x + box.w * .8, box.y - box.h / 2, box.y + box.h / 2), amb = [0, 1, 2].map(k => all[k] * .4 + near[k] * .6), aL = Math.max(1, amb[0] * .3 + amb[1] * .59 + amb[2] * .11), L = av(0, Math.max(.1, box.x - box.w * .3), 0, .8, .15), R = av(Math.min(.9, box.x + box.w * .3), 1, 0, .8, .15), right = R[3] > L[3], key = right ? R : L;
  const W = fig.width, H = fig.height, c = mk(W, H), q = cx(c); q.drawImage(fig, 0, 0); const lum = clamp(.5 + aL / 255 * .75, .56, 1.04), tint = [0, 1, 2].map(k => clamp((1 + (amb[k] / aL - 1) * .42) * lum, .35, 1.12)), mix = v => 1 + (v - 1) * amt, T = tint.map(mix), rim = Math.max(2, H * .006) | 0, im = q.getImageData(0, 0, W, H), e = im.data, A = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) A[i] = e[i * 4 + 3];
  const contrast = clamp((key[3] - aL) / 120, 0, 1) * amt, kc = [0, 1, 2].map(k => key[k] / Math.max(1, key[3]) * 210);
  for (let y = 0; y < H; y++) { const sh = 1 - .2 * amt * ss(.45, 1, y / H); for (let x = 0; x < W; x++) { const i = y * W + x; if (!A[i]) continue; const xs = x + (right ? rim : -rim), out = xs < 0 || xs >= W ? 1 : 1 - A[clamp(y - (rim >> 1), 0, H - 1) * W + xs] / 255, edge = out * contrast * .42, side = 1 + (right ? x / W - .5 : .5 - x / W) * .18 * contrast; for (let k = 0; k < 3; k++) { const v = e[i * 4 + k] * T[k] * sh * side; e[i * 4 + k] = clamp(v + (255 - v) * edge * kc[k] / 255, 0, 255); } } }
  q.putImageData(im, 0, 0); return c;
}
// ظل ملامس للأرض داخل نفس الصورة، حتى يتحرك معها
export function grounded(fig, dark = .5) { const p = Math.round(fig.height * .035), c = mk(fig.width * 1.1, fig.height + p), g = cx(c); const s = cx(mk(1, 1)); g.save(); g.translate(c.width / 2, fig.height - p * .2); g.scale(1, p * 1.05 / (c.width / 2)); const r = g.createRadialGradient(0, 0, 0, 0, 0, c.width * .42); r.addColorStop(0, `rgba(8,8,20,${dark})`); r.addColorStop(.6, `rgba(8,8,20,${dark * .5})`); r.addColorStop(1, 'rgba(8,8,20,0)'); g.fillStyle = r; g.fillRect(-c.width / 2, -c.width / 2, c.width, c.width); g.restore(); g.drawImage(fig, fig.width * .05, 0); return c; }

// مكان وحجم الشخصية في الكادر حسب نوع اللقطة، بنسبة من ارتفاع الشاشة
export function stage(size, fig, ar, x = .5, bust = false, n = 1) {
  const a = fig.width / fig.height; let h = size === 'close' ? (bust ? 1.02 : 2.7) : size === 'medium' ? (bust ? .86 : 1.5) : size === 'low' ? 1.12 : .62; if (ar < 1) h *= size === 'wide' || size === 'low' ? .8 : .66; if (h * a > ar * .95 / n) h = Math.max(h * .55, ar * .95 / n / a);
  const top = size === 'close' ? (bust ? 1 - h + .02 : .07) : size === 'medium' ? (bust ? 1 - h + .02 : .16) : size === 'low' ? .1 : (ar < 1 ? .86 : .95) - h; return { h, w: h * a / ar, x: clamp(x, .12, .88), y: top + h / 2 };
}
export const toBlob = (c, t = 'image/png') => new Promise(r => c.toBlob(r, t, .95));

// المخرج: يحوّل القصة إلى شخصيات ولقطات وخلفيات منفصلة
export const PLAN = (story, n, heroes) => `${heroes.length ? `Known characters. Copy each look word for word: ${JSON.stringify(heroes.map(x => ({ name: x.name, look: x.en })))}\n` : ''}Story, one shot per line:
${story}
Plan ${n} anime shots, in order. Characters and backgrounds are drawn separately, like real cel animation.
"cast": every person or creature that appears, at most 3, "id" one English word, "look" under 40 words: age, gender, hair, eyes, exact clothes with colors. No pose, no place.
"shots": one per line. "bg": the empty place only, under 35 words, always a real named place, also in close-ups (reuse the place of the shot before if the line names none): location, time, weather, light, camera angle. Never mention people in it. "who": up to 2 of {"id","pose","size","x"}: "pose" under 8 words says body action, facing and expression; "size" is wide, medium, close or low; "x" 0.2 to 0.8. Leave "who" empty when nobody is seen.
If it asks for sexual content reply {"no":true}.
JSON only: {"cast":[{"id":"","look":""}],"shots":[{"bg":"","who":[{"id":"","pose":"","size":"wide","x":0.5}]}]}`;
export function tidy(r, n) { // نصلح رد المخرج إذا نقص منه شي
  const cast = (Array.isArray(r.cast) ? r.cast : []).slice(0, 3).map(c => ({ id: String(c.id || '').toLowerCase().trim(), look: String(c.look || '').slice(0, 400) })).filter(c => c.id && c.look), shots = (Array.isArray(r.shots) ? r.shots : []).slice(0, n).map(s => ({ bg: String(s.bg || s.background || '').slice(0, 400), who: (Array.isArray(s.who) ? s.who : []).slice(0, 2).map(w => ({ id: String(w.id || '').toLowerCase().trim(), pose: String(w.pose || 'standing').slice(0, 90), size: ['wide', 'medium', 'close', 'low'].includes(w.size) ? w.size : 'medium', x: clamp(+w.x || .5, .2, .8) })).filter(w => cast.some(c => c.id === w.id)) })).filter(s => s.bg);
  for (const s of shots) if (s.who.length === 2 && Math.abs(s.who[0].x - s.who[1].x) < .3) { const [a, b] = s.who[0].x <= s.who[1].x ? s.who : [s.who[1], s.who[0]]; a.x = .3; b.x = .7; } return { cast, shots };
}
// كل وضعيات الشخصية في أقل عدد لوحات: 4 وضعيات في كل لوحة، والقريبة لحالها لأنها نص جسم
export function sheets(plan) {
  const out = []; for (const c of plan.cast) for (const bust of [false, true]) { const l = []; plan.shots.forEach((s, i) => s.who.forEach((w, k) => { if (w.id === c.id && (w.size === 'close' || w.size === 'medium') === bust) l.push({ i, k, pose: w.pose }); })); for (let q = 0; q < l.length; q += 4) out.push({ id: c.id, look: c.look, bust, use: l.slice(q, q + 4) }); } return out;
}
const NUM = ['', 'one', 'two', 'three', 'four'];
export const sheetText = s => { const n = Math.max(2, s.use.length), p = s.use.map(u => u.pose); while (p.length < n) p.push('standing calm, three-quarter view'); return `character model sheet, one single character repeated in ${NUM[n]} separate poses side by side with empty space between them, flat solid bright ${/green|teal|mint|emerald/i.test(s.look) ? 'magenta' : 'green'} background, chroma key, no shadow on the ground, clean lineart, ${s.bust ? 'waist up portraits' : 'full body, feet visible'}. ${s.look}. From left to right: ${p.join('; ')}`; };
export const bgText = b => `no humans, empty scenery, anime background art, highly detailed, cinematic light, ${b}`;

// اللقطة كاملة برسمة وحدة: مواصفات الشخصية تنكتب حرفياً نفسها في كل لقطة، وهذا اللي يثبّت شكلها
const SEE = { wide: 'wide shot, full body', medium: 'medium shot, waist up', close: 'close-up on the face', low: 'low angle, full body, dynamic perspective' };
export function shotText(plan, s) {
  if (!s.who.length) return bgText(s.bg); const L = s.who.map(w => ({ ...w, look: plan.cast.find(c => c.id === w.id).look })), T = L.map(w => /\b(girl|woman|female|lady|she|mother|sister|princess|queen)\b/i.test(w.look) ? 'girl' : /\b(boy|man|male|he|father|brother|prince|king|guy)\b/i.test(w.look) ? 'boy' : 'other'), n = k => T.filter(t => t === k).length, tag = ['boy', 'girl', 'other'].filter(n).map(k => `${n(k)}${k}${n(k) > 1 ? 's' : ''}`).join(', ');
  return `${tag}${L.length === 1 ? ', solo' : ', standing together in one continuous scene, single full frame'}, ${L.map((w, i) => `${L.length > 1 ? (T[i] === 'other' ? 'one is ' : `the ${T[i]} is `) : ''}${w.look}, ${w.pose}`).join('. ')}, ${SEE[L.find(w => w.size === 'close')?.size || L[0].size]}, ${s.bg}`;
}
