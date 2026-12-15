import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const enabled=process.env.RUN_AUDIO_STORAGE_INTEGRATION_TESTS==='true';

test('S3-compatible private audio upload, FFprobe validation, playback and deletion work end to end', {skip:!enabled}, async()=>{
  assert.equal(process.env.AUDIO_UPLOADS_ENABLED,'true');
  assert.ok(process.env.AUDIO_STORAGE_ENDPOINT);
  assert.ok(process.env.AUDIO_STORAGE_BUCKET);
  const apiRequire=createRequire(path.join(root,'apps/api/package.json'));
  const ts=apiRequire('typescript');
  apiRequire('reflect-metadata');
  apiRequire.extensions['.ts']=(module,filename)=>{
    const fs=apiRequire('node:fs');
    const source=fs.readFileSync(filename,'utf8');
    const compiled=ts.transpileModule(source,{fileName:filename,compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,
      emitDecoratorMetadata:true,esModuleInterop:true,
    }});
    module._compile(compiled.outputText,filename);
  };
  const {AudioStorageService}=apiRequire(path.join(root,'apps/api/src/modules/audio/audio-storage.service.ts'));
  const studentId=randomUUID(),teacherId=randomUUID(),progressId=randomUUID();
  let asset=null;
  const db={
    transaction:async operation=>operation({query:async(statement,values=[])=>{
      if(statement.includes("FROM users WHERE auth_provider='supabase'")) return [{id:studentId,role:'student',status:'active'}];
      if(statement.includes('SELECT COUNT(*)::text AS count FROM recitation_audio_assets')) return [{count:'0'}];
      if(statement.includes('FROM student_journey_progress p JOIN journey_stages')) return [{id:progressId}];
      if(statement.includes('SELECT rel.teacher_id::text AS id FROM teacher_student_relationships')) return [{id:teacherId}];
      if(statement.includes('INSERT INTO recitation_audio_assets')) {
        asset={id:values[0],student_id:values[1],assigned_teacher_id:values[2],purpose:values[3],object_key:values[4],mime_type:values[5],size_bytes:values[6],status:'upload_pending',progress_id:values[7],talent_review_request_id:values[8],upload_expires_at:values[9],retention_expires_at:values[10]};
        return [];
      }
      if(statement.includes('SELECT * FROM recitation_audio_assets')) return asset?[{...asset}]:[];
      if(statement.includes("SET status='ready'")) {asset.status='ready';asset.duration_seconds=1;return [];}
      if(statement.includes("SET status='deletion_pending'")) {asset.status='deletion_pending';return [];}
      if(statement.includes("SET status='deleted'")) {asset.status='deleted';return [];}
      return [];
    }}),
  };
  const audio=new AudioStorageService(db);
  const sampleRate=8000, samples=sampleRate;
  const wav=Buffer.alloc(44+samples*2);
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVE',8);
  wav.write('fmt ',12); wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(sampleRate,24); wav.writeUInt32LE(sampleRate*2,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(samples*2,40);
  const intent=await audio.createUploadIntent(randomUUID(),{purpose:'memorization',mimeType:'audio/wav',sizeBytes:wav.length,stageNumber:1});
  assert.equal(intent.method,'PUT');
  assert.equal(intent.requiredHeaders['content-length'],String(wav.length));
  assert.equal(new URL(intent.uploadUrl).searchParams.get('X-Amz-Expires'),'300');
  const uploaded=await fetch(intent.uploadUrl,{method:'PUT',headers:intent.requiredHeaders,body:wav,redirect:'error'});
  assert.equal(uploaded.status,200);
  const completed=await audio.completeUpload('student-subject',intent.id);
  assert.equal(completed.status,'ready');
  const playback=await audio.createPlaybackUrl('student-subject',intent.id);
  assert.equal(playback.expiresInSeconds,60);
  const played=await fetch(playback.playbackUrl,{redirect:'error'});
  assert.equal(played.status,200);
  assert.equal(Buffer.from(await played.arrayBuffer()).length,wav.length);
  const deleted=await audio.deleteOwnRecording('student-subject',intent.id);
  assert.equal(deleted.status,'deleted');
  const afterDelete=await fetch(playback.playbackUrl,{redirect:'error'});
  assert.ok(afterDelete.status===403 || afterDelete.status===404);
});
