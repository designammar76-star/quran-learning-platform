import { Transform } from 'class-transformer';
import { IsInt, IsUUID, Min } from 'class-validator';

export class AssignTalentReviewDto {
  @IsUUID()
  teacherId!: string;

  @Transform(({ value }) => typeof value === 'number' ? value : Number(value))
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}
