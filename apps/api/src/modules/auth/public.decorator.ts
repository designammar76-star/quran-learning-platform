import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublicRoute';

/** Marks an endpoint as public. All endpoints are protected by default. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
