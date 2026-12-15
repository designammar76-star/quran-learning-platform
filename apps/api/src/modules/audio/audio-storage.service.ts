import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

type AudioPurpose = 'memorization' | 'talent_review';
type AudioMime = 'audio/mpeg' | 'audio/mp4' | 'audio/wav' | 'audio/webm' | 'audio/aac';
interface Actor { id: string; role: 'student' | 'teacher'; status: string }
interface AudioAsset {
  id: string; student_id: string; assigned_teacher_id: string | null; purpose: AudioPurpose;
  object_key: string; mime_type: AudioMime; size_bytes: number | string; status: string;
  progress_id: string | null; memorization_attempt_id: string | null; talent_review_request_id: string | null;
  upload_expires_at: Date; retention_expires_at: Date; duration_seconds?: number | null;
}
const MIME_EXT: Record<AudioMime,string> = {
  'audio/mpeg':'mp3','audio/mp4':'m4a','audio/wav':'wav','audio/webm':'webm','audio/aac':'aac',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const hmac = (key: Buffer | string, value: string) => createHmac('sha256',key).update(value).digest();
const hmacHex = (key: Buffer | string, value: string) => createHmac('sha256',key).update(value).digest('hex');
const awsEncode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
const awsPath = (value: string) => value.split('/').map(awsEncode).join('/');

@Injectable()
export class AudioStorageService {
  private readonly bucket = process.env.AUDIO_STORAGE_BUCKET?.trim() ?? '';
  private readonly endpoint = process.env.AUDIO_STORAGE_ENDPOINT?.trim() ?? '';
  private readonly region = process.env.AUDIO_STORAGE_REGION?.trim() || 'auto';
  private readonly accessKey = process.env.AUDIO_STORAGE_ACCESS_KEY_ID?.trim() ?? '';
  private readonly secretKey = process.env.AUDIO_STORAGE_SECRET_ACCESS_KEY?.trim() ?? '';
  private readonly enabled = process.env.AUDIO_UPLOADS_ENABLED?.trim().toLowerCase() === 'true';
  private readonly maxBytes = this.readInteger('AUDIO_MAX_FILE_BYTES', 15 * 1024 * 1024, 1024, 25 * 1024 * 1024);
  private readonly uploadTtl = this.readInteger('AUDIO_UPLOAD_URL_TTL_SECONDS', 300, 60, 600);
  private readonly playbackTtl = this.readInteger('AUDIO_PLAYBACK_URL_TTL_SECONDS', 60, 30, 300);
  private readonly retentionDays = this.readInteger('AUDIO_RETENTION_DAYS', 0, 0, 3650);
  private readonly auditRetentionDays = this.readInteger('AUDIO_AUDIT_RETENTION_DAYS', 0, 0, 3650);
  private validatorChecked = false;
  private validatorAvailable = false;
  private readonly maxDurationSeconds = this.readInteger('AUDIO_MAX_DURATION_SECONDS', 600, 1, 1800);

  constructor(private readonly database: DatabaseService) {}

  private readInteger(name: string, fallback: number, min: number, max: number): number {
    const raw = process.env[name];
    if (raw === undefined || raw.trim() === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(name + ' must be an integer between ' + min + ' and ' + max + '.');
    return value;
  }

  private storageConfiguration() {
    if (!this.bucket || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(this.bucket) || this.bucket.includes('..') || !this.endpoint || !this.accessKey || !this.secretKey) {
      throw new ServiceUnavailableException({ code:'AUDIO_STORAGE_NOT_CONFIGURED', message:'Private audio storage is not fully configured.' });
    }
    let endpoint: URL;
    try {
      endpoint = new URL(this.endpoint);
      const local = process.env.NODE_ENV !== 'production' && ['localhost','127.0.0.1'].includes(endpoint.hostname);
      if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash || (endpoint.protocol !== 'https:' && !(local && endpoint.protocol === 'http:'))) throw new Error();
    } catch { throw new ServiceUnavailableException({ code:'AUDIO_STORAGE_CONFIGURATION_INVALID', message:'The private audio storage endpoint is invalid.' }); }
    return endpoint;
  }

  private configuration() {
    if (!this.enabled) throw new ServiceUnavailableException({ code:'AUDIO_FEATURE_DISABLED', message:'Audio submissions are not enabled yet.' });
    if (this.retentionDays < 1 || this.auditRetentionDays < 1) throw new ServiceUnavailableException({ code:'AUDIO_RETENTION_POLICY_REQUIRED', message:'Approved audio and audit retention periods are required before uploads can be enabled.' });
    const endpoint = this.storageConfiguration();
    if (!this.validatorChecked) {
      const validator = spawnSync(process.env.AUDIO_FFPROBE_PATH?.trim() || 'ffprobe',['-version'],{timeout:2000,stdio:['ignore','ignore','ignore']});
      this.validatorAvailable = !validator.error && validator.status === 0;
      this.validatorChecked = true;
    }
    if (!this.validatorAvailable) throw new ServiceUnavailableException({code:'AUDIO_VALIDATOR_UNAVAILABLE',message:'The server audio validator must be installed before audio submissions can be enabled.'});
    return endpoint;
  }

  private presign(method: string, objectKey: string, expires: number, headers: Record<string,string> = {}) {
    const endpoint = this.storageConfiguration();
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g,'');
    const dateStamp = amzDate.slice(0,8);
    const host = endpoint.host.toLowerCase();
    const uri = (endpoint.pathname.replace(/\/$/,'') || '') + '/' + awsEncode(this.bucket) + '/' + awsPath(objectKey);
    const signedHeadersMap: Record<string,string> = { host, ...Object.fromEntries(Object.entries(headers).map(([key,value])=>[key.toLowerCase(),value.trim().replace(/\s+/g,' ')])) };
    const signedHeaderNames = Object.keys(signedHeadersMap).sort();
    const signedHeaders = signedHeaderNames.join(';');
    const canonicalHeaders = signedHeaderNames.map(name=>name+':'+signedHeadersMap[name]+'\n').join('');
    const scope = dateStamp + '/' + this.region + '/s3/aws4_request';
    const query: Record<string,string> = {
      'X-Amz-Algorithm':'AWS4-HMAC-SHA256',
      'X-Amz-Credential':this.accessKey+'/'+scope,
      'X-Amz-Date':amzDate,
      'X-Amz-Expires':String(expires),
      'X-Amz-SignedHeaders':signedHeaders,
    };
    const canonicalQuery = Object.entries(query).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>awsEncode(k)+'='+awsEncode(v)).join('&');
    const canonicalRequest = [method,uri,canonicalQuery,canonicalHeaders,signedHeaders,'UNSIGNED-PAYLOAD'].join('\n');
    const stringToSign = ['AWS4-HMAC-SHA256',amzDate,scope,sha256(canonicalRequest)].join('\n');
    const kDate = hmac('AWS4'+this.secretKey,dateStamp);
    const kRegion = hmac(kDate,this.region);
    const kService = hmac(kRegion,'s3');
    const kSigning = hmac(kService,'aws4_request');
    const signature = hmacHex(kSigning,stringToSign);
    const url = new URL(endpoint.origin + uri);
    for (const [key,value] of Object.entries(query)) url.searchParams.set(key,value);
    url.searchParams.set('X-Amz-Signature',signature);
    const { host: _host, ...requiredHeaders } = signedHeadersMap;
    return { url:url.toString(), headers:requiredHeaders };
  }

  private async actor(tx: DatabaseTransaction, subject: string, role: 'student'|'teacher'): Promise<Actor> {
    const rows = await tx.query<Actor>(
      "SELECT id::text AS id,role::text AS role,status::text AS status FROM users WHERE auth_provider='supabase' AND auth_subject=$1 AND role=$2 AND status='active' LIMIT 1",
      [subject,role],
    );
    if (!rows[0]) throw new ForbiddenException({ code:'AUDIO_ACCOUNT_NOT_ELIGIBLE', message:'An active platform account is required.' });
    if (role === 'teacher') {
      const verified = await tx.query<{ok:boolean}>("SELECT EXISTS(SELECT 1 FROM teacher_profiles WHERE user_id=$1::uuid AND verification_status='approved' AND verified_at IS NOT NULL) AS ok",[rows[0].id]);
      if (!verified[0]?.ok) throw new ForbiddenException({ code:'VERIFIED_TEACHER_REQUIRED', message:'An active verified teacher account is required.' });
    }
    return rows[0];
  }

  async createUploadIntent(subject: string, input: { purpose: AudioPurpose; mimeType: string; sizeBytes: number; stageNumber?: number; talentReviewRequestId?: string }) {
    this.configuration();
    if (!Object.hasOwn(MIME_EXT,input.mimeType) || !Number.isInteger(input.sizeBytes) || input.sizeBytes < 1024 || input.sizeBytes > this.maxBytes) {
      throw new BadRequestException({ code:'INVALID_AUDIO_FILE', message:'The audio format or file size is not supported.' });
    }
    if (input.purpose === 'memorization' && (!Number.isInteger(input.stageNumber) || (input.stageNumber ?? 0) < 1 || (input.stageNumber ?? 0) > 114 || input.talentReviewRequestId)) {
      throw new BadRequestException({ code:'INVALID_AUDIO_CONTEXT', message:'A valid memorization stage is required.' });
    }
    if (input.purpose === 'talent_review' && (!input.talentReviewRequestId || !UUID.test(input.talentReviewRequestId) || input.stageNumber !== undefined)) {
      throw new BadRequestException({ code:'INVALID_AUDIO_CONTEXT', message:'A valid talent review request is required.' });
    }
    return this.database.transaction(async tx => {
      const student = await this.actor(tx,subject,'student');
      const pendingUploads = await tx.query<{count:string}>(
        "SELECT COUNT(*)::text AS count FROM recitation_audio_assets WHERE student_id=$1::uuid AND status='upload_pending' AND upload_expires_at>now()",
        [student.id],
      );
      if (Number(pendingUploads[0]?.count ?? 0) >= 3) throw new ConflictException({code:'AUDIO_UPLOAD_LIMIT_REACHED',message:'Finish or wait for an existing upload before requesting another.'});
      let progressId: string | null = null;
      let teacherId: string | null = null;
      let talentRequestId: string | null = null;
      if (input.purpose === 'memorization') {
        const progress = await tx.query<{id:string}>(
          "SELECT p.id::text AS id FROM student_journey_progress p JOIN journey_stages s ON s.id=p.stage_id WHERE p.student_id=$1::uuid AND s.stage_number=$2 AND s.is_active=true AND p.status='in_progress' FOR UPDATE OF p",
          [student.id,input.stageNumber],
        );
        if (!progress[0]) throw new ConflictException({ code:'JOURNEY_STAGE_NOT_IN_PROGRESS', message:'Start the stage before uploading a recitation.' });
        progressId = progress[0].id;
        const teacher = await tx.query<{id:string}>(
          "SELECT rel.teacher_id::text AS id FROM teacher_student_relationships rel JOIN users u ON u.id=rel.teacher_id JOIN teacher_profiles tp ON tp.user_id=u.id WHERE rel.student_id=$1::uuid AND rel.status='active' AND u.status='active' AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL ORDER BY rel.started_at DESC,rel.id DESC LIMIT 1",
          [student.id],
        );
        if (!teacher[0]) throw new ForbiddenException({ code:'ACTIVE_VERIFIED_TEACHER_REQUIRED', message:'An active verified teacher relationship is required.' });
        teacherId = teacher[0].id;
      } else {
        const request = await tx.query<{id:string;assigned_teacher_id:string|null}>(
          "SELECT id::text AS id,assigned_teacher_id::text AS assigned_teacher_id FROM talent_review_requests WHERE id=$1::uuid AND student_id=$2::uuid AND status IN ('draft','submitted','needs_resubmission','assigned') FOR UPDATE",
          [input.talentReviewRequestId,student.id],
        );
        if (!request[0]) throw new NotFoundException({ code:'TALENT_REVIEW_REQUEST_NOT_FOUND', message:'The talent review request is not available.' });
        talentRequestId = request[0].id;
        teacherId = request[0].assigned_teacher_id;
      }
      const id = randomUUID();
      const extension = MIME_EXT[input.mimeType as AudioMime];
      const objectKey = 'recitations/' + student.id + '/' + id + '.' + extension;
      const expiresAt = new Date(Date.now()+this.uploadTtl*1000);
      const retentionAt = new Date(Date.now()+this.retentionDays*86400000);
      await tx.query(
        "INSERT INTO recitation_audio_assets (id,student_id,assigned_teacher_id,purpose,object_key,mime_type,size_bytes,status,progress_id,talent_review_request_id,upload_expires_at,retention_expires_at) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,'upload_pending',$8::uuid,$9::uuid,$10,$11)",
        [id,student.id,teacherId,input.purpose,objectKey,input.mimeType,input.sizeBytes,progressId,talentRequestId,expiresAt,retentionAt],
      );
      await this.audit(tx,id,student.id,'upload_intent_created',{purpose:input.purpose,sizeBytes:input.sizeBytes,mimeType:input.mimeType});
      const signed = this.presign('PUT',objectKey,this.uploadTtl,{
        'content-length':String(input.sizeBytes),
        'content-type':input.mimeType,
        'x-amz-meta-recording-id':id,
      });
      return { id, uploadUrl:signed.url, method:'PUT' as const, requiredHeaders:signed.headers, expiresAt, sizeBytes:input.sizeBytes, maxBytes:this.maxBytes };
    });
  }

  private async audit(tx: DatabaseTransaction, assetId: string, actorId: string | null, event: string, metadata: Record<string,unknown> = {}) {
    await tx.query(
      'INSERT INTO recitation_audio_access_events (asset_id,actor_user_id,event_type,metadata) VALUES ($1::uuid,$2::uuid,$3,$4::jsonb)',
      [assetId,actorId,event,JSON.stringify(metadata)],
    );
  }

  async completeUpload(subject: string, assetId: string) {
    this.configuration();
    const result = await this.database.transaction(async tx => {
      const student = await this.actor(tx,subject,'student');
      const rows = await tx.query<AudioAsset>('SELECT * FROM recitation_audio_assets WHERE id=$1::uuid AND student_id=$2::uuid FOR UPDATE',[assetId,student.id]);
      const asset = rows[0];
      if (!asset) throw new NotFoundException({ code:'AUDIO_ASSET_NOT_FOUND', message:'The audio recording was not found.' });
      if (asset.status !== 'upload_pending' || new Date(asset.upload_expires_at).getTime() < Date.now()) throw new ConflictException({ code:'AUDIO_UPLOAD_NOT_PENDING', message:'The upload is no longer pending.' });
      const head = this.presign('HEAD',asset.object_key,60);
      const response = await fetch(head.url,{method:'HEAD',signal:AbortSignal.timeout(8000),redirect:'error'});
      const length = Number(response.headers.get('content-length'));
      const contentType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      const recordingId = response.headers.get('x-amz-meta-recording-id');
      if (!response.ok || length !== Number(asset.size_bytes) || contentType !== asset.mime_type || recordingId !== asset.id || length > this.maxBytes) {
        await this.audit(tx,asset.id,student.id,'upload_rejected',{reason:'metadata_mismatch'});
        return { rejected:true as const, objectKey:asset.object_key, code:'AUDIO_UPLOAD_VALIDATION_FAILED' as const };
      }
      const range = this.presign('GET',asset.object_key,60);
      const sample = await fetch(range.url,{headers:{Range:'bytes=0-31'},signal:AbortSignal.timeout(8000),redirect:'error'});
      const bytes = new Uint8Array(await sample.arrayBuffer());
      if (!sample.ok || !this.validAudioSignature(asset.mime_type,bytes)) {
        await this.audit(tx,asset.id,student.id,'upload_rejected',{reason:'invalid_file_signature'});
        return { rejected:true as const, objectKey:asset.object_key, code:'AUDIO_SIGNATURE_INVALID' as const };
      }
      const duration = await this.probeAudio(asset.object_key,asset.mime_type);
      if (duration === null) {
        await this.audit(tx,asset.id,student.id,'upload_rejected',{reason:'media_validation_failed'});
        return { rejected:true as const, objectKey:asset.object_key, code:'AUDIO_MEDIA_VALIDATION_FAILED' as const };
      }
      await tx.query("UPDATE recitation_audio_assets SET status='ready',uploaded_at=now(),verified_at=now(),duration_seconds=$2,updated_at=now() WHERE id=$1::uuid AND status='upload_pending'",[asset.id,duration]);
      await this.audit(tx,asset.id,student.id,'upload_verified',{bytes:length});
      return { rejected:false as const, id:asset.id, status:'ready' as const, verifiedAt:new Date().toISOString() };
    });
    if (result.rejected) {
      await this.deleteObject(result.objectKey);
      await this.database.query("UPDATE recitation_audio_assets SET status='rejected',updated_at=now() WHERE id=$1::uuid AND status='upload_pending'",[assetId]);
      throw new BadRequestException({ code:result.code, message:'The uploaded audio did not pass server validation.' });
    }
    return result;
  }

  private async probeAudio(objectKey: string, mime: AudioMime): Promise<number | null> {
    const signed = this.presign('GET',objectKey,60);
    const response = await fetch(signed.url,{signal:AbortSignal.timeout(15000),redirect:'error'});
    if (!response.ok) throw new ServiceUnavailableException({code:'AUDIO_STORAGE_READ_FAILED',message:'The uploaded recording could not be read for validation.'});
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > this.maxBytes) return null;

    // ffprobe cannot reliably determine container duration from a non-seekable stdin pipe.
    // Validate a private, short-lived file so container metadata (including WAV duration) is available.
    let tempDirectory: string | undefined;
    try {
      tempDirectory = await mkdtemp(join(tmpdir(),'hifzroom-audio-'));
      const filePath = join(tempDirectory,'recording.'+MIME_EXT[mime]);
      await writeFile(filePath,bytes,{flag:'wx',mode:0o600});
      const args = ['-v','error','-show_entries','format=duration:stream=codec_type,codec_name','-of','json',filePath];
      const result = await new Promise<{code:number|null;stdout:string}>((resolve,reject)=>{
        const child = spawn(process.env.AUDIO_FFPROBE_PATH?.trim() || 'ffprobe',args,{stdio:['ignore','pipe','pipe']});
        const stdout: Buffer[] = [];
        const timer = setTimeout(()=>child.kill('SIGKILL'),10000);
        child.stdout.on('data',(chunk:Buffer)=>stdout.push(chunk));
        child.on('error',(error)=>{clearTimeout(timer);reject(error);});
        child.on('close',(code)=>{clearTimeout(timer);resolve({code,stdout:Buffer.concat(stdout).toString('utf8')});});
      });
      if (result.code !== 0) return null;
      let parsed: {format?:{duration?:string};streams?:{codec_type?:string;codec_name?:string}[]};
      try { parsed=JSON.parse(result.stdout) as typeof parsed; } catch { return null; }
      const streams = parsed.streams ?? [];
      const audio = streams.filter(stream=>stream.codec_type==='audio');
      if (audio.length !== 1 || streams.some(stream=>stream.codec_type!=='audio')) return null;
      const allowedCodecs: Record<AudioMime,string[]> = {
        'audio/mpeg':['mp3'],'audio/mp4':['aac','alac'],'audio/wav':['pcm_s16le','pcm_s24le','pcm_s32le','pcm_f32le','pcm_f64le'],
        'audio/webm':['opus','vorbis'],'audio/aac':['aac'],
      };
      if (!allowedCodecs[mime].includes(audio[0].codec_name ?? '')) return null;
      const duration = Number(parsed.format?.duration);
      if (!Number.isFinite(duration) || duration < 0.5 || duration > this.maxDurationSeconds) return null;
      return Math.round(duration*100)/100;
    } catch {
      throw new ServiceUnavailableException({code:'AUDIO_VALIDATOR_UNAVAILABLE',message:'The server audio validator is not installed or available.'});
    } finally {
      if (tempDirectory) await rm(tempDirectory,{recursive:true,force:true}).catch(()=>undefined);
    }
  }
  private validAudioSignature(mime: string, b: Uint8Array) {
    if (mime === 'audio/mpeg') return (b.length>=3 && b[0]===0x49 && b[1]===0x44 && b[2]===0x33) || (b.length>=2 && b[0]===0xff && (b[1]&0xe0)===0xe0);
    if (mime === 'audio/mp4') return b.length>=8 && String.fromCharCode(...b.slice(4,8))==='ftyp';
    if (mime === 'audio/wav') return b.length>=12 && String.fromCharCode(...b.slice(0,4))==='RIFF' && String.fromCharCode(...b.slice(8,12))==='WAVE';
    if (mime === 'audio/webm') return b.length>=4 && b[0]===0x1a && b[1]===0x45 && b[2]===0xdf && b[3]===0xa3;
    if (mime === 'audio/aac') return b.length>=2 && b[0]===0xff && (b[1]&0xf6)===0xf0;
    return false;
  }

  private async deleteObject(key: string) {
    const signed = this.presign('DELETE',key,60);
    const response = await fetch(signed.url,{method:'DELETE',signal:AbortSignal.timeout(8000),redirect:'error'});
    if (!response.ok && response.status !== 404) throw new ServiceUnavailableException({code:'AUDIO_STORAGE_DELETE_FAILED',message:'The audio object could not be deleted.'});
  }

  async createPlaybackUrl(subject: string, assetId: string) {
    this.configuration();
    return this.database.transaction(async tx => {
      const actorRows = await tx.query<Actor>("SELECT id::text AS id,role::text AS role,status::text AS status FROM users WHERE auth_provider='supabase' AND auth_subject=$1 AND role IN ('student','teacher') AND status='active' LIMIT 1",[subject]);
      const actor = actorRows[0];
      if (!actor) throw new ForbiddenException({code:'AUDIO_ACCOUNT_NOT_ELIGIBLE',message:'An active platform account is required.'});
      if (actor.role === 'teacher') {
        const verified = await tx.query<{ok:boolean}>("SELECT EXISTS(SELECT 1 FROM teacher_profiles WHERE user_id=$1::uuid AND verification_status='approved' AND verified_at IS NOT NULL) AS ok",[actor.id]);
        if (!verified[0]?.ok) throw new ForbiddenException({code:'VERIFIED_TEACHER_REQUIRED',message:'An active verified teacher account is required.'});
      }
      const rows = await tx.query<AudioAsset>('SELECT * FROM recitation_audio_assets WHERE id=$1::uuid AND status=\'ready\' AND retention_expires_at>now()',[assetId]);
      const asset = rows[0];
      if (!asset) throw new NotFoundException({code:'AUDIO_ASSET_NOT_FOUND',message:'The audio recording is not available.'});
      let allowed = actor.id === asset.student_id;
      if (!allowed && actor.role === 'teacher') {
        if (asset.purpose === 'memorization') {
          const relation = await tx.query<{ok:boolean}>("SELECT EXISTS(SELECT 1 FROM teacher_student_relationships WHERE teacher_id=$1::uuid AND student_id=$2::uuid AND status='active') AS ok",[actor.id,asset.student_id]);
          allowed = actor.id === asset.assigned_teacher_id && Boolean(relation[0]?.ok);
        } else if (asset.talent_review_request_id) {
          const assigned = await tx.query<{ok:boolean}>("SELECT EXISTS(SELECT 1 FROM talent_review_requests WHERE id=$1::uuid AND assigned_teacher_id=$2::uuid AND status IN ('assigned','needs_resubmission')) AS ok",[asset.talent_review_request_id,actor.id]);
          allowed = Boolean(assigned[0]?.ok);
        }
      }
      if (!allowed) throw new NotFoundException({code:'AUDIO_ASSET_NOT_FOUND',message:'The audio recording is not available.'});
      const signed = this.presign('GET',asset.object_key,this.playbackTtl);
      await this.audit(tx,asset.id,actor.id,'playback_url_issued',{expiresInSeconds:this.playbackTtl});
      return { id:asset.id,playbackUrl:signed.url,expiresInSeconds:this.playbackTtl };
    });
  }

  async deleteOwnRecording(subject: string, assetId: string) {
    const asset = await this.database.transaction(async tx => {
      const student = await this.actor(tx,subject,'student');
      const rows = await tx.query<AudioAsset>('SELECT * FROM recitation_audio_assets WHERE id=$1::uuid AND student_id=$2::uuid FOR UPDATE',[assetId,student.id]);
      const current = rows[0];
      if (!current) throw new NotFoundException({code:'AUDIO_ASSET_NOT_FOUND',message:'The audio recording was not found.'});
      if (current.status === 'deleted') return null;
      await tx.query("UPDATE recitation_audio_assets SET status='deletion_pending',updated_at=now() WHERE id=$1::uuid",[current.id]);
      await this.audit(tx,current.id,student.id,'deletion_requested');
      return current;
    });
    if (!asset) return {id:assetId,status:'deleted' as const};
    await this.deleteObject(asset.object_key);
    await this.database.transaction(async tx => {
      await tx.query("UPDATE recitation_audio_assets SET status='deleted',deleted_at=now(),updated_at=now() WHERE id=$1::uuid AND status='deletion_pending'",[asset.id]);
      await this.audit(tx,asset.id,asset.student_id,'deleted_by_owner');
    });
    return {id:asset.id,status:'deleted' as const};
  }

  async purgeExpired(limit = 100) {
    this.storageConfiguration();
    if (this.retentionDays < 1 || this.auditRetentionDays < 1) throw new ServiceUnavailableException({code:'AUDIO_RETENTION_POLICY_REQUIRED',message:'Approved audio and audit retention periods are required for cleanup.'});
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new BadRequestException('Invalid purge batch size.');
    return this.database.transaction(async tx => {
      const lock = await tx.query<{ acquired:boolean }>("SELECT pg_try_advisory_xact_lock(hashtext('hifzroom:recitation-audio-retention')) AS acquired");
      if (!lock[0]?.acquired) return { deleted:0, skipped:true as const };
      const expired = await tx.query<AudioAsset>(
        "SELECT * FROM recitation_audio_assets WHERE (status='deletion_pending' AND updated_at<=now()-interval '5 minutes') OR (status='upload_pending' AND (upload_expires_at<=now() OR retention_expires_at<=now())) OR (status IN ('ready','rejected') AND retention_expires_at<=now()) ORDER BY retention_expires_at ASC LIMIT $1 FOR UPDATE SKIP LOCKED",
        [limit],
      );
      let deleted = 0;
      for (const asset of expired) {
        await this.deleteObject(asset.object_key);
        await tx.query("UPDATE recitation_audio_assets SET status='deleted',deleted_at=COALESCE(deleted_at,now()),updated_at=now() WHERE id=$1::uuid AND status IN ('ready','rejected','upload_pending','deletion_pending')",[asset.id]);
        await this.audit(tx,asset.id,null,'retention_purge');
        deleted += 1;
      }
      await tx.query("SELECT set_config('app.audio_audit_retention_purge','true',true)");
      const expiredAudit = await tx.query<{id:string}>(
        'DELETE FROM recitation_audio_access_events WHERE created_at <= now() - make_interval(days => $1) RETURNING id::text AS id',
        [this.auditRetentionDays],
      );
      const purgedMetadata = await tx.query<{id:string}>(
        "DELETE FROM recitation_audio_assets asset WHERE asset.status='deleted' AND asset.retention_expires_at<=now() AND NOT EXISTS (SELECT 1 FROM recitation_audio_access_events event WHERE event.asset_id=asset.id) RETURNING asset.id::text AS id",
      );
      return {deleted,deletedAuditEvents:expiredAudit.length,purgedMetadata:purgedMetadata.length,skipped:false as const};
    });
  }
}
