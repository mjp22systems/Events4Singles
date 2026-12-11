import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getClerkAdminContext, hasRequiredAdminMfa } from "@/lib/clerk-admin";

export const metadata: Metadata = { title: "Admin Profile" };
export const dynamic = "force-dynamic";

function formatDate(value: string | null) {
  if (!value) return "Not set";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function formatRole(value: string | null | undefined) {
  if (!value) return "Admin";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function AdminProfilePage() {
  const admin = await getClerkAdminContext();
  if (!admin) redirect("/admin/login");
  const { user, account } = admin;
  if (!hasRequiredAdminMfa(user)) redirect("/admin/security");
  const displayName = account.display_name ?? user.fullName ?? "Admin";
  const email = account.portal_email ?? account.billing_email ?? user.primaryEmailAddress?.emailAddress ?? "Not set";

  return (
    <>
      <h1 className="a-page-title">Admin Profile</h1>
      <div className="a-card a-inline-b52bebf2" >
        <div className="a-card-header">
          <span className="a-card-title">Login</span>
        </div>
        <div className="a-card-body a-inline-7b050c66" >
          <div>
            <span className="a-label">Display name</span>
            <p className="a-inline-7fdb314a" >{displayName}</p>
          </div>
          <div>
            <span className="a-label">Email</span>
            <p className="a-inline-b12c8a54" >{email}</p>
          </div>
          <div>
            <span className="a-label">Account role</span>
            <p className="a-inline-0ad5d5dc" >
              <span className="a-badge a-badge-active">
                {formatRole(account.account_role)}
              </span>
            </p>
          </div>
          <div>
            <span className="a-label">Auth model</span>
            <p className="a-inline-b12c8a54" >
              Admin console uses Clerk authentication with an authenticator app and backup codes.
            </p>
          </div>
          <div>
            <span className="a-label">Session</span>
            <p className="a-inline-0ad5d5dc" >
              <span className="a-badge a-badge-active">
                MFA enabled
              </span>
            </p>
          </div>
          <div className="admin-user-detail-readonly">
            <div><span>Clerk ID</span><code>{user.id}</code></div>
            <div><span>Account created</span><strong>{formatDate(new Date(user.createdAt).toISOString())}</strong></div>
          </div>
          <div className="admin-profile-security-link">
            <a href="/admin/security">Manage sign-in security and recovery codes</a>
          </div>
        </div>
      </div>
    </>
  );
}
