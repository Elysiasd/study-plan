import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Bars, ProsCons,
  useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type GroupView = "tp" | "dp" | "pp";
type Order = "tdp" | "tpd";
type GlossCat = "all" | "p3d" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

const TP = 2, DP = 4, PP = 2;

function decode(rank: number, order: Order) {
  if (order === "tdp") {
    const tp = rank % TP;
    const dp = Math.floor(rank / TP) % DP;
    const pp = Math.floor(rank / (TP * DP));
    return { tp, dp, pp };
  }
  const tp = rank % TP;
  const pp = Math.floor(rank / TP) % PP;
  const dp = Math.floor(rank / (TP * PP));
  return { tp, dp, pp };
}

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function arrow(theme: Theme, x1: number, x2: number, y: number) {
  return (
    <g>
      <line x1={x1} y1={y} x2={x2 - 5} y2={y} stroke={theme.text.tertiary} strokeWidth={1.2} />
      <path d={"M" + (x2 - 5) + " " + (y - 5) + " l5 5 l-5 5"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
    </g>
  );
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "数据并行 DP", s: "切 batch，各副本算不同数据", k: 1 },
    { t: "张量并行 TP", s: "切一层内部的矩阵", k: 0 },
    { t: "流水线并行 PP", s: "按层切成多个阶段", k: 2 },
    { t: "3D 并行", s: "三者相乘 = 总卡数", k: 4 },
    { t: "Rank 映射", s: "决定每类通信组落在哪条链路", k: 4 },
  ];
  const w = 128, gap = 18, x0 = 14;
  return (
    <svg width="100%" viewBox="0 0 720 262" role="img" aria-label="3D 并行把数据并行、张量并行、流水线并行组合起来，再由 rank 映射决定各类通信组落在节点内还是跨节点">
      {txt(theme, 16, 22, "分布式训练链路：三种切法组合成 3D 并行，rank 映射决定通信走哪条链路", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = x0 + i * (w + gap);
        const hot = i >= 3;
        return (
          <g key={b.t}>
            <rect x={x} y={48} width={w} height={74} rx={10} fill={hot ? c[0] : c[b.k]} fillOpacity={hot ? 0.28 : 0.14}
              stroke={hot ? c[0] : c[b.k]} strokeWidth={hot ? 1.8 : 1.2} />
            {txt(theme, x + w / 2, 76, b.t, 13, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 98, b.s, 10.5, "middle")}
            {i < boxes.length - 1 ? arrow(theme, x + w + 2, x + w + gap - 2, 85) : null}
          </g>
        );
      })}
      <rect x={40} y={156} width={640} height={90} rx={10} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
      {txt(theme, 360, 180, "核心瓶颈：通信带宽分层", 13, "middle", theme.text.primary)}
      {txt(theme, 360, 203, "节点内 NVLink 带宽远高于跨节点的 InfiniBand / RoCE；同一套并行配置，映射不同，通信量落在哪一层就不同", 11.8, "middle")}
      {txt(theme, 360, 225, "Megatron 论文指出，张量与流水线并行组合不当，即使节点间链路很快，吞吐也可能低至约一半", 11.8, "middle")}
      <line x1={640} y1={124} x2={640} y2={154} stroke={theme.text.tertiary} strokeWidth={1.2} strokeDasharray="3 3" />
    </svg>
  );
}

// ---------- ② 机制：rank 编号公式 ----------
function renderFormula(theme: Theme, order: Order) {
  const c = theme.dataviz.categorical;
  const tdp = order === "tdp";
  const formula = tdp
    ? "global_rank = tp_rank + dp_rank × TP + pp_rank × TP × DP"
    : "global_rank = tp_rank + pp_rank × TP + dp_rank × TP × PP";
  const strides = tdp
    ? [{ n: "TP", s: "步长 1（相邻 rank）", k: 0 }, { n: "DP", s: "步长 TP = 2", k: 1 }, { n: "PP", s: "步长 TP × DP = 8", k: 2 }]
    : [{ n: "TP", s: "步长 1（相邻 rank）", k: 0 }, { n: "PP", s: "步长 TP = 2", k: 2 }, { n: "DP", s: "步长 TP × PP = 4", k: 1 }];
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="rank 编号公式：排在前面的并行维度步长最小，对应的通信组由相邻或相近的 rank 组成">
      {txt(theme, 16, 22, "rank 编号规则（Megatron-LM parallel_state.py 中的写法，按示意配置 TP=2、DP=4、PP=2 代入）", 13.5, "start", theme.text.primary)}
      <rect x={16} y={40} width={688} height={46} rx={9} fill={c[0]} fillOpacity={0.1} stroke={c[0]} strokeWidth={1.2} />
      {txt(theme, 360, 69, formula, 15, "middle", theme.text.primary)}
      {strides.map((s, i) => {
        const x = 16 + i * 232;
        return (
          <g key={s.n}>
            <rect x={x} y={104} width={220} height={58} rx={9} fill={c[s.k]} fillOpacity={0.16} stroke={c[s.k]} strokeWidth={1.2} />
            {txt(theme, x + 110, 128, s.n + " 组内相邻成员", 12.5, "middle", theme.text.primary)}
            {txt(theme, x + 110, 149, s.s, 12, "middle")}
          </g>
        );
      })}
      {txt(theme, 16, 186, "规律：写在顺序前面的维度变化最快，它的通信组由相邻 rank 组成；写在最后的维度步长最大，成员被拉得很开。", 12)}
    </svg>
  );
}

