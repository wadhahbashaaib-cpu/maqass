// فئات الأجهزة: نقيس الجهاز فعلاً بدل ما نخمّن، وكل فئة تأخذ أقصى شي تقدر عليه
const K = 'maqass-tier', mq = q => matchMedia(q).matches, cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 0;
export const TIERS = [ // view: دقة المعاينة، src: أكبر ضلع للفيديو وقت التشغيل، out: دقة التصدير المقترحة، draw: دقة الرسم، aa: نعومة 3D، shadow: دقة الظل
  { id: 'phone0', name: 'جوال خفيف', note: 'أسرع شي، وبطارية أطول', view: 480, src: 480, out: 1080, draw: 720, aa: 1, shadow: 1024, jobs: 1 },
  { id: 'phone1', name: 'جوال قوي', note: 'معاينة أوضح وتصدير 1080', view: 600, src: 720, out: 1080, draw: 960, aa: 1.25, shadow: 1024, jobs: 2 },
  { id: 'lap0', name: 'لابتوب خفيف', note: 'للمكتب والدراسة، يشتغل بسلاسة', view: 600, src: 720, out: 1080, draw: 960, aa: 1, shadow: 2048, jobs: 2 },
  { id: 'lap1', name: 'لابتوب قوي', note: 'جودة عالية وتصدير 4K', view: 900, src: 1080, out: 2160, draw: 1280, aa: 1.5, shadow: 4096, jobs: 3 },
  { id: 'max', name: 'محطة عمل', note: 'كرت شاشة قوي: كل شي على الآخر', view: 1440, src: 2160, out: 2160, draw: 1920, aa: 2, shadow: 8192, jobs: 4 }
];
const touch = mq('(pointer:coarse)') && !mq('(any-pointer:fine)') || /Android|iPhone|iPad/i.test(navigator.userAgent), base = touch ? 0 : 2;
export function gpuName() { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), s = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return s; } catch { return ''; } }
export const isSoft = s => /swiftshader|llvmpipe|software|basic render/i.test(s);
export function guess(g = '', c = cores, m = mem, t = touch) { // تقدير أول من المواصفات قبل القياس
  if (t) return c >= 8 && (!m || m >= 6) || /Adreno.{0,8}(7[3-9]\d|8\d\d)|Apple/i.test(g) && c >= 6 ? 1 : 0; if (isSoft(g) || c < 4) return 2;
  if (/RTX.{0,6}(30[789]0|40[789]0|50[789]0)|RX.{0,6}(6[89]\d0|7[89]\d0|90[67]0)|Apple M\d+ (Max|Ultra)/i.test(g) && c >= 8) return 4; if (/RTX|GTX 1[06]|RX.{0,6}\d{4}|Apple M\d|Arc.{0,6}[AB]\d/i.test(g)) return 3; return c >= 8 ? 3 : 2;
}
let saved = {}; try { saved = JSON.parse(localStorage.getItem(K)) || {}; } catch { }
if (typeof saved !== 'object') saved = {}; if (saved.auto == null) { saved.gpu = gpuName(); saved.auto = guess(saved.gpu); } const keep = () => { try { localStorage.setItem(K, JSON.stringify(saved)); } catch { } }; keep();
export const pick = Number.isInteger(saved.set) && TIERS[saved.set] ? saved.set : null, LEVEL = pick ?? saved.auto ?? base, T = TIERS[LEVEL], info = () => ({ ...saved, cores, mem });
export const PRO = LEVEL >= 3; // اللابتوب القوي وفوق
export function choose(i) { if (i == null) delete saved.set; else saved.set = i; keep(); }
// قياس حقيقي: كم مللي ثانية ياخذ إطار 1080 بتركيب ثقيل على كرت الشاشة. نعيده إذا تغيّر الكرت
export async function bench(force) {
  const now = gpuName(); if (!force && saved.ms != null && saved.gpu === now) return saved.ms; let g; try {
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080; g = cv.getContext('webgl2', { powerPreference: 'high-performance' }); if (!g) return null;
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(a,0.,1.);}')); g.attachShader(p, sh(g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;uniform float t;out vec4 o;void main(){vec2 p=gl_FragCoord.xy*.004;vec3 c=vec3(0);for(int i=0;i<48;i++){p=abs(p)/dot(p,p)-.72+t*.001;c+=exp(-dot(p,p))*vec3(.02,.03,.04);}o=vec4(c,1.);}')); g.linkProgram(p); g.useProgram(p); const u = g.getUniformLocation(p, 't'), px = new Uint8Array(4), run = n => { const t0 = performance.now(); for (let i = 0; i < n; i++) { g.uniform1f(u, i); g.drawArrays(g.TRIANGLES, 0, 3); } g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return (performance.now() - t0) / n; };
    run(1); let ms = run(1); if (ms < 60) { await new Promise(r => setTimeout(r, 30)); ms = run(Math.min(40, Math.max(3, 60 / Math.max(.5, ms) | 0))); } saved.ms = +ms.toFixed(2); saved.gpu = now;
    const s = guess(now); saved.auto = touch ? ms < 9 && cores >= 6 ? 1 : 0 : isSoft(now) || ms > 22 ? 2 : ms < 1.6 && cores >= 8 ? 4 : Math.max(s >= 3 ? 3 : 2, ms < 9 && cores >= 4 ? 3 : 2); keep(); return saved.ms;
  } catch { return null; } finally { g?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
