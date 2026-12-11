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
  BackToTop,
  useState,
} from "grok/canvas";

type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";

export default function App() {
  const [tab, setTab] = useState<Tab>("all");
  const show = (id: Tab) => tab === "all" || tab === id;

  return (
    <Page
      title="每日资讯 · 2026-11-19"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 18 日下午至 11 月 19 日下午约 24 小时内，AI、科技、政治、人文与游戏五个领域的重要动态，并附一则关于测试时计算的 AI 每日一学。"
    >
      <Callout lead="今日主线" tone="info">
        深圳举行中美俄元首会晤；Anthropic 股票今日以代码 ANT 登陆纳斯达克；《侠盗猎车手 6》正式发售并获得接近满分的媒体评价。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          {
            value: "813 亿美元",
            label: "Anthropic IPO 发行规模",
            detail: "每股定价 83 美元，今日开始交易",
          },
          {
            value: "450 亿欧元",
            label: "欧盟拟向乌克兰提供的新贷款",
            detail: "用于 2027 年，尚待立法机构通过",
          },
          {
            value: "99",
            label: "《GTA 6》Metacritic 均分",
            detail: "与《时之笛》并列历史最高",
          },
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
            { label: "人工智能", id: "ai" },
            { label: "科技", id: "tech" },
            { label: "政治", id: "politics" },
            { label: "人文", id: "culture" },
            { label: "游戏", id: "games" },
            { label: "AI 每日一学：测试时计算", id: "learn" },
          ]}
        />
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="只选录最重要的几条">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Anthropic 定价 83 美元，股票今日登陆纳斯达克",
                detail:
                  "该公司 11 月 18 日将 IPO 定价为每股 83 美元，高于此前 70 至 78 美元的巡演区间，共发行 9.8 亿股 A 类普通股，其中公司自行出售约 9.56 亿股。按发行价计算，本次发行规模约 813 亿美元，CNBC 称其为有记录以来规模最大的 IPO，并报道完全摊薄市值约 1.5 万亿美元；股票定于 11 月 19 日在纳斯达克全球选择市场以代码 ANT 开始交易。这一上市为 AI 行业提供了公开的估值和资本市场定价基准。",
                meta: "Anthropic 官方公告 · CNBC · 美联社",
              },
              {
                lead: "02",
                title: "谷歌发布 Gemini 4 Neon，强调工程、知识工作与科学流程",
                detail:
                  "谷歌 DeepMind 11 月 18 日推出 Gemini 4 Neon，定位为面向复杂软件工程、知识工作与科学任务、更快完成端到端任务的前沿模型，上下文窗口为 100 万 token。API 定价为每百万输入 token 3 美元、输出 15 美元，缓存输入 0.15 美元；公司称其在 Artificial Analysis Intelligence Index 的 xhigh 思考档位得分 61，总榜第三。该模型已在 Gemini API、Google AI Studio、Gemini 商业版以及 Pro 与 Ultra 订阅中推出，意味着前沿能力以更低单位任务成本进入高频工作流。",
                meta: "谷歌官方博客 · 11 月 18 日",
              },
              {
                lead: "03",
                title: "Genie 4 进入 Project Genie，可在世界内实时改写环境",
                detail:
                  "谷歌 DeepMind 11 月 18 日向符合条件的 Google AI Ultra 订阅用户推出 Genie 4，用户可在探索过程中用自然语言实时修改场景，并首次配套随画面变化的原生音频；同时上线协助创建世界的 Agent 以及供分享与再混的社区画廊。世界模型从研究演示进一步走进可互动的消费级产品，也让生成式媒体的竞争从视频拓展到可探索的三维空间。",
                meta: "谷歌 DeepMind 博客 · 11 月 18 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Anthropic prices initial public offering",
                site: "Anthropic",
                date: "2026-11-18",
                href: "https://www.anthropic.com/news/anthropic-prices-initial-public-offering",
              },
              {
                title: "Anthropic IPO raises over $81 billion in largest offering on record",
                site: "CNBC",
                date: "2026-11-18",
                href: "https://www.cnbc.com/2026/11/18/anthropic-ipo-ai-offering-price.html",
              },
              {
                title: "Anthropic set to begin trading after pricing its stock at $83 per share",
                site: "AP",
                date: "2026-11-19",
                href: "https://apnews.com/article/anthropic-ipo-nasdaq-ai-b6a74b8949021207dc162fcc876c4649",
              },
              {
                title: "Introducing Gemini 4 Neon",
                site: "Google",
                date: "2026-11-18",
                href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/",
              },
              {
                title: "Genie 4 is now available",
                site: "Google DeepMind",
                date: "2026-11-18",
                href: "https://blog.google/innovation-and-ai/models-and-research/google-deepmind/genie-4-now-available-project-genie/",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片、出口管制与代工">
          <Rows
            rows={[
              {
                lead: "01",
                title: "英伟达停止向中国出货获许可的 Hopper 数据中心芯片",
                detail:
                  "临时 CEO Colette Kress 在业绩说明中表示，公司已不再向中国出货获许可的 Hopper 数据中心产品（包括 H200），第四季度指引也不再计入该类收入；第三季度对华相关销售额为 24 亿美元。她未详细说明停供原因或是否会恢复。此事发生在创始人黄仁勋于 11 月 12 日卸任之后，并在仍有美方许可的背景下主动停止出货，将影响中国市场的算力供给和全球 AI 供应链。",
                meta: "The Verge · 中国日报 · 11 月 18 日至 19 日",
              },
              {
                lead: "02",
                title: "美国远程访问先进芯片的出口新规今日生效",
                detail:
                  "美国商务部产业与安全局（BIS）此前发布的临时最终规则，于 11 月 19 日在联邦公报完整刊登后生效。若数据中心向总部在澳门或 D:5 国家/地区（含中国）的公司提供超过 1200 万合计 TPP 的远程算力，相关先进芯片出口需申请许可；已有安排需在 90 天内申请许可。规则还对印尼、马来西亚、新加坡、泰国和巴西的先进芯片出口增设许可要求，并废止拜登时期「AI 扩散规则」的大部分内容，对通过第三国数据中心远程调用美制算力的路径收紧。",
                meta: "BIS · Fenwick · 11 月 19 日生效",
              },
              {
                lead: "03",
                title: "英特尔签下 18A 工艺首个外部客户，微软成为 EMIB 封装首个公开客户",
                detail:
                  "CEO 谭应春 11 月 18 日在奥斯汀 TomorrowX 峰会表示，英特尔已签下 18A 工艺的首个外部客户，但未公布名称；公司技术负责人在 X 上补充称，客户签署的是 18A-P 制程。谭应春同日宣布，微软是其先进封装技术 EMIB 的首个公开客户。英特尔代工业务长期缺少标杆外部客户，这一进展是其追赶台积电的重要节点。",
                meta: "CNBC · 11 月 18 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Nvidia isn’t selling any more AI chips to China",
                site: "The Verge",
                date: "2026-11-18",
                href: "https://www.theverge.com/tech/1036445/nvidia-h200-ai-chips-china-stop-selling",
              },
              {
                title: "Nvidia shifts its stance on chip exports",
                site: "China Daily",
                date: "2026-11-19",
                href: "https://www.chinadaily.com.cn/a/202611/19/WS6afe56e8e4b03ebf8519d5d6.html",
              },
              {
                title: "BIS Issues Rule Addressing Remote Access to American Super Intelligence Technology",
                site: "BIS",
                date: "2026-11-16",
                href: "https://www.bis.gov/press-release/bis-issues-rule-addressing-remote-access-american-super-intelligence-technology",
              },
              {
                title: "BIS Announces New Export Controls on Remote Access, AI Chips",
                site: "Fenwick",
                date: "2026-11-17",
                href: "https://www.fenwick.com/insights/publications/bis-announces-new-export-controls-remote-access-ai-chips",
              },
              {
                title: "Intel signs first external customer for advanced 18A chips",
                site: "CNBC",
                date: "2026-11-18",
                href: "https://www.cnbc.com/2026/11/18/intel-first-18a-foundry-customer.html",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="大国会晤、加沙停火与乌克兰">
          <Rows
            rows={[
              {
                lead: "01",
                title: "中美俄元首今日在深圳举行首次三方会晤",
                detail:
                  "新华社报道，习近平 11 月 19 日下午在深圳会见来华出席亚太经合组织领导人非正式会议的美国总统特朗普。路透社报道，特朗普在三方会谈前已分别会见普京与习近平，并对习近平表示美中应共同帮助结束乌克兰战争，还称普京为「朋友」；克里姆林宫称双方讨论了乌克兰，普京会后心情「极佳」。分析认为，三方在乌克兰、伊朗、核军控与贸易上分歧很深，难以达成重大协议，但这一首次三方会晤本身已引发对中小国家利益被忽视的担忧。截稿时，尚无可核实的三方成果公布。",
                meta: "新华社 · 路透社 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "以色列坦克越过「黄线」进入加沙中部，停火后首次此类地面行动",
                detail:
                  "卫报报道，以色列军队 11 月 18 日越过停火「黄线」，坦克沿加沙主要南北干道萨拉赫丁路推进，这是 2025 年 10 月脆弱停火达成以来首次进入哈马斯控制区的地面行动。以军称行动目标是黄线以西的哈马斯基础设施；哈马斯斥为公然违反停火。巴勒斯坦医护人员称，袭击附近有一人在空袭中死亡。此举发生在监督停火的「和平委员会」刚指责双方未履约之后，停火稳定性再度受到考验。",
                meta: "卫报 · 11 月 18 日",
              },
              {
                lead: "03",
                title: "欧盟委员会提议向乌克兰提供最高 450 亿欧元新贷款",
                detail:
                  "欧盟委员会 11 月 18 日提议，通过在资本市场举债，向乌克兰提供最高 450 亿欧元的有限追索权贷款，覆盖其 2027 年约 700 亿欧元资金缺口的三分之二，其中最高 250 亿用于军事援助、200 亿用于一般预算支持。乌克兰仅在获得俄罗斯战争赔偿后才需偿还本金。提案尚待欧洲议会和理事会审议，目的是在和谈变局不明的情况下，为基辅继续提供可预期的资金。",
                meta: "欧盟委员会 · 11 月 18 日",
              },
              {
                lead: "04",
                title: "克里米亚大桥再遭袭击，火车交通一度中断",
                detail:
                  "俄罗斯任命的克里米亚「总督」阿克肖诺夫称，连接被吞并的克里米亚与俄罗斯本土的大桥再遭袭击，交通一度中断；俄罗斯交通部 11 月 19 日称无人受伤，列车停运。卫报称这是本周第三次袭击，此前已有约 227 米公路桥面被毁。袭击发生在中美俄三方会晤前夕，对俄罗斯在被吞并半岛的补给线和象征意义均极重大。",
                meta: "卫报 · 11 月 18 日至 19 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "习近平会见美国总统特朗普",
                site: "新华网",
                date: "2026-11-19",
                href: "https://www.news.cn/20261119/173a745cb53f4b049625d806dcbe0229/c.html",
              },
              {
                title: "US, China can help end Ukraine war, Trump tells Xi before trilateral with Putin",
                site: "Reuters",
                date: "2026-11-19",
                href: "https://www.reuters.com/3fec1b0a85a0/world/china/trumps-historic-meeting-with-xi-putin-headlines-asia-trip-2026-11-18/",
              },
              {
                title: "Israeli tanks cross ‘yellow line’ boundary into Hamas-controlled central Gaza",
                site: "The Guardian",
                date: "2026-11-18",
                href: "https://www.theguardian.com/world/2026/nov/18/israeli-tanks-cross-yellow-line-boundary-into-hamas-controlled-central-gaza",
              },
              {
                title: "Commission proposes €45 billion in additional financial support for Ukraine in 2027",
                site: "European Commission",
                date: "2026-11-18",
                href: "https://enlargement.ec.europa.eu/news/commission-proposes-eur45-billion-additional-financial-support-ukraine-2027-2026-11-18_en",
              },
              {
                title: "Crimea bridge has been attacked again, says Russian-installed governor",
                site: "The Guardian",
                date: "2026-11-19",
                href: "https://www.theguardian.com/world/2026/nov/19/kerch-bridge-crimea-russia-attacked-again-ukraine",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="文学奖、艺术市场与考古发现">
          <Rows
            rows={[
              {
                lead: "01",
                title: "阿萨迪凭《Paradiso 17》获美国国家图书奖小说奖",
                detail:
                  "巴勒斯坦犹太血统作家汉娜·莉莉丝·阿萨迪 11 月 18 日晚在纽约凭其第三部小说获奖，作品受其已故巴勒斯坦父亲在 1948 年逃离故土的经历启发，讲述流亡者的心理代价。埃及作家阿卜杜勒拉赫曼·勒金迪凭其狱中回忆录获非虚构奖，但因被拒签未能出席；叙利亚翻译奖入围作家萨马尔·亚兹贝克同样被拒签。萨尔曼·拉什迪获得美国文学杰出贡献奖章。颁奖典礼对应新加坡时间 11 月 19 日上午。",
                meta: "卫报 · 美联社 · 11 月 18 日晚",
              },
              {
                lead: "02",
                title: "梵高《开花的栗树》含佣金 1.904 亿美元成交，创下拍卖纪录",
                detail:
                  "苏富比纽约 11 月 18 日晚（对应新加坡时间 19 日上午）拍出这幅 1890 年作，落槌价 1.65 亿美元、含佣金 1.904 亿美元，打破梵高 2022 年 1.17 亿美元（含佣金）的拍卖纪录。拍卖前一天，苏富比宣布卖家与画作前主人费舍尔家族就纳粹时期来源达成和解。同场，哈莱姆文艺复兴画家 Aaron Douglas 的《Harriet Tubman》含佣金 1448 万美元成交，也创下其个人拍卖纪录。",
                meta: "The Art Newspaper · 11 月 19 日",
              },
              {
                lead: "03",
                title: "国家文物局发布长江文明溯源四项考古成果",
                detail:
                  "国家文物局 11 月 18 日发布：四川遂宁桃花河遗址主体年代距今约 30 万至 5 万年，是长江流域至今发现遗物最密集的中更新世旷野中心营地；杭州良渚反山遗址揭示目前等级最高的良渚贵族墓地及其与水利系统的统一规划；九江荞麦岭岭头上遗址反映长江中下游文化交融；湖北云梦老虎墩墓地则是目前出土秦简最集中的墓地。这些发现为早期人类演化、良渚王权与秦汉基层治理提供了新证据。",
                meta: "新华网 · 11 月 18 日至 19 日",
              },
              {
                lead: "04",
                title: "广西崇左发现中国已知年代最晚的直立人化石",
                detail:
                  "《自然》在线发表两篇论文，报道广西崇左纳贤、芭仙洞穴出土的 9 枚晚中更新世牙齿，年代约 32.4 万至 18.4 万年前。其中 8 颗被鉴定为直立人，是中国迄今已知年代最晚的直立人记录，也是东亚南部亚热带雨林中首次确认；编号 PA1796 的牙齿形态和蛋白质均不同，论文提出其可能代表龙人（丹尼索瓦人）或另一群体。这一发现填补了中国南方晚中更新世直立人化石记录的空白。",
                meta: "《自然》 · 新华社 · 11 月 18 日至 19 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Hannah Lillith Assadi wins National Book Award for Paradiso 17",
                site: "The Guardian",
                date: "2026-11-19",
                href: "https://www.theguardian.com/books/2026/nov/19/hannah-lillith-assadi-paradiso-17-wins-national-book-award",
              },
              {
                title: "Hannah Lillith Assadi’s ‘Paradiso 17’ wins the National Book Award for fiction",
                site: "AP",
                date: "2026-11-19",
                href: "https://apnews.com/article/national-book-awards-rushdie-visas-d09c9d989d5f58264230edeb445898d8",
              },
              {
                title: "Van Gogh painting sells for record $190m at Sotheby’s following Nazi loot claims",
                site: "The Art Newspaper",
                date: "2026-11-19",
                href: "https://www.theartnewspaper.com/2026/11/19/van-gogh-painting-sells-for-record-7778m-after-nazi-loot-claims",
              },
              {
                title: "国家文物局发布 4 项长江文明溯源最新考古成果",
                site: "新华网",
                date: "2026-11-19",
                href: "https://www.news.cn/culture/20261119/896e162df6c147fe9a2b009aa0b8840d/c.html",
              },
              {
                title: "Evidence for late Middle Pleistocene Homo erectus in mainland East Asia",
                site: "Nature",
                date: "2026-11-18",
                href: "https://www.nature.com/articles/s41586-026-11271-3",
              },
              {
                title: "我国已知年代最晚直立人化石在广西发现",
                site: "新华网",
                date: "2026-11-19",
                href: "http://www.news.cn/20261119/bb635f89d01346c0a051b5f67f02d11d/c.html",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="发售、评分与行业财报">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《侠盗猎车手 6》今日发售，Metacritic 均分 99",
                detail:
                  "Rockstar 这款作品于 11 月 19 日正式登陆 PlayStation 5 与 Xbox Series，舞台设在以佛罗里达为原型的莱昂尼达州与罪恶城。评测解禁后，Metacritic 媒体均分为 99，与 1998 年《塞尔达传说：时之笛》并列历史最高；IGN 给出 10 分，称其为评测者玩过的最令人印象深刻的电子游戏，卫报等也给出五星，强调世界细节以及杰森与露西亚的关系。距上代 13 年后，这款作品以接近满分的口碑成为当天游戏界最大事件。",
                meta: "卫报 · IGN · 11 月 19 日",
              },
              {
                lead: "02",
                title: "Sensor Tower 估计数字预购收入约 15.4 亿美元",
                detail:
                  "卫报引述研究机构 Sensor Tower 估计，截至 11 月 17 日，《GTA 6》数字预购收入约 15.4 亿美元。这一估算尚未等同于实际首周销量，但已显示它在发售前就具备异常的商业能量，也为后续线上模式与行业收益预期设定了极高起点。",
                meta: "卫报引述 Sensor Tower · 估计数据",
              },
              {
                lead: "03",
                title: "腾讯第三季度本土游戏收入同比增长 11%",
                detail:
                  "腾讯 11 月 18 日公布，第三季度本土市场游戏收入 476 亿元，同比增长 11%，主要由《三角洲行动》、《无畏契约：源能行动》和《王者荣耀》带动；国际市场游戏收入 189 亿元，同比下降 9%（按固定汇率计算下降 4%）。在全球目光聚集于《GTA 6》的同时，这份财报显示中国本土长青游戏仍在拉动增长。",
                meta: "第一财经 · 腾讯公告 · 11 月 18 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Critics hail Grand Theft Auto VI as masterpiece",
                site: "The Guardian",
                date: "2026-11-19",
                href: "https://www.theguardian.com/games/2026/nov/19/grand-theft-auto-vi-critics-response-masterpiece",
              },
              {
                title: "Grand Theft Auto VI launches to rave reviews after 13-year wait",
                site: "Al Jazeera",
                date: "2026-11-19",
                href: "https://www.aljazeera.com/news/2026/11/19/grand-theft-auto-vi-launches-to-rave-reviews-after-13-year-wait",
              },
              {
                title: "腾讯控股：第三季度本土市场游戏收入同比增长 11%",
                site: "第一财经",
                date: "2026-11-18",
                href: "https://www.yicai.com/news/103445314.html",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：测试时计算" id="learn" caption="为什么让模型多想一会，有时比把模型做得更大更划算">
          <Text>
            过去提升大语言模型，主要靠训练阶段投入更多参数、数据和算力。测试时计算（test-time compute）则是另一条路：在已训练好的模型回答问题时，再多花一些推理算力——例如写出更长的推理过程、调高「思考档位」，或对同一问题采样多种解法再汇总。训练算力与测试时算力可以互换：有时让一个更小的模型在推理时多想一会，效果能接近更大但「即问即答」的模型，代价是延迟更高、消耗的 token 更多。
          </Text>
          <Diagram
            direction="horizontal"
            nodes={[
              { id: "q", label: "用户问题", kind: "terminal" },
              {
                id: "think",
                label: "延长思考",
                detail: "链式推理 / 多次采样",
                kind: "decision",
              },
              { id: "ans", label: "最终答案", kind: "terminal" },
            ]}
            edges={[
              { from: "q", to: "think", label: "分配更多推理算力" },
              { from: "think", to: "ans", label: "质量更高、费用也更高" },
            ]}
          />
          <Steps
            steps={[
              {
                title: "直观例子",
                detail:
                  "像考试：一种办法是考前死记硬背（加大训练）；另一种是考试时多打草稿、多验算几遍（测试时计算）。今日推出的 Gemini 4 Neon 提供多档思考水平：默认 high 档在能力和单位任务成本之间取得平衡，xhigh 档用于最难的工程与科学任务，分数更高，但会消耗更多推理 token。",
              },
              {
                title: "使用时要注意什么",
                detail:
                  "并不是所有任务都适合「想得更久」。简单查询多想往往只增加费用和等待；多步推理、编程、数学与科学问题，才更容易看到回报。实际选型时，应把「单次回答质量」和「完成一任务的总成本」一起看，而不只看模型规模。",
              },
            ]}
          />
          <LinkCards
            links={[
              {
                title: "Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters",
                site: "arXiv",
                date: "2024",
                href: "https://arxiv.org/abs/2408.03314",
              },
              {
                title: "Learning to reason with LLMs",
                site: "OpenAI",
                date: "2024",
                href: "https://openai.com/index/learning-to-reason-with-llms/",
              },
              {
                title: "Introducing Gemini 4 Neon（含思考档位说明）",
                site: "Google",
                date: "2026-11-18",
                href: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/",
              },
            ]}
          />
        </Section>
      ) : null}

      <Section heading="编辑说明">
        <Text>
          本报覆盖约新加坡时间 2026 年 11 月 18 日 16:10 至 11 月 19 日 16:10。条目经国际通讯社与主流媒体、中文主流媒体、官方公告与学术期刊交叉核实；数字与链接均来自实际阅读的来源，预测或第三方估算已另行标明。OpenAI 的 GPT-6.2 等发布于 11 月 17 日，已超出本期窗口，故未列入正文。
        </Text>
      </Section>

      <BackToTop label="回到顶部" />
    </Page>
  );
}
