import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { CreateAudioUploadIntentDto } from './dto/create-audio-upload-intent.dto';
import { AudioStorageService } from './audio-storage.service';

@Controller('recitations/audio')
@RequirePlatformRoles('student','teacher')
export class AudioStorageController {
  constructor(private readonly audio: AudioStorageService) {}

  @Post('upload-intents')
  @RequirePlatformRoles('student')
  createUploadIntent(@CurrentAuth() auth: AuthContext, @Body() input: CreateAudioUploadIntentDto) {
    return this.audio.createUploadIntent(auth.subject,input);
  }

  @Post(':assetId/complete')
  @RequirePlatformRoles('student')
  complete(@CurrentAuth() auth: AuthContext, @Param('assetId',new ParseUUIDPipe()) assetId: string) {
    return this.audio.completeUpload(auth.subject,assetId);
  }

  @Get(':assetId/playback')
  createPlaybackUrl(@CurrentAuth() auth: AuthContext, @Param('assetId',new ParseUUIDPipe()) assetId: string) {
    return this.audio.createPlaybackUrl(auth.subject,assetId);
  }

  @Delete(':assetId')
  @RequirePlatformRoles('student')
  deleteOwn(@CurrentAuth() auth: AuthContext, @Param('assetId',new ParseUUIDPipe()) assetId: string) {
    return this.audio.deleteOwnRecording(auth.subject,assetId);
  }
}
