import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';
interface StudentOwnerRow { id: string }
interface RequestRow { id: string; status: string; submitted_at: Date | null; assigned_at: Date | null; withdrawn_at: Date | null; version: number; created_at: Date; updated_at: Date }
function uniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === '23505');
}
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
    return { requests: rows.map(r => ({ id: r.id, status: r.status, submittedAt: r.submitted_at, assignedAt: r.assigned_at, withdrawnAt: r.withdrawn_at, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at })) };
  }
  async createRequest(subject: string) {
    return this.database.transaction(async (tx) => {
      const student = await this.resolveStudent(tx, subject);
      await tx.query("SELECT set_config('app.actor_id', $1, true)", [student.id]);
      let rows: RequestRow[];
      try {
        rows = await tx.query<RequestRow>([
          'INSERT INTO talent_review_requests (student_id, status) VALUES ($1::uuid, \'submitted\')',
          'RETURNING id::text AS id, status, submitted_at, assigned_at, withdrawn_at, version, created_at, updated_at',
        ].join(' '), [student.id]);
      } catch (error) {
        if (uniqueViolation(error)) throw new ConflictException({ code: 'TALENT_REVIEW_ALREADY_OPEN', message: 'An open talent review request already exists for this student.' });
        throw error;
      }
      const created = rows[0];
      if (!created) throw new ConflictException({ code: 'TALENT_REVIEW_CREATE_RETRY_REQUIRED', message: 'The review request could not be created. Please retry.' });
      return { id: created.id, status: created.status, submittedAt: created.submitted_at, version: created.version, createdAt: created.created_at };
    });
  }
  private async resolveStudent(tx: DatabaseTransaction, subject: string): Promise<StudentOwnerRow> {
    const rows = await tx.query<StudentOwnerRow>([
      'SELECT u.id::text AS id FROM users u JOIN student_profiles sp ON sp.user_id = u.id',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1 AND u.role = 'student' AND u.status IN ('pending', 'active')",
      'FOR UPDATE OF u',
    ].join(' '), [subject]);
    if (!rows[0]) throw new NotFoundException({ code: 'STUDENT_ACCOUNT_NOT_FOUND', message: 'A complete, eligible student account is required.' });
    return rows[0];
  }
}
