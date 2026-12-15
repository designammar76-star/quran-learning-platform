import { IsIn, IsInt, IsString, Length, Min } from 'class-validator';
import { Transform } from 'class-transformer';
export class ReviewMemorizationAttemptDto {
  @IsInt() @Min(1)
  expectedVersion!: number;
  @IsIn(['passed','needs_revision','rejected'])
  decision!: 'passed' | 'needs_revision' | 'rejected';
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1,2000)
  feedback!: string;
}
