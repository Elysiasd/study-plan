// Disposable browser, synthetic Beijing dates, local static server. No live account access.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/');
async function run() {
  const browser = await chromium.launch();
  try {
    const date = '2026-12-31';
    const p = await browser.newPage({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(4000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.route('**/*', (r) => {
      const q = r.request();
      if (q.method() === 'GET' && new URL(q.url()).origin === base.origin) return r.continue();
      errors.push(q.url());
      return r.abort();
    });
    await p.clock.setFixedTime(new Date(`${date}T12:30:00Z`));
    const el = (s) => p.locator(s),
      goto = (path) => p.goto(new URL(path, base).href),
      click = (s) => el(s).click(),
      fill = (n, v) => el(`[name=${n}]`).fill(String(v));
    const path = 'school/challenge.html',
      lab = (id) => `${path}?topic=${id}`;
    const journal = 'studyplan.checkins.v2',
      read = (k) => p.evaluate((key) => localStorage.getItem(key), k);
    const fits = async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url());
    const advance = async () => {
      await click('#submit');
      assert.ok(await el('#message.good').count(), await el('#message').innerText());
      await fits();
      await click('#submit');
    };
    const { challenge } = await import('../school/challenge-model.mjs');
    const { foundations } = await import('../school/foundations.mjs');
    const cases = foundations(date);
    await goto('#today');
    await el('.node').first().waitFor();
    assert.equal(await el('.node').count(), 5);
    await click('.node[data-step="3"]');
    assert.match(await el('#reading').innerText(), /独立验收/);
    await click('.node[data-step="4"]');
    assert.match(await el('#reading').innerText(), /复盘/);
    await click('a[href="school/challenge.html"]');
    await el('.target').first().waitFor();
    await fits();
    const { data, cut, probe, testTruth, configs, N, G, K, D } = challenge(date);
    for (const point of data.filter((v) => v.ball).slice(0, 3))
      await click(`[aria-label^="${point.id}，"]`);
    await click('#view');
    await fill('hits', 0);
    await fill('min', data.indexOf(data.filter((x) => x.ball)[2]) + 1);
    await click('#submit');
    assert.match(await el('#message').innerText(), /重合/);
    await p.reload();
    await fill('hits', data.slice(0, cut).filter((v) => v.ball).length);
    await advance();
    const score = (c) => c.hits.filter((v) => testTruth.includes(v)).length * 25;
    const best = configs.filter((c) => c.p95 <= 20 && score(c) >= 75).sort((a, b) => a.p95 - b.p95)[0];
    await fill('recall', score(probe));
    await el('select').selectOption(best.id);
    await fill('slack', 20 - best.p95);
    await advance();
    for (const rank of [2, 4, 8, 9])
      await el('.slot')
        .nth(rank - 1)
        .click();
    await fill('need', 8);
    await advance();
    const m = N - G + K;
    await fill('bound', m);
    await fill('bytes', m * D * 2);
    await fill('less', K - 1);
    await fill('memo', '全部受限文档排在前面。');
    await advance();
    assert.match(await el('#evidence').innerText(), /3 \/ 4/);
    assert.equal(await read(journal), null);
    await p.reload();
    await el('#check').waitFor();
    const down = p.waitForEvent('download');
    await click('#export');
    const file = await down;
    assert.match(file.suggestedFilename(), /vector.*\.md/);
    await click('#check');
    await el('.punch:focus').waitFor();
    assert.equal(await read(journal), null);
    await click('[data-act=min]');
    assert.deepEqual(JSON.parse(await read(journal)), { [date]: 'min' });
    await goto('school/');
    await click('#basics-link');
    await el('.catalog a').first().waitFor();
    assert.equal(await el('.catalog a').count(), 23);
    await fits();
    for (const [id, item] of cases) {
      await goto(lab(id));
      await el('.choice-button').first().waitFor();
      assert.equal(await el('h1').innerText(), item.title);
      await fits();

      const pick = async (text) => p.getByRole('button', { name: text, exact: true }).click();
      await pick(item.events[0]);
      if (id === '1') await p.reload();
      await el('.trace .picked').waitFor();
      for (const event of item.events.slice(1)) await pick(event);
      await advance();
      for (const yes of item.yes) await pick(yes);
      await advance();
      assert.equal(await el('.model-run textarea').inputValue(),item.experiment.code);
      if(id==='1'||process.env.ALL_CODE){
        await click('.model-run button:first-child');
        await p.waitForFunction(()=>!document.querySelector('.model-run button').disabled);
        const actual=(await el('.model-run pre').innerText()).trim().split(/\s+/).map(Number);
        assert.deepEqual(actual,item.experiment.answers,'Python model for '+item.title);
      }
      for (const c of [item.experiment, item.exam]) {
        await fill('left', c.answers[0]);
        await fill('right', c.answers[1]);
        if (c === item.exam) await fill('memo', '仅在题设范围内成立。');
        await advance();
      }
      await p.reload();
      await el('#report').waitFor();
      assert.match(await el('#note').innerText(), /题设范围/);
      assert.deepEqual(JSON.parse(await read(journal)), { [date]: 'min' });
    }
    await goto('?track=backend#day/1');
    await click('#reading a[href*="topic=1"]');
    await el('#report').waitFor();
    const before = await p.evaluate(() => JSON.stringify(localStorage));
    await goto(lab(1) + '&today=' + date);
    await click('.choice-button:first-child');
    assert.equal(await p.evaluate(() => JSON.stringify(localStorage)), before);
    assert.ok(await el('#check').isHidden());
    await p.evaluate((day) => localStorage.removeItem('studyplan.lab.v1.2.' + day), date);
    await goto(lab(2));
    await click('.choice-button:first-child');
    await p.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw Error('disabled');
      };
    });
    await click('.choice-button:last-child');
    assert.match(await el('#warn').innerText(), /无法保存/);
    await goto(lab(1));
    await el('#check').waitFor();
    await p.clock.setFixedTime(new Date(`${date}T16:00:00Z`));
    await click('#check');
    assert.match(await el('#warn').innerText(), /跨日/);
    await p.reload();
    await el('.choice-button').first().waitFor();
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem('studyplan.checkins.v2'))['2027-01-01']),
      undefined,
    );
    assert.deepEqual(errors, []);
    console.log(
      'OK: four stages, catalog, keyboard-sized controls, resume, report, preview, real check-in UI, storage failure and date rollover',
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
