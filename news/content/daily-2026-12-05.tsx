import {
  Page, Section, Text, Callout, Rows, LinkCards, TableOfContents, Metrics, Segmented, Steps, Table, useState, useGrokTheme,
} from "grok/canvas";

type Theme = ReturnType<typeof useGrokTheme>;
type Tab = "all" | "ai" | "tech" | "politics" | "culture" | "games" | "learn";
type Gpu = "h100" | "a100";
type MStr = "1" | "16" | "64" | "256" | "1024" | "4096";
type Fuse = "none" | "epi" | "deep";
type TStr = "2048" | "8192" | "32768";
type GlossCat = "all" | "roof" | "fuse" | "news";
type GlossRow = { cat: Exclude<GlossCat, "all">; term: string; meaning: string; why: string };

// ---- 硬件规格（官方来源）----
// H100 SXM：NVIDIA 官网规格表 BF16 Tensor 1,979 TFLOPS（标注 * With sparsity，稠密取一半 ≈ 989），显存带宽 3.35 TB/s
// A100：NVIDIA《GPU Performance Background User's Guide》312 FP16 TFLOPS（稠密），2039 GB/s
const GPUS: Record<Gpu, { name: string; peak: number; bw: number; note: string }> = {
  h100: { name: "H100 SXM · BF16 稠密", peak: 989, bw: 3.35, note: "官网标 1,979 TFLOPS 为稀疏值，稠密取一半" },
  a100: { name: "A100 · FP16 稠密", peak: 312, bw: 2.039, note: "NVIDIA 性能指南：312 TFLOPS、2039 GB/s" },
};
const HID = 8192; // 隐藏维度（示意）
const LAUNCH_US = 5; // 每次 kernel 启动开销约 5 µs（示意）

function txt(theme: Theme, x: number, y: number, s: string, size = 13, anchor: "start" | "middle" | "end" = "start", fill?: string) {
  return <text x={x} y={y} textAnchor={anchor} fill={fill ?? theme.text.secondary} fontFamily={theme.font.family} fontSize={size}>{s}</text>;
}

function gemmAI(m: number) {
  // C[m×N] = A[m×K]·W[K×N]，K=N=HID，BF16：FLOPs=2mKN，Bytes=2(mK+KN+mN) → AI = mKN/(mK+KN+mN)
  const k = HID, n = HID;
  return (m * k * n) / (m * k + k * n + m * n);
}
function attain(g: Gpu, ai: number) {
  return Math.min(GPUS[g].peak, ai * GPUS[g].bw);
}
function fmt(v: number) {
  if (v >= 100) return String(Math.round(v));
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  return v.toFixed(2);
}

// ---------- ① 链路位置 ----------
function renderStack(theme: Theme) {
  const c = theme.dataviz.categorical;
  const layers = [
    { label: "模型代码", sub: "PyTorch：x = rmsnorm(gelu(x@W+b)+res)" },
    { label: "图捕获 / 编译", sub: "torch.compile：Dynamo 抓图 → Inductor" },
    { label: "算子 / Kernel", sub: "cuBLAS·CUTLASS GEMM，Triton 融合 kernel" },
    { label: "GPU 执行", sub: "SM 计算 ⇄ HBM 读写（真正的瓶颈在这里）" },
  ];
  return (
    <svg width="100%" viewBox="0 0 720 250" role="img" aria-label="从模型代码到 GPU 执行的链路，算子融合与 Roofline 分析位于 Kernel 层">
      {txt(theme, 16, 22, "Roofline 与算子融合在链路中的位置：决定每个 kernel 是「等数据」还是「等算力」", 14, "start", theme.text.primary)}
      {layers.map((l, i) => {
        const y = 36 + i * 50;
        const hot = i === 2;
        return (
          <g key={l.label}>
            <rect x="16" y={y} width="430" height="40" rx="7" fill={hot ? c[1] : theme.fill.secondary} fillOpacity={hot ? 0.28 : 0.7} stroke={hot ? c[1] : theme.text.tertiary} strokeWidth={hot ? 2.5 : 1} />
            {txt(theme, 30, y + 17, l.label, 13.5, "start", theme.text.primary)}
            {txt(theme, 30, y + 33, l.sub, 11)}
            {i < layers.length - 1 ? <line x1="231" y1={y + 40} x2="231" y2={y + 50} stroke={theme.text.tertiary} strokeWidth={2} /> : null}
          </g>
        );
      })}
      <rect x="470" y="36" width="234" height="190" rx="8" fill={c[3]} fillOpacity={0.1} stroke={c[3]} />
      {txt(theme, 484, 58, "核心瓶颈：内存墙", 13.5, "start", theme.text.primary)}
      {txt(theme, 484, 82, "H100 脊点 ≈ 989 / 3.35", 12)}
      {txt(theme, 484, 100, "≈ 295 FLOP / Byte", 12, "start", c[3])}
      {txt(theme, 484, 124, "A100 脊点 ≈ 312 / 2.04 ≈ 153", 12)}
      {txt(theme, 484, 150, "每从 HBM 读 1 字节要做", 11.5)}
      {txt(theme, 484, 167, "约 300 次运算才能喂饱 H100；", 11.5)}
      {txt(theme, 484, 184, "Norm / Softmax / 逐元素通常 < 10", 11.5)}
      {txt(theme, 484, 208, "→ 大部分非 GEMM 算子在「等数据」", 11.5, "start", c[3])}
    </svg>
  );
}

// ---------- 交互 Roofline ----------
type Pt = { id: string; label: string; ai: number; note: string };
const FIXED_PTS: Pt[] = [
  { id: "1", label: "逐元素加法", ai: 1 / 6, note: "1 FLOP / 读2写1×2B" },
  { id: "2", label: "ReLU", ai: 0.25, note: "NVIDIA 指南值" },
  { id: "3", label: "Softmax 未融合", ai: 5 / 16, note: "示意：5 FLOP ÷ 16 B/元素" },
  { id: "4", label: "Softmax 融合", ai: 5 / 4, note: "示意：只读写一次" },
  { id: "5", label: "LayerNorm / RMSNorm", ai: 2, note: "示意；NVIDIA 指南 < 10" },
];

