import assert from 'node:assert/strict';
import test from 'node:test';
import { openJournal } from '../school/session.mjs';
import { syncRecords } from '../school/cloud.mjs';

const skills = [{ id:'go', questions:[{id:'q',options:['a','b'],answer:0}], assessment:{id:'exam',options:['a','b'],answer:1} }];
const today = '2026-12-28';
const old = {skillId:'go', questionId:'q', date:'2026-12-27', correct:true};
const row = {...old, date:today, correct:false, choice:1};
const exam = {...old, date:today, questionId:'exam', kind:'assessment', choice:1};
const repo = {full_name:'Elysiasd/study-plan-checkins',private:true,visibility:'private',default_branch:'main'};
const base = 'https://api.github.com/repos/' + repo.full_name;
const token = 'test-only';
const db = records => ({version:1,records});
function server({info=repo, file=db([]), status=200, conflict=0}={}) {
  let puts = 0, sha='one';
  async function api(url, options) {
    assert.equal(options.headers.Authorization, 'Bearer '+token);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert(!url.includes(token));
    if (url===base) return Response.json(info);
    assert.equal(url.split('?')[0], base+'/contents/school-attempts.json');
    if (options.method==='PUT') {
      puts++;
      const body = JSON.parse(options.body);
      assert.equal(body.branch,'main');
      assert.equal(body.sha,sha);
      if (conflict-->0) { file=db([old]); sha='two'; return new Response('',{status:409}); }
      file=JSON.parse(atob(body.content));
      assert(!JSON.stringify(file).includes(token));
      return Response.json({content:{sha:'three'}});
    }
    if (status!==200) return new Response('',{status});
    return Response.json({sha, encoding:'base64',content:btoa(JSON.stringify(file))});
  }
  return {sync:records=>syncRecords({token,records,skills,today,fetchImpl:api}),get puts(){return puts;},get file(){return file;}};
}
test('legacy practice and an independent assessment survive reload without changing practice',()=>{
  let raw=JSON.stringify([old]);
  const open=()=>openJournal(()=>({getItem:()=>raw,setItem:(_,v)=>raw=v}),skills);
  const j=open();
  assert(j.add(exam));
  assert(!j.add({...exam,date:'2026-12-29'}));
  assert(j.add(row));
  assert.deepEqual(open().attempts,[old,row]);
  assert.deepEqual(open().assessments,[exam]);
  assert.equal(open().records.length,3);
  assert(!j.add({...row,date:'2026-12-29',choice:0}));
});
test('merge remote + local, idempotent and isolated from check-ins', async()=>{
  const s=server({file:db([old])});
  const r=await s.sync([row,exam]);
  assert.deepEqual(r,[old,row,exam]);
  assert.deepEqual(s.file,db(r));
  assert.deepEqual(await s.sync(r),r);
  assert.equal(s.puts,1);
});
test('nonprivate, renamed, missing, malformed, future or unsupported data never written',async()=>{
  for(const args of [{info:{...repo,private:false}},{info:{...repo,visibility:'public'}},{info:{...repo,full_name:'other/repo'}},{status:404},{status:401},{file:{}},{file:{...db([]),version:2}},{file:db([{...old,token}])},{file:db([{...row,choice:9}])},{file:db([{...row,date:'2026-12-29'}])}]){
    const s=server(args);await assert.rejects(s.sync([exam]));assert.equal(s.puts,0);
  }
  const s=server();await assert.rejects(s.sync([{...row,token}]));assert.equal(s.puts,0);
});
test('SHA conflict rereads first and gives up after three writes',async()=>{
  const retry=server({conflict:1});assert.deepEqual(await retry.sync([exam]),[old,exam]);assert.equal(retry.puts,2);
  const fail=server({conflict:5});await assert.rejects(fail.sync([exam]));assert.equal(fail.puts,3);
});
test('offline conflicts retained, one effective result per skill/day and per assessment', async()=>{
  const alternate = {...row,choice:0,correct:true};
  const later = {...exam,choice:0,correct:false};
  const s=server({file:db([row,exam])});
  const both=await s.sync([alternate,later]);
  const storage=new Map();
  const j=openJournal(()=>({getItem:()=>null,setItem:(k,v)=>storage.set(k,v)}),skills);
  assert(j.replace(both));
  assert.deepEqual(j.attempts,[row]);
  assert.deepEqual(j.assessments,[exam]);
  assert.equal(j.records.length,4);
  assert.deepEqual(await s.sync(both),both);
  assert.equal(s.puts,1);
});
