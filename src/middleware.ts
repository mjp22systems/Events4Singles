import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isUnauthenticatedAdminSmokeMode } from "@/lib/admin-smoke-mode";

async function handleRedirects(req: NextRequest): Promise<NextResponse> {
  const { pathname } = new URL(req.url);

  const isInternal =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    /\.(css|js|mjs|png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot|otf|map|txt|xml|json)$/i.test(pathname);

  if (!isInternal) {
    try {
      const { env } = await getCloudflareContext({ async: true });
      if (env.DB) {
        const redir = await env.DB
          .prepare("SELECT to_path FROM redirects WHERE from_path = ?")
          .bind(pathname)
          .first<{ to_path: string }>();
        if (redir) {
          return NextResponse.redirect(new URL(redir.to_path, req.url), 301);
        }
      }
    } catch {
      // CF context unavailable in local dev without wrangler — skip
    }
  }

  return NextResponse.next();
}

const clerkProtectedMiddleware = clerkMiddleware(async (_auth, req) => handleRedirects(req));

// Keep the legacy middleware convention until @opennextjs/cloudflare supports
// Next 16 proxy.ts packaging. proxy.ts builds locally but fails Cloudflare deploy.
export default function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = new URL(req.url);
  if (
    isUnauthenticatedAdminSmokeMode() &&
    (pathname.startsWith("/admin") || pathname.startsWith("/api/admin"))
  ) {
    return handleRedirects(req);
  }

  if (
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api/portal") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin")
  ) {
    return clerkProtectedMiddleware(req, event);
  }
  return handleRedirects(req);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:woff2|css|js|png|svg|jpg|jpeg|gif|ico|webp|txt|xml|json)$).*)",
  ],
};
