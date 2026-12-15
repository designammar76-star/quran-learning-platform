import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { SubmitTalentReviewAssessmentDto } from './dto/submit-talent-review-assessment.dto';
import { TalentReviewsService } from './talent-reviews.service';

@Controller('teacher/talent-reviews')
@RequirePlatformRoles('teacher')
export class TeacherTalentReviewsController {
  constructor(private readonly talentReviews: TalentReviewsService) {}

  @Get('assigned')
  listAssigned(@CurrentAuth() auth: AuthContext) {
    return this.talentReviews.listAssignedToTeacher(auth.subject);
  }

  @Post(':requestId/assessment')
  submitAssessment(
    @CurrentAuth() auth: AuthContext,
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: SubmitTalentReviewAssessmentDto,
  ) {
    return this.talentReviews.submitTeacherAssessment(
      auth.subject,
      requestId,
      input.expectedVersion,
      {
        scores: input.scores,
        gates: input.gates,
        feedback: input.feedback,
        decision: input.decision,
      },
    );
  }
}
