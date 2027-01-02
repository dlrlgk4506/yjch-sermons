"use strict";
// 앱 설치와 오프라인 화면용. 화면 파일은 항상 새로 확인하고, 인터넷이 안 될 때만 저장해 둔 것을 쓴다.
// 그래서 파일을 고쳐 올려도 이 파일의 버전을 바꿀 필요가 없다.
// 드라이브 목록, 시트, 섬네일, 관리자 페이지는 건드리지 않는다.
const BOX = "yjch-app", HOME = new URL("./", self.location).href;
const FILES = new Set([HOME, ...["config.js", "sermons.js", "manifest.webmanifest", "icons/icon-192.png"].map(f => HOME + f)]);
// 브라우저에 남은 예전 파일을 쓰지 않고 서버에 확인한다. 받은 파일도 브라우저가 10분 동안 그냥 다시 쓰지 않도록 no-cache로 바꿔 넘긴다.
async function fresh(url) {
  const r = await fetch(url, { cache: "no-cache" }), headers = new Headers(r.headers);
  headers.set("Cache-Control", "no-cache");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
}

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(BOX).then(box => Promise.all([...FILES].map(async url => {
    const r = await fresh(url);
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    await box.put(url, r);
  }))));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = e.request.url.split(/[?#]/)[0].replace(/\/index\.html$/, "/");
  if (!FILES.has(url)) return;
  e.respondWith(fresh(url).then(r => {
    if (r.ok) {
      const copy = r.clone();
      e.waitUntil(caches.open(BOX).then(box => box.put(url, copy)).catch(() => {}));
    }
    return r;
  }, async err => {
    const old = await caches.match(url, { cacheName: BOX });
    if (old) return old;
    throw err;
  }));
});
