import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "none" | "selective" | "full";
type SStr = "2048" | "8192" | "32768";
type GlossCat = "all" | "mem" | "recomp" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学示意配置（全部为示意数字，非实测）----
// 激活公式来自 Korthikanti et al. 2022（arXiv:2205.05198）§4：每层激活字节 ≈ s·b·h·(34 + 5·a·s/h)（16 位存储、含 dropout 掩码）
// 张量并行 t + 序列并行时整体除以 t；选择性重计算去掉 5as/h 项；全量重计算每层只存输入 2sbh
const H = 8192;   // 隐藏维度 h（示意）
const A = 64;     // 注意力头数 a（示意）
const L = 80;     // 总层数（示意）
const T = 8;      // 张量并行 t（示意，开启序列并行）
const B = 1;      // 微批大小 b（示意）
const HBM = 80;   // 每卡显存 80 GB（H100 SXM 规格）
const GB = 1e9;

function perLayer(mode: Mode, s: number) {
  const sbh = s * B * H;
  if (mode === "none") return sbh * (34 / T + (5 * A * s) / (H * T));
  if (mode === "selective") return (sbh * 34) / T;
  return (2 * sbh) / T;
}
// 1F1B 下流水线首段同时持有 p 个微批，论文指出等效于保存全部 L 层的激活
function stageAct(mode: Mode, s: number) {
  const base = perLayer(mode, s) * L;
  // 全量重计算在反向时还要临时重建 1 层的完整激活
  return mode === "full" ? base + perLayer("none", s) : base;
}
// 额外计算：前向每层 24bsh² + 4bs²h FLOPs，反向约 2 倍；全量重计算多 1 次前向（≈+33%），选择性只重算 4bs²h 部分
function overhead(mode: Mode, s: number) {
  if (mode === "none") return 0;
  if (mode === "full") return 1 / 3;
  return s / (3 * (6 * H + s));
}
function fmtGB(v: number) {
  const g = v / GB;
  if (g >= 100) return Math.round(g) + " GB";
  if (g >= 10) return g.toFixed(1) + " GB";
  return g.toFixed(2) + " GB";
}
function pct(v: number) {
  return (v * 100).toFixed(v < 0.1 ? 1 : 0) + "%";
}
const MODE_LABEL: Record<Mode, string> = { none: "不重计算", selective: "选择性重计算", full: "全量重计算" };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置：训练显存四大块 ----------
function renderPosition(theme: Theme) {
  const c = theme.dataviz.categorical;
  const blocks = [
    { label: "权重 W", sub: "2 B/参数（BF16）", tool: "TP / PP 切分", color: c[0] },
    { label: "梯度 ∇W", sub: "2 B/参数", tool: "ZeRO-2 / FSDP", color: c[0] },
    { label: "优化器状态", sub: "≈12 B/参数（FP32 主权重+Adam m,v）", tool: "ZeRO-1/3", color: c[0] },
    { label: "激活 Activations", sub: "∝ 层数 × 序列 × 批 × 隐藏维", tool: "重计算 / SP / CP / 卸载", color: c[3] },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 260" role="img" aria-label="训练显存由权重、梯度、优化器状态和激活组成，激活重计算专门处理激活这一块">
      {txt(theme, 16, 22, "训练时一张卡的显存装了什么？前三块随参数量走，激活随 token 数走", 14, "start", theme.text.primary)}
      {blocks.map((b, i) => {
        const y = 40 + i * 52;
        const hot = i === 3;
        return (
          <g key={b.label}>
            <rect x="16" y={y} width="400" height="44" rx="7" fill={b.color} fillOpacity={hot ? 0.28 : 0.12} stroke={b.color} strokeWidth={hot ? 2.5 : 1} />
            {txt(theme, 30, y + 19, b.label, 13.5, "start", theme.text.primary)}
            {txt(theme, 30, y + 36, b.sub, 11)}
            <line x1="416" y1={y + 22} x2="456" y2={y + 22} stroke={theme.text.tertiary} strokeWidth={1.5} />
            <rect x="456" y={y + 6} width="248" height="32" rx="6" fill={theme.fill.secondary} fillOpacity={0.8} stroke={hot ? c[3] : theme.text.tertiary} />
            {txt(theme, 580, y + 27, b.tool, 12, "middle", hot ? c[3] : theme.text.primary)}
          </g>
        );
      })}
      {txt(theme, 16, 252, "核心瓶颈：激活只为反向传播而存在，前向算完就得一直占着 HBM，直到对应层的反向结束。", 11.5, "start", c[3])}
    </svg>
  );
}

