import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { QuranController } from './quran.controller';
import { QuranService } from './quran.service';

@Module({
  imports: [DatabaseModule],
  controllers: [QuranController],
  providers: [QuranService],
  exports: [QuranService],
})
export class QuranModule {}
