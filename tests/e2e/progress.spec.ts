import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test.use({ timezoneId: "Africa/Cairo" });
async function signIn(page: import("@playwright/test").Page, ended = false) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env[ended ? "TEST_PROGRESS_ENDED_EMAIL" : "TEST_LEARNER_EMAIL"]!);
  await page.getByLabel("Password", { exact: true }).fill(process.env[ended ? "TEST_PROGRESS_ENDED_PASSWORD" : "TEST_LEARNER_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
  await page.getByRole("link", { name: "My Progress", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My Progress", exact: true })).toBeVisible();
  await expect(page.getByText("Current learner calendar: Africa/Cairo.", { exact: false })).toBeVisible();
}

async function openEvaluation(page: import("@playwright/test").Page) {
  const summary = page.locator("summary").filter({ hasText: "Pilot evaluation & plan choice" });
  if (await summary.locator("..").getAttribute("open") === null) await summary.click();
}

test("private progress rejects anonymous access; preview is read-only, responsive and starts only explicitly", async ({ page }, testInfo) => {
  await page.goto("/progress"); await expect(page).toHaveURL(/\/login/);
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Pilot not started" })).toBeVisible();
  await expect(page.getByText("Pilot consistency: N/A", { exact: false })).toBeVisible();
  await expect(page.locator('[data-progress-value="retention1-rate"]').first()).toHaveText("N/A");
  await expect(page.locator('[data-progress-value="retention1-sample"]').first()).toContainText("Not enough data");
  await page.reload(); await expect(page.getByRole("heading", { name: "Pilot not started" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("progress-preview-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Start 14-Day Pilot", exact: true }).click();
  await expect(page.getByText("Pilot active", { exact: true })).toBeVisible();
  await expect(page.locator('#pilot-report [data-progress-value="activity-streak"]')).toHaveText("0");
  await expect(page.locator('#pilot-report [data-progress-value="activity-days"]')).toHaveText("0");
  await page.reload(); await expect(page.getByText("Pilot active", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start 14-Day Pilot" })).toHaveCount(0);
  await expect(page.getByText(/Africa\/Cairo \(pinned\)/)).toBeVisible();
  await expect(page.locator("#main").getByRole("alert")).toHaveCount(0);
});

test("ended report permits explicit adoption despite an unmet recommendation, with next-day effect and reload", async ({ page }, testInfo) => {
  await signIn(page, true);
  await expect(page.getByRole("heading", { name: "Fixed Day 14 report" })).toBeVisible();
  await expect(page.getByText("Pilot ended", { exact: true })).toBeVisible();
  await openEvaluation(page);
  await expect(page.getByText("Review Results: evidence or time judgment remains uncertain.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeDisabled();
  await page.getByRole("link", { name: "Review Results", exact: true }).click();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeDisabled();
  await page.getByLabel("Was the active study time manageable?").selectOption("false");
  await page.getByLabel("Is this evidence sufficient for your decision?").selectOption("true");
  await expect(page.getByText("A known guideline is unmet. Suggested next plan: stay at 2.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeDisabled();
  await page.getByLabel("Was the active study time manageable?").selectOption("true");
  await page.getByLabel("Is this evidence sufficient for your decision?").selectOption("false");
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeDisabled();
  await page.getByLabel("Is this evidence sufficient for your decision?").selectOption("true");
  await expect(page.locator('#pilot-report [data-progress-value="production7-rate"]')).toHaveText("0.0%");
  await expect(page.getByText("A known guideline is unmet. Suggested next plan: stay at 2.")).toBeVisible();
  await expect(page.getByText("The guidelines are advisory", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("progress-ended-desktop.png"), fullPage: true });
  await page.getByRole("button", { name: "Adopt", exact: true }).click();
  await expect(page.getByRole("button", { name: "Adopt", exact: true })).toHaveCount(0);
  await openEvaluation(page);
  await expect(page.getByText(/Saved choice: Adopt 3 words/)).toBeVisible();
  await page.reload(); await openEvaluation(page); await expect(page.getByText(/Saved choice: Adopt 3 words/)).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByText("2 words / day", { exact: true })).toBeVisible();
  await expect(page.locator("#main").getByRole("alert")).toHaveCount(0);
});

test("authenticated REST owner isolation, disabled direct start and conflicting plan choice reject", async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  expect(["localhost", "127.0.0.1"]).toContain(new URL(url).hostname);
  expect(new URL(url).port).not.toBe("54321");
  const make = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const a = make(), b = make();
  expect((await a.auth.signInWithPassword({ email: process.env.TEST_LEARNER_EMAIL!, password: process.env.TEST_LEARNER_PASSWORD! })).error).toBeNull();
  expect((await b.auth.signInWithPassword({ email: process.env.TEST_PROGRESS_ENDED_EMAIL!, password: process.env.TEST_PROGRESS_ENDED_PASSWORD! })).error).toBeNull();
  const other = (await b.auth.getUser()).data.user!.id;
  const original = (await a.from("learning_pilots").select("*").single()).data;
  expect((await a.rpc("start_learning_pilot", { p_timezone: "America/Los_Angeles" })).error?.code).toBe("23505");
  expect((await a.from("learning_pilots").select("*").single()).data).toEqual(original);
  expect((await a.from("learning_pilots").select("*").eq("user_id", other)).data).toEqual([]);
  expect((await a.from("words").select("id").eq("user_id", other)).data).toEqual([]);
  expect((await a.from("learning_pilots").update({ decision: "stay" }).eq("user_id", other)).error?.code).toBe("42501");
  expect((await b.rpc("start_learning_pilot", { p_timezone: "UTC" })).error?.code).toBe("42501");
  const saved = (await b.from("learning_pilots").select("*").single()).data!;
  expect(saved.decision).toBe("adopt");
  expect([saved.previous_words, saved.next_words]).toEqual([2, 3]);
  const nextDate = new Date(`${saved.decision_date}T12:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  expect(saved.effective_date).toBe(nextDate.toISOString().slice(0, 10));
  expect((await b.rpc("decide_learning_plan", { p_decision: "adopt", p_timezone: "UTC", p_manageable: true, p_sufficient: true })).error).toBeNull();
  expect((await b.rpc("decide_learning_plan", { p_decision: "stay", p_timezone: "UTC", p_manageable: true, p_sufficient: true })).error?.code).toBe("23514");
  expect((await b.from("learning_pilots").select("*").single()).data).toEqual(saved);
  expect((await make().from("learning_pilots").select("*")).error?.code).toBe("42501");
});

test("effective adopted plan reaches Dashboard and new learning-session defaults", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.TEST_PROGRESS_EFFECTIVE_EMAIL!);
  await page.getByLabel("Password", { exact: true }).fill(process.env.TEST_PROGRESS_EFFECTIVE_PASSWORD!);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page.getByText("3 words / day", { exact: true })).toBeVisible();
  await expect(page.getByText("15 words / week", { exact: true })).toBeVisible();
  const exceptional = page.getByLabel("I choose exceptional new-word study today.");
  if (await exceptional.count()) await exceptional.check();
  await page.getByRole("button", { name: "Start Your Routine Today →", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your learning session", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Plan: 3 words / learning day", exact: true })).toBeVisible();
  await expect(page.getByLabel("Words to work on this session")).toHaveValue("3");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Plan: 3 words / learning day", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close unfinished session", exact: true }).click();
  await page.getByRole("button", { name: "Close & keep history", exact: true }).click();
  await expect(page.getByText(/active time · Plan: 3 words \/ learning day/)).toBeVisible();
});
