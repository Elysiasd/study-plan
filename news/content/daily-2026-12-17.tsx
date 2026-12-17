import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Bars, ProsCons,
  useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Mode = "tp" | "dp";
type Gather = "sum" | "max";
type Dist = "uneven" | "uniform" | "skew";
type GlossCat = "all" | "learn" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };
type NewsItem = { title: string; detail: string; meta: string };
type Link = { title: string; href: string; site: string };

// ---------------- 新闻 ----------------
const AI: NewsItem[] = [
  { title: "谷歌 DeepMind 发布前沿网络安全模型 Gemini Titanium，仅向经审查的合作方开放", detail: "Titanium 面向网络防御，覆盖漏洞发现与修补、渗透测试、安全运营，目前只通过新设的 Fairwind Beacon 层级向经过额外审查的合作方提供。谷歌称，Chrome 安全团队用 CodeMender 智能体测试时，Titanium 发现的已验证漏洞是同类竞品模型的 5 倍，含 140 个此前未知的漏洞。为什么重要：头部实验室开始把高能力安全模型做成定向准入的产品。", meta: "Google 官方博客 · CNBC · 2026-12-16" },
  { title: "谷歌发布 Gemini Live 1 与首款全双工模型 Gemini Live Duplex 1", detail: "Duplex 1 能同时看、听、说，不必等对方说完，会给出「嗯」「对」之类的倾听反馈，也能主动插话；Live 1 面向生产环境的语音智能体，支持 70 多种语言。谷歌称 Duplex 1 在 Artificial Analysis 语音对话指数上首发即排名第一。为什么重要：实时语音从「轮流说话」走向「共享话语权」。", meta: "Google 官方博客 · IT之家 · 2026-12-16" },
  { title: "美国四个州起诉 OpenAI、Anthropic、谷歌等九家中美 AI 公司，要求暂停「高风险 AI」的训练与发布", detail: "罗德岛、肯塔基、新墨西哥、新罕布什尔四州总检察长（两党）在联邦法院起诉，被告还包括 Meta、SpaceX 以及阿里巴巴、DeepSeek、月之暗面、Z.ai。诉状要求在独立专家确认「合理安全」前停止训练和发布高风险 AI，并把至少 10% 的算力用于安全研究。为什么重要：州政府绕开尚未出台的联邦立法，用既有法律约束前沿 AI，且把中国公司列为被告。", meta: "BBC · NPR · 2026-12-16" },
  { title: "谷歌同意向 FTC 支付 10 亿美元和解，学校和家长可以关闭搜索中的 AI 功能", detail: "FTC 指控谷歌在未充分告知、未取得同意的情况下，默认给 13 岁以下儿童开启 Gemini 及搜索 AI 功能，违反 COPPA；BBC 称这是 FTC 依据该法开出的最大罚单。谷歌表示未来几个月全球 K-12 学校和家长可选不含 AI Overviews、AI Mode、Lens 的搜索版本。为什么重要：谷歌 11 月曾表示禁用 AI 的学校不能再用其搜索，这次等于撤回该立场。", meta: "BBC · NPR/AP · 2026-12-17" },
  { title: "字节火山引擎 FORCE 大会：披露大模型业务 ARR 超 500 亿元，发布 Seedance 2.6 等模型", detail: "火山引擎总裁谭待披露，截至 11 月底字节大模型业务 ARR 超过 500 亿元，豆包大模型日均 Token 调用量突破 400 万亿、同比增长 6 倍；大会发布视频生成模型 Seedance 2.6、3D 生成模型 Seed3D 3.0 等。为什么重要：这组数据是国内大模型商业化和调用规模的一个参照。", meta: "投资界 · 华尔街见闻（转载）· 2026-12-16" },
];
const AI_LINKS: Link[] = [
  { title: "Gemini Titanium：前沿网络防御模型", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-titanium-frontier-cyber-defense/", site: "Google" },
  { title: "Google launches Gemini AI model for cybersecurity", href: "https://www.cnbc.com/2026/12/16/google-gemini-titanium-cybersecurity-ai-wiz.html", site: "CNBC" },
  { title: "Gemini Live Duplex 1", href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1/", site: "Google" },
  { title: "谷歌发布 Gemini Live Duplex 1（IT之家）", href: "https://www.ithome.com/1/043/187.htm", site: "IT之家" },
  { title: "Four US states sue AI companies over safety concerns", href: "https://www.bbc.co.uk/news/articles/c3pw4glkp202o", site: "BBC" },
  { title: "State lawsuits on AI safety", href: "https://www.npr.org/2026/12/16/nx-s1-6080100/state-lawsuits-ai-safety-openai-anthropic", site: "NPR" },
  { title: "Google settlement on children's AI features", href: "https://www.bbc.co.uk/news/articles/cr782p8756ggo", site: "BBC" },
  { title: "Google says it will let schools turn off its AI features", href: "https://www.npr.org/2026/12/16/nx-s1-6081681/google-says-it-will-let-schools-turn-off-its-ai-features", site: "NPR" },
  { title: "火山引擎 FORCE 大会报道", href: "https://news.pedaily.cn/202612/573282.shtml", site: "投资界" },
];

const TECH: NewsItem[] = [
  { title: "三星把得州芯片投资提高到最多 1330 亿美元，新建三座晶圆厂；台积电确认在得州投资 226 亿美元", detail: "三星 12 月 16 日（美国时间）宣布，得州投资承诺从 370 多亿美元提高到最多 1330 亿美元，其中约 750 亿美元用于在泰勒新建三座晶圆厂，生产 2 纳米及更先进制程。同一天台积电确认在得州布拉索斯县投资 226 亿美元建厂，规划生产 2 纳米芯片。为什么重要：两大先进制程厂商同日加码，美国本土先进芯片制造进一步向得州集中。", meta: "CNBC · 韩联社 · 2026-12-16" },
  { title: "苹果与美光签下 85 亿美元协议，采购美国制造的内存", detail: "由美光在弗吉尼亚工厂为苹果的蜂窝基带生产专用内存，预计 2028 年开始生产，可提供 3100 多个岗位；消息公布后美光股价上涨超过 8%。为什么重要：这笔交易针对基带用的专用内存，而不是目前最紧缺的主内存。", meta: "CNBC · Tom's Hardware · 2026-12-16" },
  { title: "路透：SpaceX 正与博通合作自研 AI 芯片", detail: "路透援引两名知情人士称，SpaceX 正与博通合作开发 AI 芯片以减少对英伟达的依赖，计划交由台积电代工；一人称最早可能 2028 年年中投产，两人都说设计可能要到 2029 年才能交付制造，项目仍处早期。为什么重要：本月 SpaceX 刚敲定最多 513 亿美元的英伟达 Vera Rubin 租赁协议，自研意味着大型 AI 买家继续分散供应来源。", meta: "Reuters（经 AOL 转载）· IT之家 · 2026-12-16" },
  { title: "澳大利亚零售巨头 Woolworths 称遭黑客攻击的线上服务要到明年才能恢复", detail: "Woolworths 表示，上周遭「犯罪性网络攻击」后，面向顾客的网站以及协调全国供应商配送的系统要到新年后才分阶段恢复；实体店全部营业，但部分门店缺货。BBC 援引安全公司统计称，澳大利亚本月已有约 50 家机构遭遇网络事件。为什么重要：零售供应链成为网络攻击的集中目标。", meta: "BBC · IT之家 · 2026-12-16" },
  { title: "Redis 披露开发系统遭入侵：攻击者取走 26 个客户数据库的 8.4 MB 备份", detail: "Redis 称，12 月 14 日攻击者利用被盗的 GitHub 令牌向其公开和内部仓库加入恶意工作流，导致少量凭据泄露，并取走从第三方渠道购买的 26 个入门级数据库、共 8.4 MB 备份；目前没有确认官方软件包或容器镜像被篡改。Redis 随后更换了开源 Redis 的签名密钥。为什么重要：开发与构建系统的供应链安全再次成为焦点。", meta: "Redis 官方博客 · 2026-12-16" },
];
const TECH_LINKS: Link[] = [
  { title: "Samsung Texas chip fab expansion", href: "https://www.cnbc.com/2026/12/16/samsung-texas-chip-fab-expansion.html", site: "CNBC" },
  { title: "TSMC's $22 billion Texas expansion", href: "https://www.cnbc.com/2026/12/16/abbott-cements-legacy-with-tsmcs-22-billion-texas-expansion-plan.html", site: "CNBC" },
  { title: "Samsung Texas investment (Yonhap)", href: "https://en.yna.co.kr/view/AEN20261217000351315", site: "韩联社" },
  { title: "Apple, Micron $8.5 billion memory deal", href: "https://www.cnbc.com/2026/12/16/apple-micron-memory-deal.html", site: "CNBC" },
  { title: "Apple to procure American-made memory from Micron", href: "https://www.tomshardware.com/pc-components/dram/apple-to-procure-american-made-memory-from-micron-starting-in-2028-and-beyond-2030-companies-announce-usd8-5-billion-deal", site: "Tom's Hardware" },
  { title: "Exclusive: SpaceX developing in-house AI chip", href: "https://www.aol.com/articles/exclusive-spacex-developing-house-ai-210541000.html", site: "Reuters / AOL" },
  { title: "SpaceX 与博通合作自研 AI 芯片（IT之家）", href: "https://www.ithome.com/1/043/190.htm", site: "IT之家" },
  { title: "Woolworths cyber attack", href: "https://www.bbc.co.uk/news/articles/c804w0xqr0dqo", site: "BBC" },
  { title: "Security incident affecting Redis development systems", href: "https://redis.io/blog/security-incident-redis-development-systems-122026/", site: "Redis" },
];

const POL: NewsItem[] = [
  { title: "欧盟与印度在布鲁塞尔正式签署自由贸易协定", detail: "谈判 2007 年启动、2013 年一度停滞、2022 年重启，今年 1 月完成谈判。协定覆盖约 20 亿人口、约占全球 GDP 的 25%；印度工商部长戈亚尔称，按出口额计 99.5% 的印度对欧出口将获得优惠准入。协定仍需欧洲议会批准，预计 2027 年上半年表决。为什么重要：在美国关税压力下，两大经济体加速贸易多元化。", meta: "POLITICO · The Tribune · DW · 2026-12-16" },
  { title: "以色列炮击叙利亚南部联合国哨所，4 名尼泊尔维和人员遇难", detail: "联合国方面确认，戈兰高地、黑门山一带的联合国脱离接触观察员部队（UNDOF）阵地遭以色列炮火击中，4 名尼泊尔籍维和人员死亡、多人受伤。以军称这是「误击」，已表示遗憾并将调查；尼泊尔外交部称其为「令人发指的攻击」。为什么重要：这是以色列在叙南部设立「安全区」以来造成联合国人员死亡的严重事件。", meta: "BBC · DW · 2026-12-17" },
  { title: "后续：俄乌第二天继续交换战俘，两天合计释放 2000 多人", detail: "美联社报道，周三双方各交换 502 名战俘，两天合计释放 2000 多人；美国特使威特科夫和库什纳到白俄罗斯边境口岸见证。俄罗斯驻白俄罗斯大使称双方计划年底前再交换 700 名士兵。为什么重要：交换仍在推进，但美联社指出领土等核心和平议题仍未解决。", meta: "AP/PBS · 中国新闻网 · 2026-12-16" },
  { title: "朝鲜向黄海方向发射多枚近程弹道导弹，为今年以来第 21 次", detail: "韩国联合参谋本部称，12 月 16 日下午 4 时 20 分许，朝鲜从平安北道定州一带向半岛西部海域发射包括近程弹道导弹在内的多枚飞行器。韩联社称这是 10 日之后时隔 6 天再次发射，发射发生在韩国总统李在明将于当地时间 18 日与特朗普会谈之前。", meta: "韩联社 · The Defense News · 2026-12-16" },
  { title: "美国参议院通过禁止中国汽车在美销售、进口和生产的法案", detail: "参议院 12 月 16 日晚（美国时间）通过《2026 年联网汽车安全法》，禁止与中国等「外国对手」相关的联网汽车进入美国。众议院版本包含至少持续到 2042 年的禁令，参议院版本加入了一项内容尚不清楚的修正案，预计退回众议院重新表决。为什么重要：CNBC 指出众议院版本的持股比例门槛可能影响中国持股接近 20% 的奔驰。", meta: "CNBC · 南华早报 · 2026-12-17" },
];
const POL_LINKS: Link[] = [
  { title: "EU and India sign landmark trade deal", href: "https://www.politico.eu/article/eu-india-sign-landmark-trade-deal/", site: "POLITICO" },
  { title: "India, EU seal trade deal after 19 years", href: "https://www.tribuneindia.com/news/business/india-eu-seal-mother-of-all-trade-deals-after-19-years-of-negotiations/", site: "The Tribune" },
  { title: "Israeli strike on UN post in Syria", href: "https://www.bbc.co.uk/news/articles/c6j9mkke711no", site: "BBC" },
  { title: "UN peacekeepers from Nepal killed in Israeli strike", href: "https://www.dw.com/en/several-un-peacekeepers-from-nepal-killed-in-israeli-strike-in-syria/a-80243384", site: "DW" },
  { title: "Russia and Ukraine conduct biggest prisoner swap", href: "https://www.pbs.org/newshour/world/russia-and-ukraine-conduct-their-biggest-prisoner-swap-of-the-war-as-us-envoys-watch", site: "PBS / AP" },
  { title: "俄乌两天交换 2004 名被俘军人", href: "https://www.chinanews.com.cn/gj/2026/12-17/10750071.shtml", site: "中国新闻网" },
  { title: "朝鲜向西部海域发射弹道导弹", href: "https://cn.yna.co.kr/view/ACK20261216003900881", site: "韩联社" },
  { title: "Senate passes Chinese connected vehicle ban", href: "https://www.cnbc.com/2026/12/16/connected-vehicle-security-act-china-cars.html", site: "CNBC" },
  { title: "US Senate passes Chinese car ban", href: "https://www.scmp.com/news/china/diplomacy/article/3378388/us-senate-passes-chinese-car-ban-through-least-2042", site: "南华早报" },
];

const CUL: NewsItem[] = [
  { title: "《复仇者联盟 5：毁灭之日》中国内地上映，票房火爆但口碑创系列新低", detail: "影片北京时间 12 月 16 日在中国内地上映，比北美（12 月 18 日）早两天。每日经济新闻援引数据称，半天票房超过 2 亿元，排片占比 74.9%，观影人次超过 410 万；IT之家报道豆瓣开分 6.3，暂列系列最低。为什么重要：票房与口碑明显背离，系列 IP 号召力仍在，但评价分化。", meta: "每日经济新闻 · IT之家 · 2026-12-16" },
  { title: "中科院植物所团队解析光系统超大复合体结构，揭示光合「能量溢出」机制，成果发表于《自然》", detail: "韩广业团队与合作者用冷冻电镜解析了嗜热蓝藻、莱茵衣藻和挪威云杉中 PSI–PSII 超大复合体的结构，系统揭示从原核到真核光合生物中两个光系统的多样性组装机制，并阐明两者之间潜在的激发能溢出传递途径。为什么重要：研究有望为提高作物光能利用效率提供理论依据。", meta: "中国新闻网 · EurekAlert! · 2026-12-17" },
  { title: "天文学家发现几乎不含重元素的星系 UMP-DLA-1，为研究第一代恒星提供样本", detail: "海德堡大学和马普天文研究所的研究者用智利的 Gemini South 望远镜发现该星系，主要由氢和氦组成，几乎没有氧、碳、铁等重元素；研究者称此前并不认为在这个宇宙时期还存在如此「原始」的星系。成果发表于《自然》。", meta: "BBC · 2026-12-17" },
  { title: "德国调查报道质疑《雾海上的旅人》是否出自弗里德里希之手", detail: "Artforum 援引报道，德国公共广播电台 Deutschlandfunk 的播客发布调查，指出这幅名作没有签名和日期，1938 年之前的流传记录存在约 120 年空白，1947 年曾以弗里德里希友人卡鲁斯的名义展出。汉堡美术馆否认，称画中颜料与弗里德里希其他作品一致。为什么重要：作者归属一旦动摇，将影响对这件浪漫主义标志性作品的艺术史判断。", meta: "Artforum · 2026-12-16" },
  { title: "后续：印度西孟加拉邦煤矿爆炸遇难人数升至 18 人，约 40 名矿工仍被困", detail: "新华社援引印度媒体 16 日报道，13 日晚发生的爆炸已造成 18 人遇难，另有约 40 名矿工被困井下超过 60 小时；85 名印度陆军人员 15 日晚抵达协助救援。井下有毒及易燃易爆气体积聚、通道受阻，救援仍然困难。", meta: "新华网 · DW · 2026-12-16" },
];
const CUL_LINKS: Link[] = [
  { title: "《复联 5》内地票房报道", href: "https://www.mrjjxw.com/articles/2026-12-16/4679756.html", site: "每日经济新闻" },
  { title: "《复联 5》豆瓣开分报道", href: "https://www.ithome.com/1/043/091.htm", site: "IT之家" },
  { title: "中科院团队解析光系统超大复合体", href: "https://www.chinanews.com.cn/gn/2026/12-17/10750063.shtml", site: "中国新闻网" },
  { title: "原始星系 UMP-DLA-1", href: "https://www.bbc.co.uk/news/articles/c8p3v0l3v1zko", site: "BBC" },
  { title: "Friedrich authorship called into question", href: "https://www.artforum.com/news/caspar-david-friedrich-authorship-called-into-question-1234766000", site: "Artforum" },
  { title: "西孟加拉邦煤矿爆炸救援", href: "https://app.xinhuanet.com/news/article.html?articleId=20261216b1a8422b634a49c995625967286a1c72", site: "新华网" },
];

const GAMES: NewsItem[] = [
  { title: "沙特 PIF 将 EA 并入 Savvy Games，成立 Savvy Entertainment，EA CEO 安德鲁·威尔逊兼任新公司 CEO", detail: "新平台整合 Savvy Games 和 Electronic Arts，EA 将与 Scopely（旗下有《Pokémon Go》开发商 Niantic）和电竞公司 ESL FaceIt Group 同属这一平台。PIF 牵头的财团今年 8 月完成了对 EA 的收购。为什么重要：全球最大的游戏资产整合之一，沙特资本在游戏产业的版图进一步集中。", meta: "GamesIndustry.biz · IT之家 · Eurogamer · 2026-12-16" },
  { title: "《Squadron 42》定档 2027 年 6 月 30 日发售", detail: "《星际公民》的单人战役《Squadron 42》随 2012 年的众筹一起公布，PC Gamer 称最近一次延期是在 2026 年 8 月，目的是避开《GTA 6》；《星际公民》本身仍处于 alpha 测试阶段。", meta: "PC Gamer · Eurogamer · 2026-12-16" },
  { title: "卡普空《Pragmata》累计销量突破 300 万份", detail: "2026 年 4 月发售的全新 IP 动作冒险游戏《Pragmata》，发售一天后销量即突破 100 万份；该作在今年 TGA 获两项提名，均输给《GTA 6》。为什么重要：没有系列背书的全新 IP 卖到这个量级，说明原创作品仍有市场空间。", meta: "Eurogamer · PC Gamer · 2026-12-16" },
  { title: "Halo Studios 负责人 Pierre Hintze 离职，前 Bungie 创意负责人 CJ Cowan 加入接手《光环》的新工作室", detail: "IGN 援引 Variety 报道，Hintze 已离开公司，将由 Damon Conn 和 Angela Hession 接替。微软此前已把《光环》IP 交给动视旗下新工作室 Methodical Games，曾参与多部《光环》作品的 CJ Cowan 加入该工作室担任叙事设计总监。离职原因未公布。", meta: "IGN · PC Gamer · 2026-12-16" },
  { title: "欧盟新版国家援助规则首次明确覆盖游戏，成员国资助工作室无需再事先报批", detail: "欧盟委员会通过新的《集体豁免条例》（GBER），自 2027 年 1 月 1 日起适用。欧洲游戏开发者联合会表示欢迎，但「深感失望」的是，游戏类文化资助计划每个计划每年上限为 2200 万欧元，电影等视听作品为 8250 万欧元，制作援助比例仍限制在 50%。", meta: "GamesIndustry.biz · 2026-12-16" },
];
const GAME_LINKS: Link[] = [
  { title: "Electronic Arts to become part of Savvy Entertainment", href: "https://www.gamesindustry.biz/electronic-arts-to-become-part-of-savvy-entertainment", site: "GamesIndustry.biz" },
  { title: "EA joins Savvy Entertainment (Eurogamer)", href: "https://www.eurogamer.net/saudi-arabia-public-investment-fund-savvy-games-group-ea-merger", site: "Eurogamer" },
  { title: "Squadron 42 set to launch in June 2027", href: "https://www.pcgamer.com/games/sim/squadron-42-star-citizens-singleplayer-campaign-is-finally-set-to-launch-in-june-2027-15-years-after-it-was-announced/", site: "PC Gamer" },
  { title: "Pragmata sold over 3 million", href: "https://www.eurogamer.net/pragmata-sold-over-3-million-capcom", site: "Eurogamer" },
  { title: "Halo Studios boss Pierre Hintze exits", href: "https://www.ign.com/articles/halo-studios-boss-pierre-hintze-exits-developer-amidst-franchise-shake-ups", site: "IGN" },
  { title: "Methodical Games brings back CJ Cowan", href: "https://www.pcgamer.com/games/halo/activisions-new-halo-studio-brings-back-an-old-halo-veteran-to-help-shape-the-next-halo-game/", site: "PC Gamer" },
  { title: "EU state aid rules now cover games", href: "https://www.gamesindustry.biz/eu-state-aid-rules-now-cover-games-letting-member-states-fund-studios-without-commission-sign-off", site: "GamesIndustry.biz" },
];

// ---------------- 每日一学：DP Attention ----------------
const N_GPU = 8;
const DP_LOAD: number[] = [40, 28, 36, 20, 44, 24, 32, 32]; // 各副本请求数（示意），均值 32
const AVG_LOAD = DP_LOAD.reduce((a, b) => a + b, 0) / DP_LOAD.length;
const MB_PER_REQ = 70.272 * 4096 / 1e6; // 约 288 MB：4K 上下文的 MLA KV，按 DeepSeek-V3 配置推算
const TP_PER_GPU_MB = AVG_LOAD * N_GPU * MB_PER_REQ; // TP 下每张卡存全部请求
const TP_TOTAL_GB = (TP_PER_GPU_MB * N_GPU) / 1000;

const DISTS: Record<Dist, number[]> = {
  uneven: [8, 3, 5, 0],
  uniform: [8, 8, 8, 8],
  skew: [64, 2, 2, 2],
};
const DIST_LABEL: Record<Dist, string> = {
  uneven: "不均且有空闲副本 [8, 3, 5, 0]",
  uniform: "均匀 [8, 8, 8, 8]",
  skew: "一个长 prefill [64, 2, 2, 2]",
};

function repColor(theme: Theme, i: number) {
  const c = theme.dataviz.categorical;
  return c[i % c.length];
}

function GpuLayout({ mode }: { mode: Mode }) {
  const theme = useGrokTheme();
  const W = 1040, H = 392;
  const x0 = 96, gw = 112, gap = 6;
  const gx = (i: number) => x0 + i * (gw + gap);
  const font = theme.font.family;
  const c = theme.dataviz.categorical;
  const stages = [
    { y: 40, label: "注意力" },
    { y: 150, label: mode === "dp" ? "DP gather" : "AllReduce" },
    { y: 214, label: "FFN / MoE" },
    { y: 278, label: mode === "dp" ? "DP scatter" : "AllReduce" },
    { y: 342, label: "下一层注意力" },
  ];
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" role="img" aria-label="一层 Transformer 中 TP 与 DP Attention 的布局对比">
      {stages.map((s) => (
        <text key={s.label + s.y} x={86} y={s.y + 18} textAnchor="end" fontFamily={font} fontSize={13} fill={theme.text.secondary}>{s.label}</text>
      ))}
      {Array.from({ length: N_GPU }).map((_, i) => {
        const x = gx(i);
        const load = mode === "tp" ? AVG_LOAD * N_GPU : DP_LOAD[i];
        const kvMB = mode === "tp" ? TP_PER_GPU_MB : DP_LOAD[i] * MB_PER_REQ;
        const barW = (gw - 16) * (kvMB / TP_PER_GPU_MB);
        return (
          <g key={i}>
            <text x={x + gw / 2} y={28} textAnchor="middle" fontFamily={font} fontSize={13} fill={theme.text.primary}>{"GPU " + i}</text>
            <rect x={x} y={40} width={gw} height={106} rx={8} fill="none" stroke={theme.border.default} />
            {mode === "tp" ? (
              <g>
                {Array.from({ length: 8 }).map((_, k) => (
                  <rect key={k} x={x + 8 + k * 12} y={50} width={9} height={22} rx={2} fill={repColor(theme, k)} opacity={0.85} />
                ))}
                <text x={x + gw / 2} y={88} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.secondary}>同一批 256 个请求</text>
              </g>
            ) : (
              <g>
                <rect x={x + 8} y={50} width={gw - 16} height={22} rx={3} fill={repColor(theme, i)} opacity={0.85} />
                <text x={x + gw / 2} y={88} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.secondary}>{"副本 " + i + "：" + DP_LOAD[i] + " 个请求"}</text>
              </g>
            )}
            <rect x={x + 8} y={98} width={gw - 16} height={10} rx={2} fill={theme.border.default} />
            <rect x={x + 8} y={98} width={Math.max(barW, 1)} height={10} rx={2} fill={mode === "tp" ? theme.dataviz.singleSeriesRest : c[0]} />
            <text x={x + gw / 2} y={126} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.secondary}>
              {mode === "tp" ? "KV 复制 ×8" : "只存本副本 KV"}
            </text>
            <text x={x + gw / 2} y={142 - 4} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.tertiary}>{Math.round(kvMB / 1000 * 10) / 10 + " GB"}</text>
            <line x1={x + gw / 2} y1={146} x2={x + gw / 2} y2={150} stroke={theme.text.tertiary} strokeWidth={1} />
            <rect x={x} y={214} width={gw} height={50} rx={8} fill={mode === "tp" ? "none" : repColor(theme, i)} fillOpacity={mode === "tp" ? 0 : 0.18} stroke={theme.border.default} />
            <text x={x + gw / 2} y={236} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.secondary}>{mode === "tp" ? "权重按 TP 切开" : "各卡都有全部 token"}</text>
            <text x={x + gw / 2} y={252} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.tertiary}>{mode === "tp" ? "同一批请求" : "全局布局"}</text>
            <rect x={x} y={342} width={gw} height={36} rx={8} fill="none" stroke={theme.border.default} />
            <text x={x + gw / 2} y={364} textAnchor="middle" fontFamily={font} fontSize={11} fill={theme.text.secondary}>{mode === "tp" ? "TP 布局" : "回到 DP 布局"}</text>
          </g>
        );
      })}
      {/* 中间通信条 */}
      {mode === "dp" ? (
        <g>
          <rect x={x0} y={150} width={gx(7) + gw - x0} height={44} rx={6} fill="none" stroke={theme.border.default} />
          {DP_LOAD.map((n, i) => {
            const total = DP_LOAD.reduce((a, b) => a + b, 0);
            const before = DP_LOAD.slice(0, i).reduce((a, b) => a + b, 0);
            const full = gx(7) + gw - x0;
            return (
              <g key={i}>
                <rect x={x0 + (before / total) * full + 1} y={153} width={(n / total) * full - 2} height={38} rx={3} fill={repColor(theme, i)} opacity={0.85} />
                <text x={x0 + ((before + n / 2) / total) * full} y={177} textAnchor="middle" fontFamily={font} fontSize={12} fill={theme.text.onColor}>{String(n)}</text>
              </g>
            );
          })}
        </g>
      ) : (
        <g>
          <rect x={x0} y={150} width={gx(7) + gw - x0} height={44} rx={6} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
          <text x={(x0 + gx(7) + gw) / 2} y={177} textAnchor="middle" fontFamily={font} fontSize={12} fill={theme.text.secondary}>各卡持有部分结果，AllReduce 求和合并（没有按请求拼接）</text>
        </g>
      )}
      <rect x={x0} y={278} width={gx(7) + gw - x0} height={44} rx={6} fill="none" stroke={theme.border.default} strokeDasharray={mode === "dp" ? undefined : "4 3"} />
      <text x={(x0 + gx(7) + gw) / 2} y={305} textAnchor="middle" fontFamily={font} fontSize={12} fill={theme.text.secondary}>
        {mode === "dp" ? "scatter：每张卡只取回属于本副本的那一段，进入下一层注意力" : "FFN 之后再做一次 TP AllReduce"}
      </text>
    </svg>
  );
}

