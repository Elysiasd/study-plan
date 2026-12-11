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
type InfraView = "map" | "d23" | "d24" | "d25" | "d26" | "d27" | "d28" | "d29";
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
  row?: number;
};

const WEEK_DAYS = ["23 一", "24 二", "25 三", "26 四", "27 五", "28 六", "29 日"];

const LANES: { id: Exclude<Lane, "all">; label: string }[] = [
  { id: "ai", label: "AI" },
  { id: "tech", label: "科技" },
  { id: "politics", label: "政治" },
  { id: "culture", label: "人文" },
  { id: "games", label: "游戏" },
];

const WEEK_EVENTS: WeekEvent[] = [
  { lane: "ai", day: 0, label: "Claude Ship" },
  { lane: "ai", day: 1, label: "ANT 破发" },
  { lane: "ai", day: 1, label: "ω=9/4 预印本", row: 1 },
  { lane: "ai", day: 2, label: "MCP 成入口" },
  { lane: "ai", day: 4, label: "反诉苹果" },
  { lane: "ai", day: 4, label: "路透：国产延期", row: 1 },
  { lane: "ai", day: 6, label: "Xing4.1" },
  { lane: "tech", day: 0, label: "黄仁勋复职" },
  { lane: "tech", day: 1, label: "华为定罪" },
  { lane: "tech", day: 2, label: "神舟二十四号" },
  { lane: "tech", day: 2, label: "实体清单", row: 1 },
  { lane: "tech", day: 3, label: "东南亚停运" },
  { lane: "tech", day: 4, label: "GB300 现上海" },
  { lane: "tech", day: 5, label: "天宫交接" },
  { lane: "tech", day: 6, label: "配卡要名单" },
  { lane: "politics", day: 0, label: "第22轮制裁" },
  { lane: "politics", day: 1, label: "胡塞逼亚丁" },
  { lane: "politics", day: 2, label: "USTR 301" },
  { lane: "politics", day: 3, label: "科威特遇袭" },
  { lane: "politics", day: 4, label: "黑海停火提议" },
  { lane: "politics", day: 5, label: "以色列让步" },
  { lane: "politics", day: 5, label: "台湾地方选举", row: 1 },
  { lane: "politics", day: 6, label: "西班牙右转" },
  { lane: "culture", day: 0, label: "PEN 分裂" },
  { lane: "culture", day: 1, label: "教皇日记" },
  { lane: "culture", day: 1, label: "Tidal 禁 AI", row: 1 },
  { lane: "culture", day: 2, label: "观众金狮" },
  { lane: "culture", day: 4, label: "21 号法案" },
  { lane: "culture", day: 5, label: "新馆开放潮" },
  { lane: "culture", day: 5, label: "Mike Love 去世", row: 1 },
  { lane: "games", day: 0, label: "GTA6 首补丁" },
  { lane: "games", day: 1, label: "索尼纪录" },
  { lane: "games", day: 2, label: "巫师4 同发" },
  { lane: "games", day: 3, label: "工会被否" },
  { lane: "games", day: 4, label: "丝之歌资料片" },
  { lane: "games", day: 4, label: "PS5 断货", row: 1 },
  { lane: "games", day: 6, label: "Orca 泄露" },
];

const LANE_CAPTION: Record<Lane, string> = {
  all: "示意：把本周已核实的高点按领域排进同一条时间轴（按事件发生的当地日期归档），标签是简称，详情在各领域条目中。周一到周三事件最密集。",
  ai: "AI 主线：周一编码智能体与科学成果并发，周二 Anthropic 跌破发行价，周三 MCP 成为大平台指定入口，周末则是国产模型在算力约束下延期与换芯。",
  tech: "科技主线：周一黄仁勋复职引爆反弹，随后华为定罪、实体清单、东南亚停运和上海机柜，把「先进算力流向」推成全周焦点；神舟二十四号贯穿周三到周六。",
  politics: "政治主线：贸易（USTR 301）与战火（海湾、俄乌）并行，周末则是三场选举与组阁博弈：台湾地区地方选举、以色列轮值提议、西班牙右翼过半。",
  culture: "人文主线：评审机制失灵（威尼斯）、AI 内容治理（Tidal）、宗教与世俗边界（教皇日记、21 号法案），周六迎来欧洲与中国的新馆开放潮。",
  games: "游戏主线仍是《GTA6》：从官方纪录、硬件断货到对其他游戏的抽血效应；工会投票与免费资料片是另外两条行业线。",
};

