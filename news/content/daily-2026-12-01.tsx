import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Arch = "colo" | "disagg";
type Mode = "colo" | "sync" | "async";
type Model = "7B" | "32B" | "70B";
type Path = "ipc" | "ib" | "naive";
type GlossCat = "all" | "rl" | "sys" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };
type Bar = { lane: number; s: number; e: number; kind: "roll" | "tail" | "train" | "sync" | "switch" | "idle"; label?: string };

const MODEL_GB: Record<Model, number> = { "7B": 14, "32B": 64, "70B": 140 };
const PATH_BW: Record<Path, number> = { ipc: 300, ib: 50, naive: 50 };
const PATH_SENDERS: Record<Path, number> = { ipc: 8, ib: 8, naive: 1 };
const PATH_NAME: Record<Path, string> = {
  ipc: "同机共置：CUDA IPC / NVLink，8 卡各传自己那份（按每卡 300 GB/s 示意）",
  ib: "跨机分离：8 个训练 rank 各自经 IB/RoCE 并行广播（按每卡 50 GB/s 示意）",
  naive: "朴素做法：先汇总到 rank 0，再由一张网卡发出（按 50 GB/s 示意）",
};
const RELOAD_S = 0.8; // 示意：推理引擎 load_weights + 清空旧 KV/前缀缓存的固定开销

function tx(theme: Theme, x: number, y: number, s: string, size = 12, anchor: "start" | "middle" | "end" = "start", fill?: string, weight?: number) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size} fontWeight={weight}>{s}</text>;
}

function box(theme: Theme, x: number, y: number, w: number, h: number, color: string, title: string, sub: string, key: string) {
  return (
    <g key={key}>
      <rect x={x} y={y} width={w} height={h} rx={10} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.5} />
      {tx(theme, x + w / 2, y + 24, title, 13, "middle", theme.text.primary, 600)}
      {tx(theme, x + w / 2, y + 44, sub, 11, "middle")}
    </g>
  );
}

function renderArch(theme: Theme, arch: Arch) {
  const c = theme.dataviz.categorical;
  if (arch === "colo") {
    return (
      <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="共置架构示意">
        {tx(theme, 20, 26, "共置（Colocate / HybridEngine）：同一批 GPU 分时扮演两个角色", 15, "start", theme.text.primary, 600)}
        <rect x={20} y={44} width={680} height={190} rx={14} fill="none" stroke={theme.text.secondary} strokeDasharray="5 5" />
        {tx(theme, 36, 66, "同一组 8×GPU（显存在两种角色间轮换）", 12)}
        {box(theme, 50, 84, 250, 64, c[0], "推理态：vLLM / SGLang", "TP=8 布局 · 权重 + KV Cache", "a")}
        {box(theme, 420, 84, 250, 64, c[1], "训练态：FSDP / Megatron", "分片布局 · 权重 + 梯度 + 优化器", "b")}
        <path d="M300 104 L420 104" stroke={c[3]} strokeWidth={2} markerEnd="url(#ar)" />
        <path d="M420 132 L300 132" stroke={c[2]} strokeWidth={2} markerEnd="url(#ar)" />
        {tx(theme, 360, 98, "① 轨迹 + logprob", 11, "middle", c[3])}
        {tx(theme, 360, 150, "② 新权重：显存内重分片", 11, "middle", c[2])}
        {box(theme, 50, 166, 620, 52, c[4], "切换开销：推理引擎 sleep 释放 KV 显存 ⇄ 训练态把优化器状态 offload 到 CPU 再取回", "无跨机传输，但两种角色不能同时工作", "c")}
        {tx(theme, 20, 262, "优点：权重同步几乎免费（同卡内重排/IPC），GPU 不会有一半闲着。", 12, "start", theme.text.primary)}
        {tx(theme, 20, 284, "代价：rollout 与训练串行；长尾生成时整组卡一起等；显存要在两套布局间来回腾挪。", 12)}
        <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={theme.text.secondary} /></marker></defs>
      </svg>
    );
  }
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="分离架构示意">
      {tx(theme, 20, 26, "分离（Disaggregated）：Rollout 池与 Trainer 池各占一批 GPU", 15, "start", theme.text.primary, 600)}
      {box(theme, 30, 56, 260, 120, c[0], "Rollout 池（M 卡）", "多个推理引擎副本 · 连续批处理", "a")}
      {tx(theme, 160, 140, "生成轨迹，长尾决定本轮结束", 11, "middle")}
      {box(theme, 430, 56, 260, 120, c[1], "Trainer 池（N 卡）", "FSDP / Megatron · 算 logprob、优势、梯度", "b")}
      {tx(theme, 560, 140, "参考/奖励模型可另占卡", 11, "middle")}
      <path d="M290 90 L430 90" stroke={c[3]} strokeWidth={2.5} markerEnd="url(#ar2)" />
      {tx(theme, 360, 82, "① 轨迹（几 MB 级 token）", 11, "middle", c[3])}
      <path d="M430 150 L290 150" stroke={c[2]} strokeWidth={4} markerEnd="url(#ar2)" />
      {tx(theme, 360, 170, "② 权重（几十~上百 GB）", 11, "middle", c[2])}
      {tx(theme, 360, 186, "NCCL 广播 / 分桶传输", 11, "middle", c[2])}
      {box(theme, 160, 206, 400, 50, c[4], "调度器：决定何时推权重、允许多旧的数据（staleness）", "同步 = 每步等齐；异步 = 边生成边训练", "c")}
      {tx(theme, 20, 286, "数据流不对称：轨迹很小，权重巨大 —— 链路瓶颈在 ② 和两池互相等待。", 12, "start", theme.text.primary)}
      <defs><marker id="ar2" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={theme.text.secondary} /></marker></defs>
    </svg>
  );
}

