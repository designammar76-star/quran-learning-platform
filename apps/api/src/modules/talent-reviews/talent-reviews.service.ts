import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

interface OwnerRow { id: string }
interface RequestRow {
  id: string; status: string; submitted_at: Date | null; assigned_at: Date | null;
  withdrawn_at: Date | null; version: number; created_at: Date; updated_at: Date;
  accuracy_score?: number | string | null; clarity_score?: number | string | null; performance_score?: number | string | null;
  etiquette_score?: number | string | null; makharij_gate?: string | null; tajweed_gate?: string | null;
  assessment_feedback?: string | null; assessment_decision?: string | null; assessment_created_at?: Date | null;
}
interface QueueRow {
  id: string; status: string; submitted_at: Date | null; version: number;
  age_band: string | null; created_at: Date; assigned_teacher_id?: string; audio_asset_id?: string | null; audio_asset_id?: string | null;
}
interface TeacherRow { id: string; verification_status: string; verified_at: Date | null; account_status: string }

function assessmentScore(value: number | string | null | undefined): number {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
    throw new Error('Talent review assessment contains a missing score.');
  }
  const score = Number(value);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error('Talent review assessment contains an invalid score.');
  }
  return score;
}

@Injectable()
export class TalentReviewsService {
  constructor(private readonly database: DatabaseService) {}

  async listOwnRequests(subject: string) {
    const rows = await this.database.query<RequestRow>([
      'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.assigned_at, tr.withdrawn_at, tr.version, tr.created_at, tr.updated_at,',
      'ta.accuracy_score, ta.clarity_score, ta.performance_score, ta.etiquette_score, ta.makharij_gate, ta.tajweed_gate,',
      'ta.feedback AS assessment_feedback, ta.decision AS assessment_decision, ta.created_at AS assessment_created_at',
      'FROM talent_review_requests tr JOIN users u ON u.id = tr.student_id',
      'LEFT JOIN LATERAL (SELECT accuracy_score, clarity_score, performance_score, etiquette_score, makharij_gate, tajweed_gate, feedback, decision, created_at',
      'FROM talent_review_assessments WHERE request_id = tr.id ORDER BY created_at DESC LIMIT 1) ta ON TRUE',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1",
      'ORDER BY tr.created_at DESC LIMIT 50',
    ].join(' '), [subject]);
    return { requests: rows.map(r => ({
      id: r.id, status: r.status, submittedAt: r.submitted_at, assignedAt: r.assigned_at,
      withdrawnAt: r.withdrawn_at, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
      assessment: r.assessment_decision ? {
        scores: { accuracy: assessmentScore(r.accuracy_score), clarity: assessmentScore(r.clarity_score), performance: assessmentScore(r.performance_score), etiquette: assessmentScore(r.etiquette_score) },
        gates: { makharij: r.makharij_gate, tajweed: r.tajweed_gate },
        feedback: r.assessment_feedback, decision: r.assessment_decision, createdAt: r.assessment_created_at,
      } : null,
    })) };
  }

  async resubmitRequest(subject: string, requestId: string, expectedVersion: number) {
    return this.database.transaction(async tx => {
      const student = await this.resolveStudent(tx, subject);
      const rows = await tx.query<{ id: string; status: string; version: number }>([
        'SELECT id::text AS id, status, version FROM talent_review_requests',
        'WHERE id = $1::uuid AND student_id = $2::uuid FOR UPDATE',
      ].join(' '), [requestId, student.id]);
      const request = rows[0];
      if (!request) throw new NotFoundException({ code: 'TALENT_REVIEW_NOT_FOUND', message: 'The talent review request was not found.' });
      if (request.status !== 'needs_resubmission' || request.version !== expectedVersion) {
        throw new ConflictException({ code: 'TALENT_REVIEW_NOT_RESUBMITTABLE', message: 'The request is no longer awaiting resubmission or has changed.' });
      }
      await tx.query("SELECT set_config('app.actor_id', $1, true)", [student.id]);
      const updated = await tx.query<RequestRow>([
        "UPDATE talent_review_requests SET status = 'submitted'",
        'WHERE id = $1::uuid AND student_id = $2::uuid AND status = \'needs_resubmission\' AND version = $3',
        'RETURNING id::text AS id, status, submitted_at, version, created_at, updated_at',
      ].join(' '), [requestId, student.id, expectedVersion]);
      if (!updated[0]) throw new ConflictException({ code: 'TALENT_REVIEW_RESUBMISSION_CONFLICT', message: 'The request changed while resubmitting.' });
      const row = updated[0];
      return { id: row.id, status: row.status, submittedAt: row.submitted_at, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at };
    });
  }

