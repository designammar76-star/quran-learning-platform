import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';
import type { VerifyStudentConsentDto } from './dto/verify-student-consent.dto';
import type { ReviewTeacherDto } from './dto/review-teacher.dto';

interface UserRow {
  id: string;
  role: 'student' | 'teacher' | 'admin';
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  profile_exists: boolean;
}

interface AdminRow {
  id: string;
  role: string;
  account_status: string;
}

interface ConsentRow {
  id: string;
}

@Injectable()
export class AdminService {
  constructor(private readonly database: DatabaseService) {}

  private assertReviewEnabled(): void {
    if (process.env.ACCOUNT_ONBOARDING_ENABLED !== 'true') {
      throw new ServiceUnavailableException({
        code: 'ACCOUNT_REVIEW_DISABLED',
        message: 'Account review is not enabled.',
      });
    }
  }

  private async resolveAdmin(
    transaction: DatabaseTransaction,
    verifiedSubject: string,
  ): Promise<string> {
    const rows = await transaction.query<AdminRow>(
      [
        'SELECT id::text AS id, role::text AS role, status::text AS account_status',
        "FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1",
        'FOR UPDATE',
      ].join(' '),
      [verifiedSubject],
    );
    const actor = rows[0];

    if (!actor || actor.role !== 'admin' || actor.account_status !== 'active') {
      throw new ForbiddenException({
        code: 'ADMIN_ACCOUNT_REQUIRED',
        message: 'An active platform administrator is required.',
      });
    }
    return actor.id;
  }


  async listPendingReviews(verifiedAdminSubject: string, limit = 50) {
    this.assertReviewEnabled();
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException({
        code: 'INVALID_REVIEW_PAGE_SIZE',
        message: 'Review page size must be between 1 and 100.',
      });
    }

    const [students, teachers] = await Promise.all([
      this.database.query(
        [
          'SELECT u.id::text AS id, u.display_name AS "displayName",',
          "u.status::text AS \"accountStatus\", sp.age_band AS \"ageBand\", u.created_at AS \"createdAt\"",
          'FROM users u JOIN student_profiles sp ON sp.user_id = u.id',
          "WHERE u.role = 'student' AND u.status IN ('pending', 'active')",
          'AND NOT EXISTS (SELECT 1 FROM guardian_consents gc',
          "WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
          'AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
          'ORDER BY u.created_at ASC LIMIT $1',
        ].join(' '),
        [limit],
      , verifiedAdminSubject),
      this.database.query(
        [
          'SELECT u.id::text AS id, u.display_name AS "displayName",',
          "u.status::text AS \"accountStatus\", tp.verification_status AS \"verificationStatus\",",
          'u.created_at AS "createdAt"',
          'FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id',
          "WHERE u.role = 'teacher' AND u.status IN ('pending', 'active', 'suspended')",
          "AND tp.verification_status <> 'approved'",
          'ORDER BY u.created_at ASC LIMIT $1',
        ].join(' '),
        [limit],
      , verifiedAdminSubject),
    ]);

