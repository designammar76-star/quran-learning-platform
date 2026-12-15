import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AudioStorageController } from './audio-storage.controller';
import { AudioStorageService } from './audio-storage.service';
@Module({ imports:[DatabaseModule],controllers:[AudioStorageController],providers:[AudioStorageService] })
export class AudioStorageModule {}
