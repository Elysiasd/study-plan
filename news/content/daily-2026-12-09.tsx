import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "janus" | "mflash";
type GlossCat = "all" | "kv" | "io" | "model" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 推理服务链路：KV 存放在哪一层 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "请求进入", s: "网关 / 路由", k: 4 },
    { t: "Prefill 节点", s: "算整段提示词，生成全部 KV", k: 0 },
    { t: "Decode 节点", s: "每步只算 1 个 token，反复读历史 KV", k: 0 },
    { t: "输出 token", s: "流式返回用户", k: 4 },
  ];
  const tiers = [
    { t: "HBM（GPU 显存）", s: "最快、最贵、最小：放权重 + 热 KV 工作集 + 压缩索引", k: 1 },
    { t: "主机 DRAM", s: "论文称每字节约为 SSD 的 22 倍，单节点最多约 4 TB", k: 2 },
    { t: "NVMe SSD 池（可跨节点）", s: "容量最大、最便宜；单次 4 KiB 读中位 32 μs（本地）/ 66 μs（远端）", k: 3 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="推理服务链路与 KV Cache 存储层级：HBM、主机 DRAM、NVMe SSD 池">
      {txt(theme, 16, 22, "推理服务链路（PD 分离）", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = 16 + i * 176;
        return (
          <g key={b.t}>
            <rect x={x} y="36" width="156" height="56" rx="8" fill={c[b.k]} fillOpacity={0.18} stroke={c[b.k]} />
            {txt(theme, x + 78, 58, b.t, 12.5, "middle", theme.text.primary)}
            {txt(theme, x + 78, 77, b.s, 10, "middle")}
            {i < 3 ? <line x1={x + 156} y1="64" x2={x + 176} y2="64" stroke={theme.text.tertiary} strokeWidth="1.5" /> : null}
          </g>
        );
      })}
      {txt(theme, 16, 124, "KV Cache 可以放在哪一层？越往下越便宜、越大，但读得越慢", 13.5, "start", theme.text.primary)}
      {tiers.map((t, i) => {
        const y = 140 + i * 58;
        const w = 360 + i * 160;
        const x = 16;
        return (
          <g key={t.t}>
            <rect x={x} y={y} width={w} height="46" rx="8" fill={c[t.k]} fillOpacity={0.18} stroke={c[t.k]} />
            {txt(theme, x + 12, y + 19, t.t, 12.5, "start", theme.text.primary)}
            {txt(theme, x + 12, y + 37, t.s, 10.5)}
          </g>
        );
      })}
      {txt(theme, 16, 320, "今天的问题：把历史 KV 放到最底层的 SSD 池，Decode 每一步还能不能按时拿到要用的那几块？", 11.5, "start", c[3])}
    </svg>
  );
}

// ---------- ② 时间线：预测式预取 vs 训练出的两层前瞻 ----------
const MODES: Record<Mode, { label: string; note: string }> = {
  janus: {
    label: "预测式预取（Janus 思路）",
    note: "在 ℓ−1 用更早的隐藏状态「猜」ℓ 要读哪些块并提前取；到了 ℓ 再用 ℓ 自己的隐藏状态重算精确 Top-k，猜错的块只能在关键路径上补读。论文实测：768 个并发会话时，Janus 有 23.4% 的 decode 时间在等 KV 读取。",
  },
  mflash: {
    label: "训练出的两层前瞻（MFlashKV）",
    note: "让第 ℓ 层的索引器直接读第 ℓ−2 层 MoE 之前的残差，并在训练中让它学会给出「最终」选择，所以不需要重算、也没有补读。可用窗口 A = 第 ℓ−2 层的 MoE 时间 + 整个第 ℓ−1 层。同一负载下 MFlashKV 只有 1.7% 的 decode 时间在等读取。",
  },
};

