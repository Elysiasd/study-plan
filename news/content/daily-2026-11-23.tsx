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
type SpecView = "vanilla" | "round" | "compare";
type GlossCat = "all" | "infra" | "decode" | "metric" | "news";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const SPEC_CAPTION: Record<SpecView, string> = {
  vanilla: "示意：普通 Decode 每写出 1 个词，就要把目标模型完整跑一遍。要得到 4 个词，目标模型就得串行前向 4 次。瓶颈通常不是算力，而是反复把权重和 KV 从显存里读出来。",
  round: "示意：草稿模型先连续写出 5 个候选词，目标模型用一次前向并行给这 5 个位置打分。前 3 个被接受，第 4 个被拒绝，再由目标模型给出 1 个修正词，后面的候选全部丢弃。目标模型只跑 1 次，就落下 4 个最终词。",
  compare: "示意对比：左侧是 4 次串行目标前向；右侧草稿 5 步各按目标模型 10% 耗时估算，再加上 1 次校验，总耗时约 1.5 次目标前向，4÷1.5≈2.7 倍。这是帮助建立数量级的换算，不是某次集群的实测加速比。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "infra", term: "投机解码", meaning: "先用更便宜的草稿模型猜接下来几个词，再用大模型一次校验；猜对的留下，猜错的从第一处错误改掉。", why: "它处在在线推理的 Decode 阶段，专门减少大模型必须串行运行的次数，从而降低逐词生成的时延。" },
  { cat: "infra", term: "草稿模型", meaning: "体积更小、跑得更快的模型，负责提出一段候选后续词。", why: "草稿质量决定接受率。太弱则经常被拒绝，加速消失；太大则自身也变慢，会吃掉省下来的时间。" },
  { cat: "infra", term: "目标模型", meaning: "真正要对外提供结果的那个大模型。校验通过后，输出分布应与只跑它时一致。", why: "投机解码的价值在于：不改它的结构、不必重新训练，也能让它每次前向多落下几个词。" },
  { cat: "decode", term: "投机采样", meaning: "按目标模型的概率决定接受还是拒绝草稿词，并在拒绝处从修正分布里再抽一个词。", why: "这样可以在加速的同时保持输出分布不变，而不只是做贪心比对。" },
  { cat: "decode", term: "一次并行校验", meaning: "把草稿词当作已知前缀，目标模型用因果掩码在一次前向里给多个位置同时打分。", why: "Decode 常受显存带宽限制，多算几个位置的增量成本往往低于再完整跑许多遍。" },
  { cat: "decode", term: "拒绝与回滚", meaning: "从左到右检查，碰到第一个不被接受的词就停止；其后的草稿词和对应 KV 都要丢掉。", why: "后面的词是建立在错误前缀上的，不能留。KV Cache 也要回到拒绝点，再写入修正词。" },
  { cat: "metric", term: "接受率", meaning: "草稿词最终被目标模型留下的比例，常用 α 表示。", why: "接受率高，一次校验就能落下更多词；任务很难或草稿很弱时，加速会迅速缩小，甚至变慢。" },
  { cat: "metric", term: "草稿长度 γ", meaning: "每一轮让草稿模型连续猜测的词数。", why: "太短则一次校验收益有限，太长则后面的词更容易猜错，白做的草稿步数也会增加。" },
  { cat: "metric", term: "无损加速", meaning: "加速之后，词的概率分布与只使用目标模型时相同，而不是换了一种近似生成。", why: "这是 Leviathan 等人和 DeepMind 同期工作共同强调的性质，也是它能直接接到现有线上模型上的原因。" },
  { cat: "infra", term: "显存带宽瓶颈", meaning: "Decode 时每次只算一个词，芯片往往在等权重和 KV 从显存读出，计算单元却没有吃满。", why: "正因有空余算力，才适合一边跑草稿、一边把目标模型的一次前向摊到多个词上。" },
  { cat: "news", term: "困惑度 / log-perplexity", meaning: "衡量模型平均下来对下一个词有多「不意外」。越低表示预测越好；OpenAI 文中用的是对数困惑度。", why: "Pachocki 提议把它当作实验室之间可比较的进度尺，并作为共同安全上限的候选度量。" },
  { cat: "news", term: "零数据保留（ZDR）", meaning: "一种服务承诺：请求只用于当场推理，提示不应被存储或另作他用。", why: "OpenRouter 在事件后移除了 125 个端点的 ZDR 资格。安全研究指出，若流量在入口就被复制，仅有这个标记并不能保护提示。" },
  { cat: "news", term: "金丝雀令牌", meaning: "埋进提示里的独一无二的链接或密钥。它只可能在这一处被看到，一旦有人拿去使用，就说明提示被读过或被拷走过。", why: "Dragos 用这种方法发现部分推理托管方的提示处理与对外政策不符，并促使 OpenRouter 下线部分供应商。" },
  { cat: "news", term: "配载与平衡系统", meaning: "航班起飞前计算飞机多重、重心在哪里的系统，直接关系到是否能安全起飞。", why: "达美此次故障就出在这套自动化配载系统上，机组一度改用手工作业，亚特兰大枢纽大面积延误。" },
  { cat: "news", term: "COP31 封面决定", meaning: "气候大会试图通过的总体政治文件，用来给两年谈判收口并给出方向。", why: "周日的草案因未写入化石燃料及相关表述，被欧盟等拒绝，大会最终没有通过总体协议。" },
  { cat: "news", term: "大学修学能力考试（修能）", meaning: "韩国一年一度的大学入学考试，社会压力极高，常被视为影响人生路径的关键考试。", why: "为防人工智能辅助作弊而临时改规则，引发混乱，教育部长因此辞职。" },
  { cat: "news", term: "《因陀罗普拉斯特哈公报》", meaning: "上海合作组织首届文明对话论坛在新德里通过的成果文件，名称取自德里的古称。", why: "它把文化合作、联合申报世界遗产、文献数字化和负责任使用人工智能写进了多边文本。" },
  { cat: "news", term: "NROL-136 / 增殖架构", meaning: "美国国家侦察局的一次保密卫星发射任务；增殖架构指用更多、较小型的卫星组成星座，而不是只靠少量大型卫星。", why: "这次发射是该局今年的第四次增殖发射，官方称正在部署美国政府史上规模最大的卫星星座。" },
  { cat: "news", term: "NVFP4", meaning: "一种较低位数的浮点存储格式，用来压缩模型权重、减小显存占用。", why: "Sarvam 把 105B 模型的 NVFP4 权重放到约 65GB，以便在单张工作站 GPU 上部署。" },
];

