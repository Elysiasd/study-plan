// Runs only repository fixtures in a disposable browser. No personal data or credentials.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/');
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 320, height: 740 }, reducedMotion: 'reduce' });
    const errors = [];
    let loads = 0;
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/*', (r) => {
      const q = r.request(),
        u = new URL(q.url());
      if (u.pathname.endsWith('.wasm')) loads++;
      if (u.origin === base.origin && q.method() === 'GET') return r.continue();
      errors.push(u.hostname);
      return r.abort();
    });
    const go = (path) => p.goto(new URL(path, base).href),
      loc = (s) => p.locator(s);
    const answer = async (v) => {
      await loc('[name=prediction]').fill(v);
      await loc('.predict button').click();
      await loc('.py-out').waitFor({ timeout: 20000 });
    };
    const key = 'studyplan.checkins.v2',
      read = (k) => p.evaluate((k) => localStorage.getItem(k), k);
    await p.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));
    await go('#today');
    await loc('.predict').waitFor();
    assert.equal(loads, 0);
    assert.equal(await loc('.node[aria-pressed=true]').getAttribute('data-step'), '0');
    assert.equal(await loc('[data-act=full]').count(), 0);
    assert.equal(await loc('[data-act=min]').count(), 0);
    await answer('A,C');
    assert.match(await loc('.py-status').innerText(), /修正/);
    assert.equal(await loc('.advance').isVisible(), false);
    const prediction = loc('[name=prediction]');
    await prediction.fill('C');
    await prediction.press('Enter');
    await p.keyboard.type('A');
    assert.equal(await prediction.inputValue(), 'C\nA');
    assert.match(await loc('#prediction-keys').innerText(), /Enter 换行/);
    await prediction.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true });
    assert.equal(await loc('.py-status').innerText(), '');
    await p.reload();
    assert.equal(await prediction.inputValue(), 'C\nA');
    await prediction.press('Control+Enter');
    await loc('.py-out').waitFor({ timeout: 20000 });
    assert.match(await loc('.py-status').innerText(), /订正通过/);
    assert.equal(await loc('[data-act=min]').count(), 1);
    const advance = () => loc('.advance').click();
    await advance();
    await advance();
    await loc('.source-edit').fill('print(7*6)');
    await loc('[data-py=free]').click();
    await loc('.py-out').waitFor();
    assert.equal(await loc('.py-out').innerText(), '42');
    assert.ok(!(await loc('.advance').isVisible()));
    await loc('[data-py=apply]').click();
    assert.match(await loc('.source-edit').inputValue(), /None/);
    await answer('C');
    await advance();
    await loc('[name=explanation]').fill('相同文件名会冲突。');
    await loc('[data-py=compare]').click();
    await loc('[name=checked]').check();
    await advance();
    assert.equal(await loc('[data-act=full]').count(), 0);
    const hints = loc('.memo-guide summary');
    await hints.first().click();
    await hints.nth(1).click();
    assert.equal(await loc('[name=memo]').inputValue(), '');
    assert.equal(await loc('[data-act=full]').count(), 0);
    await loc('[name=memo]').fill('A 没有年份，只有 C 入选。');
    await hints.last().click();
    assert.equal(await loc('[name=memo]').inputValue(), 'A 没有年份，只有 C 入选。');
    assert.equal(await read(key), null);
    await loc('[data-act=full]').click();
    assert.deepEqual(JSON.parse(await read(key)), { '2026-12-31': 'full' });
    await p.reload();
    await loc('.node[data-step="4"]').click();
    assert.match(await loc('[name=memo]').inputValue(), /A 没有年份/);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await loc('[data-act=undo]').click();
    const before = await p.evaluate(() => JSON.stringify(localStorage));
    await go('?today=2027-01-02#today');
    await loc('.node[data-step="4"]').click();
    assert.equal(await hints.count(), 4);
    assert.equal(await loc('.memo-guide details[open]').count(), 0);
    for (const hint of await hints.all()) {
      await hint.focus();
      await hint.press('Enter');
    }
    assert.match(await loc('.memo-guide').innerText(), /3 ÷ 5 = 0.6/);
    assert.equal(await loc('[name=memo]').inputValue(), '');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await go('?today=2027-01-01#today');
    await prediction.fill('0');
    await prediction.press('Enter');
    await p.keyboard.type('1');
    await prediction.press('Shift+Enter');
    await p.keyboard.type('1');
    assert.equal(await prediction.inputValue(), '0\n1\n1');
    await prediction.press('Meta+Enter');
    await loc('.py-out').waitFor({ timeout: 20000 });
    assert.match(await loc('.py-status').innerText(), /首次正确/);
    await answer('[9, 0, 1]\n[0, 1, 1]');
    assert.match(await loc('.py-status').innerText(), /修正/);
    await answer('[1, 0, 1]\r\n[0, 1, 1]');
    assert.match(await loc('.py-status').innerText(), /核对通过/);
    await loc('.node[data-step="2"]').click();
    await loc('[data-py=apply]').click();
    await prediction.fill('[1, 0, 1]');
    await prediction.press('Enter');
    await p.keyboard.type('[0, 2, 1]');
    await prediction.press('Control+Enter');
    await loc('.py-out').waitFor({ timeout: 20000 });
    assert.match(await loc('.py-status').innerText(), /首次正确/);
    await go('?today=2026-12-31#today');
    await answer('CA');
    assert.equal(await p.evaluate(() => JSON.stringify(localStorage)), before);
    assert.equal(await loc('[data-act=full]').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'OK: question-first flow, isolated Python, correction, variant, reflection, explicit check-in, preview',
    );
    if (process.env.ALL_CODE) {
      const result = await p.evaluate(async () => {
        const plan = await StudyCourse.load('', false);
        const bad = [];
        let count = 0;
        for (const d of plan.days.filter((d) => d.type === 'study')) {
          const q = d.drill;
          for (const [i, code] of [d.code, d.code.replace(q.fromCode, q.toCode)].entries()) {
            try {
              const out = await runLessonPython(code, new AbortController().signal);
              const found = new RegExp(q.pattern).exec(out)?.[1];
              if (found !== q.expected[i] || !CodePractice.equal(q.expected[i], found))
                bad.push([d.n, i, found]);
              count++;
            } catch (e) {
              bad.push([d.n, i, e.message.slice(0, 130)]);
            }
          }
        }
        return { bad, count };
      });
      assert.deepEqual(result, { bad: [], count: 154 });
      assert.deepEqual(errors, []);
      console.log('OK: all 154 Python programs in isolated workers');
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
