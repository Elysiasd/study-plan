import {
  Page,
  Section,
  Text,
  Callout,
  Rows,
  LinkCards,
  TableOfContents,
  Segmented,
  Steps,
  Table,
  BackToTop,
  useState,
  useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "infra" | "glossary";
type Lane = "all" | "ai" | "tech" | "politics" | "culture" | "games";
type ChartView = "topics" | "market";
type InfraView = "map" | "d07" | "d08" | "d09" | "d10" | "d11" | "d12" | "d13";
type GlossCat = "all" | "ai" | "tech" | "world" | "culture" | "games" | "infra";
type Link = { title: string; site?: string; href: string };

type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };
type WeekEvent = { lane: Exclude<Lane, "all">; day: number; label: string; row?: number };

const DAILY: Link[] = [
  { title: "每日资讯 · 2026-12-07（FP8 混合精度训练）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/280b424e-8ad9-4289-8287-ed78bcd8852f" },
  { title: "每日资讯 · 2026-12-08（GPU 集群网络）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/7294ccfb-9750-41a5-9657-20f8bf29fdf9" },
  { title: "每日资讯 · 2026-12-09（KV Cache 的 SSD 分层卸载）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/bb0705cd-fea5-47cd-9494-cce96be82976" },
  { title: "每日资讯 · 2026-12-10（Chunked Prefill）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/4306439a-ef39-4dc9-bc31-2418e90a0436" },
  { title: "每日资讯 · 2026-12-11（Flash-Decoding）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/cddd7a31-d60c-47a7-8441-b246163753f8" },
  { title: "每日资讯 · 2026-12-12（MLA 与 KV Cache 压缩）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/a33fbaa5-8e70-40cb-beef-fac1bce5e458" },
  { title: "每日资讯 · 2026-12-13（Grouped GEMM）", site: "日报", href: "https://cursor.com/canvas/store-1c5c092a-af36-4604-bc44-7463d4117781/ddcdfe41-e903-421f-9d5d-9c5ccc6c98a2" },
];

const WEEK_DAYS = ["7 一", "8 二", "9 三", "10 四", "11 五", "12 六", "13 日"];

const LANES: { id: Exclude<Lane, "all">; label: string }[] = [
  { id: "ai", label: "AI" },
  { id: "tech", label: "科技" },
  { id: "politics", label: "政治" },
  { id: "culture", label: "人文" },
  { id: "games", label: "游戏" },
];

const WEEK_EVENTS: WeekEvent[] = [
  { lane: "ai", day: 0, label: "Amodei 暂停论" },
  { lane: "ai", day: 1, label: "NYT 诉 Grok", row: 1 },
  { lane: "ai", day: 2, label: "Gemini 企业智能体" },
  { lane: "ai", day: 3, label: "Getty 败诉" },
  { lane: "ai", day: 4, label: "GPT-6.3 Astra", row: 1 },
  { lane: "ai", day: 5, label: "12 篇数学手稿" },
  { lane: "ai", day: 5, label: "WSJ：收入落后", row: 1 },
  { lane: "ai", day: 6, label: "证明争议发酵" },
  { lane: "tech", day: 0, label: "特斯拉 SpaceX 分手" },
  { lane: "tech", day: 0, label: "英伟达 −6%", row: 1 },
  { lane: "tech", day: 1, label: "8192 昇腾训练" },
  { lane: "tech", day: 2, label: "三星购 Modexus" },
  { lane: "tech", day: 2, label: "英伟达年薪 1 美元", row: 1 },
  { lane: "tech", day: 3, label: "Nscale 停工" },
  { lane: "tech", day: 3, label: "美股 −3%", row: 1 },
  { lane: "tech", day: 5, label: "华为营收破万亿" },
  { lane: "tech", day: 6, label: "七家模型适配昇腾" },
  { lane: "politics", day: 1, label: "AfD 首位州长" },
  { lane: "politics", day: 2, label: "美联储加息" },
  { lane: "politics", day: 3, label: "中央经济工作会议" },
  { lane: "politics", day: 4, label: "艾森科特任总理" },
  { lane: "politics", day: 4, label: "拨款避免停摆", row: 1 },
  { lane: "politics", day: 5, label: "加印贸易协定" },
  { lane: "politics", day: 5, label: "比利时首相辞职", row: 1 },
  { lane: "politics", day: 6, label: "G20 迈阿密开幕" },
  { lane: "culture", day: 0, label: "金球奖提名" },
  { lane: "culture", day: 1, label: "弗兰克·米勒去世" },
  { lane: "culture", day: 2, label: "嫦娥六号月壤" },
  { lane: "culture", day: 3, label: "Anne Carson 领奖", row: 1 },
  { lane: "culture", day: 4, label: "贝努含磷分子" },
  { lane: "culture", day: 4, label: "古根海姆开放", row: 1 },
  { lane: "culture", day: 5, label: "海南电影节闭幕" },
  { lane: "culture", day: 6, label: "国家公祭日" },
  { lane: "games", day: 0, label: "PS5 翻新机预购" },
  { lane: "games", day: 2, label: "PS 光盘截止日" },
  { lane: "games", day: 3, label: "腾讯追加投育碧" },
  { lane: "games", day: 4, label: "TGA：GTA 6 年度" },
  { lane: "games", day: 5, label: "巫师 4 愿望单破百万" },
  { lane: "games", day: 6, label: "FURIA 夺 Major" },
];

const LANE_CAPTION: Record<Lane, string> = {
  all: "示意：把本周已核实的高点按领域排进同一条时间轴（按报道或事件日期归档），标签是简称，详情见各领域条目。周四到周六最密：美联储加息、美股大跌、以色列换总理、TGA 和 OpenAI 数学手稿都挤在这三天。",
  ai: "AI 主线：周初是「暂停」与智能体互通的讨论，周二版权诉讼，周四周五模型与判例，周末 OpenAI 数学手稿与营收报道把「AI 证明能不能被人验证」推到台前。",
  tech: "科技主线：英伟达风波从周一开始延续到周四；AI 基建的压力在周三到周四显现（散热并购、数据中心停工、美股下跌）；周末国产算力与昇腾适配集中见报。",
  politics: "政治主线：以色列从组阁推进到艾森科特就任总理；德国出现首位 AfD 州长；美国一边加息一边避免停摆；周末 G20 在迈阿密开幕。",
  culture: "人文主线：颁奖季启动；月球、小行星与量子物理的科学发现分布在周中；周末电影节、建筑开放与国家公祭日。",
  games: "游戏主线：前半周是主机供给与平台规则，周四腾讯加码育碧，周五 TGA 成为全年最大曝光节点，周末是会后数据与电竞赛事。",
};

const TOPIC_DAYS = ["12/7", "12/8", "12/9", "12/10", "12/11", "12/12", "12/13"];
const TOPICS: { label: string; group: number; n: number[] }[] = [
  { label: "网络安全 / 泄露", group: 1, n: [0, 5, 0, 2, 2, 4, 4] },
  { label: "平台 / 主机", group: 2, n: [3, 2, 3, 2, 2, 2, 1] },
  { label: "OpenAI", group: 0, n: [2, 1, 2, 0, 2, 4, 1] },
  { label: "Anthropic", group: 0, n: [2, 0, 1, 2, 3, 2, 1] },
  { label: "GTA 6 / TGA", group: 2, n: [1, 2, 1, 1, 2, 2, 0] },
  { label: "昇腾 / 国产算力", group: 1, n: [1, 2, 0, 0, 1, 2, 2] },
  { label: "英伟达风波", group: 1, n: [2, 0, 1, 3, 0, 0, 0] },
  { label: "欧洲政局", group: 3, n: [1, 1, 0, 1, 0, 2, 1] },
  { label: "AI 版权与研究限制", group: 0, n: [1, 1, 0, 2, 0, 1, 0] },
  { label: "以色列新政府", group: 3, n: [1, 0, 1, 0, 1, 1, 1] },
  { label: "G20 / 中美", group: 3, n: [0, 0, 0, 0, 1, 0, 3] },
  { label: "伊朗 / 霍尔木兹", group: 3, n: [0, 1, 1, 1, 0, 0, 1] },
];

const MARKET_7: { label: string; v: number; note: string }[] = [
  { label: "特斯拉", v: -10, note: "−10%" },
  { label: "英伟达", v: -6, note: "近 −6%" },
  { label: "SpaceX", v: -3, note: "−3%" },
];
const MARKET_10: { label: string; v: number; note: string }[] = [
  { label: "AMD", v: -7, note: "约 −7%" },
  { label: "英特尔", v: -7, note: "约 −7%" },
  { label: "英伟达", v: -5, note: "超 −5%" },
  { label: "道指", v: -3.13, note: "−3.13%" },
  { label: "纳指", v: -3.03, note: "−3.03%" },
  { label: "标普 500", v: -2.91, note: "−2.91%" },
];

