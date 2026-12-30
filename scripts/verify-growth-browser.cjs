// Read-only profile checks, with a throwaway browser context and synthetic records.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/');
const school = new URL('school/?track=backend', base).href;
const key = 'studyplan.school.v1';
const event = (date, skillId, questionId, correct, kind) => ({date,skillId,questionId,correct,kind});
const synthetic = [
  event('2026-12-28','go-channel','channel-samples',true),
  event('2026-12-31','go-channel','channel-merge',true),
  {...event('2027-01-01','go-channel','channel-shard-shutdown',true,'assessment'),choice:2},
  event('2027-01-02','python-gil','gil-socket-wait',false),
  event('2027-01-05','python-gil','gil-image-filter',true),
  event('2027-01-07','go-channel','channel-samples',false),
  event('2027-01-09','python-gil','gil-socket-wait',true),
  event('2027-02-03','go-gc','gc-move-reference',false),
];
async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({timezoneId:'America/New_York',serviceWorkers:'block'});
    const errors = [];
    page.setDefaultTimeout(process.argv[2] ? 15000 : 3000);
    page.on('pageerror', e=>errors.push(String(e)));
    await page.route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin !== base.origin || req.method() !== 'GET') {
        errors.push('Unexpected request');
        return route.abort();
      }
      return route.continue();
    });
    const el = selector => page.locator(selector);
    const has = async (selector, pattern) => {
      await el(selector).waitFor();
      assert.match(await el(selector).innerText(), pattern);
    };
    const noOverflow = async () => assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.clock.setFixedTime(new Date('2027-01-19T07:00:00Z'));
    await page.goto(school);
    await el('#practice input').first().check();
    await el('nav a[href="#profile"]').click();
    await has('#growth-note', /暂无|还没有/);
    assert.equal(await el('#skill-rows details').count(),12);
    assert.equal(await el('#growth progress').count(),0);
    await el('nav a[href="#study"]').click();
    assert(await el('#practice input').first().isChecked());
    await page.getByRole('button',{name:'提交答案'}).click();
    await el('nav a[href="#profile"]').click();
    await has('#profile-stats',/1 \/ 12/);
    await page.evaluate(([k,data])=>localStorage.setItem(k,data), [key, JSON.stringify(synthetic)]);
    await page.reload();
    await has('#profile-stats',/2 \/ 12/);
    await has('#profile-stats',/1 \/ 1/);
    await has('#priorities',/Go channel/);
    await has('#growth',/无作答/);
    await has('#growth',/本周/);
    assert.equal(await el('#growth .week-row').count(),4);
    await el('#skill-rows details').first().locator('summary').click();
    await has('#skill-rows details:first-of-type',/回落/);
    await has('#skill-rows details:first-of-type',/1 月 7 日/);
    await has('#skill-rows details:first-of-type',/独立验收/);
    assert(!/正确答案|你的选择|wg.Wait/.test(await el('#profile-view').innerText()));
    await el('#state-filter').selectOption('attention');
    assert.equal(await el('#skill-rows details').count(),1);
    await has('#skill-rows',/回落/);
    await el('#state-filter').selectOption('stable');
    await has('#skill-rows',/Python GIL/);
    await el('#state-filter').selectOption('all');
    await el('#range').selectOption('12');
    assert.equal(await el('#growth .week-row').count(),12);
    await el('#metric').selectOption('retest');
    await has('#growth',/2 \/ 3/);
    await el('#domain').selectOption('go');
    assert.equal(await el('#skill-rows details').count(),3);
    await has('#profile-stats',/1 \/ 3/);
    await has('#growth',/0 \/ 1/);
    await el('#metric').selectOption('exam');
    await has('#growth',/1 \/ 1/);
    await el('#range').selectOption('8');
    assert.equal(await el('#growth .week-row').count(),8);
    await page.setViewportSize({width:360,height:800});
    await page.emulateMedia({colorScheme:'dark'});
    await noOverflow();
    await el('#domain').selectOption('python');
    assert.equal(await el('#skill-rows details').count(),3);
    await has('#profile-stats', /1 \/ 3/);
    await el('#domain').selectOption('container');
    assert.equal(await el('#skill-rows details').count(),2);
    await el('#domain').selectOption('distributed');
    assert.equal(await el('#skill-rows details').count(),1);
    await el('#domain').selectOption('node');
    assert.equal(await el('#skill-rows details').count(),3);
    await has('#growth-note', /暂无|还没有/);
    await noOverflow();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),JSON.stringify(synthetic));
    await page.goto(school+'&today=2027-01-19#profile');
    await has('#growth-note',/暂无|还没有/);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),JSON.stringify(synthetic));
    await page.goto(school+'#profile');
    await has('#profile-stats',/2 \/ 12/);
    page.once('dialog', d=>d.accept());
    await el('#reset').click();
    await has('#growth-note',/暂无|还没有/);
    assert.deepEqual(errors,[]);
    console.log('OK profile: empty, tab continuity, updates, history, regression, filters, preview, reset, no writes or external requests');
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
