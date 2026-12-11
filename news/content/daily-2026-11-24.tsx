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
type QuantView = "memory" | "traffic" | "bound";
type GlossCat = "all" | "infra" | "quant" | "metric" | "news";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const QUANT_CAPTION: Record<QuantView, string> = {
  memory: "示意：按 70B 参数、不计量表和零点开销估算。FP16 权重约 140GB，INT8 约 70GB，INT4 约 35GB。真实checkpoint还会加上 scale、zero-point、词表和 KV，因此不能把它当成一张卡刚好能装下的保证。",
  traffic: "示意：Decode 每生成一个词，通常都要把全部权重从显存读一遍。仅就权重流量而言，INT4 约为 FP16 的 1/4。剩余时间还要读 KV、做反量化或低精度矩阵乘，所以端到端加速几乎不会等于 4 倍。",
  bound: "示意：Prefill 往往更接近算力瓶颈，只压缩权重、激活仍用高精度时，加速通常有限；Decode 往往卡在显存带宽，权重量化更有用。上下文变长后，KV 流量会抬上来，这时还要单独考虑 KV 量化。",
};

const GLOSSARY: GlossRow[] = [
  { cat: "infra", term: "量化", meaning: "把原来用 16 位或更高精度存储的数字，改用更少的比特来表示，并配上缩放系数，以便在需要时还原到近似值。", why: "它处在推理服务把模型装进显存、并反复读取权重的环节，用来同时减小体积和降低显存带宽压力。" },
  { cat: "infra", term: "低精度推理", meaning: "在矩阵乘等核心计算里，直接或接近直接使用 FP8、INT8 等更窄的数值格式，而不只是把权重压缩存放。", why: "新一代 GPU 的张量核原生支持这些格式，计算吞吐更高；但激活里的异常值处理不好，精度就会掉。" },
  { cat: "quant", term: "只量化权重（Weight-only）", meaning: "权重量成 INT4 或 INT8，激活仍用 FP16/BF16；计算前往往先把权重反量化，或用专门内核边读边算。", why: "Decode 主要在读权重，这种做法实现相对简单，也是 GPTQ、AWQ 最常见的落地方式。" },
  { cat: "quant", term: "权重-激活量化（W8A8 / FP8）", meaning: "权重和激活都降到 8 位或 FP8，让矩阵乘可以走低精度张量核。", why: "Prefill 这类算力密集阶段更吃香；但对激活里的离群值更敏感，校准和内核都更复杂。" },
  { cat: "quant", term: "缩放系数 / 零点", meaning: "把低比特整数映射回原数值范围的一组参数。对称量化常常只有 scale，非对称量化还会有 zero-point。", why: "没有它们，INT4 里的数字就只是裸整数，无法还原出原来的权重或激活。" },
  { cat: "quant", term: "AWQ", meaning: "Activation-aware Weight Quantization。先看激活，找出少数更重要的权重通道并放大，再做低比特量化，以减小误差。", why: "它不必反向传播重训，校准较快，是线上常见的 4 bit 权重量化方法之一。" },
  { cat: "quant", term: "GPTQ", meaning: "一种训练后量化方法：逐层用近似的二阶信息，补偿把权重截断到 3–4 bit 时的误差。", why: "论文展示了把 175B 模型压到 3 或 4 bit、并在单卡上做生成推理的可行性，也给出了相对 FP16 的端到端加速数字。" },
  { cat: "quant", term: "KV Cache 量化", meaning: "把生成过程中缓存的 Key/Value 也改成更低比特，而不只是压缩模型权重。", why: "上下文一长，KV 往往比权重量化后的模型还占显存；它和 PagedAttention、前缀缓存是同一层显存问题的另一面。" },
  { cat: "quant", term: "反量化", meaning: "把低比特存储的数值乘上 scale、必要时减去 zero-point，还原成更高精度，再参与计算。", why: "只量化权重时，很多内核都要在寄存器或共享内存里做这件事；它省下了显存带宽，但会增加一点计算。" },
  { cat: "metric", term: "离群值 / 异常通道", meaning: "激活或权重里少数特别大的数。它们一被粗暴截断，整层输出就可能明显偏离。", why: "这是 INT8/INT4 激活量化变难的核心原因，也是 AWQ 要保护少数重要通道的理由。" },
  { cat: "metric", term: "校准", meaning: "用一小批样本统计激活范围或通道重要性，据此确定 scale，而不重新训练整个模型。", why: "校准集会影响量化质量。和任务差得太远，线上精度就可能和实验室数字对不上。" },
  { cat: "metric", term: "训练后量化（PTQ）", meaning: "模型已经训练完，再把它压到低比特，而不是从零用低精度重训。", why: "对大模型更现实：不必再付一次昂贵的训练成本，但精度上限通常低于量化感知训练。" },
  { cat: "news", term: "Loop Transformer", meaning: "让同一组层的权重循环跑多轮，用迭代来加深计算，而不按相同倍数增加参数。", why: "智谱把 GLM-5 的 28 层循环两次做成 GLM-5.4，用来解释它如何在 750B 规模上提高推理深度。" },
  { cat: "news", term: "eBPF", meaning: "一种能在 Linux 内核指定位置安全运行小程序的机制，常用于观察和限制系统行为。", why: "Shirudo 用它在不停机的前提下，给正在运行的服务加上经人工批准的临时防护。" },
  { cat: "news", term: "DMA / 浏览器引擎", meaning: "欧盟《数字市场法》要求被指定的守门人开放竞争。浏览器引擎是网页和 Web 应用真正跑起来的核心引擎。", why: "公开信认为，苹果虽允许在欧盟使用非 WebKit 引擎，但既有条件让厂商难以把现有用户迁过去。" },
  { cat: "news", term: "SWIFT 与影子船队", meaning: "SWIFT 是跨境银行报文网络；影子船队指被指用来规避能源限制、转运石油的船舶。", why: "欧盟第 22 轮制裁方案把约 60 家俄罗斯银行移出 SWIFT，并再列入 70 多艘相关船舶。" },
  { cat: "news", term: "AWACS", meaning: "空中预警与控制系统飞机，能在高空监视大范围空情，为地面和空中力量提供更早的态势感知。", why: "北约在俄罗斯导弹落入波兰后，向波兰前置部署一架这类飞机。" },
  { cat: "news", term: "形式化验证 / Lean", meaning: "用严格的数学证明助手检查命题是否成立。Lean 是目前常用的一种证明工具。", why: "DeepMind 让智能体改进量子线路后，再用 Lean 证明结果正确，而不是只看模拟数字。" },
];

