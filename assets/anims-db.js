/* 数据库动图（第 11–14 天） */
(function () {
  "use strict";
  var H = SA.H;
  function txt(k, x, y, s, cls, anchor) { return '<g data-k="' + k + '">' + H.text(x, y, s, cls, anchor) + "</g>"; }

  /* ---- 第 11 天：B+ 树 ---- */
  SA.def("bptree", {
    title: "B+ 树：等值查找与范围查询", w: 440, h: 260, dt: 1900,
    build: function () {
      var leaves = [[1, 5], [10, 15], [20, 25], [30, 35], [40, 45], [50, 55]], LX = function (i) { return 40 + i * 72; };
      var S = [
        { cap: "一个 3 层的 B+ 树。非叶子节点只存<b>键</b>，用来指路；数据（或主键）全在<b>叶子</b>，叶子之间用链表串起来。" },
        { node: "root", cap: "查找 35：根节点 [30]，35 ≥ 30 → 走右边。每访问一个节点 ≈ 读一次磁盘页。" },
        { node: "R", cap: "内部节点 [40 | 50]：35 < 40 → 走最左边的孩子。" },
        { node: "L3", hit: [35], cap: "到达叶子 [30, 35]，找到 35。<b>3 次 IO</b>。InnoDB 一页 16KB，非叶子节点能放上千个键，3–4 层就能装下千万级数据。" },
        { node: "L2", hit: [25], range: true, cap: "范围查询 25 ≤ x ≤ 45：先像等值查找一样定位到 25 所在的叶子……" },
        { node: "L3", hit: [25, 30, 35], range: true, walk: 1, cap: "……然后<b>沿叶子链表往右走</b>，不用回到上层。" },
        { node: "L4", hit: [25, 30, 35, 40, 45], range: true, walk: 2, cap: "遇到 50 > 45 就停。B 树数据分散在各层，范围查询要来回遍历；哈希索引不支持范围；红黑树太高，IO 多。所以选 B+ 树。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        s += '<g data-k="edges">' + H.line(220, 52, 110, 100, "ln c-mut") + H.line(220, 52, 330, 100, "ln c-mut");
        [0, 1, 2].forEach(function (i) { s += H.line(110, 122, LX(i), 176, "ln c-mut"); });
        [3, 4, 5].forEach(function (i) { s += H.line(330, 122, LX(i), 176, "ln c-mut"); });
        s += "</g>";
        s += H.g("root", 220, 38, H.rect(-34, -15, 68, 30, "bx " + (st.node === "root" ? "f-O" : "f-p"), 6) + H.text(0, 0, "30", "bt b" + (st.node === "root" ? " w" : "")));
        s += H.g("Lm", 110, 110, H.rect(-44, -14, 88, 28, "bx f-p", 6) + H.text(0, 0, "10 | 20", "bt b"));
        s += H.g("R", 330, 110, H.rect(-44, -14, 88, 28, "bx " + (st.node === "R" ? "f-O" : "f-p"), 6) + H.text(0, 0, "40 | 50", "bt b" + (st.node === "R" ? " w" : "")));
        leaves.forEach(function (lf, i) {
          var on = st.node === "L" + i;
          var inner = H.rect(-29, -16, 58, 32, "bx " + (on ? "f-o" : "f-a"), 5);
          lf.forEach(function (v, j) { var hit = st.hit && st.hit.indexOf(v) >= 0; inner += H.text(-13 + j * 26, 0, String(v), "sm b" + (hit ? " c-g" : "")); });
          s += H.g("L" + i, LX(i), 192, inner);
          if (i < 5) s += '<g data-k="ll' + i + '">' + H.arrow(LX(i) + 29, 192, LX(i + 1) - 30, 192, st.range && st.walk && i >= 2 && i < 2 + st.walk ? "c-g" : "c-a", false) + "</g>";
        });
        s += txt("lab", 220, 228, "叶子链表（双向，图中只画了一个方向）", "xs mut");
        if (st.hit && st.hit.length) s += txt("res", 220, 248, (st.range ? "范围结果：" : "找到：") + st.hit.join(", "), "sm b c-g");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("back-to-table", {
    title: "回表 vs 覆盖索引", w: 440, h: 270, dt: 2100,
    build: function () {
      var sec = [["Amy", 3], ["Bob", 7], ["Cat", 1], ["Dan", 5]], clu = [[1, "Cat", 30], [3, "Amy", 22], [5, "Dan", 41], [7, "Bob", 28]];
      var S = [
        { q: "SELECT * FROM user WHERE name = 'Bob'", cap: "表 user(id 主键, name, age)，在 name 上建了二级索引 idx_name。" },
        { q: "SELECT * FROM user WHERE name = 'Bob'", s: 1, cap: "先在<b>二级索引</b>里按 name 查到 Bob。InnoDB 二级索引的叶子只存<b>索引列 + 主键</b>：(Bob, 7)。" },
        { q: "SELECT * FROM user WHERE name = 'Bob'", s: 1, c: 3, back: true, cap: "要 SELECT * 还缺 age，只能拿主键 7 去<b>聚簇索引</b>（主键索引，叶子存整行）再查一次——这就是<b>回表</b>。查出 N 行就要回表 N 次。" },
        { q: "SELECT id, name FROM user WHERE name = 'Bob'", s: 1, cover: true, cap: "如果只查 id 和 name：二级索引叶子里已经都有了，<b>不用回表</b>——这叫<b>覆盖索引</b>。EXPLAIN 的 Extra 会显示 Using index。" },
        { q: "建联合索引 (name, age) 后：SELECT name, age …", s: 1, cover: true, cap: "常用的查询列可以放进联合索引来实现覆盖。另外：二级索引叶子存的是主键值，所以主键不宜太长。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = "";
        s += H.g("q", 220, 22, H.rect(-210, -14, 420, 28, "bx f-mut", 6) + H.text(0, 0, st.q, "xs mono b"));
        s += txt("st", 110, 58, "二级索引 idx_name（叶子）", "xs b");
        sec.forEach(function (r, i) { var on = st.s && r[0] === "Bob"; s += H.g("s" + i, 110, 86 + i * 34, H.rect(-70, -14, 140, 28, "bx " + (on ? (st.cover ? "f-G" : "f-o") : "f-a"), 5) + H.text(-30, 0, r[0], "sm b" + (on && st.cover ? " w" : "")) + H.text(34, 0, "id=" + r[1], "xs mono" + (on && st.cover ? " w" : ""))); });
        s += txt("ct", 330, 58, "聚簇索引（主键，叶子 = 整行）", "xs b");
        clu.forEach(function (r, i) { var on = st.c === r[0]; s += H.g("c" + i, 330, 86 + i * 34, H.rect(-90, -14, 180, 28, "bx " + (on ? "f-G" : "f-p"), 5) + H.text(-60, 0, "id=" + r[0], "xs mono b" + (on ? " w" : "")) + H.text(0, 0, r[1], "sm" + (on ? " w" : "")) + H.text(56, 0, "age=" + r[2], "xs mono" + (on ? " w" : ""))); });
        if (st.back) s += '<g data-k="bk">' + H.arrow(180, 120, 240, 188, "c-r", true, -20) + H.text(212, 228, "拿 id=7 回表", "sm b c-r") + "</g>";
        if (st.cover) s += txt("cv", 110, 230, "✔ 索引里就有要的列，直接返回", "sm b c-g");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("leftmost", {
    title: "联合索引 (a, b, c) 与最左前缀", w: 440, h: 230, dt: 2100,
    build: function () {
      var rows = [[1, 1, 1], [1, 1, 3], [1, 2, 1], [1, 2, 3], [1, 3, 3], [2, 1, 2], [2, 2, 1], [2, 2, 3], [3, 1, 1], [3, 2, 3]];
      var S = [
        { q: "联合索引里的顺序", f: null, cap: "联合索引按 <b>a 排序，a 相同再按 b，b 相同再按 c</b>——像字典先按第一个字母、再按第二个字母。" },
        { q: "WHERE a = 1", f: function (r) { return r[0] === 1; }, cap: "a = 1：命中的行在索引里<b>连续</b>，二分定位起点然后顺序扫，能用索引。" },
        { q: "WHERE a = 1 AND b = 2", f: function (r) { return r[0] === 1 && r[1] === 2; }, cap: "a = 1 AND b = 2：在 a = 1 的范围内 b 是有序的，范围进一步缩小，仍然连续。" },
        { q: "WHERE b = 2", f: function (r) { return r[1] === 2; }, scatter: true, cap: "只有 b = 2：b 只在 a 相同时才有序，全局看是<b>乱的</b>，命中行分散，<b>无法用索引快速定位</b>。这就是最左前缀原则。" },
        { q: "WHERE a = 1 AND b > 1 AND c = 3", f: function (r) { return r[0] === 1 && r[1] > 1; }, g: function (r) { return r[2] === 3; }, cap: "a = 1 AND b > 1 AND c = 3：a、b 能用来定位（黄色范围），但 b 是范围条件，范围里的 c 不再有序，<b>c 不能用来定位</b>；MySQL 5.6+ 的索引下推（ICP）会在索引层先按 c 过滤（绿色），减少回表。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = H.g("q", 220, 26, H.rect(-200, -15, 400, 30, "bx f-mut", 6) + H.text(0, 0, st.q, "sm mono b"));
        rows.forEach(function (r, i) {
          var m = st.f && st.f(r), g = st.g && m && st.g(r);
          var cls = g ? "f-G" : m ? (st.scatter ? "f-o" : "f-y") : "";
          s += H.g("r" + i, 32 + i * 42, 92, H.rect(-19, -26, 38, 52, "bx " + cls, 5) + H.text(0, -12, "a" + r[0], "xs mono b" + (g ? " w" : "")) + H.text(0, 2, "b" + r[1], "xs mono" + (g ? " w" : "")) + H.text(0, 16, "c" + r[2], "xs mono" + (g ? " w" : "")));
        });
        s += '<g data-k="arr">' + H.arrow(14, 140, 430, 140, "c-mut", false) + H.text(222, 156, "索引中的物理顺序", "xs mut") + "</g>";
        if (st.scatter) s += txt("sc", 220, 190, "命中的行不连续 → 只能扫整个索引或全表", "sm b c-r");
        else if (st.f) s += txt("sc", 220, 190, "命中的行连续 → 可以用索引定位", "sm b c-g");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });


  SA.def("acid-logs", {
    title: "ACID 靠什么实现：undo log、redo log", dt: 1900,
    seq: { nosl: true, lanes: ["事务", "Buffer Pool", "redo / undo", "数据文件"], row: 40, pad: 50, steps: [
      { m: { f: 0, t: 2, l: "写 undo：旧值 100", c: "p" }, cap: "事务要把余额 100 改成 80。<b>原子性</b>：先在 undo log 记下旧值，万一要回滚，就用它把数据改回去。" },
      { m: { f: 0, t: 1, l: "改内存页：80", c: "a" }, cap: "修改的是内存（Buffer Pool）里的数据页，不立刻写磁盘——随机写磁盘太慢。" },
      { m: { f: 1, t: 2, l: "写 redo：哪页改成 80", c: "o" }, cap: "<b>持久性</b>：把“哪一页改成了什么”追加到 redo log。先写日志再写数据，叫 <b>WAL</b>（预写日志）。" },
      { m: { f: 0, t: 2, l: "COMMIT：redo 刷盘", c: "g" }, cap: "提交时保证 redo log 落盘（innodb_flush_log_at_trx_commit = 1）。追加是顺序写，比随机写数据页快得多。" },
      { note: { lane: 1, text: "💥 宕机：内存里的脏页没了", c: "r" }, cap: "如果此时宕机，内存里改过的页（脏页）还没写进数据文件。" },
      { m: { f: 2, t: 3, l: "重启：重放 redo → 80", c: "o" }, cap: "重启后重放 redo log，已提交的修改恢复回来——这就是持久性。未提交的事务则用 undo log 回滚。" },
      { note: { lane: 1, text: "隔离性：锁 + MVCC　一致性：最终目标" }, cap: "<b>隔离性</b>靠锁和 MVCC；<b>一致性</b>是目的，由原子性、隔离性、持久性加上应用层约束一起保证。", t: 1.6 },
    ] },
  });

  /* ---- 第 12 天：隔离级别与三种读异常 ---- */
  var L3 = ["事务 A", "数据库", "事务 B"];
  SA.def("iso-dirty", {
    title: "脏读（READ UNCOMMITTED 下会发生）", dt: 1800,
    seq: { nosl: true, lanes: L3, init: [null, "余额 = 100", null], row: 44, pad: 62, steps: [
      { m: { f: 2, t: 1, l: "UPDATE 余额 = 200", c: "o" }, s: [null, "200（未提交）", null], cap: "事务 B 把余额改成 200，<b>还没提交</b>。" },
      { m: { f: 0, t: 1, l: "SELECT 余额", c: "a" }, cap: "事务 A 来读。" },
      { m: { f: 1, t: 0, l: "200 ✗ 脏读", c: "r" }, cap: "在 READ UNCOMMITTED 下，A 读到了 B <b>未提交</b>的 200。" },
      { m: { f: 2, t: 1, l: "ROLLBACK", c: "o" }, s: [null, "余额 = 100", null], cap: "B 回滚了。A 拿到的 200 从来没有真正存在过——这就是<b>脏读</b>。READ COMMITTED 及以上都不会脏读。", t: 1.5 },
    ] },
  });
  SA.def("iso-nonrepeat", {
    title: "不可重复读（READ COMMITTED 下会发生）", dt: 1800,
    seq: { nosl: true, lanes: L3, init: [null, "余额 = 100", null], row: 40, pad: 62, steps: [
      { m: { f: 0, t: 1, l: "SELECT 余额", c: "a" }, cap: "事务 A 第一次读。" },
      { m: { f: 1, t: 0, l: "100", c: "g" }, cap: "读到 100。" },
      { m: { f: 2, t: 1, l: "UPDATE 余额 = 200; COMMIT", c: "o" }, s: [null, "余额 = 200", null], cap: "事务 B 修改并<b>提交</b>。" },
      { m: { f: 0, t: 1, l: "再次 SELECT 余额", c: "a" }, cap: "A 在同一个事务里再读一次。" },
      { m: { f: 1, t: 0, l: "200 ✗ 两次不一样", c: "r" }, note: { lane: 1, text: "REPEATABLE READ 下第二次仍是 100" }, cap: "READ COMMITTED 下读到 200：同一事务内两次读同一行结果不同，叫<b>不可重复读</b>（针对已有行被修改）。", t: 1.5 },
    ] },
  });
  SA.def("iso-phantom", {
    title: "幻读：同样的条件，行数变了", dt: 1800,
    seq: { nosl: true, lanes: L3, init: [null, "3 行 age > 18", null], row: 40, pad: 62, steps: [
      { m: { f: 0, t: 1, l: "SELECT … WHERE age > 18", c: "a" }, cap: "事务 A 按条件查。" },
      { m: { f: 1, t: 0, l: "3 行", c: "g" }, cap: "得到 3 行。" },
      { m: { f: 2, t: 1, l: "INSERT age = 20; COMMIT", c: "o" }, s: [null, "4 行 age > 18", null], cap: "事务 B <b>插入</b>一行满足条件的新数据并提交。" },
      { m: { f: 0, t: 1, l: "同样的查询再来一次", c: "a" }, cap: "A 再按同样的条件查。" },
      { m: { f: 1, t: 0, l: "4 行 ✗ 多出一行", c: "r" }, note: { lane: 1, text: "InnoDB RR：快照读仍是 3 行；当前读加临键锁挡住插入" }, cap: "多出了一行“幻影”——<b>幻读</b>（针对新插入的行）。InnoDB 在 RR 下：普通 SELECT 走快照，仍读到 3 行；SELECT … FOR UPDATE 这类当前读会加<b>临键锁</b>（记录锁 + 间隙锁），让 B 的插入阻塞。", t: 1.6 },
    ] },
  });

  /* ---- 第 14 天：MVCC ---- */
  SA.def("mvcc-chain", {
    title: "MVCC 版本链：隐藏列 + undo log", w: 440, h: 280, dt: 2100,
    build: function () {
      var V = [{ id: "v10", name: "A", trx: 10 }, { id: "v20", name: "B", trx: 20 }, { id: "v30", name: "C", trx: 30, un: true }];
      var S = [
        { n: 1, cap: "事务 10 插入一行 name = 'A'。InnoDB 每行有隐藏列：<b>trx_id</b>（最后修改它的事务 ID）和 <b>roll_pointer</b>（指向旧版本）。" },
        { n: 2, cap: "事务 20 把 name 改成 'B'：先把旧版本写进 <b>undo log</b>，再改当前行，trx_id = 20，roll_pointer 指向旧版本。" },
        { n: 3, cap: "事务 30（<b>还没提交</b>）改成 'C'。现在：当前行 C(30) → B(20) → A(10)，这就是<b>版本链</b>。" },
        { n: 3, cap: "读数据时，按自己的 ReadView 沿版本链往下找第一个“可见”的版本（见下一个动图）。undo log 也用于回滚；没人再需要的旧版本由 purge 线程清理。长事务会让版本链一直留着，所以要避免。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = txt("cur", 20, 30, "当前行（聚簇索引里）", "xs b", "start") + txt("ul", 20, 112, "undo log 里的旧版本", "xs b", "start");
        for (var i = 0; i < st.n; i++) {
          var v = V[i], depth = st.n - 1 - i, y = depth === 0 ? 62 : 110 + depth * 56;
          var cls = depth === 0 ? (v.un ? "f-o" : "f-a") : "f-mut";
          s += H.g(v.id, 210, y, H.rect(-160, -18, 320, 36, "bx " + cls, 6) + H.text(-140, 0, "id=1", "xs mono", "start") + H.text(-80, 0, "name='" + v.name + "'", "sm mono b", "start") + H.text(20, 0, "trx_id=" + v.trx, "xs mono b", "start") + H.text(100, 0, i === 0 ? "roll_ptr=∅" : "roll_ptr ↓", "xs mono", "start"), { from: depth === 0 ? "translate(210px,20px)" : null });
          if (i > 0) { var y2 = (depth + 1 === 1 ? 110 + 56 : 110 + (depth + 1) * 56); s += '<g data-k="lk' + v.id + '">' + H.arrow(340, y + 18, 340, y2 - 18, "c-p", true) + "</g>"; }
        }
        if (st.n === 3) s += txt("un", 380, 62, "未提交", "xs b c-o");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("mvcc-readview", {
    title: "ReadView 可见性判断：沿版本链找", w: 440, h: 300, dt: 2200,
    build: function () {
      var V = [{ name: "C", trx: 30 }, { name: "B", trx: 20 }, { name: "A", trx: 10 }];
      var rules = ["trx_id = 自己的事务 ID → 自己改的，可见", "trx_id < min_trx_id → 生成 ReadView 前已提交，可见", "trx_id ≥ max_trx_id → ReadView 之后才开始的事务，不可见", "介于两者之间：在 m_ids 里（未提交）不可见，否则可见"];
      var S = [
        { at: null, rule: null, cap: "某事务执行 SELECT 时生成 <b>ReadView</b>：m_ids = 当时活跃（未提交）的事务 [30]；min_trx_id = 30（其中最小的）；max_trx_id = 31（下一个将分配的 ID）。" },
        { at: 0, rule: 3, vis: false, cap: "看最新版本 C：trx_id = 30，落在 [30, 31) 之间且<b>在 m_ids 里</b> → 事务 30 还没提交 → <b>不可见</b>，顺着 roll_pointer 往下。" },
        { at: 1, rule: 1, vis: true, cap: "下一个版本 B：trx_id = 20 < min_trx_id = 30 → 生成 ReadView 之前就提交了 → <b>可见</b>。返回 name = 'B'。" },
        { at: 1, rule: 2, vis: true, done: true, cap: "如果某版本的 trx_id ≥ 31，说明是 ReadView 生成之后才开始的事务改的，也不可见。整个过程<b>不加锁</b>，读写互不阻塞——这就是 MVCC 的意义。", t: 1.6 },
      ];
      return S.map(function (st) {
        var s = H.g("rv", 120, 44, H.rect(-108, -32, 216, 64, "bx f-t", 8) + H.text(0, -16, "ReadView", "sm b") + H.text(0, 2, "m_ids = [30]", "xs mono") + H.text(0, 18, "min_trx_id = 30   max_trx_id = 31", "xs mono"));
        V.forEach(function (v, i) {
          var on = st.at === i, cls = on ? (st.vis ? "f-G" : "f-R") : i < (st.at || 0) ? "f-mut" : "f-a";
          s += H.g("v" + i, 340, 40 + i * 62, H.rect(-80, -20, 160, 40, "bx " + cls, 6) + H.text(0, -6, "name='" + v.name + "'", "sm mono b" + (on ? " w" : "")) + H.text(0, 11, "trx_id=" + v.trx, "xs mono" + (on ? " w" : "")));
          if (i < 2) s += '<g data-k="vl' + i + '">' + H.arrow(340, 60 + i * 62, 340, 82 + i * 62, "c-p", false) + "</g>";
        });
        if (st.at !== null) s += H.g("eye", 236, 40 + st.at * 62, H.text(0, 0, st.vis ? "✔ 可见" : "✘ 不可见", "sm b " + (st.vis ? "c-g" : "c-r")));
        rules.forEach(function (r, i) { var on = st.rule === i; s += '<g data-k="ru' + i + '">' + H.rect(12, 188 + i * 26, 416, 22, "bx " + (on ? "f-y" : "f-mut"), 5) + H.text(20, 199 + i * 26, (i + 1) + ". " + r, "xs" + (on ? " b" : ""), "start") + "</g>"; });
        if (st.done) s += txt("res", 120, 120, "结果：name = 'B'", "sm b c-g");
        return { cap: st.cap, svg: s, t: st.t };
      });
    },
  });

  SA.def("rc-vs-rr", {
    title: "RC 与 RR 的区别：ReadView 什么时候生成", dt: 1900,
    seq: { nosl: true, lanes: ["事务 A（读）", "数据", "事务 B（写）"], init: [null, "name = A", null], row: 40, pad: 66, steps: [
      { m: { f: 0, t: 1, l: "第 1 次 SELECT", c: "a" }, note: { lane: 0, text: "RC、RR 都生成 ReadView①" }, cap: "事务 A 第一次读，生成 ReadView①。" },
      { m: { f: 1, t: 0, l: "A", c: "g" }, cap: "读到 A。" },
      { m: { f: 2, t: 1, l: "UPDATE name = B; COMMIT", c: "o" }, s: [null, "name = B", null], cap: "事务 B 修改并提交。" },
      { m: { f: 0, t: 1, l: "第 2 次 SELECT", c: "a" }, cap: "A 再读一次。" },
      { m: { f: 1, t: 0, l: "RC：新 ReadView② → B", c: "o" }, cap: "<b>READ COMMITTED</b>：<b>每次 SELECT 都生成新的 ReadView</b>，B 已提交，看得到 → 读到 B（不可重复读）。" },
      { m: { f: 1, t: 0, l: "RR：沿用 ReadView① → A", c: "g" }, cap: "<b>REPEATABLE READ</b>：只在事务里<b>第一次</b> SELECT 时生成 ReadView，之后一直复用 → 仍读到 A，可重复读。", t: 1.6 },
    ] },
  });
})();

// 第三周：两条泳道之间的事件按时间顺序逐步揭示。
(function () {
  function sequence(id, title, lanes, events) {
    SA.def(id, {title, dt:2300, seq:{lanes, row:56, steps:events.map(([from,label,cap]) => ({
      m:{f:from,t:1-from,l:label,c:from?'g':'a'}, cap
    }))}});
  }
  sequence('wal-snapshot','一笔写入，两个读快照',['连接','SQLite'],[
    [0,'A：开始读取','A 读到余额 100，并固定自己的快照。'],[0,'B：写入并提交 120','B 在 WAL 中追加新版本。'],[1,'A：仍读到 100','A 在旧事务里不会越过快照的提交位置。'],[1,'C：读到 120','C 在 B 提交后开启新读事务，无须等待 checkpoint。']]);
  sequence('redis-rehash','扩容时两张表如何共存',['旧表','新表'],[
    [0,'迁移桶 0','先迁移一个桶里的键，其他桶仍能在原表中查到。'],[0,'迁移桶 1','新键直接进入新表，存量键逐步搬迁。'],[0,'迁移剩余桶','当旧表不再有键时，释放它，用新表接替。']]);
  sequence('redis-hot','把同一个热点键的回源合并',['服务实例','数据源'],[
    [0,'请求 A 回源','A 在本实例中取得重建资格，复查缓存后发起查询。'],[1,'返回一次结果','同实例中请求 B 和 C 等待 A，不再重复查库。'],[0,'下一次失效后再查','A 写回缓存并唤醒等待者。下一次缓存失效才需要新查询。']]);
  sequence('redis-rate','滑动窗口：10 秒内最多 2 次',['请求','限流器'],[
    [0,'0 秒：允许 A','窗口内只有 A。'],[0,'6 秒：允许 B','窗口中有 A 和 B，额度用完。'],[0,'9 秒：拒绝 C','A 尚未过期，拒绝且不写入 C。'],[0,'10 秒：允许 D','窗口 (0,10] 不再包含 A，先删除 A，再写入 D。']]);
  sequence('go-steal','工作窃取：移动可运行的 G',['忙碌的 P0','空闲的 P1'],[
    [1,'寻找可运行任务','P1 本地没有工作，尝试从其他 P 获取任务。'],[0,'转移 G3、G4','示意：P0 等待队列有四个 G，其中两个被转移。'],[1,'再次寻找任务','P1 完成本地工作后可以再次尝试窃取；两次之间不要求同步。']]);
})();
