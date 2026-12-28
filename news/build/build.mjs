// Build the news editions that live inside the study-plan site.
//   node news/build/build.mjs
// news/content/<daily|weekly>-YYYY-MM-DD.tsx (original Canvas sources)
//   -> news/editions/<id>.html (+ news/editions/index.html redirect), news/assets/js/*, data/news.json
// Adapted from the daily-news site build: same kit (news/build/kit.tsx), but pages use the study-plan
// notebook header/tabs and follow the study site's theme key "studyplan.theme".
import { build } from "esbuild";
import "../../assets/terms.js";
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const NEWS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(NEWS, "..");
const P = (...a) => path.join(NEWS, ...a);
const require = createRequire(import.meta.url);
const TMP = P("build", ".tmp");

/* ── 1. discover editions ── */
const files = fs.readdirSync(P("content")).filter((f) => /^(daily|weekly)-\d{4}-\d{2}-\d{2}\.(tsx|json)$/.test(f));
const editions = files.map((f) => {
  const id = f.replace(/\.(tsx|json)$/, "");
  const [kind, date] = [id.split("-")[0], id.slice(id.indexOf("-") + 1)];
  const src = fs.readFileSync(P("content", f), "utf8");
  if (f.endsWith('.json')) {
    const {title,summary,learn,stories,lesson,review,updatedAt} = JSON.parse(src);
    const end = kind === 'weekly' ? addDays(date,6) : date;
    const earliest = kind === 'weekly' ? date : addDays(date,-1);
    if (kind === 'daily' && date > '2026-12-21' && !updatedAt) throw Error(`Missing Beijing update time: ${f}`);
    if (updatedAt && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+08:00$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt)) || updatedAt.slice(0,10)<date)) throw Error(`Invalid update time: ${f}`);
    if (new Set(stories.map(s=>s.url)).size!==stories.length) throw Error(`Duplicate story URL: ${f}`);
    if (addDays(date,0)!==date || !title || !summary || !stories?.length || !lesson?.examples?.length ||
        (kind==='weekly' ? (new Date(date).getUTCDay()!==1 || review?.length!==7) : !learn) ||
        ![...stories,lesson,...stories.map(s=>s.related).filter(Boolean)].every(x=>new URL(x.url).protocol==='https:') ||
        stories.some(x=>!x.source || !x.text || !x.title || !x.date || x.date<earliest || x.date>end || addDays(x.date,0)!==x.date)) throw Error(`Invalid edition: ${f}`);
    return {id,kind,date,title,summary,learn,updatedAt,file:f,href:`news/editions/${id}.html`};
  }
  const title = (src.match(/<Page[\s\S]*?\btitle="([^"]+)"/) || [])[1] || id;
  const summary = (src.match(/<Page[\s\S]*?\bsummary="([^"]+)"/) || [])[1] || "";
  const learn = (src.match(/label: "AI 每日一学：([^"]+)"/) || [])[1] || "";
  return { id, kind, date, title, summary, learn, file: f, href: `news/editions/${id}.html` };
}).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.kind < b.kind ? -1 : 1));
const ids = new Set(editions.map(e=>e.id));
if (ids.size !== editions.length) throw Error('Duplicate edition id');
for (const e of editions.filter(e=>e.file.endsWith('.json'))) {
  for (const entry of JSON.parse(fs.readFileSync(P('content',e.file))).review || []) {
    if (!ids.has(entry.id)) throw Error(`Unknown edition: ${entry.id}`);
  }
}
if (!editions.length) throw new Error("no news/content/*.tsx editions found");
const dailies = editions.filter((e) => e.kind === "daily");
const weeklies = editions.filter((e) => e.kind === "weekly");

