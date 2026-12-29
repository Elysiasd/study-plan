import { weeklyReport } from './report.mjs';
import { dateText } from './dates.mjs?v=1';

const $ = id => document.getElementById(id);
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export function renderWeek(skills, attempts, today) {
  const week = weeklyReport(skills, attempts, today, Number($('week').value));
  const range = `${dateText(week.start)} 至 ${dateText(week.end)}`;
  const report = $('report');
  report.replaceChildren(node('p', range));
  if (!week.attempts && !week.due) {
    report.append(node('p', '这一周暂无记录。提交答案后，周报会自动更新。'));
    return;
  }
  const ratio = (count, total) => total ? `${count} / ${total}` : '暂无数据';
  const stats = document.createElement('dl');
  for (const [label, value] of [
    ['练习天数', `${week.activeDays} 天`],
    ['答对 / 作答', ratio(week.correct, week.attempts)],
    ['按时 / 已统计', ratio(week.onTime, week.due - week.pending)],
    ['复测答对 / 完成', ratio(week.retestCorrect, week.retested)],
  ]) {
    const group = document.createElement('div');
    group.append(node('dt', label), node('dd', value));
    stats.append(group);
  }
  report.append(stats);
  if (week.pending) report.append(node('p', `还有 ${week.pending} 次到期复测在观察期内。`));
  if (week.weak.length) {
    const titles = skills.filter(s => week.weak.includes(s.id)).map(s => s.title);
    report.append(node('p', `本周答错过的知识点：${titles.join('、')}。`));
  }
}

// Only surface previously missed questions, not an answer key for an active retry.
export function renderMistakes(skills, attempts, today, lesson, currentId) {
  const mistakes = new Map();
  for (const a of attempts) {
    if (a.date > today || a.correct) continue;
    mistakes.set(a.questionId, { ...a, count: (mistakes.get(a.questionId)?.count ?? 0) + 1 });
  }
  const list = $('mistakes');
  $('wrong-count').textContent = `${mistakes.size} 道`;
  list.replaceChildren();
  if (!mistakes.size) list.textContent = '暂无错题。答错的题会保留在这里，方便以后回看。';
  for (const a of [...mistakes.values()].sort((a,b) => b.date.localeCompare(a.date))) {
    const skill = skills.find(s => s.id === a.skillId);
    const q = skill.questions.find(q => q.id === a.questionId);
    const item = document.createElement('details');
    item.append(node('summary', `${skill.title} · ${dateText(a.date)} · 错 ${a.count} 次`));
    if (q.id === currentId) {
      item.append(node('p', '正在复测这道题，提交答案后可回看解析。'));
    } else {
      const link = node('a', `回看第 ${skill.day} 天讲解 →`);
      link.href = lesson(skill);
      item.append(node('p', q.prompt), node('p', '正确答案：' + q.options[q.answer]), node('p', q.explanation), link);
    }
    list.append(item);
  }
}