const INFRA_CAPTION: Record<InfraView, string> = {
  map: "全景示意：本周四期都在推理服务链路里——调度器（Chunked Prefill）决定每轮算哪些 token，KV 管理层决定历史 KV 怎么存（MLA 压缩）和放在哪一层存储（SSD 卸载），注意力与专家计算 kernel（Flash-Decoding、Grouped GEMM）决定 GPU 怎么被用满。另外两期：FP8 属于训练与推理共用的数值格式和算子层，GPU 集群网络是所有分布式通信的底座。虚线标出跨层关联。",
  d07: "12/7 FP8 混合精度训练：前向、反向都用 8 位浮点算大 GEMM，核心问题是缩放。逐张量缩放时一个离群值会把同张量的小数值压成 0，分块缩放让离群值只影响自己那一块，DeepSeek-V3 因此能全用 E4M3；累加每 128 个元素提升到 FP32，主权重和优化器状态保持高精度。",
  d08: "12/8 GPU 集群网络：节点内是 NVLink / NVSwitch 域（DGX H100 任意两卡 900 GB/s 双向），节点间是 InfiniBand / RoCE（每卡一张 400 Gb/s 网卡），两者带宽差将近一个数量级。所以 TP、EP 尽量放在 NVLink 域内，DP 才走节点间网络；rail 对齐让同 rail 的跨节点通信只隔一跳。",
  d09: "12/9 KV Cache 的 SSD 分层卸载与两层前瞻预取：多轮智能体的历史 KV 放不下 HBM 和主机内存，就放到跨节点 SSD 池。难点是稀疏注意力只读少数几块，但这些块分散、是小随机读，而且索引器本身在 1M 上下文时占每层 decode 时间的 56%。MFlashKV 把「提前两层选出要读的块」训练进模型，用预取把 SSD 延迟藏起来。",
  d10: "12/10 Chunked Prefill 与无停顿组批：长 Prefill 计算密集，Decode 访存密集且有闲置算力。给每轮设 token 预算，先放所有 Decode，再塞入 Prefill 块，逐 token 延迟就不再随提示词长度暴涨。代价是块切得越碎，历史 KV 被重复读取越多。",
  d11: "12/11 Flash-Decoding（Split-KV 解码注意力）：Decode 时每个请求只有一个查询 token，长上下文下单个序列占不满 GPU。把 KV 沿序列切成若干段并行算局部注意力，各段额外写出 LSE，再用 LSE 加权归并。切分只是张量视图，不搬数据。",
  d12: "12/12 MLA 与 KV Cache 压缩：不再让每个注意力头各存一份 K、V，而是联合压缩成所有头共享的低维潜向量，外加一小段位置键；Decode 时通过权重吸收直接在压缩缓存上计算。KV 越小，同样显存能放的并发越多，每步要读的历史也越少。",
  d13: "12/13 MoE 推理中的 Grouped GEMM：每个专家只分到少量 token，逐个专家调用小 GEMM 启动多、吃不满张量核心。先按专家把 token 排好、补齐到块大小的整数倍，再一次 kernel 启动算完所有专家。代价是 padding 行被白算。",
};

const GLOSS_OPTIONS: { value: GlossCat; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "ai", label: "AI 行业" },
  { value: "tech", label: "科技与安全" },
  { value: "world", label: "国际与经济" },
  { value: "culture", label: "人文" },
  { value: "games", label: "游戏" },
  { value: "infra", label: "AI Infra" },
];

const GLOSSARY: GlossRow[] = [
  { cat: "ai", term: "扩展黎曼假设（ERH）", meaning: "关于数域的 Dedekind ζ 函数零点分布的猜想，是经典黎曼假设的推广。", why: "OpenAI 12/12 发布的 12 篇数学手稿之一；MIT 页面显示其 Lean 检查全部通过，但数学界尚未审阅。" },
  { cat: "ai", term: "Lean 形式化验证", meaning: "把数学证明写成证明助手能逐步检查的代码，检查通过说明推理没有漏洞。", why: "机器能确认形式化证明无误，但被形式化的命题是否就是论文声称的内容，仍要人来判断。" },
  { cat: "ai", term: "模型权重与「侵权物品」", meaning: "权重是训练得到的参数文件；英国法中的「侵权物品」指本身存有侵权复制件的载体。", why: "英国上诉法院认定经电子传输的模型权重不是侵权「物品」，Getty 的上诉被驳回。" },
  { cat: "ai", term: "集体诉讼和解", meaning: "众多权利人一起起诉，双方协商赔偿后按名单分配。", why: "Bartz v. Anthropic 以 15 亿美元和解，Bloomsbury 收到首笔 720 万英镑。" },
  { cat: "ai", term: "可互操作上下文", meaning: "让技能、插件和指令能在不同 AI 智能体之间迁移，换平台不必从头再教。", why: "OpenAI、英伟达、微软、Notion 联合承诺，目前尚无具体标准。" },
  { cat: "ai", term: "数据标注", meaning: "人工或半自动地给训练数据加标签、写示范答案，是训练数据供应链的一环。", why: "据报谷歌暂停与数据标注公司 Mercor 的合作，数据供应链成为客户风险审查对象。" },
  { cat: "ai", term: "AI 人格（personhood）", meaning: "赋予 AI 类似人或法人的法律地位与权利。", why: "近 150 名宗教领袖与学者联署反对，担心企业借此逃避产品责任。" },
  { cat: "tech", term: "财务内控重大缺陷", meaning: "财务报告内部控制存在可能导致重大错报的漏洞。", why: "英伟达上周以此推迟 10-Q，本周继续披露出口合规审查，股价承压。" },
  { cat: "tech", term: "大陪审团传票", meaning: "美国联邦刑事调查中，由大陪审团名义发出、要求提供材料的传票。", why: "英伟达季报首次披露加州联邦检察官 2025 年 12 月发出的传票，调查涉及 Megaspeed。" },
  { cat: "tech", term: "昇腾超节点", meaning: "华为把大量昇腾芯片高速互联成一个整体的计算系统。", why: "Kimi K3.1 Pro 在 128 卡昇腾 Atlas 950 SuperPOD 上完成 LoRA 训练微调验证。" },
  { cat: "tech", term: "LoRA", meaning: "只训练少量新增的低秩参数来微调大模型，原权重不动，成本低。", why: "昇腾适配从推理扩展到训练，LoRA 微调是其中一种验证方式。" },
  { cat: "tech", term: "GPU 存储直通（GDS 类方案）", meaning: "让 SSD 数据绕过主机内存，直接传到 GPU 显存。", why: "天数智芯发布此类方案；与 MiniMax MFlashKV 一样，都在用便宜的 SSD 缓解 HBM 紧缺。" },
  { cat: "tech", term: "零日漏洞", meaning: "厂商在修复前就已被发现或利用的漏洞。", why: "微软 12 月补丁星期二修复 1,541 个漏洞，含 2 个已被利用的零日。" },
  { cat: "tech", term: "证书序列号", meaning: "CA 给每张数字证书分配的编号，规范要求不可预测，以防伪造。", why: "日本多家 CA 因序列号可预测，约 14.3 万张仍有效的证书需在 12/19 前撤销。" },
  { cat: "tech", term: "23/5 交易", meaning: "美股在工作日每天交易 23 小时，只留一小时维护。", why: "纳斯达克、NYSE Arca 等本周启动，亚洲投资者可在本地白天交易美股。" },
  { cat: "world", term: "点阵图", meaning: "美联储每位官员对未来利率的预测画成的点状图，用来读政策方向。", why: "12 月加息后，18 位提交预测的官员中 17 位预计明年还会加息。" },
  { cat: "world", term: "临时拨款法案（CR）", meaning: "在正式预算通过前，按现有水平延续政府开支的短期法案。", why: "美国国会 12/11 通过至明年 3 月 19 日的拨款，避免政府停摆。" },
  { cat: "world", term: "战争权力决议", meaning: "美国国会用来要求总统停止未经国会授权的军事行动的决议。", why: "众议院第四次通过要求结束伊朗战争的决议，此前参院通过的一次未获总统理会。" },
  { cat: "world", term: "CEPA", meaning: "全面经济伙伴关系协定，覆盖货物、服务等多领域的自由贸易协定。", why: "加拿大与印度 12/12 宣布完成 CEPA 谈判，将取消或降低 95% 以上贸易的壁垒。" },
  { cat: "world", term: "信任投票", meaning: "议会对新政府或现政府是否继续执政进行的表决。", why: "以色列国会以 58 比 50 批准艾森科特内阁，完成权力交接。" },
  { cat: "culture", term: "三磷酸根", meaning: "三个磷酸基团连成的结构，ATP 等生命分子的核心组成部分。", why: "贝努小行星样本中首次在地外样本里发现三磷酸根和含磷酯键分子。" },
  { cat: "culture", term: "磁铁矿细脉", meaning: "沿岩石裂隙生长的细条状磁铁矿，可由水与含铁物质反应形成。", why: "嫦娥六号月壤中发现纳米级磁铁矿细脉，被视为月球曾有液态水活动的岩石学证据。" },
  { cat: "culture", term: "实践成果申请学位", meaning: "研究生可以用规定的实践成果答辩代替学位论文答辩来申请学位。", why: "《学位法》明确此路径，已有 400 余名试点学生以此申请学位。" },
  { cat: "culture", term: "金球奖", meaning: "美国好莱坞外国记者协会颁发的影视奖，常被视为奥斯卡季的第一块风向标。", why: "第 84 届提名中诺兰《奥德赛》以 9 项领跑。" },
  { cat: "games", term: "TGA（The Game Awards）", meaning: "每年 12 月举办的全球游戏颁奖礼，同时是新作发布的重要舞台。", why: "本届《GTA 6》获年度游戏，多款国产游戏获奖，大量新作预告集中亮相。" },
  { cat: "games", term: "愿望单", meaning: "玩家在 Steam 等平台把感兴趣的游戏加入待购列表。", why: "《巫师 4》TGA 预告发布后不到 24 小时愿望单突破 100 万。" },
  { cat: "games", term: "Major", meaning: "《CS2》最高级别的官方大赛，每年举办数届。", why: "FURIA 在 PGL 新加坡 Major 决赛 3:1 击败 NAVI，巴西战队首夺 Major。" },
  { cat: "games", term: "远程代码执行（RCE）", meaning: "攻击者通过漏洞在别人的电脑上运行自己的代码。", why: "Source 1 引擎被曝存在 RCE 漏洞，Valve 关闭了《传送门 2》合作匹配。" },
  { cat: "infra", term: "FP8（E4M3 / E5M2）", meaning: "8 位浮点格式：E4M3 精度较高、范围较小，E5M2 范围更大、精度更低。", why: "12/7 期主题；训练中前向和激活用 E4M3，梯度可用 E5M2。" },
  { cat: "infra", term: "缩放因子 / 分块缩放", meaning: "低精度表示前先把数值按比例放大到可表示范围；分块缩放为每一小块单独定比例。", why: "决定离群值会不会把小数值压成 0，是 FP8 训练的核心。" },
  { cat: "infra", term: "NVLink / NVSwitch", meaning: "GPU 之间的高速互联，以及把多块 GPU 全互联起来的交换芯片。", why: "12/8 期的节点内网络；TP、EP 通常限制在这个域内。" },
  { cat: "infra", term: "InfiniBand / RoCE", meaning: "数据中心里节点之间的高速网络；RoCE 是在以太网上跑 RDMA。", why: "12/8 期的节点间网络，带宽比 NVLink 低将近一个数量级。" },
  { cat: "infra", term: "rail-optimized 拓扑", meaning: "每台节点的第 i 张网卡都接到第 i 台 leaf 交换机，让同一 rail 的跨节点通信只隔一跳。", why: "影响 DP、PP 通信走几跳，也影响 rank 到物理 GPU 的映射。" },
  { cat: "infra", term: "GPUDirect RDMA", meaning: "GPU 直接读写网卡或存储，数据不经过 CPU 内存。", why: "集群网络和 SSD 直读 GPU 的共同基础。" },
  { cat: "infra", term: "KV Cache 分层卸载", meaning: "把不常用的历史 KV 从显存移到主机内存或 SSD，需要时再取回。", why: "12/9 期主题；长会话智能体的显存压力由此缓解。" },
  { cat: "infra", term: "前瞻预取", meaning: "在真正需要数据之前提前发起读取，把存储延迟藏在计算后面。", why: "MFlashKV 用训练进模型的提前选择，提前两层确定要读的 KV 块。" },
  { cat: "infra", term: "Chunked Prefill", meaning: "把长提示切成小块，每轮和正在生成的 Decode 请求一起算。", why: "12/10 期主题；vLLM V1 默认尽可能开启。" },
  { cat: "infra", term: "Split-KV / LSE", meaning: "把 KV 沿序列切段并行计算；LSE 是每段的对数求和指数，用来把各段局部结果正确合并。", why: "12/11 期 Flash-Decoding 的核心步骤。" },
  { cat: "infra", term: "MLA / 权重吸收", meaning: "多头潜在注意力把各头的 K、V 压缩成共享潜向量；权重吸收把上投影并入查询，直接在压缩缓存上算注意力。", why: "12/12 期主题；显著减少 KV 显存与每步读取量。" },
  { cat: "infra", term: "Grouped GEMM / padding 对齐", meaning: "一次 kernel 启动算多个规模不同的矩阵乘；为让每块只属于一个专家，把每个专家的 token 补齐到块大小的整数倍。", why: "12/13 期主题；padding 行会被白算。" },
];

