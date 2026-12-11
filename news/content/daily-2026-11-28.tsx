import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Sched = "gpipe" | "1f1b" | "inter" | "zb";
type PStr = "2" | "4" | "8";
type MStr = "8" | "16" | "32";
type GlossCat = "all" | "pp" | "sys" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };
type OpType = "F" | "B" | "W";
type Op = { t: OpType; mb: number; vs: number };
type Blk = { dev: number; start: number; len: number; t: OpType; mb: number; chunk: number };
type SimResult = { blocks: Blk[]; makespan: number; bubble: number; peakAct: number };

const SCHEDS: Sched[] = ["gpipe", "1f1b", "inter", "zb"];
const SCHED_NAME: Record<Sched, string> = { gpipe: "GPipe", "1f1b": "1F1B", inter: "Interleaved 1F1B（v=2）", zb: "Zero Bubble（B/W 拆分，贪心示意）" };
const SCHED_SHORT: Record<Sched, string> = { gpipe: "GPipe", "1f1b": "1F1B", inter: "Interleaved", zb: "ZB" };
const SCHED_NOTE: Record<Sched, string> = {
  gpipe: "先把 m 个 micro-batch 的前向全部做完，再统一做反向。调度最简单，但每张卡要同时攥着 m 份激活，显存随 m 线性上涨；开头灌满、结尾排空各留下 p−1 段空转。",
  "1f1b": "每张卡先做 p−d−1 个前向「预热」，然后前向、反向交替进行，做完一个反向就释放一份激活。气泡总量与 GPipe 相同，但激活峰值从 m 份降到最多 p 份，因此能把 m 调大来摊薄气泡。",
  inter: "每张卡不再只拿连续的一段层，而是拿 v 段不相邻的小块（虚拟 stage）。每块更薄、算得更快，灌满和排空的时间缩短到约 1/v，代价是 stage 之间的点对点通信次数也变成约 v 倍。",
  zb: "把反向拆成两半：B 只算对输入的梯度（下游 stage 急着要），W 算对权重的梯度（谁也不等它）。W 被挪去填原本空着的时间段，气泡明显缩小。本示意用贪心规则排程（B 优先、其次 F、空闲时做 W），并限制每卡在途激活不超过 p 份，即 1F1B 的峰值；论文中精心设计的 ZB-H1 气泡还能更小。",
};
const P_OPTS: PStr[] = ["2", "4", "8"];
const M_OPTS: MStr[] = ["8", "16", "32"];

function durOf(kind: Sched, t: OpType): number {
  if (kind === "inter") return t === "F" ? 1 : 2;
  if (kind === "zb") return 2;
  return t === "F" ? 2 : 4;
}

function buildOrder(kind: Sched, p: number, m: number, d: number): Op[] {
  const ops: Op[] = [];
  if (kind === "gpipe") {
    for (let i = 0; i < m; i++) ops.push({ t: "F", mb: i, vs: d });
    for (let i = 0; i < m; i++) ops.push({ t: "B", mb: i, vs: d });
    return ops;
  }
  if (kind === "1f1b") {
    const w = Math.min(p - d - 1, m);
    for (let i = 0; i < w; i++) ops.push({ t: "F", mb: i, vs: d });
    for (let i = 0; i < m - w; i++) {
      ops.push({ t: "F", mb: w + i, vs: d });
      ops.push({ t: "B", mb: i, vs: d });
    }
    for (let i = m - w; i < m; i++) ops.push({ t: "B", mb: i, vs: d });
    return ops;
  }
  const v = 2;
  const total = m * v;
  const warm = Math.min((p - d - 1) * 2 + (v - 1) * p, total);
  const fwd = (k: number): Op => {
    const chunk = Math.floor(k / p) % v;
    const mb = Math.floor(k / (p * v)) * p + (k % p);
    return { t: "F", mb, vs: chunk * p + d };
  };
  const bwd = (k: number): Op => {
    const chunk = v - 1 - (Math.floor(k / p) % v);
    const mb = Math.floor(k / (p * v)) * p + (k % p);
    return { t: "B", mb, vs: chunk * p + d };
  };
  for (let k = 0; k < warm; k++) ops.push(fwd(k));
  for (let i = 0; i < total - warm; i++) {
    ops.push(fwd(warm + i));
    ops.push(bwd(i));
  }
  for (let k = total - warm; k < total; k++) ops.push(bwd(k));
  return ops;
}

function simulate(kind: Sched, p: number, m: number): SimResult {
  const v = kind === "inter" ? 2 : 1;
  const V = p * v;
  const fin = new Map<string, number>();
  const key = (t: OpType, mb: number, vs: number) => t + mb + "_" + vs;
  const done = (k: string, now: number) => {
    const f = fin.get(k);
    return f !== undefined && f <= now;
  };
  const ready = (op: Op, now: number) => {
    if (op.t === "F") return op.vs === 0 || done(key("F", op.mb, op.vs - 1), now);
    if (op.t === "B") {
      if (!done(key("F", op.mb, op.vs), now)) return false;
      return op.vs === V - 1 ? true : done(key("B", op.mb, op.vs + 1), now);
    }
    return done(key("B", op.mb, op.vs), now);
  };
  const blocks: Blk[] = [];
  const busy: number[] = Array(p).fill(0);
  const orders = kind === "zb" ? [] : Array.from({ length: p }, (_, d) => buildOrder(kind, p, m, d));
  const idx: number[] = Array(p).fill(0);
  const zbNextF: number[] = Array(p).fill(0);
  const zbB: Set<number>[] = Array.from({ length: p }, () => new Set<number>());
  const zbW: number[][] = Array.from({ length: p }, () => []);
  const zbInflight: number[] = Array(p).fill(0);
  const target = kind === "zb" ? 3 * m : 2 * m * v;
  const count: number[] = Array(p).fill(0);
  let t = 0;
  const run = (d: number, op: Op) => {
    const len = durOf(kind, op.t);
    fin.set(key(op.t, op.mb, op.vs), t + len);
    busy[d] = t + len;
    blocks.push({ dev: d, start: t, len, t: op.t, mb: op.mb, chunk: Math.floor(op.vs / p) });
    count[d]++;
  };
  while (count.some((c) => c < target) && t < 100000) {
    for (let d = 0; d < p; d++) {
      if (busy[d] > t || count[d] >= target) continue;
      if (kind !== "zb") {
        const op = orders[d][idx[d]];
        if (op && ready(op, t)) { run(d, op); idx[d]++; }
        continue;
      }
      let picked: Op | null = null;
      const bs = Array.from(zbB[d]).sort((a, b) => a - b);
      for (const mb of bs) {
        const op: Op = { t: "B", mb, vs: d };
        if (ready(op, t)) { picked = op; zbB[d].delete(mb); zbW[d].push(mb); break; }
      }
      if (!picked && zbNextF[d] < m && zbInflight[d] < Math.min(p, m)) {
        const op: Op = { t: "F", mb: zbNextF[d], vs: d };
        if (ready(op, t)) { picked = op; zbNextF[d]++; zbB[d].add(op.mb); zbInflight[d]++; }
      }
      if (!picked && zbW[d].length > 0) {
        const mb = zbW[d][0];
        const op: Op = { t: "W", mb, vs: d };
        if (ready(op, t)) { picked = op; zbW[d].shift(); zbInflight[d]--; }
      }
      if (picked) run(d, picked);
    }
    t++;
  }
  const makespan = Math.max(...blocks.map((b) => b.start + b.len));
  const work = blocks.reduce((s, b) => s + b.len, 0);
  let peak = 0;
  for (let d = 0; d < p; d++) {
    const ev: { at: number; delta: number }[] = [];
    for (const b of blocks) {
      if (b.dev !== d) continue;
      if (b.t === "F") ev.push({ at: b.start, delta: 1 / v });
      const releases = kind === "zb" ? b.t === "W" : b.t === "B";
      if (releases) ev.push({ at: b.start + b.len, delta: -1 / v });
    }
    ev.sort((a, b) => a.at - b.at || a.delta - b.delta);
    let cur = 0;
    for (const e of ev) { cur += e.delta; if (cur > peak) peak = cur; }
  }
  return { blocks, makespan, bubble: 1 - work / (p * makespan), peakAct: peak };
}

