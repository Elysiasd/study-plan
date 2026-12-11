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
type Stage = "ddp" | "z1" | "z2" | "z3";
type ModelKey = "7b" | "70b";
type LearnView = "layout" | "memory" | "timeline";
type Overlap = "on" | "off";
type GlossCat = "all" | "train" | "shard" | "comm" | "news";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const STAGE_LABEL: Record<Stage, string> = {
  ddp: "DDP",
  z1: "ZeRO-1",
  z2: "ZeRO-2",
  z3: "ZeRO-3 / FSDP",
};

const STAGE_NOTE: Record<Stage, string> = {
  ddp: "DDP：每张卡都存完整的参数、梯度和 Adam 状态，只在反向结束时 all-reduce 梯度。N 张卡就有 N 份一模一样的冗余。",
  z1: "ZeRO-1（P_os）：只切优化器状态。每个 rank 只为自己那 1/N 参数保存 FP32 主权重与 Adam 动量/方差，并只更新这一片。通信量与 DDP 相同。",
  z2: "ZeRO-2（P_os+g）：再切梯度。反向时用 reduce-scatter 代替 all-reduce，每个 rank 只留下自己负责那一片的已归约梯度。通信量仍与 DDP 相同。",
  z3: "ZeRO-3 / FSDP（P_os+g+p）：参数也切开。每层计算前临时 all-gather 出完整参数，用完立即释放；静态显存近似降到 1/N，但每步通信约为 DDP 的 1.5 倍。",
};

const MODELS: Record<ModelKey, { psi: number; n: number; label: string }> = {
  "7b": { psi: 7, n: 8, label: "7B 参数 · 8 卡" },
  "70b": { psi: 70, n: 64, label: "70B 参数 · 64 卡" },
};

const GLOSSARY: GlossRow[] = [
  { cat: "train", term: "数据并行（DP / DDP）", meaning: "每张卡放一份完整模型，各自吃不同的数据，反向后把梯度求平均再同步更新。", why: "最简单的扩展方式，也是 ZeRO 要改造的起点：模型越大，每卡冗余越难装下。" },
  { cat: "train", term: "混合精度训练", meaning: "前向和反向用 FP16/BF16 算，另保留一份 FP32 主权重来做精确更新。", why: "这正是「每参数约 16 字节」的来源：2（半精度参数）+2（半精度梯度）+12（FP32 主权重与 Adam 两个状态）。" },
  { cat: "train", term: "Adam 优化器状态", meaning: "Adam 为每个参数额外记两个数：一阶动量 m 和二阶动量 v，通常用 FP32 存。", why: "它和 FP32 主权重加起来约占 12 字节/参数，是数据并行里最大的一块冗余，所以 ZeRO-1 先切它。" },
  { cat: "train", term: "显存墙", meaning: "模型状态与激活需要的显存超过单卡容量，再多卡做数据并行也装不下。", why: "ZeRO/FSDP 的出发点：不是算力不够，而是每张卡都在重复保存同一份东西。" },
  { cat: "train", term: "激活 / 激活重计算", meaning: "激活是前向产生、反向要用的中间结果；重计算是先丢掉部分激活，反向时再算一次。", why: "ZeRO 主要切「模型状态」，激活要靠重计算、序列并行等另行处理；本页显存示意均不计激活。" },
  { cat: "shard", term: "ZeRO", meaning: "Zero Redundancy Optimizer，DeepSpeed 提出的方法：把数据并行里冗余的模型状态切成 N 份，分给 N 个 rank。", why: "按切分对象分三档：ZeRO-1 切优化器状态，ZeRO-2 再切梯度，ZeRO-3 连参数一起切。" },
  { cat: "shard", term: "FSDP", meaning: "PyTorch 原生的全分片数据并行，思路与 ZeRO-3 相同：参数、梯度、优化器状态都分片。", why: "不用换框架即可训练单卡放不下的模型；它与 PyTorch 自动求导、优化器等深度集成，是 PyTorch 生态里做大模型数据并行的默认选项之一。" },
  { cat: "shard", term: "FlatParameter", meaning: "FSDP1 的做法：把一个包装单元里的所有参数拍平、拼成一条一维大张量，再整体切分。", why: "通信效率高，但参数被「融化」进大张量，单参数级别的冻结、精度设置和 checkpoint 都更别扭。" },
  { cat: "shard", term: "FSDP2 / fully_shard", meaning: "新版 FSDP 接口。每个参数单独按第 0 维切成 DTensor，不再拍平拼接。", why: "参数保持原来的名字和形状，更容易与张量并行组合、做分布式 checkpoint 和局部冻结。" },
  { cat: "shard", term: "DTensor", meaning: "PyTorch 的分布式张量：一个逻辑张量，标注了它在哪些设备上如何切分（Shard）或复制（Replicate）。", why: "FSDP2 用它描述「每个参数在各 rank 上只有一片」，也是与 TP 组合成 2D 并行的共同语言。" },
  { cat: "shard", term: "FSDP unit（包装单元）", meaning: "一次 all-gather / 释放的粒度，通常是一个 Transformer block。", why: "包得太粗，峰值显存高；包得太细，通信被切成大量小消息，带宽用不满。" },
  { cat: "shard", term: "HSDP（混合分片）", meaning: "在节点内分片、跨节点复制：组内像 FSDP，组间像 DDP。", why: "把频繁的 all-gather 留在 NVLink 等高速链路内，跨节点只做梯度 all-reduce，减轻慢网络的压力。" },
  { cat: "shard", term: "CPU Offload", meaning: "把优化器状态甚至参数放到 CPU 内存，用时再搬回 GPU。", why: "能再省一大块显存，但受 PCIe 带宽和 CPU 上优化器速度限制，常让步长明显变慢。" },
  { cat: "comm", term: "all-reduce", meaning: "所有 rank 各出一份数据，求和后每个 rank 都拿到完整结果。", why: "DDP 同步梯度用它；带宽最优实现等价于一次 reduce-scatter 加一次 all-gather，每 rank 约收发 2Ψ。" },
  { cat: "comm", term: "reduce-scatter", meaning: "先求和，再把结果切成 N 片，每个 rank 只拿自己那片。", why: "ZeRO-2/3 反向用它：梯度算完即归约并分片，不必每卡保留完整梯度。" },
  { cat: "comm", term: "all-gather", meaning: "每个 rank 贡献自己那一片，最后每个 rank 都拼出完整张量。", why: "ZeRO-3/FSDP 在每层前向和反向之前用它临时取回完整参数，是多出来的那 1Ψ 通信。" },
  { cat: "comm", term: "预取（prefetch）", meaning: "在当前层还在计算时，提前发起下一层参数的 all-gather。", why: "让通信藏在计算后面；FSDP 前向、反向都有对应的预取开关。" },
  { cat: "comm", term: "通信与计算重叠", meaning: "通信走单独的 CUDA stream，与计算 stream 并行执行。", why: "决定 ZeRO-3 的 1.5 倍通信能否被「吃掉」；网络带宽不足或 unit 太小时，重叠失败，GPU 会空等。" },
  { cat: "comm", term: "分布式 checkpoint", meaning: "每个 rank 只写自己持有的那片参数和状态，读取时再按新拓扑重新切分。", why: "避免先 gather 成完整模型再落盘带来的显存峰值和单点 I/O 瓶颈。" },
  { cat: "news", term: "蛋白质结合体（minibinder）", meaning: "人工设计、能附着在目标蛋白上的小型蛋白质。", why: "OpenAI 称 GPT-6.2 设计的 322 个 minibinder 中，35 个在实验中显示出对目标的结合。" },
  { cat: "news", term: "MoE / 激活参数", meaning: "混合专家模型：总参数很大，但每个词只激活其中一部分专家。", why: "文心 5.5 Flash Preview 总参数 2800 亿、每 Token 激活 140 亿；MAGI-2 总参数 480B、激活约 28B。" },
  { cat: "news", term: "世界模型", meaning: "学习「世界接下来会怎样变化」的模型，能预测画面并规划动作。", why: "小鹏称 WorldGPT 用一个模型覆盖汽车、船、无人机、机械臂和人形机器人六类机器。" },
  { cat: "news", term: "IEEPA", meaning: "美国《国际紧急经济权力法》，美国对伊朗等实施制裁的主要法律依据之一。", why: "华为被判有罪的罪名中包括共谋违反和实质违反 IEEPA。" },
  { cat: "news", term: "IPO 破发", meaning: "上市公司股价跌破首次公开发行价格。", why: "Anthropic 股价跌破 83 美元发行价，被视为观察 AI 公司公开市场估值的风向标。" },
  { cat: "news", term: "反向收购式招聘（reverse acquihire）", meaning: "大公司买下初创公司的技术并雇走核心团队，但不整体收购公司。", why: "亚马逊对 Decart 采用这种方式，CNBC 称交易仍须监管批准。" },
];

