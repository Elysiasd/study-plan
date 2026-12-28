import assert from "node:assert/strict";
import { test } from "node:test";
import { weeklyGrowth } from "../school/trends.mjs";

const skills = Object.freeze(["a", "b"].map(id => Object.freeze({
  id, questions: [{ id: `${id}1` }, { id: `${id}2` }], assessment: { id: `${id}3` },
})));
const attempt = (date, questionId, correct = true) =>
  Object.freeze({ date, skillId: questionId[0], questionId, correct });
const exam = (date, id, correct = true) =>
  Object.freeze({ ...attempt(date, `${id}3`, correct), kind: "assessment" });
const empty = (start, end, through = end) => ({
  start, end, through, activeDays: 0, attempts: 0, correct: 0, retested: 0, retestCorrect: 0,
  exams: 0, passed: 0, tested: 0, stable: 0, hasEvidence: false,
});

test("空样本默认四个自然周，跨年不拆周，本周只统计到今天", () => {
  assert.deepEqual(weeklyGrowth(skills, [], [], "2027-01-01"), [
    empty("2026-12-07", "2026-12-13"), empty("2026-12-14", "2026-12-20"),
    empty("2026-12-21", "2026-12-27"), empty("2026-12-28", "2027-01-03", "2027-01-01"),
  ]);
});

test("4、8、12 周起点正确，周日仍在本周，周一换周", () => {
  for (const [weeks, start] of [[4, "2026-12-07"], [8, "2026-11-09"], [12, "2026-10-12"]]) {
    const rows = weeklyGrowth([], [], [], "2027-01-03", weeks);
    assert.equal(rows.length, weeks);
    assert.equal(rows[0].start, start);
    assert.deepEqual(rows.at(-1), empty("2026-12-28", "2027-01-03"));
    assert.deepEqual(weeklyGrowth([], [], [], "2027-01-04", weeks).slice(0, -1), rows.slice(1));
  }
});

test("窗口前已稳定，空周沿用快照但无活动，答错回落不改写前周", () => {
  const rows = weeklyGrowth(skills, [
    attempt("2026-11-01", "a1"), attempt("2026-11-04", "a2"),
    attempt("2026-12-20", "a1", false), attempt("2026-12-28", "b1"),
  ], [], "2026-12-28");
  assert.deepEqual(rows, [
    { ...empty("2026-12-07", "2026-12-13"), tested: 1, stable: 1 },
    { ...empty("2026-12-14", "2026-12-20"), activeDays: 1, attempts: 1,
      retested: 1, tested: 1, hasEvidence: true },
    { ...empty("2026-12-21", "2026-12-27"), tested: 1 },
    { ...empty("2026-12-28", "2027-01-03", "2026-12-28"), activeDays: 1,
      attempts: 1, correct: 1, tested: 2, hasEvidence: true },
  ]);
});

test("周日到期的复测按周一提交计入，提前练习不算复测", () => {
  const rows = weeklyGrowth(skills, [
    attempt("2026-12-31", "a1"), attempt("2027-01-02", "b1", false),
    attempt("2027-01-04", "a2"), attempt("2027-01-04", "b2", false),
    attempt("2027-01-05", "a1"),
  ], [], "2027-01-05");
  assert.deepEqual(rows.slice(-2), [
    { ...empty("2026-12-28", "2027-01-03"), activeDays: 2, attempts: 2,
      correct: 1, tested: 2, hasEvidence: true },
    { ...empty("2027-01-04", "2027-01-10", "2027-01-05"), activeDays: 2, attempts: 3,
      correct: 2, retested: 2, retestCorrect: 1, tested: 2, stable: 1, hasEvidence: true },
  ]);
});

test("验收与练习共享活跃日，只有验收也活跃，未通过不影响稳定状态", () => {
  const rows = weeklyGrowth(skills, [
    attempt("2024-02-26", "a1"), attempt("2024-02-27", "b1"),
    attempt("2024-02-28", "b2"), attempt("2024-02-29", "a2"),
  ], [exam("2024-02-29", "b"), exam("2024-03-04", "a", false)], "2024-03-10");
  assert.deepEqual(rows.slice(-2), [
    { ...empty("2024-02-26", "2024-03-03"), activeDays: 4, attempts: 4, correct: 4,
      retested: 1, retestCorrect: 1, exams: 1, passed: 1, tested: 2, stable: 1, hasEvidence: true },
    { ...empty("2024-03-04", "2024-03-10"), activeDays: 1, exams: 1,
      tested: 2, stable: 1, hasEvidence: true },
  ]);
});

test("只统计所选领域，忽略本周未来作答与验收，不修改输入", () => {
  const attempts = Object.freeze([
    attempt("2026-12-28", "b1"), attempt("2026-12-29", "a1"),
    attempt("2026-12-31", "b2"), attempt("2027-01-01", "a2"),
  ]);
  const exams = Object.freeze([exam("2026-12-31", "b"), exam("2027-01-02", "a")]);
  const today = "2026-12-31";
  assert.deepEqual(weeklyGrowth([skills[0]], attempts, exams, today).at(-1), {
    ...empty("2026-12-28", "2027-01-03", today), activeDays: 1, attempts: 1,
    correct: 1, tested: 1, hasEvidence: true,
  });
  assert.deepEqual(weeklyGrowth([], attempts, exams, today), weeklyGrowth([], [], [], today));
});

test("切换窗口不重置复测或技能进度，按每周最后一次练习取稳定数", () => {
  const attempts = [
    attempt("2026-12-06", "a1"), attempt("2026-12-09", "a2"),
    attempt("2026-12-13", "a1", false), attempt("2026-12-14", "a1"),
    attempt("2026-12-17", "a2"),
  ];
  const exams = [exam("2026-12-18", "a")];
  const rows = weeklyGrowth(skills, attempts, exams, "2027-01-03");
  for (const weeks of [8, 12]) {
    assert.deepEqual(weeklyGrowth(skills, attempts, exams, "2027-01-03", weeks).slice(-4), rows);
  }
  assert.deepEqual(rows.map(row => [row.retested, row.stable, row.passed]), [
    [1, 0, 0], [2, 1, 1], [0, 1, 0], [0, 1, 0],
  ]);
});
