import { Controller, Get } from '@nestjs/common';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { QuranService } from './quran.service';

@Controller('quran')
@RequirePlatformRoles('student', 'teacher')
export class QuranController {
  constructor(private readonly quran: QuranService) {}

  @Get('surahs')
  listSurahs() {
    return this.quran.listSurahs();
  }
}
