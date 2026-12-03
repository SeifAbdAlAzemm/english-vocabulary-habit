import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { identitySchema, migrationSql, identity, learnerA, learnerB, word, save } from "./helpers/database.mjs";
import { policy, row } from "./helpers/coach.mjs";
import { runDay0 } from "../src/features/coach/service.ts";
import { parseDay0Request, day0View } from "../src/features/coach/contracts.ts";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { createFakeProvider, FAKE_PROVENANCE } from "../src/features/coach/engine/fake.ts";
import { VERSIONS, PROMPT_VERSIONS } from "../src/features/coach/engine/config.ts";
import { DAY0_MOCK_FIXTURES } from "../src/features/coach/mock-fixtures.ts";
import { disposableMockAllowed } from "../src/features/coach/offline-config.ts";

test("mock enablement fails closed for production, hosted/default endpoints, absent credentials and fixture mismatch", () => {
  const id = `coach_m4_${randomUUID().replaceAll("-", "")}`;
  const valid = { nodeEnv: "development", enabled: "1", fixtureId: id, credentialPresent: true, url: "http://127.0.0.1:55321" };
  assert.equal(disposableMockAllowed(valid, id), true);
  for (const patch of [{ nodeEnv: "production" }, { enabled: undefined }, { fixtureId: "wrong" }, { credentialPresent: false },
    { url: "https://example.supabase.co" }, { url: "http://localhost:54321" }, { url: "http://127.0.0.1:55321/path" }, { url: "http://user:password@127.0.0.1:55321" }])
    assert.equal(disposableMockAllowed({ ...valid, ...patch }, id), false);
  assert.equal(disposableMockAllowed(valid, null), false);
});

test("Day 0 request contract rejects forged owner/results and invalid choices", () => {
  const id = randomUUID();
  for (const data of [{ operation: "load", user_id: learnerA }, { operation: "evaluate", key: randomUUID(), timezone: "UTC", score: 2 },
    { operation: "choose", key: randomUUID(), timezone: "UTC", choice: { kind: "cant_correct", second_sentence: "Forged" } },
    { operation: "correct", key: randomUUID(), timezone: "invalid/timezone" }, { operation: "reveal", timezone: "UTC", correction: "Forged" }])
    assert.throws(() => parseDay0Request(id, data));
  assert.deepEqual(parseDay0Request(id, { operation: "load" }), { operation: "load" });
});

