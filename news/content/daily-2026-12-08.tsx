import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type PathK = "intra" | "rail" | "cross" | "pxn";
type Place = "tpnvl" | "tpnet" | "dpnet";
type GlossCat = "all" | "hw" | "net" | "par" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

// ---------- ① 带宽层级（厂商规格，换算成「每 GPU 单向」） ----------
// NVLink 每 GPU 双向带宽：Hopper 900 GB/s、Blackwell 1,800 GB/s、Vera Rubin 3,000 GB/s（初步规格）——NVIDIA NVLink 页面
// DGX H100：每 GPU 一张 ConnectX-7，400 Gb/s ——NVIDIA DGX H100 用户指南；400 Gb/s ÷ 8 = 50 GB/s（单向）
const BW = [
  { l: "NVLink 4（Hopper）", v: 450, note: "官方 900 GB/s 双向 ÷ 2", k: 0 },
  { l: "NVLink 5（Blackwell）", v: 900, note: "官方 1,800 GB/s 双向 ÷ 2", k: 1 },
  { l: "NVLink 6（Vera Rubin）", v: 1500, note: "官方 3,000 GB/s 双向 ÷ 2（初步规格）", k: 4 },
  { l: "网卡 400 Gb/s（DGX H100 每 GPU 1 张）", v: 50, note: "400 Gb/s ÷ 8", k: 3 },
];

function renderBandwidth(theme: Theme) {
  const c = theme.dataviz.categorical;
  const max = 1500;
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="每 GPU 单向带宽对比：NVLink 4 为 450 GB/s，NVLink 5 为 900，NVLink 6 为 1500，400G 网卡为 50">
      {txt(theme, 16, 22, "每块 GPU 的「出口」有多宽？（GB/s，单向；由官方规格换算）", 13.5, "start", theme.text.primary)}
      {BW.map((b, i) => {
        const y = 42 + i * 46;
        const w = Math.max(4, (b.v / max) * 400);
        return (
          <g key={b.l}>
            {txt(theme, 16, y + 16, b.l, 12, "start", theme.text.primary)}
            <rect x="250" y={y + 2} width={w} height="20" rx="4" fill={c[b.k]} fillOpacity={0.75} />
            {txt(theme, 256 + w, y + 17, b.v + " GB/s", 12, "start", theme.text.primary)}
            {txt(theme, 250, y + 37, b.note, 10.5)}
          </g>
        );
      })}
      {txt(theme, 16, 236, "同一台 DGX H100 里：NVLink 450 GB/s vs 网卡 50 GB/s，差 9 倍。这个落差决定了「哪种并行通信放在哪一层」。", 11.5, "start", c[3])}
    </svg>
  );
}

// ---------- ② 拓扑：节点内 NVSwitch + 节点间 rail-optimized leaf/spine ----------
const PATHS: Record<PathK, { label: string; hops: string; bw: string; note: string }> = {
  intra: { label: "节点内：A.GPU1 → A.GPU6", hops: "1 跳（NVSwitch）", bw: "按 NVLink 450 GB/s 单向", note: "TP、EP 的首选：不碰网卡。" },
  rail: { label: "同 rail 跨节点：A.GPU2 → B.GPU2", hops: "1 跳（rail-2 leaf）", bw: "按网卡 50 GB/s 单向", note: "SuperPOD 文档：同一 SU 内，每条 rail 到其他 31 台节点都只隔一跳。" },
  cross: { label: "跨 rail：A.GPU2 → B.GPU5", hops: "3 跳（leaf → spine → leaf）", bw: "网卡 50 GB/s，且与他人争 spine", note: "跨节点又跨 rail 的流量要经过 spine 层，ECMP 哈希不均时容易拥塞。" },
  pxn: { label: "PXN 改道：A.GPU2 ⇒ A.GPU5 → B.GPU5", hops: "NVLink 1 跳 + rail-5 leaf 1 跳", bw: "先走 NVLink，再走目标 rail 网卡", note: "NCCL 的 PXN：先用 NVLink 把数据挪到与目标同 rail 的本机 GPU，再发出去，避开 spine。" },
};

