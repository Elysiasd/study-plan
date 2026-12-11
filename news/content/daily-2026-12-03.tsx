import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "sync" | "async";
type IntStr = "10" | "30" | "60";
type MtbfStr = "1" | "3" | "8";
type GlossCat = "all" | "ckpt" | "cluster" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学的示意参数（全部为示意数字，非实测）----
const STEP_S = 10; // 每个训练步 10 s（示意）
const CKPT_EVERY = 6; // 每 6 步存一次（示意）
const SYNC_SAVE_S = 60; // 同步保存：整段写盘阻塞 60 s（示意）
const SNAP_S = 5; // 异步保存：GPU→pinned CPU 快照 5 s（示意）
const PERSIST_S = 60; // 异步保存：后台写盘 60 s（示意）
const WINDOW_S = 180; // 时间线窗口（示意）
const SYNC_C = 120; // 量化直觉：同步保存每次阻塞 120 s（示意）
const ASYNC_C = 8; // 量化直觉：异步保存每次阻塞 8 s（示意）
const RESTART_S = 600; // 故障后重启 + 加载 ckpt 10 min（示意）

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function renderPipeline(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { x: 16, label: "数据加载", sub: "dataloader 状态" },
    { x: 150, label: "前向 / 反向", sub: "数千张 GPU 同步" },
    { x: 284, label: "优化器 step", sub: "权重 + Adam 状态" },
    { x: 418, label: "Checkpoint", sub: "每 N 步存一次" },
    { x: 552, label: "持久存储", sub: "并行 FS / 对象存储" },
  ];
  return (
    <svg width="100%" viewBox="0 0 700 250" role="img" aria-label="训练链路中 checkpoint 的位置，以及故障后的恢复回路">
      {txt(theme, 16, 24, "训练主循环：Checkpoint 是挂在优化器 step 之后的「存档点」", 14, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const hot = i === 3;
        return (
          <g key={b.label}>
            <rect x={b.x} y="44" width="120" height="58" rx="8" fill={hot ? c[1] : theme.fill.secondary} fillOpacity={hot ? 0.28 : 0.7} stroke={hot ? c[1] : theme.text.tertiary} strokeWidth={hot ? 2.5 : 1} />
            {txt(theme, b.x + 60, 69, b.label, 14, "middle", theme.text.primary)}
            {txt(theme, b.x + 60, 89, b.sub, 10.5, "middle")}
            {i < boxes.length - 1 ? <line x1={b.x + 120} y1="73" x2={b.x + 134} y2="73" stroke={theme.text.tertiary} strokeWidth={2} /> : null}
          </g>
        );
      })}
      <path d="M 350 104 L 350 120 L 76 120 L 76 104" fill="none" stroke={theme.text.tertiary} strokeDasharray="3 3" />
      {txt(theme, 213, 136, "下一步继续（循环）", 10.5, "middle", theme.text.tertiary)}
      <rect x="16" y="152" width="300" height="44" rx="6" fill={c[3]} fillOpacity={0.14} stroke={c[3]} />
      {txt(theme, 28, 170, "⚡ 故障：GPU 掉卡 / NCCL 挂起 / 主机宕机", 12, "start", theme.text.primary)}
      {txt(theme, 28, 187, "同步训练里一张卡坏 → 整个作业停", 12, "start", theme.text.primary)}
      <line x1="316" y1="174" x2="340" y2="174" stroke={c[3]} strokeWidth={2} />
      <rect x="340" y="152" width="344" height="44" rx="6" fill={c[2]} fillOpacity={0.14} stroke={c[2]} />
      {txt(theme, 352, 170, "弹性重启（torchrun）→ 读最近 ckpt → 重算丢失步", 12, "start", theme.text.primary)}
      {txt(theme, 352, 187, "损失 = 重启/加载时间 + 上次存档以来的进度", 12, "start", theme.text.primary)}
      {txt(theme, 16, 222, "核心矛盾：存得勤 → 存档开销大；存得少 → 每次故障丢得多", 12, "start", c[3])}
      {txt(theme, 16, 242, "Llama 3 405B 预训练（16K GPU）54 天内 419 次意外中断 ≈ 平均 3 小时一次", 11.5, "start", theme.text.tertiary)}
    </svg>
  );
}

type Blk = { s: number; l: number; kind: "step" | "block" | "snap" | "persist" };

function simulate(mode: Mode) {
  const gpu: Blk[] = [];
  const bg: Blk[] = [];
  let t = 0;
  let steps = 0;
  let persistEnd = 0;
  while (t < WINDOW_S) {
    gpu.push({ s: t, l: STEP_S, kind: "step" });
    t += STEP_S;
    if (t <= WINDOW_S) steps += 1;
    if (steps > 0 && steps % CKPT_EVERY === 0 && t < WINDOW_S) {
      if (mode === "sync") {
        gpu.push({ s: t, l: SYNC_SAVE_S, kind: "block" });
        bg.push({ s: t, l: SYNC_SAVE_S, kind: "persist" });
        t += SYNC_SAVE_S;
      } else {
        const start = Math.max(t, persistEnd); // 一次只允许一个在途 checkpoint
        if (start > t) {
          gpu.push({ s: t, l: start - t, kind: "block" });
        }
        gpu.push({ s: start, l: SNAP_S, kind: "snap" });
        bg.push({ s: start + SNAP_S, l: PERSIST_S, kind: "persist" });
        persistEnd = start + SNAP_S + PERSIST_S;
        t = start + SNAP_S;
      }
    }
  }
  const blocked = gpu.filter((b) => b.kind !== "step").reduce((a, b) => a + Math.min(b.l, Math.max(0, WINDOW_S - b.s)), 0);
  return { gpu, bg, steps, blocked };
}

