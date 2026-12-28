import { summarize } from "./schedule.mjs";

// 输入是北京日历日，不按运行环境的本地时区换日。
function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weeklyReport(skills, attempts, today, offset = 0) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7;
  const start = addDays(today, 1 - weekday + 7 * offset);
  const end = addDays(start, 6);
  const cutoff = today < end ? today : end;
  const days = new Set();
  const weak = new Set();
  const histories = new Map(skills.map(skill => [skill.id, []]));
  const report = {
    start, end, activeDays: 0, attempts: 0, correct: 0,
    due: 0, onTime: 0, pending: 0, retested: 0, retestCorrect: 0, weak: [],
  };

  // 作答按发生周统计；已知技能保留截至今天的完整追加历史，包括下周补做。
  for (const attempt of attempts) {
    const { skillId, date, correct } = attempt;
    if (date > today) continue;
    const history = histories.get(skillId);
    history?.push(attempt);
    if (date < start || date > end) continue;
    days.add(date);
    report.attempts++;
    if (correct) report.correct++;
    else if (history) weak.add(skillId);
  }

  for (const [id, history] of histories) {
    const prefix = [];
    for (const [i, attempt] of history.entries()) {
      if (attempt.date >= cutoff) break;
      prefix.push(attempt);
      const next = history[i + 1];
      // 周前只需检查最后一条计划，但晋级判断仍需完整前缀。
      if (next && next.date < start) continue;
      const { due } = summarize(id, prefix, attempt.date);
      if (due < start || due > cutoff) continue;
      // 下次作答要么提前替换计划，要么是这次到期后的唯一首次复测。
      if (next && next.date < due) continue;
      report.due++;
      const deadline = addDays(due, 1);
      if (!next) {
        if (today <= deadline) report.pending++;
        continue;
      }
      report.retested++;
      if (next.correct) report.retestCorrect++;
      if (next.date <= deadline) report.onTime++;
    }
  }

  report.activeDays = days.size;
  report.weak = [...weak];
  return report;
}
