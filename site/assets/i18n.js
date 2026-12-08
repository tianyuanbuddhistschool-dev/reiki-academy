/* Usui Reiki 四級教學 · 四語切換 + 朗讀增強層（2026-12-06）
 * 只新增，唔郁 v1 核心 content.js / app.js / bgm.js。
 * - 四語：zh-Hant(繁中基底) / yue / zh-CN / en / vi
 * - 朗讀：MP3 優先（/audio/<lang>/<moduleId>.mp3），失敗先 Web Speech 後備
 * - 音源互斥：朗讀時暫停 963Hz BGM，完結後自動回復；Web Speech 同時 cancel
 * - 放大鏡按鈕注入 reader 與章節列表，唔改核心 HTML
 */
(function () {
  "use strict";

  var LANG_KEY = "reiki_academy_lang";
  var LANGS = {
    "zh-Hant": { html: "zh-Hant", audio: "yue", speech: "zh-HK", label: "繁體中文（粵語讀誦）" },
    "yue":     { html: "zh-Hant", audio: "yue", speech: "zh-HK", label: "粵語" },
    "zh-CN":   { html: "zh-CN",   audio: "zh-CN", speech: "zh-CN", label: "普通話" },
    "en":      { html: "en",      audio: "en",    speech: "en-US", label: "English" },
    "vi":      { html: "vi",      audio: "vi",    speech: "vi-VN", label: "Tiếng Việt" }
  };
  var DATA = {
    "yue":   window.REIKI_I18N_YUE,
    "zh-CN": window.REIKI_I18N_ZHCN,
    "en":    window.REIKI_I18N_EN,
    "vi":    window.REIKI_I18N_VI
  };
  var ZH = DATA.yue; // 基底 UI 字典（繁中／粵語）
  var BASE = null;
  var lang = "zh-Hant";

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function readLang() {
    try { var v = localStorage.getItem(LANG_KEY); return LANGS[v] ? v : "zh-Hant"; }
    catch (e) { return "zh-Hant"; }
  }
  function writeLang(v) { try { localStorage.setItem(LANG_KEY, v); } catch (e) {} }
  function dict() { return (lang !== "zh-Hant" && DATA[lang]) ? DATA[lang] : ZH; }
  function t(key) {
    var d = dict();
    return (d && d.ui && d.ui[key] != null) ? d.ui[key] : (ZH.ui[key] || key);
  }
  function snapshot() {
    if (!BASE && window.REIKI_CONTENT) BASE = clone(window.REIKI_CONTENT);
  }
  function applyContent() {
    snapshot();
    if (!BASE || !window.REIKI_CONTENT) return;
    var c = window.REIKI_CONTENT;
    BASE.levels.forEach(function (bl, li) {
      var lv = c.levels[li];
      if (!lv) return;
      var ld = (dict().levels || {})[bl.id] || {};
      lv.name = ld.name || bl.name;
      lv.subtitle = ld.subtitle || bl.subtitle;
      (bl.modules || []).forEach(function (bm, mi) {
        var m = lv.modules && lv.modules[mi];
        if (!m) return;
        var md = (dict().modules || {})[bm.id] || {};
        m.title = md.title || bm.title;
        m.summary = md.summary || bm.summary;
        m.points = md.points || bm.points;
        m.tags = md.tags || bm.tags;
      });
    });
  }

  /* ---------- 靜態 UI 翻譯 ---------- */
  var UI_MAP = [
    [".gate .lv-no", "gateEyebrow"], ["#gate h2", "gateTitle"],
    ["#gate p:nth-of-type(1)", "gateP1"], ["#gate p:nth-of-type(2)", "gateP2"],
    ["#gate p:nth-of-type(3)", "gateP3"], ["#gateAccept", "gateAccept"],
    ["#heroTitle", "brandName"], ["#heroSub", "brandSub"],
    [".brand-text b", "brandName"], [".brand-text small", "brandSub"],
    ["#themeBtn", "themeBtn"], ["#page-home h2", "homeTitle"],
    ["#page-home .lede", "homeLede"], ["#page-home .card h3", "tipTitle"],
    ["#page-home .card p", "tipText"], ["#levelBack", "back"],
    ["#page-reader .back-btn", "back"], ["#page-search h1", "searchTitle"],
    ["#page-search .lede", "searchLede"], ["#searchInput", "searchPlaceholder", "placeholder"],
    ["#page-bookmarks h1", "bookmarkTitle"], ["#page-bookmarks .lede", "bookmarkLede"],
    ["#page-settings h1", "settingsTitle"], ["#page-settings .lede", "settingsLede"],
    ["#backupTitle", "backupTitle"], ["#exportBtn", "exportBtn"],
    ["#importBtn", "importBtn"], ["#resetBtn", "resetBtn"],
    ["#statTitle", "statTitle"], ["#sourceTitle", "sourceTitle"]
  ];
  var PHRASE_SOURCE = "（重構導讀，非原文轉載）";
  var PHRASE = [
    ["全部進度 ", "totalPrefix"], ["已讀 ", "readPrefix"], [" 章", " chaptersSuffix"]
  ];
  var SOURCE_TEXT = {
    "zh-Hant": ["來源 ", "（重構導讀，非原文轉載）"],
    "yue": ["來源 ", "（重構導讀，非原文轉載）"],
    "zh-CN": ["来源 ", "（重构导读，非原文转载）"],
    "en": ["Source ", " (Structured guide, not a reproduction)"],
    "vi": ["Nguồn ", " (Hướng dẫn cấu trúc, không sao chép nguyên văn)"]
  };
  function applyUI() {
    document.documentElement.setAttribute("lang", (LANGS[lang] || LANGS["zh-Hant"]).html);
    UI_MAP.forEach(function (x) {
      var el = $(x[0]); if (!el) return;
      var v = t(x[1]);
      if (x[2] === "placeholder") el.setAttribute("placeholder", v);
      else el.textContent = v;
    });
    $$(".offline-chip").forEach(function (e) { e.textContent = t("offline"); });
    $$(".tab").forEach(function (b) {
      var key = "tab" + (b.dataset.page || "").charAt(0).toUpperCase() + (b.dataset.page || "").slice(1);
      var v = t(key);
      b.innerHTML = '<span class="ti">' + v.charAt(0) + '</span>' + v;
    });
    var bp = $("#bgmPill");
    if (bp) {
      var off = bp.classList.contains("off");
      bp.textContent = lang === "en" ? (off ? "Muted" : "963Hz Source") :
        lang === "vi" ? (off ? "Tắt tiếng" : "963Hz") :
        lang === "zh-CN" ? (off ? "已静音" : "神聖本源") :
        (off ? "靜音" : "神聖本源");
    }
    // reader 兩張 card 的 h3 無 id，須按次序翻
    var heads = $$("#page-reader .card h3");
    if (heads[0]) heads[0].textContent = t("readerGuide");
    if (heads[1]) heads[1].textContent = t("readerPoints");
    var pv = $("#prevBtn"), nx = $("#nextBtn"), bm = $("#readerMark");
    if (pv) pv.textContent = "← " + t("prev");
    if (nx) nx.textContent = t("next") + " →";
    if (bm) bm.textContent = "☆ " + t("bookmark");
    var sel = $("#langSel");
    if (sel) { sel.value = lang; sel.setAttribute("aria-label", t("langLabel")); }
    var ll = $("#langLabel"); if (ll) ll.textContent = t("langLabel");
    if ($("#speakBtn")) setButton(speaking);
    var st2 = $("#stopBtn"); if (st2) st2.textContent = "■ " + t("stop");
  }
  function rewriteSource() {
    var el = $("#reader-source");
    if (!el) return;
    var m = null;
    if (window.REIKI_CONTENT) {
      window.REIKI_CONTENT.levels.some(function (lv) {
        return (lv.modules || []).some(function (x) { if (x.id === window.__rkReadingId) { m = x; return true; } return false; });
      });
    }
    if (!m) return;
    var pair = SOURCE_TEXT[lang] || SOURCE_TEXT["zh-Hant"];
    el.textContent = pair[0] + (m.source || "—") + " · " + (m.pages || "—") + pair[1];
  }
  function applyPhrases(root) {
    if (!root || lang === "zh-Hant") return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var s = node.nodeValue || "";
      PHRASE.forEach(function (p) {
        if (s.indexOf(p[0]) >= 0) {
        var rep = p[1].charAt(0) === " " ? (" " + t(p[1].slice(1))) : (t(p[1]) + " ");
        s = s.split(p[0]).join(rep);
      }
      });
      if (s !== node.nodeValue) node.nodeValue = s;
    });
  }

  /* ---------- 朗讀（MP3 + Web Speech 後備） ---------- */
  var audio = null, currentMid = null, wasBgmOn = false, speaking = false, paused = false, fallback = false;
  var BGM_PREF_KEY = "reiki_bgm_pref";
  function bgmPref() {
    try { return localStorage.getItem(BGM_PREF_KEY) === "1"; }
    catch (e) { return false; }
  }
  function setBgmPref(v) { try { localStorage.setItem(BGM_PREF_KEY, v ? "1" : "0"); } catch (e) {} }

  function speakText(mid) {
    var m = null;
    if (window.REIKI_CONTENT) {
      window.REIKI_CONTENT.levels.some(function (lv) {
        return (lv.modules || []).some(function (x) { if (x.id === mid) { m = x; return true; } return false; });
      });
    }
    if (!m) return "";
    return [m.title, m.summary || "", (m.points || []).join(" ")].join(". ");
  }
  function pickVoice(prefix) {
    if (!("speechSynthesis" in window)) return null;
    var vs = speechSynthesis.getVoices() || [];
    var pref = ["WanLung", "Yunxi", "Guy", "NamMinh"];
    var hit = vs.filter(function (v) { return v.lang && v.lang.replace("_", "-").indexOf(prefix) === 0; });
    for (var i = 0; i < pref.length; i++) {
      var v2 = hit.filter(function (v) { return (v.name || "").indexOf(pref[i]) >= 0; })[0];
      if (v2) return v2;
    }
    return hit[0] || null;
  }
  function webSpeak(mid) {
    if (!("speechSynthesis" in window)) { restoreBgm(); setButton(false); return; }
    speechSynthesis.cancel();
    fallback = true;
    var u = new SpeechSynthesisUtterance(speakText(mid));
    u.lang = LANGS[lang].speech;
    var v = pickVoice(LANGS[lang].speech);
    if (v) u.voice = v;
    u.rate = 1; u.pitch = 1; u.volume = 1;
    u.onend = u.onerror = function () { restoreBgm(); setButton(false); };
    try { speechSynthesis.speak(u); } catch (e) { restoreBgm(); setButton(false); }
  }
  function mediaMeta(mid) {
    if (!("mediaSession" in navigator)) return;
    try {
      var m = { title: (window.REIKI_I18N_YUE.modules[mid] || {}).title || mid, artist: "Usui Reiki", album: t("speak") };
      navigator.mediaSession.metadata = new MediaMetadata({
        title: m.title, artist: m.artist, album: m.album,
        artwork: [{ src: "/assets/icon-192.png", sizes: "192x192", type: "image/png" }]
      });
      navigator.mediaSession.setActionHandler("play", function () { resumeSpeech(); });
      navigator.mediaSession.setActionHandler("pause", function () { pauseSpeech(); });
      navigator.mediaSession.setActionHandler("stop", function () { stopSpeech(true); });
      navigator.mediaSession.playbackState = "playing";
    } catch (e) {}
  }
  function setButton(on) {
    speaking = on;
    $$("#speakBtn,.speak-mini").forEach(function (b) {
      var active = !!(on && b.dataset.mid === currentMid);
      if (b.id === "speakBtn") {
        b.textContent = !on ? ("▶ " + t("fullRead")) :
          paused ? ("▶ " + t("resume")) : ("⏸ " + t("pause"));
      } else {
        b.textContent = active ? ("■ " + t("stop")) : "▶";
      }
      b.classList.toggle("speaking", active);
    });
    var st = $("#stopBtn");
    if (st) {
      st.textContent = "■ " + t("stop");
      st.style.display = on ? "" : "none";
    }
  }
  function restoreBgm() {
    // 🔴 唔好用 BGM.isOn() 判斷用戶偏好：duck 時 pause() 已將 on 設 false。
    // 偏好只由用戶自己撳 BGM 掣寫入 localStorage；朗讀 duck 唔改偏好。
    if (bgmPref() && window.BGM && !window.BGM.isOn()) { try { window.BGM.play(); } catch (e) {} }
    wasBgmOn = false;
  }
  function captureBgmPref() {
    // 用戶曾經主動開過 BGM → 偏好為 true；未開過就唔自動開。
    if (window.BGM && window.BGM.isOn()) setBgmPref(true);
  }
  function stopSpeech(restore) {
    if (audio) { try { audio.pause(); } catch (e) {} audio.removeAttribute("src"); }
    if ("speechSynthesis" in window) { try { speechSynthesis.cancel(); } catch (e) {} }
    currentMid = null; fallback = false; paused = false;
    setButton(false);
    if (restore !== false) restoreBgm();
  }
  function pauseSpeech() {
    if (!speaking || paused) return;
    if (fallback) {
      if ("speechSynthesis" in window) { try { speechSynthesis.pause(); } catch (e) {} }
    } else if (audio && !audio.paused) {
      try { audio.pause(); } catch (e) {}
    }
    paused = true; setButton(true);
  }
  function resumeSpeech() {
    if (!speaking || !paused) return;
    if (fallback) {
      if ("speechSynthesis" in window) { try { speechSynthesis.resume(); } catch (e) {} }
    } else if (audio) {
      var p2 = audio.play();
      if (p2 && p2.catch) p2.catch(function () {});
    }
    paused = false; setButton(true);
  }
  function toggleSpeech() {
    if (!speaking) {
      var sb = $("#speakBtn");
      startSpeech((sb && sb.dataset.mid) || window.__rkReadingId || "");
      return;
    }
    if (paused) resumeSpeech(); else pauseSpeech();
  }
  function startSpeech(mid) {
    if (!mid) return;
    if (currentMid === mid && speaking) { stopSpeech(true); return; }
    stopSpeech(false);
    currentMid = mid; paused = false;
    captureBgmPref();
    wasBgmOn = bgmPref();
    if (window.BGM && window.BGM.isOn()) window.BGM.pause();
    setButton(true);
    if (!audio) {
      audio = new Audio();
      audio.preload = "none";
      audio.addEventListener("ended", function () { if (!fallback) { paused = false; restoreBgm(); setButton(false); currentMid = null; } });
      audio.addEventListener("error", function () { if (currentMid) webSpeak(currentMid); });
    }
    var al = LANGS[lang].audio;
    audio.src = "/audio/" + al + "/" + mid + ".mp3";
    audio.volume = 1;
    mediaMeta(mid);
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (currentMid === mid) webSpeak(mid); });
    if ("speechSynthesis" in window) { try { speechSynthesis.cancel(); } catch (e) {} }
  }

  /* ---------- 注入 UI ---------- */
  function injectUI() {
    var bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;gap:6px;margin-left:auto";
    var lb = document.createElement("span");
    lb.id = "langLabel";
    lb.textContent = t("langLabel");
    lb.style.cssText = "font-size:11px;color:var(--muted)";
    var sel = document.createElement("select");
    sel.id = "langSel";
    sel.setAttribute("aria-label", t("langLabel"));
    sel.style.cssText = "background:transparent;color:var(--gold2);border:1px solid var(--gold);border-radius:8px;padding:4px 6px;font-size:12px;min-height:32px";
    Object.keys(LANGS).forEach(function (k) {
      var o = document.createElement("option");
      o.value = k; o.textContent = LANGS[k].label; sel.appendChild(o);
    });
    sel.value = lang;
    sel.addEventListener("change", function () { setLang(sel.value); });
    bar.appendChild(lb); bar.appendChild(sel);
    var h = $(".topbar");
    if (h && !$("#langSel")) h.appendChild(bar);

    var rh = $("#page-reader .reader-head");
    if (rh && !$("#speakBtn")) {
      var sb = document.createElement("button");
      sb.id = "speakBtn"; sb.dataset.mid = "";
      sb.style.cssText = "margin-left:auto;background:transparent;color:var(--gold2);border:1px solid var(--gold);border-radius:8px;padding:6px 10px;font-size:12px;min-height:36px";
      sb.textContent = "▶ " + t("fullRead");
      rh.appendChild(sb);
      var stb = document.createElement("button");
      stb.id = "stopBtn";
      stb.textContent = "■ " + t("stop");
      stb.style.cssText = "margin-left:6px;background:transparent;color:var(--gold2);border:1px solid var(--gold);border-radius:8px;padding:6px 10px;font-size:12px;min-height:36px;display:none";
      rh.appendChild(stb);
    }
    decorateList();
  }
  function decorateList() {
    $$(".bookmark-btn").forEach(function (b) { b.setAttribute("aria-label", t("bookmark")); });
    $$("#level-list .mod-item").forEach(function (item) {
      if (item.querySelector(".speak-mini")) return;
      var b = document.createElement("button");
      b.className = "speak-mini";
      b.dataset.mid = item.dataset.id || "";
      b.textContent = "▶";
      b.setAttribute("aria-label", t("speak"));
      b.style.cssText = "background:transparent;color:var(--gold2);border:1px solid var(--gold);border-radius:7px;padding:4px 8px;font-size:11px;min-height:32px";
      item.appendChild(b);
    });
  }
  function refreshSpeakBtn() {
    var sb = $("#speakBtn");
    if (sb) sb.dataset.mid = (window.RK && window.RK.state && window.RK.state()) ? (window.__rkReadingId || "") : "";
  }

  /* ---------- 切換語言 ---------- */
  function setLang(v) {
    if (!LANGS[v]) return;
    lang = v; writeLang(v);
    applyContent(); applyUI(); injectUI();
    if (window.RK && window.RK.go) {
      var active = $(".page.active");
      var p = active ? active.id.replace("page-", "") : "home";
      window.RK.go(p === "reader" ? "home" : p);
    }
    stopSpeech(false);
    try { localStorage.setItem("reiki:i18n:event", JSON.stringify({ lang: v, t: Date.now() })); } catch (e) {}
  }

  /* ---------- 啟動 ---------- */
  function boot() {
    lang = readLang();
    applyContent(); applyUI(); injectUI();
    var mo = new MutationObserver(function () { decorateList(); applyPhrases(document.body); });
    mo.observe(document.body, { childList: true, subtree: true });
    // bgm.js syncUI 會覆寫 pill 文字，攔截重新翻譯
    var pill = $("#bgmPill");
    if (pill) {
      new MutationObserver(function () {
        var v = pill.classList.contains("off") ?
          (lang === "en" ? "Muted" : lang === "vi" ? "Tắt tiếng" : lang === "zh-CN" ? "已静音" : "靜音") :
          (lang === "en" ? "963Hz Source" : lang === "vi" ? "963Hz" : lang === "zh-CN" ? "神聖本源" : "神聖本源");
        if (pill.textContent !== v) pill.textContent = v;
      }).observe(pill, { childList: true, characterData: true, subtree: true });
    }

    document.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("#homeMark")) {
        e.preventDefault();
        var t = document.querySelector('.tab[data-page="home"]');
        if (t) t.click();
        return;
      }
      var b = e.target.closest && e.target.closest(".speak-mini");
      if (b) { e.stopPropagation(); startSpeech(b.dataset.mid); return; }
      if (e.target.closest && e.target.closest("#speakBtn")) {
        toggleSpeech();
        return;
      }
      if (e.target.closest && e.target.closest("#stopBtn")) {
        stopSpeech(true);
        return;
      }
      if (e.target.closest && e.target.closest("#bgmPill,#bgmSwitch")) {
        setBgmPref(!(window.BGM && window.BGM.isOn()));
        if (speaking) stopSpeech(false);
      }
    }, true);

    // 追蹤目前閱讀章節：app.js 係 IIFE，boot 時 RK 未必已 ready。
    // 用 click capture 由章節卡片 / hit 拎 data-id，最穩陣。
    document.addEventListener("click", function (e) {
      var item = e.target.closest && e.target.closest(".mod-item,.hit");
      if (!item || !item.dataset.id) return;
      window.__rkReadingId = item.dataset.id;
      var sb = $("#speakBtn");
      if (sb) { sb.dataset.mid = item.dataset.id; sb.textContent = "▶ " + t("fullRead"); }
      // app.js openModule 係同步執行，事件冒泡完就即刻改來源列
      setTimeout(function () { rewriteSource(); }, 0);
    }, true);

    // RK ready 之後補一次 wrapper（用戶直接 call RK.openModule 時都追到）
    var hookRK = function () {
      if (window.RK && window.RK.openModule && !window.RK.__i18nHooked) {
        var orig = window.RK.openModule;
        window.RK.openModule = function (id) {
          window.__rkReadingId = id;
          var sb = $("#speakBtn");
          if (sb) { sb.dataset.mid = id; sb.textContent = "▶ " + t("fullRead"); }
          var r = orig.apply(this, arguments);
          rewriteSource();
          return r;
        };
        window.RK.__i18nHooked = true;
      }
    };
    hookRK();
    setTimeout(hookRK, 0);
    setTimeout(hookRK, 250);
    applyPhrases(document.body);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.RK_I18N = { setLang: setLang, current: function () { return lang; }, t: t };
})();
