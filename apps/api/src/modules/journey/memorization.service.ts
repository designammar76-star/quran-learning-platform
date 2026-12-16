import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

interface ActorRow { id: string }
interface AttemptRow {
  id: string; progress_id: string; student_id: string; teacher_id: string;
  status: string; attempt_version: number; submitted_at: Date;
  stage_number: number; surah_name: string; age_band: string | null;
  student_name?: string; teacher_feedback?: string | null; audio_asset_id?: string | null;
}

@Injectable()
export class MemorizationService {
  constructor(private readonly database: DatabaseService) {}

  private async student(tx: DatabaseTransaction, subject: string): Promise<ActorRow> {
    const rows = await tx.query<ActorRow>(
      "SELECT u.id::text AS id FROM users u JOIN student_profiles sp ON sp.user_id=u.id WHERE u.auth_provider='supabase' AND u.auth_subject=$1 AND u.role='student' AND u.status='active' FOR UPDATE OF u",
      [subject],
    );
    if (!rows[0]) throw new ForbiddenException({ code: 'ACTIVE_STUDENT_REQUIRED', message: 'An active student account is required.' });
    return rows[0];
  }

  private async teacher(tx: DatabaseTransaction, subject: string): Promise<ActorRow> {
    const rows = await tx.query<ActorRow>(
      "SELECT u.id::text AS id FROM users u JOIN teacher_profiles tp ON tp.user_id=u.id WHERE u.auth_provider='supabase' AND u.auth_subject=$1 AND u.role='teacher' AND u.status='active' AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL FOR UPDATE OF u,tp",
      [subject],
    );
    if (!rows[0]) throw new ForbiddenException({ code: 'VERIFIED_TEACHER_REQUIRED', message: 'An active verified teacher account is required.' });
    return rows[0];
  }

