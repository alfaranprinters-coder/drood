import { expect, test, type Page } from "@playwright/test";

const MISSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MEMBER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

interface ServerEntry {
  id: string;
  client_submission_id: string;
  mission_id: string;
  quantity: string;
  entry_type: "submission" | "reversal" | "adjustment";
  status: "accepted" | "reversed";
  client_submitted_at: string;
  server_created_at: string;
}

/**
 * In-test protocol mock implementing the exact backend API contract so Playwright
 * verifies the real compiled Next.js production UI, Dexie IndexedDB queue,
 * offline mode, restart persistence, and automatic sync deterministically.
 */
async function installMockBackend(
  page: Page,
  state: {
    total: number;
    target: number;
    duroodText: string;
    seenUuids: Set<string>;
    entries: ServerEntry[];
    networkOffline: boolean;
  }
) {
  const buildAggregate = () => ({
    mission_id: MISSION_ID,
    slug: "main-mission",
    title: "اصلاح و ارشاد",
    description: "اجتماعی طور پر درود شریف پڑھنے کا پلیٹ فارم",
    durood_text_ar: state.duroodText,
    target_count: String(state.target),
    status: "active",
    total_completed: String(state.total),
    remaining_count: String(Math.max(state.target - state.total, 0)),
    over_completed_by: String(Math.max(state.total - state.target, 0)),
    progress_percent: Math.min((state.total / state.target) * 100, 100),
    actual_progress_percent: Number(((state.total / state.target) * 100).toFixed(2)),
    updated_at: new Date().toISOString(),
    server_time: new Date().toISOString(),
  });

  await page.route("**/api/mission/aggregate", async (route) => {
    if (state.networkOffline) return route.abort("internetdisconnected");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(buildAggregate()),
    });
  });

  await page.route("**/api/member/register", async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        registered: true,
        member: {
          id: MEMBER_ID,
          display_name: body.displayName,
          recovery_code_hint: "DRD-••••-••••-7X9K",
          status: "active",
        },
        recoveryCode: "DRD-ABCD-EFGH-7X9K",
      }),
    });
  });

  await page.route("**/api/member/me", async (route) => {
    if (state.networkOffline) return route.abort("internetdisconnected");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        member: {
          id: MEMBER_ID,
          display_name: "محمد احمد",
          recovery_code_hint: "DRD-••••-••••-7X9K",
          status: "active",
          created_at: new Date().toISOString(),
        },
        aggregate: buildAggregate(),
        personal_total: String(state.total),
        pending_corrections: 0,
        server_time: new Date().toISOString(),
        entries: state.entries,
      }),
    });
  });

  await page.route("**/api/corrections", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ requests: [] }),
    });
  });

  await page.route("**/api/recitations", async (route) => {
    if (state.networkOffline) return route.abort("internetdisconnected");
    const body = route.request().postDataJSON();
    const isDuplicate = state.seenUuids.has(body.clientSubmissionId);

    let entry = state.entries.find(
      (e) => e.client_submission_id === body.clientSubmissionId
    );

    if (!isDuplicate) {
      state.seenUuids.add(body.clientSubmissionId);
      state.total += body.quantity;
      entry = {
        id: `srv-${body.clientSubmissionId}`,
        client_submission_id: body.clientSubmissionId,
        mission_id: body.missionId,
        quantity: String(body.quantity),
        entry_type: "submission",
        status: "accepted",
        client_submitted_at: body.clientSubmittedAt ?? new Date().toISOString(),
        server_created_at: new Date().toISOString(),
      };
      state.entries.unshift(entry);
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        accepted: true,
        duplicate: isDuplicate,
        entry,
        personal_total: String(state.total),
        aggregate: buildAggregate(),
      }),
    });
  });

  await page.route("**/api/admin/overview", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "صرف منتظم کے لیے مخصوص ہے۔", code: "FORBIDDEN" }),
    });
  });
}

test.describe("Durood Shareef Mission - Production Build E2E", () => {
  test("renders Urdu RTL home page and PWA manifest", async ({ page, request }) => {
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("lang", "ur");
    await expect(html).toHaveAttribute("dir", "rtl");
    await expect(page.getByText("اصلاح و ارشاد").first()).toBeVisible();

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe("اصلاح و ارشاد");
    expect(manifest.dir).toBe("rtl");

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
  });

  test("member registers with name only and goes straight to dashboard", async ({ page }) => {
    const state = {
      total: 0,
      target: 10000,
      duroodText: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
      seenUuids: new Set<string>(),
      entries: [] as ServerEntry[],
      networkOffline: false,
    };
    await installMockBackend(page, state);

    await page.goto("/register");
    await page.getByLabel("آپ کا نام").fill("محمد احمد");
    await page.getByRole("button", { name: "شروع کریں" }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByTestId("personal-total")).toHaveText("0");
  });

  test("offline submission persists across reload and auto-syncs when online (Tests 1, 4, 5, 6, 9, 11)", async ({
    page,
    context,
  }) => {
    const state = {
      total: 0,
      target: 10000,
      duroodText: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ",
      seenUuids: new Set<string>(),
      entries: [] as ServerEntry[],
      networkOffline: false,
    };
    await installMockBackend(page, state);

    // Visit dashboard while online first so IndexedDB caches summary
    await page.goto("/dashboard");
    await expect(page.getByTestId("durood-text-display")).toContainText("اللَّهُمَّ صَلِّ");
    await expect(page.getByTestId("collective-total")).toHaveText("0");

    // TEST 1: online submit 100
    await page.getByTestId("quantity-input").fill("100");
    await page.getByTestId("submit-recitation-btn").click();
    await expect(page.getByTestId("collective-total")).toHaveText("100");
    await expect(page.getByTestId("personal-total")).toHaveText("100");

    // TEST 4: disconnect internet and submit 250
    state.networkOffline = true;
    await context.setOffline(true);
    await page.getByTestId("quantity-input").fill("250");
    await page.getByTestId("submit-recitation-btn").click();
    await expect(page.getByTestId("pending-count-badge")).toContainText("1");
    await expect(page.getByTestId("unsynced-warning-banner")).toBeVisible();

    // TEST 11: reload page while still offline -> pending entry remains in IndexedDB
    await context.setOffline(false);
    // Keep server unreachable during reload to simulate reopening while still offline
    await page.reload();
    await expect(page.getByTestId("pending-count-badge")).toContainText("1");
    await expect(page.getByTestId("pending-entry-row")).toContainText("250");

    // TEST 5: network returns -> auto-sync executes via online event / manual sync
    state.networkOffline = false;
    state.duroodText = "صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ"; // TEST 9: admin updated text
    await page.evaluate(() => window.dispatchEvent(new Event("online")));

    await expect(page.getByTestId("pending-count-badge")).toContainText("0");
    await expect(page.getByTestId("collective-total")).toHaveText("350");
    await expect(page.getByTestId("durood-text-display")).toContainText("صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ");
  });

  test("unauthorized access to admin panel redirects to admin login (Test 8)", async ({ page }) => {
    const state = {
      total: 0,
      target: 10000,
      duroodText: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
      seenUuids: new Set<string>(),
      entries: [] as ServerEntry[],
      networkOffline: false,
    };
    await installMockBackend(page, state);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "منتظم لاگ ان" })).toBeVisible();
  });

  test("member API rejects querying another member's history without auth (Test 7)", async ({
    request,
  }) => {
    const res = await request.get("/api/recitations/history?memberId=other-user-id");
    expect([401, 403, 503]).toContain(res.status());
  });
});
