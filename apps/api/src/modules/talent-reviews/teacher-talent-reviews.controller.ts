import { Controller, Get } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { TalentReviewsService } from './talent-reviews.service';

@Controller('teacher/talent-reviews')
@RequirePlatformRoles('teacher')
export class TeacherTalentReviewsController {
  constructor(private readonly talentReviews: TalentReviewsService) {}

  @Get('assigned')
  listAssigned(@CurrentAuth() auth: AuthContext) {
    return this.talentReviews.listAssignedToTeacher(auth.subject);
  }
}
