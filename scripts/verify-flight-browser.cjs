// Isolated browser with synthetic dates. No account or real check-in data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/').href;
const fixed = '?today=2027-01-22';

async function examine(browser, width, reducedMotion) {
  const page = await browser.newPage({viewport:{width,height:width>760?960:844},reducedMotion});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const loc = s => page.locator(s);
  const quiet = reducedMotion === 'reduce';
  await page.goto(base + fixed + '#today');
  await loc('.plane').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.effect.getTiming().iterations === Infinity).length), 0);
  assert(await loc('.lcard h2').evaluate(x => x.getBoundingClientRect().bottom < innerHeight));
  assert.deepEqual(await loc('.node small').allTextContents(), ['5 分钟','10 分钟','20 分钟','5 分钟','5 分钟']);
  // Inspect the animation on click, not after a remote browser round trip.
  const started = await loc('.node[data-step="2"]').evaluate(button => {
    button.click();
    return document.querySelector('.plane').getAnimations().length;
  });
  assert.equal(started, quiet ? 0 : 1);
  await page.waitForFunction(y => Math.abs(document.querySelector('#reading').getBoundingClientRect().top-y) < 3, width>760 ? 96 : 152);
  assert.equal(await loc('.node[aria-pressed=true]').getAttribute('data-step'),'2');
  await page.evaluate(() => {
    for (const i of [0,1,3,4,2,1]) document.querySelector(`.step[data-step="${i}"]`).click();
  });
  await loc('.plane').evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)));
  assert.equal(await loc('.node[aria-pressed=true]').getAttribute('data-step'),'1');
  const aligned = await loc('.plane').evaluate(plane => {
    const a = plane.getBoundingClientRect(), b = document.querySelector('.node[aria-pressed=true] .disc').getBoundingClientRect();
    return Math.abs(a.left+a.width/2-b.left-b.width/2)<1 && Math.abs(a.top+a.height/2-b.top-b.height/2)<1;
  });
  assert(aligned);
  await loc('#reading .code-card').first().waitFor();
  await loc('[data-read=focus]').click();
  assert(!await loc('.path').isVisible());
  await page.keyboard.press('Escape');
  assert(await loc('.path').isVisible());
  await page.goto(base + '?today=2027-01-03#today');
  await loc('.plane').waitFor();
  assert.equal(await loc('.path .node').count(),1);
  assert.equal(await loc('.node small').innerText(),'10 分钟');
  await page.goto(base + 'school/' + fixed + '#study');
  await loc('#practice input').first().check();
  await loc('#practice form button[type=submit]').click();
  await loc('.result.is-bad').waitFor();
  assert(!await loc('.result').evaluate(x => getComputedStyle(x).animationName.includes('shake')));
  await loc('.school-nav a[href="#coach"]').click();
  await loc('#reply p').waitFor();
  const animated = await loc('#quick-asks button').nth(1).evaluate(button => {
    button.click();
    return document.querySelector('#reply p').getAnimations().length;
  });
  assert.equal(animated, quiet ? 0 : 1);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('OK flight, reader landing, rapid switching, focus, Sunday, wrong feedback, coach:',width,reducedMotion);
}
(async () => {
  const browser = await chromium.launch();
  try {
    for (const mode of ['no-preference','reduce']) {
      for (const width of [1440,390]) await examine(browser,width,mode);
    }
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
