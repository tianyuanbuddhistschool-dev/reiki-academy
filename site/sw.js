/* Reiki Academy Service Worker — 四語版（2026-12-06）
 * CACHE 版本紀律（永久）：
 *   kk-core-vN  — 改 HTML/CSS/JS/content/i18n 時 bump N（內容更新）
 *   kk-audio-v1 — 永久固定，包含 bgm_963.mp3，activate 時唔好刪、唔好 bump
 *   kk-voice-vN — 朗讀 mp3，lazy cache-on-demand，唔預載（避免爆配額）
 */
var CORE = "kk-core-v8";
var AUDIO = "kk-audio-v1";
var VOICE = "kk-voice-v1";

var CORE_ASSETS = [
  "/", "/index.html",
  "/assets/app.css", "/assets/app.js", "/assets/bgm.js", "/assets/content.js",
  "/assets/i18n.js", "/assets/i18n-yue.js", "/assets/i18n-zh-CN.js",
  "/assets/i18n-en.js", "/assets/i18n-vi.js",
  "/assets/favicon.ico", "/assets/icon-32.png", "/assets/icon-96.png",
  "/assets/icon-144.png", "/assets/icon-192.png", "/assets/icon-256.png",
  "/assets/icon-384.png", "/assets/icon-512.png",
  "/assets/apple-touch-icon-180.png", "/assets/icon-maskable-512.png",
  "/assets/logo-mark-192.png", "/assets/hero-logo-320.png",
  "/manifest.webmanifest"
];
var AUDIO_ASSETS = ["/assets/bgm_963.mp3"];

function isBgm(p) { return /\/assets\/bgm_963\.mp3$/i.test(p); }
/* 換版即時生效：HTML/CSS/JS 走 network-first，斷網先食 cache。
   避免每次部署都要用戶手動刷新兩次。 */
function isFresh(p) {
  return p === "/" || p === "/index.html" || p === "/sw.js" ||
    p === "/manifest.webmanifest" || p === "/assets/app.css" ||
    /^\/assets\/(app|content|bgm|i18n)(-[A-Za-z-]+)?\.js$/.test(p);
}
function isVoice(p) { return /^\/audio\/(yue|zh-CN|en|vi)\/[a-z0-9]+-m\d{2}\.mp3$/i.test(p); }
function validHead(buf) {
  var b = new Uint8Array(buf);
  if (b.length < 2) return false;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // ID3
  return b[0] === 0xFF && (b[1] & 0xE0) === 0xE0; // MPEG frame sync
}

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
        // 只清舊 core / 舊 voice；kk-audio-v1 永久保留
        if (k.indexOf("kk-core-") === 0 && k !== CORE) return caches.delete(k);
        if (k.indexOf("kk-voice-") === 0 && k !== VOICE) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var p = url.pathname;

  if (isVoice(p)) { e.respondWith(voiceFirst(req)); return; }
  if (isBgm(p)) { e.respondWith(bgmFirst(req)); return; }
  if (isFresh(p)) { e.respondWith(networkFirst(req)); return; }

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

function networkFirst(req) {
  return fetch(req).then(function (res) {
    if (res && res.status === 200 && res.type === "basic") {
      var copy = res.clone();
      caches.open(CORE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () { return caches.match(req); });
}

/* BGM：原有 cache-first + 假 200 HTML 防護，邏輯原封不動 */
function bgmFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) {
      var ct = hit.headers.get("content-type") || "";
      if (ct.indexOf("text/html") >= 0) {
        caches.open(AUDIO).then(function (c) { return c.delete(req); });
        return fetchAudio(req);
      }
      return hit;
    }
    return fetchAudio(req);
  });
}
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

/* 朗讀語音：lazy cache-on-demand + magic byte 雙重驗證 */
function voiceFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) {
      var ct = hit.headers.get("content-type") || "";
      if (ct.indexOf("text/html") >= 0) {
        caches.open(VOICE).then(function (c) { c.delete(req); });
        return fetchVoice(req);
      }
      return hit;
    }
    return fetchVoice(req);
  });
}
function fetchVoice(req) {
  return fetch(req).then(function (res) {
    if (!res || res.status !== 200) return res;
    var ct = res.headers.get("content-type") || "";
    if (ct.indexOf("text/html") >= 0) return res;
    var bufRes = res.clone();
    bufRes.arrayBuffer().then(function (buf) {
      if (validHead(buf)) {
        var copy = res.clone();
        caches.open(VOICE).then(function (c) { c.put(req, copy); });
      }
    }).catch(function () {});
    return res;
  });
}

self.addEventListener("message", function (e) {
  var d = e.data || {};
  if (d.type === "CLEAR_VOICE") {
    e.waitUntil(caches.delete(VOICE));
  }
});
