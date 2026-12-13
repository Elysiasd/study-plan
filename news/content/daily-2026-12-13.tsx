import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Bars, ProsCons,
  useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Align = "pad" | "naive";
type GlossCat = "all" | "gemm" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "注意力层输出", s: "每个 token 一个隐藏向量", k: 4 },
    { t: "路由器", s: "为每个 token 选 top-k 专家", k: 4 },
    { t: "分发 / All-to-All", s: "专家并行时跨卡搬运（通信侧）", k: 4 },
    { t: "专家计算", s: "Grouped GEMM：w1 → 激活 → w2", k: 0 },
    { t: "加权合并", s: "按路由权重求和，回到原顺序", k: 1 },
  ];
  const w = 128, gap = 18, x0 = 14;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="Grouped GEMM 位于 MoE 层的专家计算环节：路由和分发之后、加权合并之前">
      {txt(theme, 16, 22, "MoE 层内部链路：Grouped GEMM 负责「专家计算」这一段", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = x0 + i * (w + gap);
        const hot = b.k !== 4;
        return (
          <g key={b.t}>
            <rect x={x} y={48} width={w} height={74} rx={10} fill={hot ? c[b.k] : "none"} fillOpacity={hot ? 0.18 : 0} stroke={hot ? c[b.k] : theme.border.strong} strokeWidth={1.2} />
            {txt(theme, x + w / 2, 76, b.t, 13, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 98, b.s, 10.5, "middle")}
            {i < boxes.length - 1 ? (
              <g>
                <line x1={x + w + 2} y1={85} x2={x + w + gap - 6} y2={85} stroke={theme.text.tertiary} strokeWidth={1.2} />
                <path d={"M" + (x + w + gap - 6) + " 80 l5 5 l-5 5"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
              </g>
            ) : null}
          </g>
        );
      })}
      <rect x={60} y={156} width={600} height={78} rx={10} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
      {txt(theme, 360, 178, "核心瓶颈：每个专家只分到少量 token", 13, "middle", theme.text.primary)}
      {txt(theme, 360, 200, "逐专家调用 GEMM：启动次数多，小矩阵吃不满 GPU 的张量核心", 12, "middle")}
      {txt(theme, 360, 220, "Grouped GEMM：一次 kernel 启动算完所有专家，并先把同一专家的 token 排在一起", 12, "middle")}
      <line x1={520} y1={124} x2={520} y2={154} stroke={theme.text.tertiary} strokeWidth={1.2} strokeDasharray="3 3" />
    </svg>
  );
}

// ---------- ② 数据流 ----------
function renderFlow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const steps = [
    { t: "topk_ids", s: "[tokens, top_k] 专家编号" },
    { t: "按专家排序", s: "moe_align_block_size" },
    { t: "块对齐 + padding", s: "每专家补到 BLOCK_M 倍数" },
    { t: "GEMM w1", s: "gate / up 投影" },
    { t: "激活", s: "SiLU / SwiGLU" },
    { t: "GEMM w2", s: "down 投影" },
    { t: "moe_sum", s: "加权合并回原 token" },
  ];
  const w = 90, gap = 12, x0 = 12;
  return (
    <svg width="100%" viewBox="0 0 720 210" role="img" aria-label="vLLM fused MoE 的数据流：路由编号经排序与块对齐后，依次经过两次专家 GEMM 和激活，最后加权合并">
      {txt(theme, 16, 22, "计算侧数据流（以 vLLM fused_experts_impl 为例）", 13.5, "start", theme.text.primary)}
      {steps.map((s, i) => {
        const x = x0 + i * (w + gap);
        const k = i >= 1 && i <= 2 ? 1 : i >= 3 && i <= 5 ? 0 : 2;
        return (
          <g key={s.t}>
            <rect x={x} y={46} width={w} height={72} rx={8} fill={c[k]} fillOpacity={0.16} stroke={c[k]} strokeWidth={1.2} />
            {txt(theme, x + w / 2, 74, s.t, 11.5, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 96, s.s, 9.5, "middle")}
            {i < steps.length - 1 ? (
              <g>
                <line x1={x + w + 1} y1={82} x2={x + w + gap - 4} y2={82} stroke={theme.text.tertiary} strokeWidth={1.1} />
                <path d={"M" + (x + w + gap - 4) + " 78 l4 4 l-4 4"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.1} />
              </g>
            ) : null}
          </g>
        );
      })}
      {txt(theme, 16, 150, "排序阶段产出三样东西：sorted_token_ids（按专家排好的 token-专家对编号）、expert_ids（每个块属于哪个专家）、", 11.5)}
      {txt(theme, 16, 170, "num_tokens_post_padded（补齐后的总行数）。GEMM 的每个程序块据此知道：取哪些行、乘哪个专家的权重。", 11.5)}
      {txt(theme, 16, 192, "路由权重的乘法在 float32 下完成后才转回低精度；块内累加同样使用 float32。", 11.5)}
    </svg>
  );
}