function GatherBuffers({ dist, gather }: { dist: Dist; gather: Gather }) {
  const theme = useGrokTheme();
  const n = DISTS[dist];
  const D = n.length;
  const sum = n.reduce((a, b) => a + b, 0);
  const mx = Math.max(...n);
  const rows = gather === "sum" ? sum : D * mx;
  const W = 1040;
  const slot = Math.min(28, 900 / Math.max(rows, 1));
  const x0 = 120;
  const rowH = 30;
  const font = theme.font.family;
  const H = 60 + D * (gather === "max" ? rowH + 6 : 0) + rowH + 70;
  const starts: number[] = [];
  n.forEach((_, r) => starts.push(n.slice(0, r).reduce((a, b) => a + b, 0)));
  const cell = (x: number, y: number, fill: string | undefined, dashed: boolean, key: string) => (
    <rect key={key} x={x} y={y} width={Math.max(slot - 2, 1)} height={rowH - 6} rx={2} fill={fill ?? "none"} opacity={fill ? 0.85 : 1} stroke={dashed ? theme.text.tertiary : "none"} strokeDasharray={dashed ? "3 2" : undefined} />
  );
  let y = 20;
  const parts: ReturnType<typeof cell>[] = [];
  const labels: { x: number; y: number; s: string; anchor: "start" | "end" }[] = [];
  if (gather === "max") {
    n.forEach((cnt, r) => {
      labels.push({ x: x0 - 10, y: y + rowH / 2 + 4, s: "副本 " + r + " 补齐前", anchor: "end" });
      for (let k = 0; k < mx; k++) parts.push(cell(x0 + k * slot, y, k < cnt ? repColor(theme, r) : undefined, k >= cnt, "p" + r + "-" + k));
      y += rowH + 6;
    });
    y += 8;
  }
  labels.push({ x: x0 - 10, y: y + rowH / 2 + 4, s: gather === "sum" ? "全局缓冲（清零）" : "AllGather 结果", anchor: "end" });
  if (gather === "sum") {
    for (let k = 0; k < sum; k++) {
      let r = 0;
      for (let i = 0; i < D; i++) if (k >= starts[i] && k < starts[i] + n[i]) r = i;
      const real = n.some((cnt, i) => k >= starts[i] && k < starts[i] + cnt);
      parts.push(cell(x0 + k * slot, y, real ? repColor(theme, r) : undefined, !real, "s" + k));
    }
    n.forEach((cnt, r) => {
      if (cnt > 0) labels.push({ x: x0 + (starts[r] + cnt / 2) * slot, y: y + rowH + 14, s: "[" + starts[r] + ", " + (starts[r] + cnt) + ")", anchor: "start" });
    });
  } else {
    n.forEach((cnt, r) => {
      for (let k = 0; k < mx; k++) parts.push(cell(x0 + (r * mx + k) * slot, y, k < cnt ? repColor(theme, r) : undefined, k >= cnt, "m" + r + "-" + k));
    });
  }
  const pad = rows - sum;
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" role="img" aria-label="SUM_LEN 与 MAX_LEN 两种 gather 的缓冲布局">
      {parts}
      {labels.map((l, i) => (
        <text key={i} x={l.anchor === "start" ? l.x - (slot * 0) : l.x} y={l.y} textAnchor={l.anchor === "end" ? "end" : "middle"} fontFamily={font} fontSize={12} fill={theme.text.secondary}>{l.s}</text>
      ))}
      <text x={x0} y={H - 16} fontFamily={font} fontSize={13} fill={theme.text.primary}>
        {"缓冲长度 " + rows + " 行 · 真实 token " + sum + " 行 · 补齐/空槽 " + pad + " 行（" + Math.round((pad / Math.max(rows, 1)) * 100) + "%）"}
      </text>
    </svg>
  );
}

