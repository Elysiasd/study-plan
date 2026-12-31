import { dailyPlan } from './daily.mjs?v=4';
import { skillProfiles } from './profile.mjs';
import { queue } from './schedule.mjs?v=5';
import { dateText } from './dates.mjs?v=1';

const DAY = 86400000;

// 逾期每天加一分，补弱最多抵六天；同分时优先更早到期的复测。
// 所有复测随日历同步加分，预排时只需排序一次，开放日和到期日另行检查。
function priority(profile, focused, today) {
  const { due, status, regressed, count, correct, exam } = profile;
  if (!due) return Number(focused);
  let bonus = focused ? 1 : 0;
  if (status === 'retry') bonus++;
  if (regressed) bonus += 3;
  if (count - correct >= 2) bonus += 2;
  if (exam?.correct === false) bonus += 2;
  return (Date.parse(today) - Date.parse(due)) / DAY + Math.min(6, bonus);
}

function compare(a, b) {
  const first = a.profile.due, second = b.profile.due;
  // 复测与新课分组；分数、到期日、课表日都相同则保留课表输入顺序。
  if (first && !second) return -1;
  if (second && !first) return 1;
  return b.score - a.score || first?.localeCompare(second) || a.skill.day - b.skill.day;
}

function explain({ skill, profile, focused }, today) {
  const { last, count, correct, regressed, due, exam } = profile;
  const parts = [];
  if (focused) parts.push('个人重点');
  if (last) {
    const result = last.correct ? '练习答对' : '练习答错';
    parts.push(`${dateText(last.date)} ${regressed ? '在稳定后答错' : result}`);
    if (count - correct >= 2) parts.push(`${count} 次练习中答错 ${count - correct} 次`);
    parts.push(`${dateText(due)} 复测到期${due < today ? '（已逾期）' : ''}`);
  } else {
    parts.push(`课表第 ${skill.day} 天开放的新课，安排首测`);
  }
  if (exam?.correct === false) parts.push(`${dateText(exam.date)} 独立验收未通过`);
  return parts.join('，') + '。';
}

function adaptiveDay(eligible, date, limit, done = 0, deferredIds = []) {
  if (new Date(date).getUTCDay() === 0) limit = 1;
  const deferred = new Set(deferredIds);
  const postponed = eligible.filter(s => deferred.has(s.id));
  const available = eligible.filter(s => !deferred.has(s.id));
  const items = available.slice(0, Math.max(0, limit - done));
  return { items, done, limit, postponed, overflow: available.length - items.length };
}

export function learningPath({
  skills, attempts = [], assessments = [], today, dayNumber, deferredIds = [], settings = {},
}) {
  const adaptive = settings.mode === 'adaptive';
  const focus = new Set(adaptive ? (settings.focus ?? []).slice(0, 2) : []);
  const profiles = skillProfiles(skills, attempts, assessments, today);
  const candidates = skills.map((skill, i) => {
    const profile = profiles[i];
    const focused = focus.has(skill.id);
    return { skill, profile, focused, score: adaptive ? priority(profile, focused, today) : 0 };
  });
  const explanations = new Map(candidates.map(c => [c.skill.id, explain(c, today)]));
  if (adaptive) candidates.sort(compare);
  const eligible = (date, day) => candidates
    .filter(({ skill, profile }) => skill.day <= day && (!profile.due || profile.due <= date))
    .map(c => c.skill);

  // 两种模式沿用同一提交口径：练习按技能去重，独立验收另占名额。
  const base = dailyPlan(skills, attempts, today, dayNumber, deferredIds, assessments);
  const choices = adaptive ? eligible(today, dayNumber) : queue(skills, attempts, today, dayNumber);
  const limit = settings.limit === 1 ? 1 : 2;
  const plan = adaptive ? adaptiveDay(choices, today, limit, base.done, deferredIds) : base;
  const reasons = Object.fromEntries(choices.map(({ id }) => [id, explanations.get(id)]));

  // 预排只移除已排入的技能，不模拟提交；今天实际作答产生的到期日仍然有效。
  const known = attempts.filter(a => a.date <= today);
  const scheduled = new Set();
  const week = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(Date.parse(today) + offset * DAY).toISOString().slice(0, 10);
    const day = dayNumber + offset;
    let entry = plan;
    if (offset) {
      const remaining = (adaptive ? eligible(date, day) : skills).filter(s => !scheduled.has(s.id));
      entry = adaptive ? adaptiveDay(remaining, date, limit) : dailyPlan(remaining, known, date, day);
    }
    const items = entry.items.map(({ id }) => {
      scheduled.add(id);
      return { id, reason: explanations.get(id) };
    });
    week.push({ date, limit: entry.limit, items });
  }
  return { ...plan, reasons, week };
}
