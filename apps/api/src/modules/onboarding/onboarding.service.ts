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
  id: string;
  role: OnboardingRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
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
      await transaction.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text, 20261229))",
        [verifiedSupabaseSubject],
      );

      const identity = await transaction.query<{ subject: string | null }>(
        'SELECT private.current_subject()::text AS subject',
        [],
      );
      if (identity[0]?.subject !== verifiedSupabaseSubject) {
        throw new ServiceUnavailableException({
          code: 'ACCOUNT_IDENTITY_CONTEXT_MISMATCH',
          message: 'The verified identity context does not match this account request.',
        });
      }

      const existing = await transaction.query<AccountRow>(
        [
          'SELECT id::text AS id, role::text AS role, status::text AS account_status',
          'FROM users WHERE id = private.current_actor_id()',
          'FOR UPDATE',
        ].join(' '),
        [],
      );

      let account = existing[0];
      const created = !account;

      if (account) {
        if (account.role !== input.role) {
          throw new ConflictException({
            code: 'ACCOUNT_ROLE_CONFLICT',
            message: 'This identity is already linked to a different account role.',
          });
        }
      } else {
        await transaction.query(
          [
            'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
            "VALUES ($1::user_role, 'pending', $2, 'supabase', $3)",
            'ON CONFLICT DO NOTHING',
          ].join(' '),
          [input.role, displayName, verifiedSupabaseSubject],
        );

        const insertedAccount = await transaction.query<AccountRow>(
          [
            'SELECT id::text AS id, role::text AS role, status::text AS account_status',
            'FROM users WHERE id = private.current_actor_id()',
            'FOR UPDATE',
          ].join(' '),
          [],
        );
        account = insertedAccount[0];
        if (!account || account.role !== input.role) {
          throw new ServiceUnavailableException({
            code: 'ACCOUNT_PROVISIONING_RETRY_REQUIRED',
            message: 'Account provisioning could not be completed. Please retry.',
          });
        }
        if (input.role === 'student') {
          await transaction.query(
            'INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, $2)',
            [account.id, input.ageBand],
          );
        } else {
          await transaction.query(
            "INSERT INTO teacher_profiles (user_id, verification_status) VALUES ($1::uuid, 'draft')",
            [account.id],
          );
        }

        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'account.onboarding.created', 'user', $1::uuid,",
            "jsonb_build_object('role', $2::text))",
          ].join(' '),
          [account.id, input.role],
        );
      }

      return {
        id: account.id,
        role: account.role,
        accountStatus: account.account_status,
        created,
      };
    }, verifiedSupabaseSubject);
  }
}
