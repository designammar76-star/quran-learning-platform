/**
 * Allows only the isolated student mock preview route in development builds.
 * This helper is deliberately independent from authentication and server roles.
 */
export function isDevelopmentPreviewRoute(
  isDevelopmentBuild: boolean,
  routePath: string,
): boolean {
  return isDevelopmentBuild && routePath === 'preview/student';
}
