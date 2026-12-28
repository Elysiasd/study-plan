import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyPlan } from '../school/daily.mjs';
import { queue } from '../school/schedule.mjs';
import { learningPath } from '../school/path.mjs';

const today = '2026-12-31';
const dates = [today, '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'];
const skill = (id, day = 10) => Object.freeze({ id, day, title: `技能 ${id}`, questions: [] });
const attempt = (skillId, date, correct = true, questionId = 'q1') =>
  Object.freeze({ skillId, date, correct, questionId });
const exam = (id, date, correct = false) =>
  Object.freeze({ ...attempt(id, date, correct, 'exam'), kind: 'assessment' });
const adaptive = (limit = 2, focus = []) => ({ mode: 'adaptive', limit, focus });
const standard = { mode: 'standard', limit: 1, focus: ['b'] };
const ids = rows => rows.map(row => row.id);
const itinerary = plan => plan.week.map(day => ids(day.items));

function run(skills, options = {}) {
  const input = { skills, attempts: [], assessments: [], today, dayNumber: 10, settings: adaptive(), ...options };
  const before = structuredClone(input);
  const plan = learningPath(input);
  assert.deepEqual(input, before);
  assert.equal(plan.week.length, 7);
  assert.deepEqual(plan.week[0], {
    date: input.today, limit: plan.limit,
    items: plan.items.map(({ id }) => ({ id, reason: plan.reasons[id] })),
  });
  const scheduled = itinerary(plan).flat();
  assert.equal(scheduled.length, new Set(scheduled).size);
  assert.equal(Object.getPrototypeOf(plan.reasons), Object.prototype);
  for (const day of plan.week) {
    assert.ok(day.items.length <= day.limit);
    for (const row of day.items) assert.deepEqual(Object.keys(row).sort(), ['id', 'reason']);
  }
  for (const reason of [...Object.values(plan.reasons), ...plan.week.flatMap(d => d.items.map(i => i.reason))]) {
    assert.match(reason, /^[^。！？\n]*[\u4e00-\u9fff][^。！？\n]*。$/);
  }
  for (const s of [...plan.items, ...plan.postponed]) assert.ok(skills.includes(s));
  return plan;
}

test('空技能、未开课与空历史：跨年七个自然日，周日减量，按课表日开放', () => {
  const empty = run([]);
  assert.deepEqual(empty.reasons, {});
  assert.deepEqual(empty.week.map(d => d.date), dates);
  assert.deepEqual(empty.week.map(d => d.limit), [2, 2, 2, 1, 2, 2, 2]);
  const plan = run([skill('late', 17), skill('sun', 13), skill('first', 11), skill('last', 16)]);
  assert.deepEqual(itinerary(plan), [[], ['first'], [], ['sun'], [], [], ['last']]);
  assert.deepEqual(plan.reasons, {});
  assert.match(plan.week[1].items[0].reason, /第 11 天.*首测/);
});

test('新课优先两个个人重点，仍守开放日；同课表日保持输入顺序，限额外顺延', () => {
  const skills = Object.freeze([skill('z', 1), skill('a', 1), skill('b', 8), skill('c', 6), skill('d', 11)]);
  const plan = run(skills, { settings: adaptive(1, ['b', 'c', 'a']) });
  assert.deepEqual(itinerary(plan), [['c'], ['b'], ['z'], ['a'], ['d'], [], []]);
  assert.ok(plan.week.every(d => d.limit === 1));
  assert.equal(plan.overflow, 3);
  assert.deepEqual(Object.keys(plan.reasons).sort(), ['a', 'b', 'c', 'z']);
  assert.match(plan.reasons.b, /重点.*首测/);
  assert.doesNotMatch(plan.reasons.a, /重点/);
  assert.deepEqual(ids(run(skills, { settings: adaptive(2, ['d']) }).items), ['z', 'a']);
});

