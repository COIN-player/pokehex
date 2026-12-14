// 포켓 헥스 서비스워커: 처음 열 때 게임 전체를 저장해 두고, 이후에는 오프라인에서도 실행된다.
importScripts('sw-assets.js');
const CACHE = self.CACHE_VERSION;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 일부 파일이 없어도 전체 설치가 실패하지 않도록 하나씩 저장
    await Promise.all(self.ASSETS.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pkhex-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// 캐시 우선 + 백그라운드 갱신 (?v= 같은 쿼리는 무시)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html', { ignoreSearch: true }) : null);
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('오프라인입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});