import { SetMetadata } from '@nestjs/common';
import type { PlatformRole } from '../users/users.types';

export const PLATFORM_ACCESS_KEY = 'platformAccessPolicy';

export type PlatformAccessPolicy =
  | { mode: 'identity' }
  | { mode: 'roles'; roles: readonly PlatformRole[] }
  | { mode: 'student_talent_review_request' }
  | { mode: 'recitation_audio_access' };

/**
 * Allows a verified Supabase identity to reach account setup/readiness routes.
 * It does not imply that an internal platform account exists or is active.
 */
export const AllowSupabaseIdentity = () =>
  SetMetadata(PLATFORM_ACCESS_KEY, { mode: 'identity' } satisfies PlatformAccessPolicy);

/**
 * Declares the platform roles allowed to use a feature endpoint.
 * The global PlatformAccessGuard also requires an active account and completed
 * role-specific readiness checks. Object-level relationships remain mandatory
 * inside the feature service/repository.
 */
export const RequirePlatformRoles = (...roles: PlatformRole[]) => {
  if (roles.length === 0) {
    throw new Error('RequirePlatformRoles needs at least one platform role.');
  }

  return SetMetadata(
    PLATFORM_ACCESS_KEY,
    { mode: 'roles', roles: [...new Set(roles)] } satisfies PlatformAccessPolicy,
  );
};


/**
 * Allows a student with a complete profile to create or inspect their private
 * talent-review request metadata, including while account activation is pending.
 *
 * This capability deliberately does not authorize audio upload, media access,
 * publication, or any other student feature. Those routes require separate
 * policies and security/privacy controls.
 */
export const AllowStudentTalentReviewRequest = () =>
  SetMetadata(
    PLATFORM_ACCESS_KEY,
    { mode: 'student_talent_review_request' } satisfies PlatformAccessPolicy,
  );

/**
 * Grants active students access to their own private recitation media without
 * making guardian approval a prerequisite for audio submission. Teachers must
 * still be active and verified; object-level ownership/assignment is enforced
 * by the audio service on every operation.
 */
export const AllowRecitationAudioAccess = () =>
  SetMetadata(PLATFORM_ACCESS_KEY, { mode: 'recitation_audio_access' } satisfies PlatformAccessPolicy);
