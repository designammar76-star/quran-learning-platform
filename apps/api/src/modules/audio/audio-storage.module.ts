import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AudioStorageController } from './audio-storage.controller';
import { AudioStorageService } from './audio-storage.service';
import { AudioRetentionWorker } from './audio-retention.worker';
@Module({ imports:[DatabaseModule],controllers:[AudioStorageController],providers:[AudioStorageService,AudioRetentionWorker] })
export class AudioStorageModule {}