function barFill(theme: Theme, kind: "draft" | "verify" | "accept" | "reject" | "fix" | "target" | "idle"): string {
  if (kind === "draft") return theme.dataviz.categorical[4] ?? theme.fill.secondary;
  if (kind === "verify") return theme.dataviz.categorical[0];
  if (kind === "accept") return theme.dataviz.categorical[2];
  if (kind === "reject") return theme.dataviz.categorical[3];
  if (kind === "fix") return theme.dataviz.categorical[1];
  if (kind === "target") return theme.dataviz.categorical[0];
  return theme.fill.secondary;
}

function renderVanilla(theme: Theme) {
  const tokens = ["词1", "词2", "词3", "词4"];
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="普通逐词解码时间线示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        普通 Decode（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意，不是实测轨迹
      </text>
      {tokens.map((label, i) => {
        const x = 48 + i * 165;
        return (
          <g key={label}>
            <rect x={x} y={70} width={148} height={52} rx={8} fill={barFill(theme, "target")} />
            <text x={x + 74} y={102} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16}>
              目标前向 {i + 1}
            </text>
            <text x={x + 74} y={148} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
              只落下 {label}
            </text>
          </g>
        );
      })}
      <text x="48" y="200" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        4 个词 = 目标模型串行 4 次。每一步都要重新读取权重和历史 KV。
      </text>
      <text x="48" y="232" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        前缀缓存能缩短 Prefill，但不会取消这种「一词一次」的 Decode 循环。
      </text>
    </svg>
  );
}

function renderRound(theme: Theme) {
  const draft = [
    { label: "A", kind: "accept" as const, note: "接受" },
    { label: "B", kind: "accept" as const, note: "接受" },
    { label: "C", kind: "accept" as const, note: "接受" },
    { label: "D", kind: "reject" as const, note: "拒绝" },
    { label: "E", kind: "reject" as const, note: "丢弃" },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 360" role="img" aria-label="投机解码一轮接受与拒绝示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        投机解码的一轮（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意，不是某次真实轨迹
      </text>
      <text x="48" y="64" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        草稿模型连续提出 5 个词
      </text>
      {draft.map((t, i) => {
        const x = 48 + i * 130;
        return (
          <g key={t.label}>
            <rect x={x} y={80} width={112} height={56} rx={8} fill={barFill(theme, t.kind)} />
            <text x={x + 56} y={104} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
              {t.label}
            </text>
            <text x={x + 56} y={124} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
              {t.note}
            </text>
          </g>
        );
      })}
      <rect x="48" y="168" width="372" height={48} rx={8} fill={barFill(theme, "verify")} />
      <text x="234" y="198" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16}>
        目标模型一次并行校验
      </text>
      <rect x="436" y="168" width="200" height={48} rx={8} fill={barFill(theme, "fix")} />
      <text x="536" y="198" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16}>
        修正词 D′
      </text>
      <text x="48" y="248" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        最终落下：A B C D′。E 建立在错误前缀上，连同对应 KV 一起回滚。
      </text>
      <text x="48" y="280" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        论文图 1 的直觉与此相同：绿色是被接受的草稿，红色是拒绝，蓝色是修正。
      </text>
      <text x="48" y="312" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        颜色：绿=接受，红=拒绝/丢弃，蓝=修正，青=目标模型校验。
      </text>
    </svg>
  );
}

