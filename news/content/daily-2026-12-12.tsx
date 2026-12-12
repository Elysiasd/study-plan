import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Grid, Bars,
  Diagram, Steps, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Path = "decode" | "prefill";
type GlossCat = "all" | "mla" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 链路位置 ----------
function renderChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { t: "请求进入", s: "Prefill 处理提示词", k: 4 },
    { t: "注意力层", s: "每层为新 token 生成 K、V", k: 0 },
    { t: "KV Cache", s: "写入显存，Decode 每步都要读", k: 1 },
    { t: "逐 token 生成", s: "直到输出结束", k: 4 },
  ];
  const w = 156, gap = 24, x0 = 16;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="MLA 在推理链路中的位置：注意力层写出的 KV Cache 决定显存容量与 Decode 读取带宽">
      {txt(theme, 16, 22, "推理服务链路：MLA 改变的是「注意力层 → KV Cache」这一段", 13.5, "start", theme.text.primary)}
      {boxes.map((b, i) => {
        const x = x0 + i * (w + gap);
        const hot = b.k !== 4;
        return (
          <g key={b.t}>
            <rect x={x} y={48} width={w} height={70} rx={10} fill={hot ? c[b.k] : "none"} fillOpacity={hot ? 0.18 : 0} stroke={hot ? c[b.k] : theme.border.strong} strokeWidth={1.2} />
            {txt(theme, x + w / 2, 76, b.t, 14, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 98, b.s, 11.5, "middle")}
            {i < boxes.length - 1 ? (
              <g>
                <line x1={x + w + 3} y1={83} x2={x + w + gap - 7} y2={83} stroke={theme.text.tertiary} strokeWidth={1.2} />
                <path d={"M" + (x + w + gap - 7) + " 78 l6 5 l-6 5"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
              </g>
            ) : null}
          </g>
        );
      })}
      <rect x={196} y={150} width={336} height={80} rx={10} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
      {txt(theme, 364, 172, "KV Cache 越大，瓶颈越明显", 13, "middle", theme.text.primary)}
      {txt(theme, 364, 194, "容量：能同时服务的请求数、上下文长度", 12, "middle")}
      {txt(theme, 364, 214, "带宽：Decode 每步要把历史 KV 读一遍", 12, "middle")}
      <line x1={364} y1={120} x2={364} y2={148} stroke={theme.text.tertiary} strokeWidth={1.2} strokeDasharray="3 3" />
    </svg>
  );
}

