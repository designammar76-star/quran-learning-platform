import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { AllowStudentTalentReviewRequest } from '../auth/platform-access.decorator';
import { TalentReviewsService } from './talent-reviews.service';
import { ResubmitTalentReviewDto } from './dto/resubmit-talent-review.dto';
@Controller('talent-reviews')
@AllowStudentTalentReviewRequest()
export class TalentReviewsController {
  constructor(private readonly talentReviews: TalentReviewsService) {}
  @Get('me')
  listMyRequests(@CurrentAuth() auth: AuthContext) { return this.talentReviews.listOwnRequests(auth.subject); }
  @Post()
  createRequest(@CurrentAuth() auth: AuthContext) { return this.talentReviews.createRequest(auth.subject); }
  @Post(':requestId/resubmit')
  resubmit(
    @CurrentAuth() auth: AuthContext,
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: ResubmitTalentReviewDto,
  ) {
    return this.talentReviews.resubmitRequest(auth.subject, requestId, input.expectedVersion);
  }
}
