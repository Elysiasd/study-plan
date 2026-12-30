// Optional browser smoke test. Run against a local static server, never a real user profile.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function run() {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
  try {
    const base = new URL(process.argv[2] || 'http://127.0.0.1:8765/');
    const page = await browser.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    await page.route('**/*', route => {
      const req = route.request();
      if (req.method() === 'GET' && new URL(req.url()).origin === base.origin) return route.continue();
      errors.push(req.url());
      return route.abort();
    });
    const go = async id => {
      await page.goto(new URL('#quant/' + id, base).href);
      await page.waitForSelector(`[data-lesson="${id}"]`);
    };
    const text = selector => page.locator(selector).innerText();
    const answer = n => page.click(`[data-choice="${n}"]`);
    const progress = () => text('#q-progress');
    await page.goto(new URL('#today', base).href);
    await page.locator('[data-v=quant]').click();
    await page.waitForSelector('[data-lesson=bp]');
    assert.match(await text('#q-result'), /5 元/);
    await page.locator('#q-range').press('End');
    assert.match(await text('#q-result'), /100 bp = 1.00%/);
    await page.locator('.q-head [data-term]').click();
    assert.equal(await text('#term-title'), '量化研究');
    await page.keyboard.press('Escape');
    await page.locator('h2 [data-term]').first().click();
    assert.equal(await text('#term-title'), '基点');
    await page.keyboard.press('Escape');
    await answer(0);
    assert.match(await progress(), /0 \/ 8/);
    await answer(1);
    await answer(1);
    assert.match(await progress(), /1 \/ 8/);
    await page.reload();
    assert.match(await progress(), /1 \/ 8/);
    await page.click('.q-head a[href="#gloss/quant"]');
    await page.waitForSelector('#gbody');
    assert.equal(await page.locator('#gbody tr').count(), 26);
    await page.fill('#gq', 'Cumulative Volume Delta');
    assert.match(await text('#gbody'), /CVD/);
    await page.click('a[href="#quant"]:visible');
    await page.waitForSelector('[data-lesson="cost"]');
    assert.match(await text('#q-result'), /-2.00 元/);
    await page.setViewportSize({width: 375, height: 812});
    await page.emulateMedia({colorScheme: 'dark'});
    const rest = {cost:2, bars:0, flow:1, divergence:2, risk:0, mean:1, evidence:2};
    for (const [id, correct] of Object.entries(rest)) {
      await go(id);
      if (id === 'evidence') assert.match(await text('#q-result'), /-3.33 bp/);
      if (id === 'bars') {
        await page.locator('#q-range').press('Home');
        assert.match(await page.locator('.q-candle').getAttribute('aria-label'), /收盘 95/);
        await page.click('[data-read=focus]');
        assert.equal(await page.locator('.q-path').isVisible(), false);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.q-path').isVisible(), true);
      }
      await answer(correct);
      assert.match(await text('.q-feedback'), /答对了/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    }
    assert.match(await progress(), /8 \/ 8/);
    await page.setViewportSize({width:320, height:760});
    await page.waitForFunction(() => {
      const nav = document.getElementById('tabs');
      const selected = nav.querySelector('[aria-current=page]');
      const marker = nav.querySelector('.rail-ind');
      return nav.scrollWidth <= nav.clientWidth && Math.abs(marker.getBoundingClientRect().x - selected.getBoundingClientRect().x) < 1;
    });
    assert.equal(await page.evaluate(() => localStorage.getItem('studyplan.checkins.v1')), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('studyplan.school.v1')), null);
    await page.goto(new URL('#today', base).href);
    await page.waitForSelector('[data-view="today"] .day-head');
    assert.deepEqual(errors, []);
    console.log('OK quant: 8 lessons, glossary, progress, mobile layout, check-in isolation');
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