function renderRoofline(theme: Theme, g: Gpu, m: number) {
  const c = theme.dataviz.categorical;
  const X0 = 70, X1 = 690, Y0 = 34, Y1 = 330;
  const lx0 = -1, lx1 = 4, ly0 = -1, ly1 = Math.log10(2000);
  const sx = (v: number) => X0 + ((Math.log10(v) - lx0) / (lx1 - lx0)) * (X1 - X0);
  const sy = (v: number) => Y1 - ((Math.log10(v) - ly0) / (ly1 - ly0)) * (Y1 - Y0);
  const hw = GPUS[g];
  const ridge = hw.peak / hw.bw;
  const other: Gpu = g === "h100" ? "a100" : "h100";
  const ohw = GPUS[other];
  const oridge = ohw.peak / ohw.bw;
  const gai = gemmAI(m);
  const gp = attain(g, gai);
  const bound = gai < ridge ? "带宽界" : "算力界";
  const xt = [0.1, 1, 10, 100, 1000, 10000];
  const yt = [0.1, 1, 10, 100, 1000];
  return (
    <svg width="100%" viewBox="0 0 720 400" role="img" aria-label={"Roofline 图：" + hw.name + "，脊点约 " + Math.round(ridge) + " FLOP/B，GEMM M=" + m + " 落在" + bound}>
      {txt(theme, 16, 20, "Roofline（log-log）· " + hw.name + " · 脊点 ≈ " + Math.round(ridge) + " FLOP/B", 14, "start", theme.text.primary)}
      <rect x={X0} y={Y0} width={sx(ridge) - X0} height={Y1 - Y0} fill={c[0]} fillOpacity={0.06} />
      <rect x={sx(ridge)} y={Y0} width={X1 - sx(ridge)} height={Y1 - Y0} fill={c[2]} fillOpacity={0.06} />
      {xt.map((v) => (
        <g key={"x" + v}>
          <line x1={sx(v)} y1={Y0} x2={sx(v)} y2={Y1} stroke={theme.text.tertiary} strokeOpacity={0.25} />
          {txt(theme, sx(v), Y1 + 16, String(v), 11, "middle", theme.text.tertiary)}
        </g>
      ))}
      {yt.map((v) => (
        <g key={"y" + v}>
          <line x1={X0} y1={sy(v)} x2={X1} y2={sy(v)} stroke={theme.text.tertiary} strokeOpacity={0.25} />
          {txt(theme, X0 - 6, sy(v) + 4, String(v), 11, "end", theme.text.tertiary)}
        </g>
      ))}
      {txt(theme, (X0 + X1) / 2, Y1 + 34, "算术强度 AI（FLOP / Byte，HBM 流量）", 12, "middle")}
      {txt(theme, 18, Y0 + 4, "TFLOPS", 11, "start", theme.text.tertiary)}
      {/* 另一块卡的屋顶（虚线对比） */}
      <polyline points={[sx(0.1) + "," + sy(0.1 * ohw.bw), sx(oridge) + "," + sy(ohw.peak), X1 + "," + sy(ohw.peak)].join(" ")} fill="none" stroke={theme.text.tertiary} strokeWidth={1.5} strokeDasharray="5 4" />
      {txt(theme, X1 - 4, sy(ohw.peak) + (other === "a100" ? 32 : -6), (other === "a100" ? "A100" : "H100") + " 屋顶（对比）", 10.5, "end", theme.text.tertiary)}
      {/* 当前屋顶 */}
      <polyline points={[sx(0.1) + "," + sy(0.1 * hw.bw), sx(ridge) + "," + sy(hw.peak), X1 + "," + sy(hw.peak)].join(" ")} fill="none" stroke={c[1]} strokeWidth={3} />
      <line x1={sx(ridge)} y1={sy(hw.peak)} x2={sx(ridge)} y2={Y1} stroke={c[1]} strokeDasharray="3 3" />
      {txt(theme, sx(ridge) + 5, Y1 - 8, "脊点 " + Math.round(ridge), 11, "start", c[1])}
      {txt(theme, sx(12), sy(hw.peak * 0.12), "带宽斜线：性能 = AI × " + hw.bw + " TB/s", 11, "end", c[0])}
      {txt(theme, X1 - 8, sy(hw.peak) + 24, "算力平顶 " + hw.peak + " TFLOPS", 11, "end", c[2])}
      {txt(theme, X0 + 8, Y1 - 10, "← 带宽界（等数据）", 11, "start", c[0])}
      {txt(theme, X1 - 8, Y1 - 10, "算力界（等计算）→", 11, "end", c[2])}
      {FIXED_PTS.map((p) => {
        const y = sy(attain(g, p.ai));
        const x = sx(p.ai);
        return (
          <g key={p.id}>
            <circle cx={x} cy={y} r="8" fill={c[3]} fillOpacity={0.9} />
            {txt(theme, x, y + 4, p.id, 10, "middle", "#ffffff")}
          </g>
        );
      })}
      <circle cx={sx(gai)} cy={sy(gp)} r="10" fill={gai < ridge ? c[0] : c[2]} stroke={theme.text.primary} strokeWidth={1.5} />
      {txt(theme, sx(gai) + (gai > 100 ? -14 : 14), sy(gp) + (gai > 100 ? -16 : 30), "GEMM M=" + m + " · AI≈" + fmt(gai) + " · " + bound, 11.5, gai > 100 ? "end" : "start", theme.text.primary)}
      <rect x="400" y="200" width="282" height="100" rx="6" fill={theme.fill.secondary} fillOpacity={0.85} />
      {FIXED_PTS.map((p, i) => <g key={"lg" + p.id}>{txt(theme, 410, 218 + i * 17, p.id + " " + p.label + "  AI≈" + fmt(p.ai) + "（" + p.note + "）", 10.5, "start", theme.text.primary)}</g>)}
    </svg>
  );
}

// ---------- ② HBM ↔ SRAM ↔ 寄存器 数据流 ----------
function renderHierarchy(theme: Theme) {
  const c = theme.dataviz.categorical;
  const tier = (y: number, label: string, sub: string, color: string) => (
    <g>
      <rect x="250" y={y} width="220" height="44" rx="7" fill={color} fillOpacity={0.18} stroke={color} />
      {txt(theme, 360, y + 19, label, 13, "middle", theme.text.primary)}
      {txt(theme, 360, y + 36, sub, 10.5, "middle")}
    </g>
  );
  return (
    <svg width="100%" viewBox="0 0 720 300" role="img" aria-label="内存层级与数据流：未融合时每个算子都往返 HBM，融合后中间结果停留在寄存器和共享内存">
      {txt(theme, 16, 22, "数据在哪一层「停留」，决定了它要不要再付一次 HBM 带宽", 14, "start", theme.text.primary)}
      {tier(40, "HBM 显存", "大（80 GB 级）· 慢 · H100 3.35 TB/s", c[3])}
      {tier(100, "L2 缓存", "片上共享，MB 级", c[4 % c.length])}
      {tier(160, "共享内存 / L1（SRAM）", "每个 SM 私有，KB 级，可编程", c[1])}
      {tier(220, "寄存器 → Tensor Core / CUDA Core", "最快，GEMM 累加器就在这里", c[2])}
      <line x1="360" y1="84" x2="360" y2="100" stroke={theme.text.tertiary} strokeWidth={2} />
      <line x1="360" y1="144" x2="360" y2="160" stroke={theme.text.tertiary} strokeWidth={2} />
      <line x1="360" y1="204" x2="360" y2="220" stroke={theme.text.tertiary} strokeWidth={2} />
      {/* 未融合：每个 kernel 往返 */}
      {txt(theme, 16, 60, "未融合（4 个 kernel）", 12.5, "start", c[3])}
      {[0, 1, 2, 3].map((i) => (
        <g key={"u" + i}>
          <path d={"M " + (60 + i * 40) + " 236 L " + (60 + i * 40) + " 70 L " + (78 + i * 40) + " 70 L " + (78 + i * 40) + " 236"} fill="none" stroke={c[3]} strokeWidth={2} />
          {txt(theme, 69 + i * 40, 256, ["bias", "GeLU", "+res", "Norm"][i], 10, "middle")}
        </g>
      ))}
      {txt(theme, 16, 280, "每步：读 HBM → 算一下 → 写回 HBM", 11, "start", c[3])}
      {/* 融合：停在寄存器 */}
      {txt(theme, 500, 60, "融合（1 次读 · 1 次写）", 12.5, "start", c[2])}
      <path d="M 520 70 L 520 236 L 690 236 L 690 70" fill="none" stroke={c[2]} strokeWidth={2.5} />
      {["bias", "GeLU", "+res", "Norm"].map((s, i) => (
        <g key={"f" + i}>
          <rect x={530 + i * 40} y="222" width="34" height="28" rx="4" fill={c[2]} fillOpacity={0.25} stroke={c[2]} />
          {txt(theme, 547 + i * 40, 240, s, 9.5, "middle", theme.text.primary)}
        </g>
      ))}
      {txt(theme, 500, 280, "中间结果留在寄存器 / SRAM", 11, "start", c[2])}
    </svg>
  );
}