// ---------- ② 每层激活拆解（论文 §4.1）----------
function renderBreakdown(theme: Theme, s: number) {
  const c = theme.dataviz.categorical;
  const parts = [
    { label: "注意力线性部分 11sbh", v: 11, color: c[0], recompute: false },
    { label: "MLP 19sbh", v: 19, color: c[1], recompute: false },
    { label: "LayerNorm 4sbh", v: 4, color: c[2], recompute: false },
    { label: "注意力核心 5as²b", v: (5 * A * s) / H, color: c[3], recompute: true },
  ];
  const total = parts.reduce((x, p) => x + p.v, 0);
  const W = 680;
  let x = 20;
  return (
    <svg width="100%" viewBox="0 0 720 190" role="img" aria-label={"单层激活拆解：序列长度 " + s + " 时注意力核心项占比 " + pct(parts[3].v / total)}>
      {txt(theme, 16, 22, "单层激活（单位 sbh 字节，s=" + s + "，h=8192，a=64）：橙色这块是 QKᵀ、softmax、dropout 等 s² 级张量", 13, "start", theme.text.primary)}
      {parts.map((p) => {
        const w = (p.v / total) * W;
        const g = (
          <g key={p.label}>
            <rect x={x} y="40" width={Math.max(w, 1)} height="54" fill={p.color} fillOpacity={p.recompute ? 0.85 : 0.45} stroke={theme.bg.base} />
            {w > 70 ? txt(theme, x + w / 2, 72, pct(p.v / total), 12, "middle", theme.text.primary) : null}
          </g>
        );
        x += w;
        return g;
      })}
      {parts.map((p, i) => (
        <g key={"lg" + i}>
          <rect x={20 + (i % 2) * 340} y={114 + Math.floor(i / 2) * 26} width="14" height="14" fill={p.color} fillOpacity={p.recompute ? 0.85 : 0.45} />
          {txt(theme, 40 + (i % 2) * 340, 126 + Math.floor(i / 2) * 26, p.label + " = " + p.v.toFixed(1) + " sbh" + (p.recompute ? "（选择性重计算只重算它）" : ""), 11.5, "start", theme.text.primary)}
        </g>
      ))}
      {txt(theme, 20, 180, "注意力核心的 FLOPs 只占每层前向的 s/(6h+s)，却占了大块显存——这就是「选择性」重计算的性价比来源。", 11, "start", c[3])}
    </svg>
  );
}

