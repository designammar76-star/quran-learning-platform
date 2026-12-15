import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
export class CreateAudioUploadIntentDto {
  @IsIn(['memorization','talent_review'])
  purpose!: 'memorization' | 'talent_review';

  @IsString()
  @IsIn(['audio/mpeg','audio/mp4','audio/wav','audio/webm','audio/aac'])
  mimeType!: string;

  @IsInt() @Min(1024) @Max(26214400)
  sizeBytes!: number;

  @IsOptional() @IsInt() @Min(1) @Max(114)
  stageNumber?: number;

  @IsOptional() @IsUUID()
  talentReviewRequestId?: string;
}
