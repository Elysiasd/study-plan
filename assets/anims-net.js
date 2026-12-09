/* 计算机网络动图（第 1–5 天） */
(function () {
  "use strict";
  var H = SA.H;
  function txt(k, x, y, s, cls, anchor) { return '<g data-k="' + k + '">' + H.text(x, y, s, cls, anchor) + "</g>"; }

  /* ---- 第 1 天 ---- */
  SA.def("tcp-3way", {
    title: "TCP 三次握手（带状态变化）", dt: 1900,
    seq: { lanes: ["客户端", "服务端"], init: ["CLOSED", "LISTEN"], row: 56, steps: [
      { cap: "服务端调用 listen() 进入 <b>LISTEN</b>，等待连接；客户端还是 CLOSED。" },
      { m: { f: 0, t: 1, l: "SYN  seq=x", c: "a" }, s: ["SYN_SENT", null], cap: "① 客户端发 <b>SYN</b>，带上自己随机选的初始序号 x（ISN），进入 SYN_SENT。" },
      { m: { f: 1, t: 0, l: "SYN+ACK  seq=y  ack=x+1", c: "o" }, s: [null, "SYN_RCVD"], cap: "② 服务端回 <b>SYN+ACK</b>：ack=x+1 表示“x 收到了”，同时带上自己的初始序号 y，进入 SYN_RCVD。" },
      { m: { f: 0, t: 1, l: "ACK  ack=y+1", c: "g" }, s: ["ESTABLISHED", null], cap: "③ 客户端回 <b>ACK</b>（ack=y+1），发出后自己就进入 ESTABLISHED。第三次握手已经可以携带数据。" },
      { s: [null, "ESTABLISHED"], cap: "服务端收到 ACK 也进入 ESTABLISHED。三次交换后，双方都确认了“我能发、你能收”，并同步了彼此的初始序号。", t: 1.6 },
    ] },
  });

  SA.def("tcp-old-syn", {
    title: "为什么不是两次：迟到的旧 SYN", dt: 2100,
    seq: { lanes: ["客户端", "服务端"], init: ["CLOSED", "LISTEN"], row: 54, steps: [
      { cap: "客户端很早以前发过一个 SYN（seq=90），它在网络里滞留了；客户端早已超时放弃。" },
      { m: { f: 0, t: 1, l: "旧 SYN  seq=90（迟到）", c: "mut", dy: 64 }, s: [null, "SYN_RCVD"], cap: "这个旧 SYN 现在才到。服务端以为有新连接，回应并进入 SYN_RCVD。<b>如果只有两次握手，服务端此刻就算“已建立”</b>，白白分配缓冲区等数据。" },
      { m: { f: 1, t: 0, l: "SYN+ACK  ack=91", c: "o" }, cap: "服务端回 SYN+ACK。" },
      { m: { f: 0, t: 1, l: "RST", c: "r" }, s: [null, "LISTEN"], cap: "客户端发现这个确认对应的不是自己想要的连接，回 <b>RST</b>。服务端释放这条半连接，回到 LISTEN。第三次握手给了客户端<b>确认或否决</b>的机会。" },
      { note: { lane: 0, text: "另一个原因：双方都要确认对方收到了自己的初始序号" }, cap: "另外，序号要双向同步：客户端的 x 由服务端的 ack 确认，服务端的 y 必须由客户端的第三次 ACK 确认。两次只能确认一个方向。", t: 1.6 },
    ] },
  });

  SA.def("tcp-4way", {
    title: "TCP 四次挥手（带状态变化）", dt: 1900,
    seq: { lanes: ["客户端（主动关闭）", "服务端"], init: ["ESTABLISHED", "ESTABLISHED"], row: 48, pad: 80, steps: [
      { m: { f: 0, t: 1, l: "FIN  seq=u", c: "a" }, s: ["FIN_WAIT_1", null], cap: "① 客户端调用 close()，发 <b>FIN</b>：我没有数据要发了。进入 FIN_WAIT_1。" },
      { m: { f: 1, t: 0, l: "ACK  ack=u+1", c: "g" }, s: ["FIN_WAIT_2", "CLOSE_WAIT"], cap: "② 服务端先回 <b>ACK</b>，进入 CLOSE_WAIT；客户端收到后进入 FIN_WAIT_2。现在是<b>半关闭</b>：服务端还能继续发。" },
      { m: { f: 1, t: 0, l: "剩余数据…", c: "mut", dy: 40 }, cap: "服务端把还没发完的数据发完，客户端照常接收。" },
      { m: { f: 1, t: 0, l: "FIN  seq=w", c: "o" }, s: [null, "LAST_ACK"], cap: "③ 服务端应用也调用 close()，发 <b>FIN</b>，进入 LAST_ACK。" },
      { m: { f: 0, t: 1, l: "ACK  ack=w+1", c: "g" }, s: ["TIME_WAIT", null], cap: "④ 客户端回 <b>ACK</b>，进入 TIME_WAIT，开始等 2MSL。" },
      { s: [null, "CLOSED"], cap: "服务端收到 ACK，立刻 CLOSED。" },
      { gap: 20, s: ["CLOSED", null], cap: "客户端等满 2MSL 才 CLOSED。<b>为什么四次</b>：服务端收到 FIN 时可能还有数据要发，所以 ACK 和自己的 FIN 分两次发。若此时恰好没数据要发，②③ 可以合并成三次。", t: 1.8 },
    ] },
  });

  SA.def("tcp-timewait", {
    title: "TIME_WAIT 为什么等 2MSL", dt: 2000,
    build: function () {
      var fr = SA.seq({ lanes: ["客户端", "服务端"], init: ["FIN_WAIT_2", "LAST_ACK"], row: 50, h: 300, steps: [
        { m: { f: 1, t: 0, l: "FIN", c: "o" }, s: ["TIME_WAIT", null], cap: "客户端收到服务端的 FIN，进入 TIME_WAIT，开始 2MSL 计时（MSL = 报文在网络中的最长存活时间）。" },
        { m: { f: 0, t: 1, l: "ACK", c: "g", lost: true }, cap: "最后一个 ACK <b>丢了</b>。服务端还停在 LAST_ACK。" },
        { m: { f: 1, t: 0, l: "FIN（超时重传）", c: "o", dy: 58 }, cap: "服务端等不到 ACK，超时重传 FIN。" },
        { m: { f: 0, t: 1, l: "ACK", c: "g" }, s: [null, "CLOSED"], cap: "<b>原因一</b>：客户端还在 TIME_WAIT，所以能再回一次 ACK，并重新开始 2MSL 计时。要是客户端已经关闭，只能回 RST，服务端就不能正常关闭。" },
        { gap: 16, s: ["CLOSED", null], cap: "<b>原因二</b>：等满 2MSL，这条连接在网络里残留的旧报文都已过期，之后用同样四元组（IP+端口）的新连接不会误收旧数据。Linux 固定等 60 秒。", t: 1.8 },
      ] });
      var fracs = [0.05, 0.3, 0.6, 0.05, 1];
      return fr.map(function (f, i) {
        var bar = '<g data-k="tbg">' + H.rect(20, 318, 400, 14, "bx f-mut", 7) + H.text(220, 306, "TIME_WAIT 计时（满格 = 2MSL）" + (i === 3 ? "：收到重传的 FIN，重新计时" : ""), "xs mut") + "</g>" +
          '<g data-k="tfg" style="transform-box:fill-box;transform-origin:left center;transform:scaleX(' + fracs[i] + ')">' + H.rect(20, 318, 400, 14, "bx f-A", 7) + "</g>";
        return { cap: f.cap, svg: f.svg + bar, t: f.t };
      });
    },
    w: 440, h: 340,
  });

  /* 推送方式对比：长轮询 / SSE / WebSocket */
  SA.def("push-compare", {
    title: "长轮询 vs SSE vs WebSocket：时间线对比", w: 440, h: 330, dt: 1700,
    build: function () {
      var rows = [
        { name: "长轮询", ev: [[0, "u", "请求"], [2, "d", "有消息→响应"], [2.35, "u", "立刻再请求"], [4.6, "d", "响应"], [4.95, "u", "再请求"]], hold: [[0.3, 2], [2.65, 4.6], [5.25, 6.6]] },
        { name: "SSE", ev: [[0, "u", "GET（event-stream）"], [1.4, "d", "data:"], [2.6, "d", "data:"], [3.6, "d", "data:"], [5.2, "d", "data:"]], hold: [[0.3, 6.6]] },
        { name: "WebSocket", ev: [[0, "u", "Upgrade"], [0.7, "d", "101"], [2, "d", "消息"], [2.8, "u", "消息"], [4, "u", "消息"], [4.7, "d", "消息"], [5.6, "d", "消息"]], hold: [] },
      ];
      var caps = [
        "三种都是“服务器有新消息时尽快告诉浏览器”。上线是客户端，下线是服务端，从左到右是时间。",
        "长轮询：发请求，服务端<b>扣住不回</b>，直到有消息或超时。SSE：一个 HTTP 请求，响应体一直不结束。WebSocket：先用 HTTP 发 Upgrade 握手。",
        "WebSocket 握手完成（101 Switching Protocols）后，变成一条<b>全双工</b>长连接。",
        "有新消息：长轮询这一次请求返回，客户端<b>马上再发</b>下一个；SSE 在同一个响应里多推一条 data:；WebSocket 双方随时可发。",
        "SSE 是<b>单向</b>的（只能服务器→浏览器），浏览器要发东西得另发普通请求；WebSocket 客户端也能随时发。",
        "长轮询每条消息都要一次完整的请求/响应，头部开销和延迟最大；SSE 断线后浏览器自动重连（可带 Last-Event-ID 续传）。",
        "大模型流式输出常用 <b>SSE</b>：只需服务器单向推、基于普通 HTTP、穿透代理容易。需要双向实时（协同编辑、游戏）才用 WebSocket。",
      ];
      var F = [], x = function (t) { return 96 + t * 52; };
      for (var step = 0; step < 7; step++) {
        var s = "";
        rows.forEach(function (r, ri) {
          var y0 = 24 + ri * 104, yc = y0 + 14, ys = y0 + 70;
          s += '<g data-k="row' + ri + '">' + H.text(8, y0 - 6, r.name, "sm b", "start") + H.text(70, yc, "客户端", "xs mut", "end") + H.text(70, ys, "服务端", "xs mut", "end") + H.line(78, yc, 432, yc, "lifeline") + H.line(78, ys, 432, ys, "lifeline") + "</g>";
          r.hold.forEach(function (h, hi) {
            if (h[0] > step + 0.5) return;
            var e = Math.min(h[1], step + 0.6);
            s += '<g data-k="h' + ri + "_" + hi + '">' + H.rect(x(h[0]), ys - 5, Math.max(4, x(e) - x(h[0])), 10, "fill-y", 3) + "</g>";
          });
          if (ri === 0 && step >= 1) s += txt("hl0", x(1.2), ys + 16, "服务端扣住请求", "xs c-y");
          if (ri === 1 && step >= 1) s += txt("hl1", x(3.2), ys + 16, "同一个响应一直不结束", "xs c-y");
          if (ri === 2 && step >= 2) s += txt("hl2", x(3.6), (yc + ys) / 2, "全双工", "xs mut");
          r.ev.forEach(function (e, ei) {
            if (e[0] > step) return;
            var up = e[1] === "u", xa = x(e[0]), xb = xa + 16, cls = up ? "c-a" : "c-o";
            s += '<g data-k="e' + ri + "_" + ei + '">' + (up ? H.arrow(xa, yc, xb, ys - 2, cls, true) : H.arrow(xa, ys, xb, yc + 2, cls, true)) + '<g class="sa-late">' + H.text(xb + 3, up ? ys - 14 : yc + 12, e[2], "xs " + cls, "start") + "</g></g>";
          });
        });
        F.push({ cap: caps[step], svg: s });
      }
      return F;
    },
  });

  /* ---- 第 2 天 ---- */
  SA.def("tcp-seqack", {
    title: "序号与累计确认", dt: 1700,
    seq: { lanes: ["发送方", "接收方"], row: 44, steps: [
      { cap: "TCP 把数据看成<b>字节流</b>，每个字节都有序号。下面每段 100 字节。" },
      { m: { f: 0, t: 1, l: "seq=1  len=100", c: "a" }, cap: "发第一段：字节 1–100。" },
      { m: { f: 1, t: 0, l: "ack=101", c: "g" }, cap: "ACK 号 = <b>期望收到的下一个字节</b>。ack=101 表示 1–100 都收到了。" },
      { m: { f: 0, t: 1, l: "seq=101  len=100", c: "a", dy: 30 }, cap: "发送方不必等每个 ACK，可以连续发（窗口允许的范围内）。" },
      { m: { f: 0, t: 1, l: "seq=201  len=100", c: "a" }, cap: "再发 201–300。" },
      { m: { f: 1, t: 0, l: "ack=301", c: "g" }, cap: "<b>累计确认</b>：一个 ack=301 同时确认了 101–300 两段，ACK 丢了一个也没关系。" },
      { m: { f: 0, t: 1, l: "seq=101（重复到达）", c: "mut" }, cap: "如果某段因为重传重复到了，接收方按序号发现已经收过，<b>直接丢弃</b>（去重）。" },
      { m: { f: 1, t: 0, l: "ack=301", c: "g" }, cap: "并再回一次 ack=301。乱序到达的段也按序号放回正确位置，再按顺序交给应用。", t: 1.5 },
    ] },
  });

  SA.def("tcp-rto", {
    title: "超时重传（RTO）", dt: 1800,
    seq: { lanes: ["发送方", "接收方"], row: 52, steps: [
      { m: { f: 0, t: 1, l: "seq=1", c: "a", lost: true }, note: { lane: 0, text: "发出时启动重传计时器" }, cap: "发出 seq=1，同时启动重传计时器。这个段在路上丢了。" },
      { gap: 10, note: { lane: 0, text: "等了一个 RTO，还没有 ACK", c: "r" }, cap: "过了 RTO（重传超时时间）还没等到 ACK。" },
      { m: { f: 0, t: 1, l: "seq=1（重传）", c: "o" }, cap: "超时，<b>重传</b> seq=1。如果这次又超时，RTO <b>翻倍</b>（指数退避），避免在网络拥塞时火上浇油。" },
      { m: { f: 1, t: 0, l: "ack=101", c: "g" }, cap: "收到 ACK，结束。RTO 不是固定值：根据测到的 RTT（往返时间）及其波动动态计算。", t: 1.5 },
    ] },
  });

  SA.def("tcp-fastretx", {
    title: "快速重传：3 个重复 ACK", dt: 1400,
    seq: { lanes: ["发送方", "接收方"], row: 32, steps: [
      { m: { f: 0, t: 1, l: "seq=1", c: "a" }, cap: "连续发送 5 段（每段 100 字节）。" },
      { m: { f: 1, t: 0, l: "ack=101", c: "g" }, cap: "第一段正常确认。" },
      { m: { f: 0, t: 1, l: "seq=101", c: "a", lost: true }, cap: "第二段（101–200）丢了。" },
      { m: { f: 0, t: 1, l: "seq=201", c: "a" }, cap: "第三段到了，但中间缺了 101。" },
      { m: { f: 1, t: 0, l: "ack=101（重复 1）", c: "r" }, cap: "接收方只能继续回 ack=101：我还在等 101。" },
      { m: { f: 0, t: 1, l: "seq=301", c: "a" }, cap: "后面的段继续到达，接收方先缓存起来。" },
      { m: { f: 1, t: 0, l: "ack=101（重复 2）", c: "r" }, cap: "第二个重复 ACK。" },
      { m: { f: 0, t: 1, l: "seq=401", c: "a" } , cap: "又一段到达。"},
      { m: { f: 1, t: 0, l: "ack=101（重复 3）", c: "r" }, cap: "第三个重复 ACK：说明后面的包能到，只是 101 丢了。" },
      { m: { f: 0, t: 1, l: "seq=101（快速重传）", c: "o" }, cap: "收到 <b>3 个重复 ACK</b>，不等超时，<b>立刻重传</b> 101。比等 RTO 快得多。" },
      { m: { f: 1, t: 0, l: "ack=501", c: "g" }, cap: "缺口补上，接收方缓存里的 201–500 一起确认：ack=501。", t: 1.6 },
    ] },
  });

  SA.def("tcp-window", {
    title: "滑动窗口（流量控制）", w: 440, h: 230, dt: 2100,
    build: function () {
      var N = 12, cw = 33, x0 = 22;
      var S = [
        { base: 1, wnd: 4, sent: 0, acked: 0, cap: "接收方通告窗口 rwnd = 4：发送方可以连续发 4 段，不用每段都等 ACK。" },
        { base: 1, wnd: 4, sent: 4, acked: 0, cap: "一口气发出 1–4（橙色 = 已发送、未确认）。" },
        { base: 3, wnd: 4, sent: 4, acked: 2, cap: "收到 ack（确认 1、2）：窗口左边界右移，<b>窗口向前滑</b>，5、6 变成可发送。" },
        { base: 3, wnd: 4, sent: 6, acked: 2, cap: "发送 5、6。" },
        { base: 5, wnd: 2, sent: 6, acked: 4, cap: "接收方应用读得慢，缓冲快满了：确认 3、4，同时通告 rwnd = 2。窗口缩小，右边界不动，没有新段可发。" },
        { base: 7, wnd: 0, sent: 6, acked: 6, cap: "确认 5、6，但 rwnd = 0（<b>零窗口</b>）：发送方暂停，并定时发“零窗口探测”询问窗口是否打开。" },
        { base: 7, wnd: 4, sent: 6, acked: 6, cap: "接收方应用读走数据，通告 rwnd = 4：窗口重新打开，7–10 可以发了。<b>流量控制 = 让发送方别把接收方淹没</b>。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        for (var i = 1; i <= N; i++) {
          var cls = i <= st.acked ? "f-g" : i <= st.sent ? "f-o" : i < st.base + st.wnd ? "f-a" : "f-mut";
          s += H.g("c" + i, x0 + (i - 1) * cw + cw / 2, 92, H.box(cw - 4, 40, String(i), cls, "b"));
        }
        var l = x0 + (st.base - 1) * cw, r = x0 + (st.base - 1 + st.wnd) * cw;
        s += '<g data-k="wl" style="' + H.tr(l, 0) + '">' + H.line(0, 60, 0, 124, "ln c-p") + H.line(0, 60, 8, 60, "ln c-p") + H.line(0, 124, 8, 124, "ln c-p") + "</g>";
        s += '<g data-k="wr" style="' + H.tr(r, 0) + '">' + H.line(0, 60, 0, 124, "ln c-p") + H.line(0, 60, -8, 60, "ln c-p") + H.line(0, 124, -8, 124, "ln c-p") + "</g>";
        s += '<g data-k="wt" style="' + H.tr((l + r) / 2, 0) + '">' + H.text(0, 46, "窗口 rwnd=" + st.wnd, "sm b c-p") + "</g>";
        var leg = [["f-g", "已确认"], ["f-o", "已发未确认"], ["f-a", "可发送"], ["f-mut", "不可发送"]];
        leg.forEach(function (lg, k) { s += '<g data-k="lg' + k + '">' + H.rect(22 + k * 104, 160, 14, 14, "bx " + lg[0], 3) + H.text(42 + k * 104, 167, lg[1], "xs", "start") + "</g>"; });
        s += '<g data-k="ttl">' + H.text(22, 18, "发送方的发送缓冲（每格一个段）", "sm mut", "start") + "</g>";
        s += '<g data-k="cnt">' + H.text(22, 205, "已发未确认 = " + (st.sent - st.acked) + " 段   可再发 = " + Math.max(0, st.base + st.wnd - 1 - st.sent) + " 段", "sm mono", "start") + "</g>";
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("tcp-cwnd", {
    title: "拥塞控制：cwnd 随时间变化（Reno）", w: 440, h: 260, dt: 1100,
    build: function () {
      var seq = [1, 2, 4, 8, 16, 17, 18, 19, 20, 10, 11, 12, 13, 1, 2, 4, 6, 7, 8];
      var thr = [16, 16, 16, 16, 16, 16, 16, 16, 16, 10, 10, 10, 10, 6, 6, 6, 6, 6, 6];
      var X = function (i) { return 44 + i * 20.5; }, Y = function (c) { return 220 - c * 9; };
      var phase = function (i) { if (i <= 4) return "慢启动"; if (i <= 8) return "拥塞避免"; if (i <= 12) return "快恢复后 · 拥塞避免"; if (i <= 15) return "超时后 · 慢启动"; return "拥塞避免"; };
      var caps = {
        0: "cwnd（拥塞窗口）= 发送方自己估计“网络还能承受多少”。初始很小（这里 1 个 MSS），ssthresh（慢启动阈值）= 16。",
        1: "<b>慢启动</b>：每收到一个 ACK，cwnd +1，效果是<b>每个 RTT 翻倍</b>：1→2→4→8。",
        4: "cwnd 到达 ssthresh = 16，进入<b>拥塞避免</b>：每个 RTT 只 +1，线性增长，小心试探。",
        8: "cwnd = 20 时收到 <b>3 个重复 ACK</b>：网络轻度拥塞（后面的包还能到）。",
        9: "<b>快重传 + 快恢复</b>：ssthresh = cwnd/2 = 10，cwnd 直接降到 10（不回到 1），继续线性增长。",
        12: "cwnd = 13 时发生<b>超时</b>：说明拥塞严重。",
        13: "超时：ssthresh = 13/2 ≈ 6，cwnd 重置为 1，重新慢启动。",
        16: "慢启动翻倍到 ssthresh = 6 就停下（4→6，不是 4→8），转入拥塞避免。",
        18: "实际能发 = min(cwnd, rwnd)：拥塞控制管“网络”，流量控制管“接收方”。Linux 默认用 CUBIC，思路相同、增长曲线不同。",
      };
      var F = [];
      for (var k = 0; k < seq.length; k++) {
        var s = '<g data-k="ax">' + H.line(44, 220, 432, 220, "axis") + H.line(44, 220, 44, 20, "axis") + H.text(36, 20, "cwnd", "xs mut", "end") + H.text(432, 236, "传输轮次（RTT）", "xs mut", "end");
        [4, 8, 12, 16, 20].forEach(function (c) { s += H.line(44, Y(c), 432, Y(c), "grid") + H.text(38, Y(c), c, "xs mut", "end"); });
        s += "</g>";
        s += '<g data-k="th" style="' + H.tr(0, Y(thr[k])) + '">' + H.line(44, 0, 432, 0, "ln dash c-r") + H.text(430, -8, "ssthresh = " + thr[k], "xs c-r b", "end") + "</g>";
        for (var i = 1; i <= k; i++) {
          var drop = seq[i] < seq[i - 1];
          s += '<g data-k="seg' + i + '">' + '<path d="M' + X(i - 1) + " " + Y(seq[i - 1]) + " L" + X(i) + " " + Y(seq[i]) + '" pathLength="1" class="curve sa-draw ' + (drop ? "c-r dash" : i <= 4 || (i >= 14 && i <= 16) ? "c-a" : "c-g") + '"/></g>';
        }
        if (k >= 8) s += txt("ev1", X(8), Y(20) - 12, "3 个重复 ACK", "xs c-r b");
        if (k >= 12) s += txt("ev2", X(12) + 4, Y(13) - 14, "超时", "xs c-r b");
        s += H.g("dot", X(k), Y(seq[k]), '<circle r="5" class="bx f-O"/>' + H.text(0, -14, String(seq[k]), "xs b"));
        s += txt("ph", 60, 36, "阶段：" + phase(k), "sm b " + (k <= 4 || (k >= 13 && k <= 16) ? "c-a" : "c-g"), "start");
        var cap = caps[k];
        if (!cap) { for (var j = k; j >= 0; j--) if (caps[j]) { cap = caps[j]; break; } }
        F.push({ cap: cap, svg: s, vars: { 轮次: k, cwnd: seq[k], ssthresh: thr[k] }, t: caps[k] ? 1.6 : 1 });
      }
      return F;
    },
  });

  /* ---- 第 3 天 ---- */
  SA.def("http-mux", {
    title: "HTTP/1.1 队头阻塞 vs HTTP/2 多路复用", w: 440, h: 270, dt: 1500,
    build: function () {
      var col = { A: "f-a", B: "f-o", C: "f-g" };
      var rows = [
        { name: "HTTP/1.1：同一连接上响应必须按顺序", pk: [["A1", 1], ["A2", 1.6], ["A3", 2.2], ["B1", 2.8], ["C1", 3.4]] },
        { name: "HTTP/2：一个连接，帧交错，按流 ID 重组", pk: [["B1", 0], ["C1", 0.5], ["A1", 1], ["A2", 1.6], ["A3", 2.2]] },
      ];
      var caps = [
        "浏览器同时要 A（慢，3 块）、B、C 三个资源。A 在服务端处理得慢，要等一会儿才出第一块。",
        "HTTP/1.1：一个连接同一时间只能处理一个响应（管线化也必须按请求顺序返回），A 没好，B、C 只能排在后面。",
        "HTTP/2：每个响应拆成带<b>流 ID</b> 的二进制帧，在一个连接里交错发送，B、C 不用等 A。",
        "HTTP/2 的 B、C 早就交付了；HTTP/1.1 还卡在 A 后面——这就是<b>应用层队头阻塞</b>。浏览器只好对每个域名开 6 个左右的并发连接来缓解。",
        "HTTP/2 还有头部压缩（HPACK），服务端推送已基本被浏览器弃用。",
        "但 HTTP/2 仍跑在 TCP 上：TCP 层丢一个包，整个连接里所有的流都要等——见下一个动图。",
      ];
      var F = [];
      for (var t = 0; t < 6; t++) {
        var s = "";
        rows.forEach(function (r, ri) {
          var y = 40 + ri * 120, deliv = 0;
          s += '<g data-k="r' + ri + '">' + H.text(10, y - 18, r.name, "sm b", "start") + H.rect(60, y + 4, 310, 34, "bx f-mut", 17) + H.text(30, y + 21, "浏览器", "xs mut") + H.text(408, y + 21, "服务器", "xs mut") + H.text(12, y + 62, "已收到：", "xs mut", "start") + "</g>";
          r.pk.forEach(function (p) {
            var id = p[0], te = p[1], key = "p" + ri + id;
            if (t >= te + 1) { s += H.g(key, 74 + deliv * 40, y + 62, H.box(34, 22, id, col[id[0]], "xs b")); deliv++; }
            else if (t >= te) s += H.g(key, 352 - (t - te) * 270, y + 21, H.box(34, 22, id, col[id[0]], "xs b"));
            else s += H.g(key, 352, y + 21, H.box(34, 22, id, col[id[0]], "xs b"), { op: 0 });
          });
        });
        F.push({ cap: caps[t], svg: s });
      }
      return F;
    },
  });

  SA.def("tcp-hol", {
    title: "丢一个包：HTTP/2（TCP）vs HTTP/3（QUIC）", w: 440, h: 300, dt: 2100,
    build: function () {
      var pk = ["A1", "B1", "C1", "A2", "B2", "C2"], col = { A: "f-a", B: "f-o", C: "f-g" };
      var rows = ["HTTP/2 over TCP：整条连接按字节顺序交付", "HTTP/3 over QUIC：每个流各自按序"];
      var phases = [
        "服务器发出 6 个包，里面是 A、B、C 三个流的数据。",
        "B1 在路上<b>丢了</b>，其余包正常到达。",
        "TCP 只认字节顺序，不知道“流”：B1 没到，后面的包全堵在内核缓冲区，A、C 也交不上去——<b>TCP 层队头阻塞</b>。QUIC 按流独立排序：A、C 照常交付，只有 B2 等 B1。",
        "B1 重传中……",
        "B1 到达：TCP 一次性放行全部；QUIC 只补上 B 流。丢包越多 HTTP/3 优势越明显。QUIC 跑在 UDP 上，还把 TLS 1.3 握手合了进来，建连更快、支持连接迁移（换网络不断线）。",
      ];
      var plan = [
        [{ w: [], d: [] }, { w: [], d: [] }],
        [{ w: [], d: [] }, { w: [], d: [] }],
        [{ w: ["C1", "A2", "B2", "C2"], d: ["A1"] }, { w: ["B2"], d: ["A1", "C1", "A2", "C2"] }],
        [{ w: ["C1", "A2", "B2", "C2"], d: ["A1"] }, { w: ["B2"], d: ["A1", "C1", "A2", "C2"] }],
        [{ w: [], d: ["A1", "B1", "C1", "A2", "B2", "C2"] }, { w: [], d: ["A1", "C1", "A2", "C2", "B1", "B2"] }],
      ];
      var F = [];
      for (var t = 0; t < 5; t++) {
        var s = "";
        rows.forEach(function (name, ri) {
          var y = 34 + ri * 140, P = plan[t][ri];
          s += '<g data-k="r' + ri + '">' + H.text(10, y - 14, name, "sm b", "start") + H.line(150, y + 30, 432, y + 30, "lifeline") +
            H.rect(10, y + 8, 132, 44, "bx f-mut", 8) + H.text(76, y + 62, ri === 0 ? "内核缓冲：等待中" : "B 流缓冲：等待中", "xs mut") + H.rect(10, y + 76, 140, 34, "bx f-ghost", 8) + H.text(158, y + 93, "← 已交给应用", "xs mut", "start") + "</g>";
          pk.forEach(function (id, i) {
            var key = "k" + ri + id, b = H.box(24, 20, id, col[id[0]], "xs b");
            var wi = P.w.indexOf(id), di = P.d.indexOf(id);
            if (di >= 0) s += H.g(key, 24 + di * 23, y + 93, H.box(21, 18, id, col[id[0]], "xs b"));
            else if (wi >= 0) s += H.g(key, 28 + wi * 30, y + 30, b);
            else if (id === "B1" && t >= 1 && t <= 2) { if (t === 1) s += H.g("x" + ri, 300, y + 30, H.box(24, 20, "✕", "f-R", "xs b w")); }
            else if (id === "B1" && t === 3) s += H.g(key, 300, y + 30, b);
            else if (t === 0) s += H.g(key, 300 + i * 25, y + 30, b);
            else if (t === 1) s += H.g(key, 175 + i * 25, y + 30, b);
          });
        });
        F.push({ cap: phases[t], svg: s });
      }
      return F;
    },
  });

  SA.def("kv-cache", {
    title: "KV Cache：为什么只缓存 K、V", w: 440, h: 270, dt: 2000,
    build: function () {
      var toks = ["我", "爱", "北", "京", "天"], F = [];
      function draw(n, cur, prefill) {
        var s = '<g data-k="lbl">' + H.text(8, 40, "token", "xs mut", "start") + H.text(8, 112, "K 缓存", "xs b c-a", "start") + H.text(8, 152, "V 缓存", "xs b c-g", "start") + H.text(8, 206, "Q", "xs b c-o", "start") + "</g>";
        for (var i = 0; i < n; i++) {
          var x = 90 + i * 66, isCur = i === cur;
          s += H.g("t" + i, x, 40, H.box(46, 30, toks[i], isCur ? "f-O" : "f-mut", "b" + (isCur ? " w" : "")), { from: "translate(" + x + "px,0px)" });
          s += H.g("k" + i, x, 112, H.box(46, 26, "k" + (i + 1), isCur || prefill ? "f-A" : "f-a", "sm b" + (isCur || prefill ? " w" : "")));
          s += H.g("v" + i, x, 152, H.box(46, 26, "v" + (i + 1), isCur || prefill ? "f-G" : "f-g", "sm b" + (isCur || prefill ? " w" : "")));
        }
        if (cur != null) {
          var cx = 90 + cur * 66;
          s += H.g("q", cx, 206, H.box(46, 26, "q" + (cur + 1), "f-o", "sm b"));
          for (var j = 0; j <= cur; j++) s += '<g data-k="qa' + cur + "_" + j + '">' + H.arrow(cx, 192, 90 + j * 66, 126, "c-o", true, 0) + "</g>";
          s += txt("note", 220, 244, "新 token 的 q" + (cur + 1) + " 和所有 k 算注意力，再加权所有 v", "xs mut");
        }
        return s;
      }
      F.push({ cap: "<b>预填充（prefill）</b>：一次性处理提示词“我爱北”，算出每个 token 的 K、V 存进缓存。", svg: draw(3, null, true) });
      F.push({ cap: "<b>解码第 1 步</b>：只为新 token“京”算 q4、k4、v4。q4 和缓存里的 k1…k4 做注意力，再加权 v1…v4。", svg: draw(4, 3) });
      F.push({ cap: "旧 token 的 K、V 在后续每一步都还要被新 token 读取，所以值得缓存；而旧 token 的 <b>Q 只在算它自己那一步用过</b>，因果注意力下它的输出不会再变，Q 以后用不到。", svg: draw(4, 3), t: 1.4 });
      F.push({ cap: "<b>解码第 2 步</b>：新 token“天”只算 q5、k5、v5，k5、v5 追加进缓存。没有缓存的话，每一步都要把前面所有 token 重新算一遍。", svg: draw(5, 4) });
      F.push({ cap: "代价：缓存大小 ∝ 层数 × 序列长度 × KV 头数 × 每头维度，长上下文时显存吃紧，所以有 GQA/MQA（共享 KV 头）、PagedAttention、KV 量化等优化。", svg: draw(5, 4), t: 1.6 });
      return F;
    },
  });

  /* ---- 第 4 天 ---- */
  SA.def("tls12", {
    title: "TLS 1.2 握手（ECDHE）：2 个 RTT", dt: 1700,
    seq: { lanes: ["客户端", "服务端"], row: 34, steps: [
      { m: { f: 0, t: 1, l: "ClientHello（随机数、支持的套件）", c: "a", dy: 42 }, cap: "① ClientHello：支持的 TLS 版本、密码套件列表、客户端随机数。" },
      { m: { f: 1, t: 0, l: "ServerHello（选定套件、随机数）", c: "o" }, cap: "② ServerHello：选定版本和套件，带服务端随机数。" },
      { m: { f: 1, t: 0, l: "Certificate（证书链）", c: "o", dy: 30 }, cap: "服务端发<b>证书链</b>，证明“我就是这个域名”。" },
      { m: { f: 1, t: 0, l: "ServerKeyExchange（ECDHE 公钥+签名）", c: "o", dy: 30 }, cap: "ServerKeyExchange：服务端的 ECDHE 临时公钥，并用证书私钥<b>签名</b>，防止被中间人替换。" },
      { m: { f: 1, t: 0, l: "ServerHelloDone", c: "o" }, note: { lane: 0, text: "客户端：校验证书链与签名" }, cap: "客户端校验证书（见下一个动图）和签名。第 1 个 RTT 结束。" },
      { m: { f: 0, t: 1, l: "ClientKeyExchange（ECDHE 公钥）", c: "a", dy: 30 }, cap: "③ 客户端发自己的 ECDHE 临时公钥。双方各自用对方公钥+自己私钥算出同一个预主密钥，再结合两个随机数导出<b>对称会话密钥</b>。" },
      { m: { f: 0, t: 1, l: "ChangeCipherSpec + Finished", c: "a", dy: 40 }, cap: "客户端切换到加密，发 Finished（对整个握手过程的校验值），防止握手被篡改。" },
      { m: { f: 1, t: 0, l: "ChangeCipherSpec + Finished", c: "o" }, cap: "④ 服务端同样回 Finished。第 2 个 RTT 结束。" },
      { m: { f: 0, t: 1, l: "应用数据（对称加密）", c: "g" }, cap: "之后用 AES-GCM / ChaCha20 等<b>对称加密</b>传数据。非对称只用于认证和交换密钥：它慢，但不需要事先共享密钥。", t: 1.6 },
    ] },
  });

  SA.def("tls13", {
    title: "TLS 1.3 握手：1 个 RTT", dt: 1900,
    seq: { lanes: ["客户端", "服务端"], row: 44, steps: [
      { m: { f: 0, t: 1, l: "ClientHello + key_share（直接带公钥）", c: "a" }, cap: "① 客户端<b>猜</b>服务端支持的曲线（如 X25519），在 ClientHello 里直接带上 ECDHE 公钥。" },
      { m: { f: 1, t: 0, l: "ServerHello + key_share", c: "o", dy: 34 }, cap: "② 服务端回自己的公钥。此刻双方已能算出握手密钥，后面的消息<b>全部加密</b>。" },
      { m: { f: 1, t: 0, l: "{证书, CertificateVerify, Finished}", c: "o", dy: 46 }, cap: "证书、签名、Finished 都是加密发送的（TLS 1.2 里证书是明文）。" },
      { m: { f: 0, t: 1, l: "{Finished} + 应用数据", c: "g" }, cap: "③ 客户端校验后发 Finished，<b>同时就能带应用数据</b>：只用 1 个 RTT。" },
      { note: { lane: 0, text: "会话恢复时可 0-RTT（有重放风险）" }, cap: "TLS 1.3 还：去掉 RSA 密钥交换（强制前向保密）、删掉不安全的套件（RC4、CBC 等）、会话恢复支持 0-RTT——但 0-RTT 数据可能被重放，只适合幂等请求。", t: 1.6 },
    ] },
  });

  SA.def("cert-chain", {
    title: "证书链校验", w: 440, h: 280, dt: 1900,
    build: function () {
      var B = [
        { k: "leaf", y: 48, t: "example.com 的证书", s: "由 中间 CA 签发" },
        { k: "mid", y: 138, t: "中间 CA 证书", s: "由 根 CA 签发" },
        { k: "root", y: 228, t: "根 CA 证书", s: "自签名，预装在系统/浏览器" },
      ];
      var st = [
        { hl: "leaf", ok: [], cap: "服务端发来证书链：自己的证书 + 中间 CA 证书（根证书不用发，客户端本地就有）。" },
        { hl: "leaf", ok: [], chk: "域名匹配？在有效期内？", cap: "先看叶子证书：域名（SAN）是否和访问的域名一致、是否在有效期内、用途是否正确。" },
        { hl: "mid", ok: ["leaf"], arrow: 1, cap: "用<b>中间 CA 证书里的公钥</b>验证叶子证书上的签名：验得过，说明叶子证书确实是中间 CA 签发、没被篡改。" },
        { hl: "root", ok: ["leaf", "mid"], arrow: 2, cap: "再用<b>根 CA 的公钥</b>验证中间 CA 证书的签名。" },
        { hl: "root", ok: ["leaf", "mid", "root"], store: true, cap: "根 CA 在本机的<b>受信任根证书列表</b>里 → 整条链可信。还可以查吊销状态（OCSP / CRL）。中间人自己签的证书走不到受信任的根，浏览器就会报警。", t: 1.6 },
      ];
      return st.map(function (S) {
        var s = "";
        B.forEach(function (b) {
          var on = S.hl === b.k, ok = S.ok.indexOf(b.k) >= 0;
          s += H.g("b" + b.k, 150, b.y, H.rect(-120, -30, 240, 60, "bx " + (ok ? "f-g" : on ? "f-a" : "f-mut"), 10) + H.text(0, -9, b.t, "bt b") + H.text(0, 12, b.s, "xs mut") + (ok ? H.text(104, -16, "✔", "c-g b") : ""));
        });
        if (S.arrow >= 1) s += '<g data-k="a1">' + H.arrow(280, 132, 280, 58, "c-a", true, -40) + H.text(330, 95, "公钥验签", "xs c-a b") + "</g>";
        if (S.arrow >= 2) s += '<g data-k="a2">' + H.arrow(280, 222, 280, 148, "c-a", true, -40) + H.text(330, 185, "公钥验签", "xs c-a b") + "</g>";
        if (S.chk) s += '<g data-k="chk">' + H.text(300, 40, S.chk, "xs c-o b", "start") + "</g>";
        if (S.store) s += H.g("store", 370, 250, H.rect(-60, -18, 120, 36, "bx f-y", 8) + H.text(0, 0, "本机受信任根列表", "xs b"));
        return { cap: S.cap, svg: s, t: S.t };
      });
    },
  });


  SA.def("rsa-kx", {
    title: "混合加密：非对称传钥匙，对称传数据", dt: 1900,
    seq: { lanes: ["客户端", "服务端"], row: 44, steps: [
      { note: { lane: 1, text: "服务端：公钥（公开）+ 私钥（只有自己有）" }, cap: "<b>非对称加密</b>：公钥加密的东西只有私钥能解；私钥签名的东西任何人都能用公钥验证。很安全，但比对称加密慢几个数量级。" },
      { m: { f: 1, t: 0, l: "证书（里面有公钥）", c: "o" }, cap: "服务端把公钥放在证书里发给客户端（证书证明“这个公钥属于这个域名”）。" },
      { note: { lane: 0, text: "客户端：随机生成会话密钥 K" }, cap: "客户端生成一个随机的<b>对称密钥 K</b>。" },
      { m: { f: 0, t: 1, l: "公钥加密(K)", c: "a" }, cap: "用服务端公钥加密 K 发过去。中间人截到也解不开——没有私钥。" },
      { note: { lane: 1, text: "私钥解密 → 双方都有 K" }, cap: "服务端用私钥解出 K。现在双方共享同一个 K。" },
      { m: { f: 0, t: 1, l: "数据（用 K 对称加密）", c: "g" }, cap: "之后全部用 K 做<b>对称加密</b>（如 AES-GCM），快，CPU 还有硬件加速。" },
      { m: { f: 1, t: 0, l: "数据（用 K 对称加密）", c: "g" }, cap: "这是“RSA 密钥交换”的思路。缺点：服务器私钥将来一旦泄露，以前录下的流量都能解出 K。所以现在都用 <b>ECDHE</b>：双方各出临时密钥算出 K，用完即丢（前向保密），证书私钥只用来签名。", t: 1.6 },
    ] },
  });

  /* ---- 第 5 天 ---- */
  SA.def("proxy-stream", {
    title: "反向代理流式透传：关缓冲、背压、断开即取消", dt: 1900,
    seq: { nosl: true, lanes: ["浏览器", "反向代理", "上游（大模型）"], row: 40, pad: 56, steps: [
      { m: { f: 0, t: 1, l: "POST /chat", c: "a" }, cap: "浏览器发起流式请求。" },
      { m: { f: 1, t: 2, l: "转发", c: "a" }, cap: "代理转发给上游。" },
      { m: { f: 2, t: 1, l: "data: 你", c: "o" }, note: { lane: 1, text: "开着缓冲：攒够一块才发", c: "r" }, cap: "上游开始逐个 token 推送。<b>如果代理开着响应缓冲</b>（如 Nginx 默认 proxy_buffering on），它会先攒着——用户看到的是“卡半天，然后一大段”。" },
      { m: { f: 1, t: 0, l: "data: 你（立即 flush）", c: "o" }, cap: "关掉缓冲（proxy_buffering off，或上游返回头 X-Accel-Buffering: no），每收到一块<b>立即 flush</b> 给浏览器；同时别对流做 gzip 整体压缩，超时也要调长。" },
      { m: { f: 2, t: 1, l: "data: 好", c: "o", dy: 30 }, cap: "继续逐块转发。" },
      { m: { f: 1, t: 0, l: "data: 好", c: "o" }, note: { lane: 1, text: "客户端慢 → 暂停读上游（背压）" }, cap: "<b>背压</b>：如果浏览器网速慢、写不出去，代理不能无限把上游数据堆在内存里，而应暂停读取上游，让 TCP 窗口把压力传回上游。" },
      { m: { f: 0, t: 1, l: "断开（用户点停止）", c: "r" }, cap: "用户关掉页面或点“停止”，浏览器断开连接。" },
      { m: { f: 1, t: 2, l: "取消上游请求", c: "r" }, note: { lane: 2, text: "上游停止生成", c: "r" }, cap: "代理要<b>感知断开并取消上游</b>（关闭上游连接 / 取消 context），否则上游继续生成，白白消耗算力和 token 费用。", t: 1.6 },
    ] },
  });
})();
