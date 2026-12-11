import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Bal = "skew" | "aux" | "free";
type Ovl = "serial" | "overlap";
type Tok = "1k" | "4k" | "16k";
type TopK = "2" | "4" | "8";
type GlossCat = "all" | "moe" | "net" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

const HIDDEN = 7168;
const TOKS: Record<Tok, number> = { "1k": 1024, "4k": 4096, "16k": 16384 };
const LOADS: Record<Bal, number[]> = {
  skew: [31, 6, 18, 4, 22, 3, 12, 4],
  aux: [14, 11, 13, 12, 15, 10, 13, 12],
  free: [13, 12, 12, 13, 12, 13, 12, 13],
};
const BAL_NOTE: Record<Bal, string> = {
  skew: "路由器偏爱少数专家：GPU0 上的 E0、E1 共拿到 37% 的 token，其余卡算完只能等它。这一层的耗时由最忙的那张卡决定，相当于整体只跑出约 68% 的效率（示意）。",
  aux: "加辅助均衡损失（GShard / Switch 的做法）：训练时惩罚负载不均，分布明显变平；代价是这个损失会和语言建模目标「拉扯」，系数太大可能损伤模型质量。",
  free: "无辅助损失均衡（DeepSeek-V3 的做法）：给每个专家一个只用于选专家、不进入门控权重的偏置项，过载就调低、欠载就调高，直接把负载推平，不往主损失里加东西。",
};

function fmtBytes(b: number): string {
  const u = ["B", "KiB", "MiB", "GiB"];
  let v = b; let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + " " + u[i];
}

const GLOSSARY: GlossRow[] = [
  { cat: "moe", term: "MoE（混合专家）", meaning: "把一层大 FFN 换成很多个小 FFN（专家），每个 token 只挑其中几个来算。", why: "参数量可以很大，但每个 token 实际计算量只取决于被选中的少数专家。" },
  { cat: "moe", term: "路由器 / 门控（router / gate）", meaning: "一个小线性层，给每个 token 对每个专家打分，选分数最高的 k 个。", why: "它的输出决定了 token 要被送到哪些 GPU，也就决定了通信模式和负载分布。" },
  { cat: "moe", term: "Top-k 路由", meaning: "每个 token 只发给得分最高的 k 个专家，k 常见为 1、2 或 8。", why: "k 越大，每个 token 要复制发送的份数越多，All-to-All 通信量随 k 线性增长。" },
  { cat: "moe", term: "专家并行（EP）", meaning: "把不同专家放在不同 GPU 上，每张卡只存一部分专家的权重。", why: "解决专家太多一张卡放不下的问题，但 token 必须跨卡去找自己的专家。" },
  { cat: "moe", term: "共享专家（shared expert）", meaning: "每个 token 都必经的专家，不参与路由选择。", why: "承担通用知识，让路由专家更专注；它的计算可以用来掩盖 All-to-All 的通信时间。" },
  { cat: "moe", term: "容量因子（capacity factor）", meaning: "每个专家一次最多接收多少 token 的上限，等于平均值乘以这个系数。", why: "用固定大小的缓冲区换掉动态形状；超过容量的 token 会被丢弃或绕过。" },
  { cat: "moe", term: "Token 丢弃（token dropping）", meaning: "专家满员时，多出来的 token 不经过这个专家，直接走残差连接。", why: "保证吞吐稳定，但会损失这部分 token 的专家计算；DeepSeek-V3 报告称训练和推理均不丢 token。" },
  { cat: "moe", term: "辅助均衡损失（auxiliary loss）", meaning: "额外加进训练目标的一项，专门惩罚各专家负载不均。", why: "防止路由塌缩到少数专家，但系数过大会干扰主目标、影响模型质量。" },
  { cat: "moe", term: "无辅助损失均衡（aux-loss-free）", meaning: "给每个专家加一个只影响选择的偏置，按负载动态调整，不改动损失函数。", why: "DeepSeek-V3 用它在不损伤主目标的前提下推平负载。" },
  { cat: "moe", term: "热点专家 / 掉队者（straggler）", meaning: "被分到过多 token 的专家，以及因此拖慢整层的那张卡。", why: "All-to-All 是同步操作，一层的耗时等于最慢那张卡的耗时。" },
  { cat: "net", term: "All-to-All", meaning: "集合通信的一种：每张卡都给其他每张卡发一份不同的数据。", why: "MoE 前向要做两次：dispatch 把 token 发往专家，combine 把结果送回原卡。" },
  { cat: "net", term: "Dispatch / Combine", meaning: "Dispatch：按路由结果把 token 分发出去；Combine：把专家输出取回并按门控权重加权求和。", why: "两步都在关键路径上，combine 常用更高精度传输，所以往往比 dispatch 更重。" },
  { cat: "net", term: "NVLink / InfiniBand（IB）/ RDMA", meaning: "NVLink 是节点内 GPU 直连；IB 是节点间网络；RDMA 让网卡直接读写远端显存。", why: "节点内外带宽差距很大，MoE 通信库的核心就是尽量把流量留在 NVLink 上。" },
  { cat: "net", term: "节点受限路由（node-limited routing）", meaning: "限制每个 token 最多只能发往 M 个节点上的专家。", why: "DeepSeek-V3 取 M = 4，压住跨节点 IB 流量，再在节点内用 NVLink 转发。" },
  { cat: "net", term: "通信计算重叠", meaning: "一个 micro-batch 在算的时候，另一个 micro-batch 在传数据。", why: "把 All-to-All 的时间藏到计算后面，是大规模 EP 训练和推理能否跑满 GPU 的关键。" },
  { cat: "net", term: "DualPipe / 双 micro-batch 重叠", meaning: "DeepSeek-V3 的流水线调度，把前向和反向的计算块与通信块交错排布。", why: "论文称借此让跨节点专家通信几乎被完全掩盖。" },
  { cat: "net", term: "SM 占用（通信用 SM）", meaning: "通信 kernel 本身也要占用 GPU 的计算单元（SM）来搬数据。", why: "通信占的 SM 越多，留给矩阵乘的越少；DeepEP 等库专门优化这一点。" },
  { cat: "news", term: "可信执行环境（TEE）/ 机密计算", meaning: "硬件隔离出的加密运行区域，连云服务商的运维也看不到里面的数据。", why: "OpenAI Private Inference 用它处理部分安全审查流量，并靠远程证明发放解密密钥。" },
  { cat: "news", term: "远程证明（attestation）", meaning: "硬件出具证明，说明里面跑的确实是指定的软件版本和策略。", why: "OpenAI 白皮书称只有证明通过才下发密钥；但目前未公开客户可自行逐次验证的流程。" },
  { cat: "news", term: "投机解码草稿模型（draft model）", meaning: "一个小模型先猜出几个词，大模型一次性校验，猜对的直接采纳。", why: "腾讯 DFly2 是 Hy4 的草稿模型，块大小 6，复用目标模型的稀疏 KV，不额外占 KV 显存。" },
  { cat: "news", term: "每美元 token 数（tokens per dollar）", meaning: "在给定交互速度下，花一美元能产出多少 token。", why: "SemiAnalysis 用它比较 Trainium3、TPUv7 与英伟达 GB300；成本部分含模型化的拥有成本。" },
  { cat: "news", term: "信用违约互换（CDS）", meaning: "为债券违约买的「保险」，价格越高说明市场认为违约越可能。", why: "CoreWeave 五年期 CDS 创纪录，被解读为 AI 基建借债融资的压力信号。" },
  { cat: "news", term: "PASO", meaning: "阿根廷全国强制性开放同步初选，正式大选前先举行一轮全民初选。", why: "参议院通过暂停 2027 年 PASO，去掉了一次早期民意检验，被视为利好米莱连任。" },
  { cat: "news", term: "多年期财政框架（MFF）", meaning: "欧盟七年一期的总预算框架。", why: "2028–2034 年预算峰会未达成协议，荷兰等「节俭国家」要求进一步压缩。" },
  { cat: "news", term: "极化激元（polariton）", meaning: "光与物质振动强耦合后形成的混合准粒子状态。", why: "复旦团队预印本据 71 THz 信号提出线粒体中存在这种量子态，属推断，尚未被直接观测。" },
  { cat: "news", term: "工会承认协议（union recognition）", meaning: "雇主正式承认某工会代表员工进行集体谈判。", why: "Rockstar 英国员工投票否决与 IWGB 的承认协议，工会仍存在但公司无须与其谈判。" },
];

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function renderArch(theme: Theme) {
  const c = theme.dataviz.categorical;
  const gpus = [0, 1, 2, 3];
  return (
    <svg width="100%" viewBox="0 0 720 340" role="img" aria-label="MoE 层专家并行数据流示意：路由、dispatch、专家计算、combine">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>一个 MoE 层在 4 张卡上的数据流（专家并行，示意）</text>
      {txt(theme, 70, 58, "① 注意力 + 路由", 13, "middle", theme.text.primary)}
      {txt(theme, 250, 58, "② Dispatch All-to-All", 13, "middle", c[3])}
      {txt(theme, 430, 58, "③ 本地专家 GEMM", 13, "middle", theme.text.primary)}
      {txt(theme, 610, 58, "④ Combine All-to-All", 13, "middle", c[3])}
      {gpus.map((g) => {
        const y = 76 + g * 62;
        return (
          <g key={g}>
            <rect x="20" y={y} width="100" height="46" rx="8" fill={c[0]} fillOpacity={0.14} stroke={c[0]} />
            {txt(theme, 70, y + 20, "GPU" + g + " token", 12, "middle", theme.text.primary)}
            {txt(theme, 70, y + 36, "打分 → 选 top-k", 11, "middle")}
            <rect x="380" y={y} width="100" height="46" rx="8" fill={c[2]} fillOpacity={0.16} stroke={c[2]} />
            {txt(theme, 430, y + 20, "专家 E" + (2 * g) + "、E" + (2 * g + 1), 12, "middle", theme.text.primary)}
            {txt(theme, 430, y + 36, "分组矩阵乘", 11, "middle")}
            <rect x="560" y={y} width="100" height="46" rx="8" fill={c[1]} fillOpacity={0.14} stroke={c[1]} />
            {txt(theme, 610, y + 20, "GPU" + g + " 输出", 12, "middle", theme.text.primary)}
            {txt(theme, 610, y + 36, "按门控权重加和", 11, "middle")}
          </g>
        );
      })}
      {gpus.map((s) => gpus.map((d) => (
        <line key={"d" + s + d} x1="120" y1={99 + s * 62} x2="380" y2={99 + d * 62} stroke={c[3]} strokeOpacity={s === d ? 0.7 : 0.28} strokeWidth={s === d ? 2 : 1.2} />
      )))}
      {gpus.map((s) => gpus.map((d) => (
        <line key={"c" + s + d} x1="480" y1={99 + s * 62} x2="560" y2={99 + d * 62} stroke={c[3]} strokeOpacity={s === d ? 0.7 : 0.28} strokeWidth={s === d ? 2 : 1.2} />
      )))}
      {txt(theme, 360, 330, "每条连线都是一次点对点发送：N 张卡就有 N×N 条，跨节点的那部分最贵", 12, "middle", theme.text.tertiary)}
    </svg>
  );
}