// ---------- ③ 交互：rank 映射 ----------
function renderMap(theme: Theme, order: Order, view: GroupView) {
  const c = theme.dataviz.categorical;
  const cw = 76, ch = 62, x0 = 86, y0 = 56;
  const nodeSize = 8;
  const groupKey = (r: number) => {
    const d = decode(r, order);
    if (view === "tp") return d.dp + d.pp * DP;
    if (view === "dp") return d.tp + d.pp * TP;
    return d.tp + d.dp * TP;
  };
  const palette = [c[0], c[1], c[2], theme.dataviz.other ?? c[0]];
  const cells = [];
  for (let r = 0; r < 16; r++) {
    const node = Math.floor(r / nodeSize);
    const col = r % nodeSize;
    const x = x0 + col * cw + node * 14;
    const y = y0;
    const g = groupKey(r);
    const d = decode(r, order);
    const fill = palette[g % palette.length];
    const hatch = g >= palette.length;
    cells.push(
      <g key={r}>
        <rect x={x} y={y} width={cw - 6} height={ch} rx={7} fill={fill} fillOpacity={hatch ? 0.08 : 0.24} stroke={fill} strokeWidth={1.3}
          strokeDasharray={hatch ? "4 3" : undefined} />
        {txt(theme, x + (cw - 6) / 2, y + 22, "rank " + r, 12.5, "middle", theme.text.primary)}
        {txt(theme, x + (cw - 6) / 2, y + 40, "t" + d.tp + " d" + d.dp + " p" + d.pp, 11, "middle")}
        {txt(theme, x + (cw - 6) / 2, y + 55, "组 " + (g + 1), 10.5, "middle")}
      </g>
    );
  }
  const nodes = [0, 1].map((n) => {
    const x = x0 + n * (nodeSize * cw + 14) - 6;
    return (
      <g key={"n" + n}>
        <rect x={x} y={y0 - 12} width={nodeSize * cw + 2} height={ch + 22} rx={10} fill="none" stroke={theme.border.strong} strokeWidth={1.2} />
        {txt(theme, x + (nodeSize * cw) / 2, y0 + ch + 28, "节点 " + (n + 1) + "（rank " + n * 8 + "–" + (n * 8 + 7) + "，节点内 NVLink）", 12, "middle", theme.text.primary)}
      </g>
    );
  });

  // cross-node count for current view
  let cross = 0, total = 0;
  const groups = new Map<number, number[]>();
  for (let r = 0; r < 16; r++) {
    const g = groupKey(r);
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  groups.forEach((members) => {
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
      total++;
      if (Math.floor(members[i] / 8) !== Math.floor(members[j] / 8)) cross++;
    }
  });
  const viewName = view === "tp" ? "张量并行组" : view === "dp" ? "数据并行组" : "流水线相邻阶段";
  const note = view === "tp"
    ? "TP 每层前向、反向各有 All-Reduce，通信最频繁、量也大，必须留在节点内：两种顺序下 TP 组都是相邻的两个 rank。"
    : view === "dp"
      ? "DP 每步同步一次梯度（或配合 ZeRO 分片），频率低于 TP；跨节点可以接受，但仍希望尽量少跨。"
      : "PP 只在相邻阶段之间点对点传激活和梯度，单次量较小；跨节点的代价相对可控。";

  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label={"16 张卡、两个节点的示意映射，当前高亮" + viewName}>
      {txt(theme, 16, 22, "示意配置：16 张卡，每节点 8 卡；TP=2、DP=4、PP=2。格子第二行是该 rank 的 (tp, dp, pp) 坐标", 13.5, "start", theme.text.primary)}
      {txt(theme, 16, 42, "同色（或同为虚线）的格子属于同一个" + viewName, 12)}
      {nodes}
      {cells}
      <rect x={16} y={196} width={688} height={120} rx={9} fill="none" stroke={theme.border.default} />
      {txt(theme, 32, 222, viewName + "：共 " + groups.size + " 组，组内成员两两之间有 " + total + " 对，其中 " + cross + " 对跨节点。", 13, "start", theme.text.primary)}
      {txt(theme, 32, 248, note, 12)}
      {txt(theme, 32, 272, order === "tdp" ? "当前顺序 tp-dp-pp：PP 放在最后，步长 8，正好让相邻流水线阶段分处两个节点。" : "当前顺序 tp-pp-dp：PP 放在 DP 前面，相邻流水线阶段落在同一节点内。", 12)}
      {txt(theme, 32, 296, "「跨节点对数」只是示意统计，用来比较映射，不代表实际通信量。", 11.5)}
    </svg>
  );
}

