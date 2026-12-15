import { PlatformApiError } from './platform-account';
import { MOBILE_RUNTIME_CONFIG } from '../config/runtime-config';

export type TalentReviewStatus = 'draft' | 'submitted' | 'assigned' | 'needs_resubmission' | 'technically_approved' | 'technically_rejected' | 'publication_pending' | 'published' | 'withdrawn';
export type TalentReviewRequest = { id: string; status: TalentReviewStatus; submittedAt: string | null; assignedAt?: string | null; version: number; ageBand?: string | null; createdAt: string; updatedAt?: string; assignedTeacherName?: string | null; assignedTeacherId?: string | null; audioAssetId?: string | null; assessment?: { scores: { accuracy: number; clarity: number; performance: number; etiquette: number }; gates: { makharij: 'pass' | 'fail'; tajweed: 'pass' | 'fail' }; feedback: string; decision: 'technically_approved' | 'needs_resubmission' | 'technically_rejected'; createdAt: string } | null };
export type TalentReviewAssessmentInput = {
  scores: { accuracy: number; clarity: number; performance: number; etiquette: number };
  gates: { makharij: 'pass' | 'fail'; tajweed: 'pass' | 'fail' };
  feedback: string;
  decision: 'technically_approved' | 'needs_resubmission' | 'technically_rejected';
  expectedVersion: number;
};

