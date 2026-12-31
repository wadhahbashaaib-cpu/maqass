// الشبكة أولاً، والنسخة المحفوظة عند انقطاعها. النماذج يحفظها البرنامج بنفسه
const C = 'maqass-33';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => /^maqass-\d+$/.test(k) && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// عزل المصدر يسمح للذكاء باستخدام كل أنوية الجهاز (متصفحات كروم)
const FAST = /Chrome\/\d+/.test(self.navigator.userAgent), iso = r => { if (!FAST || !r || r.status !== 200 || r.type === 'opaque') return r; const h = new Headers(r.headers); h.set('cross-origin-opener-policy', 'same-origin'); h.set('cross-origin-embedder-policy', 'credentialless'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/models\/(?!face\/)/.test(u.pathname) || e.request.headers.has('range')) return;
  if (/\/(vendor|stickers|fonts|heroes|places)\//.test(u.pathname)) { e.respondWith(caches.open(C).then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r; })).then(iso)); return; } // ملفات لا تتغير: من الجهاز فوراً
  e.respondWith(fetch(e.request).then(r => { if (r.status === 200) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k)).catch(() => {})); } return r; }).catch(async x => await caches.match(e.request, { ignoreSearch: true }) || Promise.reject(x)).then(iso));
});
