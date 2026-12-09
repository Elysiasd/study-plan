/* 算法动图：每个动画都是“真跑一遍算法，记录每一步”生成的帧 */
(function () {
  "use strict";
  var H = SA.H;
  function cell(k, x, y, v, cls, w, h, tcls) { return H.g(k, x, y, H.box(w || 34, h || 34, String(v), cls, tcls)); }
  function ptr(k, x, y, label, c, op) { return H.g(k, x, y, '<path d="M0 -17 L-5 -10 L5 -10Z" class="hd c-' + c + '"/>' + H.chip(label, "p-" + c), { op: op }); }
  function txt(k, x, y, s, cls, anchor) { return '<g data-k="' + k + '">' + H.text(x, y, s, cls, anchor) + "</g>"; }
  function clip(ax, ay, bx, by, hw, hh) {
    var dx = bx - ax, dy = by - ay, t = Math.min(dx ? hw / Math.abs(dx) : 1e9, dy ? hh / Math.abs(dy) : 1e9);
    return [ax + dx * t, ay + dy * t];
  }
  // 链表画布：nodes [{id,val,cls}], pos{id:[x,y]}, next{id:id|null}, nullPos{key:[x,y]}
  function llSvg(nodes, pos, next, o) {
    o = o || {};
    var s = "", hw = (o.nw || 40) / 2, hh = 15;
    (o.nulls || []).forEach(function (n) { s += H.g("null" + n.k, n.x, n.y, H.box(34, 26, "∅", "f-ghost", "mut")); });
    nodes.forEach(function (n) {
      var p = pos[n.id]; if (!p) return;
      s += H.g("n" + n.id, p[0], p[1], H.box(hw * 2, hh * 2, String(n.val), n.cls || "f-a", "b"), { op: n.op });
    });
    nodes.forEach(function (n) {
      var t = next[n.id], a = pos[n.id]; if (t === undefined || !a) return;
      var b = t === null ? (o.nullOf ? o.nullOf(n.id) : null) : pos[t];
      if (!b) return;
      var key = "e" + n.id + "_" + t, cls = (o.ecls && o.ecls[n.id]) || "c-ink", d;
      if (Math.abs(a[1] - b[1]) < 2 && b[0] < a[0]) {
        d = H.arrow(a[0] - 6, a[1] + hh, b[0] + 6, b[1] + hh + 2, cls, true, -26);
      } else {
        var bw = t === null ? 17 : hw, bh = t === null ? 13 : hh;
        var p1 = clip(a[0], a[1], b[0], b[1], hw, hh), p2 = clip(b[0], b[1], a[0], a[1], bw + 3, bh + 3);
        d = H.arrow(p1[0].toFixed(1), p1[1].toFixed(1), p2[0].toFixed(1), p2[1].toFixed(1), cls, true, (o.curve && o.curve[n.id]) || 0);
      }
      s += '<g data-k="' + key + '"' + (n.op != null ? ' style="opacity:' + n.op + '"' : "") + ">" + d + "</g>";
    });
    return s;
  }

  /* ---------------- LC1 两数之和 ---------------- */
  SA.def("lc1", {
    title: "两数之和：边走边查哈希表", w: 440, h: 250, dt: 1500,
    code: ["def twoSum(nums, target):", "    seen = {}  # 值 -> 下标", "    for i, x in enumerate(nums):", "        need = target - x", "        if need in seen:", "            return [seen[need], i]", "        seen[x] = i"],
    build: function () {
      var nums = [3, 8, 11, 2, 7], target = 9, F = [], seen = [];
      function draw(i, hl, look, done) {
        var s = txt("t", 16, 18, "nums（target = " + target + "）", "sm mut", "start");
        nums.forEach(function (v, j) {
          var cls = done && done.indexOf(j) >= 0 ? "f-G" : j === i ? "f-o" : j < i ? "f-mut" : "";
          s += cell("c" + j, 60 + j * 52, 52, v, cls, 40, 36, done && done.indexOf(j) >= 0 ? "w b" : "b");
          s += txt("ix" + j, 60 + j * 52, 80, j, "xs mut");
        });
        if (i != null) s += ptr("pi", 60 + i * 52, 106, "i", "o");
        s += txt("ht", 16, 140, "seen 哈希表（值 → 下标）", "sm mut", "start");
        seen.forEach(function (e, r) {
          var hit = look === e[0];
          s += H.g("h" + e[0], 70 + r * 76, 178, H.rect(-32, -18, 64, 36, "bx " + (hit ? "f-G" : "f-t")) + H.text(0, 0, e[0] + " → " + e[1], "bt mono b" + (hit ? " w" : "")), { from: "translate(" + (60 + e[1] * 52) + "px,52px)" });
        });
        if (look != null) s += txt("lk", 420, 140, "查 " + look + (seen.some(function (e) { return e[0] === look; }) ? " ✔ 找到" : " ✘ 没有"), "sm b " + (seen.some(function (e) { return e[0] === look; }) ? "c-g" : "c-r"), "end");
        return s;
      }
      F.push({ cap: "目标：找两个数，和为 9。暴力两层循环是 O(n²)；用哈希表记住“见过的数”，一遍扫描就够。", svg: draw(null), line: 2 });
      for (var i = 0; i < nums.length; i++) {
        var x = nums[i], need = target - x;
        F.push({ cap: "i=" + i + "，x=" + x + "：还差 need = 9 − " + x + " = <b>" + need + "</b>。", svg: draw(i), line: 4, vars: { i: i, x: x, need: need } });
        var hit = seen.filter(function (e) { return e[0] === need; })[0];
        F.push({ cap: hit ? "哈希表里有 " + need + "（下标 " + hit[1] + "）——找到了！" : "哈希表里没有 " + need + "，O(1) 就能知道。", svg: draw(i, null, need), line: 5, vars: { i: i, x: x, need: need } });
        if (hit) { F.push({ cap: "返回 [" + hit[1] + ", " + i + "]。每个数只看一次：时间 O(n)，空间 O(n)。", svg: draw(i, null, need, [hit[1], i]), line: 6, vars: { 答案: "[" + hit[1] + ", " + i + "]" }, t: 2 }); break; }
        seen.push([x, i]);
        F.push({ cap: "把 " + x + " → " + i + " 记进哈希表，留给后面的数来查。注意：先查后存，避免同一个数用两次。", svg: draw(i), line: 7, vars: { i: i, x: x, need: need } });
      }
      return F;
    },
  });

  /* ---------------- LC206 反转链表 ---------------- */
  SA.def("lc206", {
    title: "反转链表：prev / curr / nxt 三指针", w: 440, h: 200, dt: 1300,
    code: ["def reverseList(head):", "    prev, curr = None, head", "    while curr:", "        nxt = curr.next", "        curr.next = prev", "        prev = curr", "        curr = nxt", "    return prev"],
    build: function () {
      var N = 5, xs = [], nodes = [], next = {}, pos = {}, F = [];
      for (var i = 0; i < N; i++) { xs.push(88 + i * 64); nodes.push({ id: i, val: i + 1 }); next[i] = i + 1 < N ? i + 1 : null; pos[i] = [88 + i * 64, 60]; }
      var NL = [24, 60], NR = [88 + N * 64, 60];
      var P = { prev: null, curr: null, nxt: undefined };
      function at(v, row) { var x = v === null ? (row === "prev" ? NL[0] : NR[0]) : xs[v]; return x; }
      function draw() {
        var s = llSvg(nodes, pos, next, { nulls: [{ k: "L", x: NL[0], y: NL[1] }, { k: "R", x: NR[0], y: NR[1] }], nullOf: function (id) { return next[id] === null && id === N - 1 && !reversedTail ? NR : NL; } });
        var rows = { prev: 108, curr: 136, nxt: 164 }, cols = { prev: "p", curr: "o", nxt: "t" };
        Object.keys(P).forEach(function (k) {
          if (P[k] === undefined) return;
          var x = P[k] === null ? (k === "prev" ? NL[0] : NR[0]) : xs[P[k]];
          s += ptr("p" + k, x, rows[k], k, cols[k]);
        });
        return s;
      }
      var reversedTail = false;
      function v(x) { return x === null ? "None" : x === undefined ? "-" : String(x + 1); }
      function vars() { return { prev: v(P.prev), curr: v(P.curr), nxt: v(P.nxt) }; }
      P.curr = undefined; P.prev = undefined;
      F.push({ cap: "链表 1→2→3→4→5。目标：把每个箭头调个头，最后返回新的头 5。", svg: draw(), line: 1 });
      P.prev = null; P.curr = 0;
      F.push({ cap: "prev 指向 None（反转后新链表的尾巴），curr 指向当前要处理的节点。", svg: draw(), line: 2, vars: vars() });
      while (P.curr !== null) {
        F.push({ cap: "curr 不为空，继续。", svg: draw(), line: 3, vars: vars() });
        P.nxt = next[P.curr];
        F.push({ cap: "<b>先存下一个</b>：nxt = curr.next。不然改了箭头就找不到后面的节点了。", svg: draw(), line: 4, vars: vars() });
        if (P.curr === N - 1) reversedTail = true;
        next[P.curr] = P.prev;
        F.push({ cap: "<b>调头</b>：curr.next = prev，节点 " + (P.curr + 1) + " 现在指向 " + v(P.prev) + "。", svg: draw(), line: 5, vars: vars() });
        P.prev = P.curr;
        F.push({ cap: "prev 前进到 curr。", svg: draw(), line: 6, vars: vars() });
        P.curr = P.nxt;
        F.push({ cap: "curr 前进到 nxt。", svg: draw(), line: 7, vars: vars(), t: 0.8 });
      }
      P.nxt = undefined;
      nodes.forEach(function (n) { n.cls = "f-g"; });
      F.push({ cap: "curr 为空，结束。返回 prev（节点 5）：5→4→3→2→1。时间 O(n)，空间 O(1)。", svg: draw(), line: 8, vars: vars(), t: 2 });
      return F;
    },
  });

  /* ---------------- LC141 环形链表 ---------------- */
  SA.def("lc141", {
    title: "环形链表：快慢指针（Floyd 判圈）", w: 440, h: 230, dt: 1400,
    code: ["def hasCycle(head):", "    slow = fast = head", "    while fast and fast.next:", "        slow = slow.next", "        fast = fast.next.next", "        if slow is fast:", "            return True", "    return False"],
    build: function () {
      var pos = { 0: [40, 110], 1: [110, 110], 2: [190, 110], 3: [265, 50], 4: [345, 110], 5: [265, 170] };
      var next = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 2 };
      var nodes = [0, 1, 2, 3, 4, 5].map(function (i) { return { id: i, val: i + 1 }; });
      var slow = 0, fast = 0, F = [];
      function draw(meet) {
        nodes.forEach(function (n) { n.cls = meet && n.id === slow ? "f-g" : "f-a"; });
        var s = llSvg(nodes, pos, next, {});
        var sp = pos[slow], fp = pos[fast], same = slow === fast;
        s += H.g("ps", sp[0] - (same ? 22 : 0), sp[1] - 34, H.chip("slow", "p-p"));
        s += H.g("pf", fp[0] + (same ? 22 : 0), fp[1] + (fp[1] > 150 ? 32 : -34) + (same ? 0 : 0), H.chip("fast", "p-o"));
        return s;
      }
      F.push({ cap: "6 号节点又指回 3 号，形成环。slow 每次走 1 步，fast 每次走 2 步。", svg: draw(), line: 2, vars: { slow: 1, fast: 1 } });
      for (var it = 1; it < 10; it++) {
        slow = next[slow];
        F.push({ cap: "第 " + it + " 轮：slow 走 1 步 → " + (slow + 1) + "。", svg: draw(), line: 4, vars: { slow: slow + 1, fast: fast + 1 } });
        fast = next[next[fast]];
        F.push({ cap: "fast 走 2 步 → " + (fast + 1) + "。" + (slow === fast ? "" : "进环以后，fast 每轮比 slow 多走 1 步，两者距离每轮缩小 1。"), svg: draw(), line: 5, vars: { slow: slow + 1, fast: fast + 1 } });
        if (slow === fast) { F.push({ cap: "相遇在节点 " + (slow + 1) + " → 有环，返回 True。没有环的话 fast 会先走到 None。时间 O(n)，空间 O(1)。", svg: draw(true), line: [6, 7], vars: { slow: slow + 1, fast: fast + 1 }, t: 2.2 }); break; }
      }
      return F;
    },
  });

  /* ---------------- LC21 合并两个有序链表 ---------------- */
  SA.def("lc21", {
    title: "合并两个有序链表：哑节点 + 尾指针", w: 440, h: 250, dt: 1400,
    code: ["def mergeTwoLists(l1, l2):", "    dummy = tail = ListNode()", "    while l1 and l2:", "        if l1.val <= l2.val:", "            tail.next, l1 = l1, l1.next", "        else:", "            tail.next, l2 = l2, l2.next", "        tail = tail.next", "    tail.next = l1 or l2", "    return dummy.next"],
    build: function () {
      var A = [{ id: "a1", val: 1 }, { id: "a2", val: 2 }, { id: "a4", val: 4 }], B = [{ id: "b1", val: 1 }, { id: "b3", val: 3 }, { id: "b4", val: 4 }];
      var nodes = [{ id: "d", val: "哑", cls: "f-mut" }].concat(A.map(function (n) { n.cls = "f-a"; return n; }), B.map(function (n) { n.cls = "f-o"; return n; }));
      var merged = ["d"], i = 0, j = 0, F = [];
      function layout() {
        var pos = {}, next = {};
        merged.forEach(function (id, k) { pos[id] = [40 + k * 56, 200]; next[id] = merged[k + 1] || undefined; });
        A.slice(i).forEach(function (n, k) { pos[n.id] = [150 + (i + k) * 60, 50]; next[n.id] = A[i + k + 1] ? A[i + k + 1].id : null; });
        B.slice(j).forEach(function (n, k) { pos[n.id] = [150 + (j + k) * 60, 120]; next[n.id] = B[j + k + 1] ? B[j + k + 1].id : null; });
        return { pos: pos, next: next };
      }
      function draw(tailLink) {
        var L = layout(), last = merged[merged.length - 1];
        if (tailLink) L.next[last] = tailLink;
        var s = txt("la", 20, 50, "l1", "sm b c-a", "start") + txt("lb", 20, 120, "l2", "sm b c-o", "start");
        s += llSvg(nodes, L.pos, L.next, { nw: 40, nullOf: function (id) { var p = L.pos[id]; return [p[0] + 50, p[1]]; } });
        var tp = L.pos[last];
        s += ptr("pt", tp[0], tp[1] + 36, "tail", "g");
        if (i < A.length) s += H.g("p1", L.pos[A[i].id][0], 18, H.chip("l1", "p-a"));
        if (j < B.length) s += H.g("p2", L.pos[B[j].id][0], 88, H.chip("l2", "p-o"));
        return s;
      }
      F.push({ cap: "哑节点（dummy）占住结果链表的头，tail 永远指向结果的最后一个节点，省掉“头节点要特判”的麻烦。", svg: draw(), line: 2 });
      while (i < A.length && j < B.length) {
        var a = A[i], b = B[j], pickA = a.val <= b.val;
        F.push({ cap: "比较 l1=" + a.val + " 和 l2=" + b.val + "：" + (pickA ? "l1 更小（相等也取 l1，保持稳定）" : "l2 更小") + "。", svg: draw(), line: 4, vars: { "l1.val": a.val, "l2.val": b.val } });
        if (pickA) { merged.push(a.id); i++; } else { merged.push(b.id); j++; }
        F.push({ cap: "把 " + (pickA ? "l1" : "l2") + " 的节点接到 tail 后面，并让 " + (pickA ? "l1" : "l2") + " 前进；tail 跟着后移。", svg: draw(), line: [pickA ? 5 : 7, 8] });
      }
      var rest = i < A.length ? A.slice(i) : B.slice(j);
      F.push({ cap: (i < A.length ? "l2" : "l1") + " 已经走完。剩下的那条本身有序，直接整段接上：tail.next = l1 or l2。", svg: draw(rest[0].id), line: 9 });
      rest.forEach(function (n) { merged.push(n.id); }); i = A.length; j = B.length;
      nodes.forEach(function (n) { if (n.id !== "d") n.cls = "f-g"; });
      F.push({ cap: "返回 dummy.next：1→1→2→3→4→4。时间 O(m+n)，空间 O(1)（只改指针，不建新节点）。", svg: draw(), line: 10, t: 2 });
      return F;
    },
  });

  /* ---------------- LC19 删除倒数第 N 个结点 ---------------- */
  SA.def("lc19", {
    title: "删除倒数第 N 个：快指针先走 n+1 步", w: 440, h: 200, dt: 1300,
    code: ["def removeNthFromEnd(head, n):", "    dummy = ListNode(0, head)", "    fast = slow = dummy", "    for _ in range(n + 1):", "        fast = fast.next", "    while fast:", "        fast, slow = fast.next, slow.next", "    slow.next = slow.next.next", "    return dummy.next"],
    build: function () {
      var n = 2, ids = ["d", 1, 2, 3, 4, 5], pos = {}, next = {}, F = [];
      var nodes = ids.map(function (id, k) { pos[id] = [36 + k * 62, 70]; next[id] = ids[k + 1] !== undefined ? ids[k + 1] : null; return { id: id, val: id === "d" ? "哑" : id, cls: id === "d" ? "f-mut" : "f-a" }; });
      var NUL = [36 + 6 * 62, 70], fast = 0, slow = 0, curve = {};
      function px(k) { return k >= ids.length ? NUL[0] : pos[ids[k]][0]; }
      function draw() {
        var s = llSvg(nodes, pos, next, { nulls: [{ k: "R", x: NUL[0], y: NUL[1] }], nullOf: function () { return NUL; }, curve: curve });
        s += ptr("pf", px(fast), 118, "fast", "o");
        s += ptr("ps", px(slow), 152, "slow", "p");
        if (fast < ids.length && fast > 0 || fast >= ids.length) s += txt("gap", 220, 186, "fast 与 slow 相隔 n+1 = " + (n + 1) + " 步", "sm mut");
        return s;
      }
      function nm(k) { return k >= ids.length ? "None" : ids[k] === "d" ? "哑" : String(ids[k]); }
      F.push({ cap: "删除倒数第 n=2 个（节点 4）。加一个哑节点，这样删除头节点也不用特判。", svg: draw(), line: [2, 3], vars: { fast: "哑", slow: "哑" } });
      for (var s0 = 0; s0 < n + 1; s0++) { fast++; F.push({ cap: "fast 先走第 " + (s0 + 1) + " 步（共 n+1 = 3 步）。", svg: draw(), line: 5, vars: { fast: nm(fast), slow: nm(slow) }, t: 0.8 }); }
      while (fast < ids.length) { fast++; slow++; F.push({ cap: "两个指针一起走，间距保持 3。" + (fast >= ids.length ? "fast 走到 None：slow 正好停在待删节点的<b>前一个</b>。" : ""), svg: draw(), line: 7, vars: { fast: nm(fast), slow: nm(slow) } }); }
      var del = ids[slow + 1], after = ids[slow + 2];
      nodes.forEach(function (x) { if (x.id === del) { x.cls = "f-r"; x.op = 0.35; } });
      next[ids[slow]] = after; curve[ids[slow]] = 34;
      F.push({ cap: "slow.next = slow.next.next：跳过节点 " + del + "。结果 1→2→3→5。一次遍历，时间 O(L)，空间 O(1)。", svg: draw(), line: 8, t: 2.2 });
      return F;
    },
  });

  /* ---------------- LC25 K 个一组翻转链表 ---------------- */
  SA.def("lc25", {
    title: "K 个一组翻转（k = 2）：找段 → 断开 → 反转 → 接回", w: 440, h: 210, dt: 1500,
    code: ["def reverseKGroup(head, k):", "    dummy = ListNode(0, head)", "    pre = dummy", "    while True:", "        end = pre", "        for _ in range(k):", "            end = end.next", "            if not end: return dummy.next", "        start, nxt = pre.next, end.next", "        end.next = None", "        pre.next = reverse(start)  # 即 206", "        start.next = nxt", "        pre = start"],
    build: function () {
      var k = 2, nx = { d: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: null }, F = [];
      var nodes = ["d", 1, 2, 3, 4, 5].map(function (id) { return { id: id, val: id === "d" ? "哑" : id, cls: id === "d" ? "f-mut" : "f-a" }; });
      var P = { pre: "d", end: null, start: null, nxt: null };
      function layout() {
        var pos = {}, seen = {}, k2 = 0, cur = "d";
        while (cur !== null && cur !== undefined && !seen[cur]) { seen[cur] = 1; pos[cur] = [36 + k2 * 62, 70]; k2++; cur = nx[cur]; }
        if (P.nxt !== null && P.nxt !== undefined && !seen[P.nxt]) { k2 += 0.4; cur = P.nxt; while (cur !== null && !seen[cur]) { seen[cur] = 1; pos[cur] = [36 + k2 * 62, 70]; k2++; cur = nx[cur]; } }
        return pos;
      }
      function draw(done) {
        var pos = layout();
        var s = llSvg(nodes, pos, nx, { nullOf: function (id) { var p = pos[id]; return [p[0] + 46, p[1] + 34]; } });
        var rows = { pre: 0, start: 1, end: 2, nxt: 3 }, cl = { pre: "p", start: "g", end: "o", nxt: "t" };
        Object.keys(rows).forEach(function (name) {
          var v = P[name]; if (v === null || v === undefined || !pos[v]) return;
          s += ptr("p" + name, pos[v][0], 116 + rows[name] * 0 + (name === "pre" || name === "nxt" ? 0 : 32) + (name === "end" || name === "nxt" ? 0 : 0) + (name === "nxt" ? 32 : 0) * 0, name, cl[name]);
        });
        return s;
      }
      // 指针摆放：pre/nxt 在第一行，start/end 在第二行（不同节点时不会重叠）
      var _draw = draw;
      draw = function () {
        var pos = layout(), s = llSvg(nodes, pos, nx, { nullOf: function (id) { var p = pos[id]; return [p[0] + 46, p[1] + 34]; } });
        [["pre", "p", 120], ["nxt", "t", 120], ["start", "g", 158], ["end", "o", 158]].forEach(function (a) {
          var v = P[a[0]]; if (v === null || v === undefined || !pos[v]) return;
          s += ptr("p" + a[0], pos[v][0], a[2] + (a[0] === "end" && P.start === v ? 0 : 0), a[0], a[1]);
        });
        return s;
      };
      function nm(v) { return v === null || v === undefined ? "None" : v === "d" ? "哑" : String(v); }
      function vars() { return { pre: nm(P.pre), start: nm(P.start), end: nm(P.end), nxt: nm(P.nxt) }; }
      F.push({ cap: "每 2 个一组翻转：1→2→3→4→5 变成 2→1→4→3→5，最后不足 k 个的保持原样。pre 指向“上一组的尾巴”。", svg: draw(), line: [2, 3], vars: vars() });
      while (true) {
        P.end = P.pre;
        var ok = true;
        for (var t = 0; t < k; t++) { P.end = nx[P.end]; if (P.end === null || P.end === undefined) { ok = false; break; } }
        if (!ok) { P.end = null; F.push({ cap: "往后数不满 k 个节点，剩下的不翻转，返回 dummy.next：2→1→4→3→5。时间 O(n)，空间 O(1)。", svg: draw(), line: 8, vars: vars(), t: 2.2 }); break; }
        F.push({ cap: "end 从 pre 往后数 k=2 步，确认这一段够 k 个。", svg: draw(), line: [5, 6, 7], vars: vars() });
        P.start = nx[P.pre]; P.nxt = nx[P.end];
        F.push({ cap: "记下这一段的头 start 和下一段的头 nxt。", svg: draw(), line: 9, vars: vars() });
        nx[P.end] = null;
        F.push({ cap: "end.next = None：把这一段<b>断开</b>，变成一条独立的小链表。", svg: draw(), line: 10, vars: vars() });
        // reverse start..end
        var prev = null, cur = P.start;
        while (cur !== null) { var nn = nx[cur]; nx[cur] = prev; prev = cur; cur = nn; }
        nx[P.pre] = prev;
        F.push({ cap: "用 206 的方法反转这一小段，pre.next 指向新段头（原来的 end）。", svg: draw(), line: 11, vars: vars() });
        nx[P.start] = P.nxt;
        F.push({ cap: "start 现在是这一段的尾巴：start.next = nxt，把下一段接回来。", svg: draw(), line: 12, vars: vars() });
        P.pre = P.start; var s2 = P.start; P.start = null; P.end = null;
        F.push({ cap: "pre 移到这一段的尾巴（原来的 start），开始处理下一组。", svg: draw(), line: 13, vars: vars() });
        P.nxt = null;
      }
      return F;
    },
  });

  /* ---------------- 柱状图（11、42） ---------------- */
  function bars(hs, o) {
    var W = o.w || 420, x0 = o.x0 || 30, bw = (W - x0) / hs.length, base = o.base || 200, unit = o.unit || 18, s = "";
    hs.forEach(function (h, i) {
      var x = x0 + i * bw, cls = (o.cls && o.cls[i]) || "f-mut";
      s += '<g data-k="b' + i + '">' + H.rect(x + 3, base - h * unit, bw - 6, Math.max(h * unit, 1), "bx " + cls, 3) + H.text(x + bw / 2, base + 12, h, "xs mut") + "</g>";
      if (o.water && o.water[i] > 0) s += '<g data-k="w' + i + '" class="wat">' + H.rect(x + 3, base - (h + o.water[i]) * unit, bw - 6, o.water[i] * unit, "fill-a", 0) + "</g>";
    });
    return { s: s, x: function (i) { return x0 + i * bw + bw / 2; }, bw: bw, base: base, unit: unit, x0: x0 };
  }

  SA.def("lc11", {
    title: "盛最多水的容器：左右指针向中间收", w: 440, h: 250, dt: 1300,
    code: ["def maxArea(height):", "    l, r, best = 0, len(height) - 1, 0", "    while l < r:", "        area = (r - l) * min(height[l], height[r])", "        best = max(best, area)", "        if height[l] < height[r]: l += 1", "        else: r -= 1", "    return best"],
    build: function () {
      var h = [1, 8, 6, 2, 5, 4, 8, 3, 7], l = 0, r = h.length - 1, best = 0, bestLR = null, F = [];
      function draw(showArea, bl) {
        var cls = {}; cls[l] = "f-a"; cls[r] = "f-a";
        var B = bars(h, { cls: cls, base: 190, unit: 18, x0: 20, w: 430 }), s = "";
        if (bl) { var mh0 = Math.min(h[bl[0]], h[bl[1]]); s += '<g data-k="best">' + H.rect(B.x(bl[0]), B.base - mh0 * B.unit, B.x(bl[1]) - B.x(bl[0]), mh0 * B.unit, "nofill dash c-g", 0).replace('class="', 'class="ln ') + "</g>"; }
        if (showArea) { var mh = Math.min(h[l], h[r]); s += '<g data-k="area" style="opacity:1">' + H.rect(B.x(l), B.base - mh * B.unit, B.x(r) - B.x(l), mh * B.unit, "fill-a", 0) + "</g>"; }
        s += B.s + ptr("pl", B.x(l), 226, "l", "o") + ptr("pr", B.x(r), 226, "r", "p");
        return s;
      }
      F.push({ cap: "面积 = 宽 × 两边中较矮的高。先取最宽的一对：最左和最右。", svg: draw(false), line: 2, vars: { l: l, r: r, best: 0 } });
      while (l < r) {
        var area = (r - l) * Math.min(h[l], h[r]);
        if (area > best) { best = area; bestLR = [l, r]; }
        F.push({ cap: "宽 " + (r - l) + " × 矮边 " + Math.min(h[l], h[r]) + " = <b>" + area + "</b>，目前最大 " + best + "。", svg: draw(true, bestLR), line: [4, 5], vars: { l: l, r: r, area: area, best: best } });
        var moveL = h[l] < h[r];
        if (moveL) l++; else r--;
        if (l >= r) break;
        F.push({ cap: (moveL ? "左边更矮，移 l" : "右边不比左边高，移 r") + "：矮的那一边已经不可能组成更大的面积了（宽只会变小，高被它卡住），所以放弃它。", svg: draw(false, bestLR), line: moveL ? 6 : 7, vars: { l: l, r: r, best: best }, t: 0.9 });
      }
      F.push({ cap: "l 与 r 相遇，答案 " + best + "（虚线框）。每步排除一根柱子：时间 O(n)，空间 O(1)。", svg: draw(false, bestLR), line: 8, vars: { best: best }, t: 2 });
      return F;
    },
  });

  SA.def("lc42", {
    title: "接雨水：双指针，矮的一侧先结算", w: 440, h: 240, dt: 1300,
    code: ["def trap(height):", "    l, r = 0, len(height) - 1", "    lmax = rmax = ans = 0", "    while l < r:", "        if height[l] < height[r]:", "            lmax = max(lmax, height[l])", "            ans += lmax - height[l]", "            l += 1", "        else:", "            rmax = max(rmax, height[r])", "            ans += rmax - height[r]", "            r -= 1", "    return ans"],
    build: function () {
      var h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], l = 0, r = h.length - 1, lmax = 0, rmax = 0, ans = 0, water = h.map(function () { return 0; }), F = [];
      function draw(cur) {
        var cls = {}; cls[l] = "f-a"; cls[r] = "f-a"; if (cur != null) cls[cur] = "f-o";
        var B = bars(h, { cls: cls, water: water, base: 170, unit: 34, x0: 18, w: 430 });
        return B.s + ptr("pl", B.x(l), 206, "l", "o") + ptr("pr", B.x(r), 206, "r", "p") +
          '<g data-k="lm" style="' + H.tr(0, 170 - lmax * 34) + '">' + H.line(18, 0, 230, 0, "ln dash c-o") + H.text(22, -8, "lmax=" + lmax, "xs c-o", "start") + "</g>" +
          '<g data-k="rm" style="' + H.tr(0, 170 - rmax * 34) + '">' + H.line(236, 0, 430, 0, "ln dash c-p") + H.text(426, -8, "rmax=" + rmax, "xs c-p", "end") + "</g>";
      }
      F.push({ cap: "每个位置能存的水 = min(左边最高, 右边最高) − 自身高度。双指针从两头往中间走。", svg: draw(), line: [2, 3], vars: { l: l, r: r, ans: 0 } });
      while (l < r) {
        if (h[l] < h[r]) {
          lmax = Math.max(lmax, h[l]); var add = lmax - h[l]; water[l] = add; ans += add; var c = l;
          F.push({ cap: "height[l]=" + h[l] + " < height[r]=" + h[r] + "：右边一定有比 lmax 高的墙，所以位置 " + c + " 的水只由 lmax 决定，存 <b>" + add + "</b>。", svg: draw(c), line: [5, 6, 7, 8], vars: { l: l, r: r, lmax: lmax, rmax: rmax, ans: ans } });
          l++;
        } else {
          rmax = Math.max(rmax, h[r]); var add2 = rmax - h[r]; water[r] = add2; ans += add2; var c2 = r;
          F.push({ cap: "height[l]=" + h[l] + " ≥ height[r]=" + h[r] + "：结算右边位置 " + c2 + "，由 rmax 决定，存 <b>" + add2 + "</b>。", svg: draw(c2), line: [10, 11, 12], vars: { l: l, r: r, lmax: lmax, rmax: rmax, ans: ans } });
          r--;
        }
      }
      F.push({ cap: "相遇，总共接水 " + ans + " 格（蓝色）。时间 O(n)，空间 O(1)。", svg: draw(), line: 13, vars: { ans: ans }, t: 2 });
      return F;
    },
  });

  /* ---------------- LC15 三数之和 ---------------- */
  SA.def("lc15", {
    title: "三数之和：排序 + 固定一个 + 双指针", w: 440, h: 230, dt: 1300,
    code: ["def threeSum(nums):", "    nums.sort()", "    res, n = [], len(nums)", "    for i in range(n - 2):", "        if nums[i] > 0: break", "        if i > 0 and nums[i] == nums[i-1]: continue", "        l, r = i + 1, n - 1", "        while l < r:", "            s = nums[i] + nums[l] + nums[r]", "            if s < 0: l += 1", "            elif s > 0: r -= 1", "            else:", "                res.append([nums[i], nums[l], nums[r]])", "                while l < r and nums[l] == nums[l+1]: l += 1", "                while l < r and nums[r] == nums[r-1]: r -= 1", "                l, r = l + 1, r - 1", "    return res"],
    build: function () {
      var raw = [-1, 0, 1, 2, -1, -4], a = raw.slice().sort(function (x, y) { return x - y; }), n = a.length, res = [], F = [];
      function draw(i, l, r, hit, sorted) {
        var arr = sorted ? a : raw, s = "";
        arr.forEach(function (v, j) {
          var cls = hit && (j === i || j === l || j === r) ? "f-G" : j === i ? "f-p" : j === l || j === r ? "f-o" : "";
          s += H.g("c" + (sorted ? a.indexOf(v) + "_" + j : j), 62 + j * 60, 60, H.box(44, 38, String(v), cls, "b" + (hit && (j === i || j === l || j === r) ? " w" : "")));
        });
        if (i != null) s += ptr("pi", 62 + i * 60, 102, "i", "p");
        if (l != null && l < n) s += ptr("pl", 62 + l * 60, 132, "l", "o");
        if (r != null && r >= 0) s += ptr("pr", 62 + r * 60, 132, "r", "o");
        s += txt("res", 20, 178, "res = " + (res.length ? JSON.stringify(res).replace(/,/g, ", ") : "[]"), "sm mono b c-g", "start");
        return s;
      }
      F.push({ cap: "原数组 [-1, 0, 1, 2, -1, -4]。", svg: draw(null, null, null, false, false), line: 1 });
      F.push({ cap: "先排序：相同的数挨在一起（方便去重），并且可以用双指针根据和的大小移动。", svg: draw(null, null, null, false, true), line: 2 });
      for (var i = 0; i < n - 2; i++) {
        if (a[i] > 0) { F.push({ cap: "nums[i] > 0，后面都更大，不可能和为 0，直接结束。", svg: draw(i, null, null, false, true), line: 5 }); break; }
        if (i > 0 && a[i] === a[i - 1]) { F.push({ cap: "nums[" + i + "] 和前一个相同（" + a[i] + "），以它开头的组合已经找过，跳过——这是第一处去重。", svg: draw(i, null, null, false, true), line: 6, vars: { i: i } }); continue; }
        var l = i + 1, r = n - 1;
        F.push({ cap: "固定 nums[i]=" + a[i] + "，在它右边用 l、r 找两数之和 = " + (-a[i]) + "。", svg: draw(i, l, r, false, true), line: 7, vars: { i: i, l: l, r: r } });
        while (l < r) {
          var sum = a[i] + a[l] + a[r];
          if (sum < 0) { F.push({ cap: a[i] + " + " + a[l] + " + " + a[r] + " = " + sum + " < 0，和太小，l 右移。", svg: draw(i, l, r, false, true), line: [9, 10], vars: { i: i, l: l, r: r, s: sum } }); l++; }
          else if (sum > 0) { F.push({ cap: a[i] + " + " + a[l] + " + " + a[r] + " = " + sum + " > 0，和太大，r 左移。", svg: draw(i, l, r, false, true), line: [9, 11], vars: { i: i, l: l, r: r, s: sum } }); r--; }
          else {
            res.push([a[i], a[l], a[r]]);
            F.push({ cap: "和为 0，记录 [" + a[i] + ", " + a[l] + ", " + a[r] + "]。然后 l、r 跳过相同的值（第二处去重）再各走一步。", svg: draw(i, l, r, true, true), line: [9, 13], vars: { i: i, l: l, r: r, s: 0 }, t: 1.4 });
            while (l < r && a[l] === a[l + 1]) l++;
            while (l < r && a[r] === a[r - 1]) r--;
            l++; r--;
            if (l < r) F.push({ cap: "l、r 移动后继续找。", svg: draw(i, l, r, false, true), line: 16, vars: { i: i, l: l, r: r } });
          }
        }
      }
      F.push({ cap: "结果 [[-1, -1, 2], [-1, 0, 1]]。排序 O(n log n) + 外层 n × 双指针 n：时间 O(n²)，空间 O(1)（不计结果和排序栈）。", svg: draw(null, null, null, false, true), line: 17, t: 2 });
      return F;
    },
  });

  /* ---------------- 滑动窗口（3、76） ---------------- */
  SA.def("lc3", {
    title: "无重复字符的最长子串：滑动窗口 + 最近位置", w: 440, h: 230, dt: 1300,
    code: ["def lengthOfLongestSubstring(s):", "    last = {}  # 字符 -> 最近出现的下标", "    left = best = 0", "    for right, ch in enumerate(s):", "        if ch in last and last[ch] >= left:", "            left = last[ch] + 1", "        last[ch] = right", "        best = max(best, right - left + 1)", "    return best"],
    build: function () {
      var s = "pwwkew", last = {}, left = 0, best = 0, F = [], cw = 52, x0 = 70;
      function draw(right, dup) {
        var o = "";
        if (right != null) o += '<g data-k="win" style="' + H.tr(x0 + left * cw - 24, 30) + '">' + H.rect(0, 0, (right - left + 1) * cw - 4, 50, "bx f-ghost", 10).replace("f-ghost", "f-y") + "</g>";
        s.split("").forEach(function (c, j) {
          var cls = dup === j ? "f-r" : right != null && j >= left && j <= right ? "f-a" : "";
          o += cell("c" + j, x0 + j * cw, 55, c, cls, 40, 38, "b mono");
          o += txt("ix" + j, x0 + j * cw, 86, j, "xs mut");
        });
        if (right != null) { o += ptr("pl", x0 + left * cw, 112, "left", "p"); o += ptr("pr", x0 + right * cw, right === left ? 146 : 112, "right", "o"); }
        o += txt("lastt", 20, 178, "last = {" + Object.keys(last).map(function (k) { return k + ":" + last[k]; }).join(", ") + "}", "sm mono", "start");
        o += txt("bestt", 20, 204, "best = " + best, "sm mono b c-g", "start");
        return o;
      }
      F.push({ cap: "窗口 [left, right] 里始终没有重复字符。right 每次扩一格；遇到重复，left 直接跳到重复字符上次位置的后一格。", svg: draw(null), line: [2, 3] });
      for (var right = 0; right < s.length; right++) {
        var ch = s[right];
        if (ch in last && last[ch] >= left) {
          var dup = last[ch];
          F.push({ cap: "s[" + right + "]='" + ch + "' 在窗口里出现过（下标 " + dup + "）。", svg: draw(right, dup), line: 5, vars: { left: left, right: right, ch: ch } });
          left = dup + 1;
          F.push({ cap: "left 跳到 " + left + "，一步把重复的字符甩出窗口（不用一格格挪）。", svg: draw(right), line: 6, vars: { left: left, right: right, ch: ch } });
        }
        last[ch] = right; best = Math.max(best, right - left + 1);
        F.push({ cap: "记下 '" + ch + "' 的位置；窗口长度 " + (right - left + 1) + "，best = " + best + "。", svg: draw(right), line: [7, 8], vars: { left: left, right: right, best: best } });
      }
      F.push({ cap: "答案 3（例如 \"wke\"）。每个字符进出窗口各一次：时间 O(n)，空间 O(字符集大小)。", svg: draw(s.length - 1), line: 9, vars: { best: best }, t: 2 });
      return F;
    },
  });

  SA.def("lc76", {
    title: "最小覆盖子串：先扩右边凑齐，再缩左边", w: 440, h: 250, dt: 1100,
    code: ["def minWindow(s, t):", "    need = Counter(t); missing = len(t)", "    left, best = 0, (0, float('inf'))", "    for right, ch in enumerate(s):", "        if need[ch] > 0: missing -= 1", "        need[ch] -= 1", "        while missing == 0:", "            if right - left < best[1] - best[0]:", "                best = (left, right)", "            need[s[left]] += 1", "            if need[s[left]] > 0: missing += 1", "            left += 1", "    return '' if best[1] == float('inf') else s[best[0]:best[1]+1]"],
    build: function () {
      var s = "ADOBECODEBANC", t = "ABC", need = { A: 1, B: 1, C: 1 }, missing = 3, left = 0, best = null, F = [], cw = 31, x0 = 34;
      function g(c) { return need[c] || 0; }
      function draw(right, mode) {
        var o = "";
        if (best) o += '<g data-k="best" style="' + H.tr(x0 + best[0] * cw - 15, 30) + '">' + H.rect(0, 0, (best[1] - best[0] + 1) * cw, 52, "bx f-g", 8) + "</g>";
        if (right != null) o += '<g data-k="win" style="' + H.tr(x0 + left * cw - 13, 34) + '">' + H.rect(0, 0, Math.max(0, (right - left + 1) * cw - 4), 44, "bx f-y", 7) + "</g>";
        s.split("").forEach(function (c, j) {
          var inT = t.indexOf(c) >= 0;
          o += cell("c" + j, x0 + j * cw, 56, c, inT ? "f-a" : "", 26, 32, "b mono");
        });
        if (right != null) { o += ptr("pl", x0 + left * cw, 100, "L", "p"); o += ptr("pr", x0 + right * cw, 130, "R", "o"); }
        ["A", "B", "C"].forEach(function (c, k) {
          var v = g(c);
          o += H.g("nd" + c, 60 + k * 70, 178, H.rect(-28, -16, 56, 32, "bx " + (v > 0 ? "f-r" : "f-g")) + H.text(0, 0, "need[" + c + "]=" + v, "xs mono b"));
        });
        o += H.g("ms", 330, 178, H.rect(-52, -16, 104, 32, "bx " + (missing ? "f-o" : "f-G")) + H.text(0, 0, "missing = " + missing, "sm mono b" + (missing ? "" : " w")));
        o += txt("bt", 20, 220, "best = " + (best ? '"' + s.slice(best[0], best[1] + 1) + '"' : "无"), "sm mono b c-g", "start");
        return o;
      }
      F.push({ cap: "need 记录“还欠几个”，missing 是总共还欠几个字符。missing = 0 说明窗口已经覆盖了 t。", svg: draw(null), line: [2, 3], vars: { missing: 3 } });
      for (var right = 0; right < s.length; right++) {
        var ch = s[right];
        if (g(ch) > 0) missing--;
        need[ch] = g(ch) - 1;
        if (t.indexOf(ch) >= 0 || missing === 0) F.push({ cap: "R 扩到 '" + ch + "'" + (t.indexOf(ch) >= 0 ? (need[ch] >= 0 ? "，是需要的字符，missing → " + missing + "。" : "，需要但已经够了（need 变负 = 多余）。") : "。"), svg: draw(right), line: [5, 6], vars: { L: left, R: right, missing: missing } });
        while (missing === 0) {
          if (!best || right - left < best[1] - best[0]) { best = [left, right]; F.push({ cap: "覆盖了！记录更短的答案 \"" + s.slice(left, right + 1) + "\"，然后尝试缩左边。", svg: draw(right), line: [8, 9], vars: { L: left, R: right, missing: 0 } }); }
          var lc = s[left];
          need[lc] = g(lc) + 1;
          if (need[lc] > 0) missing++;
          left++;
          F.push({ cap: "移出 '" + lc + "'" + (missing ? "：它是必需的，missing → " + missing + "，停止缩，继续扩 R。" : "：移出后仍覆盖，继续缩。"), svg: draw(right), line: [10, 11, 12], vars: { L: left, R: right, missing: missing }, t: 0.8 });
        }
      }
      F.push({ cap: "答案 \"BANC\"。L、R 都只往右走：时间 O(|s| + |t|)，空间 O(字符集)。", svg: draw(null), line: 13, t: 2 });
      return F;
    },
  });

  /* ---------------- LC104 二叉树最大深度 ---------------- */
  SA.def("lc104", {
    title: "二叉树最大深度：递归“问左右子树要答案”", w: 440, h: 240, dt: 1300,
    code: ["def maxDepth(root):", "    if not root: return 0", "    l = maxDepth(root.left)", "    r = maxDepth(root.right)", "    return max(l, r) + 1"],
    build: function () {
      var T = { 3: { l: 9, r: 20, x: 150, y: 40 }, 9: { l: null, r: null, x: 80, y: 110 }, 20: { l: 15, r: 7, x: 220, y: 110 }, 15: { l: null, r: null, x: 175, y: 180 }, 7: { l: null, r: null, x: 265, y: 180 } };
      var ret = {}, stack = [], F = [], active = null;
      function draw() {
        var o = "";
        Object.keys(T).forEach(function (k) { var n = T[k]; [n.l, n.r].forEach(function (c) { if (c != null) o += '<g data-k="e' + k + "_" + c + '">' + H.line(n.x, n.y + 17, T[c].x, T[c].y - 17, "ln c-mut") + "</g>"; }); });
        Object.keys(T).forEach(function (k) {
          var n = T[k], on = +k === active, inS = stack.indexOf(+k) >= 0, done = ret[k] != null;
          o += H.g("n" + k, n.x, n.y, '<circle r="17" class="bx ' + (on ? "f-O" : done ? "f-g" : inS ? "f-o" : "f-a") + '"/>' + H.text(0, 0, k, "bt b" + (on ? " w" : "")));
          if (done) o += H.g("r" + k, n.x + 26, n.y - 16, H.chip("深 " + ret[k], "p-g"));
        });
        o += txt("st", 340, 20, "调用栈", "sm b mut");
        stack.forEach(function (k, idx) { o += H.g("s" + k, 340, 200 - idx * 34, H.rect(-40, -14, 80, 28, "bx " + (idx === stack.length - 1 ? "f-o" : "f-mut")) + H.text(0, 0, "maxDepth(" + k + ")", "xs mono")); });
        return o;
      }
      function rec(k) {
        if (k == null) return 0;
        stack.push(k); active = k;
        F.push({ cap: "进入 maxDepth(" + k + ")：先问左子树。", svg: draw(), line: 3, vars: { root: k } });
        var l = rec(T[k].l); active = k;
        if (T[k].l == null) F.push({ cap: "节点 " + k + " 的左子树为空，返回 0。", svg: draw(), line: 2, vars: { root: k, l: 0 } });
        var r = rec(T[k].r); active = k;
        if (T[k].r == null) F.push({ cap: "右子树也为空，返回 0。", svg: draw(), line: [2, 4], vars: { root: k, l: l, r: 0 } });
        ret[k] = Math.max(l, r) + 1;
        F.push({ cap: "节点 " + k + "：max(" + l + ", " + r + ") + 1 = <b>" + ret[k] + "</b>，返回给上一层。", svg: draw(), line: 5, vars: { root: k, l: l, r: r }, t: 1.2 });
        stack.pop(); active = stack.length ? stack[stack.length - 1] : null;
        return ret[k];
      }
      F.push({ cap: "树 [3, 9, 20, null, null, 15, 7]。深度 = 1 + 左右子树深度的较大值；空树深度为 0。", svg: draw(), line: 1 });
      rec(3);
      F.push({ cap: "根返回 3。每个节点访问一次：时间 O(n)；递归栈深度 = 树高 h：空间 O(h)。也可以用 BFS 层序遍历数层数。", svg: draw(), line: 5, t: 2 });
      return F;
    },
  });
})();