function endpoint(path: string): string {
  const raw = MOBILE_RUNTIME_CONFIG.apiUrl.trim();
  if (!raw) throw new PlatformApiError('PLATFORM_API_NOT_CONFIGURED', 0);
  let base: URL;
  try { base = new URL(raw); } catch { throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (base.username || base.password || base.search || base.hash || (base.protocol !== 'https:' && !(base.protocol === 'http:' && local))) throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0);
  return new URL('/api/v1' + path, base.origin).toString();
}
async function request<T>(path: string, token: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  // Resolve configuration before entering the network error boundary so configuration
  // errors are not incorrectly reported as connectivity failures.
  const url = endpoint(path);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response: Response;
  let payload: Record<string, unknown> | null = null;
  try {
    response = await fetch(url, { method, headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>;
    } catch {
      if (controller.signal.aborted) throw new PlatformApiError('PLATFORM_API_TIMEOUT', 0);
      payload = null;
    }
  } catch (error) {
    if (error instanceof PlatformApiError) throw error;
    throw new PlatformApiError(controller.signal.aborted ? 'PLATFORM_API_TIMEOUT' : 'PLATFORM_API_UNAVAILABLE', 0);
  } finally {
    // Keep the timeout active until the response body has been consumed.
    clearTimeout(timeout);
  }
  if (!response.ok || !payload) throw new PlatformApiError(typeof payload?.message === 'string' ? payload.message : 'PLATFORM_API_REQUEST_FAILED', response.status, typeof payload?.code === 'string' ? payload.code : undefined);
  return payload as T;
}
function parseRequest(value: unknown): TalentReviewRequest {
  if (!value || typeof value !== 'object') throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  const item = value as Record<string, unknown>;
  const states: TalentReviewStatus[] = ['draft','submitted','assigned','needs_resubmission','technically_approved','technically_rejected','publication_pending','published','withdrawn'];
  if (typeof item.id !== 'string' || typeof item.status !== 'string' || !states.includes(item.status as TalentReviewStatus) || typeof item.version !== 'number' || typeof item.createdAt !== 'string') throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  let assessment: TalentReviewRequest['assessment'];
  if (item.assessment && typeof item.assessment === 'object') {
    const value = item.assessment as Record<string, unknown>;
    const scores = value.scores as Record<string, unknown> | undefined;
    const gates = value.gates as Record<string, unknown> | undefined;
    if (!scores || !gates || typeof value.feedback !== 'string' ||
        !['technically_approved', 'needs_resubmission', 'technically_rejected'].includes(String(value.decision)) ||
        !['pass', 'fail'].includes(String(gates.makharij)) || !['pass', 'fail'].includes(String(gates.tajweed)) ||
        typeof value.createdAt !== 'string' || !value.createdAt ||
        ['accuracy', 'clarity', 'performance', 'etiquette'].some(key => {
          const score = scores[key];
          return typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100;
        })) {
      throw new PlatformApiError('TALENT_REVIEW_ASSESSMENT_INVALID', 502);
    }
    assessment = {
      scores: { accuracy: scores.accuracy as number, clarity: scores.clarity as number, performance: scores.performance as number, etiquette: scores.etiquette as number },
      gates: { makharij: gates.makharij as 'pass' | 'fail', tajweed: gates.tajweed as 'pass' | 'fail' },
      feedback: value.feedback,
      decision: value.decision as 'technically_approved' | 'needs_resubmission' | 'technically_rejected',
      createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
    };
  } else assessment = null;
  return { id: item.id, status: item.status as TalentReviewStatus, submittedAt: typeof item.submittedAt === 'string' ? item.submittedAt : null, assignedAt: typeof item.assignedAt === 'string' ? item.assignedAt : null, version: item.version, ageBand: typeof item.ageBand === 'string' ? item.ageBand : null, createdAt: item.createdAt, updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined, assignedTeacherName: typeof item.assignedTeacherName === 'string' ? item.assignedTeacherName : null, assignedTeacherId: typeof item.assignedTeacherId === 'string' ? item.assignedTeacherId : null, audioAssetId: typeof item.audioAssetId === 'string' ? item.audioAssetId : null, assessment };
}
export async function fetchMyTalentReviews(token: string): Promise<TalentReviewRequest[]> {
  const data = await request<{ requests: unknown[] }>('/talent-reviews/me', token);
  if (!Array.isArray(data.requests)) throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  return data.requests.map(parseRequest);
}
export async function createTalentReviewRequest(token: string): Promise<TalentReviewRequest> {
  const data = await request<Record<string, unknown>>('/talent-reviews', token, 'POST');
  return parseRequest({ ...data, createdAt: data.createdAt ?? new Date().toISOString() });
}
export async function fetchAssignedTalentReviews(token: string): Promise<TalentReviewRequest[]> {
  const data = await request<{ requests: unknown[] }>('/teacher/talent-reviews/assigned', token);
  if (!Array.isArray(data.requests)) throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  return data.requests.map(parseRequest);
}
export async function submitTalentReviewAssessment(token: string, requestId: string, input: TalentReviewAssessmentInput): Promise<{ id: string; requestId: string; status: TalentReviewStatus; version: number }> {
  return request<{ id: string; requestId: string; status: TalentReviewStatus; version: number }>('/teacher/talent-reviews/' + encodeURIComponent(requestId) + '/assessment', token, 'POST', { scores: input.scores, gates: input.gates, feedback: input.feedback, decision: input.decision, expectedVersion: input.expectedVersion });
}

export async function resubmitTalentReviewRequest(token: string, requestId: string, expectedVersion: number): Promise<TalentReviewRequest> {
  const data = await request<Record<string, unknown>>('/talent-reviews/' + encodeURIComponent(requestId) + '/resubmit', token, 'POST', { expectedVersion });
  return parseRequest({ ...data, createdAt: data.createdAt ?? new Date().toISOString() });
}


export type AdminTalentReviewTeacher = { id: string; displayName: string };

export async function fetchAdminTalentReviewQueue(token: string): Promise<TalentReviewRequest[]> {
  const data = await request<{ requests: unknown[] }>('/admin/talent-reviews/queue?limit=100', token);
  if (!Array.isArray(data.requests)) throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  return data.requests.map(parseRequest);
}

export async function fetchVerifiedTalentReviewTeachers(token: string): Promise<AdminTalentReviewTeacher[]> {
  const data = await request<{ teachers: unknown[] }>('/admin/talent-reviews/teachers', token);
  if (!Array.isArray(data.teachers)) throw new PlatformApiError('TALENT_REVIEW_TEACHERS_RESPONSE_INVALID', 502);
  return data.teachers.map(value => {
    if (!value || typeof value !== 'object') throw new PlatformApiError('TALENT_REVIEW_TEACHER_INVALID', 502);
    const teacher = value as Record<string, unknown>;
    if (typeof teacher.id !== 'string' || typeof teacher.displayName !== 'string' || !teacher.displayName.trim()) {
      throw new PlatformApiError('TALENT_REVIEW_TEACHER_INVALID', 502);
    }
    return { id: teacher.id, displayName: teacher.displayName };
  });
}

export async function assignAdminTalentReview(
  token: string,
  requestId: string,
  teacherId: string,
  expectedVersion: number,
): Promise<{ id: string; status: TalentReviewStatus; version: number }> {
  return request<{ id: string; status: TalentReviewStatus; version: number }>(
    '/admin/talent-reviews/' + encodeURIComponent(requestId) + '/assign',
    token,
    'POST',
    { teacherId, expectedVersion },
  );
}

export type TalentReviewEvent = { id: string; type: string; fromStatus: string | null; toStatus: string; actorName: string | null; fromTeacherName: string | null; toTeacherName: string | null; version: number | null; createdAt: string };

export async function fetchAdminAssignedTalentReviews(token: string): Promise<TalentReviewRequest[]> {
  const data = await request<{ requests: unknown[] }>('/admin/talent-reviews/assigned', token);
  if (!Array.isArray(data.requests)) throw new PlatformApiError('TALENT_REVIEW_RESPONSE_INVALID', 502);
  return data.requests.map(parseRequest);
}

export async function fetchAdminTalentReviewEvents(token: string, requestId: string): Promise<TalentReviewEvent[]> {
  const data = await request<{ events: unknown[] }>('/admin/talent-reviews/' + encodeURIComponent(requestId) + '/events', token);
  if (!Array.isArray(data.events)) throw new PlatformApiError('TALENT_REVIEW_EVENTS_RESPONSE_INVALID', 502);
  return data.events.map(value => {
    if (!value || typeof value !== 'object') throw new PlatformApiError('TALENT_REVIEW_EVENT_INVALID', 502);
    const e = value as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.type !== 'string' || typeof e.toStatus !== 'string' || typeof e.createdAt !== 'string') throw new PlatformApiError('TALENT_REVIEW_EVENT_INVALID', 502);
    return { id: e.id, type: e.type, fromStatus: typeof e.fromStatus === 'string' ? e.fromStatus : null, toStatus: e.toStatus, actorName: typeof e.actorName === 'string' ? e.actorName : null, fromTeacherName: typeof e.fromTeacherName === 'string' ? e.fromTeacherName : null, toTeacherName: typeof e.toTeacherName === 'string' ? e.toTeacherName : null, version: typeof e.version === 'number' ? e.version : null, createdAt: e.createdAt };
  });
}

