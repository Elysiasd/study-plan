import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "nosplit" | "split";
type Case = "small" | "large";
type Batch = "b1" | "b8";
type GlossCat = "all" | "kernel" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "Decode 步", s: "每个请求生成 1 个新 token", k: 4 },
    { t: "投影得到 q", s: "每个注意力头 1 个查询向量", k: 4 },
    { t: "解码注意力 kernel", s: "q 要和全部历史 K、V 做注意力", k: 0 },
    { t: "输出 o → 后续层", s: "再进入下一个 token 的生成", k: 4 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 290" role="img" aria-label="解码注意力在推理链路中的位置：每个 Decode 步都要读一遍完整的 KV Cache">
      {txt(theme, 16, 22, "推理服务链路中的一个 Decode 步（每一层都要经过这里）", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = 16 + i * 176;
        const hot = i === 2;
        return (
          <g key={b.t}>
            <rect x={x} y="36" width="156" height="62" rx="8" fill={c[b.k]} fillOpacity={hot ? 0.32 : 0.14} stroke={c[b.k]} strokeWidth={hot ? 2 : 1} />
            {txt(theme, x + 78, 61, b.t, 12.5, "middle", theme.text.primary)}
            {txt(theme, x + 78, 81, b.s, 9.5, "middle")}
            {i < 3 ? <line x1={x + 156} y1="67" x2={x + 176} y2="67" stroke={theme.text.tertiary} strokeWidth="1.5" /> : null}
          </g>
        );
      })}
      <rect x="368" y="118" width="156" height="44" rx="8" fill={c[1]} fillOpacity={0.18} stroke={c[1]} />
      {txt(theme, 446, 137, "KV Cache（HBM）", 12, "middle", theme.text.primary)}
      {txt(theme, 446, 153, "长度随上下文增长", 9.5, "middle")}
      <line x1="446" y1="118" x2="446" y2="100" stroke={c[1]} strokeWidth="1.5" />
      {txt(theme, 456, 112, "每步整段读取", 9.5, "start")}
      {txt(theme, 16, 196, "核心瓶颈：并行度不足，而不是算力不足", 13, "start", theme.text.primary)}
      <rect x="16" y="208" width="336" height="68" rx="8" fill={c[0]} fillOpacity={0.12} stroke={c[0]} />
      {txt(theme, 28, 230, "FlashAttention 的并行维度", 12, "start", theme.text.primary)}
      {txt(theme, 28, 250, "只沿 batch × KV 头 × 查询块并行", 10.5)}
      {txt(theme, 28, 266, "Decode 时查询长度 = 1", 10.5)}
      <rect x="368" y="208" width="336" height="68" rx="8" fill={c[3]} fillOpacity={0.12} stroke={c[3]} />
      {txt(theme, 380, 230, "结果", 12, "start", theme.text.primary)}
      {txt(theme, 380, 250, "batch 小时只有少数线程块在跑", 10.5)}
      {txt(theme, 380, 266, "博客称 batch=1 时 GPU 利用率不到 1%", 10.5)}
    </svg>
  );
}

