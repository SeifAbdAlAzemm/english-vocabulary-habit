// Deliberately outside test globs: this explicit, owner-approved command can spend
// two generation requests through the real authenticated application's buttons.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect as baseExpect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { localStack, privateConfig, pilotEnvironment, sql } from "./pilot-local.mjs";
import { PILOT } from "../src/features/coach/pilot-config.ts";

const expect = baseExpect.configure({ timeout: 15000 });
let secrets = [], browser;
try {
  if (process.argv.includes("--approved-paid-pilot") || process.argv.includes("--resume-approved-paid-pilot"))
    throw new Error("Paid OpenAI acceptance is paused. Use openrouter-acceptance.mjs with the approved free route.");
  assert.ok(["--approved-paid-pilot", "--resume-approved-paid-pilot"].includes(process.argv[2]), "This command requires an explicit paid-pilot flag");
  const resume = process.argv[2] === "--resume-approved-paid-pilot";
  const cfg = await privateConfig(), stack = await localStack();
  secrets = [cfg.OPENAI_API_KEY, cfg.COACH_PILOT_EMAIL, cfg.COACH_PILOT_PASSWORD, stack.adminKey, stack.key].filter(Boolean);
  await pilotEnvironment(cfg, stack);
  const count = async () => Number(await sql("select count(*) from coach_calls where mode='live';"));
  const before = await count();
  assert.equal(before, resume ? 1 : 0, "This one-off demonstration cannot automatically repeat paid calls");
  if (resume) assert.equal(await sql("select count(*) from coach_calls where mode='live' and stage='evaluate' and status='failed' and error_class='rate_limited';"), "1", "Resume requires the single preserved rate-limited first request");
  const learner = createClient(stack.url, stack.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await learner.auth.signInWithPassword({ email: cfg.COACH_PILOT_EMAIL, password: cfg.COACH_PILOT_PASSWORD });
  assert.ok(!login.error && login.data.user?.id === cfg.COACH_PILOT_OWNER, "Local owner sign-in failed");
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
  const context = await browser.newContext({ baseURL: "http://localhost:3004", timezoneId: "Africa/Cairo" });
  const page = await context.newPage();
  async function signIn() {
    await page.goto("/login"); await page.getByLabel("Email address").fill(cfg.COACH_PILOT_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(cfg.COACH_PILOT_PASSWORD);
    await page.getByRole("button", { name: "Sign in →", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
  }
  async function restored() {
    const recovery = page.getByRole("button", { name: "Keep cloud copy", exact: true }); if (await recovery.isVisible()) await recovery.click();
    const resume = page.getByRole("button", { name: "Resume stopwatch", exact: true }); if (await resume.isVisible()) await resume.click();
  }
  await signIn();
  // Authored synthetic demonstration fixtures, not exported private learner history.
  const target = "assess", original = "I assess on the delivery risks before choosing a supplier.";
  const second = "I assess the delivery risks before choosing a supplier.";
  if (resume) { await page.goto("/session"); await restored(); }
  else {
  const consent = page.getByLabel("I choose exceptional new-word study today."); if (await consent.isVisible()) await consent.check();
  await page.getByRole("button", { name: "Start Your Routine Today →", exact: true }).click();
  await expect(page.getByLabel("Target word", { exact: true })).toBeVisible();
  await page.getByLabel("Words to work on this session").selectOption("1");
  await page.getByLabel("Target word", { exact: true }).fill(target);
  await page.getByLabel("Primary meaning", { exact: true }).fill("To evaluate or judge something carefully.");
  await page.getByLabel("Part of speech", { exact: true }).selectOption("verb");
  await page.getByLabel("One source example", { exact: true }).fill("Experts assess the condition of old buildings.");
  await page.getByLabel("Source attribution / URL", { exact: true }).fill("https://example.test/private-owner-pilot");
  await page.getByLabel("Useful phrase or context", { exact: true }).fill("Synthetic owner-pilot notes; AWL order has not been verified.");
  await page.getByRole("button", { name: "Hide notes & write my sentence →", exact: true }).click();
  await expect(page.getByLabel("Primary meaning", { exact: true })).toHaveCount(0);
  await page.getByLabel("My first sentence", { exact: true }).fill(original);
  await page.getByRole("button", { name: "Save word & continue to feedback →", exact: true }).click();
  }
  const panel = page.getByRole("region", { name: "Day 0 Coach for assess", exact: true });
  await expect(panel.getByText(/AI-generated feedback/)).toBeVisible();
  const word = (await learner.from("words").select("id,first_sentence,session_id").single()).data;
  assert.ok(word); assert.equal(word.first_sentence, original); assert.equal(await count(), before);
  async function state() { const result = await learner.rpc("coach_day0_state", { p_word: word.id }); assert.ok(!result.error); return result.data; }
  async function accepted(stage) {
    await expect.poll(async () => (await state()).transport?.status, { timeout: 40000 }).toMatch(/accepted|failed|expired/);
    const s = await state(); assert.equal(s.transport.status, "accepted", `Real ${stage} was not accepted: ${s.transport.error_class ?? s.transport.status}`); return s;
  }
  await panel.getByRole("button", { name: "Request AI feedback", exact: true }).click();
  const assessed = await accepted("evaluation");
  assert.ok([0, 1, 2].includes(assessed.evaluation.score)); assert.ok(assessed.evaluation.hints.length <= 2);
  assert.equal(assessed.provenance.mode, "live"); assert.equal(assessed.provenance.model, PILOT.model); assert.equal(assessed.correction, null);
  assert.equal(await count(), before + 1);
  await page.reload(); await restored();
  await expect(panel.getByText(`First assessment: ${assessed.evaluation.score} / 2`, { exact: true })).toBeVisible();
  assert.deepEqual((await state()).evaluation, assessed.evaluation); assert.equal(await count(), before + 1);
  await panel.getByLabel("Independent second attempt for assess", { exact: true }).fill(second);
  await panel.getByRole("button", { name: "Save second attempt", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Prepare AI correction", exact: true })).toBeEnabled();
  assert.equal((await state()).workflow.second_sentence, second);
  await panel.getByRole("button", { name: "Prepare AI correction", exact: true }).click();
  await accepted("correction"); await expect(panel.getByRole("button", { name: "Reveal correction", exact: true })).toBeVisible();
  await page.reload(); await restored(); assert.equal((await state()).correction, null);
  for (const table of ["coach_calls", "coach_results"]) {
    const response = await learner.from(table).select("corrected_version").eq("workflow_id", assessed.workflow.id).eq("stage", "correct");
    assert.ok(!response.error); assert.deepEqual(response.data, [], "Correction must be hidden by SQL before reveal");
  }
  const forged = await learner.rpc("coach_claim", { p_user: cfg.COACH_PILOT_OWNER, p_workflow: assessed.workflow.id, p_stage: "correct", p_key: crypto.randomUUID(), p_timezone: "UTC" });
  assert.equal(forged.error?.code, "42501");
  await panel.getByRole("button", { name: "Reveal correction", exact: true }).click();
  await expect(panel.getByText("REVEALED CORRECTION · FIRST SCORE PRESERVED", { exact: true })).toBeVisible();
  const revealed = await state(); assert.ok(revealed.correction); assert.deepEqual(revealed.evaluation, assessed.evaluation);
  assert.equal(revealed.word.first_sentence, original); assert.equal(revealed.workflow.evaluation_call_id, assessed.workflow.evaluation_call_id);
  assert.equal(await count(), before + 2);
  await mkdir("test-results", { recursive: true }); await panel.screenshot({ path: "test-results/pilot-real-feedback.png" });
  await page.getByRole("button", { name: "Continue after feedback →", exact: true }).click();
  await page.getByRole("button", { name: "Skip optional paragraph →", exact: true }).click();
  await page.getByRole("button", { name: "Quick recall: Forgot", exact: true }).click();
  await page.getByRole("button", { name: "Reveal quick-recall meaning", exact: true }).click();
  await page.getByRole("button", { name: "I checked the quick-recall answer", exact: true }).click();
  await page.getByRole("button", { name: "Finish Session", exact: true }).click();
  await expect(page.getByText("Practice completed", { exact: true })).toBeVisible();
  const session = (await learner.from("study_sessions").select("status,planned_words,chosen_words,completion_date,local_date").eq("id", word.session_id).single()).data;
  assert.equal(session?.status, "completed"); assert.equal(session.planned_words, 2); assert.equal(session.chosen_words, 1);
  await page.getByRole("button", { name: "Sign out", exact: true }).click(); await signIn(); await page.goto("/words");
  await expect(panel.getByText(`First assessment: ${assessed.evaluation.score} / 2`, { exact: true })).toBeVisible();
  await expect(panel.getByText(revealed.correction.corrected_version, { exact: true })).toBeVisible();
  assert.deepEqual((await state()).evaluation, assessed.evaluation); assert.equal((await state()).word.first_sentence, original); assert.equal(await count(), before + 2);
  assert.ok(!(await page.content()).includes(cfg.OPENAI_API_KEY), "Private key leaked into HTML");
  const usage = JSON.parse(await sql("select jsonb_build_object('requests',count(*),'reserved_usd',sum(reserved_cost),'input_tokens',sum(input_tokens),'output_tokens',sum(output_tokens),'missing_usage',count(*) filter(where input_tokens is null or output_tokens is null)) from coach_calls where mode='live';"));
  const report = { model: PILOT.model, target, original_sentence: original, evaluation: assessed.evaluation,
    learner_choice: { kind: "second_attempt", second_sentence: second }, correction: revealed.correction,
    correction_read_gate: "PASS", reload_and_sign_in: "PASS", completed_session: session, usage,
    estimated_usage_usd: usage.missing_usage ? null : (usage.input_tokens * PILOT.input_usd_per_million + usage.output_tokens * PILOT.output_usd_per_million) / 1e6,
    remaining_requests: 5 - usage.requests, remaining_reservation_usd: 2 - Number(usage.reserved_usd),
    educational_status: "AI-generated and potentially imperfect; not human-validated" };
  await writeFile("test-results/pilot-real-acceptance.json", JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  let message = error?.stack ?? String(error); for (const secret of secrets) message = message.split(secret).join("[redacted]");
  console.error(message); process.exitCode = 1;
} finally { await browser?.close(); }