const GLOSS: GlossRow[] = [
  { cat: "learn", term: "DP Attention（注意力数据并行）", meaning: "注意力阶段按请求把批次分给不同 GPU，每张卡只保存自己请求的 KV", why: "消除 MLA 在 TP 下的 KV 复制，提高可容纳的并发量" },
  { cat: "learn", term: "MLA（多头潜在注意力）", meaning: "DeepSeek 提出的注意力结构，把 K/V 压缩成所有头共享的低秩潜向量", why: "相当于只有 1 个 KV 头，TP 度数超过 1 后 KV Cache 会被复制，这正是 DP Attention 要解决的问题" },
  { cat: "learn", term: "KV Cache", meaning: "推理时缓存历史 token 的键和值，避免每一步重复计算", why: "decode 阶段的显存容量与带宽主要消耗在这里" },
  { cat: "learn", term: "张量并行（TP）", meaning: "把一层的权重按头或按维度切到多张 GPU 上，各卡算一部分再合并", why: "对照方案：MLA 下 TP 无法按头切开 KV，只能复制" },
  { cat: "learn", term: "DP gather / DP scatter", meaning: "gather 把各 DP 副本的 token 拼成全局缓冲；scatter 再把属于本副本的行取回", why: "注意力用 DP 布局、FFN/MoE 用全局布局，两者之间每层切换一次" },
  { cat: "learn", term: "SUM_LEN / MAX_LEN", meaning: "gather 的两种缓冲布局：SUM_LEN 按各副本实际长度紧凑拼接；MAX_LEN 每个副本补齐到最长后拼接", why: "决定补齐浪费和通信量，SGLang 按批次形态和通信量选择" },
  { cat: "learn", term: "AllGather / AllReduce", meaning: "集合通信：AllGather 把各卡的数据拼起来发给所有卡；AllReduce 把各卡数据求和后发给所有卡", why: "MAX_LEN 基于 AllGather，SUM_LEN 基于补零后的求和 AllReduce" },
  { cat: "learn", term: "Reduce-Scatter", meaning: "先对各卡数据求和，再把结果切分给各卡", why: "DP 与注意力 TP 混合时用来合并并切开副本内的结果" },
  { cat: "learn", term: "专家并行（EP）", meaning: "把 MoE 的不同专家放到不同 GPU 上，通过 All-to-All 把 token 送到对应专家", why: "DP Attention 之后的 MoE 层通常配合 EP，DeepSeek 部署中 #DP = #EP" },
  { cat: "learn", term: "Decode Context Parallelism（DCP）", meaning: "按序列维把同一请求的 KV 切到多张卡上", why: "另一条消除 KV 复制的路线，更适合单请求上下文很长的场景" },
  { cat: "news", term: "全双工（Full-duplex）", meaning: "双方可以同时说话、同时听，不必轮流", why: "Gemini Live Duplex 1 的核心能力，能边听边回应、自然插话" },
  { cat: "news", term: "COPPA", meaning: "美国儿童在线隐私保护法，约束收集 13 岁以下儿童信息的行为", why: "谷歌 10 亿美元和解的法律依据" },
  { cat: "news", term: "FTC", meaning: "美国联邦贸易委员会，负责消费者保护和反垄断执法", why: "与谷歌就 AI 功能默认向儿童开启一事达成和解" },
  { cat: "news", term: "严格责任", meaning: "不论是否有过错，只要造成损害就要负责", why: "四州诉状要求 AI 公司对高风险 AI 造成的损害承担严格责任" },
  { cat: "news", term: "ARR（年度经常性收入）", meaning: "把订阅或持续消费折算成一年的收入", why: "字节披露大模型业务 ARR 超过 500 亿元" },
  { cat: "news", term: "2 纳米制程", meaning: "当前最先进的芯片制造工艺节点之一", why: "三星、台积电在得州新建的工厂都瞄准 2 纳米及更先进制程" },
  { cat: "news", term: "供应链攻击 / 签名密钥", meaning: "攻击者入侵软件的开发、构建或分发环节；签名密钥用来证明软件包是官方发布的", why: "Redis 事件中攻击者利用被盗 GitHub 令牌植入恶意工作流，事后 Redis 更换了签名密钥" },
  { cat: "news", term: "FTA（自由贸易协定）", meaning: "国家或地区之间约定降低关税、开放市场的协议", why: "欧盟与印度签署 FTA，仍需欧洲议会批准" },
  { cat: "news", term: "UNDOF", meaning: "联合国脱离接触观察员部队，负责监督以色列与叙利亚之间的隔离区", why: "本次遇难的 4 名尼泊尔维和人员隶属 UNDOF" },
  { cat: "news", term: "冷冻电镜（Cryo-EM）", meaning: "把生物样本快速冷冻后用电子显微镜拍摄，重建分子的三维结构", why: "中科院团队用它解析光系统超大复合体" },
  { cat: "news", term: "光系统 I / II（PSI / PSII）", meaning: "光合作用中负责吸收和转化光能的两组蛋白复合体", why: "研究揭示两者如何组装成超大复合体并传递「溢出」的能量" },
  { cat: "news", term: "GBER（集体豁免条例）", meaning: "欧盟规定哪些国家援助可以不经欧委会逐案审批的规则", why: "新版 GBER 首次明确覆盖游戏，2027 年 1 月 1 日起适用" },
];