test('真实作答决定 1/3/7 天，今日完成的可在周内复测，不预演任何未来作答', () => {
  const skills = ['retry', 'review', 'stable', 'new', 'outside'].map(id => skill(id));
  const attempts = [attempt('retry', today, false), attempt('review', today),
    attempt('stable', '2026-12-27'), attempt('stable', '2026-12-30', true, 'q2'),
    attempt('outside', '2026-12-28'), attempt('outside', today, true, 'q2')];
  for (const settings of [standard, adaptive(2, ['stable', 'review'])]) {
    const plan = run(skills, { attempts, settings });
    assert.equal(plan.done, 3);
    assert.equal(plan.overflow, 1);
    assert.deepEqual(itinerary(plan), [[], ['retry', 'new'], [], ['review'], [], [], ['stable']]);
    assert.match(plan.week[6].items[0].reason, /2026-12-30.*2027-01-06/);
    assert.deepEqual(run(skills, { settings, attempts: [...attempts, attempt('new', dates[1]),
      attempt('stable', dates[2], false)], assessments: [exam('review', dates[3])] }), plan);
  }
});

test('自适应不提前开放已有历史的课，也不因重点、验收失败提前复测', () => {
  const plan = run([skill('locked', 12), skill('wait'), skill('fresh')], {
    attempts: [attempt('locked', '2026-12-28'), attempt('wait', '2026-12-30')],
    assessments: [exam('wait', '2026-12-30')], settings: adaptive(2, ['locked', 'wait']),
  });
  assert.deepEqual(plan.items.map(s => s.id), ['fresh']);
  assert.deepEqual(Object.keys(plan.reasons), ['fresh']);
  assert.deepEqual(itinerary(plan)[2], ['locked', 'wait']);
  assert.match(plan.week[2].items[1].reason, /验收未通过/);
});

test('独立验收与去重练习共用限额，验收不重置复测日，已超限保留真实完成数', () => {
  const skills = [skill('a'), skill('b'), skill('c')];
  const assessments = [exam('a', today), exam('c', '2026-12-28', true)];
  const attempts = [attempt('a', '2026-12-28')];
  const one = run(skills, { assessments, attempts });
  assert.equal(one.done, 1);
  assert.deepEqual(ids(one.items), ['a']);
  assert.equal(one.overflow, 2);
  const full = run(skills, { assessments, attempts: [...attempts, attempt('b', today), attempt('b', today, false)] });
  assert.equal(full.done, 2);
  assert.deepEqual(full.items, []);
  assert.equal(full.overflow, 2);
  assert.deepEqual(Object.keys(full.reasons).sort(), ['a', 'c']);
  const sunday = run(skills, { today: dates[3], assessments: [exam('a', dates[3])], attempts: [attempt('a', dates[3])] });
  assert.equal(sunday.limit, 1);
  assert.equal(sunday.done, 2);
  assert.equal(sunday.overflow, 2);
  assert.deepEqual(itinerary(sunday).slice(0, 2), [[], ['b', 'c']]);
});

test('久逾期优先于多项补弱叠加，所有到期复测都在重点新课前，同分先到期', () => {
  const skills = ['new', 'risk', 'retry', 'older', 'oldest'].map(id => skill(id));
  const attempts = [attempt('oldest', '2026-12-21'), attempt('older', '2026-12-27'),
    attempt('retry', '2026-12-30', false), attempt('risk', '2026-12-19'),
    attempt('risk', '2026-12-22', true, 'q2'), attempt('risk', '2026-12-29', false),
    attempt('risk', '2026-12-30', false)];
  const plan = run(skills, { attempts, assessments: [exam('risk', '2026-12-23')], settings: adaptive(2, ['new', 'risk']) });
  assert.deepEqual(itinerary(plan).flat(), ['oldest', 'risk', 'older', 'retry', 'new']);
  assert.match(plan.reasons.oldest, /2026-12-21.*逾期/);
  assert.match(plan.reasons.risk, /重点.*稳定.*答错 2 次.*验收未通过/);
});

