// 오프라인에서도 앱 화면이 열리도록 앱 파일을 저장해 둡니다.
// 항상 서버에 최신 버전이 있는지 먼저 확인하고(네트워크 우선), 인터넷이 없을 때만 저장본을 씁니다.
const C = 'travel-v12';
const FILES = ['./', 'index.html', 'app.js?v=12', 'sample.js?v=12', 'config.js?v=12', 'style.css?v=12', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'vendor/leaflet.js', 'vendor/leaflet.css'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // cache: 'no-cache' → 브라우저에 남은 예전 파일 대신 서버에 바뀐 게 있는지 매번 확인
  const net = e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request.url, { cache: 'no-cache' });
  e.respondWith(net.then((r) => { if (r.ok) { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match(e.request, { ignoreSearch: true })).then((r) => r || caches.match('index.html'))));
});
