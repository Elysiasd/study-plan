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
type SchedView = "static" | "continuous" | "mixed";
type MemView = "contiguous" | "paged";
type GlossCat = "all" | "schedule" | "memory" | "latency" | "news";
type CellKind = "prefill" | "decode" | "idle" | "wait" | "none";

type GlossRow = {
  cat: Exclude<GlossCat, "all">;
  term: string;
  meaning: string;
  why: string;
};

const SCHED_CAPTION: Record<SchedView, string> = {
  static:
    "示意：A、B 已经生成完，仍要空等最慢的 C 结束；D 在 t2 到达，也要等到整批跑完才能入队。",
  continuous:
    "示意：A 在 t3 结束后释放槽位，D 在下一步插入并开始 Prefill，空出的计算位置被立刻用上。",
  mixed:
    "示意：t4 把较长 Prefill 和正在进行的 Decode 放进同一次前向，这一步被拉长，正在生成的请求出现词间延迟（ITL）抖动。",
};

const MEM_CAPTION: Record<MemView, string> = {
  contiguous:
    "示意：A、B 按更长上限连续预留，出现内部碎片；中间与右侧的空闲加起来不够 5 格连续空间，C 无法迁入（外部碎片）。vLLM 论文测得，当时系统只有 20.4% 到 38.2% 的 KV 显存真正存了 token 状态。",
  paged:
    "示意：块大小为 16 个 token。A 与 B 共享 20 个 token 的前缀，逻辑块 0、1 先都指向物理块 7 与 1（引用计数为 2）；B 向末块写入不同 token 时触发写时复制，其逻辑块 1 改指新物理块 9。",
};

const GLOSSARY: GlossRow[] = [
  {
    cat: "schedule",
    term: "Prefill",
    meaning: "先把用户提示送进模型，算出并写入这段 KV Cache。一次通常处理很多个 token，计算更密集。",
    why: "它在很大程度上决定第一个字什么时候出现，也就是 TTFT 的主要部分。",
  },
  {
    cat: "schedule",
    term: "Decode",
    meaning: "之后每次只生成一个新 token，并读取已经缓存的历史 K/V。",
    why: "对话是否流畅，取决于这一步能否稳定、低延迟地重复进行。",
  },
  {
    cat: "schedule",
    term: "Static Batching",
    meaning: "静态组批：凑齐一批请求后，一直跑到最慢的那条结束才换批。",
    why: "短请求被长请求拖住，GPU 出现空等，吞吐被长尾卡住。",
  },
  {
    cat: "schedule",
    term: "Continuous Batching",
    meaning: "迭代级调度：每做完一次前向，就可以让完成的请求离开、让新请求进来。",
    why: "把空等时间填上，是现代在线推理调度的起点。这一机制由 Orca（OSDI 2022）提出。",
  },
  {
    cat: "memory",
    term: "KV Cache",
    meaning: "把每个 token 的 Key 和 Value 存下来，避免每一步都把历史注意力重算一遍。",
    why: "显存占用随长度增长，往往直接决定同时能跑多少条请求。",
  },
  {
    cat: "memory",
    term: "内部显存碎片",
    meaning: "已经预留给某条请求、但这条请求实际用不到的空洞。例如按最大长度分配，却只生成了很短一段。",
    why: "空间被占着却存不了有效 token，并发被白白降低。",
  },
  {
    cat: "memory",
    term: "外部显存碎片",
    meaning: "空闲显存被切成不连续的小段，新的整块连续申请塞不进去。",
    why: "表面上还有空闲，新请求却进不来。",
  },
  {
    cat: "memory",
    term: "PagedAttention",
    meaning: "把 KV Cache 切成固定大小的页，逻辑上连续，物理上可以不连续存放。",
    why: "按需分配、减少碎片，是 vLLM 一类引擎的显存基座。",
  },
  {
    cat: "memory",
    term: "Block Table",
    meaning: "一张映射表，记录逻辑块号对应哪一块物理显存，以及这块已填充了多少。",
    why: "注意力内核靠它，才能从分散的物理块里取出正确的 K/V。",
  },
  {
    cat: "memory",
    term: "Copy-on-Write (CoW)",
    meaning: "写时复制：多条序列先共享同一物理块；谁要修改，就拷贝出一块私有再写。",
    why: "公共前缀不必复制多份，又能避免互相覆盖。",
  },
  {
    cat: "latency",
    term: "TTFT",
    meaning: "Time To First Token，从请求发起到第一个输出 token 出现的时间。",
    why: "用户感到「开始在答了」的快慢，主要受排队和 Prefill 影响。",
  },
  {
    cat: "latency",
    term: "ITL / TPOT",
    meaning: "ITL 是相邻两个输出 token 的间隔；TPOT 常指平均每个输出 token 的时间，二者经常接近。",
    why: "决定生成过程是否卡顿。Prefill 与 Decode 混跑时，ITL 容易出现抖动。",
  },
  {
    cat: "latency",
    term: "Chunked Prefill",
    meaning: "把一次很长的 Prefill 切成小段，再与 Decode 按预算混排。",
    why: "避免整段长 Prefill 一次性堵住所有正在生成的请求。这是本基座之上的下一步优化。",
  },
  {
    cat: "latency",
    term: "PD 分离",
    meaning: "Prefill 和 Decode 放到不同的 GPU 或服务池上做。",
    why: "从结构上隔离两类负载，减少互相抢占。",
  },
  {
    cat: "news",
    term: "IPO",
    meaning: "首次公开募股，公司股票开始在交易所交易。",
    why: "本页指 Anthropic 以代码 ANT 登陆纳斯达克。",
  },
  {
    cat: "news",
    term: "完全摊薄市值",
    meaning: "把所有可能转成股票的证券都算进去后的公司总市值。",
    why: "CNBC 按这一口径估算 Anthropic 收盘市值约 1.8 万亿美元，口径与未摊薄不同。",
  },
  {
    cat: "news",
    term: "做空",
    meaning: "先借入并卖出股票，指望价格下跌后再买回归还，从差价获利。",
    why: "本页指 Hunterbrook 披露已做空 AMD；有关指控未经 CNBC 独立核实。",
  },
  {
    cat: "news",
    term: "实体清单",
    meaning: "美国出口管制中的限制名单，向被列入对象出售受控物项通常需要许可。",
    why: "做空机构提到浪潮信息被列入后仍获得固件更新；这是指控内容，不是已证实的结论。",
  },
  {
    cat: "news",
    term: "国际法院（ICJ）",
    meaning: "联合国主要司法机关，处理国家之间的诉讼。",
    why: "本页指其首次判定一个国家构成种族灭绝；它缺乏自己的强制执行力量。",
  },
  {
    cat: "news",
    term: "主权财富基金 / PIF",
    meaning: "由国家管理的投资基金。PIF 是沙特公共投资基金。",
    why: "本页报道胡塞武装袭击致其利雅得总部大楼受损。",
  },
];