// ---------- ③ 融合前后对比 ----------
type K = { name: string; r: number; w: number };
const PLANS: Record<Fuse, { label: string; short: string; kernels: K[] }> = {
  none: { label: "未融合", short: "未融合", kernels: [{ name: "GEMM", r: 0, w: 1 }, { name: "+bias", r: 1, w: 1 }, { name: "GeLU", r: 1, w: 1 }, { name: "+残差", r: 2, w: 1 }, { name: "RMSNorm", r: 1, w: 1 }] },
  epi: { label: "GEMM epilogue 融合 bias+GeLU", short: "epilogue 融合", kernels: [{ name: "GEMM⊕bias⊕GeLU", r: 0, w: 1 }, { name: "+残差", r: 2, w: 1 }, { name: "RMSNorm", r: 1, w: 1 }] },
  deep: { label: "epilogue 再并入残差", short: "再并入残差", kernels: [{ name: "GEMM⊕bias⊕GeLU⊕残差", r: 1, w: 1 }, { name: "RMSNorm", r: 1, w: 1 }] },
};
function fuseCalc(f: Fuse, tokens: number, g: Gpu) {
  const S = 2 * tokens * HID; // 一个 [T×H] BF16 张量的字节数
  const ks = PLANS[f].kernels;
  const units = ks.reduce((a, k) => a + k.r + k.w, 0);
  const bytes = units * S;
  const memUs = (bytes / (GPUS[g].bw * 1e12)) * 1e6;
  const launchUs = ks.length * LAUNCH_US;
  const flopsPerElem = 14; // bias 1 + GeLU ≈8 + 残差 1 + RMSNorm ≈4（示意）
  const ai = flopsPerElem / (units * 2);
  return { S, units, bytes, memUs, launchUs, total: memUs + launchUs, kernels: ks.length, ai };
}

function renderFusion(theme: Theme, f: Fuse, tokens: number, g: Gpu) {
  const c = theme.dataviz.categorical;
  const ks = PLANS[f].kernels;
  const w = 640 / ks.length;
  const all: Fuse[] = ["none", "epi", "deep"];
  const maxB = fuseCalc("none", tokens, g).bytes;
  return (
    <svg width="100%" viewBox="0 0 720 340" role="img" aria-label={"融合方案：" + PLANS[f].label + "，展示每个 kernel 的 HBM 读写与三种方案总流量对比"}>
      {txt(theme, 16, 20, PLANS[f].label + " · " + ks.length + " 个 kernel · T=" + tokens + "，H=" + HID + "，BF16（示意）", 13.5, "start", theme.text.primary)}
      {ks.map((k, i) => {
        const x = 40 + i * w;
        const bw = w - 16;
        return (
          <g key={k.name}>
            <rect x={x} y="36" width={bw} height="40" rx="7" fill={c[1]} fillOpacity={0.22} stroke={c[1]} />
            {txt(theme, x + bw / 2, 61, k.name, ks.length > 3 ? 11 : 12, "middle", theme.text.primary)}
            {Array.from({ length: k.r }).map((_, j) => (
              <line key={"r" + j} x1={x + 14 + j * 10} y1="138" x2={x + 14 + j * 10} y2="78" stroke={c[0]} strokeWidth={3} />
            ))}
            {Array.from({ length: k.w }).map((_, j) => (
              <line key={"w" + j} x1={x + bw - 14 - j * 10} y1="78" x2={x + bw - 14 - j * 10} y2="138" stroke={c[3]} strokeWidth={3} />
            ))}
            {txt(theme, x + bw / 2, 112, "读" + k.r + " 写" + k.w, 11, "middle")}
          </g>
        );
      })}
      <rect x="40" y="138" width="640" height="22" rx="4" fill={c[3]} fillOpacity={0.15} stroke={c[3]} />
      {txt(theme, 360, 153, "HBM（每根线 = 一次完整读或写 [T×H] 张量 ≈ " + fmt(fuseCalc(f, tokens, g).S / 1e6) + " MB）", 11, "middle", theme.text.primary)}
      {txt(theme, 40, 186, "蓝 = 读  红 = 写；GEMM 自身读 A / W 三种方案相同，未计入", 10.5, "start", theme.text.tertiary)}
      {all.map((p, i) => {
        const r = fuseCalc(p, tokens, g);
        const y = 206 + i * 40;
        const bw = (r.bytes / maxB) * 360;
        const on = p === f;
        return (
          <g key={p}>
            {txt(theme, 16, y + 17, PLANS[p].short, 11.5, "start", on ? theme.text.primary : theme.text.tertiary)}
            <rect x="150" y={y} width={bw} height="24" rx="3" fill={on ? c[1] : theme.text.tertiary} fillOpacity={on ? 0.85 : 0.35} />
            {txt(theme, 156 + bw, y + 17, fmt(r.bytes / 1e9) + " GB · ≈" + fmt(r.total) + " µs", 11.5, "start", on ? theme.text.primary : theme.text.tertiary)}
          </g>
        );
      })}
    </svg>
  );
}

