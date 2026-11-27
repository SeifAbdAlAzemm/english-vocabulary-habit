// Local manual acceptance only: its own disposable Auth/API/DB, never the app DB.
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { disposableCoachStack } from "../tests/helpers/disposable-coach-stack.mjs";
import { day7Learner, DAY7_SENTENCES } from "../tests/helpers/day7-fixtures.mjs";
import { learningLearner } from "../tests/helpers/learning-fixtures.mjs";

const execute = promisify(execFile);
const email = process.env.COACH_TEST_EMAIL, password = process.env.COACH_TEST_PASSWORD;
const day7Mode = process.env.COACH_DAY7_MODE;
const recovery = process.env.COACH_LEARNING_MODE;
if ((recovery && recovery !== "recovery") || (recovery && day7Mode) || (day7Mode && !["review", "completed", "historical"].includes(day7Mode)) || !email?.endsWith("@example.test") || !password || password.length < 8) {
  console.error("Set COACH_TEST_EMAIL to a disposable @example.test address and COACH_TEST_PASSWORD to a test password of at least 8 characters. Neither value is logged.");
  process.exitCode = 1;
} else {
  const cleanups = []; let server; let stopping = false; let stopRequested = false;
  async function cleanup() {
    if (stopping) return; stopping = true;
    if (server && server.exitCode === null) {
      if (process.platform === "win32") await execute("taskkill", ["/pid", String(server.pid), "/t", "/f"], { windowsHide: true });
      else server.kill("SIGTERM");
    }
    for (const run of cleanups.reverse()) await run();
  }
  process.once("SIGINT", () => {
    stopRequested = true;
    if (server) cleanup().catch(() => { console.error("Fixture cleanup needs review; use only the printed disposable project ID."); process.exitCode = 1; });
  });
  try {
    const probe = createServer(); await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(3002, "localhost", resolve); }); await new Promise(resolve => probe.close(resolve));
    const credentials = { email, password };
    const fixture = await disposableCoachStack({ after: run => cleanups.push(run) }, day7Mode === "historical" ? {
      beforeCoachMigration: config => day7Learner(config, { credentials, beforeCoachMigration: true,
        first: DAY7_SENTENCES.historical, production: DAY7_SENTENCES.historical, complete: true }),
    } : {});
    if (stopRequested) throw new Error("Stop requested during fixture startup");
    if (day7Mode && day7Mode !== "historical") await day7Learner(fixture, { credentials,
      ...(day7Mode === "completed" ? { production: DAY7_SENTENCES.independent, complete: true } : {}) });
    else if (recovery) await learningLearner(fixture, { credentials, recovery: true });
    else if (!day7Mode) {
      const admin = createClient(fixture.url, fixture.adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (created.error) throw new Error("Disposable local learner could not be created.");
    }
    if (stopRequested) throw new Error("Stop requested during learner setup");
    console.log(`Disposable project: ${fixture.projectId}`);
    console.log("Open http://localhost:3002 and sign in with the test credentials you supplied. Mock / Test Feedback is not a live linguistic assessment.");
    console.log("Ctrl+C stops this server and removes only its disposable stack. The existing application database is untouched.");
    console.log(day7Mode ? "Day +7 fixture mode: " + day7Mode + ". Supported production sentences and steps are in docs/Vertical_Slice_03_Milestone_05_Implementation_Report.md."
      : "Regular wizard and exact two/three-word mock journeys are in docs/Vertical_Slice_03_Milestone_06_Implementation_Report.md. Recovery fixture: " + !!recovery);
    server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "localhost", "--port", "3002"], {
      env: { ...process.env, ...fixture.env, NODE_ENV: "development" }, windowsHide: true, stdio: ["ignore", "ignore", "ignore"],
    });
    await new Promise((resolve, reject) => { server.once("error", reject); server.once("exit", code => code === 0 || stopping ? resolve() : reject(new Error("Local server exited"))); });
  } catch { if (!stopRequested) { console.error("Local Coach fixture could not start. Verify local Docker is running, port 3002 is free, and the supplied test credentials are valid."); process.exitCode = 1; } }
  finally { await cleanup(); }
}