function NewsRows({ items }: { items: NewsItem[] }) {
  return <Rows rows={items.map((it, i) => ({ lead: String(i + 1).padStart(2, "0"), title: it.title, detail: it.detail, meta: it.meta }))} />;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("all");
  const [mode, setMode] = useState<Mode>("dp");
  const [gather, setGather] = useState<Gather>("sum");
  const [dist, setDist] = useState<Dist>("uneven");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;
  const glossRows = GLOSS.filter((g) => gloss === "all" || g.cat === gloss);
  const n = DISTS[dist];
  const sum = n.reduce((a, b) => a + b, 0);
  const mx = Math.max(...n);

  return (
    <Page
      title="每日资讯 · 2026-12-17"
      summary="整理北京时间 12 月 16 日上午至 12 月 17 日上午约 24 小时内五个领域的要闻，并用布局切换图和两种 gather 缓冲对比，讲解注意力数据并行（DP Attention）。"
      width="wide"
      lang="zh-Hans"
    >
      <Callout lead="今日速览">AI 方面，谷歌发布网络安全模型 Gemini Titanium 与全双工语音模型 Duplex 1，美国四州起诉九家中美 AI 公司，谷歌就儿童 AI 功能与 FTC 达成 10 亿美元和解。科技方面，三星、台积电同日加码得州芯片投资。政治方面，欧盟与印度签署自贸协定，以色列炮击叙利亚南部联合国哨所致 4 名尼泊尔维和人员遇难。游戏方面，沙特 PIF 成立 Savvy Entertainment 整合 EA。「AI 每日一学」讲注意力数据并行：MLA 推理中如何消除 KV Cache 复制。</Callout>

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
            { label: "AI 每日一学：DP Attention", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "Gemini Titanium 定向开放；Gemini Live Duplex 1 全双工语音；四州起诉九家 AI 公司；谷歌与 FTC 10 亿美元和解；火山引擎披露大模型 ARR 超 500 亿元", "高能力模型的准入与监管、实时语音形态、国内大模型商业化"],
              ["科技", "三星最多 1330 亿美元、台积电 226 亿美元加码得州；苹果与美光 85 亿美元内存协议；路透称 SpaceX 与博通自研 AI 芯片；Woolworths 遭攻击；Redis 开发系统被入侵", "美国本土先进制造、AI 芯片供应多元化与供应链安全"],
              ["政治", "欧盟与印度签署自贸协定；以色列炮击联合国哨所致 4 名尼泊尔维和人员遇难；俄乌两天交换 2000 多名战俘；朝鲜发射近程弹道导弹；美参议院通过中国汽车禁令", "贸易多元化、中东局势与大国博弈"],
              ["人文", "《复联 5》内地票房火爆但口碑新低；中科院解析光系统超大复合体；原始星系 UMP-DLA-1；《雾海上的旅人》作者归属受质疑；西孟加拉煤矿遇难升至 18 人", "流行文化、基础科学与艺术史争议"],
              ["游戏", "沙特 PIF 成立 Savvy Entertainment 整合 EA；《Squadron 42》定档 2027 年 6 月 30 日；《Pragmata》销量破 300 万；《光环》工作室人事变动；欧盟国家援助规则首次覆盖游戏", "游戏产业资本整合、原创 IP 表现与政策支持"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <NewsRows items={AI} />
          <LinkCards links={AI_LINKS} />
        </Section>
      ) : null}
      {show("tech") ? (
        <Section heading="科技" id="tech">
          <NewsRows items={TECH} />
          <LinkCards links={TECH_LINKS} />
        </Section>
      ) : null}
      {show("politics") ? (
        <Section heading="政治" id="politics">
          <NewsRows items={POL} />
          <LinkCards links={POL_LINKS} />
        </Section>
      ) : null}
      {show("culture") ? (
        <Section heading="人文" id="culture">
          <NewsRows items={CUL} />
          <LinkCards links={CUL_LINKS} />
        </Section>
      ) : null}
      {show("games") ? (
        <Section heading="游戏" id="games">
          <NewsRows items={GAMES} />
          <LinkCards links={GAME_LINKS} />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：DP Attention——MLA 推理中如何消除 KV Cache 复制？" id="learn" caption="推理服务链路 · 多卡并行层。往期已讲 MLA 如何压缩每个 token 的 KV，本期讲压缩后的 KV 在多卡之间怎么放。">
          <Text>注意力数据并行（DP Attention）在注意力阶段按请求把批次分给不同 GPU，每张卡只保存自己那批请求的 KV Cache；到 FFN/MoE 前再把各卡的 token 拼起来，算完再分回去。DeepSeek 的部署资料写明「attention uses data parallelism (#DP = #EP)」，SGLang 也把它列为 DeepSeek 类模型的推荐配置。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="① 链路位置与核心瓶颈">
          <Text>位置：每层 Transformer 依次执行「注意力（读写 KV Cache）→ FFN 或 MoE → 下一层注意力」。DP Attention 决定注意力阶段哪张卡处理哪些请求、保存哪些 KV，以及注意力与 FFN/MoE 之间如何重新分配 token。</Text>
          <Text>瓶颈：TP 按 KV 头切分缓存。MLA 把 K/V 压缩成所有查询头共享的一份低秩潜向量，相当于只有 1 个 KV 头；TP 度数超过 KV 头数后，这份缓存就在每张 TP 卡上完整复制，挤占本可容纳更多并发请求的显存。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="② 底层机制与数据流转" caption="以 SGLang 源码 dp_attention.py 的逻辑为准">
          <Table
            columns={["步骤", "布局", "发生了什么"]}
            rows={[
              ["拓扑划分", "—", "--tp N --attn-dp-size D：N 张卡分成 D 个注意力 DP 副本，副本内注意力 TP 宽度 = N / D。典型配置 --tp 8 --attn-dp-size 8，8 张卡各成一个副本"],
              ["注意力", "DP 布局", "每个副本只算自己的 token，只读写自己请求的 KV；MLA 潜向量每层每 token 576 个元素（512 + RoPE 64）"],
              ["残差 + 归一化", "DP 布局", "在本地完成"],
              ["DP gather", "DP → 全局", "按副本顺序拼接成全局缓冲，副本 r 的起始行是前面各副本 token 数之和。SUM_LEN：补零后求和 AllReduce；MAX_LEN：补齐到最长后 AllGather"],
              ["FFN / MoE", "全局布局", "在拼好的全部 token 上计算；MoE 随后做专家路由与 All-to-All"],
              ["DP scatter", "全局 → DP", "每张卡取回全局缓冲中属于本副本的那一段，进入下一层注意力"],
              ["空闲副本", "—", "本步没有 token 的副本仍要参加集合通信；有副本 token 数为 0 时，不走 decode 阶段依赖自定义 AllReduce 的 SUM_LEN 捷径"],
            ]}
          />
          <Text>副本内再用 TP 切注意力（attn_tp_size 大于 1）时，MAX_LEN 路径先在副本内做 reduce-scatter，再在全局做 AllGather。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="③ 工程示意：一层内的布局切换（可交互）" caption="示意：8 张 GPU，decode 阶段共 256 个请求，各请求上下文按 4K 计；KV 大小按 DeepSeek-V3 配置以 BF16 推算，非实测">
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: "tp", label: "TP = 8" },
              { value: "dp", label: "DP Attention，attn_dp = 8" },
            ]}
          />
          <GpuLayout mode={mode} />
          <Table
            columns={["对比项", "TP = 8", "DP Attention（attn_dp = 8）"]}
            rows={[
              ["每张卡处理的请求", "同一批全部 256 个", "只处理本副本的请求（示意 20–44 个）"],
              ["每张卡的 KV 显存（推算）", "约 " + (TP_PER_GPU_MB / 1000).toFixed(1) + " GB，8 张卡各存一份", "约 " + (Math.min(...DP_LOAD) * MB_PER_REQ / 1000).toFixed(1) + "–" + (Math.max(...DP_LOAD) * MB_PER_REQ / 1000).toFixed(1) + " GB，随本副本请求数变化"],
              ["全集群 KV 合计（推算）", "约 " + TP_TOTAL_GB.toFixed(1) + " GB", "约 " + (AVG_LOAD * N_GPU * MB_PER_REQ / 1000).toFixed(1) + " GB，无复制"],
              ["注意力权重", "按 TP 切开", "每个副本各存一份完整拷贝"],
              ["每层布局切换通信", "注意力与 FFN 各一次 AllReduce", "一次 gather + 一次 scatter"],
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="④ SUM_LEN 与 MAX_LEN 两种 gather 的缓冲布局（可交互）" caption="示意数据：4 个 DP 副本。虚线框为空槽或补齐行">
          <Segmented<Dist>
            value={dist}
            onChange={setDist}
            options={[
              { value: "uneven", label: DIST_LABEL.uneven },
              { value: "uniform", label: DIST_LABEL.uniform },
              { value: "skew", label: DIST_LABEL.skew },
            ]}
          />
          <Segmented<Gather>
            value={gather}
            onChange={setGather}
            options={[
              { value: "sum", label: "SUM_LEN：补零 + AllReduce" },
              { value: "max", label: "MAX_LEN：补齐 + AllGather" },
            ]}
          />
          <GatherBuffers dist={dist} gather={gather} />
          <Table
            columns={["分布", "真实 token 数", "SUM_LEN 缓冲行数", "MAX_LEN 缓冲行数", "MAX_LEN 补齐占比"]}
            rows={(["uneven", "uniform", "skew"] as Dist[]).map((d) => {
              const a = DISTS[d];
              const s = a.reduce((x, y) => x + y, 0);
              const m = Math.max(...a) * a.length;
              return [DIST_LABEL[d], String(s), String(s), String(m), Math.round(((m - s) / m) * 100) + "%"];
            })}
          />
          <Text>{"当前：SUM_LEN 传输 " + sum + " 行，MAX_LEN 传输 " + mx * n.length + " 行。源码的选择规则：批次含 prefill 且 gather 跨多个 DP 副本时用 SUM_LEN，避免补齐浪费；否则比较通信量，满足 sum_len × 2 ≥ max_len × gather_width 时用 MAX_LEN；某些要求各 rank token 数相同的 MoE All-to-All 后端会强制 MAX_LEN。"}</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="⑤ 量化直觉" caption="按 DeepSeek-V3 官方配置推算（BF16，未计分页对齐与 KV 量化），通信量部分为示意">
          <Text>一条 4K 上下文的 MLA KV 在 8 卡上的全集群占用（GB，推算）</Text>
          <Bars
            bars={[
              { label: "TP = 8（复制 ×8）", value: 2.3, display: "2.3 GB" },
              { label: "DP Attention（只存一份）", value: 0.29, display: "0.29 GB" },
            ]}
          />
          <Table
            columns={["项目", "数值", "怎么来的"]}
            rows={[
              ["每 token 每层 KV", "576 个元素 = 1152 字节", "kv_lora_rank 512 + qk_rope_head_dim 64，BF16"],
              ["每 token 全模型 KV", "约 70.3 KB", "1152 × 61 层"],
              ["一条 4K 上下文", "约 288 MB", "70,272 × 4096 字节"],
              ["每副本本地激活（示意）", "约 0.46 MB", "32 个 token × 隐藏维度 7168 × 2 字节"],
              ["全局缓冲（示意）", "约 3.7 MB", "8 × 32 = 256 个 token × 7168 × 2 字节"],
              ["每生成 1 个 token 的布局切换（示意）", "约 122 次", "61 层 ×（1 次 gather + 1 次 scatter），这是节省显存付出的通信代价"],
            ]}
          />
          <Text>业界参照：LMSYS 博客（2025-05-05）称，在 12 节点 × 8 张 H100 上结合 PD 分离与大规模 EP，相比同样资源下的普通 TP，输出吞吐最高提升 5 倍。这是多项优化叠加的结果，不能全部归因于 DP Attention。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="⑥ 真实工程代价与适用边界">
          <ProsCons
            prosHeading="收益"
            consHeading="代价"
            pros={[
              "MLA 等多卡复制 KV 的模型，KV 显存占用大幅下降，可容纳更多并发",
              "同一份 KV 不再被多张卡重复读取",
              "SGLang 博客指出，DP 方式的稠密 FFN 把纯 TP 下每个 FFN 的两次 AllReduce 变为一次 reduce-scatter 加一次 all-gather，通信成本降低 50%",
            ]}
            cons={[
              "每层都要 gather/scatter，通信量与全局 token 数 × 隐藏维度成正比；小 batch 时通信开销可能抵消收益",
              "各副本请求数和长度不同造成负载不均，拖慢整步",
              "空闲副本仍要参加集合通信，补齐行进入 MoE 时需要屏蔽",
              "注意力完全按 DP 运行时，注意力权重在每个副本上各存一份",
              "各副本需同步进入同一轮前向，与 CUDA Graph、投机解码、上下文并行组合时有额外分支",
            ]}
          />
          <Text>适用边界：最适合 KV 头很少（尤其 MLA）且并发较高的场景。KV 头较多的 GQA 模型在 TP 不超过 KV 头数时本来就能切开 KV，收益较小。单请求上下文很长时，另一条路线是按序列维切 KV 的 Decode Context Parallelism。</Text>
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="⑦ 延伸阅读（一手资料）">
          <LinkCards
            links={[
              { title: "SGLang：DP, DPA and sgl-router", href: "https://docs.sglang.io/docs/advanced_features/dp_dpa_router_guide", site: "SGLang 文档" },
              { title: "Deploying DeepSeek with PD Disaggregation and Large-Scale Expert Parallelism on 96 H100 GPUs", href: "https://lmsys.org/blog/2025-05-05-large-scale-ep/", site: "LMSYS Blog" },
              { title: "SGLang 源码 dp_attention.py", href: "https://github.com/sgl-project/sglang/blob/main/python/sglang/srt/layers/dp_attention.py", site: "GitHub" },
              { title: "DeepSeek DeepInfer 部署问答", href: "https://github.com/deepseek-ai/DeepInfer/blob/main/doc/inference_deployment_qa.md", site: "GitHub" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary">
          <Segmented<GlossCat>
            value={gloss}
            onChange={setGloss}
            options={[
              { value: "all", label: "全部" },
              { value: "learn", label: "每日一学" },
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


