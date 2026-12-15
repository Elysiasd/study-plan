import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Bars, ProsCons,
  useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Step = 0 | 1 | 2 | 3;
type Mode = "recompute" | "swap";
type GlossCat = "all" | "preempt" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学示意配置（全部为示意数字，非实测）----
const POOL = 24; // GPU KV 块池共 24 块（示意）
const BLOCK = 16; // 每块 16 个 token（示意）
type Req = { id: string; name: string; blocks: number[]; arrived: number };
const BASE: Req[] = [
  { id: "A", name: "A（最早到达）", blocks: [0, 1, 5, 9, 13, 17], arrived: 1 },
  { id: "B", name: "B", blocks: [2, 3, 6, 10, 14, 18], arrived: 2 },
  { id: "C", name: "C", blocks: [4, 7, 11, 15, 19, 22], arrived: 3 },
  { id: "D", name: "D（最晚到达）", blocks: [8, 12, 16, 20, 23], arrived: 4 },
];
// 每一步各请求占用的块；步骤 2、3 中 D 被抢占，其块被释放（重算）或换出后释放
const STEP_INFO: { title: string; desc: string }[] = [
  { title: "① 解码推进", desc: "4 个请求都在运行，每生成若干 token 就需要新块。块池只剩 1 个空闲块。" },
  { title: "② 块池耗尽", desc: "B 写满当前块，需要新块，但空闲块为 0，这一步无法继续分配。" },
  { title: "③ 抢占最晚到达者", desc: "FCFS 策略下抢占运行队列末尾的 D（最晚到达），释放 D 的块给 B 使用。" },
  { title: "④ 恢复 D", desc: "等有足够空闲块后，D 从等待队列回到运行队列，重建或换回它的 KV Cache，再继续解码。" },
];

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function arrow(theme: Theme, x1: number, y: number, x2: number, y2: number, dashed = false) {
  const horiz = y === y2;
  const head = horiz
    ? "M" + (x2 - 6) + " " + (y2 - 5) + " l6 5 l-6 5"
    : "M" + (x2 - 5) + " " + (y2 - 6) + " l5 6 l5 -6";
  return (
    <g>
      <line x1={x1} y1={y} x2={horiz ? x2 - 5 : x2} y2={horiz ? y2 : y2 - 5} stroke={theme.text.tertiary} strokeWidth={1.2} strokeDasharray={dashed ? "4 3" : undefined} />
      <path d={head} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
    </g>
  );
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "请求队列", s: "等待 / 运行 / 被抢占", k: 1 },
    { t: "调度器", s: "每步决定谁算、分多少 token", k: 0 },
    { t: "KV 块池", s: "PagedAttention 分页管理显存", k: 2 },
    { t: "模型前向", s: "Prefill / Decode", k: 1 },
    { t: "输出 token", s: "流式返回用户", k: 1 },
  ];
  const w = 124, gap = 20, x0 = 14;
  return (
    <svg width="100%" viewBox="0 0 720 290" role="img" aria-label="推理服务链路：调度器从 KV 块池分配显存；块池耗尽时调度器抢占请求，抢占是调度器与 KV 块池之间的反馈环节">
      {txt(theme, 16, 22, "推理服务链路：调度器每一步都要向 KV 块池申请新块", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = x0 + i * (w + gap);
        return (
          <g key={b.t}>
            <rect x={x} y={48} width={w} height={70} rx={10} fill={c[b.k]} fillOpacity={0.14} stroke={c[b.k]} strokeWidth={1.2} />
            {txt(theme, x + w / 2, 76, b.t, 13, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 98, b.s, 10.5, "middle")}
            {i < boxes.length - 1 ? arrow(theme, x + w + 2, 83, x + w + gap - 2, 83) : null}
          </g>
        );
      })}
      {/* 抢占反馈：块池 -> 调度器 */}
      <rect x={158} y={150} width={270} height={56} rx={10} fill={c[0]} fillOpacity={0.26} stroke={c[0]} strokeWidth={1.8} />
      {txt(theme, 293, 174, "抢占（Preemption）", 13.5, "middle", theme.text.primary)}
      {txt(theme, 293, 194, "块不够时挑一个请求让出显存", 11, "middle")}
      <line x1={x0 + 2 * (w + gap) + w / 2} y1={118} x2={x0 + 2 * (w + gap) + w / 2} y2={178} stroke={c[0]} strokeWidth={1.4} />
      <line x1={x0 + 2 * (w + gap) + w / 2} y1={178} x2={430} y2={178} stroke={c[0]} strokeWidth={1.4} />
      {arrow(theme, 293, 150, 293, 122)}
      {txt(theme, x0 + 2 * (w + gap) + w / 2 + 8, 140, "分配失败", 11, "start", theme.text.primary)}
      {txt(theme, 300, 136, "释放 / 换出被抢占请求的块", 11, "start", theme.text.primary)}
      <rect x={40} y={222} width={640} height={56} rx={10} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
      {txt(theme, 360, 244, "核心瓶颈：KV Cache 显存", 13, "middle", theme.text.primary)}
      {txt(theme, 360, 266, "解码时每个请求的 KV 随长度增长；并发一高，块池就会被占满，必须有人让路", 11.8, "middle")}
    </svg>
  );
}

