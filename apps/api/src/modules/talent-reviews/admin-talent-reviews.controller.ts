import { Controller, DefaultValuePipe, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Body } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { AssignTalentReviewDto } from './dto/assign-talent-review.dto';
import { TalentReviewsService } from './talent-reviews.service';

@Controller('admin/talent-reviews')
@RequirePlatformRoles('admin')
export class AdminTalentReviewsController {
  constructor(private readonly talentReviews: TalentReviewsService) {}

  @Get('queue')
  listQueue(
    @CurrentAuth() auth: AuthContext,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.talentReviews.listUnassignedRequests(auth.subject, limit);
  }

  @Get('teachers')
  listVerifiedTeachers(@CurrentAuth() auth: AuthContext) {
    return this.talentReviews.listVerifiedTeachers(auth.subject);
  }

  @Get('assigned')
  listAssignedRequests(@CurrentAuth() auth: AuthContext) {
    return this.talentReviews.listAdminAssignedRequests(auth.subject);
  }

  @Get(':requestId/events')
  listRequestEvents(@CurrentAuth() auth: AuthContext, @Param('requestId', new ParseUUIDPipe()) requestId: string) {
    return this.talentReviews.listRequestEvents(auth.subject, requestId);
  }

  @Post(':requestId/reassign')
  reassign(@CurrentAuth() auth: AuthContext, @Param('requestId', new ParseUUIDPipe()) requestId: string, @Body() input: AssignTalentReviewDto) {
    return this.talentReviews.reassignRequest(auth.subject, requestId, input.teacherId, input.expectedVersion);
  }
  @Post(':requestId/assign')
  assign(
    @CurrentAuth() auth: AuthContext,
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: AssignTalentReviewDto,
  ) {
    return this.talentReviews.assignRequest(auth.subject, requestId, input.teacherId, input.expectedVersion);
  }
}
