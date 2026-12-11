import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Policy = "prefill" | "decode" | "chunked";
type Budget = "b512" | "b2048";
type GlossCat = "all" | "sched" | "perf" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "请求到达", s: "长短不一的提示词", k: 4 },
    { t: "调度器（每轮组批）", s: "迭代级批处理：决定这一轮算哪些 token", k: 1 },
    { t: "GPU 前向计算", s: "Prefill 块 + Decode 单 token 混在一批", k: 0 },
    { t: "输出 token", s: "流式返回；Decode 进入下一轮", k: 4 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="推理服务链路中调度器的位置：每轮组批决定 Prefill 与 Decode 如何混跑">
      {txt(theme, 16, 22, "在线推理服务链路（单实例视角）", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = 16 + i * 176;
        const hot = i === 1;
        return (
          <g key={b.t}>
            <rect x={x} y="36" width="156" height="60" rx="8" fill={c[b.k]} fillOpacity={hot ? 0.32 : 0.14} stroke={c[b.k]} strokeWidth={hot ? 2 : 1} />
            {txt(theme, x + 78, 60, b.t, 12.5, "middle", theme.text.primary)}
            {txt(theme, x + 78, 80, b.s, 9.5, "middle")}
            {i < 3 ? <line x1={x + 156} y1="66" x2={x + 176} y2="66" stroke={theme.text.tertiary} strokeWidth="1.5" /> : null}
          </g>
        );
      })}
      <path d="M 632 96 C 632 120, 280 120, 280 100" fill="none" stroke={theme.text.tertiary} strokeDasharray="4 3" />
      {txt(theme, 456, 134, "每个 Decode 步都回到调度器重新组批", 10.5, "middle")}
      {txt(theme, 16, 168, "两种相反的计算特性", 13, "start", theme.text.primary)}
      <rect x="16" y="180" width="336" height="54" rx="8" fill={c[0]} fillOpacity={0.14} stroke={c[0]} />
      {txt(theme, 28, 201, "Prefill：一次并行处理整段提示词", 12, "start", theme.text.primary)}
      {txt(theme, 28, 221, "计算密集，几百个 token 就能吃满 GPU", 10.5)}
      <rect x="368" y="180" width="336" height="54" rx="8" fill={c[2]} fillOpacity={0.14} stroke={c[2]} />
      {txt(theme, 380, 201, "Decode：每个请求每轮只生成 1 个 token", 12, "start", theme.text.primary)}
      {txt(theme, 380, 221, "访存密集：大部分时间在从 HBM 读权重", 10.5)}
    </svg>
  );
}

