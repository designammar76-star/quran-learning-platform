import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { SubmitMemorizationAttemptDto } from './dto/submit-memorization-attempt.dto';
import { MemorizationService } from './memorization.service';
import { JourneyService } from './journey.service';
@Controller('journey')
@RequirePlatformRoles('student')
export class JourneyController {
  constructor(private readonly journey: JourneyService, private readonly memorization: MemorizationService) {}
  @Get('me')
  listMine(@CurrentAuth() auth: AuthContext) { return this.journey.listMine(auth.subject); }
  @Post('stages/:stageNumber/start')
  startStage(@CurrentAuth() auth: AuthContext, @Param('stageNumber', ParseIntPipe) stageNumber: number) {
    return this.journey.startStage(auth.subject, stageNumber);
  }
  @Post('stages/:stageNumber/attempts')
  submitLiveAttempt(@CurrentAuth() auth: AuthContext, @Param('stageNumber', ParseIntPipe) stageNumber: number, @Body() input: SubmitMemorizationAttemptDto) {
    return this.memorization.submitLiveAttempt(auth.subject, stageNumber, input.idempotencyKey);
  }
}
