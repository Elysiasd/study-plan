// Disposable synthetic browser. Never touches a real journal or GitHub credentials.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=new URL(process.argv[2] || 'http://127.0.0.1:8766/');
async function run(){
  const browser=await chromium.launch();
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const q=r.request();
      if(q.method()==='GET' && new URL(q.url()).origin===base.origin) return r.continue();
      errors.push('unexpected request');return r.abort();
    });
    await p.clock.setFixedTime(new Date('2027-01-22T10:00:00Z'));
    const el=s=>p.locator(s);
    const goto=path=>p.goto(new URL(path,base).href);
    const has=async(s,re)=>assert.match(await el(s).innerText(),re);
    await goto('#today');
    await has('.day-head',/把一句找图请求拆成两步/);
    await el('.predict').waitFor();
    await el('.node[data-step="1"]').click();
    await has('.infra-demo output',/A → D/);
    await el('[name=weight]').press('Home');await has('.infra-demo output',/D → A/);
    await el('[name=place]').selectOption('雪谷');await has('.infra-demo output',/没有/);
    await el('.node[data-step="2"]').click();await has('#reading',/实验/);
    assert.match(await el('.source-edit').inputValue(),/photos =/);
    await goto('#seq');await el('.road').waitFor();assert.equal(await el('.days .day').count(),90);
    assert.doesNotMatch(await el('#app').innerText(),/GMP 调度|面试八股|goroutine/);
    await goto('#p0');await el('.infra-index').first().waitFor();assert.equal(await el('.infra-index li').count(),77);
    await el('[data-mod="推理系统"]').click();assert.equal(await el('.infra-index li').count(),6);
    await el('.infra-index a[href="#day/71"]').click();await el('.node[data-step="1"]').click();await has('.infra-demo output',/16 个并发/);
    await el('[name=heads]').selectOption('4');await has('.infra-demo output',/32 个并发/);
    await p.setViewportSize({width:320,height:780});
    const issues=await p.evaluate(async()=>{
      const bad=[];
      for(let i=1;i<=91;i++){
        const ready=new Promise(resolve=>window.addEventListener('hashchange',()=>requestAnimationFrame(()=>resolve()),{once:true}));
        location.hash='#day/'+i;await ready;
        if(document.documentElement.scrollWidth>innerWidth || !document.querySelector(`.desk[data-n="${i}"]`) ||
          (document.querySelectorAll('.node').length!==1 && (document.querySelectorAll('.node').length!==5 || !document.querySelector('pre code')))) bad.push(i);
      }return bad;
    });
    assert.deepEqual(issues,[]);
    await p.evaluate(()=>localStorage.setItem('studyplan.school.v1',JSON.stringify([{date:'2026-12-29',skillId:'go-channel',questionId:'channel-samples',correct:false}])));
    await goto('school/');await el('#prompt').waitFor();await has('#practice',/语义主体/);
    await has('#total',/0 \/ 14/);
    await el('#practice input').nth(1).check();await el('#practice button[type=submit]').click();await has('#practice',/答对了/);
    await el('nav a[href="#profile"]').click();await el('#profile-stats').waitFor();await has('#profile-stats',/1 \/ 14/);
    await el('#domain').selectOption('intent');assert.equal(await el('#skill-rows details').count(),3);
    await el('nav a[href="#coach"]').click();await el('#reply p').waitFor();await has('#itinerary',/查询计划/);
    assert.doesNotMatch(await el('#coach-view').innerText(),/Go channel|GIL|Node 事件循环/);
    await el('#track-switch').click();await el('#prompt').waitFor();await has('#practice',/Go channel/);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('studyplan.school.v1')).length),2);
    assert.deepEqual(errors,[]);
    console.log('OK: all days, 320px, search and KV demos, suggested path, journal migration, archive');
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
