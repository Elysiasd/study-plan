/* Cloud check-in sync helpers (browser + Node tests).
   Store: a private GitHub repo, file checkins.json:
   {"days":[{"date":"YYYY-MM-DD","level":"full|min"}]}
   No credentials or personal data are ever written to the file. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CheckinSync = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var RANK = { min: 1, full: 2 };
  var API = "https://api.github.com";
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function validDate(s) {
    if (typeof s !== "string" || !DATE_RE.test(s)) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }
  function validLevel(l) { return l === "min" || l === "full"; }
  function rank(l) { return RANK[l] || 0; }

  /* Parse a checkins.json body (string or object) into {date: level}. Invalid rows are dropped. */
  function parseFile(text) {
    var out = {}, o;
    try { o = typeof text === "string" ? JSON.parse(text) : text; } catch (e) { return out; }
    var arr = o && Array.isArray(o.days) ? o.days : [];
    arr.forEach(function (x) {
      if (!x || !validDate(x.date) || !validLevel(x.level)) return;
      if (rank(x.level) > rank(out[x.date])) out[x.date] = x.level;
    });
    return out;
  }

  function serialize(map) {
    var days = Object.keys(map || {})
      .filter(function (k) { return validDate(k) && validLevel(map[k]); })
      .sort()
      .map(function (k) { return { date: k, level: map[k] }; });
    return JSON.stringify({ note: "study-plan check-ins (private): dates and levels only", days: days });
  }

  function same(a, b) { return serialize(a) === serialize(b); }

  function mergeMaps(a, b) {
    var out = {};
    [a || {}, b || {}].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        if (!validDate(k) || !validLevel(m[k])) return;
        if (rank(m[k]) > rank(out[k])) out[k] = m[k];
      });
    });
    return out;
  }

  /* Three-way merge between local (this browser), cloud (private repo) and base
     (what both agreed on after the last sync). Local wins only where local changed
     since base; otherwise cloud wins, so deletions on either side propagate.
     base === null means first sync: union with the higher level winning. */
  function reconcile(local, cloud, base) {
    local = local || {}; cloud = cloud || {};
    if (base === null || base === undefined) {
      var m = mergeMaps(local, cloud);
      return { days: m, push: !same(m, cloud) };
    }
    base = base || {};
    var keys = {};
    [local, cloud, base].forEach(function (m) { Object.keys(m).forEach(function (k) { keys[k] = 1; }); });
    var out = {};
    Object.keys(keys).forEach(function (k) {
      if (!validDate(k)) return;
      var pick = local[k] !== base[k] ? local[k] : cloud[k];
      if (validLevel(pick)) out[k] = pick;
    });
    return { days: out, push: !same(out, cloud) };
  }

  function b64encode(text) {
    var bytes = new TextEncoder().encode(text), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64decode(b64) {
    var bin = atob(String(b64 || "").replace(/\s+/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function httpError(status, prefix) {
    var why;
    if (status === 401) why = "令牌无效或已过期";
    else if (status === 403) why = "令牌没有权限，或触发了 GitHub 限流";
    else if (status === 404) why = "找不到私有仓库或文件，请确认仓库名与令牌权限";
    else if (status === 409 || status === 422) why = "云端记录刚刚被其他设备更新";
    else why = "GitHub 返回 " + status;
    var e = new Error(prefix + "：" + why);
    e.status = status;
    return e;
  }
  function headers(token) {
    return {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }
  function fileUrl(o) {
    return API + "/repos/" + o.repo + "/contents/" + encodeURIComponent(o.file || "checkins.json");
  }

  /* opts: {token, repo, file?, branch?, fetchImpl?} -> {days, sha} */
  function pull(o) {
    var f = o.fetchImpl || fetch, branch = o.branch || "main";
    var url = fileUrl(o) + "?ref=" + encodeURIComponent(branch) + "&_=" + Date.now();
    return f(url, { headers: headers(o.token), cache: "no-store" }).then(function (r) {
      if (r.status === 404) return { days: {}, sha: null };
      if (!r.ok) throw httpError(r.status, "读取云端记录失败");
      return r.json().then(function (j) { return { days: parseFile(b64decode(j.content)), sha: j.sha }; });
    });
  }

  /* opts: {token, repo, file?, branch?, days, sha?, message?, fetchImpl?} -> {sha, days} */
  function put(o) {
    var f = o.fetchImpl || fetch;
    var body = {
      message: o.message || "checkin sync",
      content: b64encode(serialize(o.days)),
      branch: o.branch || "main"
    };
    if (o.sha) body.sha = o.sha;
    return f(fileUrl(o), {
      method: "PUT",
      headers: Object.assign(headers(o.token), { "Content-Type": "application/json" }),
      body: JSON.stringify(body)
    }).then(function (r) {
      if (r.status === 409 || r.status === 422) {
        var e = httpError(r.status, "写入云端记录失败"); e.conflict = true; throw e;
      }
      if (!r.ok) throw httpError(r.status, "写入云端记录失败");
      return r.json().then(function (j) { return { sha: j.content && j.content.sha, days: o.days }; });
    });
  }

  /* opts: {token, repo, file?, branch?, local, base, fetchImpl?, message?}
     -> {days, pushed, sha, attempts}. Retries on a concurrent update (optimistic lock). */
  function since(map, start) {
    if (!start || !map) return map;
    return Object.fromEntries(Object.entries(map).filter(([date]) => date >= start));
  }
  function sync(o) {
    var attempts = 0;
    function once() {
      attempts++;
      return pull(o).then(function (got) {
        // Filter all three inputs on every retry. Never merge a retired date
        // back into a fresh cycle, even if an old browser republished it.
        var r = reconcile(since(o.local, o.start), since(got.days, o.start), since(o.base, o.start));
        if (o.start && !same(r.days, got.days)) r.push = true;
        if (!r.push) return { days: r.days, pushed: false, sha: got.sha, attempts: attempts };
        return put(Object.assign({}, o, { days: r.days, sha: got.sha })).then(function (w) {
          return { days: r.days, pushed: true, sha: w.sha, attempts: attempts };
        }, function (e) {
          if (e && e.conflict && attempts < 3) return once();
          throw e;
        });
      });
    }
    return once();
  }

  return {
    RANK: RANK,
    parseFile: parseFile,
    serialize: serialize,
    same: same,
    mergeMaps: mergeMaps,
    reconcile: reconcile,
    pull: pull,
    put: put,
    sync: sync
  };
});
