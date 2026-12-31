// Offline checks for generated pages, archive continuity and registered lessons.
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import "./verify-plan.mjs";
import "./verify-curriculum.mjs";
import "./verify-infra-skills.mjs";
import "../assets/terms.js";
const terms = globalThis.StudyTerms;
const matched = (text) => {
  const found = [];
  terms.split(text, (entry) => found.push(entry.term));
  return found;
};
for (const entry of terms.entries) {
  assert.ok(entry.plain && entry.full && entry.example, entry.term);
  if (entry.url) assert.equal(new URL(entry.url).protocol, "https:");
  for (const name of entry.aliases.split(",")) {
    assert.equal(terms.lookup(name), entry, `ambiguous term: ${name}`);
    assert.deepEqual(matched(name), [entry.term], `unmatched alias: ${name}`);
  }
}
assert.deepEqual(
  matched("HTTP/2、KV  Cache、B+树、ReAct、React、SELECT、Golang、BootAgent"),
  ["HTTP/2", "KV Cache", "B+ 树", "ReAct", "Go"],
);
assert.deepEqual(matched("量化入门、量化、5 bp、CVD、K 线"), ["量化研究", "量化", "基点", "CVD", "K 线"]);
assert.deepEqual(matched("随 k 线性增长、防止损害"), []);
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const read = (file) => fs.readFileSync(file, "utf8");
const termsSrc = read('index.html').match(/assets\/terms\.js\?v=[\w.-]+/)?.[0];
assert.ok(termsSrc && read('news/build/build.mjs').includes(termsSrc), '词库版本与资讯模板不一致');
const { editions } = JSON.parse(read("data/news.json"));
const { days } = JSON.parse(read("data/plan.json"));
const cutoff = process.argv[2]; // optional Beijing date, require coverage through that day
const byId = new Set(editions.map((e) => e.id));
assert.equal(byId.size, editions.length, "duplicate issue");
for (const e of editions) {
  const html = read(e.href);
  assert.ok(html.includes(`../assets/js/${e.id}.js`), e.id);
  assert.ok(
    html.includes("assets/lookup.js") && html.includes(termsSrc + '"'),
    e.id,
  );
  if (e.learn)
    assert.ok(matched(e.learn).length, `Add a term for ${e.learn} (${e.id})`);
  for (const [, name] of html.matchAll(/data-term="([^"]+)"/g))
    assert.ok(terms.lookup(name), name);
  assert.ok(fs.statSync(`news/assets/js/${e.id}.js`).size > 0);
  assert.ok(e.title && e.summary && (e.kind === "weekly" || e.learn), e.id);
  const source = ["json", "tsx"].filter((ext) =>
    fs.existsSync(`news/content/${e.id}.${ext}`),
  );
  assert.equal(source.length, 1, e.id);
}
for (const kind of ["daily", "weekly"]) {
  const list = editions.filter((e) => e.kind === kind);
  const stride = (kind === "weekly" ? 7 : 1) * 86400000;
  const last = cutoff
    ? Date.parse(cutoff) - (kind === "weekly" ? stride : 0)
    : Date.parse(list[0].date);
  assert.ok(Number.isFinite(last), "invalid cutoff date");
  for (let t = Date.parse(list.at(-1).date); t <= last; t += stride) {
    const id = kind + "-" + new Date(t).toISOString().slice(0, 10);
    assert.ok(byId.has(id), "missing " + id);
  }
}
const ctx = vm.createContext({});
ctx.window = ctx;
for (const file of read("index.html").matchAll(
  /<script src="(assets\/(?:anim[^"?]*|learn)\.js)/g,
)) {
  vm.runInContext(read(file[1]), ctx, { filename: file[1] });
}
const { LEARN, SA } = ctx;
for (const d of days.filter((d) => d.type === "study")) {
  assert.ok(matched(d.bagu).length, `No term for day ${d.n}`);
  const lesson = LEARN.days[d.lessonId],
    algo = LEARN.algos[d.algo.id];
  // The archived backend series is frozen; only its existing lessons have animations.
  if (cutoff && d.date <= cutoff && d.lessonId <= 26)
    assert.ok(lesson?.bagu && lesson.micro && algo, "missing lesson " + d.n);
  for (const node of [...(lesson?.bagu.points || []), lesson?.micro, algo]) {
    for (const id of [node?.anim].flat().filter(Boolean))
      assert.ok(SA.has(id), "unknown animation " + id);
  }
}
for (const id of Object.keys(SA.reg)) assert.ok(SA.frames(id).length, id);
console.log(
  "OK",
  editions.length,
  "editions;",
  Object.keys(SA.reg).length,
  "animations;",
  terms.entries.length,
  "terms",
);
