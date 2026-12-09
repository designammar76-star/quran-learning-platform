import { Body, Controller, Post } from '@nestjs/common';
import { AllowSupabaseIdentity } from '../auth/platform-access.decorator';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { CreatePlatformAccountDto } from './create-platform-account.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @AllowSupabaseIdentity()
  @Post()
  createAccount(
    @CurrentAuth() auth: AuthContext,
    @Body() input: CreatePlatformAccountDto,
  ) {
    return this.onboarding.createAccount(auth.subject, input);
  }
}
