import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyPlan } from "../school/daily.mjs";

const skill = (id, day) => Object.freeze({ id, day, title: `技能 ${id}`, questions: [] });
const a = skill("a", 21);
const b = skill("b", 22);
const c = skill("c", 23);
const d = skill("d", 24);
const skills = Object.freeze([d, b, a, c]);
const attempt = (skillId, date, correct = true, questionId = 1) =>
  Object.freeze({ skillId, questionId, date, correct });
const today = "2026-12-31";

test("按北京日历日限额：只有周日为 1，周六和周一均为 2", () => {
  assert.equal(dailyPlan(skills, [], "2027-01-02", 26).limit, 2);
  assert.deepEqual(dailyPlan(skills, [], "2027-01-03", 27), {
    limit: 1, done: 0, items: [a], postponed: [], overflow: 3,
  });
  assert.equal(dailyPlan(skills, [], "2027-01-04", 28).limit, 2);
});

test("先复测后新题，保留原技能对象和排程顺序", () => {
  const attempts = [attempt("d", "2026-12-27"), attempt("c", "2026-12-30", false)];
  const plan = dailyPlan(skills, attempts, today, 24);
  assert.deepEqual(plan.items, [d, c]);
  assert.equal(plan.items[0], d);
  assert.equal(plan.overflow, 2);
  assert.deepEqual(dailyPlan(skills, attempts, today, 24, ["d"]).items, [c, a]);
});

test("跳过不算提交，按队列顺序收集暂缓项并补位，忽略重复和队列外 ID", () => {
  const attempts = Object.freeze([attempt("a", today)]);
  const deferred = Object.freeze(["d", "b", "b", "a", "unknown"]);
  const plan = dailyPlan(skills, attempts, today, 24, deferred);
  assert.deepEqual(plan, { limit: 2, done: 1, items: [c], postponed: [b, d], overflow: 0 });
  assert.equal(plan.postponed[0], b);
});

test("跨年顺延：界面次日清空暂缓，逾期复测和超额新题仍在队列", () => {
  const history = [attempt("d", "2026-12-30", false)];
  assert.deepEqual(dailyPlan(skills, history, today, 24, ["d"]), {
    limit: 2, done: 0, items: [a, b], postponed: [d], overflow: 1,
  });
  const completed = [...history, attempt("a", today), attempt("b", today)];
  assert.deepEqual(dailyPlan(skills, completed, "2027-01-01", 25), {
    limit: 2, done: 0, items: [d, c], postponed: [], overflow: 0,
  });
});

test("同日刷新按不同技能计数，答错也占名额，忽略过去和未来提交", () => {
  const attempts = [
    attempt("b", "2026-12-30", false), attempt("a", today),
    attempt("a", today, true, 2), attempt("c", "2027-01-01"),
  ];
  assert.deepEqual(dailyPlan(skills, attempts, today, 24), {
    limit: 2, done: 1, items: [b], postponed: [], overflow: 2,
  });
  const refreshed = [...attempts.slice(0, 3), attempt("b", today, false, 2)];
  assert.deepEqual(dailyPlan(skills, refreshed, today, 24, ["c"]), {
    limit: 2, done: 2, items: [], postponed: [c], overflow: 1,
  });
});

test("历史提交超出周日上限时保留实际完成数，不再分配题目", () => {
  const sunday = "2027-01-03";
  const attempts = [attempt("a", sunday), attempt("b", sunday)];
  assert.deepEqual(dailyPlan(skills, attempts, sunday, 27), {
    limit: 1, done: 2, items: [], postponed: [], overflow: 2,
  });
});

test("空队列和未开放技能不产生暂缓或超额项", () => {
  const empty = { limit: 2, done: 0, items: [], postponed: [], overflow: 0 };
  assert.deepEqual(dailyPlan([], [], today, 24), empty);
  assert.deepEqual(dailyPlan(skills, [], today, 20, ["a"]), empty);
});
