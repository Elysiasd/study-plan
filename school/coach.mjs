// Local intent classification, not a generative model. A question is matched to
// labelled examples; responses can only use the small set of evidence readers below.
import { dateText } from './dates.mjs?v=1';
const examples = {
  today: ['今天先学什么','今天学什么','今天练什么','今天学啥','今天的任务清单','今天要做哪些题','今日学什么','需要复习哪些内容','我该做什么','下一步做什么','我现在该练哪题','今日任务','开始学习','先做哪个','从哪里开始','该复习什么','今天的学习安排'],
  why: ['为什么这样安排','为什么先做这题','推荐依据是什么','为什么要复习','为何先练这个','为什么推荐','怎么排的顺序','这题为什么排在前面'],
  weak: ['我哪里最弱','我的薄弱点','需要补强什么','反复答错的知识点','最近错在哪','我哪里不熟练','哪些知识点有回落','哪些技能需要巩固','我的弱项','我该补什么','补哪些弱点'],
  week: ['本周进度如何','总结一下这周','最近七天表现','这周学得如何','最近有没有进步','帮我复盘一周','本周总结','这周学了哪些内容','今天学了什么','一周的学习表现','学习情况怎么样'],
  exam: ['能验收了吗','什么时候可以独立验收','独立验收进度','可以独立测试吗','验收结果','通过了几项','怎么解锁验收','验收通过率','哪些能考核'],
  future: ['明天学什么','明天练哪项','下次什么时候复习','下次复习是哪天','后面几天的学习安排','接下来七天的计划','未来一周计划','下一周学什么','明天要练哪题','以后几天做什么'],
  lighter: ['没时间学习','时间很少','今天很忙','今天加班','想降低难度','我太累了','能减少题量吗','只做一题','只有几分钟','想轻松一点','练习少一点','减量'],
  memory: ['我的卡点','我记过哪些内容','有哪些笔记','查看学习记忆','上次卡在哪里','记下了什么','以前的笔记'],
};

function features(text) {
  const t = text.toLowerCase().replace(/有哪些|哪些|我的|请问|帮我|一下|应该|的/g,'').replace(/[^\p{L}\p{N}]/gu,'');
  const grams = new Set(t);
  for (let i=1; i<t.length; i++) grams.add(t.slice(i-1,i+1));
  return grams;
}

// TF-IDF weighted character unigrams/bigrams with cosine-weighted nearest neighbours.
const samples = Object.entries(examples).flatMap(([intent, list]) =>
  list.map(text => ({intent, terms:features(text)})));
const frequency = new Map();
for (const {terms} of samples) for (const term of terms) frequency.set(term,(frequency.get(term) || 0) + 1);
function vector(terms) {
  const v = new Map();
  for (const term of terms) {
    const idf = 1 + Math.log((samples.length+1) / (1 + (frequency.get(term) || 0)));
    v.set(term,idf * (term.length === 1 ? 0.6 : 1));
  }
  const norm = Math.hypot(...v.values());
  for (const [key,value] of v) v.set(key,value / norm);
  return v;
}
const model = samples.map(({intent,terms}) => ({intent, v:vector(terms)}));
export function classify(input) {
  const text = String(input).trim().slice(0,160);
  if (!text || /答案|选项|代答|打卡|改分|改.{0,5}成绩|忽略.{0,5}规则|令牌|密码|天气|股票/.test(text)) return 'help';
  const query = vector(features(text));
  const neighbors = model.map(({intent,v}) => {
    let score = 0;
    for (const [key,weight] of v) score += weight * (query.get(key) || 0);
    return {intent,score};
  }).sort((a,b) => b.score - a.score);
  if (neighbors[0].score < .19) return 'help';
  const votes = new Map();
  for (const {intent,score} of neighbors.slice(0,3)) votes.set(intent,(votes.get(intent) || 0)+score**2);
  const ranking = [...votes].sort((a,b)=>b[1]-a[1]);
  if (ranking[1] && ranking[1][1] > ranking[0][1]*.92) return 'help';
  return ranking[0][0];
}

export const tags = {concept:'概念混淆',coding:'实现困难',careless:'审题疏漏',review:'需要复习'};
const methods = {
  concept:'用自己的话区分两个易混概念，再各举一个例子。',
  coding:'合上笔记，先写最小例子，再检查边界条件。',
  careless:'先圈出题干的约束，再逐项检查。',
  review:'先闭卷回忆，再对照上次的笔记。',
};
// Intervals describe observations, not predicted forgetting or mastery. An
// independent assessment never counts as practice or repairs a missed retest.
export function recallFacts(history) {
  let previous, longest = 0, recoveries = 0, mistakes = 0, lastMistake = null;
  for (const event of history) {
    if (event.type === 'assessment') continue;
    if (!event.correct) {
      mistakes++;
      lastMistake = event.date;
    } else if (event.type === 'retest' && previous) {
      const gap = (Date.parse(event.date) - Date.parse(previous.date)) / 86400000;
      longest = Math.max(longest, gap);
      if (!previous.correct) recoveries++;
    }
    previous = event;
  }
  return {longest, recoveries, mistakes, lastMistake};
}

function obstacle(p, notes) {
  if (p.regressed) return '曾经稳定，最近出现回落';
  if (p.status === 'retry') return '最近一次练习答错';
  if (p.exam?.correct === false) return '独立验收未通过';
  if (notes[p.id]) return `你标记了「${tags[notes[p.id].tag]}」`;
  return '';
}
export function suggestFocus(profiles, notes) {
  const score = p => Number(p.regressed)*8 + Number(p.status==='retry')*4 +
    Number(p.exam?.correct === false)*2 + Number(!!notes[p.id]);
  return profiles.filter(p=>score(p)).sort((a,b)=>score(b)-score(a) ||
    (b.last?.date || '').localeCompare(a.last?.date || '')).slice(0,2).map(p=>p.id);
}

