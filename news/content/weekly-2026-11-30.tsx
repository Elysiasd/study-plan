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
type ChartView = "topics" | "market";
type InfraView = "map" | "d30" | "d01" | "d02" | "d03" | "d04" | "d05" | "d06";
type GlossCat = "all" | "crypto" | "model" | "market" | "world" | "culture" | "infra";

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
  row?: number;
};

const WEEK_DAYS = ["30 一", "1 二", "2 三", "3 四", "4 五", "5 六", "6 日"];

const LANES: { id: Exclude<Lane, "all">; label: string }[] = [
  { id: "ai", label: "AI" },
  { id: "tech", label: "科技" },
  { id: "politics", label: "政治" },
  { id: "culture", label: "人文" },
  { id: "games", label: "游戏" },
];

const WEEK_EVENTS: WeekEvent[] = [
  { lane: "ai", day: 0, label: "Step 5" },
  { lane: "ai", day: 0, label: "格密码论文", row: 1 },
  { lane: "ai", day: 1, label: "OpenAI×AWS" },
  { lane: "ai", day: 1, label: "FT：融资难", row: 1 },
  { lane: "ai", day: 2, label: "NSA 警告" },
  { lane: "ai", day: 2, label: "ISP 反例", row: 1 },
  { lane: "ai", day: 3, label: "六家联署" },
  { lane: "ai", day: 3, label: "DeepSeek 设限", row: 1 },
  { lane: "ai", day: 4, label: "营收不及标" },
  { lane: "ai", day: 4, label: "四维庞加莱", row: 1 },
  { lane: "ai", day: 5, label: "联合声明" },
  { lane: "ai", day: 6, label: "NSA 拟设许可" },
  { lane: "tech", day: 0, label: "机器人管制" },
  { lane: "tech", day: 0, label: "神舟23返回", row: 1 },
  { lane: "tech", day: 1, label: "闭门问询" },
  { lane: "tech", day: 2, label: "华为云出海" },
  { lane: "tech", day: 3, label: "参院作证" },
  { lane: "tech", day: 3, label: "Chrome P-256", row: 1 },
  { lane: "tech", day: 4, label: "10-Q 延迟" },
  { lane: "tech", day: 4, label: "纳指 −2.36%", row: 1 },
  { lane: "tech", day: 5, label: "天问二号采样" },
  { lane: "tech", day: 5, label: "BTC<4.1万", row: 1 },
  { lane: "politics", day: 0, label: "桑切斯辞党首" },
  { lane: "politics", day: 1, label: "金正恩访华" },
  { lane: "politics", day: 1, label: "组阁协议", row: 1 },
  { lane: "politics", day: 2, label: "北约外长会" },
  { lane: "politics", day: 3, label: "丹法核威慑" },
  { lane: "politics", day: 3, label: "德召见俄使", row: 1 },
  { lane: "politics", day: 4, label: "F-16 坠海" },
  { lane: "politics", day: 4, label: "博尔顿判刑", row: 1 },
  { lane: "politics", day: 6, label: "艾森科特组阁" },
  { lane: "politics", day: 6, label: "误击结论", row: 1 },
  { lane: "culture", day: 1, label: "巴菲特去世" },
  { lane: "culture", day: 1, label: "中餐入非遗", row: 1 },
  { lane: "culture", day: 3, label: "zellige 之争" },
  { lane: "culture", day: 4, label: "拒发 AI 文字" },
  { lane: "culture", day: 5, label: "隧道火灾" },
  { lane: "culture", day: 5, label: "YouTube 新规", row: 1 },
  { lane: "culture", day: 6, label: "拉蒙特·扬" },
  { lane: "games", day: 1, label: "新品节取消" },
  { lane: "games", day: 1, label: "GTA 占 40%", row: 1 },
  { lane: "games", day: 2, label: "Xbox 降门槛" },
  { lane: "games", day: 3, label: "光环交动视" },
  { lane: "games", day: 3, label: "战争黎明4", row: 1 },
  { lane: "games", day: 4, label: "星布谷地" },
  { lane: "games", day: 4, label: "旗帜风波", row: 1 },
  { lane: "games", day: 5, label: "TGA 预告 Soul" },
];

const LANE_CAPTION: Record<Lane, string> = {
  all: "示意：把本周已核实的高点按领域排进同一条时间轴（按事件发生地的日期归档），标签是简称，详情见各领域条目。周三到周五最密集：NSA 警告、黄仁勋作证、英伟达 10-Q 延迟和 AI 股大跌挤在三天里。",
  ai: "AI 主线：周一 Anthropic 格密码论文开头，周三 NSA 警告，周四六家公司联署，周六 OpenAI 与 Anthropic 联合声明，周日路透曝 NSA 拟设许可。同一周里，OpenAI 营收报道和数学成果争议也在发酵。",
  tech: "科技主线：英伟达从周二闭门问询、周四参院作证，到周五宣布 10-Q 延迟；密码冲击落到 Chrome 证书规则和比特币价格上。航天的两件事在周一和周六。",
  politics: "政治主线：以色列组阁从周二的协议推进到周日宣布成立政府；俄乌战场白天空袭连续多日；霍尔木兹海峡从油轮触雷演变到 F-16 被误击；欧洲出现右转和安全自主两条线。",
  culture: "人文主线：周二巴菲特、迈克尔·凯恩相继离世，中餐列入非遗；后半周出版、流媒体相继给 AI 内容划线；周六福建隧道火灾是本周伤亡最重的国内事故。",
  games: "游戏主线：平台规则大调整（Valve、Xbox）贯穿前半周；《GTA VI》的影响从玩家时长扩散到版权和政治争议；米哈游新作与 RTS 回归是本周的产品亮点。",
};

const TOPIC_DAYS = ["11/30", "12/1", "12/2", "12/3", "12/4", "12/5", "12/6"];
const TOPICS: { label: string; n: number[] }[] = [
  { label: "AI×密码学", n: [0, 0, 1, 2, 0, 3, 2] },
  { label: "英伟达风波", n: [2, 3, 2, 2, 2, 1, 0] },
  { label: "OpenAI", n: [1, 2, 3, 1, 1, 4, 2] },
  { label: "Anthropic", n: [1, 1, 2, 2, 1, 1, 2] },
  { label: "俄乌", n: [2, 1, 1, 1, 0, 2, 0] },
  { label: "霍尔木兹/伊朗", n: [0, 1, 0, 0, 1, 1, 1] },
  { label: "以色列组阁", n: [0, 1, 0, 1, 0, 0, 1] },
  { label: "GTA VI", n: [1, 1, 1, 0, 0, 1, 0] },
];

const MARKET: { label: string; v: number; note: string }[] = [
  { label: "道指", v: -0.76, note: "−0.76%" },
  { label: "标普 500", v: -1.47, note: "−1.47%" },
  { label: "纳指", v: -2.36, note: "−2.36%" },
  { label: "日经 225", v: -2.7, note: "−2.7%" },
  { label: "KOSPI", v: -5, note: "−5%" },
  { label: "英特尔", v: -7, note: "逾 −7%" },
  { label: "AMD", v: -8, note: "−8%" },
  { label: "英伟达", v: -8, note: "近 −8%" },
  { label: "Nebius", v: -11.5, note: "约 −11.5%" },
  { label: "CoreWeave", v: -12, note: "超 −12%" },
];

const CRYPTO_CHAIN: { date: string; title: string; sub: string }[] = [
  { date: "11/30", title: "Anthropic 论文", sub: "格密码理论攻击" },
  { date: "12/2", title: "NSA 指引", sub: "立即加速迁移 PQC" },
  { date: "12/3", title: "六家联署", sub: "Chrome 弃 P-256 CA" },
  { date: "12/3–5", title: "市场反应", sub: "BTC 跌破 4.1 万" },
  { date: "12/5", title: "OA×ANT 声明", sub: "弱点已报告政府" },
  { date: "12/6", title: "NSA 拟收紧", sub: "研究许可 + 先看" },
];

const INFRA_CAPTION: Record<InfraView, string> = {
  map: "全景示意：最上层是后训练 / RL，它同时驱动推理引擎（生成 rollout）和训练框架（更新权重）。中间两列是推理与训练各自的优化，往下落到单个 kernel 的 Roofline 天花板，最底层是所有方法都要付账的集群网络和容错。高亮的方框是所选那一期，虚线标出它和其他期的关联。",
  d30: "11/30 Ring AllReduce 与梯度分桶：数据并行每步都要把所有卡的梯度求和。Ring 让每卡只收发约 2 倍梯度大小，与卡数基本无关；DDP 把梯度装进约 25 MB 的桶，反向算完一桶就发一桶，把通信藏到计算后面。张量并行、RL 权重广播用的也是这套 NCCL 集合通信。",
  d01: "12/1 RL 后训练的 Rollout ⇄ Trainer 权重同步：推理引擎用当前权重生成回答，Trainer 更新后要把几十到上百 GB 的新权重重分片并送回推理引擎。瓶颈是两个「等」：生成长尾让训练干等，权重回传让生成干等。共置（verl）和分离（OpenRLHF / AReaL）是两种取舍。",
  d02: "12/2 CUDA Graph：decode 每步要发上千个小 kernel，batch 小时 CPU 发射比 GPU 计算还慢。把一步前向录成图、按 batch 大小分桶，每步只 replay 一次。代价是每张图占显存、形状和地址必须固定。RL 的 rollout 也跑在用了它的推理引擎上。",
  d03: "12/3 异步 Checkpoint 与弹性恢复：万卡训练中故障是常态。PyTorch DCP 让各 rank 只存自己的分片，先快照到 pinned CPU 内存，再由后台线程写盘，训练只阻塞秒级；故障后 torchrun 重新会合并加载最近存档。分片布局由 TP / FSDP 决定。",
  d04: "12/4 张量并行与序列并行：把一层内的矩阵乘按列、按行切到多卡，每层前向、反向各需 AllReduce；序列并行把 LayerNorm、Dropout 也按序列维切开，用 AllGather + ReduceScatter 替代 AllReduce，激活显存再省一截。通信压在关键路径上，所以 TP 通常不出一个 NVLink 域。",
  d05: "12/5 Roofline 与算子融合：性能上限 = min(峰值算力, 算术强度 × 显存带宽)。Norm、Softmax、激活这类算子每字节只做几次运算，卡在带宽上；融合不减少运算、只减少 HBM 往返。它解释了为什么 CUDA Graph 主要帮小 batch，也是判断重计算是否划算的尺子。",
  d06: "12/6 激活重计算：激活随 token 数增长，长序列时比参数更占显存。前向只在检查点留输入，反向时重放前向再算梯度；选择性重计算只丢注意力里的 s×s 张量，激活降约 5 倍、重算开销大减。它与序列并行出自同一篇论文，常一起开。",
};

