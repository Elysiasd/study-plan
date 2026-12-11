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
type CacheView = "miss" | "hit" | "radix";
type GlossCat = "all" | "infra" | "cache" | "metric" | "news";
type BarKind = "reuse" | "prefill" | "decode" | "idle" | "none";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const CACHE_CAPTION: Record<CacheView, string> = {
  miss: "示意：系统提示和用户问题都要重新做 Prefill。8192 + 256 = 8448 个 token 都走进计算，第一个字就要等整段提示算完。",
  hit: "示意：系统提示的 KV 已在前缀缓存里。调度器沿前缀匹配后，只需为 256 个新 token 做 Prefill。Prefill 计算量按 token 数大约降到原来的 1/33，但这是示意换算，不是墙钟加速比。",
  radix: "示意：RadixAttention 用基数树保存「token 序列 → KV 块」。系统提示是共用树根；用户 A、B 从同一节点分叉；多轮对话沿自己的枝往下长。显存不够时，按 LRU 从叶子往上回收。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "infra", term: "Prefix Caching", meaning: "前缀缓存：如果新请求的提示开头，和已经算过的请求完全一样，就直接复用那段 KV Cache，不再重算。", why: "它处在在线推理的 Prefill 与显存管理层，专门砍掉「相同开头被算很多遍」的浪费。" },
  { cat: "infra", term: "RadixAttention", meaning: "SGLang 提出的自动 KV 复用方法：用基数树管理所有还留在显存里的前缀，请求来了就自动做最长前缀匹配。", why: "少样本、多轮对话、自洽采样、思维树分叉，都可以走同一套缓存，不必再手工配置。" },
  { cat: "infra", term: "基数树 / 前缀树", meaning: "一种按序列共享公共前缀的树。边上可以挂一整段 token，而不只是单个字符。", why: "匹配、插入和淘汰都沿着树走，才能在很多请求之间快速找到「能共用的那一段」。" },
  { cat: "cache", term: "KV Cache 块", meaning: "把 Key/Value 按固定长度切成页或块，存在 GPU 显存里，而不是为每条请求预留一整块连续空间。", why: "前缀缓存建立在分页 KV 之上：复用的是块，不是整段连续显存。昨天讲的 PD 分离也不取消这一层。" },
  { cat: "cache", term: "精确前缀匹配", meaning: "只有 token 序列从头开始完全一致，才能命中。中间改一个字，从改动处往后都要重算。", why: "所以系统提示、工具定义、少样本示范越稳定，命中率越高；每人一份不同长文档，就几乎没有前缀可共享。" },
  { cat: "cache", term: "LRU 淘汰", meaning: "Least Recently Used：优先回收最近最少被用到的缓存。SGLang 从树的叶子往上回收，且正在被请求占用的节点不能扔。", why: "显存有限，不可能把所有历史前缀都留下。淘汰策略直接决定后续请求还能不能打中缓存。" },
  { cat: "cache", term: "缓存感知调度", meaning: "排请求时，优先让「和当前树上已有前缀重叠最长」的请求先做，而不是简单先来先服务。", why: "同样的缓存容量，调度得当，命中率会高很多；排得乱，刚写入的前缀可能还没用就被挤掉。" },
  { cat: "metric", term: "缓存命中", meaning: "新请求的某一段前缀已经在显存里，可以跳过对应的 Prefill 计算。", why: "命中缩短的是 TTFT 里「重算提示」的那部分，并不缩短每个新词的 Decode 时间。" },
  { cat: "metric", term: "TTFT", meaning: "Time To First Token，从请求发起到第一个输出 token 出现的时间。", why: "长系统提示若能命中前缀缓存，第一个字会明显更快；这是这项技术最直接的用户体验收益。" },
  { cat: "metric", term: "Prefill / Decode", meaning: "Prefill 一次性处理提示并写入 KV；Decode 之后每次生成一个新词并读取历史 KV。", why: "前缀缓存只省略已经见过的 Prefill。Decode 仍要逐步进行，连续批处理也还在。" },
  { cat: "infra", term: "循环 Transformer", meaning: "让模型中间若干层对同一个 token 重复运行多次，用「多走几遍」换「多写很多推理 token」。", why: "本期 Inkling 2 Mini 用它在较小体积下做更长推理；官方还测了循环次数对可监控性的影响。" },
  { cat: "infra", term: "LoRA 适配器", meaning: "在原模型旁边加一小份可训练参数，用来适应特定任务或框架，而不改动全部权重。", why: "Hugging Face 用它为同一套基座模型，分别适配 Pi、Hermes Agent、OpenCode 三种智能体框架。" },
  { cat: "news", term: "NVFP4 / MXFP8", meaning: "两种较低位数的浮点存储格式，用来压缩模型权重、减小显存占用。", why: "Inkling 2 Mini 大部分权重用 NVFP4，最后四层用 MXFP8，官方称总占用约 20GB，才能放到消费级笔记本上。" },
  { cat: "news", term: "MedChemBench", meaning: "OpenAI 发布的药物化学推理基准，用已发表文献里的题目，考模型能不能读结构、解释实验并选择下一步化合物。", why: "它衡量的是对历史研究的推理，作者写明这不等于前瞻性药物发现或临床成功。" },
  { cat: "news", term: "Vera Rubin", meaning: "英伟达下一代数据中心 GPU 产品线的名称，出现在本轮 SpaceX 算力融资说明里。", why: "这笔约 440 亿美元的融资，是为了给 SpaceX 地面计算集群采购芯片和相关设备。" },
  { cat: "news", term: "UKMTO", meaning: "英国海上贸易行动机构，向商船发布航运安全警报。", why: "周六关于霍尔木兹海峡附近油轮遇袭的两则通报，首先来自该机构。" },
  { cat: "news", term: "《安塔利亚协定》草案", meaning: "媒体对 COP31 可能达成的封面决定（cover decision）的称呼，因会议在土耳其安塔利亚举行。", why: "截至周六夜间，最新草案仍未写入削减化石燃料需求，谈判已超时并陷入僵局。" },
  { cat: "news", term: "上山文化", meaning: "长江下游迄今发现年代最早的新石器时代考古学文化之一，约一万年前，因浙江浦江上山遗址得名。", why: "周六开放的上山国家考古遗址公园和上山博物馆，是把这一稻作文明遗址转化为公共展陈的新阵地。" },
  { cat: "news", term: "兰花奖", meaning: "中国外文局 2022 年设立的奖项，表彰为中华文化国际交流作出贡献的外籍人士或机构。", why: "诺贝尔文学奖得主勒克莱齐奥在北京获颁第三届终身荣誉奖，并谈及文学作为文明对话的桥梁。" },
];