test('同日到期时，稳定后回落、多次错、验收未通过和重点均能单独提升顺位', () => {
  const skills = [skill('plain', 1), skill('target', 2)];
  const retry = attempt('target', '2026-12-30', false);
  const plain = attempt('plain', '2026-12-30', false);
  for (const [history, assessments, focus, evidence] of [
    [[attempt('target', '2026-12-20'), attempt('target', '2026-12-23', true, 'q2'), retry], [], [], /稳定.*答错/],
    [[attempt('target', '2026-12-29', false), retry], [], [], /2 次练习中答错 2 次/],
    [[retry], [exam('target', '2026-12-30')], [], /2026-12-30.*验收未通过/],
    [[retry], [], ['target'], /个人重点/],
  ]) {
    const plan = run(skills, { attempts: [plain, ...history], assessments, settings: adaptive(1, focus) });
    assert.deepEqual(ids(plan.items), ['target']);
    assert.match(plan.reasons.target, evidence);
  }
  const passed = run(skills, { attempts: [plain, retry], assessments: [exam('target', '2026-12-30', true)] });
  assert.deepEqual(ids(passed.items), ['plain', 'target']);
  assert.doesNotMatch(passed.reasons.target, /未通过|稳定/);
});

test('暂缓只影响今日，递补、候补和暂缓都有理由，不计提交，次日按优先级回来', () => {
  const skills = [skill('a'), skill('b'), skill('c'), skill('d'), skill('later', 11)];
  const plan = run(skills, { attempts: [attempt('a', '2026-12-30', false)],
    deferredIds: ['a', 'later', 'a', 'missing'], settings: adaptive(2, ['a']) });
  assert.deepEqual(ids(plan.postponed), ['a']);
  assert.equal(plan.done, 0);
  assert.equal(plan.overflow, 1);
  assert.deepEqual(Object.keys(plan.reasons).sort(), ['a', 'b', 'c', 'd']);
  assert.match(plan.reasons.a, /2026-12-30.*答错/);
  assert.deepEqual(itinerary(plan).slice(0, 3), [['b', 'c'], ['a', 'd'], ['later']]);
});

test('乱序记录按日回放，同日取首次，理由和周预排不泄露题目、选项、答案或原始提交', () => {
  const secret = { prompt: '私有题干', options: ['私有选项'], choice: 42, answer: 42, explanation: '私有解析' };
  const skills = [{ ...skill('__proto__'), title: '私有标题', questions: [secret] }];
  const attempts = [{ ...attempt('__proto__', '2026-12-30', false, '私有题号'), ...secret },
    attempt('__proto__', '2026-12-29', false), attempt('__proto__', '2026-12-30')];
  const plan = run(skills, { attempts, assessments: [{ ...exam('__proto__', '2026-12-30'), ...secret }] });
  assert.ok(Object.hasOwn(plan.reasons, '__proto__'));
  assert.match(plan.reasons.__proto__, /2026-12-30.*2 次练习中答错 2 次/);
  assert.doesNotMatch(JSON.stringify([plan.week, plan.reasons]), /私有|42|prompt|choice|answer|options|questionId|explanation/);
});

test('标准模式逐字段对齐 dailyPlan，忽略自定义限额和重点，复测沿用旧版开放规则', () => {
  const skills = [skill('c', 3), skill('b', 2), skill('a', 1), skill('d', 18), skill('e', 4)];
  const attempts = [attempt('d', '2026-12-26'), attempt('c', '2026-12-30', false)];
  for (const date of dates) {
    for (const deferredIds of [[], ['d', 'a', 'd', 'missing']]) {
      for (const assessments of [[], [exam('c', date)]]) {
        const { reasons, week, ...actual } = run(skills, { today: date, attempts, assessments, deferredIds, settings: standard });
        assert.deepEqual(actual, dailyPlan(skills, attempts, date, 10, deferredIds, assessments));
        assert.deepEqual(Object.keys(reasons), ids(queue(skills, attempts, date, 10)));
        assert.doesNotMatch(JSON.stringify([reasons, week]), /个人重点/);
        assert.deepEqual(week.map(d => d.limit), week.map(d => dailyPlan([], [], d.date, 10).limit));
      }
    }
  }
});
