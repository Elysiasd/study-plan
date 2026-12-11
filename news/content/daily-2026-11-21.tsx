import {
  Page,
  Section,
  Text,
  Callout,
  Rows,
  LinkCards,
  TableOfContents,
  Metrics,
  Segmented,
  Steps,
  Diagram,
  Table,
  useState,
  useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type ArchView = "colocated" | "disagg";
type GlossCat = "all" | "infra" | "latency" | "transfer" | "news";
type CellKind = "prefill" | "decode" | "xfer" | "idle" | "wait" | "spike" | "none";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const ARCH_CAPTION: Record<ArchView, string> = {
  colocated:
    "示意：同一张 GPU 上，B 的长 Prefill 插进 A 正在进行的 Decode。这一步前向被拉长，A 的词间延迟出现抖动。计算密集阶段和显存带宽密集阶段互相抢资源。",
  disagg:
    "示意：Prefill 与 Decode 分到两组 GPU。B 在 Prefill 池算完后，把 KV Cache 经 RDMA/InfiniBand 传到 Decode 池，再加入连续批处理。A 的 Decode 节奏不被 B 的 Prefill 打断。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "infra", term: "Prefill", meaning: "先把用户提示一次送进模型，算出并写入这段 KV Cache。通常一次处理很多 token，更吃计算。", why: "它在很大程度上决定第一个字何时出现，也就是 TTFT 的主要部分。" },
  { cat: "infra", term: "Decode", meaning: "之后每次只生成一个新 token，并读取已经缓存的历史 Key/Value。", why: "对话是否流畅，取决于这一步能否稳定、低延迟地重复进行。" },
  { cat: "infra", term: "PD 分离", meaning: "Prefill-Decode Disaggregation：把 Prefill 和 Decode 放到不同的 GPU 池，而不是在同一张卡上混跑。", why: "用来消除两类阶段互相干扰，并可按各自瓶颈分别做并行与资源配置。" },
  { cat: "infra", term: "计算密集 / 带宽密集", meaning: "Prefill 往往能打满 GPU 计算单元；Decode 因为每次只算很少 token，更容易被显存带宽卡住。", why: "两者最需要的硬件资源不同，硬绑在同一张卡上，就很难同时发挥两种优势。" },
  { cat: "infra", term: "连续批处理", meaning: "迭代级调度：每做完一次前向，就可以让完成的请求离开、让新请求进来。", why: "它是现代在线推理的起点，但若仍在同卡混跑 Prefill 与 Decode，词间延迟仍会抖动。" },
  { cat: "latency", term: "TTFT", meaning: "Time To First Token，从请求发起到第一个输出 token 出现的时间。", why: "用户是否觉得「开始有回应了」，主要看它。PD 分离后，Prefill 池专门对这个指标负责。" },
  { cat: "latency", term: "TPOT / TBT / ITL", meaning: "生成阶段的词间延迟：Time Per Output Token、Time Between Tokens，或 Inter-Token Latency，含义接近。", why: "对话是否卡顿，主要看它是否稳定。同卡混入长 Prefill，最容易把它打高。" },
  { cat: "latency", term: "SLO", meaning: "Service Level Objective，服务要守住的延迟或成功率目标，例如「90% 请求的 TTFT 和 TPOT 都不超过某阈值」。", why: "推理系统比的往往不是峰值吞吐，而是在守住 SLO 的前提下能接住多少请求。" },
  { cat: "latency", term: "Goodput", meaning: "有效吞吐：只统计真正满足延迟目标的请求，而不是所有打进系统的请求。", why: "DistServe 优化的就是这个量。吞吐很高但大量超时，对在线服务没有意义。" },
  { cat: "transfer", term: "KV Cache 传输", meaning: "Prefill 结束后，要把已算好的 Key/Value 送到 Decode 实例，后者才能接着生成。", why: "这是 PD 分离新增的代价。上下文越长，要搬的数据越多，网络就可能成为新瓶颈。" },
  { cat: "transfer", term: "RDMA / InfiniBand", meaning: "远程直接内存访问和常见的高性能互连。机器之间可以较直接地搬运显存或内存中的数据。", why: "Splitwise 等系统靠它把 KV Cache 从 Prefill 机传到 Decode 机，目标是让用户几乎感觉不到这次搬运。" },
  { cat: "transfer", term: "P/D 配比", meaning: "Prefill 池和 Decode 池各放多少张 GPU，要跟流量里「提示有多长、会生成多久」匹配。", why: "配错了，就会一边排队、一边空转。聊天、摘要、代码补全的合适比例往往不一样。" },
  { cat: "transfer", term: "Mooncake Conductor", meaning: "Mooncake 里的全局调度器：为请求挑选 Prefill 与 Decode 实例，并决定何时复用或搬运 KV Cache。", why: "它要在「尽量复用缓存、提高吞吐」和「不把 TTFT/TBT 拖爆」之间做取舍，必要时还会提前拒请求。" },
  { cat: "news", term: "对抗性蒸馏", meaning: "未经授权地用一个前沿模型的输出，去训练另一个能力接近、但防护更弱的模型。", why: "OpenAI 担心被复制的不只是答案，更是推理痕迹里那些最终回复里没有写明的能力。" },
  { cat: "news", term: "受保护推理", meaning: "模型为得出答案而在内部生成的中间步骤，也就是思维链，通常不完整展示给用户。", why: "这些痕迹对再训练特别有价值，因此成为蒸馏攻击重点盯防的对象。" },
  { cat: "news", term: "黎曼猜想", meaning: "1859 年提出的数论核心猜想，关系到素数的分布，也是千禧年大奖难题之一。", why: "若证明成立，会带动大量以它为假设的定理一并成立；目前独立核验仍在进行。" },
  { cat: "news", term: "Lean", meaning: "一种可以逐句检查证明逻辑的形式化证明工具。代码能通过编译，通常说明每一步推理在其定理陈述下是成立的。", why: "接下来还要确认：Lean 里写下的那条定理，是不是数学家所说的黎曼猜想本身。" },
  { cat: "news", term: "时间视野", meaning: "METR 用来衡量模型能独立完成多长「人类任务时间」的指标，常看 50% 成功率对应的时长。", why: "本期更新称，在 TH1.1 与 TH2 的合集上，该指标大约每 3.6 个月翻一倍。" },
  { cat: "news", term: "排放交易体系挂钩", meaning: "把英国和欧盟两套碳排放配额市场连起来，将来一边的配额也可用于另一边履约。", why: "官方目标是 2028 年 1 月 1 日启用（须经批准生效），并以此作为互免碳边境税的基础。" },
];

function cellFill(theme: Theme, kind: CellKind): string {
  if (kind === "prefill") return theme.dataviz.categorical[0];
  if (kind === "decode") return theme.dataviz.categorical[1];
  if (kind === "xfer") return theme.dataviz.categorical[2];
  if (kind === "spike") return theme.dataviz.categorical[3];
  if (kind === "idle") return theme.fill.secondary;
  return "none";
}

function renderTimeline(theme: Theme, view: ArchView) {
  const isColocated = view === "colocated";
  const labels = isColocated ? ["同一张 GPU"] : ["Prefill 池", "传输", "Decode 池"];
  const grid: CellKind[][] = isColocated
    ? [["prefill", "decode", "spike", "decode", "decode", "decode"]]
    : [
        ["prefill", "prefill", "none", "prefill", "none", "none"],
        ["none", "none", "xfer", "none", "none", "none"],
        ["decode", "decode", "none", "decode", "decode", "decode"],
      ];
  const requestMarks = isColocated
    ? [["A 提示", "A 生成", "混入 B 的 Prefill", "A 继续", "B 生成", "A / B"]]
    : [
        ["A 提示", "B 提示", "", "C 提示", "", ""],
        ["", "", "B 的 KV", "", "", ""],
        ["A 生成", "A 生成", "", "B 加入", "A / B", "A / B"],
      ];

  const vbW = 720;
  const vbH = isColocated ? 320 : 430;
  const left = 118;
  const top = 86;
  const right = 18;
  const bottom = 88;
  const rows = grid.length;
  const plotW = vbW - left - right;
  const plotH = vbH - top - bottom;
  const rowH = plotH / rows;
  const weights = isColocated ? [1, 1, 2.2, 1, 1, 1] : [1, 1, 1.15, 1, 1, 1];
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / sum) * plotW);
  const xs: number[] = [];
  let acc = left;
  for (const w of widths) {
    xs.push(acc);
    acc += w;
  }
  const gap = 6;
  const barH = Math.min(rowH - 18, 52);
  const legend: { kind: CellKind; label: string }[] = [
    { kind: "prefill", label: "Prefill" },
    { kind: "decode", label: "Decode" },
    { kind: "xfer", label: "KV 传输" },
    { kind: "spike", label: "混跑被拉长" },
  ];

  return (
    <svg width="100%" viewBox={"0 0 " + vbW + " " + vbH} role="img" aria-label="同卡混跑与 PD 分离的时间线示意">
      <text x={left} y={26} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        {isColocated ? "同卡混跑（示意）" : "PD 分离（示意）"}
      </text>
      <text x={vbW - right} y={26} textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        不是实测轨迹
      </text>
      {legend.map((item, i) => (
        <g key={item.label}>
          <rect x={left + i * 145} y={42} width={18} height={14} rx={3} fill={cellFill(theme, item.kind)} />
          <text x={left + i * 145 + 24} y={54} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
            {item.label}
          </text>
        </g>
      ))}
      {labels.map((label, r) => {
        const y = top + r * rowH;
        return (
          <g key={label}>
            <text x={left - 12} y={y + barH / 2 + 6} textAnchor="end" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
              {label}
            </text>
            {grid[r].map((kind, c) => {
              if (kind === "none") return null;
              return (
                <g key={label + "-" + c}>
                  <rect
                    x={xs[c] + gap / 2}
                    y={y}
                    width={Math.max(widths[c] - gap, 1)}
                    height={barH}
                    rx={6}
                    fill={cellFill(theme, kind)}
                  />
                  {requestMarks[r][c] ? (
                    <text
                      x={xs[c] + widths[c] / 2}
                      y={y + barH / 2 + 5}
                      textAnchor="middle"
                      fill={theme.text.primary}
                      fontFamily={theme.font.family}
                      fontSize={13}
                    >
                      {requestMarks[r][c]}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {xs.map((x, c) => (
        <text key={"t" + c} x={x + widths[c] / 2} y={top + plotH + 24} textAnchor="middle" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
          {"t" + (c + 1)}
        </text>
      ))}
      <text x={left} y={vbH - 14} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        {isColocated ? "t3 被拉长：正在生成的 A 要等 B 的 Prefill 一起做完这一步。" : "t3 只发生 KV 搬运；Decode 池在前后两步仍按自己的节奏生成。"}
      </text>
    </svg>
  );
}

function renderUtil(theme: Theme, view: ArchView) {
  const rows = view === "colocated"
    ? [
        { name: "计算单元", prefill: 88, decode: 28, mixed: 52 },
        { name: "显存带宽", prefill: 42, decode: 90, mixed: 58 },
      ]
    : [
        { name: "计算单元", prefill: 90, decode: 32, mixed: 0 },
        { name: "显存带宽", prefill: 44, decode: 92, mixed: 0 },
      ];
  const vbW = 720;
  const vbH = 340;
  const left = 120;
  const top = 92;
  const barMax = 430;
  const rowH = 88;

  return (
    <svg width="100%" viewBox={"0 0 " + vbW + " " + vbH} role="img" aria-label="Prefill 与 Decode 的资源画像示意">
      <text x={left} y={28} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        {view === "colocated" ? "同卡时的利用率（示意）" : "分离后各自的利用率（示意）"}
      </text>
      <text x={vbW - 20} y={28} textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意比例，不是某次实测
      </text>
      {[
        { x: left, label: "Prefill", fill: theme.dataviz.categorical[0] },
        { x: left + 130, label: "Decode", fill: theme.dataviz.categorical[1] },
        ...(view === "colocated" ? [{ x: left + 260, label: "同卡混跑", fill: theme.dataviz.categorical[3] }] : []),
      ].map((item) => (
        <g key={item.label}>
          <rect x={item.x} y={42} width={18} height={14} rx={3} fill={item.fill} />
          <text x={item.x + 24} y={54} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
            {item.label}
          </text>
        </g>
      ))}
      {rows.map((row, i) => {
        const y = top + i * rowH;
        const items = view === "colocated"
          ? [
              { v: row.prefill, fill: theme.dataviz.categorical[0], yOff: 0 },
              { v: row.decode, fill: theme.dataviz.categorical[1], yOff: 18 },
              { v: row.mixed, fill: theme.dataviz.categorical[3], yOff: 36 },
            ]
          : [
              { v: row.prefill, fill: theme.dataviz.categorical[0], yOff: 8 },
              { v: row.decode, fill: theme.dataviz.categorical[1], yOff: 28 },
            ];
        return (
          <g key={row.name}>
            <text x={left - 12} y={y + 28} textAnchor="end" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={17}>
              {row.name}
            </text>
            {items.map((item) => (
              <g key={row.name + "-" + item.yOff}>
                <rect x={left} y={y + item.yOff} width={barMax} height={14} rx={4} fill={theme.fill.secondary} />
                <rect x={left} y={y + item.yOff} width={(item.v / 100) * barMax} height={14} rx={4} fill={item.fill} />
                <text x={left + (item.v / 100) * barMax + 8} y={y + item.yOff + 12} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
                  {item.v}%
                </text>
              </g>
            ))}
          </g>
        );
      })}
      <text x={left} y={vbH - 16} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        数字只用来对照「算力型」和「带宽型」画像，不能当作某张卡上的真实占用。
      </text>
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [archView, setArchView] = useState<ArchView>("colocated");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-21"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 20 日上午至 11 月 21 日上午约 24 小时内五个领域的要闻，并用示意图讲解推理服务中的 Prefill-Decode 分离，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        美股科技股大跌，标普 500 与道指进入调整；Rockstar 公布《GTA 6》首日零售额 37.9 亿美元；Anthropic 数学家宣称与 Claude 证明了黎曼猜想，独立核验仍在进行；俄巡航导弹坠入波兰境内。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          { value: "−3.7%", label: "标普 500 周五收跌", detail: "与道指一同进入较近期高点下跌超过 10% 的调整；纳指收跌 5.3%，年内转负" },
          { value: "37.9 亿美元", label: "《GTA 6》官方首日零售额", detail: "Take-Two / Rockstar 按截至 11 月 19 日全球口径的公司估计" },
          { value: "3.6 个月", label: "METR 时间视野翻倍周期", detail: "在 TH1.1 与 TH2 合集上的约数，来自 11 月 20 日能力更新" },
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
            { label: "AI 每日一学：Prefill-Decode 分离", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "黎曼猜想证明声称进入独立核验；OpenAI 公布防蒸馏措施；Signal 限制系统级 AI 读取屏幕；METR 更新时间视野", "模型能力、安全防护与端侧隐私，在同一天同时被推向台前"],
              ["科技", "美欧亚科技股联动大跌；华为发布子品牌星芒首款手机", "AI 投资回报的市场定价正在被重估，消费电子仍在用新终端讲 AI 故事"],
              ["政治", "俄导弹坠入波兰；英欧达成碳市场与青年交流等一揽子协议；伊朗油轮在哈尔克岛集结", "欧洲安全、脱欧后关系重建，与海湾能源对峙同期升温"],
              ["人文", "中国电影博物馆长征专题展开幕；广州文交会开幕，故宫与国博首秀", "纪念展览与文化产业交易在同一天展开"],
              ["游戏", "Rockstar 公布《GTA 6》首日零售额 37.9 亿美元；DNF 经典版开启测试招募", "官方确认了史上最高娱乐首发纪录，国内经典游戏也进入测试节奏"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="数学证明声称、模型防护、隐私与能力测评">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Anthropic 数学家宣称与 Claude 证明黎曼猜想，独立核验仍在进行",
                detail: "Anthropic 数学家 Levent Alpöge 11 月 20 日在个人网站写道，他与 Claude 合作发现了黎曼猜想的证明，并称同一方法也解决广义黎曼猜想；他先发布了 Lean 形式化文件。《科学美国人》随后报道，独立数学家认为该证明几乎可以肯定为真，核验仍在推进。帝国理工学院的 Kevin Buzzard 提醒，还须确认 Lean 中的定理陈述是否就是黎曼猜想本身；麻省理工学院的 Andrew Sutherland 说，他已独立编译了这份 Lean 结果，并称「世界已经变了」。黎曼猜想自 1859 年提出，是克莱数学研究所百万美元千禧年大奖难题之一。",
                meta: "《科学美国人》 · The Verge · 11 月 20 日",
              },
              {
                lead: "02",
                title: "OpenAI 公布对抗性蒸馏防护：内部测试中推理提取成功率从 54.0% 降至 0.2%",
                detail: "OpenAI 11 月 20 日发文称，有人会未经授权用前沿模型的输出训练另一套能力相近、但防护更弱的模型，受保护的思维链尤其危险。公司说已在 GPT-6.2 Astra 和 GPT-6.2 Sol 上加强防护。在内部自适应红队测试中，从更早一次请求里提取受保护推理的平均攻击成功率，由 GPT-6 Astra 原有防护下的 54.0%，降至 GPT-6.2 Astra 更新防护后的 0.2%。防护包括对抗训练、输入输出分类器和接口限制，并在活动层面追查协同提取。这些数字来自该公司自己的内部评测。",
                meta: "OpenAI 官方博客 · 11 月 20 日",
              },
              {
                lead: "03",
                title: "Signal 限制系统级 AI 智能体读取屏幕，称其对端到端加密构成「生存性威胁」",
                detail: "Signal 总裁 Meredith Whittaker 11 月 20 日写道，该应用将限制植入移动操作系统的新一代 AI 智能体捕获和存储 Signal 数据：在 iOS 27 上采取类似措施，并在可检测到 AI 助理试图读取屏幕的安卓版本上加以限制。文章点名谷歌的 Gemini Intelligence 与苹果的 Siri AI Onscreen Awareness，认为它们会扫描屏幕上的明文，从而削弱 Signal 对隐私的独立保证；并称这是「生存性威胁」。Signal 去年已在 Windows 上用截屏拦截对付 Microsoft Recall。",
                meta: "Signal 官方博客 · The Verge · 11 月 20 日",
              },
              {
                lead: "04",
                title: "METR 更新能力测评：公开模型时间视野约每 3.6 个月翻倍，但判断力仍偏弱",
                detail: "非营利评测机构 METR 11 月 20 日发布更新，覆盖至 Claude Opus 5.5 与 GPT-6 Astra。报告称，在其编程和优化任务上，模型通常能达到或超过熟练人类；但在缺乏清晰实证反馈、需要做判断的任务上，表现仍不如人类专家。在 TH1.1 与 TH2 合集上，时间视野大约每 3.6 个月翻一倍。METR 说，就所测公开前沿模型而言，尚未看到整体能力趋势明显加速或放缓，也认为现有公开证据仍不足以排除未来几年出现剧烈 AI 研发加速的可能。",
                meta: "METR · 《麻省理工科技评论》 · 11 月 20 日",
              },
              {
                lead: "05",
                title: "特朗普威胁对赴海外建设人工智能数据中心的美国公司征收「巨额税」",
                detail: "特朗普周五在与习近平、普京会晤后的记者会上说，不会允许美国公司在海外建设数据中心，若仍要建，「我们会向他们征收巨额税」。The Verge 和美联社报道，他未给出税率、法律依据或实施路径，并称这是首次公开提出。民主党即将掌控的新国会数月后就任，这一表态目前还不是已落地的政策。",
                meta: "The Verge · 美联社 · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "The AI Riemann hypothesis proof is almost certainly true, independent mathematicians attest", site: "Scientific American", date: "2026-11-20", href: "https://www.scientificamerican.com/article/the-ai-riemann-hypothesis-proof-is-almost-certainly-true-independent-mathematicians-attest/" },
              { title: "Anthropic mathematician claims to prove Riemann hypothesis, most famous problem in all of math", site: "Scientific American", date: "2026-11-20", href: "https://www.scientificamerican.com/article/anthropic-mathematician-claims-to-prove-riemann-hypothesis-most-famous-problem-in-all-of-math/" },
              { title: "Anthropic mathematician claims to have solved prestigious Millennium Prize problem with Claude", site: "The Verge", date: "2026-11-20", href: "https://www.theverge.com/ai-artificial-intelligence/1010051/anthropic-riemann-hypothesis-millennium-prize-problem" },
              { title: "Combatting adversarial distillation", site: "OpenAI", date: "2026-11-20", href: "https://openai.com/index/combatting-adversarial-distillation/" },
              { title: "Signal is Serious About Protecting Your Privacy", site: "Signal", date: "2026-11-20", href: "https://signal.org/blog/protecting-your-privacy/" },
              { title: "Signal is blocking Gemini and Siri AI from reading your screen", site: "The Verge", date: "2026-11-20", href: "https://www.theverge.com/ai-artificial-intelligence/1038390/signal-blocking-ai-agent-screenshots-mobile-app" },
              { title: "AI R&D-relevant model capabilities are improving rapidly and are getting harder to measure", site: "METR", date: "2026-11-20", href: "https://metr.org/blog/2026-11-20-q4-2026-capability-update/" },
              { title: "The most misunderstood graph in AI just got a major update", site: "MIT Technology Review", date: "2026-11-20", href: "https://www.technologyreview.com/2026/11/20/1149399/the-most-misunderstood-graph-in-ai-just-got-a-major-update/" },
              { title: "Trump threatens ‘tremendous tax’ for moving AI data centers outside the US", site: "The Verge", date: "2026-11-20", href: "https://www.theverge.com/policy/1038892/trump-foreign-data-centers-tax" },
              { title: "Trump seeks to penalize US companies that build AI data centers abroad", site: "AP", date: "2026-11-20", href: "https://apnews.com/article/trump-artificial-intelligence-data-centers-f1ac03b73d13445400eeed8631d9d879" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="市场重估与新终端发布">
          <Rows
            rows={[
              {
                lead: "01",
                title: "标普 500 收跌 3.7% 进入调整，纳指收跌 5.3% 并转为今年下跌",
                detail: "BBC 报道，周五美股主要指数均大幅收跌：标普 500 下跌 3.7%，道指下跌 1.9%，两者均进入较近期高点下跌 10% 或以上的调整区间；纳斯达克综合指数下跌 5.3%，转为 2026 年下跌。Anthropic 股价收跌 8.5%，盘中一度跌超 12% 至约 85 美元，接近 83 美元的发行价；周四它曾收于 97.17 美元、较发行价上涨 17%。英伟达收跌 13.7%。BBC 写明，路透社报道美国证交会正在调查该公司会计实务，但 BBC 尚未独立确认。韩国综指与日经 225 当日约跌 5%；台湾股市周五约跌 6%，当周跌幅超过 17%，报道称是 1990 年以来最大单周跌幅。",
                meta: "BBC · CNBC · 11 月 20 日美股收盘",
              },
              {
                lead: "02",
                title: "分析师称谷歌削减 2027 年由博通设计的 TPU 订单，转增联发科方案",
                detail: "Seeking Alpha 11 月 20 日报道，分析师郭明錤称，谷歌正削减 2027 年由博通设计的人工智能芯片计划出货，并增加由联发科设计的芯片订单；其中 TPU 8i 系列计划出货被下调。多家市场媒体随后报道博通股价因此大跌。此事目前来自供应链分析，谷歌与博通尚未就此发布对等的官方说明，细节仍可能调整。",
                meta: "Seeking Alpha 援引郭明錤 · 11 月 20 日",
              },
              {
                lead: "03",
                title: "华为发布子品牌「星芒」首款手机 OSTA O1 Pro，首发价 5499 元起",
                detail: "华为 11 月 20 日发布新子品牌星芒的首款产品 OSTA O1 Pro，搭载麒麟 9030S，并首发 HarmonyOS 7 AI 先锋版，官方定位为「首款为 AI 而生的鸿蒙手机」。IT之家现场报道，12GB+256GB 首发价 5499 元（定价 5699 元），最高 16GB+1TB 首发价 8799 元；配备约 6.39 英寸 1.5K 直屏、7000mAh 电池（典型值），后置 2 亿像素主摄与 5000 万像素 3.7 倍潜望长焦。财新亦报道该机起售价 5499 元。",
                meta: "IT之家现场 · 华为官网 · 财新 · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Tech stock sell-off drags markets down as Anthropic shares slide", site: "BBC", date: "2026-11-20", href: "https://www.bbc.co.uk/news/articles/c6808ym10vzgo" },
              { title: "S&P 500 sinks 3.7% and Nasdaq composite goes negative for the year as tech sell-off worsens", site: "AP", date: "2026-11-20", href: "https://apnews.com/article/stock-markets-anthropic-ai-chips-boom-c4c3f4878b12989347f8a930ed813dad" },
              { title: "S&P 500 correction: What caused the market sell-off", site: "CNBC", date: "2026-11-20", href: "https://www.cnbc.com/2026/11/20/sp-500-correction-market-sell-off.html" },
              { title: "Google shifts 2027 AI chip orders from Broadcom to MediaTek, Ming-Chi Kuo says", site: "Seeking Alpha", date: "2026-11-20", href: "https://seekingalpha.com/news/4675203-google-shifts-2027-ai-chip-orders-from-broadcom-to-mediatek-ming-chi-kuo-says" },
              { title: "5499 元起，华为星芒 OSTA O1 Pro 正式发布", site: "IT之家", date: "2026-11-20", href: "https://www.ithome.com/1/030/120.htm" },
              { title: "OSTA O1 Pro", site: "华为官网", date: "2026-11-20", href: "https://consumer.huawei.com/cn/osta/phones/o1-pro/" },
              { title: "华为推手机子品牌星芒 首款产品售价5499元起", site: "财新", date: "2026-11-20", href: "https://www.caixin.com/2026-11-20/102507346.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="欧洲安全、英欧协议与海湾对峙">
          <Rows
            rows={[
              {
                lead: "01",
                title: "俄巡航导弹坠入波兰东南部，图斯克称不像意外，北约已升空应对",
                detail: "波兰总理图斯克表示，周五清晨有三枚物体侵入波兰领空，其中一枚是俄罗斯巡航导弹，且正值西方国家在该地区举行军事演习，此事看起来不像意外。国防部长科辛尼亚克-卡梅什说，一枚 Kh-101 导弹约在当地时间 6:30 坠入距乌克兰边境约 50 公里的 Nowy Lipowiec；另有一枚疑似导弹在 Rudnik nad Sanem 附近坠下，一架喷气动力无人机在 Mołodycz 附近坠毁。BBC 称无人受伤、也未报告破坏。北约秘书长吕特谴责「严重侵犯波兰领空」，并称北约战机已升空。此事发生在俄军对乌克兰发动大规模空袭期间；BBC 还报道，周五针对基辅第聂伯河三座桥梁和利沃夫一座车站的袭击造成至少 8 人死亡。",
                meta: "BBC · 11 月 20 日",
              },
              {
                lead: "02",
                title: "英欧完成排放交易体系挂钩谈判，并宣布食品、青年交流等一揽子协议",
                detail: "欧盟与英国 11 月 20 日在双边峰会上宣布，已结束两套排放交易体系（ETS）的挂钩谈判，双方承诺在完成批准并生效后，于 2028 年 1 月 1 日起适用；挂钩也将为未来互免碳边境调节机制（CBAM）提供基础。英国首相安迪·伯纳姆办公室称，协议还包括取消食品农产品出口健康证明、以及 18 至 31 岁青年可在欧洲生活、工作、学习和旅行最多三年的「青年体验计划」（有名额上限，无福利、不可携带家属）。英方估计，整套安排到 2040 年可为英国经济每年增加最多约 170 亿英镑，相当于国内生产总值的最多 0.5%；这些是政府估算，不是已实现的结果。",
                meta: "欧盟委员会 · 英国政府 · 11 月 20 日",
              },
              {
                lead: "03",
                title: "卫星与航运数据显示，伊朗在哈尔克岛集结逾 14 艘油轮",
                detail: "Euronews 11 月 20 日报道，卫星图像和船舶追踪显示，伊朗已在承担该国约 85% 至 90% 原油出口的哈尔克岛集结超过 14 艘油轮，并配备船员、悬挂伊朗国旗；报道称这些船只可能在未来数日组成船队，前往阿曼湾方向，以尝试突破美国对其石油出口的海上封锁。航运追踪机构 TankerTrackers 称，现有数据表明伊朗正在恢复石油出口。目前未见伊朗官方就「组队闯关」发表对等确认，后续是否开航仍待观察。",
                meta: "Euronews · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Russian missile hits Poland as Ukraine's allies hold military exercise, says Tusk", site: "BBC", date: "2026-11-20", href: "https://www.bbc.com/news/articles/cqx2x9dklxnro" },
              { title: "Negotiations finalised to link EU and UK Emissions Trading Systems", site: "European Commission", date: "2026-11-20", href: "https://climate.ec.europa.eu/news-other-reads/news/negotiations-finalised-link-eu-and-uk-emissions-trading-systems-2026-11-20_en" },
              { title: "Prime Minister secures deal with EU to cut costs and create opportunities for young people", site: "GOV.UK", date: "2026-11-20", href: "https://www.gov.uk/government/news/costs-cut-prime-minister-secures-deal-with-eu-to-cut-costs-keep-prices-down-and-create-opportunities-for-young-people-worth-up-to-17-billion-per-year" },
              { title: "Iran readies tanker convoy at Kharg Island to test US oil blockade", site: "Euronews", date: "2026-11-20", href: "https://www.euronews.com/2026/11/20/iran-readies-tanker-convoy-at-kharg-island-to-test-us-oil-blockade" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="纪念展览与文化产业交易">
          <Rows
            rows={[
              {
                lead: "01",
                title: "中国电影博物馆「电影中的长征」专题展在北京开幕",
                detail: "为纪念中国工农红军长征胜利 90 周年，由中国电影博物馆策划的「光影颂魂 征途永续——电影中的长征专题展」11 月 20 日开幕。中新网报道，展览遴选不同历史时期近 30 部长征题材影片，并以馆藏台本、手稿、道具和连环画等实物文献为支撑；还首次集中梳理参加过长征的电影工作者。开展当日，中国音乐学院教育学院师生现场演绎了《四渡赤水出奇兵》《大会师》等作品。",
                meta: "中国新闻网 · 11 月 20 日",
              },
              {
                lead: "02",
                title: "2026 广州文交会开幕，故宫博物院与中国国家博物馆首次参展",
                detail: "由广州市人民政府主办的 2026 广州文化产业交易会 11 月 20 日在广交会展馆 D 区开幕，展期至 22 日。《广州日报》报道，展会规划展览面积超过 4 万平方米，吸引 500 余家境内外展商。故宫博物院、中国国家博物馆首次参展：国博带来《北京八景图》VR、孝端皇后九龙九凤冠数字影像等四项数字展项，故宫则带来四款《故宫日历》。展会同时设置游戏电竞、非遗和咖啡等专区。",
                meta: "广州日报 · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "光影为媒回望历史 中国电影博物馆举办电影中的长征专题展", site: "中国新闻网", date: "2026-11-20", href: "https://www.chinanews.com.cn/cul/2026/11-20/10735571.shtml" },
              { title: "2026广州文交会启幕，博物馆顶流首秀", site: "广州日报", date: "2026-11-20", href: "https://news.dayoo.com/gzrbrmt/202611/20/170636_55025896.htm" },
              { title: "2026广州文化产业交易会于11月20日启幕", site: "广州市文化广电旅游局", date: "2026-11-20", href: "http://wglj.gz.gov.cn/xxgk/gzdt/zwxx/content/post_11109530.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="官方首发纪录与测试招募">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Rockstar 公布《GTA 6》首日零售额 37.9 亿美元，预售 3250 万套",
                detail: "Take-Two 11 月 20 日宣布，Rockstar 估计《Grand Theft Auto VI》首日零售额达到 37.9 亿美元，统计口径为截至 11 月 19 日全球范围，并称这是「任何媒介中最大的娱乐首发」。公告还称，游戏预售 3250 万套，Metacritic 评分为 99。这是发行商自己的估计，也明显高于此前第三方数据公司的首日估算。游戏已在 PlayStation Store、Microsoft Store、Rockstar Games Store 及全球零售渠道发售。",
                meta: "Take-Two 官方公告 · 美联社 · 11 月 20 日",
              },
              {
                lead: "02",
                title: "《地下城与勇士》经典版「重逢测试」开启招募，预计 12 月初开测",
                detail: "游戏媒体转载的官网公告称，《地下城与勇士》经典版「重逢测试」预计 2026 年 12 月初启动，招募时间为 11 月 20 日 19:00 至 11 月 30 日 10:00。测试为限量删档，仅支持 Windows 电脑，资格与报名绑定的 QQ 号关联且不可转让；完成预约、绑定并提交问卷也不等于已获得资格。报名入口位于 dnfc.qq.com。具体开测与结束时间，公告称将另行通知。",
                meta: "官网公告转载 · 报名页 · 11 月 20 日",
              },
              {
                lead: "03",
                title: "Fortnite 十一月 PlayStation Cup 资格赛将于 23 日开始",
                detail: "Dexerto 报道，面向 PlayStation 的 Fortnite 十一月 PlayStation Cup 奖金总额为 10 万美元，将举行经典模式与 Zero Build 单人赛，资格赛于 11 月 23 日开始。官方竞赛站点已公布赛程与规则，选手需绑定 PlayStation 与 Epic 账号并满足活动要求。具体分区奖金和晋级名额以官方页面为准。",
                meta: "Dexerto · 11 月 20 日前后",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Grand Theft Auto VI Shatters Entertainment Box Office Records with $3.79 Billion in Day One Retail Sales", site: "Take-Two", date: "2026-11-20", href: "https://www.take2games.com/ir/news/grand-theft-auto-vi-shatters-entertainment-box-office-records" },
              { title: "‘Grand Theft Auto VI’ sets record with $3.79B in first-day retail sales, Rockstar Games reports", site: "AP", date: "2026-11-20", href: "https://apnews.com/article/grand-theft-auto-gta-vice-city-playstation-15c69f76548ab5659bc3fe44a69756d8" },
              { title: "Rockstar says GTA VI made $3.79 billion in its first day", site: "The Verge", date: "2026-11-20", href: "https://www.theverge.com/games/1036279/gta-vi-sales" },
              { title: "关于 DNF 经典版「重逢测试」的相关说明", site: "17173 转载官网公告", date: "2026-11-20", href: "https://dnf.17173.com/content/11202026/070025105.shtml" },
              { title: "《地下城与勇士》经典版「重逢测试」招募", site: "官网报名页", date: "2026-11-20", href: "https://dnfc.qq.com/web202611/recruit.html" },
              { title: "How to compete in the $100,000 November Fortnite PlayStation Cup", site: "Dexerto", date: "2026-11-20", href: "https://www.dexerto.com/fortnite/how-to-compete-in-the-100000-november-fortnite-playstation-cup-3430212/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：Prefill-Decode 分离" id="learn" caption="接着昨天的连续批处理和 PagedAttention，看推理服务如何把两个阶段拆到不同 GPU 池">
          <Callout lead="它在链路中的位置" tone="info">
            昨天讲过：迭代级调度能把空槽立刻填上，分页 KV Cache 能减少显存碎片。但把长 Prefill 和正在进行的 Decode 放进同一次前向，仍会拉高词间延迟。Prefill-Decode 分离要解决的，就是这个「混跑干扰」。它位于在线推理服务的调度与资源层，上接连续批处理，下接 KV Cache 在机器之间的搬运与复用。
          </Callout>

          <Diagram
            direction="horizontal"
            nodes={[
              { id: "user", label: "请求", detail: "提示 + SLO", kind: "terminal" },
              { id: "router", label: "全局调度", detail: "选 P 实例和 D 实例", kind: "decision" },
              { id: "prefill", label: "Prefill 池", detail: "计算密集，冲 TTFT", kind: "box" },
              { id: "xfer", label: "KV 传输", detail: "RDMA / IB", kind: "box" },
              { id: "decode", label: "Decode 池", detail: "带宽密集，稳 TPOT", kind: "terminal" },
            ]}
            edges={[
              { from: "user", to: "router" },
              { from: "router", to: "prefill" },
              { from: "prefill", to: "xfer", label: "写出 KV Cache" },
              { from: "xfer", to: "decode", label: "接入连续批处理" },
            ]}
          />

          <Section heading="对照：同卡混跑 vs PD 分离" caption="切换查看时间线和资源画像，格子与百分比均为示意">
            <Segmented
              value={archView}
              onChange={setArchView}
              options={[
                { value: "colocated", label: "同卡混跑" },
                { value: "disagg", label: "PD 分离" },
              ]}
            />
            {renderTimeline(theme, archView)}
            {renderUtil(theme, archView)}
            <Text>{ARCH_CAPTION[archView]}</Text>
          </Section>

          <Section heading="底层机制与数据流转">
            <Steps
              steps={[
                { title: "先看瓶颈为什么不同", detail: "Prefill 一次处理整段提示，矩阵乘法能打满计算单元；Decode 每次只追加一个 token，主要在反复读历史 KV，更容易碰到显存带宽上限。" },
                { title: "同卡混跑的干扰", detail: "为了提高利用率，调度器常把新请求的 Prefill 和旧请求的 Decode 放进同一次前向。Prefill 把这一步拉长后，正在生成的请求就会出现 ITL 抖动，TTFT 和 TPOT 也很难同时收紧。" },
                { title: "拆池之后要搬 KV", detail: "Prefill 实例算完后，把该请求的 KV Cache 传到 Decode 实例，再加入那边的连续批处理。传输一般走 RDMA 或 InfiniBand。上下文越长，要搬的字节越多。" },
                { title: "调度变成「配对 + 配比」", detail: "系统要同时决定：去哪台 Prefill、去哪台 Decode、要不要等可复用的前缀缓存，以及两组 GPU 各放多少。配比跟不上流量，就会一边排队、一边空转。" },
              ]}
            />
          </Section>

          <Section heading="论文与生产中的量化结果" caption="以下均为原文评测或生产数据，不能直接当成今天任意集群的加速比">
            <Table
              columns={["来源", "口径", "结果", "务必记住"]}
              rows={[
                ["DistServe（OSDI 2024）", "多种模型与应用，对比当时先进系统", "在超过 90% 请求满足延迟约束的前提下，最多可服务 7.4 倍请求，或把 SLO 收紧 12.6 倍", "这是论文评测的上限情形，取决于模型和延迟目标"],
                ["Mooncake（FAST 2025 最佳论文）", "真实轨迹回放；以及 Kimi 生产集群", "真实轨迹下有效请求容量提高 59% 到 498%；生产中，相对此前系统，A800 集群多处理 115% 的请求，H800 集群多处理 107% 的请求。论文称系统已在数千节点上运行，每天处理超过 1000 亿 token", "498% 是轨迹回放中的高值；生产数字是相对「此前系统」，不是相对任意开源引擎"],
              ]}
            />
            <Text>
              可以这样建立数量级直觉：同卡混跑时，你往往必须在「先出第一个字」和「后面每个字都稳」之间做妥协，或者多堆 GPU 把两边都买下来。拆开之后，新增成本主要是 KV 搬运和两套池子的配比。短提示、低并发、或网络很慢时，搬运的开销可能吃掉分离带来的好处。
            </Text>
          </Section>

          <Section heading="工程代价与适用边界">
            <Rows
              rows={[
                { lead: "代价", title: "传输、配比和故障域都会变复杂", detail: "长上下文意味着更大的 KV 块要跨机移动；调度还要处理缓存未命中、网络拥塞和提前拒绝。Prefill 或 Decode 任一侧出故障，请求都可能卡在半路。运维上从「一台引擎」变成「两条流水线 + 一条高速通道」。" },
                { lead: "适用", title: "在线服务、严 SLA、流量里又有长提示又有长生成时更值得", detail: "聊天、助手和代码补全往往同时在意 TTFT 和 TPOT，这时分离的收益更明显。若请求很少、模型很小，或几乎全是短 Decode，继续同卡做连续批处理（必要时加上分块 Prefill）可能更简单。" },
                { lead: "边界", title: "它不是免费午餐，也不能代替分页和调度", detail: "PD 分离建立在连续批处理和 KV Cache 管理之上，并不取消 PagedAttention。若 P/D 配比与真实流量长期偏离，或集群互连带宽不够，延迟目标照样守不住。" },
              ]}
            />
            <LinkCards
              links={[
                { title: "DistServe: Disaggregating Prefill and Decoding for Goodput-optimized Large Language Model Serving", site: "arXiv / OSDI 2024", date: "2024", href: "https://arxiv.org/abs/2401.09670" },
                { title: "Mooncake: Trading More Storage for Less Computation — A KVCache-centric Architecture for Serving LLM Chatbot", site: "USENIX FAST 2025", date: "2025", href: "https://www.usenix.org/conference/fast25/presentation/qin" },
                { title: "Splitwise: Efficient Generative LLM Inference Using Phase Splitting", site: "Microsoft Research / arXiv", date: "2024", href: "https://www.microsoft.com/en-us/research/blog/splitwise-improves-gpu-usage-by-splitting-llm-inference-phases/" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary" caption="先看术语，再对照上面的示意图和新闻卡片">
          <Segmented
            value={glossCat}
            onChange={setGlossCat}
            options={[
              { value: "all", label: "全部" },
              { value: "infra", label: "推理架构" },
              { value: "latency", label: "延迟指标" },
              { value: "transfer", label: "传输与调度" },
              { value: "news", label: "本期新闻" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}

      <Text>
        本页资讯覆盖新加坡时间 2026 年 11 月 20 日上午至 11 月 21 日上午约 24 小时，数字和事实均来自文内列出的来源，交叉核对后写入；示意性图表已单独标明，不代表实测。
      </Text>
    </Page>
  );
}