const GLOSS_OPTIONS: { value: GlossCat; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "crypto", label: "密码学" },
  { value: "model", label: "模型与研究" },
  { value: "market", label: "芯片与市场" },
  { value: "world", label: "国际政治" },
  { value: "culture", label: "人文与游戏" },
  { value: "infra", label: "AI Infra" },
];

const GLOSSARY: GlossRow[] = [
  { cat: "crypto", term: "后量子密码（PQC）", meaning: "设计成连量子计算机也难破解的新一代加密算法，多基于格等数学难题；美国 NIST 已发布标准。", why: "NSA 12/2 要求国家安全系统立即加速迁移；OpenAI 与 Anthropic 称新发现不影响 NIST 后量子标准。" },
  { cat: "crypto", term: "ECDSA P-256（椭圆曲线签名）", meaning: "当前网站证书、加密货币广泛使用的一类签名算法，P-256 是其中最常用的曲线之一。", why: "Chrome 宣布 2027-03-15 起拦截链上含 P-256 CA 密钥的证书，约影响其信任的四分之一 TLS 证书。" },
  { cat: "crypto", term: "CA 证书链", meaning: "浏览器信任网站的「担保链」：根证书 → 中间 CA → 网站证书，任何一环不被信任整条链失效。", why: "Chrome 新规针对的是链上 CA 的密钥，网站自己的 P-256 密钥暂不受影响。" },
  { cat: "crypto", term: "格密码", meaning: "基于高维「格」中找最短向量等难题的加密方法，是后量子标准的主要基础。", why: "Anthropic 11/30 公布理论攻击途径，NPR 称现实中不可行；联合声明称本周弱点与此无关。" },
  { cat: "crypto", term: "P = BQP", meaning: "量子计算机能高效解决的问题（BQP）是否也能被普通计算机高效解决；若成立，量子优势将不复存在。", why: "Shkreli 传闻 OpenAI 已证明，OpenAI 首席研究官明确否认；传闻仍加剧了比特币抛售。" },
  { cat: "model", term: "开放权重", meaning: "公开模型参数文件，任何人可下载、部署、微调；不等于公开训练数据和代码。", why: "亚马逊 Ergo、英伟达 Nemotron 4、阿里 Qwen4 相继开放；DeepSeek 却规定前沿级模型默认不开放。" },
  { cat: "model", term: "MoE 总参数 / 激活参数", meaning: "混合专家模型很大，但每个 token 只调用一小部分「专家」，实际参与计算的叫激活参数。", why: "Step 5 Preview 总 6000 亿、激活 270 亿；Qwen4-35B-A3B 每 token 约激活 3.8B。" },
  { cat: "model", term: "Lean 4 形式化证明", meaning: "把数学证明写成机器可逐步检查的代码，编译通过即说明推理没有漏洞（前提是命题表述正确）。", why: "Anthropic 的不变子空间反例、OpenAI 的四维球面结果都附了 Lean 证明，但数学界仍在核查论文本身。" },
  { cat: "model", term: "不变子空间问题", meaning: "泛函分析的著名难题：希尔伯特空间上每个有界算子是否都有非平凡的闭不变子空间。", why: "Anthropic 称 Claude 内部研究模型给出了反例（即答案为否），属待同行评审的预印本。" },
  { cat: "model", term: "光滑四维庞加莱猜想", meaning: "问：与四维球面「拓扑上一样」的光滑流形，是否也一定「光滑结构上一样」。反例叫「怪」四维球面。", why: "OpenAI 12/4 发布六篇手稿称构造出怪四维球面，拓扑学界正在独立核查。" },
  { cat: "model", term: "分离式推理（PD 分离）", meaning: "把读提示（prefill，算力密集）和逐字生成（decode，带宽密集）放到不同机器甚至不同芯片上。", why: "英伟达与 Cerebras 合作：GPU 做 prefill、Cerebras 生成 token；MiniMax Forge 也用到这一思路。" },
  { cat: "market", term: "10-Q / NT 10-Q", meaning: "10-Q 是美股公司季报；NT 10-Q 是「无法按期提交」的通知。", why: "英伟达 12/4 提交 NT 10-Q，为 2006 年 9 月以来首次。" },
  { cat: "market", term: "财务内控重大缺陷", meaning: "公司财务报告的内部控制存在可能导致重大错报的漏洞，需要在年报中披露。", why: "英伟达披露该缺陷并撤回此前的有效性结论，是投资者最警惕的信号之一。" },
  { cat: "market", term: "新云（neocloud）", meaning: "专门出租 GPU 算力的新兴云厂商，如 CoreWeave、Nebius，通常高负债扩张。", why: "12/4 CoreWeave 跌超 12%、Nebius 约 11.5%，对 AI 收入放缓最敏感。" },
  { cat: "market", term: "信用利差", meaning: "企业债收益率高出国债的部分，越大说明市场认为违约风险越高。", why: "路透：数据中心项目债利差三个月扩大约 118 个基点，云巨头仅 18 个。" },
  { cat: "market", term: "指数纳入的被动买盘", meaning: "股票进入纳指 100 等指数后，跟踪指数的基金必须按权重买入。", why: "Anthropic 12/21 纳入纳指 100，摩根大通估算带来超 120 亿美元买盘。" },
  { cat: "world", term: "少数派政府与信任投票", meaning: "执政联盟席位不过半，靠议会外政党支持或弃权维持；新政府须先通过议会信任投票。", why: "艾森科特以 46 席确认支持组「紧急政府」，须一周内交议会表决。" },
  { cat: "world", term: "前沿核威慑（dissuasion avancée）", meaning: "法国把核威慑合作延伸到欧洲伙伴：联合演习、情报共享，但不部署核武、不自动报复。", why: "丹麦 12/3 与法国签署声明，被视为欧洲安全自主的一步。" },
  { cat: "world", term: "推定拒绝（presumption of denial）", meaning: "出口许可默认不批，除非申请方证明有特殊理由，是最严格的管制口径之一。", why: "美国 MATCH Act 要求盟国对先进光刻设备采用，欧盟成员国集体反对。" },
  { cat: "culture", term: "Slopaganda", meaning: "slop（AI 垃圾内容）+ propaganda（宣传）：用生成式 AI 批量制造、在社交媒体扩散的低质宣传。", why: "牛津 2026 年度词，使用频率同比增长 1300%。" },
  { cat: "culture", term: "人类非遗代表作名录", meaning: "联合国教科文组织认定的「人类非物质文化遗产代表作」，由政府间委员会每年审议。", why: "「中餐」入选后中国项目增至 46 个；阿尔及利亚 zellige 入选引发与摩洛哥争议。" },
  { cat: "culture", term: "开箱（loot box）", meaning: "付费购买、内容随机的虚拟奖励包，常被批评接近赌博。", why: "英国政府研究显示 45% 的儿童曾为开箱花钱，要求业界加强保护。" },
  { cat: "culture", term: "DMCA 删除通知", meaning: "美国《数字千年版权法》下，版权方可要求平台删除侵权内容的正式通知。", why: "Take-Two 用 11 份通知清理约 7,857 个 GTA VI 非官方 PC 移植仓库。" },
  { cat: "infra", term: "Ring AllReduce", meaning: "把所有卡排成环、分块接力求和再分发；每卡收发量约为 2 倍数据大小，与卡数基本无关。", why: "11/30 期主题；数据并行、张量并行和 RL 权重同步都依赖这类集合通信。" },
  { cat: "infra", term: "梯度分桶（bucketing）", meaning: "把梯度按约 25 MB 打包，反向算完一包就发一包，让通信与计算重叠。", why: "PyTorch DDP 默认做法；桶太小延迟累积，太大则重叠不足。" },
  { cat: "infra", term: "Rollout / Trainer 权重同步", meaning: "RL 后训练中，训练端更新完权重后要重分片、传给推理引擎，下一轮才能用新策略生成。", why: "12/1 期主题；MiniMax 本周公开的 Forge V2.0 也围绕这一问题设计。" },
  { cat: "infra", term: "CUDA Graph", meaning: "把一串 GPU 指令录成一张图，之后一次性回放，省掉 CPU 逐个发射 kernel 的开销。", why: "12/2 期主题；vLLM、SGLang 在 decode 阶段默认使用。" },
  { cat: "infra", term: "异步 Checkpoint（DCP）", meaning: "先把模型状态快照到 CPU 内存，再在后台写盘，训练几乎不停；分片保存、可按新卡数重载。", why: "12/3 期主题；与 torchrun 弹性重启配合实现故障恢复。" },
  { cat: "infra", term: "张量并行 / 序列并行", meaning: "张量并行把一层的矩阵按行列切到多卡；序列并行把其余逐 token 的操作按序列切开，进一步省激活显存。", why: "12/4 期主题；通常限制在一个 NVLink 域内。" },
  { cat: "infra", term: "Roofline / 算术强度", meaning: "算术强度 = 每读 1 字节做多少次运算；Roofline 图据此判断一个算子是卡在算力还是卡在带宽。", why: "12/5 期主题；脊点左侧的算子靠融合减少搬运。" },
  { cat: "infra", term: "算子融合", meaning: "把相邻的几个小算子合成一个 kernel，中间结果留在片上，不反复读写显存。", why: "12/5 期主题；torch.compile、CUTLASS epilogue 都在做这件事。" },
  { cat: "infra", term: "激活重计算", meaning: "前向时少存中间结果，反向需要时再算一遍，用额外算力换显存。", why: "12/6 期主题；选择性重计算只丢注意力里最大的 s×s 张量。" },
];

