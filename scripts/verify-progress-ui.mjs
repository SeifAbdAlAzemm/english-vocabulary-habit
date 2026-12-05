// Static UI verification: reuse source/env isolation, without database fixtures.
import assert from "node:assert/strict";
import { mkdir, writeFile, cp, readFile } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { isolatedSource } from "../tests/helpers/isolated-source.mjs";
import { testEnvironment } from "../tests/helpers/test-environment.mjs";
import { progressUiFixture } from "../tests/helpers/progress-ui-fixture.mjs";

const baseline = resolve(process.argv[2] ?? "");
assert.equal(dirname(baseline), resolve(".compatibility-verification"));
assert.match(baseline.split(/[\\/]/).at(-1), /^progress-ui-[0-9TZ]+-[a-f0-9]+$/);
const root = join(baseline, `checks-${Date.now()}-${randomUUID()}`);
await mkdir(root);
const app = await isolatedSource(root);
await cp(join(baseline, "before-progress"), join(app, "src/features/progress-before"), { recursive: true, force: false, errorOnExist: true });
const route = join(app, "src/app/preview-progress-ui");
await mkdir(route);
const populated = progressUiFixture(), empty = progressUiFixture(true);
await writeFile(join(root, "fixture-report.json"), JSON.stringify(populated.report, null, 2), { flag: "wx" });
const props = { today: "2026-11-28", reportDate: null, timezone: "Africa/Cairo", dates: populated.dates, planned: populated.planned, ongoingPlanned: populated.planned, schemaAvailable: false, startAvailable: false, pilot: null, report: null, ended: false };
await writeFile(join(route, "page.tsx"), `
import {connection} from 'next/server';
import {ProgressDashboard} from '@/features/progress/dashboard';
import {ProgressSummary as BeforeSummary} from '@/features/progress-before/summary';
import {QuantityTable as BeforeQuantities} from '@/features/progress-before/quantities';
const full=${JSON.stringify(populated.report)};
const empty=${JSON.stringify(empty.report)};
const defaults=${JSON.stringify(props)};
export default async function Preview({searchParams}:{searchParams:Promise<{empty?:string;before?:string;pilot?:string}>}){
 await connection();const params=await searchParams;const data=params.empty==='1'?empty:full;
 if(params.before==='1')return <main className="page-content"><BeforeSummary report={data}/><BeforeQuantities report={data} dates={defaults.dates} planned={defaults.planned}/></main>;
 const pilot=params.pilot==='1'?{user_id:'00000000-0000-4000-8000-000000000001',started_at:'2026-11-15T00:00:00Z',start_date:'2026-11-15',reporting_timezone:'Africa/Cairo',end_date:'2026-11-28',cutoff_at:'2026-11-29T00:00:00Z',planned_words:2,target_words:20,decision:null,decided_at:null,decision_date:null,decision_timezone:null,effective_date:null,previous_words:null,next_words:null,time_manageable:null,evidence_sufficient:null}:null;
 return <div className="app-shell"><header className="site-header"><a className="brand" href="#"><span className="brand-mark" aria-hidden="true">v<span>h</span></span><span>Vocabulary Habit<small>SMALL PRACTICE. LASTING WORDS.</small></span></a><nav aria-label="Main navigation"><a href="#">Dashboard</a><a href="#">My Words</a><a href="#">Review</a><a href="#" aria-current="page">My Progress</a></nav><span className="text-button">Sign out</span></header><main className="page-content"><ProgressDashboard {...defaults} overall={data} pilot={pilot} report={pilot?data:null} reportDate={pilot?'2026-11-28':null} ended={!!pilot}/></main><footer className="site-footer"><span>Synthetic UI verification · no database</span><span>Vocabulary Habit</span></footer></div>;
}
`, { flag: "wx" });
const probe = createServer();
await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(3004, "localhost", ok); });
await new Promise(ok => probe.close(ok));
const config = {
  testDir: resolve("tests/e2e"), testMatch: "progress-ui.spec.ts", fullyParallel: false, workers: 1, timeout: 60000,
  expect: { timeout: 15000 }, reporter: "list", outputDir: join(root, "results"),
  use: { baseURL: "http://localhost:3004", timezoneId: "Africa/Cairo", channel: process.platform === "win32" ? "msedge" : undefined, trace: "off", screenshot: "off" },
  webServer: { command: `"${process.execPath}" "${resolve("node_modules/next/dist/bin/next")}" dev --hostname localhost --port 3004`, cwd: app, url: "http://localhost:3004/preview-progress-ui", reuseExistingServer: false, timeout: 120000 },
};
const configPath = join(root, "playwright.config.mjs");
await writeFile(configPath, `export default ${JSON.stringify(config, null, 2)};\n`, { flag: "wx" });
const env = { ...testEnvironment(), NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", VOCABULARY_RUNTIME_TEST: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "offline-ui-placeholder" };
console.log(root);
async function execute(name, args, options = {}) {
  let output = "";
  const child = spawn(process.execPath, args, { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], ...options });
  child.stdout.on("data", d => output += d); child.stderr.on("data", d => output += d);
  const code = await new Promise((ok, fail) => { child.once("error", fail); child.once("close", ok); });
  await writeFile(join(root, `${name}.log`), output, { flag: "wx" });
  console.log(JSON.stringify({ name, code }));
  if (code) console.log(output.slice(-6000));
  else if (name === "browser") console.log(output.split(/\r?\n/).filter(line => /^Running|^\s*(ok \d|\d+ passed|\d+ failed)/.test(line)).join("\n"));
  return code;
}
const lint = await execute("lint", [resolve("node_modules/eslint/bin/eslint.js"), "src/app/progress/page.tsx", "src/features/progress", "tests/e2e/progress-ui.spec.ts", "tests/e2e/progress.spec.ts", "tests/helpers/progress-ui-fixture.mjs", "scripts/verify-progress-ui.mjs"]);
const typecheck = await execute("typecheck", [resolve("node_modules/typescript/bin/tsc"), "--noEmit", "--incremental", "false"]);
const browser = lint === 0 && typecheck === 0 ? await execute("browser", ["--experimental-strip-types", resolve("node_modules/@playwright/test/cli.js"), "test", "--config", configPath]) : null;
await writeFile(join(root, "outcomes.json"), JSON.stringify({ browser, lint, typecheck, databaseWrites: 0, pilotActions: 0, realServerReused: false, config: await readFile(configPath, "utf8") }, null, 2), { flag: "wx" });
process.exitCode = [lint, typecheck, browser].some(code => code !== 0) ? 1 : 0;
