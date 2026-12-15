import { IsUUID } from 'class-validator';
export class SubmitMemorizationAttemptDto {
  @IsUUID()
  idempotencyKey!: string;
}
