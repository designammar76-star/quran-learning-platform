import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';
interface StudentAccount { id: string; role: string; status: string }
interface JourneyRow {
  stage_number: number; surah_number: number; arabic_name: string; verse_count: number;
  status: 'locked' | 'available' | 'in_progress' | 'submitted' | 'needs_revision' | 'passed_pending_approval' | 'completed';
  updated_at: Date | null; latest_attempt_status?: string | null; latest_attempt_submitted_at?: Date | null; latest_attempt_feedback?: string | null;
}
@Injectable()
export class JourneyService {
  constructor(private readonly database: DatabaseService) {}
  private async student(tx: DatabaseTransaction, subject: string): Promise<StudentAccount> {
    const rows = await tx.query<StudentAccount>("SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 LIMIT 1", [subject]);
    const account = rows[0];
    if (!account || account.role !== 'student' || account.status !== 'active') throw new ForbiddenException({ code: 'STUDENT_ACCOUNT_REQUIRED', message: 'An active student account is required.' });
    return account;
  }
  private async ensureProgress(tx: DatabaseTransaction, studentId: string) {
    await tx.query([
      'INSERT INTO student_journey_progress (student_id, stage_id, status)',
      "SELECT $1::uuid, stage.id, CASE WHEN stage.stage_number = 1 THEN 'available'::journey_status ELSE 'locked'::journey_status END",
      'FROM journey_stages stage WHERE stage.is_active = true',
      'ON CONFLICT (student_id, stage_id) DO NOTHING',
    ].join(' '), [studentId]);
  }
  async listMine(subject: string) {
    return this.database.transaction(async tx => {
      const student = await this.student(tx, subject);
      await this.ensureProgress(tx, student.id);
      const rows = await tx.query<JourneyRow>([
        'SELECT stage.stage_number, surah.number AS surah_number, surah.arabic_name, surah.verse_count, progress.status::text AS status, progress.updated_at, latest.status AS latest_attempt_status, latest.submitted_at AS latest_attempt_submitted_at, latest.teacher_feedback AS latest_attempt_feedback',
        'FROM journey_stages stage JOIN quran_surahs surah ON surah.number = stage.surah_number',
        'JOIN student_journey_progress progress ON progress.stage_id = stage.id AND progress.student_id = $1::uuid',
        'LEFT JOIN LATERAL (SELECT status, submitted_at, teacher_feedback FROM memorization_attempts WHERE progress_id = progress.id ORDER BY submitted_at DESC, id DESC LIMIT 1) latest ON TRUE',
        'WHERE stage.is_active = true ORDER BY stage.stage_number ASC',
      ].join(' '), [student.id]);
      const stages = rows.map(row => ({ stageNumber: row.stage_number, surahNumber: row.surah_number, surahName: row.arabic_name, verseCount: row.verse_count, status: row.status, updatedAt: row.updated_at, latestAttempt: row.latest_attempt_status ? { status: row.latest_attempt_status, submittedAt: row.latest_attempt_submitted_at, feedback: row.latest_attempt_feedback } : null }));
      return { stages, completedCount: stages.filter(stage => stage.status === 'completed').length, activeStageNumber: stages.find(stage => ['available','in_progress','submitted','needs_revision','passed_pending_approval'].includes(stage.status))?.stageNumber ?? null };
    }, subject);
  }
  async startStage(subject: string, stageNumber: number) {
    if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 114) throw new NotFoundException({ code: 'JOURNEY_STAGE_NOT_FOUND', message: 'The journey stage was not found.' });
    return this.database.transaction(async tx => {
      const student = await this.student(tx, subject);
      await this.ensureProgress(tx, student.id);
      const stageRows = await tx.query<{ id: string; stage_number: number }>('SELECT id::text AS id, stage_number FROM journey_stages WHERE stage_number = $1 AND is_active = true FOR UPDATE', [stageNumber]);
      const stage = stageRows[0];
      if (!stage) throw new NotFoundException({ code: 'JOURNEY_STAGE_NOT_FOUND', message: 'The journey stage was not found.' });
      if (stageNumber > 1) {
        const previous = await tx.query<{ status: string }>('SELECT progress.status::text AS status FROM journey_stages previous JOIN student_journey_progress progress ON progress.stage_id = previous.id WHERE previous.stage_number = $1 AND progress.student_id = $2::uuid', [stageNumber - 1, student.id]);
        if (previous[0]?.status !== 'completed') throw new ConflictException({ code: 'PREVIOUS_JOURNEY_STAGE_NOT_COMPLETED', message: 'The previous stage must be approved before starting this stage.' });
        await tx.query("UPDATE student_journey_progress SET status = 'available', updated_at = now() WHERE student_id = $1::uuid AND stage_id = $2::uuid AND status = 'locked'", [student.id, stage.id]);
      }
      const current = await tx.query<{ status: string }>('SELECT status::text AS status FROM student_journey_progress WHERE student_id = $1::uuid AND stage_id = $2::uuid FOR UPDATE', [student.id, stage.id]);
      const status = current[0]?.status;
      if (status !== 'available' && status !== 'in_progress' && status !== 'needs_revision') throw new ConflictException({ code: 'JOURNEY_STAGE_NOT_AVAILABLE', message: 'This stage is not available to start.' });
      const updated = await tx.query<{ status: string; updated_at: Date }>("UPDATE student_journey_progress SET status = 'in_progress', started_at = COALESCE(started_at, now()), updated_at = now() WHERE student_id = $1::uuid AND stage_id = $2::uuid AND status IN ('available','in_progress','needs_revision') RETURNING status::text AS status, updated_at", [student.id, stage.id]);
      return { stageNumber, status: updated[0].status, updatedAt: updated[0].updated_at };
    }, subject);
  }
}
