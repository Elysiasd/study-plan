// 第四周：Go 语义示意图与两道算法的逐步执行。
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
})();