function renderTopo(theme: Theme, p: PathK) {
  const c = theme.dataviz.categorical;
  const hot = c[3];
  const gA = (i: number) => 36 + i * 40;
  const gB = (i: number) => 396 + i * 40;
  const lf = (r: number) => 52 + r * 88;
  const sp = (s: number) => 120 + s * 160;
  const isHotRail = (node: "A" | "B", i: number) =>
    (p === "rail" && i === 2) || (p === "cross" && ((node === "A" && i === 2) || (node === "B" && i === 5))) || (p === "pxn" && i === 5);
  const hotLeafSpine = (r: number, s: number) => p === "cross" && s === 1 && (r === 2 || r === 5);
  const nvHot = (node: "A" | "B", i: number) => node === "A" && ((p === "intra" && (i === 1 || i === 6)) || (p === "pxn" && (i === 2 || i === 5)));
  const gpuHot = (node: "A" | "B", i: number) => {
    if (p === "intra") return node === "A" && (i === 1 || i === 6);
    if (p === "rail") return i === 2;
    if (p === "cross") return (node === "A" && i === 2) || (node === "B" && i === 5);
    return (node === "A" && (i === 2 || i === 5)) || (node === "B" && i === 5);
  };
  const node = (n: "A" | "B", x0: number, gx: (i: number) => number) => (
    <g>
      <rect x={x0} y="214" width="336" height="112" rx="10" fill={theme.fill.secondary} fillOpacity={0.45} stroke={theme.text.tertiary} />
      {txt(theme, x0 + 10, 230, "节点 " + n + "（8×GPU，NVLink 域）", 11.5, "start", theme.text.primary)}
      <rect x={x0 + 10} y="294" width="316" height="22" rx="5" fill={c[1]} fillOpacity={0.22} stroke={c[1]} />
      {txt(theme, x0 + 168, 309, "NVSwitch ×4（GPU 间全互联，每卡 900 GB/s 双向）", 10.5, "middle", theme.text.primary)}
      {Array.from({ length: 8 }).map((_, i) => (
        <g key={i}>
          <line x1={gx(i)} y1="272" x2={gx(i)} y2="294" stroke={nvHot(n, i) ? hot : c[1]} strokeWidth={nvHot(n, i) ? 3.5 : 1.2} />
          <rect x={gx(i) - 15} y="240" width="30" height="32" rx="5" fill={gpuHot(n, i) ? hot : c[0]} fillOpacity={gpuHot(n, i) ? 0.5 : 0.22} stroke={gpuHot(n, i) ? hot : c[0]} />
          {txt(theme, gx(i), 260, "G" + i, 10.5, "middle", theme.text.primary)}
        </g>
      ))}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 340" role="img" aria-label={"rail-optimized 胖树拓扑示意，高亮路径：" + PATHS[p].label}>
      {[0, 1, 2, 3].map((s) => (
        <g key={"s" + s}>
          <rect x={sp(s) - 50} y="10" width="100" height="28" rx="6" fill={c[4]} fillOpacity={0.2} stroke={c[4]} />
          {txt(theme, sp(s), 29, "Spine " + s, 11.5, "middle", theme.text.primary)}
        </g>
      ))}
      {Array.from({ length: 8 }).map((_, r) =>
        [0, 1, 2, 3].map((s) => (
          <line key={"ls" + r + s} x1={lf(r)} y1="100" x2={sp(s)} y2="38" stroke={hotLeafSpine(r, s) ? hot : theme.text.tertiary} strokeWidth={hotLeafSpine(r, s) ? 3.5 : 0.6} strokeOpacity={hotLeafSpine(r, s) ? 1 : 0.5} />
        )),
      )}
      {Array.from({ length: 8 }).map((_, r) => (
        <g key={"l" + r}>
          <rect x={lf(r) - 36} y="100" width="72" height="26" rx="6" fill={c[2]} fillOpacity={0.2} stroke={c[2]} />
          {txt(theme, lf(r), 118, "Leaf·rail" + r, 10.5, "middle", theme.text.primary)}
        </g>
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <g key={"w" + i}>
          <line x1={gA(i)} y1="240" x2={lf(i)} y2="126" stroke={isHotRail("A", i) ? hot : c[2]} strokeWidth={isHotRail("A", i) ? 3.5 : 0.9} strokeOpacity={isHotRail("A", i) ? 1 : 0.55} />
          <line x1={gB(i)} y1="240" x2={lf(i)} y2="126" stroke={isHotRail("B", i) ? hot : c[2]} strokeWidth={isHotRail("B", i) ? 3.5 : 0.9} strokeOpacity={isHotRail("B", i) ? 1 : 0.55} />
        </g>
      ))}
      {node("A", 12, gA)}
      {node("B", 372, gB)}
    </svg>
  );
}

// ---------- ③ 交互：把通信放在哪一层（全部为示意数字） ----------
// 示意模型：hidden 8192、每个 micro-batch 4096 token、BF16、80 层、TP=8；每层前向 2 次 + 反向 2 次 AllReduce（Megatron 式 TP）
// 环形 AllReduce 每卡收发量 ≈ 2(n−1)/n × S；带宽取上面换算的单向理论值，不计延迟和效率损失
const S_TP = 4096 * 8192 * 2; // ≈ 67.1 MB
const RING8 = (2 * 7) / 8;
const MICRO = 8;
const TP_OPS = 80 * 4 * MICRO; // 每步 2560 次
// DP：70B 参数、TP=8 × PP=4 → 每卡 2.1875B 参数，BF16 梯度 ≈ 4.375 GB；DP=16，环形系数 2×15/16
const S_DP = (70e9 / 32) * 2;
const RING16 = (2 * 15) / 16;
const PLACE: Record<Place, { label: string; per: number; times: number; link: string; overlap: string; k: number }> = {
  tpnvl: { label: "TP=8 放在节点内（NVLink）", per: (S_TP * RING8) / 450e9, times: TP_OPS, link: "NVLink 450 GB/s", overlap: "在关键路径上，每层都要等", k: 1 },
  tpnet: { label: "TP=8 拆到 2 个节点（4+4，经网卡）", per: (S_TP * RING8) / 50e9, times: TP_OPS, link: "环上最慢一段：网卡 50 GB/s", overlap: "在关键路径上，每层都要等", k: 3 },
  dpnet: { label: "DP=16 放在节点间（梯度 AllReduce）", per: (S_DP * RING16) / 50e9, times: 1, link: "网卡 50 GB/s", overlap: "每步一次，可与反向计算重叠（分桶）", k: 2 },
};
function fmtMs(s: number) {
  const ms = s * 1000;
  return ms >= 100 ? Math.round(ms).toLocaleString("en-US") + " ms" : ms.toFixed(ms >= 10 ? 1 : 2) + " ms";
}

function renderPlace(theme: Theme, sel: Place) {
  const c = theme.dataviz.categorical;
  const keys: Place[] = ["tpnvl", "tpnet", "dpnet"];
  const tot = (k: Place) => PLACE[k].per * PLACE[k].times;
  const max = tot("tpnet");
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label={"每个训练步的通信时间示意，当前选中：" + PLACE[sel].label}>
      {txt(theme, 16, 22, "每个训练步的纯通信时间（示意：8 个 micro-batch，理论带宽，不计延迟）", 13, "start", theme.text.primary)}
      {keys.map((k, i) => {
        const y = 40 + i * 58;
        const w = Math.max(4, (tot(k) / max) * 430);
        const on = k === sel;
        return (
          <g key={k}>
            {txt(theme, 16, y + 14, PLACE[k].label, 12, "start", on ? theme.text.primary : theme.text.tertiary)}
            <rect x="16" y={y + 22} width={w} height="20" rx="4" fill={c[PLACE[k].k]} fillOpacity={on ? 0.85 : 0.3} />
            {txt(theme, 24 + w, y + 37, fmtMs(tot(k)) + "（" + fmtMs(PLACE[k].per) + " × " + PLACE[k].times.toLocaleString("en-US") + " 次）", 11.5, "start", on ? theme.text.primary : theme.text.tertiary)}
          </g>
        );
      })}
      {txt(theme, 16, 232, "同样是 TP，跨节点后单次 AllReduce 从约 0.26 ms 变成约 2.35 ms；DP 单次虽大，但一步只做一次，还能藏在反向计算后面。", 11)}
    </svg>
  );
}

