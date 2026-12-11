import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsString, Max, Min, ValidateNested, Length } from 'class-validator';

class TalentReviewScoresDto {
  @IsInt() @Min(0) @Max(100)
  accuracy!: number;

  @IsInt() @Min(0) @Max(100)
  clarity!: number;

  @IsInt() @Min(0) @Max(100)
  performance!: number;

  @IsInt() @Min(0) @Max(100)
  etiquette!: number;
}

class TalentReviewGatesDto {
  @IsIn(['pass', 'fail'])
  makharij!: 'pass' | 'fail';

  @IsIn(['pass', 'fail'])
  tajweed!: 'pass' | 'fail';
}

export class SubmitTalentReviewAssessmentDto {
  @Type(() => TalentReviewScoresDto)
  @ValidateNested()
  scores!: TalentReviewScoresDto;

  @Type(() => TalentReviewGatesDto)
  @ValidateNested()
  gates!: TalentReviewGatesDto;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 2000)
  feedback!: string;

  @IsIn(['technically_approved', 'needs_resubmission', 'technically_rejected'])
  decision!: 'technically_approved' | 'needs_resubmission' | 'technically_rejected';

  @IsInt()
  @Min(1)
  expectedVersion!: number;
}
