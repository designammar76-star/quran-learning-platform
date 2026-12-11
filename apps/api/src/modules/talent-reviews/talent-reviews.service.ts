import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

interface OwnerRow { id: string }
interface RequestRow {
  id: string; status: string; submitted_at: Date | null; assigned_at: Date | null;
  withdrawn_at: Date | null; version: number; created_at: Date; updated_at: Date;
}
interface QueueRow {
  id: string; status: string; submitted_at: Date | null; version: number;
  age_band: string | null; created_at: Date;
}
interface TeacherRow { id: string; verification_status: string; verified_at: Date | null; account_status: string }

@Injectable()
export class TalentReviewsService {
  constructor(private readonly database: DatabaseService) {}

  async listOwnRequests(subject: string) {
    const rows = await this.database.query<RequestRow>([
      'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.assigned_at, tr.withdrawn_at, tr.version, tr.created_at, tr.updated_at',
      'FROM talent_review_requests tr JOIN users u ON u.id = tr.student_id',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1",
      'ORDER BY tr.created_at DESC LIMIT 50',
    ].join(' '), [subject]);
    return { requests: rows.map(r => ({
      id: r.id, status: r.status, submittedAt: r.submitted_at, assignedAt: r.assigned_at,
      withdrawnAt: r.withdrawn_at, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
    })) };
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
      throw new ConflictException({ code: 'INVALID_TALENT_REVIEW_PAGE_SIZE', message: 'Page size must be between 1 and 100.' });
    }
    return this.database.transaction(async tx => {
      await this.resolveAdmin(tx, adminSubject);
      const rows = await tx.query<QueueRow>([
        'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.version, tr.created_at, sp.age_band',
        'FROM talent_review_requests tr JOIN student_profiles sp ON sp.user_id = tr.student_id',
        "WHERE tr.status = 'submitted' AND tr.assigned_teacher_id IS NULL",
        'ORDER BY tr.submitted_at ASC NULLS LAST, tr.created_at ASC LIMIT $1',
      ].join(' '), [limit]);
      return { requests: rows.map(r => ({
        id: r.id, status: r.status, submittedAt: r.submitted_at,
        version: r.version, ageBand: r.age_band, createdAt: r.created_at,
      })) };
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
        "WHERE u.id = $1::uuid AND u.role = 'teacher' FOR UPDATE OF u",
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

  async listAssignedToTeacher(subject: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.resolveVerifiedTeacher(tx, subject);
      const rows = await tx.query<QueueRow>([
        'SELECT tr.id::text AS id, tr.status, tr.submitted_at, tr.version, tr.created_at, sp.age_band',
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
      'FOR UPDATE OF u',
    ].join(' '), [subject]);
    if (!rows[0]) throw new ForbiddenException({ code: 'VERIFIED_TEACHER_REQUIRED', message: 'An active, verified teacher account is required.' });
    return rows[0];
  }
}