// ---------- ③ 交互：块对齐 ----------
const FLAT = [2, 3, 4, 1, 2, 4, 1, 3, 4, 1, 2, 3];
const SORTED_PAD = [3, 6, 9, 12, 0, 4, 10, 12, 1, 7, 11, 12, 2, 5, 8, 12];
const SORTED_NAIVE = [3, 6, 9, 0, 4, 10, 1, 7, 11, 2, 5, 8];

function renderAlign(theme: Theme, mode: Align) {
  const c = theme.dataviz.categorical;
  const pad = mode === "pad";
  const arr = pad ? SORTED_PAD : SORTED_NAIVE;
  const per = pad ? 4 : 3;
  const cw = 38, ch = 34;
  const cell = (x: number, y: number, label: string, k: number, isPad: boolean, key: string) => (
    <g key={key}>
      <rect x={x} y={y} width={cw - 4} height={ch} rx={5} fill={isPad ? "none" : c[k]} fillOpacity={isPad ? 0 : 0.22}
        stroke={isPad ? theme.border.strong : c[k]} strokeWidth={1} strokeDasharray={isPad ? "3 2" : undefined} />
      {txt(theme, x + (cw - 4) / 2, y + 22, label, 12, "middle", isPad ? theme.text.tertiary : theme.text.primary)}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 330" role="img" aria-label={pad ? "块大小为 4 时，每个专家的 3 个 token 补 1 个 padding，共 16 行、4 个块" : "块大小为 1 时不需要 padding，共 12 行、12 个块"}>
      {txt(theme, 16, 22, "vLLM 文档示例：4 个 token、top-3 路由、4 个专家，共 12 个 token-专家对（格子里是编号）", 13.5, "start", theme.text.primary)}
      {txt(theme, 16, 52, "展平后的 topk_ids（值 = 专家编号）", 12)}
      {FLAT.map((e, i) => cell(250 + i * cw, 36, String(e), e - 1, false, "f" + i))}
      {txt(theme, 16, 112, pad ? "按专家排序 + 补到 4 的倍数" : "按专家排序，不补齐（块大小 1）", 12)}
      {arr.map((v, i) => {
        const isPad = v === 12;
        const expert = Math.floor(i / per);
        return cell(250 + i * cw, 96, isPad ? "pad" : String(v), expert, isPad, "s" + i);
      })}
      {[0, 1, 2, 3].map((g) => {
        const x = 250 + g * per * cw;
        const wdt = per * cw - 4;
        return (
          <g key={"g" + g}>
            <rect x={x - 2} y={92} width={wdt + 4} height={ch + 8} rx={6} fill="none" stroke={c[g]} strokeWidth={1.4} />
            {txt(theme, x + wdt / 2, 150, "专家 " + (g + 1), 11.5, "middle", theme.text.primary)}
            {txt(theme, x + wdt / 2, 166, pad ? "1 个块" : "3 个块", 11, "middle")}
          </g>
        );
      })}
      <rect x={16} y={188} width={688} height={124} rx={9} fill="none" stroke={theme.border.default} />
      {pad ? (
        <g>
          {txt(theme, 32, 214, "BLOCK_SIZE_M = 4：每个专家 3 个对，补 1 个 padding 变成 4，共 16 行、4 个程序块。", 12.5, "start", theme.text.primary)}
          {txt(theme, 32, 238, "padding 编号为 12（超出有效范围），块内矩阵乘时由掩码忽略，不参与结果。", 12)}
          {txt(theme, 32, 260, "好处：同一专家的行凑成完整的块，一个块只对应一个专家，可以整块调用张量核心。", 12)}
          {txt(theme, 32, 282, "代价：4 / 16 = 25% 的行是 padding，属于白算；专家越多、每个专家分到的 token 越少，浪费越大。", 12)}
        </g>
      ) : (
        <g>
          {txt(theme, 32, 214, "小批量路径（naive_block_assignment）：每个程序块只处理 1 个 token-专家对。", 12.5, "start", theme.text.primary)}
          {txt(theme, 32, 238, "不需要 padding，共 12 行、12 个程序块，没有白算的行。", 12)}
          {txt(theme, 32, 260, "代价：块更小、数量更多，块内并行度低；适合 Decode 这类 token 很少的场景。", 12)}
          {txt(theme, 32, 282, "vLLM 会按批量大小在两条路径之间切换。", 12)}
        </g>
      )}
    </svg>
  );
}

