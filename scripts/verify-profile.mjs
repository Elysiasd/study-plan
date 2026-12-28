import assert from "node:assert/strict";
import { test } from "node:test";
import { skillProfiles } from "../school/profile.mjs";
import { summarize } from "../school/schedule.mjs?v=4";

const skills = Object.freeze([Object.freeze({ id: "a" })]);
const today = "2027-01-10";
const attempt = (date, questionId, correct = true, skillId = "a") =>
  Object.freeze({ skillId, questionId, date, correct });
const exam = (date, correct = true, skillId = "a") =>
  Object.freeze({ ...attempt(date, "exam", correct, skillId), kind: "assessment" });
const profile = (attempts, assessments = [], cutoff = today) =>
  skillProfiles(skills, Object.freeze(attempts), Object.freeze(assessments), cutoff)[0];
const empty = {
  id: "a", status: "new", due: null, count: 0, streak: 0, correct: 0, distinct: 0,
  first: null, last: null, retested: 0, retestCorrect: 0, exam: null, regressed: false, history: [],
};

test("空技能、空历史、未知技能和未来记录", () => {
  assert.deepEqual(skillProfiles([], [attempt(today, 1)], [exam(today)], today), []);
  assert.deepEqual(profile([]), empty);
  assert.deepEqual(profile(
    [attempt(today, 1, true, "unknown"), attempt("2027-01-11", 2)],
    [exam(today, true, "unknown"), exam("2027-01-11")],
  ), empty);
});

test("跨年按发生日计入准时和逾期复测，验收不影响计划，稳定后答错回落", () => {
  const first = attempt("2026-12-28", 1, false);
  const last = attempt(today, 1, false);
  const assessment = exam("2027-01-03");
  const events = [first, attempt("2026-12-29", 2), attempt("2027-01-01", 1), last];
  assert.deepEqual(profile(events, [assessment]), {
    id: "a", status: "retry", due: "2027-01-11", count: 4, streak: 0, correct: 2, distinct: 2,
    first, last, retested: 3, retestCorrect: 2, exam: assessment, regressed: true,
    history: [
      { date: first.date, type: "first", correct: false, status: "retry", due: "2026-12-29" },
      { date: "2026-12-29", type: "retest", correct: true, status: "review", due: "2027-01-01" },
      { date: "2027-01-01", type: "retest", correct: true, status: "stable", due: "2027-01-08" },
      { date: assessment.date, type: "assessment", correct: true, status: "stable", due: "2027-01-08" },
      { date: today, type: "retest", correct: false, status: "retry", due: "2027-01-11" },
    ],
  });
  const before = profile(events, [assessment], "2027-01-09");
  assert.equal(before.retested, 2);
  assert.equal(before.regressed, false);
});

test("提前作答覆盖旧计划，原到期日再答仍算提前；同题复测不晋级", () => {
  const events = [attempt("2026-12-30", 1), attempt("2027-01-01", 2),
    attempt("2027-01-02", 1), attempt("2027-01-05", 1)];
  const result = profile(events);
  assert.deepEqual(result.history.map(h => [h.type, h.due]), [
    ["first", "2027-01-02"], ["early", "2027-01-04"],
    ["early", "2027-01-05"], ["retest", "2027-01-08"],
  ]);
  assert.equal(result.status, "review");
  assert.equal(result.streak, 4);
  assert.equal(result.retested, 1);
  assert.equal(result.retestCorrect, 1);
});

test("按技能原顺序返回，乱序练习按日回放，同日同技能只取首条，验收仅首份", () => {
  const first = attempt("2027-01-07", 1);
  const last = attempt(today, 2);
  const other = attempt(today, 1, false, "b");
  const aExam = exam(today, false);
  const bExam = exam("2027-01-08", true, "b");
  const [b, a, c] = skillProfiles([{ id: "b" }, { id: "a" }, { id: "c" }],
    Object.freeze([last, other, first, attempt(today, 3, false), attempt(first.date, 2, false)]),
    Object.freeze([aExam, bExam, exam(today), exam(today, false, "b")]), today);
  assert.deepEqual([b.id, a.id, c.id], ["b", "a", "c"]);
  assert.deepEqual(c, { ...empty, id: "c" });
  assert.deepEqual([b.first, b.last, b.exam, b.count, b.regressed], [other, other, bExam, 1, false]);
  assert.deepEqual([a.first, a.last, a.exam, a.count, a.distinct], [first, last, aExam, 2, 2]);
  assert.deepEqual(a.history.at(-1), {
    date: today, type: "assessment", correct: false, status: "stable", due: "2027-01-17",
  });
  assert.equal(a.history.length, 3);
  assert.deepEqual(b.history.map(h => h.type), ["assessment", "first"]);
});

test("只有验收时练习仍为 new，不返回答案、选项、题干或原始提交", () => {
  const extra = { choice: 1, answer: 1, prompt: "题干", options: ["甲", "乙"] };
  const assessment = exam(today);
  const submission = Object.freeze({ ...assessment, ...extra });
  assert.deepEqual(profile([], [submission]), {
    ...empty, exam: assessment,
    history: [{ date: today, type: "assessment", correct: true, status: "new", due: null }],
  });
  const practice = attempt(today, 1);
  assert.deepEqual(profile([{ ...practice, ...extra }], [submission]), profile([practice], [assessment]));
});

test("未稳定过的 retry 不算回落；曾稳定后连续错仍算，恢复正确后解除", () => {
  const events = [attempt("2027-01-01", 1), attempt("2027-01-04", 2),
    attempt("2027-01-05", 2, false), attempt("2027-01-06", 1, false), attempt("2027-01-07", 2)];
  assert.equal(profile(events.slice(2, 4)).regressed, false);
  assert.equal(profile(events, [], "2027-01-05").regressed, true);
  assert.equal(profile(events, [], "2027-01-06").regressed, true);
  assert.equal(profile(events).regressed, false);
});

test("长历史回放与 summarize 最终状态一致", () => {
  const events = Array.from({ length: 10000 }, (_, i) =>
    attempt(new Date(Date.UTC(2000, 0, i + 1)).toISOString().slice(0, 10), i % 3, i % 5 !== 0));
  const cutoff = events.at(-1).date;
  const { status, due, count, streak, history, correct } = profile(events, [], cutoff);
  assert.deepEqual({ status, due, count, streak }, summarize("a", events, cutoff));
  assert.equal(history.length, events.length);
  assert.equal(correct, 8000);
});