const INFRA_CAPTION: Record<InfraView, string> = {
  map: "全景示意：本周七期从推理服务一路下沉到训练并行，再落到单个 kernel。左列两课都在缓解 Decode 的显存带宽瓶颈；右列四课是把一个大模型的训练切到多张卡上的四种「切法」；中间的 FlashAttention 是两条链路共用的算子底座；最底层是它们最终争夺的硬件资源。",
  d23: "11/23 投机解码：小草稿模型先猜几个词，目标模型一次前向并行验收。它把「每步只出一个词」的 Decode 变成「每步可能落下多个词」，利用的是 Decode 阶段算力闲置、带宽吃紧的空档。",
  d24: "11/24 量化：把权重、激活或 KV 从 16 位压到 8 位、4 位。Decode 每生成一个词都要把权重读一遍，读得少就快；它和投机解码针对同一个瓶颈，可以叠加使用。",
  d25: "11/25 ZeRO / FSDP：数据并行里每张卡原本都存一整份参数、梯度和优化器状态，ZeRO 把三者分片，用到时再 All-Gather，梯度用 Reduce-Scatter 归约。省下的是显存，代价是更多集合通信。",
  d26: "11/26 FlashAttention：注意力的瓶颈常常不是算力而是 HBM 读写。分块放进片上 SRAM、用 online softmax 边算边合并，反向时重算而不存大矩阵。推理和训练都靠它，Ring Attention 每一步也调用它。",
  d27: "11/27 MoE 专家并行：每个 token 只激活少数专家，专家分散在不同卡上，于是每层要两次 All-to-All 把 token 送出去再收回来。热点专家会拥堵，所以要负载均衡，并尽量让通信与计算重叠。",
  d28: "11/28 流水线并行：按层把模型切成若干 stage，相邻 stage 点对点传激活和梯度。开头灌满、结尾排空会留下气泡；1F1B、Interleaved、Zero Bubble 依次在气泡、激活显存和通信次数之间做取舍。",
  d29: "11/29 上下文并行 / Ring Attention：序列太长时按 token 切到多张卡，KV 块沿环传递，每步本地调用注意力内核并用在线 softmax 合并。Zigzag 切分让因果掩码下各卡负载均衡；通信要靠计算藏住。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "model", term: "MCP（模型上下文协议）", meaning: "让 AI 应用以统一方式连接外部工具和数据的开放协议，可以理解为智能体的「通用插座」。", why: "谷歌宣布 2027 年 2 月起访问 Workspace 数据的智能体须走 MCP 或 CLI；Anthropic 让 MCP 服务器随工具下发 Skills。" },
  { cat: "model", term: "Skills / Elicitation / Tasks", meaning: "Skills 是告诉模型「这类任务怎么做」的说明包；Elicitation 是工具执行中途向用户要输入；Tasks 是可在后台长时间运行的任务。", why: "三者随 MCP 一起下发，企业批准一个连接时，批准的不只是工具，还有它带来的指令。" },
  { cat: "model", term: "Loop Transformer", meaning: "把同一组层循环执行多次、共享权重来「加深」计算，而不是堆更多参数。", why: "智谱 GLM-5.4 称把基座的 28 层循环两次，官方也提醒它容易陷入过长思考。" },
  { cat: "model", term: "Lean / 形式化验证", meaning: "用程序语言写出命题和证明，由计算机逐步检查是否合法。", why: "DeepMind 的量子算法改进、OpenAI 的矩阵乘法预印本都附了 Lean 证明；但要看被验证的命题是否就是声称的那个。" },
  { cat: "model", term: "矩阵乘法指数 ω", meaning: "衡量两个 n×n 矩阵相乘最少需要大约 n 的多少次方步运算；朴素算法是 3。", why: "OpenAI 预印本声称 ω 在任意域上等于 9/4；独立核查指出其机器检查只覆盖更窄的计算模型。" },
  { cat: "model", term: "蒸馏 / 反蒸馏防护", meaning: "蒸馏是用强模型的输出训练另一个模型；反蒸馏是前沿厂商检测并阻止这种批量提取。", why: "路透称美国厂商加强反蒸馏，是智谱、月之暗面新模型延期的原因之一。" },
  { cat: "model", term: "MoE / 激活参数", meaning: "混合专家模型里有很多「专家」子网络，每个 token 只调用少数几个；激活参数是实际参与一次计算的那部分。", why: "Xing4.1-Preview 总参 2850 亿、每 token 激活 170 亿；这也是 11/27 课讲 All-to-All 的原因。" },
  { cat: "model", term: "TEE（可信执行环境）", meaning: "硬件隔离出的一块安全区，连云平台运维人员也看不到里面处理的数据，靠远程证明说明里面跑的是什么软件。", why: "OpenAI 试点 Private Inference，用 TEE 处理部分推理请求，但尚未公开硬件与证明细节。" },
  { cat: "chip", term: "实体清单 / 推定拒绝", meaning: "美国商务部的贸易黑名单；「推定拒绝」指许可申请原则上不批。", why: "11/25 新加坡 Megaspeed 及其东南亚关联公司共 7 家被列入，理由是先进芯片转移风险。" },
  { cat: "chip", term: "GB300 NVL72", meaning: "英伟达 Blackwell Ultra 一代的整机柜系统，72 颗 GPU 用 NVLink 连成一个大域。", why: "彭博称有一台被禁的 GB300 机柜现身上海并被用作贷款抵押；它也是 InferenceX 比较的基准。" },
  { cat: "chip", term: "CDS（信用违约互换）", meaning: "一种为债务违约买保险的合约，价格越高说明市场认为违约风险越大，单位是基点（1 基点 = 0.01%）。", why: "CoreWeave 五年期 CDS 升至创纪录的 1314 基点，反映市场对 AI 基建借债融资的担忧。" },
  { cat: "chip", term: "新云（Neocloud）", meaning: "专门出租 GPU 算力的新兴云厂商，如 CoreWeave，区别于 AWS、Azure 等综合云。", why: "The Information 称英伟达在配卡前要求新云交出终端客户名单，延期可收回芯片。" },
  { cat: "chip", term: "每美元性能 / TCO", meaning: "TCO 是总拥有成本，含采购、电费、运维；每美元性能是每花一美元能换来多少吞吐。", why: "SemiAnalysis 称 Trainium3、TPUv7 在部分负载上每美元性能超过 GB300，主要来自更低的模型化 TCO。" },
  { cat: "world", term: "301 条款", meaning: "美国《1974 年贸易法》中授权贸易代表调查「不合理」外国做法并采取加征关税等报复的条款。", why: "USTR 11/25 对 14 个经济体作出「结构性产能过剩」认定并提出加税方案，目前仍是提议。" },
  { cat: "world", term: "SWIFT", meaning: "全球银行间传递跨境支付指令的报文网络，被移出意味着跨境结算极难进行。", why: "欧盟第 22 轮对俄制裁方案拟将约 60 家俄罗斯银行禁止交易并移出 SWIFT。" },
  { cat: "world", term: "影子船队", meaning: "为规避制裁、所有权不透明、常缺乏正规保险的老旧油轮群。", why: "欧盟方案再列入 70 多艘影子船队船舶，并提议禁止为在俄投保的油轮提供服务。" },
  { cat: "world", term: "轮值总理 / 候补总理", meaning: "以色列 2020 年起设立的安排：两位领导人轮流担任总理，未轮到的一方任候补总理，享有特殊法律地位。", why: "内塔尼亚胡提议让艾森科特先任总理、自己任候补，次日会谈无果。" },
  { cat: "world", term: "绝对多数（西班牙议会）", meaning: "西班牙众议院 350 席，组阁需要 176 席以上支持。", why: "人民党、Vox 与 UPN 合计 186 席，超出 10 席。" },
  { cat: "culture", term: "但书条款（Notwithstanding Clause）", meaning: "加拿大宪法第 33 条，允许议会在限定期内让法律「不受」部分基本权利条款约束。", why: "魁北克 21 号法案援引此条款禁止公职人员佩戴宗教标志，最高法院本周大体维持。" },
  { cat: "culture", term: "观众金狮", meaning: "威尼斯双年展在评审团辞职后改由观众投票产生的奖项。", why: "尼克·凯夫与印度馆获奖；奖项本身因多方抵制而成为新闻。" },
  { cat: "culture", term: "全 AI 生成音乐", meaning: "旋律、演唱、编曲都由生成模型产出、没有实质人类创作的音轨；与「AI 辅助创作」相区分。", why: "Tidal 称近 90 天上传中逾 43% 为 AI 生成，将移除全 AI 音乐，AI 辅助作品仍可上架。" },
  { cat: "games", term: "独立玩家 / 日活（DAU）", meaning: "独立玩家是去重后的玩家账号数；日活是每天至少登录一次的玩家数。", why: "索尼称 PS5 上《GTA6》首周末超 3900 万独立玩家；Sensor Tower 称《使命召唤》日活降 46%。" },
  { cat: "games", term: "第三方销量估计", meaning: "市场研究机构根据抽样和模型推算的数据，不是发行商公布的官方数字。", why: "Alinea 估计《GTA6》首周末 4490 万份；Take-Two 官方口径是首日零售额 37.9 亿美元。" },
  { cat: "games", term: "工会承认协议", meaning: "雇主正式承认某工会代表员工进行集体谈判的协议。", why: "Rockstar 英国员工以 75.3% 否决与 IWGB 的承认协议，工会仍存在但公司无须与其集体谈判。" },
  { cat: "infra", term: "投机解码 / 接受率", meaning: "小模型先猜几个词，大模型一次验收；接受率是草稿词被大模型认可的比例。", why: "接受率决定提速多少；腾讯本周开源的 DFly2 就是一种复用稀疏 KV 的草稿模型。" },
  { cat: "infra", term: "量化（W4A16 / W8A8 / FP8）", meaning: "W 指权重、A 指激活，数字是位宽；W4A16 即权重 4 位、激活 16 位。", why: "权重只量化主要帮 Decode 省带宽；W8A8 / FP8 才能让 Prefill 用上低精度张量核。" },
  { cat: "infra", term: "KV Cache", meaning: "保存已处理 token 的注意力键值，生成下一个词时直接读取，不必重算。", why: "投机解码要能按拒绝点回滚 KV；长上下文时 KV 往往比权重更占显存，也是量化对象。" },
  { cat: "infra", term: "ZeRO-1/2/3 / FSDP", meaning: "依次把优化器状态、梯度、参数分片到各卡；FSDP 是 PyTorch 中对应 ZeRO-3 思路的实现。", why: "用更多通信换显存，是数据并行能训更大模型的基础。" },
  { cat: "infra", term: "All-Gather / Reduce-Scatter / All-Reduce", meaning: "集合通信原语：All-Gather 把各卡碎片拼成完整一份；Reduce-Scatter 先求和再切片分发；All-Reduce 两者相加。", why: "ZeRO 用前两者；11/30 课的 Ring AllReduce 就是把两者串起来。" },
  { cat: "infra", term: "HBM / SRAM", meaning: "HBM 是 GPU 板上的大容量显存，带宽高但比片上慢；SRAM 是芯片内的小块高速缓存。", why: "FlashAttention 的核心就是让数据尽量留在 SRAM，少往返 HBM。" },
  { cat: "infra", term: "Online softmax", meaning: "不必先看完整行再归一化，而是一块一块算、随时用新的最大值修正已累积结果。", why: "FlashAttention 和 Ring Attention 都靠它分块计算，仍得到精确结果。" },
  { cat: "infra", term: "All-to-All / 负载均衡", meaning: "All-to-All 是每张卡都给其他每张卡发不同数据；负载均衡是让各专家收到的 token 数尽量平均。", why: "MoE 每层两次 All-to-All，热点专家会拖慢整层。" },
  { cat: "infra", term: "流水线气泡 / 1F1B", meaning: "气泡是流水线中各 stage 等待上下游时的空转；1F1B 是前向、反向交替执行的调度。", why: "1F1B 不减少气泡总量，但把激活峰值从 m 份降到最多 p 份。" },
  { cat: "infra", term: "上下文并行 / Ring Attention / Zigzag", meaning: "把一条长序列按 token 切到多卡；KV 块沿环传递；Zigzag 把首尾块配对分给同一卡来平衡因果掩码下的计算量。", why: "长上下文训练的关键手段，通信要被注意力计算藏住。" },
  { cat: "infra", term: "NVLink / InfiniBand", meaning: "NVLink 是节点内 GPU 间高速互联；InfiniBand / RDMA 是跨节点的高速网络。", why: "TP、CP 通信频繁，尽量留在 NVLink 域内；PP、DP 通信较少，可以跨节点。" },
];