  async createRequest(subject: string) {
    return this.database.transaction(async tx => {
      const student = await this.resolveStudent(tx, subject);
      await tx.query("SELECT set_config('app.actor_id', $1, true)", [student.id]);
      const rows = await tx.query<RequestRow>([
        'INSERT INTO talent_review_requests (student_id, status) VALUES ($1::uuid, \'submitted\')',
        "ON CONFLICT (student_id) WHERE status IN ('draft', 'submitted', 'assigned', 'needs_resubmission', 'technically_approved', 'publication_pending') DO NOTHING",
        'RETURNING id::text AS id, status, submitted_at, version, created_at',
      ].join(' '), [student.id]);
      const created = rows[0];
      if (!created) throw new ConflictException({
        code: 'TALENT_REVIEW_ALREADY_OPEN',
        message: 'An open talent review request already exists for this student.',
      });
      return { id: created.id, status: created.status, submittedAt: created.submitted_at, version: created.version, createdAt: created.created_at };
    });
  }

  async listUnassignedRequests(adminSubject: string, limit = 50) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException({ code: 'INVALID_TALENT_REVIEW_PAGE_SIZE', message: 'Page size must be between 1 and 100.' });
    }
    return this.database.transaction(async tx => {
      await this.resolveAdmin(tx, adminSubject);
      const rows = await tx.query<QueueRow>([
        'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.version, tr.created_at, sp.age_band,',
        '(SELECT audio.id::text FROM recitation_audio_assets audio WHERE audio.talent_review_request_id=tr.id AND audio.status=\'ready\' ORDER BY audio.created_at DESC LIMIT 1) AS audio_asset_id',
        'FROM talent_review_requests tr JOIN student_profiles sp ON sp.user_id = tr.student_id',
        "WHERE tr.status = 'submitted' AND tr.assigned_teacher_id IS NULL",
        'ORDER BY tr.submitted_at ASC NULLS LAST, tr.created_at ASC LIMIT $1',
      ].join(' '), [limit]);
      return { requests: rows.map(r => ({
        id: r.id, status: r.status, submittedAt: r.submitted_at,
        version: r.version, ageBand: r.age_band, createdAt: r.created_at, audioAssetId: r.audio_asset_id ?? null, audioAssetId: r.audio_asset_id ?? null,
      })) };
    });
  }

  async listVerifiedTeachers(adminSubject: string) {
    return this.database.transaction(async tx => {
      await this.resolveAdmin(tx, adminSubject);
      const rows = await tx.query<{ id: string; display_name: string }>([
        'SELECT u.id::text AS id, u.display_name',
        'FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id',
        "WHERE u.role = 'teacher' AND u.status = 'active'",
        "AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL",
        'ORDER BY u.display_name ASC LIMIT 100',
      ].join(' '));
      return { teachers: rows.map(row => ({ id: row.id, displayName: row.display_name })) };
    });
  }

  async assignRequest(adminSubject: string, requestId: string, teacherId: string, expectedVersion: number) {
    return this.database.transaction(async tx => {
      const adminId = await this.resolveAdmin(tx, adminSubject);
      const requests = await tx.query<RequestRow>([
        'SELECT id::text AS id, status, submitted_at, assigned_at, withdrawn_at, version, created_at, updated_at',
        'FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE',
      ].join(' '), [requestId]);
      const request = requests[0];
      if (!request) throw new NotFoundException({ code: 'TALENT_REVIEW_NOT_FOUND', message: 'The talent review request was not found.' });
      if (request.status !== 'submitted' || request.version !== expectedVersion) {
        throw new ConflictException({ code: 'TALENT_REVIEW_STALE_OR_NOT_ASSIGNABLE', message: 'The request changed or is no longer available for assignment.' });
      }

      const teachers = await tx.query<TeacherRow>([
        'SELECT u.id::text AS id, u.status::text AS account_status, tp.verification_status, tp.verified_at',
        'FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id',
        "WHERE u.id = $1::uuid AND u.role = 'teacher' FOR UPDATE OF u, tp",
      ].join(' '), [teacherId]);
      const teacher = teachers[0];
      if (!teacher) throw new NotFoundException({ code: 'VERIFIED_TEACHER_NOT_FOUND', message: 'The selected teacher account was not found.' });
      if (teacher.account_status !== 'active' || teacher.verification_status !== 'approved' || !teacher.verified_at) {
        throw new ForbiddenException({ code: 'VERIFIED_TEACHER_REQUIRED', message: 'Only active, verified teachers can receive talent review requests.' });
      }

      await tx.query("SELECT set_config('app.actor_id', $1, true)", [adminId]);
      const updated = await tx.query<RequestRow>([
        "UPDATE talent_review_requests SET assigned_teacher_id = $2::uuid, status = 'assigned'",
        'WHERE id = $1::uuid AND status = \'submitted\' AND version = $3',
        'RETURNING id::text AS id, status, submitted_at, assigned_at, version, updated_at',
      ].join(' '), [requestId, teacherId, expectedVersion]);
      if (!updated[0]) throw new ConflictException({
        code: 'TALENT_REVIEW_ASSIGNMENT_CONFLICT',
        message: 'The request was changed by another operation. Refresh the queue and retry.',
      });
      const row = updated[0];
      return { id: row.id, status: row.status, assignedAt: row.assigned_at, version: row.version, updatedAt: row.updated_at };
    });
  }

  async listAdminAssignedRequests(adminSubject: string) {
    return this.database.transaction(async tx => {
      await this.resolveAdmin(tx, adminSubject);
      const rows = await tx.query<QueueRow & { teacher_name: string }>([
        'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.version, tr.created_at, sp.age_band, tr.assigned_teacher_id::text AS assigned_teacher_id, u.display_name AS teacher_name',
        'FROM talent_review_requests tr JOIN student_profiles sp ON sp.user_id = tr.student_id',
        'JOIN users u ON u.id = tr.assigned_teacher_id',
        "WHERE tr.status = 'assigned' AND tr.assigned_teacher_id IS NOT NULL",
        'ORDER BY tr.assigned_at ASC NULLS LAST, tr.created_at ASC LIMIT 100',
      ].join(' '));
      return { requests: rows.map(r => ({ id: r.id, status: r.status, submittedAt: r.submitted_at, version: r.version, ageBand: r.age_band, createdAt: r.created_at, assignedTeacherName: r.teacher_name, assignedTeacherId: r.assigned_teacher_id })) };
    });
  }

  async listRequestEvents(adminSubject: string, requestId: string) {
    return this.database.transaction(async tx => {
      await this.resolveAdmin(tx, adminSubject);
      const exists = await tx.query<{ id: string }>('SELECT id::text AS id FROM talent_review_requests WHERE id = $1::uuid', [requestId]);
      if (!exists[0]) throw new NotFoundException({ code: 'TALENT_REVIEW_NOT_FOUND', message: 'The talent review request was not found.' });
      const rows = await tx.query<{ id: string; event_type: string; from_status: string | null; to_status: string; actor_name: string | null; from_teacher_name: string | null; to_teacher_name: string | null; metadata: { version?: number } | null; created_at: Date }>([
        'SELECT e.id::text AS id, e.event_type, e.from_status, e.to_status, actor.display_name AS actor_name,',
        'previous_teacher.display_name AS from_teacher_name, next_teacher.display_name AS to_teacher_name, e.metadata, e.created_at',
        'FROM (',
        'SELECT id, event_type, from_status, to_status, actor_id, from_teacher_id, to_teacher_id, metadata, created_at',
        'FROM talent_review_events WHERE request_id = $1::uuid',
        'ORDER BY created_at DESC, id DESC LIMIT 100',
        ') e LEFT JOIN users actor ON actor.id = e.actor_id',
        'LEFT JOIN users previous_teacher ON previous_teacher.id = e.from_teacher_id',
        'LEFT JOIN users next_teacher ON next_teacher.id = e.to_teacher_id',
        'ORDER BY e.created_at ASC, e.id ASC',
      ].join(' '), [requestId]);
      return { events: rows.map(e => ({ id: e.id, type: e.event_type, fromStatus: e.from_status, toStatus: e.to_status, actorName: e.actor_name, fromTeacherName: e.from_teacher_name, toTeacherName: e.to_teacher_name, version: typeof e.metadata?.version === 'number' ? e.metadata.version : null, createdAt: e.created_at })) };
    });
  }

  async reassignRequest(adminSubject: string, requestId: string, teacherId: string, expectedVersion: number) {
    return this.database.transaction(async tx => {
      const adminId = await this.resolveAdmin(tx, adminSubject);
      const requests = await tx.query<RequestRow>(['SELECT id::text AS id, status, submitted_at, assigned_at, withdrawn_at, version, created_at, updated_at', 'FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE'].join(' '), [requestId]);
      const request = requests[0];
      if (!request) throw new NotFoundException({ code: 'TALENT_REVIEW_NOT_FOUND', message: 'The talent review request was not found.' });
      if (request.status !== 'assigned' || request.version !== expectedVersion) throw new ConflictException({ code: 'TALENT_REVIEW_STALE_OR_NOT_REASSIGNABLE', message: 'The request changed or is no longer awaiting assessment.' });
      const current = await tx.query<{ id: string }>('SELECT assigned_teacher_id::text AS id FROM talent_review_requests WHERE id = $1::uuid', [requestId]);
      if (current[0]?.id === teacherId) throw new BadRequestException({ code: 'TALENT_REVIEW_SAME_TEACHER', message: 'Choose a different verified teacher.' });
      const teachers = await tx.query<TeacherRow>(['SELECT u.id::text AS id, u.status::text AS account_status, tp.verification_status, tp.verified_at', 'FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id', "WHERE u.id = $1::uuid AND u.role = 'teacher' FOR UPDATE OF u, tp"].join(' '), [teacherId]);
      const teacher = teachers[0];
      if (!teacher) throw new NotFoundException({ code: 'VERIFIED_TEACHER_NOT_FOUND', message: 'The selected teacher account was not found.' });
      if (teacher.account_status !== 'active' || teacher.verification_status !== 'approved' || !teacher.verified_at) throw new ForbiddenException({ code: 'VERIFIED_TEACHER_REQUIRED', message: 'Only active, verified teachers can receive talent review requests.' });
      await tx.query("SELECT set_config('app.actor_id', $1, true)", [adminId]);
      const updated = await tx.query<RequestRow>(['UPDATE talent_review_requests SET assigned_teacher_id = $2::uuid', "WHERE id = $1::uuid AND status = 'assigned' AND version = $3", 'RETURNING id::text AS id, status, assigned_at, version, updated_at'].join(' '), [requestId, teacherId, expectedVersion]);
      if (!updated[0]) throw new ConflictException({ code: 'TALENT_REVIEW_REASSIGNMENT_CONFLICT', message: 'The request changed during reassignment. Refresh and retry.' });
      const row = updated[0];
      return { id: row.id, status: row.status, assignedAt: row.assigned_at, version: row.version, updatedAt: row.updated_at };
    });
  }

  async listAssignedToTeacher(subject: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.resolveVerifiedTeacher(tx, subject);
      const rows = await tx.query<QueueRow>([
        'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.version, tr.created_at, sp.age_band,',
        '(SELECT audio.id::text FROM recitation_audio_assets audio WHERE audio.talent_review_request_id=tr.id AND audio.status=\\'ready\\' ORDER BY audio.created_at DESC LIMIT 1) AS audio_asset_id',
        'FROM talent_review_requests tr JOIN student_profiles sp ON sp.user_id = tr.student_id',
        'WHERE tr.assigned_teacher_id = $1::uuid AND tr.status = \'assigned\'',
        'ORDER BY tr.assigned_at ASC NULLS LAST, tr.created_at ASC LIMIT 100',
      ].join(' '), [teacher.id]);
      return { requests: rows.map(r => ({
        id: r.id, status: r.status, submittedAt: r.submitted_at,
        version: r.version, ageBand: r.age_band, createdAt: r.created_at,
      })) };
    });
  }

  async submitTeacherAssessment(
    subject: string,
    requestId: string,
    expectedVersion: number,
    assessment: {
      scores: { accuracy: number; clarity: number; performance: number; etiquette: number };
      gates: { makharij: 'pass' | 'fail'; tajweed: 'pass' | 'fail' };
      feedback: string;
      decision: 'technically_approved' | 'needs_resubmission' | 'technically_rejected';
    },
  ) {
    if (assessment.decision === 'technically_approved' &&
        (assessment.gates.makharij !== 'pass' || assessment.gates.tajweed !== 'pass')) {
      throw new BadRequestException({
        code: 'TALENT_REVIEW_GATES_NOT_PASSED',
        message: 'Technical approval requires both makharij and tajweed gates to pass.',
      });
    }
    const feedback = assessment.feedback.trim();
    if (!feedback || feedback.length > 2000) {
      throw new BadRequestException({
        code: 'INVALID_TALENT_REVIEW_FEEDBACK',
        message: 'Feedback must contain between 1 and 2000 characters.',
      });
    }

    return this.database.transaction(async tx => {
      const requests = await tx.query<{
        id: string; status: string; assigned_teacher_id: string | null; version: number;
      }>([
        'SELECT id::text AS id, status, assigned_teacher_id::text AS assigned_teacher_id, version',
        'FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE',
      ].join(' '), [requestId]);
      const request = requests[0];
      if (!request) {
        throw new NotFoundException({
          code: 'TALENT_REVIEW_NOT_FOUND',
          message: 'The talent review request was not found.',
        });
      }
      // Keep lock order consistent with admin assignment: request first, then teacher profile.
      const teacher = await this.resolveVerifiedTeacher(tx, subject);
      if (request.assigned_teacher_id !== teacher.id) {
        throw new ForbiddenException({
          code: 'TALENT_REVIEW_NOT_ASSIGNED_TO_TEACHER',
          message: 'A teacher can assess only a request currently assigned to them.',
        });
      }
      if (request.status !== 'assigned' || request.version !== expectedVersion) {
        throw new ConflictException({
          code: 'TALENT_REVIEW_STALE_OR_NOT_ASSESSABLE',
          message: 'The request changed or is no longer awaiting this assessment.',
        });
      }

      await tx.query("SELECT set_config('app.actor_id', $1, true)", [teacher.id]);
      const inserted = await tx.query<{
        id: string; request_version: number; decision: string; created_at: Date;
      }>([
        'INSERT INTO talent_review_assessments (',
        'request_id, teacher_id, request_version, accuracy_score, clarity_score,',
        'performance_score, etiquette_score, makharij_gate, tajweed_gate, feedback, decision',
        ') VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
        'RETURNING id::text AS id, request_version, decision, created_at',
      ].join(' '), [
        requestId, teacher.id, expectedVersion,
        assessment.scores.accuracy, assessment.scores.clarity,
        assessment.scores.performance, assessment.scores.etiquette,
        assessment.gates.makharij, assessment.gates.tajweed,
        feedback, assessment.decision,
      ]);
      const updated = await tx.query<{ id: string; status: string; version: number; updated_at: Date }>([
        'UPDATE talent_review_requests SET status = $2',
        'WHERE id = $1::uuid AND assigned_teacher_id = $3::uuid AND status = \'assigned\' AND version = $4',
        'RETURNING id::text AS id, status, version, updated_at',
      ].join(' '), [requestId, assessment.decision, teacher.id, expectedVersion]);
      if (!updated[0]) {
        throw new ConflictException({
          code: 'TALENT_REVIEW_ASSESSMENT_CONFLICT',
          message: 'The request changed while the assessment was being recorded.',
        });
      }
      return {
        id: inserted[0].id,
        requestId,
        requestVersion: inserted[0].request_version,
        decision: inserted[0].decision,
        status: updated[0].status,
        version: updated[0].version,
        createdAt: inserted[0].created_at,
        updatedAt: updated[0].updated_at,
      };
    });
  }

  private async resolveStudent(tx: DatabaseTransaction, subject: string): Promise<OwnerRow> {
    const rows = await tx.query<OwnerRow>([
      'SELECT u.id::text AS id FROM users u JOIN student_profiles sp ON sp.user_id = u.id',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1 AND u.role = 'student' AND u.status IN ('pending', 'active')",
      'FOR UPDATE OF u',
    ].join(' '), [subject]);
    if (!rows[0]) throw new NotFoundException({ code: 'STUDENT_ACCOUNT_NOT_FOUND', message: 'A complete, eligible student account is required.' });
    return rows[0];
  }

  private async resolveAdmin(tx: DatabaseTransaction, subject: string): Promise<string> {
    const rows = await tx.query<OwnerRow>([
      "SELECT id::text AS id FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 AND role = 'admin' AND status = 'active'",
      'FOR UPDATE',
    ].join(' '), [subject]);
    if (!rows[0]) throw new ForbiddenException({ code: 'ACTIVE_ADMIN_REQUIRED', message: 'An active platform administrator is required.' });
    return rows[0].id;
  }

  private async resolveVerifiedTeacher(tx: DatabaseTransaction, subject: string): Promise<OwnerRow> {
    const rows = await tx.query<OwnerRow>([
      'SELECT u.id::text AS id FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1 AND u.role = 'teacher' AND u.status = 'active'",
      "AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL",
      'FOR UPDATE OF u, tp',
    ].join(' '), [subject]);
    if (!rows[0]) throw new ForbiddenException({ code: 'VERIFIED_TEACHER_REQUIRED', message: 'An active, verified teacher account is required.' });
    return rows[0];
  }
}
