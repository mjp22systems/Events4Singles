import { UserProfile } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getClerkAdminContext } from "@/lib/clerk-admin";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  if (!(await getClerkAdminContext())) redirect("/admin/login");

  return (
    <main className="admin-login-page">
      <section className="admin-login-box">
        <h1 className="admin-login-title">Secure admin access</h1>
        <p className="admin-login-sub">Set up an authenticator app and generate backup codes to unlock the admin console.</p>
        <Suspense fallback={<p>Loading security settings…</p>}>
          <UserProfile routing="path" path="/admin/security" />
        </Suspense>
      </section>
    </main>
  );
}