function renderCompare(theme: Theme) {
  return (
    <svg width="100%" viewBox="0 0 720 320" role="img" aria-label="普通解码与投机解码耗时对比示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        同样落下 4 个词的耗时对照（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意换算，不是实测
      </text>
      <text x="48" y="72" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        普通 Decode
      </text>
      <rect x="48" y="84" width="640" height="40" rx="8" fill={barFill(theme, "target")} />
      <text x="368" y="110" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15}>
        4 次目标前向（相对耗时 4.0）
      </text>
      <text x="48" y="160" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        投机解码一轮
      </text>
      <rect x="48" y="172" width="80" height="40" rx="8" fill={barFill(theme, "draft")} />
      <text x="88" y="198" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
        草稿 0.5
      </text>
      <rect x="136" y="172" width="160" height="40" rx="8" fill={barFill(theme, "verify")} />
      <text x="216" y="198" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
        校验 1.0
      </text>
      <text x="310" y="198" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={15}>
        合计约 1.5，4÷1.5≈2.7 倍
      </text>
      <text x="48" y="248" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        假设草稿 5 步总耗时 = 目标前向的 50%（每步约 10%），且本轮接受 3 个词并加 1 个修正词。
      </text>
      <text x="48" y="280" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        若接受率很低，草稿时间会变成纯开销，总耗时可能超过普通 Decode。
      </text>
    </svg>
  );
}

