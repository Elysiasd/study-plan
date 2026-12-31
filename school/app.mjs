import { skills as backendSkills } from './skills.mjs?v=3';
import { skills as infraSkills } from './infra-skills.mjs';
import { summarize } from './schedule.mjs?v=5';
import { dailyPlan } from './daily.mjs?v=4';
import { renderWeek, renderMistakes } from './insights.mjs';
import { beijingDate, dayNumber, openJournal, questionFor } from './session.mjs?v=4';
import { connectJournal } from './connection.mjs';
import { renderExam } from './exam.mjs';
import { dateText } from './dates.mjs?v=1';

const $ = id => document.getElementById(id);
const panel = $('practice');
const params = new URLSearchParams(location.search);
const legacy = params.get('track') === 'backend';
let skills = legacy ? backendSkills : infraSkills;
const catalog = [...infraSkills,...backendSkills];
const preview = params.has('today');
const date = params.get('today');
const today = preview ? date : beijingDate();
const labels = { new: '未测', retry: '需巩固', review: '待复测', stable: '暂时稳定' };
const summary = skill => summarize(skill.id, journal.attempts, today);
function query(backend) {
  const q = new URLSearchParams();
  if (preview) q.set('today',today);
  if (backend) q.set('track','backend');
  return q.size ? '?' + q : '';
}
const lesson = skill => `../${query(legacy)}#day/${skill.day}`;
const journal = openJournal(() => preview ? { getItem: () => null, setItem() {} } : localStorage, catalog, skills);
let day, cloud, profile, topics, memory, learningPath, coach, noteTarget;

