import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { Public } from '../auth/public.decorator';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  // Liveness only: confirms that the NestJS process is responding.
  @Public()
  @Get()
  check(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'quran-learning-api',
      timestamp: new Date().toISOString(),
    };
  }

  // Readiness: verifies database connectivity and required identity-provider configuration.
  @Public()
  @Get('ready')
  async readiness(): Promise<{
    status: string;
    service: string;
    checks: { database: string; authentication: string };
    timestamp: string;
  }> {
    await this.database.query('SELECT 1');

    const authenticationConfigured = Boolean(
      process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim(),
    );
    if (!authenticationConfigured) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_NOT_READY',
        message: 'The platform is not ready to accept authenticated requests.',
      });
    }

    return {
      status: 'ready',
      service: 'quran-learning-api',
      checks: {
        database: 'ok',
        authentication: 'configured',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
