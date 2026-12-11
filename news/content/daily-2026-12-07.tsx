import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Fmt = "bf16" | "e4m3" | "e5m2";
type Gran = "tensor" | "tile" | "mx";
type Amax = "1" | "30" | "300" | "3000";
type GlossCat = "all" | "fmt" | "scale" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学：FP8 数值格式参数（来自 Micikevicius 等 2022，arXiv:2209.05433 表 1）----
const FMT: Record<Fmt, { name: string; e: number; m: number; max: string; minN: string; minS: string; use: string }> = {
  bf16: { name: "BF16", e: 8, m: 7, max: "≈3.39×10³⁸", minN: "2⁻¹²⁶", minS: "—", use: "当前混合精度训练的默认计算格式" },
  e4m3: { name: "FP8 E4M3", e: 4, m: 3, max: "448", minN: "2⁻⁶", minS: "2⁻⁹ ≈ 0.00195", use: "精度优先：前向的权重与激活（DeepSeek-V3 全部张量都用它）" },
  e5m2: { name: "FP8 E5M2", e: 5, m: 2, max: "57344", minN: "2⁻¹⁴", minS: "2⁻¹⁶", use: "范围优先：混合方案里反向的梯度" },
};

// E4M3 舍入（不处理 NaN，超过 448 饱和）：示意用
function qE4M3(x: number) {
  if (x <= 0) return 0;
  if (x >= 448) return 448;
  if (x < Math.pow(2, -6)) {
    const st = Math.pow(2, -9);
    return Math.round(x / st) * st;
  }
  const e = Math.floor(Math.log2(x));
  const st = Math.pow(2, e - 3);
  return Math.round(x / st) * st;
}
// 示意：一个「普通」分块里的 4 个小数值，另一个分块里有一个离群值 amax
const SAMPLES = [0.001, 0.004, 0.02, 0.5];
function scaleFor(gran: Gran, amax: number) {
  // 逐张量：整张量共享一个比例，被离群值决定；分块：本块 amax=0.5；MX：本块 32 个元素共享 2 的幂次比例
  if (gran === "tensor") return 448 / amax;
  if (gran === "tile") return 448 / 0.5;
  return Math.pow(2, Math.floor(Math.log2(448 / 0.5)));
}
function relErr(v: number, s: number) {
  const q = qE4M3(v * s) / s;
  return Math.abs(q - v) / v;
}
const GRAN_LABEL: Record<Gran, string> = { tensor: "逐张量缩放", tile: "1×128 分块缩放", mx: "MXFP8（32 元素块）" };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置 ----------
function renderPosition(theme: Theme) {
  const c = theme.dataviz.categorical;
  const stages = [
    { l: "数据 / 分词", s: "CPU", hot: false },
    { l: "Embedding", s: "BF16 保留", hot: false },
    { l: "Linear 层 GEMM", s: "QKV / O / MLP：约占绝大部分 FLOPs", hot: true },
    { l: "注意力核 / Norm", s: "BF16 / FP32", hot: false },
    { l: "LM Head / Loss", s: "BF16 / FP32", hot: false },
    { l: "优化器", s: "FP32 主权重", hot: false },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="训练一步的计算链路，FP8 只替换 Linear 层的三次矩阵乘">
      {txt(theme, 16, 22, "训练一步里，FP8 只接管最重的那一段：Linear 层的 Fprop / Dgrad / Wgrad 三次 GEMM", 13.5, "start", theme.text.primary)}
      {stages.map((st, i) => {
        const x = 12 + i * 118;
        return (
          <g key={st.l}>
            <rect x={x} y="44" width="108" height="78" rx="8" fill={st.hot ? c[3] : theme.fill.secondary} fillOpacity={st.hot ? 0.25 : 0.8} stroke={st.hot ? c[3] : theme.text.tertiary} strokeWidth={st.hot ? 2.5 : 1} />
            {txt(theme, x + 54, 72, st.l, 12.5, "middle", theme.text.primary)}
            {st.s.length > 12 ? (
              <g>
                {txt(theme, x + 54, 92, st.s.slice(0, 11), 10, "middle")}
                {txt(theme, x + 54, 106, st.s.slice(11), 10, "middle")}
              </g>
            ) : txt(theme, x + 54, 96, st.s, 10.5, "middle")}
            {i < stages.length - 1 ? <line x1={x + 108} y1="83" x2={x + 118} y2="83" stroke={theme.text.tertiary} strokeWidth={1.5} /> : null}
          </g>
        );
      })}
      {txt(theme, 16, 150, "瓶颈：大 GEMM 受 Tensor Core 算力限制，BF16 → FP8 理论峰值翻倍（H100 SXM 稠密规格：约 989 → 1979 TFLOPS）。", 11.5, "start", c[3])}
      {txt(theme, 16, 172, "难点：FP8 只有 256 个码点，E4M3 最大才 448，张量必须先乘一个缩放因子塞进这个窄区间，否则溢出或下溢成 0。", 11.5)}
    </svg>
  );
}

