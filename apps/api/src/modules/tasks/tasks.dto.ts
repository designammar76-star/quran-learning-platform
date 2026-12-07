import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';

export type TextTaskType = 'reading' | 'review';
export type TaskReviewStatus = 'passed' | 'needs_revision' | 'rejected';

export class CreateTaskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 160)
  @Matches(/^[^\u0000-\u001f\u007f]+$/u)
  title!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 4000)
  @Matches(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u)
  instructions!: string;

  @IsIn(['reading', 'review'])
  taskType!: TextTaskType;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  studentIds?: string[];
}

export class SubmitTaskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 4000)
  @Matches(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u)
  submissionText!: string;
}

export class ReviewTaskSubmissionDto {
  @IsIn(['passed', 'needs_revision', 'rejected'])
  status!: TaskReviewStatus;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 2000)
  @Matches(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u)
  feedback?: string;
}
