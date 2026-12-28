import { skillProfiles } from "./profile.mjs";

// 北京日历日已确定，只用 UTC 平移日期，避免设备时区和夏令时影响周界。
function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weeklyGrowth(skills, attempts, assessments, today, weeks = 4) {
  return growthFromProfiles(skillProfiles(skills, attempts, assessments, today), today, weeks);
}

// Reuse the same time-stamped evidence when just the chart filter changes.
export function growthFromProfiles(profiles, today, weeks = 4) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7;
  const monday = addDays(today, 1 - weekday);
  const cursors = profiles
    .map(({ history }) => ({ history, next: 0, lastPractice: null }));

  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(monday, 7 * (i + 1 - weeks));
    const end = addDays(start, 6);
    const through = end < today ? end : today;
    const days = new Set();
    const row = {
      start, end, through, activeDays: 0, attempts: 0, correct: 0, retested: 0, retestCorrect: 0,
      exams: 0, passed: 0, tested: 0, stable: 0, hasEvidence: false,
    };

    // 每条历史只向前读一次。窗口之前的练习也参与快照，但不计入当周活动。
    for (const cursor of cursors) {
      const { history } = cursor;
      while (cursor.next < history.length && history[cursor.next].date <= through) {
        const event = history[cursor.next++];
        if (event.type !== "assessment") cursor.lastPractice = event;
        if (event.date < start) continue;
        days.add(event.date);
        if (event.type === "assessment") {
          row.exams++;
          if (event.correct) row.passed++;
          continue;
        }
        row.attempts++;
        if (event.correct) row.correct++;
        if (event.type === "retest") {
          row.retested++;
          if (event.correct) row.retestCorrect++;
        }
      }
      if (cursor.lastPractice) row.tested++;
      if (cursor.lastPractice?.status === "stable") row.stable++;
    }
    row.activeDays = days.size;
    row.hasEvidence = row.activeDays > 0;
    return row;
  });
}