function laneColor(theme: Theme, id: Exclude<Lane, "all">) {
  const c = theme.dataviz.categorical;
  const map: Record<Exclude<Lane, "all">, string> = { ai: c[0], tech: c[1], politics: c[2], culture: c[3] ?? c[0], games: c[4] ?? c[1] };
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
        本周时间轴（12 月 7 日–13 日）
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
  const left = 150;
  const top = 80;
  const cw = 72;
  const ch = 28;
  const max = 5;
  return (
    <svg width="100%" viewBox="0 0 760 470" role="img" aria-label="本周主题热度热力图">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        主题热度：每日日报条目中提到该主题的条数
      </text>
      <text x="24" y="48" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        按新闻日期统计（12/8–12/14 七期日报，每期覆盖前一天），按关键词匹配，一个条目可计入多个主题
      </text>
      {TOPIC_DAYS.map((d, i) => (
        <text key={d} x={left + i * cw + cw / 2} y={top - 4} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
          {d}
        </text>
      ))}
      {TOPICS.map((t, r) => (
        <g key={t.label}>
          <text x={left - 10} y={top + r * ch + ch / 2 + 8} textAnchor="end" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
            {t.label}
          </text>
          {t.n.map((v, i) => (
            <g key={i}>
              <rect x={left + i * cw + 2} y={top + r * ch + 4} width={cw - 4} height={ch - 4} rx={5} fill={v === 0 ? theme.fill.secondary : c[t.group]} fillOpacity={v === 0 ? 0.6 : 0.25 + (0.75 * v) / max} />
              <text x={left + i * cw + cw / 2} y={top + r * ch + ch / 2 + 8} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={12}>
                {v === 0 ? "" : v}
              </text>
            </g>
          ))}
          <text x={left + 7 * cw + 8} y={top + r * ch + ch / 2 + 8} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
            {"Σ " + t.n.reduce((a, b) => a + b, 0)}
          </text>
        </g>
      ))}
      <text x="24" y="446" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        读法：网络安全与泄露几乎贯穿整周；OpenAI 在 12/12 达到峰值（数学手稿、营收报道、密码学研究限制）。
      </text>
      <text x="24" y="462" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        英伟达风波集中在前半周；G20 / 中美在 12/13 随峰会开幕升温。
      </text>
    </svg>
  );
}

function renderMarketBars(theme: Theme) {
  const c = theme.dataviz.categorical;
  const left = 110;
  const rowH = 26;
  const scale = 40;
  const panel = (x0: number, title: string, rows: { label: string; v: number; note: string }[], col: string) => (
    <g key={title}>
      <text x={x0} y={78} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        {title}
      </text>
      {rows.map((m, i) => {
        const y = 92 + i * rowH;
        const w = Math.abs(m.v) * scale;
        return (
          <g key={m.label}>
            <text x={x0 + 52} y={y + 16} textAnchor="end" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={12.5}>
              {m.label}
            </text>
            <rect x={x0 + 60} y={y + 4} width={w} height={rowH - 9} rx={4} fill={col} fillOpacity={0.85} />
            <text x={x0 + 60 + w + 6} y={y + 16} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
              {m.note}
            </text>
          </g>
        );
      })}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 760 320" role="img" aria-label="本周两次美股交易日的跌幅对比">
      <text x="24" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        本周两次下跌：12/7（周一）与 12/10（周四，美东）
      </text>
      <text x="24" y="48" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        均为当日收盘跌幅；「近 / 约 / 超」按原报道口径保留，柱长取报道数值
      </text>
      {panel(16, "12/7：合并谈判告吹 + 英伟达风波", MARKET_7, c[0])}
      {panel(396, "12/10：AI 基建担忧 + 通胀粘性", MARKET_10, c[1])}
      <text x="24" y="290" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        12/7：特斯拉与 SpaceX 终止合并谈判，特斯拉收于 368.12 美元。12/10：Nscale 暂停数据中心施工，同日 11 月 CPI 同比 3.7%。
      </text>
      <text x="24" y="308" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        来源：路透 · BBC · CNBC（经本周日报整理）
      </text>
    </svg>
  );
}

type BoxId = Exclude<InfraView, "map">;
type Box = { id: BoxId; x: number; y: number; w: number; h: number; title: string; sub: string };

const INFRA_BOXES: Box[] = [
  { id: "d10", x: 230, y: 88, w: 300, h: 54, title: "12/10 Chunked Prefill", sub: "调度器：每轮 token 预算，Decode 优先" },
  { id: "d12", x: 40, y: 196, w: 320, h: 52, title: "12/12 MLA 压缩 KV Cache", sub: "KV 管理层：联合压缩 + 权重吸收" },
  { id: "d09", x: 400, y: 196, w: 320, h: 52, title: "12/9 KV 的 SSD 分层卸载", sub: "KV 管理层：SSD 池 + 两层前瞻预取" },
  { id: "d11", x: 40, y: 300, w: 320, h: 52, title: "12/11 Flash-Decoding", sub: "注意力 kernel：沿 KV 切段并行" },
  { id: "d13", x: 400, y: 300, w: 320, h: 52, title: "12/13 Grouped GEMM", sub: "MoE 专家计算 kernel：一次启动算完" },
  { id: "d07", x: 40, y: 404, w: 320, h: 52, title: "12/7 FP8 混合精度训练", sub: "数值格式与算子：缩放 + FP32 累加" },
  { id: "d08", x: 220, y: 506, w: 320, h: 52, title: "12/8 GPU 集群网络", sub: "NVLink 域 ↔ IB / RoCE，rail 对齐" },
];

const INFRA_LINKS: { a: BoxId; b: BoxId; label: string; pts: number[][]; lx: number; ly: number; end?: boolean }[] = [
  { a: "d10", b: "d12", label: "调度决定本轮读写哪些 KV", pts: [[300, 142], [220, 196]], lx: 40, ly: 170 },
  { a: "d10", b: "d09", label: "长会话的 KV 调度", pts: [[460, 142], [540, 196]], lx: 548, ly: 170 },
  { a: "d12", b: "d09", label: "压缩后更少卸载", pts: [[360, 222], [400, 222]], lx: 380, ly: 214 },
  { a: "d12", b: "d11", label: "KV 越小每步读得越少", pts: [[200, 248], [200, 300]], lx: 208, ly: 278 },
  { a: "d09", b: "d11", label: "预取的块交给注意力", pts: [[400, 236], [380, 236], [380, 286], [360, 286]], lx: 384, ly: 272 },
  { a: "d11", b: "d13", label: "同一前向里的两类 kernel", pts: [[360, 326], [400, 326]], lx: 380, ly: 318 },
  { a: "d13", b: "d07", label: "专家 GEMM 可用低精度", pts: [[560, 352], [560, 380], [300, 380], [300, 404]], lx: 310, ly: 376 },
  { a: "d07", b: "d11", label: "访存密集：少搬字节", pts: [[60, 404], [26, 404], [26, 326], [40, 326]], lx: 30, ly: 380 },
  { a: "d13", b: "d08", label: "专家分布决定 All-to-All 流量", pts: [[720, 326], [740, 326], [740, 532], [540, 532]], lx: 734, ly: 440, end: true },
  { a: "d09", b: "d08", label: "远端 SSD 池跨节点读取", pts: [[700, 248], [728, 248], [728, 520], [540, 520]], lx: 722, ly: 470, end: true },
  { a: "d07", b: "d08", label: "梯度同步的通信量", pts: [[200, 456], [200, 520], [220, 520]], lx: 206, ly: 492 },
];

