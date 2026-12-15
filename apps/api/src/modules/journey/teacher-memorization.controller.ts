import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { ReviewMemorizationAttemptDto } from './dto/review-memorization-attempt.dto';
import { MemorizationService } from './memorization.service';
@Controller('teacher/memorization-attempts')
@RequirePlatformRoles('teacher')
export class TeacherMemorizationController {
  constructor(private readonly memorization: MemorizationService) {}
  @Get()
  list(@CurrentAuth() auth: AuthContext) { return this.memorization.listAssignedAttempts(auth.subject); }
  @Post(':attemptId/review')
  review(@CurrentAuth() auth: AuthContext, @Param('attemptId', new ParseUUIDPipe()) attemptId: string, @Body() input: ReviewMemorizationAttemptDto) {
    return this.memorization.reviewAttempt(auth.subject, attemptId, input.expectedVersion, input.decision, input.feedback);
  }
}
