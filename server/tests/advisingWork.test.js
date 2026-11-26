import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { eligibility, validateProjectCourses } from '../src/services/bachelorProject.service.js';
import { allowanceFor } from '../src/services/advisingSchedule.service.js';
import { compare, decide, previewOwnSlot, submitChange } from '../src/services/slotChange.service.js';
import { eventDescription, deliverStudentEvent } from '../src/services/studentEvent.service.js';
import { Schedule } from '../src/models/Schedule.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { Notification } from '../src/models/Notification.js';

const curriculum = [{ major:'CS', semester:3 }];
const catalogue = ['AS 102','SM 101','CPS 402','RPW 401','Core A','Core B','Core C'].map(code => ({_id:code, code, curriculum}));
const records = catalogue.map(c => ({course:c._id, status:'passed'}));
test('eligibility distinguishes repeat passes, outstanding failures, missing English and unattended courses', () => {
  const result = rows => eligibility(catalogue, rows,'CS').eligible;
  const failures = records.map((r,i) => i >= 4 ? {...r,status:'failed'} : r);
  assert.equal(result(failures),false);
  assert.equal(result([...failures,records[4]]),true);
  assert.equal(result(records.filter(r => r.course !== 'RPW 401')),false);
  assert.equal(result([...records.slice(0,-1),{course:'Core C',status:'unattended'}]),false);
  assert.equal(result(records),true);
});
test('semester allowance rounds up at GPA 3.70 and leaves unspecified semesters unknown', () => {
  for (const [semester,hours] of [[1,null],[3,26],[5,23],[7,21],[8,18]]) assert.equal(allowanceFor({currentSemester:semester,gpa:3.7}).allowedHours,hours);
  assert.equal(allowanceFor({currentSemester:3,gpa:3.69}).allowedHours,34);
});
function query(value) {
  const q = { populate:()=>q, select:()=>q, session:()=>q, sort:()=>q, lean:async()=>structuredClone(value),
    then:(ok,fail)=>Promise.resolve(value).then(ok,fail) }; return q;
}
test('project enforces separate course caps and links only settled approvals', async t => {
  let courses = ['Intro','Core2','German 1','Seminar'].map((name,i)=>({_id:String(i),course:{_id:String(i),name,type:'core',code:i === 2 ? 'DE 101' : name}}));
  let items = courses.map(o=>({course:o._id}));
  t.mock.method(CourseOffering,'find',()=>query(courses));
  t.mock.method(ExtraHoursRequest,'find',filter=>{ assert.deepEqual(filter.activatedAt,{$ne:null}); assert.equal(filter.revokedAt,null); assert.equal(filter.decision,'approved'); return query([{_id:'approval',items}]); });
  const validate = async () => { const entries = courses.map(o=>({offering:o._id})); await validateProjectCourses(entries,{user:'student'},'term',{}); return entries; };
  assert.ok((await validate()).every(e=>e.extraHoursRequest === 'approval'));
  items = items.slice(1); await assert.rejects(validate,/settled/);
  items = courses.map(o=>({course:o._id})); courses[2].course.code = 'CORE3'; await assert.rejects(validate,/at most two/);
});
const actor = {id:'advisor',role:'advisor'};
function slotFixture(t) {
  const meeting = {day:'sunday',startMinute:600,endMinute:660};
  const slot = (id,n,type='lecture') => ({_id:id,groupNumber:n,type,capacity:1,assignedCount:n===1?1:0,sessions:[meeting]});
  const offering = {_id:'course',course:{_id:'c',code:'C1',lectureHours:2},isPublished:true,slots:[slot('original',1),slot('target',2)]};
  const state = {request:{_id:'r',student:'student',term:'term',status:'pending',offering:'course',slotType:'lecture',currentSlot:'original'},
    schedule:{_id:'s',__v:1,readyForReviewAt:new Date(),entries:[{offering:'course',lectureSlot:'original'}]},
    offerings:[offering], deadline:true };
  t.mock.method(StudentProfile,'findOne',()=>query({user:'student',currentAdvisor:'advisor',studentType:'advising'}));
  t.mock.method(Schedule,'findOne',()=>query(state.schedule));
  t.mock.method(CourseOffering,'find',()=>query(state.offerings));
  t.mock.method(CourseOffering,'findOne',()=>query(state.offerings[0]));
  t.mock.method(CourseOffering,'exists',()=>query(true));
  t.mock.method(AcademicTerm,'findOne',()=>query({_id:'term'}));
  t.mock.method(AcademicTerm,'exists',()=>query(state.deadline));
  t.mock.method(SlotChangeRequest,'findById',()=>query(state.request));
  t.mock.method(mongoose.connection,'transaction',async fn=>{const old=structuredClone(state); try {return await fn({test:true});} catch(e){Object.assign(state,old);throw e;}});
  t.mock.method(CourseOffering,'updateOne',async (filter,update,{session})=>{
    assert.ok(session.test);
    const criteria=filter.slots.$elemMatch;
    const s=state.offerings[0].slots.find(o=>o._id===criteria._id);
    if(criteria.assignedCount.$lt && (state.finalSeatTaken || s.assignedCount>=criteria.assignedCount.$lt)) return {modifiedCount:0};
    s.assignedCount+=update.$inc['slots.$.assignedCount'];return {modifiedCount:1};
  });
  t.mock.method(Schedule,'updateOne',async (_,u)=>{if(u.$set) state.schedule.entries=u.$set.entries; state.schedule.__v++; return {modifiedCount:1};});
  t.mock.method(SlotChangeRequest,'updateOne',async (_,u)=>{Object.assign(state.request,u.$set);return {modifiedCount:1};});
  return state;
}
test('submission requires review and deadline and never moves a seat',async t=>{
  const s=slotFixture(t); const input={offering:'course',slotType:'lecture',currentSlot:'original'};
  t.mock.method(SlotChangeRequest,'create',async ([doc])=>{assert.equal(doc.student,'student');return [{id:'r',status:'pending'}];});
  const submit=()=>submitChange({id:'student'},input);
  s.deadline=false;await assert.rejects(submit,/deadline/);s.deadline=true;
  s.schedule.processedAt=new Date();await assert.rejects(submit,/ready for student review/);s.schedule.processedAt=null;
  await submit(); assert.equal(s.offerings[0].slots[1].assignedCount,0);
});
test('student preview is read-only and limited to an assigned slot before the deadline', async t => {
  const state = slotFixture(t);
  t.mock.method(StudentProfile, 'exists', async filter => {
    assert.deepEqual(filter, { user: 'student', studentType: 'advising' });
    return { _id: 'profile' };
  });
  const input = { offering: 'course', slotType: 'lecture', currentSlot: 'original' };
  const student = { id: 'student', role: 'student' };
  const before = structuredClone(state);
  const result = await previewOwnSlot(student, input);
  assert.equal(result.current.id, 'original');
  assert.equal(result.alternatives[0].id, 'target');
  assert.deepEqual(state, before);
  await assert.rejects(() => previewOwnSlot(student, { ...input, currentSlot: 'target' }), /no longer assigned/);
  state.deadline = false;
  await assert.rejects(() => previewOwnSlot(student, input), /deadline/);
  await assert.rejects(() => previewOwnSlot(actor, input), /Only advising students/);
});