function renderInfraMap(theme: Theme, view: InfraView) {
  const c = theme.dataviz.categorical;
  const bands = [
    { y: 70, h: 86, label: "推理服务 · 调度器", col: c[0] },
    { y: 176, h: 186, label: "推理服务 · KV 管理（上）与 GPU kernel（下）", col: c[1] },
    { y: 386, h: 84, label: "GPU kernel 与数值格式（训练 / 推理共用）", col: c[2] },
    { y: 488, h: 84, label: "集群网络（scale-up NVLink · scale-out IB / RoCE）", col: c[0] },
  ];
  const on = (id: BoxId) => view === "map" || view === id;
  return (
    <svg width="100%" viewBox="0 0 760 600" role="img" aria-label="本周七期 AI每日一学在 AI Infra 栈中的位置与关联">
      <text x="24" y="30" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={19} fontWeight={theme.weight.medium}>
        AI Infra 链路全景：本周七期落在栈的哪一层
      </text>
      <text x="24" y="52" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        从上到下：调度 → KV 管理 → kernel 与数值格式 → 集群网络；虚线为跨层关联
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
          <g key={l.a + l.b + l.label} opacity={dim ? 0.15 : 1}>
            <polyline points={l.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={hot ? c[1] : theme.text.tertiary} strokeWidth={hot ? 2 : 1.2} strokeDasharray="5 4" />
            <circle cx={last[0]} cy={last[1]} r={3} fill={hot ? c[1] : theme.text.tertiary} />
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
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} fill={theme.fill.secondary} stroke={sel ? c[1] : theme.text.tertiary} strokeWidth={sel ? 2.5 : 1} />
            <text x={b.x + 14} y={b.y + 21} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13.5} fontWeight={theme.weight.medium}>
              {b.title}
            </text>
            <text x={b.x + 14} y={b.y + 40} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={11.5}>
              {b.sub}
            </text>
          </g>
        );
      })}
      <text x="24" y="590" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={11}>
        12/14 期「3D 并行与 Rank 映射」属于下周，接在分布式训练并行与集群网络之间。
      </text>
    </svg>
  );
}