// ---------- 跨节点对比 ----------
function crossStats(order: Order) {
  const res: Record<GroupView, number> = { tp: 0, dp: 0, pp: 0 };
  (["tp", "dp", "pp"] as GroupView[]).forEach((view) => {
    const groups = new Map<number, number[]>();
    for (let r = 0; r < 16; r++) {
      const d = decode(r, order);
      const g = view === "tp" ? d.dp + d.pp * DP : view === "dp" ? d.tp + d.pp * TP : d.tp + d.dp * TP;
      groups.set(g, [...(groups.get(g) ?? []), r]);
    }
    let cross = 0;
    groups.forEach((m) => {
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) if (Math.floor(m[i] / 8) !== Math.floor(m[j] / 8)) cross++;
    });
    res[view] = cross;
  });
  return res;
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [order, setOrder] = useState<Order>("tdp");
  const [view, setView] = useState<GroupView>("pp");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;
  const a = crossStats("tdp");
  const b = crossStats("tpd");

  const glossary: GlossRow[] = [
    { cat: "p3d", term: "3D 并行（PTD-P）", meaning: "同时使用流水线并行、张量并行和数据并行来训练一个大模型。", why: "让模型既能放进多卡显存，又能用上千张卡提高吞吐。" },
    { cat: "p3d", term: "数据并行 DP", meaning: "每组卡保存一份完整模型（或分片），各自处理不同的数据，再同步梯度。", why: "扩大总 batch；同步频率是每步一次。" },
    { cat: "p3d", term: "张量并行 TP", meaning: "把一层里的矩阵按行或列切开，分给多张卡一起算。", why: "每层都要通信，通常限制在一个节点内。" },
    { cat: "p3d", term: "流水线并行 PP", meaning: "把模型按层切成多个阶段，放在不同的卡上，数据像流水线一样依次经过。", why: "跨节点扩展模型规模；代价是流水线气泡。" },
    { cat: "p3d", term: "Rank / 全局编号", meaning: "分布式训练中每张卡（进程）的唯一编号。", why: "编号方式决定哪些 rank 组成同一个通信组。" },
    { cat: "p3d", term: "进程组（Process Group）", meaning: "一组需要互相通信的 rank，例如一个 TP 组或 DP 组。", why: "集合通信只在组内进行，组的成员分布决定通信走节点内还是跨节点链路。" },
    { cat: "p3d", term: "Rank 顺序（order）", meaning: "Megatron 中指定各并行维度在编号中排列先后的字符串，如 tp-dp-pp。", why: "改变它会改变 DP、PP 通信组的成员分布。" },
    { cat: "p3d", term: "步长（stride）", meaning: "同一通信组中相邻成员在全局编号上的间隔。", why: "步长越大，成员越可能分散到不同节点。" },
    { cat: "p3d", term: "NVLink", meaning: "同一服务器内 GPU 之间的高速互联。", why: "承载频繁、量大的 TP 通信。" },
    { cat: "p3d", term: "InfiniBand / RoCE", meaning: "服务器之间常用的高速网络。", why: "承载跨节点的 DP、PP 等通信，带宽低于 NVLink。" },
    { cat: "p3d", term: "Scatter/Gather 优化", meaning: "流水线跨节点传输时，先把张量切块分给各 TP rank 分别发送，到对端再在节点内 All-Gather 拼回。", why: "TP 各 rank 之间的激活是重复的，这样可减少跨节点重复传输，并利用节点上的多张网卡。" },
    { cat: "p3d", term: "Microbatch（微批次）", meaning: "把一个 batch 再切成的小块，流水线并行用它来填满各个阶段。", why: "微批次越多，流水线气泡占比越小。" },
    { cat: "news", term: "扩展黎曼假设（ERH）", meaning: "关于一类 ζ 函数零点分布的猜想，是黎曼假设的推广。", why: "OpenAI 发布的数学手稿之一，数学家对其证明风格提出讨论。" },
    { cat: "news", term: "Lean 形式化", meaning: "用证明助手把证明写成机器可逐步检查的代码。", why: "MIT 数学家的检查显示相关 Lean 证明通过测试，但与论文陈述是否一致仍需人工判断。" },
    { cat: "news", term: "随机数种子（seed）", meaning: "伪随机数生成器的初始值，相同生成器和种子会产生相同序列。", why: "Blacklight 用它比对论文数据是否可由随机数生成器复现。" },
    { cat: "news", term: "Host Agent（RDAgent）", meaning: "管理 Azure 存储服务器的宿主机代理程序。", why: "微软称其异常终止或无法启动，导致部分存储服务器不可用。" },
    { cat: "news", term: "TLS 证书序列号", meaning: "证书颁发机构给每张证书分配的编号，规范要求其不可预测。", why: "日本 Secom 相关 CA 的序列号可预测，约 14.3 万张有效证书需撤销更换。" },
    { cat: "news", term: "Major（特锦赛）", meaning: "《CS2》官方最高级别的大赛。", why: "FURIA 在新加坡 Major 决赛中夺冠。" },
    { cat: "news", term: "Source port（源码移植版）", meaning: "基于公开游戏源码改进的引擎版本。", why: "GZDoom 是知名的 Doom 源码移植版，其 GitHub 仓库已被归档。" },
  ];
  const glossRows = glossary.filter((g) => gloss === "all" || g.cat === gloss);

  return (
    <Page
      title="每日资讯 · 2026-12-14"
      summary="整理北京时间 12 月 13 日上午至 12 月 14 日上午约 24 小时内五个领域的要闻，并用链路图、编号公式和可切换的 rank 映射图，讲解分布式训练中的 3D 并行与进程组映射。"
      width="wide"
      lang="zh-Hans"
    >
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "全部" },
          { value: "ai", label: "人工智能" },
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
            { label: "AI 每日一学：3D 并行", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "数学教授评 OpenAI 扩展黎曼假设证明；AI 筛查发现 500 篇论文数据可由随机数复现；Anthropic 近 49 万人调查；微软总裁呼吁国会加快 AI 监管", "AI 数学成果的可理解性受关注；科研诚信与 AI 依赖问题升温"],
              ["科技", "Azure 存储故障波及十余项服务；日本多家 CA 约 14.3 万张有效证书需撤销；七家国产大模型加速适配昇腾；甘肃会宁 5.8 级地震", "云基础设施可靠性、证书合规与国产算力生态"],
              ["政治", "习近平抵达迈阿密出席 G20 峰会并会见欧盟领导人；中美 AI 对话据报停滞；伊朗称击落美军 MQ-9；以色列新政府面临对峙抗议", "G20 期间的大国互动；地区冲突与以色列政局"],
              ["人文", "加拿大前总理保罗·马丁去世；李·梅杰斯去世；首届青藤学术提名展亮相中国美术馆；审判日本战犯专题展开展", "公共人物离世与历史、艺术展览"],
              ["游戏", "FURIA 首夺 CS2 Major 冠军；《EVE Online》数据泄露；《白银之城》全球公测；GZDoom 仓库被归档", "电竞格局、玩家数据安全与游戏社区生态变化"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "数学教授评 OpenAI 扩展黎曼假设证明：「像超人类 AI 营造的迷幻梦境」", detail: "阿比舍克·萨哈认为，这篇约 150 页的证明依赖另外两篇 AI 生成的论文，与人类数论传统差异很大；报道同时提到，MIT 数学家安德鲁·萨瑟兰检查后称相关 Lean 证明通过了测试，但 Lean 陈述是否与论文主张一致是另一个问题。为什么重要：昨日报道之后，讨论焦点转向 AI 证明能否被人理解。", meta: "The Decoder · 2026-12-13" },
              { lead: "02", title: "AI 筛查发现 500 篇论文的数据可由随机数生成器复现", detail: "科研诚信初创公司 Blacklight 12 月 10 日发布调查，筛查了逾百万篇论文的源数据，发现 500 篇论文中作为实测数据呈现的数值与常见随机数生成器的输出一致；Blacklight 也说明，这不一定意味着蓄意造假。为什么重要：AI 既可能降低伪造门槛，也能用于大规模审查文献。", meta: "Blacklight · IT之家 · 12-10 发布，12-14 报道" },
              { lead: "03", title: "Anthropic 调查：许多用户担心失去独立思考能力", detail: "调查覆盖 180 个国家的 490,074 名 Claude 用户，其中 215,038 人主动提到对 AI 的依赖问题；这部分人中 62% 表示已在自己或他人身上看到过度依赖的迹象。为什么重要：用户对 AI 依赖的担忧成为公开讨论的议题。", meta: "Anthropic · The Decoder · IT之家 · 2026-12-13" },
              { lead: "04", title: "微软总裁布拉德·史密斯呼吁美国国会加快 AI 监管", detail: "他在福克斯新闻节目中表示需要建立法律护栏，并称网络攻击激增形成「完美风暴」，新一届国会应加快步伐。为什么重要：大型科技公司高管公开推动联邦层面的 AI 监管。", meta: "Bloomberg · IT之家 · 2026-12-13/14" },
              { lead: "05", title: "陶哲轩谈 AI 冲击：人类不再是「智力宇宙的中心」", detail: "他在接受布莱恩·格林采访时称，人类正处于认知领域「哥白尼式革命」的开端；此前他在国会表示，瓶颈已从解决问题转向理解解决方案。为什么重要：顶尖数学家对 AI 改变科研方式的判断。", meta: "IT之家 · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "数学教授评 OpenAI 扩展黎曼假设证明", href: "https://the-decoder.com/math-professor-calls-openais-new-extended-riemann-hypothesis-proof-a-psychedelic-dream-conjured-up-by-a-superhuman-ai/", site: "The Decoder" },
              { title: "Hundreds of papers report randomly generated numbers as data", href: "https://blacklight.science/posts/papers-report-rng-data", site: "Blacklight" },
              { title: "AI 筛查发现 500 篇论文涉嫌使用随机数冒充实验数据", href: "https://www.ithome.com/1/041/280.htm", site: "IT之家" },
              { title: "Anthropic 调查分析", href: "https://institute.anthropic.com/your-thoughts-on-ai/analysis/", site: "Anthropic" },
              { title: "People worry they'll forget how to think for themselves", href: "https://the-decoder.com/people-worry-theyll-forget-how-to-think-for-themselves-anthropic-survey-finds/", site: "The Decoder" },
              { title: "微软总裁呼吁国会加快 AI 监管", href: "https://www.ithome.com/1/041/278.htm", site: "IT之家" },
              { title: "陶哲轩谈 AI 冲击", href: "https://www.ithome.com/1/041/269.htm", site: "IT之家" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "Azure 存储故障导致十余项 Azure 服务出现不可用", detail: "微软称 12 月 13 日约 17:30 UTC（北京时间 14 日 01:30）起，部分 Azure 存储基础设施出现问题；The Register 报道受影响服务包括 Azure SQL、Cosmos DB、Key Vault、虚拟机等，除中国以外的 Azure 区域均受波及。微软初步分析认为与 Host Agent 异常有关，可能源于近期软件或配置变更，未发现网络安全事件迹象。为什么重要：大型云平台的一次故障会连带影响大量上层服务。", meta: "The Register · 2026-12-13" },
              { lead: "02", title: "日本多家 CA 因证书序列号可预测，约 14.3 万张仍有效的证书需撤销", detail: "Secom Trust Systems 运营的相关中级 CA 共涉及自 2018 年 3 月以来签发的 1,009,949 张证书，其中截至 11 月 30 日仍有效的有 143,179 张，计划 12 月 19 日前完成撤销；事件被定性为合规缺陷，而非私钥泄露。为什么重要：未及时更换的网站可能出现浏览器警告或 HTTPS 连接中断。", meta: "IT之家 · 2026-12-13" },
              { lead: "03", title: "七家国产大模型加速适配华为昇腾，真实流量部署仍是下一关", detail: "第一财经梳理，DeepSeek、MiniMax、Kimi、阿里千问、智谱 GLM、阶跃星辰等披露了昇腾适配进展；华为表示昇腾将拥抱 Triton、PyTorch、vLLM 等开源社区。为什么重要：国产算力从芯片出货走向软件生态与生产部署。", meta: "第一财经（新浪转载）· 2026-12-13" },
              { lead: "04", title: "甘肃白银市会宁县发生 5.8 级地震", detail: "中国地震台网正式测定：12 月 14 日 05 时 13 分发生 5.8 级地震，震源深度 10 公里；中国地震局启动三级应急响应。为什么重要：西部地震带的较强地震，救援与震情受到关注。", meta: "新华社 · 中新网 · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Microsoft has broken its own cloud again", href: "https://www.theregister.com/off-prem/2026/12/13/microsoft-has-broken-its-own-cloud-again-this-time-azure-storage-and-a-dozen-downstream-services/5316267", site: "The Register" },
              { title: "日本证书序列号缺陷，约 14.3 万张证书将被撤销", href: "https://www.ithome.com/1/041/227.htm", site: "IT之家" },
              { title: "七家国产大模型加速「跑通」昇腾", href: "https://finance.sina.com.cn/roll/2026-12-13/doc-inkcyipk4627076.shtml", site: "新浪财经（第一财经）" },
              { title: "新华社快讯：甘肃会宁 5.8 级地震", href: "https://www.xinhuanet.com/20261214/3625ec52ad2640a2b61d08160aee7d8c/c.html", site: "新华网" },
              { title: "会宁 5.8 级地震，中国地震局启动三级应急响应", href: "https://www.chinanews.com.cn/sh/2026/12-14/10748067.shtml", site: "中新网" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "习近平抵达迈阿密，出席二十国集团领导人第二十一次峰会", detail: "新华社报道，当地时间 12 月 13 日上午，习近平乘专机抵达迈阿密，应美国总统特朗普邀请出席 G20 峰会。为什么重要：峰会期间的中美元首互动备受关注。", meta: "新华社 · 2026-12-13（当地）" },
              { lead: "02", title: "习近平在迈阿密会见欧洲理事会主席科斯塔和欧盟委员会主席冯德莱恩", detail: "新华社快讯：当地时间 13 日，习近平在美国迈阿密会见科斯塔和冯德莱恩。为什么重要：G20 场合的中欧高层接触。", meta: "新华社 · 2026-12-14" },
              { lead: "03", title: "中美元首会晤在即，两国 AI 对话据报陷入停滞", detail: "《金融时报》援引知情人士报道，原定在峰会期间举行的正式 AI 对话陷入停滞；报道称美国限制远程使用先进芯片的新规等因素增加了阻碍。为什么重要：AI 与芯片是中美关系中的关键议题。", meta: "金融时报（联合早报转述）· 2026-12-13" },
              { lead: "04", title: "伊朗称击落一架美军 MQ-9 无人机", detail: "中新网援引伊朗媒体报道，伊朗军队称一架美军 MQ-9 在霍尔木兹海峡以东空域被击落；另据央视援引伊朗革命卫队声明，13 日晚击落的一架 MQ-9 是在布什尔南部被击落。双方说法的地点表述不同，目前为伊方单方面说法。为什么重要：美伊对峙中的军事摩擦。", meta: "中新网 · 央视（新浪转载）· 2026-12-13/14" },
              { lead: "05", title: "以色列新政府面临对峙抗议，警方逮捕 16 人", detail: "耶路撒冷邮报报道，12 日晚特拉维夫出现支持内塔尼亚胡的抗议和数十米外支持新政府的集会；部分抗议者进入阿亚隆高速公路，警方逮捕 16 人。为什么重要：艾森科特政府就任后以色列国内对立持续。", meta: "The Jerusalem Post · 2026-12-12/13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "习近平抵达迈阿密出席 G20 峰会", href: "http://www.news.cn/politics/leaders/20261214/f53af74a6f334c7aa077f1d8d4bfba32/c.html", site: "新华网" },
              { title: "习近平会见科斯塔和冯德莱恩", href: "https://www.news.cn/world/20261214/f5b57997299a4057adb6d940d7874504/c.html", site: "新华网" },
              { title: "中美元首会晤在即 两国 AI 对话据报陷入停滞", href: "https://www.zaobao.com.sg/news/china/story20261213-10149029", site: "联合早报" },
              { title: "伊朗军队宣布击落一架美军 MQ-9 无人机", href: "https://www.chinanews.com.cn/gj/2026/12-14/10748064.shtml", site: "中新网" },
              { title: "Netanyahu's camp protests at Kaplan", href: "https://www.jpost.com/israel-news/politics-and-diplomacy/article-917951", site: "The Jerusalem Post" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "加拿大前总理保罗·马丁去世，享年 88 岁", detail: "家人发表声明确认；马丁 2003 年至 2006 年任总理，此前任财长时推动消除联邦赤字。为什么重要：加拿大政坛重要人物离世。", meta: "BBC · 2026-12-13" },
              { lead: "02", title: "《无敌金刚》《亡命天涯路》主演李·梅杰斯去世，享年 87 岁", detail: "NPR 报道了这位美国演员去世的消息。为什么重要：上世纪七八十年代美国电视剧的代表人物。", meta: "NPR · 2026-12-13" },
              { lead: "03", title: "首届青藤学术提名展亮相中国美术馆", detail: "「心之行——中国艺术研究院首届青藤学术提名展」12 日在中国美术馆开幕，展出院藏 24 件历史作品与 71 件当代作品，展期至 12 月 19 日。为什么重要：梳理写意绘画文脉并展示当代创作。", meta: "中新网（新浪转载）· 2026-12-13" },
              { lead: "04", title: "「正义昭昭——审判日本战犯专题展」在中国人民抗日战争纪念馆开幕", detail: "12 月 13 日国家公祭日当天开幕，展出 160 余张历史图片和 15 件（套）文物，展期至 12 月 31 日。为什么重要：以展览形式呈现战后对日本战犯的审判历史。", meta: "中新社（新浪转载）· 2026-12-13" },
              { lead: "05", title: "2026 贺岁档电影总票房破 7 亿，《复仇者联盟 5》暂时领跑", detail: "据猫眼专业版，2026 年度电影总票房已突破 329 亿元。为什么重要：年末档电影市场的最新数据。", meta: "IT之家 · 2026-12-14" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Canada's former Prime Minister Paul Martin dies aged 88", href: "https://www.bbc.co.uk/news/articles/cwj3kdx61ln8o", site: "BBC" },
              { title: "Lee Majors dies（NPR）", href: "https://www.npr.org/2026/12/13/nx-s1-105577/lee-majors-six-million-dollar-man-actor-died", site: "NPR" },
              { title: "首届青藤学术提名展亮相中国美术馆", href: "https://cj.sina.com.cn/article/norm_detail?url=https%3A%2F%2Ffinance.sina.com.cn%2Froll%2F2026-12-13%2Fdoc-inkcyyma4474174.shtml", site: "新浪（中新网稿）" },
              { title: "审判日本战犯专题展开展", href: "https://cj.sina.com.cn/article/norm_detail?url=https%3A%2F%2Ffinance.sina.com.cn%2Froll%2F2026-12-13%2Fdoc-inkcyuce4513128.shtml", site: "新浪（中新社稿）" },
              { title: "贺岁档总票房破 7 亿", href: "https://www.ithome.com/1/041/279.htm", site: "IT之家" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "FURIA 在《CS2》PGL 新加坡 Major 决赛 3:1 击败 NAVI，队史首夺 Major 冠军", detail: "HLTV 报道，molodoy 当选赛事 MVP；FalleN 再次夺得 Major，距其上一次 Major 冠军已过去 3,808 天。为什么重要：巴西战队首次拿下 Major。", meta: "HLTV · IT之家 · 2026-12-13" },
              { lead: "02", title: "《EVE Online》确认数据泄露，部分账号的角色与玩家真实身份可被关联", detail: "开发商 Fenris Creations 称，第三方 12 月 5 日获取登录服务的内部凭证并批量收集账号信息；多数账号的邮箱、用户名和角色名被泄露，部分账号还包括姓名和出生日期，密码和支付信息未受影响。为什么重要：在 EVE 中，角色背后是谁本身就是敏感信息。", meta: "EVE Online 官方 · Eurogamer · 12-11 公告，12-13 报道" },
              { lead: "03", title: "乐元素 UE5 侦探开放世界《白银之城》开启全球公测", detail: "游戏 12 月 14 日登陆 PC、PS5、安卓和 iOS，以侦探推理作为核心玩法。为什么重要：国产二次元开放世界新作进入公测阶段。", meta: "IT之家 · 2026-12-14" },
              { lead: "04", title: "Doom 源码移植版 GZDoom 的 GitHub 仓库被归档", detail: "PC Gamer 报道，该仓库在社区分裂约一年后被所有者归档，许多模组作者已转向分支项目 UZDoom。为什么重要：长期作为 Doom 模组基础的项目可能停止开发。", meta: "PC Gamer · 2026-12-13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "FURIA crowned PGL Major Singapore champions", href: "https://www.hltv.org/news/46243/furia-crowned-pgl-major-singapore-champions-with-3-1-victory-over-navi", site: "HLTV" },
              { title: "EVE Online 安全事件公告", href: "https://www.eveonline.com/news/view/important-eve-online-security-update-11-december-2026", site: "EVE Online" },
              { title: "Eve Online data breach", href: "https://www.eurogamer.net/eve-online-data-breach-fenris-creations-character-names", site: "Eurogamer" },
              { title: "《白银之城》今日公测", href: "https://www.ithome.com/1/041/263.htm", site: "IT之家" },
              { title: "GZDoom is officially dead", href: "https://www.pcgamer.com/games/fps/gzdoom-is-officially-dead-github-page-for-the-popular-doom-sourceport-gets-archived-one-year-after-dramatic-community-split/", site: "PC Gamer" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：3D 并行与 Rank 映射" id="learn">
          <Callout lead="一句话">3D 并行把数据、张量、流水线三种切法叠在一起；真正决定效率的，还有「哪张卡编为几号」——rank 映射决定每类通信组是落在节点内的 NVLink 上，还是跨节点网络上。</Callout>

          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>此前几期分别讲过张量并行、流水线并行、ZeRO/FSDP 和集群网络。3D 并行是把它们组合起来的那一层：总卡数 = DP × TP × PP（再叠加上下文并行、专家并行时维度更多）。组合之后，新的工程问题是进程组如何映射到物理拓扑。</Text>
          </Section>

          <Section heading="② 底层机制：rank 编号与进程组">
            <Segmented<Order>
              value={order}
              onChange={setOrder}
              options={[
                { value: "tdp", label: "顺序 tp-dp-pp" },
                { value: "tpd", label: "顺序 tp-pp-dp" },
              ]}
            />
            {renderFormula(theme, order)}
            <Text>初始化时，框架按顺序把每张卡的全局编号拆成各维度坐标，再用掩码挑出某一维度变化的那些 rank，组成 TP、DP、PP 等进程组。之后所有集合通信和点对点通信都在这些组内进行。</Text>
          </Section>

          <Section heading="③ 工程示意：切换顺序与通信组（可交互）" caption="16 卡、每节点 8 卡为示意配置，用于展示映射差异">
            <Segmented<GroupView>
              value={view}
              onChange={setView}
              options={[
                { value: "tp", label: "看 TP 组" },
                { value: "dp", label: "看 DP 组" },
                { value: "pp", label: "看 PP 相邻阶段" },
              ]}
            />
            {renderMap(theme, order, view)}
          </Section>

          <Section heading="④ 两种顺序下的跨节点成员对（示意统计）">
            <Bars
              bars={[
                { label: "tp-dp-pp · TP 组跨节点对数", value: a.tp, display: String(a.tp) },
                { label: "tp-dp-pp · DP 组跨节点对数", value: a.dp, display: String(a.dp) },
                { label: "tp-dp-pp · PP 相邻阶段跨节点对数", value: a.pp, display: String(a.pp) },
                { label: "tp-pp-dp · TP 组跨节点对数", value: b.tp, display: String(b.tp) },
                { label: "tp-pp-dp · DP 组跨节点对数", value: b.dp, display: String(b.dp) },
                { label: "tp-pp-dp · PP 相邻阶段跨节点对数", value: b.pp, display: String(b.pp) },
              ]}
            />
            <Text>按上面的示意配置统计：两种顺序都把 TP 组留在节点内；区别在于 DP 与 PP 谁更多跨节点。tp-dp-pp 让 PP 相邻阶段全部跨节点，tp-pp-dp 则让 PP 留在节点内、DP 更多跨节点。哪种更好取决于通信量、频率和网络拓扑，需要实测。</Text>
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <ProsCons
              prosHeading="收益"
              consHeading="代价与边界"
              pros={[
                "三种并行互补：TP 解决单层放不下，PP 解决跨节点扩展，DP 扩大吞吐",
                "合理映射让高频大通信量的 TP 走节点内高速链路",
                "Megatron 论文在 3072 张 A100 上训练万亿参数模型，达到单卡峰值的 52%",
              ]}
              cons={[
                "组合不当会明显掉吞吐：论文称不当的 TP/PP 组合可使吞吐低至约一半",
                "PP 有气泡，TP 度数过高会让矩阵变小、GPU 利用率下降",
                "跨节点 PP 传输可配合 Scatter/Gather 优化，但会增加节点内 All-Gather",
                "加入上下文并行、专家并行后，映射维度更多，需要结合具体集群拓扑调整",
              ]}
            />
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM（PTD-P 论文）", href: "https://arxiv.org/abs/2104.04473", site: "arXiv" },
                { title: "Megatron-LM parallel_state.py：RankGenerator 与进程组生成", href: "https://github.com/NVIDIA/Megatron-LM/blob/main/megatron/core/parallel_state.py", site: "GitHub" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary">
          <Segmented<GlossCat>
            value={gloss}
            onChange={setGloss}
            options={[
              { value: "all", label: "全部" },
              { value: "p3d", label: "每日一学" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((g) => [g.term, g.meaning, g.why])}
          />
        </Section>
      ) : null}
    </Page>
  );
}


