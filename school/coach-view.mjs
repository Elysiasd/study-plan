import { advise, classify, recallFacts, tags } from './coach.mjs';
import { skillProfiles } from './profile.mjs';
import { beijingDate } from './session.mjs?v=3';
import { dateShort, dateText } from './dates.mjs?v=1';

const $ = id => document.getElementById(id);
const prompts = {
  today:'今天练什么', why:'为什么这样排', weak:'我该补什么', week:'近 7 天复盘',
  future:'接下来几天', exam:'验收进度', lighter:'减少题量', memory:'我的卡点',
};
function el(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function button(label, fn) {
  const b = el('button',label);
  b.type = 'button';
  b.className = 'text-btn';
  b.onclick = fn;
  return b;
}
function jump(target) {
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
}

export function createCoachView({skills, journal, day, today, preview, memory, getPath, apply}) {
  const titles = new Map(skills.map(s=>[s.id,s.title]));
  const select = $('note-skill');
  let profiles, active, selectedId;
  const current = () => preview || today === beijingDate();
  const newDay = '北京时间日期已变化，请刷新后再操作。';

  function message(id,text) {
    $(id).textContent = text;
    $('memory-warning').textContent = memory.warning;
  }
  function answer(intent) {
    const {notes} = memory.value;
    const reply = advise(intent,{skills,profiles,today,day,notes,plan:active,preview});
    const box = $('reply');
    box.replaceChildren(el('small',prompts[intent] || '我能帮你做什么'),el('p',reply.text));
    if (reply.proposal) {
      box.append(button('预览调整建议 →',()=>{
        setForm({...memory.value.settings,mode:'adaptive',...reply.proposal});
        previewPlan();
        jump($('settings-title'));
      }));
    } else if (reply.action==='notes') {
      box.append(button('查看卡点笔记 →',()=>openNote(reply.id || select.value)));
    } else if (reply.action) {
      const link = el('a',reply.action==='profile' ? '看能力画像 →' : '回到技能复测 →');
      link.href = '#' + reply.action;
      box.append(link);
    }
  }

  function itinerary(plan, draft) {
    $('plan-caption').textContent = draft ? '预览 · 尚未应用' : '当前安排';
    $('itinerary').closest('section').classList.toggle('draft',draft);
    $('itinerary').replaceChildren(...plan.week.map(({date,items},i)=>{
      const row = document.createElement('li');
      const time = el('time',dateShort(date)+' '+ (i===0 ? '今天' : '周'+'日一二三四五六'[new Date(date).getUTCDay()]));
      time.dateTime = date;
      const body = document.createElement('div');
      for (const item of items) body.append(el('strong',titles.get(item.id)),el('p',item.reason));
      if (!items.length) body.append(el('p',i===0 && plan.done>=plan.limit ? '今日已完成，不再加题。' : '暂未排题，留给复盘或休息。'));
      row.append(time,body);
      return row;
    }));
  }
  function setForm(settings) {
    $('path-mode').value = settings.mode;
    $('path-limit').value = String(settings.limit);
    $('focus-one').value = settings.focus[0] || '';
    $('focus-two').value = settings.focus[1] || '';
    $('path-controls').hidden = settings.mode==='standard';
  }
  function readForm() {
    const mode = $('path-mode').value;
    const limit = Number($('path-limit').value);
    const focus = [$('focus-one').value,$('focus-two').value].filter(Boolean);
    return mode==='standard' ? {mode,limit:2,focus:[]} : {mode,limit,focus};
  }
  function previewPlan() {
    const settings = readForm();
    $('path-controls').hidden = settings.mode==='standard';
    const duplicate = new Set(settings.focus).size !== settings.focus.length;
    const changed = JSON.stringify(settings)!==JSON.stringify(memory.value.settings);
    $('apply-path').disabled = duplicate || !changed;
    const draft = changed && !duplicate;
    const plan = draft ? getPath(settings) : active;
    itinerary(plan,draft);
    const first = plan.items[0]?.title;
    message('path-message',duplicate ? '请选两个不同的技能。' : !draft ? '' :
      `预览：今天上限 ${plan.limit} 题。${first ? '先练「'+first+'」。' : '今天没有剩余任务。'}`);
  }
  function allowReplan() {
    return !document.querySelector('#practice input:checked, #exam form') ||
      confirm('重新安排会关闭未提交的题目，确定继续吗？已提交的记录不会变化。');
  }
  $('path-form').onchange = previewPlan;
  $('path-form').onsubmit = event => {
    event.preventDefault();
    if (!current()) return message('path-message',newDay);
    if ($('apply-path').disabled || !allowReplan()) return;
    if (!memory.saveSettings(readForm())) return message('path-message','未能应用，请检查设置。');
    apply();
    message('path-message',preview ? '已在预览中应用，刷新后失效。' : '已应用，返回技能复测即可开始。');
  };

  function recall() {
    const p = profiles.find(s=>s.id===select.value);
    const note = memory.value.notes[select.value];
    const items = [p.count ? `练习 ${p.count} 次，答对 ${p.correct} 次` : '尚未练习'];
    if (p.last) items.push(`${dateText(p.last.date)} ${p.last.correct?'答对':'答错'}`);
    const facts = recallFacts(p.history);
    if (facts.mistakes) items.push(`累计错 ${facts.mistakes} 次，${facts.recoveries} 次在下次到期复测时答对`);
    if (facts.longest) items.push(`答对的复测中，最长间隔 ${facts.longest} 天`);
    if (p.due) items.push(`${dateText(p.due)} 应复测`);
    if (p.exam) items.push(p.exam.correct?'验收通过':'验收未通过');
    if (note) items.push(`笔记更新于 ${dateText(note.date)}`);
    $('recall').textContent = items.join(' · ');
  }
  function loadNote(id) {
    selectedId = select.value = id;
    const note = memory.value.notes[id];
    $('note-tag').value = note?.tag || 'concept';
    $('note-text').value = note?.text || '';
    $('forget-note').hidden = !note;
    message('note-message','');
    recall();
  }
  function openNote(id) {
    if (selectedId !== id && !canSwitch()) return;
    if (selectedId !== id) loadNote(id);
    jump($('note-text'));
  }
  function canSwitch() {
    const saved = memory.value.notes[selectedId];
    return !selectedId || ($('note-text').value === (saved?.text || '') && $('note-tag').value === (saved?.tag || 'concept')) ||
      confirm('切换技能会丢弃未保存的笔记，确定切换吗？');
  }
  select.onchange = () => {
    if (canSwitch()) loadNote(select.value);
    else select.value = selectedId;
  };
  function showNotes() {
    const {notes} = memory.value;
    $('note-count').textContent = `${Object.keys(notes).length} 条笔记`;
    for (const option of select.options) option.textContent = (notes[option.value] ? '已记 · ' : '')+titles.get(option.value);
  }
  function updateNote(note) {
    if (!current()) return message('note-message',newDay);
    if (!memory.setNote(select.value,note)) return message('note-message','未保存，请检查笔记内容或存储状态。');
    $('last-note')?.remove();
    showNotes(); loadNote(select.value); answer('memory');
    message('note-message',note ? '已更新这条笔记。' : '已删除这条笔记。');
  }
  $('note-form').onsubmit = event => {
    event.preventDefault();
    updateNote({date:today,tag:$('note-tag').value,text:$('note-text').value.trim()});
  };
  $('forget-note').onclick = () => { if (confirm('只删除所选技能的笔记？')) updateNote(null); };
  $('memory-tools').hidden = preview;
  $('export-memory').onclick = () => {
    const url = URL.createObjectURL(new Blob([memory.dump()],{type:'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-memory-${today}.json`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  function replaceMemory(text) {
    if (!current()) return message('backup-message',newDay);
    const clear = text===null;
    if (!confirm((clear ? '清除本机的路径偏好和所有卡点笔记' : '用备份替换本机的路径偏好和所有卡点笔记')+'？未保存的草稿也会清空，作答和打卡不变。') || !allowReplan()) return;
    const ok = clear ? memory.clear() : memory.restore(text);
    if (ok) {
      selectedId = null;
      $('ask-text').value = '';
      apply();
    }
    message('backup-message',ok ? clear ? '已恢复标准路径，记忆已清除。' : '已恢复学习记忆。' : '操作失败，未覆盖记忆。请检查文件格式和存储状态。');
  }
  $('clear-memory').onclick = () => replaceMemory(null);
  $('restore-memory').onclick = () => $('import-memory').click();
  $('import-memory').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size>128*1024) return message('backup-message','文件过大，请使用导出的记忆备份。');
    try { replaceMemory(await file.text()); }
    catch { message('backup-message','无法读取备份，原记录未修改。'); }
  };

  for (const [id,name] of titles) {
    select.add(new Option(name,id));
    for (const field of ['focus-one','focus-two']) {
      if (!$(field).length) $(field).add(new Option('不指定',''));
      $(field).add(new Option(name,id));
    }
  }
  for (const [tag,name] of Object.entries(tags)) $('note-tag').add(new Option(name,tag));
  for (const [intent,label] of Object.entries(prompts)) $('quick-asks').append(button(label,()=>answer(intent)));
  $('ask').onsubmit = event => {
    event.preventDefault();
    answer(classify($('ask-text').value));
    $('ask-text').value = '';
  };
  function refresh() {
    profiles = skillProfiles(skills,journal.attempts,journal.assessments,today);
    active = getPath();
    const {settings,notes} = memory.value;
    $('coach-status').textContent = `今天已做 ${active.done} 题 · 上限 ${active.limit} 题`;
    $('mode-status').textContent = settings.mode==='standard' ? '标准路径' : '个性化路径';
    setForm(settings); previewPlan(); answer('today'); showNotes();
    if (!selectedId) loadNote(Object.keys(notes)[0] || active.items[0]?.id || skills[0].id);
    else recall();
  }
  return {refresh,openNote};
}
