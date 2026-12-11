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
  BackToTop,
  useState,
  useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "infra" | "glossary";
type Lane = "all" | "ai" | "tech" | "politics" | "culture" | "games";
type InfraView = "map" | "d19" | "d20" | "d21" | "d22";
type GlossCat = "all" | "model" | "chip" | "world" | "culture" | "games" | "infra";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

type WeekEvent = {
  lane: Exclude<Lane, "all">;
  day: number;
  label: string;
};

const WEEK_DAYS = ["16 一", "17 二", "18 三", "19 四", "20 五", "21 六", "22 日"];

const LANES: { id: Exclude<Lane, "all">; label: string }[] = [
  { id: "ai", label: "AI" },
  { id: "tech", label: "科技" },
  { id: "politics", label: "政治" },
  { id: "culture", label: "人文" },
  { id: "games", label: "游戏" },
];

const WEEK_EVENTS: WeekEvent[] = [
  { lane: "ai", day: 1, label: "GPT-6.2" },
  { lane: "ai", day: 2, label: "Neon / 定价IPO" },
  { lane: "ai", day: 3, label: "ANT 上市" },
  { lane: "ai", day: 4, label: "黎曼猜想声称" },
  { lane: "ai", day: 5, label: "Lean 核验" },
  { lane: "tech", day: 2, label: "英伟达停供" },
  { lane: "tech", day: 3, label: "出口新规生效" },
  { lane: "tech", day: 4, label: "美股调整" },
  { lane: "tech", day: 5, label: "自主武器谈判" },
  { lane: "politics", day: 2, label: "欧盟贷款提案" },
  { lane: "politics", day: 3, label: "三方会晤 / ICJ" },
  { lane: "politics", day: 4, label: "波兰领空" },
  { lane: "politics", day: 5, label: "霍尔木兹遇袭" },
  { lane: "politics", day: 6, label: "COP31 闭幕" },
  { lane: "culture", day: 2, label: "梵高纪录 / 图书奖" },
  { lane: "culture", day: 5, label: "上山博物馆" },
  { lane: "culture", day: 6, label: "韩国部长辞职" },
  { lane: "games", day: 3, label: "GTA 6 发售" },
  { lane: "games", day: 4, label: "官方首日销额" },
  { lane: "games", day: 6, label: "以撒 AI 音乐" },
];

const LANE_CAPTION: Record<Lane, string> = {
  all: "示意：把本周已核实的高点按五个领域排进同一条时间轴，便于对照哪些日子事件叠加。标签是简称，详情在各领域条目中。",
  ai: "AI 主线从周中模型发布与 IPO 定价，转到上市首日狂欢，再进入黎曼猜想证明的公开核验。",
  tech: "科技主线是对华芯片供给收紧，周五市场给 AI 资本开支重新定价，周末则是治理谈判与运行事故并行。",
  politics: "政治主线是深圳三方会晤与国际法院历史性判决，随后欧洲安全、海湾航道和气候谈判同时承压。",
  culture: "人文主线是艺术市场与文学奖的高光，加上东亚考古成果，以及韩国高考防 AI 作弊引发的社会震荡。",
  games: "游戏主线几乎被《侠盗猎车手 6》占据；周末则出现生成式音乐未披露的争议。",
};

