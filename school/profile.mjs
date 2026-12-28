import { summarize } from "./schedule.mjs?v=4";

// 只投影计分字段，不把原始提交（尤其是 choice）交给展示层。
function publicEvent(record) {
  if (!record) return null;
  const { skillId, questionId, date, correct, kind } = record;
  const event = { skillId, questionId, date, correct };
  if (kind === "assessment") event.kind = kind;
  return event;
}

function profile(id, days, exam, today) {
  const practice = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const questions = new Set();
  const history = [];
  let correct = 0, retested = 0, retestCorrect = 0;
  let wasStable = false;
  let previous = { status: "new", due: null };
  let pendingExam = exam;

  function appendExam() {
    const { date, correct } = pendingExam;
    history.push({ date, type: "assessment", correct, status: previous.status, due: previous.due });
    pendingExam = null;
  }

  const summary = summarize(id, practice, today, (attempt, state) => {
    const { date, questionId } = attempt;
    // 同日先练习后验收；验收只读取当时的排程，不替换它。
    if (pendingExam && pendingExam.date < date) appendExam();
    const type = previous.due === null ? "first" : date < previous.due ? "early" : "retest";
    if (type === "retest") {
      retested++;
      if (attempt.correct) retestCorrect++;
    }
    if (attempt.correct) correct++;
    questions.add(questionId);
    if (state.status === "stable") wasStable = true;
    history.push({ date, type, correct: attempt.correct, status: state.status, due: state.due });
    previous = state;
  });
  if (pendingExam) appendExam();

  return {
    id, ...summary, correct, distinct: questions.size,
    first: publicEvent(practice[0]), last: publicEvent(practice.at(-1)),
    retested, retestCorrect, exam: publicEvent(exam),
    regressed: summary.status === "retry" && wasStable, history,
  };
}

export function skillProfiles(skills, attempts, assessments, today) {
  const bySkill = new Map(skills.map(({ id }) => [id, { days: new Map(), exam: null }]));
  for (const attempt of attempts) {
    const { skillId, date } = attempt;
    const slot = bySkill.get(skillId);
    if (!slot || date > today || slot.days.has(date)) continue;
    slot.days.set(date, attempt);
  }
  for (const exam of assessments) {
    const slot = bySkill.get(exam.skillId);
    if (!slot || exam.date > today || slot.exam) continue;
    slot.exam = exam;
  }
  return skills.map(({ id }) => {
    const { days, exam } = bySkill.get(id);
    return profile(id, days, exam, today);
  });
}
