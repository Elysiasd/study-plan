import { queue } from "./schedule.mjs?v=5";

// today 已是北京日历日（YYYY-MM-DD）；界面只传入当天暂缓的技能 ID。
export function dailyPlan(skills, attempts, today, dayNumber, deferredIds = [], assessments = []) {
  const limit = new Date(`${today}T00:00:00Z`).getUTCDay() === 0 ? 1 : 2;
  const submitted = new Set();
  for (const { date, skillId } of attempts) {
    if (date === today) submitted.add(skillId);
  }
  const done = submitted.size + assessments.filter(a => a.date === today).length;
  const deferred = new Set(deferredIds);
  const items = [];
  const postponed = [];
  let overflow = 0;

  for (const skill of queue(skills, attempts, today, dayNumber)) {
    if (deferred.has(skill.id)) postponed.push(skill);
    else if (done + items.length < limit) items.push(skill);
    else overflow++;
  }
  return { limit, done, items, postponed, overflow };
}