function renderBalance(theme: Theme, bal: Bal) {
  const c = theme.dataviz.categorical;
  const loads = LOADS[bal];
  const gpuLoad = [0, 1, 2, 3].map((g) => loads[2 * g] + loads[2 * g + 1]);
  const maxG = Math.max(...gpuLoad);
  const eff = Math.round((25 / maxG) * 100);
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="各专家与各 GPU 负载分布对比示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>各专家分到的 token 占比（%，示意）</text>
      {loads.map((v, i) => {
        const h = v * 5.5;
        const hot = Math.floor(i / 2) === gpuLoad.indexOf(maxG);
        return (
          <g key={i}>
            <rect x={40 + i * 46} y={230 - h} width="32" height={h} rx="3" fill={hot ? c[3] : c[0]} fillOpacity={0.8} />
            {txt(theme, 56 + i * 46, 224 - h, String(v), 12, "middle", theme.text.primary)}
            {txt(theme, 56 + i * 46, 248, "E" + i, 12, "middle")}
          </g>
        );
      })}
      {[0, 1, 2, 3].map((g) => txt(theme, 79 + g * 92, 268, "GPU" + g, 12, "middle", theme.text.tertiary))}
      <line x1="34" y1={230 - 12.5 * 5.5} x2="400" y2={230 - 12.5 * 5.5} stroke={theme.text.tertiary} strokeDasharray="4 4" />
      {txt(theme, 404, 230 - 12.5 * 5.5 + 4, "理想 12.5%", 11, "start", theme.text.tertiary)}
      {txt(theme, 470, 70, "每张卡的负载（两个专家之和）", 13, "start", theme.text.primary)}
      {gpuLoad.map((v, g) => (
        <g key={"g" + g}>
          {txt(theme, 470, 102 + g * 30, "GPU" + g, 12)}
          <rect x="520" y={90 + g * 30} width={v * 4.4} height="16" rx="3" fill={v === maxG ? c[3] : c[1]} fillOpacity={0.8} />
          {txt(theme, 526 + v * 4.4, 103 + g * 30, v + "%", 12, "start", theme.text.primary)}
        </g>
      ))}
      {txt(theme, 470, 232, "层耗时 ∝ 最忙的卡 = " + maxG + "%", 13, "start", theme.text.primary)}
      {txt(theme, 470, 254, "相对理想（25%）的效率 ≈ " + eff + "%", 13, "start", eff < 85 ? c[3] : c[1])}
    </svg>
  );
}

