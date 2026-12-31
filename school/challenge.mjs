import {attachExperiment} from './foundation-code.mjs?v=1';
import { foundations } from './foundations.mjs?v=2';
import { catalog, foundationLab, labKey, renderChoices } from './foundation-lab.mjs?v=1';
import { beijingDate } from './session.mjs?v=4';
import { challenge } from './challenge-model.mjs?v=1';
import { createPlot } from './challenge-plot.mjs?v=1';
const $ = (s) => document.querySelector(s),
  panel = $('#panel'),
  form = $('#answer'),
  submit = $('#submit'),
  message = $('#message');
const params = new URLSearchParams(location.search),
  preview = params.has('today');
const date = preview ? params.get('today') : beijingDate();
if (
  !/^20\d\d-\d\d-\d\d$/.test(date) ||
  !Number.isFinite(Date.parse(date)) ||
  !new Date(date).toISOString().startsWith(date)
) {
  $('h1').textContent = '预览日期无效';
} else {
  if (preview)
    for (const a of document.querySelectorAll('.course a')) {
      const u = new URL(a.href);
      u.searchParams.set('today', date);
      a.href = u;
    }
  const topic = params.get('topic') || 'vector';
  if (topic === 'vector') start(topic);
  else {
    const cases = foundations(date);
    if (cases.has(topic)) start(topic, cases.get(topic));
    else {
      document.title = '基础实验 · 飞行手记';
      $('#subject').textContent = '基础回查';
      catalog(cases, preview, date);
    }
  }
}
function start(topic, item) {
  const key = labKey(topic, date);
  const { data, ids, cut, testTruth, configs, displayed, probe, ranks, N, G, K, D, grade, choices } = item
    ? foundationLab(topic, date, item)
    : challenge(date);
  const labTitle = item ? item.title : '向量检索 · 过滤与 Top-K';
  const previewArg = preview ? '&today=' + date : '';
  document.title = labTitle + ' · 飞行手记';
  if (item) {
    const back = document.querySelector('.course .brand');
    back.href = '?topic=basics' + previewArg;
    $('#brand-text').textContent = '基础实验';
    document.querySelector('#subject').textContent = item.domain;
    document.querySelector('#source').hidden = false;
    document.querySelector('#source').href = '../?track=backend' + previewArg + '#lesson/' + topic;
  }

  const state = { progress: 0, tries: [0, 0, 0, 0], work: {}, records: [], log: [] };
  const warn = $('#warn'),
    stamp = $('#stamp');
  let raw = null,
    canWrite = !preview;
  function fresh() {
    if (preview || beijingDate() === date) return true;
    warn.textContent = '北京时间已跨日。请刷新进入今天的实验，旧记录不能补作今天的打卡。';
    $('#check').hidden = true;
    return false;
  }
  function conflict() {
    canWrite = false;
    $('#check').hidden = true;
    warn.textContent = '记录已在另一页更改。请刷新以读取最新进度，当前页不会覆盖它。';
  }
  function storageError() {
    $('#check').hidden = true;
    stamp.textContent = '未保存';
    warn.textContent = '无法保存，请检查存储权限或空间。本页仍可作答并导出。';
  }
  // Rebuild the score from the submission log instead of trusting a stored completion flag.
  function restore() {
    if (preview) {
      stamp.textContent = '预览 · 不保存';
      return;
    }
    try {
      raw = localStorage.getItem(key);
    } catch {
      canWrite = false;
      storageError();
      return;
    }
    if (raw === null) return;
    try {
      const saved = JSON.parse(raw);
      if (
        saved.date !== date ||
        !Array.isArray(saved.log) ||
        !saved.work ||
        typeof saved.work !== 'object' ||
        Array.isArray(saved.work)
      )
        throw Error();
      const records = [],
        tries = [0, 0, 0, 0];
      for (const entry of saved.log) {
        const n = records.length;
        if (n >= 4 || entry.task !== n + 1) throw Error();
        const [ok, summary] = grade(n, entry.answer);
        if (ok === null || ok !== entry.ok) throw Error();
        tries[n]++;
        if (ok) records.push({ title: titles[n], summary, answer: entry.answer });
      }
      Object.assign(state, { progress: records.length, tries, records, work: saved.work, log: saved.log });
    } catch {
      canWrite = false;
      warn.textContent = '本机实验记录格式异常，原记录已保留。本次仅在页面内练习。';
    }
  }
  function save() {
    if (!canWrite || !fresh()) return;
    try {
      if (localStorage.getItem(key) !== raw) {
        conflict();
        return;
      }
      const value = JSON.stringify({ date, log: state.log, work: state.work });
      localStorage.setItem(key, value);
      raw = value;
      if (localStorage.getItem(key) !== raw) {
        conflict();
        return;
      }
      warn.textContent = '';
      stamp.textContent = '进度已存本机';
    } catch {
      storageError();
    }
  }
  let selected = [],
    flags = [],
    picks = [],
    locked = false;
  const plot = item ? null : createPlot($('#plot'), data, cut, select);
  function select(id) {
    if (locked || state.progress !== 0) return;
    let i = selected.indexOf(id);
    if (i >= 0) selected.splice(i, 1);
    else if (selected.length < 3) selected.push(id);
    else {
      message.textContent = '已选三篇。再次点选可取消。';
      return;
    }
    clear();
    sync();
    plot.update(selected);
    persist();
  }
  function sync() {
    $('.sequence').textContent = [0, 1, 2].map((i) => selected[i] || '＿').join(' → ');
    $('#undo').disabled = selected.length === 0;
  }
  $('#undo').onclick = () => select(selected.at(-1));
  $('#view').onclick = () => {
    $('#view').textContent = plot.toggle() ? '换成斜视图' : '换成俯视图';
  };
  const titles = item
    ? [item.title, item.title, '改变条件，重新推算', '独立验收：' + item.title, '实验验收通过']
    : [
        '按距离找出三篇公开文档',
        '谁能满足延迟预算？',
        '两倍候选一定够吗？',
        '最坏情况下，要取多少条？',
        '实验验收通过',
      ];
  const leads = item
    ? [
        item.scenario + ' 按顺序点选，再点撤回。',
        item.question + ' 选择两项。',
        item.experiment.prompt,
        item.exam.prompt,
        '',
      ]
    : [
        '按距离从近到远点选。若先取离 Q 最近的 ' + cut + ' 篇再过滤，召回率是多少？',
        '模拟压测数据 · 按集合计算召回率，返回顺序不影响得分。',
        '构造一个反例。9 条文档已按距离升序排列，点击切换权限，恰好设 4 条公开。',
        '独立验收 · 全局按精确距离排序，没有并列。公开文档的排名未知。',
        '',
      ];
  const field = (name, title, placeholder = '') =>
    `<label>${title}<input name="${name}" placeholder="${placeholder}" inputmode="numeric" maxlength="14" autocomplete="off"></label>`;
  function clear() {
    message.textContent = '';
    message.className = '';
  }
  function capture() {
    state.work = Object.fromEntries(new FormData(form));
    if (item && state.progress < 2) state.work.picks = [...picks];
    if (!item && state.progress === 0) state.work.selected = [...selected];
    if (!item && state.progress === 2) state.work.flags = [...flags];
  }
  function persist() {
    if (locked || state.progress >= 4) return;
    capture();
    save();
  }
  form.oninput = () => {
    if (!locked) {
      clear();
      persist();
    }
  };
  function updateFlags() {
    document.querySelectorAll('.slot').forEach((el, i) => {
      const yes = flags.includes(i + 1);
      el.setAttribute('aria-pressed', String(yes));
      el.setAttribute('aria-label', `排名 ${i + 1}，${yes ? '公开' : '受限'}`);
    });
    $('#count').textContent = `公开 ${flags.length} / 4`;
  }
  let stopExperiment;
  function show(focus = false) {
    stopExperiment?.();
    plot?.stop();
    locked = false;
    const n = state.progress,
      w = state.work;
    clear();
    form.hidden = n === 4;
    $('#report').hidden = n !== 4;
    $('#map').hidden = $('#undo').hidden = !!item || n !== 0;
    $('#undo').disabled = false;
    panel.hidden = !item && n === 0;
    panel.innerHTML = '';
    $('#calc')?.remove();
    const labels = item
      ? ['还原过程', '诊断错误', '改变条件', '独立验收']
      : ['精确真值', '性能决策', '反例实验', '独立验收'];
    $('.progress').innerHTML = n < 4 ? `<b>${labels[n]}</b> ${n + 1} / 4` : '4 / 4';
    $('h1').textContent = titles[n];
    $('.lead').textContent = leads[n];
    submit.textContent = ['提交结果', '提交方案', '验证反例', '提交验收'][n] || '继续';
    if (item && n < 4) {
      submit.textContent = ['提交顺序', '确认判断', '核对计算', '提交验收'][n];
      if (n < 2) {
        picks = Array.isArray(w.picks) ? [...new Set(w.picks)].filter((v) => choices[n].includes(v)) : [];
        renderChoices(panel, choices[n], n === 0, picks, () => {
          clear();
          persist();
        });
      } else {
        const c = n === 2 ? item.experiment : item.exam;
        panel.innerHTML = `<div class="fields">${field('left', c.fields[0])}${field('right', c.fields[1])}</div>`;
        if (n === 3)
          panel.insertAdjacentHTML(
            'beforeend',
            '<label for="memo">写下推导过程，哪一个条件改变会让结论失效？</label><textarea id="memo" name="memo" rows="3" maxlength="600"></textarea><span class="choice">计算自动核验，复盘仅作个人记录，不自动评分。</span>',
          );
      }
    } else if (n === 0) {
      selected = [...new Set(Array.isArray(w.selected) ? w.selected : [])]
        .filter((id) => ids.includes(id))
        .slice(0, 3);
      $('#map').insertAdjacentHTML(
        'beforeend',
        `<div class="calc" id="calc"><label>Recall@3 <input name="hits" inputmode="numeric" maxlength="1" aria-label="命中篇数"> / 3</label><label>找齐三篇至少先取 <input name="min" inputmode="numeric" maxlength="1" aria-label="最少候选数"> 篇</label></div>`,
      );
      sync();
      plot.update(selected);
    } else if (n === 1) {
      panel.innerHTML = `<p>某次查询的精确 Top-4：<b>${testTruth.join(' · ')}</b>。策略要在本次查询达到 Recall@4 ≥ 75%，压测 P95 ≤ 20 ms。在达标方案中选 P95 最低的一个。</p><table><thead><tr><th>方案</th><th>检索返回</th><th>P95</th></tr></thead><tbody>${displayed.map((c) => `<tr><td>${c.id}</td><td>${c.hits.join(' · ')}</td><td>${c.p95} ms</td></tr>`).join('')}</tbody></table><div class="fields">${field('recall', probe.id + ' 的 Recall@4（%）', '填整数百分数')}<label>选择方案<select name="strategy"><option value="">请选择</option>${displayed.map((c) => `<option>${c.id}</option>`).join('')}</select></label>${field('slack', '所选方案的 P95 余量（ms）', '距 20 ms 上限')}</div>`;
    } else if (n === 2) {
      flags = ranks.filter((i) => Array.isArray(w.flags) && w.flags.includes(i));
      panel.innerHTML = `<p>目标为公开文档的精确 Top-3。先取全局前 3 条再过滤时，只命中 1 条；把候选扩大到 6 条后，恰好命中 2 条。</p><div class="strip">${ranks.map((i) => `<button class="slot" type="button">${i}</button>`).join('')}</div><div class="entry"><div class="tools"><span>● 公开</span><span>◇ 受限</span></div><span id="count"></span></div><div class="fields">${field('need', '按你的排列，候选至少扩大到多少条才能命中全部 Top-3？', '最小候选数')}</div>`;
      $('.strip').onclick = (e) => {
        let b = e.target.closest('button');
        if (!b || locked) return;
        let i = Number(b.textContent);
        flags = flags.includes(i) ? flags.filter((x) => x !== i) : [...flags, i].sort((a, b) => a - b);
        clear();
        updateFlags();
        persist();
      };
      updateFlags();
    } else if (n === 3) {
      panel.innerHTML = `<p>全库有 ${N} 条向量，其中恰好 ${G} 条公开。只允许先取全局前 M 条，再过滤。要对任意排列都能返回公开文档的精确 Top-${K}。</p><div class="rule">N = ${N}　 G = ${G}　 K = ${K}</div><p>假设这 M 条候选都要传输完整的 ${D} 维向量，每维占 2 字节，不计其他开销。</p><div class="fields">${field('bound', '保证找齐的最小 M')}${field('bytes', '此时传输量（字节）')}${field('less', '若少取一条，最坏能找回几条？')}</div><label for="memo">用自己的话解释：为什么多取几倍仍可能漏召回？</label><textarea id="memo" name="memo" maxlength="600" rows="3" placeholder="举一个最坏排列，说明你的推导。"></textarea><span class="choice">计算自动核验。解释仅用于个人复盘，不由程序判定对错。</span>`;
    }
    for (const el of form.querySelectorAll('input,select,textarea')) {
      el.disabled = false;
      el.value = w[el.name] ?? '';
    }
    if (item && n === 2) stopExperiment=attachExperiment(panel,item.experiment.code);
    if (n === 4) receipt();
    if (focus) {
      $('h1').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!fresh()) return;
    if (locked) {
      show(true);
      return;
    }
    const n = state.progress;
    if (n >= 4) return;
    capture();
    const a = state.work,
      [ok, summary] = grade(n, a);
    message.textContent = summary;
    message.className = ok ? 'good' : '';
    if (ok === null) {
      save();
      return;
    }
    state.tries[n]++;
    state.log.push({ task: n + 1, submittedAt: new Date().toISOString(), answer: a, ok });
    if (ok) {
      locked = true;
      state.records.push({ title: titles[n], summary, answer: a });
      state.progress++;
      state.work = {};
      form
        .querySelectorAll('input,textarea,select,.slot,.choice-button,#undo')
        .forEach((b) => (b.disabled = true));
      if (!n) plot?.reveal();
      submit.textContent = n === 3 ? '查看验收记录' : '继续下一题';
      submit.focus({ preventScroll: true });
    }
    save();
    if (message.getBoundingClientRect().bottom > innerHeight) message.scrollIntoView({ block: 'nearest' });
  };
  function receipt() {
    const first = state.tries.filter((n) => n === 1).length;
    if (!preview && !warn.textContent) stamp.textContent = '四关通过';
    $('.lead').textContent = `${date} · 北京时间 · ${labTitle}`;
    $('#evidence').innerHTML =
      `<div><span class="quiet">首答通过</span><b>${first} / 4</b></div><div><span class="quiet">独立验收</span><b>${state.tries[3] === 1 ? '首答通过' : '订正通过'}</b></div><div><span class="quiet">提交次数</span><b>${state.log.length}</b></div>`;
    $('#note').textContent = state.records[3].answer.memo;
    $('#store').textContent = preview
      ? '预览模式不保存、不打卡。'
      : '验收不自动打卡。请到今日学习确认等级。实验答案和复盘仅保留在本浏览器，私库打卡同步不包含这些内容。';
    if (!preview && canWrite && !warn.textContent && fresh()) {
      $('#check').href = '../#today/punch/' + date;
      $('#check').hidden = false;
    }
  }
  $('#export').onclick = () => {
    if (state.progress !== 4) return;
    const lines = [
      `# ${labTitle} · ${date}（北京时间）`,
      preview ? '日期预览 · 练习记录' : '实验验收通过。',
      '不代表主站或私库已同步。',
      `首答通过 ${state.tries.filter((i) => i === 1).length}/4。`,
      ...state.records.flatMap((r, i) => [`## ${i + 1}. ${r.title} · ${state.tries[i]} 次提交`, r.summary]),
      '## 个人复盘（未自动评分）',
      ...state.records[3].answer.memo.split('\n').map((s) => `    ${s}`),
      '## 题面数据与作答记录',
      '```json',
      JSON.stringify(
        { topic, leads, choices, candidates: data, cut, testTruth, configs, N, G, K, D, log: state.log },
        null,
        2,
      ),
      '```',
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n\n')], { type: 'text/markdown;charset=utf-8' }));
    a.download = `study-lab-${topic}-${date}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };

  $('#check').onclick = (e) => {
    if (!fresh() || state.progress !== 4 || preview) return e.preventDefault();
    try { sessionStorage.setItem('studyplan.lab.passed',date); }
    catch {
      e.preventDefault();
      warn.textContent='无法传递验收状态。请导出记录并检查站点存储权限。';
    }
  };
  function resume() {
    if (!fresh() || !canWrite) return;
    try {
      if (localStorage.getItem(key) !== raw) conflict();
    } catch {
      storageError();
    }
  }
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resume();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) resume();
  });
  restore();
  show();
}
