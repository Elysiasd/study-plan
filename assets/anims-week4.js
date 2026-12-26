// 第四周：Go、Python 语义示意图与算法的逐步执行。
(function () {
  "use strict";
  const { g, text, box, line } = SA.H;
  const cell = (key, x, y, value, style = "f-a", width = 50) =>
    g(key, x, y, box(width, 32, value, style, "b"));
  const label = (key, x, y, value) => g(key, x, y, text(0, 0, value, "sm mut"));

  SA.def("go-channel-drain", {
    title: "关闭容量为 2 的整数通道",
    w: 420,
    h: 151,
    dt: 2400,
    build() {
      return [
        [
          "写入 7 和 0",
          [7, 0],
          false,
          "等待接收",
          "两个值都是真实数据，缓冲已满。",
        ],
        [
          "close(ch)",
          [7, 0],
          true,
          "等待接收",
          "关闭后不可再发送，但已排队的值还在。",
        ],
        ["第一次接收", [0], true, "7, true", "先取出最早发送的 7。"],
        ["第二次接收", [], true, "0, true", "这个 0 来自发送者，ok 为 true。"],
        [
          "第三次接收",
          [],
          true,
          "0, false",
          "现在既已关闭又已排空。之后每次接收都会立即返回零值和 false。",
        ],
      ].map(([action, values, closed, result, cap]) => ({
        cap,
        svg:
          label("a", 210, 18, action) +
          label("q", 105, 53, "缓冲 · " + (closed ? "已关闭" : "开放")) +
          label("r", 310, 53, "接收结果 v, ok") +
          [0, 1]
            .map((i) =>
              cell(
                "slot" + i,
                73 + i * 64,
                95,
                values[i] ?? "空",
                i < values.length ? "f-a" : "f-ghost",
              ),
            )
            .join("") +
          cell("result", 310, 95, result, "f-g", 126),
        vars: { 缓冲长度: values.length, 容量: 2 },
      }));
    },
  });
  SA.def("go-gc-mark", {
    title: "从根开始：哪些对象还活着？",
    w: 420,
    h: 166,
    dt: 2300,
    build() {
      const styles = { 白: "f-ghost", 灰: "f-y", 黑: "f-g", 回收: "f-mut" };
      return [
        [
          "白",
          "白",
          "白",
          "开始标记。图里只有一条从根到 A 再到 B 的引用路径。",
        ],
        ["灰", "白", "白", "扫描根发现 A。A 入队，B 尚未被发现。"],
        [
          "黑",
          "灰",
          "白",
          "扫描 A，发现 B 并把 B 放进待扫描队列，A 扫描完成。",
        ],
        [
          "黑",
          "黑",
          "白",
          "B 没有新的引用。假设本轮没有指针变更，所有待标记工作已经完成。",
        ],
        [
          "黑",
          "黑",
          "回收",
          "C 不可达，清扫阶段可以回收它。图中只演示可达性，不表示实际暂停时长。",
        ],
      ].map(([a, b, c, cap]) => ({
        cap,
        svg:
          cell("root", 40, 70, "根", "f-t") +
          g(
            "edges",
            0,
            0,
            line(65, 70, 98, 70, "ln c-ink") +
              line(182, 70, 210, 70, "ln c-ink"),
          ) +
          cell("a", 140, 70, "A · " + a, styles[a], 82) +
          cell("b", 252, 70, "B · " + b, styles[b], 82) +
          cell("c", 360, 70, "C · " + c, styles[c], 86) +
          label("legend", 210, 126, "白：未发现　 灰：待扫描　 黑：已扫描"),
      }));
    },
  });
  SA.def("lc102", {
    title: "层序遍历：先记住这一层有几个节点",
    w: 420,
    h: 184,
    dt: 1850,
    code: [
      "from collections import deque",
      "def levelOrder(root):",
      "    if not root: return []",
      "    q, out = deque([root]), []",
      "    while q:",
      "        n, row = len(q), []",
      "        for _ in range(n):",
      "            node = q.popleft()",
      "            row.append(node.val)",
      "            if node.left: q.append(node.left)",
      "            if node.right: q.append(node.right)",
      "        out.append(row)",
      "    return out",
    ],
    build() {
      const children = { 3: [9, 20], 20: [15, 7] },
        q = [3],
        out = [],
        frames = [];
      function snapshot(cap, line, row) {
        const svg =
          label("head", 210, 19, "队首在左 · 等待访问") +
          q.map((x, i) => cell("node" + x, 60 + i * 70, 54, x)).join("") +
          label("doing", 210, 96, "本层已取出：" + JSON.stringify(row)) +
          label("out", 210, 144, "已完成的层：" + JSON.stringify(out));
        frames.push({ cap, line, svg });
      }
      snapshot("根是 3，左右孩子是 9、20，节点 20 的孩子是 15、7。", 4, []);
      while (q.length) {
        const n = q.length,
          row = [];
        snapshot(`固定本层长度 ${n}，这一轮只弹出 ${n} 个节点。`, 6, row);
        for (let i = 0; i < n; i++) {
          const x = q.shift();
          row.push(x);
          q.push(...(children[x] || []));
          snapshot(
            `访问 ${x}。${children[x] ? "把 " + children[x].join("、") + " 放到队尾，留到下一层。" : "没有孩子入队。"}`,
            children[x] ? [8, 9, 10, 11] : [8, 9],
            row,
          );
        }
        out.push(row);
        snapshot("本层结束，把整行追加到结果里。", 12, []);
      }
      snapshot("队列为空，返回三层结果。", 13, []);
      return frames;
    },
  });
  SA.def("lc160", {
    title: "相交链表：换头补齐长度差",
    w: 420,
    h: 190,
    dt: 1800,
    code: [
      "def getIntersectionNode(a, b):",
      "    p, q = a, b",
      "    while p is not q:",
      "        p = p.next if p else b",
      "        q = q.next if q else a",
      "    return p",
    ],
    build() {
      const a = "A1",
        b = "B1",
        next = {
          A1: "A2",
          A2: "C1",
          B1: "B2",
          B2: "B3",
          B3: "C1",
          C1: "C2",
          C2: null,
        };
      const paths = {
        A: ["A1", "A2", "C1", "C2", null],
        B: ["B1", "B2", "B3", "C1", "C2", null],
      };
      const frames = [];
      let p = a,
        q = b,
        first = "A",
        second = "B";
      function row(key, y, name, path, at) {
        return (
          label(key, 24, y, name) +
          path
            .map((v, i) =>
              cell(
                key + i,
                76 + 61 * i,
                y,
                v || "空",
                v === at ? "f-g" : v?.startsWith("C") ? "f-y" : "f-mut",
                46,
              ),
            )
            .join("")
        );
      }
      for (;;) {
        const done = p === q;
        const svg =
          row("a", 48, "p · " + first, paths[first], p) +
          row("b", 103, "q · " + second, paths[second], q) +
          label("tip", 210, 157, "C1 和 C2 是两条链共享的同一组节点");
        frames.push({
          svg,
          cap: done
            ? "两个指针同时指向 C1，返回这个节点。"
            : !p || !q
              ? "空节点也参与比较。下一步，走到空的指针换到另一条链表的头。"
              : "两指针同时向前走一步。共享节点必须在同一步被两者指向才算相遇。",
          line: done ? 6 : frames.length ? [4, 5] : 2,
          vars: { p: p || "空", q: q || "空" },
        });
        if (done) break;
        if (!p) first = "B";
        if (!q) second = "A";
        p = p ? next[p] : b;
        q = q ? next[q] : a;
      }
      return frames;
    },
  });
  SA.def("go-cancel-tree", {
    title: "取消一个分支，会影响谁？",
    w: 420,
    h: 210,
    dt: 2450,
    build() {
      const links = [
        [210, 46, 115, 84],
        [210, 46, 305, 84],
        [115, 116, 115, 158],
      ];
      const nodes = [
        ["请求", 210, 30],
        ["检索", 115, 100],
        ["日志", 305, 100],
        ["查库", 115, 174],
      ];
      return [
        [[], "从请求上下文派生检索和日志分支。查库又从检索分支派生。"],
        [
          [1, 3],
          "单独取消检索，查库也收到取消信号。请求本身与日志分支不受影响。",
        ],
        [
          [0, 1, 2, 3],
          "再取消根请求，日志分支也收到取消信号。先前取消的分支不会重新启动。",
        ],
        [
          [0, 1, 2, 3],
          "橙色只代表上下文已取消。若工作代码不检查信号，实际执行仍可能继续。",
        ],
      ].map(([cancelled, cap]) => ({
        cap,
        svg:
          g("edges", 0, 0, links.map((x) => line(...x, "ln c-ink")).join("")) +
          nodes
            .map(([name, x, y], i) =>
              cell(
                "ctx" + i,
                x,
                y,
                name + " · " + (cancelled.includes(i) ? "已取消" : "有效"),
                cancelled.includes(i) ? "f-o" : "f-a",
                138,
              ),
            )
            .join("") +
          label("legend", 299, 174, "信号沿父子关系向下传递"),
      }));
    },
  });

  SA.def("lc543", {
    title: "二叉树直径：向上返回高度，沿途更新直径",
    w: 420,
    h: 249,
    dt: 2100,
    code: [
      "def diameterOfBinaryTree(root):",
      "    best = 0",
      "    def height(node):",
      "        nonlocal best",
      "        if not node: return 0",
      "        l = height(node.left)",
      "        r = height(node.right)",
      "        best = max(best, l + r)",
      "        return 1 + max(l, r)",
      "    height(root)",
      "    return best",
    ],
    build() {
      // The longest path (6–4–2–5–7) deliberately does not include root 1.
      const tree = { 1: [2], 2: [4, 5], 4: [6], 5: [null, 7] },
        xy = {
          1: [255, 28],
          2: [190, 82],
          4: [113, 136],
          5: [268, 136],
          6: [54, 190],
          7: [328, 190],
        };
      const frames = [],
        heights = {};
      let best = 0;
      function snap(id, cap, code, vars) {
        let svg = g(
          "edges",
          0,
          0,
          Object.entries(tree)
            .map(([parent, kids]) =>
              kids
                .filter(Boolean)
                .map((child) => line(...xy[parent], ...xy[child], "ln c-ink"))
                .join(""),
            )
            .join(""),
        );
        for (const [node, [x, y]] of Object.entries(xy)) {
          svg += cell(
            "node" + node,
            x,
            y,
            node,
            +node === id ? "f-o" : heights[node] ? "f-g" : "f-mut",
            38,
          );
          if (heights[node])
            svg += label("h" + node, x + 40, y, "h=" + heights[node]);
        }
        svg += label("result", 210, 232, "当前最长路径：" + best + " 条边");
        frames.push({ svg, cap, line: code, vars });
      }
      function height(id) {
        if (!id) return 0;
        const [left, right] = tree[id] || [];
        const l = height(left),
          r = height(right);
        best = Math.max(best, l + r);
        heights[id] = 1 + Math.max(l, r);
        snap(
          id,
          `节点 ${id}：经过它的候选长度为 ${l} + ${r} = ${l + r} 条边；向父节点返回高度 ${heights[id]}。`,
          [8, 9],
          { l, r, best },
        );
        return heights[id];
      }
      snap(null, "先访问孩子，再回到父节点。空树高度为 0，叶子高度为 1。", 2, {
        best,
      });
      height(1);
      snap(
        null,
        "经过根节点 1 最长只有 3 条边。真正的直径是 6 → 4 → 2 → 5 → 7，共 4 条边。",
        11,
        { best },
      );
      return frames;
    },
  });
  SA.def("python-gil", {
    title: "一次网络读取中，两个线程怎样接力？",
    w: 420, h: 146, dt: 2400,
    build() {
      return [
        ["A", "发起请求", "等锁", "线程 A 正在执行 Python 代码。同一解释器的线程 B 还不能同时执行字节码。"],
        ["B", "等网络响应", "计算中", "A 进入阻塞式读取并释放锁。B 获得锁，利用这段等待时间做计算。"],
        ["B", "数据到达，等锁", "计算中", "网络响应已经到达，但 A 仍需重新获得 GIL，才能用 Python 解析数据。"],
        ["A", "解析响应", "计算结束", "B 完成计算并释放锁，A 重新获得锁。重叠的是网络等待与计算。"],
      ].map(([owner, a, b, cap]) => ({
        cap,
        svg: label("gil", 210, 22, `同一解释器 · 线程 ${owner} 持有 GIL`) +
          label("ta", 110, 59, "线程 A") + label("tb", 310, 59, "线程 B") +
          cell("a", 110, 96, a, owner === "A" ? "f-g" : "f-mut", 155) +
          cell("b", 310, 96, b, owner === "B" ? "f-g" : "f-mut", 155),
      }));
    },
  });
  SA.def("lc2", {
    title: "99 + 1：两条链表走完，进位还在",
    w: 420, h: 162, dt: 2300,
    code: [
      "def addTwoNumbers(a, b):",
      "    tail = dummy = ListNode(0)",
      "    carry = 0",
      "    while a or b or carry:",
      "        x = a.val if a else 0",
      "        y = b.val if b else 0",
      "        s = x + y + carry",
      "        carry, v = divmod(s, 10)",
      "        tail.next = ListNode(v)",
      "        tail = tail.next",
      "        if a: a = a.next",
      "        if b: b = b.next",
      "    return dummy.next",
    ],
    build() {
      const a = [9, 9], b = [1], digits = [], frames = [];
      let carry = 0;
      function step(cap, line, i) {
        let svg = label("order", 210, 18, "个位 → 十位 → 百位");
        for (const [name, row, y] of [["链表 A", a, 50], ["链表 B", b, 91], ["结果", digits, 132]]) {
          svg += label(name, 64, y, name);
          row.forEach((value, j) => {
            svg += cell(name + j, 145 + 88 * j, y, value,
              row === digits ? "f-g" : j === i ? "f-a" : "f-mut");
          });
        }
        frames.push({ cap, line, svg, vars: { carry } });
      }
      step("从左边的个位开始，初始进位为 0。", [2, 3], 0);
      for (let i = 0; i < a.length || i < b.length || carry; i++) {
        const x = a[i] ?? 0, y = b[i] ?? 0, sum = x + y + carry;
        step(i >= a.length && i >= b.length ? "两条链表已空，进位让循环再执行一次。" :
          `${x} + ${y} + 进位 ${carry} = ${sum}。缺位按 0 计算。`, [4, 5, 6, 7], i);
        digits.push(sum % 10);
        carry = Math.floor(sum / 10);
        step(`写入 ${sum % 10}，向高位进 ${carry}。`, [8, 9, 10, 11, 12], i);
      }
      step("返回 0 → 0 → 1。个位在前，表示十进制的 100。", 13, digits.length);
      return frames;
    },
  });

  SA.def("asyncio-loop", {
    title: "一个线程里，两个 Task 怎样重叠等待？",
    w: 420, h: 146, dt: 2400,
    build() {
      return [
        ["主协程", "已就绪", "已就绪", "create_task 默认只把两个协程登记为待运行的 Task，此刻它们的函数体还没开始执行。"],
        ["Task A", "发起请求", "已就绪", "主协程 await 后让出线程，事件循环选中 A。A 运行到网络等待处才会停下。"],
        ["Task B", "等网络响应", "发起请求", "A 在 await 处挂起，循环转去运行 B。两段网络等待从这里开始重叠。"],
        ["事件循环", "等网络响应", "等网络响应", "没有就绪的任务，循环等待 I/O 事件，线程不会空转。"],
        ["Task A", "解析响应", "等网络响应", "A 的数据先到，循环把 A 放回就绪队列，从刚才的 await 之后继续执行。"],
        ["Task B", "已完成", "解析响应", "B 随后恢复。省下的是等待时间，解析代码仍是一段一段轮流执行。"],
      ].map(([owner, a, b, cap]) => ({
        cap,
        svg: label("run", 210, 22, `同一线程 · 正在运行：${owner}`) +
          label("ta", 110, 59, "Task A") + label("tb", 310, 59, "Task B") +
          cell("a", 110, 96, a, owner === "Task A" ? "f-g" : "f-mut", 155) +
          cell("b", 310, 96, b, owner === "Task B" ? "f-g" : "f-mut", 155),
      }));
    },
  });

  SA.def("lc98", {
    title: "4 小于父节点 8，为什么仍然不合法？",
    w: 420, h: 214, dt: 2300,
    code: [
      "def isValidBST(root):",
      "    def ok(node, low, high):",
      "        if not node: return True",
      "        if not low < node.val < high:",
      "            return False",
      "        return (ok(node.left, low, node.val) and",
      "                ok(node.right, node.val, high))",
      "    return ok(root, -inf, inf)",
    ],
    build() {
      const tree = { 5: [3, 8], 3: [], 8: [4, 9], 4: [], 9: [] },
        xy = { 5: [190, 28], 3: [100, 92], 8: [280, 92], 4: [215, 156], 9: [345, 156] };
      const frames = [], state = {};
      const show = (v) => (v === Infinity ? "+∞" : v === -Infinity ? "-∞" : v);
      function snap(id, cap, lines, vars) {
        let svg = g("edges", 0, 0, Object.entries(tree).flatMap(([parent, kids]) =>
          kids.map((child) => line(...xy[parent], ...xy[child], "ln c-ink"))).join(""));
        for (const [node, [x, y]] of Object.entries(xy))
          svg += cell("n" + node, x, y, node,
            +node === id ? "f-o" : state[node] ? "f-g" : "f-mut", 38);
        svg += label("range", 210, 200, vars ? `允许范围：(${vars.low}, ${vars.high})` : "范围沿路径逐层收紧");
        frames.push({ svg, cap, line: lines, vars: vars || {} });
      }
      function ok(id, low, high) {
        const vars = { low: show(low), high: show(high) };
        if (!(low < id && id < high)) {
          snap(id, `${id} 不在 (${vars.low}, ${vars.high}) 内。它虽小于父节点 8，却落在根节点 5 的右子树里，必须大于 5。`, [4, 5], vars);
          return false;
        }
        snap(id, `${id} 在 (${vars.low}, ${vars.high}) 内，继续检查它的子树。`, [4, 6, 7], vars);
        state[id] = true;
        const [left, right] = tree[id];
        return (!left || ok(left, low, id)) && (!right || ok(right, id, high));
      }
      snap(null, "根节点没有限制，从 (-∞, +∞) 开始。", 8);
      const valid = ok(5, -Infinity, Infinity);
      snap(null, `返回 ${valid ? "True" : "False"}。and 会短路，节点 9 不必再检查。`, [6, 7, 8]);
      return frames;
    },
  });

  SA.def("asyncio-blocking", {
    title: "同样等 0.5 秒，心跳为什么会停？",
    w: 420, h: 170, dt: 2500,
    build() {
      return [
        ["直接调用", "time.sleep(0.5)", "等待轮到自己", "未使用", "f-o", "f-mut", "f-mut", "协程里直接调用同步函数。它没有 await，事件循环所在的线程被占住。"],
        ["直接调用", "仍在 sleep", "0.1 秒已到，未执行", "未使用", "f-o", "f-o", "f-mut", "心跳任务的定时器已经到期，但线程回不到事件循环，没有人来唤醒它。"],
        ["直接调用", "返回", "0.5 秒才第一次跳动", "未使用", "f-g", "f-o", "f-mut", "阻塞结束后循环才恢复。同一循环里的其他请求也会一起晚 0.5 秒。"],
        ["改用 to_thread", "await 结果", "等待 0.1 秒", "time.sleep(0.5)", "f-mut", "f-mut", "f-o", "把同步函数交给工作线程。当前协程在 await 处挂起，线程回到事件循环。"],
        ["改用 to_thread", "await 结果", "0.1 秒准时跳动", "仍在 sleep", "f-mut", "f-g", "f-o", "阻塞仍然存在，只是换到了别的线程，心跳可以按时执行。"],
        ["改用 to_thread", "拿到返回值", "继续跳动", "空闲", "f-g", "f-g", "f-mut", "工作线程完成后通知事件循环，协程从 await 之后继续。"],
      ].map(([mode, a, b, worker, sa, sb, sw, cap]) => ({
        cap,
        svg: label("mode", 210, 18, mode) +
          label("loop", 145, 48, "事件循环线程") + label("pool", 345, 48, "工作线程") +
          cell("a", 145, 80, a, sa, 170) + cell("b", 145, 130, b, sb, 170) +
          cell("w", 345, 80, worker, sw, 130),
      }));
    },
  });

  SA.def("lc146", {
    title: "容量为 2：读过的 1 为什么能留下？",
    w: 420, h: 150, dt: 2200,
    code: [
      "def get(self, key):",
      "    if key not in self.map: return -1",
      "    x = self.map[key]",
      "    self._remove(x); self._add(x)",
      "    return x.v",
      "def put(self, key, value):",
      "    if key in self.map: self._remove(self.map[key])",
      "    self.map[key] = Node(key, value)",
      "    self._add(self.map[key])",
      "    if len(self.map) > self.cap:",
      "        old = self.tail.prev",
      "        self._remove(old); del self.map[old.k]",
    ],
    build() {
      const cap = 2, frames = [];
      let list = [];
      function snap(op, note, lines, result, hot) {
        frames.push({
          cap: note, line: lines, vars: { 操作: op, 返回: result ?? "无", 数量: list.length },
          svg: label("op", 210, 18, op) + label("new", 62, 50, "最近使用") + label("old", 358, 50, "最久未用") +
            line(62, 92, 358, 92, "ln c-ink") + cell("head", 62, 92, "head", "f-mut", 56) + cell("tail", 358, 92, "tail", "f-mut", 56) +
            list.map(([k, v], i) => cell("n" + k, 145 + i * 65, 92, `${k}:${v}`, k === hot ? "f-g" : "f-a", 50)).join(""),
        });
      }
      function put(k, v) {
        list = [[k, v], ...list.filter(([x]) => x !== k)];
        if (list.length <= cap) return snap(`put(${k}, ${v})`, `写入 ${k}，放到表头。`, [8, 9], null, k);
        snap(`put(${k}, ${v})`, `先把 ${k} 放到表头，此时共有 ${list.length} 个节点，超出容量。`, [8, 9, 10], null, k);
        const [old] = list.pop();
        snap(`put(${k}, ${v})`, `删除表尾前的 ${old}，并用节点里保存的键同步删掉哈希表条目。`, [11, 12], null, k);
      }
      function get(k) {
        const hit = list.find(([x]) => x === k);
        if (!hit) return snap(`get(${k})`, `哈希表里没有 ${k}，返回 -1，链表顺序不变。`, 2, -1);
        list = [hit, ...list.filter(([x]) => x !== k)];
        snap(`get(${k})`, `读到 ${k} 也算使用，把它移到表头。`, [3, 4, 5], hit[1], k);
      }
      put(1, 1); put(2, 2); get(1); put(3, 3); get(2);
      return frames;
    },
  });
})();