const INFRA_CAPTION: Record<InfraView, string> = {
  map: "全景示意：本周已刊课程主要落在在线推理链路。19 日的测试时计算决定「多想一会」花多少算力；20–22 日依次处理调度、显存分页、阶段拆分和前缀复用。它们上下相接，而不是互不相关的四个话题。",
  d19: "11 月 19 日：测试时计算。在模型已经训好之后，用更多推理步数或搜索去换答案质量。它消耗的仍是下面这条推理栈的算力与显存。",
  d20: "11 月 20 日：Continuous Batching 让请求按迭代进出批次；PagedAttention 把 KV Cache 切成页，减少显存碎片。没有这两层，后面的分离和缓存都缺少调度与内存底座。",
  d21: "11 月 21 日：Prefill 与 Decode 拆到不同 GPU 池，避免长提示计算打断正在生成的请求。代价是要把 KV Cache 经 RDMA / InfiniBand 搬走。",
  d22: "11 月 22 日：前缀缓存与 RadixAttention 把已计算过的提示 KV 留下，按前缀树复用。它省的是重复 Prefill，并不取消 Decode，也替代不了阶段分离。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "model", term: "IPO / 完全摊薄市值", meaning: "首次公开发行是公司股票开始公开交易；完全摊薄市值会把期权、可转换股份等潜在稀释也计算进去。", why: "本周 Anthropic 的公开定价，成为外界讨论 AI 实验室值多少钱的新基准。" },
  { cat: "model", term: "上下文窗口", meaning: "模型一次能「同时看到」的文本长度上限，通常用 token 计量。", why: "Gemini 4 Neon 提供 100 万 token 窗口，适合把长文档、代码和资料一次性送进去。" },
  { cat: "model", term: "世界模型", meaning: "不只生成一段视频，而是维护一个可被探索、改写的环境状态。", why: "Genie 4 让用户用自然语言在场景里实时修改，并把世界模型推到可互动产品。" },
  { cat: "model", term: "Lean / 形式化验证", meaning: "用一种编程语言把数学命题和证明写出来，由计算机按规则检查每一步是否合法。", why: "本周黎曼猜想相关声称，是先以 Lean 库发布，再由社区核验命题是否就是公认的那个猜想、证明是否被内核接受。" },
  { cat: "model", term: "对抗性蒸馏", meaning: "有人反复查询前沿模型，用它的输出去训练另一套能力相近、但防护更弱的模型。", why: "OpenAI 本周公布防护更新，并把受保护的思维链视为尤其危险的提取目标。" },
  { cat: "model", term: "时间视野", meaning: "METR 用来描述模型在其测试中，通常还能可靠完成多长时间的任务。", why: "本周更新称，就所测公开模型而言，这一尺度大约每 3.6 个月翻一倍，但判断力任务仍偏弱。" },
  { cat: "chip", term: "Hopper / H200", meaning: "英伟达上一代数据中心 GPU 架构及其中一款已被许可对华销售的产品。", why: "公司本周表示已停止向中国出货这类获许可产品，并把它排除在第四季度指引之外。" },
  { cat: "chip", term: "远程访问规则 / TPP", meaning: "美国新规关注的是：即使芯片不运到受限制地区，只要把足够大规模的算力远程提供给特定主体，也可能需要许可。TPP 是用来加总芯片算力的指标。", why: "11 月 19 日生效后，经第三国数据中心调用美制先进算力的路径被收紧。" },
  { cat: "chip", term: "18A / EMIB", meaning: "18A 是英特尔的先进逻辑制程之一；EMIB 是它把多块芯片装在同一封装里的互联技术。", why: "英特尔本周宣布签下 18A 首个外部客户，并首次公开微软是 EMIB 客户，关系到它能否在代工上追上台积电。" },
  { cat: "chip", term: "股市调整", meaning: "指数较近期高点下跌 10% 或以上，市场用语里称为进入调整区间。", why: "周五标普 500 与道指被报道进入调整，纳指转为 2026 年下跌，直接影响 AI 硬件与实验室的估值。" },
  { cat: "world", term: "国际法院 / 灭绝罪公约", meaning: "国际法院是联合国主要司法机关；《防止及惩治灭绝种族罪公约》把以毁灭某一群体为目的的特定行为定为国际罪行。", why: "本周该法院首次判定一个国家构成灭绝罪，判决具终局性，但执行仍取决于各国与国际机制。" },
  { cat: "world", term: "黄线", meaning: "加沙停火安排中划分以军活动范围的界线。", why: "以军本周曾越过该线进入中部，被指考验本已脆弱的停火。" },
  { cat: "world", term: "霍尔木兹海峡", meaning: "波斯湾出入口，全球原油运输的关键水道。", why: "本周多次出现油轮遇袭或伊方单方面声称，叠加油轮在哈尔克岛集结的报道，能源与航运风险上升。" },
  { cat: "world", term: "COP / 协商一致", meaning: "联合国气候大会缔约方会议。传统上需要各方达成一致才能通过总体决定。", why: "COP31 因化石燃料表述等分歧未能形成总体协议，成为有记录以来会期最长的一届。" },
  { cat: "culture", term: "修能 / CSAT", meaning: "韩国大学修学能力考试，相当于该国最重要的高考。", why: "为防范人工智能辅助作弊而临时改规则，引发混乱，教育部长因此辞职。" },
  { cat: "culture", term: "直立人", meaning: "已灭绝的早期人类物种，曾广泛分布在非洲和欧亚大陆。", why: "广西崇左新发现把中国已知最晚直立人记录推进到约 18.4 万年前，并显示他们生活在热带雨林中。" },
  { cat: "games", term: "Metacritic 均分", meaning: "把多家媒体评分汇总后的加权平均分。", why: "《GTA 6》媒体均分 99，与《时之笛》并列历史最高，是口碑讨论的起点，不等于玩家评分。" },
  { cat: "games", term: "首日零售额", meaning: "发行商按自己口径统计的发售首日销售收入，可能包含预售在首日确认的部分，且常常是公司估计。", why: "Take-Two 估计《GTA 6》截至 11 月 19 日的首日零售额为 37.9 亿美元，需与第三方估算区分开来。" },
  { cat: "games", term: "生成式音乐元数据", meaning: "音频文件里可能残留的、标明由某生成工具制作的隐藏信息。", why: "玩家在《以撒的结合：忏悔+》中发现 Suno 标记，成为未披露使用生成音乐的关键证据。" },
  { cat: "infra", term: "测试时计算", meaning: "模型已经训练完成后，在回答问题时额外多花计算，例如延长推理或搜索。", why: "本周 19 日课程的主题：有时「多想一会」比把模型再做大更划算，但它会直接加重推理栈负担。" },
  { cat: "infra", term: "Prefill / Decode", meaning: "Prefill 先一次性处理提示并写入 KV；Decode 之后每次生成一个新词并读取历史 KV。", why: "本周后续三课都建立在这个分工上：调度、显存、拆分和缓存，针对的是不同阶段的瓶颈。" },
  { cat: "infra", term: "Continuous Batching", meaning: "迭代级调度：每做完一次前向，完成的请求可以离开，新请求可以进入。", why: "它解决静态组批里短请求被长请求拖住、GPU 空等的问题，是在线推理调度的起点。" },
  { cat: "infra", term: "KV Cache / PagedAttention", meaning: "KV Cache 保存已计算的注意力中间结果；PagedAttention 把它按页存放，逻辑连续、物理可以不连续。", why: "显存往往决定能同时跑多少请求。分页是为了减少碎片，并给前缀共享、写时复制打下基础。" },
  { cat: "infra", term: "PD 分离", meaning: "把 Prefill 和 Decode 放到不同的 GPU 池，再通过高速网络搬运 KV Cache。", why: "避免长提示的计算密集阶段，打断正在流畅生成的请求。" },
  { cat: "infra", term: "前缀缓存 / RadixAttention", meaning: "把已经算过的提示前缀留在树上，新请求若共享同一前缀，就跳过相应 Prefill。", why: "它缩短的是首个字出现之前的重复计算，并不能省掉逐词 Decode。" },
];

function laneColor(theme: Theme, id: Exclude<Lane, "all">) {
  const map: Record<Exclude<Lane, "all">, string> = {
    ai: theme.dataviz.categorical[0],
    tech: theme.dataviz.categorical[1],
    politics: theme.dataviz.categorical[2],
    culture: theme.dataviz.categorical[3],
    games: theme.dataviz.categorical[4],
  };
  return map[id];
}