function color(theme: Theme, kind: "param" | "grad" | "opt" | "comm" | "compute"): string {
  if (kind === "param") return theme.dataviz.categorical[0];
  if (kind === "grad") return theme.dataviz.categorical[1];
  if (kind === "opt") return theme.dataviz.categorical[2];
  if (kind === "comm") return theme.dataviz.categorical[3];
  return theme.dataviz.categorical[4] ?? theme.dataviz.categorical[0];
}

function isSharded(stage: Stage, part: "param" | "grad" | "opt"): boolean {
  if (part === "opt") return stage !== "ddp";
  if (part === "grad") return stage === "z2" || stage === "z3";
  return stage === "z3";
}

function renderLayout(theme: Theme, stage: Stage) {
  const parts = [
    { key: "param" as const, label: "参数 FP16（2Ψ）", h: 26 },
    { key: "grad" as const, label: "梯度 FP16（2Ψ）", h: 26 },
    { key: "opt" as const, label: "FP32 主权重 + Adam m/v（12Ψ）", h: 120 },
  ];
  const ranks = [0, 1, 2, 3];
  const colW = 140;
  const x0 = 120;
  return (
    <svg width="100%" viewBox="0 0 720 340" role="img" aria-label="DDP 与 ZeRO 各阶段在 4 个 rank 上的模型状态分布示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        {STAGE_LABEL[stage]}：4 个 rank 各存什么（示意）
      </text>
      <text x="704" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        高度按字节比例 2:2:12
      </text>
      {parts.map((p, pi) => {
        const y = 56 + (pi === 0 ? 0 : pi === 1 ? 40 : 80);
        return (
          <text key={p.key} x="24" y={y + p.h / 2 + 5} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>
            {p.key === "param" ? "参数" : p.key === "grad" ? "梯度" : "优化器状态"}
          </text>
        );
      })}
      {ranks.map((r) => {
        const x = x0 + r * (colW + 10);
        return (
          <g key={r}>
            <text x={x + colW / 2} y={300} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15} fontWeight={theme.weight.medium}>
              GPU {r}
            </text>
            {parts.map((p, pi) => {
              const y = 56 + (pi === 0 ? 0 : pi === 1 ? 40 : 80);
              const sharded = isSharded(stage, p.key);
              return (
                <g key={p.key}>
                  <rect x={x} y={y} width={colW} height={p.h} rx={4} fill={theme.fill.secondary} />
                  {sharded ? (
                    <rect x={x + (r * colW) / 4} y={y} width={colW / 4} height={p.h} rx={3} fill={color(theme, p.key)} />
                  ) : (
                    <rect x={x} y={y} width={colW} height={p.h} rx={4} fill={color(theme, p.key)} />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
      <text x="24" y="326" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
        彩色 = 本卡实际常驻；灰色 = 由其他 rank 持有（需要时通过 all-gather / reduce-scatter 交换）
      </text>
    </svg>
  );
}

function perCard(stage: Stage, psi: number, n: number) {
  const p = stage === "z3" ? (2 * psi) / n : 2 * psi;
  const g = stage === "z2" || stage === "z3" ? (2 * psi) / n : 2 * psi;
  const o = stage === "ddp" ? 12 * psi : (12 * psi) / n;
  return { p, g, o, total: p + g + o };
}

function fmt(v: number): string {
  return v >= 100 ? v.toFixed(0) : v.toFixed(1);
}

function renderMemory(theme: Theme, model: ModelKey, stage: Stage) {
  const { psi, n, label } = MODELS[model];
  const stages: Stage[] = ["ddp", "z1", "z2", "z3"];
  const max = 16 * psi;
  const barMax = 470;
  const x0 = 150;
  const cap = 80;
  const capX = x0 + (cap / max) * barMax;
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="不同分片策略下每卡模型状态显存示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        每卡模型状态显存（{label}，示意）
      </text>
      <text x="704" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        Adam + 混合精度，不计激活
      </text>
      {stages.map((s, i) => {
        const v = perCard(s, psi, n);
        const y = 60 + i * 58;
        const wp = (v.p / max) * barMax;
        const wg = (v.g / max) * barMax;
        const wo = (v.o / max) * barMax;
        const active = s === stage;
        return (
          <g key={s} opacity={active ? 1 : 0.55}>
            <text x="24" y={y + 22} fill={active ? theme.text.primary : theme.text.secondary} fontFamily={theme.font.family} fontSize={15} fontWeight={active ? theme.weight.medium : undefined}>
              {STAGE_LABEL[s]}
            </text>
            <rect x={x0} y={y + 4} width={barMax} height={28} rx={5} fill={theme.fill.secondary} />
            <rect x={x0} y={y + 4} width={Math.max(wp, 1.5)} height={28} fill={color(theme, "param")} />
            <rect x={x0 + wp} y={y + 4} width={Math.max(wg, 1.5)} height={28} fill={color(theme, "grad")} />
            <rect x={x0 + wp + wg} y={y + 4} width={Math.max(wo, 1.5)} height={28} fill={color(theme, "opt")} />
            <text x={Math.min(x0 + wp + wg + wo + 8, 640)} y={y + 24} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
              {fmt(v.total)} GB
            </text>
          </g>
        );
      })}
      {capX < x0 + barMax ? (
        <g>
          <line x1={capX} y1={52} x2={capX} y2={286} stroke={theme.text.tertiary} strokeDasharray="5 4" strokeWidth={1.5} />
          <text x={capX + 4} y={300} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
            80 GB 单卡
          </text>
        </g>
      ) : null}
      <rect x="24" y="306" width="12" height="12" fill={color(theme, "param")} />
      <text x="42" y="317" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>参数</text>
      <rect x="90" y="306" width="12" height="12" fill={color(theme, "grad")} />
      <text x="108" y="317" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>梯度</text>
      <rect x="156" y="306" width="12" height="12" fill={color(theme, "opt")} />
      <text x="174" y="317" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>优化器状态（FP32 主权重 + m + v）</text>
    </svg>
  );
}

type Block = { row: "comm" | "compute"; start: number; len: number; label: string };

const TL_OVERLAP: Block[] = [
  { row: "comm", start: 0, len: 1, label: "AG1" },
  { row: "compute", start: 1, len: 2, label: "F1" },
  { row: "comm", start: 1, len: 1, label: "AG2" },
  { row: "compute", start: 3, len: 2, label: "F2" },
  { row: "comm", start: 3, len: 1, label: "AG3" },
  { row: "compute", start: 5, len: 2, label: "F3" },
  { row: "comm", start: 5, len: 1, label: "AG3" },
  { row: "compute", start: 7, len: 3, label: "B3" },
  { row: "comm", start: 7, len: 1, label: "AG2" },
  { row: "comm", start: 10, len: 1, label: "RS3" },
  { row: "compute", start: 10, len: 3, label: "B2" },
  { row: "comm", start: 11, len: 1, label: "AG1" },
  { row: "comm", start: 13, len: 1, label: "RS2" },
  { row: "compute", start: 13, len: 3, label: "B1" },
  { row: "comm", start: 16, len: 1, label: "RS1" },
];

const TL_SERIAL: Block[] = [
  { row: "comm", start: 0, len: 1, label: "AG1" },
  { row: "compute", start: 1, len: 2, label: "F1" },
  { row: "comm", start: 3, len: 1, label: "AG2" },
  { row: "compute", start: 4, len: 2, label: "F2" },
  { row: "comm", start: 6, len: 1, label: "AG3" },
  { row: "compute", start: 7, len: 2, label: "F3" },
  { row: "comm", start: 9, len: 1, label: "AG3" },
  { row: "compute", start: 10, len: 3, label: "B3" },
  { row: "comm", start: 13, len: 1, label: "RS3" },
  { row: "comm", start: 14, len: 1, label: "AG2" },
  { row: "compute", start: 15, len: 3, label: "B2" },
  { row: "comm", start: 18, len: 1, label: "RS2" },
  { row: "comm", start: 19, len: 1, label: "AG1" },
  { row: "compute", start: 20, len: 3, label: "B1" },
  { row: "comm", start: 23, len: 1, label: "RS1" },
];

function renderTimeline(theme: Theme, overlap: Overlap) {
  const blocks = overlap === "on" ? TL_OVERLAP : TL_SERIAL;
  const unit = 24;
  const x0 = 110;
  const end = overlap === "on" ? 17 : 24;
  const rowY = { compute: 70, comm: 130 };
  return (
    <svg width="100%" viewBox="0 0 720 260" role="img" aria-label="ZeRO-3 / FSDP 一个训练步内的通信与计算时间线示意">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        3 层模型一个 step：{overlap === "on" ? "预取 + 重叠" : "不重叠（串行）"}（示意）
      </text>
      <text x="704" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        时长单位为示意
      </text>
      <text x="24" y={rowY.compute + 24} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={14}>计算流</text>
      <text x="24" y={rowY.comm + 24} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={14}>通信流</text>
      <rect x={x0} y={rowY.compute} width={24 * unit} height={36} rx={4} fill={theme.fill.secondary} />
      <rect x={x0} y={rowY.comm} width={24 * unit} height={36} rx={4} fill={theme.fill.secondary} />
      {blocks.map((b, i) => (
        <g key={i}>
          <rect
            x={x0 + b.start * unit + 1}
            y={rowY[b.row]}
            width={b.len * unit - 2}
            height={36}
            rx={4}
            fill={b.row === "comm" ? color(theme, "comm") : b.label.startsWith("F") ? color(theme, "param") : color(theme, "compute")}
          />
          <text x={x0 + (b.start + b.len / 2) * unit} y={rowY[b.row] + 23} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={12}>
            {b.label}
          </text>
        </g>
      ))}
      <line x1={x0 + end * unit} y1={58} x2={x0 + end * unit} y2={178} stroke={theme.text.primary} strokeWidth={2} strokeDasharray="4 3" />
      <text x={x0 + end * unit} y={196} textAnchor="end" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        step 结束：{end}
      </text>
      <text x="24" y="226" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
        AG = all-gather 参数　F = 前向　B = 反向　RS = reduce-scatter 梯度。前向后释放参数，反向需再 gather 一次。
      </text>
      <text x="24" y="246" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
        {overlap === "on" ? "预取让下一层的 AG 藏在当前层计算之后，示意总时长 17。" : "每层都先等通信完成再算，示意总时长 24，GPU 有大段空等。"}
      </text>
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [stage, setStage] = useState<Stage>("z3");
  const [model, setModel] = useState<ModelKey>("7b");
  const [learnView, setLearnView] = useState<LearnView>("layout");
  const [overlap, setOverlap] = useState<Overlap>("on");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);
  const m = MODELS[model];
  const memRows = (["ddp", "z1", "z2", "z3"] as Stage[]).map((s) => {
    const v = perCard(s, m.psi, m.n);
    return [STAGE_LABEL[s], `${fmt(v.p)} GB`, `${fmt(v.g)} GB`, `${fmt(v.o)} GB`, `${fmt(v.total)} GB`, s === "z3" ? "≈3Ψ（1.5×）" : "≈2Ψ"];
  });

  return (
    <Page
      title="每日资讯 · 2026-11-25"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 24 日上午至 11 月 25 日上午约 24 小时内五个领域的要闻，并用可切换的示意图讲解分布式训练中的 ZeRO / FSDP 分片，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        美国联邦陪审团裁定华为 12 项罪名中 10 项成立；Anthropic 上市不到一周股价跌破发行价，英伟达复职行情回吐。OpenAI 称 GPT-6 系列可仅凭推理和代码设计蛋白质，百度开源文心 5.5 Flash Preview。也门胡塞武装逼近亚丁，普京称对乌方袭击能源设施的报复「不可避免」。神舟二十四号计划今晨 08:18 发射，本页成稿时（08:10）尚未发射。时间均为北京时间（UTC+8）。
      </Callout>

      <Metrics
        metrics={[
          { value: "10 / 12", label: "华为罪名成立数", detail: "布鲁克林联邦陪审团 11 月 24 日（美东）裁定；敲诈勒索共谋不成立，量刑定于 2027 年 9 月 14 日" },
          { value: "35 / 322", label: "GPT-6.2 设计的蛋白结合体", detail: "OpenAI 与 Onava 实验中，322 个 minibinder 有 35 个（10.9%）显示结合，覆盖 5 个靶点" },
          { value: "112→14 GB", label: "7B · 8 卡每卡模型状态", detail: "示意：DDP 每参数 16 字节约 112GB，ZeRO-3 切 8 份约 14GB；不计激活" },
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
            { label: "AI 每日一学：ZeRO / FSDP", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 称 GPT-6 可设计蛋白质；文心 5.5 Flash Preview 开源；MAGI-2 480B 视频模型发布；小鹏 WorldGPT；Meta Muse 进驻 Instagram 私信", "通用模型伸向科学设计，国产模型继续开源，多模态与具身模型同日推进，AI 助手往社交入口里嵌"],
              ["科技", "华为在美 10 项罪名成立；Anthropic 跌破发行价、英伟达回吐；亚马逊买下 Decart 优化技术；神舟二十四号待发", "中美科技法律对抗、AI 资本市场情绪和算力软件栈竞争，同一天出现关键节点"],
              ["政治", "胡塞武装逼近亚丁、英国追加制裁；普京称报复不可避免；以军击杀哈马斯内部安全负责人；日本或删武器出口文件中「无核三原则」表述", "中东、俄乌两条战线都在升级，东亚安全政策出现敏感调整"],
              ["人文", "教皇方济各私人日记节选出版；首届儿童布克奖公布短名单；Tidal 将下架全 AI 生成歌曲；Alia Syed 获贾曼奖", "宗教人物的内心记录、儿童阅读推广，以及 AI 内容对音乐平台的冲击"],
              ["游戏", "索尼称《GTA6》为 PlayStation 史上最大首发；Xbox 版完整构建遭泄露；CDPR 与索尼签《巫师4》营销协议；Xbox Helix 曾计划免费联机", "现象级新作的纪录与盗版风险并存，主机平台的独占营销与订阅策略再受关注"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="通用模型做科学设计、国产模型开源，以及视频、具身和社交助手">
          <Rows
            rows={[
              {
                lead: "01",
                title: "OpenAI：GPT-6 系列可仅凭推理和代码设计新蛋白质",
                detail: "OpenAI 11 月 24 日发布预印本称，GPT-6 系列不调用专门生物模型即可生成蛋白骨架和序列；与 Onava 的实验中，322 个 minibinder 有 35 个对 5 个靶点之一显示结合。官方也写明：候选筛选仍依赖 Boltz-2 等专用结构预测模型，尚不能证明端到端零样本设计。",
                meta: "OpenAI 官方 · 2026-11-24",
              },
              {
                lead: "02",
                title: "百度开源文心 5.5 Flash Preview：2800 亿总参数、百万 Token 上下文",
                detail: "36 氪报道，文心 5.5 Flash Preview 于 11 月 24 日开源，总参数 2800 亿、每 Token 激活 140 亿，最长支持 100 万 Token 上下文。这是国产大模型继续以 MoE 架构开放权重的又一例。",
                meta: "36氪 · 2026-11-24",
              },
              {
                lead: "03",
                title: "MAGI-2 发布：480B 视频生成模型，原生音视频同出",
                detail: "Sand.ai 11 月 24 日发布 MAGI-2：总参数 480B、激活约 28B，预训练数据约 4T tokens，可生成最长 30 秒 1080p/25fps 带原生音频的视频，并称将开源权重和技术报告。Minutes of AI 汇总 Higgsfield 在 X 上的公告称，该模型目前在 Higgsfield 平台和 API 独家提供。",
                meta: "Sand.ai 官方博客 · Minutes of AI · 2026-11-24",
              },
              {
                lead: "04",
                title: "小鹏发布 WorldGPT：一个世界模型覆盖车、船、无人机和机器人",
                detail: "小鹏 11 月 24 日称，WorldGPT 在汽车、船、无人机、单臂/双臂机器人和人形机器人六类机器上共享学习，可根据画面和指令预测场景并规划动作。官方称其截至 11 月 12 日在 12 项公开基准上排名第一，50 项单臂操作任务平均成功率 95.2%。",
                meta: "小鹏汽车官方 · 2026-11-24",
              },
              {
                lead: "05",
                title: "Meta 把 Muse 智能体放进 Instagram 私信",
                detail: "TechCrunch 报道，用户可在 Instagram 私信里直接与 Muse 对话，让它解释帖子、整理收藏、把食谱视频变成购物清单；首批在美国、加拿大、墨西哥、日本和新加坡上线。Meta 称未经用户批准，Muse 不会分享、发布或发送任何内容。",
                meta: "TechCrunch · 2026-11-24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "GPT-6 models demonstrate intrinsic protein-design capabilities", site: "OpenAI", date: "2026-11-24", href: "https://openai.com/index/gpt-6-models-demonstrate-intrinsic-protein-design-capabilities/" },
              { title: "文心5.5 Flash Preview正式开源", site: "36氪", date: "2026-11-24", href: "https://www.36kr.com/newsflashes/4083337436517257" },
              { title: "MAGI-2: A 480B Frontier Video Generation Model", site: "Sand.ai", date: "2026-11-24", href: "https://sand.ai/blog/magi-2/" },
              { title: "XPENG unveils WorldGPT, a single AI model that learns across cars, robots and drones", site: "XPENG", date: "2026-11-24", href: "https://www.xpeng.com/news/01a20bcf44b3a1e838d68a02a2110153" },
              { title: "Meta brings its Muse AI assistant directly into Instagram DMs", site: "TechCrunch", date: "2026-11-24", href: "https://techcrunch.com/2026/11/24/meta-brings-its-muse-ai-assistant-directly-into-instagram-dms/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="华为案判决、AI 股回调、芯片软件栈并购和载人航天">
          <Rows
            rows={[
              {
                lead: "01",
                title: "美国陪审团裁定华为 12 项罪名中 10 项成立，华为称将维权",
                detail: "美国司法部称，布鲁克林联邦陪审团 11 月 24 日裁定华为及三家子公司违反对伊朗制裁、银行与电汇欺诈、共谋窃取商业秘密和洗钱等罪名成立，量刑定于 2027 年 9 月 14 日。据《卫报》转载路透社报道，陪审团认定敲诈勒索共谋不成立；华为称相关罪名缺乏法律依据。此案始于 2018 年孟晚舟在加拿大被捕。",
                meta: "美国司法部 · 卫报/路透社 · 2026-11-24（美东）",
              },
              {
                lead: "02",
                title: "Anthropic 上市不足一周跌破 83 美元发行价，英伟达回吐涨幅",
                detail: "TechCrunch 报道，Anthropic 股价 11 月 24 日盘中最低约 76 美元，较前一日收盘跌近 12%，而不到一周前它以每股 111.5 美元在纳斯达克首日亮相。同日英伟达盘中跌逾 7%，回吐黄仁勋复职后单日 30% 以上的涨幅。分析认为，这只股票的走势被视为公开市场如何给 AI 公司估值的风向标。",
                meta: "TechCrunch · 2026-11-24",
              },
              {
                lead: "03",
                title: "亚马逊买下 Decart 的 AI 优化技术并招揽团队，押注 Trainium",
                detail: "亚马逊 11 月 23 日（美东）宣布，购买以色列初创公司 Decart 的 Decart Optimization Stack 并雇用三位联合创始人及研究团队；多家媒体报道金额约 75 亿美元，亚马逊未置评。CNBC 称交易须经监管批准；TechCrunch 11 月 24 日分析认为，亚马逊意在用软件缩小 Trainium 与英伟达的差距。",
                meta: "CNBC · TechCrunch · 2026-11-23/24",
              },
              {
                lead: "04",
                title: "神舟二十四号计划今晨 08:18 发射，首位外籍航天员将访「天宫」",
                detail: "新华社报道，乘组为汤洪波、武毅和巴基斯坦航天员穆罕默德·齐尚·阿里；汤洪波将成为首位三次到访「天宫」的航天员。中国载人航天工程同时宣布，朱杨柱将留轨执行我国首次一年期在轨驻留试验。本页成稿时（08:10）尚未发射。",
                meta: "新华社 · 2026-11-24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Chinese Tech Giant Huawei and Subsidiaries Convicted of Sanctions Violations, Fraud, Conspiracy to Steal Trade Secrets, and Money Laundering", site: "U.S. Department of Justice", date: "2026-11-24", href: "https://www.justice.gov/opa/pr/chinese-tech-giant-huawei-and-subsidiaries-convicted-sanctions-violations-fraud-conspiracy" },
              { title: "China’s Huawei convicted of deceiving banks about business in Iran and stealing US trade secrets", site: "The Guardian / Reuters", date: "2026-11-24", href: "https://www.theguardian.com/technology/2026/nov/24/huawei-china-convicted-deceiving-banks-stealing-us-trade-secrets" },
              { title: "Anthropic shares fall below IPO price, a worrying sign for AI startups", site: "TechCrunch", date: "2026-11-24", href: "https://techcrunch.com/2026/11/24/anthropic-shares-fall-below-ipo-price-a-worrying-sign-for-ai-startups/" },
              { title: "Amazon to acquire AI startup Decart's chip software, hire founders", site: "CNBC", date: "2026-11-23", href: "https://www.cnbc.com/2026/11/23/amazon-decarts-ai-acquisition.html" },
              { title: "Amazon's Decart acquisition is a bet on using software to narrow the silicon gap with Nvidia", site: "TechCrunch", date: "2026-11-24", href: "https://techcrunch.com/2026/11/24/amazons-decart-acquisition-is-a-bet-on-using-software-to-narrow-the-gap-with-nvidia-in-the-ai-chip-race/" },
              { title: "中国瞄准11月25日08时18分发射神舟二十四号载人飞船", site: "新华网", date: "2026-11-24", href: "https://www.xinhuanet.com/20261124/18101736be3f4ef098c062ec82fb2a2a/c.html" },
              { title: "中国航天员将首次执行一年期在轨驻留试验任务", site: "新华网", date: "2026-11-24", href: "https://www.news.cn/20261124/68af4be6941d400eb6376fddc94da43e/c.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="也门战局、俄乌能源战、加沙停火压力，以及日本安保政策调整">
          <Rows
            rows={[
              {
                lead: "01",
                title: "胡塞武装推进至距亚丁约 60 公里，英国追加制裁",
                detail: "也门政府军发言人 11 月 24 日称，胡塞武装距政府所在地亚丁约 60 公里，「已准备进攻」，政府军已构筑防线并誓言守住城市。同日英国将胡塞武装整体列入其也门制裁名单，并制裁四名被指涉及酷刑和性暴力的高层人物。",
                meta: "France 24/法新社 · 美联社 · 路透社 · 2026-11-24",
              },
              {
                lead: "02",
                title: "普京：对乌克兰袭击俄炼油设施的报复「不可避免」",
                detail: "普京 11 月 24 日在克里姆林宫能源会议上称，基辅无视特朗普的停手请求继续袭击俄炼油厂，并要求加强能源设施防护。半岛电视台援引路透社消息称，据两名业内人士估计，10 月下旬以来乌方无人机袭击使俄炼厂原油加工量合计下降 45%；同日波兰指责俄无人机故意侵入其领空。",
                meta: "半岛电视台/路透社 · 2026-11-24",
              },
              {
                lead: "03",
                title: "以军空袭加沙城，哈马斯内部安全部门负责人身亡",
                detail: "加沙内政部称，哈马斯内部安全局局长纳伊姆·阿布·纳赫勒 11 月 24 日在加沙城遭无人机袭击身亡，另有四人受伤；以军和辛贝特称打击了一名哈马斯高级人物。哈马斯称这是战争罪，并呼吁停火担保方介入。",
                meta: "半岛电视台 · 2026-11-24",
              },
              {
                lead: "04",
                title: "日媒：日本政府或从武器出口规则前言删除「无核三原则」表述",
                detail: "新华社援引《朝日新闻》24 日报道，日本政府正研究修改「防卫装备转移三原则」，或删除前言中「恪守无核三原则」「不成为军事大国」等表述，并加入以出口为前提推进研发和产能的内容。此前日媒报道政府考虑为「不运进核武器」设置例外。",
                meta: "新华社/朝日新闻 · 2026-11-25",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Yemen’s army says Houthi fighters closing in on government stronghold of Aden", site: "France 24", date: "2026-11-24", href: "https://www.france24.com/en/middle-east/20261124-yemen-army-houthi-attack-aden" },
              { title: "Houthi rebels close in on the city of Aden as Yemeni forces dig in behind a fortified line", site: "AP News", date: "2026-11-24", href: "https://apnews.com/article/mideast-iran-gaza-israel-houthis-libya-november-24-2026-ba01cb036a849ba69873da5000ee08d5" },
              { title: "UK targets Houthis with new sanctions", site: "Reuters", date: "2026-11-24", href: "https://www.reuters.com/5f374b32b07b/world/uk-targets-houthis-with-new-sanctions-2026-11-24/" },
              { title: "Putin says retaliation ‘inevitable’ after Ukraine hit Russian oil plants", site: "Al Jazeera", date: "2026-11-24", href: "https://www.aljazeera.com/news/2026/11/24/putin-says-kyiv-hit-russian-oil-plants-despite-trump-plea-vows-retaliation" },
              { title: "Israeli air strike kills senior Hamas security official in Gaza", site: "Al Jazeera", date: "2026-11-24", href: "https://www.aljazeera.com/news/2026/11/24/israeli-air-strike-kills-senior-hamas-military-official-in-gaza" },
              { title: "日媒：日本政府或删除武器出口文件中“无核三原则”相关表述", site: "新华网", date: "2026-11-25", href: "https://www.news.cn/world/20261125/6107fb9f96dd4c5c928097ed5fd6b58d/c.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="宗教人物的私人记录、儿童文学大奖、AI 音乐治理与实验电影">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《教皇方济各私人日记》出版，披露其精神危机与自我怀疑",
                detail: "梵蒂冈新闻网 11 月 24 日称，信理部长官费尔南德斯枢机编辑的这本书收录方济各 1992–2024 年的日程本笔记，以五种语言在 94 个国家发行。《卫报》报道，节选写到他自述数次「遇见魔鬼」，以及 2018 年智利神职人员性侵丑闻后的痛悔；书中并非完整日记，且附编者评注。",
                meta: "梵蒂冈新闻网 · 卫报 · 2026-11-24",
              },
              {
                lead: "02",
                title: "首届儿童布克奖公布「Great Eight」短名单",
                detail: "布克奖基金会首个儿童小说奖项公布 8 部入围作，包括陈志勇（Shaun Tan）的 Hometown 和 Eoin Colfer 等人的图像小说 War；奖金 5 万英镑，与成人布克奖相同。四位儿童评委将加入评审，获奖者 2 月 2 日公布，期间将向 8–12 岁儿童赠送至少 3 万册入围书。",
                meta: "卫报 · 2026-11-24",
              },
              {
                lead: "03",
                title: "Tidal 将下架全 AI 生成歌曲，年底前删除逾 2900 万首",
                detail: "Tidal 称过去 90 天上传的歌曲中超过 43% 由 AI 生成，将于 12 月 9 日起移除完全由 AI 生成的音乐，并禁止发行商投递此类作品；AI 辅助创作仍可上架。这是继 Bandcamp 之后又一家主流平台直接禁用 AI 音乐。",
                meta: "TechCrunch · 2026-11-24",
              },
              {
                lead: "04",
                title: "威尔士裔印度艺术家 Alia Syed 获 Film London 贾曼奖",
                detail: "Syed 的实验电影关注记忆、移民与被遮蔽的历史，评委称赞其作品的「深度与成熟」，她将获得 1 万英镑奖金。贾曼奖已办到第 19 届，以发掘日后获国际认可的艺术家电影人著称。",
                meta: "卫报 · 2026-11-24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Humanity, fears, thirst for God, temptations: Francis’ mystical side in ‘Diary’", site: "Vatican News", date: "2026-11-24", href: "https://www.vaticannews.va/en/vatican-city/news/2026-11/personal-diary-pope-francis-cardinal-fernandez-book.html" },
              { title: "‘Menacing eyes’: Pope Francis’s diary details three encounters with the devil", site: "The Guardian", date: "2026-11-24", href: "https://www.theguardian.com/world/2026/nov/24/pope-francis-gates-of-hell-clerical-sexual-abuse-scandal-diary-excerpts-reveal" },
              { title: "First Children’s Booker prize reveals ‘Great Eight’ shortlist", site: "The Guardian", date: "2026-11-24", href: "https://www.theguardian.com/books/2026/nov/24/first-childrens-booker-prize-reveals-great-eight-shortlist" },
              { title: "Tidal to ban and remove millions of AI-generated tracks as AI slop inundates music streaming", site: "TechCrunch", date: "2026-11-24", href: "https://techcrunch.com/2026/11/24/tidal-to-ban-and-remove-millions-of-ai-generated-tracks-as-ai-slop-inundates-music-streaming/" },
              { title: "Alia Syed wins £10,000 Jarman award for ‘depth and maturity’ of her experimental films", site: "The Guardian", date: "2026-11-24", href: "https://www.theguardian.com/artanddesign/2026/nov/24/alia-syed-wins-10000-jarman-award-for-depth-and-maturity-of-her-experimental-films" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="《GTA6》的官方纪录与泄露风波，以及主机平台的营销与订阅之争">
          <Rows
            rows={[
              {
                lead: "01",
                title: "索尼：《GTA6》是 PlayStation 史上最大首发",
                detail: "GameSpot 引述索尼数据：11 月 19–22 日，PS5 上已有超过 3900 万独立玩家进入游戏，累计游玩 6.83 亿小时、人均 17.4 小时，同时在线人数创 PlayStation 所有游戏纪录；70% 的新激活 PS5 首个运行的游戏就是《GTA6》。",
                meta: "GameSpot · 2026-11-24",
              },
              {
                lead: "02",
                title: "《GTA6》Xbox 版完整构建遭泄露，民间尝试移植 PC",
                detail: "GameSpot 报道，黑客 Cyberleek 公开了 Xbox 版完整构建，Project Leonida 等社区已让游戏在 PC 上启动到黑屏阶段，并称在用 Claude 辅助逆向。Rockstar 尚未官宣 PC 版，传闻在 2027 年初；非官方移植可能倒逼其提速。",
                meta: "GameSpot · 2026-11-24",
              },
              {
                lead: "03",
                title: "CD Projekt 与索尼签约，涵盖《巫师4》营销合作",
                detail: "CDPR 财务长 11 月 24 日向投资者表示，新协议涵盖其游戏在 PlayStation 与 PS Plus 目录中的合作，以及《巫师4》营销活动；具体条款未披露。《巫师4》目标 2028 年发售。",
                meta: "GameSpot（援引 VGC）· 2026-11-24",
              },
              {
                lead: "04",
                title: "报道：Xbox 下一代主机 Project Helix 原计划免费开放联机",
                detail: "GameSpot 援引 Windows Central 称，Helix 在前任管理层时期被设计为可直接运行 Steam 等 PC 商店游戏，因此原计划取消付费联机；但在 Asha Sharma 掌舵、硬件成本上涨后，这一方案是否保留存疑。此为媒体报道，微软未确认。",
                meta: "GameSpot（援引 Windows Central）· 2026-11-24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "GTA 6 Players On PS5 Averaged 17+ Hours During First Weekend", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/gta-6-players-on-ps5-averaged-17-hours-during-first-weekend/" },
              { title: "GTA 6 Hacker Releases Full Xbox Build, And PC Modders Are Already Trying To Get It Running", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/gta-6-hacker-releases-full-xbox-build-and-pc-modders-are-already-trying-to-get-it-running/" },
              { title: "Just Like GTA 6, The Witcher 4 Has A PlayStation Deal", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/just-like-gta-6-the-witcher-4-has-a-playstation-deal/" },
              { title: "Xbox Project Helix Was Reportedly Designed To Make Online Multiplayer Free", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/xbox-project-helix-was-reportedly-designed-to-make-online-multiplayer-free/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：ZeRO / FSDP" id="learn" caption="前五期都在推理侧；本期转到训练侧：数据并行里的参数、梯度和优化器状态如何分片">
          <Callout lead="它在链路中的位置" tone="info">
            预训练和微调的主干是数据并行：每张卡跑不同的数据，再同步梯度。问题在于 DDP 让每张卡都存一整份模型状态。按混合精度 + Adam 的经典估算（示意），每个参数约 16 字节：FP16 参数 2 + FP16 梯度 2 + FP32 主权重 4 + Adam m 4 + v 4。7B 模型光模型状态就约 112GB，超过单张 80GB 卡——这就是显存墙。ZeRO / FSDP 的思路是：既然 N 张卡存的是同一份东西，就把它切成 N 片。
          </Callout>

          <Diagram
            direction="horizontal"
            nodes={[
              { id: "shard", label: "分片常驻", detail: "每卡只存 1/N 参数", kind: "terminal" },
              { id: "agf", label: "前向 all-gather", detail: "按 unit 拼出完整参数", kind: "box" },
              { id: "fwd", label: "前向计算", detail: "算完立即释放", kind: "box" },
              { id: "bwd", label: "反向 all-gather + 计算", detail: "再取一次参数", kind: "box" },
              { id: "rs", label: "reduce-scatter 梯度", detail: "每卡只留自己那片", kind: "box" },
              { id: "opt", label: "本地优化器更新", detail: "只更新自己的 1/N", kind: "terminal" },
            ]}
            edges={[
              { from: "shard", to: "agf", label: "预取" },
              { from: "agf", to: "fwd", label: "逐层" },
              { from: "fwd", to: "bwd", label: "逆序" },
              { from: "bwd", to: "rs", label: "梯度" },
              { from: "rs", to: "opt", label: "分片" },
            ]}
          />

          <Section heading="交互对照：分片布局、每卡显存、通信时间线" caption="先选策略，再切换视图；所有数字均为按公式的示意估算">
            <Segmented
              value={stage}
              onChange={setStage}
              options={[
                { value: "ddp", label: "DDP" },
                { value: "z1", label: "ZeRO-1" },
                { value: "z2", label: "ZeRO-2" },
                { value: "z3", label: "ZeRO-3 / FSDP" },
              ]}
            />
            <Segmented
              value={learnView}
              onChange={setLearnView}
              options={[
                { value: "layout", label: "分片布局" },
                { value: "memory", label: "每卡显存" },
                { value: "timeline", label: "通信时间线" },
              ]}
            />
            {learnView === "layout" ? renderLayout(theme, stage) : null}
            {learnView === "memory" ? (
              <Segmented
                value={model}
                onChange={setModel}
                options={[
                  { value: "7b", label: "7B · 8 卡" },
                  { value: "70b", label: "70B · 64 卡" },
                ]}
              />
            ) : null}
            {learnView === "memory" ? renderMemory(theme, model, stage) : null}
            {learnView === "timeline" ? (
              <Segmented
                value={overlap}
                onChange={setOverlap}
                options={[
                  { value: "on", label: "预取 + 重叠" },
                  { value: "off", label: "不重叠" },
                ]}
              />
            ) : null}
            {learnView === "timeline" ? renderTimeline(theme, overlap) : null}
            <Text>
              {learnView === "timeline"
                ? "时间线只适用于 ZeRO-3 / FSDP：参数平时是分片的，所以前向和反向各要 all-gather 一次，反向后 reduce-scatter 梯度。DDP 和 ZeRO-1/2 没有逐层 all-gather 参数这一步。"
                : STAGE_NOTE[stage]}
            </Text>
          </Section>

          <Section heading="量化直觉：每卡模型状态与通信量" caption="Ψ = 参数量；N = 数据并行卡数。按 ZeRO 论文的公式计算，均为示意，不含激活、临时缓冲和碎片">
            <Table
              columns={["策略", "参数", "梯度", "优化器状态", "每卡合计", "每步通信（每 rank）"]}
              rows={memRows}
            />
            <Table
              columns={["来源", "口径", "结果", "务必记住"]}
              rows={[
                ["公式（本页示意）", "DDP：16Ψ；ZeRO-1：4Ψ+12Ψ/N；ZeRO-2：2Ψ+14Ψ/N；ZeRO-3：16Ψ/N", `当前选择 ${m.label}：DDP ${fmt(16 * m.psi)} GB → ZeRO-3 ${fmt((16 * m.psi) / m.n)} GB`, "只算模型状态。长序列下激活可能比这更大，要另靠重计算或序列并行"],
                ["ZeRO 论文（Rajbhandari 等，2019）", "7.5B 模型、64 路数据并行、K=12", "每卡约 120GB → 31.4GB（P_os）→ 16.6GB（P_os+g）→ 1.88GB（P_os+g+p）", "论文的理论示例，不是某台集群的实测显存"],
                ["通信量", "all-reduce ≈ reduce-scatter + all-gather", "DDP / ZeRO-1 / ZeRO-2 ≈ 2Ψ；ZeRO-3 ≈ 3Ψ（前向 gather Ψ + 反向 gather Ψ + reduce-scatter Ψ）", "ZeRO-3 通信约为 DDP 的 1.5 倍，能否被计算掩盖取决于网络带宽和 unit 大小"],
              ]}
            />
          </Section>

          <Section heading="底层机制与张量流转">
            <Steps
              steps={[
                { title: "按 unit 包装并分片", detail: "FSDP 通常把每个 Transformer block 作为一个 unit。FSDP1 把 unit 内参数拍平成一个 FlatParameter 再均分；FSDP2 的 fully_shard 让每个参数按第 0 维单独切成 DTensor，名字和形状不变。" },
                { title: "前向：all-gather → 计算 → 释放", detail: "进入某个 unit 前，各 rank 贡献自己那一片，拼出完整参数；算完立即丢弃非本地分片（reshard_after_forward）。同时预取下一个 unit，让通信藏在计算之后。" },
                { title: "反向：再 gather，再 reduce-scatter", detail: "反向按逆序再 all-gather 一次参数算梯度，随即对梯度做 reduce-scatter：求和后每个 rank 只留下自己负责的那 1/N。完整梯度从不在任何一张卡上长期存在。" },
                { title: "优化器只更新本地分片", detail: "每个 rank 用自己那片 FP32 主权重和 Adam 状态完成更新，再转回半精度分片。下一个 step 的前向会通过 all-gather 自然拿到其他 rank 更新后的参数。" },
              ]}
            />
          </Section>

          <Section heading="工程代价与适用边界">
            <Rows
              rows={[
                { lead: "代价", title: "通信多 50%，且对网络和 unit 粒度敏感", detail: "ZeRO-3 每步约 3Ψ 通信。跨节点带宽不足、或 unit 切得太碎导致大量小消息时，预取盖不住通信，GPU 会空等；unit 太粗又会抬高 gather 后的显存峰值。" },
                { lead: "组合", title: "HSDP 与 TP/PP 是大规模训练的常态", detail: "HSDP 在节点内分片、跨节点复制，把 all-gather 留在 NVLink 内。更大模型通常再叠加张量并行（切单层矩阵）和流水线并行（切层），FSDP2 的 DTensor 便于与 TP 组合成 2D 并行。" },
                { lead: "取舍", title: "CPU offload 和 checkpoint 都有隐性成本", detail: "把优化器状态挪到 CPU 能再省显存，但受 PCIe 带宽和 CPU 计算拖累，step 可能显著变慢。保存模型时，要么 gather 成完整 state dict（有显存与 I/O 峰值），要么用分布式 checkpoint 让各 rank 写自己的分片。" },
                { lead: "边界", title: "模型本来就装得下时，ZeRO-1/2 往往更划算", detail: "ZeRO-1/2 通信量与 DDP 相同，几乎是「免费」省显存；只有参数本身放不下或想把 batch 开大时，才值得付 ZeRO-3 的 1.5 倍通信。激活显存则要靠重计算、序列并行另外解决。" },
              ]}
            />
            <LinkCards
              links={[
                { title: "ZeRO: Memory Optimizations Toward Training Trillion Parameter Models", site: "arXiv 1910.02054 / Microsoft", date: "2019", href: "https://arxiv.org/abs/1910.02054" },
                { title: "PyTorch FSDP: Experiences on Scaling Fully Sharded Data Parallel", site: "arXiv 2304.11277 / Meta", date: "2023", href: "https://arxiv.org/abs/2304.11277" },
                { title: "Getting Started with Fully Sharded Data Parallel (FSDP2)", site: "PyTorch Tutorials", date: "官方教程", href: "https://docs.pytorch.org/tutorials/intermediate/FSDP_tutorial.html" },
                { title: "Zero Redundancy Optimizer", site: "DeepSpeed 文档", date: "官方教程", href: "https://www.deepspeed.ai/tutorials/zero/" },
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
              { value: "train", label: "训练基础" },
              { value: "shard", label: "分片机制" },
              { value: "comm", label: "通信原语" },
              { value: "news", label: "今日新闻" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}
    </Page>
  );
}
