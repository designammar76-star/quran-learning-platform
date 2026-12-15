import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { JourneyController } from './journey.controller';
import { JourneyService } from './journey.service';
import { MemorizationModule } from './memorization.module';
import { MemorizationService } from './memorization.service';
@Module({
  imports: [DatabaseModule, MemorizationModule],
  controllers: [JourneyController],
  providers: [JourneyService, MemorizationService],
  exports: [JourneyService],
})
export class JourneyModule {}
