import { skillProfiles } from './profile.mjs';
import { growthFromProfiles } from './trends.mjs';
import { dateShort, dateText } from './dates.mjs?v=1';

const $ = id => document.getElementById(id);
const names = {first:'首测', early:'提前练习', retest:'到期复测', assessment:'独立验收'};
const domains = {intent:'意图转译', vector:'向量检索', index:'向量索引', eval:'检索评测', storage:'存储系统', gpu:'GPU 性能', train:'训练系统', infer:'推理系统', go:'Go', python:'Python', node:'TS / Node', container:'Docker / 沙箱', distributed:'分布式'};
const ratio = (n,d) => d ? `${n} / ${d}` : '—';
const needsReview = p => p.status === 'retry' || p.exam?.correct === false;

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function link(text, href) {
  const a = el('a', text);
  a.href = href;
  return a;
}

function showStats(rows) {
  const tested = rows.filter(p => p.count);
  const exams = rows.filter(p => p.exam);
  const retested = rows.reduce((n,p) => n + p.retested, 0);
  const correct = rows.reduce((n,p) => n + p.retestCorrect, 0);
  const stats = [
    ['已练技能', ratio(tested.length,rows.length), '已练 / 全部'],
    ['暂时稳定', ratio(rows.filter(p => p.status === 'stable').length,tested.length), '稳定 / 已练'],
    ['到期复测', ratio(correct,retested), '答对 / 已复测'],
    ['独立验收', ratio(exams.filter(p => p.exam.correct).length,exams.length), '通过 / 已验收'],
  ];
  $('profile-stats').replaceChildren(...stats.map(([name, value, meaning]) => {
    const cell = el('div');
    const dd = el('dd', value);
    dd.append(el('small',value === '—' ? '暂无记录' : meaning));
    cell.append(el('dt',name),dd);
    return cell;
  }));
}

const metrics = {
  stable: ['stable','tested','暂时稳定技能'],
  practice: ['correct','attempts','练习'],
  retest: ['retestCorrect','retested','复测'],
  exam: ['passed','exams','独立验收'],
};

function showGrowth(profiles, today) {
  const metric = $('metric').value;
  const stable = metric === 'stable';
  const [numerator,denominator,title] = metrics[metric];
  const weeks = growthFromProfiles(profiles, today, Number($('range').value));
  const chart = $('growth');
  const note = $('growth-note');
  chart.replaceChildren();
  if (!weeks.some(w => w[denominator])) {
    note.textContent = `这段时间还没有${stable ? '练习' : title}记录。`;
    return;
  }
  // Do not compare this unfinished week with a completed week, or infer a rate
  // improvement from one or two answers. Counts describe practice, not ability.
  const [prev, last] = weeks.slice(-3,-1);
  if (stable) {
    note.textContent = '右侧为暂时稳定数 / 已练数，本周统计到今天。';
    if (prev.attempts && last.attempts) {
      note.textContent = `最近两个完整周，暂时稳定的技能从 ${prev.stable} 项变为 ${last.stable} 项。右侧为稳定数 / 已练数。`;
    }
  } else if (prev[denominator] >= 3 && last[denominator] >= 3) {
    const pct = w => Math.round(100 * w[numerator] / w[denominator]);
    note.textContent = `最近两个完整周，${title}${metric === 'exam' ? '通过率' : '正确率'}从 ${pct(prev)}% 变为 ${pct(last)}%。`;
  } else {
    note.textContent = '最近两个完整周的样本不足，暂不比较。每周至少 3 次才显示周间变化。';
  }
  if (stable) {
    const legend = el('div',undefined,'growth-key');
    legend.append(el('span','暂时稳定'),el('span','已练未稳定'),el('span','未练习'));
    chart.append(legend);
  }
  for (const w of weeks) {
    const row = el('div',undefined,'week-row');
    const current = w === weeks.at(-1);
    const date = el('span', `${dateShort(w.start)} – ${dateShort(w.through)}`, 'week-label');
    date.title = `${dateText(w.start)} 至 ${dateText(w.through)}`;
    if (current) date.append(el('small','本周'));
    const n = w[numerator], d = w[denominator];
    const meter = el('div',undefined,'week-bar');
    if (d) {
      if (stable) {
        const coverage = el('progress',undefined,'coverage');
        coverage.max = profiles.length;
        coverage.value = w.tested;
        coverage.setAttribute('aria-hidden','true');
        meter.append(coverage);
      }
      const bar = el('progress');
      bar.max = stable ? profiles.length : d;
      bar.value = n;
      bar.setAttribute('aria-hidden','true');
      meter.append(bar);
    }
    const result = el('span',d ? ratio(n,d) : '—','week-count');
    if (d && !stable) result.prepend(el('strong', Math.round(100*n/d) + '% '));
    const activity = w.hasEvidence ? `${w.activeDays} 天作答` : '无作答';
    row.append(date,meter,result,el('span',activity,'week-activity'));
    if (!w.hasEvidence) row.classList.add('quiet');
    chart.append(row);
  }
}

