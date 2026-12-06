/* Usui Reiki 四級教學系統 — 主程式（零後端、localStorage） */
(function () {
  "use strict";

  var KEY = "reiki_academy_v1";
  var DEFAULT = {
    theme: "dark",
    read: {},          // moduleId -> true
    bookmarks: {},     // moduleId -> true
    disclaimer_ack: false,
    bgmOn: false,
    bgmPos: 0,
    events: [],        // WERS 本地事件計數
    lastLevel: "l1"
  };
  var S = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT));
      var o = JSON.parse(raw);
      Object.keys(DEFAULT).forEach(function (k) { if (o[k] === undefined) o[k] = JSON.parse(JSON.stringify(DEFAULT[k])); });
      return o;
    } catch (e) { return JSON.parse(JSON.stringify(DEFAULT)); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast("儲存空間不足，進度未能儲存"); }
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* WERS 會話追蹤：read_session_end 須 duration>=60 && scroll_nodes>=1 */
  var readSession = null;
  function sessionStart() {
    if (readSession) return;
    readSession = { t0: Date.now(), scrollNodes: 0 };
    event("read_session_start");
  }
  function sessionTick() {
    if (!readSession) return;
    readSession.scrollNodes++;
  }
  function sessionEnd() {
    if (!readSession) return;
    var dur = Math.round((Date.now() - readSession.t0) / 1000);
    var nodes = readSession.scrollNodes;
    if (dur >= 60 && nodes >= 1) event("read_session_end", "wers|dur=" + dur + "|nodes=" + nodes);
    else event("read_session_end", "short|dur=" + dur + "|nodes=" + nodes);
    readSession = null;
  }
  window.addEventListener("pagehide", sessionEnd);
  document.addEventListener("visibilitychange", function () { if (document.hidden) sessionEnd(); else sessionStart(); });

  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function event(type, extra) {
    try {
      S.events.push({ t: Date.now(), type: type, extra: extra || "" });
      if (S.events.length > 3000) S.events = S.events.slice(-2000);
      aggregate(type);
      save();
    } catch (e) {}
  }

  /* 日彙總：只存聚合，原始事件留 events 陣列；clientId 只做匿名去重，唔當權限 */
  function aggregate(type) {
    try {
      var day = new Date().toISOString().slice(0, 10);
      var raw = localStorage.getItem("reiki:v1:metrics");
      var m = raw ? JSON.parse(raw) : { day: day, counts: {}, devices: {} };
      if (m.day !== day) { m = { day: day, counts: {}, devices: {} }; } // 只保留當日聚合，唔係刪除用戶資料
      m.counts[type] = (m.counts[type] || 0) + 1;
      var cid = S.deviceId;
      if (!cid) { cid = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); S.deviceId = cid; }
      m.devices[cid] = true;
      localStorage.setItem("reiki:v1:metrics", JSON.stringify(m));
    } catch (e) {}
  }

  /* ---------- 資料 ---------- */
  function content() { return window.REIKI_CONTENT || { levels: [] }; }
  function levels() { return content().levels || []; }
  function findLevel(id) { return levels().filter(function (l) { return l.id === id; })[0] || null; }
  function findModule(mid) {
    var out = null;
    levels().some(function (l) {
      return (l.modules || []).some(function (m) { if (m.id === mid) { out = m; return true; } return false; });
    });
    return out;
  }
  function levelProgress(lv) {
    var mods = lv.modules || [];
    var read = mods.filter(function (m) { return S.read[m.id]; }).length;
    return { read: read, total: mods.length, pct: mods.length ? Math.round(read / mods.length * 100) : 0 };
  }

  /* ---------- 主題 ---------- */
  function applyTheme() { document.documentElement.setAttribute("data-theme", S.theme); }
  function toggleTheme() {
    S.theme = S.theme === "dark" ? "light" : "dark";
    save(); applyTheme();
    $("#themeBtn").textContent = S.theme === "dark" ? "日間" : "夜間";
    toast(S.theme === "dark" ? "夜間主題" : "日間主題");
  }

  /* ---------- 分頁 ---------- */
  var currentPage = "home";
  function go(page) {
    currentPage = page;
    $$(".page").forEach(function (p) { p.classList.remove("active"); });
    var el = $("#page-" + page);
    if (el) el.classList.add("active");
    $$(".tab").forEach(function (t) { t.classList.toggle("active", t.dataset.page === page); });
    window.scrollTo(0, 0);
    if (page === "home") renderHome();
    if (page === "levels") renderLevels();
    if (page === "search") renderSearch();
    if (page === "bookmarks") renderBookmarks();
    if (page === "settings") renderSettings();
    event("page_view", page);
  }

  /* ---------- 首頁 ---------- */
  function renderHome() {
    var host = $("#home-grid");
    var lv = levels();
    if (!lv.length) { host.innerHTML = '<div class="empty">教材資料載入中或損毀，請重新整理。</div>'; return; }
    host.innerHTML = lv.map(function (l) {
      var p = levelProgress(l);
      return '<div class="level-card" data-level="' + esc(l.id) + '">' +
        '<div class="lv-no">LEVEL · ' + esc(l.id.toUpperCase()) + '</div>' +
        '<div class="lv-name">' + esc(l.name) + '</div>' +
        '<div class="lv-sub">' + esc(l.subtitle || "") + '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + p.pct + '%"></div></div>' +
        '<div class="lv-meta"><span>已讀 ' + p.read + ' / ' + p.total + ' 章</span><span>' + p.pct + '%</span></div>' +
        '</div>';
    }).join("");
    $$(".level-card", host).forEach(function (c) {
      c.addEventListener("click", function () {
        S.lastLevel = c.dataset.level; save();
        openLevel(c.dataset.level);
      });
    });
    var total = lv.reduce(function (a, l) { var p = levelProgress(l); return { read: a.read + p.read, total: a.total + p.total }; }, { read: 0, total: 0 });
    $("#home-total").textContent = "全部進度 " + total.read + " / " + total.total + " 章";
  }

  /* ---------- 章節列表 ---------- */
  var viewingLevel = null;
  function openLevel(id) {
    viewingLevel = id;
    go("levels");
  }
  function renderLevels() {
    var lv = findLevel(viewingLevel || S.lastLevel);
    if (!lv) { $("#level-list").innerHTML = '<div class="empty">無教材</div>'; return; }
    $("#level-title").textContent = lv.name;
    $("#level-sub").textContent = lv.subtitle || "";
    var p = levelProgress(lv);
    $("#level-progress").style.width = p.pct + "%";
    $("#level-meta").textContent = "已讀 " + p.read + " / " + p.total + " 章 · " + p.pct + "%";
    var host = $("#level-list");
    host.innerHTML = (lv.modules || []).map(function (m, i) {
      var isRead = !!S.read[m.id], isMark = !!S.bookmarks[m.id];
      return '<div class="mod-item' + (isRead ? " read" : "") + (isMark ? " marked" : "") + '" data-id="' + esc(m.id) + '">' +
        '<div class="mod-no">' + String(i + 1).padStart(2, "0") + '</div>' +
        '<div class="mod-body"><div class="mod-title">' + esc(m.title) + '</div>' +
        '<div class="mod-sum">' + esc(m.summary || "") + '</div>' +
        '<div class="mod-tags">' + (m.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
        '<span class="tag">' + esc(m.source || "") + '</span></div></div>' +
        '<button class="bookmark-btn' + (isMark ? " on" : "") + '" data-bm="' + esc(m.id) + '" aria-label="書籤">' + (isMark ? "★" : "☆") + '</button>' +
        '</div>';
    }).join("");
    $$(".mod-item", host).forEach(function (item) {
      item.addEventListener("click", function (e) {
        if (e.target.closest(".bookmark-btn")) return;
        openModule(item.dataset.id);
      });
    });
    $$(".bookmark-btn", host).forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleBookmark(b.dataset.bm);
      });
    });
  }
  function toggleBookmark(id) {
    if (S.bookmarks[id]) { delete S.bookmarks[id]; toast("已移除書籤"); }
    else { S.bookmarks[id] = true; toast("已加書籤"); event("bookmark_add", id); }
    save();
    if (currentPage === "levels") renderLevels();
    if (currentPage === "bookmarks") renderBookmarks();
  }

  /* ---------- 閱讀器 ---------- */
  var readingId = null;
  function openModule(id) {
    var m = findModule(id);
    if (!m) { toast("找不到章節"); return; }
    readingId = id;
    $("#page-reader").classList.add("active");
    $$(".page").forEach(function (p) { if (p.id !== "page-reader") p.classList.remove("active"); });
    $$(".tab").forEach(function (t) { t.classList.remove("active"); });
    $("#reader-title").textContent = m.title;
    $("#reader-source").textContent = "來源 " + (m.source || "—") + " · " + (m.pages || "—") + "（重構導讀，非原文轉載）";
    $("#reader-summary").textContent = m.summary || "";
    var pts = m.points || [];
    $("#reader-points").innerHTML = pts.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("");
    $("#markReadBtn").textContent = S.read[id] ? "已讀 ✓（點按取消）" : "標記已讀";
    var lv = levels().filter(function (l) { return (l.modules || []).some(function (x) { return x.id === id; }); })[0];
    var mods = lv ? (lv.modules || []) : [];
    var idx = mods.map(function (x) { return x.id; }).indexOf(id);
    $("#prevBtn").disabled = idx <= 0;
    $("#nextBtn").disabled = idx < 0 || idx >= mods.length - 1;
    $("#prevBtn").dataset.target = idx > 0 ? mods[idx - 1].id : "";
    $("#nextBtn").dataset.target = idx >= 0 && idx < mods.length - 1 ? mods[idx + 1].id : "";
    $("#readerMark").onclick = function () { toggleBookmark(id); $("#readerMark").textContent = S.bookmarks[id] ? "★ 已收藏" : "☆ 收藏"; };
    $("#readerMark").textContent = S.bookmarks[id] ? "★ 已收藏" : "☆ 收藏";
    window.scrollTo(0, 0);
    sessionStart();
    event("chapter_view", id);
    // 捲動節點計數（WERS 判定用，節流 1 秒）
    var lastTick = 0;
    var onScroll = function () {
      var now = Date.now();
      if (now - lastTick > 1000) { lastTick = now; sessionTick(); }
    };
    window.removeEventListener("scroll", window.__rkScroll);
    window.__rkScroll = onScroll;
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  function markRead(id) {
    if (S.read[id]) { delete S.read[id]; toast("已取消已讀"); }
    else { S.read[id] = true; toast("已標記已讀"); event("chapter_done", id); event("chapter_complete", id); }
    save();
    $("#markReadBtn").textContent = S.read[id] ? "已讀 ✓（點按取消）" : "標記已讀";
  }
  function closeReader() {
    $("#page-reader").classList.remove("active");
    go(currentPage === "reader" ? "home" : currentPage);
  }
  function backToLevels() {
    $("#page-reader").classList.remove("active");
    go("levels");
  }

  /* ---------- 搜尋 ---------- */
  function searchIndex() {
    var out = [];
    levels().forEach(function (l) {
      (l.modules || []).forEach(function (m) {
        out.push({ id: m.id, level: l.name, title: m.title, text: (m.title + " " + (m.summary || "") + " " + (m.points || []).join(" ") + " " + (m.tags || []).join(" ")).toLowerCase(), raw: m });
      });
    });
    return out;
  }
  function renderSearch() {
    var q = ($("#searchInput").value || "").trim().toLowerCase();
    var host = $("#search-results");
    if (q.length < 2) { host.innerHTML = '<div class="empty">輸入至少 2 個字開始搜尋</div>'; return; }
    var hits = searchIndex().filter(function (x) { return x.text.indexOf(q) >= 0; }).slice(0, 80);
    if (!hits.length) { host.innerHTML = '<div class="empty">搵唔到相關內容</div>'; return; }
    event("search_query", q.slice(0, 40));
    host.innerHTML = hits.map(function (x) {
      var t = x.raw.title, s = x.raw.summary || "";
      return '<div class="card hit" data-id="' + esc(x.id) + '">' +
        '<div style="font-size:12px;color:var(--muted)">' + esc(x.level) + '</div>' +
        '<div style="font-weight:700;color:var(--gold2)">' + hl(t, q) + '</div>' +
        '<div style="color:var(--muted);font-size:13px">' + hl(s.slice(0, 110), q) + '</div></div>';
    }).join("");
    $$(".hit", host).forEach(function (h) { h.addEventListener("click", function () { event("search_result_click", h.dataset.id); openModule(h.dataset.id); }); });
  }
  function hl(text, q) {
    var s = String(text);
    var i = s.toLowerCase().indexOf(q);
    if (i < 0) return esc(s);
    return esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + q.length)) + "</mark>" + esc(s.slice(i + q.length));
  }

  /* ---------- 書籤 ---------- */
  function renderBookmarks() {
    var ids = Object.keys(S.bookmarks).filter(function (k) { return S.bookmarks[k]; });
    var host = $("#bookmark-list");
    if (!ids.length) { host.innerHTML = '<div class="empty">未加入書籤。喺章節列表撳 ☆ 收藏。</div>'; return; }
    host.innerHTML = ids.map(function (id) {
      var m = findModule(id);
      if (!m) return "";
      return '<div class="card hit" data-id="' + esc(id) + '"><div style="font-weight:700;color:var(--gold2)">' + esc(m.title) + '</div>' +
        '<div style="color:var(--muted);font-size:13px">' + esc((m.summary || "").slice(0, 90)) + '</div></div>';
    }).join("");
    $$(".hit", host).forEach(function (h) { h.addEventListener("click", function () { openModule(h.dataset.id); }); });
  }

  /* ---------- 設定 ---------- */
  function renderSettings() {
    $("#themeLabel").textContent = S.theme === "dark" ? "夜間（黑底金綠）" : "日間";
    $("#themeSwitch").classList.toggle("on", S.theme === "dark");
    $("#bgmLabel").textContent = S.bgmOn ? "播放中" : "已靜音";
    $("#bgmSwitch").classList.toggle("on", S.bgmOn);
    var reads = Object.keys(S.read).filter(function (k) { return S.read[k]; }).length;
    var bms = Object.keys(S.bookmarks).filter(function (k) { return S.bookmarks[k]; }).length;
    $("#statRead").textContent = reads + " 章";
    $("#statBm").textContent = bms + " 個";
    $("#statEvents").textContent = S.events.length + " 次";
  }
  function exportData() {
    var blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "reiki-academy-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast("已匯出備份");
  }
  function importData(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var o = JSON.parse(r.result);
        Object.keys(DEFAULT).forEach(function (k) { if (o[k] === undefined) o[k] = JSON.parse(JSON.stringify(DEFAULT[k])); });
        S = o; save(); applyTheme(); renderAll(); toast("已匯入進度");
      } catch (e) { toast("檔案格式不正確"); }
    };
    r.readAsText(file);
  }

  function renderAll() {
    applyTheme();
    $("#themeBtn").textContent = S.theme === "dark" ? "日間" : "夜間";
    go(currentPage === "reader" ? "home" : currentPage);
  }

  /* ---------- 免責 gate ---------- */
  function initGate() {
    if (S.disclaimer_ack) { $("#gate").style.display = "none"; return; }
    $("#gate").style.display = "grid";
    $("#gateAccept").onclick = function () {
      S.disclaimer_ack = true; save();
      $("#gate").style.display = "none";
      toast("歡迎，記得先接地氣");
    };
  }

  /* ---------- 事件綁定 ---------- */
  function bind() {
    $$(".tab").forEach(function (t) { t.addEventListener("click", function () { go(t.dataset.page); }); });
    $("#themeBtn").addEventListener("click", toggleTheme);
    $("#themeSwitch").addEventListener("click", toggleTheme);
    $("#bgmSwitch").addEventListener("click", function () { window.BGM && window.BGM.toggle(); setTimeout(renderSettings, 100); });
    $("#bgmPill").addEventListener("click", function () { window.BGM && window.BGM.toggle(); });
    $("#prevBtn").addEventListener("click", function () { if (this.dataset.target) openModule(this.dataset.target); });
    $("#nextBtn").addEventListener("click", function () { if (this.dataset.target) openModule(this.dataset.target); });
    $("#markReadBtn").addEventListener("click", function () { markRead(readingId); });
    $("#readerBack").addEventListener("click", backToLevels);
    $("#searchInput").addEventListener("input", renderSearch);
    $("#exportBtn").addEventListener("click", exportData);
    $("#importBtn").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function () { if (this.files[0]) importData(this.files[0]); });
    $("#levelBack").addEventListener("click", function () { go("home"); });
    $("#resetBtn").addEventListener("click", function () {
      if (!confirm("確定清除本機進度同書籤？此動作不能還原。")) return;
      var theme = S.theme, ack = S.disclaimer_ack;
      S = JSON.parse(JSON.stringify(DEFAULT)); S.theme = theme; S.disclaimer_ack = ack;
      save(); renderAll(); toast("已清除本機進度");
    });
    window.addEventListener("online", function () { document.body.classList.remove("offline"); renderLevels(); });
    window.addEventListener("offline", function () { document.body.classList.add("offline"); event("offline_hit"); });
    if (!navigator.onLine) { document.body.classList.add("offline"); event("offline_hit"); }
  }

  /* ---------- 啟動 ---------- */
  function boot() {
    applyTheme();
    bind();
    initGate();
    go("home");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.RK = { go: go, openModule: openModule, toast: toast, state: function () { return S; }, save: save };
})();