// ---------- ② 位宽示意 ----------
function renderBits(theme: Theme, f: Fmt) {
  const c = theme.dataviz.categorical;
  const F = FMT[f];
  const total = 1 + F.e + F.m;
  const w = 640 / 16;
  const cells: { kind: string; color: string }[] = [{ kind: "S", color: c[4] }];
  for (let i = 0; i < F.e; i++) cells.push({ kind: "E", color: c[0] });
  for (let i = 0; i < F.m; i++) cells.push({ kind: "M", color: c[1] });
  return (
    <svg width="100%" viewBox="0 0 720 130" role="img" aria-label={F.name + "：1 位符号、" + F.e + " 位指数、" + F.m + " 位尾数"}>
      {txt(theme, 16, 22, F.name + " = 1 符号 + " + F.e + " 指数（管范围） + " + F.m + " 尾数（管精度），共 " + total + " 位", 13.5, "start", theme.text.primary)}
      {cells.map((cl, i) => (
        <g key={i}>
          <rect x={40 + i * w} y="40" width={w - 3} height="40" rx="4" fill={cl.color} fillOpacity={0.35} stroke={cl.color} />
          {txt(theme, 40 + i * w + (w - 3) / 2, 65, cl.kind, 13, "middle", theme.text.primary)}
        </g>
      ))}
      {txt(theme, 40, 108, "最大值 " + F.max + "　最小正规数 " + F.minN + "　最小次正规数 " + F.minS, 12)}
    </svg>
  );
}

// ---------- ② 数据流 ----------
function renderFlow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const box = (x: number, y: number, w: number, l: string, s: string, col: string) => (
    <g>
      <rect x={x} y={y} width={w} height="50" rx="7" fill={col} fillOpacity={0.16} stroke={col} />
      {txt(theme, x + w / 2, y + 21, l, 12.5, "middle", theme.text.primary)}
      {txt(theme, x + w / 2, y + 39, s, 10.5, "middle")}
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={theme.text.tertiary} strokeWidth={1.6} markerEnd="url(#ah)" />;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="FP8 线性层前向数据流：激活和权重分别求 amax、缩放并转成 FP8，Tensor Core 做 FP8 乘法、高精度累加，输出 BF16">
      <defs>
        <marker id="ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={theme.text.tertiary} /></marker>
      </defs>
      {txt(theme, 16, 20, "一次 FP8 Fprop：Y = X · Wᵀ", 13.5, "start", theme.text.primary)}
      {box(16, 36, 130, "激活 X", "BF16 [tokens, h]", c[0])}
      {box(16, 150, 130, "主权重 W", "FP32（优化器持有）", c[0])}
      {box(176, 36, 140, "求 amax → 比例 s", "逐张量 / 1×128 / 32 块", c[2])}
      {box(176, 150, 140, "求 amax → 比例 s", "逐张量 / 128×128 块", c[2])}
      {box(346, 36, 120, "cast → E4M3", "X·s，1 字节/元素", c[3])}
      {box(346, 150, 120, "cast → E4M3", "W·s，可缓存复用", c[3])}
      {box(496, 93, 120, "FP8 GEMM", "Tensor Core，高精度累加", c[1])}
      {box(636, 93, 72, "Y", "BF16 ÷ s", c[0])}
      {arrow(146, 61, 174, 61)}
      {arrow(146, 175, 174, 175)}
      {arrow(316, 61, 344, 61)}
      {arrow(316, 175, 344, 175)}
      {arrow(466, 61, 520, 91)}
      {arrow(466, 175, 520, 145)}
      {arrow(616, 118, 634, 118)}
      {txt(theme, 16, 232, "反向同理：Dgrad（dY·W）和 Wgrad（dYᵀ·X）也走 FP8；混合方案里梯度 dY 用 E5M2。缩放因子随张量一起传给 GEMM，在输出处除回去。", 11)}
    </svg>
  );
}

// ---------- ③ 交互：缩放粒度 vs 下溢 ----------
function renderErr(theme: Theme, gran: Gran, amax: number) {
  const c = theme.dataviz.categorical;
  const s = scaleFor(gran, amax);
  const rows = SAMPLES.map((v) => ({ v, e: relErr(v, s), q: qE4M3(v * s) }));
  return (
    <svg width="100%" viewBox="0 0 720 220" role="img" aria-label={GRAN_LABEL[gran] + "，离群值 " + amax + " 时四个小数值的相对误差"}>
      {txt(theme, 16, 22, GRAN_LABEL[gran] + "：比例 s ≈ " + (s >= 10 ? Math.round(s) : s.toFixed(3)) + "（离群值 amax = " + amax + "，普通块内 amax = 0.5，示意）", 13, "start", theme.text.primary)}
      {rows.map((r, i) => {
        const y = 44 + i * 40;
        const w = Math.min(1, r.e) * 440;
        const under = r.q === 0;
        const col = r.e > 0.1 ? c[3] : r.e > 0.02 ? c[2] : c[1];
        return (
          <g key={r.v}>
            {txt(theme, 16, y + 18, "原值 " + r.v, 12.5, "start", theme.text.primary)}
            <rect x="130" y={y + 4} width="440" height="20" rx="4" fill={theme.fill.secondary} fillOpacity={0.8} />
            <rect x="130" y={y + 4} width={Math.max(2, w)} height="20" rx="4" fill={col} fillOpacity={0.75} />
            {txt(theme, 584, y + 19, under ? "下溢为 0（误差 100%）" : "相对误差 " + (r.e * 100).toFixed(r.e < 0.01 ? 2 : 1) + "%", 12, "start", under ? c[3] : theme.text.secondary)}
          </g>
        );
      })}
      {txt(theme, 16, 210, "按 E4M3 舍入规则逐个计算；误差条以 100% 为满格。", 11)}
    </svg>
  );
}

