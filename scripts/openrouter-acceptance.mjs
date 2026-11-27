// Deliberately outside test globs: this explicit, owner-approved command can spend
// two approved FREE generation requests through the authenticated app buttons.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect as baseExpect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { localStack, privateConfig, pilotEnvironment, sql } from "./pilot-local.mjs";
import { FREE_PILOT as PILOT } from "../src/features/coach/pilot-config.ts";

const expect = baseExpect.configure({ timeout: 15000 });
let secrets = [], browser;
try {
  assert.ok(["--approved-free-pilot", "--resume-approved-free-pilot"].includes(process.argv[2]), "An explicit approved-free-pilot flag is required");
  const resume = process.argv[2] === "--resume-approved-free-pilot";
  const cfg = await privateConfig(), stack = await localStack();
  secrets = [cfg.OPENROUTER_API_KEY, cfg.OPENAI_API_KEY, cfg.COACH_PILOT_EMAIL, cfg.COACH_PILOT_PASSWORD, stack.adminKey, stack.key].filter(Boolean);
  await pilotEnvironment(cfg, stack);
  const count = async () => Number(await sql("select count(*) from coach_calls where provider='openrouter/baidu';"));
  const before = await count();
  assert.ok(resume ? before >= 1 && before <= 8 : before === 0, "Explicit resumption must stay within the ten-attempt allowance");
  const paidBefore = await sql("select md5(jsonb_agg(to_jsonb(c) order by id)::text) from coach_calls c where provider='openai';");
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
  const target = "adapt", original = "I adapt with new game rules by practicing each evening.";
  const second = "I adapt to new game rules by practicing each evening.";
  // Use the normal explicit closure UI; do not convert or backdate the old draft.
  if (resume) { await page.goto("/session"); await restored(); }
  else {
  const oldDraft = await learner.from("study_sessions").select("id,status").eq("status", "draft").maybeSingle();
  if (oldDraft.data) {
    await page.goto("/session"); await restored();
    await page.getByRole("button", { name: "Close unfinished session", exact: true }).click();
    await page.getByRole("button", { name: "Close & keep history", exact: true }).click();
    await expect(page.getByText("Closed unfinished", { exact: true })).toBeVisible(); await page.goto("/");
  }
  const consent = page.getByLabel("I choose exceptional new-word study today."); if (await consent.isVisible()) await consent.check();
  await page.getByRole("button", { name: "Start Your Routine Today →", exact: true }).click();
  // Required reviews are completed through recall, reveal and acknowledgment,
  // with no AI request or change to any original review obligation.
  for (let i=0;i<20;i++) {
    const remembered = page.getByRole("button", { name: "Remembered", exact: true });
    const acquisition = page.getByLabel("Target word", { exact: true });
    await expect(acquisition.or(remembered)).toBeVisible();
    if (await acquisition.isVisible()) break;
    await remembered.click();
    await page.getByRole("button", { name: "Reveal saved answer", exact: true }).click();
    const checked = page.getByRole("button", { name: "I checked the answer and corrected mistakes", exact: true });
    await checked.click(); await expect(checked).toHaveCount(0);
  }
  await expect(page.getByLabel("Target word", { exact: true })).toBeVisible();
  await page.getByLabel("Words to work on this session").selectOption("1");
  await page.getByLabel("Target word", { exact: true }).fill(target);
  await page.getByLabel("Primary meaning", { exact: true }).fill("To adjust to changed conditions.");
  await page.getByLabel("Part of speech", { exact: true }).selectOption("verb");
  await page.getByLabel("One source example", { exact: true }).fill("Animals adapt to different climates.");
  await page.getByLabel("Source attribution / URL", { exact: true }).fill("https://example.test/private-owner-pilot");
  await page.getByLabel("Useful phrase or context", { exact: true }).fill("Synthetic owner-pilot notes; AWL order has not been verified.");
  await page.getByRole("button", { name: "Hide notes & write my sentence →", exact: true }).click();
  await expect(page.getByLabel("Primary meaning", { exact: true })).toHaveCount(0);
  await page.getByLabel("My first sentence", { exact: true }).fill(original);
  await page.getByRole("button", { name: "Save word & continue to feedback →", exact: true }).click();
  }
  const panel = page.getByRole("region", { name: "Day 0 Coach for adapt", exact: true });
  await expect(panel.getByText(/AI-generated feedback/)).toBeVisible();
  const word = (await learner.from("words").select("id,first_sentence,session_id").eq("target", target).single()).data;
  assert.ok(word); assert.equal(word.first_sentence, original); assert.equal(await count(), before);
  async function state() { const result = await learner.rpc("coach_day0_state", { p_word: word.id }); assert.ok(!result.error); return result.data; }
  async function accepted(stage, expectedCalls) {
    // A retry must not mistake the previous failed transport for its own result.
    // The click first flushes the draft, then dispatches the Coach action.
    await expect.poll(count, { timeout: 40000 }).toBe(expectedCalls);
    const operation = stage === "evaluation" ? "evaluate" : "correct";
    await expect.poll(async () => { const s = await state(); return s.transport?.stage === operation ? s.transport.status : "waiting"; }, { timeout: 40000 }).toMatch(/accepted|failed|expired/);
    const s = await state(); assert.equal(s.transport.status, "accepted", `Real ${stage} was not accepted: ${s.transport.error_class ?? s.transport.status}`); return s;
  }
  await panel.getByRole("button", { name: "Request AI feedback", exact: true }).click();
  const assessed = await accepted("evaluation", before + 1);
  assert.ok([0, 1, 2].includes(assessed.evaluation.score)); assert.ok(assessed.evaluation.hints.length <= 2);
  assert.equal(assessed.provenance.mode, "live"); assert.equal(assessed.provenance.model, PILOT.model); assert.equal(assessed.correction, null);
  assert.equal(await count(), before + 1);
  await page.reload(); await restored();
  await expect(panel.getByText(`First assessment: ${assessed.evaluation.score} / 2`, { exact: true })).toBeVisible();
  assert.deepEqual((await state()).evaluation, assessed.evaluation); assert.equal(await count(), before + 1);
  await panel.getByLabel("Independent second attempt for adapt", { exact: true }).fill(second);
  await panel.getByRole("button", { name: "Save second attempt", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Prepare AI correction", exact: true })).toBeEnabled();
  assert.equal((await state()).workflow.second_sentence, second);
  await panel.getByRole("button", { name: "Prepare AI correction", exact: true }).click();
  await accepted("correction", before + 2); await expect(panel.getByRole("button", { name: "Reveal correction", exact: true })).toBeVisible();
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
  await mkdir("test-results", { recursive: true }); await panel.screenshot({ path: "test-results/openrouter-real-feedback.png" });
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
  assert.ok(!(await page.content()).includes(cfg.OPENROUTER_API_KEY), "Private key leaked into HTML");
  assert.equal(await sql("select md5(jsonb_agg(to_jsonb(c) order by id)::text) from coach_calls c where provider='openai';"), paidBefore, "Original OpenAI evidence or reservation changed");
  const usage = JSON.parse(await sql("select jsonb_build_object('requests',count(*),'reserved_usd',sum(reserved_cost),'input_tokens',sum(input_tokens),'output_tokens',sum(output_tokens),'missing_usage',count(*) filter(where input_tokens is null or output_tokens is null)) from coach_calls where provider='openrouter/baidu';"));
  const requests = JSON.parse(await sql("select jsonb_agg(provider_request_id) from coach_calls where provider='openrouter/baidu';"));
  const generationCosts = [];
  for (const id of requests) {
    try {
      const response = await fetch(`https://openrouter.ai/api/v1/generation?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${cfg.OPENROUTER_API_KEY}` }, signal: AbortSignal.timeout(8000) });
      const value = await response.json(); generationCosts.push(response.ok ? { provider: value.data?.provider_name, reported_cost_usd: value.data?.total_cost ?? null } : { reported_cost_usd: null });
    } catch { generationCosts.push({ reported_cost_usd: null }); }
  }
  const report = { provider: PILOT.provider, model: PILOT.model, target, original_sentence: original, evaluation: assessed.evaluation,
    learner_choice: { kind: "second_attempt", second_sentence: second }, correction: revealed.correction,
    correction_read_gate: "PASS", reload_and_sign_in: "PASS", completed_session: session, usage,
    provider_reported_costs: generationCosts, original_openai_accounting: "Unchanged: one failed call, USD 0.40 reserved",
    remaining_requests: 10 - usage.requests,
    educational_status: "AI-generated and potentially imperfect; not human-validated" };
  await writeFile("test-results/openrouter-real-acceptance.json", JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  let message = error?.stack ?? String(error); for (const secret of secrets) message = message.split(secret).join("[redacted]");
  console.error(message); process.exitCode = 1;
} finally { await browser?.close(); }
