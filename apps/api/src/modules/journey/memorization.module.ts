import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { MemorizationService } from './memorization.service';
import { TeacherMemorizationController } from './teacher-memorization.controller';
@Module({ imports: [DatabaseModule], controllers: [TeacherMemorizationController], providers: [MemorizationService], exports: [MemorizationService] })
export class MemorizationModule {}
