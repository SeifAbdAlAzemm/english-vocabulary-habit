import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { chromium, expect as baseExpect } from "@playwright/test";
import { disposableCoachStack } from "../helpers/disposable-coach-stack.mjs";
import { learningLearner, LEARNING_WORDS as WORDS } from "../helpers/learning-fixtures.mjs";
import { day7Learner, DAY7_SENTENCES } from "../helpers/day7-fixtures.mjs";

const execute = promisify(execFile), origin = "http://localhost:3002";
const expect = baseExpect.configure({ timeout: 15000 });
const literal = value => `'${String(value).replaceAll("'", "''")}'`;

test("complete regular wizard on disposable Auth/API with persisted evidence and recovery", { timeout: 1500000 }, async t => {
  const stack = await disposableCoachStack(t);
  const secrets = [stack.adminKey, stack.key];
  const redact = value => secrets.reduce((s, secret) => s.split(secret).join("[redacted]"), String(value));
  let server, browser, logs = "";
  t.after(async () => {
    await browser?.close();
    if (server && server.exitCode === null) {
      if (process.platform === "win32") await execute("taskkill", ["/pid", String(server.pid), "/t", "/f"], { windowsHide: true });
      else server.kill("SIGTERM");
    }
  });
  const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(3002, "localhost", ok); }); await new Promise(ok => probe.close(ok));
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "localhost", "--port", "3002"], {
    env: { ...process.env, ...stack.env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  });
  const collect = data => logs = (logs + data).slice(-100000); server.stdout.on("data", collect); server.stderr.on("data", collect);
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(redact(logs));
    try { if ((await fetch(origin + "/login", { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
    await new Promise(ok => setTimeout(ok, 200));
  }
  assert.ok(ready, "Fixture Next server unavailable: " + redact(logs));
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined) });
  async function actor(options) { const a = await learningLearner(stack, options); secrets.push(a.email, a.password); return a; }
  async function signIn(page, a) {
    await page.goto("/login"); await page.getByLabel("Email address").fill(a.email); await page.getByLabel("Password", { exact: true }).fill(a.password);
    await page.getByRole("button", { name: "Sign in →", exact: true }).click(); await expect(page.getByRole("heading", { name: /Small steps/ })).toBeVisible();
  }
  async function open(a) {
    const context = await browser.newContext({ baseURL: origin, timezoneId: "UTC" }); const page = await context.newPage(); await signIn(page, a); return { page, context };
  }
  async function draft(a) { const r = await a.client.from("study_sessions").select("*").eq("status", "draft").single(); assert.ifError(r.error); return r.data; }
  async function resume(page, local = false) {
    await expect(page.getByRole("button", { name: "Resume stopwatch", exact: true })).toBeEnabled();
    const recovery = page.getByRole("button", { name: local ? "Restore local work" : "Keep cloud copy", exact: true }); if (await recovery.isVisible()) await recovery.click();
  }
  async function begin(page, a, count = 2) {
    const consent = page.getByLabel("I choose exceptional new-word study today."); if (await consent.isVisible()) await consent.check();
    await page.getByRole("button", { name: "Start Your Routine Today →", exact: true }).click();
    await expect(page.getByLabel("Target word", { exact: true })).toBeVisible();
    if (count !== 2) await page.getByLabel("Words to work on this session").selectOption(String(count));
    await expect.poll(async () => (await draft(a)).chosen_words).toBe(count);
    return (await draft(a)).id;
  }
  const calls = async a => Number((await stack.sql(`select count(*) from coach_calls where user_id=${literal(a.user)};`)).trim());
  async function savedWords(a) { const r = await a.client.from("words").select("*").order("created_at"); assert.ifError(r.error); return r.data; }
  async function acquire(page, a, item) {
    await page.getByLabel("Target word", { exact: true }).fill(item.target);
    await page.getByLabel("Primary meaning", { exact: true }).fill(`Synthetic meaning for ${item.target}`);
    await page.getByLabel("Part of speech", { exact: true }).selectOption(item.target === "derive" ? "verb" : "noun");
    await page.getByLabel("One source example", { exact: true }).fill(`Synthetic source example for ${item.target}.`);
    await page.getByLabel("Source attribution / URL", { exact: true }).fill("https://example.test");
    await expect(page.getByText("Listen, say, try again.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Hide notes & write my sentence →", exact: true }).click();
    await expect(page.getByLabel("Primary meaning", { exact: true })).toHaveCount(0); await expect(page.getByLabel("One source example", { exact: true })).toHaveCount(0);
    await page.getByLabel("My first sentence", { exact: true }).fill(item.first);
    const before = await calls(a);
    await page.getByRole("button", { name: "Save word & continue to feedback →", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Feedback for ${item.target}`, exact: true })).toBeVisible();
    const p = page.getByRole("region", { name: `Day 0 Coach for ${item.target}`, exact: true });
    await expect(p.getByRole("button", { name: "Request test feedback", exact: true })).toBeEnabled(); assert.equal(await calls(a), before);
    assert.equal((await savedWords(a)).find(w => w.target === item.target).first_sentence, item.first);
    return p;
  }
  async function coach(page, a, item, { recover = false, inability = false } = {}) {
    const p = page.getByRole("region", { name: `Day 0 Coach for ${item.target}`, exact: true });
    await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await expect(p.getByText(`First assessment: ${item.score} / 2`, { exact: true })).toBeVisible();
    const word = (await savedWords(a)).find(w => w.target === item.target);
    const assessment = (await a.rpc("coach_day0_state", { p_word: word.id })).evaluation;
    if (recover) { const count = await calls(a); await page.reload(); await resume(page); await expect(p.getByText(`First assessment: ${item.score} / 2`, { exact: true })).toBeVisible(); assert.equal(await calls(a), count); }
    if (item.score === 2 && !inability) await p.getByRole("button", { name: "No correction needed", exact: true }).click();
    else if (inability) await p.getByRole("button", { name: "I can't correct it", exact: true }).click();
    else {
      await expect(p.getByRole("button", { name: "No correction needed", exact: true })).toHaveCount(0);
      await p.getByLabel(`Independent second attempt for ${item.target}`, { exact: true }).fill(item.second);
      if (recover) { await expect.poll(async () => (await draft(a)).draft.learning?.second_sentence).toBe(item.second); await page.reload(); await resume(page); await expect(p.getByLabel(`Independent second attempt for ${item.target}`, { exact: true })).toHaveValue(item.second); }
      await p.getByRole("button", { name: "Save second attempt", exact: true }).click();
    }
    await expect(p.getByRole("button", { name: "Prepare test correction", exact: true })).toBeEnabled();
    if (recover) { await page.reload(); await resume(page); await expect(p.getByRole("button", { name: "Prepare test correction", exact: true })).toBeEnabled(); }
    await p.getByRole("button", { name: "Prepare test correction", exact: true }).click(); await expect(p.getByRole("button", { name: "Reveal correction", exact: true })).toBeEnabled();
    if (recover) { const count = await calls(a); await page.reload(); await resume(page); await expect(p.getByRole("button", { name: "Reveal correction", exact: true })).toBeEnabled(); assert.equal(await calls(a), count); }
    const context = await a.rpc("coach_day0_state", { p_word: word.id }); assert.equal(context.correction, null);
    const early = await a.client.from("coach_results").select("corrected_version,explanation").eq("workflow_id", context.workflow.id).eq("stage", "correct"); assert.ifError(early.error); assert.equal(early.data.length, 0);
    await p.getByRole("button", { name: "Reveal correction", exact: true }).click();
    await expect(p.getByText("REVEALED CORRECTION · FIRST SCORE PRESERVED", { exact: true })).toBeVisible();
    const accepted = await a.rpc("coach_day0_state", { p_word: word.id }); assert.deepEqual(accepted.evaluation, assessment);
    if (item.score === 2 && !inability) assert.equal(accepted.correction.corrected_version, item.first);
    await expect(page.getByRole("button", { name: "Continue after feedback →", exact: true })).toBeEnabled();
    if (recover && item.target === "analysis") {
      // Delay an actual read response while leaving the Coach. It must not
      // refocus the old word or overwrite the next wizard screen on arrival.
      let release, observed;
      const gate = new Promise(ok => release = ok), seen = new Promise(ok => observed = ok);
      await page.route("**/session", async route => {
        const request = route.request(), body = request.postData() ?? "";
        if (request.method() !== "POST" || !request.headers()["next-action"] || !body.includes(word.id) || !/"operation"\s*:\s*"load"/.test(body)) return route.continue();
        observed(); await gate; return route.continue();
      });
      await p.getByRole("button", { name: "Refresh saved feedback", exact: true }).click(); await seen;
      await page.getByRole("button", { name: "Continue after feedback →", exact: true }).click(); release();
      await expect(page.getByLabel("Target word", { exact: true })).toBeEditable(); await page.unroute("**/session");
    } else await page.getByRole("button", { name: "Continue after feedback →", exact: true }).click();
  }
  async function practice(page, a, { recover = false } = {}) {
    const words = await savedWords(a);
    for (let i = 0; i < words.length; i++) {
      const p = page.getByRole("region", { name: "Session quick recall", exact: true });
      await expect(p.getByText(words[i].target, { exact: true })).toBeVisible();
      await expect(page.getByTestId("quick-recall-meaning")).toHaveCount(0);
      await p.getByRole("button", { name: i % 2 ? "Quick recall: Forgot" : "Quick recall: Remembered", exact: true }).click();
      await expect(p.getByRole("button", { name: "Reveal quick-recall meaning", exact: true })).toBeEnabled();
      if (recover) { await page.reload(); await resume(page); await expect(p.getByRole("button", { name: "Reveal quick-recall meaning", exact: true })).toBeEnabled(); }
      const original = (await a.client.from("day0_recalls").select("*").eq("word_id", words[i].id).single()).data;
      const s = await draft(a);
      assert.equal((await a.client.rpc("day0_practice", { p_session: s.id, p_version: s.version, p_word: words[i].id, p_step: "acknowledge", p_recall: null, p_timezone: "UTC" })).error?.code, "23514");
      await p.getByRole("button", { name: "Reveal quick-recall meaning", exact: true }).click();
      await expect(page.getByTestId("quick-recall-meaning")).toHaveText(words[i].meaning);
      if (recover) { await page.reload(); await resume(page); await expect(page.getByTestId("quick-recall-meaning")).toHaveText(words[i].meaning); }
      await p.getByRole("button", { name: "I checked the quick-recall answer", exact: true }).click();
      await expect.poll(async () => (await a.client.from("day0_recalls").select("acknowledged_at").eq("word_id", words[i].id).single()).data?.acknowledged_at ?? null).not.toBe(null);
      const checked = (await a.client.from("day0_recalls").select("*").eq("word_id", words[i].id).single()).data;
      assert.equal(checked.attempted_at, original.attempted_at); assert.equal(checked.recall, original.recall);
    }
    await expect(page.getByRole("button", { name: "Finish Session", exact: true })).toBeEnabled();
  }
  async function finish(page, a, sid, count) {
    await page.getByRole("button", { name: "Finish Session", exact: true }).click();
    await expect(page.getByText("Practice completed", { exact: true })).toBeVisible();
    const s = await a.session(sid); assert.equal(s.status, "completed"); assert.equal(s.planned_words, 2); assert.equal(s.chosen_words, count);
    assert.equal(s.completion_date, a.today); assert.equal(s.completion_timezone, "UTC");
    await page.getByText("Learning evidence & summary · read-only", { exact: true }).click();
    await expect(page.getByText(`Planned daily target: 2 words · Selected for this session: ${count} · Actual words saved: ${count}`, { exact: true })).toBeVisible();
    return s;
  }

  await t.test("two-word journey: hidden notes, paused recovery at every Coach/recall gate, offline paragraph, finish and immutable history", async () => {
    const a = await actor(), { page, context } = await open(a);
    try {
      const sid = await begin(page, a), timer = page.getByRole("timer"); await expect(timer).not.toHaveText("00:00:00");
      await page.getByRole("button", { name: "Pause stopwatch", exact: true }).click(); const paused = await timer.textContent(); await page.waitForTimeout(1100); await expect(timer).toHaveText(paused);
      for (const item of WORDS.slice(0, 2)) { await acquire(page, a, item); await coach(page, a, item, { recover: true }); }
      await expect(page.getByRole("heading", { name: "Optional connected paragraph", exact: true })).toBeVisible();
      await expect(page.getByLabel("Connected paragraph (optional)", { exact: true })).toBeEditable();
      assert.equal(await calls(a), 4);
      const paragraph = "My own optional paragraph links analysis and derive.\nKeep the exact text.";
      await context.setOffline(true); await page.getByLabel("Connected paragraph (optional)", { exact: true }).fill(paragraph); await page.waitForTimeout(1200);
      await context.setOffline(false); await page.reload(); await resume(page, true); await expect(page.getByLabel("Connected paragraph (optional)", { exact: true })).toHaveValue(paragraph); await expect(timer).toHaveText(paused);
      await page.getByRole("button", { name: "Save paragraph & continue →", exact: true }).click();
      await expect(page.getByRole("button", { name: "Quick recall: Remembered", exact: true })).toBeEnabled();
      const current = await draft(a); assert.equal((await a.client.rpc("complete_learning_session", { p_session: sid, p_version: current.version, p_intervals: [], p_timezone: "UTC" })).error?.code, "23514");
      await page.getByRole("button", { name: "Sign out", exact: true }).click(); await signIn(page, a); await page.goto("/session"); await resume(page);
      assert.equal(await calls(a), 4); await practice(page, a, { recover: true });
      const source = await savedWords(a); const closed = await finish(page, a, sid, 2); assert.equal(closed.draft.learning.connected_paragraph, paragraph);
      assert.ok(closed.intervals.reduce((sum, x) => sum + x.end - x.start, 0) > 0);
      const snapshot = await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(sid)};`);
      await page.reload(); await page.getByText("Learning evidence & summary · read-only", { exact: true }).click(); await expect(page.getByText(paragraph, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Sign out", exact: true }).click(); await signIn(page, a); await page.goto("/session");
      assert.equal(await stack.sql(`select to_jsonb(s) from study_sessions s where id=${literal(sid)};`), snapshot); assert.deepEqual(await savedWords(a), source);
      assert.equal((await a.client.from("review_attempts").select("id")).data.length, 0);
      assert.equal((await a.client.from("review_obligations").select("id")).data.length, 10);
    } catch (error) { t.diagnostic(redact(await page.locator("body").innerText())); throw error; } finally { await context.close(); }
  });

  for (const count of [1, 3]) await t.test(`explicit ${count}-word completion, paragraph skipped, with official plan remaining two`, async () => {
    const a = await actor(), { page, context } = await open(a);
    try {
      const sid = await begin(page, a, count);
      for (const item of WORDS.slice(0, count)) { await acquire(page, a, item); await coach(page, a, item, { inability: item.score === 1 }); }
      await expect(page.getByLabel("Target word", { exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Skip optional paragraph →", exact: true }).click(); await practice(page, a); const closed = await finish(page, a, sid, count);
      assert.equal(closed.draft.learning?.connected_paragraph, undefined);
      assert.equal((await a.client.from("review_obligations").select("id")).data.length, count * 5);
    } catch (error) { t.diagnostic(redact(await page.locator("body").innerText())); throw error; } finally { await context.close(); }
  });

  await t.test("review-first Day +7 partial copy rejection keeps first Forgot/remedial and permits acquisition after answer check without AI", async () => {
    const a = await day7Learner(stack, { partial: true, recall: "forgot" }); secrets.push(a.email, a.password);
    const old = await a.session(a.review);
    await a.rpc("close_study_session", { p_session_id: old.id, p_version: old.version, p_draft: old.draft, p_intervals: old.intervals, p_chosen_words: old.chosen_words, p_exceptional: old.exceptional_learning });
    await a.rpc("start_practice_session", { p_mode: "routine", p_timezone: "UTC", p_exceptional: true });
    const { page, context } = await open(a);
    try {
      await page.goto("/session"); await expect(page.getByLabel("Target word", { exact: true })).toHaveCount(0);
      const before = (await a.client.from("review_attempts").select("*").eq("id", a.attempt).single()).data;
      await page.getByLabel("New independent sentence", { exact: true }).fill(DAY7_SENTENCES.first); await page.getByRole("button", { name: "Save Day +7 first sentence", exact: true }).click();
      await expect(page.getByText(/This candidate is a copy/)).toBeVisible(); await expect(page.getByLabel("Target word", { exact: true })).toHaveCount(0);
      await page.reload(); await resume(page); await expect(page.getByLabel("New independent sentence", { exact: true })).toHaveValue(DAY7_SENTENCES.first);
      assert.deepEqual((await a.client.from("review_attempts").select("*").eq("id", a.attempt).single()).data, before);
      assert.equal((await a.client.from("review_obligations").select("id").eq("kind", "remedial")).data.length, 1);
      await page.getByLabel("New independent sentence", { exact: true }).fill(DAY7_SENTENCES.independent); await page.getByRole("button", { name: "Save Day +7 first sentence", exact: true }).click();
      await page.getByRole("button", { name: "Reveal saved answer", exact: true }).click(); await page.getByRole("button", { name: "I checked the answer and corrected mistakes", exact: true }).click();
      await expect(page.getByLabel("Target word", { exact: true })).toBeVisible(); assert.equal(await calls(a), 0);
      await expect(page.getByText("Answer checks recorded in this session: 1.", { exact: true })).toBeVisible();
      assert.equal((await a.client.from("words").select("first_sentence").eq("id", a.word.id).single()).data.first_sentence, DAY7_SENTENCES.first);
    } finally { await context.close(); }
  });

  await t.test("later-day continuation requires current reviews/date/consent and records delayed practice without rescheduling", async () => {
    const a = await actor({ recovery: true }), { page, context } = await open(a);
    try {
      const initial = await a.session(a.sid); const original = await savedWords(a);
      await page.goto("/session"); await resume(page); await coach(page, a, WORDS[0]);
      await expect(page.getByLabel("My first sentence", { exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Remembered", exact: true }).click(); await page.getByRole("button", { name: "Reveal saved answer", exact: true }).click(); await page.getByRole("button", { name: "I checked the answer and corrected mistakes", exact: true }).click();
      const consent = page.getByLabel("I choose exceptional new-word study today for this learning draft.");
      if ([5, 6].includes(new Date(a.today + "T12:00:00Z").getUTCDay())) { await expect(consent).toBeVisible(); await consent.click(); }
      await page.getByRole("button", { name: new RegExp("Use today's learning date") }).click();
      await expect(page.getByLabel("My first sentence", { exact: true })).toHaveValue(WORDS[1].first);
      await page.getByRole("button", { name: "Save word & continue to feedback →", exact: true }).click(); await coach(page, a, WORDS[1]);
      await expect(page.getByLabel("Connected paragraph (optional)", { exact: true })).toHaveValue("Preserved recovery paragraph.");
      await page.getByRole("button", { name: "Save paragraph & continue →", exact: true }).click(); await practice(page, a);
      const closed = await finish(page, a, a.sid, 2); assert.equal(closed.local_date, initial.local_date); assert.notEqual(closed.local_date, closed.completion_date);
      const q = (await a.client.from("day0_recalls").select("*").eq("word_id", a.word.id).single()).data;
      assert.equal(q.timing_class, "delayed_session_practice"); assert.equal(q.actual_date, a.today); assert.equal(q.timezone, "UTC"); assert.ok(Date.parse(q.attempted_at) <= Date.parse(q.revealed_at)); assert.ok(Date.parse(q.revealed_at) <= Date.parse(q.acknowledged_at));
      assert.equal((await savedWords(a))[0].first_sentence, original[0].first_sentence); assert.equal((await savedWords(a))[0].learn_date, original[0].learn_date);
      assert.equal((await a.client.from("review_attempts").select("id")).data.length, 1, "Quick recall creates no scheduled attempt");
      await expect(page.getByText(/delayed_session_practice — procedural recovery/)).toBeVisible();
    } catch (error) { t.diagnostic(redact(await page.locator("body").innerText())); throw error; } finally { await context.close(); }
  });

  for (const failure of ["timeout", "unknown"]) await t.test(`${failure}: saved evidence survives retry/reload and cannot complete as a false regular session`, async () => {
    const a = await actor(), { page, context } = await open(a);
    try {
      const sid = await begin(page, a, 1), item = { target: "analysis", first: failure === "timeout" ? "This synthetic analysis tests timeout." : "My analysis has no supported mock fixture." };
      const p = await acquire(page, a, item); await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await expect(p.getByText(/timed out|exact fixture is missing/)).toBeVisible();
      assert.equal((await savedWords(a))[0].first_sentence, item.first); const s = await a.session(sid);
      assert.equal((await a.client.rpc("complete_learning_session", { p_session: sid, p_version: s.version, p_intervals: s.intervals, p_timezone: "UTC" })).error?.code, "23514");
      await page.reload(); await resume(page); await expect(p.getByText(/Feedback is pending after/)).toBeVisible(); await expect(page.getByRole("button", { name: "Finish Session", exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Close unfinished session", exact: true }).click(); await page.getByRole("button", { name: "Close & keep history", exact: true }).click(); await expect(page.getByText("Closed unfinished", { exact: true })).toBeVisible();
      const closed = await a.session(sid); assert.equal(closed.status, "closed_incomplete");
      // The existing completion-evidence trigger can reject before the closed
      // row trigger. Either refusal must preserve the entire historical row.
      assert.ok(["23514", "55000"].includes((await a.client.rpc("complete_learning_session", { p_session: sid, p_version: closed.version, p_intervals: closed.intervals, p_timezone: "UTC" })).error?.code)); assert.deepEqual(await a.session(sid), closed);
    } finally { await context.close(); }
  });

  await t.test("unfinished independent self-correction draft remains inspectable in immutable closed history", async () => {
    const a = await actor(), { page, context } = await open(a);
    try {
      const sid = await begin(page, a, 1), p = await acquire(page, a, WORDS[1]);
      await p.getByRole("button", { name: "Request test feedback", exact: true }).click(); await expect(p.getByText("First assessment: 1 / 2", { exact: true })).toBeVisible();
      const text = "My own unfinished independent correction draft.";
      await p.getByLabel("Independent second attempt for derive", { exact: true }).fill(text);
      await expect.poll(async () => (await draft(a)).draft.learning?.second_sentence).toBe(text);
      await page.getByRole("button", { name: "Close unfinished session", exact: true }).click(); await page.getByRole("button", { name: "Close & keep history", exact: true }).click();
      await expect(page.getByText("Closed unfinished", { exact: true })).toBeVisible();
      await page.getByText("Preserved unfinished work · read-only", { exact: true }).click(); await expect(page.getByText(`Unsubmitted self-correction draft: ${text}`, { exact: true })).toBeVisible();
      const closed = await a.session(sid); assert.equal(closed.draft.learning.second_sentence, text); assert.equal(closed.status, "closed_incomplete");
      const w = (await savedWords(a))[0]; assert.equal((await a.rpc("coach_day0_state", { p_word: w.id })).workflow.choice_kind, null); assert.equal(await calls(a), 1);
    } finally { await context.close(); }
  });

  await t.test("real authenticated ownership, anonymous Server Action denial and stale two-tab session writes", async () => {
    const a = await actor(), b = await actor(), first = await open(a), second = await open(b); let captured;
    try {
      const sid = await begin(first.page, a, 1), other = await begin(second.page, b, 1), s = await a.session(sid), candidate = a.input(WORDS[0]);
      assert.equal((await b.client.rpc("save_learning_word", { p_session: sid, p_version: s.version, p_word: candidate, p_intervals: [], p_timezone: "UTC", p_exceptional: true })).error?.code, "42501");
      assert.equal((await b.client.rpc("complete_learning_session", { p_session: sid, p_version: s.version, p_intervals: [], p_timezone: "UTC" })).error?.code, "42501");
      await second.page.route("**/session", async route => { const request = route.request(), body = request.postData() ?? ""; if (request.method() !== "POST" || !request.headers()["next-action"] || !body.includes(other)) return route.continue(); captured = { body, action: request.headers()["next-action"], type: request.headers()["content-type"] }; return route.continue({ postData: body.replace(other, sid) }); });
      await second.page.getByRole("button", { name: "Refresh saved learning evidence", exact: true }).click(); await expect(second.page.getByText(/Saved learning evidence is unavailable/)).toBeVisible(); await second.page.unroute("**/session"); assert.ok(captured);
      const anon = await browser.newContext(); try { const r = await anon.request.post(origin + "/session", { data: captured.body, maxRedirects: 0, headers: { "Next-Action": captured.action, "Content-Type": captured.type, Origin: origin } }); assert.ok(r.headers()["x-action-redirect"]?.includes("/login") || [303, 307, 308].includes(r.status()) && r.headers().location?.includes("/login")); } finally { await anon.close(); }
      const stale = await a.session(sid); const changed = await a.client.from("study_sessions").update({ chosen_words: 2 }).eq("id", sid); assert.ifError(changed.error);
      const third = await open(a); try { await third.page.goto("/session"); await expect(third.page.getByLabel("Words to work on this session")).toHaveValue("2"); } finally { await third.context.close(); }
      assert.equal((await a.client.rpc("save_learning_word", { p_session: sid, p_version: stale.version, p_word: candidate, p_intervals: [], p_timezone: "UTC", p_exceptional: true })).error?.code, "40001");
      await first.page.getByLabel("Primary meaning", { exact: true }).fill("Unsynced text from the stale first tab"); await first.page.getByRole("button", { name: "Retry draft sync", exact: true }).click(); await expect(first.page.getByText(/This draft changed elsewhere/)).toBeVisible();
      assert.equal((await savedWords(a)).length, 0); assert.equal((await a.session(sid)).chosen_words, 2);
    } finally { await first.context.close(); await second.context.close(); }
  });
});