// ---------- ② 三种调度策略时间线 ----------
type Cell = { it: number; kind: "d" | "p" | "chunk" | "stall" | "wait"; label: string; span?: number };
const POLICIES: Record<Policy, { label: string; note: string; rows: { name: string; cells: Cell[] }[] }> = {
  prefill: {
    label: "Prefill 优先（vLLM / Orca 的迭代级批处理）",
    note: "新请求 C 一到，就整段做完它的 Prefill。这一轮迭代很长，正在生成的 A、B 被卡住——论文称之为「生成停顿（generation stall）」，吞吐高，但逐 token 延迟（TBT）会出现尖峰。",
    rows: [
      { name: "请求 A（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "stall", label: "停顿", span: 2 },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }] },
      { name: "请求 B（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "stall", label: "停顿", span: 2 },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }] },
      { name: "请求 C（新到，长提示）", cells: [
        { it: 1, kind: "p", label: "整段 Prefill（这一轮很长）", span: 2 },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }] },
    ],
  },
  decode: {
    label: "Decode 优先（请求级批处理，如 FasterTransformer）",
    note: "不让新请求插队：等正在生成的请求全部结束后才开始新的 Prefill。A、B 的输出很平滑，但 C 的首 token 要等很久，而且 Decode 批量变小，吞吐下降。",
    rows: [
      { name: "请求 A（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "d", label: "D" }, { it: 2, kind: "d", label: "D" },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }] },
      { name: "请求 B（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "d", label: "D" }, { it: 2, kind: "d", label: "D" },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }] },
      { name: "请求 C（新到，长提示）", cells: [
        { it: 1, kind: "wait", label: "排队等待 A、B 结束" }, { it: 2, kind: "wait", label: "" }, { it: 3, kind: "wait", label: "" },
        { it: 4, kind: "wait", label: "" }, { it: 5, kind: "wait", label: "" }, { it: 6, kind: "p", label: "Prefill" }] },
    ],
  },
  chunked: {
    label: "分块预填充 + 无停顿组批（Sarathi-Serve）",
    note: "把 C 的长 Prefill 切成若干块，每轮只塞进「token 预算」允许的一块，和 A、B 的 Decode 放在同一批里算。Decode 不停，新请求也能尽快开始，每轮耗时被 token 预算限制住。",
    rows: [
      { name: "请求 A（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "d", label: "D" }, { it: 2, kind: "d", label: "D" },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }, { it: 6, kind: "d", label: "D" }] },
      { name: "请求 B（生成中）", cells: [
        { it: 0, kind: "d", label: "D" }, { it: 1, kind: "d", label: "D" }, { it: 2, kind: "d", label: "D" },
        { it: 3, kind: "d", label: "D" }, { it: 4, kind: "d", label: "D" }, { it: 5, kind: "d", label: "D" }, { it: 6, kind: "d", label: "D" }] },
      { name: "请求 C（新到，长提示）", cells: [
        { it: 1, kind: "chunk", label: "P1" }, { it: 2, kind: "chunk", label: "P2" }, { it: 3, kind: "chunk", label: "P3" },
        { it: 4, kind: "chunk", label: "P4" }, { it: 5, kind: "d", label: "D" }, { it: 6, kind: "d", label: "D" }] },
    ],
  },
};

function renderTimeline(theme: Theme, p: Policy) {
  const c = theme.dataviz.categorical;
  const x0 = 190;
  const w = 72;
  const nIt = 7;
  const fillOf = (k: Cell["kind"]) => (k === "d" ? c[2] : k === "p" ? c[0] : k === "chunk" ? c[1] : k === "stall" ? c[3] : theme.text.tertiary);
  const rows = POLICIES[p].rows;
  return (
    <svg width="100%" viewBox="0 0 720 290" role="img" aria-label={"调度时间线：" + POLICIES[p].label}>
      {txt(theme, 16, 20, "横轴：调度迭代（每一列 = GPU 的一轮前向）", 12, "start", theme.text.primary)}
      {Array.from({ length: nIt }).map((_, i) => (
        <g key={"h" + i}>
          <line x1={x0 + i * w} y1="30" x2={x0 + i * w} y2="236" stroke={theme.border.subtle} strokeDasharray="3 3" />
          {txt(theme, x0 + i * w + w / 2, 44, "第 " + (i + 1) + " 轮", 10.5, "middle")}
        </g>
      ))}
      <line x1={x0 + nIt * w} y1="30" x2={x0 + nIt * w} y2="236" stroke={theme.border.subtle} strokeDasharray="3 3" />
      {rows.map((r, ri) => {
        const y = 56 + ri * 60;
        return (
          <g key={r.name}>
            {txt(theme, 16, y + 24, r.name, 11.5, "start", theme.text.primary)}
            {r.cells.map((cell) => {
              const x = x0 + cell.it * w + 3;
              let width = (cell.span ?? 1) * w - 6;
              // merge consecutive wait cells visually
              if (cell.kind === "wait" && cell.label === "") return null;
              if (cell.kind === "wait") width = 5 * w - 6;
              const op = cell.kind === "wait" ? 0.18 : 0.75;
              return (
                <g key={r.name + cell.it}>
                  <rect x={x} y={y} width={width} height="36" rx="5" fill={fillOf(cell.kind)} fillOpacity={op} stroke={cell.kind === "stall" ? c[3] : "none"} />
                  {txt(theme, x + width / 2, y + 23, cell.label, 11, "middle", theme.text.primary)}
                </g>
              );
            })}
          </g>
        );
      })}
      {/* legend */}
      {[
        { k: "d" as const, l: "Decode（每请求 1 token）" },
        { k: "p" as const, l: "整段 Prefill" },
        { k: "chunk" as const, l: "Prefill 分块" },
        { k: "stall" as const, l: "生成停顿" },
      ].map((g, i) => (
        <g key={g.l}>
          <rect x={16 + i * 176} y="252" width="14" height="14" rx="3" fill={fillOf(g.k)} fillOpacity={0.75} />
          {txt(theme, 36 + i * 176, 264, g.l, 10.5)}
        </g>
      ))}
      {txt(theme, 16, 284, "示意时间线：列宽相同只为对齐，不代表每轮真实耗时；Prefill 优先下整段 Prefill 那一轮可能长达数秒（论文图 1）。", 10, "start", theme.text.tertiary)}
    </svg>
  );
}

// ---------- ③ 数据流转：一轮混合批次 ----------
function renderFlow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const steps = [
    { n: "❶", t: "先放所有 Decode", s1: "每个正在生成的请求占 1 个 token，", s2: "计入本轮 token 数", k: 2 },
    { n: "❷", t: "再放未完成的 Prefill 块", s1: "上一轮没做完的提示词，", s2: "按剩余预算取下一块", k: 1 },
    { n: "❸", t: "最后接纳新请求", s1: "预算还有剩、KV 显存够，", s2: "就切一块新请求的 Prefill", k: 1 },
    { n: "❹", t: "一次前向混合计算", s1: "线性层：同一份权重被 Decode", s2: "token 和 Prefill 块共用", k: 0 },
    { n: "❺", t: "注意力各算各的", s1: "Prefill 块对本块 token 做因果注意力，", s2: "并读取之前各块的 KV", k: 0 },
    { n: "❻", t: "写回 KV、输出", s1: "本轮 token 的 KV 写入分页缓存；", s2: "Decode 吐出新 token", k: 3 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="无停顿组批的一轮数据流转">
      {steps.map((p, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 16 + col * 232;
        const y = 16 + row * 96;
        return (
          <g key={p.n}>
            <rect x={x} y={y} width="216" height="80" rx="8" fill={c[p.k]} fillOpacity={0.14} stroke={c[p.k]} />
            {txt(theme, x + 12, y + 28, p.n + " " + p.t, 12.5, "start", theme.text.primary)}
            {txt(theme, x + 12, y + 50, p.s1, 10)}
            {txt(theme, x + 12, y + 66, p.s2, 10)}
            {col < 2 ? <line x1={x + 216} y1={y + 40} x2={x + 232} y2={y + 40} stroke={theme.text.tertiary} strokeWidth="1.5" /> : null}
          </g>
        );
      })}
      <rect x="16" y="214" width="688" height="72" rx="8" fill="none" stroke={theme.border.default} />
      {txt(theme, 28, 236, "为什么能「顺带」算 Prefill？", 12.5, "start", theme.text.primary)}
      {txt(theme, 28, 256, "Decode 批次是访存密集的：论文图 4 显示，线性层里 1 个 Decode token 的耗时约等于 128 个 Prefill token。", 10.5)}
      {txt(theme, 28, 274, "所以在 Decode 批次里补进一块 Prefill，这一轮的耗时几乎不变，却多做了很多计算。", 10.5)}
    </svg>
  );
}

// ---------- ④ 量化：论文表 4 ----------
const LAT = [
  { l: "仅混合组批（不切块）", ttft: 3.78, tbt: 1.38, k: 3 },
  { l: "仅分块预填充", ttft: 5.38, tbt: 0.20, k: 1 },
  { l: "两者结合（Sarathi-Serve）", ttft: 3.90, tbt: 0.17, k: 2 },
];

function renderLatency(theme: Theme) {
  const c = theme.dataviz.categorical;
  const maxT = 6;
  const maxB = 1.6;
  const x1 = 250;
  const x2 = 520;
  return (
    <svg width="100%" viewBox="0 0 720 230" role="img" aria-label="Yi-34B 在 arxiv 摘要负载上的 P50 首 token 延迟与 P99 逐 token 延迟对比">
      {txt(theme, 16, 20, "Yi-34B（2×A100），arxiv 摘要负载，token 预算 1024（论文表 4，单位：秒）", 12.5, "start", theme.text.primary)}
      {txt(theme, x1, 44, "P50 首 token 延迟 TTFT", 11.5, "start", theme.text.primary)}
      {txt(theme, x2, 44, "P99 逐 token 延迟 TBT", 11.5, "start", theme.text.primary)}
      {LAT.map((b, i) => {
        const y = 56 + i * 52;
        const w1 = (b.ttft / maxT) * 200;
        const w2 = (b.tbt / maxB) * 140;
        return (
          <g key={b.l}>
            {txt(theme, 16, y + 24, b.l, 11.5, "start", theme.text.primary)}
            <rect x={x1} y={y + 8} width={w1} height="20" rx="4" fill={c[b.k]} fillOpacity={0.75} />
            {txt(theme, x1 + w1 + 6, y + 23, b.ttft.toFixed(2), 11, "start", theme.text.primary)}
            <rect x={x2} y={y + 8} width={w2} height="20" rx="4" fill={c[b.k]} fillOpacity={0.75} />
            {txt(theme, x2 + w2 + 6, y + 23, b.tbt.toFixed(2), 11, "start", theme.text.primary)}
          </g>
        );
      })}
      {txt(theme, 16, 222, "只切块会拉长首 token；只混合会让逐 token 延迟出现尖峰。两者结合，TBT 从 1.38 s 降到 0.17 s，TTFT 基本不变。", 10.5)}
    </svg>
  );
}

// ---------- ④b KV 重复读取（示意） ----------
function renderKV(theme: Theme, b: Budget) {
  const c = theme.dataviz.categorical;
  const N = b === "b512" ? 8 : 2;
  const reads = (N * (N - 1)) / 2; // extra KV reads relative to whole-prefill (= N(N+1)/2 total, minus N)
  const size = 420 / 8;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="分块后历史 KV 的重复读取次数示意">
      {txt(theme, 16, 20, "一个 " + (N * (b === "b512" ? 512 : 2048)) + " token 的提示词，切成 " + N + " 块：后面的块都要读前面块的 KV", 12.5, "start", theme.text.primary)}
      {Array.from({ length: N }).map((_, row) => (
        <g key={"r" + row}>
          {txt(theme, 16, 48 + row * 22, "第 " + (row + 1) + " 块", 10, "start")}
          {Array.from({ length: N }).map((_, col) => {
            const used = col <= row;
            const isSelf = col === row;
            return (
              <rect
                key={"c" + col}
                x={70 + col * size}
                y={36 + row * 22}
                width={size - 3}
                height={16}
                rx="3"
                fill={isSelf ? c[0] : used ? c[1] : theme.border.subtle}
                fillOpacity={isSelf ? 0.8 : used ? 0.55 : 0.5}
              />
            );
          })}
        </g>
      ))}
      <rect x="520" y="40" width="184" height="150" rx="8" fill={c[3]} fillOpacity={0.1} stroke={c[3]} />
      {txt(theme, 612, 66, "额外的历史 KV 读取", 12, "middle", theme.text.primary)}
      {txt(theme, 612, 104, String(reads) + " 块次", 26, "middle", theme.text.primary)}
      {txt(theme, 612, 130, "= N(N−1)/2", 11, "middle")}
      {txt(theme, 612, 160, b === "b512" ? "块小：重复读取多" : "块大：重复读取少", 11, "middle")}
      <rect x="70" y="216" width="14" height="12" rx="3" fill={c[0]} fillOpacity={0.8} />
      {txt(theme, 90, 226, "本块自己的 KV", 10.5)}
      <rect x="190" y="216" width="14" height="12" rx="3" fill={c[1]} fillOpacity={0.55} />
      {txt(theme, 210, 226, "读取之前块的 KV", 10.5)}
      {txt(theme, 330, 226, "行 = 当前计算的块，列 = 被读取的 KV 块", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [policy, setPolicy] = useState<Policy>("chunked");
  const [budget, setBudget] = useState<Budget>("b512");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-12-10"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 12 月 9 日上午至 12 月 10 日上午约 24 小时内五个领域的要闻，并用可切换的调度时间线讲解 Chunked Prefill（分块预填充）与无停顿组批。"
    >
      <Callout lead="今日主线" tone="info">
        谷歌把企业版 Gemini 智能体推向全球，Midjourney 发布 V9，OpenAI 首次公开单次查询的用电用水估算。科技方面，三星以 145 亿美元收购美国数据中心冷却公司，英伟达把黄仁勋年薪降到 1 美元。美联储全票加息 25 个基点，以色列议会今晚表决新政府。人文方面，嫦娥六号月壤发现月球液态水活动痕迹；游戏方面，官方授权的《双峰》游戏公布。「AI 每日一学」讲 Chunked Prefill（分块预填充）。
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
            { label: "AI 每日一学：Chunked Prefill", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "谷歌企业版 Gemini 智能体全球开放；Midjourney V9；OpenAI 公布单次查询能耗水耗；FLUX 3.1 Video", "企业智能体进入平台竞争；生成模型迭代加快；AI 资源消耗首次有厂商一手数据"],
              ["科技", "三星 145 亿美元收购数据中心冷却公司；英伟达把黄仁勋年薪降至 1 美元；博通 AI 半导体收入增 245%；HIAF 正式运行", "AI 基建从芯片延伸到散热；英伟达出口合规风险浮出；国产大科学装置投入开放"],
              ["政治", "美联储全票加息 25 个基点；美国众议院通过临时拨款；以色列议会今晚表决新政府；朝鲜发射弹道导弹", "美国利率进入再加息周期；政府停摆风险未解；以色列权力交接临近"],
              ["人文", "嫦娥六号月壤发现液态水活动痕迹；260 万年前大象屠宰遗址；秦陵博物院铜鼓展；哈尔·巴伍德去世", "月球水的研究推进；早期人类合作能力有了新证据"],
              ["游戏", "《双峰》官方游戏公布；Switch 2 夺得美国黑五周主机销量第一；索尼给出光盘订购截止日；《Salt and Sacrilege》公布", "经典影视 IP 游戏化；实体光盘退出进入倒计时；TGA 前夕独立游戏集中亮相"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="企业智能体、生成模型与 AI 能耗">
          <Rows
            rows={[
              { lead: "01", title: "谷歌宣布企业版 Gemini 智能体（Gemini agent for business）开始全球开放", detail: "皮查伊称该智能体可回答问题、处理知识工作、生成图像媒体并编写运行代码，正接入 Gmail、Docs、Sheets 等 Workspace 应用，并推出可定制的「minis」协作智能体。管理员还可选用 Anthropic 的 Claude Opus 5.5、Sonnet 5.5，OpenAI 模型下周起以预览形式接入。企业智能体平台开始比拼「能接多少模型、多少系统」。", meta: "Google 官方博客 · 2026-12-09" },
              { lead: "02", title: "Midjourney 发布 V9 图像模型并设为默认", detail: "官方文档称 V9 更贴合提示词，提示词长度最多可达 V8.2 的 4 倍，文字渲染更可靠；新增「Thinking」模式、4K 放大器，以及只沿一个方向重复的平铺参数。Midjourney 称这是今年发布的第 6 个模型。", meta: "Midjourney 文档 · 官方 X · 2026-12-09" },
              { lead: "03", title: "OpenAI 发布技术报告：估算 ChatGPT / Codex 单次查询的用电、用水和排放", detail: "基于 2026 年 7 月的真实请求和数据中心记录，典型（中位）查询用电 0.33 瓦时，平均 2.9 瓦时；数据中心现场用水中位 0.002 毫升。OpenAI 称这是业内首个同时报告数据中心用水和发电用水的研究，但样本只覆盖其四分之一多一点的推理容量。", meta: "OpenAI · 2026-12-09" },
              { lead: "04", title: "Black Forest Labs 发布 FLUX 3.1 Video：一次请求组合图片、视频片段和音频", detail: "主打参考图生成视频，强调角色和产品在镜头间保持一致。官方称在 Design Arena 两个参考图生视频榜单上排名第一，生成 5 秒 720p 视频约 28.1 秒，比同类模型平均快 2.4 倍以上（厂商口径）。", meta: "Black Forest Labs · 2026-12-09" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Bringing the Gemini agent to businesses everywhere", site: "Google", href: "https://blog.google/company-news/inside-google/message-ceo/gemini-agent-expansion/" },
              { title: "Version（Midjourney 文档：V9 说明）", site: "Midjourney Docs", href: "https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version" },
              { title: "How much water and electricity does AI use?", site: "OpenAI", href: "https://openai.com/index/how-much-water-and-electricity-does-ai-use/" },
              { title: "FLUX 3.1 Video: Ranked #1 for reference-to-video", site: "Black Forest Labs", href: "https://bfl.ai/blog/flux-3-1-video" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="AI 数据中心散热、英伟达合规风险、芯片财报与大科学装置">
          <Rows
            rows={[
              { lead: "01", title: "三星电子同意以约 145 亿美元收购美国数据中心冷却公司 Modexus", detail: "三星称这是其进军数据中心冷却的战略布局，将与欧洲的 FläktGroup 一起构成全球 AI 数据中心冷却业务，客户以北美大型云厂商和数据中心运营商为主。交易预计 2027 年年中完成，路透称这是韩国企业迄今最大的一笔收购。", meta: "三星新闻中心 · 路透 · 2026-12-09" },
              { lead: "02", title: "英伟达延迟提交的季报披露：黄仁勋年薪降至 1 美元，公司审查部分台湾交付是否违反出口规定", detail: "BBC 报道，黄仁勋恢复 CEO 职务后基本年薪从此前的 150 万美元降为 1 美元，2028 财年前不再发放奖励。文件首次披露，加州联邦检察官 2025 年 12 月发出大陪审团传票，调查涉及 Megaspeed；公司还在审查向一名台湾客户交付的受控产品，称若违规罚款「可能是重大的」。", meta: "BBC · 路透 · 2026-12-09" },
              { lead: "03", title: "博通 2026 财年第四季度营收 354 亿美元，同比增长 97%，AI 半导体收入 223 亿美元", detail: "CEO 陈福阳称第四季度 AI 半导体收入同比增长 245%，预计下一季度 AI 半导体收入 260 亿美元。AI 定制芯片和网络芯片需求仍在扩张。", meta: "Broadcom · 2026-12-09" },
              { lead: "04", title: "强流重离子加速器装置（HIAF）通过国家验收，正式开放运行", detail: "位于广东惠州，中科院称其为目前世界上脉冲流强最高的大型全离子加速器，核心目标包括探索原子核存在极限、揭示核天体物理过程。试运行期间已产生和鉴别稀有核素铪-153 等成果，今后面向全球科研用户开放机时申请。", meta: "中科院近代物理研究所 · 2026-12-09" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Samsung Electronics To Acquire Modexus Solutions", site: "Samsung Newsroom", href: "https://news.samsung.com/global/samsung-electronics-to-acquire-modexus-solutions-expanding-ai-data-center-cooling-solutions-for-future-growth" },
              { title: "Nvidia cuts Jensen Huang's salary to $1 and warns of potential fines", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cw62pd2vdv0go" },
              { title: "Broadcom Inc. Announces Fourth Quarter and Fiscal Year 2026 Financial Results", site: "Broadcom", href: "https://www.broadcom.com/company/news/financial-releases/64871" },
              { title: "强流重离子加速器装置通过国家验收 正式开放运行", site: "中科院近代物理研究所", href: "https://www.impcas.ac.cn/ttxw2017/202612/t20261209_8323194.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="美联储加息、美国拨款僵局、以色列组阁与朝鲜导弹">
          <Rows
            rows={[
              { lead: "01", title: "美联储全票加息 25 个基点，利率目标区间升至 4.00%–4.25%", detail: "北京时间 12 月 10 日凌晨公布，12 比 0 通过，是今年第二次加息。声明删去「积累更多信息」的表述；点阵图显示 18 位提交预测的官员中 17 位预计明年还会加息，2027 年末利率预测中值为 4.6%。特朗普随后批评美联储「扼杀美国经济」。", meta: "澎湃新闻 · 新华社 · 2026-12-10" },
              { lead: "02", title: "美国众议院以 344 比 74 通过临时拨款法案，参议院推进另一方案", detail: "法案为大部分政府支出提供资金至明年 3 月 19 日，联邦政府资金将在本周五午夜耗尽。参议院因民主党要求限制对伊朗的军事行动而陷入僵局，两院路径不同，周末短暂停摆风险上升。", meta: "新华社 · 路透 · 2026-12-09/10" },
              { lead: "03", title: "艾森科特与极端正统派政党签署联合执政协议，以色列议会今晚表决新政府", detail: "正直党与圣经犹太教联盟签约，打破内塔尼亚胡与该党长期联盟；同一天议会以 65 比 44 废除 2025 年改变法官遴选委员会组成的法律。信任投票定于北京时间 12 月 10 日 23 时 30 分，只需简单多数。", meta: "央视新闻（澎湃转载） · 以色列议会 · 2026-12-09/10" },
              { lead: "04", title: "朝鲜向半岛东部海域发射数枚短程弹道导弹，飞行距离超过 800 公里", detail: "韩国联合参谋本部称导弹于当天下午 4 时 30 分左右从平壤一带发射，是朝鲜自 10 月 31 日以来首次发射弹道导弹，也是今年第 19 次。日本防卫省称至少 2 枚，均落在日本专属经济区外。", meta: "韩联社 · 路透 · 2026-12-09" },
            ]}
          />
          <LinkCards
            links={[
              { title: "美联储如期加息25个基点，点阵图预计明年或再加息两次", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34661854" },
              { title: "美国众议院通过政府临时拨款法案", site: "新华网", href: "https://www.xinhuanet.com/20261210/e258cb1088664fae83904532341dceb1/c.html" },
              { title: "内塔尼亚胡传统联盟被打破，以色列议会今日表决新政府", site: "澎湃新闻（央视新闻）", href: "https://www.thepaper.cn/newsDetail_forward_34665056" },
              { title: "Approved in final readings: Repeal of changes in composition of Judges Selection Committee", site: "Knesset", href: "https://main.knesset.gov.il/EN/News/PressReleases/pages/press091226g.aspx" },
              { title: "详讯：朝鲜发射数枚短程弹道导弹 飞行距离超800公里", site: "韩联社", href: "https://cn.yna.co.kr/view/ACK20261209004300881" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="月球科学、早期人类考古、文物展览与电影游戏跨界人物">
          <Rows
            rows={[
              { lead: "01", title: "嫦娥六号月壤中发现纳米级磁铁矿细脉，首次为月球曾有液态水活动提供岩石学证据", detail: "南京大学与国家纳米科学中心团队在一粒约 80×55 微米的矿物碎屑裂隙中，发现沿壁生长、宽不足 200 纳米的磁铁矿细脉。研究者排除了污染、撞击等可能，认为最合理的解释是液态水与含铁物质反应留下的印记。成果发表于《地球化学与宇宙化学学报》。", meta: "新华社（澎湃转载） · 2026-12-09" },
              { lead: "02", title: "埃塞俄比亚发现已知最早的大象屠宰现场，距今约 260 万年", detail: "《自然》刊发的研究显示，一头约 10 吨重的大象遗骸上既有石器切割痕迹，也有食肉动物齿痕。遗址出土 500 多件打制石器，超过 23 公斤的石料是从别处搬运而来，研究者认为早期人类已能组织起来处理最大的动物。", meta: "卫报 · 路透 · 2026-12-09" },
              { lead: "03", title: "「鼓韵华章 山海和鸣——从滇地岭南到中华大地」展览在秦始皇帝陵博物院开展", detail: "展览以铜鼓为核心，汇集国博、云南省博物馆、广西博物馆等 100 余件（组）藏品，分五部分呈现西南地区各民族交往交流交融的历史，展至 2027 年 3 月 8 日。", meta: "新华社（光明网） · 2026-12-09" },
              { lead: "04", title: "编剧、LucasArts 游戏主创哈尔·巴伍德去世，享年 86 岁", detail: "家人宣布他于 12 月 7 日去世。他与马修·罗宾斯合写了斯皮尔伯格的《横冲直撞大逃亡》，后进入 Lucasfilm Games，主导《夺宝奇兵：亚特兰蒂斯的命运》等作品，也是多本科幻、悬疑小说的作者。", meta: "Deadline · PC Gamer · 2026-12-09" },
            ]}
          />
          <LinkCards
            links={[
              { title: "嫦娥六号月壤样本研究发现月球液态水活动痕迹", site: "澎湃新闻（新华社）", href: "https://www.thepaper.cn/newsDetail_forward_34660595" },
              { title: "Oldest known case of elephant butchery 2.6m years ago discovered in Ethiopia", site: "The Guardian", href: "https://www.theguardian.com/science/2026/dec/09/oldest-known-case-elephant-butchery-26m-years-ago-ethiopia-afar" },
              { title: "秦陵新展勾勒我国西南各民族交融共生图景", site: "光明网（新华社）", href: "https://culture.gmw.cn/2026-12/09/content_39145121.htm" },
              { title: "Hal Barwood Dies: 'The Sugarland Express' Writer, Lucasfilm Games Creator Was 86", site: "Deadline", href: "https://deadline.com/2026/12/hal-barwood-dead-1237245460/" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="影视 IP 游戏化、主机销量、实体光盘与独立游戏新作">
          <Rows
            rows={[
              { lead: "01", title: "官方授权的《双峰：游戏》（Twin Peaks: The Game）在 Day of the Devs 公布", detail: "由英国独立工作室 Observer Interactive 开发、PM Studios 发行，与大卫·林奇遗产管理机构和派拉蒙合作。玩家扮演困在黑屋、失去记忆的库珀探员，重新调查劳拉·帕尔默之死；VGC 称故事位于剧集第二季与第三季之间。暂无发售日。", meta: "VGC · Gematsu · 卫报 · 2026-12-09" },
              { lead: "02", title: "Switch 2 占美国黑五周主机销量的 45%，超过 PS5 的 21%", detail: "Circana 研究总监 Mat Piscatella 公布截至 11 月 28 日一周的数据，NEX Playground 以 13% 排第三。去年同期 PS5 以 47% 领先 Switch 2 的 24%，今年格局反转；Piscatella 称今年供货限制的影响比去年大得多。", meta: "Kotaku · GameSpot · 2026-12-09" },
              { lead: "03", title: "索尼告知发行商：新 PlayStation 游戏光盘的最后订购日期为 2027 年 12 月 1 日", detail: "索尼 7 月已宣布 2028 年 1 月起不再为新游戏生产光盘。邮件说明，按时订购的光盘可以在 2028 年之后再发售，已有游戏仍可追加订购，但全新游戏届时将无法再出光盘版。", meta: "VGC · Game File · 2026-12-09" },
              { lead: "04", title: "Ska Studios 公布《Salt and Sanctuary》系列第三作《Salt and Sacrilege》", detail: "PlayStation Blog 上的开发者文章称，新作回到初代受喜爱的方向：无缝衔接的互联开放世界、首次加入地图、偏重弹反的 2D 类魂战斗，并支持全程在线合作。计划 2027 年登陆 PS5。The Game Awards 将于美国时间 12 月 10 日晚（新加坡时间 12 月 11 日早上）揭晓年度游戏。", meta: "PlayStation Blog · Gematsu · 2026-12-09" },
            ]}
          />
          <LinkCards
            links={[
              { title: "An official Twin Peaks video game is in development for PC and consoles", site: "VGC", href: "https://www.videogameschronicle.com/news/an-official-twin-peaks-video-game-is-in-development-for-pc-and-consoles/" },
              { title: "Switch 2 Takes The Black Friday Crown From PS5", site: "Kotaku", href: "https://kotaku.com/switch-2-takes-the-black-friday-crown-from-ps5-2001006745" },
              { title: "Sony gives game publishers their final deadline date for ordering new PlayStation game discs", site: "VGC", href: "https://www.videogameschronicle.com/news/sony-gives-game-publishers-their-final-deadline-date-for-ordering-new-playstation-game-discs/" },
              { title: "Salt and Sacrilege announced, coming to PS5 next year", site: "PlayStation Blog", href: "https://blog.playstation.com/2026/12/09/salt-and-sacrilege-announced-coming-to-ps5-next-year/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：Chunked Prefill（分块预填充）与无停顿组批" id="learn" caption="AI Infra · 推理服务链路 · 调度器环节 · 以 Sarathi-Serve（OSDI 2024）为主线">
          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>前几期讲过 Continuous Batching 怎样按迭代重新组批、PagedAttention 怎样分页管理 KV、PD 分离怎样把 Prefill 和 Decode 放到不同机器。今天回到调度器内部的一个细节：在同一台机器上，新请求的长 Prefill 和正在生成的 Decode 怎么共用 GPU。瓶颈是两者的计算特性相反——Prefill 计算密集、Decode 访存密集——而「谁先算」决定了吞吐和逐 token 延迟之间的取舍。</Text>
          </Section>

          <Section heading="② 底层机制：三种调度策略对比" caption="切换策略，看新请求 C 的长 Prefill 如何影响正在生成的 A、B">
            <Segmented
              value={policy}
              onChange={setPolicy}
              options={[
                { value: "prefill", label: "Prefill 优先" },
                { value: "decode", label: "Decode 优先" },
                { value: "chunked", label: "分块预填充" },
              ]}
            />
            {renderTimeline(theme, policy)}
            <Callout lead={POLICIES[policy].label}>{POLICIES[policy].note}</Callout>
            <Steps
              steps={[
                { title: "洞察一：Decode 批次有大量闲置算力", detail: "Decode 每轮只算少量 token，线性层的耗时主要由从 HBM 读权重决定。论文发现，1 个 Decode token 的线性层耗时约等于 128 个 Prefill token，所以可以「顺带」塞进 Prefill token。" },
                { title: "洞察二：中等长度的 Prefill 就能吃满 GPU", detail: "论文图 4 中，Prefill 吞吐在序列长度约 512 token 时开始饱和。因此把几千 token 的长提示切成几百 token 的块，每块仍能充分利用算力。" },
                { title: "做法：给每轮设一个 token 预算", detail: "每轮批次的 token 总数不超过预算 τ。先放所有 Decode，再放未完成的 Prefill 块，最后才接纳新请求。每轮的计算量被限制住，逐 token 延迟就不再随提示词长度暴涨。" },
                { title: "代价：切得越碎，历史 KV 读得越多", detail: "每个 Prefill 块做注意力时都要读取之前各块的 KV。块越小，重复读取越多，还可能因 GPU 矩阵分块（tile）不对齐而降低利用率。" },
              ]}
            />
          </Section>

          <Section heading="③ 数据与张量流转：一轮混合批次里发生了什么">
            {renderFlow(theme)}
            <Table
              columns={["环节", "张量 / 数据", "关键点"]}
              rows={[
                ["组批", "Decode token 列表 + 一个 Prefill 块的 token", "总数 ≤ token 预算 τ；Decode 优先占位"],
                ["线性层（QKV、FFN）", "权重 [d, d] 从 HBM 读一次，被批内所有 token 共用", "Prefill 块摊薄了 Decode 读权重的成本"],
                ["Prefill 块注意力", "本块 Q 对本块及之前各块的 K、V 做因果注意力", "需要读取之前块已写入分页 KV 缓存的内容"],
                ["Decode 注意力", "每个请求 1 个 Q 对自身全部历史 KV", "与 Prefill 块在同一 kernel 批次中处理"],
                ["写回", "本轮所有 token 的 K、V 写入分页 KV 缓存", "沿用 PagedAttention 的分页管理"],
              ]}
            />
          </Section>

          <Section heading="④ 量化直觉（论文实测 + 示意）">
            {renderLatency(theme)}
            <Section heading="块大小与历史 KV 重复读取" caption="切换 token 预算，看把同一个提示词切成多少块">
              <Segmented
                value={budget}
                onChange={setBudget}
                options={[
                  { value: "b512", label: "预算 512（8 块）" },
                  { value: "b2048", label: "预算 2048（2 块）" },
                ]}
              />
              {renderKV(theme, budget)}
            </Section>
            <Callout lead="怎么读">
              示意：假设 4096 token 的提示词，预算 512 时切成 8 块，额外的历史 KV 读取为 8×7/2 = 28 块次；预算 2048 时只有 1 块次。论文实测（Yi-34B，TP-2）：块长 512 时分块带来的 Prefill 额外开销最多约 25%，块长 2048 时几乎可以忽略。论文还提到，某些情况下块长 257 比 256 的 Prefill 时间多 32%，因为矩阵分块没有对齐。整体收益：在尾延迟约束下，Mistral-7B 单卡 A100 服务容量最高提升 2.6 倍，Yi-34B 最高 3.7 倍，配合流水线并行的 Falcon-180B 最高 5.6 倍（均对比 vLLM）。
            </Callout>
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <Table
              columns={["代价 / 边界", "具体是什么", "什么时候划算"]}
              rows={[
                ["token 预算要调", "预算小：TBT 稳但 Prefill 被切碎、首 token 变慢；预算大：吞吐高但 TBT 尖峰回来", "按业务 SLO 做一次离线 profiling；vLLM 建议追求吞吐时把预算设到 8192 以上"],
                ["重复读历史 KV", "第 i 块要读前 i−1 块的 KV，块越多读得越多", "Prefill 注意力仍是计算密集时影响小；超长上下文要留意"],
                ["首 token 延迟", "分块让一个提示词跨多轮完成，TTFT 可能上升", "对话类对 TBT 敏感的场景更划算；摘要类长输入要折中"],
                ["与 PD 分离的关系", "PD 分离用不同机器隔离两阶段，Chunked Prefill 在同一实例内用预算隔离", "单实例或不便拆分集群时用 Chunked Prefill；两者也可结合"],
                ["流水线并行", "各轮计算量更均匀，流水线气泡减少", "多卡流水线部署长模型"],
              ]}
            />
            <Text>关联：Continuous Batching 解决「每轮能不能换人」，PagedAttention 解决「KV 怎么摆」，PD 分离解决「两阶段放哪台机器」。今天解决的是「同一轮里，长 Prefill 和 Decode 怎么一起算而不互相拖累」。vLLM V1 已默认尽可能开启 Chunked Prefill，并优先调度 Decode。</Text>
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "Taming Throughput-Latency Tradeoff in LLM Inference with Sarathi-Serve（论文）", site: "arXiv", href: "https://arxiv.org/abs/2403.02310" },
                { title: "Sarathi-Serve | OSDI 2024", site: "USENIX", href: "https://www.usenix.org/conference/osdi24/presentation/agrawal" },
                { title: "vLLM 文档：Optimization and Tuning — Chunked Prefill", site: "vLLM Docs", href: "https://docs.vllm.ai/en/latest/configuration/optimization.html" },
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
              { value: "sched", label: "调度与批处理" },
              { value: "perf", label: "性能与硬件" },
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
  { cat: "sched", term: "Prefill（预填充）", meaning: "处理用户输入的整段提示词，并生成第一个输出 token 的阶段。", why: "一次并行算很多 token，计算密集；长提示会让这一轮变得很长。" },
  { cat: "sched", term: "Decode（解码）", meaning: "之后逐个生成输出 token 的阶段，每轮每个请求只算 1 个 token。", why: "访存密集，有闲置算力可以「顺带」做 Prefill。" },
  { cat: "sched", term: "迭代级批处理（Continuous Batching）", meaning: "每一轮都重新决定哪些请求进入这一批，而不是等整批结束。", why: "Chunked Prefill 建立在它之上，只是额外限制每轮的 token 数。" },
  { cat: "sched", term: "Chunked Prefill（分块预填充）", meaning: "把一个长提示词切成若干小块，分多轮计算。", why: "限制每轮计算量，避免长 Prefill 卡住 Decode。" },
  { cat: "sched", term: "无停顿组批（Stall-free batching）", meaning: "Sarathi-Serve 的调度规则：先放 Decode，再放 Prefill 块，最后接纳新请求。", why: "让 Decode 不因新请求的 Prefill 而停顿。" },
  { cat: "sched", term: "Token 预算（token budget）", meaning: "一轮批次里允许处理的 token 总数上限。", why: "决定每轮耗时的上限，是 TBT 与吞吐之间的调节旋钮。" },
  { cat: "sched", term: "生成停顿（generation stall）", meaning: "正在生成的请求因为别的请求在做 Prefill 而被迫等待。", why: "Prefill 优先策略的主要问题，表现为输出卡顿。" },
  { cat: "perf", term: "TTFT（首 token 延迟）", meaning: "从发出请求到看到第一个输出 token 的时间。", why: "分块会让长提示跨多轮完成，TTFT 可能上升。" },
  { cat: "perf", term: "TBT（逐 token 延迟）", meaning: "生成过程中相邻两个输出 token 之间的间隔。", why: "衡量输出是否流畅；Sarathi-Serve 主要降低它的尾部尖峰。" },
  { cat: "perf", term: "计算密集 / 访存密集", meaning: "耗时主要花在计算上，还是花在从显存搬数据上。", why: "Prefill 偏计算密集、Decode 偏访存密集，混合组批正是利用这一点。" },
  { cat: "perf", term: "算术强度（arithmetic intensity）", meaning: "每从内存读 1 字节数据能做多少次计算。", why: "Decode 算术强度低，说明还有算力可以填。" },
  { cat: "perf", term: "Tile 量化效应", meaning: "GPU 把矩阵切成固定大小的块来算，尺寸不能整除时会有浪费。", why: "论文提到块长 257 比 256 的 Prefill 时间多 32%。" },
  { cat: "perf", term: "PD 分离", meaning: "把 Prefill 和 Decode 放到不同的机器上。", why: "与 Chunked Prefill 是两种隔离两阶段的思路：一个靠机器，一个靠每轮预算。" },
  { cat: "news", term: "点阵图（dot plot）", meaning: "美联储官员各自对未来利率的预测点组成的图。", why: "本次 17 位官员预计明年还会加息。" },
  { cat: "news", term: "基点（bp）", meaning: "0.01 个百分点。", why: "美联储加息 25 个基点，即 0.25 个百分点。" },
  { cat: "news", term: "临时拨款法案（continuing resolution）", meaning: "在正式预算通过前，让政府按现有水平继续花钱的短期法案。", why: "美国众议院通过，以避免 12 日起的部分政府停摆。" },
  { cat: "news", term: "信任投票", meaning: "议会对新政府是否支持的表决。", why: "以色列议会今晚表决艾森科特的新政府，只需简单多数。" },
  { cat: "news", term: "大陪审团传票", meaning: "美国大陪审团调查时要求提供资料的法律文书。", why: "英伟达披露 2025 年 12 月收到涉及 Megaspeed 的传票。" },
  { cat: "news", term: "脉冲流强", meaning: "加速器在一个脉冲里能加速的粒子数量（强度）。", why: "HIAF 被称为世界上脉冲流强最高的大型全离子加速器。" },
  { cat: "news", term: "岩石学证据", meaning: "从岩石、矿物的成分和结构中找到的证据。", why: "嫦娥六号月壤中的磁铁矿细脉首次为月球液态水活动提供此类证据。" },
  { cat: "news", term: "Day of the Devs", meaning: "专注展示独立游戏的发布会，常在 The Game Awards 前举办。", why: "《双峰：游戏》在本次展示会上首次公开。" },
];