  async submitLiveAttempt(subject: string, stageNumber: number, idempotencyKey: string) {
    if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 114) {
      throw new NotFoundException({ code: 'JOURNEY_STAGE_NOT_FOUND', message: 'The journey stage was not found.' });
    }
    return this.database.transaction(async tx => {
      const student = await this.student(tx, subject);
      const progressRows = await tx.query<{ id: string; status: string }>([
        'SELECT p.id::text AS id, p.status::text AS status',
        'FROM student_journey_progress p JOIN journey_stages s ON s.id=p.stage_id',
        'WHERE p.student_id=$1::uuid AND s.stage_number=$2 AND s.is_active=true FOR UPDATE OF p',
      ].join(' '), [student.id, stageNumber]);
      const progress = progressRows[0];
      if (!progress) throw new ConflictException({ code: 'JOURNEY_STAGE_NOT_STARTED', message: 'Start this journey stage before submitting a memorization attempt.' });
      const existing = await tx.query<AttemptRow>(
        'SELECT id::text AS id, progress_id::text AS progress_id, student_id::text AS student_id, teacher_id::text AS teacher_id, status, attempt_version, submitted_at FROM memorization_attempts WHERE student_id=$1::uuid AND idempotency_key=$2::uuid',
        [student.id, idempotencyKey],
      );
      if (existing[0]) {
        if (existing[0].progress_id !== progress.id) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This submission key was already used for another stage.' });
        return { id: existing[0].id, status: existing[0].status, version: existing[0].attempt_version, submittedAt: existing[0].submitted_at, reviewMode: 'live' as const };
      }
      if (progress.status !== 'in_progress') throw new ConflictException({ code: 'JOURNEY_STAGE_NOT_IN_PROGRESS', message: 'The stage must be in progress before submitting.' });

      const reviewers = await tx.query<ActorRow>([
        'SELECT rel.teacher_id::text AS id FROM teacher_student_relationships rel',
        'JOIN users t ON t.id=rel.teacher_id JOIN teacher_profiles tp ON tp.user_id=t.id',
        "WHERE rel.student_id=$1::uuid AND rel.status='active' AND t.role='teacher' AND t.status='active'",
        "AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL",
        'ORDER BY rel.started_at DESC, rel.id DESC LIMIT 1',
      ].join(' '), [student.id]);
      if (!reviewers[0]) throw new ForbiddenException({ code: 'ACTIVE_VERIFIED_TEACHER_REQUIRED', message: 'An active verified teacher relationship is required before submitting a live recitation.' });

      await tx.query("SELECT set_config('app.actor_id',$1,true)", [student.id]);
      const inserted = await tx.query<AttemptRow>([
        "INSERT INTO memorization_attempts (progress_id,student_id,teacher_id,status,idempotency_key)",
        "VALUES ($1::uuid,$2::uuid,$3::uuid,'submitted',$4::uuid)",
        'ON CONFLICT (student_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING',
        'RETURNING id::text AS id, progress_id::text AS progress_id, student_id::text AS student_id, teacher_id::text AS teacher_id, status, attempt_version, submitted_at',
      ].join(' '), [progress.id, student.id, reviewers[0].id, idempotencyKey]);
      if (!inserted[0]) {
        const replay = (await tx.query<AttemptRow>('SELECT id::text AS id,progress_id::text AS progress_id,status,attempt_version,submitted_at FROM memorization_attempts WHERE student_id=$1::uuid AND idempotency_key=$2::uuid', [student.id,idempotencyKey]))[0];
        if (!replay || replay.progress_id !== progress.id) throw new ConflictException({ code: 'MEMORIZATION_ATTEMPT_SUBMISSION_CONFLICT', message: 'The attempt was submitted concurrently. Refresh the journey.' });
        return { id: replay.id, status: replay.status, version: replay.attempt_version, submittedAt: replay.submitted_at, reviewMode: 'live' as const };
      }
      await tx.query(
        "UPDATE recitation_audio_assets SET memorization_attempt_id=$1::uuid,updated_at=now() WHERE progress_id=$2::uuid AND assigned_teacher_id=$3::uuid AND status='ready' AND memorization_attempt_id IS NULL",
        [inserted[0].id,progress.id,reviewers[0].id],
      );
      const submittedProgress = await tx.query<{ id: string }>(
        "UPDATE student_journey_progress SET status='submitted',updated_at=now() WHERE id=$1::uuid AND student_id=$2::uuid AND status='in_progress' RETURNING id::text AS id",
        [progress.id,student.id],
      );
      if (!submittedProgress[0]) throw new ConflictException({ code: 'JOURNEY_STAGE_SUBMISSION_CONFLICT', message: 'The stage changed before the attempt could be submitted.' });
      return { id: inserted[0].id, status: inserted[0].status, version: inserted[0].attempt_version, submittedAt: inserted[0].submitted_at, reviewMode: 'live' as const };
    }, subject);
  }

  async listAssignedAttempts(subject: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.teacher(tx, subject);
      const rows = await tx.query<AttemptRow>([
        'SELECT a.id::text AS id,a.progress_id::text AS progress_id,a.student_id::text AS student_id,a.teacher_id::text AS teacher_id,',
        'a.status,a.attempt_version,a.submitted_at,stage.stage_number,surah.arabic_name AS surah_name,sp.age_band,u.display_name AS student_name,',
        '(SELECT audio.id::text FROM recitation_audio_assets audio WHERE audio.memorization_attempt_id=a.id AND audio.status=\'ready\' ORDER BY audio.created_at DESC LIMIT 1) AS audio_asset_id',
        'FROM memorization_attempts a JOIN student_journey_progress p ON p.id=a.progress_id',
        'JOIN journey_stages stage ON stage.id=p.stage_id JOIN quran_surahs surah ON surah.number=stage.surah_number',
        'JOIN student_profiles sp ON sp.user_id=a.student_id JOIN users u ON u.id=a.student_id',
        "WHERE a.teacher_id=$1::uuid AND a.status='submitted' AND EXISTS (SELECT 1 FROM teacher_student_relationships rel WHERE rel.teacher_id=a.teacher_id AND rel.student_id=a.student_id AND rel.status='active')",
        'ORDER BY a.submitted_at ASC,a.id ASC LIMIT 100',
      ].join(' '), [teacher.id]);
      return { attempts: rows.map(row => ({
        id: row.id, stageNumber: row.stage_number, surahName: row.surah_name,
        studentName: row.student_name, ageBand: row.age_band, audioAssetId: row.audio_asset_id ?? null,
        status: row.status, version: row.attempt_version, submittedAt: row.submitted_at,
        reviewMode: 'live' as const,
      })) };
    }, subject);
  }

  async reviewAttempt(subject: string, attemptId: string, expectedVersion: number, decision: 'passed' | 'needs_revision' | 'rejected', feedback: string) {
    const normalizedFeedback = feedback.trim();
    if (!normalizedFeedback || normalizedFeedback.length > 2000) {
      throw new BadRequestException({ code: 'INVALID_MEMORIZATION_FEEDBACK', message: 'Feedback must contain between 1 and 2000 characters.' });
    }
    return this.database.transaction(async tx => {
      const attemptRows = await tx.query<AttemptRow>(
        'SELECT id::text AS id,progress_id::text AS progress_id,student_id::text AS student_id,teacher_id::text AS teacher_id,status,attempt_version,submitted_at FROM memorization_attempts WHERE id=$1::uuid FOR UPDATE',
        [attemptId],
      );
      const attempt = attemptRows[0];
      if (!attempt) throw new NotFoundException({ code: 'MEMORIZATION_ATTEMPT_NOT_FOUND', message: 'The memorization attempt was not found.' });
      const teacher = await this.teacher(tx, subject);
      if (attempt.teacher_id !== teacher.id) throw new ForbiddenException({ code: 'MEMORIZATION_ATTEMPT_NOT_ASSIGNED', message: 'Only the assigned teacher can assess this attempt.' });
      const relationship = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships WHERE teacher_id=$1::uuid AND student_id=$2::uuid AND status='active') AS ok",
        [teacher.id, attempt.student_id],
      );
      if (!relationship[0]?.ok) throw new ForbiddenException({ code: 'ACTIVE_TEACHING_RELATIONSHIP_REQUIRED', message: 'The teaching relationship is no longer active.' });
      if (attempt.status !== 'submitted' || attempt.attempt_version !== expectedVersion) {
        throw new ConflictException({ code: 'MEMORIZATION_ATTEMPT_STALE', message: 'The attempt has changed or has already been assessed.' });
      }
      await tx.query("SELECT set_config('app.actor_id',$1,true)", [teacher.id]);
      const updated = await tx.query<{ status: string; attempt_version: number; reviewed_at: Date }>(
        'UPDATE memorization_attempts SET status=$2,teacher_feedback=$3 WHERE id=$1::uuid AND status=\'submitted\' AND attempt_version=$4 RETURNING status,attempt_version,reviewed_at',
        [attemptId, decision, normalizedFeedback, expectedVersion],
      );
      if (!updated[0]) throw new ConflictException({ code: 'MEMORIZATION_ATTEMPT_REVIEW_CONFLICT', message: 'The attempt changed during review.' });
      if (decision === 'passed') {
        const completion = await tx.query<{ id: string }>(
          "UPDATE student_journey_progress SET status='completed',approved_by_teacher_id=$2::uuid,completed_at=now(),updated_at=now() WHERE id=$1::uuid AND student_id=$3::uuid AND status='submitted' RETURNING id::text AS id",
          [attempt.progress_id, teacher.id, attempt.student_id],
        );
        if (!completion[0]) throw new ConflictException({ code: 'JOURNEY_STAGE_COMPLETION_CONFLICT', message: 'The stage could not be completed from its current state.' });
      } else {
        await tx.query(
          "UPDATE student_journey_progress SET status='needs_revision',updated_at=now() WHERE id=$1::uuid AND student_id=$2::uuid AND status='submitted'",
          [attempt.progress_id, attempt.student_id],
        );
      }
      return { id: attemptId, status: updated[0].status, version: updated[0].attempt_version, reviewedAt: updated[0].reviewed_at, stageCompleted: decision === 'passed' };
    }, subject);
  }
}