const GLOSS_OPTIONS: { value: GlossCat; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "model", label: "模型与智能体" },
  { value: "chip", label: "芯片与算力市场" },
  { value: "world", label: "国际政治经济" },
  { value: "culture", label: "人文社会" },
  { value: "games", label: "游戏" },
  { value: "infra", label: "AI Infra" },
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
        本周时间轴（北京时间 11 月 23–29 日）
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

function renderTrendBars(theme: Theme) {
  const rows = LANES.map((l, i) => ({
    label: l.label,
    c: i,
    n: WEEK_DAYS.map((_, d) => WEEK_EVENTS.filter((e) => e.lane === l.id && e.day === d).length),
  }));
  const totals = WEEK_DAYS.map((_, i) => rows.reduce((s, r) => s + r.n[i], 0));
  const max = Math.max(...totals);
  const left = 60;
  const base = 250;
  const h = 190;
  const colW = 96;
  const barW = 50;
  return (
    <svg width="100%" viewBox="0 0 760 300" role="img" aria-label="本周每日高点事件数量堆叠柱状图">
      <text x="24" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        每日高点密度（按上方时间轴标签计数）
      </text>
      {WEEK_DAYS.map((d, i) => {
        let acc = 0;
        const x = left + i * colW + (colW - barW) / 2;
        return (
          <g key={d}>
            {rows.map((r) => {
              const seg = (r.n[i] / max) * h;
              const y = base - acc - seg;
              acc += seg;
              return r.n[i] > 0 ? <rect key={r.label} x={x} y={y} width={barW} height={seg} fill={theme.dataviz.categorical[r.c]} /> : null;
            })}
            <text x={x + barW / 2} y={base - acc - 6} textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={13}>
              {totals[i]}
            </text>
            <text x={x + barW / 2} y={base + 18} textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={13}>
              {d}
            </text>
          </g>
        );
      })}
      {rows.map((r, i) => (
        <g key={"lg" + r.label}>
          <rect x={60 + i * 120} y={280} width={12} height={12} fill={theme.dataviz.categorical[r.c]} />
          <text x={78 + i * 120} y={291} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
            {r.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function renderInfraMap(theme: Theme, view: InfraView) {
  const c = theme.dataviz.categorical;
  const boxes = [
    { id: "d23" as const, x: 24, y: 76, w: 336, h: 60, title: "11/23 投机解码", sub: "Decode 每步只出一个词 → 草稿 + 并行验收", col: 0 },
    { id: "d24" as const, x: 24, y: 150, w: 336, h: 60, title: "11/24 量化与低精度推理", sub: "权重 / KV 太大、每步都要读 → 压到 8/4 位", col: 0 },
    { id: "d25" as const, x: 400, y: 76, w: 336, h: 54, title: "11/25 ZeRO / FSDP（数据并行）", sub: "每卡冗余存三类状态 → 分片 + 集合通信", col: 2 },
    { id: "d28" as const, x: 400, y: 138, w: 336, h: 54, title: "11/28 流水线并行（按层切）", sub: "stage 互等出气泡 → 1F1B / Zero Bubble", col: 2 },
    { id: "d27" as const, x: 400, y: 200, w: 336, h: 54, title: "11/27 MoE 专家并行（按专家切）", sub: "token 路由两次 All-to-All → 均衡 + 重叠", col: 2 },
    { id: "d29" as const, x: 400, y: 262, w: 336, h: 54, title: "11/29 上下文并行（按序列切）", sub: "长序列撑爆单卡 → KV 绕环 + Zigzag", col: 2 },
    { id: "d26" as const, x: 24, y: 346, w: 712, h: 58, title: "11/26 FlashAttention（单个 kernel）", sub: "注意力受 HBM 读写所限 → 分块进 SRAM + online softmax + 反向重算", col: 1 },
  ];
  return (
    <svg width="100%" viewBox="0 0 760 520" role="img" aria-label="本周七期 AI每日一学在 AI Infra 栈中的位置与关联">
      <text x="24" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={20} fontWeight={theme.weight.medium}>
        AI Infra 链路全景（本周七课）
      </text>
      <text x="192" y="62" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        推理服务链路：省带宽
      </text>
      <text x="568" y="62" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        分布式训练链路：四种切法
      </text>
      <rect x="24" y="224" width="336" height="92" rx="10" fill="none" stroke={theme.text.tertiary} strokeDasharray="5 4" />
      <text x="40" y="250" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
        共同瓶颈：Decode 受显存带宽限制，
      </text>
      <text x="40" y="270" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
        算力常有闲置。投机解码「借」闲置算力，
      </text>
      <text x="40" y="290" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
        量化「少读」字节，两者可以叠加。
      </text>
      {boxes.map((b) => {
        const on = view === "map" || view === b.id;
        const sel = view === b.id;
        return (
          <g key={b.id} opacity={on ? 1 : 0.3}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill={c[b.col]} fillOpacity={sel ? 0.35 : 0.12} stroke={c[b.col]} strokeWidth={sel ? 2.5 : 1} />
            <text x={b.x + 14} y={b.y + 22} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15} fontWeight={theme.weight.medium}>
              {b.title}
            </text>
            <text x={b.x + 14} y={b.y + 43} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
              {b.sub}
            </text>
          </g>
        );
      })}
      <line x1="192" y1="316" x2="192" y2="342" stroke={theme.text.tertiary} strokeWidth={1.5} />
      <polygon points="192,346 186,336 198,336" fill={theme.text.tertiary} />
      <text x="200" y="335" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={11}>
        推理同样调用注意力内核
      </text>
      <line x1="568" y1="316" x2="568" y2="342" stroke={theme.text.tertiary} strokeWidth={1.5} />
      <polygon points="568,346 562,336 574,336" fill={theme.text.tertiary} />
      <text x="576" y="335" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={11}>
        Ring 每一步本地调用它
      </text>
      <rect x="24" y="430" width="350" height="54" rx="10" fill={theme.fill.secondary} />
      <text x="40" y="452" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        显存：HBM 容量 / 带宽 · 片上 SRAM
      </text>
      <text x="40" y="473" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
        量化、ZeRO、FlashAttention、CP 都在这里省
      </text>
      <rect x="386" y="430" width="350" height="54" rx="10" fill={theme.fill.secondary} />
      <text x="402" y="452" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={14} fontWeight={theme.weight.medium}>
        网络：NVLink 域内 · IB / RDMA 跨节点
      </text>
      <text x="402" y="473" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={12}>
        ZeRO、MoE、PP、CP 都在这里付通信账
      </text>
      <line x1="380" y1="404" x2="380" y2="426" stroke={theme.text.tertiary} strokeDasharray="4 3" />
      <text x="24" y="508" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={12}>
        11/30 期 Ring AllReduce 与梯度分桶重叠属于下周，接在 ZeRO 与 DP 的通信这一格。
      </text>
    </svg>
  );
}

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
      title="每周资讯 · 2026年11月23日–29日"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 2026 年 11 月 23 日周一至 29 日周日，AI、科技、政治、人文与游戏五个领域的一周要闻，回顾本周七期「AI每日一学」，用 AI Infra 链路全景图串联，附专业名词讲解表。"
    >
      <Callout lead="本周主线" tone="info">
        英伟达恢复黄仁勋职务后股价单日大涨，Anthropic 却在上市第四个交易日跌破发行价；先进芯片流向从华为定罪、实体清单一路查到上海机房。美国对 14 个经济体提出 301 加税方案，海湾战火外溢到科威特和沙特；周末西班牙右翼过半，以色列组阁博弈白热化。《GTA6》让 PS5 全球断货。条目均已交叉核实，时间为北京时间（UTC+8）。
      </Callout>

      <Metrics
        metrics={[
          { value: "+31%", label: "英伟达 11/23 单日涨幅", detail: "董事会一致恢复黄仁勋职务当天（CNBC），随后两日回吐" },
          { value: "81.91 美元", label: "Anthropic 11/24 收盘价", detail: "首次低于 83 美元发行价，较 111.5 美元开盘价大幅回落" },
          { value: "14 个", label: "USTR 301 认定经济体", detail: "拟议税率中国最高 20%、越南最高 35%，仍处意见征询期" },
          { value: "186 席", label: "西班牙右翼合计席位", detail: "人民党 132 + Vox 52 + UPN 2，过半线 176" },
          { value: "3900 万+", label: "PS5 上《GTA6》独立玩家", detail: "索尼数据，11 月 19–22 日首周末，人均 17.4 小时" },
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
              ["人工智能", "资本市场降温，能力展示转向可检验的科学成果，智能体接入标准向 MCP 收敛", "ANT 跌破发行价；DeepMind / OpenAI 附 Lean 证明的成果；谷歌要求智能体走 MCP"],
              ["科技", "先进算力的流向成为全周焦点，AI 基建从抢卡转向讲信用与客户", "黄仁勋复职；华为定罪；Megaspeed 入实体清单；GB300 现身上海；CoreWeave CDS 创纪录"],
              ["政治", "贸易壁垒与战火外溢并行，周末多场选举改写政治版图", "USTR 301 方案；科威特、沙特遭袭；西班牙右翼过半；以色列轮值提议"],
              ["人文", "评审与平台规则受冲击，宗教与世俗边界再起争论，新馆集中开放", "威尼斯观众金狮；Tidal 下架 AI 音乐；21 号法案维持；伦敦、布鲁塞尔、浦江新馆"],
              ["游戏", "《GTA6》效应从软件外溢到硬件、零售和其他游戏的玩家时长", "PS5 全球断货；英国零售周 +99%；《使命召唤》日活 -46%；Rockstar 工会投票"],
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
          {renderTrendBars(theme)}
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="本周趋势：前沿实验室的估值开始回落，能力展示改为拿可检验的科学结论说话；智能体的数据入口和权限正在被标准化">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Anthropic 上市第四个交易日跌破 83 美元发行价",
                detail: "发生了什么：11 月 24 日（美东）收于 81.91 美元，日跌 6.5%，盘中最低约 75.61 美元；19 日开盘价为 111.5 美元。为什么重要：作为首家上市的前沿实验室，它被视为公开市场如何给 AI 公司定价的风向标；同日英伟达也回吐了前一天的涨幅。",
                meta: "Bloomberg · Axios · TechCrunch · 11/24",
              },
              {
                lead: "02",
                title: "AI 做科学：三项成果都附上形式化证明或湿实验",
                detail: "发生了什么：DeepMind 称 Gemini 4 智能体团队改进了多种量子算法并用 Lean 验证；OpenAI 称 GPT-6 可直接设计蛋白，322 个 minibinder 中 35 个对靶点显示结合；OpenAI 另发预印本声称矩阵乘法指数 ω=9/4。为什么重要：能力展示从基准分数转向可检验的结论，但边界要看清：独立核查指出 ω 的机器证明只覆盖更窄的计算模型。",
                meta: "Google DeepMind · OpenAI · 独立核查 · 11/23–24",
              },
              {
                lead: "03",
                title: "MCP 成为智能体接入数据的指定入口",
                detail: "发生了什么：谷歌宣布 2027 年 2 月 1 日起，访问 Workspace 数据的智能体须走 MCP 或 CLI，否则只能用标准层配额；Anthropic 让 MCP 服务器随工具下发 Skills，Tasks、Elicitation 转为正式版。同周 Claude Ship 把审查、修复、批准代码拆给不同智能体。为什么重要：智能体从「能调用什么」走到「按什么规则、在什么权限内调用」。",
                meta: "Google Workspace Updates · Claude 官方 · Anthropic · 11/23–25",
              },
              {
                lead: "04",
                title: "算力约束下的国产模型：一边延期，一边换芯",
                detail: "发生了什么：路透独家称，智谱约 3 万亿参数的 GLM-5.5 可能推迟到 2027 年初或更晚，月之暗面 Kimi K4 或到 2027 年年中，原因包括美国厂商加强反蒸馏与 11 月 19 日生效的算力新规；11 月 29 日中国电信开源 Xing4.1-Preview，2850 亿参数 MoE 全程在 8192 张昇腾 910C 上训练。为什么重要：出口管制已经直接作用到国产模型的发布节奏，国产芯片训练的公开样本也在增加。",
                meta: "Reuters · TrendForce · SCMP · Hugging Face · 11/27–29",
              },
              {
                lead: "05",
                title: "OpenAI 反诉苹果：AI 硬件之争打上法庭",
                detail: "发生了什么：据 FT，OpenAI 11 月 27 日（美国时间）在加州法院反诉苹果，称一名员工从苹果跳槽后又回到苹果，带走 OpenAI 硬件图片、工程和供应商资料，并指苹果胁迫双方共同的供应商；苹果 7 月先起诉 OpenAI 挖角窃密。为什么重要：两家曾合作把 ChatGPT 接入 iPhone，如今在 AI 设备上正面竞争，供应链成了新战场。",
                meta: "FT（经 The Decoder、Engadget、IT之家 转述）· 11/27",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Anthropic Shares Fall Below $83 IPO Price in Fourth Trading Day", site: "Bloomberg", date: "2026-11-24", href: "https://www.bloomberg.com/news/articles/2026-11-24/anthropic-breaks-below-83-ipo-price-in-premarket-trading" },
              { title: "Anthropic shares fall again, closing under IPO price", site: "Axios", date: "2026-11-24", href: "https://www.axios.com/2026/11/24/anthropic-stock-ipo-banks" },
              { title: "Finding faster quantum algorithms with agents and formal verification", site: "Google DeepMind", date: "2026-11-23", href: "https://deepmind.google/blog/finding-faster-quantum-algorithms-with-agents-and-formal-verification/" },
              { title: "GPT-6 models demonstrate intrinsic protein-design capabilities", site: "OpenAI", date: "2026-11-24", href: "https://openai.com/index/gpt-6-models-demonstrate-intrinsic-protein-design-capabilities/" },
              { title: "独立核查：矩阵乘法指数 9/4 预印本", site: "carlostoledo.co", href: "https://carlostoledo.co/omega/" },
              { title: "MCP servers, CLI, standardized usage tiers now available", site: "Google Workspace Updates", date: "2026-11", href: "https://workspaceupdates.googleblog.com/2026/11/mcp-servers-cli-standardized-usage-tiers-now-available.html" },
              { title: "Skills over MCP, Tasks and more", site: "Claude", date: "2026-11-24", href: "https://claude.com/resources/articles/skills-over-mcp-tasks-and-more" },
              { title: "Introducing Claude Ship", site: "Anthropic", date: "2026-11-23", href: "https://claude.com/resources/articles/introducing-claude-ship" },
              { title: "Exclusive: US chip curbs, distillation crackdown slow China AI labs", site: "Reuters / Yahoo Finance", date: "2026-11-28", href: "https://finance.yahoo.com/news/exclusive-us-chip-curbs-distillation-071923947.html" },
              { title: "China Telecom trains AI model on Huawei chips as US tightens export curbs", site: "SCMP", date: "2026-11-29", href: "https://www.scmp.com/tech/tech-war/article/3376194/china-telecom-trains-ai-model-huawei-chips-us-tightens-export-curbs" },
              { title: "XingChen-AGI/Xing4.1-Preview", site: "Hugging Face", href: "https://huggingface.co/XingChen-AGI/Xing4.1-Preview" },
              { title: "OpenAI countersues Apple over trade secret theft", site: "The Decoder", date: "2026-11-27", href: "https://the-decoder.com/openai-countersues-apple-over-trade-secret-theft-and-alleged-coercion-of-shared-suppliers/" },
              { title: "OpenAI 转守为攻：反诉苹果窃密", site: "IT之家", href: "https://www.ithome.com/1/033/780.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="本周趋势：先进算力的去向被一层层追查，从公司治理、法院判决到实体清单和机房实物；AI 基建融资开始被信用市场重新定价">
          <Rows
            rows={[
              {
                lead: "01",
                title: "英伟达董事会一致恢复黄仁勋职务，股价单日涨 31%",
                detail: "发生了什么：11 月 23 日董事会称已听取美国政府高层意见，认为复职不构成国家安全风险；针对其被指成为外国情报目标的独立调查继续，并新设国家安全与出口管制委员会、招聘首席合规官。CNBC 称当日股价涨 31%，随后两日回落。为什么重要：全球 AI 算力的核心公司，其治理已与国家安全审查绑在一起。",
                meta: "英伟达官方新闻室 · CNBC · 11/23–25",
              },
              {
                lead: "02",
                title: "美国陪审团裁定华为及三家子公司多项罪名成立",
                detail: "发生了什么：11 月 24 日布鲁克林联邦陪审团裁定华为违反对伊朗制裁、银行与电汇欺诈、共谋窃取商业秘密和洗钱等罪名成立，量刑定于 2027 年 9 月 14 日；华为称罪名缺乏法律依据。为什么重要：始于 2018 年孟晚舟案的诉讼迎来裁决，中美科技对抗多了一个法律注脚。",
                meta: "美国司法部 · 卫报 / 路透 · 11/24",
              },
              {
                lead: "03",
                title: "先进芯片管制：一边收紧，一边被曝漏洞",
                detail: "发生了什么：11 月 25 日新加坡 Megaspeed 及其东南亚关联公司共 7 家被列入实体清单；据 FT，英伟达暂停向马来西亚、新加坡、泰国、印尼发运先进芯片服务器；彭博又称一台被禁的 GB300-NVL72 机柜现身上海并被用作贷款抵押，与 Megaspeed 关系密切。为什么重要：第三国转运被当作主要漏洞来堵，东南亚数据中心成了新的管制前线。",
                meta: "美国联邦公报 · FT / 路透 · Bloomberg · 11/25–27",
              },
              {
                lead: "04",
                title: "神舟二十四号：天宫首次迎来外籍航天员，并开启一年期驻留",
                detail: "发生了什么：11 月 25 日 08:18 发射、11:56 对接，乘组为汤洪波、武毅和巴基斯坦航天员穆罕默德·齐尚·阿里；28 日完成在轨交接，朱杨柱留轨开展我国首次一年期驻留试验。为什么重要：中国空间站开始国际化运营，长期驻留数据也为更远的载人任务铺路。",
                meta: "中国载人航天工程 · 新华社 · 11/25–28",
              },
              {
                lead: "05",
                title: "AI 基建的账：信用风险创纪录，配卡要先交客户名单",
                detail: "发生了什么：CoreWeave 五年期 CDS 升至创纪录的 1314 基点；The Information 称英伟达向新云配卡前要求提供终端客户名单，数据中心延期可收回芯片；SemiAnalysis 称 Trainium3、TPUv7 在部分负载上每美元性能超过 GB300。为什么重要：算力从「抢到卡就行」转向比较回报、信用和成本。",
                meta: "Bloomberg · The Information · SemiAnalysis · 11/25–29",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director", site: "NVIDIA Newsroom", date: "2026-11-23", href: "https://nvidianews.nvidia.com/news/nvidia-board-reinstates-jensen-huang-as-president-ceo-and-board-director" },
              { title: "Nvidia reinstates Jensen Huang as CEO; Colette Kress remains CFO", site: "CNBC", date: "2026-11-23", href: "https://www.cnbc.com/2026/11/23/nvidia-jensen-huang-returns-colette-kress-cfo.html" },
              { title: "Huawei and Subsidiaries Convicted of Sanctions Violations, Fraud…", site: "U.S. Department of Justice", date: "2026-11-24", href: "https://www.justice.gov/opa/pr/chinese-tech-giant-huawei-and-subsidiaries-convicted-sanctions-violations-fraud-conspiracy" },
              { title: "Huawei convicted of deceiving banks and stealing US trade secrets", site: "The Guardian / Reuters", date: "2026-11-24", href: "https://www.theguardian.com/technology/2026/nov/24/huawei-china-convicted-deceiving-banks-stealing-us-trade-secrets" },
              { title: "Entity List additions (Megaspeed)", site: "Federal Register", date: "2026-11-25", href: "https://www.federalregister.gov/documents/full_text/html/2026/11/25/2026-23999.html" },
              { title: "Nvidia halts server shipments to four Southeast Asian countries", site: "DCD", date: "2026-11-26", href: "https://www.datacenterdynamics.com/en/news/nvidia-halts-server-shipments-to-malaysia-singapore-thailand-and-indonesia-in-wake-of-new-dept-of-commerce-export-rule-report/" },
              { title: "Banned Nvidia Blackwell chips turn up in a Shanghai data center", site: "The Decoder（援引 Bloomberg）", date: "2026-11-27", href: "https://the-decoder.com/banned-nvidia-blackwell-chips-turn-up-in-a-shanghai-data-center-linked-to-alice-huang-bloomberg-reports/" },
              { title: "Shenzhou XXIV", site: "中国载人航天", date: "2026-11-25", href: "https://en.cmse.gov.cn/missions/shenzhou24/" },
              { title: "神舟二十三号、二十四号乘组完成在轨交接", site: "中国载人航天", date: "2026-11-28", href: "https://www.cmse.gov.cn/xwzx/202611/t20261128_57909.html" },
              { title: "CoreWeave swaps price 68% default", site: "Yahoo Finance", date: "2026-11-25", href: "https://finance.yahoo.com/markets/stocks/articles/coreweave-swaps-price-68-default-152127511.html" },
              { title: "Unpacking the mystery of getting chip allocation from Nvidia", site: "The Information", date: "2026-11-29", href: "https://www.theinformation.com/newsletters/ai-infrastructure/unpacking-mystery-getting-chip-allocation-nvidia" },
              { title: "TPU v7 Ironwood vs GB300 NVL72 — AgentX results", site: "SemiAnalysis InferenceX", date: "2026-11-26", href: "https://inferencex.semianalysis.com/hardware/tpu-v7-ironwood-vs-gb300-nvl72-agentx-results" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="本周趋势：关税与战火同时外溢；周末三场选举与组阁博弈集中落地，欧洲右转信号最强">
          <Rows
            rows={[
              {
                lead: "01",
                title: "西班牙提前大选：人民党与 Vox 合计过半，桑切斯认输",
                detail: "发生了什么：11 月 29 日投票，人民党 132 席、Vox 52 席、UPN 2 席，合计 186 席，超过 176 席过半线；工人社会党 116 席，投票率接近 80%。为什么重要：极右翼可能自佛朗哥时代后首次进入中央政府；明年 4 月法国大选前，欧洲右转信号再增强。",
                meta: "EFE · BBC · Reuters · The Guardian · 11/29–30",
              },
              {
                lead: "02",
                title: "USTR 对 14 个经济体作出 301「结构性产能过剩」认定",
                detail: "发生了什么：11 月 25 日（美东）覆盖中国、欧盟、日本、韩国、越南、印度、中国台湾等；拟议税率中国最高 20%、越南最高 35%、印度最高 25%、欧盟 15%。这些仍是提议，需经意见征询和听证。中方称「产能过剩」是伪命题。为什么重要：这是对主要贸易伙伴的一揽子加税框架，影响 2027 年全球供应链。",
                meta: "USTR · Reuters · 中新网 · 11/25",
              },
              {
                lead: "03",
                title: "以色列组阁：内塔尼亚胡提议让艾森科特先任总理，会谈无果",
                detail: "发生了什么：11 月 28 日内塔尼亚胡称面临「生存威胁」，愿在团结政府中先任候补总理；29 日双方会谈约两小时未达成协议，未安排再谈；艾森科特称利库德可在接受其施政原则的前提下加入由他领导的政府。为什么重要：以色列执政时间最长的总理正面临下台，其对伊朗、加沙政策走向随之悬而未决。",
                meta: "Jerusalem Post · Ynet · AP · 11/28–29",
              },
              {
                lead: "04",
                title: "海湾战火外溢：科威特、沙特相继遭袭",
                detail: "发生了什么：24 日伊朗称三艘油轮在霍尔木兹触雷起火（伊方说法）；26 日无人机袭击科威特防空站点，两名意大利技术人员遇难，意科归咎伊朗、伊朗否认；27 日美军打瘫一艘突破封锁的商船；28 日胡塞称袭击利雅得机场，沙特称拦截导弹。为什么重要：冲突从海峡扩散到海湾国家本土，航运和能源风险继续上升。",
                meta: "第一财经 · DW · BBC · Al Jazeera · The Hindu · 11/24–28",
              },
              {
                lead: "05",
                title: "俄乌冬季能源战与欧盟第 22 轮对俄制裁",
                detail: "发生了什么：23 日欧委会提出第 22 轮制裁方案，拟将约 60 家俄银行移出 SWIFT、再列入 70 多艘影子船队船舶；24 日普京称对乌袭击俄炼厂的报复「不可避免」；25 日乌克兰五个州停电；27 日乌方提议黑海停火保护粮食出口；28 日泽连斯基签令限制报道基础设施受损。为什么重要：入冬后双方都在打对方的能源命脉，制裁与停火提议都围绕能源展开。",
                meta: "欧盟委员会 · Al Jazeera · Interfax-Ukraine · Kyiv Independent · 11/23–28",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "El PP gana las elecciones y suma mayoría absoluta con Vox", site: "EFE", date: "2026-11-30", href: "https://efe.com/espana/2026-11-30/pp-gana-elecciones-mayoria-vox/" },
              { title: "Spain's conservatives win election, expected to rule with far right", site: "Reuters", date: "2026-11-29", href: "https://www.reuters.com/3fec1b0a85a0/world/europe/spain-heads-polls-with-far-right-sight-power-2026-11-29/" },
              { title: "USTR Makes Determinations and Proposes Actions in 14 Section 301 Investigations", site: "USTR", date: "2026-11-25", href: "https://ustr.gov/about/policy-offices/press-office/press-releases/2026/november/ustr-makes-determinations-and-proposes-actions-14-section-301-investigations-relating-structural" },
              { title: "外交部回应美 301 产能过剩认定", site: "中新网", date: "2026-11-25", href: "https://www.chinanews.com.cn/gn/2026/11-25/10737570.shtml" },
              { title: "Netanyahu willing to let Eisenkot serve first as PM", site: "Jerusalem Post", date: "2026-11-28", href: "https://www.jpost.com/israel-news/politics-and-diplomacy/article-916389" },
              { title: "Israel unity government prospect fizzles as talks end without agreement", site: "AP", date: "2026-11-29", href: "https://apnews.com/article/israel-netanyahu-eisenkot-elections-ab7a16233495af365228392d626d5dfb" },
              { title: "伊朗称三艘油轮在霍尔木兹海峡发生爆炸", site: "第一财经", date: "2026-11-24", href: "https://www.yicai.com/news/103451154.html" },
              { title: "Iranian drone attack kills 2 Italians in Kuwait", site: "DW", date: "2026-11-26", href: "https://www.dw.com/en/iranian-drone-attack-kills-2-italians-in-kuwait/a-80064974" },
              { title: "Saudi intercepts missiles as Houthis claim attacks on Riyadh airport", site: "The Hindu", date: "2026-11-28", href: "https://www.thehindu.com/news/international/saudi-intercepts-missiles-as-houthis-claim-attacks-on-riyadh-airport-energy-sites/article71755751.ece" },
              { title: "Statement by President von der Leyen on the 22nd package of sanctions", site: "European Commission", date: "2026-11-23", href: "https://cyprus.representation.ec.europa.eu/news/statement-president-von-der-leyen-22nd-package-sanctions-against-russia-2026-11-23_en" },
              { title: "Kyiv offers Black Sea ceasefire", site: "Al Jazeera", date: "2026-11-27", href: "https://www.aljazeera.com/news/2026/11/27/kyiv-offers-black-sea-ceasefire-as-putin-expands-russias-navy" },
              { title: "Zelensky restricts media coverage of critical infrastructure targeted by Russian attacks", site: "Kyiv Independent", date: "2026-11-28", href: "https://kyivindependent.com/zelensky-restricts-media-coverage-of-critical-infrastructure-targeted-by-russian-attacks/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="本周趋势：评审与平台规则在压力下改写，宗教与世俗的边界再起争论；周六欧洲和中国迎来一波新馆开放">
          <Rows
            rows={[
              {
                lead: "01",
                title: "威尼斯双年展：评审团辞职后改由观众投票，并任命 2028 策展人",
                detail: "发生了什么：评审团因拒绝评审以色列和俄罗斯而辞职，主办方以「观众金狮」替代；尼克·凯夫获最佳参展艺术家，印度馆获最佳国家馆。28 日霍尔·卡西米获任 2028 年艺术展策展人，是首位执掌该展的阿拉伯女性。为什么重要：地缘政治已直接改写最重要艺术奖项的评选方式。",
                meta: "AP · La Biennale di Venezia · ARTnews · Artsy · 11/25–28",
              },
              {
                lead: "02",
                title: "Tidal 将下架全 AI 生成音乐，年底前删除逾 2900 万首",
                detail: "发生了什么：Tidal 称过去 90 天上传中超过 43% 由 AI 生成，将于 12 月 9 日起移除完全由 AI 生成的音乐并禁止投递；AI 辅助创作仍可上架。为什么重要：继 Bandcamp 之后又一主流平台直接禁用 AI 音乐，「辅助」与「生成」的界线成为平台治理的核心问题。",
                meta: "TechCrunch · 11/24",
              },
              {
                lead: "03",
                title: "《教皇方济各私人日记》出版",
                detail: "发生了什么：信理部长官费尔南德斯枢机编辑，收录方济各 1992–2024 年日程本笔记，以五种语言在 94 个国家发行；节选写到他自述数次「遇见魔鬼」，以及 2018 年智利性侵丑闻后的痛悔。并非完整日记，附编者评注。为什么重要：罕见地展示一位当代教皇的内心与自我怀疑。",
                meta: "梵蒂冈新闻网 · 卫报 · 11/24",
              },
              {
                lead: "04",
                title: "加拿大最高法院大体维持魁北克 21 号法案",
                detail: "发生了什么：该法禁止公职人员在工作中佩戴头巾、十字架等宗教标志，2019 年通过时援引宪法「但书条款」；穆斯林、锡克教和天主教教师等曾起诉。据 NYT，法院也为日后的司法审查留了余地。为什么重要：世俗主义与宗教自由的边界之争在加拿大有了阶段性答案。",
                meta: "BBC · NYT · 11/27",
              },
              {
                lead: "05",
                title: "11 月 28 日新馆开放潮：伦敦、布鲁塞尔、浙江浦江",
                detail: "发生了什么：造价 4.37 亿英镑的伦敦博物馆 Smithfield 新馆开放；由雪铁龙旧车库改造的布鲁塞尔 Kanal–蓬皮杜中心开馆；以万年稻作遗存闻名的上山国家考古遗址公园暨上山博物馆开放。为什么重要：工业与市场旧建筑改造成文化地标，文明探源成果也在走向公众。",
                meta: "London Museum · Kanal · 国家文物局 · 11/28",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Venice Biennale visitors award top prizes to Nick Cave and India after jury quit", site: "AP", date: "2026-11-25", href: "https://apnews.com/article/italy-biennale-art-visitors-lions-7ed31ed1a56f795c1b58275309216fe3" },
              { title: "Visitors' Lions of the Biennale Arte 2026", site: "La Biennale di Venezia", href: "https://www.labiennale.org/en/news/visitors%E2%80%99-lions-biennale-arte-2026" },
              { title: "Hoor Al Qasimi appointed curator of Biennale Arte 2028", site: "La Biennale di Venezia", href: "https://www.labiennale.org/en/news/hoor-al-qasimi-appointed-curator-biennale-arte-2028" },
              { title: "Tidal to ban and remove millions of AI-generated tracks", site: "TechCrunch", date: "2026-11-24", href: "https://techcrunch.com/2026/11/24/tidal-to-ban-and-remove-millions-of-ai-generated-tracks-as-ai-slop-inundates-music-streaming/" },
              { title: "Francis' mystical side in 'Diary'", site: "Vatican News", date: "2026-11-24", href: "https://www.vaticannews.va/en/vatican-city/news/2026-11/personal-diary-pope-francis-cardinal-fernandez-book.html" },
              { title: "Pope Francis's diary details three encounters with the devil", site: "The Guardian", date: "2026-11-24", href: "https://www.theguardian.com/world/2026/nov/24/pope-francis-gates-of-hell-clerical-sexual-abuse-scandal-diary-excerpts-reveal" },
              { title: "Canada's Supreme Court upholds Quebec's Bill 21", site: "BBC", date: "2026-11-27", href: "https://www.bbc.co.uk/news/articles/cq3dgpy9lem3o" },
              { title: "Canada Supreme Court rules on Quebec religion law", site: "NYT", date: "2026-11-27", href: "https://www.nytimes.com/2026/11/27/world/canada/canada-supreme-court-quebec-religion-bill-21.html" },
              { title: "London Museum in Smithfield will open its doors on 28 November 2026", site: "London Museum", href: "https://www.londonmuseum.org.uk/about/press/press-releases/london-museum-smithfield-will-open-doors/" },
              { title: "Kanal opens in Brussels", site: "Kanal Brussels", href: "https://kanal.brussels/en/press/kanal-opens-brussels" },
              { title: "上山国家考古遗址公园暨上山博物馆开放", site: "国家文物局", date: "2026-11-28", href: "http://www.ncha.gov.cn/art/2026/11/28/art_723_206138.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="本周趋势：《GTA6》效应从软件扩散到硬件、零售和其他游戏的玩家时长；工会投票与独立游戏是另外两条行业线">
          <Rows
            rows={[
              {
                lead: "01",
                title: "索尼：《GTA6》是 PlayStation 史上最大首发",
                detail: "发生了什么：索尼称 11 月 19–22 日 PS5 上超过 3900 万独立玩家进入游戏，累计 6.83 亿小时、人均 17.4 小时，70% 的新激活 PS5 首个运行的就是它；第三方 Alinea 估计首周末销量约 4490 万份（非官方）。为什么重要：单款游戏的规模已足以改写平台年度数据。",
                meta: "GameSpot（援引索尼、Alinea Analytics）· 11/23–24",
              },
              {
                lead: "02",
                title: "PS5 全球断货，欧洲实体零售创纪录",
                detail: "发生了什么：《华盛顿邮报》称美、英、欧洲、日本等地 PS5 售罄，叠加内存芯片短缺；NielsenIQ 称英国首发周游戏零售额约 1.42 亿英镑、增长 99%，《GTA6》实体首 3 天 3200 万英镑；法国首周卖出 104.6 万份盒装。为什么重要：年底主机供需被一款游戏改写，实体零售也意外回暖。",
                meta: "Washington Post · NielsenIQ · VGChartz · 11/26–27",
              },
              {
                lead: "03",
                title: "抽血效应与泄露：《使命召唤》日活降 46%，Xbox 构建流出",
                detail: "发生了什么：GamesIndustry.biz 汇总 Sensor Tower 数据称，上线一周《使命召唤》《堡垒之夜》日活分别下降 46%、25%，Steam 整体在线基本不受影响；Xbox 版完整构建遭泄露，Take-Two 下架了一名青少年借 AI 编写的 PC 移植项目「Leonida」。为什么重要：服务型游戏的时长被分流；在官方 PC 版之前，非官方移植已经在跑。",
                meta: "GamesIndustry.biz · GameSpot · IGN · 11/24–27",
              },
              {
                lead: "04",
                title: "Rockstar 英国员工以 75.3% 否决工会承认协议",
                detail: "发生了什么：共 1544 人投票、投票率 93.2%，支持率 24.7%；工会仍可发展会员，但 Rockstar 无须与其集体谈判，支持者称会继续抗争。为什么重要：在行业最赚钱的工作室，员工组织问题仍是一道未解的题。",
                meta: "Polygon · GamesRadar+ · 11/26",
              },
              {
                lead: "05",
                title: "《空洞骑士：丝之歌》免费资料片 12 月 11 日上线，Team Cherry 成立发行品牌",
                detail: "发生了什么：资料片「Sea of Sorrow」带玩家探索圣堡被遗忘的海洋；新品牌 Team Cherry Presents 首批公布 Blokkan、Radio Rain、The Botanist and the Translator 三款独立游戏。为什么重要：现象级独立工作室开始反哺其他独立开发者。",
                meta: "Gematsu · Team Cherry · 11/27",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "GTA 6 Players On PS5 Averaged 17+ Hours During First Weekend", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/gta-6-players-on-ps5-averaged-17-hours-during-first-weekend/" },
              { title: "GTA 6 Is Approaching An Absurd New Sales Milestone, Report Says", site: "GameSpot", date: "2026-11-23", href: "https://www.gamespot.com/articles/gta-6-is-approaching-an-absurd-new-sales-milestone-report-says/" },
              { title: "'GTA VI' release has swept PlayStation 5 off the shelves worldwide", site: "Washington Post", date: "2026-11-27", href: "https://www.washingtonpost.com/world/2026/11/27/gta-vi-release-has-swept-playstation-5-off-shelves-worldwide/" },
              { title: "GTA VI sends UK games retail sales soaring 99% to £142m in launch week", site: "NielsenIQ", href: "https://nielseniq.com/global/en/news-center/2026/gta-vi-sends-uk-games-retail-sales-soaring-99-to-142m-in-launch-week/" },
              { title: "GTA 6 has second biggest retail launch in French history", site: "VGChartz", href: "https://www.vgchartz.com/article/469729/gta-6-has-second-biggest-retail-launch-in-french-history-with-over-1-million-sold/" },
              { title: "One week on, here's the impact GTA 6's launch had on the industry", site: "GamesIndustry.biz", date: "2026-11-27", href: "https://www.gamesindustry.biz/one-week-on-heres-the-impact-gta-6s-launch-had-on-the-industry-so-far" },
              { title: "GTA 6 Hacker Releases Full Xbox Build", site: "GameSpot", date: "2026-11-24", href: "https://www.gamespot.com/articles/gta-6-hacker-releases-full-xbox-build-and-pc-modders-are-already-trying-to-get-it-running/" },
              { title: "Rockstar workers vote on union recognition after GTA 6", site: "Polygon", date: "2026-11-26", href: "https://www.polygon.com/rockstar-game-workers-union-vote-gta-6/" },
              { title: "Hollow Knight: Silksong free expansion Sea of Sorrow launches December 11", site: "Gematsu", date: "2026-11-27", href: "https://www.gematsu.com/2026/11/hollow-knight-silksong-free-expansion-sea-of-sorrow-launches-december-11" },
              { title: "It's Cherry Time", site: "Team Cherry", href: "https://www.teamcherry.com.au/blog/its-cherry-time" },
            ]}
          />
        </Section>
      ) : null}

      {show("infra") ? (
        <Section heading="AI Infra 链路回顾" id="infra" caption="本周七期 AI每日一学（11/23–11/29 日报）：从推理服务下沉到训练并行，再落到单个 kernel">
          <Callout lead="一句话串起来" tone="info">
            上周四课在推理调度与显存；本周先用投机解码、量化继续压 Decode 的带宽瓶颈，再转到训练侧：ZeRO 切状态、流水线切层、MoE 切专家、上下文并行切序列。FlashAttention 是这两条链路共用的算子底座。
          </Callout>
          <Segmented
            value={infraView}
            onChange={setInfraView}
            options={[
              { value: "map", label: "全景" },
              { value: "d23", label: "23 投机解码" },
              { value: "d24", label: "24 量化" },
              { value: "d25", label: "25 ZeRO" },
              { value: "d26", label: "26 FlashAttn" },
              { value: "d27", label: "27 MoE" },
              { value: "d28", label: "28 流水线" },
              { value: "d29", label: "29 Ring" },
            ]}
          />
          {renderInfraMap(theme, infraView)}
          <Text>{INFRA_CAPTION[infraView]}</Text>
          <Diagram
            direction="horizontal"
            nodes={[
              { id: "spec", label: "投机解码", detail: "11/23 借闲置算力", kind: "box" },
              { id: "quant", label: "量化", detail: "11/24 少读字节", kind: "box" },
              { id: "flash", label: "FlashAttention", detail: "11/26 少往返 HBM", kind: "box" },
              { id: "zero", label: "ZeRO / FSDP", detail: "11/25 切状态", kind: "box" },
              { id: "pp", label: "流水线并行", detail: "11/28 切层", kind: "box" },
              { id: "moe", label: "MoE 专家并行", detail: "11/27 切专家", kind: "box" },
              { id: "cp", label: "上下文并行", detail: "11/29 切序列", kind: "box" },
            ]}
            edges={[
              { from: "spec", to: "quant", label: "同治带宽瓶颈" },
              { from: "quant", to: "flash", label: "都在省显存 IO" },
              { from: "zero", to: "pp", label: "组成 3D 并行" },
              { from: "pp", to: "moe", label: "再叠专家维" },
              { from: "moe", to: "cp", label: "长序列再切" },
              { from: "cp", to: "flash", label: "每步调用内核" },
            ]}
          />
          <Table
            columns={["日期", "主题", "在栈中的位置", "核心瓶颈", "关键手段", "工程权衡"]}
            rows={[
              ["11/23", "投机解码", "推理 · Decode", "每步只出一个词，受显存带宽限制", "草稿模型先猜，目标模型一次前向并行验收，输出分布不变", "多一份草稿权重；接受长度不定，组批与 KV 回滚更复杂；高随机或算力打满时收益消失"],
              ["11/24", "量化与低精度推理", "推理 · 权重 / 激活 / KV", "权重与 KV 占显存，每步都要读", "压到 INT8 / INT4 / FP8，读得更少、放得更多", "精度与校准成本；只压权重主要帮 Decode，Prefill 要 W8A8 / FP8"],
              ["11/25", "ZeRO / FSDP", "训练 · 数据并行", "每卡冗余存参数、梯度、优化器状态", "三类状态分片，用时 All-Gather，梯度 Reduce-Scatter", "通信量上升，要与计算重叠；越细越吃带宽"],
              ["11/26", "FlashAttention", "算子 · GPU 内存层级", "注意力中间矩阵反复读写 HBM", "分块进 SRAM + online softmax + 反向重算", "不减 FLOPs、主要减 IO；kernel 与硬件代际强绑定"],
              ["11/27", "MoE All-to-All 与负载均衡", "训练 / 推理 · 专家并行", "token 送往别卡专家要两次 All-to-All，热点专家拥堵", "均衡损失 / 容量上限，通信与计算重叠", "丢 token 与补零的取舍；跨节点 A2A 受网络带宽限制"],
              ["11/28", "流水线并行与气泡", "训练 · 按层切分", "stage 互等产生气泡", "micro-batch、1F1B、Interleaved、Zero Bubble", "气泡、激活显存、点对点通信次数三者此消彼长"],
              ["11/29", "上下文并行 / Ring Attention", "训练 · 按序列切分", "长序列激活与注意力撑爆单卡", "KV 绕环传递 + 在线合并，Zigzag 均衡因果掩码", "通信需被计算藏住，宜留在 NVLink 域内；短序列不值得开"],
            ]}
          />
          <Steps
            steps={[
              { title: "推理侧收尾：Decode 带宽", detail: "23、24 日两课针对同一瓶颈：投机解码让一次读权重产出多个词，量化让每次读的字节更少，可以叠加使用。" },
              { title: "下沉到算子：FlashAttention", detail: "26 日把视角从系统调度降到单个 kernel，说明很多「慢」其实是 HBM 往返，而不是算力不够。" },
              { title: "训练侧四种切法", detail: "25 日切状态（DP）、28 日切层（PP）、27 日切专家（EP）、29 日切序列（CP），与张量并行组合成多维并行。" },
              { title: "最终都落到硬件账本", detail: "省显存的手段换来通信，通信又要看 NVLink 与 InfiniBand 的边界。下周 11/30 起继续讲 Ring AllReduce 与梯度分桶重叠。" },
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
