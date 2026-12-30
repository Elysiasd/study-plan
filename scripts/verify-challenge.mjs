import assert from 'node:assert/strict';
import { challenge } from '../school/challenge-model.mjs';
import { foundations } from '../school/foundations.mjs';
import { foundationLab } from '../school/foundation-lab.mjs';
globalThis.window = globalThis;
await import('../assets/learn.js');

for (let i = 0; i < 90; i++) {
  const date = new Date(Date.UTC(2026, 11, 30 + i)).toISOString().slice(0, 10);
  const cases = foundations(date);
  assert.deepEqual(
    [...cases.keys()],
    Object.keys(globalThis.LEARN.days).filter((k) => globalThis.LEARN.days[k].bagu),
  );
  for (const [id, item] of cases) {
    const { grade, choices } = foundationLab(id, date, item);
    assert.deepEqual(choices, foundationLab(id, date, item).choices);
    const { events, yes, no, experiment, exam } = item;
    assert.equal(new Set([...yes, ...no]).size, 4);
    assert.equal(new Set(events).size, 4);
    assert.equal(grade(0, { picks: events })[0], true);
    assert.equal(grade(0, { picks: [...events].reverse() })[0], false);
    assert.equal(grade(1, { picks: [...yes].reverse() })[0], true);
    assert.equal(grade(1, { picks: no })[0], false);
    for (const [idx, c] of [experiment, exam].entries()) {
      const [left, right] = c.answers.map(String),
        memo = '基于题设推演';
      assert.equal(grade(idx + 2, { left, right, memo })[0], true, item.title);
      assert.equal(grade(idx + 2, { left: '-1', right, memo })[0], null);
      assert.equal(grade(idx + 2, { left: String(Number(left) + 1), right, memo })[0], false);
      if (idx === 1) assert.equal(grade(3, { left, right, memo: '  ' })[0], null);
    }
  }
  const { data, cut, testTruth, configs, probe, N, G, K, D, grade } = challenge(date);
  assert.equal(new Set(data.map((x) => x.id)).size, 9);
  const correct = data.filter((x) => x.ball).slice(0, 3);
  const first = {
    selected: correct.map((x) => x.id),
    min: String(data.indexOf(correct[2]) + 1),
    hits: String(data.slice(0, cut).filter((x) => x.ball).length),
  };
  assert.equal(grade(0, first)[0], true);
  assert.equal(grade(0, { ...first, selected: [...first.selected].reverse() })[0], false);
  const score = (c) => testTruth.filter((x) => c.hits.includes(x)).length * 25;
  const best = configs.filter((c) => score(c) >= 75 && c.p95 <= 20).sort((a, b) => a.p95 - b.p95)[0];
  assert.equal(
    grade(1, { strategy: best.id, slack: String(20 - best.p95), recall: String(score(probe)) })[0],
    true,
  );
  assert.equal(grade(2, { flags: [1, 4, 7, 9], need: '7' })[0], true);
  assert.equal(grade(2, { flags: [1, 4, 7, 7], need: '7' })[0], null);
  const bound = N - G + K;
  assert.equal(
    grade(3, {
      bound: String(bound),
      bytes: String(bound * D * 2),
      less: String(K - 1),
      memo: '按最坏排列推导',
    })[0],
    true,
  );
}

// Independent fixture: check the last A remains after evicting B then C.
function misses(capacity) {
  const recent = [];
  let count = 0;
  for (const page of 'ABCADBA') {
    const i = recent.indexOf(page);
    if (i >= 0) recent.splice(i, 1);
    else count++;
    recent.push(page);
    if (recent.length > capacity) recent.shift();
  }
  return count;
}
assert.deepEqual(foundations('2026-12-30').get('9').exam.answers, [misses(3), misses(4)]);
console.log('OK: archived topic coverage, 90 daily variants, grading, controls and transfer');