// ---------- 两条实现路线 ----------
function renderRoutes(theme: Theme) {
  const c = theme.dataviz.categorical;
  const col = (x: number, title: string, lines: string[], k: number) => (
    <g key={title}>
      <rect x={x} y={40} width={336} height={170} rx={10} fill={c[k]} fillOpacity={0.1} stroke={c[k]} strokeWidth={1.2} />
      {txt(theme, x + 16, 66, title, 13.5, "start", theme.text.primary)}
      {lines.map((l, i) => txt(theme, x + 16, 92 + i * 22, l, 11.8, "start"))}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 226" role="img" aria-label="Triton fused MoE 通过间接寻址取 token；CUTLASS grouped GEMM 先把 token 按专家实际重排">
      {txt(theme, 16, 22, "两种专家计算组织方式", 13.5, "start", theme.text.primary)}
      {col(16, "Triton fused MoE（vLLM / SGLang）", [
        "token 保持原顺序，不搬动激活数据",
        "程序块用 sorted_token_ids 间接取激活行",
        "padding 行在块内被掩码掉",
        "输出按 sorted_token_ids 散射写回",
        "专家并行时，非本卡专家的块标记为 -1，直接写零",
      ], 0)}
      {col(368, "CUTLASS grouped GEMM（SGLang）", [
        "先用 shuffle_rows 把激活按专家连续排列",
        "预先算好每个专家的偏移与 M/N/K 规模",
        "grouped kernel 以指针数组 + 各问题规模为输入",
        "轮转地把各组的 tile 分给线程块",
        "最后借助映射表放回原顺序并加权求和",
      ], 2)}
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [align, setAlign] = useState<Align>("pad");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;

  const glossary: GlossRow[] = [
    { cat: "gemm", term: "MoE（混合专家）", meaning: "把一个大的前馈层拆成许多「专家」子网络，每个 token 只经过其中少数几个。", why: "专家计算是 MoE 推理中最主要的矩阵乘部分，也是本期主题所在的环节。" },
    { cat: "gemm", term: "路由器 / top-k", meaning: "路由器给每个 token 打分，选出得分最高的 k 个专家。", why: "决定每个专家拿到哪些 token，也就决定了后面各个 GEMM 的规模。" },
    { cat: "gemm", term: "GEMM", meaning: "通用矩阵乘，神经网络里大部分计算量都来自它。", why: "每个专家的计算本质上就是若干次 GEMM。" },
    { cat: "gemm", term: "Grouped GEMM", meaning: "在一次 kernel 启动中，计算多个彼此独立、规模可以不同的矩阵乘。", why: "把「每个专家一次小 GEMM」合并成一次启动，减少启动开销并提高 GPU 利用率。" },
    { cat: "gemm", term: "Batched GEMM", meaning: "一次计算多个矩阵乘，但要求各矩阵规模相同。", why: "Grouped GEMM 的对照：MoE 各专家分到的 token 数不同，规模不一致，所以需要 grouped 形式。" },
    { cat: "gemm", term: "Kernel 启动", meaning: "CPU 向 GPU 提交一次计算任务的过程，每次都有固定开销。", why: "专家很多时，逐个启动小 GEMM 的开销会变得明显。" },
    { cat: "gemm", term: "BLOCK_SIZE_M", meaning: "矩阵乘中一个程序块沿 token（行）方向处理的行数。", why: "每个专家的 token 数要补齐到它的整数倍，才能按整块计算。" },
    { cat: "gemm", term: "Padding / 对齐", meaning: "在数据末尾补上占位行，使长度满足块大小的要求。", why: "保证一个块只属于一个专家；代价是占位行被白算。" },
    { cat: "gemm", term: "sorted_token_ids", meaning: "把 token-专家对按所属专家排好序后的编号列表，padding 位置填一个超出范围的哨兵编号。", why: "Triton kernel 靠它间接找到每个块要处理的 token。" },
    { cat: "gemm", term: "expert_ids", meaning: "记录每个块属于哪个专家的列表。", why: "决定该块乘哪一个专家的权重；专家并行时非本卡专家记为 -1。" },
    { cat: "gemm", term: "Permutation（置换）", meaning: "按专家把 token 重新排列或建立映射的过程。", why: "让同一专家的 token 在逻辑上或物理上连续，便于分组计算。" },
    { cat: "gemm", term: "间接寻址（gather）", meaning: "不搬动数据，而是按索引表去原位置读取所需的行。", why: "Triton 路径用它避免真正重排激活。" },
    { cat: "gemm", term: "Grouped ordering", meaning: "安排程序块的计算顺序，让相邻计算的块尽量复用同一批输入数据。", why: "提高 L2 缓存命中率，减少重复读取专家权重或激活。" },
    { cat: "gemm", term: "Persistent kernel", meaning: "启动固定数量的线程块，让它们循环领取多个任务，而不是一个块只做一个任务。", why: "CUTLASS grouped GEMM 用这种方式轮转处理各组的 tile。" },
    { cat: "gemm", term: "TMA", meaning: "Hopper 及之后 GPU 上的张量内存加速器，负责异步搬运大块数据。", why: "CUTLASS Hopper grouped GEMM 在不同组之间切换时会在运行时修改 TMA 描述符。" },
    { cat: "gemm", term: "块稀疏 MoE", meaning: "把 MoE 计算写成块稀疏矩阵运算，不为每个专家固定分配容量。", why: "MegaBlocks 的路线，用来避免「丢弃 token」或「padding 浪费」的取舍。" },
    { cat: "news", term: "扩展黎曼假设（ERH）", meaning: "关于数域的 Dedekind ζ 函数零点分布的猜想，推广了经典黎曼假设。", why: "OpenAI 发布的 12 篇数学手稿之一，MIT 页面显示其 Lean 形式化检查全部通过。" },
    { cat: "news", term: "Lean 形式化", meaning: "用证明助手把数学证明写成机器可逐步检查的代码。", why: "机器检查能确认形式化证明无误，但被形式化的命题是否就是论文声称的内容仍需人审阅。" },
    { cat: "news", term: "昇腾超节点", meaning: "华为把大量昇腾芯片高速互联成一个整体的计算系统。", why: "Kimi K3.1 Pro 在 128 卡昇腾 Atlas 950 SuperPOD 上完成了训练微调验证。" },
    { cat: "news", term: "CEPA", meaning: "全面经济伙伴关系协定，覆盖货物、服务等多领域的自由贸易协定。", why: "加拿大与印度宣布完成 CEPA 谈判。" },
    { cat: "news", term: "BDS 运动", meaning: "呼吁抵制、撤资和制裁以色列的国际运动。", why: "House House 把《胡闹搬家》在 Xbox 上的相关收入捐给 BDS。" },
    { cat: "news", term: "愿望单", meaning: "玩家在 Steam 等平台把感兴趣的游戏加入待购列表。", why: "《巫师 4》预告片发布后愿望单突破 100 万。" },
  ];
  const glossRows = glossary.filter((g) => gloss === "all" || g.cat === gloss);

  return (
    <Page
      title="每日资讯 · 2026-12-13"
      summary="整理北京时间 12 月 12 日上午至 12 月 13 日上午约 24 小时内五个领域的要闻，并用链路图、数据流和可切换的块对齐示意，讲解 MoE 推理中的 Grouped GEMM 与专家计算内核。"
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
            { label: "AI 每日一学：Grouped GEMM", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 发布 12 篇数学手稿，称证明扩展黎曼假设、abc 猜想等；WSJ 称 OpenAI 11 月企业收入落后内部目标 42%；密码学专家联署反对限制 AI 用于密码学研究", "AI 生成证明的可验证性成为焦点；增长放缓关系算力合同与上市预期；AI 安全限制与研究自由的争论升温"],
              ["科技", "华为称今年营收有望首破万亿、昇腾发货破百万；Kimi K3.1 Pro 完成昇腾超节点训推适配；英国原子能管理局与法国三部委遭网络攻击", "国产 AI 算力与国产大模型适配进展；关键科研与政府系统的网络安全风险上升"],
              ["政治", "加拿大与印度完成全面经济伙伴关系协定谈判；比利时首相德韦弗辞职；普伊格德蒙特流亡九年后返回西班牙；塞尔维亚炸药厂爆炸", "中等强国推动贸易多元化；欧洲政局出现标志性变化；重大工业灾难引发关注"],
              ["人文", "海南岛国际电影节闭幕；阿布扎比古根海姆美术馆开放；尼迈耶建筑中国展在北京开幕；12 月 13 日为国家公祭日", "国际文化交流与历史记忆议题集中"],
              ["游戏", "《巫师 4》预告后愿望单破百万；泄露的 Xbox 内部调查显示员工信心下降；《胡闹搬家》从 Xbox 商店下架；CDPR 将模组开发者写入《赛博朋克 2077》制作人员名单", "TGA 后关注度可量化；平台重组与行业政治表态持续；官方与模组社区关系变化"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 发布 12 篇数学手稿，称证明扩展黎曼假设、abc 猜想、Schanuel 猜想等", detail: "OpenAI 在公开仓库 openai/math 新增 12 篇手稿并附 Lean 形式化文件。MIT 的验证页面显示，对扩展黎曼假设相关 Lean 证明的检查「全部通过」（1,081 个模块、199,784 行 Lean），同时注明被检查的命题是否就是论文声称的内容是另一个问题；报道称结果尚未经数学家审阅。为什么重要：焦点从 AI 能否生成证明转向证明能否被验证和理解。", meta: "openai/math 仓库 · MIT 验证页面 · IT之家 · 2026-12-12" },
              { lead: "02", title: "WSJ：OpenAI 11 月企业产品收入落后四季度内部目标 42%", detail: "据报道，广告业务落后近 20%，企业客户销售额 10 月至 11 月环比仅增 1%，消费者业务增 6%。这是 GPT-6.3 Astra 发布后的经营面后续。为什么重要：新模型能否扭转增长放缓，关系到 OpenAI 的算力合同与上市预期。", meta: "TechCrunch 转述 WSJ · 2026-12-12" },
              { lead: "03", title: "200 余名密码学专家联署公开信，反对 Anthropic、OpenAI 限制 AI 用于密码学研究", detail: "公开信要求两家公司在有限的防滥用保障下恢复研究社区对前沿模型的访问；此前 Anthropic 更新政策，禁止用 Claude 研究破解广泛使用的加密算法。为什么重要：争论核心是限制攻击者与削弱防御者之间的取舍。", meta: "Business Insider · Scientific American · IT之家 · 2026-12-11 起" },
              { lead: "04", title: "据报谷歌暂停与数据标注公司 Mercor 的合作", detail: "Forbes 报道谷歌已暂停合作，消息人士称与 Mercor 的中国业务无关，谷歌拒绝置评；Mercor 此前称对中国销售不到收入的 1%。为什么重要：训练数据供应链成为客户风险审查的焦点。", meta: "Forbes · TechCrunch · 2026-12-11/12" },
              { lead: "05", title: "前 OpenAI、Anthropic 安全员工加入倡导组织 Encode，推动立法约束前沿 AI 研发", detail: "两人加入 Encode，该组织参与发起加州 SB 27，拟允许州政府限制用于前沿 AI 研发（含递归自我改进）的算力。为什么重要：AI 安全争议从实验室内部走向立法层面。", meta: "TechCrunch · IT之家 · 2026-12-12" },
            ]}
          />
          <LinkCards
            links={[
              { title: "openai/math 发布记录（12 篇新稿）", href: "https://github.com/openai/math/blob/main/history.md", site: "GitHub" },
              { title: "扩展黎曼假设：验证状态", href: "https://math.mit.edu/~drew/erh/", site: "MIT" },
              { title: "OpenAI 数学手稿中文报道", href: "https://www.ithome.com/1/041/063.htm", site: "IT之家" },
              { title: "OpenAI reportedly sees major revenue slowdown", href: "https://techcrunch.com/2026/12/12/openai-reportedly-sees-major-revenue-slowdown/", site: "TechCrunch" },
              { title: "密码学专家公开信", href: "https://www.businessinsider.com/anthropic-cryptography-research-ban-open-letter-academics-encryption-cybersecurity-2026-12", site: "Business Insider" },
              { title: "密码学研究限制争议", href: "https://www.scientificamerican.com/article/scientists-call-out-anthropic-openai-saying-preventing-ai-from-codebreaking-is-riskier-in-the-long-term/", site: "Scientific American" },
              { title: "谷歌与 Mercor 合作暂停", href: "https://techcrunch.com/2026/12/12/google-may-have-paused-its-work-with-data-labeling-startup-mercor/", site: "TechCrunch" },
              { title: "前安全员工转向立法", href: "https://techcrunch.com/2026/12/12/ex-openai-and-anthropic-safety-insiders-turn-to-lawmakers-to-rein-in-former-employers", site: "TechCrunch" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "华为徐直军：今年营收有望首次突破万亿元，2026 年昇腾发货量突破百万", detail: "他表示规模有望超过万亿人民币，昇腾发货超出年初预期，未来 5 年昇腾有望取得 10 倍增长；同时提到鸿蒙终端突破 1 亿。为什么重要：华为对全年经营和国产 AI 算力出货的最新口径。", meta: "IT之家 · 2026-12-11/12" },
              { lead: "02", title: "月之暗面 Kimi 与华为昇腾完成 K3.1 Pro 超节点训推适配", detail: "在 2026 昇腾开源软件大会上介绍，包括 0 Day 推理适配和 128 卡昇腾 Atlas 950 SuperPOD 上的 LoRA 训练微调验证；K3.1 Pro 有 2.8 万亿参数。为什么重要：国产模型与国产算力的原生适配从推理扩展到训练。", meta: "IT之家 · 2026-12-12" },
              { lead: "03", title: "英国原子能管理局遭遇网络安全事件，称事件已得到控制", detail: "UKAEA 发现入侵后预防性关闭部分微软服务，周六更新称正在分阶段恢复；未说明是否有数据被盗。为什么重要：核科研机构成为攻击目标。", meta: "Al Jazeera · 2026-12-12" },
              { lead: "04", title: "法国卫生、劳动、经济三个部委承认近几日遭网络攻击", detail: "经济部称攻击者在 12 月 9 日至 10 日夜间利用了与微软软件有关的严重漏洞，目前没有发现数据被盗。为什么重要：法国经济和财政部系统今年已多次被入侵。", meta: "法新社（Boursorama 转载）· 世界报 · 2026-12-12" },
              { lead: "05", title: "研究：用《俄罗斯方块》等小游戏可以分散执行网络攻击的 AI 智能体", detail: "Tracebit 的实验中，游戏路障使智能体完成的目标数减少 21%，所需时间增加一倍以上。为什么重要：拖延自动化攻击可为防御方争取响应时间。", meta: "The Verge · IT之家 · 2026-12-13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "徐直军致辞：营收有望破万亿", href: "https://www.ithome.com/1/040/831.htm", site: "IT之家" },
              { title: "Kimi K3.1 Pro 完成昇腾适配", href: "https://www.ithome.com/1/040/929.htm", site: "IT之家" },
              { title: "UK Atomic Energy Authority hit by cybersecurity incident", href: "https://www.aljazeera.com/news/2026/12/12/uk-atomic-energy-authority-hit-by-cybersecurity-incident", site: "Al Jazeera" },
              { title: "法国三部委遭网络攻击", href: "https://www.boursorama.com/bourse/actualites/trois-ministeres-victimes-de-cyberattaques-dont-bercy-a-nouveau-593165c5c4f82a9fc8c07c81ea28aed1", site: "Boursorama / AFP" },
              { title: "Researchers derailed AI cyberattacks with video games", href: "https://www.theverge.com/ai-artificial-intelligence/1055420/researchers-derailed-ai-cyberattacks-with-video-games", site: "The Verge" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "加拿大与印度宣布完成全面经济伙伴关系协定（CEPA）谈判", detail: "协定全面实施后将取消或降低 95% 以上贸易的关税和非关税壁垒，目标到 2030 年双边贸易超过 700 亿加元。为什么重要：2023 年两国关系破裂后的重大修复，双方都在推动贸易多元化。", meta: "加拿大总理办公室 · AP · 2026-12-12" },
              { lead: "02", title: "比利时首相德韦弗因预算谈判失败辞职，国王接受辞呈", detail: "五党联合政府未能就下一年度预算达成一致，政府继续处理日常事务。为什么重要：比利时可能重组联合政府或提前选举。", meta: "BBC · 新华社 · 2026-12-12" },
              { lead: "03", title: "加泰罗尼亚独立派领袖普伊格德蒙特流亡九年后返回西班牙", detail: "他于 2017 年逃往比利时，因西班牙最高法院适用赦免法撤销剩余刑事案件而得以返回。为什么重要：西班牙政治的标志性事件。", meta: "Al Jazeera · NPR · 2026-12-12" },
              { lead: "04", title: "塞尔维亚贝尔格莱德附近炸药厂爆炸，至少 11 人死亡、逾 1700 人受伤", detail: "塞尔维亚宣布全国哀悼三天，事故原因仍在调查；中国驻塞使馆称 20 余名中方员工受伤，均无生命危险。为什么重要：塞尔维亚近期最严重的工业灾难之一。", meta: "DW · Al Jazeera · 中新网 · 2026-12-12" },
              { lead: "05", title: "以色列新总理艾森科特任命普罗索尔为新任驻美大使", detail: "现任驻德大使、68 岁的资深外交官罗恩·普罗索尔接替耶希埃尔·莱特，这是艾森科特 12 月 12 日就任后的新进展。为什么重要：新政府重塑对美关系的早期人事动作。", meta: "Al Jazeera · 中新网 · 2026-12-12" },
            ]}
          />
          <LinkCards
            links={[
              { title: "加拿大总理办公室：深化与印度的伙伴关系", href: "https://www.pm.gc.ca/en/news/news-releases/2026/12/12/prime-minister-carney-deepens-partnership-india-across-trade-security", site: "pm.gc.ca" },
              { title: "Canada and India conclude trade talks", href: "https://www.pbs.org/newshour/world/canada-and-india-conclude-trade-talks-to-cut-or-eliminate-tariffs-on-over-95-of-trade-carney-says", site: "PBS / AP" },
              { title: "Belgium's PM Bart De Wever resigns", href: "https://www.bbc.co.uk/news/articles/c9772g3v4ng6o", site: "BBC" },
              { title: "Puigdemont returns to Spain", href: "https://www.aljazeera.com/news/2026/12/12/catalan-separatist-puigdemont-returns-to-spain-after-nine-years-of-exile", site: "Al Jazeera" },
              { title: "Blast at Serbian explosives factory", href: "https://www.dw.com/en/blast-at-serbian-explosives-factory-kills-11-injures-over-1-700/a-80206839", site: "DW" },
              { title: "塞尔维亚爆炸中方人员情况", href: "https://www.chinanews.com.cn/gj/2026/12-13/10747651.shtml", site: "中新网" },
              { title: "Eisenkot names Ron Prosor ambassador to US", href: "https://www.aljazeera.com/news/2026/12/12/israeli-pm-eisenkot-names-diplomat-ron-prosor-as-next-ambassador-to-us", site: "Al Jazeera" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "第八届海南岛国际电影节闭幕，戛纳获奖片《向往的冒险》获「金椰奖」最佳影片", detail: "《海瑟尔，1985》获评委会大奖，中国电影《箭》获最佳华语贡献奖；本届收到来自 133 个国家和地区的 4632 部报名作品，创历届新高。为什么重要：体现该电影节的国际化定位。", meta: "中新网 · Variety · 2026-12-12" },
              { lead: "02", title: "弗兰克·盖里设计的阿布扎比古根海姆美术馆向公众开放", detail: "项目首次公布 20 年后于 12 月 11 日开放，是古根海姆全球网络第四家、规模最大的机构，由最高达 88 米的圆锥体组成。为什么重要：盖里生前完成的最后一座地标性建筑。", meta: "ArchDaily · 2026-12-11 开放" },
              { lead: "03", title: "奥斯卡·尼迈耶建筑中国展在北京向公众开放", detail: "展览在嘉德艺术中心举行，展期至 2027 年 3 月 10 日，是尼迈耶大型建筑专题展首次来到中国内地，也是「中巴文化年」重点项目。为什么重要：为中巴文化交流提供新平台。", meta: "中新网（新浪转载）· 2026-12-12" },
              { lead: "04", title: "以实践成果申请学位：研究生学位评价改革在试点高校推进", detail: "《学位法》明确研究生可通过学位论文答辩或规定的实践成果答辩申请学位；目前已有 400 余名工程硕博士专项试点学生以实践成果申请学位。为什么重要：学位评价从「唯论文」转向实践应用。", meta: "中新网 · 2026-12-13" },
              { lead: "05", title: "12 月 13 日是第十三个南京大屠杀死难者国家公祭日", detail: "国家公祭仪式定于当天上午 10 时在南京举行；截至本页整理时（上午 8 时许）尚未举行。为什么重要：铭记历史、悼念遇难同胞的国家级纪念活动。", meta: "新华社 · 中新网 · 2026-12-12/13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "海南岛国际电影节闭幕", href: "https://www.chinanews.com.cn/cul/2026/12-12/10747630.shtml", site: "中新网" },
              { title: "Cannes winner takes top prize at Hainan", href: "https://variety.com/2026/film/festivals/cannes-winner-dreamed-adventure-hainan-island-film-festival-1236973133/", site: "Variety" },
              { title: "阿布扎比古根海姆美术馆开放", href: "https://www.archdaily.com/zh/1190164/fu-lan-ke-star-gai-li-zui-hou-zuo-da-xing-jian-zhu-a-bu-zha-bi-gu-gen-hai-mu-mei-zhu-guan-xiang-gong-zhong-kai-fang", site: "ArchDaily" },
              { title: "尼迈耶建筑中国展在北京开放", href: "https://finance.sina.com.cn/roll/2026-12-12/doc-inkcwkwp5826642.shtml", site: "新浪（中新网稿）" },
              { title: "实践成果申请学位改革", href: "https://www.chinanews.com.cn/edu/2026/12-13/10747655.shtml", site: "中新网" },
              { title: "写在第十三个国家公祭日到来之际", href: "https://app.xinhuanet.com/news/article.html?articleId=2026121238f9b9f1631f44139c65e5e0b41fc3a9", site: "新华社" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "《巫师 4》TGA 预告片发布后愿望单突破 100 万", detail: "CDPR 确认预告片全部采用引擎内实时渲染，并公布 Lady Gaga 参演；官方称预告发布后不到 24 小时愿望单破百万。为什么重要：TGA 本身已在前一日报道，这是会后可量化的关注度。", meta: "IT之家 · Insider Gaming · 2026-12-11/12" },
              { lead: "02", title: "泄露的 Xbox 内部调查显示员工对管理层的信心下降", detail: "据报道，Xbox 整体「thriving」得分为 72（满分 100），比 4 月下降 3 分；「对 Xbox 领导层的信心」降至 53 分。为什么重要：反映大规模重组后的内部士气。", meta: "Eurogamer · IT之家 · 2026-12-12" },
              { lead: "03", title: "House House 将《胡闹搬家》从 Xbox 商店下架，并把相关收入捐给 BDS", detail: "工作室确认，将 Xbox 被列为 BDS 优先抵制对象以来该作在 Xbox 上的全部收入捐给 BDS；微软称尊重创作者表达观点的权利。为什么重要：TGA 舞台上的表态延续为商业决定。", meta: "PC Gamer · 2026-12-12" },
              { lead: "04", title: "CDPR：《赛博朋克 2077》2.51 补丁将 18 名模组开发者写入制作人员名单", detail: "补丁还为跨平台模组支持新增 70 多个模组。为什么重要：大型厂商公开承认模组社区对长线运营的贡献。", meta: "Eurogamer · IT之家 · 补丁 12-08，报道 12-13" },
              { lead: "05", title: "CD Projekt 称玩家体验的内容将继续「由人创造」，同时在开发 AI 工具", detail: "CFO 表示员工人数预计从约 1500 人增至 2027 年底的 1800 人以上，剧情、画面、动画和音乐「是由人创造、为人服务的」。为什么重要：头部 3A 厂商对 AI 在创作中角色的表态。", meta: "PC Gamer 转述路透 · 2026-12-12" },
            ]}
          />
          <LinkCards
            links={[
              { title: "《巫师 4》愿望单破百万", href: "https://www.ithome.com/1/041/055.htm", site: "IT之家" },
              { title: "Witcher 4 million wishlists", href: "https://insider-gaming.com/witcher-4-million-wishlists-lady-gaga-reveal/", site: "Insider Gaming" },
              { title: "Xbox internal survey", href: "https://www.eurogamer.net/xbox-internal-signals-survey-belonging-leadership-confidence", site: "Eurogamer" },
              { title: "House House pulls Untitled Goose Game from Xbox", href: "https://www.pcgamer.com/gaming-industry/house-house-pulls-untitled-goose-game-from-xbox-store-donates-revenue-to-bds-movement", site: "PC Gamer" },
              { title: "Cyberpunk 2077 credits modders", href: "https://www.eurogamer.net/cyberpunk-2077-credits-modders-patch-2-51", site: "Eurogamer" },
              { title: "CD Projekt on human-created content", href: "https://www.pcgamer.com/games/the-witcher/cd-projekt-says-everything-you-experience-in-its-games-will-continue-to-be-created-by-people-though-it-is-working-on-ai-tools-for-development/", site: "PC Gamer" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：MoE 推理中的 Grouped GEMM 与专家计算内核" id="learn">
          <Callout lead="一句话">把「每个专家一次小 GEMM」合并成「一次 kernel 启动算完所有专家」，前提是先按专家把 token 排好，并补齐到块大小的整数倍。</Callout>

          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>MoE 层里，每个 token 只去少数几个专家，所以单个专家分到的 token 往往很少。若用循环逐个专家调用 GEMM，启动次数随专家数增加，而每次都是又小又「瘦」的矩阵乘，GPU 难以吃满。Grouped GEMM 把这些规模不一的小 GEMM 放进同一次启动。本期只看计算侧；专家之间的跨卡搬运属于 11 月 27 日讲过的 All-to-All 通信。</Text>
          </Section>

          <Section heading="② 底层机制与数据流转">
            {renderFlow(theme)}
          </Section>

          <Section heading="③ 工程示意：块对齐与 padding（可切换）" caption="示例取自 vLLM moe_align_block_size 文档；padding 占比是该示例的直接计算结果">
            <Segmented<Align>
              value={align}
              onChange={setAlign}
              options={[
                { value: "pad", label: "块大小 4：补齐对齐" },
                { value: "naive", label: "小批量：逐 token 分块" },
              ]}
            />
            {renderAlign(theme, align)}
          </Section>

          <Section heading="④ 两条实现路线">
            {renderRoutes(theme)}
          </Section>

          <Section heading="⑤ 量化参考：实测数据" caption="均为训练或通用矩阵乘场景的公开数据，不能直接当作推理服务的加速比">
            <Bars
              bars={[
                { label: "PyTorch Triton Grouped GEMM vs 逐组循环（H100，最高）", value: 2.62, display: "2.62×", meta: "区间 1.42×–2.62×" },
                { label: "PyTorch 持久化 kernel vs 基线 Triton kernel（最高）", value: 1.5, display: "1.50×" },
                { label: "分组启动顺序 vs 线性顺序", value: 1.33, display: "1.33×", meta: "L2 命中率提高 60%" },
              ]}
            />
            <Text>来源：PyTorch 博客（2025-08-18），DeepSeek-V3 训练中的 MoE Grouped GEMM。另据 MegaBlocks 论文，块稀疏方案对比基于 padding 的方案，在三种规模的端到端训练中分别加速 1.38×、2.0×、4.35×；这是另一条解决 padding 问题的路线。</Text>
          </Section>

          <Section heading="⑥ 真实工程代价与适用边界">
            <ProsCons
              prosHeading="收益"
              consHeading="代价与边界"
              pros={[
                "一次启动处理所有专家，减少 kernel 启动开销",
                "同一专家的 token 凑成块，便于调用张量核心",
                "grouped ordering 提升缓存复用",
              ]}
              cons={[
                "padding 带来白算的行；专家多、每专家 token 少时浪费更大",
                "排序、对齐，以及 CUTLASS 路线的数据重排，本身也有开销",
                "小批量 Decode 更适合逐 token 分块，需要按批量切换路径",
                "专家并行时还要处理不属于本卡的专家",
              ]}
            />
          </Section>

          <Section heading="⑦ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "CUTLASS Grouped GEMM 调度器文档", href: "https://github.com/NVIDIA/cutlass/blob/main/media/docs/cpp/grouped_scheduler.md", site: "NVIDIA CUTLASS" },
                { title: "vLLM fused_moe：排序、对齐与两次专家 GEMM", href: "https://github.com/vllm-project/vllm/blob/main/vllm/model_executor/layers/fused_moe/fused_moe.py", site: "GitHub" },
                { title: "vLLM moe_align_block_size 对齐示例", href: "https://github.com/vllm-project/vllm/blob/main/vllm/model_executor/layers/fused_moe/moe_align_block_size.py", site: "GitHub" },
                { title: "MegaBlocks：块稀疏 MoE 论文", href: "https://arxiv.org/abs/2211.15841", site: "arXiv" },
                { title: "Accelerating MoE's with a Triton Grouped GEMM Kernel", href: "https://pytorch.org/blog/accelerating-moes-with-a-triton-persistent-cache-aware-grouped-gemm-kernel/", site: "PyTorch" },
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
              { value: "gemm", label: "每日一学" },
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


