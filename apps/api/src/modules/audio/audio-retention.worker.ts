import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AudioStorageService } from './audio-storage.service';

@Injectable()
export class AudioRetentionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AudioRetentionWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly audio: AudioStorageService) {}

  onModuleInit() {
    const retentionDays = Number(process.env.AUDIO_RETENTION_DAYS);
    const auditRetentionDays = Number(process.env.AUDIO_AUDIT_RETENTION_DAYS);
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || !Number.isInteger(auditRetentionDays) || auditRetentionDays < 1) return;
    const required = [
      process.env.AUDIO_STORAGE_ENDPOINT,
      process.env.AUDIO_STORAGE_BUCKET,
      process.env.AUDIO_STORAGE_ACCESS_KEY_ID,
      process.env.AUDIO_STORAGE_SECRET_ACCESS_KEY,
      process.env.WORKER_DATABASE_URL,
      process.env.AUDIO_RETENTION_DAYS,
      process.env.AUDIO_AUDIT_RETENTION_DAYS,
    ];
    if (required.some(value => !value?.trim())) {
      this.logger.warn('Audio retention worker remains stopped because its isolated worker database or private storage configuration is incomplete.');
      return;
    }
    const raw = Number(process.env.AUDIO_RETENTION_PURGE_INTERVAL_MS ?? 21600000);
    const interval = Number.isInteger(raw) && raw >= 60000 && raw <= 86400000 ? raw : 21600000;
    this.timer = setInterval(() => {
      void this.audio.purgeExpired(100).catch(() => this.logger.error('Private audio retention cleanup failed; expired objects will be retried.'));
    }, interval);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