// ---------- ② 块池逐步演示 ----------
function ownerAt(step: Step): (string | null)[] {
  const owner: (string | null)[] = Array(POOL).fill(null);
  BASE.forEach((r) => r.blocks.forEach((b) => { owner[b] = r.id; }));
  if (step === 0) return owner;
  // 步骤 1：最后一个空闲块被 A 占用
  const free = owner.indexOf(null);
  if (step >= 1 && free >= 0) owner[free] = "A";
  if (step >= 2) {
    // D 被抢占，块释放；其中一个给 B
    let given = false;
    owner.forEach((o, i) => {
      if (o === "D") {
        if (!given) { owner[i] = "B"; given = true; } else owner[i] = null;
      }
    });
  }
  return owner;
}

function renderPool(theme: Theme, step: Step, mode: Mode) {
  const c = theme.dataviz.categorical;
  const colors: Record<string, string> = { A: c[0], B: c[1], C: c[2], D: theme.dataviz.other ?? c[0] };
  const owner = ownerAt(step);
  const cols = 8, cw = 78, ch = 44, x0 = 44, y0 = 64;
  const dBlocks = BASE[3].blocks.length;
  const dTokens = dBlocks * BLOCK;
  const cells = owner.map((o, i) => {
    const x = x0 + (i % cols) * cw, y = y0 + Math.floor(i / cols) * (ch + 8);
    const fill = o ? colors[o] : "none";
    return (
      <g key={i}>
        <rect x={x} y={y} width={cw - 8} height={ch} rx={6} fill={fill} fillOpacity={o ? 0.3 : 0} stroke={o ? fill : theme.border.strong} strokeWidth={1.2} strokeDasharray={o ? undefined : "4 3"} />
        {txt(theme, x + (cw - 8) / 2, y + 27, o ? o : "空闲", 13, "middle", o ? theme.text.primary : theme.text.tertiary)}
      </g>
    );
  });
  const legend = ["A", "B", "C", "D"].map((id, i) => (
    <g key={id}>
      <rect x={44 + i * 120} y={236} width={14} height={14} rx={3} fill={colors[id]} fillOpacity={0.4} stroke={colors[id]} />
      {txt(theme, 64 + i * 120, 248, "请求 " + id, 12)}
    </g>
  ));
  let note = STEP_INFO[step].desc;
  if (step === 2 && mode === "swap") note = "FCFS 策略下抢占运行队列末尾的 D；换出模式先把 D 的块复制到 CPU 内存，再释放 GPU 块给 B。";
  if (step === 3 && mode === "recompute") note = "重算模式：D 的 KV 已被丢弃，恢复时把「提示词 + 已生成 token」当作一次 Prefill 重新算一遍 KV，再继续解码。";
  if (step === 3 && mode === "swap") note = "换出模式：恢复时把 D 的块从 CPU 内存复制回 GPU 块池，不需要重新计算。";
  return (
    <svg width="100%" viewBox="0 0 720 360" role="img" aria-label={"GPU KV 块池示意，" + STEP_INFO[step].title}>
      {txt(theme, 16, 22, "示意：GPU KV 块池共 " + POOL + " 块，每块 " + BLOCK + " 个 token（示意数字）", 13.5, "start", theme.text.primary)}
      {txt(theme, 16, 44, STEP_INFO[step].title + "　" + note, 12)}
      {cells}
      {legend}
      <rect x={44} y={266} width={632} height={80} rx={9} fill="none" stroke={theme.border.default} />
      {txt(theme, 60, 290, "空闲块：" + owner.filter((o) => !o).length + " / " + POOL, 13, "start", theme.text.primary)}
      {txt(theme, 60, 312, step >= 2 ? "D 的状态：被抢占，已放回等待队列" + (mode === "swap" ? "；D 的 " + dBlocks + " 块（约 " + dTokens + " 个 token 的 KV）暂存在 CPU 内存" : "；D 的 KV 已丢弃，之后需重算约 " + dTokens + " 个 token") : "D 的状态：运行中，占用 " + dBlocks + " 块", 12)}
      {txt(theme, 60, 334, "victim 选择：FCFS 取运行队列末尾（最晚到达）；优先级策略取优先级最低、到达最晚者（vLLM V1 调度器实现）。", 11.5)}
    </svg>
  );
}

