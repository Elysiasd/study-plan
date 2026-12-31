#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { skills } from "../school/skills.mjs";

const plan = JSON.parse(readFileSync(new URL("../data/plan.json", import.meta.url), "utf8"));
// 关键词同时出现在计划八股和技能标题中，防止同一模块内错配日期。
const topics = new Map([
  [21, "channel"],
  [22, "GC"],
  [23, "context"],
  [24, "GIL"],
  [25, "asyncio"],
  [26, "to_thread"],
  [28, "Node"], [29, "Stream"], [30, "Promise"],
  [31, "namespace"], [32, "出网"], [33, "限流"],
]);

const days = new Set();
const ids = new Set();
const prompts = new Set();

function text(value, label) {
  assert(typeof value === "string" && value.trim(), `${label} 应为非空字符串`);
  return value.trim();
}

function checkId(id, label) {
  assert.match(id, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, `${label} 的 id 应为英文 slug`);
  assert(!ids.has(id), `${label} 的 id 重复：${id}`);
  ids.add(id);
}

assert(Array.isArray(skills), "skills 应为数组");
for (const [index, skill] of skills.entries()) {
  assert(skill && typeof skill === "object" && !Array.isArray(skill), `skills[${index}] 应为对象`);
  const { id, day, title, questions } = skill;
  checkId(id, `skills[${index}]`);
  assert(Number.isInteger(day) && topics.has(day), `${id} 的 day 应为 21–33 的整数`);
  assert(!days.has(day), `第 ${day} 天有多个技能`);
  days.add(day);

  const matches = plan.days.filter(d => d.lessonId === day);
  assert.equal(matches.length, 1, `计划中第 ${day} 天应恰好出现一次`);
  const [entry] = matches;
  const keyword = topics.get(day);
  assert.equal(entry.type, "study", `第 ${day} 天不是学习日`);
  assert(text(entry.bagu, `第 ${day} 天八股`).includes(keyword), `第 ${day} 天八股缺少 ${keyword}`);
  assert(text(title, `${id}.title`).includes(keyword), `${id} 标题缺少第 ${day} 天关键词 ${keyword}`);
  assert(Array.isArray(questions) && questions.length === 2, `${id} 需有首测和变式各一题`);

  for (const [i, question] of [...questions, skill.assessment].entries()) {
    const label = `${id}.questions[${i}]`;
    assert(question && typeof question === "object" && !Array.isArray(question), `${label} 应为对象`);
    const { id: qid, prompt, options, answer, explanation } = question;
    checkId(qid, label);
    const stem = text(prompt, `${qid}.prompt`);
    assert(!prompts.has(stem), `${qid} 题干重复`);
    prompts.add(stem);
    assert(Array.isArray(options) && [3, 4].includes(options.length), `${qid} 需有 3 或 4 个选项`);
    const choices = Array.from(options, (option, j) => text(option, `${qid}.options[${j}]`));
    assert.equal(new Set(choices).size, options.length, `${qid} 选项重复`);
    assert(Number.isInteger(answer) && answer >= 0 && answer < options.length,
      `${qid}.answer 应为 0 到 ${options.length - 1} 的整数`);
    text(explanation, `${qid}.explanation`);
  }
}
for (const day of topics.keys()) assert(days.has(day), `缺少第 ${day} 天的技能`);
console.log(`OK 第 21–33 天：${skills.length} 个技能，${prompts.size - skills.length} 道练习，${skills.length} 道独立验收题`);
