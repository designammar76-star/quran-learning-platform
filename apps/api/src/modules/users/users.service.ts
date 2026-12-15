import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { AccountReadiness, CurrentPlatformAccount, PlatformRole } from './users.types';

interface CurrentAccountRow {
  id: string; role: string; account_status: string; display_name: string;
  has_student_profile: boolean; age_band: '6-9' | '10-13' | '14-18' | null;
  theme_key: string | null; has_teacher_profile: boolean;
  teacher_verification_status: string | null; teacher_verified: boolean;
  guardian_consent_verified: boolean;
}

export function resolveReadiness(row: CurrentAccountRow): AccountReadiness {
  if (row.account_status === 'suspended') return 'suspended';
  if (row.account_status === 'closed') return 'closed';

  if (row.role === 'student') {
    if (!row.has_student_profile) return 'profile_incomplete';
    if (!row.guardian_consent_verified) return 'guardian_consent_required';
    return row.account_status === 'active'
      ? 'ready_for_role_authorization'
      : 'pending_account';
  }

  if (row.role === 'teacher') {
    if (!row.has_teacher_profile) return 'profile_incomplete';
    if (row.teacher_verification_status !== 'approved' || !row.teacher_verified) {
      return 'teacher_verification_pending';
    }
    return row.account_status === 'active'
      ? 'ready_for_role_authorization'
      : 'pending_account';
  }

  if (row.role === 'admin') {
    return row.account_status === 'active'
      ? 'ready_for_role_authorization'
      : 'pending_account';
  }

  return row.account_status === 'active'
    ? 'unsupported_role'
    : 'pending_account';
}

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  async getCurrentAccount(subject: string): Promise<CurrentPlatformAccount> {
    const statement = [
      'SELECT u.id::text AS id, u.role::text AS role,',
      'u.status::text AS account_status, u.display_name,',
      '(sp.user_id IS NOT NULL) AS has_student_profile, sp.age_band, sp.theme_key,',
      '(tp.user_id IS NOT NULL) AS has_teacher_profile,',
      'tp.verification_status AS teacher_verification_status,',
      '(tp.verified_at IS NOT NULL) AS teacher_verified,',
      'EXISTS (SELECT 1 FROM guardian_consents gc',
      "WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
      'AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL) AS guardian_consent_verified',
      'FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id',
      'LEFT JOIN teacher_profiles tp ON tp.user_id = u.id',
      "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1 LIMIT 1",
    ].join(' ');
    const rows = await this.database.query<CurrentAccountRow>(statement, [subject]);
    const row = rows[0];
    if (!row) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_LINKED',
        message: 'The authenticated identity is not linked to a platform account.',
      });
    }

    const role = row.role as PlatformRole;
    return {
      id: row.id,
      role,
      accountStatus: row.account_status as CurrentPlatformAccount['accountStatus'],
      displayName: row.display_name,
      accountReadiness: resolveReadiness(row),
      profile: {
        ...(role === 'student' && row.age_band ? { ageBand: row.age_band } : {}),
        ...(role === 'student' && row.theme_key ? { themeKey: row.theme_key } : {}),
      },
    };
  }
}