// ---------- ③ 时间线：延迟缩放 vs 即时缩放 ----------
function renderTimeline(theme: Theme) {
  const c = theme.dataviz.categorical;
  const amax = [1.0, 1.1, 0.9, 1.2, 1.0, 4.0, 1.1];
  const hist = amax.map((_, i) => Math.max(...amax.slice(Math.max(0, i - 3), i), 0));
  const X = (i: number) => 60 + i * 95;
  const Y = (v: number) => 170 - v * 30;
  return (
    <svg width="100%" viewBox="0 0 720 220" role="img" aria-label="延迟缩放用前几步 amax 历史决定本步比例，遇到突发尖峰会溢出；即时缩放每步现算">
      {txt(theme, 16, 22, "延迟缩放：用过去几步的 amax 历史定本步比例；第 6 步突然出现尖峰（示意数字）", 13, "start", theme.text.primary)}
      <line x1="40" y1="170" x2="700" y2="170" stroke={theme.text.tertiary} />
      {amax.map((v, i) => (
        <g key={i}>
          <rect x={X(i) - 14} y={Y(v)} width="28" height={170 - Y(v)} rx="3" fill={i === 5 ? c[3] : c[0]} fillOpacity={0.6} />
          {i > 0 ? <line x1={X(i) - 30} x2={X(i) + 30} y1={Y(hist[i])} y2={Y(hist[i])} stroke={c[2]} strokeWidth={2.5} strokeDasharray="5 3" /> : null}
          {txt(theme, X(i), 188, "第 " + (i + 1) + " 步", 11, "middle")}
        </g>
      ))}
      {txt(theme, X(5) + 20, Y(4.0) + 12, "实际 amax 4.0 > 历史 1.2 → 饱和截断", 11, "start", c[3])}
      {txt(theme, 16, 210, "柱：本步真实 amax；虚线：延迟缩放采用的历史最大值。即时（current）缩放每步先做一次 amax 归约，没有这个问题，但多一次读张量。", 11)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [fmt, setFmt] = useState<Fmt>("e4m3");
  const [gran, setGran] = useState<Gran>("tensor");
  const [amaxS, setAmaxS] = useState<Amax>("300");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const amax = Number(amaxS);
  const worst = Math.max(...SAMPLES.map((v) => relErr(v, scaleFor(gran, amax))));

  return (
    <Page
      title="每日资讯 · 2026-12-07"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 6 日上午至 12 月 7 日上午约 24 小时内五个领域的要闻，并用位宽图、数据流图和可交互的缩放误差对比讲解 FP8 混合精度训练。"
    >
      <Callout lead="今日主线" tone="info">
        路透独家：NSA 考虑给 AI 公司的密码学研究设安全许可和「先看权」，OpenAI 与 Anthropic 则把自身后量子迁移提前到 2027 年上半年。以色列艾森科特赶在期限前宣布组阁，内塔尼亚胡下台在即；美军承认霍尔木兹 F-16 是被己方误击。极简主义作曲家拉蒙特·扬去世。每日一学讲 FP8 混合精度训练。
      </Callout>

      <Metrics
        metrics={[
          { value: "2027 上半年", label: "OpenAI / Anthropic 后量子迁移", detail: "联合声明：从「数年后」提前，关键系统更早完成" },
          { value: "46 / 61", label: "艾森科特已确认支持 / 过半所需", detail: "半岛电视台：7 席的圣经犹太教联盟态度未定" },
          { value: "最差 " + (worst * 100).toFixed(worst < 0.01 ? 2 : 0) + "%", label: "每日一学 · " + GRAN_LABEL[gran], detail: "离群值 " + amax + " 时小数值的最大相对误差（示意）" },
        ]}
      />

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
            { label: "AI 每日一学：FP8 混合精度训练", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "NSA 考虑限制 AI 密码学研究；OpenAI 与 Anthropic 把后量子迁移提前到 2027 上半年；伯克利基准称智能体在 45/48 个 ML 任务上超过最佳方法；MiniMax 公开 Forge V2.0 RL 系统", "情报机构开始直接介入前沿 AI 研究方向；AI 做研究的能力和 RL 基础设施同时在加速"],
              ["科技", "古尔曼：苹果讨论「AI 智能体 App Store」；台积电澄清美国投资仍为 2650 亿美元；第十六届中国航展今日开幕", "平台入口之争、美国芯片投资口径与中国航空航天展示"],
              ["政治", "艾森科特宣布组成紧急政府；美军认定 F-16 被己方「错误瞄准」；以色列击毙哈马斯军事首领萨比赫；胡塞武装逼近亚丁并威胁利雅得", "以色列可能结束内塔尼亚胡时代，中东多条战线同时升温"],
              ["人文", "拉蒙特·扬 91 岁去世；YouTube 订阅分成排除「完全 AI」音乐；BIFA 最佳影片花落《I See Buildings Fall Like Lightning》；国乒混团世界杯四连冠", "先锋艺术一代谢幕，平台开始给 AI 内容划经济边界"],
              ["游戏", "《进击的巨人 3》本周三发售；《恐鬼症》12 月 8 日大更新；《Fareidolia》放出 20 分钟试玩；AI 对话游戏《教妹妹开车》定档", "年末发售季密集，生成式 AI 也开始成为游戏的运营成本"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="密码学风波升级为监管议题；AI 研究与 RL 基础设施">
          <Rows
            rows={[
              { lead: "01", title: "路透独家：NSA 考虑给 AI 密码学研究设安全许可、要求「先看」重大发现", detail: "据两名知情人士，方案还包括限制商业用户用 AI 寻找加密算法弱点；谷歌、OpenAI、Anthropic 已应 NSA 要求暂停相关研究，谷歌 11 月基本停摆，Anthropic 自 10 月起搁置。路透无法确认这些是否会成为正式规定、由谁执行。", meta: "路透 · 2026-12-06" },
              { lead: "02", title: "OpenAI 与 Anthropic 联合声明：把自身系统的后量子迁移从「数年后」提前到 2027 年上半年", detail: "两家称近几个月测试模型时各自发现密码学弱点并已报告美国政府，「不构成对公众的直接威胁」；同时收紧对密码学研究和最强模型的访问，不公开发现方法。美英网络安全机构此前定的目标是 2031 年初前完成抗量子升级。", meta: "半岛电视台（美联社 / 路透）· 2026-12-06" },
              { lead: "03", title: "伯克利牵头的 FantasticML 基准：AI 智能体在 48 个 ML 研究任务中的 45 个超过最佳已发表方法", detail: "研究团队称专家评审发现了一些有意义的新机制，但领先方案大多是已有技术的组合。它衡量的是「做研究」而非答题，是 AI 自动化研究争论的新数据点；结果目前为团队自报。", meta: "AI.info · AI Weekly · 2026-12-06" },
              { lead: "04", title: "MiniMax 公开 Forge V2.0：支撑 M4 的智能体 RL 系统，面向 3T 参数、1M 上下文、约万卡集群", detail: "沿用 rollout 与训练共置加 Partial Rollout，生成端用预测式调度和 Encode–Prefill–Decode 分离，长尾轨迹实时转给低延迟引擎。和本系列讲过的 RL 权重同步、PD 分离直接相关。", meta: "MiniMax 官方博客 · 2026-12-04 发布，周末受关注" },
            ]}
          />
          <LinkCards
            links={[
              { title: "EXCLUSIVE: US NSA weighing restrictions on AI-powered cryptography work", site: "Reuters", href: "https://www.reuters.com/world/us-nsa-weighing-restrictions-ai-powered-cryptography-work-2026-12-06/" },
              { title: "OpenAI, Anthropic say speeding up efforts to upgrade encryption systems", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/6/openai-anthropic-say-speeding-up-efforts-to-upgrade-encryption-systems" },
              { title: "Berkeley-led benchmark finds AI agents beat the best published ML methods", site: "AI.info", href: "https://ai.info/news/berkeley-fantasticml-ai-agents-research-benchmark" },
              { title: "Forge V2.0: Cluster-Scale Agentic RL Systems and Algorithms Behind MiniMax M4", site: "MiniMax", href: "https://www.minimax.io/blog/forge-v2" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="平台入口、芯片投资与航展">
          <Rows
            rows={[
              { lead: "01", title: "彭博古尔曼：苹果讨论推出「AI 智能体 App Store」，让应用自带智能体供 Siri 调用", detail: "这样苹果能在 AI 时代保留 App Store 模式，但古尔曼认为这是「旧式的软件思路」，并以 HomeView 仍是应用网格界面为例。这关系到 iPhone 上第三方 AI 的分发与抽成规则。", meta: "Bloomberg Power On · The Verge · 2026-12-06" },
              { lead: "02", title: "台积电澄清：美国投资计划仍为 2650 亿美元，并非特朗普所说的 3650 亿美元", detail: "凤凰城第五座晶圆厂动工仪式上，魏哲家宣布「再投 1000 亿美元」，特朗普随即称总额 3650 亿；台积电事后说明这笔扩建 7 月已宣布，总额不变。数字口径关系到美台关税与产业政策谈判。", meta: "中央社 Focus Taiwan · 路透 · 2026-12-05" },
              { lead: "03", title: "第十六届中国航展今日在珠海开幕（12 月 7–13 日）", detail: "人民网称歼-35A、歼-20S 等集中亮相，新型运输机首次露面；新增高栏海上展区，075 两栖攻击舰、055 驱逐舰等向公众开放，183 舰被命名为「珠海舰」；另设无人装备展区。", meta: "人民网 · 2026-12-06" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Apple could build an App Store for AI agents", site: "The Verge", href: "https://www.theverge.com/ai-artificial-intelligence/1051081/apple-ai-agent-app-store" },
              { title: "Apple Discusses AI Agent App Store, Exploring Leather-Like TechWoven Replacement", site: "Bloomberg", href: "https://www.bloomberg.com/news/newsletters/2026-12-06/apple-discusses-ai-agent-app-store-exploring-leather-like-techwoven-replacement" },
              { title: "TSMC clarifies U.S. investment remains at US$265 billion", site: "Focus Taiwan", href: "https://focustaiwan.tw/business/202612050002" },
              { title: "TSMC says it has not increased investment in Arizona factory", site: "Reuters", href: "https://www.reuters.com/world/asia-pacific/tsmc-says-it-has-not-increased-investment-arizona-factory-2026-12-05/" },
              { title: "从歼-35A真机首秀到万吨大驱开放 第十六届中国航展明日开幕", site: "人民网（网易转载）", href: "https://www.163.com/dy/article/LDFVDFRO0514R9M0.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="以色列政局与中东多线">
          <Rows
            rows={[
              { lead: "01", title: "以色列反对派领袖艾森科特赶在期限前宣布组成「紧急政府」，内塔尼亚胡下台在即", detail: "10 月 27 日大选后内塔尼亚胡阵营只有 53 席。艾森科特须在一周内提交议会信任投票，目前确认支持 46 席，圣经犹太教联盟 7 席态度未定；他表示仍欢迎利库德加入。内塔尼亚胡回应「我们不辞职，我们战斗」。", meta: "半岛电视台 · 以色列时报 · 2026-12-06" },
              { lead: "02", title: "美军中央司令部：霍尔木兹附近坠毁的 F-16 系被另一架美机「错误瞄准」", detail: "飞行员弹射后获救、状况良好，调查仍在进行；五角大楼同时宣布不再使用 friendly fire（友军误击）一词，改称 incorrect targeting。伊朗方面称多艘油轮在海峡起火，美伊冲突仍在持续。", meta: "Stars and Stripes · CNN · 2026-12-06" },
              { lead: "03", title: "以色列称在加沙城空袭中击毙哈马斯军事首领纳菲兹·萨比赫", detail: "他是本轮战争以来第五位卡桑旅领导人，哈马斯已确认其死亡；巴勒斯坦方面称空袭至少致 6 人死亡、包括儿童。袭击发生在脆弱的停火期间，可能进一步冲击停火。", meta: "以色列时报 · BBC · 2026-12-06" },
              { lead: "04", title: "也门胡塞武装逼近亚丁，并威胁打击利雅得地标与阿美设施", detail: "新华社援引胡塞发言人称，若沙特联军空袭萨那，将打击利雅得费萨利亚大厦和沙特阿美总部，并警告航空公司沙特领空「不安全」；联合国特使格伦德伯格警告也门进入危险阶段。", meta: "新华社 · Geopolitiki · 2026-12-06/07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Eisenkot says Israel emergency government clinched, ousting Netanyahu", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/6/eisenkot-secures-agreement-to-form-government-in-israel" },
              { title: "With hours to spare, Eisenkot announces he has formed a government", site: "The Times of Israel", href: "https://www.timesofisrael.com/with-hours-to-spare-eisenkot-announces-he-has-formed-a-government-paving-the-way-to-oust-netanyahu/" },
              { title: "US aircraft incorrectly targeted F-16 near Strait of Hormuz, CENTCOM says", site: "Stars and Stripes", href: "https://www.stripes.com/theaters/middle_east/2026-12-06/f16-pilot-ejection-incorrect-targeting-23682370.html" },
              { title: "US military says friendly fire likely downed fighter jet near Strait of Hormuz", site: "CNN", href: "https://www.cnn.com/2026/12/06/politics/fighter-jet-strait-of-hormuz-downed-friendly-fire" },
              { title: "Israel says it killed latest chief of Hamas military wing in Gaza City strike", site: "The Times of Israel", href: "https://www.timesofisrael.com/israel-says-it-killed-latest-chief-of-hamas-military-wing-in-gaza-city-strike/" },
              { title: "Hamas military chief killed in overnight Gaza strike", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cmkgk17zkgqeo" },
              { title: "Daily World Briefing, Dec. 6", site: "Xinhua", href: "https://english.news.cn/20261206/bf0a4d5980594aa7b8fa2273a9700ff7/c.html" },
              { title: "UN envoy warns of Yemen escalation as Houthis approach Aden", site: "Geopolitiki", href: "https://geopolitiki.com/news/un-envoy-yemen-houthis-aden-escalation/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="音乐、电影、平台与体育">
          <Rows
            rows={[
              { lead: "01", title: "美国极简主义奠基人拉蒙特·扬去世，享年 91 岁", detail: "他 1958 年的《弦乐三重奏》以长音构成，早于赖希、格拉斯和赖利；代表作还有不断演变的《调律钢琴》和与妻子玛丽安·扎泽拉合作的纽约声光装置「梦之屋」。他在纽约家中自然离世。", meta: "卫报 · 纽约时报 · Pitchfork · 2026-12-06" },
              { lead: "02", title: "YouTube：「完全由 AI 生成」的音乐不再参与订阅收入分成", detail: "同时推出工具，让艺人扫描疑似 AI 模仿其嗓音的歌曲并申请下架，推荐也会优先「人类制作的高质量音乐」。这是大平台首次从分账层面区分 AI 与人类作品，但不涉及广告收入。", meta: "TechCrunch · Music Business Worldwide · 2026-12-05（美西）" },
              { lead: "03", title: "英国独立电影奖：克里奥·巴纳德《I See Buildings Fall Like Lightning》获最佳影片，共揽 5 奖", detail: "影片讲伯明翰一处工人阶级社区里五个朋友的人生，最佳国际影片为《La Bola Negra》。BIFA 常被视为英国颁奖季的风向标。", meta: "卫报 · 好莱坞报道者 · 2026-12-06" },
              { lead: "04", title: "国际乒联混合团体世界杯：中国队决赛 8:1 胜日本，11 战全胜实现四连冠", detail: "成都决赛中林诗栋/蒯曼、王楚钦、孙颖莎三盘即锁定胜局。", meta: "新华社 · 2026-12-06" },
            ]}
          />
          <LinkCards
            links={[
              { title: "La Monte Young, US minimalist composer and conceptual artist, dies aged 91", site: "The Guardian", href: "https://www.theguardian.com/music/2026/dec/06/la-monte-young-us-minimalist-composer-conceptual-artist-dies" },
              { title: "La Monte Young, Musical Minimalism's Visionary Guru, Dies at 91", site: "The New York Times", href: "https://www.nytimes.com/2026/12/06/arts/music/la-monte-young-dead.html" },
              { title: "YouTube says it's cutting off 'fully AI' tracks from subscription payouts", site: "TechCrunch", href: "https://techcrunch.com/2026/12/05/youtube-says-its-cutting-off-fully-ai-tracks-from-subscription-payouts/" },
              { title: "I See Buildings Fall Like Lightning named best British independent film", site: "The Guardian", href: "https://www.theguardian.com/film/2026/dec/06/i-see-buildings-fall-like-lightning-named-best-british-independent-film" },
              { title: "BIFAs: 'I See Buildings Fall Like Lightning' Steals the Night With 5 Awards", site: "The Hollywood Reporter", href: "https://www.hollywoodreporter.com/movies/movie-news/bifa-awards-2026-winners-i-see-buildings-fall-like-lightning-1236769414/" },
              { title: "11战全胜 混团世界杯国乒四连冠（新华社）", site: "新浪财经", href: "http://finance.sina.com.cn/jjxw/2026-12-07/doc-inkcftmx7271066.shtml" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="年末发售周与服务型更新">
          <Rows
            rows={[
              { lead: "01", title: "本周发售：《进击的巨人 3》12 月 10 日登陆 PS5、Xbox Series、Switch 2 和 PC，《雷顿教授与蒸汽新世界》同周上市", detail: "Gematsu 本周日本新作清单以这两部为首，都是年末档的重点日厂作品。", meta: "Gematsu · 2026-12-06" },
              { lead: "02", title: "《恐鬼症》（Phasmophobia）12 月 8 日推出年度最后一次大更新", detail: "重制初始地图 42 Edgefield Road，角色外观大改并新增 50 款装扮；节日活动 Winter's Jest 持续到 1 月 5 日。", meta: "ESTNN · Steam 公告 · 2026-12-06" },
              { lead: "03", title: "Nexon 与 IO DIVISION 放出《Fareidolia》AGF 2026 开发者解说 20 分钟试玩", detail: "Nexon 旗下新作借动漫展会持续曝光实机内容。", meta: "Gematsu · 2026-12-06" },
              { lead: "04", title: "AI 对话驾驶模拟《教妹妹开车》定档 1 月 19 日，对话由 Gemini 与 ChatGPT 驱动", detail: "据 AUTOMATON 周报（网易转述），体验版走红后 API 支出每天超过 1000 美元。生成式 AI 进游戏后，推理成本成了独立开发者的直接运营负担。", meta: "网易（转述 AUTOMATON）· 2026-12-06" },
            ]}
          />
          <LinkCards
            links={[
              { title: "This Week's Japanese Game Releases: Attack on Titan 3, Professor Layton and the New World of Steam, more", site: "Gematsu", href: "https://www.gematsu.com/2026/12/this-weeks-japanese-game-releases-attack-on-titan-3-professor-layton-and-the-new-world-of-steam-more" },
              { title: "Phasmophobia December Update: Edgefield Rework, Winter's Jest, Dates", site: "ESTNN", href: "https://estnn.com/phasmophobia-december-update-edgefield-rework-winters-jest-dates/" },
              { title: "Announcing - Phasmophobia's December Update", site: "Steam", href: "https://store.steampowered.com/news/app/739630/view/719048701512780930" },
              { title: "December 6, 2026（含 Fareidolia 试玩）", site: "Gematsu", href: "https://www.gematsu.com/2026/12/06" },
              { title: "7款新作扎堆：鸣潮团队新游与卡比新作明年3月4日发售", site: "网易", href: "https://www.163.com/dy/article/LDFT0IF505561FY7.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：FP8 混合精度训练" id="learn" caption="GPU 算子与数值格式 · 训练计算链路 · 用位宽换算力">
          <Section heading="① 链路位置与核心瓶颈">
            {renderPosition(theme)}
            <Text>前几期讲过推理侧的权重量化，也讲过 Roofline。FP8 训练不一样：前向和反向都要用低精度算，梯度也得活下来，所以核心问题不是压缩，而是缩放。</Text>
          </Section>

          <Section heading="② 底层机制：格式、缩放与张量流转" caption="位宽参数出自 Micikevicius 等 2022；切换格式看位分配">
            <Segmented value={fmt} onChange={setFmt} options={[{ value: "bf16", label: "BF16" }, { value: "e4m3", label: "E4M3" }, { value: "e5m2", label: "E5M2" }]} />
            {renderBits(theme, fmt)}
            <Text>{FMT[fmt].use}</Text>
            {renderFlow(theme)}
          </Section>

          <Section heading="③ 交互：缩放粒度怎样决定小数值的命运" caption="切换粒度与离群值大小；全部为按 E4M3 舍入算出的示意数字">
            <Segmented value={gran} onChange={setGran} options={[{ value: "tensor", label: "逐张量" }, { value: "tile", label: "1×128 分块" }, { value: "mx", label: "MXFP8 32 块" }]} />
            <Segmented value={amaxS} onChange={setAmaxS} options={[{ value: "1", label: "离群值 1" }, { value: "30", label: "30" }, { value: "300", label: "300" }, { value: "3000", label: "3000" }]} />
            {renderErr(theme, gran, amax)}
            <Callout lead="直觉" tone="info">逐张量时，一个离群值把整张量的比例 s 压得很小，同一张量里的小数值就掉进次正规区甚至变成 0。分块后离群值只影响自己那一块，所以 DeepSeek-V3 能在全部张量上都用 E4M3。</Callout>
            {renderTimeline(theme)}
            <Steps
              steps={[
                { title: "前向", detail: "X、W 按各自比例转成 E4M3，FP8 GEMM 输出 BF16；为反向保存的激活可以直接存 FP8 副本。" },
                { title: "高精度累加", detail: "DeepSeek-V3 发现 H800 上 FP8 GEMM 的累加只保留约 14 位，K 很大时误差变大，于是每 128 个元素把部分和提升到 CUDA Core 上用 FP32 累加。" },
                { title: "反向", detail: "Dgrad、Wgrad 同样走 FP8；混合方案用 E5M2 存梯度，靠更宽的指数扛住动态范围。" },
                { title: "更新", detail: "优化器在 FP32 主权重上更新，下一步再重新 cast 成 FP8。主权重和优化器状态始终不降精度。" },
              ]}
            />
          </Section>

          <Section heading="④ 工程代价与适用边界">
            <Table
              columns={["方案", "优点", "代价", "适用"]}
              rows={[
                ["逐张量 + 延迟缩放", "开销最小，主流框架最早支持", "遇到突发尖峰会饱和；离群值拖累整张量", "Hopper 上的常规稠密模型起步方案"],
                ["逐张量 + 即时缩放", "每步现算，不怕尖峰", "多一次 amax 归约和读张量", "训练早期或不稳定阶段"],
                ["1×128 / 128×128 分块", "离群值被隔离，可全部用 E4M3", "需要定制 GEMM（如 DeepGEMM）在内积维上处理多组比例", "超大规模、MoE 等离群值多的训练"],
                ["MXFP8（32 元素块，E8M0 比例）", "硬件原生支持块缩放", "比例只能是 2 的幂次，依赖 Blackwell 一代硬件", "新硬件上的默认候选"],
              ]}
            />
            <Callout lead="边界提醒" tone="warning">收益只来自大 GEMM：Embedding、LM Head、Softmax、Norm 和优化器通常保留高精度，小矩阵上 cast 与 amax 的开销可能吃掉加速。显存节省有限，因为主权重和 Adam 状态不变。上线前要和 BF16 基线对比 loss 曲线做长程验证。</Callout>
          </Section>

          <Section heading="⑤ 延伸阅读">
            <LinkCards
              links={[
                { title: "FP8 Formats for Deep Learning（E4M3 / E5M2 定义与训练验证）", site: "arXiv 2209.05433", href: "https://arxiv.org/abs/2209.05433" },
                { title: "DeepSeek-V3 Technical Report §3.3（细粒度量化、FP32 累加提升）", site: "arXiv 2412.19437", href: "https://arxiv.org/abs/2412.19437" },
                { title: "NVIDIA Transformer Engine（FP8 / MXFP8 训练库）", site: "GitHub", href: "https://github.com/NVIDIA/TransformerEngine" },
                { title: "DeepGEMM（支持细粒度缩放的 FP8 GEMM）", site: "GitHub", href: "https://github.com/deepseek-ai/DeepGEMM" },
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
              { value: "fmt", label: "数值格式" },
              { value: "scale", label: "缩放与计算" },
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
  { cat: "fmt", term: "FP8", meaning: "只用 8 位（1 字节）表示一个浮点数，只有 256 个可能取值。", why: "让 Tensor Core 吞吐翻倍、数据搬运减半，代价是范围和精度都很窄。" },
  { cat: "fmt", term: "E4M3", meaning: "4 位指数、3 位尾数的 FP8，最大 448。", why: "精度较高，用于前向的权重与激活；分块缩放下可用于全部张量。" },
  { cat: "fmt", term: "E5M2", meaning: "5 位指数、2 位尾数的 FP8，最大 57344。", why: "范围更宽，混合方案里用来存动态范围大的梯度。" },
  { cat: "fmt", term: "BF16", meaning: "8 位指数、7 位尾数的 16 位格式，范围和 FP32 一样。", why: "FP8 之前的默认训练格式，也是 FP8 GEMM 的常见输出格式。" },
  { cat: "fmt", term: "次正规数 / 下溢", meaning: "比最小正规数还小的数只能粗糙表示，再小就变成 0。", why: "缩放不当时小梯度、小激活会在这里丢精度或直接归零。" },
  { cat: "fmt", term: "主权重（Master Weights）", meaning: "优化器手里那份 FP32 高精度权重。", why: "每步的小更新累加在它上面，再转成 FP8 参与计算，避免更新被舍入吃掉。" },
  { cat: "scale", term: "缩放因子 / amax", meaning: "amax 是张量里绝对值最大的数；比例 s ≈ 448 / amax，把数值拉进 FP8 的范围。", why: "FP8 训练能否收敛的关键；比例随张量传给 GEMM，在输出处除回去。" },
  { cat: "scale", term: "延迟缩放（Delayed Scaling）", meaning: "用过去若干步的 amax 历史决定本步比例。", why: "省掉一次归约，但遇到突发尖峰会饱和。" },
  { cat: "scale", term: "即时缩放（Current Scaling）", meaning: "每步先算本步 amax 再转换。", why: "更稳，代价是多读一次张量。" },
  { cat: "scale", term: "细粒度 / 分块量化", meaning: "把张量切成小块（如 1×128、128×128），每块一个比例。", why: "把离群值的影响限制在一块之内，DeepSeek-V3 的核心做法。" },
  { cat: "scale", term: "MXFP8 / E8M0", meaning: "OCP 微缩放格式：每 32 个元素共享一个只含指数的 8 位比例（2 的幂次）。", why: "Blackwell 一代硬件原生支持的块缩放 FP8。" },
  { cat: "scale", term: "Fprop / Dgrad / Wgrad", meaning: "线性层的三次矩阵乘：前向输出、对输入的梯度、对权重的梯度。", why: "FP8 训练要把这三次都换成低精度，才能拿到大部分加速。" },
  { cat: "scale", term: "FP32 累加提升", meaning: "每累加一段（如 128 个元素）就把部分和挪到 CUDA Core 用 FP32 加。", why: "弥补 Tensor Core FP8 累加位数不足，内积维很大时尤其重要。" },
  { cat: "news", term: "后量子密码（PQC）", meaning: "设计上能抵御量子计算机攻击的新一代加密算法。", why: "OpenAI 与 Anthropic 把迁移提前到 2027 上半年，NSA 一直在催促。" },
  { cat: "news", term: "安全许可（Security Clearance）", meaning: "美国政府对接触涉密信息人员的背景审查资格。", why: "NSA 考虑要求做敏感 AI 密码学研究的人员持有它。" },
  { cat: "news", term: "信任投票", meaning: "议会表决是否支持新政府上台。", why: "艾森科特的新政府需要在一周内在 120 席议会中获得过半支持。" },
  { cat: "news", term: "Partial Rollout / EPD 分离", meaning: "RL 中未完成的长轨迹留到下一轮继续生成；把编码、预填充、解码拆到不同实例。", why: "MiniMax Forge V2.0 用它们提高万卡集群上的 RL 吞吐。" },
  { cat: "news", term: "订阅收入分成", meaning: "平台把会员费按播放等指标分给版权方。", why: "YouTube 把完全 AI 生成的音乐排除在外。" },
];