function fill(theme: Theme, kind: "fp16" | "int8" | "int4" | "kv" | "compute" | "mem" | "idle"): string {
  if (kind === "fp16") return theme.dataviz.categorical[0];
  if (kind === "int8") return theme.dataviz.categorical[1];
  if (kind === "int4") return theme.dataviz.categorical[2];
  if (kind === "kv") return theme.dataviz.categorical[4] ?? theme.fill.secondary;
  if (kind === "compute") return theme.dataviz.categorical[3];
  if (kind === "mem") return theme.dataviz.categorical[0];
  return theme.fill.secondary;
}

function renderMemory(theme: Theme) {
  const rows = [
    { label: "FP16 权重", gb: 140, kind: "fp16" as const, note: "70B × 2 字节" },
    { label: "INT8 权重", gb: 70, kind: "int8" as const, note: "70B × 1 字节" },
    { label: "INT4 权重", gb: 35, kind: "int4" as const, note: "70B × 0.5 字节" },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 320" role="img" aria-label="70B 模型权重量化后的显存占用示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        70B 权重大小（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        不计 scale / KV
      </text>
      {rows.map((row, i) => {
        const y = 60 + i * 78;
        const w = (row.gb / 140) * 520;
        return (
          <g key={row.label}>
            <text x="48" y={y + 18} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
              {row.label}
            </text>
            <rect x="48" y={y + 28} width={520} height={28} rx={6} fill={theme.fill.secondary} />
            <rect x="48" y={y + 28} width={w} height={28} rx={6} fill={fill(theme, row.kind)} />
            <text x={56 + w} y={y + 48} fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>
              {row.gb} GB
            </text>
            <text x="48" y={y + 72} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
              {row.note}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function renderTraffic(theme: Theme) {
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="Decode 阶段权重读取流量对照示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        生成 1 个词时的权重流量（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        理想带宽上界，不是实测时延
      </text>
      <text x="48" y="70" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        FP16：读 140GB 权重
      </text>
      <rect x="48" y="82" width="624" height="40" rx={8} fill={fill(theme, "fp16")} />
      <text x="360" y="108" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16}>
        相对流量 4
      </text>
      <text x="48" y="152" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        INT4：读 35GB 权重
      </text>
      <rect x="48" y="164" width="156" height="40" rx={8} fill={fill(theme, "int4")} />
      <text x="126" y="190" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16}>
        相对流量 1
      </text>
      <text x="48" y="234" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        权重读取时间在理想情况下可降到约 1/4；反量化、KV 和内核开销会把端到端加速拉低。
      </text>
      <text x="48" y="262" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={15}>
        GPTQ 论文在 A100 上相对 FP16 的端到端加速约为 3.25 倍，低于这个 4 倍上界。
      </text>
    </svg>
  );
}

function renderBound(theme: Theme) {
  return (
    <svg width="100%" viewBox="0 0 720 320" role="img" aria-label="Prefill 与 Decode 的瓶颈差异示意">
      <text x="48" y="28" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={22} fontWeight={theme.weight.medium}>
        两种阶段，量化收益不同（示意）
      </text>
      <text x="702" y="28" textAnchor="end" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={16}>
        示意，不是某张卡的剖面
      </text>
      <rect x="48" y="64" width="300" height="180" rx={12} fill={theme.fill.secondary} />
      <text x="198" y="92" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        Prefill
      </text>
      <rect x="72" y="110" width="252" height="36" rx={6} fill={fill(theme, "compute")} />
      <text x="198" y="134" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15}>
        更常受算力限制
      </text>
      <text x="198" y="176" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={15}>
        一次处理整段提示
      </text>
      <text x="198" y="200" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={15}>
        只压权重，加速往往有限
      </text>
      <text x="198" y="224" textAnchor="middle" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        W8A8 / FP8 更对路
      </text>
      <rect x="372" y="64" width="300" height="180" rx={12} fill={theme.fill.secondary} />
      <text x="522" y="92" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={18} fontWeight={theme.weight.medium}>
        Decode
      </text>
      <rect x="396" y="110" width="252" height="36" rx={6} fill={fill(theme, "mem")} />
      <text x="522" y="134" textAnchor="middle" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15}>
        更常受显存带宽限制
      </text>
      <text x="522" y="176" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={15}>
        每词都要重读权重
      </text>
      <text x="522" y="200" textAnchor="middle" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={15}>
        权重量化往往更划算
      </text>
      <text x="522" y="224" textAnchor="middle" fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        长上下文还要管 KV
      </text>
      <text x="48" y="276" fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        所以同一套 INT4 权重，在小 batch 的在线生成里更明显，在大 batch Prefill 或算力已打满时会变钝。
      </text>
    </svg>
  );
}

function renderQuant(theme: Theme, view: QuantView) {
  if (view === "memory") return renderMemory(theme);
  if (view === "traffic") return renderTraffic(theme);
  return renderBound(theme);
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [quantView, setQuantView] = useState<QuantView>("memory");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-24"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 23 日上午至 11 月 24 日上午约 24 小时内五个领域的要闻，并用示意图讲解推理服务中的量化与低精度推理，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        英伟达董事会一致恢复黄仁勋的总裁、首席执行官及董事职务。智谱发布首个 Loop Transformer 旗舰模型 GLM-5.4，Anthropic 推出可审查并批准代码变更的 Claude Ship。欧盟委员会公布第 22 轮对俄制裁方案。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          { value: "即日起复职", label: "黄仁勋重返英伟达", detail: "董事会一致表决通过；CNBC 报道称周一英伟达股价上涨 31%，纳指上涨逾 6%" },
          { value: "11.8×", label: "DeepMind 量子线路降本", detail: "Gemini 4 智能体团队改进惯性约束聚变相关线路，计算成本降为约 1/11.8，数字来自官方博客" },
          { value: "140GB→35GB", label: "70B 权重 INT4 示意", detail: "按 70B 参数、不计量表开销估算；只用于建立数量级直觉，不是某次集群的实测占用" },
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
            { label: "AI 每日一学：量化与低精度推理", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "智谱发布 GLM-5.4；Anthropic 推出 Claude Ship；OpenAI 与思科开源 Shirudo；DeepMind 用智能体改进并形式化验证量子算法", "模型架构、编码代理工作流、运行时防护和科学计算，同时出现可核实的新进展"],
              ["科技", "英伟达董事会恢复黄仁勋职务；中国品牌汽车在 39 国份额超过日本；荣耀发布 700 系列；欧洲联盟呼吁对苹果启动 DMA 执法", "芯片龙头治理、全球汽车格局、中端手机和浏览器竞争规则，构成当天的产业主线"],
              ["政治", "欧盟提出第 22 轮对俄制裁；北约向波兰部署预警机；中新联委会达成 29 项成果；伊朗称霍尔木兹再有油轮触雷", "欧洲安全与制裁、东亚双边合作，以及海湾航运风险，在同一时间窗口并行"],
              ["人文", "逾百位作家宣布成立 PEN Writes US；希腊重申永久归还帕台农雕塑；Portishead 加入流媒体抵制；伦敦博物馆新馆 28 日开放在即", "表达自由组织的分裂、文物返还争议和博物馆改建，是当天的文化主线"],
              ["游戏", "《GTA6》推出首个正式更新；第三方估计首周末销量约 4490 万份；《饥困荒野》按官方定档于今日 10 时开服", "现象级新作进入修bug阶段，同时有新的销量估计和一款正版授权生存手游上线"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="新模型架构、编码代理，以及可验证的科学计算">
          <Rows
            rows={[
              {
                lead: "01",
                title: "智谱发布 GLM-5.4：首个 Loop Transformer 旗舰模型",
                detail: "11 月 23 日，智谱发布 GLM-5.4。官方称，它在约 750B 规模上把 GLM-5 基座的 28 层循环执行两次，用共享权重加深计算，并称智能水平可与 2T–3T 参数量级模型相比；模型已上线 Coding Plan。官方也写明局限：它容易陷入过长的「马拉松式思考」，尽管这种反复自我修正往往能提高准确率。",
                meta: "智谱官方博客 · 2026-11-23",
              },
              {
                lead: "02",
                title: "Anthropic 推出 Claude Ship：审查、修复并可按策略批准代码变更",
                detail: "Anthropic 11 月 23 日宣布推出 Claude Ship。其中 Code Review 已正式可用，新增的 PR Steward 和 Claude Approvals 处于测试阶段：前者处理失败的持续集成、合并冲突和审查意见，后者按仓库里的策略文件决定哪些变更可以批准。TechCrunch 报道，该功能向 Claude Team 和 Enterprise、且代码在 GitHub 上的仓库开放；官方建议审批功能先以只观察模式运行。",
                meta: "Anthropic 官方 · TechCrunch · 2026-11-23",
              },
              {
                lead: "03",
                title: "OpenAI 与思科开源 Shirudo：不停机为 Linux 系统加临时防护",
                detail: "OpenAI 与思科 11 月 23 日发布开源运行时 Shirudo。它基于 eBPF，让安全团队先测试再由人工批准，把临时防护加载到正在运行的系统上，而不必等待补丁或重启。官方称，在受控测试中，由 Codex 生成的防护在 Elasticsearch 保持运行的情况下，挡住了一次 Java4Shell 利用尝试。",
                meta: "OpenAI 官方博客 · 2026-11-23",
              },
              {
                lead: "04",
                title: "DeepMind：用 Gemini 4 智能体团队改进量子算法，并用 Lean 证明",
                detail: "DeepMind 11 月 23 日撰文称，多个独立的 Gemini 4 智能体团队改进了已知量子算法，再用 Lean 做形式化验证，并开源了相关库、问题说明和已验证解。官方给出的结果包括：惯性约束聚变相关线路的计算成本降至约 1/11.8，纠错量子比特需求由 5650 降到 4338；对细胞色素 P450 的模拟改进约 2.5 倍；对一种特定 Grover 实现加速 2.57 倍，对 arcsin 例程加速 290 倍。官方同时提醒，这些算法仍超出早期纠错量子计算机很可能具备的资源。",
                meta: "Google DeepMind 官方博客 · 2026-11-23",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "GLM-5.4: Toward Generalized Coding with Our First Loop Transformer", site: "Z.ai / 智谱", date: "2026-11-23", href: "https://z.ai/blog/glm-5.4" },
              { title: "Introducing Claude Ship", site: "Anthropic", date: "2026-11-23", href: "https://claude.com/resources/articles/introducing-claude-ship" },
              { title: "Anthropic launches Claude Ship, letting AI agents review, fix, and approve code changes", site: "TechCrunch", date: "2026-11-23", href: "https://techcrunch.com/2026/11/23/anthropic-launches-claude-ship-letting-ai-agents-review-fix-and-approve-code-changes/" },
              { title: "OpenAI and Cisco introduce Shirudo", site: "OpenAI", date: "2026-11-23", href: "https://openai.com/index/introducing-shirudo/" },
              { title: "Finding faster quantum algorithms with agents and formal verification", site: "Google DeepMind", date: "2026-11-23", href: "https://deepmind.google/blog/finding-faster-quantum-algorithms-with-agents-and-formal-verification/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="芯片公司治权、汽车出海、手机发布和浏览器竞争规则">
          <Rows
            rows={[
              {
                lead: "01",
                title: "英伟达董事会一致恢复黄仁勋总裁、首席执行官及董事职务",
                detail: "英伟达 11 月 23 日宣布，董事会在与黄仁勋多轮讨论后一致表决，即日起恢复其总裁、首席执行官和董事职务；董事长琼斯表示，过程中听取了美国政府高层意见，并认为复职不构成国家安全风险。公司称，针对黄仁勋被指成为外国情报行动目标的独立调查将继续，并将新设国家安全与出口管制委员会、招聘首席合规官。CNBC 报道，财务长 Colette Kress 曾代理首席执行官 11 天，将继续担任财务长；消息公布后，周一英伟达股价上涨 31%，纳斯达克指数上涨逾 6%。",
                meta: "英伟达官方新闻室 · CNBC · 2026-11-23",
              },
              {
                lead: "02",
                title: "日经：今年 1–9 月中国品牌汽车在 39 国份额超过日本",
                detail: "《日本经济新闻》11 月 23 日根据美国机构 Mobility Global 的数据报道，在可比较的 93 个国家中，中国品牌 1–9 月新车份额在 39 个市场超过日本，日本品牌则在 54 个市场保持领先；其中 14 个市场是今年首次反超，8 个位于欧洲。德国中国品牌份额升至 6%、日本降至 5%，意大利中国品牌升至 12%，巴西升至 19%；中国车企同期海外销量 434 万辆，同比增 51%。新华社对这篇报道作了转述。",
                meta: "日经中文网 · 新华社 · 2026-11-23",
              },
              {
                lead: "03",
                title: "荣耀发布 700 系列，国补后售价 2899 元起",
                detail: "荣耀发布 700、700S 和 700 Pro，官方称全系配备 AI 灵动背屏，并给出国补到手价：700S 为 2899 元起，700 为 3199 元起，700 Pro 为 4099 元起；首销期为 11 月 27 日至 12 月 31 日。《北京商报》报道，发布会于 11 月 23 日举行。",
                meta: "荣耀官网 · 北京商报 · 2026-11-23",
              },
              {
                lead: "04",
                title: "欧洲联盟致信欧委会，要求对苹果启动 DMA 正式执法",
                detail: "Open Web Advocacy 11 月 23 日发表公开信，联同其称代表约 4.5 万至 5.5 万家欧盟企业和组织的签署方，要求欧委会立即对苹果启动正式执法程序。信件写明：自 2024 年 3 月 7 日 DMA 合规期限以来，尚无浏览器厂商能够把欧盟现有用户从 WebKit 迁到自己的引擎。苹果方面则强调，替代引擎须满足隐私和安全要求。",
                meta: "Open Web Advocacy · 2026-11-23",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director", site: "NVIDIA Newsroom", date: "2026-11-23", href: "https://nvidianews.nvidia.com/news/nvidia-board-reinstates-jensen-huang-as-president-ceo-and-board-director" },
              { title: "Nvidia reinstates Jensen Huang as CEO; Colette Kress remains CFO", site: "CNBC", date: "2026-11-23", href: "https://www.cnbc.com/2026/11/23/nvidia-jensen-huang-returns-colette-kress-cfo.html" },
              { title: "中国车在39国的份额超过日本车", site: "日经中文网", date: "2026-11-23", href: "https://cn.nikkei.com/china/ccompany/64816-2026-11-23-09-05-55.html" },
              { title: "日媒：中国新车份额在全球39个市场超越日本", site: "新华网", date: "2026-11-23", href: "https://www.news.cn/world/20261123/efd5c3451c9c43faa56b7556a3e0b682/c.html" },
              { title: "“潮趣影像轻旗舰”荣耀700系列发布：全系大换代 首销国补价2899元起", site: "荣耀官网", date: "2026-11-23", href: "https://www.honor.com/cn/news/honor-700-launch/" },
              { title: "Europe Rallies for a Free and Competitive Web on iOS", site: "Open Web Advocacy", date: "2026-11-23", href: "https://open-web-advocacy.org/blog/europe-rallies-for-a-free-and-competitive-web-on-ios/" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="欧洲制裁与防务、中新合作，以及海湾航运的新消息">
          <Rows
            rows={[
              {
                lead: "01",
                title: "欧盟委员会公布第 22 轮对俄制裁方案",
                detail: "冯德莱恩 11 月 23 日代表欧委会介绍第 22 轮制裁方案，重点是切断战争融资、加强隔离并强化执行：约 60 家俄罗斯银行将被禁止交易并移出 SWIFT；扩大对加密和支付网络的限制；能源服务禁令延伸到炼油等基础设施，并首次覆盖电力服务；再列入 70 多艘「影子船队」船舶，并提议禁止为在俄罗斯投保的油轮提供服务。方案还包括对俄罗斯前战斗人员的签证限制，以及禁止俄罗斯团队和运动员以俄罗斯旗帜参加欧盟境内体育赛事。这是委员会提出的方案，仍需成员国继续磋商。",
                meta: "欧盟委员会主席声明 · 2026-11-23",
              },
              {
                lead: "02",
                title: "北约将向波兰部署一架空中预警机",
                detail: "路透社 11 月 23 日报道，波兰副国防部长帕维尔·扎莱夫斯基在布鲁塞尔会后表示，北约将向波兰提供一架 AWACS 预警机。北约发言人随后确认，欧洲盟军最高司令格陵克维奇已批准前置部署。报道写明，事因是 11 月 20 日三枚俄罗斯 Kh-101 导弹落入波兰。",
                meta: "路透社 · 2026-11-23",
              },
              {
                lead: "03",
                title: "中新第 22 届双边合作联委会达成 29 项成果",
                detail: "《联合早报》报道，新加坡与中国在 11 月 23 日举行的第 22 届双边合作联合委员会会议上达成 29 项成果。其中，新加坡企发局、雄安新区管委会和天津生态城管委会将共建双向经济走廊，连接京津冀与东南亚；会议还宣布新加坡食品局批准进口海南冷冻和冰鲜禽肉、猪肉及禽蛋。",
                meta: "联合早报 · 2026-11-24",
              },
              {
                lead: "04",
                title: "伊朗称霍尔木兹海峡再有三艘油轮触雷起火",
                detail: "第一财经援引央视新闻报道，伊朗伊斯兰革命卫队海军称，当地时间 24 日凌晨的过去数小时内，三艘油轮在霍尔木兹海峡触雷后爆炸起火：一艘靠近海峡南岸，两艘在海峡东部，并称事发时这些船只处于美军空中掩护和护航之下。这是伊朗方面的说法，目前尚未看到独立核实结果。半岛电视台的即时报道也转述了相关宣称。",
                meta: "第一财经 / 央视新闻 · 半岛电视台 · 2026-11-24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Statement by President von der Leyen on the 22nd package of sanctions against Russia", site: "欧盟委员会", date: "2026-11-23", href: "https://cyprus.representation.ec.europa.eu/news/statement-president-von-der-leyen-22nd-package-sanctions-against-russia-2026-11-23_en" },
              { title: "NATO to send early-warning system aircraft to Poland after missiles incident", site: "Reuters", date: "2026-11-23", href: "https://www.reuters.com/3fec1b0a85a0/business/aerospace-defense/nato-send-early-warning-system-aircraft-poland-after-missiles-incident-2026-11-23/" },
              { title: "11月24日今日早汇", site: "联合早报", date: "2026-11-24", href: "https://www.zaobao.com.sg/specials/global/daily-brief/20261124" },
              { title: "伊朗称三艘油轮在霍尔木兹海峡发生爆炸", site: "第一财经", date: "2026-11-24", href: "https://www.yicai.com/news/103451154.html" },
              { title: "Iran war live: Iran says three ships catch fire after hitting Hormuz mines", site: "Al Jazeera", date: "2026-11-24", href: "https://www.aljazeera.com/news/liveblog/2026/11/24/iran-war-live-iran-says-three-ships-catch-fire-after-hitting-hormuz-mines" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="文学组织分裂、文物返还，以及即将开放的城市博物馆">
          <Rows
            rows={[
              {
                lead: "01",
                title: "逾百位作家宣布成立 PEN Writes US，从 PEN America 分裂",
                detail: "《卫报》11 月 23 日报道，包括塔-奈希西·科茨、M. 杰森和杰奎琳·伍德森在内的一百多位作家与文学界人士宣布成立 PEN Writes US。该组织称，将以国际笔会宪章中「同一人类、和平平等地生活在同一世界」的愿景为指引，并表示在建设新家园期间得到国际笔会支持。报道指出，分裂背景是 PEN America 内部围绕加沙战争及其他议题的紧张关系。",
                meta: "The Guardian · 2026-11-23",
              },
              {
                lead: "02",
                title: "希腊在旧卫城博物馆启用仪式上重申永久归还帕台农雕塑",
                detail: "欧洲新闻台报道，希腊总理米佐塔基斯 11 月 23 日在旧卫城博物馆启用仪式上再次提出归还并重新组合帕台农雕塑，称这是「重大且不可谈判的国家目标」，并明确表示：任何承认外国对这些国宝拥有所有权的方案都不可接受。",
                meta: "Euronews · 2026-11-23",
              },
              {
                lead: "03",
                title: "Portishead 加入 “No Music For Genocide”，在以色列下架流媒体专辑",
                detail: "NME 11 月 23 日报道，Portishead 已加入该文化抵制行动。以色列媒体《国土报》称，该乐队三张录音室专辑近日已无法在当地的 Spotify、Apple Music 及其 YouTube 页面收听；活动方随后在 Instagram Story 中确认乐队加入。乐队成员 Geoff Barrow 也在自己的 Instagram Story 中表达了抵制立场。",
                meta: "NME · 2026-11-23",
              },
              {
                lead: "04",
                title: "伦敦博物馆 Smithfield 新馆将于 11 月 28 日免费开放",
                detail: "伦敦博物馆已宣布，位于 Smithfield 总市场的常设展厅将于 11 月 28 日开放，项目造价 4.37 亿英镑，由伦敦金融城市政府和市长萨迪克·汗合作推动。《卫报》在开放前夕刊出建筑评述，介绍这座由菜市场改建而成的新馆。相邻的禽类市场部分计划 2028 年开放。",
                meta: "London Museum · The Guardian · 2026-11-23/24",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Over 100 writers from PEN America to form splinter group over Gaza tensions", site: "The Guardian", date: "2026-11-23", href: "https://www.theguardian.com/books/2026/nov/23/pen-america-gaza-splinter-group" },
              { title: "‘Return the Marbles’: Greece renews demand for Parthenon relics at Acropolis Museum reopening", site: "Euronews", date: "2026-11-23", href: "https://www.euronews.com/2026/11/23/return-the-marbles-greece-renews-demand-for-parthenon-relics-at-acropolis-museum-reopening" },
              { title: "Portishead join ‘No Music For Genocide’ campaign as music disappears from platforms in Israel", site: "NME", date: "2026-11-23", href: "https://www.nme.com/news/music/portishead-join-no-music-for-genocide-campaign-as-music-disappears-from-platforms-in-israel-3976716" },
              { title: "London Museum in Smithfield will open its doors on 28 November 2026", site: "London Museum", date: "2026-06-18", href: "https://www.londonmuseum.org.uk/about/press/press-releases/london-museum-smithfield-will-open-doors/" },
              { title: "Take me to the fatberg! The £437m new Museum of London is an astonishing sight", site: "The Guardian", date: "2026-11-23", href: "https://www.theguardian.com/artanddesign/2026/nov/24/fatberg-museum-of-london-astonishing-smithfields-architecture" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="《GTA6》的首个正式补丁与销量估计，以及一款今日开服的生存手游">
          <Rows
            rows={[
              {
                lead: "01",
                title: "《GTA6》推出首个正式版本更新 01.002.002",
                detail: "Rockstar 客服于 11 月 23 日更新了《侠盗猎车手 VI》的启动后补丁说明，修复多项崩溃、天气长时间不变、自动存档异常、推进剧情或解锁任务的电话无法触发、无法摆脱通缉、健身房硬拉杆无法使用，以及同伴不交出可出售给销赃人的袋子等问题。《GTA Wiki》和 Polygon 将其记为 PS5 上的 01.002.002、Xbox 上的 1.0.2.2。",
                meta: "Rockstar 官方支持页面 · 2026-11-23",
              },
              {
                lead: "02",
                title: "第三方估计：《GTA6》首周末销量约 4490 万份",
                detail: "GameSpot 11 月 23 日援引 Alinea Analytics 的 Rhys Elliott 估计，截至首个周末，《GTA6》销量为 4490 万份，其中 PS5 约 3370 万、Xbox Series X|S 约 1120 万，并估计前四日营收约 40 亿美元。这是独立机构估计，不是 Take-Two 的新官方数据；上周官方公布的是首日零售销售额 37.9 亿美元，以及 3250 万份预购。",
                meta: "GameSpot / Alinea Analytics · 2026-11-23",
              },
              {
                lead: "03",
                title: "《饥困荒野》按官方定档于今日 10 时开服",
                detail: "该作为 Klei 正版授权的《饥荒》手游，官方此前已定档 11 月 24 日上线。小米游戏中心刊出的官方 FAQ 写明：今日 10:00 开服，支持微信和 QQ 登录，同一账号更换设备后可继续使用原角色；游戏只按登录方式区分 QQ 区和微信区，两区可加好友、组队。FAQ 同时提醒，正式客户端升至 1.30.1，测试和抢先体验服数据不能继承。",
                meta: "饥困荒野官方定档 · 小米游戏中心 FAQ",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Grand Theft Auto VI Launch Updates (PS5 / XBOX Series X|S)", site: "Rockstar Games Support", date: "2026-11-23", href: "https://support.rockstargames.com/articles/sN5pEdFYZdlvijKXd6xpJ/grand-theft-auto-vi-launch-updates-ps5-xbox-series-x-or-s" },
              { title: "GTA 6 Is Approaching An Absurd New Sales Milestone, Report Says", site: "GameSpot", date: "2026-11-23", href: "https://www.gamespot.com/articles/gta-6-is-approaching-an-absurd-new-sales-milestone-report-says/" },
              { title: "《饥困荒野》正式定档 11月24日！冒险家们，久等啦！", site: "TapTap 官方资讯", date: "2026-10-21", href: "https://www.taptap.cn/moment/861994896829975845" },
              { title: "【饥困荒野】11月24日正式上线FAQ", site: "小米游戏中心", date: "2026-11-20", href: "https://game.xiaomi.com/viewpoint/1583120045_1795143600138_9" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：量化与低精度推理" id="learn" caption="接着前几天的连续批处理、PagedAttention、PD 分离、前缀缓存和投机解码，看权重和激活如何被压窄，从而减轻显存与带宽压力">
          <Callout lead="它在链路中的位置" tone="info">
            前几期处理的是调度和 KV：连续批处理负责把空槽补上，PagedAttention 给 KV 分页，PD 分离避免长 Prefill 打断生成，前缀缓存避免重复计算提示，投机解码则减少大模型必须串行运行的次数。它们都还默认一件事：每次计算都要反复把体积很大的高精度权重从显存里读出来。量化处在更下面的一层——它改变的是张量怎么存、怎么被内核读走，以及矩阵乘用多宽的数值格式来算。
          </Callout>

          <Diagram
            direction="horizontal"
            nodes={[
              { id: "ckpt", label: "高精度权重", detail: "FP16 / BF16 检查点", kind: "terminal" },
              { id: "calib", label: "校准与量化", detail: "AWQ / GPTQ 等", kind: "box" },
              { id: "hbm", label: "低比特存储", detail: "INT4/INT8/FP8 + scale", kind: "box" },
              { id: "gemm", label: "GEMM 内核", detail: "反量化或低精度张量核", kind: "box" },
              { id: "out", label: "激活继续后传", detail: "也可再量化激活 / KV", kind: "terminal" },
            ]}
            edges={[
              { from: "ckpt", to: "calib", label: "离线" },
              { from: "calib", to: "hbm", label: "打包写入" },
              { from: "hbm", to: "gemm", label: "按层读取" },
              { from: "gemm", to: "out", label: "一路输出" },
            ]}
          />

          <Section heading="对照：显存占用、权重流量与阶段瓶颈" caption="切换查看示意图；70B 体积和 4 倍流量都是示意换算，论文数字单独列在下面">
            <Segmented
              value={quantView}
              onChange={setQuantView}
              options={[
                { value: "memory", label: "显存占用" },
                { value: "traffic", label: "权重流量" },
                { value: "bound", label: "阶段瓶颈" },
              ]}
            />
            {renderQuant(theme, quantView)}
            <Text>{QUANT_CAPTION[quantView]}</Text>
          </Section>

          <Section heading="底层机制与数据流转">
            <Steps
              steps={[
                { title: "先决定压什么：权重、激活，还是 KV", detail: "只量化权重，激活仍用 FP16，是最常见、也最容易接到现有 Decode 服务上的路径。若要把 Prefill 的矩阵乘也打满低精度张量核，就需要 W8A8 或 FP8。上下文很长时，KV 往往比压过的权重要更抢显存。" },
                { title: "用校准数据确定 scale，并保护容易出错的通道", detail: "训练后量化通常不必重训。AWQ 会根据激活大小，找出少数更重要的权重通道并先放大再量化；GPTQ 则逐层用近似二阶信息，补偿截断带来的误差。校准集和真实任务差太远，线上精度就可能对不上。" },
                { title: "低比特权重连同 scale 一并放入显存", detail: "线上服务读到的不再是完整 FP16 矩阵，而是打包后的 INT4/INT8/FP8 块。scale 和零点体积很小，但必须对齐到内核约定的分组大小，否则数值会对不齐。" },
                { title: "GEMM 时边读边还原，或直接走低精度计算", detail: "Weight-only 路径里，内核常在寄存器里把 INT4 乘上 scale，还原后再做乘加。FP8/INT8 路径则尽量让张量核直接算。算完的激活继续进入下一层；若也对激活或 KV 量化，还要再做一次范围估计和裁剪。" },
              ]}
            />
          </Section>

          <Section heading="论文中的量化结果与示意换算" caption="论文数字来自原文；示意换算已单独标明，二者不能混用">
            <Table
              columns={["来源", "口径", "结果", "务必记住"]}
              rows={[
                ["示意换算（本页）", "70B 参数，只计权重、不计 scale 与 KV", "FP16 约 140GB，INT8 约 70GB，INT4 约 35GB；权重流量约为 4 : 2 : 1", "这是帮助建立数量级的算术，不是某张卡上的实测占用"],
                ["GPTQ（Frantar 等人，2022）", "OPT/GPT 类模型，生成推理相对 FP16", "175B 的 FP16 权重约占 326GB（按 1024 进位）；可在约 4 个 GPU 小时内量化到 3 或 4 bit；A100 上端到端约 3.25 倍，A6000 上约 4.5 倍", "这是该论文在特定模型与实现上的结果，不是任意线上集群的保证"],
                ["AWQ（Lin 等人，MLSys 2024）", "4 bit 只量化权重，配合 TinyChat 内核", "作者称保护约 1% 的重要权重就能显著降低量化误差；相对 Hugging Face 的 FP16 实现，在桌面和移动 GPU 上可获得超过 3 倍加速", "加速来自量化后的内核与打包方式，不能理解成「所有 4 bit 方法都有 3 倍」"],
                ["和前几期的关系", "Decode 常受显存带宽限制", "权重量化减少每次生成都要搬运的字节；它不代替连续批处理、PD 分离或投机解码，但会改变这些机制面对的显存账本", "若 Prefill 已把算力打满，或 KV 随长上下文占主导，只压权重的收益会变小"],
              ]}
            />
            <Text>
              可以这样建立直觉：Decode 往往在等显存，把权重从 16 bit 收到 4 bit，理想情况下每次读权重的时间可降到约四分之一；但反量化、KV 读取和内核效率会把这个上界削掉一块，所以论文里更常见的是 2 倍到 3 倍出头，而不是 4 倍。
            </Text>
          </Section>

          <Section heading="工程代价与适用边界">
            <Rows
              rows={[
                { lead: "代价", title: "要为校准、内核和维护单独付账，精度也不能默认「无损」", detail: "GPTQ、AWQ 都需要校准数据和一次离线转换；上线后还要有匹配的 GEMM 内核，否则只是省了磁盘，跑起来并不快。量化几乎都会带来误差，必须用和线上任务接近的评测集检查，尤其是长上下文、工具调用和代码。分组 scale、词表、归一化层和个别敏感模块，常常要单独处理。" },
                { lead: "适用", title: " Decode 受带宽限制、或高精度权重大到装不进显存时，最值得做", detail: "把 70B、175B 这类模型塞进更少的 GPU，或在同一张卡上留出更多 KV 空间，是最直接的收益。小 batch 在线生成往往更接近内存瓶颈，只量化权重就常常够用。FP8/INT8 的权重-激活量化，则更适合要打满张量核的 Prefill 或大 batch。" },
                { lead: "边界", title: "算力已经打满、激活离群值很大，或评测集和业务差太远时，收益会消失甚至变差", detail: "Prefill 很重、batch 很大时，系统可能早已不是在等显存，只压权重加速有限。激活或 KV 的粗暴低比特更容易伤质量。不同 GPU 代数支持的原生格式也不同，一套 checkpoint 不能假定在所有硬件上同样快。量化也不能替代前几期讲过的调度和缓存：它改变的是每个词要搬多少数据，而不是请求该怎么排队。" },
              ]}
            />
            <LinkCards
              links={[
                { title: "AWQ: Activation-aware Weight Quantization for LLM Compression and Acceleration", site: "arXiv / MLSys 2024", date: "2024", href: "https://arxiv.org/abs/2306.00978" },
                { title: "GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers", site: "arXiv / IST Austria", date: "2022", href: "https://arxiv.org/abs/2210.17323" },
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
              { value: "quant", label: "量化机制" },
              { value: "metric", label: "指标与方法" },
              { value: "news", label: "今日新闻" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路或事件中的作用"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}
    </Page>
  );
}
