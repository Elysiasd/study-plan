#!/usr/bin/env node
// 从计划页（Canvas）源码生成 data/plan.json。
// 用法：node scripts/extract-plan.mjs <canvas源码文件> [输出文件，默认 data/plan.json]
// 题号 → leetcode.cn 链接用 data/lc-slugs.json 查表；新出现的题号会报错，需要先补进去。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , src, outArg] = process.argv;
if (!src) { console.error("usage: extract-plan.mjs <canvas-source> [out.json]"); process.exit(2); }
const out = outArg || path.join(root, "data/plan.json");
const text = fs.readFileSync(src, "utf8");

function arr(name) {
  const re = new RegExp(`const ${name}(?::[^=]+)? = (\\[[\\s\\S]*?\\n\\]);`);
  const m = text.match(re);
  if (!m) throw new Error(`找不到 ${name}`);
  return (0, eval)("(" + m[1] + ")");
}
const LEARN = arr("LEARN"), SUN = arr("SUN"), THEMES = arr("THEMES"), GLOSS = arr("GLOSS"), P1 = arr("P1LATER");
const CYCLE = +text.match(/const CYCLE = (\d+)/)[1];
const [, Y, Mo, D] = text.match(/const BASE = Date\.UTC\((\d+), (\d+), (\d+)\)/).map(Number);
const BASE = Date.UTC(Y, Mo, D);
const slugs = JSON.parse(fs.readFileSync(path.join(root, "data/lc-slugs.json"), "utf8"));

const WD = ["日", "一", "二", "三", "四", "五", "六"];
const p2 = (x) => String(x).padStart(2, "0");
const isoOf = (n) => { const t = new Date(BASE + (n - 1) * 86400000); return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`; };
const wdOf = (n) => new Date(BASE + (n - 1) * 86400000).getUTCDay();
const isSun = (seq) => seq % 7 === 6;
const sundaysBefore = (seq) => (seq < 6 ? 0 : Math.floor((seq - 7) / 7) + 1);
const learnIndex = (seq) => seq - 1 - sundaysBefore(seq);

function parseAlgo(raw) {
  const m = raw.match(/^(\d+) (.+?)(?:（(限时重写|重做)）)?$/);
  if (!m) throw new Error("无法解析算法题: " + raw);
  const [, id, title, tag] = m;
  const q = slugs[id];
  if (!q) throw new Error(`data/lc-slugs.json 缺少题号 ${id}（${title}）`);
  return {
    id, title: q.title || title, slug: q.slug, url: `https://leetcode.cn/problems/${q.slug}/`,
    kind: tag === "限时重写" ? "redo" : tag === "重做" ? "again" : "new",
    solved: !!q.solved, diff: q.diff, raw,
  };
}

const days = [];
for (let n = 1; n <= CYCLE; n++) {
  const seq = n, d = { n, date: isoOf(n), weekday: wdOf(n), wd: "周" + WD[wdOf(n)], week: Math.floor(n / 7) + 1 };
  if (isSun(seq)) {
    Object.assign(d, { type: "sun", mod: "周日复盘", sun: SUN[Math.floor((seq - 6) / 7)], minutes: 10 });
  } else {
    const L = LEARN[learnIndex(seq)];
    Object.assign(d, { type: "study", mod: L.mod, review: !L.mod.startsWith("复习") ? false : true, bagu: L.bagu, algo: parseAlgo(L.algo), micro: L.micro, minutes: 45 });
    d.reviewMod = d.review; delete d.review;
  }
  days.push(d);
}
// “复习昨天”的文案（与计划页一致）
days.forEach((d, i) => {
  if (d.n === 1) { d.reviewText = "第一天：先花 5 分钟看懂本页的打卡规则和最小完成标准。"; return; }
  const p = days[i - 1];
  d.reviewText = p.type === "sun" ? `复习昨天的周日复盘要点：${p.sun}` : `复习昨天：${p.bagu} · ${p.algo.raw}`;
});
const learnDays = days.filter((d) => d.type === "study");
const themes = THEMES.map((t) => ({ name: t.name, from: learnDays[t.from].n, to: learnDays[t.to].n }));
const plan = {
  title: "面试学习习惯计划（抓重点 · 每天 45 分钟）",
  start: isoOf(1), cycle: CYCLE, tz: "Asia/Shanghai",
  minutes: { study: 45, sun: 10, min: 15 },
  stats: {
    days: days.length, studyDays: learnDays.length, sundays: days.length - learnDays.length,
    p0: learnDays.filter((d) => !d.mod.startsWith("复习")).length,
    algoNew: learnDays.filter((d) => d.algo.kind === "new").length,
    algoRedo: learnDays.filter((d) => d.algo.kind === "redo").length,
    algoAgain: learnDays.filter((d) => d.algo.kind === "again").length,
  },
  themes, days,
  glossary: GLOSS.map(([term, plain, where]) => ({ term, plain, where })),
  later: P1.map(([mod, items]) => ({ mod, items })),
};
fs.writeFileSync(out, JSON.stringify(plan, null, 1) + "\n");
console.log("wrote", out, JSON.stringify(plan.stats));
