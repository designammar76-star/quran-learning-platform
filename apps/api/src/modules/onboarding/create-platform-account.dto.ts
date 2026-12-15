import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import type { OnboardingRole, StudentAgeBand } from './onboarding.types';

export class CreatePlatformAccountDto {
  @IsIn(['student', 'teacher'])
  role!: OnboardingRole;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 120)
  @Matches(/^[^\u0000-\u001F\u007F]+$/u)
  displayName!: string;

  @IsOptional()
  @IsIn(['6-9', '10-13', '14-18'])
  ageBand?: StudentAgeBand;
}
