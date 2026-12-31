const intervals = { retry: 1, review: 3, stable: 7 };

// 输入已经是北京日历日期，用 UTC 做纯日期运算，不受设备时区或夏令时影响。
function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Optional visit is used by skill history to replay the exact same state transitions.
export function summarize(skillId, attempts, today, visit) {
  let status = "new";
  let count = 0;
  let previous;
  const correctDays = new Set();
  function snapshot() {
    const due = previous ? addDays(previous.date, intervals[status]) : null;
    return { status, due, count, streak: correctDays.size };
  }

  for (const attempt of attempts) {
    if (attempt.skillId !== skillId || attempt.date > today) continue;
    count++;
    if (!attempt.correct) {
      status = "retry";
      correctDays.clear();
    } else {
      correctDays.add(attempt.date);
      // 只比较本技能相邻的两次作答；达到稳定后只有答错才降级。
      if (status !== "stable") {
        const promoted = previous?.correct && previous.questionId !== attempt.questionId
          && attempt.date >= addDays(previous.date, intervals.review);
        status = promoted ? "stable" : "review";
      }
    }
    previous = attempt;
    if (visit) visit(attempt, snapshot());
  }
  return snapshot();
}

export function queue(skills, attempts, today, dayNumber) {
  const bySkill = new Map();
  for (const attempt of attempts) {
    if (!bySkill.has(attempt.skillId)) bySkill.set(attempt.skillId, []);
    bySkill.get(attempt.skillId).push(attempt);
  }

  const dueNow = [];
  const fresh = [];
  for (const skill of skills) {
    if (skill.day > dayNumber) continue;
    const { due } = summarize(skill.id, bySkill.get(skill.id) ?? [], today);
    if (due === null) {
      fresh.push(skill);
    } else if (due <= today) {
      dueNow.push({ skill, due });
    }
  }

  dueNow.sort((a, b) => a.due.localeCompare(b.due) || a.skill.day - b.skill.day);
  fresh.sort((a, b) => a.day - b.day);
  return [...dueNow.map(item => item.skill), ...fresh];
}
