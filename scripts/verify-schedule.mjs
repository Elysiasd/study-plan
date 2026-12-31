import assert from "node:assert/strict";
import { test } from "node:test";
import { queue, summarize } from "../school/schedule.mjs";

const today = "2026-12-28";
const attempt = (date, questionId, correct = true, skillId = "a") =>
  Object.freeze({ skillId, questionId, date, correct });
const skill = (id, day) => Object.freeze({ id, day, title: `技能 ${id}`, questions: [] });
const summary = (attempts) => summarize("a", Object.freeze(attempts), today);

test("新技能不计入其他技能和未来记录", () => {
  const fresh = { status: "new", due: null, count: 0, streak: 0 };
  assert.deepEqual(summary([]), fresh);
  assert.deepEqual(summary([attempt(today, 1, false, "b"), attempt("2026-12-29", 1)]), fresh);
});

test("按追加顺序处理同日对错，答错清零，重答正确重新起算", () => {
  const right = attempt(today, 1);
  const wrong = attempt(today, 2, false);
  assert.deepEqual(summary([right, wrong]), { status: "retry", due: "2026-12-29", count: 2, streak: 0 });
  assert.deepEqual(summary([right, wrong, right]), { status: "review", due: "2026-12-31", count: 3, streak: 1 });
});

test("同日刷不同题不升级；相隔两天仍为复习", () => {
  const first = attempt("2026-12-26", 1);
  assert.deepEqual(summary([first, attempt("2026-12-26", 2)]),
    { status: "review", due: "2026-12-29", count: 2, streak: 1 });
  assert.deepEqual(summary([first, attempt(today, 2)]),
    { status: "review", due: "2026-12-31", count: 2, streak: 2 });
});

test("满三天仍需不同题，同日换题不能补升级", () => {
  const repeated = [attempt("2026-12-25", 1), attempt(today, 1)];
  assert.deepEqual(summary(repeated), { status: "review", due: "2026-12-31", count: 2, streak: 2 });
  assert.deepEqual(summary([...repeated, attempt(today, 2)]),
    { status: "review", due: "2026-12-31", count: 3, streak: 2 });
});

test("恰隔三天答对不同题升级；无关记录不打断连续正确", () => {
  assert.deepEqual(summary([
    attempt("2026-12-25", 1), attempt("2026-12-26", 1, false, "b"),
    attempt(today, 2), attempt("2026-12-29", 3, false),
  ]), { status: "stable", due: "2027-01-04", count: 2, streak: 2 });
});

test("稳定后同题、同日或提前答对均保持稳定，答错后需重新达标", () => {
  const stable = [attempt("2026-12-20", 1), attempt("2026-12-24", 2), attempt("2026-12-24", 2)];
  assert.deepEqual(summary(stable), { status: "stable", due: "2026-12-31", count: 3, streak: 2 });
  const early = [...stable, attempt("2026-12-25", 2)];
  assert.deepEqual(summary(early), { status: "stable", due: "2027-01-01", count: 4, streak: 3 });
  const reset = [...early, attempt("2026-12-25", 3, false)];
  assert.deepEqual(summary(reset), { status: "retry", due: "2026-12-26", count: 5, streak: 0 });
  assert.deepEqual(summary([...reset, attempt(today, 4)]),
    { status: "review", due: "2026-12-31", count: 6, streak: 1 });
  assert.deepEqual(summary([...reset, attempt("2026-12-25", 3), attempt(today, 4)]),
    { status: "stable", due: "2027-01-04", count: 7, streak: 2 });
});

test("北京日历按自然日跨闰日、月末、年末和海外夏令时切换日", () => {
  assert.equal(summary([attempt("2024-02-28", 1, false)]).due, "2024-02-29");
  assert.equal(summary([attempt("2024-02-27", 1), attempt("2024-03-01", 2)]).due, "2024-03-08");
  assert.equal(summary([attempt("2025-12-31", 1, false)]).due, "2026-01-01");
  assert.equal(summary([attempt("2026-03-07", 1), attempt("2026-03-10", 2)]).due, "2026-03-17");
});

test("队列先按到期日和 day，再按新技能 day；重开课表后已学技能也按课表开放", () => {
  const early = skill("early", 12);
  const retry = skill("retry", 4);
  const stable = skill("stable", 2);
  const new1 = skill("new1", 1);
  const new4 = skill("new4", 4);
  const skills = Object.freeze([new4, retry, skill("later", 5), stable, early, skill("waiting", 1), new1]);
  const attempts = Object.freeze([
    attempt("2026-12-18", 1, true, "stable"), attempt("2026-12-21", 2, true, "stable"),
    attempt("2026-12-23", 1, true, "early"), attempt("2026-12-27", 1, false, "retry"),
    attempt(today, 1, false, "waiting"), attempt("2026-12-29", 1, true, "new1"),
  ]);
  const result = queue(skills, attempts, today, 4);
  assert.deepEqual(result, [stable, retry, new1, new4]);
  assert.equal(queue(skills, attempts, today, 12)[0], early);
});

test("队列无可练习项时返回空数组，同日新技能保持输入顺序", () => {
  const skills = [skill("b", 1), skill("a", 1)];
  assert.deepEqual(queue([], [], today, 1), []);
  assert.deepEqual(queue(skills, [], today, 0), []);
  assert.deepEqual(queue(skills, [], today, 1), skills);
  assert.deepEqual(queue(skills, [attempt(today, 1), attempt(today, 1, false, "b")], today, 1), []);
});

test('画像回放的每个状态都与当时的排程一致，不含未来或其他技能', () => {
  const rows = [attempt('2026-12-21',1),attempt('2026-12-24',2),attempt('2026-12-27',1,false)];
  const seen = [];
  const value = summarize('a', [...rows, attempt(today,1,true,'b'),attempt('2027-01-01',1)], today,
    (row, state) => seen.push([row, state]));
  assert.deepEqual(seen, rows.map((row,i) => [row,summary(rows.slice(0,i+1))]));
  assert.deepEqual(value, seen.at(-1)[1]);
});