function renderTimeline(theme: Theme, mode: Mode) {
  const c = theme.dataviz.categorical;
  const left = 112;
  const w = 570;
  const sx = (v: number) => left + (Math.min(v, WINDOW_S) / WINDOW_S) * w;
  const sw = (s: number, l: number) => Math.max(0, sx(s + l) - sx(s) - 1.2);
  const r = simulate(mode);
  const colorOf = (k: Blk["kind"]) => (k === "step" ? c[2] : k === "block" ? c[3] : k === "snap" ? c[1] : c[0]);
  return (
    <svg width="100%" viewBox="0 0 720 262" role="img" aria-label={mode === "sync" ? "同步保存时训练步被整段写盘阻塞的时间线" : "异步保存时只有短暂快照阻塞、写盘在后台进行的时间线"}>
      {txt(theme, 16, 24, (mode === "sync" ? "同步保存：GPU 停下来等写盘" : "异步保存：GPU 只等一次快照，写盘交给后台") + " · 180 s 窗口（示意）", 14, "start", theme.text.primary)}
      {txt(theme, left - 8, 70, "GPU 训练", 12, "end", theme.text.primary)}
      {txt(theme, left - 8, 124, "后台写盘", 12, "end", theme.text.primary)}
      <rect x={left} y="52" width={w} height="28" fill={theme.fill.secondary} fillOpacity={0.45} rx="3" />
      <rect x={left} y="106" width={w} height="28" fill={theme.fill.secondary} fillOpacity={0.45} rx="3" />
      {r.gpu.filter((b) => b.s < WINDOW_S).map((b, i) => (
        <g key={"g" + i}>
          <rect x={sx(b.s)} y="54" width={sw(b.s, b.l)} height="24" rx="2" fill={colorOf(b.kind)} fillOpacity={0.9} />
          {b.kind === "block" && sw(b.s, b.l) > 60 ? txt(theme, sx(b.s) + sw(b.s, b.l) / 2, 70, "阻塞写盘 " + b.l + " s", 10.5, "middle", "#ffffff") : null}
        </g>
      ))}
      {r.bg.filter((b) => b.s < WINDOW_S).map((b, i) => (
        <g key={"b" + i}>
          <rect x={sx(b.s)} y="108" width={sw(b.s, b.l)} height="24" rx="2" fill={c[0]} fillOpacity={mode === "sync" ? 0.45 : 0.85} />
          {sw(b.s, b.l) > 80 ? txt(theme, sx(b.s) + sw(b.s, b.l) / 2, 124, mode === "sync" ? "写盘（训练在等）" : "CPU 线程写盘（与训练重叠）", 10.5, "middle", "#ffffff") : null}
        </g>
      ))}
      {[0, 60, 120, 180].map((v) => (
        <g key={"t" + v}>
          <line x1={sx(v)} y1="140" x2={sx(v)} y2="146" stroke={theme.text.tertiary} />
          {txt(theme, sx(v), 158, v + " s", 10, "middle", theme.text.tertiary)}
        </g>
      ))}
      <rect x={left} y="172" width="12" height="10" fill={c[2]} />
      {txt(theme, left + 18, 181, "训练步（每步 10 s）", 11)}
      <rect x={left + 160} y="172" width="12" height="10" fill={c[1]} />
      {txt(theme, left + 178, 181, "GPU→pinned 内存快照 5 s", 11)}
      <rect x={left + 360} y="172" width="12" height="10" fill={c[3]} />
      {txt(theme, left + 378, 181, "训练被阻塞", 11)}
      {txt(theme, 16, 214, "180 s 内完成 " + r.steps + " 步；GPU 因存档停顿 " + r.blocked + " s（" + Math.round((r.blocked / WINDOW_S) * 100) + "%）", 13, "start", theme.text.primary)}
      {txt(theme, 16, 238, mode === "sync" ? "每 6 步存一次，每次整段写盘 60 s：GPU 三分之一时间在等存储" : "关键：只要快照完成，权重就能继续被优化器改写——后台写的是那一刻的「冻结副本」", 11.5, "start", theme.text.tertiary)}
    </svg>
  );
}

function renderDataflow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const box = (x: number, y: number, w: number, h: number, color: string, t1: string, t2: string, t3?: string) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.5} />
      {txt(theme, x + w / 2, y + 22, t1, 13.5, "middle", theme.text.primary)}
      {txt(theme, x + w / 2, y + 41, t2, 10.5, "middle")}
      {t3 ? txt(theme, x + w / 2, y + 57, t3, 10.5, "middle") : null}
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, dash?: boolean) => (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeDasharray={dash ? "5 4" : undefined} />
      <circle cx={x2} cy={y2} r="3.5" fill={color} />
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label="异步 checkpoint 的数据流：GPU 显存到主机 pinned 内存，再到本地盘、对等节点内存与远端存储">
      {txt(theme, 16, 24, "数据流：显存 → 主机内存 → 存储（每个 rank 只搬自己那一片）", 14, "start", theme.text.primary)}
      {box(16, 44, 170, 70, c[2], "GPU 显存（HBM）", "本 rank 的权重分片", "+ 优化器状态分片")}
      {box(270, 44, 180, 70, c[1], "主机 pinned 内存", "staging 缓冲（页锁定）", "可复用，避免每次重新分配")}
      {box(534, 44, 170, 70, c[0], "本地 NVMe", "最快的落盘层", "（可选，分层存储）")}
      {box(270, 170, 180, 70, c[4 % c.length], "对等节点内存", "相邻机器各存一份副本", "Gemini：从内存副本直接恢复")}
      {box(534, 170, 170, 70, c[0], "远端持久存储", "并行文件系统 / 对象存储", "每 rank 一组文件 + .metadata")}
      {arrow(186, 79, 268, 79, c[1])}
      {txt(theme, 227, 72, "① D2H", 10.5, "middle", c[1])}
      {txt(theme, 227, 100, "阻塞点", 10.5, "middle", c[3])}
      {arrow(450, 79, 532, 79, c[0])}
      {txt(theme, 491, 72, "② 后台线程", 10.5, "middle", c[0])}
      {arrow(360, 114, 360, 168, c[4 % c.length], true)}
      {txt(theme, 366, 146, "③ 网络复制（内存冗余）", 10.5, "start")}
      {arrow(619, 114, 619, 168, c[0])}
      {txt(theme, 625, 146, "④ 异步上传", 10.5, "start")}
      <rect x="16" y="262" width="688" height="54" rx="6" fill={theme.fill.secondary} fillOpacity={0.5} />
      {txt(theme, 28, 282, "恢复顺序（快 → 慢）：对等内存副本 → 本地 NVMe → 远端存储兜底", 12, "start", theme.text.primary)}
      {txt(theme, 28, 302, "只有 ① 在训练关键路径上；②③④ 都与后续训练步重叠——代价是主机内存与网络/存储带宽", 12, "start", theme.text.tertiary)}
    </svg>
  );
}