function barFill(theme: Theme, kind: BarKind): string {
  if (kind === "reuse") return theme.dataviz.categorical[2];
  if (kind === "prefill") return theme.dataviz.categorical[0];
  if (kind === "decode") return theme.dataviz.categorical[1];
  if (kind === "idle") return theme.fill.secondary;
  return "none";
}

function renderCacheTimeline(theme: Theme, view: CacheView) {
  const isHit = view === "hit";
  const vbW = 720;
  const vbH = 300;
  const left = 132;
  const top = 86;
  const segments = isHit
    ? [
        { kind: "reuse" as BarKind, w: 5.2, label: "复用 8192" },
        { kind: "prefill" as BarKind, w: 1.0, label: "新 256" },
        { kind: "decode" as BarKind, w: 2.4, label: "Decode" },
      ]
    : [
        { kind: "prefill" as BarKind, w: 6.2, label: "Prefill 8448" },
        { kind: "decode" as BarKind, w: 2.4, label: "Decode" },
      ];
  const sum = segments.reduce((a, s) => a + s.w, 0);
  const plotW = 560;
  let acc = left;
  const placed = segments.map((s) => {
    const width = (s.w / sum) * plotW;
    const x = acc;
    acc += width;
    return { ...s, x, width };
  });
  const legend: { kind: BarKind; label: string }[] = [
    { kind: "reuse", label: "缓存命中（跳过计算）" },
    { kind: "prefill", label: "Prefill 计算" },
    { kind: "decode", label: "Decode" },
  ];

  return (
    <svg width="100%" viewBox={"0 0 " + vbW + " " + vbH} role="img" aria-label="前缀缓存命中与未命中的 Prefill 时间线示意">
      <text x={left} y={26} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        {isHit ? "前缀命中（示意）" : "缓存未命中（示意）"}
      </text>
      <text x={vbW - 18} y={26} textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意，不是实测轨迹
      </text>
      {legend.map((item, i) => (
        <g key={item.label}>
          <rect x={left + i * 190} y={42} width={18} height={14} rx={3} fill={barFill(theme, item.kind)} />
          <text x={left + i * 190 + 24} y={54} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
            {item.label}
          </text>
        </g>
      ))}
      <text x={left - 12} y={top + 28} textAnchor="end" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        单请求
      </text>
      {placed.map((s) => (
        <g key={s.label}>
          <rect x={s.x + 3} y={top} width={Math.max(s.width - 6, 1)} height={48} rx={6} fill={barFill(theme, s.kind)} />
          <text x={s.x + s.width / 2} y={top + 30} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15}>
            {s.label}
          </text>
        </g>
      ))}
      <text x={left} y={top + 84} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        {isHit ? "只需计算新后缀，TTFT 里重算提示的部分被大幅缩短。" : "系统提示和用户问题全部重算，长前缀会直接抬高 TTFT。"}
      </text>
      <text x={left} y={top + 128} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        {isHit ? "示意计算：8448 ÷ 256 ≈ 33，指 Prefill token 数之比，不是端到端加速比。" : "示意输入：共享系统提示 8192 token + 新问题 256 token。"}
      </text>
      <text x={left} y={vbH - 16} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        Decode 段在两种情形里一样长：前缀缓存不减少逐词生成本身的时间。
      </text>
    </svg>
  );
}

