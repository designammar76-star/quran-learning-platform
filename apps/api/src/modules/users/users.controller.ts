import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { AllowSupabaseIdentity } from '../auth/platform-access.decorator';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { UsersService } from './users.service';

@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @AllowSupabaseIdentity()
  @Get()
  getCurrentAccount(@CurrentAuth() auth: AuthContext) {
    if (!auth?.subject) throw new UnauthorizedException('A verified identity is required.');
    return this.users.getCurrentAccount(auth.subject);
  }
}