export async function reassignAdminTalentReview(token: string, requestId: string, teacherId: string, expectedVersion: number): Promise<{ id: string; status: TalentReviewStatus; version: number }> {
  return request('/admin/talent-reviews/' + encodeURIComponent(requestId) + '/reassign', token, 'POST', { teacherId, expectedVersion });
}
export type AdminTeacherReviewCandidate = { id: string; displayName: string; accountStatus: 'pending' | 'active' | 'suspended'; verificationStatus: string; createdAt: string };
export async function fetchAdminTeacherReviewCandidates(token: string): Promise<AdminTeacherReviewCandidate[]> {
 const data = await request<{ teachers: unknown[] }>('/admin/account-reviews?limit=100', token);
 if (!Array.isArray(data.teachers)) throw new PlatformApiError('ADMIN_TEACHER_REVIEW_RESPONSE_INVALID', 502);
 return data.teachers.map(value => {
  if (!value || typeof value !== 'object') throw new PlatformApiError('ADMIN_TEACHER_REVIEW_CANDIDATE_INVALID', 502);
  const item = value as Record<string, unknown>;
  if (typeof item.id !== 'string' || typeof item.displayName !== 'string' || !['pending','active','suspended'].includes(String(item.accountStatus)) || typeof item.verificationStatus !== 'string' || typeof item.createdAt !== 'string') throw new PlatformApiError('ADMIN_TEACHER_REVIEW_CANDIDATE_INVALID', 502);
  return { id:item.id, displayName:item.displayName, accountStatus:item.accountStatus as AdminTeacherReviewCandidate['accountStatus'], verificationStatus:item.verificationStatus, createdAt:item.createdAt };
 });
}
export async function reviewAdminTeacherAccount(token: string, teacherId: string, input: {decision:'approved'|'rejected'; evidenceReference?:string; privateNotes?:string}): Promise<{teacherId:string;accountStatus:'active'|'suspended';verificationStatus:'approved'|'rejected'}> {
 return request('/admin/teachers/' + encodeURIComponent(teacherId) + '/review', token, 'POST', input);
}
