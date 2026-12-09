import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';

export class ReviewTeacherDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(8, 160)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{7,159}$/)
  evidenceReference?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 1000)
  @Matches(/^[^\\u0000-\\u001F\\u007F]+$/u)
  privateNotes?: string;
}