test("Day 0 orchestration against disposable PostgreSQL evidence, using exact offline fixtures", async t => {
  const db = new PGlite(); t.after(() => db.close()); await db.exec(identitySchema); await db.exec(await migrationSql());
  const fixtureId = `coach_m4_${randomUUID().replaceAll("-", "")}`;
  const operation = name => ({ operation: name, key: randomUUID(), timezone: "UTC" });
  async function setup(target = "analysis", sentence = "My analysis explains the weekly results.", config = {}) {
    await db.query("reset role"); await db.query("truncate auth.users cascade"); await db.query("insert into auth.users values($1),($2)", [learnerA, learnerB]);
    await policy(db, { fixture_id: fixtureId, provider: FAKE_PROVENANCE.provider, model: FAKE_PROVENANCE.model, engine_version: VERSIONS.engine,
      prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema, ...config });
    await identity(db, learnerA);
    const today = (await row(db, "select learner_today('UTC')::text d")).d;
    const session = (await row(db, "select start_study_session($1,true) id", [today])).id;
    const original = { ...word(target), learn_date: today, first_sentence: sentence };
    await save(db, session, 0, original);
    async function learnerQuery(sql, args) { await identity(db, learnerA); return db.query(sql, args); }
    async function trustedQuery(sql, args) { await identity(db, "", "service_role"); return db.query(sql, args); }
    const repo = {
      load: async () => (await learnerQuery("select coach_day0_state($1) v", [original.id])).rows[0].v,
      providerAllowed: state => state.fixture_id === fixtureId,
      open: async () => (await trustedQuery("select coach_open($1,'day0',$2) id", [learnerA, original.id])).rows[0].id,
      claim: async (wf, stage, key, timezone) => (await trustedQuery("select coach_claim($1,$2,$3,$4,$5) v", [learnerA, wf, stage, key, timezone])).rows[0].v,
      finish: async (call, result, error, usage = {}) => { await trustedQuery("select coach_finish($1,$2,$3,$4::jsonb,$5,$6::jsonb)", [learnerA, call.call_id, call.lease_token, result === null ? null : JSON.stringify(result), error ?? null, JSON.stringify(usage)]); },
      choose: async (wf, key, choice, timezone) => { await learnerQuery("select coach_choose($1,$2,$3,$4,$5)", [wf, key, choice.kind, choice.kind === "second_attempt" ? choice.second_sentence : null, timezone]); },
      reveal: async (wf, timezone) => { await learnerQuery("select coach_reveal($1,$2)", [wf, timezone]); },
    };
    let calls = 0;
    const engine = config => createCoachEngine(async request => { calls++; return createFakeProvider(DAY0_MOCK_FIXTURES)(request); }, config);
    const run = request => runDay0(repo, request, engine);
    return { repo, run, engine, original, calls: () => calls, session };
  }
  await t.test("server diagnostics identify rejection without exposing response text or changing failed accounting", async () => {
    const f = await setup(), lines = [], warn = console.warn;
    const secret = "SYNTHETIC_PRIVATE_PROVIDER_PAYLOAD";
    console.warn = line => lines.push(line);
    try {
      const response = await runDay0(f.repo, operation("evaluate"), config => createCoachEngine(async () => ({ status: "completed", provenance: FAKE_PROVENANCE,
        output: { score: secret, reason: secret, hints: [], issues: [] } }), config));
      assert.equal(response.notice.code, "invalid_output"); assert.equal(response.state.evaluation, null);
      assert.equal(lines.length, 1); assert.match(lines[0], /^COACH_DIAGNOSTIC /); assert.ok(!lines[0].includes(secret));
      assert.ok(!lines[0].includes(f.original.first_sentence)); assert.ok(!lines[0].includes(learnerA));
      const diagnostic = JSON.parse(lines[0].slice("COACH_DIAGNOSTIC ".length));
      assert.equal(diagnostic.category, "schema_validation"); assert.deepEqual(diagnostic.issues, [{ rule: "enum", path: "$.score" }]);
      assert.ok(!JSON.stringify(response).includes("diagnostic")); assert.ok(!JSON.stringify(response).includes(secret));
      assert.equal((await f.repo.load()).transport.error_class, "invalid_output");
      assert.equal((await row(db, "select count(*)::int n from coach_calls where status='failed'")).n, 1);
    } finally { console.warn = warn; }
  });
  await t.test("score 2, zero hints, persisted choice, accepted hidden correction, reveal, reload and immutable provenance", async () => {
    const f = await setup(); const before = (await row(db, "select to_jsonb(s) v from study_sessions s where id=$1", [f.session])).v;
    assert.equal((await f.run(operation("correct"))).notice.code, "invalid_transition");
    let response = await f.run(operation("evaluate")); assert.equal(response.state.evaluation.score, 2); assert.deepEqual(response.state.evaluation.hints, []);
    response = await f.run(operation("evaluate")); assert.equal(f.calls(), 1); assert.equal(response.notice, null);
    response = await f.run({ ...operation("choose"), choice: { kind: "no_correction_needed" } }); assert.equal(response.state.stage, "awaiting_correction");
    assert.equal((await f.run({ ...operation("choose"), choice: { kind: "cant_correct" } })).notice.code, "choice_conflict");
    response = await f.run(operation("correct")); assert.equal(response.state.stage, "correction_ready"); assert.equal(response.state.correction, null);
    assert.equal((await f.run({ operation: "load" })).state.correction, null);
    assert.equal((await db.query("select corrected_version from coach_calls where stage='correct'")).rows.length, 0);
    response = await f.run({ operation: "reveal", timezone: "UTC" }); assert.equal(response.state.correction.corrected_version, f.original.first_sentence);
    const timestamp = response.state.revealed_at;
    assert.equal((await f.run({ operation: "reveal", timezone: "UTC" })).state.revealed_at, timestamp);
    await f.run(operation("correct")); assert.equal(f.calls(), 2);
    assert.equal(response.state.provenance.engine_version, VERSIONS.engine); assert.equal(response.state.provenance.prompt_version, PROMPT_VERSIONS.evaluate);
    assert.equal((await row(db, "select to_jsonb(s) v from study_sessions s where id=$1", [f.session])).v.version, before.version);
    assert.deepEqual((await row(db, "select to_jsonb(s) v from study_sessions s where id=$1", [f.session])).v, before);
    assert.equal((await row(db, "select first_sentence from words where id=$1", [f.original.id])).first_sentence, f.original.first_sentence);
    const state = await f.repo.load(); assert.equal(day0View({ ...state, workflow: { ...state.workflow, correction_revealed_at: null } }).correction, null, "DTO masks even a malformed early correction projection");
  });
  await t.test("service sends the canonical capitalized target and exact first sentence unchanged to the engine", async () => {
    const f = await setup("Analysis"); const inputs = [];
    const response = await runDay0(f.repo, operation("evaluate"), config => createCoachEngine(async request => {
      inputs.push(JSON.parse(request.input_json));
      return createFakeProvider(DAY0_MOCK_FIXTURES)(request);
    }, config));
    assert.deepEqual(inputs, [{ purpose: "day0", target_word: "Analysis", first_sentence: f.original.first_sentence }]);
    assert.equal(response.state.evaluation?.score, 2);
    assert.equal((await f.repo.load()).word.target, "Analysis");
    assert.equal((await f.repo.load()).word.first_sentence, f.original.first_sentence);
  });
  await t.test("score 0 requires genuine second evidence and preserves the first score", async () => {
    const f = await setup("policy", "The team discussed its plans yesterday."); await f.run(operation("evaluate"));
    assert.equal((await f.run({ ...operation("choose"), choice: { kind: "no_correction_needed" } })).notice.code, "invalid_transition");
    assert.equal((await f.run({ ...operation("choose"), choice: { kind: "second_attempt", second_sentence: f.original.first_sentence } })).notice.code, "invalid_transition");
    await f.run({ ...operation("choose"), choice: { kind: "second_attempt", second_sentence: "The team discussed its policy yesterday." } });
    assert.equal((await f.run({ operation: "load" })).state.choice.second_sentence, "The team discussed its policy yesterday.");
    await f.run(operation("correct")); const response = await f.run({ operation: "reveal", timezone: "UTC" });
    assert.equal(response.state.evaluation.score, 0); assert.equal(response.state.correction.corrected_version, "The team discussed its policy yesterday.");
  });
  await t.test("score 1 explicit inability is persisted before correction", async () => {
    const f = await setup("derive", "We derive our estimate of last month's measurements."); await f.run(operation("evaluate"));
    await f.run({ ...operation("choose"), choice: { kind: "cant_correct" } }); await f.run(operation("correct"));
    const response = await f.run({ operation: "reveal", timezone: "UTC" }); assert.equal(response.state.evaluation.score, 1); assert.match(response.state.correction.corrected_version, /from last month's/);
  });
  for (const code of ["timeout", "rate_limited", "refusal", "provider_unavailable", "invalid_output", "configuration_missing"]) await t.test(`classified ${code} never becomes an assessment`, async () => {
    const sentence = code === "invalid_output" ? "This synthetic analysis tests invalid output." : code === "configuration_missing" ? "An unknown analysis sentence has no fixture." : `This synthetic analysis tests ${code}.`;
    const f = await setup("analysis", sentence); const response = await f.run(operation("evaluate")); assert.equal(response.notice.code, code); assert.equal(response.state.evaluation, null);
    assert.equal((await f.repo.load()).transport.error_class, code); assert.equal((await f.repo.load()).word.first_sentence, sentence);
  });
  await t.test("missing mock configuration never opens, claims or calls", async () => {
    for(const allowed of [()=>false,async()=>false]){
      const f = await setup(); f.repo.providerAllowed = allowed;
      assert.equal((await f.run(operation("evaluate"))).notice.code, "configuration_missing"); assert.equal(f.calls(), 0); assert.equal((await f.repo.load()).workflow, null);
    }
  });
  await t.test("provider success plus failed commit returns no unofficial score and explicit retry recovers", async () => {
    const f = await setup(); const finish = f.repo.finish; let fail = true;
    f.repo.finish = async (...args) => { if (args[1] && fail) { fail = false; throw new Error("Injected commit failure"); } return finish(...args); };
    const response = await f.run(operation("evaluate")); assert.equal(response.notice.code, "commit_failed"); assert.equal(response.state.evaluation, null);
    assert.equal((await f.repo.load()).transport.error_class, "commit_failed"); assert.equal((await f.run(operation("evaluate"))).state.evaluation.score, 2); assert.equal(f.calls(), 2);
  });
  await t.test("lost response after successful commit reads accepted evidence instead of calling again", async () => {
    const f = await setup(); const finish = f.repo.finish;
    f.repo.finish = async (...args) => { await finish(...args); throw new Error("Injected lost response"); };
    const request = operation("evaluate"); assert.equal((await f.run(request)).state.evaluation.score, 2); assert.equal((await f.run(request)).state.evaluation.score, 2); assert.equal(f.calls(), 1);
  });
  await t.test("existing exclusive claim returns in progress without a second engine invocation", async () => {
    const f = await setup(); const wf = await f.repo.open(); const key = randomUUID(); await f.repo.claim(wf, "evaluate", key, "UTC");
    assert.equal((await f.run(operation("evaluate"))).notice.code, "in_progress"); assert.equal((await f.run({ ...operation("evaluate"), key })).notice.code, "in_progress"); assert.equal(f.calls(), 0);
  });
  await t.test("expired lease rejects a late commit; a fresh explicit request recovers", async () => {
    const f = await setup("analysis", "My analysis explains the weekly results.", { lease_ms: 100, timeout_ms: 50 });
    const finish = f.repo.finish; let delay = true;
    f.repo.finish = async (...args) => { if (args[1] && delay) { delay = false; await new Promise(resolve => setTimeout(resolve, 130)); } return finish(...args); };
    assert.equal((await f.run(operation("evaluate"))).state.evaluation, null);
    assert.equal((await f.repo.load()).transport.status, "expired");
    await policy(db, { fixture_id: fixtureId, provider: FAKE_PROVENANCE.provider, model: FAKE_PROVENANCE.model, engine_version: VERSIONS.engine,
      prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema });
    assert.equal((await f.run(operation("evaluate"))).state.evaluation.score, 2);
  });
});
