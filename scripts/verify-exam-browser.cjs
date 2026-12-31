// Simulate two browsers against an in-memory GitHub API. No credentials or live writes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8766/');
const school = new URL('school/?track=backend', base).href;
const repo = 'Elysiasd/study-plan-checkins';
const api = `https://api.github.com/repos/${repo}`;
const historyKey = 'studyplan.school.v1';
const authKey = 'studyplan.sync.v1';
const auth = JSON.stringify({token:'simulated-only',lastSynced:{}});
const backend = {version:1,records:[]};
let calls=0, writes=0, fail=false;
const errors=[];
async function intercept(route) {
  const req=route.request();
  const url = new URL(req.url());
  if (url.origin === base.origin && req.method()==='GET') return route.continue();
  if (!(url.href===api || url.href.split('?')[0]===api+'/contents/school-attempts.json')) {
    errors.push('Unexpected request ' + url.href);
    return route.abort();
  }
  calls++;
  assert.equal(req.headers().authorization,'Bearer simulated-only');
  if (fail) return route.fulfill({status:403, json:{}});
  if (url.href===api) return route.fulfill({json:{private:true,visibility:'private',default_branch:'main',full_name:repo}});
  if(req.method()==='PUT') {
    const body = req.postDataJSON();
    assert.equal(body.sha,`sha-${writes}`);
    const file=atob(body.content);
    assert(!file.includes('simulated-only'));
    backend.records=JSON.parse(file).records;
    return route.fulfill({json:{content:{sha:`sha-${++writes}`}}});
  }
  return route.fulfill({json:{sha:`sha-${writes}`,encoding:'base64',content:btoa(JSON.stringify(backend))}});
}
async function run(){
  const browser=await chromium.launch();
  try {
    const device=async()=>{
      const page=await browser.newPage({serviceWorkers:'block',viewport:{width:375,height:810}});
      page.on('pageerror',e=>errors.push(String(e)));
      await page.route('**/*',intercept);
      await page.clock.setFixedTime(new Date('2027-01-21T07:00:00Z'));
      page.setDefaultTimeout(10000);
      await page.goto(school);
      await page.locator('#cloud-link').waitFor();
      await page.evaluate(([k,v])=>localStorage.setItem(k,v),[authKey,auth]);
      return page;
    };
    const a=await device();
    const old = {skillId:'go-channel',questionId:'channel-samples',correct:false,date:'2027-01-20'};
    await a.evaluate(([k,r])=>localStorage.setItem(k,JSON.stringify([r])),[historyKey,old]);
    await a.reload();
    await a.locator('#cloud-toggle').waitFor();
    assert.equal(calls,0);
    await a.locator('#cloud-toggle').click();
    const wait = (p,n)=>p.getByText(`私库已同步 · ${n} 条记录`,{exact:true}).waitFor();
    await wait(a,1);
    assert.deepEqual(backend.records,[old]);
    assert.equal(await a.locator('#exam button').count(),0);
    await a.locator('#practice input').nth(2).check();
    await a.getByRole('button',{name:'提交答案'}).click();
    await wait(a,2);
    assert.equal(backend.records[1].choice,2);
    await a.getByRole('button',{name:'开始验收'}).click();
    assert(!(await a.locator('#exam').innerText()).includes('正确答案'));
    await a.locator('#exam input').nth(2).check();
    fail=true;
    await a.getByRole('button',{name:'提交验收'}).click();
    await a.getByText(/未同步，保留本机记录/).waitFor();
    assert.equal(backend.records.length,2);
    assert.equal(await a.locator('#exam-score').innerText(),'首次通过 1 / 1');
    assert.equal(await a.locator('#exam button').count(),0);
    assert.match(await a.locator('#daily').innerText(),/已做 2 题/);
    assert.match(await a.locator('#report').innerText(),/1 \/ 2/);
    assert.equal(await a.locator('#practice input').count(),0);
    fail=false;
    await a.locator('#cloud-retry').click();
    await wait(a,3);
    assert.equal(backend.records[2].kind,'assessment');
    assert.equal(await a.evaluate(k=>localStorage.getItem(k),authKey),auth);
    const b=await device();
    await b.reload();
    await b.locator('nav a[href="#profile"]').click();
    await b.locator('#profile-stats').waitFor();
    assert.match(await b.locator('#profile-stats').innerText(),/0 \/ 12/);
    await b.locator('#cloud-toggle').click();
    await wait(b,3);
    assert.match(await b.locator('#profile-stats').innerText(),/1 \/ 12/);
    assert.match(await b.locator('#profile-stats dd').last().innerText(),/1 \/ 1/);
    await b.locator('nav a[href="#study"]').click();
    await b.locator('#exam-score').waitFor();
    assert.equal(await b.locator('#exam-score').innerText(),'首次通过 1 / 1');
    assert.equal(await b.locator('#exam button').count(),0);
    assert.equal(writes,3);
    assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const n=calls;
    await b.goto(school+'&today=2027-01-25');
    await b.locator('#prompt').waitFor();
    assert(!await b.locator('#cloud').isVisible());
    assert.equal(calls,n);
    await a.locator('#cloud-toggle').click();
    await a.reload();
    await a.locator('#cloud-toggle').waitFor();
    assert.equal(calls,n);
    assert.deepEqual(errors,[]);
    console.log('OK opt-in, history, unlock, independent scoring, offline retry, second device, preview, stop');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