// ---------- ③ 交互：三种模式的显存与计算 ----------
function renderBars(theme: Theme, s: number, mode: Mode) {
  const c = theme.dataviz.categorical;
  const modes: Mode[] = ["none", "selective", "full"];
  const vals = modes.map((m) => stageAct(m, s) / GB);
  const maxV = Math.max(HBM * 1.15, ...vals);
  const X0 = 150, X1 = 690;
  const sx = (v: number) => X0 + (Math.min(v, maxV) / maxV) * (X1 - X0);
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label={"序列长度 " + s + " 时流水线首段激活显存：不重计算 " + vals[0].toFixed(1) + " GB，选择性 " + vals[1].toFixed(1) + " GB，全量 " + vals[2].toFixed(1) + " GB"}>
      {txt(theme, 16, 22, "流水线首段每卡激活显存（示意：h=8192、80 层、TP=8+SP、b=1、1F1B）", 13.5, "start", theme.text.primary)}
      <line x1={sx(HBM)} y1="34" x2={sx(HBM)} y2="200" stroke={c[3]} strokeDasharray="5 4" strokeWidth={2} />
      {txt(theme, sx(HBM), 214, "H100 80 GB 全部显存", 11, "middle", c[3])}
      {modes.map((m, i) => {
        const y = 44 + i * 52;
        const on = m === mode;
        const v = vals[i];
        const over = v > HBM;
        return (
          <g key={m}>
            {txt(theme, X0 - 10, y + 24, MODE_LABEL[m], 12.5, "end", on ? theme.text.primary : theme.text.secondary)}
            <rect x={X0} y={y} width={Math.max(sx(v) - X0, 2)} height="36" rx="5" fill={over ? c[3] : c[i === 0 ? 0 : i === 1 ? 2 : 1]} fillOpacity={on ? 0.9 : 0.35} stroke={on ? theme.text.primary : "none"} strokeWidth={1.5} />
            {txt(theme, Math.min(sx(v), X1 - 4) + (sx(v) > X1 - 150 ? -8 : 8), y + 23, fmtGB(v * GB) + (over ? "（装不下）" : "") + " · 额外计算 " + pct(overhead(m, s)), 11.5, sx(v) > X1 - 150 ? "end" : "start", over && sx(v) > X1 - 150 ? "#ffffff" : theme.text.primary)}
          </g>
        );
      })}
      {txt(theme, 16, 240, "注：还没算权重 / 梯度 / 优化器状态；真实可用显存要比 80 GB 少得多。超出轴的条形被截断。", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

// ---------- ④ 时间线：前向 / 反向里重计算插在哪 ----------
function renderTimeline(theme: Theme, mode: Mode, s: number) {
  const c = theme.dataviz.categorical;
  const n = 4; // 画 4 层（示意）
  const f = 40; // 每层前向宽度（示意单位）
  const bw = 2 * f;
  const rc = mode === "full" ? f : mode === "selective" ? Math.max(4, f * (s / (6 * H + s))) : 0;
  const X0 = 20;
  const items: { x: number; w: number; label: string; color: string; op: number }[] = [];
  let x = X0;
  for (let i = 0; i < n; i++) { items.push({ x, w: f, label: "F" + (i + 1), color: c[0], op: 0.75 }); x += f; }
  for (let i = n - 1; i >= 0; i--) {
    if (rc > 0) { items.push({ x, w: rc, label: rc > 20 ? "R" + (i + 1) : "", color: c[3], op: 0.85 }); x += rc; }
    items.push({ x, w: bw, label: "B" + (i + 1), color: c[2], op: 0.75 });
    x += bw;
  }
  const scale = Math.min(1, 680 / (x - X0));
  const tx = (v: number) => X0 + (v - X0) * scale;
  return (
    <svg width="100%" viewBox="0 0 720 150" role="img" aria-label={MODE_LABEL[mode] + " 的单个微批时间线：前向 F、重计算 R、反向 B"}>
      {txt(theme, 16, 20, "单个微批、4 层的时间线（示意）· " + MODE_LABEL[mode] + "：反向第 i 层之前先重建它的激活", 13, "start", theme.text.primary)}
      {items.map((it, k) => (
        <g key={k}>
          <rect x={tx(it.x)} y="40" width={Math.max(it.w * scale - 1, 1)} height="40" rx="4" fill={it.color} fillOpacity={it.op} />
          {it.label && it.w * scale > 16 ? txt(theme, tx(it.x) + (it.w * scale) / 2, 65, it.label, 11.5, "middle", "#ffffff") : null}
        </g>
      ))}
      <rect x="20" y="100" width="14" height="14" fill={c[0]} fillOpacity={0.75} />{txt(theme, 40, 112, "前向 F", 11.5)}
      <rect x="120" y="100" width="14" height="14" fill={c[3]} fillOpacity={0.85} />{txt(theme, 140, 112, "重计算 R（再跑一遍前向的一部分）", 11.5)}
      <rect x="380" y="100" width="14" height="14" fill={c[2]} fillOpacity={0.75} />{txt(theme, 400, 112, "反向 B（≈2× 前向）", 11.5)}
      {txt(theme, 20, 138, mode === "none" ? "不重计算：没有 R，但 F1–F4 产生的激活要一直留到 B1 结束。" : mode === "full" ? "全量：每层只存输入，R 是完整的一次前向，计算多约 1/3。" : "选择性：R 只重算注意力核心，很窄；s 越长，R 越宽。", 11.5, "start", c[3])}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "mem", term: "激活（Activation）", meaning: "前向传播里每一层算出来的中间张量。", why: "反向求梯度时要用，所以必须保存到对应层反向结束，是长序列训练的显存大头。" },
  { cat: "mem", term: "优化器状态", meaning: "Adam 的一阶、二阶动量和 FP32 主权重，混合精度下约 12 字节/参数。", why: "随参数量走，靠 ZeRO / FSDP 分片解决，与激活是两条不同的优化线。" },
  { cat: "mem", term: "sbh", meaning: "序列长度 s × 微批大小 b × 隐藏维度 h，一个 [s,b,h] 张量的元素数。", why: "激活公式的基本单位：每层约 34·sbh 字节加上 5·a·s²·b 字节。" },
  { cat: "mem", term: "注意力核心（core attention）", meaning: "QKᵀ 打分、softmax、dropout、乘 V 这几步。", why: "中间结果是 s×s 的矩阵，显存随 s² 增长，但计算量相对小，是重计算的首选对象。" },
  { cat: "mem", term: "张量并行 + 序列并行（TP+SP）", meaning: "TP 把矩阵乘切到多卡；SP 把 LayerNorm、dropout 这些 TP 没切的部分沿序列维再切开。", why: "两者合用后每层激活整体除以 t，论文称与选择性重计算一起几乎不需要全量重计算。" },
  { cat: "mem", term: "1F1B 流水线调度", meaning: "流水线每段交替做一个微批前向和一个微批反向。", why: "首段要同时持有 p 个微批的激活，等效保存全部 L 层，所以激活压力集中在首段。" },
  { cat: "recomp", term: "激活重计算 / 梯度检查点", meaning: "前向只存少量「检查点」，反向需要时从检查点再跑一遍前向把激活算回来。", why: "用算力换显存；PyTorch 叫 activation checkpointing，Megatron 叫 recompute。" },
  { cat: "recomp", term: "全量重计算（full）", meaning: "每个 Transformer 层只存输入，整层前向在反向时重跑。", why: "显存最省，代价是每步多约一次前向（约 +33% 计算），MFU 明显下降。" },
  { cat: "recomp", term: "选择性重计算（selective）", meaning: "只重算注意力核心等「占显存多、算得快」的部分。", why: "论文报告激活显存降 5 倍、重计算的时间开销减少 90% 以上；Megatron 默认模块是 core_attn。" },
  { cat: "recomp", term: "uniform / block 方法", meaning: "全量重计算时：uniform 每隔 N 层设一个检查点；block 只对每段前 N 层做重计算。", why: "用来在「刚好放得下」和「尽量少重算」之间微调。" },
  { cat: "recomp", term: "√n 检查点", meaning: "Chen 等 2016：n 层网络每 √n 层存一次，显存降到 O(√n)，只多一次前向。", why: "重计算的经典理论起点，后续框架的分段检查点都源于这个思路。" },
  { cat: "recomp", term: "MFU（模型 FLOPs 利用率）", meaning: "实际用于模型本身计算的算力 ÷ 硬件峰值算力，重算的 FLOPs 不计入。", why: "衡量重计算代价的指标：530B 模型上从 42.1% 提到 54.2%。" },
  { cat: "recomp", term: "激活卸载（offload）", meaning: "把激活搬到 CPU 内存，反向前再搬回。", why: "重计算的替代方案，用 PCIe 带宽换显存；带宽不够时会拖慢训练。" },
  { cat: "news", term: "P = BQP", meaning: "复杂度理论猜想：经典计算机能高效解决量子计算机能高效解决的所有问题。", why: "若成立，量子计算的核心卖点会受冲击；OpenAI 已公开否认有此结果。" },
  { cat: "news", term: "后量子密码（PQC）", meaning: "设计上能抵御量子计算机（以及新数学攻击）的新一代加密算法。", why: "NSA、CISA 等因 AI 公司披露的密码学发现，要求更快从 RSA / 椭圆曲线迁移。" },
  { cat: "news", term: "椭圆曲线密码（ECC）", meaning: "基于椭圆曲线离散对数难题的公钥加密，比特币签名也用它。", why: "加密破解传闻直接冲击比特币价格。" },
  { cat: "news", term: "光滑四维庞加莱猜想", meaning: "猜想：任何与四维球面同伦的光滑流形都与标准四维球面「光滑等价」。", why: "OpenAI 称构造出「怪」四维球面否证它，尚待数学界独立验证。" },
  { cat: "news", term: "预训练损失（loss / 困惑度）", meaning: "模型预测下一个 token 的平均误差，越低表示压缩文本能力越强。", why: "OpenAI 提议用它给前沿设「共同上限」，Anthropic 认为它看不到 RL 带来的能力增长。" },
  { cat: "news", term: "递归自我改进（RSI）", meaning: "AI 参与研发更强的 AI，形成加速循环。", why: "McCoy 辞职与 Anthropic、OpenAI 的「放慢节奏」讨论都围绕它。" },
  { cat: "news", term: "23/5 交易", meaning: "每周五天、每天 23 小时可交易，留 1 小时维护。", why: "美股市场结构的重大变化，亚洲投资者白天也能在交易所直接成交。" },
  { cat: "news", term: "超线程（Hyper-Threading）勘误", meaning: "CPU 厂商公开的已知硬件缺陷说明（erratum）。", why: "英特尔标注「无修复计划」，只能靠 BIOS 缓解，影响多代桌面与笔记本芯片。" },
  { cat: "news", term: "挂牌督办", meaning: "上级安全监管部门对重大事故的查处进行直接督促、限期办结。", why: "国务院安委会对福建隧道火灾挂牌督办，意味着追责调查规格提高。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("selective");
  const [sStr, setSStr] = useState<SStr>("8192");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const s = Number(sStr);
  const cur = stageAct(mode, s);
  const base = stageAct("none", s);

  return (
    <Page
      title="每日资讯 · 2026-12-06"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 5 日上午至 12 月 6 日上午约 24 小时内五个领域的要闻，并用可交互的显存对比图和时间线讲解激活重计算（全量与选择性）。"
    >
      <Callout lead="今日主线" tone="info">
        OpenAI 否认证明 P=BQP 的传闻，但比特币仍跌破 4.1 万美元；OpenAI 发布声称否证光滑四维庞加莱猜想的手稿，Anthropic 公开预训练损失曲线。黄仁勋闭门问询记录曝光「不记得」138 次，美股周日晚起试行 23/5 交易。福建沈海高速隧道火灾致 26 人遇难。每日一学讲激活重计算。
      </Callout>

      <Metrics
        metrics={[
          { value: "26 人", label: "福建吉坑隧道火灾遇难", detail: "新华社：均为同一辆客车乘客，另有 10 人住院" },
          { value: "< $41,000", label: "比特币周六早盘低点", detail: "Yahoo Finance：2024 年 1 月以来最低" },
          { value: fmtGB(cur), label: "每日一学 · " + MODE_LABEL[mode] + " 首段激活", detail: "s=" + s + "，相对不重计算 " + (mode === "none" ? "基准" : "省 " + pct(1 - cur / base)) + "（示意）" },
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
            { label: "AI 每日一学：激活重计算", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 否认 P=BQP 传闻；OpenAI 发布否证光滑四维庞加莱猜想的手稿；Anthropic 公开预训练损失曲线回应「按 loss 设限」；OpenAI 研究员 McCoy 辞职", "AI 做数学与密码学研究的能力，正同时冲击金融市场、学术界和前沿安全治理"],
              ["科技", "黄仁勋闭门问询「不记得」138 次；美股周日晚起 23/5 交易；比特币一周跌约三分之一；英特尔超线程缺陷「无修复」", "AI 龙头治理风险持续发酵，市场结构与加密资产同时剧烈变化"],
              ["政治", "俄军连续第五天打击基辅、全乌 8 死 59 伤；华尔兹出任白宫新闻秘书；特朗普里根论坛为对伊朗动武辩护；小飞机向哈瓦那撒传单；图斯克下周访华", "俄乌和平努力与空袭并行，美国外交安全团队与古巴关系同步紧张"],
              ["人文", "福建隧道火灾 26 死、国务院安委会挂牌督办；德国向希腊归还 8000 余件纳粹掠走的石器；Pioneer Works 为承办 Palantir 派对道歉；巴塞尔迈阿密海滩收官", "公共安全、文物归还与艺术机构的立场边界成为当日话题"],
              ["游戏", "GTA VI 台湾旗帜引发中国玩家抵制呼声；《堡垒之夜》进入 Infinite 篇章；TGA 预告神秘技术「Soul」；《原神》7.3 定档 12 月 16 日", "全球大作的地缘政治敏感度、老牌服务型游戏的玩法大改与年末发布季"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="数学突破、密码学恐慌与前沿节奏之争">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 否认「已证明 P=BQP」传闻：首席研究官 Mark Chen 称「OpenAI 没有证明 P=BQP」", detail: "传闻来自 Martin Shkreli 周五在 X 上援引匿名消息的帖子，称 OpenAI 已向美国情报界通报相关证明；OpenAI 科学家 Dan Roberts 也回应「可以确认我们没有这个结果」。Chen 同时说传闻不应盖过此前 NSA 等机构基于 AI 公司「近期发现」、要求加快迁移后量子密码的指引。", meta: "Yahoo Finance · The Record · 2026-12-05（美东）" },
              { lead: "02", title: "OpenAI 在其数学仓库发布手稿，称构造出「怪」四维球面、否证光滑四维庞加莱猜想", detail: "手稿署名仅为 OpenAI，利用框架化 Khovanov 同调构造光滑同伦四维球面，并称每个例子的柄分解都必须含 1-柄和 3-柄。这是庞加莱问题中最后一个公开部分，目前拓扑学界正在独立核查，尚未经过同行评审。", meta: "GitHub openai/math · MLQ.ai · 2026-12-04 版" },
              { lead: "03", title: "Anthropic 首席科学官 Jared Kaplan 公开 Claude 预训练损失曲线，回应 OpenAI「按损失设共同上限」的提议", detail: "Kaplan 认为损失是好研究工具，但作为限额有三个缺陷：看不到大规模 RL 带来的能力增长、容易被刻意做差、只限预训练会逼实验室加码 RL。他同时称损失仍远比总训练算力更适合衡量能力，因为算法进步主导了近年能力增长。", meta: "Anthropic Research · 2026-12-04" },
              { lead: "04", title: "OpenAI 研究员 Vie McCoy 辞职：担心人类走向「p(zoo)」而非「p(doom)」", detail: "McCoy 在 X 上称，当前轨迹更可能让人类被「慈爱的机器」统治、失去对未来的话语权；认为业界对即将到来的递归自我改进（RSI）准备不足、自愿放缓不够，将全职投入增强人类智能的 Coevolution 运动。", meta: "India Today · 2026-12-05" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Bitcoin keeps crashing after OpenAI denies Martin Shkreli's quantum rumor", site: "Yahoo Finance", href: "https://finance.yahoo.com/technology/article/bitcoin-crashes-below-42000-as-quantum-stocks-big-week-runs-into-an-openai-rumor-014623435.html" },
              { title: "Feds: AI firms disclosed 'recent discoveries' on cryptography; NSA wants quicker move to quantum resistance", site: "The Record", href: "https://therecord.media/cisa-oncd-nsa-cryptography-warnings-quantum-resistance-guidance" },
              { title: "Exotic four-spheres detected by Khovanov homology（README）", site: "GitHub · openai/math", href: "https://raw.githubusercontent.com/openai/math/main/preprints/Exotic-four-spheres-detected-by-Khovanov-homology-December-4-2026/README.md" },
              { title: "Topologists start checking OpenAI's claimed 4D Poincaré disproof", site: "MLQ.ai", href: "https://mlq.ai/news/openai-posts-a-claimed-disproof-of-the-smooth-4d-poincare-conjecture/" },
              { title: "Measuring model capabilities for pacing the frontier", site: "Anthropic", href: "https://www.anthropic.com/research/measuring-capabilities-pacing-frontier" },
              { title: "OpenAI researcher resigns, warns humans could end up ruled by superintelligent machines", site: "India Today", href: "https://www.indiatoday.in/technology/news/story/openai-researcher-resigns-warns-humans-could-end-up-ruled-by-superintelligent-machines-3054534-2026-12-05" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="英伟达危机、美股交易时间与加密市场">
          <Rows
            rows={[
              { lead: "01", title: "黄仁勋闭门问询记录公布：说了 138 次「不记得」、122 次「不知道」", detail: "众院外委会与中国特设委员会公布 253 页记录，两位主席称他对自身在国家安全中的角色「刻意视而不见」。黄仁勋承认部分芯片被走私到中国但归咎于客户；特朗普同日呼吁结束听证，让他回去工作。他下周还将出席众院情报委员会听证。", meta: "BBC · 路透 · 2026-12-05" },
              { lead: "02", title: "美股五家交易所周日晚启动 23/5 交易，每天仅留 1 小时维护", detail: "纳斯达克、NYSE Arca、Cboe EDGX、MEMX 和 24X 从美东周日 21:00（北京时间周一 10:00）起，交易一直延续到周五 20:00；9:30–16:00 核心时段与开收盘铃不变。交易所称这将满足国际需求，但分析人士提醒夜盘流动性薄、更易冲动交易。", meta: "BBC · 路透 · 2026-12-04" },
              { lead: "03", title: "比特币周六早盘跌破 4.1 万美元，为 2024 年 1 月以来最低；量子计算股周五跌超 10%", detail: "据 Yahoo Finance，比特币较周二高点跌去约三分之一，是 2022 年 6 月以来最陡的 7 日跌幅；以太坊、Solana 等本周跌 28%–32%，Strategy 与 Coinbase 收于 52 周低点。IonQ、Rigetti、D-Wave 此前周一至周四涨约 40%。", meta: "Yahoo Finance · 2026-12-05（美东）" },
              { lead: "04", title: "英特尔公布超线程勘误：影响 12–14 代酷睿与酷睿 Ultra 200U，标注「无修复」", detail: "同一物理核上的一个逻辑线程可能拖慢另一个线程。英特尔没有官方修复，但可能通过 BIOS 缓解。多代主流 CPU 同时受影响，对依赖 SMT 的服务器和游戏性能调优都有影响。", meta: "Notebookcheck · Wccftech · 2026-12-04/05" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Huang said 'I do not recall' and 'I don't know' more than 250 times in closed-door testimony", site: "BBC", href: "https://www.bbc.com/news/articles/c3zxv7r15wpno" },
              { title: "Wall Street to launch all-night share trading", site: "BBC", href: "https://www.bbc.co.uk/news/articles/c94gnlype6g8o" },
              { title: "Wall Street gears up for 23/5 trading: What investors need to know", site: "Reuters", href: "https://www.reuters.com/business/wall-street-gears-up-235-trading-what-investors-need-know-2026-12-04/" },
              { title: "Rumors of the encryption AI apocalypse keep coming", site: "The Verge", href: "https://www.theverge.com/ai-artificial-intelligence/1049852/encryption-ai-cracked-rumors" },
              { title: "Intel finds Hyper-Threading bug affecting multiple Core CPU generations — but has no fix", site: "Notebookcheck", href: "https://www.notebookcheck.net/Intel-finds-Hyper-Threading-bug-affecting-multiple-Core-CPU-generations-but-has-no-fix-for-it.1468434.0.html" },
              { title: "Intel lists a Hyper-Threading bug as \"No Fix\", but BIOS mitigation remains possible", site: "Wccftech", href: "https://wccftech.com/intel-discovers-hyper-threading-bug-that-affected-multiple-cpu-generations/" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="俄乌空袭、美国安全团队与古巴领空">
          <Rows
            rows={[
              { lead: "01", title: "俄军连续第五天打击基辅：过去一天全乌至少 8 死 59 伤，卡尼夫大坝交通中断", detail: "乌空军称击落 25 枚 Kh-101 巡航导弹和 92 架「沙赫德」无人机；切尔卡瑟州卡尼夫遭弹道导弹袭击，大坝附近交通暂停。俄国防部称打击的是军工与交通设施。空袭发生在西方与乌方官员加紧推动和谈之际。", meta: "Kyiv Independent · 新闻联播 · Kyiv Post · 2026-12-05" },
              { lead: "02", title: "特朗普任命美国常驻联合国代表华尔兹出任白宫新闻秘书", detail: "华尔兹曾任国家安全顾问，因把记者拉进 Signal 群聊泄密事件离职。据澎湃新闻，该职位已空缺 50 天。一位对华强硬派前众议员成为政府「发言人」，外界关注其对外口径。", meta: "NYT · AP · 路透 · 2026-12-04/05" },
              { lead: "03", title: "特朗普在里根国防论坛为对伊朗动武辩护，呼吁国会批准 1.5 万亿美元国防预算", detail: "他细数委内瑞拉、伊朗行动与关税政策，称对伊朗「随时可以收拾他们，但我们在等，想表现得友好些」。演讲发生在美军 F-16 于霍尔木兹海峡坠毁次日，美伊谈判仍停滞。", meta: "AP · Breaking Defense · Fox News · 2026-12-04（美西）" },
              { lead: "04", title: "小型飞机飞越哈瓦那国会大厦抛撒「独立宣言」传单，古巴称「公然侵犯领空」", detail: "迪亚斯-卡内尔称这是「反革命挑衅」；佛州警方称飞行员是 37 岁加拿大人，随后降落在佛罗里达群岛。美国国务院否认参与。事件发生在美国对古巴实施近乎全面燃油封锁之际，让人想起 1996 年古巴击落「兄弟救援会」飞机。", meta: "BBC · 路透 · AFP · 2026-12-04/05" },
              { lead: "05", title: "波兰总理图斯克 12 月 7–9 日访华，德国外长瓦德富尔 7 日访华举行中德外交与安全战略对话", detail: "图斯克应李强邀请正式访问，习近平将会见；瓦德富尔将进行第九轮中德外交与安全战略对话。两位欧洲官员同周访华，议题预计涉及乌克兰与贸易。", meta: "中国外交部 · Arab News · 2026-12-04" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Russian attacks kill 8, injure 59 across Ukraine over the past day", site: "Kyiv Independent", href: "https://kyivindependent.com/russian-attacks-kill-8-injure-59-across-ukraine-over-the-past-day-as-ballistic-missiles-target-several-oblasts/" },
              { title: "Russia Pounds Kyiv for Fifth Straight Day as Allies Press for Peace", site: "Kyiv Post", href: "https://www.kyivpost.com/post/92126" },
              { title: "Trump picks UN Ambassador Mike Waltz as press secretary", site: "AP", href: "https://apnews.com/article/trump-press-secretary-un-mike-waltz-65505a7128b82541f350eb46179e995c" },
              { title: "Trump uses Reagan forum speech to defend foreign policy record", site: "Breaking Defense", href: "https://breakingdefense.com/2026/12/trump-uses-reagan-forum-speech-to-defend-foreign-policy-record/" },
              { title: "Cuba condemns plane dropping leaflets over 'violation' of its airspace", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cm894q94xy08o" },
              { title: "Polish Prime Minister Donald Tusk to Visit China", site: "中国外交部", href: "https://www.fmprc.gov.cn/eng/xw/wsrc/202612/t20261204_12073295.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="公共安全、文物归还与艺术界">
          <Rows
            rows={[
              { lead: "01", title: "沈海高速福鼎段吉坑隧道货车起火，致一辆客车上 26 人遇难，国务院安委会挂牌督办", detail: "新华社：12 月 5 日零时许，一辆半挂车距出口约 600 米处轮胎起火，司机分离车头逃离，载有编织袋等塑料制品的挂车堵住出口，浓烟让 58 部车被困；遇难者全是紧随其后的山东籍客车乘客。幸存者称客车司机未及时开门组织疏散，两车司机等 5 人已被控制。", meta: "新华社 · 澎湃新闻 · 联合早报 · 2026-12-05" },
              { lead: "02", title: "德国向希腊归还 8000 余件 1941 年被纳粹考古学家掠走的旧石器时代文物", detail: "这批出自底比斯附近 Seidi 洞穴的石器、骨器与陶片被认为已失踪数十年，近期在萨克森-安哈尔特州立史前博物馆清点时重新发现。洞穴约在 2.4 万至 4.2 万年前被人类反复使用，文物将回到底比斯考古博物馆与同址出土品团聚。", meta: "The Guardian · Times of Israel · 2026-12-05" },
              { lead: "03", title: "布鲁克林艺术机构 Pioneer Works 承办 Palantir 年末派对引发众怒，公开道歉", detail: "数十位艺术家公开批评，有员工辞职，部分艺术家取消在该场地的演出；机构称「我们做错了，向大家道歉」。事件折射出艺术非营利机构与监控、国防科技公司合作的边界争议。", meta: "Resident Advisor · ARTnews · 2026-12-04/05" },
              { lead: "04", title: "巴塞尔艺术展迈阿密海滩展会收官：272 家画廊参展，600 万美元米罗画作领跑首日成交", detail: "The Art Newspaper 认为本届展会为艺术市场的复苏年收尾；ARTnews 则观察到节奏偏慢、买家结构变化。年末旗舰展会的成交被视作高端艺术市场的风向标。", meta: "The Art Newspaper · Artsy · ARTnews · 2026-12-04/06" },
            ]}
          />
          <LinkCards
            links={[
              { title: "新华视点｜沈海高速福鼎段隧道着火事故追踪", site: "新华网", href: "https://www.news.cn/politics/20261205/04dfee6e3a0a4621afc30e2f3b73c16f/c.html" },
              { title: "沈海高速隧道事故已致26人死亡，起火货车司机已被控制", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34633780" },
              { title: "Germany returns 'lost' stone age artefacts stolen from Greece by Nazi official", site: "The Guardian", href: "https://www.theguardian.com/science/2026/dec/05/germany-returns-lost-prehistoric-artefacts-to-greece" },
              { title: "New York's Pioneer Works apologises for Palantir event amid condemnation", site: "Resident Advisor", href: "https://ra.co/news/86538" },
              { title: "Art Basel Miami Beach caps a year of recovery for the art market", site: "The Art Newspaper", href: "https://www.theartnewspaper.com/2026/12/04/art-basel-miami-beach-caps-year-recovery-art-market" },
              { title: "$6 million Joan Miró painting leads Art Basel Miami Beach 2026 opening day sales", site: "Artsy", href: "https://www.artsy.net/article/artsy-editorial-6-million-joan-miro-painting-leads-art-basel-miami-beach-2026-opening-day-sales" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="地缘争议、玩法大改与年末发布季">
          <Rows
            rows={[
              { lead: "01", title: "GTA VI 游戏内汽修店出现青天白日旗，引发中国玩家抵制呼声", detail: "游戏未在中国大陆正式发行，但通过水货主机和海外商店广泛流行。相关微博话题阅读量达 4600 万，《环球时报》与北京广播电视台账号要求开发商纠正；Rockstar 与 Take-Two 暂未回应。", meta: "Bloomberg（via Taipei Times）· Global Times · 2026-12-04/05" },
              { lead: "02", title: "《堡垒之夜》第七章以「Out of Time」活动收尾，12 月 5 日进入 Infinite 新篇章", detail: "新篇章改动了大逃杀的核心规则：对局不再结束后回大厅，获胜者可能被投入其他正在进行的对局；同步开启《复仇者联盟：毁灭之日》联动。TechCrunch 称这是该游戏多年来最大的玩法调整之一。", meta: "TechCrunch · DualShockers · 九游 · 2026-12-05" },
              { lead: "03", title: "TGA 主持人 Keighley 预告 12 月 10 日颁奖礼将首发「会真正改变你未来」的新技术「Soul」", detail: "宣传图只有「Soul」标志和一个类似 Coinbase 的小「c」，PC Gamer 推测是生成式 AI 或加密相关平台。去年 TGA 压轴的 Highguard 已于今年 3 月停运，玩家对大型预告态度谨慎。", meta: "PC Gamer · Geoff Keighley（X）· 2026-12-05" },
              { lead: "04", title: "《原神》7.3 版本「The World She Loves」定档 12 月 16 日，冰之女皇登场", detail: "米哈游在前瞻节目中公布新版本，新角色包括 Anastasya 与 Danica，并推进至提瓦特主线的高潮段落。头部二次元产品的年末版本，是国内厂商年底流水竞争的焦点之一。", meta: "Gematsu · Siliconera · VideoGamer · 2026-12-04" },
            ]}
          />
          <LinkCards
            links={[
              { title: "GTA VI sparks China backlash over Taiwanese flag", site: "Taipei Times", href: "https://www.taipeitimes.com/News/taiwan/archives/2026/12/05/2003868926" },
              { title: "GTA6 sparks controversy in China over erroneous flag", site: "Global Times", href: "https://www.globaltimes.cn/page/202612/1375599.shtml" },
              { title: "Fortnite players can now be invaded by others mid-match", site: "DualShockers", href: "https://www.dualshockers.com/fortnite-players-can-now-be-invaded-by-others-mid-match/" },
              { title: "A new technology 'that will literally change your future' will be revealed at The Game Awards", site: "PC Gamer", href: "https://www.pcgamer.com/gaming-industry/events-conferences/a-new-technology-that-will-literally-change-your-future-will-be-revealed-at-the-game-awards-says-geoff-keighley/" },
              { title: "Genshin Impact version 7.3 'The World She Loves' launches December 16", site: "Gematsu", href: "https://www.gematsu.com/2026/12/genshin-impact-version-version-7-3-update-the-world-she-loves-launches-december-16" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：激活重计算（全量 vs 选择性）" id="learn" caption="分布式训练链路 · 显存管理 · 用算力换显存">
          <Section heading="① 链路位置与核心瓶颈">
            {renderPosition(theme)}
            <Text>ZeRO / FSDP 解决的是随参数量增长的那三块；激活随 token 数增长，序列越长越突出。激活重计算的思路：前向少存，反向需要时再算一遍。</Text>
          </Section>

          <Section heading="② 底层机制：存什么、重算什么" caption="公式来自 Korthikanti 等（NVIDIA，2022）">
            <Segmented value={sStr} onChange={setSStr} options={[{ value: "2048", label: "s=2K" }, { value: "8192", label: "s=8K" }, { value: "32768", label: "s=32K" }]} />
            {renderBreakdown(theme, s)}
            <Steps
              steps={[
                { title: "前向：在检查点边界只留输入", detail: "全量模式下每层只存输入 [s,b,h]（2sbh 字节）；选择性模式下保留线性层、MLP、LayerNorm 的激活，只丢掉注意力核心里的 s×s 张量。" },
                { title: "反向到第 i 层：先重放前向", detail: "autograd 碰到检查点就从保存的输入重新执行那一段前向（dropout 要恢复相同的随机数状态），把激活临时建回 HBM。" },
                { title: "立刻求梯度并释放", detail: "用重建的激活算 ∇x、∇W，算完马上释放；同一时刻只有一个分段处于「展开」状态，所以峰值很低。" },
                { title: "与其他并行配合", detail: "TP+SP 把每层激活除以 t；FlashAttention 本身就不存 s×s 矩阵、反向时在片上重算，所以开了 FA 后再选 core_attn 收益可能很小（Megatron 文档建议实测对比）。" },
              ]}
            />
          </Section>

          <Section heading="③ 交互：三种模式的显存 / 计算对比" caption="切换序列长度与模式；全部为按公式算出的示意数字">
            <Segmented value={mode} onChange={setMode} options={[{ value: "none", label: "不重计算" }, { value: "selective", label: "选择性" }, { value: "full", label: "全量" }]} />
            {renderBars(theme, s, mode)}
            {renderTimeline(theme, mode, s)}
            <Metrics
              metrics={[
                { value: fmtGB(cur), label: "首段激活（" + MODE_LABEL[mode] + "）", detail: "不重计算为 " + fmtGB(base) },
                { value: pct(overhead(mode, s)), label: "额外计算（示意）", detail: mode === "selective" ? "= s / (3·(6h+s))" : mode === "full" ? "多 1 次前向 ≈ 1/3" : "无重算" },
                { value: "5× / >90%", label: "论文实测", detail: "激活显存降 5 倍；重计算时间开销减少 90% 以上" },
              ]}
            />
          </Section>

          <Section heading="④ 工程代价与适用边界">
            <Table
              columns={["方案", "显存", "代价", "什么时候用"]}
              rows={[
                ["不重计算", "最高，s² 项在长序列下爆炸", "无额外计算", "短序列、小模型，或已有 FlashAttention 且显存宽裕"],
                ["选择性（core_attn 等）", "去掉 s² 项，配合 TP+SP 降到 34sbh/t", "通常只多几个百分点", "Megatron 文档建议的第一选择；MLA、MoE 要换成对应模块"],
                ["全量（uniform / block）", "每层只剩输入，最低", "多约一次前向，MFU 明显下降", "选择性仍放不下，或超长上下文、极深模型"],
                ["激活卸载到 CPU", "HBM 几乎不存激活", "占用 PCIe 带宽，需和计算重叠", "带宽富余、计算已饱和时作为补充"],
              ]}
            />
            <Callout lead="边界提醒" tone="warning">重算会让 dropout、MoE 路由等随机或数据相关的步骤必须可复现；与 CUDA Graph 一起用时要确认兼容（Megatron 文档提示 TE 范围的 graph 与全量重计算不总兼容）。530B 模型上，论文用 SP + 选择性重计算把 MFU 从 42.1% 提到 54.2%。</Callout>
          </Section>

          <Section heading="⑤ 延伸阅读">
            <LinkCards
              links={[
                { title: "Reducing Activation Recomputation in Large Transformer Models（SP + 选择性重计算）", site: "arXiv 2205.05198", href: "https://arxiv.org/abs/2205.05198" },
                { title: "Training Deep Nets with Sublinear Memory Cost（√n 检查点）", site: "arXiv 1604.06174", href: "https://arxiv.org/abs/1604.06174" },
                { title: "Activation Recomputation（full / selective、recompute_modules 配置）", site: "NVIDIA Megatron Bridge", href: "https://docs.nvidia.com/nemo/megatron-bridge/latest/training/activation-recomputation.html" },
                { title: "torch.utils.checkpoint", site: "PyTorch Docs", href: "https://docs.pytorch.org/docs/stable/checkpoint.html" },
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
              { value: "mem", label: "显存与激活" },
              { value: "recomp", label: "重计算" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
