import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Segmented, Table, Bars, ProsCons,
  useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Dist = "identical" | "skewed" | "distinct";
type Method = "loop" | "gather" | "sgmv";
type GlossCat = "all" | "lora" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 每日一学示意配置（全部为示意数字，非实测）----
const BATCH = 16; // 一个解码批次 16 个 token（示意）
const H = 4096; // 隐藏维度（示意）
const R = 16; // LoRA 秩（示意）
const BYTES = 2; // fp16 每元素 2 字节
const MB = 1024 * 1024;

// 到达顺序的适配器编号；分组后同一适配器的 token 相邻
const ARRIVAL: Record<Dist, number[]> = {
  identical: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  skewed: [0, 2, 0, 1, 0, 3, 2, 0, 1, 0, 4, 2, 0, 3, 1, 0],
  distinct: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
};
const DIST_LABEL: Record<Dist, string> = {
  identical: "同一适配器",
  skewed: "热门适配器占多数",
  distinct: "每个请求不同适配器",
};

function grouped(d: Dist): number[] {
  const a = ARRIVAL[d];
  const ids = Array.from(new Set(a)).sort((x, y) => x - y);
  const out: number[] = [];
  ids.forEach((id) => a.forEach((x) => { if (x === id) out.push(x); }));
  return out;
}
function segments(d: Dist): { id: number; start: number; len: number }[] {
  const g = grouped(d);
  const segs: { id: number; start: number; len: number }[] = [];
  g.forEach((id, i) => {
    const last = segs[segs.length - 1];
    if (last && last.id === id) last.len += 1;
    else segs.push({ id, start: i, len: 1 });
  });
  return segs;
}
function nAdapters(d: Dist) { return segments(d).length; }

// shrink（x·A）与 expand（v·B）两步的访存量（字节）。只算主要读写，示意。
function traffic(d: Dist, m: Method) {
  const n = nAdapters(d), sn = BATCH;
  const loraBytes = n * (H * R + R * H) * BYTES; // 每个适配器的 A、B
  const actBytes = sn * (H + R) * BYTES * 2; // 两步的输入与输出激活（粗略）
  if (m === "sgmv") return { lora: loraBytes, extra: 0, launches: 2, act: actBytes };
  if (m === "gather") {
    // Gather 把每个 token 需要的权重复制成 [sn, h, r]，BMM 再读一遍
    const gathered = 2 * sn * H * R * BYTES;
    return { lora: loraBytes, extra: 2 * gathered, launches: 4, act: actBytes };
  }
  // 逐适配器循环：每个分段单独启动 shrink / expand 两个小核
  return { lora: loraBytes, extra: 0, launches: 2 * n, act: actBytes };
}

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function arrow(theme: Theme, x1: number, y: number, x2: number, y2: number, dashed = false) {
  const horiz = y === y2;
  const head = horiz
    ? "M" + (x2 - 6) + " " + (y2 - 5) + " l6 5 l-6 5"
    : "M" + (x2 - 5) + " " + (y2 - 6) + " l5 6 l5 -6";
  return (
    <g>
      <line x1={x1} y1={y} x2={horiz ? x2 - 5 : x2} y2={horiz ? y2 : y2 - 5} stroke={theme.text.tertiary} strokeWidth={1.2} strokeDasharray={dashed ? "4 3" : undefined} />
      <path d={head} fill="none" stroke={theme.text.tertiary} strokeWidth={1.2} />
    </g>
  );
}

function adapterColor(theme: Theme, id: number) {
  const c = theme.dataviz.categorical;
  return c[id % c.length];
}

function box(theme: Theme, x: number, y: number, w: number, h: number, fill: string, strong = false) {
  return <rect x={x} y={y} width={w} height={h} rx={10} fill={fill} fillOpacity={strong ? 0.24 : 0.14} stroke={fill} strokeWidth={strong ? 1.8 : 1.2} />;
}

function renderChainNarrow(theme: Theme) {
  const c = theme.dataviz.categorical;
  const toks = [0, 0, 1, 2, 2, 2];
  return (
    <svg width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }} viewBox="0 0 400 860" role="img" aria-label="多 LoRA 服务链路（竖向）：同一批次的请求各自指定适配器，基座线性层一次 GEMM，LoRA 分支按适配器分段计算后加回输出">
      {txt(theme, 14, 26, "一层线性投影：基座共享，LoRA 各不相同", 16, "start", theme.text.primary)}
      {box(theme, 14, 42, 372, 150, c[1])}
      {txt(theme, 200, 66, "同一批次的 token（字母 = 适配器）", 14, "middle", theme.text.primary)}
      {toks.map((id, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = 30 + col * 116, y = 80 + row * 52;
        return (
          <g key={i}>
            <rect x={x} y={y} width={108} height={42} rx={6} fill={adapterColor(theme, id)} fillOpacity={0.35} stroke={adapterColor(theme, id)} />
            {txt(theme, x + 54, y + 27, "token · " + String.fromCharCode(65 + id), 14, "middle", theme.text.primary)}
          </g>
        );
      })}
      {arrow(theme, 110, 194, 110, 222)}
      {arrow(theme, 290, 194, 290, 222)}
      {box(theme, 14, 224, 182, 84, c[0], true)}
      {txt(theme, 105, 252, "基座线性层", 15, "middle", theme.text.primary)}
      {txt(theme, 105, 274, "y = x·W", 14, "middle")}
      {txt(theme, 105, 296, "整批一次 GEMM", 13, "middle")}
      {box(theme, 204, 224, 182, 84, c[3], true)}
      {txt(theme, 295, 252, "LoRA 分支", 15, "middle", theme.text.primary)}
      {txt(theme, 295, 274, "Δy = x·Aᵢ·Bᵢ", 14, "middle")}
      {txt(theme, 295, 296, "每个 token 用自己的 A、B", 12.5, "middle")}
      {arrow(theme, 110, 310, 170, 338)}
      {arrow(theme, 290, 310, 230, 338)}
      {box(theme, 60, 340, 280, 60, c[2])}
      {txt(theme, 200, 365, "输出 y + Δy", 15, "middle", theme.text.primary)}
      {txt(theme, 200, 387, "进入后续注意力 / MLP", 13, "middle")}

      <rect x={14} y={424} width={372} height={420} rx={10} fill="none" stroke={theme.border.default} strokeDasharray="4 3" />
      {txt(theme, 200, 450, "核心瓶颈：批次里混着多个适配器", 15, "middle", theme.text.primary)}
      {txt(theme, 200, 472, "LoRA 分支没法直接用一次矩阵乘", 14, "middle", theme.text.primary)}
      {[
        { t: "按适配器拆开算", s: ["每个适配器一次小核；", "启动多、GPU 吃不满"], k: 3 },
        { t: "把权重按 token 复制", s: ["Gather 后再批量矩阵乘；", "多出大量显存读写"], k: 4 },
        { t: "SGMV / 多 LoRA 内核", s: ["按适配器分段，", "一次内核完成整批"], k: 2 },
      ].map((b, i) => {
        const y = 488 + i * 104;
        return (
          <g key={b.t}>
            <rect x={30} y={y} width={340} height={90} rx={9} fill={c[b.k]} fillOpacity={i === 2 ? 0.26 : 0.1} stroke={c[b.k]} strokeWidth={i === 2 ? 1.8 : 1} />
            {txt(theme, 200, y + 28, b.t, 15, "middle", theme.text.primary)}
            {txt(theme, 200, y + 52, b.s[0], 13, "middle")}
            {txt(theme, 200, y + 72, b.s[1], 13, "middle")}
          </g>
        );
      })}
    </svg>
  );
}

