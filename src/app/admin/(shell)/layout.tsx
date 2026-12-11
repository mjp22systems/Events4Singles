import { redirect } from "next/navigation";
import { getClerkAdminContext, hasRequiredAdminMfa } from "@/lib/clerk-admin";
import SideNav from "@/components/admin/side-nav";
import Link from "next/link";
import AdminThemeToggle from "@/components/admin/theme-toggle";
import { SignOutButton } from "@clerk/nextjs";

export const dynamic = "force-dynamic";

export default async function AdminShellLayout({ children }: { children: React.ReactNode }) {
  const admin = await getClerkAdminContext();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasRequiredAdminMfa(admin.user)) redirect("/admin/security");
  const displayName = admin.account.display_name || admin.user.fullName || admin.user.primaryEmailAddress?.emailAddress || "Admin";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "A";

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar__logo">
          <div className="admin-sidebar__logo-mark">e4s</div>
          <div className="admin-sidebar__logo-text">
            <span className="admin-sidebar__logo-name">Events4Singles</span>
            <span className="admin-sidebar__logo-sub">Admin Console</span>
          </div>
        </div>
        <SideNav />
      </aside>
      <div className="admin-right">
        <header className="admin-topbar">
          <div className="admin-topbar__actions">
            <AdminThemeToggle />
            <Link href="/admin/profile" className="admin-user-chip">
              <span className="admin-user-avatar">{initials}</span>
              <span className="admin-user-chip__text">
                <span>{displayName}</span>
              </span>
            </Link>
            <SignOutButton redirectUrl="/admin/login">
              <button type="button" className="admin-topbar__sign-out">Sign out</button>
            </SignOutButton>
          </div>
        </header>
        <main className="admin-main">
          <div className="admin-content">{children}</div>
        </main>
      </div>
    </div>
  );
}
