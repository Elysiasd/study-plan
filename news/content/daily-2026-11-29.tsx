import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type NStr = "4" | "8";
type Shard = "seq" | "zigzag";
type SStr = "32K" | "128K" | "1M";
type CStr = "4" | "8" | "16" | "32";
type Link = "nvlink" | "ib";
type GlossCat = "all" | "cp" | "sys" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

const S_VAL: Record<SStr, number> = { "32K": 32768, "128K": 131072, "1M": 1048576 };
const LINK_BW: Record<Link, number> = { nvlink: 3e11, ib: 5e10 };
const LINK_NAME: Record<Link, string> = { nvlink: "节点内 NVLink（按 300 GB/s 有效带宽示意）", ib: "跨节点 400Gb/s IB/RoCE（按 50 GB/s 示意）" };
const PEAK = 4e14; // 示意：注意力内核有效算力 400 TFLOPS
const D_MODEL = 8192; // 示意：64 头 × 128
const KV_DIM = 1024; // 示意：8 个 KV 头 × 128（GQA）

function fmtMs(x: number): string {
  if (x >= 1000) return (x / 1000).toFixed(2) + " s";
  if (x >= 10) return x.toFixed(0) + " ms";
  if (x >= 1) return x.toFixed(1) + " ms";
  return x.toFixed(2) + " ms";
}

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function renderRing(theme: Theme, n: number, step: number) {
  const c = theme.dataviz.categorical;
  const cx = 230, cy = 190, r = 130;
  const pos = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
  return (
    <svg width="100%" viewBox="0 0 720 390" role="img" aria-label="Ring Attention 环形传递 KV 块示意">
      <text x="20" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={17} fontWeight={theme.weight.medium}>{"第 " + (step + 1) + " / " + n + " 步：Q 块原地不动，KV 块沿环顺时针传一格"}</text>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={c[1]} strokeDasharray="6 5" strokeWidth={1.6} />
      {pos.map((p, i) => {
        const kv = (i - step + n) % n;
        const w = n === 8 ? 78 : 96;
        return (
          <g key={"g" + i}>
            <rect x={p.x - w / 2} y={p.y - 26} width={w} height={52} rx={9} fill={c[0]} fillOpacity={0.12} stroke={c[0]} />
            {txt(theme, p.x, p.y - 9, "GPU " + i, 12, "middle", theme.text.primary)}
            {txt(theme, p.x, p.y + 7, "Q" + i + " 常驻", 11, "middle")}
            <rect x={p.x - 26} y={p.y + 11} width={52} height={13} rx={4} fill={c[2]} fillOpacity={0.35} />
            {txt(theme, p.x, p.y + 21, "KV" + kv, 10, "middle", theme.text.primary)}
          </g>
        );
      })}
      <g>
        {txt(theme, 420, 70, "本步每张卡同时做两件事：", 13, "start", theme.text.primary)}
        <rect x={420} y={84} width={14} height={14} rx={3} fill={c[0]} fillOpacity={0.5} />
        {txt(theme, 442, 96, "计算：FlashAttention(Q_i, 当前 KV 块)", 12)}
        <rect x={420} y={108} width={14} height={14} rx={3} fill={c[1]} fillOpacity={0.6} />
        {txt(theme, 442, 120, "通信：send 当前 KV → 下一卡，recv 上一卡的 KV", 12)}
        {txt(theme, 420, 150, "双缓冲让两者重叠：只要单步计算 ≥ 单步传输，", 12)}
        {txt(theme, 420, 168, "通信就被「藏」在计算后面。", 12)}
        {txt(theme, 420, 204, "在线 softmax 累加：", 13, "start", theme.text.primary)}
        {txt(theme, 420, 224, "每行维护最大值 m、指数和 l 与输出 O，", 12)}
        {txt(theme, 420, 242, "新块到来按 exp(m_old − m_new) 修正后合并，", 12)}
        {txt(theme, 420, 260, n + " 步后结果与整段注意力精确一致（非近似）。", 12)}
        {txt(theme, 420, 296, "反向：KV 再绕一圈，dK / dV 随行，", 12)}
        {txt(theme, 420, 314, "最终回到所属卡；dQ 在本地累加。", 12)}
      </g>
    </svg>
  );
}

function renderMatrix(theme: Theme, n: number, step: number) {
  const c = theme.dataviz.categorical;
  const size = n === 8 ? 34 : 56;
  const x0 = 90, y0 = 60;
  const cells = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const at = (i - j + n) % n;
      const masked = j > i;
      const now = at === step;
      const done = at < step;
      const fill = masked ? theme.text.secondary : now ? c[3] : done ? c[0] : "none";
      const op = masked ? 0.12 : now ? 0.75 : done ? 0.35 : 0;
      cells.push(
        <g key={"c" + i + "_" + j}>
          <rect x={x0 + j * size} y={y0 + i * size} width={size - 3} height={size - 3} rx={4} fill={fill} fillOpacity={op} stroke={theme.text.secondary} strokeOpacity={0.35} />
          {i === j && !masked ? <polygon points={(x0 + j * size + size - 3) + "," + (y0 + i * size) + " " + (x0 + j * size + size - 3) + "," + (y0 + i * size + size - 3) + " " + (x0 + j * size) + "," + (y0 + i * size)} fill={theme.text.secondary} fillOpacity={0.15} /> : null}
        </g>
      );
    }
  }
  const h = y0 + n * size + 70;
  return (
    <svg width="100%" viewBox={"0 0 720 " + h} role="img" aria-label="注意力块矩阵：行是各卡的 Q 块，列是 KV 块">
      <text x="20" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>注意力分块矩阵（顺序切分 + 因果掩码）</text>
      {txt(theme, 20, 46, "行 = GPU i 上的 Q 块，列 = KV 块；橙色 = 本步在算，蓝色 = 已算完，灰色 = 因果掩码整块跳过", 12)}
      {Array.from({ length: n }, (_, i) => txt(theme, x0 - 10, y0 + i * size + size / 2 + 4, "GPU" + i, 11, "end"))}
      {Array.from({ length: n }, (_, j) => txt(theme, x0 + j * size + size / 2 - 1, y0 + n * size + 14, "KV" + j, 10, "middle"))}
      {cells}
      {txt(theme, x0 + n * size + 24, y0 + 20, "看灰色区：顺序切分下，", 12, "start", theme.text.primary)}
      {txt(theme, x0 + n * size + 24, y0 + 40, "GPU0 只有 1 块有效计算，", 12)}
      {txt(theme, x0 + n * size + 24, y0 + 60, "GPU" + (n - 1) + " 有 " + n + " 块；", 12)}
      {txt(theme, x0 + n * size + 24, y0 + 80, "每步要等最忙的卡，", 12)}
      {txt(theme, x0 + n * size + 24, y0 + 100, "其余卡在空等。", 12)}
      {txt(theme, x0 + n * size + 24, y0 + 130, "对角块只算下三角一半。", 12)}
    </svg>
  );
}