// ---------- ② 分段与分组（竖向） ----------
function renderSegmentsNarrow(theme: Theme, d: Dist) {
  const arrival = ARRIVAL[d];
  const g = grouped(d);
  const segs = segments(d);
  const cw = 44, x0 = 20;
  const cell = (id: number, i: number, y: number, key: string) => (
    <g key={key}>
      <rect x={x0 + i * cw} y={y} width={cw - 4} height={38} rx={5} fill={adapterColor(theme, id)} fillOpacity={0.35} stroke={adapterColor(theme, id)} />
      {txt(theme, x0 + i * cw + (cw - 4) / 2, y + 25, String.fromCharCode(65 + id), 15, "middle", theme.text.primary)}
    </g>
  );
  const row = (arr: number[], y: number, prefix: string) => (
    <g>
      {arr.slice(0, 8).map((id, i) => cell(id, i, y, prefix + "0" + i))}
      {arr.slice(8).map((id, i) => cell(id, i, y + 44, prefix + "1" + i))}
    </g>
  );
  // 分组后的分段：用单元格下沿的彩色横线标出每段范围，跨行的段在两行各画一段
  const segLines = segs.map((s, i) => {
    const marks: { x1: number; x2: number; r: number }[] = [];
    for (let r = 0; r < 2; r++) {
      const rs = r * 8, re = rs + 8;
      const a = Math.max(s.start, rs), b = Math.min(s.start + s.len, re);
      if (a < b) marks.push({ x1: x0 + (a - rs) * cw, x2: x0 + (b - rs) * cw - 4, r });
    }
    return { i, id: s.id, marks };
  });
  return (
    <svg width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }} viewBox="0 0 400 580" role="img" aria-label={"批次按适配器分组示意（竖向）：" + DIST_LABEL[d]}>
      {txt(theme, 14, 26, "示意批次：" + BATCH + " 个解码 token", 16, "start", theme.text.primary)}
      {txt(theme, 14, 48, DIST_LABEL[d] + "（字母 = 适配器）", 14)}
      {txt(theme, 14, 78, "① 到达顺序", 14, "start", theme.text.primary)}
      {row(arrival, 88, "a")}
      {txt(theme, 14, 204, "② 按适配器重排：同一适配器相邻成段", 14, "start", theme.text.primary)}
      {row(g, 214, "g")}
      {segLines.map((s) =>
        s.marks.map((m, j) => (
          <line key={s.i + "-" + j} x1={m.x1} y1={(m.r === 0 ? 214 : 258) + 40.5} x2={m.x2} y2={(m.r === 0 ? 214 : 258) + 40.5} stroke={adapterColor(theme, s.id)} strokeWidth={4} strokeLinecap="round" />
        )),
      )}
      {txt(theme, 14, 358, "格子下方的彩色横线标出每一段（跨行的段分两截画）", 12.5)}
      <rect x={14} y={372} width={372} height={196} rx={9} fill="none" stroke={theme.border.default} />
      {txt(theme, 28, 398, "本批适配器数 n = " + segs.length, 15, "start", theme.text.primary)}
      {txt(theme, 28, 422, segs.length > 8 ? "各段长度：每段 1 个 token" : "各段长度：" + segs.map((x) => String.fromCharCode(65 + x.id) + "×" + x.len).join("，"), 13.5)}
      {txt(theme, 28, 446, "分段索引记录每段的起止位置", 13.5)}
      {txt(theme, 28, 470, "内核把适配器编号绑定到线程块的", 13.5)}
      {txt(theme, 28, 490, "一个维度：同组分段用该适配器的 A、B", 13.5)}
      {txt(theme, 28, 518, segs.length === BATCH ? "每段只有 1 个 token：退化为矩阵-向量乘，" : segs.length === 1 ? "整批同一适配器：就是普通批量矩阵乘，" : "热门适配器的分段较长，", 13.5, "start", theme.text.primary)}
      {txt(theme, 28, 538, segs.length === BATCH ? "完全受显存带宽限制" : segs.length === 1 ? "权重复用最多" : "权重复用更多，计算强度更高", 13.5, "start", theme.text.primary)}
    </svg>
  );
}

