// Isolated browser: no real calendar, account or outbound HTTP.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8918/');
(async()=>{
 const b=await chromium.launch();
 try {
  const p=await b.newPage({timezoneId:'America/New_York',reducedMotion:'reduce'});
  p.setDefaultTimeout(4500);
  const day='2026-12-31';
  const goto=path=>p.goto(new URL(path,base).href);
  const loc=s=>p.locator(s);
  let writes=0;
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===base.origin)return r.continue();
    if(u.hostname==='api.github.com'&&u.pathname.endsWith('/checkins.json')){
      if(r.request().method()!=='GET')writes++;
      return r.fulfill({json:{sha:'mock',content:btoa('{"days":[]}')}});
    }
    errors.push(u.hostname);return r.abort();
  });
  await p.clock.setFixedTime(new Date(day+'T08:00:00Z'));
  await goto('school/challenge.html?topic=basics');
  await p.evaluate(()=>{
    const old={'2026-12-08':'full','2026-12-31':'min'};
    localStorage.setItem('studyplan.checkins.v1',JSON.stringify(old));
    localStorage.setItem('studyplan.sync.v1',JSON.stringify({token:'fake',lastSynced:old}));
    localStorage.setItem('studyplan.lab.v1.1.2026-12-29','preserved');
    localStorage.setItem('studyplan.school.v1',JSON.stringify([{skillId:'query-intent',questionId:'intent-repair-manuals',correct:false,date:'2026-12-29'}]));
  });
  await goto('#today');await loc('.desk[data-n="1"]').waitFor();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('studyplan.sync.v1')).lastAt);
  assert.match(await loc('.day-head').innerText(),/第 1 天 · 周四/);
  assert.match(await loc('.punch').innerText(),/待打卡/);
  assert.deepEqual(await loc('.progress-head dd').allTextContents(),['0天','0天']);
  assert.equal(await p.evaluate(()=>localStorage.getItem('studyplan.checkins.v1')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('studyplan.lab.v1.1.2026-12-29')),'preserved');
  assert.equal(writes,0);
  await goto('#seq');await loc('.days').first().waitFor();assert.equal(await loc('.day.sun').count(),13);
  await goto('?track=backend#lesson/4');await loc('.desk[data-n="5"]').waitFor();
  assert.match(await loc('#reading').innerText(),/HTTPS/);
  await loc('#reading a[href*="topic=4"]').waitFor();
  await goto('school/');await loc('#practice h2').waitFor();
  assert.equal(await loc('#practice input').count(),0);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('studyplan.school.v1')).length),1);
  assert.deepEqual(errors,[]);
 } finally {await b.close()}
 console.log('OK: new start, retained notes and history, no sync revival, shifted Sundays and lesson links');
})().catch(e=>{console.error(e);process.exitCode=1});
