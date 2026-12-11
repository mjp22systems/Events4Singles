import { SignIn } from "@clerk/nextjs";

export default function AdminLoginPage() {
  return (
    <div className="admin-login-page">
      <div className="admin-login-box">
        <div className="admin-login-logo">
          <div className="admin-sidebar__logo-mark">e4s</div>
          <div className="admin-sidebar__logo-text">
            <span className="admin-sidebar__logo-name">Events4Singles</span>
            <span className="admin-sidebar__logo-sub">Admin</span>
          </div>
        </div>
        <h1 className="admin-login-title">Sign in</h1>
        <p className="admin-login-sub">Admin access only</p>
        <SignIn routing="hash" fallbackRedirectUrl="/admin/dashboard" />
      </div>
    </div>
  );
}
