import { currentUser } from "@clerk/nextjs/server";
import { getAdminAccountByClerkUserId, type AdminAccountProfile } from "@/lib/admin-db";
import { isUnauthenticatedAdminSmokeMode } from "@/lib/admin-smoke-mode";

export async function getClerkAdminContext(): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof currentUser>>>;
  account: AdminAccountProfile;
} | null> {
  if (isUnauthenticatedAdminSmokeMode()) return null;

  const user = await currentUser();
  if (!user) return null;
  const account = await getAdminAccountByClerkUserId(user.id);
  if (!account) return null;
  return { user, account };
}

export function hasRequiredAdminMfa(user: NonNullable<Awaited<ReturnType<typeof currentUser>>>) {
  return user.totpEnabled && user.backupCodeEnabled;
}

export async function hasAdminConsoleAccess() {
  const admin = await getClerkAdminContext();
  return Boolean(admin && hasRequiredAdminMfa(admin.user));
}
