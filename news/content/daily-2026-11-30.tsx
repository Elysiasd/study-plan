import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type RN = "4" | "8";
type Model = "1.3B" | "7B" | "13B";
type NStr = "8" | "64" | "512";
type Bw = "nvlink" | "ib400" | "ib200";
type Bucket = "1" | "25" | "200";
type GlossCat = "all" | "comm" | "sys" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

const GRAD_GB: Record<Model, number> = { "1.3B": 2.6, "7B": 14, "13B": 26 };
const BWD_S: Record<Model, number> = { "1.3B": 0.25, "7B": 1.2, "13B": 2.2 };
const BW_GBS: Record<Bw, number> = { nvlink: 300, ib400: 50, ib200: 25 };
const BW_NAME: Record<Bw, string> = { nvlink: "节点内 NVLink（按 300 GB/s 示意）", ib400: "每卡 400Gb/s IB/RoCE（按 50 GB/s 示意）", ib200: "每卡 200Gb/s（按 25 GB/s 示意）" };
const ALPHA_S = 5e-6; // 示意：环上每一跳的固定延迟 5 µs

function fmtS(x: number): string {
  if (x >= 1) return x.toFixed(2) + " s";
  if (x >= 0.01) return (x * 1000).toFixed(0) + " ms";
  return (x * 1000).toFixed(2) + " ms";
}

function t(theme: Theme, x: number, y: number, s: string, size = 12, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function ringSim(n: number, step: number) {
  let v: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 1));
  let sent: number[] = [];
  const rs = Math.min(step, n - 1);
  for (let k = 0; k < rs; k++) {
    const snap = v.map((r) => r.slice());
    sent = [];
    for (let r = 0; r < n; r++) {
      const c = (r - k + n) % n;
      const d = (r + 1) % n;
      v[d][c] = snap[d][c] + snap[r][c];
      sent.push(c);
    }
  }
  const ag = Math.max(0, step - (n - 1));
  for (let k = 0; k < ag; k++) {
    sent = [];
    for (let r = 0; r < n; r++) {
      const c = (r + 1 - k + n) % n;
      v[(r + 1) % n][c] = n;
      sent.push(c);
    }
  }
  return { v, sent };
}

function renderRing(theme: Theme, n: number, step: number) {
  const c = theme.dataviz.categorical;
  const { v, sent } = ringSim(n, step);
  const cell = n === 4 ? 64 : 40;
  const x0 = 110, y0 = 70;
  const phase = step === 0 ? "初始：每卡只有自己那份梯度（每块 1/" + n + "）" : step <= n - 1 ? "Reduce-Scatter 第 " + step + "/" + (n - 1) + " 步：每卡把一块发给右邻，右邻累加" : "All-Gather 第 " + (step - n + 1) + "/" + (n - 1) + " 步：把已归约完成的块沿环复制";
  const h = y0 + n * cell + 60;
  return (
    <svg width="100%" viewBox={"0 0 720 " + h} role="img" aria-label="Ring AllReduce 分块状态示意">
      <text x="20" y="26" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={16} fontWeight={theme.weight.medium}>{phase}</text>
      {t(theme, 20, 48, "格子里的数字 = 这块已累加了几张卡的梯度；" + n + "/" + n + " 即全局和。橙框 = 本步刚发出的块。", 12)}
      {Array.from({ length: n }, (_, j) => t(theme, x0 + j * cell + cell / 2, y0 - 6, "块 " + j, 11, "middle"))}
      {v.map((row, r) => (
        <g key={"r" + r}>
          {t(theme, x0 - 12, y0 + r * cell + cell / 2 + 4, "GPU " + r, 12, "end", theme.text.primary)}
          {row.map((val, j) => {
            const full = val === n;
            const isSent = step > 0 && sent[r] === j;
            return (
              <g key={"c" + r + "-" + j}>
                <rect x={x0 + j * cell + 2} y={y0 + r * cell + 2} width={cell - 4} height={cell - 4} rx={6} fill={full ? c[2] : c[0]} fillOpacity={0.12 + 0.75 * (val / n)} stroke={isSent ? c[3] : "none"} strokeWidth={isSent ? 3 : 0} />
                {t(theme, x0 + j * cell + cell / 2, y0 + r * cell + cell / 2 + 4, full ? "✓" : val + "/" + n, n === 4 ? 13 : 10, "middle", theme.text.primary)}
              </g>
            );
          })}
        </g>
      ))}
      {t(theme, x0 + n * cell + 24, y0 + 20, "每步每卡只发 1/" + n + " 的数据", 12, "start", theme.text.primary)}
      {t(theme, x0 + n * cell + 24, y0 + 42, "总共 2(N−1) 步", 12)}
      {t(theme, x0 + n * cell + 24, y0 + 64, "每卡发送量 = 2(N−1)/N × S", 12)}
      {t(theme, x0 + n * cell + 24, y0 + 86, "N=" + n + " 时系数 = " + (2 * (n - 1) / n).toFixed(2), 12, "start", c[3])}
      {t(theme, x0 + n * cell + 24, y0 + 108, "N→∞ 时趋近 2，几乎与卡数无关", 12)}
    </svg>
  );
}

function simulate(model: Model, n: number, bwKey: Bw, bucketMB: number) {
  const gradB = GRAD_GB[model] * 1e9;
  const bwd = BWD_S[model];
  const bw = BW_GBS[bwKey] * 1e9;
  const nb = Math.max(1, Math.ceil(gradB / (bucketMB * 1e6)));
  const per = gradB / nb;
  const lat = 2 * (n - 1) * ALPHA_S;
  const commEach = lat + (2 * (n - 1) / n) * per / bw;
  let end = 0;
  const bars: { s: number; e: number }[] = [];
  for (let i = 0; i < nb; i++) {
    const ready = ((i + 1) / nb) * bwd;
    const s = Math.max(ready, end);
    end = s + commEach;
    if (nb <= 80) bars.push({ s, e: end });
  }
  const commTotal = commEach * nb;
  return { nb, commEach, commTotal, lat, overlapEnd: end, serialEnd: bwd + commTotal, bwd, bars, firstStart: bwd / nb };
}