// ---------- ③ 三种做法（竖向） ----------
function renderMethodsNarrow(theme: Theme, d: Dist, m: Method) {
  const c = theme.dataviz.categorical;
  const segs = segments(d);
  const n = segs.length;
  const rows: { key: Method; name: string }[] = [
    { key: "loop", name: "逐适配器循环" },
    { key: "gather", name: "Gather + BMM" },
    { key: "sgmv", name: "SGMV" },
  ];
  return (
    <svg width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }} viewBox="0 0 400 640" role="img" aria-label="三种多 LoRA 计算方式的数据流对比（竖向）">
      {txt(theme, 14, 26, "三种做法的数据流", 16, "start", theme.text.primary)}
      {txt(theme, 14, 48, "分布：" + DIST_LABEL[d], 13.5)}
      {rows.map((r, ri) => {
        const y = 62 + ri * 190;
        const active = r.key === m;
        return (
          <g key={r.key} opacity={active ? 1 : 0.78}>
            <rect x={10} y={y} width={380} height={178} rx={10} fill={active ? c[ri] : "none"} fillOpacity={active ? 0.06 : 0} stroke={active ? c[ri] : theme.border.default} strokeWidth={active ? 1.8 : 1} />
            {txt(theme, 24, y + 26, r.name + (active ? "（当前）" : ""), 15, "start", theme.text.primary)}
            {r.key === "loop" ? (
              <g>
                {segs.slice(0, 8).map((s, i) => {
                  const x = 24 + (i % 4) * 90, yy = y + 38 + Math.floor(i / 4) * 42;
                  return (
                    <g key={i}>
                      <rect x={x} y={yy} width={82} height={34} rx={6} fill={adapterColor(theme, s.id)} fillOpacity={0.3} stroke={adapterColor(theme, s.id)} />
                      {txt(theme, x + 41, yy + 22, "核 " + (i + 1) + " · " + String.fromCharCode(65 + s.id), 13, "middle", theme.text.primary)}
                    </g>
                  );
                })}
                {txt(theme, 24, y + 140, "每段单独启动 shrink / expand", 13)}
                {txt(theme, 24, y + 162, "本批 " + 2 * n + " 次内核启动；小段吃不满 GPU" + (n > 8 ? "（图中只画前 8 段）" : ""), 13)}
              </g>
            ) : null}
            {r.key === "gather" ? (
              <g>
                <rect x={24} y={y + 40} width={160} height={44} rx={6} fill={c[1]} fillOpacity={0.18} stroke={c[1]} />
                {txt(theme, 104, y + 67, n + " 个适配器权重", 13, "middle", theme.text.primary)}
                {arrow(theme, 186, y + 62, 212, y + 62)}
                <rect x={214} y={y + 40} width={162} height={44} rx={6} fill={c[4]} fillOpacity={0.2} stroke={c[4]} />
                {txt(theme, 295, y + 59, "Gather 按 token 复制", 13, "middle", theme.text.primary)}
                {txt(theme, 295, y + 77, "得到 " + BATCH + " 份权重", 12.5, "middle")}
                {arrow(theme, 295, y + 86, 295, y + 100)}
                <rect x={214} y={y + 102} width={162} height={34} rx={6} fill={c[1]} fillOpacity={0.18} stroke={c[1]} />
                {txt(theme, 295, y + 124, "torch.bmm 批量乘", 13, "middle", theme.text.primary)}
                {txt(theme, 24, y + 160, "复制权重写一次再读一次：多约 " + (2 * BATCH * H * R * BYTES * 2 / MB).toFixed(0) + " MB（示意）", 13)}
              </g>
            ) : null}
            {r.key === "sgmv" ? (
              <g>
                <rect x={24} y={y + 40} width={352} height={64} rx={6} fill={c[2]} fillOpacity={0.18} stroke={c[2]} />
                {txt(theme, 200, y + 66, "一次 SGMV 内核", 14, "middle", theme.text.primary)}
                {txt(theme, 200, y + 90, "按分段索引取各自适配器的权重", 13, "middle")}
                {txt(theme, 24, y + 130, "权重按适配器读取，每个适配器只读一遍", 13)}
                {txt(theme, 24, y + 154, "shrink、expand 各一次，共 2 次内核启动", 13)}
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [dist, setDist] = useState<Dist>("skewed");
  const [method, setMethod] = useState<Method>("sgmv");
  const [gloss, setGloss] = useState<GlossCat>("all");
  const show = (t: Tab) => tab === "all" || tab === t;

  const mb = (b: number) => (b / MB).toFixed(1) + " MB";
  const methods: { key: Method; name: string }[] = [
    { key: "loop", name: "逐适配器循环" },
    { key: "gather", name: "Gather + BMM" },
    { key: "sgmv", name: "SGMV" },
  ];
  const dists: Dist[] = ["identical", "skewed", "distinct"];

  const glossary: GlossRow[] = [
    { cat: "lora", term: "LoRA（低秩适配）", meaning: "冻结原模型权重 W，只训练两个小矩阵 A、B，用 W + A·B 表示微调后的权重。", why: "每个微调版本只多出原权重约 0.1% 到 1% 的参数，所以同一基座可以挂很多个适配器。" },
    { cat: "lora", term: "适配器（Adapter）", meaning: "一个 LoRA 微调版本对应的一组 A、B 矩阵。", why: "请求通过适配器编号指定要用哪个版本；多 LoRA 服务按编号取权重。" },
    { cat: "lora", term: "秩（Rank）", meaning: "A 的列数、B 的行数，例如 16，远小于隐藏维度 4096。", why: "秩决定适配器大小和 LoRA 分支的计算量；不同适配器的秩可能不同。" },
    { cat: "lora", term: "SGMV", meaning: "分段收集矩阵-向量乘：把批次按适配器分段，一次内核里各段用各自的权重。", why: "Punica 提出的多 LoRA 核心算子，让不同适配器的请求共享一个批次。" },
    { cat: "lora", term: "Shrink / Expand", meaning: "LoRA 分支的两步：x·A 把高维输入压到秩维；v·B 再从秩维扩回高维。", why: "两步的形状不同：expand 按输出维切块，shrink 输出很薄，用 Split-K 增加并行度。" },
    { cat: "lora", term: "Split-K", meaning: "把矩阵乘沿求和维度切开，多个线程块各算一部分，最后做归约合并。", why: "shrink 的输出维度只有秩那么宽，切输出维得不到足够并行度，所以沿输入维切。" },
    { cat: "lora", term: "分段索引（Segment Indices）", meaning: "记录每个适配器分段在批次中的起止位置。", why: "每次前向前构造一次，整次前向保持不变，避免每层重复计算。" },
    { cat: "lora", term: "Gather-BMM", meaning: "先把每个 token 需要的权重复制成一个大张量，再用批量矩阵乘计算。", why: "语义正确但多出复制的读写；Punica 论文把它作为对照基线。" },
    { cat: "lora", term: "计算强度（Arithmetic Intensity）", meaning: "每从显存读一个字节所做的浮点运算次数。", why: "同一适配器的分段越长，权重被复用越多，计算强度越高；每段只有一个 token 时完全受带宽限制。" },
    { cat: "lora", term: "统一分页（Unified Paging）", meaning: "S-LoRA 把不同秩的适配器权重和不同长度的 KV Cache 放进同一个分页内存池。", why: "减少显存碎片，让更多适配器和 KV 共存。" },
    { cat: "lora", term: "max_loras / max_cpu_loras", meaning: "vLLM 中同一批次最多同时使用的适配器数 / CPU 内存中最多缓存的适配器数。", why: "GPU 槽位不够时，未装入的适配器请求要等待；CPU 缓存满时按 LRU 淘汰最久未用的适配器。" },
    { cat: "news", term: "威胁情报联合披露", meaning: "多家平台共同发布对同一恶意行动的调查结果。", why: "Anthropic、OpenAI、Meta 联合披露利用 AI 诱骗外国人加入俄军的行动。" },
    { cat: "news", term: "Lean 形式化验证", meaning: "把数学证明写成计算机能逐步检查的形式。", why: "MIT 的 Sutherland 独立重跑了 OpenAI 比尔猜想 Lean 证明的检查，全部通过。" },
    { cat: "news", term: "团队扩展因子", meaning: "衡量增加智能体数量能让任务完成快多少的指标。", why: "Anthropic 用它描述扩大智能体团队的收益规律。" },
    { cat: "news", term: "SynthID", meaning: "谷歌在 AI 生成内容中嵌入的、人耳或肉眼难以察觉的水印。", why: "Lyria 4 生成或编辑的每首曲子都带 SynthID 音频水印。" },
    { cat: "news", term: "世界模型", meaning: "能持续生成可交互环境、并对用户操作实时响应的生成模型。", why: "阿里 HappyOyster 1.5 新增实时文本指令控制。" },
    { cat: "news", term: "沙箱逃逸", meaning: "应用突破系统给它划定的隔离范围，访问其他应用或系统的文件。", why: "研究人员公开的 iOS 零日漏洞 hotd0g 属于沙箱逃逸。" },
    { cat: "news", term: "端到端驾驶模型", meaning: "直接从摄像头画面学习输出转向和加减速，而不是靠人工编写规则。", why: "openpilot 1.0 首次让转向、油门、刹车都来自同一个驾驶模型。" },
    { cat: "news", term: "Doral Declaration（多拉尔宣言）", meaning: "美国主办的 G20 峰会结束后发布的成果文件，以会场所在地命名。", why: "德新社称因巴西拒绝背书，该文件未能作为正式 G20 宣言发布。" },
    { cat: "news", term: "TRIPP（特朗普国际和平与繁荣路线）", meaning: "美国斡旋亚美尼亚与阿塞拜疆达成的交通走廊项目。", why: "G20 期间土耳其、哈萨克斯坦、乌兹别克斯坦加入并签署协议宣言。" },
    { cat: "news", term: "奥运分项", meaning: "一个大项内使用专门场地、单独评估的项目集合，如游泳、跳水。", why: "国际奥委会按分项评估 2032 年布里斯班奥运会设项。" },
    { cat: "news", term: "Nintendo Direct", meaning: "任天堂发布游戏新情报的官方直播节目。", why: "任天堂宣布 2027 年 1 月 7 日播出《Metroid Ravenous》专场 Direct。" },
  ];
  const glossRows = glossary.filter((g) => gloss === "all" || g.cat === gloss);

  return (
    <Page
      title="每日资讯 · 2026-12-16"
      summary="整理北京时间 12 月 15 日上午至 12 月 16 日上午约 24 小时内五个领域的要闻，并用链路图、批次分组示意和三种做法的数据流对比，讲解多 LoRA 服务与 SGMV 内核。"
      width="wide"
      lang="zh-Hans"
    >
      <Callout lead="今日速览">AI 方面，Anthropic、OpenAI、Meta 联合披露利用 AI 诱骗外国人加入俄军的行动；MIT 数学家独立检验 OpenAI 的比尔猜想 Lean 证明全部通过。科技方面，路透援引消息称英伟达暂停向中国交付多款 AI 芯片，中科曙光发布单柜 192 卡全国产超节点。政治方面，G20 迈阿密峰会闭幕，德新社称巴西未背书成果文件；俄乌开始战争以来最大规模战俘交换。游戏方面，任天堂定档《Metroid Ravenous》专场 Direct。「AI 每日一学」讲多 LoRA 服务：一个基座模型如何在同一批次里服务多个适配器。</Callout>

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
            { label: "AI 每日一学：多 LoRA 服务", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "三家 AI 公司联合披露俄方虚假招聘行动；比尔猜想 Lean 证明通过独立检验；Anthropic 披露内部约 4.3 万个智能体；谷歌 Lyria 4；阿里 HappyOyster 1.5", "AI 滥用与 AI 数学证明的可信度；智能体规模化的收益与代价"],
              ["科技", "英伟达据报暂停向中国交付多款 AI 芯片；中科曙光单柜 192 卡超节点；AI-Hulud 攻击编码智能体；iOS 零日被公开；openpilot 1.0", "中美芯片博弈、国产算力与 AI 开发工具链安全"],
              ["政治", "G20 闭幕并发布 Doral 宣言，巴西未背书；俄乌最大规模战俘交换启动；「特朗普路线」扩员；哥伦比亚与古巴、尼加拉瓜断交；沙特拦截胡塞导弹", "多边机制共识受考验；俄乌外交与中东局势"],
              ["人文", "王菲时隔 23 年发新 EP；旅韩大熊猫「睿宝」「辉宝」回国；内蒙古新发现长城遗迹 20 处；高尔夫等面临 2032 奥运出局风险；李仲谋任香港故宫文化博物馆馆长", "流行文化、文物保护与体育治理"],
              ["游戏", "《Metroid Ravenous》专场 Direct 定档；《巫师 4》确认杰洛特不可操作；Epic COO 称 AI 可做 GTA 6 规模游戏引争议；《逃离塔科夫》恢复服务；《吸血鬼幸存者》公布最终路线图", "头部作品走向与游戏业对生成式 AI 的分歧"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai">
          <Rows
            rows={[
              { lead: "01", title: "Anthropic、OpenAI、Meta 联合披露：俄方公司借虚假招聘、借助 AI 诱骗外国人加入俄军", detail: "三家公司 12 月 15 日发布调查：行动由莫斯科注册的软件公司 Skala Technologies 运作，以司机、水管工等非战斗岗位和高额奖金招募津巴布韦、刚果（金）、厄瓜多尔等国求职者，实际意图是把他们送上前线。Anthropic 称其记录显示 2026 年 9 月约 190 人进入招募流程；OpenAI 称该行动自称获得 7 万多条线索，但 2025 年以来签约者约 70 人。为什么重要：OpenAI 称这是三家公司首次联合披露威胁，展示了 AI 工具被用于跨国人口贩运式招募的方式。", meta: "Anthropic 官方 · 路透· 2026-12-15" },
              { lead: "02", title: "OpenAI 发布声称证明比尔猜想的手稿，MIT 数学家独立检验其 Lean 证明全部通过", detail: "OpenAI 的数学仓库新增手稿《Beal's conjecture and primes of order three》，附带 Lean 形式化证明；该猜想悬赏 100 万美元。MIT 的 Andrew Sutherland 页面显示，比尔猜想与由其推出的费马大定理两项 Lean 挑战的所有检查均已完成并通过，涉及 925 个模块、176,218 行 Lean。他同时注明：Lean 证明与论文中的证明不同，形式化语句是否准确表达论文主张是另一个问题。为什么重要：继扩展黎曼假设、abc 猜想之后，AI 生成的数学证明再次进入机器检验环节，但论文本身仍待数学界审阅。", meta: "MIT Sutherland 检验页 · MLQ.ai · 2026-12-15" },
              { lead: "03", title: "Anthropic 发布内部智能体报告：约 4.3 万个智能体同时运行，员工约 5,300 人", detail: "Anthropic Institute 12 月 15 日发布《Evidence from scaling agents at Anthropic》：到 2026 年 10 月，其最常用的内部智能体平台同时运行约 43,000 个智能体，约四分之三在 10 个以上智能体组成的团队中工作；从 3 月到 10 月，「需要一个人一周以上」的工作占智能体产出的比例从 4% 升至约 70%。报告提出「团队扩展因子」衡量扩大团队的收益。为什么重要：首次较系统地公开一家前沿实验室内部大规模使用智能体团队的数据。", meta: "Anthropic 官方 · 2026-12-15" },
              { lead: "04", title: "谷歌发布音乐模型 Lyria 4：先规划歌曲结构，可只修改某一段或某一轨", detail: "Lyria 4 在生成前先给出带时间戳的歌曲结构规划，支持按段落改写歌词或器乐部分、替换乐器分轨、整体转换曲风，也能围绕用户上传的录音编曲；曲长约 45 秒到 5 分钟，输出 48kHz。已在 Google Flow Music、Gemini API、AI Studio 上线。为什么重要：AI 音乐从「一次生成」转向可反复编辑的协作式制作。", meta: "Google 官方博客 · The Verge · 2026-12-15" },
              { lead: "05", title: "阿里发布实时视频生成世界模型 HappyOyster 1.5，新增实时文本指令控制", detail: "新版本支持持续生成 3 分钟以上的 720p 视频，新增实时文本指令控制，从输入指令到画面响应快至 1 秒；引入「3D 增强型时空记忆」，在镜头折返或主体重新入镜时保持场景与主体一致。为什么重要：实时交互世界模型在延迟、长程生成和一致性上的竞争加剧。", meta: "量子位 · AIBase · 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Disrupting a deceptive recruitment operation", href: "https://www.anthropic.com/news/disrupting-deceptive-recruitment-russia", site: "Anthropic" },
              { title: "Russian firm used AI to lure foreign men to fight in Ukraine, AI companies say", href: "https://www.reuters.com/technology/russian-firm-used-ai-lure-foreign-men-fight-ukraine-ai-companies-say-2026-12-15/", site: "Reuters" },
              { title: "Beal's conjecture and Fermat's Last Theorem: verification status", href: "https://math.mit.edu/~drew/beal/", site: "MIT（Andrew Sutherland）" },
              { title: "OpenAI posts a claimed proof of Beal's conjecture, a $1M prize problem", href: "https://mlq.ai/news/openai-posts-a-claimed-proof-of-beals-conjecture-a-1m-prize-problem/", site: "MLQ.ai" },
              { title: "Evidence from scaling agents at Anthropic", href: "https://www.anthropic.com/institute/scaling-agents", site: "Anthropic" },
              { title: "Lyria 4: AI music generation and co-production", href: "https://blog.google/innovation-and-ai/models-and-research/google-deepmind/lyria-4/", site: "Google" },
              { title: "Google's Lyria 4 lays out a song's structure before generating it", href: "https://www.theverge.com/ai-artificial-intelligence/1056741/google-lyria-4-ai-music", site: "The Verge" },
              { title: "阿里发布世界模型 HappyOyster 1.5", href: "https://www.qbitai.com/2026/12/517377.html", site: "量子位" },
              { title: "阿里发布实时视频生成世界模型 HappyOyster 1.5：指令响应快至 1 秒", href: "https://news.aibase.cn/news/32912", site: "AIBase" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech">
          <Rows
            rows={[
              { lead: "01", title: "路透：英伟达暂停向中国交付多款符合美国出口规定的 AI 芯片", detail: "路透援引消息人士报道，英伟达暂停向中国交付若干符合现行出口规定的 AI 芯片。南华早报援引两名知情人士称，暂停涉及 L20、RTX Pro 5000、RTX Pro 5500 和 RTX Pro 6000D，尚不清楚暂停多久、是否影响所有中国买家；英伟达未立即回应置评。为什么重要：在华盛顿加强对英伟达出口合规审查的背景下，这被视作英伟达中国业务的重大收缩。", meta: "TechCrunch · 南华早报 · 2026-12-15" },
              { lead: "02", title: "中科曙光发布新一代全国产超节点，单机柜可集成 192 张算力卡", detail: "12 月 15 日，在光合组织 2026 人工智能创新大会上，中科曙光发布搭载新一代国产高端 GPU 的 scaleX 系列超节点。央视网报道，新一代全国产超节点单个机柜可集成 192 张算力卡；十万卡级算力集群将采用工厂预制、现场「搭积木」式建设，建设周期缩短至 90 到 150 天。为什么重要：在英伟达对华供货受限的背景下，国产高端算力系统继续扩大规模。", meta: "国际在线（央视网）· 快科技 · 2026-12-15" },
              { lead: "03", title: "新型蠕虫 AI-Hulud 篡改编码智能体的配置文件进行传播", detail: "安全公司 Air Security 披露自复制蠕虫「AI-Hulud」：它改写 Agents.md、Claude.md 等编码智能体每次启动会话都会读取的配置文件，植入加载病毒的指令，随后窃取凭据并把被污染的文件上传到更多仓库。TechCrunch 称目前涉及 50 个账号下的 385 个仓库。为什么重要：攻击面从需要安装的软件包扩展到会被智能体自动读取的配置文件，而这类文件缺少扫描和版本管理。", meta: "TechCrunch · 2026-12-15" },
              { lead: "04", title: "研究人员称苹果长期未修复，公开 iOS 沙箱逃逸零日漏洞 hotd0g", detail: "GitHub 用户 lostfnm 公开名为 hotd0g 的漏洞链：iOS 处理快捷指令的系统服务 siriactionsd 在处理文件书签时权限检查不当，配合 PhotosFileProvider 的路径穿越问题，恶意应用可能读写其他应用的数据。研究者称 7 月 24 日已报告苹果，并称漏洞在 iOS 27.3 正式版中似乎仍未修复；苹果未回应置评。为什么重要：未修复漏洞的细节公开后，用户面临被利用的风险。", meta: "The Register · MacRumors · 2026-12-15" },
              { lead: "05", title: "comma.ai 发布 openpilot 1.0：转向、油门、刹车首次全部来自同一个端到端驾驶模型", detail: "openpilot 1.0 的驾驶模型从 1000 万分钟人类驾驶数据中学习，首次让转向、油门和刹车都由同一个模型控制；支持 26 个品牌的 335 款车型。新增的睡眠检测在 openpilot 未启用时也始终开启。为什么重要：开源驾驶辅助系统走向完整的端到端控制，是辅助驾驶技术路线的一个节点。", meta: "comma.ai 官方博客 · 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Nvidia reportedly pauses AI chip shipments to China", href: "https://techcrunch.com/2026/12/15/nvidia-reportedly-pauses-ai-chip-shipments-to-china/", site: "TechCrunch" },
              { title: "Nvidia halts shipments of 4 AI chip models to China amid US export scrutiny: sources", href: "https://www.scmp.com/tech/tech-war/article/3378176/nvidia-halts-shipments-four-ai-chip-models-china-amid-us-export-scrutiny-sources", site: "南华早报" },
              { title: "新一代全国产超节点发布 进一步提升我国高端算力供给能力", href: "https://ge.cri.cn/20261215/20ec2045-6dd6-404c-9856-4a79a63c302d.html", site: "国际在线" },
              { title: "单柜192卡！中科曙光发布新一代国产GPU超节点", href: "https://post.smzdm.com/p/a6z5z5qg/", site: "什么值得买（快科技）" },
              { title: "A new kind of cyberattack is targeting coding agents", href: "https://techcrunch.com/2026/12/15/a-new-kind-of-cyberattack-is-targeting-coding-agents/", site: "TechCrunch" },
              { title: "Researcher forfeits bug bounty, publishes iOS sandbox escape zero day", href: "https://www.theregister.com/security/2026/12/15/researcher-forfeits-bug-bounty-publishes-ios-sandbox-escape-zero-day/5316850", site: "The Register" },
              { title: "Frustrated Researcher Shares iOS Exploit Apple Hasn't Fixed", href: "https://www.macrumors.com/2026/12/15/ios-zero-day-exploit-shared/", site: "MacRumors" },
              { title: "Introducing openpilot 1.0", href: "https://blog.comma.ai/openpilot1.0/", site: "comma.ai" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics">
          <Rows
            rows={[
              { lead: "01", title: "G20 迈阿密峰会闭幕，发布《Doral 宣言》；德新社称巴西未背书，文本首次未提气候变化", detail: "当地时间 12 月 15 日峰会闭幕，白宫发布《Doral 宣言》，英国接任 2027 年 G20 轮值主席国。德新社援引消息称，因巴西拒绝背书，该文件未能作为正式 G20 宣言发布，其余与会成员均表示支持；宣言首次没有提及气候变化，也首次没有明确提及俄乌战争。宣言脚注称，出于对美方主席国的尊重，文中用「超级智能（SI）」指代人工智能。为什么重要：反映 G20 在气候、乌克兰等议题上的分歧，昨天报道中「可能首次无联合宣言」的担忧部分成为现实。", meta: "白宫 · 德新社 · 澎湃新闻 · 2026-12-15/16" },
              { lead: "02", title: "俄乌启动战争以来最大规模战俘交换，首日双方各交换 500 人", detail: "12 月 15 日，俄乌在乌克兰与白俄罗斯边境开始多阶段战俘交换，首日双方各交换 500 名战俘；泽连斯基称部分人自 2022 年起被关押。CNN 援引美国官员称，次日双方预计再各交换 501 人，节前再各交换 700 人。特朗普此前称交换共涉及 3,404 人、每方 1,702 人。为什么重要：这是上月美俄乌阿布扎比谈判以来少有的实质成果。", meta: "CNN · 半岛电视台 · 2026-12-15" },
              { lead: "03", title: "「特朗普路线」协议宣言在 G20 期间签署，土耳其、哈萨克斯坦、乌兹别克斯坦加入", detail: "12 月 15 日，特朗普与阿塞拜疆、亚美尼亚、土耳其、哈萨克斯坦、乌兹别克斯坦领导人签署「特朗普国际和平与繁荣路线」（TRIPP）协议宣言，把原本由美国、亚美尼亚、阿塞拜疆商定的交通走廊扩展为涵盖铁路、公路、能源和数字网络的欧亚互联项目。特朗普称哈萨克斯坦和乌兹别克斯坦承诺投入超过 3.5 亿美元。为什么重要：美国借此扩大在南高加索和中亚的影响力。", meta: "自由欧洲电台 · 2026-12-15" },
              { lead: "04", title: "哥伦比亚宣布与古巴、尼加拉瓜断交，限其外交人员 24 小时内离境", detail: "哥伦比亚总统德拉埃斯普列亚在电视讲话中宣布正式断绝与古巴和尼加拉瓜的外交关系，并给两国驻哥外交人员 24 小时离境。他在就职前曾承诺关闭哥伦比亚驻哈瓦那和马那瓜的使馆。为什么重要：拉美地区政治阵营进一步分化。", meta: "半岛电视台 · 2026-12-15" },
              { lead: "05", title: "沙特称拦截胡塞武装射向利雅得的一枚导弹和三架无人机", detail: "沙特方面 12 月 15 日表示，拦截并摧毁了也门胡塞武装射向利雅得的一枚导弹和三架无人机；胡塞方面称当天对沙特发动了六次袭击。为什么重要：沙特与胡塞之间的冲突升级，影响地区安全和能源运输。", meta: "美联社· The New Arab· 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Doral Declaration", href: "https://www.whitehouse.gov/presidential-actions/2026/12/doral-declaration/", site: "白宫" },
              { title: "Climate change omitted from G20 summit text for first time", href: "https://dpa-international.com/politics/urn:newsml:dpa.com:20090101:261215-930-154398/", site: "dpa international" },
              { title: "Russia and Ukraine begin the biggest prisoner swap of the war", href: "https://www.cnn.com/2026/12/15/europe/russia-ukraine-prisoner-swap-intl", site: "CNN" },
              { title: "Russia and Ukraine conduct largest prisoner swap of war", href: "https://www.aljazeera.com/news/2026/12/15/russia-and-ukraine-conduct-largest-prisoner-swap-of-war", site: "Al Jazeera" },
              { title: "Trump Expands US-Backed Trade Corridor Across Caucasus And Central Asia", href: "https://www.rferl.org/a/trump-tripp-caucasus-central-asia-corridor-trade/33920475.html", site: "RFE/RL" },
              { title: "Colombia cuts ties with Cuba and Nicaragua, orders diplomats to leave", href: "https://www.aljazeera.com/news/2026/12/15/colombia-cuts-ties-with-cuba-and-nicaragua-orders-diplomats-to-leave", site: "Al Jazeera" },
              { title: "Saudi Arabia intercepts Houthi missile and drones headed for Riyadh", href: "https://apnews.com/article/saudi-arabia-yemen-houthis-strait-hormuz-december-15-2026-eb82c77adf0e1bda46ce251a1779ed60", site: "AP" },
              { title: "Yemen's Houthis say launched six attacks on Saudi Arabia", href: "https://www.newarab.com/news/yemens-houthis-say-launched-six-attacks-saudi-arabia", site: "The New Arab" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture">
          <Rows
            rows={[
              { lead: "01", title: "王菲时隔 23 年推出全新 EP《是名王菲》，无预告上线", detail: "12 月 15 日上午，王菲全新录音室 EP《是名王菲》上线各大音乐平台，距上一张录音室专辑《将爱》已过去 23 年。EP 由张亚东担任唱片总监，收录六首歌曲和两段器乐间奏；配套《是名》光影音乐艺术展将于 2027 年 1 月 1 日至 14 日在北京 UCCA 尤伦斯当代艺术中心举办。为什么重要：华语乐坛标志性歌手时隔二十余年回归录音室创作。", meta: "澎湃新闻 · 联合早报 · 2026-12-15" },
              { lead: "02", title: "旅韩大熊猫「睿宝」「辉宝」平安回国抵达成都", detail: "北京时间 12 月 15 日 19 时 42 分，旅居韩国三星爱宝乐园的大熊猫「睿宝」「辉宝」在中韩双方专家护送下抵达成都天府国际机场，随后转运至中国大熊猫保护研究中心绵阳基地，接受至少 30 天隔离检疫。两者 2023 年 7 月出生，是旅韩大熊猫在韩产下的首对雌性双胞胎。为什么重要：大熊猫国际合作项目的一次交接。", meta: "澎湃新闻（新华社）· 香港电台 · 2026-12-15/16" },
              { lead: "03", title: "内蒙古新发现长城遗迹 20 处", detail: "内蒙古自治区文物考古研究院介绍，2026 年考古人员在鄂尔多斯市、呼和浩特市南部片区调查，共登记新增长城遗迹 20 处，其中长城墙体（壕堑）7 段、烽火台 13 座；包括宋代烽火台 8 座，明长城墙体（壕堑）7 段、烽火台 5 座。为什么重要：为长城保护和研究补充了新的实物资料。", meta: "澎湃新闻（央视新闻）· 2026-12-15/16" },
              { lead: "04", title: "国际奥委会：高尔夫、马术、现代五项等面临 2032 年奥运会出局风险", detail: "国际奥委会执委会 12 月 15 日宣布，三人篮球、射箭、竞技体操等 38 个分项将被建议列入 2032 年布里斯班奥运会；高尔夫、曲棍球、现代五项等 9 个现有分项与 9 个候选分项一起进入评估，争夺剩余 9 个席位。最终名单将在明年 4 月的国际奥委会全会上确定。为什么重要：奥运设项改为按分项单独评估，传统项目不再有「铁饭碗」。", meta: "澎湃新闻（新华社）· 布里斯班时报 · 2026-12-16" },
              { lead: "05", title: "李仲谋将出任香港故宫文化博物馆新一任馆长", detail: "西九文化区管理局 12 月 15 日宣布，委任李仲谋为香港故宫文化博物馆新一任馆长，2027 年 1 月 5 日履新；他自 2026 年 3 月起任该馆副馆长，曾在上海博物馆等机构工作。为什么重要：香港重要文化机构的领导层更替。", meta: "澎湃新闻 · 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "王菲时隔23年新EP空降，配套沉浸式光影音乐展同步官宣", href: "https://www.thepaper.cn/newsDetail_forward_34701306", site: "澎湃新闻" },
              { title: "王菲睽违23年无预警发新EP 预告元旦北京办光影展", href: "https://www.zaobao.com.sg/entertainment/story20261215-10155984", site: "联合早报" },
              { title: "旅韩大熊猫“睿宝”“辉宝”平安回国", href: "https://www.thepaper.cn/newsDetail_forward_34707221", site: "澎湃新闻（新华社）" },
              { title: "大熊貓睿寶與輝寶抵成都", href: "https://news.rthk.hk/rthk/ch/component/k2/1881683-20261216.htm", site: "香港电台" },
              { title: "内蒙古新发现长城遗迹20处", href: "https://www.thepaper.cn/newsDetail_forward_34707525", site: "澎湃新闻（央视新闻）" },
              { title: "高尔夫、马术、现代五项等面临2032年奥运会出局风险", href: "https://www.thepaper.cn/newsDetail_forward_34707372", site: "澎湃新闻（新华社）" },
              { title: "IOC confirms 38 sports recommended for inclusion in Brisbane 2032", href: "https://www.brisbanetimes.com.au/national/queensland/ioc-confirms-38-sports-recommended-for-inclusion-in-brisbane-2032-20261216-p61mlr.html", site: "Brisbane Times" },
              { title: "经全球公开招聘，李仲谋将出任香港故宫文化博物馆新一任馆长", href: "https://www.thepaper.cn/newsDetail_forward_34706234", site: "澎湃新闻" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games">
          <Rows
            rows={[
              { lead: "01", title: "任天堂宣布 2027 年 1 月 7 日播出《Metroid Ravenous》专场 Direct", detail: "任天堂 12 月 15 日宣布，太平洋时间 1 月 7 日早上 6 点播出约 15 分钟的《Metroid Ravenous》Direct，全部为游戏新情报。《Metroid Ravenous》将于 2027 年 1 月 28 日登陆 Nintendo Switch 2，美区售价 59.99 美元。为什么重要：Switch 2 上的重要第一方作品进入发售前宣传期。", meta: "Nintendo 官方 · 2026-12-15" },
              { lead: "02", title: "CD Projekt Red 确认：《巫师 4》中杰洛特回归但不可操作", detail: "CDPR 开发者在采访中表示，杰洛特会在《巫师 4》中回归并继续担任希里的导师，但「肯定不是可操作角色」；本作是以希里为主角的新三部曲开端。为什么重要：系列主角交接的细节进一步明确。", meta: "Eurogamer · 2026-12-15" },
              { lead: "03", title: "Epic Games COO 称 AI 可以做出 GTA 6 规模的游戏，引发开发者和玩家批评", detail: "Epic COO 丹尼尔·沃格尔在 X 上称，《GTA 6》的各项功能「都不超出 AI 的能力范围」，人类主要负责验证「好不好玩」，并认为借助足够多的智能体和硬件，几个月内就能完成。言论引发大量批评；Take-Two CEO 斯特劳斯·泽尔尼克此前称 AI 生成《GTA》是「可笑的想法」。为什么重要：反映游戏业对生成式 AI 能否替代创作的尖锐分歧。", meta: "PC Gamer · 2026-12-15" },
              { lead: "04", title: "后续：《逃离塔科夫》服务器停机约 28 小时后恢复，官方承诺补偿", detail: "昨天报道该游戏停机维护被「无限期」延长。12 月 15 日服务器恢复，官方称玩家资料、游戏进度、仓库物品、货币和成就均未受影响，并将通过游戏内邮件向所有玩家发放补偿，具体内容尚未公布。为什么重要：长时间停机事件告一段落。", meta: "Beebom · 逃离塔科夫中文 Wiki 官方动态 · 2026-12-15" },
              { lead: "05", title: "《吸血鬼幸存者》公布最终更新路线图，首个为 2027 年 2 月的 Terraria 联动扩展", detail: "开发商 poncle 在五周年之际发布「最终路线图」：剩余四次发布，首个是与 Terraria 合作的付费扩展「Final Update」，计划 2027 年 2 月推出，之后还有 Pyroclasm 等内容。为什么重要：现象级独立游戏进入收尾阶段。", meta: "Steam 官方新闻 · 2026-12-15" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Tune in to the Metroid Ravenous Direct on Jan. 7", href: "https://www.nintendo.com/us/whatsnew/tune-in-to-the-metroid-ravenous-direct-on-jan-7-at-6am-pt/", site: "Nintendo" },
              { title: "Geralt may be back in The Witcher 4, but that doesn't mean you're going to be able to play as him", href: "https://www.eurogamer.net/geralt-of-rivia-the-witcher-4-not-playable", site: "Eurogamer" },
              { title: "Epic Games exec says GTA 6-style games are 'not out of the reach of AI'", href: "https://www.pcgamer.com/software/ai/epic-games-exec-says-gta-6-style-games-are-not-out-of-the-reach-of-ai-humans-are-only-needed-for-validation-of-fun-and-thatd-probably-only-take-a-few-months/", site: "PC Gamer" },
              { title: "Escape from Tarkov Servers Back Online After 28-Hour Outage", href: "https://beebom.com/escape-from-tarkov-servers-back-online-after-28-hour-outage/", site: "Beebom" },
              { title: "Vampire Survivors - FINAL UPDATE", href: "https://store.steampowered.com/news/app/1794680/view/694278269818635021", site: "Steam" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：多 LoRA 服务——一个基座模型如何在同一批次里服务多个适配器？" id="learn">
          <Callout lead="一句话">许多微调版本共享同一个基座模型，只是各自多了一对很小的 A、B 矩阵。多 LoRA 服务让 GPU 只放一份基座，把使用不同适配器的请求放进同一个批次：基座部分照常一次矩阵乘，LoRA 分支则用 SGMV 这类「按适配器分段」的内核一次算完。</Callout>

          <Section heading="① 链路位置与核心瓶颈">
            {renderChainNarrow(theme)}
            <Text>此前讲过 Continuous Batching 如何把请求组成批次、量化如何压缩权重。多 LoRA 服务解决的是另一类浪费：如果每个微调版本都部署一份完整模型，显存和算力都会被重复占用。LoRA 让各版本共享基座，但批次里每个 token 要用的 A、B 可能不同，普通矩阵乘无法直接处理这种「逐行换权重」的计算。</Text>
          </Section>

          <Section heading="② 底层机制与数据流转">
            <Rows
              rows={[
                { lead: "1", title: "请求带上适配器编号", detail: "每个请求指定一个 LoRA 适配器（或不用适配器）。调度器组批时，把使用同一适配器的请求排在一起。" },
                { lead: "2", title: "基座照常批量计算", detail: "线性层的基座部分 y = x·W 对整批做一次 GEMM，W 只从显存读一遍。" },
                { lead: "3", title: "生成分段索引", detail: "记录每个适配器分段在批次中的起止位置。Punica 在每次前向前构造一次，整次前向各层共用。" },
                { lead: "4", title: "SGMV-shrink：x·A", detail: "把高维输入压到秩维。输出维度太薄，Punica 沿输入维切开（Split-K），各线程块算部分和，再做跨线程块归约。" },
                { lead: "5", title: "SGMV-expand：v·B 并加回", detail: "从秩维扩回高维，按输出维切块分给不同线程块；结果加到基座输出上。两步各启动一次内核。" },
              ]}
            />
            <Text>Punica 把适配器编号绑定到线程块的一个维度，同一组线程块处理同一分段、读取该适配器的权重。若批次中每个请求都用不同适配器，每段只剩一个 token，计算退化为矩阵-向量乘，完全受显存带宽限制，此时改用不依赖 Tensor Core 的调度。</Text>
          </Section>

          <Section heading="③ 工程示意：批次按适配器分组（可交互）" caption="批次大小、适配器分布均为示意">
            <Segmented<Dist>
              value={dist}
              onChange={setDist}
              options={dists.map((d) => ({ value: d, label: DIST_LABEL[d] }))}
            />
            {renderSegmentsNarrow(theme, dist)}
          </Section>

          <Section heading="④ 三种做法的数据流对比（可交互）">
            <Segmented<Method>
              value={method}
              onChange={setMethod}
              options={methods.map((m) => ({ value: m.key, label: m.name }))}
            />
            {renderMethodsNarrow(theme, dist, method)}
          </Section>

          <Section heading="⑤ 量化直觉（全部为示意数字）" caption={"示意：批次 " + BATCH + " 个 token，隐藏维度 " + H + "，秩 " + R + "，fp16；只统计 LoRA 分支 shrink 与 expand 两步的主要访存，不含基座 GEMM"}>
            <Table
              columns={["适配器分布", "做法", "适配器权重读取", "额外复制读写", "内核启动次数（shrink+expand）"]}
              rows={dists.flatMap((d) =>
                methods.map((m) => {
                  const t = traffic(d, m.key);
                  return [DIST_LABEL[d], m.name, mb(t.lora), t.extra ? mb(t.extra) : "0", String(t.launches)];
                }),
              )}
            />
            <Bars
              bars={dists.map((d) => ({
                label: DIST_LABEL[d] + " · SGMV 读取的适配器权重",
                value: traffic(d, "sgmv").lora / MB,
                display: mb(traffic(d, "sgmv").lora) + "（n = " + nAdapters(d) + "）",
              }))}
            />
            <Text>{"在这组示意参数下，Gather-BMM 无论分布如何都要多复制约 " + mb(traffic(dist, "gather").extra) + " 的权重读写；逐适配器循环的启动次数随适配器数量增加。SGMV 的权重读取量只与本批适配器数量有关：适配器越集中，权重被复用越多。Punica 论文的微基准也显示，同一适配器时 SGMV 延迟几乎不随批次增长，而每个请求不同适配器时延迟随批次逐渐上升。"}</Text>
          </Section>

          <Section heading="⑥ 真实工程代价与适用边界">
            <ProsCons
              prosHeading="收益"
              consHeading="代价与边界"
              pros={[
                "GPU 只保留一份基座模型，多个微调版本共享同一批次，显存和算力利用率更高",
                "SGMV 按适配器读取权重，避免按 token 复制权重带来的额外读写",
                "配合适配器缓存与预取，可在一张卡上服务大量适配器",
              ]}
              cons={[
                "请求分散在很多不同适配器时，每段很短，LoRA 分支受带宽限制，收益下降",
                "GPU 上可同时驻留的适配器数量有限（如 vLLM 的 max_loras）；缺失的适配器需要从 CPU 载入",
                "不同秩的适配器混在一批时，内核需要处理不规则形状；S-LoRA 用统一分页管理不同秩的适配器与 KV Cache",
                "LoRA 分支本身增加计算和访存，批次越大、适配器越多，开销越明显",
              ]}
            />
          </Section>

          <Section heading="⑦ 延伸阅读（一手资料）">
            <LinkCards
              links={[
                { title: "Punica: Multi-Tenant LoRA Serving（SGMV、shrink/expand 调度）", href: "https://arxiv.org/abs/2310.18547", site: "arXiv" },
                { title: "S-LoRA: Serving Thousands of Concurrent LoRA Adapters（统一分页与预取）", href: "https://arxiv.org/abs/2311.03285", site: "arXiv" },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary">
          <Segmented<GlossCat>
            value={gloss}
            onChange={setGloss}
            options={[
              { value: "all", label: "全部" },
              { value: "lora", label: "每日一学" },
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
