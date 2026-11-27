import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { disposableCoachStack } from "../helpers/disposable-coach-stack.mjs";

const execute = promisify(execFile);
const origin = "http://localhost:3002";
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
test("Day 0 real Auth/API/browser journey on an isolated Slice 03 Supabase stack", { timeout: 600000 }, async t => {
  const stack = await disposableCoachStack(t);
  const admin = createClient(stack.url, stack.adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const secrets = [stack.adminKey, stack.key];
  const redact = value => secrets.reduce((text, secret) => text.split(secret).join("[redacted]"), String(value));
  let server, browser; let logs = "";
  t.after(async () => {
    await browser?.close();
    if (server && server.exitCode === null) {
      if (process.platform === "win32") await execute("taskkill", ["/pid", String(server.pid), "/t", "/f"], { windowsHide: true });
      else server.kill("SIGTERM");
    }
  });
  try { await fetch(origin, { signal: AbortSignal.timeout(1000) }); throw new Error("Port 3002 is occupied; refusing to reuse an unknown server."); }
  catch (error) { if (error.message.includes("occupied")) throw error; }
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "localhost", "--port", "3002"], {
    env: { ...process.env, ...stack.env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", data => logs = (logs + data).slice(-100000)); server.stderr.on("data", data => logs = (logs + data).slice(-100000));
  const deadline = Date.now() + 90000; let ready = false;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error("Isolated Next server exited: " + redact(logs));
    try { if ((await fetch(origin + "/login", { signal: AbortSignal.timeout(3000) })).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(ready, "Isolated Next server unavailable: " + redact(logs));
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) });
  async function learner() {
    const email = `coach-${randomUUID()}@example.test`, password = `Aa9!${randomUUID()}`; secrets.push(email, password);
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw new Error(redact(created.error.message));
    const client = createClient(stack.url, stack.key, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
    async function rpc(name, args) { const r = await client.rpc(name, args); if (r.error) throw new Error(redact(r.error.message)); return r.data; }
    async function save(target = "analysis", sentence = "My analysis explains the weekly results.") {
      const today = await rpc("learner_today", { p_timezone: "UTC" });
      const session = await rpc("start_study_session", { p_local_date: today, p_exceptional: true });
      const current = await client.from("study_sessions").select("version").eq("id", session).single(); assert.ifError(current.error);
      const id = randomUUID();
      await rpc("save_session_word", { p_session_id: session, p_version: current.data.version, p_word: { id, target, learn_date: today, meaning: "Synthetic test meaning", part_of_speech: "noun", source_example: "A synthetic source example.", source_url: "https://example.test", first_sentence: sentence }, p_intervals: [] });
      return { id, session, sentence, target };
    }
    async function page() {
      const context = await browser.newContext({ baseURL: origin, timezoneId: "UTC" });
      const page = await context.newPage();
      await page.goto("/login"); await page.getByLabel("Email address").fill(email); await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in →", exact: true }).click(); await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
      return { page, context };
    }
    return { id: created.data.user.id, client, rpc, save, page, email, password };
  }
  async function panel(page, target = "analysis") {
    await page.goto("/words"); const panel = page.getByRole("region", { name: `Day 0 Coach for ${target}`, exact: true });
    await expect(panel.getByRole("button", { name: "Request test feedback", exact: true })).toBeVisible(); return panel;
  }
  const callCount = async id => Number((await stack.sql(`select count(*) from public.coach_calls where user_id=${literal(id)};`)).trim());

  await t.test("capitalized saved target, score-2 acknowledgement, hidden accepted correction, reveal and sign-in recovery", async () => {
    const a = await learner(); const { page, context } = await a.page();
    try {
      const exception = page.getByLabel("I choose exceptional new-word study today."); if (await exception.count()) await exception.check();
      await page.getByRole("button", { name: "Start Your Routine Today →", exact: true }).click();
      await expect(page.getByLabel("Target word", { exact: true })).toBeVisible({ timeout: 20000 });
      await page.getByLabel("Target word", { exact: true }).fill("Analysis"); await page.getByLabel("Primary meaning", { exact: true }).fill("Synthetic examination");
      await page.getByLabel("One source example", { exact: true }).fill("A synthetic source example."); await page.getByLabel("Source attribution / URL", { exact: true }).fill("https://example.test");
      await page.getByRole("button", { name: "Hide notes & write my sentence →", exact: true }).click();
      await page.getByLabel("My first sentence", { exact: true }).fill("My analysis explains the weekly results.");
      await page.getByRole("button", { name: "Save word & continue to feedback →", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Feedback for Analysis", exact: true })).toBeVisible();
      // Standalone follow-up remains supported; the regular wizard now stays
      // inside Session instead of automatically navigating away after saving.
      await page.goto("/words");
      await expect(page.getByRole("heading", { name: "My Words", exact: true })).toBeVisible();
      const p = page.getByRole("region", { name: "Day 0 Coach for Analysis", exact: true });
      await expect(p.getByText(/Mock \/ Test Feedback/)).toBeVisible();
      const canonical = await a.client.from("words").select("id,target,first_sentence").single(); assert.ifError(canonical.error);
      assert.equal(canonical.data.target, "Analysis"); assert.equal(canonical.data.first_sentence, "My analysis explains the weekly results.");
      const policy = JSON.parse((await stack.sql("select coach_private.policy();")).trim());
      assert.equal(policy.fixture_id, stack.fixtureId); assert.equal(policy.mode, "mock");
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click();
      await expect.poll(async () => (await a.rpc("coach_day0_state", { p_word: canonical.data.id })).transport?.status).toMatch(/accepted|failed/);
      const persisted = await a.rpc("coach_day0_state", { p_word: canonical.data.id });
      t.diagnostic(`Capitalized target evaluation outcome: ${JSON.stringify(persisted.transport)}`);
      assert.equal(persisted.evaluation?.score, 2); assert.deepEqual(persisted.evaluation.hints, []);
      await expect(p.getByText("First assessment: 2 / 2", { exact: true })).toBeVisible();
      assert.equal(await callCount(a.id), 1); await page.reload(); await expect(p.getByRole("button", { name: "No correction needed", exact: true })).toBeVisible();
      await p.getByRole("button", { name: "No correction needed", exact: true }).click(); await page.reload();
      await expect(p.getByRole("button", { name: "Prepare test correction", exact: true })).toBeVisible();
      await p.getByRole("button", { name: "Prepare test correction", exact: true }).click(); await expect(p.getByRole("button", { name: "Reveal correction", exact: true })).toBeVisible();
      await page.reload(); await expect(p.getByRole("button", { name: "Reveal correction", exact: true })).toBeVisible();
      await expect(p.getByText("The target noun fits naturally. No target-word correction is needed.", { exact: true })).toHaveCount(0);
      const hidden = await a.client.from("coach_calls").select("corrected_version,explanation").eq("stage", "correct"); assert.ifError(hidden.error); assert.equal(hidden.data.length, 0);
      const view = await a.client.from("coach_results").select("corrected_version,explanation").eq("stage", "correct"); assert.ifError(view.error); assert.equal(view.data.length, 0);
      const word = await a.client.from("words").select("id,session_id,first_sentence").single(); assert.ifError(word.error);
      const snapshot = await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(word.data.session_id)};`);
      await p.getByRole("button", { name: "Reveal correction", exact: true }).click(); await expect(p.getByText("The target noun fits naturally. No target-word correction is needed.", { exact: true })).toBeVisible();
      const revealed = await a.rpc("coach_day0_state", { p_word: word.data.id }); assert.equal(revealed.correction.corrected_version, word.data.first_sentence);
      assert.equal(revealed.word.target, "Analysis"); assert.equal(revealed.word.first_sentence, canonical.data.first_sentence);
      assert.deepEqual(revealed.evaluation, persisted.evaluation); assert.equal(revealed.workflow.evaluation_call_id, persisted.workflow.evaluation_call_id);
      const calls = JSON.parse((await stack.sql(`select json_agg(json_build_object('stage',stage,'status',status,'error_class',error_class,'mode',mode,'provider',provider,'model',model,'engine_version',engine_version,'prompt_version',prompt_version,'rubric_version',rubric_version,'schema_version',schema_version)) from coach_calls where user_id=${literal(a.id)};`)).trim());
      assert.equal(calls.length, 2);
      for (const call of calls) {
        assert.equal(call.status, "accepted"); assert.equal(call.error_class, null); assert.equal(call.mode, "mock");
        for (const key of ["provider", "model", "engine_version", "rubric_version", "schema_version"]) assert.equal(call[key], policy[key]);
        assert.equal(call.prompt_version, policy.prompt_versions[call.stage]);
      }
      await p.getByRole("button", { name: "Refresh saved feedback", exact: true }).click(); assert.equal(await callCount(a.id), 2);
      await a.rpc("coach_reveal", { p_workflow: revealed.workflow.id, p_timezone: "UTC" });
      assert.equal((await a.rpc("coach_day0_state", { p_word: word.data.id })).workflow.correction_revealed_at, revealed.workflow.correction_revealed_at);
      assert.equal(await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(word.data.session_id)};`), snapshot);
      await page.getByRole("button", { name: "Sign out", exact: true }).click(); await expect(page.getByRole("button", { name: "Sign in →", exact: true })).toBeVisible();
      await page.getByLabel("Email address").fill(a.email); await page.getByLabel("Password", { exact: true }).fill(a.password); await page.getByRole("button", { name: "Sign in →", exact: true }).click();
      await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
      await page.goto("/words"); await expect(p.getByText("The target noun fits naturally. No target-word correction is needed.", { exact: true })).toBeVisible(); assert.equal(await callCount(a.id), 2);
    } finally { await context.close(); }
  });

  await t.test("genuine second attempt and score-0 gate survive reload without replacing the first grade", async () => {
    const a = await learner(); const w = await a.save("policy", "The team discussed its plans yesterday."); const { page, context } = await a.page();
    try {
      const p = await panel(page, "policy"); await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await expect(p.getByText("First assessment: 0 / 2", { exact: true })).toBeVisible();
      await expect(p.getByRole("button", { name: "No correction needed", exact: true })).toHaveCount(0);
      const state = await a.rpc("coach_day0_state", { p_word: w.id });
      const forged = await a.client.rpc("coach_choose", { p_workflow: state.workflow.id, p_key: randomUUID(), p_kind: "no_correction_needed", p_sentence: null, p_timezone: "UTC" }); assert.equal(forged.error?.code, "23514");
      await p.getByLabel("Independent second attempt for policy", { exact: true }).fill("The team discussed its policy yesterday."); await p.getByRole("button", { name: "Save second attempt", exact: true }).click();
      await page.reload(); await expect(p.locator("p.preserved-text").filter({ hasText: "Saved learner step:" })).toContainText("The team discussed its policy yesterday.");
      await p.getByRole("button", { name: "Prepare test correction", exact: true }).click(); await p.getByRole("button", { name: "Reveal correction", exact: true }).click();
      await expect(p.getByText(/Your revision supplies the target noun/)).toBeVisible(); assert.equal((await a.rpc("coach_day0_state", { p_word: w.id })).evaluation.score, 0);
    } finally { await context.close(); }
  });

  await t.test("two tabs and duplicate clicks accept only one first evaluation", async () => {
    const a = await learner(); const w = await a.save(); const first = await a.page(), second = await a.page();
    try {
      const p1 = await panel(first.page), p2 = await panel(second.page);
      await Promise.all([p1.getByRole("button", { name: "Request test feedback", exact: true }).click(), p2.getByRole("button", { name: "Request test feedback", exact: true }).click()]);
      await p1.getByRole("button", { name: "Refresh saved feedback", exact: true }).click(); await p2.getByRole("button", { name: "Refresh saved feedback", exact: true }).click();
      await expect(p1.getByText("First assessment: 2 / 2", { exact: true })).toBeVisible(); await expect(p2.getByText("First assessment: 2 / 2", { exact: true })).toBeVisible();
      assert.equal(await callCount(a.id), 1); assert.ok((await a.rpc("coach_day0_state", { p_word: w.id })).workflow.evaluation_call_id);
    } finally { await first.context.close(); await second.context.close(); }
  });

  await t.test("real roles reject anonymous, cross-owner, forged result and claim writes", async () => {
    const a = await learner(), b = await learner(), w = await a.save();
    assert.equal((await b.client.rpc("coach_day0_state", { p_word: w.id })).error?.code, "42501");
    const anon = createClient(stack.url, stack.key, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.equal((await anon.rpc("coach_day0_state", { p_word: w.id })).error?.code, "42501");
    for (const client of [anon, a.client, b.client]) {
      assert.equal((await client.rpc("coach_open", { p_user: a.id, p_purpose: "day0", p_source: w.id })).error?.code, "42501");
      assert.equal((await client.from("coach_calls").update({ score: 2 }).eq("user_id", a.id)).error?.code, "42501");
      assert.equal((await client.from("coach_calls").select("lease_token")).error?.code, "42501");
    }
    assert.equal(await callCount(a.id), 0);
  });

  await t.test("Server Actions reject cross-account IDs, forged scores and unauthenticated replay", async () => {
    const a = await learner(), b = await learner(); const wa = await a.save(), wb = await b.save(); const { page, context } = await b.page();
    let captured;
    try {
      let p = await panel(page);
      await page.route("**/words", async route => {
        const request = route.request();
        if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
        const body = request.postData(); assert.ok(body.includes(wb.id)); captured = { body, action: request.headers()["next-action"], contentType: request.headers()["content-type"] };
        return route.continue({ postData: body.replace(wb.id, wa.id) });
      });
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click();
      await expect(p.getByText(/Saved coach state could not be loaded/)).toBeVisible();
      assert.equal(await callCount(a.id), 0); assert.equal(await callCount(b.id), 0);
      await page.unroute("**/words"); p = await panel(page);
      await page.route("**/words", async route => {
        const request = route.request(); if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
        const body = request.postData(); assert.match(body, /"operation"\s*:\s*"evaluate"/);
        return route.continue({ postData: body.replace(/"operation"\s*:\s*"evaluate"/, '"operation":"evaluate","score":2') });
      });
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await expect(p.getByText(/Check the coach request/)).toBeVisible();
      await page.unroute("**/words");
      const anonymous = await browser.newContext();
      try {
        const replay = await anonymous.request.post(origin + "/words", { data: captured.body, maxRedirects: 0,
          headers: { "Next-Action": captured.action, "Content-Type": captured.contentType, Origin: origin } });
        const body = await replay.text();
        assert.ok(replay.headers()["x-action-redirect"]?.includes("/login") || ([303, 307, 308].includes(replay.status()) && replay.headers().location?.includes("/login")) || body.includes('NEXT_REDIRECT'), `Expected authentication redirect; received HTTP ${replay.status()}`);
        assert.ok(!body.includes("The noun naturally names an examination of results."));
      } finally { await anonymous.close(); }
      assert.equal(await callCount(a.id), 0); assert.equal(await callCount(b.id), 0);
      const scripts = await page.locator("script[src]").evaluateAll(nodes => nodes.map(node => node.src));
      for (const url of scripts) { assert.equal(new URL(url).origin, origin); assert.ok(!(await (await page.request.get(url)).text()).includes(stack.adminKey), "Privileged key in browser bundle"); }
    } finally { await context.close(); }
  });

  await t.test("explicit follow-up cannot reopen or complete a closed historical session", async () => {
    const a = await learner(), w = await a.save();
    const s = await a.client.from("study_sessions").select("*").eq("id", w.session).single(); assert.ifError(s.error);
    await a.rpc("close_study_session", { p_session_id: w.session, p_version: s.data.version, p_draft: s.data.draft,
      p_intervals: s.data.intervals, p_chosen_words: s.data.chosen_words, p_exceptional: s.data.exceptional_learning });
    const before = await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(w.session)};`);
    const { page, context } = await a.page();
    try {
      const p = await panel(page); await expect(p.getByText(/keeps the original closed session/)).toBeVisible();
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await p.getByRole("button", { name: "No correction needed", exact: true }).click();
      await p.getByRole("button", { name: "Prepare test correction", exact: true }).click(); await p.getByRole("button", { name: "Reveal correction", exact: true }).click();
      await expect(p.getByText(/REVEALED CORRECTION/)).toBeVisible();
      assert.equal(await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(w.session)};`), before);
      assert.equal((await a.rpc("coach_day0_state", { p_word: w.id })).word.first_sentence, w.sentence);
    } finally { await context.close(); }
  });

  for (const failure of ["timeout", "rate_limited", "refusal", "provider_unavailable", "invalid output", "missing fixture"]) await t.test(`persist-first failure recovery: ${failure}`, async () => {
    const a = await learner(); const sentence = failure === "missing fixture" ? "My analysis has no exact matching fixture." : `This synthetic analysis tests ${failure}.`;
    const w = await a.save("analysis", sentence); const { page, context } = await a.page();
    try {
      const p = await panel(page); await p.getByRole("button", { name: "Request test feedback", exact: true }).click();
      const code = failure === "invalid output" ? "invalid_output" : failure === "missing fixture" ? "configuration_missing" : failure;
      await expect.poll(async () => (await a.rpc("coach_day0_state", { p_word: w.id })).transport?.error_class).toBe(code);
      await page.reload(); await expect(p.getByText(/Feedback is pending after/)).toBeVisible(); await expect(p.getByText(/First assessment:/)).toHaveCount(0);
      const state = await a.rpc("coach_day0_state", { p_word: w.id }); assert.equal(state.evaluation, null); assert.equal(state.word.first_sentence, sentence);
    } finally { await context.close(); }
  });

  await t.test("same-browser account switch and back/forward never restore another owner's visible Coach evidence", async () => {
    const a = await learner(), b = await learner();
    const wa = await a.save(), wb = await b.save("policy", "The team discussed its plans yesterday.");
    const { page, context } = await a.page();
    try {
      const p = await panel(page);
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click();
      await expect(p.getByText("First assessment: 2 / 2", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Welcome back.", exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Day 0 Coach for analysis", exact: true })).toHaveCount(0);
      await page.getByLabel("Email address").fill(b.email); await page.getByLabel("Password", { exact: true }).fill(b.password);
      await page.getByRole("button", { name: "Sign in →", exact: true }).click();
      await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
      await page.getByRole("link", { name: "My Words", exact: true }).first().click();
      await expect(page).toHaveURL(/\/words$/);
      await expect(page.getByRole("heading", { name: "policy", exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Day 0 Coach for analysis", exact: true })).toHaveCount(0);
      await page.goBack(); await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
      await page.goForward(); await expect(page.getByRole("heading", { name: "policy", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "analysis", exact: true })).toHaveCount(0);
      assert.equal((await b.client.rpc("coach_day0_state", { p_word: wa.id })).error?.code, "42501");
      assert.equal((await b.rpc("coach_day0_state", { p_word: wb.id })).evaluation, null);
      assert.equal(await callCount(a.id), 1); assert.equal(await callCount(b.id), 0);
    } finally { await context.close(); }
  });
  await t.test("disabled mock policy is explicit and never claims or invokes a provider", async () => {
    const a = await learner(); const w = await a.save(); const { page, context } = await a.page();
    try {
      await stack.sql("create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$ select '{}'::jsonb $$;");
      const p = await panel(page); await p.getByRole("button", { name: "Request test feedback", exact: true }).click();
      await expect(p.getByText(/Mock feedback is unavailable/)).toBeVisible(); assert.equal(await callCount(a.id), 0);
      assert.equal((await a.rpc("coach_day0_state", { p_word: w.id })).workflow, null);
    } finally {
      await stack.sql(`create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$ select '${JSON.stringify(stack.policy)}'::jsonb $$;`);
      await context.close();
    }
  });
});