test('review excludes the replaced session, rejects another advisor, and atomically moves seats',async t=>{
  const s=slotFixture(t); await assert.rejects(()=>compare('r',{role:'advisor',id:'other'}),/cannot review/);
  assert.deepEqual((await compare('r',actor)).alternatives[0].clashes,[]);
  await decide('r',actor,'approved','target','OK');
  assert.deepEqual(s.offerings[0].slots.map(x=>x.assignedCount),[0,1]); assert.equal(s.schedule.entries[0].lectureSlot,'target');
  assert.equal(s.request.responseNote,'OK'); assert.ok(s.schedule.readyForReviewAt);
  await assert.rejects(()=>decide('r',actor,'rejected',null,null),/resolved/);
});
test('last seat lost after preview rolls back release; rejection preserves schedule',async t=>{
  const s=slotFixture(t); s.finalSeatTaken=true;
  await assert.rejects(()=>decide('r',actor,'approved','target',null),/full/);
  assert.deepEqual(s.offerings[0].slots.map(x=>x.assignedCount),[1,0]); assert.equal(s.request.status,'pending');
  await decide('r',actor,'rejected',null,'Stay in group 1');assert.equal(s.schedule.entries[0].lectureSlot,'original');
});
test('a real clash blocks approval',async t=>{
  const s=slotFixture(t); const o=structuredClone(s.offerings[0]); o._id='other'; o.course.code='C2'; s.offerings.push(o);
  s.schedule.entries.push({offering:'other',lectureSlot:'original'});
  const comparison = await compare('r', actor);
  assert.match(comparison.alternatives[0].clashes[0], /C2/);
  assert.deepEqual(comparison.unchanged.map(meeting => meeting.code), ['C2']);
  await assert.rejects(()=>decide('r',actor,'approved','target',null),/clashes/);
});
test('student events do not emit on draft edits; a replay uses the same owned inbox key',async t=>{
  assert.equal(eventDescription('GraduationPlan',{submittedAt:new Date()}),null);
  const events=[['GraduationPlan',{decision:'accepted'}],['ExitExamRequest',{decision:'approved'}],['DeferredCharge',{status:'outstanding'}],
    ['ExtraHoursPayment',{status:'failed'}],['ExtraHoursReversal',{kind:'refund'}],['ExtraHoursRequest',{decision:'rejected'}],
    ['Schedule',{readyForReviewAt:new Date()}],['ScheduleActivity',{action:'reopened'}],['SwapRequest',{status:'completed'}]];
  for(const [model,fields] of events) assert.ok(eventDescription(model,fields));
  t.mock.method(StudentProfile,'find',filter=>{assert.equal(filter.studentType,'advising');assert.deepEqual(filter.user.$in,['student']);return query([{user:'student'}]);});
  const keys=new Set();t.mock.method(Notification,'updateOne',async filter=>keys.add(JSON.stringify(filter)));
  const event={ns:{coll:SlotChangeRequest.collection.name},operationType:'update',_id:{_data:'token'},fullDocument:{student:'student'},updateDescription:{updatedFields:{status:'approved'}}};
  await deliverStudentEvent(event);await deliverStudentEvent(event);assert.equal(keys.size,1);
});

