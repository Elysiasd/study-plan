// Run with Node. No network, browser data, clock overrides or external packages.
import assert from 'node:assert/strict';
import { beijingDate, dayNumber, questionFor, openJournal } from '../school/session.mjs';
import { skills } from '../school/skills.mjs';
import { queue, summarize } from '../school/schedule.mjs';
import { readFileSync } from 'node:fs';

const { start } = JSON.parse(readFileSync(new URL('../data/plan.json', import.meta.url)));
assert.equal(beijingDate(new Date('2026-12-27T15:59:59Z')), '2026-12-27');
assert.equal(beijingDate(new Date('2026-12-27T16:00:00Z')), '2026-12-28');
assert.equal(dayNumber(start, '2026-12-28'), 21);
const storage = new Map([['studyplan.checkins.v1', 'unchanged']]);
const device = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) };
const open = () => openJournal(() => device, skills);
let journal = open();
const today = '2026-12-28';
const skill = queue(skills, journal.attempts, today, 21)[0];
assert.equal(skill.day, 21);
const submit = (date, correct) => {
  const q = questionFor(skill, journal.attempts);
  return journal.add({skillId: skill.id, questionId: q.id, date, correct});
};
const stale = open();
assert.equal(submit(today, false), true);
assert.equal(submit(today, true), false, 'one submission per skill/day');
assert.equal(stale.add(journal.attempts[0]), false, 'stale tab cannot replace history');
journal = open();
assert.equal(journal.attempts.length, 1);
assert.equal(queue(skills, journal.attempts, today, 21).length, 0);
assert.equal(questionFor(skill, journal.attempts).id, skill.questions[1].id);
assert.equal(queue(skills, journal.attempts, '2026-12-29', 22)[0], skill);
assert.equal(submit('2026-12-29', true), true);
assert.equal(submit('2027-01-01', true), true);
assert.equal(summarize(skill.id, open().attempts, '2027-01-01').status, 'stable');
assert.equal(summarize(skill.id, open().attempts, '2027-01-01').due, '2027-01-08');
assert.equal(journal.clear(), true);
assert.deepEqual([...storage], [['studyplan.checkins.v1', 'unchanged']]);
for (const raw of ['{', '{}', '[null]', '[{"correct":false}]']) {
  storage.set('studyplan.school.v1', raw);
  journal = open();
  assert.ok(journal.warning);
  assert.equal(submit(today, false), true, 'memory-only fallback');
  assert.equal(storage.get('studyplan.school.v1'), raw);
  assert.equal(journal.clear(), true);
}
const hidden = openJournal(() => { throw Error('denied'); }, skills);
assert.ok(hidden.warning);
const full = openJournal(() => ({ ...device, setItem(){ throw Error('quota'); } }), skills);
assert.equal(full.add({skillId:skill.id,questionId:skill.questions[0].id,date:today,correct:true}), true);
assert.ok(full.warning);
assert.equal(full.attempts.length, 1);
assert.equal(storage.size, 1);
console.log('OK school: Beijing date, cross-year retest, isolated storage, stale tabs, fallback, reset');
