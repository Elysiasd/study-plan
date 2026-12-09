/* 操作系统动图（第 7–10 天）+ GIL、MCP */
(function () {
  "use strict";
  var H = SA.H;
  function txt(k, x, y, s, cls, anchor) { return '<g data-k="' + k + '">' + H.text(x, y, s, cls, anchor) + "</g>"; }
  function bxk(k, x, y, w, h, label, cls, tcls) { return H.g(k, x, y, H.box(w, h, label, cls, tcls)); }

  /* ---- 第 7 天：进程 / 线程 / 协程切换 ---- */
  SA.def("pt-switch", {
    title: "进程、线程、协程：切换时到底换了什么", w: 440, h: 300, dt: 2300,
    build: function () {
      var spots = { "A.T1": [62, 150], "A.T2": [158, 150], "B.c1": [262, 163], "B.c2": [318, 163], "B.c3": [374, 163] };
      var S = [
        { run: "A.T1", hl: null, cap: "<b>进程</b>是资源分配单位：有独立的地址空间（页表）、文件描述符等。<b>线程</b>是 CPU 调度单位，同一进程的线程共享代码、堆和文件，各自有栈和寄存器。<b>协程</b>是用户态的执行流，由程序/运行时自己调度。" },
        { run: "A.T2", hl: "thread", cap: "<b>线程切换</b>（A.T1 → A.T2）：要进内核、由调度器选中，保存/恢复寄存器和栈指针；但地址空间不变，<b>不用换页表</b>，TLB 和缓存基本还热。" },
        { run: "B.c1", hl: "proc", cap: "<b>进程切换</b>（A → B）：除了线程切换的工作，还要<b>切换页表</b>（x86 上换 CR3），TLB 失效（PCID 可缓解），缓存里都是 A 的数据——间接开销往往比直接开销更大。" },
        { run: "B.c2", hl: "co", cap: "<b>协程切换</b>（c1 → c2）：在用户态完成，只保存少量寄存器（PC、SP 等），<b>不进内核</b>，大约几十到一两百纳秒。" },
        { run: "B.c3", hl: "co", cap: "协程栈也小：goroutine 初始栈 2KB 可按需增长，而 Linux 线程默认栈 8MB（虚拟内存）。所以一个进程能开几十万个协程，却开不了几十万个线程。" },
        { run: "B.c3", hl: "co", cap: "注意：协程是协作式的，一个协程做阻塞系统调用会卡住整个线程——除非运行时帮你处理（Go 会把阻塞的线程和调度器分离、换别的线程继续跑）。", t: 1.4 },
      ];
      return S.map(function (st) {
        var s = "";
        s += H.g("pA", 110, 150, H.rect(-100, -110, 200, 210, "bx " + (st.hl === "proc" ? "f-r" : "f-mut"), 12) + H.text(-88, -96, "进程 A", "sm b", "start") + H.rect(-88, -84, 176, 26, "bx f-p", 6) + H.text(0, -71, "页表 / 地址空间", "xs b") + H.rect(-88, -52, 176, 26, "bx f-t", 6) + H.text(0, -39, "代码 · 堆 · 文件（线程共享）", "xs b"));
        s += H.g("pB", 330, 150, H.rect(-100, -110, 200, 210, "bx " + (st.hl === "proc" ? "f-r" : "f-mut"), 12) + H.text(-88, -96, "进程 B", "sm b", "start") + H.rect(-88, -84, 176, 26, "bx f-p", 6) + H.text(0, -71, "页表 / 地址空间", "xs b") + H.rect(-88, -52, 176, 26, "bx f-t", 6) + H.text(0, -39, "代码 · 堆 · 文件", "xs b"));
        s += H.g("tA1", 62, 165, H.rect(-40, -38, 80, 76, "bx " + (st.hl === "thread" ? "f-o" : ""), 8) + H.text(0, -24, "线程 T1", "xs b") + H.text(0, 2, "栈", "xs mut") + H.text(0, 18, "寄存器", "xs mut"));
        s += H.g("tA2", 158, 165, H.rect(-40, -38, 80, 76, "bx " + (st.hl === "thread" ? "f-o" : ""), 8) + H.text(0, -24, "线程 T2", "xs b") + H.text(0, 2, "栈", "xs mut") + H.text(0, 18, "寄存器", "xs mut"));
        s += H.g("tB1", 318, 165, H.rect(-84, -38, 168, 76, "bx", 8) + H.text(0, 28, "线程 T1：里面跑着 3 个协程", "xs b"));
        ["c1", "c2", "c3"].forEach(function (c) { var p = spots["B." + c]; s += H.g("co" + c, p[0], p[1] + 7, '<circle r="15" class="bx ' + (st.hl === "co" ? "f-g" : "f-a") + '"/>' + H.text(0, 0, c, "xs b")); });
        var rp = spots[st.run];
        s += H.g("cpu", rp[0], rp[1] - 32, H.rect(-22, -10, 44, 20, "bx f-O", 10) + H.text(0, 0, "CPU", "xs b w") + '<path d="M0 10 L-5 4 L5 4Z" class="hd c-o"/>');
        // 开销条
        var bars = [["进程切换", 1, "proc", "μs 级 + 缓存/TLB 变冷"], ["线程切换", 0.62, "thread", "μs 级"], ["协程切换", 0.12, "co", "约百 ns"]];
        bars.forEach(function (b, i) {
          var y = 266 + i * 0, x = 20 + i * 140;
          s += '<g data-k="cb' + i + '">' + H.text(x, 260, b[0], "xs b" + (st.hl === b[2] ? " c-o" : ""), "start") + H.rect(x, 268, 120, 10, "bx f-mut", 5) + H.rect(x, 268, 120 * b[1], 10, "bx " + (st.hl === b[2] ? "f-O" : "f-a"), 5) + H.text(x, 290, b[3], "xs mut", "start") + "</g>";
        });
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  /* ---- 第 8 天：竞态、互斥锁、信号量、死锁、GIL ---- */
  SA.def("race", {
    title: "没有锁：count++ 丢失更新", dt: 1800,
    seq: { nosl: true, lanes: ["线程 T1", "内存 count", "线程 T2"], init: ["寄存器=?", "0", "寄存器=?"], row: 48, pad: 62, steps: [
      { cap: "count++ 在 CPU 上是三步：<b>读</b>到寄存器 → 寄存器 <b>+1</b> → <b>写</b>回内存。两个线程同时各做一次 +1。" },
      { m: { f: 1, t: 0, l: "读：0", c: "a" }, s: ["寄存器=0", null, null], cap: "T1 读到 0。" },
      { m: { f: 1, t: 2, l: "读：0", c: "o" }, s: [null, null, "寄存器=0"], cap: "T1 还没写回，T2 也读到了 0。" },
      { m: { f: 0, t: 1, l: "+1 后写回 1", c: "a" }, s: ["寄存器=1", "1", null], cap: "T1 加 1，写回 1。" },
      { m: { f: 2, t: 1, l: "+1 后写回 1", c: "o" }, s: [null, "1", "寄存器=1"], cap: "T2 也写回 1。<b>两次 +1，结果却是 1</b>——丢失更新。原因：读-改-写不是原子操作，中间可能被打断。", t: 1.6 },
    ] },
  });

  SA.def("mutex", {
    title: "互斥锁：同一时刻只有一个线程进临界区", dt: 1700,
    seq: { nosl: true, lanes: ["线程 T1", "锁 + count", "线程 T2"], init: ["运行", "空闲 · 0", "运行"], row: 42, pad: 62, steps: [
      { m: { f: 0, t: 1, l: "lock() ✓", c: "a" }, s: [null, "T1 持有 · 0", null], cap: "T1 加锁成功，进入临界区。" },
      { m: { f: 2, t: 1, l: "lock() ✗", c: "r" }, s: [null, null, "阻塞等待"], cap: "T2 加锁失败：互斥锁会让 T2 <b>休眠</b>进等待队列，不占 CPU（自旋锁则原地空转，适合极短的临界区）。" },
      { m: { f: 0, t: 1, l: "count++（读 0 写 1）", c: "a" }, s: [null, "T1 持有 · 1", null], cap: "T1 完整做完读-改-写。" },
      { m: { f: 0, t: 1, l: "unlock()", c: "g" }, s: [null, "空闲 · 1", null], cap: "T1 解锁，内核唤醒等待的 T2。" },
      { m: { f: 1, t: 2, l: "唤醒，拿到锁", c: "g" }, s: [null, "T2 持有 · 1", "运行"], cap: "T2 拿到锁。" },
      { m: { f: 2, t: 1, l: "count++（读 1 写 2）", c: "o" }, s: [null, "T2 持有 · 2", null], cap: "T2 读到的是 1，写回 2。" },
      { m: { f: 2, t: 1, l: "unlock()", c: "g" }, s: [null, "空闲 · 2", null], cap: "结果 2，正确。代价是串行化，所以<b>临界区要尽量短</b>；简单计数也可以用原子操作（CAS）。", t: 1.5 },
    ] },
  });

  SA.def("semaphore", {
    title: "信号量：生产者-消费者（缓冲区容量 3）", w: 440, h: 250, dt: 1900,
    build: function () {
      var S = [], buf = [], empty = 3, full = 0, pState = "", cState = "", n = 0;
      function snap(cap, hot) { S.push({ cap: cap, buf: buf.slice(), empty: empty, full: full, p: pState, c: cState, hot: hot }); }
      snap("empty = 空位数（初始 3），full = 产品数（初始 0）。另有一把互斥锁保护缓冲区本身。P（wait）= 减 1，不够就阻塞；V（signal）= 加 1 并唤醒等待者。");
      function produce(note) { empty--; buf.push(++n); full++; pState = ""; snap(note || "生产者：P(empty) → 放入产品 " + n + " → V(full)。", "p"); }
      function consume(note) { full--; var x = buf.shift(); empty++; cState = "取走 " + x; snap(note || "消费者：P(full) → 取走产品 " + x + " → V(empty)。", "c"); cState = ""; }
      produce(); produce(); consume(); produce(); produce("生产者连续生产，缓冲区满了：empty = 0。");
      pState = "阻塞：empty = 0"; snap("生产者再执行 P(empty)：empty 已经是 0，<b>阻塞</b>，直到有空位。", "p");
      consume("消费者取走一个，V(empty) 让 empty 变成 1，并<b>唤醒</b>生产者。");
      pState = ""; produce("生产者被唤醒，放入产品 " + (n + 1) + "。");
      snap("用条件变量写法：加锁后 <b>while</b>（缓冲区满）wait(cond)；wait 会原子地释放锁并睡眠，被唤醒后重新拿锁、<b>再检查一次条件</b>（防虚假唤醒）。", null);
      S[S.length - 1].t = 1.6;
      return S.map(function (st) {
        var s = "";
        s += bxk("P", 52, 120, 76, 46, "生产者", st.hot === "p" ? "f-o" : "", "b");
        s += bxk("C", 388, 120, 76, 46, "消费者", st.hot === "c" ? "f-o" : "", "b");
        for (var i = 0; i < 3; i++) s += '<g data-k="slot' + i + '">' + H.rect(150 + i * 50, 98, 44, 44, "bx f-ghost", 8) + "</g>";
        st.buf.forEach(function (x, i) { s += H.g("it" + x, 172 + i * 50, 120, H.box(36, 36, "#" + x, "f-a", "b"), { from: "translate(52px,120px)" }); });
        s += txt("bl", 222, 160, "缓冲区", "xs mut");
        s += H.g("se", 150, 40, H.rect(-60, -18, 120, 36, "bx " + (st.empty ? "f-g" : "f-r"), 8) + H.text(0, 0, "empty = " + st.empty, "sm mono b"));
        s += H.g("sf", 292, 40, H.rect(-60, -18, 120, 36, "bx " + (st.full ? "f-g" : "f-r"), 8) + H.text(0, 0, "full = " + st.full, "sm mono b"));
        if (st.p) s += txt("ps", 52, 160, st.p, "xs b c-r");
        if (st.c) s += txt("cs", 388, 160, st.c, "xs b c-g");
        s += txt("lg", 220, 214, "生产者：P(empty) → 加锁放入 → 解锁 → V(full)", "xs mut");
        s += txt("lg2", 220, 232, "消费者：P(full) → 加锁取出 → 解锁 → V(empty)", "xs mut");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("deadlock", {
    title: "死锁：循环等待，以及按顺序加锁破解", w: 440, h: 260, dt: 2100,
    build: function () {
      var P = { T1: [70, 130], T2: [270, 130], A: [170, 50], B: [170, 210] };
      var conds = ["互斥：锁一次只能一个人拿", "持有并等待：拿着一个再要另一个", "不可抢占：不能强行夺走别人的锁", "循环等待：T1 等 T2，T2 等 T1"];
      var S = [
        { e: [["A", "T1", "h"]], c: [0], cap: "T1 先锁 A。（实线 = 持有）" },
        { e: [["A", "T1", "h"], ["B", "T2", "h"]], c: [0], cap: "同时 T2 先锁 B。" },
        { e: [["A", "T1", "h"], ["B", "T2", "h"], ["T1", "B", "w"]], c: [0, 1, 2], cap: "T1 再要 B：被 T2 占着，等待。（虚线 = 等待）" },
        { e: [["A", "T1", "h"], ["B", "T2", "h"], ["T1", "B", "w"], ["T2", "A", "w"]], c: [0, 1, 2, 3], cyc: true, cap: "T2 再要 A：被 T1 占着。形成<b>环</b>：谁都等不到——<b>死锁</b>。四个条件同时满足。" },
        { e: [["A", "T1", "h"], ["T2", "A", "w"]], c: [0, 1, 2], fix: true, cap: "破解：规定<b>所有线程都按 A → B 的顺序加锁</b>。T2 想要 B 之前必须先拿 A，于是它在 A 上等，手里什么都没拿。" },
        { e: [["A", "T1", "h"], ["B", "T1", "h"], ["T2", "A", "w"]], c: [0, 1, 2], fix: true, cap: "T1 顺利拿到 B，干完活就会释放 A、B，T2 接着运行。破坏“循环等待”最常用；也可以 tryLock + 超时放弃（破坏“持有并等待”）。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        ["T1", "T2"].forEach(function (k) { s += H.g("n" + k, P[k][0], P[k][1], '<circle r="26" class="bx f-a"/>' + H.text(0, 0, "线程 " + k, "xs b")); });
        ["A", "B"].forEach(function (k) { s += H.g("n" + k, P[k][0], P[k][1], H.rect(-30, -18, 60, 36, "bx f-y", 6) + H.text(0, 0, "锁 " + k, "sm b")); });
        st.e.forEach(function (e) {
          var a = P[e[0]], b = P[e[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L;
          var cls = e[2] === "h" ? "c-g" : st.cyc ? "c-r dash" : "c-r dash";
          s += '<g data-k="e' + e.join("") + '">' + H.arrow(a[0] + ux * 30, a[1] + uy * 30, b[0] - ux * 30, b[1] - uy * 30, cls, true) + "</g>";
        });
        if (st.cyc) s += txt("cyc", 170, 130, "循环等待！", "sm b c-r");
        if (st.fix) s += txt("fix", 170, 248, "规则：先 A 后 B", "sm b c-g");
        conds.forEach(function (c, i) { var on = st.c.indexOf(i) >= 0; s += '<g data-k="c' + i + '">' + H.text(318, 40 + i * 44, (on ? "✔ " : "○ ") + c.split("：")[0], "sm b " + (on ? (i === 3 ? "c-r" : "c-o") : "mut"), "start") + H.text(318, 58 + i * 44, c.split("：")[1], "xs mut", "start") + "</g>"; });
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("gil", {
    title: "GIL：同一时刻只有一个线程执行 Python 字节码", w: 440, h: 230, dt: 1500,
    build: function () {
      // 时间 0..12（每格一个单位），段：[线程, 开始, 结束, 类型]
      var segs = [[0, 0, 2, "run"], [1, 2, 4, "run"], [2, 4, 5, "run"], [2, 5, 9, "io"], [0, 5, 7, "run"], [1, 7, 9, "run"], [0, 9, 11, "run"], [2, 9, 10, "run"], [1, 11, 12, "run"]];
      // 修正：保证 run 段不重叠
      segs = [[0, 0, 2, "run"], [1, 2, 4, "run"], [2, 4, 5, "run"], [2, 5, 9, "io"], [0, 5, 7, "run"], [1, 7, 9, "run"], [2, 9, 10, "run"], [0, 10, 12, "run"]];
      var caps = [
        "3 个 Python 线程跑在 4 核机器上。CPython 里有一把全局解释器锁（GIL），<b>拿到 GIL 的线程才能执行字节码</b>。",
        "T1 跑一段后（默认每 5ms 被要求让出），GIL 交给 T2。",
        "T3 拿到 GIL……",
        "T3 发起网络/磁盘 IO：<b>阻塞 IO 期间会释放 GIL</b>，别的线程可以继续跑。",
        "所以 IO 密集型任务（爬虫、调接口）用多线程依然有效：等待时间被重叠了。",
        "但 CPU 密集型任务：任何时刻只有一条色块在跑，4 个核也只用上 1 个。",
        "办法：multiprocessing 多进程（每个进程一把 GIL）、把热点放进会释放 GIL 的 C 扩展（如 NumPy），或 Python 3.13+ 的可选无 GIL（free-threaded）构建。",
      ];
      var col = ["f-A", "f-O", "f-G"], F = [];
      for (var step = 0; step < 7; step++) {
        var T = Math.min(12, step * 2 + 2), s = "", X = function (t) { return 70 + t * 29; };
        ["T1", "T2", "T3"].forEach(function (n, i) { s += '<g data-k="row' + i + '">' + H.text(56, 50 + i * 46, "线程 " + n, "sm b", "end") + H.line(70, 50 + i * 46, 420, 50 + i * 46, "lifeline") + "</g>"; });
        segs.forEach(function (g, j) {
          if (g[1] >= T) return;
          var e = Math.min(g[2], T), io = g[3] === "io";
          s += '<g data-k="g' + j + '">' + H.rect(X(g[1]), 50 + g[0] * 46 - 12, Math.max(2, X(e) - X(g[1]) - 2), 24, "bx " + (io ? "f-mut" : col[g[0]]), 4) + (io ? H.text((X(g[1]) + X(e)) / 2, 50 + g[0] * 46, "等 IO（已释放 GIL）", "xs mut") : H.text(X(g[1]) + 6, 50 + g[0] * 46, "持有 GIL", "xs w b", "start")) + "</g>";
        });
        s += '<g data-k="now" style="' + H.tr(X(T), 0) + '">' + H.line(0, 26, 0, 166, "ln c-r") + H.text(0, 180, "时间", "xs c-r") + "</g>";
        s += txt("lg", 220, 212, "任意时刻最多一个彩色块 = 同时只有一个线程在执行 Python 代码", "xs mut");
        F.push({ cap: caps[step], svg: s });
      }
      return F;
    },
  });

  /* ---- 第 9 天：虚拟内存 ---- */
  SA.def("vm-translate", {
    title: "地址翻译：虚拟地址 → TLB → 页表 → 物理地址", w: 440, h: 280, dt: 2000,
    build: function () {
      var S = [
        { va: "0x3A7C", split: false, cap: "程序里用的都是<b>虚拟地址</b>。页大小 4KB = 2¹² 字节，所以低 12 位是页内偏移，高位是虚拟页号（VPN）。" },
        { va: "0x3A7C", split: true, cap: "0x3A7C 拆成：VPN = 0x3，offset = 0xA7C。" },
        { va: "0x3A7C", split: true, tlb: "miss", cap: "MMU 先查 <b>TLB</b>（页表项的高速缓存）：没有 VPN 3 → <b>TLB 未命中</b>。" },
        { va: "0x3A7C", split: true, tlb: "miss", pt: true, cap: "去内存里查<b>页表</b>：VPN 3 → 物理页框号 PFN 7，有效位 = 1（页在内存里）。" },
        { va: "0x3A7C", split: true, tlb: "fill", pt: true, cap: "把 3 → 7 填进 TLB，下次就不用查页表了。" },
        { va: "0x3A7C", split: true, tlb: "fill", pa: "0x7A7C", cap: "物理地址 = PFN 7 拼上原来的偏移 A7C = <b>0x7A7C</b>。偏移不变，只换页号。" },
        { va: "0x3B10", split: true, tlb: "hit", pa: "0x7B10", cap: "再访问同一页的 0x3B10：<b>TLB 命中</b>，直接得到 0x7B10。x86-64 是 4 级页表，未命中要多次访存，所以 TLB 命中率很关键；大页（2MB/1GB）能减少 TLB 未命中。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        if (!st.split) s += H.g("va", 120, 40, H.rect(-90, -18, 180, 36, "bx f-a", 8) + H.text(0, 0, "虚拟地址 " + st.va, "sm mono b"));
        else s += H.g("va", 120, 40, H.rect(-90, -18, 70, 36, "bx f-o", 8) + H.text(-55, 0, "VPN " + st.va.slice(2, 3), "sm mono b") + H.rect(-16, -18, 106, 36, "bx f-a", 8) + H.text(37, 0, "偏移 " + st.va.slice(3), "sm mono b"));
        s += txt("val", 120, 72, "虚拟地址 " + st.va, "xs mut");
        // TLB
        var tl = [["1", "4"], ["2", "9"]]; if (st.tlb === "fill" || st.tlb === "hit") tl.push(["3", "7"]);
        s += H.g("tlbb", 330, 50, H.rect(-90, -36, 180, 100, "bx " + (st.tlb === "miss" ? "f-r" : st.tlb === "hit" ? "f-g" : "f-mut"), 10) + H.text(-80, -24, "TLB" + (st.tlb === "miss" ? "：未命中" : st.tlb === "hit" ? "：命中！" : ""), "xs b", "start"));
        tl.forEach(function (r, i) { s += H.g("tl" + r[0], 330, 46 + i * 20, H.text(-30, 0, "VPN " + r[0] + " → PFN " + r[1], "xs mono" + (r[0] === "3" && st.tlb === "hit" ? " b c-g" : ""), "start"), { from: "translate(120px,200px)" }); });
        // 页表
        s += txt("ptl", 60, 118, "页表（在内存里）", "xs b", "start");
        var rows = [["0", "2", 1], ["1", "4", 1], ["2", "9", 1], ["3", "7", 1], ["4", "-", 0]];
        rows.forEach(function (r, i) {
          var on = st.pt && r[0] === "3";
          s += H.g("pt" + i, 120, 140 + i * 24, H.rect(-60, -11, 120, 22, "bx " + (on ? "f-o" : ""), 3) + H.text(-50, 0, "VPN " + r[0], "xs mono", "start") + H.text(10, 0, "PFN " + r[1], "xs mono", "start") + H.text(64, 0, r[2] ? "有效" : "无效", "xs " + (r[2] ? "c-g" : "c-r"), "start"));
        });
        if (st.pa) s += H.g("pa", 330, 180, H.rect(-90, -20, 180, 40, "bx f-G", 8) + H.text(0, 0, "物理地址 " + st.pa, "sm mono b w"));
        if (st.pa) s += '<g data-k="pa-a">' + H.arrow(200, 112, 290, 158, "c-g", true) + "</g>";
        if (st.pt && !st.pa) s += '<g data-k="pt-a">' + H.arrow(182, 212, 260, 120, "c-o", true, 10) + "</g>";
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("page-fault", {
    title: "缺页中断：页不在内存时发生了什么", w: 440, h: 270, dt: 2000,
    build: function () {
      var S = [
        { st: 0, cap: "程序访问 VPN 5 的地址，但页表项<b>有效位 = 0</b>：这一页现在不在物理内存里。" },
        { st: 1, cap: "MMU 触发<b>缺页异常</b>（page fault），CPU 陷入内核。" },
        { st: 2, cap: "内核先检查地址是否合法（是否属于进程映射的某段区域）；非法访问会收到 SIGSEGV（段错误）。" },
        { st: 3, cap: "找一个空闲物理页框；没有空闲的就用<b>页面置换算法</b>挑一页换出（脏页要先写回磁盘）。" },
        { st: 4, cap: "从磁盘（swap 区或映射的文件）把这页读进页框 2。读盘期间进程睡眠，CPU 去跑别的进程。" },
        { st: 5, cap: "更新页表：VPN 5 → PFN 2，有效位 = 1。" },
        { st: 6, cap: "返回用户态，<b>重新执行</b>刚才那条指令，这次成功。要读磁盘的叫 major fault（慢，毫秒级）；第一次访问刚 malloc 的内存只需分配一个清零页，叫 minor fault。", t: 1.6 },
      ];
      return S.map(function (o) {
        var t = o.st, s = "";
        s += H.g("cpu", 70, 50, H.rect(-56, -24, 112, 48, "bx " + (t === 1 || t === 2 ? "f-r" : t === 6 ? "f-g" : "f-a"), 8) + H.text(0, -8, t >= 1 && t <= 5 ? "内核态" : "用户程序", "xs b") + H.text(0, 10, "访问 VPN 5", "xs mono"));
        s += txt("ptt", 190, 18, "页表", "xs b", "start");
        [["4", "PFN 1", 1], ["5", t >= 5 ? "PFN 2" : "—", t >= 5 ? 1 : 0], ["6", "PFN 0", 1]].forEach(function (r, i) {
          var on = r[0] === "5";
          s += H.g("pt" + i, 240, 40 + i * 24, H.rect(-50, -11, 100, 22, "bx " + (on ? (t >= 5 ? "f-g" : "f-r") : ""), 3) + H.text(-42, 0, "VPN " + r[0], "xs mono", "start") + H.text(8, 0, r[1], "xs mono", "start") + H.text(56, 0, r[2] ? "有效" : "无效", "xs " + (r[2] ? "c-g" : "c-r"), "start"));
        });
        s += txt("mt", 30, 140, "物理内存（页框）", "xs b", "start");
        for (var i = 0; i < 4; i++) {
          var lab = i === 0 ? "VPN 6" : i === 1 ? "VPN 4" : i === 2 ? (t >= 4 ? "VPN 5" : "空闲") : "别的进程";
          s += H.g("fr" + i, 62 + i * 76, 172, H.rect(-34, -20, 68, 40, "bx " + (i === 2 ? (t === 3 ? "f-y" : t >= 4 ? "f-g" : "f-ghost") : "f-mut"), 6) + H.text(0, -6, "页框 " + i, "xs mut") + H.text(0, 9, lab, "xs b"));
        }
        s += H.g("disk", 380, 60, H.rect(-46, -30, 92, 60, "bx f-mut", 12) + H.text(0, -8, "磁盘", "xs b") + H.text(0, 10, "swap / 文件", "xs mut"));
        if (t >= 4) s += H.g("pg", t === 4 ? 214 : 214, 172, H.rect(-18, -10, 36, 20, "bx f-O", 4) + H.text(0, 0, "页", "xs b w"), { from: "translate(380px,60px)", op: t === 4 ? 1 : 0 });
        if (t === 1) s += '<g data-k="ex">' + H.arrow(190, 64, 130, 58, "c-r", true) + H.text(160, 90, "缺页异常", "xs b c-r") + "</g>";
        if (t === 6) s += txt("ok", 70, 92, "✔ 重新执行成功", "xs b c-g");
        var steps = ["① 访问", "② 陷入内核", "③ 查合法性", "④ 找页框", "⑤ 读磁盘", "⑥ 改页表", "⑦ 重新执行"];
        steps.forEach(function (n, i) { s += '<g data-k="sp' + i + '">' + H.text(18 + i * 60, 240, n, "xs " + (i === t ? "b c-o" : i < t ? "c-g" : "mut"), "start") + "</g>"; });
        return { cap: o.cap, svg: s, t: o.t };
      });
    },
  });

  SA.def("page-replace", {
    title: "页面置换：LRU vs Clock（3 个页框）", w: 440, h: 280, dt: 1300,
    build: function () {
      var refs = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2], F = [];
      var lru = [], lruMiss = 0, clk = [null, null, null], bit = [0, 0, 0], hand = 0, clkMiss = 0;
      function draw(i, lh, ch, lv, cv) {
        var s = "", cw = 31;
        refs.forEach(function (r, j) { s += H.g("r" + j, 30 + j * cw, 30, H.box(26, 26, String(r), j === i ? "f-O" : j < i ? "f-mut" : "", "sm b" + (j === i ? " w" : ""))); });
        if (i != null) s += H.g("rp", 30 + i * cw, 56, '<path d="M0 -6 L-5 2 L5 2Z" class="hd c-o"/>');
        s += txt("lt", 18, 86, "LRU：换出最久没用过的", "sm b", "start");
        s += txt("lm", 422, 86, "缺页 " + lruMiss + " 次", "sm b c-r", "end");
        lru.forEach(function (p, k) { s += H.g("l" + p, 60 + k * 70, 120, H.box(56, 34, String(p), p === lv ? (lh ? "f-g" : "f-o") : "f-a", "b")); });
        s += txt("lo", 280, 120, "← 越靠左越久没用", "xs mut", "start");
        s += txt("ct", 18, 168, "Clock：指针转圈，访问位 1 → 清 0 跳过，0 → 换出", "sm b", "start");
        s += txt("cm", 422, 190, "缺页 " + clkMiss + " 次", "sm b c-r", "end");
        clk.forEach(function (p, k) {
          s += H.g("cf" + k, 60 + k * 70, 214, H.rect(-28, -17, 56, 34, "bx " + (p === null ? "f-ghost" : k === cv ? (ch ? "f-g" : "f-o") : "f-a"), 6) + H.text(0, 0, p === null ? "空" : String(p), "bt b") + H.text(0, 28, "访问位 " + bit[k], "xs mono " + (bit[k] ? "c-g" : "mut")));
        });
        s += H.g("hand", 60 + hand * 70, 262, '<path d="M0 -12 L-6 -2 L6 -2Z" class="hd c-p"/>' + H.text(0, 6, "指针", "xs b c-p"));
        return s;
      }
      F.push({ cap: "访问序列 7 0 1 2 0 3 0 4 2 3 0 3 2，内存只有 3 个页框。命中 = 页已在内存；缺页 = 要换入。", svg: draw(null) });
      refs.forEach(function (r, i) {
        // LRU
        var li = lru.indexOf(r), lh = li >= 0, lcap;
        if (lh) { lru.splice(li, 1); lru.push(r); lcap = "LRU 命中"; }
        else { lruMiss++; if (lru.length === 3) { var ev = lru.shift(); lcap = "LRU 缺页，换出最久未用的 " + ev; } else lcap = "LRU 缺页，放入空页框"; lru.push(r); }
        // Clock
        var ci = clk.indexOf(r), ch = ci >= 0, ccap, cv;
        if (ch) { bit[ci] = 1; cv = ci; ccap = "Clock 命中，访问位置 1"; }
        else {
          clkMiss++;
          var skipped = [];
          while (clk[hand] !== null && bit[hand] === 1) { bit[hand] = 0; skipped.push(clk[hand]); hand = (hand + 1) % 3; }
          var old = clk[hand]; clk[hand] = r; bit[hand] = 1; cv = hand; hand = (hand + 1) % 3;
          ccap = "Clock 缺页" + (skipped.length ? "，给 " + skipped.join("、") + " 第二次机会（清 0）" : "") + (old !== null ? "，换出 " + old : "，放入空页框");
        }
        F.push({ cap: "访问 <b>" + r + "</b>：" + lcap + "；" + ccap + "。", svg: draw(i, lh, ch, r, cv), vars: { LRU缺页: lruMiss, Clock缺页: clkMiss } });
      });
      F.push({ cap: "LRU 缺页 " + lruMiss + " 次，Clock " + clkMiss + " 次。LRU 效果好，但每次访问都要更新顺序，硬件难实现；Clock 只用一个访问位近似 LRU，开销小，Linux 用的是类似思路的多链表近似 LRU。", svg: draw(null), vars: { LRU缺页: lruMiss, Clock缺页: clkMiss }, t: 2 });
      return F;
    },
  });

  /* ---- 第 10 天：IO 多路复用 ---- */
  SA.def("select-epoll", {
    title: "select / poll 每次全扫 vs epoll 只报就绪", w: 440, h: 290, dt: 1900,
    build: function () {
      var S = [
        { cap: "服务器同时盯着 8 个连接（fd），某一时刻只有 fd3、fd6 有数据。" },
        { sel: "copy", cap: "<b>select/poll</b>：每次调用都把<b>整个 fd 集合</b>从用户态拷进内核。" },
        { sel: "scan", cap: "内核<b>挨个检查全部 8 个</b> fd 是否就绪：O(n)。没有就绪就睡眠，醒来还要再扫一遍。" },
        { sel: "ret", cap: "返回后，用户程序还得<b>再遍历一遍</b>才知道是哪几个就绪。select 还有 1024 个 fd 的上限（FD_SETSIZE），poll 用数组去掉了上限，但仍是 O(n)。" },
        { ep: "reg", cap: "<b>epoll</b>：先用 epoll_ctl 把 fd 注册进内核的红黑树，<b>只注册一次</b>。" },
        { ep: "cb3", cap: "fd3 有数据到达：内核协议栈处理完后触发回调，把 fd3 放进<b>就绪链表</b>。" },
        { ep: "cb6", cap: "fd6 也就绪，进入就绪链表。" },
        { ep: "wait", cap: "epoll_wait 直接返回就绪链表里的 fd3、fd6：开销和<b>就绪数</b>成正比，不随连接总数增长。连接多、活跃少（典型的长连接服务器）时差距巨大。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        s += txt("t1", 14, 18, "select / poll", "sm b", "start");
        for (var i = 0; i < 8; i++) {
          var rdy = i === 3 || i === 6, on = st.sel === "scan" || (st.sel === "ret" && rdy);
          s += H.g("s" + i, 44 + i * 50, 70, H.box(40, 28, "fd" + i, on ? (rdy ? "f-g" : "f-y") : rdy ? "f-a" : "", "xs b"));
        }
        s += txt("su", 20, 34, "用户态", "xs mut", "start") + txt("sk", 20, 106, "", "xs mut", "start");
        if (st.sel === "copy") s += '<g data-k="cp">' + H.arrow(220, 38, 220, 54, "c-o", true) + H.text(232, 42, "拷贝整个 fd 集合 → 内核", "xs b c-o", "start") + "</g>";
        if (st.sel === "scan") s += txt("sc", 220, 104, "内核逐个检查 fd0 … fd7（检查了 8 个）", "xs b c-y");
        if (st.sel === "ret") s += txt("sr", 220, 104, "返回后用户态再遍历 8 个，找到 fd3、fd6", "xs b c-g");
        s += '<g data-k="sep">' + H.line(10, 124, 430, 124, "grid") + "</g>";
        s += txt("t2", 14, 144, "epoll", "sm b", "start");
        var reg = !!st.ep;
        s += '<g data-k="rb">' + H.rect(14, 156, 250, 74, "bx " + (reg ? "f-t" : "f-ghost"), 10) + H.text(22, 168, reg ? "兴趣列表（红黑树，epoll_ctl 注册）" : "", "xs b", "start") + "</g>";
        for (var j = 0; j < 8; j++) {
          var rx = 40 + (j % 4) * 58, ry = 192 + Math.floor(j / 4) * 26, hot = (j === 3 && st.ep && st.ep !== "reg") || (j === 6 && (st.ep === "cb6" || st.ep === "wait"));
          if (reg) s += H.g("e" + j, rx, ry, H.box(44, 20, "fd" + j, hot ? "f-g" : "", "xs"));
        }
        s += '<g data-k="rl">' + H.rect(290, 156, 136, 74, "bx " + (reg ? "f-y" : "f-ghost"), 10) + H.text(298, 168, reg ? "就绪链表" : "", "xs b", "start") + "</g>";
        if (st.ep === "cb3" || st.ep === "cb6" || st.ep === "wait") s += H.g("r3", 326, 200, H.box(44, 22, "fd3", "f-G", "xs b w"), { from: "translate(214px,192px)" });
        if (st.ep === "cb6" || st.ep === "wait") s += H.g("r6", 384, 200, H.box(44, 22, "fd6", "f-G", "xs b w"), { from: "translate(156px,218px)" });
        if (st.ep === "cb3") s += txt("cbt", 358, 244, "回调：fd3 就绪", "xs b c-g");
        if (st.ep === "wait") s += '<g data-k="ret">' + H.arrow(358, 232, 358, 262, "c-g", true) + H.text(358, 276, "epoll_wait 只返回 [fd3, fd6]", "xs b c-g") + "</g>";
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("lt-et", {
    title: "水平触发 LT vs 边缘触发 ET", w: 440, h: 250, dt: 2100,
    build: function () {
      var S = [
        { lt: 4, et: 4, ln: "通知：可读", en: "通知：可读（有新数据）", cap: "socket 收到 4KB。两种模式第一次 epoll_wait 都会通知“可读”。" },
        { lt: 3, et: 3, ln: "读走 1KB", en: "读走 1KB", cap: "程序每次只读 1KB，缓冲区还剩 3KB。" },
        { lt: 3, et: 3, ln: "再次通知：可读", en: "没有通知！", bad: true, cap: "再调 epoll_wait：<b>LT</b> 只要缓冲区还有数据就一直通知；<b>ET</b> 只在状态变化（有新数据到达）时通知一次——剩下 3KB 没人管，可能永远卡住。" },
        { lt: 0, et: 0, ln: "继续读完", en: "循环 read 到 EAGAIN", cap: "ET 的正确写法：fd 设为<b>非阻塞</b>，收到通知后<b>循环 read 直到返回 EAGAIN</b>，把数据读干净。" },
        { lt: 0, et: 0, ln: "", en: "", cap: "ET 通知次数少、效率高（Nginx 使用 ET），但必须一次读完；LT 编程简单、不易漏数据。epoll 默认是 LT，select/poll 只有 LT 语义。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        [["lt", "LT 水平触发", 20], ["et", "ET 边缘触发", 230]].forEach(function (m) {
          var lv = st[m[0]], x = m[2];
          s += '<g data-k="h' + m[0] + '">' + H.text(x + 95, 20, m[1], "sm b") + H.rect(x, 40, 190, 34, "bx f-ghost", 6) + H.text(x + 95, 90, "接收缓冲区（KB）", "xs mut") + "</g>";
          for (var i = 0; i < 4; i++) s += H.g(m[0] + "kb" + i, x + 26 + i * 46, 57, H.box(40, 26, "1KB", i < lv ? "f-a" : "f-ghost", "xs b"), { op: i < lv ? 1 : 0.25 });
          var note = m[0] === "lt" ? st.ln : st.en, bad = m[0] === "et" && st.bad;
          if (note) s += H.g("n" + m[0], x + 95, 130, H.rect(-90, -16, 180, 32, "bx " + (bad ? "f-r" : "f-g"), 8) + H.text(0, 0, note, "xs b"));
        });
        s += txt("tip", 220, 196, "LT：“还有数据”就一直提醒", "xs mut");
        s += txt("tip2", 220, 216, "ET：只在“从无到有 / 新数据到达”那一刻提醒一次", "xs mut");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("reactor", {
    title: "Reactor：一个事件循环分发所有 IO 事件", w: 440, h: 270, dt: 1900,
    build: function () {
      var P = { cli: [50, 130], rea: [210, 130], acc: [370, 50], hdl: [370, 130], pool: [370, 220] };
      var S = [
        { tok: null, cap: "Reactor = epoll 事件循环 + 分发：<b>只在 IO 就绪时才去处理</b>，一个线程就能服务成千上万个连接。" },
        { tok: ["cli", "rea", "连接事件"], cap: "新客户端连接：监听 socket 可读，epoll_wait 返回。" },
        { tok: ["rea", "acc", "连接事件"], hl: "acc", cap: "Reactor 把它分发给 <b>Acceptor</b>：accept() 拿到新连接 fd，注册进 epoll。" },
        { tok: ["cli", "rea", "可读事件"], cap: "客户端发来请求数据：这个连接的 fd 可读。" },
        { tok: ["rea", "hdl", "可读事件"], hl: "hdl", cap: "分发给这个连接的 <b>Handler</b>：read → 解析 → 处理 → write。" },
        { tok: ["hdl", "pool", "耗时任务"], hl: "pool", cap: "业务很耗时就丢给<b>线程池</b>，别阻塞事件循环；处理完再交回 Reactor 去写响应。" },
        { tok: null, multi: true, cap: "<b>主从 Reactor</b>：主 Reactor 只负责 accept，把连接分给多个从 Reactor（各有自己的 epoll 和线程）处理读写，能用满多核。Netty、Nginx（多 worker）都是这个思路；Redis 主要是单 Reactor 单线程，6.0 起网络读写可以多线程。", t: 1.8 },
      ];
      return S.map(function (st) {
        var s = "";
        s += H.g("cli", 50, 130, H.rect(-36, -40, 72, 80, "bx f-mut", 10) + H.text(0, -20, "客户端", "xs b") + H.text(0, 0, "×N", "sm b mut") + H.text(0, 20, "连接", "xs mut"));
        if (!st.multi) s += H.g("rea", 210, 130, H.rect(-62, -44, 124, 88, "bx f-a", 12) + H.text(0, -20, "Reactor", "sm b") + H.text(0, 2, "while True:", "xs mono") + H.text(0, 20, "epoll_wait → 分发", "xs mono"));
        else {
          s += H.g("rea", 200, 70, H.rect(-62, -26, 124, 52, "bx f-a", 12) + H.text(0, -8, "主 Reactor", "sm b") + H.text(0, 12, "只 accept", "xs mono"));
          s += H.g("sub1", 160, 190, H.rect(-56, -26, 112, 52, "bx f-t", 12) + H.text(0, -8, "从 Reactor 1", "xs b") + H.text(0, 12, "epoll + 线程", "xs mono"));
          s += H.g("sub2", 290, 190, H.rect(-56, -26, 112, 52, "bx f-t", 12) + H.text(0, -8, "从 Reactor 2", "xs b") + H.text(0, 12, "epoll + 线程", "xs mono"));
          s += '<g data-k="ms">' + H.arrow(190, 96, 165, 162, "c-a", true) + H.arrow(212, 96, 285, 162, "c-a", true) + H.text(250, 128, "分配连接", "xs c-a b") + "</g>";
        }
        if (!st.multi) {
          [["acc", "Acceptor", "accept()"], ["hdl", "Handler", "read/处理/write"], ["pool", "线程池", "耗时业务"]].forEach(function (b) {
            var p = P[b[0]];
            s += H.g(b[0], p[0], p[1], H.rect(-62, -26, 124, 52, "bx " + (st.hl === b[0] ? "f-o" : ""), 10) + H.text(0, -8, b[1], "xs b") + H.text(0, 12, b[2], "xs mono mut"));
          });
          s += '<g data-k="wires">' + H.line(272, 120, 308, 60, "ln c-mut dash") + H.line(272, 130, 308, 130, "ln c-mut dash") + H.line(370, 156, 370, 194, "ln c-mut dash") + "</g>";
        }
        if (st.tok) {
          var a = P[st.tok[0]], b = P[st.tok[1]];
          s += H.g("tok" + st.tok[2] + st.tok[0], b[0], b[1] - 2, H.rect(-34, -11, 68, 22, "bx f-O", 11) + H.text(0, 0, st.tok[2], "xs b w"), { from: "translate(" + a[0] + "px," + a[1] + "px)" });
        }
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("mcp", {
    title: "MCP：Host、Client、Server 怎么配合", dt: 1500,
    seq: { nosl: true, lanes: ["Host（AI 应用）", "MCP Client", "MCP Server"], row: 34, pad: 66, steps: [
      { m: { f: 0, t: 1, l: "为每个 Server 建一个 Client", c: "mut" }, cap: "<b>Host</b> 是 AI 应用（如桌面助手、IDE）。它为每个要连的 Server 创建一个 <b>Client</b>，一对一连接。" },
      { m: { f: 1, t: 2, l: "initialize（版本、能力）", c: "a" }, cap: "Client 与 <b>Server</b>（提供某个工具/数据源的程序）握手，协商协议版本和能力。消息格式是 JSON-RPC 2.0，传输用 stdio（本地）或 Streamable HTTP（远程）。" },
      { m: { f: 2, t: 1, l: "能力：tools / resources / prompts", c: "o" }, cap: "Server 声明它提供：tools（可调用的函数）、resources（可读的数据）、prompts（提示模板）。" },
      { m: { f: 1, t: 2, l: "tools/list", c: "a" }, cap: "Client 拉取工具列表。" },
      { m: { f: 2, t: 1, l: "工具名 + 描述 + JSON Schema", c: "o" }, cap: "每个工具带描述和参数的 JSON Schema，Host 把它们交给模型看。" },
      { m: { f: 0, t: 1, l: "模型决定调用 search", c: "mut" }, cap: "模型在对话中决定调用某个工具。" },
      { m: { f: 1, t: 2, l: "tools/call search {…}", c: "a" }, cap: "Client 发 tools/call。" },
      { m: { f: 2, t: 1, l: "结果", c: "g" }, cap: "Server 执行后返回结果。" },
      { m: { f: 1, t: 0, l: "结果交回模型", c: "g" }, cap: "MCP 解决的是 <b>M×N 集成</b>问题：M 个 AI 应用 × N 个工具，原本要写 M×N 套对接；统一协议后各写一次，变成 M+N。", t: 1.6 },
    ] },
  });
})();
