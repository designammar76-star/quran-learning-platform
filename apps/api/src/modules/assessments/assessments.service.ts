import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service';
import type { PlatformRole } from '../users/users.types';

interface ActorRow extends QueryResultRow {
  id: string;
  role: PlatformRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  has_student_profile: boolean;
  guardian_consent_verified: boolean;
  has_teacher_profile: boolean;
  teacher_verified: boolean;
}

interface ProgressRow extends QueryResultRow {
  id: string;
  student_id: string;
  status: string;
  stage_number: number;
  surah_number: number;
}

interface AttemptRow extends QueryResultRow {
  id: string;
  status: string;
  score: unknown;
  teacher_feedback: string | null;
  submitted_at: Date | string;
  reviewed_at: Date | string | null;
  reviewer_name: string | null;
}

function forbidden(code: string, message: string): ForbiddenException {
  return new ForbiddenException({ code, message });
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: 'ASSESSMENT_ATTEMPTS_NOT_FOUND',
    message: 'The memorization progress or its attempts were not found or are not available to this account.',
  });
}

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

@Injectable()
export class AssessmentsService {
  constructor(private readonly database: DatabaseService) {}

  private async resolveActor(
    verifiedSubject: string,
    allowedRoles: readonly PlatformRole[],
  ): Promise<{ id: string; role: PlatformRole }> {
    const rows = await this.database.query<ActorRow>(
      [
        'SELECT u.id::text AS id, u.role::text AS role, u.status::text AS account_status,',
        '(sp.user_id IS NOT NULL) AS has_student_profile,',
        'EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL) AS guardian_consent_verified,',
        '(tp.user_id IS NOT NULL) AS has_teacher_profile,',
        "COALESCE(tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL, false) AS teacher_verified",
        'FROM users u',
        'LEFT JOIN student_profiles sp ON sp.user_id = u.id',
        'LEFT JOIN teacher_profiles tp ON tp.user_id = u.id',
        "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1",
        'LIMIT 1',
      ].join(' '),
      [verifiedSubject],
    );

    const actor = rows[0];
    if (!actor) {
      throw forbidden('ACCOUNT_NOT_LINKED', 'An internally linked platform account is required.');
    }
    if (!allowedRoles.includes(actor.role)) {
      throw forbidden('ASSESSMENT_ROLE_NOT_ALLOWED', 'This account role cannot access memorization attempts.');
    }
    if (actor.account_status !== 'active') {
      throw forbidden('ACCOUNT_NOT_ACTIVE', 'An active platform account is required.');
    }
    if (actor.role === 'student') {
      if (!actor.has_student_profile) {
        throw forbidden('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
      }
      if (!actor.guardian_consent_verified) {
        throw forbidden('GUARDIAN_CONSENT_REQUIRED', 'Verified guardian consent is required.');
      }
    }
    if (actor.role === 'teacher') {
      if (!actor.has_teacher_profile || !actor.teacher_verified) {
        throw forbidden('TEACHER_VERIFICATION_PENDING', 'Approved teacher verification is required.');
      }
    }
    return { id: actor.id, role: actor.role };
  }

  async listProgressAttempts(verifiedSubject: string, progressId: string) {
    const actor = await this.resolveActor(verifiedSubject, ['teacher', 'student']);
    const actorScope = actor.role === 'student'
      ? 'progress.student_id = $2::uuid'
      : [
          'EXISTS (',
          'SELECT 1 FROM teacher_student_relationships relation',
          'JOIN classrooms relation_classroom ON relation_classroom.id = relation.classroom_id',
          'JOIN classroom_memberships relation_membership',
          'ON relation_membership.classroom_id = relation_classroom.id',
          'AND relation_membership.user_id = relation.student_id',
          "AND relation_membership.status = 'active'",
          'WHERE relation.student_id = progress.student_id',
          'AND relation.teacher_id = $2::uuid',
          'AND relation.classroom_id = relation_classroom.id',
          "AND relation.status = 'active'",
          "AND relation_classroom.status = 'active'",
          'AND relation_classroom.owner_teacher_id = relation.teacher_id',
          ')',
        ].join(' ');

    const progressRows = await this.database.query<ProgressRow>(
      [
        'SELECT progress.id::text AS id, progress.student_id::text AS student_id,',
        'progress.status::text AS status, stage.stage_number, stage.surah_number',
        'FROM student_journey_progress progress',
        'JOIN journey_stages stage ON stage.id = progress.stage_id',
        "JOIN users student ON student.id = progress.student_id AND student.role = 'student' AND student.status = 'active'",
        'JOIN student_profiles student_profile ON student_profile.user_id = student.id',
        'WHERE progress.id = $1::uuid',
        'AND ' + actorScope,
        'AND EXISTS (SELECT 1 FROM guardian_consents current_consent',
        'WHERE current_consent.student_id = student.id',
        "AND current_consent.consent_status = 'verified'",
        'AND current_consent.verified_at IS NOT NULL',
        'AND current_consent.revoked_at IS NULL)',
      ].join(' '),
      [progressId, actor.id],
    );
    const progress = progressRows[0];
    if (!progress) throw notFound();

    const attempts = await this.database.query<AttemptRow>(
      [
        'SELECT attempt.id::text AS id, attempt.status::text AS status,',
        'attempt.score, attempt.teacher_feedback, attempt.submitted_at, attempt.reviewed_at,',
        'reviewer.display_name AS reviewer_name',
        'FROM memorization_attempts attempt',
        'LEFT JOIN users reviewer ON reviewer.id = attempt.teacher_id',
        'WHERE attempt.progress_id = $1::uuid',
        'AND attempt.student_id = $2::uuid',
        'ORDER BY attempt.submitted_at DESC, attempt.id DESC LIMIT 50',
      ].join(' '),
      [progress.id, progress.student_id],
    );

    return {
      progress: {
        id: progress.id,
        studentId: progress.student_id,
        status: progress.status,
        stageNumber: Number(progress.stage_number),
        surahNumber: Number(progress.surah_number),
      },
      items: attempts.map((attempt) => ({
        id: attempt.id,
        status: attempt.status,
        score: attempt.score ?? null,
        feedback: attempt.teacher_feedback,
        reviewerDisplayName: attempt.reviewer_name,
        submittedAt: iso(attempt.submitted_at),
        reviewedAt: iso(attempt.reviewed_at),
      })),
    };
  }
}