const GLOSSARY: GlossRow[] = [
  { cat: "roof", term: "Roofline 模型", meaning: "一张 log-log 图：横轴算术强度，纵轴性能，屋顶由「带宽斜线」和「算力平顶」组成。", why: "一眼判断某个 kernel 卡在内存还是卡在计算，决定优化方向。" },
  { cat: "roof", term: "算术强度（AI）", meaning: "做了多少次运算 ÷ 从显存搬了多少字节（FLOP/Byte）。", why: "低于脊点就是带宽界；融合不改变运算量，只减少字节，所以能提高 AI。" },
  { cat: "roof", term: "脊点 / ops:byte 比", meaning: "峰值算力 ÷ 显存带宽；屋顶拐弯的位置。", why: "H100 约 295、A100 约 153：脊点越靠右，越多算子会落在带宽界。" },
  { cat: "roof", term: "带宽界 / 算力界", meaning: "带宽界：时间主要花在搬数据；算力界：时间主要花在计算。", why: "带宽界要少搬数据（融合、复用）；算力界要用好 Tensor Core。" },
  { cat: "roof", term: "内存墙", meaning: "算力比带宽涨得快，导致计算单元经常空等数据。", why: "是算子融合、FlashAttention、量化等优化的共同出发点。" },
  { cat: "roof", term: "HBM（高带宽显存）", meaning: "GPU 旁边堆叠的大容量显存，H100 SXM 为 80 GB、3.35 TB/s。", why: "所有未融合的中间结果都要在这里写一次、读一次。" },
  { cat: "roof", term: "SRAM / 共享内存 / 寄存器", meaning: "GPU 芯片上的小而快的存储，每个 SM 私有。", why: "融合的本质：让中间结果停在这里，而不是回到 HBM。" },
  { cat: "roof", term: "Tensor Core", meaning: "GPU 里专门做小块矩阵乘加的硬件单元。", why: "GEMM 的算力平顶来自它；逐元素运算用不上它。" },
  { cat: "roof", term: "稀疏算力标注（With sparsity）", meaning: "厂商规格里打星号的数字，假设一半权重为零（2:4 结构化稀疏）。", why: "做 Roofline 要用稠密值：H100 BF16 官网标 1,979，稠密约 989。" },
  { cat: "fuse", term: "算子融合（Kernel Fusion）", meaning: "把几个连续的小算子合进一个 kernel，一次读入、一路算完、一次写回。", why: "减少 HBM 往返和 kernel 启动次数，带宽界算子收益最大。" },
  { cat: "fuse", term: "Kernel 启动开销", meaning: "CPU 每发起一次 GPU 计算任务的固定成本（微秒级）。", why: "小算子越多、张量越小，启动开销占比越高；融合同时减少启动次数。" },
  { cat: "fuse", term: "GEMM", meaning: "通用矩阵乘法，Linear 层、注意力投影、MLP 的核心运算。", why: "大 batch 时是算力界；batch=1 的解码时 AI≈1，落在带宽界。" },
  { cat: "fuse", term: "Epilogue（尾处理）融合", meaning: "GEMM 累加结果还在寄存器时，顺手做 +bias、激活、缩放、残差、类型转换再写回。", why: "省掉 GEMM 之后一整轮逐元素 kernel 的读写；CUTLASS 提供 epilogue 定制。" },
  { cat: "fuse", term: "CUTLASS", meaning: "NVIDIA 开源的 CUDA C++ 模板库，用来写高性能 GEMM / 卷积。", why: "工业界做 GEMM + epilogue 融合的主要工具之一。" },
  { cat: "fuse", term: "Triton", meaning: "用 Python 写 GPU kernel 的语言和编译器，以「块」为单位编程。", why: "官方 fused softmax 教程把读写从 8MN+4M 降到 2MN 个元素，理论约 4 倍。" },
  { cat: "fuse", term: "torch.compile / Inductor", meaning: "PyTorch 2 的编译入口；Dynamo 抓计算图，Inductor 生成融合后的 Triton kernel。", why: "不用手写 kernel 就能自动融合大部分逐元素和归约算子。" },
  { cat: "fuse", term: "RMSNorm / LayerNorm", meaning: "对每个 token 的向量做归一化；RMSNorm 只用均方根，省掉减均值。", why: "需要整行统计量（归约），是融合时最常见的「边界」。" },
  { cat: "fuse", term: "GeLU / SwiGLU", meaning: "Transformer MLP 里的非线性激活；SwiGLU 是带门控的变体。", why: "纯逐元素运算，典型带宽界，最适合放进 GEMM epilogue。" },
  { cat: "fuse", term: "残差连接", meaning: "把层的输入直接加到输出上（x + f(x)）。", why: "多一次读写；常与下一层的 Norm 融合成 add+RMSNorm。" },
  { cat: "fuse", term: "寄存器溢出（spill）/ 占用率", meaning: "融合太多导致寄存器不够，数据被挤到慢速内存，或同时运行的线程变少。", why: "融合不是越多越好的主要原因。" },
  { cat: "news", term: "10-Q / NT 10-Q", meaning: "美国上市公司季度报告；NT 10-Q 是「无法按时提交」的通知。", why: "英伟达自 2006 年以来首次逾期，市场把它视为治理风险信号。" },
  { cat: "news", term: "财务报告内部控制重大缺陷", meaning: "公司承认其财务报告控制体系存在可能导致重大错报的漏洞。", why: "英伟达称「未能树立适当的高层基调」，可能引发更多审计与诉讼。" },
  { cat: "news", term: "年化收入（run-rate）", meaning: "按当前月收入乘 12 推算的全年收入。", why: "WSJ 称 OpenAI 11 月底约 500 亿美元，比内部目标低近 20%。" },
  { cat: "news", term: "Neocloud（新型云）", meaning: "专门出租 GPU 算力的新一代云公司，如 CoreWeave、Nebius。", why: "最依赖 AI 实验室付费，OpenAI 收入消息一出跌幅最大。" },
  { cat: "news", term: "MoE / 激活参数", meaning: "混合专家模型：总参数很多，但每个 token 只调用其中一小部分。", why: "Qwen4-35B-A3B 每 token 只激活约 3.8B，所以量化后单卡能跑。" },
  { cat: "news", term: "Apache-2.0 许可", meaning: "宽松的开源许可，允许商用、修改和再分发。", why: "企业可以直接拿 Qwen4 做私有化部署。" },
  { cat: "news", term: "指数纳入 / 被动资金", meaning: "股票被加入指数后，跟踪指数的基金必须按权重买入。", why: "Anthropic 纳入纳斯达克 100，摩根大通估算带来超 120 亿美元需求。" },
  { cat: "news", term: "后量子密码", meaning: "能抵抗量子计算（以及新型破解手段）的加密算法。", why: "本周 AI 公司与 NSA 的警告叠加，成为加密货币和市场情绪的背景。" },
  { cat: "news", term: "NAND 闪存", meaning: "手机、电脑、数据中心里 SSD 用的存储芯片。", why: "SK 海力士旗下 Solidigm 以市场放缓等原因放弃纽约 450 亿美元工厂。" },
  { cat: "news", term: "开箱（Loot box）", meaning: "游戏里花钱购买、内容随机的道具箱。", why: "英国调查称 45% 的儿童曾为开箱花钱，政府要求业界加强年龄验证。" },
  { cat: "news", term: "AI 检测（Pangram 等）", meaning: "判断一段文字是否由 AI 生成或改写的工具。", why: "《新亚特兰蒂斯》据此及其他证据宣布不再发表任何 AI 文字。" },
];