function renderSpec(theme: Theme, view: SpecView) {
  if (view === "vanilla") return renderVanilla(theme);
  if (view === "round") return renderRound(theme);
  return renderCompare(theme);
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [specView, setSpecView] = useState<SpecView>("vanilla");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-23"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 22 日上午至 11 月 23 日上午约 24 小时内五个领域的要闻，并用示意图讲解推理服务 Decode 阶段的投机解码，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        COP31 在安塔利亚超时两天后闭幕，未能通过总体气候协议。OpenAI 首席科学家提议把困惑度作为行业可比较的进度与安全度量；达美航空配载系统故障，导致全美超过 1600 个航班延误。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          { value: "无最终协议", label: "COP31 闭幕结果", detail: "谈判超时两天，成为有记录以来会期最长的一届气候大会，仍未通过总体政治文件" },
          { value: "75%", label: "OpenAI 故障峰值失败率", detail: "11 月 21 日 13:48–17:21 太平洋时间，付费与免费 ChatGPT 均受影响，官方事后复盘已发布" },
          { value: "2×–3×", label: "投机解码论文墙钟加速", detail: "Leviathan 等人在 T5-XXL 上相对当时 T5X 实现的结果，输出保持不变；不是任意线上集群的保证" },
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
            { label: "AI 每日一学：投机解码", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "OpenAI 首席科学家公开内部困惑度并提议作为共同安全度量；OpenRouter 下线三家推理供应商；Sarvam 发布新的 105B 开放权重检查点", "安全治理、推理供应链信任，以及开源小成本对话模型，同时成为焦点"],
              ["科技", "OpenAI 因 Postgres 只读副本故障出现约 3.5 小时大面积中断；达美航空配载系统故障致超 1600 航班延误；SpaceX 为美国国家侦察局发射 NROL-136", "云服务、民航关键系统和航天发射，都在同一时间窗口受到关注"],
              ["政治", "COP31 未能通过总体协议；中石油集团副总经理谢军被查；伊朗称霍尔木兹附近再有两艘油轮触雷", "气候多边机制受挫，同时国内反腐与中东海上局势继续发酵"],
              ["人文", "韩国教育部长因高考防人工智能作弊混乱辞职；上合组织通过文明对话公报；香港「亚裔艺采+2026」举行", "教育公平、区域文明对话和公开文化活动，构成当天的社会文化主线"],
              ["游戏", "《以撒的结合》开发方紧急移除未披露的人工智能生成音乐；《暗黑地牢 II》公布竞技场扩展包预告", "生成式内容是否事先告知，以及老牌系列的新玩法，是今天能核实的两条主线"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="安全度量、推理供应链与新的开放权重检查点">
          <Rows
            rows={[
              {
                lead: "01",
                title: "OpenAI 首席科学家发文：用困惑度衡量智力底盘，并讨论共同开发上限",
                detail: "11 月 22 日，OpenAI 首席科学家 Jakub Pachocki 发表《Perplexity and Intelligence》。他认为，现代人工智能的关键进展，主要来自把一个压缩器（也就是预测器）训练得更好；因此主张把困惑度（或等价的交叉熵损失）作为实验室之间可比较的度量，并用于共同安全标准。他公布了本公司内部评测集上的对数困惑度：GPT-3.5 约 0.99，对应流畅对话并构成最初 ChatGPT 的基础；GPT-4 约 0.91，已能较好地使用思维链；损失降到 0.8 以下后，出现了网络安全与数学等领域的「变革性」能力；约 0.76 时，模型开始给出突破性的数学结果。他估计，进入约 0.68–0.7 区间还可能出现新能力，并提议在监控能力达到明确里程碑之前，行业先约定共同上限。文章也写明：不同实验室的数据与评测集不同，直接横比仍有困难。TechCrunch 援引 Altman 的评价称，这是「OpenAI 近来发布的最重要内容之一」。",
                meta: "OpenAI 官方博客 · TechCrunch · 11 月 22 日",
              },
              {
                lead: "02",
                title: "OpenRouter 下线三家推理供应商，并取消 125 个端点的零数据保留资格",
                detail: "OpenRouter 11 月 22 日宣布，在安全研究者报告部分推理供应商出现数据泄露、或其数据处理与对外政策不符之后，已将三家供应商移出平台，取消 125 个端点的零数据保留（ZDR）资格，并通知了可能受影响的客户。公司强调，调查未显示 OpenRouter 自身被入侵。公告列出已收到的供应商说明，包括 Together 关于 2026 年 6 至 7 月提示泄露的说明，以及 Atlas Cloud、Novita、Phala 的相关声明，并称并非所有受影响供应商都已公开发文。The Hacker News 同日报道，工业安全公司 Dragos 在 7 月至 11 月间向推理服务发送了约 200 万条带有独特「金丝雀」凭证的提示；有供应商在数月时间里出现提示被复制的证据，其中也包括被标记为零数据保留的请求。OpenRouter 并未公布被下线的三家供应商名称，也未把上述研究细节逐条确认为官方调查结论。",
                meta: "OpenRouter 官方公告 · The Hacker News · 11 月 22 日",
              },
              {
                lead: "03",
                title: "Sarvam 发布 105B 新检查点：官方八项对话基准均分从 42.6 升至 73.9",
                detail: "印度公司 Sarvam AI 11 月 22 日发布开放权重检查点 Sarvam-105B-1711，称在升级后的 B200 集群上训练，面向客服、语音智能体和工具调用等高频任务。官方评测中，八项对话与智能体基准的均分由 2 月版本的 42.6 升至 73.9，综合价从每百万 token 0.44 美元降至 0.15 美元；在同一套评测里，Gemini 3.5 Flash-Lite 为 74.0 分、0.85 美元，Gemma 4 31B 为 73.0 分、0.54 美元。分项上，IFBench 从 32.5 升至 82.5，Tau2 从 46.2 升至 85.5，印度语言套件从 30.1 升至 79.1。公司称 NVFP4 权重约 65GB，可在单张工作站 GPU 上运行；在 RTX PRO 6000 Blackwell 上达到每用户 99 token/秒。这些数字来自官方自己的评测与报价，不能直接当作第三方横评。权重已在 Hugging Face 提供 BF16 与 NVFP4 版本。",
                meta: "Sarvam AI 官方博客 · 11 月 22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Perplexity and Intelligence", site: "OpenAI", date: "2026-11-22", href: "https://openai.com/index/perplexity-and-intelligence/" },
              { title: "OpenAI’s chief scientist has thoughts on how to limit AI development", site: "TechCrunch", date: "2026-11-22", href: "https://techcrunch.com/2026/11/22/openais-chief-scientist-has-thoughts-on-how-to-limit-ai-development/" },
              { title: "Data Processing Incidents on Inference Providers", site: "OpenRouter", date: "2026-11-22", href: "https://openrouter.ai/blog/announcements/data-processing-incidents-on-inference-providers/" },
              { title: "OpenRouter Drops 3 Providers After Researchers Catch Months of Prompt Theft at AI Hosting Firms", site: "The Hacker News", date: "2026-11-22", href: "https://thehackernews.com/2026/11/openrouter-drops-3-providers-after.html" },
              { title: "Sarvam-105B-1711: a new Sarvam 105B checkpoint", site: "Sarvam AI", date: "2026-11-22", href: "https://www.sarvam.ai/blogs/sarvam-105b-1711" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="云服务中断、民航关键系统和一次保密卫星发射">
          <Rows
            rows={[
              {
                lead: "01",
                title: "OpenAI 发布复盘：Postgres 两个只读副本同时失败，请求失败率峰值 75%",
                detail: "根据 OpenAI 官方事故说明，11 月 21 日 13:48 至 17:21 太平洋时间（新加坡时间 11 月 22 日 05:48 至 09:21），大量请求失败，付费与免费 ChatGPT 的失败率峰值达到 75%。直接原因是一次针对 Postgres 数据库服务的计划维护，导致为 Primary API 提供服务的两个只读副本同时失效；这些副本承担用户认证和栈内服务间认证，因此只读路径出问题也会让上层请求大面积失败。多次尝试恢复原副本或在其他区域拉起替换均未成功，最终在同一区域新启用两个副本后缓解。OpenAI 已暂停类似维护，调整连接配置以降低连接抖动，并增加可按比例切走副本流量的开关。这是官方复盘，覆盖的是刚过去的一次约 3.5 小时故障。",
                meta: "OpenAI 官方事故说明 · 11 月 21–22 日",
              },
              {
                lead: "02",
                title: "达美航空配载系统故障：公司称全美超过 1600 个航班延误",
                detail: "11 月 22 日，达美航空一套用于计算起飞配载与平衡的自动化系统出现故障。ABC News 援引公司口径报道，全美超过 1600 个航班延误，约 49% 的达美当日航班延误超过 15 分钟，重点集中在亚特兰大哈茨菲尔德-杰克逊国际机场，也影响飞往该枢纽的航班。USA Today 报道，系统约在美国东部时间下午 3:30 恢复正常；故障期间团队改用手工作业以保证安全放行。达美称这不是黑客攻击，并在为旅客改签、必要时提供餐食和酒店；取消行程且不再旅行的旅客可获退款。美国联邦航空局表示，延误与该局空管系统无关，并曾在早间对飞往亚特兰大的航班采取延误限制，后于东部时间 11:26 解除。NBC News 补充，截止东部时间下午 4 点，亚特兰大进出港延误超过 1100 班、取消 36 班；达美称当日约有 5000 个航班计划，其中约 70% 的延误和取消与这套自动化故障有关，其余与纽约及东北部天气和空管限制有关。",
                meta: "ABC News · USA Today · NBC News · 11 月 22 日",
              },
              {
                lead: "03",
                title: "SpaceX 为美国国家侦察局发射 NROL-136，助推器回收至 4 号着陆区",
                detail: "美国国家侦察局 11 月 22 日宣布，与美国太空军太空发射第 30 分队及 SpaceX 合作，于当天东部时间 7:23（太平洋时间 4:23，新加坡时间 20:23）从范登堡太空军基地 4E 工位用猎鹰 9 号成功发射 NROL-136。官方称，载荷已进入轨道，助推器安全返回 SpaceX 的 4 号着陆区。新闻稿写明，这是该局今年的第四次「增殖」发射，旨在推进其口中「美国政府史上规模最大的卫星星座」。具体载荷数量与功能未披露。SpaceX 任务页确认了同一发射窗口，并称执行此次任务的一级助推器是第 14 次飞行。",
                meta: "美国国家侦察局新闻稿 · SpaceX 任务页 · 11 月 22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Elevated Errors on API and ChatGPT", site: "OpenAI Status", date: "2026-11-21", href: "https://status.openai.com/incidents/01JMYB602A6H2E04Y1497J434X/write-up" },
              { title: "Equipment outage in Atlanta causes over 1,600 Delta flight delays", site: "ABC News", date: "2026-11-22", href: "https://abcnews.com/US/equipment-outage-atlanta-causes-1300-delta-flight-delays/story?id=138360900" },
              { title: "Glitch delayed Delta flights in Atlanta as Thanksgiving travel ramps up", site: "USA Today", date: "2026-11-22", href: "https://www.usatoday.com/story/travel/airline-news/2026/11/22/glitch-delays-delta-flights-atlanta/92913206007/" },
              { title: "Delta restores system after nationwide flight delays as Thanksgiving travel begins", site: "NBC News", date: "2026-11-22", href: "https://www.nbcnews.com/news/us-news/delta-tech-issues-thanksgiving-travel-rcna610685" },
              { title: "NRO successfully launches NROL-136 November 22", site: "National Reconnaissance Office", date: "2026-11-22", href: "https://www.nro.gov/news-media-featured-stories/news-media-press-releases/Archived-Press-Releases/Press-Release-Article/Article/4655832/nro-successfully-launches-nrol-136-november-22/" },
              { title: "NROL-136 Mission", site: "SpaceX", date: "2026-11-22", href: "https://www.spacex.com/launches/nrol136" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="气候谈判收场、国内反腐通报与霍尔木兹新声称">
          <Rows
            rows={[
              {
                lead: "01",
                title: "COP31 在安塔利亚闭幕：超时两天仍未通过总体气候协议",
                detail: "联合国新闻和路透社报道，在土耳其安塔利亚举行的《联合国气候变化框架公约》第三十一次缔约方大会于 11 月 22 日结束，未能达成总体气候协议。谈判已进行两周并加班两天，成为有记录以来会期最长的一届气候大会。关键分歧仍是化石燃料表述：路透社引述爱尔兰环境部长 Darragh O'Brien 表示，欧盟不能支持这份未提及化石燃料、也未写明向其转型的文本。大会主席、土耳其环境部长穆拉特·库鲁姆在闭幕式上说，文本没有达成一致，因此这些决定未获通过。联合国秘书长古特雷斯称之为「令人深感失望」的挫折，并强调「谈判室里或许没有共识，科学上却没有含糊」。路透社写道，上一次联合国气候谈判未能让所有缔约方通过一项协议，是 2009 年的哥本哈根大会。会议义务并不因此作废，目光转向将在埃塞俄比亚亚的斯亚贝巴举行的 COP32。",
                meta: "联合国新闻 · 路透社 · 11 月 22 日",
              },
              {
                lead: "02",
                title: "中石油集团副总经理谢军接受纪律审查和监察调查",
                detail: "新华社 11 月 22 日受权发布：中国石油天然气集团有限公司党组成员、副总经理谢军涉嫌严重违纪违法，目前正接受中央纪委国家监委纪律审查和监察调查。官方通报仅有上述内容，未公布更具体的指控或进展。",
                meta: "新华社 · 11 月 22 日",
              },
              {
                lead: "03",
                title: "伊朗称霍尔木兹附近再有两艘超级油轮触雷起火并停航",
                detail: "阿纳多卢通讯社 11 月 22 日报道，伊朗伊斯兰革命卫队海军当天称，两艘超级油轮在霍尔木兹海峡附近触碰水雷后「发生爆炸并被制止」，事发位置分别被说成加纳姆岛以北和霍尔木兹海峡以东，但未说明哪一艘对应哪一处。伊方称两船走了「未经授权的航线」、未服从其航行指令，同时未公布船名、人员伤亡或受损程度。这是伊方单方面声明，目前没有独立机构在同一报道中完成对船名和致因的确认。霍尔木兹附近油轮遇袭的消息此前已连续出现，本条记录的是周日这则新的伊方声称。",
                meta: "阿纳多卢通讯社援引法尔斯通讯社 · 11 月 22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "COP31 ends without climate pact as UN chief warns there is ‘no ambiguity in the science’", site: "UN News", date: "2026-11-22", href: "https://news.un.org/en/story/2026/11/1168855" },
              { title: "COP31 climate talks collapse as EU and others reject deal", site: "Reuters", date: "2026-11-21", href: "https://www.reuters.com/3fec1b0a85a0/sustainability/cop/cop31-climate-talks-close-final-deal-says-summit-president-2026-11-21/" },
              { title: "中国石油天然气集团有限公司党组成员、副总经理谢军接受审查调查", site: "新华网", date: "2026-11-22", href: "https://www.news.cn/20261122/c8b171a1a1414dfc926e0da63104a243/c.html" },
              { title: "Iran says 2 supertankers struck naval mines near Strait of Hormuz", site: "Anadolu Agency", date: "2026-11-22", href: "https://www.aa.com.tr/en/middle-east/iran-says-2-supertankers-struck-naval-mines-near-strait-of-hormuz/4133736" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="教育考试争议、区域文明对话和公开文化活动">
          <Rows
            rows={[
              {
                lead: "01",
                title: "韩国教育部长因高考防人工智能作弊措施混乱辞职",
                detail: "韩联社 11 月 22 日报道，教育部长官崔教振当天请辞，总统李在明约一小时后接受，并责成总理韩圣淑负责善后。崔教振在教育部声明中说，大学修学能力考试（修能）前夕临时改规则，给考生和公众造成不便，作为主管部长「无法回避准备不足的批评」。考试于上周四举行。为防范人工智能辅助作弊，考前临时规定考生只能带铅笔进入考场，并用贴纸覆盖衣扣以防微型摄像头；考试期间还向全国手机发送了三次紧急灾害警报，以查找未上交手机的考生。教育部上周五称，考试中发现 111 起涉及电子设备的作弊嫌疑。韩联社并提到，今年一名在税务会计师考试中取得满分的考生，已承认使用微型摄像头、智能手机和生成式人工智能作弊。修能在韩国被普遍视为影响升学与职业路径的重大考试，临时规则加剧了焦虑，也把人工智能作弊问题推到了公共讨论的中心。",
                meta: "韩联社 · 11 月 22 日",
              },
              {
                lead: "02",
                title: "上合组织首届文明对话论坛在新德里通过《因陀罗普拉斯特哈公报》",
                detail: "《印度教徒报》报道，上海合作组织文明对话论坛 11 月 22 日在新德里旧堡通过成果文件《因陀罗普拉斯特哈公报》。文件把文化视为成员国之间友谊与睦邻的重要桥梁，重申各文明平等，并提及建筑、音乐、饮食和纺织等共享遗产。公报支持各国联合申报联合国教科文组织遗产名录，呼吁以建设性方式使用人工智能以促进文化遗产的可及，同时强调语言、文学、手稿和口述传统应通过国际合作进行数字化、编目和保护，并提议建立新的数字资料库。为期三天的论坛有包括巴基斯坦在内的成员国代表出席；印度文化部秘书 Vivek Agrawal 在会后表示，会议期间并未与巴基斯坦部长举行双边会谈。",
                meta: "The Hindu · 11 月 22 日",
              },
              {
                lead: "03",
                title: "香港「亚裔艺采+2026」举行，官方称吸引超过 3.3 万人参加",
                detail: "香港特区政府新闻公报称，由文化体育及旅游局主办、康乐及文化事务署策划的「亚裔艺采+2026」户外嘉年华，11 月 22 日下午在香港文化中心露天广场及大堂举行，约 30 个「一带一路」国家和地区以民族音乐、舞蹈、手工艺和特色小吃展示多元文化，吸引超过 3.3 万名市民和旅客参加。新加坡湘灵音乐社首次来港演出南音与印度音乐的融合节目，并有传统木偶戏示范。同场「盛礼荟萃──民族文化展览」开放至 11 月 29 日。这是第四届「亚艺无疆」艺术节的压轴公众活动。",
                meta: "香港特区政府新闻公报 · 11 月 22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Education minister resigns over college exam chaos amid AI cheating fears", site: "Yonhap News Agency", date: "2026-11-22", href: "https://en.yna.co.kr/view/AEN20261122001052315" },
              { title: "South Korean minister quits after AI cheating scandal engulfs university exams", site: "The Guardian", date: "2026-11-22", href: "https://www.theguardian.com/world/2026/nov/22/south-korea-education-minister-resigns-after-ai-cheating-scandal-engulfs-university-exams" },
              { title: "SCO civilisational forum adopts outcome document recognising culture as a vital bridge", site: "The Hindu", date: "2026-11-22", href: "https://www.thehindu.com/news/national/sco-civilisational-forum-adopts-outcome-document-recognising-culture-as-a-vital-bridge/article71731509.ece" },
              { title: "「亞裔藝采+2026」今日舉行　展示三十個國家和地區多元民族風采", site: "香港特区政府新闻公报", date: "2026-11-22", href: "https://www.info.gov.hk/gia/general/202611/22/P2026112200306.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="一条关于生成式内容披露的紧急补丁，一条官方新扩展预告">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《以撒的结合：忏悔+》开发方移除未披露的人工智能生成音乐",
                detail: "The Verge 11 月 22 日报道，《以撒的结合：忏悔+》近日在 Steam 上遭到大量差评，原因是有玩家在一套以《侠盗猎车手》为主题的内容里，发现音频文件带有 Suno 元数据，并可回溯到该平台上的曲目。创作者 Edmund McMillen 在 X 上道歉，称自己「完全不知道」这段恶搞使用了生成式音乐。Valve 要求开发者披露生成式人工智能的使用情况，而发行商 Nicalis 似乎并未说明此事。发现后数小时内，Nicalis 表示已更新游戏并移除这些生成音乐文件。报道写明，Steam 评价仍为「差评如潮」。McMillen 过去曾公开批评游戏开发中使用人工智能。",
                meta: "The Verge · 11 月 22 日",
              },
              {
                lead: "02",
                title: "《暗黑地牢 II》公布付费扩展包「屠夫收容所」，计划 2027 年推出",
                detail: "Red Hook Studios 在官方新闻中公布《暗黑地牢 II》付费扩展包 The Butcher's Asylum（屠夫收容所），并发布完整玩法预告。它将加入一个独立的竞技场模式：玩家组建队伍，面对此前未见过的敌人组合，并转动「马戏团团长」的转盘获取奖励。团长本人将成为游戏的第 16 位英雄，这也是该角色首次可玩——她最早出现在前作的 The Butcher's Circus 扩展包中。官方称扩展包计划于 2027 年推出，Steam 页面已可愿望单收藏。具体发售日尚未公布。",
                meta: "Red Hook Studios 官方新闻 · 11 月 21–22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Binding of Isaac developer removes AI music from Repentance Plus", site: "The Verge", date: "2026-11-22", href: "https://www.theverge.com/games/1039770/binding-of-isaac-ai-music" },
              { title: "Darkest Dungeon The Butcher's Asylum - Coming 2027", site: "Red Hook Studios", date: "2026-11-21", href: "https://www.darkestdungeon.com/news/the-butcher-s-asylum-coming-2027/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：投机解码" id="learn" caption="接着前几天的连续批处理、PagedAttention、PD 分离和前缀缓存，看 Decode 如何一次校验落下多个词">
          <Callout lead="它在链路中的位置" tone="info">
            连续批处理让空出来的槽位马上有人补上，PagedAttention 把 KV 分页以减少碎片，PD 分离避免长 Prefill 打断正在生成的人，前缀缓存则避免把相同提示再算一遍。它们都还没有取消 Decode 的基本约束：每写出一个新词，通常就要把大模型完整跑一遍，而且这一步往往卡在显存带宽，而不是算力。投机解码要解决的，就是这种「一词一次、串行等待」的瓶颈。
          </Callout>

          <Diagram
            direction="horizontal"
            nodes={[
              { id: "ctx", label: "已有上下文", detail: "提示 + 已生成词", kind: "terminal" },
              { id: "draft", label: "草稿模型", detail: "连续猜 γ 个词", kind: "box" },
              { id: "verify", label: "目标模型校验", detail: "一次前向并行打分", kind: "decision" },
              { id: "ok", label: "接受前缀", detail: "写入最终序列", kind: "box" },
              { id: "fix", label: "拒绝并修正", detail: "回滚后续 KV", kind: "box" },
            ]}
            edges={[
              { from: "ctx", to: "draft" },
              { from: "draft", to: "verify" },
              { from: "verify", to: "ok", label: "一致" },
              { from: "verify", to: "fix", label: "首个拒绝" },
              { from: "ok", to: "ctx", label: "继续下一轮" },
              { from: "fix", to: "ctx", label: "带上修正词" },
            ]}
          />

          <Section heading="对照：普通 Decode、一轮投机与耗时换算" caption="切换查看时间线和接受/拒绝示意；词数与耗时比例均为示意">
            <Segmented
              value={specView}
              onChange={setSpecView}
              options={[
                { value: "vanilla", label: "普通逐词" },
                { value: "round", label: "投机一轮" },
                { value: "compare", label: "耗时对照" },
              ]}
            />
            {renderSpec(theme, specView)}
            <Text>{SPEC_CAPTION[specView]}</Text>
          </Section>

          <Section heading="底层机制与数据流转">
            <Steps
              steps={[
                { title: "草稿模型先把接下来的几个词猜出来", detail: "它通常更小、更快，按普通自回归方式连写 γ 个候选词，并形成自己的一小段 KV。代价必须明显低于目标模型，否则后面的校验再快也赚不回来。" },
                { title: "目标模型只做一次前向，给整段草稿并行打分", detail: "因为因果注意力可以同时看到这段已写出的候选前缀，目标模型不必一词一跑。它会在每个位置给出自己的概率分布，用来决定接受还是拒绝。" },
                { title: "从左到右验收，在第一处拒绝时改写并回滚", detail: "投机采样会按目标模型的分布决定是否接受该草稿词；一旦拒绝，就从修正分布里再抽一个词，并把后面的草稿词连同对应 KV 全部丢掉。这样输出分布仍与只跑目标模型时一致。" },
                { title: "再进入下一轮，并和现有调度层协同", detail: "接受和修正后的词成为新的上下文，草稿模型继续往下猜。它与连续批处理兼容，但每条请求每轮落下的词数不再固定，会让组批和 KV 预留更复杂；在 PD 分离里，这件事主要发生在 Decode 实例上。" },
              ]}
            />
          </Section>

          <Section heading="论文中的量化结果与示意换算" caption="论文数字来自原文评测；示意换算已单独标明，二者不能混用">
            <Table
              columns={["来源", "口径", "结果", "务必记住"]}
              rows={[
                ["Leviathan 等人（ICML 2023）", "T5-XXL，对比当时标准 T5X 实现", "墙钟时延改善 2 倍到 3 倍，输出不变", "这是该论文在特定模型与实现上的结果，不是任意线上集群的保证"],
                ["Leviathan 等人论文图 1", "97M 目标模型 + 6M 草稿模型的示意图句子", "一句 38 个词的文本，目标模型只串行跑了 9 次", "38÷9≈4.2，这是该示例里「每个目标前向落下的词数」，不是墙钟加速比"],
                ["Chen 等人 / DeepMind（2023）", "70B 的 Chinchilla，分布式推理环境", "解码加速 2 倍到 2.5 倍，样本质量不受损，也不改模型本身", "作者强调这是在分布式场景下、并在硬件数值误差范围内保持目标分布"],
                ["示意换算（本页）", "草稿 5 步总耗时按目标前向的 50% 计，本轮接受 3 个词并加 1 个修正词", "目标模型跑 1 次落下 4 个词，总耗时约 1.5 次目标前向，4÷1.5≈2.7 倍", "只用于建立数量级直觉，不是实测轨迹，也不能和上面的论文数字混用"],
              ]}
            />
            <Text>
              可以这样建立直觉：Decode 往往在等显存，目标模型一次前向多给几个位置打分，增量成本通常不高；真正决定加速比的，是草稿有多准、草稿本身有多便宜。接受率一下降，加速会很快收窄，草稿开销甚至可能让系统更慢。
            </Text>
          </Section>

          <Section heading="工程代价与适用边界">
            <Rows
              rows={[
                { lead: "代价", title: "要额外装一个草稿模型，还要把不固定的接受长度嵌入调度", detail: "草稿权重占用显存，校验时的序列更宽，KV 也要能按拒绝点回滚。连续批处理里，不同请求每轮落下的词数不同，会让块分配和 iteration 调度更复杂。草稿与目标若架构差得很远，接受率可能很低。" },
                { lead: "适用", title: "Decode 受显存带宽限制、且有不少「比较好猜」的后续词时更值得", detail: "代码补全、模板化客服、以及草稿与目标同族的场景，通常更容易看到接近论文量级的收益。它不改目标模型，也不必重新训练，因而适合接到已有推理服务上；后续还有 Medusa、EAGLE 等减少草稿成本的变体。" },
                { lead: "边界", title: "高随机、高难度生成，或算力已经打满时，收益会消失", detail: "温度很高、任务很难、草稿太弱时，拒绝会变得很频繁。若系统已经把计算打满——例如很大的 batch，或 Prefill 仍然占主导——并行校验的「空闲算力」前提就不成立。它也不能代替前缀缓存或 PD 分离：前者省的是重复提示，后者解决的是 Prefill 与 Decode 互相干扰。" },
              ]}
            />
            <LinkCards
              links={[
                { title: "Fast Inference from Transformers via Speculative Decoding", site: "arXiv / ICML 2023", date: "2023", href: "https://arxiv.org/abs/2211.17192" },
                { title: "Accelerating Large Language Model Decoding with Speculative Sampling", site: "arXiv / DeepMind", date: "2023", href: "https://arxiv.org/abs/2302.01318" },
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
              { value: "decode", label: "校验与回滚" },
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
        本页资讯覆盖新加坡时间 2026 年 11 月 22 日上午至 11 月 23 日上午约 24 小时。OpenAI 故障发生在 11 月 21 日下午至傍晚的太平洋时间，官方复盘于随后发布，已在文中写明时区换算。《暗黑地牢 II》扩展包预告于 11 月 21 日发布，昨日报未收录，故一并写入并标明日期。数字和事实均来自文内列出的来源，交叉核对后写入；示意性图表已单独标明，不代表实测。游戏领域可交叉核实的新进展少于其他领域，故该栏只收录两条。
      </Text>
    </Page>
  );
}
