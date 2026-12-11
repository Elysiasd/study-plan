import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "eager" | "graph";
type BsStr = "3" | "13" | "27" | "70";
type LStr = "32" | "64" | "80";
type KStr = "8" | "12" | "16";
type OStr = "4" | "8" | "15";
type GlossCat = "all" | "graph" | "serve" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

const BUCKETS = [1, 2, 4, 8, 16, 24, 32, 40, 48, 56, 64];
const KERNEL_US = 3; // 小 batch decode 时单个 kernel 的平均执行时间（示意）
const REPLAY_US = 20; // 一次 graph launch 的 CPU 开销（示意）
const GAP_US = 0.5; // graph 内相邻 kernel 的间隙（示意）

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function bucketOf(bs: number): number | null {
  for (const b of BUCKETS) if (b >= bs) return b;
  return null;
}

function renderPipeline(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { x: 16, label: "请求队列", sub: "HTTP / gRPC" },
    { x: 150, label: "调度器", sub: "Continuous Batching" },
    { x: 284, label: "准备输入", sub: "ids / 位置 / block table" },
    { x: 418, label: "模型前向", sub: "L 层 × k 个 kernel" },
    { x: 552, label: "采样", sub: "logits → token" },
  ];
  return (
    <svg width="100%" viewBox="0 0 700 236" role="img" aria-label="推理服务一次 decode step 的链路，CUDA Graph 作用在模型前向这一段">
      {txt(theme, 16, 24, "一次 decode step 的链路：CUDA Graph 只替换「模型前向」这一段的 kernel 提交方式", 14, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const hot = i === 3;
        return (
          <g key={b.label}>
            <rect x={b.x} y="48" width="120" height="62" rx="8" fill={hot ? c[1] : theme.fill.secondary} fillOpacity={hot ? 0.28 : 0.7} stroke={hot ? c[1] : theme.text.tertiary} strokeWidth={hot ? 2.5 : 1} />
            {txt(theme, b.x + 60, 74, b.label, 14, "middle", theme.text.primary)}
            {txt(theme, b.x + 60, 95, b.sub, 10.5, "middle")}
            {i < boxes.length - 1 ? <line x1={b.x + 120} y1="79" x2={b.x + 134} y2="79" stroke={theme.text.tertiary} strokeWidth={2} /> : null}
          </g>
        );
      })}
      <rect x="16" y="132" width="380" height="40" rx="6" fill={c[0]} fillOpacity={0.14} stroke={c[0]} />
      {txt(theme, 28, 150, "CPU 侧（Python + 框架 + 驱动）：每个 kernel 都要", 12, "start", theme.text.primary)}
      {txt(theme, 28, 166, "解析参数、分配输出、调 cudaLaunchKernel → 固定开销", 12, "start", theme.text.primary)}
      <rect x="408" y="132" width="284" height="40" rx="6" fill={c[2]} fillOpacity={0.14} stroke={c[2]} />
      {txt(theme, 418, 150, "GPU 侧：小 batch 时每个 kernel 仅几 µs，", 12, "start", theme.text.primary)}
      {txt(theme, 418, 166, "CPU 喂不过来 → kernel 之间出现空泡", 12, "start", theme.text.primary)}
      {txt(theme, 16, 200, "Prefill：token 多、单 kernel 长，算力瓶颈，launch 开销占比小", 12)}
      {txt(theme, 16, 220, "Decode：每条序列每步只算 1 个 token，batch 小时 launch 开销可占到每步时间的大头 → CUDA Graph 的主战场", 12, "start", c[3])}
    </svg>
  );
}