// Keep the practice and assessment forms mounted when switching views. The
// optional report never owns a second journal, network client or persisted score.
async function view() {
  const showing = location.hash === '#profile';
  const teaching = location.hash === '#coach';
  const title = showing ? '个人能力画像' : teaching ? 'AI 班主任' : '技能复测';
  document.title = `${title} · 个人 AI 学校`;
  document.querySelector('h1').textContent = title;
  $('study-intro').hidden = showing || teaching;
  $('study-view').hidden = showing || teaching;
  $('coach-view').hidden = !teaching;
  $('domain').hidden = !showing;
  $('profile-view').hidden = !showing;
  for (const link of document.querySelectorAll('.school-nav a')) {
    if (link.hash === (showing ? '#profile' : teaching ? '#coach' : '#study')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  syncRail();
  if (teaching) {
    try {
      if (!memory) throw Error('no memory module');
      const { createCoachView } = await import('./coach-view.mjs');
      if (location.hash !== '#coach') return;
      coach ??= createCoachView({skills,journal,today,day,preview,memory,getPath,apply:()=>showQuestion()});
      coach.refresh();
      $('coach-content').hidden = false;
      $('coach-loading').hidden = true;
      if (noteTarget) coach.openNote(noteTarget);
    } catch {
      $('coach-loading').hidden = false;
      $('coach-loading').textContent = '班主任暂时无法加载，原有练习仍可使用。请刷新重试。';
    } finally { noteTarget = null; }
    return;
  }
  if (!showing) return;
  try {
    const { createGrowthView } = await import('./growth-view.mjs?v=2');
    profile ??= createGrowthView({skills, journal, day, today, lesson, labels, planToday, preview, topics});
    profile.refresh();
    $('profile-loading').hidden = true;
    $('profile-content').hidden = false;
  } catch {
    $('profile-loading').hidden = false;
    $('profile-loading').textContent = '画像暂时无法加载，请刷新重试。技能复测仍可使用。';
  }
}

// 侧栏的当前位置标记跟随当前页滑动。
function syncRail(immediate) {
  const nav = document.querySelector('.school-nav');
  const ind = nav?.querySelector('.rail-ind'), on = nav?.querySelector('a[aria-current="page"]');
  if (!ind || !on) return;
  const snap = immediate || !nav.classList.contains('rail-ready');
  if (snap) ind.style.transition = 'none';
  ind.style.width = on.offsetWidth + 'px';
  ind.style.height = on.offsetHeight + 'px';
  ind.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`;
  if (snap) { void ind.offsetWidth; ind.style.transition = ''; nav.classList.add('rail-ready'); }
}
window.addEventListener('resize', () => syncRail(true));

const deferKey = legacy ? 'studyplan.school.defer.v1' : 'studyplan.school.infra.defer.v1';
let deferWarning = '';
let deferred = [];
if (!preview) {
  try {
    const saved = JSON.parse(localStorage.getItem(deferKey));
    if (saved?.date === today && Array.isArray(saved.ids)) deferred = saved.ids;
  } catch { deferWarning = '无法读取暂缓记录。'; }
}

function saveDeferred(ids) {
  deferred = ids;
  if (preview) return;
  try {
    if (ids.length) localStorage.setItem(deferKey, JSON.stringify({date: today, ids}));
    else localStorage.removeItem(deferKey);
    deferWarning = '';
  } catch { deferWarning = '无法保存暂缓设置，本次更改仅在当前页面有效。'; }
}

// The effective journal and deferrals are replaced (not mutated) on changes.
// Reuse one seven-day replay for the practice form, progress panel and coach.
let cachedPath;
function getPath(settings = memory.value.settings) {
  const key = JSON.stringify(settings);
  if (cachedPath?.records !== journal.records || cachedPath.deferred !== deferred || cachedPath.key !== key) {
    const plan = learningPath({skills,attempts:journal.attempts,assessments:journal.assessments,
      today,dayNumber:day,deferredIds:deferred,settings});
    cachedPath = {records:journal.records,deferred,key,plan};
  }
  return cachedPath.plan;
}

function planToday() {
  if (memory?.value.settings.mode === 'adaptive') return getPath();
  return dailyPlan(skills, journal.attempts, today, day, deferred, journal.assessments);
}

function progress(active, currentId) {
  const {done, limit, overflow, postponed, items} = planToday();
  $('daily').textContent = `今日已做 ${done} 题 · 上限 ${limit} 题` + (overflow ? ` · 另有 ${overflow} 题顺延` : '');
  const bar = $('daily-bar');
  if (bar) {
    bar.style.width = (limit ? Math.min(100, Math.round(done / limit * 100)) : 0) + '%';
    const wrap = bar.parentElement;
    wrap.setAttribute('aria-valuemax', limit);
    wrap.setAttribute('aria-valuenow', Math.min(done, limit));
  }
  $('restore').hidden = !postponed.length || done >= limit;
  $('restore').textContent = `恢复暂缓（${postponed.length}）`;
  if (!preview) renderExam(skills, journal, today, day, done < limit, record => {
    if (!recordAnswer(record)) return false;
    showQuestion();
    return true;
  });
  if (location.hash === '#profile') profile?.refresh();
  if (location.hash === '#coach') coach?.refresh();
  $('study-path').hidden = memory?.value.settings.mode !== 'adaptive';
  if (!$('study-path').hidden) {
    const link = document.createElement('a');
    link.href = '#coach';
    link.textContent = '个性化路径 →';
    const reason = items[0] && items[0] === active ? getPath().reasons[active.id] : '';
    $('study-path').replaceChildren(link, reason ? ' · ' + reason : '');
  }
  renderWeek(skills, journal.attempts, today);
  renderMistakes(skills, journal.attempts, today, lesson, currentId);
  $('warning').textContent = [journal.warning, deferWarning].filter(Boolean).join(' ');
  $('reset').hidden = preview || !(journal.records.length || journal.warning || deferred.length || deferWarning);
  const tested = skills.filter(s => summary(s).count > 0).length;
  $('total').textContent = `已测 ${tested} / ${skills.length}`;
  $('progress').replaceChildren(...skills.map(skill => {
    const { status, due } = summary(skill);
    const li = document.createElement('li');
    if (skill === active) li.setAttribute('aria-current', 'step');
    const link = document.createElement('a');
    link.href = lesson(skill);
    link.textContent = skill.title;
    const detail = document.createElement('span');
    let when = skill.day > day ? '未开放' : due ? (due <= today ? '已到期' : dateText(due) + '再测') : (skill.day <= day ? '可首测' : '未开放');
    if (postponed.includes(skill)) when = '今日暂缓';
    else if (skill.day <= day && !items.includes(skill) && (!due || due <= today)) when = '已顺延';
    detail.textContent = `第 ${skill.day} 天 · ${status === 'new' ? '' : labels[status] + ' · '}${when}`;
    li.append(link, detail);
    return li;
  }));
}

function recordAnswer(record) {
  const { done, limit } = planToday();
  if (done >= limit || (!preview && today !== beijingDate()) || !journal.add(record)) {
    $('warning').textContent = '日期或记录已变化，本次未写入。请刷新后重试。';
    return false;
  }
  void cloud?.sync();
  return true;
}

function showQuestion(focus = false) {
  const { items: [skill], overflow, postponed } = planToday();
  const q = skill && questionFor(skill, journal.attempts);
  progress(skill, q?.id);
  if (!skill) {
    const dates = skills.filter(s => s.day <= day).map(s => summary(s).due).filter(Boolean).sort();
    panel.innerHTML = '<h2>今天没有待练习的题</h2><p></p><div class="actions"><a href="../#today">返回今日学习 →</a></div>';
    if (overflow || postponed.length) panel.querySelector('h2').textContent = '今天的练习到这里';
    panel.querySelector('p').textContent = overflow || postponed.length
      ? '剩余技能会在明天重新排队，暂缓不计入成绩。'
      : dates.length ? `下次复测：${dateText(dates[0])}。新技能会按课表开放。` : `第 ${skills[0].day} 天开始首测，先按课表学习吧。`;
    if (focus) {
      const heading = panel.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus();
    }
    return;
  }
  const {status} = summary(skill);
  const reason = { new: '首测', retry: '上次答错，换题巩固', review: '间隔复测', stable: '一周回顾' }[status];
  panel.innerHTML = `<p class="eyebrow">第 ${skill.day} 天 · ${reason}</p>
    <h2 tabindex="-1"></h2><p id="prompt"></p>
    <form><fieldset aria-labelledby="prompt"></fieldset>
    <div class="actions"><button type="submit" class="btn primary">提交答案</button><button type="button" id="defer">今天先跳过</button><a href="${lesson(skill)}">回看第 ${skill.day} 天讲解 →</a></div></form>`;
  panel.querySelector('h2').textContent = skill.title;
  $('prompt').textContent = q.prompt;
  const form = panel.querySelector('form');
  q.options.forEach((text, i) => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    Object.assign(radio, {type:'radio', name:'answer', value:String(i), required:true});
    label.append(radio, text);
    form.querySelector('fieldset').append(label);
  });
  if (focus) panel.querySelector('h2').focus();
  $('defer').onclick = () => {
    if (!preview && today !== beijingDate()) return location.reload();
    saveDeferred([...deferred, skill.id]);
    showQuestion(true);
  };
  form.onsubmit = event => {
    event.preventDefault();
    const chosen = Number(new FormData(form).get('answer'));
    const correct = chosen === q.answer;
    if (!recordAnswer({skillId:skill.id, questionId:q.id, date:today, correct, choice:chosen})) return;
    progress(skill);
    const { due, status } = summary(skill);
    const more = planToday().items.length > 0;
    form.remove();
    panel.insertAdjacentHTML('beforeend', `<div class="result ${correct ? 'is-ok' : 'is-bad'}"><strong tabindex="-1" class="${correct ? 'correct' : 'retry'}">${correct ? '答对了' : '这次没答对'}</strong>
      <p id="choice"></p><p id="answer"></p></div><p id="why"></p>
      <p class="eyebrow">${labels[status]} · ${dateText(due)}再测</p>
      <div class="actions">${more ? '<button type="button" class="btn primary">下一题</button>' : '<a class="btn primary" href="../#today">返回今日学习</a>'}
      <a href="${lesson(skill)}">回看第 ${skill.day} 天讲解 →</a></div>`);
    if (!correct) $('choice').textContent = '你的选择：' + q.options[chosen];
    else $('choice').remove();
    $('answer').textContent = '正确答案：' + q.options[q.answer];
    $('why').textContent = q.explanation;
    if (more) panel.querySelector('button').onclick = () => showQuestion(true);
    if (memory) {
      const note = memory.value.notes[skill.id];
      if (note) {
        const recall = document.createElement('p');
        recall.id = 'last-note';
        recall.className = 'coach-tip';
        recall.textContent = `上次笔记（${dateText(note.date)}）：${note.text}`;
        panel.append(recall);
      }
      const a = document.createElement('a');
      a.id = 'remember';
      a.href = '#coach';
      a.textContent = note ? '更新卡点笔记 →' : '记下这次的卡点 →';
      a.onclick = () => { noteTarget = skill.id; };
      panel.append(a);
    }
    panel.querySelector('strong').focus();
  };
}

async function start() {
  if (preview) {
    if (!/^20\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || !new Date(date).toISOString().startsWith(date)) {
      panel.textContent = '预览日期无效，请使用 YYYY-MM-DD。';
      return;
    }
    $('exam-note').textContent = '日期预览不开放独立验收题。';
    $('privacy').textContent = '日期预览：不读取或保存个人记录。';
  }
  $('basics-link').href = 'challenge.html?topic=basics' + (preview ? '&today='+today : '');
  $('challenge-link').hidden = legacy;
  $('challenge-link').href = 'challenge.html'+query(false);
  $('track-switch').href = './'+query(!legacy)+'#study';
  $('track-switch').textContent = legacy ? '回到 AI Infra 主线 →' : '旧版后端复测与记录 →';
  $('track-label').textContent = legacy ? '后端选修 · 旧版' : '向量数据库与 AI Infra';
  $('study-intro').textContent = `${skills.length} 项技能 · ${skills.length*2} 道练习 · ${skills.length} 道独立验收题。按课表开放，不影响打卡。`;
  const plan = await StudyCourse.load('../',legacy);
  // Stored skill IDs and source lesson IDs are stable. Only the calendar day moves.
  const calendarDays = new Map(plan.days.filter(d => d.lessonId).map(d => [d.lessonId, d.n]));
  skills = skills.map(s => ({...s, day:calendarDays.get(s.day)}));
  day = dayNumber(plan.start, today);
  topics = new Map(plan.days.map(d => [d.n, d.mod]));
  $('date').textContent = `${preview ? '预览 · ' : ''}${dateText(today)} 北京时间`;
  $('week').onchange = () => renderWeek(skills, journal.attempts, today);
  $('restore').onclick = () => {
    if (!preview && today !== beijingDate()) return location.reload();
    saveDeferred([]);
    showQuestion(true);
  };
  $('reset').onclick = () => {
    if (!confirm('停止两条路线共用的作答同步，并只清除当前路线的本机记录？另一条路线的数据会保留。未同步的记录会丢失。私库历史及打卡不变，重新启用可恢复云端记录。')) return;
    cloud?.stop();
    if (journal.clear()) {
      saveDeferred([]);
      showQuestion(true);
    } else $('warning').textContent = '无法清除记录，请刷新后重试。';
  };
  try {
    const [{ openMemory }, path] = await Promise.all([import('./memory.mjs?v=2'),import('./path.mjs?v=2')]);
    learningPath = path.learningPath;
    memory = openMemory(()=>localStorage, skills, preview, legacy ? undefined : 'studyplan.school.infra.memory.v1');
    $('memory-warning').textContent = memory.warning;
  } catch {
    $('memory-warning').textContent = '个性化模块加载失败，暂时使用标准路径。';
  }
  if (!preview) {
    cloud = connectJournal(journal, catalog, today, () => showQuestion());
    await cloud.sync();
  }
  showQuestion();
  window.addEventListener('hashchange', () => {
    void view();
    document.querySelector('h1').focus({preventScroll:true});
    window.scrollTo({top:0, behavior:'instant'});
  });
  await view();
}
start().catch(() => { panel.textContent = '无法加载练习，请检查网络后刷新重试。'; });