// ---------- ④ 并行维度 → 放置层 ----------
function renderLayers(theme: Theme) {
  const c = theme.dataviz.categorical;
  const rows = [
    { l: "NVLink 域（节点内 / NVL72 机柜内）", s: "TP · EP（MoE All-to-All）· 部分 CP", k: 1, w: 560 },
    { l: "同 rail / 同 SU（leaf 一跳）", s: "跨节点 EP · PP 的点对点激活传递", k: 2, w: 610 },
    { l: "经 spine / 跨 SU / 跨 AI Zone", s: "DP / FSDP 的梯度归约（可重叠，可用 SHARP）", k: 4, w: 660 },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 212" role="img" aria-label="并行维度放置：TP 和 EP 放在 NVLink 域，PP 放在同 rail，DP 放在最外层">
      {txt(theme, 16, 22, "越频繁、越阻塞的通信，越往带宽最高的内层放", 13.5, "start", theme.text.primary)}
      {rows.map((r, i) => {
        const y = 40 + i * 50;
        const x = (720 - r.w) / 2;
        return (
          <g key={r.l}>
            <rect x={x} y={y} width={r.w} height="40" rx="8" fill={c[r.k]} fillOpacity={0.18} stroke={c[r.k]} />
            {txt(theme, 360, y + 17, r.l, 12.5, "middle", theme.text.primary)}
            {txt(theme, 360, y + 33, r.s, 11, "middle")}
          </g>
        );
      })}
      {txt(theme, 16, 204, "↑ 带宽高、规模小　　　↓ 规模大、带宽低、需要拥塞控制", 11, "start", theme.text.tertiary)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [path, setPath] = useState<PathK>("rail");
  const [place, setPlace] = useState<Place>("tpnvl");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const P = PLACE[place];

  return (
    <Page
      title="每日资讯 · 2026-12-08"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 7 日上午至 12 月 8 日上午约 24 小时内五个领域的要闻，并用拓扑图、带宽对比和可切换的通信时间对比讲解 GPU 集群网络。"
    >
      <Callout lead="今日主线" tone="info">
        特斯拉与 SpaceX 终止合并谈判，英伟达股价继续下挫，美股 23/5 交易上线。张国清兼任上海市委书记；萨克森-安哈尔特今天投票，AfD 可能拿下首个州长职位。Amodei 称只有中国一起、可核查的全球暂停才值得做。每日一学讲 GPU 集群网络：NVLink 和网卡之间差 9 倍带宽，这决定了 TP、EP、DP 该放在哪一层。
      </Callout>

      <Metrics
        metrics={[
          { value: "−10%", label: "特斯拉周一收跌", detail: "与 SpaceX 合并谈判终止，收于 368.12 美元（洛杉矶时报）" },
          { value: "220 架", label: "中国商飞航展首日订单", detail: "210 架 C919 + 10 架 C909（中国日报）" },
          { value: fmtMs(P.per * P.times), label: "每日一学 · " + P.label, detail: "每步纯通信时间（示意）；" + P.overlap },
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
            { label: "AI 每日一学：GPU 集群网络", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "Amodei：只有中国一起、可核查的全球暂停才值得做；OpenAI、英伟达、微软、Notion 承诺「可互操作上下文」；Bloomsbury 收到 Anthropic 首笔 720 万英镑和解款；Cohere 发布 Transcribe 2", "暂停之争开始讲条件；智能体平台开始谈可迁移；训练版权赔偿开始真正到账"],
              ["科技", "特斯拉与 SpaceX 终止合并谈判；英伟达再跌近 6%，万斯称黄仁勋未受调查；美股 23/5 交易上线；商飞航展首日拿下 220 架订单", "马斯克整合计划受挫，AI 龙头的治理风险在市场上发酵"],
              ["政治", "张国清兼任上海市委书记；萨克森-安哈尔特今日选州长，AfD 有望首次执政；国际刑事法院缔约国组建对美联络小组；以色列信任投票最早周四", "中国高层人事、德国极右翼和国际司法机构同时面临关口"],
              ["人文", "金球奖提名：《奥德赛》9 项领跑；肯尼迪中心荣誉首次移到体育馆举行；近 150 人联署反对 AI「人格」；以色列摄影家米哈·巴尔-阿姆去世", "颁奖季开跑，文化机构与 AI 伦理都卷入公共争论"],
              ["游戏", "索尼官方商店 PS5 新机售罄，改卖翻新机预购；暴雪 2027 年不办 BlizzCon；EA《钢铁侠》生成式 AI 披露被删；《守望先锋》预告联动《辐射》", "AI 数据中心抢内存，压力已经传到游戏机货架"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="暂停之争、智能体互通、版权赔款与开源语音">
          <Rows
            rows={[
              { lead: "01", title: "Amodei：Anthropic 和美国 AI 行业都不应单方面暂停；若有包括中国在内、可核查的全球暂停，就应该参与", detail: "他在 X 上说这种可能性「很低」，更现实的是「全球放缓」：民主国家强监管，靠芯片出口管制、打击蒸馏和加强实验室安全拖慢中国，从而为安全研究多争取一两年。这是头部实验室 CEO 第一次把「暂停」讲成有条件的选项。", meta: "路透 · TNW · 2026-12-07" },
              { lead: "02", title: "OpenAI、英伟达、微软、Notion 联合承诺「可互操作上下文」（Interoperable Context）", detail: "目标是让技能、插件和指令在不同 AI 智能体之间迁移：已有标准（MCP、AGENTS.md、Agent Skills 等）就采用和扩展，没有的就一起制定。目前还只是一份承诺，没有具体标准。它对应的是用户和企业换智能体时要从头再教一遍的锁定问题。", meta: "The Verge · 2026-12-07" },
              { lead: "03", title: "《哈利·波特》出版商 Bloomsbury 收到 Anthropic 首笔和解款 720 万英镑", detail: "来自 15 亿美元的 Bartz v. Anthropic 盗版书训练集体诉讼和解。Bloomsbury 有 14,087 种书在名单内，首轮每本约发放应得额的 70%（2,203.56 美元），公司此前预计总额约 1400 万英镑。这是最早确认到账的出版商之一。", meta: "TNW · 独立报 · 2026-12-07" },
              { lead: "04", title: "Cohere 发布开源语音转写模型 Transcribe 2，另推 4.5 亿参数的端侧 Nano 版", detail: "主模型仍是 20 亿参数，词错误率低于上一代，新增词级时间戳和自动语种识别。Cohere 称它在 HuggingFace OpenASR 排行榜上排名开源第一，并胜过 ElevenLabs Scribe v3（厂商自报）。开源语音识别正在追上闭源产品。", meta: "TechCrunch · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Anthropic CEO says US should only pause AI development if China does too", site: "Reuters", href: "https://www.reuters.com/world/china/anthropic-ceo-says-us-should-only-pause-ai-development-if-china-does-too-2026-12-07/" },
              { title: "Anthropic's Dario Amodei backs a global AI pause, but only if China joins", site: "TNW", href: "https://thenextweb.com/news/amodei-global-ai-pause-only-if-china-joins" },
              { title: "Nvidia, Microsoft, and OpenAI team up to connect AI agents", site: "The Verge", href: "https://www.theverge.com/ai-artificial-intelligence/1051371/nvidia-microsoft-openai-ai-agents-connect" },
              { title: "Bloomsbury receives £7.2M as Anthropic's book settlement starts paying out", site: "TNW", href: "https://thenextweb.com/news/bloomsbury-first-anthropic-settlement-payment" },
              { title: "Bloomsbury nets initial £7.2m payout from Anthropic in US copyright settlement", site: "The Independent", href: "https://www.independent.co.uk/news/business/bloomsbury-anthropic-claude-authors-london-b3097850.html" },
              { title: "Cohere updates its open source transcription model, launches a nano version", site: "TechCrunch", href: "https://techcrunch.com/2026/12/07/cohere-updates-its-open-source-transcription-model-launches-a-nano-version/" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="马斯克帝国、英伟达风波、交易时间与国产大飞机">
          <Rows
            rows={[
              { lead: "01", title: "特斯拉与 SpaceX 终止合并谈判，双方解散特别委员会", detail: "两家公司周一在几乎相同的监管文件中称无法就估值等条款达成一致。特斯拉收跌 10% 至 368.12 美元，SpaceX 跌 3%。这本可能是史上最大并购，马斯克想把机器人、汽车和火箭、星链、xAI 合到一起；双方合建的 Terafab 芯片厂不受影响。", meta: "路透 · 纽约时报 · 洛杉矶时报 · 2026-12-07" },
              { lead: "02", title: "英伟达再跌近 6%，副总统万斯称黄仁勋「没有受到调查」", detail: "英伟达上周五以内控「重大缺陷」为由推迟 10-Q 季报，并称正在重新评估在台湾的部分受管制产品出货；美光、AMD 等芯片股同日普跌。黄仁勋周四还要出席众议院情报委员会闭门听证。AI 龙头的公司治理问题正在拖累整个板块。", meta: "BBC · ABC 新闻 · Investopedia · 2026-12-07" },
              { lead: "03", title: "纳斯达克、NYSE Arca 等开始 23/5 交易：美股工作日每天可交易 23 小时", detail: "新时段自美东周日晚 9 点（北京时间周一上午 10 点）开始，每天只留一小时维护。亚洲投资者从此能在本地白天交易美股，盘后消息也会更快反映到价格上。", meta: "纳斯达克 · CNBC · 2026-12-06/07" },
              { lead: "04", title: "中国商飞在珠海航展首日拿下至少 220 架订单：210 架 C919、10 架 C909", detail: "浦银金租一次订 100 架 C919，是首家签 C919 购机协议的国内金融租赁公司；中银金租首次订国产客机（50 架 C919 + 10 架 C909）；国航、川航各订 20 架高原型 C919。金额和交付时间未披露。租赁公司进场说明 C919 开始被当成可流通资产。", meta: "中国日报 · FlightGlobal · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Tesla, SpaceX suddenly end mega-merger talks over valuation deadlock", site: "Reuters", href: "https://www.reuters.com/business/media-telecom/tesla-spacex-end-merger-talks-2026-12-07/" },
              { title: "Why Tesla and SpaceX called off merger talks", site: "Los Angeles Times", href: "https://www.latimes.com/business/story/2026-12-07/tesla-spacex-call-off-merger-talks" },
              { title: "Nvidia shares fall further as Huang's affair delays financial filing", site: "BBC", href: "https://www.bbc.com/news/articles/cmvg2ljp9lrdo" },
              { title: "Vance says Huang is not under investigation for relationship with alleged Chinese spy", site: "ABC News", href: "https://abcnews.com/Politics/vance-huang-investigation-relationship-alleged-chinese-spy/story?id=138732870" },
              { title: "Nasdaq Explains: What is 23/5 Trading?", site: "Nasdaq", href: "https://www.nasdaq.com/newsroom/nasdaq-explains-what-is-23-5-trading" },
              { title: "COMAC secures orders for 220 jets at Zhuhai Airshow", site: "China Daily", href: "https://www.chinadaily.com.cn/a/202612/07/WS6b165775e4b03ebf851a0bb6.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="上海换帅、德国极右翼、国际司法与以色列组阁">
          <Rows
            rows={[
              { lead: "01", title: "中共中央决定：国务院副总理张国清兼任上海市委书记", detail: "由中组部部长石泰峰在上海干部大会上宣布。前任陈吉宁 11 月 24 日被宣布接受审查调查。路透指出，这与 2012 年张德江以副总理兼任重庆市委书记的先例相似；上海市委书记历来是进入更高层的跳板，此时距 2027 年党代会不到一年。", meta: "新华社（中国日报转载）· 路透 · 2026-12-07" },
              { lead: "02", title: "萨克森-安哈尔特州议会今天选州长，AfD 的西格蒙德可能成为德国首位极右翼州长", detail: "当选需 42 票，AfD 有 39 席。CDU 周一推出代理内政部长齐尚，SPD 和绿党随即撤回自家人选转而支持她，左翼党坚持参选，BSW 继续弃权。州宪法法院已裁定：第三轮若有多名候选人，选票必须设「反对」选项。会议北京时间今天 16:30 开始。", meta: "MDR · 路透 · 2026-12-07" },
              { lead: "03", title: "国际刑事法院缔约国大会一致通过决议，组建联络小组与美国谈制裁", detail: "联络小组可以谈判，但不能代表大会作承诺；美国财政部允许支付工资等常规款项的豁免到 2027 年 4 月 7 日到期，法院届时可能发不出工资。大会同时通过 1.982 亿欧元的 2027 年预算。这是法院面对美国制裁的第一次集体应对。", meta: "Courthouse News · 路透 · 2026-12-07" },
              { lead: "04", title: "跟进：以色列议长周一正式通报艾森科特组阁，信任投票须在周日前举行，最早周四", detail: "艾森科特仍在和圣经犹太教联盟谈判，核心是极端正统派男子的兵役豁免；本阵营的特罗珀考虑辞职，佩雷茨可能投反对票。拖得越久，内塔尼亚胡策反的机会越多。", meta: "以色列时报 · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "China taps vice premier to lead Shanghai after shock purge of party chief", site: "Reuters", href: "https://www.reuters.com/world/chinas-vice-premier-zhang-guoqing-will-serve-shanghai-party-chief-xinhua-says-2026-12-07/" },
              { title: "Vice-Premier Zhang Guoqing to serve concurrently as Shanghai Party chief", site: "China Daily", href: "https://www.chinadaily.com.cn/a/202612/08/WS6b16d9a6e4b03ebf851a0caa.html" },
              { title: "Ministerpräsidentenwahl in Sachsen-Anhalt: Wer tritt gegen Siegmund an?", site: "MDR", href: "https://www.mdr.de/nachrichten/sachsen-anhalt/landtagswahl/wahl-ministerpraesident-afd-linke-spd-kandidaten-cdu,ministerpraesidentenwahl-naht-100.html" },
              { title: "ICC members open a diplomatic track to counter US sanctions", site: "Courthouse News", href: "https://www.courthousenews.com/icc-members-open-a-diplomatic-track-to-counter-us-sanctions" },
              { title: "ICC states adopt resolution for trying to mitigate or delay US sanctions", site: "Reuters", href: "https://www.reuters.com/world/china/icc-states-adopt-resolution-trying-mitigate-or-delay-us-sanctions-2026-12-07/" },
              { title: "Eisenkot announced he formed a government. What happens now?", site: "The Times of Israel", href: "https://www.timesofisrael.com/eisenkot-announced-he-formed-a-government-what-happens-now/" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="颁奖季、文化机构、AI 伦理与摄影史">
          <Rows
            rows={[
              { lead: "01", title: "第 84 届金球奖提名：诺兰《奥德赛》9 项领跑，剧集《怒呛人生》第二季 5 项居首", detail: "《The Invite》7 项，上周拿下英国独立电影奖最佳国际影片的西班牙片《La Bola Negra》也进入剧情类最佳影片和非英语片。颁奖礼定于 1 月 10 日，妮基·格拉泽第三次主持。金球奖是奥斯卡季的第一块风向标。", meta: "美联社（PBS）· CNN · 2026-12-07" },
              { lead: "02", title: "肯尼迪中心荣誉 1978 年以来首次离开肯尼迪中心，改在体育馆举行", detail: "中心大楼因维修关闭，典礼移到华盛顿 Capital One Arena；获奖者为保罗·安卡、大卫·福斯特、安迪·加西亚、大卫·马梅特和芭芭拉·曼德雷尔，特朗普当天授勋。自特朗普 2025 年接管理事会以来，中心经历艺术家退演、观众流失和存废之争。", meta: "culture.org · NBC4 · 华盛顿时报 · 2026-12-07" },
              { lead: "03", title: "近 150 名宗教领袖与学者联署「Against Personhood for AI」，反对赋予 AI 法律或道德人格", detail: "签名者包括旧金山、丹佛两位天主教大主教，新教、犹太教、伊斯兰教人士，以及微软、谷歌、OpenAI 的员工。声明针对特拉华州和阿根廷关于让 AI 运营的公司获得法人格的提议，担心企业借此逃避产品责任。", meta: "National Catholic Register · X · 2026-12-07" },
              { lead: "04", title: "以色列奖得主、玛格南摄影师米哈·巴尔-阿姆去世，享年 96 岁", detail: "他拍下了艾希曼审判、六日战争和赎罪日战争，1992 年前一直是《纽约时报》驻以色列摄影记者；1977 年创办特拉维夫美术馆摄影部。作品藏于纽约现代艺术博物馆和蓬皮杜中心。", meta: "Ynet · 国土报 · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Here's the full list of 2027 Golden Globes nominees", site: "PBS News（AP）", href: "https://www.pbs.org/newshour/arts/heres-the-full-list-of-nominees-for-the-2027-golden-globes" },
              { title: "Golden Globes 2027 nominations: 'The Odyssey,' 'La Bola Negra' and 'The Invite' score big", site: "CNN", href: "https://www.cnn.com/2026/12/07/entertainment/golden-globes-nominations-2027" },
              { title: "Kennedy Center Honors 2026: Anka, Foster, Garcia, Mamet and Mandrell Honored in an Arena", site: "culture.org", href: "https://culture.org/news/kennedy-center-honors-2026-honorees-capital-one-arena/" },
              { title: "Kennedy Center Honors at Capital One Arena as venue closes for repairs", site: "NBC4 Washington", href: "https://www.nbcwashington.com/news/local/kennedy-center-honors-move-across-town-on-monday-as-the-venue-itself-is-closed-for-repairs/4192536/" },
              { title: "Archbishops, Catholic Leaders Sign Letter Rejecting 'AI Personhood'", site: "National Catholic Register", href: "https://www.ncregister.com/news/ai-personhood-archbishops-and-catholics-sign-letter" },
              { title: "Israel Prize-Winning Photographer Micha Bar-Am Dies at 96", site: "Ynet", href: "https://www.ynetnews.com/article/daimfo1qc" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="硬件缺货、展会节奏、AI 披露与联动">
          <Rows
            rows={[
              { lead: "01", title: "索尼美国官方商店 PS5 新机全部缺货，改为接受翻新机预购", detail: "数字版 499 美元、光驱版 549 美元，预计 12 月 18 日发货。Eurogamer 认为主因是 AI 公司大量吃进内存和存储，加上《GTA 6》带动需求；分析人士预计短缺会持续到 2028 年以后。", meta: "Eurogamer · 2026-12-07" },
              { lead: "02", title: "暴雪：2027 年不办 BlizzCon，下一届定在 2028 年 11 月 18–19 日", detail: "今年的 BlizzCon 已经公布了《暗黑破坏神 5》（2029）、开放世界《星际争霸》射击游戏（2030）等一大批新作。暴雪总裁此前说，每年办会会拖垮团队，以后只在内容足够时才办。", meta: "Eurogamer · 2026-12-07" },
              { lead: "03", title: "EA《漫威钢铁侠》Steam 页面称「可能使用了」生成式 AI，随后删掉这段披露", detail: "Valve 要求披露玩家能看到、听到的 AI 生成内容。原文写着「所有此类内容都经过人主导的创作流程」，措辞含糊引发质疑，当晚 EA 撤下全部相关表述。GDC 报告估计约 40% 的在职开发者在用生成式 AI。", meta: "Eurogamer · 2026-12-07" },
              { lead: "04", title: "《守望先锋》第 6 赛季「Chasing Shadows」：第 55 位英雄、机械侦探 Hudson 今天上线，并预告联动《辐射》", detail: "新赛季还加入 6v6 竞技队列、重制地图和节日活动。暴雪和 Bethesda 同属微软，联动说明 Xbox 开始在自家 IP 之间互相导流。", meta: "Eurogamer · 2026-12-07" },
            ]}
          />
          <LinkCards
            links={[
              { title: "PlayStation 5 console stock is seemingly so low that Sony is currently taking pre-orders on refurbished consoles", site: "Eurogamer", href: "https://www.eurogamer.net/playstation-5-refurbished-pre-orders-sony-direct-store" },
              { title: "No BlizzCon in 2027, Blizzard reveals", site: "Eurogamer", href: "https://www.eurogamer.net/no-blizzcon-in-2027-but-2028-dates-announced-blizzard" },
              { title: "Gen-AI \"may have been used\" in EA's Iron Man, the game's confusing Steam disclosure says", site: "Eurogamer", href: "https://www.eurogamer.net/gen-ai-may-have-been-used-ea-iron-man" },
              { title: "Overwatch confirms a collaboration with Bethesda's Fallout series", site: "Eurogamer", href: "https://www.eurogamer.net/overwatch-bethesda-fallout-collaboration" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：GPU 集群网络" id="learn" caption="AI Infra · 训练与推理的通信底座 · NVLink/NVSwitch（scale-up）与 InfiniBand/RoCE（scale-out）">
          <Section heading="① 链路位置与核心瓶颈">
            {renderBandwidth(theme)}
            <Text>前几期讲的 Ring AllReduce、MoE All-to-All、张量并行，最后都要落到两张网上：节点（或机柜）内的 NVLink 域，和节点间的 InfiniBand / RoCE 网络。两者带宽差将近一个数量级，所以核心问题是：哪种通信该走哪张网。</Text>
          </Section>

          <Section heading="② 底层机制：拓扑与数据怎么走" caption="切换路径，看一份数据从哪块 GPU 出发、经过几跳">
            <Segmented
              value={path}
              onChange={setPath}
              options={[
                { value: "intra", label: "节点内" },
                { value: "rail", label: "同 rail" },
                { value: "cross", label: "跨 rail" },
                { value: "pxn", label: "PXN 改道" },
              ]}
            />
            {renderTopo(theme, path)}
            <Table
              columns={["路径", "跳数", "带宽瓶颈", "要点"]}
              rows={[[PATHS[path].label, PATHS[path].hops, PATHS[path].bw, PATHS[path].note]]}
            />
            <Steps
              steps={[
                { title: "节点内：NVSwitch 全互联", detail: "DGX H100 的 8 块 GPU 通过 4 颗 NVSwitch 互联，任意两卡都是 900 GB/s 双向。NVLink Switch 里还有 SHARP 引擎，可以在交换芯片里直接做归约和组播（NCCL 的 NVLS 算法用的就是它）。" },
                { title: "出节点：每块 GPU 配一张网卡", detail: "DGX H100 有 8 张 400 Gb/s 的 ConnectX-7，默认跑 InfiniBand，也能跑以太网。GPU 通过 GPUDirect RDMA 直接读写网卡，数据不用经过 CPU 内存。" },
                { title: "rail-optimized：第 i 张网卡都接第 i 台 leaf", detail: "NVIDIA SuperPOD 参考架构里，每 32 台节点为一个 SU，按 rail 对齐：同一条 rail 到 SU 内其他 31 台节点只隔一跳；跨节点又跨 rail 才要经过 spine。" },
                { title: "spine 层：胖树 / Clos", detail: "leaf 往上全连所有 spine，做到无阻塞或按比例超额订阅。Meta 的做法是 AI Zone 内无阻塞，跨 AI Zone 则有意超额订阅，再让调度器尽量少切跨区流量。" },
              ]}
            />
          </Section>

          <Section heading="③ 交互：TP 放在节点内 vs 跨节点" caption="切换放置方式；所有数字都是按理论带宽算出的示意值">
            <Segmented
              value={place}
              onChange={setPlace}
              options={[
                { value: "tpnvl", label: "TP 在节点内" },
                { value: "tpnet", label: "TP 跨节点" },
                { value: "dpnet", label: "DP 跨节点" },
              ]}
            />
            {renderPlace(theme, place)}
            <Table
              columns={["选中方案", "单次通信", "每步次数", "走哪条链路", "能否被计算掩盖"]}
              rows={[[P.label, fmtMs(P.per), P.times.toLocaleString("en-US"), P.link, P.overlap]]}
            />
            <Callout lead="示意假设">hidden 8192、每个 micro-batch 4096 token、BF16，单次 TP AllReduce 约 67 MB；80 层，每层前向、反向各 2 次，8 个 micro-batch。DP 假设 70B 模型、TP=8×PP=4、DP=16，每卡梯度约 4.4 GB。带宽取图 ① 的单向理论值，不计延迟和协议效率。</Callout>
            {renderLayers(theme)}
            <Table
              columns={["并行维度", "通信模式", "频率 / 是否阻塞", "建议放在"]}
              rows={[
                ["TP 张量并行", "每层 AllReduce（或 AllGather + ReduceScatter）", "每层都有，阻塞计算", "NVLink 域内，TP 不超过域大小"],
                ["EP 专家并行", "All-to-All，分发 token、收回结果", "每个 MoE 层两次，对延迟敏感", "尽量在 NVLink 域内（NVL72 为此而生）；跨节点时用同 rail + PXN"],
                ["PP 流水线并行", "相邻 stage 点对点传激活", "量小，可与计算交错", "跨节点，最好同 rail"],
                ["DP / FSDP 数据并行", "梯度 AllReduce / ReduceScatter", "每步一次或按层，可分桶重叠", "最外层，可跨 SU；可用 SHARP 网内归约"],
              ]}
            />
          </Section>

          <Section heading="④ 真实工程代价与适用边界">
            <Table
              columns={["选择", "好处", "代价", "适用边界"]}
              rows={[
                ["扩大 NVLink 域（8 卡 → NVL72）", "72 卡全互联，TP / EP 可以整机柜铺开", "整柜液冷、铜缆背板，单柜功耗和成本高，故障域变大", "大 MoE 训练与推理；小模型用不上"],
                ["InfiniBand", "原生无损、基于信用的流控，交换机支持 SHARP 网内归约", "生态相对封闭，设备和运维成本高", "追求开箱即用的最高集合通信性能"],
                ["RoCEv2（以太网 RDMA）", "沿用以太网生态和运维体系，便于做到超大规模", "要靠 PFC 保无损，ECMP 在流少时哈希不均，拥塞控制要自己调", "有网络团队的超大规模厂商（如 Meta）"],
                ["rail-optimized 拓扑", "同 rail 流量一跳到达，集合通信可以按 rail 拆开", "跨 rail 流量要上 spine；需要 NCCL 拓扑感知或 PXN 配合", "8 卡节点 + 每卡一张网卡的标准训练集群"],
                ["SHARP / NVLS 网内归约", "归约在交换机里做，理论上每卡发送量从约 2S 降到约 S（示意）", "依赖特定交换机和 NCCL 插件，可并发的归约组有限", "大规模 DP 梯度归约、节点内 AllReduce"],
              ]}
            />
            <Callout lead="Meta 的 RoCE 经验（SIGCOMM 2024）" tone="warning">ECMP 按五元组哈希，训练流量的流太少，负载很不均；固定路径（path pinning）遇到作业只占半个机架或链路故障时，性能下降超过 30%。后来改用 E-ECMP（把 RoCE 的目标 QP 也纳入哈希）加 QP 扩展，AllReduce 最多提升 40%。400G 时代他们关掉了 DCQCN，只靠 PFC，加上 NCCL 的接收方驱动准入（收到 CTS 才发），一年多没有出现持续拥塞。</Callout>
            <Text>关联：TP 加序列并行、MoE All-to-All、Ring AllReduce 与梯度分桶这几期讲的是「通信怎么算」，今天讲的是「通信走哪条线」。同一套并行配置，换一种 rank 到物理 GPU 的映射，速度可能差好几倍。</Text>
          </Section>

          <Section heading="⑤ 工程流程：上新集群时怎么排兵布阵">
            <Steps
              steps={[
                { title: "摸清拓扑", detail: "用 nvidia-smi topo -m 看 GPU 与网卡的亲和关系，用 NCCL_TOPO_DUMP_FILE 导出 NCCL 识别到的拓扑。" },
                { title: "先定 TP 和 EP", detail: "TP 不超过 NVLink 域（HGX 是 8，NVL72 是 72），EP 尽量也放在域内。" },
                { title: "再定 PP 和 DP", detail: "PP 跨节点，相邻 stage 尽量同 rail；DP / FSDP 放最外层，开分桶重叠。" },
                { title: "按拓扑分配 rank", detail: "让调度器知道每台机器在哪个 SU / AI Zone，把同一组 TP、EP 放在一起，跨区只走 DP 流量（Meta 用「最小割」做这件事）。" },
                { title: "压测验收", detail: "用 nccl-tests 测 all_reduce、alltoall 的 busbw，和理论值对比；跨 rail、跨 SU 各测一次，看 PXN、SHARP 是否生效。" },
              ]}
            />
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "NVLink 与 NVLink Switch：各代每 GPU 带宽、NVL72 聚合带宽、SHARP 引擎", site: "NVIDIA", href: "https://www.nvidia.com/en-us/data-center/nvlink/" },
                { title: "DGX H100/H200 用户指南：4×NVSwitch、8×ConnectX-7 400 Gb/s", site: "NVIDIA Docs", href: "https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html" },
                { title: "DGX SuperPOD 参考架构 · Network Fabrics（rail 对齐、SU、leaf/spine）", site: "NVIDIA Docs", href: "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-h100/latest/network-fabrics.html" },
                { title: "RoCE networks for distributed AI training at scale（SIGCOMM'24 论文解读）", site: "Engineering at Meta", href: "https://engineering.fb.com/2024/08/05/data-center-engineering/roce-network-distributed-ai-training-at-scale/" },
                { title: "RDMA over Ethernet for Distributed Training at Meta Scale（论文）", site: "ACM SIGCOMM 2024", href: "https://doi.org/10.1145/3651890.3672233" },
                { title: "NCCL 环境变量（NCCL_ALGO、NVLS、PXN、CollNet 等）", site: "NVIDIA Docs", href: "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html" },
                { title: "nccl-tests：集合通信带宽基准", site: "GitHub", href: "https://github.com/NVIDIA/nccl-tests" },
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
              { value: "hw", label: "互联硬件" },
              { value: "net", label: "网络与拓扑" },
              { value: "par", label: "并行与通信" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "hw", term: "NVLink", meaning: "英伟达 GPU 之间的专用高速直连线路，比 PCIe 快一个数量级。", why: "scale-up 的物理基础：Hopper 每卡 900 GB/s、Blackwell 1.8 TB/s（双向）。" },
  { cat: "hw", term: "NVSwitch / NVLink Switch", meaning: "把很多条 NVLink 汇到一起的交换芯片，让每两块 GPU 都能全速互通。", why: "决定 NVLink 域多大：HGX 是 8 卡，NVL72 是 72 卡；内置 SHARP 引擎。" },
  { cat: "hw", term: "NVL72", meaning: "一个机柜里 72 块 GPU 用 NVLink Switch 全互联，像一块大 GPU。", why: "让 TP、EP 能铺满整个机柜，NVLink 5 代聚合带宽 130 TB/s。" },
  { cat: "hw", term: "网卡（NIC / HCA）与 GPUDirect RDMA", meaning: "每块 GPU 配一张高速网卡；GPUDirect 让网卡直接读写显存。", why: "scale-out 的出口，DGX H100 每卡 400 Gb/s，约是 NVLink 的九分之一。" },
  { cat: "net", term: "scale-up / scale-out", meaning: "scale-up 是把一个域内的卡连得更紧；scale-out 是用网络连更多的域。", why: "对应 NVLink 域与 IB/RoCE 网络两层，带宽差约一个数量级。" },
  { cat: "net", term: "InfiniBand（IB）", meaning: "为高性能计算设计的网络，靠信用机制保证不丢包。", why: "训练集群 scale-out 的主流选择之一，交换机支持 SHARP。" },
  { cat: "net", term: "RoCEv2", meaning: "把 RDMA 装进以太网 UDP 包里跑。", why: "用以太网生态搭训练网络；需要 PFC、ECN 等机制保证无损。" },
  { cat: "net", term: "RDMA", meaning: "远程直接内存访问：一台机器直接读写另一台的内存，不经过对方 CPU。", why: "集合通信低延迟、低 CPU 占用的前提。" },
  { cat: "net", term: "胖树 / Clos（leaf-spine）", meaning: "多层交换机，越往上总带宽不缩水，任意两点之间有多条等价路径。", why: "节点间网络的标准拓扑；leaf 接服务器，spine 连所有 leaf。" },
  { cat: "net", term: "rail-optimized（rail 对齐）", meaning: "每台服务器的第 i 张网卡都接到第 i 台 leaf，同号 GPU 组成一条「轨道」。", why: "同 rail 流量一跳到达，跨 rail 才上 spine。" },
  { cat: "net", term: "SU（Scalable Unit）", meaning: "SuperPOD 的基本搭建单元，H100 版为 32 台节点。", why: "rail 对齐和一跳可达都以 SU 为范围。" },
  { cat: "net", term: "超额订阅（Oversubscription）", meaning: "上行总带宽小于下行总带宽，赌大家不会同时满载。", why: "省钱但会堵；Meta 跨 AI Zone 有意超额订阅，靠调度减少跨区流量。" },
  { cat: "net", term: "ECMP / 流熵", meaning: "按包头哈希把流分到多条等价路径；流越少、越单一，越容易撞车。", why: "训练流量流少而大，ECMP 不均是 RoCE 网络的老问题。" },
  { cat: "net", term: "PFC / ECN / DCQCN", meaning: "PFC 让下游喊「暂停」防丢包；ECN 给包打拥塞标记；DCQCN 据此降速。", why: "RoCE 的无损与拥塞控制三件套；Meta 在 400G 时关掉了 DCQCN。" },
  { cat: "net", term: "QP（Queue Pair）", meaning: "RDMA 的一对收发队列，可理解为一条连接。", why: "多开 QP 能制造更多流，配合 E-ECMP 让负载更均匀。" },
  { cat: "par", term: "NCCL", meaning: "英伟达的集合通信库，负责 AllReduce、All-to-All 等操作。", why: "自动探测拓扑，选择 Ring、Tree、NVLS、CollNet 等算法。" },
  { cat: "par", term: "PXN", meaning: "NCCL 的跨卡改道：先用 NVLink 把数据交给与目标同 rail 的本机 GPU，再发出去。", why: "把跨 rail 流量变成同 rail 流量，避开 spine。" },
  { cat: "par", term: "SHARP / NVLS", meaning: "让交换机在转发途中把数据加起来（网内归约）。", why: "AllReduce 的发送量理论上减半；IB 交换机和 NVLink Switch 都支持。" },
  { cat: "par", term: "TP / EP / PP / DP", meaning: "张量、专家、流水线、数据四种切分模型或数据的方式。", why: "通信越频繁、越阻塞，越要放在内层高带宽网络。" },
  { cat: "par", term: "busbw", meaning: "nccl-tests 报告的「总线带宽」，已按算法折算，可直接与链路带宽比。", why: "验收集群时判断通信是否跑满。" },
  { cat: "news", term: "23/5 交易", meaning: "工作日每天 23 小时可交易，只留 1 小时维护。", why: "纳斯达克等交易所周一起实行，亚洲白天也能交易美股。" },
  { cat: "news", term: "10-Q / 内控重大缺陷", meaning: "10-Q 是美国上市公司季报；重大缺陷指财务内控存在可能导致重大错报的漏洞。", why: "英伟达以此为由推迟提交季报，股价连跌。" },
  { cat: "news", term: "特别委员会", meaning: "董事会为处理利益冲突交易设立、由独立董事组成的小组。", why: "特斯拉、SpaceX 都解散了负责合并谈判的特别委员会。" },
  { cat: "news", term: "金融租赁公司订飞机", meaning: "租赁公司买飞机再租给航空公司，飞机变成可流通的金融资产。", why: "浦银金租、中银金租首次大单订 C919。" },
  { cat: "news", term: "州长选举（德国州议会选举州总理）", meaning: "德国各州的州总理由州议会投票产生，前两轮需绝对多数。", why: "萨克森-安哈尔特 AfD 只差 3 票即可在前两轮当选。" },
  { cat: "news", term: "缔约国大会 / 联络小组", meaning: "国际刑事法院成员国的年度会议；联络小组是被授权对外沟通的代表团。", why: "用来与美国谈判解除制裁，但无权代表大会作承诺。" },
  { cat: "news", term: "AI 人格（Personhood）", meaning: "是否让 AI 像公司或自然人一样拥有法律或道德上的「人」的地位。", why: "联署声明反对，担心企业借 AI 法人格逃避责任。" },
  { cat: "news", term: "可互操作上下文", meaning: "让技能、插件、指令等「上下文」能在不同 AI 智能体之间搬家的标准。", why: "OpenAI、英伟达、微软、Notion 承诺共同支持。" },
  { cat: "news", term: "词错误率（WER）", meaning: "语音转写中错字、漏字、多字占总词数的比例，越低越好。", why: "Cohere 称 Transcribe 2 的 WER 低于上一代。" },
];
