import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Flow = "tp" | "sp";
type TStr = "2" | "4" | "8" | "16";
type Link = "nvlink" | "ib";
type GlossCat = "all" | "tp" | "comm" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学示意配置（全部为示意数字，非实测）----
const H = 8192; // 隐藏维度 h（示意）
const S = 4096; // 序列长度 s（示意）
const B = 1; // 微批大小 b（示意）
const A = 64; // 注意力头数 a（示意）
const TFLOPS = 400; // 每卡有效算力 400 TFLOPS（示意）
const BW_NVLINK = 450; // GB/s，机内 NVLink 单向有效带宽（示意）
const BW_IB = 50; // GB/s，跨机 400Gb/s 网卡（示意）

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function calc(t: number, link: Link) {
  const flops = 72 * B * S * H * H; // 每层前向+反向的 GEMM FLOPs ≈ 72·b·s·h²
  const computeMs = (flops / t / (TFLOPS * 1e12)) * 1000;
  const actBytes = S * B * H * 2; // 一个 [s,b,h] 的 bf16 激活
  const perAR = (2 * (t - 1) / t) * actBytes; // 环形 AllReduce 每卡发送量
  const bw = link === "nvlink" ? BW_NVLINK : BW_IB;
  const commMs = ((4 * perAR) / (bw * 1e9)) * 1000; // 每层前向 2 次 + 反向 2 次
  const weightGB = (12 * H * H * 2) / t / 1e9;
  return { computeMs, commMs, weightGB, perARMB: perAR / 1e6 };
}

function actGB(t: number) {
  const sbh = S * B * H;
  const att = (5 * A * S) / H;
  return [
    { label: "不切分", v: (sbh * (34 + att)) / 1e9 },
    { label: "TP", v: (sbh * (10 + 24 / t + att / t)) / 1e9 },
    { label: "TP + SP", v: (sbh * (34 / t + att / t)) / 1e9 },
    { label: "TP + SP + 选择性重算", v: (sbh * (34 / t)) / 1e9 },
  ];
}