// ---------- ② 机制：压缩与解耦 RoPE ----------
function renderMechanism(theme: Theme) {
  const c = theme.dataviz.categorical;
  const box = (x: number, y: number, w: number, h: number, title: string, sub: string, k: number | null, key?: string) => (
    <g key={key ?? title + x + y}>
      <rect x={x} y={y} width={w} height={h} rx={9} fill={k === null ? "none" : c[k]} fillOpacity={k === null ? 0 : 0.18} stroke={k === null ? theme.border.strong : c[k]} strokeWidth={1.2} />
      {txt(theme, x + w / 2, y + (sub ? h / 2 - 3 : h / 2 + 5), title, 12.5, "middle", theme.text.primary)}
      {sub ? txt(theme, x + w / 2, y + h / 2 + 15, sub, 11, "middle") : null}
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, key: string) => (
    <g key={key}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={theme.text.tertiary} strokeWidth={1.2} />
      {x1 === x2 ? <path d={"M" + (x2 - 5) + " " + (y2 - 6) + " l5 6 l5 -6"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
        : <path d={"M" + (x2 - 6) + " " + (y2 - 5) + " l6 5 l-6 5"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 372" role="img" aria-label="MLA 把 K 和 V 联合压缩成一个 512 维潜向量，并用单独的 64 维共享键承载 RoPE；缓存里只存这两部分">
      {txt(theme, 16, 22, "MLA 每个 token、每一层写入缓存的内容（维度取 DeepSeek-V2 / V3 的配置）", 13.5, "start", theme.text.primary)}
      {box(290, 38, 140, 40, "隐藏状态 h", "5120 维", null, "h")}
      {arrow(330, 78, 200, 104, "a1")}
      {arrow(390, 78, 540, 104, "a2")}
      {box(70, 106, 260, 50, "下投影 W_DKV", "联合压缩 K 与 V", 0, "dkv")}
      {box(410, 106, 260, 50, "W_KR + RoPE", "解耦出来的位置键", 2, "kr")}
      {arrow(200, 156, 200, 180, "a3")}
      {arrow(540, 156, 540, 180, "a4")}
      {box(70, 182, 260, 54, "潜向量 c_KV：512 维", "所有注意力头共享这一份", 0, "ckv")}
      {box(410, 182, 260, 54, "位置键 k_R：64 维", "所有头共享，负责位置信息", 2, "kpe")}
      {arrow(200, 236, 290, 262, "a5")}
      {arrow(540, 236, 430, 262, "a6")}
      <rect x={150} y={264} width={420} height={50} rx={9} fill={c[1]} fillOpacity={0.2} stroke={c[1]} strokeWidth={1.4} />
      {txt(theme, 360, 285, "写入 KV Cache：512 + 64 = 576 个数", 13.5, "middle", theme.text.primary)}
      {txt(theme, 360, 305, "对比：同样配置的标准多头注意力需缓存 2 × 128 头 × 128 维 = 32768 个数", 11.5, "middle")}
      {txt(theme, 16, 344, "为什么要单独留一条位置键：RoPE 依赖位置，若直接加在压缩后的 K 上，上投影就无法并入查询，", 11.5)}
      {txt(theme, 16, 362, "推理时得把所有历史 K、V 重新展开。拆开后，内容部分保持「可吸收」，位置部分单独缓存。", 11.5)}
    </svg>
  );
}

// ---------- ② 交互：Decode 吸收路径 vs Prefill 展开路径 ----------
function renderPaths(theme: Theme, path: Path) {
  const c = theme.dataviz.categorical;
  const decode = path === "decode";
  const k = decode ? 0 : 2;
  const steps = decode
    ? [
        { t: "新 token 的 q", s: "每个头一份查询" },
        { t: "q 乘上 W_UK", s: "上投影被「吸收」进查询" },
        { t: "直接对缓存做注意力", s: "K = V = 缓存的 c_KV（+k_R）" },
        { t: "输出乘上 W_UV", s: "再做输出投影" },
      ]
    : [
        { t: "读出缓存的 c_KV", s: "历史 token 的潜向量" },
        { t: "上投影展开", s: "还原每个头的 K 和 V" },
        { t: "按普通多头注意力计算", s: "查询多、计算密度高" },
        { t: "输出投影", s: "得到该层输出" },
      ];
  const w = 160, gap = 18, x0 = 14;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label={decode ? "Decode 路径：把上投影吸收进查询，直接在压缩缓存上做注意力" : "Prefill 路径：把缓存展开成每个头的 K、V，再按普通多头注意力计算"}>
      {txt(theme, 16, 22, decode ? "数据搬运友好路径（Decode）：注意力「看起来像多头，算起来像多查询」" : "计算友好路径（Prefill）：先展开，再用高计算密度的多头注意力", 13.5, "start", theme.text.primary)}
      {steps.map((s, i) => {
        const x = x0 + i * (w + gap);
        return (
          <g key={s.t}>
            <rect x={x} y={48} width={w} height={72} rx={9} fill={c[k]} fillOpacity={0.16} stroke={c[k]} strokeWidth={1.2} />
            {txt(theme, x + w / 2, 77, s.t, 12.5, "middle", theme.text.primary)}
            {txt(theme, x + w / 2, 99, s.s, 10.8, "middle")}
            {i < steps.length - 1 ? (
              <g>
                <line x1={x + w + 2} y1={84} x2={x + w + gap - 6} y2={84} stroke={theme.text.tertiary} strokeWidth={1.2} />
                <path d={"M" + (x + w + gap - 6) + " 79 l5 5 l-5 5"} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
              </g>
            ) : null}
          </g>
        );
      })}
      <rect x={14} y={142} width={692} height={92} rx={9} fill="none" stroke={theme.border.default} />
      {decode ? (
        <g>
          {txt(theme, 30, 168, "缓存读取：每个历史 token 只读 576 个数，128 个头共用同一份潜向量。", 12.5, "start", theme.text.primary)}
          {txt(theme, 30, 192, "代价：注意力的头维度变成 512 + 64，比普通的 128 + 64 更宽，单次计算量更大；", 12)}
          {txt(theme, 30, 212, "但 Decode 每步只有 1 个新查询，瓶颈在读缓存，所以省下的读取更划算。", 12)}
        </g>
      ) : (
        <g>
          {txt(theme, 30, 168, "Prefill 一次要处理整段提示词，查询很多，计算成为主要开销。", 12.5, "start", theme.text.primary)}
          {txt(theme, 30, 192, "展开后的头维度较小，矩阵乘更适合 GPU 的张量核心；展开只做一次，之后可复用。", 12)}
          {txt(theme, 30, 212, "代价：展开出的 K、V 需要临时空间；上下文很长时，vLLM 会按固定大小的工作区分块展开。", 12)}
        </g>
      )}
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [path, setPath] = useState<Path>("decode");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;

  const glossary: GlossRow[] = [
    { cat: "mla", term: "KV Cache", meaning: "推理时把每个历史 token 在每一层的键（K）和值（V）存下来，后面生成新 token 时直接复用，不用重算。", why: "它的大小决定能同时服务多少请求、能开多长的上下文；MLA 的目标就是把它压小。" },
    { cat: "mla", term: "MHA / GQA / MQA", meaning: "多头注意力、分组查询注意力、多查询注意力。后两者让多个查询头共享同一组 K、V，从而减少缓存。", why: "MLA 的比较对象。共享会牺牲一部分表达能力，MLA 走的是「压缩」而不是「共享」路线。" },
    { cat: "mla", term: "MLA（多头潜在注意力）", meaning: "把每个 token 的 K 和 V 联合压缩成一个低维潜向量，推理时只缓存这个潜向量。", why: "本期主题，位于推理链路中注意力层写缓存、Decode 读缓存的环节。" },
    { cat: "mla", term: "低秩联合压缩", meaning: "用一个较小的矩阵把高维向量投影到低维空间，K 和 V 共用同一个压缩结果。", why: "让一份 512 维潜向量同时代表所有头的 K 和 V。" },
    { cat: "mla", term: "潜向量 c_KV", meaning: "压缩后的那一小段向量，DeepSeek-V2 中为 512 维。", why: "KV Cache 里真正存的内容部分。" },
    { cat: "mla", term: "RoPE（旋转位置编码）", meaning: "按 token 的位置旋转查询和键向量，让注意力感知相对位置。", why: "它依赖位置，和「把上投影并入查询」冲突，所以 MLA 把它拆到单独的位置键上。" },
    { cat: "mla", term: "解耦 RoPE", meaning: "额外生成一个所有头共享的位置键和对应的位置查询，专门承载位置信息。", why: "保证内容部分仍可吸收；代价是每个 token 多缓存 64 维。" },
    { cat: "mla", term: "权重吸收", meaning: "利用矩阵乘法结合律，把 K 的上投影乘到查询一侧、把 V 的上投影乘到输出一侧。", why: "Decode 时不必把缓存展开成完整的 K、V，直接在压缩表示上算注意力。" },
    { cat: "mla", term: "Prefill / Decode", meaning: "Prefill 是一次性处理输入提示词；Decode 是之后每次只生成一个新 token。", why: "两者瓶颈不同：Prefill 偏计算，Decode 偏读取缓存，因此 MLA 为两者准备了不同的计算路径。" },
    { cat: "mla", term: "算术强度", meaning: "每从显存读一个字节，能做多少次计算。强度低说明受内存带宽限制。", why: "解释为什么 Decode 宁可多算一点，也要少读缓存。" },
    { cat: "news", term: "Persistent mode（持久模式）", meaning: "GPT-6.3 Astra 的一种模式，可围绕一个请求连续工作数小时，API 测试版最长 24 小时。", why: "AI 要闻：长时任务能力增强，同时会消耗明显更多 token。" },
    { cat: "news", term: "自动化 AI 研发风险", meaning: "用 AI 模型去训练、改进下一代 AI 模型所带来的失控或加速风险。", why: "Anthropic 把这一风险等级从「低」上调为「不确定」。" },
    { cat: "news", term: "国防授权法案（NDAA）", meaning: "美国国会每年审议的国防政策法案，规定军事项目与政策，本身不直接拨款。", why: "众议院程序性表决未通过，其中的芯片出口管制条款随之受阻。" },
    { cat: "news", term: "FISA 第 702 条", meaning: "允许美国情报机构在无个别搜查令的情况下监控境外外国人通信的授权条款。", why: "其延期与国防法案的程序性表决捆绑，表决失败后仍待处理。" },
    { cat: "news", term: "电网阻塞", meaning: "发电量足够，但部分输电线路容量不够，无法把电送到需要的地方。", why: "DeepMind 的 CANOS 模型尝试在毫秒级找到绕开瓶颈的电力调度方案。" },
    { cat: "news", term: "世界行动模型", meaning: "结合对世界的理解和动作预测、用于控制机器人的模型。", why: "Black Forest Labs 收购 mimic robotics 后计划推出 FLUX 世界行动模型。" },
    { cat: "news", term: "TGA（The Game Awards）", meaning: "一年一度的全球游戏颁奖典礼，同时集中发布新作预告。", why: "本期游戏要闻的主要来源。" },
  ];
  const glossRows = glossary.filter((g) => gloss === "all" || g.cat === gloss);

  return (
    <Page
      title="每日资讯 · 2026-12-12"
      summary="整理北京时间 12 月 11 日上午至 12 月 12 日上午约 24 小时内五个领域的要闻，并用机制图、路径切换和显存对比讲解 MLA（多头潜在注意力）如何压缩 KV Cache。"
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
            { label: "AI 每日一学：MLA", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 发布 GPT-6.3 Astra；Anthropic 上调自动化 AI 研发风险评级；Black Forest Labs 收购 mimic robotics", "长时任务模型能力继续提升；前沿实验室开始公开讨论研发加速风险；生成式 AI 公司进入机器人全栈"],
              ["科技", "六国边境与移民系统漏洞暴露护照数据；澳大利亚遭遇网络攻击潮；DeepMind 发布电网阻塞调度模型", "关键公共系统安全受关注；AI 与网络安全风险成为政府议题；AI 进入能源基础设施调度"],
              ["政治", "习近平将赴迈阿密出席 G20 峰会；艾森科特就任以色列总理；特朗普称普京同意节日停火；日本在北海道部署远程导弹", "年底多边外交与中东、俄乌、东北亚局势同时出现变化"],
              ["人文", "贝努小行星样本发现生命磷化学线索；嫦娥六号月壤发现月球液态水活动记录；中国古代青铜器展在那不勒斯开幕", "生命起源研究补上关键拼图；月球水研究获得新证据；中意文明交流延续"],
              ["游戏", "TGA 2026：《GTA 6》获年度游戏；《影之刃零》《燕云十六声》获奖；《生化奇兵》公布重制版与新作", "年度奖项落定，国产游戏再获两项大奖；经典 IP 回归"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 发布新旗舰模型 GPT-6.3 Astra，首次可直接理解音频和视频", detail: "模型已在 ChatGPT、Codex 和 API 上线。新增的持久模式可围绕一个请求连续工作数小时，API 测试版最长 24 小时，但会消耗明显更多 token。OpenAI 称 Plus、Pro、Business 用户的 GPT-6.3 Astra 用量是 GPT-6.2 Astra 的 3 倍，API 标准与快速模式的服务速度提升 25%。", meta: "OpenAI 官方博客 · OpenAI 文档 · 2026-12-11" },
              { lead: "02", title: "Anthropic 将自动化 AI 研发带来的灾难性风险评级从「低」上调为「不确定」", detail: "Anthropic 表示，尚未实现完全自动化的 AI 研发，但已看到模型自行从头到尾做出可直接用于生产的改进。上调的一个核心原因是安全：公司认为目前没有前沿模型开发者的安全措施足以阻止资金雄厚、手段高超的窃取者。公司称已将下一个前沿模型的预训练推迟到 1 月。", meta: "Anthropic 官方 · 2026-12-10" },
              { lead: "03", title: "Black Forest Labs 收购苏黎世机器人公司 mimic robotics，成立机器人部门", detail: "mimic 的 60 多人加入，将以 Black Forest Labs Robotics 的名义运营，向制造商部署端到端机器人系统，并通过开放权重、API 和企业产品提供 FLUX 世界行动模型。苏黎世成为该公司继弗赖堡、旧金山之后的第三个据点，团队超过 175 人。", meta: "Black Forest Labs 官方 · 2026-12-10" },
              { lead: "04", title: "TIME 将 Anthropic CEO Dario Amodei 选为 2026 年度人物", detail: "TIME 主编撰文解释了这一选择，称 Amodei 是「这个令人目眩时刻的作者」。这一评选反映出 AI 及其风险讨论在 2026 年的公共关注度。", meta: "TIME · MIT Technology Review · 2026-12-10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Introducing GPT-6.3 Astra", site: "OpenAI", href: "https://openai.com/index/introducing-gpt-6-3-astra/" },
              { title: "GPT-6.3 Astra in ChatGPT, Codex, and the API", site: "OpenAI Docs", href: "https://learn.chatgpt.com/docs/whats-new/gpt-63-astra" },
              { title: "Updating the alignment and AI R&D risk assessments", site: "Anthropic", href: "https://www.anthropic.com/news/risk-report-updates" },
              { title: "Black Forest Labs acquires mimic robotics", site: "Black Forest Labs", href: "https://bfl.ai/blog/black-forest-labs-acquires-mimic-robotics" },
              { title: "Why Dario Amodei Is TIME's 2026 Person of the Year", site: "TIME", href: "https://time.com/article/2026/12/10/person-of-the-year-2026-dario-amodei-choice/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "安全研究员称六国边境与移民系统存在漏洞，尼日利亚约 83 万份旅行申请可被访问", detail: "研究员 Eaton Zveare 在 Black Hat Europe 介绍，他在一年多时间里研究了尼日利亚、埃塞俄比亚、斐济、斯里兰卡、赞比亚和加纳的系统。报道称，暴露的信息涉及比尔·盖茨、哈里王子、英国前首相约翰逊和布莱尔、OpenAI CEO 奥尔特曼等人的护照资料。", meta: "TheCable · AP（经转载）· 2026-12-11" },
              { lead: "02", title: "澳大利亚总理阿尔巴尼斯称 AI 是本周网络攻击潮的重要因素，将赴美会见三大 AI 公司 CEO", detail: "澳大利亚本周多家机构遭网络攻击，涉及 Woolworths、NAB、澳大利亚邮政、Wesfarmers 等。阿尔巴尼斯表示，将在访美期间与 Amodei、Altman、Pichai 讨论 AI 驱动的网络攻击，并重申计划在 2027 年初立法制定国家 AI 标准。", meta: "Forbes Australia · 2026-12-11" },
              { lead: "03", title: "Google DeepMind 发布 CANOS-PST 与 CANOS-Switch，毫秒级寻找缓解电网阻塞的方案", detail: "两个模型分别通过移相变压器调节线路潮流、通过变电站开关改变电网连接方式，把电力绕开过载线路。DeepMind 称，在基于真实网络的模拟中，模型能在毫秒级找到方案，比传统方法快几个数量级，且不必依赖代价高昂的发电调整。", meta: "Google DeepMind · 2026-12-11" },
            ]}
          />
          <LinkCards
            links={[
              { title: "How hacker accessed 830,000 passports in Nigeria's border system breach", site: "TheCable", href: "https://www.thecable.ng/bill-gates-boris-johnson-how-hacker-accessed-830000-passports-in-nigerias-border-system-compromise/" },
              { title: "Albanese to meet Altman, Amodei and Pichai on cyberattacks", site: "Forbes Australia", href: "https://www.forbes.com.au/news/innovation/albanese-cyberattacks-openai-anthropic-google-ceos/" },
              { title: "Easing Power Grid Congestion with CANOS-PST & CANOS-Switch", site: "Google DeepMind", href: "https://deepmind.google/blog/canos-pst-and-canos-switch-easing-power-grid-congestion/" },
              { title: "The Download: AI's IVF gamble and Nvidia's anti-smuggling plan", site: "MIT Technology Review", href: "https://www.technologyreview.com/2026/12/11/1152456/the-download-ai-ivf-biocreep-nvidia-chip-smuggling/" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "习近平将于 12 月 13 日至 16 日赴美国迈阿密出席二十国集团领导人第二十一次峰会", detail: "外交部发言人毛宁介绍，习近平将出席峰会并发表重要讲话，围绕「促进经济增长和繁荣」主题阐述中方立场主张。", meta: "新华社 · 2026-12-11" },
              { lead: "02", title: "以色列国会批准艾森科特内阁，艾森科特取代内塔尼亚胡出任总理", detail: "国会以 58 票赞成、50 票反对、11 票弃权通过内阁名单。新政府涵盖从左翼到右翼的政治力量，利伯曼拟任国防部长、拉皮德拟任外交部长。内塔尼亚胡表示将带领反对党推翻新政府。", meta: "联合早报 · 2026-12-11" },
              { lead: "03", title: "特朗普称普京同意俄乌节日停火，并完成数千人换囚安排", detail: "特朗普称双方同意在 12 月 31 日至 1 月 2 日、1 月 6 日至 8 日暂停战斗。泽连斯基表示支持停火提议，并称讨论中的日期还包括 12 月 24 日至 26 日。美方称换囚涉及双方各 1702 人、共 3404 人。停火尚未正式落实。", meta: "ABC News · AP（经转载）· 2026-12-11" },
              { lead: "04", title: "日本在北海道上富良野驻屯地部署 25 式高速滑空弹", detail: "这是日本部署的第 3 套陆基反击导弹系统，驻地距俄控国后岛约 250 公里。俄罗斯此前表示将采取反制措施；日本官房长官称，相关能力是为了通过威慑降低本土遭受攻击的可能性。", meta: "中央社 · 2026-12-11" },
              { lead: "05", title: "美国众议院以 197 票赞成、224 票反对，否决启动 1.15 万亿美元国防授权法案辩论的程序性议案", detail: "14 名共和党议员与民主党一起投下反对票。法案草案包含加强对华先进芯片出口管制等内容，程序性表决失败使其推进受阻；捆绑在其中的 FISA 第 702 条延期也未获通过。", meta: "中央社 · 2026-12-11" },
            ]}
          />
          <LinkCards
            links={[
              { title: "习近平将赴美国出席二十国集团领导人峰会", site: "新华网", href: "https://www.news.cn/politics/leaders/20261211/b941e01b7a5348dfbb066070dc44667d/c.html" },
              { title: "终结内坦亚胡强人执政 艾森科特任以色列总理", site: "联合早报", href: "https://www.zaobao.com.sg/news/world/story20261211-10140651" },
              { title: "Trump says Putin agreed to holiday ceasefire in Ukraine", site: "ABC News", href: "https://abcnews.com/Politics/trump-putin-agreed-holiday-ceasefire-ukraine/story?id=138854291" },
              { title: "日本北海道部署長程飛彈 恐加劇與莫斯科緊張情勢", site: "中央社", href: "https://www.cna.com.tw/news/aopl/202612110155.aspx" },
              { title: "美國防授權法案闖關失敗 1.15兆美元軍事計畫受阻", site: "中央社", href: "https://www.cna.com.tw/news/aopl/202612110018.aspx" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "贝努小行星样本中发现三磷酸根和含磷酯键的有机分子", detail: "OSIRIS-REx 样本分析团队在两篇论文中报告了这一发现，相关成果发表于 Nature 和 Nature Astronomy。研究负责人 Dante Lauretta 称，碳-氧-磷键和三磷酸根此前从未在地外样本中发现，这一结果补齐了现代生物化学的「前生命分子清单」。", meta: "EurekAlert · NASA · 2026-12-11" },
              { lead: "02", title: "嫦娥六号月壤中发现纳米级磁铁矿细脉，首次为月球曾有液态水活动提供岩石学证据", detail: "南京大学与国家纳米科学中心联合团队在一粒约 80 微米长的月壤颗粒裂隙中，发现沿壁生长、宽不足 200 纳米的磁铁矿细脉。团队认为，陨石撞击产生的热量可能使地下水冰短暂融化。成果发表于 Geochimica et Cosmochimica Acta。", meta: "南京大学 · 2026-12-08 发布，12 月 11 日前后广泛报道" },
              { lead: "03", title: "「吉金铸史——青铜器里的古代中国」展览在意大利那不勒斯国家考古博物馆开幕", detail: "展览 12 月 9 日开幕，持续至 2027 年 3 月 8 日，展出来自中国国家博物馆的 100 组青铜器，其中 18 件为国家一级文物。这是对今年国博举办的庞贝主题展览的回访，构成两馆交流的闭环。", meta: "新华社 · 2026-12-11" },
              { lead: "04", title: "近 200 个野生秀丽隐杆线虫种群研究揭示集体行为如何演化", detail: "马克斯·普朗克动物行为研究所等机构分析了全球采集的 194 个野生种群，发现线虫在食物周围聚集的持续时间与海拔相关，并关联到 X 染色体上一个不包含已知 npr-1 基因的区域。具体选择压力仍不清楚。成果发表于 Science Advances。", meta: "Phys.org · 马克斯·普朗克学会 · 2026-12-11" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Bennu sample reveals life's phosphorus chemistry", site: "EurekAlert", href: "https://www.eurekalert.org/news-releases/1155657" },
              { title: "NASA's Asteroid Bennu Sample Yields Phosphorous Critical for Life", site: "NASA", href: "https://science.nasa.gov/missions/osiris-rex/asteroid-bennu-sample-phosphourous-critical-for-life/" },
              { title: "GCA：嫦娥六号月壤中发现月球液态水活动记录", site: "南京大学", href: "https://es.nju.edu.cn/fc/ad/c22449a851117/page.htm" },
              { title: "通讯｜中国古代青铜器展亮相意大利那不勒斯", site: "新华网", href: "https://www.xinhuanet.com/20261211/6dd526444f8e4ffcbfb0967018d26de0/c.html" },
              { title: "Wild worms reveal how collective behavior evolves", site: "Phys.org", href: "https://phys.org/news/2026-12-wild-worms-reveal-behavior-evolves.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "TGA 2026：《GTA 6》获年度游戏，并拿下最佳游戏指导、最佳叙事等多项大奖", detail: "北京时间 12 月 11 日上午，颁奖典礼在洛杉矶举行。北京日报报道《GTA 6》共获 8 项大奖；任天堂方面，《塞尔达传说：时之笛》获最佳艺术指导，《宝可梦 Pokopia》获最佳模拟/策略游戏和最佳家庭游戏。", meta: "Nintendo Life · 北京日报 · 2026-12-11" },
              { lead: "02", title: "《影之刃零》获最佳动作游戏，《燕云十六声》获最佳移动游戏", detail: "灵游坊开发的《影之刃零》本届获得 5 项提名，是继 2024 年《黑神话：悟空》后国产游戏第二次获得最佳动作游戏。网易旗下 Everstone 开发的《燕云十六声》获奖，是网易自研游戏首次获得最佳移动游戏。", meta: "北京日报 · 2026-12-11" },
              { lead: "03", title: "2K 公布《生化奇兵》全面重制版与系列新作《BioShock Memento Mori》", detail: "重制版计划 2028 年初登陆 PS5、Xbox Series X|S 和 PC；新作由更名为 Lightkeeper 的原 Cloud Chamber 开发，排在重制版之后推出。", meta: "Take-Two 官方 · 2026-12-10（美国时间）" },
              { lead: "04", title: "《崩坏：星穹铁道》宣布与《最终幻想 VII 重制版》系列联动，蒂法将成为可玩角色", detail: "HoYoverse 与 Square Enix 在 TGA 上公布联动，计划于 2027 年第三季度上线。", meta: "Siliconera · 2026-12-10" },
              { lead: "05", title: "Shift Up 与三上真司的新工作室 Unbound 公布三款新游戏", detail: "三款作品分别是 Project Sanguis、Codename: Rain 和 LUFONA: Lior's Nocturne，均由 Shift Up 发行、Unbound 开发。", meta: "VGC · 2026-12-11" },
            ]}
          />
          <LinkCards
            links={[
              { title: "The Game Awards GOTY For 2026 Is Grand Theft Auto 6", site: "Nintendo Life", href: "https://www.nintendolife.com/news/2026/12/the-game-awards-goty-for-2026-is-grand-theft-auto-6" },
              { title: "游戏界「奥斯卡」连下两城！两款国产武侠游戏同日登顶", site: "北京日报", href: "http://news.bjd.com.cn/2026/12/11/12063572.shtml" },
              { title: "A New Era of BioShock Begins Now", site: "Take-Two", href: "http://www.take2games.com/ir/news/new-era-bioshock-begins-now" },
              { title: "Tifa Heads to Honkai: Star Rail in FFVII Crossover", site: "Siliconera", href: "https://www.siliconera.com/tifa-heads-to-honkai-star-rail-in-ffvii-crossover/" },
              { title: "Shinji Mikami's studio Unbound and Shift Up announce three new games", site: "VGC", href: "https://www.videogameschronicle.com/news/shinji-mikamis-studio-unbound-and-shift-up-announce-three-new-games-at-the-game-awards/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：MLA（多头潜在注意力）与 KV Cache 压缩" id="learn" caption="聚焦推理服务链路中「注意力层写入、Decode 读取 KV Cache」这一环">
          <Callout lead="一句话">
            MLA 不让每个注意力头各存一份 K 和 V，而是把它们联合压缩成一个所有头共享的低维潜向量，再加一小段位置键；Decode 时通过「权重吸收」直接在这份压缩缓存上计算注意力。
          </Callout>

          <Section heading="① 链路位置与核心瓶颈">
            {renderChain(theme)}
            <Text>标准多头注意力中，每个 token 在每一层都要为每个头保存 K 和 V。上下文越长、并发越多，KV Cache 占用的显存越多，能同时服务的请求就越少；Decode 每生成一个 token，都要把历史 KV 从显存读一遍，读取量直接决定这一步的速度。</Text>
          </Section>

          <Section heading="② 底层机制：联合压缩与解耦 RoPE">
            {renderMechanism(theme)}
            <Text>隐藏状态先经下投影得到 512 维潜向量，需要时再经上投影还原出各头的 K 和 V。位置信息交给单独的 64 维共享键，这样内容部分的上投影才能在推理时并入查询。</Text>
          </Section>

          <Section heading="③ 数据与张量流转：Decode 与 Prefill 两条路径">
            <Segmented<Path>
              value={path}
              onChange={setPath}
              options={[
                { value: "decode", label: "Decode：吸收路径" },
                { value: "prefill", label: "Prefill：展开路径" },
              ]}
            />
            {renderPaths(theme, path)}
            <Text>vLLM 的 MLA 实现文档把两条路径分别称为「数据搬运友好」和「计算友好」，并说明目前按调度器给出的 prefill / decode 标签来选择。</Text>
          </Section>

          <Section heading="④ 量化直觉（按 DeepSeek-V2 配置推算，BF16）" caption="配置：60 层、128 头、每头 128 维、潜向量 512 维、位置键 64 维。柱长为每层每个 token 需要缓存的元素个数">
            <Bars
              bars={[
                { label: "标准多头注意力 MHA", value: 32768, display: "32768 个" },
                { label: "分组查询注意力 GQA（8 组）", value: 2048, display: "2048 个" },
                { label: "MLA（512 + 64）", value: 576, display: "576 个" },
                { label: "多查询注意力 MQA", value: 256, display: "256 个" },
              ]}
            />
            <Grid columns={2}>
              <Section heading="全模型每 token 缓存">
                <Table
                  columns={["注意力类型", "每 token", "32 请求 × 32K token"]}
                  rows={[
                    ["MHA", "3840 KiB", "3840 GiB"],
                    ["GQA（8 组）", "240 KiB", "240 GiB"],
                    ["MLA", "67.5 KiB", "67.5 GiB"],
                    ["MQA", "30 KiB", "30 GiB"],
                  ]}
                  align={["start", "end", "end"]}
                />
              </Section>
              <Section heading="论文报告的实测">
                <Table
                  columns={["指标", "DeepSeek-V2 对比 DeepSeek 67B"]}
                  rows={[
                    ["KV Cache", "减少 93.3%"],
                    ["单节点 8 张 H800 生成吞吐", "超过 5 万 token/s，为 5.76 倍"],
                  ]}
                />
              </Section>
            </Grid>
            <Text>推算只按元素个数和 BF16 计算，不含分页、对齐等额外开销。论文的 93.3% 是与 DeepSeek 67B 相比，且部署时还叠加了 FP8 权重和平均 6 bit 的 KV 量化，不能全部归因于 MLA。</Text>
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <Table
              columns={["方面", "代价或限制"]}
              rows={[
                ["模型结构", "MLA 是训练时就确定的架构，已训练好的普通模型不能直接改用，需要重新训练或专门转换。"],
                ["Decode 计算", "吸收后注意力头维度变为 512 + 64，比普通头更宽，计算量上升；只有在瓶颈是读取缓存时才划算。"],
                ["Prefill 显存", "展开路径会临时生成各头的 K、V，长上下文时需要分块展开，并管理工作区。"],
                ["位置键", "解耦 RoPE 让每个 token 多存 64 维，也让缓存布局和普通模型不同，推理框架需要专门的 kernel 和缓存格式。"],
                ["张量并行", "潜向量由所有头共享，跨卡切分注意力头时，缓存的切分和复制方式需要单独设计。"],
              ]}
            />
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "DeepSeek-V2: A Strong, Economical, and Efficient Mixture-of-Experts Language Model（MLA 原始论文，见 2.1 节）", site: "arXiv", href: "https://arxiv.org/abs/2405.04434" },
                { title: "vLLM MLA attention：Decode 吸收路径与 Prefill 展开路径的实现说明", site: "vLLM Docs", href: "https://docs.vllm.ai/en/latest/api/vllm/model_executor/layers/attention/mla_attention/" },
                { title: "DeepSeek-V2 开源模型与代码", site: "GitHub", href: "https://github.com/deepseek-ai/DeepSeek-V2" },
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
              { value: "mla", label: "每日一学" },
              { value: "news", label: "新闻" },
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


