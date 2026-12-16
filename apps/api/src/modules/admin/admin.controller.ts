import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { AdminService } from './admin.service';
import { VerifyStudentConsentDto } from './dto/verify-student-consent.dto';
import { ReviewTeacherDto } from './dto/review-teacher.dto';

@Controller('admin')
@RequirePlatformRoles('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}


  @Get('account-reviews')
  listPendingReviews(
    @CurrentAuth() auth: AuthContext,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.admin.listPendingReviews(auth.subject, limit);
  }

  @Post('students/:studentId/guardian-consent')
  verifyStudentConsent(
    @CurrentAuth() auth: AuthContext,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Body() input: VerifyStudentConsentDto,
  ) {
    return this.admin.verifyStudentConsent(auth.subject, studentId, input);
  }

  @Post('teachers/:teacherId/review')
  reviewTeacher(
    @CurrentAuth() auth: AuthContext,
    @Param('teacherId', new ParseUUIDPipe()) teacherId: string,
    @Body() input: ReviewTeacherDto,
  ) {
    return this.admin.reviewTeacher(auth.subject, teacherId, input);
  }
}
