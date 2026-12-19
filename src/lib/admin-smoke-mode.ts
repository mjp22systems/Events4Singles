/**
 * Local-only anonymous auth mode used by the deployment smoke check.
 * It never grants admin access and is disabled in production builds.
 */
export function isUnauthenticatedAdminSmokeMode(): boolean {
  return process.env.NODE_ENV === "development" &&
    process.env.E4S_ADMIN_SMOKE_MODE === "unauthenticated";
}
