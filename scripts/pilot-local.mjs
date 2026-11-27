// Explicit private pilot command. Never imported by the app, build or test suite.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify, parseEnv } from "node:util";
import { readFile, appendFile, writeFile, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { FREE_PILOT as PILOT } from "../src/features/coach/pilot-config.ts";
import { verifyFreeRoute } from "../src/features/coach/openrouter-provider.ts";
import { freePilotPolicySQL } from "../src/features/coach/pilot-policy.ts";
import { localSql } from "../src/lib/local-postgres.mjs";
import { dynamicPolicySQL, settingReadSQL, INITIAL_ROUTE } from "../src/features/admin/configuration.ts";
import { validRoute } from "../src/features/coach/route-selection.ts";
import { DEFAULT_DAILY_LIMIT } from "../src/features/admin/usage.ts";

const execute = promisify(execFile), container = "supabase_db_english-vocabulary-habit";
const privateFile = resolve(".env.pilot.local"), disabledFile = resolve(".env.pilot.disabled");
const action = process.argv[2];
const pidFile = resolve(".env.pilot.pid");
export async function localStack() {
  const endpoint = (await execute("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { windowsHide: true })).stdout.trim();
  assert.ok(endpoint.startsWith("npipe:") || endpoint === "unix:///var/run/docker.sock", "Only a local Docker daemon is allowed");
  const inspected = JSON.parse((await execute("docker", ["inspect", container], { windowsHide: true })).stdout)[0];
  assert.equal(inspected.Name, "/" + container);
  assert.equal(inspected.NetworkSettings.Ports["5432/tcp"][0].HostPort, "54322");
  const status = JSON.parse((await execute(process.execPath, [resolve("node_modules/supabase/dist/supabase.js"), "status", "-o", "json"], { windowsHide: true })).stdout);
  assert.ok(["http://127.0.0.1:54321", "http://localhost:54321"].includes(status.API_URL));
  assert.ok(status.SERVICE_ROLE_KEY && (status.ANON_KEY || status.PUBLISHABLE_KEY));
  return { url: "http://127.0.0.1:54321", key: status.ANON_KEY ?? status.PUBLISHABLE_KEY, adminKey: status.SERVICE_ROLE_KEY };
}
export async function sql(input) {
  return localSql(input);
}
async function selectedRoute() { return JSON.parse(await sql(`select ${settingReadSQL};`) || "null")?.route ?? INITIAL_ROUTE; }
export async function privateConfig() {
  assert.equal((await execute("git", ["check-ignore", ".env.pilot.local"], { windowsHide: true })).stdout.trim(), ".env.pilot.local");
  const cfg = parseEnv(await readFile(privateFile, "utf8"));
  assert.ok(cfg.OPENROUTER_API_KEY?.trim(), "Configure OPENROUTER_API_KEY in the ignored .env.pilot.local file; never in chat");
  return cfg;
}
async function verifyBaseline() {
  assert.equal(JSON.parse(await readFile(resolve("node_modules/openai/package.json"), "utf8")).version, "7.55.0", "SDK version drift");
  assert.equal(await sql("select string_agg(version,',' order by version) from supabase_migrations.schema_migrations;"), "20261114000100,20261114000200,20261120000100,20261120000200");
  assert.equal(await sql("select to_regprocedure('public.coach_day0_state(uuid)') is not null and (select bool_and(relrowsecurity) from pg_class where relname in ('coach_calls','coach_workflows','day0_recalls','production_checks')) and not has_function_privilege('authenticated','public.coach_claim(uuid,uuid,text,uuid,text)','EXECUTE');"), "t");
}
async function modelAccess(cfg) {
  await verifyFreeRoute(fetch, undefined, await selectedRoute());
  const response = await fetch("https://openrouter.ai/api/v1/auth/key", { headers: { Authorization: `Bearer ${cfg.OPENROUTER_API_KEY}` }, signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok, "OpenRouter key verification failed; no generation attempted");
}
export async function pilotEnvironment(cfg, stack) {
  assert.match(cfg.COACH_PILOT_OWNER ?? "", /^[0-9a-f-]{36}$/);
  assert.match(cfg.COACH_FREE_PILOT_ID ?? "", /^orfree_[0-9a-f]{32}$/);
  assert.ok(["openrouter", PILOT.provider].includes(cfg.COACH_PILOT_PROVIDER), "Paid provider is disabled");
  assert.equal(cfg.COACH_LOCAL_LIVE_ENABLED, "1");
  assert.ok(!existsSync(disabledFile), "The pilot emergency-disable sentinel is present");
  const policy = JSON.parse(await sql("select coach_private.policy();"));
  assert.equal(policy.fixture_id, cfg.COACH_FREE_PILOT_ID); assert.equal(policy.owner_id, cfg.COACH_PILOT_OWNER);
  for (const name of ["timeout_ms", "lease_ms", "max_output_tokens", "max_stage_attempts", "reserve_cost"])
    assert.equal(policy[name], PILOT[name]);
  if(policy.admin_config_version===2){
    const stored=JSON.parse(await sql(`select ${settingReadSQL};`));const limit=stored.daily_request_limit??DEFAULT_DAILY_LIMIT;
    const other=JSON.parse(await sql("select jsonb_build_object('n',count(*) filter(where not(provider like 'openrouter/%' or provider='openrouter')),'spent',coalesce(sum(reserved_cost),0)) from coach_calls where budget_date=(statement_timestamp() at time zone 'UTC')::date;"));
    assert.equal(policy.daily_request_limit,limit);assert.equal(policy.max_calls,limit+other.n);assert.equal(Number(policy.daily_spend),Number(other.spent));
  }else{assert.equal(policy.max_calls,PILOT.max_calls);assert.equal(policy.daily_spend,PILOT.daily_spend);}
  const selection = await selectedRoute(); assert.ok(validRoute(selection));
  assert.equal(policy.model, selection.model); assert.equal(policy.provider, selection.provider);
  assert.equal(policy.mode, "live"); assert.equal(policy.approved, true);
  assert.equal(await sql("select btrim(prosrc) from pg_proc where oid='coach_private.policy()'::regprocedure;"),
    (policy.admin_config_version ? dynamicPolicySQL : freePilotPolicySQL)(cfg.COACH_PILOT_OWNER, cfg.COACH_FREE_PILOT_ID).split("$$")[1].trim(), "Approved free policy or usage guard drift");
  assert.equal(await sql(`select count(*)=1 and bool_and(id='${cfg.COACH_PILOT_OWNER}'::uuid) from auth.users;`), "t", "Unexpected local Auth accounts");
  const env = { ...process.env, ...cfg, NEXT_PUBLIC_SUPABASE_URL: stack.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: stack.key,
    COACH_LOCAL_SERVICE_ROLE_KEY: stack.adminKey, COACH_PILOT_PROVIDER: "openrouter", NODE_ENV: "development" };
  // Saved application .env values and inherited test flags cannot select another
  // database or the mock path. This explicit helper owns all pilot configuration.
  for (const key of ["COACH_OFFLINE_ONLY", "COACH_OFFLINE_FIXTURE_ID", "VOCABULARY_RUNTIME_TEST", "OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_LOG", "OPENAI_ORG_ID", "OPENAI_PROJECT_ID"])
    delete env[key];
  return env;
}
async function evidenceDigest() {
  return sql("select md5(coalesce(jsonb_agg(to_jsonb(c) order by c.id)::text,'[]')) from coach_calls c where provider='openai';");
}
async function setup(cfg, stack) {
  await modelAccess(cfg); // Metadata and key authentication only, no generation.
  assert.match(cfg.COACH_PILOT_OWNER ?? "", /^[0-9a-f-]{36}$/);
  assert.equal(await sql(`select count(*)=1 and bool_and(id='${cfg.COACH_PILOT_OWNER}'::uuid) from auth.users;`), "t", "Preserved local owner required");
  assert.ok(!existsSync(disabledFile), "Emergency disable is set; explicit owner approval is required to remove it");
  const before = await evidenceDigest();
  if (cfg.COACH_FREE_PILOT_ID) {
    await pilotEnvironment(cfg, stack); console.log("Existing free allowance preserved; counters were not reset."); return;
  }
  const current = JSON.parse(await sql("select coach_private.policy();"));
  assert.equal(current.provider, "openai"); assert.equal(current.enabled, false, "The paid pilot must already be disabled");
  assert.equal(await sql(`select count(*) from coach_calls where provider='${PILOT.provider}';`), "0");
  const id = `orfree_${randomUUID().replaceAll("-", "")}`;
  await appendFile(privateFile, `\nCOACH_FREE_PILOT_ID=${id}\nCOACH_PILOT_PROVIDER=${PILOT.provider}\nCOACH_LOCAL_LIVE_ENABLED=1\n`);
  await sql(freePilotPolicySQL(cfg.COACH_PILOT_OWNER, id));
  assert.equal(await evidenceDigest(), before, "OpenAI evidence/accounting changed");
  console.log("Approved Baidu-only zero-price policy configured. Existing owner, learner evidence and OpenAI accounting preserved. Ten total free attempts; no reset on restart or date change.");
}
async function stopServer(pid) {
  assert.ok(Number.isSafeInteger(pid) && pid > 1);
  if (process.platform === "win32") {
    const command = (await execute("powershell.exe", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`], { windowsHide: true })).stdout.trim();
    if (!command) return;
    assert.ok(command.toLowerCase().includes(resolve("node_modules/next/dist/bin/next").toLowerCase()) && command.includes("--port 3004"), "PID is not this project's pilot server; refusing to terminate it");
    await execute("taskkill", ["/pid", String(pid), "/t", "/f"], { windowsHide: true });
  } else {
    const command = (await execute("ps", ["-p", String(pid), "-o", "args="])).stdout;
    assert.ok(command.includes(resolve("node_modules/next/dist/bin/next")) && command.includes("--port 3004"));
    process.kill(pid, "SIGTERM");
  }
}
async function run() {
  assert.ok(["setup-free", "start", "stop", "status", "disable", "preflight"].includes(action), "Use setup-free, preflight, start, stop, status or disable; paid OpenAI is paused");
  if (action === "stop") {
    if (!existsSync(pidFile)) { console.log("No managed pilot server is recorded."); return; }
    const state = JSON.parse(await readFile(pidFile, "utf8")); assert.equal(state.root, resolve("."));
    await stopServer(state.pid); if (existsSync(pidFile)) await unlink(pidFile);
    console.log("Local pilot server stopped. Database, evidence and request counters preserved."); return;
  }
  const stack = await localStack(); await verifyBaseline();
  if (action === "status") {
    console.log(await sql("select coalesce(jsonb_agg(v),'[]') from (select provider,model,count(*) calls,coalesce(sum(reserved_cost),0) reserved_usd,sum(input_tokens) input_tokens,sum(output_tokens) output_tokens,count(*) filter(where status='accepted') accepted,count(*) filter(where status in ('failed','expired')) failed_or_expired from coach_calls where mode='live' group by provider,model) v;")); return;
  }
  const cfg = await privateConfig();
  if (action === "disable") {
    await writeFile(disabledFile, "Local pilot disabled. Re-enablement requires owner approval.\n", { flag: "a" });
    const policy = JSON.parse(await sql("select coach_private.policy();"));
    const disabledPolicy = (policy.admin_config_version ? dynamicPolicySQL : freePilotPolicySQL)(cfg.COACH_PILOT_OWNER, cfg.COACH_FREE_PILOT_ID, false);
    await sql(`begin; select pg_advisory_xact_lock(hashtextextended('${cfg.COACH_PILOT_OWNER}'::text,3)); ${disabledPolicy} commit;`);
    console.log("Application and database emergency disables set. Evidence and allowance are unchanged."); return;
  }
  if (action === "setup-free") { await setup(cfg, stack); return; }
  const env = await pilotEnvironment(cfg, stack); await modelAccess(cfg);
  console.log("Exact free route, zero prices, local owner, persistent usage policy and disabled-state checks passed. Paid OpenAI is disabled. Zero generation requests in preflight.");
  if (action === "preflight") return;
  const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(3004, "localhost", ok); }); await new Promise(ok => probe.close(ok));
  console.log(`Open http://localhost:3004. Owner credentials: ${privateFile}. AI-generated feedback may be imperfect.`);
  const server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "localhost", "--port", "3004"], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  const diagnostics = data => {
    for (const line of data.toString().split(/\r?\n/)) if (/^COACH_PROVIDER_FAILURE \{"classification":"[a-z_]+","provider_code":"[a-z_0-9]+"\}$/.test(line)) console.error(line);
  };
  server.stdout.on("data", diagnostics); server.stderr.on("data", diagnostics);
  await writeFile(pidFile, JSON.stringify({ pid: server.pid, root: resolve(".") }));
  const stop = async () => { if (server.exitCode === null) await stopServer(server.pid); };
  process.once("SIGINT", () => { void stop(); }); process.once("SIGTERM", () => { void stop(); });
  try { await new Promise((ok, fail) => { server.once("error", fail); server.once("exit", ok); }); }
  finally { if (existsSync(pidFile)) await unlink(pidFile); }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  run().catch(error => { console.error(error instanceof assert.AssertionError ? error.message : error?.message?.startsWith("Exact model access preflight failed") ? error.message : "Local pilot command failed safely. Review local configuration; no automatic retry or renewal."); process.exitCode = 1; });
}
