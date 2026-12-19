import { expect, test } from "@playwright/test";
const ADMIN_STORAGE_STATE = process.env.E2E_ADMIN_STORAGE_STATE;

test.describe("Admin access protection", () => {
  test("anonymous admin pages redirect to sign-in", async ({ request }) => {
    for (const path of ["/admin/dashboard", "/admin/users"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), `${path} should redirect`).toBe(307);
      expect(new URL(response.headers().location, "http://localhost").pathname).toBe("/admin/login");
    }
  });

  test("anonymous admin API requests are rejected", async ({ request }) => {
    const response = await request.get("/admin/api/settings");
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ error: "Unauthorized" });
  });
});

const ADMIN_ROUTES = [
  { path: "/admin/dashboard", heading: "Dashboard" },
  { path: "/admin/activity", heading: "Activity Log" },
  { path: "/admin/business-requests", heading: "Business Requests" },
  { path: "/admin/users", heading: "Users" },
  { path: "/admin/businesses", heading: "Businesses" },
  { path: "/admin/listings", heading: "Listings" },
  { path: "/admin/events", heading: "Events" },
  { path: "/admin/banners", heading: "Banners" },
  { path: "/admin/categories", heading: "Categories" },
  { path: "/admin/cities", heading: "Cities" },
  { path: "/admin/integrations", heading: "Integrations" },
  { path: "/admin/payments", heading: "Payments" },
  { path: "/admin/seo", heading: "Redirects" },
  { path: "/admin/analytics", heading: "Analytics" },
  { path: "/admin/tools", heading: "Listing Review" },
  { path: "/admin/settings", heading: "Settings" },
  { path: "/admin/profile", heading: "Admin Profile" },
];

test.describe("Admin console smoke", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(45_000);
  test.skip(!ADMIN_STORAGE_STATE, "Set E2E_ADMIN_STORAGE_STATE to run authenticated admin UI smoke checks.");
  test.use({ storageState: ADMIN_STORAGE_STATE ?? { cookies: [], origins: [] } });

  for (const route of ADMIN_ROUTES) {
    test(`${route.path} loads`, async ({ page }) => {
      const response = await page.goto(route.path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      expect(response?.status(), `${route.path} should not error`).toBeLessThan(400);
      await expect(page.locator("h1").first()).toContainText(route.heading, { timeout: 10000 });
      await expect(page.locator("body")).not.toContainText(/Application error|Internal Server Error|Unhandled Runtime Error/i);
    });
  }

  test("customer nav order stays consistent", async ({ page }) => {
    await page.goto("/admin/users", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await expect(page.locator("h1").first()).toContainText("Users", { timeout: 10000 });
    await expect(page.locator(".admin-sidebar__logo-sub")).toContainText("Admin Console");
    await expect(page.locator(".admin-topbar")).not.toContainText("Admin Console");
    await expect(page.locator(".admin-user-chip")).toBeVisible();
    await expect(page.locator("th", { hasText: "Presence" })).toBeVisible();
    const labels = await page.locator(".admin-nav-item").evaluateAll((items) =>
      items.map((item) => item.textContent?.trim()).filter(Boolean)
    );

    const expectedOrder = ["Users", "Businesses", "Requests", "Listings", "Listing Review", "Events", "Banners"];
    const positions = expectedOrder.map((label) => labels.indexOf(label));
    expect(positions.every((position) => position >= 0)).toBeTruthy();
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  test("add modals open on data pages", async ({ page }) => {
    const addModals = [
      { path: "/admin/users?add=1", text: "Add user" },
      { path: "/admin/businesses?add=1", text: "Add business" },
      { path: "/admin/listings?add=1", text: "Add listing" },
      { path: "/admin/events?add=1", text: "Add event" },
      { path: "/admin/banners?add=1", text: "Add banner" },
      { path: "/admin/categories?add=1", text: "Add category" },
      { path: "/admin/cities?add=1", text: "Add city" },
    ];

    for (const modal of addModals) {
      await page.goto(modal.path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await expect(page.locator(".admin-modal__title", { hasText: modal.text }).first()).toBeVisible({ timeout: 10_000 });
      await expect(page.locator(".admin-modal").first()).toBeVisible();
    }
  });

  test("admin theme choice persists across pages", async ({ page }) => {
    await page.goto("/admin/users", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.evaluate(() => window.localStorage.setItem("e4s-admin-theme", "light"));
    await page.goto("/admin/businesses", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await expect(page.locator("html")).toHaveAttribute("data-admin-theme", "light");
  });

  test("admin bulk controls are wired to real actions", async ({ page }) => {
    test.setTimeout(90_000);

    const bulkPages = [
      "/admin/business-requests",
      "/admin/users",
      "/admin/businesses",
      "/admin/listings",
      "/admin/tools",
      "/admin/events",
      "/admin/banners",
      "/admin/integrations",
      "/admin/categories",
      "/admin/cities",
    ];

    for (const path of bulkPages) {
      await page.goto(path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
      await expect(page.locator("script").filter({ hasText: "bulk-check" })).toHaveCount(0);

      const selectAll = page.locator("#bulk-select-all");
      const rowChecks = page.locator(".bulk-check");
      await expect(page.locator('[data-admin-bulk-select-ready="true"]')).toBeAttached();
      await expect(selectAll).toBeVisible();

      if (await rowChecks.count()) {
        await selectAll.click();
        await expect(selectAll).toBeChecked();
        await expect(rowChecks.first()).toBeChecked();
      }
    }
  });

  test("admin table content is centered", async ({ page }) => {
    await page.goto("/admin/listings", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await expect(page.locator(".a-table th").first()).toBeVisible();

    const headerAlign = await page.locator(".a-table th").first().evaluate((el) => getComputedStyle(el).textAlign);
    const cellAlign = await page.locator(".a-table td").first().evaluate((el) => getComputedStyle(el).textAlign);

    expect(headerAlign).toBe("center");
    expect(cellAlign).toBe("center");
  });

  test("admin tables stay inside the viewport", async ({ page }) => {
    const paths = [
      "/admin/users",
      "/admin/businesses",
      "/admin/listings",
      "/admin/events",
      "/admin/banners",
      "/admin/integrations",
      "/admin/categories",
      "/admin/cities",
    ];

    for (const path of paths) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await expect(page.locator(".a-table-wrap").first()).toBeVisible({ timeout: 10_000 });

      const hasPageOverflow = await page.evaluate(() =>
        document.documentElement.scrollWidth > document.documentElement.clientWidth
      );

      expect(hasPageOverflow, `${path} should not create page-level horizontal overflow`).toBeFalsy();
    }
  });

  test("taxonomy bulk menus only show supported actions", async ({ page }) => {
    for (const path of ["/admin/categories", "/admin/cities"]) {
      await page.goto(path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      const options = await page.locator('select[name="action"] option').evaluateAll((items) =>
        items.map((item) => item.textContent?.trim())
      );

      expect(options).toContain("Delete");
      expect(options).not.toContain("Approve");
      expect(options).not.toContain("Reject");
    }
  });
});