test('adding a project rechecks the current draft, eligibility and staff scope before writing',async t=>{
  const { addProject } = await import('../src/services/advisingInfo.service.js');
  const { Course } = await import('../src/models/Course.js');
  const { CourseRecord } = await import('../src/models/CourseRecord.js');
  const student='64a000000000000000000001', coordinator={role:'coordinator',id:'64a000000000000000000002'};
  let attempts=records, draft={_id:'s',__v:1,entries:[]}, saved;
  t.mock.method(mongoose.connection,'transaction',fn=>fn({}));
  t.mock.method(StudentProfile,'findOne',()=>query({user:student,major:'CS',studentType:'advising'}));
  t.mock.method(AcademicTerm,'findOne',()=>query({_id:'term'}));
  t.mock.method(Schedule,'findOne',()=>query(draft));
  t.mock.method(Course,'find',()=>query(catalogue));t.mock.method(CourseRecord,'find',()=>query(attempts));
  t.mock.method(Schedule,'updateOne',async(filter,update,opts)=>{assert.ok(opts.session);assert.equal(filter.__v,1);saved=update.$set.bachelorProject;return {modifiedCount:1};});
  await assert.rejects(()=>addProject(student,'spring',{...coordinator,role:'admin'}),/Only Advisors/);
  attempts=[];await assert.rejects(()=>addProject(student,'spring',coordinator),/eligibility/);assert.equal(saved,undefined);
  attempts=records;draft.readyForReviewAt=new Date();await assert.rejects(()=>addProject(student,'spring',coordinator),/draft/);
  draft.readyForReviewAt=null;await addProject(student,'spring',coordinator);assert.equal(saved.season,'spring');assert.equal(saved.addedBy,coordinator.id);
});
test('derived advising workflow distinguishes settlement, pending decisions, reopening and processing',async ()=>{
  const { deriveStatus }=await import('../src/services/scheduleWorkflow.service.js');
  const status=(facts,schedule={readyForReviewAt:1})=>deriveStatus({studentType:'advising'},schedule,{pending:[],...facts}).workflowStatus;
  assert.equal(status({paymentChoice:true}),'Awaiting Payment Choice');assert.equal(status({settled:true}),'Ready to Process');
  assert.equal(status({deferred:true}),'Deferred to Next Installment'); assert.equal(status({pending:[{type:'slotChange'}]}),'Change Request Pending');
  assert.equal(status({reopened:true},{}),'Reopened');assert.equal(status({settled:true},{processedAt:1}),'Processed');
});
test('HTTP role gates protect advising info, project changes and slot decisions', async t => {
  const { default:app }=await import('../src/app.js');
  const { User }=await import('../src/models/User.js');
  const { signSessionToken }=await import('../src/services/session.service.js');
  const id='64a000000000000000000001'; let role='student';
  t.mock.method(User,'findById',()=>query({_id:id,isActive:true,role}));
  t.mock.method(StudentProfile,'findOne',()=>query(null));
  process.env.JWT_SECRET='isolated-advising-work-test';
  const server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const url='http://127.0.0.1:'+server.address().port+'/api/students/';
  const call=(path,method='GET',body,auth=true)=>fetch(url+path,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:'session='+signSessionToken(id)}:{})},body:body&&JSON.stringify(body)});
  assert.equal((await call(id+'/advising-info','GET',null,false)).status,401);
  assert.equal((await call(id+'/advising-info')).status,403);
  assert.equal((await call('slot-requests/'+id+'/decision','PATCH',{status:'rejected'})).status,403);
  for(role of ['advisor','coordinator','admin']) assert.equal((await call(id+'/advising-info')).status,404); // reached advising-only lookup
  assert.equal((await call(id+'/bachelor-project','PUT',{season:'winter'})).status,403);
  role='coordinator';assert.equal((await call(id+'/bachelor-project','PUT',{season:'summer'})).status,400);
  role='student';assert.equal((await call('me/slot-requests','POST',{offering:id,currentSlot:id,slotType:'lecture',preferenceNote:'x'.repeat(501)})).status,400);
});