// ---------- ② 不切分 vs 切分 ----------
function renderSM(theme: Theme, mode: Mode, cs: Case) {
  const c = theme.dataviz.categorical;
  const B = cs === "small" ? 1 : 4;
  const H = 8;
  const S = mode === "split" ? (cs === "small" ? 16 : 4) : 1;
  const blocks = B * H * S;
  const waves = Math.ceil(blocks / 108);
  const cols = 12;
  const rows = 9;
  const cell = 20;
  const gx = 392;
  const gy = 58;
  const splits = S;
  const chunk = Math.round((cs === "small" ? 65536 : 8192) / splits);
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="解码注意力线程块在 GPU 流式多处理器上的占用对比">
      {txt(theme, 16, 22, "左：KV 序列怎么分给线程块　右：A100 的 108 个 SM（示意）", 12.5, "start", theme.text.primary)}
      {/* KV bar */}
      {txt(theme, 16, 56, "一个请求的 KV Cache：" + (cs === "small" ? "64k" : "8k") + " token", 11, "start", theme.text.primary)}
      {Array.from({ length: splits }).map((_, i) => (
        <g key={"s" + i}>
          <rect x={16 + i * (330 / splits)} y="66" width={330 / splits - 2} height="28" rx="3" fill={c[i % 3]} fillOpacity={0.7} />
        </g>
      ))}
      {txt(theme, 16, 114, mode === "split" ? "切成 " + splits + " 段，每段约 " + chunk + " 个 token，各段并行" : "整段交给 1 个线程块，从头到尾顺序扫描", 10.5)}
      {/* block count */}
      <rect x="16" y="132" width="330" height="120" rx="8" fill="none" stroke={theme.border.default} />
      {txt(theme, 28, 156, "线程块数 = batch × KV 头 × 切分数", 11.5, "start", theme.text.primary)}
      {txt(theme, 28, 182, B + " × " + H + " × " + S + " = " + blocks + " 个线程块", 13, "start", theme.text.primary)}
      {txt(theme, 28, 206, "A100 有 108 个 SM → 需要 " + waves + " 波", 11)}
      {txt(theme, 28, 228, blocks < 108 ? "第一波只有 " + blocks + " 个 SM 有活干" : "SM 基本被占满", 11)}
      {/* SM grid */}
      {Array.from({ length: rows * cols }).map((_, i) => {
        const busy = i < Math.min(blocks, 108);
        const x = gx + (i % cols) * (cell + 4);
        const y = gy + Math.floor(i / cols) * (cell + 4);
        return <rect key={"g" + i} x={x} y={y} width={cell} height={cell} rx="3" fill={busy ? c[0] : theme.border.subtle} fillOpacity={busy ? 0.8 : 0.7} />;
      })}
      <rect x={gx} y="282" width="14" height="12" rx="3" fill={c[0]} fillOpacity={0.8} />
      {txt(theme, gx + 20, 292, "有线程块在运行的 SM", 10.5)}
      <rect x={gx + 150} y="282" width="14" height="12" rx="3" fill={theme.border.subtle} />
      {txt(theme, gx + 170, 292, "空闲 SM", 10.5)}
      {txt(theme, 16, 292, "示意：假设每张卡 8 个 KV 头、每波每个 SM 跑 1 个线程块。", 10, "start", theme.text.tertiary)}
      {txt(theme, 16, 312, "真实 kernel 每个 SM 可同时驻留多个线程块，切分数由启发式决定。", 10, "start", theme.text.tertiary)}
    </svg>
  );
}

// ---------- ③ 数据流转 ----------
function renderFlow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const steps = [
    { n: "❶", t: "切分（零拷贝）", s1: "KV 块只是原张量的视图，", s2: "不做任何数据搬运", k: 4 },
    { n: "❷", t: "各段并行算局部注意力", s1: "每段在片上做在线 softmax，", s2: "输出局部结果 Oᵢ 和 LSEᵢ", k: 0 },
    { n: "❸", t: "写入中间缓冲", s1: "每段每头：Oᵢ（维度 d）", s2: "+ 1 个标量 LSEᵢ", k: 1 },
    { n: "❹", t: "归并 kernel", s1: "以全局最大 LSE 为基准，", s2: "按 exp(LSEᵢ − LSE) 给各段加权", k: 2 },
    { n: "❺", t: "得到正确输出 o", s1: "与整段一次算出的结果等价，", s2: "再进入后续层", k: 2 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="Flash-Decoding 三步流程与数据流转">
      {steps.map((p, i) => {
        const x = 16 + i * 140;
        return (
          <g key={p.n}>
            <rect x={x} y="16" width="128" height="96" rx="8" fill={c[p.k]} fillOpacity={0.14} stroke={c[p.k]} />
            {txt(theme, x + 10, 40, p.n + " " + p.t, 11, "start", theme.text.primary)}
            {txt(theme, x + 10, 66, p.s1, 9)}
            {txt(theme, x + 10, 84, p.s2, 9)}
            {i < 4 ? <line x1={x + 128} y1="64" x2={x + 140} y2="64" stroke={theme.text.tertiary} strokeWidth="1.5" /> : null}
          </g>
        );
      })}
      <rect x="16" y="132" width="688" height="180" rx="8" fill="none" stroke={theme.border.default} />
      {txt(theme, 28, 156, "为什么能拆开再合并：softmax 可以分块计算", 12.5, "start", theme.text.primary)}
      {[0, 1, 2, 3].map((i) => (
        <g key={"p" + i}>
          <rect x={28 + i * 120} y="172" width="104" height="44" rx="6" fill={c[i % 3]} fillOpacity={0.55} />
          {txt(theme, 80 + i * 120, 190, "第 " + (i + 1) + " 段", 10.5, "middle", theme.text.primary)}
          {txt(theme, 80 + i * 120, 206, "O" + (i + 1) + "，LSE" + (i + 1), 10, "middle", theme.text.primary)}
          <line x1={80 + i * 120} y1="216" x2={80 + i * 120} y2="240" stroke={theme.text.tertiary} strokeWidth="1.2" />
        </g>
      ))}
      <path d="M 80 240 L 440 240" stroke={theme.text.tertiary} strokeWidth="1.2" />
      <line x1="260" y1="240" x2="260" y2="252" stroke={theme.text.tertiary} strokeWidth="1.2" />
      <rect x="160" y="252" width="200" height="40" rx="6" fill={c[2]} fillOpacity={0.25} stroke={c[2]} />
      {txt(theme, 260, 277, "加权归并 → o", 12, "middle", theme.text.primary)}
      {txt(theme, 392, 262, "LSEᵢ = log Σ exp(分数)，记录这一段", 10)}
      {txt(theme, 392, 278, "softmax 的「总量」，用来恢复各段权重", 10)}
    </svg>
  );
}