function goodput(intervalMin: number, mtbfH: number, c: number) {
  const T = intervalMin * 60;
  const M = mtbfH * 3600;
  const saveLoss = c / T; // 存档开销占比
  const failLoss = (T / 2 + RESTART_S) / M; // 每次故障平均丢一半间隔 + 重启
  const g = Math.max(0, 1 - saveLoss - failLoss);
  return { g, saveLoss, failLoss, opt: Math.sqrt(2 * c * M) / 60 };
}

function renderQuant(theme: Theme, intervalMin: number, mtbfH: number) {
  const c = theme.dataviz.categorical;
  const s = goodput(intervalMin, mtbfH, SYNC_C);
  const a = goodput(intervalMin, mtbfH, ASYNC_C);
  const w = 470;
  const row = (y: number, label: string, r: { g: number; saveLoss: number; failLoss: number }) => {
    const gW = r.g * w;
    const sW = Math.min(r.saveLoss, 1) * w;
    const fW = Math.max(0, Math.min(r.failLoss, 1 - r.saveLoss)) * w;
    return (
      <g>
        {txt(theme, 16, y + 17, label, 13, "start", theme.text.primary)}
        <rect x="120" y={y} width={gW} height="24" fill={c[2]} fillOpacity={0.9} rx="2" />
        <rect x={120 + gW} y={y} width={sW} height="24" fill={c[1]} fillOpacity={0.85} />
        <rect x={120 + gW + sW} y={y} width={fW} height="24" fill={c[3]} fillOpacity={0.75} />
        {txt(theme, 126 + w, y + 17, Math.round(r.g * 1000) / 10 + "%", 13, "start", theme.text.primary)}
      </g>
    );
  };
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="同步与异步保存在给定存档间隔和故障间隔下的有效训练时间对比">
      {txt(theme, 16, 24, "有效训练时间（示意）：每 " + intervalMin + " 分钟存一次 · 平均 " + mtbfH + " 小时故障一次", 14, "start", theme.text.primary)}
      {row(46, "同步保存", s)}
      {row(84, "异步保存", a)}
      <rect x="120" y="126" width="12" height="10" fill={c[2]} />
      {txt(theme, 138, 135, "有用训练", 11)}
      <rect x="230" y="126" width="12" height="10" fill={c[1]} />
      {txt(theme, 248, 135, "存档阻塞", 11)}
      <rect x="340" y="126" width="12" height="10" fill={c[3]} />
      {txt(theme, 358, 135, "故障丢失 + 重启", 11)}
      {txt(theme, 16, 166, "损失 ≈ C/T + (T/2 + R)/MTBF；C=单次阻塞（同步 120 s / 异步 8 s），R=重启加载 10 min，均为示意", 11, "start", theme.text.tertiary)}
      {txt(theme, 16, 188, "Young/Daly 近似最优间隔 √(2·C·MTBF)：同步 ≈ " + Math.round(s.opt) + " 分钟，异步 ≈ " + Math.round(a.opt) + " 分钟——异步让「存得更勤」变便宜", 11, "start", c[1])}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "ckpt", term: "Checkpoint（检查点）", meaning: "训练过程的「存档」：模型权重、优化器状态、数据读取位置、随机数种子等。", why: "故障后从最近存档继续，而不是从头训练。" },
  { cat: "ckpt", term: "同步保存", meaning: "训练停下来，等存档完整写进存储后再继续。", why: "实现简单、一致性好，但模型越大，每次停顿越长。" },
  { cat: "ckpt", term: "异步保存（async_save）", meaning: "先把状态快速拷到 CPU 内存，训练立刻继续，后台线程慢慢写盘。", why: "把阻塞时间从「写盘时间」压缩到「拷贝时间」；PyTorch DCP 提供 async_save。" },
  { cat: "ckpt", term: "Pinned（页锁定）内存", meaning: "操作系统保证不会换出到磁盘的主机内存，GPU 可以直接高速 DMA 拷贝。", why: "让 GPU→CPU 快照更快，但这类内存相对稀缺，占多了会挤压主机。" },
  { cat: "ckpt", term: "Staging / Persist 两阶段", meaning: "Staging：把数据搬到 CPU 缓冲；Persist：从缓冲写到持久存储。", why: "只有 staging 在训练关键路径上；新版 DCP 甚至把 staging 也放到后台线程。" },
  { cat: "ckpt", term: "分布式 / 分片 Checkpoint（DCP）", meaning: "每个 GPU 进程只保存自己持有的那一片，外加一份全局元数据文件。", why: "并行写、不需要汇总到一台机器；加载时还能按新的 GPU 数重新切分。" },
  { cat: "ckpt", term: "内存内 / 对等冗余 Checkpoint", meaning: "把存档副本放在其他机器的内存里，而不是只写远端存储。", why: "恢复时直接从内存副本拉回，Gemini 报告有效训练率从 85% 提到 97%。" },
  { cat: "ckpt", term: "原子提交（元数据最后写）", meaning: "所有分片写完后才写入「完成标记 / 元数据」，否则这份存档不算数。", why: "防止故障时留下半份存档、恢复时读到不一致的权重。" },
  { cat: "cluster", term: "MTBF（平均故障间隔）", meaning: "系统平均多久出一次故障。", why: "GPU 越多，整体 MTBF 越短；它决定了 checkpoint 该多勤。" },
  { cat: "cluster", term: "有效训练时间 / Goodput", meaning: "真正推进训练的时间占总耗时的比例。", why: "衡量容错工程的核心指标，Llama 3 报告 >90%。" },
  { cat: "cluster", term: "torchrun / torchelastic", meaning: "PyTorch 的分布式启动器，进程挂了会自动重启整组进程，节点数可在范围内伸缩。", why: "负责「重启」；训练脚本需在启动时自行加载最近 checkpoint。" },
  { cat: "cluster", term: "Rendezvous（会合）", meaning: "重启后所有存活节点互相发现、重新分配编号的过程。", why: "弹性训练能在少几台机器的情况下继续跑的前提。" },
  { cat: "cluster", term: "独立进程组（Process Group）", meaning: "给 checkpoint 单独建一套通信组（如 gloo），与训练用的 NCCL 分开。", why: "避免后台存档的集合通信与训练通信抢占、互相等待导致挂死。" },
  { cat: "cluster", term: "Young/Daly 公式", meaning: "经典经验式：最优存档间隔 ≈ √(2 × 单次存档开销 × MTBF)。", why: "存档开销越小，最优间隔越短，故障时丢的进度越少。" },
  { cat: "cluster", term: "静默数据损坏（SDC）", meaning: "硬件算错了却不报错，结果悄悄被污染。", why: "Gemini 论文称其规模下每一两周就会遇到，存档可能需要校验后才可信。" },
  { cat: "news", term: "后量子密码（PQC）/ CNSA 2.0", meaning: "能抵御未来量子计算机破解的新一代加密算法；CNSA 2.0 是美国国家安全系统的算法标准套件。", why: "NSA 称 AI 公司披露的新发现构成「重大威胁」，要求立即加速迁移。" },
  { cat: "news", term: "AI Factories / 零运维访问", meaning: "云厂商把整套 AI 基础设施搬进客户自己的机房代管；硬件层保证运维人员也看不到客户数据。", why: "Claude 与 OpenAI 模型首次能在客户本地机房推理，面向强监管行业。" },
  { cat: "news", term: "MCP（模型上下文协议）", meaning: "让 AI 助手以统一方式连接外部工具与数据的开放协议。", why: "Salesforce 用自家 MCP 服务器把 CRM 接入 ChatGPT。" },
  { cat: "news", term: "FRAND", meaning: "公平、合理、无歧视：标准必要专利的许可费原则。", why: "英国最高法院推翻苹果须付 Optis 5.02 亿美元的判决，发回重算费率。" },
  { cat: "news", term: "信用利差", meaning: "某债券收益率比无风险基准高出的部分，越大说明市场越担心违约。", why: "数据中心项目债利差三个月扩大约 118 个基点，远高于云巨头。" },
  { cat: "news", term: "C2PA / IPTC 元数据", meaning: "写在图片、视频里的「出生证明」，记录是否由 AI 生成或编辑。", why: "Meta 据此识别未标注的逼真 AI 内容并移出推荐。" },
  { cat: "news", term: "超节点（SuperPod）", meaning: "用高速互联把成千上万颗加速卡连成一台「逻辑大机器」。", why: "华为云对外出租的昇腾 950 超节点单套最多 8192 颗。" },
  { cat: "news", term: "选区重划（Delimitation）", meaning: "按人口重新划分议会选区并调整议席数。", why: "印度宪法修正案拟把人民院扩至 850 席并落实 33% 女性保留席位。" },
  { cat: "news", term: "DMCA 下架 / Fork 网络", meaning: "美国版权法下的侵权删除通知；GitHub 上一个仓库连同所有复制分支称为 fork 网络。", why: "Take-Two 11 份通知按整个 fork 网络执行，波及约 7,857 个仓库。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("sync");
  const [intStr, setIntStr] = useState<IntStr>("30");
  const [mtbfStr, setMtbfStr] = useState<MtbfStr>("3");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const intervalMin = Number(intStr);
  const mtbfH = Number(mtbfStr);
  const gs = goodput(intervalMin, mtbfH, SYNC_C);
  const ga = goodput(intervalMin, mtbfH, ASYNC_C);

  return (
    <Page
      title="每日资讯 · 2026-12-03"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 2 日上午至 12 月 3 日上午约 24 小时内五个领域的要闻，并用可交互的时间线、数据流图和量化示意讲解异步 Checkpoint 与弹性恢复。"
    >
      <Callout lead="今日主线" tone="info">
        NSA 称 AI 公司的新发现对部分加密体系构成「重大威胁」，要求加速迁移后量子密码；AWS 把 Claude 与 OpenAI 模型搬进客户自有机房；议员称黄仁勋承认部分英伟达芯片流入中国。北约外长会上鲁比奥警告俄乌战火外溢，阿联酋退出苏丹「四方机制」。每日一学讲异步 Checkpoint 与弹性恢复。
      </Callout>

      <Metrics
        metrics={[
          { value: "11 小时+", label: "黄仁勋闭门问询时长", detail: "CNBC：议员称其宣誓下承认部分芯片被转运至中国" },
          { value: "≈ 7,857", label: "Take-Two 一波下架的 GitHub 仓库", detail: "11 份 DMCA 通知按整个 fork 网络执行（Rockstar Report 统计）" },
          { value: Math.round(gs.g * 100) + "% → " + Math.round(ga.g * 100) + "%", label: "同步 → 异步保存的有效训练时间", detail: "随下方「量化直觉」的选择实时变化（示意）" },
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
            { label: "AI 每日一学：异步 Checkpoint 与弹性恢复", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "NSA：AI 公司新发现威胁部分加密体系；AWS 本地机房跑 Claude / OpenAI；OpenAI 与 SpaceX 和解、模型留在 Grok Build；Gemini 4 Live；dots 推向 Plus 并接入 Salesforce", "AI 能力开始直接冲击安全基础设施，模型分发争夺转向「私有部署 + 智能体」"],
              ["科技", "英伟达芯片转运听证后续；华为云对外出租昇腾 950 超节点；苹果在英国最高法院胜诉 Optis；AI 债务抛售分化；Instagram 封杀未标注 AI 内容推荐", "出口管制、算力外溢、AI 融资风险与平台治理同步升温"],
              ["政治", "北约外长会：鲁比奥警告战火外溢；阿联酋退出苏丹四方机制；美参院一致通过《爱泼斯坦文件透明法 II》；印度选区重划修宪案进入上院表决；李强「1+10」对话会", "欧洲安全、苏丹和谈、美国司法透明与印度政治版图同日出现关键节点"],
              ["人文", "乌干达歌王 Jose Chameleone 辞世；Spotify Wrapped 2026：Bad Bunny 第五次登顶；NBR 年度最佳《挽救计划》；陶哲轩国会作证；奥兰治县机场拟去掉约翰·韦恩之名", "流行文化年终榜单出炉，AI 对学术的冲击进入国会，历史人物评价再起争议"],
              ["游戏", "Xbox 大幅降低开发与发行门槛并打击成就刷分；《腐烂国度3》获新发行商、3 月抢先体验；Twitch CEO 卸任；Take-Two 大规模下架 GTA6 PC 移植项目", "平台争夺开发者、被裁工作室自救、版权方强硬维权"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="安全、私有部署与智能体分发">
          <Rows
            rows={[
              { lead: "01", title: "NSA：前沿 AI 公司披露的新发现对部分在用加密体系构成「重大威胁」，要求国家安全系统立即加速迁移后量子密码", detail: "NSA 未点名具体算法与公司；与 CISA、白宫国家网络总监办公室的联合声明则称目前「并非迫在眉睫的大范围威胁」。路透称两份表态难以调和，也无法确认是否与 Anthropic 周一公布的密码学研究有关。NSA 把 AI 带来的密码风险与量子计算威胁相提并论。", meta: "NSA · CISA · 路透 · 2026-12-02（美东）" },
              { lead: "02", title: "AWS 把 Claude 与 OpenAI 模型搬进客户自有机房，并推出 Claude Managed Agents for Bedrock 预览", detail: "AWS AI Factories 由 AWS 在客户数据中心代建代管，推理（含提示与输出）留在客户安全边界内，Nitro v7 提供「零运维访问」。Akbank、Petrobras 等已表示要本地部署 Claude。Claude 首次可在客户机房内推理，瞄准金融、政府等强监管客户。", meta: "AWS · Amazon · 2026-12-02" },
              { lead: "03", title: "OpenAI 与 SpaceX 达成新协议：OpenAI 模型继续留在 Grok Build（原 Cursor），并扩大 Astra 模型开放", detail: "OpenAI 8 月曾以「无法确信 SpaceX 遵守服务条款」为由通知终止向 Cursor 供模型，11 月临时延期。新协议对模型及输出的使用加了更强保护。最大的 AI 编程工具之一避免了断供。", meta: "OpenAI 官网更新 · 路透 · 2026-12-02" },
              { lead: "04", title: "谷歌发布 Gemini 4 Live 与 Gemini 4 Live Translate：首个音频响应延迟降至上一代的三分之一以下", detail: "Live Translate 覆盖 70+ 种语言、起始翻译时间近乎减半，并提供 2000+ 预设音色；已在 AI Studio、Live API 推出，翻译版进入 Google 翻译与 Meet。实时语音正成为智能眼镜等新终端的入口。", meta: "Google Blog · 2026-12-02" },
              { lead: "05", title: "OpenAI 把主动式助手 dots 推向全球 Plus 用户；Salesforce 与 OpenAI 发布 ChatGPTforce", detail: "dots 同时扩展到欧洲经济区、英国和瑞士。Salesforce 通过自家 MCP 服务器把 CRM 接进 ChatGPT，让 dots 带着客户数据 7×24 小时跟进销售流程。智能体正从聊天框走向企业工作流。", meta: "OpenAI · Salesforce · 2026-12-02" },
            ]}
          />
          <LinkCards
            links={[
              { title: "NSA Advises Immediate Transition to Post-Quantum Cryptography", site: "NSA", href: "https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/" },
              { title: "Joint Statement on Recent Advances in Cryptographic and Cybersecurity Capabilities", site: "CISA", href: "https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities" },
              { title: "NSA says recent discoveries by AI firms pose 'significant threat' to encryption", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/us-says-ai-advances-do-not-pose-immediate-and-widespread-threat-to-encryption-5062122" },
              { title: "AWS AI Factories now bring Anthropic and OpenAI models to customers' own data centers", site: "AWS", href: "https://aws.amazon.com/about-aws/whats-new/2026/12/ai-factories-frontiermodels-on-premises/" },
              { title: "AWS and Anthropic bring Claude on-premises via AI Factories", site: "About Amazon", href: "https://www.aboutamazon.com/news/aws/aws-anthropic-claude-on-premises-managed-agents" },
              { title: "Our decision on Cursor following its acquisition by SpaceX（12-02 更新）", site: "OpenAI", href: "https://openai.com/index/our-decision-on-cursor-following-its-acquisition-by-spacex/" },
              { title: "Introducing Gemini 4 Live and Gemini 4 Live Translate", site: "Google Blog", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-live-gemini-4-live-translate/" },
              { title: "Bringing dots to more people in ChatGPT", site: "OpenAI", href: "https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/" },
              { title: "Salesforce and OpenAI Introduce ChatGPTforce", site: "Salesforce", href: "https://www.salesforce.com/news/press-releases/2026/12/02/chatgptforce-announcement/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片管制、算力出海、专利与平台治理">
          <Rows
            rows={[
              { lead: "01", title: "英伟达听证后续：议员称黄仁勋宣誓下承认部分芯片被转运至中国；司法部长称英伟达不是刑事调查对象", detail: "黄仁勋闭门问询逾 11 小时，并把出口合规责任指向总法律顾问 Tim Teter，后者 12 月 2 日接受问询；黄仁勋周四将在参院银行委员会公开作证。（昨日已报道问询本身，今日为其结论与后续。）", meta: "CNBC · 2026-12-02" },
              { lead: "02", title: "华为云开始向海外出租旗舰「灵衢」昇腾 950 智算集群，单个超节点最多 8192 颗加速器", detail: "轮值董事长徐直军称华为在国内份额已超英伟达，但国内需求仍满足不了，因此只向少数「需求非常强烈」的国家小批量提供推理算力。国产 AI 算力开始以云服务形式走向海外。", meta: "The Register · 2026-12-02 09:45 北京" },
              { lead: "03", title: "苹果在英国最高法院胜诉：须向 Optis 支付 5.02 亿美元专利许可费的判决被推翻", detail: "最高法院认定上诉法院错误参照了 Optis 与谷歌的许可协议，案件发回高等法院重新确定 FRAND 费率。英国法院可设定全球许可条款，此案影响标准必要专利诉讼走向。", meta: "路透 · 2026-12-02" },
              { lead: "04", title: "路透分析：AI 债务抛售出现分化，数据中心项目债利差三个月扩大约 118 个基点", detail: "同期云巨头债利差仅扩大 18 个基点、芯片商 30 个基点。今年 AI 相关债务发行已超 5000 亿美元，其中云巨头 2790 亿美元。市场开始区分「靠利润扛」与「靠未来收入扛」的 AI 基建。", meta: "路透 · 2026-12-02" },
              { lead: "05", title: "Meta：Instagram 上未标注的逼真 AI 内容将不再进入推荐，标注要求扩展到逼真图片", detail: "Meta 依靠 C2PA、IPTC 等信号检测 AI 内容，屡次违规的账号整体会被移出推荐；Facebook 也将限制未标注的「AI 虚拟人」主页。Meta 承认检测技术「并不完美」。", meta: "The Verge · 2026-12-03 00:00 北京" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Jensen Huang admitted that Nvidia chips had been diverted to China, lawmakers say", site: "CNBC", href: "https://www.cnbc.com/2026/12/02/jensen-huang-nvidia-chips-china-testimony.html" },
              { title: "Nvidia not under investigation, Blanche says as Tim Teter testifies", site: "CNBC", href: "https://www.cnbc.com/2026/12/02/jensen-huang-nvidia-tim-teter-congress.html" },
              { title: "Huawei Cloud starts renting its flagship GPU clusters to the world", site: "The Register", href: "https://www.theregister.com/off-prem/2026/12/02/huawei-cloud-starts-renting-its-flagship-gpu-clusters-to-the-world/5313893" },
              { title: "Apple wins UK court ruling overturning $502 million patent licence award to Optis", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/apple-wins-appeal-against-502-million-lump-sum-in-uk-patent-dispute-with-optis-5060847" },
              { title: "Analysis: AI debt selloff exposes growing divide in financing its growth", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
              { title: "Instagram bans 'unlabeled realistic AI content' from recommendations", site: "The Verge", href: "https://www.theverge.com/tech/1048699/instagram-unlabeled-ai-content-recommendations-blocked" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="北约、苏丹、美国国会、印度与中国经济外交">
          <Rows
            rows={[
              { lead: "01", title: "北约外长会：鲁比奥警告俄乌战争可能「扩散」到其他国家，危险「几乎难以想象」", detail: "近期俄巡航导弹进入波兰领土、混合战升级；比利时、罗马尼亚主张更强硬的集体回应，但多数外长对「在乌克兰上空击落俄导弹」反应冷淡。同日俄军袭击哈尔科夫汽车站，致 6 人死亡。", meta: "法新社 / 路透（半岛电视台）· 2026-12-02" },
              { lead: "02", title: "阿联酋宣布即刻退出苏丹问题「四方机制」", detail: "阿外交部称其「立即无条件停火、向独立文官政府过渡」的主张未获组内完全共识，此后不再参与任何苏丹前途讨论、只提供人道援助。剩余成员为美国、沙特、埃及，苏丹和谈再添变数。", meta: "阿联酋外交部 · 2026-12-02" },
              { lead: "03", title: "美国参议院一致通过《爱泼斯坦文件透明法 II》，送交特朗普签署", detail: "法案允许州检察长、受害者和国会议员起诉司法部未依法公开或过度涂黑的档案，并让受害者获取与自己相关的未涂黑记录。司法部称法案「存在严重缺陷」，特朗普是否签署尚不明朗。", meta: "卫报 · 2026-12-03 02:30 北京" },
              { lead: "04", title: "印度修宪案进入上院表决：人民院拟扩至 850 席，配套选区重划与 33% 女性保留席位", detail: "人民院 12 月 1 日以 363 比 166 通过三项法案；联邦院辩论至 12 月 3 日凌晨 2 点，当天傍晚表决。NCP、AIADMK、BJD、YSRCP 等多党表态支持，国大党等批评以 2011 年人口普查划区不公。", meta: "The Hindu · 2026-12-03" },
              { lead: "05", title: "李强在厦门同 IMF、世行、世贸等 10 个主要国际经济组织负责人举行「1+10」对话会", detail: "李强点名结构改革迟缓、技术壁垒增多、资本过度集中三大问题，称中国经济融入世界的决心「不会变」。各组织表示愿在贸易、金融、人工智能等领域加强合作。", meta: "新华社 · 2026-12-02" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Rubio warns of growing Russia-Ukraine war spillover threats", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/2/rubio-warns-of-growing-russia-ukraine-war-spillover-threats" },
              { title: "UAE withdraws from Quad on Sudan with immediate effect", site: "UAE MOFA", href: "https://www.mofa.gov.ae/en/mediahub/news/2026/12/2/uae-sudan" },
              { title: "UAE withdraws from Sudan Quad mediation group", site: "The National", href: "https://www.thenationalnews.com/news/2026/12/02/uae-withdraws-from-sudan-negotiating-quad/" },
              { title: "US Senate unanimously passes Epstein-related bill and sends it to Trump", site: "The Guardian", href: "https://www.theguardian.com/us-news/2026/dec/02/senate-pass-epstein-files-transparency-act-ii" },
              { title: "Special Parliament session on delimitation highlights", site: "The Hindu", href: "https://www.thehindu.com/news/national/special-parliament-session-on-delimitation-bill-cleared-in-lok-sabha-rajya-sabha-debate-live-updates-december-2-2026/article71767649.ece" },
              { title: "李强同主要国际经济组织负责人举行「1+10」对话会", site: "新华网", href: "https://www.news.cn/politics/20261202/6535049fe778416691a4e9c31581f10b/c.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="音乐、电影、学术与公共记忆">
          <Rows
            rows={[
              { lead: "01", title: "东非流行乐代表人物、乌干达歌手 Jose Chameleone 辞世，年仅 47 岁", detail: "他 12 月 1 日晚在坎帕拉被送医后去世，死因未公布；三天后本将举办出道 25 周年告别演唱会。他融合非洲节拍、刚果伦巴与雷鬼，让乌干达流行乐走向整个东非；布隆迪总统等致哀。", meta: "BBC · 美联社 · 2026-12-02" },
              { lead: "02", title: "Spotify Wrapped 2026：Bad Bunny 第五次成为全球播放量最高艺人，创平台纪录", detail: "他今年在 Spotify 播放超 195 亿次；KATSEYE 成为首个「全球突破艺人」，全球年度单曲为 Djo 的《End of Beginning》。年度盘点覆盖逾 7.88 亿用户。", meta: "Spotify Newsroom · 2026-12-02" },
              { lead: "03", title: "美国国家评论协会（NBR）评《挽救计划》为 2026 年度最佳影片", detail: "Lord & Miller 获最佳导演，Drew Goddard 获改编剧本；桑德拉·惠勒凭《Rose》成为 1998 年以来首位以非英语片获最佳女主角的演员。NBR 是颁奖季最早的风向标之一。", meta: "Variety · 2026-12-03 03:30 北京" },
              { lead: "04", title: "陶哲轩在美国众议院作证：AI 已解决许多长期未决数学难题，但「理解」严重滞后", detail: "他称数学界从「证明稀缺」变成答案先涌来、理解在后；呼吁联邦加强对新模型的测试与监管，并扩大能解释、审计 AI 的人才队伍。（听证于美东 12 月 1 日举行，略早于本期窗口，昨日未收录。）", meta: "众议院科学委员会证词 · 2026-12-01（美东）" },
              { lead: "05", title: "加州奥兰治县以 3 比 2 投票，拟把「约翰·韦恩机场」恢复为「奥兰治县机场」", detail: "起因是韦恩 1971 年《花花公子》访谈中的种族主义言论；改名仍需美国联邦航空局批准，共和党议员已提案要求联邦层面保留原名。历史人物如何纪念再起争论。", meta: "BBC · 2026-12-01 投票（美西时间）" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Ugandan music legend Jose Chameleone dies aged 47", site: "BBC", href: "https://www.bbc.com/news/articles/c6rrgk2vvgdpo" },
              { title: "Ugandan music icon Jose Chameleone dies days before farewell concert", site: "AP", href: "https://apnews.com/article/uganda-jose-chameleone-death-d5fe26c3eefc0cf1327fd47d3d1428cb" },
              { title: "The Top Artists, Songs, Albums, Podcasts, and Audiobooks of 2026", site: "Spotify Newsroom", href: "https://newsroom.spotify.com/2026-12-02/2026-wrapped-top-artists-songs-albums-podcasts-audiobooks/" },
              { title: "National Board of Review Winners 2026: 'Project Hail Mary' Nabs Best Film", site: "Variety", href: "https://variety.com/2026/film/awards/national-board-of-review-winners-2026-project-hail-mary-1236962977/" },
              { title: "Testimony of Dr. Terence Tao（PDF）", site: "House Science Committee", href: "https://republicans-science.house.gov/_cache/files/1/b/1b0cdc7a-f8cc-42d9-86d3-d1f8baab5d6e/036E778520799175D9D726532D2871C0BDEB25B2B1CEC91EA5B9E3A98E4BA74B.dr.-tao-witness-testimony.pdf" },
              { title: "California officials vote to strip John Wayne's name from airport", site: "BBC", href: "https://www.bbc.com/news/articles/cqe85ngn8g7mo" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="平台政策、工作室命运、直播与版权">
          <Rows
            rows={[
              { lead: "01", title: "Xbox 大幅降低开发与发行门槛，并终止跨平台「重复成就」", detail: "取消前置概念审批（最多省 14 个工作日），零售版主机可直接当开发机，Playtest 无需认证即可向最多 1 万名玩家分发，12 月 4 日起提供一次性评测码；同一游戏不同平台版本不再各给一套成就。", meta: "Xbox Wire · The Verge · 2026-12-02" },
              { lead: "02", title: "被微软剥离的 Undead Labs 找到新发行商：《腐烂国度3》3 月 2 日开启抢先体验", detail: "发行商为《星球大战：银河赛车》的 Secret Mode，并一并取得前两作发行权；首发登陆 Steam 抢先体验与 Xbox PC 游戏预览，PS5 稍后。Xbox「重置」后被出售的工作室开始自寻出路。", meta: "Polygon · Xbox Wire · 2026-12-02" },
              { lead: "03", title: "Twitch CEO Dan Clancy 宣布卸任，找到继任者前留任", detail: "他 2023 年接替联合创始人 Emmett Shear，任内两轮大规模裁员、扭转亏损局面，称如今平台「处在完全不同的位置」，之后想自己多做直播。游戏直播第一平台将迎来新掌门。", meta: "TechCrunch · 2026-12-03 02:35 北京" },
              { lead: "04", title: "Take-Two 11 份 DMCA 通知清理约 7,857 个 GTA6 非官方 PC 移植仓库", detail: "VIctory 及其分支是最大目标；GitHub 认可版权主张，但称无法认定「规避技术保护措施」主张成立。GTA6 目前仍只有 PS5 与 Xbox Series 版。", meta: "Rockstar Report · GitHub DMCA · 2026-12-02" },
              { lead: "05", title: "破产程序中的德国工作室 Yager 获准运营至 1 月底，正寻求新投资者", detail: "临时破产管理人确认业务暂时继续，并在探索重组方案；工作室亟需新投资者或与债权人达成协议。欧洲中型工作室生存压力仍大。", meta: "GamesMarket · 2026-12-02" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Making It Easier to Build and Ship Games on XBOX", site: "Xbox Wire", href: "https://news.xbox.com/en-us/2026/12/02/making-easier-build-and-ship-games-xbox/" },
              { title: "Xbox is cracking down on achievement stacking", site: "The Verge", href: "https://www.theverge.com/games/1048934/xbox-achievement-stacking-playtest-review" },
              { title: "State of Decay 3 officially saved after being cut from Xbox", site: "Polygon", href: "https://www.polygon.com/state-of-decay-3-new-publisher-early-access-release-date-announced/" },
              { title: "State of Decay 3 is Coming to XBOX PC Game Preview on March 2, 2027", site: "Xbox Wire", href: "https://news.xbox.com/en-us/2026/12/02/state-of-decay-3-xbox-pc-game-preview-march-2-2027/" },
              { title: "Twitch CEO Dan Clancy is stepping down after nearly 4 years at the helm", site: "TechCrunch", href: "https://techcrunch.com/2026/12/02/twitch-ceo-dan-clancy-is-stepping-down-after-nearly-four-years-at-the-helm/" },
              { title: "Take-Two's GTA 6 PC Port Takedowns Hit 7,800 GitHub Repositories", site: "Rockstar Report", href: "https://rockstarreport.com/news/take-two-gta-6-pc-port-github-dmca-7800-repositories" },
              { title: "DMCA notice: 2026-12-01-take-two", site: "GitHub", href: "https://github.com/github/dmca/blob/master/2026/12/2026-12-01-take-two.md" },
              { title: "GamesMarket Daily – 02 December 2026（Yager）", site: "GamesMarket", href: "https://www.gamesmarket.global/gamesmarket-daily-02-december-2026-dawn-of-war-interview-portugal-yager-continues-bavaria-funding-more/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：异步 Checkpoint 与弹性恢复" id="learn" caption="训练集群容错链路 · 存档与重启层">
          <Section heading="① 在链路中的位置与核心瓶颈">
            {renderPipeline(theme)}
            <Text>上万张 GPU 同步训练，任何一张卡出错整个作业都要停。故障是常态而非意外，所以必须定期存档；但同步存档本身又让 GPU 干等。目标是同时压低「存档阻塞」和「故障损失」。</Text>
          </Section>

          <Section heading="交互：同步保存 vs 异步保存" caption="切换前后对比；步长、存档时长均为示意">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "sync", label: "同步保存（优化前）" },
                { value: "async", label: "异步保存（优化后）" },
              ]}
            />
            {renderTimeline(theme, mode)}
          </Section>

          <Section heading="② 底层机制与数据流">
            {renderDataflow(theme)}
            <Steps
              steps={[
                { title: "分片：每个 rank 只存自己那一片", detail: "PyTorch DCP 让每个进程并行写自己持有的权重与优化器分片，外加一份全局元数据；加载时可按新的 GPU 数量重新切分。" },
                { title: "快照：GPU → pinned CPU 缓冲", detail: "async_save 先把状态拷到 CPU 缓冲（训练唯一要等的部分），保证后台写的是同一时刻的冻结副本，不被下一步优化器修改。" },
                { title: "持久化：后台线程写盘", detail: "CPU 线程把缓冲序列化写入存储，训练同时继续；存档的集合通信用单独的进程组（gloo），避免与训练的 NCCL 通信互相卡死。" },
                { title: "提交：元数据最后写，一次只留一个在途存档", detail: "全部分片写完才算完成；官方建议同一时刻只保留一个异步请求，否则主机内存压力叠加。" },
                { title: "恢复：弹性重启 + 加载最近存档", detail: "torchrun 检测到进程失败后重启整组进程并重新会合（rendezvous），脚本启动时加载最近 checkpoint；Gemini 训练则用对等机器内存里的冗余副本直接恢复。" },
              ]}
            />
          </Section>

          <Section heading="③ 量化直觉：调参数看有效训练时间" caption="全部为示意数字：同步阻塞 120 s、异步阻塞 8 s、重启加载 10 min">
            <Segmented value={intStr} onChange={setIntStr} options={[{ value: "10", label: "每 10 分钟存" }, { value: "30", label: "每 30 分钟存" }, { value: "60", label: "每 60 分钟存" }]} />
            <Segmented value={mtbfStr} onChange={setMtbfStr} options={[{ value: "1", label: "MTBF 1 小时" }, { value: "3", label: "MTBF 3 小时" }, { value: "8", label: "MTBF 8 小时" }]} />
            {renderQuant(theme, intervalMin, mtbfH)}
            <Metrics
              metrics={[
                { value: Math.round(gs.g * 1000) / 10 + "%", label: "同步保存有效训练时间", detail: "示意；存档阻塞占 " + Math.round(gs.saveLoss * 1000) / 10 + "%" },
                { value: Math.round(ga.g * 1000) / 10 + "%", label: "异步保存有效训练时间", detail: "示意；存档阻塞占 " + Math.round(ga.saveLoss * 1000) / 10 + "%" },
                { value: Math.round(ga.failLoss * 1000) / 10 + "%", label: "故障损失（两者相同）", detail: "示意；要再降只能存更勤或恢复更快" },
              ]}
            />
            <Text>直觉：异步把每次存档的代价从分钟级降到秒级，于是可以存得更勤，故障时丢的进度也更少。剩下的大头变成「重启 + 加载」，这正是内存冗余存档要解决的。MTBF 3 小时约等于 Llama 3 报告的故障频率。</Text>
          </Section>

          <Section heading="④ 真实代价与适用边界">
            <Rows
              rows={[
                { lead: "内存", title: "主机内存要多留一份完整分片", detail: "官方文档：CPU 内存增加约「每 rank 存档大小 × rank 数」，pinned 内存更稀缺；与数据加载、CPU 卸载（offload）抢内存。" },
                { lead: "一致性", title: "快照必须完整、提交必须原子", detail: "快照完成前不能改权重；数据加载位置、随机数种子也要一起存。半份存档不能用，元数据要最后写。" },
                { lead: "带宽", title: "写盘只是挪到后台，并没有变快", detail: "若存档间隔短于后台写盘时间，下一次存档就得等上一次完成，又变回阻塞；还会与训练抢 PCIe 和网络带宽。" },
                { lead: "恢复", title: "重启时间才是剩下的大头", detail: "进程重建、NCCL 初始化、从远端读数百 GB 都要时间；内存冗余副本可以缩短，但机器一起宕机时仍要靠远端兜底。" },
                { lead: "适用", title: "大模型、大集群收益最大", detail: "单机小模型存档几秒钟，异步收益有限；千卡以上、故障按小时计时，才值得上内存冗余和分层存储。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "Asynchronous Saving with Distributed Checkpoint (DCP)（async_save、内存开销、staging）", site: "PyTorch Tutorials", href: "https://pytorch.org/tutorials/recipes/distributed_async_checkpoint_recipe.html" },
                { title: "Reducing Model Checkpointing Times by Over 10x with PyTorch Distributed Asynchronous Checkpointing", site: "PyTorch Blog", href: "https://pytorch.org/blog/reducing-checkpointing-times/" },
                { title: "torchrun (Elastic Launch)：max-restarts、rendezvous、弹性节点数", site: "PyTorch Docs", href: "https://docs.pytorch.org/docs/stable/elastic/run.html" },
                { title: "Gemini: A Family of Highly Capable Multimodal Models（内存冗余恢复，goodput 85%→97%）", site: "arXiv 2312.11805", href: "https://arxiv.org/abs/2312.11805" },
                { title: "The Llama 3 Herd of Models（54 天 419 次意外中断，>90% 有效训练时间）", site: "arXiv 2407.21783", href: "https://arxiv.org/abs/2407.21783" },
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
              { value: "ckpt", label: "Checkpoint 机制" },
              { value: "cluster", label: "集群容错" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
