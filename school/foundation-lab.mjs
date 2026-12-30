// Keep the event order and the two correct findings out of the presentation order.
export function foundationLab(topic, date, item) {
  let seed = Number(date.replaceAll('-', '')) + Number(topic) * 917;
  function deal(entries) {
    const a = entries.slice();
    for (let i = a.length - 1; i > 0; i--) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.every((v, i) => v === entries[i])) a.reverse();
    return a;
  }
  const { events, yes, no, experiment, exam } = item;
  const choices = [deal(events), deal([...yes, ...no])];
  function grade(step, a) {
    if (step < 2) {
      const picked = a.picks;
      if (
        !Array.isArray(picked) ||
        new Set(picked).size !== picked.length ||
        picked.some((v) => !choices[step].includes(v))
      )
        return [null, '请重新选择。'];
      if (step === 0) {
        if (picked.length !== events.length) return [null, '请按发生顺序选完四个事件。'];
        const wrong = events.findIndex((v, i) => picked[i] !== v);
        return wrong < 0
          ? [true, events.join(' → ')]
          : [false, `从第 ${wrong + 1} 步开始，检查事件的前置条件。`];
      }
      if (picked.length !== yes.length) return [null, '请选择两项。'];
      return yes.every((v) => picked.includes(v))
        ? [true, yes.join('；') + '。']
        : [false, '有判断不成立。检查题设的适用条件，找一个能推翻它的反例。'];
    }
    const c = step === 2 ? experiment : exam;
    const values = [a.left, a.right].map((v) => (v ?? '').trim());
    if (!values.every((v) => /^\d+$/.test(v))) return [null, '请填写两项非负整数结果。'];
    if (step === 3 && !a.memo?.trim()) return [null, '请写下这次推导的关键条件。'];
    if (values.some((v, i) => Number(v) !== c.answers[i]))
      return [
        false,
        step === 2
          ? '还有结果不成立。重算变化前后的状态，注意单位与边界。'
          : '请独立复算，至少一项结果有误。',
      ];
    return [true, c.fields.map((f, i) => `${f}：${c.answers[i]}`).join('；') + '。' + c.why];
  }
  return { choices, grade };
}

export function catalog(cases, preview, date) {
  const list = document.querySelector('#panel');
  document.querySelector('h1').textContent = '基础实验';
  document.querySelector('.lead').textContent =
    '还原过程、诊断错误、改变条件重算，最后独立验收。每个主题单独保存。';
  document.querySelector('#stamp').textContent = preview ? '预览 · 不保存' : `${cases.size} 个主题`;
  document.querySelector('#answer').hidden = false;
  document.querySelector('#map').hidden = document.querySelector('.actions').hidden = true;
  list.classList.add('catalog');
  let group;
  for (const [id, item] of cases) {
    if (group?.dataset.name !== item.domain) {
      group = document.createElement('section');
      group.dataset.name = item.domain;
      const title = document.createElement('h2');
      title.textContent = item.domain;
      group.append(title);
      list.append(group);
    }
    const a = document.createElement('a');
    a.href = `?topic=${id}` + (preview ? '&today=' + date : '');
    a.textContent = item.title;
    const progress = document.createElement('span');
    progress.textContent = '→';
    if (!preview) {
      try {
        const saved = JSON.parse(localStorage.getItem(labKey(id, date)));
        const count = saved?.log.filter((e) => e.ok === true).length;
        if (Number.isInteger(count) && count <= 4)
          progress.textContent = count === 4 ? '已验收' : `${count} / 4`;
      } catch {
        /* Keep the catalog accessible even if storage is not. */
      }
    }
    a.append(progress);
    group.append(a);
  }
}
export const labKey = (topic, date) => `studyplan.lab.v1.${topic}.${date}`;

export function renderChoices(panel, options, ordered, picks, changed) {
  const buttons = [];
  const trace = document.createElement('ol');
  trace.className = 'trace';
  trace.setAttribute('aria-label', '已选的事件顺序');
  if (ordered) panel.append(trace);
  const grid = document.createElement('div');
  grid.className = 'situations';
  panel.append(grid);
  const update = () => {
    if (ordered) {
      trace.replaceChildren();
      for (let i = 0; i < options.length; i++) {
        const li = document.createElement('li');
        li.textContent = picks[i] || `第 ${i + 1} 步`;
        if (picks[i]) li.className = 'picked';
        trace.append(li);
      }
    }
    buttons.forEach((b, i) => {
      const rank = picks.indexOf(options[i]);
      b.setAttribute('aria-pressed', String(rank !== -1));
      b.firstChild.textContent = rank === -1 ? String.fromCharCode(65 + i) : ordered ? rank + 1 : '✓';
    });
  };
  for (const option of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice-button';
    const badge = document.createElement('span');
    badge.setAttribute('aria-hidden', 'true');
    b.append(badge, document.createTextNode(option));
    b.onclick = () => {
      const index = picks.indexOf(option);
      if (index !== -1) picks.splice(index, 1);
      else picks.push(option);
      update();
      changed();
    };
    buttons.push(b);
    grid.append(b);
  }
  update();
}
