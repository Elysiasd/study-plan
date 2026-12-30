#!/usr/bin/env node
import assert from "node:assert/strict";
import { skills } from "../school/infra-skills.mjs";
import { skills as existingSkills } from "../school/skills.mjs";
import { questionFor, valid } from "../school/session.mjs";

// 独立核对技能与学习日，不从正在调整的学习计划推导期望值。
const topics = new Map([
  ["query-intent", [23, "语义主体", "结构化过滤"]],
  ["query-plan", [24, "查询计划", "歧义"]],
  ["query-time", [25, "半开时间区间"]],
  ["vector-cosine", [28, "余弦", "内积"]],
  ["vector-topk", [29, "精确", "Top-K"]],
  ["vector-filter", [30, "过滤", "检索"]],
  ["index-hnsw", [35, "HNSW", "图检索"]],
  ["index-ivf", [36, "IVF", "倒排分桶"]],
  ["eval-recall", [42, "过滤真值", "Recall@K"]],
  ["storage-cache", [49, "页缓存", "I/O"]],
  ["gpu-roofline", [56, "Roofline", "带宽", "算力"]],
  ["train-input", [63, "数据流水线"]],
  ["infer-phases", [70, "prefill", "decode"]],
  ["infer-kv", [71, "KV", "缓存容量"]],
]);

const ids = new Set();
const prompts = new Set();
const days = new Set();

function text(value, label) {
  assert(typeof value === "string" && value.trim(), `${label} 应为非空字符串`);
  return value.trim().replace(/\s+/g, " ");
}

function checkId(id, label) {
  assert.match(id, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, `${label} 的 ID 应为英文 slug`);
  assert(!ids.has(id), `${label} 的 ID 与其他技能或题目重复：${id}`);
  ids.add(id);
}

// 新旧技能可在同一天学习，但技能、练习、验收共享同一 ID 空间。
for (const skill of existingSkills) {
  checkId(skill.id, "原技能");
  for (const question of [...skill.questions, skill.assessment]) {
    checkId(question.id, skill.id);
    prompts.add(text(question.prompt, question.id));
  }
}

function checkQuestion(question, label) {
  assert(question && typeof question === "object" && !Array.isArray(question), `${label} 应为题目对象`);
  const { id, prompt, options, answer, explanation } = question;
  checkId(id, label);
  const stem = text(prompt, `${id}.prompt`);
  assert(!prompts.has(stem), `${id} 与其他题目的题干重复`);
  prompts.add(stem);
  assert(Array.isArray(options) && [3, 4].includes(options.length), `${id} 需有 3 或 4 个选项`);
  const choices = Array.from(options, (option, j) => text(option, `${id}.options[${j}]`));
  assert.equal(new Set(choices).size, choices.length, `${id} 选项重复`);
  assert(Number.isInteger(answer) && answer >= 0 && answer < options.length,
    `${id}.answer 应为 0 到 ${options.length - 1} 的整数`);
  text(explanation, `${id}.explanation`);
}

// 只用内存中的虚构记录，验证真实轮题与判题入口，不打开学习日志。
function checkIsolation(skill) {
  const { id, questions: [first, second], assessment } = skill;
  const history = [];
  for (const q of [first, second, first]) {
    assert.equal(questionFor(skill, history), q, `${id} 日常练习应只轮换两题`);
    history.push({ skillId: id, questionId: q.id });
  }
  for (const q of [first, second, assessment]) {
    const attempt = {
      skillId: id, questionId: q.id, date: "2026-01-01", choice: q.answer, correct: true,
    };
    assert.equal(valid(attempt, skills), q !== assessment, `${q.id} 日常练习归类错误`);
    assert.equal(valid({ ...attempt, kind: "assessment" }, skills), q === assessment,
      `${q.id} 独立验收归类错误`);
  }
}

assert(Array.isArray(skills), "skills 应为数组");
assert.equal(skills.length, topics.size, "技能数不符");
for (const [i, skill] of skills.entries()) {
  assert(skill && typeof skill === "object" && !Array.isArray(skill), `skills[${i}] 应为技能对象`);
  const { id, day, title, questions, assessment } = skill;
  checkId(id, `skills[${i}]`);
  assert(topics.has(id), `未知技能：${id}`);
  const [expectedDay, ...keywords] = topics.get(id);
  assert.equal(day, expectedDay, `${id} 应在第 ${expectedDay} 天`);
  assert(!days.has(day), `新题库第 ${day} 天有多个技能`);
  days.add(day);
  const heading = text(title, `${id}.title`);
  for (const keyword of keywords) assert(heading.includes(keyword), `${id} 标题缺少 ${keyword}`);
  assert(Array.isArray(questions) && questions.length === 2, `${id} 需有两道练习`);
  for (const [j, question] of questions.entries()) checkQuestion(question, `${id}.questions[${j}]`);
  checkQuestion(assessment, `${id}.assessment`);
  checkIsolation(skill);
}
console.log(`OK AI 基础设施：${skills.length} 项技能，${skills.length * 2} 道练习，${skills.length} 道独立验收；日期、关键词、结构、答案下标、练习/验收隔离通过；新旧题库 ${ids.size} 个 ID 无冲突`);
