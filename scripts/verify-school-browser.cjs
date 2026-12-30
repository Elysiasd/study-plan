// Optional E2E check. Use an isolated Playwright context and synthetic dates only.
// Start a server at the repo root, then: node scripts/verify-school-browser.cjs [base URL]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch();
  try {
    const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/');
    const page = await browser.newPage({ timezoneId: 'America/New_York' });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.route('**/*', route => {
      const req = route.request();
      if (req.method() !== 'GET' || new URL(req.url()).origin !== base.origin) {
        errors.push('Unexpected request: ' + req.url());
        return route.abort();
      }
      return route.continue();
    });
    const day = date => page.clock.setFixedTime(new Date(`${date}T06:31:00Z`));
    const el = selector => page.locator(selector);
    const read = key => page.evaluate(k => localStorage.getItem(k), key);
    const journal = 'studyplan.school.v1';
    const submit = async i => {
      await el('input[type=radio]').nth(i).check();
      await page.getByRole('button', { name: '提交答案' }).click();
      await el('#why').waitFor();
    };
    await day('2027-01-02');
    await page.goto(new URL('?track=backend',base).href);
    await el('.school-entry button').click();
    await page.reload();
    await el('.desk').waitFor();
    assert.equal(await el('.school-entry').count(), 0);

    await day('2027-01-03'); // Sunday
    await page.reload();
    await el('.school-entry a').click();
    await el('#prompt').waitFor();
    assert.match(await el('#daily').innerText(), /上限 1/);
    const checkins = await read('studyplan.checkins.v1');
    await el('#defer').click();
    assert.equal(await read(journal), null);
    await page.reload();
    await el('#prompt').waitFor();
    assert.match(await el('#practice').innerText(), /Go GC/);
    await el('#restore').click();
    await submit(0);
    assert.equal(await page.getByText('下一题').count(), 0);
    await page.reload();
    await el('#practice h2').waitFor();
    assert.equal(await el('fieldset').count(), 0);
    await el('#mistakes summary').click();
    assert.match(await el('#mistakes').innerText(), /关闭不会丢弃/);

    await day('2027-01-04');
    await page.reload();
    assert.match(await el('#prompt').innerText(), /日志合并器/);
    await submit(2);
    await page.getByText('下一题').click();
    await submit(0);
    await page.reload();
    await el('#practice h2').waitFor();
    assert.equal(await el('fieldset').count(), 0);
    assert.match(await el('#report').innerText(), /1 \/ 1/);
    await el('#week').selectOption('-1');
    assert.match(await el('#report').innerText(), /12 月 28 日/);
    assert.match(await el('#report').innerText(), /Go channel/);

    await page.setViewportSize({width: 375, height: 800});
    await page.emulateMedia({colorScheme: 'dark'});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const old = await read(journal);
    await page.goto(new URL('?track=backend&today=2027-01-02#today', base).href);
    await el('.school-entry a').click();
    await el('#prompt').waitFor();
    assert(page.url().includes('today=2027-01-02'));
    await el('#defer').click();
    await submit(1);
    assert.equal(await read(journal), old);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(new URL('school/?track=backend', base).href);
    page.once('dialog', d => d.accept());
    await el('#reset').click();
    assert.equal(await read(journal), null);
    assert.equal(await read('studyplan.school.defer.v1'), null);
    assert.equal(await read('studyplan.checkins.v1'), checkins);
    assert.deepEqual(errors, []);
    console.log('OK school browser: home, limits, defer, retest, mistakes, report, mobile, preview, reset');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
