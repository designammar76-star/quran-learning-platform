import { MOBILE_RUNTIME_CONFIG } from '../config/runtime-config';
import { PlatformApiError } from './platform-account';
export type QuranSurah = { number: number; arabicName: string; verseCount: number; sourceVersion: string };
export type JourneyStage = {
  stageNumber: number; surahNumber: number; surahName: string; verseCount: number;
  status: 'locked' | 'available' | 'in_progress' | 'submitted' | 'needs_revision' | 'passed_pending_approval' | 'completed';
  updatedAt: string | null;
  latestAttempt?: { status: 'submitted' | 'passed' | 'needs_revision' | 'rejected'; submittedAt: string; feedback: string | null } | null;
};
export type StudentJourney = { stages: JourneyStage[]; completedCount: number; activeStageNumber: number | null };
function apiUrl(path: string): string {
  const raw = MOBILE_RUNTIME_CONFIG.apiUrl.trim();
  if (!raw) throw new PlatformApiError('PLATFORM_API_NOT_CONFIGURED', 0);
  let base: URL;
  try { base = new URL(raw); } catch { throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (base.username || base.password || base.search || base.hash || (base.protocol !== 'https:' && !(base.protocol === 'http:' && local))) throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0);
  return new URL('/api/v1' + path, base.origin).toString();
}
async function request<T>(path: string, token: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(apiUrl(path), { method, headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
      const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
      throw new PlatformApiError(typeof data.message === 'string' ? data.message : 'PLATFORM_API_REQUEST_FAILED', response.status, typeof data.code === 'string' ? data.code : undefined);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof PlatformApiError) throw error;
    throw new PlatformApiError(controller.signal.aborted ? 'PLATFORM_API_TIMEOUT' : 'PLATFORM_API_UNAVAILABLE', 0);
  } finally { clearTimeout(timeout); }
}
export async function fetchQuranSurahs(token: string): Promise<QuranSurah[]> {
  return (await request<{ surahs: QuranSurah[] }>('/quran/surahs', token)).surahs;
}
export async function fetchStudentJourney(token: string): Promise<StudentJourney> {
  return request<StudentJourney>('/journey/me', token);
}
export async function startJourneyStage(token: string, stageNumber: number): Promise<JourneyStage> {
  return request<JourneyStage>('/journey/stages/' + stageNumber + '/start', token, 'POST');
}

function createIdempotencyKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
export async function submitMemorizationAttempt(token: string, stageNumber: number, idempotencyKey?: string) {
  const key = idempotencyKey ?? createIdempotencyKey();
  return request<{ id: string; status: 'submitted'; version: number; submittedAt: string; reviewMode: 'live' }>(
    '/journey/stages/' + stageNumber + '/attempts', token, 'POST', { idempotencyKey: key },
  );
}

export type TeacherMemorizationAttempt = { id: string; stageNumber: number; surahName: string; studentName: string; ageBand: string | null; status: 'submitted'; version: number; submittedAt: string; reviewMode: 'live'; audioAssetId: string | null };
export async function fetchTeacherMemorizationAttempts(token: string): Promise<TeacherMemorizationAttempt[]> {
  return (await request<{ attempts: TeacherMemorizationAttempt[] }>('/teacher/memorization-attempts', token)).attempts;
}
export async function reviewTeacherMemorizationAttempt(token: string, attemptId: string, expectedVersion: number, decision: 'passed' | 'needs_revision' | 'rejected', feedback: string) {
  return request<{ id: string; status: string; version: number; stageCompleted: boolean }>(
    '/teacher/memorization-attempts/' + encodeURIComponent(attemptId) + '/review', token, 'POST',
    { expectedVersion, decision, feedback },
  );
}

export async function createRecitationPlaybackUrl(token: string, assetId: string): Promise<{playbackUrl:string;expiresInSeconds:number}> {
  return request<{playbackUrl:string;expiresInSeconds:number}>('/recitations/audio/' + encodeURIComponent(assetId) + '/playback',token);
}

export type RecitationAudioPurpose = 'memorization' | 'talent_review';
export type RecitationAudioMime = 'audio/mpeg' | 'audio/mp4' | 'audio/wav' | 'audio/webm' | 'audio/aac';
export type RecitationAudioUploadIntent = {
  id:string; uploadUrl:string; method:'PUT'; requiredHeaders:Record<string,string>; expiresAt:string; sizeBytes:number; maxBytes:number;
};
export async function createRecitationAudioUploadIntent(token:string,input:{
  purpose:RecitationAudioPurpose; mimeType:RecitationAudioMime; sizeBytes:number; stageNumber?:number; talentReviewRequestId?:string;
}):Promise<RecitationAudioUploadIntent> {
  return request<RecitationAudioUploadIntent>('/recitations/audio/upload-intents',token,'POST',input);
}
export async function uploadRecitationAudioBlob(intent:RecitationAudioUploadIntent,file:Blob):Promise<void> {
  if (file.size !== intent.sizeBytes || file.size < 1024 || file.size > intent.maxBytes) throw new PlatformApiError('INVALID_AUDIO_FILE_SIZE',0);
  let url:URL;
  try { url=new URL(intent.uploadUrl); } catch { throw new PlatformApiError('AUDIO_UPLOAD_URL_INVALID',0); }
  if (url.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(url.hostname)) throw new PlatformApiError('AUDIO_UPLOAD_URL_INVALID',0);
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),60000);
  try {
    const response=await fetch(url.toString(),{method:'PUT',headers:intent.requiredHeaders,body:file,signal:controller.signal});
    if(!response.ok) throw new PlatformApiError('AUDIO_UPLOAD_FAILED',response.status);
  } catch(error) {
    if(error instanceof PlatformApiError) throw error;
    throw new PlatformApiError(controller.signal.aborted?'AUDIO_UPLOAD_TIMEOUT':'AUDIO_UPLOAD_FAILED',0);
  } finally { clearTimeout(timeout); }
}
export async function completeRecitationAudioUpload(token:string,assetId:string):Promise<{id:string;status:'ready';verifiedAt:string}> {
  return request<{id:string;status:'ready';verifiedAt:string}>('/recitations/audio/'+encodeURIComponent(assetId)+'/complete',token,'POST');
}
export async function deleteOwnRecitationAudio(token:string,assetId:string):Promise<{id:string;status:'deleted'}> {
  return request<{id:string;status:'deleted'}>('/recitations/audio/'+encodeURIComponent(assetId),token,'DELETE');
}