function showPriorities(rows, {today, day, lesson, planToday, preview}) {
  const box = $('priorities');
  box.replaceChildren();
  const plan = planToday();
  const weak = rows.filter(needsReview).sort((a,b) =>
    Number(b.regressed) - Number(a.regressed) || (a.due || '').localeCompare(b.due || ''));
  for (const p of weak.slice(0,2)) {
    const why = p.regressed ? '曾经稳定，最近又答错了。' : p.exam?.correct === false ?
      '验收未通过，试着用自己的例子讲一遍。' : '上次练习答错，先回看原理。';
    const item = el('div');
    item.append(el('strong',p.skill.title),el('p',why),link(`回看第 ${p.skill.day} 天 →`, lesson(p.skill)));
    box.append(item);
  }
  const due = rows.filter(p => p.due && p.due <= today).length;
  const exam = !preview && rows.find(p => p.distinct >= 2 && !p.exam && p.skill.day <= day);
  const current = rows.find(p => p.id === plan.items[0]?.id);
  if (plan.done >= plan.limit) box.append(el('p','今日题额已用完，明天再练。'));
  else if (current) {
    const repeat = weak.length === 1 && weak[0] === current;
    const text = repeat ? '这项技能今天轮到复测。' : current.count ? `${current.skill.title} 已到复测时间。` : `先试一道「${current.skill.title}」。`;
    box.append(el('p',text),link(current.count ? '继续复测 →' : '开始首测 →','#study'));
  } else if (exam) {
    box.append(el('p',`${exam.skill.title} 已完成两种练习，可以尝试独立验收。`),link('查看验收入口 →','#study'));
  } else if (due) box.append(el('p',`有 ${due} 项已到期，按今日练习队列安排。`),link('查看今日练习 →','#study'));
  else if (!weak.length) {
    const next = rows.map(p=>p.due).filter(Boolean).sort()[0];
    const fresh = rows.find(p=>!p.count && p.skill.day <= day);
    if (fresh) box.append(el('p','有已开放的技能尚未首测，按今日练习顺序进行。'),link('查看今日练习 →','#study'));
    else if (next) box.append(el('p',`下一次复测在 ${dateText(next)}，今天不用额外加题。`));
    else box.append(el('p',`这一领域从第 ${rows[0].skill.day} 天开放。完成首测后，这里会给出复习建议。`));
  }
}

function showRows(rows, {today, day, lesson, labels}) {
  const filters = {all:()=>true, attention:needsReview, due:p=>p.due && p.due<=today,
    review:p=>p.status==='review',stable:p=>p.status==='stable',unseen:p=>!p.count};
  const list = $('skill-rows');
  list.replaceChildren();
  for (const p of rows.filter(filters[$('state-filter').value])) {
    const {skill} = p;
    const detail = el('details');
    const summary = el('summary',undefined,'skill-grid');
    const name = el('strong',skill.title);
    const state = p.regressed ? '已回落' : !p.count && skill.day > day ? '未开放' : labels[p.status];
    const due = !p.due ? '—' : p.due <= today ? '已到期' : dateShort(p.due);
    const exam = p.exam ? (p.exam.correct ? '通过' : '未通过') : '未验收';
    summary.append(name,el('span',state,`flag ${p.status}`));
    for (const [label,value] of [['练习答对',ratio(p.correct,p.count)], ['复测答对',ratio(p.retestCorrect,p.retested)], ['独立验收',exam], ['下次复测',due]]) {
      const cell = el('span',value,'reading');
      cell.prepend(el('small',label+' '));
      summary.append(cell);
    }
    const body = el('div',undefined,'evidence-body');
    const intro = el('div',undefined,'line');
    intro.append(el('p',p.count ? `做过 ${p.distinct} 道不同练习 · 连续答对 ${p.streak} 次` : '还没有练习记录。'),
      link(`第 ${skill.day} 天讲解 →`,lesson(skill)));
    body.append(intro);
    if (p.history.length) {
      const log = el('ol');
      for (const h of p.history.slice().reverse()) {
        const exam = h.type === 'assessment';
        const grade = exam ? (h.correct ? '通过' : '未通过') : (h.correct ? '答对' : '答错');
        const line = el('li');
        const time = el('time', dateShort(h.date));
        time.dateTime = h.date;
        line.append(time,el('span',names[h.type]),el('b',grade,h.correct?'correct':'retry'),
          el('span',exam ? '单独计分' : `${labels[h.status]} · ${dateText(h.due)}再测`));
        log.append(line);
      }
      body.append(log);
    }
    detail.append(summary,body);
    list.append(detail);
  }
  if (!list.childElementCount) list.append(el('p','没有符合筛选条件的技能。','no-match'));
}

export function createGrowthView(context) {
  const { skills, journal, today } = context;
  for (const [key, title] of Object.entries(domains)) {
    if (skills.some(s => context.topics.get(s.day) === title)) $('domain').add(new Option(title,key));
  }
  let rows;
  function refresh() {
    const group = $('domain').value;
    const visible = skills.filter(s => group === 'all' || domains[group] === context.topics.get(s.day));
    const profiles = skillProfiles(visible,journal.attempts,journal.assessments,today);
    rows = profiles.map((p,i) => ({ ...p, skill:visible[i] }));
    showStats(rows);
    showGrowth(rows,today);
    showPriorities(rows,context);
    showRows(rows,context);
  }
  $('domain').onchange = refresh;
  $('metric').onchange = $('range').onchange = () => showGrowth(rows,today);
  $('state-filter').onchange = () => showRows(rows,context);
  return { refresh };
}