function cellFill(theme: Theme, kind: CellKind): string {
  if (kind === "prefill") return theme.dataviz.categorical[0];
  if (kind === "decode") return theme.dataviz.categorical[1];
  if (kind === "idle") return theme.dataviz.other;
  if (kind === "wait") return theme.fill.secondary;
  return "none";
}

function renderSchedule(theme: Theme, view: SchedView) {
  const labels = ["请求 A", "请求 B", "请求 C", "请求 D"];
  const grid: CellKind[][] =
    view === "static"
      ? [
          ["prefill", "decode", "decode", "idle", "idle", "idle"],
          ["prefill", "decode", "decode", "decode", "idle", "idle"],
          ["prefill", "decode", "decode", "decode", "decode", "decode"],
          ["none", "wait", "wait", "wait", "wait", "wait"],
        ]
      : view === "continuous"
        ? [
            ["prefill", "decode", "decode", "none", "none", "none"],
            ["prefill", "decode", "decode", "decode", "none", "none"],
            ["prefill", "decode", "decode", "decode", "decode", "decode"],
            ["none", "none", "none", "prefill", "decode", "decode"],
          ]
        : [
            ["prefill", "decode", "decode", "decode", "decode", "decode"],
            ["prefill", "decode", "decode", "decode", "decode", "decode"],
            ["none", "none", "none", "prefill", "decode", "decode"],
            ["prefill", "decode", "decode", "decode", "decode", "decode"],
          ];

  const vbW = 700;
  const vbH = 460;
  const left = 122;
  const top = 86;
  const right = 22;
  const bottom = 96;
  const rows = 4;
  const plotW = vbW - left - right;
  const plotH = vbH - top - bottom;
  const rowH = plotH / rows;
  const weights = view === "mixed" ? [1, 1, 1, 2.3, 1, 1] : [1, 1, 1, 1, 1, 1];
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / sum) * plotW);
  const xs: number[] = [];
  let acc = left;
  for (const w of widths) {
    xs.push(acc);
    acc += w;
  }
  const gap = 6;
  const barH = rowH - 16;
  const legend: { kind: CellKind; label: string; dashed?: boolean }[] = [
    { kind: "prefill", label: "Prefill" },
    { kind: "decode", label: "Decode" },
    { kind: "idle", label: "空等浪费" },
    { kind: "wait", label: "尚未入批", dashed: true },
  ];

  return (
    <svg width="100%" viewBox={`0 0 ${vbW} ${vbH}`} role="img" aria-label="GPU 时间线示意">
      <text
        x={left}
        y={26}
        fill={theme.text.primary}
        fontFamily={theme.font.family}
        fontSize={22}
        fontWeight={theme.weight.medium}
      >
        GPU 时间线（示意）
      </text>
      <text
        x={vbW - right}
        y={26}
        textAnchor="end"
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={16}
      >
        不是实测轨迹
      </text>
      {legend.map((item, i) => {
        const x = left + i * 140;
        return (
          <g key={item.label}>
            <rect
              x={x}
              y={42}
              width={18}
              height={14}
              rx={3}
              fill={cellFill(theme, item.kind)}
              stroke={item.dashed ? theme.border.strong : "none"}
              strokeDasharray={item.dashed ? "4 3" : undefined}
            />
            <text
              x={x + 24}
              y={54}
              fill={theme.text.secondary}
              fontFamily={theme.font.family}
              fontSize={16}
            >
              {item.label}
            </text>
          </g>
        );
      })}
      {labels.map((label, r) => {
        const y = top + r * rowH;
        return (
          <g key={label}>
            <text
              x={left - 14}
              y={y + barH / 2 + 6}
              textAnchor="end"
              fill={theme.text.secondary}
              fontFamily={theme.font.family}
              fontSize={18}
            >
              {label}
            </text>
            {grid[r].map((kind, c) => {
              if (kind === "none") return null;
              return (
                <rect
                  key={`${label}-${c}`}
                  x={xs[c] + gap / 2}
                  y={y}
                  width={Math.max(widths[c] - gap, 1)}
                  height={barH}
                  rx={6}
                  fill={cellFill(theme, kind)}
                  stroke={kind === "wait" ? theme.border.default : "none"}
                  strokeDasharray={kind === "wait" ? "4 3" : undefined}
                />
              );
            })}
          </g>
        );
      })}
      {xs.map((x, c) => (
        <text
          key={`t${c}`}
          x={x + widths[c] / 2}
          y={top + plotH + 26}
          textAnchor="middle"
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={16}
        >
          {`t${c + 1}`}
        </text>
      ))}
      {view === "mixed" ? (
        <text
          x={xs[3] + widths[3] / 2}
          y={top - 8}
          textAnchor="middle"
          fill={theme.text.secondary}
          fontFamily={theme.font.family}
          fontSize={16}
        >
          该步被拉长
        </text>
      ) : null}
      {view === "static" ? (
        <text
          x={xs[1] + widths[1] / 2}
          y={top + 3 * rowH + barH + 2}
          textAnchor="middle"
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={14}
        >
          D 到达后仍无法入批
        </text>
      ) : null}
      {view === "continuous" ? (
        <text
          x={xs[3] + widths[3] / 2}
          y={top + 3 * rowH + barH + 2}
          textAnchor="middle"
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={14}
        >
          A 结束后插入 D
        </text>
      ) : null}
      <text
        x={left}
        y={vbH - 16}
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={15}
      >
        每个格子表示一次迭代。时间轴为示意，不代表真实耗时比例。
      </text>
    </svg>
  );
}

