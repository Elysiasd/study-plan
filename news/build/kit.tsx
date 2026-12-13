// Static re-implementation of the subset of the "grok/canvas" kit used by the daily/weekly pages.
// The content files in ../content are the original canvas sources and are bundled unchanged
// (aliasing "grok/canvas" to this file), so every interactive demo keeps working without a server.
import * as React from "react";
import {
  useState, useEffect, useMemo, useRef, useCallback, useReducer, Fragment, createContext, useContext,
} from "react";

export { useState, useEffect, useMemo, useRef, useCallback, useReducer, Fragment };
export type ReactNode = React.ReactNode;
export type CSSProperties = React.CSSProperties;

/* ───────── theme ───────── */
const LIGHT = {
  kind: "light" as const,
  bg: { base: "#fbfaf6", subtle: "#f3f0e7", elevated: "#ffffff" },
  text: { primary: "#1c1b18", secondary: "#55524a", tertiary: "#8a867b", onColor: "#ffffff", onPrimary: "#ffffff", accent: "#c2410c", success: "#1f7a4d", warning: "#b45309", danger: "#b42318", accentDeep: "#9a3412", successDeep: "#166534", warningDeep: "#92400e", dangerDeep: "#991b1b" },
  fill: { primary: "#1c1b18", primaryHover: "#3a3832", secondary: "#e8e4d8", secondaryHover: "#ddd8c8", hover: "#efece2", pressed: "#e2ddcf", accent: "#c2410c", controlChecked: "#c2410c", accentSubtle: "#fbe9de", successSubtle: "#e2f3e9", warningSubtle: "#fcefd6", dangerSubtle: "#fbe3e0" },
  border: { subtle: "#ebe7da", weak: "#e2ddcf", default: "#d3cdbb", strong: "#1c1b18", focus: "#c2410c" },
  dataviz: { categorical: ["#1496a8", "#3b6cf6", "#2d9d68", "#e3612f", "#8a63d2", "#c9a227"], other: "#a8a496", negative: "#b42318", singleSeriesRest: "#c9c4b3", areaAlpha: "33", bandAlpha: "55", blueTint: "#dce6ff", blue5: "#3b6cf6", sequential: ["#f1ede0", "#9fd0d8", "#1496a8"], diverging: ["#e3612f", "#f1ede0", "#3b6cf6"] },
};
const DARK = {
  kind: "dark" as const,
  bg: { base: "#14130f", subtle: "#1d1c17", elevated: "#23221c" },
  text: { primary: "#efeadd", secondary: "#bab4a4", tertiary: "#8d8879", onColor: "#14130f", onPrimary: "#14130f", accent: "#f08a4b", success: "#5fd39a", warning: "#f0b35b", danger: "#f27d72", accentDeep: "#f6a06b", successDeep: "#86e0b4", warningDeep: "#f4c27a", dangerDeep: "#f59a91" },
  fill: { primary: "#efeadd", primaryHover: "#d8d2c3", secondary: "#2f2d26", secondaryHover: "#3a372f", hover: "#26241e", pressed: "#2c2a23", accent: "#f08a4b", controlChecked: "#f08a4b", accentSubtle: "#3a251a", successSubtle: "#16301f", warningSubtle: "#35290f", dangerSubtle: "#3a1b18" },
  border: { subtle: "#2a2821", weak: "#34322a", default: "#444137", strong: "#efeadd", focus: "#f08a4b" },
  dataviz: { categorical: ["#1f9fb3", "#4f7bf0", "#2f9e6a", "#e0612f", "#9470de", "#b8921f"], other: "#7a7668", negative: "#f27d72", singleSeriesRest: "#46433a", areaAlpha: "33", bandAlpha: "55", blueTint: "#1d2a4d", blue5: "#6c93ff", sequential: ["#26241e", "#1f6f7b", "#3dbdd0"], diverging: ["#f2784a", "#26241e", "#6c93ff"] },
};
const FONT = `-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif`;
const MONO = `ui-monospace, "SFMono-Regular", Menlo, Consolas, "Noto Sans Mono CJK SC", monospace`;
const weight = { regular: 400, medium: 500, semibold: 600 };
const radius = { sm: 4, md: 8, lg: 12, xl: 16, full: 9999 };
const ts = (fontSize: string, lineHeight: string) => ({ fontSize, lineHeight, letterSpacing: "0" });
const font = { family: FONT, mono: MONO, heading1: ts("32px", "1.2"), heading2: ts("22px", "1.3"), heading3: ts("17px", "1.4"), body1: ts("16px", "1.65"), subtext: ts("14px", "1.55"), table: ts("14px", "1.5"), metric: ts("28px", "1.2"), body2: ts("15px", "1.6"), label: ts("12px", "1.4"), caption: ts("12px", "1.4"), code: ts("13px", "1.5") };

