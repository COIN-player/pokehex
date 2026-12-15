// 포켓 헥스 서비스워커: 처음 열 때 게임 전체를 저장해 두고, 이후에는 오프라인에서도 실행된다.
// 코드 파일(html/js/css/data)은 '네트워크 우선'(실패하면 저장본)이라 업데이트가 바로 반영되고,
// 이미지처럼 바뀌지 않는 파일은 '저장본 우선'이다. 저장 키는 ?v= 같은 쿼리를 뺀 주소 하나만 쓴다(버전이 섞이지 않게).
importScripts('sw-assets.js');
const CACHE = self.CACHE_VERSION;
const keyOf = u => { const x = new URL(u, location.href); return x.origin + x.pathname; };
const isCode = (req, url) => req.mode === 'navigate' || /\.(html|js|css|json|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');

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

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = keyOf(req.url);
    const fromNet = () => fetch(req, { cache: 'no-cache' }).then(r => { if (r && r.ok) c.put(key, r.clone()); return r; });
    if (isCode(req, url)) {
      const net = fromNet().catch(() => null);
      const first = await Promise.race([net, new Promise(r => setTimeout(() => r('timeout'), 4000))]);   // 느린 망이면 저장본을 먼저 보여 준다
      if (first && first !== 'timeout') return first;
      const hit = await c.match(key) || (req.mode === 'navigate' ? await c.match(keyOf('index.html')) : null);
      if (hit) { e.waitUntil(net); return hit; }
      const r = await net; if (r) return r;
      return new Response('오프라인입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const hit = await c.match(key);
    if (hit) return hit;
    try { return await fromNet(); } catch (_) { return new Response('', { status: 504 }); }
  })());
});