// ---------- ③ 时间线：重算 vs 换出 ----------
function renderTimeline(theme: Theme, mode: Mode) {
  const c = theme.dataviz.categorical;
  const x0 = 120, unit = 13;
  const rows: { name: string; segs: { s: number; e: number; label: string; k: number; faded?: boolean }[] }[] = [
    { name: "正常解码", segs: [{ s: 0, e: 20, label: "D 逐 token 解码", k: 1 }, { s: 20, e: 21, label: "", k: 0 }] },
    { name: "重算模式", segs: [
      { s: 0, e: 20, label: "D 解码", k: 1 },
      { s: 20, e: 24, label: "抢占：丢弃 KV（几乎零成本）", k: 0 },
      { s: 24, e: 30, label: "等待空闲块", k: 2 },
      { s: 30, e: 40, label: "重算 Prefill", k: 0 },
      { s: 40, e: 46, label: "继续解码", k: 1 },
    ] },
    { name: "换出模式", segs: [
      { s: 0, e: 20, label: "D 解码", k: 1 },
      { s: 20, e: 27, label: "抢占：GPU→CPU 换出", k: 0 },
      { s: 27, e: 33, label: "等待", k: 2 },
      { s: 33, e: 39, label: "CPU→GPU 换回", k: 0 },
      { s: 39, e: 46, label: "继续解码", k: 1 },
    ] },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="被抢占请求 D 的时间线：重算模式与换出模式的对比（示意）">
      {txt(theme, 16, 22, "被抢占请求 D 的时间线（横轴为示意时间，非实测）", 13.5, "start", theme.text.primary)}
      {rows.map((r, i) => {
        const y = 48 + i * 58;
        const active = (i === 1 && mode === "recompute") || (i === 2 && mode === "swap") || i === 0;
        return (
          <g key={r.name} opacity={active ? 1 : 0.4}>
            {txt(theme, 16, y + 24, r.name, 12.5, "start", theme.text.primary)}
            {r.segs.map((s, j) => (
              <g key={j}>
                <rect x={x0 + s.s * unit} y={y} width={Math.max(2, (s.e - s.s) * unit - 2)} height={36} rx={5} fill={c[s.k]} fillOpacity={s.k === 0 ? 0.45 : 0.22} stroke={c[s.k]} strokeWidth={1} />
                {s.label && (s.e - s.s) * unit > 70 ? txt(theme, x0 + ((s.s + s.e) / 2) * unit, y + 22, s.label, 11, "middle", theme.text.primary) : null}
              </g>
            ))}
          </g>
        );
      })}
      <line x1={x0 + 20 * unit} y1={40} x2={x0 + 20 * unit} y2={214} stroke={theme.text.tertiary} strokeDasharray="3 3" />
      {txt(theme, x0 + 20 * unit, 232, "块池耗尽，触发抢占", 11.5, "middle", theme.text.primary)}
      {txt(theme, 16, 232, mode === "recompute" ? "当前：重算模式" : "当前：换出模式", 12, "start", theme.text.primary)}
    </svg>
  );
}