function laneColor(theme: Theme, id: Exclude<Lane, "all">) {
  const c = theme.dataviz.categorical;
  const map: Record<Exclude<Lane, "all">, string> = { ai: c[0], tech: c[1], politics: c[2], culture: c[3], games: c[4] };
  return map[id];
}

function renderWeekLanes(theme: Theme, lane: Lane) {
  const left = 86;
  const top = 56;
  const width = 650;
  const rowH = 60;
  const colW = width / 7;
  return (
    <svg width="100%" viewBox="0 0 760 370" role="img" aria-label="本周五个领域事件时间轴">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        本周时间轴（11 月 30 日–12 月 6 日）
      </text>
      <text x="736" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={13}>
        只标高点，不是完整日志
      </text>
      {WEEK_DAYS.map((d, i) => (
        <text key={d} x={left + colW * i + colW / 2} y={50} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>
          {d}
        </text>
      ))}
      {LANES.map((row, r) => {
        const active = lane === "all" || lane === row.id;
        const y = top + r * rowH;
        return (
          <g key={row.id} opacity={active ? 1 : 0.28}>
            <text x="16" y={y + 36} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15} fontWeight={theme.weight.medium}>
              {row.label}
            </text>
            <line x1={left} y1={y + 32} x2={left + width} y2={y + 32} stroke={theme.text.tertiary} strokeOpacity={0.35} strokeWidth={1} />
          </g>
        );
      })}
      {WEEK_EVENTS.map((ev) => {
        const r = LANES.findIndex((l) => l.id === ev.lane);
        const active = lane === "all" || lane === ev.lane;
        const x = left + colW * ev.day + colW / 2;
        const y = top + r * rowH + 32;
        const second = ev.row === 1;
        return (
          <g key={ev.lane + ev.day + ev.label} opacity={active ? 1 : 0.18}>
            {second ? null : <circle cx={x} cy={y} r={7} fill={laneColor(theme, ev.lane)} />}
            <text x={x} y={second ? y + 20 : y - 12} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={11}>
              {ev.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function renderTopicHeat(theme: Theme) {
  const c = theme.dataviz.categorical;
  const left = 140;
  const top = 80;
  const cw = 84;
  const ch = 34;
  const max = 4;
  return (
    <svg width="100%" viewBox="0 0 760 400" role="img" aria-label="本周主题热度热力图">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        主题热度：每日日报中提到该主题的条目数
      </text>
      <text x="24" y="48" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        按新闻日期统计（12/1–12/7 七期日报，每期覆盖前一天），一个条目可计入多个主题
      </text>
      {TOPIC_DAYS.map((d, i) => (
        <text key={d} x={left + i * cw + cw / 2} y={top - 4} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
          {d}
        </text>
      ))}
      {TOPICS.map((t, r) => (
        <g key={t.label}>
          <text x={left - 10} y={top + r * ch + ch / 2 + 9} textAnchor="end" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
            {t.label}
          </text>
          {t.n.map((v, i) => (
            <g key={i}>
              <rect x={left + i * cw + 2} y={top + r * ch + 6} width={cw - 4} height={ch - 4} rx={5} fill={v === 0 ? theme.fill.secondary : c[r < 4 ? 0 : r < 7 ? 2 : 4]} fillOpacity={v === 0 ? 0.6 : 0.25 + (0.75 * v) / max} />
              <text x={left + i * cw + cw / 2} y={top + r * ch + ch / 2 + 9} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={12}>
                {v === 0 ? "" : v}
              </text>
            </g>
          ))}
          <text x={left + 7 * cw + 8} y={top + r * ch + ch / 2 + 9} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
            {"Σ " + t.n.reduce((a, b) => a + b, 0)}
          </text>
        </g>
      ))}
      <text x="24" y="368" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        读法：英伟达风波前半周天天上版，周末淡出；「AI×密码学」从周三起接棒成为主线。
      </text>
      <text x="24" y="388" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        OpenAI 在 12/5 达到峰值：P=BQP 辟谣、四维庞加莱手稿、研究员辞职、Anthropic 回应其「按损失设上限」提议集中见报。
      </text>
    </svg>
  );
}

function renderMarketBars(theme: Theme) {
  const c = theme.dataviz.categorical;
  const left = 120;
  const top = 60;
  const rowH = 27;
  const scale = 46;
  return (
    <svg width="100%" viewBox="0 0 760 380" role="img" aria-label="12 月 4 日 AI 相关资产跌幅">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        12 月 4 日（周五）AI 情绪急转：指数与个股跌幅
      </text>
      <text x="24" y="48" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        美股为收盘数据，日经与 KOSPI 为当日收盘；「近 / 约 / 超」按原报道口径保留，柱长取报道数值
      </text>
      {MARKET.map((m, i) => {
        const y = top + i * rowH;
        const w = Math.abs(m.v) * scale;
        const isIndex = i < 5;
        return (
          <g key={m.label}>
            <text x={left - 10} y={y + 17} textAnchor="end" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
              {m.label}
            </text>
            <rect x={left} y={y + 4} width={w} height={rowH - 8} rx={4} fill={isIndex ? c[1] : c[3]} fillOpacity={0.85} />
            <text x={left + w + 8} y={y + 17} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
              {m.note}
            </text>
          </g>
        );
      })}
      <text x="24" y="350" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        触发因素：WSJ 称 OpenAI 四季度营收落后内部目标、英伟达 10-Q 延迟，叠加 11 月非农意外减少 6000 人。
      </text>
      <text x="24" y="368" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        来源：Yahoo Finance（美股收盘）· BBC（日韩、Nebius、AMD、英特尔）· CNBC（英伟达、非农）
      </text>
    </svg>
  );
}

function renderCryptoChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const w = 112;
  const gap = 12;
  const x0 = 24;
  return (
    <svg width="100%" viewBox="0 0 760 190" role="img" aria-label="AI 与密码学一周事件链">
      <text x="24" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={17} fontWeight={theme.weight.medium}>
        一条链看懂「AI × 密码学」一周：从论文到国家安全指引再到市场
      </text>
      {CRYPTO_CHAIN.map((s, i) => {
        const x = x0 + i * (w + gap);
        const col = i === 3 ? c[3] : i >= 4 ? c[2] : c[0];
        return (
          <g key={s.title}>
            <rect x={x} y={48} width={w} height={96} rx={10} fill={col} fillOpacity={0.14} stroke={col} strokeWidth={1.5} />
            <text x={x + w / 2} y={70} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
              {s.date}
            </text>
            <text x={x + w / 2} y={96} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
              {s.title}
            </text>
            <text x={x + w / 2} y={120} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={11}>
              {s.sub}
            </text>
            {i < CRYPTO_CHAIN.length - 1 ? (
              <polygon points={`${x + w + 2},92 ${x + w + gap - 2},96 ${x + w + 2},100`} fill={theme.text.tertiary} />
            ) : null}
          </g>
        );
      })}
      <text x="24" y="172" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        注意：OpenAI 与 Anthropic 的联合声明明确说，本周涉及的弱点与 Anthropic 11/30 的格密码论文无关，也不影响 NIST 后量子标准。
      </text>
    </svg>
  );
}

type Box = { id: Exclude<InfraView, "map">; x: number; y: number; w: number; h: number; title: string; sub: string };

const INFRA_BOXES: Box[] = [
  { id: "d01", x: 210, y: 92, w: 340, h: 56, title: "12/1 Rollout ⇄ Trainer 权重同步", sub: "生成长尾 + 权重回传，两个「等」" },
  { id: "d02", x: 40, y: 206, w: 290, h: 56, title: "12/2 CUDA Graph", sub: "decode 发射开销 → 录图回放" },
  { id: "d04", x: 400, y: 196, w: 320, h: 50, title: "12/4 张量并行 + 序列并行", sub: "层内切分，每层 AllReduce" },
  { id: "d06", x: 400, y: 256, w: 320, h: 50, title: "12/6 激活重计算", sub: "少存激活，反向时重算" },
  { id: "d05", x: 40, y: 352, w: 290, h: 56, title: "12/5 Roofline 与算子融合", sub: "算力天花板 vs 带宽斜线" },
  { id: "d30", x: 40, y: 466, w: 290, h: 56, title: "11/30 Ring AllReduce + 梯度分桶", sub: "集合通信底座，通信藏进反向" },
  { id: "d03", x: 400, y: 466, w: 320, h: 56, title: "12/3 异步 Checkpoint + 弹性恢复", sub: "快照到 CPU，后台写盘，故障重启" },
];

const INFRA_LINKS: { a: Box["id"]; b: Box["id"]; label: string; pts: number[][]; lx: number; ly: number; end?: boolean }[] = [
  { a: "d01", b: "d02", label: "rollout 跑在推理引擎", pts: [[260, 148], [185, 206]], lx: 40, ly: 156 },
  { a: "d01", b: "d04", label: "Trainer 用 TP / FSDP 布局", pts: [[500, 148], [560, 196]], lx: 566, ly: 160 },
  { a: "d04", b: "d06", label: "同一论文：SP + 选择性重算", pts: [[700, 246], [700, 256]], lx: 720, ly: 318, end: true },
  { a: "d02", b: "d05", label: "小 batch：瓶颈在发射与带宽", pts: [[185, 262], [185, 352]], lx: 192, ly: 318 },
  { a: "d06", b: "d05", label: "算力换显存：看是否带宽界", pts: [[400, 296], [382, 296], [382, 380], [330, 380]], lx: 392, ly: 372 },
  { a: "d04", b: "d30", label: "同一套 NCCL 集合通信", pts: [[400, 221], [366, 221], [366, 494], [330, 494]], lx: 374, ly: 434 },
  { a: "d01", b: "d30", label: "新权重经 NCCL 广播", pts: [[210, 120], [22, 120], [22, 494], [40, 494]], lx: 28, ly: 434 },
  { a: "d04", b: "d03", label: "按分片布局存取", pts: [[720, 221], [738, 221], [738, 494], [720, 494]], lx: 730, ly: 434, end: true },
];

function renderInfraMap(theme: Theme, view: InfraView) {
  const c = theme.dataviz.categorical;
  const bands = [
    { y: 70, h: 92, label: "后训练 / RL 基础设施", col: c[4] },
    { y: 176, h: 146, label: "推理调度与显存管理（左）｜ 分布式训练并行（右）", col: c[0] },
    { y: 334, h: 90, label: "GPU kernel 与存储层级（HBM ↔ SRAM ↔ 寄存器）", col: c[1] },
    { y: 440, h: 96, label: "集群网络与容错（NVLink / IB · 存档 · 重启）", col: c[2] },
  ];
  const on = (id: Box["id"]) => view === "map" || view === id;
  return (
    <svg width="100%" viewBox="0 0 760 560" role="img" aria-label="本周七期 AI每日一学在 AI Infra 栈中的位置与关联">
      <text x="24" y="30" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={19} fontWeight={theme.weight.medium}>
        AI Infra 链路全景：本周七期落在栈的哪一层
      </text>
      <text x="24" y="52" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        从上到下：编排层 → 推理 / 训练系统层 → 算子层 → 网络与容错层；虚线为跨层关联
      </text>
      {bands.map((b) => (
        <g key={b.label}>
          <rect x={12} y={b.y} width={736} height={b.h} rx={12} fill={b.col} fillOpacity={0.06} stroke={b.col} strokeOpacity={0.35} />
          <text x={730} y={b.y + 16} textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={11}>
            {b.label}
          </text>
        </g>
      ))}
      {INFRA_LINKS.map((l) => {
        const hot = view !== "map" && (view === l.a || view === l.b);
        const dim = view !== "map" && !hot;
        const last = l.pts[l.pts.length - 1];
        return (
          <g key={l.a + l.b} opacity={dim ? 0.15 : 1}>
            <polyline points={l.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={hot ? c[3] : theme.text.tertiary} strokeWidth={hot ? 2 : 1.2} strokeDasharray="5 4" />
            <circle cx={last[0]} cy={last[1]} r={3} fill={hot ? c[3] : theme.text.tertiary} />
            <text x={l.lx} y={l.ly} textAnchor={l.end ? "end" : "start"} fill={hot ? theme.text.primary : theme.text.secondary} fontFamily={theme.font.family} fontSize={10.5}>
              {l.label}
            </text>
          </g>
        );
      })}
      {INFRA_BOXES.map((b) => {
        const active = on(b.id);
        const sel = view === b.id;
        return (
          <g key={b.id} opacity={active ? 1 : 0.35}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} fill={theme.fill.secondary} stroke={sel ? c[3] : theme.text.tertiary} strokeWidth={sel ? 2.5 : 1} />
            <text x={b.x + 14} y={b.y + 22} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13.5} fontWeight={theme.weight.medium}>
              {b.title}
            </text>
            <text x={b.x + 14} y={b.y + 41} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={11.5}>
              {b.sub}
            </text>
          </g>
        );
      })}
      <text x="24" y="552" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={11}>
        12/7 期 FP8 混合精度训练属于下周，接在「GPU kernel 与数值格式」这一层，与 Roofline、张量并行都相关。
      </text>
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [lane, setLane] = useState<Lane>("all");
  const [chart, setChart] = useState<ChartView>("topics");
  const [infraView, setInfraView] = useState<InfraView>("map");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每周资讯 · 2026年11月30日–12月6日"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 2026 年 11 月 30 日周一至 12 月 6 日周日，AI、科技、政治、人文与游戏五个领域的一周要闻，回顾本周七期「AI每日一学」，用 AI Infra 链路全景图串联，附专业名词讲解表。"
    >
      <Callout lead="本周主线" tone="info">
        AI 实验室的发现一周内变成国家安全议题：NSA 要求加速迁移后量子密码，Chrome 定下弃用 P-256 CA 的日期，比特币跌破 4.1 万美元。英伟达经历闭门问询、参院作证和 10-Q 延迟；OpenAI 营收不及目标，12/4 拖累 AI 股集体下跌。政治上，以色列组阁走到最后一步，俄军连日白天空袭基辅。条目均已交叉核实，时间为北京时间（UTC+8），海外事件按当地日期标注。
      </Callout>

      <Metrics
        metrics={[
          { value: "2027-03-15", label: "Chrome 拦截 P-256 CA", detail: "这类 CA 约占 Chrome 信任的未过期 TLS 证书 25%" },
          { value: "< 4.1 万美元", label: "比特币 12/5 低点", detail: "2024 年 1 月以来最低；12/3 曾跌至 50,910 美元" },
          { value: "138 次", label: "黄仁勋「不记得」", detail: "另有 122 次「不知道」，来自 253 页闭门问询记录" },
          { value: "−2.36%", label: "纳指 12/4 收盘", detail: "OpenAI 营收报道 + 英伟达 10-Q 延迟" },
          { value: "40%+", label: "GTA VI 时长占比", detail: "Circana：发售周美国 PS5 与全球 Xbox Series 总游戏时长" },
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
              ["人工智能", "密码学冲击压过新模型发布；资本开始用收入衡量实验室；开源提速与开源设限同时出现", "NSA 指引与 OA×ANT 联合声明；OpenAI 营收不及目标；DeepSeek 前沿模型默认不开源"],
              ["科技", "英伟达治理与合规危机集中爆发；AI 密码风险落到证书规则和资产价格上", "10-Q 延迟与内控重大缺陷；Chrome 弃用 P-256 CA；纳指 −2.36%；天问二号采样"],
              ["政治", "中东组阁与战火交织，俄乌空袭升级，欧洲右转和安全自主两条线并行", "艾森科特宣布组阁；基辅连日白天遭袭；F-16 被误击；金正恩访华；西班牙组阁谈判"],
              ["人文", "大师谢幕潮；出版、流媒体集体给 AI 内容划线；非遗成为文化叙事与地缘争夺", "巴菲特去世；中餐入非遗；《新亚特兰蒂斯》拒发 AI 文字；福建隧道火灾 26 死"],
              ["游戏", "平台方重写规则，《GTA VI》影响外溢到版权与政治，AI 使用透明度成新门槛", "Valve 取消新品节；Xbox 降门槛、光环交动视；GTA 占 40%+ 时长；星布谷地公测"],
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
          <Segmented
            value={chart}
            onChange={setChart}
            options={[
              { value: "topics", label: "主题热度对比" },
              { value: "market", label: "12/4 市场跌幅" },
            ]}
          />
          {chart === "topics" ? renderTopicHeat(theme) : renderMarketBars(theme)}
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="本周趋势：AI 的发现第一次直接改写安全政策；资本市场开始看收入；开源与「不开源」同时提速">
          {renderCryptoChain(theme)}
          <Rows
            rows={[
              {
                lead: "01",
                title: "AI 发现密码学弱点：一周内从实验室走到 NSA 指引",
                detail: "发生了什么：12/2 NSA 称前沿 AI 公司披露的新发现对部分在用加密体系构成「重大威胁」，要求国家安全系统立即加速迁移后量子密码；12/3 OpenAI、Anthropic、苹果、谷歌、甲骨文、Cloudflare 联合呼吁尽快迁移；12/5 OpenAI 与 Anthropic 联合声明：测试未发布模型时各自发现部分互联网密码的数学弱点，已报告美国政府，不构成对公众的直接威胁；12/6 路透独家称 NSA 考虑为 AI 密码学研究设安全许可并要求「先看」。为什么重要：AI 能力第一次以国家安全的方式倒逼全球密码基础设施提速升级，研究自由与管控的边界被摆上台面。",
                meta: "NSA · 路透 · OpenAI · 半岛电视台 · 12/2–12/6",
              },
              {
                lead: "02",
                title: "AI 冲击数学难题：Anthropic 给出不变子空间反例，OpenAI 称否证光滑四维庞加莱猜想",
                detail: "发生了什么：12/2 Anthropic 公布由 Claude 内部研究模型发现的 ℓ² 上不变子空间问题反例，附 Lean 4 形式化证明；12/4 OpenAI 在 openai/math 仓库发布六篇手稿，构造「怪」四维球面并附 Lean 证明；12/5 OpenAI 否认「已证明 P=BQP」的传闻。为什么重要：两大实验室同周宣布解决百年级难题，但都还是预印本，拓扑学界正在核查。形式化证明能查推理，查不了命题是否表述正确，同行验证仍是关键。",
                meta: "GitHub anthropics/formal-math · openai/math · MLQ.ai · Yahoo Finance · 12/2–12/5",
              },
              {
                lead: "03",
                title: "资本面分化：OpenAI 融资与营收承压，Anthropic 股价新高并将入纳指 100",
                detail: "发生了什么：FT 称 OpenAI 200 亿美元融资迟迟未完成（12/1）；WSJ 称其 11 月底年化收入约 500 亿美元，与两个月前基本持平，比内部目标低近 20%（12/4）。Anthropic 12/3 涨 9.3% 至 122.18 美元创新高，12/21 将纳入纳斯达克 100。为什么重要：头部实验室开始按上市公司标准接受审视，收入增速成了 AI 估值的核心变量，并在 12/4 拖累整个 AI 板块。",
                meta: "FT（经路透 / CNA）· CNBC · 路透 · Bloomberg · 12/1–12/4",
              },
              {
                lead: "04",
                title: "开放权重密集发布，DeepSeek 却给前沿模型开源设门槛",
                detail: "发生了什么：阶跃星辰 Step 5 Preview（6000 亿参数 MoE，11/30）、亚马逊 Ergo 与英伟达 Nemotron 4（12/1）、阿里 Qwen4-35B-A3B（12/4，Apache-2.0）相继发布；12/3 DeepSeek 风险管理政策规定，达到全球前沿水平的模型除非证明有足够安全裕度，否则默认不公开权重。为什么重要：开源讨论从能不能做转向该不该放。美国厂商以「美国造」开放权重填补需求，中国最重要的开源厂商则首次为自己设限。",
                meta: "阶跃星辰 · CNBC · Hugging Face · IT之家 · 路透 · 11/30–12/4",
              },
              {
                lead: "05",
                title: "推理基础设施重组：前沿模型进客户机房，prefill 与 decode 拆到不同硬件",
                detail: "发生了什么：re:Invent 上 AWS AI Factories 把 Claude 和 OpenAI 模型部署进客户自有数据中心（12/2），OpenAI 与 AWS 扩大合作（12/1）；英伟达与 Cerebras 合作做分离式推理，GPU 处理提示、Cerebras 生成 token，Cerebras 股价盘中涨约 26%；DeepSeek 开源昇腾版 DeepInfer 生产级推理代码。为什么重要：数据主权和 PD 分离正在重塑推理部署，与本周「AI每日一学」的 CUDA Graph、RL 权重同步直接相关。",
                meta: "AWS · OpenAI · 路透（CNA）· IT之家 · 12/1–12/2",
              },
            ]}
          />
          <LinkCards
            links={[
              { title: "NSA Advises Immediate Transition to Post-Quantum Cryptography", site: "NSA", href: "https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/" },
              { title: "NSA and Big Tech sound alarm over AI threat to encryption", site: "Reuters", href: "https://www.reuters.com/5f374b32b07b/business/retail-consumer/us-tech-companies-tell-organizations-migrate-advanced-encryption-as-soon-2026-12-03/" },
              { title: "Joint statement from OpenAI and Anthropic on recent advances in cryptography", site: "OpenAI", href: "https://openai.com/index/joint-statement-recent-advances-cryptography" },
              { title: "OpenAI, Anthropic say speeding up efforts to upgrade encryption systems", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/6/openai-anthropic-say-speeding-up-efforts-to-upgrade-encryption-systems" },
              { title: "EXCLUSIVE: US NSA weighing restrictions on AI-powered cryptography work", site: "Reuters", href: "https://www.reuters.com/world/us-nsa-weighing-restrictions-ai-powered-cryptography-work-2026-12-06/" },
              { title: "Anthropic finds a way to crack lattice-based encryption in theory", site: "NPR", href: "https://www.npr.org/2026/11/30/nx-s1-6058206/anthropic-ai-lattice-advanced-encryption" },
              { title: "A bounded operator on ℓ² with no non-trivial closed invariant subspace", site: "GitHub · anthropics/formal-math", href: "https://github.com/anthropics/formal-math/tree/main/isp-hilbert-spaces" },
              { title: "openai/math History（Exotic four-spheres, December 4）", site: "GitHub · openai/math", href: "https://github.com/openai/math/blob/main/history.md" },
              { title: "Topologists start checking OpenAI's claimed 4D Poincaré disproof", site: "MLQ.ai", href: "https://mlq.ai/news/openai-posts-a-claimed-disproof-of-the-smooth-4d-poincare-conjecture/" },
              { title: "Bitcoin keeps crashing after OpenAI denies Martin Shkreli's quantum rumor", site: "Yahoo Finance", href: "https://finance.yahoo.com/technology/article/bitcoin-crashes-below-42000-as-quantum-stocks-big-week-runs-into-an-openai-rumor-014623435.html" },
              { title: "OpenAI struggles to close $20 billion fundraise, FT reports", site: "CNA / Reuters", href: "https://www.channelnewsasia.com/business/openai-struggles-close-20-billion-fundraise-investor-doubts-grow-ft-reports-6595251" },
              { title: "OpenAI trails Q4 revenue target, WSJ reports", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/openai-revenue-target-wsj.html" },
              { title: "Anthropic hits record high as post-IPO slump fades", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/anthropic-hits-record-high-as-postipo-slump-fades-5065099" },
              { title: "Anthropic to Join Nasdaq 100, Paving Way for Passive Fund Buying", site: "Bloomberg Law", href: "https://news.bloomberglaw.com/artificial-intelligence/anthropic-to-join-nasdaq-100-at-annual-index-review" },
              { title: "Step 5 Preview: Advancing the Pareto Frontier", site: "StepFun", href: "https://www.stepfun.com/step-5-preview/" },
              { title: "Amazon releases open-weight AI model as potential China crackdown looms", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/aws-ergo-open-weight-ai-model.html" },
              { title: "Nvidia announces Nemotron 4 open models", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/nvidia-nemotron-4-open-models.html" },
              { title: "Welcome Qwen 4: Cutting-edge intelligence on-device", site: "Hugging Face", href: "https://huggingface.co/blog/qwen4" },
              { title: "DeepSeek 发布开源 AI 风险管控文件：设三道「防线」", site: "IT之家", href: "https://www.ithome.com/1/036/622.htm" },
              { title: "AWS AI Factories now bring Anthropic and OpenAI models to customers' own data centers", site: "AWS", href: "https://aws.amazon.com/about-aws/whats-new/2026/12/ai-factories-frontiermodels-on-premises/" },
              { title: "OpenAI and AWS expand partnership at re:Invent", site: "OpenAI", href: "https://openai.com/index/openai-aws-reinvent-2026/" },
              { title: "Cerebras shares surge on Nvidia tie-up to speed up AI agents", site: "CNA / Reuters", href: "https://www.channelnewsasia.com/business/cerebras-shares-jump-nvidia-tie-up-speed-up-ai-agents-6596321" },
              { title: "DeepSeek 开源生产级昇腾推理代码", site: "IT之家", href: "https://www.ithome.com/1/035/314.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="本周趋势：英伟达治理与合规危机集中爆发；AI 密码风险落到证书规则与资产价格上；AI 资产被重新定价">
          <Rows
            rows={[
              {
                lead: "01",
                title: "英伟达最难的一周：闭门问询、参院作证、10-Q 延迟",
                detail: "发生了什么：12/1 黄仁勋在众议院两委员会闭门问询逾 8 小时；12/3 首次在参院银行委员会公开作证，承认部分受限芯片经供应链「泄漏」流入中国，但仍称不认为 Megaspeed 转运；12/4 公司宣布无法按期提交 10-Q（2006 年 9 月以来首次），披露财务报告内控「重大缺陷」，董事会调查扩大到出口管制；12/5 闭门记录公布，他说了 138 次「不记得」、122 次「不知道」。为什么重要：AI 芯片龙头的治理、合规和对华出口管制问题集中暴露，12/10 他还将出席众议院情报委员会闭门听证。",
                meta: "AP · CNBC · DW · SEC · BBC · 12/1–12/5",
              },
              {
                lead: "02",
                title: "密码冲击外溢：Chrome 限期弃用 P-256 CA，比特币跌破 4.1 万美元",
                detail: "发生了什么：Chrome Root Program 12/3 宣布，2027 年 3 月 15 日起拦截任何链上 CA 使用 ECDSA P-256 密钥的证书，这些 CA 约占 Chrome 信任的未过期 TLS 证书 25%；比特币 12/3 一度跌至 50,910 美元，12/5 跌破 4.1 万美元，为 2024 年 1 月以来最低。为什么重要：AI 带来的密码风险第一次具体落到浏览器信任规则和资产价格上，CA 与网站只有约 100 天迁移窗口。",
                meta: "CCADB / Chrome Root Program · Ars Technica · CNBC · 12/3–12/5",
              },
              {
                lead: "03",
                title: "AI 股债双杀：12/4 纳指跌 2.36%，新云股跌超一成",
                detail: "发生了什么：OpenAI 营收报道和英伟达 10-Q 延迟，叠加 11 月非农意外减少 6000 人，标普跌 1.47%、纳指跌 2.36%；CoreWeave 跌超 12%、Nebius 约 11.5%，日经跌 2.7%、KOSPI 跌 5%。路透分析称，数据中心项目债利差三个月扩大约 118 个基点，云巨头只扩大 18 个。为什么重要：市场开始区分有利润支撑的 AI 基建和靠未来收入支撑的 AI 基建，高杠杆新云最先承压。",
                meta: "Yahoo Finance · BBC · CNBC · 路透 · 12/2–12/4",
              },
              {
                lead: "04",
                title: "制造与管制地缘：台积电亚利桑那五厂动工，海力士弃建纽约厂，中国管制腿式机器人出口",
                detail: "发生了什么：12/4 台积电亚利桑那第五座工厂动工，特朗普称在美总投资 3650 亿美元，台积电随后澄清仍为 2650 亿；同日 SK 海力士旗下 Solidigm 放弃在纽约州建 450 亿美元 NAND 工厂；11/30 中国宣布 12/29 起对部分腿式机器人及关节、软件实施出口许可管理；欧盟成员国支持荷兰，反对美国 MATCH Act 管制 ASML 对华销售。为什么重要：回流美国的投资数字与实际有落差，机器人成为继稀土、无人机后的新管制品类。",
                meta: "Focus Taiwan · CNBC · 新华社 · POLITICO Europe · 11/30–12/5",
              },
              {
                lead: "05",
                title: "中国航天双线：神舟二十三号返回，天问二号完成首次小行星采样",
                detail: "发生了什么：11/30 5:21 神舟二十三号返回舱在东风着陆场着陆，张志远、黎家盈在轨 189 天，首位外籍航天员、巴基斯坦的穆罕默德·齐尚·阿里驻留 5 天；12/5 11:59 天问二号在小行星 2016HO3 上完成首次采样。为什么重要：这是中国空间站首次中外航天员联合飞行，深空探测也进入小行星采样阶段。",
                meta: "中国载人航天 · 新华社 · 11/30、12/5",
              },
            ]}
          />
          <LinkCards
            links={[
              { title: "Nvidia's Jensen Huang tells House panels he did not believe woman with whom he had affair was a spy", site: "AP", href: "https://apnews.com/article/nvidia-jensen-huang-alice-huang-trump-congress-2bce623a6511e031b82aa4da7e511f7e" },
              { title: "Jensen Huang testimony recap", site: "CNBC", href: "https://www.cnbc.com/2026/12/03/nvidia-ceo-jensen-huang-testimony-live-updates.html" },
              { title: "Nvidia's CEO Jensen Huang tells Senate some restricted chips reach China in supply chain 'leakages'", site: "DW", href: "https://www.dw.com/en/nvidias-jensen-huang-tells-senate-of-leakages-in-chip-supply-chain/a-80131631" },
              { title: "Nvidia delays 10-Q report, investigates ex-sales chief for relationship with customer", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/nvidia-says-quarterly-earnings-filing-will-be-delayed.html" },
              { title: "NVIDIA Form NT 10-Q", site: "SEC EDGAR", href: "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm" },
              { title: "Huang said 'I do not recall' and 'I don't know' more than 250 times", site: "BBC", href: "https://www.bbc.com/news/articles/c3zxv7r15wpno" },
              { title: "Chrome will soon block certificate chains that include P-256 CA keys", site: "CCADB 公共邮件组", href: "https://groups.google.com/a/ccadb.org/g/public/c/E4M_IG6VT_o" },
              { title: "Chrome will stop trusting popular HTTPS certificates in March", site: "Ars Technica", href: "https://arstechnica.com/security/2026/12/chrome-will-stop-trusting-popular-https-certificates-in-march/" },
              { title: "Bitcoin drops 12% as quantum security worries grow", site: "CNBC", href: "https://www.cnbc.com/2026/12/03/bitcoin-btc-crypto-quantum-security-risks.html" },
              { title: "Bitcoin trades below $41,000, cut in half in one month from AI encryption fears", site: "CNBC", href: "https://www.cnbc.com/2026/12/05/bitcoin-ai-encryption-quantum-risk.html" },
              { title: "Wall Street records sharp drop as Nvidia sparks fresh AI worries", site: "Yahoo Finance", href: "https://finance.yahoo.com/technology/ai/articles/wall-st-futures-retreat-openai-103740450.html" },
              { title: "Nvidia shares tumble and US markets slide on ongoing AI concerns", site: "BBC", href: "https://www.bbc.com/news/articles/cqgm340l8x41o" },
              { title: "Jobs report November 2026: Payrolls drop 6,000", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/jobs-report-november-2026-.html" },
              { title: "Analysis: AI debt selloff exposes growing divide in financing its growth", site: "Reuters（Investing.com 转载）", href: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
              { title: "TSMC clarifies U.S. investment remains at US$265 billion", site: "Focus Taiwan", href: "https://focustaiwan.tw/business/202612050002" },
              { title: "SK Hynix drops $45 billion factory plan in upstate New York", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/sk-hynix-drops-45-billion-factory-plan-in-upstate-new-york.html" },
              { title: "China to impose export controls on certain legged robot-related items", site: "Xinhua", href: "https://english.news.cn/20261130/9deceabc0eff45c7b768fa5a417642dd/c.html" },
              { title: "EU rallies behind Dutch in opposing US chip export bill", site: "POLITICO Europe", href: "https://www.politico.eu/article/eu-countries-rally-behind-dutch-in-opposing-us-chip-export-bill/" },
              { title: "Huawei Cloud starts renting its flagship GPU clusters to the world", site: "The Register", href: "https://www.theregister.com/off-prem/2026/12/02/huawei-cloud-starts-renting-its-flagship-gpu-clusters-to-the-world/5313893" },
              { title: "神舟二十三号载人飞船返回舱成功着陆", site: "中国载人航天", href: "https://www.cmse.gov.cn/xwzx/202611/t20261130_57959.html" },
              { title: "China's Tianwen-2 probe conducts first asteroid sampling", site: "Xinhua", href: "https://english.news.cn/20261205/75c8a0333aaa432285c2a2266ddd135a/c.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="本周趋势：以色列政权更替进入最后一步；俄乌空袭升级与和谈信任危机并行；霍尔木兹风险持续；欧洲右转与安全自主同步推进">
          <Rows
            rows={[
              {
                lead: "01",
                title: "以色列：艾森科特赶在期限前宣布组成「紧急政府」，内塔尼亚胡下台在即",
                detail: "发生了什么：12/1 艾森科特与贝内特、拉皮德达成联合执政协议；12/3 贝内特拒绝依赖阿拉伯政党的少数派政府后，其党内六名议员倒向艾森科特；以色列时间 12/6 深夜（北京时间 12/7 凌晨），他在授权期满前宣布组成政府，目前确认 46 席支持，须在一周内提交议会信任投票。内塔尼亚胡回应「我们不辞职，我们战斗」。为什么重要：若信任投票通过，内塔尼亚胡时代将结束，加沙停火与地区政策都可能调整。",
                meta: "半岛电视台 · 路透 · 以色列时报 · 12/1–12/6",
              },
              {
                lead: "02",
                title: "俄乌：俄军连日白天大规模空袭，德国使馆受损，北约警告战争「外溢」",
                detail: "发生了什么：12/1 起俄军罕见在白天袭击基辅，12/2 乌克兰多地至少 25 人遇难，德国驻基辅使馆受损，德方 12/3 召见俄大使；到 12/5 已连续第五天打击基辅。北约外长会上鲁比奥警告战争可能扩散到其他国家；乌方议员要求撤换美方特使库什纳和威特科夫。为什么重要：空袭模式升级与美主导和谈的信任危机同时出现，丹麦 12/3 与法国签署前沿核威慑合作声明，欧洲安全自主再进一步。",
                meta: "BBC · 路透 · 半岛电视台 · Kyiv Independent · Kyiv Post · 爱丽舍宫 · 12/1–12/5",
              },
              {
                lead: "03",
                title: "霍尔木兹海峡：油轮触雷起火，美军 F-16 被本国飞机误击坠海",
                detail: "发生了什么：12/1 伊朗革命卫队称第三艘油轮触雷起火；12/4 一架美军 F-16 坠入海峡，飞行员获救；12/5 伊方称 5 艘「违规」油轮起火；12/6 美军中央司令部称 F-16 是被另一架美机「错误瞄准」，五角大楼不再使用「友军误击」一词。为什么重要：全球约五分之一石油经此海峡，美伊谈判停滞叠加误击事故，航运与油价风险持续上升。",
                meta: "路透（海峡时报）· 半岛电视台 · Stars and Stripes · CNN · 12/1–12/6",
              },
              {
                lead: "04",
                title: "金正恩首次对华国事访问（12/1–3）",
                detail: "发生了什么：12/1 习近平在北京为金正恩举行欢迎仪式并会谈，金正恩此后考察天津；双方承诺扩大高层交往与经贸合作，未见公布具体协议或涉核内容。为什么重要：韩联社称这是 1982 年以来朝鲜领导人首次对华国事访问。中朝关系升温会影响朝鲜半岛格局和美中互动。",
                meta: "新华社（中新网）· 美联社 · 韩联社 · 12/1–12/3",
              },
              {
                lead: "05",
                title: "欧洲右转：桑切斯辞去工社党总书记，人民党与 Vox 开启组阁谈判",
                detail: "发生了什么：11/29 西班牙大选，人民党 132 席、Vox 52 席、UPN 2 席，合计 186 席过半；11/30 桑切斯宣布辞去工社党总书记并放弃议席；12/3 人民党与 Vox 开启谈判，目标 1 月中旬成立政府。为什么重要：极右翼有望首次进入西班牙中央政府，欧盟第四大经济体的政策走向会随之改变。",
                meta: "EL PAÍS · RTVE · 路透（ThePrint）· 11/29–12/3",
              },
            ]}
          />
          <LinkCards
            links={[
              { title: "Israel's Eisenkot reaches coalition deal with Naftali Bennett, Yair Lapid", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/1/israels-eisenkot-reaches-coalition-deal-with-naftali-bennett-yair-lapid" },
              { title: "Eisenkot says Israel emergency government clinched, ousting Netanyahu", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/6/eisenkot-secures-agreement-to-form-government-in-israel" },
              { title: "With hours to spare, Eisenkot announces he has formed a government", site: "The Times of Israel", href: "https://www.timesofisrael.com/with-hours-to-spare-eisenkot-announces-he-has-formed-a-government-paving-the-way-to-oust-netanyahu/" },
              { title: "German embassy in Kyiv damaged as 25 killed in Russian attacks across Ukraine", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cx7v2m90p87qo" },
              { title: "Germany protests to Russian envoy over attack near Kyiv embassy", site: "Reuters", href: "https://www.reuters.com/5f374b32b07b/world/germany-summon-russian-ambassador-after-drone-incident-kyiv-2026-12-03/" },
              { title: "Rubio warns of growing Russia-Ukraine war spillover threats", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/2/rubio-warns-of-growing-russia-ukraine-war-spillover-threats" },
              { title: "Russian attacks kill 8, injure 59 across Ukraine over the past day", site: "Kyiv Independent", href: "https://kyivindependent.com/russian-attacks-kill-8-injure-59-across-ukraine-over-the-past-day-as-ballistic-missiles-target-several-oblasts/" },
              { title: "Kushner Faces Backlash in Ukraine, Europe Over 'Grandmaster' Putin Praise", site: "Kyiv Post", href: "https://www.kyivpost.com/post/91477" },
              { title: "Déclaration conjointe franco-danoise en matière de dissuasion avancée", site: "Élysée", href: "https://www.elysee.fr/emmanuel-macron/2026/12/03/declaration-conjointe-sur-le-renforcement-de-la-cooperation-franco-danoise-en-matiere-de-dissuasion-avancee" },
              { title: "Iran says three tankers hit naval mines near the Strait of Hormuz", site: "The Straits Times / Reuters", href: "https://www.straitstimes.com/world/middle-east/iran-says-three-tankers-hit-naval-mines-near-the-strait-of-hormuz" },
              { title: "Five oil tankers catch fire in Strait of Hormuz, Iran says", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/5/five-oil-tankers-catch-fire-in-strait-of-hormuz-irgc-navy-says" },
              { title: "US aircraft incorrectly targeted F-16 near Strait of Hormuz, CENTCOM says", site: "Stars and Stripes", href: "https://www.stripes.com/theaters/middle_east/2026-12-06/f16-pilot-ejection-incorrect-targeting-23682370.html" },
              { title: "US military says friendly fire likely downed fighter jet near Strait of Hormuz", site: "CNN", href: "https://www.cnn.com/2026/12/06/politics/fighter-jet-strait-of-hormuz-downed-friendly-fire" },
              { title: "习近平同朝鲜劳动党总书记、国务委员长金正恩举行会谈", site: "中国新闻网", href: "https://www.chinanews.com.cn/gn/2026/12-01/10740723.shtml" },
              { title: "Kim Jong Un gets a look at China's urban development as he wraps up a rare state visit", site: "AP", href: "https://apnews.com/article/china-north-korea-kim-xi-state-visit-a2bbabdf72223ad88f66108a53c8280b" },
              { title: "Spain's Pedro Sánchez resigns as PSOE leader after election defeat", site: "EL PAÍS English", href: "https://english.elpais.com/spain/2026-11-30/spains-pedro-sanchez-resigns-as-psoe-leader-after-election-defeat.html" },
              { title: "Resultados Elecciones Generales 2026 al Congreso", site: "RTVE", href: "https://resultados-elecciones.rtve.es/generales/2026/congreso" },
              { title: "Spain's PP and election-boosted far right open talks", site: "ThePrint（路透）", href: "https://theprint.in/world/spains-pp-and-election-boosted-far-right-open-talks-eye-government-by-mid-january/3117055/" },
              { title: "也值得关注：博尔顿因留存国防机密被判监禁 6 个月", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/john-bolton-sentencing-trump-defense-information.html" },
              { title: "也值得关注：美国务院等联合警告在华经营风险上升", site: "U.S. Department of State", href: "https://www.state.gov/releases/office-of-the-spokesman/2026/11/united-states-warns-of-heightened-risks-for-american-businesses-operating-in-china/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="本周趋势：几位大师相继离世；出版、流媒体集体给 AI 内容划线；非遗既是文化叙事，也成了地缘争夺的一部分">
          <Rows
            rows={[
              {
                lead: "01",
                title: "「股神」沃伦·巴菲特去世，享年 96 岁",
                detail: "发生了什么：伯克希尔·哈撒韦宣布巴菲特于美东时间 12/1 辞世。他执掌伯克希尔六十年，年复合回报近 20%，约为标普 500 的两倍；2006 年起承诺捐出 99% 财富，已捐出逾 600 亿美元。为什么重要：价值投资最有代表性的人物离世，伯克希尔进入完全没有巴菲特的时代。",
                meta: "CNBC · 12/1（北京时间 12/2 早）",
              },
              {
                lead: "02",
                title: "告别周：迈克尔·凯恩、Jose Chameleone、拉蒙特·扬",
                detail: "发生了什么：两届奥斯卡得主迈克尔·凯恩 12/1 去世，享年 93 岁，曾在诺兰「黑暗骑士」三部曲中饰演管家阿尔弗雷德；东非流行乐代表人物、乌干达歌手 Jose Chameleone 12/1 去世，年仅 47 岁；美国极简主义奠基人拉蒙特·扬 12/6 公布去世，享年 91 岁，1958 年的《弦乐三重奏》早于赖希、格拉斯。为什么重要：电影、非洲流行乐和先锋音乐的三位标志人物在同一周离世。",
                meta: "DW · BBC · The Guardian · 12/1–12/6",
              },
              {
                lead: "03",
                title: "「中餐」列入人类非遗代表作名录，zellige 入选引发阿摩之争",
                detail: "发生了什么：12/1 在厦门举行的保护非遗政府间委员会第 21 届常会通过「中餐」申报，中国入选项目增至 46 个，居世界第一；同届阿尔及利亚 zellige 马赛克艺术入选，重燃与摩洛哥的归属之争。为什么重要：非遗名录正在成为国家文化叙事的工具，也成了地缘竞争的延伸。",
                meta: "中新社 · 半岛电视台 · 12/1–12/3",
              },
              {
                lead: "04",
                title: "内容行业给 AI 划线：Slopaganda 成年度词，刊物拒发 AI 文字，YouTube 停发 AI 音乐分成",
                detail: "发生了什么：牛津 2026 年度词是「Slopaganda」，指用生成式 AI 批量制造的低质宣传（12/1）；《新亚特兰蒂斯》宣布不再发表任何由 AI 生成或修改的文字（12/4）；YouTube 宣布「完全由 AI 生成」的音乐不再参与订阅收入分成（12/5）。为什么重要：出版和流媒体平台开始用规则和分账区分人类作品与 AI 作品，「人写的」本身正在变成稀缺标签。",
                meta: "半岛电视台 · The New Atlantis · TechCrunch · 12/1–12/5",
              },
              {
                lead: "05",
                title: "沈海高速福鼎段隧道火灾致 26 人遇难，国务院安委会挂牌督办",
                detail: "发生了什么：12/5 零时许，一辆半挂车在吉坑隧道出口前约 600 米处轮胎起火，载有塑料制品的挂车堵住出口，浓烟中遇难者全部是紧随其后的一辆客车上的乘客；两车司机等 5 人已被控制。为什么重要：这是本周国内伤亡最重的事故，长隧道危化及易燃货物运输、客车应急疏散再次成为安全监管重点。",
                meta: "新华社 · 澎湃新闻 · 中新网 · 12/5",
              },
            ]}
          />
          <LinkCards
            links={[
              { title: "Warren Buffett, the billionaire sage of investing, dies at age 96", site: "CNBC", href: "https://www.cnbc.com/2026/12/01/warren-buffett-dies-at-age-96.html" },
              { title: "Oscar winner Michael Caine dies aged 93", site: "DW", href: "https://www.dw.com/en/oscar-winner-michael-caine-dies-aged-93/a-80110632" },
              { title: "Jose Chameleone: Ugandan music star dies aged 47", site: "BBC", href: "https://www.bbc.com/news/articles/c6rrgk2vvgdpo" },
              { title: "La Monte Young, US minimalist composer and conceptual artist, dies aged 91", site: "The Guardian", href: "https://www.theguardian.com/music/2026/dec/06/la-monte-young-us-minimalist-composer-conceptual-artist-dies" },
              { title: "「中餐」列入人类非遗代表作名录", site: "中国新闻网", href: "https://www.chinanews.com.cn/gn/2026/12-01/10740684.shtml" },
              { title: "UNESCO approval of Algeria's zellige mosaic art reignites Morocco row", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/3/unesco-approval-of-algerias-zellige-mosaic-art-reignites-morocco-row" },
              { title: "'Slopaganda' wins Oxford word of the year", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/1/slopaganda-wins-oxford-word-of-the-year-amid-rising-fears-of-ai-influence" },
              { title: "Why We Will Not Publish AI Writing", site: "The New Atlantis", href: "https://www.thenewatlantis.com/publications/why-we-will-not-publish-ai-writing" },
              { title: "YouTube says it's cutting off 'fully AI' tracks from subscription payouts", site: "TechCrunch", href: "https://techcrunch.com/2026/12/05/youtube-says-its-cutting-off-fully-ai-tracks-from-subscription-payouts/" },
              { title: "新华视点｜沈海高速福鼎段隧道着火事故追踪", site: "新华网", href: "https://www.news.cn/politics/20261205/04dfee6e3a0a4621afc30e2f3b73c16f/c.html" },
              { title: "沈海高速福鼎段吉坑隧道事故致26死10伤 5人被公安机关控制", site: "中新网", href: "https://www.chinanews.com.cn/sh/2026/12-05/10743530.shtml" },
              { title: "也值得关注：驶往西班牙的移民船在毛里塔尼亚近海倾覆，至少 224 人遇难", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cqkg7d1z4yv1o" },
              { title: "也值得关注：中办、国办印发《关于深入推进基础教育高质量发展的意见》", site: "中国政府网", href: "https://www.gov.cn/zhengce/202612/content_7087837.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="本周趋势：平台方重写规则；《GTA VI》的影响外溢到版权和政治争议；披露 AI 使用正在成为行业新门槛">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《GTA VI》余波：吃掉四成游戏时长，清理 7,857 个移植仓库，旗帜风波",
                detail: "发生了什么：Circana 称发售周《GTA VI》占美国 PS5 与全球 Xbox Series 游戏总时长逾 40%，其他游戏均未超过 7%（12/1）；Take-Two 用 11 份 DMCA 通知清理约 7,857 个非官方 PC 移植仓库（12/1）；游戏内出现青天白日旗，引发中国玩家抵制呼声，《环球时报》要求纠正（12/4–5）。为什么重要：超级大作挤压同期作品的效应第一次有了量化数据，PC 版缺席和地区争议则是它接下来的两大风险。",
                meta: "Eurogamer · GitHub DMCA · Global Times · 12/1–12/5",
              },
              {
                lead: "02",
                title: "Xbox 战略重组：降开发门槛、《光环》交给动视、《腐烂国度3》另找发行商",
                detail: "发生了什么：12/2 Xbox 取消前置概念审批，零售主机可当开发机，并终止跨平台重复成就；被微软剥离的 Undead Labs 找到新发行商，《腐烂国度3》2027 年 3 月 2 日抢先体验；12/3 动视宣布由 Methodical Games 主导开发下一部《光环》。为什么重要：微软正把 Xbox 从封闭平台改成更开放的发行渠道，旗舰 IP 和工作室归属同时重新洗牌。",
                meta: "Xbox Wire · Polygon · 动视 · 12/2–12/3",
              },
              {
                lead: "03",
                title: "Valve 取消 2 月 Steam 新品节，itch.io 自办游戏节并要求 AI 使用声明",
                detail: "发生了什么：Valve 以投稿激增、审核严重延误为由，取消 2027 年 2 月的 Steam 新品节；itch.io 随即宣布 2 月下旬自办未发售游戏节，要求附 AI 使用声明，并禁止低质和批量投稿。为什么重要：独立游戏最重要的曝光窗口之一被打乱，「投稿洪水」和 AI 内容透明度正在改变平台规则。",
                meta: "GamesIndustry.biz · The Verge · 12/1",
              },
              {
                lead: "04",
                title: "RTS 回归：《战锤 40K：战争黎明 4》口碑与在线人数创系列纪录",
                detail: "发生了什么：Metacritic 媒体均分 82，PC Gamer 称其是「《星际争霸 2》之后最好的 RTS」；指挥官版抢先游玩期间 Steam 在线峰值 42,992 人，远超 2025 年《决定版》的 18,262 人；标准版 12/3 发售。为什么重要：沉寂多年的即时战略游戏迎来一部重量级作品，说明这个品类仍有付费需求。",
                meta: "Metacritic · PC Gamer · Eurogamer · 12/1–12/3",
              },
              {
                lead: "05",
                title: "米哈游生活模拟新作《星布谷地》全球上线",
                detail: "发生了什么：12/4 PC、iOS、安卓数据互通上线，事前登录超 1000 万，2027 年还将推出 Switch 2 版。同周，《王国风云3》总监承认新 DLC 部分事件用了 AI 辅助写作，将在圣诞前重写。为什么重要：头部二次元厂商把产品线扩到「种田」生活模拟，而玩家对 AI 生成内容的敏感度在本周再次得到验证。",
                meta: "PR Times（HoYoverse 新闻稿）· Eurogamer · 12/4–12/5",
              },
            ]}
          />
          <LinkCards
            links={[
              { title: "GTA 6 accounted for over 40% of playtime on PS5 and Xbox Series X/S", site: "Eurogamer", href: "https://www.eurogamer.net/grand-theft-auto-6-40-percent-playtime-ps5-xbox-series-x-s" },
              { title: "DMCA notice: 2026-12-01-take-two", site: "GitHub", href: "https://github.com/github/dmca/blob/master/2026/12/2026-12-01-take-two.md" },
              { title: "GTA6 sparks controversy in China over erroneous flag", site: "Global Times", href: "https://www.globaltimes.cn/page/202612/1375599.shtml" },
              { title: "Making It Easier to Build and Ship Games on XBOX", site: "Xbox Wire", href: "https://news.xbox.com/en-us/2026/12/02/making-easier-build-and-ship-games-xbox/" },
              { title: "State of Decay 3 officially saved after being cut from Xbox", site: "Polygon", href: "https://www.polygon.com/state-of-decay-3-new-publisher-early-access-release-date-announced/" },
              { title: "Activision Welcomes Methodical Games to Lead Development of the Next Halo Game", site: "Activision", href: "https://blog.activision.com/activision/2026/methodical-games-joins-activision-to-lead-development-of-the-next-halo" },
              { title: "Valve cancels February 2027's Steam Next Fest", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/valve-cancels-february-2027s-steam-next-fest-to-address-delays-in-review-and-onboarding-processes" },
              { title: "Itch.io announces indie game festival after Steam Next Fest cancellation", site: "The Verge", href: "https://www.theverge.com/games/1048474/itch-io-indie-game-festival-steam-next-fest" },
              { title: "Warhammer 40,000: Dawn of War IV Reviews", site: "Metacritic", href: "https://www.metacritic.com/game/warhammer-40000-dawn-of-war-iv/" },
              { title: "Dawn of War 4 review – The best RTS since StarCraft 2", site: "PC Gamer", href: "https://www.pcgamer.com/games/rts/warhammer-40-000-dawn-of-war-4-review/" },
              { title: "Dawn of War 4 Steam launch is the series' biggest", site: "Eurogamer", href: "https://www.eurogamer.net/warhammer-40000-dawn-of-war-4-steam-launch-biggest" },
              { title: "HoYoverse最新作『プチプラネット』本日12月4日リリース", site: "PR Times", href: "https://prtimes.jp/main/html/rd/p/000000477.000096124.html" },
              { title: "Crusader Kings 3 game director admits he used AI to help write new scenes", site: "Eurogamer", href: "https://www.eurogamer.net/crusader-kings-3-director-ai-new-scenes" },
              { title: "也值得关注：Twitch CEO Dan Clancy 宣布卸任", site: "TechCrunch", href: "https://techcrunch.com/2026/12/02/twitch-ceo-dan-clancy-is-stepping-down-after-nearly-four-years-at-the-helm/" },
              { title: "也值得关注：英国政府要求游戏业加强开箱保护", site: "GOV.UK", href: "https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections" },
              { title: "也值得关注：TGA 主持人预告 12/10 颁奖礼将首发新技术「Soul」", site: "PC Gamer", href: "https://www.pcgamer.com/gaming-industry/events-conferences/a-new-technology-that-will-literally-change-your-future-will-be-revealed-at-the-game-awards-says-geoff-keighley/" },
              { title: "也值得关注：PUBG 之父的工作室已于 8 月悄然破产", site: "PC Gamer", href: "https://www.pcgamer.com/games/survival-crafting/pubg-creators-studio-quietly-filed-for-bankruptcy-and-ceased-operations-in-august/" },
            ]}
          />
        </Section>
      ) : null}

      {show("infra") ? (
        <Section heading="AI Infra 链路回顾" id="infra" caption="本周七期 AI每日一学（11/30–12/6 日报）：从集合通信底座出发，经过 RL 编排、推理发射、训练容错、层内切分，落到 kernel 天花板和显存账本">
          <Callout lead="一句话串起来" tone="info">
            上周讲的是推理侧的带宽瓶颈和训练侧的四种切法。本周先补上它们共用的集合通信（Ring AllReduce），再用 RL 后训练把推理引擎和训练框架接起来；随后分别处理推理的发射开销（CUDA Graph）、训练的容错（异步 Checkpoint）、层内切分（TP + SP）和显存账本（激活重计算），用 Roofline 判断瓶颈到底在算力还是带宽。
          </Callout>
          <Segmented
            value={infraView}
            onChange={setInfraView}
            options={[
              { value: "map", label: "全景" },
              { value: "d30", label: "30 Ring" },
              { value: "d01", label: "1 RL 同步" },
              { value: "d02", label: "2 CUDA Graph" },
              { value: "d03", label: "3 Checkpoint" },
              { value: "d04", label: "4 TP+SP" },
              { value: "d05", label: "5 Roofline" },
              { value: "d06", label: "6 重计算" },
            ]}
          />
          {renderInfraMap(theme, infraView)}
          <Text>{INFRA_CAPTION[infraView]}</Text>
          <Diagram
            direction="horizontal"
            nodes={[
              { id: "ring", label: "Ring AllReduce", detail: "11/30 通信底座", kind: "box" },
              { id: "tp", label: "TP + SP", detail: "12/4 层内切分", kind: "box" },
              { id: "rc", label: "激活重计算", detail: "12/6 算力换显存", kind: "box" },
              { id: "roof", label: "Roofline / 融合", detail: "12/5 看瓶颈", kind: "box" },
              { id: "cg", label: "CUDA Graph", detail: "12/2 压发射", kind: "box" },
              { id: "rl", label: "RL 权重同步", detail: "12/1 训推闭环", kind: "box" },
              { id: "ckpt", label: "异步 Checkpoint", detail: "12/3 容错", kind: "box" },
            ]}
            edges={[
              { from: "ring", to: "tp", label: "同一套集合通信" },
              { from: "tp", to: "rc", label: "SP + 选择性重算" },
              { from: "rc", to: "roof", label: "重算划不划算" },
              { from: "roof", to: "cg", label: "小 batch 不在算力界" },
              { from: "cg", to: "rl", label: "rollout 引擎" },
              { from: "rl", to: "ckpt", label: "权重重分片 ↔ 分片存档" },
            ]}
          />
          <Table
            columns={["日期", "主题", "在栈中的位置", "核心瓶颈", "关键手段", "工程权衡"]}
            rows={[
              ["11/30", "Ring AllReduce 与梯度分桶", "集群网络 · 集合通信", "每步梯度同步，跨节点带宽远低于 NVLink", "Reduce-Scatter + All-Gather 环形接力；约 25 MB 分桶与反向重叠", "步数 2(N−1) 随卡数增长；桶小延迟累积、桶大重叠不足"],
              ["12/1", "RL Rollout ⇄ Trainer 权重同步", "后训练 / RL 编排", "生成长尾 + 几十到上百 GB 权重回传", "共置（verl HybridEngine）或分离 + 异步（OpenRLHF / AReaL）", "共置有角色切换开销；异步引入策略陈旧度"],
              ["12/2", "CUDA Graph", "推理 · GPU 运行时", "decode 小 kernel 太多，CPU 发射跟不上", "warmup → capture → replay；按 batch 分桶，静态输入输出", "每张图占显存挤占 KV；形状、地址、控制流必须固定"],
              ["12/3", "异步 Checkpoint 与弹性恢复", "集群容错 · 存档与重启", "同步存档让 GPU 干等；故障是常态", "DCP 分片 + pinned CPU 快照 + 后台写盘；torchrun 重新会合", "主机内存多留一份；写盘只是挪到后台；重启加载仍耗时"],
              ["12/4", "张量并行与序列并行", "训练 · 层内切分", "单层太大；激活显存高", "列切 + 行切，每层 AllReduce；SP 用 AllGather / ReduceScatter", "通信在关键路径上，通常不出 NVLink 域；需整除约束"],
              ["12/5", "Roofline 与算子融合", "GPU kernel · HBM ↔ SRAM", "逐元素、归约算子卡在显存带宽", "epilogue 融合、一行一 program、torch.compile 自动融合", "寄存器与 SRAM 上限；整行统计量是融合边界"],
              ["12/6", "激活重计算", "训练 · 显存管理", "激活随序列长度增长，长序列时撑爆显存", "全量检查点或只丢 s×s 注意力张量的选择性重算", "多一次前向的算力；随机性需可复现；与 FlashAttention 收益重叠"],
            ]}
          />
          <Steps
            steps={[
              { title: "先补通信底座", detail: "11/30 的 Ring AllReduce 是 DP、FSDP、TP 和 RL 权重广播共用的 NCCL 能力，上周的各种切法都要在这里付通信账。" },
              { title: "再把训练和推理接成闭环", detail: "12/1 的 RL 权重同步说明，后训练系统同时依赖推理引擎（生成）和训练框架（更新），瓶颈在两边互相等待。" },
              { title: "推理与容错各补一块", detail: "12/2 CUDA Graph 解决 decode 的 CPU 发射瓶颈；12/3 异步 Checkpoint 让万卡训练在故障常态下少停机。" },
              { title: "回到单卡的账本", detail: "12/4 TP + SP 在层内切分，12/6 激活重计算用算力换显存，12/5 Roofline 判断瓶颈在算力还是带宽。下一期 12/7 讲 FP8 混合精度训练，用位宽换算力。" },
            ]}
          />
        </Section>
      ) : null}

      {show("glossary") ? (
        <Section heading="本周专业名词讲解表" id="glossary" caption="按「术语、通俗解释、作用或关联」集中说明本周新闻和课程里出现的关键说法，可按类别筛选">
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
