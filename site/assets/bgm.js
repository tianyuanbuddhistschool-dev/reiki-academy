/* 神聖本源 · 963Hz 背景音樂（輝哥永久鐵則）
 * - 音量 0.42，<audio>.volume（原生支援 Media Session / 熄屏續播）
 * - sessionStorage 記開關同播放位置，跨頁接續
 * - 首次互動解鎖（手機瀏覽器政策），一打開即嘗試，被擋就第一次觸碰即播
 * - Media Session 標題「神聖本源」＋ play/pause/stop handler
 * - 離線：sw.js 的 kk-audio-v1 永久快取 bgm_963.mp3
 */
(function () {
  "use strict";
  var KEY = "rk_bgm";
  var audio = null;
  var on = false;
  var unlocked = false;

  function read() {
    try {
      var o = JSON.parse(sessionStorage.getItem(KEY) || "{}");
      return { on: !!o.on, pos: Number(o.pos) || 0 };
    } catch (e) { return { on: false, pos: 0 }; }
  }
  function write() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ on: on, pos: audio ? audio.currentTime : 0 })); } catch (e) {}
  }

  function setupMediaSession() {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: "神聖本源",
        artist: "Usui Reiki 四級教學系統",
        album: "963 Hz",
        artwork: [
          { src: "/assets/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/assets/icon-512.png", sizes: "512x512", type: "image/png" }
        ]
      });
      navigator.mediaSession.setActionHandler("play", function () { play(); });
      navigator.mediaSession.setActionHandler("pause", function () { pause(); });
      navigator.mediaSession.setActionHandler("stop", function () { stop(); });
    } catch (e) {}
  }

  function play() {
    if (!audio) return;
    setupMediaSession();
    var p = audio.play();
    if (p && p.catch) {
      p.then(function () {
        on = true; unlocked = true; write(); syncUI();
        if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "playing"; } catch (e) {} }
      }).catch(function () {
        // 被瀏覽器擋：等首次觸碰
        on = true; write(); syncUI();
      });
    } else { on = true; write(); syncUI(); }
  }

  function pause() {
    if (!audio) return;
    audio.pause(); on = false; write(); syncUI();
    if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "paused"; } catch (e) {} }
  }

  function stop() {
    if (!audio) return;
    audio.pause(); audio.currentTime = 0; on = false; write(); syncUI();
  }

  function track(type) {
    try {
      var key = "reiki:v1:metrics";
      var day = new Date().toISOString().slice(0, 10);
      var m = JSON.parse(localStorage.getItem(key) || "{}");
      if (m.day !== day) m = { day: day, counts: {}, devices: {} };
      m.counts[type] = (m.counts[type] || 0) + 1;
      localStorage.setItem(key, JSON.stringify(m));
    } catch (e) {}
  }

  function toggle() {
    if (on) pause(); else play();
    track("bgm_toggle");
  }

  function syncUI() {
    var pill = document.getElementById("bgmPill");
    if (pill) {
      pill.textContent = on ? "神聖本源" : "靜音";
      pill.classList.toggle("off", !on);
    }
    var sw = document.getElementById("bgmSwitch");
    if (sw) sw.classList.toggle("on", on);
    var lb = document.getElementById("bgmLabel");
    if (lb) lb.textContent = on ? "播放中" : "已靜音";
  }

  function init() {
    var st = read();
    audio = new Audio("/assets/bgm_963.mp3");
    audio.loop = true;
    audio.volume = 0.42;
    audio.preload = "none";
    if (st.pos > 0 && st.pos < audio.duration) {
      try { audio.currentTime = st.pos; } catch (e) {}
    }
    audio.addEventListener("timeupdate", function () { if (on) write(); });
    audio.addEventListener("play", function () {
      if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "playing"; } catch (e) {} }
    });
    audio.addEventListener("pause", function () {
      if ("mediaSession" in navigator) { try { navigator.mediaSession.playbackState = "paused"; } catch (e) {} }
    });
    on = st.on;
    syncUI();

    if (on) {
      // 一打開即嘗試（桌面可能直接成功）
      var p = audio.play();
      if (p && p.catch) p.catch(function () { /* 等首次觸碰 */ });
    }

    // 首次觸碰解鎖（只綁一次，解鎖後移除）
    var unlock = function () {
      if (unlocked || !on) return;
      setupMediaSession();
      var q = audio.play();
      if (q && q.catch) q.catch(function () {});
      unlocked = true;
      document.removeEventListener("touchend", unlock);
      document.removeEventListener("click", unlock);
      document.removeEventListener("keydown", unlock);
    };
    document.addEventListener("touchend", unlock, { passive: true });
    document.addEventListener("click", unlock);
    document.addEventListener("keydown", unlock);

    // 每 5 秒保存位置（頻率唔好太高）
    setInterval(function () { if (on) write(); }, 5000);
  }

  window.BGM = { toggle: toggle, play: play, pause: pause, stop: stop, isOn: function () { return on; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