    return { students, teachers };
  }

  async verifyStudentConsent(
    verifiedAdminSubject: string,
    studentId: string,
    input: VerifyStudentConsentDto,
  ) {
    this.assertReviewEnabled();

    return this.database.transaction(async (transaction) => {
      const actorId = await this.resolveAdmin(transaction, verifiedAdminSubject);
      const rows = await transaction.query<UserRow>(
        [
          'SELECT u.id::text AS id, u.role::text AS role, u.status::text AS account_status,',
          '(sp.user_id IS NOT NULL) AS profile_exists',
          'FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id',
          'WHERE u.id = $1::uuid FOR UPDATE OF u',
        ].join(' '),
        [studentId],
      );
      const student = rows[0];

      if (!student || student.role !== 'student') {
        throw new NotFoundException({
          code: 'STUDENT_ACCOUNT_NOT_FOUND',
          message: 'The student account does not exist.',
        });
      }
      if (!student.profile_exists) {
        throw new ConflictException({
          code: 'STUDENT_PROFILE_INCOMPLETE',
          message: 'The student profile must exist before consent can be verified.',
        });
      }
      if (student.account_status === 'closed' || student.account_status === 'suspended') {
        throw new ConflictException({
          code: 'STUDENT_ACCOUNT_NOT_REVIEWABLE',
          message: 'A closed or suspended student account cannot be activated by consent review.',
        });
      }

      const existing = await transaction.query<ConsentRow>(
        [
          'SELECT id::text AS id FROM guardian_consents',
          "WHERE student_id = $1::uuid AND consent_status = 'verified'",
          'AND verified_at IS NOT NULL AND revoked_at IS NULL',
          'ORDER BY created_at DESC LIMIT 1',
        ].join(' '),
        [studentId],
      );

      if (existing[0]) {
        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'guardian_consent.review.already_verified', 'user', $2::uuid,",
            "jsonb_build_object('consent_id', $3::text))",
          ].join(' '),
          [actorId, studentId, existing[0].id],
        );

        await transaction.query(
          "UPDATE users SET status = 'active', updated_at = now() WHERE id = $1::uuid",
          [studentId],
        );

        return {
          studentId,
          accountStatus: 'active' as const,
          consentId: existing[0].id,
          created: false,
        };
      }

      const inserted = await transaction.query<ConsentRow>(
        [
          'INSERT INTO guardian_consents',
          '(student_id, policy_version, consent_method, consent_status, evidence_reference, verified_by_user_id, verified_at)',
          "VALUES ($1::uuid, $2, $3, 'verified', $4, $5::uuid, now())",
          'RETURNING id::text AS id',
        ].join(' '),
        [
          studentId,
          input.policyVersion,
          input.consentMethod,
          input.evidenceReference,
          actorId,
        ],
      );
      const consent = inserted[0];
      if (!consent) {
        throw new ServiceUnavailableException({
          code: 'CONSENT_REVIEW_RETRY_REQUIRED',
          message: 'Consent verification could not be completed.',
        });
      }

      await transaction.query(
        "UPDATE users SET status = 'active', updated_at = now() WHERE id = $1::uuid",
        [studentId],
      );

      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'guardian_consent.verified', 'user', $2::uuid,",
          "jsonb_build_object('consent_id', $3::text, 'policy_version', $4::text,",
          "'consent_method', $5::text, 'evidence_reference', $6::text))",
        ].join(' '),
        [
          actorId,
          studentId,
          consent.id,
          input.policyVersion,
          input.consentMethod,
          input.evidenceReference,
        ],
      );

      return {
        studentId,
        accountStatus: 'active' as const,
        consentId: consent.id,
        created: true,
      };
    }, verifiedAdminSubject);
  }

  async reviewTeacher(
    verifiedAdminSubject: string,
    teacherId: string,
    input: ReviewTeacherDto,
  ) {
    this.assertReviewEnabled();

    return this.database.transaction(async (transaction) => {
      const actorId = await this.resolveAdmin(transaction, verifiedAdminSubject);
      const rows = await transaction.query<UserRow>(
        [
          'SELECT u.id::text AS id, u.role::text AS role, u.status::text AS account_status,',
          '(tp.user_id IS NOT NULL) AS profile_exists',
          'FROM users u LEFT JOIN teacher_profiles tp ON tp.user_id = u.id',
          'WHERE u.id = $1::uuid FOR UPDATE OF u',
        ].join(' '),
        [teacherId],
      );
      const teacher = rows[0];

      if (!teacher || teacher.role !== 'teacher') {
        throw new NotFoundException({
          code: 'TEACHER_ACCOUNT_NOT_FOUND',
          message: 'The teacher account does not exist.',
        });
      }
      if (!teacher.profile_exists) {
        throw new ConflictException({
          code: 'TEACHER_PROFILE_INCOMPLETE',
          message: 'The teacher profile must exist before it can be reviewed.',
        });
      }
      if (teacher.account_status === 'closed') {
        throw new ConflictException({
          code: 'TEACHER_ACCOUNT_CLOSED',
          message: 'A closed teacher account cannot be reviewed.',
        });
      }

      const approved = input.decision === 'approved';
      if (approved && !input.evidenceReference) {
        throw new BadRequestException({
          code: 'TEACHER_EVIDENCE_REFERENCE_REQUIRED',
          message: 'A verified external review reference is required before approving a teacher.',
        });
      }
      await transaction.query(
        [
          'UPDATE teacher_profiles',
          'SET verification_status = $2,',
          'verified_at = CASE WHEN $3::boolean THEN now() ELSE NULL END,',
          'verification_notes_private = $4',
          'WHERE user_id = $1::uuid',
        ].join(' '),
        [teacherId, input.decision, approved, input.privateNotes ?? null],
      );

      const nextStatus = approved ? 'active' : 'suspended';
      await transaction.query(
        'UPDATE users SET status = $2::account_status, updated_at = now() WHERE id = $1::uuid',
        [teacherId, nextStatus],
      );

      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'teacher_verification.reviewed', 'user', $2::uuid,",
          "jsonb_build_object('decision', $3::text, 'evidence_reference', $4::text))",
        ].join(' '),
        [actorId, teacherId, input.decision, input.evidenceReference ?? null],
      );

      return {
        teacherId,
        accountStatus: nextStatus as 'active' | 'suspended',
        verificationStatus: input.decision,
      };
    }, verifiedAdminSubject);
  }
}