function renderTimeline(theme: Theme, sim: ReturnType<typeof simulate>, overlap: boolean) {
  const c = theme.dataviz.categorical;
  const total = Math.max(sim.serialEnd, 0.001);
  const W = 600, x0 = 100;
  const sx = (s: number) => x0 + (s / total) * W;
  const end = overlap ? sim.overlapEnd : sim.serialEnd;
  return (
    <svg width="100%" viewBox="0 0 720 210" role="img" aria-label="反向计算与梯度通信时间线">
      <text x="20" y="24" fill={theme.text.primary} fontFamily={theme.font.family} fontSize={15} fontWeight={theme.weight.medium}>{overlap ? "开启分桶重叠：桶满即发，通信藏在反向计算后面" : "不重叠：反向全部算完，才开始一次性 AllReduce"}</text>
      {t(theme, 20, 72, "计算流", 12, "start", theme.text.primary)}
      <rect x={sx(0)} y={56} width={sx(sim.bwd) - sx(0)} height={24} rx={4} fill={c[0]} fillOpacity={0.7} />
      {t(theme, sx(0) + 6, 72, "反向 " + fmtS(sim.bwd), 11, "start", theme.text.primary)}
      {t(theme, 20, 122, "通信流", 12, "start", theme.text.primary)}
      {overlap ? (
        sim.bars.length > 0 ? (
          sim.bars.map((b, i) => <rect key={"b" + i} x={sx(b.s)} y={106} width={Math.max(1.5, sx(b.e) - sx(b.s) - 1)} height={24} rx={2} fill={c[1]} fillOpacity={0.75} />)
        ) : (
          <rect x={sx(sim.firstStart)} y={106} width={Math.max(2, sx(sim.overlapEnd) - sx(sim.firstStart))} height={24} rx={4} fill={c[1]} fillOpacity={0.75} />
        )
      ) : (
        <rect x={sx(sim.bwd)} y={106} width={Math.max(2, sx(sim.serialEnd) - sx(sim.bwd))} height={24} rx={4} fill={c[1]} fillOpacity={0.75} />
      )}
      <line x1={sx(sim.bwd)} x2={sx(sim.bwd)} y1={46} y2={150} stroke={theme.text.secondary} strokeDasharray="4 4" />
      <line x1={sx(end)} x2={sx(end)} y1={46} y2={160} stroke={c[3]} strokeWidth={2} />
      {t(theme, Math.min(sx(end), 690), 178, "本步结束 " + fmtS(end), 12, "end", c[3])}
      {end > sim.bwd ? t(theme, sx(sim.bwd) + 4, 160, "暴露通信 " + fmtS(end - sim.bwd), 11, "start", theme.text.primary) : null}
      {t(theme, 20, 200, sim.nb + " 个桶 × 每桶 " + fmtS(sim.commEach) + "（其中固定延迟 " + fmtS(sim.lat) + "）", 11)}
    </svg>
  );
}

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [rn, setRn] = useState<RN>("4");
  const [step, setStep] = useState<string>("0");
  const [model, setModel] = useState<Model>("7B");
  const [nStr, setNStr] = useState<NStr>("64");
  const [bw, setBw] = useState<Bw>("ib400");
  const [bucket, setBucket] = useState<Bucket>("25");
  const [ov, setOv] = useState<string>("on");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);

  const ringN = Number(rn);
  const st = Math.min(Number(step), 2 * (ringN - 1));
  const sim = simulate(model, Number(nStr), bw, Number(bucket));
  const overlap = ov === "on";
  const stepEnd = overlap ? sim.overlapEnd : sim.serialEnd;

  return (
    <Page
      title="每日资讯 · 2026-11-30"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 11 月 29 日上午至 11 月 30 日上午前后约 24 小时五个领域的要闻（少数为前两三日发布、本期首次收录的条目，已标日期），并用交互式环形分块图和计算/通信时间线讲解数据并行训练中的 Ring AllReduce 与梯度分桶重叠。"
    >
      <Callout lead="今日主线" tone="info">
        西班牙右翼政党拿下议会多数，桑切斯认输。中国电信开源一款全程用昇腾芯片训练的 2850 亿参数模型，DeepMind 负责人说近期能力跃升来自「AI 改进 AI」。英伟达被曝要求新云厂商先交客户名单再配卡，SpaceX 否认伊朗用星链袭击美军。GTA VI 让 PS5 全球断货。每日一学讲数据并行每一步都要做的梯度 AllReduce：环形算法为什么省带宽，DDP 又怎样把通信藏到反向计算后面。
      </Callout>

      <Metrics
        metrics={[
          { value: "186 / 350", label: "西班牙右翼阵营席位", detail: "人民党 132 + 呼声党 52 + UPN 2，过半数线 176" },
          { value: "8192 张", label: "训练 Xing4.1 用的昇腾 910C", detail: "中国电信披露，2850 亿参数 MoE" },
          { value: fmtS(stepEnd), label: "示意：一步反向 + 梯度同步", detail: (overlap ? "开启重叠" : "不重叠") + "，随下方选项实时变化" },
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
            { label: "AI 每日一学：Ring AllReduce 与梯度分桶重叠", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "中国电信开源昇腾训练的 Xing4.1；DeepMind 称递归自我改进推动 Gemini；AWS 云桌面内置智能体；洛杉矶学区屏蔽谷歌 AI 概览", "国产算力训练前沿规模模型、AI 自我改进进入公开叙事、智能体进入企业工位"],
              ["科技", "英伟达要求新云交客户名单；SpaceX 否认星链被伊朗用于袭击；台积电 A14 设计套件就绪；室温火星制氧原型", "算力分配权集中、商业卫星的战时责任、下一代制程时间表"],
              ["政治", "西班牙右翼赢得多数；泽连斯基限制报道基础设施受损；解放军黄岩岛战备警巡；蓝天立被判死缓；刚果（金）埃博拉死亡破 6000", "欧洲政局右转、战时新闻管控、南海摩擦、反腐与全球公共卫生"],
              ["人文", "海滩男孩 Mike Love 去世；布鲁塞尔 Kanal–蓬皮杜中心开馆；甘博肃府本《淳化阁帖》刻石新展陈；加州理工纳米机器人穿越血脑屏障", "流行音乐一代人的告别、欧洲新艺术地标、书法文物活化、脑部给药突破"],
              ["游戏", "GTA VI 引发 PS5 全球断货；《蓝色星原：旅谣》首日流水破亿；EA 取消的星战《Orca》画面泄露；XL Games 面临重组", "超级大作拉动硬件、国产二次元新作 PC 化、单机与 MMO 的商业风险"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="国产算力训练、自我改进、企业智能体与教育场景的反弹">
          <Rows
            rows={[
              { lead: "01", title: "中国电信开源 Xing4.1-Preview：全程在 8192 张昇腾 910C 上训练", detail: "2850 亿参数 MoE、每 token 激活 170 亿，原生百万 token 上下文，Apache 2.0 许可；已提供 PyTorch 权重，可用 vLLM、SGLang 部署。美国收紧芯片出口之际，这是国产芯片加 MindSpore 框架完成大规模训练的公开样本。", meta: "南华早报 2026-11-29 · Hugging Face 模型卡 · arXiv 技术报告" },
              { lead: "02", title: "DeepMind 负责人：近期能力跃升来自「递归自我改进」", detail: "Koray Kavukcuoglu 11 月 29 日接受《金融时报》采访，称让 AI 参与改进 AI 本身是 Gemini 近期性能提升、发布加快的关键，同时强调「绝不放弃人类监督」。前沿实验室负责人公开把 RSI 当成主要推动力，安全与监管讨论会更集中到这里。", meta: "FT 采访（经韩国 Financial News 转述，2026-11-30）· Techmeme" },
              { lead: "03", title: "AWS 预览 WorkSpaces 智能体：员工和 AI 共用一个受管控的云桌面", detail: "每个用户的 WorkSpace 内置一个 AI 智能体，与人在同一套安全、受治理的工作环境里协作。企业智能体从调用 API，走向拥有工位、权限和审计记录。", meta: "AWS What's New · 2026-11-29" },
              { lead: "04", title: "洛杉矶联合学区自行屏蔽谷歌 AI 概览", detail: "据《洛杉矶时报》，谷歌拒绝替学区关闭搜索里的 AI 功能，学区便自己在学生设备上停用了 AI Overviews；美联社称学区还在评估是否放弃部分谷歌产品。全美第二大学区对默认开启的生成式 AI 说不。", meta: "Los Angeles Times · AP · 2026-11-27/28" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "China Telecom trains AI model on Huawei chips as US tightens export curbs", site: "SCMP", date: "2026-11-29", href: "https://www.scmp.com/tech/tech-war/article/3376194/china-telecom-trains-ai-model-huawei-chips-us-tightens-export-curbs" },
              { title: "XingChen-AGI/Xing4.1-Preview", site: "Hugging Face", href: "https://huggingface.co/XingChen-AGI/Xing4.1-Preview" },
              { title: "TeleChat to Xing4: Advancing Frontier Agentic Models on Domestic Chips and Frameworks", site: "arXiv 2611.22115", href: "https://arxiv.org/abs/2611.22115v2" },
              { title: "Google AI Chief: AI Itself Achieved Recent Performance Gains", site: "Financial News（韩）", date: "2026-11-30", href: "https://en.fnnews.com/news/202611300846464901" },
              { title: "Techmeme 2026-11-29（含 FT 报道摘要）", site: "Techmeme", href: "https://www.techmeme.com/261129/p11" },
              { title: "Amazon WorkSpaces now lets people and AI agents collaborate side by side (Preview)", site: "AWS", date: "2026-11-29", href: "https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-workspaces-agentic-preview/" },
              { title: "LAUSD successfully blocks Google AI in search without the tech giant's help", site: "Los Angeles Times", href: "https://www.latimes.com/california/story/2026-11-27/lausd-blocks-google-ai-search" },
              { title: "Los Angeles schools block Google's AI features, consider dropping tech giant's products", site: "AP", href: "https://apnews.com/article/google-artificial-intelligence-schools-search-engine-lausd-762a613b11bd316384430112cc223ed1" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="算力分配、卫星网络、先进制程与深空资源">
          <Rows
            rows={[
              { lead: "01", title: "英伟达被曝要求新云厂商先交客户名单再配卡", detail: "据 The Information，英伟达在给新云厂商分配 GPU 前，要求对方提供终端客户名单及每家客户的容量需求；数据中心若延期，英伟达可以收回芯片转给其他买家。卖卡方开始直接管到下游客户结构，新云「先囤卡再找客户」的做法更难了。", meta: "The Information（经 Techmeme）· 2026-11-29" },
              { lead: "02", title: "SpaceX 否认「伊朗用星链袭击美军」报道，要求《华盛顿邮报》撤稿", detail: "SpaceX 称没有任何内部或五角大楼证据显示伊朗部队使用星链；五角大楼对报道的一个关键细节提出异议，但没有否认伊朗曾在军事上使用星链。商业卫星网络的战时责任边界，以及 SpaceX 的政府合同，都将受到国会审视。", meta: "The Washington Post 2026-11-28 · CNBC 2026-11-29" },
              { lead: "03", title: "台积电 A14（1.4 纳米级）设计套件 0.9 版就绪", detail: "客户可以开始基于 A14 做芯片设计。其 Boost Cells 相比 N2P 可提升 14% 性能或降低 23% 功耗；风险试产预计 2027 年下半年。2028 年前后的 AI 芯片大多会落在这一代工艺上。", meta: "Tom's Hardware · 2026-11-26" },
              { lead: "04", title: "中国团队造出室温「火星制氧」原型机", detail: "深空探测实验室用 2.45 GHz 微波加 875 高斯磁场产生电子回旋共振（ECR）等离子体，把二氧化碳拆成氧气和一氧化碳，实验室中转化率超过 50%，反应器直径不到 5 厘米、功率约 10 瓦。目前仍是概念验证，还需在模拟火星大气中测试。", meta: "凤凰网 · TRT World · 2026-11-29" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Sources: Nvidia asks neoclouds for lists of their customers before allocating chips (The Information)", site: "Techmeme", date: "2026-11-29", href: "https://www.techmeme.com/261129/p11" },
              { title: "Unpacking the Mystery of Getting Chip Allocation From Nvidia", site: "The Information", href: "https://www.theinformation.com/newsletters/ai-infrastructure/unpacking-mystery-getting-chip-allocation-nvidia" },
              { title: "Musk's SpaceX denies Post report Iran used Starlink against U.S. forces", site: "CNBC", date: "2026-11-29", href: "https://www.cnbc.com/2026/11/29/elon-musk-spacex-starlink-iran-us-military.html" },
              { title: "Iran used Elon Musk's Starlink to help wage attacks against U.S.", site: "The Washington Post", date: "2026-11-28", href: "https://www.washingtonpost.com/national-security/2026/11/28/iran-used-elon-musks-starlink-internet-satellite-system-attack-us/" },
              { title: "TSMC's A14 1.4nm-class node is ready for chip design", site: "Tom's Hardware", date: "2026-11-26", href: "https://www.tomshardware.com/tech-industry/semiconductors/tsmcs-a14-1-4nm-class-node-is-ready-for-chip-design-boost-cells-promise-14-percent-performance-uplift-or-23-percent-power-cut-over-n2p" },
              { title: "「重要战略意义」，中国团队实现火星制氧新突破", site: "凤凰网", href: "https://news.ifeng.com/c/8ySDJPV3lec" },
              { title: "Chinese researchers build prototype to produce oxygen on Mars", site: "TRT World", href: "https://www.trtworld.com/article/de37c7ed8ca8" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="欧洲政局、俄乌战时管控、南海、反腐与公共卫生">
          <Rows
            rows={[
              { lead: "01", title: "西班牙提前大选：人民党与呼声党合计过半，桑切斯认输", detail: "人民党 132 席、极右翼呼声党（Vox）52 席，加上 UPN 2 席共 186 席，超过 176 席的过半数线；工人社会党 116 席，投票率 79.5%。桑切斯称这是「国家悲伤的一夜」。欧盟第四大经济体右转，Vox 可能入阁或左右施政。", meta: "EFE · RTVE 计票 · The Guardian · The Irish Times · 2026-11-29/30" },
              { lead: "02", title: "泽连斯基签令：禁止媒体报道关键基础设施受损后果", detail: "11 月 28 日签署的第 1151/2026 号总统令落实国安委冬季防护措施，要求内阁紧急禁止媒体发布关键基础设施受损的后果与修复时间。俄军每天打击能源设施、民众断电断暖之际，战时安全与新闻自由的取舍再起争议。", meta: "Kyiv Independent · DW · 2026-11-28/29" },
              { lead: "03", title: "解放军南部战区在黄岩岛领海领空战备警巡", detail: "11 月 29 日，南部战区组织海空兵力巡逻，中方称自 11 月以来已加强此类巡逻，以管控相关海空域、应对侵权挑衅。中菲南海摩擦仍在持续。", meta: "中国日报 · CGTN · 2026-11-29" },
              { lead: "04", title: "广西原政府主席蓝天立受贿逾 5.87 亿元，被判死缓", detail: "湖南常德中院判处死刑缓期两年执行；缓期期满减为无期徒刑后终身监禁，不得减刑、假释。终身监禁再次用于特大受贿案，反腐高压延续。", meta: "新华社 · 最高人民法院 · 2026-11-27" },
              { lead: "05", title: "刚果（金）本迪布焦型埃博拉死亡超 6000 人", detail: "截至 11 月 29 日，确诊 12254 例、死亡 6025 例，波及 8 个省；世卫组织通报中同时列出肯尼亚和尼日利亚。这已是有记录以来规模第二大的埃博拉疫情，且这一型别没有获批疫苗，跨境扩散风险上升。", meta: "Al Jazeera · RTÉ · WHO 疫情通报 · CBC" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "El PP gana las elecciones y suma mayoría absoluta con Vox", site: "EFE", date: "2026-11-30", href: "https://efe.com/espana/2026-11-30/pp-gana-elecciones-mayoria-vox/" },
              { title: "Resultados Elecciones Generales 2026 al Congreso", site: "RTVE", href: "https://resultados-elecciones.rtve.es/generales/2026/congreso" },
              { title: "Spain's rightwing parties win majority, ending Sánchez era", site: "The Guardian", href: "https://www.theguardian.com/world/2026/nov/29/pedro-sanchezs-future-as-spains-pm-in-the-balance-as-rightwing-parties-on-cusp-of-victory" },
              { title: "Pedro Sánchez says it's a 'sad night' for Spain", site: "The Irish Times", href: "https://www.irishtimes.com/world/europe/2026/11/29/pedro-sanchez-says-its-a-sad-night-for-spain-as-conservatives-win-election-majority/" },
              { title: "Zelensky restricts media coverage of critical infrastructure targeted by Russian attacks", site: "Kyiv Independent", date: "2026-11-28", href: "https://kyivindependent.com/zelensky-restricts-media-coverage-of-critical-infrastructure-targeted-by-russian-attacks/" },
              { title: "Amid Russian strikes, Ukraine restricts media reporting", site: "DW", href: "https://www.dw.com/en/amid-russian-strikes-ukraine-restricts-reporting-on-their-impact/a-80088461" },
              { title: "PLA conducts patrols near Huangyan Island", site: "China Daily", date: "2026-11-29", href: "https://www.chinadaily.com.cn/a/202611/29/WS6b0c08b9e4b03ebf8519f3db.html" },
              { title: "Chinese PLA conducts combat readiness patrols around Huangyan Dao", site: "CGTN", href: "https://news.cgtn.com/news/2026-11-29/Chinese-PLA-conducts-combat-readiness-patrols-around-Huangyan-Dao-1Str0ENbxdu/p.html" },
              { title: "Former chairman of Guangxi regional government sentenced to death with two-year reprieve", site: "Xinhua", date: "2026-11-27", href: "http://english.news.cn/20261127/fe29d8b9392044a0bf7a43bcd7f7833b/c.html" },
              { title: "权威发布", site: "最高人民法院", href: "https://www.court.gov.cn/fabu/xiangqing/518681.html" },
              { title: "Ebola deaths surpass 6,000 in DR Congo's worst outbreak", site: "Al Jazeera", date: "2026-11-29", href: "https://www.aljazeera.com/news/2026/11/29/ebola-deaths-surpass-6000-in-dr-congos-worst-outbreak" },
              { title: "Ebola disease caused by Bundibugyo virus – DRC, Kenya and Nigeria", site: "WHO", href: "https://www.who.int/emergencies/disease-outbreak-news/item/2026-DON630" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="音乐、美术馆、书法文物与学术">
          <Rows
            rows={[
              { lead: "01", title: "海滩男孩联合创始人 Mike Love 去世，享年 85 岁", detail: "他是《California Girls》等名曲的主唱和词作者之一，11 月 28 日在家人陪伴下离世，直接死因是心脏骤停。加州冲浪摇滚那一代人又少了一位核心人物。", meta: "AP · NPR · USA Today · Rolling Stone" },
              { lead: "02", title: "布鲁塞尔 Kanal–蓬皮杜中心开馆", detail: "由雪铁龙旧车库与工厂改造的现当代艺术馆 11 月 28 日开放，开幕周末免费、通宵连轴。布鲁塞尔此前缺少能与巴黎蓬皮杜、伦敦泰特现代比肩的大型现当代美术馆，这次补上了。", meta: "Kanal Brussels 官方 · DW · 2026-11-27/28" },
              { lead: "03", title: "甘肃省博物馆：尘封多年的肃府本《淳化阁帖》刻石迎来新展陈", detail: "常设展「法帖祖源——肃府本淳化阁帖展」展出刻石、拓本及汉晋简牍、历代写经等 105 余件（套），分四个单元梳理《淳化阁帖》谱系。《淳化阁帖》被称为「法帖之祖」，原石能系统展出很少见。", meta: "中新网甘肃 2026-11-29 · 央广网" },
              { lead: "04", title: "加州理工「BrainBots」：250 纳米光控机器人主动穿过血脑屏障", detail: "近红外光融化温敏「闸门」产生气体推进，再靠适配体结合血管内皮细胞完成转胞吞；在胶质母细胞瘤小鼠中，载药 BrainBots 让脑内药量提升 5.2 倍，并延缓了肿瘤生长。脑部给药一直是神经肿瘤治疗的难点。", meta: "Science Robotics · Caltech 新闻 · 2026-11-25" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "Mike Love, co-founder of Beach Boys, has died at 85", site: "AP", href: "https://apnews.com/article/beach-boys-mike-love-dies-obituary-c27bb73909a427235ce54d5af3280ce7" },
              { title: "Remembering Mike Love, a founding member of the Beach Boys", site: "NPR", date: "2026-11-29", href: "https://www.npr.org/2026/11/29/nx-s1-104595/remembering-mike-love-a-founding-member-of-the-beach-boys" },
              { title: "Mike Love cause of death", site: "USA Today", href: "https://www.usatoday.com/story/entertainment/music/2026/11/29/mike-love-cause-of-death-beach-boys/93008012007/" },
              { title: "Kanal opens in Brussels", site: "Kanal Brussels", href: "https://kanal.brussels/en/press/kanal-opens-brussels" },
              { title: "Brussels' most anticipated new museum opens its doors", site: "DW", href: "https://www.dw.com/en/kanal-centre-pompidou-brussels-most-anticipated-new-art-museum-opens-its-doors/a-80001444" },
              { title: "尘封多年「法帖之祖」迎新展陈空间 肃府本刻石亮相甘博", site: "中新网甘肃", date: "2026-11-29", href: "https://www.gs.chinanews.com.cn/news/2026/11-29/398408.shtml" },
              { title: "一帖千年：肃府本《淳化阁帖》", site: "央广网", href: "https://gs.cnr.cn/gsxw/kx/20261101/t20261101_527859350.shtml" },
              { title: "Tiny Robots Deliver Treatments to the Brain", site: "Caltech", href: "https://www.caltech.edu/about/news/tiny-robots-deliver-treatments-to-the-brain" },
              { title: "Photothermally gated nanorobots for active blood-brain barrier transcytosis", site: "Science Robotics", href: "https://www.science.org/doi/10.1126/scirobotics.aef1928" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="硬件断货、国产新作、泄露与关停风险">
          <Rows
            rows={[
              { lead: "01", title: "GTA VI 让 PS5 在全球断货", detail: "美、英、欧洲、新加坡、日本、韩国多地 PS5 售罄，叠加全球内存芯片短缺，索尼未公布补货日期。NielsenIQ：英国首发周（11 月 19–21 日）游戏零售额约 1.42 亿英镑，环比增长 99%，其中 GTA VI 实体版约 3200 万英镑。一款游戏改写了年底主机的供需。", meta: "The Washington Post 2026-11-27 · NielsenIQ · CNA" },
              { lead: "02", title: "《蓝色星原：旅谣》首日流水破亿元，PC 端超六成", detail: "11 月 26 日公测，蛮啾创始人称首日流水破 1 亿元，PC 端收入占比超过 65%。二次元新作的主战场正从手机转向 PC。", meta: "电玩巴士 · AUTOMATON · 2026-11-27" },
              { lead: "03", title: "EA 取消的星战开放世界项目《Orca》早期画面泄露", detail: "约 3 分钟的早期开发视频在网上流出，可以看到类似《神秘海域》的痞子主角和环境互动。Orca 是 EA 连续取消的三款星战单机之一（夹在 Ragtag 与 Viking 之间），这段画面让人看到授权大作的立项风险。", meta: "Kotaku 2026-11-29 · PC Gamer · Polygon" },
              { lead: "04", title: "XL Games 因《ArcheAge Chronicles》销量不佳面临大规模重组", detail: "CEO 致员工信称，抢先体验版口碑不佳、销量下滑，公司将缩减到「最低可运营规模」并可能裁员，甚至考虑关闭。韩国老牌 MMO 厂商的困境，反映出大型 MMO 的高投入风险。", meta: "MTN 2026-11-27 · Massively OP" },
            ]}
          />
          <LinkCards
            numbered
            links={[
              { title: "'GTA VI' release has swept PlayStation 5 off the shelves worldwide", site: "The Washington Post", date: "2026-11-27", href: "https://www.washingtonpost.com/world/2026/11/27/gta-vi-release-has-swept-playstation-5-off-shelves-worldwide/" },
              { title: "GTA VI sends UK games retail sales soaring 99% to £142m in launch week", site: "NielsenIQ", href: "https://nielseniq.com/global/en/news-center/2026/gta-vi-sends-uk-games-retail-sales-soaring-99-to-142m-in-launch-week/" },
              { title: "PlayStation 5 sold out islandwide after Grand Theft Auto VI release", site: "CNA", href: "https://www.channelnewsasia.com/singapore/ps5-restock-gta-6-sony-6578581" },
              { title: "蛮啾创始人：《蓝色星原：旅谣》首日流水过亿", site: "电玩巴士", href: "https://www.tgbus.com/news/247500" },
              { title: "《蓝色星原：旅谣》开发商透露上线首日流水破亿", site: "AUTOMATON", href: "https://automaton-china.com/all/article/news/20261127-32967-lan-se-xing-yuan-lyu-yao-kai-fa-shang-tou-lu-liu-shui-po-yi/" },
              { title: "Footage Of EA's Cancelled Open World Star Wars Game, Project 'Orca,' Appears To Leak Online", site: "Kotaku", date: "2026-11-29", href: "https://kotaku.com/footage-of-eas-cancelled-open-world-star-wars-game-project-orca-appears-to-leak-online-2001001688" },
              { title: "XLGames faces 'extensive restructuring' and possible closure", site: "Massively OP", date: "2026-11-27", href: "https://massivelyop.com/2026/11/27/xlgames-faces-extensive-restructuring-and-possible-closure-as-archeage-chronicles-sales-fall-short/" },
              { title: "엑스엘게임즈 대규모 구조조정 앞둬", site: "MTN", href: "https://news.mtn.co.kr/article/2026112700011359623" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：Ring AllReduce 与梯度分桶重叠" id="learn" caption="往期讲过推理调度、KV 管理、PD 分离、前缀缓存、投机解码、量化、ZeRO/FSDP、FlashAttention、MoE 通信、流水线并行与上下文并行；本期下沉到所有并行方式共用的底座：集合通信">
          <Callout lead="一句话" tone="info">
            数据并行每一步都要把 N 张卡的梯度求和再发回去（AllReduce）。Ring 算法让每张卡只发约 2 倍梯度大小的数据，基本与卡数无关；PyTorch DDP 再把梯度分成若干「桶」，反向算完一桶就发一桶，把通信藏到剩余的反向计算后面。
          </Callout>

          <Section heading="① 在训练链路中的位置与核心瓶颈">
            <Rows
              rows={[
                { lead: "位置", title: "反向传播与优化器更新之间", detail: "前向 → 反向产生本地梯度 → AllReduce 求全局平均 → 优化器更新。FSDP/ZeRO 把它拆成 Reduce-Scatter（反向）加 All-Gather（前向取参数），原理相同。" },
                { lead: "瓶颈", title: "每步要搬整份梯度", detail: "7B 模型 BF16 梯度约 14 GB，每一步都要同步一次。跨节点网卡带宽通常只有节点内 NVLink 的几分之一，梯度同步很容易成为步时的大头。" },
                { lead: "关键", title: "带宽项与延迟项", detail: "α-β 模型：时间 ≈ 步数 × 每跳延迟 α + 数据量 ÷ 带宽 β。Ring 把带宽项做到最优，但步数 2(N−1) 随卡数线性增长，这是它在大规模下的软肋。" },
              ]}
            />
          </Section>

          <Section heading="② 交互：Ring AllReduce 每一步在搬什么" caption="把每张卡的梯度切成 N 块；先 Reduce-Scatter 累加，再 All-Gather 复制。选择卡数和步数观察">
            <Segmented value={rn} onChange={(v) => { setRn(v); setStep("0"); }} options={[{ value: "4", label: "N = 4" }, { value: "8", label: "N = 8" }]} />
            <Segmented value={String(st)} onChange={setStep} options={Array.from({ length: 2 * ringN - 1 }, (_, i) => ({ value: String(i), label: i === 0 ? "初始" : i <= ringN - 1 ? "RS " + i : "AG " + (i - ringN + 1) }))} />
            {renderRing(theme, ringN, st)}
            <Text>
              Reduce-Scatter 结束时，每张卡恰好持有一块「全局和」（✓）；All-Gather 再用 N−1 步把这些块传遍全环。每一步所有链路同时工作、每卡只收发 1/N 的数据，因此总耗时 ≈ 2(N−1)/N × S ÷ B。nccl-tests 正是用这个系数把实测的 algbw 换算成总线带宽 busbw。
            </Text>
          </Section>

          <Section heading="③ 交互：分桶重叠前后对比" caption="示意配置：BF16 梯度；反向时长按每卡固定 micro-batch 粗估；环上每跳延迟按 5 µs 计。所有数字均为示意，仅用于建立直觉">
            <Segmented value={ov} onChange={setOv} options={[{ value: "off", label: "不重叠（前）" }, { value: "on", label: "分桶重叠（后）" }]} />
            <Segmented value={model} onChange={setModel} options={[{ value: "1.3B", label: "1.3B（2.6 GB 梯度）" }, { value: "7B", label: "7B（14 GB）" }, { value: "13B", label: "13B（26 GB）" }]} />
            <Segmented value={nStr} onChange={setNStr} options={[{ value: "8", label: "N = 8" }, { value: "64", label: "N = 64" }, { value: "512", label: "N = 512" }]} />
            <Segmented value={bw} onChange={setBw} options={[{ value: "nvlink", label: "NVLink 300 GB/s" }, { value: "ib400", label: "IB 50 GB/s" }, { value: "ib200", label: "25 GB/s" }]} />
            <Segmented value={bucket} onChange={setBucket} options={[{ value: "1", label: "桶 1 MB" }, { value: "25", label: "桶 25 MB（DDP 默认）" }, { value: "200", label: "桶 200 MB" }]} />
            {renderTimeline(theme, sim, overlap)}
            <Metrics
              metrics={[
                { value: fmtS(sim.serialEnd), label: "不重叠步时", detail: "反向 + 全部通信串行" },
                { value: fmtS(sim.overlapEnd), label: "重叠后步时", detail: "通信与反向并行，只剩尾部暴露" },
                { value: fmtS(sim.commTotal), label: "通信总量耗时", detail: BW_NAME[bw] },
                { value: String(sim.nb), label: "桶数", detail: "每桶都要付一次 2(N−1)·α 的固定延迟" },
              ]}
            />
            <Text>
              试试：N = 512 加 1 MB 小桶，固定延迟会累积成秒级；200 MB 大桶则第一桶要等很久才发，尾部暴露变长。默认 25 MB 是两者的折中。通信总量超过反向时长时，重叠也救不回来，只能换更快的网络或压缩通信（梯度累积、低精度通信、更大的 batch）。
            </Text>
          </Section>

          <Section heading="④ 工程流程示意：DDP 一步里发生了什么">
            <Steps
              steps={[
                { title: "构造时分桶", detail: "DDP 按参数注册顺序的逆序把参数装进约 25 MB 的桶，因为反向大致按逆序产生梯度；首轮迭代后会按实际就绪顺序重建桶。" },
                { title: "反向中挂钩", detail: "每个参数的梯度累加器上注册 autograd hook；梯度就绪时 hook 把它标记为 ready。" },
                { title: "桶满即发", detail: "一个桶里的梯度全部 ready，立刻在独立的 NCCL 通信流上异步启动 AllReduce，计算流继续算前面层的反向。" },
                { title: "等待与回写", detail: "反向结束后，DDP 等所有桶的通信完成，把平均后的梯度写回 param.grad；优化器随后更新。" },
                { title: "梯度累积时跳过", detail: "多个 micro-batch 累积时，用 no_sync() 让前几次反向不通信，只在最后一次同步，摊薄通信成本。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 真实工程代价与适用边界">
            <Table
              columns={["问题", "表现", "常见对策"]}
              rows={[
                ["延迟项随 N 线性增长", "Ring 需要 2(N−1) 跳，千卡规模下小消息被延迟主导", "NCCL 自动切换 Tree、NVLS（NVLink SHARP）、CollNet 等算法；分层：节点内 NVLink 先归约，再跨节点"],
                ["通信抢占计算资源", "NCCL 内核要占用若干 SM 和显存带宽，重叠时反向内核会变慢", "限制 NCCL 通道数 / CTA 数；把通信放到不同 stream 并控制优先级"],
                ["尾部无法隐藏", "最后一个桶（离输入最近的层）一定在反向结束后才发", "最后一桶用更小的尺寸；FSDP 用前向预取 All-Gather 继续重叠"],
                ["桶顺序与就绪顺序不一致", "前面的桶迟迟凑不满，阻塞后续桶", "DDP 首轮后重建桶；静态图模式（static_graph）"],
                ["未使用参数", "某些参数不产生梯度，桶永远凑不满而卡死", "find_unused_parameters=True（有额外遍历开销），或改模型保证全部参与"],
                ["慢卡 / 网络抖动", "集合通信要等最慢的一张卡，单卡变慢就拖慢全体", "监控每步通信耗时，定位慢节点并隔离"],
              ]}
            />
          </Section>

          <Section heading="⑥ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "PyTorch Distributed: Experiences on Accelerating Data Parallel Training（DDP 分桶与重叠设计）", site: "arXiv 2006.15704 · VLDB 2020", href: "https://arxiv.org/abs/2006.15704" },
                { title: "nccl-tests PERFORMANCE.md（algbw / busbw 与 2(n−1)/n 系数推导）", site: "NVIDIA GitHub", href: "https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md" },
                { title: "NCCL Collective Operations", site: "NVIDIA 文档", href: "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html" },
                { title: "Distributed Data Parallel（内部设计说明）", site: "PyTorch 文档", href: "https://docs.pytorch.org/docs/stable/notes/ddp.html" },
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
              { value: "comm", label: "集合通信" },
              { value: "sys", label: "训练系统" },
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
  { cat: "comm", term: "AllReduce", meaning: "每张卡各有一份数据，最后每张卡都拿到所有卡数据的总和（或平均）。", why: "数据并行每一步用它同步梯度，保证各卡模型一致。" },
  { cat: "comm", term: "Ring AllReduce", meaning: "所有卡连成一个环，数据切成小块，一边传一边加，再沿环把结果复制回去。", why: "每卡发送量约为数据量的 2 倍，基本与卡数无关，带宽利用最优。" },
  { cat: "comm", term: "Reduce-Scatter", meaning: "求和之后，每张卡只拿结果的其中一块。", why: "Ring AllReduce 的前半段；FSDP/ZeRO 在反向时只用这一步。" },
  { cat: "comm", term: "All-Gather", meaning: "把每张卡手里的一块拼起来，发给所有卡。", why: "Ring AllReduce 的后半段；FSDP 在前向时用它临时取回完整参数。" },
  { cat: "comm", term: "α-β 模型", meaning: "通信时间 = 固定启动延迟 α × 次数 + 数据量 ÷ 带宽。", why: "用来判断瓶颈是在延迟（小消息、多卡）还是在带宽（大消息）。" },
  { cat: "comm", term: "algbw / busbw", meaning: "algbw 是数据量除以耗时；busbw 再乘以 2(n−1)/n，换算成链路实际承载的带宽。", why: "nccl-tests 用 busbw 和硬件峰值比较，判断集合通信有没有跑满网络。" },
  { cat: "comm", term: "Tree / NVLS / CollNet", meaning: "NCCL 除环形外的其他算法：树形、借助 NVSwitch 内的计算、借助网络交换机做归约。", why: "大规模下降低延迟项，NCCL 会按消息大小与拓扑自动选择。" },
  { cat: "comm", term: "NCCL", meaning: "英伟达的 GPU 集合通信库。", why: "PyTorch、Megatron、DeepSpeed 的跨卡通信基本都走它。" },
  { cat: "sys", term: "数据并行（DP / DDP）", meaning: "每张卡放一份完整模型，各算不同的数据，再把梯度平均。", why: "最基础的并行方式，梯度同步是它唯一的通信。" },
  { cat: "sys", term: "梯度分桶（Bucketing）", meaning: "把很多小参数的梯度装进约 25 MB 的「桶」里，一次发一桶。", why: "减少通信次数和启动开销，同时能尽早开始发送。" },
  { cat: "sys", term: "通信-计算重叠", meaning: "网卡在传数据的同时，GPU 继续算别的东西。", why: "把梯度同步藏到反向计算后面，缩短每步耗时。" },
  { cat: "sys", term: "暴露通信", meaning: "没有被计算掩盖、GPU 只能干等的那部分通信时间。", why: "衡量重叠效果的关键指标，至少包括最后一个桶。" },
  { cat: "sys", term: "CUDA Stream", meaning: "GPU 上的一条任务队列，不同队列的任务可以同时跑。", why: "DDP 把 NCCL 通信放在独立的流上，才能与计算并行。" },
  { cat: "sys", term: "autograd hook", meaning: "在自动求导过程中挂的回调，某个梯度算好时自动触发。", why: "DDP 靠它知道哪个桶已经凑满、可以发送。" },
  { cat: "sys", term: "no_sync / 梯度累积", meaning: "连续几个小批次只在本地累加梯度，最后一次才同步。", why: "把通信次数降为原来的几分之一。" },
  { cat: "sys", term: "NVLink / InfiniBand / RoCE", meaning: "NVLink 是节点内 GPU 直连高速链路；IB 和 RoCE 是跨服务器的高速网络。", why: "决定公式里的带宽 B，跨节点通常慢一个数量级。" },
  { cat: "news", term: "MoE 激活参数", meaning: "混合专家模型总参数很多，但每个 token 只用其中一小部分。", why: "Xing4.1 总参数 2850 亿，每 token 只激活 170 亿，推理成本大降。" },
  { cat: "news", term: "昇腾 910C / MindSpore", meaning: "华为的 AI 训练芯片与配套深度学习框架。", why: "Xing4.1 全程基于它们训练，是国产算力替代的公开样本。" },
  { cat: "news", term: "递归自我改进（RSI）", meaning: "让 AI 参与改进下一代 AI 的研发流程。", why: "DeepMind 称这是近期能力跃升的主因，也是安全界最关注的方向。" },
  { cat: "news", term: "新云（Neocloud）", meaning: "专门出租 GPU 算力的新兴云厂商，如 CoreWeave、Nebius。", why: "英伟达要求它们先交客户名单才配卡，影响算力分配格局。" },
  { cat: "news", term: "PDK（工艺设计套件）", meaning: "晶圆厂给芯片设计公司的「设计规则说明书」和元件库。", why: "A14 PDK 0.9 就绪意味着客户可以开始设计 1.4 纳米级芯片。" },
  { cat: "news", term: "ECR 等离子体", meaning: "电子回旋共振：用微波加磁场让电子高速旋转、电离气体。", why: "火星制氧原型靠它在室温下拆开二氧化碳。" },
  { cat: "news", term: "血脑屏障", meaning: "脑血管内壁的一层严密屏障，挡住大多数药物进入大脑。", why: "BrainBots 设法主动穿过它，提高脑瘤化疗药的到达量。" },
  { cat: "news", term: "死缓 + 终身监禁", meaning: "死刑缓期两年，期满减为无期徒刑后不得再减刑或假释。", why: "用于蓝天立等特大受贿案的判罚方式。" },
];
