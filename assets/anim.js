/* StudyAnim：极小的步进动画框架（无依赖）
 * SA.def(id, { title, w, h, code?:[行], lang?, build: () => frames })
 *   frame = { cap: "说明", svg: "<g data-k=..>..</g>...", line?: 行号(从1起)|[行号], vars?: {名: 值}, t?: 停留倍数 }
 * 顶层元素用 data-k 标识；同一 key 在相邻帧间保留，style 里的 transform / opacity 会平滑过渡。
 * 新元素淡入；带 data-from="translate(..)" 的新元素从该位置移动过来；class="sa-draw"（配 pathLength=1）的线条会被“画”出来。
 * SA.mountAll(root) 把 root 里的 <div data-anim="id"> 变成播放器。
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var REG = {};
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- SVG 字符串小工具 ---------- */
  var H = {
    esc: esc,
    tr: function (x, y) { return "transform:translate(" + x + "px," + y + "px)"; },
    g: function (k, x, y, inner, o) {
      o = o || {};
      return '<g data-k="' + k + '"' + (o.cls ? ' class="' + o.cls + '"' : "") + ' style="' + H.tr(x, y) + (o.op != null ? ";opacity:" + o.op : "") + '"' + (o.from ? ' data-from="' + o.from + '"' : "") + ">" + inner + "</g>";
    },
    rect: function (x, y, w, h, cls, rx) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx == null ? 6 : rx) + '" class="' + (cls || "") + '"/>'; },
    text: function (x, y, s, cls, anchor) { return '<text x="' + x + '" y="' + y + '" class="' + (cls || "") + '" text-anchor="' + (anchor || "middle") + '" dominant-baseline="central">' + esc(s) + "</text>"; },
    line: function (x1, y1, x2, y2, cls) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + (cls || "") + '"/>'; },
    // 带箭头的线；draw=true 时先画线再出现箭头
    arrow: function (x1, y1, x2, y2, cls, draw, curve) {
      var d, ang; x1 = +x1; y1 = +y1; x2 = +x2; y2 = +y2;
      if (curve) {
        var mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - curve;
        d = "M" + x1 + " " + y1 + " Q" + mx + " " + my + " " + x2 + " " + y2;
        ang = Math.atan2(y2 - my, x2 - mx);
      } else { d = "M" + x1 + " " + y1 + " L" + x2 + " " + y2; ang = Math.atan2(y2 - y1, x2 - x1); }
      var s = 7, a1 = ang + Math.PI * 0.85, a2 = ang - Math.PI * 0.85;
      var head = "M" + x2 + " " + y2 + " L" + (x2 + s * Math.cos(a1)).toFixed(1) + " " + (y2 + s * Math.sin(a1)).toFixed(1) + " L" + (x2 + s * Math.cos(a2)).toFixed(1) + " " + (y2 + s * Math.sin(a2)).toFixed(1) + "Z";
      return '<path d="' + d + '" pathLength="1" class="ln ' + (cls || "") + (draw ? " sa-draw" : "") + '"/><path d="' + head + '" class="hd ' + (cls || "") + (draw ? " sa-late" : "") + '"/>';
    },
    // 圆角方块 + 居中文字
    box: function (w, h, label, cls, tcls) { return H.rect(-w / 2, -h / 2, w, h, "bx " + (cls || "")) + H.text(0, 0, label, "bt " + (tcls || "")); },
    chip: function (label, cls) { var w = Math.max(28, textW(label) * 0.85 + 12); return H.rect(-w / 2, -10, w, 20, "chip " + (cls || ""), 10) + H.text(0, 0, label, "ct " + (cls || "")); },
  };
  function textW(s) { var w = 0; for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? 13 : 7.2; return w; }
  H.textW = textW;

  /* ---------- 时序图生成器 ----------
   * SA.seq({ lanes:["客户端","服务端"], w, top, row, init:["CLOSED","LISTEN"], steps:[
   *   { m:{ f:0, t:1, l:"SYN seq=x", c:"a", lost:false, dy }, s:[状态或null...], cap:"...", note:{lane,text}, same:true }
   * ]}) -> frames
   */
  function seq(o) {
    var L = o.lanes, W = o.w || 440, top = o.top || 64, row = o.row || 46, n = L.length;
    var pad = o.pad || 80, xs = L.map(function (_, i) { return n === 1 ? W / 2 : pad + i * (W - 2 * pad) / (n - 1); });
    var frames = [], acc = "", y = top + 10, st = (o.init || []).slice(), last = top;
    var maxY = top;
    // 预先计算高度
    (function () { var yy = top + 10; o.steps.forEach(function (s) { if (s.m && !s.same) yy += (s.m.dy || row); if (s.gap) yy += s.gap; if (s.note) yy += 26; }); maxY = yy + 16; })();
    var H_ = o.h || maxY;
    function header() {
      var h = "";
      L.forEach(function (name, i) {
        var lw = Math.max(96, textW(name) + 18);
        h += H.g("lane" + i, xs[i], 0, H.rect(-lw / 2, 6, lw, 26, "bx lane") + H.text(0, 19, name, "bt b") + H.line(0, 32, 0, H_ - 8, "lifeline"));
        if (st[i] != null && st[i] !== "") h += H.g("st" + i, xs[i], 44, H.chip(st[i], "stc"));
      });
      return h;
    }
    var prevY = y;
    o.steps.forEach(function (s, idx) {
      if (s.gap) y += s.gap;
      var cur = "";
      if (s.s) s.s.forEach(function (v, i) { if (v != null) st[i] = v; });
      if (s.m) {
        var m = s.m, yy = s.same ? prevY : y, dy = m.dy || row;
        var x1 = xs[m.f], x2 = xs[m.t], y2 = yy + dy - 10;
        var k = "m" + idx;
        if (m.lost) {
          var mx = x1 + (x2 - x1) * 0.55, my = yy + (y2 - yy) * 0.55;
          cur += '<g data-k="' + k + '">' + '<path d="M' + x1 + " " + yy + " L" + mx + " " + my + '" pathLength="1" class="ln lost sa-draw"/>' + H.text(mx, my, "✕", "lostx sa-late") +
            H.text((x1 + mx) / 2, (yy + my) / 2 - 11, m.l, "ml c-" + (m.c || "ink") + " sa-late") + "</g>";
        } else {
          var lx = (x1 + x2) / 2, ly = (yy + y2) / 2 - 11;
          cur += '<g data-k="' + k + '">' + H.arrow(x1, yy, x2, y2, "c-" + (m.c || "ink"), true) + '<g class="sa-late">' + H.rect(lx - textW(m.l) / 2 - 4, ly - 9, textW(m.l) + 8, 18, "mlbg", 4) + H.text(lx, ly, m.l, "ml c-" + (m.c || "ink")) + "</g></g>";
        }
        if (!s.same) { prevY = yy; y += dy; }
      }
      // 状态变化时在生命线旁记一笔
      if (s.s && !o.nosl) s.s.forEach(function (v, i) {
        if (v == null || v === "") return;
        var sy = s.m ? (i === s.m.f ? prevY : prevY + (s.m.dy || row) - 10) : y - 4;
        var right = i === n - 1 && n > 1;
        cur += '<g data-k="sl' + idx + "_" + i + '" class="sa-late">' + H.text(xs[i] + (right ? 8 : -8), sy, v, "sl", right ? "start" : "end") + "</g>";
      });
      if (s.note) {
        var tw = textW(s.note.text) * 0.85 + 14, nx = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, xs[s.note.lane])), ny = y + 2;
        y += 26;
        cur += '<g data-k="n' + idx + '" class="sa-late">' + H.rect(nx - tw / 2, ny - 10, tw, 20, "bx " + (s.note.c === "r" ? "f-r" : "f-y"), 6) + H.text(nx, ny, s.note.text, "note b") + "</g>";
      }
      if (s.svg) cur += s.svg(xs, y, H);
      acc += cur;
      frames.push({ cap: s.cap, svg: header() + acc, line: s.line, vars: s.vars, t: s.t });
    });
    frames.h = H_; frames.w = W;
    return frames;
  }

  /* ---------- 注册与播放器 ---------- */
  function def(id, spec) { REG[id] = spec; }
  function frames(spec) { if (!spec._f) { spec._f = spec.build ? spec.build(H) : seq(spec.seq); if (spec._f.h && !spec.h) spec.h = spec._f.h; if (spec._f.w && !spec.w) spec.w = spec._f.w; } return spec._f; }
  function title(id) { return REG[id] ? REG[id].title : id; }

  function reconcile(stage, html, animate) {
    var tmp = document.createElementNS(NS, "g");
    tmp.innerHTML = html;
    var old = {}, kids = Array.prototype.slice.call(stage.children);
    kids.forEach(function (c) { var k = c.getAttribute("data-k"); if (k) old[k] = c; });
    var news = Array.prototype.slice.call(tmp.children), seen = {}, want = {}, ref = stage.firstChild;
    news.forEach(function (nn, i) { var k = nn.getAttribute("data-k") || ("_" + i); nn.setAttribute("data-k", k); want[k] = 1; });
    function skip() { while (ref && !want[ref.getAttribute("data-k") || ""]) ref = ref.nextSibling; }
    news.forEach(function (nn) {
      var k = nn.getAttribute("data-k");
      seen[k] = 1;
      skip();
      var o = old[k];
      if (o) {
        // 同步属性
        Array.prototype.slice.call(o.attributes).forEach(function (a) { if (!nn.hasAttribute(a.name) && a.name !== "class") o.removeAttribute(a.name); });
        Array.prototype.slice.call(nn.attributes).forEach(function (a) { if (a.name === "data-from") return; if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); });
        if (!nn.hasAttribute("class")) o.removeAttribute("class");
        if (o.innerHTML !== nn.innerHTML) o.innerHTML = nn.innerHTML;
        if (o === ref) ref = ref.nextSibling; else stage.insertBefore(o, ref);
      } else {
        var from = nn.getAttribute("data-from");
        nn.removeAttribute("data-from");
        if (animate) nn.classList.add("sa-in");
        else nn.classList.add("sa-static");
        stage.insertBefore(nn, ref);
        if (animate && from) {
          var fin = nn.style.transform;
          nn.style.transition = "none"; nn.style.transform = from; nn.getBoundingClientRect();
          nn.style.transition = ""; nn.style.transform = fin;
        }
      }
    });
    kids.forEach(function (c) {
      var k = c.getAttribute("data-k");
      if (k && !seen[k]) {
        if (animate) { c.removeAttribute("data-k"); c.classList.add("sa-out"); setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 320); }
        else stage.removeChild(c);
      } else if (!k) { /* 正在淡出的旧元素 */ }
    });
  }

  function Player(el, id) {
    var spec = REG[id];
    if (!spec) { el.innerHTML = '<p class="note">动画 ' + esc(id) + " 未找到</p>"; el.classList.add("sa"); return; }
    var F = frames(spec), i = 0, timer = null, playing = false, speed = 1, played = false;
    var W = spec.w || 440, Hh = spec.h || 260;
    var code = spec.code ? '<pre class="sa-code" aria-label="代码">' + spec.code.map(function (l, n) { return '<span class="cl" data-l="' + (n + 1) + '"><i>' + (n + 1) + "</i>" + esc(l) + "\n</span>"; }).join("") + "</pre>" : "";
    el.classList.add("sa");
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "动画：" + spec.title);
    el.innerHTML =
      '<div class="sa-h"><span class="sa-badge">▶ 动图</span><b>' + esc(spec.title) + '</b><span class="sa-n"></span></div>' +
      '<div class="sa-body' + (code ? " has-code" : "") + '"><div class="sa-cv"><svg class="sa-svg" viewBox="0 0 ' + W + " " + Hh + '" role="img" aria-label="' + esc(spec.title) + '"><g class="sa-stage"></g></svg></div>' + code + "</div>" +
      '<div class="sa-vars"></div><div class="sa-cap" aria-live="polite"></div>' +
      '<div class="sa-ctl"><button type="button" class="sa-b" data-sa="first" title="从头开始" aria-label="从头开始">|◀</button><button type="button" class="sa-b" data-sa="prev" title="上一步" aria-label="上一步">◀</button><button type="button" class="sa-b sa-play" data-sa="play" title="播放 / 暂停" aria-label="播放">▶</button><button type="button" class="sa-b" data-sa="next" title="下一步" aria-label="下一步">▶|</button>' +
      '<input class="sa-range" type="range" min="0" max="' + (F.length - 1) + '" value="0" aria-label="进度"><button type="button" class="sa-b sa-spd" data-sa="speed" title="播放速度" aria-label="播放速度">1×</button></div>';
    var stage = el.querySelector(".sa-stage"), cap = el.querySelector(".sa-cap"), nEl = el.querySelector(".sa-n"), range = el.querySelector(".sa-range"), playB = el.querySelector(".sa-play"), varsEl = el.querySelector(".sa-vars");
    var lines = el.querySelectorAll(".cl");
    function show(k, animate) {
      i = Math.max(0, Math.min(F.length - 1, k));
      var f = F[i];
      reconcile(stage, f.svg, animate && !reduce);
      cap.innerHTML = f.cap || "";
      nEl.textContent = (i + 1) + " / " + F.length;
      range.value = i;
      var hl = f.line == null ? [] : [].concat(f.line);
      Array.prototype.forEach.call(lines, function (ln) { ln.classList.toggle("on", hl.indexOf(+ln.getAttribute("data-l")) >= 0); });
      var on = el.querySelector(".cl.on"); if (on && on.parentNode.scrollHeight > on.parentNode.clientHeight) on.parentNode.scrollTop = on.offsetTop - on.parentNode.clientHeight / 2;
      varsEl.innerHTML = f.vars ? Object.keys(f.vars).map(function (k2) { return '<span class="sa-var"><i>' + esc(k2) + "</i>" + esc(f.vars[k2]) + "</span>"; }).join("") : "";
      varsEl.style.display = f.vars ? "" : "none";
    }
    function tick() {
      if (!playing) return;
      if (i >= F.length - 1) { stop(); return; }
      show(i + 1, true);
      timer = setTimeout(tick, (spec.dt || 1700) * (F[i].t || 1) / speed);
    }
    function play() {
      if (i >= F.length - 1) show(0, false);
      playing = true; played = true; playB.textContent = "❚❚"; playB.setAttribute("aria-label", "暂停"); el.classList.add("is-playing");
      clearTimeout(timer); timer = setTimeout(tick, (spec.dt || 1700) * (F[i].t || 1) / speed);
    }
    function stop() { playing = false; clearTimeout(timer); playB.textContent = i >= F.length - 1 ? "↻" : "▶"; playB.setAttribute("aria-label", i >= F.length - 1 ? "重播" : "播放"); el.classList.remove("is-playing"); }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sa]"); if (!b) return;
      e.stopPropagation();
      var a = b.getAttribute("data-sa");
      if (a === "play") { playing ? stop() : play(); }
      else if (a === "next") { stop(); show(i + 1, true); stop(); }
      else if (a === "prev") { stop(); show(i - 1, true); stop(); }
      else if (a === "first") { stop(); show(0, false); stop(); }
      else if (a === "speed") { speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1; b.textContent = speed + "×"; el.style.setProperty("--sa-k", 1 / speed); }
    });
    range.addEventListener("input", function () { stop(); show(+range.value, false); stop(); });
    el.addEventListener("keydown", function (e) {
      if (e.target.tagName === "INPUT") return;
      if (e.key === "ArrowRight") { stop(); show(i + 1, true); stop(); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { stop(); show(i - 1, true); stop(); e.preventDefault(); }
      else if (e.key === " " && e.target === el) { playing ? stop() : play(); e.preventDefault(); }
    });
    show(0, false); stop();
    // 进入视口自动播放一次（减少动态效果时不自动播放）；离开视口暂停
    var io = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!document.body.contains(el)) { io.disconnect(); stop(); return; }
          if (en.isIntersecting && en.intersectionRatio >= 0.6) { if (!played && !reduce) play(); }
          else if (playing) stop();
        });
      }, { threshold: [0, 0.6] });
      io.observe(el);
    }
    el._sa = { play: play, stop: stop, show: show, get i() { return i; }, n: F.length, io: io };
    LIVE.push(el);
  }
  var LIVE = [];
  // 页面重新渲染后，停掉已经不在文档里的播放器
  function cleanup() {
    LIVE = LIVE.filter(function (el) {
      if (document.body.contains(el)) return true;
      try { el._sa.stop(); if (el._sa.io) el._sa.io.disconnect(); } catch (e) {}
      return false;
    });
  }

  function mountAll(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll("[data-anim]:not(.sa)"), function (el) { Player(el, el.getAttribute("data-anim")); });
  }

  window.SA = { def: def, seq: seq, H: H, mountAll: mountAll, cleanup: cleanup, has: function (id) { return !!REG[id]; }, title: title, reg: REG, frames: function (id) { return frames(REG[id]); } };
})();
