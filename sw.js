// 앱 설치 조건을 맞추고, 화면 파일을 기기에 보관해 다시 들어올 때 빨리 열리게 합니다.
// 보관하는 것: 주소에 ?v=가 붙은 화면 파일과 그림, 화면 틀(HTML). 회원 정보, 글, 서버 응답은 여기에 보관하지 않습니다.
const BOX = 'moim-files', WAIT = 500, DAY = 864e5;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { await self.registration.navigationPreload?.enable().catch(() => {}); await self.clients.claim(); })()));

const open = () => caches.open(BOX).catch(() => null);
const good = (res) => res.ok && res.type === 'basic' && !res.redirected;
// 같은 파일의 예전 판은 새 판을 받은 뒤에 지웁니다.
async function keep(key, res) {
  if (!good(res)) return;
  try {
    const box = await open(), path = new URL(key).pathname;
    await box.put(key, res);
    for (const k of await box.keys()) if (k.url !== key && new URL(k.url).pathname === path) await box.delete(k);
  } catch { /* 저장 공간이 부족하면 건너뜁니다 */ }
}
// 이어서 열 화면의 파일을 미리 받아 둡니다. 이미 있는 것은 받지 않습니다. 회원 화면(member.js)이 한가할 때 부릅니다.
self.addEventListener('message', (e) => {
  const list = Array.isArray(e.data?.warm) ? e.data.warm.slice(0, 20) : [];
  e.waitUntil((async () => {
    const box = await open();
    for (const u of list) try {
      const url = new URL(u);
      if (!box || url.origin !== location.origin || await box.match(url.href)) continue;
      await keep(url.href, await fetch(url.href));
    } catch { /* 다음에 다시 받습니다 */ }
  })());
});
// 받으면서 보관합니다. 화면에는 보관이 끝나기를 기다리지 않고 바로 건넵니다.
function take(e, key) {
  const fresh = Promise.resolve(e.preloadResponse).then((res) => res || fetch(e.request));
  e.waitUntil(fresh.then((res) => keep(key, res.clone())).catch(() => {}));
  return fresh.then((res) => res.clone());
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || e.request.cache === 'reload' || e.request.cache === 'no-cache') return;
  if (e.request.mode === 'navigate') {
    // 화면 틀: 새것을 먼저 받고, 연결이 늦거나 끊기면 보관한 것을 보여 줍니다.
    const key = url.origin + url.pathname.replace(/\/$/, '/index.html'), fresh = take(e, key);
    e.respondWith((async () => {
      const saved = await (await open())?.match(key);
      return saved ? Promise.race([fresh.catch(() => saved.clone()), new Promise((done) => setTimeout(() => done(saved), WAIT))]) : fresh;
    })());
  } else if (url.searchParams.has('v') && /\.(js|css|webp|png|svg)$/.test(url.pathname)) {
    // ?v=가 붙은 파일: 보관한 것을 바로 쓰고, 하루가 지났으면 뒤에서 새로 받아 둡니다. 고치면 ?v= 값이 바뀌므로 새 판이 바로 나옵니다.
    e.respondWith((async () => {
      const saved = await (await open())?.match(url.href);
      if (!saved) { const res = await fetch(e.request); e.waitUntil(keep(url.href, res.clone())); return res; }
      if (!(Date.now() - Date.parse(saved.headers.get('date')) < DAY)) e.waitUntil(fetch(url.href, { cache: 'no-cache' }).then((res) => keep(url.href, res)).catch(() => {}));
      return saved;
    })());
  }
});
