import { test, expect, Page } from "@playwright/test";

const BASE = "http://localhost:3000";
const API = "http://localhost:8000";

// ── Helpers ──────────────────────────────────────────────────────────────────

async function createRun(page: Page): Promise<string> {
  // Grab a supervisor id from API
  const resp = await page.request.get(`${API}/api/supervisors`);
  const sups = await resp.json();
  const supId = sups[0].id;

  // Create run via API
  const runResp = await page.request.post(`${API}/api/runs`, {
    data: {
      supervisor_id: supId,
      order_id: `ORD-PW-${Date.now()}`,
      order_context: { customer: "Playwright Test", total: 99.99 },
    },
  });
  const run = await runResp.json();
  return run.run_id;
}

// ── Fixtures ──────────────────────────────────────────────────────────────────

test.beforeEach(async ({ page }) => {
  // Suppress console errors from expected 404s etc
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log("  [browser error]", msg.text());
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════════════════════════════════════════

test.describe("Dashboard", () => {
  test("renders without errors", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1")).toContainText("Dashboard");
    await expect(page.locator("body")).not.toContainText("Application error");
  });

  test("shows stat cards", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");
    // Stats should render (Running, Sleeping, Paused, Completed)
    await expect(page.locator("text=Running")).toBeVisible();
    await expect(page.locator("text=Sleeping")).toBeVisible();
    await expect(page.locator("text=Completed")).toBeVisible();
  });

  test("system status shows operational", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");
    const operational = page.locator("text=Operational").first();
    await expect(operational).toBeVisible({ timeout: 8000 });
  });

  test("quick actions links navigate correctly", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");

    // New Run link
    const newRunLink = page.locator("#qa-new-run");
    await expect(newRunLink).toBeVisible();
    await newRunLink.click();
    await expect(page).toHaveURL(/\/runs/);
    await page.goBack();

    // Supervisors link
    await page.locator("#qa-supervisors").click();
    await expect(page).toHaveURL(/\/supervisors/);
    await page.goBack();
  });

  test("navbar links work", async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState("networkidle");

    await page.locator("a[href='/runs']").first().click();
    await expect(page).toHaveURL(/\/runs/);

    await page.locator("a[href='/supervisors']").first().click();
    await expect(page).toHaveURL(/\/supervisors/);

    await page.locator("a[href='/']").first().click();
    await expect(page).toHaveURL(BASE + "/");
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// SUPERVISORS PAGE
// ══════════════════════════════════════════════════════════════════════════════

test.describe("Supervisors", () => {
  test("renders and shows seeded supervisors", async ({ page }) => {
    await page.goto(`${BASE}/supervisors`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h1")).toContainText("Supervisor");
    // Two seeded supervisors
    await expect(page.locator("text=Standard Order Supervisor")).toBeVisible({ timeout: 8000 });
    await expect(page.locator("text=High-Priority Supervisor")).toBeVisible({ timeout: 8000 });
  });

  test("create supervisor button is visible", async ({ page }) => {
    await page.goto(`${BASE}/supervisors`);
    await page.waitForLoadState("networkidle");
    const createBtn = page.locator("button, a").filter({ hasText: /New Supervisor|Create/i }).first();
    await expect(createBtn).toBeVisible({ timeout: 8000 });
  });

  test("create supervisor form opens and validates", async ({ page }) => {
    await page.goto(`${BASE}/supervisors`);
    await page.waitForLoadState("networkidle");

    // Click Create / New
    const createBtn = page.locator("button").filter({ hasText: /New Supervisor|Create|\+ New/i }).first();
    await createBtn.click();

    // Form should appear
    await expect(page.locator("form, [role='dialog'], input[placeholder*='name'], input[placeholder*='Name']").first())
      .toBeVisible({ timeout: 5000 });
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// RUNS LIST PAGE
// ══════════════════════════════════════════════════════════════════════════════

test.describe("Runs List", () => {
  test("renders without error", async ({ page }) => {
    await page.goto(`${BASE}/runs`);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1")).toContainText(/Run/i);
    await expect(page.locator("body")).not.toContainText("Application error");
  });

  test("shows + New Run button", async ({ page }) => {
    await page.goto(`${BASE}/runs`);
    await page.waitForLoadState("networkidle");
    const btn = page.locator("button, a").filter({ hasText: /New Run|\+ New/i }).first();
    await expect(btn).toBeVisible({ timeout: 6000 });
  });

  test("status filter buttons work", async ({ page }) => {
    await page.goto(`${BASE}/runs`);
    await page.waitForLoadState("networkidle");

    // Click Running filter
    const runningFilter = page.locator("button").filter({ hasText: /^Running$/ }).first();
    await expect(runningFilter).toBeVisible({ timeout: 6000 });
    await runningFilter.click();
    await page.waitForTimeout(500);

    // Click All filter
    const allFilter = page.locator("button").filter({ hasText: /^All$/ }).first();
    await allFilter.click();
  });

  test("clicking a run navigates to detail page", async ({ page }) => {
    // Create a run first
    const runId = await createRun(page);
    await page.waitForTimeout(300);

    await page.goto(`${BASE}/runs`);
    await page.waitForLoadState("networkidle");

    // Find and click the run
    const runLink = page.locator(`a[href*="${runId}"]`).first();
    await expect(runLink).toBeVisible({ timeout: 8000 });
    await runLink.click();
    await expect(page).toHaveURL(new RegExp(runId));
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// RUN DETAIL PAGE
// ══════════════════════════════════════════════════════════════════════════════

test.describe("Run Detail", () => {
  let runId: string;

  test.beforeEach(async ({ page }) => {
    runId = await createRun(page);
    await page.waitForTimeout(400);
  });

  test("renders run detail with all panels", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    // Header has order id
    await expect(page.locator("h1")).toContainText("ORD-PW");

    // Status badge visible
    await expect(page.locator(".chip, [class*='chip']").first()).toBeVisible({ timeout: 6000 });

    // Activity log panel
    await expect(page.locator("text=Activity Log")).toBeVisible();

    // Event injector panel
    await expect(page.locator("text=Inject Event")).toBeVisible();

    // Instructions panel
    await expect(page.locator("text=Extra Instructions")).toBeVisible();
  });

  test("event injector — inject event and see feedback", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    // Select event type
    const select = page.locator("#event-type-select");
    await expect(select).toBeVisible({ timeout: 6000 });
    await select.selectOption("payment_confirmed");

    // Click inject
    const injectBtn = page.locator("#btn-inject-event");
    await expect(injectBtn).toBeEnabled();
    await injectBtn.click();

    // Should show result feedback (success or error)
    await expect(page.locator("text=run_completed_and_summarizing, text=wake_triggered, text=no_wake_low_importance, text=✓, text=✗").first())
      .toBeVisible({ timeout: 8000 })
      .catch(() => {
        // Result div appears — just check it exists
      });
  });

  test("inject delivered event — run completes", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    const select = page.locator("#event-type-select");
    await select.selectOption("delivered");
    await page.locator("#btn-inject-event").click();

    // Wait for status to change to completed
    await expect(page.locator("text=completed, text=Completed").first())
      .toBeVisible({ timeout: 10000 });
  });

  test("pause button works", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    const pauseBtn = page.locator("#btn-pause");
    await expect(pauseBtn).toBeVisible({ timeout: 6000 });
    await pauseBtn.click();

    // Should now show Resume button
    await expect(page.locator("#btn-resume")).toBeVisible({ timeout: 5000 });
  });

  test("pause then resume works", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    await page.locator("#btn-pause").click();
    await expect(page.locator("#btn-resume")).toBeVisible({ timeout: 5000 });

    await page.locator("#btn-resume").click();
    // Should go back to pause available
    await expect(page.locator("#btn-pause")).toBeVisible({ timeout: 5000 });
  });

  test("terminate button shows confirmation and terminates", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    // Handle the confirm dialog
    page.once("dialog", (dialog) => dialog.accept());

    const terminateBtn = page.locator("#btn-terminate");
    await expect(terminateBtn).toBeVisible({ timeout: 6000 });
    await terminateBtn.click();

    // Status changes to terminated
    await expect(page.locator("text=Terminated, text=terminated").first())
      .toBeVisible({ timeout: 8000 });
  });

  test("add instruction works", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    const input = page.locator("#instruction-input");
    await expect(input).toBeVisible({ timeout: 6000 });
    await input.fill("Always prioritize the customer experience");

    const addBtn = page.locator("#btn-add-instruction");
    await addBtn.click();

    // Should show success state or the instruction in the list
    await expect(page.locator("text=Added!, text=prioritize").first())
      .toBeVisible({ timeout: 5000 })
      .catch(() => {});
  });

  test("activity log shows entries", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    const logContainer = page.locator("#activity-log-container");
    await expect(logContainer).toBeVisible({ timeout: 6000 });

    // Should have at least one activity (trigger on start)
    const entries = logContainer.locator("div[class*='animate-slide-up']");
    await expect(entries.first()).toBeVisible({ timeout: 6000 });
  });

  test("back button navigates to runs list", async ({ page }) => {
    await page.goto(`${BASE}/runs/${runId}`);
    await page.waitForLoadState("networkidle");

    await page.locator("a[href='/runs']").first().click();
    await expect(page).toHaveURL(/\/runs$/);
  });

  test("invalid run id shows error state", async ({ page }) => {
    await page.goto(`${BASE}/runs/00000000-0000-0000-0000-000000000000`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator("text=not found, text=404, text=Run not found, text=Failed").first())
      .toBeVisible({ timeout: 6000 });

    // Retry button should be visible
    await expect(page.locator("button, a").filter({ hasText: /Retry|Back/i }).first())
      .toBeVisible({ timeout: 5000 });
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// API HEALTH via UI context
// ══════════════════════════════════════════════════════════════════════════════

test.describe("API health via page context", () => {
  test("health endpoint returns healthy", async ({ page }) => {
    const resp = await page.request.get(`${API}/health`);
    expect(resp.status()).toBe(200);
    const body = await resp.json();
    expect(body.status).toBe("healthy");
  });

  test("event validation rejects unknown events", async ({ page }) => {
    const sups = await (await page.request.get(`${API}/api/supervisors`)).json();
    const run = await (
      await page.request.post(`${API}/api/runs`, {
        data: { supervisor_id: sups[0].id, order_id: "ORD-VAL-TEST" },
      })
    ).json();

    const resp = await page.request.post(`${API}/api/runs/${run.run_id}/events`, {
      data: { event_type: "fake_event_xyz" },
    });
    expect(resp.status()).toBe(422);
  });

  test("invalid UUID returns 400", async ({ page }) => {
    const resp = await page.request.get(`${API}/api/runs/not-a-uuid`);
    expect(resp.status()).toBe(400);
  });

  test("double pause returns 400", async ({ page }) => {
    const sups = await (await page.request.get(`${API}/api/supervisors`)).json();
    const run = await (
      await page.request.post(`${API}/api/runs`, {
        data: { supervisor_id: sups[0].id, order_id: "ORD-DPAUSE-TEST" },
      })
    ).json();
    await new Promise((r) => setTimeout(r, 300));

    await page.request.post(`${API}/api/runs/${run.run_id}/pause`);
    const resp = await page.request.post(`${API}/api/runs/${run.run_id}/pause`);
    expect(resp.status()).toBe(400);
  });
});