function pct(x: number): string {
  return (x * 100).toFixed(1) + "%";
}

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function render3D(theme: Theme) {
  const c = theme.dataviz.categorical;
  const stages = [0, 1, 2, 3];
  const reps = [0, 1];
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="3D 并行示意：数据并行副本、流水线 stage 与 stage 内张量并行的位置关系">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>流水线并行在 3D 并行中的位置（16 张卡，示意）</text>
      {reps.map((r) => {
        const y = 62 + r * 130;
        return (
          <g key={"r" + r}>
            {txt(theme, 24, y + 42, "DP 副本 " + r, 13, "start", theme.text.primary)}
            {stages.map((s) => {
              const x = 110 + s * 150;
              return (
                <g key={"s" + r + s}>
                  <rect x={x} y={y} width="112" height="80" rx="10" fill={c[0]} fillOpacity={0.1} stroke={c[0]} />
                  {txt(theme, x + 56, y + 18, "Stage " + s + "：层 " + (s * 8) + "–" + (s * 8 + 7), 11, "middle", theme.text.primary)}
                  <rect x={x + 12} y={y + 30} width="40" height="36" rx="5" fill={c[2]} fillOpacity={0.22} stroke={c[2]} />
                  <rect x={x + 60} y={y + 30} width="40" height="36" rx="5" fill={c[2]} fillOpacity={0.22} stroke={c[2]} />
                  {txt(theme, x + 32, y + 53, "TP0", 11, "middle", theme.text.primary)}
                  {txt(theme, x + 80, y + 53, "TP1", 11, "middle", theme.text.primary)}
                  {s < 3 ? <line x1={x + 112} y1={y + 40} x2={x + 150} y2={y + 40} stroke={c[1]} strokeWidth={2.5} /> : null}
                  {s < 3 ? <polygon points={(x + 150) + "," + (y + 40) + " " + (x + 142) + "," + (y + 35) + " " + (x + 142) + "," + (y + 45)} fill={c[1]} /> : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {stages.map((s) => (
        <line key={"dp" + s} x1={166 + s * 150} y1="142" x2={166 + s * 150} y2="192" stroke={c[3]} strokeDasharray="5 4" strokeWidth={1.8} />
      ))}
      <rect x="24" y="282" width="14" height="10" fill={c[1]} />
      {txt(theme, 44, 291, "PP：相邻 stage 点对点发送激活（前向）/ 梯度（反向），通信量小，可跨节点", 12)}
      <rect x="24" y="300" width="14" height="10" fill={c[2]} fillOpacity={0.5} />
      {txt(theme, 44, 309, "TP：stage 内每层都要 All-Reduce，通信最频繁，通常留在节点内 NVLink", 12)}
      <line x1="24" y1="323" x2="38" y2="323" stroke={c[3]} strokeDasharray="5 4" strokeWidth={2} />
      {txt(theme, 44, 327, "DP：每步末对同一 stage 的梯度做 All-Reduce（或 ZeRO 的 Reduce-Scatter）", 12)}
    </svg>
  );
}

function renderGantt(theme: Theme, kind: Sched, p: number, m: number, sim: SimResult) {
  const c = theme.dataviz.categorical;
  const left = 64;
  const chartW = 636;
  const rowH = p <= 4 ? 30 : 22;
  const top = 46;
  const scale = chartW / sim.makespan;
  const h = top + p * rowH + 64;
  const color = (b: Blk) => (b.t === "F" ? c[0] : b.t === "B" ? c[1] : c[2]);
  return (
    <svg width="100%" viewBox={"0 0 720 " + h} role="img" aria-label={SCHED_NAME[kind] + " 调度时间线示意，" + p + " 个 stage，" + m + " 个 micro-batch"}>
      <text x="16" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>{SCHED_NAME[kind] + "：p = " + p + "，m = " + m + "（示意）"}</text>
      {Array.from({ length: p }, (_, d) => (
        <g key={"row" + d}>
          <rect x={left} y={top + d * rowH} width={chartW} height={rowH - 4} fill={theme.fill.secondary} fillOpacity={0.55} rx="3" />
          {txt(theme, left - 8, top + d * rowH + rowH / 2 + 2, "Stage " + d, 11, "end", theme.text.primary)}
        </g>
      ))}
      {sim.blocks.map((b, i) => {
        const w = Math.max(b.len * scale - 1, 0.8);
        const x = left + b.start * scale;
        const y = top + b.dev * rowH;
        return (
          <g key={"b" + i}>
            <rect x={x} y={y} width={w} height={rowH - 4} fill={color(b)} fillOpacity={b.chunk === 1 ? 0.5 : 0.9} />
            {w >= 13 ? txt(theme, x + w / 2, y + rowH / 2 + 2, String(b.mb + 1), 10, "middle", "#ffffff") : null}
          </g>
        );
      })}
      <rect x={left} y={h - 46} width="12" height="10" fill={c[0]} />
      {txt(theme, left + 16, h - 37, "F 前向", 11)}
      <rect x={left + 70} y={h - 46} width="12" height="10" fill={c[1]} />
      {txt(theme, left + 86, h - 37, kind === "zb" ? "B 输入梯度" : "B 反向", 11)}
      {kind === "zb" ? <rect x={left + 160} y={h - 46} width="12" height="10" fill={c[2]} /> : null}
      {kind === "zb" ? txt(theme, left + 176, h - 37, "W 权重梯度", 11) : null}
      {kind === "inter" ? txt(theme, left + 160, h - 37, "深色 = 第 1 块层，浅色 = 第 2 块层", 11) : null}
      {txt(theme, left, h - 16, "灰色底 = 空转（气泡）；格内数字为 micro-batch 编号；时长假设 F : B = 1 : 2，ZB 中 B、W 各占一半（示意，不计通信时间）", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderCompare(theme: Theme, p: number, m: number, sims: Record<Sched, SimResult>, cur: Sched) {
  const c = theme.dataviz.categorical;
  const maxAct = Math.max(...SCHEDS.map((s) => sims[s].peakAct));
  return (
    <svg width="100%" viewBox="0 0 720 266" role="img" aria-label="四种调度的气泡率与激活显存峰值对比条形图示意">
      <text x="16" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>{"同一组 p = " + p + "、m = " + m + "：四种调度对比（模拟结果，示意）"}</text>
      {txt(theme, 140, 56, "气泡率（空转时间占比）", 12, "start", theme.text.primary)}
      {txt(theme, 450, 56, "激活显存峰值（单位：一份完整 stage 激活）", 12, "start", theme.text.primary)}
      {SCHEDS.map((s, i) => {
        const y = 72 + i * 40;
        const bw = Math.max(2, sims[s].bubble * 520);
        const aw = Math.max(2, (sims[s].peakAct / maxAct) * 170);
        const on = s === cur;
        return (
          <g key={s}>
            {txt(theme, 16, y + 15, SCHED_SHORT[s], 13, "start", on ? theme.text.primary : theme.text.secondary)}
            <rect x="140" y={y} width={Math.min(bw, 260)} height="20" rx="3" fill={c[3]} fillOpacity={on ? 0.95 : 0.45} />
            {txt(theme, 146 + Math.min(bw, 260), y + 15, pct(sims[s].bubble), 12, "start", theme.text.primary)}
            <rect x="450" y={y} width={aw} height="20" rx="3" fill={c[4] ?? c[0]} fillOpacity={on ? 0.95 : 0.45} />
            {txt(theme, 456 + aw, y + 15, sims[s].peakAct.toFixed(1) + " 份", 12, "start", theme.text.primary)}
          </g>
        );
      })}
      {txt(theme, 16, 236, "公式参照：GPipe / 1F1B 气泡占比 (p−1)/(m+p−1) = " + pct((p - 1) / (m + p - 1)) + "；Interleaved (p−1)/(v·m+p−1) = " + pct((p - 1) / (2 * m + p - 1)) + "（v = 2）", 11, "start", theme.text.tertiary)}
      {txt(theme, 16, 254, "ZB-H1 理论值 (p−1)/(3m+p−1) = " + pct((p - 1) / (3 * m + p - 1)) + "（按 F = B = W 计）；ZB 柱为贪心排程模拟，可能略高于理论值", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "pp", term: "流水线并行（PP）", meaning: "把模型按层切成几段，每段放在一组卡上，数据像流水线一样依次流过。", why: "解决单卡或单节点放不下整个模型的问题，是 3D 并行里跨节点最友好的一维。" },
  { cat: "pp", term: "Stage（流水线段）", meaning: "流水线中的一段连续层，以及负责它的那组 GPU。", why: "p 个 stage 意味着一个样本要依次经过 p 组卡，前一段算完才能交给下一段。" },
  { cat: "pp", term: "Micro-batch（微批次）", meaning: "把一个大批次再切成 m 个小份，逐份送进流水线。", why: "m 越大，流水线「满载」的时间占比越高，气泡越小；但受全局 batch 大小限制。" },
  { cat: "pp", term: "流水线气泡（bubble）", meaning: "流水线灌满之前和排空之后，部分 stage 无事可做的空转时间。", why: "1F1B 的气泡占比约为 (p−1)/(m+p−1)，是 PP 最主要的效率损失。" },
  { cat: "pp", term: "GPipe", meaning: "谷歌 2018 年提出：所有 micro-batch 先做完前向，再统一做反向。", why: "最早的同步流水线方案，简单但激活显存随 m 线性增长，常需配合重计算。" },
  { cat: "pp", term: "1F1B", meaning: "One Forward One Backward：预热后每做一个前向就做一个反向。", why: "气泡与 GPipe 相同，但每卡最多同时保留约 p 份激活，可放心加大 m。" },
  { cat: "pp", term: "Interleaved 1F1B / 虚拟 stage", meaning: "每张卡负责 v 段不相邻的层块，一个 micro-batch 在流水线上绕 v 圈。", why: "Megatron-LM 提出，气泡缩小约 v 倍，通信次数增加约 v 倍。" },
  { cat: "pp", term: "B / W 拆分（Zero Bubble）", meaning: "反向拆成两半：B 算输入梯度并立刻传给上一段，W 算权重梯度、可以延后。", why: "W 不在依赖链上，可以挪去填气泡；论文称同等显存下吞吐最高比 1F1B 高 23%。" },
  { cat: "pp", term: "优化器步同步旁路", meaning: "Zero Bubble 中，优化器更新前不再全局等待梯度范数、NaN 检查，而是先更新、事后验证，必要时回滚。", why: "消除每步末尾的全局同步点，否则流水线在步与步之间仍会留下气泡。" },
  { cat: "pp", term: "DualPipe", meaning: "DeepSeek-V3 使用的双向流水线：两端同时注入 micro-batch，前向块和反向块成对重叠。", why: "主要为了用计算掩盖 MoE 的跨节点 All-to-All；代价是每卡保存两份参数。" },
  { cat: "pp", term: "激活（activation）与激活显存峰值", meaning: "前向时每层的中间结果，反向求梯度要用；峰值指某一时刻同时保留的最大量。", why: "决定了 PP 能否放下更大的 m 或更长的序列，是不同调度的核心差异之一。" },
  { cat: "pp", term: "激活重计算（recomputation）", meaning: "前向时只存少量检查点，反向需要时再重算一遍中间结果。", why: "用约 1/3 的额外计算换显存，常和 GPipe 或长序列训练搭配使用。" },
  { cat: "sys", term: "P2P send / recv", meaning: "两张卡之间的点对点收发，不像 All-Reduce 那样所有卡都参与。", why: "PP 只在相邻 stage 间传 [b, s, h] 形状的激活或梯度，通信量小，可走跨节点网络。" },
  { cat: "sys", term: "张量并行（TP）", meaning: "把一层内部的大矩阵按行或列切到多张卡上，一起算一层。", why: "每层都要 All-Reduce，通信最频繁，通常放在节点内用 NVLink。" },
  { cat: "sys", term: "数据并行（DP）", meaning: "每组卡都持有完整模型（或其分片），各算不同的数据，最后同步梯度。", why: "3D 并行的最外层；PP 的 m = 全局 batch ÷（DP 规模 × micro-batch 大小）。" },
  { cat: "sys", term: "上下文并行（CP）", meaning: "把一条长序列沿序列维切到多张卡上，各算一段注意力。", why: "长上下文训练时与 PP 组合，降低每卡激活显存。" },
  { cat: "sys", term: "梯度累积", meaning: "多个 micro-batch 的梯度先加在一起，攒够一个全局 batch 再更新一次参数。", why: "流水线中所有 micro-batch 跑完后才做一次优化器更新（flush），保证同步训练语义。" },
  { cat: "news", term: "语义层（semantic layer）", meaning: "统一定义「营收」「活跃客户」等业务指标的一层软件。", why: "OpenAI 的 Athena 据称类似语义层，让数据分析智能体少靠猜。" },
  { cat: "news", term: "自回归图像生成", meaning: "像写文章一样逐个生成图像片段，而不是从噪声中逐步去噪（扩散）。", why: "英伟达 Nemotron-Labs-Image-30B-A3B 采用这条路线，与 LLM 技术栈更统一。" },
  { cat: "news", term: "控制平面（control plane）", meaning: "云平台中负责调度、配置和管理资源的「总控」部分。", why: "据路透，攻击者经软件漏洞进入美国空军 Cloud One 的控制平面。" },
  { cat: "news", term: "分布式数字身份 / 可验证凭证", meaning: "用户自己持有密钥和凭证，验证方通过区块链核验真伪，可只披露必要信息。", why: "十一部门新规以「身份链」为底座，推动跨平台、跨行业身份互认。" },
  { cat: "news", term: "卫星直连手机（D2D）", meaning: "普通手机不加装设备，直接与卫星通信。", why: "需要低频段频谱，SpaceX 因此关注 Anterix 的 900 MHz 频谱。" },
  { cat: "news", term: "Z 箍缩聚变裂变混合堆", meaning: "用强大电流脉冲压缩燃料引发聚变，再用聚变中子驱动外围裂变包层放能。", why: "我国团队公布供热示范堆两阶段规划，设计聚变功率 200 MW。" },
  { cat: "news", term: "大额存单 / 贷款罚息", meaning: "大额存单是起点较高的定期存款凭证；罚息是贷款逾期后加收的利息。", why: "央行新规将个人认购门槛降至 10 万元，并取消罚息利率上下限。" },
  { cat: "news", term: "但书条款（notwithstanding clause）", meaning: "加拿大宪法允许议会在一定期限内凌驾于部分基本权利条款之上的规定。", why: "魁北克 21 号法案援引此条款，最高法院大体维持该法。" },
  { cat: "news", term: "日活跃用户（DAU）", meaning: "一天内至少登录一次游戏或应用的用户数。", why: "GTA 6 上线首周，《使命召唤》《堡垒之夜》DAU 分别下降 46%、25%。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [sched, setSched] = useState<Sched>("1f1b");
  const [pStr, setPStr] = useState<PStr>("4");
  const [mStr, setMStr] = useState<MStr>("8");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const p = Number(pStr);
  const m = Number(mStr);
  const sims: Record<Sched, SimResult> = {
    gpipe: simulate("gpipe", p, m),
    "1f1b": simulate("1f1b", p, m),
    inter: simulate("inter", p, m),
    zb: simulate("zb", p, m),
  };
  const cur = sims[sched];

  return (
    <Page
      title="每日资讯 · 2026-11-28"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 27 日上午至 11 月 28 日上午约 24 小时内五个领域的要闻，并用可交互的调度时间线讲解流水线并行的气泡优化：GPipe、1F1B、Interleaved 1F1B 与 Zero Bubble。"
    >
      <Callout lead="今日主线" tone="info">
        OpenAI 反诉苹果，AI 硬件竞争蔓延到供应链；SAP 传将裁员至少 1 万人。被禁的 GB300 机柜现身上海数据中心，美国空军云平台被曝遭入侵。西班牙周日大选，海湾局势继续升级，台湾地区今天举行地方选举并同步进行核电公投。每日一学讲流水线并行如何一步步把气泡压小。
      </Callout>

      <Metrics
        metrics={[
          { value: "≥ 1 万人", label: "SAP 拟裁员规模", detail: "据彭博，约占全球 11 万余员工的 9%，最终数字待谈判" },
          { value: "最高 +23%", label: "Zero Bubble 相对 1F1B 的吞吐提升", detail: "论文数据，同等显存限制；放宽显存时可到 31%" },
          { value: pct((p - 1) / (m + p - 1)), label: "当前 p、m 下 1F1B 的气泡占比", detail: "按 (p−1)/(m+p−1) 计算，随下方选择实时变化（示意）" },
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
            { label: "AI 每日一学：流水线并行与气泡优化", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 反诉苹果；SAP 拟裁员至少 1 万；OpenAI 被曝开发 Athena 数据平台；英伟达开源自回归图像模型；微信开源 WeMM-Ecom", "AI 竞争从模型延伸到硬件供应链、企业数据入口和组织结构"],
              ["科技", "GB300 机柜现身上海数据中心；美国空军 Cloud One 遭入侵；分布式数字身份新规；SpaceX 有意收购 900 MHz 频谱；Z 箍缩混合堆规划", "出口管制执行、云安全、数字身份和能源技术都出现具体进展"],
              ["政治", "西班牙周日大选；美军打瘫突破封锁商船、意方称无人机为伊朗制造；乌克兰提议黑海停火；台湾地区地方选举与核电公投；央行利率新规", "欧洲政治走向、海湾冲突升级风险与国内金融规则同时变化"],
              ["人文", "加拿大最高法院维持魁北克宗教标志禁令；肯尼亚邪教头目再获罪；法国书店倒闭潮；俄罗斯抹去古拉格记忆；韩国学校防 AI 作弊", "宗教自由、历史记忆与教育公平在不同社会引发讨论"],
              ["游戏", "Silksong 资料片定档并成立发行品牌；GTA 6 首周行业影响；《现代战争 4》登顶 PC 收入榜；Marvelous 自愿离职；Yooka-Laylee 跳过 Xbox", "超级大作挤压其他游戏的在线时长，中小厂商面对成本压力"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="诉讼、裁员、企业数据平台与开源模型">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 反诉苹果：指其窃取硬件机密并胁迫双方共同的供应商", detail: "据 FT，OpenAI 于美国时间 11 月 27 日在加州法院提起反诉，称一名员工从苹果跳槽 OpenAI 半年后回到苹果，带回了 OpenAI 硬件设备的图片、工程和供应商资料；苹果 7 月先起诉 OpenAI 挖角窃密。两家曾合作把 ChatGPT 接入 iPhone，如今在 AI 硬件上正面竞争，供应链也成了战场。", meta: "FT（经 The Decoder、IT之家、Engadget 转述）· 2026-11-27" },
              { lead: "02", title: "SAP 拟裁员至少 1 万人，推进 AI 重组", detail: "据彭博，裁员约占全球 11 万余员工的 9%，产品开发、工程和销售受影响最大，最终数字还要和员工代表谈判；德国员工的就业保障持续到 2028 年。继甲骨文、微软之后，又一家企业软件巨头以 AI 转型为由大规模重组。", meta: "Bloomberg（经 CNBC、The Decoder 转述）· 2026-11-27" },
              { lead: "03", title: "OpenAI 被曝开发「Athena」数据平台，让企业智能体少靠猜", detail: "据 The Information，Athena 类似语义层，为营收、客户数等业务指标提供统一定义；起因之一是有客户认为 ChatGPT Work 的数据分析智能体不够准确。项目仍处早期，没有时间表和定价。换语义层比换模型难，这是 OpenAI 争夺企业数据入口的一步，直接对上 Snowflake、Databricks。", meta: "The Information（经 The Decoder 转述）· 2026-11-27" },
              { lead: "04", title: "英伟达开源权重的自回归图像模型 Nemotron-Labs-Image-30B-A3B", detail: "它不走扩散路线，而是像 LLM 一样自回归生成；与 VisionCode 和配套 harness 组成 VisualCreation 系统后，还能输出 SVG 和交互式 HTML。据 GIGAZINE，该系统在多项基准上得分高于 GPT-Image-2 和 Nano Banana Pro。许可仅限非商业用途。", meta: "Hugging Face · GIGAZINE · 2026-11-27" },
              { lead: "05", title: "微信开源电商多模态模型家族 WeMM-Ecom", detail: "模型基于 Qwen3.5 训练，覆盖商品信息抽取、跨店同款识别、上架合规审核、直播画面理解等场景；官方称已服务微信电商数百个业务流程，日均调用量达十亿级，其中 35B-A3B 版本在电商榜单上得 74.4 分。这是把内部业务模型连同论文和代码一起开放出来。", meta: "IT之家 · GitHub · arXiv · 2026-11-27" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "OpenAI countersues Apple over trade secret theft and alleged coercion of shared suppliers", site: "The Decoder", date: "2026-11-27", href: "https://the-decoder.com/openai-countersues-apple-over-trade-secret-theft-and-alleged-coercion-of-shared-suppliers/" },
              { title: "OpenAI 转守为攻：反诉苹果窃密，喊话「不公平竞争」", site: "IT之家", href: "https://www.ithome.com/1/033/780.htm" },
              { title: "OpenAI countersues Apple and accuses it of stealing trade secrets", site: "Engadget", href: "https://www.engadget.com/2329747/openai-countersues-apple-and-accuses-it-of-stealing-trade-secrets/" },
              { title: "SAP weighs cutting at least 10,000 jobs in AI push: Bloomberg", site: "CNBC", date: "2026-11-27", href: "https://www.cnbc.com/2026/11/27/sap-job-cuts-ai-restructuring.html" },
              { title: "SAP plans to cut at least 10,000 jobs as it pivots to AI", site: "The Decoder", href: "https://the-decoder.com/sap-plans-to-cut-at-least-10000-jobs-as-it-pivots-to-ai/" },
              { title: "OpenAI is building \u201CAthena\u201D data platform to cut down on AI agent guesswork", site: "The Decoder", href: "https://the-decoder.com/openai-is-building-athena-data-platform-to-cut-down-on-ai-agent-guesswork/" },
              { title: "nvidia/Nemotron-Labs-Image-30B-A3B", site: "Hugging Face", href: "https://huggingface.co/nvidia/Nemotron-Labs-Image-30B-A3B" },
              { title: "NVIDIA unveils autoregressive image model Nemotron-Labs-Image-30B-A3B", site: "GIGAZINE", href: "https://gigazine.net/gsc_news/en/20261127-nemotron-labs-image-30b-a3b" },
              { title: "微信开源 WeMM-Ecom 多模态基础模型家族", site: "IT之家", href: "https://www.ithome.com/1/033/649.htm" },
              { title: "Tencent/WeMM-Ecom", site: "GitHub", href: "https://github.com/Tencent/WeMM-Ecom" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片管制执行、云安全、数字身份、频谱与聚变能源">
          <Rows
            rows={[
              { lead: "01", title: "被禁的英伟达 GB300 机柜现身上海数据中心", detail: "据彭博查阅的中国监管备案，上海硕耀以一台 GB300-NVL72 机柜作抵押，向一家上海银行贷款 9600 万元；另一家公司在同一地址的贷款文件中列出 GB200 服务器。机柜通过保修数据库里的序列号追溯到技嘉。硕耀与本月被美方列入贸易黑名单的新加坡 Megaspeed 关系密切。昨天报道的管制漏洞，这次有了实物证据。", meta: "Bloomberg（经 The Decoder、Engadget 转述）· 2026-11-27" },
              { lead: "02", title: "路透：美国空军旗舰云平台 Cloud One 遭黑客入侵", detail: "入侵约一个月前在系统升级时被发现，攻击者利用软件漏洞进入了平台的控制平面。Cloud One 整合了微软、亚马逊、甲骨文、Alphabet 的云资源，承载防空雷达数据汇聚、弹药管理等应用。空军已暂停应用迁移并冻结更新，网络司令部正在评估损失；攻击者身份、数据是否被窃取均未确认。", meta: "Reuters（经 The Decoder、IT之家 转述）· 2026-11-27" },
              { lead: "03", title: "十一部门公布《分布式数字身份互通互认应用规定》，2027 年 3 月 1 日施行", detail: "规定依托国家区块链网络建设「身份链」：个人身份由公安部门核验后签发，机构身份分别由编制、信用代码管理部门核验。应用服务机构不得把身份验证数据用于用户画像、精准营销；规定还鼓励将分布式数字身份用于智能体身份标识。这为跨平台、跨行业的身份互认定下了制度底座。", meta: "中国网信网 · 新华网 · 人民网 · 2026-11-27" },
              { lead: "04", title: "SpaceX 有意收购 Anterix 的 900 MHz 频谱，扩展卫星直连手机", detail: "据彭博，Anterix 考虑把剩余频谱整体卖给单一买家，其约 85% 的频谱尚未投入使用；SpaceX 已表达兴趣。SpaceX 此前已通过约 80 亿美元的交易获得 800 MHz 频谱。卫星直连普通手机离不开低频段频谱，这类资源正在被集中收购。", meta: "Bloomberg（经 IT之家 转述）· 2026-11-27" },
              { lead: "05", title: "我国 Z 箍缩聚变裂变混合堆供热示范堆发布工程初步规划", detail: "2026—2030 年依托计划在成都天府新区建成的 50MA 电磁驱动聚变大科学装置，完成聚变点火和核心工艺验证；2031—2035 年建设示范堆，设计聚变功率 200 MW、热功率超过 2000 MW，用于供热、材料辐照和医用同位素生产。这是我国原创的聚变-裂变混合路线首次给出工程时间表。", meta: "中国新闻网 · 央视财经（经钛媒体转述）· 2026-11-27" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Banned Nvidia Blackwell chips turn up in a Shanghai data center linked to Alice Huang, Bloomberg reports", site: "The Decoder", href: "https://the-decoder.com/banned-nvidia-blackwell-chips-turn-up-in-a-shanghai-data-center-linked-to-alice-huang-bloomberg-reports/" },
              { title: "Restricted NVIDIA chips were installed at a Chinese data center linked to Alice Huang", site: "Engadget", href: "https://www.engadget.com/2329748/restricted-nvidia-chips-were-installed-at-a-chinese-data-center-linked-to-alice-huang/" },
              { title: "Hackers breached the US Air Force's flagship Cloud One platform, report says", site: "The Decoder", href: "https://the-decoder.com/hackers-breached-the-us-air-forces-flagship-cloud-one-platform-report-says/" },
              { title: "美空军云系统遭黑客入侵，大量敏感数据或面临安全威胁", site: "IT之家", href: "https://www.ithome.com/1/033/785.htm" },
              { title: "关于印发《分布式数字身份互通互认应用规定》的通知", site: "中国网信网", date: "2026-11-27", href: "https://www.cac.gov.cn/2026-11/27/c_1797537998148556.htm" },
              { title: "十一部门公布《分布式数字身份互通互认应用规定》", site: "新华网", href: "http://www.news.cn/politics/20261127/b992b07e4dc64245833318144a2bd601/c.html" },
              { title: "SpaceX 拓展卫星直连手机业务，有意收购 Anterix 900 MHz 频谱", site: "IT之家", href: "https://www.ithome.com/1/033/776.htm" },
              { title: "中国有望建成全球首个核聚变能源工程供热示范堆先导堆型", site: "中国新闻网", href: "https://www.chinanews.com.cn/cj/2026/11-27/10739040.shtml" },
              { title: "中国自主聚变能源解决方案发布工程初步规划", site: "钛媒体", href: "https://www.tmtpost.com/nictation/8220934.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="欧洲选举、海湾冲突、俄乌、台湾地区选举与国内金融规则">
          <Rows
            rows={[
              { lead: "01", title: "西班牙周日提前大选：桑切斯称「无法想象会输」，人民党民调小幅领先", detail: "约 3900 万人有投票权，依法自周一起已不再发布民调。人民党领袖费霍奥承诺开启「新的政治时代」，桑切斯则指其计划与极右翼 Vox 联合执政。五个月后还有法国总统选举，欧洲两大经济体存在接连右转的可能。", meta: "BBC · Al Jazeera · 2026-11-27" },
              { lead: "02", title: "海湾局势升级：美军打瘫一艘突破封锁的商船，意大利称科威特袭击所用无人机为伊朗制造", detail: "美军中央司令部称，美军飞机周四用精确弹药击中帕劳籍商船 Pacific Archer 号船尾，使其失去动力，船员未受伤。科威特 27 日召见伊朗大使，抗议「持续袭击」；意大利外长塔亚尼称调查证实无人机为伊朗制造。伊朗否认参与，并表示愿意加入联合调查。", meta: "Al Jazeera / AP · 人民网 / 新华社 · Arab News / AFP · 2026-11-27" },
              { lead: "03", title: "乌克兰提议黑海停火，以保护粮食出口", detail: "乌外长瑟比哈在「乌克兰食品」大会上宣布这一提议，称已转交俄方、等待回应；俄方此前希望把石油运输也纳入停火范围。同日，泽连斯基接受 BBC 采访时称特朗普把普京称作朋友「很奇怪」。", meta: "Al Jazeera · BBC · 2026-11-27" },
              { lead: "04", title: "台湾地区今日举行地方选举，同步进行是否重启核电的公投", detail: "据半岛电视台，这是八年内第四次核电公投，距岛内最后一座运行中的反应堆停机已有 18 个月；电力供应与 AI 数据中心用电需求直接相关。《纽约时报》则关注台北市长选情。", meta: "Al Jazeera · NYT · 2026-11-27" },
              { lead: "05", title: "央行发布两部规章：大额存单个人起点降至 10 万元，取消贷款罚息利率上下限", detail: "《大额存单管理办法》将机构认购起点由 1000 万元降至 500 万元；《人民币存贷款利率管理规定》改为罚息利率由借贷双方协商确定，央行预计罚息利率总体将有所下行。两部规章均自 2027 年 3 月 21 日起施行，是利率市场化的又一步。", meta: "新华网 / 中国人民银行 · 新京报 · 2026-11-27" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Spanish PM and rivals rally supporters in final pitch for votes", site: "BBC", href: "https://www.bbc.co.uk/news/articles/c8wy5p4gdnwvo" },
              { title: "Spain's Pedro Sanchez bets on left-wing voting surge to defy election polls", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/27/spains-pedro-sanchez-bets-on-left-wing-voting-surge-to-defy-election-polls" },
              { title: "US military says it disabled merchant ship trying to breach Iran blockade", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/27/us-military-says-it-disabled-merchant-ship-trying-to-breach-iran-blockade" },
              { title: "Iran war live: Italy says drone in deadly Kuwait attack was made in Iran", site: "Al Jazeera", href: "https://www.aljazeera.com/news/liveblog/2026/11/28/iran-war-live-italy-says-drone-in-deadly-kuwait-attack-was-made-in-iran" },
              { title: "科威特召见伊朗大使 抗议伊朗「持续袭击」", site: "人民网 / 新华社", href: "https://world.people.com.cn/n1/2026/1128/c1002-40842020.html" },
              { title: "Kuwait summons Iran ambassador over 'continued Iranian attacks'", site: "Arab News", href: "https://www.arabnews.com/middle-east/kuwait-summons-iran-ambassador-over-continued-iranian-attacks-3014269" },
              { title: "Kyiv offers Black Sea ceasefire to protect grain exports", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/27/kyiv-offers-black-sea-ceasefire-as-putin-expands-russias-navy" },
              { title: "Zelensky criticises 'strange' Trump-Putin friendship in BBC interview", site: "BBC", href: "https://www.bbc.co.uk/news/articles/c820q9wgrpyyo" },
              { title: "Will Taiwan vote to revive nuclear power \u2013 and why does that matter for AI?", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/27/will-taiwan-vote-to-revive-nuclear-power-and-why-does-that-matter-for-ai" },
              { title: "Puma Shen, Critic of China, Could be the Next Mayor of Taipei", site: "NYT", href: "https://www.nytimes.com/2026/11/27/world/asia/puma-shen-taiwan-election-china.html" },
              { title: "中国人民银行公布《大额存单管理办法》", site: "新华网", href: "https://www.news.cn/20261127/d4eb953df71243a5baa452cdba8e2c5f/c.html" },
              { title: "事关贷款罚息利率、大额存单门槛等 人民银行发布新规定", site: "新京报", href: "https://www.bjnews.com.cn/detail/1795785800129563.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="宗教与法律、邪教审判、书业危机、历史记忆与教育">
          <Rows
            rows={[
              { lead: "01", title: "加拿大最高法院大体维持魁北克「21 号法案」", detail: "该法禁止公职人员在工作中佩戴头巾、十字架等宗教标志，2019 年通过时援引了宪法中的「但书条款」，穆斯林、锡克教和天主教教师等曾起诉。这是加拿大最受关注的裁决之一；据 NYT，法院也为日后的司法审查留了余地。总理卡尼表示政府将研究裁决影响。", meta: "BBC · NYT · 2026-11-27" },
              { lead: "02", title: "肯尼亚末日邪教头目麦肯齐再被判 123 项过失杀人罪", detail: "蒙巴萨法院认定他在 2021 年 1 月至 2023 年 9 月间指使成年信徒在 Shakahola 森林绝食至死，另有 29 人同时被定罪。他本月早些时候已因谋杀 191 人（几乎都是儿童）被判 200 年；律师称将上诉。", meta: "BBC · Al Jazeera · 2026-11-27" },
              { lead: "03", title: "法国独立书店以创纪录的速度关闭", detail: "据 NYT，成本上涨，书价又受价格管制，书店两头受压；书店一关，新作者就失去了重要的上架和推荐渠道。", meta: "NYT · 2026-11-27" },
              { lead: "04", title: "俄罗斯逐块拆除古拉格纪念牌", detail: "NYT 报道，俄乌战争期间，克里姆林宫为斯大林恢复名誉的进程加快，劳改营的历史记忆正被系统性抹去。", meta: "NYT · 2026-11-27" },
              { lead: "05", title: "韩国学校抢购金属探测器，防学生用 AI 设备作弊", detail: "韩国教育部新规要求校内考试前后对学生进行金属探测检查，有厂商称咨询量增加约 100 倍。2027 学年超过 80% 的大学录取名额走提前选拔，高中成绩分量很重。", meta: "央视新闻（经 IT之家 转述）· 2026-11-27" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Canada's top court largely upholds Quebec ban on religious symbols for public servants", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cq3dgpy9lem3o" },
              { title: "Quebec Can Keep Its Ban on Religious Symbols, Canada's Top Court Rules", site: "NYT", href: "https://www.nytimes.com/2026/11/27/world/canada/canada-supreme-court-quebec-religion-bill-21.html" },
              { title: "Paul Mackenzie: Kenyan doomsday cult leader convicted over further 123 deaths", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cmy49de4xx1zo" },
              { title: "Kenyan cult leader guilty of manslaughter over 123 starvation deaths", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/27/kenyan-cult-leader-guilty-of-manslaughter-more-than-123-starvation-deaths" },
              { title: "France's Bookstores, Beloved Curators of Literature, Are in a Deep Crisis", site: "NYT", href: "https://www.nytimes.com/2026/11/27/world/europe/france-bookstore-crisis-closures.html" },
              { title: "Plaque by Plaque, Russia Erases the Memory of the Gulag's Horrors", site: "NYT", href: "https://www.nytimes.com/2026/11/27/world/europe/russia-gulag-memory.html" },
              { title: "防考生利用 AI 作弊，韩国学校抢购金属探测器", site: "IT之家", href: "https://www.ithome.com/1/033/763.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="独立大作资料片、GTA 6 余波、收入榜与厂商成本压力">
          <Rows
            rows={[
              { lead: "01", title: "Silksong 免费资料片「Sea of Sorrow」12 月 11 日上线，Team Cherry 成立发行品牌", detail: "资料片将带玩家探索圣堡（Pharloom）被遗忘的海洋，在岛屿、要塞和海底洞穴间冒险，预告片暗示有钓鱼玩法。新发行品牌 Team Cherry Presents 首批公布三款独立游戏：Blokkan、Radio Rain、The Botanist and the Translator，均未公布发售日。", meta: "Gematsu · Team Cherry · IGN · 2026-11-27" },
              { lead: "02", title: "GTA 6 上线一周：《使命召唤》《堡垒之夜》日活分别下降 46%、25%", detail: "GamesIndustry.biz 汇总 Sensor Tower 数据称，GTA 6 明显抽走了服务型游戏的玩家，而 Steam 整体在线人数基本没受影响。分析师称 100 美元的终极版占了预购大头，高定价对其他发行商「诱人但危险」。另据 IGN，Take-Two 已下架一名青少年借 AI 编写的 GTA 6 PC 移植项目「Leonida」，作者称会继续做。", meta: "GamesIndustry.biz · IGN · 2026-11-27" },
              { lead: "03", title: "《现代战争 4》带动 Call of Duty HQ 登顶 Newzoo 10 月 PC 收入榜", detail: "Call of Duty HQ 上线一周内在主机榜也排到第二，EA Sports FC 27 连续第二个月居主机榜首。国产动作游戏《影之刃零》进入主机榜第 8、PC 榜第 18。", meta: "GamesIndustry.biz / Newzoo · 2026-11-27" },
              { lead: "04", title: "《牧场物语》开发商 Marvelous 开放自愿离职，计划减员 65 人", detail: "公司称主机和 PC 游戏的开发规模越来越大、周期越来越长，需要重组消费类业务部门；申请时间为 2026 年 12 月 14 日至 2027 年 1 月 8 日，离职者可获一次性特别补偿。", meta: "GamesIndustry.biz · Eurogamer · 2026-11-27" },
              { lead: "05", title: "《Yooka-Laylee 与不可能巢穴》终极版跳过 Xbox Series", detail: "Playtonic 称原因是「技术挑战和成本」，作为小团队希望玩家理解；终极版 12 月 15 日发售，支持 120fps 并改进光照。这又是一例小团队因多平台适配成本而放弃 Xbox 的情况。", meta: "Eurogamer · IGN · 2026-11-27" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Hollow Knight: Silksong free expansion 'Sea of Sorrow' launches December 11", site: "Gematsu", href: "https://www.gematsu.com/2026/11/hollow-knight-silksong-free-expansion-sea-of-sorrow-launches-december-11" },
              { title: "It's Cherry Time!", site: "Team Cherry", href: "https://www.teamcherry.com.au/blog/its-cherry-time" },
              { title: "Team Cherry is publishing three new games coming after Silksong", site: "Shacknews", href: "https://www.shacknews.com/article/151499/team-cherry-publishing-blokkan-radio-rain-botanist" },
              { title: "One week on, here's the impact GTA 6's launch had on the industry so far", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/one-week-on-heres-the-impact-gta-6s-launch-had-on-the-industry-so-far" },
              { title: "Despite Take-Two Takedown, Vibecoding Teen Behind Nuked GTA 6 PC Port Project 'Leonida' Vows to Continue", site: "IGN", href: "https://www.ign.com/articles/despite-take-two-takedown-vibecoding-teen-behind-nuked-gta-6-pc-port-project-leonida-vows-to-continue" },
              { title: "Modern Warfare 4 launch boosts Call of Duty HQ to top of Newzoo's PC revenue charts", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/modern-warfare-4-launch-boosts-call-of-duty-hq-to-top-of-newzoos-pc-charts" },
              { title: "Story of Seasons studio Marvelous offering voluntary resignations to reduce headcount by 65 roles", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/story-of-seasons-studio-marvelous-offering-voluntary-resignations-to-reduce-headcount-by-65-roles" },
              { title: "Yooka-Laylee studio explains upcoming Definitive Edition's absence on Xbox", site: "Eurogamer", href: "https://www.eurogamer.net/yooka-laylee-skipping-xbox-costs" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：流水线并行与气泡优化" id="learn" caption="GPipe → 1F1B → Interleaved 1F1B → Zero Bubble，附 DualPipe 简要对比。往期讲过推理调度、KV 管理、量化、ZeRO/FSDP、FlashAttention 和 MoE 通信，本期讲训练侧的流水线调度">
          <Callout lead="一句话" tone="info">
            流水线并行把模型按层切成 p 段放到 p 组卡上，micro-batch 依次流过。流水线灌满前和排空后，总有卡在等，这段空转就是「气泡」。从 GPipe 到 Zero Bubble，演进的主线是靠调度顺序，在气泡、激活显存和通信次数之间找更好的平衡。
          </Callout>

          <Section heading="① 在训练链路中的位置与核心瓶颈">
            {render3D(theme)}
            <Rows
              rows={[
                { lead: "气泡", title: "开头灌满、结尾排空的空转", detail: "第 d 段要等前面 d 段都算完才能开工，反向时又要倒着等。1F1B 的空转占比约为 (p−1)/(m+p−1)，p 越大、m 越小越亏。" },
                { lead: "显存", title: "激活要一直存到反向用完", detail: "每个已做完前向、还没做反向的 micro-batch 都占着一份激活。调度顺序决定同时存几份：GPipe 存 m 份，1F1B 最多约 p 份。" },
                { lead: "通信", title: "跨 stage 的点对点传输", detail: "前向传激活、反向传梯度，形状都是 [b, s, h]。单次通信量不大，但次数多、在关键路径上，Interleaved 调度会把次数再乘以 v。" },
              ]}
            />
          </Section>

          <Section heading="② 底层机制：张量如何在 stage 间流转">
            <Steps
              steps={[
                { title: "切分：L 层 → p 段（或 p×v 块）", detail: "按层均分，首段多了 embedding、末段多了输出层和 loss，往往需要手工微调切分点。Interleaved 要求层数能被 p·v 整除。" },
                { title: "前向：recv 激活 → 本段计算 → send 激活", detail: "stage d 从 d−1 收到形状为 [b, s, h] 的激活，算完本段，再发给 d+1。以 b=1、s=4096、h=8192、BF16 为例，一次约 64 MiB（示意）。" },
                { title: "反向：recv 梯度 → 本段反向 → send 梯度", detail: "末段算出 loss 后，梯度沿相反方向逐段回传。每段要用前向时保存的激活，算完才能释放。" },
                { title: "调度：决定每张卡上 F、B（及 W）的先后顺序", detail: "GPipe 先做完全部 F 再做 B；1F1B 预热 p−d−1 个 F 后交替进行；Interleaved 按「每 p 个 micro-batch 换一块层」轮转；Zero Bubble 把 B 拆成 B（输入梯度）和 W（权重梯度），W 用来填空。" },
                { title: "Flush + 梯度同步 + 优化器更新", detail: "m 个 micro-batch 全部跑完后，梯度累积完毕，再做 DP 梯度同步和一次参数更新。Zero Bubble 还会绕开更新前的全局同步：先更新，事后检查，必要时回滚。" },
              ]}
            />
          </Section>

          <Section heading="交互：四种调度的时间线对比" caption="切换调度方式、stage 数 p 和 micro-batch 数 m；图中为离散事件模拟结果，时长比例为示意">
            <Segmented
              value={sched}
              onChange={setSched}
              options={[
                { value: "gpipe", label: "GPipe" },
                { value: "1f1b", label: "1F1B" },
                { value: "inter", label: "Interleaved" },
                { value: "zb", label: "Zero Bubble" },
              ]}
            />
            <Segmented
              value={pStr}
              onChange={setPStr}
              options={P_OPTS.map((x) => ({ value: x, label: "p = " + x }))}
            />
            <Segmented
              value={mStr}
              onChange={setMStr}
              options={M_OPTS.map((x) => ({ value: x, label: "m = " + x }))}
            />
            {renderGantt(theme, sched, p, m, cur)}
            <Metrics
              metrics={[
                { value: pct(cur.bubble), label: "模拟气泡率", detail: "空转时间 ÷（p × 总时长），示意" },
                { value: cur.peakAct.toFixed(1) + " 份", label: "单卡激活峰值", detail: "以一份完整 stage 激活为单位，示意" },
                { value: String(cur.makespan / 2), label: "总时长（以一次前向为 1）", detail: "越短越好，不计通信时间" },
              ]}
            />
            <Text>{SCHED_NOTE[sched]}</Text>
            {renderCompare(theme, p, m, sims, sched)}
          </Section>

          <Section heading="③ 量化直觉" caption="以 p = 4、m = 8 为例（示意）；F : B = 1 : 2，Zero Bubble 中 B 与 W 各占反向的一半">
            <Table
              columns={["调度", "气泡（占总时长）", "气泡 ÷ 理想计算时间", "单卡激活峰值", "每个 micro-batch 的跨 stage 通信"]}
              rows={[
                ["GPipe", "(p−1)/(m+p−1) = 3/11 ≈ 27%", "(p−1)/m = 37.5%", "m = 8 份", "前向、反向各 p−1 次"],
                ["1F1B", "同上 ≈ 27%", "同上 37.5%", "≤ p = 4 份", "同上"],
                ["Interleaved（v = 2）", "(p−1)/(v·m+p−1) = 3/19 ≈ 16%", "(p−1)/(v·m) ≈ 18.8%", "略高于 1F1B", "约 v 倍，即 2(p−1) 次"],
                ["Zero Bubble（ZB-H1）", "(p−1)(F+B−2W) 时长 ≈ 1F1B 的 1/3", "≈ 12.5%", "≈ 1F1B", "同 1F1B"],
                ["Zero Bubble（ZB-H2 / 自动调度）", "接近 0", "接近 0", "约为 1F1B 的 2 倍", "同 1F1B"],
              ]}
            />
            <Text>
              结论：要压气泡，要么增大 m（受全局 batch 和收敛性限制），要么让每块更薄（Interleaved，多付通信），要么拆出不在依赖链上的 W 来填空（Zero Bubble，多付实现复杂度，激进版本还多付显存）。
            </Text>
          </Section>

          <Section heading="④ 真实工程代价与适用边界">
            <Rows
              rows={[
                { lead: "显存", title: "激活峰值决定 m 和序列长度的上限", detail: "GPipe 的激活随 m 线性增长，通常要配合重计算；1F1B 把峰值压到约 p 份；ZB-H2 这类更激进的调度用约 2 倍激活换接近零的气泡，显存紧张时只能退回 ZB-H1。" },
                { lead: "通信", title: "Interleaved 让 P2P 次数翻 v 倍", detail: "每块层更薄，计算时间缩短，通信却不少，跨节点带宽不足时收益会被吃掉。Megatron-LM 论文称其吞吐提升 10% 以上，显存与现有方案相当。" },
                { lead: "复杂度", title: "Zero Bubble 要改反向和优化器", detail: "需要把 autograd 的反向拆成输入梯度、权重梯度两步分别调度，还要用「先更新、后验证、必要时回滚」绕开优化器步前的全局同步，调试难度明显上升。" },
                { lead: "组合", title: "与 TP / DP / CP 如何搭配", detail: "常见做法：TP 放在节点内（NVLink），PP 跨节点（P2P 量小），DP 在最外层；长上下文再加 CP 切序列。PP 的 m = 全局 batch ÷（DP 规模 × micro-batch 大小），DP 越大，留给 PP 摊薄气泡的 m 越少。" },
                { lead: "DualPipe", title: "双向流水线：为 MoE 通信重叠而生", detail: "DeepSeek-V3 的 DualPipe 从两端同时注入 micro-batch，让前向块与反向块成对重叠，用计算掩盖 All-to-All。据其仓库对比，它的气泡比 1F1B、ZB1P 更小，但每卡需保存 2 份参数、激活为 PP+1 份；DualPipeV 把所需设备数减半。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM（提出 Interleaved 调度）", site: "arXiv 2104.04473", date: "2021", href: "https://arxiv.org/abs/2104.04473" },
                { title: "Zero Bubble Pipeline Parallelism（B/W 拆分与优化器同步旁路）", site: "arXiv 2401.10241", date: "2024", href: "https://arxiv.org/abs/2401.10241" },
                { title: "GPipe: Efficient Training of Giant Neural Networks using Pipeline Parallelism", site: "arXiv 1811.06965", date: "2018", href: "https://arxiv.org/abs/1811.06965" },
                { title: "deepseek-ai/DualPipe：双向流水线并行（含气泡与显存对比表）", site: "GitHub", href: "https://github.com/deepseek-ai/DualPipe" },
                { title: "NVIDIA/Megatron-LM", site: "GitHub", href: "https://github.com/NVIDIA/Megatron-LM" },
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
              { value: "pp", label: "流水线机制" },
              { value: "sys", label: "并行组合与通信" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
