// أماكن الأنمي الجاهزة: شوارع وبيوت مرسومة بمستوى خلفيات أنمي التلفزيون. كلها رسمات، ما فيه ولا خط بالكود
export const GROUPS = { sa: 'السعودية', ye: 'اليمن', eg: 'مصر', qa: 'قطر', ae: 'الإمارات', out: 'أجنبي', home: 'أماكن داخلية', ball: 'ملاعب' };
export const PLACES = [
  { id: 'sa_hara', c: 'sa', ar: 'شارع الحارة', say: 'Saudi residential street, day', en: 'an ordinary residential street in Jeddah, Saudi Arabia, day' },
  { id: 'sa_balad_n', c: 'sa', ar: 'البلد بالليل', say: 'old Jeddah lane with wooden balconies, moonlit night', en: 'a narrow lane in old Jeddah with wooden rawashin balconies, wet stone floor, full moon, night' },
  { id: 'sa_balad_s', c: 'sa', ar: 'البلد وقت المغرب', say: 'old Jeddah lane with wooden balconies, sunset', en: 'a narrow lane in old Jeddah with wooden rawashin balconies, sunset sky' },
  { id: 'sa_roof', c: 'sa', ar: 'سطح العمارة', say: 'apartment rooftop at night over the city', en: 'an apartment building rooftop at night, water tank, city skyline and full moon' },
  { id: 'home_majlis', c: 'home', ar: 'المجلس', say: 'Arab majlis sitting room at night', en: 'a traditional Arab majlis with red floor sofas, curtains, a lantern and a tall window at night' },
  { id: 'ball_stad', c: 'ball', ar: 'الملعب', say: 'football stadium pitch at night facing the goal', en: 'a football stadium pitch at night facing the goal, floodlights on' },
  { id: 'ye_sanaa', c: 'ye', ar: 'حارة في صنعاء', say: 'old Sanaa street, sunny day', en: 'an old street in Sanaa, Yemen, tall brown brick houses with blue windows, sunny day' },
  { id: 'eg_street', c: 'eg', ar: 'شارع في القاهرة', say: 'Cairo neighborhood street, afternoon', en: 'an old Cairo neighborhood street, apartment buildings with green balconies, afternoon sun' },
  { id: 'qa_corniche', c: 'qa', ar: 'كورنيش الدوحة', say: 'Doha corniche walkway, clear day', en: 'the Doha corniche walkway by the sea, palm trees and glass towers, clear day' },
  { id: 'ae_dubai', c: 'ae', ar: 'شارع في دبي', say: 'Dubai street with towers, sunset', en: 'a wide Dubai street with palm trees and tall towers, sunset' },
  { id: 'out_jp', c: 'out', ar: 'حارة يابانية', say: 'quiet Japanese residential street, early morning', en: 'a quiet Japanese residential street with power lines, early morning' },
  { id: 'home_office', c: 'home', ar: 'المكتب', say: 'bright office room, morning', en: 'a bright office room with green walls, a desk and big windows, morning' }
];
const url = n => new URL(`../places/${n}.webp`, import.meta.url).href, got = new Map();
export const thumb = id => url(id + '-t'), place = id => PLACES.find(p => p.id === String(id).replace(/^place:/, ''));
export function picture(id) { // نفس شكل رسومات المعرض: الملف واسمه ووصفه
  const p = place(id); if (!p) return null; if (!got.has(p.id)) got.set(p.id, fetch(url(p.id)).then(r => { if (!r.ok) throw new Error('ما قدرت أفتح المكان. تأكد من الإنترنت'); return r.blob(); }).then(b => ({ id: 'place:' + p.id, b, name: p.ar, look: 'anime', en: p.en })).catch(e => { got.delete(p.id); throw e; })); return got.get(p.id);
}