// ---------- ④ 量化直觉 ----------
const TOKENS = [1024, 4096, 16384];
const KV_PER_TOK_MB = 0.25; // 示意：每 token KV 0.25 MB
const PCIE_GBS = 25; // 示意：GPU↔CPU 有效带宽 25 GB/s
const PREFILL_TPS = 20000; // 示意：重算 Prefill 速度 2 万 token/s

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [step, setStep] = useState<Step>(0);
  const [mode, setMode] = useState<Mode>("recompute");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;

  const cost = TOKENS.map((n) => {
    const gb = (n * KV_PER_TOK_MB) / 1024;
    const swap = (2 * gb * 1000) / PCIE_GBS; // 换出 + 换回
    const recompute = (n / PREFILL_TPS) * 1000;
    return { n, gb, swap, recompute };
  });

  const glossary: GlossRow[] = [
    { cat: "preempt", term: "抢占（Preemption）", meaning: "资源不够时，先暂停一个正在运行的任务，把它占用的资源让给别的任务。", why: "KV 块池耗尽时，调度器用它腾出显存，保证其他请求继续推进。" },
    { cat: "preempt", term: "重算（Recomputation）", meaning: "丢弃被抢占请求的 KV Cache，恢复时把它已有的 token 重新跑一遍 Prefill 算出 KV。", why: "抢占本身几乎零成本，代价推迟到恢复时以计算形式付出；vLLM V1 调度器采用这种方式。" },
    { cat: "preempt", term: "换出 / 换入（Swap out / in）", meaning: "把被抢占请求的 KV 块复制到 CPU 内存，恢复时再复制回 GPU。", why: "避免重算，但要付出两次 GPU↔CPU 传输；块很小时大量小传输会拉低有效带宽。" },
    { cat: "preempt", term: "KV Cache", meaning: "保存每个 token 在各层注意力中的 Key 和 Value，避免解码时重复计算。", why: "随上下文长度和并发数增长，是推理显存的主要占用者，也是抢占的对象。" },
    { cat: "preempt", term: "KV 块（Block / Page）", meaning: "PagedAttention 把 KV Cache 切成固定大小的块（如每块 16 个 token），按需分配。", why: "抢占时按块释放或搬运；块大小影响换出时的传输效率。" },
    { cat: "preempt", term: "块表（Block Table）", meaning: "记录一个请求的逻辑块对应哪些物理块。", why: "物理块可以不连续；抢占后请求的块表被清空，恢复时重新建立。" },
    { cat: "preempt", term: "FCFS 调度", meaning: "先到先服务：按到达顺序处理请求。", why: "vLLM 用它保证公平；需要抢占时优先抢占最晚到达的请求。" },
    { cat: "preempt", term: "优先级调度", meaning: "按请求携带的优先级决定先后。", why: "vLLM V1 在该策略下抢占优先级最低（同优先级时最晚到达）的请求。" },
    { cat: "preempt", term: "Watermark（水位线）", meaning: "准入新请求或恢复被抢占请求时，要求块池保留一定比例的空闲块。", why: "留出余量，避免刚恢复又立刻被抢占的反复抖动；vLLM 默认 0（关闭）。" },
    { cat: "preempt", term: "Continuous Batching", meaning: "每一步都重新组批，完成的请求离开、新请求加入。", why: "抢占发生在这一逐步调度循环里：某请求分不到块时触发。" },
    { cat: "preempt", term: "PCIe", meaning: "连接 GPU 与 CPU / 主机内存的总线。", why: "换出、换回都经过它，带宽远低于 GPU 显存带宽，决定换出模式的成本。" },
    { cat: "news", term: "联合训练", meaning: "用两家不同厂商的芯片共同完成一次模型训练。", why: "DeepSeek 称 V4.1 Flash 由英伟达 GPU 与昇腾 950DT 联合训练。" },
    { cat: "news", term: "CUA（电脑使用智能体）", meaning: "能看屏幕、点鼠标、打字来操作电脑的 AI。", why: "DeepSeek 新版本与 OpenAI Skydive 的核心能力。" },
    { cat: "news", term: "帕累托改进", meaning: "在不让某项指标变差的前提下提升另一项指标。", why: "DeepSeek 用它描述新版本在性能与任务耗时上的提升。" },
    { cat: "news", term: "Lean", meaning: "能让计算机逐步检查数学证明的证明助手。", why: "MIT 数学家用它重新构建并检验 OpenAI 的证明。" },
    { cat: "news", term: "RPO（剩余履约义务）", meaning: "已签合同但尚未确认为收入的金额，反映未来订单。", why: "甲骨文 RPO 同比增长 1150 亿美元至 6380 亿美元。" },
    { cat: "news", term: "自由现金流", meaning: "经营现金流减去资本开支后剩下的现金。", why: "甲骨文季度自由现金流为 -244 亿美元，反映数据中心投入提前。" },
    { cat: "news", term: "临时措施（Interim Measures）", meaning: "监管机构在调查结束前先下达的临时约束。", why: "英国 CMA 用它要求 Meta 在调查期间允许第三方 AI 智能体接入 WhatsApp。" },
    { cat: "news", term: "Webshell", meaning: "攻击者植入网站服务器的后门程序。", why: "安全公司称约 81 台美国政府服务器经 NemesIIS 漏洞被植入后门。" },
    { cat: "news", term: "超节点", meaning: "把大量 AI 芯片高速互联成一个整体的计算系统。", why: "海光发布深算四号时同步发布配套超节点系统设计方案。" },
    { cat: "news", term: "联合宣言 / 主席声明", meaning: "G20 全体一致通过的成果文件 / 无法一致时由东道主以自己名义发布的声明。", why: "南华早报称 G20 可能首次无法通过联合宣言。" },
    { cat: "news", term: "国家调查委员会", meaning: "以色列最高级别的独立调查机构。", why: "以色列新政府一致批准设立，调查 10·7 事件。" },
    { cat: "news", term: "白描", meaning: "中国画技法，只用墨线勾勒、不着色。", why: "徐悲鸿收藏的《八十七神仙卷》是绢本白描人物长卷。" },
    { cat: "news", term: "抢先体验（Early Access）", meaning: "游戏正式发售前开放游玩的阶段。", why: "《流放之路 2》结束抢先体验，推出 1.0 正式版并转为免费。" },
  ];
  const glossRows = glossary.filter((g) => gloss === "all" || g.cat === gloss);

  return (
    <Page
      title="每日资讯 · 2026-12-15"
      summary="整理北京时间 12 月 14 日上午至 12 月 15 日上午约 24 小时内五个领域的要闻，并用链路图、KV 块池逐步演示和重算 / 换出对比，讲解推理服务中的抢占机制。"
      width="wide"
      lang="zh-Hans"
    >
      <Callout lead="今日速览">AI 方面，DeepSeek 发布 V4.1-Flash-1214，首次公开称模型由英伟达 GPU 与昇腾 950DT 联合训练；OpenAI 推出可语音操控 Mac 的 Skydive。科技方面，甲骨文季度云收入增长 80%，英国 CMA 下令 Meta 允许第三方 AI 智能体接入 WhatsApp。政治方面，G20 迈阿密峰会开幕。游戏方面，《流放之路 2》1.0 正式版同时在线近百万。「AI 每日一学」讲推理服务中 KV Cache 不足时的抢占：重算与换出。</Callout>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "全部" },
          { value: "ai", label: "人工智能" },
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
            { label: "AI 每日一学：抢占", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "DeepSeek V4.1-Flash-1214 由英伟达 GPU 与昇腾 950DT 联合训练；OpenAI 发布 Skydive；谷歌推出消费级 Gemini 智能体；MIT 独立检验 OpenAI 数学证明；Perplexity 估值 350 亿美元", "国产算力参与顶级开源模型训练；消费级 AI 智能体竞争升温"],
              ["科技", "苹果 27.3 扩展 Siri AI；英国 CMA 下令 Meta 允许第三方智能体接入 WhatsApp；甲骨文云收入增长 80%；NemesIIS 漏洞遭 AI 驱动攻击；海光发布深算四号", "AI 智能体平台准入监管、AI 算力投入与安全风险"],
              ["政治", "G20 迈阿密峰会开幕，中美在关税上表态不同；普京视频发言遭多国驳斥；南华早报称 G20 可能首次无联合宣言；以色列新政府批准 10·7 国家调查；委内瑞拉特赦约 1200 人", "G20 期间大国互动与全球贸易规则分歧"],
              ["人文", "韦氏年度词「agency」；亚马孙原住民领袖劳尼去世；《指环王：猎捕咕噜》首支预告；《八十七神仙卷》限时展出；印度煤矿爆炸 57 人被困", "语言反映社会对 AI 的情绪；文化遗产与公共安全事件"],
              ["游戏", "《流放之路 2》1.0 同时在线 95.8 万；《逃离塔科夫》停机无限期延长；任天堂打击 eShop 低质量游戏；Xbox 因 GTA 6 成就误封玩家；拉瑞安《神界》定档展示实机", "免费化与在线服务稳定性、平台内容治理"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "DeepSeek 发布 V4.1-Flash-1214，首次公开称模型由英伟达 GPU 与华为昇腾 950DT 联合训练", detail: "新版本已同步到网页端、App 和 API，API 价格不变。官方称其强化了自主操作电脑完成长程任务的能力，并借助并行工具调用缩短端到端耗时。为什么重要：这是国产 AI 芯片参与顶级开源大模型训练的公开说明。", meta: "DeepSeek 官方 · 澎湃新闻 · 2026-12-14" },
              { lead: "02", title: "OpenAI 发布 Skydive：在 Mac 上用语音或文字让 ChatGPT 实时操作电脑", detail: "Skydive 通过 macOS 版 ChatGPT 桌面应用使用，OpenAI 称其速度比原有电脑操作能力快 10 倍以上，用户可以边看边纠正方向。为什么重要：AI 智能体从「后台代办」走向实时协作操作电脑。", meta: "OpenAI 官方 · 9to5Mac · 2026-12-14" },
              { lead: "03", title: "谷歌在 Gemini 应用中推出面向消费者的智能体", detail: "新增「Agent」标签页，可连接 Gmail、日历、云盘，替用户研究商品、下单，甚至致电商家；首批向美国、加拿大、澳大利亚、韩国用户推出。为什么重要：谷歌正面进入消费级 AI 智能体竞争。", meta: "TechCrunch · Ars Technica · 2026-12-14" },
              { lead: "04", title: "后续：MIT 数学家独立重跑 OpenAI 数学证明的 Lean 检验", detail: "MIT 的 Andrew Sutherland 重新构建证明：扩展黎曼假设相关模块全部通过；abc 猜想的四项挑战中三项通过，第四项因一个辅助证明项不同被比对工具拒绝，报道称原因不在数学本身。他同时提醒，检验通过不等于文件中的命题就是论文宣称的结论。《自然》也指出这些预印本尚未被独立验证。为什么重要：AI 数学成果的可信度仍需数学界判断。", meta: "AIVIO · Nature · 2026-12-13/14" },
              { lead: "05", title: "Perplexity 宣布以 350 亿美元估值完成新一轮融资，英伟达参与", detail: "CEO 在年终更新中披露估值，未公布融资额，并称企业业务占收入 48%。为什么重要：资本仍在流向企业级 AI 搜索与智能体。", meta: "TechCrunch · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "DeepSeek 更新日志：V4.1-Flash-1214", href: "https://api-docs.deepseek.com/zh-cn/updates/", site: "DeepSeek" },
              { title: "DeepSeek V4.1 更新，通过英伟达和昇腾 950DT 联合训练", href: "https://www.thepaper.cn/newsDetail_forward_34697704", site: "澎湃新闻" },
              { title: "Meet Skydive", href: "https://openai.com/index/meet-skydive/", site: "OpenAI" },
              { title: "OpenAI launches Skydive", href: "https://9to5mac.com/2026/12/14/openai-launches-skydive-a-new-way-to-control-your-mac-by-voice-with-chatgpt/", site: "9to5Mac" },
              { title: "Google's new Gemini agent takes on Muse and Instinct", href: "https://techcrunch.com/2026/12/14/googles-new-gemini-agent-takes-on-muse-and-instinct/", site: "TechCrunch" },
              { title: "MIT replay accepts OpenAI's Riemann proof modules", href: "https://aivio.news/news/mit-independent-replay-openai-riemann-lean-proof/", site: "AIVIO" },
              { title: "'Alien genius': OpenAI's latest maths claims stun researchers", href: "https://www.nature.com/articles/d41586-026-04079-8", site: "Nature" },
              { title: "Perplexity raises at $35B valuation", href: "https://techcrunch.com/2026/12/14/perplexity-raises-at-35-billion-valuation-with-participation-from-nvidia/", site: "TechCrunch" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "苹果推送 27.3 系列系统更新，扩展 Siri AI", detail: "Siri AI 可在日历、信息、邮件、照片等苹果应用中完成更复杂任务，并新增繁体中文等语言；健康 App 重新设计。Siri AI 在欧盟的 iOS 等平台仍不可用。为什么重要：苹果今年一次较大的功能更新。", meta: "Apple Newsroom · The Verge · 2026-12-14" },
              { lead: "02", title: "英国 CMA 下令 Meta：调查期间不得把第三方 AI 智能体排除出 WhatsApp", detail: "CMA 12 月 9 日立案调查 Meta 是否限制第三方 AI 智能体接入 WhatsApp，12 月 14 日下达临时措施，要求按立案前的同等条件让其他智能体运行。为什么重要：AI 智能体平台准入的标志性监管动作。", meta: "GOV.UK · The Verge · 2026-12-14" },
              { lead: "03", title: "甲骨文季度业绩超预期，云收入增长 80%", detail: "2027 财年第二季度总收入增长 38% 至 221 亿美元，云收入增长 80% 至 143 亿美元，其中云基础设施增长 146%；RPO 为 6380 亿美元；季度自由现金流为 -244 亿美元。为什么重要：被视为 AI 算力需求与投入的风向标。", meta: "Oracle 新闻稿 · 2026-12-14" },
              { lead: "04", title: "微软 IIS/.NET 漏洞 NemesIIS 遭 AI 驱动攻击，约 81 台美国政府服务器被植入后门", detail: "安全公司 Infrawatch 称，攻击者借助 AI 渗透测试框架，在不到 13 小时内于 81 台美国政府服务器植入 webshell；这是安全公司的判断。为什么重要：AI 自动化攻击正在成为现实威胁。", meta: "SecurityWeek · 2026-12-14" },
              { lead: "05", title: "海光信息发布新一代 AI 加速芯片「深算四号」（DCU-4G）", detail: "同步发布配套超节点系统设计方案，面向大模型训练、高通量推理等场景，目前处于向重点客户送样和生态适配阶段。为什么重要：国产 AI 算力芯片的新进展。", meta: "新浪财经（人民财讯）· 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Apple expands Siri AI with 27.3 software updates", href: "https://www.apple.com/newsroom/2026/12/apple-expands-siri-ai-to-be-even-more-helpful-with-27-3-software-updates/", site: "Apple" },
              { title: "Apple's iOS 27.3 update expands Siri AI", href: "https://www.theverge.com/tech/1055610/apple-ios-27-3-update-availability", site: "The Verge" },
              { title: "CMA orders Meta to allow rival AI agents access to WhatsApp", href: "https://www.gov.uk/government/news/cma-orders-meta-to-allow-rival-ai-agents-access-to-whatsapp", site: "GOV.UK" },
              { title: "Oracle announces Strong Q2 Results", href: "https://www.prnewswire.com/news-releases/oracle-announces-strong-q2-results-beating-revenue-guidance-by-nearly-1-billion-302966986.html", site: "PR Newswire（Oracle 新闻稿）" },
              { title: "US Government Servers Hacked via NemesIIS Flaw", href: "https://www.securityweek.com/us-government-servers-hacked-via-nemesiis-flaw-in-ai-driven-attacks/", site: "SecurityWeek" },
              { title: "海光信息发布「深算四号」", href: "https://finance.sina.com.cn/jjxw/2026-12-14/doc-inkeccki4627375.shtml", site: "新浪财经" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "G20 迈阿密峰会开幕：习近平批评保护主义，特朗普为关税辩护", detail: "习近平在关于「增长和去监管」议题的讲话中表示，处理贸易失衡应扩大合作；特朗普在演说中力赞关税政策。为什么重要：中美贸易休战是否延长是双方后续会晤的焦点。", meta: "中国政府网（新华社）· 中央社 · 2026-12-14/15" },
              { lead: "02", title: "普京通过视频在 G20 发言，称俄军进入乌克兰「不是入侵」，遭多国领导人驳斥", detail: "英国首相伯纳姆此前敦促普京「现在就结束杀戮」。为什么重要：俄乌战争仍是 G20 的核心分歧。", meta: "BBC · 2026-12-14" },
              { lead: "03", title: "南华早报：G20 可能首次无法通过联合宣言", detail: "报道援引消息称，中国、巴西、俄罗斯、印尼和非洲联盟反对美方起草的贸易措辞；若谈不拢，只能发布东道主席声明。此为南华早报独家说法。为什么重要：反映全球贸易规则上的分歧。", meta: "南华早报 · 2026-12-14" },
              { lead: "04", title: "后续：以色列新政府一致批准设立 10·7 事件国家调查委员会", detail: "CNN 报道，这是内塔尼亚胡执政三年多一直拒绝设立的最高级别调查机构，也是新政府的首个重大决定。为什么重要：回应死难者与人质家属的长期诉求。", meta: "CNN · 2026-12-14" },
              { lead: "05", title: "委内瑞拉临时总统罗德里格斯签署特赦令，约 1200 人获赦", detail: "安莎社中文版称约 1200 人获赦；路透此前报道为 1000 多名与政治冲突相关的人。为什么重要：与委内瑞拉政治和解进程有关。", meta: "安莎社中文 · 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "习近平在 G20 迈阿密峰会第一阶段会议讲话（全文）", href: "https://www.gov.cn/yaowen/liebiao/202612/content_7088859.htm", site: "中国政府网" },
              { title: "川普 G20 演说力赞关税政策 习近平称处理贸易失衡应扩大合作", href: "https://www.cna.com.tw/news/aopl/202612150009.aspx", site: "中央社" },
              { title: "Putin tells G20 Ukraine war is not an invasion", href: "https://www.bbc.co.uk/news/articles/cwe9kepe14mdo", site: "BBC" },
              { title: "G20 risks first summit without joint declaration", href: "https://www.scmp.com/news/china/diplomacy/article/3377924/g20-risks-first-summit-without-joint-declaration-china-developing-nations-defy-us", site: "南华早报" },
              { title: "Israel's new government establishes inquiry into October 7 failures", href: "https://www.cnn.com/2026/12/14/middleeast/eisenkot-establishes-commission-october-7-intl", site: "CNN" },
              { title: "委内瑞拉，罗德里格斯签署特赦令，约 1200 人获赦", href: "https://www.ansa.it/china/notizie/mondo/2026/12/15/1200_58eb4729-2fe9-4a89-bcd6-45b3590fad17.html", site: "安莎社中文" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "梅里亚姆-韦伯斯特词典评出 2026 年度词「agency」（能动性）", detail: "《卫报》转载美联社报道称，该词当选与人们对 AI 的不安有关；去年的年度词是「slop」。为什么重要：年度词被视为当年社会情绪的缩影。", meta: "The Guardian（AP）· 2026-12-14" },
              { lead: "02", title: "亚马孙原住民领袖、环保人士劳尼·梅图克蒂雷去世", detail: "他以唇盘和黄色羽冠闻名，1989 年曾与歌手斯汀一起多国访问呼吁保护雨林；巴西宣布全国哀悼三天。其年龄有 89 岁和 94 岁两种说法。为什么重要：雨林保护运动的标志性人物离世。", meta: "The Guardian · AP · 2026-12-14" },
              { lead: "03", title: "《指环王：猎捕咕噜》发布首支预告", detail: "安迪·瑟金斯执导并再次出演咕噜，故事发生在《霍比特人》与《指环王》之间。为什么重要：中洲系列电影回归的最新进展。", meta: "The Guardian · IGN · 2026-12-14" },
              { lead: "04", title: "徐悲鸿藏《八十七神仙卷》在中国美术馆限时展出，引来长队", detail: "「悲鸿生命——徐悲鸿收藏与艺术展」展出 200 余件作品，核心展品《八十七神仙卷》仅展至 12 月 25 日。为什么重要：珍贵古代书画难得公开展出。", meta: "澎湃新闻 · 2026-12-14" },
              { lead: "05", title: "印度西孟加拉邦煤矿爆炸，57 名矿工被困", detail: "疑似甲烷爆炸发生在 Chinakuri 煤矿，救援持续进行；印度快报报道 57 人被困，路透标题称约 50 人。为什么重要：重大矿难与救援进展受到关注。", meta: "Indian Express · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "'Agency' named as Merriam-Webster's word of the year", href: "https://www.theguardian.com/us-news/2026/dec/14/merriam-webster-dictionary-word-of-the-year", site: "The Guardian" },
              { title: "Revered Indigenous leader Raoni Metuktire dies in Brazil", href: "https://www.theguardian.com/world/2026/dec/14/indigenous-leader-raoni-metuktire-dies-brazil", site: "The Guardian" },
              { title: "The Hunt for Gollum first trailer", href: "https://www.theguardian.com/film/2026/dec/14/lord-of-the-rings-the-hunt-for-gollum-first-movie-trailer", site: "The Guardian" },
              { title: "徐悲鸿藏《八十七神仙卷》亮相中国美术馆", href: "https://www.thepaper.cn/newsDetail_forward_34691211", site: "澎湃新闻" },
              { title: "Bengal coal mine explosion: 57 workers trapped", href: "https://indianexpress.com/article/cities/kolkata/bengal-chinakuri-coal-mine-explosion-workers-trapped-rescue-operation-11005773/", site: "The Indian Express" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "《流放之路 2》1.0 正式版上线，全平台同时在线近百万", detail: "游戏转为免费游玩，Eurogamer 报道同时在线接近 100 万，刷新 Steam 纪录。为什么重要：热门 ARPG 正式版上线带来的玩家高峰。", meta: "Eurogamer · 2026-12-14" },
              { lead: "02", title: "《逃离塔科夫》服务器停机维护，随后宣布「无限期」延长", detail: "原计划约 6 小时的临时维护持续超过 12 小时，官方称需要采取额外措施，并承诺补偿玩家。为什么重要：在线游戏服务稳定性直接影响玩家体验。", meta: "PC Gamer · 2026-12-14" },
              { lead: "03", title: "任天堂发布 eShop 新内容准则，打击低质量、误导性和山寨游戏", detail: "新准则自 2027 年 1 月 6 日起适用，违规游戏可能被隐藏或下架，严重时发行商账号可能被终止。为什么重要：平台开始治理低质量与 AI 批量生成内容。", meta: "GamesIndustry.biz · 2026-12-14" },
              { lead: "04", title: "Xbox 因《GTA 6》含脏话的成就误封玩家，微软承认错误", detail: "玩家解锁该成就后自动发到公开动态，遭大量举报后被处罚；微软称已修复并撤销相关封禁。为什么重要：自动审核机制被滥用的典型案例。", meta: "Ars Technica · 2026-12-14" },
              { lead: "05", title: "拉瑞安宣布《神界》将于 2027 年 4 月首次展示 90 分钟实机", detail: "斯文·文克称本作会让《博德之门 3》显得像线性游戏。为什么重要：《博德之门 3》开发商新作首次大规模实机展示有了时间表。", meta: "VGC · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Path of Exile 2 breaks player records as full 1.0 launch arrives", href: "https://www.eurogamer.net/path-of-exile-poe-2-launch-player-numbers-steam", site: "Eurogamer" },
              { title: "Escape from Tarkov servers down 'indefinitely'", href: "https://www.pcgamer.com/games/fps/escape-from-tarkov-servers-down-indefinitely-as-unscheduled-maintenance-lasts-over-12-hours/", site: "PC Gamer" },
              { title: "Nintendo to crack down on misleading and low-quality eShop games", href: "https://www.gamesindustry.biz/nintendo-to-crack-down-on-misleading-and-low-quality-eshop-games-from-january", site: "GamesIndustry.biz" },
              { title: "Trolls exploit Xbox moderation over GTA VI achievement", href: "https://arstechnica.com/gaming/2026/12/trolls-exploit-xbox-moderation-to-get-players-suspended-over-gta-vi-achievement/", site: "Ars Technica" },
              { title: "Larian sets Divinity gameplay reveal", href: "https://www.videogameschronicle.com/news/larian-sets-divinity-gameplay-reveal-says-it-makes-baldurs-gate-3-look-like-a-linear-game/", site: "VGC" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：推理抢占——KV Cache 不够时，重算还是换出？" id="learn">
          <Callout lead="一句话">连续批处理让并发请求共享一个 KV 块池；块池被占满时，调度器必须让某个请求「让路」。让路之后怎么恢复——丢掉 KV 重新算（重算），还是先搬到 CPU 再搬回来（换出）——决定了过载时的延迟和吞吐。</Callout>

          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>此前讲过 Continuous Batching 与 PagedAttention：前者让请求随到随走，后者把 KV Cache 切成块按需分配。抢占是这两者之上的「过载保护」：解码每前进一步，运行中的请求都可能需要新块；一旦分配失败，调度器就要挑一个请求释放它的块。</Text>
          </Section>

          <Section heading="② 底层机制与数据流转">
            <Rows
              rows={[
                { lead: "1", title: "触发", detail: "调度器为一个运行中的请求申请新块失败；若连接器还有待释放的块，则本步先不抢占，等它们释放。" },
                { lead: "2", title: "选 victim", detail: "FCFS 取运行队列末尾（最晚到达）；优先级策略取优先级最低、同优先级时最晚到达的请求。" },
                { lead: "3", title: "释放", detail: "释放该请求的 KV 块与编码器缓存，状态改为 PREEMPTED，已计算 token 数清零，放回等待队列前端。" },
                { lead: "4", title: "恢复", detail: "之后重新准入时，把「提示词 + 已生成的 token」当作一次 Prefill 重算 KV，再继续解码。vLLM V1 调度器源码中没有 swap 路径。" },
              ]}
            />
            <Text>重算之所以可行，是因为 KV 可以由 token 序列重新算出；论文指出，重算可以把提示词和已生成的 token 放在同一次迭代里并行处理，所以比逐 token 解码便宜得多。换出则保留 KV，只是搬到 CPU 内存，恢复时搬回。</Text>
          </Section>

          <Section heading="③ 工程示意：KV 块池的四个时刻（可交互）" caption="块数、请求数均为示意，用于展示流程">
            <Segmented<string>
              value={String(step)}
              onChange={(v: string) => setStep(Number(v) as Step)}
              options={[
                { value: "0", label: "① 解码推进" },
                { value: "1", label: "② 块池耗尽" },
                { value: "2", label: "③ 抢占" },
                { value: "3", label: "④ 恢复" },
              ]}
            />
            <Segmented<Mode>
              value={mode}
              onChange={setMode}
              options={[
                { value: "recompute", label: "重算模式" },
                { value: "swap", label: "换出模式" },
              ]}
            />
            {renderPool(theme, step, mode)}
          </Section>

          <Section heading="④ 时间线对比：重算 vs 换出">
            {renderTimeline(theme, mode)}
          </Section>

          <Section heading="⑤ 量化直觉（全部为示意数字）" caption={"假设每 token KV " + KV_PER_TOK_MB + " MB，GPU↔CPU 有效带宽 " + PCIE_GBS + " GB/s，重算 Prefill 速度 " + PREFILL_TPS.toLocaleString("en-US") + " token/s；换出成本按「换出 + 换回」两次传输计"}>
            <Bars
              bars={cost.flatMap((r) => [
                { label: r.n.toLocaleString("en-US") + " token · 换出+换回（KV 约 " + r.gb.toFixed(2) + " GB）", value: Math.round(r.swap), display: Math.round(r.swap) + " ms" },
                { label: r.n.toLocaleString("en-US") + " token · 重算 Prefill", value: Math.round(r.recompute), display: Math.round(r.recompute) + " ms" },
              ])}
            />
            <Text>在这组示意参数下，两种成本都随上下文长度线性增长。真实取舍取决于 PCIe 有效带宽、GPU 算力和块大小：论文实测发现，块很小时换出会产生大量小传输、有效带宽下降，重算更划算；块较大时换出更有利；块大小在 16 到 64 之间时两者端到端性能相当，重算的开销从未超过换出延迟的 20%。</Text>
          </Section>

          <Section heading="⑥ 真实工程代价与适用边界">
            <ProsCons
              prosHeading="收益"
              consHeading="代价与边界"
              pros={[
                "允许超卖并发：不必为每个请求预留最大长度的 KV，显存利用率更高",
                "重算无需 CPU 交换空间，也不引入 GPU↔CPU 传输",
                "配合水位线，准入时保留空闲块，减少反复抢占",
              ]}
              cons={[
                "被抢占请求的首 token 之后的延迟（ITL）出现尖峰，长上下文重算更贵",
                "过载严重时可能反复抢占同一请求，浪费已完成的计算",
                "换出在小块时传输效率低，且需要预留 CPU 内存",
                "异步调度下，抢占时已在途的输出需要标记为过期，避免计数错乱",
              ]}
            />
          </Section>

          <Section heading="⑦ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "Efficient Memory Management for Large Language Model Serving with PagedAttention（§4.5 调度与抢占，§7.3 重算与换出对比）", href: "https://arxiv.org/abs/2309.06180", site: "arXiv" },
                { title: "vLLM V1 调度器源码 scheduler.py（_preempt_request）", href: "https://github.com/vllm-project/vllm/blob/main/vllm/v1/core/sched/scheduler.py", site: "GitHub" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary">
          <Segmented<GlossCat>
            value={gloss}
            onChange={setGloss}
            options={[
              { value: "all", label: "全部" },
              { value: "preempt", label: "每日一学" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((g) => [g.term, g.meaning, g.why])}
          />
        </Section>
      ) : null}
    </Page>
  );
}


