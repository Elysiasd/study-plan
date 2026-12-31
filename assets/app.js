(function () {
  "use strict";
  var LS_KEY = "studyplan.checkins.v2";
  var SYNC_KEY = "studyplan.sync.v1";
  var SYNC_REPO = "Elysiasd/study-plan-checkins";
  var SYNC_FILE = "checkins.json";
  var CS = window.CheckinSync || null;
  var syncState = { busy: false, again: false, msg: "", ok: false, promise: null };
  var TZ = "Asia/Shanghai";
  var DAY = 86400000;
  var PLAN = null, REPO = {}, REPO_OK = true, NEWS = [];
  var state = { step: 1, view: "today", day: null, mod: null, q: "", news: null };
  var $app = document.getElementById("app");

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function reducedMotion() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function utc(iso) { var m = iso.split("-"); return Date.UTC(+m[0], +m[1] - 1, +m[2]); }
  function isoUtc(ms) { var t = new Date(ms); return t.getUTCFullYear() + "-" + p2(t.getUTCMonth() + 1) + "-" + p2(t.getUTCDate()); }
  function addIso(iso, n) { return isoUtc(utc(iso) + n * DAY); }
  function wdIso(iso) { return new Date(utc(iso)).getUTCDay(); }
  var WD = ["日", "一", "二", "三", "四", "五", "六"];
  function validDate(iso) { return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && isoUtc(utc(iso)) === iso; }
  var legacy = new URLSearchParams(location.search).get('track') === 'backend';
  var preview = new URLSearchParams(location.search).get('today');
  var override = validDate(preview) && preview >= '2026-01-01' && preview < '2051-01-01' ? preview : null;
  function todayIso() {
    if (override) return override;
    var parts = new Intl.DateTimeFormat('en', {timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    var date = {};
    parts.forEach(function(part){date[part.type]=part.value;});
    return date.year + '-' + date.month + '-' + date.day;
  }
  function validRecord(date,level) {
    return validDate(date) && date >= PLAN.start && date <= currentDate && (level === 'min' || level === 'full');
  }
  var currentDate = override ? new Date(Date.now()+8*3600000).toISOString().slice(0,10) : todayIso();
  function nOf(iso) { return Math.round((utc(iso) - utc(PLAN.start)) / DAY) + 1; }
  function isoOfN(n) { return addIso(PLAN.start, n - 1); }
  function seqOf(n) { return ((n - 1) % PLAN.cycle) + 1; }
  function roundOf(n) { return Math.floor((n - 1) / PLAN.cycle) + 1; }
  function dayOf(n) { return PLAN.days[seqOf(n) - 1]; }
  function md(iso) { return +iso.slice(5, 7) + " 月 " + +iso.slice(8, 10) + " 日"; }

  function groupOf(mod) {
    if (!legacy) return StudyCourse.modules[mod];
    var m = mod.replace(/^复习·/, "");
    if (mod === "周日复盘") return "rev";
    if (/计算机网络|网络|操作系统|数据库|Redis/.test(m)) return "base";
    if (/Go|Python|Node|Docker|沙箱|分布式/.test(m)) return "eng";
    if (/Transformer|解码|推理|微调/.test(m)) return "llm";
    if (/RAG|Agent|评测/.test(m)) return "app";
    return "rev";
  }
  var GCOL = { base: "var(--g-base)", eng: "var(--g-eng)", llm: "var(--g-llm)", app: "var(--g-app)", rev: "var(--g-rev)" };
  var GNAME = !legacy ? {base:'基础回查',eng:'向量数据库',llm:'AI Infra',app:'研究与求职',rev:'周日复盘'} : { base: "基础", eng: "语言与工程", llm: "大模型", app: "应用", rev: "周日复盘" };
  var DIFF = { EASY: "简单", MEDIUM: "中等", HARD: "困难" };
  var KIND = { "new": "新题", redo: "限时重写", again: "重做" };
  var MAX_DAY = 9000;
  function isRev(mod) { return mod.indexOf("复习") === 0; }
  function gc(mod) { return "--gc:" + GCOL[groupOf(mod)]; }
  function modTag(mod) { return '<span class="mod" style="' + gc(mod) + '">' + esc(mod) + "</span>"; }
  function kindTag(a) { var k = KIND[a.kind] ? a.kind : "new"; return '<span class="kind ' + k + '">' + KIND[k] + "</span>"; }
  function algoLink(a) { return '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.id + ". " + a.title) + "</a>"; }
  function tick(lv, deco) {
    if (!lv) return "";
    return '<i class="tick' + (lv === 1 ? " half" : "") + '"' + (deco ? ' aria-hidden="true"' : ' role="img" aria-label="' + (lv === 2 ? "完整打卡" : "最低标准") + '"') + "></i>";
  }

  /* ---------- check-in store ---------- */
  // Discard only the previous cycle's marks and sync baseline. A stale v1 tab
  // cannot reintroduce an old local mark or treat a new remote mark as undone.
  function resetOldCheckins() {
    if (override) return;
    try { localStorage.removeItem('studyplan.checkins.v1'); } catch (e) {}
    var cred = readSync();
    if (cred && cred.start !== PLAN.start) writeSync({ token:cred.token, start:PLAN.start });
  }
  function readLocal() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      var out = {};
      Object.keys(o).forEach(function (k) { if (validRecord(k,o[k])) out[k] = o[k]; });
      return out;
    } catch (e) { return {}; }
  }
  function writeLocal(o) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(o)); return true; }
    catch (e) { throw new Error('此浏览器无法保存，请检查网站存储权限或剩余空间。'); }
  }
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

  /* ---------- private-repo cloud sync (assets/checkin-sync.js) ---------- */
  // The token lives only in this browser's localStorage and is sent only to api.github.com.
  function readSync() {
    try {
      var o = JSON.parse(localStorage.getItem(SYNC_KEY) || "null");
      return o && typeof o.token === "string" && o.token ? o : null;
    } catch (e) { return null; }
  }
  function writeSync(o) {
    try { if (o) localStorage.setItem(SYNC_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_KEY); }
    catch (e) {}
  }
  function nowStamp() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16) + "+08:00"; }
  function cleanMap(m) {
    var out = {};
    Object.keys(m || {}).forEach(function (k) { if (validRecord(k, m[k])) out[k] = m[k]; });
    return out;
  }
  function syncCount() { var c = readSync(); return c && c.lastSynced ? Object.keys(c.lastSynced).length : 0; }
  function updateSyncStatus() {
    var el = document.getElementById("sync-status");
    if (!el) return;
    var cred = readSync();
    el.textContent = syncState.msg || (cred ? (cred.lastAt ? "上次同步：" + cred.lastAt : "尚未同步") : "");
    el.classList.toggle("ok", !!syncState.ok);
  }
  function updateSyncButtons() {
    var b = document.querySelector('[data-act="sync-now"]');
    if (b) { b.disabled = syncState.busy; b.textContent = syncState.busy ? "同步中…" : "立即同步"; }
  }
  function refreshAfterSync(res) {
    if (res && res.ok && res.changed && ["today", "checkin", "seq"].indexOf(state.view) >= 0) render();
  }
  // credOverride lets the connect button try a token before saving it.
  function cloudSync(credOverride) {
    if (!CS) return Promise.resolve({ ok: false, error: "同步模块未加载" });
    var cred = credOverride || readSync();
    if (!cred || !cred.token) return Promise.resolve({ ok: false, skipped: true });
    if (syncState.busy) { syncState.again = true; return syncState.promise || Promise.resolve({ ok: false, busy: true }); }
    syncState.busy = true; syncState.msg = "正在同步…"; syncState.ok = false;
    updateSyncStatus(); updateSyncButtons();
    var base = cred.start === PLAN.start && cred.lastSynced && typeof cred.lastSynced === "object" ? cred.lastSynced : null;
    var snapshot = cleanMap(readLocal());
    syncState.promise = CS.sync({ token: cred.token, repo: SYNC_REPO, file: SYNC_FILE, local: snapshot, base: base, start: PLAN.start, message: "sync " + nowStamp() })
      .then(function (r) {
        var cur = cleanMap(readLocal()), stamp = nowStamp();
        var localChanged = !CS.same(cur, snapshot);
        var next = localChanged ? CS.mergeMaps(r.days, cur) : r.days;
        writeSync({ token: cred.token, start: PLAN.start, lastSynced: r.days, lastAt: stamp });
        writeLocal(next);
        syncState.msg = r.pushed ? "已同步到云端（" + Object.keys(r.days).length + " 天）" : "已与云端一致（" + Object.keys(r.days).length + " 天）";
        syncState.ok = true;
        if (localChanged) syncState.again = true;
        return { ok: true, pushed: r.pushed, days: r.days, changed: !CS.same(snapshot, next) };
      }, function (e) {
        syncState.msg = e && e.message ? e.message : "同步失败";
        syncState.ok = false;
        return { ok: false, error: syncState.msg };
      })
      .then(function (res) {
        syncState.busy = false;
        updateSyncStatus(); updateSyncButtons();
        if (syncState.again && res.ok) { syncState.again = false; cloudSync(); }
        return res;
      });
    return syncState.promise;
  }
  function syncPanel() {
    var cred = readSync();
    if (!cred) {
      return '<p class="note">打卡记录目前只存在这个浏览器里。连接私有仓库后，打卡会自动同步到 <b>' + esc(SYNC_REPO) + "</b>，换设备、换浏览器也能看到；首次连接会把本浏览器已有的记录合并上去。</p>" +
        '<details class="fold" id="sync-box"><summary>连接云端私有仓库</summary><div class="sync-box">' +
        '<ol class="sync-steps"><li>打开 <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub 新建 Fine-grained token</a>，名称随意（如 study-plan）。</li>' +
        "<li>Repository access 选 <b>Only select repositories</b> → <b>" + esc(SYNC_REPO) + "</b>。</li>" +
        "<li>Permissions → Repository permissions → <b>Contents: Read and write</b>，其余留空。</li>" +
        "<li>生成后把令牌粘贴到下面。令牌只保存在本浏览器，不会写进公开站点仓库；随时可在 GitHub 撤销，或点「断开连接」清除。</li></ol>" +
        '<input class="search" id="sync-token" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" aria-label="私有仓库令牌">' +
        '<div class="btn-row"><button class="btn sm primary" type="button" data-act="sync-connect">连接并同步</button></div>' +
        '<p class="note">连接前建议点下方「导出本地记录」留一份备份。</p>' +
        '<p class="ioerr" id="sync-status" role="status"></p></div></details>';
    }
    return '<p class="note">已连接私有仓库 <b>' + esc(SYNC_REPO) + "</b>，云端记录 <b>" + syncCount() + "</b> 天。打卡与撤销会自动写回云端。</p>" +
      '<div class="btn-row"><button class="btn sm" type="button" data-act="sync-now">立即同步</button><button class="btn sm" type="button" data-act="sync-disconnect">断开连接</button></div>' +
      '<p class="ioerr" id="sync-status" role="status"></p>';
  }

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

  /* ---------- shared pieces ---------- */
  function fig(label, num) { return "<div><dt>" + label + "</dt><dd>" + num + "<span>天</span></dd></div>"; }
  function figNums() {
    return Array.prototype.map.call(document.querySelectorAll(".progress-head .figs dd"), function (d) {
      return parseInt(d.firstChild && d.firstChild.nodeValue, 10) || 0;
    });
  }
  // 打卡后数字滚动到新值；保留 <dd> 里的「天」字节点。
  function countFigs(from, to) {
    if (reducedMotion()) return;
    var dds = document.querySelectorAll(".progress-head .figs dd");
    var t0 = performance.now(), dur = 620;
    Array.prototype.forEach.call(dds, function (dd, i) {
      var a = from[i] || 0, b = to[i] || 0;
      if (a === b || !dd.firstChild) return;
      function step(now) {
        var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        dd.firstChild.nodeValue = String(Math.round(a + (b - a) * e));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }
  // 打卡按钮处散出一圈纸屑，纯 WAAPI，不引第三方库。
  function burst(rect, count) {
    if (reducedMotion() || typeof Element.prototype.animate !== "function") return;
    var host = document.createElement("div");
    host.className = "burst"; host.setAttribute("aria-hidden", "true");
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var colors = ["var(--accent)", "var(--green)", "#e0a100", "#d9622b", "#7c5cd6"];
    for (var i = 0; i < count; i++) {
      var p = document.createElement("i");
      p.style.left = cx + "px"; p.style.top = cy + "px";
      p.style.background = colors[i % colors.length];
      host.appendChild(p);
      var ang = Math.PI * 2 * i / count + (Math.random() - .5) * .5;
      var dist = 70 + Math.random() * 90;
      var dx = Math.round(Math.cos(ang) * dist), dy = Math.round(Math.sin(ang) * dist - 40);
      var rot = Math.round((Math.random() - .5) * 540);
      var dur = 720 + Math.random() * 280;
      p.animate([
        { transform: "translate(-50%,-50%) scale(.4) rotate(0deg)", opacity: 1 },
        { transform: "translate(calc(-50% + " + Math.round(dx * .7) + "px), calc(-50% + " + Math.round(dy * .7) + "px)) scale(1) rotate(" + Math.round(rot * .5) + "deg)", opacity: 1, offset: .5 },
        { transform: "translate(calc(-50% + " + dx + "px), calc(-50% + " + (dy + 70) + "px)) scale(.7) rotate(" + rot + "deg)", opacity: 0 }
      ], { duration: dur, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
    }
    document.body.appendChild(host);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 1300);
  }

  // 稿纸格：一天一格，一列一周（周一到周日）。
  // o.tint 按主题上色；o.head 列头用周次（week）还是月份（month）；o.attr 是格子上的跳转属性；o.sel 是正在看的第 N 天。
  function dayGrid(o) {
    var t = todayIso(), start = PLAN.start, end = isoOfN(PLAN.cycle), dates = allDates();
    if (o.head === "month" && t > end) end = t;
    if (o.head === "month" && dates.length && dates[dates.length - 1] > end) end = dates[dates.length - 1];
    var gridStart = addIso(start, -((wdIso(start) + 6) % 7)), gridEnd = addIso(end, (7 - wdIso(end)) % 7);
    var weeks = Math.round((utc(gridEnd) - utc(gridStart)) / DAY + 1) / 7;
    var head = "", cells = "", lastM = -1;
    for (var w = 0; w < weeks; w++) {
      var lbl = "";
      if (o.head === "month") { var m = +addIso(gridStart, w * 7).slice(5, 7); if (m !== lastM) lbl = m + " 月"; lastM = m; }
      else { var sn = nOf(addIso(gridStart, w * 7 + 6)); if (sn >= 1) lbl = PLAN.days[Math.min(sn, PLAN.cycle) - 1].week; }
      head += "<span>" + lbl + "</span>";
    }
    for (var i = 0; i < weeks * 7; i++) {
      var iso = addIso(gridStart, i);
      if (iso < start || iso > end) { cells += '<span class="sq off"></span>'; continue; }
      var n = nOf(iso), d = dayOf(n), lv = levelOf(iso), sun = wdIso(iso) === 0;
      var cls = "sq" + (lv ? " l" + lv : "") + (iso === t ? " today" : "") + (n === o.sel && iso !== t ? " sel" : "") + (sun ? " sun" : "") + (o.tint ? " tint" + (isRev(d.mod) ? " rev" : "") : "");
      var tip = md(iso) + " 周" + WD[wdIso(iso)] + "，第 " + n + " 天，" + d.mod + (lv === 2 ? "，完整打卡" : lv === 1 ? "，最低标准" : iso > t ? "" : iso === t ? "，今天还没打卡" : sun ? "，周日未打卡（不断连续）" : "，未打卡");
      cells += '<button type="button" class="' + cls + '"' + (o.tint ? ' style="' + gc(d.mod) + '"' : "") + " " + o.attr + '="' + n + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"></button>';
    }
    return '<div class="grid90" style="--weeks:' + weeks + '"><div class="g-cols' + (o.head === "month" ? " months" : "") + '" aria-hidden="true">' + head + '</div><div class="g-rows" aria-hidden="true"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div><div class="g-cells">' + cells + "</div></div>";
  }
  function groupKeys() {
    return Object.keys(GNAME).map(function (k) { return '<li><i class="tint" style="--gc:' + GCOL[k] + '"></i>' + GNAME[k] + "</li>"; }).join("") + (legacy ? '<li><i class="rev"></i>贴简历复习</li>' : "");
  }
  var MARK_KEYS = '<li><i class="today"></i>今天</li><li><i class="l2"></i>完整打卡</li><li><i class="l1"></i>最低标准</li>';

  /* ---------- 今天 ---------- */
  function reviewText(n) {
    var d = dayOf(n);
    if (n <= PLAN.cycle) return d.reviewText;
    var prev = dayOf(n - 1);
    return prev.type === "sun" ? "复习昨天的周日复盘要点：" + prev.sun : "复习昨天：" + prev.bagu + "；" + prev.algo.raw;
  }

  // The school hands off a completion date only, never its answers or notes.
  function passedLab(iso) {
    try { return sessionStorage.getItem('studyplan.lab.passed') === iso; }
    catch (e) { return false; }
  }
  function punchPanel(n, isToday) {
    var iso = isoOfN(n), lv = levelOf(iso), sun = dayOf(n).type === "sun";
    if (override) return '<section class="sheet punch"><p class="note">预览模式（?today=' + esc(override) + "），不能打卡。</p></section>";
    if (!isToday) return "";
    var local = readLocal()[iso];
    var status = lv === 2 ? tick(2, true) + "今天已完整打卡" : lv === 1 ? tick(1, true) + "今天已按最低标准" : "今日待打卡";
    var btns = "";
    const practice = !legacy && !sun ? CodePractice.open(iso,dayOf(n),false) : null;
    const level = practice && !passedLab(iso) ? practice.level : 2;
    const ready = level === 2;
    if (lv < 2 && !ready) {
      const step = practice.pending;
      btns += '<button class="btn sm" data-step="'+step+'">'+['先做预测题','','继续改码实验','继续独立验收','写下复盘'][step]+' →</button>';
    }
    if (lv < 2 && ready) btns += '<button class="btn green big" type="button" data-act="full">' + (sun ? "完成复盘打卡" : "完成打卡") + "</button>";
    if (!sun && lv < 1 && level >= 1) btns += '<button class="btn" type="button" data-act="min">最低标准</button>';
    if (local) btns += '<button class="btn sm" type="button" data-act="undo">撤销今天的打卡</button>';
    var note = (sun ? "" : legacy ? "最低标准：复习 + 八股或算法任选一项。" : "最低标准：完成原题预测并运行核对。") + (readSync() ? "网页打卡会同步到私有云端仓库。" : "网页打卡仅存本机，可在「打卡日历」连接云端同步。");
    if (!ready && lv < 2) note = '完整打卡：核对原题和变式，完成自评，写下复盘。' + note;
    if (REPO[iso] && !local) note += "这一天的记录已同步到仓库，要撤销请在聊天里说。";
    return '<section class="sheet punch" aria-label="今天的打卡"><div class="punch-row"><p class="punch-state">' + status + '</p><div class="btn-row">' + btns + '</div></div><p class="note">' + note + "</p></section>";
  }

  /* 飞行手记：书签只表示阅读位置，不能据此推断已完成。 */
  var NODE_ICONS = {
    review: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 17 6-6-6-6M12 19h8"/></svg>',
    verify: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
  };
  function learningTrail(count) {
    var path = count === 5 ? 'M80 48 C133 48 187 32 240 32 S347 48 400 48 S507 32 560 32 S667 48 720 48'
      : 'M100 48 C158 53 205 4 300 32 S414 78 500 48 C582 17 634 24 700 32';
    return '<svg class="trail" viewBox="0 0 800 80" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="' + path + '"/></svg>';
  }
  var PLANE = `<svg class="plane" viewBox="0 0 76 64" aria-hidden="true" focusable="false">
    <path d="M5 23 71 5 46 58 32 37 23 49 22 32Z" fill="var(--plane-paper)"/>
    <path d="m5 23 66-18-49 27Z" fill="#93b8ff"/>
    <path d="M22 32 71 5 26 35l-3 14Z" fill="#3151c5"/>
    <path d="m23 49 3-14 7 3Z" fill="#1c348f"/>
    <path d="M26 35 71 5 46 58Z" fill="#5276ef"/>
    <path d="M5 23 71 5 46 58 30 40l-7 9-1-17Z M22 32 71 5 26 35l4 5 M26 35l-3 14" fill="none" stroke="var(--plane-edge)" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="m43 30 14-12" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  function lead(s) { return String(s).split(/[：:，,；;（(]/)[0].trim(); }

  function learningPath(items, active) {
    var single = items.length === 1;
    var icons = single ? ['sun'] : legacy ? ['review', 'book', 'code', 'terminal'] : ['review', 'book', 'code', 'verify', 'terminal'];
    var labels = single ? ['周日复盘'] : legacy ? ['复习', '面试八股', '算法', '项目与 AI'] : ['预测', '原理', '改码', '验收', '复盘'];
    var steps = items.map(function (task, i) {
      var minutes = task[2] + ' 分钟';
      var title = esc(labels[i] + ' · ' + task[1] + '，' + minutes);
      return '<li><button class="step node" type="button" data-step="' + i + '" aria-controls="reading" aria-pressed="' + (i === active) + '" title="' + title + '" aria-label="' + title + '">' +
        '<span class="disc">' + NODE_ICONS[icons[i]] + (i === active ? PLANE : '') + '</span>' +
        '<span class="label"><b>' + labels[i] + '</b><small>' + minutes + '</small></span></button></li>';
    });
    return '<section class="path' + (single ? ' single' : '') + '" aria-label="今日学习路径">' + (single ? '' : learningTrail(items.length)) + '<ol class="steps">' + steps.join('') + '</ol></section>';
  }

  // Move the same SVG between real layout anchors. Interrupt a flight at its
  // current screen position, including on a rapid reversal or resize.
  var flight;
  function cancelFlight() {
    if (flight) flight.cancel();
    flight = null;
  }
  if (window.matchMedia) matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', cancelFlight);
  function moveBookmark(path, index) {
    var steps = path.querySelectorAll('.node');
    var plane = path.querySelector('.plane');
    var target = steps[index].querySelector('.disc');
    if (plane.parentElement === target) return;
    var from = plane.getBoundingClientRect();
    cancelFlight();
    steps.forEach(function (step, i) { step.setAttribute('aria-pressed', String(i === index)); });
    target.appendChild(plane);
    if (reducedMotion() || !plane.animate || !from.width) return;
    var to = plane.getBoundingClientRect();
    var x = from.left - to.left, y = from.top - to.top;
    var direction = Math.sign(-x);
    flight = plane.animate([
      { transform: `translate(${x}px,${y}px) rotate(${-7*direction}deg)` },
      { transform: `translate(${x*.45}px,-22px) rotate(${8*direction}deg)`, offset:.53 },
      { transform: 'translate(0,1px) rotate(2deg)', offset:.87 },
      { transform: 'none' }
    ], {duration:Math.min(360,240+Math.abs(x)*.22),easing:'cubic-bezier(.25,.68,.34,1)'});
  }

  function tasks(n) {
    var d = dayOf(n);
    if (d.type === 'sun') return [['周日复盘', d.sun, PLAN.minutes.sun]];
    if (!legacy) return InfraCourse.tasks(d,PLAN.days);
    return [
      ['昨日复习', reviewText(n).replace(/^复习昨天[^：]*：(?:回顾：)?/, ''), 5],
      ['面试八股 · ' + d.mod, d.bagu, 15],
      ['算法练习', d.algo.id + '. ' + d.algo.title, 20],
      ['项目与 AI', d.micro, 5]
    ];
  }
  // Keep the active lesson and animation mounted while changing the reading layout.
  var sizeKey = 'studyplan.readingSize', fontSize = 17;
  try {
    var savedSize = Number(localStorage.getItem(sizeKey));
    if (Number.isInteger(savedSize) && savedSize >= 15 && savedSize <= 23) fontSize = savedSize;
  } catch (e) {}
  function syncReading() {
    var tools = $app.querySelector('.read-tools');
    if (!tools) return;
    document.documentElement.style.setProperty('--reading-size', fontSize + 'px');
    var frame = document.getElementById('nw-iframe');
    if (frame && frame.contentDocument) frame.contentDocument.documentElement.style.setProperty('--reading-size', fontSize + 'px');
    tools.querySelector('[data-read="smaller"]').disabled = fontSize <= 15;
    tools.querySelector('[data-read="larger"]').disabled = fontSize >= 23;
    tools.querySelector('[data-read="reset"]').textContent = fontSize;
    var focus = document.body.classList.contains('reading-only');
    var btn = tools.querySelector('[data-read="focus"]');
    btn.setAttribute('aria-pressed', String(focus));
    btn.title = focus ? '退出专注阅读（Esc）' : '专注阅读';
    btn.setAttribute('aria-label', btn.title);
    btn.querySelector('path').setAttribute('d', focus ? 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6' : 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6');
  }
  function mountReading() {
    CodePractice.stop();
    if (!legacy) {
      InfraCourse.mount($app);
      const desk = $app.querySelector('.desk[data-n]');
      if (desk) {
        const n = Number(desk.dataset.n), d = dayOf(n);
        if (d.type === 'study') {
          const session = CodePractice.open(isoOfN(n),d,!!override);
          let step = session.pending;
          CodePractice.mount(desk,d,session,function () {
            if (session.pending === step) return;
            step = session.pending;
            const el = $app.querySelector('.punch');
            if (el) el.outerHTML = punchPanel(n,isoOfN(n)===todayIso());
          });
        }
      }
    }
    var bar = $app.querySelector('#reading .panel-title, .nw-read-bar');
    if (!bar) return;
    bar.insertAdjacentHTML('beforeend', '<div class="read-tools" role="group" aria-label="阅读设置">' +
      '<button data-read="smaller" aria-label="缩小字号" title="缩小字号">A−</button>' +
      '<button data-read="reset" aria-label="恢复默认字号 17" title="恢复默认字号 17"></button>' +
      '<button data-read="larger" aria-label="放大字号" title="放大字号">A+</button>' +
      '<button data-read="focus"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg></button></div>');
    syncReading();
  }
  function toggleReading() {
    var enabled = document.body.classList.toggle('reading-only');
    syncReading();
    var reader = document.getElementById('reading');
    if (reader && !enabled && matchMedia('(max-width:960px)').matches) reader.scrollIntoView({block:'start',behavior:'instant'});
    else if (reader) window.scrollTo({top:0,behavior:'instant'});
  }
  $app.addEventListener('load', function(e){if (e.target.id === 'nw-iframe') syncReading();}, true);
  $app.addEventListener('click', function(e){
    var button = e.target.closest('[data-read]');
    if (!button) return;
    var action = button.dataset.read;
    if (action === 'focus') { toggleReading(); return; }
    fontSize = action === 'reset' ? 17 : fontSize + (action === 'larger' ? 1 : -1);
    syncReading();
    try { localStorage.setItem(sizeKey,String(fontSize)); } catch(e) {}
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && document.body.classList.contains('reading-only')) toggleReading();
  });

  function detail(n, i) {
    var d = dayOf(n), item = tasks(n)[i], L = legacy ? lcontent(n) || {} : null, body = '';
    if (!legacy) {
      body = InfraCourse.detail(d,i,PLAN.days,esc,hiCode);
      if (i === 2 && [29,30,33,42,47].indexOf(d.lessonId) >= 0) {
        body += '<p>' + labLink('', '进阶：用四关实验检验过滤与召回率 →') + '</p>';
      }
    }
    else if (d.type === 'sun') body = sundayBody(n);
    else if (i === 0) body = '<p>先合上笔记，试着用自己的话讲一遍。再对照昨天的内容，找出一个没讲清楚的地方。</p>' + (n > 1 ? '<a class="btn sm" href="#day/' + (n - 1) + '">查看昨天的任务 ↗</a>' : '');
    else if (i === 1) body = L.bagu ? baguBody(L.bagu, d.lessonId) : '<p>用一个例子解释原理，再说明适用场景和局限。详细讲解待补充。</p>';
    else if (i === 2) {
      var a = d.algo;
      body = '<p class="tags"><span class="diff ' + a.diff + '">' + DIFF[a.diff] + '</span> ' + kindTag(a) + (a.solved ? ' · 已通过' : '') + '</p><p>' + (a.kind === 'redo' ? '先不看旧代码，限时 15 分钟重写，再对照题解。' : '先独立思考 10 分钟，再对照思路和边界条件。') + '</p><a class="btn sm primary" href="' + esc(a.url) + '" target="_blank" rel="noopener">去 LeetCode 做题 ↗</a>' + algoBody(a);
    } else body = L.micro ? microBody(L.micro) : '<p>试着用一分钟说明做法、取舍和验证方式。详细讲解待补充。</p>';
    return '<div class="panel-title">' + esc(item[0]) + '<span>' + item[2] + ' 分钟</span></div><article class="lcard"><h2>' + esc(item[1]) + '</h2>' + body + (i < tasks(n).length - 1 ? '<button class="btn sm advance" data-step="' + (i+1) + '">下一项 · ' + esc(tasks(n)[i+1][0]) + ' →</button>' : '') + '</article>';
  }
  // Optional link only: the main page never reads answers or loads the school modules.
  var schoolDismissed = '';
  function trackQuery(backend) {
    var q = new URLSearchParams();
    if (override) q.set('today',override);
    if (backend) q.set('track','backend');
    return q.size ? '?' + q : '';
  }
  function labLink(topic, text) {
    var params = new URLSearchParams();
    if (override) params.set('today',override);
    if (topic) params.set('topic',topic);
    return '<a href="school/challenge.html' + (params.size ? '?' + esc(params.toString()) : '') + '">' + text + '</a>';
  }
  function labEntry() {
    return '<div class="school-entry">' + labLink('', '向量检索进阶实验 <span>四关验收 →</span>') + '</div>';
  }
  function schoolEntry(date) {
    if (!override) {
      if (schoolDismissed === date) return '';
      try { if (localStorage.getItem('studyplan.school.hide') === date) return ''; } catch (e) {}
    }
    return '<div class="school-entry"><a href="school/' + esc(trackQuery(legacy)) + '">技能复测 <span>选做 · 每日最多 ' + (wdIso(date) === 0 ? 1 : 2) + ' 题 →</span></a>' +
      '<button type="button" data-act="hide-school" aria-label="今天隐藏技能复测入口" title="今天隐藏">×</button></div>';
  }
  function viewToday() {
    var t = todayIso(), n = state.day || Math.max(1,nOf(t)), d = dayOf(n), iso = isoOfN(n), isToday = iso === t;
    var items = tasks(n), active = items.length === 1 ? 0 : state.step, sun = d.type === "sun";
    var topic = d.mod;
    if (legacy && !sun) topic = d.mod.replace(/^复习·/, "") + "：" + lead(d.bagu);
    var title = isToday ? (sun ? "今天复盘这一周" : "今天学 " + topic) : "第 " + n + " 天 · " + topic;
    if (!legacy && !sun && isToday) title = d.title;
    var pct = Math.round((active + 1) / items.length * 100);
    var h = '<div class="topbar"><button class="icon-btn" type="button" data-act="prev" aria-label="前一天" title="前一天"' + (n <= 1 ? ' disabled' : '') + '><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>' +
      '<div class="progress" role="progressbar" aria-label="当前学习位置" aria-valuemin="0" aria-valuemax="' + items.length + '" aria-valuenow="' + (active + 1) + '"><i style="width:' + pct + '%"></i></div>' +
      '<span class="count">' + (active + 1) + " / " + items.length + '</span>' +
      '<button class="icon-btn" type="button" data-act="next" aria-label="后一天" title="后一天"' + (n >= MAX_DAY ? ' disabled' : '') + '><svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button></div>';
    h += '<header class="day-head"><div class="chip-row"><span class="chip">第 ' + n + ' 天 · 周' + WD[wdIso(iso)] + '</span>' + (!isToday ? '<button class="btn sm" type="button" data-act="today">回到今天</button>' : '') + '</div><h1>' + esc(title) + '</h1><p class="lede">' + iso.slice(0,4) + ' 年 ' + md(iso) + (roundOf(n) > 1 ? ' · 第 ' + roundOf(n) + ' 轮' : '') + '</p></header>';
    h += '<div class="desk" data-n="' + n + '">' + learningPath(items, active) +
      '<section id="reading" aria-label="任务详情" tabindex="-1">' + detail(n, active) + '</section><div class="today-foot">' + punchPanel(n, isToday) + (isToday && !legacy && !sun ? labEntry() : '') + (isToday && n >= (legacy ? 21 : 23) ? schoolEntry(t) : '') + (window.NewsTab ? NewsTab.todayCard(iso, isToday) : '') + '</div></div>';
    h += '<div class="progress-head"><h2 class="sec">90 天学习进度</h2><dl class="figs">' + fig('连续打卡', streaks(t).cur) + fig('累计打卡', totals().total) + '</dl></div><section class="overview" aria-label="90 天总览">' + dayGrid({tint:true,head:'week',attr:'data-day',sel:n}) + '<ul class="keys">' + groupKeys() + MARK_KEYS + (!isToday ? '<li><i class="sel"></i>正在查看</li>' : '') + '</ul><div class="overview-act"><span class="jump"><input id="jump" type="number" min="1" max="' + MAX_DAY + '" inputmode="numeric" placeholder="跳到第几天" aria-label="跳到第几天"><button class="btn sm" type="button" data-act="jump">跳转</button></span></div></section>';
    return h;
  }
  function updatePathProgress(index, total) {
    var bar = $app.querySelector(".topbar .progress"), cnt = $app.querySelector(".topbar .count");
    if (bar) {
      var fill = bar.querySelector("i");
      if (fill) fill.style.width = Math.round((index + 1) / total * 100) + "%";
      bar.setAttribute("aria-valuenow", index + 1);
    }
    if (cnt) {
      cnt.textContent = (index + 1) + " / " + total;
      cnt.classList.remove("bump"); void cnt.offsetWidth; cnt.classList.add("bump");
      clearTimeout(cnt._bumpT);
      cnt._bumpT = setTimeout(function () { cnt.classList.remove("bump"); }, 420);
    }
  }
  function selectStep(index) {
    var reader = document.getElementById('reading');
    var desk = reader.closest('.desk');
    var n = +desk.dataset.n;
    var path = desk.querySelector('.path');
    state.step = index;
    moveBookmark(path, index);
    updatePathProgress(index, path.querySelectorAll('.step').length);
    reader.innerHTML = detail(n,index);
    mountReading();
    reader.scrollTop = 0;
    if (HAS_SA) { SA.cleanup(); SA.mountAll(reader); }
    reader.focus({preventScroll:true});
    reader.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }

  /* ---------- 打卡 ---------- */
  function viewCheckin() {
    var t = todayIso(), st = streaks(t), tot = totals(), nl = Object.keys(readLocal()).length;
    var h = '<header class="page-head"><h1>打卡日历</h1><p class="lede">周日也算一天，漏掉的周日不会断开连续打卡。今天还没打卡不算断。</p></header>';
    h += '<dl class="figs wide">' + fig("当前连续", st.cur) + fig("最长连续", st.best) + fig("累计打卡", tot.total) + fig("其中完整打卡", tot.full) + "</dl>";
    h += '<section class="overview" aria-label="打卡日历">' + dayGrid({ head: "month", attr: "data-day" }) + '<ul class="keys">' + MARK_KEYS + '<li><i class="sun"></i>周日，漏了不断连续</li></ul><div class="overview-act"><span class="note">一列是一周，从周一到周日。点格子打开那一天的任务。</span></div></section>';
    h += '<h2 class="sec">同步状态</h2><p>本浏览器记录 <b>' + nl + "</b> 天" + (readSync() ? "，云端记录 <b>" + syncCount() + "</b> 天" : "") + "。" + (REPO_OK ? "" : "旧版仓库记录读取失败，刷新页面再试。") + "</p>";
    h += syncPanel();
    h += '<details class="fold" id="io-box"><summary>导出或导入本浏览器的打卡</summary><div><p class="note">换浏览器时可在这里导入；连接云端私有仓库后会自动同步，不必再手动搬运。</p><textarea class="io" id="io" spellcheck="false" aria-label="打卡 JSON"></textarea><div class="btn-row"><button class="btn sm" data-act="export" type="button">导出本地记录</button><button class="btn sm" data-act="copy" type="button">复制</button><button class="btn sm primary" data-act="import" type="button">导入并合并</button></div><p class="ioerr" id="ioerr" role="status"></p></div></details>';
    return h;
  }

  /* ---------- 90 天 ---------- */
  function viewSeq() {
    var t = todayIso(), tn = nOf(t), S = PLAN.stats, M = PLAN.minutes, cur = tn >= 1 ? seqOf(tn) : 0;
    var h = !legacy ? '<header class="page-head"><h1>向量数据库与 AI Infra</h1><p class="lede">第 1 天从照片与向量开始，第 23 天进入向量数据库毕设。每天 45 分钟，周日 10 分钟。打卡按日期保留，不代表新课程已完成。</p></header>' + InfraCourse.road() : '<header class="page-head"><h1>' + PLAN.cycle + ' 天学习序列</h1><p class="lede">' + S.studyDays + " 个学习日，每天 " + M.study + " 分钟；" + S.sundays + " 个周日只做 " + M.sun + " 分钟复盘。一共 " + S.p0 + " 个 P0 八股点，算法 " + S.algoNew + " 道新题、" + S.algoRedo + " 道限时重写、" + S.algoAgain + " 道重做。第 " + (PLAN.cycle + 1) + " 天起从头再来一轮。</p></header>";
    h += '<section class="overview" aria-label="' + PLAN.cycle + ' 天总览">' + dayGrid({ tint: true, head: "week", attr: "data-goto" }) + '<ul class="keys">' + groupKeys() + MARK_KEYS + '</ul><div class="overview-act">' + (cur ? '<button class="btn sm" type="button" data-goto="' + cur + '">跳到今天</button>' : "") + '<span class="note">一列是一周，从周一到周日。点格子跳到那一天；点下面任意一天打开当天任务。</span></div></section>';
    var weeks = [], by = {};
    PLAN.days.forEach(function (d) { if (!by[d.week]) { by[d.week] = []; weeks.push(d.week); } by[d.week].push(d); });
    weeks.forEach(function (w) {
      var ds = by[w], mods = [];
      ds.forEach(function (d) { if (d.type !== "sun" && mods.indexOf(d.mod) < 0) mods.push(d.mod); });
      var allRev = mods.length && mods.every(isRev);
      var topic = allRev ? "复习：" + mods.map(function (m) { return m.replace(/^复习·/, ""); }).join("、") : mods.join("、");
      h += '<section class="wk"><h2 class="wk-h" id="w-' + w + '">第 ' + w + " 周<span>" + md(ds[0].date) + " – " + md(ds[ds.length - 1].date) + "</span><span>" + esc(topic) + '</span></h2><ol class="days">';
      ds.forEach(function (d) {
        var lv = levelOf(d.date), now = d.n === cur, sun = d.type === "sun";
        h += '<li class="day' + (sun ? " sun" : "") + (now ? " today" : "") + '" id="d-' + d.n + '" data-day="' + d.n + '" style="' + gc(d.mod) + '">' +
          '<a class="day-when" href="#day/' + d.n + '"><b>' + d.date.slice(5).replace("-", "/") + tick(lv) + "</b>" + (now && d.date === t ? '<span class="now">今天</span>' : "<span>" + d.wd + "</span>") + "<span>第 " + d.n + " 天</span></a>";
        if (sun) h += '<div class="day-bagu">' + modTag(d.mod) + "<p>" + esc(d.sun) + "</p></div>";
        else if (!legacy) h += '<div class="day-bagu">' + modTag(d.mod) + '<p>' + esc(d.title) + '</p></div><div class="day-algo"><span class="lbl">自测</span>' + esc(d.ask) + '</div><div class="day-micro"><span class="lbl">交付</span>' + esc(d.output.replace(/^5\s*分钟[：:]\s*/,'')) + '</div>';
        else h += '<div class="day-bagu">' + modTag(d.mod) + (dayAnimCount(d.n) ? ' <span class="kind">▶ ' + dayAnimCount(d.n) + " 个动图</span>" : "") + "<p>" + esc(d.bagu) + '</p></div><div class="day-algo"><span class="lbl">算法</span>' + algoLink(d.algo) + kindTag(d.algo) + '</div><div class="day-micro"><span class="lbl">小点</span>' + esc(d.micro) + "</div>";
        h += "</li>";
      });
      h += "</ol></section>";
    });
    return h;
  }

  /* ---------- 八股 ---------- */
  function viewP0() {
    var groups = [], by = {}, idx = 0;
    PLAN.days.forEach(function (d) {
      if (d.type !== "study" || isRev(d.mod)) return;
      if (!by[d.mod]) { by[d.mod] = []; groups.push(d.mod); }
      by[d.mod].push({ d: d, i: ++idx });
    });
    if (!state.mod || (state.mod !== "all" && !by[state.mod])) state.mod = "all";
    var h = !legacy ? '<header class="page-head"><h1>实验目录</h1><p class="lede">' + idx + ' 个可运行的 Python 小实验。按主题查找，点标题打开课程；折叠项里是实验任务和验收标准。</p></header>' : '<header class="page-head"><h1>P0 八股</h1><p class="lede">只保留各模块最常考的 ' + PLAN.stats.p0 + " 个 P0 点，一天一个。点任意一条打开当天任务。</p></header>";
    h += '<p class="note">' + labLink('basics','基础实验 · 计网、操作系统、数据库等 →') + (legacy ? '' : '　' + labLink('', '向量检索进阶实验 →')) + '</p>';
    h += '<div class="filters" role="group" aria-label="按模块筛选"><button type="button" data-mod="all" aria-pressed="' + (state.mod === "all") + '"' + (state.mod === "all" ? ' class="on"' : "") + ">全部<span>" + idx + "</span></button>" + groups.map(function (g) {
      return '<button type="button" data-mod="' + esc(g) + '" aria-pressed="' + (state.mod === g) + '"' + (state.mod === g ? ' class="on"' : "") + ">" + esc(g) + "<span>" + by[g].length + "</span></button>";
    }).join("") + "</div>";
    groups.forEach(function (g) {
      if (state.mod !== "all" && state.mod !== g) return;
      var items = by[g], first = items[0].d.n, last = items[items.length - 1].d.n;
      h += '<section class="wk"><h2 class="wk-h">' + esc(g) + "<span>" + items.length + (legacy ? " 个 P0 点" : " 个实验") + "</span><span>第 " + (first === last ? first : first + "–" + last) + ' 天</span></h2><ol class="' + (legacy ? 'p0s' : 'infra-index') + '">';
      items.forEach(function (x) {
        if (!legacy) {
          const lesson = x.d;
          h += `<li><a href="#day/${lesson.n}"><span>第 ${lesson.n} 天</span>${esc(lesson.title)}</a><details><summary>实验与核对</summary><p>${esc(lesson.lab)}</p><p>${esc(lesson.check)}</p></details></li>`;
          return;
        }
        var d = x.d, Lb = LEARN.days[d.lessonId] && LEARN.days[d.lessonId].bagu, na = 0;
        if (Lb) Lb.points.forEach(function (p) { na += animIds(p.anim).length; });
        h += '<li class="p0" data-day="' + d.n + '" style="' + gc(d.mod) + '"><span class="p0-n">' + x.i + '</span><p class="p0-t">' + esc(d.bagu) + '</p><div class="p0-m"><a href="#day/' + d.n + '">第 ' + d.n + " 天</a>，" + md(d.date) + "<br>算法 " + esc(d.algo.id + ". " + d.algo.title) + " " + kindTag(d.algo) + (na ? ' <span class="kind">▶ ' + na + " 个动图</span>" : "") + "</div></li>";
        if (Lb && HAS_SA) h += '<li class="p0-x"><button class="btn sm" type="button" data-act="p0anim" data-n="' + d.n + '" aria-expanded="false">▶ 展开图解</button><div class="p0-anim" id="p0a-' + d.n + '" hidden></div></li>';
      });
      h += "</ol></section>";
    });
    if (legacy) h += '<h2 class="sec">以后加量再看</h2><details class="fold"><summary>P1、P2 方向，现在不用学</summary><div><dl class="later">' + PLAN.later.map(function (r) { return "<div><dt>" + esc(r.mod) + "</dt><dd>" + esc(r.items) + "</dd></div>"; }).join("") + "</dl></div></details>";
    return h;
  }

  /* ---------- 名词 ---------- */
  function glossMatch() {
    var q = state.q.trim().toLowerCase();
    var rows = state.quantGloss ? PLAN.glossary.filter(g => g.where === "量化入门") : PLAN.glossary;
    return rows.filter(function (g) { return !q || ([g.term,g.aliases,g.full,g.plain,g.example,g.where].join(" ")).toLowerCase().indexOf(q) >= 0; });
  }
  function glossRows(rows) {
    if (!rows.length) return '<tr><td colspan="3" class="muted">没有匹配的名词。试试英文缩写，或者更短的关键词。</td></tr>';
    return rows.map(function (g) { return "<tr><td>" + esc(g.term) + "</td><td>" + esc(g.plain) + "</td><td>" + esc(g.where) + "</td></tr>"; }).join("");
  }
  function viewGloss() {
    var h = state.quantGloss
      ? '<header class="page-head"><h1>量化入门 · 名词表</h1><p class="lede">点击虚线词查看英文全称和算例。<a href="#quant">返回课程</a> · <a href="#gloss">全部名词</a></p></header>'
      : '<header class="page-head"><h1>专业名词讲解表</h1><p class="lede">悬停虚线词查看释义，点击固定。可搜索中文、缩写和英文全称。共 ' + PLAN.glossary.length + " 条。</p></header>";
    h += '<input class="search" id="gq" type="search" placeholder="搜索名词，例如 ' + (state.quantGloss ? 'CVD' : 'HNSW') + '" value="' + esc(state.q) + '" aria-label="搜索名词">';
    h += '<table class="gloss"><thead><tr><th scope="col">名词</th><th scope="col">释义</th><th scope="col">主题</th></tr></thead><tbody id="gbody">' + glossRows(glossMatch()) + "</tbody></table>";
    return h;
  }

  /* ---------- 学习内容（assets/learn.js + 动图 assets/anims-*.js） ---------- */
  var LEARN = window.LEARN || { days: {}, algos: {}, refs: [] };
  var HAS_SA = !!window.SA;
  function animIds(a) { return a ? [].concat(a) : []; }
  function animHtml(a) { return HAS_SA ? animIds(a).map(function (id) { return '<div data-anim="' + esc(id) + '"></div>'; }).join("") : ""; }
  function lcontent(n) { return LEARN.days[dayOf(n).lessonId] || null; }
  function dayAnimCount(n) {
    var L = lcontent(n), d = dayOf(n), c = 0;
    if (L && L.bagu) L.bagu.points.forEach(function (p) { c += animIds(p.anim).length; });
    if (L && L.micro && L.micro.anim) c += animIds(L.micro.anim).length;
    if (d.type === "study" && LEARN.algos[d.algo.id]) c += animIds(LEARN.algos[d.algo.id].anim).length;
    return c;
  }
  function ltable(t) {
    return '<div class="tblwrap"><table class="ltable"><thead><tr>' + t.head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      t.rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return i === 0 ? "<th>" + c + "</th>" : "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  /* ---------- 核心代码小模块（数据在 assets/lesson-code.js） ---------- */
  var CODE_LANG = { go: "Go", c: "C", sql: "SQL", py: "Python", lua: "Lua", js: "JS", pseudo: "伪代码" };
  var CODE_KW = {
    go: "func var const type struct interface map chan go defer return if else for range switch case default select break continue package import nil true false make new len cap append string int int64 any error bool",
    c: "int void char long struct if else for while return break continue switch case default sizeof NULL static const typedef ssize_t errno",
    sql: "SELECT FROM WHERE AND OR NOT INSERT INTO VALUES UPDATE SET DELETE CREATE INDEX ON TABLE BEGIN COMMIT ROLLBACK PRAGMA ORDER BY DESC ASC LIMIT JOIN LEFT RIGHT INNER IS NULL FOR SESSION TRANSACTION ISOLATION LEVEL",
    py: "import from as def class async await return if elif else for while in not and or is None True False with try except finally raise pass lambda yield",
    lua: "local function end if then else elseif for while do return and or not nil true false",
    js: "function return if else for while const let var true false null new",
    pseudo: "if else for while return function on raise true false break continue in"
  };
  var CODE_COM = { go: "//", c: "//", sql: "--", py: "#", lua: "--", js: "//", pseudo: "//" };
  function hiCode(src, lang) {
    var kw = {}, list = (CODE_KW[lang] || CODE_KW.pseudo).split(" ");
    list.forEach(function (k) { kw[k] = 1; });
    var com = (CODE_COM[lang] || "//").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var str = lang === "sql" ? "'(?:[^']|'')*'" : lang === "py" ? "'[^']*'|\"[^\"]*\"" : "\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'";
    var re = new RegExp("(" + com + "[^\\n]*)|(" + str + ")|\\b(\\d+)\\b|([A-Za-z_][A-Za-z0-9_]*)", "g");
    var upper = lang === "sql";
    return String(src).split("\n").map(function (line) {
      var out = "", last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        out += esc(line.slice(last, m.index));
        if (m[1]) { out += '<span class="c-com">' + esc(m[1]) + "</span>"; last = line.length; break; }
        if (m[2]) out += '<span class="c-str">' + esc(m[2]) + "</span>";
        else if (m[3]) out += '<span class="c-num">' + esc(m[3]) + "</span>";
        else if (m[4]) out += (upper ? kw[m[4].toUpperCase()] : kw[m[4]]) ? '<span class="c-kw">' + esc(m[4]) + "</span>" : esc(m[4]);
        last = re.lastIndex;
      }
      if (last < line.length) out += esc(line.slice(last));
      return out;
    }).join("\n");
  }
  function codeMod(key) {
    var C = key != null && window.LEARN_CODE && window.LEARN_CODE[key];
    if (!C) return "";
    var h = '<section class="code-mod" aria-label="核心技术与核心代码">';
    if (C.tech && C.tech.length) {
      h += '<div class="cm-head"><span class="cm-k">核心技术</span><span class="cm-sub">' + C.tech.length + ' 个</span></div><ul class="tech-list">' +
        C.tech.map(function (t) { return "<li><b>" + esc(t[0]) + "</b><span>" + esc(t[1]) + "</span></li>"; }).join("") + "</ul>";
    }
    if (C.code && C.code.length) {
      h += '<div class="cm-head cm-head-code"><span class="cm-k">核心代码</span><span class="cm-sub">先看懂这几行，再看下面的要点</span></div>';
      C.code.forEach(function (c) {
        h += '<figure class="code-card"><figcaption class="code-head"><b>' + esc(c.t) + '</b><span class="code-lang">' + esc(CODE_LANG[c.lang] || c.lang) + '</span></figcaption><pre tabindex="0" aria-label="' + esc(c.t) + '"><code>' + hiCode(c.src, c.lang) + "</code></pre>" + (c.note ? '<p class="code-note">' + c.note + "</p>" : "") + "</figure>";
      });
    }
    return h + "</section>";
  }
  function baguBody(B, key) {
    var h = '<p>' + labLink(key, '先做本节四关实验 →') + '</p><div class="lone">' + B.one + "</div>" + codeMod(key);
    B.points.forEach(function (pt, i) {
      h += '<div class="kp"><h4><span class="kn">' + (i + 1) + "</span>" + esc(pt.h) + "</h4><ul>" + pt.li.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>" + animHtml(pt.anim) + "</div>";
    });
    if (B.table) h += '<div class="l-h">对比</div>' + ltable(B.table);
    if (B.qa && B.qa.length) h += '<div class="l-h">面试追问（先自己答，再点开）</div><div class="qa">' + B.qa.map(function (x) { return "<details><summary>" + esc(x.q) + "</summary><p>" + x.a + "</p></details>"; }).join("") + "</div>";
    if (B.pit && B.pit.length) h += '<div class="l-h">易错点</div><ul class="pit">' + B.pit.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
    if (B.terms && B.terms.length) h += '<div class="l-h">本节名词</div><div class="tblwrap"><table class="ltable"><thead><tr><th>名词</th><th>大白话</th></tr></thead><tbody>' + B.terms.map(function (t) { return "<tr><td><b>" + esc(t[0]) + "</b></td><td>" + esc(t[1]) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    return h;
  }
  function algoBody(a) {
    var A = LEARN.algos[a.id];
    if (!A) return '<p class="note">这道题的图解还在制作中。</p>';
    var h = '<div class="l-h">思路</div><ul>' + A.idea.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
    h += '<div class="cx">' + A.cx.map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</div>";
    h += animHtml(A.anim);
    if (A.pit && A.pit.length) h += '<div class="l-h">易错点</div><ul class="pit">' + A.pit.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
    return h;
  }
  function microBody(M) {
    var h = "";
    if (M.resume) h += '<div class="lone">这是简历项目的追问，答案要来自你自己的项目。建议按 <b>做法 → 为什么这样做 → 考虑过的替代方案与取舍 → 结果/数据</b> 四步，1 分钟内讲完，再准备一个被追问的细节。</div>';
    if (M.li) h += "<ul>" + M.li.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
    if (M.table) h += ltable(M.table);
    h += animHtml(M.anim);
    return h;
  }
  function sundayBody(n) {
    var h = '<div class="lone">周日只复盘：每个点用自己的话讲 1 句，讲不出来的点开当天动图再看一遍。</div>', any = false;
    for (var k = n - 6; k < n; k++) {
      if (k < 1) continue;
      var d = dayOf(k), L = lcontent(k);
      if (d.type !== "study") continue;
      any = true;
      var anims = [];
      if (L && L.bagu) L.bagu.points.forEach(function (p) { anims = anims.concat(animIds(p.anim)); });
      if (LEARN.algos[d.algo.id]) anims = anims.concat(animIds(LEARN.algos[d.algo.id].anim));
      h += '<div class="kp"><h4><span class="kn">第 ' + k + " 天</span>" + esc(d.bagu) + "</h4>" +
        (L && L.bagu && L.bagu.qa && L.bagu.qa[0] ? '<p style="margin:4px 0">自测：' + esc(L.bagu.qa[0].q) + "</p>" : "") +
        (anims.length && HAS_SA ? '<p class="note" style="margin:2px 0 6px">动图：' + anims.map(function (id) { return esc(SA.title(id)); }).join(" · ") + "</p>" : "") +
        '<div class="btn-row"><a class="btn sm" href="#day/' + k + '">打开第 ' + k + " 天 →</a><span class=\"kind\">算法 " + esc(d.algo.id + " " + d.algo.title) + "</span></div></div>";
    }
    return any ? h : "";
  }
  var VIEWS = {
    today: viewToday, checkin: viewCheckin, seq: viewSeq, p0: viewP0, gloss: viewGloss,
    quant: function () { return window.QuantCourse ? QuantCourse.view(state.lesson) : '<p class="loading">量化课程未加载，请刷新。</p>'; },
    news: function () { return window.NewsTab ? NewsTab.view(state.news) : '<p class="loading">资讯模块未加载。</p>'; }
  };
  function render() {
    if (!PLAN) return;
    cancelFlight();
    $app.dataset.view = state.view;
    $app.innerHTML = VIEWS[state.view]();
    if (legacy && ['today','seq','p0'].includes(state.view)) {
      $app.insertAdjacentHTML('afterbegin','<p class="note">旧版后端选修 · <a href="./' + esc(trackQuery(false)) + '#today">返回 AI Infra 主线 →</a></p>');
    }
    if (state.view === "quant" && window.QuantCourse) QuantCourse.mount($app);
    mountReading();
    updateSyncStatus();
    if (HAS_SA) SA.cleanup();
    var issue = state.news && NEWS.find(function(e){return e.id===state.news;});
    document.title = (issue ? issue.title : ($app.querySelector('h1') || $app).textContent.slice(0,30)) + ' · 学习计划';
    if (HAS_SA) SA.mountAll($app);
    Array.prototype.forEach.call(document.querySelectorAll("#tabs a"), function (a) {
      var on = a.getAttribute("data-v") === state.view;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    syncRail();
    var gq = document.getElementById("gq");
    if (gq) gq.addEventListener("input", function () { state.q = gq.value; document.getElementById("gbody").innerHTML = glossRows(glossMatch()); });
  }
  function go(view, day) {
    state.view = view; if (day != null) state.day = day;
    var h = view === "today" && state.day != null ? "#day/" + state.day : "#" + view;
    if (location.hash !== h) location.hash = h; else render();
  }
  // 当前位置随页面滑动。
  function syncRail(immediate) {
    var nav = document.getElementById("tabs");
    if (!nav) return;
    var ind = nav.querySelector(".rail-ind"), on = nav.querySelector("a.on");
    if (!ind || !on) return;
    var snap = immediate || !nav.classList.contains("rail-ready");
    if (snap) ind.style.transition = "none";
    ind.style.width = on.offsetWidth + "px";
    ind.style.height = on.offsetHeight + "px";
    ind.style.transform = "translate(" + on.offsetLeft + "px," + on.offsetTop + "px)";
    if (snap) { void ind.offsetWidth; ind.style.transition = ""; nav.classList.add("rail-ready"); }
  }
  window.addEventListener("resize", function () { syncRail(true); });
  var booted = false;
  function route() {
    var apply = function () {
      document.body.classList.remove('reading-only');
      var m = (location.hash || "#today").slice(1).split("/");
      if (legacy && m[0] === 'lesson') {
        var lesson = PLAN.days.find(function(d) { return d.lessonId === Number(m[1]); });
        if (lesson) m = ['day', String(lesson.n)];
      }
      if (m[0] === "day") m[0] = "today";
      state.step = legacy ? 1 : 0;
      state.view = Object.prototype.hasOwnProperty.call(VIEWS,m[0]) ? m[0] : "today";
      state.day = state.view === "today" && m[1] && /^\d+$/.test(m[1]) && +m[1] >= 1 && +m[1] <= MAX_DAY ? +m[1] : null;
      state.lesson = state.view === 'quant' ? m[1] : null;
      var quantGloss = state.view === 'gloss' && m[1] === 'quant';
      if (Boolean(state.quantGloss) !== quantGloss) state.q = '';
      state.quantGloss = quantGloss;
      state.news = state.view === "news" && m[1] && /^(daily|weekly)-\d{4}-\d{2}-\d{2}$/.test(m[1]) ? m[1] : null;
      render(); window.scrollTo({top:0,behavior:"instant"});
      // A lab return only moves focus. Never infer or write a check-in from the URL.
      if (m[0] === 'today' && m[1] === 'punch' && m[2] === todayIso() && !override) {
        var panel = $app.querySelector('.punch');
        if (panel) {
          panel.tabIndex = -1;
          panel.focus({preventScroll:true});
          panel.scrollIntoView({block:'center',behavior:'instant'});
        }
      }
    };
    if (booted && !reducedMotion() && document.startViewTransition) {
      try {
        var vt = document.startViewTransition(apply);
        // 连续快速切换时旧过渡会被跳过，ready 会 reject；吞掉，避免控制台报错。
        if (vt && vt.ready) vt.ready.catch(function () {});
        if (vt && vt.finished) vt.finished.catch(function () {});
        return;
      } catch (e) {}
    }
    booted = true;
    apply();
  }
  window.addEventListener("hashchange", route);

  function say(msg, ok) { var el = document.getElementById("ioerr"); if (el) { el.textContent = msg; el.classList.toggle("ok", !!ok); } }

  document.addEventListener("click", function (e) {
    if (e.target.closest("a")) return;
    var step = e.target.closest('[data-step]');
    if (step) { selectStep(+step.dataset.step); return; }
    var el = e.target.closest("[data-act],[data-goto],[data-day],[data-mod]");
    if (!el || !PLAN) return;
    if (el.hasAttribute("data-goto")) {
      var row = document.getElementById("d-" + el.getAttribute("data-goto"));
      if (row) { row.scrollIntoView({ block: "start" }); row.classList.remove("flash"); void row.offsetWidth; row.classList.add("flash"); }
      return;
    }
    var act = el.getAttribute("data-act");
    var cur = state.day != null ? state.day : Math.max(1, nOf(todayIso()));
    if (act) {
      var t = todayIso();

      if (act === 'hide-school') {
        if (!override) {
          schoolDismissed = t;
          try { localStorage.setItem('studyplan.school.hide', t); } catch (e) {}
        }
        el.closest('.school-entry').remove();
        return;
      }
      if (act === "p0anim") { toggleP0(el); return; }
      if (act === "sync-connect") {
        var tokEl = document.getElementById("sync-token");
        var tok = tokEl ? tokEl.value.trim() : "";
        if (!tok) { syncState.msg = "请先粘贴令牌。"; syncState.ok = false; updateSyncStatus(); return; }
        syncState.msg = ""; syncState.ok = false;
        cloudSync({ token: tok, lastSynced: null, lastAt: null }).then(function (res) {
          if (res.ok) render(); else updateSyncStatus();
        });
        return;
      }
      if (act === "sync-now") { cloudSync().then(refreshAfterSync); return; }
      if (act === "sync-disconnect") {
        writeSync(null); syncState.msg = ""; syncState.ok = false;
        render(); return;
      }
      if (act === "full" || act === "min" || act === "undo") {
        if (override) return;
        if (t !== currentDate || isoOfN(cur) !== t) { currentDate = t; render(); return; }
        if (!legacy && act !== 'undo' && dayOf(cur).type==='study' && !passedLab(t) &&
            CodePractice.open(t,dayOf(cur),false).level < RANK[act]) return;
        var oldFigs = figNums(), btnRect = el.getBoundingClientRect();
        try { if (act === 'undo') undo(t); else mark(t,act); }
        catch (err) { document.querySelector('.punch .note').textContent=err.message; return; }
        document.querySelector('.punch').outerHTML = punchPanel(cur,true);
        document.querySelector('.progress-head .figs').innerHTML = fig('连续打卡',streaks(t).cur)+fig('累计打卡',totals().total);
        document.querySelector('.grid90').outerHTML = dayGrid({tint:true,head:'week',attr:'data-day',sel:cur});
        countFigs(oldFigs, figNums());
        if (act !== 'undo') {
          var punchEl = document.querySelector('.punch');
          if (punchEl) punchEl.classList.add('celebrate');
          burst(btnRect, act === 'full' ? 16 : 10);
        }
        cloudSync().then(refreshAfterSync);
      }
      else if (act === "prev") go("today", Math.max(1, cur - 1));
      else if (act === "next") go("today", cur + 1);
      else if (act === "today") { state.day = null; go("today"); if (location.hash === "#today") render(); }
      else if (act === "jump") { var v = parseInt(document.getElementById("jump").value, 10); if (document.getElementById("jump").reportValidity() && v >= 1 && v <= MAX_DAY) go("today", v); }
      else if (act === "export") { document.getElementById("io").value = JSON.stringify({ note: "本浏览器的打卡记录", days: Object.keys(readLocal()).sort().map(function (k) { return { date: k, level: readLocal()[k] }; }) }, null, 1); say(""); }
      else if (act === "copy") {
        var ta = document.getElementById("io"); if (!ta.value) document.querySelector('[data-act="export"]').click();
        ta.select();
        if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(function(){say('已复制',true);},function(){say('复制失败，请手动复制选中的内容。');});
        else say('请手动复制选中的内容。');
      } else if (act === "import") doImport();
      return;
    }
    if (el.hasAttribute("data-mod")) { state.mod = el.getAttribute("data-mod"); render(); return; }
    if (el.hasAttribute("data-day")) { go("today", +el.getAttribute("data-day")); }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "jump") { var b = document.querySelector('[data-act="jump"]'); if (b) b.click(); }
  });

  function toggleP0(btn) {
    var n = +btn.getAttribute("data-n"), box = document.getElementById("p0a-" + n);
    if (!box) return;
    var open = box.hasAttribute("hidden");
    if (open) {
      if (!box.innerHTML) box.innerHTML = baguBody(lcontent(n).bagu, dayOf(n).lessonId) + '<p style="margin-top:12px"><a class="btn sm" href="#day/' + n + '">打开第 ' + n + " 天完整页面</a></p>";
      box.removeAttribute("hidden"); SA.mountAll(box);
    } else { box.setAttribute("hidden", ""); SA.cleanup(); }
    btn.textContent = open ? "▲ 收起图解" : "▶ 展开图解";
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function doImport() {
    var txt = document.getElementById("io").value.trim();
    try {
      var o = JSON.parse(txt), arr = Array.isArray(o) ? o : o.days;
      if (!Array.isArray(arr)) throw new Error("需要 {\"days\":[{\"date\":\"YYYY-MM-DD\",\"level\":\"full|min\"}]}");
      var loc = readLocal(), n = 0;
      arr.forEach(function (x) {
        if (!x || !validRecord(x.date, x.level)) throw new Error("无效记录：" + JSON.stringify(x));
        if (!loc[x.date] || RANK[x.level] > RANK[loc[x.date]]) { loc[x.date] = x.level; n++; }
      });
      writeLocal(loc); render();
      var box = document.getElementById("io-box"); if (box) box.open = true;
      say("已导入 " + n + " 条", true);
    } catch (x) { say("导入失败：" + x.message); }
  }

  var collapse = document.getElementById('collapse');
  if (collapse) collapse.onclick = function(){
    var slim = document.body.classList.toggle('slim');
    collapse.setAttribute('aria-expanded',String(!slim));
    collapse.setAttribute('aria-label',slim?'展开侧栏':'折叠侧栏');
  };
  function appearance(mode) {
    if (mode === 'dark' || mode === 'light') document.documentElement.dataset.theme = mode;
    else { mode='auto'; document.documentElement.removeAttribute('data-theme'); }
    document.querySelectorAll('[data-mode]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.mode===mode); });
  }
  appearance(document.documentElement.dataset.theme);
  document.querySelector('.appearance').onclick = function(e){
    var b = e.target.closest('[data-mode]'); if(!b) return;
    appearance(b.dataset.mode);
    try { if(b.dataset.mode==='auto') localStorage.removeItem('studyplan.theme'); else localStorage.setItem('studyplan.theme',b.dataset.mode); } catch(e) {}
  };
  window.addEventListener('storage',function(e){
    if (e.key==='studyplan.theme') appearance(e.newValue);
    if (e.key===LS_KEY && state.view!=='news') render();
  });
  var lastNewsCheck = Date.now();
  function rollover(){
    if (override || !PLAN || document.hidden) return;
    var changedDay = todayIso() !== currentDate;
    if (changedDay) {
      currentDate = todayIso();
      if (state.view === 'today' && !state.day) state.step=legacy ? 1 : 0;
      if (['today','checkin','seq'].includes(state.view)) render();
    }
    if (!changedDay && Date.now() - lastNewsCheck < 15 * 60000) return;
    lastNewsCheck = Date.now();
    j('data/news.json').then(function(r){
      if (!window.NewsTab || !r.editions?.length || JSON.stringify(r.editions) === JSON.stringify(NEWS)) return;
      NEWS = r.editions;
      NewsTab.init(NEWS);
      // Update the headline without interrupting a lesson or an open article.
      if (state.view === 'today') {
        var foot = $app.querySelector('.desk .today-foot');
        var iso = isoOfN(+$app.querySelector('.desk').dataset.n);
        if (foot) { foot.querySelector('.nw-today')?.remove(); foot.insertAdjacentHTML('beforeend', NewsTab.todayCard(iso, iso === currentDate)); }
      } else if (state.view === 'news' && !state.news) render();
    }).catch(function(){});
  }
  setInterval(rollover,60000);
  document.addEventListener('visibilitychange',rollover);

  /* ---------- boot ---------- */
  function j(url) { return fetch(url + "?_=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }
  Promise.all([
    StudyCourse.load('',legacy),
    j("data/checkins.json").catch(function () { REPO_OK = false; return { days: [] }; }),
    j("data/news.json").catch(function () { return { editions: [] }; }),
  ]).then(function (r) {
    PLAN = r[0];
    resetOldCheckins();
    const switcher = document.getElementById('track-switch');
    switcher.href = './' + trackQuery(!legacy) + '#seq';
    if (legacy) {
      switcher.textContent = '返回向量数据库与 AI Infra 主线';
      const archive = document.querySelector('[data-v=p0]');
      archive.setAttribute('aria-label','面试八股（旧版）');
      archive.querySelector('span').textContent = '面试八股（旧版）';
      document.querySelector('.brand').href = './' + trackQuery(false) + '#today';
    }
    if (window.StudyTerms) {
      // The generated plan also lists combined terms such as “MQA / GQA”.
      // Give each concept its own row, keeping plan-specific vocabulary.
      const local = PLAN.glossary.filter(g=>!StudyTerms.lookup(g.term) && !g.term.includes(' / '));
      PLAN.glossary = StudyTerms.entries.concat(local);
    }
    NEWS = (r[2] && r[2].editions) || [];
    if (window.NewsTab) NewsTab.init(NEWS, function () { return state; });
    (r[1].days || []).forEach(function (x) { if (x && validRecord(x.date,x.level) && (RANK[x.level] > (RANK[REPO[x.date]] || 0))) REPO[x.date] = x.level; });
    route();
    if (!override && readSync()) cloudSync().then(refreshAfterSync);
  }).catch(function (e) { $app.innerHTML = '<p class="loading">加载失败：' + esc(e.message) + "。刷新页面再试。</p>"; });
})();
