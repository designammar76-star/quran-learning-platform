import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const enabled=process.env.RUN_DATABASE_INTEGRATION_TESTS==='true';
test('live memorization attempts are idempotent and only the assigned verified teacher can complete a journey stage',{skip:!enabled},async()=>{
  const connectionString=process.env.DATABASE_URL;
  assert.ok(connectionString,'DATABASE_URL is required.');
  assert.match(new URL(connectionString).pathname,/test/i,'Refusing to run against a non-test database.');
  const apiRequire=createRequire(path.join(root,'apps/api/package.json'));
  const ts=apiRequire('typescript'); apiRequire('reflect-metadata');
  apiRequire.extensions['.ts']=(module,filename)=>{
    const fs=apiRequire('node:fs');
    const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}});
    module._compile(compiled.outputText,filename);
  };
  const {Pool}=apiRequire('pg');
  const {DatabaseService}=apiRequire(path.join(root,'apps/api/src/database/database.service.ts'));
  const {JourneyService}=apiRequire(path.join(root,'apps/api/src/modules/journey/journey.service.ts'));
  const {MemorizationService}=apiRequire(path.join(root,'apps/api/src/modules/journey/memorization.service.ts'));
  const pool=new Pool({connectionString,max:6}); const database=new DatabaseService(pool);
  const journey=new JourneyService(database); const memorization=new MemorizationService(database);
  const userIds=[];
  async function user(role,name){
    const subject=randomUUID();
    const result=await pool.query("INSERT INTO users(role,status,display_name,auth_provider,auth_subject) VALUES($1::user_role,'active',$2,'supabase',$3) RETURNING id::text AS id",[role,name,subject]);
    userIds.push(result.rows[0].id); return {id:result.rows[0].id,subject};
  }
  try{
    const student=await user('student','Memorization Integration Student');
    const teacher=await user('teacher','Memorization Integration Teacher');
    const otherTeacher=await user('teacher','Unassigned Integration Teacher');
    await pool.query("INSERT INTO student_profiles(user_id,age_band) VALUES($1::uuid,'10-13')",[student.id]);
    await pool.query("INSERT INTO teacher_profiles(user_id,verification_status,verified_at) VALUES($1::uuid,'approved',now()),($2::uuid,'approved',now())",[teacher.id,otherTeacher.id]);
    await pool.query("INSERT INTO teacher_student_relationships(teacher_id,student_id,status) VALUES($1::uuid,$2::uuid,'active')",[teacher.id,student.id]);
    await journey.listMine(student.subject);
    await journey.startStage(student.subject,1);
    const key=randomUUID();
    const first=await memorization.submitLiveAttempt(student.subject,1,key);
    const replay=await memorization.submitLiveAttempt(student.subject,1,key);
    assert.equal(first.id,replay.id);
    assert.equal(first.status,'submitted');
    assert.equal((await memorization.listAssignedAttempts(teacher.subject)).attempts[0].id,first.id);
    await assert.rejects(memorization.reviewAttempt(otherTeacher.subject,first.id,1,'passed','تم التسميع'),error=>error.getStatus()===403&&error.getResponse().code==='MEMORIZATION_ATTEMPT_NOT_ASSIGNED');
    const retry=await memorization.reviewAttempt(teacher.subject,first.id,1,'needs_revision','راجع ضبط الآيات ثم أعد التسميع.');
    assert.equal(retry.status,'needs_revision');
    assert.equal((await journey.listMine(student.subject)).stages[0].status,'needs_revision');
    await journey.startStage(student.subject,1);
    const second=await memorization.submitLiveAttempt(student.subject,1,randomUUID());
    const approved=await memorization.reviewAttempt(teacher.subject,second.id,1,'passed','أحسنت، التلاوة صحيحة.');
    assert.equal(approved.stageCompleted,true);
    assert.equal((await journey.listMine(student.subject)).stages[0].status,'completed');
    const next=await journey.startStage(student.subject,2);
    assert.equal(next.status,'in_progress');
    const guardianConsent=(await pool.query('SELECT count(*)::int AS count FROM guardian_consents WHERE student_id=$1::uuid',[student.id])).rows[0].count;
    assert.equal(guardianConsent,0,'Live memorization requests must not require guardian approval.');
  }finally{
    if(userIds.length){
      await pool.query('DELETE FROM student_journey_progress WHERE student_id=ANY($1::uuid[])',[userIds]);
      await pool.query('DELETE FROM memorization_attempts WHERE student_id=ANY($1::uuid[]) OR teacher_id=ANY($1::uuid[])',[userIds]);
      await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[userIds]);
    }
    await pool.end();
  }
});
