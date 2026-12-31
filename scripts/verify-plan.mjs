#!/usr/bin/env node
// 校验 data/plan.json：90 天、日期连续、星期正确、周日规则、链接有效格式
import fs from "node:fs";
const p = JSON.parse(fs.readFileSync(new URL("../data/plan.json", import.meta.url)));
const fail = (m) => { console.error("FAIL:", m); process.exitCode = 1; };
if (p.days.length !== 90) fail("天数 " + p.days.length);
if (p.start !== '2026-12-31') fail('新起点');
const lessons=p.days.filter(d=>d.type==='study').map(d=>d.lessonId);
if (lessons.length!==77 || lessons.some((id,i)=>id!==i+1+Math.floor((i+1)/6))) fail('归档课号顺序');
const WD = ["日", "一", "二", "三", "四", "五", "六"];
p.days.forEach((d, i) => {
  const t = new Date(Date.parse(p.start) + i * 86400000);
  const iso = t.toISOString().slice(0, 10);
  if (d.week !== Math.floor((i+3)/7)+1) fail("周次 "+d.n);
  if (d.n !== i + 1) fail("n " + d.n);
  if (d.date !== iso) fail(`日期 ${d.n}: ${d.date} != ${iso}`);
  if (d.weekday !== t.getUTCDay() || d.wd !== "周" + WD[t.getUTCDay()]) fail("星期 " + d.n);
  if ((d.type === "sun") !== (d.weekday === 0)) fail("周日类型 " + d.n);
  if (d.type === "study") {
    if (!/^https:\/\/leetcode\.cn\/problems\/[a-z0-9-]+\/$/.test(d.algo.url)) fail("链接 " + d.n);
    if (!d.bagu || !d.micro || !d.reviewText) fail("缺字段 " + d.n);
  } else if (!d.sun) fail("缺周日文案 " + d.n);
});
console.log("OK shared calendar / backend archive", p.days.length, "days;", p.days[0].date, p.days[0].wd, "→", p.days[89].date, p.days[89].wd, JSON.stringify(p.stats));