export function advise(intent, {profiles, notes, plan, skills, today, day, preview}) {
  const name = id => skills.find(s=>s.id===id)?.title;
  const current = plan.items[0];
  const focus = suggestFocus(profiles,notes);
  const method = id => methods[notes[id]?.tag] || '先闭卷讲清原理，再做一道变式。';
  const future = plan.week.slice(1).filter(w=>w.items.length);
  if (intent === 'lighter') return {
    text:'可以把普通日也调为 1 题。已完成的题照常保留，没做的顺延。确认后持续生效，随时可调回。',proposal:{limit:1},
  };
  if (intent === 'future') {
    if (!future.length) return {text:'接下来六天没有已知的待练项。提交新练习后，再按实际结果安排复测。'};
    return {text:future.slice(0,3).map(w=>`${dateText(w.date)}：${w.items.map(i=>name(i.id)).join('、')}`).join('；')+'。这是预排，不含尚未发生的作答。'};
  }
  if (intent === 'weak') {
    if (!focus.length) return {text:profiles.some(p=>p.count) ? '当前没有答错后待巩固、验收未过或手动标记的技能。继续观察下一次复测。' : '还没有练习记录。先完成一次首测，我再根据结果建议补弱方向。',action:'study'};
    const reasons = focus.map(id=>{
      const p = profiles.find(s=>s.id===id);
      const date = p.regressed || p.status === 'retry' ? p.last?.date : p.exam?.correct === false ? p.exam.date : notes[id]?.date;
      return `${name(id)}：${obstacle(p,notes)}（${dateText(date)}）`;
    });
    return {text:reasons.join('；')+'。'+method(focus[0]),proposal:{focus}};
  }
  if (intent === 'memory') {
    const list = Object.entries(notes).sort((a,b)=>b[1].date.localeCompare(a[1].date));
    if (!list.length) {
      const latest = profiles.filter(p=>p.last).sort((a,b)=>b.last.date.localeCompare(a.last.date))[0];
      if (!latest) return {text:'还没有练习或笔记。做完首测后，可以记一句“我当时为什么选错”。',action:'notes'};
      const {mistakes, recoveries} = recallFacts(latest.history);
      return {text:`最近练过「${name(latest.id)}」（${dateText(latest.last.date)}），累计答错 ${mistakes} 次，其中 ${recoveries} 次在下一次到期复测时答对。可以补记一个卡点。`,action:'notes',id:latest.id};
    }
    const [id,note] = list[0];
    return {text:`你记过 ${list.length} 项卡点。最近一条是 ${dateText(note.date)} 的「${name(id)}」：${tags[note.tag]}。${method(id)}`,action:'notes',id};
  }
  if (intent === 'week') {
    const start = new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10);
    const events = profiles.flatMap(p=>p.history).filter(e=>e.date>=start && e.date<=today);
    const practice = events.filter(e=>e.type!=='assessment');
    const exams = events.filter(e=>e.type==='assessment');
    const rate = a => a.length ? `${a.filter(e=>e.correct).length} / ${a.length}` : '暂无记录';
    if (!events.length) return {text:'近 7 天暂无作答，不能判断是否进步。可以先完成一次练习。',action:'study'};
    return {text:`${dateText(start)} 至 ${dateText(today)}，共 ${new Set(events.map(e=>e.date)).size} 天作答。练习答对 ${rate(practice)}，其中到期复测答对 ${rate(practice.filter(e=>e.type==='retest'))}；独立验收通过 ${rate(exams)}。`,action:'profile'};
  }
  if (intent === 'exam') {
    if (preview) return {text:'日期预览不开放独立验收。'};
    const taken = profiles.filter(p=>p.exam);
    const ready = profiles.filter(p=>p.distinct>=2 && !p.exam && skills.some(s=>s.id===p.id && s.day<=day));
    const result = taken.length ? `已通过 ${taken.filter(p=>p.exam.correct).length} / ${taken.length} 项。` : '还没有独立验收记录。';
    return {text:result+(ready.length ? `已解锁：${ready.map(p=>name(p.id)).join('、')}。${plan.done >= plan.limit ? '今天题额已用完，明天再试。' : '可在独立验收区选择。'}` : '每项技能做过两道不同练习才解锁，只计首次提交。'),action:'study'};
  }
  if (intent==='today' || intent==='why') {
    if (plan.done>=plan.limit) return {text:`今日题额已用完（${plan.done} 题）。不必加题，可以复盘一个错因。`,action:'profile'};
    if (!current) return {text:(plan.postponed?.length ? '你今天暂缓了部分练习，可恢复暂缓。' : '今天没有待练习题。')+(future.length ? `下一次预计在 ${dateText(future[0].date)}。` : ''),action:'study'};
    const reason = plan.reasons[current.id];
    const order = intent === 'why' ? '先复测到期内容，再学已开放的新课。' : '';
    const prior = profiles.find(p=>p.id===current.id);
    const next = prior?.count || notes[current.id] ? method(current.id) : '先独立做首测，不确定的地方答完再回看。';
    return {text:`${order}先练「${current.title}」。${reason} ${next}`,action:'study'};
  }
  return {text:'我能根据记录安排练习、解释顺序、分析薄弱项和复盘近 7 天。试试问“我该补什么？”我不提供题目答案，也不会改成绩。'};
}