const BARS: Record<Mode, { lanes: string[]; bars: Bar[]; step: string; util: string }> = {
  colo: {
    lanes: ["全部 GPU"],
    bars: [
      { lane: 0, s: 0, e: 18, kind: "roll", label: "生成 w0" }, { lane: 0, s: 18, e: 30, kind: "tail", label: "长尾" },
      { lane: 0, s: 30, e: 34, kind: "switch" }, { lane: 0, s: 34, e: 49, kind: "train", label: "训练→w1" }, { lane: 0, s: 49, e: 53, kind: "switch" },
      { lane: 0, s: 53, e: 71, kind: "roll", label: "生成 w1" }, { lane: 0, s: 71, e: 83, kind: "tail", label: "长尾" },
      { lane: 0, s: 83, e: 87, kind: "switch" }, { lane: 0, s: 87, e: 102, kind: "train", label: "训练→w2" }, { lane: 0, s: 102, e: 106, kind: "switch" },
    ],
    step: "每步约 53 s（示意）", util: "数据严格 on-policy；长尾 12 s + 切换 8 s 时整组卡低效",
  },
  sync: {
    lanes: ["Rollout 池", "Trainer 池"],
    bars: [
      { lane: 0, s: 0, e: 25, kind: "roll", label: "生成 w0" }, { lane: 0, s: 25, e: 45, kind: "tail", label: "长尾" }, { lane: 1, s: 0, e: 45, kind: "idle", label: "等数据" },
      { lane: 1, s: 45, e: 70, kind: "train", label: "训练→w1" }, { lane: 0, s: 45, e: 70, kind: "idle", label: "等权重" },
      { lane: 0, s: 70, e: 72, kind: "sync" }, { lane: 1, s: 70, e: 72, kind: "sync" },
      { lane: 0, s: 72, e: 97, kind: "roll", label: "生成 w1" }, { lane: 0, s: 97, e: 117, kind: "tail", label: "长尾" }, { lane: 1, s: 72, e: 117, kind: "idle", label: "等数据" },
      { lane: 1, s: 117, e: 142, kind: "train", label: "训练→w2" }, { lane: 0, s: 117, e: 142, kind: "idle", label: "等权重" },
    ],
    step: "每步约 72 s（示意）", util: "on-policy，但两池轮流空等，资源利用最差",
  },
  async: {
    lanes: ["Rollout 池", "Trainer 池"],
    bars: [
      { lane: 0, s: 0, e: 25, kind: "roll", label: "生成 w0" }, { lane: 0, s: 25, e: 45, kind: "tail", label: "长尾" }, { lane: 1, s: 0, e: 45, kind: "idle", label: "冷启动" },
      { lane: 0, s: 45, e: 70, kind: "roll", label: "仍用 w0" }, { lane: 0, s: 70, e: 90, kind: "tail" },
      { lane: 1, s: 45, e: 70, kind: "train", label: "训练→w1" }, { lane: 1, s: 70, e: 90, kind: "idle" },
      { lane: 0, s: 90, e: 92, kind: "sync" }, { lane: 1, s: 90, e: 92, kind: "sync" },
      { lane: 0, s: 92, e: 117, kind: "roll", label: "生成 w1" }, { lane: 0, s: 117, e: 137, kind: "tail" },
      { lane: 1, s: 92, e: 117, kind: "train", label: "训练→w2" }, { lane: 1, s: 117, e: 137, kind: "idle" },
    ],
    step: "稳态每步约 47 s（示意）", util: "训练用的是落后 1 个版本的数据（staleness=1），需要离策略修正",
  },
};

function renderTimeline(theme: Theme, mode: Mode) {
  const c = theme.dataviz.categorical;
  const d = BARS[mode];
  const color: Record<Bar["kind"], string> = { roll: c[0], tail: c[0], train: c[1], sync: c[2], switch: c[3], idle: theme.text.secondary };
  const op: Record<Bar["kind"], number> = { roll: 0.8, tail: 0.35, train: 0.8, sync: 0.95, switch: 0.8, idle: 0.08 };
  const x0 = 110, W = 590, T = 150;
  const sx = (s: number) => x0 + (s / T) * W;
  const h = 70 + d.lanes.length * 56 + 50;
  return (
    <svg width="100%" viewBox={"0 0 720 " + h} role="img" aria-label="RL 一步的时间线">
      {tx(theme, 20, 24, d.step + " · " + d.util, 13, "start", theme.text.primary, 600)}
      {d.lanes.map((ln, i) => <g key={"l" + i}>{tx(theme, 20, 70 + i * 56 + 18, ln, 12, "start", theme.text.primary)}</g>)}
      {d.bars.map((b, i) => (
        <g key={"b" + i}>
          <rect x={sx(b.s)} y={56 + b.lane * 56} width={Math.max(2, sx(b.e) - sx(b.s) - 1)} height={30} rx={4} fill={color[b.kind]} fillOpacity={op[b.kind]} stroke={b.kind === "idle" ? theme.text.secondary : "none"} strokeDasharray="3 3" strokeOpacity={0.4} />
          {b.label && sx(b.e) - sx(b.s) > 36 ? tx(theme, sx(b.s) + 4, 56 + b.lane * 56 + 19, b.label, 10, "start", theme.text.primary) : null}
        </g>
      ))}
      {[0, 30, 60, 90, 120, 150].map((v) => <g key={"t" + v}>{tx(theme, sx(v), 56 + d.lanes.length * 56 + 14, v + "s", 10, "middle")}</g>)}
      {tx(theme, 20, h - 12, "图例：蓝=生成（浅色为长尾）  绿/第二色=训练  第三色=权重同步  第四色=角色切换  虚线框=空等", 11)}
    </svg>
  );
}

