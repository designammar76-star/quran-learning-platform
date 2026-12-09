import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator';
import type { AuthenticatedRequest } from './auth-context';

interface SupabaseAuthUser {
  id?: unknown;
  email_confirmed_at?: unknown;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization ?? '';
    const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authorization);

    if (!bearerMatch || bearerMatch[1].length > 8192) {
      throw new UnauthorizedException('A valid access token is required.');
    }

    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

    if (!supabaseUrl || !publishableKey) {
      throw new ServiceUnavailableException('Authentication provider is not configured.');
    }

    let authEndpoint: URL;
    try {
      const baseUrl = new URL(supabaseUrl);
      const localDevelopment =
        process.env.NODE_ENV !== 'production' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);

      if (
        baseUrl.username ||
        baseUrl.password ||
        baseUrl.search ||
        baseUrl.hash ||
        (baseUrl.protocol !== 'https:' && !localDevelopment)
      ) {
        throw new Error('Invalid Supabase URL configuration.');
      }
      authEndpoint = new URL('/auth/v1/user', baseUrl);
    } catch {
      throw new ServiceUnavailableException('Authentication provider configuration is invalid.');
    }

    let response: Response;
    try {
      response = await fetch(authEndpoint, {
        method: 'GET',
        redirect: 'error',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${bearerMatch[1]}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException('Authentication provider is temporarily unavailable.');
    }

    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedException('The access token is invalid or expired.');
    }
    if (!response.ok) {
      throw new ServiceUnavailableException('Authentication provider is temporarily unavailable.');
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new ServiceUnavailableException('Authentication provider returned an invalid response.');
    }

    let user: SupabaseAuthUser | null;
    try {
      user = (await response.json()) as SupabaseAuthUser | null;
    } catch {
      throw new ServiceUnavailableException('Authentication provider returned an invalid response.');
    }

    if (
      !user ||
      typeof user !== 'object' ||
      typeof user.id !== 'string' ||
      !UUID_PATTERN.test(user.id)
    ) {
      throw new UnauthorizedException('The access token has no valid subject.');
    }

    if (
      typeof user.email_confirmed_at !== 'string' ||
      !Number.isFinite(Date.parse(user.email_confirmed_at))
    ) {
      throw new UnauthorizedException('The email address must be verified before platform access.');
    }

    // This is an external identity only. Platform roles and permissions must
    // come from the platform database in a separate authorization layer.
    request.auth = { subject: user.id };
    return true;
  }
}