export default function DailyBrief() {
  const theme = useGrokTheme();
  const [tab, setTab] = useState<Tab>("all");
  const [gpu, setGpu] = useState<Gpu>("h100");
  const [mStr, setMStr] = useState<MStr>("16");
  const [fuse, setFuse] = useState<Fuse>("none");
  const [tStr, setTStr] = useState<TStr>("8192");
  const [glossCat, setGlossCat] = useState<GlossCat>("all");
  const show = (id: Tab) => tab === "all" || tab === id;
  const glossRows = GLOSSARY.filter((r) => glossCat === "all" || r.cat === glossCat);
  const m = Number(mStr);
  const tokens = Number(tStr);
  const hw = GPUS[gpu];
  const ridge = hw.peak / hw.bw;
  const gai = gemmAI(m);
  const gp = attain(gpu, gai);
  const f0 = fuseCalc("none", tokens, gpu);
  const fc = fuseCalc(fuse, tokens, gpu);

  return (
    <Page
      title="每日资讯 · 2026-12-05"
      lang="zh-Hans"
      width="column"
      summary="整理北京时间 12 月 4 日上午至 12 月 5 日上午约 24 小时内五个领域的要闻，并用可交互的 Roofline 图和融合前后 HBM 流量对比讲解 Roofline 模型与算子融合。"
    >
      <Callout lead="今日主线" tone="info">
        英伟达承认无法按期提交季报，并披露财务内控重大缺陷；WSJ 称 OpenAI 第四季度营收落后内部目标，AI 股集体重挫。阿里开源 Qwen4-35B-A3B，Anthropic 将纳入纳斯达克 100。博尔顿被判 6 个月，霍尔木兹海峡一架 F-16 坠海。每日一学讲 Roofline 与算子融合。
      </Callout>

      <Metrics
        metrics={[
          { value: "2006 年以来首次", label: "英伟达季报逾期", detail: "CNBC：周五股价跌近 8%，盘后再跌约 1%" },
          { value: "≈ 20%", label: "OpenAI 年化收入低于内部目标", detail: "WSJ：11 月底约 500 亿美元，与两个月前持平" },
          { value: "≈ " + Math.round(ridge) + " FLOP/B", label: hw.name + " 脊点", detail: "随下方「每日一学」的 GPU 切换实时变化" },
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
            { label: "AI 每日一学：Roofline 模型与算子融合", id: "learn" },
            { label: "专业名词讲解表", id: "glossary" },
          ]}
        />
      ) : null}

      {tab === "all" ? (
        <Section heading="今日总览" id="overview" caption="一眼扫完五个领域的核心事件，来源链接在各领域内">
          <Table
            columns={["领域", "今日核心", "为什么重要"]}
            rows={[
              ["人工智能", "WSJ：OpenAI Q4 营收落后目标、Brockman 称营收是头号指标；阿里开源 Qwen4-35B-A3B；盖茨致信国会提 100 天计划；Anthropic 12 月 21 日入纳指 100", "头部实验室的收入增速成了整个 AI 交易的风向标，开源中尺寸模型继续下沉到单卡"],
              ["科技", "英伟达 10-Q 逾期并披露内控重大缺陷，黄仁勋 12 月 10 日再赴众院情报委；AI 股重挫、纳指跌 2.4%；台积电亚利桑那第五厂动工；Solidigm 弃建纽约工厂", "AI 龙头的治理风险与盈利疑虑同时爆发，美国制造回流出现一进一退"],
              ["政治", "博尔顿被判 6 个月；F-16 坠入霍尔木兹海峡、美军再毁伊朗布雷艇；印尼巴布亚骚乱 64 死；普京料缺席迈阿密 G20", "美国国内司法政治化争议、海湾航道安全与东南亚族群冲突同日升温"],
              ["人文", "《新亚特兰蒂斯》禁发 AI 文字；特朗普追授赦免比莉·哈乐黛；蔡天凤案三被告谋杀罪成；印度双年展开幕；研究警告 AI 让大规模画像变廉价", "出版界开始为「人写的字」立规矩，AI 对隐私与写作的冲击成为人文议题"],
              ["游戏", "英国政府要求加强开箱保护；米哈游《星布谷地》全球公测；《王国风云3》撤下 AI 辅助文本；PUBG 之父工作室破产；《Dispatch》第二季开发中", "监管、AI 内容争议与独立工作室生存压力并存"],
            ]}
          />
        </Section>
      ) : null}

      {show("ai") ? (
        <Section heading="人工智能" id="ai" caption="营收压力、开源下沉与政策呼吁">
          <Rows
            rows={[
              { lead: "01", title: "WSJ：OpenAI 第四季度营收落后内部目标；Brockman 内部备忘录称「最重要的业务指标将是营收」", detail: "据 WSJ（CNBC 转述），OpenAI 11 月底年化收入约 500 亿美元，与两个月前基本持平，比内部目标低近 20%；公司称整体趋势仍强。Brockman 要求员工为上市后的「越来越多审视」做准备。头部实验室收入放缓直接拖累了周五 neocloud 与芯片股。", meta: "CNBC · WSJ · 2026-12-04（美东）" },
              { lead: "02", title: "阿里开源 Qwen4-35B-A3B：原生多模态 MoE，每 token 约 3.8B 激活，1M 上下文，Apache-2.0", detail: "Hugging Face 介绍：约 35B 主参数，另有约 20.5B 逐层 n-gram 嵌入（总约 56B）；文本解码器每 4 层里 3 层用 Gated DeltaNet、1 层用稀疏注意力；transformers、llama.cpp、vLLM、SGLang 首日支持。北京商报称量化后可在单张显卡上运行。", meta: "Hugging Face · IT之家 · 北京商报 · 2026-12-04" },
              { lead: "03", title: "盖茨致信国会：「AI 很快将在大多数任务上远胜于人」，提出 100 天七步行动计划", detail: "建议包括：国会自己先用 AI、设立单一负责人统筹 AI 政策、为 AI 导致的失业做准备、要求前沿开发者发布最强模型前向政府提交安全评估、保护儿童远离 AI 伴侣、加强 AI 网络攻击与生物恐怖防御。科技界重量级人物罕见公开呼吁「放慢更好」。", meta: "Yahoo Finance · 2026-12-04" },
              { lead: "04", title: "Anthropic 将于 12 月 21 日开盘前纳入纳斯达克 100 指数", detail: "指数公司宣布后，摩根大通分析师估算将带来超过 120 亿美元的被动买盘需求。上月刚完成 IPO 的 Anthropic 进入核心指数，意味着更多普通投资者通过指数基金间接持有 AI 实验室股票。", meta: "Bloomberg（via Bloomberg Law）· 2026-12-04" },
            ]}
          />
          <LinkCards
            links={[
              { title: "OpenAI trails Q4 revenue target, WSJ reports", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/openai-revenue-target-wsj.html" },
              { title: "OpenAI's Brockman prepares staff for public-company scrutiny", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/openai-tells-employees-it-must-lean-into-the-pressures-of-being-public-company.html" },
              { title: "Welcome Qwen 4: Cutting-edge intelligence on-device", site: "Hugging Face", href: "https://huggingface.co/blog/qwen4" },
              { title: "阿里开源 Qwen4-35B-A3B 模型：每次推理仅激活 3B", site: "IT之家", href: "https://www.ithome.com/1/036/777.htm" },
              { title: "Bill Gates warns Congress AI will soon beat people at most tasks", site: "Yahoo Finance", href: "https://finance.yahoo.com/technology/article/bill-gates-warns-congress-ai-will-soon-beat-people-at-most-tasks-and-erase-many-jobs-for-good-080200172.html" },
              { title: "Anthropic to Join Nasdaq 100, Paving Way for Passive Fund Buying", site: "Bloomberg Law", href: "https://news.bloomberglaw.com/artificial-intelligence/anthropic-to-join-nasdaq-100-at-annual-index-review" },
            ]}
          />
        </Section>
      ) : null}

      {show("tech") ? (
        <Section heading="科技" id="tech" caption="英伟达治理风险、AI 股抛售与美国芯片制造">
          <Rows
            rows={[
              { lead: "01", title: "英伟达无法按期提交 10-Q：2006 年 9 月以来首次；董事会调查扩大到出口管制，并披露财务内控「重大缺陷」", detail: "文件称董事会 11 月 8 日起调查黄仁勋与 Megaspeed 前高管的关系，并审查其与员工、以及前执行副总裁 Ajay Puri 与超微前销售负责人的关系；称公司「未能树立适当的高层基调」，预计周三前提交。黄仁勋已同意 12 月 10 日出席众议院情报委员会闭门涉密听证。", meta: "CNBC · 2026-12-05 05:50（北京时间）" },
              { lead: "02", title: "AI 担忧拖累全球股市：纳指跌 2.4%、标普跌约 1.5%，CoreWeave 跌超 12%", detail: "BBC：Nebius 跌约 11.5%，AMD 跌 8%、英特尔跌逾 7%；日经 225 跌 2.7%、韩国 KOSPI 跌 5%，富时 100 盘中首破 11000 点。叠加美国 11 月非农意外减少 6000 人（预期增 8.6 万），市场仍预期美联储下周加息。", meta: "BBC · CNBC · 2026-12-04（美东收盘）" },
              { lead: "03", title: "台积电亚利桑那第五座工厂动工，再追加 1000 亿美元，在当地总投资达 3650 亿美元", detail: "特朗普出席动工仪式，称这是「美国历史上最大的单笔工业投资」；库克、苏姿丰、安蒙在场，前一天刚在参院受质询的黄仁勋缺席。特朗普把投资归功于关税威胁。", meta: "The Guardian · 2026-12-04（美西）" },
              { lead: "04", title: "SK 海力士旗下 Solidigm 放弃在纽约州建 450 亿美元 NAND 工厂", detail: "纽约州长办公室证实，并批评联邦政府未能为投资「扫清道路」。知情人称 NAND 市场放缓，以及美方迟迟不批准向其大连工厂增加美国设备，是主要原因。", meta: "CNBC · 路透 · 2026-12-04" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Nvidia delays 10-Q report, investigates ex-sales chief for relationship with customer", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/nvidia-says-quarterly-earnings-filing-will-be-delayed.html" },
              { title: "Jensen Huang to testify to House Intelligence Dec. 10", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/jensen-huang-nvidia-testimony-congress-intelligence.html" },
              { title: "Nvidia shares tumble and US markets slide on ongoing AI concerns", site: "BBC", href: "https://www.bbc.com/news/articles/cqgm340l8x41o" },
              { title: "Jobs report November 2026: Payrolls drop 6,000, unemployment 4%", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/jobs-report-november-2026-.html" },
              { title: "Trump champions tech CEOs a day after Jensen Huang's crushing Senate grilling", site: "The Guardian", href: "https://www.theguardian.com/us-news/2026/dec/04/trump-jensen-huang-tech-ceos" },
              { title: "SK Hynix drops $45 billion factory plan in upstate New York", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/sk-hynix-drops-45-billion-factory-plan-in-upstate-new-york.html" },
            ]}
          />
        </Section>
      ) : null}

      {show("politics") ? (
        <Section heading="政治" id="politics" caption="美国司法、海湾航道与印尼族群冲突">
          <Rows
            rows={[
              { lead: "01", title: "特朗普前国家安全顾问博尔顿因留存国防机密被判监禁 6 个月、罚款 225 万美元", detail: "法官 Theodore Chuang 称这是「对总统和国家的信任职位」，博尔顿「绝对应该更清楚」。博尔顿是特朗普的知名批评者，此案被视为观察美国司法是否政治化的样本。", meta: "CNBC · 路透 · 2026-12-04（美东）" },
              { lead: "02", title: "一架美军 F-16 坠入霍尔木兹海峡，飞行员被无人艇救起；中央司令部称本周第二次摧毁伊朗布雷无人艇", detail: "坠机原因不明，特朗普称「可能被击中，也可能是飞机故障」。中央司令部称国际航道「没有水雷」；同日富查伊拉以东一艘油轮机舱起火，原因未证实。美伊 6 月签署谅解备忘录后谈判仍停滞。", meta: "ABC News · 2026-12-04（美东）" },
              { lead: "03", title: "印尼巴布亚相关骚乱造成至少 64 人死亡、69 人受伤，逾 1.11 万人流离失所", detail: "起因是肯达里一处巴布亚学生宿舍遇袭、1 名学生死亡，又有假消息称 18 名学生遇害，骚乱蔓延多城；39 人死于瓦梅纳。警方称周五安全「逐步恢复」，2 人因散布谣言被捕。", meta: "The Guardian / 法新社 · 2026-12-04" },
              { lead: "04", title: "特朗普：普京「看起来不会」出席 12 月 14 日起的迈阿密 G20 峰会，可能派高级官员代替", detail: "这意味着上月在深圳 APEC 期间举行的美中俄三方会晤，难以在本月于美国重演。特朗普称另有约 15 个国家将以无投票权身份与会。", meta: "SBS · 2026-12-05 00:37（北京时间）" },
            ]}
          />
          <LinkCards
            links={[
              { title: "John Bolton sentenced to six months in prison", site: "CNBC", href: "https://www.cnbc.com/2026/12/04/john-bolton-sentencing-trump-defense-information.html" },
              { title: "Former Trump adviser John Bolton sentenced to six months in prison", site: "Reuters", href: "https://www.reuters.com/legal/government/trump-adviser-turned-critic-john-bolton-faces-possible-prison-sentence-2026-12-04/" },
              { title: "Iran live updates: F-16 went down in Strait of Hormuz, pilot rescued by drone boat", site: "ABC News", href: "https://abcnews.com/International/live-updates/iran-live-updates-centcom-claims-strike-iranian-minelaying/?id=138525913" },
              { title: "Riots linked to Papua independence movement in Indonesia kill at least 64", site: "The Guardian", href: "https://www.theguardian.com/world/2026/dec/04/riots-papua-independence-movement-indonesia" },
              { title: "Trump Says Putin Unlikely to Attend G20 Summit", site: "SBS", href: "https://news.sbs.co.kr/english/article.do?news_id=N1008878625" },
            ]}
          />
        </Section>
      ) : null}

      {show("culture") ? (
        <Section heading="人文" id="culture" caption="写作、历史、司法与艺术">
          <Rows
            rows={[
              { lead: "01", title: "《新亚特兰蒂斯》宣布不再发表任何由 AI 生成或修改的文字", detail: "三条原则：任何已发表或已录用文本都不得由 AI 生成或修改；「读起来像 AI」的文本推定为 AI 所写；所有论断必须出自完全由人写的来源。编辑部称投稿中的 AI 使用率急剧上升。出版界首次有刊物把「全人工写作」写成硬规则。", meta: "The New Atlantis · X @tnajournal · 2026-12-05 03:02（北京时间）" },
              { lead: "02", title: "特朗普追授赦免爵士传奇比莉·哈乐黛", detail: "赦免针对她 1947 年的毒品持有定罪（当时判一年零一天），主要是象征意义；司法部通常不受理追授赦免。本周特朗普已发出 60 多项赦免。", meta: "BBC · 2026-12-05 05:29（北京时间）" },
              { lead: "03", title: "香港名媛蔡天凤案宣判：前夫邝港智及其兄、父谋杀罪成，将面临终身监禁", detail: "八人陪审团一致裁定邝球、邝港贤谋杀罪成，邝港智以多数裁决定罪。法官称「这不只是谋杀，而是屠宰」。此案 2023 年震惊香港。", meta: "BBC · 2026-12-04" },
              { lead: "04", title: "印度双年展在德里开幕：108 天、22 个场馆，把古堡和陵园变成当代艺术展场", detail: "主题取自奥义书的「Tat Tvam Asi（你即是那）」；普拉纳堡展出今年 5 月从荷兰追回的 11 世纪朱罗王朝铜板；莫迪 12 月 7 日正式揭幕。印度把当代艺术当作「软实力」对外推广。", meta: "The Indian Express · 2026-12-04" },
              { lead: "05", title: "研究：AI 智能体正在消除普通人的「实际隐匿性」，让大规模画像变得廉价可行", detail: "METR、Cedar Research 与苏黎世联邦理工学院的研究者警告，若无立法与社会行动，政府和企业将「默认」把 AI 纳入大范围监控系统。", meta: "Al Jazeera · 2026-12-04 12:20（北京时间）" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Why We Will Not Publish AI Writing", site: "The New Atlantis", href: "https://www.thenewatlantis.com/publications/why-we-will-not-publish-ai-writing" },
              { title: "TNA 宣布 AI 使用政策（一手帖）", site: "X @tnajournal", href: "https://x.com/tnajournal/status/2128930834170179700" },
              { title: "Trump posthumously pardons jazz legend Billie Holiday", site: "BBC", href: "https://www.bbc.co.uk/news/articles/cje39g12rprwo" },
              { title: "Abby Choi: Ex-husband and in-laws found guilty of murder", site: "BBC", href: "https://www.bbc.co.uk/news/articles/ckm2my74gn6ro" },
              { title: "India Biennale kicks off today at Delhi's Purana Qila", site: "The Indian Express", href: "https://indianexpress.com/article/lifestyle/art-and-culture/india-biennale-2026-delhi-purana-qila-10990755/" },
              { title: "AI enables mass surveillance and profiling of the public, study warns", site: "Al Jazeera", href: "https://www.aljazeera.com/economy/2026/12/4/ai-enables-mass-surveillance-and-profiling-of-the-public-study-warns" },
            ]}
          />
        </Section>
      ) : null}

      {show("games") ? (
        <Section heading="游戏" id="games" caption="开箱监管、新作上线与 AI 内容争议">
          <Rows
            rows={[
              { lead: "01", title: "英国政府要求游戏业加强开箱保护：调查显示 45% 的儿童曾为开箱花钱", detail: "政府委托的研究调查了 2300 多名家长和近 2500 名儿童，结论是现有措施「并不完全有效」。与业界商定四点计划：加强年龄验证、提高风险意识、信息更透明、监测与报告义务；行业协会 Ukie 承诺推动落实。", meta: "GOV.UK（DCMS）· 2026-12-04" },
              { lead: "02", title: "米哈游首款生活模拟游戏《星布谷地》（Petit Planet）全球公测", detail: "PC、iOS、安卓数据互通，全球预约超 1000 万，2027 年推出 Switch 2 版；快科技称预下载阶段即登顶多地 App Store 免费游戏榜。米哈游首次从二次元动作 RPG 跨入「种田」品类。", meta: "PR Times · 新浪科技 · 2026-12-04 09:01（北京时间）" },
              { lead: "03", title: "《王国风云3》总监承认新 DLC 部分事件用了 AI 辅助写作，将在圣诞前重写替换", detail: "总监 Alexander Oltner 称这些事件由他本人撰写、因其终审权限而跳过了二次审核；今后所有内容须经多人审核。工作室仍在代码和修 bug 上用 AI，但坚持「每段内容都要有人负责」。", meta: "Eurogamer · 2026-12-05 04:08（北京时间）" },
              { lead: "04", title: "PUBG 之父 Brendan Greene 的工作室 PlayerUnknown Productions 已于 8 月悄然破产", detail: "荷兰政府文件显示，公司自 2025 年初起找不到新投资，破产时有 25 名员工、约 20 名合同工；「地球级」开放世界项目 Artemis 估计只完成约 30%。", meta: "PC Gamer · 2026-12-05 06:13（北京时间）" },
              { lead: "05", title: "AdHoc Studio 确认《Dispatch》第二季开发中：延续第一季剧情，玩家选择会带入续作", detail: "第一季累计销量超 500 万份；消息由演员 Aaron Paul 在洛杉矶的《Dispatch》音乐会上宣布。", meta: "VGC · 2026-12-04 18:29（北京时间）" },
            ]}
          />
          <LinkCards
            links={[
              { title: "Government steps up industry pressure on loot box protections", site: "GOV.UK", href: "https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections" },
              { title: "HoYoverse最新作『プチプラネット』本日12月4日リリース", site: "PR Times", href: "https://prtimes.jp/main/html/rd/p/000000477.000096124.html" },
              { title: "米哈游首款生活模拟游戏《星布谷地》今日公测", site: "新浪科技", href: "http://finance.sina.com.cn/tech/roll/2026-12-04/doc-inkaxhps9959931.shtml" },
              { title: "Crusader Kings 3 game director admits he used AI to help write new scenes", site: "Eurogamer", href: "https://www.eurogamer.net/crusader-kings-3-director-ai-new-scenes" },
              { title: "PUBG creator's studio quietly filed for bankruptcy", site: "PC Gamer", href: "https://www.pcgamer.com/games/survival-crafting/pubg-creators-studio-quietly-filed-for-bankruptcy-and-ceased-operations-in-august/" },
              { title: "Dispatch season 2 is in development", site: "VGC", href: "https://www.videogameschronicle.com/news/dispatch-season-2-is-in-development-adhoc-studio-has-confirmed/" },
            ]}
          />
        </Section>
      ) : null}

      {show("learn") ? (
        <Section heading="AI 每日一学：Roofline 模型与算子融合" id="learn" caption="GPU 算子与硬件内存层级链路 · 硬件规格来自 NVIDIA 官方，其余标「示意」">
          <Section heading="① 在链路中的位置与核心瓶颈">
            {renderStack(theme)}
            <Text>Roofline 回答「这个 kernel 最快能多快」：性能 ≤ min(峰值算力, 算术强度 × 显存带宽)。大矩阵乘法能吃满算力，但 Norm、Softmax、激活、残差这类算子每读 1 字节只做几次运算，GPU 大部分时间在等 HBM。</Text>
          </Section>

          <Section heading="交互：Roofline 图" caption="切换 GPU 与 GEMM 的 token 数 M（K=N=8192，BF16），看点落在斜线还是平顶">
            <Segmented value={gpu} onChange={setGpu} options={[{ value: "h100", label: "H100 SXM" }, { value: "a100", label: "A100" }]} />
            <Segmented
              value={mStr}
              onChange={setMStr}
              options={[
                { value: "1", label: "M=1（解码）" },
                { value: "16", label: "16" },
                { value: "64", label: "64" },
                { value: "256", label: "256" },
                { value: "1024", label: "1024" },
                { value: "4096", label: "4096（预填充）" },
              ]}
            />
            {renderRoofline(theme, gpu, m)}
            <Metrics
              metrics={[
                { value: fmt(gai) + " FLOP/B", label: "GEMM 算术强度", detail: "AI = MKN / (MK+KN+MN)，BF16" },
                { value: fmt(gp) + " TFLOPS", label: "可达上限", detail: "min(" + hw.peak + ", AI × " + hw.bw + ")" },
                { value: gai < ridge ? "带宽界" : "算力界", label: "判断（脊点 " + Math.round(ridge) + "）", detail: gai < ridge ? "加大 batch / 复用权重才能往右走" : "已贴近平顶，重点是用好 Tensor Core" },
              ]}
            />
          </Section>

          <Section heading="② 底层机制：数据在 HBM ↔ SRAM ↔ 寄存器之间怎么走">
            {renderHierarchy(theme)}
            <Steps
              steps={[
                { title: "GEMM 主循环：分块搬运 + 寄存器累加", detail: "A 和 W 按 tile 从 HBM 搬到共享内存，Tensor Core 在寄存器里累加（通常 FP32）。每个 tile 被反复复用，所以大 GEMM 的算术强度高。" },
                { title: "Epilogue：结果写回前「顺手」做完", detail: "累加器还在寄存器时，就地 +bias、GeLU / SwiGLU、乘缩放、加残差、转 BF16，再一次性写回 HBM。CUTLASS 的 epilogue 定制就是干这个的。" },
                { title: "归约型算子：一行放进 SRAM 一次算完", detail: "Softmax、RMSNorm 需要整行统计量。Triton fused softmax 让每个 program 处理一行：读一次、在片上求 max / exp / sum / 除法、写一次。行太长装不下时要分块在线计算（FlashAttention 也是这个思路）。" },
                { title: "编译器自动融合：torch.compile → Inductor → Triton", detail: "Dynamo 抓出计算图，Inductor 把相邻的逐元素和归约算子合并，生成 Triton kernel；矩阵乘交给 cuBLAS / CUTLASS 或模板。不用手写也能拿到大部分收益。" },
              ]}
            />
          </Section>

          <Section heading="③ 量化直觉：融合前后的 HBM 流量" caption="MLP 尾部链 GEMM → +bias → GeLU → +残差 → RMSNorm；H=8192，BF16；全部为示意，按选中 GPU 的带宽算理想耗时">
            <Segmented value={fuse} onChange={setFuse} options={[{ value: "none", label: "未融合（5 个 kernel）" }, { value: "epi", label: "epilogue 融合（3 个）" }, { value: "deep", label: "再并入残差（2 个）" }]} />
            <Segmented value={tStr} onChange={setTStr} options={[{ value: "2048", label: "T=2048 tokens" }, { value: "8192", label: "T=8192" }, { value: "32768", label: "T=32768" }]} />
            {renderFusion(theme, fuse, tokens, gpu)}
            <Metrics
              metrics={[
                { value: fmt(fc.bytes / 1e9) + " GB", label: "GEMM 后的激活读写", detail: "未融合 " + fmt(f0.bytes / 1e9) + " GB → 省 " + Math.round((1 - fc.bytes / f0.bytes) * 100) + "%（示意）" },
                { value: "≈ " + fmt(fc.total) + " µs", label: "理想耗时（带宽 + 启动）", detail: "含 " + fc.kernels + " 次启动 × 约 " + LAUNCH_US + " µs（示意）" },
                { value: fmt(fc.ai) + " FLOP/B", label: "这条链的算术强度", detail: "约 14 FLOP/元素（示意），仍远低于脊点" },
              ]}
            />
            <Text>直觉：融合不减少一次运算，只减少搬运，所以点在 Roofline 上向右移；因为仍在带宽界，耗时几乎与字节数成正比。Triton 官方教程算过 softmax：朴素实现读写 8MN+4M 个元素，融合后只要 2MN，理论约快 4 倍。</Text>
          </Section>

          <Section heading="④ 真实工程代价与适用边界">
            <Rows
              rows={[
                { lead: "资源", title: "寄存器和 SRAM 是硬上限", detail: "融合越多，每个线程同时持有的中间值越多；寄存器不够会溢出到慢速内存，或者让同时驻留的线程变少，反而更慢。" },
                { lead: "归约", title: "整行统计量是天然的融合边界", detail: "GEMM 的一个 tile 只看得到一行的一部分，RMSNorm 很难直接塞进 epilogue，通常拆成「epilogue 融合 + 独立的 add+Norm kernel」。" },
                { lead: "训练", title: "反向传播还要用中间结果", detail: "中间张量不落 HBM，反向就得重算或另存一份；训练里要在显存和重算开销之间取舍。" },
                { lead: "工程", title: "手写 kernel 贵，编译器也有成本", detail: "CUTLASS / CUDA 手写要按形状、dtype、硬件逐一调优；torch.compile 有编译时间、动态形状重编译和 graph break。" },
                { lead: "适用", title: "只对带宽界算子收益大", detail: "大 GEMM 已贴近平顶，融合只省掉其后的逐元素读写；batch=1 解码时 GEMM 本身就在带宽界，主要靠攒大 batch、量化权重提升强度，而不是靠融合。" },
              ]}
            />
          </Section>

          <Section heading="⑤ 延伸阅读（一手资料）">
            <LinkCards
              numbered
              links={[
                { title: "Roofline: An Insightful Visual Performance Model for Multicore Architectures（Williams, Waterman, Patterson）", site: "Communications of the ACM, 2009", href: "https://cacm.acm.org/research/roofline-an-insightful-visual-performance-model-for-multicore-architectures/" },
                { title: "Fused Softmax 教程（8MN+4M → 2MN，带宽界算子融合的收益）", site: "Triton Docs", href: "https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html" },
                { title: "GPU Performance Background User's Guide（算术强度、ops:byte、算子分类）", site: "NVIDIA Docs", href: "https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/index.html" },
                { title: "Introduction to torch.compile", site: "PyTorch Tutorials", href: "https://docs.pytorch.org/tutorials/intermediate/torch_compile_tutorial.html" },
                { title: "CUTLASS：CUDA Templates for Linear Algebra（GEMM 与 epilogue 定制）", site: "GitHub · NVIDIA", href: "https://github.com/NVIDIA/cutlass" },
                { title: "H100 规格表（BF16 1,979 TFLOPS 为稀疏值，3.35 TB/s）", site: "NVIDIA", href: "https://www.nvidia.com/en-us/data-center/h100/" },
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
              { value: "roof", label: "Roofline 与硬件" },
              { value: "fuse", label: "算子融合" },
              { value: "news", label: "新闻术语" },
            ]}
          />
          <Table columns={["术语", "通俗解释", "在链路或事件中的作用"]} rows={glossRows.map((r) => [r.term, r.meaning, r.why])} />
        </Section>
      ) : null}
    </Page>
  );
}
