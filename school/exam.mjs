// Independent transfer check: no practice score, hint, or automatic second try.
import { dateText } from './dates.mjs?v=1';
const $ = id => document.getElementById(id);
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export function renderExam(skills, journal, today, day, capacity, submit) {
  const results = journal.assessments.filter(a => a.date <= today);
  const attempted = new Map(results.map(a => [a.skillId, a]));
  $('exam-score').textContent = results.length ? `首次通过 ${results.filter(a => a.correct).length} / ${results.length}` : '尚未验收';
  const eligible = skills.filter(s => !attempted.has(s.id) && s.day <= day &&
    s.questions.every(q => journal.attempts.some(a => a.questionId === q.id && a.date <= today)));
  const box = $('exam');
  box.replaceChildren();
  if (eligible.length && capacity) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', '选择验收技能');
    for (const skill of eligible) select.add(new Option(skill.title, skill.id));
    const start = node('button', '开始验收');
    start.className = 'btn sm';
    start.onclick = () => question(eligible[select.selectedIndex]);
    box.append(select, start);
  } else if (eligible.length) {
    box.textContent = `已解锁 ${eligible.length} 项。今天的题额已用完，明天可验收。`;
  } else if (results.length === skills.length) box.textContent = '全部技能已完成独立验收。';
  const history = $('exam-history');
  history.replaceChildren();
  for (const result of results.slice().reverse()) {
    const skill = skills.find(s => s.id === result.skillId);
    const q = skill.assessment;
    const item = document.createElement('details');
    item.append(node('summary', `${result.correct ? '通过' : '未通过'} · ${skill.title} · ${dateText(result.date)}`),
      node('p', q.prompt), node('p', '你的选择：' + q.options[result.choice]),
      node('p', '正确答案：' + q.options[q.answer]), node('p', q.explanation));
    history.append(item);
  }

  function question(skill) {
    const q = skill.assessment;
    const form = document.createElement('form');
    const prompt = node('p', q.prompt);
    prompt.id = 'exam-prompt';
    prompt.tabIndex = -1;
    const fields = document.createElement('fieldset');
    fields.setAttribute('aria-labelledby', prompt.id);
    q.options.forEach((option, index) => {
      const input = document.createElement('input');
      Object.assign(input, {type:'radio',name:'exam',value:String(index),required:true});
      const label = document.createElement('label');
      label.append(input, option);
      fields.append(label);
    });
    const button = node('button', '提交验收');
    button.className = 'btn primary';
    form.append(node('h3', skill.title), prompt, fields, button);
    box.replaceChildren(form);
    prompt.focus();
    form.onsubmit = event => {
      event.preventDefault();
      const choice = Number(new FormData(form).get('exam'));
      if (!submit({kind:'assessment', skillId:skill.id,questionId:q.id,date:today,choice,correct:choice === q.answer})) return;
      const result = history.firstElementChild;
      result.open = true;
      result.querySelector('summary').focus();
    };
  }
}