function renderMemory(theme: Theme, view: MemView) {
  if (view === "contiguous") {
    const origin = 36;
    const cellW = (700 - origin * 2) / 16;
    const y = 118;
    const h = 58;
    const segs: { n: number; fill: string; label: string; dashed?: boolean }[] = [
      { n: 3, fill: theme.dataviz.categorical[0], label: "A 已用" },
      { n: 5, fill: theme.fill.secondary, label: "A 内部碎片", dashed: true },
      { n: 3, fill: theme.dataviz.categorical[1], label: "B 已用" },
      { n: 1, fill: theme.fill.secondary, label: "B 碎片", dashed: true },
      { n: 2, fill: "none", label: "空洞", dashed: true },
      { n: 2, fill: "none", label: "空闲", dashed: true },
    ];
    let x = origin;
    const placed: { x: number; n: number; fill: string; label: string; dashed?: boolean }[] = [];
    for (const seg of segs) {
      placed.push({ ...seg, x });
      x += seg.n * cellW;
    }
    return (
      <svg width="100%" viewBox="0 0 700 360" role="img" aria-label="连续预分配显存碎片示意">
        <text
          x={origin}
          y={28}
          fill={theme.text.primary}
          fontFamily={theme.font.family}
          fontSize={22}
          fontWeight={theme.weight.medium}
        >
          连续预分配的显存（示意）
        </text>
        <text
          x={700 - origin}
          y={28}
          textAnchor="end"
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={16}
        >
          一格代表一段连续空间
        </text>
        {placed.map((seg) => (
          <g key={`${seg.label}-${seg.x}`}>
            <rect
              x={seg.x + 2}
              y={y}
              width={seg.n * cellW - 4}
              height={h}
              rx={6}
              fill={seg.fill}
              stroke={theme.border.default}
              strokeDasharray={seg.dashed ? "5 4" : undefined}
            />
            <text
              x={seg.x + (seg.n * cellW) / 2}
              y={y - 12}
              textAnchor="middle"
              fill={theme.text.secondary}
              fontFamily={theme.font.family}
              fontSize={15}
            >
              {seg.label}
            </text>
          </g>
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <line
            key={`g${i}`}
            x1={origin + i * cellW}
            y1={y}
            x2={origin + i * cellW}
            y2={y + h}
            stroke={theme.border.subtle}
          />
        ))}
        <text
          x={origin}
          y={y + h + 36}
          fill={theme.text.secondary}
          fontFamily={theme.font.family}
          fontSize={16}
        >
          请求 C 需要 5 格连续空间，最大连续空闲只有 4 格，无法迁入。
        </text>
        {Array.from({ length: 5 }, (_, i) => (
          <rect
            key={`c${i}`}
            x={origin + i * cellW + 2}
            y={y + h + 52}
            width={cellW - 4}
            height={40}
            rx={5}
            fill="none"
            stroke={theme.border.strong}
            strokeDasharray="5 4"
          />
        ))}
        <text
          x={origin + 5 * cellW + 10}
          y={y + h + 78}
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={16}
        >
          C 的申请（示意）
        </text>
        <text
          x={origin}
          y={340}
          fill={theme.text.tertiary}
          fontFamily={theme.font.family}
          fontSize={15}
        >
          格数和长短均为示意，用来对照内部碎片与外部碎片，不是某张卡的实测占用。
        </text>
      </svg>
    );
  }

  const phys = [
    { id: "7", label: "A+B 共享", ref: "ref=2", fill: theme.dataviz.categorical[0] },
    { id: "1", label: "A 仍用", ref: "ref=1", fill: theme.dataviz.categorical[1] },
    { id: "9", label: "B 新块", ref: "ref=1", fill: theme.dataviz.categorical[2] },
    { id: "0", label: "空闲", ref: "", fill: theme.fill.secondary },
    { id: "2", label: "空闲", ref: "", fill: theme.fill.secondary },
    { id: "3", label: "空闲", ref: "", fill: theme.fill.secondary },
  ];
  const blockW = 92;
  const blockH = 70;
  const gap = 12;
  const physY = 300;
  const physX0 = 36;
  const box = (x: number, y: number, title: string, sub: string, fill: string) => (
    <g>
      <rect
        x={x}
        y={y}
        width={80}
        height={54}
        rx={8}
        fill={fill}
        stroke={theme.border.default}
      />
      <text
        x={x + 40}
        y={y + 24}
        textAnchor="middle"
        fill={theme.text.primary}
        fontFamily={theme.font.family}
        fontSize={16}
        fontWeight={theme.weight.medium}
      >
        {title}
      </text>
      <text
        x={x + 40}
        y={y + 42}
        textAnchor="middle"
        fill={theme.text.secondary}
        fontFamily={theme.font.family}
        fontSize={13}
      >
        {sub}
      </text>
    </g>
  );
  const p7 = physX0;
  const p1 = physX0 + (blockW + gap);
  const p9 = physX0 + 2 * (blockW + gap);
  const a0 = { x: p7, y: 86 };
  const a1 = { x: p1, y: 86 };
  const b0 = { x: p7, y: 160 };
  const b1 = { x: p9, y: 160 };
  const line = (from: { x: number; y: number }, toX: number) => (
    <path
      d={`M${from.x + 40} ${from.y + 54} L${from.x + 40} ${physY - 8} L${toX + blockW / 2} ${physY - 8} L${toX + blockW / 2} ${physY}`}
      fill="none"
      stroke={theme.border.strong}
      strokeWidth={1.5}
    />
  );

  return (
    <svg width="100%" viewBox="0 0 700 500" role="img" aria-label="PagedAttention 分页显存与写时复制示意">
      <text
        x={36}
        y={28}
        fill={theme.text.primary}
        fontFamily={theme.font.family}
        fontSize={22}
        fontWeight={theme.weight.medium}
      >
        分页 KV Cache（示意）
      </text>
      <text
        x={664}
        y={28}
        textAnchor="end"
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={16}
      >
        逻辑块 → Block Table → 物理块
      </text>
      <text
        x={36}
        y={72}
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={16}
      >
        序列 A / B 的逻辑块
      </text>
      {box(a0.x, a0.y, "A · L0", "共享前缀", theme.dataviz.categorical[0])}
      {box(a1.x, a1.y, "A · L1", "末块", theme.dataviz.categorical[1])}
      {box(b0.x, b0.y, "B · L0", "共享前缀", theme.dataviz.categorical[0])}
      {box(b1.x, b1.y, "B · L1", "CoW 后", theme.dataviz.categorical[2])}
      {line(a0, p7)}
      {line(b0, p7)}
      {line(a1, p1)}
      {line(b1, p9)}
      <rect
        x={368}
        y={86}
        width={296}
        height={128}
        rx={10}
        fill={theme.bg.subtle}
        stroke={theme.border.default}
      />
      <text
        x={384}
        y={112}
        fill={theme.text.primary}
        fontFamily={theme.font.family}
        fontSize={16}
        fontWeight={theme.weight.medium}
      >
        Block Table（示意）
      </text>
      <text x={384} y={140} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        A：0→7，1→1
      </text>
      <text x={384} y={166} fill={theme.text.secondary} fontFamily={theme.font.family} fontSize={16}>
        B：0→7，1→9（写时复制后）
      </text>
      <text x={384} y={192} fill={theme.text.tertiary} fontFamily={theme.font.family} fontSize={14}>
        第 i 个 token 在逻辑块 floor(i / 16)
      </text>
      <text
        x={36}
        y={284}
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={16}
      >
        物理块池（不必连续）
      </text>
      {phys.map((b, i) => {
        const x = physX0 + i * (blockW + gap);
        return (
          <g key={b.id}>
            <rect
              x={x}
              y={physY}
              width={blockW}
              height={blockH}
              rx={8}
              fill={b.fill}
              stroke={theme.border.default}
            />
            <text
              x={x + blockW / 2}
              y={physY + 24}
              textAnchor="middle"
              fill={theme.text.primary}
              fontFamily={theme.font.family}
              fontSize={18}
              fontWeight={theme.weight.medium}
            >
              {`P${b.id}`}
            </text>
            <text
              x={x + blockW / 2}
              y={physY + 42}
              textAnchor="middle"
              fill={theme.text.secondary}
              fontFamily={theme.font.family}
              fontSize={13}
            >
              {b.label}
            </text>
            {b.ref ? (
              <text
                x={x + blockW / 2}
                y={physY + 58}
                textAnchor="middle"
                fill={theme.text.tertiary}
                fontFamily={theme.font.family}
                fontSize={13}
              >
                {b.ref}
              </text>
            ) : null}
          </g>
        );
      })}
      <text
        x={p9 + blockW / 2}
        y={physY + blockH + 24}
        textAnchor="middle"
        fill={theme.text.secondary}
        fontFamily={theme.font.family}
        fontSize={15}
      >
        B 写入时复制到 P9
      </text>
      <text
        x={36}
        y={484}
        fill={theme.text.tertiary}
        fontFamily={theme.font.family}
        fontSize={15}
      >
        块号、块大小和引用计数均为示意，用来看映射与写时复制，不是某次真实分配。
      </text>
    </svg>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [schedView, setSchedView] = useState<SchedView>("static");
  const [memView, setMemView] = useState<MemView>("contiguous");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((row) => glossCat === "all" || row.cat === glossCat);

  return (
    <Page
      title="每日资讯 · 2026-11-20"
      lang="zh-Hans"
      width="column"
      summary="整理新加坡时间 11 月 19 日下午至 11 月 20 日上午约 24 小时内五个领域的要闻，并用示意图讲解 LLM 推理服务中的 Continuous Batching 与 PagedAttention，附专业名词表。"
    >
      <Callout lead="今日主线" tone="info">
        Anthropic 股票首日收涨 17%，完全摊薄市值约 1.8 万亿美元；国际法院首次判定一国构成种族灭绝；胡塞武装袭击利雅得公共投资基金大楼。本页只收录已经交叉核实的要闻，时间以新加坡时区（UTC+8）为准。
      </Callout>

      <Metrics
        metrics={[
          {
            value: "17%",
            label: "Anthropic 首日收盘涨幅",
            detail: "收于 97.17 美元，完全摊薄市值约 1.8 万亿美元",
          },
          {
            value: "9 / 15",
            label: "国际法院认定缅甸构成种族灭绝的票数",
            detail: "这是该法院首次判定一个国家实施了种族灭绝",
          },
          {
            value: "23.6 亿美元",
            label: "《GTA 6》估计首日销售额",
            detail: "Sensor Tower 估算，并非 Take-Two 官方数据",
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
            { label: "今日总览", id: "overview" },
            { label: "人工智能", id: "ai" },
            { label: "科技", id: "tech" },
            { label: "政治", id: "politics" },
            { label: "人文", id: "culture" },
            { label: "游戏", id: "games" },
            { label: "AI 每日一学：Continuous Batching 与 PagedAttention", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，详细来源在各领域链接中">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              [
                "人工智能",
                "Anthropic 上市首日收涨 17%；Gemini 获得 Mac 电脑操作能力；大型学区考虑替换谷歌搜索",
                "首家独立前沿 AI 公司进入公开市场，智能体也开始直接操作真实电脑",
              ],
              [
                "科技",
                "台积电收紧对华 16 纳米及以下代工；AMD 收跌 7.72%；Andarium 上架 App Store",
                "出口管制收紧，开始改变先进芯片的获取路径",
              ],
              [
                "政治",
                "国际法院首次判定一国构成种族灭绝；胡塞武装袭击利雅得 PIF 大楼；中美俄公布《和平宣言》",
                "司法裁决、中东冲突与大国外交在同一新闻周期内同时发生",
              ],
              [
                "人文",
                "首届弗里兹阿布扎比开幕；多哈电影节如期举办；墨尔本 ACMI「Lifelike」开展",
                "海湾艺术市场与电影、博物馆展览同期举行",
              ],
              [
                "游戏",
                "Sensor Tower 估计《GTA 6》首日销售额约 23.6 亿美元；网易游戏收入同比下降 1.7%",
                "全球爆款高开与部分中国厂商的过渡期同时出现",
              ],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="上市首日、电脑代理与课堂搜索">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Anthropic 股票首日收涨 17%，完全摊薄市值约 1.8 万亿美元",
                detail:
                  "Anthropic 11 月 19 日以代码 ANT 在纳斯达克上市，开盘 111.50 美元，收于 97.17 美元，较发行价 83 美元上涨 17%；CNBC 称按完全摊薄口径收盘市值约 1.8 万亿美元，暂列美国上市公司第七，成交逾 8.46 亿股。BBC 称筹资规模打破 SpaceX 今年 6 月纪录，但当日纳指跌近 2.3%，Alphabet 与亚马逊分别跌 3% 和 3.9%。",
                meta: "CNBC · BBC · 11 月 19 日美股收盘",
              },
              {
                lead: "02",
                title: "谷歌为 Mac 版 Gemini 加入「计算机使用」，可在后台操作应用",
                detail:
                  "谷歌 11 月 19 日宣布，Mac 版 Gemini 可按用户描述在本地文件、桌面应用和网页之间完成多步点击、输入与填表，并在隔离窗口运行，主屏幕仍可继续使用；用户可限定应用、预览、暂停并确认关键操作。该功能先以英语在美国向 Google AI Plus、Pro 与 Ultra 用户推出，需 Apple 芯片及 macOS Sequoia 15.0 或更高版本。",
                meta: "谷歌官方博客 · TechCrunch · 11 月 19 日",
              },
              {
                lead: "03",
                title: "纽约、洛杉矶与芝加哥学区考虑替换谷歌搜索，因无法单独关闭 AI 功能",
                detail:
                  "The Verge 援引《纽约时报》报道，谷歌告知学校：若关闭其 AI 功能，明年起也将无法使用搜索，纽约、洛杉矶和芝加哥等学区因此考虑改用其他工具。谷歌随后向 The Verge 表示，正在试点 Guided Learning，并称明年将把 Gemini 应用、Gemini Notebook 与搜索默认关闭，由学校决定启用哪些服务。",
                meta: "The Verge 援引《纽约时报》 · 11 月 18 日晚至 19 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Anthropic IPO live updates: ANT stock price and Nasdaq debut",
                site: "CNBC",
                date: "2026-11-19",
                href: "https://www.cnbc.com/2026/11/19/anthropic-ipo-ant-live-updates.html",
              },
              {
                title: "Anthropic shares close up 17% after record-breaking stock market debut",
                site: "BBC",
                date: "2026-11-19",
                href: "https://www.bbc.com/news/live/c933xxm82mr8t",
              },
              {
                title: "Automate Mac tasks with Gemini computer use",
                site: "Google",
                date: "2026-11-19",
                href: "https://blog.google/innovation-and-ai/products/gemini-app/computer-use-mac/",
              },
              {
                title: "Google gives Gemini the ability to use your Mac for you",
                site: "TechCrunch",
                date: "2026-11-19",
                href: "https://techcrunch.com/2026/11/19/google-gives-gemini-the-ability-to-use-your-mac-for-you/",
              },
              {
                title: "The nation’s largest school districts consider ditching Google Search",
                site: "The Verge",
                date: "2026-11-18",
                href: "https://www.theverge.com/ai-artificial-intelligence/1037151/school-districts-ditching-google",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="出口管制落地、芯片股波动与消费电子">
          <Rows
            rows={[
              {
                lead: "01",
                title: "美国新规生效后，台积电收紧对中国芯片设计公司的先进制程代工",
                detail:
                  "路透社 11 月 19 日援引两名知情人士报道，美国商务部新规当日生效后，台积电要求受影响订单若使用 16 纳米及以下制程须取得美国出口许可，否则暂停；相关中国客户通常只能改用不含高带宽内存、也不需要先进封装的 28 纳米和 40 纳米等更老工艺。路透社称，金融时报同日率先报道台积电与三星电子已暂停部分对华芯片出货。",
                meta: "路透社援引知情人士 · 金融时报 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "做空机构指控 AMD 对华合规问题，股票当日收跌 7.72%",
                detail:
                  "CNBC 报道，Hunterbrook Media 11 月 19 日披露已做空 AMD，并称浪潮信息（IEIT Systems）被列入实体清单后仍获得更新的 AMD 固件；CNBC 写明未独立核实这些指控。AMD 回应称说法「歪曲了公司的业务做法和关系」，并表示遵守美国出口管制；当日收于 489.19 美元，下跌 7.72%。",
                meta: "CNBC · 11 月 19 日",
              },
              {
                lead: "03",
                title: "App Store 上架第三方安卓虚拟机 Andarium，可在 iPhone 和 iPad 本地运行",
                detail:
                  "IT之家 11 月 19 日报道，Andarium 已上架 App Store，内置基于 LineageOS 的 Android 17，可在设备本地运行并从「文件」安装 APK；需 A14 或更新芯片，首次设置建议预留至少 10GB，切到后台会暂停。这并不等于苹果官方支持安卓应用。",
                meta: "IT之家 · 11 月 19 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "TSMC tightens China AI chip curbs as new US rules close manufacturing loophole, sources say",
                site: "Reuters / Investing.com",
                date: "2026-11-19",
                href: "https://www.investing.com/news/stock-market-news/tsmc-tightens-china-ai-chip-curbs-as-new-us-rules-close-manufacturing-loophole-sources-say-5038806",
              },
              {
                title: "AMD dives on short seller report of alleged China exposure",
                site: "CNBC",
                date: "2026-11-19",
                href: "https://www.cnbc.com/2026/11/19/amd-falls-on-short-seller-report-of-alleged-china-exposure.html",
              },
              {
                title: "苹果手机能用安卓 App 了：App Store 上架安卓虚拟机 Andarium",
                site: "IT之家",
                date: "2026-11-19",
                href: "https://www.ithome.com/1/029/644.htm",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="国际司法、中东冲突与大国宣言">
          <Rows
            rows={[
              {
                lead: "01",
                title: "国际法院首次判定一个国家构成种族灭绝：认定缅甸对罗兴亚人实施了灭绝罪",
                detail:
                  "联合国新闻和 BBC 报道，国际法院 11 月 19 日认定缅甸在 2017 年清剿行动中对若开邦罗兴亚人怀有「毁灭该群体实质部分」的意图，未能防止、也未能调查和惩处相关罪行；法院认定约 1 万人遭到暴力杀害，逾 70 万人逃往孟加拉国，但未认定缅甸「直接和公开地」煽动灭绝。半岛电视台称 15 名法官中 9 人认定构成灭绝罪，判决为终局、不可上诉；这是该法院首次判定一个国家实施种族灭绝，但 BBC 指出法院缺乏强制执行能力，缅甸一直否认指控。",
                meta: "联合国新闻 · BBC · 半岛电视台 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "胡塞武装袭击致利雅得公共投资基金大楼受损，沙特称无人伤亡",
                detail:
                  "半岛电视台援引路透社和沙特官方消息报道，胡塞武装 11 月 19 日袭击利雅得方向，沙特民防称金融区一座大楼及附近建筑出现「物质损失」但无人受伤；受损建筑为沙特主权财富基金公共投资基金（PIF）总部。沙特外交部谴责袭击民用设施，联军还称在南部拦截并摧毁了 4 枚弹道导弹。",
                meta: "半岛电视台 / 路透社 · 11 月 19 日",
              },
              {
                lead: "03",
                title: "中美俄公布元首《和平宣言》，学者指机制与落实仍待观察",
                detail:
                  "中国常驻联合国代表团随后公布《中俄美元首和平宣言》，内容包括推动联合国改革、增加精炼石油产品生产和供应、强调国家同意原则与国家官员豁免并认为国际刑事法院及类似机构不得滥用管辖权，以及重申「核战争打不赢也打不得」并将就降低核风险、防止核扩散进行对话。《联合早报》报道美、俄文本大致相同、只是国名排序不同，会晤在深圳麒麟山庄举行、约 90 分钟；王毅 11 月 19 日称将通过工作层落实共识。早报并引述路透社称，普京会后表示峰会未设定宏大目标，相关决定没有强制执行安排，三方也未商定定期举行同类会晤。",
                meta: "中国常驻联合国代表团 · 外交部 · 联合早报 · 11 月 19 日至 20 日",
              },
              {
                lead: "04",
                title: "以军宣布结束加沙中部越线行动，萨拉赫丁路重新开放",
                detail:
                  "新华社 11 月 20 日报道，以色列 COGAT 宣布针对所谓「黄线」一带的行动已经结束，萨拉赫丁路重新开放，并警告不要越线。巴勒斯坦安全消息人士和目击者称，以军星期四上午已从努塞拉特难民营以北撤出，行动约 14 小时；加沙政府传媒办公室称超过 1500 个家庭、逾 6000 人受到影响并被迫流离。",
                meta: "新华社 · 11 月 19 日至 20 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "World’s top court finds Myanmar guilty of genocide against Rohingya",
                site: "UN News",
                date: "2026-11-19",
                href: "https://news.un.org/en/story/2026/11/1168836",
              },
              {
                title: "Myanmar committed genocide against its Rohingya minority, UN's top court rules",
                site: "BBC",
                date: "2026-11-19",
                href: "https://www.bbc.com/news/live/cr93z32d2344t",
              },
              {
                title: "What the ICJ genocide ruling means for the Rohingya people",
                site: "Al Jazeera",
                date: "2026-11-19",
                href: "https://www.aljazeera.com/news/2026/11/19/what-the-icj-ruling-means-for-the-rohingya",
              },
              {
                title: "Saudi Arabia says Houthi attack damaged Riyadh tower",
                site: "Al Jazeera",
                date: "2026-11-19",
                href: "https://www.aljazeera.com/news/2026/11/19/saudi-led-coalition-intercepts-houthi-missiles-targeting-riyadh-and-south",
              },
              {
                title: "中俄美元首和平宣言",
                site: "中国常驻联合国代表团",
                date: "2026-11-19",
                href: "https://un.china-mission.gov.cn/chn/zgyw/202611/t20261119_12063191.htm",
              },
              {
                title: "王毅介绍中俄美元首会晤情况",
                site: "中国外交部",
                date: "2026-11-20",
                href: "https://www.mfa.gov.cn/web/wjdt_674879/wjbxw_674885/202611/t20261120_12063432.shtml",
              },
              {
                title: "中美俄发元首《和平宣言》 学者：机制有待观察",
                site: "联合早报",
                date: "2026-11-20",
                href: "https://www.zaobao.com.sg/news/china/story20261120-10027823",
              },
              {
                title: "Israel ends military operation in central Gaza, leaving destruction, damage",
                site: "新华社",
                date: "2026-11-20",
                href: "https://english.news.cn/20261120/e4f8c79f71954624b6aa04ef970d5555/c.html",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="艺术博览会、电影节与博物馆展览">
          <Rows
            rows={[
              {
                lead: "01",
                title: "首届弗里兹阿布扎比艺术博览会开幕，89 家画廊参展",
                detail:
                  "阿布扎比王储谢赫哈利德·本·穆罕默德·本·扎耶德·阿勒纳哈扬 11 月 19 日为首届弗里兹阿布扎比当代艺术博览会揭幕，展会在萨迪亚特文化区 Manarat Al Saadiyat 举行，至 11 月 22 日结束，这是弗里兹首次进入中东和海湾地区。《海湾新闻》报道，本届共有 89 家画廊分四个板块参展。",
                meta: "阿布扎比媒体办公室 · 海湾新闻 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "多哈电影节开幕，以也门影片《The Station》回应地区动荡",
                detail:
                  "Variety 报道，升级后的多哈电影节第二届于 11 月 19 日开幕，放映萨拉·伊沙克的《The Station》。总监法特玛·哈桑·阿尔雷迈希说，尽管地区局势紧张，组织方仍选择如期举办；今年多哈电影学院支持了逾 100 个项目，本届展映中有 55 部影片曾获该学院支持，电影节持续至 11 月 27 日。",
                meta: "Variety · 11 月 19 日",
              },
              {
                lead: "03",
                title: "墨尔本 ACMI 今天起举办木偶与实体特效展「Lifelike」世界首展",
                detail:
                  "澳大利亚屏幕文化博物馆 ACMI 宣布，「Lifelike」于 11 月 20 日开幕，展出《匹诺曹》《异形》《黑暗水晶》《迷宫》《布偶秀》以及查理·考夫曼《异想人生》等作品的原装木偶和幕后材料，并设木偶操控体验。",
                meta: "ACMI 官方声明 · 11 月 20 日开幕",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Khaled bin Mohamed bin Zayed opens inaugural Frieze Abu Dhabi contemporary art fair",
                site: "Abu Dhabi Media Office",
                date: "2026-11-19",
                href: "https://www.mediaoffice.abudhabi/en/crown-prince-news/khaled-bin-mohamed-bin-zayed-opens-inaugural-frieze-abu-dhabi-contemporary-art-fair/",
              },
              {
                title: "First impressions of Frieze Abu Dhabi: The fair Abu Dhabi was waiting for",
                site: "Gulf News",
                date: "2026-11-19",
                href: "https://gulfnews.com/uae/abu-dhabi/first-impressions-of-frieze-abu-dhabi-the-fair-abu-dhabi-was-waiting-for-1.500754141",
              },
              {
                title: "Doha Film Festival Opens With Message of Resilience Amongst Geopolitical Turmoil",
                site: "Variety",
                date: "2026-11-19",
                href: "https://variety.com/2026/film/markets-festivals/doha-film-festival-resilience-geopolitical-turmoil-1236953326/",
              },
              {
                title: "ACMI comes alive this November with Lifelike",
                site: "ACMI",
                date: "2026-11-20",
                href: "https://www.acmi.net.au/about/media/media-releases/lifelike-world-premiere-announcement/",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="首日销售估计与财报">
          <Rows
            rows={[
              {
                lead: "01",
                title: "Sensor Tower 估计《GTA 6》首日销量约 2458 万套、销售额约 23.6 亿美元",
                detail:
                  "路透社稿件（经 Channel NewsAsia 转载）称，Sensor Tower 估计截至 11 月 19 日晚，《侠盗猎车手 6》总销量约 2458 万套，销售收入约 23.6 亿美元，接近 2013 年《GTA 5》首日约 8 亿美元的三倍。Take-Two 并未公布官方首日数据，上述数字是第三方估算，不是发行商确认的成绩。",
                meta: "路透社 / CNA 引述 Sensor Tower · 估计数据 · 11 月 19 日",
              },
              {
                lead: "02",
                title: "Take-Two 将在周末举办「GTA 6: The Festival」，PC 与线上模式时间表仍未公布",
                detail:
                  "同一篇路透社报道写道，公司周末将举办「GTA 6: The Festival」，阵容包括 Cardi B、Metro Boomin 和 Travis Scott。投资者仍在等待 PC 版和线上模式的明确时间表，部分分析师预计两者可能在 2027 年推出。",
                meta: "路透社 / CNA · 11 月 19 日",
              },
              {
                lead: "03",
                title: "网易第三季度游戏及相关增值服务收入 229 亿元，同比下降 1.7%",
                detail:
                  "网易 11 月 19 日公布未经审计的第三季度业绩：净收入 279 亿元，同比下降 1.8%；游戏及相关增值服务净收入 229 亿元，同比下降 1.7%。公司提到《燕云十六声》已在 8 月全球玩家数超过 1 亿，新作《无限大》（Ananta）计划于 2027 年 1 月 15 日多平台全球上线。",
                meta: "网易公告 · 11 月 19 日",
              },
            ]}
          />
          <LinkCards
            numbered
            links={[
              {
                title: "Take-Two set to shatter sales records as 'GTA VI' launches to massive fanfare",
                site: "CNA / Reuters",
                date: "2026-11-19",
                href: "https://www.channelnewsasia.com/business/take-two-set-shatter-sales-records-gta-vi-launches-massive-fanfare-6566746",
              },
              {
                title: "NetEase Announces Third Quarter 2026 Unaudited Financial Results",
                site: "SEC / NetEase",
                date: "2026-11-19",
                href: "https://www.sec.gov/Archives/edgar/data/1110646/000110465926129894/tm2630023d1_ex99-1.htm",
              },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section
          heading="AI 每日一学：Continuous Batching 与 PagedAttention"
          id="learn"
          caption="迭代级调度与分页 KV Cache，现代 LLM 推理引擎承接线上流量的核心基座"
        >
          <Text>
            线上推理要同时服务很多请求。调度决定每一步谁上卡，显存决定能同时放下多少条 KV Cache。下面两组示意对照分别看时间浪费和显存浪费；图中的格子、块号和长短都是示意，不是实测数据。
          </Text>
          <Diagram
            direction="horizontal"
            nodes={[
              { id: "pool", label: "请求池", detail: "等待 + 运行中", kind: "terminal" },
              { id: "sched", label: "迭代级调度", detail: "本步选请求与 token 数", kind: "decision" },
              { id: "fwd", label: "一次前向", detail: "PagedAttention 按表取 KV", kind: "box" },
              { id: "out", label: "采样写回", detail: "释放或留下，按需分配块", kind: "terminal" },
            ]}
            edges={[
              { from: "pool", to: "sched" },
              { from: "sched", to: "fwd" },
              { from: "fwd", to: "out" },
              { from: "out", to: "pool", label: "完成则释放，并可插入新请求" },
            ]}
          />

          <Section heading="对照一：调度如何占用 GPU 时间" caption="用 Segmented 切换三种情形，时间轴为示意">
            <Segmented
              value={schedView}
              onChange={setSchedView}
              options={[
                { value: "static", label: "静态组批" },
                { value: "continuous", label: "迭代级调度" },
                { value: "mixed", label: "混跑痛点" },
              ]}
            />
            {renderSchedule(theme, schedView)}
            <Text>{SCHED_CAPTION[schedView]}</Text>
          </Section>

          <Section heading="对照二：KV Cache 如何占用显存" caption="块号、格数与引用计数均为示意">
            <Segmented
              value={memView}
              onChange={setMemView}
              options={[
                { value: "contiguous", label: "连续预分配" },
                { value: "paged", label: "分页 KV Cache" },
              ]}
            />
            {renderMemory(theme, memView)}
            <Text>{MEM_CAPTION[memView]}</Text>
          </Section>

          <Section heading="核心链路">
            <Steps
              steps={[
                {
                  title: "迭代级调度",
                  detail: "每个 decode step 结束，就可以让完成的请求退出、让新请求插入，不必等整批跑完。",
                },
                {
                  title: "PagedAttention",
                  detail: "KV 按固定大小分页，用 Block Table 把逻辑块映射到非连续物理块；按需分配后，内部碎片通常只留在最后一块。",
                },
                {
                  title: "写时复制",
                  detail: "共享前缀时，多条序列指向同一物理块；谁要写入，就拷贝到新块再改自己的表。",
                },
                {
                  title: "混跑的代价",
                  detail: "同一次前向里混入长 Prefill，会拉长正在 Decode 的词间延迟。这会引出后续的 Chunked Prefill 和 Prefill/Decode 分离。",
                },
              ]}
            />
            <Text>
              vLLM 论文（SOSP 2023）写道，在相同延迟水平下，它把常见 LLM 的吞吐提高到 FasterTransformer 与 Orca 等当时系统的 2 到 4 倍。Orca 论文则写道，在 GPT-3 175B 上，迭代级调度相对 NVIDIA FasterTransformer，在相同延迟水平下吞吐提升 36.9 倍。这两个数字来自各自论文的评测设置，不能直接横向比较，也不应理解为今天仍然通用的加速倍数。
            </Text>
            <LinkCards
              links={[
                {
                  title:
                    "Efficient Memory Management for Large Language Model Serving with PagedAttention",
                  site: "arXiv / SOSP 2023",
                  date: "2023",
                  href: "https://arxiv.org/abs/2309.06180",
                },
                {
                  title: "Orca: A Distributed Serving System for Transformer-Based Generative Models",
                  site: "USENIX OSDI 2022",
                  date: "2022",
                  href: "https://www.usenix.org/conference/osdi22/presentation/yu",
                },
              ]}
            />
          </Section>
        </Section>
      ) : null}

      {show("learn") || tab === "all" ? (
        <Section heading="专业名词讲解表" id="glossary" caption="先看术语，再对照上面的示意图">
          <Segmented
            value={glossCat}
            onChange={setGlossCat}
            options={[
              { value: "all", label: "全部" },
              { value: "schedule", label: "调度" },
              { value: "memory", label: "显存" },
              { value: "latency", label: "时延" },
              { value: "news", label: "新闻用语" },
            ]}
          />
          <Table
            columns={["术语", "通俗解释", "在链路中的作用"]}
            rows={glossRows.map((row) => [row.term, row.meaning, row.why])}
          />
        </Section>
      ) : null}

      <Section heading="编辑说明">
        <Text>
          本报覆盖约新加坡时间 2026 年 11 月 19 日下午至 11 月 20 日上午的约 24 小时。图示中的时间轴、显存格子、块号和引用计数均为示意，只用来说明机制，不是实测数据。所有新闻事实、数字和链接均来自已查阅的公开报道；第三方估算会标明出处，不作为官方统计。
        </Text>
      </Section>
    </Page>
  );
}