function renderLoad(theme: Theme, n: number, shard: Shard) {
  const c = theme.dataviz.categorical;
  const work = Array.from({ length: n }, (_, i) => (shard === "seq" ? 4 * i + 2 : 2 * n));
  const maxW = 4 * n - 2;
  const avg = 2 * n;
  const bw = 600 / n;
  const H = 170;
  return (
    <svg width="100%" viewBox="0 0 720 280" role="img" aria-label="因果注意力下各卡计算量对比">
      <text x="20" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>{shard === "seq" ? "顺序切分：每卡计算量差到约 " + (maxW / 2).toFixed(0) + " 倍" : "Zigzag 切分：每卡计算量完全相同"}</text>
      {txt(theme, 20, 46, "单位：小块注意力（序列切成 " + 2 * n + " 小段，对角块记 0.5）", 12)}
      <line x1={60} y1={60 + H - (avg / maxW) * H} x2={680} y2={60 + H - (avg / maxW) * H} stroke={c[3]} strokeDasharray="5 4" />
      {txt(theme, 682, 64 + H - (avg / maxW) * H, "平均", 11, "start", c[3])}
      {work.map((w, i) => {
        const hh = (w / maxW) * H;
        return (
          <g key={"b" + i}>
            <rect x={70 + i * bw} y={60 + H - hh} width={bw * 0.62} height={hh} rx={4} fill={shard === "seq" ? c[0] : c[2]} fillOpacity={0.7} />
            {txt(theme, 70 + i * bw + bw * 0.31, 55 + H - hh, String(w), 11, "middle", theme.text.primary)}
            {txt(theme, 70 + i * bw + bw * 0.31, 60 + H + 16, "GPU" + i, 11, "middle")}
            {txt(theme, 70 + i * bw + bw * 0.31, 60 + H + 32, shard === "seq" ? "段 " + 2 * i + "," + (2 * i + 1) : "段 " + i + "," + (2 * n - 1 - i), 10, "middle")}
          </g>
        );
      })}
    </svg>
  );
}

