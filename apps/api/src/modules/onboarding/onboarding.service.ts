import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type {
  CreatePlatformAccountInput,
  OnboardingAccountResult,
  OnboardingRole,
} from './onboarding.types';

interface AccountRow {
  account_id: string;
  account_role: OnboardingRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  was_created: boolean;
}

@Injectable()
export class OnboardingService {
  constructor(private readonly database: DatabaseService) {}

  async createAccount(
    verifiedSupabaseSubject: string,
    input: CreatePlatformAccountInput,
  ): Promise<OnboardingAccountResult> {
    if (process.env.ACCOUNT_ONBOARDING_ENABLED !== 'true') {
      throw new ServiceUnavailableException({
        code: 'ONBOARDING_DISABLED',
        message: 'Account onboarding is not currently available.',
      });
    }

    if (input.role !== 'student' && input.role !== 'teacher') {
      throw new BadRequestException({
        code: 'INVALID_ONBOARDING_ROLE',
        message: 'Only student and teacher onboarding is supported.',
      });
    }

    const displayName = input.displayName.trim();
    if (displayName.length < 2 || displayName.length > 120) {
      throw new BadRequestException({
        code: 'INVALID_DISPLAY_NAME',
        message: 'Display name must contain between 2 and 120 characters.',
      });
    }

    if (input.role === 'student' && !input.ageBand) {
      throw new BadRequestException({
        code: 'STUDENT_AGE_BAND_REQUIRED',
        message: 'A student age band is required.',
      });
    }

    if (input.role === 'teacher' && input.ageBand !== undefined) {
      throw new BadRequestException({
        code: 'TEACHER_AGE_BAND_NOT_ALLOWED',
        message: 'Age band is collected only for student profiles.',
      });
    }

    return this.database.transaction(async (transaction) => {
      const rows = await transaction.query<AccountRow>(
        [
          'SELECT account_id::text AS account_id, account_role::text AS account_role,',
          'account_status::text AS account_status, was_created',
          'FROM private.create_platform_account($1::uuid, $2::user_role, $3, $4)',
        ].join(' '),
        [verifiedSupabaseSubject, input.role, displayName, input.ageBand ?? null],
      );
      const account = rows[0];

      if (!account) {
        throw new ServiceUnavailableException({
          code: 'ACCOUNT_PROVISIONING_RETRY_REQUIRED',
          message: 'Account provisioning could not be completed. Please retry.',
        });
      }

      if (account.account_role !== input.role) {
        throw new ConflictException({
          code: 'ACCOUNT_ROLE_CONFLICT',
          message: 'This identity is already linked to a different account role.',
        });
      }

      return {
        id: account.account_id,
        role: account.account_role,
        accountStatus: account.account_status,
        created: account.was_created,
      };
    }, verifiedSupabaseSubject);
  }
}