function renderSync(theme: Theme, model: Model, path: Path) {
  const c = theme.dataviz.categorical;
  const gb = MODEL_GB[model];
  const per = gb / PATH_SENDERS[path];
  const tTx = per / PATH_BW[path];
  const all: { p: Path; t: number }[] = (["ipc", "ib", "naive"] as Path[]).map((p) => ({ p, t: gb / PATH_SENDERS[p] / PATH_BW[p] + RELOAD_S }));
  const maxT = Math.max(...all.map((a) => a.t));
  const label: Record<Path, string> = { ipc: "共置 IPC", ib: "分离 8 路并行", naive: "汇总后单路" };
  return (
    <svg width="100%" viewBox="0 0 720 210" role="img" aria-label="权重同步耗时对比">
      {tx(theme, 20, 24, model + " BF16 权重 ≈ " + gb + " GB；当前路径传输 ≈ " + tTx.toFixed(2) + " s + 加载 " + RELOAD_S + " s（均为示意）", 13, "start", theme.text.primary, 600)}
      {all.map((a, i) => {
        const w = (a.t / maxT) * 470;
        const on = a.p === path;
        return (
          <g key={a.p}>
            {tx(theme, 20, 70 + i * 44, label[a.p], 12, "start", on ? theme.text.primary : theme.text.secondary, on ? 600 : 400)}
            <rect x={150} y={54 + i * 44} width={w} height={26} rx={5} fill={on ? c[2] : c[0]} fillOpacity={on ? 0.85 : 0.35} />
            {tx(theme, 150 + w + 8, 72 + i * 44, a.t.toFixed(2) + " s", 12, "start", theme.text.primary)}
          </g>
        );
      })}
      {tx(theme, 20, 196, "直觉：每个训练 rank 只发自己那 1/N 分片、多网卡并行，比汇总到一张卡再发快约 N 倍。", 12)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "rl", term: "Rollout（采样/生成）", meaning: "让当前模型对一批题目实际作答，产出完整回答（轨迹）。", why: "RL 每一步的数据来源，通常占一步耗时的一半以上。" },
  { cat: "rl", term: "Trainer（训练端）", meaning: "拿轨迹算奖励、优势和梯度，更新模型参数的那一侧。", why: "产出新权重，必须再送回 Rollout 端。" },
  { cat: "rl", term: "On-policy / Off-policy", meaning: "训练数据是不是由「当前这版」模型生成的。", why: "同步方案保证 on-policy；异步方案引入离策略偏差。" },
  { cat: "rl", term: "Staleness（数据陈旧度）", meaning: "生成这条数据的模型版本落后最新版本几步。", why: "异步 RL 用上限（如 ≤1~2 步）换吞吐，过大训练会不稳。" },
  { cat: "rl", term: "重要性采样修正", meaning: "按「新旧模型给这条回答的概率之比」给样本加权或截断。", why: "抵消用旧模型数据训练新模型带来的偏差，PPO 的 clip 即一种。" },
  { cat: "rl", term: "长尾生成", meaning: "一批回答里少数特别长，拖住整批结束时间。", why: "同步方案里所有卡要等最慢的那条，是吞吐的主要杀手。" },
  { cat: "rl", term: "Partial Rollout / 可中断生成", meaning: "生成到一半就换上新权重，剩下的部分用新模型继续写。", why: "AReaL 等系统用它缩短等待，代价是一条轨迹混了两个版本。" },
  { cat: "sys", term: "Colocate（共置）", meaning: "推理和训练用同一批 GPU，轮流上岗。", why: "权重同步最便宜，但两者不能同时跑。" },
  { cat: "sys", term: "Disaggregated（分离）", meaning: "推理和训练各占一批 GPU，通过网络交换数据和权重。", why: "可以并行、各自独立扩缩，但要搬权重、调配卡数比例。" },
  { cat: "sys", term: "HybridEngine / 重分片", meaning: "把训练用的分片布局（如 FSDP、TP×PP）就地改成推理用的布局（如 TP=8）。", why: "两侧并行方式不同，权重必须先「换个切法」才能被推理引擎加载。" },
  { cat: "sys", term: "NCCL 广播", meaning: "一张卡把数据同时发给一组卡的集合通信操作。", why: "分离架构中把新权重推给所有推理副本的常用方式。" },
  { cat: "sys", term: "CUDA IPC", meaning: "同一台机器上不同进程直接共享 GPU 显存地址，不必拷贝。", why: "共置时训练进程把权重「借」给推理进程，几乎零拷贝。" },
  { cat: "sys", term: "Sleep Mode / Offload", meaning: "推理引擎暂时释放 KV 显存；训练端把优化器状态挪到 CPU 内存。", why: "共置方案在两种角色间腾显存的手段，也是切换开销来源。" },
  { cat: "sys", term: "训推不一致（mismatch）", meaning: "推理引擎和训练框架算子/精度不同，对同一句话给出的概率略有差异。", why: "通常要在训练端重算 logprob，或做额外修正，否则梯度有偏。" },
  { cat: "news", term: "稀疏 MoE / 激活参数", meaning: "模型很大，但每个词只调用其中一小部分「专家」参与计算。", why: "Step 5 Preview 总参 6000 亿、每 token 只激活 270 亿。" },
  { cat: "news", term: "全双工语音", meaning: "像打电话一样，模型能一边说一边听，被打断能立刻反应。", why: "Qwen-Audio-3.1-Live 的卖点，决定实时语音助手是否自然。" },
  { cat: "news", term: "Gated DeltaNet", meaning: "一种线性复杂度的循环式层，用固定大小状态代替不断变长的注意力缓存。", why: "Ai2 Olmicro 80% 的层用它，以降低长上下文成本。" },
  { cat: "news", term: "出口管制许可", meaning: "特定物项出境前须先获主管部门批准。", why: "中国对腿式机器人、美国 MATCH Act 均属此类工具。" },
  { cat: "news", term: "同时在线峰值（CCU）", meaning: "同一时刻在玩某款游戏的人数最高值。", why: "衡量 Steam 游戏热度的常用指标，RDR2 刚创新高。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [arch, setArch] = useState<Arch>("colo");
  const [mode, setMode] = useState<Mode>("sync");
  const [model, setModel] = useState<Model>("70B");
  const [path, setPath] = useState<Path>("ib");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const syncT = MODEL_GB[model] / PATH_SENDERS[path] / PATH_BW[path] + RELOAD_S;

  return (
    <Page
      title="每日资讯 · 2026-12-01"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 30 日上午至 12 月 1 日上午前后约 24 小时五个领域的要闻（少数为前两三日发生、本期首次收录的条目，已标日期），并用架构图、RL 步时间线和权重同步耗时对比讲解后训练 RL 中 Rollout 与 Trainer 的权重同步和调度。"
    >
      <Callout lead="今日主线" tone="info">
        阶跃星辰发布 6000 亿参数的 Step 5 Preview，Qwen 推出全双工语音模型；中国对高端腿式机器人实施出口管制，美国三部门联合警告在华经营风险上升。英伟达在以色列规划 20 万张以上 GPU，《荒野大镖客 2》借 GTA VI 无 PC 版的空档刷新 Steam 在线纪录。每日一学讲 RL 后训练里最容易被忽视的一环：新权重怎样从训练端回到生成端，以及同步、共置、异步三种调度各自付出什么代价。
      </Callout>

      <Metrics
        metrics={[
          { value: "600B / 27B", label: "Step 5 Preview 总参 / 激活", detail: "阶跃星辰官方，1M token 上下文" },
          { value: "200,000+", label: "英伟达以色列 AI 工厂 GPU", detail: "四家合作方，分期到 2030 年" },
          { value: "105,033", label: "RDR2 Steam 同时在线新高", detail: "11 月 29 日，首次破 10 万" },
          { value: syncT.toFixed(2) + " s", label: "示意：一次权重同步", detail: model + " · " + (path === "ipc" ? "共置" : path === "ib" ? "分离并行" : "汇总单路") },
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
            { label: "AI 每日一学：RL 后训练的 Rollout ⇄ Trainer 权重同步与调度", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "Step 5 Preview 发布；Qwen 全双工语音；Google 单日反超 Anthropic 的 OpenRouter 花费；Ai2 开源 Olmicro", "国产大模型冲击前沿、实时语音交互、模型市场份额松动、全开放小模型"],
              ["科技", "中国管制腿式机器人出口；英伟达以色列 20 万卡；欧盟挺荷兰对抗 MATCH Act；OpenAI 反诉苹果", "机器人成为新管制品类、主权算力扩张、光刻机管制的跨大西洋分歧"],
              ["政治", "美三部门警告在华风险；乌议员要求撤换库什纳；乌军袭击叶伊斯克机场；尼日利亚反对派峰会；欧盟工业 AI 蓝图", "中美商业脱钩压力、俄乌和谈信任危机、非洲最大民主国家 2027 选情"],
              ["人文", "LACMA 获史上最大数字艺术捐赠；AI 让论文投稿激增、审稿告急；CD/DVD 光存储先驱 James Russell 去世", "数字艺术进入主流馆藏、学术评价信号失灵、科技史人物告别"],
              ["游戏", "《战争黎明 4》口碑发售；RDR2 Steam 在线新高；《Am I Nima》好评如潮", "RTS 复兴、GTA VI 外溢效应、独立恐怖游戏黑马"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "阶跃星辰发布 Step 5 Preview：6000 亿参数稀疏 MoE", detail: "每 token 激活 270 亿参数，支持 100 万 token 上下文和文本/图像/视频输入，主打软件工程与长程工具调用等智能体任务；公司确认上周在编程平台匿名测试的「HungerG」就是它的早期版本，英伟达 NIM 也已上架。国产实验室继续在前沿规模上与海外模型正面竞争。", meta: "阶跃星辰官网 · GitHub · NVIDIA NIM 模型卡（11-30）" },
              { lead: "02", title: "Qwen 推出全双工实时语音模型 Qwen-Audio-3.1-Live", detail: "可以边说边听，处理插话、打断，并在对话中后台调用工具而不卡顿，已通过 WebSocket 接口开放。实时语音是智能体进入客服、车载和硬件的关键入口，全双工决定体验是否像真人通话。", meta: "QwenCloud 模型页 · 阿里云文档（11-30）" },
              { lead: "03", title: "Google 模型在 OpenRouter 的花费单日反超 Anthropic", detail: "11 月 29 日，Google 拿下两家合计花费的 51.5%，是 2026 年首次单日领先，增长主要来自 11 月 18 日上线的 Gemini 4 Neon。The New Stack 提醒这目前只是「一天」的领先，趋势仍待观察；但开发者付费流向是比榜单更硬的需求信号。", meta: "Yahoo Finance · The New Stack（11-30）" },
              { lead: "04", title: "Ai2 开源 Olmicro：5 个 2.7B 以下的混合架构小模型", detail: "参数 2.75 亿到 27 亿，80% 层为 Gated DeltaNet、20% 为全注意力，支持 64K 上下文，并公开训练数据、代码、评测和 1707 个中间 checkpoint；2.7B 版经 RL 后 MATH-500 达 77.3%。给学术界提供了可完整复现的低成本后训练底座。", meta: "Ai2 博客 · GitHub · Hugging Face" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Step 5 Preview: Advancing the Pareto Frontier", site: "StepFun", href: "https://www.stepfun.com/step-5-preview/" },
              { title: "stepfun-ai/Step-5-Preview", site: "GitHub", href: "https://github.com/stepfun-ai/Step-5-Preview" },
              { title: "Step 5 Preview Model Card", site: "NVIDIA NIM", href: "https://build.nvidia.com/stepfun-ai/step-5-preview/modelcard" },
              { title: "Qwen-Audio-3.1-Live", site: "QwenCloud", href: "https://www.qwencloud.com/models/qwen-audio-3.1-live" },
              { title: "Qwen-Audio-Live", site: "Alibaba Cloud 文档", href: "https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live" },
              { title: "Google overtakes Anthropic in AI model spending on popular AI model marketplace", site: "Yahoo Finance", date: "2026-11-30", href: "https://finance.yahoo.com/technology/article/google-overtakes-anthropic-in-ai-model-spending-on-popular-ai-model-marketplace-200451906.html" },
              { title: "Google overtook Anthropic in OpenRouter spend — for just one day", site: "The New Stack", href: "https://thenewstack.io/google-overtakes-anthropic-openrouter/" },
              { title: "Introducing Olmicro: Small, efficient hybrid models built in the open", site: "Ai2", href: "https://allenai.org/blog/olmicro" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "中国对部分腿式机器人相关物项实施出口管制", detail: "商务部、海关总署 11 月 30 日公告：达到重量、极端温度、通信、速度、续航、跳跃或攀爬等指标的腿式机器人，以及一体化关节、软件和相关技术，自 2026 年 12 月 29 日起出口须申领许可，理由是侦察、排爆等军民两用风险。机器人正式成为继稀土、无人机之后的新管制品类。", meta: "商务部公告 2026 年第 63 号 · 新华社英文（11-30）" },
              { lead: "02", title: "英伟达与四家伙伴在以色列部署 20 万张以上 GPU", detail: "Crusoe、Highrise AI、Nebius、SDS AI 将分期部署 Blackwell 与 Rubin GPU，到 2030 年合计超 20 万张；其中 SDS 计划 2029 年前达 10 万张，2027 年先上 30240 张 Rubin。主权算力正从中东海湾扩散到更多国家。", meta: "NVIDIA 新闻稿 · 美联社 · Times of Israel（11-30）" },
              { lead: "03", title: "欧盟成员国支持荷兰，反对美国 MATCH Act 管制 ASML 对华销售", detail: "该法案要求盟国对先进光刻设备实行全国性「推定拒绝」管制，否则美方可单方面施压；荷兰称其「不可接受」，欧方强调管制应「协商而非强加」。光刻机管制的跨大西洋分歧公开化。", meta: "POLITICO Europe · 南华早报 · 彭博（11-26 起）" },
              { lead: "04", title: "OpenAI 反诉苹果窃取商业秘密并向供应商施压", detail: "OpenAI 11 月 27 日在圣何塞联邦法院提起反诉，指一名员工在 OpenAI 短暂任职期间接触其未发布硬件方案后回到苹果，并称苹果不当施压供应链。AI 硬件之争从产品转到法庭。", meta: "路透社 · The Verge · TechCrunch（11-27 至 11-28，本期首次收录）" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "商务部 海关总署公告2026年第63号", site: "商务部", date: "2026-11-30", href: "https://www.mofcom.gov.cn/zfxxgk/gkml/art/2026/art_ab666c4987634b348266a49ced981fc8.html" },
              { title: "China to impose export controls on certain legged robot-related items", site: "Xinhua", href: "https://english.news.cn/20261130/9deceabc0eff45c7b768fa5a417642dd/c.html" },
              { title: "NVIDIA and Partners Power Israel’s AI Infrastructure Buildout", site: "NVIDIA Newsroom", href: "https://nvidianews.nvidia.com/news/nvidia-and-partners-power-israels-ai-infrastructure-buildout" },
              { title: "Nvidia and others unveil plans for AI factory build-out in Israel", site: "AP", href: "https://apnews.com/article/nvidia-israel-blackwell-ai-eb8da43ddb57206f53777f53a6b877fe" },
              { title: "EU rallies behind Dutch in opposing US chip export bill", site: "POLITICO Europe", href: "https://www.politico.eu/article/eu-countries-rally-behind-dutch-in-opposing-us-chip-export-bill/" },
              { title: "EU backs Netherlands in fight over US curbs on ASML’s China business", site: "SCMP", href: "https://www.scmp.com/news/china/diplomacy/article/3376345/agreed-not-imposed-eu-backs-netherlands-fight-over-us-curbs-asmls-china-business" },
              { title: "OpenAI countersues Apple for stealing trade secrets", site: "Reuters", date: "2026-11-27", href: "https://www.reuters.com/5f374b32b07b/technology/openai-countersues-apple-stealing-trade-secrets-ft-reports-2026-11-27/" },
              { title: "OpenAI countersues Apple for allegedly stealing trade secrets", site: "The Verge", href: "https://www.theverge.com/ai-artificial-intelligence/1046922/openai-apple-trade-secrets-countersuit" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "美国务院、国土安全部、USTR 联合警告：在华经营风险上升", detail: "联合通告称中国国务院新法令可能惩处遵守美方制裁与出口管制的企业、限制供应链转移和技术/数据/资本外流，并影响关键矿产与半导体知识产权，建议企业重新评估敞口。这是对美企的明确「去风险」信号。", meta: "美国国务院 · POLITICO · CNBC（11-30）" },
              { lead: "02", title: "乌克兰议员要求撤换美方和谈特使库什纳与威特科夫", detail: "议会外委会主席梅列日科等人称两人「用普京的眼光看乌克兰」，起因是库什纳称赞普京并把战争定性为欧俄代理人战争，欧洲多方也表达不满。美主导和谈的信任基础进一步动摇。", meta: "Kyiv Post · POLITICO Europe · 乌克兰真理报（11-28 起）" },
              { lead: "03", title: "乌军打击俄克拉斯诺达尔边疆区叶伊斯克机场", detail: "乌总参谋部称 11 月 29 日至 30 日夜间命中机库、油罐和守卫机场的「黄蜂」防空系统，战损仍在评估。乌方持续把打击纵深推向俄南部军事和能源设施。", meta: "Kyiv Post · Interfax-Ukraine · Ukrinform（11-30）" },
              { lead: "04", title: "尼日利亚反对派峰会结束，未就 2027 年共同候选人达成一致", detail: "阿蒂库、奥比、马金德等人在「民主联盟」名义下呼吁团结，公布产生共识候选人的七步计划，但未敲定人选。反对派能否合流，决定 2027 年能否挑战蒂努布连任。", meta: "Premium Times · Channels TV · Vanguard（11-30）" },
              { lead: "05", title: "欧盟 AI 特使向冯德莱恩提交《工业 AI 蓝图》", detail: "西门子董事长斯纳贝 11 月 30 日提交报告，提出到 2030 年的十个「改变格局」领域，覆盖医疗、交通、制造、国防航天、机器人、模型、算力与半导体等。这将成为欧盟下一阶段产业政策的参照。", meta: "欧盟委员会 · POLITICO Europe（11-30）" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "United States Warns of Heightened Risks for American Businesses Operating in China", site: "U.S. Department of State", href: "https://www.state.gov/releases/office-of-the-spokesman/2026/11/united-states-warns-of-heightened-risks-for-american-businesses-operating-in-china/" },
              { title: "Trump administration warns US companies that China has gotten riskier", site: "POLITICO", date: "2026-11-30", href: "https://www.politico.com/news/2026/11/30/trump-administration-china-warning-01185505" },
              { title: "Kushner Faces Backlash in Ukraine, Europe Over ‘Grandmaster’ Putin Praise", site: "Kyiv Post", href: "https://www.kyivpost.com/post/91477" },
              { title: "Politico: Ukraine wants Kushner replaced in US-led peace talks", site: "Ukrainska Pravda", date: "2026-11-28", href: "https://www.pravda.com.ua/eng/news/2026/11/28/8065099/" },
              { title: "Defense Forces strike Yeysk airfield in Krasnodar region", site: "Interfax-Ukraine", href: "https://en.interfax.com.ua/news/general/1244431.html" },
              { title: "Mum on common flagbearer, Coalition for Democracy end summit without detailed cooperation deals", site: "Premium Times", href: "https://www.premiumtimesng.com/news/headlines/929088-mum-on-common-flagbearer-coalition-for-democracy-end-summit-without-detailed-cooperation-deals.html" },
              { title: "Atiku, Obi, Makinde, Duke Call For Unity, Sacrifice At Opposition Coalition Summit", site: "Channels TV", href: "https://www.channelstv.com/2026/11/30/atiku-obi-makinde-duke-call-for-unity-sacrifice-at-opposition-coalition-summit-tell-tinubu-to-prepare-handover-notes/" },
              { title: "Industrial AI blueprint", site: "European Commission", href: "https://commission.europa.eu/topics/artificial-intelligence/industrial-ai-blueprint_en" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "洛杉矶郡立艺术博物馆获史上最大规模数字艺术捐赠", detail: "经 Mneme 基金会促成，LACMA 收入 80 位艺术家的 240 余件作品，估值超 800 万美元，时间跨度从 1960 年代计算机艺术到 NFT 时代，含 Keith Haring、Refik Anadol、Beeple 等人作品。数字艺术正被大馆系统性纳入艺术史叙事。", meta: "LACMA 新闻稿 · Newswire（LACMA 10 月首次公布，近日完成发布）" },
              { lead: "02", title: "AI 让论文投稿激增，审稿体系告急", detail: "计算机学者 Lemire 11 月 30 日撰文称其期刊投稿 11 月初达每周 112 篇，「写出一篇论文已不再是能力信号」；《Organization Science》报告 ChatGPT 之后投稿增 42%，Science 报道 2025 年平均要发 4.5 份邀请才得到一份审稿，是 2018 年的两倍。", meta: "Lemire 博客 · Organization Science · Science" },
              { lead: "03", title: "CD/DVD 光存储先驱 James T. Russell 去世，享年 95 岁", detail: "他 1960 年代在巴特尔研究所发明用光记录和读取数字信息的系统，相关专利为后来的 CD、DVD 铺路。一代数字媒介的源头人物谢幕。", meta: "Seattle Times · 维基百科（11-30）" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Landmark Gift of Digital Art Shapes the Future of Art and Technology at LACMA", site: "LACMA", href: "https://www.lacma.org/press/landmark-gift-digital-art-shapes-future-art-and-technology-lacma" },
              { title: "Mneme Foundation Leads Largest Digital Art Donation in History", site: "Newswire", href: "https://www.newswire.com/news/mneme-foundation-leads-largest-digital-art-donation-in-history-22911313" },
              { title: "Writing a paper is no longer a signal", site: "Daniel Lemire's blog", date: "2026-11-30", href: "https://lemire.me/blog/2026/11/30/writing-a-paper-is-no-longer-a-signal/" },
              { title: "More Versus Better: AI, Incentives, and the Emerging Crisis in Peer Review", site: "Organization Science", href: "https://pubsonline.informs.org/doi/full/10.1287/orsc.2026.ed.v37.n3" },
              { title: "Can AI help solve the peer-review crisis?", site: "Science", href: "https://www.science.org/content/article/can-ai-help-solve-peer-review-crisis-here-are-its-promises-and-pitfalls" },
              { title: "WA inventor who pioneered CD, DVD technology dies at 95", site: "The Seattle Times", href: "https://www.seattletimes.com/business/technology/wa-inventor-who-pioneered-cd-dvd-technology-dies-at-95/" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "《战锤 40K：战争黎明 4》指挥官版发售，口碑强劲", detail: "首发四个阵营与多条战役，标准版 12 月 3 日推出；Metacritic 媒体均分 82（20 篇评测），PC Gamer 称其「星际争霸 2 之后最好的 RTS」，批评集中在界面信息密度和超大规模战斗的性能。沉寂多年的 RTS 类型迎来一部重量级回归。", meta: "Metacritic · PC Gamer · GamesRadar+" },
              { lead: "02", title: "《荒野大镖客 2》Steam 同时在线创新高 105,033", detail: "11 月 29 日首次突破 10 万人，背景是 GTA VI 11 月 19 日仅登陆主机、尚无 PC 版，加上黑五折扣。R 星旧作吃到新作外溢，也侧面说明 PC 玩家对 GTA VI 移植的渴望。", meta: "PC Gamer · SteamDB · TechPowerUp" },
              { lead: "03", title: "心理恐怖新作《Am I Nima》首发三天 98% 好评", detail: "11 月 27 日发售，玩家扮演失忆的 Nima，在上锁房间里收集词语拼出回答，博取「母亲」信任；Steam 评价「好评如潮」。文字拼接的机制让小体量独立恐怖游戏成为本周黑马。", meta: "Steam 商店页 · Nerdly（11-30）" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Warhammer 40,000: Dawn of War IV Reviews", site: "Metacritic", href: "https://www.metacritic.com/game/warhammer-40000-dawn-of-war-iv/" },
              { title: "Dawn of War 4 review – The best RTS since StarCraft 2", site: "PC Gamer", href: "https://www.pcgamer.com/games/rts/warhammer-40-000-dawn-of-war-4-review/" },
              { title: "GTA 6 FOMO has given Red Dead Redemption 2 its highest Steam concurrent player count ever", site: "PC Gamer", href: "https://www.pcgamer.com/games/grand-theft-auto/gta-6-fomo-has-given-red-dead-redemption-2-its-highest-steam-concurrent-player-count-ever/" },
              { title: "Red Dead Redemption 2 Steam Charts", site: "SteamDB", href: "https://steamdb.info/app/1174180/charts/" },
              { title: "Am I Nima collects 98% positive Steam reviews in its first three days", site: "Nerdly", date: "2026-11-30", href: "https://www.nerdly.co.uk/2026/11/30/am-i-nima-collects-98-positive-steam-reviews-in-its-first-three-days/" },
              { title: "Am I Nima", site: "Steam", href: "https://store.steampowered.com/app/3224600/Am_I_Nima/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：RL 后训练的 Rollout ⇄ Trainer 权重同步与调度" id="learn" caption="后训练 / RL Infra 链路 · 本期所有耗时数字均为示意，仅用于建立直觉">
          <Section heading="① 在链路中的位置与核心瓶颈">
            <Steps
              steps={[
                { title: "Rollout", detail: "推理引擎（vLLM/SGLang）用当前权重 w_k 对一批提示生成回答——决定数据。" },
                { title: "打分", detail: "奖励模型或规则校验器给每条回答打分；参考模型算 KL 所需的 logprob。" },
                { title: "训练", detail: "Trainer（FSDP/Megatron）算优势与梯度，更新得到 w_{k+1}。" },
                { title: "权重回传（本期主角）", detail: "把 w_{k+1} 从训练布局送进推理引擎，下一轮才能用新策略生成。" },
              ]}
            />
            <Text>
              瓶颈不在算力本身，而在两个「等」：生成端的长尾让训练端干等，权重回传又让生成端干等。轨迹只有几 MB，权重却是几十到上百 GB，且两侧切分方式不同，需要先重分片。
            </Text>
          </Section>

          <Section heading="② 底层机制：两种放置方式" caption="切换查看数据与权重怎样流动">
            <Segmented value={arch} onChange={setArch} options={[{ value: "colo", label: "共置（verl HybridEngine）" }, { value: "disagg", label: "分离（OpenRLHF / AReaL）" }]} />
            {renderArch(theme, arch)}
            <Table
              columns={["环节", "张量/数据怎样流转"]}
              rows={[
                ["1. 收集", "训练端每个 rank 持有参数分片（FSDP 按扁平块切、Megatron 按 TP×PP 切）；按层逐个 all-gather 或直接按目标布局切片"],
                ["2. 重分片", "转成推理端布局（如 TP=8 的列/行切分，QKV、gate/up 需合并或拆分），可顺手转 FP8"],
                ["3. 传输", "共置：CUDA IPC 句柄零拷贝交给推理进程；分离：按桶走 NCCL 广播到所有推理副本"],
                ["4. 加载", "推理引擎 load_weights 原地覆盖；旧版本算出的前缀/KV 缓存失效，必须清空"],
                ["5. 恢复", "生成继续；共置模式下训练端把优化器状态 offload，推理端从 sleep 唤醒、重新分配 KV 显存"],
              ]}
            />
          </Section>

          <Section heading="③ 交互：一步 RL 的时间线（前后对比）" caption="示意配置：生成主体 25 s + 长尾 20 s，训练 25 s，权重同步 2 s；共置时全部卡一起生成/训练所以单段更短，但多了约 4 s 的角色切换">
            <Segmented value={mode} onChange={setMode} options={[{ value: "colo", label: "共置·同步" }, { value: "sync", label: "分离·同步" }, { value: "async", label: "分离·异步（落后 1 步）" }]} />
            {renderTimeline(theme, mode)}
          </Section>

          <Section heading="④ 量化直觉：一次权重同步要多久" caption="示意：只算 BF16 权重传输 + 0.8 s 固定加载开销，忽略重分片计算与拥塞">
            <Segmented value={model} onChange={setModel} options={[{ value: "7B", label: "7B（14 GB）" }, { value: "32B", label: "32B（64 GB）" }, { value: "70B", label: "70B（140 GB）" }]} />
            <Segmented value={path} onChange={setPath} options={[{ value: "ipc", label: "共置 IPC" }, { value: "ib", label: "分离 8 路并行" }, { value: "naive", label: "汇总后单路" }]} />
            {renderSync(theme, model, path)}
            <Text>{PATH_NAME[path]}</Text>
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <Table
              columns={["方案", "代价", "适用"]}
              rows={[
                ["共置·同步", "生成与训练串行，长尾时整组卡低效；offload/onload 与显存碎片带来切换开销；推理和训练的并行度被迫绑在同一批卡上", "中小规模、追求严格 on-policy 与简单部署"],
                ["分离·同步", "两池轮流空等；要调 Rollout:Trainer 卡数比例；每步跨网搬整份权重", "生成和训练需要不同硬件或并行策略时的过渡方案"],
                ["分离·异步", "数据落后 1~k 步，需重要性采样/截断修正并设陈旧度上限；可中断生成会让一条轨迹混两个版本", "长推理链、长尾严重的大规模推理型 RL"],
                ["共同坑", "推理引擎与训练框架数值不一致：训练端通常重算 logprob；FP8 推理 + BF16 训练会放大偏差", "所有方案"],
              ]}
            />
          </Section>

          <Section heading="延伸阅读（一手论文与开源项目）">
            <LinkCards
              numbered
              links={[
                { title: "HybridFlow: A Flexible and Efficient RLHF Framework（verl 论文，含 3D-HybridEngine 重分片）", site: "arXiv 2409.19256 / EuroSys 2025", href: "https://arxiv.org/abs/2409.19256" },
                { title: "verl：开源 RL 训练库", site: "GitHub", href: "https://github.com/verl-project/verl/" },
                { title: "OpenRLHF 架构：Ray + vLLM 分离部署与 NCCL 权重同步", site: "OpenRLHF Docs", href: "https://openrlhf.readthedocs.io/en/latest/architecture.html" },
                { title: "AReaL: A Large-Scale Asynchronous RL System for Language Reasoning（陈旧度控制 + 可中断生成）", site: "arXiv 2505.24298 / NeurIPS 2025", href: "https://arxiv.org/abs/2505.24298" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      <Section heading="专业名词讲解表" id="glossary" caption="按类别筛选：RL 概念 / 系统实现 / 今日新闻">
        <Segmented value={glossCat} onChange={setGlossCat} options={[{ value: "all", label: "全部" }, { value: "rl", label: "RL 概念" }, { value: "sys", label: "系统实现" }, { value: "news", label: "今日新闻" }]} />
        <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
      </Section>
    </Page>
  );
}
