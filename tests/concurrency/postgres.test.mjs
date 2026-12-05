import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, basename } from "node:path";
import { createServer } from "node:net";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { close, identity, identitySchema, insertWord, learnerA, learnerB, migrationSql, save, session, start, word } from "../helpers/database.mjs";
import { coachContract, fixture, open, claim, finish, feedbackWord, recall as day0Recall, row, policy } from "../helpers/coach.mjs";
import { pilotPolicySQL, freePilotPolicySQL } from "../../src/features/coach/pilot-policy.ts";
import { adminContract } from "../helpers/admin-contract.mjs";
import { testEnvironment } from "../helpers/test-environment.mjs";

const execute = promisify(execFile);
async function run(file, args) {
  return execute(file, args, { env:testEnvironment(),windowsHide: true, timeout: 30000 });
}
async function postgresBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const windowsBin = "C:/Program Files/PostgreSQL/17/bin";
  if (process.platform === "win32" && existsSync(join(windowsBin, "initdb.exe"))) return windowsBin;
  try { return (await run("pg_config", ["--bindir"])).stdout.trim(); }
  catch { throw new Error("Install native PostgreSQL 17+ and set PG_BIN to its bin directory to run the multi-connection tests."); }
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test("real PostgreSQL connections serialize lifecycle and word-limit races", { timeout: 240000 }, async t => {
  const bin = await postgresBin();
  const executable = name => join(bin, `${name}${process.platform === "win32" ? ".exe" : ""}`);
  // Dedicated, ephemeral cluster, bound to loopback. No hosted URL or credentials.
  const root = await mkdtemp(join(tmpdir(), "vocabulary-habit-pg-test-"));
  const data = join(root, "data");
  const port = await freePort();
  const clients = new Set();
  let started = false;
  t.after(async () => {
    await Promise.allSettled([...clients].map(client => client.end()));
    if (started) await run(executable("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"]);
    // Check the resolved deletion target is exactly our freshly created temp child.
    const target = resolve(root);
    if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("vocabulary-habit-pg-test-")) throw new Error("Unexpected PostgreSQL test cleanup path");
    await rm(target, { recursive: true, force: true });
  });
  await run(executable("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"]);
  await run(executable("pg_ctl"), ["-D", data, "-l", join(root, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port} -F -c max_connections=12`, "-w", "start"]);
  started = true;
  async function connect(learner) {
    const client = new pg.Client({ host: "127.0.0.1", port, user: "postgres", database: "postgres", connectionTimeoutMillis: 5000, query_timeout: 10000 });
    clients.add(client); await client.connect();
    if (learner) await identity(client, learner);
    return client;
  }
  const admin = await connect();
  await admin.query(identitySchema);
  await admin.query(await migrationSql(true));
  await admin.query("insert into auth.users values ($1), ($2)", [learnerA, learnerB]);
  const a = await connect(learnerA);
  const b = await connect(learnerA);
  const bPid = (await b.query("select pg_backend_pid() as pid")).rows[0].pid;
  async function waitForBlocked() {
    await admin.query("reset role");
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const result = await admin.query("select wait_event_type from pg_stat_activity where pid = $1", [bPid]);
      if (result.rows[0]?.wait_event_type === "Lock") return;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error("The competing connection did not block on a database lock");
  }
  function outcome(promise) { return promise.then(result => ({ result }), error => ({ error })); }
  async function fresh(chosen = 1) {
    await a.query("rollback"); await b.query("rollback");
    await admin.query("truncate auth.users cascade");
    await admin.query("insert into auth.users values ($1), ($2)", [learnerA, learnerB]);
    await identity(a, learnerA); await identity(b, learnerA);
    const id = await start(a);
    await a.query("update study_sessions set chosen_words = $1 where id = $2", [chosen, id]);
    return id;
  }
  const count = async id => (await a.query("select count(*)::int as n from words where session_id = $1", [id])).rows[0].n;

  await t.test("simultaneous starts return the same active draft", async () => {
    await admin.query("truncate auth.users cascade");
    await admin.query("insert into auth.users values ($1), ($2)", [learnerA, learnerB]);
    await a.query("begin");
    const first = await start(a);
    const competing = outcome(start(b));
    await waitForBlocked();
    await a.query("commit");
    const second = await competing;
    assert.ifError(second.error); assert.equal(second.result, first);
    assert.equal((await a.query("select count(*)::int as n from study_sessions")).rows[0].n, 1);
  });
  await t.test("start retries when the conflicting draft closes during its locked lookup", async () => {
    const previousId = await fresh(2);
    // B's INSERT sees the committed unique conflict, then its SELECT FOR UPDATE
    // must wait for A. A closes that row before releasing it, so B's lookup
    // no longer matches status='draft' and must retry the INSERT.
    await a.query("begin");
    await a.query("select id from study_sessions where id = $1 for update", [previousId]);
    const competing = outcome(start(b));
    await waitForBlocked();
    await close(a, await session(a, previousId));
    await a.query("commit");
    const next = await competing;
    assert.ifError(next.error);
    assert.match(next.result, /^[0-9a-f-]{36}$/);
    assert.notEqual(next.result, previousId);
    assert.equal((await session(a, previousId)).status, "closed_incomplete");
    assert.equal((await session(a, next.result)).status, "draft");
    assert.equal(await start(a), next.result);
    assert.equal((await a.query("select count(*)::int as n from study_sessions where status = 'draft'")).rows[0].n, 1);
    assert.equal((await a.query("select count(*)::int as n from study_sessions")).rows[0].n, 2);
  });
  await t.test("direct concurrent inserts competing for the last slot cannot exceed the selected count", async () => {
    const id = await fresh(1);
    await a.query("begin"); await insertWord(a, id, word("winner"));
    const competing = outcome(insertWord(b, id, word("loser")));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.constraint, "session_word_limit");
    assert.equal(await count(id), 1);
  });
  await t.test("concurrent RPC retries insert only once, preserving the exact first sentence", async () => {
    const id = await fresh(1); const original = word();
    const version = (await session(a, id)).version;
    await a.query("begin"); await save(a, id, version, original);
    const competing = outcome(save(b, id, version, original));
    await waitForBlocked(); await a.query("commit");
    const retried = await competing;
    assert.ifError(retried.error); assert.equal(retried.result.rows[0].id, original.id);
    assert.equal(await count(id), 1);
    assert.equal((await a.query("select first_sentence from words")).rows[0].first_sentence, original.first_sentence);
  });
  await t.test("different RPC saves cannot use a stale version to bypass the last slot", async () => {
    const id = await fresh(1); const version = (await session(a, id)).version;
    await a.query("begin"); await save(a, id, version, word("winner"));
    const competing = outcome(save(b, id, version, word("loser")));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code, "40001");
    await assert.rejects(save(b, id, (await session(b, id)).version, word("retry-new-version")), e => e.constraint === "session_word_limit");
    assert.equal(await count(id), 1);
  });
  await t.test("a count reduction waits for the insert and rejects an invalid reduction", async () => {
    const id = await fresh(2); await insertWord(a, id, word("first"));
    await a.query("begin"); await insertWord(a, id, word("second"));
    const competing = outcome(b.query("update study_sessions set chosen_words = 1 where id = $1", [id]));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.constraint, "session_word_limit");
    assert.equal((await session(a, id)).chosen_words, 2);
    assert.equal(await count(id), 2);
  });
  await t.test("an insert cannot race past closing; history remains unchanged", async () => {
    const id = await fresh(2); const snapshot = await session(a, id);
    await a.query("begin"); await close(a, snapshot);
    const competing = outcome(insertWord(b, id));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code, "42501");
    assert.equal((await session(a, id)).status, "closed_incomplete");
    assert.equal(await count(id), 0);
    assert.notEqual(await start(a), id);
  });
  await t.test("closing with a stale snapshot waits for the insert and fails without losing the word", async () => {
    const id = await fresh(2); const snapshot = await session(a, id);
    await a.query("begin"); await insertWord(a, id);
    const competing = outcome(close(b, snapshot));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code, "40001");
    assert.equal((await session(a, id)).status, "draft");
    assert.equal(await count(id), 1);
  });
  for (const isolation of ["repeatable read", "serializable"]) {
    await t.test(`${isolation} snapshots cannot bypass the count with a stale read`, async () => {
      const id = await fresh(1);
      await a.query(`begin isolation level ${isolation}`);
      assert.equal(await count(id), 0); // Establish A's snapshot before B commits.
      await insertWord(b, id, word("committed-first"));
      await assert.rejects(insertWord(a, id, word("stale-snapshot")), e => e.code === "40001");
      await a.query("rollback");
      assert.equal(await count(id), 1);
    });
  }

  async function reviewFixture() {
    const id = await fresh(1);
    const w = { ...word(), learn_date: "2000-01-02" };
    await save(a, id, (await session(a,id)).version, w);
    await close(a, await session(a,id));
    const sid = (await a.query("select start_practice_session('review','UTC',false) id")).rows[0].id;
    return { sid, wid: w.id, due: "2000-01-03", version: (await session(a,sid)).version };
  }
  function recall(client, f, id = randomUUID(), result = "forgot") {
    return client.query("select record_review($1,$2,$3,$4,$5,$6,null,'UTC','[]'::jsonb) id", [id,f.sid,f.version,f.wid,f.due,result]);
  }
  await t.test("concurrent first recalls return one immutable result and one next-day remedial", async () => {
    const f=await reviewFixture(); await a.query("begin");
    const first=(await recall(a,f)).rows[0].id;
    const competing=outcome(recall(b,f,randomUUID(),"remembered"));
    await waitForBlocked(); await a.query("commit");
    const retried=await competing; assert.ifError(retried.error); assert.equal(retried.result.rows[0].id,first);
    assert.equal((await a.query("select count(*)::int n from review_attempts")).rows[0].n,1);
    assert.equal((await a.query("select recall from review_attempts")).rows[0].recall,"forgot");
    assert.equal((await a.query("select count(*)::int n from review_obligations where kind='remedial'")).rows[0].n,1);
  });
  await t.test("review save wins against stale closing without losing the first result", async () => {
    const f=await reviewFixture(); const snapshot=await session(a,f.sid);
    await a.query("begin"); await recall(a,f);
    const competing=outcome(close(b,snapshot)); await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code,"40001");
    assert.equal((await session(a,f.sid)).status,"draft");
    assert.equal((await a.query("select count(*)::int n from review_attempts")).rows[0].n,1);
  });
  await t.test("closing wins against a fresh recall; no evidence can leak into closed history", async () => {
    const f=await reviewFixture(); await a.query("begin"); await close(a,await session(a,f.sid));
    const competing=outcome(recall(b,f)); await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code,"55000");
    assert.equal((await a.query("select count(*)::int n from review_attempts")).rows[0].n,0);
  });
  await t.test("concurrent Day +7 sentences preserve exactly the first version", async () => {
    const f={...await reviewFixture(),due:"2000-01-09"};
    const aid=(await recall(a,f,randomUUID(),"remembered")).rows[0].id;
    const version=(await session(a,f.sid)).version;
    const production=(client,text)=>client.query("select finish_review_feedback($1,$2,$3,$4,false,'UTC')",[aid,f.sid,version,text]);
    await a.query("begin"); await production(a,"  First independent sentence.  ");
    const competing=outcome(production(b,"Replacement")); await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code,"40001");
    assert.equal((await a.query("select first_sentence from review_productions")).rows[0].first_sentence,"  First independent sentence.  ");
  });
  await t.test("final feedback and session completion serialize without awarding unchecked reviews", async () => {
    const f=await reviewFixture(); const ids=[];
    const obligations=(await a.query("select id,due_date::text due_date,checkpoint from review_obligations order by due_date")).rows;
    for(const o of obligations) {
      const aid=(await a.query("select record_review($1,$2,$3,$4,$5,'remembered',$6,'UTC','[]') id",[randomUUID(),f.sid,(await session(a,f.sid)).version,f.wid,o.due_date,o.checkpoint===7?'My independent sentence.':null])).rows[0].id;
      ids.push(aid); await a.query("select reveal_review_answer($1)",[aid]);
    }
    async function acknowledge(aid) {
      return a.query("select finish_review_feedback($1,$2,$3,null,true,'UTC')",[aid,f.sid,(await session(a,f.sid)).version]);
    }
    await acknowledge(ids[0]);
    const finish=(client,version)=>client.query("select complete_practice_session($1,$2,'[]')",[f.sid,version]);
    await assert.rejects(finish(a,(await session(a,f.sid)).version),e=>e.code==='23514');
    for(const aid of ids.slice(1,-1)) await acknowledge(aid);
    const staleVersion=(await session(a,f.sid)).version;
    await a.query("begin"); await acknowledge(ids.at(-1));
    const competing=outcome(finish(b,staleVersion));
    await waitForBlocked(); await a.query("commit");
    assert.equal((await competing).error?.code,"40001");
    assert.equal((await session(a,f.sid)).status,"draft");
    await finish(b,(await session(b,f.sid)).version);
    assert.equal((await session(a,f.sid)).status,"completed");
    assert.equal((await a.query("select count(*)::int n from review_schedule where completed")).rows[0].n,5);
  });

  await coachContract(t,admin);

  await t.test("two trusted connections claim and commit only one official evaluation",async()=>{
    const f=await fixture(admin); const wf=await open(admin,f.words[0].id);
    await identity(a,"","service_role"); await identity(b,"","service_role");
    await a.query("begin");
    const first=await claim(a,wf);
    const competing=outcome(claim(b,wf)); await waitForBlocked(); await a.query("commit");
    const other=await competing; assert.ifError(other.error); assert.equal(other.result.status,"in_progress");
    await a.query("begin");
    await finish(a,first,{score:2,reason:"Synthetic concurrent evaluation",hints:[],issues:[]});
    const commitRetry=outcome(finish(b,first,{score:0,reason:"Must not replace",hints:[],issues:[]}));
    await waitForBlocked(); await a.query("commit"); assert.ifError((await commitRetry).error);
    await admin.query("reset role");
    assert.equal((await row(admin,"select count(*)::int n from coach_calls where status='accepted'")).n,1);
    assert.equal((await row(admin,"select score from coach_calls where status='accepted'")).score,2);
  });
  await t.test("expired claim is reclaimed, stale provider commit rejected and caps retained",async()=>{
    const f=await fixture(admin); const wf=await open(admin,f.words[0].id);
    await policy(admin,{lease_ms:60,timeout_ms:1});
    const old=await claim(a,wf);
    await new Promise(resolve=>setTimeout(resolve,100));
    await policy(admin); const replacement=await claim(b,wf);
    assert.equal(replacement.status,"claimed"); assert.notEqual(replacement.call_id,old.call_id);
    await assert.rejects(finish(a,old,{score:0,reason:"Late",hints:[],issues:[]}),e=>e.code==="55000");
    await finish(b,replacement,{score:1,reason:"Current",hints:[],issues:[]});
    await admin.query("reset role");
    assert.deepEqual((await admin.query("select status from coach_calls order by attempt_number")).rows.map(r=>r.status),["expired","accepted"]);
  });
  await t.test("competing learner choices are write-once and final recall check serializes completion",async()=>{
    const f=await fixture(admin); const wf=await open(admin,f.words[0].id); const c=await claim(admin,wf);
    await finish(admin,c,{score:2,reason:"Synthetic",hints:[],issues:[]});
    await identity(a,learnerA); await identity(b,learnerA);
    await a.query("begin");
    await a.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')",[wf,randomUUID()]);
    const choose=outcome(b.query("select coach_choose($1,$2,'cant_correct',null,'UTC')",[wf,randomUUID()]));
    await waitForBlocked(); await a.query("commit"); assert.equal((await choose).error?.code,"23514");
    const correction=await claim(admin,wf,"correct");
    await finish(admin,correction,{corrected_version:f.words[0].first_sentence,explanation:"Synthetic"});
    await identity(admin,learnerA); await admin.query("select coach_reveal($1,'UTC')",[wf]);
    await day0Recall(admin,f.sid,f.words[0].id); await day0Recall(admin,f.sid,f.words[0].id,"reveal");
    const before=await session(a,f.sid);
    await a.query("begin");
    await a.query("select day0_practice($1,$2,$3,'acknowledge',null,'UTC')",[f.sid,before.version,f.words[0].id]);
    const completing=outcome(b.query("select complete_learning_session($1,$2,'[]','UTC')",[f.sid,before.version]));
    await waitForBlocked(); await a.query("commit"); assert.equal((await completing).error?.code,"40001");
    await b.query("select complete_learning_session($1,$2,'[]','UTC')",[f.sid,(await session(b,f.sid)).version]);
    assert.equal((await session(b,f.sid)).status,"completed");
  });
  for(const isolation of ["repeatable read","serializable"]) {
    await t.test(`${isolation} claims cannot exceed the shared owner budget`,async()=>{
      const f=await fixture(admin,2); const w1=await open(admin,f.words[0].id); const w2=await open(admin,f.words[1].id);
      await policy(admin,{max_calls:1});
      await identity(a,"","service_role"); await identity(b,"","service_role");
      await a.query(`begin isolation level ${isolation}`);
      await a.query("select 1 from pg_catalog.pg_class limit 1");
      assert.equal((await claim(b,w2)).status,"claimed");
      const result=await outcome(a.query("select coach_claim($1,$2,'evaluate',$3,'UTC')",[learnerA,w1,randomUUID()]));
      assert.equal(result.error?.code,"40001"); await a.query("rollback");
      assert.equal((await claim(a,w1)).status,"budget_exhausted");
    });
  }
  await t.test("read committed cross-workflow claims preserve revisions without overspending the owner budget",async()=>{
    const f=await fixture(admin,2); const w1=await open(admin,f.words[0].id); const w2=await open(admin,f.words[1].id);
    await policy(admin,{max_calls:1});
    const before=(await admin.query("select * from coach_workflows order by id")).rows;
    await identity(a,"","service_role"); await identity(b,"","service_role");
    await a.query("begin isolation level read committed");
    assert.equal((await claim(a,w1)).status,"claimed");
    const competing=outcome(claim(b,w2));
    await waitForBlocked(); await a.query("commit");
    const other=await competing; assert.ifError(other.error); assert.equal(other.result.status,"budget_exhausted");
    assert.deepEqual((await admin.query("select * from coach_workflows order by id")).rows,before);
    assert.equal((await row(admin,"select count(*)::int n from coach_calls")).n,1);
  });
  async function day7Source() {
    const f=await fixture(admin,1,7);await identity(admin,learnerA);await close(admin,await session(admin,f.sid));
    const sid=(await row(admin,"select start_practice_session('review','UTC',false) id")).id;
    const due=(await row(admin,"select due_date::text d from review_obligations where word_id=$1 and checkpoint=7",[f.words[0].id])).d;
    const aid=randomUUID();await admin.query("select record_review_checked($1,$2,$3,$4,$5,'forgot',$6,'UTC','[]',false)",[aid,sid,(await session(admin,sid)).version,f.words[0].id,due,"A different independent analysis tests weekly practice."]);
    const workflow=await open(admin,aid,"day7");
    await admin.query("reset role");
    const before=(await admin.query("select to_jsonb(a) a,to_jsonb(p) p from review_attempts a join review_productions p on p.attempt_id=a.id where a.id=$1",[aid])).rows;
    return {aid,workflow,before};
  }
  await t.test("Day +7 two-connection claim and commit races preserve one first grade and original review evidence",async()=>{
    const f=await day7Source();await identity(a,"","service_role");await identity(b,"","service_role");
    await a.query("begin");const c=await claim(a,f.workflow);const competing=outcome(claim(b,f.workflow));
    await waitForBlocked();await a.query("commit");const other=await competing;assert.ifError(other.error);assert.equal(other.result.status,"in_progress");
    await a.query("begin");await finish(a,c,{score:1,reason:"First synthetic Day +7 grade",hints:[],issues:[]});
    const second=outcome(finish(b,c,{score:2,reason:"Competing synthetic response",hints:[],issues:[]}));
    await waitForBlocked();await a.query("commit");assert.ifError((await second).error);
    await admin.query("reset role");assert.equal((await row(admin,"select score from coach_calls where status='accepted'")).score,1);
    assert.deepEqual((await admin.query("select to_jsonb(a) a,to_jsonb(p) p from review_attempts a join review_productions p on p.attempt_id=a.id where a.id=$1",[f.aid])).rows,f.before);
    await assert.rejects(claim(a,f.workflow,"correct"),e=>e.code==="23514");
  });
  await t.test("Day +7 expiry and explicit retry fence a stale response without replacing production",async()=>{
    const f=await day7Source();await policy(admin,{lease_ms:50,timeout_ms:10});const old=await claim(a,f.workflow);
    await new Promise(resolve=>setTimeout(resolve,80));await policy(admin);const current=await claim(b,f.workflow);
    assert.equal(current.status,"claimed");await assert.rejects(finish(a,old,{score:0,reason:"Stale response",hints:[],issues:[]}),e=>e.code==="55000");
    await finish(b,current,{score:2,reason:"First accepted Day +7 assessment",hints:[],issues:[]});
    await admin.query("reset role");assert.deepEqual((await admin.query("select to_jsonb(a) a,to_jsonb(p) p from review_attempts a join review_productions p on p.attempt_id=a.id where a.id=$1",[f.aid])).rows,f.before);
    assert.equal((await row(admin,"select count(*)::int n from coach_calls where status='accepted'")).n,1);
  });
  await t.test("wizard acquisitions serialize on the selected count and lost-response retry preserves newer paragraph work",async()=>{
    const f=await fixture(admin,1);await identity(admin,learnerA);
    await admin.query("update study_sessions set chosen_words=2 where id=$1",[f.sid]);
    const before=await session(admin,f.sid),today=(await row(admin,"select learner_today('UTC')::text d")).d;
    const first={...word("wizard-first"),learn_date:today},second={...word("wizard-second"),learn_date:today};
    await identity(a,learnerA);await identity(b,learnerA);await a.query("begin");
    await a.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,before.version,first]);
    const competing=outcome(b.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,before.version,second]));
    await waitForBlocked();await a.query("commit");assert.equal((await competing).error?.code,"40001");
    assert.equal((await row(a,"select count(*)::int n from words where session_id=$1",[f.sid])).n,2);
    await a.query("update study_sessions set draft=$1 where id=$2",[{learning:{connected_paragraph:"Later paragraph work"},recovery:{keep:true}},f.sid]);
    const after=await session(a,f.sid);
    await b.query("select save_learning_word($1,$2,$3,'[]','UTC',true)",[f.sid,before.version,first]);
    assert.deepEqual(await session(b,f.sid),after);
  });
  await t.test("two first quick-recall choices preserve one result without producing scheduled or remedial evidence",async()=>{
    const f=await fixture(admin,1);await feedbackWord(admin,f.words[0]);
    await identity(a,learnerA);await identity(b,learnerA);const before=await session(a,f.sid);
    await a.query("begin");await a.query("select day0_practice($1,$2,$3,'recall','remembered','UTC')",[f.sid,before.version,f.words[0].id]);
    const competing=outcome(b.query("select day0_practice($1,$2,$3,'recall','forgot','UTC')",[f.sid,before.version,f.words[0].id]));
    await waitForBlocked();await a.query("commit");assert.equal((await competing).error?.code,"23514");
    assert.equal((await row(b,"select recall from day0_recalls where word_id=$1",[f.words[0].id])).recall,"remembered");
    assert.equal((await row(b,"select count(*)::int n from review_attempts")).n,0);
    assert.equal((await row(b,"select count(*)::int n from review_obligations")).n,5);
  });
  await t.test("approved pilot reservations survive reconnect, disable, UTC expiry and a competing fifth-request race", async () => {
    const f = await fixture(admin, 3);
    await admin.query("reset role"); await admin.query("delete from auth.users where id=$1", [learnerB]);
    const today = (await row(admin, "select learner_today('UTC')::text d")).d;
    const marker = `pilot_${randomUUID().replaceAll("-", "")}`;
    await admin.query(pilotPolicySQL(learnerA, marker, today));
    const workflows = []; for (const w of f.words) workflows.push(await open(admin, w.id));
    const first = await claim(a, workflows[0]); assert.equal(first.status, "claimed");
    await finish(a, first, { score: 2, reason: "Offline database budget fixture", hints: [], issues: [] });
    await identity(a, learnerA); await a.query("select coach_choose($1,$2,'no_correction_needed',null,'UTC')", [workflows[0], randomUUID()]);
    for (let i=0;i<2;i++) { const c = await claim(a, workflows[1]); assert.equal(c.status, "claimed"); await finish(a, c, null, "timeout"); }
    assert.equal((await claim(a, workflows[1])).status, "budget_exhausted", "Two stage attempts include failed provider attempts");
    const fourth = await claim(a, workflows[2]); await finish(a, fourth, null, "refusal");
    await a.query("begin"); const fifth = await claim(a, workflows[0], "correct"); assert.equal(fifth.status, "claimed");
    const sixth = outcome(claim(b, workflows[2])); await waitForBlocked(); await a.query("commit");
    const denied = await sixth; assert.ifError(denied.error); assert.ok(["configuration_missing", "budget_exhausted"].includes(denied.result.status));
    const restarted = await connect();
    assert.deepEqual((await row(restarted, "select count(*)::int n,sum(reserved_cost)::text usd from coach_calls")), { n: 5, usd: "2.00000000" });
    assert.equal((await claim(restarted, workflows[2])).status, "configuration_missing");
    await admin.query("reset role"); await admin.query(pilotPolicySQL(learnerA, marker, today, false));
    assert.equal((await row(admin, "select (coach_private.policy()->>'enabled')::boolean enabled")).enabled, false);
    const previous = (await row(admin, "select (learner_today('UTC')-1)::text d")).d;
    await admin.query(pilotPolicySQL(learnerA, marker, previous));
    assert.equal((await row(admin, "select (coach_private.policy()->>'enabled')::boolean enabled")).enabled, false);
    assert.equal((await row(admin, "select count(*)::int n from coach_calls")).n, 5);
  });
  for (const isolation of ["read committed", "repeatable read", "serializable"]) await t.test(`free lifetime cap fences a competing eleventh attempt under ${isolation}, across historical budget dates`, async () => {
    const f = await fixture(admin, 3);
    await admin.query("reset role"); await admin.query("delete from auth.users where id=$1", [learnerB]);
    const workflows = []; for (const w of f.words) workflows.push(await open(admin, w.id));
    await admin.query("reset role");
    // Synthetic historical transport failures, created ONLY in this ephemeral
    // cluster. No accepted grade is invented and no existing record is edited.
    for (let i=0;i<10;i++) {
      const c = (await admin.query(`insert into coach_calls(workflow_id,user_id,stage,request_key,attempt_number,started_at,expires_at,
        budget_date,budget_timezone,mode,provider,model,prompt_version,rubric_version,schema_version,timeout_ms,max_output_tokens,reserved_cost)
        values($1,$2,'evaluate',$3,$4,clock_timestamp()-interval '1 day',clock_timestamp()-interval '1 day'+interval '60 seconds',
        (clock_timestamp() at time zone 'UTC')::date-1,'UTC','live',$5,'synthetic-history','fixture','fixture','fixture',25000,1200,$6) returning id`,
      [workflows[0],learnerA,randomUUID(),i+1,i===9?'openai':'openrouter/baidu',i===9?0.4:0])).rows[0];
      await admin.query("update coach_calls set status='failed',error_class='rate_limited',finished_at=clock_timestamp() where id=$1",[c.id]);
    }
    const paidBefore = (await row(admin,"select to_jsonb(c) v from coach_calls c where provider='openai'")).v;
    await admin.query(freePilotPolicySQL(learnerA,`orfree_${randomUUID().replaceAll('-','')}`));
    await identity(a,"","service_role"); await identity(b,"","service_role");
    await b.query(`begin isolation level ${isolation}`); await b.query("select 1");
    await a.query("begin"); const tenth = await claim(a,workflows[1]); assert.equal(tenth.status,"claimed");
    const competing=outcome(claim(b,workflows[2])); await waitForBlocked(); await a.query("commit");
    const other=await competing;
    if(isolation==='read committed') { assert.ifError(other.error); assert.equal(other.result.status,'configuration_missing'); }
    else assert.equal(other.error?.code,'40001');
    await b.query("rollback");
    const restarted=await connect(); assert.equal((await claim(restarted,workflows[2])).status,'configuration_missing');
    await admin.query("reset role");
    assert.deepEqual(await row(admin,"select count(*)::int n,sum(reserved_cost)::text usd from coach_calls where provider='openrouter/baidu'"),{n:10,usd:'0.00000000'});
    assert.deepEqual((await row(admin,"select to_jsonb(c) v from coach_calls c where provider='openai'")).v,paidBefore);
    assert.equal((await row(admin,"select count(*)::int n from coach_calls where budget_date=(clock_timestamp() at time zone 'UTC')::date and provider='openrouter/baidu'")).n,1);
  });
  // Preserve legacy pilot contract races on their original schema, then test the additive configuration upgrade.
  await admin.query("reset role");
  await admin.query(await readFile("supabase/migrations/20261127000100_slice03_hosted_configuration.sql","utf8"));
  await adminContract(t,{admin,a,b,connect,waitForBlocked});
  await admin.query("reset role");
  await admin.query(await readFile("supabase/migrations/20261203000100_slice04_progress.sql","utf8"));
  await t.test("Slice 04 simultaneous starts preserve exactly one immutable pilot window", async()=>{
    await fixture(admin,1);
    await admin.query("reset role");
    await admin.query("update coach_private.configuration set pilot_activation_enabled=true where owner_id=$1",[learnerA]);
    await identity(a,learnerA);await identity(b,learnerA);
    const starts=await Promise.allSettled([a.query("select start_learning_pilot('Africa/Cairo')"),b.query("select start_learning_pilot('America/Los_Angeles')")]);
    assert.equal(starts.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(starts.find(r=>r.status==='rejected').reason.code,'23505');
    await admin.query("reset role");
    assert.equal((await row(admin,"select count(*)::int n from learning_pilots")).n,1);
  });
  await t.test("Slice 04 conflicting adoption/stay submissions serialize and identical retries preserve the date",async()=>{
    await admin.query("reset role;alter table learning_pilots disable trigger pilot_immutable");
    await admin.query("update learning_pilots set started_at=clock_timestamp()-interval '20 days',start_date=current_date-20,end_date=current_date-7,cutoff_at=(current_date-6)::timestamptz where user_id=$1",[learnerA]);
    await admin.query("alter table learning_pilots enable trigger pilot_immutable");
    await identity(a,learnerA);await identity(b,learnerA);
    const choices=await Promise.allSettled([a.query("select decide_learning_plan('adopt','UTC',true,true)"),b.query("select decide_learning_plan('stay','UTC',true,true)")]);
    assert.equal(choices.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(choices.find(r=>r.status==='rejected').reason.code,'23514');
    await admin.query("reset role");const chosen=await row(admin,"select * from learning_pilots");
    await a.query("select decide_learning_plan($1,'America/Los_Angeles',true,true)",[chosen.decision]);
    assert.deepEqual(await row(admin,"select * from learning_pilots"),chosen);
  });
});