/* ── 2. bundle ── */
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.rmSync(P("assets", "js"), { recursive: true, force: true });
const common = {
  absWorkingDir: ROOT,
  bundle: true, jsx: "automatic", jsxImportSource:"study", loader: { ".tsx": "tsx" }, logLevel: "warning",
  alias: { "study/jsx-runtime": P("build","terms-runtime.js"), "grok/canvas": P("build", "kit.tsx") },
  define: { "process.env.NODE_ENV": '"production"' },
  nodePaths: [P("node_modules")],
};
// JSON editions use one shared React template; legacy TSX editions remain unchanged.
for (const e of editions) {
  e.entry = P('content',e.file);
  if (!e.file.endsWith('.json')) continue;
  e.entry = path.join(TMP,`${e.id}.tsx`);
  fs.writeFileSync(e.entry,`import Brief from '../Brief';import issue from '../../content/${e.file}';
    export default function Edition(){return <Brief issue={issue}/>}`);
}
const entries = {};
for (const e of editions) {
  const f = path.join(TMP, `client-${e.id}.tsx`);
  fs.writeFileSync(f, `import { hydrateRoot } from "react-dom/client";
import C from ${JSON.stringify(e.entry)};
hydrateRoot(document.getElementById("root")!, <C />);\n`);
  entries[e.id] = f;
}
await build({ ...common, entryPoints: entries, outdir: P("assets", "js"), format: "esm", splitting: true, minify: true, target: "es2020", chunkNames: "chunk-[hash]" });

const ssrEntry = path.join(TMP, "ssr.tsx");
fs.writeFileSync(ssrEntry, `import { renderToString } from "react-dom/server";
${editions.map((e, i) => `import C${i} from ${JSON.stringify(e.entry)};`).join("\n")}
const map: Record<string, any> = { ${editions.map((e, i) => `${JSON.stringify(e.id)}: C${i}`).join(", ")} };
export function render(id: string) { const C = map[id]; return renderToString(<C />); }\n`);
await build({ ...common, entryPoints: [ssrEntry], outfile: path.join(TMP, "ssr.cjs"), format: "cjs", platform: "node" });
const ssr = require(path.join(TMP, "ssr.cjs"));

/* ── 3. html ── */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kindLabel = (k) => (k === "weekly" ? "周报" : "日报");

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
function weekRange(date) {
  const end = addDays(date, 6);
  return `${+date.slice(5, 7)}月${+date.slice(8, 10)}日–${+end.slice(5, 7)}月${+end.slice(8, 10)}日`;
}

// Theme: follow the study site (key "studyplan.theme", else system). Never writes localStorage.
const THEME_BOOT = `<script>(function(){var d=document.documentElement,t=null;try{t=localStorage.getItem("studyplan.theme")}catch(e){}if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.setAttribute("data-theme",t);if(window.self!==window.top)d.classList.add("embed");})()</script>`;
const THEME_JS = `(function(){
function cur(){return document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light"}
function set(t){if(t===cur())return;document.documentElement.setAttribute("data-theme",t);window.dispatchEvent(new Event("themechange"))}
var btn=document.getElementById("theme-btn");
if(btn)btn.addEventListener("click",function(){var n=cur()==="dark"?"light":"dark";document.documentElement.setAttribute("data-theme",n);try{localStorage.setItem("studyplan.theme",n)}catch(e){}window.dispatchEvent(new Event("themechange"))});
window.addEventListener("storage",function(e){if(e.key==="studyplan.theme"&&(e.newValue==="dark"||e.newValue==="light"))set(e.newValue)});
if(window.matchMedia)matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(e){var t=null;try{t=localStorage.getItem("studyplan.theme")}catch(x){}if(t!=="dark"&&t!=="light")set(e.matches?"dark":"light")});
})();`;

const ICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E📚%3C/text%3E%3C/svg%3E`;
const THEME_BTN = `<button id="theme-btn" type="button" aria-label="切换浅色 / 深色" title="切换浅色 / 深色"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.75a7.25 7.25 0 0 1 0 14.5z" fill="currentColor"/></svg></button>`;

function mast() {
  return `<header class="mast sp-mast">
  <div class="mast-in">
    <a class="brand sp-brand" href="../../index.html#today">学习计划</a>
    <nav class="tabs" aria-label="页面导航">
      <a href="../../index.html#today">今天</a>
      <a href="../../index.html#checkin">打卡</a>
      <a href="../../index.html#seq">90 天</a>
      <a href="../../index.html#p0">八股</a>
      <a href="../../index.html#gloss">名词</a>
      <a href="../../index.html#news" class="on" aria-current="page">资讯</a>
    </nav>
    ${THEME_BTN}
  </div>
</header>`;
}

