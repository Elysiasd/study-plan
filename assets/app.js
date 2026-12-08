(function () {
  "use strict";
  var LS_KEY = "studyplan.checkins.v1";
  var TZ = "Asia/Shanghai";
  var DAY = 86400000;
  var PLAN = null, REPO = {}, REPO_OK = true;
  var state = { view: "today", day: null, week: "all", mod: null, q: "" };
  var $app = document.getElementById("app");

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function utc(iso) { var m = iso.split("-"); return Date.UTC(+m[0], +m[1] - 1, +m[2]); }
  function isoUtc(ms) { var t = new Date(ms); return t.getUTCFullYear() + "-" + p2(t.getUTCMonth() + 1) + "-" + p2(t.getUTCDate()); }
  function addIso(iso, n) { return isoUtc(utc(iso) + n * DAY); }
  function wdIso(iso) { return new Date(utc(iso)).getUTCDay(); }
  var WD = ["日", "一", "二", "三", "四", "五", "六"];
  var override = (location.search.match(/[?&]today=(\d{4}-\d{2}-\d{2})/) || [])[1] || null;
  function todayIso() {
    if (override) return override;
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return parts; // en-CA => YYYY-MM-DD
  }
  function nOf(iso) { return Math.round((utc(iso) - utc(PLAN.start)) / DAY) + 1; }
  function isoOfN(n) { return addIso(PLAN.start, n - 1); }
  function seqOf(n) { return ((n - 1) % PLAN.cycle) + 1; }
  function roundOf(n) { return Math.floor((n - 1) / PLAN.cycle) + 1; }
  function dayOf(n) { return PLAN.days[seqOf(n) - 1]; }

  function groupOf(mod) {
    var m = mod.replace(/^复习·/, "");
    if (mod === "周日复盘") return "rev";
    if (/计算机网络|网络|操作系统|数据库|Redis/.test(m)) return "base";
    if (/Go|Python|Node|Docker|沙箱|分布式/.test(m)) return "eng";
    if (/Transformer|解码|推理|微调/.test(m)) return "llm";
    if (/RAG|Agent|评测/.test(m)) return "app";
    return "rev";
  }
  var GCOL = { base: "var(--g-base)", eng: "var(--g-eng)", llm: "var(--g-llm)", app: "var(--g-app)", rev: "var(--g-rev)" };
  var GNAME = { base: "基础", eng: "语言与工程", llm: "大模型", app: "应用", rev: "简历复习" };
  function modChip(mod) {
    var rev = mod.indexOf("复习") === 0;
    return '<span class="chip mod' + (rev ? " dashed" : "") + '" style="--gc:' + GCOL[groupOf(mod)] + '">' + esc(mod) + "</span>";
  }
  function kindChip(a) {
    if (a.kind === "redo") return '<span class="chip redo">限时重写</span>';
    if (a.kind === "again") return '<span class="chip again">重做</span>';
    return '<span class="chip new">新题</span>';
  }
  var DIFF = { EASY: "简单", MEDIUM: "中等", HARD: "困难" };
  function algoLink(a) { return '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.id + ". " + a.title) + "</a>"; }

  /* ---------- check-in store ---------- */
  function readLocal() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      var out = {};
      Object.keys(o).forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && (o[k] === "full" || o[k] === "min")) out[k] = o[k]; });
      return out;
    } catch (e) { return {}; }
  }
  function writeLocal(o) { try { localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) {} }
  var RANK = { min: 1, full: 2 };
  function levelOf(iso) {
    var l = readLocal()[iso], r = REPO[iso], a = RANK[l] || 0, b = RANK[r] || 0;
    return Math.max(a, b); // 0 | 1 | 2
  }
  function mark(iso, level) {
    var o = readLocal();
    if (!o[iso] || RANK[level] >= RANK[o[iso]]) o[iso] = level;
    writeLocal(o);
  }
  function undo(iso) { var o = readLocal(); delete o[iso]; writeLocal(o); }

  function allDates() {
    var s = {};
    Object.keys(REPO).forEach(function (k) { s[k] = 1; });
    Object.keys(readLocal()).forEach(function (k) { s[k] = 1; });
    return Object.keys(s).sort();
  }
  // 规则：周日也算一天；漏掉的周日不断连续。今天还没打卡也不算断。
  function streaks(today) {
    var start = PLAN.start, cur = 0, d = today;
    if (!levelOf(d)) d = addIso(d, -1);
    while (d >= start) {
      if (levelOf(d)) cur++;
      else if (wdIso(d) !== 0) break;
      d = addIso(d, -1);
    }
    var best = 0, run = 0;
    for (d = start; d <= today; d = addIso(d, 1)) {
      if (levelOf(d)) { run++; if (run > best) best = run; }
      else if (wdIso(d) !== 0) run = 0;
    }
    return { cur: cur, best: best };
  }
  function totals() {
    var t = 0, f = 0;
    allDates().forEach(function (k) { var l = levelOf(k); if (l) t++; if (l === 2) f++; });
    return { total: t, full: f };
  }

  /* ---------- views ---------- */
  function reviewText(n) {
    var d = dayOf(n);
    if (n <= PLAN.cycle) return d.reviewText;
    var prev = dayOf(n - 1);
    return prev.type === "sun" ? "复习昨天的周日复盘要点：" + prev.sun : "复习昨天：" + prev.bagu + " · " + prev.algo.raw;
  }

  function roadmap(curN) {
    var seq = seqOf(curN), segs = "", T = PLAN.themes, total = PLAN.cycle;
    T.forEach(function (t, i) {
      var from = t.from, to = i + 1 < T.length ? T[i + 1].from - 1 : total;
      if (i === 0) from = 1;
      var w = ((to - from + 1) / total) * 100, rev = /复习/.test(t.name), g = rev ? "rev" : groupOf(t.name);
      segs += '<button type="button" class="' + (rev ? "rev" : "") + '" style="width:' + w + "%;--gc:" + GCOL[g] + '" data-day="' + from + '" title="' + esc(t.name) + " · 第 " + from + "–" + to + ' 天">' + (w > 9 ? esc(t.name.length > 5 ? t.name.slice(0, 4) : t.name) : "") + "</button>";
    });
    var left = ((seq - 0.5) / total) * 100;
    var leg = Object.keys(GNAME).map(function (k) { return '<span style="--gc:' + GCOL[k] + '">' + GNAME[k] + "</span>"; }).join("");
    return '<div class="road-wrap"><div class="road-pin" style="left:clamp(22px,' + left + '%,calc(100% - 22px))">第 ' + seq + ' 天</div><div class="road">' + segs + '</div></div><div class="legend">' + leg + "</div>";
  }

  function punchPanel(n, isToday) {
    var iso = isoOfN(n), lv = levelOf(iso), d = dayOf(n), sun = d.type === "sun";
    if (override) return '<div class="card"><div class="note warn">预览模式（?today=' + esc(override) + '），打卡按钮已关闭。</div></div>';
    if (!isToday) return "";
    var state = lv === 2 ? '<span class="punch-state ok">✅ 今天已完成打卡</span>' : lv === 1 ? '<span class="punch-state ok">☑️ 今天已按最低标准打卡</span>' : '<span class="punch-state">今天还没打卡</span>';
    var btns = "";
    if (lv < 2) btns += '<button class="btn primary" type="button" data-act="full">' + (sun ? "完成复盘" : "完成") + "</button>";
    if (!sun && lv < 1) btns += '<button class="btn" type="button" data-act="min">最低标准</button>';
    if (readLocal()[iso]) btns += '<button class="btn sm" type="button" data-act="undo">撤销今天</button>';
    var note = REPO[iso] && !readLocal()[iso] ? '<p class="note">这一天的记录已同步到仓库，要撤销请在聊天里告诉我。</p>' : "";
    return '<div class="card"><div class="punch">' + state + '<div class="btn-row">' + btns + "</div></div>" +
      '<p class="note">点击保存在这个浏览器里；在聊天里回复「打卡」，我会同步到仓库，换手机或电脑也能看到。最低标准 = 复习 + 八股/算法任意 1 项（15 分钟）。</p>' + note + "</div>";
  }

  function blocksHtml(n) {
    var d = dayOf(n), rd = roundOf(n);
    if (d.type === "sun") {
      return '<div class="blocks"><div class="block sunbox" style="--bc:var(--c-micro)"><div class="block-ic">🔁</div><div><div class="block-h"><span class="block-t">周日复盘</span><span class="block-m">10 分钟</span></div><div class="block-x">' + esc(d.sun) + '</div></div></div></div>' +
        '<p class="note">周日不学新内容，只复盘；漏掉的周日不会断开连续打卡。</p>';
    }
    var a = d.algo, solvedNote = a.kind === "new" ? "" : a.solved ? '<span class="chip">你已通过</span>' : "";
    var bTitle = "八股 · " + d.mod + (rd > 1 && d.mod.indexOf("复习") !== 0 ? " · 复习轮" : "");
    var items = [
      { c: "review", ic: "🔁", t: "复习昨天", m: "5 分钟", x: esc(reviewText(n)) },
      { c: "bagu", ic: "📌", t: bTitle, m: "15 分钟", x: esc(d.bagu) },
      { c: "algo", ic: "💻", t: "算法 · 一道题", m: "20 分钟", x: '<div><b>' + algoLink(a) + "</b></div>", act: '<span class="chip diff-' + a.diff + '">' + DIFF[a.diff] + "</span>" + kindChip(a) + solvedNote + '<a class="btn sm primary" href="' + esc(a.url) + '" target="_blank" rel="noopener">去 leetcode.cn 做题 ↗</a>', hint: a.kind === "redo" ? "限时重写：不看提示和旧代码，15 分钟内重新写一遍，再对照思路检查有没有遗漏。" : a.kind === "again" ? "重做：口述思路，再独立写一遍。" : "先自己想 10–12 分钟，想不出再看题解。" },
      { c: "micro", ic: "✨", t: "小点 · 大模型 / Agent / 项目追问", m: "5 分钟", x: esc(d.micro) },
    ];
    var h = '<div class="blocks">';
    items.forEach(function (b) {
      h += '<div class="block" style="--bc:var(--c-' + b.c + ')"><div class="block-ic">' + b.ic + '</div><div><div class="block-h"><span class="block-t">' + esc(b.t) + '</span><span class="block-m">' + b.m + '</span></div><div class="block-x">' + b.x + "</div>" +
        (b.hint ? '<div class="note">' + esc(b.hint) + "</div>" : "") + (b.act ? '<div class="block-act">' + b.act + "</div>" : "") + "</div></div>";
    });
    return h + "</div>";
  }

  function timeBar(n) {
    if (dayOf(n).type === "sun") return "";
    return '<div class="tbar" title="5 + 15 + 20 + 5 分钟"><i style="flex:5;background:var(--c-review)"></i><i style="flex:15;background:var(--c-bagu)"></i><i style="flex:20;background:var(--c-algo)"></i><i style="flex:5;background:var(--c-micro)"></i></div><div class="tlegend"><span>复习 5</span><span>八股 15</span><span>算法 20</span><span>小点 5</span><span>共 45 分钟</span></div>';
  }

  function viewToday() {
    var t = todayIso(), tn = nOf(t), pre = tn < 1;
    var n = state.day != null ? state.day : Math.max(1, tn);
    var d = dayOf(n), iso = isoOfN(n), rd = roundOf(n), isToday = iso === t;
    var st = streaks(t), tot = totals();
    var tags = modChip(d.mod) + (rd > 1 ? '<span class="chip solid">第 ' + rd + " 轮 · 复习轮</span>" : "") + (d.type === "sun" ? '<span class="chip">10 分钟</span>' : '<span class="chip">约 45 分钟</span>') + (isToday ? '<span class="chip new">今天</span>' : "");
    var h = '<h1 class="page-title">今天学什么</h1><p class="page-sub">' + (pre ? "计划从 " + PLAN.start + " 开始，先预览第 1 天。" : "每天同一时段，几乎每天做，比偶尔加长更重要。") + "</p>";
    h += '<div class="card hero"><div><div class="hero-day">第 ' + n + '<small>天</small></div><div class="hero-date">' + iso + " 周" + WD[wdIso(iso)] + (rd > 1 ? " · 序列第 " + seqOf(n) + " 天" : "") + '</div><div class="hero-tags">' + tags + '</div></div>' +
      '<div class="hero-stats"><div class="stat"><b>🔥 ' + st.cur + '</b><span>连续打卡</span></div><div class="stat"><b>' + tot.total + '</b><span>累计打卡</span></div></div></div>';
    h += '<div class="daynav"><button class="btn sm" data-act="prev" type="button"' + (n <= 1 ? " disabled" : "") + '>← 前一天</button><button class="btn sm" data-act="next" type="button">后一天 →</button>' +
      (isToday ? "" : '<button class="btn sm" data-act="today" type="button">回到今天</button>') +
      '<input id="jump" type="number" min="1" inputmode="numeric" placeholder="第 N 天" aria-label="跳到第 N 天"><button class="btn sm" data-act="jump" type="button">跳转</button></div>';
    h += '<div class="stack">' + punchPanel(n, isToday) + timeBar(n) + blocksHtml(n) + "</div>";
    h += '<h2 class="sec">学习路线</h2><div class="card">' + roadmap(n) + '<p class="note">点击色块可跳到该主题的第一天。' + "</p></div>";
    return h;
  }

  function heatmap() {
    var t = todayIso(), start = PLAN.start;
    var end = isoOfN(PLAN.cycle), dates = allDates();
    if (dates.length && dates[dates.length - 1] > end) end = dates[dates.length - 1];
    var gridStart = addIso(start, -((wdIso(start) + 6) % 7)); // Monday
    var gridEnd = addIso(end, (7 - wdIso(end)) % 7); // Sunday
    var weeks = Math.round((utc(gridEnd) - utc(gridStart)) / DAY + 1) / 7;
    var cells = "", months = "", lastM = -1;
    for (var w = 0; w < weeks; w++) {
      var wk = addIso(gridStart, w * 7), m = +wk.slice(5, 7);
      months += '<span style="grid-column:' + (w + 1) + '">' + (m !== lastM ? m + " 月" : "") + "</span>";
      lastM = m;
    }
    for (var i = 0; i < weeks * 7; i++) {
      var col = Math.floor(i / 7), row = i % 7, iso = addIso(gridStart, col * 7 + row);
      if (iso < start || iso > end) { cells += '<span class="cell off"></span>'; continue; }
      var lv = levelOf(iso), n = nOf(iso), cls = "cell" + (lv ? " l" + lv : "") + (iso > t ? " fut" : "") + (iso === t ? " today" : "") + (wdIso(iso) === 0 ? " sun" : "");
      var tip = iso.slice(5) + " 周" + WD[wdIso(iso)] + " · 第 " + n + " 天 · " + (lv === 2 ? "完整打卡" : lv === 1 ? "最低标准" : iso > t ? "未到" : wdIso(iso) === 0 ? "周日未打卡（不断连续）" : "未打卡");
      cells += '<button type="button" class="' + cls + '" data-day="' + n + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" data-lv="' + lv + '"></button>';
    }
    return '<div class="heat-wrap"><div class="heat-rows"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div><div class="heat-main"><div class="heat-months" style="grid-template-columns:repeat(' + weeks + ',minmax(0,34px))">' + months + '</div><div class="heat-grid" style="grid-template-columns:repeat(' + weeks + ',minmax(0,34px))">' + cells + "</div></div></div>" +
      '<div class="heat-legend"><span><i></i>未打卡</span><span><i class="l1"></i>最低标准</span><span><i class="l2"></i>完整打卡</span><span>斜纹 = 周日（漏了不断连续）</span></div>';
  }

  function viewCheckin() {
    var t = todayIso(), st = streaks(t), tot = totals(), loc = readLocal(), nl = Object.keys(loc).length, nr = Object.keys(REPO).length;
    var h = '<h1 class="page-title">打卡日历</h1><p class="page-sub">周日也算一天；漏掉的周日不会断开连续打卡。今天还没打卡不算断。</p>';
    h += '<div class="metrics"><div class="metric"><b>🔥 ' + st.cur + '</b><span>当前连续（天）</span></div><div class="metric"><b>' + st.best + '</b><span>最长连续（天）</span></div><div class="metric"><b>' + tot.total + '</b><span>累计打卡（天）</span></div><div class="metric"><b>' + tot.full + '</b><span>其中完整打卡</span></div></div>';
    h += '<h2 class="sec">13 周日历</h2><div class="card">' + heatmap() + "</div>";
    h += '<h2 class="sec">同步状态</h2><div class="card"><p style="margin:0">仓库记录 <b>' + nr + '</b> 天 · 本浏览器记录 <b>' + nl + "</b> 天" + (REPO_OK ? "" : ' <span class="chip">仓库记录读取失败</span>') + '</p><p class="note">点击保存在这个浏览器里；在聊天里回复「打卡」，我会同步到仓库，换手机或电脑也能看到。</p></div>';
    h += '<details class="card" style="margin-top:12px"><summary>导出 / 导入本浏览器的打卡</summary><div class="stack" style="margin-top:10px"><p class="note" style="margin:0">导出后把这段 JSON 贴给我即可同步到仓库；换浏览器时也可以在这里导入。</p><textarea class="io" id="io" spellcheck="false" aria-label="打卡 JSON"></textarea><div class="btn-row"><button class="btn sm" data-act="export" type="button">导出本地记录</button><button class="btn sm" data-act="copy" type="button">复制</button><button class="btn sm primary" data-act="import" type="button">导入（合并）</button></div><div class="ioerr" id="ioerr"></div></div></details>';
    return h;
  }

  function weekChips(cur) {
    var weeks = Array.from(new Set(PLAN.days.map(function (d) { return d.week; })));
    var tn = nOf(todayIso()), tw = tn >= 1 && tn <= PLAN.cycle ? PLAN.days[tn - 1].week : null;
    var h = '<button type="button" data-week="all" class="' + (cur === "all" ? "on" : "") + '">全部</button>';
    if (tw) h += '<button type="button" data-week="' + tw + '" class="' + (cur === String(tw) ? "on" : "") + '">本周</button>';
    weeks.forEach(function (w) { h += '<button type="button" data-week="' + w + '" class="' + (cur === String(w) ? "on" : "") + '">第 ' + w + " 周</button>"; });
    return h;
  }

  function viewSeq() {
    var tn = nOf(todayIso()), S = PLAN.stats;
    var h = '<h1 class="page-title">90 天学习序列</h1><p class="page-sub">每一天的八股、算法和小点都写好了，点任意一行查看当天任务。第 91 天起重复这 90 天（复习轮）。</p>';
    h += '<div class="metrics"><div class="metric"><b>' + S.studyDays + '</b><span>学习日（45 分钟）</span></div><div class="metric"><b>' + S.sundays + '</b><span>周日复盘（10 分钟）</span></div><div class="metric"><b>' + S.p0 + '</b><span>P0 八股点</span></div><div class="metric"><b>' + S.algoNew + '</b><span>新题</span></div><div class="metric"><b>' + S.algoRedo + '</b><span>限时重写</span></div><div class="metric"><b>' + S.algoAgain + '</b><span>重做</span></div></div>';
    h += '<h2 class="sec">主题路线</h2><div class="card">' + roadmap(Math.min(Math.max(tn, 1), PLAN.cycle)) + "</div>";
    h += '<h2 class="sec">逐日安排</h2><div class="filters" id="wk">' + weekChips(state.week) + "</div>";
    h += '<div class="seq"><div class="row head"><span>天</span><span>日期</span><span>八股核心点</span><span>算法</span><span>小点</span></div>';
    PLAN.days.forEach(function (d) {
      if (state.week !== "all" && String(d.week) !== state.week) return;
      var lv = levelOf(d.date), cls = "row" + (d.type === "sun" ? " sun" : "") + (d.n === tn ? " today" : "") + (lv ? " done" : "");
      var first = '<span class="d">第 ' + d.n + ' 天' + (lv ? " ✓" : "") + "</span>" + '<span class="d">' + d.date.slice(5) + "<small>" + d.wd + "</small></span>";
      if (d.type === "sun") { h += '<div class="' + cls + '" data-day="' + d.n + '">' + first + '<span class="c-sun">' + modChip("周日复盘") + " " + esc(d.sun) + "</span></div>"; return; }
      h += '<div class="' + cls + '" data-day="' + d.n + '">' + first + '<span class="c-bagu">' + modChip(d.mod) + '<div style="margin-top:4px">' + esc(d.bagu) + '</div></span><span class="c-algo a"><span class="cell-lbl">算法</span>' + algoLink(d.algo) + '<div style="margin-top:4px">' + kindChip(d.algo) + '</div></span><span class="c-micro"><span class="cell-lbl">小点</span>' + esc(d.micro) + "</span></div>";
    });
    return h + "</div>";
  }

  function viewP0() {
    var groups = [], seen = {};
    PLAN.days.forEach(function (d) { if (d.type === "study" && d.mod.indexOf("复习") !== 0 && !seen[d.mod]) { seen[d.mod] = 1; groups.push(d.mod); } });
    if (!state.mod || groups.indexOf(state.mod) < 0) state.mod = "all";
    var h = '<h1 class="page-title">P0 八股</h1><p class="page-sub">只保留各模块最常考的 ' + PLAN.stats.p0 + ' 个 P0 点，一天一个。点任意一条跳到当天。</p>';
    h += '<div class="filters" id="mods"><button type="button" data-mod="all" class="' + (state.mod === "all" ? "on" : "") + '">全部 ' + PLAN.stats.p0 + "</button>" + groups.map(function (g) {
      var c = PLAN.days.filter(function (d) { return d.mod === g; }).length;
      return '<button type="button" data-mod="' + esc(g) + '" class="' + (state.mod === g ? "on" : "") + '">' + esc(g) + " " + c + "</button>";
    }).join("") + "</div>";
    h += '<div class="p0list" style="margin-top:10px">';
    var idx = 0;
    PLAN.days.forEach(function (d) {
      if (d.type !== "study" || d.mod.indexOf("复习") === 0) return;
      idx++;
      if (state.mod !== "all" && d.mod !== state.mod) return;
      h += '<div class="p0" data-day="' + d.n + '" style="--gc:' + GCOL[groupOf(d.mod)] + '"><div class="n">' + idx + '</div><div class="t">' + esc(d.bagu) + '</div><div class="m">' + modChip(d.mod) + "<span>第 " + d.n + " 天 · " + d.date.slice(5) + "</span><span>算法：" + esc(d.algo.id + " " + d.algo.title) + "</span>" + kindChip(d.algo) + "</div></div>";
    });
    h += "</div>";
    h += '<h2 class="sec">以后加量再看</h2><details class="card"><summary>P1 / P2 方向（现在不用学）</summary><table class="gtable"><tbody>' + PLAN.later.map(function (r) { return "<tr><td>" + esc(r.mod) + "</td><td>" + esc(r.items) + "</td></tr>"; }).join("") + "</tbody></table></details>";
    return h;
  }

  function viewGloss() {
    var q = state.q.toLowerCase();
    var rows = PLAN.glossary.filter(function (g) { return !q || (g.term + g.plain + g.where).toLowerCase().indexOf(q) >= 0; });
    var h = '<h1 class="page-title">专业名词讲解表</h1><p class="page-sub">每个名词一句大白话。共 ' + PLAN.glossary.length + " 条。</p>";
    h += '<input class="search" id="gq" type="search" placeholder="搜索名词，例如 MVCC" value="' + esc(state.q) + '" aria-label="搜索名词">';
    h += '<table class="gtable"><thead><tr><th>名词</th><th>大白话</th><th>出现在</th></tr></thead><tbody id="gbody">' + glossRows(rows) + "</tbody></table>";
    return h;
  }
  function glossRows(rows) {
    if (!rows.length) return '<tr><td colspan="3" class="muted">没有匹配的名词</td></tr>';
    return rows.map(function (g) { return "<tr><td>" + esc(g.term) + "</td><td>" + esc(g.plain) + "</td><td>" + esc(g.where) + "</td></tr>"; }).join("");
  }

  /* ---------- render & events ---------- */
  var VIEWS = { today: viewToday, checkin: viewCheckin, seq: viewSeq, p0: viewP0, gloss: viewGloss };
  function render() {
    if (!PLAN) return;
    $app.innerHTML = VIEWS[state.view]();
    Array.prototype.forEach.call(document.querySelectorAll("#tabs a"), function (a) { a.classList.toggle("on", a.getAttribute("data-v") === state.view); });
    var gq = document.getElementById("gq");
    if (gq) gq.addEventListener("input", function () { state.q = gq.value; document.getElementById("gbody").innerHTML = glossRows(PLAN.glossary.filter(function (g) { var q = state.q.toLowerCase(); return !q || (g.term + g.plain + g.where).toLowerCase().indexOf(q) >= 0; })); });
  }
  function go(view, day) {
    state.view = view; if (day != null) state.day = day;
    var h = "#" + view + (view === "today" && state.day != null ? "/" + state.day : "");
    if (location.hash !== h) location.hash = h; else render();
  }
  function route() {
    var m = (location.hash || "#today").slice(1).split("/");
    state.view = VIEWS[m[0]] ? m[0] : "today";
    state.day = state.view === "today" && m[1] && /^\d+$/.test(m[1]) && +m[1] >= 1 ? +m[1] : null;
    render(); window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act],[data-day],[data-week],[data-mod]");
    if (!el || !PLAN) return;
    if (el.tagName === "A") return;
    var act = el.getAttribute("data-act");
    var cur = state.day != null ? state.day : Math.max(1, nOf(todayIso()));
    if (act) {
      var t = todayIso();
      if (act === "full" || act === "min") { if (!override) { mark(t, act); render(); } }
      else if (act === "undo") { undo(t); render(); }
      else if (act === "prev") go("today", Math.max(1, cur - 1));
      else if (act === "next") go("today", cur + 1);
      else if (act === "today") { state.day = null; go("today"); if (location.hash === "#today") render(); }
      else if (act === "jump") { var v = parseInt(document.getElementById("jump").value, 10); if (v >= 1) go("today", v); }
      else if (act === "export") { document.getElementById("io").value = JSON.stringify({ note: "本浏览器的打卡记录", days: Object.keys(readLocal()).sort().map(function (k) { return { date: k, level: readLocal()[k] }; }) }, null, 1); document.getElementById("ioerr").textContent = ""; }
      else if (act === "copy") {
        var ta = document.getElementById("io"); if (!ta.value) document.querySelector('[data-act="export"]').click();
        ta.select(); try { navigator.clipboard.writeText(ta.value); document.getElementById("ioerr").textContent = "已复制"; } catch (x) { document.execCommand && document.execCommand("copy"); }
      } else if (act === "import") doImport();
      return;
    }
    if (el.hasAttribute("data-week")) { state.week = el.getAttribute("data-week"); render(); return; }
    if (el.hasAttribute("data-mod")) { state.mod = el.getAttribute("data-mod"); render(); return; }
    if (el.hasAttribute("data-day")) { go("today", +el.getAttribute("data-day")); }
  });

  function doImport() {
    var err = document.getElementById("ioerr"), txt = document.getElementById("io").value.trim();
    try {
      var o = JSON.parse(txt), arr = Array.isArray(o) ? o : o.days;
      if (!Array.isArray(arr)) throw new Error("需要 {\"days\":[{\"date\":\"YYYY-MM-DD\",\"level\":\"full|min\"}]}");
      var loc = readLocal(), n = 0;
      arr.forEach(function (x) {
        if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !RANK[x.level]) throw new Error("无效记录：" + JSON.stringify(x));
        if (!loc[x.date] || RANK[x.level] > RANK[loc[x.date]]) { loc[x.date] = x.level; n++; }
      });
      writeLocal(loc); err.textContent = ""; render();
      var dt = document.querySelector("details.card"); if (dt) dt.open = true;
      var e2 = document.getElementById("ioerr"); if (e2) { e2.style.color = "var(--ok)"; e2.textContent = "已导入 " + n + " 条"; }
    } catch (x) { err.style.color = ""; err.textContent = "导入失败：" + x.message; }
  }

  document.getElementById("theme-btn").addEventListener("click", function () {
    var cur = document.documentElement.getAttribute("data-theme");
    var sysDark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
    var next = (cur || (sysDark ? "dark" : "light")) === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("studyplan.theme", next); } catch (e) {}
  });

  /* ---------- boot ---------- */
  function j(url) { return fetch(url + "?_=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }
  Promise.all([
    j("data/plan.json"),
    j("data/checkins.json").catch(function () { REPO_OK = false; return { days: [] }; }),
  ]).then(function (r) {
    PLAN = r[0];
    (r[1].days || []).forEach(function (x) { if (x && x.date && RANK[x.level] && (RANK[x.level] > (RANK[REPO[x.date]] || 0))) REPO[x.date] = x.level; });
    route();
  }).catch(function (e) { $app.innerHTML = '<p class="loading">加载失败：' + esc(e.message) + "</p>"; });
})();
