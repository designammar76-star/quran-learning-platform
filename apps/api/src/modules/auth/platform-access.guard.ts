import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DatabaseService } from '../../database/database.service';
import type { AuthenticatedRequest } from './auth-context';
import { IS_PUBLIC_KEY } from './public.decorator';
import { PLATFORM_ACCESS_KEY } from './platform-access.decorator';
import type { PlatformAccessPolicy } from './platform-access.decorator';
import type { PlatformRole } from '../users/users.types';

interface PlatformAccessRow {
  id: string;
  role: PlatformRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  has_student_profile: boolean;
  guardian_consent_verified: boolean;
  has_teacher_profile: boolean;
  teacher_verified: boolean;
}

function forbidden(code: string, message: string): ForbiddenException {
  return new ForbiddenException({ code, message });
}

@Injectable()
export class PlatformAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    if (isPublic) return true;

    const policy = this.reflector.getAllAndOverride<PlatformAccessPolicy>(
      PLATFORM_ACCESS_KEY,
      targets,
    );

    // Fail closed: every non-public route must explicitly declare its platform
    // access policy. Adding a controller alone must never silently grant access.
    if (!policy) {
      throw forbidden(
        'PLATFORM_ACCESS_POLICY_MISSING',
        'This endpoint has no platform authorization policy.',
      );
    }

    // The global SupabaseAuthGuard has already verified the external identity.
    // Identity-only routes are limited to onboarding and account readiness.
    if (policy.mode === 'identity') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const subject = request.auth?.subject;
    if (!subject) {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'A verified identity is required.',
      });
    }

    const rows = await this.database.query<PlatformAccessRow>(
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
      [subject],
    );

    const account = rows[0];
    if (!account) {
      throw forbidden(
        'ACCOUNT_NOT_LINKED',
        'An active platform account is required for this endpoint.',
      );
    }

    // Talent-review request access is a deliberately narrow student capability.
    // It permits request metadata only; it does not authorize audio upload,
    // media retrieval, publication, or any other student feature.
    // Keep the capability comparison independent from the roles-only branch;
    // TypeScript then narrows the remaining policy explicitly below.
    const policyMode: string = policy.mode;
    if (policyMode === 'student_talent_review_request') {
      if (account.role !== 'student') {
        throw forbidden(
          'PLATFORM_ROLE_NOT_ALLOWED',
          'Only student accounts can submit a talent review request.',
        );
      }
      if (account.account_status === 'suspended') {
        throw forbidden('ACCOUNT_SUSPENDED', 'This platform account is suspended.');
      }
      if (account.account_status === 'closed') {
        throw forbidden('ACCOUNT_CLOSED', 'This platform account is closed.');
      }
      if (account.account_status !== 'active' && account.account_status !== 'pending') {
        throw forbidden('ACCOUNT_NOT_ACTIVE', 'This platform account is not eligible.');
      }
      if (!account.has_student_profile) {
        throw forbidden('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
      }

      // Guardian consent is intentionally not a product-level prerequisite for
      // creating a private review request. Any future audio-processing endpoint
      // must have its own approved privacy/legal and secure-media controls.
      return true;
    }

    if (policy.mode === 'recitation_audio_access') {
      if (account.account_status !== 'active') {
        throw forbidden('ACCOUNT_NOT_ACTIVE', 'An active platform account is required for private recitation audio.');
      }
      if (account.role === 'student') {
        if (!account.has_student_profile) throw forbidden('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
        // Product decision: guardian approval is not a prerequisite for submitting
        // a private recitation. Access remains owner-scoped and teacher-reviewed.
        return true;
      }
      if (account.role === 'teacher') {
        if (!account.has_teacher_profile || !account.teacher_verified) {
          throw forbidden('TEACHER_VERIFICATION_PENDING', 'An active verified teacher account is required.');
        }
        return true;
      }
      throw forbidden('PLATFORM_ROLE_NOT_ALLOWED', 'Only students and verified teachers can access recitation audio.');
    }

    if (policy.mode !== 'roles') {
      throw forbidden(
        'PLATFORM_ACCESS_POLICY_INVALID',
        'This endpoint has an unsupported platform authorization policy.',
      );
    }

    if (!policy.roles.includes(account.role)) {
      throw forbidden(
        'PLATFORM_ROLE_NOT_ALLOWED',
        'This account role is not allowed to use this endpoint.',
      );
    }

    if (account.account_status === 'suspended') {
      throw forbidden('ACCOUNT_SUSPENDED', 'This platform account is suspended.');
    }
    if (account.account_status === 'closed') {
      throw forbidden('ACCOUNT_CLOSED', 'This platform account is closed.');
    }
    if (account.account_status !== 'active') {
      throw forbidden('ACCOUNT_NOT_ACTIVE', 'This platform account is not active.');
    }

    if (account.role === 'student') {
      if (!account.has_student_profile) {
        throw forbidden('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
      }
      if (!account.guardian_consent_verified) {
        throw forbidden(
          'GUARDIAN_CONSENT_REQUIRED',
          'Verified guardian consent is required before accessing student features.',
        );
      }
    } else if (account.role === 'teacher') {
      if (!account.has_teacher_profile) {
        throw forbidden('PROFILE_INCOMPLETE', 'The teacher profile is incomplete.');
      }
      if (!account.teacher_verified) {
        throw forbidden(
          'TEACHER_VERIFICATION_PENDING',
          'Teacher verification must be approved before accessing teacher features.',
        );
      }
    } else if (account.role !== 'admin') {
      throw forbidden('UNSUPPORTED_PLATFORM_ROLE', 'This platform role is not supported.');
    }

    return true;
  }
}