function renderTiming(theme: Theme, comp: number, comm: number, n: number) {
  const c = theme.dataviz.categorical;
  const steps = Math.min(n, 8);
  const unit = Math.max(comp, comm);
  const W = 600 / steps;
  const sc = (x: number) => (x / unit) * (W - 6);
  return (
    <svg width="100%" viewBox="0 0 720 200" role="img" aria-label="环上每一步的计算与通信时间对比">
      <text x="20" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>{comm <= comp ? "通信被计算完全掩盖" : "通信比计算长：每步都会暴露等待"}</text>
      {txt(theme, 20, 46, "前 " + steps + " 步时间线（单层、单向前向，示意）", 12)}
      {txt(theme, 60, 92, "计算", 12, "end", theme.text.primary)}
      {txt(theme, 60, 142, "通信", 12, "end", theme.text.primary)}
      {Array.from({ length: steps }, (_, t) => {
        const x = 70 + t * W;
        return (
          <g key={"t" + t}>
            <rect x={x} y={76} width={Math.max(2, sc(comp))} height={24} rx={4} fill={c[0]} fillOpacity={0.7} />
            {t < steps - 1 ? <rect x={x} y={126} width={Math.max(2, sc(comm))} height={24} rx={4} fill={comm <= comp ? c[2] : c[3]} fillOpacity={0.7} /> : null}
            {txt(theme, x + 2, 172, "步 " + (t + 1), 10)}
          </g>
        );
      })}
      {txt(theme, 70, 192, "最后一步无需再传；步长 = max(计算, 通信)，所以计算要大于通信才划算", 11)}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "cp", term: "上下文并行（CP）", meaning: "把一条很长的输入序列按 token 切成几段，分给几张卡各算一段。", why: "长上下文训练里，激活显存随序列长度上涨，CP 让每卡只存 S/N 的激活。" },
  { cat: "cp", term: "Ring Attention", meaning: "各卡的 Q 留在本地，K/V 块沿环一卡传一卡，边传边算。", why: "N 步后每个 Q 块见过全部 KV，结果精确；传输可与计算重叠。" },
  { cat: "cp", term: "在线 softmax", meaning: "不等所有分数到齐，分批算 softmax，再用最大值修正项合并。", why: "让分块注意力能逐块累加，是 FlashAttention 和 Ring Attention 的共同基础。" },
  { cat: "cp", term: "因果掩码", meaning: "生成模型里，每个 token 只能看见它前面的 token。", why: "使注意力矩阵上三角整块作废，顺序切分会造成各卡忙闲不均。" },
  { cat: "cp", term: "Zigzag / 负载均衡切分", meaning: "把序列切成 2N 段，第 i 卡拿第 i 段和倒数第 i 段，一头一尾搭配。", why: "每卡的有效计算量相等；Llama 3 与 Megatron-Core 都用这种分法。" },
  { cat: "cp", term: "DeepSpeed Ulysses", meaning: "用 All-to-All 把「按序列切」临时换成「按注意力头切」，算完再换回。", why: "通信量不随卡数线性增长，但并行度受注意力头（GQA 下是 KV 头）数量限制。" },
  { cat: "cp", term: "All-gather 式 CP", meaning: "先把所有卡的 K、V 收齐，再用本地 Q 一次性计算。", why: "通信无法重叠，但易于支持文档掩码等复杂掩码；GQA 下 KV 小，Llama 3 采用此法。" },
  { cat: "sys", term: "GQA（分组查询注意力）", meaning: "多个查询头共用一组 K/V 头，减少 K/V 的数量。", why: "本期示意配置 64 个 Q 头、8 个 KV 头，要传的 KV 只有 Q 的 1/8。" },
  { cat: "sys", term: "P2P send/recv", meaning: "两张卡点对点直接传数据，不需全体参与。", why: "Ring 方案的每一步就是一对异步 send/recv。" },
  { cat: "sys", term: "双缓冲", meaning: "准备两块缓冲区：一块在算，一块在收下一份数据。", why: "让通信与计算并行进行，是「藏住」通信的关键。" },
  { cat: "sys", term: "Roofline 交叉点 c*", meaning: "单步计算时间恰好等于单步通信时间时的每卡块长。", why: "计算随 c² 增长、通信随 c 增长，c 大于 c* 时通信可被掩盖。" },
  { cat: "sys", term: "NVLink / IB / RoCE", meaning: "NVLink 是节点内 GPU 直连；IB、RoCE 是跨服务器的高速网络。", why: "CP 组优先放在 NVLink 域内，跨节点时要用更长的块来掩盖通信。" },
  { cat: "sys", term: "CP×DP 梯度归约", meaning: "CP 组内各卡用同一份权重算不同 token，权重梯度要合并。", why: "Megatron 把 CP 维度并入数据并行的梯度归约组一起做。" },
  { cat: "news", term: "蒸馏（distillation）", meaning: "用更强模型的回答当训练数据来训练自己的模型。", why: "路透称美国厂商加强反蒸馏防护，拖慢部分中国模型的发布节奏。" },
  { cat: "news", term: "临时措施（provisional measures）", meaning: "国际法庭在正式判决前，为防止损害扩大而下达的临时命令。", why: "国际海洋法法庭驳回阿根廷叫停福克兰海域油田的请求。" },
  { cat: "news", term: "AI Gateway", meaning: "放在应用和各家模型 API 之间的统一入口，管路由、权限、额度和日志。", why: "微软把它从 API 管理中拆出成独立 Azure 服务。" },
  { cat: "news", term: "游戏税收抵免", meaning: "政府按游戏开发支出的一定比例减免企业税负。", why: "法国两大游戏行业组织要求把比例从 30% 提到 40%。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [nStr, setNStr] = useState<NStr>("4");
  const [step, setStep] = useState<string>("0");
  const [shard, setShard] = useState<Shard>("seq");
  const [sStr, setSStr] = useState<SStr>("128K");
  const [cStr, setCStr] = useState<CStr>("8");
  const [link, setLink] = useState<Link>("nvlink");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  const n = Number(nStr);
  const st = Math.min(Number(step), n - 1);
  const S = S_VAL[sStr];
  const cp = Number(cStr);
  const chunk = S / cp;
  const compMs = ((4 * chunk * chunk * D_MODEL) / PEAK) * 1000;
  const commBytes = 2 * chunk * KV_DIM * 2;
  const commMs = (commBytes / LINK_BW[link]) * 1000;
  const cStar = PEAK / (8 * LINK_BW[link]);

  return (
    <Page
      title="每日资讯 · 2026-11-29"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 28 日上午至 11 月 29 日上午约 24 小时内五个领域的要闻，并用可交互的环形图、分块矩阵和计算/通信时间线讲解长上下文训练中的上下文并行（Ring Attention）。"
    >
      <Callout lead="今日主线" tone="info">
        路透称美国算力新规与反蒸馏防护正拖慢智谱、月之暗面的旗舰模型；日本拟给 AI 法加罚则，海外企业也受约束。神舟二十三号、二十四号乘组完成在轨交接。以色列内塔尼亚胡提议让对手先当总理，澳大利亚维多利亚州工党 12 年执政结束，台湾地区地方选举出炉。每日一学讲上下文并行：百万 token 的序列如何拆到多张卡上算注意力。
      </Callout>

      <Metrics
        metrics={[
          { value: "约 3 万亿", label: "GLM-5.5 设计参数规模", detail: "据路透援引知情人士，原定本月发布、尚未推出" },
          { value: "18 : 3", label: "海洋法法庭驳回阿根廷请求的票数", detail: "福克兰（马尔维纳斯）海域 Sea Lion 油田" },
          { value: fmtMs(compMs) + " vs " + fmtMs(commMs), label: "CP 单步计算 vs 通信", detail: "随下方选择实时变化，按示意模型与带宽计算" },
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
            { label: "AI 每日一学：上下文并行与 Ring Attention", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "路透：算力新规与反蒸馏拖慢中国旗舰模型；日本 AI 法拟加罚则；Gemini 可替用户打电话；Anthropic 推出 Claude Ship；DeepSeek 灰度测试额度显示", "算力获取、监管与智能体权限边界同时收紧或成形"],
              ["科技", "神舟二十三号、二十四号在轨交接；马斯克称谷歌想租更多 SpaceX 算力；Azure AI Gateway 独立 GA；三星测试照片改视角；电视开机广告禁令生效", "航天常态化，算力租赁成新生意，模型网关成为企业基础设施"],
              ["政治", "内塔尼亚胡提议轮值让艾森科特先任总理；维多利亚州联盟党大胜；台湾地区地方选举结果；海洋法法庭驳回阿根廷；胡塞称袭击利雅得", "以色列政局可能换人，澳洲地方政坛变天，南大西洋与红海周边仍有摩擦"],
              ["人文", "霍尔·卡西米执掌 2028 威尼斯双年展；上山博物馆开放；刘震云获花地文学榜年度长篇；巴斯奇亚紫外线隐藏图像展；北爱艺术资助被暂扣", "艺术话语权、文明探源与公共文化经费都有新变化"],
              ["游戏", "Rockstar 谈 GTA 6 犯罪档案系统与漫长开发；法国游戏业要求税收抵免提到 40%；Switch 2 GameCube 库加入《Wave Race》", "超级大作的设计取舍、欧洲产业政策与经典游戏复刻"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="算力管制、监管罚则、会打电话的助手与 PR 智能体">
          <Rows
            rows={[
              { lead: "01", title: "路透独家：算力新规与反蒸馏防护拖慢智谱、月之暗面", detail: "知情人士称，智谱原计划本月发布约 3 万亿参数的 GLM-5.5，至今未发，部分原因是美国厂商加强了反蒸馏防护；11 月 19 日生效的美国算力规则可能让它推迟到 2027 年初或更晚。月之暗面靠租用海外算力训练，若被切断，大版本间隔可能从 6 个月拉长到 1 年以上，Kimi K4 或推到 2027 年年中。两家均未回应。", meta: "Reuters（经 Yahoo Finance）· TrendForce · 2026-11-27/28" },
              { lead: "02", title: "日本拟修订 AI 法引入罚则，海外企业也纳入", detail: "内阁府工作组的骨子案提出：高性能 AI 服务在日本使用达到一定程度的海外企业也须采取安全措施、报告重大危害；罚则只针对不配合政府报告要求或不服从命令的情形，不惩罚开发和使用本身。具体罚款额骨子案未定。日本从「促进为主」的 AI 法向有约束力的监管迈了一步。", meta: "The Japan Times · Nikkei Asia · 内阁府资料 · 2026-11-28" },
              { lead: "03", title: "Gemini「Tasks」可替用户给本地商家打电话", detail: "在 Gemini App 切到 Tasks，就能让它致电商家查库存、询价或预约；用户先审核通话计划，Gemini 通话时会表明自己是 AI，结束后给出摘要和转写。目前仅限美国符合条件的用户，部分州不可用。技术源自 Google Duplex，AI 助手开始替人与真人商家沟通。", meta: "Google 官方博客 · Gemini 帮助中心 · Google Research" },
              { lead: "04", title: "Anthropic 推出 Claude Ship：审 PR、修 PR、管合并分给不同智能体", detail: "Code Review 正式可用；PR Steward 能修复失败的 CI、合并冲突和评审意见，但不能批准或合并；Claude Approvals 按仓库策略把关合并，后两者面向 Team/Enterprise 公测。修的不批、批的不修，智能体权限按职责拆开。", meta: "Anthropic 官方介绍与文档" },
              { lead: "05", title: "DeepSeek 灰度测试「消耗额度」显示；豆包接入剪映", detail: "DeepSeek 安卓 App 灰度上线每轮对话消耗额度查询，个人对话目前仍免费，被外界视为付费模式的铺垫。字节豆包则接入剪映官方插件，可以用自然语言剪视频、生成多轨草稿。国内 AI 应用开始认真考虑怎么收费、怎么接入生产工具。", meta: "IT之家 · 36氪 · 2026-11-28" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Exclusive-US chip curbs, distillation crackdown threaten Chinese AI model development, sources say", site: "Reuters / Yahoo Finance", href: "https://finance.yahoo.com/news/exclusive-us-chip-curbs-distillation-071923947.html" },
              { title: "Distillation Crackdown, U.S. Curbs Hit China's AI Roadmaps", site: "TrendForce", date: "2026-11-27", href: "https://www.trendforce.com/news/2026/11/27/news-distillation-crackdown-u-s-curbs-hit-chinas-ai-roadmaps-z-ai-moonshot-face-potential-model-delays/" },
              { title: "Japan to revise AI law to introduce penalties", site: "The Japan Times", date: "2026-11-28", href: "https://www.japantimes.co.jp/news/2026/11/28/japan/politics/japan-revise-ai-law-penalties/" },
              { title: "AI firms with poor safeguards face inspections under Japan draft law", site: "Nikkei Asia", href: "https://asia.nikkei.com/business/technology/artificial-intelligence/ai-firms-with-poor-safeguards-face-inspections-under-japan-draft-law" },
              { title: "制度の在り方検討ワーキンググループ 資料", site: "内阁府", href: "https://www8.cao.go.jp/cstp/ai/ai_expert_wg/seido_4kai/shiryo1.pdf" },
              { title: "How to use Tasks in Gemini for personal assistance", site: "Google Blog", href: "https://blog.google/innovation-and-ai/products/gemini-app/tasks-in-gemini-free-new-features/" },
              { title: "Ask Gemini to make phone calls to businesses", site: "Gemini Apps Help", href: "https://support.google.com/gemini/answer/18961634?hl=en" },
              { title: "Introducing Claude Ship", site: "Anthropic", href: "https://claude.com/resources/articles/introducing-claude-ship" },
              { title: "PR Steward", site: "Claude Code Docs", href: "https://code.claude.com/docs/en/pr-steward" },
              { title: "IT早报 1128：DeepSeek 灰度测试「消耗额度」等", site: "IT之家", href: "https://www.ithome.com/1/033/784.htm" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="空间站轮换、算力租赁、模型网关与消费电子">
          <Rows
            rows={[
              { lead: "01", title: "神舟二十三号与神舟二十四号航天员完成在轨交接", detail: "11 月 28 日，两个乘组交接中国空间站「钥匙」。朱杨柱留轨开展一年期驻留试验，与汤洪波、武毅共同执行神舟二十四号任务；巴基斯坦航天员穆罕默德·齐尚·阿里随神舟二十三号乘组返回。一年期驻留是为更长时间的载人任务积累数据。", meta: "中国载人航天官网 · 新华网 · 央视网 · 2026-11-28" },
              { lead: "02", title: "马斯克：谷歌想向 SpaceX 租更多算力", detail: "马斯克称谷歌「表达了兴趣」，但没有给出规模、价格和时间。据 CNBC 与 SEC 文件，谷歌已签约租用约 11 万块英伟达 GPU 及配套设施，2026 年 10 月至 2029 年 6 月每月支付 9.2 亿美元。算力出租正成为 SpaceX 新的收入来源。", meta: "CNBC · SEC 文件 · 2026-11-28" },
              { lead: "03", title: "微软 Azure AI Gateway 作为独立服务正式可用", detail: "它从 API Management 中拆出，成为独立的全托管服务，覆盖 17 个区域，提供模型别名、路由与故障切换、访问控制、预算、遥测和 MCP 工具联邦。企业同时用多家模型时，统一入口成了标准配置。", meta: "Microsoft Tech Community · InfoQ" },
              { lead: "04", title: "三星测试 Recompose：给拍完的照片换角度", detail: "据 The Verge，三星正在测试一项 AI 相机功能，可以改变已拍照片的取景角度。生成式 AI 正在把「拍下的瞬间」变成可以再加工的素材，照片真实性的讨论会更多。", meta: "The Verge · 2026-11-28" },
              { lead: "05", title: "有线电视与 IPTV 开机广告禁令生效", detail: "开机广告禁令正式生效，开机即看广告的体验将被取消。这是近年整治电视「套娃收费」和操作复杂问题的延续。", meta: "IT之家 · 36氪 · 2026-11-28" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "神舟二十三号和神舟二十四号航天员完成在轨交接", site: "中国载人航天", date: "2026-11-28", href: "https://www.cmse.gov.cn/xwzx/202611/t20261128_57909.html" },
              { title: "神舟二十三号和神舟二十四号航天员完成在轨交接", site: "新华网", href: "https://www.news.cn/20261128/4f7e971faee84c03ab4868d4f42bd105/c.html" },
              { title: "Musk says Google wants to rent more computing capacity from SpaceX", site: "CNBC", date: "2026-11-28", href: "https://www.cnbc.com/2026/11/28/musk-says-google-wants-to-rent-more-computing-capacity-from-spacex.html" },
              { title: "SpaceX agreement filing", site: "SEC", href: "https://www.sec.gov/Archives/edgar/data/1181412/000162828026041150/spacexagreementfwp.htm" },
              { title: "Azure AI Gateway is now generally available", site: "Microsoft Tech Community", href: "https://techcommunity.microsoft.com/blog/integrationsonazureblog/azure-ai-gateway-is-now-generally-available-ship-faster-stay-in-control/4572644" },
              { title: "Azure AI Gateway Reaches General Availability as a Standalone Service", site: "InfoQ", href: "https://www.infoq.com/news/2026/11/azure-ai-gateway-ga/" },
              { title: "Samsung is testing a feature that changes the angle of photos you've already taken", site: "The Verge", href: "https://www.theverge.com/tech/1045337/samsung-recompose-ai-camera" },
              { title: "9点1氪：DeepSeek或将推出付费模式，广电正式禁播电视开机广告", site: "36氪", href: "https://eu.36kr.com/zh/p/4088718976268932" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="以色列组阁、澳洲州选、台湾地区选举、南大西洋与红海">
          <Rows
            rows={[
              { lead: "01", title: "内塔尼亚胡提议轮值组阁，让艾森科特先任总理", detail: "内塔尼亚胡周六表示，愿与前总参谋长艾森科特组建团结政府，由对方先当总理、自己任候补总理，称原因是以色列面临「生存威胁」。艾森科特随即邀请利库德集团谈判，检验提议是否当真。这说明反对派组阁已逼近成功，执政时间最长的以色列总理正面临下台。", meta: "Reuters · Al Jazeera · Ynet · 2026-11-28" },
              { lead: "02", title: "澳大利亚维多利亚州：自由党-国家党联盟大胜，工党 12 年执政结束", detail: "杰丝·威尔逊将成为维州第 51 任州长，据澳媒统计联盟在 88 席下院拿下约 56 席，远超过半数所需的 45 席。维州长期是工党票仓，这一结果会被视为对联邦工党的警讯。", meta: "ABC News · Brisbane Times / SMH · 2026-11-28/29" },
              { lead: "03", title: "台湾地区地方选举：国民党守住台北，民进党有所斩获", detail: "国民党籍蒋万安以 781,312 票（53.72%）连任台北市长，领先民进党候选人约 11 万票。22 个县市中国民党拿下 11 个、民进党 10 个，新竹市由无党籍当选。", meta: "CNA · Taipei Times · 自由时报 · RTI · 2026-11-28/29" },
              { lead: "04", title: "国际海洋法法庭驳回阿根廷叫停福克兰（马尔维纳斯）海域油田的请求", detail: "法庭以 18 比 3 拒绝阿根廷针对 Sea Lion 油田项目的临时措施请求，认为争议实质要先裁定领土主权，缺乏初步管辖依据。英方记录钻探不早于 2027 年 3 月 21 日开始。阿根廷试图用海洋法绕开主权争议的路径受挫。", meta: "UN News · ITLOS 新闻稿 · The Guardian · AP · 2026-11-28" },
              { lead: "05", title: "胡塞武装称袭击利雅得机场和沙特能源设施，沙特称拦截导弹", detail: "胡塞方面宣称打击利雅得哈立德国王国际机场与能源目标，沙特防空称拦截来袭导弹，具体损失尚无官方完整说明。红海与海湾冲突外溢到沙特本土，地区航运与能源风险继续上升。", meta: "The Hindu · Dawn · 2026-11-28" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "At risk of losing power, Netanyahu makes unity appeal to rival Eisenkot", site: "Reuters", date: "2026-11-28", href: "https://www.reuters.com/3fec1b0a85a0/world/middle-east/risk-losing-power-netanyahu-makes-long-shot-unity-appeal-rival-eisenkot-2026-11-28/" },
              { title: "Netanyahu offers to rotate Israeli premiership with Gadi Eisenkot", site: "Al Jazeera", href: "https://www.aljazeera.com/news/2026/11/28/israels-eisenkot-offers-immediate-talks-with-netanyahu-to-test-seriousness" },
              { title: "Jess Wilson to become 51st Victorian premier as Coalition swept to state election victory", site: "ABC News", href: "https://www.abc.net.au/news/2026-11-28/jess-wilson-victorian-liberals-form-government-state-election/107438320" },
              { title: "Jess Wilson celebrates historic win as Labor's 12-year reign ends", site: "Brisbane Times", href: "https://www.brisbanetimes.com.au/politics/victoria/jess-wilson-celebrates-historic-win-as-labor-s-12-year-reign-comes-to-shuddering-end-20261129-p61hol.html" },
              { title: "KMT retains Taipei as ruling DPP makes gains in local elections", site: "CNA", href: "https://www.channelnewsasia.com/east-asia/taipei-mayor-reelected-taiwan-election-race-6589471" },
              { title: "DPP gains ground as KMT holds Taipei", site: "Taipei Times", href: "https://www.taipeitimes.com/News/front/archives/2026/11/29/2003868572" },
              { title: "Tribunal rejects Argentina's bid to halt oil drilling off Falkland Islands (Malvinas)", site: "UN News", href: "https://news.un.org/en/story/2026/11/1168895" },
              { title: "ITLOS Press Release 406", site: "ITLOS", href: "https://www.itlos.org/fileadmin/itlos/documents/press_releases_english/PR_406_en.pdf" },
              { title: "Saudi intercepts missiles as Houthis claim attacks on Riyadh airport, energy sites", site: "The Hindu", href: "https://www.thehindu.com/news/international/saudi-intercepts-missiles-as-houthis-claim-attacks-on-riyadh-airport-energy-sites/article71755751.ece" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="双年展、考古、文学与公共文化经费">
          <Rows
            rows={[
              { lead: "01", title: "霍尔·卡西米获任 2028 年威尼斯双年展艺术展策展人", detail: "沙迦艺术基金会主席、国际双年展协会主席霍尔·卡西米将策划第 62 届国际艺术展，成为首位执掌该展的阿拉伯女性。展期为 2028 年 4 月 8 日至 11 月 26 日，主题与艺术家名单尚未公布。", meta: "La Biennale di Venezia · Artsy · IBA" },
              { lead: "02", title: "上山国家考古遗址公园暨上山博物馆开放", detail: "浙江浦江的上山遗址以约万年前的早期稻作遗存闻名，博物馆展出近 300 件文物。同日广东「古粤溯流」、广西「九州攸同」等展览也相继开幕，文明探源成果正走向公众。", meta: "国家文物局 · 中新网 · 2026-11-28" },
              { lead: "03", title: "2026 花地文学榜揭晓：刘震云《咸的玩笑》获年度长篇小说", detail: "羊城晚报主办的花地文学榜举行年度盛典。这是国内较有影响的年度文学榜单之一，为年末阅读提供了一份参考。", meta: "羊城派 · 2026-11-28" },
              { lead: "04", title: "ICA Miami 开展「Basquiat: A Hidden World」", detail: "展览 11 月 29 日开幕，在紫外光下展示巴斯奇亚四幅画作中肉眼看不见的图像和文字，例如《Emblem》中隐藏的「invisible men」字样，展至 2027 年 2 月 15 日。技术检测为解读艺术家意图提供了新材料。", meta: "My Modern Met · Miami Art Week · Hoodline" },
              { lead: "05", title: "北爱尔兰艺术委员会因财政不确定暂扣艺术家资助", detail: "最高 1 万英镑的个人艺术家资助被暂缓发放，申请者只能等待进一步消息。地方财政吃紧，最先被压缩的往往是个体创作者。", meta: "The Irish Times · 2026-11-28" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Hoor Al-Qasimi appointed Curator of the Biennale Arte 2028", site: "La Biennale di Venezia", href: "https://www.labiennale.org/en/news/hoor-al-qasimi-appointed-curator-biennale-arte-2028" },
              { title: "Hoor Al Qasimi will curate the 2028 Venice Biennale", site: "Artsy", href: "https://www.artsy.net/article/artsy-editorial-hoor-al-qasimi-will-curate-2028-venice-biennale" },
              { title: "上山国家考古遗址公园暨上山博物馆开放", site: "国家文物局", date: "2026-11-28", href: "http://www.ncha.gov.cn/art/2026/11/28/art_723_206138.html" },
              { title: "文明探源新进展！专家解码「何以岭南」", site: "中新网", href: "https://www.chinanews.com.cn/sh/2026/11-28/10739410.shtml" },
              { title: "从花地来，向辽阔去：2026花地文学榜年度盛典", site: "羊城派", href: "https://ycpai.ycwb.com/content/ikimvjjtic/content_54359738.html" },
              { title: "Basquiat's Paintings Reveal Hidden Images Under UV Light in New Miami Exhibition", site: "My Modern Met", href: "https://mymodernmet.com/jean-michel-basquiat-a-hidden-world/" },
              { title: "Grants of up to £10,000 for Northern Ireland artists withheld", site: "The Irish Times", date: "2026-11-28", href: "https://www.irishtimes.com/culture/2026/11/28/grants-for-northern-ireland-artists-withheld-amid-financial-uncertainty/" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="大作设计取舍、欧洲产业政策与经典复刻">
          <Rows
            rows={[
              { lead: "01", title: "Rockstar 谈 GTA 6：犯罪档案系统可能被部分玩家拒绝，开发久到曾怀疑能否发售", detail: "Rockstar North 联合工作室负责人 Rob Nelson 对 VGC 说，这套系统「不会改变一切，但改变了 GTA 可以是什么」，是给愿意投入的玩家准备的附加选择。另据 Polygon，Rockstar 员工坦言漫长的开发期一度让团队怀疑游戏能否推出。", meta: "PC Gamer · Polygon · 2026-11-28" },
              { lead: "02", title: "法国两大游戏行业组织：把游戏税收抵免从 30% 提到 40%", detail: "SNJV 与 SELL 向 2027 年总统候选人提交建议，要求抵免比例提高到 40% 并保障到 2032 年，同时警告欧盟《数字公平法》提案可能重创欧洲游戏业。欧洲各国在用税收政策争夺游戏产能。", meta: "SELL 官网 · Level 1 · Warp Pipes · 2026-11-27/28" },
              { lead: "03", title: "Switch 2 的 GameCube 经典库加入《Wave Race: Blue Storm》", detail: "Switch Online + 扩展包会员可在 Switch 2 上免费游玩，这是该库第 12 款 GameCube 游戏，旧款 Switch 不支持。任天堂继续用经典库为会员服务增值。", meta: "Nintendo 官网 · VGC · Nintendo Life" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Rockstar knows GTA 6 players might 'reject' the morality system", site: "PC Gamer", date: "2026-11-28", href: "https://www.pcgamer.com/games/grand-theft-auto/rockstar-knows-gta-6-players-might-reject-the-morality-system-but-believes-it-changes-what-gta-can-be/" },
              { title: "GTA 6's Long Development Cycle Even Made Rockstar Question If It Would Ever Launch", site: "Polygon", href: "https://www.polygon.com/gta-6-rockstar-questioning-launch/" },
              { title: "Présidentielle 2027", site: "SELL", href: "https://www.sell.fr/news/presidentielle-2027" },
              { title: "Présidentielle 2027 : le jeu vidéo français présente ses propositions", site: "Level 1", href: "https://level-1.fr/presidentielle-2027-le-jeu-video-francais-presente-ses-propositions-et-alerte-sur-un-nouveau-reglement-europeen/" },
              { title: "Video game news digest: Saturday, November 28, 2026", site: "Warp Pipes", href: "https://warppipes.com/en/articles/video-game-news-digest-2026-11-28" },
              { title: "Nintendo Switch Online + Expansion Pack November Update", site: "Nintendo", href: "https://www.nintendo.com/us/whatsnew/a-storm-is-brewing-heres-the-latest-update-for-nintendo-switch-online-expansion-pack-members/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：上下文并行与 Ring Attention" id="learn" caption="往期讲过推理调度、KV 管理、PD 分离、前缀缓存、投机解码、量化、ZeRO/FSDP、FlashAttention、MoE 通信与流水线并行；本期讲长上下文训练的第四个并行维度：沿序列切分">
          <Callout lead="一句话" tone="info">
            TP 切权重、PP 切层、DP 切样本，但一条 128K 甚至 1M token 的序列，激活本身就塞不进一张卡。上下文并行（CP）沿序列维度把 token 分到 N 张卡上；MLP 等逐 token 运算本地就能做，唯一要跨卡的是注意力，因为每个 token 要看到之前所有 token 的 K、V。
          </Callout>

          <Section heading="① 在训练链路中的位置与核心瓶颈">
            <Rows
              rows={[
                { lead: "显存", title: "激活随序列长度线性涨", detail: "每层要保存 [s, h] 级别的激活供反向使用。s 从 8K 拉到 128K，激活放大 16 倍；重计算能省一部分，但省不掉注意力本身的输入。CP 让每卡只保留 S/N。" },
                { lead: "计算", title: "注意力 FLOPs 随 S² 涨", detail: "序列一长，注意力在总计算中的占比迅速上升。CP 把 S² 的计算均摊到 N 张卡，但因果掩码让各段的工作量天然不均。" },
                { lead: "通信", title: "每个 Q 都需要全部的 K/V", detail: "这是 CP 唯一的跨卡依赖。三种做法：Ring 逐块 P2P 传（可重叠）、先 All-gather 收齐（不可重叠但简单）、Ulysses 用 All-to-All 改成按头切。" },
              ]}
            />
          </Section>

          <Section heading="② 交互：环上的 KV 怎么转" caption="选择 CP 卡数 N 和第几步，观察每张卡此刻持有哪块 KV、注意力矩阵已经算到哪里">
            <Segmented value={nStr} onChange={(v) => { setNStr(v); setStep("0"); }} options={[{ value: "4", label: "N = 4" }, { value: "8", label: "N = 8" }]} />
            <Segmented value={String(st)} onChange={setStep} options={Array.from({ length: n }, (_, i) => ({ value: String(i), label: "步 " + (i + 1) }))} />
            {renderRing(theme, n, st)}
            {renderMatrix(theme, n, st)}
          </Section>

          <Section heading="③ 因果掩码下的负载均衡：前后对比" caption="切换顺序切分与 Zigzag 切分，看每张卡的有效计算量">
            <Segmented value={shard} onChange={setShard} options={[{ value: "seq", label: "顺序切分（前）" }, { value: "zigzag", label: "Zigzag 切分（后）" }]} />
            {renderLoad(theme, n, shard)}
            <Text>
              把序列切成 2N 段，第 i 卡拿第 i 段和第 2N−1−i 段：靠前的段几乎不用算，靠后的段要算很多，一头一尾配对后每卡恰好相同。Llama 3 论文与 Megatron-Core 都采用这种分法。
            </Text>
          </Section>

          <Section heading="④ 工程流程示意">
            <Steps
              steps={[
                { title: "切分：输入 token 按 Zigzag 分给 CP 组", detail: "位置编码要用全局位置号，不能用卡内的局部下标，否则 RoPE 会错位。" },
                { title: "逐 token 层本地算", detail: "Embedding、LayerNorm、MLP（以及 TP 内的通信）只看自己的 token，CP 组内无需通信。" },
                { title: "注意力：N 步环形交换", detail: "第 t 步用本地 Q 和当前 KV 块调用 FlashAttention 内核，同时异步发出当前 KV、接收下一块；双缓冲让传输与计算重叠。" },
                { title: "在线 softmax 合并", detail: "每步输出带上 log-sum-exp，按最大值修正后累加到 O；最后一步结束后得到精确的注意力输出。" },
                { title: "反向与梯度归约", detail: "KV 再绕环一次，dK、dV 随之流转回到原卡；各卡用同一份权重算不同 token，权重梯度在 CP×DP 组上一起归约。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 量化直觉：通信能不能被藏住" caption="示意配置：hidden 8192（64 个 Q 头）、8 个 KV 头（GQA）、head_dim 128、BF16、注意力内核有效算力 400 TFLOPS；单层、按完整块计，数字仅用于建立直觉">
            <Segmented value={sStr} onChange={setSStr} options={[{ value: "32K", label: "S = 32K" }, { value: "128K", label: "S = 128K" }, { value: "1M", label: "S = 1M" }]} />
            <Segmented value={cStr} onChange={setCStr} options={[{ value: "4", label: "CP = 4" }, { value: "8", label: "CP = 8" }, { value: "16", label: "CP = 16" }, { value: "32", label: "CP = 32" }]} />
            <Segmented value={link} onChange={setLink} options={[{ value: "nvlink", label: "节点内 NVLink" }, { value: "ib", label: "跨节点 IB/RoCE" }]} />
            {renderTiming(theme, compMs, commMs, cp)}
            <Metrics
              metrics={[
                { value: (chunk / 1024).toFixed(chunk >= 1024 ? 0 : 1) + "K", label: "每卡块长 c = S/CP", detail: "token 数" },
                { value: fmtMs(compMs), label: "单步计算", detail: "4·c²·8192 FLOPs ÷ 400 TFLOPS（示意）" },
                { value: fmtMs(commMs), label: "单步传 KV", detail: (commBytes / 1048576).toFixed(1) + " MiB ÷ " + LINK_NAME[link] },
                { value: "≈ " + Math.round(cStar) + " token", label: "交叉点 c*", detail: "c* = 算力 ÷（8 × 带宽），块长大于它即可掩盖通信" },
              ]}
            />
            <Text>
              计算随 c² 增长、通信随 c 增长，所以块越长越好藏。GQA 进一步把要传的 KV 缩小到 Q 的 1/8。真正危险的是短序列配大 CP、或者 CP 组跨节点：块长一旦逼近 c*，每一步都在等网络。
            </Text>
          </Section>

          <Section heading="⑥ 三种实现对比与工程代价">
            <Table
              columns={["方案", "通信方式", "能否与计算重叠", "主要限制", "代表实现"]}
              rows={[
                ["Ring（P2P）", "N−1 轮相邻卡 send/recv KV", "能，双缓冲", "需负载均衡切分；复杂掩码难写；每步都依赖相邻链路", "Ring Attention 论文；Megatron-Core cp_comm_type=p2p"],
                ["All-gather", "一次性收齐全部 K、V", "不能，延迟在关键路径上", "每卡要放下全量 KV（GQA 下可接受）", "Llama 3 训练；Megatron-Core all_gather"],
                ["Ulysses（A2A）", "All-to-All 把序列切换成按头切", "部分", "并行度 ≤ 注意力头数（GQA 下受 KV 头数约束）", "DeepSpeed Ulysses；Megatron-Core a2a"],
                ["分层 a2a+p2p", "组内 A2A、组间 Ring", "部分", "配置复杂，需设分层大小", "Megatron-Core / Megatron Bridge"],
              ]}
            />
            <Rows
              rows={[
                { lead: "放置", title: "CP 组尽量放在 NVLink 域内", detail: "TP 通常已经占据节点内带宽，CP 与 TP 抢链路时要权衡；跨节点 CP 需要更长的块，或者用分层方案把 A2A 留在节点内。" },
                { lead: "掩码", title: "文档掩码、滑动窗口让 Ring 变复杂", detail: "多条短文档拼成长序列训练时，很多块可整块跳过，但会再次打乱负载均衡。Llama 3 正是为灵活支持文档掩码而选了 All-gather。" },
                { lead: "边界", title: "短序列不值得开 CP", detail: "序列只有几 K 时，激活不是瓶颈，CP 只会带来额外通信和更小的内核规模（GPU 利用率下降）。CP 通常在长上下文扩展阶段才打开。" },
              ]}
            />
          </Section>

          <Section heading="⑦ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "Ring Attention with Blockwise Transformers for Near-Infinite Context", site: "arXiv 2310.01889", date: "2023", href: "https://arxiv.org/abs/2310.01889" },
                { title: "DeepSpeed Ulysses: System Optimizations for Enabling Training of Extreme Long Sequence Transformer Models", site: "arXiv 2309.14509", date: "2023", href: "https://arxiv.org/abs/2309.14509" },
                { title: "Context Parallel Overview", site: "Megatron Core 文档", href: "https://docs.nvidia.com/megatron-core/developer-guide/latest/user-guide/features/context_parallel.html" },
                { title: "The Llama 3 Herd of Models（3.3 节：All-gather 式 CP 与 2×CP 切分）", site: "arXiv 2407.21783", date: "2024", href: "https://arxiv.org/abs/2407.21783" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {tab === "all" || tab === "learn" ? (
        <Section heading="专业名词讲解表" id="glossary" caption="按类别筛选本期出现的关键术语">
          <Segmented
            value={glossCat}
            onChange={setGlossCat}
            options={[
              { value: "all", label: "全部" },
              { value: "cp", label: "CP 机制" },
              { value: "sys", label: "通信与系统" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
