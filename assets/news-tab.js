/* 「资讯」标签：每日资讯日报、每周资讯与「AI每日一学」的归档和阅读。
   数据来自 data/news.json（由 news/build/build.mjs 生成）。每一期是 news/editions/<id>.html，
   在这里用同源 iframe 嵌进作业本页面；iframe 里的页面自带原日报的排版、图示和交互。
   本文件不读写 localStorage。 */
(function () {
  "use strict";
  var EDS = [], getState = function () { return {}; };
  var filter = "all";
  var WD = ["日", "一", "二", "三", "四", "五", "六"];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function utc(iso) { var m = iso.split("-"); return Date.UTC(+m[0], +m[1] - 1, +m[2]); }
  function addIso(iso, n) { var t = new Date(utc(iso) + n * 86400000); return t.getUTCFullYear() + "-" + p2(t.getUTCMonth() + 1) + "-" + p2(t.getUTCDate()); }
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function md(iso) { return +iso.slice(5, 7) + " 月 " + +iso.slice(8, 10) + " 日"; }
  function wd(iso) { return "周" + WD[new Date(utc(iso)).getUTCDay()]; }
  function kindName(k) { return k === "weekly" ? "周报" : "日报"; }
  function when(e) { return e.kind === "weekly" ? md(e.date) + " – " + md(addIso(e.date, 6)) : md(e.date) + " " + wd(e.date); }
  function editionUrl(e) { return esc(e.href + (e.updatedAt ? '?v=' + encodeURIComponent(e.updatedAt) : '')); }
  function updated(e) {
    if (!e.updatedAt) return '';
    var stamp = e.updatedAt.slice(0,10) === e.date ? e.updatedAt.slice(11,16) : e.updatedAt.slice(5,16).replace('T',' ');
    return '<time class="nw-stamp" datetime="' + esc(e.updatedAt) + '">' + esc(stamp) + ' 更新</time>';
  }
  function byKind(k) { return EDS.filter(function (e) { return e.kind === k; }); }
  function find(id) { for (var i = 0; i < EDS.length; i++) if (EDS[i].id === id) return EDS[i]; return null; }

  /* ---------- 归档 ---------- */
  function card(e, latest) {
    return '<li class="nw-item" data-kind="' + e.kind + '"><a href="#news/' + esc(e.id) + '">' +
      '<span class="nw-meta"><span class="nw-kind ' + e.kind + '">' + kindName(e.kind) + '</span><time datetime="' + esc(e.date) + '">' + esc(when(e)) + "</time>" +
      (latest ? '<span class="nw-new">最新</span>' : "") + "</span>" +
      '<span class="nw-title">' + esc(e.title) + "</span>" +
      (e.learn ? '<span class="nw-learn">AI 每日一学 · ' + esc(e.learn) + "</span>" : (e.kind === "weekly" ? '<span class="nw-learn">本周 AI 每日一学回顾</span>' : "")) +
      (e.summary ? '<span class="nw-sum">' + esc(e.summary) + "</span>" : "") +
      "</a></li>";
  }

  function archive() {
    var d = byKind("daily"), w = byKind("weekly");
    var h = '<header class="page-head"><h1>每日资讯</h1><p class="lede">重点追踪 AI 进展，兼顾科技、政治、人文与游戏。每日一学，周一回顾。共 ' + d.length + " 期日报、" + w.length + ' 期周报。本站更新时间为北京时间。</p></header>';
    if (!EDS.length) return h + '<p class="loading">没有读到资讯，请刷新重试。</p>';
    h += '<div class="nw-latest">';
    if (d[0]) h += '<a class="nw-hero" href="#news/' + esc(d[0].id) + '"><span class="nw-meta"><span class="nw-kind daily">最新日报</span><time>' + esc(when(d[0])) + '</time>' + updated(d[0]) + '</span><b>' + esc(d[0].title) + "</b>" + (d[0].learn ? '<span class="nw-learn">AI 每日一学 · ' + esc(d[0].learn) + "</span>" : "") + "</a>";
    if (w[0]) h += '<a class="nw-hero" href="#news/' + esc(w[0].id) + '"><span class="nw-meta"><span class="nw-kind weekly">最新周报</span><time>' + esc(when(w[0])) + '</time></span><b>' + esc(w[0].title) + '</b><span class="nw-learn">回顾本周「AI每日一学」</span></a>';
    h += "</div>";
    h += '<div class="nw-filter" role="group" aria-label="按类型筛选">' +
      [["all", "全部", EDS.length], ["daily", "日报", d.length], ["weekly", "周报", w.length]].map(function (f) {
        return '<button type="button" class="nw-f' + (filter === f[0] ? " on" : "") + '" data-nwf="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + "<small>" + f[2] + "</small></button>";
      }).join("") + "</div>";
    var months = [];
    EDS.forEach(function (e) { var m = e.date.slice(0, 7); if (months.indexOf(m) < 0) months.push(m); });
    months.forEach(function (m) {
      var list = EDS.filter(function (e) { return e.date.slice(0, 7) === m; });
      h += '<section class="nw-month" data-month="' + m + '"><h2 class="sec">' + m.slice(0, 4) + " 年 " + (+m.slice(5, 7)) + ' 月</h2><ul class="nw-list">' +
        list.map(function (e) { return card(e, e === d[0] || e === w[0]); }).join("") + "</ul></section>";
    });
    return h;
  }

  function applyFilter(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.nw-hero'), function (el) { el.hidden = filter !== 'all' && !el.querySelector('.'+filter); });
    Array.prototype.forEach.call(root.querySelectorAll(".nw-item"), function (li) { li.hidden = filter !== "all" && li.getAttribute("data-kind") !== filter; });
    Array.prototype.forEach.call(root.querySelectorAll(".nw-month"), function (s) { s.hidden = !s.querySelector(".nw-item:not([hidden])"); });
    Array.prototype.forEach.call(root.querySelectorAll(".nw-f"), function (b) { var on = b.getAttribute("data-nwf") === filter; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  }

  /* ---------- 阅读 ---------- */
  function reader(e) {
    var same = byKind(e.kind), i = same.indexOf(e), newer = same[i - 1], older = same[i + 1];
    var h = '<div class="nw-read-bar">' +
      '<a class="btn sm" href="#news">← 资讯列表</a>' +
      '<span class="nw-read-t"><span class="nw-kind ' + e.kind + '">' + kindName(e.kind) + "</span> " + esc(e.title) + "</span>" +
      '<span class="nw-read-nav">' +
      (older ? '<a class="btn sm" href="#news/' + esc(older.id) + '" title="' + esc(older.title) + '">← 上一期</a>' : '<button class="btn sm" type="button" disabled>← 上一期</button>') +
      (newer ? '<a class="btn sm" href="#news/' + esc(newer.id) + '" title="' + esc(newer.title) + '">下一期 →</a>' : '<button class="btn sm" type="button" disabled>下一期 →</button>') +
      '<a class="btn sm" href="' + editionUrl(e) + '" target="_blank" rel="noopener">单独打开 ↗</a>' +
      "</span></div>";
    h += '<div class="nw-frame"><iframe id="nw-iframe" src="' + editionUrl(e) + '" title="' + esc(e.title) + '" loading="eager"></iframe></div>';
    return h;
  }

  function view(id) {
    if (!id) return archive();
    var e = find(id);
    if (!e) return '<header class="page-head"><h1>没有找到这一期</h1><p class="lede">这一期资讯不存在或还没有收录。</p></header><p><a class="btn sm" href="#news">← 返回资讯列表</a></p>';
    return reader(e);
  }

  function updateBar(e) {
    if (!e) return;
    var bar = document.querySelector(".nw-read-bar"); if (!bar) return;
    var tmp = document.createElement("div"); tmp.innerHTML = reader(e);
    var tools = bar.querySelector('.read-tools');
    if (tools) tmp.firstChild.appendChild(tools);
    bar.parentNode.replaceChild(tmp.firstChild, bar);
    document.title = e.title + " · 学习计划";
  }

  /* iframe 高度贴合内容；iframe 里点上一期/下一期时同步地址栏；主题跟随外层页面 */
  function themeKind() {
    var t = document.documentElement.getAttribute("data-theme");
    if (t === "dark" || t === "light") return t;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function syncTheme(f) {
    try {
      var doc = f.contentDocument; if (!doc || !doc.documentElement) return;
      var k = themeKind();
      if (doc.documentElement.getAttribute("data-theme") !== k) { doc.documentElement.setAttribute("data-theme", k); f.contentWindow.dispatchEvent(new Event("themechange")); }
    } catch (e) {}
  }
  function fit(f) {
    try {
      var doc = f.contentDocument; if (!doc || !doc.body) return;
      var hgt = Math.ceil(doc.body.getBoundingClientRect().height);
      if (hgt > 0) f.style.height = (hgt + 2) + "px";
    } catch (e) {}
  }
  function mountReader() {
    var f = document.getElementById("nw-iframe");
    if (!f) return;
    function attach() {
      if (!f.contentDocument || !f.contentDocument.querySelector(".news-wrap") || f._attached === f.contentDocument) return;
      f._attached = f.contentDocument;
      syncTheme(f); fit(f);
      try {
        var m = f.contentWindow.location.pathname.match(/\/((?:daily|weekly)-\d{4}-\d{2}-\d{2})\.html$/);
        if (m && location.hash !== "#news/" + m[1]) {
          history.replaceState(null, "", "#news/" + m[1]);
          var st = getState(); if (st) st.news = m[1];
          updateBar(find(m[1]));
        }
        var ro = f.contentWindow.ResizeObserver;
        if (ro) new ro(function () { fit(f); }).observe(f.contentDocument.body);
        f.contentDocument.addEventListener('keydown', function(ev) {
          if (ev.key === 'Escape' && document.body.classList.contains('reading-only')) {
            document.querySelector('[data-read="focus"]').click();
          }
        });
        // 目录锚点：在 iframe 内滚动，而不是让外层页面跳转
        f.contentDocument.addEventListener("click", function (ev) {
          var link = ev.target.closest('a[href]');
          if (!link || link.target || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
          var issue = link.getAttribute('href').match(/^((?:daily|weekly)-\d{4}-\d{2}-\d{2})\.html$/);
          if (issue && find(issue[1])) { ev.preventDefault(); location.hash='news/'+issue[1]; return; }
          var a = link.matches('a[href^="#"]') && link;
          if (!a) return;
          var id = decodeURIComponent(a.getAttribute("href").slice(1));
          var t = id && f.contentDocument.getElementById(id);
          if (t) {
            ev.preventDefault();
            var bar = document.querySelector('.nw-read-bar');
            var sticky = getComputedStyle(bar).position === 'sticky' ? bar : document.querySelector('.mast');
            window.scrollBy(0, f.getBoundingClientRect().top + t.getBoundingClientRect().top - sticky.offsetHeight - 12);
          }
        });
      } catch (e) {}
      setTimeout(function () { fit(f); }, 300);
    }
    f.addEventListener('load',attach);
    attach();
  }

  /* ---------- 今天页的入口 ---------- */
  function todayCard(iso, isToday) {
    if (!EDS.length) return "";
    var d = byKind("daily"), e = null;
    for (var i = 0; i < d.length; i++) if (d[i].date === iso) { e = d[i]; break; }
    var label, target;
    if (e) { label = (isToday ? "今日资讯" : "这一天的资讯"); target = e; }
    else if (isToday && d[0]) { label = "最新一期资讯"; target = d[0]; }
    else return "";
    return '<a class="nw-today" href="#news/' + esc(target.id) + '"><span class="nw-today-k">' + label + '</span>' +
      (target.date === iso ? updated(target) : '<time>' + md(target.date) + '</time>') +
      '<span class="nw-today-go">阅读 →</span><span class="nw-today-t">' + esc(target.title) + '</span>' +
      (target.learn ? '<span class="nw-learn">AI 每日一学 · ' + esc(target.learn) + '</span>' : '') + '</a>';
  }

  window.NewsTab = {
    init: function (list, gs) { EDS = list || []; if (gs) getState = gs; },
    view: function (id) { setTimeout(function () { var app = document.getElementById("app"); if (!id) applyFilter(app); else mountReader(); }, 0); return view(id); },
    todayCard: todayCard,
  };

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-nwf]");
    if (!b) return;
    filter = b.getAttribute("data-nwf");
    applyFilter(document.getElementById("app"));
  });

  // 外层切换深浅色时，同步到阅读框
  if (window.MutationObserver) new MutationObserver(function () { var f = document.getElementById("nw-iframe"); if (f) syncTheme(f); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { var f = document.getElementById("nw-iframe"); if (f) syncTheme(f); });
  window.addEventListener("resize", function () { var f = document.getElementById("nw-iframe"); if (f) fit(f); });
})();