function renderWeekLanes(theme: Theme, lane: Lane) {
  const left = 86;
  const top = 56;
  const width = 640;
  const rowH = 52;
  const colW = width / 7;
  return (
    <svg width="100%" viewBox="0 0 760 360" role="img" aria-label="本周五个领域事件时间轴">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        本周时间轴（新加坡时间 11 月 16–22 日）
      </text>
      <text x="736" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        只标高点，不是完整日志
      </text>
      {WEEK_DAYS.map((d, i) => (
        <text key={d} x={left + colW * i + colW / 2} y={48} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>
          {d}
        </text>
      ))}
      {LANES.map((row, r) => {
        const active = lane === "all" || lane === row.id;
        const y = top + r * rowH;
        return (
          <g key={row.id} opacity={active ? 1 : 0.28}>
            <text x="16" y={y + 30} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15} fontWeight={theme.weight.medium}>
              {row.label}
            </text>
            <line x1={left} y1={y + 26} x2={left + width} y2={y + 26} stroke={theme.border.subtle} strokeWidth={1} />
          </g>
        );
      })}
      {WEEK_EVENTS.map((ev) => {
        const r = LANES.findIndex((l) => l.id === ev.lane);
        const active = lane === "all" || lane === ev.lane;
        const x = left + colW * ev.day + colW / 2;
        const y = top + r * rowH + 26;
        return (
          <g key={ev.lane + ev.day + ev.label} opacity={active ? 1 : 0.18}>
            <circle cx={x} cy={y} r={7} fill={laneColor(theme, ev.lane)} />
            <text x={x} y={y - 12} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={11}>
              {ev.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function renderInfraMap(theme: Theme, view: InfraView) {
  const layers = [
    { id: "d19" as const, y: 36, title: "11/19  测试时计算", sub: "应用与推理策略：多花算力换质量", note: "上接产品体验，下耗推理栈" },
    { id: "d20" as const, y: 118, title: "11/20  连续批处理 + PagedAttention", sub: "调度与显存底座：请求进出批次，KV 按页存放", note: "没有它，后面的拆分和缓存缺少地基" },
    { id: "d21" as const, y: 200, title: "11/21  Prefill-Decode 分离", sub: "集群架构：两阶段分池，KV 经 RDMA / IB 传输", note: "解决 Prefill 打断 Decode 的抖动" },
    { id: "d22" as const, y: 282, title: "11/22  前缀缓存 / RadixAttention", sub: "复用层：相同提示不再重算 Prefill", note: "省的是首字前的重复计算" },
  ];
  return (
    <svg width="100%" viewBox="0 0 760 400" role="img" aria-label="本周 AI Infra 课程在推理链路中的位置">
      <text x="24" y="22" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        AI Infra 链路全景（本周已刊四课）
      </text>
      {layers.map((layer, i) => {
        const on = view === "map" || view === layer.id;
        const fill = !on ? theme.fill.secondary : view === layer.id ? theme.dataviz.categorical[0] : theme.bg.subtle;
        const tipY = layer.y + 70;
        return (
          <g key={layer.id} opacity={on ? 1 : 0.35}>
            <rect x="24" y={layer.y} width="712" height="70" rx="12" fill={fill} />
            <text x="44" y={layer.y + 28} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
              {layer.title}
            </text>
            <text x="44" y={layer.y + 52} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={14}>
              {layer.sub}  ·  {layer.note}
            </text>
            {i < layers.length - 1 ? (
              <polygon points={"380," + tipY + " 392," + (tipY + 12) + " 368," + (tipY + 12)} fill={theme.text.tertiary} />
            ) : null}
          </g>
        );
      })}
      <text x="24" y="372" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
        11 月 23 日日报已展开下一环：投机解码，专门加速 Decode 本身，不属于本周（16–22 日）课程。
      </text>
    </svg>
  );
}

const GLOSS_OPTIONS: { value: GlossCat; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "model", label: "模型与评测" },
  { value: "chip", label: "芯片与市场" },
  { value: "world", label: "国际政治" },
  { value: "culture", label: "人文社会" },
  { value: "games", label: "游戏" },
  { value: "infra", label: "AI Infra" },
];

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [lane, setLane] = useState<Lane>("all");
  const [infraView, setInfraView] = useState<InfraView>("map");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每周资讯 · 2026年11月16日–22日"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 2026 年 11 月 16 日周一至 22 日周日，AI、科技、政治、人文与游戏五个领域的一周要闻，回顾本周已刊出的「AI每日一学」，并用 AI Infra 链路全景图说明它们的位置与关联，附专业名词讲解表。"
    >
      <Callout lead="本周主线" tone="info">
        Anthropic 以代码 ANT 登陆纳斯达克，随后随科技股剧烈波动；中美俄元首在深圳举行首次三方会晤并发表象征性《和平宣言》；《侠盗猎车手 6》发售，发行商估计首日零售额 37.9 亿美元。同期，国际法院首次判定一个国家构成种族灭绝，安塔利亚 COP31 超时两天后未能通过总体气候协议。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。日报从 11 月 19 日起刊，16–18 日事件已另行检索补入。
      </Callout>

      <Metrics
        metrics={[
          { value: "813 亿美元", label: "Anthropic IPO 发行规模", detail: "11 月 18 日定价每股 83 美元，发行 9.8 亿股；19 日以 ANT 开始交易" },
          { value: "37.9 亿美元", label: "《GTA 6》首日零售额", detail: "Take-Two / Rockstar 公司估计，统计至 11 月 19 日；预售 3250 万套" },
          { value: "1.904 亿美元", label: "梵高拍卖含佣金成交价", detail: "《开花的栗树》11 月 18 日在苏富比纽约创下该画家拍卖纪录" },
          { value: "首次", label: "国际法院判定一国构成灭绝罪", detail: "11 月 19 日认定缅甸对罗兴亚人实施了灭绝罪，判决终局" },
          { value: "无总体协议", label: "COP31 闭幕结果", detail: "谈判两周并加班两天，成为有记录以来会期最长的一届气候大会" },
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
          { value: "infra", label: "Infra 回顾" },
          { value: "glossary", label: "名词表" },
        ]}
      />

      {tab === "all" ? (
        <TableOfContents
          title="目录"
          items={[
            { label: "一周总览", id: "overview" },
            { label: "人工智能", id: "ai" },
            { label: "科技", id: "tech" },
            { label: "政治", id: "politics" },
            { label: "人文", id: "culture" },
            { label: "游戏", id: "games" },
            { label: "AI Infra 链路回顾", id: "infra" },
            { label: "本周专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="一周总览" id="overview" caption="先看趋势和时序，再进入各领域条目与来源">
          <Table
            columns={["领域", "本周趋势", "最重要的信号"]}
            rows={[
              ["人工智能", "资本市场给前沿实验室定价，模型与世界模型同步上新，形式化数学出现里程碑式核验", "Anthropic 上市后剧烈波动；Gemini 4 Neon / GPT-6.2 发布；黎曼猜想 Lean 证明获社区核验"],
              ["科技", "先进算力对华供给继续收紧，市场重新评估 AI 资本开支，超大规模融资与治理谈判并行", "英伟达停供获许可 Hopper；出口新规生效；美股进入调整；SpaceX 获约 440 亿美元 GPU 融资"],
              ["政治", "大国象征性会晤、国际司法历史性判决，与欧洲安全、海湾航道、气候多边进程同时承压", "深圳三方《和平宣言》不提乌克兰与伊朗战事；ICJ 首次判定一国灭绝罪；COP31 无总体协议"],
              ["人文", "艺术与文学高光密集，东亚考古成果集中发布，教育系统与生成式 AI 的冲突走到台前", "梵高创拍卖纪录；美国国家图书奖；崇左直立人化石；韩国教育部长因高考防作弊混乱辞职"],
              ["游戏", "一款现象级首发几乎吞掉全周议程，生成式工具的披露规则同时成为争议点", "《GTA 6》口碑接近满分并刷新娱乐首发纪录；《以撒的结合》撤回未披露的生成音乐"],
            ]}
          />
          <Segmented
            value={lane}
            onChange={setLane}
            options={[
              { value: "all", label: "全领域" },
              { value: "ai", label: "AI" },
              { value: "tech", label: "科技" },
              { value: "politics", label: "政治" },
              { value: "culture", label: "人文" },
              { value: "games", label: "游戏" },
            ]}
          />
          {renderWeekLanes(theme, lane)}
          <Text>{LANE_CAPTION[lane]}</Text>
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="本周趋势：公开市场给前沿实验室定价，新模型与世界模型并进，数学核验成为能力展示的新舞台">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Anthropic 定价 83 美元并登陆纳斯达克，随后随大盘剧烈波动",
                detail: "该公司 11 月 18 日将 IPO 定价为每股 83 美元，发行 9.8 亿股 A 类普通股，按发行价计规模约 813 亿美元。股票 11 月 19 日以代码 ANT 在纳斯达克开盘 111.50 美元，收于 97.17 美元，较发行价上涨 17%；CNBC 称按完全摊薄口径收盘市值约 1.8 万亿美元，成交逾 8.46 亿股，并称筹资规模打破 SpaceX 今年 6 月的纪录。周五科技股大跌时，ANT 收跌 8.5%。这次上市为 AI 行业提供了公开定价基准，也显示出高估值对市场风险偏好仍然敏感。",
                meta: "Anthropic 官方公告 · CNBC · 11 月 18–20 日",
              },
              {
                lead: "02",
                title: "谷歌发布 Gemini 4 Neon，Genie 4 进入可互动的世界产品",
                detail: "谷歌 DeepMind 11 月 18 日推出 Gemini 4 Neon，定位为更快完成复杂软件工程、知识工作与科学流程的前沿模型，上下文窗口为 100 万 token；API 定价为每百万输入 token 3 美元、输出 15 美元，缓存输入 0.15 美元。公司称其在 Artificial Analysis Intelligence Index 的 xhigh 思考档位得分 61，总榜第三。同日，Genie 4 向符合条件的 Google AI Ultra 用户推出，可在探索中用自然语言实时改写场景，并首次配套随画面变化的原生音频。生成式竞争进一步从视频延伸到可探索环境。",
                meta: "谷歌官方博客 · 11 月 18 日",
              },
              {
                lead: "03",
                title: "OpenAI 发布 GPT-6.2 Astra 与 Sol，强调更低成本完成专业任务",
                detail: "OpenAI 于 11 月 17 日前后发布 GPT-6.2 Astra 与 GPT-6.2 Sol。官方把 Astra 定位为高难度专业与科学工作的前沿模型，把 Sol 定位为更高效的日常与多步任务模型。公司称，API 上 Astra 的输入和输出单价较 GPT-6 Astra 低 20%，缓存输入六折，即每百万 token 输入 8 美元、缓存输入 0.40 美元、输出 40 美元；Sol 维持 GPT-6.1 Sol 的 API 价格。文中多项基准领先幅度和成本对比均为官方自评，需与独立评测对照。",
                meta: "OpenAI 官方博客 · 11 月 17 日",
              },
              {
                lead: "04",
                title: "Anthropic 数学家称与 Claude 证明黎曼猜想，Lean 社区随后核验",
                detail: "Anthropic 数学家 Levent Alpöge 11 月 20 日发布声明，称与 Claude 合作约六周得到黎曼猜想的证明，并放出约 1700 万行的 Lean 库。11 月 21 日，Lean 与 Mathlib 社区发表由 Lean FRO 和 Mathlib Initiative 背书的联合声明，表示对命题与证明的正确性有充分信心：Mathlib 中的 RiemannHypothesis 命题经过核验，代码可编译，独立比较工具确认所证即该命题，且多种证明检查器接受了导出证明。《卫报》报道两个组织独立核验了这一声称。社区同时指出，数学界仍需继续解释证明中的新想法。这不等于奖项已经颁发。",
                meta: "Lean 社区声明 · 《卫报》 · 《科学美国人》 · 11 月 20–21 日",
              },
              {
                lead: "05",
                title: "智能体开始操作电脑，Signal 限制系统级 AI 读取屏幕",
                detail: "谷歌 11 月 19 日为 Mac 版 Gemini 加入「计算机使用」，可按用户描述在本地应用和网页间完成多步操作，并允许预览、暂停和确认。次日，Signal 总裁 Meredith Whittaker 写道，该应用将限制植入移动操作系统的 AI 智能体捕获和存储 Signal 数据，并点名谷歌 Gemini Intelligence 与苹果 Siri 的屏幕感知功能，认为扫描屏幕明文会削弱端到端加密的独立保证，称之为「生存性威胁」。模型能力向外延伸到操作系统后，隐私边界正在被重新划定。",
                meta: "谷歌官方博客 · Signal 官方博客 · 11 月 19–20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Anthropic prices initial public offering", site: "Anthropic", date: "2026-11-18", href: "https://www.anthropic.com/news/anthropic-prices-initial-public-offering" },
              { title: "Anthropic IPO live updates: ANT stock price and Nasdaq debut", site: "CNBC", date: "2026-11-19", href: "https://www.cnbc.com/2026/11/19/anthropic-ipo-ant-live-updates.html" },
              { title: "Introducing Gemini 4 Neon", site: "Google", date: "2026-11-18", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/" },
              { title: "Genie 4 now available in Project Genie", site: "Google DeepMind", date: "2026-11-18", href: "https://blog.google/innovation-and-ai/models-and-research/google-deepmind/genie-4-now-available-project-genie/" },
              { title: "Introducing GPT-6.2 Astra and Sol", site: "OpenAI", date: "2026-11-17", href: "https://openai.com/index/introducing-gpt-6-2-astra-sol/" },
              { title: "Lean verification of the Riemann Hypothesis", site: "Lean community", date: "2026-11-21", href: "https://leanprover-community.github.io/blog/posts/riemann-hypothesis/" },
              { title: "Two groups verify mathematician’s claim that Claude helped prove mathematics problem", site: "The Guardian", date: "2026-11-21", href: "https://www.theguardian.com/technology/2026/nov/21/anthropic-riemann-hypothesis-solved-claude-ai" },
              { title: "Protecting your privacy", site: "Signal", date: "2026-11-20", href: "https://signal.org/blog/protecting-your-privacy/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="本周趋势：先进算力对华路径收紧，市场给 AI 硬件和资本开支重新定价，超大融资与武器治理同时出现">
          <Rows
            rows={[
              {
                lead: "01",
                title: "英伟达停止向中国出货获许可 Hopper，美国远程访问新规生效",
                detail: "临时 CEO Colette Kress 表示，公司已不再向中国出货获许可的 Hopper 数据中心产品（包括 H200），第四季度指引也不再计入该类收入；第三季度对华相关销售额为 24 亿美元。她未详细说明停供原因或是否会恢复。美国商务部产业与安全局的临时最终规则于 11 月 19 日生效：若数据中心向总部在澳门或 D:5 国家/地区（含中国）的公司提供超过 1200 万合计 TPP 的远程算力，相关先进芯片出口需申请许可。路透社援引知情人士报道，台积电随后要求受影响的 16 纳米及以下对华设计订单须取得美国许可，否则暂停。先进制程、封装和远程调用被一并收紧。",
                meta: "The Verge · BIS · 路透社 · 11 月 18–19 日",
              },
              {
                lead: "02",
                title: "周五美股科技股大跌，标普 500 与道指进入调整",
                detail: "BBC 和 CNBC 报道，11 月 20 日标普 500 下跌 3.7%，道指下跌 1.9%，两者均进入较近期高点下跌 10% 或以上的调整区间；纳斯达克综合指数下跌 5.3%，转为 2026 年下跌。英伟达收跌 13.7%，Anthropic 收跌 8.5%。BBC 写明，路透社报道美国证交会正在调查英伟达会计实务，但 BBC 尚未独立确认。这是本周 AI 投资回报预期被市场集中重估的一天，不能单独解读为某一家公司的基本面结论。",
                meta: "BBC · CNBC · 11 月 20 日美股收盘",
              },
              {
                lead: "03",
                title: "英特尔签下 18A 首个外部客户，微软成为 EMIB 首个公开客户",
                detail: "CEO 谭应春 11 月 18 日在奥斯汀表示，英特尔已签下 18A 工艺的首个外部客户，但未公布名称；公司技术负责人补充称，客户签署的是 18A-P 制程。谭应春同日宣布，微软是其先进封装技术 EMIB 的首个公开客户。对长期缺少标杆外部客户的英特尔代工业务来说，这是追赶台积电过程中的重要节点，但订单规模与量产时间仍未公开。",
                meta: "CNBC · 11 月 18 日",
              },
              {
                lead: "04",
                title: "阿波罗与高盛为 SpaceX 地面算力定价约 440 亿美元 GPU 融资",
                detail: "路透社和阿波罗新闻稿称，双方已为 SpaceX 采购 GPU 及相关设备定价约 440 亿美元的高级及次级票据，并称这是迄今最大规模的 GPU 融资。交易因需求旺盛而超额认购并上调规模，将为 SpaceX 的地面计算建设提供下一代英伟达 Vera Rubin 芯片；租约计划在 2027 年上半年设备交付后开始。贝莱德、高盛资管以及 KKR 顾问账户提供了锚定认购。即使在股价波动的一周里，超大规模算力融资仍在继续。",
                meta: "阿波罗新闻稿 · 路透社 · 11 月 20 日",
              },
              {
                lead: "05",
                title: "日内瓦自主武器谈判结束：同意继续讨论，未达成有约束力条约",
                detail: "联合国《特定常规武器公约》框架下的谈判于 11 月 21 日结束。128 个缔约国同意在未来两年内继续制定一项国际文书，并可能在 2028 年前形成协议，但并未承诺必须是具有法律约束力的规则。倡导组织 Stop Killer Robots 批评推迟制定有约束力文书会把平民置于风险之中。该机制需要各方同意，进展本身不等于已经建立起禁令或强制标准。",
                meta: "CNBC · 11 月 21 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Nvidia isn’t selling any more AI chips to China", site: "The Verge", date: "2026-11-18", href: "https://www.theverge.com/tech/1036445/nvidia-h200-ai-chips-china-stop-selling" },
              { title: "BIS issues rule addressing remote access to American super-intelligence technology", site: "BIS", date: "2026-11-19", href: "https://www.bis.gov/press-release/bis-issues-rule-addressing-remote-access-american-super-intelligence-technology" },
              { title: "Intel announces first 18A foundry customer", site: "CNBC", date: "2026-11-18", href: "https://www.cnbc.com/2026/11/18/intel-first-18a-foundry-customer.html" },
              { title: "S&P 500 correction and market sell-off", site: "CNBC", date: "2026-11-20", href: "https://www.cnbc.com/2026/11/20/sp-500-correction-market-sell-off.html" },
              { title: "Apollo and Goldman Sachs announce pricing of $44 billion SpaceX GPU financing", site: "Apollo", date: "2026-11-20", href: "https://www.apollo.com/insights-news/pressreleases/2026/11/apollo-and-goldman-sachs-announce-pricing-of-44-billion-spacex-gpu-financing-3407671" },
              { title: "Countries agree to UN talks aiming to regulate killer robots by 2028", site: "CNBC", date: "2026-11-21", href: "https://www.cnbc.com/2026/11/21/countries-agree-to-un-talks-aiming-to-regulate-killer-robots-by-2028.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="本周趋势：大国象征性会晤与国际司法历史性判决并行，欧洲安全、海湾航道和气候谈判同时告急">
          <Rows
            rows={[
              {
                lead: "01",
                title: "中美俄元首在深圳首次三方会晤，发表不提乌克兰与伊朗战事的《和平宣言》",
                detail: "11 月 19 日，习近平、特朗普与普京在深圳举行首次三方会晤。中方随后公布《中俄美元首和平宣言》，内容包括推动联合国改革、增加精炼石油产品生产和供应、强调国家同意原则与国家官员豁免并认为国际刑事法院及类似机构不得滥用管辖权，以及重申「核战争打不赢也打不得」并就降低核风险、防止核扩散进行对话。路透社、美联社和《卫报》均指出，声明没有提及俄罗斯对乌克兰的战争或美伊冲突，也未宣布具体军控谈判安排。会晤本身具有象征意义，但落实机制和强制力仍然有限。",
                meta: "中国常驻联合国代表团 · 路透社 · 美联社 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "国际法院首次判定一个国家构成种族灭绝：认定缅甸对罗兴亚人实施了灭绝罪",
                detail: "联合国新闻报道，国际法院 11 月 19 日在冈比亚诉缅甸案中认定，缅甸安全部队和其他国家机关对若开邦罗兴亚人实施了《灭绝种族罪公约》第二条所禁止的行为，包括杀害群体成员、造成严重身心伤害，以及企图防止该群体生育；同时认定缅甸未能防止、也未能惩处相关罪行。这是该法院首次判定一个国家构成灭绝罪。联合国秘书长古特雷斯称之为对受害者的「有力承认」。判决具有终局性，但法院自身缺乏直接强制执行手段，后续落实仍取决于各国与国际机制。",
                meta: "联合国新闻 · 国际法院 · 11 月 19 日",
              },
              {
                lead: "03",
                title: "COP31 在安塔利亚闭幕：超时两天仍未通过总体气候协议",
                detail: "联合国新闻和路透社报道，在土耳其安塔利亚举行的第 31 届联合国气候大会于 11 月 22 日结束，未能达成总体气候协议。谈判已进行两周并加班两天，成为有记录以来会期最长的一届。关键分歧仍是化石燃料表述，多个国家认为最终文本削弱了既有承诺、未能回应急迫性。大会主席在闭幕式上表示文本没有达成一致。古特雷斯称之为「令人深感失望」的挫折，并强调「谈判室里或许没有共识，科学上却没有含糊」。",
                meta: "联合国新闻 · 路透社 · 11 月 22 日",
              },
              {
                lead: "04",
                title: "俄巡航导弹坠入波兰东南部，北约秘书长随后承诺保卫每一寸领土",
                detail: "波兰总理图斯克表示，11 月 20 日清晨有三枚物体侵入波兰领空，其中一枚是俄罗斯巡航导弹，且正值西方国家在该地区举行军事演习，此事看起来不像意外。国防部长称，一枚 Kh-101 导弹坠入距乌克兰边境约 50 公里的 Nowy Lipowiec；另有一枚疑似导弹和一架喷气动力无人机在附近坠毁。BBC 称无人受伤、也未报告破坏。次日，北约秘书长吕特在华沙说，可以保证北约将保卫波兰的每一寸领土。这是政治与军事声援，并不等于已经自动进入集体防御作战。",
                meta: "BBC · 路透社 · 11 月 20–21 日",
              },
              {
                lead: "05",
                title: "霍尔木兹附近油轮一再遇袭，海湾紧张在一周内持续升温",
                detail: "英国海上贸易行动机构 11 月 21 日通报，霍尔木兹附近有油轮遭不明投射物击中；巴林称一处民用工业设施起火并指责伊朗，伊方则就部分事件给出触雷等说法，路透社未能全部独立核实。同日有报道称卡塔尔代表团在德黑兰接触斡旋。11 月 20 日，卫星和航运数据还显示伊朗在哈尔克岛集结逾 14 艘油轮；22 日，伊方又称再有两艘超级油轮触雷起火，但未公布船名，当时也没有独立机构完成对船名和致因的确认。这条水道的风险已连续数日累积，细节仍需继续交叉核实。",
                meta: "UKMTO / CNBC · 半岛电视台 · 11 月 20–22 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "中俄美元首和平宣言", site: "中国常驻联合国代表团", date: "2026-11-19", href: "https://un.china-mission.gov.cn/chn/zgyw/202611/t20261119_12063191.htm" },
              { title: "Trump, Xi and Putin release 'peace declaration' from unprecedented summit", site: "Reuters", date: "2026-11-19", href: "https://www.reuters.com/5f374b32b07b/world/china/trumps-historic-meeting-with-xi-putin-headlines-asia-trip-2026-11-18/" },
              { title: "World’s top court finds Myanmar guilty of genocide against Rohingya", site: "UN News", date: "2026-11-19", href: "https://news.un.org/en/story/2026/11/1168836" },
              { title: "COP31 ends without climate pact as UN chief warns there is ‘no ambiguity in the science’", site: "UN News", date: "2026-11-22", href: "https://news.un.org/en/story/2026/11/1168855" },
              { title: "NATO will defend every inch of Polish territory, Rutte says", site: "Reuters", date: "2026-11-21", href: "https://www.reuters.com/3fec1b0a85a0/world/nato-will-defend-every-inch-polish-territory-rutte-says-2026-11-21/" },
              { title: "Two tanker attacks reported near Oman’s Khasab, UKMTO says", site: "CNBC", date: "2026-11-21", href: "https://www.cnbc.com/2026/11/21/two-tanker-attacks-reported-near-omans-khasab-ukmto-says.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="本周趋势：艺术市场与文学奖高光密集，东亚考古集中公布，教育系统与生成式 AI 的冲突走向问责">
          <Rows
            rows={[
              {
                lead: "01",
                title: "梵高《开花的栗树》含佣金 1.904 亿美元成交，创下该画家拍卖纪录",
                detail: "苏富比纽约 11 月 18 日晚拍出这幅 1890 年作品，落槌价 1.65 亿美元、含佣金 1.904 亿美元，打破梵高此前的拍卖纪录。拍卖前，卖家与画作前主人费舍尔家族就纳粹时期来源达成和解。这是本周全球艺术市场最受关注的成交，也把来源审查再次带到高价印象派拍卖的前台。",
                meta: "The Art Newspaper · BBC · 11 月 18–19 日",
              },
              {
                lead: "02",
                title: "阿萨迪凭《Paradiso 17》获美国国家图书奖小说奖",
                detail: "巴勒斯坦犹太血统作家汉娜·莉莉丝·阿萨迪 11 月 18 日晚在纽约凭其第三部小说获奖，作品受其已故巴勒斯坦父亲在 1948 年逃离故土的经历启发，讲述流亡者的心理代价。埃及作家阿卜杜勒拉赫曼·勒金迪凭狱中回忆录获非虚构奖，但因被拒签未能出席；叙利亚翻译奖入围作家萨马尔·亚兹贝克同样被拒签。萨尔曼·拉什迪获得美国文学杰出贡献奖章。文学荣誉与签证政治在同一现场交错。",
                meta: "卫报 · 美联社 · 11 月 18 日晚",
              },
              {
                lead: "03",
                title: "广西崇左发现中国已知年代最晚的直立人化石",
                detail: "《自然》发表两篇论文，报道广西崇左纳贤、芭仙洞穴出土的 9 枚晚中更新世牙齿，年代约 32.4 万至 18.4 万年前。其中 8 颗被鉴定为直立人，是中国迄今已知年代最晚的直立人记录，也是东亚南部亚热带雨林中首次确认；编号 PA1796 的牙齿形态不同，种属仍有待确定。这一发现填补了中国南方晚中更新世直立人化石记录的空白，也说明早期人类对雨林环境的适应比以往认识更复杂。",
                meta: "《自然》 · 新华社 · 11 月 18–19 日",
              },
              {
                lead: "04",
                title: "韩国教育部长因高考防人工智能作弊措施混乱辞职",
                detail: "韩联社报道，教育部长官崔教振 11 月 22 日请辞，总统李在明约一小时后接受。崔教振表示，大学修学能力考试前夕临时改规则，给考生和公众造成不便，作为主管部长无法回避准备不足的批评。考试于 11 月 19 日举行。为防范人工智能辅助作弊，考前临时规定考生只能带铅笔进入考场，并用贴纸覆盖衣扣以防微型摄像头；考试期间还向全国手机发送三次紧急灾害警报。教育部称考试中发现 111 起涉及电子设备的作弊嫌疑。生成式 AI 已从技术议题变成公共教育治理危机。",
                meta: "韩联社 · 《卫报》 · 11 月 22 日",
              },
              {
                lead: "05",
                title: "浙江上山国家考古遗址公园暨上山博物馆正式开放",
                detail: "11 月 21 日，上山国家考古遗址公园暨上山博物馆在浙江省金华市浦江县开放。以上山遗址为代表的「上山文化」，是长江下游迄今发现年代最早的新石器时代考古学文化，也被视为实证中华约一万年文化史的重要标识。20 年来，相关遗址已扩展到浙江 4 市 12 县的 24 处。这与本周稍早国家文物局公布的长江文明溯源成果一起，构成本周中文世界最集中的考古公共呈现。",
                meta: "中国新闻网 · 11 月 21 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Van Gogh painting sells for record after Nazi-loot claims", site: "The Art Newspaper", date: "2026-11-19", href: "https://www.theartnewspaper.com/2026/11/19/van-gogh-painting-sells-for-record-7778m-after-nazi-loot-claims" },
              { title: "Hannah Lillith Assadi’s Paradiso 17 wins National Book Award", site: "The Guardian", date: "2026-11-19", href: "https://www.theguardian.com/books/2026/nov/19/hannah-lillith-assadi-paradiso-17-wins-national-book-award" },
              { title: "Evidence for late Middle Pleistocene Homo erectus in mainland East Asia", site: "Nature", date: "2026-11-18", href: "https://www.nature.com/articles/s41586-026-11271-3" },
              { title: "Education minister resigns over college exam chaos amid AI cheating fears", site: "Yonhap", date: "2026-11-22", href: "https://en.yna.co.kr/view/AEN20261122001052315" },
              { title: "上山国家考古遗址公园暨上山博物馆正式开放", site: "中国新闻网", date: "2026-11-21", href: "https://www.chinanews.com.cn/cul/2026/11-21/10735830.shtml" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="本周趋势：《侠盗猎车手 6》以接近满分的口碑和创纪录首发吞掉议程，生成式工具的披露问题在周末爆出">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《侠盗猎车手 6》发售，发行商估计首日零售额 37.9 亿美元",
                detail: "Rockstar 这款作品于 11 月 19 日登陆 PlayStation 5 与 Xbox Series。评测解禁后，Metacritic 媒体均分为 99，与 1998 年《塞尔达传说：时之笛》并列历史最高。Take-Two 11 月 20 日宣布，按公司估计，截至 19 日的全球首日零售额达到 37.9 亿美元，并称这是「任何媒介中最大的娱乐首发」；预售 3250 万套。这是发行商自己的估计，明显高于此前第三方数据公司的首日估算。PC 版和线上模式的明确时间表仍未公布。",
                meta: "Take-Two 官方公告 · 美联社 · 卫报 · 11 月 19–20 日",
              },
              {
                lead: "02",
                title: "《以撒的结合：忏悔+》开发方移除未披露的人工智能生成音乐",
                detail: "The Verge 11 月 22 日报道，玩家在一套以《侠盗猎车手》为主题的内容里发现音频文件带有 Suno 元数据，并可回溯到该平台上的曲目，游戏在 Steam 上遭到大量差评。创作者 Edmund McMillen 道歉，称自己完全不知道这段恶搞使用了生成式音乐。Valve 要求开发者披露生成式人工智能的使用情况。发现后数小时内，发行商 Nicalis 表示已更新游戏并移除这些文件。生成式工具进入已上线内容后，披露与署名规则正在被玩家直接问责。",
                meta: "The Verge · 11 月 22 日",
              },
              {
                lead: "03",
                title: "Toby Fox 称《Deltarune》第 6 章已「结构完成」，第 7 章已开工",
                detail: "Toby Fox 在 2026 年秋季通讯中说，第 6 章已是可以从头玩到尾的结构完整草稿，所有地图、事件和战斗都已存在。他同时写明，这是较短的一章，关键场景和细节的呈现仍「火候不够」，还有可选内容尚未做完，不能赶工。已完成第 6 章工作的成员已转做第 7 章。与《GTA 6》的全球首发不同，这条更新展示的是长线独立作品按自己节奏推进的另一面。",
                meta: "PC Gamer · GamesRadar · 11 月 20–21 日",
              },
              {
                lead: "04",
                title: "《暗黑地牢 II》公布付费扩展包「屠夫收容所」，计划 2027 年推出",
                detail: "Red Hook Studios 公布 The Butcher's Asylum，并发布完整玩法预告。它将加入独立竞技场模式：玩家组建队伍面对新的敌人组合，并转动「马戏团团长」的转盘获取奖励。团长将成为游戏的第 16 位英雄，也是该角色首次可玩。官方称扩展包计划于 2027 年推出，Steam 页面已可加入愿望单，具体发售日尚未公布。",
                meta: "Red Hook Studios 官方新闻 · 11 月 21–22 日",
              },
              {
                lead: "05",
                title: "腾讯第三季度本土游戏收入同比增长 11%",
                detail: "腾讯 11 月 18 日公布，第三季度本土市场游戏收入 476 亿元，同比增长 11%，主要由《三角洲行动》、《无畏契约：源能行动》和《王者荣耀》带动；国际市场游戏收入 189 亿元，同比下降 9%（按固定汇率计算下降 4%）。在全球目光聚集于《GTA 6》的同时，这份财报显示中国本土长青与射击产品仍在拉动增长。",
                meta: "第一财经 · 腾讯公告 · 11 月 18 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Grand Theft Auto VI shatters entertainment box office records", site: "Take-Two", date: "2026-11-20", href: "https://www.take2games.com/ir/news/grand-theft-auto-vi-shatters-entertainment-box-office-records" },
              { title: "Sales of Grand Theft Auto VI so far", site: "AP News", date: "2026-11-20", href: "https://apnews.com/article/grand-theft-auto-gta-vice-city-playstation-15c69f76548ab5659bc3fe44a69756d8" },
              { title: "Grand Theft Auto VI: critics response", site: "The Guardian", date: "2026-11-19", href: "https://www.theguardian.com/games/2026/nov/19/grand-theft-auto-vi-critics-response-masterpiece" },
              { title: "Binding of Isaac developer removes AI music from Repentance+", site: "The Verge", date: "2026-11-22", href: "https://www.theverge.com/games/1039770/binding-of-isaac-ai-music" },
              { title: "Deltarune Chapter 6 is structurally complete", site: "PC Gamer", date: "2026-11-21", href: "https://www.pcgamer.com/games/rpg/deltarune-chapter-6-is-structurally-complete-while-development-has-begun-on-chapter-7-according-to-toby-fox/" },
              { title: "The Butcher’s Asylum coming 2027", site: "Red Hook Studios", date: "2026-11-21", href: "https://www.darkestdungeon.com/news/the-butcher-s-asylum-coming-2027/" },
            ]}
          />
        </Section>
      ) : null}

      {show("infra") ? (
        <Section heading="AI Infra 链路回顾" id="infra" caption="日报从 11 月 19 日起刊，「AI每日一学」在 20 日转为 AI Infra 核心链路，因此本周实际刊出四期，而不是七期">
          <Callout lead="先说明范围" tone="info">
            11 月 16–18 日尚未开始日报。19 日仍讲测试时计算；从 20 日起改为沿着在线推理栈往下拆。下面用全景图把这四课放回同一条链路，而不是把它们当成互不相关的四篇文章。
          </Callout>
          <Segmented
            value={infraView}
            onChange={setInfraView}
            options={[
              { value: "map", label: "全景" },
              { value: "d19", label: "19 日 测试时计算" },
              { value: "d20", label: "20 日 调度与显存" },
              { value: "d21", label: "21 日 PD 分离" },
              { value: "d22", label: "22 日 前缀缓存" },
            ]}
          />
          {renderInfraMap(theme, infraView)}
          <Text>{INFRA_CAPTION[infraView]}</Text>
          <Diagram
            direction="horizontal"
            nodes={[
              { id: "ttc", label: "测试时计算", detail: "11/19 多想一会", kind: "box" },
              { id: "sched", label: "连续批处理", detail: "11/20 迭代级调度", kind: "box" },
              { id: "page", label: "PagedAttention", detail: "11/20 分页 KV", kind: "box" },
              { id: "pd", label: "PD 分离", detail: "11/21 分池传输", kind: "box" },
              { id: "radix", label: "前缀缓存", detail: "11/22 复用 Prefill", kind: "box" },
            ]}
            edges={[
              { from: "ttc", to: "sched", label: "消耗算力" },
              { from: "sched", to: "page", label: "需要显存底座" },
              { from: "page", to: "pd", label: "KV 可被搬走" },
              { from: "pd", to: "radix", label: "缓存仍可命中" },
            ]}
          />
          <Steps
            steps={[
              { title: "19 日：先问要不要多花推理算力", detail: "测试时计算把「把模型做大」和「让已有模型多想一会」分开。多出来的步数，最终还是要落在后面的调度、显存和网络上。" },
              { title: "20 日：把请求调度和 KV 显存先打通", detail: "Continuous Batching 避免短请求被长请求拖死；PagedAttention 按页管理 KV，减少碎片，并为共享和拆分做准备。" },
              { title: "21 日：把互相干扰的两个阶段拆开", detail: "Prefill 吃计算，Decode 吃显存带宽。拆到不同 GPU 池后，正在生成的请求不再被新到达的长提示打断，但 KV 必须通过高速网络搬走。" },
              { title: "22 日：让重复出现的提示不必再算一遍", detail: "前缀缓存和 RadixAttention 把已计算的提示组织成树。命中缩短的是 TTFT 里重算提示的部分，Decode 仍要逐步进行。" },
            ]}
          />
          <Table
            columns={["日期", "主题", "在栈中的位置", "主要打通的问题", "和前后课的关系"]}
            rows={[
              ["11/19", "测试时计算", "应用 / 推理策略", "用更多推理换质量，而不是只做更大的模型", "它决定要消耗多少推理资源，本身不解决调度和显存"],
              ["11/20", "Continuous Batching 与 PagedAttention", "调度 + 显存管理", "迭代级进出批次，分页存放 KV、减少碎片", "给后两天的阶段拆分和前缀复用提供底座"],
              ["11/21", "Prefill-Decode 分离", "集群架构与网络", "避免长 Prefill 打断 Decode，引入 KV 传输", "建立在分页 KV 可被寻址、搬移的前提上"],
              ["11/22", "前缀缓存与 RadixAttention", "缓存复用与调度", "跳过已见过的 Prefill，缩短首字等待", "省的是重复提示；不能代替分离，也不加速逐词 Decode"],
            ]}
          />
        </Section>
      ) : null}

      {show("glossary") ? (
        <Section heading="本周专业名词讲解表" id="glossary" caption="按「术语、通俗解释、作用或关联」集中说明本周新闻和课程里出现的关键说法">
          <Segmented value={glossCat} onChange={setGlossCat} options={GLOSS_OPTIONS} />
          <Table
            columns={["术语", "通俗解释", "作用或关联"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}

      <BackToTop />
    </Page>
  );
}
