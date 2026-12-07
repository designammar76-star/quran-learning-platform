import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { AssessmentsService } from './assessments.service';

@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @RequirePlatformRoles('teacher', 'student')
  @Get('progress/:progressId/attempts')
  listProgressAttempts(
    @CurrentAuth() auth: AuthContext,
    @Param('progressId', new ParseUUIDPipe()) progressId: string,
  ) {
    return this.assessments.listProgressAttempts(auth.subject, progressId);
  }
}
