// Daily code evidence stays on this device, separate from calendar and quiz sync.
(function (root) {
  'use strict';
  const sessions = new Map();
  let controller;
  const normalize = (s) =>
    String(s)
      .normalize('NFKC')
      .trim()
      .replace(/[“”‘’'"\[\]()]/g, '')
      .trim()
      .replace(/[\s,、→]+/g, ',')
      .toLowerCase();
  function equal(value, expected) {
    if (!value.trim()) return false;
    if (/^'[A-Z]'(, '[A-Z]')+$/.test(expected) && /^[a-z]+$/i.test(value.trim()))
      return value.trim().toUpperCase() === expected.replace(/[^A-Z]/g, '');
    if (expected === '[]') return value.replace(/\s/g, '') === '[]';
    if (/^[-+]?\d+(\.\d+)?$/.test(expected))
      return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim()) && Number(value) === Number(expected);
    return normalize(value) === normalize(expected);
  }
  // Accept the requested value or the entire output, never an arbitrary matching line.
  function matchesPrediction(value, expected, output) {
    if (equal(value, expected)) return true;
    if (!output || !value.trim()) return false;
    const lines = (s) =>
      s
        .trim()
        .split(/\r\n?|\n/)
        .map((line) => line.trim());
    const given = lines(value),
      actual = lines(output);
    return (
      given.length === actual.length &&
      given.every(
        (line, i) =>
          line === actual[i] ||
          (/^\[.+\]$/.test(actual[i]) && actual[i] !== '[]' && equal(line, actual[i])),
      )
    );
  }
  function open(date, d, preview) {
    const key = `studyplan.code.v1.${date}.${d.lessonId}`;
    if (sessions.has(key)) return sessions.get(key);
    const record = Object.create(null);
    let raw = null,
      warning = '';
    if (!preview)
      try {
        raw = localStorage.getItem(key);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error();
          for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') record[k] = v;
        }
      } catch {
        warning = '本机记录不可用，当前作答只在本页保留。';
      }
    function save() {
      if (preview || warning) return;
      try {
        if (localStorage.getItem(key) !== raw) {
          warning = '另一页已修改记录。请刷新后再继续。';
          return;
        }
        const updated = JSON.stringify(record);
        localStorage.setItem(key, updated);
        raw = updated;
      } catch {
        warning = '暂时不能保存，请导出记录后再离开。';
      }
    }
    const result = {
      record,
      save,
      get note() {
        return preview ? '日期预览 · 不保存、不打卡' : warning;
      },
      get pending() {
        if (!record.pass0 || !matchesPrediction(record.prediction0 || '', d.drill.expected[0], record.out0))
          return 0;
        if (!record.pass2 || !matchesPrediction(record.prediction2 || '', d.drill.expected[1], record.out2))
          return 2;
        if (!record.checked || !record.explanation?.trim()) return 3;
        return record.memo?.trim() ? 5 : 4;
      },
      get level() {
        return this.pending === 5 ? 2 : this.pending === 0 ? 0 : 1;
      },
    };
    sessions.set(key, result);
    return result;
  }
  function body(d, i, esc, hiCode) {
    const q = d.drill;
    if (i === 0 || i === 2) {
      const edit = i === 2;
      const change = `把 <code>${esc(q.fromCode)}</code> 改为 <code>${esc(q.toCode)}</code>，再预测同一问题的结果。`;
      return `<section class="workbench" data-practice="${i}">
        ${edit ? `<p class="change">${change}</p>` : ''}
        <figure class="code-card"><figcaption class="code-head"><b>${edit ? '修改代码' : '读代码，先预测'}</b><span class="code-lang">Python 3</span></figcaption>
        ${edit ? `<textarea class="source-edit" aria-label="编辑 Python 代码" spellcheck="false" rows="${Math.min(15, d.code.split('\n').length + 1)}" maxlength="12000" autocapitalize="off"></textarea>` : `<pre tabindex="0" aria-label="Python 示例"><code>${hiCode(d.code, 'py')}</code></pre>`}</figure>
        ${edit ? '<div class="code-tools"><button type="button" data-py="reset">还原原题</button><button type="button" data-py="apply">代入指定改动</button><button type="button" data-py="free">自由试跑</button></div>' : ''}
        <form class="predict"><label>你的预测<textarea name="prediction" rows="2" maxlength="12000" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="prediction-keys" placeholder="多项可用逗号或换行分隔" required></textarea></label>
        <button class="btn" type="submit" aria-keyshortcuts="Control+Enter Meta+Enter">运行并核对</button></form>
        <small class="py-note" id="prediction-keys">Enter 换行，Ctrl / ⌘ + Enter 提交。也可粘贴完整输出。</small>
        <p role="status" class="py-status"></p><pre class="py-out" hidden></pre>
        <small class="py-note">第一次运行加载 Python，代码仅在浏览器执行。</small>
        ${edit ? `<details class="infra-check"><summary>实验拓展与边界</summary><p>${esc(d.lab)}</p><p>${esc(d.check)}</p></details>` : ''}
        </section>`;
    }
    if (i === 3)
      return `<section class="workbench" data-practice="3"><label>写出你的推导<textarea name="explanation" rows="3" maxlength="1200" placeholder="先独立作答，再对照参考思路。"></textarea></label>
      <button class="btn" data-py="compare">核对思路</button><div class="compare" hidden><p>${esc(d.answer)}</p><label><input name="checked" type="checkbox"> 已核对并修正自己的解释（自评）</label></div><p role="status" class="py-status"></p><small class="py-note"></small></section>`;
    if (i === 4) {
      const hint = d.reflection;
      const clue = (title, text) =>
        `<details><summary>${title}</summary><p>${esc(text)}</p></details>`;
      const guide = hint ? `<div class="memo-guide">
        ${clue('不知道怎么写？看提示', hint.start)}
        ${hint.method ? clue('怎么算？', hint.method) : ''}
        ${clue('看填空提纲', hint.outline)}
        ${clue(hint.example ? '看完整示例' : '核对原题实验结果', hint.example || d.check)}
      </div>` : '';
      return `<section class="workbench" data-practice="4">
        <p class="proof"></p>
        <label for="study-memo">${esc(d.output.replace(/^5\s*分钟[：:]\s*/, ''))}</label>
        ${guide}
        <textarea id="study-memo" name="memo" maxlength="2400" rows="5" placeholder="用自己的话写下观察到的结果和原因。"></textarea>
        <div class="code-tools"><button data-py="export">导出代码与复盘</button></div>
        <small class="py-note"></small></section>`;
    }
    return '';
  }
  function stop() {
    controller?.abort();
    controller = null;
  }
  function mount(reader, d, session, refresh) {
    stop();
    const box = reader.querySelector('[data-practice]');
    if (!box) return;
    const { record: r } = session,
      i = Number(box.dataset.practice),
      q = d.drill;
    const get = (s) => box.querySelector(s),
      note = get('.py-note:not(#prediction-keys)'),
      status = get('.py-status');
    const next = reader.querySelector('.advance');
    function update() {
      session.save();
      if (next) next.hidden = !(i === 3 ? r.checked : r['pass' + i]);
      note.textContent = session.note || '作答只存本浏览器，不上传代码或笔记。';
      refresh();
    }
    if (next) next.hidden = !(i === 3 ? r.checked : r['pass' + i]);
    if (session.note) note.textContent = session.note;
    if (i === 4) {
      const memo = get('[name=memo]');
      memo.value = r.memo || '';
      get('.proof').textContent = [
        `原题：${r.pass0 || '未核对'}`,
        `变式：${r.pass2 || '未核对'}`,
        `自评：${r.checked ? '已完成' : '待核对'}`,
      ].join('　');
      memo.oninput = () => {
        r.memo = memo.value;
        update();
      };
      get('[data-py=export]').onclick = () => {
        const report = [
          d.title,
          d.drill.prompt,
          '原题',
          d.code,
          `预测：${r.first0 || '未提交'}`,
          r.out0,
          '改动后',
          r.source || d.code,
          `预测：${r.first2 || '未提交'}`,
          r.out2,
          d.ask,
          r.explanation,
          '复盘',
          r.memo,
        ].join('\n\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }));
        a.download = `day-${d.n}-python.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      };
      return;
    }
    if (i === 3) {
      const answer = get('[name=explanation]'),
        check = get('[name=checked]'),
        compare = get('.compare');
      answer.value = r.explanation || '';
      check.checked = !!r.checked;
      compare.hidden = !r.compared;
      answer.oninput = () => {
        r.explanation = answer.value;
        r.checked = '';
        check.checked = false;
        status.textContent = '';
        update();
      };
      get('[data-py=compare]').onclick = () => {
        if (!answer.value.trim()) {
          status.textContent = '先写下你的推导。';
          answer.focus();
          return;
        }
        status.textContent = '';
        compare.hidden = false;
        r.compared = '1';
        update();
        check.focus();
      };
      check.onchange = () => {
        if (!answer.value.trim()) {
          check.checked = false;
          answer.focus();
        }
        r.checked = check.checked ? '1' : '';
        update();
      };
      return;
    }
    const edit = get('.source-edit'),
      pred = get('[name=prediction]'),
      form = get('form'),
      output = get('.py-out');
    const expectedSource = d.code.replace(q.fromCode, q.toCode);
    const code = () => (edit ? edit.value : d.code);
    const key = 'pass' + i,
      answerKey = 'prediction' + i,
      outKey = 'out' + i;
    if (edit) {
      edit.value = r.source ?? d.code;
      edit.oninput = () => {
        r.source = edit.value;
        r[outKey] = '';
        r[key] = '';
        r[answerKey] = pred.value = '';
        output.hidden = true;
        status.textContent = '';
        update();
      };
      for (const mode of ['reset', 'apply'])
        get(`[data-py=${mode}]`).onclick = () => {
          edit.value = mode === 'apply' ? expectedSource : d.code;
          edit.oninput();
          edit.focus();
        };
      get('[data-py=free]').onclick = () => run(true);
    }
    pred.value = r[answerKey] || '';
    pred.oninput = () => {
      r[answerKey] = pred.value;
      r[key] = '';
      r[outKey] = '';
      output.hidden = true;
      status.textContent = '';
      update();
    };
    if (r[outKey]) {
      output.textContent = r[outKey];
      output.hidden = false;
      status.textContent = r[key] ? '已核对 · ' + r[key] : '上次运行结果';
    }
    pred.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (!e.repeat) form.requestSubmit();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      run(false);
    };
    async function run(free) {
      const source = code(),
        prediction = pred.value.trim();
      if (!free && !prediction) {
        status.textContent = '请先填写预测结果。';
        pred.focus();
        return;
      }
      if (!free && edit && source.trim() !== expectedSource.trim()) {
        status.textContent = '验收时请只做指定改动，或选「自由试跑」测试自己的写法。';
        return;
      }
      const job = (controller = new AbortController());
      const controls = box.querySelectorAll('button,input,textarea');
      controls.forEach((c) => (c.disabled = true));
      status.textContent = '正在运行 Python…';
      output.hidden = true;
      try {
        const result = await root.runLessonPython(source, job.signal);
        if (job.signal.aborted || !box.isConnected) return;
        output.textContent = result || '（无输出）';
        output.hidden = false;
        if (free) {
          status.textContent = '自由试跑 · 不计入验收';
          return;
        }
        const target = new RegExp(q.pattern).exec(result)?.[1];
        if (target !== q.expected[i === 0 ? 0 : 1]) {
          status.textContent = '运行结果与题库不一致，未计分。';
          return;
        }
        r[outKey] = result;
        r['first' + i] ||= prediction;
        r[answerKey] = pred.value;
        if (edit) r.source = source;
        const ok = matchesPrediction(prediction, target, result);
        r[key] = ok ? (matchesPrediction(r['first' + i], target, result) ? '首次正确' : '订正通过') : '';
        status.textContent = ok ? `核对通过 · ${r[key]}` : `这次预测是 ${prediction}，请对照实际输出修正。`;
        update();
        if (status.getBoundingClientRect().bottom > innerHeight) status.scrollIntoView({ block: 'center' });
      } catch (err) {
        if (!job.signal.aborted) status.textContent = '未完成运行：' + err.message + ' 可修正后重试。';
      } finally {
        if (!job.signal.aborted) controls.forEach((c) => (c.disabled = false));
      }
    }
  }
  root.CodePractice = { body, open, mount, stop, equal };
})(globalThis);
