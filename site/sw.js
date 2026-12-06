/* Reiki Academy Service Worker
 * CACHE 版本紀律（永久）：
 *   kk-core-vN  — 改 HTML/CSS/JS/content 時 bump N（內容更新）
 *   kk-audio-v1 — 永久固定，包含 bgm_963.mp3，activate 時唔好刪
 */
var CORE = "kk-core-v1";
var AUDIO = "kk-audio-v1";
var CORE_ASSETS = [
  "/", "/index.html",
  "/assets/app.css", "/assets/app.js", "/assets/bgm.js", "/assets/content.js",
  "/assets/icon-192.png", "/assets/icon-512.png", "/assets/icon-maskable-512.png",
  "/manifest.webmanifest"
];
var AUDIO_ASSETS = ["/assets/bgm_963.mp3"];

self.addEventListener("install", function (e) {
  e.waitUntil(Promise.all([
    caches.open(CORE).then(function (c) { return c.addAll(CORE_ASSETS).catch(function () {}); }),
    caches.open(AUDIO).then(function (c) { return c.addAll(AUDIO_ASSETS).catch(function () {}); })
  ]).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        // 只清舊 core，永久保留 audio cache
        if (k.indexOf("kk-core-") === 0 && k !== CORE) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isAudio(url) {
  return /bgm_963\.mp3|\.(mp3|m4a|ogg|wav)(\?|$)/i.test(url);
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 音檔：cache-first，但要擋 SPA 假 200 HTML 污染
  if (isAudio(url.pathname)) {
    e.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) {
          var ct = hit.headers.get("content-type") || "";
          if (ct.indexOf("text/html") >= 0) {
            // 假檔：清走再重新抓
            caches.open(AUDIO).then(function (c) { return c.delete(req); });
            return fetchAudio(req);
          }
          return hit;
        }
        return fetchAudio(req);
      })
    );
    return;
  }

  // 其餘：stale-while-revalidate
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CORE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});

function fetchAudio(req) {
  return fetch(req).then(function (res) {
    if (res && res.status === 200) {
      var ct = res.headers.get("content-type") || "";
      if (ct.indexOf("text/html") < 0) {
        var copy = res.clone();
        caches.open(AUDIO).then(function (c) { c.put(req, copy); });
        return res;
      }
    }
    return res;
  });
}