// ---------- ④ 微基准 ----------
const MICRO = [
  { l: "B=1，64k", eager: 1335.6, fa: 2300.6, fd: 64.4 },
  { l: "B=1，128k", eager: 2664, fa: 4592.2, fd: 106.6 },
  { l: "B=2，32k", eager: 3224.1, fa: 1156.1, fd: 60.3 },
  { l: "B=8，8k", eager: 3173.1, fa: 529.2, fd: 56.4 },
];

function renderMicro(theme: Theme, batch: Batch) {
  const c = theme.dataviz.categorical;
  const rows = batch === "b1" ? MICRO.slice(0, 2) : MICRO.slice(2);
  const max = Math.log10(5000);
  const x0 = 150;
  const w = 440;
  const series = [
    { k: "eager" as const, name: "PyTorch Eager", ci: 4 },
    { k: "fa" as const, name: "FlashAttention v2", ci: 1 },
    { k: "fd" as const, name: "Flash-Decoding", ci: 0 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 260" role="img" aria-label="解码注意力微基准耗时对比，对数刻度">
      {txt(theme, 16, 20, "A100，f16，16 个查询头 × 128 维，2 个 KV 头（对数刻度，单位 μs）", 12, "start", theme.text.primary)}
      {series.map((s, i) => (
        <g key={s.name}>
          <rect x={16 + i * 170} y="32" width="12" height="12" rx="3" fill={c[s.ci]} fillOpacity={0.8} />
          {txt(theme, 34 + i * 170, 42, s.name, 10.5)}
        </g>
      ))}
      {rows.map((r, ri) => (
        <g key={r.l}>
          {txt(theme, 16, 78 + ri * 92, r.l, 12, "start", theme.text.primary)}
          {series.map((s, si) => {
            const v = r[s.k];
            const bw = (Math.log10(v) / max) * w;
            const y = 58 + ri * 92 + si * 24;
            return (
              <g key={s.k}>
                <rect x={x0} y={y} width={Math.max(bw, 2)} height="18" rx="3" fill={c[s.ci]} fillOpacity={0.8} />
                {txt(theme, x0 + bw + 6, y + 13, v.toFixed(1), 10.5, "start", theme.text.primary)}
              </g>
            );
          })}
        </g>
      ))}
      {txt(theme, 16, 250, "来源：PyTorch 博客微基准表。B=1、64k 时 Flash-Decoding 比 FA v2 快约 36 倍；博客称注意力最多快约 50 倍。", 10, "start", theme.text.tertiary)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "kernel", term: "Decode（解码）", meaning: "模型一次只生成一个新 token 的阶段，每个请求每步只有 1 个查询。", why: "查询太少，注意力 kernel 很难把 GPU 填满。" },
  { cat: "kernel", term: "KV Cache", meaning: "把历史 token 算过的键（K）和值（V）存下来，避免每步重算。", why: "每个 Decode 步的注意力都要把它整段读一遍。" },
  { cat: "kernel", term: "SM（流式多处理器）", meaning: "GPU 里独立执行线程块的计算单元，A100 有 108 个。", why: "并行的线程块少于 SM 数时，大量 SM 空闲。" },
  { cat: "kernel", term: "Split-KV", meaning: "把 KV 序列沿长度方向切成多段，交给不同线程块并行计算。", why: "Flash-Decoding 新增的并行维度，用来补足 batch 小时的并行度。" },
  { cat: "kernel", term: "LSE（log-sum-exp）", meaning: "一段注意力分数的 log Σ exp，相当于这段 softmax 的归一化「总量」。", why: "归并时用它恢复各段在整体 softmax 中的权重。" },
  { cat: "kernel", term: "在线 softmax", meaning: "边扫描边维护当前最大值和加权和，不必先存下全部分数。", why: "段内计算不落中间矩阵到 HBM，也让分段合并成为可能。" },
  { cat: "kernel", term: "GQA（分组查询注意力）", meaning: "多个查询头共享一组 K、V 头。", why: "KV 头更少，batch × KV 头的并行度更低，更需要沿 KV 切分。" },
  { cat: "kernel", term: "num_splits", meaning: "FlashAttention 接口里控制切分数的参数：0 表示自动选择。", why: "启发式在占用率和额外读写之间取平衡。" },
  { cat: "kernel", term: "统一最大值 ϕ", meaning: "FlashDecoding++ 用一个预先统计的常数代替各段真实最大值。", why: "各段无需等待同步即可独立计算，但要防溢出并准备回退。" },
  { cat: "kernel", term: "DCP（解码上下文并行）", meaning: "把一条长 KV 按序列切到多张 GPU 上，各卡算局部结果后用 LSE 合并。", why: "Split-KV 思路从单卡线程块扩展到多卡。" },
  { cat: "news", term: "模型权重", meaning: "训练得到的神经网络参数文件，决定模型如何计算。", why: "英国上诉法院认定电子传输的权重不是版权法中的有形「物品」。" },
  { cat: "news", term: "二次侵权", meaning: "进口、持有或销售侵权复制品等行为，通常要求行为人知情或应知。", why: "Getty 案的争议焦点是下载的模型权重是否属于这类「物品」。" },
  { cat: "news", term: "激酶组（kinome）", meaning: "细胞中所有激酶的总称；激酶通过给蛋白加磷酸基团来开关信号。", why: "AlphaFold Kinome 预测哪个激酶修饰哪个位点。" },
  { cat: "news", term: "战争权力决议", meaning: "美国国会用来要求总统停止未经国会授权的军事行动的决议。", why: "众议院第四次通过要求结束对伊朗战争的决议。" },
  { cat: "news", term: "弹劾", meaning: "立法机关对公职人员提出的罢免程序，韩国由宪法法院最终裁决。", why: "韩国国会首次通过对大法院院长的弹劾案，其职务随即停止。" },
  { cat: "news", term: "新云厂商（neocloud）", meaning: "专门出租 GPU 算力的云服务商，常靠大量举债建设数据中心。", why: "Nscale 因融资未落实暂停数据中心施工，引发市场对 AI 基建资金的担忧。" },
  { cat: "news", term: "核心 CPI", meaning: "剔除食品和能源价格后的居民消费价格指数。", why: "美国 11 月核心 CPI 同比 2.9%，显示通胀压力仍在。" },
  { cat: "news", term: "量子纠缠", meaning: "两个粒子只能作为一个整体描述，单独测量结果随机，但两者结果总是相关。", why: "研究首次让自由电子与它发出的光子处于纠缠态。" },
  { cat: "news", term: "二硫键", meaning: "两个硫原子之间可断开、可重新连接的化学键。", why: "「动态塑料」靠它在二氧化碳作用下拆回小分子原料。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("split");
  const [cs, setCs] = useState<Case>("small");
  const [batch, setBatch] = useState<Batch>("b1");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-12-11"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 12 月 10 日上午至 12 月 11 日上午约 24 小时内五个领域的要闻，并用 SM 占用对比图讲解 Flash-Decoding（Split-KV 解码注意力）。"
    >
      <Callout lead="今日主线" tone="info">
        Anthropic 的主动式智能体 Claude Duet 结束研究预览，向 150 多个国家开放；英国上诉法院驳回 Getty 对 Stability AI 的上诉。科技方面，黄仁勋 10 天内第三次赴国会，出席众院情报委员会闭门听证；Nscale 因融资问题暂停 Anthropic 数据中心施工。中央经济工作会议部署 2027 年经济工作，美股三大指数均跌约 3%。人文方面，自由电子与光子首次实现量子纠缠；游戏方面，腾讯向育碧追加投资 4.48 亿欧元。「AI 每日一学」讲 Flash-Decoding。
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
            { label: "AI 每日一学：Flash-Decoding", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "Claude Duet 全面开放；Getty 英国上诉败诉；AlphaFold Kinome；Gemini Transcribe 1；DeepSeek 据报拟上海 IPO", "主动式智能体进入普及阶段；AI 版权判例明确但仍有空白；AI for Science 扩展"],
              ["科技", "黄仁勋再赴国会闭门听证；台积电 11 月营收增 63.5%；Nscale 暂停数据中心施工；多州失业救济系统遭攻击", "芯片出口合规压力上升；AI 基建融资风险暴露"],
              ["政治", "中央经济工作会议；美股大跌；美众议院第四次通过伊朗战争权力决议；韩国国会弹劾大法院院长", "明年中国宏观政策定调；通胀与 AI 融资担忧冲击市场"],
              ["人文", "自由电子与光子量子纠缠；Anne Carson 领诺贝尔文学奖；谷建芬起诉抖音；华东理工动态塑料", "量子成像新可能；AI 翻唱版权争议升级"],
              ["游戏", "腾讯追加投资育碧；《旧共和国武士》重制版泄露；《雷顿教授》首日 50 万份；《Control Resonant》1.5 更新", "育碧债务压力下的资本动作；经典 IP 回归"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "Anthropic 的 Claude Duet 结束研究预览，向 150 多个国家开放", detail: "主动式工作智能体 Claude Duet 取消候补名单，Pro、Max、Ultra、Team 订阅用户可在 iOS、Android、Mac 和网页端使用，欧洲经济区、英国、瑞士暂不支持。Anthropic 称它现在能自己完成更多步骤，请求批准的次数比之前少约三分之一，付款、删除等高风险操作仍会先询问。", meta: "Anthropic 更新日志 · 9to5Mac · 2026-12-10" },
              { lead: "02", title: "英国上诉法院驳回 Getty 对 Stability AI 的上诉，认定电子传输的模型权重不是侵权「物品」", detail: "法院一致认为，英国版权法中关于进口、交易侵权复制品的规定只针对有形「物品」，下载的 Stable Diffusion 权重不属于此类。Getty 也认可权重本身没有存储其作品的复制件。判决未涉及「向公众传播」等其他理论，因此不是对 AI 训练的全面裁定。", meta: "英国法院判决原文 · Unite.AI · 2026-12-10" },
              { lead: "03", title: "Google DeepMind 发布 AlphaFold Kinome，预测激酶修饰蛋白质的位点", detail: "模型基于 AlphaFold 3，把激酶、全长目标蛋白和辅因子放在一起做三维建模。DeepMind 与 EMBL-EBI 在 AlphaFold Database 公开了人类和五种模式生物共 1.5 亿多条预测。DeepMind 称，超过 95% 的已知磷酸化位点至今不知道由哪个激酶负责。", meta: "Google DeepMind · EMBL · 2026-12-10" },
              { lead: "04", title: "Google 发布 Gemini Transcribe 1 和 Gemini Transcribe Live 1 语音转写模型", detail: "批量版可处理最长 8 小时的录音，提供逐词时间戳和多说话人区分；实时版面向语音智能体和 8kHz 电话音质，支持 88 种语言。两者最多可加入 1000 个自定义术语，已在 Google AI Studio 和 Gemini API 开放。", meta: "Google 官方博客 · The Verge · 2026-12-10" },
              { lead: "05", title: "据报 DeepSeek 拟在上海科创板 IPO，目标估值约 2500 亿美元", detail: "知情人士称，DeepSeek 目标在明年 2 月初前提交上市文件，估值约为 10 月融资后估值（超过 900 亿美元）的近三倍。消息尚未得到公司证实。", meta: "南华早报 · 2026-12-10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Claude Duet is out of research preview", site: "Anthropic", href: "https://claude.com/changelog/claude-duet-out-of-research-preview" },
              { title: "Claude Duet drops waitlist, expands to more than 150 countries", site: "9to5Mac", href: "https://9to5mac.com/2026/12/10/claude-duet-drops-waitlist-expands-to-more-than-150-countries/" },
              { title: "Getty Images (US) Inc & Ors v Stability AI Limited [2026] EWCA Civ 1599", site: "Find Case Law", href: "https://caselaw.nationalarchives.gov.uk/ewca/civ/2026/1599" },
              { title: "Getty Images Loses UK Copyright Appeal Over Model Weights", site: "Unite.AI", href: "https://www.unite.ai/getty-images-loses-uk-copyright-appeal-over-model-weights/" },
              { title: "AlphaFold Kinome: Mapping the internal wiring of the cell", site: "Google DeepMind", href: "https://deepmind.google/blog/alphafold-kinome-mapping-the-internal-wiring-of-the-cell/" },
              { title: "Gemini Transcribe 1: Higher-accuracy AI speech-to-text", site: "Google", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-transcribe-1/" },
              { title: "Chinese AI champion DeepSeek said to target US$250 billion valuation in Shanghai IPO", site: "South China Morning Post", href: "https://www.scmp.com/tech/article/3377612/chinese-ai-champion-deepseek-said-target-us250-billion-valuation-shanghai-ipo" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "黄仁勋 10 天内第三次赴国会，出席众议院情报委员会闭门听证", detail: "黄仁勋会前发表声明，承认为婚外情等问题道歉，称其反映出在安全问题上判断欠佳。英伟达把首席安全官提升到高管层，并计划对区域性云服务商采用「端到端合规」模式：系统在整个使用期内归英伟达所有，用 Fleet Intelligence 追踪 GPU 位置。这是昨天英伟达出口合规披露的后续进展。", meta: "香港01 · 2026-12-11" },
              { lead: "02", title: "台积电 11 月营收约 5619 亿新台币，同比增长 63.5%", detail: "环比下降 4.3%；1 至 11 月累计营收约 5.05 万亿新台币，同比增长 45.3%。先进制程需求仍是主要支撑。", meta: "台积电 · 2026-12-10" },
              { lead: "03", title: "Nscale 因融资未落实，暂停建设为 Anthropic 服务的西弗吉尼亚数据中心", detail: "这家获英伟达支持的英国公司称将「有序缩减」施工，以便处理项目融资，预计 2027 年第一季度融资完成后复工。Anthropic 8 月曾表示将在该站点投入最高 450 亿美元。此事加剧了市场对 AI 基建融资的担忧。", meta: "The Guardian · 2026-12-10" },
              { lead: "04", title: "多个美国州的失业救济系统遭疑似有 AI 参与的攻击，联邦展开刑事调查", detail: "堪萨斯、马里兰、密苏里、新泽西、宾夕法尼亚、得州、犹他、威斯康星等州的门户离线。美国劳工部确认正在进行刑事调查；有知情网络安全人士称部分甚至全部攻击有 AI 工具参与。", meta: "CNN · 2026-12-10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "黃仁勳再赴國會閉門作證 發聲明為婚外情致歉、承諾嚴控晶片", site: "香港01", href: "https://www.hk01.com/即時國際/60420631/黃仁勳再赴國會閉門作證-發聲明為婚外情致歉-承諾嚴控晶片" },
              { title: "台積公司2026年11月營收報告", site: "台积电", href: "https://pr.tsmc.com/chinese/news/3361" },
              { title: "UK firm Nscale halts work on Anthropic datacentre amid financing pressures", site: "The Guardian", href: "https://www.theguardian.com/business/2026/dec/10/uk-nscale-halts-work-anthropic-datacentre-financing" },
              { title: "Criminal investigation underway after apparent AI-involved attack shuts down several state unemployment systems", site: "CNN", href: "https://www.cnn.com/2026/12/09/us/ai-attacks-us-unemployment-intl-hnk" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "中央经济工作会议部署 2027 年经济工作", detail: "会议 12 月 9 日至 10 日在北京举行，提出把握六个重大问题，包括培育和激发内需潜力、推动经济转型发展。会议要求实施适度宽松的货币政策，综合运用降准降息等工具；深入推进「人工智能+」行动，并加强对人工智能就业影响的监测评估。", meta: "中国政府网 · 新华社 · 澎湃新闻 · 2026-12-10" },
              { lead: "02", title: "美股三大指数 12 月 10 日均跌约 3%，道指创 11 月 5 日以来最差单日", detail: "道指跌 3.13%，收于 49148.59 点；标普 500 跌 2.91%，纳指跌 3.03%。CNBC 将下跌归因于 AI 基建担忧和通胀粘性：Nscale 暂停施工拖累相关股票，英伟达跌超 5%，AMD 和英特尔各跌约 7%。同日公布的美国 11 月 CPI 同比 3.7%，核心 CPI 同比 2.9%。", meta: "CNBC · 2026-12-10（美东）" },
              { lead: "03", title: "美国众议院第四次通过要求结束伊朗战争的战争权力决议", detail: "共和党众议员 Massie 提出的决议以 213 比 208 通过，民主党全部赞成，另有 4 名共和党人支持。此前已有一次同类决议在参议院通过，但特朗普未予理会，这次表决很可能只是象征性谴责。", meta: "The Guardian · CBS · 2026-12-10（美东）" },
              { lead: "04", title: "韩国国会首次通过对大法院院长曺喜大的弹劾案", detail: "180 张投票中 169 票赞成，国民力量党抵制投票。曺喜大随即停职，宪法法院须在收到案件后 180 天内裁决是否罢免。", meta: "Korea Times · 2026-12-10" },
              { lead: "05", title: "冯德莱恩表示不再寻求第三任欧盟委员会主席", detail: "她在布鲁塞尔确认执政十年后「是时候继续前行」，现任期将于 2029 年结束。", meta: "POLITICO · 2026-12-10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "中央经济工作会议在北京举行", site: "中国政府网", href: "https://www.gov.cn/yaowen/liebiao/202612/content_7088335.htm" },
              { title: "中央经济工作会议：明年要把握好6个重大问题", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34669735" },
              { title: "Dow drops 1,500 points for worst day since early November", site: "CNBC", href: "https://www.cnbc.com/2026/12/09/stock-market-today-live-updates.html" },
              { title: "CPI inflation report November 2026", site: "CNBC", href: "https://www.cnbc.com/2026/12/10/cpi-inflation-report-november-2026.html" },
              { title: "US House passes fourth war powers resolution in effort to end Iran war", site: "The Guardian", href: "https://www.theguardian.com/us-news/2026/dec/10/us-house-passes-fourth-war-powers-resolution" },
              { title: "Supreme Court chief impeached", site: "The Korea Times", href: "https://www.koreatimes.co.kr/southkorea/politics/20261210/supreme-court-chief-impeached" },
              { title: "Von der Leyen rules out third term, says it’s time to move on", site: "POLITICO", href: "https://www.politico.eu/article/von-der-leyen-rules-out-third-term-says-its-time-to-move-on-politico-28/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "自由电子与光子首次实现量子纠缠", detail: "德国马克斯·普朗克多学科科学研究所和哥廷根大学的团队在透射电子显微镜中，让单个自由电子与它发出的光子产生纠缠并直接测量，论文发表在 Nature Physics。研究认为这未来可能帮助电子显微镜用更少的电子损伤获取更多信息。", meta: "ScienceAlert · 2026-12-10" },
              { lead: "02", title: "加拿大诗人、学者 Anne Carson 在斯德哥尔摩领取 2026 年诺贝尔文学奖", detail: "她在周四的颁奖典礼上从瑞典国王手中接过奖章，奖金为 1200 万瑞典克朗。瑞典学院表彰她「大胆而富有创造力的作品」。", meta: "CBC · 2026-12-10" },
              { lead: "03", title: "作曲家谷建芬起诉抖音等平台，AI 翻唱版权争议升温", detail: "谷建芬以侵害作品信息网络传播权为由起诉北京抖音科技和深圳市开博尔科技，深圳宝安区法院已于 11 月 25 日立案。其女儿称，仅《滚滚长江东逝水》一首就未经授权被使用达 1.7 亿次，部分内容被用于 AI 合成演唱。案件仍在立案受理阶段。", meta: "澎湃新闻 · 2026-12-11" },
              { lead: "04", title: "华东理工「动态塑料」登上《科学》：吸收二氧化碳即可分解回原料", detail: "张琦团队在塑料分子链中引入二硫键和二氧化碳感应基团。在约一个大气压的二氧化碳中加热到 90℃，塑料可拆解回小分子原料，重新聚合后性能不变。团队也承认，材料目前在成本、强度上还难以媲美 PE、PET，落地可能需要数十年。", meta: "上观新闻 · 2026-12-11" },
            ]}
          />
          <LinkCards
            links={[
              { title: "World First: Quantum Entanglement Achieved Between a Free Electron And a Photon", site: "ScienceAlert", href: "https://www.sciencealert.com/world-first-quantum-entanglement-achieved-between-a-free-electron-and-a-photon" },
              { title: "Anne Carson accepts Nobel Prize in Literature at Stockholm ceremony", site: "CBC", href: "https://www.cbc.ca/news/canada/toronto/anne-carson-receive-nobel-prize-literature-9.7455477" },
              { title: "经典歌曲未经授权被使用，谷建芬起诉抖音", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34670612" },
              { title: "“吸”进二氧化碳，塑料还原成分子原料再利用！华理成果登上《科学》", site: "上观新闻（新浪转载）", href: "https://k.sina.cn/article_5953740931_162dee083067047ix1.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "腾讯向育碧追加投资 4.48 亿欧元", detail: "其中 3.5 亿欧元投向子公司 Vantage Studios，交易完成后腾讯将持有 Vantage 29.56% 的股份，可转债全部转换后最多升至 32.53%。育碧称资金用于应对即将到期的债务，目标从 2027-28 财年起恢复自由现金流。", meta: "GamesIndustry.biz · 2026-12-10" },
              { lead: "02", title: "《星球大战：旧共和国武士》重制版在微软商店提前泄露", detail: "商店页面和预告片在 The Game Awards 前出现，显示由 Saber Interactive 与 Lucasfilm Games 合作开发，主角首次全程配音。该重制版 2021 年公布，2022 年转由 Saber 开发。", meta: "Gematsu · 2026-12-10" },
              { lead: "03", title: "《雷顿教授与蒸汽新世界》首日销量突破 50 万份", detail: "Level-5 宣布的数据。游戏于 12 月 9 日在 PS5、Switch 2、Switch 和 PC 上发行。", meta: "Gematsu · Nintendo Life · 2026-12-10" },
              { lead: "04", title: "《Control Resonant》推出 Steam 免费试玩和 1.5 更新", detail: "Remedy 的更新加入拍照模式和偏重剧情的 Story Mode 难度，PS5 版支持 QSSR 超分辨率；Steam 试玩包含开篇章节和用于测试配装的区域。", meta: "Eurogamer · 2026-12-10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Tencent invests additional €448m in Ubisoft", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/tencent-invests-additional-448m-in-ubisoft-of-which-350m-is-in-subsidiary-vantage-studios" },
              { title: "Star Wars: Knights of the Old Republic Remake Microsoft Store page appears", site: "Gematsu", href: "https://www.gematsu.com/2026/12/star-wars-knights-of-the-old-republic-remake-microsoft-store-page-appears-with-trailer-screenshots" },
              { title: "Professor Layton and the New World of Steam sales top 500,000", site: "Gematsu", href: "https://www.gematsu.com/2026/12/professor-layton-and-the-new-world-of-steam-sales-top-500000" },
              { title: "Control Resonant gets Steam demo alongside major update", site: "Eurogamer", href: "https://www.eurogamer.net/control-resonant-update-1-5-steam-demo-ps5-qssr" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：Flash-Decoding（Split-KV 解码注意力）" id="learn" caption="推理服务链路 · GPU kernel 层">
          <Text>昨天讲的是调度器怎么组批；今天往下走一层，看一个 Decode 步里，注意力 kernel 怎样把 GPU 用起来。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="① 链路位置与核心瓶颈" id="learn-1">
          {renderChain(theme)}
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="② 底层机制：不切分 vs 沿 KV 切分" id="learn-2">
          <Segmented
            value={cs}
            onChange={setCs}
            options={[
              { value: "small", label: "batch 1 · 64k 上下文" },
              { value: "large", label: "batch 4 · 8k 上下文" },
            ]}
          />
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "nosplit", label: "不切分（FlashAttention 方式）" },
              { value: "split", label: "Split-KV（Flash-Decoding）" },
            ]}
          />
          {renderSM(theme, mode, cs)}
          <Text>做法分三步：把 KV 沿序列切成若干段；各段并行算出局部注意力，并额外写出一个 LSE 标量；再用 LSE 给各段加权归并。切分本身只是张量视图，不搬数据。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="③ 数据与张量流转" id="learn-3">
          {renderFlow(theme)}
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="④ 量化直觉（博客实测）" id="learn-4">
          <Segmented
            value={batch}
            onChange={setBatch}
            options={[
              { value: "b1", label: "小 batch · 长上下文" },
              { value: "b8", label: "较大 batch · 较短上下文" },
            ]}
          />
          {renderMicro(theme, batch)}
          <Text>端到端方面，博客称 CodeLlama-34B 在序列从 512 到 64k 的测试中，解码速度最高提升约 8 倍；序列到 32k 为止，注意力耗时大致不变。博客没有写明端到端测试所用的 GPU。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="⑤ 真实工程代价与适用边界" id="learn-5">
          <Table
            columns={["方面", "代价或边界"]}
            rows={[
              ["额外开销", "多启动一个归并 kernel；中间结果 Oᵢ 和 LSEᵢ 要写回再读出 HBM，切得越多，这部分越大。"],
              ["切分数选择", "FlashAttention 的启发式：现有线程块已基本占满 SM、或 KV 块太少时不切分；否则取达到最佳占用率 85% 的最小切分数。"],
              ["batch 已足够大", "batch × KV 头已经填满 SM 时，再切分几乎没有收益，只增加开销。"],
              ["同步代价", "FlashDecoding++ 指出各段 softmax 的同步更新约占注意力计算 20%；它改用统一最大值让各段异步，一旦溢出就回退到同步方案。"],
              ["跨卡扩展", "同样的「分段 + LSE 合并」可以用到多张 GPU 上，即解码上下文并行（DCP），把长 KV 分到多卡。"],
              ["与分页 KV 的关系", "KV 按页存储时，各段通过块表定位物理页，切分逻辑不变，但访存更不连续。"],
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="⑥ 延伸阅读（一手资料）" id="learn-6">
          <LinkCards
            links={[
              { title: "Flash-Decoding for long-context inference", site: "PyTorch Blog", href: "https://pytorch.org/blog/flash-decoding/" },
              { title: "FlashDecoding++: Faster Large Language Model Inference on GPUs", site: "arXiv", href: "https://arxiv.org/abs/2311.01282" },
              { title: "FlashInfer：Recursive Attention 与 KV 序列并行", site: "FlashInfer Docs", href: "https://docs.flashinfer.ai/tutorials/recursive_attention.html" },
              { title: "vLLM Triton 解码注意力（两阶段 Split-KV 实现）", site: "GitHub", href: "https://github.com/vllm-project/vllm/blob/main/vllm/v1/attention/ops/triton_decode_attention.py" },
            ]}
          />
        </Section>
      ) : null}

      <Section heading="专业名词讲解表" id="glossary">
        <Segmented
          value={glossCat}
          onChange={setGlossCat}
          options={[
            { value: "all", label: "全部" },
            { value: "kernel", label: "每日一学" },
            { value: "news", label: "新闻" },
          ]}
        />
        <Table
          columns={["术语", "通俗解释", "在链路或事件中的作用"]}
          rows={glossRows.map((r) => [r.term, r.meaning, r.why])}
        />
      </Section>
    </Page>
  );
}


