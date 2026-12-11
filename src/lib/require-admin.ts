import { NextResponse } from "next/server";
import { getClerkAdminContext, hasRequiredAdminMfa } from "@/lib/clerk-admin";

export async function requireAdmin(): Promise<NextResponse | null> {
  const admin = await getClerkAdminContext();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredAdminMfa(admin.user)) {
    return NextResponse.json({ error: "Admin multi-factor authentication is required" }, { status: 403 });
  }
  return null;
}
