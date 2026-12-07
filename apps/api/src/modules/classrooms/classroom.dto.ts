import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

export type ClassroomType = 'group' | 'individual';

export class CreateClassroomDto {
  @IsIn(['group', 'individual'])
  type!: ClassroomType;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 120)
  @Matches(/^[^\u0000-\u001F\u007F]+$/u)
  title!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 500)
  @Matches(/^[^\u0000-\u001F\u007F]+$/u)
  description?: string;
}

export class ListClassroomsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? Number(value) : value))
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  cursor?: string;
}
