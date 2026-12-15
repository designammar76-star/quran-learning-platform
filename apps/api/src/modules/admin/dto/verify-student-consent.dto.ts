import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, Matches } from 'class-validator';

export class VerifyStudentConsentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 40)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/)
  policyVersion!: string;

  @IsIn(['manual_review', 'external_provider'])
  consentMethod!: 'manual_review' | 'external_provider';

  /**
   * Opaque identifier to a separately secured evidence record, never a document or personal detail.
   */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(8, 160)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{7,159}$/)
  evidenceReference!: string;
}
