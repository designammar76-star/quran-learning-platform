import { Controller, Get } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { QuranService } from './quran.service';

@Controller('quran')
@RequirePlatformRoles('student', 'teacher')
export class QuranController {
  constructor(private readonly quran: QuranService) {}

  @Get('surahs')
  listSurahs(@CurrentAuth() auth: AuthContext) {
    return this.quran.listSurahs(auth.subject);
  }
}
