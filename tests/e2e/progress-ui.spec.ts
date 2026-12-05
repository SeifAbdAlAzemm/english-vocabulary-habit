import { test, expect } from "@playwright/test";
import { populatedUiValues } from "../helpers/progress-ui-fixture.mjs";

async function capture(page: import("@playwright/test").Page, testInfo: import("@playwright/test").TestInfo, name: string) {
  await page.locator("h1").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath(name), fullPage: true, style: "nextjs-portal { visibility: hidden; }" });
}

test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => {
    const request = route.request();
    if (new URL(request.url()).origin !== "http://localhost:3004" || !["GET", "HEAD"].includes(request.method())) throw new Error("UI-only verification rejected non-local or write transport.");
    return route.continue();
  });
});

async function details(page: import("@playwright/test").Page) {
  for (const name of ["Daily & weekly quantities", "Day 0 practice & initial assessment", "Measurement details", "Assessment sources & versions", "Session history"]) {
    await page.locator("summary").filter({ hasText: name }).first().click();
  }
}

test("same evidence retains all displayed values and qualifications", async ({ page }) => {
  await page.goto("/preview-progress-ui?before=1");
  const before = (await page.locator("main").textContent())!.replace(/\s+/g, " ");
  for (const text of ["4 unique words", "50.0% (1/2)", "66.7% (2/3)", "71.4% (5/7)", "1 submitted but unscored", "1 missing submissions", "including zero", "mock assessments excluded", "4.0 min average", "2.0 min average"]) expect(before).toContain(text);
  await page.goto("/preview-progress-ui"); await details(page);
  for (const [name, expected] of Object.entries(populatedUiValues)) await expect(page.locator(`[data-progress-value="${name}"]`).first()).toHaveText(expected);
  for (const text of ["Day 0 never enters delayed retention or +7 production.", "Mixed sources / versions", "Saved intervals exclude pauses and interruptions.", "No recorded activity is not proof of inactivity."]) await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  await page.locator("summary").filter({ hasText: "Day 0 assessment sources" }).click();
  await expect(page.getByText("One source / version", { exact: false })).toBeVisible();
});

for (const width of [1440, 768, 390, 320]) {
  test(`responsive calendar, cards and expanded tables at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/preview-progress-ui");
    await expect(page.getByRole("heading", { name: "My Progress", exact: true })).toBeVisible();
    const calendar = page.getByRole("group", { name: "Active-day calendar", exact: true });
    expect(await calendar.evaluate(node => getComputedStyle(node).display)).toBe("grid");
    expect((await calendar.evaluate(node => getComputedStyle(node).gridTemplateColumns)).split(" ")).toHaveLength(7);
    await expect(calendar.locator("time")).toHaveCount(14);
    await expect(calendar.locator('[aria-current="date"]')).toHaveAttribute("aria-label", /No recorded activity; Today/);
    await expect(calendar.locator('[aria-label*="Recorded activity"]')).toHaveCount(9);
    await expect(page.getByRole("button", { name: "Start 14-Day Pilot", exact: true })).toBeDisabled();
    await expect(page.getByText("Unavailable · not started", { exact: true })).toBeVisible();
    expect(await page.getByRole("button", { name: "Start 14-Day Pilot", exact: true }).evaluate(node => getComputedStyle(node).cursor)).toBe("not-allowed");
    console.log(`UI_LAYOUT width=${width} height=${await page.evaluate(() => document.documentElement.scrollHeight)}`);
    await capture(page, testInfo, `progress-${width}.png`);
    await details(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const table of await page.locator("table").all()) {
      const headers = await table.locator("thead th").all();
      for (let i = 1; i < headers.length; i++) {
        const a = (await headers[i - 1].boundingBox())!, b = (await headers[i].boundingBox())!;
        expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
      }
    }
    await expect(page.getByRole("region", { name: "Daily quantities", exact: true }).locator("tbody tr")).toHaveCount(14);
    const weekly = page.getByRole("region", { name: "Weekly quantities", exact: true });
    await expect(weekly.locator("tbody tr").first()).toContainText("2026-11-15");
    await expect(weekly.locator("tbody tr").first().locator("td")).toHaveText(["10", "4"]);
    await expect(weekly.locator("tbody tr").nth(1).locator("td")).toHaveText(["10", "0"]);
    await expect(page.getByRole("region", { name: "Session quantity history", exact: true }).locator("tbody tr")).toHaveCount(4);
    if (width === 1440 || width === 390) await capture(page, testInfo, `progress-${width}-details.png`);
  });
}

test("empty indicators preserve N/A and details remain accessible", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/preview-progress-ui?empty=1");
  await expect(page.locator('[data-progress-value="coverage"]')).toHaveText("0");
  for (const metric of ["retention1", "retention7", "production7", "reviews"]) await expect(page.locator(`[data-progress-value="${metric}-rate"]`)).toHaveText("N/A");
  await expect(page.getByText("Pilot consistency: N/A", { exact: false })).toBeVisible();
  await page.locator("summary").filter({ hasText: "About this preview" }).click();
  await expect(page.getByText("Read-only preview uses the existing schema.", { exact: false })).toBeVisible();
  await page.locator("summary").filter({ hasText: "Why unavailable?" }).click();
  await expect(page.getByText("Activation remains unavailable until separately approved", { exact: false })).toBeVisible();
  await details(page); await expect(page.getByText("No recorded sessions in this view.")).toBeVisible();
  await capture(page, testInfo, "progress-empty-mobile.png");
});

test("fixed and continuing views and plan details remain separately accessible without actions", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto("/preview-progress-ui?pilot=1");
  await expect(page.getByRole("heading", { name: "Fixed Day 14 report" })).toBeVisible();
  await expect(page.getByText("Consistency:", { exact: false }).first()).toContainText("64.3% (9/14)");
  await page.locator("summary").filter({ hasText: "Pilot evaluation & plan choice" }).click();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeDisabled();
  await expect(page.getByText("Review Results: evidence or time judgment remains uncertain.")).toBeVisible();
  await page.getByLabel("Was the active study time manageable?").selectOption("true");
  await page.getByLabel("Is this evidence sufficient for your decision?").selectOption("true");
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeEnabled();
  await expect(page.getByText("Review Results: evidence or time judgment remains uncertain.")).toBeVisible();
  await expect(page.getByText("The guidelines are advisory", { exact: false })).toBeVisible();
  await page.locator("summary").filter({ hasText: "Ongoing overall progress" }).click();
  await expect(page.locator("#ongoing-progress").getByRole("group", { name: "Active-day calendar" })).toBeVisible();
  await capture(page, testInfo, "progress-pilot-details.png");
});
