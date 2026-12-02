// Audit-only runner: never load the default dedicated-account/hosted configuration.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, readdir, stat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { createServer } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { disposableCoachStack } from "../tests/helpers/disposable-coach-stack.mjs";

const cleanups = [];
let fixture;
const email = `audit-${randomUUID()}@example.test`, password = `Aa9!${randomUUID()}`;
const redact = value => [email, password, fixture?.key, fixture?.adminKey].filter(Boolean)
  .reduce((text, secret) => text.split(secret).join("[redacted]"), String(value));
async function historicalArtifacts() {
  const files = {};
  async function visit(relative = "") {
    let entries;
    try { entries = await readdir(resolve("test-results", relative), { withFileTypes: true }); }
    catch (error) { if (error.code === "ENOENT" && !relative) return; throw error; }
    for (const entry of entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)) {
      const name = join(relative, entry.name), path = resolve("test-results", name);
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) {
        const metadata = await stat(path);
        files[name] = { sha256:createHash("sha256").update(await readFile(path)).digest("hex"), size:metadata.size, modified_at:metadata.mtimeMs };
      }
    }
  }
  await visit();return files;
}
try {
  const probe = createServer();
  await new Promise((done, reject) => { probe.once("error", reject); probe.listen(3004, "localhost", done); });
  await new Promise(done => probe.close(done));
  fixture = await disposableCoachStack({ after: run => cleanups.push(run) });
  const admin = createClient(fixture.url, fixture.adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  assert.ok(created.data.user);
  // Config contains paths and test options only; credentials stay in process env.
  await mkdir(resolve(".compatibility-verification"), { recursive: true });
  const runRoot = resolve(`.compatibility-verification/browser-${Date.now()}-${randomUUID()}`);
  await mkdir(runRoot); // Never reuse an earlier Playwright output directory.
  const configPath = join(runRoot,"playwright.config.mjs");
  const before = await historicalArtifacts();
  await writeFile(join(runRoot,"historical-before.json"),JSON.stringify(before,null,2)+"\n",{flag:"wx"});
  const command = `"${process.execPath}" "${resolve("node_modules/next/dist/bin/next")}" dev --hostname localhost --port 3004`;
  const config = {
    testDir: resolve("tests/e2e"), fullyParallel: false, workers: 1, timeout: 60000,
    expect: { timeout: 15000 }, reporter: "list", outputDir: join(runRoot,"results"),
    use: { baseURL: "http://localhost:3004", channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined), trace: "off", screenshot: "off" },
    webServer: { command, cwd: process.cwd(), url: "http://localhost:3004/login", reuseExistingServer: false, timeout: 120000 },
  };
  await writeFile(configPath, `export default ${JSON.stringify(config, null, 2)};\n`,{flag:"wx"});
  console.log("Separate Playwright acceptance: generated local Auth/API fixture, both Slice 03 migrations, no existing account or server reuse.");
  const exitCode = await new Promise((done, reject) => {
    let output = "", errors = "";
    const child = spawn(process.execPath, [resolve("node_modules/@playwright/test/cli.js"), "test", "--config", configPath], {
      windowsHide: true, env: { ...fixture.env, NODE_ENV: "development", TEST_LEARNER_EMAIL: email, TEST_LEARNER_PASSWORD: password },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { errors += chunk; });
    child.once("error", reject); child.once("exit", code => {
      // Redact complete buffers so a secret split across chunks cannot escape.
      process.stdout.write(redact(output)); process.stderr.write(redact(errors)); done(code ?? 1);
    });
  });
  const after = await historicalArtifacts();
  await writeFile(join(runRoot,"historical-after.json"),JSON.stringify(after,null,2)+"\n",{flag:"wx"});
  assert.deepEqual(after,before,"Historical test artifacts changed during isolated browser verification");
  console.log(`Historical artifacts unchanged (${Object.keys(before).length} files). New browser evidence: ${runRoot}`);
  process.exitCode = exitCode;
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup();
}