function renderTimeline(theme: Theme, mode: Mode) {
  const c = theme.dataviz.categorical;
  const n = 12; // 3 层 × 4 个 kernel（示意）
  const launch = 5; // 每次 eager launch 的 CPU 开销 µs（示意）
  const kern = 3; // 每个 kernel 执行时间 µs（示意）
  const left = 84;
  const scale = 8.6; // px / µs
  const cpu: { s: number; l: number; label: string }[] = [];
  const gpu: { s: number; l: number }[] = [];
  if (mode === "eager") {
    let tc = 0;
    let tg = 0;
    for (let i = 0; i < n; i++) {
      cpu.push({ s: tc, l: launch, label: "L" });
      const ready = tc + launch;
      const st = Math.max(ready, tg);
      gpu.push({ s: st, l: kern });
      tg = st + kern;
      tc = ready;
    }
  } else {
    cpu.push({ s: 0, l: 8, label: "replay" });
    let tg = 8;
    for (let i = 0; i < n; i++) {
      gpu.push({ s: tg, l: kern });
      tg += kern + GAP_US;
    }
  }
  const end = gpu[gpu.length - 1].s + kern;
  const busy = n * kern;
  const idle = end - busy;
  return (
    <svg width="100%" viewBox="0 0 720 230" role="img" aria-label={mode === "eager" ? "Eager 模式下 CPU 逐个 launch kernel 的时间线" : "CUDA Graph 一次 replay 后 GPU 连续执行 kernel 的时间线"}>
      {txt(theme, 16, 24, (mode === "eager" ? "Eager：CPU 逐个 launch（每次约 5 µs）" : "CUDA Graph：CPU 一次 replay，GPU 连续执行") + " · 3 层 × 4 kernel（示意）", 14, "start", theme.text.primary)}
      {txt(theme, left - 8, 72, "CPU", 12, "end", theme.text.primary)}
      {txt(theme, left - 8, 128, "GPU", 12, "end", theme.text.primary)}
      <rect x={left} y="54" width={600} height="28" fill={theme.fill.secondary} fillOpacity={0.45} rx="3" />
      <rect x={left} y="110" width={600} height="28" fill={theme.fill.secondary} fillOpacity={0.45} rx="3" />
      {cpu.map((b, i) => (
        <g key={"c" + i}>
          <rect x={left + b.s * scale} y="56" width={b.l * scale - 1.5} height="24" rx="2" fill={c[0]} fillOpacity={0.85} />
          {b.l * scale > 30 ? txt(theme, left + b.s * scale + (b.l * scale) / 2, 72, b.label, 10, "middle", "#ffffff") : null}
        </g>
      ))}
      {gpu.map((b, i) => (
        <g key={"g" + i}>
          <rect x={left + b.s * scale} y="112" width={b.l * scale - 1} height="24" rx="2" fill={c[2]} fillOpacity={0.9} />
          {txt(theme, left + b.s * scale + (b.l * scale) / 2, 128, "k" + (i + 1), 9, "middle", "#ffffff")}
        </g>
      ))}
      <line x1={left + end * scale} y1="46" x2={left + end * scale} y2="146" stroke={c[3]} strokeDasharray="4 3" strokeWidth={1.5} />
      {txt(theme, left + end * scale - 4, 160, "本步结束 " + end.toFixed(1) + " µs", 11, "end", c[3])}
      {txt(theme, 16, 190, "GPU 忙碌 " + busy + " µs / 总时长 " + end.toFixed(1) + " µs → 利用率 " + Math.round((busy / end) * 100) + "%，空泡 " + idle.toFixed(1) + " µs", 12, "start", theme.text.primary)}
      {txt(theme, 16, 212, mode === "eager" ? "launch（5 µs）> kernel（3 µs）：GPU 每跑完一个就要等下一个被提交，时间线被 CPU 决定" : "整张图一次提交，驱动侧预先实例化好参数；只剩 kernel 间极小间隙（示意 0.5 µs）", 11.5, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderBuckets(theme: Theme, bs: number) {
  const c = theme.dataviz.categorical;
  const b = bucketOf(bs);
  const maxBs = BUCKETS[BUCKETS.length - 1];
  const left = 30;
  const w = 640;
  const sx = (v: number) => left + (Math.min(v, 76) / 76) * w;
  return (
    <svg width="100%" viewBox="0 0 720 210" role="img" aria-label={"实际 batch=" + bs + " 时落入的 CUDA Graph 捕获桶"}>
      {txt(theme, 16, 24, "启动时按 batch size 分桶捕获（示意：1,2,4,8 后按 8 递增到 64）", 14, "start", theme.text.primary)}
      <line x1={left} y1="96" x2={left + w} y2="96" stroke={theme.text.tertiary} strokeWidth={1.5} />
      {BUCKETS.map((v) => {
        const on = v === b;
        return (
          <g key={"b" + v}>
            <rect x={sx(v) - 9} y="70" width="18" height="26" rx="3" fill={on ? c[1] : c[0]} fillOpacity={on ? 0.95 : 0.35} />
            {txt(theme, sx(v), 112, String(v), 10.5, "middle", on ? theme.text.primary : theme.text.secondary)}
          </g>
        );
      })}
      <rect x={sx(maxBs) + 12} y="70" width={left + w - sx(maxBs) - 12} height="26" rx="3" fill={c[3]} fillOpacity={0.12} stroke={c[3]} strokeDasharray="4 3" />
      {txt(theme, (sx(maxBs) + 12 + left + w) / 2, 87, "> 64：无图", 10.5, "middle", c[3])}
      <polygon points={sx(bs) + ",62 " + (sx(bs) - 6) + ",50 " + (sx(bs) + 6) + ",50"} fill={theme.text.primary} />
      {txt(theme, sx(bs), 44, "实际 batch = " + bs, 12, "middle", theme.text.primary)}
      {b !== null ? (
        <g>
          <rect x={left} y="132" width={w} height="22" rx="3" fill={theme.fill.secondary} fillOpacity={0.5} />
          <rect x={left} y="132" width={(bs / b) * w} height="22" rx="3" fill={c[2]} fillOpacity={0.85} />
          <rect x={left + (bs / b) * w} y="132" width={((b - bs) / b) * w} height="22" fill={c[3]} fillOpacity={0.3} />
          {txt(theme, left + 6, 147, "真实请求 " + bs, 11, "start", "#ffffff")}
          {b > bs ? txt(theme, left + w - 6, 147, "padding " + (b - bs) + " 行", 11, "end", theme.text.primary) : null}
          {txt(theme, 16, 178, "→ replay 桶 " + b + " 的图；padding 行写入哑 slot、结果丢弃。算力浪费 " + Math.round(((b - bs) / b) * 100) + "%，但 decode 小 batch 本来就不是算力瓶颈", 12, "start", theme.text.primary)}
        </g>
      ) : (
        <g>
          {txt(theme, 16, 150, "→ 超出最大捕获桶：回退 eager（或拆成多个小 batch）。可调大 max capture size，代价是更多显存和更长启动时间", 12, "start", c[3])}
        </g>
      )}
      {txt(theme, 16, 200, "桶越密，padding 越少；桶越多，捕获耗时与图占用的显存越多", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

function calc(L: number, k: number, o: number) {
  const n = L * k;
  const eager = n * Math.max(o, KERNEL_US) + KERNEL_US; // CPU 受限时由 launch 决定
  const graph = REPLAY_US + n * (KERNEL_US + GAP_US);
  return { n, eager, graph, speed: eager / graph };
}

function renderQuant(theme: Theme, L: number, k: number, o: number) {
  const c = theme.dataviz.categorical;
  const r = calc(L, k, o);
  const maxT = Math.max(r.eager, r.graph);
  const w = 470;
  const bar = (v: number) => Math.max(4, (v / maxT) * w);
  const compute = r.n * KERNEL_US;
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="每 token 前向耗时：eager 与 CUDA Graph 对比">
      {txt(theme, 16, 24, "每个 decode step 的前向耗时（示意）：" + L + " 层 × " + k + " kernel = " + r.n + " 次 launch", 14, "start", theme.text.primary)}
      {txt(theme, 16, 66, "Eager", 13, "start", theme.text.primary)}
      <rect x="120" y="50" width={bar(r.eager)} height="24" rx="3" fill={c[0]} fillOpacity={0.85} />
      <rect x="120" y="50" width={bar(compute)} height="24" rx="3" fill={c[2]} fillOpacity={0.9} />
      {txt(theme, 126 + bar(r.eager), 67, (r.eager / 1000).toFixed(2) + " ms", 12, "start", theme.text.primary)}
      {txt(theme, 16, 112, "CUDA Graph", 13, "start", theme.text.primary)}
      <rect x="120" y="96" width={bar(r.graph)} height="24" rx="3" fill={c[1]} fillOpacity={0.85} />
      <rect x="120" y="96" width={bar(compute)} height="24" rx="3" fill={c[2]} fillOpacity={0.9} />
      {txt(theme, 126 + bar(r.graph), 113, (r.graph / 1000).toFixed(2) + " ms", 12, "start", theme.text.primary)}
      <rect x="120" y="140" width="12" height="10" fill={c[2]} />
      {txt(theme, 138, 149, "纯 GPU 计算 " + (compute / 1000).toFixed(2) + " ms（每 kernel 3 µs）", 11)}
      <rect x="380" y="140" width="12" height="10" fill={c[0]} />
      {txt(theme, 398, 149, "launch / 调度开销与空泡", 11)}
      {txt(theme, 16, 180, "eager ≈ N×max(launch, kernel)；graph ≈ replay 20 µs + N×(kernel+0.5 µs)。量级直觉，实测请用 Nsight", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "graph", term: "CUDA Graph", meaning: "把一串 GPU 操作先录成一张「图」，以后一次提交整张图，而不是一个个提交。", why: "把 decode 每步上千次 kernel launch 压成一次 replay，消除 CPU 侧开销。" },
  { cat: "graph", term: "Kernel Launch 开销", meaning: "CPU 每让 GPU 跑一个函数（kernel）都要付的固定准备成本，含框架和驱动处理。", why: "单次只有微秒级，但 decode 每步要发上千次，batch 小时会成为主要瓶颈。" },
  { cat: "graph", term: "Stream Capture（流捕获）", meaning: "让 CUDA 流进入「录制模式」：期间提交的操作不执行，只被记进图里。", why: "PyTorch 的 torch.cuda.graph 就是用它把一次前向录下来。" },
  { cat: "graph", term: "Instantiate / Replay", meaning: "实例化：把图编译成可执行对象；回放：之后每次一键整图执行。", why: "实例化只做一次、较慢；replay 很快，成本在多次回放中摊薄。" },
  { cat: "graph", term: "静态 buffer（固定地址）", meaning: "图里记录的是内存地址，所以输入输出必须放在每次都相同的张量里，只改内容不换地址。", why: "每步先把新 token、位置等 copy_ 进静态输入，再 replay，再读静态输出。" },
  { cat: "graph", term: "分桶捕获 + padding", meaning: "按若干固定 batch 大小各录一张图，实际 batch 向上取整到最近的桶，多出的行用假数据填满。", why: "图要求形状固定，分桶是在灵活性和显存/启动时间之间的折中。" },
  { cat: "graph", term: "Piecewise CUDA Graph", meaning: "把模型按注意力层切开：其余部分入图，注意力等不兼容的算子留在图外照常执行。", why: "vLLM 用它兼容各种注意力后端与 prefill/混合 batch；FULL 模式则整段入图。" },
  { cat: "graph", term: "torch.compile", meaning: "PyTorch 的编译器，把 Python 模型代码转成优化过的计算图和融合后的 kernel。", why: "既减少 kernel 数量，又为分段入图提供切分点；mode=\"reduce-overhead\" 会自动用 CUDA Graph。" },
  { cat: "graph", term: "显存池（memory pool）", meaning: "捕获期间分配的显存由图私有池管理，回放时复用同一批地址。", why: "多张图可共享一个池以省显存，但这部分显存不能再给 KV Cache 用。" },
  { cat: "serve", term: "Decode / Prefill", meaning: "Prefill 一次处理整段提示词；Decode 之后每步每条序列只生成 1 个 token。", why: "Decode 单步计算量小、launch 占比大，最适合 CUDA Graph；prefill 形状多变且算力受限。" },
  { cat: "serve", term: "Continuous Batching", meaning: "每一步都可以有请求加入或退出 batch，而不是等整批跑完。", why: "导致 batch 大小每步都在变，所以需要分桶 + padding 才能命中预先录好的图。" },
  { cat: "serve", term: "Block Table（PagedAttention）", meaning: "记录每条序列的 KV Cache 存在哪些显存块的「页表」。", why: "以固定形状的静态张量放进图里，每步只原地改内容，图就能处理不断变化的序列。" },
  { cat: "serve", term: "NCCL / 自定义 All-Reduce", meaning: "多卡之间做张量求和等集合通信的库或算子。", why: "张量并行时通信 kernel 也要入图；NCCL 支持图捕获，自定义 All-Reduce 需预先注册图内缓冲区。" },
  { cat: "serve", term: "分离式推理（Disaggregated）", meaning: "把 prefill 和 decode 拆到不同硬件或实例上分别执行。", why: "Cerebras 与英伟达合作即用 GPU 做提示处理、Cerebras 生成输出 token。" },
  { cat: "news", term: "开放权重模型", meaning: "公开模型参数供下载、自部署和微调，但不一定公开训练数据与代码。", why: "亚马逊 Ergo、英伟达 Nemotron 4 都主打「美国造开放权重」，对冲对中国开源模型的监管不确定性。" },
  { cat: "news", term: "Amazon Bedrock", meaning: "亚马逊云上的托管大模型服务，客户通过统一 API 调用多家模型。", why: "OpenAI 的 Cyber 模型、Codex 与亚马逊 Ergo 都经此分发。" },
  { cat: "news", term: "SRAM 推理芯片", meaning: "把大量片上静态内存放在计算单元旁，减少反复读写外部显存的等待。", why: "亚马逊 Trainium3SR、Cerebras 都靠它追求更快的 token 输出。" },
  { cat: "news", term: "出口管制 / 芯片转运", meaning: "政府限制先进芯片出口到特定国家；转运指经第三方绕道流入受限地区。", why: "黄仁勋闭门问询的核心：英伟达芯片是否经 Megaspeed 流入中国。" },
  { cat: "news", term: "非物质文化遗产代表作名录", meaning: "联合国教科文组织认定的口头传统、技艺、节庆等「活态」文化遗产清单。", why: "「中餐」入选后，中国入选项目总数达 46 个，居世界第一。" },
  { cat: "news", term: "Slopaganda", meaning: "slop（AI 生成的低质内容）+ propaganda（宣传）的合成词。", why: "牛津 2026 年度词汇，反映生成式 AI 被用于大规模制造宣传内容。" },
  { cat: "news", term: "Steam 新品节（Next Fest）", meaning: "Steam 每年数次的未发售游戏试玩活动，是独立游戏获取愿望单的关键窗口。", why: "Valve 因投稿激增取消 2 月一届，Itch.io 随即宣布自办同期活动。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("eager");
  const [bsStr, setBsStr] = useState<BsStr>("13");
  const [lStr, setLStr] = useState<LStr>("32");
  const [kStr, setKStr] = useState<KStr>("12");
  const [oStr, setOStr] = useState<OStr>("8");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const L = Number(lStr);
  const k = Number(kStr);
  const o = Number(oStr);
  const q = calc(L, k, o);

  return (
    <Page
      title="每日资讯 · 2026-12-02"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 1 日上午至 12 月 2 日上午约 24 小时内五个领域的要闻，并用可交互的时间线与分桶示意讲解 CUDA Graph 如何消灭 decode 阶段的 kernel launch 开销。"
    >
      <Callout lead="今日主线" tone="info">
        re:Invent 上 OpenAI 与 AWS 深度绑定、亚马逊发布开放权重模型 Ergo，而 OpenAI 被曝 200 亿美元融资难产；黄仁勋就芯片转运与私生活风波接受国会闭门问询逾 8 小时。金正恩首次对华国事访问，霍尔木兹再传油轮触雷。巴菲特、迈克尔·凯恩同日辞世，「中餐」入选人类非遗。每日一学讲 CUDA Graph 如何消灭 decode 阶段的 kernel launch 开销。
      </Callout>

      <Metrics
        metrics={[
          { value: "> 8 小时", label: "黄仁勋国会闭门问询时长", detail: "美联社；The Hill 称逾 9 小时，周四还将出席参院听证" },
          { value: "$1 / $3", label: "亚马逊 Ergo 每百万 token 输入 / 输出价", detail: "据 CNBC 援引亚马逊价目表，Bedrock 上的定价" },
          { value: q.speed.toFixed(1) + "×", label: "当前参数下 CUDA Graph 的单步加速", detail: "随下方「量化直觉」的选择实时变化（示意）" },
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
            { label: "AI 每日一学：CUDA Graph", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI × AWS 扩大合作；亚马逊开放权重 Ergo；OpenAI 融资难产；英伟达 Nemotron 4 + Cerebras 分离式推理；DeepSeek 开源昇腾推理代码", "云厂商、芯片商都在抢「模型分发 + 推理」入口，开放权重成为新战场"],
              ["科技", "黄仁勋国会闭门问询；英伟达 × SpaceX 太空算力；加拿大政府遭 AI 辅助入侵；微软 Outlook 宕机或损失近 5 亿美元；韩国芯片出口暴增", "出口管制、AI 安全与云可靠性同时承压，存储/芯片周期仍在高位"],
              ["政治", "金正恩首次对华国事访问；伊方称三艘油轮在霍尔木兹附近触雷；以色列艾森科特组阁取得进展；特朗普称土耳其放弃 S-400；俄军白天大规模空袭基辅", "东北亚外交、海湾航运安全与中东权力格局都在变"],
              ["人文", "巴菲特辞世；迈克尔·凯恩辞世；「中餐」入选人类非遗；牛津年度词 Slopaganda；毛里塔尼亚近海移民船倾覆至少 224 人遇难", "一代投资与电影偶像谢幕，AI 生成内容进入大众语汇，移民危机仍在夺命"],
              ["游戏", "Itch.io 自办 2 月新游节；GTA6 吃掉 PS5/Xbox 四成以上游玩时长；《战争黎明4》创系列 Steam 纪录；Quantic Dream 重组波及《星战：日蚀》；LoL 转会窗大动作", "平台审核压力、超级大作挤压效应与工作室重组并存"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="云厂商、模型分发与推理硬件">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 与 AWS 在 re:Invent 扩大合作：Cyber 模型上 Bedrock，出资至多 2500 万美元云积分", detail: "合格客户可经 Daybreak 使用 GPT-6 Cyber 等安全模型做漏洞发现与渗透测试，GPT-6.2 Cyber 即将上线；双方还首次联合派驻前线部署工程师（FDE）。OpenAI 称其模型在 Bedrock 上不到 6 个月增长快于其他供应商——它正把 AWS 变成第二条企业分发渠道。", meta: "OpenAI 官网 · 2026-12-01（北京时间 12-02 凌晨）" },
              { lead: "02", title: "亚马逊发布开放权重模型 Ergo，主打软件工程与智能体，定价每百万 token 输入 1 美元、输出 3 美元", detail: "权重可在 Hugging Face 以免费许可下载并商用，Bedrock 上跑在 Trainium3，并测试搭配新 SRAM 芯片 Trainium3SR 的高速版。CNBC 指出，美国政府据报考虑限制或要求披露使用中国开源模型，客户需要「美国造」的开放权重替代品。", meta: "CNBC · 2026-12-01" },
              { lead: "03", title: "FT：OpenAI 200 亿美元融资迟迟未能完成，投资者对估值与现金需求的疑虑加深", detail: "据 FT 援引知情人士，Anthropic 上月 IPO 估值低于预期加大了 OpenAI 的压力；路透表示未能立即核实。一边是 AWS 合作扩张，一边是资本市场开始对 AI 巨头的烧钱速度投下问号。", meta: "FT（经路透 / CNA 转述）· 2026-12-01" },
              { lead: "04", title: "英伟达发布 Nemotron 4 开放模型家族；Cerebras 与英伟达达成「分离式推理」合作", detail: "Nemotron 4 分 Ultra、Super、Lightning 三档，面向智能体的 Super 预计 2027 年初率先推出。Cerebras 方案让 GPU 处理提示、Cerebras 系统生成输出 token，今年上线 Cerebras Cloud，消息令其股价盘中大涨约 26%。推理正按 prefill/decode 拆给不同硬件。", meta: "CNBC · 路透（CNA）· 2026-12-01" },
              { lead: "05", title: "DeepSeek 开源 DeepInfer 昇腾版生产级推理代码，已承接 V4.1 Flash 线上流量", detail: "官方数据：昇腾 950DT 机型上、平均 98K 输入长度时 P50 首字时延 277 ms、单流输出 138 tokens/s。完整开源推理栈降低了其他团队在国产算力上部署大模型的门槛。", meta: "IT之家 · 2026-12-01" },
            ]}
          />
          <LinkCards
            links={[
              { title: "OpenAI and AWS expand partnership at re:Invent", site: "OpenAI", href: "https://openai.com/index/openai-aws-reinvent-2026/" },
              { title: "Amazon releases open-weight AI model as potential China crackdown looms", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/aws-ergo-open-weight-ai-model.html" },
              { title: "OpenAI struggles to close $20 billion fundraise as investor doubts grow, FT reports", site: "CNA / Reuters", href: "https://www.channelnewsasia.com/business/openai-struggles-close-20-billion-fundraise-investor-doubts-grow-ft-reports-6595251" },
              { title: "Nvidia announces Nemotron 4 open models", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/nvidia-nemotron-4-open-models.html" },
              { title: "Cerebras shares surge on Nvidia tie-up to speed up AI agents", site: "CNA / Reuters", href: "https://www.channelnewsasia.com/business/cerebras-shares-jump-nvidia-tie-up-speed-up-ai-agents-6596321" },
              { title: "DeepSeek 开源生产级昇腾推理代码", site: "IT之家", href: "https://www.ithome.com/1/035/314.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片监管、太空算力、网络安全与云可靠性">
          <Rows
            rows={[
              { lead: "01", title: "黄仁勋接受众议院两委员会闭门问询逾 8 小时：称不认为 Alice Huang 是间谍、英伟达遵守出口管制", detail: "他在开场陈述中承认「个人生活犯了严重错误」，并称据其所知 Megaspeed 未把芯片转运中国。路透同日披露的内部记录显示，Megaspeed 在 2024–25 年涉及约 133 亿美元与英伟达相关的合同、押金和贷款（并非全部完成）。问询结果关系到英伟达对华业务与出口管制走向。", meta: "美联社 · CBS · The Hill · 路透（海峡时报）· 2026-12-01" },
              { lead: "02", title: "英伟达发布太空计算平台，与 SpaceX 共同设计面向轨道数据中心的 Kyber Galaxy", detail: "把 Vera Rubin NVL72 级算力做成可上天的紧凑设计，计划集成到 SpaceX 太阳能低轨卫星上，用于灾害响应、气候监测等地理空间分析。官方注明产品处于不同阶段，时间表可能变化。", meta: "英伟达新闻中心 · GTC 华盛顿 · 2026-12-01" },
              { lead: "03", title: "加拿大总理卡尼证实：黑客借助 AI 工具窃取部分政府数据，国防部等多部门网站下线", detail: "政府称入侵者为使用 AI 赋能工具的「恶意网络威胁行为者」，正采取补救措施并通知受影响方。这是国家级系统遭 AI 辅助攻击被官方确认的又一案例。", meta: "路透（海峡时报）· 2026-12-01" },
              { lead: "04", title: "微软高管：11 月 Outlook 近一天宕机或致收入损失近 5 亿美元，「我们让世界失望了」", detail: "微软商业业务 CEO 奥尔索夫称，事故将使 Microsoft 365 商业云营收增速降低 1–2 个百分点，低端估计也超 2 亿美元；微软股价当日收跌 2%。云服务可靠性正直接体现在财报上。", meta: "CNBC · 2026-12-01" },
              { lead: "05", title: "韩国 11 月出口创纪录达 1216 亿美元，半导体出口同比暴增 259%", detail: "半导体出口达 629.8 亿美元；1–11 月累计出口首破 1 万亿美元。AI 服务器带动的存储芯片周期仍在高位。", meta: "韩联社 · 2026-12-01" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Nvidia's Jensen Huang tells House panels he did not believe woman with whom he had affair was a spy", site: "AP", href: "https://apnews.com/article/nvidia-jensen-huang-alice-huang-trump-congress-2bce623a6511e031b82aa4da7e511f7e" },
              { title: "Jensen Huang defends Nvidia against national security claims at House briefing", site: "The Hill", href: "https://thehill.com/policy/technology/6252497-nvidia-ceo-jensen-huang-house-briefing/" },
              { title: "Megaspeed's US$13b in AI computing deals: What internal records reveal", site: "The Straits Times / Reuters", href: "https://www.straitstimes.com/business/megaspeeds-us13b-in-ai-computing-deals-what-internal-records-reveal" },
              { title: "NVIDIA Launches Vera Rubin NVL72 Space Computing Platform in Partnership With SpaceX", site: "NVIDIA", href: "https://nvidianews.nvidia.com/news/nvidia-launches-vera-rubin-nvl72-space-computing-platform-in-partnership-with-spacex" },
              { title: "Carney says hackers breached some Canadian government data", site: "The Straits Times / Reuters", href: "https://www.straitstimes.com/world/carney-says-hackers-breached-some-canadian-government-data" },
              { title: "Microsoft Outlook outage revenue impact", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/microsoft-outlook-outage-revenue-impact.html" },
              { title: "S. Korea's November exports hit record high", site: "Yonhap", href: "https://en.yna.co.kr/view/AEN20261201002852320" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="东北亚外交、海湾航运与中东、俄乌">
          <Rows
            rows={[
              { lead: "01", title: "习近平在北京为金正恩举行欢迎仪式并会谈，金正恩此行为首次对华国事访问", detail: "韩联社称这是 1982 年以来朝鲜领导人首次对华国事访问；据朝中社，金正恩表示要把朝中关系发展为「最特殊、最真诚、最持久的战略关系」。（启程消息见上期）", meta: "新华社（中新网）· 韩联社 · 2026-12-01" },
              { lead: "02", title: "伊朗革命卫队称第三艘油轮在霍尔木兹海峡附近触雷起火", detail: "伊方称三艘油轮均经其视为「未经授权」的航线驶离时触雷，未公布船名与伤亡；海事安全机构的通报未必与伊方说法一致。全球约五分之一石油经此海峡，航运与油价风险继续上升。", meta: "路透（海峡时报）· 2026-12-01" },
              { lead: "03", title: "以色列候任组阁人艾森科特与贝内特、拉皮德达成联合执政协议", detail: "艾森科特称将尽快向议会提交新政府，但目前签约党派仍未达到议会多数。若组阁成功，将终结内塔尼亚胡时代。", meta: "半岛电视台 · 2026-12-01" },
              { lead: "04", title: "特朗普称土耳其同意放弃俄制 S-400，美国将向其出售 F-35", detail: "美国 2019 年因 S-400 把土耳其移出 F-35 项目；同日美国与阿塞拜疆签署战略宪章。若落实，北约内部最大的军售裂痕之一将被修补。", meta: "半岛电视台 · 2026-12-01" },
              { lead: "05", title: "俄军罕见在白天对基辅发动大规模导弹与无人机袭击，至少 4 人遇难", detail: "住宅楼与医院受损，空袭期间全市桥梁一度封闭。白天袭击打破了以夜袭为主的模式，与黑海停火提议等外交动向形成反差。", meta: "《基辅独立报》· 2026-12-01" },
            ]}
          />
          <LinkCards
            links={[
              { title: "习近平同朝鲜劳动党总书记、国务委员长金正恩举行会谈", site: "中国新闻网", href: "https://www.chinanews.com.cn/gn/2026/12-01/10740723.shtml" },
              { title: "Iran says three tankers hit naval mines near the Strait of Hormuz", site: "The Straits Times / Reuters", href: "https://www.straitstimes.com/world/middle-east/iran-says-three-tankers-hit-naval-mines-near-the-strait-of-hormuz" },
              { title: "Israel's Eisenkot reaches coalition deal with Naftali Bennett, Yair Lapid", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/1/israels-eisenkot-reaches-coalition-deal-with-naftali-bennett-yair-lapid" },
              { title: "Trump says Turkiye will give up Russian defence system and get F-35s", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/1/trump-says-turkiye-will-give-up-russian-defense-system-and-get-f-35s" },
              { title: "Russian daytime attack on Kyiv", site: "The Kyiv Independent", href: "https://kyivindependent.com/fires-reported-at-warehouse-near-critical-infrastructure-in-kyiv-amid-russian-drone-attack/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="人物、文化遗产、语言与社会">
          <Rows
            rows={[
              { lead: "01", title: "「股神」沃伦·巴菲特去世，享年 96 岁", detail: "伯克希尔·哈撒韦宣布其于美东时间 12 月 1 日辞世。他执掌伯克希尔六十年，年复合回报近 20%、约为标普 500 的两倍；2006 年起承诺捐出 99% 财富，已捐出逾 600 亿美元。价值投资的标志性人物谢幕。", meta: "CNBC · 2026-12-01（北京时间 12-02 早）" },
              { lead: "02", title: "两届奥斯卡得主、英国影星迈克尔·凯恩去世，享年 93 岁", detail: "以《阿尔菲》《偷天换日》成名，在诺兰「黑暗骑士」三部曲中饰演管家阿尔弗雷德；家人称他在家人环绕中安详离世。", meta: "德国之声 · 2026-12-01" },
              { lead: "03", title: "「中餐」列入联合国教科文组织人类非物质文化遗产代表作名录", detail: "在厦门举行的保护非遗政府间委员会第 21 届常会上通过评审，中国入选项目增至 46 个，居世界第一。", meta: "中新社 · 2026-12-01" },
              { lead: "04", title: "牛津 2026 年度词汇揭晓：「Slopaganda」", detail: "指用生成式 AI 制作、在社交媒体广泛传播的低质宣传，使用频率同比增长 1300%，击败 doomerism、microdrama 等候选。", meta: "半岛电视台 · 2026-12-01" },
              { lead: "05", title: "驶往西班牙的移民船在毛里塔尼亚近海倾覆，至少 224 人遇难", detail: "塞内加尔地方官员向 BBC 表示船上 395 人、仅 171 人生还（早前报道人数较低，以最新为准）。大西洋航线仍是最致命的移民路线之一。", meta: "BBC · 2026-12-01" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Warren Buffett, the billionaire sage of investing, dies at age 96", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/warren-buffett-dies-at-age-96.html" },
              { title: "Oscar winner Michael Caine dies aged 93", site: "DW", href: "https://www.dw.com/en/oscar-winner-michael-caine-dies-aged-93/a-80110632" },
              { title: "「中餐」列入人类非遗代表作名录", site: "中国新闻网", href: "https://www.chinanews.com.cn/gn/2026/12-01/10740684.shtml" },
              { title: "'Slopaganda' wins Oxford word of the year amid rising fears of AI influence", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/1/slopaganda-wins-oxford-word-of-the-year-amid-rising-fears-of-ai-influence" },
              { title: "Migrant boat capsizes off Mauritania", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cqkg7d1z4yv1o" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="平台、销量、工作室与电竞转会">
          <Rows
            rows={[
              { lead: "01", title: "Itch.io 宣布 2027 年 2 月下旬自办未发售游戏节，要求附 AI 使用声明", detail: "投稿开放至 2 月 15 日，禁止低质、刷屏和批量投稿。前一天 Valve 以投稿激增、审核严重延误为由取消 2 月 Steam 新品节（12-01 消息）——独立游戏的曝光窗口正被重新分配。", meta: "The Verge · GamesIndustry.biz · 2026-12-01" },
              { lead: "02", title: "Circana：GTA6 发售周占美国 PS5 与全球 Xbox Series 游戏总时长逾 40%", detail: "其他游戏均未超过 7%；美国受追踪 PS5 玩家中 58% 玩过该作，人均 21.1 小时。超级大作对同期作品的「时间挤压」有了量化数据。", meta: "Eurogamer · 2026-12-01" },
              { lead: "03", title: "《战锤 40K：战争黎明 4》抢先体验在线峰值 42,992 人，创系列 Steam 纪录", detail: "正式版 12 月 3 日发售，指挥官版玩家已可提前游玩，峰值远超 2025 年《决定版》的 18,262 人。RTS 品类罕见的高光。", meta: "Eurogamer · 2026-12-01" },
              { lead: "04", title: "工会称网易旗下 Quantic Dream 重组波及《星球大战：日蚀》团队，约 100 人受影响", detail: "法国游戏工会 STJV 称《日蚀》与《Spellcasters Chronicles》团队有员工被裁；工作室称《日蚀》开发「按计划继续」。", meta: "GamesIndustry.biz · 2026-12-01" },
              { lead: "05", title: "LoL 转会窗：CoreJJ 携 Yeon 加盟 Cloud9，BrokenBlade 离开 G2 转投 Movistar KOI", detail: "2017 年世界冠军辅助 CoreJJ 结束在 TL 的八年；BrokenBlade 效力 G2 五年赢得 12 座奖杯后转投 LEC 决赛对手。北美、欧洲 2027 格局重洗。", meta: "Strafe · Inven Global · 2026-12-01" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Itch.io announces indie game festival after Steam Next Fest cancellation", site: "The Verge", href: "https://www.theverge.com/games/1048474/itch-io-indie-game-festival-steam-next-fest" },
              { title: "Valve cancels February 2027's Steam Next Fest", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/valve-cancels-february-2027s-steam-next-fest-to-address-delays-in-review-and-onboarding-processes" },
              { title: "GTA 6 accounted for over 40% of playtime on PS5 and Xbox Series X/S", site: "Eurogamer", href: "https://www.eurogamer.net/grand-theft-auto-6-40-percent-playtime-ps5-xbox-series-x-s" },
              { title: "Dawn of War 4 Steam launch is the series' biggest", site: "Eurogamer", href: "https://www.eurogamer.net/warhammer-40000-dawn-of-war-4-steam-launch-biggest" },
              { title: "Star Wars Eclipse staff reportedly affected by Quantic Dream restructuring", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/star-wars-eclipse-staff-reportedly-affected-by-quantic-dream-restructuring" },
              { title: "CoreJJ, Yeon and Frog join Cloud9 for the 2027 LCS season", site: "Strafe", href: "https://www.strafe.com/news/read/corejj-yeon-and-frog-join-cloud9-for-the-2027-lcs-season/" },
              { title: "BrokenBlade and Carzzy join Movistar KOI for 2027", site: "Inven Global", href: "https://www.invenglobal.com/articles/29340/brokenblade-and-carzzy-join-movistar-koi-for-2027" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：CUDA Graph——消灭 Decode 阶段的 Kernel Launch 开销" id="learn" caption="推理服务链路 · GPU 运行时层">
          <Section heading="① 在链路中的位置与核心瓶颈">
            {renderPipeline(theme)}
            <Text>Decode 每步每条序列只算 1 个 token，一个 32 层模型一步就要发出数百到上千个小 kernel。batch 小时 GPU 几微秒就跑完一个，CPU 却还在为下一个做准备——瓶颈从「算」变成了「发」。</Text>
          </Section>

          <Section heading="交互：Eager 逐个 launch vs Graph 一次 replay" caption="切换前后对比；时长为示意">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "eager", label: "Eager（优化前）" },
                { value: "graph", label: "CUDA Graph（优化后）" },
              ]}
            />
            {renderTimeline(theme, mode)}
          </Section>

          <Section heading="② 底层机制与数据流转">
            <Steps
              steps={[
                { title: "Warmup：先 eager 跑几次", detail: "让 cuBLAS 选好算法、分配好工作区，避免把一次性初始化录进图里。PyTorch 要求在侧流上做 warmup。" },
                { title: "Capture：流进入录制模式", detail: "在 torch.cuda.graph 上下文里跑一遍前向：kernel 不执行，只连同参数和内存地址被记进图；分配的显存来自图私有显存池。" },
                { title: "Instantiate：编译为可执行图", detail: "cudaGraphInstantiate 把图变成 graphExec，参数校验与调度准备一次做完，此后可反复 launch。" },
                { title: "分桶：每个 batch 大小录一张", detail: "图里形状固定，服务启动时按 1、2、4、8、16…到上限各录一张；vLLM 用 BatchDescriptor（token 数、请求数、是否 uniform）作为分发键。" },
                { title: "每步：copy_ 进静态输入 → replay → 读静态输出", detail: "新 token id、位置、slot mapping、序列长度和 block table 都写入固定地址张量（只改值不换地址）；不足的行用 padding 填满。replay 后从静态 logits 张量取结果去采样。" },
                { title: "Piecewise 与 FULL", detail: "torch.compile 在注意力处切开，其余段落入图、注意力留在图外（PIECEWISE），兼容混合/prefill batch；纯 decode batch 则整段入图（FULL）。vLLM 当前默认 FULL_AND_PIECEWISE，按每步 batch 组成自动分发。" },
              ]}
            />
          </Section>

          <Section heading="交互：分桶捕获与 padding" caption="选择本步实际 batch 大小，看会命中哪张图（桶配置为示意）">
            <Segmented
              value={bsStr}
              onChange={setBsStr}
              options={[
                { value: "3", label: "batch = 3" },
                { value: "13", label: "batch = 13" },
                { value: "27", label: "batch = 27" },
                { value: "70", label: "batch = 70" },
              ]}
            />
            {renderBuckets(theme, Number(bsStr))}
          </Section>

          <Section heading="③ 量化直觉：调参数看每 token 开销" caption="全部为示意数字：单 kernel 3 µs，graph replay 20 µs，图内间隙 0.5 µs">
            <Segmented value={lStr} onChange={setLStr} options={[{ value: "32", label: "32 层" }, { value: "64", label: "64 层" }, { value: "80", label: "80 层" }]} />
            <Segmented value={kStr} onChange={setKStr} options={[{ value: "8", label: "每层 8 kernel" }, { value: "12", label: "每层 12 kernel" }, { value: "16", label: "每层 16 kernel" }]} />
            <Segmented value={oStr} onChange={setOStr} options={[{ value: "4", label: "launch 4 µs" }, { value: "8", label: "launch 8 µs" }, { value: "15", label: "launch 15 µs（含 Python）" }]} />
            {renderQuant(theme, L, k, o)}
            <Metrics
              metrics={[
                { value: String(q.n), label: "每步 kernel 数", detail: "层数 × 每层 kernel 数（示意）" },
                { value: (q.eager / 1000).toFixed(2) + " → " + (q.graph / 1000).toFixed(2) + " ms", label: "每步前向耗时 eager → graph", detail: "示意；batch 越大单 kernel 越长，收益越小" },
                { value: Math.round(1e6 / q.eager) + " → " + Math.round(1e6 / q.graph), label: "单序列 tokens/s（仅前向）", detail: "示意，不含采样与调度" },
              ]}
            />
            <Text>直觉：只要 launch 开销大于单 kernel 时间，eager 的每步耗时就由 CPU 决定；graph 把它压回接近纯计算时间。batch 变大、kernel 变长后两者趋近——所以收益集中在小 batch、低延迟的 decode。</Text>
          </Section>

          <Section heading="④ 真实代价与适用边界">
            <Rows
              rows={[
                { lead: "显存", title: "每张图都占显存，挤占 KV Cache", detail: "图私有池里的中间张量地址被「钉住」；桶越多占用越大。常见做法是多张图共享一个显存池，并限制最大捕获 batch。" },
                { lead: "启动", title: "捕获要时间，桶越多启动越慢", detail: "每个桶都要 warmup + capture + instantiate。调试或冷启动敏感时可关闭（如 vLLM 的 enforce_eager）。" },
                { lead: "动态性", title: "形状、地址、控制流都必须固定", detail: "图里不能有 CPU 同步（.item()）、数据相关分支或动态形状；需要改成静态形状 + mask，否则只能把这部分留在图外。" },
                { lead: "Prefill", title: "prefill 基本不靠它", detail: "token 数变化大、难分桶，而且单 kernel 长、本就是算力瓶颈，launch 占比小；piecewise 模式能覆盖部分非注意力算子。" },
                { lead: "多卡", title: "通信也要入图", detail: "NCCL 支持图捕获，可把 All-Reduce 一起录进去并让各卡节奏更一致；自定义 All-Reduce 需预先注册图内缓冲区地址。" },
                { lead: "调度", title: "图只省 GPU 侧提交，不省调度器", detail: "continuous batching 的调度、采样、detokenize 仍在 CPU 上；这部分还要靠异步调度、与 GPU 重叠来消化。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "vLLM 设计文档：CUDA Graphs（cudagraph_mode、BatchDescriptor、Piecewise/FULL）", site: "vLLM Docs", href: "https://docs.vllm.ai/en/latest/design/cuda_graphs.html" },
                { title: "Accelerating PyTorch with CUDA Graphs（stream capture、静态输入输出、NCCL 入图）", site: "PyTorch Blog", href: "https://pytorch.org/blog/accelerating-pytorch-with-cuda-graphs/" },
                { title: "CUDA Programming Guide（CUDA Graphs 章节）", site: "NVIDIA", href: "https://docs.nvidia.com/cuda/cuda-c-programming-guide/index.html" },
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
              { value: "graph", label: "CUDA Graph 机制" },
              { value: "serve", label: "推理服务" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