function renderOverlap(theme: Theme, ovl: Ovl) {
  const c = theme.dataviz.categorical;
  const scale = 22;
  type Blk = { lane: number; start: number; len: number; label: string; kind: "comp" | "comm" };
  const serial: Blk[] = [
    { lane: 0, start: 0, len: 4, label: "A 注意力", kind: "comp" },
    { lane: 1, start: 4, len: 3, label: "A dispatch", kind: "comm" },
    { lane: 0, start: 7, len: 4, label: "A 专家", kind: "comp" },
    { lane: 1, start: 11, len: 3, label: "A combine", kind: "comm" },
    { lane: 0, start: 14, len: 4, label: "B 注意力", kind: "comp" },
    { lane: 1, start: 18, len: 3, label: "B dispatch", kind: "comm" },
    { lane: 0, start: 21, len: 4, label: "B 专家", kind: "comp" },
    { lane: 1, start: 25, len: 3, label: "B combine", kind: "comm" },
  ];
  const overlap: Blk[] = [
    { lane: 0, start: 0, len: 4, label: "A 注意力", kind: "comp" },
    { lane: 0, start: 4, len: 4, label: "B 注意力", kind: "comp" },
    { lane: 1, start: 4, len: 3, label: "A dispatch", kind: "comm" },
    { lane: 0, start: 8, len: 4, label: "A 专家", kind: "comp" },
    { lane: 1, start: 8, len: 3, label: "B dispatch", kind: "comm" },
    { lane: 0, start: 12, len: 4, label: "B 专家", kind: "comp" },
    { lane: 1, start: 12, len: 3, label: "A combine", kind: "comm" },
    { lane: 1, start: 16, len: 3, label: "B combine", kind: "comm" },
  ];
  const blks = ovl === "serial" ? serial : overlap;
  const end = Math.max(...blks.map((b) => b.start + b.len));
  return (
    <svg width="100%" viewBox="0 0 720 210" role="img" aria-label="两个 micro-batch 串行与通信计算重叠的时间线对比示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>{ovl === "serial" ? "串行：通信时 GPU 计算单元闲着" : "双 micro-batch 交错：A 在传时 B 在算"}</text>
      {txt(theme, 24, 78, "计算流", 13, "start", theme.text.primary)}
      {txt(theme, 24, 128, "通信流", 13, "start", theme.text.primary)}
      {blks.map((b, i) => (
        <g key={i}>
          <rect x={90 + b.start * scale} y={56 + b.lane * 50} width={b.len * scale - 3} height="34" rx="5" fill={b.kind === "comp" ? c[0] : c[3]} fillOpacity={b.label.startsWith("A") ? 0.85 : 0.5} />
          {txt(theme, 90 + b.start * scale + (b.len * scale - 3) / 2, 77 + b.lane * 50, b.label, 11, "middle", theme.text.primary)}
        </g>
      ))}
      <line x1={90 + end * scale} y1="48" x2={90 + end * scale} y2="150" stroke={theme.text.primary} strokeDasharray="4 3" />
      {txt(theme, 90 + end * scale, 168, "结束：" + end + " 个时间单位", 12, "middle", theme.text.primary)}
      {txt(theme, 24, 198, "假设：每块计算 4 单位、每次 All-to-All 3 单位（示意）；真实系统还要给通信 kernel 分 SM，重叠不会完全免费", 12, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderVolume(theme: Theme, tokens: number, k: number) {
  const c = theme.dataviz.categorical;
  const disp = tokens * k * HIDDEN * 1;
  const comb = tokens * k * HIDDEN * 2;
  const ib = 50e9; const nvl = 400e9;
  const ms = (b: number, bw: number) => (b / bw * 1000).toFixed(2) + " ms";
  const maxB = 16384 * 8 * HIDDEN * 2;
  const w = (b: number) => Math.max(4, (b / maxB) * 420);
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="单个 MoE 层前向 All-to-All 数据量与传输时间估算示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>每卡 {tokens.toLocaleString()} token、top-{k}、hidden {HIDDEN}：一层前向要发多少</text>
      {txt(theme, 24, 70, "Dispatch（FP8，1 字节）", 13)}
      <rect x="200" y="56" width={w(disp)} height="20" rx="3" fill={c[0]} fillOpacity={0.8} />
      {txt(theme, 208 + w(disp), 71, fmtBytes(disp), 13, "start", theme.text.primary)}
      {txt(theme, 24, 110, "Combine（BF16，2 字节）", 13)}
      <rect x="200" y="96" width={w(comb)} height="20" rx="3" fill={c[3]} fillOpacity={0.8} />
      {txt(theme, 208 + w(comb), 111, fmtBytes(comb), 13, "start", theme.text.primary)}
      {txt(theme, 24, 150, "若全走跨节点网络（按 50 GB/s 估）：dispatch " + ms(disp, ib) + " + combine " + ms(comb, ib), 13, "start", theme.text.primary)}
      {txt(theme, 24, 172, "若全走节点内 NVLink（按 400 GB/s 估）：dispatch " + ms(disp, nvl) + " + combine " + ms(comb, nvl), 13, "start", theme.text.primary)}
      {txt(theme, 24, 192, "上界估算：未扣除留在本卡的 token、按节点去重和重叠；带宽为示意整数，不是某台集群的实测", 12, "start", theme.text.tertiary)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [bal, setBal] = useState<Bal>("skew");
  const [ovl, setOvl] = useState<Ovl>("serial");
  const [tok, setTok] = useState<Tok>("4k");
  const [topk, setTopk] = useState<TopK>("8");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-27"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 26 日上午至 11 月 27 日上午约 24 小时内五个领域的要闻，并用交互示意图讲解 MoE 专家并行的 All-to-All 通信与负载均衡，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        美国新规生效后，英伟达暂停向东南亚四国发运 AI 服务器；CoreWeave 违约风险定价创新高，AI 基建融资压力外溢。OpenAI 试点基于 TEE 的 Private Inference，腾讯开源投机解码草稿模型 DFly2。泽连斯基警告俄方正准备新一轮大规模空袭；伊朗来源无人机在科威特致两名意大利人死亡。时间均为北京时间（UTC+8）。
      </Callout>

      <Metrics
        metrics={[
          { value: "4 国", label: "英伟达暂停 AI 服务器发运", detail: "马来西亚、新加坡、泰国、印尼；美国商务部 11 月 19 日新规要求许可" },
          { value: "1,314 bp", label: "CoreWeave 五年期 CDS", detail: "创纪录，约隐含五年内 68% 的违约概率（Yahoo Finance 引述）" },
          { value: "≈ 224 MiB", label: "每卡 4K token、top-8 一层 dispatch", detail: "示意：hidden 7168、FP8 传输；combine 用 BF16 再翻倍" },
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
            { label: "AI 每日一学：MoE All-to-All 与负载均衡", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 试点 TEE 私有推理；SemiAnalysis 测得 Trainium3、TPUv7 每美元性能超 GB300；腾讯开源 DFly2；蚂蚁开源 Ming-Image-0.2-Design；OpenAI 修正 Codex 计费", "推理的隐私、成本和速度三条线同时推进，非英伟达芯片在推理性价比上拿到第三方数据"],
              ["科技", "英伟达暂停东南亚服务器发运；华强北仍有 B300 报价、CBS 揭两家「美国」买家为中资；CoreWeave CDS 创新高；三部门印发新一代通信网方案；美国永久禁售中国网联车法案冲刺", "芯片管制与漏洞并存，AI 基建融资承压；中国 6G 路线进入政策文件"],
              ["政治", "泽连斯基预警俄大规模空袭、俄乌交换遗体；科威特无人机袭击致两名意大利人死亡；欧盟预算峰会无果；阿根廷参院通过暂停初选；中印边境会谈后中方重申藏南立场", "俄乌、中东、欧盟财政、拉美选举与中印边界同时出现新变量"],
              ["人文", "Nature 报道「AI 破解公钥密码」传闻；复旦线粒体量子态预印本引争议；Nature 报道卵子黏连蛋白修复研究；加拿大拟设艺术家税收抵免；梅西感恩节游行百年首次因天气延期", "前沿学术的「声称」与「证实」需要分开看；文化政策与城市传统受到关注"],
              ["游戏", "GTA VI 欧洲实体销量破纪录；Rockstar 英国员工否决工会承认；Team Cherry 今晚直播 Silksong 资料片；腾讯《狩》公布；传英伟达削减游戏显卡供货；12 月 PS Plus 公布", "超级大作带动零售回暖，同时显卡供给与行业劳资问题仍是变量"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="私有推理、推理芯片性价比、投机解码与国产开源">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 试点 Private Inference：用可信执行环境处理请求", detail: "白皮书称，工作负载运行在硬件隔离的 TEE 中，只有远程证明确认软件与策略版本后才发放解密密钥；目前覆盖的是符合条件的安全审查推理，并非所有 API 请求。多家媒体指出，OpenAI 尚未公开 TEE 硬件型号、支持的模型，以及客户可自行逐次验证的证明流程。", meta: "OpenAI 白皮书 · sysnote · 2026-11" },
              { lead: "02", title: "SemiAnalysis InferenceX 纳入 Trainium3 与 TPUv7，每美元性能超过英伟达 GB300", detail: "在长上下文、多轮编码智能体负载下，Trainium3 首个 UltraServer 结果的每美元性能约为 GB300 NVL72 等的 2.28 倍（标注为官方预览，主要来自更低的模型化拥有成本）；TPUv7 在 Qwen3.5 FP8、每用户 200 tok/s 档位下每美元 token 数最高约为 GB300 NVL72 的 2.17 倍。", meta: "SemiAnalysis InferenceX · 2026-11-26" },
              { lead: "03", title: "腾讯混元开源投机解码草稿模型 DFly2，Hy4 flash 长文本生成最高提速 4.2 倍", detail: "DFly2 复用目标模型的稀疏 KV Cache 和 indexer 选出的最多 2048 个位置，不额外占 KV 显存，长上下文下计算量固定；Hy4-flash 版块大小为 6（1 个锚点 + 5 个草稿 token），训练代码在 AngelSpec，可用 vLLM 部署。", meta: "IT之家 · Hugging Face · 2026-11-26" },
              { lead: "04", title: "蚂蚁 inclusionAI 以 MIT 协议开源 6B 设计类图像模型 Ming-Image-0.2-Design", detail: "这是一个 6B 参数的 DiT 模型，主打 UI、信息图、海报等文字密集型设计图，官方称改进了复杂构图、光照和文字渲染；权重在 Hugging Face，推理代码在 GitHub，MIT 协议允许商用。", meta: "Hugging Face · GitHub · 2026-11-26" },
              { lead: "05", title: "OpenAI 修正 GPT-6.2 Astra/Sol 计费错误，Codex 额度消耗加快", detail: "上线时错误的折扣导致用量被少算。修正后，同样的工作在 Astra 上触达上限快 40%、Sol 快 25%；过去的用量不追溯，Go、Plus、Pro、Business 用户各补一次可存起来的额度重置。", meta: "OpenAI 社区 · heise · 2026-11" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Private Safety Processing Overview（白皮书 PDF）", site: "OpenAI", href: "https://openaiassets.blob.core.windows.net/$web/pdf/c7284810-2252-462f-803e-075b0c95bccb/psp-whitepaper.pdf" },
              { title: "OpenAI pitches Private Inference for business prompts, but its own white paper limits it to safety review for now", site: "sysnote", href: "https://sysnote.net/news/openai-pitches-private-inference-for-business-prompts-but-its-own-white-paper-li" },
              { title: "TPU v7 (Ironwood) vs GB300 NVL72: AgentX Results", site: "SemiAnalysis InferenceX", href: "https://inferencex.semianalysis.com/hardware/tpu-v7-ironwood-vs-gb300-nvl72-agentx-results" },
              { title: "Trainium3 and TPU beat Nvidia on perf per dollar in SemiAnalysis AgentX", site: "ReadModel", href: "https://readmodelmag.com/stories/trainium-tpu-inferencex-nvidia" },
              { title: "让 Hy4 flash 吐字提速 4.2 倍，腾讯混元开源新一代草稿模型 DFly2", site: "IT之家", date: "2026-11-26", href: "https://www.ithome.com/1/032/929.htm" },
              { title: "AngelSlim/Hy4-flash-DFly2-B6", site: "Hugging Face", href: "https://huggingface.co/AngelSlim/Hy4-flash-DFly2-B6" },
              { title: "inclusionAI/Ming-Image-0.2-Design", site: "Hugging Face", href: "https://huggingface.co/inclusionAI/Ming-Image-0.2-Design" },
              { title: "Codex used less of your allowance than intended", site: "OpenAI Community", href: "https://community.openai.com/t/codex-used-less-of-your-allowance-than-intended/1420514" },
              { title: "OpenAI corrects billing error: GPT-6.2 limits arrive sooner", site: "heise online", href: "https://www.heise.de/en/news/OpenAI-corrects-billing-error-GPT-6-2-limits-arrive-sooner-11539518.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片管制与漏洞、AI 基建融资、通信网规划与网联车">
          <Rows
            rows={[
              { lead: "01", title: "英伟达暂停向马来西亚、新加坡、泰国、印尼发运先进芯片服务器", detail: "据 FT 报道（路透转述），英伟达已通知戴尔、超微等合作伙伴暂停发运，评估如何遵守美国商务部 11 月 19 日生效的新规。新规以转移风险为由，要求向这四国出口或在其境内转让先进芯片须获许可；满足报告要求的美国总部最终用户可能豁免。", meta: "FT / 路透 · DCD · 美国联邦公报 · 2026-11-26" },
              { lead: "02", title: "管制漏洞：华强北仍有 B300 服务器报价，两家「加州」英伟达优先合作伙伴实为中资控股", detail: "《华盛顿邮报》称，深圳华强北商贩对 Blackwell B300 服务器报价约 300 万–340 万美元，但真伪无法核实。CBS 调查称，英伟达「优先」伙伴 RiCloud AI 与「精英」伙伴 Aivres 的母公司均为中资企业；两家公司均未被指控违法。", meta: "华盛顿邮报 · CBS News · 2026-11-25/26" },
              { lead: "03", title: "CoreWeave 违约风险定价创纪录，AI 基建借债融资承压", detail: "CoreWeave 五年期 CDS 升至创纪录的 1,314 个基点，约隐含五年内 68% 的违约概率；其 2032 年到期债券跌至面值约 74.9%。彭博称 CoreWeave 与英伟达的信用风险指标同创新高，市场担心新云厂商需要不断融资而现金流偏弱。", meta: "彭博 · Yahoo Finance · CNBC · 2026-11-25" },
              { lead: "04", title: "工信部等三部门印发《新一代通信网建设实施方案》：到 2030 年建成新一代通信网，适时开展 6G 建设", detail: "经国务院同意印发，提出到 2030 年建成覆盖完善、性能领先的新一代通信网，并「适时开展 6G 网络建设」「适时启动 6G 商用」。澎湃新闻援引产业判断，首版 6G 国际标准预计 2029 年发布，2030 年前后具备商用条件。", meta: "中国政府网 · 新华网 · 澎湃新闻 · 2026-11-26" },
              { lead: "05", title: "美国永久禁售中国网联车法案冲刺，力争 12 月语音表决", detail: "两党参议员 Moreno 与 Slotkin 提出的《网联汽车安全法》将永久禁止与中国、俄罗斯、伊朗、朝鲜相关的网联车辆及软硬件，已过参院商务委员会；此前因车企关切推迟，发起人正争取在跛脚鸭会期通过，众院版本仍在委员会。", meta: "Politico · Congress.gov · 2026-11-26" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Nvidia halts server shipments to four Southeast Asian countries, FT reports", site: "Reuters / Investing.com", href: "https://www.investing.com/news/stock-market-news/nvidia-halts-server-shipments-to-four-southeast-asian-countries-ft-reports-5052112" },
              { title: "Nvidia halts server shipments to Malaysia, Singapore, Thailand, and Indonesia", site: "DCD", href: "https://www.datacenterdynamics.com/en/news/nvidia-halts-server-shipments-to-malaysia-singapore-thailand-and-indonesia-in-wake-of-new-dept-of-commerce-export-rule-report/" },
              { title: "Addressing Remote Access to Advanced Semiconductors", site: "Federal Register", date: "2026-11-19", href: "https://www.federalregister.gov/documents/2026/11/19/2026-23529/addressing-remote-access-to-advanced-semiconductors" },
              { title: "Cutting-edge Nvidia chips not hard to find for sale in China, despite U.S. ban", site: "The Washington Post", date: "2026-11-25", href: "https://www.washingtonpost.com/world/2026/11/25/top-nvidia-chips-are-still-offer-china-despite-us-ban/" },
              { title: "2 California companies are buying Nvidia's most advanced chips. Those companies are actually Chinese-owned", site: "CBS News", href: "https://www.cbsnews.com/news/nvidia-china-ai-chips-computing-sales/" },
              { title: "CoreWeave, Nvidia Credit Risk Hits Record as AI Debt Concerns Intensify", site: "Bloomberg", date: "2026-11-25", href: "https://www.bloomberg.com/news/articles/2026-11-25/coreweave-nvidia-credit-risk-hit-fresh-highs-as-ai-fears-mount" },
              { title: "CoreWeave's Swaps Price a 68% Default Chance", site: "Yahoo Finance", href: "https://finance.yahoo.com/markets/stocks/articles/coreweave-swaps-price-68-default-152127511.html" },
              { title: "新一代通信网建设实施方案（PDF）", site: "中国政府网", date: "2026-11-26", href: "https://www.gov.cn/zhengce/zhengceku/202611/P020261126496395362649.pdf" },
              { title: "《新一代通信网建设实施方案》印发", site: "新华网", date: "2026-11-26", href: "https://www.news.cn/info/20261126/fc1c68da2c514a068663e08fa5a89553/c.html" },
              { title: "China car ban at the 'one yard line' in Congress", site: "POLITICO", date: "2026-11-26", href: "https://www.politico.com/news/2026/11/26/congress-china-cars-autos-ban-lame-duck-01183667" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="俄乌、中东、欧盟预算、阿根廷选举与中印边界">
          <Rows
            rows={[
              { lead: "01", title: "泽连斯基：俄方正在完成新一轮大规模空袭准备；俄乌交换阵亡士兵遗体", detail: "泽连斯基 11 月 26 日称，打击目标包括能源设施、物流网络和城市基本服务，呼吁民众未来几天留意防空警报。同日双方在白俄罗斯—乌克兰边境交换遗体：乌方接收 250 具俄方称属乌军的遗体，向俄方移交 22 具。", meta: "乌克兰总统府 · 美联社 · 新华社 · 2026-11-26" },
              { lead: "02", title: "伊朗来源无人机袭击科威特防空站点，两名意大利技术人员遇难", detail: "两人为莱茵金属公司员工，当时正在维护 Skyguard 雷达；一名科威特军官和一名巴基斯坦人受伤。意大利和科威特将袭击归咎于伊朗，德黑兰否认并提出联合调查。同日以色列空袭加沙至少致 10 人死亡。", meta: "DW · BBC · 美联社 · 2026-11-26" },
              { lead: "03", title: "欧盟 2028–2034 年预算峰会无果，压力转向圣诞前峰会", detail: "欧洲理事会主席科斯塔提出约 1.78 万亿欧元方案，比欧委会草案少 10%，但荷兰等「节俭国家」要求进一步削减并压缩农业与凝聚力支出；荷兰首相耶滕称方案不可接受，峰会提前结束。", meta: "路透社 · EUobserver · DW · 2026-11-26" },
              { lead: "04", title: "阿根廷参议院以 43 票对 29 票通过暂停 2027 年初选（PASO）", detail: "法案意在简化选举、降低成本，但也去掉了大选前的一次全民民意检验，被视为利好米莱连任；还需众议院通过才能生效。", meta: "彭博 · 路透社 · Ámbito · 2026-11-26" },
              { lead: "05", title: "中印军长级会谈后，中国国防部重申「藏南是中国领土」", detail: "双方在阿鲁纳恰尔方向举行近 10 天的第二轮军长级会谈，聚焦边境管控规程、避免对峙和入冬前保持沟通。国防部发言人称边境形势「总体稳定」，同时重申中方从不承认所谓「阿鲁纳恰尔邦」。", meta: "京报网 · The Hindu · 2026-11-26" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Unfortunately, We Have Information That the Russians Are Preparing Another Massive Strike", site: "乌克兰总统府", date: "2026-11-26", href: "https://www.president.gov.ua/en/news/mayemo-na-zhal-informaciyu-pro-pidgotovku-rosiyanami-novogo-107521" },
              { title: "Zelenskyy warns of imminent major Russian attack on Ukraine's power grid", site: "AP News", href: "https://apnews.com/article/russia-ukraine-war-zelenskyy-power-122f7f187eea20d4d2b659692b4c4f1e" },
              { title: "Russia, Ukraine exchange bodies of fallen soldiers in Belarus", site: "新华社英文", date: "2026-11-27", href: "https://english.news.cn/20261127/1350584593924fcf98b27e7ccd077b1c/c.html" },
              { title: "Iranian drone attack kills 2 Italians in Kuwait", site: "DW", href: "https://www.dw.com/en/iranian-drone-attack-kills-2-italians-in-kuwait/a-80064974" },
              { title: "Two Italians killed in strike in Kuwait, as Iran denies responsibility", site: "BBC", href: "https://www.bbc.com/news/articles/c39w9y5dx4k5o" },
              { title: "EU's Costa aims to bring leaders closer to budget deal, as objections remain", site: "Reuters", date: "2026-11-26", href: "https://www.reuters.com/3fec1b0a85a0/world/eus-costa-aims-bring-leaders-closer-budget-deal-objections-remain-2026-11-26/" },
              { title: "EU leaders leave Brussels with no budget deal, piling pressure on Christmas summit", site: "EUobserver", href: "https://euobserver.com/252027/eu-leaders-leave-brussels-with-no-budget-deal-piling-pressure-on-christmas-summit/" },
              { title: "Argentina Senate Approves Bill to Suspend Primaries in Boost for Milei", site: "Bloomberg", date: "2026-11-26", href: "https://www.bloomberg.com/news/articles/2026-11-26/argentina-senate-approves-bill-to-suspend-primaries-in-boost-for-milei" },
              { title: "国防部：藏南是中国领土，中方从不承认印度非法设立的所谓「阿鲁纳恰尔邦」", site: "京报网", date: "2026-11-26", href: "https://news.bjd.com.cn/2026/11/26/12044905.shtml" },
              { title: "Situation in India-China border areas remains 'generally stable', says China", site: "The Hindu", href: "https://www.thehindu.com/news/international/situation-in-india-china-border-areas-remain-generally-stable-says-china/article71745929.ece" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="学术前沿的传闻与证据、文化政策与城市传统">
          <Rows
            rows={[
              { lead: "01", title: "Nature：「AI 已破解互联网加密」传闻震动学界，但无任何证实", detail: "传闻源自 Scott Aaronson 称听说 OpenAI 或 Anthropic 手握密码学「重磅」成果。截至目前，两家公司都未发布或确认多项式时间分解算法，也没有攻破 RSA、椭圆曲线或后量子密码的公开证据；Aaronson 本人也说具体说法可能已被走样。", meta: "Nature · The Quantum State · 2026-11-25/26" },
              { lead: "02", title: "复旦团队预印本称在活细胞线粒体中发现「量子态」，争议不小", detail: "bioRxiv 预印本报告了一个只在完整线粒体中出现的 71.0 THz 红外信号，并据模型提出这是光与物质耦合的「线粒体极化激元」。多方评论指出，量子态是由模型拟合推断而非直接观测，经典解释尚未排除，且未经同行评审。", meta: "bioRxiv · ScienceAlert · 2026-11" },
              { lead: "03", title: "Nature：人工「染色体胶水」蛋白在小鼠中稳定衰老卵子", detail: "研究者设计的 TALhesin 蛋白在小鼠衰老卵子中恢复了染色体黏连，减少姐妹染色单体过早分离，未来或可用于改善辅助生殖；目前仍是动物研究。", meta: "Nature · 2026-11-26" },
              { lead: "04", title: "加拿大 2026 预算拟设「加拿大创作抵免」：艺术创作净收入最多 4.5 万加元免税", detail: "这是一项不可退还的联邦所得税抵免，覆盖原创艺术作品的合格净营业收入。艺术家组织 CARFAC 表示欢迎但称细节不足：哪些职业和收入（版税、演出、教学、补助、作品销售）算数尚未界定，政府计划 2027 年春季公布细则。", meta: "CBC · CARFAC · 加拿大 2026 预算 · 2026-11" },
              { lead: "05", title: "第 100 届梅西感恩节游行首次因天气延期至周六", detail: "受强风暴雨影响，游行由 11 月 26 日改到 11 月 28 日（美东时间 8:30 开始）。美联社称这是游行史上首次因天气延期；同期风暴导致美国数百架次航班取消、逾 90 万用户停电。", meta: "美联社 · NBC · PBS · 2026-11-26" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Has AI just cracked Internet encryption? Rumoured 'bombshell' stuns scientists", site: "Nature", href: "https://www.nature.com/articles/d41586-026-03875-6" },
              { title: "Scott Aaronson says he has heard unconfirmed rumors of AI polynomial-time factoring", site: "The Quantum State", date: "2026-11-25", href: "https://quantumstate.news/news/2026/11/25/scott-aaronson-unconfirmed-rumors-of-ai-factoring" },
              { title: "A quantum state of mitochondria in the living cell", site: "bioRxiv", href: "https://www.biorxiv.org/content/10.64898/2026.09.10.750628v1" },
              { title: "Chinese Scientists Say They've Detected A Quantum State Inside Living Cells", site: "ScienceAlert", href: "https://www.sciencealert.com/chinese-scientists-say-theyve-detected-a-quantum-state-inside-living-cells" },
              { title: "Chromosome 'glue' could boost fertility by stabilizing ageing eggs", site: "Nature", href: "https://www.nature.com/articles/d41586-026-03874-7" },
              { title: "Tax relief could be coming for Canadian artists — but how does it work?", site: "CBC News", href: "https://www.cbc.ca/news/entertainment/canada-creative-credit-9.7413309" },
              { title: "Budget Measures to Improve Artists' Incomes - More Details Needed", site: "CARFAC", href: "https://www.carfac.ca/en/news/2026-budget-measures" },
              { title: "Bad weather postpones Macy's Thanksgiving Day Parade for first time ever", site: "AP News", href: "https://apnews.com/article/macys-thanksgiving-parade-postponed-weather-cdc870899c8dc2d32a0ac3d86119b3ba" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="GTA VI 销量与劳资、独立大作资料片、新作公布与显卡供给">
          <Rows
            rows={[
              { lead: "01", title: "GTA VI 欧洲实体版销量破纪录：英国 2019 年来最大、法国首周逾百万", detail: "英国首 3 天实体销售额 3200 万英镑，为 2019 年《FIFA 20》以来最大实体首发，NielsenIQ 称带动英国游戏零售周销售额增长 99%；法国首周卖出 104.6 万份盒装，仅次于 GTA 5，居法国史上第二。", meta: "NielsenIQ · The Game Business · VGChartz · 2026-11" },
              { lead: "02", title: "Rockstar 英国员工以 75.3% 否决与 IWGB 工会的承认协议", detail: "投票共 1544 人参与，投票率 93.2%，支持率 24.7%。工会仍然存在并可继续发展会员，但 Rockstar 无须与其代表进行集体谈判；支持者表示会「继续抗争」。", meta: "Polygon · GamesRadar+ · The Independent · 2026-11-26" },
              { lead: "03", title: "Team Cherry 今晚 23:00 直播「Cherry Time!」，带来 Silksong 免费资料片「Sea of Sorrow」新消息", detail: "直播定于太平洋时间 11 月 27 日 7:00，即北京时间 11 月 27 日 23:00，在 YouTube 播出，官方称还有其他「令人兴奋的公告」。", meta: "Team Cherry · Gematsu · Game Informer · 2026-11-25" },
              { lead: "04", title: "腾讯魔方公布街头风多人动作新作《狩》（SHOTIME）", detail: "PC 与移动端跨平台，主打跑酷、滑板和近战，含 1v1、3v3 和小队大逃杀模式；轻击、重击、反击构成「石头剪刀布」式克制，反击成功触发 SHOTIME 连段。首次限量测试计划在 2027 年 1 月。", meta: "3DM · GamingOnPhone · 2026-11-25" },
              { lead: "05", title: "传英伟达本财季削减游戏显卡供货 20%–30%；12 月 PS Plus 阵容公布", detail: "VideoCardz 援引 Board Channels 称削减针对中国市场，涉及 2026 年 11 月至 2027 年 1 月，未点名具体型号，英伟达未确认。另外，索尼公布 12 月 PS Plus 会免：《托尼·霍克职业滑板 3+4》《龙珠 超宇宙 2》《失忆症：地堡》，官方领取期为 12 月 1 日至 2027 年 1 月 4 日。", meta: "VideoCardz · PlayStation Blog · 2026-11-25/26" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "GTA VI sends UK games retail sales soaring 99% to £142m in launch week", site: "NielsenIQ", href: "https://nielseniq.com/global/en/news-center/2026/gta-vi-sends-uk-games-retail-sales-soaring-99-to-142m-in-launch-week/" },
              { title: "GTA 6 Has Second Biggest Retail Launch in French History With Over 1 Million Sold", site: "VGChartz", href: "https://www.vgchartz.com/article/469729/gta-6-has-second-biggest-retail-launch-in-french-history-with-over-1-million-sold/" },
              { title: "GTA 6 Developers Have Voted Against Unionization by 75% to 25%", site: "Polygon", href: "https://www.polygon.com/rockstar-game-workers-union-vote-gta-6/" },
              { title: "Following GTA 6 release, Rockstar workers vote against union recognition deal", site: "GamesRadar+", href: "https://www.gamesradar.com/games/grand-theft-auto/following-gta-6-release-rockstar-workers-vote-against-union-recognition-deal-but-those-in-favor-vow-to-keep-fighting/" },
              { title: "Join us in 48 hours for Cherry Time!", site: "Team Cherry", href: "https://www.teamcherry.com.au/blog/cherrytimeannounce" },
              { title: "Cherry Time! broadcast set for November 27 featuring Hollow Knight: Silksong free expansion 'Sea of Sorrow'", site: "Gematsu", href: "https://www.gematsu.com/2026/11/cherry-time-broadcast-set-for-november-27-featuring-exciting-announcements-and-hollow-knight-silksong-free-expansion-sea-of-sorrow" },
              { title: "腾讯魔方《狩》公开首支宣传片及实机演示 开启 SHOTIME 首测招募", site: "3DM", href: "https://www.3dmgame.com/news/202611/3961232.html" },
              { title: "NVIDIA reportedly cuts gaming GPU supply by another 20-30% for Q4", site: "VideoCardz", href: "https://videocardz.com/newz/nvidia-reportedly-cuts-gaming-gpu-supply-by-another-20-30-for-q4" },
              { title: "PlayStation Plus Monthly Games for December", site: "PlayStation.Blog", date: "2026-11-25", href: "https://blog.playstation.com/2026/11/25/playstation-plus-monthly-games-for-december-tony-hawks-pro-skater-34-dragon-ball-xenoverse-2-amnesia-the-bunker/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：MoE 专家并行的 All-to-All 通信与负载均衡" id="learn" caption="前几期覆盖推理调度、KV 管理、量化、ZeRO/FSDP 与 FlashAttention；本期转到分布式训练与推理中的 MoE 通信链路">
          <Callout lead="一句话" tone="info">
            MoE 把计算量压下来了，却把压力转给了网络：每层都要把 token 发到专家所在的卡上（dispatch），算完再取回（combine）。这两次 All-to-All 和「热点专家」造成的负载不均，决定了 MoE 能不能真正跑满 GPU。
          </Callout>

          <Section heading="① 在链路中的位置与核心瓶颈">
            <Text>
              MoE 层替换了 Transformer 里的 FFN。专家太多放不进一张卡，于是用专家并行（EP）把专家分散到多张卡。瓶颈有两个：一是通信，每层两次 All-to-All 位于关键路径上，跨节点时带宽远低于 NVLink；二是同步，All-to-All 要等所有卡都到齐，最忙的那张卡决定整层耗时。
            </Text>
            {renderArch(theme)}
          </Section>

          <Section heading="② 底层机制：张量如何流转" caption="以 DeepSeek-V3 公开配置为例（256 个路由专家 + 1 个共享专家，每 token 选 8 个，最多发往 4 个节点）">
            <Steps
              steps={[
                { title: "路由打分：[T, H] → [T, E] → top-k", detail: "每张卡上的 T 个 token 经门控线性层得到对 E 个专家的分数，取最高的 k 个，记下专家编号和门控权重。DeepSeek-V3 还先选出最多 4 个节点，再在这些节点内挑专家。" },
                { title: "布局与计数：按目标卡排序", detail: "把 token 按目标专家（目标卡）重排成连续缓冲区，先交换「我要发给你几个」的计数，让接收方预留空间。这一步决定了后面能否用固定形状或需要动态形状。" },
                { title: "Dispatch All-to-All", detail: "每个 token 复制 k 份发出（同一节点内去重后可只跨网一次，再经 NVLink 转发）。为省带宽，DeepSeek-V3 在 dispatch 时用 FP8 传激活。" },
                { title: "专家计算：分组矩阵乘（Grouped GEMM）", detail: "每张卡把收到的 token 按本地专家分组，一次性算多个不同大小的矩阵乘。每个专家拿到的 token 数不固定，负载不均就在这里变成时间差。" },
                { title: "Combine All-to-All + 加权求和", detail: "专家输出按原路发回源卡，用门控权重加权求和，再加上共享专家输出和残差。DeepSeek-V3 的 combine 保留 BF16，数据量是 dispatch 的约两倍。" },
              ]}
            />
          </Section>

          <Section heading="负载均衡：前后对比" caption="切换策略，看 8 个专家、4 张卡的负载分布与整层效率（数字为示意）">
            <Segmented
              value={bal}
              onChange={setBal}
              options={[
                { value: "skew", label: "不做均衡" },
                { value: "aux", label: "辅助损失" },
                { value: "free", label: "无辅助损失偏置" },
              ]}
            />
            {renderBalance(theme, bal)}
            <Text>{BAL_NOTE[bal]}</Text>
          </Section>

          <Section heading="③ 量化直觉：一层前向要搬多少数据" caption="切换每卡 token 数和 top-k（hidden = 7168 取自 DeepSeek-V3；带宽为示意整数）">
            <Segmented
              value={tok}
              onChange={setTok}
              options={[
                { value: "1k", label: "1K token" },
                { value: "4k", label: "4K token" },
                { value: "16k", label: "16K token" },
              ]}
            />
            <Segmented
              value={topk}
              onChange={setTopk}
              options={[
                { value: "2", label: "top-2" },
                { value: "4", label: "top-4" },
                { value: "8", label: "top-8" },
              ]}
            />
            {renderVolume(theme, TOKS[tok], Number(topk))}
            <Text>
              直觉：通信量 ≈ token 数 × k × hidden × 每元素字节数，与专家总数无关。61 层里有 58 个 MoE 层，前向加反向一共要做约 4 次 All-to-All，所以「一层几毫秒」乘上去就是整步的大头，必须藏到计算后面。
            </Text>
          </Section>

          <Section heading="通信计算重叠：前后对比" caption="切换串行与双 micro-batch 交错，看同样的工作量总时长如何变化（示意时间单位）">
            <Segmented
              value={ovl}
              onChange={setOvl}
              options={[
                { value: "serial", label: "串行" },
                { value: "overlap", label: "交错重叠" },
              ]}
            />
            {renderOverlap(theme, ovl)}
            <Text>
              {ovl === "serial"
                ? "串行时，dispatch 和 combine 期间矩阵乘单元完全空转；示意中 28 个单位里有 12 个只在等网络。"
                : "把批次切成 A、B 两半交错执行：A 在网络上传时 B 在算注意力或专家。示意中总时长从 28 降到 19。DeepSeek-V3 的 DualPipe 和推理侧的双 micro-batch 重叠都是这个思路。"}
            </Text>
          </Section>

          <Section heading="④ 真实工程代价与适用边界">
            <Rows
              rows={[
                { lead: "网络", title: "跨节点 EP 很吃网络", detail: "EP 规模一旦跨出单机，All-to-All 主要走 IB/RoCE。没有高带宽、低延迟的 RDMA 网络时，往往只能把 EP 限制在节点内，或用节点受限路由压住跨节点流量。" },
                { lead: "SM", title: "通信也占计算资源", detail: "通信 kernel 要用 SM 搬数据和做格式转换。DeepSeek-V3 报告称在 H800 的 132 个 SM 中划出 20 个专门做通信；DeepEP 的低延迟模式则用不占 SM 的 hook 方式与计算重叠。" },
                { lead: "形状", title: "动态形状与容量的取舍", detail: "固定容量（capacity factor）让缓冲区大小可预测，但超出部分会被丢弃；不丢 token 则需要处理动态形状和更差的尾延迟。" },
                { lead: "质量", title: "均衡与模型质量相互牵制", detail: "辅助损失系数大了会伤主目标，小了又会塌缩到少数专家；偏置法避开了这个拉扯，但仍需监控每个专家的负载曲线和偏置更新速率。" },
                { lead: "推理", title: "推理侧更看重延迟", detail: "解码阶段每卡 token 很少，All-to-All 变成延迟主导而非带宽主导，需要专门的低延迟 kernel；同时热门专家可能需要冗余副本，在多张卡上各放一份分流。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "DeepSeek-V3 Technical Report（节点受限路由、无辅助损失均衡、DualPipe）", site: "arXiv 2412.19437", date: "2024", href: "https://arxiv.org/abs/2412.19437" },
                { title: "deepseek-ai/DeepEP：面向专家并行的高效通信库", site: "GitHub", href: "https://github.com/deepseek-ai/DeepEP" },
                { title: "GShard: Scaling Giant Models with Conditional Computation and Automatic Sharding", site: "arXiv 2006.16668", date: "2020", href: "https://arxiv.org/abs/2006.16668" },
                { title: "Auxiliary-Loss-Free Load Balancing Strategy for Mixture-of-Experts", site: "arXiv 2408.15664", date: "2024", href: "https://arxiv.org/abs/2408.15664" },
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
              { value: "moe", label: "MoE 机制" },
              { value: "net", label: "通信与网络" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