function renderRadix(theme: Theme) {
  const vbW = 720;
  const vbH = 420;
  const c0 = theme.dataviz.categorical[0];
  const c1 = theme.dataviz.categorical[1];
  const c2 = theme.dataviz.categorical[2];
  const c3 = theme.dataviz.categorical[3];
  const nodes = [
    { id: "root", x: 360, y: 78, label: "系统提示", sub: "共用树根", fill: c2 },
    { id: "a1", x: 200, y: 188, label: "用户 A 第 1 轮", sub: "分叉", fill: c0 },
    { id: "b1", x: 520, y: 188, label: "用户 B 第 1 轮", sub: "分叉", fill: c1 },
    { id: "a2", x: 200, y: 300, label: "用户 A 第 2 轮", sub: "沿枝生长", fill: c0 },
    { id: "evict", x: 520, y: 300, label: "B 的旧叶子", sub: "LRU 可回收", fill: c3 },
  ];
  const edges: [string, string][] = [
    ["root", "a1"],
    ["root", "b1"],
    ["a1", "a2"],
    ["b1", "evict"],
  ];
  const find = (id: string) => nodes.find((n) => n.id === id)!;

  return (
    <svg width="100%" viewBox={"0 0 " + vbW + " " + vbH} role="img" aria-label="RadixAttention 基数树复用与淘汰示意">
      <text x={48} y={28} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        基数树上的复用与淘汰（示意）
      </text>
      <text x={vbW - 18} y={28} textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        不是某次真实树快照
      </text>
      {edges.map(([from, to]) => {
        const a = find(from);
        const b = find(to);
        return (
          <line
            key={from + "-" + to}
            x1={a.x}
            y1={a.y + 28}
            x2={b.x}
            y2={b.y - 28}
            stroke={theme.border.default}
            strokeWidth={2}
          />
        );
      })}
      {nodes.map((n) => (
        <g key={n.id}>
          <rect x={n.x - 86} y={n.y - 28} width={172} height={56} rx={10} fill={n.fill} />
          <text x={n.x} y={n.y - 4} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>
            {n.label}
          </text>
          <text x={n.x} y={n.y + 16} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
            {n.sub}
          </text>
        </g>
      ))}
      <text x={48} y={vbH - 36} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        树结构在 CPU 上维护，KV 张量按页放在 GPU。请求永远可以送完整提示，由运行时自动匹配。
      </text>
      <text x={48} y={vbH - 14} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        正在被引用的节点不能淘汰；先回收最近最少使用的叶子，以免把还活着的对话枝剪断。
      </text>
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [cacheView, setCacheView] = useState<CacheView>("miss");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-22"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 21 日上午至 11 月 22 日上午约 24 小时内五个领域的要闻，并用示意图讲解推理服务中的前缀缓存与 RadixAttention，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        霍尔木兹附近再有油轮遇袭，卡塔尔代表团在德黑兰接触斡旋；北约秘书长在华沙承诺保卫波兰每一寸领土；芬兰湾一艘与俄军方有关联的货船遭无人机袭击起火。COP31 已超时，化石燃料表述仍陷僵局。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          { value: "约 1/5", label: "战前经霍尔木兹的原油份额", detail: "CNBC 援引：战争开始前，该海峡承载全球近五分之一的原油供应" },
          { value: "440 亿美元", label: "SpaceX GPU 融资定价规模", detail: "阿波罗与高盛周五宣布定价的高级及次级票据规模，用于地面集群采购芯片" },
          { value: "6.4×", label: "SGLang 论文吞吐上限", detail: "论文称相对当时先进推理系统，最高可提升至 6.4 倍吞吐；取决于模型和任务，不是普遍保证" },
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
            { label: "AI 每日一学：前缀缓存与 RadixAttention", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "Thinking Machines 放出可在笔记本运行的 Inkling 2 Mini；Hugging Face 展示按智能体框架训练的 LoRA；OpenAI 发布药物化学基准", "开源小模型、智能体适配和专业评测，是周五发布、昨日报未收录的三条主线"],
              ["科技", "阿波罗与高盛为 SpaceX 地面算力定价约 440 亿美元 GPU 融资；日内瓦自主武器谈判未达成有约束力条约", "AI 基建仍在巨额融资，同时国际规则远远跟不上武器自动化"],
              ["政治", "霍尔木兹附近油轮遇袭、巴林工业设施起火；北约就波兰领空表态；波罗的海俄货船遇袭；COP31 超时僵持", "中东、欧洲安全和气候谈判在同一周末同时升温"],
              ["人文", "浙江上山国家考古遗址公园及博物馆开放；牛津书店艺术图书奖揭晓；勒克莱齐奥获兰花奖终身荣誉奖", "万年稻作遗址走向公众，同时有艺术出版与文明对话奖项"],
              ["游戏", "Toby Fox 在秋季通讯中称《Deltarune》第 6 章已结构完成，第 7 章已开工", "这部长期连载作品进入收官阶段，但作者明确不会赶工"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="周五发布、昨日报未单独收录的模型与评测，日期已标明">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Thinking Machines Lab 发布 Inkling 2 Mini：循环 Transformer，可在笔记本离线运行",
                detail: "该公司 11 月 20 日宣布放出 Inkling 2 Mini。它是混合专家模型，总参数 264 亿、每次激活 34 亿；因中间层对每个 token 循环三次，权重激活量为 54 亿。官方称它在 DeepSWE v1.1 上达到 48.2%、在 Vals Index v2.2 上达到 46.5%，在所报的 1000 亿总参数以下开源权重模型中领先；多数权重以 NVFP4 训练和部署，最后四层为 MXFP8，总占用约 20GB。研究用可变循环版本显示，无思维链时的时间视野由 1 次循环的 16 秒升至 3 次循环的 37 秒。官方演示了它在飞行模式的 MacBook Pro（M5 Pro，48GB）上离线写出飞行模拟器。权重开放，并已在 Tinker 上提供推理与定制。基准设置因模型而异，官方也写明知识类任务并不会随循环次数提高。",
                meta: "Thinking Machines Lab 官方博客 · 11 月 20 日",
              },
              {
                lead: "02",
                title: "Hugging Face 为三种智能体框架训练 LoRA：同一基座在 Pi 上从 39% 升至 55%",
                detail: "Hugging Face 11 月 20 日发文称，在智能体框架内部做强化学习，能为特定框架和任务组合带来更高准确率与更低消耗。他们冻结 Qwen3.8-27B，分别为 Pi、Hermes Agent 和 OpenCode 训练 LoRA。以 Pi 框架上的 Terminal-Bench 2.1 为例，基座为 39%、平均每任务约 2900 个 token；加上适配器后 pass@1 为 55%，平均 token 降至约 1500，作者将其主要归因于更少的推理与工具调用、以及更高的一次成功率。三份 LoRA 还被合并为一份可在三种框架下使用的「超级适配器」。这是可复现的研究发布，不是生产环境的普遍保证；作者也提醒不同框架之间不能直接横比。",
                meta: "Hugging Face 官方博客 · 11 月 20 日",
              },
              {
                lead: "03",
                title: "OpenAI 发布 MedChemBench：GPT-6.2 Astra 在 xhigh 推理设置下获得 84.5% 分数",
                detail: "OpenAI 11 月 20 日推出药物化学推理基准 MedChemBench，共 99 道题，来自 117 篇论文与专利，涵盖 761 个不同分子结构。它考查分子结构还原、基于证据的科学解释、化合物排序选择，以及与文献中数值或类别相符的性质预测。在 xhigh 推理设置下，GPT-6.2 Astra 获得 84.5% 的可用分数，GPT-6 Astra 为 83.3%，GPT-6.1 Sol 为 82.0%，GPT-5.6 Sol 为 58.2%。公司称模型更擅长还原结构和解释已给实验证据，在化合物选择和数值性质预测上弱得多。文章明确写道：这是对历史研究材料的推理评测，并不证明模型能做前瞻性药物发现。",
                meta: "OpenAI 官方博客 · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Introducing Inkling 2 Mini", site: "Thinking Machines Lab", date: "2026-11-20", href: "https://thinkingmachines.ai/news/inkling-2-mini/" },
              { title: "Introducing harness adapters: adapt your favorite model to your harness to improve performance and cost", site: "Hugging Face", date: "2026-11-20", href: "https://huggingface.co/blog/harness-adapters-at-scale" },
              { title: "Can AI help scientists identify promising drug candidates?", site: "OpenAI", date: "2026-11-20", href: "https://openai.com/index/introducing-medchembench/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="算力融资、自主武器规则与文档智能">
          <Rows
            rows={[
              {
                lead: "01",
                title: "阿波罗与高盛为 SpaceX 地面算力定价约 440 亿美元 GPU 融资",
                detail: "路透社 11 月 20 日报道，阿波罗与高盛宣布已为 SpaceX 采购 GPU 及相关设备定价约 440 亿美元的高级及次级票据，并称这是迄今最大规模的 GPU 融资。交易因需求旺盛而超额认购并上调规模，将为 SpaceX 的地面计算建设提供下一代英伟达 Vera Rubin 芯片；租约计划在 2027 年上半年设备交付后开始。贝莱德、高盛资管以及 KKR 顾问账户提供了锚定认购。SpaceX 上月曾表示，阿波罗全球管理公司的一家关联方将采购 AI 芯片和服务器硬件并租赁给该公司，本金支付总额约 400 亿美元。此次是定价公告，芯片尚未交付。",
                meta: "路透社 · 阿波罗新闻稿 · 11 月 20 日",
              },
              {
                lead: "02",
                title: "日内瓦自主武器谈判结束：同意继续讨论，未达成有约束力条约",
                detail: "联合国框架下关于自主武器（常被称作「杀手机器人」）的谈判于周六结束。CNBC 等报道，128 个《特定常规武器公约》缔约国同意在未来两年内继续制定一项国际文书，并可能在 2028 年前形成协议，但并未承诺必须是具有法律约束力的规则。谈判在当地凌晨 4 时过后结束；俄方对程序规则的反对曾导致部分正式会议取消。倡导组织 Stop Killer Robots 的 Nicole van Rooijen 说，推迟制定有法律约束力的文书，是把平民和人类置于风险之中。该机制需要 128 国协商一致，有观察人士认为未来或需考虑在现有联合国框架外另开进程。",
                meta: "CNBC · 11 月 21 日",
              },
              {
                lead: "03",
                title: "Amazon Textract Insights 正式商用，可用自然语言字段说明抽取文档",
                detail: "AWS 11 月 20 日宣布 Amazon Textract Insights 在美国东部（弗吉尼亚北部）和美国西部（俄勒冈）区域正式可用。它把拆分、分类和结构化抽取放进一次异步请求：用户用自然语言描述的 JSON 蓝图定义字段，或使用 W-2、发票、银行账单等公共蓝图。系统可为每个值返回置信度，并回标到页面位置，也可输出 Markdown、HTML 或纯文本，以及摘要、图片说明和个信脱敏。AWS 强调无需自行训练模型，但一般可用并不等于在某一机构自己的文件上已经足够准确，仍需用代表性样本设定人工复核阈值。",
                meta: "AWS 官方公告 · 11 月 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Apollo, Goldman lead $44 billion SpaceX GPU debt financing", site: "Reuters / Investing.com", date: "2026-11-20", href: "https://www.investing.com/news/stock-market-news/apollo-goldman-lead-44-billion-spacex-gpu-debt-financing-5042346" },
              { title: "Apollo and Goldman Sachs Announce Pricing of $44 Billion SpaceX GPU Financing", site: "Apollo", date: "2026-11-20", href: "https://www.apollo.com/insights-news/pressreleases/2026/11/apollo-and-goldman-sachs-announce-pricing-of-44-billion-spacex-gpu-financing-3407671" },
              { title: "Countries agree to U.N. talks to regulate 'killer robots' by 2028", site: "CNBC", date: "2026-11-21", href: "https://www.cnbc.com/2026/11/21/countries-agree-to-un-talks-aiming-to-regulate-killer-robots-by-2028.html" },
              { title: "Amazon Textract Insights is now generally available", site: "AWS", date: "2026-11-20", href: "https://aws.amazon.com/about-aws/whats-new/2026/11/textract-insights-ga/" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="中东战场、欧洲安全和气候谈判同时加压">
          <Rows
            rows={[
              {
                lead: "01",
                title: "霍尔木兹附近再有油轮遇袭，巴林称工业设施起火，卡塔尔代表团在德黑兰接触",
                detail: "英国海上贸易行动机构周六通报：一艘驶出霍尔木兹海峡的油轮在阿曼哈萨卜以北约 11 海里处船尾遭不明投射物击中；随后又通报哈萨卜以东约 17 海里处有油轮船机舱被击中。两则通报是否为同一艘船尚不清楚，均未报告人员伤亡，环境影响不明。伊朗海军称，一艘油轮在海峡以东限制区触雷起火；路透社未能独立核实该说法，也无法确认是否就是 UKMTO 所报事件。同日，巴林内政部称遭遇「伊朗侵略」，初步报告是一处民用工业设施出现火情和财产损失、暂无人员受伤，消防正在控制火势；巴林国防部队称防空系统拦截了多起袭击。伊朗伊斯兰革命卫队则称，对巴林里法（al-Riffa）和阿瓦利（Awali）的美军目标发动了导弹与无人机联合行动，并宣称摧毁两部爱国者雷达。伊朗副外长加里巴巴迪说，卡塔尔代表团周五夜间在德黑兰举行了约两小时会谈，目前还不是正式谈判；外长阿拉格希说，在伊朗要求得到满足前，讨论重新开放霍尔木兹「没有意义」，同时又称若美方接受合理条件，重新开放「并不困难」。特朗普周六对福克斯新闻表示，希望达成阻止伊朗获得核武器的「永久」协议，并称伊朗官员「非常、非常难打交道」。",
                meta: "CNBC / UKMTO · 半岛电视台 · 11 月 21 日",
              },
              {
                lead: "02",
                title: "北约秘书长在华沙称将保卫波兰每一寸领土",
                detail: "在波兰通报俄罗斯物体进入其领空的次日，北约秘书长马克·吕特周六在华沙说，可以保证北约将保卫波兰的每一寸领土。路透社援引波兰通讯社报道了这一表态。此事发生在周五波兰称可能有两枚导弹和一架无人机进入其东南部之后。周六的表态是政治与军事声援，并不等于已经自动进入集体防御作战。",
                meta: "路透社 · 11 月 21 日",
              },
              {
                lead: "03",
                title: "芬兰湾俄货船 Sparta II 遭无人机袭击起火，船员撤离后漂入芬兰水域",
                detail: "路透社报道，与俄军方有关联、受美国制裁的俄籍货船 Sparta II 周六在芬兰湾国际水域遭无人机袭击并起火，随后漂入芬兰领海。芬兰边防军司令说，16 名船员先上救生艇，再转到附近一艘俄船，正返回俄罗斯。芬兰国防军称，事发于俄罗斯戈格兰岛以西国际水域，船只当时驶往加里宁格勒；军方发言人说「很可能是乌克兰」所为，但尚不清楚袭击原因。乌克兰外交部未立即回应置评请求。芬兰在东部芬兰湾实施了临时空域和海上限制；瑞典战机在芬兰指挥下参与守护领土完整。边防部门称，不排除船上载有军用物资，但货物尚未得到确认。该船由为俄国防部提供物流的 Oboronlogistika 拥有，周五自圣彼得堡启航。",
                meta: "路透社 · 11 月 21 日",
              },
              {
                lead: "04",
                title: "COP31 超时陷入僵局：最新草案未写削减化石燃料，代表团已改签周一航班",
                detail: "在土耳其安塔利亚举行的第 31 届联合国气候大会已超时超过一天。BBC 报道，谈判周六夜间暂停，欧盟和太平洋岛国等反对最新草案完全不提降低化石燃料需求；非洲集团要求增加适应资金，但文本中此前约 1200 亿美元、到 2035 年的适应资金目标已被删去。欧盟气候委员迪克·霍克斯特拉说，如果无法得到「气候行动所需的结果」，「那就没有协议」。原定周日上午离开的谈判团队已把航班改到周一。联合国气候谈判需要协商一致，若无法达成，会议可能暂停、明年再开，这在 1995 年以来只发生过一次。巴拿马环境部长胡安·卡洛斯·纳瓦罗说，不能接受一份连化石燃料都不提的封面决定。截至本页发稿时，尚未看到已通过的最终协议。",
                meta: "BBC · 《卫报》直播博客 · 11 月 21 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Two tanker attacks reported near Oman's Khasab, UKMTO says", site: "CNBC", date: "2026-11-21", href: "https://www.cnbc.com/2026/11/21/two-tanker-attacks-reported-near-omans-khasab-ukmto-says.html" },
              { title: "Bahrain says Iranian attack causes fire at industrial facility", site: "Al Jazeera", date: "2026-11-21", href: "https://www.aljazeera.com/news/2026/11/21/bahrain-says-iranian-attack-causes-fire-at-industrial-facility" },
              { title: "Iran says held talks with Qatari mediators, urges US to accept conditions", site: "Al Jazeera", date: "2026-11-21", href: "https://www.aljazeera.com/news/2026/11/21/iran-says-held-talks-with-qatari-mediators-urges-us-to-accept-conditions" },
              { title: "NATO will defend every inch of Polish territory, Rutte says", site: "Reuters", date: "2026-11-21", href: "https://www.reuters.com/3fec1b0a85a0/world/nato-will-defend-every-inch-polish-territory-rutte-says-2026-11-21/" },
              { title: "Russian cargo ship ablaze in Baltic Sea after drone strike, crew evacuates", site: "Reuters", date: "2026-11-21", href: "https://www.reuters.com/3fec1b0a85a0/world/russia-says-cargo-vessel-struck-by-drones-finland-says-it-is-fire-its-waters-2026-11-21/" },
              { title: "Fight over fossil fuels leaves COP31 climate talks in deadlock", site: "BBC", date: "2026-11-21", href: "https://www.bbc.com/news/articles/c6ly5w40eg07o" },
              { title: "Diplomats race to compromise on fossil fuels as Cop31 teeters on brink of failure", site: "The Guardian", date: "2026-11-21", href: "https://www.theguardian.com/environment/live/2026/nov/21/cop31-climate-deal-latest-news-updates" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="考古遗址开放、艺术出版与文明对话">
          <Rows
            rows={[
              {
                lead: "01",
                title: "浙江上山国家考古遗址公园暨上山博物馆正式开放",
                detail: "据中国新闻网，11 月 21 日，上山国家考古遗址公园暨上山博物馆在浙江省金华市浦江县正式开放。以上山遗址为代表的「上山文化」，是长江下游迄今发现年代最早的新石器时代考古学文化，也是实证中华约一万年文化史的重要标识。2006 年 11 月「上山文化」正式命名；20 年来，遗址已从最初一处扩展到跨越浙江 4 市 12 县的 24 处，研究从早期陶片延伸到万年稻作农业、早期农耕村落和史前彩陶。展陈以「一粒稻米」为叙事原点，结合实物、沉浸体验和遗址研学。国家文物局考古司遗址管理处处长周高亮在当日活动中说，上山文化是探源中华文明、实证「万年中国」的关键支点。",
                meta: "中国新闻网 · 11 月 21 日",
              },
              {
                lead: "02",
                title: "关于雕塑家米拉·穆克吉的百年纪念文集获牛津书店艺术图书奖",
                detail: "《印度斯坦时报》11 月 21 日报道，由艺术史家塔帕蒂·古哈·塔库尔塔（Tapati Guha Thakurta）主编、贾达夫普尔大学出版社与 Galerie 88 出版的《From the Depth of the Mould: Meera Mukherjee, A Centenary Tribute》，在新德里挪威王国大使馆举行的颁奖仪式上，获得第四届牛津书店艺术图书奖。该书汇集档案照片、个人文字和评论文章，梳理这位雕塑家的艺术历程、她与传统金属工艺社群的互动，以及她对印度现代艺术的贡献。报道写明仪式于「本周」举行，具体获奖日期以典礼为准。",
                meta: "Hindustan Times · 11 月 21 日",
              },
              {
                lead: "03",
                title: "勒克莱齐奥在北京获颁第三届兰花奖终身荣誉奖，谈文学作为文明对话的桥梁",
                detail: "11 月 20 日，法国作家、诺贝尔文学奖得主让-马里·居斯塔夫·勒克莱齐奥在北京获颁第三届兰花奖终身荣誉奖。中国网 11 月 21 日刊发对他的访谈。他说，这份荣誉也印证了文学与阅读在消弭文化隔阂方面的价值，并把书比作一叶舟、一种向外打开自己的旅行工具。他提及自己对唐诗的喜爱，以及与北京大学董强教授合著、面向法语世界译介唐诗的《唐诗之路》。兰花奖由中国外文局于 2022 年设立，表彰为中华文化国际交流和文明互鉴作出贡献的外籍人士或机构。",
                meta: "中国网 · 中新网 · 11 月 20–21 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "浙江：上山国家考古遗址公园暨上山博物馆正式开放", site: "中国新闻网", date: "2026-11-21", href: "https://www.chinanews.com.cn/cul/2026/11-21/10735830.shtml" },
              { title: "Book on life, legacy of sculptor Meera Mukherjee wins Oxford Bookstore Art Book Prize", site: "Hindustan Times", date: "2026-11-21", href: "https://www.hindustantimes.com/lifestyle/art-culture/book-on-life-legacy-of-sculptor-meera-mukherjee-wins-oxford-bookstore-art-book-prize-101795250828783.html" },
              { title: "第三届兰花奖获奖者勒克莱齐奥：笔墨为媒，共叙文明对话", site: "中国网", date: "2026-11-21", href: "http://www.china.org.cn/2026-11/21/content_118783916.shtml" },
              { title: "第三届兰花奖颁奖典礼在北京举行 10位国际友人获奖", site: "中新网", date: "2026-11-20", href: "https://www.chinanews.com/gn/2026/11-20/10735574.shtml" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="周末官方新公告偏少，一条进展明确的开发更新被交叉核实">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Toby Fox 称《Deltarune》第 6 章已「结构完成」，第 7 章已开工",
                detail: "PC Gamer 11 月 21 日报道，Toby Fox 在《Deltarune》2026 年秋季通讯中说，第 6 章「进展顺利」，现在已是「可以从头玩到尾的结构完整草稿」：「所有地图、事件和战斗都已存在」。GamesRadar 11 月 20 日援引同一通讯写明：这是较短的一章，大部分内容「完成了」但关键场景和细节的呈现仍「火候不够」，还有可选内容「拖得较久」、尚未做完；他希望尽量做好，「不能赶工」。已完成第 6 章工作的成员已转做第 7 章。Fox 写道，和其他章节不同，这一次他「觉得自己知道在做什么」，因此「很有信心」。通讯并未给出第 6 章的具体发售日，此前目标仍是 2027 年窗口。",
                meta: "PC Gamer · GamesRadar · 11 月 20–21 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Deltarune chapter 6 is 'structurally complete' while development has begun on chapter 7, according to Toby Fox", site: "PC Gamer", date: "2026-11-21", href: "https://www.pcgamer.com/games/rpg/deltarune-chapter-6-is-structurally-complete-while-development-has-begun-on-chapter-7-according-to-toby-fox/" },
              { title: "Deltarune Chapter 6 is now \"structurally complete,\" and as work on Chapter 7 begins, Toby Fox says \"I actually feel like I know what I'm doing this time\"", site: "GamesRadar+", date: "2026-11-20", href: "https://www.gamesradar.com/games/rpg/deltarune-chapter-6-is-now-structurally-complete-and-as-work-on-chapter-7-begins-toby-fox-says-i-actually-feel-like-i-know-what-im-doing-this-time/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：前缀缓存与 RadixAttention" id="learn" caption="接着前两天的连续批处理、PagedAttention 和 PD 分离，看如何避免把相同提示再算一遍">
          <Callout lead="它在链路中的位置" tone="info">
            连续批处理解决的是「空槽立刻有人补上」，PagedAttention 解决的是「KV 怎么分页、少碎片」，PD 分离解决的是「长 Prefill 不要打断正在生成的人」。前缀缓存要解决的是下一层浪费：很多请求其实有完全相同的开头，系统提示、多轮历史、少样本示范被一遍遍重算。它位于 Prefill 与 KV 管理层，既服务同卡引擎，也可为 PD 分离里的 Prefill 池和缓存感知路由所用。
          </Callout>

          <Diagram
            direction="horizontal"
            nodes={[
              { id: "req", label: "完整提示", detail: "系统提示 + 新问题", kind: "terminal" },
              { id: "match", label: "前缀匹配", detail: "哈希或基数树", kind: "decision" },
              { id: "hit", label: "命中", detail: "复用已有 KV 块", kind: "box" },
              { id: "miss", label: "未命中后缀", detail: "只算新 token", kind: "box" },
              { id: "decode", label: "Decode", detail: "连续批处理", kind: "terminal" },
            ]}
            edges={[
              { from: "req", to: "match" },
              { from: "match", to: "hit", label: "已有前缀" },
              { from: "match", to: "miss", label: "新后缀" },
              { from: "hit", to: "decode" },
              { from: "miss", to: "decode", label: "写入缓存树" },
            ]}
          />

          <Section heading="对照：未命中、命中与基数树" caption="切换查看时间线和树结构，token 数与格子均为示意">
            <Segmented
              value={cacheView}
              onChange={setCacheView}
              options={[
                { value: "miss", label: "未命中" },
                { value: "hit", label: "前缀命中" },
                { value: "radix", label: "基数树" },
              ]}
            />
            {cacheView === "radix" ? renderRadix(theme) : renderCacheTimeline(theme, cacheView)}
            <Text>{CACHE_CAPTION[cacheView]}</Text>
          </Section>

          <Section heading="底层机制与数据流转">
            <Steps
              steps={[
                { title: "先把 KV 留下，而不是请求一结束就扔掉", detail: "传统引擎常在生成结束后丢弃该请求的 KV。多轮对话、少样本和智能体的多次调用，就会把同一段前缀再做一遍 Prefill。" },
                { title: "用树或哈希找到最长公共前缀", detail: "SGLang 的 RadixAttention 在 CPU 上维护一棵基数树，键是 token 序列，值是 GPU 上分页存放的 KV 张量。运行时对完整提示做前缀搜索，命中的节点增加引用，只把对不上的后缀送去计算。" },
                { title: "写回、分叉，再按 LRU 从叶子回收", detail: "新算出的 KV 插入树中。多用户共享系统提示时，他们在同一树根下分叉；多轮对话则沿自己的枝往下长。显存紧张时，从最近最少使用的叶子往上淘汰，但不能回收仍被在途请求引用的节点。" },
                { title: "调度要跟着缓存走", detail: "只把缓存做好还不够。若先做完全无关的长请求，刚写好的前缀可能还没被复用就被挤掉。缓存感知调度会优先安排与当前树重叠最长的请求，以提高命中率。" },
              ]}
            />
          </Section>

          <Section heading="论文中的量化结果与示意换算" caption="论文数字来自原文评测；示意换算已单独标明，二者不能混用">
            <Table
              columns={["来源", "口径", "结果", "务必记住"]}
              rows={[
                ["SGLang 论文（arXiv:2312.07104 / NeurIPS 2024）", "多种大模型与多模态任务，对比当时先进推理系统", "最高可达 6.4 倍吞吐，覆盖智能体、逻辑推理、少样本、JSON、检索增强和多轮对话等任务", "这是论文评测中的上限，不是任意线上集群的保证"],
                ["LMSYS 博客（2024-01-17）", "Llama-7B、Mixtral-8x7B，NVIDIA A10G，FP16；后者张量并行为 8", "相对 Guidance 与 vLLM，最高约 5 倍吞吐", "博客数字对应特定模型和硬件，与论文 6.4 倍不是同一组对照"],
                ["示意换算（本页）", "共享系统提示 8192 token + 新问题 256 token", "未命中要 Prefill 8448 个 token；命中后只算 256，token 数之比约为 33 倍", "这只说明 Prefill 计算量的数量级，不是墙钟时延或吞吐加速比"],
              ]}
            />
            <Text>
              可以这样建立直觉：前缀越长、被重复得越稳定，省下的 Prefill 就越多。但它省的是「已经见过的提示」，不是「后面每个新词」。若流量里几乎没有共享前缀，或显存只能留下很少历史块，加速会很快消失。
            </Text>
          </Section>

          <Section heading="工程代价与适用边界">
            <Rows
              rows={[
                { lead: "代价", title: "显存被历史前缀占用，缓存抖动会反噬 TTFT", detail: "留下前缀就要占用本可用于并发 Decode 的 KV 空间。命中率一下降，系统可能既少了算力节省，又少了并发容量。多租户时还要考虑：精确匹配虽不容易串数据，但缓存占用和调度优先级可能造成租户间干扰。" },
                { lead: "适用", title: "系统提示稳定、多轮对话、少样本和智能体多调用时更值得", detail: "客服与助手的长系统提示、同一文档上的多问、工具定义固定的智能体，都是典型收益场景。它和连续批处理、PagedAttention 兼容，也可作为 PD 分离里 Prefill 池的缓存层。" },
                { lead: "边界", title: "提示各不相同，或只改一个中间 token，就复用不上", detail: "前缀必须从头精确一致。每人一份不同长文档、每次都改系统提示，命中率会接近零。它也不能代替 Decode 侧的优化，更不会自动修词间延迟抖动——那仍要靠调度，或上一期讲的 PD 分离。" },
              ]}
            />
            <LinkCards
              links={[
                { title: "SGLang: Efficient Execution of Structured Language Model Programs", site: "arXiv / NeurIPS 2024", date: "2024", href: "https://arxiv.org/abs/2312.07104" },
                { title: "Fast and Expressive LLM Inference with RadixAttention and SGLang", site: "LMSYS Org", date: "2024-01-17", href: "https://lmsys.org/blog/2024-01-17-sglang/" },
                { title: "SGLang 开源仓库", site: "GitHub", date: "持续维护", href: "https://github.com/sgl-project/sglang" },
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
              { value: "infra", label: "推理架构" },
              { value: "cache", label: "缓存与匹配" },
              { value: "metric", label: "指标" },
              { value: "news", label: "本期新闻" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}

      <Text>
        本页资讯覆盖新加坡时间 2026 年 11 月 21 日上午至 11 月 22 日上午约 24 小时；人工智能与部分科技条目中，11 月 20 日发布、昨日报未单独收录的内容已写明日期。数字和事实均来自文内列出的来源，交叉核对后写入；示意性图表已单独标明，不代表实测。周六游戏领域可交叉核实的官方新公告偏少，故该栏条目少于其他领域。
      </Text>
    </Page>
  );
}
