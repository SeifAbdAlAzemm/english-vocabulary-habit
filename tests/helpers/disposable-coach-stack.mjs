import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, readFile, readdir, copyFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { VERSIONS, PROMPT_VERSIONS } from "../../src/features/coach/engine/config.ts";
import { FAKE_PROVENANCE } from "../../src/features/coach/engine/fake.ts";

const execute = promisify(execFile);
const cli = resolve("node_modules/supabase/dist/supabase.js");
const safe = value => String(value).replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[local-token]")
  .replace(/sb_(?:secret|publishable)_[\w-]+/g, "[local-key]").replace(/postgres(?:ql)?:\/\/\S+/g, "[local-database]");
async function freePort() {
  const socket = createServer();
  await new Promise((resolve, reject) => { socket.once("error", reject); socket.listen(0, "127.0.0.1", resolve); });
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve)); return port;
}
export async function disposableCoachStack(t, { beforeCoachMigration } = {}) {
  const endpoint = (await execute("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { windowsHide: true })).stdout.trim();
  assert.ok(endpoint.startsWith("npipe:") || endpoint === "unix:///var/run/docker.sock", "Only a local Docker daemon is permitted");
  const fixtureId = `coach_m4_${randomUUID().replaceAll("-", "")}`;
  // CLI project IDs are capped at 40 characters. Stay below the cap so start,
  // SQL container identity and targeted cleanup use precisely the same name.
  const projectId = `coach-m4-${randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const root = await mkdtemp(join(tmpdir(), "vocabulary-coach-stack-"));
  const ports = new Set(); while (ports.size < 3) ports.add(await freePort());
  const [apiPort, dbPort, shadowPort] = [...ports];
  assert.notEqual(apiPort, 54321); assert.notEqual(dbPort, 54322);
  let started = false;
  async function command(args, timeout = 180000) {
    try { return await execute(process.execPath, [cli, ...args, "--workdir", root], { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 }); }
    catch (error) { throw new Error(`Disposable local Supabase command failed: ${safe(error.stderr || error.message).slice(-6000)}`); }
  }
  t.after(async () => {
    assert.match(projectId, /^coach-m4-[a-f0-9]{24}$/);
    if (started) await command(["stop", "--project-id", projectId, "--no-backup"]);
    const remaining = await execute("docker", ["ps", "-a", "--filter", `label=com.supabase.cli.project=${projectId}`, "--format", "{{.Names}}"], { windowsHide: true });
    assert.equal(remaining.stdout.trim(), "", "Disposable project cleanup left containers behind");
    const target = resolve(root);
    if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("vocabulary-coach-stack-")) throw new Error("Unsafe disposable-stack cleanup path");
    await rm(target, { recursive: true, force: true });
  });
  await mkdir(join(root, "supabase/migrations"), { recursive: true });
  let config = await readFile("supabase/config.toml", "utf8");
  config = config.replace('project_id = "english-vocabulary-habit"', `project_id = "${projectId}"`)
    .replace("port = 54321", `port = ${apiPort}`).replace("port = 54322", `port = ${dbPort}`).replace("shadow_port = 54320", `shadow_port = ${shadowPort}`)
    .replace('[studio]\nenabled = true', '[studio]\nenabled = false').replace('[studio]\r\nenabled = true', '[studio]\r\nenabled = false')
    .replaceAll("localhost:3000", "localhost:3002").replaceAll("127.0.0.1:3000", "127.0.0.1:3002");
  await writeFile(join(root, "supabase/config.toml"), config);
  const migrations = (await readdir("supabase/migrations")).filter(name => name.endsWith(".sql")).sort();
  for (const name of migrations.filter(name => !beforeCoachMigration || name.startsWith("20261114")))
    await copyFile(join("supabase/migrations", name), join(root, "supabase/migrations", name));
  started = true;
  await command(["start", "-x", "realtime,storage-api,imgproxy,studio,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta"]);
  const status = JSON.parse((await command(["status", "-o", "json"])).stdout);
  const url = status.API_URL, key = status.ANON_KEY ?? status.PUBLISHABLE_KEY, adminKey = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
  const address = new URL(url);
  assert.equal(address.protocol, "http:"); assert.ok(["localhost", "127.0.0.1"].includes(address.hostname)); assert.equal(address.port, String(apiPort));
  assert.ok(key && adminKey);
  const container = `supabase_db_${projectId}`;
  async function sql(input, role = "postgres") {
    assert.match(container, /^supabase_db_coach-m4-[a-f0-9]{24}$/);
    assert.ok(["postgres", "supabase_admin"].includes(role));
    return new Promise((resolve, reject) => {
      const child = spawn("docker", ["exec", "-i", container, "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", role, "-d", "postgres"], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      let output = "", errors = "";
      child.stdout.on("data", data => output += data); child.stderr.on("data", data => errors += data);
      child.on("error", reject); child.on("exit", code => code === 0 ? resolve(output) : reject(new Error(safe(errors)))); child.stdin.end(input);
    });
  }
  assert.equal((await sql("select current_database(),current_user;")).trim(), "postgres|postgres");
  let history;
  if (beforeCoachMigration) {
    assert.equal((await sql("select to_regclass('public.coach_calls') is null;")).trim(), "t");
    history = await beforeCoachMigration({ url, key, adminKey, sql });
    for (const name of migrations.filter(name => !name.startsWith("20261114"))) await sql(await readFile(join("supabase/migrations", name), "utf8"));
    await sql("notify pgrst, 'reload schema';");
    let ready = false;
    for (let i = 0; i < 50; i++) {
      const response = await fetch(`${url}/rest/v1/coach_calls?select=id&limit=0`, { headers: { apikey: key, Authorization: `Bearer ${adminKey}` } });
      const body = await response.json();
      if (body.code === "42501") { ready = true; break; } // Existing table, intentionally denied to this role.
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, "PostgREST did not load the upgraded disposable schema");
  }
  assert.equal((await sql("select to_regclass('public.coach_calls') is not null and to_regprocedure('public.coach_day0_state(uuid)') is not null;")).trim(), "t");
  assert.equal((await sql("select coach_private.policy();")).trim(), "{}", "Migration must fail closed before fixture setup");
  const policy = { enabled: true, mode: "mock", fixture_id: fixtureId, provider: FAKE_PROVENANCE.provider, model: FAKE_PROVENANCE.model,
    engine_version: VERSIONS.engine, prompt_versions: PROMPT_VERSIONS, rubric_version: VERSIONS.rubric, schema_version: VERSIONS.schema,
    max_calls: 100, max_stage_attempts: 4, daily_spend: 0, reserve_cost: 0, lease_ms: 10000, timeout_ms: 200, max_output_tokens: 800 };
  const policyText = JSON.stringify(policy).replaceAll("'", "''");
  await sql(`create or replace function coach_private.policy() returns jsonb language sql stable set search_path='' as $$ select '${policyText}'::jsonb $$;`);
  return { root, fixtureId, projectId, url, key, adminKey, sql, policy, history, env: { COACH_OFFLINE_ONLY: "1", COACH_OFFLINE_FIXTURE_ID: fixtureId,
    COACH_LOCAL_SERVICE_ROLE_KEY: adminKey, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, VOCABULARY_RUNTIME_TEST: "1" } };
}