function renderTimeline(theme: Theme, m: Mode) {
  const c = theme.dataviz.categorical;
  const x0 = 150;
  const unit = 270;
  const X = (u: number) => x0 + u * unit;
  const comp = c[0];
  const sel = c[2];
  const fetch = c[1];
  const bad = c[3];
  const bar = (x: number, w: number, y: number, fill: string, op = 0.75) => (
    <rect x={x} y={y} width={Math.max(2, w)} height="22" rx="4" fill={fill} fillOpacity={op} />
  );
  const segs = [
    { a: 0, b: 0.3, l: "ℓ−2 注意力" },
    { a: 0.3, b: 0.7, l: "ℓ−2 MoE" },
    { a: 0.7, b: 1.5, l: "层 ℓ−1（整层）" },
    { a: 1.5, b: 2.0, l: "ℓ 注意力" },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label={"层间时间线：" + MODES[m].label}>
      {txt(theme, 16, 20, "主计算路径（示意比例）", 12.5, "start", theme.text.primary)}
      {segs.map((g) => (
        <g key={g.l}>
          {bar(X(g.a), X(g.b) - X(g.a) - 3, 30, comp, g.l === "ℓ 注意力" ? 0.85 : 0.5)}
          {txt(theme, (X(g.a) + X(g.b)) / 2, 45, g.l, 10.5, "middle", theme.text.primary)}
        </g>
      ))}
      {[0.3, 0.7, 1.5].map((u) => (
        <line key={"g" + u} x1={X(u)} y1="26" x2={X(u)} y2="250" stroke={theme.border.subtle} strokeDasharray="3 3" />
      ))}
      {m === "janus" ? (
        <g>
          {txt(theme, 16, 104, "第 ℓ 层的块选择", 12, "start", theme.text.primary)}
          {bar(X(0.7), X(1.0) - X(0.7), 90, sel, 0.6)}
          {txt(theme, X(0.85), 105, "预测第 1 遍", 10.5, "middle", theme.text.primary)}
          {bar(X(1.5), X(1.62) - X(1.5), 90, sel, 0.85)}
          {txt(theme, X(1.56), 128, "重算精确 Top-k", 10, "middle", theme.text.primary)}
          {txt(theme, 16, 170, "SSD 取数", 12, "start", theme.text.primary)}
          {bar(X(1.0), X(1.5) - X(1.0), 156, fetch, 0.7)}
          {txt(theme, X(1.25), 171, "预取「猜中」的块", 10.5, "middle", theme.text.primary)}
          {bar(X(1.62), X(1.82) - X(1.62), 156, bad, 0.8)}
          {txt(theme, X(1.72), 194, "补读猜错的块（阻塞）", 10, "middle", theme.text.primary)}
          <line x1={X(1.82)} y1="26" x2={X(1.82)} y2="250" stroke={bad} strokeWidth="2" />
          {txt(theme, X(1.82) + 6, 232, "注意力被推迟", 10.5, "start", bad)}
        </g>
      ) : (
        <g>
          {txt(theme, 16, 104, "第 ℓ 层的块选择", 12, "start", theme.text.primary)}
          {bar(X(0.3), X(0.68) - X(0.3), 90, sel, 0.85)}
          {txt(theme, X(0.49), 105, "最终 Top-k（只需一遍）", 10.5, "middle", theme.text.primary)}
          {txt(theme, 16, 170, "SSD 取数", 12, "start", theme.text.primary)}
          {bar(X(0.7), X(1.48) - X(0.7), 156, fetch, 0.75)}
          {txt(theme, X(1.09), 171, "批量取缺失块（GPU 直驱）", 10.5, "middle", theme.text.primary)}
          <line x1={X(1.5)} y1="26" x2={X(1.5)} y2="250" stroke={c[2]} strokeWidth="2" />
          {txt(theme, X(1.5) + 6, 232, "ℓ 注意力按时开始", 10.5, "start", theme.text.primary)}
          <path d={"M " + X(0.3) + " 214 L " + X(0.3) + " 222 L " + X(1.5) + " 222 L " + X(1.5) + " 214"} fill="none" stroke={theme.text.tertiary} />
          {txt(theme, X(0.9), 240, "可用窗口 A = T(ℓ−2 的 MoE) + T(ℓ−1 整层)", 10.5, "middle", theme.text.primary)}
        </g>
      )}
      {txt(theme, 16, 284, "横轴按层推进；各段长度为示意，不代表真实耗时比例。", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

// ---------- ③ 数据流转：一个 decode 步里，第 ℓ 层的 KV 怎么到位 ----------
function renderFlow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const steps = [
    { n: "❶", t: "提前选择", s: "ℓ−2 的 pre-MoE 残差 → ℓ 的索引器，扫描 HBM 里的压缩 FP4 索引" },
    { n: "❷", t: "得到最终 Top-k", s: "这就是 ℓ 注意力真正要用的块，不用重算、不用纠正" },
    { n: "❸", t: "缓存规划", s: "去重；命中的映射到 HBM 槽位，未命中的预留槽位，组成缺失批次" },
    { n: "❹", t: "GPU 提交读", s: "提交 kernel 经 RDMA 写远端 NVMe 提交队列、敲 doorbell，随即返回" },
    { n: "❺", t: "SSD 读页", s: "每个缺失块 = 1 个 4 KiB 页；GPU 不等待，继续算别的层" },
    { n: "❻", t: "完成与搬运", s: "完成 kernel 查完成队列，把暂存槽里的页搬进预留的 HBM 槽位" },
    { n: "❼", t: "注意力", s: "用 HBM 里的块做 ℓ 层稀疏注意力，然后进入 MoE" },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 360" role="img" aria-label="MFlashKV 单个 decode 步中第 ℓ 层 KV 的数据流转">
      {steps.map((p, i) => {
        const col = i < 4 ? 0 : 1;
        const row = i < 4 ? i : i - 4;
        const x = 16 + col * 356;
        const y = 20 + row * 84;
        const k = i < 2 ? 2 : i < 3 ? 1 : i < 6 ? 3 : 0;
        return (
          <g key={p.n}>
            <rect x={x} y={y} width="336" height="68" rx="8" fill={c[k]} fillOpacity={0.14} stroke={c[k]} />
            {txt(theme, x + 14, y + 28, p.n + " " + p.t, 13, "start", theme.text.primary)}
            {txt(theme, x + 14, y + 50, p.s, 10.5)}
          </g>
        );
      })}
      {txt(theme, 372, 20 + 3 * 84 + 30, "约束：T选择 + T取数 ≤ A（窗口）", 12.5, "start", theme.text.primary)}
      {txt(theme, 372, 20 + 3 * 84 + 50, "超时只会让注意力晚开始，不会丢块。", 10.5)}
    </svg>
  );
}

// ---------- ④ 量化对比（论文数据） ----------
// 来源：MFlashKV 论文 Table 1（4 KiB 读延迟）与 §8.2（768 会话时的读取等待占比）
const LAT = [
  { l: "本地 SSD，单次 4 KiB 读（P50）", v: 32.3, k: 0 },
  { l: "远端 SSD 池，单次 4 KiB 读（P50）", v: 65.6, k: 0 },
  { l: "远端，64 块作为一批（P50）", v: 137.0, k: 2 },
  { l: "远端，16 块逐个串行读（P50）", v: 802.1, k: 3 },
];

function renderLatency(theme: Theme) {
  const c = theme.dataviz.categorical;
  const max = 812;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="4 KiB 读延迟对比：本地 32.3 微秒，远端单次 65.6，远端批量 64 块 137，远端串行 16 块 802.1">
      {txt(theme, 16, 22, "读 SSD 要多久？（4 KiB 读，P50，μs；MFlashKV 论文 Table 1）", 13, "start", theme.text.primary)}
      {LAT.map((b, i) => {
        const y = 40 + i * 46;
        const w = Math.max(4, (b.v / max) * 380);
        return (
          <g key={b.l}>
            {txt(theme, 16, y + 15, b.l, 11.5, "start", theme.text.primary)}
            <rect x="270" y={y + 2} width={w} height="18" rx="4" fill={c[b.k]} fillOpacity={0.75} />
            {txt(theme, 276 + w, y + 16, b.v + " μs", 11.5, "start", theme.text.primary)}
          </g>
        );
      })}
      <line x1={270 + (812 / max) * 380} y1="34" x2={270 + (812 / max) * 380} y2="222" stroke={theme.text.tertiary} strokeDasharray="4 3" />
      {txt(theme, 16, 238, "虚线：一层 decode 约 812 μs（论文）。串行读 16 块就几乎吃掉一整层；批量发 64 块只要 137 μs。", 11)}
    </svg>
  );
}

const STALL = [
  { l: "预测式预取（Janus）", v: 23.4, k: 3 },
  { l: "两层前瞻（MFlashKV）", v: 1.7, k: 2 },
];

function renderStall(theme: Theme) {
  const c = theme.dataviz.categorical;
  return (
    <svg width="100%" viewBox="0 0 720 150" role="img" aria-label="768 个并发会话时，decode 时间中等待 KV 读取的占比：Janus 23.4%，MFlashKV 1.7%">
      {txt(theme, 16, 22, "decode 时间里有多少在「等 KV 读取」？（768 个并发会话；论文 §8.2）", 13, "start", theme.text.primary)}
      {STALL.map((b, i) => {
        const y = 42 + i * 46;
        const w = Math.max(4, (b.v / 30) * 380);
        return (
          <g key={b.l}>
            {txt(theme, 16, y + 15, b.l, 11.5, "start", theme.text.primary)}
            <rect x="270" y={y + 2} width={w} height="18" rx="4" fill={c[b.k]} fillOpacity={0.8} />
            {txt(theme, 276 + w, y + 16, b.v + "%", 11.5, "start", theme.text.primary)}
          </g>
        );
      })}
      {txt(theme, 16, 142, "同样的 SSD 池，差别在于「什么时候知道要读哪些块」。", 11)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("mflash");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-12-09"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 8 日上午至 12 月 9 日上午约 24 小时内五个领域的要闻，并用链路图、层间时间线和延迟对比讲解 KV Cache 的 SSD 分层卸载与两层前瞻预取。"
    >
      <Callout lead="今日主线" tone="info">
        纽约时报起诉马斯克旗下 SpaceX 的 AI 部门，指 Grok 用其报道训练；MiniMax 开源把 KV 缓存放到 SSD 的 MFlashKV。德国萨克森-安哈尔特选出首位 AfD 州长；卡塔尔谴责伊朗袭击其液化天然气运输船。漫画名家弗兰克·米勒去世，《月之暗面》成为首张在美榜停留 1000 周的专辑。游戏方面，Valve 因安全漏洞关闭《传送门 2》合作模式。《AI 每日一学》讲 KV Cache 的 SSD 分层卸载与两层前瞻预取。
      </Callout>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "全部" },
          { value: "ai", label: "AI" },
          { value: "tech", label: "科技" },
          { value: "politics", label: "政治" },
          { value: "culture", label: "人文" },
          { value: "games", label: "游戏" },
          { value: "learn", label: "每日一学" },
        ]}
      />

      {tab === "all" ? (
        <TableOfContents
          title="目录"
          items={[
            { label: "今日总览", id: "overview" },
            { label: "人工智能", id: "ai" },
            { label: "科技", id: "tech" },
            { label: "政治", id: "politics" },
            { label: "人文", id: "culture" },
            { label: "游戏", id: "games" },
            { label: "AI 每日一学：KV Cache 的 SSD 分层卸载", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "纽约时报起诉 SpaceX AI 部门；MiniMax 开源 MFlashKV；阿里发布 45 秒视频模型 HappyWan；ARC Prize 首次颁发大奖", "新闻版权诉讼扩大到新被告；推理存储开始往 SSD 下沉；开源小模型在抽象推理竞赛中胜出"],
              ["科技", "天数智芯发布 SSD 直连 GPU 方案；国产卡训练万亿模型提速；微软 12 月补丁创新高；DoorDash 泄露约 2.73 亿用户数据", "国产算力在存储和训练两端同时推进；AI 辅助攻击让数据泄露规模变大"],
              ["政治", "AfD 首次拿下德国一州州长；卡塔尔谴责伊朗袭击 LNG 船；巴基斯坦与阿富汗互相空袭；习近平会见波兰总理图斯克", "德国政治格局被打破，海湾航运与南亚边境同时升级"],
              ["人文", "弗兰克·米勒去世；罗马角斗士训练学校对公众开放；《月之暗面》美榜 1000 周；文联十二大、作协十一大开幕", "流行文化与文化遗产同时出现标志性节点"],
              ["游戏", "《传送门 2》合作模式因漏洞关闭；《绝地潜兵 2》大型更新；BAFTA 游戏奖 2027 长名单公布；《王者荣耀》追查泄密", "老引擎安全问题波及一批经典游戏；年度奖项进入长名单阶段"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="版权诉讼、推理存储、视频生成与推理竞赛">
          <Rows
            rows={[
              { lead: "01", title: "纽约时报起诉马斯克旗下 SpaceX 的 AI 部门，指控 Grok 未经授权用其报道训练", detail: "诉状称 Grok 被设计成实时抓取突发新闻、重组文章，还教用户绕过付费墙；时报要求赔偿、禁止继续使用其内容，若胜诉还要求销毁用其作品训练的模型（Ars Technica 称包括 Grok 4 和在研的 Grok 5）。这是时报在起诉 OpenAI、微软、Perplexity 之后又一个新被告，新闻版权之争继续扩大。", meta: "TechCrunch · Ars Technica · 2026-12-08" },
              { lead: "02", title: "MiniMax 开源 MFlashKV：让加速器直接读写远端 NVMe SSD 上的 KV 缓存块", detail: "面向稀疏注意力和 PD 分离架构，在 decode 侧按需从 SSD 池加载 KV 块。MiniMax 称在 M4 测试中，SSD 承载的 KV 缓存与全部放在 HBM 的基线在单 token 耗时等指标上持平，国产 SSD 每 GB 成本比 HBM 低约 99.4%（厂商口径）。长上下文智能体的显存压力，开始用更便宜的存储来解。", meta: "MiniMax · arXiv · 2026-12-07" },
              { lead: "03", title: "阿里发布视频生成模型 HappyWan，单次生成最长 45 秒", detail: "主流视频模型单次多为几秒到约 15 秒；HappyWan 可在一次生成里安排景别和机位变化，单次最多接受 70 个参考素材（50 张图、10 段视频、10 段音频），并支持按时间戳局部修改。不过一次生成 45 秒能否在复杂场景里保持人物和空间一致，还需要实际使用来检验。", meta: "TechNode · Digital Trends · 2026-12-08" },
              { lead: "04", title: "ARC Prize 2026 首次颁发大奖：压缩后的开源 Qwen 模型在 ARC-AGI-2 私有集拿到 91.25%", detail: "Fields Model Initiative 的 Yi-Chia Chen 用剪枝、3-bit 量化的 Qwen3.8-Flash-Next 加编程智能体，在 4 张 L4 上完成离线评测；去年获胜的私有集成绩是 24.03%。四个超过 85% 的开源方案让 ARC-AGI-1/2 的 Kaggle 赛制结束，而交互式的 ARC-AGI-3 大奖仍无人拿到。", meta: "ARC Prize · 2026-12-04 公布，12-08 持续报道" },
            ]}
          />
          <LinkCards
            links={[
              { title: "The New York Times sues SpaceXAI for allegedly training Grok on its copyrighted work", site: "TechCrunch", href: "https://techcrunch.com/2026/12/08/the-new-york-times-sues-spacexai-for-allegedly-training-grok-on-its-copyrighted-work/" },
              { title: "New York Times sues SpaceX to stop Grok from stealing news in real time", site: "Ars Technica", href: "https://arstechnica.com/tech-policy/2026/12/nyt-lawsuit-says-musk-designed-grok-to-steal-breaking-news-reconstruct-stories/" },
              { title: "MiniMax Open-Sources MFlashKV", site: "MiniMax", href: "https://www.minimax.io/blog/mflashkv-open" },
              { title: "MFlashKV: LLM Model and Storage Infrastructure Co-Design for High-Performance Sparse Attention Serving", site: "arXiv", href: "https://arxiv.org/abs/2612.09588" },
              { title: "Alibaba unveils HappyWan AI video model with up to 45 seconds of video generation in a single run", site: "TechNode", href: "https://technode.com/2026/12/08/alibaba-unveils-happywan-ai-video-model-with-up-to-45-seconds-of-video-generation-in-a-single-run/" },
              { title: "ARC Prize 2026 Results and Analysis", site: "ARC Prize", href: "https://arcprize.org/blog/arc-prize-2026-results-analysis" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="国产算力、系统补丁与数据泄露">
          <Rows
            rows={[
              { lead: "01", title: "天数智芯发布 GPU 存储直通方案：NVMe SSD 数据绕过主机内存直达 GPU 显存", detail: "基于自研 ixfile 技术栈，用 DMA 让 SSD 与显存直接传输。官方称在长上下文场景下首字延迟（TTFT）最高优化 21.31 倍，但测试条件未有第三方完整披露。和 MiniMax 的 MFlashKV 一样，都在用便宜的 SSD 缓解 HBM 紧缺。", meta: "BT财经 · 2026-12-08" },
              { lead: "02", title: "「国芯配国模」向训练环节延伸：中国电信用 8192 张昇腾 NPU 训练 2850 亿参数星辰大模型", detail: "上海证券报调研称，阿里已用平头哥芯片训练下一代千问，美团基于国产算力集群训练万亿参数级模型，摩尔线程首次交付单体 2 万卡智算集群。阿里 CEO 吴泳铭判断 2027、2028 年可能是国内算力供应最紧张的两年。", meta: "上海证券报（21 财经转载）· 2026-12-08" },
              { lead: "03", title: "微软 12 月补丁星期二修复创纪录的 1,541 个漏洞，含 2 个已被利用的零日漏洞", detail: "BleepingComputer 称这是微软史上最大的一次补丁星期二，105 个为「严重」级别。两个被利用的零日分别是 Azure API Management 提权漏洞（曾被用于窃取 API 凭据）和 Exchange Server 的 OWA 跨站脚本漏洞。The Register 等按不同口径统计为约 1,300 个。", meta: "BleepingComputer · The Register · 2026-12-08" },
              { lead: "04", title: "DoorDash 数据泄露：Have I Been Pwned 统计受影响邮箱超过 2.73 亿", detail: "泄露数据包括姓名、邮箱、电话和送餐地址。DoorDash 称攻击者「使用了 AI 工具」获取用户信息。外卖地址暴露住址，让这次泄露比一般邮箱泄露更敏感。", meta: "TechCrunch · 路透 · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "告别HBM焦虑！国产AI芯片用SSD直连显存把推理提速21倍", site: "BT财经", href: "https://businesstimescn.com/articles/634697.html" },
              { title: "国产卡训练万亿大模型，巨头集体“换芯”", site: "21财经（上海证券报）", href: "https://www.21jingji.com/article/20261208/herald/4fdadb46b0d2f6bff3f96844a1fee1d8.html" },
              { title: "Microsoft December 2026 Patch Tuesday fixes 1,541 flaws, four zero days", site: "BleepingComputer", href: "https://www.bleepingcomputer.com/news/microsoft/microsoft-december-2026-patch-tuesday-fixes-1-541-flaws-four-zero-days/" },
              { title: "DoorDash data breach leaks over 273M users' addresses", site: "TechCrunch", href: "https://techcrunch.com/2026/12/07/doordash-data-breach-leaks-over-273m-users-addresses/" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="德国政坛突破、海湾与南亚冲突、中欧外交">
          <Rows
            rows={[
              { lead: "01", title: "AfD 的乌尔里希·西格蒙德当选萨克森-安哈尔特州州长，德国首次出现 AfD 州长", detail: "第二轮投票中他获得 83 票中的 44 票，达到绝对多数；第一轮 41 票，差一票。AfD 在州议会只有 39 席，说明有其他党派议员在秘密投票中支持了他。该州 AfD 自 2023 年起被州宪法保卫局列为「确证的极右翼」。昨天日报预告的选举，今天出了结果。", meta: "MDR · tagesschau · 路透 · 2026-12-08" },
              { lead: "02", title: "卡塔尔谴责其液化天然气运输船「乌姆萨拉勒」号在海湾遇袭，指认伊朗", detail: "卡塔外交部称这是「敌对行为」，公然违反国际法和《联合国宪章》，威胁海上航行与全球能源供应稳定；船东 Nakilat 称船员无人受伤，船体受损。伊朗方面称有油轮在霍尔木兹海峡触雷。卡塔尔此前一直在推动美伊外交解决，冲突外溢到能源运输。", meta: "半岛电视台 · 新华社（环球网转载）· 2026-12-08" },
              { lead: "03", title: "巴基斯坦空袭阿富汗尼姆鲁兹省，称打死 37 名武装分子；阿富汗称报复性打击巴基斯坦俾路支省", detail: "巴基斯坦称行动针对策划袭击雷科迪克（Reko Diq）矿区的组织。随后阿富汗国防部称打击了俾路支省努什基地区一处与巴情报机构有关的设施，造成 24 人死伤（阿方说法）。两国边境冲突再度升级。", meta: "Dawn · 路透 · The Hindu · 2026-12-08" },
              { lead: "04", title: "习近平在北京会见波兰总理图斯克；同日中俄蒙举行安全事务高级代表会晤", detail: "习近平称中欧之间存在的分歧很多是阶段性的，今年是中波全面战略伙伴关系 10 周年。晚间王毅与俄罗斯安全会议秘书绍伊古、蒙古国家安全委员会秘书宾巴扎尔格勒会晤，王毅提到要警惕日本开历史倒车。", meta: "新华社 · 澎湃新闻 · 联合早报 · 2026-12-08" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Ulrich Siegmund zum Ministerpräsidenten gewählt: AfD stellt erstmals Regierungschef", site: "MDR", href: "https://www.mdr.de/nachrichten/sachsen-anhalt/landtagswahl/wahl-ministerpraesident-siegmund,ministerpraesidentenwahl-naht-100.html" },
              { title: "Sachsen-Anhalt: AfD-Kandidat Siegmund ist neuer Ministerpräsident", site: "tagesschau", href: "https://www.tagesschau.de/inland/sachsen-anhalt-siegmund-gewaehlt-100.html" },
              { title: "Qatar condemns Iran's attacks on gas carrier 'Umm Slal'", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/8/qatar-strongly-condemns-irans-attacks-on-gas-carrier-umm" },
              { title: "Pakistan airstrike in Afghanistan kills dozens of terrorists", site: "Dawn", href: "https://www.dawn.com/news/2049862" },
              { title: "Afghanistan says it struck targets in Pakistan's Balochistan in retaliation for airstrikes", site: "The Hindu", href: "https://www.thehindu.com/news/international/afghanistan-strikes-pakistans-balochistan-in-retaliation-for-airstrikes/article71793274.ece" },
              { title: "习近平会见波兰总理图斯克", site: "澎湃新闻（新华社）", href: "https://www.thepaper.cn/newsDetail_forward_34653241" },
              { title: "中俄蒙举行安全事务高级代表会晤", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34656372" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="漫画、考古、音乐纪录与文艺大会">
          <Rows
            rows={[
              { lead: "01", title: "《蝙蝠侠：黑暗骑士归来》《罪恶之城》作者弗兰克·米勒去世，享年 69 岁", detail: "家人称他死于动脉粥样硬化性心血管疾病。他为漫威和 DC 都创作过，重塑了蝙蝠侠的黑色硬派形象，《300》《罪恶之城》被改编成电影。一位同行漫画作者称他是「一个时代最具独特性、最有活力、最有影响力的创作者」。", meta: "BBC · 纽约时报 · 路透 · 2026-12-08" },
              { lead: "02", title: "罗马古罗马最大的角斗士训练学校 Ludus Magnus 修复后全面向公众开放", detail: "建于图密善皇帝时期（公元 81–96 年），内有一座小型竞技场，看台可容纳约 3,000 名观众，并有地道通往斗兽场。350 万欧元修复资金来自欧盟疫后复苏基金；新设的坡道和步道方便行动不便者进入。", meta: "罗马市政府 · 卫报 · 2026-12-07/08" },
              { lead: "03", title: "平克·弗洛伊德《月之暗面》成为史上首张在美国专辑榜停留 1,000 周的专辑", detail: "这张 1973 年的专辑本周还从第 147 位升到第 123 位。紧随其后的是鲍勃·马利精选集（968 周）和 Journey 精选集（938 周）。流媒体时代，老专辑仍在被新一代听众反复播放。", meta: "卫报 · Billboard · 2026-12-08" },
              { lead: "04", title: "中国文联十二大、中国作协十一大在北京开幕，习近平出席并讲话", detail: "讲话以「坚定文化自信、矢志创新创造、努力实干担当」为主题，提出三点希望，并提到互联网普及、人工智能大量应用使文艺创作主体更多元，越要防止心浮气躁、粗制滥造。同一天，苏格兰最大音乐节 TRNSMT 宣布停办。", meta: "新华社（中国政府网）· BBC · 2026-12-08" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Batman and Daredevil comic book author Frank Miller dies at 69", site: "BBC", href: "https://www.bbc.co.uk/news/articles/crgj3p5z121eo" },
              { title: "Rome opens ruins of gladiator training school to the public after €3.5m restoration", site: "The Guardian", href: "https://www.theguardian.com/world/2026/dec/08/rome-opens-ancient-gladiator-training-school-public-restoration-ludus-magnus" },
              { title: "Apre al pubblico l'area archeologica del Ludus Magnus", site: "Roma Capitale", href: "https://www.comune.roma.it/web/it/notizia/ludus-magnus-apre-pubblico-grande-palestra-gladiatoria.page" },
              { title: "Pink Floyd's The Dark Side of the Moon becomes first album to hit 1,000 weeks on US chart", site: "The Guardian", href: "https://www.theguardian.com/music/2026/dec/08/pink-floyd-the-dark-side-of-the-moon-first-album-1000-weeks-us-chart" },
              { title: "习近平：在中国文联十二大、中国作协十一大开幕式上的讲话", site: "中国政府网（新华社）", href: "https://www.gov.cn/yaowen/liebiao/202612/content_7088144.htm" },
              { title: "TRNSMT organisers axe Scotland's biggest music festival", site: "BBC", href: "https://www.bbc.co.uk/news/articles/c9vg2zxj3l3vo" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="安全漏洞、大型更新、年度奖项与内容泄密">
          <Rows
            rows={[
              { lead: "01", title: "Valve 关闭《传送门 2》合作匹配，疑与 Source 1 引擎远程代码执行漏洞有关", detail: "更新说明只写了「安全修复和改进」。Source 模组作者 mastercoms 称，所有 Source 1 游戏都被认为含有可被利用的代码，包括《军团要塞 2》《半条命 2：死亡竞赛》等；目前只有《传送门 2》关闭了联机功能。", meta: "Rock Paper Shotgun · Eurogamer · 2026-12-08" },
              { lead: "02", title: "《绝地潜兵 2》大型更新「Wings of Annihilation」上线：机器人军团入侵超级地球控制的大城市", detail: "新增围攻巡洋舰、自主扫射机、生化猎犬等敌人，以及行星防御炮；更新还加入战斗腰带等内容。这是 8.0.0 版本，延续游戏的「银河战争」叙事。", meta: "PlayStation Blog · 2026-12-08" },
              { lead: "03", title: "BAFTA 游戏奖 2027 长名单公布：《GTA 6》以 12 项提名领跑", detail: "共 60 款游戏进入 17 个竞赛类别的长名单，252 款游戏参评。最佳游戏长名单包括《007 First Light》《Control Resonant》《生化危机 安魂曲》等。获奖名单将于 2027 年 4 月 14 日公布。", meta: "BAFTA · VGC · 2026-12-08" },
              { lead: "04", title: "《王者荣耀》发布声明：部分未公开内容提前泄露，已锁定泄露源头，将追究法律责任", detail: "官方称泄露内容混杂较多不实消息，处于打磨阶段、不代表最终效果，可能影响后续上线节奏。《GTA 6》同日推送第三次大型更新，修复多个任务卡关、自动存档等问题。", meta: "澎湃新闻 · GameSpot · 2026-12-08" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Portal 2 and other multiplayer Source 1 games affected by remote code execution exploit", site: "Rock Paper Shotgun", href: "https://www.rockpapershotgun.com/portal-2-and-other-multiplayer-source-1-games-affected-by-remote-code-execution-exploit-with-portal-2s-co-op-disabled-entirely-for-now" },
              { title: "Invasion of the Automatons in Helldivers 2's Wings of Annihilation Major Update, out now", site: "PlayStation Blog", href: "https://blog.playstation.com/2026/12/08/invasion-of-the-automatons-in-helldivers-2s-wings-of-annihilation-major-update-out-now/" },
              { title: "GTA 6 leads BAFTA Games Awards 2027 longlist with 12 nominations", site: "VGC", href: "https://www.videogameschronicle.com/news/gta-6-leads-bafta-games-awards-2027-longlist-with-12-nominations/" },
              { title: "《王者荣耀》发布声明：已锁定泄露源头，将严肃追究其法律责任", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34656697" },
              { title: "GTA 6's New Update Fixes Several Mission-Breaking Bugs And Other Issues", site: "GameSpot", href: "https://www.gamespot.com/articles/gta-6-new-update-fixes-several-mission-breaking-bugs-and-other-issues/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：KV Cache 的 SSD 分层卸载与两层前瞻预取" id="learn" caption="AI Infra · 推理服务链路 · 以 MiniMax 开源的 MFlashKV 为主线">
          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>前几期讲过 PagedAttention 怎样在显存里分页管理 KV、PD 分离怎样把 Prefill 和 Decode 拆开、前缀缓存怎样复用历史。今天往存储层级再往下一层：多轮智能体的会话动辄十几万 token，暂停等工具返回时 KV 还得留着。论文统计，一个 decode 节点的历史 KV 很容易超过 HBM 和主机内存，于是把完整历史放到跨节点的 SSD 池。瓶颈随之变成：稀疏注意力每层只读少数几块，但这几块要在这一层开始注意力之前从 SSD 拿回来。</Text>
          </Section>

          <Section heading="② 底层机制：什么时候知道要读哪些块" caption="切换两种做法，看预取窗口和补读发生在哪里">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "janus", label: "预测式预取" },
                { value: "mflash", label: "两层前瞻" },
              ]}
            />
            {renderTimeline(theme, mode)}
            <Callout lead={MODES[mode].label}>{MODES[mode].note}</Callout>
            <Steps
              steps={[
                { title: "稀疏注意力：索引器决定读哪些块", detail: "每个稀疏层有一个轻量索引器，给全部历史打分，选出 Top-k 个块给注意力用。注意力本身只算 k 块，但索引器要扫完整段历史，上下文越长越慢。" },
                { title: "难点一：远端 SSD 慢，而且是大量小随机读", detail: "论文实测，单次 4 KiB 读的中位延迟从本地 32.3 μs 升到远端 65.6 μs；选中的块分散在历史各处，逐个读会把往返延迟叠加起来。" },
                { title: "难点二：索引器本身成了瓶颈", detail: "1M token 历史、decode 批量 64 时，索引器占每层 decode 时间的 56%。它还会和 KV 抢 HBM。" },
                { title: "难点三：提前预测会掉精度", detail: "不经训练直接用两层之前的状态做选择，RULER-32K 多键检索准确率从 81.8% 降到 70.2%。所以 MFlashKV 选择把「提前选择」训练进模型。" },
              ]}
            />
          </Section>

          <Section heading="③ 数据与张量流转：一个 decode 步里 KV 怎么到位">
            {renderFlow(theme)}
            <Table
              columns={["设计", "解决什么", "做法"]}
              rows={[
                ["训练出的两层前瞻", "打开预取窗口，消灭补读", "ℓ 的索引器读 ℓ−2 的 pre-MoE 残差，输出即最终 Top-k"],
                ["学习式索引压缩 + FP4", "索引器扫描太慢、占显存", "索引键沿序列维压缩 4 倍并量化为 FP4，全部常驻 HBM"],
                ["页对齐的共享 KV 布局", "小块读取浪费带宽", "16 个 token 的 KV 块正好装进 1 个 4 KiB 页，一次缺失 = 一次读页"],
                ["全局 LRU 缓存 + Prefill 预热", "减少缺失次数", "每张 GPU 一个跨层、跨请求共享的精确 LRU 池，用 Prefill 的选择结果预热"],
                ["GPU 直驱 I/O", "CPU 成为小读瓶颈", "GPU 经 RDMA 直接写远端 NVMe 队列、敲 doorbell；提交与完成分成两个 kernel"],
              ]}
            />
          </Section>

          <Section heading="④ 量化直觉（论文实测数据）">
            {renderLatency(theme)}
            {renderStall(theme)}
            <Table
              columns={["系统", "KV 存放", "中位 TPOT ≤ 25 ms 下的最高吞吐", "受限于"]}
              rows={[
                ["All-HBM", "全部在 HBM", "38.8K tok/s", "HBM 容量"],
                ["HiCache", "HBM + 主机 DRAM", "38.6K tok/s", "单步耗时"],
                ["MFlashKV（DRAM）", "主机 DRAM", "42.9K tok/s", "DRAM 容量"],
                ["Janus", "SSD", "未达标", "读取等待"],
                ["MFlashKV", "SSD 池", "53.8K tok/s", "仅受测试最大负载限制"],
              ]}
            />
            <Callout lead="怎么读这张表">并发会话从 768 增到 1,152 时，All-HBM 因历史被挤出显存、需要重算而跌到 2.1K tok/s；MFlashKV 在 HBM 只留工作集，批量变大而单 token 耗时只涨 20.3%。论文摘要称，相比 Janus，MFlashKV 输出吞吐为 1.5–1.8 倍，单 token 延迟降低 48–52%。以上均为论文在 MiniMax-M4 与 DeepSWE 智能体轨迹上的结果。</Callout>
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <Table
              columns={["代价 / 边界", "具体是什么", "什么时候划算"]}
              rows={[
                ["要改模型并继续训练", "两层前瞻和索引压缩直接替换选择逻辑，不训练会掉检索精度；论文用分阶段的中期训练恢复", "自己训练模型、且有长上下文智能体流量的团队"],
                ["依赖稀疏注意力", "稠密注意力每步要读全部历史，SSD 带宽扛不住", "块稀疏注意力模型（按 16 token 块选择）"],
                ["SSD 池与专用驱动", "存储节点要加载内核模块接管 NVMe 控制器，需要独占设备", "有存储节点、能做 RDMA 网络的集群"],
                ["写入与回收", "decode 新生成的 KV 异步写回 SSD 池；会话暂停时等写回完成才释放 HBM", "多轮会话频繁暂停、恢复的场景"],
                ["硬件生态", "开源实现支持 NVIDIA（CUDA SM90+）和昇腾 950 AIV", "国产加速器上缓解 HBM 紧缺"],
              ]}
            />
            <Text>关联：PagedAttention 解决「显存里怎么摆」，PD 分离解决「Prefill 和 Decode 放哪台机器」，前缀缓存解决「历史能不能复用」。今天解决的是「历史放在更便宜的 SSD 上，还能不能按时读回来」。核心思路是把「提前多久知道要读什么」从系统的猜测，变成模型训练出来的能力。</Text>
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "MFlashKV: LLM Model and Storage Infrastructure Co-Design for High-Performance Sparse Attention Serving（论文）", site: "arXiv", href: "https://arxiv.org/abs/2612.09588" },
                { title: "MiniMax-AI/MFlashKV：开源代码（CUDA 与昇腾后端）", site: "GitHub", href: "https://github.com/MiniMax-AI/MFlashKV" },
                { title: "MiniMax Open-Sources MFlashKV（官方博客）", site: "MiniMax", href: "https://www.minimax.io/blog/mflashkv-open" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {tab === "all" || tab === "learn" ? (
        <Section heading="专业名词讲解表" id="glossary" caption="按类别筛选本期出现的关键术语">
          <Segmented
            value={glossCat}
            onChange={setGlossCat}
            options={[
              { value: "all", label: "全部" },
              { value: "kv", label: "KV 与缓存" },
              { value: "io", label: "存储与 I/O" },
              { value: "model", label: "模型与选择" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "kv", term: "KV Cache", meaning: "把每个历史 token 的 Key、Value 存下来，下一步不用重算。", why: "Decode 每步都要读历史 KV；长会话里它比模型权重还占地方。" },
  { cat: "kv", term: "PD 分离", meaning: "把处理提示词的 Prefill 和逐字生成的 Decode 放到不同机器。", why: "MFlashKV 建在 PD 分离之上：Prefill 写 SSD 池，Decode 按需读。" },
  { cat: "kv", term: "稀疏注意力", meaning: "每个查询只看历史中的一部分块，而不是全部。", why: "让「只从 SSD 取少数几块」成为可能。" },
  { cat: "kv", term: "索引器（Indexer）", meaning: "给历史块打分、挑出 Top-k 的轻量模块。", why: "它的扫描随上下文变长而变慢，是本文的瓶颈之一。" },
  { cat: "kv", term: "LRU 缓存", meaning: "空间不够时，先淘汰最久没用过的数据。", why: "缓存规划器用一个全局精确 LRU 池，减少要去 SSD 读的块数。" },
  { cat: "kv", term: "工作集", meaning: "当前真正会被用到的那一小部分数据。", why: "HBM 只保留工作集，完整历史放 SSD。" },
  { cat: "model", term: "两层前瞻（2-layer lookahead）", meaning: "用两层之前的隐藏状态，提前算出后面某层要读哪些块。", why: "打开约 1.5 层的预取窗口，让 SSD 读取藏在计算后面。" },
  { cat: "model", term: "预测式预取 / 补读", meaning: "先猜要读什么并预取，到时发现猜错再补读。", why: "Janus 的做法；补读在关键路径上，会拖慢注意力。" },
  { cat: "model", term: "索引压缩（Softmax Pool）", meaning: "把相邻的索引键按学习到的权重合并，缩短索引。", why: "索引扫描变短，索引也能全部放进 HBM。" },
  { cat: "model", term: "FP4 / FP8", meaning: "用 4 位或 8 位数存一个数值，省空间但精度更低。", why: "索引键用 FP4，KV 用共享 FP8，让一块正好是 4 KiB。" },
  { cat: "io", term: "NVMe SSD", meaning: "走 PCIe 的高速固态硬盘协议。", why: "SSD 池的介质，容量大、每 GB 便宜。" },
  { cat: "io", term: "4 KiB 页", meaning: "SSD 读写的最小单位之一。", why: "读不满一页也要传一页；页对齐布局让一块 = 一页。" },
  { cat: "io", term: "提交队列 / 完成队列（SQ/CQ）", meaning: "NVMe 的请求队列和结果队列。", why: "GPU 直接往远端 SQ 写命令，再查 CQ 看是否完成。" },
  { cat: "io", term: "Doorbell（门铃寄存器）", meaning: "写一下就通知设备「有新命令」的寄存器。", why: "GPU 通过 RDMA 敲远端 doorbell，触发 SSD 读。" },
  { cat: "io", term: "GPU 直驱 I/O", meaning: "由 GPU 自己发起存储读写，不经过 CPU。", why: "避免 CPU 成为大量小随机读的瓶颈。" },
  { cat: "io", term: "RDMA / RoCEv2", meaning: "一台机器直接读写另一台的内存，RoCEv2 是跑在以太网上的 RDMA。", why: "跨节点访问 SSD 池的通道。" },
  { cat: "io", term: "TPOT", meaning: "每输出一个 token 的耗时。", why: "衡量 decode 速度；论文用 25 ms 中位 TPOT 作为达标线。" },
  { cat: "news", term: "合理使用（Fair use）", meaning: "美国版权法允许在特定条件下不经授权使用作品。", why: "时报在诉状中称 SpaceXSI 的使用「不是合理使用」。" },
  { cat: "news", term: "零日漏洞", meaning: "厂商还没发布修复、或已被利用的安全漏洞。", why: "微软 12 月补丁修复了 2 个已被利用的零日漏洞。" },
  { cat: "news", term: "补丁星期二", meaning: "微软每月第二个星期二集中发布安全更新。", why: "12 月一次修复 1,541 个漏洞，创纪录。" },
  { cat: "news", term: "ARC-AGI", meaning: "用图形规律题测试 AI 抽象推理能力的基准。", why: "2026 年首次有开源方案在 ARC-AGI-2 上超过 85%，拿到大奖。" },
  { cat: "news", term: "绝对多数", meaning: "超过全体成员半数的票数。", why: "萨克森-安哈尔特选州长前两轮需要绝对多数（42 票），西格蒙德第二轮得 44 票。" },
  { cat: "news", term: "宪法保卫局", meaning: "德国负责监控威胁宪法秩序的组织的机构。", why: "将萨克森-安哈尔特州 AfD 列为「确证的极右翼」。" },
  { cat: "news", term: "液化天然气（LNG）运输船", meaning: "运送低温液化天然气的专用船。", why: "卡塔尔籍 LNG 船「乌姆萨拉勒」号在海湾遇袭。" },
  { cat: "news", term: "长名单 / 短名单", meaning: "奖项先公布较长的入围名单，再缩小为最终提名名单。", why: "BAFTA 游戏奖 2027 公布了 60 款游戏的长名单。" },
];