function renderIsraelChain(theme: Theme) {
  const c = theme.dataviz.categorical;
  const steps = [
    { d: "12/7", t: "议长通报组阁", s: "信任投票限期周日" },
    { d: "12/9", t: "与极端正统派签约", s: "打破内塔尼亚胡联盟" },
    { d: "12/10", t: "国会批准内阁", s: "58 比 50，艾森科特任总理" },
    { d: "12/12", t: "任命驻美大使", s: "普罗索尔接任" },
    { d: "12/12 晚", t: "对峙抗议", s: "警方逮捕 16 人" },
  ];
  const w = 132;
  const gap = 12;
  const x0 = 22;
  return (
    <svg width="100%" viewBox="0 0 760 180" role="img" aria-label="以色列权力交接一周进程">
      <text x="24" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={17} fontWeight={theme.weight.medium}>
        一条链看懂以色列权力交接：从组阁到新政府面临对立
      </text>
      {steps.map((s, i) => {
        const x = x0 + i * (w + gap);
        const col = i === 2 ? c[1] : c[0];
        return (
          <g key={s.t}>
            <rect x={x} y={46} width={w} height={92} rx={10} fill={col} fillOpacity={0.14} stroke={col} strokeWidth={1.5} />
            <text x={x + w / 2} y={68} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>{s.d}</text>
            <text x={x + w / 2} y={94} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13.5} fontWeight={theme.weight.medium}>{s.t}</text>
            <text x={x + w / 2} y={118} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={10.5}>{s.s}</text>
            {i < steps.length - 1 ? <polygon points={(x + w + 2) + ",88 " + (x + w + gap - 2) + ",92 " + (x + w + 2) + ",96"} fill={theme.text.tertiary} /> : null}
          </g>
        );
      })}
      <text x="24" y="164" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        国会表决在当地时间 12/10 深夜（北京时间 12/11 凌晨）；内塔尼亚胡表示将带领反对党推翻新政府。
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
  const show = (t: Tab) => tab === "all" || tab === t;
  const glossRows = GLOSSARY.filter((g) => glossCat === "all" || g.cat === glossCat);

  return (
    <Page
      title="每周资讯 · 2026年12月7日–13日"
      summary="五个领域各挑本周最重要的约 5 条，配时间轴、主题热度与市场跌幅对比；末尾用 AI Infra 链路全景图串起本周七期「AI每日一学」，并附本周专业名词讲解表。"
      width="wide"
      lang="zh-Hans"
    >
      <Segmented<Tab>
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
              ["人工智能", "焦点从「AI 能否做出发现」转向「发现能否被验证、研究该不该受限」；新旗舰发布与收入放缓同时出现", "OpenAI 12 篇数学手稿；GPT-6.3 Astra；WSJ 称企业收入落后目标 42%；密码学专家联署"],
              ["科技", "AI 基建的融资与合规压力延续，网络安全事件密集，国产算力从出货走向模型适配", "英伟达年薪降至 1 美元与出口审查；Nscale 停工；12/10 美股跌约 3%；华为营收有望破万亿"],
              ["政治", "以色列完成权力交接，美国加息并避免停摆，欧洲政局多点震荡，G20 在迈阿密开幕", "艾森科特任总理；美联储加息 25 个基点；AfD 首位州长；习近平抵达迈阿密"],
              ["人文", "地外与月球样本带来生命与水的新证据；颁奖季与建筑开放；AI 版权与人格之争进入文化领域", "贝努样本含磷分子；嫦娥六号月壤水活动痕迹；金球奖提名；谷建芬起诉抖音"],
              ["游戏", "TGA 主导本周，主机供给与光盘政策继续收紧，行业对 AI 创作的态度分化", "《GTA 6》获年度游戏；两款国产游戏获奖；PS5 缺货；索尼光盘订购截止日"],
            ]}
          />
          <Segmented<Lane>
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
          <Segmented<ChartView>
            value={chart}
            onChange={setChart}
            options={[
              { value: "topics", label: "主题热度对比" },
              { value: "market", label: "本周市场跌幅" },
            ]}
          />
          {chart === "topics" ? renderTopicHeat(theme) : renderMarketBars(theme)}
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="本周趋势：AI 的数学与科研能力继续跃升，但讨论焦点转向验证、版权与研究边界；旗舰模型发布与收入放缓并存">
          <Rows
            rows={[
              { lead: "01", title: "OpenAI 发布 12 篇数学手稿，AI 证明的「可验证、可理解」成为焦点", detail: "发生了什么：12/12 OpenAI 在 openai/math 仓库新增 12 篇手稿，称证明扩展黎曼假设、abc 猜想、Schanuel 猜想等，并附 Lean 形式化文件；MIT 验证页面显示扩展黎曼假设相关 Lean 检查全部通过（1,081 个模块），同时注明被检查的命题是否就是论文主张是另一个问题。12/13 有数学教授称证明「像超人类 AI 营造的迷幻梦境」。为什么重要：延续上周的数学成果争议，焦点从 AI 能否生成证明转向证明能否被人核查和理解。", meta: "GitHub openai/math · MIT · The Decoder · 12/12–12/13" },
              { lead: "02", title: "GPT-6.3 Astra 发布，OpenAI 收入放缓的报道随后跟上", detail: "发生了什么：12/11 OpenAI 发布新旗舰 GPT-6.3 Astra，首次可直接理解音频和视频，新增可持续工作数小时的持久模式；12/12 WSJ 称其 11 月企业产品收入落后四季度内部目标 42%，企业客户销售额 10 月至 11 月环比仅增 1%。另据南华早报，DeepSeek 拟在上海科创板 IPO，目标估值约 2500 亿美元（未经公司证实）。为什么重要：新模型能否扭转增长放缓，关系到算力合同与上市预期。", meta: "OpenAI · TechCrunch 转述 WSJ · 南华早报 · 12/10–12/12" },
              { lead: "03", title: "AI 安全与研究边界之争：从「暂停」到密码学研究限制再到立法", detail: "发生了什么：12/7 Amodei 称只有包括中国在内、可核查的全球暂停才值得参与；12/10 Anthropic 把自动化 AI 研发的灾难性风险评级从「低」上调为「不确定」；12/11 起 200 余名密码学专家联署，反对 Anthropic、OpenAI 限制 AI 用于密码学研究；12/12 前两家公司安全员工加入倡导组织 Encode 推动立法；12/13 微软总裁布拉德·史密斯呼吁国会加快 AI 监管。为什么重要：限制攻击者与削弱防御者、放缓与竞争之间的取舍，正从实验室走向政策和立法。", meta: "路透 · Anthropic · Business Insider · TechCrunch · 12/7–12/13" },
              { lead: "04", title: "AI 版权：时报起诉 Grok，Bloomsbury 收到和解款，Getty 英国上诉被驳回", detail: "发生了什么：12/7 《哈利·波特》出版商 Bloomsbury 收到 Anthropic 首笔和解款 720 万英镑；12/8 纽约时报起诉马斯克旗下 SpaceX 的 AI 部门，指控 Grok 未经授权用其报道训练；12/10 英国上诉法院驳回 Getty 对 Stability AI 的上诉，认定电子传输的模型权重不是侵权「物品」。为什么重要：同一周里，赔偿开始到账、新被告出现、英国判例划出边界，AI 训练版权的规则正在逐案成形。", meta: "TNW · TechCrunch · 英国法院判决 · 12/7–12/10" },
              { lead: "05", title: "智能体平台与多模态生成密集上新", detail: "发生了什么：12/7 OpenAI、英伟达、微软、Notion 联合承诺「可互操作上下文」；12/9 谷歌企业版 Gemini 智能体全球开放，可选 Claude 模型；12/10 Claude Duet 结束研究预览，向 150 多个国家开放；生成侧有阿里 HappyWan（单次最长 45 秒，12/8）、Midjourney V9 与 FLUX 3.1 Video（12/9）。为什么重要：企业智能体平台开始比拼能接多少模型、能否跨平台迁移，生成模型迭代继续加快。", meta: "The Verge · Google · Anthropic · TechNode · 12/7–12/10" },
            ]}
          />
          <LinkCards
            links={[
              { title: "openai/math 发布记录（12 篇新稿）", site: "GitHub", href: "https://github.com/openai/math/blob/main/history.md" },
              { title: "扩展黎曼假设：验证状态", site: "MIT", href: "https://math.mit.edu/~drew/erh/" },
              { title: "数学教授评 OpenAI 扩展黎曼假设证明", site: "The Decoder", href: "https://the-decoder.com/math-professor-calls-openais-new-extended-riemann-hypothesis-proof-a-psychedelic-dream-conjured-up-by-a-superhuman-ai/" },
              { title: "Introducing GPT-6.3 Astra", site: "OpenAI", href: "https://openai.com/index/introducing-gpt-6-3-astra/" },
              { title: "OpenAI reportedly sees major revenue slowdown", site: "TechCrunch", href: "https://techcrunch.com/2026/12/12/openai-reportedly-sees-major-revenue-slowdown/" },
              { title: "DeepSeek said to target US$250 billion valuation in Shanghai IPO", site: "South China Morning Post", href: "https://www.scmp.com/tech/article/3377612/chinese-ai-champion-deepseek-said-target-us250-billion-valuation-shanghai-ipo" },
              { title: "Anthropic CEO says US should only pause AI development if China does too", site: "Reuters", href: "https://www.reuters.com/world/china/anthropic-ceo-says-us-should-only-pause-ai-development-if-china-does-too-2026-12-07/" },
              { title: "Updating the alignment and AI R&D risk assessments", site: "Anthropic", href: "https://www.anthropic.com/news/risk-report-updates" },
              { title: "密码学专家公开信", site: "Business Insider", href: "https://www.businessinsider.com/anthropic-cryptography-research-ban-open-letter-academics-encryption-cybersecurity-2026-12" },
              { title: "Ex-OpenAI and Anthropic safety insiders turn to lawmakers", site: "TechCrunch", href: "https://techcrunch.com/2026/12/12/ex-openai-and-anthropic-safety-insiders-turn-to-lawmakers-to-rein-in-former-employers" },
              { title: "微软总裁呼吁国会加快 AI 监管", site: "IT之家", href: "https://www.ithome.com/1/041/278.htm" },
              { title: "Bloomsbury receives £7.2M as Anthropic's book settlement starts paying out", site: "TNW", href: "https://thenextweb.com/news/bloomsbury-first-anthropic-settlement-payment" },
              { title: "The New York Times sues SpaceXAI", site: "TechCrunch", href: "https://techcrunch.com/2026/12/08/the-new-york-times-sues-spacexai-for-allegedly-training-grok-on-its-copyrighted-work/" },
              { title: "Getty Images (US) Inc & Ors v Stability AI Limited [2026] EWCA Civ 1599", site: "Find Case Law", href: "https://caselaw.nationalarchives.gov.uk/ewca/civ/2026/1599" },
              { title: "Nvidia, Microsoft, and OpenAI team up to connect AI agents", site: "The Verge", href: "https://www.theverge.com/ai-artificial-intelligence/1051371/nvidia-microsoft-openai-ai-agents-connect" },
              { title: "Bringing the Gemini agent to businesses everywhere", site: "Google", href: "https://blog.google/company-news/inside-google/message-ceo/gemini-agent-expansion/" },
              { title: "Claude Duet is out of research preview", site: "Anthropic", href: "https://claude.com/changelog/claude-duet-out-of-research-preview" },
              { title: "Alibaba unveils HappyWan AI video model", site: "TechNode", href: "https://technode.com/2026/12/08/alibaba-unveils-happywan-ai-video-model-with-up-to-45-seconds-of-video-generation-in-a-single-run/" },
              { title: "Version（Midjourney 文档：V9 说明）", site: "Midjourney Docs", href: "https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version" },
              { title: "FLUX 3.1 Video", site: "Black Forest Labs", href: "https://bfl.ai/blog/flux-3-1-video" },
              { title: "也值得关注：ARC Prize 2026 大奖首次颁发，压缩后的开源 Qwen 方案在 ARC-AGI-2 私有集拿到 91.25%", site: "ARC Prize", href: "https://arcprize.org/blog/arc-prize-2026-results-analysis" },
              { title: "也值得关注：据报谷歌暂停与数据标注公司 Mercor 的合作", site: "TechCrunch", href: "https://techcrunch.com/2026/12/12/google-may-have-paused-its-work-with-data-labeling-startup-mercor/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="本周趋势：英伟达合规风波延续；AI 基建的散热投入与融资压力并存；网络安全事件密集；国产算力加速适配大模型">
          <Rows
            rows={[
              { lead: "01", title: "英伟达风波延续：股价再跌、年薪降至 1 美元、第三次赴国会", detail: "发生了什么：12/7 英伟达再跌近 6%，副总统万斯称黄仁勋「没有受到调查」；12/9 延迟提交的季报披露，黄仁勋基本年薪从此前的 150 万美元降为 1 美元，公司在审查向一名台湾客户交付的受控产品是否违反出口规定，并首次披露加州联邦检察官的大陪审团传票；12/10 黄仁勋 10 天内第三次赴国会，出席众议院情报委员会闭门听证，英伟达计划对区域性云服务商采用「端到端合规」模式。为什么重要：AI 龙头的治理与出口合规问题持续影响整个芯片板块。", meta: "BBC · 路透 · 香港01 · 12/7–12/10" },
              { lead: "02", title: "AI 基建冷热两面：三星 145 亿美元押注散热，Nscale 因融资停工，美股 12/10 跌约 3%", detail: "发生了什么：12/9 三星电子同意以约 145 亿美元收购美国数据中心冷却公司 Modexus；博通第四财季营收 354 亿美元、同比增长 97%，AI 半导体收入 223 亿美元；12/10 Nscale 因融资未落实暂停建设为 Anthropic 服务的西弗吉尼亚数据中心，同日美股三大指数均跌约 3%，道指创 11 月 5 日以来最差单日。为什么重要：AI 基建需求仍在扩张，但融资和成本压力开始让市场重新评估。", meta: "三星 · Broadcom · The Guardian · CNBC · 12/9–12/10" },
              { lead: "03", title: "网络安全一周：大规模补丁与泄露，政府与科研机构接连遇袭", detail: "发生了什么：12/7 DoorDash 泄露数据涉及超过 2.73 亿个邮箱；12/8 微软补丁星期二修复 1,541 个漏洞；12/9 前后多个美国州失业救济系统遭疑似有 AI 参与的攻击；12/11 研究员披露六国边境系统漏洞，尼日利亚约 83 万份旅行申请可被访问；12/12 英国原子能管理局和法国三个部委披露遭网络攻击；12/13 日本多家 CA 因证书序列号可预测，约 14.3 万张仍有效证书需撤销。为什么重要：攻击面从企业扩展到政府、核科研和信任基础设施。", meta: "TechCrunch · BleepingComputer · CNN · Al Jazeera · IT之家 · 12/7–12/13" },
              { lead: "04", title: "国产算力：从芯片出货到大模型适配", detail: "发生了什么：12/8 上海证券报调研称中国电信用 8192 张昇腾 NPU 训练 2850 亿参数星辰大模型，天数智芯发布 GPU 存储直通方案；12/11–12 华为徐直军称今年营收有望首次突破万亿元，2026 年昇腾发货量突破百万；Kimi K3.1 Pro 完成昇腾超节点训推适配；12/13 第一财经梳理七家国产大模型加速适配昇腾。为什么重要：国产 AI 算力的竞争正从出货量转向软件生态与真实部署。", meta: "21财经 · BT财经 · IT之家 · 第一财经 · 12/8–12/13" },
              { lead: "05", title: "特斯拉与 SpaceX 终止合并谈判，特斯拉当日跌 10%", detail: "发生了什么：12/7 两家公司称无法就估值等条款达成一致，解散特别委员会；特斯拉收跌 10% 至 368.12 美元，SpaceX 跌 3%。双方合建的 Terafab 芯片厂不受影响。同日纳斯达克等开始 23/5 交易。为什么重要：这本可能是史上最大并购，告吹后马斯克旗下公司整合的路径被重新评估。", meta: "路透 · 洛杉矶时报 · 纳斯达克 · 12/7" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Nvidia shares fall further as Huang's affair delays financial filing", site: "BBC", href: "https://www.bbc.com/news/articles/cmvg2ljp9lrdo" },
              { title: "Vance says Huang is not under investigation", site: "ABC News", href: "https://abcnews.com/Politics/vance-huang-investigation-relationship-alleged-chinese-spy/story?id=138732870" },
              { title: "Nvidia cuts Jensen Huang's salary to $1 and warns of potential fines", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cw62pd2vdv0go" },
              { title: "黃仁勳再赴國會閉門作證", site: "香港01", href: "https://www.hk01.com/即時國際/60420631/黃仁勳再赴國會閉門作證-發聲明為婚外情致歉-承諾嚴控晶片" },
              { title: "Samsung Electronics To Acquire Modexus Solutions", site: "Samsung Newsroom", href: "https://news.samsung.com/global/samsung-electronics-to-acquire-modexus-solutions-expanding-ai-data-center-cooling-solutions-for-future-growth" },
              { title: "Broadcom Fourth Quarter and Fiscal Year 2026 Financial Results", site: "Broadcom", href: "https://www.broadcom.com/company/news/financial-releases/64871" },
              { title: "UK firm Nscale halts work on Anthropic datacentre amid financing pressures", site: "The Guardian", href: "https://www.theguardian.com/business/2026/dec/10/uk-nscale-halts-work-anthropic-datacentre-financing" },
              { title: "Dow drops 1,500 points for worst day since early November", site: "CNBC", href: "https://www.cnbc.com/2026/12/09/stock-market-today-live-updates.html" },
              { title: "DoorDash data breach leaks over 273M users' addresses", site: "TechCrunch", href: "https://techcrunch.com/2026/12/07/doordash-data-breach-leaks-over-273m-users-addresses/" },
              { title: "Microsoft December 2026 Patch Tuesday fixes 1,541 flaws", site: "BleepingComputer", href: "https://www.bleepingcomputer.com/news/microsoft/microsoft-december-2026-patch-tuesday-fixes-1-541-flaws-four-zero-days/" },
              { title: "Criminal investigation underway after apparent AI-involved attack on state unemployment systems", site: "CNN", href: "https://www.cnn.com/2026/12/09/us/ai-attacks-us-unemployment-intl-hnk" },
              { title: "How hacker accessed 830,000 passports in Nigeria's border system breach", site: "TheCable", href: "https://www.thecable.ng/bill-gates-boris-johnson-how-hacker-accessed-830000-passports-in-nigerias-border-system-compromise/" },
              { title: "UK Atomic Energy Authority hit by cybersecurity incident", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/12/uk-atomic-energy-authority-hit-by-cybersecurity-incident" },
              { title: "法国三部委遭网络攻击", site: "Boursorama / AFP", href: "https://www.boursorama.com/bourse/actualites/trois-ministeres-victimes-de-cyberattaques-dont-bercy-a-nouveau-593165c5c4f82a9fc8c07c81ea28aed1" },
              { title: "日本证书序列号缺陷，约 14.3 万张证书将被撤销", site: "IT之家", href: "https://www.ithome.com/1/041/227.htm" },
              { title: "国产卡训练万亿大模型，巨头集体“换芯”", site: "21财经（上海证券报）", href: "https://www.21jingji.com/article/20261208/herald/4fdadb46b0d2f6bff3f96844a1fee1d8.html" },
              { title: "国产AI芯片用SSD直连显存把推理提速21倍", site: "BT财经", href: "https://businesstimescn.com/articles/634697.html" },
              { title: "徐直军致辞：营收有望破万亿", site: "IT之家", href: "https://www.ithome.com/1/040/831.htm" },
              { title: "Kimi K3.1 Pro 完成昇腾适配", site: "IT之家", href: "https://www.ithome.com/1/040/929.htm" },
              { title: "七家国产大模型加速「跑通」昇腾", site: "新浪财经（第一财经）", href: "https://finance.sina.com.cn/roll/2026-12-13/doc-inkcyipk4627076.shtml" },
              { title: "Tesla, SpaceX suddenly end mega-merger talks over valuation deadlock", site: "Reuters", href: "https://www.reuters.com/business/media-telecom/tesla-spacex-end-merger-talks-2026-12-07/" },
              { title: "Nasdaq Explains: What is 23/5 Trading?", site: "Nasdaq", href: "https://www.nasdaq.com/newsroom/nasdaq-explains-what-is-23-5-trading" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="本周趋势：以色列完成权力交接；美国加息并避免停摆；欧洲政局多点震荡；G20 迈阿密峰会开幕">
          {renderIsraelChain(theme)}
          <Rows
            rows={[
              { lead: "01", title: "以色列权力交接：艾森科特内阁获批，取代内塔尼亚胡出任总理", detail: "发生了什么：12/7 以色列议长通报艾森科特组阁；12/9 艾森科特与极端正统派政党签署联合执政协议；国会以 58 票赞成、50 票反对、11 票弃权批准内阁（12/11 报道）；12/12 新总理任命普罗索尔为驻美大使，当晚特拉维夫出现对峙抗议，警方逮捕 16 人。为什么重要：内塔尼亚胡长期执政结束，新政府涵盖左右翼，但国内对立仍在持续。", meta: "以色列时报 · 联合早报 · 半岛电视台 · 耶路撒冷邮报 · 12/7–12/13" },
              { lead: "02", title: "美国：美联储全票加息 25 个基点，国会通过临时拨款避免停摆", detail: "发生了什么：北京时间 12/10 凌晨，美联储 12 比 0 加息，利率目标区间升至 4.00%–4.25%，点阵图显示多数官员预计明年还会加息；众议院先通过临时拨款，12/11 参议院以 82 比 14 通过至明年 3 月 19 日的拨款，特朗普签署，避免政府停摆。为什么重要：利率进入再加息周期，财政僵局则暂时解除。", meta: "澎湃新闻 · 新华社 · POLITICO · CNN · 12/10–12/12" },
              { lead: "03", title: "G20 迈阿密峰会开幕，习近平抵达并会见欧盟领导人", detail: "发生了什么：12/11 外交部宣布习近平将于 12 月 13 日至 16 日赴迈阿密出席二十国集团领导人第二十一次峰会；当地时间 12/13 习近平抵达迈阿密，并会见欧洲理事会主席科斯塔和欧盟委员会主席冯德莱恩。《金融时报》援引知情人士称，原定峰会期间举行的中美正式 AI 对话陷入停滞。为什么重要：峰会期间的中美、中欧互动备受关注，AI 与芯片是关键议题。", meta: "新华社 · 联合早报 · 路透 · 12/11–12/13" },
              { lead: "04", title: "欧洲政局震荡：德国首位 AfD 州长、比利时首相辞职、普伊格德蒙特回国", detail: "发生了什么：12/8 AfD 的西格蒙德在第二轮投票中获 44 票当选萨克森-安哈尔特州州长，德国首次出现 AfD 州长；12/10 冯德莱恩表示不再寻求第三任欧盟委员会主席；12/12 比利时首相德韦弗因预算谈判失败辞职，普伊格德蒙特流亡九年后返回西班牙。为什么重要：欧洲多国政局同时出现标志性变化，极右翼首次在德国州一级执政。", meta: "MDR · tagesschau · POLITICO · BBC · 半岛电视台 · 12/8–12/12" },
              { lead: "05", title: "中东与周边安全：海湾能源运输遇袭、伊朗称击落美军无人机、俄乌节日停火说法", detail: "发生了什么：12/8 卡塔尔谴责其液化天然气运输船「乌姆萨拉勒」号在海湾遇袭并指认伊朗；12/9 朝鲜发射数枚短程弹道导弹；12/10 美国众议院第四次通过要求结束伊朗战争的战争权力决议；12/11 特朗普称普京同意俄乌节日停火；12/13 伊朗称击落一架美军 MQ-9 无人机（伊方单方面说法，地点表述不一）。12/9–10 中央经济工作会议部署 2027 年经济工作。为什么重要：美伊对峙继续外溢到能源运输与空中摩擦。", meta: "半岛电视台 · 韩联社 · 卫报 · ABC News · 中新网 · 12/8–12/13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Eisenkot announced he formed a government. What happens now?", site: "The Times of Israel", href: "https://www.timesofisrael.com/eisenkot-announced-he-formed-a-government-what-happens-now/" },
              { title: "内塔尼亚胡传统联盟被打破，以色列议会今日表决新政府", site: "澎湃新闻（央视新闻）", href: "https://www.thepaper.cn/newsDetail_forward_34665056" },
              { title: "终结内坦亚胡强人执政 艾森科特任以色列总理", site: "联合早报", href: "https://www.zaobao.com.sg/news/world/story20261211-10140651" },
              { title: "Eisenkot names Ron Prosor ambassador to US", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/12/israeli-pm-eisenkot-names-diplomat-ron-prosor-as-next-ambassador-to-us" },
              { title: "Netanyahu's camp protests at Kaplan", site: "The Jerusalem Post", href: "https://www.jpost.com/israel-news/politics-and-diplomacy/article-917951" },
              { title: "美联储如期加息25个基点", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34661854" },
              { title: "Trump signs 3-month funding stopgap to avoid holiday shutdown", site: "POLITICO", href: "https://www.politico.com/news/2026/12/12/trump-funding-holiday-shutdown-01208508" },
              { title: "Trump signs funding bill to avert government shutdown", site: "CNN", href: "https://www.cnn.com/2026/12/11/politics/government-shutdown-senate-vote" },
              { title: "习近平将赴美国出席二十国集团领导人峰会", site: "新华网", href: "https://www.news.cn/politics/leaders/20261211/b941e01b7a5348dfbb066070dc44667d/c.html" },
              { title: "习近平抵达迈阿密出席 G20 峰会", site: "新华网", href: "http://www.news.cn/politics/leaders/20261214/f53af74a6f334c7aa077f1d8d4bfba32/c.html" },
              { title: "习近平会见科斯塔和冯德莱恩", site: "新华网", href: "https://www.news.cn/world/20261214/f5b57997299a4057adb6d940d7874504/c.html" },
              { title: "中美元首会晤在即 两国 AI 对话据报陷入停滞", site: "联合早报", href: "https://www.zaobao.com.sg/news/china/story20261213-10149029" },
              { title: "Weakened Trump goes to G20 in Florida in search of win", site: "Reuters", href: "https://www.reuters.com/world/us/weakened-trump-goes-g20-florida-search-win-2026-12-13/" },
              { title: "Sachsen-Anhalt: AfD-Kandidat Siegmund ist neuer Ministerpräsident", site: "tagesschau", href: "https://www.tagesschau.de/inland/sachsen-anhalt-siegmund-gewaehlt-100.html" },
              { title: "Von der Leyen rules out third term", site: "POLITICO", href: "https://www.politico.eu/article/von-der-leyen-rules-out-third-term-says-its-time-to-move-on-politico-28/" },
              { title: "Belgium's PM Bart De Wever resigns", site: "BBC", href: "https://www.bbc.co.uk/news/articles/c9772g3v4ng6o" },
              { title: "Puigdemont returns to Spain", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/12/catalan-separatist-puigdemont-returns-to-spain-after-nine-years-of-exile" },
              { title: "Qatar condemns Iran's attacks on gas carrier 'Umm Slal'", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/12/8/qatar-strongly-condemns-irans-attacks-on-gas-carrier-umm" },
              { title: "详讯：朝鲜发射数枚短程弹道导弹", site: "韩联社", href: "https://cn.yna.co.kr/view/ACK20261209004300881" },
              { title: "US House passes fourth war powers resolution", site: "The Guardian", href: "https://www.theguardian.com/us-news/2026/dec/10/us-house-passes-fourth-war-powers-resolution" },
              { title: "Trump says Putin agreed to holiday ceasefire in Ukraine", site: "ABC News", href: "https://abcnews.com/Politics/trump-putin-agreed-holiday-ceasefire-ukraine/story?id=138854291" },
              { title: "伊朗军队宣布击落一架美军 MQ-9 无人机", site: "中新网", href: "https://www.chinanews.com.cn/gj/2026/12-14/10748064.shtml" },
              { title: "中央经济工作会议在北京举行", site: "中国政府网", href: "https://www.gov.cn/yaowen/liebiao/202612/content_7088335.htm" },
              { title: "也值得关注：加拿大与印度宣布完成 CEPA 谈判", site: "pm.gc.ca", href: "https://www.pm.gc.ca/en/news/news-releases/2026/12/12/prime-minister-carney-deepens-partnership-india-across-trade-security" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="本周趋势：地外与月球样本带来生命与水的新证据；颁奖季启动、建筑与展览开放；AI 版权与人格之争进入文化领域">
          <Rows
            rows={[
              { lead: "01", title: "样本里的新证据：贝努小行星的含磷分子，嫦娥六号月壤的水活动痕迹", detail: "发生了什么：12/11 NASA 等团队报告在贝努小行星样本中发现三磷酸根和含磷酯键的有机分子，负责人称此前从未在地外样本中发现；嫦娥六号月壤中发现的纳米级磁铁矿细脉，首次为月球曾有液态水活动提供岩石学证据（12/9 起报道）。同周还有自由电子与光子首次实现量子纠缠（12/10）、埃塞俄比亚 260 万年前大象屠宰现场（12/9）。为什么重要：太阳系早期化学与月球演化的认识被推进。", meta: "NASA · EurekAlert · 南京大学 · 新华社 · ScienceAlert · 12/9–12/11" },
              { lead: "02", title: "颁奖季与建筑：金球奖提名揭晓，阿布扎比古根海姆开放，Anne Carson 领取诺贝尔文学奖", detail: "发生了什么：12/7 第 84 届金球奖提名公布，诺兰《奥德赛》以 9 项领跑；12/10 Anne Carson 在斯德哥尔摩领取 2026 年诺贝尔文学奖；12/11 弗兰克·盖里设计的阿布扎比古根海姆美术馆向公众开放；12/12 第八届海南岛国际电影节闭幕。为什么重要：奥斯卡季风向初步显现，重要文化地标投入使用。", meta: "美联社 · CBC · ArchDaily · 中新网 · 12/7–12/12" },
              { lead: "03", title: "AI 与文化：反对 AI 人格的联署，谷建芬起诉平台，用户担忧依赖", detail: "发生了什么：12/7 近 150 名宗教领袖与学者联署「Against Personhood for AI」；12/11 作曲家谷建芬起诉抖音等平台，其女儿称仅《滚滚长江东逝水》一首就未经授权被使用达 1.7 亿次，部分用于 AI 合成演唱；12/13 Anthropic 调查显示许多用户担心失去独立思考能力。为什么重要：AI 的法律地位、作品使用与人的自主性，成为文化与社会讨论的共同议题。", meta: "National Catholic Register · 澎湃新闻 · Anthropic · 12/7–12/13" },
              { lead: "04", title: "告别：弗兰克·米勒、哈尔·巴伍德、保罗·马丁等相继离世", detail: "发生了什么：编剧、LucasArts 游戏主创哈尔·巴伍德于 12/7 去世，享年 86 岁；《蝙蝠侠：黑暗骑士归来》作者弗兰克·米勒 12/8 报道去世，享年 69 岁；12/13 加拿大前总理保罗·马丁（88 岁）和演员李·梅杰斯（87 岁）去世。为什么重要：漫画、电影游戏跨界创作与政坛的代表人物在同一周离世。", meta: "Deadline · BBC · NPR · 12/8–12/13" },
              { lead: "05", title: "国家公祭日与学术改革", detail: "发生了什么：12/13 是第十三个南京大屠杀死难者国家公祭日，同日「正义昭昭——审判日本战犯专题展」在中国人民抗日战争纪念馆开幕；《学位法》下以实践成果申请学位的改革在试点高校推进，已有 400 余名试点学生以此申请学位。此前 12/8 中国文联十二大、中国作协十一大开幕。为什么重要：历史记忆与人才培养方式同时受到关注。", meta: "新华社 · 中新社 · 中新网 · 12/8–12/13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "NASA's Asteroid Bennu Sample Yields Phosphorous Critical for Life", site: "NASA", href: "https://science.nasa.gov/missions/osiris-rex/asteroid-bennu-sample-phosphourous-critical-for-life/" },
              { title: "Bennu sample reveals life's phosphorus chemistry", site: "EurekAlert", href: "https://www.eurekalert.org/news-releases/1155657" },
              { title: "GCA：嫦娥六号月壤中发现月球液态水活动记录", site: "南京大学", href: "https://es.nju.edu.cn/fc/ad/c22449a851117/page.htm" },
              { title: "Quantum Entanglement Achieved Between a Free Electron And a Photon", site: "ScienceAlert", href: "https://www.sciencealert.com/world-first-quantum-entanglement-achieved-between-a-free-electron-and-a-photon" },
              { title: "Oldest known case of elephant butchery 2.6m years ago", site: "The Guardian", href: "https://www.theguardian.com/science/2026/dec/09/oldest-known-case-elephant-butchery-26m-years-ago-ethiopia-afar" },
              { title: "Here's the full list of 2027 Golden Globes nominees", site: "PBS News（AP）", href: "https://www.pbs.org/newshour/arts/heres-the-full-list-of-nominees-for-the-2027-golden-globes" },
              { title: "Anne Carson accepts Nobel Prize in Literature", site: "CBC", href: "https://www.cbc.ca/news/canada/toronto/anne-carson-receive-nobel-prize-literature-9.7455477" },
              { title: "阿布扎比古根海姆美术馆开放", site: "ArchDaily", href: "https://www.archdaily.com/zh/1190164/fu-lan-ke-star-gai-li-zui-hou-zuo-da-xing-jian-zhu-a-bu-zha-bi-gu-gen-hai-mu-mei-zhu-guan-xiang-gong-zhong-kai-fang" },
              { title: "海南岛国际电影节闭幕", site: "中新网", href: "https://www.chinanews.com.cn/cul/2026/12-12/10747630.shtml" },
              { title: "Archbishops, Catholic Leaders Sign Letter Rejecting 'AI Personhood'", site: "National Catholic Register", href: "https://www.ncregister.com/news/ai-personhood-archbishops-and-catholics-sign-letter" },
              { title: "经典歌曲未经授权被使用，谷建芬起诉抖音", site: "澎湃新闻", href: "https://www.thepaper.cn/newsDetail_forward_34670612" },
              { title: "Anthropic 调查分析", site: "Anthropic", href: "https://institute.anthropic.com/your-thoughts-on-ai/analysis/" },
              { title: "Hal Barwood Dies", site: "Deadline", href: "https://deadline.com/2026/12/hal-barwood-dead-1237245460/" },
              { title: "Batman and Daredevil comic book author Frank Miller dies at 69", site: "BBC", href: "https://www.bbc.co.uk/news/articles/crgj3p5z121eo" },
              { title: "Canada's former Prime Minister Paul Martin dies aged 88", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cwj3kdx61ln8o" },
              { title: "Lee Majors dies", site: "NPR", href: "https://www.npr.org/2026/12/13/nx-s1-105577/lee-majors-six-million-dollar-man-actor-died" },
              { title: "写在第十三个国家公祭日到来之际", site: "新华社", href: "https://app.xinhuanet.com/news/article.html?articleId=2026121238f9b9f1631f44139c65e5e0b41fc3a9" },
              { title: "实践成果申请学位改革", site: "中新网", href: "https://www.chinanews.com.cn/edu/2026/12-13/10747655.shtml" },
              { title: "习近平：在中国文联十二大、中国作协十一大开幕式上的讲话", site: "中国政府网（新华社）", href: "https://www.gov.cn/yaowen/liebiao/202612/content_7088144.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="本周趋势：TGA 成为全年最大曝光节点，国产游戏再获国际奖项；主机供给与光盘政策收紧；行业对 AI 创作的态度分化">
          <Rows
            rows={[
              { lead: "01", title: "TGA 2026：《GTA 6》获年度游戏，两款国产游戏获奖，新作预告扎堆", detail: "发生了什么：北京时间 12/11 上午颁奖，《GTA 6》获年度游戏及多项大奖；《影之刃零》获最佳动作游戏，《燕云十六声》获最佳移动游戏。2K 公布《生化奇兵》全面重制版与新作《BioShock Memento Mori》，《巫师 4》预告发布后不到 24 小时愿望单突破 100 万。此前 12/8 BAFTA 游戏奖长名单中《GTA 6》以 12 项领跑。为什么重要：年度最大曝光节点决定了接下来一年的关注走向，国产游戏连续获奖说明国际认可度在上升。", meta: "Nintendo Life · 北京日报 · Take-Two · IT之家 · 12/8–12/12" },
              { lead: "02", title: "主机与光盘：PS5 缺货到接受翻新机预购，索尼给出光盘订购截止日，Switch 2 领跑黑五周", detail: "发生了什么：12/7 索尼美国官方商店 PS5 新机全部缺货，改为接受翻新机预购；12/9 索尼告知发行商新 PlayStation 游戏光盘的最后订购日期为 2027 年 12 月 1 日；同日 Circana 数据显示 Switch 2 占美国黑五周主机销量 45%，超过 PS5 的 21%。为什么重要：内存与存储成本上升叠加需求，实体光盘退出进入倒计时，主机市场格局在变化。", meta: "Eurogamer · VGC · Kotaku · 12/7–12/9" },
              { lead: "03", title: "资本与平台：腾讯向育碧追加 4.48 亿欧元，Xbox 内部士气下滑", detail: "发生了什么：12/10 腾讯向育碧追加投资 4.48 亿欧元，交易完成后将持有 Vantage Studios 29.56% 股份；暴雪宣布 2027 年不办 BlizzCon（12/7）；泄露的 Xbox 内部调查显示员工对领导层的信心降至 53 分（12/12）。为什么重要：大型发行商的资金与组织调整仍在继续。", meta: "GamesIndustry.biz · Eurogamer · 12/7–12/12" },
              { lead: "04", title: "AI 与创作：披露风波与「由人创造」的表态", detail: "发生了什么：12/7 EA《漫威钢铁侠》Steam 页面称「可能使用了」生成式 AI，随后删掉这段披露；12/12 CD Projekt 称玩家体验的内容将继续「由人创造」，同时在开发 AI 工具。为什么重要：AI 使用的透明度与创作主导权，正成为玩家和厂商共同关注的问题。", meta: "Eurogamer · PC Gamer 转述路透 · 12/7–12/12" },
              { lead: "05", title: "安全与赛事：Source 1 漏洞、《EVE Online》泄露，FURIA 首夺 CS2 Major", detail: "发生了什么：12/8 Valve 关闭《传送门 2》合作匹配，疑与 Source 1 引擎远程代码执行漏洞有关；《EVE Online》确认数据泄露，部分账号的角色与玩家真实身份可被关联（12/11 公告）；12/13 FURIA 在 PGL 新加坡 Major 决赛 3:1 击败 NAVI，队史首夺 Major 冠军。为什么重要：老引擎与在线服务的安全风险暴露，电竞格局出现新冠军。", meta: "Rock Paper Shotgun · EVE Online · HLTV · 12/8–12/13" },
            ]}
          />
          <LinkCards
            links={[
              { title: "The Game Awards GOTY For 2026 Is Grand Theft Auto 6", site: "Nintendo Life", href: "https://www.nintendolife.com/news/2026/12/the-game-awards-goty-for-2026-is-grand-theft-auto-6" },
              { title: "游戏界「奥斯卡」连下两城！两款国产武侠游戏同日登顶", site: "北京日报", href: "http://news.bjd.com.cn/2026/12/11/12063572.shtml" },
              { title: "A New Era of BioShock Begins Now", site: "Take-Two", href: "http://www.take2games.com/ir/news/new-era-bioshock-begins-now" },
              { title: "Witcher 4 million wishlists", site: "Insider Gaming", href: "https://insider-gaming.com/witcher-4-million-wishlists-lady-gaga-reveal/" },
              { title: "GTA 6 leads BAFTA Games Awards 2027 longlist", site: "VGC", href: "https://www.videogameschronicle.com/news/gta-6-leads-bafta-games-awards-2027-longlist-with-12-nominations/" },
              { title: "PlayStation 5 console stock is seemingly so low that Sony is taking pre-orders on refurbished consoles", site: "Eurogamer", href: "https://www.eurogamer.net/playstation-5-refurbished-pre-orders-sony-direct-store" },
              { title: "Sony gives game publishers their final deadline date for ordering new PlayStation game discs", site: "VGC", href: "https://www.videogameschronicle.com/news/sony-gives-game-publishers-their-final-deadline-date-for-ordering-new-playstation-game-discs/" },
              { title: "Switch 2 Takes The Black Friday Crown From PS5", site: "Kotaku", href: "https://kotaku.com/switch-2-takes-the-black-friday-crown-from-ps5-2001006745" },
              { title: "Tencent invests additional €448m in Ubisoft", site: "GamesIndustry.biz", href: "https://www.gamesindustry.biz/tencent-invests-additional-448m-in-ubisoft-of-which-350m-is-in-subsidiary-vantage-studios" },
              { title: "No BlizzCon in 2027, Blizzard reveals", site: "Eurogamer", href: "https://www.eurogamer.net/no-blizzcon-in-2027-but-2028-dates-announced-blizzard" },
              { title: "Xbox internal survey", site: "Eurogamer", href: "https://www.eurogamer.net/xbox-internal-signals-survey-belonging-leadership-confidence" },
              { title: "Gen-AI \"may have been used\" in EA's Iron Man", site: "Eurogamer", href: "https://www.eurogamer.net/gen-ai-may-have-been-used-ea-iron-man" },
              { title: "CD Projekt says content will continue to be created by people", site: "PC Gamer", href: "https://www.pcgamer.com/games/the-witcher/cd-projekt-says-everything-you-experience-in-its-games-will-continue-to-be-created-by-people-though-it-is-working-on-ai-tools-for-development/" },
              { title: "Portal 2 co-op disabled amid Source 1 exploit", site: "Rock Paper Shotgun", href: "https://www.rockpapershotgun.com/portal-2-and-other-multiplayer-source-1-games-affected-by-remote-code-execution-exploit-with-portal-2s-co-op-disabled-entirely-for-now" },
              { title: "EVE Online 安全事件公告", site: "EVE Online", href: "https://www.eveonline.com/news/view/important-eve-online-security-update-11-december-2026" },
              { title: "FURIA crowned PGL Major Singapore champions", site: "HLTV", href: "https://www.hltv.org/news/46243/furia-crowned-pgl-major-singapore-champions-with-3-1-victory-over-navi" },
            ]}
          />
        </Section>
      ) : null}

      {show("infra") ? (
        <Section heading="AI Infra 链路回顾" id="infra" caption="本周七期 AI每日一学（12/7–12/13 日报）：两条线——训练与集群的底座（FP8、集群网络），以及推理服务从调度到 KV 再到 kernel 的一整段">
          <Callout lead="一句话串起来" tone="info">
            本周先补训练侧的数值格式（FP8）和所有分布式通信的底座（GPU 集群网络）；随后四期沿着一次推理请求往下走：调度器怎么组批（Chunked Prefill），历史 KV 怎么压缩（MLA）、放不下时怎么放到 SSD（分层卸载），最后到 GPU 上真正干活的两类 kernel（Flash-Decoding 注意力、Grouped GEMM 专家计算）。它们共同回答一个问题：在显存和带宽有限的情况下，怎样让 GPU 少等、少搬、算得满。
          </Callout>
          <Segmented<InfraView>
            value={infraView}
            onChange={setInfraView}
            options={[
              { value: "map", label: "全景" },
              { value: "d07", label: "7 FP8" },
              { value: "d08", label: "8 集群网络" },
              { value: "d09", label: "9 SSD 卸载" },
              { value: "d10", label: "10 分块预填充" },
              { value: "d11", label: "11 Flash-Decoding" },
              { value: "d12", label: "12 MLA" },
              { value: "d13", label: "13 Grouped GEMM" },
            ]}
          />
          {renderInfraMap(theme, infraView)}
          <Text>{INFRA_CAPTION[infraView]}</Text>
          <Table
            columns={["日期", "主题", "在栈中的位置", "核心瓶颈", "关键手段", "工程权衡"]}
            rows={[
              ["12/7", "FP8 混合精度训练", "GPU kernel · 数值格式", "8 位动态范围小，离群值压掉小数值", "分块缩放；每 128 元素 FP32 累加；主权重保持高精度", "收益只来自大 GEMM；需与 BF16 基线长程对比"],
              ["12/8", "GPU 集群网络", "集群网络 · scale-up / scale-out", "节点间带宽比 NVLink 低近一个数量级", "TP/EP 放 NVLink 域内；rail 对齐；按拓扑分配 rank", "跨 rail、跨区多跳；以太网需处理拥塞与负载不均"],
              ["12/9", "KV Cache 的 SSD 分层卸载", "推理 · KV 管理层 · 存储层级", "远端 SSD 小随机读慢；索引器本身成瓶颈", "SSD 池 + 训练进模型的两层前瞻预取", "提前选择需额外训练；预取不准会补读"],
              ["12/10", "Chunked Prefill", "推理 · 调度器", "长 Prefill 阻塞正在生成的 Decode", "每轮 token 预算，Decode 优先，Prefill 切块", "块越小，历史 KV 重复读取越多"],
              ["12/11", "Flash-Decoding", "推理 · 注意力 kernel", "Decode 单查询 token，长上下文占不满 GPU", "沿 KV 切段并行，LSE 加权归并", "多一次归并 kernel 与中间缓冲"],
              ["12/12", "MLA 与 KV Cache 压缩", "推理 · KV 管理层 · 注意力结构", "KV 随上下文与并发增长，挤占显存与带宽", "联合压缩为共享潜向量 + 位置键；权重吸收", "需模型结构支持；Prefill 与 Decode 走不同路径"],
              ["12/13", "Grouped GEMM 与专家计算", "推理 · MoE 专家计算 kernel", "每专家 token 少，小 GEMM 启动多、吃不满", "按专家排序 + 块对齐，一次启动算完所有专家", "padding 行白算；排序与重排有开销"],
            ]}
          />
          <Steps
            steps={[
              { title: "先补底座：算得省、连得快", detail: "12/7 FP8 用位宽换算力与带宽；12/8 集群网络决定并行通信走 NVLink 还是节点间网络。两者都服务于训练，也都影响推理部署。" },
              { title: "进入推理服务：先排好队", detail: "12/10 Chunked Prefill 在调度器层面决定每轮算哪些 token，避免长提示拖慢正在生成的请求。" },
              { title: "再管好历史：压小、放远、提前取", detail: "12/12 MLA 从模型结构上压缩 KV；12/9 SSD 分层卸载把放不下的历史放到更便宜的存储，并用前瞻预取按时取回。" },
              { title: "最后落到 kernel：把 GPU 用满", detail: "12/11 Flash-Decoding 让长上下文 Decode 的注意力并行起来；12/13 Grouped GEMM 让 MoE 的专家计算一次启动完成。下一期 12/14 讲 3D 并行与 Rank 映射，回到训练并行与网络拓扑的交界。" },
            ]}
          />
          <LinkCards links={DAILY} />
        </Section>
      ) : null}

      {show("glossary") ? (
        <Section heading="本周专业名词讲解表" id="glossary" caption="按「术语、通俗解释、作用或关联」集中说明本周新闻和课程里出现的关键说法，可按类别筛选">
          <Segmented<GlossCat> value={glossCat} onChange={setGlossCat} options={GLOSS_OPTIONS} />
          <Table columns={["术语", "通俗解释", "作用或关联"]} rows={glossRows.map((row) => [row.term, row.meaning, row.why])} />
        </Section>
      ) : null}

      <BackToTop />
    </Page>
  );
}