function shell({ title, desc, body, script }) {
  return `<!DOCTYPE html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="description" content="${esc(desc)}">
<title>${esc(title)}</title>
${THEME_BOOT}
<link rel="icon" href="${ICON}">
<link rel="stylesheet" href="../assets/style.css">
<link rel="stylesheet" href="../assets/news.css">
<link rel="stylesheet" href="../../assets/lookup.css?v=2">
</head>
<body class="news-edition">
${mast()}
${body}
<footer class="foot sp-foot">
  <div class="foot-in">
    <p>内容由 AI 辅助整理，条目均附来源链接，请以原始来源为准。图示中的数字标注「示意」者为说明用估算，不代表实测。</p>
    <p class="foot-m">时区 Asia/Shanghai（UTC+8）· <a href="../../index.html#news">返回资讯列表</a></p>
  </div>
</footer>
<script>${THEME_JS}</script>
<script src="../../assets/terms.js?v=11"></script>
<script src="../../assets/lookup.js?v=1"></script>
${script || ""}
</body>
</html>`;
}

fs.mkdirSync(P("editions"), { recursive: true });
for (const f of fs.readdirSync(P("editions"))) if (f.endsWith(".html")) fs.unlinkSync(P("editions", f));

function editionPage(e) {
  const html = ssr.render(e.id);
  const version = "?v=" + createHash("sha256").update(fs.readFileSync(P("assets", "js", `${e.id}.js`))).digest("hex").slice(0,12);
  const same = editions.filter((x) => x.kind === e.kind);
  const i = same.findIndex((x) => x.id === e.id);
  const newer = same[i - 1], older = same[i + 1];
  const link = (x, label, cls) => `<a class="pn-a${cls}" href="${x.id}.html"><span>${label}</span><b>${esc(x.title)}</b></a>`;
  const nav = `<nav class="pn" aria-label="上一期/下一期">
  ${older ? link(older, `← 上一期${kindLabel(e.kind)}`, "") : "<span></span>"}
  ${newer ? link(newer, `下一期${kindLabel(e.kind)} →`, " r") : "<span></span>"}
</nav>`;
  const top = `<div class="news-bar"><div class="news-bar-in"><a class="news-back" href="../../index.html#news">← 资讯列表</a><span class="badge ${e.kind}">${kindLabel(e.kind)}</span>${e.kind === "weekly" ? `<span class="news-bar-d">${weekRange(e.date)}</span>` : ""}${e === dailies[0] ? '<span class="badge new">最新日报</span>' : ""}${e === weeklies[0] ? '<span class="badge new">最新周报</span>' : ""}<span class="news-bar-sp"></span><a class="news-open" href="${e.id}.html" target="_blank" rel="noopener">单独打开 ↗</a></div></div>`;
  return shell({
    title: `${e.title} · 学习计划`, desc: e.summary,
    body: `${top}<main class="wrap news-wrap"><div id="root">${html}</div>${nav}</main><noscript><p class="wrap">交互图示与筛选需要启用 JavaScript；正文已可阅读。</p></noscript>`,
    script: `<script type="module" src="../assets/js/${e.id}.js${version}"></script>`,
  });
}
for (const e of editions) fs.writeFileSync(P("editions", `${e.id}.html`), editionPage(e));

// The archive lives in the study site's 「资讯」 tab; keep a redirect for anyone opening the folder.
fs.writeFileSync(P("editions", "index.html"), `<!DOCTYPE html>
<html lang="zh-Hans"><head><meta charset="utf-8"><title>资讯 · 学习计划</title>
<meta http-equiv="refresh" content="0; url=../../index.html#news"><link rel="canonical" href="../../index.html#news">
<script>location.replace("../../index.html#news")</script></head>
<body><p><a href="../../index.html#news">前往学习计划 · 资讯</a></p></body></html>
`);

// manifest read by the 「资讯」 tab and the 「今天」 page
const manifest = {
  editions: editions.map(({ id, kind, date, title, summary, learn, href, updatedAt }) => ({ id, kind, date, title, summary, learn, href, updatedAt })),
};
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data", "news.json"), JSON.stringify(manifest, null, 1) + "\n");
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`built ${editions.length} editions (${dailies.length} daily, ${weeklies.length} weekly); latest daily = ${dailies[0] && dailies[0].id}, latest weekly = ${weeklies[0] && weeklies[0].id}`);
