import { IsInt, Min } from 'class-validator';

export class ResubmitTalentReviewDto {
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}