function renderPosition(theme: Theme) {
  const c = theme.dataviz.categorical;
  const gpus = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg width="100%" viewBox="0 0 700 270" role="img" aria-label="3D 并行中张量并行的位置：机内 8 卡做 TP，跨机做流水线并行，再整体复制做数据并行">
      {txt(theme, 16, 24, "3D 并行的最内层：张量并行（TP）把「一层」切到机内 8 张卡上", 14, "start", theme.text.primary)}
      {[0, 1].map((n) => (
        <g key={"n" + n}>
          <rect x={16 + n * 300} y="44" width="270" height="120" rx="10" fill={theme.fill.secondary} fillOpacity={0.5} stroke={theme.text.tertiary} />
          {txt(theme, 28 + n * 300, 64, "服务器 " + (n + 1) + " · 流水线 stage " + (n + 1) + "（第 " + (n * 40 + 1) + "–" + (n * 40 + 40) + " 层）", 11.5, "start", theme.text.primary)}
          {gpus.map((g) => (
            <g key={"g" + g}>
              <rect x={28 + n * 300 + g * 31} y="76" width="26" height="40" rx="4" fill={c[1]} fillOpacity={0.3} stroke={c[1]} />
              {txt(theme, 41 + n * 300 + g * 31, 101, "G" + g, 10, "middle", theme.text.primary)}
            </g>
          ))}
          <rect x={28 + n * 300} y="124" width="246" height="26" rx="5" fill={c[1]} fillOpacity={0.14} stroke={c[1]} strokeDasharray="4 3" />
          {txt(theme, 151 + n * 300, 141, "NVLink 域：每层 4 次 AllReduce", 11, "middle", theme.text.primary)}
        </g>
      ))}
      <line x1="286" y1="104" x2="316" y2="104" stroke={c[2]} strokeWidth={2.5} />
      {txt(theme, 301, 92, "PP", 11, "middle", c[2])}
      <rect x="616" y="44" width="70" height="120" rx="10" fill={c[0]} fillOpacity={0.12} stroke={c[0]} strokeDasharray="4 3" />
      {txt(theme, 651, 96, "DP 副本", 11.5, "middle", theme.text.primary)}
      {txt(theme, 651, 114, "× N 组", 11.5, "middle", theme.text.primary)}
      {txt(theme, 16, 190, "通信频率：TP 每层都要同步（最频繁、在关键路径上）> PP 每个微批传一次激活 > DP 每步同步一次梯度", 12, "start", theme.text.primary)}
      {txt(theme, 16, 212, "所以放置规则是：TP 放在带宽最高的机内 NVLink，PP 跨机，DP 在最外层", 12, "start", theme.text.primary)}
      {txt(theme, 16, 240, "核心瓶颈：单层权重 + 激活放不下一张卡 → 必须切层内矩阵；但每层的 AllReduce 无法像 DDP 那样藏到计算背后", 11.5, "start", c[3])}
      {txt(theme, 16, 260, "图中层数、服务器数为示意", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderFlow(theme: Theme, flow: Flow) {
  const c = theme.dataviz.categorical;
  const sp = flow === "sp";
  const box = (x: number, y: number, w: number, label: string, sub: string, color: string, op = 0.2) => (
    <g>
      <rect x={x} y={y} width={w} height="42" rx="6" fill={color} fillOpacity={op} stroke={color} />
      {txt(theme, x + w / 2, y + 18, label, 12, "middle", theme.text.primary)}
      {txt(theme, x + w / 2, y + 34, sub, 10, "middle")}
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={theme.text.tertiary} strokeWidth={1.6} />;
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label={sp ? "张量并行加序列并行的 MLP 数据流：LayerNorm 按序列切分，AllGather 进、ReduceScatter 出" : "张量并行的 MLP 数据流：列切分 A、行切分 B、末尾一次 AllReduce"}>
      {txt(theme, 16, 22, sp ? "TP + 序列并行（SP）：LayerNorm/Dropout 也按序列切开，通信换成 AllGather + ReduceScatter" : "Megatron TP 的 MLP：先列切再行切，中间不用通信，末尾一次 AllReduce", 13.5, "start", theme.text.primary)}
      {box(10, 120, 118, sp ? "LayerNorm（分片）" : "LayerNorm（全量）", sp ? "X 片 [s/t, b, h]" : "X [s, b, h] 每卡一份", sp ? c[2] : c[3], sp ? 0.22 : 0.16)}
      {arrow(128, 141, 150, 141)}
      {box(150, 120, 90, sp ? "AllGather" : "f 算子", sp ? "拼回完整序列" : "前向恒等/反向 AllReduce", c[0], 0.2)}
      {arrow(240, 141, 262, 92)}
      {arrow(240, 141, 262, 190)}
      {box(262, 70, 128, "GPU0: X · A₁", "A₁ [h, 4h/t] 列切", c[1])}
      {box(262, 170, 128, "GPU1: X · A₂", "A₂ [h, 4h/t] 列切", c[1])}
      {arrow(390, 91, 408, 91)}
      {arrow(390, 191, 408, 191)}
      {box(408, 70, 112, "GeLU → · B₁", "B₁ [4h/t, h] 行切", c[1])}
      {box(408, 170, 112, "GeLU → · B₂", "B₂ [4h/t, h] 行切", c[1])}
      {arrow(520, 91, 542, 141)}
      {arrow(520, 191, 542, 141)}
      {box(542, 120, 100, sp ? "ReduceScatter" : "g: AllReduce", sp ? "求和并按序列切回" : "部分和 Z₁+Z₂", c[0], 0.2)}
      {arrow(642, 141, 660, 141)}
      {box(660, 120, 54, "Dropout", sp ? "[s/t,b,h]" : "[s,b,h]", sp ? c[2] : c[3], sp ? 0.22 : 0.16)}
      {txt(theme, 326, 132, "GeLU 是逐元素的 → 各卡独立算，无需同步", 10.5, "middle", theme.text.tertiary)}
      {txt(theme, 16, 252, sp ? "通信量不变：AllGather + ReduceScatter = 一次 AllReduce；但 LayerNorm、Dropout 的激活每卡只存 1/t" : "痛点：LayerNorm、Dropout 在 TP 区域之外，每张卡都存一份完整 [s,b,h] 激活（重复 t 份）", 12, "start", sp ? c[2] : c[3])}
      {txt(theme, 16, 274, "注意力块同理：Q/K/V 按头列切（每卡 a/t 个头），输出投影行切，末尾同样一次 g 通信", 11.5, "start", theme.text.primary)}
      {txt(theme, 16, 292, "图中以 t = 2 为例；每层前向 2 次（MLP + 注意力）、反向 2 次集合通信", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderCost(theme: Theme, t: number, link: Link) {
  const c = theme.dataviz.categorical;
  const r = calc(t, link);
  const maxMs = 30;
  const sx = (v: number) => (Math.min(v, maxMs) / maxMs) * 520;
  const ratio = r.commMs / (r.computeMs + r.commMs);
  return (
    <svg width="100%" viewBox="0 0 700 200" role="img" aria-label={"每层计算与通信时间对比：TP=" + t + "，" + (link === "nvlink" ? "NVLink" : "跨机 IB")}>
      {txt(theme, 16, 22, "每层一次前向 + 反向（示意配置：h=8192、s=4096、bf16）", 13.5, "start", theme.text.primary)}
      {txt(theme, 150, 58, "GEMM 计算", 12, "end", theme.text.primary)}
      <rect x="160" y="42" width={Math.max(2, sx(r.computeMs))} height="24" rx="3" fill={c[2]} />
      {txt(theme, 166 + sx(r.computeMs), 59, r.computeMs.toFixed(1) + " ms", 11.5, "start", theme.text.primary)}
      {txt(theme, 150, 98, "TP 通信 ×4", 12, "end", theme.text.primary)}
      <rect x="160" y="82" width={Math.max(2, sx(r.commMs))} height="24" rx="3" fill={c[3]} />
      {txt(theme, 166 + sx(r.commMs), 99, r.commMs.toFixed(1) + " ms", 11.5, "start", theme.text.primary)}
      {[0, 10, 20, 30].map((v) => (
        <g key={"a" + v}>
          <line x1={160 + sx(v)} y1="114" x2={160 + sx(v)} y2="120" stroke={theme.text.tertiary} />
          {txt(theme, 160 + sx(v), 133, v + " ms", 10, "middle", theme.text.tertiary)}
        </g>
      ))}
      {txt(theme, 16, 160, "通信占比 ≈ " + Math.round(ratio * 100) + "%（若完全不重叠）；每次 AllReduce 每卡发送 ≈ " + r.perARMB.toFixed(0) + " MB", 12, "start", ratio > 0.4 ? c[3] : theme.text.primary)}
      {txt(theme, 16, 182, "示意假设：每卡 400 TFLOPS 有效算力，NVLink 450 GB/s、跨机网卡 50 GB/s，均非实测", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderMem(theme: Theme, t: number) {
  const c = theme.dataviz.categorical;
  const rows = actGB(t);
  const max = rows[0].v;
  return (
    <svg width="100%" viewBox="0 0 700 210" role="img" aria-label={"每层激活显存对比，t=" + t}>
      {txt(theme, 16, 22, "每层激活显存（每卡，GB）· 按 Korthikanti 等 2022 的公式代入示意配置", 13.5, "start", theme.text.primary)}
      {rows.map((r, i) => (
        <g key={r.label}>
          {txt(theme, 176, 56 + i * 38, r.label, 12, "end", theme.text.primary)}
          <rect x="186" y={40 + i * 38} width={Math.max(2, (r.v / max) * 420)} height="24" rx="3" fill={c[i === 0 ? 3 : i === 1 ? 1 : i === 2 ? 2 : 0]} fillOpacity={0.85} />
          {txt(theme, 192 + (r.v / max) * 420, 57 + i * 38, r.v.toFixed(2) + " GB", 11.5, "start", theme.text.primary)}
        </g>
      ))}
      {txt(theme, 16, 200, "公式：不切分 sbh(34+5as/h)；TP sbh(10+24/t+5as/ht)；TP+SP sbh(34/t+5as/ht)；再加选择性重算去掉 5as/h 项", 10.5, "start", theme.text.tertiary)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "tp", term: "张量并行（TP）", meaning: "把一层里的大矩阵切成几块，分给几张卡同时算", why: "让单层放不下一张卡的大模型能跑起来，是 3D 并行的最内层" },
  { cat: "tp", term: "列并行（Column Parallel）", meaning: "权重按输出维度竖着切，每卡算出结果的一部分列", why: "MLP 第一层、QKV 投影用它，后面接逐元素运算不用通信" },
  { cat: "tp", term: "行并行（Row Parallel）", meaning: "权重按输入维度横着切，每卡算出一个「部分和」", why: "MLP 第二层、注意力输出投影用它，最后要把部分和加起来" },
  { cat: "tp", term: "f / g 算子", meaning: "Megatron 插在 TP 区域两端的通信算子：f 前向不动、反向求和；g 反之", why: "一层只需 4 次集合通信就保证前向、反向结果正确" },
  { cat: "tp", term: "序列并行（SP）", meaning: "把 LayerNorm、Dropout 这些没被 TP 切开的部分，按序列长度切开", why: "通信量不变，但这部分激活显存降到 1/t" },
  { cat: "tp", term: "选择性激活重算", meaning: "只把「省显存多、重算便宜」的注意力中间结果丢掉，反向时再算", why: "进一步去掉 5as/h 项，几乎不增加计算量" },
  { cat: "tp", term: "激活（Activation）", meaning: "前向计算时每层的中间结果，反向求梯度要用", why: "长序列下激活常比权重还占显存，是 SP 要压的对象" },
  { cat: "comm", term: "AllReduce", meaning: "所有卡把数据加起来，每张卡都拿到总和", why: "TP 中每个块末尾合并部分和，处在关键路径上" },
  { cat: "comm", term: "AllGather / ReduceScatter", meaning: "前者把各卡的分片拼成完整数据；后者先求和再按片分回各卡", why: "两者相加等于一次 AllReduce，SP 用它们替换 AllReduce" },
  { cat: "comm", term: "NVLink 域", meaning: "用 NVLink 高速直连的一组 GPU，通常是一台 8 卡服务器", why: "TP 一般不跨出这个范围，否则通信会远慢于计算" },
  { cat: "comm", term: "通信-计算重叠", meaning: "让数据传输和矩阵乘同时进行，把等待时间藏起来", why: "TP 的依赖很紧，需要把 GEMM 拆块流水才能部分重叠" },
  { cat: "news", term: "后量子密码（PQC）", meaning: "设计为能抵抗量子计算机破解的新一代加密算法，NIST 已发布标准", why: "美国科技公司联合呼吁「尽快迁移」，并引发比特币大跌" },
  { cat: "news", term: "开放权重（Open Weights）", meaning: "公开模型参数文件，任何人都能下载并在本地运行", why: "DeepSeek 新政策规定达到前沿水平的模型可能不再公开权重" },
  { cat: "news", term: "红线分析", meaning: "评估模型在网络攻击、生化等高危领域是否逼近不可接受的风险阈值", why: "DeepSeek L2/L3 模型发布前的强制环节" },
  { cat: "news", term: "IEDM / A14", meaning: "IEDM 是半导体器件顶级学术会议；A14 是台积电 1.4 纳米级工艺", why: "台积电提前披露 2028 年量产工艺细节，争夺下一代 AI 芯片订单" },
  { cat: "news", term: "少数派政府 / 信任投票", meaning: "执政联盟在议会不过半，需要其他党派不反对或支持才能上台", why: "以色列艾森科特组阁可能需要阿拉伯政党联盟支持" },
  { cat: "news", term: "前沿核威慑合作", meaning: "无核国家与有核国家联合训练、共享情报，但不部署核武、不自动报复", why: "丹麦加入法国核威慑框架，反映欧洲对美依赖下降" },
  { cat: "news", term: "人类非物质文化遗产", meaning: "联合国教科文组织列入名录的传统技艺、习俗等", why: "阿尔及利亚 zellige 马赛克入选，重燃与摩洛哥的文化归属之争" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [flow, setFlow] = useState<Flow>("tp");
  const [tStr, setTStr] = useState<TStr>("8");
  const [link, setLink] = useState<Link>("nvlink");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const t = Number(tStr);
  const effLink: Link = t > 8 ? "ib" : link;
  const r = calc(t, effLink);
  const mem = actGB(t);
  const glossRows = GLOSSARY.filter((g) => glossCat === "all" || g.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-12-04"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 3 日上午至 12 月 4 日上午约 24 小时内五个领域的要闻，并用数据流图、通信/计算对比和显存对比讲解张量并行与序列并行。"
    >
      <Callout lead="今日主线" tone="info">
        OpenAI、Anthropic、苹果、谷歌等联合呼吁尽快迁移后量子密码，比特币跌至两年低点；DeepSeek 发布风险政策，前沿级模型或不再开源权重；黄仁勋首次在参院公开作证遭两党围攻。俄军连续白天空袭基辅、德国召见俄大使；丹麦加入法国核威慑合作。每日一学讲张量并行与序列并行。
      </Callout>

      <Metrics
        metrics={[
          { value: "$50,910", label: "比特币盘中低点", detail: "CNBC：2024 年 8 月以来最低，加密圈担忧密码学安全" },
          { value: "$780 亿", label: "Cognition 最新估值", detail: "融资逾 30 亿美元，三个月前为 480 亿美元" },
          { value: r.commMs.toFixed(1) + " / " + r.computeMs.toFixed(1) + " ms", label: "TP 每层通信 / 计算（示意）", detail: "随下方「量化直觉」的选择实时变化" },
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
            { label: "AI 每日一学：张量并行与序列并行", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "科技巨头联合呼吁加速后量子迁移；DeepSeek 三级风险政策；Cognition 估值 780 亿美元；Anthropic 股价创新高；Gemini API 支持对话中改系统指令", "AI 安全从模型扩展到密码基础设施，开源与资本两端都在重新定价"],
              ["科技", "黄仁勋参院公开听证；比特币两年低点、网安股大涨；台积电将在 IEDM 披露 A14；Snap Specs AR 眼镜开卖", "芯片管制政治化，密码学焦虑传导到市场，硬件路线图继续前推"],
              ["政治", "俄军白天空袭基辅、德国召见俄大使；丹麦加入法国核威慑；艾森科特组阁重回正轨；金正恩结束访华；西班牙人民党与呼声党开谈", "欧洲安全自主化加速，以色列可能变天，中朝关系升温"],
              ["人文", "两办印发基础教育高质量发展意见；剧作家阿德里安·肯尼迪辞世；阿尔及利亚 zellige 入选非遗；史密森尼非裔博物馆迎首位黑人女性馆长", "教育改革方向明确，文化遗产归属与身份议题持续发酵"],
              ["游戏", "《漫威钢铁侠》定档 2027；下一部《光环》交给动视新工作室；《ARC Raiders》突袭登陆 XGP；BALL x PIT 获 App Store 年度 iPhone 游戏；育碧德国工会起诉", "大 IP 换手、订阅服务抢热门、独立游戏获主流认可"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="密码安全、开源门槛与资本热度">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI、Anthropic、苹果、谷歌、甲骨文、Cloudflare 联合呼吁各机构「尽快」迁移后量子密码", detail: "几家公司周三深夜发出几乎相同的声明，Cloudflare CEO 称「我们听取了简报，这是大事，但还不能公布细节」。这是昨日 NSA 警告的延续：AI 带来的密码学风险被摆到与量子计算同等位置。", meta: "路透 · 2026-12-03" },
              { lead: "02", title: "DeepSeek 发布系统性风险管理政策：达到全球前沿水平的模型，除非证明有足够安全裕度，否则不公开权重", detail: "政策分三级：L1 低于最强开源模型可直接开源；L2 需红线分析、无护栏评测并获批准；L3 默认不开放权重。最重要的中国开源模型厂商首次为开源设门槛。", meta: "DeepSeek 透明度中心 · IT之家 · 路透 · 2026-12-03" },
              { lead: "03", title: "Cognition 融资逾 30 亿美元，估值 780 亿美元，三个月前还是 480 亿", detail: "Founders Fund、General Catalyst、Lightspeed、Khosla、Avenir 领投。AI 编程智能体赛道估值仍在快速抬升。", meta: "TechCrunch · Cognition · 2026-12-03" },
              { lead: "04", title: "Anthropic 股价单日涨 9.3% 至 122.18 美元创新高，市值约 1.63 万亿美元", detail: "11 月 19 日以 83 美元定价上市后一度跌破发行价（最低 73.85 美元），连续六个交易日反弹已收复全部失地。资本市场重新押注头部模型公司。", meta: "路透 · 2026-12-03" },
              { lead: "05", title: "Gemini API 支持在对话中途修改系统指令和工具，且不使提示缓存失效", detail: "通过 Interactions API 预览开放。长时运行的智能体可在几十上百轮后换规则、加工具，无需重读整个上下文，直接降低推理成本。", meta: "Google Blog · 2026-12-03" },
            ]}
          />
          <LinkCards
            links={[
              { title: "NSA and Big Tech sound alarm over AI threat to encryption", site: "Reuters", href: "https://www.reuters.com/5f374b32b07b/business/retail-consumer/us-tech-companies-tell-organizations-migrate-advanced-encryption-as-soon-2026-12-03/" },
              { title: "DeepSeek 发布开源 AI 风险管控文件：设三道「防线」", site: "IT之家", href: "https://www.ithome.com/1/036/622.htm" },
              { title: "DeepSeek AI 系统性风险管理政策摘要（PDF）", site: "DeepSeek", href: "https://static.deepseek.com/chat/transparency/a683d4a380e91fbd5582f08ac33b1afc314e51b3d335c5bdf1827cf536498e18.pdf" },
              { title: "China's DeepSeek sets limits on open-source models", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/economy-news/chinas-deepseek-sets-limits-on-opensource-models-as-global-ai-safety-fears-mount-5064966" },
              { title: "Cognition reaches $78B valuation just 3 months after hitting $48B", site: "TechCrunch", href: "https://techcrunch.com/2026/12/03/cognition-reaches-78b-valuation-just-3-months-after-hitting-48b/" },
              { title: "Anthropic hits record high as post-IPO slump fades", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/anthropic-hits-record-high-as-postipo-slump-fades-5065099" },
              { title: "Mid-conversation system instructions in the Gemini API", site: "Google Blog", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-api-mid-conversation-updates/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片听证、市场震荡与硬件路线图">
          <Rows
            rows={[
              { lead: "01", title: "黄仁勋首次在参院公开作证，约三个半小时遭两党围攻", detail: "议员追问芯片转运中国、与涉嫌间谍的 Alice Huang 的婚外情及英伟达缺乏接班计划；黄仁勋称不认为对方是中国情报人员。两党表示将扩大调查，英伟达股价跌约 0.8%。", meta: "CNBC · 参院银行委员会 · 2026-12-03（美东）" },
              { lead: "02", title: "比特币一度跌至 50,910 美元、创两年低点，网安股大涨", detail: "CNBC 称比特币日内跌约 12%，强平加剧抛售；路透称 CrowdStrike、Palo Alto 涨逾 13%。后量子警告从技术圈传导到资产定价。", meta: "CNBC · 路透 · 2026-12-03" },
              { lead: "03", title: "台积电将在 IEDM 2026 首次披露 1.4 纳米级 A14 工艺细节", detail: "据韩国电子新闻，A14 的 SRAM 单元面积缩到 0.017 平方微米以下，计划 2028 年量产；三星以第三代 2 纳米应对。提前披露被视为争夺 2028 年后英伟达等 AI 芯片订单。", meta: "ETNews · 2026-12-03" },
              { lead: "04", title: "Snap 售价 2195 美元的 Specs AR 眼镜开始发货", detail: "整机算力集成在镜框内，重 138 克，可彩色显示、语音与手势操控，视场角 51 度。消费级一体式 AR 眼镜正式进入市场检验。", meta: "The Verge · 2026-12-03" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Jensen Huang testimony recap: Nvidia CEO's grilling marks beginning of Congress inquiry", site: "CNBC", href: "https://www.cnbc.com/2026/12/03/nvidia-ceo-jensen-huang-testimony-live-updates.html" },
              { title: "Statement of Jensen Huang（书面证词 PDF）", site: "US Senate Banking Committee", href: "https://www.banking.senate.gov/imo/media/doc/huang_testimony_12-3-26.pdf" },
              { title: "Bitcoin drops 12% as quantum security worries grow", site: "CNBC", href: "https://www.cnbc.com/2026/12/03/bitcoin-btc-crypto-quantum-security-risks.html" },
              { title: "TSMC Unveils 1.4nm Tech as Samsung Counters with 3rd-Gen 2nm", site: "ETNews", href: "https://en.etnews.com/20261203200005" },
              { title: "Snap's $2,195 augmented reality glasses are here", site: "The Verge", href: "https://www.theverge.com/gadgets/1049387/snap-specs-ar-smart-glasses-shipping" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="俄乌空袭、欧洲核威慑、以色列组阁">
          <Rows
            rows={[
              { lead: "01", title: "俄军连续第三天白天大规模空袭乌克兰，基辅一商场遇袭；德国召见俄大使抗议使馆受损", detail: "路透称周三基辅一连串袭击至少 21 人死亡，一架无人机击中德国使馆对面车辆，震碎使馆窗户；德国是本周第二个就使馆受损抗议的国家。乌方以数百架无人机打击俄炼油厂。", meta: "路透 · 美联社 · 2026-12-03" },
              { lead: "02", title: "丹麦与法国签署前沿核威慑合作声明", detail: "2027 年初起联合训练演习、加强情报共享，但不在丹麦部署法国核武，也无自动核报复承诺。路透称这是美欧关系松动背景下欧洲安全自主化的一步。", meta: "爱丽舍宫 · 丹麦首相府 · 路透 · 2026-12-03" },
              { lead: "03", title: "以色列：贝内特拒绝依赖阿拉伯政党的少数派政府后，其党内六名议员倒向艾森科特", detail: "艾森科特 10 月选举后获授权组阁，计划数日内提交信任投票，可能需要阿拉伯政党联盟支持。内塔尼亚胡下台的可能性重新上升。", meta: "路透 · 2026-12-03" },
              { lead: "04", title: "金正恩结束三天访华，中朝承诺扩大高层交往与经贸合作", detail: "12 月 1–3 日在北京会见习近平并考察天津；双方表态深化合作，未见公布具体协议或涉核内容。", meta: "美联社 · 路透 · 2026-12-03" },
              { lead: "05", title: "西班牙人民党与在大选中增势的极右翼呼声党开启组阁谈判，目标 1 月中旬成立政府", detail: "极右翼有望首次进入西班牙中央政府，欧洲右转趋势再添一例。", meta: "路透（ThePrint 转载） · 2026-12-03" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Germany protests to Russian envoy over 'dangerous, provocative' attack near Kyiv embassy", site: "Reuters", href: "https://www.reuters.com/5f374b32b07b/world/germany-summon-russian-ambassador-after-drone-incident-kyiv-2026-12-03/" },
              { title: "Russia strikes a mall and other sites across Ukraine", site: "AP", href: "https://apnews.com/article/russia-ukraine-war-daylight-attacks-c46876006df0b3579938a48d934652c6" },
              { title: "Déclaration conjointe franco-danoise en matière de dissuasion avancée", site: "Élysée", href: "https://www.elysee.fr/emmanuel-macron/2026/12/03/declaration-conjointe-sur-le-renforcement-de-la-cooperation-franco-danoise-en-matiere-de-dissuasion-avancee" },
              { title: "Denmark signs up to French nuclear deterrence as US ties fray", site: "Reuters", href: "https://www.reuters.com/5f374b32b07b/world/europe/denmark-says-it-will-sign-nuclear-deterrence-plan-with-france-2026-12-03/" },
              { title: "Israel's Eisenkot back on track in bid to oust Netanyahu", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/world-news/israels-eisenkot-back-on-track-in-bid-to-oust-netanyahu-after-brief-coalition-snag-5063832" },
              { title: "Kim Jong Un gets a look at China's urban development as he wraps up a rare state visit", site: "AP", href: "https://apnews.com/article/china-north-korea-kim-xi-state-visit-a2bbabdf72223ad88f66108a53c8280b" },
              { title: "Spain's PP and election-boosted far right open talks", site: "ThePrint（路透）", href: "https://theprint.in/world/spains-pp-and-election-boosted-far-right-open-talks-eye-government-by-mid-january/3117055/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="教育、戏剧、非遗与博物馆">
          <Rows
            rows={[
              { lead: "01", title: "中办、国办印发《关于深入推进基础教育高质量发展的意见》", detail: "部署 17 项任务：到 2030 年推进义务教育优质均衡、扩大免费教育、增加普通高中学位，到 2035 年建成高质量基础教育体系；强调每天一节体育课、扭转唯分数应试导向，并提出稳慎应用人工智能。", meta: "中国政府网 · 央视网 · 2026-12-02/03" },
              { lead: "02", title: "美国剧作家阿德里安·肯尼迪辞世，享年 95 岁", detail: "代表作《黑人的游乐屋》（Funnyhouse of a Negro）以超现实手法书写种族与身份，影响了几代剧作家；晚年才以《俄亥俄州谋杀案》登上百老汇。据报道于 11 月 27 日去世，12 月 3 日公布。", meta: "NPR · 卫报 · Playbill · 2026-12-03" },
              { lead: "03", title: "阿尔及利亚 zellige 马赛克艺术列入联合国教科文组织非遗名录，重燃与摩洛哥的文化之争", detail: "两国均视这种几何釉面瓷砖艺术为本国传统，且 2021 年起断交。文化遗产成为地缘竞争的延伸。", meta: "半岛电视台 · 法新社 · 2026-12-03" },
              { lead: "04", title: "Shanita Brackett 获任史密森尼美国国家非裔美国人历史和文化博物馆馆长", detail: "她是首位领导该馆的黑人女性，12 月 14 日上任。", meta: "NMAAHC · 美联社 · NPR · 2026-12-03" },
            ]}
          />
          <LinkCards
            links={[
              { title: "中共中央办公厅 国务院办公厅关于深入推进基础教育高质量发展的意见", site: "中国政府网", href: "https://www.gov.cn/zhengce/202612/content_7087837.htm" },
              { title: "新时代基础教育怎样做？《意见》明确改革方向", site: "央视网", href: "https://news.cctv.cn/2026/12/03/ARTIo6uV80t4YgxCS6b4oqxg261203.shtml" },
              { title: "Adrienne Kennedy, trailblazing playwright, has died", site: "NPR", href: "https://www.npr.org/2026/12/03/1186267326/adrienne-kennedy-obit" },
              { title: "Adrienne Kennedy, influential US playwright, dies aged 95", site: "The Guardian", href: "https://www.theguardian.com/stage/2026/dec/03/adrienne-kennedy-influential-us-playwright-dies-aged-95" },
              { title: "UNESCO approval of Algeria's zellige mosaic art reignites Morocco row", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/3/unesco-approval-of-algerias-zellige-mosaic-art-reignites-morocco-row" },
              { title: "Shanita Brackett Named Director of NMAAHC", site: "Smithsonian NMAAHC", href: "https://nmaahc.si.edu/about/news/shanita-brackett-named-director-smithsonians-national-museum-african-american-history" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="大 IP 新动向与订阅之争">
          <Rows
            rows={[
              { lead: "01", title: "EA 与漫威公布《漫威钢铁侠》首支预告，2027 年登陆 PS5、Xbox Series 与 PC", detail: "尚未公布具体月份，1 月 20 日将举办 Iron Man Direct 公布更多玩法。EA 旗下 Motive 开发多年的单人动作大作终于亮相。", meta: "EA · Marvel · The Verge · 2026-12-03" },
              { lead: "02", title: "动视宣布由 Methodical Games 主导开发下一部《光环》", detail: "这家 2022 年成立于罗利的工作室由《堡垒之夜》《Apex 英雄》《使命召唤》老兵创立，现成为动视专属光环工作室；项目处于早期。微软旗舰 IP 正式交到动视手中。", meta: "动视 · The Verge · 2026-12-03" },
              { lead: "03", title: "《ARC Raiders》突袭登陆 Xbox Game Pass", detail: "支持 Ultimate、Premium 与 PC Game Pass，并支持 Xbox Play Anywhere。爆款撤离射击游戏进订阅库，提升 XGP 吸引力。", meta: "Xbox Wire · 2026-12-03" },
              { lead: "04", title: "Devolver 发行的 BALL x PIT 获 2026 App Store 年度 iPhone 游戏", detail: "苹果同日公布全部 App Store 年度奖项，独立游戏继续在移动端获主流认可。", meta: "Apple Newsroom · 2026-12-03" },
              { lead: "05", title: "育碧德国 ver.di 工会谴责强制返岗政策，称公司违约并已提起诉讼", detail: "涉及美因茨、杜塞尔多夫、柏林三地工作室；育碧回应称认真对待指控、合同经审慎考虑。", meta: "GamesMarket · 2026-12-03" },
            ]}
          />
          <LinkCards
            links={[
              { title: "EA and Marvel Games Announce Marvel's Iron Man Arriving in 2027", site: "Business Wire", href: "https://www.businesswire.com/news/home/20261203416759/en/EA-and-Marvel-Games-Announce-Marvels-Iron-Man-Arriving-in-2027" },
              { title: "Activision Welcomes Methodical Games to Lead Development of the Next Halo Game", site: "Activision", href: "https://blog.activision.com/activision/2026/methodical-games-joins-activision-to-lead-development-of-the-next-halo" },
              { title: "ARC Raiders Drops Into Xbox Game Pass on December 3", site: "Xbox Wire", href: "https://news.xbox.com/en-us/2026/12/03/arc-raiders-game-pass/" },
              { title: "Apple reveals the winners of the 2026 App Store Awards", site: "Apple Newsroom", href: "https://www.apple.com/newsroom/2026/12/apple-reveals-the-winners-of-the-2026-app-store-awards/" },
              { title: "GamesMarket Daily: Union vs Ubisoft Germany", site: "GamesMarket", href: "https://www.gamesmarket.global/gamesmarket-daily-03-december-2026-union-vs-ubisoft-germany-app-store-awards-twitch-ceo-steam-charts-more/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：张量并行与序列并行" id="learn" caption="分布式训练链路 · 层内切分（3D 并行的最内层）">
          <Section heading="① 在链路中的位置与核心瓶颈">
            {renderPosition(theme)}
            <Text>此前讲过 ZeRO/FSDP（切状态）、流水线并行（切层）、上下文并行（切序列）。张量并行切的是「一层之内的矩阵乘」：它能让单层算得更快、显存更省，代价是每层都要在关键路径上做集合通信。</Text>
          </Section>

          <Section heading="② 底层机制与张量流转" caption="切换前后对比：普通 TP vs TP + 序列并行">
            <Segmented value={flow} onChange={setFlow} options={[{ value: "tp", label: "Megatron TP（优化前）" }, { value: "sp", label: "TP + 序列并行（优化后）" }]} />
            {renderFlow(theme, flow)}
            <Steps
              steps={[
                { title: "列切 A：Y = GeLU(X·A)", detail: "A [h, 4h] 按列切成 t 份，每卡得到 Yᵢ [s, b, 4h/t]。GeLU 逐元素，切开后结果完全一致，所以这里不需要通信。" },
                { title: "行切 B：Z = Y·B", detail: "B 按行切成 Bᵢ [4h/t, h]，正好接住各卡的 Yᵢ；每卡算出完整形状但只是「部分和」的 Zᵢ [s, b, h]。" },
                { title: "g 算子合并部分和", detail: "前向对 Zᵢ 做 AllReduce；对应的 f 算子在块入口，反向时对输入梯度做 AllReduce。注意力块按头切分，同样一进一出。" },
                { title: "序列并行接管 TP 区域之外", detail: "LayerNorm、Dropout 按序列维切成 [s/t, b, h]；进入 TP 前 AllGather 拼回、离开时 ReduceScatter 求和并切回。通信量与 AllReduce 相同。" },
              ]}
            />
          </Section>

          <Section heading="③ 量化直觉：TP 度与互联决定通信占比" caption="全部为示意配置：h=8192、s=4096、b=1、64 头、bf16、每卡 400 TFLOPS">
            <Segmented value={tStr} onChange={setTStr} options={[{ value: "2", label: "TP = 2" }, { value: "4", label: "TP = 4" }, { value: "8", label: "TP = 8" }, { value: "16", label: "TP = 16（跨机）" }]} />
            <Segmented value={link} onChange={setLink} options={[{ value: "nvlink", label: "机内 NVLink" }, { value: "ib", label: "跨机网卡" }]} />
            {renderCost(theme, t, effLink)}
            {renderMem(theme, t)}
            <Metrics
              metrics={[
                { value: r.weightGB.toFixed(2) + " GB", label: "每卡每层权重（bf16）", detail: "12h² 参数 ÷ t（示意）" },
                { value: Math.round((r.commMs / (r.commMs + r.computeMs)) * 100) + "%", label: "通信占比（不重叠）", detail: t > 8 ? "TP=16 超出 8 卡服务器，强制走跨机网卡（示意）" : (effLink === "nvlink" ? "机内 NVLink" : "跨机网卡") },
                { value: (mem[1].v / mem[2].v).toFixed(2) + "×", label: "SP 相比纯 TP 的激活节省", detail: "按论文公式代入示意配置" },
              ]}
            />
            <Text>直觉：TP 越大，每卡计算按 1/t 缩小，但每次 AllReduce 的发送量趋近 2 倍激活大小、几乎不缩小。机内 NVLink 下 TP=8 通信约占一成多；换成跨机网卡，通信就超过计算本身。这就是 TP 通常不超过单机 8 卡的原因。</Text>
          </Section>

          <Section heading="④ 真实代价与适用边界">
            <Rows
              rows={[
                { lead: "通信", title: "每层 4 次集合通信，压在关键路径上", detail: "下一步计算依赖本次求和结果，不能像 DDP 梯度那样整体后台化；只能把 GEMM 拆块与通信流水（如 Transformer Engine 的通信重叠、PyTorch 的 Async TP）部分掩盖。" },
                { lead: "效率", title: "t 越大，单卡 GEMM 越小越瘦", detail: "矩阵变窄后 Tensor Core 利用率下降，kernel 启动和同步开销占比上升；小 batch 推理时 AllReduce 延迟更突出。" },
                { lead: "约束", title: "头数、隐藏维度必须能被 t 整除", detail: "GQA 模型的 KV 头少于 t 时只能复制 KV 头；SP 还要求序列长度能被 t 整除。" },
                { lead: "边界", title: "通常只在一个 NVLink 域内", detail: "8 卡服务器上 TP≤8；NVL72 这类大 NVLink 域放宽了上限。跨机扩展交给 PP、DP/FSDP 和 CP。" },
                { lead: "推理", title: "推理也常用 TP 降低单 token 延迟", detail: "vLLM、SGLang 的 tensor-parallel-size 即此机制；decode 阶段每层 AllReduce 数据量小但次数多，延迟敏感。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "Megatron-LM: Training Multi-Billion Parameter Language Models Using Model Parallelism（列/行切分与 f、g 算子）", site: "arXiv 1909.08053", href: "https://arxiv.org/abs/1909.08053" },
                { title: "Reducing Activation Recomputation in Large Transformer Models（序列并行与选择性重算，激活公式出处）", site: "arXiv 2205.05198", href: "https://arxiv.org/abs/2205.05198" },
                { title: "NVIDIA/Megatron-LM（tensor_parallel 实现）", site: "GitHub", href: "https://github.com/NVIDIA/Megatron-LM" },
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
              { value: "tp", label: "张量并行" },
              { value: "comm", label: "集合通信" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((g) => [g.term, g.meaning, g.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