function themeFor(kind: "light" | "dark") {
  const p = kind === "dark" ? DARK : LIGHT;
  return { ...p, font, weight, radius, motion: { hover: "120ms", easing: "ease" }, chart: p.dataviz.categorical.slice(0, 4) };
}
const THEMES = { light: themeFor("light"), dark: themeFor("dark") };

function useThemeKind(): "light" | "dark" {
  const [k, setK] = useState<"light" | "dark">("light");
  useEffect(() => {
    const read = () => setK(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
    read();
    window.addEventListener("themechange", read);
    return () => window.removeEventListener("themechange", read);
  }, []);
  return k;
}
const ThemeCtx = createContext<"light" | "dark">("light");
export function useGrokTheme() {
  // Content files call this both inside and outside <Page>, so it reads the live theme itself.
  return THEMES[useThemeKind()];
}

/* ───────── helpers ───────── */
function rich(s: any): any {
  if (typeof s !== "string") return s;
  if (s.indexOf("`") < 0) return s;
  const parts = s.split(/(`[^`]+`)/g);
  return parts.map((p, i) => (p.startsWith("`") && p.endsWith("`") && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p));
}
const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(" ");
const SecDepth = createContext(0);

/* ───────── page ───────── */
export function Page(props: { title: string; summary?: string; width?: string; lang?: string; children?: ReactNode; [k: string]: any }) {
  const kind = useThemeKind();
  return (
    <ThemeCtx.Provider value={kind}>
      <article className={cx("page", "w-" + (props.width || "column"))} lang={props.lang}>
        <header className="page-head">
          <h1>{props.title}</h1>
          {props.summary ? <p className="page-summary">{rich(props.summary)}</p> : null}
        </header>
        <div className="page-body">{props.children}</div>
      </article>
    </ThemeCtx.Provider>
  );
}

export function Section(props: { heading?: string; id?: string; caption?: string; actions?: ReactNode; collapsible?: boolean; defaultOpen?: boolean; children?: ReactNode }) {
  const depth = useContext(SecDepth);
  const [open, setOpen] = useState(props.defaultOpen !== false);
  const H: any = depth === 0 ? "h2" : "h3";
  return (
    <SecDepth.Provider value={depth + 1}>
      <section className={cx("sec", depth > 0 && "sub")} id={props.id}>
        {props.heading ? (
          <div className="sec-head">
            <H onClick={props.collapsible ? () => setOpen(!open) : undefined} style={props.collapsible ? { cursor: "pointer" } : undefined}>{props.heading}</H>
            {props.actions}
          </div>
        ) : null}
        {props.caption ? <p className="sec-caption">{rich(props.caption)}</p> : null}
        {open ? <div className="sec-body">{props.children}</div> : null}
      </section>
    </SecDepth.Provider>
  );
}

export function Text(props: { children?: ReactNode }) {
  return <p className="text">{typeof props.children === "string" ? rich(props.children) : props.children}</p>;
}

export function Callout(props: { lead?: string; tone?: string; children?: ReactNode }) {
  return (
    <aside className={cx("callout", props.tone && "tone-" + props.tone)}>
      {props.lead ? <strong className="callout-lead">{props.lead}</strong> : null}
      <div className="callout-body">{typeof props.children === "string" ? rich(props.children) : props.children}</div>
    </aside>
  );
}

export function Rows(props: { rows: { lead?: string; title: string; detail?: string; meta?: string; status?: { label: string; tone?: string } }[] }) {
  return (
    <ol className="rows">
      {props.rows.map((r, i) => (
        <li key={i} className="row">
          {r.lead ? <span className="row-lead">{r.lead}</span> : null}
          <div className="row-main">
            <div className="row-title">{rich(r.title)}{r.status ? <span className={cx("pill", r.status.tone && "tone-" + r.status.tone)}>{r.status.label}</span> : null}</div>
            {r.detail ? <p className="row-detail">{rich(r.detail)}</p> : null}
            {r.meta ? <div className="row-meta">{r.meta}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function LinkCards(props: { links: { title: string; site?: string; date?: string; href: string; mark?: string }[]; numbered?: boolean }) {
  return (
    <ul className="links">
      {props.links.map((l, i) => (
        <li key={i}>
          <a href={l.href} target="_blank" rel="noopener noreferrer">
            {props.numbered ? <span className="link-n">{i + 1}</span> : l.mark ? <span className="link-n">{l.mark}</span> : null}
            <span className="link-main">
              <span className="link-title">{l.title}</span>
              {l.site || l.date ? <span className="link-meta">{[l.site, l.date].filter(Boolean).join(" · ")}</span> : null}
            </span>
            <span className="link-arrow" aria-hidden="true">↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function TableOfContents(props: { items: { label: string; id?: string; depth?: number }[]; title?: string }) {
  const go = (id?: string) => (e: React.MouseEvent) => {
    if (!id) return;
    const el = document.getElementById(id);
    if (el) { e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" }); history.replaceState(null, "", "#" + id); }
  };
  return (
    <nav className="toc" aria-label={props.title || "目录"}>
      <span className="toc-title">{props.title || "目录"}</span>
      <ul>
        {props.items.map((it, i) => (
          <li key={i} className={it.depth ? "d1" : ""}><a href={it.id ? "#" + it.id : undefined} onClick={go(it.id)}>{it.label}</a></li>
        ))}
      </ul>
    </nav>
  );
}

export function Metrics(props: { metrics: { value: string; label: string; detail?: string; tone?: string }[] }) {
  return (
    <div className="metrics">
      {props.metrics.map((m, i) => (
        <div key={i} className={cx("metric", m.tone && "tone-" + m.tone)}>
          <div className="metric-value">{m.value}</div>
          <div className="metric-label">{m.label}</div>
          {m.detail ? <div className="metric-detail">{rich(m.detail)}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Segmented<T extends string = string>(props: { options: (T | { value: T; label: string; count?: number })[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {props.options.map((o: any) => {
        const v: T = typeof o === "string" ? o : o.value;
        const label = typeof o === "string" ? o : o.label;
        const on = v === props.value;
        return (
          <button key={v} role="tab" aria-selected={on} className={cx("seg-btn", on && "on")} onClick={() => props.onChange(v)}>
            {label}{typeof o !== "string" && o.count != null ? <span className="seg-count">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Steps(props: { steps: { title: ReactNode; detail?: ReactNode }[] }) {
  return (
    <ol className="steps">
      {props.steps.map((s, i) => (
        <li key={i}>
          <span className="step-n">{i + 1}</span>
          <div>
            <div className="step-title">{rich(s.title)}</div>
            {s.detail ? <div className="step-detail">{rich(s.detail)}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Table(props: { columns: string[]; rows: any[][]; emphasis?: number; align?: string[] }) {
  const cellText = (c: any) => (c && typeof c === "object" && "text" in c ? c.text : c);
  const aligns = props.columns.map((_, ci) => {
    const a = props.align?.[ci];
    if (a === "end") return "end";
    if (a === "start") return "start";
    if (ci === 0) return "start";
    const vals = props.rows.map((r) => cellText(r[ci]));
    const numeric = vals.length > 0 && vals.every((v) => typeof v === "string" && v.length <= 16 && /^[~≈<>≤≥+\-−–]?\s?\d/.test(v));
    return numeric ? "end" : "start";
  });
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>{props.columns.map((c, i) => <th key={i} className={"a-" + aligns[i]}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {props.rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => {
                const isObj = c && typeof c === "object" && "text" in c && !React.isValidElement(c);
                const txt = isObj ? c.text : c;
                return (
                  <td key={ci} className={cx("a-" + aligns[ci], ci === 0 && "first", props.emphasis === ci && "emph", isObj && c.tone && "tone-" + c.tone)}>
                    {rich(txt)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BackToTop(props: { label?: string }) {
  return (
    <button className="to-top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
      ↑ {props.label || "回到顶部"}
    </button>
  );
}

/* ───────── diagram (self-contained layered layout) ───────── */
type DNode = { id: string; label: string; detail?: string; kind?: string; series?: number };
type DEdge = { from: string; to: string; label?: string; detail?: string; dashed?: boolean };

function charW(ch: string, size: number) {
  return /[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch) ? size : size * 0.56;
}
function wrap(s: string, size: number, maxW: number): string[] {
  const lines: string[] = []; let cur = ""; let w = 0;
  for (const ch of Array.from(s)) {
    const cw = charW(ch, size);
    if (w + cw > maxW && cur) { lines.push(cur); cur = ""; w = 0; }
    cur += ch; w += cw;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function Diagram(props: { nodes: DNode[]; edges: DEdge[]; direction?: "horizontal" | "vertical" }) {
  const theme = useGrokTheme();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const upd = () => setCw(el.clientWidth);
    upd();
    const ro = new ResizeObserver(upd); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { nodes, edges } = props;
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  // detect back edges via DFS
  const adj = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  edges.forEach((e) => adj.get(e.from)?.push(e.to));
  const state = new Map<string, number>(); const back = new Set<number>();
  const dfs = (u: string) => {
    state.set(u, 1);
    edges.forEach((e, ei) => {
      if (e.from !== u) return;
      const s = state.get(e.to) || 0;
      if (s === 1) back.add(ei); else if (s === 0) dfs(e.to);
    });
    state.set(u, 2);
  };
  nodes.forEach((n) => { if (!state.get(n.id)) dfs(n.id); });
  const fwd = edges.filter((_, i) => !back.has(i));
  const rank = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  for (let k = 0; k < nodes.length; k++) fwd.forEach((e) => { rank.set(e.to, Math.max(rank.get(e.to)!, rank.get(e.from)! + 1)); });
  const maxRank = Math.max(...Array.from(rank.values()));
  const byRank: string[][] = Array.from({ length: maxRank + 1 }, () => []);
  nodes.forEach((n) => byRank[rank.get(n.id)!].push(n.id));

  const NW = 150, GAPH = 64;
  const needH = (maxRank + 1) * NW + maxRank * GAPH;
  const wantH = (props.direction || "horizontal") === "horizontal";
  const horizontal = wantH && (cw === 0 || cw >= needH * 0.9);

  const maxPerRank = Math.max(...byRank.map((r) => r.length));
  const vBack = back.size ? 50 : 0;
  const W = horizontal ? NW : cw ? Math.max(112, Math.min(300, (cw - 28 - 28 - vBack - 14 * (maxPerRank - 1)) / maxPerRank)) : 220;
  const fs = 13, ds = 11;
  const nodeLines = new Map<string, { l: string[]; d: string[] }>();
  let H = 0;
  nodes.forEach((n) => {
    const l = wrap(n.label, fs, W - 20);
    const d = n.detail ? wrap(n.detail, ds, W - 20) : [];
    nodeLines.set(n.id, { l, d });
    H = Math.max(H, 20 + l.length * 17 + (d.length ? 4 + d.length * 15 : 0));
  });
  H = Math.max(H, 52);
  const GAPV = horizontal ? 28 : 54;
  const maxCount = Math.max(...byRank.map((r) => r.length));
  const pos = new Map<string, { x: number; y: number }>();
  const pad = 14;
  let totalW: number, totalH: number;
  const backRoom = back.size ? 46 : 0;
  if (horizontal) {
    totalW = pad * 2 + (maxRank + 1) * W + maxRank * GAPH;
    const colH = maxCount * H + (maxCount - 1) * GAPV;
    totalH = pad * 2 + colH + backRoom;
    byRank.forEach((ids, r) => {
      const h = ids.length * H + (ids.length - 1) * GAPV;
      ids.forEach((id, i) => pos.set(id, { x: pad + r * (W + GAPH), y: pad + (colH - h) / 2 + i * (H + GAPV) }));
    });
  } else {
    const rowW = maxCount * W + (maxCount - 1) * 14;
    totalW = pad * 2 + rowW + vBack;
    totalH = pad * 2 + (maxRank + 1) * H + maxRank * GAPV;
    byRank.forEach((ids, r) => {
      const w = ids.length * W + (ids.length - 1) * 14;
      ids.forEach((id, i) => pos.set(id, { x: pad + (rowW - w) / 2 + i * (W + 14), y: pad + r * (H + GAPV) }));
    });
  }
  const stroke = theme.text.tertiary;
  const edgePath = (e: DEdge, isBack: boolean) => {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    if (!a || !b) return null;
    let d = ""; let lx = 0, ly = 0;
    if (horizontal) {
      if (!isBack) {
        const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2, mx = (x1 + x2) / 2;
        d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 1},${y2}`; lx = mx; ly = (y1 + y2) / 2 - 6;
      } else {
        const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y + H, yy = Math.max(y1, y2) + 34;
        d = `M${x1},${y1} C${x1},${yy} ${x2},${yy} ${x2},${y2 + 1}`; lx = (x1 + x2) / 2; ly = yy - 4;
      }
    } else {
      if (!isBack) {
        const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y, my = (y1 + y2) / 2;
        d = `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2 - 1}`; lx = (x1 + x2) / 2 + 8; ly = my + 4;
      } else {
        const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x + W, y2 = b.y + H / 2, xx = Math.max(x1, x2) + 44;
        d = `M${x1},${y1} C${xx},${y1} ${xx},${y2} ${x2 + 1},${y2}`; lx = xx - 6; ly = (y1 + y2) / 2;
      }
    }
    return { d, lx, ly };
  };
  const fillFor = (k?: string) => (k === "decision" ? theme.fill.accentSubtle : k === "terminal" ? theme.fill.secondary : theme.bg.elevated);
  const strokeFor = (k?: string) => (k === "decision" ? theme.text.accent : k === "terminal" ? theme.border.strong : theme.border.default);
  const scale = cw && totalW > cw ? cw / totalW : 1;
  return (
    <div className="diagram" ref={wrapRef}>
      <svg viewBox={`0 0 ${totalW} ${totalH}`} width={Math.round(totalW * scale)} height={Math.round(totalH * scale)} role="img" aria-label="流程示意图" style={{ fontFamily: theme.font.family }}>
        <defs>
          <marker id="dg-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={stroke} />
          </marker>
        </defs>
        {edges.map((e, i) => {
          const p = edgePath(e, back.has(i)); if (!p) return null;
          return (
            <g key={"e" + i}>
              <path d={p.d} fill="none" stroke={stroke} strokeWidth={1.5} strokeDasharray={e.dashed || back.has(i) ? "5 4" : undefined} markerEnd="url(#dg-arr)" />
              {e.label ? <text x={p.lx} y={p.ly} fontSize={11} textAnchor={horizontal || back.has(i) ? "middle" : "start"} fill={theme.text.secondary} stroke={theme.bg.elevated} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{e.label}</text> : null}
            </g>
          );
        })}
        {nodes.map((n) => {
          const p = pos.get(n.id)!; const ln = nodeLines.get(n.id)!;
          const rx = n.kind === "terminal" ? H / 2 : 10;
          return (
            <g key={n.id}>
              <rect x={p.x} y={p.y} width={W} height={H} rx={rx} fill={fillFor(n.kind)} stroke={strokeFor(n.kind)} strokeWidth={n.kind === "decision" ? 1.8 : 1.2} />
              {ln.l.map((t, i) => (
                <text key={"l" + i} x={p.x + W / 2} y={p.y + 22 + i * 17} fontSize={fs} fontWeight={600} textAnchor="middle" fill={theme.text.primary}>{t}</text>
              ))}
              {ln.d.map((t, i) => (
                <text key={"d" + i} x={p.x + W / 2} y={p.y + 22 + ln.l.length * 17 + 2 + i * 15} fontSize={ds} textAnchor="middle" fill={theme.text.tertiary}>{t}</text>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────── extras (not used by current pages; keep future pages building) ───────── */
export function Grid(props: { columns?: number; children?: ReactNode; [k: string]: any }) {
  return <div className="grid" style={{ ["--cols" as any]: props.columns || 2 }}>{props.children}</div>;
}
export function Quote(props: { children?: ReactNode; cite?: string }) {
  return <blockquote className="quote">{props.children}{props.cite ? <cite>— {props.cite}</cite> : null}</blockquote>;
}
export function Divider() { return <hr className="divider" />; }
export function CodeBlock(props: { children: string; maxHeight?: number }) {
  return <pre className="code" style={props.maxHeight ? { maxHeight: props.maxHeight, overflow: "auto" } : undefined}><code>{props.children}</code></pre>;
}
export function Properties(props: { items: { label: string; value: ReactNode }[] }) {
  return <dl className="props">{props.items.map((p, i) => <Fragment key={i}><dt>{p.label}</dt><dd>{p.value}</dd></Fragment>)}</dl>;
}
export function Status(props: { tone?: string; children: ReactNode }) {
  return <span className={cx("pill", props.tone && "tone-" + props.tone)}>{props.children}</span>;
}
export function BulletList(props: { items?: any[]; marker?: string; children?: ReactNode }) {
  return <ul className="bullets">{(props.items || []).map((it, i) => <li key={i}>{rich(typeof it === "string" ? it : it.text)}</li>)}{props.children}</ul>;
}
export function NumberedList(props: { items: any[] }) {
  return <ol className="bullets num">{props.items.map((it, i) => <li key={i}>{rich(typeof it === "string" ? it : it.text)}</li>)}</ol>;
}
export function Checklist(props: { items: { text: string; done?: boolean; meta?: string }[] }) {
  return <ul className="checklist">{props.items.map((it, i) => <li key={i} className={it.done ? "done" : ""}><span>{it.done ? "✓" : "○"}</span>{it.text}{it.meta ? <em>{it.meta}</em> : null}</li>)}</ul>;
}
export function Button(props: { label: string; onClick: () => void; variant?: string; disabled?: boolean }) {
  return <button className={cx("btn", props.variant === "primary" && "primary")} onClick={props.onClick} disabled={props.disabled}>{props.label}</button>;
}
export function Toggle(props: { label?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="toggle"><input type="checkbox" checked={props.value} onChange={(e) => props.onChange(e.target.checked)} /> {props.label}</label>;
}
export function Select(props: { label?: string; options: any[]; value: string; onChange: (v: string) => void }) {
  return <label className="select">{props.label} <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>{props.options.map((o) => { const v = typeof o === "string" ? o : o.value; return <option key={v} value={v}>{typeof o === "string" ? o : o.label}</option>; })}</select></label>;
}
export function Input(props: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return <label className="select">{props.label} <input type={props.type || "text"} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} /></label>;
}
export function Bars(props: { bars: { label: string; value: number; display: string; meta?: string }[]; emphasis?: number | "none" }) {
  const theme = useGrokTheme();
  const max = Math.max(...props.bars.map((b) => b.value), 1);
  return (
    <div className="bars">
      {props.bars.map((b, i) => (
        <div key={i} className="bar-row">
          <span className="bar-label">{b.label}</span>
          <span className="bar-track"><span className="bar-fill" style={{ width: (b.value / max) * 100 + "%", background: props.emphasis === i || props.emphasis == null ? theme.dataviz.categorical[0] : theme.dataviz.singleSeriesRest }} /></span>
          <span className="bar-val">{b.display}</span>
        </div>
      ))}
    </div>
  );
}

export function ProsCons(props: { prosHeading?: string; consHeading?: string; pros: ReactNode[]; cons: ReactNode[] }) {
  const col = (heading: string | undefined, items: ReactNode[], kind: string) => (
    <div className={"proscons-col " + kind}>
      {heading ? <h4 className="proscons-head">{heading}</h4> : null}
      <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
  return (
    <div className="proscons">
      {col(props.prosHeading || "优点", props.pros || [], "pros")}
      {col(props.consHeading || "缺点", props.cons || [], "cons")}
    </div>
  );
}
