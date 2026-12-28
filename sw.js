// الشبكة أولاً، والنسخة المحفوظة عند انقطاعها. النماذج يحفظها البرنامج بنفسه
const C = 'maqass-4';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/models/') || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.status === 200) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k)).catch(() => {})); } return r; }).catch(async x => await caches.match(e.request, { ignoreSearch: true }) || Promise.reject(x)));
});
