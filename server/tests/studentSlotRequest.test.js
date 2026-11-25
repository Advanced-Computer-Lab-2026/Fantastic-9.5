import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { signSessionToken } from '../src/services/session.service.js';

const user = '64a000000000000000000001', other = '64a000000000000000000002';
const id = n => n.toString(16).padStart(24, '0');
function q(value) {
  const query = { select:()=>query, populate:()=>query, sort:()=>query,
    skip:n=>{query.offset=n;return query;}, limit:n=>{query.size=n;return query;},
    lean:async()=>Array.isArray(value) ? value.slice(query.offset??0,(query.offset??0)+(query.size??value.length)) : value,
    then:(resolve,reject)=>Promise.resolve(value).then(resolve,reject) };
  return query;
}
test('student slot requests HTTP ownership, history and atomic withdrawal', async t => {
  process.env.JWT_SECRET = 'student-slot-tests-only';
  let role='student', advising=true, active=true;
  let rows = [];
  const matches = (r,f) => Object.entries(f).every(([k,v])=>r[k]===v);
  t.mock.method(User,'findById',()=>q({_id:user,role,isActive:active}));
  t.mock.method(StudentProfile,'exists',filter=>{assert.equal(filter.user,user);assert.equal(filter.studentType,'advising');return q(advising?{user}:null);});
  t.mock.method(SlotChangeRequest,'countDocuments',filter=>Promise.resolve(rows.filter(r=>matches(r,filter)).length));
  t.mock.method(SlotChangeRequest,'find',filter=>{assert.deepEqual(filter,{student:user});return q(rows.filter(r=>matches(r,filter)));});
  t.mock.method(SlotChangeRequest,'exists',filter=>q(rows.find(r=>matches(r,filter))??null));
  t.mock.method(SlotChangeRequest,'updateOne',async(filter,update)=>{
    assert.equal(filter.student,user);assert.equal(filter.status,'pending');
    assert.deepEqual(update,{$set:{status:'withdrawn'}});
    const row=rows.find(r=>matches(r,filter));if(!row)return {modifiedCount:0};
    row.status='withdrawn';return {modifiedCount:1};
  });
  t.mock.method(Schedule,'updateOne',()=>{throw Error('Must not write schedules');});
  t.mock.method(CourseOffering,'updateOne',()=>{throw Error('Must not write seats');});
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const base='http://127.0.0.1:'+server.address().port+'/api/slot-change-requests/me';
  async function request(path='',method='GET',authenticated=true) {
    const response=await fetch(base+path,{method,headers:authenticated?{Cookie:'session='+signSessionToken(user)}:{}});
    return {status:response.status,body:await response.json()};
  }
  const withdraw = n=>request('/'+id(n)+'/withdraw','PATCH');
  await t.test('unauthenticated and inactive accounts denied',async()=>{
    assert.equal((await request('','GET',false)).status,401);active=false;assert.equal((await request()).status,401);active=true;
  });
  await t.test('normal students and staff denied',async()=>{
    advising=false;assert.equal((await request()).status,403);assert.equal((await withdraw(1)).status,403);advising=true;
    for(role of ['admin','advisor','coordinator']) { assert.equal((await request()).status,403);assert.equal((await withdraw(1)).status,403); }role='student';
  });
  await t.test('all statuses and response details are visible only to owner',async()=>{
    rows=['pending','approved','rejected','withdrawn'].map((status,i)=>({_id:id(i+1),student:user,status,slotType:'lab',
      offering:{course:{_id:id(9),code:'CSEN 301',name:'Course'},slots:[{_id:id(10),groupNumber:2,sessions:[]}]},
      currentSlot:id(10),replacementSlot:status==='approved'?id(10):null,responseNote:'Decision note',
      respondedBy:{fullName:'Reviewer',role:'advisor'},respondedAt:'2026-11-18',preferenceNote:'Tuesday'}));
    rows.push({_id:id(8),student:other,status:'pending'});
    const {body,status}=await request();assert.equal(status,200);assert.equal(body.data.total,4);
    assert.deepEqual(body.data.items.map(r=>r.status),['pending','approved','rejected','withdrawn']);
    assert.equal(body.data.items[1].replacementGroup.groupNumber,2);assert.equal(body.data.items[1].responseNote,'Decision note');
    assert.equal(body.data.items[1].respondedBy.fullName,'Reviewer');
  });
  await t.test('missing records and foreign requests return identical 404',async()=>{
    assert.deepEqual(await withdraw(8),await withdraw(999));
  });
  await t.test('resolved requests cannot be withdrawn',async()=>{
    for(const n of [2,3,4]) assert.equal((await withdraw(n)).status,409);
  });
  await t.test('simultaneous withdrawals have one winner and preserve the record',async()=>{
    const results=await Promise.all([withdraw(1),withdraw(1)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    assert.equal(rows[0].status,'withdrawn');assert.equal(rows.length,5);
  });
  await t.test('an approval committed before withdrawal wins',async()=>{
    rows[0].status='approved';assert.equal((await withdraw(1)).status,409);assert.equal(rows[0].status,'approved');
  });
  await t.test('pagination, removed references and empty state',async()=>{
    rows=Array.from({length:21},(_,i)=>({_id:id(i+1),student:user,status:'approved',offering:null,replacementSlot:id(10)}));
    const page=await request('?page=2');assert.equal(page.body.data.items.length,1);assert.equal(page.body.data.items[0].course.code,'Removed course');
    assert.equal(page.body.data.items[0].replacementSlotId,id(10));assert.equal((await request('?page=99')).body.data.page,2);
    rows=[];assert.deepEqual((await request()).body.data.items,[]);
  });
  await t.test('invalid IDs, pages and owner override rejected',async()=>{
    for(const query of ['?page=0','?page=1.5','?page=1&page=2','?student='+other])assert.equal((await request(query)).status,400);
    assert.equal((await request('/bad/withdraw','PATCH')).status,400);
  });
});
