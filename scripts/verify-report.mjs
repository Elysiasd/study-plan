import assert from "node:assert/strict";
import { test } from "node:test";
import { weeklyReport } from "../school/report.mjs";

const skills = Object.freeze(["a", "b"].map(id => Object.freeze({ id })));
const attempt = (date, correct, skillId = "a", questionId = "q1") =>
  Object.freeze({ skillId, questionId, date, correct });
const empty = {
  start: "2026-12-28", end: "2027-01-03", activeDays: 0, attempts: 0, correct: 0,
  due: 0, onTime: 0, pending: 0, retested: 0, retestCorrect: 0, weak: [],
};

function check(events, today, expected, offset = 0) {
  assert.deepEqual(weeklyReport(skills, Object.freeze(events), today, offset), { ...empty, ...expected });
}

test("空样本返回完整计数，周一和周日属于同一跨年周", () => {
  assert.deepEqual(weeklyReport([], [], "2026-12-28"), empty);
  check([], "2027-01-03", {});
  check([], "2027-01-04", {}, -1);
});

test("跨月闰日：周前作答生成周内计划，答对换题后不再三天到期", () => {
  check([attempt("2024-02-25", true), attempt("2024-02-29", true, "a", "q2")], "2024-03-03", {
    start: "2024-02-26", end: "2024-03-03", activeDays: 1, attempts: 1, correct: 1,
    due: 1, onTime: 1, retested: 1, retestCorrect: 1,
  });
});

test("跨年按 1、3、7 天回放，稳定后提前答对仍保持稳定", () => {
  const events = [attempt("2026-12-28", false), attempt("2026-12-29", true, "a", "q2"),
    attempt("2027-01-01", true), attempt("2027-01-02", true)];
  check(events, "2027-01-03", {
    activeDays: 4, attempts: 4, correct: 3, weak: ["a"],
    due: 2, onTime: 2, retested: 2, retestCorrect: 2,
  });
  const week = { start: "2027-01-04", end: "2027-01-10" };
  check(events, "2027-01-08", week);
  check(events, "2027-01-09", { ...week, due: 1, pending: 1 });
});

test("提前作答替换旧计划；同题答对不晋级；未来作答及未到期计划均忽略", () => {
  const events = [attempt("2026-12-26", true), attempt("2026-12-28", true), attempt("2026-12-31", true),
    attempt("2027-01-03", false), attempt("2027-01-03", false, "b")];
  check(events, "2027-01-02", {
    activeDays: 2, attempts: 2, correct: 2, due: 1, onTime: 1, retested: 1, retestCorrect: 1,
  });
  check(events, "2027-01-03", {
    activeDays: 3, attempts: 4, correct: 2, weak: ["a", "b"],
    due: 2, onTime: 2, retested: 2, retestCorrect: 1,
  });
});

test("按日去重、按次计分；弱项按首次答错顺序去重，复测答错也算完成", () => {
  check([attempt("2026-12-28", false, "b"), attempt("2026-12-28", false),
    attempt("2026-12-29", false, "b"), attempt("2026-12-29", true),
    attempt("2026-12-30", true, "b")], "2026-12-30", {
    activeDays: 3, attempts: 5, correct: 2, weak: ["b", "a"],
    due: 3, onTime: 3, retested: 3, retestCorrect: 2,
  });
});

test("未知技能保留作答事实，不生成技能计划或弱项", () => {
  check([attempt("2026-12-28", false, "unknown")], "2027-01-03", { activeDays: 1, attempts: 1 });
});

test("周日到期：周一日终前仍在观察，周二不再 pending，未答不逐日生成计划", () => {
  const events = [attempt("2026-12-31", true)];
  const week = { activeDays: 1, attempts: 1, correct: 1, due: 1 };
  check(events, "2027-01-03", { ...week, pending: 1 });
  check(events, "2027-01-04", { ...week, pending: 1 }, -1);
  check(events, "2027-01-05", week, -1);
  check(events, "2027-01-10", { start: "2027-01-04", end: "2027-01-10" });
});

test("周一补做算上周按时，周二补做算上周逾期；只取首次复测，作答与弱项不跨周", () => {
  const events = [attempt("2027-01-02", false), attempt("2027-01-02", false, "b"),
    attempt("2027-01-04", false), attempt("2027-01-05", true), attempt("2027-01-05", true, "b")];
  const week = { activeDays: 1, attempts: 2, weak: ["a", "b"], due: 2, onTime: 1 };
  check(events, "2027-01-04", { ...week, pending: 1, retested: 1 }, -1);
  check(events, "2027-01-05", { ...week, retested: 2, retestCorrect: 1 }, -1);
  check(events, "2027-01-05", {
    start: "2027-01-04", end: "2027-01-10", activeDays: 2, attempts: 3, correct: 2, weak: ["a"],
    due: 1, onTime: 1, retested: 1, retestCorrect: 1,
  });
});

test("周前已逾期的计划不滚入本周，本周到期后久未作答也只计一次", () => {
  check([attempt("2026-12-26", false), attempt("2026-12-27", false, "b")], "2027-01-03", { due: 1 });
});
